@echo off
rem Launcher: bypasses the PowerShell execution policy and forwards all arguments to start.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
if "%~1"=="" pause
