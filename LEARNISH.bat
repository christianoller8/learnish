@echo off
setlocal
title LEARNISH
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [LEARNISH] No encuentro Node.js en este PC.
  echo   Instala Node.js 24 LTS desde https://nodejs.org y vuelve a abrir este archivo.
  echo.
  pause
  exit /b 1
)
node --disable-warning=ExperimentalWarning scripts\launch.mjs %*
if errorlevel 1 (
  echo.
  echo   [LEARNISH] Algo ha fallado. Lee el mensaje de arriba.
  pause
)
endlocal
