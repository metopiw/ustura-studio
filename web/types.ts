export type SearchProviderId = "google" | "tavily" | "brave" | "exa" | "tinyfish" | "langsearch";
export type ReaderProviderId = "jina" | "spider" | "exa-contents" | "tinyfish-fetch";
export type WebLanguage = "tr" | "en";

export interface SearchRequest {
  query: string;
  maxResults?: number;
  language?: WebLanguage;
  country?: string;
  freshness?: "day" | "week" | "month" | "year";
  safeSearch?: "off" | "moderate" | "strict";
  timeoutMs?: number;
  signal?: AbortSignal;
}
export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
  source: SearchProviderId;
  score?: number;
}

export interface SearchResponse {
  provider: SearchProviderId;
  results: SearchResult[];
  answer?: string;
}

export interface WebSearchProvider {
  readonly id: SearchProviderId;
  readonly name: string;
  search(request: SearchRequest): Promise<SearchResponse>;
}

export interface ReadRequest {
  urls: string[];
  maxCharactersPerPage?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ReadResult {
  url: string;
  title?: string;
  text: string;
  provider: ReaderProviderId;
}

export interface WebReaderProvider {
  readonly id: ReaderProviderId;
  readonly name: string;
  read(request: ReadRequest): Promise<ReadResult[]>;
}
