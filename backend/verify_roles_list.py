
import asyncio
import sys
from app.core.database import async_session_maker, engine
from app.models.role import Role
from sqlalchemy import select

async def verify_roles():
    print("--- Verifying Roles ---")
    async with async_session_maker() as db:
        result = await db.execute(select(Role))
        roles = result.scalars().all()
        print(f"Total Roles: {len(roles)}")
        for role in roles:
            print(f"- [{role.id}] {role.name}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(verify_roles())
