import requests

def probe(url):
    print(f"--- Probing {url} ---")
    try:
        r = requests.get(url, allow_redirects=False)
        print(f"Status: {r.status_code}")
        print(f"Location: {r.headers.get('location')}")
        print(f"Content-Type: {r.headers.get('content-type')}")
        if "sqladmin" in r.text.lower() or "admin" in r.text.lower():
            print("Content: Looks like Admin")
        elif "<!doctype html>" in r.text.lower():
            print("Content: Looks like Frontend SPA")
        else:
            print(f"Content: {r.text[:50]}...")
    except Exception as e:
        print(f"Error: {e}")

probe("http://localhost:8000/admin")
probe("http://localhost:8000/admin/")
