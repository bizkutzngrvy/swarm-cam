@echo off
rem Double click to start Swarm Cam on Windows.
setlocal
title Swarm Cam
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles%\nodejs"
where node >nul 2>nul
if errorlevel 1 (
  echo Swarm Cam needs Node.js, a free program that is not on this computer yet.
  echo Get it at https://nodejs.org, install it, then double click Start Swarm Cam again.
  echo.
  pause
  exit /b 1
)

node "bin\swarm-cam.mjs" %*
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
