import requests

try:
    print("Requesting /admin/project/list ...")
    r = requests.get("http://localhost:8000/admin/project/list", allow_redirects=True)
    print(f"Status: {r.status_code}")
    if r.status_code == 200:
        print("Success!")
    else:
        print("Failed!")
        print(r.text[:500])
except Exception as e:
    print(f"Error: {e}")
