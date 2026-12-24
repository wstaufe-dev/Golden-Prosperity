@echo off
rem Golden Prosperity: adds the Excel tool buttons (macros, Tools tab, Sim Results tab)
rem to math\GoldenProsperity.xlsx and saves it as math\GoldenProsperity.xlsm. Safe to run again
rem later: it then refreshes the macros in GoldenProsperity.xlsm.
title Golden Prosperity - Install Excel Tools
cd /d "%~dp0"
echo.
echo  This adds the Excel tool buttons to the math workbook.
echo  Save your work and CLOSE EXCEL before continuing.
echo.
pause
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\excel\install-excel-tools.ps1"
echo.
pause
