import type { Msg, ProviderCfg, ReasonNode, ThinkingLevel } from "./lib";
import { ui, type Language } from "./i18n";

export interface StreamCtx {
  onDelta: (t: string) => void;
  onReason: (n: ReasonNode) => void;
  signal: AbortSignal;
}

// Build visible context (respect frozen messages).
export function buildContext(personaSystem: string, modePrefix: string, msgs: Msg[], memoryText: string, webText = "", language: Language = "tr") {
  const webContext = webText
    ? ui(language, "Bu tur için web aramasıyla alınmış güncel araştırma aşağıdadır. Güncel iddiaları buna dayandır. Yalnızca bağlantı listeleme; her önemli bulgu veya haber için başlık, özet ve tarihten güvenle çıkarılabilen olayı açıkla. Kaynakta olmayan ayrıntıyı uydurma ve verilen bağlantıları yanıtın sonunda koru:\n", "Current web research for this turn is below. Ground current claims in it. Do not merely list links: explain what happened for each important finding or story using only what can safely be derived from its title, summary, and date. Do not invent absent details, and keep the provided links at the end:\n") + webText
    : "";
  const sys = [personaSystem, modePrefix, memoryText ? ui(language, "Kullanıcı hakkında hatırladıkların:\n", "What you remember about the user:\n") + memoryText : "", webContext]
    .filter(Boolean).join("\n\n");
  const body = msgs.filter((m) => !m.frozen && m.role !== "system").map((m) => ({
    role: m.role,
    // Vision bridge: non-vision models receive the Gemini description as text.
    content: m.imageDesc ? m.text + ui(language, "\n\n[Kullanıcı bir görsel ekledi. Gemini görsel köprüsünün açıklaması:]\n", "\n\n[The user attached an image. Description from the Gemini vision bridge:]\n") + m.imageDesc : m.text,
  }));
  // A genuinely instruction-free conversation must not send even an empty
  // system message. Some providers still tokenize or interpret that message.
  return sys ? [{ role: "system", content: sys }, ...body] : body;
}

// Shared SSE reader. Robust to partial chunks; malformed frames are skipped, never crash.
async function readSSE(body: ReadableStream<Uint8Array>, onObj: (o: any) => void) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const consume = (raw: string) => {
    const line = raw.trim();
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    try { onObj(JSON.parse(data)); } catch (err) {
      // Ignore malformed JSON frames, but do not swallow errors raised while
      // processing a valid provider event.
      if (err instanceof SyntaxError) return;
      throw err;
    }
  };
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      consume(buf.slice(0, idx));
      buf = buf.slice(idx + 1);
    }
  }
  // A few compatible APIs close the stream without a trailing newline.
  // Flush the decoder and process that final frame instead of losing it.
  buf += dec.decode();
  if (buf.trim()) consume(buf);
}

async function errorText(res: Response) {
  const raw = await res.text();
  try { return JSON.parse(raw)?.error || raw; } catch { return raw; }
}

export async function stream(p: ProviderCfg, context: any[], ctx: StreamCtx, thinking?: ThinkingLevel, web = false, language: Language = "tr"): Promise<{ webUsed: boolean }> {
  const res = await fetch("/api/ustura/chat", {
    method: "POST",
    signal: ctx.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: p, context, thinking, web }),
  });
  if (!res.ok || !res.body) throw new Error((await errorText(res)) || `${p.name} ${res.status}`);

  const webSources = new Map<string, string>();
  let answerSeen = false;
  await readSSE(res.body, (obj) => {
    if (obj?.error) throw new Error(obj.error?.message || String(obj.error));
    if (p.kind === "gemini") {
      const chunks = obj?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      for (const chunk of chunks) {
        const uri = String(chunk?.web?.uri || "");
        if (/^https?:\/\//i.test(uri)) webSources.set(uri, String(chunk?.web?.title || new URL(uri).hostname));
      }
      // Gemini marks reasoning parts with thought:true; keep them out of the answer text.
      const parts = obj?.candidates?.[0]?.content?.parts || [];
      for (const x of parts) {
        if (!x.text) continue;
        if (x.thought) ctx.onReason({ kind: "think", text: x.text });
        else { answerSeen = true; ctx.onDelta(x.text); }
      }
      return;
    }
    const d = obj?.choices?.[0]?.delta;
    if (d?.content) ctx.onDelta(d.content);
    const reason = d?.reasoning_content || d?.reasoning;
    if (reason) ctx.onReason({ kind: "think", text: typeof reason === "string" ? reason : JSON.stringify(reason) });
  });
  if (answerSeen && webSources.size) {
    const links = [...webSources].slice(0, 8).map(([uri, title], i) => `${i + 1}. [${title.replace(/[\[\]]/g, "")}](${uri})`).join("\n");
    ctx.onDelta("\n\n### " + ui(language, "Web kaynakları", "Web sources") + "\n" + links);
  }
  return { webUsed: webSources.size > 0 };
}

// Non-Gemini providers receive one grounded Gemini research result as context.
export async function researchWeb(
  query: string,
  language: Language = "tr",
  relatedMessages: string[] = [],
  cached?: { query: string; text: string },
): Promise<{ text: string; provider: "google" | "tavily" | "brave"; action: "search" | "reuse" | "skip"; query: string }> {
  const res = await fetch("/api/ustura/web", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      language,
      relatedMessages: relatedMessages.slice(-2).map((text) => String(text || "").slice(0, 500)),
      cached: cached?.text ? { query: cached.query.slice(0, 300), text: cached.text.slice(0, 10_000) } : undefined,
    }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    const provider = String(error?.provider || ui(language, "Web sağlayıcısı", "Web provider"));
    const messages: Record<string, [string, string]> = {
      missing_api_key: [`${provider} API anahtarı gerekli.`, `${provider} requires an API key.`],
      authentication: [`${provider} API anahtarı geçersiz veya yetkisiz.`, `${provider} API key is invalid or unauthorized.`],
      rate_limit: [`${provider} kota ya da hız sınırına ulaştı.`, `${provider} reached its quota or rate limit.`],
      timeout: [`${provider} isteği zaman aşımına uğradı.`, `${provider} request timed out.`],
      aborted: [`${provider} isteği iptal edildi.`, `${provider} request was cancelled.`],
      network: [`${provider} bağlantı hatası oluştu.`, `${provider} connection failed.`],
      invalid_request: [`${provider} arama isteğini reddetti.`, `${provider} rejected the search request.`],
      invalid_response: [`${provider} geçerli sonuç döndürmedi.`, `${provider} returned no valid results.`],
      provider_error: [`${provider} araması başarısız oldu.`, `${provider} search failed.`],
    };
    const pair = messages[String(error?.code || "")];
    throw new Error(pair ? ui(language, pair[0], pair[1]) : String(error?.error || `${res.status} ${res.statusText}`));
  }
  const data = await res.json();
  const action = data.action === "reuse" ? "reuse" : data.action === "skip" ? "skip" : "search";
  const text = String(data.text || "").trim();
  if (action !== "skip" && !text) throw new Error(ui(language, "Web araştırması boş döndü.", "Web research returned no results."));
  return {
    text,
    provider: data.provider === "tavily" ? "tavily" : data.provider === "brave" ? "brave" : "google",
    action,
    query: String(data.query || query).trim().slice(0, 300),
  };
}

// Vision bridge: Gemini describes the image; the text works for every provider.
export async function describeImage(image: string, mime: string): Promise<string> {
  const res = await fetch("/api/ustura/vision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image, mime }),
  });
  if (!res.ok) throw new Error(await errorText(res));
  const data = await res.json();
  return String(data.text || "");
}
