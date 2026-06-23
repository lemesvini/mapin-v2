#!/usr/bin/env python3
"""Generate a placeholder red map-pin PNG (no third-party deps).

Draws a classic teardrop pin (domed head + tapering point) in red with a
white center dot, supersampled 3x for smooth edges. Replace this asset with
brand art later; only the PNG at the output path matters to the app.
"""
import struct, zlib, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "assets/images/map-pin.png"
W, H = 120, 150          # final size
SS = 3                   # supersample factor
RED = (0xE1, 0x1D, 0x2A) # pin fill
WHITE = (0xFF, 0xFF, 0xFF)

cx = W / 2
cy = 52.0                # head center y
R = 46.0                 # head radius
tip_y = H - 4.0          # point tip y
hole_r = 17.0            # white center dot radius

def sample(x, y):
    if y <= cy:
        inside = (x - cx) ** 2 + (y - cy) ** 2 <= R * R
    else:
        w = R * (tip_y - y) / (tip_y - cy)
        inside = w > 0 and abs(x - cx) <= w
    if not inside:
        return (0, 0, 0, 0)
    if (x - cx) ** 2 + (y - cy) ** 2 <= hole_r * hole_r:
        return (*WHITE, 255)
    return (*RED, 255)

raw = bytearray()
for py in range(H):
    raw.append(0)  # PNG filter byte (none) per scanline
    for px in range(W):
        r = g = b = a = 0
        for sy in range(SS):
            for sx in range(SS):
                cr, cg, cb, ca = sample(px + (sx + 0.5) / SS, py + (sy + 0.5) / SS)
                r += cr * ca; g += cg * ca; b += cb * ca; a += ca
        n = SS * SS
        if a == 0:
            raw += bytes((0, 0, 0, 0))
        else:
            raw += bytes((round(r / a), round(g / a), round(b / a), round(a / n)))

def chunk(tag, data):
    c = tag + data
    return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)

png = b"\x89PNG\r\n\x1a\n"
png += chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
png += chunk(b"IEND", b"")
with open(OUT, "wb") as f:
    f.write(png)
print(f"wrote {OUT} ({W}x{H}, {len(png)} bytes)")
