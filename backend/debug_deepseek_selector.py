
import asyncio
import os
import json
import sys
from openai import AsyncOpenAI

async def main():
    # Load settings
    with open("data/settings.json", "r") as f:
        settings = json.load(f)
    
    llm = settings["llm"]
    api_key = llm["api_key"]
    
    base_url = "https://api.deepseek.com/v1"
    
    print(f"Testing DeepSeek with SelectorEventLoop...")
    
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
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
