import sys
import os
import asyncio
from sqlalchemy import text, inspect

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.core.database import engine

async def inspect_table():
    print("Inspecting todo_items table...")
    async with engine.connect() as conn:
        # Use run_sync to use the synchronous inspector
        def get_columns(connection):
            inspector = inspect(connection)
            return inspector.get_columns("todo_items")

        columns = await conn.run_sync(get_columns)
        print(f"Columns in todo_items: {[col['name'] for col in columns]}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(inspect_table())
