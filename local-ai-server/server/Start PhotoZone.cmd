@echo off
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\Ollama;%PATH%"
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
 echo Install Node.js LTS 22 or newer, then reopen this file.
 echo https://nodejs.org/en/download
 start "" "https://nodejs.org/en/download"
 pause
 exit /b 1
)
node.exe gateway.cjs
if errorlevel 1 pause
