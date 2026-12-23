// Боты знают только то, что видел бы игрок за столом: события приходят к ним уже без скрытых карт.
import { CARDS, GOALS, berriesOf, buildDeck } from './cards.js';
const KEEP = { newbie: 9, weed: 7, yoyo: 7, kiwi: 7, coconut: 6, female: 5, pear: 5, peach: 5, river: 5, pack: 5, swap: 5, pineapple: 4, banana: 4, leader: 4, rain: 4, apple: 3, tourists: 2, raspberry: 2.5 };
const COST = { raspberry: .15, female: .3, pear: .5, coconut: .8, pineapple: .9, kiwi: 1.1 };
const best = (items, score) => { let top = 0; items.forEach((item, i) => { if (score[i] > score[top]) top = i; }); return top; };

export class Bot {
  constructor(name, { rng = Math.random, pause = async () => {} } = {}) { this.name = name; this.rng = rng; this.pause = pause; this.known = new Map(); this.plays = 0; this.swaps = 0; this.idleSwaps = 0; this.goals = new Map(); }
  observe(event) {
    if (event.type === 'turn') { this.idleSwaps = this.plays > 0 && this.plays === this.swaps ? this.idleSwaps + 1 : this.plays ? 0 : this.idleSwaps; this.plays = 0; this.swaps = 0; }
    if (event.type === 'spy' && event.goal) this.goals.set(event.target, event.goal);
    if (event.type === 'play') { this.plays++; if (event.as === 'swap') this.swaps++; }
    if (event.type === 'peek' && event.cards) for (const card of event.cards) this.known.set(card.id, { type: card.type, holder: event.target, sure: 1 });
    if (event.type !== 'move') return;
    const { card, from, to } = event;
    if (card) { this.known.delete(card.id); if (to.zone === 'hand') this.known.set(card.id, { type: card.type, holder: to.player, sure: 1 }); }
    else if (from.zone === 'hand') for (const item of this.known.values()) if (item.holder === from.player) item.sure *= 1 - 1 / Math.max(event.count, 1);
  }
  // Сколько ягод примерно у каждого: известные карты плюс средняя доля ягод среди невиданных.
  estimate(view) {
    const visible = [...view.hand, ...view.discard, ...view.bananas, ...view.players.flatMap(p => [...p.front, p.river].filter(Boolean))];
    const known = [...this.known.values()].filter(item => item.holder !== view.me);
    const deck = buildDeck(view.players.length);
    const berries = berriesOf(deck) - berriesOf(visible) - known.reduce((sum, item) => sum + berriesOf([item]) * item.sure, 0);
    const density = Math.max(0, berries) / Math.max(1, deck.length - visible.length - known.reduce((sum, item) => sum + item.sure, 0));
    return view.players.map(player => {
      const own = known.filter(item => item.holder === player.id), sure = own.reduce((sum, item) => sum + item.sure, 0);
      return own.reduce((sum, item) => sum + berriesOf([item]) * item.sure, 0) + Math.max(0, player.count - sure) * density;
    });
  }
  // Насколько карта нужна для цели бота: 0 — не нужна.
  worth(card, view) {
    const { have } = GOALS[view.goal], { hand } = view;
    if (view.goal === 'goal-cultist') return card.type === 'banana' || card.type === 'kiwi' ? 1 : 0;
    return hand.includes(card) ? have(hand, []) - have(hand.filter(own => own !== card), []) : have([...hand, card], []) - have(hand, []);
  }
  async decide(request, view) {
    await this.pause(request);
    const goal = GOALS[view.goal];
    // Кто охотится не за ягодами, тот с ягодами не опасен. Свой прогресс переводим в шкалу «сколько из четырёх».
    const est = this.estimate(view).map((value, id) => /mom|collector|cultist/.test(this.goals.get(id) ?? '') ? value * .3 : value);
    const mine = view.goal === 'goal-cultist' ? 0 : goal.have(view.hand, []) / goal.need * 4, jitter = () => this.rng() * .4;
    if (request.type === 'discard') {
      const sorted = [...view.hand].sort((a, b) => this.keep(a, view) - this.keep(b, view));
      const junk = request.reason === 'refresh' ? Math.max(1, sorted.filter(card => this.worth(card, view) === 0).length) : request.count;
      return sorted.slice(0, Math.min(request.count, junk)).map(card => card.id);
    }
    const steal = id => { const p = view.players[id]; return p.count ? est[id] / p.count * 2.5 + (est[id] >= 2.7 ? 1.5 : 0) : -1; };
    if (request.type === 'leaderTarget') return best(request.actions, request.actions.map(a => steal(a.target) + view.players[a.target].count * .1 + jitter()));
    if (request.type === 'turn') return best(request.actions, request.actions.map(a => a.kind === 'end' ? 0 : a.kind === 'refresh' ? this.refreshScore(view) : this.turnScore(a, view, est, mine, steal) + jitter() - Math.max(0, this.plays - 12) * 2));
    return this.answer(request, view, est, mine);
  }
  keep(card, view) {
    const worth = this.worth(card, view);
    if (worth) return 100 * worth;
    if (CARDS[card.type].kind === 'berry') return 8; // ягоду лучше не отдавать соперникам через сброс
    return KEEP[card.type] - view.hand.filter(own => own.type === card.type).length * .8 + this.rng() * .1;
  }
  // Сбрасывать стоит, когда рука забита ненужным, а сыграть нечего.
  refreshScore(view) { return view.hand.length >= 5 && view.hand.some(card => !this.worth(card, view)) ? .7 : -1; }
  turnScore(action, view, est, mine, steal) {
    const { card, as } = action;
    if (as === 'weed' && this.worth(action.pick, view)) return 10 + this.worth(action.pick, view);
    if (view.goal === 'goal-cultist' && as === 'banana') return 7 + est[action.target];
    const base = this.baseScore(action, view, est, mine, steal);
    // Карту, нужную для цели, держим в руке: чем ближе победа, тем крепче.
    return this.worth(card, view) && as !== 'yoyo' ? base - 2 - mine : base;
  }
  baseScore({ card, as, target, item, owner, pick, spy }, view, est, mine, steal) {
    const leader = Math.max(...est.filter((_, id) => id !== view.me)), kiwi = card.type === 'kiwi' ? 1 : 0;
    const full = view.hand.length >= 5 ? .6 : 0;
    switch (as) {
      case 'newbie': return 8;
      case 'weed': if (pick.type === 'weed') return -3; // иначе два Сорнякона доставали бы друг друга бесконечно
        return CARDS[pick.type].kind === 'berry' ? 1.5 : (KEEP[pick.type] - 5.5) * .5 - kiwi * 2;
      case 'peach': return kiwi ? -1 : 6;
      case 'yoyo': return 5 + steal(target);
      case 'tourists': return spy ? (this.goals.has(target) ? -1 : 4.4) : 4 + est[target] * .3;
      case 'swap': return 2.5 + steal(target) - this.swaps * 4 - this.idleSwaps * 3; // двумя Обменными заврами можно меняться без конца
      case 'pack': return (kiwi ? (mine >= 2 ? -2 : -.6) : 2.5) + steal(target);
      case 'apple': return (kiwi ? -3 : 2) + steal(target);
      case 'leader': return leader > 1 || full ? 3 : .5;
      case 'rain': return 1 + full + (mine >= 3 ? 1.5 : 0) - (leader >= 2.6 ? 3 : 0);
      case 'female': return mine >= 2 ? -1 + full : 1.5;
      case 'river': return target === view.me ? (mine >= 2 ? 4 : -1) : -2;
      case 'pineapple':
        if (item) return item.type === 'river' ? (owner === view.me ? -.5 + full : est[owner] >= 2 ? 3 - kiwi : -1) : owner !== view.me && est[owner] >= 2.5 ? .3 - kiwi : -2;
        return steal(target) - (mine >= 2 ? 1.8 : .9) - kiwi + full * .5;
      case 'banana': {
        const rest = Math.max(0, ...est.filter((_, id) => id !== view.me && (id !== target || view.players.length === 2)));
        // Вчетвером с тайными целями за столом может сидеть Культист: приближать третьего Бананаптора опасно.
        const cultist = view.mode === 'goals' && view.players.length >= 4 ? (view.bananas.length + 1) * 1.5 : 0;
        if (cultist) return est[target] * 1.6 - 2 - kiwi * 1.2 - cultist;
        if (view.bananas.length === 2) return berriesOf(view.hand) > rest + .4 ? 9 : est[target] >= 3.2 ? 1 : -5;
        return est[target] * 1.6 - 2 - kiwi * 1.2 + full;
      }
    }
    return -9;
  }
  answer({ type, attack, actions }, view, est, mine) {
    const last = view.bananas.length === 2, count = Math.max(1, view.hand.length);
    const loss = unit => unit.as === 'banana' ? (last && view.players.length === 2 ? 0 : mine * 1.2 + .5) : (mine / count * 1.6 + .15) * unit.power;
    const live = attack.units.filter(unit => unit.live), total = live.reduce((sum, unit) => sum + loss(unit), 0);
    const cost = card => COST[card.type] ?? 1;
    if (type === 'counter') {
      const defending = attack.target === view.me;
      const stake = defending ? total : live.reduce((sum, unit) => sum + (unit.as === 'banana' ? est[attack.target] : est[attack.target] / Math.max(1, view.players[attack.target].count) * unit.power), 0);
      return best(actions, actions.map(a => a.kind === 'pass' ? 0 : stake - cost(a.card) - (defending ? 0 : .5)));
    }
    return best(actions, actions.map(a => {
      if (a.kind === 'pass') return 0;
      const gain = a.as === 'raspberry' ? loss({ ...a.unit, power: 1 }) : a.as === 'pineapple' && a.unit ? loss(a.unit) : total;
      const aim = a.target === undefined ? 0 : est[a.target] * .15 + (a.target === attack.by ? .3 : 0);
      return gain + aim - cost(a.card);
    }));
  }
}
