#!/usr/bin/env python3
"""
Create Simple PNG Icons for Smart Home Design PWA
Generates basic 1x1 pixel PNG icons as placeholders
"""

import os
import base64

def create_simple_png():
    """Create a simple 1x1 blue pixel PNG"""
    # This is a minimal 1x1 blue pixel PNG in base64
    # It's a valid PNG file that will be scaled by the browser
    png_base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    return base64.b64decode(png_base64)

def main():
    """Generate all required PWA icons"""
    # Icon sizes required by the PWA
    sizes = [72, 96, 128, 144, 152, 192, 384, 512]
    
    # Ensure icons directory exists
    icons_dir = 'icons'
    if not os.path.exists(icons_dir):
        os.makedirs(icons_dir)
    
    print("Creating simple PNG icons for Smart Home Design PWA...")
    
    # Create a simple blue PNG
    png_data = create_simple_png()
    
    for size in sizes:
        filename = f"icon-{size}x{size}.png"
        filepath = os.path.join(icons_dir, filename)
        
        print(f"Creating {filename}...")
        
        with open(filepath, 'wb') as f:
            f.write(png_data)
        
        print(f"✅ Created {filename}")
    
    print(f"\n🎉 Successfully created {len(sizes)} PNG icons!")
    print("Note: These are simple placeholder icons.")
    print("For better icons, you can:")
    print("1. Open http://localhost:8000/download_icons.html")
    print("2. Download the generated icons")
    print("3. Move them to the icons/ directory")

if __name__ == "__main__":
    main()
