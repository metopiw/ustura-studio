import { WebProviderError } from "./errors";
import { createSearchRegistry, SUPPORTED_SEARCH_PROVIDERS, type SearchProviderKeys } from "./providers/registry";
import type { SearchProviderId, SearchRequest, SearchResponse, SearchResult, WebLanguage } from "./types";

export { SUPPORTED_SEARCH_PROVIDERS };
export type { SearchProviderId, SearchRequest, SearchResult };

function normalizeResults(results: SearchResult[], maxResults = 6) {
  const seen = new Set<string>();
  const seenTitles = new Set<string>();
  return results.flatMap((result) => {
    try {
      const parsed = new URL(result.url);
      parsed.hash = "";
      for (const key of [...parsed.searchParams.keys()]) {
        if (/^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$)/i.test(key)) parsed.searchParams.delete(key);
      }
      const url = parsed.toString().slice(0, 500);
      const key = url.replace(/\/$/, "").toLocaleLowerCase("en-US");
      const titleKey = result.title.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (seen.has(key) || (titleKey && seenTitles.has(titleKey))) return [];
      seen.add(key);
      if (titleKey) seenTitles.add(titleKey);
      return [{
        ...result,
        title: result.title.replace(/\s+/g, " ").trim().slice(0, 180),
        url,
        snippet: result.snippet.replace(/\s+/g, " ").trim().slice(0, 1_200),
      }];
    } catch { return []; }
  }).slice(0, Math.min(maxResults, 6));
}

export async function runWebSearch(providerId: SearchProviderId, keys: SearchProviderKeys, request: SearchRequest): Promise<SearchResponse> {
  const provider = createSearchRegistry(keys).require(providerId);
  const response = await provider.search({ ...request, maxResults: Math.min(request.maxResults || 6, 6) });
  const results = normalizeResults(response.results, request.maxResults);
  const answer = response.answer?.trim().slice(0, 5_500);
  if (!results.length && !answer) throw new WebProviderError("invalid_response", provider.name, `${provider.name} sonuç döndürmedi.`, 502, true);
  return { ...response, answer, results };
}

export function formatSearchContext(response: SearchResponse, language: WebLanguage) {
  const en = language === "en";
  const intro = en
    ? `${response.provider} web search. Use only the bounded evidence below; do not invent missing details.`
    : `${response.provider} web araması. Yalnızca aşağıdaki sınırlı kanıtı kullan; eksik ayrıntı uydurma.`;
  const sourceBlock = response.results.length
    ? `### ${en ? "Web sources" : "Web kaynakları"}\n` + response.results.map((result, index) => `${index + 1}. [${result.title.replace(/[\[\]]/g, "")}](${result.url})`).join("\n")
    : "";
  const blocks: string[] = [intro];
  if (response.answer) blocks.push(response.answer.slice(0, Math.max(0, 9_800 - sourceBlock.length - intro.length)));

  let used = blocks.join("\n\n").length;
  for (const [index, result] of response.results.entries()) {
    const domain = new URL(result.url).hostname;
    const block = en
      ? `${index + 1}. ${result.title}${result.publishedAt ? `\nPublished: ${result.publishedAt}` : ""}${result.snippet ? `\nSnippet: ${result.snippet}` : ""}\nSource domain: ${domain}`
      : `${index + 1}. ${result.title}${result.publishedAt ? `\nYayın: ${result.publishedAt}` : ""}${result.snippet ? `\nÖzet: ${result.snippet}` : ""}\nKaynak alan adı: ${domain}`;
    if (used + block.length + sourceBlock.length + 4 > 10_000) break;
    blocks.push(block);
    used += block.length + 2;
  }

  if (sourceBlock) blocks.push(sourceBlock);
  return blocks.join("\n\n");
}
