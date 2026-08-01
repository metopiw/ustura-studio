// Small, dependency-light helpers. No wasm tokenizer on purpose.
export const uid = () => Math.random().toString(36).slice(2, 10);

// Rough token estimate: chars/4. Honest approximation, NOT exact.
export const estTokens = (s: string) => Math.ceil((s || "").length / 4);

export type Role = "user" | "assistant" | "system";
export interface ReasonNode { kind: "think" | "tool" | "cut"; text: string; }
export interface Msg {
  id: string; role: Role; text: string; ts: number;
  model?: string; ms?: number;
  reasoning?: ReasonNode[];
  fresh?: "train" | "web";      // freshness badge
  frozen?: boolean;             // excluded from context budget
  pairId?: string;              // diff: two answers sharing one pairId render side-by-side
  providerName?: string;        // display name of the answering provider
  stopped?: boolean;            // user aborted the stream
  failed?: boolean;             // provider error / no answer
  image?: string;               // user-attached image (data URL, shown in bubble)
  imageDesc?: string;           // Gemini vision bridge output, sent to non-vision models
  webQuery?: string;            // resolved search topic, never shown as a chat message
  webContext?: string;          // bounded research cache for follow-up turns
}
export interface Persona { id: string; name: string; system: string; }
export type ProviderSource = "gemini" | "nvidia" | "openrouter" | "groq" | "cloudflare" | "cerebras" | "custom";
export type WebSearchProviderId = "google" | "tavily" | "brave";
export interface WebProviderInfo { id: WebSearchProviderId; name: string; }
export interface WebSettings {
  provider: WebSearchProviderId;
  hasKeys: Record<WebSearchProviderId, boolean>;
  supportedProviders: WebProviderInfo[];
  file: string;
}
export interface ProviderCfg {
  id: string;
  name: string;
  provider: ProviderSource;
  kind: "gemini" | "openai";
  key: string;
  hasKey?: boolean;
  model: string;
  baseUrl?: string;
}
export interface MemItem { id: string; text: string; ts: number; }
export interface ToastItem { id: string; text: string; }
export type Mode = "normal" | "skeptic" | "steelman" | "devil" | "firstprinciples" | "summarize";

export const MODES: { id: Mode; label: string; labelEn: string; prefix: string; prefixEn: string; desc: string; descEn: string }[] = [
  { id: "skeptic", label: "Şüpheci", labelEn: "Skeptic", desc: "Her iddiayı kanıtla sınar; dayanaksız noktaları ve zayıf halkaları açıkça işaretler.", descEn: "Tests every claim against evidence and clearly flags unsupported points and weak links.", prefix: "Tüm iddialara şüpheyle yaklaş; kanıt olmayanı işaret et, zayıf halkayı söyle.", prefixEn: "Approach every claim skeptically; flag unsupported statements and identify weak links." },
  { id: "steelman", label: "Çelik-adam", labelEn: "Steelman", desc: "Karşı görüşün en güçlü, en adil hâlini kurar; ancak ondan sonra yanıtlar.", descEn: "Builds the strongest, fairest version of the opposing view before responding.", prefix: "Karşı görüşün en güçlü, en adil halini kur, sonra ancak yanıtla.", prefixEn: "Build the strongest and fairest version of the opposing view before responding." },
  { id: "devil", label: "Şeytanın avukatı", labelEn: "Devil's advocate", desc: "Baskın varsayıma karşı en sert karşı argümanı üretir.", descEn: "Produces the strongest counterargument to the dominant assumption.", prefix: "Baskın varsayıma karşı en sert karşı-argümanı üret.", prefixEn: "Produce the strongest counterargument to the dominant assumption." },
  { id: "firstprinciples", label: "İlk prensip", labelEn: "First principles", desc: "Ezberi bırakır; sorunu kök doğrulara indirip oradan yeniden türetir.", descEn: "Reduces the problem to fundamental truths and rebuilds from there.", prefix: "Ezberi bırak; problemi kök doğrulara indirge, oradan türet.", prefixEn: "Reduce the problem to fundamental truths and derive the answer from them." },
  { id: "summarize", label: "Özet", labelEn: "Summary", desc: "Uzun yazmaz; konunun en yoğun, en kısa özetini verir.", descEn: "Returns the shortest high-density summary without unnecessary length.", prefix: "Uzun olma; en yoğun, en kısa özeti ver.", prefixEn: "Be concise; provide the shortest high-density summary." },
];

export const MODE_NORMAL_DESC = "Ek talimat yok; model soruyu olduğu gibi yanıtlar.";
export const MODE_NORMAL_DESC_EN = "No extra instruction; the model answers the question as given.";
export const modeLabel = (mode: (typeof MODES)[number], language: Language) => language === "en" ? mode.labelEn : mode.label;
export const modeDesc = (mode: (typeof MODES)[number], language: Language) => language === "en" ? mode.descEn : mode.desc;
export const modePrefix = (mode: (typeof MODES)[number], language: Language) => language === "en" ? mode.prefixEn : mode.prefix;

// Thinking effort levels. Sent best-effort; server retries without them if unsupported.
export type ThinkingLevel = "off" | "low" | "medium" | "high" | "xhigh" | "max";
export const THINKING: { id: ThinkingLevel; label: string; labelEn: string; desc: string; descEn: string }[] = [
  { id: "off", label: "Kapalı", labelEn: "Off", desc: "Model düşünmeden doğrudan yanıtlar; en hızlısı.", descEn: "Answers directly without extended reasoning; fastest." },
  { id: "low", label: "Düşük", labelEn: "Low", desc: "Kısa bir düşünme; hızlı yanıt.", descEn: "Brief reasoning for a fast response." },
  { id: "medium", label: "Orta", labelEn: "Medium", desc: "Dengeli düşünme süresi (önerilen).", descEn: "Balanced reasoning time (recommended)." },
  { id: "high", label: "Yüksek", labelEn: "High", desc: "Derin düşünme; daha isabetli, daha yavaş.", descEn: "Deeper reasoning; more accurate and slower." },
  { id: "xhigh", label: "Çok yüksek", labelEn: "Very high", desc: "Zor problemler için uzun düşünme.", descEn: "Extended reasoning for difficult problems." },
  { id: "max", label: "Maks", labelEn: "Max", desc: "En derin düşünme; en yavaş seçenek.", descEn: "Deepest reasoning; slowest option." },
];
export const thinkingLabel = (thinking: (typeof THINKING)[number], language: Language) => language === "en" ? thinking.labelEn : thinking.label;
export const thinkingDesc = (thinking: (typeof THINKING)[number], language: Language) => language === "en" ? thinking.descEn : thinking.desc;

export const fmtDur = (ms?: number, language: Language = "tr") =>
  ms == null ? "" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} ${language === "en" ? "s" : "sn"}`;

export const fmtDate = (ts: number, language: Language = "tr") =>
  new Date(ts).toLocaleString(language === "en" ? "en-US" : "tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

// naive similarity for transparent memory (no vector DB): token overlap ratio.
export const similarity = (a: string, b: string) => {
  const ta = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const tb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0; ta.forEach((t) => tb.has(t) && inter++);
  return inter / Math.max(ta.size, tb.size);
};

const LEGACY_KEY = "ustura.v1";
const normalizeProvider = (p: any): ProviderCfg => {
  const known: ProviderSource[] = ["gemini", "nvidia", "openrouter", "groq", "cloudflare", "cerebras", "custom"];
  const provider: ProviderSource = known.includes(p?.provider) ? p.provider : (p?.kind === "gemini" ? "gemini" : p?.baseUrl?.includes("groq") ? "groq" : p?.baseUrl?.includes("nvidia") ? "nvidia" : p?.baseUrl?.includes("openrouter") ? "openrouter" : p?.baseUrl?.includes("cloudflare") ? "cloudflare" : p?.baseUrl?.includes("cerebras") ? "cerebras" : "custom");
  return {
    id: p?.id || uid(),
    name: p?.name || provider,
    provider,
    kind: provider === "gemini" ? "gemini" : "openai",
    key: p?.key || "",
    hasKey: Boolean(p?.hasKey || p?.key),
    model: p?.model || "",
    baseUrl: p?.baseUrl,
  };
};

function scrubLegacyBrowserStore() {
  try { localStorage.removeItem(LEGACY_KEY); } catch { /* browser storage unavailable */ }
}

async function readJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `${res.status} ${res.statusText}`);
  return data;
}

export const bridge = {
  readStore: async (): Promise<any> => {
    scrubLegacyBrowserStore();
    const [storeResult, providerResult, webSettings] = await Promise.all([
      fetch("/api/ustura/store").then(readJson),
      fetch("/api/ustura/providers").then(readJson),
      fetch("/api/ustura/web-settings").then(readJson),
    ]);
    const store = storeResult?.store || {};
    const providers = (providerResult?.providers || []).map(normalizeProvider);
    return { ...store, webSettings, settings: { ...(store.settings || {}), providers } };
  },
  writeStore: async (d: any): Promise<boolean> => {
    scrubLegacyBrowserStore();
    const providers: ProviderCfg[] = (d?.settings?.providers || []).map(normalizeProvider);
    const sanitizedProviders = providers.map(({ key: _key, ...p }) => ({ ...p, key: "" }));
    const store = { ...d, settings: { ...(d.settings || {}), providers: sanitizedProviders } };

    const [storeRes, providerRes] = await Promise.all([
      fetch("/api/ustura/store", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store }),
      }),
      fetch("/api/ustura/providers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providers }),
      }),
    ]);
    await Promise.all([readJson(storeRes), readJson(providerRes)]);
    return true;
  },
  writeWebSettings: async (provider: WebSearchProviderId, apiKey = "", deleteKey = false): Promise<WebSettings> => {
    const res = await fetch("/api/ustura/web-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, apiKey, deleteKey }),
    });
    return readJson(res);
  },
};
import type { Language } from "./i18n";
