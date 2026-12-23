"""Страницы свёрстанных правил для окна «Как играть»: целиком и, для телефона, одной колонкой.
Нужны Pillow и pdftoppm (poppler). Координаты колонок заданы для страницы шириной 910 точек: если вёрстка изменится, их нужно поправить."""
from pathlib import Path
import subprocess
import sys
import tempfile
from PIL import Image

SITE = Path(__file__).resolve().parent.parent
PDF = Path(sys.argv[1]) if len(sys.argv) > 1 else SITE.parent / 'Фруктозаврики' / 'Новые Фруктозаврики' / 'Правила.pdf'
TARGET = Path(sys.argv[2]) if len(sys.argv) > 2 else SITE / 'assets' / 'play'
# (слева, сверху, справа, снизу); шапка ужимается до ширины колонки
COLUMNS = {1: [(0, 0, 910, 257), (26, 272, 446, 884), (454, 272, 874, 888), (46, 896, 450, 1062), (456, 936, 860, 1062), (46, 1074, 863, 1178)], 2: [(0, 0, 910, 156), (26, 170, 446, 1024), (454, 170, 874, 980)]}

with tempfile.TemporaryDirectory() as folder:
    subprocess.run(['pdftoppm', '-r', '220', '-png', str(PDF), f'{folder}/p'], check=True)
    for number, boxes in COLUMNS.items():
        page = Image.open(f'{folder}/p-{number}.png').convert('RGB')
        page.resize((1400, round(page.height * 1400 / page.width)), Image.LANCZOS).save(TARGET / f'rules-{number}.webp', quality=84, method=6)
        scale, width = page.width / 910, 840
        parts = [page.crop(tuple(round(value * scale) for value in box)) for box in boxes]
        parts = [part.resize((width, round(part.height * width / part.width)), Image.LANCZOS) for part in parts]
        column = Image.new('RGB', (width, sum(part.height for part in parts)), page.getpixel((8, round(600 * scale))))
        top = 0
        for part in parts:
            column.paste(part, (0, top)); top += part.height
        column.save(TARGET / f'rules-{number}-m.webp', quality=82, method=6)
