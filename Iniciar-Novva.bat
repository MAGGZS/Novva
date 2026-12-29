@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules\electron\dist\electron.exe" (
  echo Instalando dependencias do Novva...
  call pnpm install
  if errorlevel 1 (
    echo.
    echo Falha ao instalar dependencias. Verifique se Node.js e pnpm estao instalados.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Gerando build do Novva...
  call pnpm run build
  if errorlevel 1 (
    echo.
    echo Falha ao gerar o build.
    pause
    exit /b 1
  )
)

start "" "node_modules\electron\dist\electron.exe" .
exit /b 0
