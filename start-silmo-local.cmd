@echo off
setlocal
cd /d "%~dp0"
title SILMO - Lokaler Start
echo.
echo SILMO - Bambu Studio lokal starten
echo ==================================
set "PYTHON="
if exist "%LOCALAPPDATA%\Python\bin\python.exe" set "PYTHON=%LOCALAPPDATA%\Python\bin\python.exe"
if not defined PYTHON (
  where py.exe >nul 2>nul
  if not errorlevel 1 set "PYTHON=py -3"
)
if not defined PYTHON (
  where python.exe >nul 2>nul
  if not errorlevel 1 set "PYTHON=python"
)
if not defined PYTHON (
  echo FEHLER: Keine verwendbare Python-Installation gefunden.
  pause
  exit /b 1
)
if not exist "scripts\silmo-local.py" (
  echo FEHLER: scripts\silmo-local.py fehlt. Bitte aktuellen Entwicklungsbranch laden.
  pause
  exit /b 1
)
echo Verwende Python: %PYTHON%
echo.
%PYTHON% "scripts\silmo-local.py"
echo.
echo SILMO wurde beendet.
pause
