#!/usr/bin/env python3
"""Sous-ensemble de la police Tabler Icons : seulement les icônes utilisées.

La police complète pèse ~865 Ko (woff2) pour 5 000 icônes ; l'app en emploie
une centaine. Ce script relève les noms d'icônes présents dans le code
(`ti-nom` et toute chaîne littérale qui est exactement un nom d'icône, pour
les noms construits dynamiquement : `ti-${icon}`), puis génère :
  - public/fonts/tabler-icons-subset.woff2
  - app/tabler-icons.css (classes .ti-* correspondantes)

À relancer après l'ajout d'une icône (sinon elle s'affiche vide) :
  pip install fonttools brotli
  python3 scripts/subset-icons.py
"""
import hashlib, re, tempfile, urllib.request
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from pathlib import Path

VERSION = '3.19.0'
CDN = f'https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@{VERSION}/dist'
ROOT = Path(__file__).resolve().parent.parent
# Icônes toujours incluses (employées hors des fichiers scannés, p. ex. contenu utilisateur).
EXTRA = {'file', 'file-text', 'link', 'x', 'check'}

css = urllib.request.urlopen(f'{CDN}/tabler-icons.min.css').read().decode()
glyphs = dict(re.findall(r'\.ti-([a-z0-9-]+):before\{content:"\\([0-9a-f]+)"\}', css))

used = set(EXTRA)
for path in list(ROOT.glob('app/**/*')) + list(ROOT.glob('lib/**/*')) + list(ROOT.glob('public/*.html')):
    if path.suffix not in {'.ts', '.tsx', '.js', '.jsx', '.css', '.html'} or path.name == 'tabler-icons.css':
        continue
    text = path.read_text(encoding='utf8', errors='ignore')
    used.update(re.findall(r'\bti-([a-z0-9]+(?:-[a-z0-9]+)*)', text))
    used.update(re.findall(r'''['"`]([a-z0-9]+(?:-[a-z0-9]+)*)['"`]''', text))
names = sorted(n for n in used if n in glyphs)

with tempfile.TemporaryDirectory() as tmp:
    full = Path(tmp) / 'tabler-icons.woff2'
    full.write_bytes(urllib.request.urlopen(f'{CDN}/fonts/tabler-icons.woff2').read())
    out = ROOT / 'public/fonts/tabler-icons-subset.woff2'
    out.parent.mkdir(parents=True, exist_ok=True)
    font = TTFont(full)
    # La table GSUB (ligatures par nom) de cette police est mal formée pour
    # fontTools, et l'app ne s'en sert pas : on n'emploie que les codes.
    for tag in ('GSUB', 'GPOS', 'GDEF'):
        if tag in font: del font[tag]
    subsetter = Subsetter(Options(flavor='woff2'))
    subsetter.populate(unicodes=[int(glyphs[n], 16) for n in names])
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(out)

# Empreinte dans l'URL : le service worker sert /fonts/ depuis son cache, une
# police régénérée doit donc changer d'adresse.
version = hashlib.sha1(out.read_bytes()).hexdigest()[:8]
rules = ''.join(f'.ti-{n}:before{{content:"\\{glyphs[n]}"}}\n' for n in names)
(ROOT / 'app/tabler-icons.css').write_text(
    f'/* Tabler Icons {VERSION} (MIT) — sous-ensemble généré par scripts/subset-icons.py, ne pas modifier à la main. */\n'
    '@font-face{font-family:"tabler-icons";font-style:normal;font-weight:400;font-display:block;'
    'src:url("/fonts/tabler-icons-subset.woff2?v='+version+'") format("woff2")}\n'
    '.ti{font-family:"tabler-icons"!important;speak:none;font-style:normal;font-weight:normal;font-variant:normal;'
    'text-transform:none;line-height:1;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}\n'
    + rules, encoding='utf8')
print(f'{len(names)} icônes, {out.stat().st_size // 1024} Ko')
