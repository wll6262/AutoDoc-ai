import asyncio
from sqlalchemy import text
from app.core.database import engine

async def verify():
    async with engine.connect() as conn:
        try:
            print("Trying to SELECT updated_at from projects...")
            await conn.execute(text("SELECT updated_at FROM projects LIMIT 1"))
            print("SUCCESS: Column 'updated_at' exists.")
        except Exception as e:
            print(f"FAILURE: {e}")

if __name__ == "__main__":
    asyncio.run(verify())
