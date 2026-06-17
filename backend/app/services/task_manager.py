from typing import Optional, List, Dict
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from datetime import datetime
import time

from app.models.task import Task

class TaskManager:
    """
    持久化任务管理器 (Database Version)
    """
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_task(self, project_name: str, phases: List[dict], project_id: Optional[int] = None) -> str:
        task_id = f"task_{int(time.time())}"
        
        # 将 phases 和生成的进度等信息存储在 result 字段中
        initial_result = {
            "project_name": project_name,
            "phases": phases,
            "generated_files": [],
            "progress": 0
        }
        
        new_task = Task(
            id=task_id,
            project_id=project_id,
            status="queued",
            result=initial_result,
            logs=[],
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow()
        )
        self.db.add(new_task)
        await self.db.commit()
        await self.db.refresh(new_task)
        
        await self.log(task_id, f"任务创建成功: {project_name}")
        return task_id

    async def get_task(self, task_id: str) -> Optional[Task]:
        result = await self.db.execute(select(Task).where(Task.id == task_id))
        return result.scalars().first()

    async def update_status(self, task_id: str, status: str, progress: Optional[int] = None, result_updates: Optional[dict] = None):
        task = await self.get_task(task_id)
        if task:
            task.status = status
            task.updated_at = datetime.utcnow()
            
            # Update result (progress or arbitrary fields)
            if progress is not None or result_updates:
                current_result = dict(task.result) if task.result else {}
                
                if progress is not None:
                    current_result["progress"] = progress
                
                if result_updates:
                    current_result.update(result_updates)
                    
                task.result = current_result
                
            await self.db.commit()

    async def log(self, task_id: str, message: str):
        task = await self.get_task(task_id)
        if task:
            log_entry = {
                "timestamp": time.time(),
                "message": message
            }
            # Append log (JSON list)
            current_logs = list(task.logs) if task.logs else []
            current_logs.append(log_entry)
            task.logs = current_logs
            
            task.updated_at = datetime.utcnow()
            await self.db.commit()

    async def add_file(self, task_id: str, file_path: str):
        task = await self.get_task(task_id)
        if task:
            current_result = dict(task.result) if task.result else {}
            files = current_result.get("generated_files", [])
            files.append(str(file_path))
            current_result["generated_files"] = files
            task.result = current_result
            
            await self.db.commit()
