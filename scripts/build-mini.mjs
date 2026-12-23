import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import QRCode from 'qrcode';
const root=path.resolve(import.meta.dirname,'..');
export async function buildMini(dist){
  const source=JSON.parse(await readFile(path.join(root,'content/mini-source.json'),'utf8'));
  if(source.fruits.length!==31||source.months.length!==12||source.hybrids.length!==372)throw Error('Incomplete mini-game matrix');
  const all=[...source.fruits,...source.months,...source.hybrids];
  for(const item of all)await readFile(path.join(root,item.image));
  const data={publicUrl:source.public_url,fruits:source.fruits.map(({day,name,image})=>({day,name,image})),months:source.months.map(({month,name,animal,image})=>({month,name,animal,image})),hybrids:{}};
  for(const {day,month,name,image} of source.hybrids){const key=`${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;if(data.hybrids[key])throw Error('Duplicate mini-game key');data.hybrids[key]={day,month,name,image};}
  const code=`// Generated from the supplied names matrix. Do not edit by hand.\nexport default ${JSON.stringify(data)};\n`;
  const sourceDirectory=path.join(root,'fruktozavriki');
  await writeFile(path.join(sourceDirectory,'data.js'),code);
  const qrPath=path.join(root,'assets/mini/qr.png');
  await QRCode.toFile(qrPath,source.public_url,{width:492,margin:4,errorCorrectionLevel:'M',color:{dark:'#173d2b',light:'#ffffff'}});
  const files=await readdir(sourceDirectory);let versionContent='';
  for(const file of files)if(/\.(?:js|css)$/.test(file))versionContent+=await readFile(path.join(sourceDirectory,file),'utf8');
  const version=createHash('sha256').update(versionContent).digest('hex').slice(0,10);
  const target=path.join(dist,'fruktozavriki');await mkdir(target,{recursive:true});
  for(const file of ['style.css','app.js','core.js','data.js']){
    let contents=await readFile(path.join(sourceDirectory,file),'utf8');
    if(file==='app.js')contents=contents.replace("'./data.js'",`'./data.js?v=${version}'`).replace("'./core.js'",`'./core.js?v=${version}'`);
    await writeFile(path.join(target,file),contents);
  }
  const html=(await readFile(path.join(sourceDirectory,'index.html'),'utf8')).replace('href="style.css"',`href="style.css?v=${version}"`).replace('src="app.js"',`src="app.js?v=${version}"`);
  await writeFile(path.join(target,'index.html'),html);
  console.log(`Mini-game: 372 named hybrids, local QR generated; version ${version}.`);
}
