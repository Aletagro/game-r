import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {Game} from '../play/engine.js';
import {Bot} from '../play/bots.js';
import {CARDS,GOALS,buildDeck,goalDeck} from '../play/cards.js';
const root=path.resolve(import.meta.dirname,'..');
const seeded=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
let serial=0;const card=type=>({id:`${type}-t${serial++}`,type});
// Игрок по сценарию: на каждый вопрос берёт первое подходящее решение, иначе пропускает.
const scripted=(...plan)=>({name:'Тест',asked:[],decide(request){this.asked.push(request.type);const i=plan.findIndex(step=>request.actions?.some(step));if(i<0)return request.actions.findIndex(a=>a.kind==='pass'||a.kind==='end');const [step]=plan.splice(i,1);return request.actions.findIndex(step);}});
function table(hands,agents,deck=['apple','apple','apple','apple']){const game=new Game({agents,rng:()=>0});game.yoyoUsed=new Set();hands.forEach((hand,i)=>{game.players[i].hand=hand.map(card);});game.deck=deck.map(card);return game;}
const types=cards=>cards.map(c=>c.type).sort();
const act=(game,id,as,target)=>game.play(id,game.turnActions(id).find(a=>a.as===as&&a.target===target));
const as=(name,target)=>a=>a.as===name&&(target===undefined||a.target===target);

test('колода соответствует правилам: 64 карты, вдвоём без Реки',()=>{
  assert.equal(buildDeck(4).length,64);assert.equal(buildDeck(2).length,63);
  const count=kind=>buildDeck(4).filter(c=>CARDS[c.type].kind===kind).length;
  assert.deepEqual([count('berry'),count('dino'),count('action')],[10,40,14]);
});
test('Яблозаврик забирает карту, Малинотопс его отменяет, Стаю ослабляет',async()=>{
  let g=table([['apple'],['tourists']],[scripted(),scripted()]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[0].hand),['tourists']);
  g=table([['apple'],['tourists','raspberry']],[scripted(),scripted(as('raspberry'))]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[1].hand),['tourists']);
  g=table([['pack'],['tourists','rain','raspberry']],[scripted(),scripted(as('raspberry'))]);await act(g,0,'pack',1);assert.equal(g.players[0].hand.length,1);assert.equal(g.players[1].hand.length,1);
});
test('Ананапаха отменяет ответ, а вторая Ананапаха спасает его',async()=>{
  let g=table([['apple','pineapple'],['tourists','coconut']],[scripted(as('pineapple')),scripted(as('coconut'))]);await act(g,0,'apple',1);assert.equal(g.players[1].hand.length,0);
  g=table([['apple','pineapple'],['tourists','coconut','pineapple']],[scripted(as('pineapple')),scripted(as('coconut'),a=>a.kind==='counter')]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[1].hand),['tourists']);
});
test('Грушодон переводит атаку, сброс Грушодона возвращает её',async()=>{
  let g=table([['apple'],['tourists','pear'],['rain']],[scripted(),scripted(as('pear',2)),scripted()]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[0].hand),['rain']);
  g=table([['apple'],['tourists','pear'],['rain','pineapple']],[scripted(),scripted(as('pear',2)),scripted(a=>a.redirect)]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[0].hand),['tourists']);assert.deepEqual(types(g.players[2].hand),['rain']);
});
test('атака, переведённая на атакующего, отдаёт карту тому, кто перевёл',async()=>{
  let g=table([['apple','rain'],['tourists','pear']],[scripted(),scripted(as('pear',0))]);await act(g,0,'apple',1);
  assert.deepEqual(types(g.players[1].hand),['rain','tourists']);assert.equal(g.players[0].hand.length,0);
  // Атакующий может защититься от собственной атаки, а перевод дальше снова делает его получателем.
  g=table([['apple','rain','raspberry'],['tourists','pear']],[scripted(as('raspberry')),scripted(as('pear',0))]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[1].hand),['tourists']);
  g=table([['apple','pear'],['tourists','pear'],['rain']],[scripted(as('pear',2)),scripted(as('pear',0)),scripted()]);await act(g,0,'apple',1);assert.deepEqual(types(g.players[0].hand),['rain']);
});
test('Грушодон не действует на Бананаптора, а Самка переводит его; отменённый считается',async()=>{
  let g=table([['banana'],['tourists','pear'],['rain']],[scripted(),scripted(as('pear')),scripted()]);await act(g,0,'banana',1);assert.equal(g.players[1].hand.length,0);assert.equal(g.bananas.length,1);
  g=table([['banana'],['tourists','female'],['rain']],[scripted(),scripted(as('female',2)),scripted()]);await act(g,0,'banana',1);assert.deepEqual(types(g.players[1].hand),['tourists']);assert.equal(g.players[2].hand.length,0);
  g=table([['banana'],['tourists','coconut']],[scripted(),scripted(as('coconut'))]);await act(g,0,'banana',1);assert.deepEqual(types(g.players[1].hand),['tourists']);assert.equal(g.bananas.length,1);
});
test('Кивилион защищает и атакует; Йо-Йондарин возвращается один раз за ход',async()=>{
  let g=table([['pack'],['tourists','rain','kiwi']],[scripted(),scripted(as('coconut'))]);await act(g,0,'pack',1);assert.equal(g.players[1].hand.length,2);
  g=table([['yoyo'],['tourists','rain']],[scripted(),scripted()]);await act(g,0,'yoyo',1);assert.ok(types(g.players[0].hand).includes('yoyo'));assert.ok(!g.turnActions(0).some(as('yoyo')));
});
test('Река закрывает от атак, но не от Ананапахи по самой Реке',async()=>{
  const g=table([['apple','banana','pineapple'],['rain','apple'],['tourists']],[scripted(),scripted(),scripted()]);g.players[1].river=card('river');
  const actions=g.turnActions(0);assert.ok(!actions.some(a=>a.target===1));assert.ok(!g.turnActions(1).some(as('apple')));assert.ok(g.turnActions(1).some(as('rain')));
  await g.play(0,actions.find(a=>a.item?.type==='river'));assert.equal(g.players[1].river,null);assert.ok(g.turnActions(1).some(as('apple')));
});
test('Персиконда отменяет атаку, если сверху ягода; карта в любом случае уходит в сброс',async()=>{
  for(const [top,left] of [['berry-pink',1],['rain',0]]){const g=table([['apple'],['tourists']],[scripted(),scripted()],['apple',top]);g.players[1].front=[card('peach')];await act(g,0,'apple',1);assert.equal(g.players[1].hand.length,left);assert.ok(types(g.discard).includes(top));}
});
test('Вожак собирает Яблозавриков у всех и направляет их вместе',async()=>{
  const g=table([['leader','apple'],['rain','tourists','swap','newbie'],['pack']],[scripted(a=>a.target===1),scripted(),scripted()]);await act(g,0,'leader');
  assert.equal(g.players[0].hand.length,3);assert.equal(g.players[1].hand.length,1);assert.equal(g.players[2].hand.length,0);
});
test('победа возможна в чужой ход, «2 ягоды» считаются за две',async()=>{
  const g=table([['rain'],['berry-two','berry-pink']],[scripted(),scripted()],['berry-white','apple']);
  await assert.rejects(act(g,0,'rain'),error=>error.result.reason==='berries'&&error.result.winners[0]===1);
});
test('третий Бананаптор: подсчёт, ничья и сохранение руки вдвоём',async()=>{
  let g=table([['banana'],['berry-pink','berry-white']],[scripted(),scripted()]);g.bananas=[card('banana'),card('banana')];
  await assert.rejects(act(g,0,'banana',1),error=>error.result.reason==='bananas'&&error.result.winners[0]===1);
  g=table([['banana','berry-pink'],['berry-white','berry-violet'],['berry-white']],[scripted(),scripted(),scripted()]);g.bananas=[card('banana'),card('banana')];
  await assert.rejects(act(g,0,'banana',1),error=>error.result.winners.join()==='0,2');
});
test('кончилась колода — перемешиваем сброс',async()=>{
  const g=table([['newbie'],[]],[scripted(),scripted()],[]);g.discard=['apple','rain','swap'].map(card);await act(g,0,'newbie');assert.equal(g.players[0].hand.length,3);
});
const goalGame=(goal,hand,deck,n=2)=>{const g=table([hand,...Array.from({length:n-1},()=>['rain'])],Array.from({length:n},()=>scripted()),deck);g.mode='goals';g.players[0].goal=goal;return g;};
test('колода целей: цветные только для варенья, Культист только вчетвером',()=>{
  assert.equal(goalDeck('goals',4).length,8);assert.ok(goalDeck('goals',4).includes('goal-cultist'));assert.ok(!goalDeck('goals',3).includes('goal-cultist'));
  assert.deepEqual(goalDeck('jam',3).sort(),['goal-pink','goal-violet','goal-white']);
  assert.equal(Object.values(GOALS).reduce((sum,goal)=>sum+goal.count,0),11);
});
test('каждая цель побеждает своим набором, а чужой набор не засчитывается',async()=>{
  const wins=async(goal,hand,top)=>{const g=goalGame(goal,hand,['apple',top]);try{await g.draw(0);return false;}catch(end){assert.deepEqual(end.result.winners,[0]);return true;}};
  assert.ok(await wins('goal-mom',['apple','pack','leader'],'apple'));assert.ok(!await wins('goal-mom',['berry-two','berry-pink'],'berry-white'));
  assert.ok(await wins('goal-collector',['apple','pack','kiwi','weed'],'peach'));assert.ok(!await wins('goal-collector',['apple','apple','kiwi','weed'],'peach'));assert.ok(!await wins('goal-collector',['apple','pack','kiwi','weed'],'rain'));
  assert.ok(await wins('goal-pink',['berry-pink','berry-two'],'berry-pink'));assert.ok(!await wins('goal-pink',['berry-pink','berry-two'],'berry-white'));
});
test('Культист побеждает на третьем Бананапторе, даже если его сыграл другой',async()=>{
  const g=table([['banana'],['berry-pink'],['rain'],['berry-two']],Array.from({length:4},()=>scripted()));g.mode='goals';g.players[2].goal='goal-cultist';g.bananas=[card('banana'),card('banana')];
  await assert.rejects(act(g,0,'banana',1),error=>error.result.goal==='goal-cultist'&&error.result.winners.join()==='2');
});
test('Туристы видят руку или цель, и цель видит только тот, кто смотрит',async()=>{
  const g=goalGame('goal-four',['tourists'],['apple']);const seen=[];g.agents[1].observe=()=>{};g.agents[0].observe=event=>event.type==='spy'&&seen.push(event.goal);
  const options=g.turnActions(0).filter(as('tourists'));assert.equal(options.length,2);await g.play(0,options.find(a=>a.spy));assert.deepEqual(seen,['goal-four']);
});
test('сброс вместо хода: до двух карт, ход заканчивается; после сыгранной карты недоступен',async()=>{
  const player={name:'Т',log:[],decide(request){this.log.push(request);if(request.type==='turn'){assert.equal(this.log.length,1);return request.actions.findIndex(a=>a.kind==='refresh');}return [g.players[0].hand[0].id,g.players[0].hand[1].id];}};
  const g=table([['raspberry','raspberry','raspberry','coconut','pear'],['rain']],[player,scripted()]);await g.playTurn(0);
  assert.equal(g.players[0].hand.length,3);assert.equal(player.log[1].min,1);assert.ok(!g.turnActions(0,false).some(a=>a.kind==='refresh'));
  const greedy=table([['rain','rain','rain','rain','rain'],[]],[{name:'Т',decide:r=>r.type==='turn'?r.actions.findIndex(a=>a.kind==='refresh'):greedy.players[0].hand.map(c=>c.id)},scripted()]);await assert.rejects(greedy.playTurn(0),/сброс/);
});
test('800 партий ботов во всех режимах заканчиваются, карты не теряются, чужие карты ботам не видны',async()=>{
  for(let seed=0;seed<800;seed++){
    const mode=['basic','goals','jam'][seed%3],n=mode==='jam'?2+(seed>>2)%2:2+(seed>>2)%3,rng=seeded(seed),total=buildDeck(n).length;let game;
    const agents=Array.from({length:n},(_,i)=>{const bot=new Bot('Б'+i,{rng}),observe=bot.observe.bind(bot);bot.observe=event=>{if(event.seenBy&&!event.seenBy.includes(i))assert.ok(!event.card&&!event.cards&&!event.goal);observe(event);};return bot;});
    game=new Game({agents,rng,mode,emit:async event=>{if(event.type==='start')return;const all=[...game.deck,...game.discard,...game.bananas,...game.table,...game.players.flatMap(p=>[...p.hand,...p.front,p.river].filter(Boolean))];assert.equal(new Set(all.map(c=>c.id)).size,total);assert.equal(all.length,total);assert.ok(game.turnCount<1000);}});
    const result=await game.run();assert.ok(result.winners.length>=1);
  }
});
test('для каждой карты есть обе картинки',async()=>{for(const type of [...Object.keys(CARDS),...Object.keys(GOALS)])for(const suffix of ['','-s'])assert.ok((await stat(path.join(root,`assets/play/cards/${type}${suffix}.webp`))).size>0);});
test('страница игры собрана и попадёт в публикацию',async()=>{
  const {collectFiles}=await import('./deploy-core.mjs');const files=await collectFiles(path.join(root,'dist'));assert.ok(files.some(f=>f.key==='play/index.html'));
  const {enabled}=JSON.parse(await readFile(path.join(root,'content/play.json'),'utf8')),home=await readFile(path.join(root,'dist/index.html'),'utf8');assert.equal(home.includes('href="play/index.html"'),enabled);
  if(enabled)assert.doesNotMatch(await readFile(path.join(root,'dist/play/bundle.js'),'utf8'),/^(?:import|export)\b/m);
});
