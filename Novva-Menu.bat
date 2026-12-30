@echo off
setlocal
cd /d "%~dp0"
title Novva - Menu

echo.
echo   NOVVA
echo   ------------------------------------
echo   1. Abrir Novva no topo do Windows
echo   2. Modo desenvolvimento (hot reload)
echo   3. Preview no navegador (Vite)
echo   4. Atualizar build de producao
echo   5. Gerar instalador .exe (release\)
echo   0. Sair
echo.
set /p OP="Escolha uma opcao [1-5]: "

set "PM=npm"
where pnpm >nul 2>&1
if not errorlevel 1 set "PM=pnpm"

if "%OP%"=="1" (
  call "%~dp0Iniciar-Novva.bat"
  exit /b 0
)
if "%OP%"=="2" (
  call %PM% run electron:dev
  pause
  exit /b 0
)
if "%OP%"=="3" (
  call %PM% run dev
  pause
  exit /b 0
)
if "%OP%"=="4" (
  call %PM% run build
  pause
  exit /b 0
)
if "%OP%"=="5" (
  call %PM% run dist:win
  pause
  exit /b 0
)
exit /b 0
