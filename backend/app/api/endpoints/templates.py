"""
模板管理 API
"""
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from typing import List
import zipfile
import tempfile
import os
from pathlib import Path

router = APIRouter()


@router.post("/upload")
async def upload_template_package(
    template_package: UploadFile = File(..., description="模板包 (.zip 格式)")
):
    """
    上传项目模板包
    
    支持 .zip 格式，系统将自动解析目录结构识别流程阶段
    """
    if not template_package.filename.endswith('.zip'):
        raise HTTPException(
            status_code=400, 
            detail="请上传 .zip 格式的模板包"
        )
    
    # 保存上传的 zip 文件到临时文件
    suffix = Path(template_package.filename).suffix
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_file:
        content = await template_package.read()
        tmp_file.write(content)
        tmp_path = Path(tmp_file.name)
    
    try:
        # 解析模板包
        from app.services.template_manager import TemplateManager
        package = await TemplateManager.parse_zip(tmp_path)
        
        # 转换为响应格式
        result = TemplateManager.to_dict(package)
        
        # 兼容当前前端的响应格式 (扁平化 file list -> string list)
        response_phases = []
        for phase in result["phases"]:
            response_phases.append({
                "name": phase["name"],
                "files": [f["name"] for f in phase["files"]]
            })
            
        return {
            "message": "模板包上传成功",
            "filename": template_package.filename,
            "phases": response_phases,
            "available_styles": result["available_styles"]
        }
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"模板解析失败: {str(e)}")
    finally:
        # 清理上传的临时 zip 文件
        if tmp_path.exists():
            os.remove(tmp_path)
            
        # 注意: TemplateManager 解压的临时目录目前由 TemplateManager.cleanup 负责
        # 但这里我们没有好的时机去 cleanup (需要保留到后续步骤?) 
        # 实际上 Phase 2 简化版里，我们可能不需要保留解压后的文件，
        # 或者应该将其移动到 upload_dir/projects/{id}/templates 下
        # 这里为了演示，先不清理 package.temp_dir，或者在实际生成时再重新解压
        # 
        # 为了避免堆积，我们现在就清理 package.temp_dir? 
        # 不行，后续生成可能需要它。
        # 
        # 更好的做法: 将解压后的文件移动到持久化目录
        # 但现在先为了修复 BUG，暂时不移动，让它 parse 完返回结构即可。
        pass


@router.get("/styles/{template_id}")
async def get_template_styles(template_id: int):
    """
    获取模板中可用的 Word 样式列表
    """
    # TODO: 从数据库读取已解析的样式
    return {
        "template_id": template_id,
        "styles": [
            {"id": "Heading1", "name": "标题 1", "sample": "黑体 三号"},
            {"id": "Heading2", "name": "标题 2", "sample": "黑体 四号"},
            {"id": "Normal", "name": "正文", "sample": "仿宋_GB2312 四号"},
            {"id": "TableGrid", "name": "表格", "sample": "宋体 小四"},
        ]
    }


@router.post("/style-mapping")
async def save_style_mapping(mapping: dict):
    """
    保存全局样式映射配置
    
    将抽象结构 (H1, H2, P, Table) 映射到具体的 Word 样式
    """
    try:
        import json
        upload_dir = Path("uploads/style_templates")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        mapping_path = upload_dir / "style_mapping.json"
        
        with open(mapping_path, "w", encoding='utf-8') as f:
            json.dump(mapping, f, ensure_ascii=False, indent=2)
            
        return {"message": "全局样式映射已保存"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"保存失败: {str(e)}")

@router.get("/style-mapping")
async def get_style_mapping():
    """
    获取全局样式映射配置
    """
    mapping_path = Path("uploads/style_templates/style_mapping.json")
    if not mapping_path.exists():
        # Default mapping
        return {
            "h1": "Heading 1",
            "h2": "Heading 2",
            "h3": "Heading 3",
            "p": "Normal",
            "table": "Table Grid",
            "list": "List Paragraph"
        }
        
    try:
        import json
        with open(mapping_path, "r", encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"Error reading mapping: {e}")
        return {}
@router.post("/reference-style/upload")
async def upload_reference_style(
    file: UploadFile = File(..., description="参考样式 Word 文档")
):
    """
    上传参考 Word 文档以提取样式
    """
    if not file.filename.endswith(('.docx', '.doc')):
        raise HTTPException(status_code=400, detail="请上传 .docx 格式的 Word 文档")
        
    try:
        content = await file.read()
        
        # 保存样式模板文件
        from pathlib import Path
        import time
        upload_dir = Path("uploads/style_templates")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        # 使用固定文件名,每次上传都覆盖
        template_path = upload_dir / "current_style_template.docx"
        with open(template_path, "wb") as f:
            f.write(content)
        
        # Use DocProcessor to extract styles
        from app.services.doc_processor import DocProcessor
        # Run in executor to avoid blocking main thread
        import asyncio
        loop = asyncio.get_event_loop()
        styles = await loop.run_in_executor(None, DocProcessor.extract_styles_from_docx, content)
        
        return {
            "message": "样式提取成功",
            "filename": file.filename,
            "template_path": str(template_path.absolute()),
            "styles": styles
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"样式提取失败: {str(e)}")

@router.get("/reference-style/current")
async def get_current_reference_style():
    """
    Get status of the currently active global style template
    """
    template_path = Path("uploads/style_templates/current_style_template.docx")
    if template_path.exists():
        return {
            "exists": True,
            "filename": "current_style_template.docx",
            "path": str(template_path.absolute())
        }
    return {"exists": False}


@router.post("/structure/upload")
async def upload_structure_template(
    template_package: UploadFile = File(..., description="项目结构模板包 (.zip)")
):
    """
    Upload and set Global Project Structure Template
    """
    if not template_package.filename.endswith('.zip'):
        raise HTTPException(status_code=400, detail="请上传 .zip 格式的模板包")
    
    # Save to uploads/structure_templates
    upload_dir = Path("uploads/structure_templates")
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    save_path = upload_dir / "current_structure.zip"
    
    try:
        content = await template_package.read()
        with open(save_path, "wb") as f:
            f.write(content)
            
        # Parse immediately to return info
        from app.services.template_manager import TemplateManager
        package = await TemplateManager.parse_zip(save_path)
        result = TemplateManager.to_dict(package)
        
        return {
            "message": "全局结构模板更新成功",
            "filename": template_package.filename,
            "phases": result["phases"],
            "stats": {
                "phases_count": len(result["phases"]),
                "files_count": sum(len(p["files"]) for p in result["phases"])
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"模板解析失败: {str(e)}")

@router.get("/structure/current")
async def get_current_structure_template():
    """
    Get current global project structure
    """
    save_path = Path("uploads/structure_templates/current_structure.zip")
    if not save_path.exists():
        return {"exists": False}
        
    try:
        from app.services.template_manager import TemplateManager
        package = await TemplateManager.parse_zip(save_path)
        result = TemplateManager.to_dict(package)
        
        return {
            "exists": True,
            "phases": result["phases"],
            "stats": {
                "phases_count": len(result["phases"]),
                "files_count": sum(len(p["files"]) for p in result["phases"])
            }
        }
    except Exception as e:
        return {"exists": True, "error": str(e), "detail": "Template exists but failed to parse"}
