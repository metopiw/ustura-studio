import { create } from "zustand";
import { uid, MODES, THINKING, similarity, bridge, type Msg, type Persona, type ProviderCfg, type MemItem, type Mode, type ProviderSource, type ToastItem, type ThinkingLevel } from "./lib";
import { buildContext, stream, confidence, describeImage } from "./providers";

interface Conv { id: string; title: string; msgs: Msg[]; personaId: string; }

interface State {
  convs: Conv[]; active: string;
  personas: Persona[]; providers: ProviderCfg[]; activeProvider: string;
  memory: MemItem[]; mode: Mode; diffOn: boolean; diffProviderId: string;
  confidenceOn: boolean; streaming: boolean; thinking: ThinkingLevel;
  palette: boolean; memPanel: boolean; toasts: ToastItem[];
  boot: () => Promise<void>;
  persist: () => Promise<void>;
  newConv: () => void;
  setActive: (id: string) => void;
  renameConv: (id: string, title: string) => void;
  deleteConv: (id: string) => void;
  pushMsg: (id: string, m: Msg) => void;
  patchMsg: (id: string, mid: string, patch: Partial<Msg>) => void;
  setMode: (m: Mode) => void;
  toggleDiff: () => void;
  setDiffProvider: (id: string) => void;
  setConfidenceOn: (b: boolean) => void;
  setThinking: (t: ThinkingLevel) => void;
  togglePalette: () => void;
  toggleMem: () => void;
  addMemory: (t: string) => void;
  delMemory: (id: string) => void;
  saveProvider: (p: ProviderCfg) => void;
  deleteProvider: (id: string) => void;
  setActiveProvider: (id: string) => void;
  switchModel: (providerId: string, modelId: string) => void;
  setPersona: (cid: string, pid: string) => void;
  savePersona: (p: Persona) => void;
  deletePersona: (id: string) => void;
  freezeMsg: (cid: string, mid: string) => void;
  toast: (text: string) => void;
  dismissToast: (id: string) => void;
  stop: () => void;
  send: (content: string, image?: { data: string; mime: string }) => Promise<void>;
}

const DEFAULT_PERSONAS: Persona[] = [
  { id: "std", name: "Standart", system: "Net, yoğun, gereksiz kelimesiz yanıt ver." },
  { id: "ustura", name: "USTURA", system: "Muhakeme motoru gibi düşün; doğruya en kısa yoldan ulaş, yüzeysellik yasak." },
];

let activeCtrl: AbortController | null = null;

function inferProvider(p: any): ProviderCfg {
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
}

const freshConv = (): Conv => ({ id: uid(), title: "Yeni sohbet", msgs: [], personaId: "std" });

export const useStore = create<State>((set, get) => ({
  convs: [], active: "", personas: DEFAULT_PERSONAS, providers: [], activeProvider: "",
  memory: [], mode: "normal", diffOn: false, diffProviderId: "", confidenceOn: true, thinking: "medium",
  streaming: false, palette: false, memPanel: false, toasts: [],

  boot: async () => {
    const data = await bridge.readStore();
    const s = data.settings || {};
    const convs = s.convs && s.convs.length ? s.convs : [freshConv()];
    const providers: ProviderCfg[] = (s.providers || []).map(inferProvider);
    const activeProvider = providers.some((p) => p.id === s.activeProvider) ? s.activeProvider : providers[0]?.id || "";
    const active = convs.some((c: Conv) => c.id === s.active) ? s.active : convs[0].id;
    set({
      convs, active,
      personas: s.personas?.length ? s.personas : DEFAULT_PERSONAS,
      providers, activeProvider,
      memory: data.memory || [],
      mode: s.mode || "normal",
      diffOn: Boolean(s.diffOn),
      diffProviderId: typeof s.diffProviderId === "string" ? s.diffProviderId : "",
      confidenceOn: s.confidenceOn !== false,
      thinking: THINKING.some((t) => t.id === s.thinking) ? s.thinking : "medium",
    });
  },
  persist: async () => {
    const s = get();
    await bridge.writeStore({
      memory: s.memory,
      settings: {
        convs: s.convs,
        active: s.active,
        personas: s.personas,
        providers: s.providers,
        activeProvider: s.activeProvider,
        mode: s.mode,
        diffOn: s.diffOn,
        diffProviderId: s.diffProviderId,
        confidenceOn: s.confidenceOn,
        thinking: s.thinking,
      },
    });
  },
  newConv: () => {
    set((s) => { const c = freshConv(); return { convs: [c, ...s.convs], active: c.id }; });
    queueMicrotask(() => void get().persist());
  },
  setActive: (id) => { set({ active: id }); queueMicrotask(() => void get().persist()); },
  renameConv: (id, title) => {
    const t = title.trim();
    if (!t) return;
    set((s) => ({ convs: s.convs.map((c) => (c.id === id ? { ...c, title: t.slice(0, 60) } : c)) }));
    queueMicrotask(() => void get().persist());
  },
  deleteConv: (id) => {
    set((s) => {
      let convs = s.convs.filter((c) => c.id !== id);
      if (!convs.length) convs = [freshConv()];
      const active = s.active === id ? convs[0].id : s.active;
      return { convs, active };
    });
    get().toast("Sohbet silindi.");
    queueMicrotask(() => void get().persist());
  },
  pushMsg: (id, m) => set((s) => ({ convs: s.convs.map((c) => c.id === id ? { ...c, msgs: [...c.msgs, m] } : c) })),
  patchMsg: (id, mid, patch) => set((s) => ({
    convs: s.convs.map((c) => c.id !== id ? c : { ...c, msgs: c.msgs.map((m) => m.id === mid ? { ...m, ...patch } : m) }),
  })),
  setMode: (m) => { set({ mode: m }); queueMicrotask(() => void get().persist()); },
  toggleDiff: () => {
    const next = !get().diffOn;
    set({ diffOn: next });
    get().toast(next ? "Karşılaştırma açık: her soru iki sağlayıcıya gider." : "Karşılaştırma kapandı.");
    queueMicrotask(() => void get().persist());
  },
  setDiffProvider: (id) => { set({ diffProviderId: id }); queueMicrotask(() => void get().persist()); },
  setConfidenceOn: (b) => { set({ confidenceOn: b }); queueMicrotask(() => void get().persist()); },
  setThinking: (t) => {
    set({ thinking: t });
    const info = THINKING.find((x) => x.id === t);
    if (info) get().toast("Düşünme: " + info.label + " — " + info.desc);
    queueMicrotask(() => void get().persist());
  },
  togglePalette: () => set((s) => ({ palette: !s.palette })),
  toggleMem: () => set((s) => ({ memPanel: !s.memPanel })),
  addMemory: (t) => {
    set((s) => ({ memory: [{ id: uid(), text: t, ts: Date.now() }, ...s.memory] }));
    get().toast("Belleğe eklendi.");
    queueMicrotask(() => void get().persist());
  },
  delMemory: (id) => {
    set((s) => ({ memory: s.memory.filter((m) => m.id !== id) }));
    get().toast("Kayıt unutuldu.");
    queueMicrotask(() => void get().persist());
  },
  saveProvider: (raw) => {
    const p = inferProvider(raw);
    set((s) => {
      const exists = s.providers.some((x) => x.id === p.id);
      const providers = exists ? s.providers.map((x) => x.id === p.id ? { ...p, hasKey: Boolean(p.key || p.hasKey || x.hasKey) } : x) : [...s.providers, { ...p, hasKey: Boolean(p.key || p.hasKey) }];
      return { providers, activeProvider: p.id };
    });
    get().toast("Sağlayıcı kaydedildi ve aktif yapıldı.");
    queueMicrotask(() => get().persist());
  },
  deleteProvider: (id) => {
    set((s) => {
      const providers = s.providers.filter((p) => p.id !== id);
      return {
        providers,
        activeProvider: s.activeProvider === id ? providers[0]?.id || "" : s.activeProvider,
        diffProviderId: s.diffProviderId === id ? "" : s.diffProviderId,
      };
    });
    get().toast("Sağlayıcı silindi.");
    queueMicrotask(() => get().persist());
  },
  setActiveProvider: (id) => {
    set({ activeProvider: id });
    queueMicrotask(() => get().persist());
  },
  // Quick switch from the topbar: change model and/or provider in one action.
  switchModel: (providerId, modelId) => {
    const p = get().providers.find((x) => x.id === providerId);
    if (!p) return;
    set((s) => ({
      providers: s.providers.map((x) => (x.id === providerId ? { ...x, model: modelId } : x)),
      activeProvider: providerId,
    }));
    get().toast(p.name + " · " + modelId + " aktif.");
    queueMicrotask(() => void get().persist());
  },
  setPersona: (cid, pid) => { set((s) => ({ convs: s.convs.map((c) => c.id === cid ? { ...c, personaId: pid } : c) })); queueMicrotask(() => void get().persist()); },
  savePersona: (p) => {
    const clean = { id: p.id || uid(), name: p.name.trim().slice(0, 40), system: p.system.trim() };
    if (!clean.name || !clean.system) return;
    set((s) => {
      const exists = s.personas.some((x) => x.id === clean.id);
      return { personas: exists ? s.personas.map((x) => (x.id === clean.id ? clean : x)) : [...s.personas, clean] };
    });
    get().toast("Persona kaydedildi.");
    queueMicrotask(() => void get().persist());
  },
  deletePersona: (id) => {
    const s = get();
    if (s.personas.length <= 1) { s.toast("En az bir persona kalmalı."); return; }
    const fallback = s.personas.find((p) => p.id !== id)!.id;
    set((st) => ({
      personas: st.personas.filter((p) => p.id !== id),
      convs: st.convs.map((c) => (c.personaId === id ? { ...c, personaId: fallback } : c)),
    }));
    get().toast("Persona silindi; ilgili sohbetler diğer personaya taşındı.");
    queueMicrotask(() => void get().persist());
  },
  freezeMsg: (cid, mid) => {
    set((s) => ({ convs: s.convs.map((c) => c.id !== cid ? c : { ...c, msgs: c.msgs.map((m) => m.id === mid ? { ...m, frozen: !m.frozen } : m) }) }));
    const frozen = get().convs.find((c) => c.id === cid)?.msgs.find((m) => m.id === mid)?.frozen;
    get().toast(frozen ? "Mesaj donduruldu: artık modele gönderilmeyecek." : "Mesaj çözüldü: tekrar bağlama dahil.");
    queueMicrotask(() => void get().persist());
  },
  toast: (text) => {
    const t = { id: uid(), text };
    set((s) => ({ toasts: [...s.toasts.slice(-2), t] }));
    setTimeout(() => get().dismissToast(t.id), 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  stop: () => { activeCtrl?.abort(); },

  // Orchestration lives here so EmptyState and Composer share one path.
  // diffOn + second provider => two real parallel calls, paired by pairId.
  send: async (raw: string, image?: { data: string; mime: string }) => {
    const content = (raw || "").trim();
    const st = get();
    if ((!content && !image) || st.streaming) return;
    const conv = st.convs.find((c) => c.id === st.active);
    if (!conv) return;
    const persona = st.personas.find((p) => p.id === conv.personaId) || st.personas[0];
    const provider = st.providers.find((p) => p.id === st.activeProvider);
    const modePrefix = MODES.find((x) => x.id === st.mode)?.prefix || "";

    if (!conv.msgs.length) set((s) => ({ convs: s.convs.map((c) => c.id === conv.id ? { ...c, title: (content || "Görsel").slice(0, 40) } : c) }));

    const userMsg: Msg = { id: uid(), role: "user", text: content, ts: Date.now(), image: image?.data };
    get().pushMsg(conv.id, userMsg);

    const fail = (text: string) => {
      get().pushMsg(conv.id, { id: uid(), role: "assistant", text, ts: Date.now(), failed: true });
      void get().persist();
    };
    if (!provider || (!provider.key && !provider.hasKey)) {
      fail("Aktif bir sağlayıcı yok ya da API anahtarı eksik. Sağ üstteki ⚙ Ayarlar → Sağlayıcılar bölümünden ekleyin.");
      return;
    }
    if (!provider.model) {
      fail("Bu sağlayıcı için model seçilmemiş. Ayarlar → Sağlayıcılar bölümünden listeden seçin veya model kimliğini yazın.");
      return;
    }

    // Vision bridge: Gemini reads the image once; every provider gets the description.
    if (image) {
      get().toast("Görsel Gemini köprüsünde okunuyor…");
      try {
        const desc = await describeImage(image.data, image.mime);
        userMsg.imageDesc = desc;
        get().patchMsg(conv.id, userMsg.id, { imageDesc: desc });
      } catch (e: any) {
        fail("Görsel işlenemedi: " + (e?.message || e));
        return;
      }
    }

    const others = st.providers.filter((p) => p.id !== provider.id && (p.key || p.hasKey) && p.model);
    const second = st.diffOn ? (others.find((p) => p.id === st.diffProviderId) || others[0] || null) : null;
    if (st.diffOn && !second) get().toast("Karşılaştırma açık ama ikinci sağlayıcı yok; tek yanıt üretiliyor.");

    const pairId = second ? uid() : undefined;
    const mkMsg = (p: ProviderCfg): Msg => ({ id: uid(), role: "assistant", text: "", ts: Date.now(), model: p.model, providerName: p.name, reasoning: [], pairId });
    const aMain = mkMsg(provider);
    get().pushMsg(conv.id, aMain);
    const aSecond = second ? mkMsg(second) : null;
    if (aSecond) get().pushMsg(conv.id, aSecond);

    set({ streaming: true });
    void get().persist();

    const rel = st.memory.filter((m) => similarity(m.text, content) > .12).map((m) => "- " + m.text).join("\n");
    const context = buildContext(persona.system, modePrefix, [...conv.msgs, userMsg], rel);
    const ctrl = new AbortController();
    activeCtrl = ctrl;

    const runOne = async (p: ProviderCfg, mid: string) => {
      const t0 = performance.now();
      let acc = "";
      try {
        await stream(p, context, {
          signal: ctrl.signal,
          onDelta: (d) => { acc += d; get().patchMsg(conv.id, mid, { text: acc }); },
          onReason: (n) => {
            // Merge token deltas into the last block so the trace stays readable.
            const cur = [...(get().convs.find((c) => c.id === conv.id)?.msgs.find((m) => m.id === mid)?.reasoning || [])];
            const last = cur[cur.length - 1];
            if (last && last.kind === n.kind) cur[cur.length - 1] = { ...last, text: last.text + n.text };
            else cur.push(n);
            get().patchMsg(conv.id, mid, { reasoning: cur });
          },
        }, get().thinking);
        get().patchMsg(conv.id, mid, {
          ms: Math.round(performance.now() - t0),
          fresh: "train",
          stopped: ctrl.signal.aborted || undefined,
        });
        if (get().confidenceOn && acc.trim() && !ctrl.signal.aborted) {
          void confidence(p, content, acc).then((c) => {
            if (c != null) { get().patchMsg(conv.id, mid, { confidence: c }); void get().persist(); }
          });
        }
      } catch (e: any) {
        if (ctrl.signal.aborted) {
          get().patchMsg(conv.id, mid, { text: acc, stopped: true, ms: Math.round(performance.now() - t0) });
        } else {
          get().patchMsg(conv.id, mid, { text: acc + (acc ? "\n\n" : "") + "⚠ Yanıt alınamadı: " + (e?.message || e), failed: !acc });
        }
      }
    };

    try {
      await Promise.all([runOne(provider, aMain.id), ...(aSecond && second ? [runOne(second, aSecond.id)] : [])]);
    } finally {
      if (activeCtrl === ctrl) activeCtrl = null;
      set({ streaming: false });
      void get().persist();
    }
  },
}));
