"""Prepare website copies; never modify the original artwork in ../../images."""
import json
import shutil
from pathlib import Path
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / 'images'
games = json.loads((ROOT / 'content/games.json').read_text())

def export(source, target, max_side=1600):
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original)
        image.thumbnail((max_side, max_side))
        if image.mode not in ('RGB', 'RGBA'): image = image.convert('RGB')
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, 'WEBP', quality=83, method=6)

for game in games.values():
    directory = SOURCE / game['source_folder']
    for item in game['images']:
        export(directory / item['source'], ROOT / item['asset'])

# Keep the supplied PNG logo unchanged, including its transparency.
shutil.copyfile(SOURCE / 'logo.png', ROOT / 'assets/logo.png')

# Artwork outside the portfolio: aliases keep the existing narrative intact.
aliases = {
    'anton': 'Антон.jpg', 'nikita': 'Никита.jpeg',
    'hero-workshop': 'Урал. Горные Мастера/12 2.png',
    'forest': 'Урал/12.png', 'mountains': 'Урал/14.png',
    'map': 'Урал. Бажовские Места/Урал_Путешественники_Поле.png',
    'mountain-masters': 'Урал. Горные Мастера/Горные Мастера.png',
    'bazhov-places': 'Урал. Бажовские Места/Бажовские Места.png',
    'ural': 'Урал/Снимок экрана — 2026-12-13 в 15.06.15.png',
    'kingdom': 'Квадратное Королевство/CHQ7KaHTin4.jpg',
    'craftsman': 'Урал/Мастер.png', 'dragon-eye': 'Урал. Бажовские Места/26.png',
    'journey': 'Урал/6.png',
}
for name, source in aliases.items(): export(SOURCE / source, ROOT / 'assets' / (name + '.webp'), 1800)
print(f'Prepared {sum(len(game["images"]) for game in games.values())} gallery images across {len(games)} games.')
