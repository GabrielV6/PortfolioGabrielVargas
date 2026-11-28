@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Abriendo el editor del portfolio en tu navegador...
echo (No cierres esta ventana mientras lo usas)
python editor\editor.py
if errorlevel 1 (
  echo.
  echo ERROR: no se pudo iniciar. Comprueba que Python esta instalado: https://www.python.org/downloads/
  pause
)
