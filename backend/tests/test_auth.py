import asyncio
import httpx

BASE_URL = "http://localhost:8080/api"

async def test_auth_flow():
    # 1. 注册
    username = "testuser_unique" # Use random or cleanup
    import random
    username = f"user_{random.randint(1000,9999)}"
    
    print(f"Test registering user: {username}")
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(f"{BASE_URL}/auth/register", json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "password123"
        })
        if response.status_code != 200:
            print(f"Register failed: {response.text}")
            return
        
        user_data = response.json()
        print(f"Register success: {user_data['id']}")
        
        # 2. 登录
        response = await client.post(f"{BASE_URL}/auth/login/access-token", data={
            "username": username,
            "password": "password123"
        })
        if response.status_code != 200:
            print(f"Login failed: {response.text}")
            return
            
        token_data = response.json()
        print(f"Login success. Token: {token_data['access_token'][:10]}...")
        
        # 3. 验证 protected route (暂时没有 protected route，但我们可以用 scheduler 测试? 不，scheduler 还没加 Auth)
        # 我们暂时只验证获取了 Token.
        print("Auth flow verified!")

if __name__ == "__main__":
    asyncio.run(test_auth_flow())
