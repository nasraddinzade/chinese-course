@echo off
rem Course launcher. All the logic is in launch.mjs: a second click waits for the first one instead of failing.
rem Closing this window stops the server.
chcp 65001 >nul
cd /d "%~dp0.."
title Chinese course (127.0.0.1:5185)

where node >nul 2>nul || (echo Node.js is not installed: https://nodejs.org & goto :fail)
node scripts\launch.mjs
if errorlevel 1 goto :fail
exit /b 0

:fail
echo.
echo The course failed to start. See the messages above.
if not defined COURSE_NO_OPEN powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0failed.ps1"
if not defined COURSE_NO_OPEN pause
exit /b 1
