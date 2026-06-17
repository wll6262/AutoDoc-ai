import uuid
import shutil
import copy
from pathlib import Path
from typing import List, Dict, Optional, Any
from datetime import datetime, date
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from app.models.project import Project
from app.services.working_day_calculator import WorkingDayCalculator

class ProjectService:
    DATA_DIR = Path("uploads/data")
    DOCUMENTS_DIR = Path("uploads/documents")

    def __init__(self):
        self.DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)
        self.wd_calculator = WorkingDayCalculator()

    # Node definitions for progress calculation
    NODE_COUNTS = {
        "software": 8,
        "hardware": 8
    }

    def _project_to_dict(self, project: Project) -> Dict:
        """Convert ORM model to dictionary and enrich with stats"""
        # Serialize start_date to ISO string for consistency
        start_date_value = None
        if project.start_date:
            if hasattr(project.start_date, 'isoformat'):
                start_date_value = project.start_date.date().isoformat() if hasattr(project.start_date, 'date') else project.start_date.isoformat()
            else:
                start_date_value = str(project.start_date)[:10]  # Fallback for string
        
        p_dict = {
            "id": project.id,
            "user_id": project.user_id,
            "name": project.name,
            "description": project.description,
            "types": project.types,
            "start_date": start_date_value,
            "status": project.status,
            "created_at": project.created_at.isoformat() if project.created_at else None,
            "updated_at": project.updated_at.isoformat() if hasattr(project, "updated_at") and project.updated_at else None,
            "progress": project.progress
        }
        return self._enrich_project_stats(p_dict)

    def _enrich_project_stats(self, project: Dict) -> Dict:
        """Calculate and inject duration stats and overall progress"""
        start_date_str = project.get("start_date") or project.get("created_at", "")[:10]
        try:
            # Calendar Days
            start_date = date.fromisoformat(start_date_str)
            today = date.today()
            calendar_days = (today - start_date).days + 1
            if calendar_days < 0: calendar_days = 0 
            
            # Working Days
            working_days = self.wd_calculator.calculate_working_days(start_date_str, today.isoformat())
            
            # Progress Calculation
            progress_stats = {}
            total_project_percent = 0
            active_types = 0

            for type_key in ["software", "hardware"]:
                if type_key in project.get("types", []) and type_key in project.get("progress", {}):
                    # Calculate Type Progress
                    type_progress = project["progress"][type_key]
                    node_states = type_progress.get("node_states", {})
                    stages = type_progress.get("stages", [])
                    
                    # Use dynamic stage count from stages array
                    node_count = len(stages) if stages else self.NODE_COUNTS.get(type_key, 8)
                    total_node_percent = 0
                    
                    # Sum up percents from all stages
                    for stage in stages:
                        state = node_states.get(str(stage["id"]), {})
                        total_node_percent += state.get("percent", 0)
                    
                    # If no stages defined, fall back to old logic (for backward compatibility)
                    if not stages:
                        for i in range(1, node_count + 1):
                            state = node_states.get(str(i), {})
                            total_node_percent += state.get("percent", 0)
                    
                    # Average
                    type_percent = round(total_node_percent / node_count, 1) if node_count > 0 else 0
                    progress_stats[type_key] = type_percent
                    
                    # Accumulate for Total
                    total_project_percent += type_percent
                    active_types += 1
            
            # Global Average
            global_percent = round(total_project_percent / active_types, 1) if active_types > 0 else 0
            progress_stats["total"] = global_percent

            project["stats"] = {
                "calendar_days": calendar_days,
                "working_days": working_days,
                "start_date": start_date_str,
                "progress": progress_stats
            }
        except Exception as e:
            import traceback
            print(f"[ProjectService] Error calculating stats for project {project.get('name', 'unknown')}: {e}")
            traceback.print_exc()
            project["stats"] = { 
                "calendar_days": 0, 
                "working_days": 0, 
                "start_date": start_date_str if 'start_date_str' in dir() else None,
                "progress": { "total": 0 }
            }
        return project

    async def get_all_projects(self, db: AsyncSession, user_id: int, include_archived: bool = False) -> List[Dict]:
        query = select(Project).where(Project.user_id == user_id)
        
        result = await db.execute(query)
        projects = result.scalars().all()
        
        # Sort in memory or via DB (DB is better but let's match logic)
        # Assuming created_at is sortable
        # Sort descending
        sorted_projects = sorted(projects, key=lambda p: p.created_at or datetime.min, reverse=True)

        results = []
        for p in sorted_projects:
            if not include_archived and p.status == "Archived":
                continue
            results.append(self._project_to_dict(p))
            
        return results

    async def get_archived_projects(self, db: AsyncSession, user_id: int) -> List[Dict]:
        query = select(Project).where(
            Project.user_id == user_id, 
            Project.status == "Archived"
        ).order_by(Project.created_at.desc())
        
        result = await db.execute(query)
        projects = result.scalars().all()
        return [self._project_to_dict(p) for p in projects]

    async def delete_project(self, db: AsyncSession, project_id: str, delete_files: bool, user_id: int) -> bool:
        # Get project first
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return False

        if delete_files:
            # Hard Delete
            await db.delete(project)
            # Remove docs
            project_doc_dir = self.DOCUMENTS_DIR / project_id
            if project_doc_dir.exists():
                try:
                    shutil.rmtree(project_doc_dir)
                except Exception:
                    pass
        else:
            # Soft Delete (Archive)
            project.status = "Archived"
            
            # Clear all local mappings
            if project.progress:
                progress = copy.deepcopy(project.progress)
                changed = False
                for type_key, type_data in progress.items():
                    if "node_states" in type_data:
                        for node_id, node_state in type_data["node_states"].items():
                            if "mapped_paths" in node_state:
                                del node_state["mapped_paths"]
                                changed = True
                            if "mapped_path" in node_state:
                                del node_state["mapped_path"]
                                changed = True
                if changed:
                    project.progress = progress
                    flag_modified(project, "progress")
            
        await db.commit()
        return True

    async def get_project(self, db: AsyncSession, project_id: str, user_id: int) -> Optional[Dict]:
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return None
        return self._project_to_dict(project)
    
    async def _get_project_model(self, db: AsyncSession, project_id: str, user_id: int) -> Optional[Project]:
        query = select(Project).where(Project.id == project_id)
        # If user_id provided, enforce it. 
        # (Though technically ID is unique, enforcing user_id ensures isolation)
        if user_id is not None:
            query = query.where(Project.user_id == user_id)
            
        result = await db.execute(query)
        return result.scalar_one_or_none()

    async def create_project(self, db: AsyncSession, name: str, types: List[str], description: str = "", start_date: str = None, user_id: int = None) -> Dict:
        now = datetime.now()
        
        # Convert start_date string to datetime object (SQLite requires datetime objects)
        if start_date:
            try:
                final_start_date = datetime.fromisoformat(start_date)
            except ValueError:
                # Try parsing as date only
                final_start_date = datetime.strptime(start_date, "%Y-%m-%d")
        else:
            final_start_date = now
        
        new_project_id = str(uuid.uuid4())
        
        # Initial Progress Structure with default stages
        software_default_stages = [
            {"id": 1, "name": "项目启动"},
            {"id": 2, "name": "需求调研"},
            {"id": 3, "name": "系统设计"},
            {"id": 4, "name": "开发实施"},
            {"id": 5, "name": "系统测试"},
            {"id": 6, "name": "用户验收"},
            {"id": 7, "name": "上线试运行"},
            {"id": 8, "name": "项目验收"},
        ]
        hardware_default_stages = [
            {"id": 1, "name": "项目启动"},
            {"id": 2, "name": "设备采购"},
            {"id": 3, "name": "到货验收"},
            {"id": 4, "name": "安装实施"},
            {"id": 5, "name": "系统调试"},
            {"id": 6, "name": "联调测试"},
            {"id": 7, "name": "试运行"},
            {"id": 8, "name": "项目验收"},
        ]
        
        initial_progress = {
            "software": {
                "current_node": 0,
                "records": [],
                "node_states": {},
                "stages": software_default_stages
            },
            "hardware": {
                "current_node": 0,
                "records": [],
                "node_states": {},
                "stages": hardware_default_stages
            }
        }
        
        db_project = Project(
            id=new_project_id,
            user_id=user_id,
            name=name,
            description=description,
            types=types,
            start_date=final_start_date,
            status="In Progress",
            progress=initial_progress,
            created_at=now
        )
        
        db.add(db_project)
        await db.commit()
        await db.refresh(db_project)
        
        return self._project_to_dict(db_project)

    async def add_progress_record(self, db: AsyncSession, project_id: str, type_key: str, node_id: int, content: str, date: str, percent: int = 0, user_id: int = None) -> Optional[Dict]:
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return None
            
        # Deep copy progress dict to ensure SQLAlchemy tracks changes (JSON mutation)
        progress = copy.deepcopy(project.progress)
        
        if type_key not in progress:
            return None

        # Init node_states if missing
        if "node_states" not in progress[type_key]:
             progress[type_key]["node_states"] = {}

        # Add record
        record = {
            "id": str(uuid.uuid4()),
            "node_id": node_id,
            "date": date,
            "content": content,
            "percent": percent,
            "created_at": datetime.now().isoformat()
        }
        
        # Ensure records list exists
        if "records" not in progress[type_key]:
            progress[type_key]["records"] = []
            
        progress[type_key]["records"].append(record)
        
        # Update Node State (Percent)
        node_key = str(node_id)
        if node_key not in progress[type_key]["node_states"]:
            progress[type_key]["node_states"][node_key] = {}
            
        progress[type_key]["node_states"][node_key]["percent"] = percent
        
        # Track completion time
        if percent == 100:
             progress[type_key]["node_states"][node_key]["completed_at"] = date
        elif "completed_at" in progress[type_key]["node_states"][node_key] and percent < 100:
             del progress[type_key]["node_states"][node_key]["completed_at"]
        
        # Update current node logic
        current_max = progress[type_key].get("current_node", 0)
        if node_id > current_max:
             progress[type_key]["current_node"] = node_id
             
        # Re-assign to trigger update and flag as modified
        project.progress = progress
        flag_modified(project, "progress")
        
        await db.commit()
        await db.refresh(project)
        return self._project_to_dict(project)

    async def update_progress_record(self, db: AsyncSession, project_id: str, type_key: str, record_id: str, content: str, date: str, percent: int, user_id: int) -> Optional[Dict]:
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return None

        import logging
        logging.info(f"Updating record: {record_id} in {project_id}/{type_key}, percent: {percent}, date: {date}")

        progress = copy.deepcopy(project.progress)
        if type_key not in progress or "records" not in progress[type_key]:
            return None

        # Find and Update Record
        records = progress[type_key]["records"]
        target_record = None
        for rec in records:
            if rec.get("id") == record_id:
                target_record = rec
                break
        
        if not target_record:
            logging.warning("Record not found")
            return None

        # Update fields
        target_record["content"] = content
        target_record["date"] = date
        target_record["percent"] = percent
        
        # Note: We don't change node_id for now as it complicates things (need to move record, recalc old node stats etc.)
        node_id = target_record["node_id"]
        node_key = str(node_id)

        # Update Node State (Percent) - Logic: Take the MAX percent of all records for this node
        # This is safer than just overwriting with current record's percent, as there might be later records
        # But usually timeline is linear. Let's stick to: "Latest record defines the state" OR "Max percent"
        # Given the "update" nature, if I update a past record, I probably don't want to lower the node completion 
        # if a later record has higher completion.
        # However, the user might be correcting a mistake.
        # Simple Logic for now: The record being updated sets the state if it has the highest percent OR is the latest by date?
        # Actually, let's recalculate the node state based on all records for this node to be consistent.
        
        node_records = [r for r in records if r["node_id"] == node_id]
        
        # Sort by date, then created_at to find "latest" state logic? 
        # Or just max percent? usually progress is monotonic.
        # Let's use MAX percent for the node state.
        max_percent = 0
        for r in node_records:
            if r.get("percent", 0) > max_percent:
                max_percent = r.get("percent", 0)

        if "node_states" not in progress[type_key]:
             progress[type_key]["node_states"] = {}
        if node_key not in progress[type_key]["node_states"]:
            progress[type_key]["node_states"][node_key] = {}

        progress[type_key]["node_states"][node_key]["percent"] = max_percent
        
        # Handle completion time
        if max_percent == 100:
             # Find the date where it became 100? or just use current record date if it's 100?
             # Simplification: if max is 100, set completed_at to the date of the record that has 100 (earliest or latest?)
             # Let's use the date of the record we just updated if it is 100, or keep existing if not changed.
             if percent == 100:
                 progress[type_key]["node_states"][node_key]["completed_at"] = date
        elif "completed_at" in progress[type_key]["node_states"][node_key] and max_percent < 100:
             del progress[type_key]["node_states"][node_key]["completed_at"]
        
        project.progress = progress
        flag_modified(project, "progress")
        
        await db.commit()
        await db.refresh(project)
        return self._project_to_dict(project)

    async def delete_progress_record(self, db: AsyncSession, project_id: str, type_key: str, record_id: str, user_id: int) -> Optional[Dict]:
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return None

        progress = copy.deepcopy(project.progress)
        if type_key not in progress or "records" not in progress[type_key]:
            return None

        # Find and Remove Record
        records = progress[type_key]["records"]
        target_index = -1
        target_node_id = -1
        
        for i, rec in enumerate(records):
            if rec.get("id") == record_id:
                target_index = i
                target_node_id = rec.get("node_id")
                break
        
        if target_index == -1:
            return None
            
        del records[target_index]
        
        # Recalculate Node State
        if target_node_id != -1:
            node_key = str(target_node_id)
            node_records = [r for r in records if r["node_id"] == target_node_id]
            
            max_percent = 0
            for r in node_records:
                if r.get("percent", 0) > max_percent:
                    max_percent = r.get("percent", 0)
            
            if "node_states" in progress[type_key] and node_key in progress[type_key]["node_states"]:
                progress[type_key]["node_states"][node_key]["percent"] = max_percent
                
                # Update completed_at
                if max_percent < 100 and "completed_at" in progress[type_key]["node_states"][node_key]:
                    del progress[type_key]["node_states"][node_key]["completed_at"]
        
        project.progress = progress
        flag_modified(project, "progress")
        
        await db.commit()
        await db.refresh(project)
        return self._project_to_dict(project)

    async def upload_document(self, db: AsyncSession, project_id: str, file: Any, type_key: str = "project", node_id: int = 0, subfolder: str = "", user_id: int = None) -> Dict:
        # Verify ownership
        project = await self.get_project(db, project_id, user_id)
        if not project:
            raise Exception("Project not found or permission denied")

        import os
        target_type = type_key or "project"
        target_node = node_id if node_id is not None else 0

        actual_filename = os.path.basename(file.filename.replace('\\', '/'))
        safe_name = f"{int(datetime.now().timestamp())}_{actual_filename}"
        
        save_dir = self.DOCUMENTS_DIR / project_id / target_type / str(target_node)
        if subfolder:
            clean_subfolder = subfolder.replace('..', '').strip('/')
            save_dir = save_dir / clean_subfolder
        save_dir.mkdir(parents=True, exist_ok=True)
        
        file_path = save_dir / safe_name
        
        content = await file.read()
        with open(file_path, "wb") as f:
            f.write(content)
        
        web_path_parts = ["/api/static/documents", project_id, target_type, str(target_node)]
        if subfolder:
            web_path_parts.append(subfolder.replace('..', '').strip('/'))
        web_path_parts.append(safe_name)
            
        return {
            "id": str(uuid.uuid4()),
            "name": actual_filename,
            "path": "/".join(web_path_parts),
            "local_path": str(file_path),
            "size": len(content),
            "type": target_type,
            "node_id": target_node,
            "subfolder": subfolder,
            "uploaded_at": datetime.now().isoformat()
        }

    async def set_node_mapping(self, db: AsyncSession, project_id: str, paths: List[str], type_key: str = "project", node_id: int = 0, user_id: int = None, replace_mode: bool = False) -> bool:
        """Set local path mappings. Defaults to project-level (node 0) if not specified.
        
        Args:
            replace_mode: If True, replace existing mappings. If False (default), append to existing.
        """
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
             return False

        import os
        target_type = type_key or "project"
        target_node = node_id if node_id is not None else 0
        node_key = str(target_node)

        # Deep copy progress
        progress = copy.deepcopy(project.progress)

        # Init structure if needed
        if target_type not in progress:
             progress[target_type] = { "current_node": 0, "records": [], "node_states": {} }
        
        if "node_states" not in progress[target_type]:
             progress[target_type]["node_states"] = {}
             
        if node_key not in progress[target_type]["node_states"]:
             progress[target_type]["node_states"][node_key] = { "percent": 0 }

        node_state = progress[target_type]["node_states"][node_key]

        # If paths list is empty, clear the mapping
        if not paths:
            changed = False
            if "mapped_paths" in node_state:
                del node_state["mapped_paths"]
                changed = True
            if "mapped_path" in node_state:
                del node_state["mapped_path"]
                changed = True
            
            if changed:
                project.progress = progress
                flag_modified(project, "progress")
                await db.commit()
            return True

        # Validate paths exist
        valid_paths = []
        for p in paths:
            if os.path.exists(p):
                valid_paths.append(p)
                
        if not valid_paths:
             raise ValueError("No valid paths provided")

        # Determine final paths based on mode
        if replace_mode:
            # Replace mode: directly use valid_paths
            final_paths = valid_paths
        else:
            # Append mode: merge with existing paths (deduplicate)
            existing_paths = node_state.get("mapped_paths", [])
            # Also check legacy single path field
            if not existing_paths and "mapped_path" in node_state:
                existing_paths = [node_state["mapped_path"]]
            
            # Merge: existing + new, deduplicate by normalized path
            from pathlib import Path as PathLib
            seen = set()
            final_paths = []
            for p in existing_paths + valid_paths:
                normalized = str(PathLib(p).resolve())
                if normalized not in seen:
                    seen.add(normalized)
                    final_paths.append(p)
        
        # Store final mapping
        node_state["mapped_paths"] = final_paths
        if "mapped_path" in node_state:
            del node_state["mapped_path"]
        
        project.progress = progress
        flag_modified(project, "progress")
        await db.commit()
        return True

    async def get_documents(self, db: AsyncSession, project_id: str, type_key: str = None, node_id: int = None, subpath: str = "", all_nodes: bool = False, user_id: int = None) -> List[Dict]:
        """Get all documents for a project."""
        
        # Verify and Get Project (with progress data for mappings)
        project_data = await self.get_project(db, project_id, user_id)
        if not project_data:
             return []

        import os
        import urllib.parse
        from datetime import datetime
        
        result = []

        # Helper to get docs for a specific node
        async def _get_node_docs(t_key, n_id, current_subpath=""):
            node_res = []
            
            # 1. Get Uploaded Documents
            base_path = self.DOCUMENTS_DIR / project_id / t_key / str(n_id)
            if current_subpath:
                base_path = base_path / current_subpath

            if base_path.exists():
                try:
                    for item in base_path.iterdir():
                        if item.is_dir():
                             item_count = sum(1 for _ in item.rglob('*') if _.is_file())
                             node_res.append({
                                 "name": item.name,
                                 "is_folder": True,
                                 "type": t_key,
                                 "node_id": n_id,
                                 "subpath": f"{current_subpath}/{item.name}".strip('/'),
                                 "item_count": item_count,
                                 "uploaded_at": datetime.fromtimestamp(item.stat().st_mtime).isoformat()
                             })
                        elif item.is_file():
                             display_name = item.name.split('_', 1)[1] if '_' in item.name else item.name
                             node_res.append({
                                 "name": display_name,
                                 "real_name": item.name,
                                 "is_folder": False,
                                 "url": f"/api/static/documents/{project_id}/{t_key}/{n_id}/{current_subpath}/{item.name}".replace('//', '/'),
                                 "type": t_key,
                                 "node_id": n_id,
                                 "subpath": current_subpath,
                                 "size": item.stat().st_size,
                                 "uploaded_at": datetime.fromtimestamp(item.stat().st_mtime).isoformat()
                             })
                except Exception:
                    pass

            # 2. Get Local Mapped files
            node_state = project_data["progress"].get(t_key, {}).get("node_states", {}).get(str(n_id), {})
            mapped_paths = node_state.get("mapped_paths", [])
            if not mapped_paths and "mapped_path" in node_state:
                    mapped_paths = [node_state["mapped_path"]]
            
            for mapped_path in mapped_paths:
                if mapped_path and os.path.exists(mapped_path):
                    target_path = Path(mapped_path)
                    if target_path.is_file():
                        if not current_subpath:
                            file_abs_path = str(target_path.resolve())
                            encoded_path = urllib.parse.quote(file_abs_path)
                            node_res.append({
                                "name": target_path.name,
                                "real_name": target_path.name,
                                "is_folder": False,
                                "url": f"/api/projects/{project_id}/local-file?path={encoded_path}",
                                "type": t_key,
                                "node_id": n_id,
                                "subpath": "",
                                "size": target_path.stat().st_size,
                                "uploaded_at": datetime.fromtimestamp(target_path.stat().st_mtime).isoformat(),
                                "is_mapped": True,
                                "is_mapped_root": True,
                                "local_abs_path": file_abs_path
                            })
                    elif target_path.is_dir():
                        mapped_name = target_path.name
                        if not current_subpath:
                            item_count = sum(1 for _ in target_path.rglob('*') if _.is_file())
                            node_res.append({
                                "name": mapped_name,
                                "is_folder": True,
                                "type": t_key,
                                "node_id": n_id,
                                "subpath": mapped_name,
                                "item_count": item_count, 
                                "uploaded_at": datetime.fromtimestamp(target_path.stat().st_mtime).isoformat(),
                                "is_mapped": True,
                                "is_mapped_root": True,
                                "local_abs_path": str(target_path.absolute())
                            })
                        else:
                            is_inside = False
                            rel_path = ""
                            if current_subpath == mapped_name:
                                is_inside = True
                                rel_path = ""
                            elif current_subpath.startswith(mapped_name + "/"):
                                is_inside = True
                                rel_path = current_subpath[len(mapped_name)+1:]
                                
                            if is_inside:
                                target_local_dir = target_path
                                if rel_path:
                                    target_local_dir = target_local_dir / rel_path
                                if target_local_dir.exists() and target_local_dir.is_dir():
                                    try:
                                        for item in target_local_dir.iterdir():
                                            if item.is_dir():
                                                sub_count = sum(1 for _ in item.rglob('*') if _.is_file())
                                                node_res.append({
                                                    "name": item.name,
                                                    "is_folder": True,
                                                    "type": t_key,
                                                    "node_id": n_id,
                                                    "subpath": f"{current_subpath}/{item.name}".strip('/'),
                                                    "item_count": sub_count, 
                                                    "uploaded_at": datetime.fromtimestamp(item.stat().st_mtime).isoformat(),
                                                    "is_mapped": True
                                                })
                                            elif item.is_file():
                                                file_abs_path = str(item.resolve())
                                                encoded_path = urllib.parse.quote(file_abs_path)
                                                node_res.append({
                                                    "name": item.name,
                                                    "real_name": item.name,
                                                    "is_folder": False,
                                                    "url": f"/api/projects/{project_id}/local-file?path={encoded_path}",
                                                    "type": t_key,
                                                    "node_id": n_id,
                                                    "subpath": current_subpath,
                                                    "size": item.stat().st_size,
                                                    "uploaded_at": datetime.fromtimestamp(item.stat().st_mtime).isoformat(),
                                                    "is_mapped": True,
                                                    "local_abs_path": file_abs_path
                                                })
                                    except PermissionError:
                                        pass
            return node_res

        # Main Fetch Logic
        # Robust Collection Strategy from FS and JSON Progress
        targets = set()
        
        # A. From FS
        proj_root = self.DOCUMENTS_DIR / project_id
        if type_key:
             # Just specific type
             pass # FS iteration for specific type implemented inside loop below if node not provided
        else:
            if proj_root.exists():
                for t_dir in proj_root.iterdir():
                    if t_dir.is_dir():
                        for n_dir in t_dir.iterdir():
                            if n_dir.is_dir() and n_dir.name.isdigit():
                                targets.add((t_dir.name, int(n_dir.name)))

        # B. From JSON (Mappings)
        if type_key:
             node_states = project_data["progress"].get(type_key, {}).get("node_states", {})
             for n_id_str in node_states:
                  # Support negative node_id (e.g., -1 for "other documents")
                  try:
                       targets.add((type_key, int(n_id_str)))
                  except ValueError:
                       pass
        else:
            for t_key, t_data in project_data.get("progress", {}).items():
                for n_id_str in t_data.get("node_states", {}):
                     try:
                         targets.add((t_key, int(n_id_str)))
                     except ValueError:
                         pass
        
        # C. Filter if params provided
        final_list = []
        if type_key and node_id is not None:
             final_list.extend(await _get_node_docs(type_key, node_id, subpath))
        elif type_key:
             # All nodes for type
             for t, n in targets:
                  if t == type_key:
                       final_list.extend(await _get_node_docs(t, n, subpath))
        else:
             # All types, all nodes
             for t, n in targets:
                 final_list.extend(await _get_node_docs(t, n, subpath))

        # Sort: folders first, then files
        final_list.sort(key=lambda x: (not x['is_folder'], x['uploaded_at']), reverse=True)
        return final_list

    async def delete_document(self, db: AsyncSession, project_id: str, type_key: str, node_id: int, filename: str, subpath: str = "", path_to_unmap: str = None, user_id: int = None) -> bool:
        """Delete a document from the filesystem with retry for Windows file locking"""
        import logging
        import time
        
        if path_to_unmap:
            return await self._unmap_document(db, project_id, type_key, node_id, path_to_unmap, user_id)

        # Logical delete for uploaded file
        subpath = subpath.strip() if subpath else ""
        if subpath:
            file_path = self.DOCUMENTS_DIR / project_id / type_key / str(node_id) / subpath / filename
        else:
            file_path = self.DOCUMENTS_DIR / project_id / type_key / str(node_id) / filename
        
        if not file_path.exists():
             # Try unmap by filename approach
             return await self._unmap_by_filename(db, project_id, type_key, node_id, filename, user_id)
            
        if not file_path.is_file():
            return False
            
        # Verify ownership before deleting
        project = await self.get_project(db, project_id, user_id)
        if not project:
             return False

        # Retry logic for Windows file locking
        max_retries = 5
        for attempt in range(max_retries):
            try:
                file_path.unlink()
                return True
            except PermissionError:
                time.sleep(0.5)
            except Exception:
                return False
        return False

    async def _unmap_document(self, db: AsyncSession, project_id: str, type_key: str, node_id: int, path_to_unmap: str, user_id: int) -> bool:
         # Check project exists/owned
         project = await self._get_project_model(db, project_id, user_id)
         if not project: return False
         
         node_state = project.progress.get(type_key, {}).get("node_states", {}).get(str(node_id), {})
         mapped_paths = node_state.get("mapped_paths", [])
         
         target_path = str(Path(path_to_unmap).resolve())
         new_paths = [p for p in mapped_paths if str(Path(p).resolve()) != target_path]
         
         if len(new_paths) < len(mapped_paths):
              return await self.set_node_mapping(db, project_id, new_paths, type_key, node_id, user_id, replace_mode=True)
         return False

    async def _unmap_by_filename(self, db: AsyncSession, project_id: str, type_key: str, node_id: int, filename: str, user_id: int) -> bool:
         project = await self._get_project_model(db, project_id, user_id)
         if not project: return False
         
         node_state = project.progress.get(type_key, {}).get("node_states", {}).get(str(node_id), {})
         mapped_paths = node_state.get("mapped_paths", [])
         
         import os
         target_index = -1
         for i, p in enumerate(mapped_paths):
             if os.path.basename(p) == filename:
                 target_index = i
                 break
         
         if target_index != -1:
             mapped_paths.pop(target_index)
             return await self.set_node_mapping(db, project_id, mapped_paths, type_key, node_id, user_id, replace_mode=True)
         return False

    # ========== Stage Management Methods ==========
    
    async def get_stages(self, db: AsyncSession, project_id: str, type_key: str, user_id: int) -> List[Dict]:
        """Get all stages for a project type"""
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return []
        return project.progress.get(type_key, {}).get("stages", [])
    
    async def add_stage(self, db: AsyncSession, project_id: str, type_key: str, stage_name: str, user_id: int) -> Dict:
        """Add a new stage to the project"""
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return {"success": False, "error": "Project not found"}
        
        progress = dict(project.progress)
        if type_key not in progress:
            progress[type_key] = {"current_node": 0, "records": [], "node_states": {}, "stages": []}
        
        if "stages" not in progress[type_key]:
            progress[type_key]["stages"] = []
        
        stages = progress[type_key]["stages"]
        
        # Generate new ID
        max_id = max([s["id"] for s in stages], default=0)
        new_stage = {"id": max_id + 1, "name": stage_name}
        stages.append(new_stage)
        
        project.progress = progress
        flag_modified(project, "progress")
        await db.commit()
        
        return {"success": True, "stage": new_stage}
    
    async def update_stage(self, db: AsyncSession, project_id: str, type_key: str, stage_id: int, new_name: str, user_id: int) -> Dict:
        """Update a stage name"""
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return {"success": False, "error": "Project not found"}
        
        progress = dict(project.progress)
        stages = progress.get(type_key, {}).get("stages", [])
        
        for stage in stages:
            if stage["id"] == stage_id:
                stage["name"] = new_name
                project.progress = progress
                flag_modified(project, "progress")
                await db.commit()
                return {"success": True, "stage": stage}
        
        return {"success": False, "error": "Stage not found"}
    
    async def get_stage_doc_count(self, db: AsyncSession, project_id: str, type_key: str, stage_id: int, user_id: int) -> Dict:
        """Get document count for a stage (both uploaded and mapped)"""
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return {"uploaded": 0, "mapped": 0}
        
        # Count uploaded files
        upload_dir = self.DOCUMENTS_DIR / project_id / type_key / str(stage_id)
        uploaded_count = 0
        if upload_dir.exists():
            uploaded_count = len([f for f in upload_dir.iterdir() if f.is_file()])
        
        # Count mapped files
        node_state = project.progress.get(type_key, {}).get("node_states", {}).get(str(stage_id), {})
        mapped_paths = node_state.get("mapped_paths", [])
        mapped_count = len(mapped_paths)
        
        return {"uploaded": uploaded_count, "mapped": mapped_count}
    
    async def delete_stage(self, db: AsyncSession, project_id: str, type_key: str, stage_id: int, user_id: int) -> Dict:
        """Delete a stage and its associated documents"""
        project = await self._get_project_model(db, project_id, user_id)
        if not project:
            return {"success": False, "error": "Project not found"}
        
        progress = dict(project.progress)
        stages = progress.get(type_key, {}).get("stages", [])
        
        # Find and remove stage
        stage_index = -1
        for i, stage in enumerate(stages):
            if stage["id"] == stage_id:
                stage_index = i
                break
        
        if stage_index == -1:
            return {"success": False, "error": "Stage not found"}
        
        # Remove stage from list
        removed_stage = stages.pop(stage_index)
        
        # Delete uploaded files
        import shutil
        upload_dir = self.DOCUMENTS_DIR / project_id / type_key / str(stage_id)
        if upload_dir.exists():
            shutil.rmtree(upload_dir)
        
        # Clear mapped paths from node_states
        node_states = progress.get(type_key, {}).get("node_states", {})
        if str(stage_id) in node_states:
            del node_states[str(stage_id)]
        
        project.progress = progress
        flag_modified(project, "progress")
        await db.commit()
        
        return {"success": True, "deleted_stage": removed_stage}
