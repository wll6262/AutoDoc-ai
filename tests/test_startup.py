import sys
import os
import asyncio
from contextlib import asynccontextmanager

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

async def test_startup():
    print("Attempting to import app.main...")
    try:
        from app.main import app, lifespan
        print("Import successful.")
        
        print("Running lifespan/startup...")
        async with lifespan(app) as _:
             print("Startup execution successful.")
             
    except Exception as e:
        print(f"CRITICAL ERROR during startup: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(test_startup())
