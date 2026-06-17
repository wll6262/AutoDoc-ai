import requests
import uuid
import sys

BASE_URL = "http://localhost:8000/api"

def run_test():
    # 1. Register a new user
    username = f"user_{uuid.uuid4().hex[:8]}"
    password = "password123"
    email = f"{username}@example.com"
    
    print(f"Testing with new user: {username} / {password}")
    
    print("1. Registering...")
    r = requests.post(f"{BASE_URL}/auth/register", json={
        "username": username,
        "password": password,
        "email": email
    })
    
    if r.status_code != 200:
        print(f"Registration Failed: {r.status_code}")
        print(f"Response: {r.text}")
        sys.exit(1)
    
    print("Registration OK.")
    
    # 2. Login
    print("2. Logging in...")
    r = requests.post(f"{BASE_URL}/auth/login/access-token", data={
        "username": username,
        "password": password
    })
    
    if r.status_code != 200:
        print(f"Login Failed: {r.status_code} {r.text}")
        sys.exit(1)
        
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"Login OK. Token: {token[:10]}...")
    
    # 3. Create Project
    print("3. Creating Project...")
    r = requests.post(f"{BASE_URL}/projects", headers=headers, json={
        "name": f"Project {username}",
        "types": ["software"],
        "description": "A test project for regular user."
    })
    
    if r.status_code != 200:
        print(f"Create Project Failed: {r.status_code} {r.text}")
        sys.exit(1)
        
    project_data = r.json()
    project_id = project_data["id"]
    print(f"Project Created OK. ID: {project_id}")
    
    # 4. List Projects
    print("4. Listing Projects...")
    r = requests.get(f"{BASE_URL}/projects", headers=headers)
    
    if r.status_code != 200:
        print(f"List Projects Failed: {r.status_code} {r.text}")
        sys.exit(1)
        
    projects = r.json()
    print(f"Projects Found: {len(projects)}")
    
    found = False
    for p in projects:
        if p["id"] == project_id:
            found = True
            break
            
    if found:
        print("Success: Created project found in list.")
    else:
        print("Failure: Created project NOT found in list.")

if __name__ == "__main__":
    run_test()
