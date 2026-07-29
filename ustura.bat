@echo off
setlocal
cd /d "%~dp0"
title USTURA

if not exist api.txt (
  >api.txt echo {"version":1,"providers":[]}
)

REM Sohbetler tek dosyada, "sohbet gecmisi" klasorunde tutulur.
if not exist "sohbet gecmisi" mkdir "sohbet gecmisi"
if not exist node_modules (
  echo [ustura] bagimliliklar kuruluyor...
  call npm install --no-audit --no-fund
  if errorlevel 1 ( echo [ustura] npm install basarisiz. & pause & exit /b 1 )
)

REM Yerel sunucuyu ayri ve kucultulmus bir pencerede baslat.
start "ustura-server" /min cmd /c "npx vite --host 127.0.0.1 --port 5173 --strictPort"

echo [ustura] sunucu bekleniyor...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ok=$false; 1..30 | ForEach-Object { try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5173' -TimeoutSec 1; if($r.StatusCode -eq 200){$ok=$true; break} } catch {}; Start-Sleep -Milliseconds 400 }; if(-not $ok){exit 1}"
if errorlevel 1 (
  echo [ustura] sunucu 12 saniye icinde acilmadi.
  pause
  exit /b 1
)

set "URL=http://127.0.0.1:5173"
set "PROFILE=%LocalAppData%\USTURA\browser-profile"

REM Normal tarayici profilini kullanma; ayri uygulama penceresi ac.
set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"

if not defined BROWSER (
  echo [ustura] Edge veya Chrome bulunamadi.
  pause
  exit /b 1
)

echo [ustura] ayri uygulama penceresi acildi.
echo [ustura] sohbetler: sohbet gecmisi\sohbetler.json
echo [ustura] API anahtarlari: api.txt
echo          Pencereyi X ile kapatinca sunucu da otomatik kapanir.

REM Tarayiciyi bekleyerek calistir: pencere kapaninca buradan devam eder.
"%BROWSER%" --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --app="%URL%"

REM Pencere kapandi: sunucuyu ve kalan surecleri temizle.
echo [ustura] pencere kapandi, sunucu durduruluyor...
taskkill /fi "WINDOWTITLE eq ustura-server*" /t /f >nul 2>nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
exit /b 0
