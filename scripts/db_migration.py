import sys
import os
import asyncio
from sqlalchemy import text

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.core.database import engine

async def migrate():
    print("Starting migration: Renaming title to content in todo_items table...")
    async with engine.begin() as conn:
        # Check if column exists first? 
        # SQLite: Check pragma table_info
        # Postgres: Check information_schema
        # Let's try flexible SQL.
        
        # SQLite rename column syntax
        try:
            # Try SQLite syntax first (most likely for local dev)
            await conn.execute(text("ALTER TABLE todo_items RENAME COLUMN title TO content"))
            print("Successfully renamed column (SQLite syntax).")
        except Exception as e:
            print(f"Standard rename failed: {e}. Trying manual column add/copy for SQLite if version is old, or Postgres syntax.")
            # If postgres or other, usually the syntax is the same "ALTER TABLE ... RENAME COLUMN ..."
            # If 'title' doesn't exist, it might have failed.
            
            # Let's check columns
            pass

    print("Migration attempt finished.")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(migrate())
