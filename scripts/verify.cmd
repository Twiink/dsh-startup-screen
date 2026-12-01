@echo off
rem Build and run smoke and TOTP checks in ..\package\test. All must pass.
rem Usage: scripts\verify.cmd
setlocal
set "PKG=%~dp0..\package"
where npm >nul 2>nul
if errorlevel 1 (
  echo [X] npm not found in PATH. Install Node.js 20+ first.
  pause
  exit /b 1
)

if not exist "%PKG%\test" (
  echo [X] test directory not found: %PKG%\test
  pause
  exit /b 1
)

pushd "%PKG%"
call npm test
set "FAILED=%errorlevel%"
popd

echo.
if not "%FAILED%"=="0" (
  echo [X] SOME SUITES FAILED - do not ship
  pause
  exit /b 1
)
echo [OK] all checks passed
pause
