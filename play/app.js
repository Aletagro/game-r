import mini from '../fruktozavriki/data.js';
import { CARDS, GOALS, berriesOf } from './cards.js';
import { Game, HAND } from './engine.js';
import { Bot } from './bots.js';

const $ = selector => document.querySelector(selector);
const ME = 0, reduced = matchMedia('(prefers-reduced-motion: reduce)');
const small = type => `../assets/play/cards/${type}-s.webp`, large = type => `../assets/play/cards/${type}.webp`, BACK = '../assets/play/back-s.webp';
let game = null, session = 0, rivals = [], pending = null, attack = null, forms = new Map(), known = new Map(), chosenRefresh = null, fast = false;
try { fast = localStorage.getItem('fruktozavriki-fast') === '1'; } catch { /* хранилище недоступно */ }

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) if (key in node) node[key] = value; else node.setAttribute(key, value);
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}
const picture = (src, alt = '', className = '') => el('img', { src, alt, className, draggable: false });
const button = (text, className, onclick) => el('button', { type: 'button', className, onclick }, text);
const wait = ms => new Promise(resolve => setTimeout(resolve, fast ? ms * .4 : ms));
const who = id => id === ME ? 'вы' : game.players[id].name;
const Who = id => id === ME ? 'Вы' : game.players[id].name;
const verb = (id, one, you) => id === ME ? you : one;
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };
const cardsCount = n => `${n} ${plural(n, 'карта', 'карты', 'карт')}`;
const title = (card, as) => card.type === 'kiwi' && as && as !== 'kiwi' ? `Кивилион как «${CARDS[as].name}»` : CARDS[card.type].name;

// ——— Выбор партии ———
// Имена карт из самой игры соперникам не даём, чтобы не путать игрока с картой.
const taken = new Set(Object.values(CARDS).map(card => card.name.toLowerCase()));
const pool = Object.values(mini.hybrids).filter(item => !taken.has(item.name.toLowerCase()) && item.name.length <= 16);
function pickRivals(count, keep = []) {
  const list = keep.slice(0, count);
  while (list.length < count) { const item = pool[Math.floor(Math.random() * pool.length)]; if (!list.some(other => other.name === item.name)) list.push(item); }
  return list;
}
const avatar = id => '../' + rivals[id - 1].image;
function renderRivals() { $('#rivals').replaceChildren(...rivals.map(item => el('li', {}, picture('../' + item.image), item.name))); }
const wanted = () => Number($('#count input:checked').value);
const jam = $('#mode [value=jam]'), modeOf = () => $('#mode input:checked').value;
$('#count').addEventListener('change', () => {
  rivals = pickRivals(wanted(), rivals); renderRivals();
  jam.disabled = wanted() > 2; if (jam.disabled && jam.checked) $('#mode [value=goals]').checked = true;
});
$('#reroll').addEventListener('click', () => { rivals = pickRivals(wanted()); renderRivals(); });
$('#start').addEventListener('click', startGame);
function showScreen(name) { document.body.dataset.screen = name; $('#setup').hidden = name !== 'setup'; $('#game').hidden = name !== 'game'; window.scrollTo(0, 0); }

// ——— Окна ———
const sheet = $('#sheet');
let dismiss = null;
function openSheet(content, { locked = false, onDismiss = null, label = '' } = {}) {
  closeSheet(); dismiss = locked ? null : onDismiss ?? (() => {}); sheet.dataset.locked = locked; sheet.setAttribute('aria-label', label);
  $('#sheet-body').className = 'sheet-body'; $('#sheet-body').replaceChildren(...[content].flat().filter(Boolean)); if (!locked) $('#sheet-body').append(el('button', { type: 'button', className: 'close', 'aria-label': 'Закрыть', onclick: dismissSheet }, '×'));
  sheet.showModal(); sheet.scrollTop = 0;
}
function closeSheet() { dismiss = null; sheet.classList.remove('wide-sheet'); sheet.dataset.locked = 'false'; if (sheet.open) sheet.close(); }
function dismissSheet() { if (sheet.dataset.locked === 'true') return; const done = dismiss; closeSheet(); done?.(); }
sheet.addEventListener('cancel', event => { event.preventDefault(); dismissSheet(); });
sheet.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); dismissSheet(); } });
// Браузер может закрыть окно и сам, например по второму Esc. Обязательный вопрос тогда возвращаем на экран.
sheet.addEventListener('close', () => { if (sheet.open) return; if (sheet.dataset.locked === 'true') sheet.showModal(); else { const done = dismiss; dismiss = null; done?.(); } });
sheet.addEventListener('click', event => { if (event.target === sheet) dismissSheet(); });
const option = (image, text, note, onclick, card = false) => el('button', { type: 'button', className: 'option', onclick }, picture(image, '', card ? 'mini-card' : ''), el('span', {}, text, note ? el('small', {}, note) : null));
const playerOption = (id, onclick) => id === ME ? option(BACK, 'Себе', 'Вас нельзя будет атаковать', onclick) : option(avatar(id), game.players[id].name, `В руке ${cardsCount(game.players[id].hand.length)}`, onclick);
function cardView(card, body) { return el('div', { className: 'with-card' }, picture(large(card.type), CARDS[card.type].name), el('div', {}, el('h2', {}, CARDS[card.type].name), el('p', {}, CARDS[card.type].text)), el('div', { className: 'wide' }, ...body)); }
const RULES = [['rules-1', 'Правила игры «Фруктозаврики»: подготовка, ход игры, победа, цели'], ['rules-2', 'Справочник карт: ягоды, фруктозаврики, действия и цели']];
function showRules() {
  if (sheet.open && sheet.dataset.locked === 'true') return;
  const page = ([name, alt]) => el('picture', {}, el('source', { media: '(max-width:760px)', srcset: `../assets/play/${name}-m.webp` }), picture(`../assets/play/${name}.webp`, alt));
  openSheet([el('h2', {}, 'Как играть'),
    el('div', { className: 'note' }, el('b', {}, 'Тестовое правило'), el('p', {}, 'Если в этот ход вы ещё не играли карт, можно сбросить одну или две и сразу закончить ход.')),
    el('div', { className: 'rules-sheet' }, ...RULES.map(page)), el('div', { className: 'actions' }, button('Понятно', 'primary', dismissSheet))], { label: 'Как играть' });
  sheet.classList.add('wide-sheet');
}
document.querySelectorAll('[data-rules]').forEach(node => node.addEventListener('click', showRules));
$('#show-log').addEventListener('click', () => { const copy = $('#log-list').cloneNode(true); copy.removeAttribute('id'); copy.className = 'lines'; openSheet([el('h2', {}, 'Ходы'), copy, el('div', { className: 'actions' }, button('Закрыть', 'primary', dismissSheet))], { label: 'История ходов' }); sheet.scrollTop = sheet.scrollHeight; });
$('#discard').addEventListener('click', () => { if (!game.discard.length) return; openSheet([el('h2', {}, `Сброс: ${cardsCount(game.discard.length)}`), el('div', { className: 'grid' }, ...[...game.discard].reverse().map(card => picture(small(card.type), CARDS[card.type].name))), el('div', { className: 'actions' }, button('Закрыть', 'primary', dismissSheet))], { label: 'Сброс' }); });
function renderSpeed() { $('#speed').setAttribute('aria-pressed', fast); }
$('#speed').addEventListener('click', () => { fast = !fast; renderSpeed(); try { localStorage.setItem('fruktozavriki-fast', fast ? '1' : '0'); } catch { /* хранилище недоступно */ } });
$('#leave').addEventListener('click', () => {
  openSheet([el('h2', {}, 'Закончить эту партию?'), el('p', {}, 'Она не сохранится.'), el('div', { className: 'actions' }, button('Выйти', 'primary', leaveGame), button('Играть дальше', 'secondary', dismissSheet))], { label: 'Выход из партии' });
});
function leaveGame() { session++; pending = null; closeSheet(); showScreen('setup'); }

// ——— Отрисовка стола ———
const progress = player => Math.min(GOALS[player.goal].have(player.hand, game.bananas), GOALS[player.goal].need);
function showGoal(type, heading, onDismiss = null) {
  openSheet([el('div', { className: 'with-card' }, picture(large(type), GOALS[type].name), el('div', {}, el('h2', {}, heading), el('p', {}, el('b', {}, GOALS[type].name)), el('p', {}, GOALS[type].text))), el('div', { className: 'actions' }, button('Понятно', 'primary', dismissSheet))], { onDismiss, label: heading });
}
$('#my-goal').addEventListener('click', () => showGoal(game.players[ME].goal, game.mode === 'basic' ? 'Цель игры' : 'Ваша тайная цель'));
const handNodes = new Map();
function handCard(card) {
  if (!handNodes.has(card.id)) handNodes.set(card.id, el('button', { type: 'button', className: 'card', onclick: () => openCard(card), 'aria-label': CARDS[card.type].name }, picture(small(card.type))));
  return handNodes.get(card.id);
}
const zoom = card => openSheet([cardView(card, []), el('div', { className: 'actions' }, button('Закрыть', 'primary', dismissSheet))], { label: CARDS[card.type].name });
// На стол Кивилион ложится только как Персиконда, а к Бананапторам — только как Бананаптор.
// Показываем, кем он притворился, и метку с самим Кивилионом.
const face = (card, as) => card.type === 'kiwi' ? el('span', { className: 'disguise' }, picture(small(as), title(card, as)), picture(small('kiwi'), '', 'badge')) : picture(small(card.type), CARDS[card.type].name);
const zoomFront = card => card.type === 'kiwi'
  ? openSheet([cardView({ type: 'peach' }, [el('p', { className: 'sheet-label' }, 'На самом деле это Кивилион'), el('div', { className: 'attack-row' }, picture(small('kiwi'), 'Кивилион')), el('p', {}, 'Его сыграли как Персиконду, и он действует так же.')]), el('div', { className: 'actions' }, button('Закрыть', 'primary', dismissSheet))], { label: title(card, 'peach') })
  : zoom(card);
const frontCards = player => [...player.front, player.river].filter(Boolean).map(card => el('button', { type: 'button', 'aria-label': `На столе: ${title(card, 'peach')}`, 'data-card': card.id, onclick: () => zoomFront(card) }, face(card, 'peach')));
function render() {
  const target = attack?.target;
  $('#opponents').className = 'opponents' + (game.players.length === 4 ? ' three' : '');
  $('#opponents').replaceChildren(...game.players.slice(1).map(player => el('div', { className: `rival${game.turn === player.id ? ' is-turn' : ''}${target === player.id ? ' is-target' : ''}`, 'data-player': player.id },
    picture(avatar(player.id)), el('span', { className: 'rival-name' }, player.name),
    el('div', { className: 'rival-hand', 'aria-label': `В руке ${cardsCount(player.hand.length)}` }, el('span', { className: 'backs' }, ...player.hand.slice(0, 6).map(() => picture(BACK))), el('span', { className: 'rival-count' }, String(player.hand.length))),
    el('div', { className: 'front' }, known.has(player.id) ? el('button', { type: 'button', 'aria-label': `Цель соперника: ${GOALS[known.get(player.id)].name}`, onclick: () => showGoal(known.get(player.id), `Цель: ${player.name}`) }, picture(small(known.get(player.id)))) : null, ...frontCards(player)))));
  $('#deck').replaceChildren(...(game.deck.length ? [picture(BACK)] : [])); $('#deck-label').textContent = `Колода: ${game.deck.length}`;
  const top = game.discard.at(-1); $('#discard').replaceChildren(...(top ? [picture(small(top.type))] : [])); $('#discard-label').textContent = `Сброс: ${game.discard.length}`;
  $('#bananas').replaceChildren(...[0, 1, 2].map(i => el('i', {}, game.bananas[i] ? face(game.bananas[i], 'banana') : null))); $('#bananas-label').textContent = `Бананапторы: ${game.bananas.length} из 3`;
  $('#arena').replaceChildren(...game.table.map(card => { const as = forms.get(card.id); return el('figure', { 'data-card': card.id }, picture(small(card.type), title(card, as)), card.type === 'kiwi' && as ? el('figcaption', {}, CARDS[as].name) : null); }));
  const me = game.players[ME], goal = GOALS[me.goal], done = progress(me);
  $('#my-goal').className = `my-goal${game.mode === 'basic' ? ' basic' : ''}`; $('#my-goal').style.setProperty('--dot', { 'goal-white': '#e6ee9c', 'goal-violet': '#7a6bff', 'goal-mom': '#9be22d', 'goal-collector': '#ffa032', 'goal-cultist': '#ffd23c' }[me.goal] ?? '#ff4aa2');
  $('#my-goal').replaceChildren(...(game.mode === 'basic' ? [] : [picture(small(me.goal))]), el('span', { className: 'goal-name' }, game.mode === 'basic' ? 'Ягоды' : goal.name), ...Array.from({ length: goal.need }, (_, i) => el('i', { className: i < done ? 'on' : '' }))); $('#my-goal').setAttribute('aria-label', `Цель: ${goal.name}. Готово ${done} из ${goal.need}`);
  $('#my-front').replaceChildren(...frontCards(me));
  const myTurn = pending?.type === 'turn', playable = new Set(myTurn ? pending.actions.filter(a => a.card).map(a => a.card.id) : []);
  $('#me').className = `me${game.turn === ME ? ' is-turn' : ''}${target === ME ? ' is-target' : ''}${myTurn ? ' my-turn' : ''}`;
  $('#hand').replaceChildren(...me.hand.map(card => { const node = handCard(card); node.className = `card${playable.has(card.id) ? ' playable' : ''}${CARDS[card.type].kind === 'berry' ? ' berry' : ''}`; return el('div', { className: 'slot' }, node); }));
  $('#end-turn').disabled = !myTurn; $('#refresh').hidden = !(myTurn && pending.actions.some(a => a.kind === 'refresh'));
}
function place({ zone, player }, card) {
  if (zone === 'deck' || zone === 'discard' || zone === 'bananas') return $('#' + zone);
  if (zone === 'table') return $(`#arena [data-card="${card.id}"]`) ?? $('#arena');
  if (zone === 'hand' && player === ME) return handNodes.get(card.id)?.isConnected ? handNodes.get(card.id) : $('#hand');
  if (zone === 'hand') return $(`[data-player="${player}"] .backs`);
  return $(`[data-card="${card.id}"]`) ?? $(player === ME ? '#my-front' : `[data-player="${player}"]`);
}
async function fly(event) {
  const { card, from, to } = event, start = place(from, card)?.getBoundingClientRect();
  render();
  const node = place(to, card), end = node?.getBoundingClientRect();
  if (!start || !end || reduced.matches || document.hidden) return wait(120);
  const open = !event.seenBy || event.seenBy.includes(ME), width = parseFloat(getComputedStyle($('#hand .card') ?? $('#deck')).width) || 90;
  const ghost = picture(open ? small(card.type) : BACK, '', 'fly'); ghost.style.width = width + 'px'; document.body.append(ghost);
  const at = rect => { const size = Math.min(1, Math.max(.3, rect.width / width)); return `translate(${rect.left + rect.width / 2 - width / 2}px,${rect.top + rect.height / 2 - width * .75}px) scale(${size})`; };
  const hide = to.zone === 'hand' && to.player === ME || to.zone === 'table'; if (hide) node.style.visibility = 'hidden';
  const duration = (from.zone === 'deck' ? 260 : 420) * (fast ? .5 : 1);
  try { await ghost.animate([{ transform: at(start) }, { transform: at(end) }], { duration, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished; } catch { /* анимация прервана */ }
  ghost.remove(); if (hide) node.style.visibility = '';
}
function write(text, className = 'log-line') { const list = $('#log-list'); list.append(el('li', { className }, text)); list.scrollTop = list.scrollHeight; }
async function say(text, ms = 900) { $('#say').textContent = text; write(text); await wait(ms); }

// ——— События партии ———
function moveText({ card, from, to }) {
  if (from.zone === 'hand' && to.zone === 'hand') {
    if (to.player === ME) return `${game.players[from.player].name} теряет карту. Вам достаётся: ${CARDS[card.type].name}`;
    if (from.player === ME) return `${game.players[to.player].name} забирает у вас карту: ${CARDS[card.type].name}`;
    return `Карта переходит: ${game.players[from.player].name} → ${game.players[to.player].name}`;
  }
  if (from.zone === 'deck' && to.zone === 'hand' && to.player === ME) return `Вы берёте из колоды: ${CARDS[card.type].name}`;
  return '';
}
async function onEvent(event) {
  const { type, player: id, card, as } = event;
  if (type === 'move') { const text = event.from.zone === 'table' && event.to.zone === 'hand' && card.type !== 'swap' ? '' : moveText(event); await fly(event); if (text) { write(text); if (event.from.zone === 'hand') { $('#say').textContent = text; await wait(850); } } return; }
  if (type === 'start') {
    render(); await say('Вы ходите первым', 700);
    return game.mode === 'basic' ? undefined : new Promise(resolve => showGoal(game.players[ME].goal, 'Ваша тайная цель', resolve));
  }
  if (type === 'refresh') return say(`${Who(id)} ${verb(id, 'сбрасывает карты и заканчивает', 'сбрасываете карты и заканчиваете')} ход`, 700);
  if (type === 'spy') {
    if (id !== ME) return say(event.target === ME ? `${who(id)} видит вашу цель` : `${Who(id)} смотрит цель. Игрок: ${who(event.target)}`, 1000);
    known.set(event.target, event.goal); render();
    return new Promise(resolve => showGoal(event.goal, `Цель: ${who(event.target)}`, resolve));
  }
  if (type === 'turn') { forms.clear(); attack = null; render(); write(id === ME ? 'Ваш ход' : `Ход: ${who(id)}`, 'log-turn'); $('#say').textContent = id === ME ? 'Ваш ход' : `Ходит ${who(id)}`; return wait(450); }
  if (type === 'play') {
    forms.set(card.id, as);
    const name = title(card, as), base = `${Who(id)} ${verb(id, 'играет', 'играете')}: ${name}`;
    if (event.target !== undefined && ['apple', 'pack', 'banana', 'yoyo', 'pineapple'].includes(as)) return say(`${Who(id)} ${verb(id, 'атакует', 'атакуете')}: ${name}. Цель: ${who(event.target)}`, 650);
    if (event.item) return say(`${base}. Со стола уходит ${title(event.item, 'peach')}`, 650);
    if (event.pick) return say(`${base}. Из сброса возвращается ${CARDS[event.pick.type].name}`, 650);
    if (as === 'tourists' && event.spy) return say(base, 500);
    if (event.target !== undefined) return say(`${base}. Игрок: ${who(event.target)}`, 650);
    return say(base, 600);
  }
  if (type === 'attack') { attack = event.attack; return render(); }
  if (type === 'nobody') return say('Яблозавриков ни у кого нет', 800);
  if (type === 'peach') { const text = event.saved ? 'ягода! Атака отменена' : `${CARDS[event.shown.type].name}. Не помогло`; return say(`${Who(id)} ${verb(id, 'открывает', 'открываете')} карту для Персиконды: ${text}`, 1100); }
  if (type === 'react') { forms.set(card.id, as); const name = title(card, as); if (as === 'pear' || as === 'female') return say(`${Who(id)} ${verb(id, 'переводит', 'переводите')} атаку: ${name}. Новая цель: ${who(event.target)}`, 850); return say(`${Who(id)} ${verb(id, 'защищается', 'защищаетесь')}: ${name}`, 750); }
  if (type === 'redirect') { render(); return event.returned ? say(`Атака возвращается. Цель: ${who(event.attack.target)}`, 800) : undefined; }
  if (type === 'counter') { forms.set(card.id, 'pineapple'); return say(`${Who(id)} ${verb(id, 'отвечает', 'отвечаете')}: ${title(card, 'pineapple')}`, 800); }
  if (type === 'negated') return say(`${title(card, as)} не срабатывает`, 700);
  if (type === 'cancelled') { await say('Атака отменена', 700); attack = null; return render(); }
  if (type === 'hit') { const banana = event.attack.units.some(unit => unit.live && unit.as === 'banana'); if (banana) await say(`Бананаптор! Цель: ${who(event.attack.target)}`, 700); attack = null; return; }
  if (type === 'reshuffle') { render(); return say('Колода кончилась. Перемешиваем сброс', 800); }
  if (type === 'peek') {
    if (id !== ME) return event.target === ME ? say(`${who(id)} видит все ваши карты`, 1100) : undefined;
    return new Promise(resolve => { const done = () => { closeSheet(); resolve(); }; openSheet([el('h2', {}, `Рука: ${who(event.target)}`), el('div', { className: 'grid' }, ...event.cards.map(item => picture(small(item.type), CARDS[item.type].name))), el('div', { className: 'actions' }, button('Запомнить', 'primary', done))], { onDismiss: resolve, label: 'Карты соперника' }); });
  }
}

// ——— Решения человека ———
const human = {
  name: 'Вы',
  decide(request) {
    return new Promise(resolve => {
      const answer = value => { pending = null; closeSheet(); render(); resolve(value); };
      pending = { ...request, answer };
      if (request.type === 'turn') { render(); $('#say').textContent = request.actions.some(a => a.kind === 'play') ? 'Ваш ход: выберите карту с зелёной рамкой или закончите ход' : 'Играть сейчас нечего. Сбросьте 1–2 карты или закончите ход'; }
      if (request.type === 'react') openReaction(request, answer);
      if (request.type === 'counter') openCounter(request, answer);
      if (request.type === 'discard' && request.reason === 'refresh') { const ids = chosenRefresh; chosenRefresh = null; answer(ids); }
      else if (request.type === 'discard') openDiscard(request, answer);
      if (request.type === 'leaderTarget') openSheet([el('h2', {}, 'На кого Вожак поведёт стаю?'), attackRow(request.units), el('div', { className: 'options' }, ...request.actions.map((a, i) => playerOption(a.target, () => answer(i))))], { locked: true, label: 'Цель Вожака' });
    });
  },
};
$('#end-turn').addEventListener('click', () => { if (pending?.type === 'turn') pending.answer(pending.actions.findIndex(a => a.kind === 'end')); });
// Сначала выбираем карты, потом подтверждаем: до этого передумать можно.
$('#refresh').addEventListener('click', () => {
  const turn = pending, index = turn?.actions?.findIndex(a => a.kind === 'refresh') ?? -1; if (index < 0) return;
  openDiscard({ count: Math.min(2, game.players[ME].hand.length), min: 1, reason: 'refresh' }, ids => { chosenRefresh = ids; turn.answer(index); });
});
const attackRow = units => el('div', { className: 'attack-row' }, ...units.map(unit => picture(small(unit.card.type), title(unit.card, unit.as))));

function openCard(card) {
  const turn = pending?.type === 'turn' ? pending : null, actions = turn ? turn.actions.map((a, index) => ({ ...a, index })).filter(a => a.card === card) : [];
  const kind = CARDS[card.type];
  if (!actions.length) {
    const why = kind.kind === 'berry' ? '' : !turn ? 'Сейчас не ваш ход.' : kind.defence ? 'Приберегите: эта карта играется в ответ на атаку.' : card.type === 'yoyo' && !game.players[ME].river ? 'В этом ходу Йо-Йондарин уже сыграл, или брать карты не у кого.' : game.players[ME].river ? 'Перед вами Река: атаковать нельзя.' : 'Сейчас для неё нет цели.';
    return openSheet([cardView(card, why ? [el('p', {}, why)] : []), el('div', { className: 'actions' }, button('Закрыть', 'primary', dismissSheet))], { label: kind.name });
  }
  const kinds = [...new Set(actions.map(a => a.as))];
  if (card.type !== 'kiwi') return openSheet(cardView(card, targets(actions, turn.answer)), { label: kind.name });
  const choose = () => openSheet(cardView(card, [el('p', { className: 'sheet-label' }, 'Кем он будет?'), el('div', { className: 'options' }, ...kinds.map(as => option(small(as), CARDS[as].name, CARDS[as].text, () => openSheet([cardView({ type: as }, targets(actions.filter(a => a.as === as), turn.answer)), el('div', { className: 'actions' }, button('Назад', 'secondary', choose))], { label: CARDS[as].name }), true)))]), { label: 'Кивилион' });
  choose();
}
function targets(actions, answer) {
  const { as } = actions[0];
  if (as === 'weed') return [el('p', { className: 'sheet-label' }, 'Что взять из сброса?'), el('div', { className: 'grid' }, ...unique(actions, a => a.pick.type).map(a => el('button', { type: 'button', 'aria-label': CARDS[a.pick.type].name, onclick: () => answer(a.index) }, picture(small(a.pick.type)))))];
  if (actions.length === 1 && actions[0].target === undefined && !actions[0].item) return [el('div', { className: 'actions' }, button(as === 'female' ? 'Обменять на 2 карты' : 'Сыграть', 'primary', () => answer(actions[0].index)))];
  const label = { river: 'Перед кем положить?', tourists: 'Что посмотреть?', swap: 'С кем меняемся?', pineapple: 'Что сбросить?' }[as] ?? 'Кого атакуем?';
  return [el('p', { className: 'sheet-label' }, label), el('div', { className: 'options' }, ...actions.map(a => as === 'tourists' && game.mode !== 'basic' ? option(avatar(a.target), a.spy ? `Цель: ${game.players[a.target].name}` : `Рука: ${game.players[a.target].name}`, a.spy ? 'Узнаете тайную цель' : `Увидите ${cardsCount(game.players[a.target].hand.length)}`, () => answer(a.index)) : a.item
    ? option(small(a.item.type), title(a.item, 'peach'), `Лежит на столе. Игрок: ${who(a.owner)}`, () => answer(a.index), true)
    : as === 'river' && a.target !== ME ? option(avatar(a.target), game.players[a.target].name, 'Не сможет атаковать, и его нельзя атаковать', () => answer(a.index)) : playerOption(a.target, () => answer(a.index))))];
}
function unique(items, key) { const seen = new Set(); return items.filter(item => { const k = key(item); if (seen.has(k)) return false; seen.add(k); return true; }); }
function threat(units) {
  return units.map(({ as, power }) => as === 'banana' ? (game.players.length === 2 && game.bananas.length === 2 ? 'Это третий Бананаптор: партия закончится, но ваша рука останется для подсчёта.' : 'Вы потеряете все карты в руке.') : as === 'pineapple' ? 'Вы сбросите случайную карту.' : power === 2 ? 'У вас заберут две случайные карты.' : 'У вас заберут случайную карту.');
}
const defenceText = { raspberry: a => a.unit.power === 2 ? 'Стая возьмёт одну карту вместо двух' : 'Отменит атаку Яблозаврика', coconut: () => 'Отменит всю атаку', pineapple: a => a.redirect ? 'Сбросит карту перевода: атака вернётся' : `Сбросит атакующую карту: ${title(a.unit.card, a.unit.as)}`, pear: () => 'Переведёт атаку. Вы выберете, на кого', female: () => 'Переведёт Бананаптора. Вы выберете, на кого' };
const redirects = as => as === 'pear' || as === 'female';
function openReaction({ attack: current, actions }, answer) {
  const units = current.units.filter(unit => unit.live), mine = berriesOf(game.players[ME].hand);
  const effect = units.length > 1 ? `Атакующих карт: ${units.length}. У вас могут забрать ${cardsCount(units.reduce((sum, unit) => sum + unit.power, 0))}.` : threat(units)[0];
  const list = unique(actions.map((a, index) => ({ ...a, index })).filter(a => a.kind !== 'pass'), a => [a.card.type, a.as, a.unit?.card.id, a.redirect?.card.id].join());
  const reopen = () => openReaction({ attack: current, actions }, answer);
  // Перевод — в два шага: сначала карта, потом новая цель.
  const aim = chosen => openSheet([el('h2', {}, chosen.as === 'pear' ? 'На кого перевести атаку?' : 'На кого перевести Бананаптора?'), attackRow([...units, chosen]),
    el('div', { className: 'options' }, ...actions.map((a, index) => ({ ...a, index })).filter(a => a.card === chosen.card && a.as === chosen.as).map(a => option(avatar(a.target), game.players[a.target].name, a.target !== current.by ? `В руке ${cardsCount(game.players[a.target].hand.length)}` : chosen.as === 'female' || units.some(unit => unit.as === 'pineapple') ? 'Вернуть атакующему' : 'Вернуть атакующему: карту у него заберёте вы', () => answer(a.index)))),
    el('div', { className: 'actions' }, button('Назад', 'secondary', reopen))], { locked: true, label: 'Новая цель атаки' });
  openSheet([el('h2', {}, current.by === ME ? 'Ваша атака вернулась к вам' : `Вас атакует ${who(current.by)}`), attackRow(units), el('p', {}, `${effect} ${game.mode === 'basic' ? `Ваших ягод: ${mine}.` : `Ваша цель: ${progress(game.players[ME])} из ${GOALS[game.players[ME].goal].need}.`}`), el('p', { className: 'sheet-label' }, 'Чем ответите?'),
    el('div', { className: 'options' }, ...list.map(a => option(small(a.card.type), title(a.card, a.as), defenceText[a.as](a), () => redirects(a.as) ? aim(a) : answer(a.index), true))),
    el('div', { className: 'actions' }, button('Принять удар', 'secondary', () => answer(actions.length - 1)))], { locked: true, label: 'Ответ на атаку' });
}
function openCounter({ against, actions }, answer) {
  openSheet([el('h2', {}, `${who(against.by)} отвечает: ${title(against.card, against.as)}`), el('p', {}, 'Можно сбросить эту карту, и она не сработает.'), el('div', { className: 'options' }, ...unique(actions.map((a, index) => ({ ...a, index })).filter(a => a.kind !== 'pass'), a => a.card.type).map(a => option(small(a.card.type), title(a.card, a.as), 'Отменит этот ответ', () => answer(a.index), true))), el('div', { className: 'actions' }, button('Не вмешиваться', 'secondary', () => answer(actions.length - 1)))], { locked: true, label: 'Ответ на карту' });
}
function openDiscard({ count, min = count, reason }, answer) {
  const refresh = reason === 'refresh';
  const chosen = new Set(), confirm = button('Сбросить', 'primary', () => answer([...chosen])); confirm.disabled = true;
  const nodes = game.players[ME].hand.map(card => { const node = el('button', { type: 'button', 'aria-label': CARDS[card.type].name, 'aria-pressed': 'false', onclick: () => { if (chosen.has(card.id)) chosen.delete(card.id); else { if (chosen.size === count) { const first = [...chosen][0]; chosen.delete(first); nodes.find(n => n.dataset.id === first).setAttribute('aria-pressed', 'false'); } chosen.add(card.id); } node.setAttribute('aria-pressed', String(chosen.has(card.id))); confirm.disabled = chosen.size < min; } }, picture(small(card.type))); node.dataset.id = card.id; return node; });
  openSheet([el('h2', {}, refresh ? 'Сбросить карты и закончить ход' : `Сбросьте ${count} ${plural(count, 'карту', 'карты', 'карт')}`), el('p', {}, refresh ? `Выберите одну или две. В начале следующего хода доберёте до ${HAND}.` : `В конце хода в руке остаётся не больше ${HAND} карт.`), el('div', { className: 'grid' }, ...nodes), el('div', { className: 'actions' }, confirm, refresh ? button('Отмена', 'secondary', dismissSheet) : null)], { locked: !refresh, label: refresh ? 'Сброс вместо хода' : 'Сброс карт' });
}

function showEnd(result) {
  attack = null; render();
  const won = result.winners.includes(ME), draw = result.winners.length > 1;
  const head = draw ? (won ? 'Ничья, и вы среди лидеров' : 'Ничья у соперников') : won ? 'Вы победили!' : `Победа: ${who(result.winners[0])}`;
  const why = result.reason === 'goal' ? `${won ? 'Вы выполнили цель' : 'Соперник выполнил цель'} «${GOALS[result.goal].name}».` : result.reason === 'berries' ? (won ? 'Вы первым собрали 4 ягоды. Самое время издать победный рык.' : 'Соперник первым собрал 4 ягоды.') : 'Вышел третий Бананаптор. Считаем ягоды в руках.';
  write(head, 'log-turn');
  openSheet([el('h2', {}, head), el('p', {}, why), el('div', { className: 'score' }, ...game.players.map(player => el('div', { className: result.winners.includes(player.id) ? 'won' : '' }, el('header', {}, el('span', {}, Who(player.id), game.mode === 'basic' ? null : el('small', {}, ` · ${GOALS[player.goal].name}`)), el('span', {}, `${result.berries[player.id]} ${plural(result.berries[player.id], 'ягода', 'ягоды', 'ягод')}`)), el('ul', {}, ...player.hand.map(card => el('li', {}, picture(small(card.type), CARDS[card.type].name))))))), el('div', { className: 'actions' }, button('Ещё партию', 'primary', startGame), button('Сменить оппонентов', 'secondary', leaveGame))], { locked: true, label: 'Итог партии' });
}
function startGame() {
  const current = ++session, alive = work => current === session ? work() : new Promise(() => {});
  closeSheet(); handNodes.clear(); forms.clear(); known.clear(); attack = null; pending = null; $('#log-list').replaceChildren(); showScreen('game'); renderSpeed();
  const pause = request => alive(() => wait(request.type === 'turn' ? 650 : 500));
  game = new Game({ agents: [human, ...rivals.map(item => new Bot(item.name, { pause }))], first: ME, mode: modeOf(), emit: event => alive(async () => { await onEvent(event); if (current !== session) await new Promise(() => {}); }) });
  game.run().then(result => { if (current === session) showEnd(result); }).catch(error => { console.error(error); if (current === session) openSheet([el('h2', {}, 'Партия прервалась'), el('p', {}, 'Произошла ошибка. Начните новую партию.'), el('div', { className: 'actions' }, button('Новая партия', 'primary', startGame))], { locked: true, label: 'Ошибка' }); });
}
rivals = pickRivals(wanted()); renderRivals(); renderSpeed();
