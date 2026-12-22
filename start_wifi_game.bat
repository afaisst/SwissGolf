@echo off
rem Double-click to host a SwissGolf game for the other computers on the same Wi-Fi (Windows).
rem It runs multiplayer\host.cs with the PowerShell that comes with Windows; nothing is installed.
title SwissGolf Wi-Fi game
cd /d "%~dp0"
if not exist "multiplayer\host.cs" (
  echo.
  echo   The game files are missing. Unpack the whole ZIP file first ^(right-click, "Extract All"^),
  echo   then double-click start_wifi_game.bat in the unpacked folder.
  echo.
  pause
  exit /b 1
)
set "SWISSGOLF_ARGS=%*"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "$ErrorActionPreference = 'Stop'; Add-Type -Path 'multiplayer\host.cs' -ReferencedAssemblies 'System.Core' -IgnoreWarnings; exit [SwissGolfHost]::Run($env:SWISSGOLF_ARGS)"
if errorlevel 1 pause
