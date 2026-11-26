# Genera los íconos de la app (pwa/icon-*.png): un disparador cromado con anillo rojo de luz de seguridad.
# Uso:  python herramientas/iconos.py
from pathlib import Path
from PIL import Image, ImageDraw

BG = (17, 16, 14)          # cuero negro de la cámara
SAFELIGHT = (207, 58, 44)  # luz de seguridad del cuarto oscuro
CHROME = (217, 212, 202)   # metal del disparador
CHROME_HI = (245, 242, 235)
OUT = Path(__file__).resolve().parent.parent / "pwa"


def icono(size, maskable=False):
    s = size * 4  # supermuestreo para bordes suaves
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    # En íconos "maskable" el sistema recorta un círculo: el dibujo va en el 60 % central.
    r = s * (0.26 if maskable else 0.32)
    c = s / 2
    ring = r * 0.12
    d.ellipse([c - r - ring * 2, c - r - ring * 2, c + r + ring * 2, c + r + ring * 2], fill=SAFELIGHT)  # anillo rojo
    d.ellipse([c - r - ring, c - r - ring, c + r + ring, c + r + ring], fill=BG)
    d.ellipse([c - r, c - r, c + r, c + r], fill=CHROME)                                             # disparador cromado
    d.ellipse([c - r * 0.52, c - r * 0.62, c + r * 0.52, c + r * 0.42], fill=CHROME_HI)               # brillo del metal
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
icono(192).save(OUT / "icon-192.png")
icono(512).save(OUT / "icon-512.png")
icono(512, maskable=True).save(OUT / "icon-maskable-512.png")
icono(180).save(OUT / "apple-touch-icon.png")
print("Íconos listos en", OUT)
