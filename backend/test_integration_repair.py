
import sys
import os
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock
sys.modules['app.services.chart_service'] = MagicMock()
sys.modules['app.services.chart_service'].chart_service = MagicMock()

from app.services.generator_core import GeneratorCore

def test_integration_repair():
    # Mock LLM
    mock_llm = MagicMock()
    core = GeneratorCore(llm_engine=mock_llm)
    
    malformed_input = """
这里是前面的文本。

| 序号 | 组件 | 功能说明 | 适配测试结果 |
| :--- | :--- | :--- | :--- |
| 1 | DB | 存储 | 通过 || 2 | Nginx | 代理 | 通过 |

这里是后面的文本。
    """
    
    cleaned = core._clean_llm_response(malformed_input)
    
    print("--- Cleaned Content ---")
    print(cleaned)
    
    # Check if split
    if "| 1 | DB | 存储 | 通过 |" in cleaned and "| 2 | Nginx | 代理 | 通过 |" in cleaned:
        if "||" not in cleaned:
             print("\nTEST PASSED: Table rows split successfully.")
             return
             
    print("\nTEST FAILED: content not repaired as expected.")

if __name__ == "__main__":
    test_integration_repair()
