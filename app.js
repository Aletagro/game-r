'use strict';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// A normal page scroll drives the tabletop; scrolling is never intercepted.
const chapters = $$('.chapter');
const tabletop = $('.story-visual');
const phases = ['ПЕРВАЯ ИДЕЯ', 'ЖИВОЙ ПРОТОТИП', 'ИГРА ОБРЕТАЕТ ХАРАКТЕР', 'МОЖНО ОТКРЫВАТЬ'];
const captions = ['Всё начинается с вопроса.', 'Проверяем идею за игровым столом.', 'Правила, баланс и свой визуальный мир.', 'Из истории — в настоящую игру.'];
let currentStage = -1;
let scrollQueued = false;
const pass = $('.journey-pass');
function renderScroll() {
  const mobile = window.innerWidth <= 760;
  const target = window.innerHeight * (mobile ? 0.68 : 0.5);
  let stage = 0;
  chapters.forEach((chapter, i) => { if (chapter.getBoundingClientRect().top <= target) stage = i; });
  if (stage !== currentStage) {
    currentStage = stage;
    tabletop.dataset.stage = String(stage);
    chapters.forEach((chapter, i) => chapter.classList.toggle('is-active', i === stage));
    $('#scene-phase').textContent = phases[stage];
    $('#scene-caption').textContent = captions[stage];
  }
  if (!reducedMotion.matches) document.documentElement.style.setProperty('--scroll', String(Math.min(window.scrollY / window.innerHeight, 1)));
  const footerTop = $('#contact').getBoundingClientRect().top;
  pass.classList.toggle('visible', window.scrollY > window.innerHeight * 0.5 && footerTop > window.innerHeight * 0.75);
  scrollQueued = false;
}
function queueScroll() { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(renderScroll); } }
window.addEventListener('scroll', queueScroll, { passive: true });
window.addEventListener('resize', queueScroll);
renderScroll();

// A small travel passport records the chapters actually encountered.
const stops = $$('.pass-stops a');
const visited = new Set();
if ('IntersectionObserver' in window) {
  const routeObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      visited.add(entry.target.id);
      stops.forEach(stop => {
        stop.classList.toggle('visited', visited.has(stop.dataset.stop));
        stop.classList.toggle('active', stop.dataset.stop === entry.target.id);
        if (stop.dataset.stop === entry.target.id) stop.setAttribute('aria-current', 'location');
        else stop.removeAttribute('aria-current');
      });
      $('#pass-label').textContent = `Главы открыты · ${visited.size}/4`;
    });
  }, { rootMargin: '-15% 0px -30% 0px', threshold: 0 });
  stops.forEach(stop => routeObserver.observe(document.getElementById(stop.dataset.stop)));
  const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); }
  }), { threshold: 0.08 });
  $$('.opening-heading, .worlds-heading, .world-card, .team-title, .person, .brief-heading, .faq').forEach(element => {
    element.classList.add('reveal'); revealObserver.observe(element);
  });
}

const purposes = {
  business: { kicker: 'БРЕНД СТАНОВИТСЯ ОПЫТОМ', title: 'Не просто подарить.\nВовлечь в свою историю.', text: 'Игра для партнёров, команды или гостей события. Ваши продукты, люди и ценности становятся частью игрового мира и решений за столом.', image: 'craftsman', alt: 'Иллюстрация мастера из игрового мира GameR', value: 'Для бизнеса' },
  personal: { kicker: 'ВАШИ ЛЮДИ. ВАШИ ШУТКИ. ВАША ИГРА.', title: 'Собрать близких.\nИ сохранить важное.', text: 'Семейные истории, памятные места и знакомые герои. Персональная игра может стать подарком на свадьбу, день рождения или просто поводом встретиться.', image: 'journey', alt: 'Путники на фоне тёплого заката — иллюстрация GameR', value: 'Для близких' },
  author: { kicker: 'ИДЕЕ ПОРА ВЫЙТИ ИЗ ГОЛОВЫ', title: 'У вас есть мир?\nДадим ему правила.', text: 'Персонажи, наброски механики или совсем новая задумка. Поможем собрать из них работающую игру: с понятными правилами, своим ритмом и характером.', image: 'dragon-eye', alt: 'Драконий глаз с отражением сказочного мира — иллюстрация GameR', value: 'Своя идея' }
};
let selectedPurpose = 'business';
const tabs = $$('.purpose-tabs [role="tab"]');
function selectPurpose(key, focus = false) {
  selectedPurpose = key;
  const data = purposes[key];
  tabs.forEach(tab => { const selected = tab.dataset.purpose === key; tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; if (selected && focus) tab.focus(); });
  $('#purpose-panel').setAttribute('aria-labelledby', `tab-${key}`);
  $('#purpose-kicker').textContent = data.kicker;
  $('#purpose-title').replaceChildren();
  data.title.split('\n').forEach((line, i) => { if (i) $('#purpose-title').append(document.createElement('br')); $('#purpose-title').append(document.createTextNode(line)); });
  $('#purpose-text').textContent = data.text;
  $('#purpose-image').src = `assets/${data.image}.webp`;
  $('#purpose-image').alt = data.alt;
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectPurpose(tab.dataset.purpose));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (i + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) { event.preventDefault(); selectPurpose(tabs[next].dataset.purpose, true); }
  });
});
$('#purpose-choose').addEventListener('click', () => {
  const input = $$('input[name="purpose"]').find(input => input.value === purposes[selectedPurpose].value);
  input.checked = true; updateBrief();
});

const galleries = {
  ural: { title: 'Урал', kicker: 'СКАЗЫ, ГОРЫ И ТАЙНЫ', description: 'Визуальный мир Урала: путешественники, сказочные места и игровое поле. Здесь история становится пространством для собственных решений.', images: [['ural', 'Образ игрового мира «Урал»'], ['map', 'Поле «Урал. Путешественники»'], ['mountains', 'Персонаж и горные пейзажи'], ['mistress', 'Героиня уральского мира']] },
  masters: { title: 'Горные мастера', kicker: 'МИР МАСТЕРОВ И САМОЦВЕТОВ', description: 'Мастерство, камень и магия уральских сказов. Обложка, персонажи и иллюстрации из материалов игры.', images: [['mountain-masters', 'Оформление игры «Горные мастера»'], ['craftsman', 'Мастер за работой'], ['workbench', 'Мастерская и работа с самоцветами'], ['fire', 'Огонь и горные тайны']] },
  places: { title: 'Бажовские места', kicker: 'ПУТЕШЕСТВИЕ ПО УРАЛЬСКИМ СКАЗАМ', description: 'Леса, скалы и тропы, на которых встречаются знакомые мотивы сказов. Иллюстрации задают настроение игрового путешествия.', images: [['bazhov-places', 'Оформление игры «Бажовские места»'], ['forest', 'Лесная тропа'], ['journey', 'Дорога над рекой'], ['mountains', 'Горы и путешественник']] },
  kingdom: { title: 'Квадратное королевство', kicker: 'КИДАЙ, РИСУЙ И ПРИДУМЫВАЙ', description: 'Семейная тетрадь-игра с кубиками и стираемыми фломастерами. Яркие герои и простые правила для совместной партии.', images: [['kingdom', 'Квадратное королевство'], ['kingdom-card', 'Игровой персонаж и его способности']] }
};
const gallery = $('#gallery');
$$('[data-gallery]').forEach(button => button.addEventListener('click', () => {
  const data = galleries[button.dataset.gallery];
  $('#gallery-title').textContent = data.title;
  $('#gallery-kicker').textContent = data.kicker;
  $('#gallery-description').textContent = data.description;
  $('#gallery-images').replaceChildren(...data.images.map(([name, caption]) => {
    const figure = document.createElement('figure'); const img = document.createElement('img'); const label = document.createElement('figcaption');
    img.src = `assets/${name}.webp`; img.alt = caption; img.loading = 'lazy'; label.textContent = caption; figure.append(img, label); return figure;
  }));
  gallery.showModal(); document.body.classList.add('modal-open'); gallery.scrollTop = 0;
}));
$('.gallery-close').addEventListener('click', () => gallery.close());
gallery.addEventListener('close', () => document.body.classList.remove('modal-open'));
gallery.addEventListener('click', event => {
  if (event.target !== gallery) return;
  const rect = gallery.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) gallery.close();
});
$('.gallery-cta').addEventListener('click', () => gallery.close());

const briefForm = $('#brief-form');
function briefText() {
  const data = new FormData(briefForm);
  return `${data.get('purpose')} · ${data.get('format')} · ${data.get('quantity')}`;
}
function updateBrief() { $('#brief-summary').textContent = briefText(); $('#copy-feedback').textContent = ''; $('#copy-brief').textContent = 'Скопировать карточку идеи'; $('#manual-copy')?.remove(); $('#manual-copy-label')?.remove(); }
briefForm.addEventListener('input', updateBrief); updateBrief();
briefForm.addEventListener('submit', async event => {
  event.preventDefault();
  const idea = $('#idea-text').value.trim();
  const text = `Здравствуйте, GameR! Хочу обсудить настольную игру.\n${briefText()}${idea ? '\nМоя история: ' + idea : ''}`;
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch {
    const fallback = document.createElement('textarea'); fallback.value = text; fallback.style.position = 'fixed'; fallback.style.opacity = '0'; document.body.append(fallback); fallback.select();
    try { copied = document.execCommand('copy'); } catch { copied = false; }
    fallback.remove();
  }
  if (copied) { $('#copy-brief').textContent = 'Карточка скопирована'; $('#copy-feedback').textContent = 'Готово! Теперь отправьте её нам по номеру ниже.'; }
  else {
    $('#copy-feedback').textContent = 'Браузер не разрешил копирование. Выделите текст карточки ниже и скопируйте вручную.';
    if (!$('#manual-copy')) { const label = document.createElement('label'); label.id = 'manual-copy-label'; label.htmlFor = 'manual-copy'; label.textContent = 'Текст вашей карточки'; const area = document.createElement('textarea'); area.id = 'manual-copy'; area.readOnly = true; briefForm.append(label, area); }
    $('#manual-copy').value = text; $('#manual-copy').focus(); $('#manual-copy').select();
  }
});
