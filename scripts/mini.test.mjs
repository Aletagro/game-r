import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {PNG} from 'pngjs';
import jsQR from 'jsqr';
import data from '../fruktozavriki/data.js';
import {isBirthday,resultFromSearch,hybridKey,publicResultURL} from '../fruktozavriki/core.js';
const root=path.resolve(import.meta.dirname,'..');

test('every matrix cell has exactly one named hybrid and a real prepared image',async()=>{
 const source=JSON.parse(await readFile(path.join(root,'content/mini-source.json'),'utf8'));
 assert.equal(data.fruits.length,31);assert.equal(data.months.length,12);assert.equal(Object.keys(data.hybrids).length,372);
 for(const original of source.hybrids){const item=data.hybrids[hybridKey(original.day,original.month)];assert.equal(item.name,original.name);assert.equal(item.image,original.image);assert.ok((await stat(path.join(root,item.image))).size>0);}
 assert.equal(data.hybrids['03-03'].name,'Яблозаврик');assert.equal(data.hybrids['06-05'].name,'Ананапаха');assert.equal(data.fruits[20].name,'Питахайя');
});
test('birthday validation includes leap day but excludes all impossible day/month pairs',()=>{
 let valid=0;for(let month=1;month<=12;month++)for(let day=1;day<=31;day++)if(isBirthday(day,month))valid++;
 assert.equal(valid,366);assert.equal(isBirthday(29,2),true);
 for(const pair of [[30,2],[31,2],[31,4],[31,6],[31,9],[31,11],[0,1],[1,0],[1,13],[32,1],[1.5,1],['3',3]])assert.equal(isBirthday(...pair),false);
});
test('shared result links round-trip for every valid birthday; malformed links never resolve',()=>{
 for(let month=1;month<=12;month++)for(let day=1;day<=31;day++)if(isBirthday(day,month)){const url=publicResultURL(data.publicUrl,day,month);assert.deepEqual(resultFromSearch(new URL(url).search),{day,month});assert.equal(new URL(url).pathname,'/fruktozavriki/');}
 for(const search of ['','?day=3','?month=3','?day=31&month=2','?day=3x&month=3','?day=-1&month=3','?day=3.5&month=3','?day=NaN&month=3'])assert.equal(resultFromSearch(search),null);
 assert.throws(()=>publicResultURL(data.publicUrl,31,2));
});
test('the QR really decodes to the public mini-game entry point',async()=>{
 const png=PNG.sync.read(await readFile(path.join(root,'assets/mini/qr.png')));
 const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
 assert.ok(decoded,'QR must be readable');assert.equal(decoded.data,data.publicUrl);
});
test('the built mini-game is self-contained and included in the deploy file list',async()=>{
 for(const file of ['index.html','style.css','app.js','core.js','data.js'])assert.ok((await stat(path.join(root,'dist/fruktozavriki',file))).size>0);
 const index=await readFile(path.join(root,'dist/fruktozavriki/index.html'),'utf8');assert.match(index,/app\.js\?v=/);assert.match(index,/style\.css\?v=/);
 const app=await readFile(path.join(root,'dist/fruktozavriki/app.js'),'utf8');assert.match(app,/data\.js\?v=/);assert.match(app,/core\.js\?v=/);
 const {collectFiles}=await import('./deploy-core.mjs');const files=await collectFiles(path.join(root,'dist'));assert.ok(files.some(f=>f.key==='fruktozavriki/index.html'&&f.phase===2));assert.ok(files.every(f=>!f.key.includes('.env')));
});
