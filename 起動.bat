@echo off
rem Double-click to start Anywhere Comment Overlay.
rem Runs "npm install" automatically only when needed (first run / package.json changed).
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Please install the LTS version from https://nodejs.org/
  pause
  exit /b 1
)

set NEED_INSTALL=0
if not exist "node_modules\electron\install.js" set NEED_INSTALL=1
if not exist "node_modules\.pkg-installed.json" set NEED_INSTALL=1
if exist "node_modules\.pkg-installed.json" (
  fc /b package.json "node_modules\.pkg-installed.json" >nul 2>nul || set NEED_INSTALL=1
)

if "%NEED_INSTALL%"=="1" (
  echo Installing dependencies. This takes a minute only the first time...
  call npm.cmd install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
  copy /y package.json "node_modules\.pkg-installed.json" >nul
)

rem Recent Electron versions no longer download its binary during "npm install". Fetch it here if missing.
if not exist "node_modules\electron\dist\electron.exe" (
  echo Downloading Electron. This takes a minute only the first time...
  node "node_modules\electron\install.js"
  if errorlevel 1 (
    echo Electron download failed.
    pause
    exit /b 1
  )
)

start "" "node_modules\electron\dist\electron.exe" . %*
