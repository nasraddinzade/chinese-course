@echo off
rem Course launcher: builds the UI, starts the server on 127.0.0.1:5185, opens the browser.
rem If the server is already running, just opens the course. Closing this window stops the server.
chcp 65001 >nul
cd /d "%~dp0.."
title Chinese course (127.0.0.1:5185)

curl -s -m 2 -o nul http://127.0.0.1:5185/api/settings
if %errorlevel%==0 (
  start "" http://127.0.0.1:5185/
  exit /b 0
)

if not exist node_modules (
  echo Installing dependencies...
  call npm install || goto :fail
)
call npm run build || goto :fail
node engine/server.mjs --open
if errorlevel 1 goto :fail
exit /b 0

:fail
echo.
echo The course failed to start. See the messages above.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0failed.ps1"
pause
exit /b 1
