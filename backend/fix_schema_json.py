import asyncio
from sqlalchemy import text
from app.core.database import engine

async def run_fix():
    async with engine.begin() as conn:
        print("Checking Projects table for JSON columns...")
        columns_to_check = ['types', 'progress']
        for col in columns_to_check:
             # Check if exists
             res = await conn.execute(text(f"SELECT column_name FROM information_schema.columns WHERE table_name = 'projects' AND column_name = '{col}'"))
             if not res.fetchone():
                 print(f"Adding {col} to projects")
                 # Check database type - use generic JSON
                 await conn.execute(text(f"ALTER TABLE projects ADD COLUMN {col} JSON DEFAULT '[]'::json"))
             else:
                 print(f"Column {col} already exists.")

        print("Schema fix complete.")

if __name__ == "__main__":
    asyncio.run(run_fix())
