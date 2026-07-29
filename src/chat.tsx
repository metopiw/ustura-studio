import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "./store";
import { estTokens, fmtDur, MODES, MODE_NORMAL_DESC, THINKING, type Msg, type ReasonNode, type ProviderCfg, type ProviderSource } from "./lib";
import { Markdown } from "./markdown";
import { DiffView, PRESETS, type SettingsSection } from "./panels";

/* ---------------- Brand logos (gerçek PNG asset) ---------------- */
const BRAND_LOGO: Partial<Record<ProviderSource, string>> = {
  nvidia: "/brands/nvidia-avatar.png",
  gemini: "/brands/gemini-avatar.png",
  groq: "/brands/groq-avatar.png",
  openrouter: "/brands/openrouter-avatar.png",
  cloudflare: "/brands/cloudflare-avatar.png",
  cerebras: "/brands/cerebras-avatar.png",
};

function BrandLogo({ kind, size = 16 }: { kind: ProviderSource | "user" | "unknown"; size?: number }) {
  const src = kind !== "user" && kind !== "unknown" ? BRAND_LOGO[kind] : undefined;
  if (src) {
    return (
      <img
        className="brand-logo"
        src={src}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
    );
  }
  if (kind === "user") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="9" r="3.5" stroke="currentColor" strokeWidth="1.6"/>
        <path d="M5.5 19c1.4-3 3.7-4.5 6.5-4.5s5.1 1.5 6.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.5" opacity=".7"/>
      <circle cx="12" cy="12" r="3" fill="currentColor" opacity=".85"/>
    </svg>
  );
}

function guessSource(name?: string, model?: string, providers?: ProviderCfg[]): ProviderSource | "unknown" {
  if (providers?.length) {
    const hit = providers.find((p) => p.name === name || (model && p.model === model));
    if (hit) return hit.provider;
  }
  const s = `${name || ""} ${model || ""}`.toLowerCase();
  if (/nvidia|nim|nemotron|glm-5|minimax|deepseek-ai\//.test(s)) return "nvidia";
  if (/gemini|google/.test(s)) return "gemini";
  if (/groq/.test(s)) return "groq";
  if (/openrouter/.test(s)) return "openrouter";
  if (/cloudflare|@cf\//.test(s)) return "cloudflare";
  if (/cerebras/.test(s)) return "cerebras";
  return "unknown";
}

function ProviderAvatar({ name, model, user }: { name?: string; model?: string; user?: boolean }) {
  const providers = useStore((s) => s.providers);
  if (user) {
    return <span className="avatar user" title="Sen"><BrandLogo kind="user" size={14} /></span>;
  }
  const kind = guessSource(name, model, providers);
  return (
    <span className={"avatar ai logo-" + kind} title={name || "Model"}>
      <BrandLogo kind={kind} size={18} />
    </span>
  );
}
function Drop({ label, tip, children, wide, active }: {
  label: ReactNode; tip?: string; children: ReactNode; wide?: boolean; active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="drop" ref={ref}>
      <button className={"dropbtn" + (active ? " accent" : "")} title={tip} onClick={() => setOpen((o) => !o)}>
        {label}<span className="caret">▾</span>
      </button>
      {open && <div className={"menu" + (wide ? " wide" : "")} onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}

/* ---------------- Sidebar ---------------- */
export function Sidebar({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { convs, active, setActive, newConv, deleteConv, renameConv } = useStore();
  const [editing, setEditing] = useState("");
  const [draft, setDraft] = useState("");

  const commit = (id: string) => { renameConv(id, draft); setEditing(""); };

  return (
    <aside className="side">
      <div className="brand">
        <img className="brand-full" src="/brands/ustura-full.png" alt="USTURA" draggable={false} />
      </div>

      <button className="newbtn" onClick={newConv}>
        <span className="plus">+</span> Yeni sohbet
      </button>

      <div className="side-sec">
        <div className="sec-label">Sohbetler</div>
        <div className="conv-list">
          {convs.map((c) => (
            <div key={c.id} className={"row" + (c.id === active ? " active" : "")} onClick={() => setActive(c.id)}>
              {editing === c.id ? (
                <input
                  className="row-edit"
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commit(c.id);
                    if (e.key === "Escape") setEditing("");
                  }}
                  onBlur={() => commit(c.id)}
                />
              ) : (
                <>
                  <span className="row-ico" aria-hidden>💬</span>
                  <span className="ttl">{c.title}</span>
                  <span className="row-actions" onClick={(e) => e.stopPropagation()}>
                    <button title="Yeniden adlandır" onClick={() => { setEditing(c.id); setDraft(c.title); }}>✎</button>
                    <button title="Sohbeti sil" className="danger"
                      onClick={() => { if (confirm(`"${c.title}" silinsin mi? Bu işlem geri alınamaz.`)) deleteConv(c.id); }}>🗑</button>
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="side-foot">
        <button className="foot-btn" onClick={() => useStore.getState().toggleMem()}>
          <span className="fi" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M6.5 4.5h9.2c1.2 0 2.3.9 2.3 2.2v12.1c0 .7-.7 1.2-1.4.9l-2.3-1.1c-.3-.1-.7-.1-1 0l-2.1 1c-.4.2-.8.2-1.2 0l-2.1-1c-.3-.1-.7-.1-1 0l-2.1 1c-.7.3-1.5-.2-1.5-.9V6.7c0-1.2 1-2.2 2.2-2.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
              <path d="M9 9h6.5M9 12.5H14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
          </span>
          Bellek
        </button>
        <button className="foot-btn" onClick={() => onSettings("providers")}>
          <span className="fi" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.6"/>
              <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
          </span>
          Ayarlar
        </button>
        <button className="foot-btn mono" onClick={() => useStore.getState().togglePalette()} title="Komut paleti">
          ⌘K
        </button>
      </div>
    </aside>
  );
}

/* ---------------- Quick model switch (topbar) ---------------- */
function ModelSwitch({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { providers, activeProvider, switchModel } = useStore();
  const provider = providers.find((p) => p.id === activeProvider);
  const [open, setOpen] = useState(false);
  const [fetched, setFetched] = useState<Record<string, { id: string; label: string }[]>>({});
  const [loading, setLoading] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", esc); };
  }, [open]);

  const usable = providers.filter((p) => p.key || p.hasKey);

  // Preset list + provider's current model + (optional) live API list, deduped.
  const modelsFor = (p: ProviderCfg) => {
    const seen = new Set<string>();
    const out: { id: string; label: string }[] = [];
    for (const m of [...(PRESETS[p.provider]?.models || []), ...(fetched[p.id] || [])]) {
      if (!seen.has(m.id)) { seen.add(m.id); out.push(m); }
    }
    if (p.model && !seen.has(p.model)) out.unshift({ id: p.model, label: p.model });
    return out;
  };

  const loadModels = async (p: ProviderCfg) => {
    setLoading(p.id);
    try {
      const res = await fetch("/api/ustura/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: p }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Model listesi alınamadı.");
      setFetched((f) => ({ ...f, [p.id]: (data.models || []).map((m: any) => ({ id: String(m.id), label: String(m.name || m.id) })) }));
    } catch (e: any) {
      useStore.getState().toast("Model listesi alınamadı: " + (e?.message || e));
    } finally { setLoading(""); }
  };

  return (
    <div className="drop" ref={ref}>
      <button
        className={"provider-chip" + (!provider ? " warn" : "")}
        onClick={() => setOpen((o) => !o)}
        title={provider ? "Model değiştir — tıkla, listeden seç" : "Henüz sağlayıcı yok — tıkla ve ekle"}
      >
        {provider ? (
          <span className="pc-logo"><BrandLogo kind={provider.provider} size={16} /></span>
        ) : (
          <span className={"dot off"} />
        )}
        <span className="pc-name">{provider ? provider.name : "Sağlayıcı ekle"}</span>
        {provider?.model && <span className="pc-model">{provider.model}</span>}
        <span className="caret">▾</span>
      </button>
      {open && (
        <div className="menu wide model-menu">
          {usable.length === 0 && (
            <button className="mi link" onClick={() => { setOpen(false); onSettings("providers"); }}>
              ⚠ Sağlayıcı yok — API anahtarı eklemek için tıkla →
            </button>
          )}
          {usable.map((p) => (
            <div key={p.id} className="ms-group">
              <div className="ms-head">
                <span className={"dot" + (p.id === activeProvider ? "" : " off")} />
                {p.name}
                <button
                  className="ms-load"
                  disabled={loading === p.id}
                  onClick={() => void loadModels(p)}
                  title="Bu sağlayıcının güncel model listesini API'den çek"
                >{loading === p.id ? "yükleniyor…" : "↻ tüm liste"}</button>
              </div>
              {modelsFor(p).map((m) => {
                const sel = p.id === activeProvider && p.model === m.id;
                return (
                  <button key={m.id} className={"mi ms-model" + (sel ? " sel" : "")} onClick={() => { switchModel(p.id, m.id); setOpen(false); }}>
                    <span className="mi-t">{m.id}{sel && <span className="check">✓</span>}</span>
                    {m.label !== m.id && <span className="mi-d">{m.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="menu-sep" />
          <button className="mi link" onClick={() => { setOpen(false); onSettings("providers"); }}>
            Sağlayıcıları yönet (anahtar ekle / sil) →
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Topbar ---------------- */
export function Topbar({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { convs, active, personas, providers, activeProvider, mode, setMode, setPersona, diffOn, toggleDiff, renameConv } = useStore();
  const conv = convs.find((c) => c.id === active);
  const persona = personas.find((p) => p.id === conv?.personaId) || personas[0];
  const provider = providers.find((p) => p.id === activeProvider);
  const modeInfo = MODES.find((m) => m.id === mode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!conv) return null;

  return (
    <div className="topbar">
      <div className="tb-title">
        {editing ? (
          <input
            className="title-edit"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { renameConv(conv.id, draft); setEditing(false); }
              if (e.key === "Escape") setEditing(false);
            }}
            onBlur={() => { renameConv(conv.id, draft); setEditing(false); }}
          />
        ) : (
          <span className="title" title="Çift tıkla: yeniden adlandır" onDoubleClick={() => { setEditing(true); setDraft(conv.title); }}>
            {conv.title}
          </span>
        )}
      </div>

      <div className="tb-controls">
        <Drop
          label={<><span className="k">◎</span>{persona?.name || "—"}</>}
          tip="Persona — bu sohbette modelin kimliği / üslubu"
        >
          {personas.map((p) => (
            <button key={p.id} className={"mi" + (p.id === persona?.id ? " sel" : "")} onClick={() => setPersona(conv.id, p.id)}>
              <span className="mi-t">{p.name}{p.id === persona?.id && <span className="check">✓</span>}</span>
              <span className="mi-d">{p.system.slice(0, 72)}{p.system.length > 72 ? "…" : ""}</span>
            </button>
          ))}
          <div className="menu-sep" />
          <button className="mi link" onClick={() => onSettings("personas")}>Personaları yönet →</button>
        </Drop>

        <Drop
          active={mode !== "normal"}
          label={<><span className="k">∿</span>{modeInfo?.label || "Normal"}</>}
          tip="Mod — yanıtın düşünme kalıbı"
        >
          <button className={"mi" + (mode === "normal" ? " sel" : "")} onClick={() => setMode("normal")}>
            <span className="mi-t">Normal{mode === "normal" && <span className="check">✓</span>}</span>
            <span className="mi-d">{MODE_NORMAL_DESC}</span>
          </button>
          {MODES.map((m) => (
            <button key={m.id} className={"mi" + (mode === m.id ? " sel" : "")} onClick={() => setMode(m.id)}>
              <span className="mi-t">{m.label}{mode === m.id && <span className="check">✓</span>}</span>
              <span className="mi-d">{m.desc}</span>
            </button>
          ))}
        </Drop>

        <button
          className={"switch-wrap" + (diffOn ? " on" : "")}
          onClick={toggleDiff}
          data-tip="Karşılaştırma: sorunuz aynı anda iki sağlayıcıya gider, yanıtlar yan yana gösterilir."
        >
          <span className="switch"><span className="knob" /></span>
          Karşılaştır
        </button>

        <span className="tb-sep" />

        <ModelSwitch onSettings={onSettings} />

        <button className="iconbtn" title="Ayarlar" onClick={() => onSettings("providers")}>
          <img src="/brands/favicon-32.png" alt="" width="18" height="18" draggable={false} style={{ borderRadius: 4, display: "block", opacity: 0.92 }} />
        </button>
      </div>
    </div>
  );
}

/* ---------------- Context budget ---------------- */
function resolveModelCtx(model?: string, provider?: ProviderSource): number {
  if (!model) return 128000;
  if (provider && PRESETS[provider]) {
    const hit = PRESETS[provider].models.find((m) => m.id === model);
    if (hit?.ctx) return hit.ctx;
  }
  for (const preset of Object.values(PRESETS)) {
    const hit = preset.models.find((m) => m.id === model);
    if (hit?.ctx) return hit.ctx;
  }
  // heuristics
  const s = model.toLowerCase();
  if (/1m|1000k|1048576/.test(s)) return 1048576;
  if (/262|256k/.test(s)) return 262144;
  if (/128k|131k/.test(s)) return 131072;
  return 128000;
}

function fmtCtx(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1) + "M";
  if (n >= 1000) return Math.round(n / 1000) + "K";
  return String(n);
}

function Budget({ msgs, personaSystem }: { msgs: Msg[]; personaSystem: string }) {
  const { providers, activeProvider } = useStore();
  const [open, setOpen] = useState(false);
  const p = providers.find((x) => x.id === activeProvider);
  const cap = resolveModelCtx(p?.model, p?.provider);
  const seg = [
    { label: "persona talimatı", v: estTokens(personaSystem), c: "var(--teal)" },
    { label: "sohbet geçmişi", v: msgs.filter((m) => !m.frozen).reduce((a, m) => a + estTokens(m.text), 0), c: "var(--steel)" },
    { label: "dondurulmuş (gönderilmiyor)", v: msgs.filter((m) => m.frozen).reduce((a, m) => a + estTokens(m.text), 0), c: "var(--txt-3)" },
  ];
  const total = seg.reduce((a, s) => a + s.v, 0);
  const pct = Math.min(100, Math.round((total / cap) * 100));
  const heat = pct >= 85 ? "var(--red)" : pct >= 60 ? "var(--amber)" : "var(--steel)";
  return (
    <div className="budget">
      <button className="budget-head" onClick={() => setOpen((o) => !o)}
        title="Aktif modelin bağlam penceresine göre tahmini doluluk. Doldukça eski mesajları dondurun.">
        <span className="bar">
          <i style={{ width: Math.min(100, (total / cap) * 100) + "%", background: heat }} />
        </span>
        <span className="budget-txt">
          Bağlam %{pct} · ~{total.toLocaleString("tr-TR")} / {fmtCtx(cap)}
          {p?.model ? ` · ${p.model.split("/").pop()}` : ""} {open ? "▴" : "▾"}
        </span>
      </button>
      {open && (
        <div className="budget-detail">
          <span className="budget-model">
            Model: <b>{p?.model || "seçili değil"}</b>
            {p?.name ? ` (${p.name})` : ""}
          </span>
          <span>Pencere: <b>{fmtCtx(cap)}</b> token · doluluk <b>%{pct}</b></span>
          {seg.map((s, i) => (
            <span key={i}><i style={{ background: s.c }} />{s.label} · ~{s.v.toLocaleString("tr-TR")}</span>
          ))}
          <span className="budget-note">Tahminî (harf ÷ 4). Gerçek tokenizer modele göre değişir.</span>
        </div>
      )}
    </div>
  );
}

/* ---------------- Reasoning ---------------- */
function Reasoning({ nodes }: { nodes: ReasonNode[] }) {
  const [open, setOpen] = useState(false);
  if (!nodes.length) return null;
  // SSE deltas arrive token-by-token; merge same-kind pieces, then split on blank
  // lines so the trace reads as clean paragraphs instead of one bullet per token.
  const merged: ReasonNode[] = [];
  for (const n of nodes) {
    const last = merged[merged.length - 1];
    if (last && last.kind === n.kind) last.text += n.text;
    else merged.push({ kind: n.kind, text: n.text });
  }
  const blocks = merged.flatMap((b) =>
    b.kind === "think"
      ? b.text.split(/\n{2,}/).map((t) => ({ kind: b.kind, text: t.trim() })).filter((x) => x.text)
      : [b]
  );
  return (
    <div className="reason">
      <button onClick={() => setOpen((o) => !o)}>
        {open ? "▾" : "▸"} Düşünme süreci <span className="dim">· {open ? "gizle" : "göster"}</span>
      </button>
      {open && (
        <div className="graph">
          {blocks.map((n, i) => <div key={i} className={"node " + (n.kind === "tool" ? "tool" : n.kind === "cut" ? "cut" : "")}>{n.text}</div>)}
        </div>
      )}
    </div>
  );
}

/* ---------------- Single message ---------------- */
export function MessageView({ m, cid, compact }: { m: Msg; cid: string; compact?: boolean }) {
  const { streaming } = useStore();
  const freeze = () => useStore.getState().freezeMsg(cid, m.id);
  const copy = () => {
    void navigator.clipboard?.writeText(m.text).then(
      () => useStore.getState().toast("Panoya kopyalandı."),
      () => useStore.getState().toast("Kopyalama başarısız.")
    );
  };
  const isUser = m.role === "user";
  const waiting = !isUser && !m.text && !m.failed && streaming && !m.stopped;
  const aiLabel = m.providerName || m.model || "Model";

  return (
    <div className={"msg " + m.role + (m.frozen ? " frozen" : "") + (compact ? " compact" : "")}>
      {!isUser && (
        <div className="msg-head">
          <ProviderAvatar name={m.providerName} model={m.model} />
          <span className="who">{aiLabel}</span>
          {m.providerName && m.model && <span className="model-tag">{m.model}</span>}
          {m.frozen && <span className="tag-chip">dondurulmuş</span>}
          {m.stopped && <span className="tag-chip warn">durduruldu</span>}
        </div>
      )}
      {isUser && (m.frozen || m.stopped) && (
        <div className="msg-head user-flags">
          {m.frozen && <span className="tag-chip">dondurulmuş</span>}
          {m.stopped && <span className="tag-chip warn">durduruldu</span>}
        </div>
      )}

      <div className={"msg-body" + (m.failed ? " failed" : "")}>
        {m.image && <img className="msg-img" src={m.image} alt="Gönderilen görsel" />}
        {m.text
          ? <Markdown text={m.text} />
          : waiting
            ? <span className="pulse"><span className="dot" /><span className="dot" /><span className="dot" /></span>
            : m.stopped
              ? <span className="dim">Yanıt durduruldu.</span>
              : null}
      </div>

      {!isUser && <Reasoning nodes={m.reasoning || []} />}

      {!isUser && (
        <div className="meta">
          {m.ms != null && <span className="mi-meta" title="Yanıt süresi">{fmtDur(m.ms)}</span>}
          {m.confidence != null && (
            <span
              className="cal"
              title="Güven skoru: modelin kendi yanıtına 0–100 puanı. Düşükse şüpheyle yaklaşın."
            >
              <span className={"heat " + (m.confidence > .7 ? "high" : m.confidence > .4 ? "mid" : "low")} />
              güven %{Math.round(m.confidence * 100)}
            </span>
          )}
          {m.fresh && (
            <span className="fresh" title="Canlı internet yok; eğitim verisinden üretir. Güncel olaylarda yanılabilir.">
              eğitim verisi
            </span>
          )}
          <span className="meta-actions">
            <button className="mini" onClick={copy} title="Yanıtı panoya kopyala">kopyala</button>
            <button
              className={"mini" + (m.frozen ? " on" : "")}
              onClick={freeze}
              title="Dondur: modele gönderilmez, ekranda kalır. Tekrar tıklayınca çözülür."
            >{m.frozen ? "çöz" : "dondur"}</button>
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------------- Diff pair ---------------- */
function DiffPair({ a, b, cid }: { a: Msg; b: Msg; cid: string }) {
  const [showDiff, setShowDiff] = useState(false);
  return (
    <div className="pair">
      <div className="pair-cols">
        <div className="pair-col a"><MessageView m={a} cid={cid} compact /></div>
        <div className="pair-col b"><MessageView m={b} cid={cid} compact /></div>
      </div>
      <div className="pair-foot">
        <button className="mini" onClick={() => setShowDiff((s) => !s)}>
          {showDiff ? "▾ Satır farkını gizle" : "▸ Satır farkını göster"}
        </button>
      </div>
      {showDiff && <DiffView a={a.text} b={b.text} na={a.providerName || "A"} nb={b.providerName || "B"} />}
    </div>
  );
}

/* ---------------- Stream ---------------- */
export function Stream() {
  const { convs, active, personas } = useStore();
  const conv = convs.find((c) => c.id === active)!;
  const persona = personas.find((p) => p.id === conv.personaId) || personas[0];
  const ref = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  useEffect(() => {
    if (nearBottom.current) ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [conv.msgs.length, conv.msgs[conv.msgs.length - 1]?.text]);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const groups: (Msg | [Msg, Msg])[] = [];
  for (let i = 0; i < conv.msgs.length; i++) {
    const m = conv.msgs[i];
    if (m.pairId && conv.msgs[i + 1]?.pairId === m.pairId) { groups.push([m, conv.msgs[i + 1]]); i++; }
    else groups.push(m);
  }

  return (
    <div className="stream" ref={ref} onScroll={onScroll}>
      {conv.msgs.length > 0 && <Budget msgs={conv.msgs} personaSystem={persona?.system || ""} />}
      {groups.map((g) =>
        Array.isArray(g)
          ? <DiffPair key={g[0].pairId} a={g[0]} b={g[1]} cid={active} />
          : <MessageView key={g.id} m={g} cid={active} />
      )}
    </div>
  );
}

/* ---------------- Empty state ---------------- */
export function EmptyState({ onSettings }: { onSettings: (s: SettingsSection) => void }) {
  const { send, providers, activeProvider, setMode } = useStore();
  const provider = providers.find((p) => p.id === activeProvider);
  const examples = [
    { title: "Bir iddiayı sınava çek", desc: "Şüpheci mod açılır, iddia kanıtlarıyla sorgulanır.", mode: "skeptic" as const, prompt: "Elektrikli arabanın dizelden her koşulda daha çevreci olduğu iddiasını incele." },
    { title: "Kök nedene in", desc: "İlk prensip modu ile ezber değil, temel doğrular.", mode: "firstprinciples" as const, prompt: "Kira fiyatları neden sürekli artıyor? İlk prensiplerden türeterek açıkla." },
    { title: "İki modeli yarıştır", desc: "Karşılaştırma ile iki sağlayıcıdan yan yana yanıt.", mode: null, prompt: "Uzaktan çalışma verimliliği artırır mı? Kısaca tartış." },
  ];
  return (
    <div className="empty">
      <div className="empty-kicker">USTURA · yerel muhakeme stüdyosu</div>
      <h2>Neyi <em>muhakeme</em> edelim?</h2>
      <p>
        Sorunuzu seçtiğiniz yapay zekâ modeline iletir; bellek, düşünme modları ve
        karşılaştırma araçlarıyla yanıtı şeffaflaştırır. Verileriniz bilgisayarınızda kalır.
      </p>
      {!provider && (
        <button className="empty-warn" onClick={() => onSettings("providers")}>
          ⚠ Henüz sağlayıcı eklenmemiş — başlamak için API anahtarı ekleyin →
        </button>
      )}
      <div className="hooks">
        {examples.map((ex, i) => (
          <button key={i} className="hook" onClick={() => { if (ex.mode) setMode(ex.mode); send(ex.prompt); }}>
            <span className="hook-t">{ex.title}</span>
            <span className="hook-d">{ex.desc}</span>
          </button>
        ))}
      </div>
      <div className="hint">
        <kbd>Enter</kbd> gönderir · <kbd>Ctrl</kbd>+<kbd>K</kbd> komut paleti · metin seçince yeniden yazma menüsü açılır
      </div>
    </div>
  );
}

/* ---------------- Composer ---------------- */
export function Composer() {
  const { mode, streaming, setMode, send, stop, thinking, setThinking } = useStore();
  const [text, setText] = useState("");
  const [img, setImg] = useState<{ data: string; mime: string } | null>(null);
  const [float, setFloat] = useState<{ x: number; y: number; text: string } | null>(null);
  const [thinkOpen, setThinkOpen] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const thinkRef = useRef<HTMLDivElement>(null);

  // Close the thinking menu on outside click / Escape.
  useEffect(() => {
    if (!thinkOpen) return;
    const h = (e: MouseEvent) => { if (thinkRef.current && !thinkRef.current.contains(e.target as Node)) setThinkOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setThinkOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", esc); };
  }, [thinkOpen]);

  const readImageFile = (f: File) => {
    if (!f.type.startsWith("image/")) return;
    const r = new FileReader();
    r.onload = () => setImg({ data: String(r.result || ""), mime: f.type });
    r.readAsDataURL(f);
  };

  // Ctrl+V ile panodaki resmi yakala (uygulamanin herhangi bir yerinde).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
      const f = item?.getAsFile();
      if (f) { e.preventDefault(); readImageFile(f); ta.current?.focus(); }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => { if (ta.current) { ta.current.style.height = "auto"; ta.current.style.height = Math.min(200, ta.current.scrollHeight) + "px"; } }, [text]);

  useEffect(() => {
    const up = () => {
      const sel = window.getSelection();
      const t = (sel?.toString() || "").trim();
      if (!t || t.length < 3) { setFloat(null); return; }
      const r = sel!.getRangeAt(0).getBoundingClientRect();
      setFloat({ x: r.left + r.width / 2, y: r.top - 10, text: t });
    };
    document.addEventListener("mouseup", up);
    return () => document.removeEventListener("mouseup", up);
  }, []);

  const modeInfo = MODES.find((m) => m.id === mode);
  const submit = (raw: string) => {
    const v = raw.trim();
    if ((!v && !img) || streaming) return;
    if (raw === text) setText("");
    const attach = img;
    setImg(null);
    void send(v, attach || undefined);
  };

  return (
    <>
      {float && (
        <div className="floatmenu" style={{ left: float.x, top: float.y, transform: "translate(-50%,-100%)" }}>
          <span className="fm-label">Seçili metni:</span>
          <button onClick={() => { const t = float.text; setFloat(null); submit("Şu seçili kısmı daha teknik bir dille yeniden yaz: \"" + t + "\""); }}>daha teknik yaz</button>
          <button onClick={() => { const t = float.text; setFloat(null); submit("Şu seçili kısmı daha kısa yaz: \"" + t + "\""); }}>kısalt</button>
          <button onClick={() => { const t = float.text; setFloat(null); submit("Şu seçili kısmı örneklerle açıklayarak yeniden yaz: \"" + t + "\""); }}>örnekle açıkla</button>
          <button className="fm-x" onClick={() => setFloat(null)}>✕</button>
        </div>
      )}
      <div className="composer">
        {modeInfo && (
          <div className="mode-banner">
            <span><b>{modeInfo.label} modu</b> — {modeInfo.desc}</span>
            <button onClick={() => setMode("normal")} title="Normal moda dön">✕</button>
          </div>
        )}
        {img && (
          <div className="attach-strip">
            <img className="attach-thumb" src={img.data} alt="Eklenen görsel" />
            <span className="attach-info">Görsel eklendi — Gemini okur, aktif model yanıtlar.</span>
            <button className="mini" onClick={() => setImg(null)} title="Görseli kaldır">✕ kaldır</button>
          </div>
        )}
        <div className="band">
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readImageFile(f); e.target.value = ""; }} />
          <button
            className={"attach-btn" + (img ? " on" : "")}
            onClick={() => fileRef.current?.click()}
            title="Görsel ekle (Ctrl+V ile de yapıştırılabilir)"
          >
            <svg className="attach-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M21.44 11.05l-8.49 8.49a5.25 5.25 0 01-7.42-7.42l8.84-8.84a3.5 3.5 0 014.95 4.95l-8.84 8.84a1.75 1.75 0 01-2.47-2.47l7.78-7.78" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <textarea
            ref={ta}
            rows={1}
            placeholder={img ? "Görselle ilgili sorunuzu yazın (boş bırakılabilir)…" : "Mesajınızı yazın…"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(text); } }}
          />
          {streaming
            ? <button className="send stop" onClick={stop} title="Yanıtı durdur">■</button>
            : (
              <>
                <div className="think-pick" ref={thinkRef}>
                  <button
                    className={"think-btn" + (thinkOpen ? " open" : "") + (thinking !== "off" ? " on" : "")}
                    onClick={() => setThinkOpen((o) => !o)}
                    data-tip="Düşünme seviyesi: model yanıtlamadan önce ne kadar düşünsün? Model desteklemiyorsa otomatik yok sayılır."
                  >
                    {THINKING.find((t) => t.id === thinking)?.label || "Düşünme"} {thinkOpen ? "▾" : "▴"}
                  </button>
                  {thinkOpen && (
                    <div className="think-menu">
                      <div className="tm-head">Düşünme seviyesi</div>
                      {THINKING.map((t) => (
                        <button
                          key={t.id}
                          className={"tm-row" + (thinking === t.id ? " on" : "")}
                          onClick={() => { setThinking(t.id); setThinkOpen(false); }}
                        >
                          <span className="think-dot" />
                          <span className="tm-txt"><b>{t.label}</b><small>{t.desc}</small></span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button className="send" disabled={!text.trim() && !img} onClick={() => submit(text)} title="Gönder (Enter)">➤</button>
              </>
            )}
        </div>
        <div className="composer-hint">
          Enter gönderir · Shift+Enter yeni satır · Ctrl+V ile görsel yapıştırılabilir · akış üzerinde metin seçerseniz yeniden yazma menüsü açılır
        </div>
      </div>
    </>
  );
}
