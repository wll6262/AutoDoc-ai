import asyncio
import sys
import os
import httpx

# Add backend to sys.path
sys.path.append(os.getcwd())

async def main():
    print("Starting checking...")
    url = "https://natescarlet.github.io/holiday-cn/2025.json"
    try:
        async with httpx.AsyncClient(verify=False) as client:
            print(f"GET {url}")
            resp = await client.get(url, timeout=5.0)
            print(f"Status: {resp.status_code}")
            if resp.status_code == 200:
                print(f"Data Head: {str(resp.json())[:100]}")
            else:
                print("Failed to get 200")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
