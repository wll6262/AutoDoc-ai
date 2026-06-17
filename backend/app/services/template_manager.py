"""
模板管理器
解压模板包，解析目录结构，提取 Word 样式
"""
from typing import List, Dict, Any, Optional
from pathlib import Path
import zipfile
import tempfile
import shutil
from dataclasses import dataclass, field

from docx import Document
from docx.styles.style import BaseStyle


@dataclass
class TemplateFile:
    """模板文件"""
    name: str
    path: Path
    file_type: str  # docx, xlsx


@dataclass
class TemplatePhase:
    """模板阶段 (对应一个文件夹)"""
    name: str
    order: int
    files: List[TemplateFile] = field(default_factory=list)


@dataclass
class TemplatePackage:
    """模板包"""
    name: str
    phases: List[TemplatePhase] = field(default_factory=list)
    available_styles: List[Dict[str, str]] = field(default_factory=list)
    temp_dir: Optional[Path] = None


class TemplateManager:
    """
    模板管理器
    
    负责解压、遍历模板包，构建流程树，提取 Word 样式
    """
    
    SUPPORTED_EXTENSIONS = {'.docx', '.xlsx', '.doc', '.xls'}
    
    @classmethod
    async def parse_zip(cls, zip_path: str | Path) -> TemplatePackage:
        """
        解析 ZIP 模板包
        
        Args:
            zip_path: ZIP 文件路径
            
        Returns:
            解析后的模板包结构
        """
        zip_path = Path(zip_path)
        
        # 创建临时目录
        temp_dir = Path(tempfile.mkdtemp(prefix="autodoc_template_"))
        
        # 解压
        with zipfile.ZipFile(zip_path, 'r') as zf:
            zf.extractall(temp_dir)
        
        # 解析目录结构
        package = await cls._parse_directory(temp_dir, zip_path.stem)
        package.temp_dir = temp_dir
        
        return package
    
    @classmethod
    async def parse_directory(cls, dir_path: str | Path) -> TemplatePackage:
        """
        解析文件夹模板
        
        Args:
            dir_path: 文件夹路径
            
        Returns:
            解析后的模板包结构
        """
        dir_path = Path(dir_path)
        return await cls._parse_directory(dir_path, dir_path.name)
    
    @classmethod
    async def _parse_directory(cls, root: Path, name: str) -> TemplatePackage:
        """内部方法：解析目录结构"""
        phases = []
        all_styles = set()
        
        # 严格模式：仅将一级子目录视为阶段
        # 1. 获取所有一级子目录
        subdirs = sorted([d for d in root.iterdir() if d.is_dir()])
        
        # 2. 如果存在一级子目录，每个子目录就是一个阶段
        if subdirs:
            for order, subdir in enumerate(subdirs, start=1):
                phase_files = []
                # 只读取该目录下的一级文件 (不递归)
                for file in subdir.iterdir():
                    if file.is_file() and file.suffix.lower() in cls.SUPPORTED_EXTENSIONS:
                        template_file = TemplateFile(
                            name=file.name,
                            path=file,
                            file_type=file.suffix.lower().lstrip('.')
                        )
                        phase_files.append(template_file)
                        
                        # 提取 Word 样式
                        if file.suffix.lower() == '.docx':
                            styles = await cls.extract_docx_styles(file)
                            all_styles.update(s['id'] for s in styles)
                
                if phase_files:
                    phases.append(TemplatePhase(
                        name=subdir.name,
                        order=order,
                        files=phase_files
                    ))
        
        # 3. 如果根目录下也有文件 (或者没有子目录)，将这些文件归为 "通用资料" 或 "默认阶段"
        root_files = []
        for file in root.iterdir():
            if file.is_file() and file.suffix.lower() in cls.SUPPORTED_EXTENSIONS:
                root_files.append(TemplateFile(
                    name=file.name,
                    path=file,
                    file_type=file.suffix.lower().lstrip('.')
                ))
                if file.suffix.lower() == '.docx':
                    styles = await cls.extract_docx_styles(file)
                    all_styles.update(s['id'] for s in styles)
                    
        if root_files:
            # 如果已有阶段，Root 文件作为第0阶段? 或者追加?
            # 策略：如果完全没有子目录，Root 算作 '默认阶段'
            # 如果有子目录，Root 文件单独作为一个 '通用/其他' 阶段放最后
            phases.append(TemplatePhase(
                name="通用文档" if phases else "默认阶段",
                order=len(phases) + 1,
                files=root_files
            ))
        
        # 获取完整样式信息
        available_styles = []
        if phases and phases[0].files:
            first_docx = next(
                (f for f in phases[0].files if f.file_type == 'docx'),
                None
            )
            if first_docx:
                available_styles = await cls.extract_docx_styles(first_docx.path)
        
        return TemplatePackage(
            name=name,
            phases=phases,
            available_styles=available_styles
        )
    
    @staticmethod
    async def extract_docx_styles(docx_path: str | Path) -> List[Dict[str, str]]:
        """
        提取 Word 文档中的样式列表
        
        Args:
            docx_path: Word 文件路径
            
        Returns:
            样式列表 [{"id": "Heading1", "name": "标题 1", "type": "paragraph"}]
        """
        docx_path = Path(docx_path)
        doc = Document(docx_path)
        
        styles = []
        seen_ids = set()
        
        for style in doc.styles:
            if style.style_id and style.style_id not in seen_ids:
                # 只提取段落和表格样式
                if style.type.name in ('PARAGRAPH', 'TABLE'):
                    styles.append({
                        "id": style.style_id,
                        "name": style.name,
                        "type": style.type.name.lower()
                    })
                    seen_ids.add(style.style_id)
        
        return styles
    
    @staticmethod
    def cleanup(package: TemplatePackage):
        """清理临时目录"""
        if package.temp_dir and package.temp_dir.exists():
            shutil.rmtree(package.temp_dir)
    
    @classmethod
    def to_dict(cls, package: TemplatePackage) -> Dict[str, Any]:
        """转换为字典格式 (用于 API 响应)"""
        return {
            "name": package.name,
            "phases": [
                {
                    "name": phase.name,
                    "order": phase.order,
                    "files": [
                        {"name": f.name, "type": f.file_type}
                        for f in phase.files
                    ]
                }
                for phase in package.phases
            ],
            "available_styles": package.available_styles
        }
