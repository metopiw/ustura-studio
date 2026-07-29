# CHANGELOG

## 2026-07-27 — ustura.exe launcher
- `ustura.exe` eklendi: yanında duran `ustura.bat`’ı çalıştırır (konsolsuz GUI)
- Marka ikon: `ustura.ico` (amber çizgi + teal nokta, koyu zemin)
- Kaynak: `tools/UsturaLauncher.cs`

## 2026-07-27 — UI premium v0.4.1 (bariz cilalar)
### Değişti
- Üst kontroller **hap (pill)** formu
- Mesaj balonu daha yuvarlak + gölgeli
- Diff kartları 20px radius, üst gradient şerit
- Composer “yüzen” 22px band, daha büyük gönder
- Sidebar daha koyu, soft satırlar
- Cache-Control meta + profil cache temizliği

## 2026-07-27 — UI premium v0.4
### Eklendi / değişti
- Tasarım sistemi yenilendi (`src/styles.css`): daha sakin koyu tema, mat amber, teal makine vurgu
- Kenarlıklar azaltıldı; kartlar yüzey farkı + hafif inset gölge
- Composer odak noktası (daha yumuşak band, focus halkası)
- AI mesajları kutulu değil (açık akış); kullanıcı balonu soft yüzey
- Sol sohbet satırlarına ikon; marka alt yazı güncellendi
- Üst bar chip’leri sade (persona/mod ikon + ad); bellek yalnızca sol alt + drawer
- Gönder butonu ok simgesi; AI avatarı sağlayıcı baş harfi
- `AGENTS.md`, `PROJE_DURUMU.md`, `CHANGELOG.md` eklendi

### Dokunulmadı
- store / providers / API / bat davranışı
- Özellik seti (diff, thinking, vision, bellek…)

### Build
- `npm run build` geçti
