# USTURA

**Yerel muhakeme stüdyosu** — sohbet, karşılaştırma, persona ve bellek.  
Verileriniz bilgisayarınızda kalır; anahtarlar buluta yazılmaz.

![USTURA](docs/preview.png)

---

## Bu nedir?

USTURA, Windows’ta çalışan **yerel** bir yapay zekâ sohbet arayüzüdür.

- Gemini, NVIDIA NIM, Groq, OpenRouter ve özel OpenAI-uyumlu servisler  
- İki modeli **yan yana karşılaştırma**  
- Persona, muhakeme modları, düşünme seviyesi  
- Bellek defteri, görsel köprüsü, güven skoru  
- Türkçe arayüz  

Geliştirici: **mertpivvo** · GitHub: [@metopiw](https://github.com/metopiw)

---

## Hızlı başlangıç (Windows)

1. [Node.js](https://nodejs.org/) kurulu olsun (LTS).  
2. Bu repoyu indirin veya klonlayın.  
3. Klasörde `npm install`  
4. `ustura.bat` veya `ustura.exe` ile açın.  

İlk açılışta **Ayarlar → Sağlayıcılar** bölümünden API anahtarınızı ekleyin.  
Anahtar yalnızca yerelde `api.txt` dosyasına yazılır; tarayıcıya kaydedilmez.

> **Not:** Sohbet geçmişi `sohbet gecmisi\` klasöründe tutulur. Bu dosyalar kişiseldir; repoda yoktur ve paylaşmayın.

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
| Sohbet / bellek | `sohbet gecmisi\sohbetler.json` (yerel) |
| GitHub’a giden | kaynak kod + arayüz varlıkları |

`api.txt`, sohbet dosyaları ve kişisel veriler **bilinçli olarak** `.gitignore` içindedir.

---

## Destek / katkı

- Hata veya fikir: [Issues](https://github.com/metopiw/ustura-studio/issues)  
- İyileştirme PR’ları memnuniyetle karşılanır  
- Kullanırken isim/kredi bırakmak nezakettir (MIT bunu zorunlu tutar: lisans metnini silmeyin)

---

## Lisans

[MIT](./LICENSE) © 2026 mertpivvo ([@metopiw](https://github.com/metopiw))

Kod açıktır; özgürce kullanabilir, değiştirebilir ve dağıtabilirsiniz.  
**Kopyalayıp “ben yaptım” diye sunmak** hem nezaketsizdir hem de lisans metnini kaldırmak MIT’ye aykırıdır.  
Ticari kullanımda da telif bildirimi ve lisans metni korunmalıdır.

---

<p align="center"><sub>by mertpivvo · github.com/metopiw</sub></p>
