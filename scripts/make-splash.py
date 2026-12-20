#!/usr/bin/env python3
"""Images de démarrage iOS (apple-touch-startup-image) de la PWA.

iOS affiche cette image entre le toucher sur l'icône et le premier affichage
de la page ; sans elle, l'écran reste blanc. Elle reproduit au pixel près
l'écran d'ouverture HTML (`AppSplash`) : fond d'accent, disque blanc de 96 pt
au centre de l'écran physique. Le relais entre les deux est donc invisible.

Génère public/splash/*.png et affiche les balises <link> à reporter dans
app/layout.tsx (tableau SPLASH_SCREENS).  pip install pillow
"""
from pathlib import Path
from PIL import Image, ImageDraw

ACCENT = (0xC0, 0x39, 0x2B)   # --accent (identique en clair et en sombre)
MARK_PT = 96                  # .app-splash-mark : 96 × 96 px CSS
# (largeur, hauteur en points, densité) des iPhone en portrait.
DEVICES = [
    (320, 568, 2), (375, 667, 2), (414, 736, 3), (375, 812, 3), (414, 896, 2),
    (414, 896, 3), (390, 844, 3), (428, 926, 3), (393, 852, 3), (430, 932, 3),
    (402, 874, 3), (440, 956, 3), (420, 912, 3),
]
OUT = Path(__file__).resolve().parent.parent / 'public/splash'
OUT.mkdir(parents=True, exist_ok=True)
SS = 4  # suréchantillonnage pour un bord de disque lissé
for w, h, d in DEVICES:
    W, H = w * d, h * d
    big = Image.new('RGB', (W * SS, H * SS), ACCENT)
    r = MARK_PT * d * SS / 2
    cx, cy = W * SS / 2, H * SS / 2
    ImageDraw.Draw(big).ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255))
    name = f'iphone-{W}x{H}.png'
    big.resize((W, H), Image.LANCZOS).save(OUT / name, optimize=True)
    print(f"  {{ w: {w}, h: {h}, dpr: {d}, src: '/splash/{name}' }},")
