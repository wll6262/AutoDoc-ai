"""测试飞牛NAS更新检测 - 调试POST响应"""
import asyncio
import httpx
import re
import json

async def test_fnnas():
    url = "https://chinaplayers.top:8055/s/db9e6cebcad540c2bf"
    
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        # 1. 获取分享页面
        print(f"[1] Fetching share page: {url}")
        page_resp = await client.get(url)
        print(f"    Status: {page_resp.status_code}")
        
        # 2. 提取 share-data
        match = re.search(r'id="share-data"[^>]*>([^<]+)</script>', page_resp.text)
        if not match:
            print("    ERROR: No share-data found in page")
            return
        
        share_data = json.loads(match.group(1))
        
        # 处理嵌套结构
        if "data" in share_data and isinstance(share_data["data"], dict):
            file_info = share_data["data"]
        else:
            file_info = share_data
        
        file_token = file_info.get("token")
        if not file_token:
            print("    ERROR: No token in share data")
            return
        
        print(f"    Token: {file_token}")
        
        # 3. POST 获取下载链接
        download_api = f"{url}/api/v1/share/download"
        print(f"\n[2] POST to download API: {download_api}")
        download_resp = await client.post(
            download_api, 
            json={"tokens": [file_token]},
            headers={"Content-Type": "application/json"}
        )
        print(f"    Status: {download_resp.status_code}")
        print(f"    Raw Response: {download_resp.text}")
        
        if download_resp.status_code == 200:
            download_data = download_resp.json()
            print(f"    Parsed: {type(download_data)}")
            print(f"    Keys: {download_data.keys() if isinstance(download_data, dict) else 'N/A'}")
            
            # 尝试不同的获取方式
            data_field = download_data.get("data") if isinstance(download_data, dict) else None
            print(f"    data field type: {type(data_field)}")
            print(f"    data field: {data_field}")
            
            if isinstance(data_field, dict):
                download_url = data_field.get("url")
                print(f"    URL: {download_url}")

if __name__ == "__main__":
    asyncio.run(test_fnnas())
