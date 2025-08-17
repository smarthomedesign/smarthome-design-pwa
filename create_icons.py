#!/usr/bin/env python3
"""
Create PWA Icons for Smart Home Design
Generates all required icon sizes for the PWA
"""

from PIL import Image, ImageDraw, ImageFont
import os

def create_icon(size):
    """Create an icon with the specified size"""
    # Create a new image with blue background
    img = Image.new('RGB', (size, size), color='#2563eb')
    draw = ImageDraw.Draw(img)
    
    # Try to use a system font, fallback to default if not available
    try:
        # Try different font paths for Windows
        font_paths = [
            'C:/Windows/Fonts/arial.ttf',
            'C:/Windows/Fonts/Arial.ttf',
            '/System/Library/Fonts/Arial.ttf',  # macOS
            '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'  # Linux
        ]
        
        font = None
        for font_path in font_paths:
            if os.path.exists(font_path):
                font = ImageFont.truetype(font_path, size // 4)
                break
        
        if font is None:
            # Use default font
            font = ImageFont.load_default()
    except:
        # Fallback to default font
        font = ImageFont.load_default()
    
    # Calculate text position (center)
    text = "SHD"
    bbox = draw.textbbox((0, 0), text, font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]
    
    x = (size - text_width) // 2
    y = (size - text_height) // 2
    
    # Draw white text
    draw.text((x, y), text, fill='white', font=font)
    
    return img

def main():
    """Generate all required PWA icons"""
    # Icon sizes required by the PWA
    sizes = [72, 96, 128, 144, 152, 192, 384, 512]
    
    # Ensure icons directory exists
    icons_dir = 'icons'
    if not os.path.exists(icons_dir):
        os.makedirs(icons_dir)
    
    print("Creating PWA icons for Smart Home Design...")
    
    for size in sizes:
        filename = f"icon-{size}x{size}.png"
        filepath = os.path.join(icons_dir, filename)
        
        print(f"Creating {filename}...")
        icon = create_icon(size)
        icon.save(filepath, 'PNG')
        print(f"✅ Created {filename}")
    
    print(f"\n🎉 Successfully created {len(sizes)} PWA icons!")
    print("Icons are now ready for the Smart Home Design PWA.")

if __name__ == "__main__":
    main()
