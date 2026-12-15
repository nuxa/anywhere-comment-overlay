@echo off
rem Run all tests.
cd /d "%~dp0"
call npm.cmd test
pause
