import sqlite3
import sys
import os

# Add backend to path for security module
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

db_path = r'C:\Users\62624\AppData\Roaming\AutoDocAI\autodoc.db'
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

print("=== Verifying Password Reset ===")
cursor.execute('SELECT username, hashed_password FROM users WHERE username = ?', ('sxl6262',))
row = cursor.fetchone()
if row:
    print(f"Username: {row[0]}")
    print(f"Hash: {row[1][:50]}...")
    
    # Verify the password works
    from app.core import security
    is_valid = security.verify_password("123456", row[1])
    print(f"Password '123456' verification: {is_valid}")
else:
    print("User sxl6262 not found!")

conn.close()
