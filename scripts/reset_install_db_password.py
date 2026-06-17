import sqlite3
import sys
import os

# Add backend to path for security module
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))
from app.core import security

# Reset password in the INSTALLATION directory database
db_path = r'D:\AI-WorkStation\autodoc.db'
print(f"Target Database: {db_path}")

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

# Check users
cursor.execute('SELECT id, username, email FROM users')
users = cursor.fetchall()
print(f"\nUsers in this database:")
for u in users:
    print(f"  ID={u[0]}, Username={u[1]}, Email={u[2]}")

# Reset password for user "1" (the actual username in this database)
new_hash = security.get_password_hash("123456")
cursor.execute('UPDATE users SET hashed_password = ? WHERE username = ?', (new_hash, '1'))
conn.commit()
print(f"\nPassword reset for user '1' completed! Rows affected: {cursor.rowcount}")
print("New password: 123456")

conn.close()
