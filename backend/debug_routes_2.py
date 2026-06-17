import sys
import os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.main import app
from starlette.routing import Mount, Route

print("Reflecting Routes (Ordered):")
for i, route in enumerate(app.routes):
    path = getattr(route, 'path', 'N/A')
    name = getattr(route, 'name', 'N/A')
    if isinstance(route, Mount):
        print(f"[{i}] MOUNT: {path} -> {name}")
    else:
        print(f"[{i}] ROUTE: {path} -> {name}")

import requests
try:
    r = requests.get("http://localhost:8000/admin")
    print("\n/admin Response:")
    print(f"Status: {r.status_code}")
    print(f"History: {r.history}")
    print(f"Content-Type: {r.headers.get('content-type')}")
    print(f"Content Output: {r.text[:200]}...") # First 200 chars
except Exception as e:
    print(f"Request failed: {e}")
