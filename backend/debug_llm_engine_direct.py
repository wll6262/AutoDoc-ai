
import asyncio
import os
import sys
import logging
from app.services.llm_engine import LLMEngine

# Setup logging to see tenacity logs
logging.basicConfig(level=logging.DEBUG)

async def main():
    print("--- Debugging LLMEngine Direct ---")
    
    api_key = "sk-03807ec55e8942c3bfb0cd96c78d0f26" # From settings.json
    provider = "deepseek"
    # base_url = "https://api.deepseek.com/v1" # This is default for deepseek in code
    
    print(f"Initializing Engine: {provider}")
    try:
        engine = LLMEngine(api_key=api_key, provider=provider)
        print(f"Base URL: {engine.base_url}")
        print(f"Model: {engine.model}")
    except Exception as e:
        print(f"Init Failed: {e}")
        return

    print("Calling chat...")
    try:
        response = await engine.chat([{"role": "user", "content": "Hello"}])
        print(f"Response: {response}")
    except Exception as e:
        print(f"Chat Failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
