# CHANGELOG

## v0.7.0 — 2026-08-01

### Model seçimi ve sağlayıcılar
- Model menüsü açılır açılmaz üstteki boş alan doğrudan arama kutusudur; büyütece ayrıca basmak gerekmez
- 30 Temmuz 2026'da tamamen kapatılan GitHub Models sağlayıcısı ve API kodu kaldırıldı; eski kayıtlar arayüzde gösterilmez

### Web provider mimarisi
- API'siz Bing/Google News RSS araması ve otomatik fallback tamamen kaldırıldı
- Ortak `WebSearchProvider`, `SearchRequest`, `SearchResult` ve bağımsız Reader/Extract sözleşmeleri eklendi
- Provider seçimi registry üzerinden yapılır; Google Search, Tavily ve Brave adapterları ayrı dosyalardadır
- Timeout, `AbortController`, eksik anahtar, kimlik doğrulama, kota/rate-limit ve servis hataları ortak hata tiplerine taşındı
- Eski Gemini web anahtarı kaybolmadan Google Search adapter anahtarına otomatik migrate edilir
- Son altı mesajı sorguya katma kaldırıldı; yalnızca mevcut mesaj ve en fazla iki ilişkili önceki mesaj değerlendirilir
- Takip turlarında 10.000 karakterlik araştırmanın tamamı tekrar basılmaz; kaynakları koruyan en fazla 6.000 karakterlik görünüm kullanılır
- Tek aramada en fazla 6 normalize sonuç, yinelenen URL/başlık temizliği ve toplam 10.000 karakter web bağlamı korunur
- Ayarlar ekranı desteklenen Search API'lerini açıkça gösterir ve her sağlayıcının anahtarı ayrı kaydedilip silinebilir

## v0.6.1 — 2026-08-01

### Web araması
- Web açıkken son mesajı körlemesine arama kaldırıldı; yerel planlayıcı önce arama gerekip gerekmediğini ve gerçek konu sorgusunu belirler
- “Tekrar dene”, “dediğimi yap”, “detaylandır” gibi takip mesajları yeni arama yapmak yerine aynı konunun sınırlı araştırma notunu kullanır
- Selamlaşma, kod yazma ve çeviri gibi web gerektirmeyen görevlerde web açık kalsa bile arama yapılmaz
- “Güncel web araması yap AI haberlerini getir” türü komutlar `yapay zeka AI haberleri` konusuna temizlenir; sonuçlar konu terimleriyle yeniden sıralanır
- Haber sorgularında son yedi gün ve AI için Türkçe/İngilizce eş anlamlı sorgu genişletmesi eklendi
- Modele yalnızca bağlantı vermek yerine başlık, özet ve tarihe dayanarak olayı açıklama talimatı eklendi

## v0.6.0 — 2026-07-31

### Dil
- Ayarlar → Genel bölümüne **Türkçe / English** arayüz seçimi eklendi
- Menüler, bildirimler, yardım metinleri ve yerleşik mod talimatları seçilen dile uyar
- Kullanıcının sohbet ve özel persona metinleri çevrilmez

### Web araması
- Mesaj alanına resimli **web açık / kapalı** düğmesi eklendi
- Anahtarsız ücretsiz arama ve ayrı anahtarlı Gemini Google Search arasında seçim eklendi
- Gemini kotası/bağlantısı başarısız olduğunda ücretsiz motora tek mesajlık güvenli geri dönüş eklendi
- Web tercihi ve Gemini web anahtarı çalışma klasöründeki gitignore'lu `web-api.txt` dosyasında tutulur; ayarlardan değiştirilebilir veya silinebilir
- Bağlama en fazla 6 sonuç ve sonuç başına 700 karakter eklenir; tam sayfalar indirilmez

### Sohbet ve maliyet
- **Standart** artık gerçek talimatsız moddur; boş sistem/persona mesajı API'ye gönderilmez
- Boş nihai yanıt döndüren modeller için düşünme kapalı otomatik tek tekrar eklendi
- Model menüsüne sağlayıcı gruplarını koruyan arama eklendi
- Son model yanıtını yeniden üretme eklendi
- Kod bloklarına tek tıkla kopyalama eklendi
- Her yanıtın ardından ek API isteği yapan güven skoru kaldırıldı

## v0.5.1 — 2026-07-29
### Depolama
- Sohbetler artık **tek dev JSON değil**
- `sohbet gecmisi/sohbetler/{id}.json` — her konuşma ayrı
- `sohbet gecmisi/meta.json` — bellek + ayarlar
- Eski `sohbetler.json` otomatik migrate → `.bak`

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
- Llama 4 Scout: Meta 10M iddiası; Cloudflare host limiti ~131K
- GLM 5.2 Cloudflare free’de çoğu hesapta kapalı (Workers Paid)

## v0.4.0 — 2026-07-28
### Yayın
- İlk public GitHub sürümü (`ustura-studio`)
- MIT lisans, README, katkı / güvenlik notları

### Arayüz
- Premium koyu tema + çelik mavi vurgu
- Marka logosu, arka plan, sağlayıcı logoları
- Sağ alt: `by mertpivvo` · Hakkında: github.com/metopiw

## 2026-07-27 — ustura.exe launcher
- `ustura.exe` + `ustura.ico` + `tools/UsturaLauncher.cs`
