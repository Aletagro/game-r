"""Read the names matrix and make web copies without changing source artwork."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse, json, re
import openpyxl
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]

def prepare(source):
    sheet=openpyxl.load_workbook(source/'Fruktozavriki_names_matrix.xlsx',read_only=True,data_only=True).worksheets[0]
    rows=list(sheet.iter_rows(values_only=True))
    assert len(rows)==33 and len(rows[0])==13, 'Expected a 31 × 12 names matrix with two header rows'
    fruits=[];months=[];hybrids=[]
    for month in range(1,13):
        animal=rows[0][month].strip()
        directory=next(p for p in (source/'Гибриды').iterdir() if p.name.strip()==animal)
        animalfile=next(p for p in (source/'Животные').glob('*.png') if p.stem.strip()==animal)
        months.append({'month':month,'name':rows[1][month].strip(),'animal':animal,'source':str(animalfile.relative_to(source)),'image':f'assets/mini/animals/{month:02}.webp'})
        indexed={int(p.name.split('-')[0]):p for p in directory.glob('*.png')}
        assert set(indexed)==set(range(1,32)), f'Missing or duplicated day in {directory.name}'
        for row in rows[2:]:
            day=int(re.match(r'\d+',str(row[0]))[0]);name=row[month]
            assert isinstance(name,str) and name.strip(), f'Missing name at day {day}, month {month}'
            hybrids.append({'day':day,'month':month,'name':name.strip(),'source':str(indexed[day].relative_to(source)),'image':f'assets/mini/hybrids/{month:02}/{day:02}.webp'})
    for row in rows[2:]:
        day=int(re.match(r'\d+',str(row[0]))[0]);name=re.sub(r'^\d+\s*','',row[0]);image=next(p for p in (source/'Фрукты').glob('*.png') if int(p.name.split('-')[0])==day)
        fruits.append({'day':day,'name':name,'source':str(image.relative_to(source)),'image':f'assets/mini/fruits/{day:02}.webp'})
    manifest={'source_workbook':'Fruktozavriki_names_matrix.xlsx','public_url':'https://game-r.website.yandexcloud.net/fruktozavriki/','fruits':fruits,'months':months,'hybrids':hybrids}
    (ROOT/'content').mkdir(exist_ok=True)
    (ROOT/'content/mini-source.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    def convert(item):
        target=ROOT/item['image'];target.parent.mkdir(parents=True,exist_ok=True)
        with Image.open(source/item['source']) as original:
            image=ImageOps.exif_transpose(original)
            limit=320 if '/fruits/' in item['image'] else 900 if '/animals/' in item['image'] else 1100
            image.thumbnail((limit,limit),Image.Resampling.LANCZOS)
            if image.mode not in ('RGB','RGBA'):image=image.convert('RGB')
            image.save(target,'WEBP',quality=85,method=6)
        return target.stat().st_size
    with ThreadPoolExecutor(max_workers=4) as pool:sizes=list(pool.map(convert,fruits+months+hybrids))
    print(f'Prepared {len(fruits)} fruits, {len(months)} animals, {len(hybrids)} hybrids: {sum(sizes)/1024/1024:.1f} MB. Source files unchanged.')

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--source',type=Path,default=ROOT.parent/'Фруктозаврики/Мини-игра');args=parser.parse_args();prepare(args.source)
