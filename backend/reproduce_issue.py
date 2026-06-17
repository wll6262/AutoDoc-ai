
import sys
import os

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

from app.services.generator_core import MarkdownToDocxRenderer

def test_render_table():
    renderer = MarkdownToDocxRenderer()
    
    # Test Case 1: Standard Table (No Indentation)
    markdown_1 = """
# Standard Table
| Header A | Header B |
| :--- | :--- |
| Value 1 | Value 2 |
    """
    
    doc_1 = renderer.render(markdown_1)
    # Check if table was created
    tables_1 = doc_1.tables
    print(f"Standard Table Count: {len(tables_1)}")
    
    # Test Case 2: Indented Table
    markdown_2 = """
# Indented Table
  | Header A | Header B |
  | :--- | :--- |
  | Value 1 | Value 2 |
    """
    
    doc_2 = renderer.render(markdown_2)
    tables_2 = doc_2.tables
    print(f"Indented Table Count: {len(tables_2)}")

    # Test Case 3: Table with surrounding text
    markdown_3 = """
Here is a table:

 | Col 1 | Col 2 |
 | ----- | ----- |
 | Val A | Val B |

End of table.
    """
    doc_3 = renderer.render(markdown_3)
    tables_3 = doc_3.tables
    print(f"Surrounded Indented Table Count: {len(tables_3)}")

if __name__ == "__main__":
    test_render_table()
