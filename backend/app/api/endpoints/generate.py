from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from pathlib import Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.task_manager import TaskManager
from app.core.database import get_db, async_session_maker
from app.api import deps

router = APIRouter()

class GenerateRequest(BaseModel):
    """文档生成请求"""
    project_id: int
    template_id: int
    phases: List[dict]
    style_mapping: Optional[dict] = None
    selected_files: Optional[List[str]] = None
    output_dir: Optional[str] = None
    context_file_path: Optional[str] = None
    output_format: str = "docx" # "docx" or "pdf"
    custom_prompt: Optional[str] = None
    orientation: str = "portrait" # "portrait" or "landscape"

@router.post("/upload-context")
async def upload_context(file: UploadFile = File(...)):
    """上传投标文件作为项目上下文"""
    try:
        # Save to uploads/context
        upload_dir = Path("uploads/context")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        import time
        safe_name = f"{int(time.time())}_{file.filename}"
        file_path = upload_dir / safe_name
        
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
            
        return {"context_file_path": str(file_path.absolute())}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to upload context file: {e}")

class GenerateResponse(BaseModel):
    task_id: str
    status: str
    message: str

@router.post("", response_model=GenerateResponse)
async def generate_documents(
    request: GenerateRequest,
    background_tasks: BackgroundTasks,
    current_user = Depends(deps.get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """触发文档生成任务"""
    tm = TaskManager(db)
    task_id = await tm.create_task(
        project_name=f"Project_{request.project_id}",
        phases=request.phases
    )
    
    # 启动后台处理
    background_tasks.add_task(
        _perform_generation_task,
        task_id=task_id,
        request=request
    )
    
    return GenerateResponse(
        task_id=task_id,
        status="queued",
        message="文档生成任务已开始"
    )

async def _perform_generation_task(task_id: str, request: GenerateRequest):
    """后台生成任务实现"""
    # 在后台任务中手动创建 DB 会话及其上下文
    from app.services.llm_engine import LLMEngine
    from app.services.generator_core import GeneratorCore
    
    # 获取配置 (同之前逻辑)
    config = _get_llm_config()
    
    async with async_session_maker() as db:
        tm = TaskManager(db)
        
        
        # Determine output path
        if request.output_dir and request.output_dir.strip():
            base = Path(request.output_dir.strip())
        else:
            base = Path("outputs")
            
        output_base = base / task_id
        
        await tm.update_status(task_id, "processing", 0, {"output_dir": str(output_base)})
        await tm.log(task_id, "正在初始化生成引擎...")
        
        try:
            api_key = config["LLM_API_KEY"]
            if not api_key:
                raise ValueError("未配置 API Key")
                
            llm = LLMEngine(
                api_key=api_key,
                provider=config["LLM_PROVIDER"],
                base_url=config["LLM_BASE_URL"],
                model=config["LLM_MODEL"]
            )
            
            await tm.log(task_id, "生成项目核心摘要...")
            
            # Context Processing
            context_summary = "项目资料缺失，使用通用模板生成"
            try:
                if request.context_file_path and Path(request.context_file_path).exists():
                    await tm.log(task_id, f"正在解析投标文件: {Path(request.context_file_path).name}")
                    
                    # Extract text from the docx using python-docx directly
                    from docx import Document
                    import io
                    
                    # python-docx requires a file-like object or path.
                    # Since we have the path, we can pass it directly.
                    # HOWEVER, sometimes there are permission locks on Windows if recently written?
                    # Let's read bytes first and pass BytesIO to be safe/consistent.
                    
                    with open(request.context_file_path, "rb") as f:
                        file_bytes = f.read()
                    
                    doc = Document(io.BytesIO(file_bytes))
                    full_text = "\n".join([p.text for p in doc.paragraphs])
                    
                    if len(full_text) > 500:
                        await tm.log(task_id, "正在生成项目核心摘要...")
                        context_summary = await llm.summarize_project_context(full_text)
                        await tm.log(task_id, "摘要生成完毕")
                    else:
                        await tm.log(task_id, "警告: 投标文件内容过少，使用原始内容")
                        context_summary = full_text
                else:
                    await tm.log(task_id, "未提供有效投标文件，使用默认上下文")
                    
                
            except Exception as e:
                import traceback
                traceback.print_exc()
                await tm.log(task_id, f"解析投标文件失败: {e}")

            await tm.log(task_id, "摘要生成完毕")
            
            # Load global style mapping if not provided or empty
            style_map = request.style_mapping
            if not style_map:
                try:
                    import json
                    mapping_path = Path("uploads/style_templates/style_mapping.json")
                    if mapping_path.exists():
                        with open(mapping_path, "r", encoding='utf-8') as f:
                            style_map = json.load(f)
                        await tm.log(task_id, "已加载全局样式映射配置")
                    else:
                        await tm.log(task_id, "未找到自定义样式映射，使用默认配置")
                except Exception as e:
                    print(f"Failed to load global mapping: {e}")
            
            generator = GeneratorCore(
                llm_engine=llm,
                style_map=style_map,
                log_callback=lambda msg: print(f"Generator Log: {msg}") 
            )
            
            # Start Generation Phases
            total_files = sum(len(p.get('files', [])) for p in request.phases)
            processed_files = 0
            
            output_base.mkdir(parents=True, exist_ok=True)
            
            for phase in request.phases:
                phase_name = phase.get('name', '未命名阶段')
                await tm.log(task_id, f"进入阶段: {phase_name}")
                
                phase_dir = output_base / phase_name
                phase_dir.mkdir(exist_ok=True)
                
                for file_name in phase.get('files', []):
                    await tm.log(task_id, f"开始生成文件: {file_name}")
                    output_path = phase_dir / file_name
                    
                    # 使用保存的样式模板
                    style_template_path = Path("uploads/style_templates/current_style_template.docx")
                    template_to_use = style_template_path if style_template_path.exists() else None
                    
                    try:
                        await generator.generate_document(
                            template_path=template_to_use,
                            output_path=output_path,
                            section_name=file_name.replace('.docx', ''),
                            project_context=context_summary,
                            project_name=f"Project_{request.project_id}",
                            phase_info=phase,
                            output_format=request.output_format,
                            custom_prompt=request.custom_prompt,
                            orientation=request.orientation
                        )
                        
                        # Adjust file extension for logging/tracking if it changed
                        final_filename = file_name
                        if request.output_format == "pdf":
                            final_filename = str(Path(file_name).with_suffix('.pdf'))
                        
                        await tm.add_file(task_id, str(output_path.with_name(final_filename)))
                        processed_files += 1
                        progress = int((processed_files / total_files) * 100)
                        await tm.update_status(task_id, "processing", progress)
                        await tm.log(task_id, f"文件生成成功: {file_name}")
                    except Exception as e:
                        # Catch fatal errors during generation
                        err_msg = str(e)
                        import openai
                        if isinstance(e, openai.AuthenticationError):
                            err_msg = "API Key 无效或已过期，请检查配置"
                        elif isinstance(e, openai.RateLimitError):
                            err_msg = "API 调用频率受限或额度已耗尽 (Quota Exceeded)"
                        elif isinstance(e, openai.BadRequestError):
                            err_msg = "请求格式错误 (400 Bad Request)"
                        elif "insufficient_quota" in err_msg.lower():
                            err_msg = "账户余额不足 (Insufficient Quota)"
                        
                        await tm.log(task_id, f"严重错误: {err_msg}")
                        raise HTTPException(status_code=500, detail=err_msg)  # This will likely be caught by outer block
            
            await tm.update_status(task_id, "completed", 100)
            await tm.log(task_id, "所有文档生成完成！")
            
        except Exception as e:
            await tm.update_status(task_id, "failed")
            
            # Refine error message for top-level catch
            err_msg = str(e)
            if "AuthenticationError" in err_msg or "API Key" in err_msg:
                err_msg = "API Key 配置错误，请检查设置"
            elif "RateLimitError" in err_msg or "Quota" in err_msg:
                err_msg = "API 额度已耗尽或调用受限"
                
            await tm.log(task_id, f"任务终止: {err_msg}")
            print(f"Task Failed: {e}")

from fastapi.responses import FileResponse
from app.services.generator_core import MarkdownToDocxRenderer

class RawGenerateRequest(BaseModel):
    content: str
    output_format: str = "docx" # "docx" | "pdf"
    orientation: str = "portrait" # "portrait" | "landscape"

@router.post("/raw")
async def generate_raw_document(request: RawGenerateRequest):
    """
    Directly generate a Word or PDF document from provided Markdown content.
    Uses the currently active style template for Word.
    """
    try:
        # Determine format
        is_pdf = request.output_format.lower() == "pdf"
        
        # Temporary output setup
        output_dir = Path("outputs/temp")
        output_dir.mkdir(parents=True, exist_ok=True)
        import time
        timestamp = int(time.time())
        
        if is_pdf:
            filename = f"exported_doc_{timestamp}.pdf"
            output_path = output_dir / filename
            
            from app.services.pdf_renderer import PDFRenderer
            renderer = PDFRenderer(output_dir=output_path.parent, orientation=request.orientation)
            renderer.render(request.content, output_path)
            
            media_type = 'application/pdf'
            
        else:
            filename = f"exported_doc_{timestamp}.docx"
            output_path = output_dir / filename
            
            # Load template path
            template_path = Path("uploads/style_templates/current_style_template.docx").absolute()
            if not template_path.exists():
                template_path = None
                
            # Initialize renderer (it initializes its own style map)
            renderer = MarkdownToDocxRenderer(
                style_map=None, 
                template_path=str(template_path) if template_path else None
            ) 
            
            # Render
            doc = renderer.render(request.content)
            doc.save(str(output_path))
            
            media_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        
        return FileResponse(
            path=output_path, 
            filename=filename, 
            media_type=media_type
        )
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(e)}")

@router.get("/status/{task_id}")
async def get_generation_status(task_id: str, db: AsyncSession = Depends(get_db)):
    tm = TaskManager(db)
    task = await tm.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Manual serialization
    res = {
        "id": task.id,
        "status": task.status,
        "progress": 0,
        "logs": task.logs,
        "generated_files": [],
        "phases": []
    }
    if task.result:
        res.update(task.result) # Mixin result fields (progress, phases, project_name)
    
    return res

@router.get("/list")
async def list_tasks(db: AsyncSession = Depends(get_db)):
    # TaskManager currently doesn't implement get_all_tasks with DB queries yet.
    # But we can implement it or just skip list for now.
    # Let's verify if TaskManager has get_all_tasks? 
    # In my previous edit I removed it.
    # I should add it back or implement query here.
    from sqlalchemy import select
    from app.models.task import Task
    
    result = await db.execute(select(Task).order_by(Task.created_at.desc()))
    tasks = result.scalars().all()
    
    output = []
    for t in tasks:
        item = {
            "id": t.id,
            "status": t.status,
            "created_at": t.created_at.isoformat(),
        }
        if t.result:
            item["project_name"] = t.result.get("project_name", "Unknown")
            item["progress"] = t.result.get("progress", 0)
        output.append(item)
    return output

@router.post("/cancel/{task_id}")
async def cancel_task(task_id: str, db: AsyncSession = Depends(get_db)):
    """取消任务并清理资源"""
    tm = TaskManager(db)
    task = await tm.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Update status
    await tm.update_status(task_id, "cancelled")
    await tm.log(task_id, "任务已被用户手动终止")
    
    # Cleanup output files
    import shutil
    from pathlib import Path
    
    output_path_str = task.result.get("output_dir") if task.result else None
    if output_path_str:
        output_dir = Path(output_path_str)
    else:
        output_dir = Path("outputs") / task_id
        
    if output_dir.exists():
        try:
            shutil.rmtree(output_dir)
            await tm.log(task_id, "已清理临时文件")
        except Exception as e:
            print(f"Failed to delete {output_dir}: {e}")
            
    return {"status": "cancelled", "message": "任务已终止，缓存已清理"}

@router.post("/open_folder/{task_id}")
async def open_task_folder(task_id: str, db: AsyncSession = Depends(get_db)):
    """打开任务生成的文件夹 (Windows Only)"""
    import os
    import platform
    from pathlib import Path
    
    if platform.system() != "Windows":
        raise HTTPException(status_code=400, detail="该功能仅支持 Windows 系统")

    tm = TaskManager(db)
    task = await tm.get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
        
    output_path_str = task.result.get("output_dir") if task.result else None
    if output_path_str:
        output_dir = Path(output_path_str)
    else:
        output_dir = Path("outputs") / task_id
        
    if not output_dir.exists():
        raise HTTPException(status_code=404, detail="Output folder does not exist")
        
    try:
        os.startfile(output_dir)
        return {"status": "success", "message": "Folder opened"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to open folder: {str(e)}")

def _get_llm_config():
    """Helper to get config from .env"""
    from pathlib import Path
    env_path = Path(".env")
    config = {
        "LLM_API_KEY": None,
        "LLM_PROVIDER": "openai",
        "LLM_BASE_URL": None,
        "LLM_MODEL": "gpt-4"
    }
    if env_path.exists():
        content = env_path.read_text(encoding='utf-8')
        for line in content.splitlines():
            if line.startswith("LLM_API_KEY="):
                config["LLM_API_KEY"] = line.replace("LLM_API_KEY=", "").strip()
            elif line.startswith("LLM_PROVIDER="):
                config["LLM_PROVIDER"] = line.replace("LLM_PROVIDER=", "").strip()
            elif line.startswith("LLM_BASE_URL="):
                val = line.replace("LLM_BASE_URL=", "").strip()
                if val: config["LLM_BASE_URL"] = val
            elif line.startswith("LLM_MODEL="):
                config["LLM_MODEL"] = line.replace("LLM_MODEL=", "").strip()
    return config
