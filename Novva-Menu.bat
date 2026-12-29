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

if "%OP%"=="1" (
  call "%~dp0Iniciar-Novva.bat"
  exit /b 0
)
if "%OP%"=="2" (
  call pnpm electron:dev
  pause
  exit /b 0
)
if "%OP%"=="3" (
  call pnpm dev
  pause
  exit /b 0
)
if "%OP%"=="4" (
  call pnpm run build
  pause
  exit /b 0
)
if "%OP%"=="5" (
  call pnpm dist:win
  pause
  exit /b 0
)
exit /b 0
