@echo off
rem Legatum: the same start as Legatum.vbs, in a console window. Use it when nothing opens: the reason is printed here.
cd /d "%~dp0"
if not exist "%~dp0runtime\node.exe" (
  echo [Legatum] runtime\node.exe is missing: the release folder is not whole. Copy all of it.
  pause
  exit /b 1
)
if not exist "%~dp0web\index.html" (
  echo [Legatum] web\index.html is missing: the release folder is not whole. Copy all of it.
  pause
  exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0server\server.cjs" --root "%~dp0web" %*
if errorlevel 1 pause
