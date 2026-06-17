import asyncio
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from sqlalchemy import select, func, text
from app.core.database import async_session_maker, engine
from app.core.config import settings
from app.models.project import Project
from app.models.user_settings import UserSettings
from app.models.user import User

async def verify():
    print(f"Checking DB: {settings.database_url.split('@')[-1]}") # Print host/db only
    
    try:
        async with async_session_maker() as db:
            print("Verifying Migration...")
            
            # Count Users
            u_count = await db.scalar(select(func.count(User.id)))
            print(f"Users Count: {u_count}")

            # Count Projects
            p_count = await db.scalar(select(func.count(Project.id)))
            print(f"Projects Count: {p_count}")
            
            # Count Settings
            s_count = await db.scalar(select(func.count(UserSettings.id)))
            print(f"User Settings Count: {s_count}")
            
            # List Project Owners
            if p_count > 0:
                projects = await db.execute(select(Project))
                projects = projects.scalars().all()
                for p in projects: # Print first 5
                    print(f"Project: {p.name} (User ID: {p.user_id})")
    except Exception as e:
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(verify())
