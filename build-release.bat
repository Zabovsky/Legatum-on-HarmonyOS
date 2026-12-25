@echo off
rem Legatum: сборка портативного релиза для Windows (release\windows\Legatum) на чистом ПК после git clone.
rem Батник сам ставит недостающее, что ставится тихо: wasm-pack и wasm-target через cargo, Git через winget
rem (в tools\release\windows\build.mjs). Повторный запуск пересобирает с нуля. Лог: release\windows\build.log
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Legatum — сборка релиза для Windows

where node >nul 2>nul
if errorlevel 1 (
  echo [Legatum] Не найден Node.js. Пробую установить через winget...
  where winget >nul 2>nul
  if errorlevel 1 (
    echo [Legatum] winget не найден. Установите Node.js 22 или новее с https://nodejs.org ^(файл .msi^),
    echo откройте новое окно командной строки и запустите build-release.bat ещё раз.
    pause
    exit /b 1
  )
  winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
  echo.
  echo [Legatum] Node.js установлен. PATH обновляется только в новом окне: закройте это окно,
  echo откройте новое и запустите build-release.bat ещё раз.
  pause
  exit /b 0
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
