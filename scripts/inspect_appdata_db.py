import sqlite3

db_path = r'C:\Users\62624\AppData\Roaming\AutoDocAI\autodoc.db'
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

print("=== Tables ===")
cursor.execute('SELECT name FROM sqlite_master WHERE type="table"')
tables = [r[0] for r in cursor.fetchall()]
print(tables)

print("\n=== Users ===")
try:
    cursor.execute('SELECT id, username, email FROM users')
    for row in cursor.fetchall():
        print(row)
except Exception as e:
    print(f"Error: {e}")

print("\n=== todo_items columns ===")
try:
    cursor.execute('PRAGMA table_info(todo_items)')
    columns = [r[1] for r in cursor.fetchall()]
    print(columns)
except Exception as e:
    print(f"Error: {e}")

print("\n=== todo_items data ===")
try:
    cursor.execute('SELECT * FROM todo_items LIMIT 5')
    for row in cursor.fetchall():
        print(row)
except Exception as e:
    print(f"Error: {e}")

print("\n=== projects count ===")
try:
    cursor.execute('SELECT COUNT(*) FROM projects')
    print(f"Total projects: {cursor.fetchone()[0]}")
except Exception as e:
    print(f"Error: {e}")

conn.close()
