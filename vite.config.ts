import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { formatSearchContext, runWebSearch, SUPPORTED_SEARCH_PROVIDERS, type SearchProviderId } from "./web/index";
import { serializeWebProviderError, WebProviderError } from "./web/errors";

interface ProviderRecord {
  id: string;
  name: string;
  provider: "gemini" | "nvidia" | "openrouter" | "groq" | "github" | "cloudflare" | "cerebras" | "custom";
  kind: "gemini" | "openai";
  key: string;
  model: string;
  baseUrl?: string;
  hasKey?: boolean;
}

const API_FILE = path.resolve(process.cwd(), "api.txt");
const WEB_API_FILE = path.resolve(process.cwd(), "web-api.txt");
const STORE_DIR = path.resolve(process.cwd(), "sohbet gecmisi");
const CHATS_DIR = path.join(STORE_DIR, "sohbetler");
const META_FILE = path.join(STORE_DIR, "meta.json");
const LEGACY_MONO = path.join(STORE_DIR, "sohbetler.json");
const LEGACY_STORE_FILES = [
  path.resolve(process.cwd(), "Sohbet Geçmişi", "sohbetler.json"),
  path.resolve(process.cwd(), "ustura-data.json"),
];
let apiWriteQueue: Promise<void> = Promise.resolve();
let webApiWriteQueue: Promise<void> = Promise.resolve();
let storeWriteQueue: Promise<void> = Promise.resolve();

interface WebApiRecord {
  version: 2;
  provider: SearchProviderId;
  keys: Partial<Record<SearchProviderId, string>>;
}

const isSearchProviderId = (value: unknown): value is SearchProviderId =>
  SUPPORTED_SEARCH_PROVIDERS.some((provider) => provider.id === value);

async function readWebApiFile(): Promise<WebApiRecord> {
  try {
    const raw = JSON.parse(await fs.readFile(WEB_API_FILE, "utf8"));
    if (raw?.version === 2) {
      const provider: SearchProviderId = isSearchProviderId(raw?.provider) ? raw.provider : "google";
      return {
        version: 2,
        provider,
        keys: Object.fromEntries(SUPPORTED_SEARCH_PROVIDERS.map(({ id }) => [id, String(raw?.keys?.[id] || "").trim()])),
      };
    }
    // v1 migration: the old Gemini grounding key becomes the Google adapter key.
    return {
      version: 2,
      provider: "google",
      keys: { google: String(raw?.geminiKey || "").trim() },
    };
  } catch (err: any) {
    if (err?.code === "ENOENT" || err instanceof SyntaxError) return { version: 2, provider: "google", keys: {} };
    throw err;
  }
}

async function writeWebApiFile(settings: WebApiRecord) {
  const clean: WebApiRecord = {
    version: 2,
    provider: isSearchProviderId(settings.provider) ? settings.provider : "google",
    keys: Object.fromEntries(SUPPORTED_SEARCH_PROVIDERS.map(({ id }) => [id, String(settings.keys[id] || "").trim()])),
  };
  webApiWriteQueue = webApiWriteQueue.catch(() => undefined).then(async () => {
    const tmp = WEB_API_FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(clean, null, 2) + "\n", "utf8");
    await fs.rename(tmp, WEB_API_FILE);
  });
  await webApiWriteQueue;
}

function publicWebSettings(settings: WebApiRecord) {
  return {
    provider: settings.provider,
    hasKeys: Object.fromEntries(SUPPORTED_SEARCH_PROVIDERS.map(({ id }) => [id, Boolean(settings.keys[id])])),
    supportedProviders: SUPPORTED_SEARCH_PROVIDERS,
    file: WEB_API_FILE,
  };
}

const defaults = {
  gemini: { name: "Google Gemini", provider: "gemini", kind: "gemini", model: "gemini-3.5-flash" },
  nvidia: { name: "NVIDIA NIM", provider: "nvidia", kind: "openai", model: "nvidia/nemotron-3-super-120b-a12b", baseUrl: "https://integrate.api.nvidia.com/v1" },
  groq: { name: "Groq", provider: "groq", kind: "openai", model: "openai/gpt-oss-120b", baseUrl: "https://api.groq.com/openai/v1" },
} as const;

function cleanProvider(input: any): ProviderRecord {
  const provider = ["gemini", "nvidia", "openrouter", "groq", "github", "cloudflare", "cerebras", "custom"].includes(input?.provider) ? input.provider : (input?.kind === "gemini" ? "gemini" : "custom");
  const kind = provider === "gemini" ? "gemini" : "openai";
  return {
    id: String(input?.id || crypto.randomUUID()),
    name: String(input?.name || provider),
    provider,
    kind,
    key: String(input?.key || ""),
    model: String(input?.model || ""),
    baseUrl: input?.baseUrl ? String(input.baseUrl) : undefined,
  };
}

function parseLegacyApi(text: string): ProviderRecord[] {
  const out: ProviderRecord[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const sep = line.includes("=") ? "=" : line.includes(":") ? ":" : "";
    if (!sep) continue;
    const [left, ...rest] = line.split(sep);
    const key = rest.join(sep).trim();
    const label = left.trim().toLowerCase();
    if (!key) continue;
    if (label.includes("gemini")) out.push({ id: "gemini-default", key, ...defaults.gemini });
    else if (label.includes("nvidia")) out.push({ id: "nvidia-default", key, ...defaults.nvidia });
    else if (label.includes("groq")) out.push({ id: "groq-default", key, ...defaults.groq });
  }
  return out;
}

async function readApiFile(): Promise<ProviderRecord[]> {
  try {
    const text = await fs.readFile(API_FILE, "utf8");
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : parsed?.providers;
      return Array.isArray(arr) ? arr.map(cleanProvider) : [];
    } catch {
      return parseLegacyApi(text);
    }
  } catch (err: any) {
    if (err?.code !== "ENOENT") throw err;
    await writeApiFile([]);
    return [];
  }
}

async function writeApiFile(providers: ProviderRecord[]) {
  const data = { version: 1, providers: providers.map(cleanProvider) };
  apiWriteQueue = apiWriteQueue.catch(() => undefined).then(async () => {
    const tmp = API_FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
    await fs.rename(tmp, API_FILE);
  });
  await apiWriteQueue;
}

async function bodyJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 64 * 1024 * 1024) throw new Error("İstek gövdesi 64 MB sınırını aştı.");
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function json(res: ServerResponse, status: number, data: any) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}


function safeChatId(id: any) {
  const s = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  return s || "chat";
}

async function readJsonLoose(file: string, fallback: any = {}) {
  try {
    const text = (await fs.readFile(file, "utf8")).replace(/^\uFEFF/, "").trim();
    if (!text) return fallback;
    return JSON.parse(text);
  } catch (err: any) {
    if (err?.code === "ENOENT") return fallback;
    throw err;
  }
}

async function writeJsonAtomic(file: string, data: any) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

async function listChatFiles(): Promise<string[]> {
  try {
    const names = await fs.readdir(CHATS_DIR);
    return names.filter((n) => n.endsWith(".json") && !n.endsWith(".tmp"));
  } catch (err: any) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}

async function migrateMonoStoreIfNeeded() {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.mkdir(CHATS_DIR, { recursive: true });

  // Already migrated?
  const chatFiles = await listChatFiles();
  const metaExists = await fs.access(META_FILE).then(() => true).catch(() => false);
  if (metaExists || chatFiles.length) return;

  // Pull legacy mono file (current path or older paths)
  let mono: any = null;
  const candidates = [LEGACY_MONO, ...LEGACY_STORE_FILES];
  for (const file of candidates) {
    try {
      await fs.access(file);
      const parsed = await readJsonLoose(file, null);
      if (parsed && typeof parsed === "object") {
        mono = parsed;
        // Prefer keeping a backup of the mono under store dir
        if (file !== LEGACY_MONO) {
          try {
            await fs.copyFile(file, path.join(STORE_DIR, "sohbetler.legacy-backup.json"));
          } catch { /* ignore */ }
        }
        break;
      }
    } catch (err: any) {
      if (err?.code !== "ENOENT") throw err;
    }
  }

  if (!mono) {
    await writeJsonAtomic(META_FILE, { memory: [], settings: {} });
    return;
  }

  const settings = mono.settings && typeof mono.settings === "object" ? mono.settings : {};
  const convs = Array.isArray(settings.convs) ? settings.convs : [];
  const { convs: _drop, ...restSettings } = settings;
  await writeJsonAtomic(META_FILE, {
    memory: Array.isArray(mono.memory) ? mono.memory : [],
    settings: restSettings,
  });
  for (const c of convs) {
    if (!c || typeof c !== "object") continue;
    const id = safeChatId(c.id);
    await writeJsonAtomic(path.join(CHATS_DIR, `${id}.json`), { ...c, id });
  }
  // Archive old mono so we don't dual-write forever
  try {
    if (await fs.access(LEGACY_MONO).then(() => true).catch(() => false)) {
      await fs.rename(LEGACY_MONO, path.join(STORE_DIR, "sohbetler.json.bak"));
    }
  } catch { /* ignore */ }
}

async function readAllChats(): Promise<any[]> {
  const files = await listChatFiles();
  const out: any[] = [];
  for (const name of files) {
    const data = await readJsonLoose(path.join(CHATS_DIR, name), null);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      if (!data.id) data.id = name.replace(/\.json$/i, "");
      out.push(data);
    }
  }
  // newest activity first (by last msg ts, else id)
  out.sort((a, b) => {
    const ta = Array.isArray(a.msgs) && a.msgs.length ? Number(a.msgs[a.msgs.length - 1]?.ts || 0) : 0;
    const tb = Array.isArray(b.msgs) && b.msgs.length ? Number(b.msgs[b.msgs.length - 1]?.ts || 0) : 0;
    return tb - ta;
  });
  return out;
}

async function readStoreFile(): Promise<any> {
  await migrateMonoStoreIfNeeded();
  const meta = await readJsonLoose(META_FILE, { memory: [], settings: {} });
  const convs = await readAllChats();
  const settings = meta.settings && typeof meta.settings === "object" ? meta.settings : {};
  return {
    memory: Array.isArray(meta.memory) ? meta.memory : [],
    settings: { ...settings, convs },
  };
}

async function writeStoreFile(store: any) {
  const safe = store && typeof store === "object" && !Array.isArray(store) ? store : {};
  storeWriteQueue = storeWriteQueue.catch(() => undefined).then(async () => {
    await fs.mkdir(CHATS_DIR, { recursive: true });
    const settingsIn = safe.settings && typeof safe.settings === "object" ? safe.settings : {};
    const convs = Array.isArray(settingsIn.convs) ? settingsIn.convs : [];
    const { convs: _drop, ...restSettings } = settingsIn;

    await writeJsonAtomic(META_FILE, {
      memory: Array.isArray(safe.memory) ? safe.memory : [],
      settings: restSettings,
    });

    const keep = new Set<string>();
    for (const raw of convs) {
      if (!raw || typeof raw !== "object") continue;
      const id = safeChatId(raw.id);
      keep.add(`${id}.json`);
      await writeJsonAtomic(path.join(CHATS_DIR, `${id}.json`), { ...raw, id });
    }

    // remove deleted chats
    for (const name of await listChatFiles()) {
      if (!keep.has(name)) {
        try { await fs.unlink(path.join(CHATS_DIR, name)); } catch { /* ignore */ }
      }
    }
  });
  await storeWriteQueue;
}

async function resolveProvider(input: any): Promise<ProviderRecord> {
  const incoming = cleanProvider(input || {});
  if (incoming.key) return incoming;
  const saved = (await readApiFile()).find((p) => p.id === incoming.id);
  return saved ? { ...incoming, key: saved.key, model: incoming.model || saved.model, baseUrl: incoming.baseUrl || saved.baseUrl } : incoming;
}

function providerBase(p: ProviderRecord) {
  if (p.provider === "nvidia") return "https://integrate.api.nvidia.com/v1";
  if (p.provider === "openrouter") return "https://openrouter.ai/api/v1";
  if (p.provider === "groq") return "https://api.groq.com/openai/v1";
  if (p.provider === "github") return "https://models.github.ai/inference";
  if (p.provider === "cerebras") return "https://api.cerebras.ai/v1";
  // Cloudflare: account-specific OpenAI-compatible Workers AI endpoint (user fills ACCOUNT_ID).
  if (p.provider === "cloudflare") {
    const base = (p.baseUrl || "").replace(/\/$/, "");
    if (!base || base.includes("ACCOUNT_ID") || !base.includes("cloudflare.com")) {
      throw new Error("Cloudflare Base URL eksik veya geçersiz. Ayarlar → Sağlayıcılar → Base URL içine hesap kimliğinizi yazın: https://api.cloudflare.com/client/v4/accounts/HESAP_ID/ai/v1");
    }
    return base;
  }
  const base = (p.baseUrl || "").replace(/\/$/, "");
  if (p.provider === "custom" && !base) {
    throw new Error("Özel sağlayıcı için Base URL zorunlu. Cloudflare kullanıyorsanız Servis olarak Cloudflare seçin.");
  }
  return base || "https://api.openai.com/v1";
}

function authHeaders(p: ProviderRecord) {
  const h: Record<string, string> = { "Content-Type": "application/json", Authorization: "Bearer " + p.key };
  if (p.provider === "openrouter") {
    h["HTTP-Referer"] = "http://localhost:5173";
    h["X-Title"] = "USTURA";
  }
  if (p.provider === "github") {
    h.Accept = "application/vnd.github+json";
    h["X-GitHub-Api-Version"] = "2026-03-10";
  }
  return h;
}

async function upstreamError(resp: Response) {
  const text = await resp.text();
  if (!text) return `${resp.status} ${resp.statusText}`;
  try {
    const j = JSON.parse(text);
    const cf = j?.errors?.[0]?.message || j?.error?.message || j?.messages?.[0];
    if (cf && /not available on the Workers Free plan|requires a Workers Paid/i.test(String(cf))) {
      return "Bu model Cloudflare ücretsiz planda yok (Workers Paid gerekir). Free için örn. @cf/zai-org/glm-4.7-flash seçin.";
    }
    if (cf) return String(cf);
  } catch { /* raw text */ }
  return text;
}

async function listModels(p: ProviderRecord) {
  if (!p.key) throw new Error("API anahtarı bulunamadı.");
  if (p.kind === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(p.key)}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Gemini model listesi alınamadı: " + await upstreamError(resp));
    const data: any = await resp.json();
    return (data.models || [])
      .filter((m: any) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
      .map((m: any) => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName || m.name, context: m.inputTokenLimit || null }))
      .filter((m: any) => m.id);
  }

  // Cloudflare Workers AI: OpenAI /models yok — catalog endpoint kullanılır.
  if (p.provider === "cloudflare") {
    const base = providerBase(p);
    const m = base.match(/\/accounts\/([^/]+)\//i);
    if (!m?.[1]) throw new Error("Cloudflare Base URL'den hesap kimliği okunamadı.");
    const accountId = m[1];
    const out: any[] = [];
    let page = 1;
    while (page <= 20) {
      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/catalog/models?page=${page}&per_page=100`;
      const resp = await fetch(url, { headers: authHeaders(p) });
      if (!resp.ok) throw new Error("Cloudflare model listesi alınamadı: " + await upstreamError(resp));
      const data: any = await resp.json();
      if (data?.success === false) {
        const msg = (data.errors || []).map((e: any) => e.message || e.code).join("; ") || "bilinmeyen hata";
        throw new Error("Cloudflare model listesi alınamadı: " + msg);
      }
      const arr = data?.result || data?.result?.models || data?.models || [];
      const list = Array.isArray(arr) ? arr : [];
      for (const item of list) {
        const id = String(item.id || item.name || item.model || "").trim();
        if (!id) continue;
        // Text generation / chat-capable models preferred; keep all with id if task unclear.
        const task = String(item.task?.name || item.task || item.type || "").toLowerCase();
        if (task && !/text|chat|generation|llm|instruct|conversation/.test(task) && /image|speech|embed|classif|translat|whisper|tts|asr|vision-only/.test(task)) {
          continue;
        }
        out.push({
          id: id.startsWith("@cf/") || id.startsWith("@hf/") ? id : id.includes("/") ? id : `@cf/${id}`,
          name: item.name || item.display_name || item.description || id,
          context: item.context_window || item.max_tokens || item.context || null,
        });
      }
      const total = Number(data?.result_info?.total_count || data?.result_info?.count || 0);
      if (!list.length || out.length >= total || list.length < 100) break;
      page += 1;
    }
    // de-dupe
    const seen = new Set<string>();
    return out.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
  }

  // GitHub Models has a dedicated catalog endpoint rather than /inference/models.
  if (p.provider === "github") {
    const resp = await fetch("https://models.github.ai/catalog/models", { headers: authHeaders(p) });
    if (!resp.ok) throw new Error("GitHub Models model listesi alınamadı: " + await upstreamError(resp));
    const data: any = await resp.json();
    const arr = Array.isArray(data) ? data : data?.models || data?.data || [];
    return arr.map((m: any) => ({
      id: String(m.id || "").trim(),
      name: m.name || m.friendly_name || m.summary || m.id,
      context: m.limits?.max_input_tokens || m.context_length || m.context_window || null,
    })).filter((m: any) => m.id);
  }

  const resp = await fetch(providerBase(p) + "/models", { headers: authHeaders(p) });
  if (!resp.ok) throw new Error(`${p.name} model listesi alınamadı: ` + await upstreamError(resp));
  const data: any = await resp.json();
  const arr = Array.isArray(data) ? data : data.data || data.models || [];
  return arr.map((m: any) => ({
    id: String(m.id || m.name || "").replace(/^models\//, ""),
    name: m.name || m.display_name || m.id,
    context: m.context_length || m.context_window || null,
    pricing: m.pricing || null,
  })).filter((m: any) => m.id);
}

async function proxyChat(p: ProviderRecord, context: any[], thinking?: string, web = false) {
  if (!p.key) throw new Error("API anahtarı bulunamadı.");
  if (!p.model) throw new Error("Model seçilmedi.");

  // Thinking level → provider-specific params. Best-effort: caller retries without
  // the level if the model rejects it (not every model supports thinking).
  const GEMINI_BUDGET: Record<string, number> = { off: 0, low: 1024, medium: 4096, high: 8192, xhigh: 16384, max: 24576 };
  const EFFORT: Record<string, string> = { off: "none", low: "low", medium: "medium", high: "high", xhigh: "high", max: "high" };
  const lvl = thinking && thinking in GEMINI_BUDGET ? thinking : "";

  if (p.kind === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(p.key)}`;
    const contents = context.filter((c) => c.role !== "system").map((c) => ({
      role: c.role === "assistant" ? "model" : "user",
      parts: [{ text: c.content }],
    }));
    const sysMsg = context.find((c) => c.role === "system");
    const systemInstruction = sysMsg ? { parts: [{ text: sysMsg.content }] } : undefined;
    const generationConfig: any = { temperature: 0.7 };
    if (lvl) {
      const budget = GEMINI_BUDGET[lvl];
      generationConfig.thinkingConfig = budget === 0 ? { thinkingBudget: 0 } : { thinkingBudget: budget, includeThoughts: true };
    }
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents, systemInstruction, generationConfig, ...(web ? { tools: [{ google_search: {} }] } : {}) }),
    });
  }

  const body: any = { model: p.model, messages: context, stream: true, temperature: 0.7 };
  if (lvl) {
    // Cloudflare Workers AI generally ignores/rejects OpenAI reasoning params — skip.
    if (p.provider === "openrouter") body.reasoning = lvl === "off" ? { enabled: false } : { effort: EFFORT[lvl] };
    else if (p.provider !== "github" && p.provider !== "cloudflare" && p.provider !== "cerebras") body.reasoning_effort = EFFORT[lvl];
  }
  return fetch(providerBase(p) + "/chat/completions", {
    method: "POST",
    headers: authHeaders(p),
    body: JSON.stringify(body),
  });
}

type WebTurnPlan = { action: "search" | "reuse" | "skip"; query: string; text?: string };

function compactFollowUpContext(input: string, maxCharacters = 6_000) {
  const text = String(input || "").trim().slice(0, 10_000);
  if (text.length <= maxCharacters) return text;
  const markers = ["### Web kaynakları", "### Web sources"];
  const markerAt = markers.map((marker) => text.lastIndexOf(marker)).filter((index) => index >= 0).sort((a, b) => b - a)[0];
  const sources = markerAt == null ? "" : text.slice(markerAt);
  const headLimit = Math.max(0, maxCharacters - sources.length - 2);
  return (text.slice(0, headLimit).trimEnd() + (sources ? `\n\n${sources}` : "")).slice(0, maxCharacters);
}

function normalizeWebQuery(input: string, language: "tr" | "en") {
  let query = String(input || "").normalize("NFKC").replace(/\s+/g, " ").trim();
  query = query
    .replace(/\b(güncel|guncel)?\s*(?:web(?:de)?|internet(?:te)?)\s+(?:arama(?:sı|si)?\s+)?(?:yap|ara|araştır|arastir)\b/gi, " ")
    .replace(/\b(?:search|look\s+up|research)\s+(?:the\s+)?(?:web|internet)\b/gi, " ")
    .replace(/\bhaberlerini\b/gi, "haberleri")
    .replace(/\b(bana|lütfen|lutfen|hadi|şimdi|simdi|güncel|guncel|web|internet|arama(?:sı|si)?|getir|göster|goster|bul|araştır|arastir|ara|söyle|soyle|yap|bak|olm|lan|please|show|find|tell|me|search|research|look\s+up|latest|current)\b/gi, " ")
    .replace(/[!?.,;:]+$/g, " ")
    .replace(/\s+/g, " ").trim();
  if (/\bai\b/i.test(query) && !/(yapay\s+zek[aâ]|artificial\s+intelligence)/i.test(query)) {
    query = query.replace(/\bai\b/i, language === "en" ? "artificial intelligence AI" : "yapay zeka AI");
  }
  return query.slice(0, 350);
}

function planWebTurn(
  input: string,
  history: string[],
  cached: { query?: string; text?: string } | undefined,
  language: "tr" | "en",
): WebTurnPlan {
  const message = String(input || "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (!message) return { action: "skip", query: "" };

  const explicitSearch = /\b(web|internet|güncel|guncel|bugün|bugun|son\s+dakika|haber(?:ler|leri|lerini)?|ara(?:ma|ştır|stir)?|latest|current|today|news|search|research|look\s+up)\b/i.test(message);
  const followUp = /\b(dedi(?:ğ|g)im\w*|dedi(?:ğ|g)in\w*|tekrar|yeniden|devam|aynı|ayni|önceki|onceki|bunlar?|bunun|şunlar?|peki|detay|ayrıntı|ayrinti|neler|ne\s+olmuş|ne\s+oldu|neden\s+yazm\w*|link|kaynak|özetle|ozetle|açıkla|acikla|try\s+again|continue|same|previous|these|those|details?|sources?|links?|summarize|explain)\b/i.test(message);
  const cachedText = compactFollowUpContext(String(cached?.text || ""));
  const cachedQuery = String(cached?.query || "").trim().slice(0, 350);

  // A vague continuation is not a new search query. Reuse the bounded note
  // already gathered for the topic instead of searching phrases such as
  // "try again", "do what I said", or "give more detail".
  if (cachedText && followUp && !explicitSearch) {
    return { action: "reuse", query: cachedQuery || normalizeWebQuery(history[history.length - 1] || message, language), text: cachedText };
  }

  const smallTalk = /^(merhaba|selam|sa|hey|hello|hi|teşekkür(?:ler)?|tesekkur(?:ler)?|sağ\s*ol|sag\s*ol|thanks|thank\s+you)[!. ]*$/i.test(message);
  const localTask = /\b(kod\s+yaz|çevir|cevir|imla|düzelt|duzelt|yeniden\s+yaz|şiir|siir|hikaye|hesapla|translate|rewrite|fix\s+the\s+text|write\s+(?:a\s+)?(?:code|poem|story)|calculate)\b/i.test(message);
  if (!explicitSearch && (smallTalk || localTask)) return { action: "skip", query: "" };

  let query = normalizeWebQuery(message, language);
  if (query.split(/\s+/).filter(Boolean).length < 2) {
    const prior = [...history].reverse().map((item) => normalizeWebQuery(item, language)).find((item) => item.split(/\s+/).filter(Boolean).length >= 2);
    if (prior) query = prior;
    else if (cachedText) return { action: "reuse", query: cachedQuery, text: cachedText };
  }
  return query ? { action: "search", query } : { action: "skip", query: "" };
}

// Görsel köprüsü: resmi Gemini'ye gösterir, ayrıntılı metin açıklaması döner.
// Böylece görsel göremeyen modeller de (Groq, NVIDIA vb.) resmi "anlar".
async function describeImage(image: string, mime: string) {
  const gem = (await readApiFile()).find((p) => p.provider === "gemini" && p.key);
  if (!gem) throw new Error("Görsel gönderebilmek için Gemini API anahtarı gerekli (Ayarlar → Sağlayıcılar). Resmi Gemini görüp diğer modellere anlatır.");
  const model = gem.model || "gemini-3.5-flash";
  const base64 = image.replace(/^data:[^;]+;base64,/, "");
  if (!base64) throw new Error("Görsel verisi boş.");
  const prompt = "Bu görseli nesnel ve ayrıntılı biçimde Türkçe anlat: görünen tüm metinleri aynen aktar; düzeni, nesneleri, renkleri ve önemli detayları belirt. Yorum katma, sadece gördüğünü aktar.";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(gem.key)}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime || "image/png", data: base64 } }, { text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    }),
  });
  if (!resp.ok) throw new Error("Gemini görseli işleyemedi: " + await upstreamError(resp));
  const data: any = await resp.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((x: any) => x.text || "").join("").trim();
  if (!text) throw new Error("Gemini görsel açıklaması boş döndü.");
  return text;
}

function localApiPlugin(): Plugin {
  const install = (server: any) => {
    server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const url = new URL(req.url || "/", "http://localhost");
      if (!url.pathname.startsWith("/api/ustura/")) return next();
      try {
        if (req.method === "GET" && url.pathname === "/api/ustura/store") {
          return json(res, 200, { store: await readStoreFile(), dir: STORE_DIR, chats: CHATS_DIR });
        }

        if (req.method === "PUT" && url.pathname === "/api/ustura/store") {
          const incoming = await bodyJson(req);
          await writeStoreFile(incoming.store);
          return json(res, 200, { ok: true, dir: STORE_DIR, chats: CHATS_DIR });
        }

        if (req.method === "GET" && url.pathname === "/api/ustura/providers") {
          const providers = (await readApiFile()).map((p) => ({ ...p, key: "", hasKey: Boolean(p.key) }));
          return json(res, 200, { providers, file: API_FILE });
        }

        if (req.method === "PUT" && url.pathname === "/api/ustura/providers") {
          const incoming = await bodyJson(req);
          const previous = await readApiFile();
          const oldKeys = new Map(previous.map((p) => [p.id, p.key]));
          const providers = (Array.isArray(incoming.providers) ? incoming.providers : []).map((raw: any) => {
            const p = cleanProvider(raw);
            p.key = p.key || oldKeys.get(p.id) || "";
            return p;
          });
          await writeApiFile(providers);
          return json(res, 200, { ok: true, providers: providers.map((p) => ({ ...p, key: "", hasKey: Boolean(p.key) })) });
        }

        if (req.method === "GET" && url.pathname === "/api/ustura/web-settings") {
          return json(res, 200, publicWebSettings(await readWebApiFile()));
        }

        if (req.method === "PUT" && url.pathname === "/api/ustura/web-settings") {
          const input = await bodyJson(req);
          const previous = await readWebApiFile();
          const provider: SearchProviderId = isSearchProviderId(input.provider) ? input.provider : previous.provider;
          const deleteKey = input.deleteKey === true;
          const suppliedKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
          const apiKey = deleteKey ? "" : suppliedKey || previous.keys[provider] || "";
          if (!deleteKey && !apiKey) return json(res, 400, { error: `${SUPPORTED_SEARCH_PROVIDERS.find((item) => item.id === provider)?.name || provider} API anahtarı gerekli.` });
          const settings: WebApiRecord = { version: 2, provider, keys: { ...previous.keys, [provider]: apiKey } };
          await writeWebApiFile(settings);
          return json(res, 200, { ok: true, ...publicWebSettings(settings) });
        }

        if (req.method === "POST" && url.pathname === "/api/ustura/models") {
          const input = await bodyJson(req);
          const provider = await resolveProvider(input.provider);
          return json(res, 200, { models: await listModels(provider) });
        }

        if (req.method === "POST" && url.pathname === "/api/ustura/vision") {
          const input = await bodyJson(req);
          const text = await describeImage(String(input.image || ""), String(input.mime || "image/png"));
          return json(res, 200, { text });
        }

        if (req.method === "POST" && url.pathname === "/api/ustura/web") {
          const input = await bodyJson(req);
          const language = input.language === "en" ? "en" : "tr";
          const relatedMessages = Array.isArray(input.relatedMessages) ? input.relatedMessages.map((item: any) => String(item || "").slice(0, 500)).slice(-2) : [];
          const cached = input.cached && typeof input.cached === "object"
            ? { query: String(input.cached.query || "").slice(0, 350), text: String(input.cached.text || "").slice(0, 10_000) }
            : undefined;
          const plan = planWebTurn(String(input.query || ""), relatedMessages, cached, language);
          const settings = await readWebApiFile();
          if (plan.action === "reuse") {
            return json(res, 200, { action: "reuse", query: plan.query, text: plan.text || "", provider: settings.provider });
          }
          if (plan.action === "skip") {
            return json(res, 200, { action: "skip", query: "", text: "", provider: settings.provider });
          }
          try {
            const response = await runWebSearch(settings.provider, settings.keys, {
              query: plan.query,
              maxResults: 6,
              language,
              country: language === "en" ? "US" : "TR",
              freshness: /haber|news|güncel|latest|today|bugün/i.test(plan.query) ? "week" : undefined,
              timeoutMs: 20_000,
            });
            return json(res, 200, { action: "search", query: plan.query, provider: response.provider, text: formatSearchContext(response, language), results: response.results });
          } catch (error) {
            const payload = serializeWebProviderError(error);
            const status = error instanceof WebProviderError ? (error.status || 502) : 500;
            return json(res, status, payload);
          }
        }

        if (req.method === "POST" && url.pathname === "/api/ustura/chat") {
          const input = await bodyJson(req);
          const provider = await resolveProvider(input.provider);
          const context = Array.isArray(input.context) ? input.context : [];
          const thinking = typeof input.thinking === "string" ? input.thinking : "";
          const web = input.web === true;
          let upstream = await proxyChat(provider, context, thinking, web);
          if ((!upstream.ok || !upstream.body) && thinking) {
            // Model düşünme parametresini reddetti → parametresiz tekrar dene (bug koruması).
            upstream = await proxyChat(provider, context, undefined, web);
          }
          if (!upstream.ok || !upstream.body) {
            const detail = await upstreamError(upstream);
            return json(res, upstream.status || 502, { error: detail });
          }
          res.statusCode = 200;
          res.setHeader("Content-Type", upstream.headers.get("content-type") || "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache, no-transform");
          res.setHeader("Connection", "keep-alive");
          Readable.fromWeb(upstream.body as any).pipe(res);
          return;
        }

        return json(res, 404, { error: "Bilinmeyen yerel API yolu." });
      } catch (err: any) {
        return json(res, 500, { error: err?.message || String(err) });
      }
    });
  };

  return {
    name: "ustura-local-api",
    configureServer: install,
    configurePreviewServer: install,
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  base: "./",
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
