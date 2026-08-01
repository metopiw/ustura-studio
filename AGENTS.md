# USTURA — Agent Onboarding

Yerel (localhost) muhakeme stüdyosu. Kullanıcı coder değil; açıklamalar seçili arayüz dilinde ve buton diliyle yapılır. Arayüz yalnızca Türkçe ve İngilizce destekler.

## Amaç
Gemini / NVIDIA NIM / Groq / OpenRouter / GitHub Models / Cloudflare / Cerebras / özel OpenAI-uyumlu sohbet.
Sohbet sağlayıcı anahtarları `api.txt`, web sağlayıcı tercihi/anahtarları `web-api.txt`, sohbetler diskte tutulur (buluta yazılmaz).

## Stack
- React 18 + TypeScript + Zustand
- Vite 5 (dev + yerel `/api/ustura/*` middleware)
- Saf CSS (`src/styles.css`) — UI kütüphanesi yok
- Tek ekstra paket: `diff`

## Çalıştırma
- **Kullanıcı:** `ustura.exe` veya `ustura.bat`
- Build: `npm run build` (strict TS, yeşil zorunlu)
- Launcher: `tools/UsturaLauncher.cs` + `ustura.ico`

## Disk (kişisel — git'e gitmez)
```
api.txt                          # sağlayıcı anahtarları
web-api.txt                      # seçili web sağlayıcısı + sağlayıcı API anahtarları
sohbet gecmisi/
  meta.json                      # bellek + UI ayarları (sohbet gövdesi YOK)
  sohbetler/
    {id}.json                    # her sohbet ayrı dosya
  sohbetler.json.bak             # eski tek-dosya yedek (migrate sonrası)
```

## Kod haritası
```
vite.config.ts   # yerel API + disk store
src/store.ts     # iş mantığı
src/panels.tsx   # ayarlar + PRESETS
src/chat.tsx     # sohbet UI
src/providers.ts # stream / vision
src/lib.ts       # tipler + bridge
src/i18n.ts      # Türkçe / İngilizce seçim yardımcıları
src/styles.css   # tasarım
web/types.ts     # ortak Search / Reader sözleşmeleri
web/providers/   # Google, Tavily, Brave search adapterları + registry
web/readers/     # Search'ten bağımsız Reader/Extract registry
```

## Özellikler (koru)
Persona (talimatsız Standart dahil), mod, karşılaştır (diff), sağlayıcı gruplu model arama, düşünme seviyesi, bellek, yanıtı yeniden üret, kod kopyalama, dondur, görsel köprüsü, SSE stop, sağlayıcı CRUD, Ctrl+K, modele göre context %, konuşma bağlamlı sınırlı web araması ve Türkçe/İngilizce arayüz.

## Dokunulmaz
1. Sohbet anahtarları sadece `api.txt`, web tercihi/anahtarı sadece `web-api.txt` (localStorage yok)
2. Disk köprüsü: `/api/ustura/store` + `/api/ustura/providers` + `/api/ustura/web-settings` + `/api/ustura/web`
3. UI metinleri yalnızca Türkçe ve İngilizce; üçüncü dil ekleme
4. Thinking fallback (desteklemezse parametresiz tekrar)
5. `npm run build` yeşil
6. Sohbetler: klasörde ayrı JSON (tek dev sohbetler.json'a geri dönme)
7. Web bağlamı: tek arama, en fazla 6 normalize sonuç, toplam en fazla 10.000 karakter; tam sayfa veya sınırsız sonuç yok
8. Web takip mesajları: “tekrar/devam/detay” ham sorgu yapılmaz; son `webContext` kullanılır. Yerel görevler aramayı atlayabilir
9. Web providerları React/store içine eklenmez; `web/providers/*` + registry kullanılır. Reader/Extract aynı registry ile karıştırılmaz

## UI
- Çelik mavi vurgu; sahte marka logosu yasak
- Amber = insan/eylem · Teal = makine (ikincil)
- Görsel değişiklik: `styles.css` öncelik; store/API'ye dokunma
