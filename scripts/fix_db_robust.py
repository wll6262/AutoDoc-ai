import sys
import os
import asyncio
from sqlalchemy import text, inspect

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.core.database import engine

async def fix_db():
    from app.core.config import settings
    print(f"--- Checking Database Schema ---")
    print(f"Target Database: {settings.resolved_database_url}")
    async with engine.connect() as conn:
        def get_columns(connection):
            return [c['name'] for c in inspect(connection).get_columns("todo_items")]

        columns = await conn.run_sync(get_columns)
        print(f"Current columns: {columns}")

        if 'title' in columns and 'content' not in columns:
            print("Found 'title' column. Renaming to 'content'...")
            try:
                await conn.execute(text("ALTER TABLE todo_items RENAME COLUMN title TO content"))
                await conn.commit()
                print("Rename SUCCESS.")
            except Exception as e:
                print(f"Rename FAILED: {e}")
        elif 'content' in columns:
            print("Column 'content' already exists. No action needed.")
        else:
            print("Neither 'title' nor 'content' found. Creating 'content' column...")
            try:
                await conn.execute(text("ALTER TABLE todo_items ADD COLUMN content VARCHAR"))
                await conn.commit()
                print("Add column SUCCESS.")
            except Exception as e:
                print(f"Add column FAILED: {e}")
        
        # Verify
        columns_after = await conn.run_sync(get_columns)
        print(f"Final columns: {columns_after}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(fix_db())
