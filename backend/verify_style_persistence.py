
import sys
import os
from docx import Document

def verify_style(docx_path):
    print(f"Inspecting: {docx_path}")
    if not os.path.exists(docx_path):
        print("File not found.")
        return

    doc = Document(docx_path)
    
    if not doc.tables:
        print("No tables found in document!")
        return

    table = doc.tables[0] # Inspect the first table
    print(f"Found table with {len(table.rows)} rows.")
    
    # Check first cell
    cell = table.cell(0, 0)
    print(f"Cell(0,0) text: '{cell.text}'")
    
    if cell.paragraphs:
        p = cell.paragraphs[0]
        print(f"Cell(0,0) Paragraph 0 style: '{p.style.name}' (ID: {p.style.style_id})")
        
        # Check if style exists in doc
        if p.style.name in doc.styles:
             print(f"Style '{p.style.name}' exists in document styles.")
             s = doc.styles[p.style.name]
             print(f"Style '{p.style.name}' Type: {s.type} Base: {getattr(s.base_style, 'name', 'None')}")
             print(f"Style ID in Style Object: {s.style_id}")
             print(f"Style Properties: Hidden={s.hidden}, QuickStyle={s.quick_style}, Priority={s.priority}")
             try:
                 print(f"Style Definition XML: {s.element.xml}")
             except:
                 print("Could not dump style xml")
        else:

             print(f"WARNING: Style '{p.style.name}' NOT found in document styles lookup!")
             
        # Dump Raw XML
        print(f"Raw Paragraph XML: {p._element.xml}")


if __name__ == "__main__":
    import sys
    sys.stdout = open("verify_output.txt", "w", encoding="utf-8")
    verify_style("debug_output_chart.docx")

