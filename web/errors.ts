export type WebProviderErrorCode =
  | "missing_api_key"
  | "authentication"
  | "rate_limit"
  | "timeout"
  | "aborted"
  | "invalid_request"
  | "network"
  | "invalid_response"
  | "provider_error";

export class WebProviderError extends Error {
  constructor(
    public readonly code: WebProviderErrorCode,
    public readonly provider: string,
    message: string,
    public readonly status?: number,
    public readonly retryable = false,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "WebProviderError";
  }
}

export function missingApiKey(provider: string) {
  return new WebProviderError("missing_api_key", provider, `${provider} API anahtarı gerekli.`, 400, false);
}

export function normalizeProviderHttpError(provider: string, status: number, detail: string, retryAfterMs?: number) {
  const suffix = detail ? `: ${detail.slice(0, 500)}` : "";
  if (status === 401 || status === 403) return new WebProviderError("authentication", provider, `${provider} API anahtarı geçersiz veya bu servise erişemiyor${suffix}`, status, false);
  if (status === 429) return new WebProviderError("rate_limit", provider, `${provider} kota ya da hız sınırına ulaştı${suffix}`, status, true, retryAfterMs);
  if (status === 408) return new WebProviderError("timeout", provider, `${provider} isteği zaman aşımına uğradı${suffix}`, status, true);
  if (status === 400 || status === 422) return new WebProviderError("invalid_request", provider, `${provider} isteği geçersiz${suffix}`, status, false);
  if (status >= 500) return new WebProviderError("provider_error", provider, `${provider} geçici servis hatası${suffix}`, status, true);
  return new WebProviderError("provider_error", provider, `${provider} araması başarısız${suffix}`, status, false);
}

export function serializeWebProviderError(error: unknown) {
  if (error instanceof WebProviderError) {
    return {
      error: error.message,
      code: error.code,
      provider: error.provider,
      status: error.status,
      retryable: error.retryable,
      retryAfterMs: error.retryAfterMs,
    };
  }
  return { error: error instanceof Error ? error.message : String(error), code: "provider_error", retryable: false };
}
