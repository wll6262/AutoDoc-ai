"""
灵感速记 API 路由
"""
from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import desc

from app.api import deps
from app.models.flash_idea import FlashIdea
from app.models.user import User
from app.schemas.flash_idea import FlashIdeaCreate, FlashIdea as FlashIdeaSchema, FlashIdeaUpdate, AIProcessRequest
from app.services.llm_engine import LLMEngine
from app.models.user_settings import UserSettings

router = APIRouter()


@router.get("", response_model=List[FlashIdeaSchema])
async def get_ideas(
    db: AsyncSession = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """获取所有闪念胶囊"""
    result = await db.execute(
        select(FlashIdea)
        .where(FlashIdea.user_id == current_user.id)
        .order_by(desc(FlashIdea.created_at))
    )
    ideas = result.scalars().all()
    return ideas


@router.post("", response_model=FlashIdeaSchema)
async def create_idea(
    *,
    db: AsyncSession = Depends(deps.get_db),
    idea_in: FlashIdeaCreate,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """创建新的闪念胶囊"""
    idea = FlashIdea(
        content=idea_in.content,
        color=idea_in.color,
        user_id=current_user.id,
    )
    db.add(idea)
    await db.commit()
    await db.refresh(idea)
    return idea


@router.put("/{id}", response_model=FlashIdeaSchema)
async def update_idea(
    *,
    db: AsyncSession = Depends(deps.get_db),
    id: int,
    idea_in: FlashIdeaUpdate,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """更新闪念胶囊"""
    result = await db.execute(
        select(FlashIdea).where(FlashIdea.id == id, FlashIdea.user_id == current_user.id)
    )
    idea = result.scalars().first()
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    if idea_in.content is not None:
        idea.content = idea_in.content
    if idea_in.color is not None:
        idea.color = idea_in.color
    if idea_in.expanded_content is not None:
        idea.expanded_content = idea_in.expanded_content

    db.add(idea)
    await db.commit()
    await db.refresh(idea)
    return idea


@router.delete("/{id}", response_model=FlashIdeaSchema)
async def delete_idea(
    *,
    db: AsyncSession = Depends(deps.get_db),
    id: int,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """删除闪念胶囊"""
    result = await db.execute(
        select(FlashIdea).where(FlashIdea.id == id, FlashIdea.user_id == current_user.id)
    )
    idea = result.scalars().first()
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    await db.delete(idea)
    await db.commit()
    return idea


@router.post("/ai-process")
async def ai_process_ideas(
    *,
    db: AsyncSession = Depends(deps.get_db),
    request: AIProcessRequest,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """
    AI 处理闪念胶囊
    - expand: 扩充念头，添加更多细节
    - organize: 整理多个念头，归类总结
    - summarize: 生成简洁总结
    """
    # 获取用户的 LLM 设置
    settings_result = await db.execute(
        select(UserSettings).where(UserSettings.user_id == current_user.id)
    )
    settings = settings_result.scalars().first()
    
    if not settings or not settings.llm_api_key:
        raise HTTPException(status_code=400, detail="请先在设置中配置 LLM API")

    # 获取要处理的念头
    result = await db.execute(
        select(FlashIdea).where(
            FlashIdea.id.in_(request.idea_ids),
            FlashIdea.user_id == current_user.id
        )
    )
    ideas = result.scalars().all()
    
    if not ideas:
        raise HTTPException(status_code=404, detail="未找到指定的念头")

    # 初始化 LLM 引擎
    llm = LLMEngine(
        api_key=settings.llm_api_key,
        provider=settings.llm_provider or "openai",
        base_url=settings.llm_base_url,
        model=settings.llm_model
    )

    # 构建提示词
    ideas_text = "\n".join([f"- {idea.content}" for idea in ideas])
    
    if request.action == "expand":
        prompt = f"""请对以下念头/想法进行扩充，添加更多细节、可行性分析或实施建议：

{ideas_text}

请用清晰、结构化的方式输出扩充后的内容。"""
    elif request.action == "organize":
        prompt = f"""请对以下念头/想法进行整理和归类：

{ideas_text}

请按主题或类别进行分组，并给出简要的整理说明。"""
    else:  # summarize
        prompt = f"""请对以下念头/想法进行总结：

{ideas_text}

请用简洁的语言概括这些想法的核心要点。"""

    try:
        response = await llm.generate(
            prompt=prompt,
            system_prompt="你是一个专业的思维整理助手，擅长帮助用户整理和扩展想法。请用中文回复。",
            temperature=0.7,
            max_tokens=2000
        )
        
        return {
            "success": True,
            "action": request.action,
            "result": response,
            "processed_ids": request.idea_ids
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI 处理失败: {str(e)}")
