
import sys
import os
from unittest.mock import MagicMock

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'app'))
sys.path.append(os.getcwd())

# Mock
try:
    sys.modules['app.services.chart_service'] = MagicMock()
    sys.modules['app.services.chart_service'].chart_service = MagicMock()
except: pass

from app.services.generator_core import GeneratorCore

def test_integration_repair():
    # Mock LLM
    mock_llm = MagicMock()
    core = GeneratorCore(llm_engine=mock_llm)
    
    # Case 1: Standard repair (User case)
    # Long line to trigger heuristic (>50 chars)
    padding = "X" * 30
    malformed_input = f"| 1 | DB | {padding} | 通过 || 2 | Nginx | 代理 | 通过 |"
    
    cleaned = core._clean_llm_response(malformed_input)
    print("--- Case 1 Result ---")
    print(cleaned)
    if f"| 1 | DB | {padding} | 通过 |" in cleaned and "| 2 | Nginx | 代理 | 通过 |" in cleaned:
        # Check actual split (not just substring presence)
        if "\n| 2 | Nginx" in cleaned:
             print("PASS")
        else:
             print("FAIL: Substring found but not split by newline?")
    else:
        print("FAIL")

    # Case 2: In a full document context with headers
    doc_input = """
# Test

| H1 | H2 |
| -- | -- |
| V1 | V2 || V3 | V4 |
    """
    cleaned_doc = core._clean_llm_response(doc_input)
    print("\n--- Case 2 Result ---")
    print(cleaned_doc)
    if "| V1 | V2 |" in cleaned_doc and "| V3 | V4 |" in cleaned_doc:
        print("PASS")
    else:
        print("FAIL")

    # Case 3: Whitespace pattern | ||
    malformed_ws = "| A | B | || C | D |"
    cleaned_ws = core._clean_llm_response(malformed_ws)
    print("\n--- Case 3 (Whitespace) Result ---")
    print(cleaned_ws)
    if "| A | B |" in cleaned_ws and "| C | D |" in cleaned_ws:
         print("PASS")
    else:
         print("FAIL")

if __name__ == "__main__":
    test_integration_repair()
