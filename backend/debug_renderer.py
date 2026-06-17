
import sys
import os
from pathlib import Path

# Add project root to path
sys.path.append(str(Path(__file__).parent))

from app.services.generator_core import MarkdownToDocxRenderer

# Load from actual JSON map
import json
try:
    with open("uploads/style_templates/style_mapping.json", "r", encoding="utf-8") as f:
        STYLE_MAP = json.load(f)
        print("DEBUG: Loaded STYLE_MAP from json:", STYLE_MAP)
except Exception as e:
    print("DEBUG: Failed to load style_mapping.json:", e)
    STYLE_MAP = { "table": "Table Grid" } # Fallback

# Redirect stdout to a file for capturing
# Simple redirection to avoid complexity
sys.stdout = open("debug_output.txt", "w", encoding="utf-8")

def run_debug(markdown_content):
    print("Initializing Renderer...")
    
    # Try to load the uploaded template
    template_path = Path("uploads/style_templates/current_style_template.docx")
    if not template_path.exists():
        print("Warning: Template not found at uploads/style_templates/current_style_template.docx")
        print("Using default blank document.")
        template_path = None
    else:
        print(f"Using template: {template_path.absolute()}")

    # Initialize renderer
    try:
        renderer = MarkdownToDocxRenderer(style_map=STYLE_MAP, template_path=template_path)
        
        # Print available styles in renderer map for debugging
        print(f"Renderer initialized. Loaded {len(renderer.doc_styles_map)} style keys.")
        
        # Dump all keys to log
        print("--- DUMPING KEYS ---")
        for k in renderer.doc_styles_map.keys():
            print(f"Key: '{k}' (Type: {type(k)}) -> Style: {renderer.doc_styles_map[k].name}")
        print("--- END DUMP ---")
        
        # Check specific key
        test_style_name = STYLE_MAP.get("h1", "Heading 1")
        if test_style_name in renderer.doc_styles_map:
            print(f"FOUND '{test_style_name}' in map!")
        else:
            print(f"WARNING: '{test_style_name}' NOT FOUND in map!")
            
        print("Rendering content...")
        renderer.render(markdown_content)
        
        output_path = Path("debug_output_chart.docx")
        renderer.save(output_path)
        print(f"Success! Document saved to: {output_path.absolute()}")
        
    except Exception as e:
        print(f"Error during rendering: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    content = ""
    if len(sys.argv) > 1:
        # Read from file if argument provided
        with open(sys.argv[1], 'r', encoding='utf-8') as f:
            content = f.read()
    else:
        # Read from stdin
        print("Please provide markdown content via stdin (Ctrl+Z or Ctrl+D to end):")
        content = sys.stdin.read()
        
    print(f"DEBUG: Reading content length: {len(content)}")
    run_debug(content)
