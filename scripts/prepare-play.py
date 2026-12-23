"""WebP-копии карт для игры «Фруктозаврики». Нужен Pillow. Оригиналы не изменяются."""
from pathlib import Path
import unicodedata
from PIL import Image, ImageFilter

SITE = Path(__file__).resolve().parent.parent
SOURCE = SITE.parent / 'Фруктозаврики' / 'Новые Фруктозаврики'
TARGET = SITE / 'assets' / 'play' / 'cards'
CARDS = {
    'berry-white': 'Ягоды/Ягода белая', 'berry-pink': 'Ягоды/Ягода красная', 'berry-violet': 'Ягоды/Ягода фиолетовая', 'berry-two': 'Ягоды/2 ягоды',
    'apple': 'Фруктозаврики/Яблозаврик', 'pack': 'Фруктозаврики/Стая яблозавриков', 'raspberry': 'Фруктозаврики/Малинотопс', 'banana': 'Фруктозаврики/Бананапто',
    'coconut': 'Фруктозаврики/Кокодактиль', 'peach': 'Фруктозаврики/Персиконда', 'yoyo': 'Фруктозаврики/Йо-Йондарин', 'pineapple': 'Фруктозаврики/Ананапаха',
    'weed': 'Фруктозаврики/Сорнякон', 'kiwi': 'Фруктозаврики/Кивилион', 'leader': 'Действия/Вожак яблозавриков', 'tourists': 'Действия/Туристы',
    'newbie': 'Действия/Новенький в команде', 'rain': 'Действия/Ягодный дождь', 'swap': 'Действия/Обменный завр', 'river': 'Действия/Мультифруктовая река',
    'pear': 'Действия/Переводной грушодон', 'female': 'Действия/Самка бананаптора',
}
GOALS = {
    'goal-four': 'Цели/Собрать 4 ягоды', 'goal-mom': 'Цели/Мама яблозавриков', 'goal-collector': 'Цели/Коллекционер', 'goal-cultist': 'Цели/Культист',
    'goal-white': 'Цели/Белые ягоды', 'goal-pink': 'Цели/Розовые ягоды', 'goal-violet': 'Цели/Фиолетовые ягоды',
}

def main():
    # macOS может хранить имена файлов в разложенной форме Юникода.
    files = {unicodedata.normalize('NFC', str(path.relative_to(SOURCE).with_suffix(''))): path for path in SOURCE.rglob('*.png')}
    TARGET.mkdir(parents=True, exist_ok=True)
    for key, name in CARDS.items():
        image = Image.open(files[name]).convert('RGB')
        for suffix, width in (('', 720), ('-s', 320)):
            image.resize((width, width * 3 // 2), Image.LANCZOS).save(TARGET / f'{key}{suffix}.webp', quality=82, method=6)
    # Цветные цели нарисованы в другой пропорции, поэтому высоту берём из оригинала.
    for key, name in GOALS.items():
        image = Image.open(files[name]).convert('RGB')
        for suffix, width in (('', min(720, image.width)), ('-s', 320)):
            image.resize((width, round(image.height * width / image.width)), Image.LANCZOS).save(TARGET / f'{key}{suffix}.webp', quality=82, method=6)
    # Рубашка — лицевая сторона коробки. Фон стола — размытая Река.
    back = Image.open(files['Коробка']).convert('RGB').crop((184, 204, 586, 807))
    back.resize((400, 600), Image.LANCZOS).save(TARGET.parent / 'back.webp', quality=86, method=6)
    back.resize((240, 360), Image.LANCZOS).save(TARGET.parent / 'back-s.webp', quality=82, method=6)
    river = Image.open(files[CARDS['river']]).convert('RGB').crop((40, 190, 984, 1080)).resize((960, 905)).filter(ImageFilter.GaussianBlur(9))
    river.save(TARGET.parent / 'bg.webp', quality=70, method=6)
    print(f'{len(CARDS) + len(GOALS)} карт подготовлено.')

if __name__ == '__main__':
    main()
