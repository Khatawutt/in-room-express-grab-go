@echo off
title MANA KDS - Update and Restart Printer Bridge
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-kds-printers.ps1"
pause
