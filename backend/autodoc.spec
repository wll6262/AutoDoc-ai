# -*- mode: python ; coding: utf-8 -*-
import sys
from PyInstaller.utils.hooks import copy_metadata, collect_data_files, collect_all

datas = []
binaries = []
hiddenimports = []

# Manually collect PIL to bypass metadata issues
import os
import PIL
pil_path = os.path.dirname(PIL.__file__)
datas += [(pil_path, 'PIL')]

# Try to find .libs (common in Pillow on Windows)
site_packages = os.path.dirname(pil_path)
for item in os.listdir(site_packages):
    if "Pillow.libs" in item:
        datas += [(os.path.join(site_packages, item), item)]

# Force hiddenimports
hiddenimports += ['PIL', 'PIL.Image', 'PIL.ImageDraw', 'PIL._tkinter_finder', 'pystray']

# Manually collect pystray (just in case)
try:
    import pystray
    pystray_path = os.path.dirname(pystray.__file__)
    datas += [(pystray_path, 'pystray')]
except Exception:
    pass

try:
    datas += copy_metadata('mammoth')
except Exception:
    pass

# Include sqladmin templates and statics
try:
    datas += collect_data_files('sqladmin')
except Exception:
    pass

# Include frontend build
datas += [('../frontend/dist', 'frontend/dist')]

# Include alembic migration scripts
datas += [('alembic', 'alembic')]
datas += [('alembic.ini', '.')]

block_cipher = None

a = Analysis(
    ['app/main_exe.py'],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=[
        'uvicorn.logging',
        'uvicorn.loops',
        'uvicorn.loops.auto',
        'uvicorn.protocols',
        'uvicorn.protocols.http',
        'uvicorn.protocols.http.auto',
        'uvicorn.protocols.websockets',
        'uvicorn.protocols.websockets.auto',
        'uvicorn.lifespan',
        'uvicorn.lifespan.on',
        'app.main',
        'engineio.async_drivers.asgi',
        'mammoth',
        'docx',
        'docx.document',
        'docx.parts.document',
        'asyncpg',
        'aiosqlite',
        'pystray',
        'PIL',
        'PIL.Image',
        'PIL.ImageDraw',
        'tkinter',
        'httpx',
        'httpcore',
        # Starlette session middleware dependencies
        'itsdangerous',
        'starlette.middleware.sessions',
        'starlette.middleware',
        # SQLAdmin dependencies
        'sqladmin',
        'sqladmin.authentication',
        'sqladmin.models',
        'wtforms',
        'wtforms.fields',
        'wtforms.validators',
        # Jinja2 for templates
        'jinja2',
        'jinja2.ext',
    ] + hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        # 数据库文件
        'autodoc.db', 'autodoc.db-journal', 'sql_app.db', 'sql_app.db-journal',
        # 配置和缓存
        '.env', 'venv', '.git', '__pycache__',
        # 测试文件
        'tests', 'test_*',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='AutoDocAI',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='app/icon.ico'
)
coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='AutoDocAI',
)
