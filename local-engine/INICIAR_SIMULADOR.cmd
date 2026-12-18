@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Instala Node.js desde https://nodejs.org/ antes de iniciar.
  pause
  exit /b 1
)
echo Abre http://127.0.0.1:8765/ en Chrome o Edge.
node server.mjs
pause
