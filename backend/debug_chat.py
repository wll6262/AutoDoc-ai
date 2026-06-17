import asyncio
import os
import sys
from app.api.endpoints.chat import get_llm_engine
from app.services.settings_service import SettingsService

# Mock request data
messages = [{"role": "user", "content": "Hello"}]

async def main():
    print("--- Debugging Chat API ---")
    
    # 1. Check Settings
    print("[1] Checking SettingsService...")
    service = SettingsService()
    settings = service.get_llm_settings()
    print(f"Loaded Settings: {settings}")
    
    # 2. Check Engine Initialization
    print("\n[2] Initializing LLMEngine...")
    try:
        engine = get_llm_engine()
        print(f"Engine Initialized: Provider={engine.provider}, Model={engine.model}, BaseURL={engine.base_url}")
    except Exception as e:
        print(f"!!! Engine Initialization Failed: {e}")
        import traceback
        traceback.print_exc()
        return

    # 3. Test Chat
    print("\n[3] Testing Chat...")
    try:
        response = await engine.chat(messages)
        print(f"Chat Response: {response}")
    except Exception as e:
        print(f"!!! Chat Failed: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())

