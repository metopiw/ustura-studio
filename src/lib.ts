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
  confidence?: number;          // 0..1 calibration heat
  fresh?: "train" | "web";      // freshness badge
  frozen?: boolean;             // excluded from context budget
  pairId?: string;              // diff: two answers sharing one pairId render side-by-side
  providerName?: string;        // display name of the answering provider
  stopped?: boolean;            // user aborted the stream
  failed?: boolean;             // provider error / no answer
  image?: string;               // user-attached image (data URL, shown in bubble)
  imageDesc?: string;           // Gemini vision bridge output, sent to non-vision models
}
export interface Persona { id: string; name: string; system: string; }
export type ProviderSource = "gemini" | "nvidia" | "openrouter" | "groq" | "cloudflare" | "cerebras" | "custom";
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

export const MODES: { id: Mode; label: string; prefix: string; desc: string }[] = [
  { id: "skeptic", label: "Şüpheci", desc: "Her iddiayı kanıtla sınar; dayanaksız noktaları ve zayıf halkaları açıkça işaretler.", prefix: "Tüm iddialara şüpheyle yaklaş; kanıt olmayanı işaret et, zayıf halkayı söyle." },
  { id: "steelman", label: "Çelik-adam", desc: "Karşı görüşün en güçlü, en adil hâlini kurar; ancak ondan sonra yanıtlar.", prefix: "Karşı görüşün en güçlü, en adil halini kur, sonra ancak yanıtla." },
  { id: "devil", label: "Şeytanın avukatı", desc: "Baskın varsayıma karşı en sert karşı argümanı üretir.", prefix: "Baskın varsayıma karşı en sert karşı-argümanı üret." },
  { id: "firstprinciples", label: "İlk prensip", desc: "Ezberi bırakır; sorunu kök doğrulara indirip oradan yeniden türetir.", prefix: "Ezberi bırak; problemi kök doğrulara indirge, oradan türet." },
  { id: "summarize", label: "Özet", desc: "Uzun yazmaz; konunun en yoğun, en kısa özetini verir.", prefix: "Uzun olma; en yoğun, en kısa özeti ver." },
];

export const MODE_NORMAL_DESC = "Ek talimat yok; model soruyu olduğu gibi yanıtlar.";

// Thinking effort levels. Sent best-effort; server retries without them if unsupported.
export type ThinkingLevel = "off" | "low" | "medium" | "high" | "xhigh" | "max";
export const THINKING: { id: ThinkingLevel; label: string; desc: string }[] = [
  { id: "off", label: "Kapalı", desc: "Model düşünmeden doğrudan yanıtlar; en hızlısı." },
  { id: "low", label: "Düşük", desc: "Kısa bir düşünme; hızlı yanıt." },
  { id: "medium", label: "Orta", desc: "Dengeli düşünme süresi (önerilen)." },
  { id: "high", label: "Yüksek", desc: "Derin düşünme; daha isabetli, daha yavaş." },
  { id: "xhigh", label: "Çok yüksek", desc: "Zor problemler için uzun düşünme." },
  { id: "max", label: "Maks", desc: "En derin düşünme; en yavaş seçenek." },
];

export const fmtDur = (ms?: number) =>
  ms == null ? "" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} sn`;

export const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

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
  const provider: ProviderSource = p?.provider || (p?.kind === "gemini" ? "gemini" : p?.baseUrl?.includes("groq") ? "groq" : p?.baseUrl?.includes("nvidia") ? "nvidia" : p?.baseUrl?.includes("openrouter") ? "openrouter" : p?.baseUrl?.includes("cloudflare") ? "cloudflare" : p?.baseUrl?.includes("cerebras") ? "cerebras" : "custom");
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
    const [storeResult, providerResult] = await Promise.all([
      fetch("/api/ustura/store").then(readJson),
      fetch("/api/ustura/providers").then(readJson),
    ]);
    const store = storeResult?.store || {};
    const providers = (providerResult?.providers || []).map(normalizeProvider);
    return { ...store, settings: { ...(store.settings || {}), providers } };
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
};
