import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";

interface ProviderRecord {
  id: string;
  name: string;
  provider: "gemini" | "nvidia" | "openrouter" | "groq" | "cloudflare" | "cerebras" | "custom";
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

type WebEngine = "free" | "gemini";
interface WebApiRecord { version: 1; engine: WebEngine; geminiKey: string; }

async function readWebApiFile(): Promise<WebApiRecord> {
  try {
    const raw = JSON.parse(await fs.readFile(WEB_API_FILE, "utf8"));
    return {
      version: 1,
      engine: raw?.engine === "gemini" ? "gemini" : "free",
      geminiKey: String(raw?.geminiKey || "").trim(),
    };
  } catch (err: any) {
    if (err?.code === "ENOENT" || err instanceof SyntaxError) return { version: 1, engine: "free", geminiKey: "" };
    throw err;
  }
}

async function writeWebApiFile(settings: WebApiRecord) {
  const clean: WebApiRecord = { version: 1, engine: settings.engine === "gemini" ? "gemini" : "free", geminiKey: String(settings.geminiKey || "").trim() };
  webApiWriteQueue = webApiWriteQueue.catch(() => undefined).then(async () => {
    const tmp = WEB_API_FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(clean, null, 2) + "\n", "utf8");
    await fs.rename(tmp, WEB_API_FILE);
  });
  await webApiWriteQueue;
}

function publicWebSettings(settings: WebApiRecord) {
  return { engine: settings.engine, hasGeminiKey: Boolean(settings.geminiKey), file: WEB_API_FILE };
}

const defaults = {
  gemini: { name: "Google Gemini", provider: "gemini", kind: "gemini", model: "gemini-3.5-flash" },
  nvidia: { name: "NVIDIA NIM", provider: "nvidia", kind: "openai", model: "nvidia/nemotron-3-super-120b-a12b", baseUrl: "https://integrate.api.nvidia.com/v1" },
  groq: { name: "Groq", provider: "groq", kind: "openai", model: "openai/gpt-oss-120b", baseUrl: "https://api.groq.com/openai/v1" },
} as const;

function cleanProvider(input: any): ProviderRecord {
  const provider = ["gemini", "nvidia", "openrouter", "groq", "cloudflare", "cerebras", "custom"].includes(input?.provider) ? input.provider : (input?.kind === "gemini" ? "gemini" : "custom");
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
    else if (p.provider !== "cloudflare" && p.provider !== "cerebras") body.reasoning_effort = EFFORT[lvl];
  }
  return fetch(providerBase(p) + "/chat/completions", {
    method: "POST",
    headers: authHeaders(p),
    body: JSON.stringify(body),
  });
}

function decodeXml(text: string) {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(x?[0-9a-f]+);/gi, (match, n) => {
      const value = parseInt(n[0].toLowerCase() === "x" ? n.slice(1) : n, n[0].toLowerCase() === "x" ? 16 : 10);
      return Number.isFinite(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match;
    })
    .replace(/&([a-z]+);/gi, (m, n) => named[String(n).toLowerCase()] ?? m);
}

function cleanSearchText(text: string, max: number) {
  return decodeXml(decodeXml(text)).replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

type WebTurnPlan = { action: "search" | "reuse" | "skip"; query: string; text?: string };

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
  const cachedText = String(cached?.text || "").trim().slice(0, 10_000);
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

function relevanceTerms(query: string) {
  const stop = new Set(["güncel", "guncel", "bugün", "bugun", "haber", "haberler", "haberleri", "latest", "current", "today", "news", "the", "and", "için", "icin", "nedir", "nelerdir"]);
  return [...new Set(query.toLocaleLowerCase("tr-TR").match(/[\p{L}\p{N}]+/gu) || [])]
    .filter((term) => (term.length >= 3 || term === "ai") && !stop.has(term));
}

async function researchFree(query: string, language: "tr" | "en" = "tr", forceGeneral = false): Promise<{ text: string; engine: "free" }> {
  const en = language === "en";
  const prompt = String(query || "").trim().slice(0, 600);
  if (!prompt) throw new Error(en ? "The web search query cannot be empty." : "Web araması için soru boş olamaz.");
  const lowered = prompt.toLocaleLowerCase("tr-TR");
  const newsIntent = !forceGeneral && ["haber", "güncel", "bugün", "gündem", "son dakika", "latest", "news"].some((word) => lowered.includes(word));
  const newsTerms = prompt
    .replace(/bugünün|bugün|güncel|haberlerini|haberleri|haberler|haber|gündeminden|gündemi|gündem|son dakika/gi, " ")
    .replace(/\b(bana|getir|göster|ara|bul|nelerdir|nedir|latest|news|today|show|find|search)\b/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 350);
  const aiNewsIntent = /\bai\b|yapay\s+zek[aâ]|artificial\s+intelligence/i.test(prompt);
  const resolvedNewsTerms = aiNewsIntent
    ? (en ? '("artificial intelligence" OR AI)' : '("yapay zeka" OR "artificial intelligence" OR AI)')
    : newsTerms;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  let resp: Response;
  try {
    const url = newsIntent
      ? en
        ? `https://news.google.com/rss/search?q=${encodeURIComponent((resolvedNewsTerms || "world") + " when:7d")}&hl=en-US&gl=US&ceid=US:en`
        : `https://news.google.com/rss/search?q=${encodeURIComponent((resolvedNewsTerms || "Türkiye dünya") + " when:7d")}&hl=tr&gl=TR&ceid=TR:tr`
      : `https://www.bing.com/search?format=rss&setlang=${en ? "en-US" : "tr-TR"}&cc=${en ? "US" : "TR"}&q=${encodeURIComponent(prompt)}`;
    resp = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "USTURA/0.6 local-search" } });
  } catch (err) {
    if (newsIntent) return researchFree(prompt, language, true);
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (!resp.ok) {
    if (newsIntent) return researchFree(prompt, language, true);
    throw new Error(`${en ? "Free web search failed" : "Ücretsiz web araması başarısız"}: ${resp.status} ${resp.statusText}`);
  }
  const xml = (await resp.text()).slice(0, 1_000_000);
  const terms = relevanceTerms(prompt);
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 24).flatMap((match) => {
    const item = match[1];
    const title = cleanSearchText(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "", 180);
    const description = cleanSearchText(item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "", 700);
    const uri = decodeXml(item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "").trim();
    const rawDate = cleanSearchText(item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || "", 100);
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const published = parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toLocaleString(en ? "en-US" : "tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" }) : "";
    if (!title || !/^https?:\/\//i.test(uri)) return [];
    try {
      const parsed = new URL(uri);
      const searchable = `${title} ${description}`.toLocaleLowerCase("tr-TR");
      const relevance = terms.reduce((score, term) => score + (searchable.includes(term) ? 1 : 0), 0);
      if (terms.length && relevance === 0) return [];
      return [{ title: title.replace(/[\[\]]/g, ""), description, uri: parsed.toString().slice(0, 500), hostname: parsed.hostname, published, relevance }];
    } catch { return []; }
  }).sort((a, b) => b.relevance - a.relevance).slice(0, 6);
  if (!items.length) {
    if (newsIntent) return researchFree(prompt, language, true);
    throw new Error(en ? "Free web search returned no results." : "Ücretsiz web araması sonuç döndürmedi.");
  }
  const date = new Date().toLocaleDateString(en ? "en-US" : "tr-TR", { timeZone: "Europe/Istanbul" });
  const text = [
    en
      ? `Keyless web search · ${date}. These are bounded titles and summaries from search results; do not invent details absent from the sources.`
      : `Anahtarsız web araması · ${date}. Bunlar arama sonucundaki sınırlı başlık ve özetlerdir; kaynakta yazmayan ayrıntıyı uydurma.`,
    ...items.map((item, i) => en
      ? `${i + 1}. ${item.title}${item.published ? `\nPublished: ${item.published}` : ""}\nSummary: ${item.description || "No summary."}\nSource domain: ${item.hostname}`
      : `${i + 1}. ${item.title}${item.published ? `\nYayın: ${item.published}` : ""}\nÖzet: ${item.description || "Özet yok."}\nKaynak alan adı: ${item.hostname}`),
  ].join("\n\n");
  return { text: text + `\n\n### ${en ? "Web sources" : "Web kaynakları"}\n` + items.map((item, i) => `${i + 1}. [${item.title}](${item.uri})`).join("\n"), engine: "free" as const };
}

async function researchGemini(query: string, key: string, language: "tr" | "en" = "tr") {
  const en = language === "en";
  const prompt = String(query || "").trim().slice(0, 4000);
  if (!prompt) throw new Error(en ? "The web search query cannot be empty." : "Web araması için soru boş olamaz.");
  const model = "gemini-2.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: en
        ? `Today is ${new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" })}. Search the web for the following user question and prepare a concise, factual English research note that another AI model can use in its answer. State dates explicitly. Question:\n\n${prompt}`
        : `Bugün ${new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" })}. Şu kullanıcı sorusu için web'de arama yap ve başka bir yapay zekâ modelinin yanıtında kullanabileceği kısa, olgusal, Türkçe bir araştırma notu hazırla. Tarihleri açık yaz. Soru:\n\n${prompt}` }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
    }),
  });
  if (!resp.ok) throw new Error((en ? "Gemini web search failed: " : "Gemini web araması başarısız: ") + await upstreamError(resp));
  const data: any = await resp.json();
  const candidate = data?.candidates?.[0];
  const answer = (candidate?.content?.parts || []).filter((x: any) => !x.thought).map((x: any) => x.text || "").join("").trim().slice(0, 5_500);
  if (!answer) throw new Error(en ? "Gemini web search returned no results." : "Gemini web araması boş döndü.");
  const seen = new Set<string>();
  const sources = (candidate?.groundingMetadata?.groundingChunks || []).flatMap((x: any) => {
    const uri = String(x?.web?.uri || "");
    if (!/^https?:\/\//i.test(uri) || seen.has(uri)) return [];
    try {
      const parsed = new URL(uri);
      seen.add(uri);
      return [{ uri: parsed.toString().slice(0, 500), title: String(x?.web?.title || parsed.hostname).replace(/[\[\]]/g, "").slice(0, 160) }];
    } catch { return []; }
  }).slice(0, 6);
  const sourceText = sources.length ? `\n\n### ${en ? "Web sources" : "Web kaynakları"}\n` + sources.map((s: any, i: number) => `${i + 1}. [${s.title}](${s.uri})`).join("\n") : "";
  return { text: answer + sourceText, engine: "gemini" as const };
}

async function researchWeb(query: string, language: "tr" | "en" = "tr") {
  const settings = await readWebApiFile();
  if (settings.engine === "gemini" && settings.geminiKey) {
    try {
      return await researchGemini(query, settings.geminiKey, language);
    } catch (err: any) {
      const fallback = await researchFree(query, language);
      return { ...fallback, fallback: true, warning: err?.message || String(err) };
    }
  }
  return researchFree(query, language);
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
          const deleteKey = input.deleteKey === true;
          const suppliedKey = typeof input.geminiKey === "string" ? input.geminiKey.trim() : "";
          const geminiKey = deleteKey ? "" : suppliedKey || previous.geminiKey;
          const requestedEngine: WebEngine = input.engine === "gemini" ? "gemini" : "free";
          const engine: WebEngine = deleteKey ? "free" : requestedEngine;
          if (engine === "gemini" && !geminiKey) return json(res, 400, { error: "Gemini web modu için API anahtarı gerekli." });
          const settings: WebApiRecord = { version: 1, engine, geminiKey };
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
          const history = Array.isArray(input.history) ? input.history.map((item: any) => String(item || "").slice(0, 500)).slice(-6) : [];
          const cached = input.cached && typeof input.cached === "object"
            ? { query: String(input.cached.query || "").slice(0, 350), text: String(input.cached.text || "").slice(0, 10_000) }
            : undefined;
          const plan = planWebTurn(String(input.query || ""), history, cached, language);
          if (plan.action === "reuse") {
            const settings = await readWebApiFile();
            return json(res, 200, { action: "reuse", query: plan.query, text: plan.text || "", engine: settings.engine });
          }
          if (plan.action === "skip") {
            const settings = await readWebApiFile();
            return json(res, 200, { action: "skip", query: "", text: "", engine: settings.engine });
          }
          return json(res, 200, { action: "search", query: plan.query, ...await researchWeb(plan.query, language) });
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
