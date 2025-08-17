#!/usr/bin/env python3
"""
Create Simple PWA Icons for Smart Home Design
Generates basic SVG icons that can be converted to PNG
"""

import os

def create_svg_icon(size):
    """Create an SVG icon with the specified size"""
    svg_content = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="{size}" height="{size}" fill="#2563eb"/>
  <text x="{size//2}" y="{size//2}" font-family="Arial, sans-serif" font-size="{size//4}" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="white">SHD</text>
</svg>'''
    return svg_content

def main():
    """Generate all required PWA icons as SVG files"""
    # Icon sizes required by the PWA
    sizes = [72, 96, 128, 144, 152, 192, 384, 512]
    
    # Ensure icons directory exists
    icons_dir = 'icons'
    if not os.path.exists(icons_dir):
        os.makedirs(icons_dir)
    
    print("Creating PWA icons for Smart Home Design...")
    
    for size in sizes:
        filename = f"icon-{size}x{size}.svg"
        filepath = os.path.join(icons_dir, filename)
        
        print(f"Creating {filename}...")
        svg_content = create_svg_icon(size)
        
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(svg_content)
        
        print(f"✅ Created {filename}")
    
    print(f"\n🎉 Successfully created {len(sizes)} SVG icons!")
    print("Note: These are SVG icons. For PNG icons, you can:")
    print("1. Open the SVG files in a browser")
    print("2. Right-click and save as PNG")
    print("3. Or use an online SVG to PNG converter")

if __name__ == "__main__":
    main()
