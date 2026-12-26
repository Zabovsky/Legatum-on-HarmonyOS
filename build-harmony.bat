@echo off
rem Legatum: сборка версии для HarmonyOS и установка на планшет (WASM -> офлайн dist -> rawfile -> HAP -> hdc install -> запуск).
rem Вся логика в tools\harmonyos\build-hap.mjs; ключ /no-install — только собрать, без установки и запуска.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Legatum — сборка для HarmonyOS

set "ARGS="
if /i "%~1"=="/no-install" set "ARGS=--no-install"

where node >nul 2>nul
if errorlevel 1 (
  echo [Legatum] Не найден Node.js. Установите Node.js с https://nodejs.org и запустите батник ещё раз.
  pause
  exit /b 1
)
if not exist "tools\harmonyos\build-hap.mjs" (
  echo [Legatum] Это не репозиторий Legatum: нет tools\harmonyos\build-hap.mjs. Запускайте батник из корня репозитория.
  pause
  exit /b 1
)

node tools\harmonyos\build-hap.mjs %ARGS%
set "result=%errorlevel%"
if not "%result%"=="0" echo. & echo [Legatum] Сборка не закончена. Причина — выше.
pause
exit /b %result%
