@echo off
cd /d "%~dp0"
echo =========================================
echo  AutoDoc AI - 一键打包生产版本
echo =========================================
echo.

:: ========================================
:: Step 0: 清理开发环境数据
:: ========================================
echo [0/4] 清理开发环境数据...

:: 删除根目录的开发/测试文件
if exist "sql_app.db" del /q "sql_app.db"
if exist "sql_app.db-journal" del /q "sql_app.db-journal"
if exist "task_id.json" del /q "task_id.json"
if exist "openapi_check.json" del /q "openapi_check.json"
if exist "walkthrough.md.resolved" del /q "walkthrough.md.resolved"

:: 删除旧的安装包
if exist "AI_WorkStation_Setup_v*.exe" del /q "AI_WorkStation_Setup_v*.exe"

:: 清理 uploads 目录（用户上传的测试文件）
if exist "uploads" (
    echo   - 清理 uploads 目录...
    rmdir /s /q "uploads"
    mkdir "uploads"
)

:: 清理 outputs 目录（生成的测试文件）
if exist "outputs" (
    echo   - 清理 outputs 目录...
    rmdir /s /q "outputs"
    mkdir "outputs"
)

:: 清理 backend 目录中的开发数据
cd backend
if exist "sql_app.db" del /q "sql_app.db"
if exist "sql_app.db-journal" del /q "sql_app.db-journal"
if exist "autodoc.db" del /q "autodoc.db"
if exist "autodoc.db-journal" del /q "autodoc.db-journal"
if exist ".env" del /q ".env"
if exist "build" rmdir /s /q "build"
if exist "dist" rmdir /s /q "dist"
if exist "__pycache__" rmdir /s /q "__pycache__"
cd ..

echo   完成!
echo.

:: ========================================
:: Step 1: 构建前端
:: ========================================
echo [1/4] 构建前端...
cd frontend
call npm install
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] 前端构建失败!
    pause
    exit /b %errorlevel%
)
cd ..
echo   完成!
echo.

:: ========================================
:: Step 2: 激活虚拟环境并安装依赖
:: ========================================
echo [2/4] 准备 Python 环境...
cd backend

set "ACTIVATE_SCRIPT="
if exist "venv\Scripts\activate.bat" set "ACTIVATE_SCRIPT=venv\Scripts\activate.bat"
if exist "..\.venv\Scripts\activate.bat" set "ACTIVATE_SCRIPT=..\.venv\Scripts\activate.bat"
if exist "..\..\.venv\Scripts\activate.bat" set "ACTIVATE_SCRIPT=..\..\.venv\Scripts\activate.bat"

if defined ACTIVATE_SCRIPT (
    echo   激活虚拟环境: %ACTIVATE_SCRIPT%
    call "%ACTIVATE_SCRIPT%"
) else (
    echo   [警告] 未找到虚拟环境! 使用系统 Python.
)

pip install pyinstaller -q
if %errorlevel% neq 0 (
    echo [ERROR] 安装 PyInstaller 失败!
    pause
    exit /b %errorlevel%
)

pip install -r requirements.txt -q
if %errorlevel% neq 0 (
    echo [ERROR] 安装依赖失败!
    pause
    exit /b %errorlevel%
)
echo   完成!
echo.

:: ========================================
:: Step 3: PyInstaller 打包
:: ========================================
echo [3/4] PyInstaller 打包中 (这可能需要几分钟)...
if exist "build" rmdir /s /q "build"
if exist "dist" rmdir /s /q "dist"
pyinstaller autodoc.spec --clean --noconfirm --workpath build --distpath dist

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] PyInstaller 打包失败!
    pause
    exit /b %errorlevel%
)
cd ..
echo   完成!
echo.

:: ========================================
:: Step 4: Inno Setup 创建安装程序
:: ========================================
echo [4/4] 创建安装程序...

set "ISCC_PATH="

:: 查找 Inno Setup 编译器
if exist "C:\Users\sxl\AppData\Local\Programs\Inno Setup 6\ISCC.exe" set "ISCC_PATH=C:\Users\sxl\AppData\Local\Programs\Inno Setup 6\ISCC.exe"
if defined ISCC_PATH goto Found

if exist "D:\Program Files (x86)\Inno Setup 6\ISCC.exe" set "ISCC_PATH=D:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if defined ISCC_PATH goto Found

if exist "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" set "ISCC_PATH=C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if defined ISCC_PATH goto Found

if exist "C:\Program Files\Inno Setup 6\ISCC.exe" set "ISCC_PATH=C:\Program Files\Inno Setup 6\ISCC.exe"
if defined ISCC_PATH goto Found

if exist "D:\Program Files\Inno Setup 6\ISCC.exe" set "ISCC_PATH=D:\Program Files\Inno Setup 6\ISCC.exe"
if defined ISCC_PATH goto Found

where ISCC.exe >nul 2>nul
if %errorlevel% equ 0 set "ISCC_PATH=ISCC.exe"
if defined ISCC_PATH goto Found

echo.
echo [ERROR] 未找到 Inno Setup 编译器 (ISCC.exe)!
echo 请确保已安装 Inno Setup 6。
echo.
echo EXE 文件已生成: backend\dist\AutoDocAI\AutoDocAI.exe
echo 但无法创建安装程序。
pause
exit /b 1

:Found
echo   使用 Inno Setup: %ISCC_PATH%
"%ISCC_PATH%" setup.iss
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] 创建安装程序失败!
    pause
    exit /b %errorlevel%
)

echo.
echo =========================================
echo  打包完成! 
echo =========================================
echo.
echo  安装程序: AI_WorkStation_Setup_v1.0.exe
echo  可执行文件: backend\dist\AutoDocAI\AutoDocAI.exe
echo.
echo =========================================
pause
