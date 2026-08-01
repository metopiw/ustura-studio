import { formatSearchContext, runWebSearch } from "../web/index";
import { WebProviderError } from "../web/errors";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.includes("generativelanguage.googleapis.com")) {
    return Response.json({ candidates: [{ content: { parts: [{ text: "Google grounded answer" }] }, groundingMetadata: { groundingChunks: [{ web: { title: "Google source", uri: "https://example.com/google" } }] } }] });
  }
  if (url.includes("api.tavily.com")) {
    if (String(init?.body || "").includes("abort-test")) {
      return await new Promise<Response>((_resolve, reject) => {
        if (init?.signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      });
    }
    return Response.json({ results: [{ title: "Tavily result", url: "https://example.com/tavily", content: "Tavily snippet", score: 0.9 }] });
  }
  if (url.includes("api.search.brave.com")) {
    if (url.includes("rate-limit")) return new Response("quota", { status: 429, headers: { "retry-after": "2" } });
    return Response.json({ web: { results: [{ title: "Brave result", url: "https://example.com/brave", description: "Brave snippet" }] } });
  }
  return new Response("not found", { status: 404 });
};

try {
  let missing: unknown;
  try { await runWebSearch("tavily", {}, { query: "test" }); } catch (error) { missing = error; }
  assert(missing instanceof WebProviderError && missing.code === "missing_api_key", "Missing keys must use the common error type");

  const google = await runWebSearch("google", { google: "test" }, { query: "test", maxResults: 6, language: "tr" });
  assert(google.answer === "Google grounded answer" && google.results[0]?.source === "google", "Google adapter normalization failed");

  const tavily = await runWebSearch("tavily", { tavily: "test" }, { query: "test", maxResults: 6, language: "tr" });
  assert(tavily.results[0]?.snippet === "Tavily snippet" && tavily.results[0]?.source === "tavily", "Tavily adapter normalization failed");

  const brave = await runWebSearch("brave", { brave: "test" }, { query: "test", maxResults: 6, language: "tr" });
  assert(brave.results[0]?.snippet === "Brave snippet" && brave.results[0]?.source === "brave", "Brave adapter normalization failed");

  const bounded = formatSearchContext({ provider: "tavily", results: Array.from({ length: 6 }, (_, index) => ({
    title: `Result ${index}`,
    url: `https://example.com/${index}`,
    snippet: "x".repeat(1_200),
    source: "tavily" as const,
  })) }, "tr");
  assert(bounded.length <= 10_000 && bounded.includes("### Web kaynakları"), "Web context must stay bounded without dropping sources");

  let limited: unknown;
  try { await runWebSearch("brave", { brave: "test" }, { query: "rate-limit", language: "tr" }); } catch (error) { limited = error; }
  assert(limited instanceof WebProviderError && limited.code === "rate_limit" && limited.retryAfterMs === 2_000, "Rate limits must use the common error type");

  const controller = new AbortController();
  controller.abort();
  let aborted: unknown;
  try { await runWebSearch("tavily", { tavily: "test" }, { query: "abort-test", language: "tr", signal: controller.signal }); } catch (error) { aborted = error; }
  assert(aborted instanceof WebProviderError && aborted.code === "aborted", "AbortController cancellation must use the common error type");

  process.stdout.write("web provider smoke tests passed\n");
} finally {
  globalThis.fetch = originalFetch;
}
