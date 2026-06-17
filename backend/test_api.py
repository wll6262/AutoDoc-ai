
import requests
import json

def test_chat():
    url = "http://127.0.0.1:8000/api/chat/message"
    headers = {"Content-Type": "application/json"}
    data = {"messages": [{"role": "user", "content": "Hello"}]}
    
    try:
        response = requests.post(url, json=data, timeout=30)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.text}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_chat()
