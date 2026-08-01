import { ProviderRegistry } from "../registry";
import type { SearchProviderId, WebSearchProvider } from "../types";
import { BraveSearchProvider } from "./brave";
import { GoogleSearchProvider } from "./google";
import { TavilySearchProvider } from "./tavily";

export type SearchProviderKeys = Partial<Record<SearchProviderId, string>>;

export const SUPPORTED_SEARCH_PROVIDERS = [
  { id: "google", name: "Google Search" },
  { id: "tavily", name: "Tavily" },
  { id: "brave", name: "Brave Search" },
] as const;

export function createSearchRegistry(keys: SearchProviderKeys) {
  return new ProviderRegistry<WebSearchProvider>()
    .register({ id: "google", name: "Google Search", apiKey: keys.google || "", create: (key) => new GoogleSearchProvider(key) })
    .register({ id: "tavily", name: "Tavily", apiKey: keys.tavily || "", create: (key) => new TavilySearchProvider(key) })
    .register({ id: "brave", name: "Brave Search", apiKey: keys.brave || "", create: (key) => new BraveSearchProvider(key) });
}
