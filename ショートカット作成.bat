@echo off
rem Create desktop / start menu shortcuts with the app icon.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\create-shortcut.ps1"
pause
