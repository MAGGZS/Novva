@echo off
setlocal
cd /d "%~dp0"

set "PM=npm"
where pnpm >nul 2>&1
if not errorlevel 1 set "PM=pnpm"

if not exist "node_modules\electron\dist\electron.exe" (
  echo Instalando dependencias do Novva...
  call %PM% install
  if errorlevel 1 (
    echo.
    echo Falha ao instalar dependencias. Verifique se Node.js esta instalado.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Gerando build do Novva...
  call %PM% run build
  if errorlevel 1 (
    echo.
    echo Falha ao gerar o build.
    pause
    exit /b 1
  )
)

start "" "node_modules\electron\dist\electron.exe" .
exit /b 0
