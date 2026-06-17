
import sys
import os
from pathlib import Path
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock chart service
sys.modules['app.services.chart_service'] = MagicMock()
sys.modules['app.services.chart_service'].chart_service = MagicMock()

from app.services.ast_renderer import MarkdownToDocxRenderer

def test_ast_renderer():
    md = """
# Heading 1
## Heading 2

This is a paragraph with **bold** and *italic* and `code`.

- List item 1
- List item 2
  - Nested item

1. Ordered 1
2. Ordered 2

| Header 1 | Header 2 |
| :--- | :---: |
| Left | Center |
| Cell | Cell |

::: info
This is an info box.
:::

```python
def hello():
    print("world")
```
    """
    
    renderer = MarkdownToDocxRenderer()
    doc = renderer.render(md)
    
    output_path = "ast_test_output.docx"
    renderer.save(output_path)
    print(f"Generated {output_path}")

if __name__ == "__main__":
    try:
        test_ast_renderer()
        print("Test PASSED")
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("Test FAILED")
