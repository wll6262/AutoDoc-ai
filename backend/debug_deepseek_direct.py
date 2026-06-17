
import asyncio
import os
import json
from openai import AsyncOpenAI

async def main():
    # Load settings
    with open("data/settings.json", "r") as f:
        settings = json.load(f)
    
    llm = settings["llm"]
    api_key = llm["api_key"]
    # provider = llm["provider"]
    
    # Force the base_url we see in code to test it
    base_url = "https://api.deepseek.com/v1"
    
    print(f"Testing DeepSeek with:")
    print(f"Base URL: {base_url}")
    print(f"API Key: {api_key[:6]}...")
    
    client = AsyncOpenAI(
        api_key=api_key,
        base_url=base_url
    )
    
    try:
        print("Sending request...")
        response = await client.chat.completions.create(
            model="deepseek-chat",
            messages=[{"role": "user", "content": "Hello"}],
        )
        print("Response received:")
        print(response.choices[0].message.content)
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
