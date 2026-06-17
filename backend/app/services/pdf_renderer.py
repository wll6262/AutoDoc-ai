"""
PDF Renderer Service
Uses markdown-it-py to convert Markdown to HTML, then xhtml2pdf to preserve layout and convert to PDF.
"""
from pathlib import Path
from typing import Dict, Optional, List
import io

from xhtml2pdf import pisa
from markdown_it import MarkdownIt
from mdit_py_plugins.tasklists import tasklists_plugin
from mdit_py_plugins.deflist import deflist_plugin
from mdit_py_plugins.container import container_plugin
from mdit_py_plugins.footnote import footnote_plugin


from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os

class PDFRenderer:
    def __init__(self, output_dir: Path, orientation: str = "portrait"):
        """
        Initialize PDF Renderer
        """
        self.output_dir = output_dir
        self.orientation = orientation.lower()
        self.md = (
            MarkdownIt("gfm-like")
            .use(tasklists_plugin)
            .use(deflist_plugin)
            .use(container_plugin, name="info")
            .use(container_plugin, name="warning")
            .use(footnote_plugin)
            .enable('table')
        )
        
        # Register Chinese Font (Windows)
        self.font_name = "Helvetica" # Default fallback
        try:
            # Try SimHei (Blackbody) - standard for Chinese on Windows
            font_path = Path("C:/Windows/Fonts/simhei.ttf")
            if font_path.exists():
                pdfmetrics.registerFont(TTFont('SimHei', str(font_path)))
                self.font_name = "SimHei"
            else:
                 # Try Microsoft YaHei
                font_path = Path("C:/Windows/Fonts/msyh.ttf")
                if font_path.exists():
                    pdfmetrics.registerFont(TTFont('MicrosoftYaHei', str(font_path)))
                    self.font_name = "MicrosoftYaHei"
        except Exception as e:
            print(f"Warning: Failed to register CJK font: {e}")

    def render(self, markdown_content: str, output_path: Path):
        """
        Render Markdown to PDF and save to output_path
        """
        # 1. Convert Markdown to HTML
        html_body = self.md.render(markdown_content)
        
        # 2. Wrap in Full HTML with CSS
        full_html = self._build_html(html_body)
        
        # 3. Convert HTML to PDF
        try:
            with open(output_path, "wb") as pdf_file:
                pisa_status = pisa.CreatePDF(
                    io.BytesIO(full_html.encode("utf-8")),
                    dest=pdf_file,
                    encoding='utf-8'
                )
                
            if pisa_status.err:
                raise Exception(f"PDF generation error: {pisa_status.err}")
                
        except Exception as e:
            print(f"Failed to generate PDF: {e}")
            raise e

    def _build_html(self, body_content: str) -> str:
        """
        Construct full HTML with CSS style for print
        """
        # Determine page size
        page_size = "A4" 
        if self.orientation == "landscape":
            page_size = "A4 landscape"
        
        css = """
        <style>
            @page {
                size: """ + page_size + """;
                margin: 1.5cm; /* Reduced margin to give more space */
            }
            
            body {
                font-family: "%s", sans-serif;
                font-size: 10.5pt;
                line-height: 1.5;
                color: #333333;
            }
            
            h1 { font-size: 16pt; font-weight: bold; border-bottom: 2px solid #000; margin-top: 20px; padding-bottom: 5px; }
            h2 { font-size: 14pt; font-weight: bold; margin-top: 15px; border-left: 5px solid #2563eb; padding-left: 10px; background-color: #f1f5f9; }
            h3 { font-size: 12pt; font-weight: bold; margin-top: 10px; }
            
            p { margin-bottom: 10px; }
            
            /* Table Styles */
            table {
                width: 100%; /* Go back to 100% but handle cells carefully */
                border-collapse: collapse;
                margin-bottom: 15px;
                border: 1px solid #000000;
                table-layout: fixed; /* Try fixed logic via CSS, though xhtml2pdf support varies */
            }
            
            th {
                background-color: #E0E0E0;
                font-weight: bold;
                border: 1px solid #000000;
                padding: 2px;
                text-align: center;
                vertical-align: middle;
                word-break: break-all; /* Force break */
            }
            
            td {
                border: 1px solid #000000;
                padding: 2px;
                vertical-align: middle;
                word-break: break-all; /* Force break in CJK */
                word-wrap: break-word;
            }
            
            /* Lists */
            ul, ol { margin-left: 20px; margin-bottom: 10px; }
            li { margin-bottom: 5px; }
            
            /* Code Blocks */
            pre {
                background-color: #f5f5f5;
                border: 1px solid #ccc;
                padding: 10px;
                font-family: monospace;
                white-space: pre-wrap;
                word-wrap: break-word;
            }
            
            blockquote {
                border-left: 4px solid #ccc;
                margin-left: 0;
                padding-left: 15px;
                color: #666;
            }
            
        </style>
        """ % self.font_name
