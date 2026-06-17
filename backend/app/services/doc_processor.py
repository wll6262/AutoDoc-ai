"""
文档处理器
解析 PDF/Word 文件，提取纯文本（忽略图片）
"""
from typing import Optional
from pathlib import Path
import io

from PyPDF2 import PdfReader
from docx import Document


class DocProcessor:
    """
    文档处理器
    
    支持 PDF, Word (.docx) 文件的文本提取
    """
    
    # Word 内置样式的中英文映射表
    STYLE_NAME_MAPPING = {
        # 标题样式 (带空格和不带空格的版本,大小写)
        "Heading 1": "标题 1", "Heading1": "标题 1", "heading 1": "标题 1", "heading1": "标题 1",
        "Heading 2": "标题 2", "Heading2": "标题 2", "heading 2": "标题 2", "heading2": "标题 2",
        "Heading 3": "标题 3", "Heading3": "标题 3", "heading 3": "标题 3", "heading3": "标题 3",
        "Heading 4": "标题 4", "Heading4": "标题 4", "heading 4": "标题 4", "heading4": "标题 4",
        "Heading 5": "标题 5", "Heading5": "标题 5", "heading 5": "标题 5", "heading5": "标题 5",
        "Heading 6": "标题 6", "Heading6": "标题 6", "heading 6": "标题 6", "heading6": "标题 6",
        "Heading 7": "标题 7", "Heading7": "标题 7", "heading 7": "标题 7", "heading7": "标题 7",
        "Heading 8": "标题 8", "Heading8": "标题 8", "heading 8": "标题 8", "heading8": "标题 8",
        "Heading 9": "标题 9", "Heading9": "标题 9", "heading 9": "标题 9", "heading9": "标题 9",
        
        # 正文样式
        "Normal": "正文", "normal": "正文",
        "Body Text": "正文文本", "BodyText": "正文文本", "body text": "正文文本", "bodytext": "正文文本",
        "Body Text 2": "正文文本 2", "BodyText2": "正文文本 2", "body text 2": "正文文本 2",
        "Body Text 3": "正文文本 3", "BodyText3": "正文文本 3", "body text 3": "正文文本 3",
        
        # 列表样式
        "List": "列表",
        "List 2": "列表 2",
        "List 3": "列表 3",
        "List Bullet": "项目符号列表",
        "List Bullet 2": "项目符号列表 2",
        "List Bullet 3": "项目符号列表 3",
        "List Number": "编号列表",
        "List Number 2": "编号列表 2",
        "List Number 3": "编号列表 3",
        "List Paragraph": "列表段落",
        "ListBullet": "项目符号列表",  # 不带空格
        "ListBullet2": "项目符号列表 2",
        "ListBullet3": "项目符号列表 3",
        "ListNumber": "编号列表",
        "ListNumber2": "编号列表 2",
        "ListNumber3": "编号列表 3",
        "ListParagraph": "列表段落",
        
        # 表格样式
        "Table Grid": "表格网格",
        "Table Normal": "普通表格",
        "Table Simple 1": "简明表格 1",
        "Table Simple 2": "简明表格 2",
        "Table Simple 3": "简明表格 3",
        "TableGrid": "表格网格",  # 不带空格
        "TableNormal": "普通表格",
        "TableSimple1": "简明表格 1",
        "TableSimple2": "简明表格 2",
        "TableSimple3": "简明表格 3",
        
        # 其他常用样式
        "Title": "标题", "title": "标题",
        "Subtitle": "副标题", "subtitle": "副标题",
        "Quote": "引用", "quote": "引用",
        "Intense Quote": "明显引用", "IntenseQuote": "明显引用", "intense quote": "明显引用",
        "Caption": "题注", "caption": "题注",
        "Header": "页眉", "header": "页眉",
        "Footer": "页脚", "footer": "页脚",
        "Footnote Text": "脚注文本", "FootnoteText": "脚注文本", "footnote text": "脚注文本",
        "Endnote Text": "尾注文本", "EndnoteText": "尾注文本", "endnote text": "尾注文本",
        "Hyperlink": "超链接", "hyperlink": "超链接",
        "No Spacing": "无间距", "NoSpacing": "无间距", "no spacing": "无间距",
        "Emphasis": "强调", "emphasis": "强调",
        "Strong": "加粗", "strong": "加粗",
        "Subtle Emphasis": "细微强调", "SubtleEmphasis": "细微强调",
        "Intense Emphasis": "明显强调", "IntenseEmphasis": "明显强调",
        "Subtle Reference": "细微参考", "SubtleReference": "细微参考",
        "Intense Reference": "明显参考", "IntenseReference": "明显参考",
        "Book Title": "书名", "BookTitle": "书名", "book title": "书名",
        
        # 目录样式
        "TOC 1": "目录 1", "TOC1": "目录 1", "toc 1": "目录 1",
        "TOC 2": "目录 2", "TOC2": "目录 2", "toc 2": "目录 2",
        "TOC 3": "目录 3", "TOC3": "目录 3", "toc 3": "目录 3",
        "TOC 4": "目录 4", "TOC4": "目录 4",
        "TOC 5": "目录 5", "TOC5": "目录 5",
        "TOC 6": "目录 6", "TOC6": "目录 6",
        "TOC 7": "目录 7", "TOC7": "目录 7",
        "TOC 8": "目录 8", "TOC8": "目录 8",
        "TOC 9": "目录 9", "TOC9": "目录 9",
        "TOC Heading": "目录标题", "TOCHeading": "目录标题",
        
        # 索引样式
        "Index 1": "索引 1", "Index1": "索引 1",
        "Index 2": "索引 2", "Index2": "索引 2",
        "Index 3": "索引 3", "Index3": "索引 3",
        "Index Heading": "索引标题", "IndexHeading": "索引标题",
        
        # 更多表格样式
        "Table Classic 1": "古典表格 1", "TableClassic1": "古典表格 1",
        "Table Classic 2": "古典表格 2", "TableClassic2": "古典表格 2",
        "Table Colorful 1": "彩色表格 1", "TableColorful1": "彩色表格 1",
        "Table Colorful 2": "彩色表格 2", "TableColorful2": "彩色表格 2",
        "Table Contemporary": "现代表格", "TableContemporary": "现代表格",
        "Table Elegant": "典雅表格", "TableElegant": "典雅表格",
        "Table Professional": "专业表格", "TableProfessional": "专业表格",
        
        # 其他
        "Balloon Text": "批注框文本", "BalloonText": "批注框文本",
        "Comment Text": "批注文本", "CommentText": "批注文本",
        "FollowedHyperlink": "已访问的超链接",
        "Signature": "签名", "signature": "签名",
        "Plain Text": "纯文本", "PlainText": "纯文本",
    }
    
    @staticmethod
    async def extract_text_from_pdf(file_path: str | Path) -> str:
        """
        从 PDF 提取纯文本
        
        Args:
            file_path: PDF 文件路径
            
        Returns:
            提取的文本内容
        """
        file_path = Path(file_path)
        
        with open(file_path, 'rb') as f:
            reader = PdfReader(f)
            text_parts = []
            
            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)
            
            return "\n\n".join(text_parts)
    
    @staticmethod
    async def extract_text_from_pdf_bytes(file_bytes: bytes) -> str:
        """从 PDF 字节流提取文本"""
        reader = PdfReader(io.BytesIO(file_bytes))
        text_parts = []
        
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
        
        return "\n\n".join(text_parts)
    
    @staticmethod
    async def extract_text_from_docx(file_path: str | Path) -> str:
        """
        从 Word 文档提取纯文本
        
        Args:
            file_path: Word 文件路径
            
        Returns:
            提取的文本内容
        """
        file_path = Path(file_path)
        doc = Document(file_path)
        
        text_parts = []
        
        # 提取段落
        for para in doc.paragraphs:
            if para.text.strip():
                text_parts.append(para.text)
        
        # 提取表格
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells)
                if row_text.strip():
                    text_parts.append(row_text)
        
        return "\n\n".join(text_parts)
    
    @staticmethod
    async def extract_text_from_docx_bytes(file_bytes: bytes) -> str:
        """从 Word 字节流提取文本"""
        doc = Document(io.BytesIO(file_bytes))
        
        text_parts = []
        
        for para in doc.paragraphs:
            if para.text.strip():
                text_parts.append(para.text)
        
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells)
                if row_text.strip():
                    text_parts.append(row_text)
        
        return "\n\n".join(text_parts)
    
    @classmethod
    async def extract_text(
        cls,
        file_path: str | Path,
        file_type: Optional[str] = None
    ) -> str:
        """
        自动识别文件类型并提取文本
        
        Args:
            file_path: 文件路径
            file_type: 可选的文件类型 (pdf, docx)
            
        Returns:
            提取的文本内容
        """
        file_path = Path(file_path)
        
        if file_type is None:
            file_type = file_path.suffix.lower().lstrip('.')
        
        if file_type == 'pdf':
            return await cls.extract_text_from_pdf(file_path)
        elif file_type in ('docx', 'doc'):
            return await cls.extract_text_from_docx(file_path)
        else:
            raise ValueError(f"不支持的文件类型: {file_type}")
    
    @staticmethod
    def filter_by_project_name(text: str, project_name: str) -> str:
        """
        根据项目名称过滤内容
        
        保留包含项目名称的段落及其上下文
        
        Args:
            text: 完整文本
            project_name: 项目名称
            
        Returns:
            过滤后的文本
        """
        paragraphs = text.split('\n\n')
        filtered = []
        context_window = 2  # 保留前后 N 个段落作为上下文
        
        for i, para in enumerate(paragraphs):
            if project_name.lower() in para.lower():
                # 获取上下文范围
                start = max(0, i - context_window)
                end = min(len(paragraphs), i + context_window + 1)
                
                for j in range(start, end):
                    if paragraphs[j] not in filtered:
                        filtered.append(paragraphs[j])
        
        return "\n\n".join(filtered) if filtered else text[:5000]  # 如果没匹配，返回前5000字
    @staticmethod
    def extract_styles_from_docx(file_bytes: bytes) -> list:
        """
        从 Word 文档字节流中提取可用样式
        只提取文档中实际使用的样式
        """
        doc = Document(io.BytesIO(file_bytes))
        used_style_names = set()
        
        # 收集段落中使用的样式
        for paragraph in doc.paragraphs:
            if paragraph.style and paragraph.style.name:
                used_style_names.add(paragraph.style.name)
        
        # 收集表格中使用的样式
        for table in doc.tables:
            # 表格本身的样式
            if hasattr(table, 'style') and table.style:
                used_style_names.add(table.style.name)
            
            # 表格单元格中的段落样式
            for row in table.rows:
                for cell in row.cells:
                    for paragraph in cell.paragraphs:
                        if paragraph.style and paragraph.style.name:
                            used_style_names.add(paragraph.style.name)
        
        # 现在只提取被使用的样式
        styles = []
        for style in doc.styles:
            # 只处理实际被使用的样式
            if style.name not in used_style_names:
                continue
            
            style_id = style.style_id if hasattr(style, 'style_id') else style.name
            display_name = style.name
            
            # 尝试从 XML 获取本地化名称
            if hasattr(style, '_element'):
                try:
                    name_elem = style._element.find('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}name')
                    if name_elem is not None and name_elem.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val'):
                        display_name = name_elem.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val')
                except:
                    pass
            
            # 使用映射表翻译为中文
            if display_name in DocProcessor.STYLE_NAME_MAPPING:
                display_name = DocProcessor.STYLE_NAME_MAPPING[display_name]
            
            # 根据样式类型分类
            if style.type == 1:  # PARAGRAPH
                style_type = "paragraph"
            elif style.type == 2:  # CHARACTER
                style_type = "character"
            elif style.type == 3:  # TABLE
                style_type = "table"
            else:
                continue  # 跳过其他类型
            
            styles.append({
                "id": style_id,
                "name": display_name,
                "display_name": display_name,
                "type": style_type
            })
        
        # Deduplication by ID
        unique_styles = {s["id"]: s for s in styles}.values()
        return sorted(list(unique_styles), key=lambda x: (x["type"], x["name"]))

