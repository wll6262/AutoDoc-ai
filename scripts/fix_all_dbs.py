import sys
import os
import asyncio
from sqlalchemy import text, inspect
from sqlalchemy.ext.asyncio import create_async_engine

# Need to find config
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))
from app.core.config import settings

async def fix_file(path_desc, db_url):
    print(f"\nChecking: {path_desc} -> {db_url}")
    if "sqlite" not in db_url:
        print("Skipping non-sqlite.")
        return

    try:
        engine = create_async_engine(db_url, echo=False)
        async with engine.connect() as conn:
            def get_columns(connection):
                try:
                    return [c['name'] for c in inspect(connection).get_columns("todo_items")]
                except Exception:
                    return []

            columns = await conn.run_sync(get_columns)
            print(f"  Columns: {columns}")
            
            if not columns:
                print("  Table todo_items not found or DB empty.")
            elif 'content' in columns:
                print("  [OK] Column 'content' exists.")
            elif 'title' in columns:
                print("  [FIX] Found 'title' but not 'content'. Renaming...")
                await conn.execute(text("ALTER TABLE todo_items RENAME COLUMN title TO content"))
                await conn.commit()
                print("  [SUCCESS] Renamed.")
            else:
                print("  [FIX] Neither found. Adding 'content'...")
                await conn.execute(text("ALTER TABLE todo_items ADD COLUMN content VARCHAR"))
                await conn.commit()
                print("  [SUCCESS] Added.")
                
        await engine.dispose()
    except Exception as e:
        print(f"  [ERROR] Failed to process: {e}")

async def main():
    # 1. Backend .env DB
    await fix_file("Backend .env DB", settings.resolved_database_url)
    
    # 2. Local sql_app.db in backend/
    backend_db = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend", "sql_app.db"))
    if os.path.exists(backend_db):
        await fix_file("Explicit backend/sql_app.db", f"sqlite+aiosqlite:///{backend_db}")
        
    # 3. APPDATA DB
    # Hack to get default appdata path from config logic
    import sys
    if sys.platform == "win32":
        app_data = os.getenv("APPDATA")
        default_db = os.path.join(app_data, "AutoDocAI", "autodoc.db")
        if os.path.exists(default_db):
             await fix_file("APPDATA Default DB", f"sqlite+aiosqlite:///{default_db}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
