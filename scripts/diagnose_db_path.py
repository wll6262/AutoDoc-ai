"""
Simulate the database path resolution logic from config.py
to determine which database the packaged app would use
"""
import os
import sys

# Simulate frozen mode (PyInstaller)
print("=== Simulating Database Path Resolution ===")
print(f"Python executable: {sys.executable}")
print(f"sys.frozen: {getattr(sys, 'frozen', False)}")

# For packaged app, base_dir = directory of executable
# Using the user's installation path
install_dir = r"D:\AI-WorkStation"
print(f"\nInstallation directory: {install_dir}")

# Check for .portable file
portable_marker = os.path.join(install_dir, ".portable")
has_portable = os.path.exists(portable_marker)
print(f".portable file exists: {has_portable}")

# Determine data directory
if has_portable:
    data_dir = install_dir
    print(f"Mode: PORTABLE - Data in installation directory")
else:
    app_data = os.getenv("APPDATA")
    data_dir = os.path.join(app_data, "AutoDocAI")
    print(f"Mode: STANDARD - Data in APPDATA")

print(f"\nResolved data_dir: {data_dir}")

# Database path
db_path = os.path.join(data_dir, "autodoc.db")
print(f"Expected database path: {db_path}")
print(f"Database exists: {os.path.exists(db_path)}")

# Check database content
if os.path.exists(db_path):
    import sqlite3
    conn = sqlite3.connect(db_path)
    c = conn.cursor()
    c.execute("SELECT id, username, email FROM users")
    users = c.fetchall()
    print(f"\nUsers in this database:")
    for u in users:
        print(f"  ID={u[0]}, Username={u[1]}, Email={u[2]}")
    conn.close()
