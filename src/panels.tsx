import { useEffect, useMemo, useRef, useState } from "react";
import { diffLines } from "diff";
import { useStore } from "./store";
import { uid, fmtDate, MODES, MODE_NORMAL_DESC, type ProviderCfg, type ProviderSource, type Persona, type MemItem } from "./lib";

export type SettingsSection = "providers" | "general" | "personas" | "help";

/* ============================================================
   Command palette (Ctrl K)
   ============================================================ */
export function CommandPalette({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { palette, togglePalette, personas, convs, setActive, setMode, toggleDiff, toggleMem, newConv, active } = useStore();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => { if (palette) { setQ(""); setSel(0); setTimeout(() => ref.current?.focus(), 0); } }, [palette]);

  const cmds = useMemo(() => {
    const base: { k: string; label: string; desc?: string; run: () => void }[] = [
      { k: "sohbet", label: "Yeni sohbet", run: () => newConv() },
      ...convs.slice(0, 8).map((c) => ({ k: "sohbet", label: "Sohbete git: " + c.title, run: () => setActive(c.id) })),
      { k: "mod", label: "Mod: Normal", desc: MODE_NORMAL_DESC, run: () => setMode("normal" as const) },
      ...MODES.map((m) => ({ k: "mod", label: "Mod: " + m.label, desc: m.desc, run: () => setMode(m.id) })),
      ...personas.map((p) => ({ k: "persona", label: "Persona → " + p.name, desc: p.system.slice(0, 60), run: () => useStore.getState().setPersona(active, p.id) })),
      { k: "araç", label: "Karşılaştırmayı aç / kapat", desc: "Aynı soruyu iki sağlayıcıya sorar", run: () => toggleDiff() },
      { k: "araç", label: "Bellek defterini aç", desc: "Kalıcı notları görüntüle / ekle", run: () => toggleMem() },
      { k: "ayar", label: "Ayarlar: Sağlayıcılar", run: () => onSettings("providers") },
      { k: "ayar", label: "Ayarlar: Genel", run: () => onSettings("general") },
      { k: "ayar", label: "Ayarlar: Personalar", run: () => onSettings("personas") },
      { k: "ayar", label: "Yardım & Hakkında", run: () => onSettings("help") },
    ];
    const f = q.trim().toLowerCase();
    return f ? base.filter((c) => (c.label + " " + (c.desc || "")).toLowerCase().includes(f)) : base;
  }, [q, personas, convs, active]);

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
            placeholder="Komut, mod, persona veya sohbet ara…"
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
          {!cmds.length && <div className="item"><span style={{ opacity: .5 }}>Sonuç yok</span></div>}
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
  if (!memPanel) return null;
  return (
    <>
      <div className="overlay clear" onClick={toggleMem} />
      <div className="drawer">
        <header>
          <div>
            <h3>Bellek defteri</h3>
            <p>Buraya yazdıklarınız, sorunuzla ilgiliyse modele “hatırlatma” olarak eklenir. Bilgisayarınızda <b>sohbet gecmisi</b> klasörüne kaydedilir; tarayıcı deposu kullanılmaz.</p>
          </div>
          <button className="iconbtn" onClick={toggleMem} title="Kapat">✕</button>
        </header>
        <div className="drawer-body">
          <div className="mem-add">
            <textarea rows={2} placeholder="Örn: Adım Deniz, İzmir'de yaşıyorum…" value={t} onChange={(e) => setT(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (t.trim()) { addMemory(t.trim()); setT(""); } } }} />
            <button className="btn primary" onClick={() => { if (t.trim()) { addMemory(t.trim()); setT(""); } }}>Ekle</button>
          </div>
          {memory.length === 0 && (
            <div className="mem-empty">
              <span className="big">◈</span>
              <p>Henüz bir şey hatırlanmıyor.<br />Ne bilinirse burada yazar — kara kutu yok.</p>
            </div>
          )}
          {memory.map((m: MemItem) => (
            <div className="mem" key={m.id}>
              <div className="t">{m.text}</div>
              <div className="m">
                <span>{fmtDate(m.ts)}</span>
                <button onClick={() => delMemory(m.id)} title="Bu kaydı sil">unut</button>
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
  gemini: "Gemini", nvidia: "NVIDIA", openrouter: "OpenRouter", groq: "Groq", cloudflare: "Cloudflare", cerebras: "Cerebras", custom: "Özel",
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
    if (!draft.key && !draft.hasKey) { setError("Önce API anahtarını girin (kayıtlı sağlayıcıyı düzenliyorsanız anahtar zaten kayıtlıdır)."); return; }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/ustura/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Model listesi alınamadı.");
      const merged = mergeModels(PRESETS[draft.provider].models, data.models || []);
      setModels(merged);
      if (!merged.some((m) => m.id === draft.model) && merged[0]) setDraft((d) => (d ? { ...d, model: merged[0].id } : d));
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally { setLoading(false); }
  };

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) { setError("Sağlayıcı adı boş olamaz."); return; }
    if (!draft.model.trim()) { setError("Listeden model seçin veya model kimliğini elle yazın."); return; }
    if (!draft.key && !draft.hasKey) { setError("API anahtarı boş olamaz."); return; }
    const base = (draft.baseUrl || "").trim();
    if (draft.provider === "cloudflare") {
      if (!base || base.includes("ACCOUNT_ID") || !/cloudflare\.com/i.test(base)) {
        setError("Cloudflare Base URL eksik. ACCOUNT_ID yerine Cloudflare hesap kimliğinizi yazın. Örnek: https://api.cloudflare.com/client/v4/accounts/xxxxxxxx/ai/v1");
        return;
      }
    }
    if (draft.provider === "custom" && !base) {
      setError("Özel sağlayıcı için Base URL zorunlu. Cloudflare ise Servis listesinden Cloudflare seçin.");
      return;
    }
    saveProvider({ ...draft, name: draft.name.trim(), model: draft.model.trim(), baseUrl: base || undefined });
    setDraft(null);
  };

  return (
    <div className="set-sec">
      <h2>Sağlayıcılar</h2>
      <p className="sec-desc">
        Sorularınızı yanıtlayacak yapay zekâ servisleri burada tanımlanır. API anahtarları yalnızca
        <b> ustura.bat</b> ile aynı klasördeki <b>api.txt</b> dosyasına yazılır; tarayıcıya kaydedilmez.
      </p>

      <div className="prov-list">
        {providers.map((p) => (
          <div key={p.id} className={"prov-card" + (p.id === activeProvider ? " active" : "")}>
            <div className="prov-main">
              <div className="prov-title">
                {p.name}
                <span className="prov-badge">{SOURCE_BADGE[p.provider]}</span>
                {p.id === activeProvider && <span className="prov-active">kullanımda</span>}
              </div>
              <div className="prov-model">{p.model || "model seçilmemiş"}</div>
            </div>
            <div className="prov-actions">
              {p.id !== activeProvider && <button className="btn ghost sm" onClick={() => setActiveProvider(p.id)}>Kullan</button>}
              <button className="btn ghost sm" onClick={() => startEdit(p)}>Düzenle</button>
              {confirmDel === p.id ? (
                <>
                  <button className="btn danger sm" onClick={() => { deleteProvider(p.id); setConfirmDel(""); }}>Evet, sil</button>
                  <button className="btn ghost sm" onClick={() => setConfirmDel("")}>Vazgeç</button>
                </>
              ) : (
                <button className="btn ghost sm danger-t" onClick={() => setConfirmDel(p.id)}>Sil</button>
              )}
            </div>
          </div>
        ))}
        {!providers.length && <div className="prov-empty">Henüz sağlayıcı yok. Aşağıdan ilk sağlayıcınızı ekleyin.</div>}
      </div>

      {!draft ? (
        <button className="btn primary wide" onClick={startNew}>+ Yeni sağlayıcı ekle</button>
      ) : (
        <div className="prov-form">
          <div className="pf-head">
            <h3>{providers.some((p) => p.id === draft.id) ? "Sağlayıcıyı düzenle" : "Yeni sağlayıcı"}</h3>
            <button className="iconbtn" onClick={() => setDraft(null)} title="Vazgeç">✕</button>
          </div>

          <label className="fld">
            <span className="fld-l">Servis</span>
            <div className="seg">
              {(Object.keys(PRESETS) as ProviderSource[]).map((s) => (
                <button key={s} className={"seg-b" + (draft.provider === s ? " on" : "")} onClick={() => chooseType(s)}>{PRESETS[s].label}</button>
              ))}
            </div>
            <span className="fld-h">{PRESETS[draft.provider].keyHint}</span>
          </label>

          <label className="fld">
            <span className="fld-l">Kayıt adı</span>
            <input className="inp" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Örn: Ana Gemini hesabım" />
          </label>

          <label className="fld">
            <span className="fld-l">API anahtarı</span>
            <input className="inp" type="password" value={draft.key} onChange={(e) => setDraft({ ...draft, key: e.target.value })}
              placeholder={draft.hasKey ? "Kayıtlı anahtar var — değiştirmeyecekseniz boş bırakın" : "API anahtarını buraya yapıştırın"} />
            <span className="fld-h">Yalnızca api.txt dosyasına yazılır; arayüzde bir daha gösterilmez.</span>
          </label>

          <div className="fld">
            <span className="fld-l">Model</span>
            <input className="inp" value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} placeholder="Listeden seçin veya kimliği elle yazın" />
            <div className="model-suggestions">
              {models.slice(0, 24).map((m) => (
                <button key={m.id} className={"model-choice" + (draft.model === m.id ? " selected" : "")} onClick={() => setDraft({ ...draft, model: m.id })}>
                  <span className="mc-id">{m.id}</span>
                  <span className="mc-label">{m.label}</span>
                </button>
              ))}
              {!models.length && <div className="mc-empty">Bu servis için hazır liste yok; model kimliğini yukarıya yazın veya API'den çekin.</div>}
            </div>
            <button className="btn ghost wide" onClick={fetchModels} disabled={loading}>
              {loading ? "Modeller alınıyor…" : "API'den güncel model listesini çek"}
            </button>
          </div>

          {draft.kind === "openai" && (
            <label className="fld">
              <span className="fld-l">Servis adresi (Base URL)</span>
              <input className="inp" value={draft.baseUrl || ""} onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })} placeholder="https://.../v1" />
            </label>
          )}

          {error && <div className="form-error">{error}</div>}
          <div className="pf-actions">
            <button className="btn primary" onClick={save}>Kaydet ve kullan</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>Vazgeç</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Settings — General section
   ============================================================ */
function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button className={"switch-wrap big" + (on ? " on" : "")} onClick={onClick}>
      <span className="switch"><span className="knob" /></span>
      <span className="sw-state">{on ? "Açık" : "Kapalı"}</span>
    </button>
  );
}

function GeneralSection() {
  const { diffOn, toggleDiff, diffProviderId, setDiffProvider, providers, activeProvider, confidenceOn, setConfidenceOn } = useStore();
  const others = providers.filter((p) => p.id !== activeProvider);
  return (
    <div className="set-sec">
      <h2>Genel ayarlar</h2>
      <p className="sec-desc">Yanıtların nasıl üretileceğini ve hangi ek ölçümlerin yapılacağını buradan belirleyin.</p>

      <div className="set-card">
        <div className="set-card-head">
          <div>
            <h3>Karşılaştırma (diff)</h3>
            <p>Sorunuz aynı anda iki sağlayıcıya gönderilir; yanıtlar yan yana gösterilir, satır farkı görülebilir. İki modelin aynı soruya nasıl farklı yaklaştığını izlemek için idealdir.</p>
          </div>
          <Toggle on={diffOn} onClick={toggleDiff} />
        </div>
        {diffOn && (
          <label className="fld">
            <span className="fld-l">İkinci sağlayıcı (aktif olana karşı yarışır)</span>
            <select className="inp" value={diffProviderId} onChange={(e) => setDiffProvider(e.target.value)}>
              <option value="">Otomatik — listedeki ilk uygun sağlayıcı</option>
              {others.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}
            </select>
            {!others.length && <span className="fld-h warn-t">Karşılaştırma için ikinci bir sağlayıcı eklemelisiniz (Sağlayıcılar bölümü).</span>}
          </label>
        )}
      </div>

      <div className="set-card">
        <div className="set-card-head">
          <div>
            <h3>Güven skoru</h3>
            <p>Her yanıtın ardından modele “bu cevaba 0–1 arası ne kadar güveniyorsun?” sorulur ve sonuç mesajın altında gösterilir. Yanıt başına ekstra bir küçük API çağrısı yapar.</p>
          </div>
          <Toggle on={confidenceOn} onClick={() => setConfidenceOn(!confidenceOn)} />
        </div>
      </div>

      <div className="set-card">
        <div className="set-card-head">
          <div>
            <h3>Verileriniz nerede?</h3>
            <p className="paths">
              <span>🔑 API anahtarları → <code>api.txt</code></span>
              <span>💬 Sohbetler, bellek, ayarlar → <code>sohbet gecmisi\sohbetler.json</code></span>
              <span>İki dosya da <code>ustura.bat</code> ile aynı klasördedir. Tarayıcı depolaması kullanılmaz; uygulama ayrı bir pencerede çalışır.</span>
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
      <h2>Personalar</h2>
      <p className="sec-desc">
        Persona, modelin sohbet boyunca takınacağı kimlik ve üsluptur. Yazdığınız talimat her mesajda modele
        görünmez şekilde iletilir. Her sohbet için üst bardaki <b>Persona</b> menüsünden seçilir.
      </p>

      <div className="prov-list">
        {personas.map((p) => (
          <div key={p.id} className="prov-card">
            <div className="prov-main">
              <div className="prov-title">{p.name}</div>
              <div className="prov-model">{p.system}</div>
            </div>
            <div className="prov-actions">
              <button className="btn ghost sm" onClick={() => setDraft({ ...p })}>Düzenle</button>
              {confirmDel === p.id ? (
                <>
                  <button className="btn danger sm" onClick={() => { deletePersona(p.id); setConfirmDel(""); }}>Evet, sil</button>
                  <button className="btn ghost sm" onClick={() => setConfirmDel("")}>Vazgeç</button>
                </>
              ) : (
                <button className="btn ghost sm danger-t" disabled={personas.length <= 1} title={personas.length <= 1 ? "En az bir persona kalmalı" : ""} onClick={() => setConfirmDel(p.id)}>Sil</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {!draft ? (
        <button className="btn primary wide" onClick={() => setDraft({ id: uid(), name: "", system: "" })}>+ Yeni persona</button>
      ) : (
        <div className="prov-form">
          <div className="pf-head">
            <h3>{personas.some((p) => p.id === draft.id) ? "Personayı düzenle" : "Yeni persona"}</h3>
            <button className="iconbtn" onClick={() => setDraft(null)} title="Vazgeç">✕</button>
          </div>
          <label className="fld">
            <span className="fld-l">Adı</span>
            <input className="inp" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Örn: Hoca, Editör, Kankam…" />
          </label>
          <label className="fld">
            <span className="fld-l">Talimatı (sistem mesajı)</span>
            <textarea className="inp ta" rows={4} value={draft.system} onChange={(e) => setDraft({ ...draft, system: e.target.value })}
              placeholder="Örn: Bir öğretmen gibi sabırla, basit örneklerle anlat. Terimleri açıkla." />
            <span className="fld-h">Modele nasıl davranması gerektiğini düz cümlelerle yazın.</span>
          </label>
          <div className="pf-actions">
            <button className="btn primary" onClick={save} disabled={!draft.name.trim() || !draft.system.trim()}>Kaydet</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>Vazgeç</button>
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
  const items: { t: string; d: string }[] = [
    { t: "Sağlayıcı ve model", d: "Sorularınızı yanıtlayan servis (Gemini, NVIDIA, Groq, OpenRouter, Cloudflare, Cerebras veya özel). Aktif sağlayıcı üst barda görünür; tıklayınca bu ayarlar açılır." },
    { t: "Persona", d: "Modelin kimliği ve üslubu. Her sohbet kendi personasını taşır; üst bardan değiştirebilirsiniz." },
    { t: "Mod", d: "Yanıtın düşünme kalıbı: Şüpheci kanıt ister, Çelik-adam karşı görüşü en güçlü haliyle kurar, Şeytanın avukatı karşı argüman üretir, İlk prensip kökten türetir, Özet kısa keser. Normal modda ek talimat yoktur." },
    { t: "Karşılaştırma (diff)", d: "Açıkken sorunuz iki sağlayıcıya birden gider. İki yanıt yan yana akar; 'Satır farkını göster' ile farklılıkları renkli görürsünüz." },
    { t: "Bellek", d: "Hakkınızda kalıcı notlar. Sorunuzla ilgili görülen notlar modele hatırlatılır. ◈ Bellek düğmesinden ekleyip silebilirsiniz." },
    { t: "Dondur / çöz", d: "Bir mesajı dondurunca ekranda kalır ama modele gönderilmez; bağlam bütçesinden düşer. Uzun sohbetlerde eski mesajları dondurmak modelin odağını tazeler." },
    { t: "Güven skoru", d: "Modelin kendi yanıtına verdiği 0–100 arası puan. Düşükse yanıta şüpheyle yaklaşın. Genel ayarlardan kapatılabilir." },
    { t: "Bağlam çubuğu", d: "Modele gönderilen metnin tahmini boyutu. Doldukça eski mesajları dondurun." },
    { t: "Eğitim verisi rozeti", d: "Modeller canlı internete erişmez; yanıtlar eğitim verisinden gelir. Güncel olaylarda yanılma olabilir." },
    { t: "Düşünme süreci", d: "Destekleyen modellerde yanıtın altında adım adım akıl yürütme görünür; tıklayınca açılır." },
    { t: "Seçili metni yeniden yazma", d: "Sohbet alanında bir metni fareyle seçin; çıkan menüden daha teknik, daha kısa veya örnekli yazım isteyin." },
  ];
  return (
    <div className="set-sec">
      <h2>Yardım & Hakkında</h2>
      <p className="sec-desc">USTURA'nın her özelliği, düz dille:</p>
      <div className="help-list">
        {items.map((it, i) => (
          <div className="help-item" key={i}>
            <h3>{it.t}</h3>
            <p>{it.d}</p>
          </div>
        ))}
      </div>
      <div className="set-card">
        <h3>Kısayollar</h3>
        <div className="keys">
          <span><kbd>Enter</kbd> gönder</span>
          <span><kbd>Shift</kbd>+<kbd>Enter</kbd> yeni satır</span>
          <span><kbd>Ctrl</kbd>+<kbd>K</kbd> komut paleti</span>
          <span><kbd>Esc</kbd> menüleri kapat</span>
        </div>
      </div>
      <div className="set-card">
        <h3>Hakkında</h3>
        <p className="about">
          USTURA, bilgisayarınızda çalışan yerel bir muhakeme stüdyosudur. Verileriniz cihazınızdan çıkmaz:
          sohbetler <code>sohbet gecmisi\sohbetler.json</code>, anahtarlar <code>api.txt</code> içinde durur.
          Uygulama normal tarayıcı profilinize karışmadan ayrı bir pencerede açılır.
        </p>
        <p className="about about-credit">
          Geliştirici: <b>mertpivvo</b>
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
const NAV: { id: SettingsSection; label: string; icon: string }[] = [
  { id: "providers", label: "Sağlayıcılar", icon: "⌁" },
  { id: "general", label: "Genel", icon: "⚙" },
  { id: "personas", label: "Personalar", icon: "◉" },
  { id: "help", label: "Yardım & Hakkında", icon: "?" },
];

export function Settings({ section, onClose }: { section: SettingsSection; onClose: () => void }) {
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
          <div className="set-nav-title">Ayarlar</div>
          {NAV.map((n) => (
            <button key={n.id} className={"set-nav-b" + (sec === n.id ? " on" : "")} onClick={() => setSec(n.id)}>
              <span className="sn-i">{n.icon}</span>{n.label}
            </button>
          ))}
          <div className="set-nav-foot">
            <span>USTURA v0.5.1</span>
            <span>yerel · MIT</span>
          </div>
        </nav>
        <div className="set-content">
          <button className="iconbtn set-close" onClick={onClose} title="Kapat (Esc)">✕</button>
          {sec === "providers" && <ProvidersSection />}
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
