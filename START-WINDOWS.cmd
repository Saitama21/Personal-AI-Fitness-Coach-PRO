@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or higher is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)
set PORT=3000
set OPENAI_API_KEY=
echo FORMA AI 2.0: http://localhost:3000
echo Keep this window open while testing. Ctrl+C stops the local server.
node server.js
if errorlevel 1 pause
