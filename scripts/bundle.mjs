// Собирает модули страницы в один обычный скрипт. Модули браузер не загружает с диска (file://),
// а обычный скрипт работает и на сервере, и при открытии index.html из папки.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function bundle(entry){
  const done=new Set(),parts=[];
  const defaultName=file=>'default_'+path.basename(file).replace(/\W/g,'_');
  async function add(file){
    if(done.has(file))return;done.add(file);
    let code=await readFile(file,'utf8');
    const imports=[...code.matchAll(/^import\s+(.+?)\s+from\s+'(\.[^']+)';[^\S\n]*\n?/gm)];
    for(const [statement,names,source] of imports){
      const target=path.resolve(path.dirname(file),source);await add(target);
      // Всё живёт в одной области видимости, поэтому переименования (as) не поддерживаем.
      if(/\sas\s/.test(names))throw Error(`Unsupported import: ${statement}`);
      code=code.replace(statement,names.startsWith('{')?'':`const ${names} = ${defaultName(target)};\n`);
    }
    code=code.replace(/^export default /m,`const ${defaultName(file)} = `).replace(/^export (?=(?:async )?(?:const|let|class|function)\b)/gm,'');
    if(/^(?:import|export)\b/m.test(code))throw Error(`Unsupported module syntax in ${file}`);
    parts.push(code.trim());
  }
  await add(path.resolve(entry));
  const result=`// Собрано автоматически из модулей рядом (scripts/bundle.mjs). Вручную не редактировать.\n(() => {\n'use strict';\n${parts.join('\n')}\n})();\n`;
  new Function(result); // повтор имён в разных модулях — ошибка сборки, а не сломанная страница
  return result;
}
export async function writeBundle(directory){const code=await bundle(path.join(directory,'app.js'));await writeFile(path.join(directory,'bundle.js'),code);return code;}
