import asyncio
import sys
import os
sys.path.append(os.getcwd())

from sqlalchemy import text
from app.core.database import async_session_maker

async def test_connection():
    print("Testing DB connection...")
    try:
        async with async_session_maker() as session:
            print("Session created. Executing query...")
            result = await session.execute(text("SELECT 1"))
            print(f"Result: {result.scalar()}")
        print("Connection success!")
    except Exception as e:
        print(f"Connection failed: {e}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(test_connection())
