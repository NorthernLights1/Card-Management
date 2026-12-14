@echo off
rem Double-click this file. Runs the backup script next to it (execution policy bypass applies to this run only).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0pre-upgrade-backup.ps1"
