// The interface outside the 3D (ai/plan_0.md, "The screens"): the loading bar, the home page and its screens (map select, difficulty,
// the Hero Hall, the Workshop, the Field Guide, Settings), the pause screen and the result cards, toasts and dialogs. Plain DOM.
// The battle's own HUD is src/battle/hud.js. Buttons send events (ui.on(name, fn)), so the screens hold no game logic.
import { TOWERS, TOWER_ORDER, statsOf } from '../content/towers.js';
import { HEROES, HERO_ORDER } from '../content/heroes.js';
import { BALLOONS, BALLOON_ORDER } from '../content/balloons.js';
import { BOSSES } from '../content/bosses.js';
import { MAPS } from '../content/maps/index.js';
import { DIFFICULTIES, DIFFICULTY_ORDER, coinsFor } from '../content/economy.js';
import { starsOf, mapStars, mapOpen, nextUnlock, unlockedTowers } from '../meta/progress.js';
import { towerIcon, balloonIcon, heroIcon, bossIcon, coinIcon, starIcon, lockIcon } from './icons.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk.startsWith('--') ? sk : sk.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), sv);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const GITHUB_CORNER = '<svg viewBox="0 0 250 250" aria-hidden="true"><path d="M0,0 L115,115 L130,115 L142,142 L250,250 L250,0 Z"></path><path d="M128.3,109.0 C113.8,99.7 119.0,89.6 119.0,89.6 C122.0,82.7 120.5,78.6 120.5,78.6 C119.2,72.0 123.4,76.3 123.4,76.3 C127.3,80.9 125.5,87.3 125.5,87.3 C122.9,97.6 130.6,101.9 134.4,103.2" fill="currentColor" style="transform-origin: 130px 106px;" class="octo-arm"></path><path d="M115.0,115.0 C114.9,115.1 118.7,116.5 119.8,115.4 L133.7,101.6 C136.9,99.2 139.9,98.4 142.2,98.6 C133.8,88.0 127.5,74.4 143.8,58.0 C148.5,53.4 154.0,51.2 159.7,51.0 C160.3,49.4 163.2,43.6 171.4,40.1 C171.4,40.1 176.1,42.5 178.8,56.2 C183.1,58.6 187.2,61.8 190.9,65.4 C194.5,69.0 197.7,73.2 200.1,77.6 C213.8,80.2 216.3,84.9 216.3,84.9 C212.7,93.1 206.9,96.0 205.4,96.6 C205.1,102.4 203.0,107.8 198.3,112.5 C181.9,128.9 168.3,122.5 157.7,114.1 C157.9,116.9 156.7,120.9 152.7,124.9 L141.0,136.5 C139.8,137.7 141.6,141.9 141.8,141.8 Z" fill="currentColor" class="octo-body"></path></svg>';

export class UI {
  constructor({ audio, game }) {
    this.root = document.getElementById('ui');
    this.audio = audio;
    this.game = game;
    this.handlers = new Map();
    this.stack = [];
    this.overlayRoot = h('div', { id: 'overlay-root' });
    this.toasts = h('div', { id: 'toasts', 'aria-live': 'polite' });
    this.root.append(this.overlayRoot, this.toasts);
    // every button click: a little sound, and the audio unlocked by the gesture
    this.root.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) { this.audio.ensure(); this.audio.click(); } }, true);
    document.querySelector('[data-download]')?.addEventListener('click', (e) => this.downloadClick(e));
  }

  on(name, fn) { this.handlers.set(name, fn); }
  emit(name, ...args) { return this.handlers.get(name)?.(...args); }

  // ---------------------------------------------------------------- loading

  progress(pct, text) {
    const bar = document.getElementById('load-bar');
    if (bar) bar.style.width = `${pct}%`;
    if (text != null) { const s = document.getElementById('load-status'); if (s) s.textContent = text; }
  }

  hideLoading() {
    const l = document.getElementById('loading');
    if (!l) return;
    l.classList.add('fade');
    l.setAttribute('aria-busy', 'false');
    setTimeout(() => l.remove(), 600);
  }

  fatal(html) {
    const box = document.querySelector('#loading .load-box');
    if (box) box.innerHTML = `<div class="fail">${html}</div>`;
  }

  /** The offline file opened from disk can't download itself: say so */
  downloadClick(e) {
    if (location.protocol === 'file:') { e.preventDefault(); this.toast('This is the offline copy already: keep this file to play without a network.'); }
  }

  // ---------------------------------------------------------------- overlays

  get top() { return this.stack.length ? this.stack[this.stack.length - 1].name : null; }

  open(name, el, { modal = true, cls = '' } = {}) {
    this.close(name);
    const wrap = h('div', { class: `overlay ${modal ? 'modal' : ''} ${cls}`, dataset: { name }, role: modal ? 'dialog' : null, 'aria-modal': modal ? 'true' : null }, el);
    this.overlayRoot.append(wrap);
    this.stack.push({ name, el: wrap });
    return wrap;
  }

  close(name) {
    const i = this.stack.findIndex((o) => o.name === name);
    if (i < 0) return;
    this.stack[i].el.remove();
    this.stack.splice(i, 1);
  }

  closeAll() { for (const o of this.stack) o.el.remove(); this.stack = []; }

  isOpen(name) { return this.stack.some((o) => o.name === name); }

  toast(text, ms = 2600) {
    const t = h('div', { class: 'toast' }, text);
    this.toasts.append(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  confirm(text, ok = 'OK', cancel = 'Cancel') {
    return new Promise((resolve) => {
      const done = (v) => { this.close('confirm'); resolve(v); };
      this.open('confirm', h('div', { class: 'panel small' },
        h('p', { class: 'lead' }, text),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => done(false) }, cancel), h('button', { class: 'btn primary', onclick: () => done(true) }, ok))));
    });
  }

  links() {
    return h('nav', { class: 'links' },
      h('a', { href: this.game.repo, target: '_blank', rel: 'noopener' }, 'Fork me on GitHub'),
      h('a', { href: 'https://maize.live', target: '_blank', rel: 'noopener' }, 'More games on Maize.Live'),
      h('a', { href: `./${this.game.singleName}`, download: true, onclick: (e) => this.downloadClick(e) }, 'Download to play offline'));
  }

  corner() {
    return h('a', { class: 'github-corner', href: this.game.repo, target: '_blank', rel: 'noopener', 'aria-label': 'Fork me on GitHub', title: 'Fork me on GitHub', html: GITHUB_CORNER });
  }

  closeBtn(name, after) {
    return h('button', { class: 'x', 'aria-label': 'Close', onclick: () => { this.close(name); after?.(); } }, '✕');
  }

  // ---------------------------------------------------------------- the home page

  showHome(s) {
    this.closeAll();
    this.open('home', this.homeEl(s), { modal: false, cls: 'home-wrap' });
  }

  /** Redraws the home menu under whatever is open over it (coins, hero) */
  refreshHome(s) {
    const home = this.stack.find((o) => o.name === 'home');
    if (home) home.el.replaceChildren(this.homeEl(s));
  }

  homeEl(s) {
    const p = s.profile;
    const stars = starsOf(p);
    const next = nextUnlock(p);
    const hero = HEROES[p.hero];
    const el = h('div', { class: 'home' },
      h('header', { class: 'home-top' },
        h('div', { class: 'brand' }, h('h1', { class: 'logo' }, this.game.title), h('p', { class: 'tag' }, this.game.tagline)),
        h('div', { class: 'wallet' },
          h('span', { class: 'pill', title: 'Coins: win battles to earn them, spend them on heroes' }, h('i', { html: coinIcon() }), h('b', { id: 'coins' }, p.coins)),
          h('span', { class: 'pill', title: 'Stars: one for your first win at each map and difficulty; they unlock towers' }, h('i', { html: starIcon() }), h('b', {}, `${stars}/15`)))),
      h('div', { class: 'home-menu' },
        s.resume ? h('button', { class: 'btn big primary', onclick: () => this.emit('continue') }, `Continue battle`, h('small', {}, `${s.resume.mapName} · ${s.resume.diffName} · round ${s.resume.round + 1}`)) : null,
        h('button', { class: `btn big ${s.resume ? '' : 'primary'}`, onclick: () => this.emit('play') }, 'Play'),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => this.emit('heroes') }, h('i', { html: heroIcon(p.hero) }), 'Heroes'),
          h('button', { class: 'btn', onclick: () => this.emit('towers') }, h('i', { html: towerIcon('quill') }), 'Towers')),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => this.emit('guide') }, 'Field Guide'),
          h('button', { class: 'btn', onclick: () => this.emit('settings') }, 'Settings')),
        h('p', { class: 'hint' }, `Hero: ${hero.name}. `, next ? `${next.need} more ★ unlocks the ${TOWERS[next.kind].name}.` : 'Every tower is unlocked.'),
        this.links()));
    return el;
  }

  showMaps(s) {
    const p = s.profile;
    const el = h('div', { class: 'panel wide' }, this.closeBtn('maps'),
      h('h2', {}, 'Choose an island'),
      h('div', { class: 'maps' }, MAPS.map((m, i) => {
        const open = mapOpen(p, i);
        const n = mapStars(p, m.id);
        return h('button', { class: `map-card ${open ? '' : 'locked'}`, disabled: !open, style: { '--sky': m.palette.skyTop, '--ground': m.palette.grass }, onclick: () => this.showDifficulty(m, s), dataset: { map: m.id } },
          h('span', { class: 'map-art' }, h('i', { html: bossIcon(m.boss) })),
          h('b', {}, `${i + 1}. ${m.name}`),
          h('small', {}, open ? m.blurb : `Win ${MAPS[i - 1].name} to open it.`),
          h('span', { class: 'stars' }, DIFFICULTY_ORDER.map((d) => h('i', { title: DIFFICULTIES[d].name, html: starIcon(!!p.stars?.[m.id]?.[d]) }))),
          open ? null : h('i', { class: 'lock', html: lockIcon() }));
      })));
    this.open('maps', el);
  }

  showDifficulty(m, s) {
    const p = s.profile;
    const unlocked = unlockedTowers(p);
    const el = h('div', { class: 'panel' }, this.closeBtn('difficulty'),
      h('h2', {}, m.name),
      h('p', { class: 'lead' }, m.blurb),
      h('div', { class: 'boss-line' }, h('i', { html: bossIcon(m.boss) }), h('span', {}, h('b', {}, BOSSES[m.boss].name), ' waits at the end.')),
      h('div', { class: 'diffs' }, DIFFICULTY_ORDER.map((d) => {
        const D = DIFFICULTIES[d];
        const done = !!p.stars?.[m.id]?.[d];
        return h('button', { class: 'diff btn', dataset: { diff: d }, onclick: () => { this.closeAll(); this.emit('start', m.id, d); } },
          h('b', {}, D.name, done ? h('i', { html: starIcon(true) }) : null),
          h('small', {}, `${D.rounds} rounds · ${D.lives} lives`),
          h('small', { class: 'reward' }, h('i', { html: coinIcon() }), coinsFor(m.index, d, !done), done ? '' : ' (first win)'));
      })),
      h('p', { class: 'hint' }, `Bringing ${HEROES[p.hero].name}. ${unlocked.length} of 10 towers unlocked.`));
    this.open('difficulty', el);
  }

  // ---------------------------------------------------------------- the Hero Hall

  showHeroes(s, selected = s.profile.hero) {
    const p = s.profile;
    const hero = HEROES[selected];
    const owned = p.heroes.includes(selected);
    const chosen = p.hero === selected;
    this.emit('heroPreview', selected);
    const el = h('div', { class: 'panel hall' }, this.closeBtn('heroes', () => this.emit('heroesClosed')),
      h('div', { class: 'hall-top' }, h('h2', {}, 'Hero Hall'), h('span', { class: 'pill' }, h('i', { html: coinIcon() }), h('b', {}, p.coins))),
      h('div', { class: 'hero-tabs' }, HERO_ORDER.map((id) => h('button', {
        class: `hero-tab ${id === selected ? 'on' : ''} ${p.heroes.includes(id) ? '' : 'unowned'}`, 'aria-label': HEROES[id].name, dataset: { hero: id },
        onclick: () => this.showHeroes(s, id)
      }, h('i', { html: heroIcon(id) }), h('small', {}, HEROES[id].name)))),
      h('h3', {}, hero.name, h('small', {}, ` · ${hero.title}`)),
      h('p', {}, hero.blurb),
      h('ul', { class: 'abilities' }, hero.abilities.map((a) => h('li', {}, h('b', {}, `Level ${a.level}: ${a.name}`), ` ${a.desc}`))),
      h('div', { class: 'row' },
        owned
          ? h('button', { class: `btn ${chosen ? '' : 'primary'}`, disabled: chosen, onclick: () => { this.emit('bring', selected); this.showHeroes(s, selected); } }, chosen ? 'Coming with you' : 'Bring this hero')
          : h('button', { class: 'btn primary', disabled: p.coins < hero.price, dataset: { buy: selected }, onclick: () => { this.emit('buy', selected); this.showHeroes(s, selected); } },
            'Buy for ', h('i', { html: coinIcon() }), hero.price)),
      owned ? null : h('p', { class: 'hint' }, p.coins < hero.price ? `You need ${hero.price - p.coins} more coins. Win battles to earn them.` : 'You can afford this hero.'));
    this.open('heroes', el, { cls: 'side' });
  }

  // ---------------------------------------------------------------- the Workshop

  showWorkshop(s, selected = 'quill') {
    const p = s.profile;
    const stars = starsOf(p);
    const def = TOWERS[selected];
    const open = def.unlock <= stars;
    const st = statsOf(selected, 1);
    const el = h('div', { class: 'panel wide' }, this.closeBtn('towers'),
      h('h2', {}, 'Workshop'),
      h('p', { class: 'lead' }, `You have ${stars} ★. Towers unlock as you earn stars: one for your first win at each map and difficulty.`),
      h('div', { class: 'tower-grid' }, TOWER_ORDER.map((k) => {
        const t = TOWERS[k], ok = t.unlock <= stars;
        return h('button', { class: `tower-card ${ok ? '' : 'locked'} ${k === selected ? 'on' : ''}`, dataset: { tower: k }, onclick: () => this.showWorkshop(s, k) },
          h('i', { html: towerIcon(k) }), h('b', {}, t.name), h('small', {}, ok ? 'Unlocked' : `${t.unlock} ★`));
      })),
      h('div', { class: 'tower-detail' },
        h('h3', {}, def.name, open ? null : h('small', {}, ` · unlocks at ${def.unlock} ★`)),
        h('p', {}, def.blurb),
        h('p', { class: 'small' }, h('b', {}, 'Good against: '), def.good, '. ', h('b', {}, 'Weak against: '), def.weak, '.'),
        st.range ? h('p', { class: 'small' }, `Costs $${def.cost} on Normal. Range ${st.range}. ${st.dtype ? `Damage: ${st.dtype}.` : ''}`) : h('p', { class: 'small' }, `Costs $${def.cost} on Normal.`),
        h('div', { class: 'branches' }, ['a', 'b'].map((b) => h('div', { class: 'branch' },
          h('b', {}, def.branches[b].name), h('small', {}, def.branches[b].desc),
          h('ol', { start: 4 }, def.branches[b].levels.map((l) => h('li', {}, `${l.name}: ${l.desc}`))))))));
    this.open('towers', el);
  }

  // ---------------------------------------------------------------- the Field Guide

  showGuide(s, tab = 'balloons') {
    const p = s.profile;
    const seen = new Set(p.seen.balloons);
    const seenBoss = new Set(p.seen.bosses);
    const tabs = { balloons: 'Balloons', towers: 'Towers', heroes: 'Heroes', bosses: 'Bosses' };
    let body;
    if (tab === 'balloons') {
      body = h('div', { class: 'guide-list' }, BALLOON_ORDER.map((t) => {
        const b = BALLOONS[t], known = seen.has(t);
        return h('div', { class: `guide-item ${known ? '' : 'unknown'}` }, h('i', { html: known ? balloonIcon(t) : lockIcon() }),
          h('div', {}, h('b', {}, known ? b.name : '???'), h('small', {}, known ? `${b.hp} HP · ${b.blurb}` : 'Not seen yet.')));
      }));
    } else if (tab === 'towers') {
      body = h('div', { class: 'guide-list' }, TOWER_ORDER.map((k) => h('div', { class: 'guide-item' }, h('i', { html: towerIcon(k) }), h('div', {}, h('b', {}, TOWERS[k].name), h('small', {}, TOWERS[k].blurb)))));
    } else if (tab === 'heroes') {
      body = h('div', { class: 'guide-list' }, HERO_ORDER.map((id) => h('div', { class: 'guide-item' }, h('i', { html: heroIcon(id) }), h('div', {}, h('b', {}, `${HEROES[id].name}, ${HEROES[id].title.toLowerCase()}`), h('small', {}, HEROES[id].blurb)))));
    } else {
      body = h('div', { class: 'guide-list' }, MAPS.map((m) => {
        const b = BOSSES[m.boss], known = seenBoss.has(m.boss);
        return h('div', { class: `guide-item ${known ? '' : 'unknown'}` }, h('i', { html: known ? bossIcon(m.boss) : lockIcon() }),
          h('div', {}, h('b', {}, known ? b.name : '???'), h('small', {}, known ? b.blurb : `Waits at the end of ${m.name}.`)));
      }));
    }
    const el = h('div', { class: 'panel wide' }, this.closeBtn('guide'),
      h('h2', {}, 'Field Guide'),
      h('div', { class: 'tabs' }, Object.entries(tabs).map(([k, label]) => h('button', { class: `tab ${k === tab ? 'on' : ''}`, onclick: () => this.showGuide(s, k) }, label))),
      body,
      h('p', { class: 'hint' }, `Battles played: ${p.stats.played}, won: ${p.stats.wins}. Balloons popped: ${p.stats.pops.toLocaleString()}.`));
    this.open('guide', el);
  }

  // ---------------------------------------------------------------- settings

  showSettings(settings, info, onChange) {
    const row = (label, control, hint) => h('label', { class: 'set-row' }, h('span', {}, label, hint ? h('small', {}, hint) : null), control);
    const select = (key, options) => h('select', { onchange: (e) => onChange(key, e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: String(settings[key]) === String(v) }, l)));
    const toggle = (key) => h('input', { type: 'checkbox', checked: !!settings[key], onchange: (e) => onChange(key, e.target.checked) });
    const slider = (key) => h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: settings[key], oninput: (e) => onChange(key, Number(e.target.value)) });
    const el = h('div', { class: 'panel' }, this.closeBtn('settings'),
      h('h2', {}, 'Settings'),
      row('Graphics', select('graphics', [['auto', `Auto (${info.autoTier})`], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]), `Now: ${info.tier}. ${info.gpu}`),
      row('Sound', toggle('sound')),
      row('Volume', slider('volume')),
      row('Music', slider('music')),
      row('Effects', select('effects', [['full', 'Full'], ['reduced', 'Reduced']]), 'Fewer pops and sparks'),
      row('Auto-start rounds', toggle('autoStart'), 'The next round starts by itself'),
      row('Range rings', select('rings', [['selected', 'When selected'], ['always', 'Always']])),
      row('Place on release', toggle('placeOnRelease'), 'On a touch screen, skip the ✓'),
      row('Tray on the left', toggle('leftTray'), 'For left-handed players, in landscape'),
      row('Reduced motion', toggle('reducedMotion')),
      h('div', { class: 'row' }, h('button', { class: 'btn danger', onclick: () => onChange('reset', true) }, 'Reset progress')),
      h('p', { class: 'hint' }, `${this.game.title} ${this.game.version}`));
    this.open('settings', el);
  }

  // ---------------------------------------------------------------- pause

  showPause({ canRetry, round }) {
    const el = h('div', { class: 'panel pause' },
      this.corner(),
      h('h2', {}, 'Paused'),
      h('div', { class: 'menu' },
        h('button', { class: 'btn big primary', onclick: () => this.emit('resume') }, 'Resume'),
        h('button', { class: 'btn', disabled: !canRetry, onclick: () => this.emit('retry') }, `Retry round ${round}`),
        h('button', { class: 'btn', onclick: () => this.emit('restart') }, 'Restart'),
        h('button', { class: 'btn', onclick: () => this.emit('settings') }, 'Settings'),
        h('button', { class: 'btn', onclick: () => this.emit('quit') }, 'Quit to home')),
      this.links());
    this.open('pause', el, { cls: 'pause-wrap' });
  }

  // ---------------------------------------------------------------- results

  showWin({ reward, map, difficulty, lives, maxLives, round, pops }) {
    const el = h('div', { class: 'panel result win' },
      h('h2', {}, 'Victory!'),
      h('p', { class: 'lead' }, `${map.name} · ${DIFFICULTIES[difficulty].name} · ${lives}/${maxLives} lives left`),
      h('div', { class: 'reward-row' },
        h('span', { class: 'pill big' }, h('i', { html: coinIcon() }), h('b', { class: 'count', dataset: { to: reward.coins } }, '0')),
        reward.star ? h('span', { class: 'pill big' }, h('i', { html: starIcon() }), 'New star!') : null),
      reward.unlocked.length ? h('div', { class: 'unlocked' }, reward.unlocked.map((k) => h('div', { class: 'unlock' }, h('i', { html: towerIcon(k) }), h('b', {}, `New tower: ${TOWERS[k].name}!`)))) : null,
      reward.mapOpened ? h('p', {}, `A new island is open: ${MAPS.find((m) => m.id === reward.mapOpened).name}.`) : null,
      h('p', { class: 'small' }, `${pops.toLocaleString()} balloons popped in ${round} rounds.`),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => this.emit('freeplay') }, 'Keep going (Freeplay)'),
        h('button', { class: 'btn primary', onclick: () => this.emit('quit') }, 'Home')));
    this.open('result', el);
    const c = el.querySelector('.count');
    if (c) {
      const to = Number(c.dataset.to), t0 = performance.now();
      const tick = () => { const u = Math.min(1, (performance.now() - t0) / 900); c.textContent = Math.round(to * u); if (u < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
  }

  showLose({ map, difficulty, round, boss }) {
    const el = h('div', { class: 'panel result lose' },
      h('h2', {}, boss ? 'The boss got through' : 'The Drift got through'),
      h('p', { class: 'lead' }, `${map.name} · ${DIFFICULTIES[difficulty].name} · round ${round}`),
      h('p', {}, 'Retry the round: your towers and cash go back to how they were when it started.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => this.emit('retry') }, `Retry round ${round}`),
        h('button', { class: 'btn', onclick: () => this.emit('restart') }, 'Restart'),
        h('button', { class: 'btn', onclick: () => this.emit('quit') }, 'Home')));
    this.open('result', el);
  }

  /** The card for a balloon type the first time it appears */
  showCard(type, onClose) {
    const b = type.startsWith('boss:') ? null : BALLOONS[type];
    const boss = type.startsWith('boss:') ? BOSSES[type.slice(5)] : null;
    const el = h('div', { class: 'panel card' },
      h('i', { class: 'card-icon', html: boss ? bossIcon(type.slice(5)) : balloonIcon(type) }),
      h('h3', {}, boss ? boss.name : `New balloon: ${b.name}`),
      h('p', {}, boss ? boss.blurb : `${b.hp} HP. ${b.blurb}`),
      h('button', { class: 'btn primary', onclick: () => { this.close('card'); onClose?.(); } }, 'Got it'));
    this.open('card', el);
  }
}
