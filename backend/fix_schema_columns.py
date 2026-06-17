import asyncio
from sqlalchemy import text
from app.core.database import engine

async def run_fix():
    async with engine.begin() as conn:
        print("Checking Projects table...")
        # Check updated_at
        res = await conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'projects' AND column_name = 'updated_at'"))
        if not res.fetchone():
            print("Adding updated_at to projects")
            await conn.execute(text("ALTER TABLE projects ADD COLUMN updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT now()"))
        
        print("Checking UserSettings table...")
        columns_to_check = ['llm_api_key', 'llm_base_url', 'preferences']
        for col in columns_to_check:
             res = await conn.execute(text(f"SELECT column_name FROM information_schema.columns WHERE table_name = 'user_settings' AND column_name = '{col}'"))
             if not res.fetchone():
                 print(f"Adding {col} to user_settings")
                 dtype = "JSON" if col == "preferences" else "VARCHAR"
                 await conn.execute(text(f"ALTER TABLE user_settings ADD COLUMN {col} {dtype}"))

        print("Schema fix complete.")

if __name__ == "__main__":
    asyncio.run(run_fix())
