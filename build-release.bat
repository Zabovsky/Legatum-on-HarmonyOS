@echo off
rem Legatum: сборка портативного релиза для Windows (release\windows\Legatum) на чистом ПК после git clone.
rem Сам делает немного: говорит по-русски, чего не хватает (git, Node.js), остальное делает
rem tools\release\windows\build.mjs. Повторный запуск пересобирает с нуля. Лог: release\windows\build.log
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Legatum — сборка релиза для Windows

where git >nul 2>nul
if errorlevel 1 (
  echo [Legatum] Не найден git. Установите Git с https://git-scm.com/download/win, откройте новое окно командной строки и запустите ещё раз.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo [Legatum] Не найден Node.js. Установите Node.js 22 или новее с https://nodejs.org ^(файл .msi^), откройте новое окно командной строки и запустите ещё раз.
  pause
  exit /b 1
)
if not exist "tools\release\windows\build.mjs" (
  echo [Legatum] Это не репозиторий Legatum: нет tools\release\windows\build.mjs. Запускайте батник из корня репозитория.
  pause
  exit /b 1
)

node tools\release\windows\build.mjs
set "result=%errorlevel%"
if not "%result%"=="0" echo. & echo [Legatum] Сборка не закончена. Причина — выше и в release\windows\build.log
pause
exit /b %result%
