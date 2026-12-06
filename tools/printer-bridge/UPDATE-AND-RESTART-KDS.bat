@echo off
title MANA KDS - Update & Restart Printer Bridge
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-kds-printers.ps1"
pause
