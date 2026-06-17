from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional, List
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import settings_service
from app.api import deps
from app.models.user import User

LLMSettings = settings_service.LLMSettings
SettingsService = settings_service.SettingsService

router = APIRouter()
service = SettingsService()

class TestResponse(BaseModel):
    success: bool
    message: str
    models: Optional[List[str]] = []

@router.get("/llm")
async def get_llm_settings(
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    return await service.get_llm_settings(db, current_user.id)

@router.post("/llm")
async def save_llm_settings(
    settings: LLMSettings,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    return await service.save_llm_settings(db, current_user.id, settings)

@router.post("/test", response_model=TestResponse)
async def test_llm_settings(
    settings: LLMSettings,
    current_user: User = Depends(deps.get_current_user)
):
    # This doesn't strictly need DB access if it's just testing incoming credentials
    result = await service.test_llm_connection(settings)
    return result
