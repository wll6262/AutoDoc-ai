from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from typing import List, Optional
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from app.services.project_service import ProjectService
from app.core import security
from app.api import deps
from app.models.user import User

router = APIRouter()
service = ProjectService()

class CreateProjectRequest(BaseModel):
    name: str
    types: List[str]
    description: str = ""
    start_date: Optional[str] = None

class DeleteProjectRequest(BaseModel):
    password: str
    delete_files: bool = False

class AddRecordRequest(BaseModel):
    type: str # 'software' | 'hardware'
    node_id: int
    content: str
    date: str
    percent: int = 0

class SetMappingRequest(BaseModel):
    type: Optional[str] = "project"
    node_id: Optional[int] = 0
    paths: List[str]

class AddStageRequest(BaseModel):
    type: str
    name: str

class UpdateStageRequest(BaseModel):
    type: str
    name: str

@router.get("")
async def list_projects(
    archived: bool = False,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    if archived:
        return await service.get_archived_projects(db, current_user.id)
    return await service.get_all_projects(db, current_user.id)

@router.post("")
async def create_project(
    req: CreateProjectRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    try:
        return await service.create_project(db, req.name, req.types, req.description, req.start_date, current_user.id)
    except Exception as e:
        import traceback
        with open("create_project_error.log", "w") as f:
            f.write(traceback.format_exc())
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/{project_id}/delete")
async def delete_project(
    project_id: str, 
    req: DeleteProjectRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    # Verify password
    if not security.verify_password(req.password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Password incorrect")
        
    result = await service.delete_project(db, project_id, req.delete_files, current_user.id)
    if not result:
        raise HTTPException(status_code=404, detail="Project not found or permission denied")
        
    return {"message": "Project deleted successfully"}

@router.get("/{project_id}")
async def get_project(
    project_id: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    project = await service.get_project(db, project_id, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project

    return project

@router.put("/{project_id}/record/{record_id}")
async def update_progress_record(
    project_id: str,
    record_id: str,
    req: AddRecordRequest, # Reusing AddRecordRequest as fields are same
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    project = await service.update_progress_record(db, project_id, req.type, record_id, req.content, req.date, req.percent, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project or record not found")
    return project

@router.delete("/{project_id}/record/{record_id}")
async def delete_progress_record(
    project_id: str,
    record_id: str,
    type: str, # passed as query param
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    project = await service.delete_progress_record(db, project_id, type, record_id, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project or record not found")
    return project

@router.post("/{project_id}/record")
async def add_progress_record(
    project_id: str, 
    req: AddRecordRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    project = await service.add_progress_record(db, project_id, req.type, req.node_id, req.content, req.date, req.percent, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found or type invalid")
    return project

@router.post("/{project_id}/documents/upload")
async def upload_document(
    project_id: str,
    file: UploadFile = File(...),
    type: str = Form("project"),
    node_id: int = Form(0),
    subfolder: str = Form(None),
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    import logging
    logging.info(f"Upload request: project={project_id}, type={type}, node={node_id}, subfolder={subfolder}, filename={file.filename}")
    try:
        doc = await service.upload_document(db, project_id, file, type, node_id, subfolder or "", current_user.id)
        return doc
    except Exception as e:
        logging.exception(f"Upload failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{project_id}/documents")
async def list_documents(
    project_id: str,
    type: str = None,
    node_id: int = None,
    subpath: str = "",
    all_nodes: bool = False,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """List documents and folders. Supports path navigation."""
    import logging
    try:
        return await service.get_documents(db, project_id, type, node_id, subpath, all_nodes, current_user.id)
    except Exception as e:
        logging.exception(f"Error in get_documents: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/{project_id}/documents")
async def delete_document(
    project_id: str,
    type: str,
    node_id: int,
    filename: str,
    subpath: str = "",
    path: str = None,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Delete a document by its type, node_id, subpath, and filename"""
    result = await service.delete_document(db, project_id, type, node_id, filename, subpath, path_to_unmap=path, user_id=current_user.id)
    if not result:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"message": "Document deleted successfully"}

@router.delete("/{project_id}/folders")
async def delete_folder(
    project_id: str,
    type: str,
    node_id: int,
    subpath: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Delete a folder and all its contents"""
    # Verify ownership
    project = await service.get_project(db, project_id, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found or permission denied")

    import shutil
    folder_path = service.DOCUMENTS_DIR / project_id / type / str(node_id) / subpath
    
    if folder_path.exists() and folder_path.is_dir():
        try:
            shutil.rmtree(folder_path)
            return {"message": "Folder deleted successfully"}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to delete folder: {str(e)}")
    raise HTTPException(status_code=404, detail="Folder not found")

@router.post("/{project_id}/documents/open")
async def open_document(
    project_id: str,
    type: str,
    node_id: int,
    filename: str,
    path: str = None,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Open a document with the system's default application (localhost only)"""
    # Verify ownership
    project = await service.get_project(db, project_id, current_user.id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found or permission denied")

    import os
    import subprocess
    import platform
    from pathlib import Path
    
    # 1. Determine the path to open
    target_path = None
    
    if path:
        # If absolute path is provided (for mapped files), use it directly
        target_path = Path(path)
    else:
        # Fallback to uploaded file path construction
        target_path = service.DOCUMENTS_DIR / project_id / type / str(node_id) / filename
    
    if not target_path.exists():
        raise HTTPException(status_code=404, detail=f"File not found: {target_path}")
    
    try:
        abs_path = str(target_path.absolute())
        system = platform.system()
        
        if system == 'Windows':
            os.startfile(abs_path)
        elif system == 'Darwin':  # macOS
            subprocess.run(['open', abs_path])
        else:  # Linux
            subprocess.run(['xdg-open', abs_path])
            
        return {"message": "File opened successfully", "path": abs_path}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to open file: {str(e)}")

@router.get("/{project_id}/documents/preview")
async def preview_document(
    project_id: str,
    type: str,
    node_id: int,
    filename: str,
    subpath: str = ""
):
    """Serve a document for inline preview with correct Content-Type"""
    from fastapi.responses import FileResponse
    import logging
    
    logging.info(f"Preview request: project={project_id}, type={type}, node={node_id}, filename={filename}, subpath={subpath}")
    
    try:
        # Build file path
        if subpath and subpath.strip():
            file_path = service.DOCUMENTS_DIR / project_id / type / str(node_id) / subpath.strip('/') / filename
        else:
            file_path = service.DOCUMENTS_DIR / project_id / type / str(node_id) / filename
        
        logging.info(f"File path: {file_path}")
        
        if not file_path.exists():
            logging.warning(f"File not found: {file_path}")
            raise HTTPException(status_code=404, detail=f"Document not found: {file_path}")
        
        # Get original filename (without timestamp prefix)
        original_name = filename.split('_', 1)[1] if '_' in filename else filename
        ext = original_name.split('.')[-1].lower() if '.' in original_name else ''
        
        # Explicit mime types for common formats
        mime_map = {
            'pdf': 'application/pdf',
            'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'xls': 'application/vnd.ms-excel',
            'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'doc': 'application/msword',
            'png': 'image/png',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'gif': 'image/gif',
            'webp': 'image/webp',
            'mp4': 'video/mp4',
            'webm': 'video/webm'
        }
        mime_type = mime_map.get(ext, 'application/octet-stream')
        
        # Read file content and return as StreamingResponse to avoid file locking
        from fastapi.responses import Response
        with open(str(file_path.absolute()), 'rb') as f:
            content = f.read()
        
        return Response(
            content=content,
            media_type=mime_type,
            headers={
                "Content-Length": str(len(content))
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        logging.exception(f"Preview failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/{project_id}/mapping")
async def set_node_mapping(
    project_id: str, 
    req: SetMappingRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    try:
        success = await service.set_node_mapping(db, project_id, req.paths, req.type, req.node_id, current_user.id)
        if not success:
            raise HTTPException(status_code=404, detail="Project not found")
        return {"message": "Mapping set successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{project_id}/local-file")
async def serve_local_file(project_id: str, path: str):
    """Serve a local file from an absolute path (if mapped)"""
    import os
    from fastapi.responses import Response
    
    # Decoded path comes from query param
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found")
        
    # Get mime type
    filename = os.path.basename(path)
    original_name = filename.split('_', 1)[1] if '_' in filename else filename
    ext = original_name.split('.')[-1].lower() if '.' in original_name else ''
    
    mime_map = {
        'pdf': 'application/pdf',
        'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'xls': 'application/vnd.ms-excel',
        'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'doc': 'application/msword',
        'png': 'image/png',
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'mp4': 'video/mp4',
        'webm': 'video/webm'
    }
    mime_type = mime_map.get(ext, 'application/octet-stream')
    
    # Read file content
    try:
        with open(path, 'rb') as f:
            content = f.read()
            
        return Response(
            content=content,
            media_type=mime_type,
            headers={
                "Content-Length": str(len(content))
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading file: {str(e)}")

@router.post("/system/pick-folder")
async def pick_folder():
    """Open a native folder picker dialog on the server (localhost only)"""
    import tkinter as tk
    from tkinter import filedialog
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    
    def _open_dialog():
        try:
            root = tk.Tk()
            root.withdraw()  # Hide the main window
            root.attributes('-topmost', True)  # Make dialog appear on top
            root.lift()  # Bring to front
            root.focus_force()  # Force focus
            root.update()  # Process pending events
            folder_path = filedialog.askdirectory(parent=root)
            root.destroy()
            return folder_path
        except Exception:
            return None

    # Run in a separate thread to avoid blocking the async event loop
    loop = asyncio.get_event_loop()
    with ThreadPoolExecutor() as pool:
        path = await loop.run_in_executor(pool, _open_dialog)
        
    if not path:
        return {"path": ""}
        
    return {"path": path.replace('/', '\\')} # Normalize path for Windows

@router.post("/system/pick-files")
async def pick_files():
    """Open a native file picker dialog on the server (localhost only)"""
    import tkinter as tk
    from tkinter import filedialog
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    
    def _open_dialog():
        try:
            root = tk.Tk()
            root.withdraw()  # Hide the main window
            root.attributes('-topmost', True)  # Make dialog appear on top
            root.lift()  # Bring to front
            root.focus_force()  # Force focus
            root.update()  # Process pending events
            file_paths = filedialog.askopenfilenames(parent=root)
            root.destroy()
            return list(file_paths)
        except Exception:
            return []

    # Run in a separate thread to avoid blocking the async event loop
    loop = asyncio.get_event_loop()
    with ThreadPoolExecutor() as pool:
        paths = await loop.run_in_executor(pool, _open_dialog)
        
    if not paths:
        return {"paths": []}
        
    # Normalize paths for Windows
    cleaned_paths = [p.replace('/', '\\') for p in paths]
    return {"paths": cleaned_paths}

@router.get("/books/local")
async def get_local_book(path: str):
    """Serve a local book file for reading in browser"""
    import os
    from fastapi.responses import FileResponse
    
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found")
    
    # Get file extension for mime type
    ext = os.path.splitext(path)[1].lower()
    mime_types = {
        '.pdf': 'application/pdf',
        '.epub': 'application/epub+zip',
        '.txt': 'text/plain; charset=utf-8',
        '.md': 'text/plain; charset=utf-8',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    }
    
    mime_type = mime_types.get(ext, 'application/octet-stream')
    
    return FileResponse(
        path,
        media_type=mime_type,
        filename=os.path.basename(path)
    )

@router.post("/books/pick-files")
async def pick_book_files():
    """Open a native file picker dialog for selecting book files"""
    import tkinter as tk
    from tkinter import filedialog
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    
    BOOK_FILETYPES = [
        ("电子书籍", "*.pdf *.epub *.txt *.md *.docx"),
        ("PDF 文件", "*.pdf"),
        ("EPUB 电子书", "*.epub"),
        ("文本文件", "*.txt *.md"),
        ("Word 文档", "*.docx"),
        ("所有文件", "*.*")
    ]
    
    def _open_dialog():
        try:
            root = tk.Tk()
            root.withdraw()  # Hide the main window
            root.attributes('-topmost', True)  # Make dialog appear on top
            root.lift()  # Bring to front
            root.focus_force()  # Force focus
            root.update()  # Process pending events
            file_paths = filedialog.askopenfilenames(
                parent=root,
                title="选择书籍文件",
                filetypes=BOOK_FILETYPES
            )
            root.destroy()
            return list(file_paths)
        except Exception:
            return []

    loop = asyncio.get_event_loop()
    with ThreadPoolExecutor() as pool:
        paths = await loop.run_in_executor(pool, _open_dialog)
        
    if not paths:
        return {"paths": []}
        
    cleaned_paths = [p.replace('/', '\\') for p in paths]
    return {"paths": cleaned_paths}

# ========== Stage Management Endpoints ==========

@router.get("/{project_id}/stages")
async def get_stages(
    project_id: str,
    type: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Get all stages for a project type"""
    stages = await service.get_stages(db, project_id, type, current_user.id)
    return {"stages": stages}

@router.post("/{project_id}/stages")
async def add_stage(
    project_id: str,
    req: AddStageRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Add a new stage to the project"""
    result = await service.add_stage(db, project_id, req.type, req.name, current_user.id)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("error", "Failed to add stage"))
    return result

@router.put("/{project_id}/stages/{stage_id}")
async def update_stage(
    project_id: str,
    stage_id: int,
    req: UpdateStageRequest,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Update a stage name"""
    result = await service.update_stage(db, project_id, req.type, stage_id, req.name, current_user.id)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("error", "Failed to update stage"))
    return result

@router.get("/{project_id}/stages/{stage_id}/doc-count")
async def get_stage_doc_count(
    project_id: str,
    stage_id: int,
    type: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Get document count for a stage"""
    return await service.get_stage_doc_count(db, project_id, type, stage_id, current_user.id)

@router.delete("/{project_id}/stages/{stage_id}")
async def delete_stage(
    project_id: str,
    stage_id: int,
    type: str,
    current_user: User = Depends(deps.get_current_user),
    db: AsyncSession = Depends(deps.get_db)
):
    """Delete a stage and its associated documents"""
    result = await service.delete_stage(db, project_id, type, stage_id, current_user.id)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("error", "Failed to delete stage"))
    return result
