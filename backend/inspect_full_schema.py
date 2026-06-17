import asyncio
from sqlalchemy import text
from app.core.database import engine

async def inspect():
    async with engine.connect() as conn:
        print("--- Tables ---")
        tables = await conn.execute(text("SELECT table_name FROM information_schema.tables WHERE table_schema='public'"))
        for t in tables:
            print(f"Table: {t[0]}")
            
        print("\n--- Columns in 'projects' ---")
        cols = await conn.execute(text("SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'projects'"))
        rows = cols.fetchall()
        if not rows:
            print("NO COLUMNS FOUND for 'projects'")
        for c in rows:
            print(f"Column: {c[0]} | Type: {c[1]} | UDT: {c[2]}")

if __name__ == "__main__":
    asyncio.run(inspect())
