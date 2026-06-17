import asyncio
from sqlalchemy import text
from app.core.database import engine

async def check_users():
    async with engine.connect() as conn:
        print("Checking users table...")
        try:
            res = await conn.execute(text("SELECT id, username, email FROM users"))
            users = res.fetchall()
            for u in users:
                print(f"User: {u}")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(check_users())
