from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import os
import math

def draw_rounded_rect(img, rect, radius, color):
    """Draw a rounded rectangle with anti-aliasing"""
    multiplier = 4
    w, h = rect[2] - rect[0], rect[3] - rect[1]
    
    # Create high-res mask for anti-aliasing
    mask = Image.new('L', (w * multiplier, h * multiplier), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((0, 0, w * multiplier, h * multiplier), radius=radius * multiplier, fill=255)
    
    # Resize mask
    mask = mask.resize((w, h), Image.Resampling.LANCZOS)
    
    # Create colored rectangle
    colored_rect = Image.new('RGBA', (w, h), color)
    img.paste(colored_rect, (rect[0], rect[1]), mask)

def draw_gradient_rounded_rect(img, rect, radius, start_color, end_color):
    """Draw a rounded rectangle with a linear gradient"""
    w, h = rect[2] - rect[0], rect[3] - rect[1]
    
    # Create gradient
    base = Image.new('RGBA', (w, h), start_color)
    top = Image.new('RGBA', (w, h), end_color)
    mask = Image.new('L', (w, h))
    mask_data = []
    for y in range(h):
        for x in range(w):
            # Diagonal gradient
            p = (x + y) / (w + h)
            mask_data.append(int(255 * p))
    mask.putdata(mask_data)
    gradient = Image.composite(top, base, mask)
    
    # Create rounded mask
    rounded_mask = Image.new('L', (w * 4, h * 4), 0)
    draw = ImageDraw.Draw(rounded_mask)
    draw.rounded_rectangle((0, 0, w * 4, h * 4), radius=radius * 4, fill=255)
    rounded_mask = rounded_mask.resize((w, h), Image.Resampling.LANCZOS)
    
    img.paste(gradient, (rect[0], rect[1]), rounded_mask)

def generate_premium_icon():
    size = 512
    padding = 40
    radius = 100
    
    # Transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    
    # 1. Drop Shadow (Soft)
    shadow_offset = 15
    shadow_layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw_rounded_rect(shadow_layer, 
                      (padding + shadow_offset, padding + shadow_offset, size - padding + shadow_offset, size - padding + shadow_offset), 
                      radius, (0, 0, 0, 80))
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(20))
    img = Image.alpha_composite(img, shadow_layer)
    
    # 2. Main Body (Electric Blue to Purple Gradient)
    # #4364F7 (67, 100, 247) -> #6FB1FC (111, 177, 252) -> #9340FF (147, 64, 255)
    draw_gradient_rounded_rect(img, 
                               (padding, padding, size - padding, size - padding), 
                               radius, 
                               (30, 80, 255, 255),  # Deep Blue
                               (160, 60, 255, 255)) # Violet
    
    # 3. Inner Glow / Shine (Glass effect top-left)
    highlight_layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(highlight_layer)
    # Define a smaller rounded rect for highlight
    inset = 10
    # We simulate a gradient stroke or overlay
    # This is simplified: A white semi-transparent circle at top left
    d.ellipse((padding, padding, size//2, size//2), fill=(255, 255, 255, 40))
    
    # 4. The "AI" Text / Symbol
    # Since we can't guarantee fonts, we draw a stylized "A" path
    symbol_layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(symbol_layer)
    
    # Coordinates for "A"
    cx, cy = size // 2, size // 2
    w = 180
    h = 220
    top = (cx, cy - h//2 - 20)
    bottom_left = (cx - w//2, cy + h//2 - 20)
    bottom_right = (cx + w//2, cy + h//2 - 20)
    bar_left = (cx - w//4, cy + 20)
    bar_right = (cx + w//4, cy + 20)
    
    # Thick white lines
    stroke = 35
    sd.line([bottom_left, top, bottom_right], fill=(255, 255, 255, 240), width=stroke, joint='curve')
    sd.line([bar_left, bar_right], fill=(255, 255, 255, 240), width=stroke)
    
    # Add a "Spark" dot
    spark_pos = (cx + w//2 + 20, cy - 40)
    r_spark = 25
    sd.ellipse((spark_pos[0]-r_spark, spark_pos[1]-r_spark, spark_pos[0]+r_spark, spark_pos[1]+r_spark), fill=(255, 255, 255, 255))
    
    # Composite Symbol
    img = Image.alpha_composite(img, symbol_layer)
    
    # Save
    output_path = os.path.join("backend", "app", "icon.ico")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    img.save(output_path, format='ICO', sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    print(f"Premium Icon created at {output_path}")

if __name__ == "__main__":
    generate_premium_icon()
