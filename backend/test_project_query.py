import asyncio
from sqlalchemy import select
from app.core.database import engine, async_session_maker
from app.models.project import Project

async def test_query():
    async with async_session_maker() as session:
        columns = [Project.id, Project.name, Project.status, Project.user_id, Project.created_at, Project.updated_at, Project.types, Project.progress]
        for col in columns:
            try:
                print(f"Testing column: {col.key} ...")
                stmt = select(col).limit(1)
                await session.execute(stmt)
                print(f"  > Success: {col.key}")
            except Exception as e:
                print(f"  > FAILURE: {col.key} -> {e}")

if __name__ == "__main__":
    asyncio.run(test_query())
