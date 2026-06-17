import subprocess
import os
from pathlib import Path

# Use the existing mmd file
mmd_file = Path(r"d:\antigravity-all\AutoDoc-AI\backend\uploads\charts\00c62d48-d794-4a36-92c4-6af5032d35ad.mmd")
output_file = Path("test_verify.png")

cmd = f'npx -y -p @mermaid-js/mermaid-cli mmdc -i "{mmd_file}" -o "{output_file}" -b white'

print(f"Running command: {cmd}")
try:
    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=60)
    print(f"Return Code: {res.returncode}")
    print(f"Stdout:\n{res.stdout}")
    print(f"Stderr:\n{res.stderr}")
except subprocess.TimeoutExpired:
    print("Optimization: Command timed out after 60s")
except Exception as e:
    print(f"Error: {e}")
