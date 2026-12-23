// Правила «Фруктозавриков» без интерфейса. Игроки — объекты с методами decide(request, view) и observe(event).
import { CARDS, GOALS, berriesOf, buildDeck, goalDeck } from './cards.js';
export const HAND = 5, LAST_BANANA = 3, REFRESH = 2;
const KIWI_FORMS = ['apple', 'pack', 'yoyo', 'banana', 'pineapple', 'weed', 'peach'];
class Finished { constructor(result) { this.result = result; } }

export class Game {
  constructor({ agents, rng = Math.random, first = null, mode = 'basic', emit = async () => {} }) {
    this.agents = agents; this.rng = rng; this.emitUI = emit; this.first = first; this.mode = mode;
    this.players = agents.map((agent, id) => ({ id, name: agent.name, hand: [], front: [], river: null, goal: 'goal-four' }));
    this.deck = []; this.discard = []; this.bananas = []; this.table = [];
    this.turn = 0; this.turnCount = 0;
  }
  shuffle(cards) { for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; }

  // Каждый участник получает событие в том виде, в каком видел бы его за столом.
  async emit(event) {
    this.agents.forEach((agent, id) => {
      if (!agent.observe) return;
      const seen = !event.seenBy || event.seenBy.includes(id);
      agent.observe(seen ? event : { ...event, card: null, cards: null, goal: null });
    });
    await this.emitUI(event);
  }
  view(id) {
    return {
      me: id, mode: this.mode, goal: this.players[id].goal, hand: [...this.players[id].hand], deck: this.deck.length, discard: [...this.discard], bananas: [...this.bananas],
      players: this.players.map(p => ({ id: p.id, name: p.name, count: p.hand.length, front: [...p.front], river: p.river })),
    };
  }
  async ask(id, request) {
    const answer = await this.agents[id].decide(request, this.view(id));
    if (request.type === 'discard') {
      const ids = new Set(answer);
      if (ids.size > request.count || ids.size < (request.min ?? request.count) || [...ids].some(card => !this.players[id].hand.some(own => own.id === card))) throw new Error('Неверный сброс');
      return [...ids];
    }
    if (!request.actions[answer]) throw new Error(`Недопустимый ход: ${request.type}`);
    return request.actions[answer];
  }

  zone({ zone, player }) {
    if (zone === 'hand' || zone === 'front') return this.players[player][zone];
    return this[zone];
  }
  async move(card, from, to, seenBy) {
    const count = from.zone === 'hand' ? this.players[from.player].hand.length : 0;
    if (from.zone === 'river') this.players[from.player].river = null;
    else { const source = this.zone(from), index = source.indexOf(card); if (index < 0) throw new Error(`Карты ${card.id} нет в зоне ${from.zone}`); source.splice(index, 1); }
    if (to.zone === 'river') this.players[to.player].river = card; else this.zone(to).push(card);
    await this.emit({ type: 'move', card, from, to, seenBy, count });
    if (to.zone === 'hand' && this.reached(to.player)) { const { goal } = this.players[to.player]; throw new Finished({ reason: goal === 'goal-four' ? 'berries' : 'goal', goal, winners: [to.player] }); }
  }
  // Культист побеждает не картами в руке, а в момент подсчёта после третьего Бананаптора.
  reached(id) { const { goal, hand } = this.players[id]; return goal !== 'goal-cultist' && GOALS[goal].have(hand, this.bananas) >= GOALS[goal].need; }
  async refill() {
    if (this.deck.length || !this.discard.length) return this.deck.length > 0;
    this.deck = this.shuffle(this.discard); this.discard = [];
    await this.emit({ type: 'reshuffle' });
    return true;
  }
  async draw(id, count = 1) {
    let drawn = 0;
    for (; drawn < count && await this.refill(); drawn++) await this.move(this.deck.at(-1), { zone: 'deck' }, { zone: 'hand', player: id }, [id]);
    return drawn;
  }
  random(cards) { return cards[Math.floor(this.rng() * cards.length)]; }

  async run() {
    try {
      const goals = this.shuffle(goalDeck(this.mode, this.players.length));
      this.players.forEach((player, i) => { player.goal = goals[i]; });
      // Если чья-то цель выполнена сразу после раздачи, пересдаём: иначе партия закончится до первого хода.
      do {
        const deck = this.shuffle(buildDeck(this.players.length));
        this.players.forEach(player => { player.hand = deck.splice(-HAND); });
        this.deck = deck;
      } while (this.players.some(player => this.reached(player.id)));
      this.turn = this.first ?? Math.floor(this.rng() * this.players.length);
      await this.emit({ type: 'start', first: this.turn });
      for (;;) { await this.playTurn(this.turn); this.turn = (this.turn + 1) % this.players.length; }
    } catch (finish) {
      if (!(finish instanceof Finished)) throw finish;
      this.result = { ...finish.result, berries: this.players.map(player => berriesOf(player.hand)) };
      await this.emit({ type: 'end', result: this.result });
      return this.result;
    }
  }

  async playTurn(id) {
    const player = this.players[id];
    this.turnCount++; this.yoyoUsed = new Set();
    await this.emit({ type: 'turn', player: id });
    await this.draw(id, Math.max(0, HAND - player.hand.length));
    let played = 0;
    for (;;) {
      const action = await this.ask(id, { type: 'turn', actions: this.turnActions(id, !played) });
      if (action.kind === 'end') break;
      // Тестовое правило: вместо игры карт можно сбросить одну или две и закончить ход.
      if (action.kind === 'refresh') { await this.emit({ type: 'refresh', player: id }); await this.dropCards(id, Math.min(REFRESH, player.hand.length), 'refresh', 1); break; }
      played++; await this.play(id, action);
    }
    if (player.hand.length > HAND) await this.dropCards(id, player.hand.length - HAND);
  }
  async dropCards(id, count, reason = 'limit', min = count) {
    const ids = await this.ask(id, { type: 'discard', count, min, reason });
    for (const cardId of ids) await this.move(this.players[id].hand.find(card => card.id === cardId), { zone: 'hand', player: id }, { zone: 'discard' });
  }

  others(id) { return this.players.filter(player => player.id !== id); }
  attackable(id) { return this.players[id].river ? [] : this.others(id).filter(player => !player.river); }
  turnActions(id, fresh = false) {
    const actions = [], free = this.attackable(id), withCards = free.filter(p => p.hand.length);
    for (const card of this.players[id].hand) {
      for (const as of card.type === 'kiwi' ? KIWI_FORMS : [card.type]) {
        const add = extra => actions.push({ kind: 'play', card, as, ...extra });
        if (['apple', 'pack'].includes(as) || (as === 'yoyo' && !this.yoyoUsed.has(card.id))) withCards.forEach(p => add({ target: p.id }));
        else if (as === 'banana') free.forEach(p => add({ target: p.id }));
        else if (as === 'pineapple') {
          for (const p of this.players) for (const item of [...p.front, p.river].filter(Boolean)) add({ item, owner: p.id });
          withCards.forEach(p => add({ target: p.id }));
        } else if (as === 'weed') this.discard.forEach(pick => add({ pick }));
        else if (as === 'leader') { if (free.length) add(); }
        else if (as === 'tourists' || as === 'swap') {
          this.others(id).filter(p => p.hand.length).forEach(p => add({ target: p.id }));
          if (as === 'tourists' && this.mode !== 'basic') this.others(id).forEach(p => add({ target: p.id, spy: true }));
        }
        else if (as === 'river') this.players.forEach(p => add({ target: p.id }));
        else if (['peach', 'newbie', 'rain', 'female'].includes(as)) add();
      }
    }
    if (fresh && this.players[id].hand.length) actions.push({ kind: 'refresh' });
    actions.push({ kind: 'end' });
    return actions;
  }

  async play(id, { card, as, target, item, owner, pick, spy }) {
    const hand = { zone: 'hand', player: id }, table = { zone: 'table' };
    await this.emit({ type: 'play', player: id, card, as, target, item, owner, pick });
    if (as === 'peach') return this.move(card, hand, { zone: 'front', player: id });
    if (as === 'river') return this.move(card, hand, { zone: 'river', player: target });
    await this.move(card, hand, table);
    if (['apple', 'pack', 'banana', 'yoyo'].includes(as) || (as === 'pineapple' && target !== undefined)) return this.attack(id, target, [{ card, as }]);
    if (as === 'pineapple') await this.move(item, { zone: item === this.players[owner].river ? 'river' : 'front', player: owner }, { zone: 'discard' });
    if (as === 'weed') await this.move(pick, { zone: 'discard' }, hand);
    if (as === 'newbie') await this.draw(id, 3);
    if (as === 'female') await this.draw(id, 2);
    if (as === 'rain') for (let i = 0; i < this.players.length; i++) await this.draw((id + i) % this.players.length);
    if (as === 'tourists' && spy) await this.emit({ type: 'spy', player: id, target, goal: this.players[target].goal, seenBy: [id, target] });
    else if (as === 'tourists') await this.emit({ type: 'peek', player: id, target, cards: [...this.players[target].hand], seenBy: [id, target] });
    if (as === 'swap') {
      await this.move(this.random(this.players[target].hand), { zone: 'hand', player: target }, hand, [id, target]);
      return this.move(card, table, { zone: 'hand', player: target });
    }
    if (as === 'leader') await this.gather(id);
    await this.move(card, table, { zone: 'discard' });
  }
  async gather(id) {
    const units = [];
    for (const player of this.players) for (const card of player.hand.filter(c => c.type === 'apple' || c.type === 'pack')) {
      await this.move(card, { zone: 'hand', player: player.id }, { zone: 'table' });
      units.push({ card, as: card.type });
    }
    if (!units.length) return this.emit({ type: 'nobody' });
    const action = await this.ask(id, { type: 'leaderTarget', units, actions: this.attackable(id).map(p => ({ target: p.id })) });
    await this.attack(id, action.target, units);
  }

  async attack(by, target, units) {
    const attack = { by, target, redirects: [], units: units.map(unit => ({ ...unit, live: true, power: unit.as === 'pack' ? 2 : 1 })) };
    const checked = new Set(), live = () => attack.units.filter(unit => unit.live);
    await this.emit({ type: 'attack', attack });
    for (;;) {
      const defender = attack.target;
      if (!checked.has(defender)) {
        checked.add(defender);
        for (const peach of [...this.players[defender].front]) {
          if (!live().length || !await this.refill()) break;
          const shown = this.deck.at(-1), saved = CARDS[shown.type].kind === 'berry';
          await this.emit({ type: 'peach', player: defender, peach, shown, saved });
          await this.move(shown, { zone: 'deck' }, { zone: 'discard' });
          if (saved) attack.units.forEach(unit => { unit.live = false; });
        }
        if (!live().length) break;
      }
      const actions = this.reactions(defender, attack);
      if (actions.length === 1) break;
      const action = await this.ask(defender, { type: 'react', attack, actions });
      if (action.kind === 'pass') break;
      await this.react(defender, action, attack);
      if (!live().length) break;
    }
    if (live().length) await this.resolve(attack); else await this.emit({ type: 'cancelled', attack });
    for (const { card, as, live: worked } of attack.units) {
      const back = as === 'yoyo' && worked;
      if (back) this.yoyoUsed.add(card.id);
      await this.move(card, { zone: 'table' }, as === 'banana' ? { zone: 'bananas' } : back ? { zone: 'hand', player: by } : { zone: 'discard' });
    }
    for (const { card } of attack.redirects) await this.move(card, { zone: 'table' }, { zone: 'discard' });
    if (this.bananas.length >= LAST_BANANA) {
      const cultist = this.players.find(player => player.goal === 'goal-cultist');
      if (cultist) throw new Finished({ reason: 'goal', goal: cultist.goal, winners: [cultist.id] });
      const totals = this.players.map(player => berriesOf(player.hand)), best = Math.max(...totals);
      throw new Finished({ reason: 'bananas', winners: totals.flatMap((total, id) => total === best ? [id] : []) });
    }
  }
  // Кому достаётся добыча. Обычно атакующему, но если атаку перевели на него самого — тому, кто перевёл.
  taker(attack) { return attack.target === attack.by ? attack.redirects.at(-1)?.by ?? attack.by : attack.by; }
  reactions(id, attack) {
    const actions = [], units = attack.units.filter(unit => unit.live), banana = units.some(unit => unit.as === 'banana');
    const soft = units.find(unit => unit.as === 'pack' && unit.power === 2) || units.find(unit => unit.as === 'apple');
    const targets = this.others(id).filter(player => !player.river);
    for (const card of this.players[id].hand) {
      const kiwi = card.type === 'kiwi', can = type => kiwi || card.type === type, add = (as, extra) => actions.push({ kind: 'react', card, as, ...extra });
      if (can('raspberry') && soft) add('raspberry', { unit: soft });
      if (can('coconut')) add('coconut');
      if (can('pineapple')) {
        units.forEach(unit => add('pineapple', { unit }));
        const last = attack.redirects.at(-1);
        if (last) add('pineapple', { redirect: last });
      }
      if (card.type === 'pear' && !banana) targets.forEach(p => add('pear', { target: p.id }));
      if (card.type === 'female' && banana) targets.forEach(p => add('female', { target: p.id }));
    }
    actions.push({ kind: 'pass' });
    return actions;
  }
  async react(id, { card, as, unit, redirect, target }, attack) {
    await this.emit({ type: 'react', player: id, card, as, unit, redirect, target, attack });
    await this.move(card, { zone: 'hand', player: id }, { zone: 'table' });
    if (as === 'pear' || as === 'female') { attack.redirects.push({ card, by: id }); attack.target = target; return this.emit({ type: 'redirect', attack, from: id }); }
    if (await this.stands(card, as, id, this.taker(attack), attack)) {
      if (as === 'coconut') attack.units.forEach(item => { item.live = false; });
      if (as === 'raspberry') { if (unit.power === 2) unit.power = 1; else unit.live = false; }
      if (as === 'pineapple' && unit) unit.live = false;
      if (as === 'pineapple' && redirect) {
        attack.redirects.pop(); attack.target = redirect.by;
        await this.move(redirect.card, { zone: 'table' }, { zone: 'discard' });
        await this.emit({ type: 'redirect', attack, from: id, returned: true });
      }
    }
    await this.move(card, { zone: 'table' }, { zone: 'discard' });
  }
  // На ответную карту можно ответить Ананапахой, на неё — ещё одной, и так далее.
  async stands(card, as, owner, opponent, attack) {
    if (owner === opponent) return true;
    for (;;) {
      const actions = this.players[opponent].hand.filter(c => c.type === 'pineapple' || c.type === 'kiwi').map(c => ({ kind: 'counter', card: c, as: 'pineapple' }));
      if (!actions.length) return true;
      actions.push({ kind: 'pass' });
      const action = await this.ask(opponent, { type: 'counter', against: { card, as, by: owner }, attack, actions });
      if (action.kind === 'pass') return true;
      await this.emit({ type: 'counter', player: opponent, card: action.card, against: { card, as, by: owner } });
      await this.move(action.card, { zone: 'hand', player: opponent }, { zone: 'table' });
      const stopped = await this.stands(action.card, 'pineapple', opponent, owner, attack);
      await this.move(action.card, { zone: 'table' }, { zone: 'discard' });
      if (stopped) { await this.emit({ type: 'negated', card, as, by: owner }); return false; }
    }
  }
  async resolve(attack) {
    const { target } = attack, taker = this.taker(attack), victim = this.players[target], from = { zone: 'hand', player: target };
    await this.emit({ type: 'hit', attack });
    for (const { as, power, live } of attack.units) {
      if (!live) continue;
      if (as === 'banana') {
        // Вдвоём после третьего Бананаптора рука сохраняется для подсчёта ягод.
        if (this.players.length === 2 && this.bananas.length + 1 >= LAST_BANANA) continue;
        for (const card of [...victim.hand]) await this.move(card, from, { zone: 'discard' });
      } else if (as === 'pineapple') { if (victim.hand.length) await this.move(this.random(victim.hand), from, { zone: 'discard' }); }
      else for (let i = 0; i < power && victim.hand.length && taker !== target; i++) await this.move(this.random(victim.hand), from, { zone: 'hand', player: taker }, [taker, target]);
    }
  }
}
