import asyncio
from sqlalchemy import text
from app.core.database import engine

async def inspect_columns():
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'projects'"))
        columns = result.fetchall()
        print("\n--- Projects Table Columns ---")
        for col in columns:
            print(f"{col[0]}: {col[1]}")
            
if __name__ == "__main__":
    asyncio.run(inspect_columns())
