"""
文档生成核心
Markdown -> Word 样式渲染引擎
"""
from typing import Dict, Optional, List
from pathlib import Path
import re

from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT


from typing import Dict, Optional, List
from pathlib import Path
import re

from docx import Document
# Link to new AST-based Renderer
from app.services.ast_renderer import MarkdownToDocxRenderer



class GeneratorCore:
    """
    文档生成核心引擎
    
    协调 LLM 生成和 Word 渲染
    """
    
    def __init__(
        self,
        llm_engine,
        style_map: Optional[Dict[str, str]] = None,
        log_callback: Optional[callable] = None,
        progress_callback: Optional[callable] = None
    ):
        """
        初始化生成器
        
        Args:
            llm_engine: LLM 引擎实例
            style_map: 样式映射
            log_callback: 日志回调 function(msg: str)
            progress_callback: 进度回调 function(percentage: int, msg: str)
        """
        self.llm = llm_engine
        self.style_map = style_map or {}
        self.log = log_callback or (lambda x: print(x))
        self.progress = progress_callback or (lambda p, m: None)
    
    async def generate_document(
        self,
        template_path: str | Path,
        output_path: str | Path,
        section_name: str,
        project_context: str,
        project_name: str,
        phase_info: Dict,
        output_format: str = "docx",
        custom_prompt: Optional[str] = None,
        orientation: str = "portrait"
    ) -> Path:
        """
        生成单个文档
        
        Args:
            template_path: 模板文件路径
            output_path: 输出文件路径
            section_name: 章节名称
            project_context: 项目上下文
            project_name: 项目名称
            phase_info: 阶段信息
            output_format: "docx" 或 "pdf"
            orientation: "portrait" 或 "landscape" (仅 PDF 有效)
            
        Returns:
            生成的文件路径
        """
        # 1. 调用 LLM 生成 Markdown 内容
        requirements = f"时间范围: {phase_info.get('start_date')} - {phase_info.get('end_date')}"
        
        self.log(f"[{section_name}] 正在调用 LLM 生成内容...")
        self.log(f"[{section_name}] 思考上下文: {requirements}")
        
        try:
            markdown_content = await self.llm.generate_document_section(
                section_name=section_name,
                project_context=project_context,
                project_name=project_name,
                requirements=requirements,
                custom_prompt=custom_prompt
            )
            self.log(f"[{section_name}] LLM 生成完成 ({len(markdown_content)} 字符)")
            
            # Cleaning Artifacts
            markdown_content = self._clean_llm_response(markdown_content)
            
        except Exception as e:
            self.log(f"[{section_name}] LLM 生成失败: {e}")
            raise e
        
        # 2. 渲染文档
        if output_format.lower() == "pdf":
            self.log(f"[{section_name}] 正在渲染 PDF 文档 ({orientation})...")
            # Ensure extension is .pdf
            output_path = Path(output_path).with_suffix('.pdf')
            
            from app.services.pdf_renderer import PDFRenderer
            renderer = PDFRenderer(output_dir=output_path.parent, orientation=orientation)
            renderer.render(markdown_content, output_path)
            
        else:
            self.log(f"[{section_name}] 正在渲染 Word 文档 (应用样式映射)...")
            from app.services.ast_renderer import MarkdownToDocxRenderer
            renderer = MarkdownToDocxRenderer(
                style_map=self.style_map,
                template_path=template_path
            )
            
            renderer.render(markdown_content)
            renderer.save(output_path)
        
        return Path(output_path)

    def _clean_llm_response(self, content: str) -> str:
        """
        清理 LLM 输出的无关内容 (Markdown 标记, 对话客套话等)
        """
        import re
        
        # 1. 移除最外层的 Markdown 代码块包裹 (如果存在)
        content = content.strip()
        if content.startswith("```markdown"):
            content = content[11:]
        elif content.startswith("```"):
            # 可能是 ``` 后面没有语言标识
            # 但要小心不要误删内部代码块的开始
            # 只有当第一行只是 ``` 时才删除
            first_newline = content.find('\n')
            if first_newline != -1:
                first_line = content[:first_newline].strip()
                if first_line.startswith("```"):
                    content = content[first_newline+1:]
        
        if content.endswith("```"):
            content = content[:-3]
            
        content = content.strip()
        
        # 注意: 不要执行 content.replace("```", "")，这会破坏内部图表代码块!
        
        # 2. 移除开头的对话客套话 (按行检查)
        lines = content.split('\n')
        clean_lines = []
        is_content_started = False
        
        conversational_starts = [
            "好的", "没问题", "sure", "here is", "certainly", "ok", 
            "以下是", "based on", "according to", "summary of"
        ]
        
        for line in lines:
            stripped = line.strip().lower()
            # 如果是标题或列表，大概率由内容开始了
            if stripped.startswith(('#', '-', '*', '1.')) or len(stripped) > 50:
                is_content_started = True
            
            # 过滤掉明显的客套话
            if not is_content_started:
                is_conversational = any(stripped.startswith(start) for start in conversational_starts)
                if is_conversational and len(stripped) < 50: # 短句客套话
                    continue
                # 如果遇到空行，也跳过（开头空行）
                if not stripped:
                    continue
                # 否则视为内容开始
                is_content_started = True
            
            clean_lines.append(line)
            
        content = '\n'.join(clean_lines).strip()
        
        # 3. 移除特定的 Markdown 符号 (如 【】 等强调符号)
        content = re.sub(r'【(.*?)】', r'\1', content)
        
        # 4. 修复畸形表格 (Table Repair)
        content = self._repair_tables(content)
        
        return content

    def _repair_tables(self, content: str) -> str:
        """
        修复畸形的 Markdown 表格
        特别是修复行合并问题 (缺少换行符): | col1 | col2 | || col1 | col2 |
        """
        lines = content.split('\n')
        new_lines = []
        
        for line in lines:
            stripped = line.strip()
            
            # Stateless Repair:
            # If a line looks like a table row (starts and ends with |)
            # AND contains the Merge Pattern `||` or `| ||`
            # Pattern: End of Cell `|` + Whitespace + Start of Row `|` + First Cell `|`?
            # User case: `...| 通过 | || ENV-02 ...` -> `|` ... `|` `||`
            # Use Regex to find `|` followed by whitespace and `||`
            if stripped.startswith('|') and stripped.endswith('|'):
                 # Check for merge pattern: pipe, optional space, pipe, pipe
                 # We want to replace the boundary with a newline.
                 # Match `|` + `\s*` + `||` -> Replace with `|\n|`
                 # Only if it detects this specific "Triple Pipe" cluster which implies Merge
                 # Standard empty cell is `||` (2 pipes). 3 pipes `|||` or `| ||` usually means merge.
                 
                 if re.search(r'\|\s*\|\|', stripped):
                     repaired_line = re.sub(r'\|\s*\|\|', '|\n|', stripped)
                     parts = repaired_line.split('\n')
                     new_lines.extend(parts)
                 # Fallback for just `||` if line is suspiciously long?
                 # For now, let's trust the "Triple Pipe" heuristic for safe repair
                 # OR the strict `||` if length implies it?
                 # The user's snippet was `...| 通过 | || ENV-02 ...` which is `|` ` ` `||`.
                 # So `\|\s*\|\|` catches it.
                 elif '||' in stripped and len(stripped) > 50:
                     # Fallback for simple `||` if line is reasonably long (likely merged rows)
                     # We assume unescaped `||` in a long line is a merge error.
                     repaired_line = stripped.replace('||', '|\n|')
                     parts = repaired_line.split('\n')
                     new_lines.extend(parts)
                 else:
                     new_lines.append(line)
            else:
                new_lines.append(line)
            
        return '\n'.join(new_lines)
