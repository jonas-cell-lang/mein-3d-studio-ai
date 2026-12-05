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
if not exist "node_modules\three" (
  echo FEHLER: Projektabhaengigkeiten fehlen noch.
  echo Es wird nichts automatisch heruntergeladen.
  echo Bitte zuerst die bereits eingerichtete Projektumgebung pruefen.
  pause
  exit /b 1
)
npm run start:local
echo.
echo SILMO wurde beendet.
pause
