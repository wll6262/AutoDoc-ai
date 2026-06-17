import sys
import os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.main import app

print("Reflecting Routes...")
for route in app.routes:
    print(f"Path: {getattr(route, 'path', 'N/A')} | Name: {route.name}")
