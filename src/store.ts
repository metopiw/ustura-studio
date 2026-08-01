import { create } from "zustand";
import { uid, MODES, THINKING, similarity, bridge, modePrefix as localizedModePrefix, thinkingDesc, thinkingLabel, type Msg, type Persona, type ProviderCfg, type MemItem, type Mode, type ProviderSource, type ToastItem, type ThinkingLevel, type WebProviderInfo, type WebSearchProviderId } from "./lib";
import { ui, type Language } from "./i18n";
import { buildContext, stream, describeImage, researchWeb } from "./providers";

interface Conv { id: string; title: string; msgs: Msg[]; personaId: string; }

interface State {
  convs: Conv[]; active: string;
  personas: Persona[]; providers: ProviderCfg[]; activeProvider: string;
  memory: MemItem[]; mode: Mode; diffOn: boolean; diffProviderId: string; webOn: boolean;
  webProvider: WebSearchProviderId; webHasKeys: Record<WebSearchProviderId, boolean>; webSupportedProviders: WebProviderInfo[]; webSettingsFile: string;
  language: Language;
  streaming: boolean; thinking: ThinkingLevel;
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
  setThinking: (t: ThinkingLevel) => void;
  setWebOn: (on: boolean) => void;
  setLanguage: (language: Language) => void;
  configureWeb: (provider: WebSearchProviderId, apiKey?: string, deleteKey?: boolean) => Promise<void>;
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
  regenerate: (cid: string, mid: string) => Promise<void>;
  send: (content: string, image?: { data: string; mime: string }, reuseImageDesc?: string) => Promise<void>;
}

const STANDARD_PERSONA: Persona = { id: "std", name: "Standart", system: "" };

const DEFAULT_PERSONAS: Persona[] = [
  STANDARD_PERSONA,
  { id: "ustura", name: "USTURA", system: "Muhakeme motoru gibi düşün; doğruya en kısa yoldan ulaş, yüzeysellik yasak." },
];

function normalizePersonas(raw: any): { personas: Persona[]; legacyStandardIds: Set<string> } {
  const input: Persona[] = Array.isArray(raw) ? raw.filter((p) => p && typeof p.id === "string") : [];
  const legacyStandardIds = new Set(
    input
      .filter((p) => p.id === STANDARD_PERSONA.id || ["standart", "standard"].includes(String(p.name || "").trim().toLocaleLowerCase("tr-TR")))
      .map((p) => p.id),
  );
  let standardAdded = false;
  const personas = input.flatMap((p) => {
    if (!legacyStandardIds.has(p.id)) return [p];
    if (standardAdded) return [];
    standardAdded = true;
    return [STANDARD_PERSONA];
  });
  if (!standardAdded) personas.unshift(STANDARD_PERSONA);
  return { personas, legacyStandardIds };
}

let activeCtrl: AbortController | null = null;

function inferProvider(p: any): ProviderCfg {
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
}

const freshConv = (language: Language = "tr"): Conv => ({ id: uid(), title: ui(language, "Yeni sohbet", "New chat"), msgs: [], personaId: "std" });

export const useStore = create<State>((set, get) => ({
  convs: [], active: "", personas: DEFAULT_PERSONAS, providers: [], activeProvider: "",
  memory: [], mode: "normal", diffOn: false, diffProviderId: "", thinking: "medium", webOn: false,
  webProvider: "google", webHasKeys: { google: false, tavily: false, brave: false }, webSupportedProviders: [], webSettingsFile: "web-api.txt",
  language: "tr",
  streaming: false, palette: false, memPanel: false, toasts: [],

  boot: async () => {
    const data = await bridge.readStore();
    const s = data.settings || {};
    const normalized = normalizePersonas(s.personas);
    const language: Language = s.language === "en" ? "en" : "tr";
    const loadedConvs = s.convs && s.convs.length ? s.convs : [freshConv(language)];
    const convs = loadedConvs.map((c: Conv) => normalized.legacyStandardIds.has(c.personaId) ? { ...c, personaId: STANDARD_PERSONA.id } : c);
    const providers: ProviderCfg[] = (s.providers || []).map(inferProvider);
    const activeProvider = providers.some((p) => p.id === s.activeProvider) ? s.activeProvider : providers[0]?.id || "";
    const active = convs.some((c: Conv) => c.id === s.active) ? s.active : convs[0].id;
    set({
      convs, active,
      personas: s.personas?.length ? normalized.personas : DEFAULT_PERSONAS,
      providers, activeProvider,
      memory: data.memory || [],
      mode: s.mode || "normal",
      diffOn: Boolean(s.diffOn),
      diffProviderId: typeof s.diffProviderId === "string" ? s.diffProviderId : "",
      thinking: THINKING.some((t) => t.id === s.thinking) ? s.thinking : "medium",
      webOn: Boolean(s.webOn),
      webProvider: ["google", "tavily", "brave"].includes(data.webSettings?.provider) ? data.webSettings.provider : "google",
      webHasKeys: {
        google: Boolean(data.webSettings?.hasKeys?.google),
        tavily: Boolean(data.webSettings?.hasKeys?.tavily),
        brave: Boolean(data.webSettings?.hasKeys?.brave),
      },
      webSupportedProviders: Array.isArray(data.webSettings?.supportedProviders) ? data.webSettings.supportedProviders : [],
      webSettingsFile: String(data.webSettings?.file || "web-api.txt"),
      language,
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
        thinking: s.thinking,
        webOn: s.webOn,
        language: s.language,
      },
    });
  },
  newConv: () => {
    set((s) => { const c = freshConv(s.language); return { convs: [c, ...s.convs], active: c.id }; });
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
      if (!convs.length) convs = [freshConv(s.language)];
      const active = s.active === id ? convs[0].id : s.active;
      return { convs, active };
    });
    get().toast(ui(get().language, "Sohbet silindi.", "Chat deleted."));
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
    get().toast(next ? ui(get().language, "Karşılaştırma açık: her soru iki sağlayıcıya gider.", "Compare is on: each question goes to two providers.") : ui(get().language, "Karşılaştırma kapandı.", "Compare is off."));
    queueMicrotask(() => void get().persist());
  },
  setDiffProvider: (id) => { set({ diffProviderId: id }); queueMicrotask(() => void get().persist()); },
  setThinking: (t) => {
    set({ thinking: t });
    const info = THINKING.find((x) => x.id === t);
    if (info) get().toast(ui(get().language, "Düşünme", "Reasoning") + ": " + thinkingLabel(info, get().language) + " — " + thinkingDesc(info, get().language));
    queueMicrotask(() => void get().persist());
  },
  setWebOn: (on) => {
    set({ webOn: on });
    const name = get().webSupportedProviders.find((provider) => provider.id === get().webProvider)?.name || get().webProvider;
    get().toast(on ? ui(get().language, `Web açık: gerektiğinde ${name} kullanılacak.`, `Web is on: ${name} will be used when needed.`) : ui(get().language, "Web kapalı: internete arama isteği gönderilmeyecek.", "Web is off: no search request will be sent."));
    queueMicrotask(() => void get().persist());
  },
  setLanguage: (language) => {
    set({ language });
    queueMicrotask(() => void get().persist());
  },
  configureWeb: async (provider, apiKey = "", deleteKey = false) => {
    const result = await bridge.writeWebSettings(provider, apiKey, deleteKey);
    set({
      webProvider: result.provider,
      webHasKeys: result.hasKeys,
      webSupportedProviders: result.supportedProviders,
      webSettingsFile: String(result.file || "web-api.txt"),
    });
    const name = result.supportedProviders.find((item) => item.id === result.provider)?.name || result.provider;
    get().toast(deleteKey ? ui(get().language, `${name} API anahtarı silindi.`, `${name} API key deleted.`) : ui(get().language, `${name} web araması etkin.`, `${name} web search is active.`));
  },
  togglePalette: () => set((s) => ({ palette: !s.palette })),
  toggleMem: () => set((s) => ({ memPanel: !s.memPanel })),
  addMemory: (t) => {
    set((s) => ({ memory: [{ id: uid(), text: t, ts: Date.now() }, ...s.memory] }));
    get().toast(ui(get().language, "Belleğe eklendi.", "Added to memory."));
    queueMicrotask(() => void get().persist());
  },
  delMemory: (id) => {
    set((s) => ({ memory: s.memory.filter((m) => m.id !== id) }));
    get().toast(ui(get().language, "Kayıt unutuldu.", "Memory entry removed."));
    queueMicrotask(() => void get().persist());
  },
  saveProvider: (raw) => {
    const p = inferProvider(raw);
    set((s) => {
      const exists = s.providers.some((x) => x.id === p.id);
      const providers = exists ? s.providers.map((x) => x.id === p.id ? { ...p, hasKey: Boolean(p.key || p.hasKey || x.hasKey) } : x) : [...s.providers, { ...p, hasKey: Boolean(p.key || p.hasKey) }];
      return { providers, activeProvider: p.id };
    });
    get().toast(ui(get().language, "Sağlayıcı kaydedildi ve aktif yapıldı.", "Provider saved and activated."));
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
    get().toast(ui(get().language, "Sağlayıcı silindi.", "Provider deleted."));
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
    get().toast(p.name + " · " + modelId + ui(get().language, " aktif.", " active."));
    queueMicrotask(() => void get().persist());
  },
  setPersona: (cid, pid) => { set((s) => ({ convs: s.convs.map((c) => c.id === cid ? { ...c, personaId: pid } : c) })); queueMicrotask(() => void get().persist()); },
  savePersona: (p) => {
    if (p.id === STANDARD_PERSONA.id) return;
    const clean = { id: p.id || uid(), name: p.name.trim().slice(0, 40), system: p.system.trim() };
    if (!clean.name || !clean.system) return;
    set((s) => {
      const exists = s.personas.some((x) => x.id === clean.id);
      return { personas: exists ? s.personas.map((x) => (x.id === clean.id ? clean : x)) : [...s.personas, clean] };
    });
    get().toast(ui(get().language, "Persona kaydedildi.", "Persona saved."));
    queueMicrotask(() => void get().persist());
  },
  deletePersona: (id) => {
    const s = get();
    if (id === STANDARD_PERSONA.id) { s.toast(ui(s.language, "Standart, talimatsız sohbet seçeneğidir ve silinemez.", "Standard is the instruction-free option and cannot be deleted.")); return; }
    if (s.personas.length <= 1) { s.toast(ui(s.language, "En az bir persona kalmalı.", "At least one persona must remain.")); return; }
    const fallback = s.personas.find((p) => p.id !== id)!.id;
    set((st) => ({
      personas: st.personas.filter((p) => p.id !== id),
      convs: st.convs.map((c) => (c.personaId === id ? { ...c, personaId: fallback } : c)),
    }));
    get().toast(ui(get().language, "Persona silindi; ilgili sohbetler diğer personaya taşındı.", "Persona deleted; affected chats were moved to another persona."));
    queueMicrotask(() => void get().persist());
  },
  freezeMsg: (cid, mid) => {
    set((s) => ({ convs: s.convs.map((c) => c.id !== cid ? c : { ...c, msgs: c.msgs.map((m) => m.id === mid ? { ...m, frozen: !m.frozen } : m) }) }));
    const frozen = get().convs.find((c) => c.id === cid)?.msgs.find((m) => m.id === mid)?.frozen;
    get().toast(frozen ? ui(get().language, "Mesaj donduruldu: artık modele gönderilmeyecek.", "Message frozen: it will no longer be sent to the model.") : ui(get().language, "Mesaj çözüldü: tekrar bağlama dahil.", "Message unfrozen: it is included in context again."));
    queueMicrotask(() => void get().persist());
  },
  toast: (text) => {
    const t = { id: uid(), text };
    set((s) => ({ toasts: [...s.toasts.slice(-2), t] }));
    setTimeout(() => get().dismissToast(t.id), 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  stop: () => { activeCtrl?.abort(); },

  regenerate: async (cid, mid) => {
    const st = get();
    if (st.streaming) return;
    const conv = st.convs.find((c) => c.id === cid);
    if (!conv || cid !== st.active) return;
    const answerIndex = conv.msgs.findIndex((m) => m.id === mid && m.role === "assistant");
    if (answerIndex < 0) return;
    let userIndex = answerIndex - 1;
    while (userIndex >= 0 && conv.msgs[userIndex].role !== "user") userIndex--;
    if (userIndex < 0 || conv.msgs.slice(answerIndex + 1).some((m) => m.role === "user")) {
      get().toast(ui(get().language, "Yalnızca son yanıt yeniden üretilebilir.", "Only the latest answer can be regenerated."));
      return;
    }
    const user = conv.msgs[userIndex];
    set((s) => ({
      convs: s.convs.map((c) => c.id === cid ? { ...c, msgs: c.msgs.slice(0, userIndex) } : c),
    }));
    const mime = user.image?.match(/^data:([^;]+);base64,/)?.[1] || "image/png";
    await get().send(user.text, user.image ? { data: user.image, mime } : undefined, user.imageDesc);
  },

  // Orchestration lives here so EmptyState and Composer share one path.
  // diffOn + second provider => two real parallel calls, paired by pairId.
  send: async (raw: string, image?: { data: string; mime: string }, reuseImageDesc?: string) => {
    const content = (raw || "").trim();
    const st = get();
    if ((!content && !image) || st.streaming) return;
    const conv = st.convs.find((c) => c.id === st.active);
    if (!conv) return;
    const persona = st.personas.find((p) => p.id === conv.personaId) || st.personas[0];
    const provider = st.providers.find((p) => p.id === st.activeProvider);
    const selectedMode = MODES.find((x) => x.id === st.mode);
    const modePrefix = selectedMode ? localizedModePrefix(selectedMode, st.language) : "";

    if (!conv.msgs.length) set((s) => ({ convs: s.convs.map((c) => c.id === conv.id ? { ...c, title: (content || "Görsel").slice(0, 40) } : c) }));

    const userMsg: Msg = { id: uid(), role: "user", text: content, ts: Date.now(), image: image?.data, imageDesc: reuseImageDesc };
    get().pushMsg(conv.id, userMsg);

    const fail = (text: string) => {
      get().pushMsg(conv.id, { id: uid(), role: "assistant", text, ts: Date.now(), failed: true });
      void get().persist();
    };
    if (!provider || (!provider.key && !provider.hasKey)) {
      fail(ui(st.language, "Aktif bir sağlayıcı yok ya da API anahtarı eksik. Sağ üstteki ⚙ Ayarlar → Sağlayıcılar bölümünden ekleyin.", "No active provider is configured or its API key is missing. Add one under ⚙ Settings → Providers."));
      return;
    }
    if (!provider.model) {
      fail(ui(st.language, "Bu sağlayıcı için model seçilmemiş. Ayarlar → Sağlayıcılar bölümünden listeden seçin veya model kimliğini yazın.", "No model is selected for this provider. Choose one under Settings → Providers or enter a model ID."));
      return;
    }

    // Vision bridge: Gemini reads the image once; every provider gets the description.
    if (image && !reuseImageDesc) {
      get().toast(ui(st.language, "Görsel Gemini köprüsünde okunuyor…", "The image is being read through the Gemini bridge…"));
      try {
        const desc = await describeImage(image.data, image.mime);
        userMsg.imageDesc = desc;
        get().patchMsg(conv.id, userMsg.id, { imageDesc: desc });
      } catch (e: any) {
        fail(ui(st.language, "Görsel işlenemedi: ", "Image could not be processed: ") + (e?.message || e));
        return;
      }
    }

    const others = st.providers.filter((p) => p.id !== provider.id && (p.key || p.hasKey) && p.model);
    const second = st.diffOn ? (others.find((p) => p.id === st.diffProviderId) || others[0] || null) : null;
    if (st.diffOn && !second) get().toast(ui(st.language, "Karşılaştırma açık ama ikinci sağlayıcı yok; tek yanıt üretiliyor.", "Compare is on but no second provider is available; generating one answer."));

    // Web is a conversation-aware capability, not a blind pre-request hook.
    // Vague follow-ups reuse the last bounded research note; ordinary local
    // tasks can skip search even while the web toggle remains enabled.
    let webContext = "";
    const needsWebBridge = st.webOn;
    if (needsWebBridge) {
      set({ streaming: true });
      get().toast(ui(st.language, "Web ihtiyacı değerlendiriliyor…", "Checking whether web research is needed…"));
      try {
        const cachedMsg = [...conv.msgs].reverse().find((m) => m.role === "user" && !m.frozen && m.webContext);
        const currentTopic = content || userMsg.imageDesc || ui(st.language, "Görseldeki konu hakkında güncel bilgi bul.", "Find current information about the subject in the image.");
        const priorUserMessages = conv.msgs.filter((m) => m.role === "user" && !m.frozen && m.text.trim());
        const relatedMessages = priorUserMessages
          .map((m, index) => ({ text: m.text, score: similarity(currentTopic, m.text), index }))
          .filter((item) => item.score > 0.12)
          .sort((a, b) => b.score - a.score || b.index - a.index)
          .slice(0, 2)
          .map((item) => item.text);
        const refersBack = /\b(bu|bunu|bunun|bunlar|şu|şunu|şunun|o|onu|onun|aynı|önceki|devam|tekrar|this|that|these|those|same|previous|continue|again)\b/i.test(currentTopic);
        if (!relatedMessages.length && refersBack && priorUserMessages.length) relatedMessages.push(priorUserMessages[priorUserMessages.length - 1].text);
        const research = await researchWeb(
          currentTopic,
          st.language,
          relatedMessages,
          cachedMsg?.webContext ? { query: cachedMsg.webQuery || cachedMsg.text, text: cachedMsg.webContext } : undefined,
        );
        webContext = research.text;
        if (research.action !== "skip") {
          userMsg.webQuery = research.query;
          userMsg.webContext = research.text;
          get().patchMsg(conv.id, userMsg.id, { webQuery: research.query, webContext: research.text });
        }
        if (research.action === "reuse") get().toast(ui(st.language, "Aynı konu için önceki web araştırması kullanılıyor.", "Reusing the previous web research for this topic."));
        else if (research.action === "search") get().toast(ui(st.language, "Web arandı: ", "Web searched: ") + research.query);
      } catch (e: any) {
        set({ streaming: false });
        fail(ui(st.language, "Web araması yapılamadı: ", "Web search failed: ") + (e?.message || e));
        return;
      }
    }

    const pairId = second ? uid() : undefined;
    const mkMsg = (p: ProviderCfg): Msg => ({ id: uid(), role: "assistant", text: "", ts: Date.now(), model: p.model, providerName: p.name, reasoning: [], pairId });
    const aMain = mkMsg(provider);
    get().pushMsg(conv.id, aMain);
    const aSecond = second ? mkMsg(second) : null;
    if (aSecond) get().pushMsg(conv.id, aSecond);

    set({ streaming: true });
    void get().persist();

    const rel = st.memory.filter((m) => similarity(m.text, content) > .12).map((m) => "- " + m.text).join("\n");
    const context = buildContext(persona?.system || "", modePrefix, [...conv.msgs, userMsg], rel, webContext, st.language);
    const ctrl = new AbortController();
    activeCtrl = ctrl;

    const runOne = async (p: ProviderCfg, mid: string) => {
      const t0 = performance.now();
      let acc = "";
      let webUsed = Boolean(webContext);
      const selectedThinking = get().thinking;
      const streamIntoMessage = async (thinking?: ThinkingLevel) => {
        const result = await stream(p, context, {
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
        }, thinking, false, st.language);
        webUsed = webUsed || result.webUsed;
      };
      try {
        await streamIntoMessage(selectedThinking);
        // Some reasoning models can exhaust/finish their turn after emitting
        // thoughts but before emitting any answer text. Retry that one empty
        // result with thinking disabled; never leave a silent blank message.
        if (!acc.trim() && !ctrl.signal.aborted && selectedThinking !== "off") {
          await streamIntoMessage("off");
        }
        const sourceMarkers = ["### Web kaynakları", "### Web sources"];
        const sourceMarker = sourceMarkers.find((marker) => webContext.includes(marker));
        const localizedSourceMarker = "### " + ui(st.language, "Web kaynakları", "Web sources");
        const sourceAt = sourceMarker ? webContext.indexOf(sourceMarker) : -1;
        if (acc.trim() && sourceAt >= 0 && !sourceMarkers.some((marker) => acc.includes(marker))) {
          acc += "\n\n" + webContext.slice(sourceAt).replace(sourceMarker!, localizedSourceMarker);
          get().patchMsg(conv.id, mid, { text: acc });
        }
        if (!acc.trim() && !ctrl.signal.aborted) {
          throw new Error(ui(st.language, "Model nihai yanıt metni göndermedi. Düşünme kapalı otomatik deneme de boş döndü.", "The model returned no final answer text. The automatic retry with reasoning off was also empty."));
        }
        get().patchMsg(conv.id, mid, {
          ms: Math.round(performance.now() - t0),
          fresh: webUsed ? "web" : "train",
          stopped: ctrl.signal.aborted || undefined,
        });
      } catch (e: any) {
        if (ctrl.signal.aborted) {
          get().patchMsg(conv.id, mid, { text: acc, stopped: true, ms: Math.round(performance.now() - t0) });
        } else {
          get().patchMsg(conv.id, mid, { text: acc + (acc ? "\n\n" : "") + ui(st.language, "⚠ Yanıt alınamadı: ", "⚠ Could not get a response: ") + (e?.message || e), failed: !acc });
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
