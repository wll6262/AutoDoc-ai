"""
智能排程 API
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.scheduler import Scheduler
from app.services.llm_engine import LLMEngine
from app.services.settings_service import SettingsService
from app.api import deps
from app.models.user import User

router = APIRouter()
settings_service = SettingsService()

class ScheduleRequest(BaseModel):
    phase_names: List[str]
    start_date: date
    end_date: date

class ScheduleResponse(BaseModel):
    schedules: List[dict]

@router.post("/propose", response_model=ScheduleResponse)
async def propose_schedule(
    request: ScheduleRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """
    根据项目周期和阶段列表，调用 LLM 进行智能排程
    使用用户保存的 LLM 配置
    """
    # 从数据库获取用户的 LLM 配置
    llm_config = await settings_service.get_llm_settings(db, current_user.id)
    
    api_key = llm_config.get("api_key")
    if not api_key:
        # 如果没配置 Key，回退到传统算法
        print("用户未配置 LLM API Key，使用默认算法")
        schedules = Scheduler.calculate_schedules(
            request.phase_names,
            request.start_date,
            request.end_date
        )
        return {"schedules": Scheduler.to_dict_list(schedules)}

    provider = llm_config.get("provider", "openai")
    base_url = llm_config.get("base_url")
    model = llm_config.get("model", "gpt-4")
    
    llm = LLMEngine(
        api_key=api_key,
        provider=provider,
        base_url=base_url,
        model=model
    )
    
    try:
        schedules = await Scheduler.calculate_schedules_via_llm(
            phase_names=request.phase_names,
            project_start=request.start_date,
            project_end=request.end_date,
            llm_engine=llm
        )
        return {"schedules": Scheduler.to_dict_list(schedules)}
    except Exception as e:
        print(f"排程失败: {e}")
        # 回退
        schedules = Scheduler.calculate_schedules(
            request.phase_names,
            request.start_date,
            request.end_date
        )
        return {"schedules": Scheduler.to_dict_list(schedules)}

