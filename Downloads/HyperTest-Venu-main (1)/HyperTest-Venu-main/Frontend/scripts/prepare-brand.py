"""Trace the supplied reference into real paths; no font or embedded bitmap.

Run with the original reference path as the first argument. Pillow is only
needed for this offline preparation step, never by the frontend.
"""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import sys

source = Image.open(sys.argv[1]).convert('RGB')
out = Path('src/assets/brand')
out.mkdir(parents=True, exist_ok=True)
W, H = source.size

def mask(predicate):
    m = Image.new('L', (W, H))
    m.putdata([255 if predicate(x, y, *source.getpixel((x, y))) else 0
               for y in range(H) for x in range(W)])
    return m.filter(ImageFilter.GaussianBlur(.65)).point(lambda p: 255 if p >= 128 else 0)

def simplify(points, tolerance=.65):
    if len(points) <= 2:
        return points
    a, b = points[0], points[-1]
    dx, dy = b[0]-a[0], b[1]-a[1]
    den = dx*dx+dy*dy
    distances = []
    for x, y in points[1:-1]:
        t = max(0, min(1, ((x-a[0])*dx+(y-a[1])*dy)/den)) if den else 0
        distances.append((x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2)
    if not distances or max(distances) <= tolerance*tolerance:
        return [a,b]
    i = distances.index(max(distances))+1
    return simplify(points[:i+1])+simplify(points[i:])[1:]

def trace(m):
    p = m.load()
    edges = {}
    def edge(a,b): edges.setdefault(a, []).append(b)
    for y in range(H):
        for x in range(W):
            if not p[x,y]: continue
            if y == 0 or not p[x,y-1]: edge((x,y),(x+1,y))
            if x == W-1 or not p[x+1,y]: edge((x+1,y),(x+1,y+1))
            if y == H-1 or not p[x,y+1]: edge((x+1,y+1),(x,y+1))
            if x == 0 or not p[x-1,y]: edge((x,y+1),(x,y))
    paths = []
    while edges:
        start = next(iter(edges))
        loop = [start]
        while True:
            a = loop[-1]
            b = edges[a].pop()
            if not edges[a]: del edges[a]
            loop.append(b)
            if b == start: break
        if len(loop) < 20: continue
        middle = len(loop)//2
        loop = simplify(loop[:middle+1])+simplify(loop[middle:])[1:]
        paths.append('M'+' '.join(f'{x},{y}' for x,y in loop)+'Z')
    return ''.join(paths)

bag = mask(lambda x,y,r,g,b: x < 475 and g > r*1.3 and g > b*1.1 and g < 220)
lime = mask(lambda x,y,r,g,b: x < 475 and g > 130 and r > 45 and r < 160 and b < 100 and g > r*1.4)
word = mask(lambda x,y,r,g,b: 480 <= x < 1180 and g < 150 and g > r*1.2 and b < 130)
pe = mask(lambda x,y,r,g,b: x >= 1180 and g > r*1.4 and g > b*1.5 and r < 130)
# Flood the enclosed Z counter only; the handle counter stays transparent.
white = Image.new('L', (W,H))
white.paste(255, (150,215,400,420))
for y in range(215,420):
    for x in range(150,400):
        r,g,b = source.getpixel((x,y))
        if min(r,g,b) < 210: white.putpixel((x,y),0)
ImageDraw.floodfill(white, (151,216), 128)
white = white.point(lambda p: 255 if p == 255 else 0)
# Keep only the white region connected to the Z.
ImageDraw.floodfill(white, (250,245), 128)
white = white.point(lambda p: 255 if p == 128 else 0)
handle = mask(lambda x,y,r,g,b: 200 < x < 375 and y < 205 and g > r*1.3 and g < 115 and b < 100)
layers = [(bag,'#066344'), (lime,'#70b62b'), (white,'#ffffff'), (handle,'#075038'), (word,'#053b2b'), (pe,'#289900')]
paths = [f'<path fill="{color}" fill-rule="evenodd" d="{trace(m)}"/>' for m,color in layers]
def svg(view, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"><title>ZayloPe</title>{body}</svg>\n'
(out/'zaylope-logo.svg').write_text(svg('96 86 1412 374',''.join(paths)))
icon = svg('96 86 376 374',''.join(paths[:4]))
(out/'zaylope-icon.svg').write_text(icon)
Path('public/favicon.svg').write_text(icon)
(out/'favicon.svg').write_text(icon)
# Raster fallbacks retain the original sampled palette and antialiased masks.
rgba = Image.new('RGBA', (W,H))
for m,color in layers:
    rgba.alpha_composite(Image.composite(Image.new('RGBA',(W,H),color),Image.new('RGBA',(W,H)),m))
rgba.crop((96,86,1508,460)).save(out/'zaylope-logo.png', optimize=True)
icon_rgba = rgba.crop((96,86,472,460))
icon_rgba.save(out/'zaylope-icon.png', optimize=True)
for size,name in [(32,'favicon-32x32.png'),(180,'apple-touch-icon.png'),(192,'app-icon-192.png'),(512,'app-icon-512.png')]:
    canvas = Image.new('RGBA',(size,size))
    thumb = icon_rgba.copy()
    thumb.thumbnail((round(size*.9),round(size*.9)),Image.Resampling.LANCZOS)
    canvas.alpha_composite(thumb,((size-thumb.width)//2,(size-thumb.height)//2))
    canvas.save(out/name,optimize=True)
    canvas.save(Path('public')/name,optimize=True)
print('Prepared path-only SVGs and transparent PNG fallbacks in',out)
