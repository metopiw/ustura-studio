# USTURA — Agent Onboarding

Yerel (localhost) muhakeme stüdyosu. Kullanıcı coder değil; açıklamalar buton dilinde, Türkçe.

## Amaç
Gemini / NVIDIA NIM / Groq / OpenRouter / özel OpenAI-uyumlu sağlayıcılarla sohbet. Veri buluta gitmez: anahtarlar `api.txt`, sohbetler diskte.

## Stack
- React 18 + TypeScript + Zustand
- Vite 5 (dev + yerel `/api/ustura/*` middleware)
- Saf CSS (`src/styles.css`) — UI kütüphanesi yok
- Tek ekstra paket: `diff`

## Çalıştırma
- **Kullanıcı (önerilen):** `ustura.exe` çift tıkla (sadece `ustura.bat`’ı açar; ikonlu)
- **Alternatif:** `ustura.bat` çift tıkla
- Bat → `npx vite` (127.0.0.1:5173) → Edge/Chrome ayrı profil `--app`
- Build: `npm run build` (strict TS, hatasız geçmeli)
- Launcher kaynak: `tools/UsturaLauncher.cs` + `ustura.ico` → derleme: `csc /target:winexe /win32icon:ustura.ico /out:ustura.exe tools\UsturaLauncher.cs`

## Klasör
```
C:\Users\User\ustura\
  ustura.bat, api.txt, sohbet gecmisi\sohbetler.json
  vite.config.ts          # local API
  src/
    App.tsx               # yerleşim
    chat.tsx              # Sidebar, Topbar, Stream, Composer…
    panels.tsx            # Ayarlar, Bellek, Ctrl+K, DiffView
    store.ts              # tüm iş mantığı
    providers.ts          # stream / vision / confidence
    lib.ts                # tipler, MODES, THINKING, bridge
    styles.css            # tasarım sistemi
    markdown.tsx
```

## Özellikler (koru)
Persona, mod, karşılaştır (diff), hızlı model, düşünme seviyesi, bellek, güven skoru, dondur, görsel köprüsü, SSE stop, sağlayıcı CRUD, Ctrl+K.

## Dokunulmaz
1. Anahtarlar sadece `api.txt` (sohbetler.json / localStorage yok)
2. Disk köprüsü: `/api/ustura/store` + `/api/ustura/providers`
3. UI metinleri Türkçe
4. Thinking fallback (desteklemezse parametresiz tekrar)
5. `npm run build` yeşil

## Tasarım dili
- Amber = insan/eylem · Teal = makine/muhakeme
- Yüzey farkı > sert border
- Font: Space Grotesk + IBM Plex Sans/Mono

## UI dosyaları
Görsel değişiklik: öncelik `styles.css` + hafif JSX sınıf/yerleşim. Mantık/store/API’ye dokunma.
