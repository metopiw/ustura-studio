import { useEffect, useMemo, useRef, useState } from "react";
import { diffLines } from "diff";
import { useStore } from "./store";
import { uid, fmtDate, MODES, MODE_NORMAL_DESC, MODE_NORMAL_DESC_EN, modeDesc, modeLabel, type ProviderCfg, type ProviderSource, type Persona, type MemItem, type WebSearchProviderId } from "./lib";
import { ui } from "./i18n";

export type SettingsSection = "providers" | "web" | "general" | "personas" | "help";

function useUi() {
  const language = useStore((s) => s.language);
  return { language, t: (tr: string, en: string) => ui(language, tr, en) };
}

/* ============================================================
   Command palette (Ctrl K)
   ============================================================ */
export function CommandPalette({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { palette, togglePalette, personas, convs, setActive, setMode, toggleDiff, toggleMem, newConv, active } = useStore();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const { t, language } = useUi();

  useEffect(() => { if (palette) { setQ(""); setSel(0); setTimeout(() => ref.current?.focus(), 0); } }, [palette]);

  const cmds = useMemo(() => {
    const base: { k: string; label: string; desc?: string; run: () => void }[] = [
      { k: t("sohbet", "chat"), label: t("Yeni sohbet", "New chat"), run: () => newConv() },
      ...convs.slice(0, 8).map((c) => ({ k: t("sohbet", "chat"), label: t("Sohbete git: ", "Go to chat: ") + c.title, run: () => setActive(c.id) })),
      { k: t("mod", "mode"), label: t("Mod: Normal", "Mode: Normal"), desc: language === "en" ? MODE_NORMAL_DESC_EN : MODE_NORMAL_DESC, run: () => setMode("normal" as const) },
      ...MODES.map((m) => ({ k: t("mod", "mode"), label: t("Mod: ", "Mode: ") + modeLabel(m, language), desc: modeDesc(m, language), run: () => setMode(m.id) })),
      ...personas.map((p) => ({ k: "persona", label: "Persona → " + (p.id === "std" ? t("Standart", "Standard") : p.name), desc: p.system.slice(0, 60), run: () => useStore.getState().setPersona(active, p.id) })),
      { k: t("araç", "tool"), label: t("Karşılaştırmayı aç / kapat", "Toggle compare"), desc: t("Aynı soruyu iki sağlayıcıya sorar", "Ask two providers the same question"), run: () => toggleDiff() },
      { k: t("araç", "tool"), label: t("Bellek defterini aç", "Open memory notebook"), desc: t("Kalıcı notları görüntüle / ekle", "View or add persistent notes"), run: () => toggleMem() },
      { k: t("ayar", "setting"), label: t("Ayarlar: Sağlayıcılar", "Settings: Providers"), run: () => onSettings("providers") },
      { k: t("ayar", "setting"), label: t("Ayarlar: Web araması", "Settings: Web search"), run: () => onSettings("web") },
      { k: t("ayar", "setting"), label: t("Ayarlar: Genel", "Settings: General"), run: () => onSettings("general") },
      { k: t("ayar", "setting"), label: t("Ayarlar: Personalar", "Settings: Personas"), run: () => onSettings("personas") },
      { k: t("ayar", "setting"), label: t("Yardım & Hakkında", "Help & About"), run: () => onSettings("help") },
    ];
    const f = q.trim().toLowerCase();
    return f ? base.filter((c) => (c.label + " " + (c.desc || "")).toLowerCase().includes(f)) : base;
  }, [q, personas, convs, active, language]);

  useEffect(() => setSel(0), [q]);
  if (!palette) return null;
  const run = (i: number) => { const c = cmds[i]; if (c) { c.run(); togglePalette(); } };

  return (
    <div className="overlay" onClick={togglePalette}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <div className="palette-in">
          <input
            ref={ref}
            value={q}
            placeholder={t("Komut, mod, persona veya sohbet ara…", "Search commands, modes, personas, or chats…")}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(cmds.length - 1, s + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              if (e.key === "Enter") run(sel);
              if (e.key === "Escape") togglePalette();
            }}
          />
          <kbd>esc</kbd>
        </div>
        <div className="list">
          {cmds.map((c, i) => (
            <div key={i} className={"item" + (i === sel ? " sel" : "")} onMouseEnter={() => setSel(i)} onClick={() => run(i)}>
              <div className="item-main">
                <span className="item-t">{c.label}</span>
                {c.desc && <span className="item-d">{c.desc}</span>}
              </div>
              <span className="k">{c.k}</span>
            </div>
          ))}
          {!cmds.length && <div className="item"><span style={{ opacity: .5 }}>{t("Sonuç yok", "No results")}</span></div>}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Memory drawer
   ============================================================ */
export function MemoryPanel() {
  const { memPanel, toggleMem, memory, delMemory, addMemory } = useStore();
  const [t, setT] = useState("");
  const { t: tr, language } = useUi();
  if (!memPanel) return null;
  return (
    <>
      <div className="overlay clear" onClick={toggleMem} />
      <div className="drawer">
        <header>
          <div>
            <h3>{tr("Bellek defteri", "Memory notebook")}</h3>
            <p>{tr("Buraya yazdıklarınız, sorunuzla ilgiliyse modele “hatırlatma” olarak eklenir. Bilgisayarınızda sohbet gecmisi klasörüne kaydedilir; tarayıcı deposu kullanılmaz.", "Notes written here are added as reminders when relevant to your question. They are saved in the sohbet gecmisi folder on your computer; browser storage is not used.")}</p>
          </div>
          <button className="iconbtn" onClick={toggleMem} title={tr("Kapat", "Close")}>✕</button>
        </header>
        <div className="drawer-body">
          <div className="mem-add">
            <textarea rows={2} placeholder={tr("Örn: Adım Deniz, İzmir'de yaşıyorum…", "Example: My name is Deniz and I live in Izmir…")} value={t} onChange={(e) => setT(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (t.trim()) { addMemory(t.trim()); setT(""); } } }} />
            <button className="btn primary" onClick={() => { if (t.trim()) { addMemory(t.trim()); setT(""); } }}>{tr("Ekle", "Add")}</button>
          </div>
          {memory.length === 0 && (
            <div className="mem-empty">
              <span className="big">◈</span>
              <p>{tr("Henüz bir şey hatırlanmıyor.", "Nothing is remembered yet.")}<br />{tr("Ne bilinirse burada yazar — kara kutu yok.", "Everything remembered appears here — no black box.")}</p>
            </div>
          )}
          {memory.map((m: MemItem) => (
            <div className="mem" key={m.id}>
              <div className="t">{m.text}</div>
              <div className="m">
                <span>{fmtDate(m.ts, language)}</span>
                <button onClick={() => delMemory(m.id)} title={tr("Bu kaydı sil", "Delete this entry")}>{tr("unut", "forget")}</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/* ============================================================
   Provider presets
   ============================================================ */
type ModelOption = { id: string; label: string; ctx?: number };
type ProviderPreset = { label: string; kind: "gemini" | "openai"; baseUrl?: string; defaultModel: string; models: ModelOption[]; keyHint: string };

export const PRESETS: Record<ProviderSource, ProviderPreset> = {
  gemini: {
    label: "Google Gemini", kind: "gemini", defaultModel: "gemini-3.5-flash",
    keyHint: "aistudio.google.com adresinden ücretsiz anahtar alınır",
    models: [
      { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash — en yeni ve en güçlü Flash", ctx: 1048576 },
      { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash — güçlü, güncel ücretsiz Flash", ctx: 1048576 },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro — derin muhakeme; ücretsiz kotası düşük", ctx: 1048576 },
      { id: "gemini-3-flash-preview", label: "Gemini 3 Flash Preview — güçlü ücretsiz önceki Flash", ctx: 1048576 },
      { id: "gemini-flash-latest", label: "Gemini Flash Latest — güncel Flash'a otomatik gider", ctx: 1048576 },
      { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite — yeni, hızlı, multimodal", ctx: 1048576 },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash — dengeli; thinking kapatılabilir", ctx: 1048576 },
      { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite Latest — güncel Lite'a otomatik gider", ctx: 1048576 },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite — en hafif seçenek", ctx: 1048576 },
    ],
  },
  nvidia: {
    label: "NVIDIA NIM", kind: "openai", baseUrl: "https://integrate.api.nvidia.com/v1", defaultModel: "nvidia/nemotron-3-super-120b-a12b",
    keyHint: "build.nvidia.com adresinden ücretsiz anahtar alınır",
    models: [
      { id: "deepseek-ai/deepseek-v4-pro", label: "DeepSeek V4 Pro — üst seviye muhakeme", ctx: 163840 },
      { id: "deepseek-ai/deepseek-v4-flash", label: "DeepSeek V4 Flash — V4 kalitesine yakın, daha hızlı", ctx: 163840 },
      { id: "z-ai/glm-5.2", label: "GLM 5.2 — agent ve karmaşık görevler", ctx: 202752 },
      { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra — NVIDIA'nın en büyüğü", ctx: 262144 },
      { id: "mistralai/mistral-large-3-675b-instruct-2512", label: "Mistral Large 3 — büyük ve dengeli", ctx: 262144 },
      { id: "minimaxai/minimax-m3", label: "MiniMax M3 — genel amaçlı güçlü", ctx: 204800 },
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B — açık ağırlıklı güçlü muhakeme", ctx: 131072 },
      { id: "nvidia/nemotron-3-super-120b-a12b", label: "Nemotron 3 Super — kalite/hız dengesi", ctx: 262144 },
      { id: "mistralai/mistral-small-4-119b-2603", label: "Mistral Small 4 — yeni ve verimli", ctx: 131072 },
      { id: "mistralai/mistral-medium-3.5-128b", label: "Mistral Medium 3.5 — sağlam genel sohbet", ctx: 131072 },
      { id: "stepfun-ai/step-3.7-flash", label: "Step 3.7 Flash — önerilen hızlı başlangıç", ctx: 65536 },
      { id: "nvidia/llama-3.3-nemotron-super-49b-v1.5", label: "Nemotron Super 49B — olgun seçenek", ctx: 131072 },
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B — küçük ve hızlı", ctx: 131072 },
      { id: "nvidia/nemotron-3-nano-30b-a3b", label: "Nemotron 3 Nano — verimli muhakeme", ctx: 131072 },
    ],
  },
  groq: {
    label: "Groq", kind: "openai", baseUrl: "https://api.groq.com/openai/v1", defaultModel: "openai/gpt-oss-120b",
    keyHint: "console.groq.com adresinden ücretsiz anahtar alınır",
    models: [
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B — en güçlü üretim muhakemesi", ctx: 131072 },
      { id: "qwen/qwen3.6-27b", label: "Qwen 3.6 27B — yeni hızlı reasoning önizlemesi", ctx: 131072 },
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B — güçlü ve kararlı genel sohbet", ctx: 131072 },
      { id: "groq/compound", label: "Groq Compound — araç kullanan ücretsiz sistem", ctx: 131072 },
      { id: "groq/compound-mini", label: "Groq Compound Mini — daha hafif araç sistemi", ctx: 131072 },
      { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B — hızlı ve verimli", ctx: 131072 },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant — en hızlı hafif model", ctx: 131072 },
    ],
  },
  openrouter: {
    label: "OpenRouter", kind: "openai", baseUrl: "https://openrouter.ai/api/v1", defaultModel: "openrouter/free",
    keyHint: "openrouter.ai adresinden anahtar alınır; :free modeller ücretsizdir",
    models: [
      { id: "openrouter/free", label: "Free Models Router — çalışan ücretsiz modele otomatik gider", ctx: 131072 },
      { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "Nemotron 3 Ultra — ücretsiz · 1M bağlam", ctx: 1000000 },
      { id: "nvidia/nemotron-3-super-120b-a12b:free", label: "Nemotron 3 Super — ücretsiz · 262K bağlam", ctx: 262144 },
      { id: "inclusionai/ling-3.0-flash:free", label: "Ling 3.0 Flash — ücretsiz · 262K bağlam", ctx: 262144 },
      { id: "poolside/laguna-m1:free", label: "Poolside Laguna M1 — ücretsiz · 262K bağlam", ctx: 262144 },
      { id: "cohere/north-mini-code:free", label: "Cohere North Mini Code — ücretsiz · 256K bağlam", ctx: 256000 },
      { id: "nvidia/nemotron-3-nano-30b-a3b:free", label: "Nemotron 3 Nano 30B — ücretsiz · 256K bağlam", ctx: 256000 },
      { id: "openai/gpt-oss-20b:free", label: "GPT-OSS 20B — ücretsiz · 131K bağlam", ctx: 131072 },
      { id: "nvidia/nemotron-nano-9b-v2:free", label: "Nemotron Nano 9B V2 — ücretsiz · 128K bağlam", ctx: 128000 },
      { id: "google/gemma-4-26b-a4b-it:free", label: "Gemma 4 26B — ücretsiz · 262K bağlam", ctx: 262144 },
    ],
  },
  github: {
    label: "GitHub Models", kind: "openai", baseUrl: "https://models.github.ai/inference", defaultModel: "openai/gpt-4.1",
    keyHint: "GitHub kişisel erişim anahtarı (PAT) gerekir; anahtarda Models: read izni açık olmalıdır",
    models: [
      { id: "openai/gpt-4.1", label: "GPT-4.1 — GitHub Models hızlı başlangıç modeli" },
    ],
  },
  cloudflare: {
    label: "Cloudflare", kind: "openai",
    baseUrl: "https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1",
    defaultModel: "@cf/moonshotai/kimi-k2.7-code",
    keyHint: "API Tokens (Workers AI) + Base URL'de ACCOUNT_ID. Bağlam penceresi = Cloudflare'ın desteklediği limit (Meta 10M iddiası ≠ CF limiti).",
    models: [
      // ctx = Cloudflare Workers AI docs'taki context window (host limiti)
      { id: "@cf/moonshotai/kimi-k2.7-code", label: "Kimi K2.7 Code — en güçlü kod · 262K", ctx: 262144 },
      { id: "@cf/moonshotai/kimi-k2.6", label: "Kimi K2.6 — muhakeme + tool/vision · 262K", ctx: 262144 },
      { id: "@cf/openai/gpt-oss-120b", label: "GPT-OSS 120B — üretim muhakemesi · ~128K", ctx: 131072 },
      { id: "@cf/zai-org/glm-4.7-flash", label: "GLM 4.7 Flash — free, hızlı · 131K", ctx: 131072 },
      { id: "@cf/meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout — CF host 131K (Meta 10M iddiası, CF'de 131K)", ctx: 131000 },
      { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B FP8 Fast · ~128K", ctx: 131072 },
      { id: "@cf/nvidia/nemotron-3-super-120b-a12b", label: "Nemotron 3 Super 120B · 262K", ctx: 262144 },
      { id: "@cf/qwen/qwen3-30b-a3b-fp8", label: "Qwen3 30B A3B · ~128K", ctx: 131072 },
      { id: "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", label: "DeepSeek R1 Distill 32B · ~128K", ctx: 131072 },
      { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B IT · ~128K", ctx: 131072 },
      { id: "@cf/mistralai/mistral-small-3.1-24b-instruct", label: "Mistral Small 3.1 24B · ~128K", ctx: 131072 },
      { id: "@cf/meta/llama-3.1-70b-instruct", label: "Llama 3.1 70B · ~128K", ctx: 131072 },
      { id: "@cf/google/gemma-3-12b-it", label: "Gemma 3 12B IT · ~128K", ctx: 131072 },
      { id: "@cf/meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B — hızlı/zayıf · ~128K", ctx: 131072 },
      { id: "@cf/zai-org/glm-5.2", label: "GLM 5.2 — çoğu free hesapta PAID · 262K", ctx: 262144 },
    ],
  },
  cerebras: {
    label: "Cerebras", kind: "openai",
    baseUrl: "https://api.cerebras.ai/v1",
    defaultModel: "gpt-oss-120b",
    keyHint: "cloud.cerebras.ai — ücretsiz katman (yaklaşık 1M token/gün, kart gerekmez). Katalog zaman zaman değişir; listeden çekebilirsiniz. Aşırı hızlı çıkarım.",
    models: [
      { id: "gpt-oss-120b", label: "GPT-OSS 120B — güçlü muhakeme (önerilen)", ctx: 131072 },
      { id: "zai-glm-4.7", label: "Z.ai GLM 4.7 — hızlı (katalogda varsa)", ctx: 131072 },
      { id: "llama-3.3-70b", label: "Llama 3.3 70B — genel (katalogda varsa)", ctx: 131072 },
      { id: "qwen-3-32b", label: "Qwen 3 32B — dengeli (katalogda varsa)", ctx: 131072 },
    ],
  },
  custom: {
    label: "Özel (OpenAI-uyumlu)", kind: "openai", defaultModel: "",
    keyHint: "OpenAI /chat/completions uyumlu herhangi bir servis — Base URL zorunlu (boş bırakırsanız api.openai.com'a gider)",
    models: [],
  },
};

const SOURCE_BADGE: Record<ProviderSource, string> = {
  gemini: "Gemini", nvidia: "NVIDIA", openrouter: "OpenRouter", groq: "Groq", github: "GitHub Models", cloudflare: "Cloudflare", cerebras: "Cerebras", custom: "Özel",
};

const KEY_HINT_EN: Record<ProviderSource, string> = {
  gemini: "Get a free key from aistudio.google.com",
  nvidia: "Get a free key from build.nvidia.com",
  groq: "Get a free key from console.groq.com",
  openrouter: "Get a key from openrouter.ai; :free models are free",
  github: "A GitHub personal access token (PAT) with Models: read permission is required.",
  cloudflare: "Use an API Token for Workers AI and put ACCOUNT_ID in the Base URL.",
  cerebras: "cloud.cerebras.ai — free tier, no card required; catalog may change.",
  custom: "Any OpenAI /chat/completions-compatible service; Base URL is required.",
};

function makeDraft(provider: ProviderSource = "gemini"): ProviderCfg {
  const preset = PRESETS[provider];
  return { id: uid(), name: preset.label, provider, kind: preset.kind, key: "", model: preset.defaultModel, baseUrl: preset.baseUrl };
}

function mergeModels(preset: ModelOption[], remote: any[]): ModelOption[] {
  const remoteMap = new Map((remote || []).map((m: any) => [String(m.id), m]));
  const out: ModelOption[] = [];
  for (const p of preset) {
    if (remoteMap.has(p.id)) { out.push(p); remoteMap.delete(p.id); }
  }
  const rest = [...remoteMap.values()].map((m: any) => ({
    id: String(m.id),
    label: `${m.name || m.id}${m.context ? ` · ${Math.round(Number(m.context) / 1000)}K bağlam` : ""}`,
  })).sort((a, b) => a.label.localeCompare(b.label, "tr"));
  return [...out, ...rest];
}

/* ============================================================
   Settings — Providers section
   ============================================================ */
function ProvidersSection() {
  const { providers, activeProvider, saveProvider, deleteProvider, setActiveProvider } = useStore();
  const { t, language } = useUi();
  const [draft, setDraft] = useState<ProviderCfg | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState("");

  const startNew = () => { const d = makeDraft(); setDraft(d); setModels(PRESETS[d.provider].models); setError(""); };
  const startEdit = (p: ProviderCfg) => { setDraft({ ...p, key: "" }); setModels(PRESETS[p.provider].models); setError(""); };
  const chooseType = (source: ProviderSource) => {
    if (!draft) return;
    const preset = PRESETS[source];
    setDraft({ ...draft, provider: source, kind: preset.kind, name: draft.name === PRESETS[draft.provider].label ? preset.label : draft.name, model: preset.defaultModel, baseUrl: preset.baseUrl });
    setModels(preset.models);
    setError("");
  };

  const fetchModels = async () => {
    if (!draft) return;
    if (!draft.key && !draft.hasKey) { setError(t("Önce API anahtarını girin (kayıtlı sağlayıcıyı düzenliyorsanız anahtar zaten kayıtlıdır).", "Enter an API key first (an existing key is already stored when editing a saved provider).")); return; }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/ustura/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || t("Model listesi alınamadı.", "Could not load the model list."));
      const merged = mergeModels(PRESETS[draft.provider].models, data.models || []);
      setModels(merged);
      if (!merged.some((m) => m.id === draft.model) && merged[0]) setDraft((d) => (d ? { ...d, model: merged[0].id } : d));
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally { setLoading(false); }
  };

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) { setError(t("Sağlayıcı adı boş olamaz.", "Provider name cannot be empty.")); return; }
    if (!draft.model.trim()) { setError(t("Listeden model seçin veya model kimliğini elle yazın.", "Choose a model from the list or enter a model ID.")); return; }
    if (!draft.key && !draft.hasKey) { setError(t("API anahtarı boş olamaz.", "API key cannot be empty.")); return; }
    const base = (draft.baseUrl || "").trim();
    if (draft.provider === "cloudflare") {
      if (!base || base.includes("ACCOUNT_ID") || !/cloudflare\.com/i.test(base)) {
        setError(t("Cloudflare Base URL eksik. ACCOUNT_ID yerine Cloudflare hesap kimliğinizi yazın. Örnek: https://api.cloudflare.com/client/v4/accounts/xxxxxxxx/ai/v1", "Cloudflare Base URL is missing. Replace ACCOUNT_ID with your Cloudflare account ID. Example: https://api.cloudflare.com/client/v4/accounts/xxxxxxxx/ai/v1"));
        return;
      }
    }
    if (draft.provider === "custom" && !base) {
      setError(t("Özel sağlayıcı için Base URL zorunlu. Cloudflare ise Servis listesinden Cloudflare seçin.", "A Base URL is required for a custom provider. If this is Cloudflare, choose Cloudflare from the Service list."));
      return;
    }
    saveProvider({ ...draft, name: draft.name.trim(), model: draft.model.trim(), baseUrl: base || undefined });
    setDraft(null);
  };

  return (
    <div className="set-sec">
      <h2>{t("Sağlayıcılar", "Providers")}</h2>
      <p className="sec-desc">
        {t("Sorularınızı yanıtlayacak yapay zekâ servisleri burada tanımlanır. API anahtarları yalnızca ustura.bat ile aynı klasördeki api.txt dosyasına yazılır; tarayıcıya kaydedilmez.", "Configure the AI services that answer your questions here. API keys are written only to api.txt next to ustura.bat and are never stored in the browser.")}
      </p>

      <div className="prov-list">
        {providers.map((p) => (
          <div key={p.id} className={"prov-card" + (p.id === activeProvider ? " active" : "")}>
            <div className="prov-main">
              <div className="prov-title">
                {p.name}
                <span className="prov-badge">{p.provider === "custom" ? t("Özel", "Custom") : SOURCE_BADGE[p.provider]}</span>
                {p.id === activeProvider && <span className="prov-active">{t("kullanımda", "active")}</span>}
              </div>
              <div className="prov-model">{p.model || t("model seçilmemiş", "no model selected")}</div>
            </div>
            <div className="prov-actions">
              {p.id !== activeProvider && <button className="btn ghost sm" onClick={() => setActiveProvider(p.id)}>{t("Kullan", "Use")}</button>}
              <button className="btn ghost sm" onClick={() => startEdit(p)}>{t("Düzenle", "Edit")}</button>
              {confirmDel === p.id ? (
                <>
                  <button className="btn danger sm" onClick={() => { deleteProvider(p.id); setConfirmDel(""); }}>{t("Evet, sil", "Yes, delete")}</button>
                  <button className="btn ghost sm" onClick={() => setConfirmDel("")}>{t("Vazgeç", "Cancel")}</button>
                </>
              ) : (
                <button className="btn ghost sm danger-t" onClick={() => setConfirmDel(p.id)}>{t("Sil", "Delete")}</button>
              )}
            </div>
          </div>
        ))}
        {!providers.length && <div className="prov-empty">{t("Henüz sağlayıcı yok. Aşağıdan ilk sağlayıcınızı ekleyin.", "No providers yet. Add your first provider below.")}</div>}
      </div>

      {!draft ? (
        <button className="btn primary wide" onClick={startNew}>+ {t("Yeni sağlayıcı ekle", "Add provider")}</button>
      ) : (
        <div className="prov-form">
          <div className="pf-head">
            <h3>{providers.some((p) => p.id === draft.id) ? t("Sağlayıcıyı düzenle", "Edit provider") : t("Yeni sağlayıcı", "New provider")}</h3>
            <button className="iconbtn" onClick={() => setDraft(null)} title={t("Vazgeç", "Cancel")}>✕</button>
          </div>

          <label className="fld">
            <span className="fld-l">{t("Servis", "Service")}</span>
            <div className="seg">
              {(Object.keys(PRESETS) as ProviderSource[]).map((s) => (
                <button key={s} className={"seg-b" + (draft.provider === s ? " on" : "")} onClick={() => chooseType(s)}>{s === "custom" ? t("Özel (OpenAI-uyumlu)", "Custom (OpenAI-compatible)") : PRESETS[s].label}</button>
              ))}
            </div>
            <span className="fld-h">{language === "en" ? KEY_HINT_EN[draft.provider] : PRESETS[draft.provider].keyHint}</span>
          </label>

          <label className="fld">
            <span className="fld-l">{t("Kayıt adı", "Display name")}</span>
            <input className="inp" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t("Örn: Ana Gemini hesabım", "Example: My main Gemini account")} />
          </label>

          <label className="fld">
            <span className="fld-l">{t("API anahtarı", "API key")}</span>
            <input className="inp" type="password" value={draft.key} onChange={(e) => setDraft({ ...draft, key: e.target.value })}
              placeholder={draft.hasKey ? t("Kayıtlı anahtar var — değiştirmeyecekseniz boş bırakın", "A key is stored — leave blank to keep it") : t("API anahtarını buraya yapıştırın", "Paste the API key here")} />
            <span className="fld-h">{t("Yalnızca api.txt dosyasına yazılır; arayüzde bir daha gösterilmez.", "Written only to api.txt and never shown again in the interface.")}</span>
          </label>

          <div className="fld">
            <span className="fld-l">{t("Model", "Model")}</span>
            <input className="inp" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} placeholder={t("Listeden seçin veya kimliği elle yazın", "Choose from the list or enter an ID")} />
            <div className="model-suggestions">
              {models.slice(0, 24).map((m) => (
                <button key={m.id} className={"model-choice" + (draft.model === m.id ? " selected" : "")} onClick={() => setDraft({ ...draft, model: m.id })}>
                  <span className="mc-id">{m.id}</span>
                  <span className="mc-label">{m.label}</span>
                </button>
              ))}
              {!models.length && <div className="mc-empty">{t("Bu servis için hazır liste yok; model kimliğini yukarıya yazın veya API'den çekin.", "No preset list is available for this service; enter a model ID above or fetch it from the API.")}</div>}
            </div>
            <button className="btn ghost wide" onClick={fetchModels} disabled={loading}>
              {loading ? t("Modeller alınıyor…", "Loading models…") : t("API'den güncel model listesini çek", "Fetch current model list from API")}
            </button>
          </div>

          {draft.kind === "openai" && (
            <label className="fld">
              <span className="fld-l">{t("Servis adresi (Base URL)", "Service address (Base URL)")}</span>
              <input className="inp" value={draft.baseUrl || ""} onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })} placeholder="https://.../v1" />
            </label>
          )}

          {error && <div className="form-error">{error}</div>}
          <div className="pf-actions">
            <button className="btn primary" onClick={save}>{t("Kaydet ve kullan", "Save and use")}</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>{t("Vazgeç", "Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Settings — Web search section
   ============================================================ */
function WebSection() {
  const { webProvider, webHasKeys, webSupportedProviders, webSettingsFile, configureWeb } = useStore();
  const { t } = useUi();
  const [selected, setSelected] = useState<WebSearchProviderId>(webProvider);
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => setSelected(webProvider), [webProvider]);

  const providerName = webSupportedProviders.find((provider) => provider.id === selected)?.name || selected;
  const descriptions: Record<WebSearchProviderId, string> = {
    google: t("Gemini Google grounding ile güncel, kaynaklı araştırma notu üretir.", "Uses Gemini Google grounding to produce a current, sourced research note."),
    tavily: t("LLM kullanımı için sıralanmış başlık, bağlantı ve kısa içerik döndürür.", "Returns ranked titles, links, and concise content designed for LLM use."),
    brave: t("Brave'in bağımsız web indeksinden başlık, bağlantı ve özet döndürür.", "Returns titles, links, and snippets from Brave's independent web index."),
  };

  const apply = async (provider: WebSearchProviderId = selected, deleteKey = false) => {
    if (!deleteKey && !key.trim() && !webHasKeys[provider]) {
      setError(t(`${providerName} için API anahtarı girin.`, `Enter an API key for ${providerName}.`));
      return;
    }
    setSaving(true); setError("");
    try {
      await configureWeb(provider, key.trim(), deleteKey);
      setSelected(provider);
      setKey("");
      setConfirmDelete(false);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally { setSaving(false); }
  };

  return (
    <div className="set-sec">
      <h2>{t("Web araması", "Web search")}</h2>
      <p className="sec-desc">
        {t("Mesaj alanındaki web düğmesi açıkken kullanılacak API sağlayıcısını seçin. Yalnızca seçili sağlayıcı çalışır; hata veya kota durumunda izinsiz başka servise geçilmez.", "Choose the API provider used when the web button is on. Only the selected provider runs; errors or quota limits never trigger an unapproved fallback.")}
      </p>

      <div className="web-supported">
        <span>{t("Desteklenen Search API'leri", "Supported Search APIs")}</span>
        <b>{webSupportedProviders.map((provider) => provider.name).join(" · ")}</b>
      </div>

      <div className="web-engine-grid">
        {webSupportedProviders.map((provider) => (
          <button
            key={provider.id}
            className={"web-engine-card" + (webProvider === provider.id ? " active" : selected === provider.id ? " selected" : "")}
            onClick={() => {
              setSelected(provider.id); setKey(""); setError(""); setConfirmDelete(false);
              if (webHasKeys[provider.id]) void apply(provider.id);
            }}
            disabled={saving}
          >
            <span className="web-engine-title">{provider.name}</span>
            <span>{descriptions[provider.id]}</span>
            <b>{webProvider === provider.id ? t("Kullanımda", "Active") : webHasKeys[provider.id] ? t("Kayıtlı · kullan", "Saved · use") : t("Anahtar gerekli", "Key required")}</b>
          </button>
        ))}
      </div>

      <div className="set-card web-key-card">
        <h3>{providerName} API</h3>
        <p>{webHasKeys[selected] ? t("Bu sağlayıcı için kayıtlı bir anahtar var. Yenisini yazarak değiştirebilirsiniz.", "A key is stored for this provider. Enter a new one to replace it.") : t("Bu sağlayıcı için henüz API anahtarı kaydedilmemiş.", "No API key is stored for this provider yet.")}</p>
        <label className="fld">
          <span className="fld-l">{t("API anahtarı", "API key")}</span>
          <input className="inp" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={webHasKeys[selected] ? t("Yeni anahtar (değiştirmeyecekseniz boş bırakın)", "New key (leave blank to keep the current one)") : t(`${providerName} API anahtarını yapıştırın`, `Paste the ${providerName} API key`)} />
          <span className="fld-h">{t("Yalnızca web-api.txt dosyasına yazılır; arayüzde tekrar gösterilmez.", "Written only to web-api.txt and never shown again in the interface.")}</span>
        </label>
        <div className="pf-actions">
          <button className="btn primary" onClick={() => void apply()} disabled={saving || (!key.trim() && !webHasKeys[selected])}>
            {saving ? t("Kaydediliyor…", "Saving…") : webHasKeys[selected] ? t("Kaydet ve kullan", "Save and use") : t("Anahtarı kaydet ve kullan", "Save key and use")}
          </button>
          {webHasKeys[selected] && (confirmDelete ? (
            <>
              <button className="btn danger" onClick={() => void apply(selected, true)} disabled={saving}>{t("Evet, anahtarı sil", "Yes, delete key")}</button>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)} disabled={saving}>{t("Vazgeç", "Cancel")}</button>
            </>
          ) : <button className="btn ghost danger-t" onClick={() => setConfirmDelete(true)}>{t("Anahtarı tamamen sil", "Delete key completely")}</button>)}
        </div>
        {error && <div className="form-error">{error}</div>}
      </div>

      <div className="set-card">
        <h3>{t("Dosya ve bağlam sınırı", "File and context limits")}</h3>
        <p className="paths">
          <span>🔑 {t("Web tercihi ve sağlayıcı anahtarları", "Web preference and provider keys")} → <code>{webSettingsFile}</code></span>
          <span>🛡 {t("Tek arama isteği, en fazla 6 normalize sonuç ve toplam en fazla 10.000 karakter web bağlamı.", "One search request, at most 6 normalized results, and at most 10,000 characters of web context.")}</span>
          <span>{t("Tam sayfalar otomatik olarak eklenmez. Reader/Extract sağlayıcıları Search sağlayıcılarından ayrı çalışacaktır.", "Full pages are never added automatically. Reader/Extract providers remain separate from Search providers.")}</span>
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   Settings — General section
   ============================================================ */
function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  const { t } = useUi();
  return (
    <button className={"switch-wrap big" + (on ? " on" : "")} onClick={onClick}>
      <span className="switch"><span className="knob" /></span>
      <span className="sw-state">{on ? t("Açık", "On") : t("Kapalı", "Off")}</span>
    </button>
  );
}

function GeneralSection() {
  const { diffOn, toggleDiff, diffProviderId, setDiffProvider, providers, activeProvider, language, setLanguage } = useStore();
  const { t } = useUi();
  const others = providers.filter((p) => p.id !== activeProvider);
  return (
    <div className="set-sec">
      <h2>{t("Genel ayarlar", "General settings")}</h2>
      <p className="sec-desc">{t("Arayüz dilini ve yanıtların nasıl karşılaştırılacağını buradan belirleyin.", "Choose the interface language and how responses are compared.")}</p>

      <div className="set-card">
        <h3>{t("Arayüz dili", "Interface language")}</h3>
        <p>{t("USTURA'nın menüleri ve yerleşik talimatları için dili seçin. Model, kullanıcı içeriğini çevirmeye zorlanmaz.", "Choose the language for USTURA's menus and built-in instructions. The model is not forced to translate user content.")}</p>
        <div className="seg language-seg" role="group" aria-label={t("Arayüz dili", "Interface language")}>
          <button className={"seg-b" + (language === "tr" ? " on" : "")} onClick={() => setLanguage("tr")}>Türkçe</button>
          <button className={"seg-b" + (language === "en" ? " on" : "")} onClick={() => setLanguage("en")}>English</button>
        </div>
      </div>

      <div className="set-card">
        <div className="set-card-head">
          <div>
            <h3>{t("Karşılaştırma (diff)", "Compare (diff)")}</h3>
            <p>{t("Sorunuz aynı anda iki sağlayıcıya gönderilir; yanıtlar yan yana gösterilir ve satır farkı görülebilir.", "Your prompt is sent to two providers at once; responses appear side by side and line differences can be shown.")}</p>
          </div>
          <Toggle on={diffOn} onClick={toggleDiff} />
        </div>
        {diffOn && (
          <label className="fld">
            <span className="fld-l">{t("İkinci sağlayıcı (aktif olana karşı yarışır)", "Second provider (compared with the active one)")}</span>
            <select className="inp" value={diffProviderId} onChange={(e) => setDiffProvider(e.target.value)}>
              <option value="">{t("Otomatik — listedeki ilk uygun sağlayıcı", "Automatic — first available provider")}</option>
              {others.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}
            </select>
            {!others.length && <span className="fld-h warn-t">{t("Karşılaştırma için ikinci bir sağlayıcı eklemelisiniz (Sağlayıcılar bölümü).", "Add a second provider in the Providers section to use comparison.")}</span>}
          </label>
        )}
      </div>

      <div className="set-card">
        <div className="set-card-head">
          <div>
            <h3>{t("Verileriniz nerede?", "Where is your data?")}</h3>
            <p className="paths">
              <span>🔑 {t("API anahtarları", "API keys")} → <code>api.txt</code></span>
              <span>🌐 {t("Web sağlayıcısı ve ayrı API anahtarları", "Web provider and separate API keys")} → <code>web-api.txt</code></span>
              <span>💬 {t("Sohbetler, bellek ve ayarlar", "Chats, memory and settings")} → <code>sohbet gecmisi\</code></span>
              <span>{t("Bu dosyalar ustura.bat ile aynı klasördedir. Tarayıcı depolaması kullanılmaz; uygulama ayrı bir pencerede çalışır.", "These files sit beside ustura.bat. Browser storage is not used; the app runs in a separate window.")}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Settings — Personas section
   ============================================================ */
function PersonasSection() {
  const { personas, savePersona, deletePersona } = useStore();
  const { t } = useUi();
  const [draft, setDraft] = useState<Persona | null>(null);
  const [confirmDel, setConfirmDel] = useState("");

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim() || !draft.system.trim()) return;
    savePersona(draft);
    setDraft(null);
  };

  return (
    <div className="set-sec">
      <h2>{t("Personalar", "Personas")}</h2>
      <p className="sec-desc">
        {t("Persona, modelin sohbet boyunca takınacağı kimlik ve üsluptur. Seçili talimat her istekte modele iletilir. Her sohbet için üst bardaki Persona menüsünden seçilir.", "A persona defines the model's identity and tone throughout a chat. Its instruction is included with every request. Choose one per chat from the Persona menu in the top bar.")}
      </p>

      <div className="prov-list">
        {personas.map((p) => (
          <div key={p.id} className="prov-card">
            <div className="prov-main">
              <div className="prov-title">{p.id === "std" ? t("Standart", "Standard") : p.name}</div>
              <div className="prov-model">{p.id === "std" ? t("Persona talimatı yok; modele yalnızca sohbet gönderilir.", "No persona instruction; only the conversation is sent to the model.") : p.system}</div>
            </div>
            <div className="prov-actions">
              {p.id !== "std" && <button className="btn ghost sm" onClick={() => setDraft({ ...p })}>{t("Düzenle", "Edit")}</button>}
              {p.id === "std" ? null : confirmDel === p.id ? (
                <>
                  <button className="btn danger sm" onClick={() => { deletePersona(p.id); setConfirmDel(""); }}>{t("Evet, sil", "Yes, delete")}</button>
                  <button className="btn ghost sm" onClick={() => setConfirmDel("")}>{t("Vazgeç", "Cancel")}</button>
                </>
              ) : (
                <button className="btn ghost sm danger-t" disabled={personas.length <= 1} title={personas.length <= 1 ? t("En az bir persona kalmalı", "At least one persona must remain") : ""} onClick={() => setConfirmDel(p.id)}>{t("Sil", "Delete")}</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {!draft ? (
        <button className="btn primary wide" onClick={() => setDraft({ id: uid(), name: "", system: "" })}>+ {t("Yeni persona", "New persona")}</button>
      ) : (
        <div className="prov-form">
          <div className="pf-head">
            <h3>{personas.some((p) => p.id === draft.id) ? t("Personayı düzenle", "Edit persona") : t("Yeni persona", "New persona")}</h3>
            <button className="iconbtn" onClick={() => setDraft(null)} title={t("Vazgeç", "Cancel")}>✕</button>
          </div>
          <label className="fld">
            <span className="fld-l">{t("Adı", "Name")}</span>
            <input className="inp" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t("Örn: Hoca, Editör, Kankam…", "E.g. Tutor, Editor, Friend…")} />
          </label>
          <label className="fld">
            <span className="fld-l">{t("Talimatı (sistem mesajı)", "Instruction (system message)")}</span>
            <textarea className="inp ta" rows={4} value={draft.system} onChange={(e) => setDraft({ ...draft, system: e.target.value })}
              placeholder={t("Örn: Bir öğretmen gibi sabırla, basit örneklerle anlat. Terimleri açıkla.", "E.g. Explain patiently like a tutor, using simple examples. Define technical terms.")} />
            <span className="fld-h">{t("Modele nasıl davranması gerektiğini düz cümlelerle yazın.", "Describe how the model should behave in plain sentences.")}</span>
          </label>
          <div className="pf-actions">
            <button className="btn primary" onClick={save} disabled={!draft.name.trim() || !draft.system.trim()}>{t("Kaydet", "Save")}</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>{t("Vazgeç", "Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Settings — Help section
   ============================================================ */
function HelpSection() {
  const { language, t } = useUi();
  const itemsTr: { t: string; d: string }[] = [
    { t: "Sağlayıcı ve model", d: "Sorularınızı yanıtlayan servis (Gemini, NVIDIA, Groq, OpenRouter, GitHub Models, Cloudflare, Cerebras veya özel). Aktif sağlayıcı üst barda görünür; tıklayınca bu ayarlar açılır." },
    { t: "Persona", d: "Modelin kimliği ve üslubu. Her sohbet kendi personasını taşır; üst bardan değiştirebilirsiniz." },
    { t: "Mod", d: "Yanıtın düşünme kalıbı: Şüpheci kanıt ister, Çelik-adam karşı görüşü en güçlü haliyle kurar, Şeytanın avukatı karşı argüman üretir, İlk prensip kökten türetir, Özet kısa keser. Normal modda ek talimat yoktur." },
    { t: "Karşılaştırma (diff)", d: "Açıkken sorunuz iki sağlayıcıya birden gider. İki yanıt yan yana akar; 'Satır farkını göster' ile farklılıkları renkli görürsünüz." },
    { t: "Bellek", d: "Hakkınızda kalıcı notlar. Sorunuzla ilgili görülen notlar modele hatırlatılır. ◈ Bellek düğmesinden ekleyip silebilirsiniz." },
    { t: "Dondur / çöz", d: "Bir mesajı dondurunca ekranda kalır ama modele gönderilmez; bağlam bütçesinden düşer. Uzun sohbetlerde eski mesajları dondurmak modelin odağını tazeler." },
    { t: "Yanıtı yeniden üret", d: "Son model yanıtı işe yaramadıysa mesajın altındaki 'yeniden üret' düğmesi aynı soruyu tekrar gönderir." },
    { t: "Kod bloğunu kopyala", d: "Modelin gönderdiği kod bloklarının sağ üstündeki 'kopyala' düğmesi yalnızca o kodu panoya alır." },
    { t: "Bağlam çubuğu", d: "Modele gönderilen metnin tahmini boyutu. Doldukça eski mesajları dondurun." },
    { t: "Web araması", d: "Dünya simgesi açıkken USTURA mesajın web gerektirip gerektirmediğini ve gerçek konu sorgusunu belirler. Takip mesajları aynı araştırmayı kullanabilir; kod yazma veya selamlaşma gibi yerel görevler aramayı atlar. Kapalıyken hiçbir web isteği yapılmaz." },
    { t: "Düşünme süreci", d: "Destekleyen modellerde yanıtın altında adım adım akıl yürütme görünür; tıklayınca açılır." },
    { t: "Seçili metni yeniden yazma", d: "Sohbet alanında bir metni fareyle seçin; çıkan menüden daha teknik, daha kısa veya örnekli yazım isteyin." },
  ];
  const itemsEn: { t: string; d: string }[] = [
    { t: "Provider and model", d: "The service that answers your prompts (Gemini, NVIDIA, Groq, OpenRouter, GitHub Models, Cloudflare, Cerebras, or custom). The active provider appears in the top bar." },
    { t: "Persona", d: "The model's identity and tone. Each chat carries its own persona and you can change it from the top bar." },
    { t: "Mode", d: "An optional reasoning pattern: Skeptic asks for evidence, Steelman strengthens the opposing view, Devil's advocate argues against assumptions, First principles derives from fundamentals, and Summary stays concise. Normal adds no instruction." },
    { t: "Compare (diff)", d: "When enabled, your prompt goes to two providers. Both responses stream side by side and line differences can be highlighted." },
    { t: "Memory", d: "Persistent notes about you. Relevant notes are recalled for the model. Add or remove them from the Memory button." },
    { t: "Freeze / unfreeze", d: "A frozen message stays visible but is excluded from requests, reducing context usage. Freeze older messages to refresh focus in long chats." },
    { t: "Regenerate response", d: "If the latest model response is not useful, use Regenerate below it to send the same prompt again." },
    { t: "Copy code block", d: "The Copy control in the upper-right corner of a model code block copies only that code." },
    { t: "Context bar", d: "An estimate of text sent to the model. Freeze older messages when it fills up." },
    { t: "Web search", d: "When the globe is on, USTURA decides whether the message needs the web and resolves the actual topic query. Follow-ups can reuse the same research; local tasks such as coding or greetings skip search. When off, no web request is made." },
    { t: "Thinking process", d: "For supported models, reasoning appears below the response and can be expanded." },
    { t: "Rewrite selected text", d: "Select text in the chat area, then use the pop-up menu to request a more technical, shorter, or example-based rewrite." },
  ];
  const items = language === "en" ? itemsEn : itemsTr;
  return (
    <div className="set-sec">
      <h2>{t("Yardım & Hakkında", "Help & About")}</h2>
      <p className="sec-desc">{t("USTURA'nın her özelliği, düz dille:", "USTURA's features in plain language:")}</p>
      <div className="help-list">
        {items.map((it, i) => (
          <div className="help-item" key={i}>
            <h3>{it.t}</h3>
            <p>{it.d}</p>
          </div>
        ))}
      </div>
      <div className="set-card">
        <h3>{t("Kısayollar", "Shortcuts")}</h3>
        <div className="keys">
          <span><kbd>Enter</kbd> {t("gönder", "send")}</span>
          <span><kbd>Shift</kbd>+<kbd>Enter</kbd> {t("yeni satır", "new line")}</span>
          <span><kbd>Ctrl</kbd>+<kbd>K</kbd> {t("komut paleti", "command palette")}</span>
          <span><kbd>Esc</kbd> {t("menüleri kapat", "close menus")}</span>
        </div>
      </div>
      <div className="set-card">
        <h3>{t("Hakkında", "About")}</h3>
        <p className="about">
          {t("USTURA, bilgisayarınızda çalışan yerel bir muhakeme stüdyosudur. Sohbet ve ayar dosyaları cihazınızda sohbet gecmisi klasöründe, anahtarlar api.txt ve web-api.txt içinde durur. Uygulama normal tarayıcı profilinize karışmadan ayrı bir pencerede açılır.", "USTURA is a local reasoning studio that runs on your computer. Chats and settings remain in the sohbet gecmisi folder; keys remain in api.txt and web-api.txt. The app opens in its own window without touching your normal browser profile.")}
        </p>
        <p className="about about-credit">
          {t("Geliştirici", "Developer")}: <b>mertpivvo</b>
          <br />
          GitHub:{" "}
          <a className="about-link" href="https://github.com/metopiw" target="_blank" rel="noreferrer">
            github.com/metopiw
          </a>
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   Settings modal
   ============================================================ */
const NAV: { id: SettingsSection; labelTr: string; labelEn: string; icon: string }[] = [
  { id: "providers", labelTr: "Sağlayıcılar", labelEn: "Providers", icon: "⌁" },
  { id: "web", labelTr: "Web araması", labelEn: "Web search", icon: "⌕" },
  { id: "general", labelTr: "Genel", labelEn: "General", icon: "⚙" },
  { id: "personas", labelTr: "Personalar", labelEn: "Personas", icon: "◉" },
  { id: "help", labelTr: "Yardım & Hakkında", labelEn: "Help & About", icon: "?" },
];

export function Settings({ section, onClose }: { section: SettingsSection; onClose: () => void }) {
  const { language, t } = useUi();
  const [sec, setSec] = useState<SettingsSection>(section);
  useEffect(() => setSec(section), [section]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="overlay center" onClick={onClose}>
      <div className="settings" onClick={(e) => e.stopPropagation()}>
        <nav className="set-nav">
          <div className="set-nav-title">{t("Ayarlar", "Settings")}</div>
          {NAV.map((n) => (
            <button key={n.id} className={"set-nav-b" + (sec === n.id ? " on" : "")} onClick={() => setSec(n.id)}>
              <span className="sn-i">{n.icon}</span>{language === "en" ? n.labelEn : n.labelTr}
            </button>
          ))}
          <div className="set-nav-foot">
            <span>USTURA v0.6.1</span>
            <span>{t("yerel", "local")} · MIT</span>
          </div>
        </nav>
        <div className="set-content">
          <button className="iconbtn set-close" onClick={onClose} title={t("Kapat (Esc)", "Close (Esc)")}>✕</button>
          {sec === "providers" && <ProvidersSection />}
          {sec === "web" && <WebSection />}
          {sec === "general" && <GeneralSection />}
          {sec === "personas" && <PersonasSection />}
          {sec === "help" && <HelpSection />}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Diff view (multi-universe)
   ============================================================ */
export function DiffView({ a, b, na, nb }: { a: string; b: string; na: string; nb: string }) {
  const parts = diffLines(a || "", b || "");
  const left: { t: string; c: string }[] = [];
  const right: { t: string; c: string }[] = [];
  parts.forEach((p: any) => {
    if (p.added) p.value.split("\n").filter(Boolean).forEach((t: string) => right.push({ t, c: "add" }));
    else if (p.removed) p.value.split("\n").filter(Boolean).forEach((t: string) => left.push({ t, c: "del" }));
    else p.value.split("\n").filter(Boolean).forEach((t: string) => { left.push({ t, c: "" }); right.push({ t, c: "" }); });
  });
  return (
    <div className="diffwrap">
      <div className="diffcol">
        <h4>{na}</h4>
        {left.map((l, i) => <div key={i} className={"ln " + l.c}>{l.t}</div>)}
      </div>
      <div className="diffcol">
        <h4>{nb}</h4>
        {right.map((l, i) => <div key={i} className={"ln " + l.c}>{l.t}</div>)}
      </div>
    </div>
  );
}
