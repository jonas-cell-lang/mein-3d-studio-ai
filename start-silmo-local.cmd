@echo off
setlocal
cd /d "%~dp0"
title SILMO - Lokaler CAD-Start
echo.
echo SILMO - lokalen CAD-Arbeitsplatz starten
echo =========================================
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
  echo FEHLER: Python wurde nicht gefunden.
  echo SILMO benoetigt nur die Python-Standardbibliothek.
  pause
  exit /b 1
)
echo Starte SILMO mit %PYTHON%
%PYTHON% scripts\silmo-local.py
if errorlevel 1 (
  echo.
  echo SILMO konnte nicht gestartet werden.
  pause
)
endlocal
