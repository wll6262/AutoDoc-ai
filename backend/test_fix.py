
import sys
import os
import unittest
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock app.services.chart_service before importing generator_core
sys.modules['app.services.chart_service'] = MagicMock()
sys.modules['app.services.chart_service'].chart_service = MagicMock()

from app.services.generator_core import MarkdownToDocxRenderer

class TestMarkdownTable(unittest.TestCase):
    def test_render_table(self):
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
        self.assertEqual(len(doc_1.tables), 1, "Standard table failed")
        
        # Test Case 2: Indented Table (Spaces)
        markdown_2 = """
# Indented Table
   | Header A | Header B |
   | :--- | :--- |
   | Value 1 | Value 2 |
        """
        
        doc_2 = renderer.render(markdown_2)
        self.assertEqual(len(doc_2.tables), 1, "Indented table failed")

        # Test Case 3: Table with surrounding text and indentation
        markdown_3 = """
Here is a table:

  | Col 1 | Col 2 |
  | ----- | ----- |
  | Val A | Val B |

End of table.
        """
        doc_3 = renderer.render(markdown_3)
        self.assertEqual(len(doc_3.tables), 1, "Surrounded indented table failed")
        
        print("\nAll tests passed!")

if __name__ == "__main__":
    unittest.main()
