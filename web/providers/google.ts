import { WebProviderError } from "../errors";
import { fetchJson } from "../http";
import type { SearchRequest, SearchResponse, SearchResult, WebSearchProvider } from "../types";

export class GoogleSearchProvider implements WebSearchProvider {
  readonly id = "google" as const;
  readonly name = "Google Search";

  constructor(private readonly apiKey: string) {}

  async search(request: SearchRequest): Promise<SearchResponse> {
    const query = request.query.trim().slice(0, 4_000);
    if (!query) throw new WebProviderError("invalid_request", this.name, "Web araması için soru boş olamaz.", 400, false);
    const language = request.language === "en" ? "en" : "tr";
    const model = "gemini-3.1-flash-lite";
    const data = await fetchJson<any>(
      this.name,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: language === "en"
            ? `Today is ${new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" })}. Search the web for this question and prepare a concise factual English research note for another AI. State dates explicitly. Question:\n\n${query}`
            : `Bugün ${new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" })}. Bu soru için web'de arama yap ve başka bir yapay zekânın kullanabileceği kısa, olgusal Türkçe araştırma notu hazırla. Tarihleri açık yaz. Soru:\n\n${query}` }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
        }),
      },
      { timeoutMs: request.timeoutMs, signal: request.signal },
    );

    const candidate = data?.candidates?.[0];
    const answer = (candidate?.content?.parts || []).filter((part: any) => !part.thought).map((part: any) => String(part.text || "")).join("").trim().slice(0, 5_500);
    if (!answer) throw new WebProviderError("invalid_response", this.name, "Google Search boş yanıt döndürdü.", 502, true);

    const seen = new Set<string>();
    const results: SearchResult[] = (candidate?.groundingMetadata?.groundingChunks || []).flatMap((chunk: any) => {
      const rawUrl = String(chunk?.web?.uri || "").trim();
      if (!/^https?:\/\//i.test(rawUrl) || seen.has(rawUrl)) return [];
      try {
        const url = new URL(rawUrl).toString().slice(0, 500);
        seen.add(rawUrl);
        return [{ title: String(chunk?.web?.title || new URL(url).hostname).replace(/[\[\]]/g, "").slice(0, 180), url, snippet: "", source: this.id }];
      } catch { return []; }
    }).slice(0, Math.min(request.maxResults || 6, 6));
    return { provider: this.id, answer, results };
  }
}
