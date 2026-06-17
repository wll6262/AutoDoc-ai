from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.role import Role
from app.models.user import User
from pydantic import BaseModel
from typing import List, Optional, Dict
from app.services.llm_engine import LLMEngine
from app.services.settings_service import SettingsService
from app.core.config import settings
from app.api import deps

router = APIRouter()
settings_service = SettingsService()

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    temperature: Optional[float] = 0.7
    role_id: Optional[int] = None

class ChatResponse(BaseModel):
    response: str


@router.post("/message", response_model=ChatResponse)
async def chat_message(
    request: ChatRequest, 
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """
    Send a message to the chatbot and get a response.
    Supports multi-turn conversation via 'messages' list.
    """
    try:
        # 从数据库获取用户的 LLM 配置
        llm_config = await settings_service.get_llm_settings(db, current_user.id)
        
        api_key = llm_config.get("api_key")
        if not api_key:
            # 回退到环境变量配置
            if settings.llm_api_key:
                engine = LLMEngine(
                    api_key=settings.llm_api_key,
                    provider=settings.llm_provider,
                    base_url=settings.llm_base_url,
                    model=settings.llm_model
                )
            else:
                raise HTTPException(
                    status_code=400, 
                    detail="LLM API Key not configured. Please set it in Settings."
                )
        else:
            engine = LLMEngine(
                api_key=api_key,
                provider=llm_config.get("provider", "openai"),
                base_url=llm_config.get("base_url"),
                model=llm_config.get("model")
            )
        
        # Convert Pydantic models to dicts
        messages_dicts = [{"role": msg.role, "content": msg.content} for msg in request.messages]
        
        # Inject System Prompt if role_id is provided
        if request.role_id:
            role = await db.get(Role, request.role_id)
            if role and role.system_prompt:
                # Prepend system message
                messages_dicts.insert(0, {"role": "system", "content": role.system_prompt})
            elif not role:
                 # Optional: warn or error if role not found. Let's just ignore for now or log
                 pass # or print(f"Role {request.role_id} not found")

        response_text = await engine.chat(
            messages=messages_dicts,
            temperature=request.temperature
        )
        
        return ChatResponse(response=response_text)
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

