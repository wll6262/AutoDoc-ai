from PIL import Image, ImageDraw, ImageFont
import os

def create_gradient(width, height, start_color, end_color):
    base = Image.new('RGB', (width, height), start_color)
    top = Image.new('RGB', (width, height), end_color)
    mask = Image.new('L', (width, height))
    mask_data = []
    for y in range(height):
        for x in range(width):
            mask_data.append(int(255 * (y / height)))
    mask.putdata(mask_data)
    base.paste(top, (0, 0), mask)
    return base

def generate_icon():
    size = 256
    # Deep Blue (0, 50, 100) to Cyan (0, 200, 255)
    img = create_gradient(size, size, (0, 30, 80), (0, 150, 220))
    d = ImageDraw.Draw(img)
    
    # Draw a simple border
    d.rectangle([10, 10, size-10, size-10], outline=(255, 255, 255), width=8)
    
    # Draw "AI" text (simulated with shapes if font missing, but let's try path)
    # A
    d.polygon([(60, 200), (128, 50), (196, 200)], outline=(255, 255, 255), width=15)
    d.line([(95, 130), (160, 130)], fill=(255, 255, 255), width=15)
    
    # Save
    output_path = os.path.join("backend", "app", "icon.ico")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    img.save(output_path, format='ICO', sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    print(f"Icon created at {output_path}")

if __name__ == "__main__":
    generate_icon()
