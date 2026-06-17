import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import os

# Read DB URL from .env manually to avoid app settings logging
database_url = ""
with open(".env", "r", encoding="utf-8", errors="ignore") as f:
    for line in f:
        if line.startswith("DATABASE_URL="):
            database_url = line.strip().split("=", 1)[1]
            break

if not database_url:
    print("Could not find DATABASE_URL in .env")
    exit(1)

async def dump_schema():
    engine = create_async_engine(database_url, echo=False)
    async with engine.connect() as conn:
        with open("schema_dump.txt", "w") as f:
            f.write("--- Tables ---\n")
            tables = await conn.execute(text("SELECT table_name FROM information_schema.tables WHERE table_schema='public'"))
            for t in tables:
                f.write(f"Table: {t[0]}\n")
            
            f.write("\n--- Columns in 'projects' ---\n")
            cols = await conn.execute(text("SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'projects'"))
            rows = cols.fetchall()
            for c in rows:
                f.write(f"Column: {c[0]} | Type: {c[1]} | UDT: {c[2]}\n")
    print("Schema dumped to schema_dump.txt")

if __name__ == "__main__":
    asyncio.run(dump_schema())
