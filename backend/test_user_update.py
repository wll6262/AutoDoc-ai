import sys
import os

# Ensure current directory is in python path
sys.path.append(os.getcwd())

from fastapi.testclient import TestClient
from app.main import app

def test_update_flow_sync():
    # Setup: Ensure test user exists
    test_username = "test_update_user"
    test_password = "password123"
    new_password = "newpassword123"
    new_username = "updated_test_user"
    
    # Use with block to ensure startup/shutdown events run if any
    with TestClient(app) as client:
        # 1. Register a temporary user
        reg_data = {
            "username": test_username,
            "email": "test_update@example.com",
            "password": test_password
        }
        
        login_data = {"username": test_username, "password": test_password}
        response = client.post(f"/api/auth/login/access-token", data=login_data)
        
        if response.status_code != 200:
            print("User not found or wrong password, trying to register...")
            response = client.post(f"/api/auth/register", json=reg_data)
            if response.status_code == 400:
                 print(f"Registration failed: {response.text}")
                 print("User might exist. Trying to login with NEW password...")
                 login_data["password"] = new_password
                 response = client.post(f"/api/auth/login/access-token", data=login_data)
                 if response.status_code == 200:
                     print("Found user with NEW password. Resetting for test...")
                     test_password = new_password
                 else:
                     print("Could not login with old or new password.")
            else:
                 print("Registered new user.")

        # Login to get token
        response = client.post(f"/api/auth/login/access-token", data={"username": test_username, "password": test_password})
        assert response.status_code == 200, f"Login failed: {response.text}"
        token = response.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        print("Login successful.")

        # 2. Test Update Password - Wrong Old Password
        print("Testing Update Password (Wrong Old)...")
        resp = client.put(
            "/api/auth/update-password", 
            json={"old_password": "wrongpassword", "new_password": new_password},
            headers=headers
        )
        assert resp.status_code == 400, f"Should fail with wrong password but got {resp.status_code}"
        print("Pass.")

        # 3. Test Update Password - Success
        print("Testing Update Password (Success)...")
        resp = client.put(
            "/api/auth/update-password", 
            json={"old_password": test_password, "new_password": new_password},
            headers=headers
        )
        assert resp.status_code == 200, f"Update password failed: {resp.text}"
        print("Pass.")

        # 4. Verify New Password Login
        print("Verifying New Password Login...")
        resp = client.post(f"/api/auth/login/access-token", data={"username": test_username, "password": new_password})
        assert resp.status_code == 200, "Login with new password failed"
        new_token = resp.json()["access_token"]
        new_headers = {"Authorization": f"Bearer {new_token}"}
        print("Pass.")

        # 5. Test Update Username
        print("Testing Update Username...")
        resp = client.put(
            "/api/auth/update-username",
            json={"new_username": new_username},
            headers=new_headers
        )
        assert resp.status_code == 200, f"Update username failed: {resp.text}"
        data = resp.json()
        assert data["username"] == new_username, "Username not updated in response"
        print("Pass.")
        
        # 6. Verify Username Change in Me
        print("Verifying Username in /me...")
        resp = client.get("/api/auth/me", headers=new_headers)
        assert resp.json()["username"] == new_username, "Username not updated in profile"
        print("Pass.")
        
        # Cleanup
        print("Cleaning up (reverting username)...")
        client.put(
            "/api/auth/update-username",
            json={"new_username": test_username},
            headers=new_headers
        )
        print("All tests passed!")

if __name__ == "__main__":
    test_update_flow_sync()
