@echo off
setlocal
cd /d "%~dp0"
title Elohim Blog Studio
if /I "%~1"=="--check" goto check
node server.js --open
if errorlevel 1 pause
goto done
:check
node server.js --check
exit /b %errorlevel%
:done
endlocal

