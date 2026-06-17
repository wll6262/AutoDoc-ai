"""
API 路由聚合
"""
from fastapi import APIRouter

from app.api.endpoints import projects, templates, generate, llm_settings as settings_router, scheduler, auth, chat

router = APIRouter()

router.include_router(projects.router, prefix="/projects", tags=["项目管理"])
router.include_router(templates.router, prefix="/templates", tags=["模板管理"])
router.include_router(generate.router, prefix="/generate", tags=["文档生成"])
router.include_router(settings_router.router, prefix="/settings", tags=["系统设置"])
router.include_router(scheduler.router, prefix="/scheduler", tags=["智能排程"])
router.include_router(auth.router, prefix="/auth", tags=["用户认证"])
router.include_router(chat.router, prefix="/chat", tags=["智能对话"])
