import { WebProviderError } from "../errors";
import { fetchJson } from "../http";
import type { SearchRequest, SearchResponse, WebSearchProvider } from "../types";

export class TavilySearchProvider implements WebSearchProvider {
  readonly id = "tavily" as const;
  readonly name = "Tavily";

  constructor(private readonly apiKey: string) {}

  async search(request: SearchRequest): Promise<SearchResponse> {
    const query = request.query.trim().slice(0, 600);
    if (!query) throw new WebProviderError("invalid_request", this.name, "Web araması için soru boş olamaz.", 400, false);
    const data = await fetchJson<any>(this.name, "https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        query,
        search_depth: "basic",
        max_results: Math.min(request.maxResults || 6, 6),
        include_answer: false,
        include_raw_content: false,
        include_images: false,
        topic: /haber|news|güncel|latest/i.test(query) ? "news" : "general",
      }),
    }, { timeoutMs: request.timeoutMs, signal: request.signal });

    const results = (Array.isArray(data?.results) ? data.results : []).flatMap((item: any) => {
      const url = String(item?.url || "").trim();
      const title = String(item?.title || "").replace(/[\[\]]/g, "").trim();
      if (!title || !/^https?:\/\//i.test(url)) return [];
      return [{
        title: title.slice(0, 180),
        url: url.slice(0, 500),
        snippet: String(item?.content || "").replace(/\s+/g, " ").trim().slice(0, 1_200),
        publishedAt: item?.published_date ? String(item.published_date).slice(0, 100) : undefined,
        score: Number.isFinite(item?.score) ? Number(item.score) : undefined,
        source: this.id,
      }];
    });
    return { provider: this.id, results };
  }
}
