from typing import Optional
from datetime import datetime
from pydantic import BaseModel


class FlashIdeaBase(BaseModel):
    content: str
    color: str = "blue"  # blue/purple/pink/gold


class FlashIdeaCreate(FlashIdeaBase):
    pass


class FlashIdeaUpdate(BaseModel):
    content: Optional[str] = None
    color: Optional[str] = None
    expanded_content: Optional[str] = None


class FlashIdea(FlashIdeaBase):
    id: int
    user_id: int
    expanded_content: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AIProcessRequest(BaseModel):
    """AI 处理请求"""
    idea_ids: list[int]  # 要处理的念头ID列表
    action: str = "expand"  # expand(扩充) / organize(整理) / summarize(总结)
