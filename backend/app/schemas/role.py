from typing import Optional
from datetime import datetime
from pydantic import BaseModel

class RoleBase(BaseModel):
    name: str
    description: Optional[str] = None
    system_prompt: str

class RoleCreate(RoleBase):
    pass

class RoleUpdate(RoleBase):
    name: Optional[str] = None
    system_prompt: Optional[str] = None

class RoleResponse(RoleBase):
    id: int
    user_id: Optional[int]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
