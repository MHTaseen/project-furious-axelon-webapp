@echo off
title Axelon dev server
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed, or this window was opened before it was installed.
  echo Install the LTS version from https://nodejs.org, restart the computer, then run this file again.
  echo.
  pause
  exit /b
)
if not exist node_modules\.bin\vite.cmd (
  echo Installing packages, please wait...
  call npm install
)
echo Starting the website... keep this window open.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:5173"
call npm run dev
echo.
echo The server stopped. Read any error above, then press a key to close.
pause
