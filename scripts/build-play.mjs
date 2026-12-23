import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {writeBundle} from './bundle.mjs';
const root=path.resolve(import.meta.dirname,'..'),source=path.join(root,'play');
export async function playEnabled(){return JSON.parse(await readFile(path.join(root,'content/play.json'),'utf8')).enabled===true;}
// Убирает с главной блок с кнопкой игры, если игра скрыта в content/play.json.
export async function withPlay(html){
  if(!html.includes('<!-- play:start -->')||!html.includes('<!-- play:end -->'))throw Error('Missing play markers in index.html');
  return await playEnabled()?html:html.replace(/<!-- play:start -->[\s\S]*?<!-- play:end -->/,'');
}
export async function buildPlay(dist){
  const target=path.join(dist,'play');await mkdir(target,{recursive:true});
  if(!await playEnabled()){
    // Публикация не удаляет файлы из бакета, поэтому скрытую страницу заменяем заглушкой.
    await writeFile(path.join(target,'index.html'),'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Игра скоро вернётся — GameR</title></head><body style="font:18px/1.5 Arial,sans-serif;max-width:32em;margin:15vh auto;padding:0 24px"><h1>Игра скоро вернётся</h1><p>Мы её дорабатываем.</p><a href="../">На сайт GameR</a></body></html>');
    console.log('Play page: hidden.');return;
  }
  const script=await writeBundle(source),css=await readFile(path.join(source,'style.css'),'utf8'),html=await readFile(path.join(source,'index.html'),'utf8');
  const version=createHash('sha256').update(script+css+html).digest('hex').slice(0,10);
  await writeFile(path.join(target,'bundle.js'),script);await writeFile(path.join(target,'style.css'),css);
  await writeFile(path.join(target,'index.html'),html.replace('href="style.css"',`href="style.css?v=${version}"`).replace('src="bundle.js"',`src="bundle.js?v=${version}"`));
  console.log(`Play page: version ${version}.`);
}
