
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
        
        print("--- Test Case 1: Standard Table ---")
        renderer = MarkdownToDocxRenderer()
        markdown_1 = """
# Standard Table
| Header A | Header B |
| :--- | :--- |
| Value 1 | Value 2 |
        """
        doc_1 = renderer.render(markdown_1)
        self.assertEqual(len(doc_1.tables), 1, "Standard table failed")
        
        print("--- Test Case 2: Indented Table ---")
        renderer = MarkdownToDocxRenderer()
        markdown_2 = """
# Indented Table
   | Header A | Header B |
   | :--- | :--- |
   | Value 1 | Value 2 |
        """
        doc_2 = renderer.render(markdown_2)
        self.assertEqual(len(doc_2.tables), 1, "Indented table failed")

        print("--- Test Case 3: Surrounded Indented Table ---")
        renderer = MarkdownToDocxRenderer()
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
    # Capture output to file
    with open("final_test_output.txt", "w") as f:
        sys.stdout = f
        sys.stderr = f
        unittest.main(exit=False, verbosity=2)
