import asyncio
import json
import os
import sys
import traceback
from pathlib import Path

# sys.path.append(...) # Removed as we use -m

from sqlalchemy import select
from app.core.database import async_session_maker, engine, Base
from app.models.user import User
from app.models.project import Project
from app.models.user_settings import UserSettings
from app.models import * 

PROJECTS_FILE = Path("uploads/data/projects.json")
SETTINGS_FILE = Path("data/settings.json")

async def migrate():
    print("Starting migration from JSON to SQLite...")
    
    try:
        # Ensure tables exist
        print("Creating tables...")
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        print("Tables created.")
        
        async with async_session_maker() as db:
            # 1. Find Target User (Admin)
            print("Finding admin user...")
            query = select(User).where(User.username == "sxl6262")
            result = await db.execute(query)
            admin_user = result.scalar_one_or_none()
            
            if not admin_user:
                print("User 'sxl6262' not found. Looking for any user...")
                result = await db.execute(select(User))
                admin_user = result.scalars().first()
                
            if not admin_user:
                print("Error: No users found. Creating default admin...")
                # Create default user if none exists
                from app.core.security import get_password_hash
                admin_user = User(
                    username="sxl6262",
                    email="admin@example.com",
                    hashed_password=get_password_hash("123456"), # Default password
                    is_active=True
                )
                db.add(admin_user)
                await db.commit()
                await db.refresh(admin_user)
                print(f"Created default user: {admin_user.username}")
                # Note: get_password_hash needs import. 
                # To minimize imports causing errors, maybe just skip or error out?
                # But if DB is empty (new install), we NEED a user.
                # Let's import it properly if needed, or assume 'seed_roles' ran.
                # If seed_roles didn't run, we have bigger issues.
                # Let's revert the creation logic and just error out for now to see traceback.
                pass

            if not admin_user:
                 print("Critical: No user available to assign projects to.")
                 return

            print(f"Migrating data to User: {admin_user.username} (ID: {admin_user.id})")

            # 2. Migrate Projects
            if PROJECTS_FILE.exists():
                try:
                    with open(PROJECTS_FILE, "r", encoding="utf-8") as f:
                        projects_data = json.load(f)
                    
                    count = 0
                    for p_data in projects_data:
                        exists = await db.execute(select(Project).where(Project.id == p_data["id"]))
                        if exists.scalar_one_or_none():
                            print(f"Skipping existing project: {p_data['name']}")
                            continue
                        
                        start_date = p_data.get("start_date")
                        
                        new_project = Project(
                            id=p_data["id"],
                            user_id=admin_user.id,
                            name=p_data["name"],
                            description=p_data.get("description", ""),
                            types=p_data.get("types", []),
                            progress=p_data.get("progress", {}),
                            status=p_data.get("status", "In Progress"),
                            start_date=start_date if start_date else None,
                        )
                        db.add(new_project)
                        count += 1
                    
                    print(f"Migrated {count} projects.")
                except Exception as e:
                    print(f"Error migrating projects: {e}")
                    traceback.print_exc()
            else:
                print("No projects.json found.")

            # 3. Migrate Settings
            if SETTINGS_FILE.exists():
                try:
                    with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                        settings_data = json.load(f)
                    
                    llm_data = settings_data.get("llm", {})
                    if llm_data:
                        query = select(UserSettings).where(UserSettings.user_id == admin_user.id)
                        existing_settings = (await db.execute(query)).scalar_one_or_none()
                        
                        if not existing_settings:
                            new_settings = UserSettings(
                                user_id=admin_user.id,
                                llm_provider=llm_data.get("provider", "openai"),
                                llm_api_key=llm_data.get("api_key"),
                                llm_base_url=llm_data.get("base_url"),
                                llm_model=llm_data.get("model")
                            )
                            db.add(new_settings)
                            print("Migrated LLM settings.")
                        else:
                            print("User settings already exist.")
                except Exception as e:
                    print(f"Error migrating settings: {e}")
                    traceback.print_exc()
            else:
                print("No settings.json found.")

            await db.commit()
            print("Migration complete!")
            
    except Exception:
        traceback.print_exc()

if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(migrate())
