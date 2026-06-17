import sqlite3
import hashlib
import os

# Use the same hashing logic as the app (passlib bcrypt)
# But if bcrypt has issues, fallback to a simpler approach
try:
    from passlib.context import CryptContext
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    new_hash = pwd_context.hash("123456")
except Exception as e:
    print(f"Passlib failed: {e}")
    print("Using app's security module instead...")
    import sys
    sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))
    from app.core import security
    new_hash = security.get_password_hash("123456")

db_path = r'C:\Users\62624\AppData\Roaming\AutoDocAI\autodoc.db'
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

cursor.execute('UPDATE users SET hashed_password = ? WHERE username = ?', (new_hash, 'sxl6262'))
conn.commit()

print(f"Password reset successful!")
print(f"Username: sxl6262")
print(f"New Password: 123456")
print(f"Rows affected: {cursor.rowcount}")

conn.close()
