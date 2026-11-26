@echo off
chcp 65001 >nul
title Natal no Jess Burger - Totem (Docker)
cd /d "%~dp0"

set "ENDERECO=http://localhost:3000/totem/"

docker version >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Docker nao esta rodando nesta maquina.
  echo Abra o Docker Desktop, espere ficar verde e rode este arquivo de novo.
  echo.
  pause
  exit /b 1
)

echo Subindo o sistema no Docker. Na primeira vez ele baixa a imagem
echo do Node e instala o npm dentro do container. Pode demorar.
echo.
docker compose up -d --build
if errorlevel 1 (
  echo.
  echo O build falhou. Veja a mensagem acima.
  pause
  exit /b 1
)

timeout /t 6 /nobreak >nul

set "NAV="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "NAV=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined NAV if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "NAV=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if defined NAV (
  start "" "%NAV%" --kiosk --disable-infobars --noerrdialogs "%ENDERECO%"
  goto :pronto
)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "NAV=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined NAV if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "NAV=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if defined NAV (
  start "" "%NAV%" --kiosk "%ENDERECO%" --edge-kiosk-type=fullscreen --no-first-run --noerrdialogs
  goto :pronto
)
start "" "%ENDERECO%"

:pronto
echo.
echo ===============================================
echo   Totem:  %ENDERECO%
echo   Painel: http://localhost:3000/painel/
echo.
echo   Ver o log:     docker compose logs -f
echo   Parar tudo:    docker compose down
echo ===============================================
echo.
pause
