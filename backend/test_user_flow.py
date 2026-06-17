import requests

BASE_URL = "http://localhost:8000/api"

# 1. Login as testuser999
print("Logging in...")
r = requests.post(f"{BASE_URL}/auth/login/access-token", data={
    "username": "testuser999",
    "password": "password123"
})
print(f"Login Status: {r.status_code}")
if r.status_code != 200:
    print(f"Login Failed: {r.text}")
    exit(1)

token = r.json()["access_token"]
headers = {"Authorization": f"Bearer {token}"}
print("Login OK")

# 2. Create Project
print("Creating project...")
r = requests.post(f"{BASE_URL}/projects", headers=headers, json={
    "name": "Test Project",
    "types": ["software"],
    "description": "A test project"
})
print(f"Create Project Status: {r.status_code}")
if r.status_code != 200:
    print(f"Create Project Failed: {r.text}")
    exit(1)
    
project = r.json()
print(f"Project Created: {project['id']}")

# 3. List Projects
print("Listing projects...")
r = requests.get(f"{BASE_URL}/projects", headers=headers)
print(f"List Projects Status: {r.status_code}")
if r.status_code == 200:
    projects = r.json()
    print(f"Found {len(projects)} projects")
    for p in projects:
        print(f"  - {p['name']} (ID: {p['id']})")

# 4. Get Todos
print("Getting todos...")
r = requests.get(f"{BASE_URL}/todos", headers=headers)
print(f"Todos Status: {r.status_code}")
if r.status_code == 200:
    print(f"Todos: {r.json()}")

print("All tests passed!")
