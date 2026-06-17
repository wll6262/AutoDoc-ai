import httpx
from typing import Optional, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel

from app.models.user_settings import UserSettings

class LLMSettings(BaseModel):
    provider: str
    api_key: str
    base_url: Optional[str] = None
    model: Optional[str] = None

class SettingsService:
    def __init__(self):
        pass

    async def get_llm_settings(self, db: AsyncSession, user_id: int) -> Dict[str, Any]:
        query = select(UserSettings).where(UserSettings.user_id == user_id)
        result = await db.execute(query)
        user_settings = result.scalar_one_or_none()

        if not user_settings:
            return {
                "provider": "openai",
                "api_key": "",
                "base_url": None,
                "model": None,
                "api_key_set": False
            }
        
        return {
            "provider": user_settings.llm_provider,
            "api_key": user_settings.llm_api_key or "",
            "base_url": user_settings.llm_base_url,
            "model": user_settings.llm_model,
            "api_key_set": bool(user_settings.llm_api_key)
        }

    async def save_llm_settings(self, db: AsyncSession, user_id: int, settings: LLMSettings) -> Dict[str, Any]:
        query = select(UserSettings).where(UserSettings.user_id == user_id)
        result = await db.execute(query)
        user_settings = result.scalar_one_or_none()

        if not user_settings:
            user_settings = UserSettings(user_id=user_id)
            db.add(user_settings)
        
        user_settings.llm_provider = settings.provider
        user_settings.llm_api_key = settings.api_key
        user_settings.llm_base_url = settings.base_url
        user_settings.llm_model = settings.model
        
        await db.commit()
        await db.refresh(user_settings)
        
        return {
            "provider": user_settings.llm_provider,
            "api_key": user_settings.llm_api_key,
            "base_url": user_settings.llm_base_url,
            "model": user_settings.llm_model,
            "api_key_set": bool(user_settings.llm_api_key)
        }
    
    async def get_api_key(self, db: AsyncSession, user_id: int) -> Optional[str]:
        """Helper to get just the key for internal use"""
        query = select(UserSettings).where(UserSettings.user_id == user_id)
        result = await db.execute(query)
        user_settings = result.scalar_one_or_none()
        if user_settings:
            return user_settings.llm_api_key
        return None

    async def test_llm_connection(self, settings: LLMSettings) -> Dict[str, Any]:
        """
        Test the connection to the LLM provider and return available models if successful.
        """
        try:
            # Construct Base URL
            base_url = settings.base_url
            if not base_url:
                if settings.provider == "openai":
                    base_url = "https://api.openai.com/v1"
                elif settings.provider == "deepseek":
                    base_url = "https://api.deepseek.com"
                elif settings.provider == "gemini":
                     return {"success": True, "message": "暂不支持该提供商的自动测试", "models": []}
            
            # Normalize URL
            if base_url and base_url.endswith("/"):
                base_url = base_url[:-1]

            # Try Listing Models (Standard OpenAI Format)
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{base_url}/models",
                    headers={"Authorization": f"Bearer {settings.api_key}"}
                )

                if response.status_code == 200:
                    data = response.json()
                    models = [m["id"] for m in data.get("data", [])]
                    return {
                        "success": True, 
                        "message": "连接成功", 
                        "models": models
                    }
                elif response.status_code == 401:
                    return {"success": False, "message": "API Key 无效 (401)"}
                else:
                    return {"success": False, "message": f"连接失败 ({response.status_code}): {response.text[:100]}"}

        except Exception as e:
            return {"success": False, "message": f"请求异常: {str(e)}"}
