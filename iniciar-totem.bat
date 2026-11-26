@echo off
chcp 65001 >nul
title Natal no Jess Burger - Totem
cd /d "%~dp0"

set "PORTA=3000"
set "ENDERECO=http://localhost:%PORTA%/totem/"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Node.js nao esta instalado nesta maquina.
  echo Baixe em https://nodejs.org ^(versao LTS^) e rode este arquivo de novo.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias pela primeira vez. Pode demorar alguns minutos...
  call npm install
)

echo.
echo Subindo o servidor na porta %PORTA%...
start "servidor-natal" /min cmd /c "node server.js"

timeout /t 5 /nobreak >nul

rem --- procura um navegador instalado, em ordem de preferencia ---
set "NAV="

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "NAV=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined NAV if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "NAV=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined NAV if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "NAV=%LocalAppData%\Google\Chrome\Application\chrome.exe"

if defined NAV (
  echo Abrindo o totem no Chrome, em tela cheia...
  start "" "%NAV%" --kiosk --disable-infobars --disable-session-crashed-bubble --noerrdialogs "%ENDERECO%"
  goto :pronto
)

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "NAV=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined NAV if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "NAV=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if defined NAV (
  echo Abrindo o totem no Edge, em tela cheia...
  start "" "%NAV%" --kiosk "%ENDERECO%" --edge-kiosk-type=fullscreen --no-first-run --disable-infobars --noerrdialogs
  goto :pronto
)

echo Nao achei Chrome nem Edge. Abrindo no navegador padrao do Windows.
echo Aperte F11 para deixar em tela cheia.
start "" "%ENDERECO%"

:pronto
echo.
echo ===============================================
echo   Totem no ar em %ENDERECO%
echo   Painel: http://localhost:%PORTA%/painel/
echo ===============================================
echo.
echo Para encerrar: feche esta janela e a janela "servidor-natal".
echo Sair da tela cheia: Alt+F4.
echo.
pause
