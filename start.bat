@echo off
cd /d "%~dp0"

echo.
echo   时光流 Time Flow — starting...
echo.

if not exist "node_modules" (
    echo [1/2] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo Failed to install dependencies.
        pause
        exit /b 1
    )
)

echo [*] Starting dev server...
start "" http://localhost:5173
call npm run dev
pause
