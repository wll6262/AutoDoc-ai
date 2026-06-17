import uuid
from typing import List, Optional, Dict, Any
from datetime import datetime
from sqlalchemy import String, ForeignKey, DateTime, Text, JSON, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

class Project(Base):
    __tablename__ = "projects"

    # SQLite: Use String for UUID
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    
    name: Mapped[str] = mapped_column(String(100), index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    # Store types list and progress dict as JSON
    types: Mapped[List[str]] = mapped_column(JSON, default=list)
    progress: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    
    # Store dates as ISO strings or DateTime (SQLite handles DateTime as string)
    start_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    # end_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    
    status: Mapped[str] = mapped_column(String, default="In Progress")
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    owner: Mapped["User"] = relationship(back_populates="projects")
    tasks: Mapped[List["Task"]] = relationship(back_populates="project", cascade="all, delete-orphan")
    gantt_items: Mapped[List["GanttItem"]] = relationship(back_populates="project", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return self.name or f"Project({self.id})"
    
    def __str__(self) -> str:
        return self.name or f"Project({self.id})"

