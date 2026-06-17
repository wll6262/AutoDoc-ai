import sys
import os
import asyncio
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(backend_dir))

print(f"Running from: {os.getcwd()}")
print(f"Backend Dir: {backend_dir}")

try:
    from app.api.endpoints.generate import _perform_generation_task, GenerateRequest
    from app.services.task_manager import task_manager
    task_manager._storage_path = backend_dir / "data" / "tasks.json" # Force correct path for debug
    print("Imports successful")
except ImportError as e:
    print(f"Import Error: {e}")
    sys.exit(1)

async def main():
    print(">>> creating task")
    request = GenerateRequest(
        project_id=101,
        template_id=1,
        phases=[{
            "name": "DebugPhase",
            "files": ["debug_test.docx"]
        }],
        style_mapping={"h1": "Heading 1"}
    )
    
    task_id = task_manager.create_task("DebugProject", request.phases)
    print(f">>> task created: {task_id}")
    
    print(">>> executing worker logic...")
    try:
        await _perform_generation_task(task_id, request)
        print(">>> worker finished successfully!")
    except Exception as e:
        print(f"!!! Worker Failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(main())
