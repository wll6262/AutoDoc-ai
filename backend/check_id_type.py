import asyncio
from sqlalchemy import text
from app.core.database import engine

async def check():
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT id FROM projects LIMIT 1"))
        row = res.fetchone()
        if row:
            val = row[0]
            print(f"ID Value: {val}")
            print(f"ID Type: {type(val)}")
        else:
            print("No projects found.")

if __name__ == "__main__":
    asyncio.run(check())
