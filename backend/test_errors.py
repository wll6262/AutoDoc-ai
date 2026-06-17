import requests
import asyncio
from app.core.security import create_access_token
from datetime import timedelta

# Generate a valid token for admin
# We know admin id is... wait, we need to know the ID.
# Let's use check_users.py to find admin ID first? 
# Or just login via script.

def test():
    try:
        # 1. Login
        print("Logging in as admin...")
        r = requests.post("http://localhost:8000/api/auth/login/access-token", data={"username": "admin", "password": "admin"})
        if r.status_code != 200:
            print(f"Login failed: {r.status_code} {r.text}")
            return
        
        token = r.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        print("Login successful.")

        # 2. Test Todos (No Slash)
        print("Testing GET /api/todos ...")
        r = requests.get("http://localhost:8000/api/todos", headers=headers)
        print(f"Status: {r.status_code}")
        
        # 3. Test Todos (Slash)
        print("Testing GET /api/todos/ ...")
        r = requests.get("http://localhost:8000/api/todos/", headers=headers)
        print(f"Status: {r.status_code}")

        # 4. Test Dashboard Quote
        print("Testing GET /api/dashboard/quote ...")
        r = requests.get("http://localhost:8000/api/dashboard/quote", headers=headers) # Check with auth just in case (though it might be public)
        print(f"Status: {r.status_code}")
        print(f"Response: {r.text}")

        # 5. Test Projects List (Auth Check)
        print("Testing GET /api/projects ...")
        r = requests.get("http://localhost:8000/api/projects", headers=headers)
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            print("Projects Access OK")
        else:
            print(f"Projects Access Failed: {r.text}")

    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test()
