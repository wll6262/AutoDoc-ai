import requests

url = "http://127.0.0.1:8002/api/auth/login/access-token"
payload = {
    "username": "sxl6262",
    "password": "123456"
}
headers = {
    "Content-Type": "application/x-www-form-urlencoded"
}

try:
    print(f"Sending POST request to {url}...")
    response = requests.post(url, data=payload, headers=headers)
    print(f"Status Code: {response.status_code}")
    print(f"Response: {response.text}")
except Exception as e:
    print(f"Error: {e}")
