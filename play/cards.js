// Состав основной колоды: 64 карты. kind: berry — ягода, dino — фруктозаврик, action — действие.
export const CARDS = {
  'berry-white': { name: 'Белая ягода', kind: 'berry', count: 3, berries: 1, text: 'Собирайте ягоды в руке. Разыграть её нельзя.' },
  'berry-pink': { name: 'Розовая ягода', kind: 'berry', count: 3, berries: 1, text: 'Собирайте ягоды в руке. Разыграть её нельзя.' },
  'berry-violet': { name: 'Фиолетовая ягода', kind: 'berry', count: 3, berries: 1, text: 'Собирайте ягоды в руке. Разыграть её нельзя.' },
  'berry-two': { name: '2 ягоды', kind: 'berry', count: 1, berries: 2, text: 'Считается за две ягоды. Разыграть её нельзя.' },
  apple: { name: 'Яблозаврик', kind: 'dino', count: 9, text: 'Возьмите случайную карту из руки другого игрока.' },
  pack: { name: 'Стая яблозавриков', kind: 'dino', count: 3, text: 'Возьмите две случайные карты из руки другого игрока.' },
  raspberry: { name: 'Малинотопс', kind: 'dino', count: 9, defence: true, text: 'Защита. Отменяет атаку Яблозаврика, а Стая возьмёт одну карту вместо двух.' },
  banana: { name: 'Бананаптор', kind: 'dino', count: 5, text: 'Сбросьте всю руку выбранного игрока. Третий Бананаптор заканчивает партию.' },
  coconut: { name: 'Кокодактиль', kind: 'dino', count: 3, defence: true, text: 'Защита. Отменяет атаку любых фруктозавров.' },
  peach: { name: 'Персиконда', kind: 'dino', count: 1, text: 'Положите перед собой. При атаке на вас открывается верхняя карта колоды: ягода отменяет атаку.' },
  yoyo: { name: 'Йо-Йондарин', kind: 'dino', count: 2, text: 'Возьмите случайную карту и верните Йо-Йондарина в руку. Один раз за ход.' },
  pineapple: { name: 'Ананапаха', kind: 'dino', count: 3, text: 'Сбросьте карту со стола или случайную карту из руки игрока. Можно сыграть в ответ на атаку.' },
  weed: { name: 'Сорнякон', kind: 'dino', count: 2, text: 'Возьмите любую карту из сброса.' },
  kiwi: { name: 'Кивилион', kind: 'dino', count: 3, text: 'Сыграйте его как любого другого фруктозаврика, в том числе в ответ на атаку.' },
  leader: { name: 'Вожак яблозавриков', kind: 'action', count: 1, text: 'Все выкладывают своих Яблозавриков и Стаи. Они вместе атакуют выбранного вами игрока.' },
  tourists: { name: 'Туристы', kind: 'action', count: 2, text: 'Посмотрите карты в руке соперника. Или его тайную цель, если играете с целями.' },
  newbie: { name: 'Новенький в команде', kind: 'action', count: 2, text: 'Доберите 3 карты.' },
  rain: { name: 'Ягодный дождь', kind: 'action', count: 2, text: 'Каждый игрок добирает по одной карте.' },
  swap: { name: 'Обменный завр', kind: 'action', count: 2, text: 'Возьмите случайную карту у игрока и отдайте ему Обменного завра.' },
  river: { name: 'Мультифруктовая река', kind: 'action', count: 1, text: 'Положите перед любым игроком. Он не может атаковать, и его нельзя атаковать.' },
  pear: { name: 'Переводной грушодон', kind: 'action', count: 2, defence: true, text: 'Защита. Переводит атаку на другого игрока. Если вернуть её атакующему, карту у него заберёте вы. Не действует на Бананаптора.' },
  female: { name: 'Самка бананаптора', kind: 'action', count: 2, defence: true, text: 'Переводит атаку Бананаптора на другого игрока. Или обменяйте её на 2 карты.' },
};
export const berriesOf = cards => cards.reduce((sum, card) => sum + (CARDS[card.type].berries || 0), 0);
// Цели: need — сколько нужно, have — сколько уже есть в руке (Культист считает сыгранных Бананапторов).
const colour = type => hand => hand.filter(card => card.type === type || card.type === 'berry-two').length;
export const GOALS = {
  'goal-four': { name: 'Собрать 4 ягоды', count: 5, need: 4, have: berriesOf, text: 'Соберите 4 любые ягоды.' },
  'goal-mom': { name: 'Мама яблозавриков', count: 1, need: 4, have: hand => hand.filter(card => ['apple', 'pack', 'leader'].includes(card.type)).length, text: 'Соберите в руке 4 карты: Яблозавриков, Стаи и Вожака.' },
  'goal-collector': { name: 'Коллекционер', count: 1, need: 5, have: hand => new Set(hand.filter(card => CARDS[card.type].kind === 'dino').map(card => card.type)).size, text: 'Соберите в руке 5 разных фруктозавриков.' },
  'goal-cultist': { name: 'Культист', count: 1, need: 3, have: (hand, bananas) => bananas.length, text: 'Дождитесь третьего сыгранного Бананаптора.' },
  'goal-white': { name: 'Белые ягоды', jam: true, count: 1, need: 3, have: colour('berry-white'), text: 'Соберите 3 белые ягоды. Карта «2 ягоды» считается за одну.' },
  'goal-pink': { name: 'Розовые ягоды', jam: true, count: 1, need: 3, have: colour('berry-pink'), text: 'Соберите 3 розовые ягоды. Карта «2 ягоды» считается за одну.' },
  'goal-violet': { name: 'Фиолетовые ягоды', jam: true, count: 1, need: 3, have: colour('berry-violet'), text: 'Соберите 3 фиолетовые ягоды. Карта «2 ягоды» считается за одну.' },
};
// basic — всем нужны 4 ягоды; goals — тайные цели; jam — «Ягодное варенье» для 2–3 игроков.
export function goalDeck(mode, players) {
  if (mode === 'basic') return Array(players).fill('goal-four');
  return Object.entries(GOALS).filter(([type, goal]) => mode === 'jam' ? goal.jam : !goal.jam && (type !== 'goal-cultist' || players >= 4)).flatMap(([type, goal]) => Array(goal.count).fill(type));
}
// Вдвоём правила советуют убрать Реку.
export function buildDeck(players) {
  const deck = [];
  for (const [type, { count }] of Object.entries(CARDS)) {
    if (type === 'river' && players === 2) continue;
    for (let i = 0; i < count; i++) deck.push({ id: `${type}-${i}`, type });
  }
  return deck;
}
