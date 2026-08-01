# USTURA

**Local reasoning studio** — chat, side-by-side compare, personas, and memory.  
Your data stays on your machine. API keys never go to the cloud.

**[Türkçe ↓](#ustura-türkçe)** · English ↑

![USTURA](docs/preview.png)

---

## What is this?

USTURA is a **local-first** AI chat app for Windows.

- Gemini, NVIDIA NIM, Groq, OpenRouter, GitHub Models, Cloudflare, Cerebras, and custom OpenAI-compatible providers
- **Side-by-side compare** (two models, one prompt)  
- Personas, reasoning modes, thinking level  
- Memory notebook, vision bridge, response regeneration, code-block copy
- Bounded provider-based web search: Google Search, Tavily, or Brave Search
- Turkish and English UI

Author: **mertpivvo** · GitHub: [@metopiw](https://github.com/metopiw)

---

## Quick start (Windows)

1. Install [Node.js](https://nodejs.org/) (LTS).  
2. Download/clone this repo **or** grab the [latest Release zip](https://github.com/metopiw/ustura-studio/releases).  
3. In the folder: `npm install`  
4. Launch with `ustura.exe` or `ustura.bat`.  

On first run: **Settings → Providers** and paste your API key.  
Keys are written only to local `api.txt` — never to browser storage.

> **Note:** Chat history lives under `sohbet gecmisi/sohbetler/` (one JSON file per chat). Those files are personal; they are **not** in the repo. Don’t share them.

### From the Release zip

1. Unzip `ustura-studio-vX.Y.Z-windows.zip`  
2. `npm install`  
3. Double-click `ustura.exe` (or `ustura.bat`)  
4. Add a provider under Settings  

---

## Development

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # production build
```

| Path | Role |
|------|------|
| `src/` | UI (React + TypeScript) |
| `vite.config.ts` | Local API (`/api/ustura/*`) |
| `ustura.bat` | Launcher |
| `ustura.exe` | Icon wrapper around the bat |

---

## Privacy

| What | Where |
|------|--------|
| Chat provider keys | local `api.txt` only |
| Web provider preference / provider API keys | local `web-api.txt` only |
| Chats / memory | `sohbet gecmisi/sohbetler/{id}.json` + `meta.json` (local) |
| On GitHub | source + UI assets only |

`api.txt`, chat files, and personal data are **intentionally** gitignored.

---

## Contributing

- Bugs / ideas: [Issues](https://github.com/metopiw/ustura-studio/issues)  
- PRs welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md)  
- Keep the MIT license notice when you redistribute  

---

## License

[MIT](./LICENSE) © 2026 mertpivvo ([@metopiw](https://github.com/metopiw))

Free to use, modify, and distribute.  
Removing the license notice or claiming sole authorship is both rude and a license violation.  
Commercial use is allowed **with** copyright + license text kept intact.

---

# USTURA (Türkçe)

**Yerel muhakeme stüdyosu** — sohbet, karşılaştırma, persona ve bellek.  
Verileriniz bilgisayarınızda kalır; anahtarlar buluta yazılmaz.

**[English ↑](#ustura)**

---

## Bu nedir?

USTURA, Windows’ta çalışan **yerel** bir yapay zekâ sohbet arayüzüdür.

- Gemini, NVIDIA NIM, Groq, OpenRouter, GitHub Models, Cloudflare, Cerebras ve özel OpenAI-uyumlu servisler
- İki modeli **yan yana karşılaştırma**  
- Persona, muhakeme modları, düşünme seviyesi  
- Bellek defteri, görsel köprüsü, yanıtı yeniden üretme, kod bloğu kopyalama
- Sınırlı sağlayıcı tabanlı web araması: Google Search, Tavily veya Brave Search
- Türkçe ve İngilizce arayüz

Geliştirici: **mertpivvo** · GitHub: [@metopiw](https://github.com/metopiw)

---

## Hızlı başlangıç (Windows)

1. [Node.js](https://nodejs.org/) kurulu olsun (LTS).  
2. Bu repoyu indirin/klonlayın **veya** [Release zip](https://github.com/metopiw/ustura-studio/releases) alın.  
3. Klasörde: `npm install`  
4. `ustura.exe` veya `ustura.bat` ile açın.  

İlk açılışta **Ayarlar → Sağlayıcılar** bölümünden API anahtarınızı ekleyin.  
Anahtar yalnızca yerelde `api.txt` dosyasına yazılır; tarayıcıya kaydedilmez.

> **Not:** Sohbet geçmişi `sohbet gecmisi/sohbetler/` altında (her sohbet ayrı JSON). Bu dosyalar kişiseldir; repoda yoktur ve paylaşmayın.

### Release zip ile

1. `ustura-studio-vX.Y.Z-windows.zip` dosyasını açın  
2. `npm install`  
3. `ustura.exe` (veya `ustura.bat`) çift tıklayın  
4. Ayarlardan sağlayıcı ekleyin  

---

## Geliştirme

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # üretim derlemesi
```

| Dosya | Görev |
|--------|--------|
| `src/` | Arayüz (React + TypeScript) |
| `vite.config.ts` | Yerel API (`/api/ustura/*`) |
| `ustura.bat` | Başlatıcı |
| `ustura.exe` | Bat sarmalayıcı (ikonlu) |

---

## Gizlilik

| Ne | Nerede |
|----|--------|
| API anahtarları | yalnızca `api.txt` (yerel) |
| Sohbet / bellek | `sohbet gecmisi/sohbetler/{id}.json` + `meta.json` (yerel) |
| GitHub’a giden | kaynak kod + arayüz varlıkları |

`api.txt`, sohbet dosyaları ve kişisel veriler **bilinçli olarak** `.gitignore` içindedir.

---

## Destek / katkı

- Hata veya fikir: [Issues](https://github.com/metopiw/ustura-studio/issues)  
- İyileştirme PR’ları memnuniyetle karşılanır — [CONTRIBUTING.md](./CONTRIBUTING.md)  
- Kullanırken isim/kredi bırakmak nezakettir (MIT: lisans metnini silmeyin)

---

## Lisans

[MIT](./LICENSE) © 2026 mertpivvo ([@metopiw](https://github.com/metopiw))

Kod açıktır; özgürce kullanabilir, değiştirebilir ve dağıtabilirsiniz.  
**Kopyalayıp “ben yaptım” diye sunmak** hem nezaketsizdir hem de lisans metnini kaldırmak MIT’ye aykırıdır.  
Ticari kullanımda da telif bildirimi ve lisans metni korunmalıdır.

---

<p align="center"><sub>by mertpivvo · github.com/metopiw</sub></p>
