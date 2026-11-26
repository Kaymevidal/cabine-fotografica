@echo off
chcp 65001 >nul
title Natal no Jazz - Totem
cd /d "%~dp0"

if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install
)

echo.
echo Subindo o servidor do Natal no Jazz...
start "servidor-natal" /min cmd /c "node server.js"

timeout /t 4 /nobreak >nul

echo Abrindo o totem em tela cheia...
start chrome --kiosk --disable-session-crashed-bubble --disable-infobars "http://localhost:3000/totem/"

echo.
echo Totem no ar. Para encerrar, feche esta janela e a janela do servidor.
echo Sair do modo tela cheia: Alt+F4.
pause
