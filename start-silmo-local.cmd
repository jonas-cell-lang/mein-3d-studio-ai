@echo off
setlocal
cd /d "%~dp0"
echo.
echo SILMO - Bambu Studio lokal starten
echo ================================
where node.exe >nul 2>nul
if errorlevel 1 (
  echo FEHLER: Node.js wurde nicht gefunden.
  echo Bitte pruefe die vorhandene Node.js-Installation.
  pause
  exit /b 1
)
if not exist "scripts\start-silmo-local.mjs" (
  echo FEHLER: SILMO-Startdatei fehlt. Bitte Projektordner pruefen.
  pause
  exit /b 1
)
npm run start:local
echo.
echo SILMO wurde beendet.
pause
