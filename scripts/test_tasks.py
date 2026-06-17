import sys
import os
import asyncio
from fastapi.testclient import TestClient

# Add backend to path
sys.path.append(os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.main import app
from app.core import security
from app.api import deps
from app.models.user import User

# Mock user
async def mock_get_current_user():
    return User(id=1, email="test@example.com", is_active=True, hashed_password="xxx")

app.dependency_overrides[deps.get_current_user] = mock_get_current_user

def test_tasks():
    print("Testing GET /api/tasks/ ...")
    client = TestClient(app)
    try:
        response = client.get("/api/tasks/")
        print(f"Status Code: {response.status_code}")
        if response.status_code != 200:
            print(f"Error: {response.text}")
        else:
            print(f"Success: {response.json()}")
    except Exception as e:
        print(f"Exception during request: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_tasks()
