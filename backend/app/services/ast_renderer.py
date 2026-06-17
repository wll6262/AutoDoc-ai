
from typing import Dict, Optional, List, Any
from pathlib import Path
import re

from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

from markdown_it import MarkdownIt
from mdit_py_plugins.tasklists import tasklists_plugin
from mdit_py_plugins.container import container_plugin
from mdit_py_plugins.deflist import deflist_plugin
from mdit_py_plugins.footnote import footnote_plugin


class MarkdownToDocxRenderer:
    """
    AST-based Markdown to Word renderer using markdown-it-py
    """
    
    DEFAULT_STYLE_MAP = {
        "h1": "Heading 1",
        "h2": "Heading 2",
        "h3": "Heading 3",
        "h4": "Heading 4",
        "h5": "Heading 5",
        "h6": "Heading 6",
        "p": "Normal",
        "li": "List Paragraph",
        "table": "Table Grid",
        "quote": "Quote", # Custom style for blockquotes
        "code_block": "Normal" # Usually handled with manual formatting
    }

    def __init__(
        self,
        style_map: Optional[Dict[str, str]] = None,
        template_path: Optional[str | Path] = None
    ):
        self.style_map = {**self.DEFAULT_STYLE_MAP, **(style_map or {})}
        
        # Initialize Document
        if template_path:
            self.doc = Document(template_path)
            # Clear existing content
            for element in list(self.doc.element.body):
                if element.tag.endswith('sectPr'):
                    continue
                self.doc.element.body.remove(element)
        else:
            self.doc = Document()

        # Initialize Markdown Parser
        self.md = (
            MarkdownIt('gfm-like')
            .enable('table')
            .use(tasklists_plugin)
            .use(container_plugin, name='info')
            .use(container_plugin, name='warning')
            .use(container_plugin, name='tip')
            .use(deflist_plugin)
        )

        # State tracking
        self.current_ptr = self.doc # Current insertion point (doc or cell)
        self.table_context = None # {table: table_obj, row_idx: int, col_idx: int}
        self.list_context = [] # Stack of list types ['bullet', 'ordered']
        
        # Pre-cache styles
        self.doc_styles_map = {}
        for s in self.doc.styles:
            if hasattr(s, 'style_id'):
                self.doc_styles_map[s.style_id] = s
            self.doc_styles_map[s.name] = s

    def render(self, markdown_content: str) -> Document:
        lines = markdown_content.split('\n')
        cleaned = []
        in_fence = False
        for line in lines:
            stripped = line.lstrip()
            if stripped.startswith('```'):
                in_fence = not in_fence
            if not in_fence and line.startswith('    ') and not stripped.startswith('```'):
                cleaned.append(stripped)
            else:
                cleaned.append(line)
        tokens = self.md.parse('\n'.join(cleaned))
        self._process_tokens(tokens)
        return self.doc

    def _process_tokens(self, tokens: List[Any]):
        i = 0
        while i < len(tokens):
            token = tokens[i]
            # print(f"Processing token: {token.type} tag={token.tag}")
            
            if token.type == 'heading_open':
                self._handle_heading(token, tokens[i+1])
                i += 2 # Skip inline and heading_close
                
            elif token.type == 'paragraph_open':
                self._handle_paragraph(tokens[i+1])
                i += 2
                
            elif token.type == 'bullet_list_open':
                self.list_context.append('bullet')
                i += 1
            elif token.type == 'bullet_list_close':
                if self.list_context: self.list_context.pop()
                i += 1
                
            elif token.type == 'ordered_list_open':
                self.list_context.append('ordered')
                i += 1
            elif token.type == 'ordered_list_close':
                if self.list_context: self.list_context.pop()
                i += 1
                
            elif token.type == 'list_item_open':
                # Determine level and style
                # Next token is usually paragraph_open or block
                i += 1
            elif token.type == 'list_item_close':
                i += 1

            elif token.type == 'table_open':
                # Look ahead to find table dimensions? 
                # Or build dynamically? docx tables need cols defined.
                # markdown-it tokens don't give row/col count strictly upfront, 
                # but we can scan ahead until table_close
                table_tokens = self._scan_table(tokens, i)
                self._render_table(table_tokens)
                # Advance i by length of table tokens
                i += len(table_tokens)
                
            elif token.type == 'fence':
                self._handle_fence(token)
                i += 1

            elif token.type == 'code_block':
                p = self.doc.add_paragraph()
                run = p.add_run(token.content)
                run.font.name = 'Consolas'
                self._set_shading(p, "F5F5F5")
                i += 1
                
            elif token.type == 'blockquote_open':
                # TODO: Handle blockquote context
                i += 1
            elif token.type == 'blockquote_close':
                i += 1
                
            elif token.type == 'container_info_open':
                self._add_admonition_start("Info")
                i += 1
            elif token.type == 'container_info_close':
                i += 1
            elif token.type == 'container_warning_open':
                self._add_admonition_start("Warning")
                i += 1
            elif token.type == 'container_warning_close':
                i += 1
                
            elif token.type == 'hr':
                self.doc.add_paragraph().add_run().add_break() # Simply add break or line
                i += 1
            
            else:
                # Default skip
                i += 1

    def _handle_heading(self, open_token, inline_token):
        level = open_token.tag.replace('h', '')
        style = self.style_map.get(f"h{level}", f"Heading {level}")
        
        p = self.doc.add_paragraph(style=self._get_style_safe(style))
        self._render_inline(p, inline_token.children)

    def _handle_paragraph(self, inline_token):
        # Determine style based on context
        style_name = self.style_map.get("p", "Normal")
        
        # If in list
        if self.list_context:
            style_name = self.style_map.get("li", "List Paragraph")
            # TODO: Handle numbering/bulleting via docx numbering properties if possible
            # Or manually simulate for now (easier)
            bullet_char = "• " if self.list_context[-1] == 'bullet' else f"{1}. " # Simple fallback
            
            p = self.doc.add_paragraph(style=self._get_style_safe(style_name))
            
            # Add bullet manual run? Or use style properties?
            # Using style properties is hard without pre-defined numbering.
            # Let's prefix manually for robustness if template doesn't have numbering.
            # Check if internal style already has numbering? Hard.
            # Simple simulation:
            if self.list_context[-1] == 'bullet':
                p.add_run("• ")
            else:
                # Need to track index? State complexity.
                # Simplify: Just use generic marker or try to infer.
                p.add_run("1. ") # Placeholder for ordered list
        else:
            p = self.doc.add_paragraph(style=self._get_style_safe(style_name))

        self._render_inline(p, inline_token.children)

    def _scan_table(self, tokens, start_idx):
        """Extract all tokens belonging to the table"""
        subset = []
        depth = 0
        for j in range(start_idx, len(tokens)):
            t = tokens[j]
            subset.append(t)
            if t.type == 'table_open':
                depth += 1
            elif t.type == 'table_close':
                depth -= 1
                if depth == 0:
                    break
        return subset

    def _render_table(self, tokens):
        # 1. Parsing phase: Collect all table data into memory first
        rows_data = [] # List of lists of cell tokens
        current_row = []
        in_first_row = True
        
        # Iterate to build grid
        # Skip table_open/close
        i = 0
        while i < len(tokens):
            t = tokens[i]
            if t.type == 'tr_open':
                current_row = []
                i += 1
            elif t.type == 'tr_close':
                rows_data.append(current_row)
                current_row = []
                i += 1
            elif t.type in ('th_open', 'td_open'):
                # Collect all tokens for this cell until close
                cell_tokens = []
                depth = 1
                i += 1
                while i < len(tokens):
                    sub = tokens[i]
                    if sub.type in ('th_open', 'td_open'): depth += 1
                    elif sub.type in ('th_close', 'td_close'):
                        depth -= 1
                        if depth == 0: break
                    cell_tokens.append(sub)
                    i += 1
                
                # Store cell data (type, tokens, alignment)
                style_attr = t.attrs.get('style', '')
                current_row.append({
                    'type': t.type,
                    'content': cell_tokens,
                    'style': style_attr
                })
                i += 1 # Skip closing tag defined in loop break
            else:
                i += 1

        if not rows_data: return

        # 2. Analyze Empty Columns
        # Normalize columns count (max cols)
        num_cols = max(len(r) for r in rows_data) if rows_data else 0
        if num_cols == 0: return

        empty_col_indices = set()
        for c_idx in range(num_cols):
            is_empty = True
            for r in rows_data:
                if c_idx < len(r):
                    cell = r[c_idx]
                    # Check text content from inline tokens
                    has_text = False
                    for ct in cell['content']:
                        if ct.type == 'inline' and ct.content.strip():
                            has_text = True
                            break
                        # Also check image etc? For now text focus.
                    if has_text:
                        is_empty = False
                        break
            if is_empty:
                empty_col_indices.add(c_idx)

        # 3. Create Docx Table
        final_col_indices = [i for i in range(num_cols) if i not in empty_col_indices]
        effective_cols = len(final_col_indices)
        
        if effective_cols == 0: return # All empty?

        table = self.doc.add_table(rows=len(rows_data), cols=effective_cols)
        style_name = self.style_map.get("table", "Table Grid")
        try:
            table.style = style_name
        except:
            pass
        self._set_table_borders(table)

        # 4. Render Data
        from docx.enum.table import WD_ALIGN_VERTICAL
        
        for r_idx, row_obj in enumerate(rows_data):
            # We map effective col index back to real data
            doc_c_idx = 0
            for raw_c_idx in final_col_indices:
                if raw_c_idx >= len(row_obj): 
                   # data missing for this col?
                   doc_c_idx += 1
                   continue
                
                cell_data = row_obj[raw_c_idx]
                cell = table.rows[r_idx].cells[doc_c_idx]
                
                # Formatting
                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                
                # Header Shading
                if cell_data['type'] == 'th_open':
                     self._set_cell_shading(cell, "E0E0E0")

                # Content
                cell._element.clear_content()
                p = cell.add_paragraph()
                
                # Alignment
                align_attr = cell_data['style']
                if 'text-align:center' in align_attr:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                elif 'text-align:right' in align_attr:
                    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                elif 'text-align:left' in align_attr:
                    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                elif cell_data['type'] == 'th_open':
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

                # Render Inline
                # Our cell_data['content'] is a list of tokens. 
                # We need to flatten? No, strictly inline usually comes as one token_type='inline' 
                # with children. But if we captured everything inside td/th...
                # Usually it's [token(type='inline')] or multiple.
                for ct in cell_data['content']:
                    if ct.type == 'inline':
                        self._render_inline(p, ct.children)
                        # Bold headers
                        if cell_data['type'] == 'th_open':
                            for run in p.runs:
                                run.bold = True
                
                doc_c_idx += 1

        # Add spacing after table
        self.doc.add_paragraph()

    def _set_table_borders(self, table):
        """Set full borders for table"""
        from docx.oxml.shared import OxmlElement
        from docx.oxml.ns import qn
        
        tbl = table._tbl
        tblPr = tbl.tblPr
        
        # Borders
        tblBorders = OxmlElement('w:tblBorders')
        for border_name in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
            border = OxmlElement(f'w:{border_name}')
            border.set(qn('w:val'), 'single')
            border.set(qn('w:sz'), '4') # 1/2 pt
            border.set(qn('w:space'), '0')
            border.set(qn('w:color'), 'auto')
            tblBorders.append(border)
        
        tblPr.append(tblBorders)

    def _set_cell_shading(self, cell, color_hex):
        """Set cell background color"""
        from docx.oxml.shared import OxmlElement
        from docx.oxml.ns import qn
        
        tc = cell._tc
        tcPr = tc.get_or_add_tcPr()
        shd = OxmlElement('w:shd')
        shd.set(qn('w:val'), 'clear')
        shd.set(qn('w:color'), 'auto')
        shd.set(qn('w:fill'), color_hex)
        tcPr.append(shd)

    def _handle_fence(self, token):
        lang = token.info.strip()
        code = token.content
        
        # Mermaid/Echarts handling
        from app.services.chart_service import chart_service
        
        if lang == 'mermaid':
            try:
                img_path = chart_service.render_mermaid(code)
                self.doc.add_picture(str(img_path), width=Inches(6.0))
                self.doc.add_paragraph()
            except Exception as e:
                p = self.doc.add_paragraph()
                p.add_run(f"[Mermaid Render Error: {e}]").font.color.rgb = RGBColor(255, 0, 0)
            return

        elif lang == 'echarts':
            try:
                img_path = chart_service.render_echarts(code)
                self.doc.add_picture(str(img_path), width=Inches(6.0))
                self.doc.add_paragraph()
            except Exception as e:
                p = self.doc.add_paragraph()
                p.add_run(f"[Echarts Render Error: {e}]").font.color.rgb = RGBColor(255, 0, 0)
            return
            
        # Standard Code Block
        p = self.doc.add_paragraph()
        run = p.add_run(code)
        run.font.name = 'Consolas'
        run.font.size = Pt(10)
        self._set_shading(p, "F5F5F5")

    def _render_inline(self, paragraph, children):
        if not children: return
        

            
        # Re-implement inline loop
        i = 0
        style_stack = [] # 'bold', 'italic', 'code'
        
        while i < len(children):
            token = children[i]
            
            if token.type == 'text':
                run = paragraph.add_run(token.content)
                self._apply_run_styles(run, style_stack)
                
            elif token.type == 'strong_open':
                style_stack.append('bold')
            elif token.type == 'strong_close':
                if 'bold' in style_stack: style_stack.remove('bold')
                
            elif token.type == 'em_open':
                style_stack.append('italic')
            elif token.type == 'em_close':
                if 'italic' in style_stack: style_stack.remove('italic')
                
            elif token.type == 'code_inline':
                run = paragraph.add_run(token.content)
                run.font.name = 'Consolas'
                self._set_run_background(run, "F0F0F0")
                
            elif token.type == 'link_open':
                # TODO: link handling
                style_stack.append('link')
                # href = token.attrs.get('href')
            elif token.type == 'link_close':
                if 'link' in style_stack: style_stack.remove('link')
            
            # TODO: Math, etc.
            
            i += 1

    def _apply_run_styles(self, run, stack):
        if 'bold' in stack: run.bold = True
        if 'italic' in stack: run.italic = True
        if 'link' in stack: 
            run.font.color.rgb = RGBColor(0, 0, 255)
            run.font.underline = True

    def _get_style_safe(self, name_or_id):
        if name_or_id in self.doc_styles_map:
            return self.doc_styles_map[name_or_id]
        if name_or_id in self.doc.styles:
            return self.doc.styles[name_or_id]
        return None

    def _set_shading(self, paragraph, color_hex):
        shading_elm = OxmlElement('w:shd')
        shading_elm.set(qn('w:val'), 'clear')
        shading_elm.set(qn('w:color'), 'auto')
        shading_elm.set(qn('w:fill'), color_hex)
        paragraph._p.get_or_add_pPr().append(shading_elm)

    def _set_run_background(self, run, color_hex):
        shading_elm = OxmlElement('w:shd')
        shading_elm.set(qn('w:fill'), color_hex)
        run._element.get_or_add_rPr().append(shading_elm)
    
    def _add_admonition_start(self, title):
        p = self.doc.add_paragraph()
        run = p.add_run(f"[{title}]")
        run.bold = True
        self._set_shading(p, "E0E0E0")
        
    def save(self, output_path: str):
        self.doc.save(output_path)
