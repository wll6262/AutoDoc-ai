import asyncio
from sqlalchemy import select, cast, String
from app.core.database import engine, async_session_maker
from app.models.project import Project

async def test_cast():
    async with async_session_maker() as session:
        try:
            print("Testing CAST(id AS VARCHAR)...")
            # Explicit cast to string
            stmt = select(cast(Project.id, String)).limit(1)
            result = await session.execute(stmt)
            val = result.scalar()
            print(f"Success! Value: {val} (Type: {type(val)})")
        except Exception as e:
            print(f"FAILURE: {e}")
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_cast())
