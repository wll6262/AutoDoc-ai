from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.models.role import Role
from app.schemas.role import RoleCreate, RoleUpdate, RoleResponse

router = APIRouter()

@router.post("/", response_model=RoleResponse)
async def create_role(
    role_in: RoleCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new role"""
    role = Role(
        name=role_in.name,
        description=role_in.description,
        system_prompt=role_in.system_prompt,
        user_id=current_user.id
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return role

@router.get("/", response_model=List[RoleResponse])
async def get_roles(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    skip: int = 0,
    limit: int = 100
):
    """Get all roles (system default + user created)"""
    # For now, let's just return all roles or roles created by user + null user_id (global)
    # Assuming null user_id means global/default role
    stmt = select(Role).where(
        (Role.user_id == current_user.id) | (Role.user_id == None)
    ).offset(skip).limit(limit)
    result = await db.execute(stmt)
    return result.scalars().all()

@router.get("/{role_id}", response_model=RoleResponse)
async def get_role(
    role_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get a specific role"""
    role = await db.get(Role, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    # Check permission? For now, if it's public (None) or owned by user
    if role.user_id is not None and role.user_id != current_user.id:
         raise HTTPException(status_code=403, detail="Not authorized to access this role")
    return role

@router.put("/{role_id}", response_model=RoleResponse)
async def update_role(
    role_id: int,
    role_in: RoleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Update a role"""
    role = await db.get(Role, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    
    if role.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to update this role")
        
    if role_in.name is not None:
        role.name = role_in.name
    if role_in.description is not None:
        role.description = role_in.description
    if role_in.system_prompt is not None:
        role.system_prompt = role_in.system_prompt
        
    await db.commit()
    await db.refresh(role)
    return role

@router.delete("/{role_id}")
async def delete_role(
    role_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete a role"""
    role = await db.get(Role, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
        
    if role.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this role")
        
    await db.delete(role)
    await db.commit()
    return {"message": "Role deleted successfully"}
