import { WebProviderError, normalizeProviderHttpError } from "./errors";

interface FetchJsonOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

function retryAfterMs(value: string | null) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

export async function fetchJson<T>(provider: string, url: string, init: RequestInit, options: FetchJsonOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(options.timeoutMs || 15_000, 1_000), 60_000);
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
  let parentAborted = Boolean(options.signal?.aborted);
  const abortFromParent = () => { parentAborted = true; controller.abort("cancelled"); };
  if (parentAborted) controller.abort("cancelled");
  else options.signal?.addEventListener("abort", abortFromParent, { once: true });

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim();
      throw normalizeProviderHttpError(provider, response.status, detail, retryAfterMs(response.headers.get("retry-after")));
    }
    try {
      return await response.json() as T;
    } catch {
      throw new WebProviderError("invalid_response", provider, `${provider} geçersiz JSON yanıtı döndürdü.`, response.status, false);
    }
  } catch (error) {
    if (error instanceof WebProviderError) throw error;
    if (controller.signal.aborted) {
      if (parentAborted) throw new WebProviderError("aborted", provider, `${provider} isteği iptal edildi.`, undefined, false);
      throw new WebProviderError("timeout", provider, `${provider} isteği ${timeoutMs} ms içinde tamamlanmadı.`, undefined, true);
    }
    throw new WebProviderError("network", provider, `${provider} bağlantı hatası: ${error instanceof Error ? error.message : String(error)}`, undefined, true);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromParent);
  }
}
