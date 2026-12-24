@echo off
rem Golden Prosperity: loads simulation results into the workbook's "Sim Results" tab.
rem Uses reports\sim-latest.txt, or drag an older report from reports\ onto this file.
title Golden Prosperity - Import Sim Results
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\excel\import-sim-results.ps1" %*
echo.
pause
