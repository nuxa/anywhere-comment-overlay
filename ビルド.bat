@echo off
rem Build the Windows installer (dist\AnywhereCommentOverlay-Setup-<version>.exe).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Please install the LTS version from https://nodejs.org/
  pause
  exit /b 1
)
echo Installing dependencies...
call npm.cmd install
if errorlevel 1 goto :fail
copy /y package.json "node_modules\.pkg-installed.json" >nul
echo Running tests...
call npm.cmd test
if errorlevel 1 goto :fail
echo Building installer...
call npm.cmd run dist
if errorlevel 1 goto :fail
echo.
echo Done. The installer is in the dist folder.
start "" "%~dp0dist"
pause
exit /b 0
:fail
echo Build failed.
pause
exit /b 1
