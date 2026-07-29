# USTURA — Agent Onboarding

Yerel (localhost) muhakeme stüdyosu. Kullanıcı coder değil; açıklamalar buton dilinde, Türkçe.

## Amaç
Gemini / NVIDIA NIM / Groq / OpenRouter / Cloudflare / Cerebras / özel OpenAI-uyumlu sohbet.
Anahtarlar `api.txt`, sohbetler diskte (buluta yazılmaz).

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
src/providers.ts # stream / vision / confidence
src/lib.ts       # tipler + bridge
src/styles.css   # tasarım
```

## Özellikler (koru)
Persona, mod, karşılaştır (diff), hızlı model, düşünme seviyesi, bellek, güven skoru, dondur, görsel köprüsü, SSE stop, sağlayıcı CRUD, Ctrl+K, modele göre context %.

## Dokunulmaz
1. Anahtarlar sadece `api.txt` (localStorage yok)
2. Disk köprüsü: `/api/ustura/store` + `/api/ustura/providers`
3. UI metinleri Türkçe
4. Thinking fallback (desteklemezse parametresiz tekrar)
5. `npm run build` yeşil
6. Sohbetler: klasörde ayrı JSON (tek dev sohbetler.json'a geri dönme)

## UI
- Çelik mavi vurgu; sahte marka logosu yasak
- Amber = insan/eylem · Teal = makine (ikincil)
- Görsel değişiklik: `styles.css` öncelik; store/API'ye dokunma
