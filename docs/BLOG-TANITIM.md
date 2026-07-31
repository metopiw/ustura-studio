# Blog / forum tanıtım metni — USTURA

Aşağıyı olduğu gibi (veya hafif kısaltarak) bloguna / foruma yapıştırabilirsin.

---

## Başlık önerileri
1. USTURA: Sohbetlerin buluta gitmediği yerel AI stüdyosu  
2. ChatGPT klonu değil — bilgisayarında çalışan muhakeme aracı  
3. İki modeli yan yana yarıştıran açık kaynak sohbet uygulaması  

*(Birini seç veya karıştır.)*

---

## Yazı

Herkesin cebinde bir yapay zekâ var ama çoğu sohbet hâlâ bir başkasının sunucusunda, bir başkasının arayüzünde akıyor. Anahtarlar tarayıcıya yapışıyor, geçmiş bulutta birikiyor, “hangi model daha iyi?” sorusu da tek kutuya sıkışıyor.

**USTURA** bunun tersine gidiyor.

USTURA, Windows’ta çalışan **yerel bir muhakeme stüdyosu**. Uygulamayı kendi makinen açıyor; API istekleri senin bilgisayarından gidiyor. Anahtarlar yalnızca sende duran bir dosyada (`api.txt`). Sohbetler yine sende, `sohbet gecmisi` klasöründe. “Hesaba giriş yap, buluta senkronize ol” kısmı yok — çünkü ürün o değil.

### Ne işe yarıyor?

Klasik sohbetin ötesinde birkaç şey var:

- **Birden fazla sağlayıcı:** Gemini, NVIDIA NIM, Groq, OpenRouter veya OpenAI-uyumlu özel uçlar.  
- **Karşılaştırma:** Aynı soruyu iki modele birden yollayıp yanıtları yan yana okuyorsun. “Hangisi daha net?” tartışması artık his değil, ekran.  
- **Persona ve modlar:** Üslubu ve düşünme kalıbını sohbete göre değiştiriyorsun (şüpheci, özet, ilk prensip…).  
- **Düşünme seviyesi, bellek, görsel köprüsü, yanıtı yeniden üretme** — muhakemeyi şeffaflaştıran küçük ama işe yarar parçalar.
- Arayüz **Türkçe ve İngilizce**; koyu, sakin, stüdyo hissi.

Kısaca: “tek model, tek kutu, bulut hesabı” yerine **yerel kontrol paneli**.

### Kimin için?

- API anahtarını tarayıcı eklentilerine veya rastgele sitelere vermek istemeyenler  
- İki modeli aynı anda tartmak isteyenler  
- Sohbet geçmişinin kendi diskinde kalmasını sevenler  
- Windows’ta sade, yerel bir AI arayüzü arayanlar  

Kurulum da abartısız: Node.js + `npm install` + `ustura.exe` (veya bat). İlk açılışta ayarlardan sağlayıcı ekliyorsun, bitiyor.

### Açık kaynak

USTURA **MIT** lisanslı ve GitHub’da public:

**https://github.com/metopiw/ustura-studio**

Release sayfasından Windows zip’ini indirebilir, kaynak kodu inceleyebilir, issue açabilir veya katkı gönderebilirsin.  
Repoda **API anahtarı ve sohbet geçmişi yok** — bilerek öyle. Kişisel dosyaların senin makinede kalması tasarımın parçası.

Lisans özgür; kodla oynamak serbest. Tek ricam: lisansı silip “ben yaptım” tabelası asmamak. Emeğe saygı, açık kaynağın da adabı.

### Son söz

Bulut sohbetler lazım olmaya devam edecek. Ama bazen istersin ki araç **senin masanda** dursun: anahtar sende, geçmiş sende, model seçimi sende, iki cevabı yan yana koyup “tamam, bu daha temiz” diyebilesin.

USTURA tam olarak o masaüstü hissi için yazıldı.

İndir / yıldız / fork:  
https://github.com/metopiw/ustura-studio  

Release (Windows):  
https://github.com/metopiw/ustura-studio/releases  

— **mertpivvo** · [@metopiw](https://github.com/metopiw)

---

## Kısa forum / Discord sürümü (isteğe bağlı)

**USTURA** — Windows’ta yerel AI muhakeme stüdyosu.  
Sohbet + iki model karşılaştırma + persona/bellek. Anahtar ve geçmiş bilgisayarında kalır (buluta yazılmaz).  
Açık kaynak (MIT): https://github.com/metopiw/ustura-studio  
Windows indirme: https://github.com/metopiw/ustura-studio/releases  

---

## English short blurb (blog EN ise)

**USTURA** is a local-first AI chat / reasoning studio for Windows. Multi-provider support, side-by-side model compare, personas, memory — and your keys/chats stay on disk, not in someone else’s cloud UI. Open source (MIT): https://github.com/metopiw/ustura-studio
