import data from './data.js';
import {MAX_DAYS, isBirthday, hybridKey, resultFromSearch, publicResultURL, formatBirthday} from './core.js';
const $=selector=>document.querySelector(selector);
const state={day:null,month:null,step:'day',render:0,file:null,blob:null,objectURL:null};
const imageCache=new Map();
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const basePath=new URL('.',location.href);
function asset(path){return new URL('../'+path,basePath).href;}
function notice(text){$('#page-notice').textContent=text;$('#page-notice').hidden=!text;}
function announce(text){$('#action-status').textContent=text;}
function setStep(step,{scroll=true}={}){
  state.step=step;document.body.dataset.step=step;
  for(const name of ['day','month','result']){
    $('#'+name+'-section').hidden=name!==step;
    const item=$('#step-'+name),index=['day','month','result'].indexOf(name),current=['day','month','result'].indexOf(step);
    item.classList.toggle('is-current',index===current);item.classList.toggle('is-done',index<current);
    if(index===current)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
  }
  $('#step-month').disabled=state.day===null;
  $('#step-day-value').textContent=state.day||'';$('#step-month-value').textContent=state.month?data.months[state.month-1].name:'';
  if(scroll){const title=$(step==='day'?'#day-title':step==='month'?'#month-title':'#result-heading');title.focus({preventScroll:true});(step==='result'?$('#result-section'):title).scrollIntoView({block:'start',behavior:motion.matches?'instant':'smooth'});}
}
function clearResultURL(){const url=new URL(location.href);url.searchParams.delete('day');url.searchParams.delete('month');history.replaceState(null,'',url);}
function selectDay(day){
  state.render++;state.day=day;state.month=null;state.file=null;state.blob=null;notice('');clearResultURL();
  document.querySelectorAll('.fruit-tile').forEach(button=>{const selected=Number(button.dataset.day)===day;button.classList.toggle('is-selected',selected);});
  const fruit=data.fruits[day-1];
  const image=document.createElement('img');image.src=asset(fruit.image);image.alt='';
  const info=document.createElement('div'),strong=document.createElement('strong'),label=document.createElement('span');
  strong.textContent=`${day} число — ${fruit.name}`;label.textContent='Твоя сочная половина уже найдена';info.append(strong,label);$('#selected-fruit').replaceChildren(image,info);
  const unavailable=[];
  document.querySelectorAll('.month-tile').forEach(button=>{
    const month=Number(button.dataset.month),disabled=day>MAX_DAYS[month-1];button.disabled=disabled;button.querySelector('.month-unavailable').hidden=!disabled;
    button.querySelector('.month-unavailable').textContent=`Нет ${day}-го числа`;
    if(disabled)unavailable.push(month);
  });
  $('#calendar-note').hidden=!unavailable.length;$('#calendar-note').textContent=`Месяцы, в которых нет ${day}-го числа, недоступны. Можно изменить выбранный день.`;
  setStep('month');
}
function renderChoices(){
  $('#fruit-grid').replaceChildren(...data.fruits.map(fruit=>{
    const button=document.createElement('button');button.type='button';button.className='fruit-tile';button.dataset.day=fruit.day;button.setAttribute('aria-label',`${fruit.day} число — ${fruit.name}`);
    const number=document.createElement('span');number.className='day-number';number.textContent=fruit.day;
    const image=document.createElement('img');image.src=asset(fruit.image);image.alt='';image.width=160;image.height=160;image.loading=fruit.day<=12?'eager':'lazy';
    const name=document.createElement('span');name.className='fruit-label';name.textContent=fruit.name;button.append(number,image,name);button.addEventListener('click',()=>selectDay(fruit.day));return button;
  }));
  $('#month-grid').replaceChildren(...data.months.map(month=>{
    const button=document.createElement('button');button.type='button';button.className='month-tile';button.dataset.month=month.month;button.setAttribute('aria-label',`${month.name} — ${month.animal}`);
    const art=document.createElement('div');art.className='month-art';
    for(const cls of ['animal-blur','animal-picture']){const image=document.createElement('img');image.className=cls;image.src=asset(month.image);image.alt='';image.loading='lazy';art.append(image);}
    const label=document.createElement('span');label.className='month-label';
    for(const [cls,text] of [['month-name',month.name],['animal-name',month.animal],['month-unavailable','']]){const span=document.createElement('span');span.className=cls;span.textContent=text;if(cls==='month-unavailable')span.hidden=true;label.append(span);}
    button.append(art,label);button.addEventListener('click',()=>showResult(state.day,month.month));return button;
  }));
}
function loadImage(url){
  if(imageCache.has(url))return imageCache.get(url);
  const promise=new Promise((resolve,reject)=>{
    const image=new Image();const timer=setTimeout(()=>{image.onload=null;image.onerror=null;reject(new Error('Image timeout'));},20000);
    image.onload=()=>{clearTimeout(timer);resolve(image);};image.onerror=()=>{clearTimeout(timer);reject(new Error('Image failed'));};image.src=url;
  }).catch(error=>{imageCache.delete(url);throw error;});imageCache.set(url,promise);return promise;
}
function rounded(ctx,x,y,width,height,radius){ctx.beginPath();ctx.roundRect(x,y,width,height,radius);}
function cover(ctx,image,x,y,w,h){const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);ctx.drawImage(image,x+(w-image.naturalWidth*scale)/2,y+(h-image.naturalHeight*scale)/2,image.naturalWidth*scale,image.naturalHeight*scale);}
function contain(ctx,image,x,y,w,h){const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);ctx.drawImage(image,x+(w-image.naturalWidth*scale)/2,y+(h-image.naturalHeight*scale)/2,image.naturalWidth*scale,image.naturalHeight*scale);}
function fitted(ctx,text,maxWidth,maxSize,minSize=32,weight='700'){
  let size=maxSize;do{ctx.font=`${weight} ${size}px "Trebuchet MS", Arial, sans-serif`;if(ctx.measureText(text).width<=maxWidth)break;size-=2;}while(size>minSize);return size;
}
async function drawCard(hybrid,day,month){
  const [hero,logo,qr]=await Promise.all([loadImage(asset(hybrid.image)),loadImage(asset('assets/logo.png')),loadImage(asset('assets/mini/qr.png'))]);
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1440;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f9fbef';ctx.fillRect(0,0,1080,1440);
  ctx.strokeStyle='#294d35';ctx.lineWidth=5;rounded(ctx,18,18,1044,1404,34);ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle='#5f7b48';ctx.font='700 24px Arial, sans-serif';ctx.fillText('ТВОЙ ФРУКТОЗАВРИК',540,83);
  ctx.fillStyle='#173d2b';fitted(ctx,hybrid.name,960,84,40);ctx.fillText(hybrid.name,540,177);
  ctx.font='28px Arial, sans-serif';ctx.fillStyle='#6c7c58';ctx.fillText(`${data.fruits[day-1].name} × ${data.months[month-1].animal}`,540,229);
  ctx.save();rounded(ctx,48,267,984,840,25);ctx.clip();ctx.fillStyle='#234633';ctx.fillRect(48,267,984,840);
  ctx.save();ctx.filter='blur(26px)';cover(ctx,hero,18,237,1044,900);ctx.restore();
  ctx.fillStyle='#17332473';ctx.fillRect(48,267,984,840);contain(ctx,hero,48,267,984,840);ctx.restore();
  ctx.textAlign='left';ctx.strokeStyle='#d6e1c4';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(60,1150);ctx.lineTo(1020,1150);ctx.stroke();
  ctx.drawImage(logo,65,1198,115,115);ctx.fillStyle='#173d2b';ctx.font='700 38px Arial, sans-serif';ctx.fillText('GameR',205,1240);
  ctx.font='25px Arial, sans-serif';ctx.fillStyle='#6b7b58';ctx.fillText('Узнай своего героя',205,1284);ctx.fillText('и сравни с друзьями',205,1321);
  ctx.fillStyle='#466239';ctx.font='700 23px Arial, sans-serif';ctx.fillText('ФРУКТОЗАВРИКИ',65,1362);
  ctx.fillStyle='#647454';ctx.font='17px Arial, sans-serif';ctx.fillText('game-r.website.yandexcloud.net',65,1389);
  ctx.fillStyle='#173d2b';ctx.font='700 18px Arial, sans-serif';ctx.textAlign='center';ctx.fillText('НАЙДИ СВОЕГО',918,1180);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,810,1196,216,216);ctx.imageSmoothingEnabled=true;
  return canvas;
}
function setActions(disabled){
  for(const selector of ['#share-card','#copy-link'])$(selector).disabled=disabled;
  $('#download-card').setAttribute('aria-disabled',String(disabled));$('#download-card').tabIndex=disabled?-1:0;
  if(disabled){$('#download-card').removeAttribute('href');if(state.objectURL){URL.revokeObjectURL(state.objectURL);state.objectURL=null;}}
}
async function showResult(day,month,{updateURL=true,scroll=true}={}){
  if(!isBirthday(day,month))return;
  const hybrid=data.hybrids[hybridKey(day,month)];if(!hybrid){notice('Не удалось найти этого героя. Попробуй другую дату.');return;}
  state.day=day;state.month=month;state.file=null;state.blob=null;const ticket=++state.render;
  $('#result-heading').textContent=hybrid.name;$('#result-heading').classList.toggle('long-name',hybrid.name.length>15);$('#result-formula').textContent=`${data.fruits[day-1].name} × ${data.months[month-1].animal}`;$('#result-date').textContent=`Твоя дата — ${formatBirthday(day,month)}`;
  document.title=`${hybrid.name} — твой фруктозаврик | GameR`;
  notice('');announce('');$('#share-fallback').hidden=true;$('#manual-link-label').hidden=true;$('#retry-card').hidden=true;
  $('.card-stage').classList.add('is-loading');$('.card-stage').classList.remove('has-error');$('#card-loading').hidden=false;$('#card-loading p').textContent='Твой фруктозаврик просыпается…';$('.loader').hidden=false;setActions(true);
  if(updateURL){const url=new URL(location.href);url.searchParams.set('day',day);url.searchParams.set('month',month);history.pushState(null,'',url);}
  const link=publicResultURL(data.publicUrl,day,month);$('#share-telegram').href=`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Я — '+hybrid.name+'! А какой ты фруктозаврик?')}`;$('#share-vk').href=`https://vk.com/share.php?url=${encodeURIComponent(link)}`;
  setStep('result',{scroll});
  try{
    const canvas=await drawCard(hybrid,day,month);if(ticket!==state.render||state.step!=='result')return;
    $('#result-card').getContext('2d').drawImage(canvas,0,0);$('#result-card').setAttribute('aria-label',`Твоя карточка — ${hybrid.name}`);
    if(location.protocol==='file:'){ // Браузер не отдаёт картинку со страницы, открытой с диска: карточку показываем, но сохранить её можно только на сайте.
      $('.card-stage').classList.remove('is-loading');$('#card-loading').hidden=true;$('#copy-link').disabled=false;announce('Скачать карточку и поделиться ею можно на сайте.');return;
    }
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('PNG failed')),'image/png'));
    if(ticket!==state.render||state.step!=='result')return;
    state.blob=blob;state.file=new File([blob],`fruktozavrik-${String(day).padStart(2,'0')}-${String(month).padStart(2,'0')}.png`,{type:'image/png'});
    state.objectURL=URL.createObjectURL(blob);$('#download-card').href=state.objectURL;$('#download-card').download=state.file.name;
    $('.card-stage').classList.remove('is-loading');$('#card-loading').hidden=true;setActions(false);
  }catch{
    if(ticket!==state.render||state.step!=='result')return;
    $('.card-stage').classList.remove('is-loading');$('.card-stage').classList.add('has-error');$('.loader').hidden=true;$('#card-loading p').textContent='Не получилось загрузить арт. Проверь соединение и попробуй ещё раз.';$('#retry-card').hidden=false;announce('Карточка пока не готова. Можно повторить загрузку.');
  }
}
function resetDay(){state.render++;state.month=null;state.file=null;state.blob=null;clearResultURL();document.title='Какой ты фруктозаврик? — GameR';setStep('day');}
$('#step-day').addEventListener('click',resetDay);$('#change-day').addEventListener('click',resetDay);$('#play-again').addEventListener('click',resetDay);
$('#step-month').addEventListener('click',()=>{if(state.day!==null)selectDay(state.day);});
$('#retry-card').addEventListener('click',()=>showResult(state.day,state.month,{updateURL:false,scroll:false}));
$('#download-card').addEventListener('click',event=>{if(!state.blob){event.preventDefault();return;}announce('Карточка готова к сохранению. Найди PNG в загрузках браузера.');});

$('#share-card').addEventListener('click',async()=>{
  if(!state.file)return;const name=data.hybrids[hybridKey(state.day,state.month)].name,link=publicResultURL(data.publicUrl,state.day,state.month);
  try{
    if(navigator.share&&navigator.canShare?.({files:[state.file]}))await navigator.share({files:[state.file],title:`Я — ${name}!`,text:'А какой ты фруктозаврик? '+link});
    else if(navigator.share)await navigator.share({title:`Я — ${name}!`,text:'А какой ты фруктозаврик?',url:link});
    else{$('#share-fallback').hidden=false;announce('Выбери способ ниже или скачай карточку.');}
  }catch(error){if(error.name!=='AbortError'){$('#share-fallback').hidden=false;announce('Браузер не открыл меню. Можно скачать карточку или отправить ссылку ниже.');}}
});
$('#copy-link').addEventListener('click',async()=>{
  if(!isBirthday(state.day,state.month))return;const link=publicResultURL(data.publicUrl,state.day,state.month);
  try{await navigator.clipboard.writeText(link);announce('Ссылка на твоего героя скопирована.');}
  catch{$('#manual-link-label').hidden=false;$('#manual-link').value=link;$('#manual-link').focus();$('#manual-link').select();announce('Выдели и скопируй ссылку.');}
});
function applyLocation({scroll=false}={}){
  const result=resultFromSearch(location.search);
  if(result)showResult(result.day,result.month,{updateURL:false,scroll});
  else{state.render++;state.day=null;state.month=null;setStep('day',{scroll});if(new URLSearchParams(location.search).has('day')||new URLSearchParams(location.search).has('month'))notice('Дата в ссылке не распознана. Выбери день и месяц заново.');}
}
renderChoices();applyLocation();window.addEventListener('popstate',()=>applyLocation({scroll:true}));
