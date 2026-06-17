from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, desc

from app.api import deps
from app.models.todo import TodoItem
from app.schemas.todo import TodoCreate, TodoUpdate, Todo

router = APIRouter()

@router.get("/", response_model=List[Todo])
async def get_tasks(
    current_user = Depends(deps.get_current_user),
    session: AsyncSession = Depends(deps.get_db)
):
    """Get all todo items for the current user"""
    try:
        result = await session.execute(
            select(TodoItem)
            .where(TodoItem.user_id == current_user.id)
            .order_by(desc(TodoItem.created_at))
        )
        return result.scalars().all()
    except Exception as e:
        import traceback
        with open("tasks_error.log", "w") as f:
            f.write(traceback.format_exc())
        print(f"Error getting tasks: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/", response_model=Todo)
async def create_task(
    todo_in: TodoCreate,
    current_user = Depends(deps.get_current_user),
    session: AsyncSession = Depends(deps.get_db)
):
    """Create a new todo item"""
    # Log payload to file for debugging
    try:
        with open("debug_tasks.log", "a", encoding="utf-8") as f:
            f.write(f"[{datetime.now()}] Create Task Payload: todo_in_project_id={todo_in.project_id!r} type={type(todo_in.project_id)}\n")
    except:
        pass

    # project_id is now a string UUID (or None/empty)
    pid = todo_in.project_id if todo_in.project_id else None
    
    try:
        with open("debug_tasks.log", "a", encoding="utf-8") as f: f.write(f"  -> Using PID: {pid}\n")
    except:
        pass
            
    try:
        todo = TodoItem(
            content=todo_in.content,
            description=todo_in.description,
            priority=todo_in.priority,
            project_id=pid,
            user_id=current_user.id,
            status="todo"
        )
        session.add(todo)
        await session.commit()
        await session.refresh(todo)
        return todo
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Database Error: {str(e)}")

@router.patch("/{task_id}", response_model=Todo)
async def update_task(
    task_id: int,
    todo_update: TodoUpdate,
    current_user = Depends(deps.get_current_user),
    session: AsyncSession = Depends(deps.get_db)
):
    """Update a todo item status or details"""
    result = await session.execute(
        select(TodoItem).where(TodoItem.id == task_id, TodoItem.user_id == current_user.id)
    )
    todo = result.scalar_one_or_none()
    
    if not todo:
        raise HTTPException(status_code=404, detail="Todo item not found")

    update_data = todo_update.dict(exclude_unset=True)
    
    # Handle project_id if present
    # Project IDs are UUID strings now, no need to cast to int
    if "project_id" in update_data:
        # Just ensure it's not converted if it's already a string?
        # Actually Pydantic should handle this, but let's just leave it alone
        pass

    for field, value in update_data.items():
        setattr(todo, field, value)

    # Handle completion timestamp
    if "status" in update_data:
        if update_data["status"] == "done" and todo.status == "done":
             # If setting to done, and wasn't already done (or just ensuring), update timestamp if not set
             if not todo.completed_at:
                 todo.completed_at = datetime.utcnow()
        elif update_data["status"] == "todo":
             todo.completed_at = None

    await session.commit()
    await session.refresh(todo)
    return todo

@router.delete("/{task_id}")
async def delete_task(
    task_id: int,
    current_user = Depends(deps.get_current_user),
    session: AsyncSession = Depends(deps.get_db)
):
    """Delete a todo item"""
    result = await session.execute(
        select(TodoItem).where(TodoItem.id == task_id, TodoItem.user_id == current_user.id)
    )
    todo = result.scalar_one_or_none()
    
    if not todo:
        raise HTTPException(status_code=404, detail="Todo item not found")

    await session.delete(todo)
    await session.commit()
    return {"status": "success"}
