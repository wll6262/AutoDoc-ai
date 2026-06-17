@echo off
setlocal enabledelayedexpansion
title AutoDoc AI Launcher
color 0A

echo ===================================================
echo       AutoDoc AI - One-Click Startup
echo ===================================================
echo.

:: Switch to script directory
cd /d "%~dp0"

:: ---------------------------------------------------
:: 1. Auto-detect free ports
:: ---------------------------------------------------
echo [INFO] Detecting available ports...

set FRONTEND_PORT=8000
:check_frontend
netstat -ano | findstr ":%FRONTEND_PORT%" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
    set /a FRONTEND_PORT+=1
    goto check_frontend
)

set BACKEND_PORT=8001
:check_backend
if %BACKEND_PORT%==%FRONTEND_PORT% set /a BACKEND_PORT+=1
netstat -ano | findstr ":%BACKEND_PORT%" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
    set /a BACKEND_PORT+=1
    goto check_backend
)

echo  - Frontend Port: %FRONTEND_PORT%
echo  - Backend Port:  %BACKEND_PORT%
echo.

:: ---------------------------------------------------
:: 2. Locate Python executable
:: ---------------------------------------------------
echo [INFO] Locating Python...

set PYTHON_EXE=

:: 1. Check known installation paths first (skip WindowsApps stub)
if exist "C:\Users\sxl\AppData\Local\Programs\Python\Python312\python.exe" set PYTHON_EXE=C:\Users\sxl\AppData\Local\Programs\Python\Python312\python.exe
if exist "C:\Program Files\Python312\python.exe" set PYTHON_EXE=C:\Program Files\Python312\python.exe

:: 2. Fallback: search PATH but skip WindowsApps stub
if not defined PYTHON_EXE (
    for %%p in (python.exe python3.exe python312.exe) do (
        for /f "delims=" %%a in ('where %%p 2^>nul') do (
            echo %%a | findstr /i /v "WindowsApps" >nul && (
                set PYTHON_EXE=%%a
                goto :found_python
            )
        )
    )
)
:found_python
if not defined PYTHON_EXE (
    echo [ERROR] Python not found. Please install Python 3.12.
    pause
    exit /b 1
)
echo  - Python: %PYTHON_EXE%

:: Convert to short path (8.3) to avoid spaces and quote nesting issues
for %%i in ("%PYTHON_EXE%") do set PYTHON_SHORT=%%~si
echo  - Short path: %PYTHON_SHORT%

:: ---------------------------------------------------
:: 3. Start Backend Service
:: ---------------------------------------------------
echo [1/2] Starting Backend Service...
echo.

:: Check for virtual environment
if exist "backend\venv\Scripts\activate.bat" (
    echo  - Found venv, activating...
    start "AutoDoc Backend (Port %BACKEND_PORT%)" cmd /k "call backend\venv\Scripts\activate && cd backend && %PYTHON_SHORT% -m uvicorn app.main:app --reload --host 127.0.0.1 --port %BACKEND_PORT%"
) else (
    echo  - Using system Python...
    start "AutoDoc Backend (Port %BACKEND_PORT%)" cmd /k "cd backend && %PYTHON_SHORT% -m uvicorn app.main:app --reload --host 127.0.0.1 --port %BACKEND_PORT%"
)

:: ---------------------------------------------------
:: 4. Start Frontend Service
:: ---------------------------------------------------
echo [2/2] Starting Frontend Service...
echo.

set "ENV_VARS=set VITE_DEV_PORT=%FRONTEND_PORT%&& set VITE_API_PORT=%BACKEND_PORT%&&"

if not exist "frontend\node_modules" (
    echo  - Node modules missing. Installing dependencies...
    start "AutoDoc Frontend (Port %FRONTEND_PORT%)" cmd /k "cd frontend && %ENV_VARS% npm install && npm run dev"
) else (
    start "AutoDoc Frontend (Port %FRONTEND_PORT%)" cmd /k "cd frontend && %ENV_VARS% npm run dev"
)

:: ---------------------------------------------------
:: 5. Wait for backend to be ready
:: ---------------------------------------------------
echo.
echo [INFO] Waiting for backend to be ready...
set WAIT_COUNT=0
:wait_backend
set /a WAIT_COUNT+=1
if %WAIT_COUNT% gtr 30 (
    echo [WARN] Backend did not respond within 30 seconds. Continuing...
    goto :skip_wait
)
>nul 2>&1 curl.exe -s http://127.0.0.1:%BACKEND_PORT%/docs
if errorlevel 1 (
    >nul ping -n 2 127.0.0.1
    goto wait_backend
)
:skip_wait

:: ---------------------------------------------------
:: 6. Launch Browser
:: ---------------------------------------------------
echo [INFO] Opening browser...
start http://127.0.0.1:%FRONTEND_PORT%

echo.
echo ===================================================
echo  System Started Successfully!
echo.
echo  - Frontend: http://127.0.0.1:%FRONTEND_PORT%
echo  - Backend:  http://127.0.0.1:%BACKEND_PORT%/docs
echo.
echo  Press any key to close this launcher (Services will keep running).
echo ===================================================
pause
