@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   Publicar portfolio en GitHub
echo ==============================================
echo.
git pull --rebase --autostash
echo.
echo Archivos modificados:
git status --short
echo.
set "MSG="
set /p MSG=Describe el cambio y pulsa Enter (o solo Enter): 
if "%MSG%"=="" set "MSG=Actualizacion del portfolio"
git add -A
git commit -m "%MSG%"
git push
if errorlevel 1 (
  echo.
  echo ERROR: no se pudo publicar. Revisa el mensaje de arriba.
) else (
  echo.
  echo LISTO. La web se actualiza en 1-2 minutos:
  echo https://gabrielv6.github.io/PortfolioGabrielVargas/
)
echo.
pause
