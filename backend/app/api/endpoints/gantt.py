"""
甘特图 API 端点
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from pydantic import BaseModel
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api import deps
from app.models.user import User
from app.models.project import Project
from app.models.gantt import GanttItem, GanttTask, GanttConfig
from app.services.holidays import holiday_service

router = APIRouter()


# ========== Schemas ==========

class GanttTaskCreate(BaseModel):
    department: str
    start_date: date
    end_date: date
    progress: int = 0
    color: Optional[str] = None


class GanttTaskUpdate(BaseModel):
    department: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    progress: Optional[int] = None
    color: Optional[str] = None


class GanttItemCreate(BaseModel):
    type: str  # 'software' or 'hardware'
    name: str


class GanttItemUpdate(BaseModel):
    name: Optional[str] = None
    sort_order: Optional[int] = None


class GanttConfigUpdate(BaseModel):
    software_departments: List[str]


class GanttTaskResponse(BaseModel):
    id: str
    department: str
    start_date: date
    end_date: date
    progress: int
    color: Optional[str]

    class Config:
        from_attributes = True


class GanttItemResponse(BaseModel):
    id: str
    type: str
    name: str
    sort_order: int
    tasks: List[GanttTaskResponse]

    class Config:
        from_attributes = True


class GanttDataResponse(BaseModel):
    project_id: str
    project_name: str
    types: List[str]
    software_departments: List[str]  # 软件预设部门
    software: List[GanttItemResponse]
    hardware: List[GanttItemResponse]
    holidays: List[str]


# ========== API Endpoints ==========

@router.get("/{project_id}/gantt", response_model=GanttDataResponse)
async def get_gantt_data(
    project_id: str,
    year: Optional[int] = None,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """获取项目的甘特图数据"""
    # 获取项目
    result = await db.execute(
        select(Project).where(Project.id == project_id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    
    # 获取预设配置
    result = await db.execute(
        select(GanttConfig).where(GanttConfig.project_id == project_id)
    )
    config = result.scalar_one_or_none()
    software_departments = config.software_departments if config and config.software_departments else []
    
    # 获取排期项和任务
    result = await db.execute(
        select(GanttItem)
        .where(GanttItem.project_id == project_id)
        .options(selectinload(GanttItem.tasks))
        .order_by(GanttItem.sort_order)
    )
    items = result.scalars().all()
    
    # 分类
    software_items = [item for item in items if item.type == "software"]
    hardware_items = [item for item in items if item.type == "hardware"]
    
    # 获取节假日
    if year is None:
        from datetime import datetime
        year = datetime.now().year
    holidays = holiday_service.get_holidays(year)
    
    return GanttDataResponse(
        project_id=project.id,
        project_name=project.name,
        types=project.types,
        software_departments=software_departments,
        software=[GanttItemResponse.model_validate(item) for item in software_items],
        hardware=[GanttItemResponse.model_validate(item) for item in hardware_items],
        holidays=holidays
    )


@router.post("/{project_id}/gantt/items")
async def create_gantt_item(
    project_id: str,
    req: GanttItemCreate,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """创建排期项（功能/施工项）"""
    # 验证项目存在
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    
    # 获取最大排序号
    result = await db.execute(
        select(GanttItem.sort_order)
        .where(GanttItem.project_id == project_id, GanttItem.type == req.type)
        .order_by(GanttItem.sort_order.desc())
        .limit(1)
    )
    max_order = result.scalar() or 0
    
    item = GanttItem(
        project_id=project_id,
        type=req.type,
        name=req.name,
        sort_order=max_order + 1
    )
    db.add(item)
    await db.flush()  # 获取 item.id
    
    # 如果是软件类型，自动根据预设创建任务 (仅当存在预设配置时)
    if req.type == "software":
        config_res = await db.execute(
            select(GanttConfig).where(GanttConfig.project_id == project_id)
        )
        config = config_res.scalar_one_or_none()
        if config and config.software_departments:
            from datetime import date, timedelta
            today = date.today()
            for idx, dept in enumerate(config.software_departments):
                task = GanttTask(
                    item_id=item.id,
                    department=dept,
                    start_date=today,
                    end_date=today + timedelta(days=7),
                    progress=0,
                    sort_order=idx + 1
                )
                db.add(task)
    
    await db.commit()
    await db.refresh(item)
    
    return {"id": item.id, "name": item.name, "type": item.type, "sort_order": item.sort_order}


@router.put("/{project_id}/gantt/items/{item_id}")
async def update_gantt_item(
    project_id: str,
    item_id: str,
    req: GanttItemUpdate,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """更新排期项"""
    result = await db.execute(
        select(GanttItem).where(GanttItem.id == item_id, GanttItem.project_id == project_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="排期项不存在")
    
    if req.name is not None:
        item.name = req.name
    if req.sort_order is not None:
        item.sort_order = req.sort_order
    
    await db.commit()
    return {"success": True}


@router.delete("/{project_id}/gantt/items/{item_id}")
async def delete_gantt_item(
    project_id: str,
    item_id: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """删除排期项（同时删除其下所有任务）"""
    result = await db.execute(
        select(GanttItem).where(GanttItem.id == item_id, GanttItem.project_id == project_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="排期项不存在")
    
    await db.delete(item)
    await db.commit()
    return {"success": True}


@router.post("/{project_id}/gantt/items/{item_id}/tasks")
async def create_gantt_task(
    project_id: str,
    item_id: str,
    req: GanttTaskCreate,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """创建部门任务"""
    # 验证排期项存在
    result = await db.execute(
        select(GanttItem).where(GanttItem.id == item_id, GanttItem.project_id == project_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="排期项不存在")
    
    # 获取最大排序号
    result = await db.execute(
        select(GanttTask.sort_order)
        .where(GanttTask.item_id == item_id)
        .order_by(GanttTask.sort_order.desc())
        .limit(1)
    )
    max_order = result.scalar() or 0
    
    task = GanttTask(
        item_id=item_id,
        department=req.department,
        start_date=req.start_date,
        end_date=req.end_date,
        progress=req.progress,
        color=req.color,
        sort_order=max_order + 1
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    
    return {
        "id": task.id,
        "department": task.department,
        "start_date": task.start_date.isoformat(),
        "end_date": task.end_date.isoformat(),
        "progress": task.progress
    }


@router.put("/{project_id}/gantt/tasks/{task_id}")
async def update_gantt_task(
    project_id: str,
    task_id: str,
    req: GanttTaskUpdate,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """更新部门任务"""
    result = await db.execute(
        select(GanttTask)
        .join(GanttItem)
        .where(GanttTask.id == task_id, GanttItem.project_id == project_id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    
    if req.department is not None:
        task.department = req.department
    if req.start_date is not None:
        task.start_date = req.start_date
    if req.end_date is not None:
        task.end_date = req.end_date
    if req.progress is not None:
        task.progress = req.progress
    if req.color is not None:
        task.color = req.color
    
    await db.commit()
    return {"success": True}


@router.delete("/{project_id}/gantt/tasks/{task_id}")
async def delete_gantt_task(
    project_id: str,
    task_id: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """删除部门任务"""
    result = await db.execute(
        select(GanttTask)
        .join(GanttItem)
        .where(GanttTask.id == task_id, GanttItem.project_id == project_id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    
    await db.delete(task)
    await db.commit()
    return {"success": True}


@router.post("/{project_id}/gantt/config")
async def save_gantt_config(
    project_id: str,
    req: GanttConfigUpdate,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """保存或更新项目的部门预设配置"""
    result = await db.execute(
        select(GanttConfig).where(GanttConfig.project_id == project_id)
    )
    config = result.scalar_one_or_none()
    
    if not config:
        config = GanttConfig(
            project_id=project_id,
            software_departments=req.software_departments
        )
        db.add(config)
    else:
        config.software_departments = req.software_departments
        
    await db.commit()
    return {"success": True}


@router.get("/gantt/list")
async def list_gantt_projects(
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """获取所有已配置甘特图的项目列表及其预览数据"""
    # 查找所有有 GanttItem 的项目
    result = await db.execute(
        select(Project)
        .join(GanttItem)
        .group_by(Project.id)
        .options(selectinload(Project.gantt_items).selectinload(GanttItem.tasks))
    )
    projects = result.scalars().all()
    
    # 构造响应数据，包含预览所需的任务信息
    response = []
    for p in projects:
        # 简单过滤软件和硬件项
        software = [GanttItemResponse.model_validate(item) for item in p.gantt_items if item.type == "software"]
        hardware = [GanttItemResponse.model_validate(item) for item in p.gantt_items if item.type == "hardware"]
        
        response.append({
            "project_id": p.id,
            "project_name": p.name,
            "software": software,
            "hardware": hardware
        })
        
    return response


@router.get("/holidays")
async def get_holidays(
    year: int,
    current_user: User = Depends(deps.get_current_user)
):
    """获取指定年份的节假日列表"""
    holidays = holiday_service.get_holidays(year)
    workdays = holiday_service.get_workdays(year)
    return {
        "year": year,
        "holidays": holidays,
        "workdays": workdays,
        "details": holiday_service._holiday_names  # Expose global map or filter by year? Global map is fine for simple lookup.
    }
