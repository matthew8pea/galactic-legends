@echo off
rem Double-click to build GalacticLegends.zip for itch.io, in your Downloads
rem folder. The work is in
rem make-zip.ps1; this file only exists so a double-click runs it (a .ps1 opens
rem in Notepad when double-clicked) without changing the execution policy.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0make-zip.ps1"
echo.
pause
