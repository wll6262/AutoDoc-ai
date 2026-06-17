import subprocess

try:
    print("Checking npx version...")
    result = subprocess.run("npx --version", shell=True, capture_output=True, text=True)
    print(f"Return Code: {result.returncode}")
    print(f"Stdout: {result.stdout}")
    print(f"Stderr: {result.stderr}")
except Exception as e:
    print(f"Error: {e}")
