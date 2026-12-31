@echo off
title Radio
if not exist "%~dp0app\node.exe" goto fora
echo.
echo   Radio
echo.
echo   S'esta preparant... / Preparando... / Getting ready...
"%~dp0app\node.exe" "%~dp0app\motor\engega.mjs" instala
if errorlevel 1 pause
exit /b
:fora
echo.
echo   CA  Primer extreu tot el .zip (boto dret, Extreu-ho tot) i obre Radio.cmd de la carpeta nova.
echo   ES  Primero extrae todo el .zip (boton derecho, Extraer todo) y abre Radio.cmd de la carpeta nueva.
echo   EN  Extract the whole .zip first (right click, Extract All) and open Radio.cmd in the new folder.
echo.
pause
