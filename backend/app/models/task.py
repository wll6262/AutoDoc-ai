import uuid
from typing import Optional, Any, Dict, List
from datetime import datetime
from sqlalchemy import String, ForeignKey, DateTime, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(50), primary_key=True) # Task ID is usually a string (e.g., 'task_123')
    project_id: Mapped[Optional[str]] = mapped_column(ForeignKey("projects.id"), nullable=True) # String to match Project.id
    status: Mapped[str] = mapped_column(String(20), default="QUEUED", index=True) # QUEUED, PROCESSING, COMPLETED, FAILED
    
    # Store result data (file paths, messages)
    result: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    
    # Store process logs
    logs: Mapped[Optional[List[str]]] = mapped_column(JSON, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    project: Mapped[Optional["Project"]] = relationship(back_populates="tasks")

    def __repr__(self) -> str:
        return f"Task({self.id})"
    
    def __str__(self) -> str:
        return f"Task {self.id} ({self.status})"
