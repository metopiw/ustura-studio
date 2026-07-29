# CHANGELOG

## v0.5.0 — 2026-07-29
### Sağlayıcılar
- **Cloudflare Workers AI** hazır sağlayıcı (ACCOUNT_ID + katalog model listesi)
- **Cerebras** hazır sağlayıcı (`api.cerebras.ai` · free tier ~1M token/gün)
- Cloudflare modelleri güçlü→zayıf sıralı (Kimi K2.7 Code, K2.6, GPT-OSS…)
- Model başına **context window** (`ctx`) + bütçe çubuğu modele göre % doluluk
- Özel (OpenAI-uyumlu) Base URL zorunlu; boş URL artık sessizce OpenAI’ye gitmez

### Arayüz
- Bağlam: `Bağlam %XX · kullanılan / pencere · model`
- Cloudflare plan hataları Türkçe özetlenir

### Not
- Llama 4 Scout: Meta 10M iddiası; Cloudflare host limiti ~131K (bütçe CF limitine göre)
- GLM 5.2 Cloudflare free’de çoğu hesapta kapalı (Workers Paid)

## v0.4.0 — 2026-07-28
### Yayın
- İlk public GitHub sürümü (`ustura-studio`)
- MIT lisans, README, katkı / güvenlik notları

### Arayüz
- Premium koyu tema + çelik mavi vurgu (ayarlar turuncusu kaldırıldı)
- Marka logosu, arka plan duvar kağıdı (Hermes tarzı cam paneller)
- Sağlayıcı logoları (NVIDIA / Gemini / Groq / OpenRouter)
- Kullanıcı mesajında gereksiz “Sen” etiketi kaldırıldı
- Sağ alt: `by mertpivvo` · Hakkında: github.com/metopiw

### Korunan
- Yerel API anahtarları / sohbet geçmişi diske özel kalır
- Diff, persona, mod, düşünme, bellek, vision, güven skoru

## 2026-07-27 — ustura.exe launcher
- `ustura.exe` eklendi: yanında duran `ustura.bat`’ı çalıştırır (konsolsuz GUI)
- Marka ikon: `ustura.ico`
- Kaynak: `tools/UsturaLauncher.cs`
