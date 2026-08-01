import { WebProviderError } from "../errors";
import { fetchJson } from "../http";
import type { SearchRequest, SearchResponse, WebSearchProvider } from "../types";

export class BraveSearchProvider implements WebSearchProvider {
  readonly id = "brave" as const;
  readonly name = "Brave Search";

  constructor(private readonly apiKey: string) {}

  async search(request: SearchRequest): Promise<SearchResponse> {
    const query = request.query.trim().slice(0, 600);
    if (!query) throw new WebProviderError("invalid_request", this.name, "Web araması için soru boş olamaz.", 400, false);
    const params = new URLSearchParams({
      q: query,
      count: String(Math.min(request.maxResults || 6, 6)),
      search_lang: request.language === "en" ? "en" : "tr",
      country: (request.country || (request.language === "en" ? "US" : "TR")).toUpperCase(),
      safesearch: request.safeSearch === "off" ? "off" : request.safeSearch === "strict" ? "strict" : "moderate",
    });
    if (request.freshness) params.set("freshness", request.freshness === "day" ? "pd" : request.freshness === "week" ? "pw" : request.freshness === "month" ? "pm" : "py");
    const data = await fetchJson<any>(this.name, `https://api.search.brave.com/res/v1/web/search?${params}`, {
      method: "GET",
      headers: { Accept: "application/json", "X-Subscription-Token": this.apiKey },
    }, { timeoutMs: request.timeoutMs, signal: request.signal });

    const results = (Array.isArray(data?.web?.results) ? data.web.results : []).flatMap((item: any) => {
      const url = String(item?.url || "").trim();
      const title = String(item?.title || "").replace(/[\[\]]/g, "").trim();
      if (!title || !/^https?:\/\//i.test(url)) return [];
      return [{
        title: title.slice(0, 180),
        url: url.slice(0, 500),
        snippet: String(item?.description || item?.extra_snippets?.[0] || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1_200),
        publishedAt: item?.page_age ? String(item.page_age).slice(0, 100) : undefined,
        source: this.id,
      }];
    });
    return { provider: this.id, results };
  }
}
