from PIL import Image
import os

def convert_to_icon():
    # Input path: The generated artifact
    input_path = r"C:/Users/62624/.gemini/antigravity/brain/a13ab2b4-7fdd-4be8-a18c-edd8fda2ee21/ai_workstation_logo_1766801089465.png"
    
    # Output path
    output_path = os.path.join("backend", "app", "icon.ico")
    
    if not os.path.exists(input_path):
        print(f"Error: Input file not found at {input_path}")
        return

    try:
        img = Image.open(input_path)
        
        # Ensure directory exists
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        
        # Save as ICO with multiple sizes
        img.save(output_path, format='ICO', sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
        print(f"Successfully converted PNG to Icon at: {output_path}")
    except Exception as e:
        print(f"Failed to convert icon: {e}")

if __name__ == "__main__":
    convert_to_icon()
