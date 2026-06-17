"""测试 GitHub Gist 更新检测"""
import asyncio
import httpx

async def test_github_update():
    url = "https://gist.githubusercontent.com/wll6262/774462bcd4d2af70d113c805677302e4/raw/75179cce40f50f01464b717c893aee51349b346a/version.json"
    
    print(f"[1] 获取 version.json: {url[:60]}...")
    
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url)
        print(f"    状态码: {response.status_code}")
        
        if response.status_code == 200:
            import json
            data = response.json()
            print(f"\n============ version.json 内容 ============")
            print(json.dumps(data, indent=2, ensure_ascii=False))
            print("==========================================")
            
            # 模拟版本比对
            current_version = "1.0.0"
            latest_version = data.get("version", "0.0.0")
            min_supported = data.get("min_supported_version", "0.0.0")
            
            from packaging import version
            has_update = version.parse(latest_version) > version.parse(current_version)
            force_update = version.parse(current_version) < version.parse(min_supported)
            
            print(f"\n[2] 版本比对结果:")
            print(f"    当前版本: {current_version}")
            print(f"    最新版本: {latest_version}")
            print(f"    有更新: {has_update}")
            print(f"    强制更新: {force_update}")
            print(f"    下载链接: {data.get('download_url', '无')}")
        else:
            print(f"    错误: {response.text}")

if __name__ == "__main__":
    asyncio.run(test_github_update())
