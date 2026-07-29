import type { Msg, ProviderCfg, ReasonNode, ThinkingLevel } from "./lib";

export interface StreamCtx {
  onDelta: (t: string) => void;
  onReason: (n: ReasonNode) => void;
  signal: AbortSignal;
}

// Build visible context (respect frozen messages).
export function buildContext(personaSystem: string, modePrefix: string, msgs: Msg[], memoryText: string) {
  const sys = [personaSystem, modePrefix, memoryText ? "Kullanıcı hakkında hatırladıkların:\n" + memoryText : ""]
    .filter(Boolean).join("\n\n");
  const body = msgs.filter((m) => !m.frozen && m.role !== "system").map((m) => ({
    role: m.role,
    // Vision bridge: non-vision models receive the Gemini description as text.
    content: m.imageDesc ? m.text + "\n\n[Kullanıcı bir görsel ekledi. Gemini görsel köprüsünün açıklaması:]\n" + m.imageDesc : m.text,
  }));
  return [{ role: "system", content: sys }, ...body];
}

// Shared SSE reader. Robust to partial chunks; malformed frames are skipped, never crash.
async function readSSE(body: ReadableStream<Uint8Array>, onObj: (o: any) => void) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try { onObj(JSON.parse(data)); } catch { /* skip bad frame */ }
    }
  }
}

async function errorText(res: Response) {
  const raw = await res.text();
  try { return JSON.parse(raw)?.error || raw; } catch { return raw; }
}

export async function stream(p: ProviderCfg, context: any[], ctx: StreamCtx, thinking?: ThinkingLevel) {
  const res = await fetch("/api/ustura/chat", {
    method: "POST",
    signal: ctx.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: p, context, thinking }),
  });
  if (!res.ok || !res.body) throw new Error((await errorText(res)) || `${p.name} ${res.status}`);

  await readSSE(res.body, (obj) => {
    if (p.kind === "gemini") {
      // Gemini marks reasoning parts with thought:true; keep them out of the answer text.
      const parts = obj?.candidates?.[0]?.content?.parts || [];
      for (const x of parts) {
        if (!x.text) continue;
        if (x.thought) ctx.onReason({ kind: "think", text: x.text });
        else ctx.onDelta(x.text);
      }
      return;
    }
    const d = obj?.choices?.[0]?.delta;
    if (d?.content) ctx.onDelta(d.content);
    const reason = d?.reasoning_content || d?.reasoning;
    if (reason) ctx.onReason({ kind: "think", text: typeof reason === "string" ? reason : JSON.stringify(reason) });
  });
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

// Cheap self-evaluation for calibration heat. Optional, never blocks UI.
export async function confidence(p: ProviderCfg, question: string, answer: string): Promise<number | null> {
  try {
    const res = await fetch("/api/ustura/confidence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: p, question, answer }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.score === "number" ? data.score : null;
  } catch { return null; }
}
