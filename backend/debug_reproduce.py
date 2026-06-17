
import sys
import os
import traceback
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock
sys.modules['app.services.chart_service'] = MagicMock()
sys.modules['app.services.chart_service'].chart_service = MagicMock()

try:
    from app.services.generator_core import MarkdownToDocxRenderer
    
    markdown = " | a | b |\n |---|---|\n | 1 | 2 |"
    renderer = MarkdownToDocxRenderer()
    doc = renderer.render(markdown)
    print(f"Table count: {len(doc.tables)}")
except Exception:
    with open('error_log.txt', 'w') as f:
        f.write(traceback.format_exc())
    print("Error occurred, wrote to error_log.txt")
