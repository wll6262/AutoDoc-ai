from typing import Optional, Union
from datetime import datetime
from pydantic import BaseModel

class TodoBase(BaseModel):
    content: str
    description: Optional[str] = None
    priority: str = "medium"
    project_id: Optional[str] = None  # Frontend sends string, but might be empty string

class TodoCreate(TodoBase):
    pass

class TodoUpdate(BaseModel):
    content: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    project_id: Optional[str] = None

class Todo(BaseModel):
    id: int
    content: str
    description: Optional[str] = None
    priority: str
    status: str
    user_id: int
    project_id: Optional[str] = None  # UUID string from JSON storage
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True
