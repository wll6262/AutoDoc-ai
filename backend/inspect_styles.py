from docx import Document
from pathlib import Path
import sys

try:
    path = Path("uploads/style_templates/current_style_template.docx")
    if not path.exists():
        print("Template file not found!")
        sys.exit(1)

    doc = Document(path)
    
    print(f"{'ID':<20} | {'Name':<20} | {'Type':<15}")
    print("-" * 60)
    
    for s in doc.styles:
        if s.type.name in ('PARAGRAPH', 'TABLE'):
            print(f"{s.style_id:<20} | {s.name:<20} | {s.type.name}")

except Exception as e:
    print(f"Error: {e}")
