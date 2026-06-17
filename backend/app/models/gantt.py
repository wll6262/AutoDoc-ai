"""
甘特图数据模型
"""
import uuid
from typing import List, Optional
from datetime import datetime, date
from sqlalchemy import String, ForeignKey, DateTime, Date, Integer, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class GanttConfig(Base):
    """甘特图配置（项目级别的部门预设）"""
    __tablename__ = "gantt_configs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), unique=True, index=True)
    software_departments: Mapped[Optional[List[str]]] = mapped_column(JSON, nullable=True)  # 软件预设部门
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class GanttItem(Base):
    """排期项（软件功能模块/硬件施工项）"""
    __tablename__ = "gantt_items"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    type: Mapped[str] = mapped_column(String(20))  # 'software' or 'hardware'
    name: Mapped[str] = mapped_column(String(100))  # 功能名/施工项名
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    project: Mapped["Project"] = relationship(back_populates="gantt_items")
    tasks: Mapped[List["GanttTask"]] = relationship(back_populates="item", cascade="all, delete-orphan")


class GanttTask(Base):
    """甘特图任务（某部门在某排期项下的任务）"""
    __tablename__ = "gantt_tasks"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    item_id: Mapped[str] = mapped_column(ForeignKey("gantt_items.id"), index=True)
    department: Mapped[str] = mapped_column(String(50))  # 部门名（用户自定义）
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    progress: Mapped[int] = mapped_column(Integer, default=0)  # 0-100
    color: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    item: Mapped["GanttItem"] = relationship(back_populates="tasks")
