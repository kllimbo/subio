@echo off
setlocal
cd /d "%~dp0"
call npm.cmd run release:check
set "result=%errorlevel%"
if exist "reports\latest.html" start "" "reports\latest.html"
if not "%result%"=="0" pause
exit /b %result%
