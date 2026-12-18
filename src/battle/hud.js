// The battle's HUD (ai/plan_0.md, "The battle screen"): lives, cash and the round across the top with pause and speed; the tower tray
// (along the bottom in portrait, down the right in landscape); Start with the next round's preview; the selected tower's panel with
// its upgrades, targeting and Sell; the hero's abilities; the boss's bar; tips; numbers that float up. DOM only; it reads the sim and
// sends what the player taps to the controller.
import './hud.css';
import { h } from '../shell/ui.js';
import { towerIcon, balloonIcon, heroIcon, bossIcon, heartIcon, cashIcon } from '../shell/icons.js';
import { TOWERS, TOWER_ORDER, nextUpgrades, levelName } from '../content/towers.js';
import { HEROES } from '../content/heroes.js';
import { BOSSES } from '../content/bosses.js';
import { BALLOONS } from '../content/balloons.js';
import { HERO_XP } from '../content/heroes.js';
import { SELL_RATE } from '../content/economy.js';

const MODES = ['first', 'last', 'strong', 'close'];
const MODE_NAMES = { first: 'First', last: 'Last', strong: 'Strong', close: 'Close' };

export class Hud {
  constructor(root, { battle, settings, actions }) {
    this.battle = battle;
    this.settings = settings;
    this.act = actions;
    this.el = h('div', { id: 'hud', class: settings.leftTray ? 'left-tray' : '' });
    root.prepend(this.el); // under the pause screen and the cards
    this.last = {};
    this.build();
  }

  build() {
    const b = this.battle;
    const a = this.act;
    this.lives = h('b', {}, '0');
    this.cash = h('b', {}, '0');
    this.roundEl = h('b', {}, '');
    this.speedBtn = h('button', { class: 'hbtn', 'aria-label': 'Speed', title: 'Speed (F)', onclick: () => a.speed() }, '1×');
    this.top = h('div', { class: 'hud-top' },
      h('div', { class: 'stats' },
        h('span', { class: 'stat', title: 'Lives' }, h('i', { html: heartIcon() }), this.lives),
        h('span', { class: 'stat', title: 'Cash' }, h('i', { html: cashIcon() }), this.cash),
        h('span', { class: 'stat round', title: 'Round' }, this.roundEl)),
      h('div', { class: 'buttons' },
        this.speedBtn,
        h('button', { class: 'hbtn', 'aria-label': 'Pause', title: 'Pause (Esc)', onclick: () => a.pause() }, '❚❚')));
    this.bossBar = h('div', { class: 'boss-bar', hidden: true });
    this.tray = h('div', { class: 'tray', role: 'toolbar', 'aria-label': 'Towers' });
    this.trayButtons = new Map();
    const kinds = TOWER_ORDER.filter((k) => b.unlocked.includes(k));
    kinds.forEach((k, i) => {
      const btn = h('button', { class: 'tbtn', dataset: { kind: k }, title: `${TOWERS[k].name} (${(i + 1) % 10})`, 'aria-label': TOWERS[k].name },
        h('i', { html: towerIcon(k) }), h('small', {}, `$${b.price(TOWERS[k].cost)}`));
      btn.addEventListener('pointerdown', (e) => a.trayDown(k, e));
      this.trayButtons.set(k, btn);
      this.tray.append(btn);
    });
    if (b.heroId) {
      this.heroBtn = h('button', { class: 'tbtn hero', title: `Place ${HEROES[b.heroId].name} (free)`, 'aria-label': `Place ${HEROES[b.heroId].name}` },
        h('i', { html: heroIcon(b.heroId) }), h('small', {}, 'Hero'));
      this.heroBtn.addEventListener('pointerdown', (e) => a.trayDown('hero', e));
      this.tray.prepend(this.heroBtn);
    }
    this.startBtn = h('button', { class: 'start', onclick: () => a.start(), title: 'Start the round (Space)' }, h('span', { class: 'go' }, '▶'), h('span', { class: 'label' }, 'Start'));
    this.preview = h('div', { class: 'preview' });
    this.dock = h('div', { class: 'dock' }, this.preview, this.startBtn);
    this.abilities = h('div', { class: 'abilities', hidden: true });
    this.panel = h('div', { class: 'sel', hidden: true });
    this.confirmBox = h('div', { class: 'confirm', hidden: true },
      h('button', { class: 'no', 'aria-label': 'Cancel', onclick: () => a.cancelPlace() }, '✕'),
      h('button', { class: 'yes', 'aria-label': 'Place', onclick: () => a.confirmPlace() }, '✓'));
    this.tip = h('div', { class: 'tip', hidden: true });
    this.floaters = h('div', { class: 'floaters' });
    this.bars = h('div', { class: 'bars' });
    this.el.append(this.top, this.bossBar, this.bars, this.floaters, this.tray, this.dock, this.abilities, this.panel, this.confirmBox, this.tip);
  }

  /** The screen space the HUD covers, for the camera to keep the map clear of it */
  insets() {
    const r = (el) => el.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    const top = r(this.top).bottom + 6;
    const tr = r(this.tray);
    const portrait = H > W * 1.05;
    const ins = { top, right: 8, bottom: 8, left: 8 };
    if (portrait) ins.bottom = H - Math.min(tr.top, r(this.dock).top) + 6;
    else if (this.settings.leftTray) { ins.left = tr.right + 6; ins.right = W - r(this.dock).left + 6 > W * 0.3 ? 8 : 8; }
    else ins.right = W - tr.left + 6;
    return ins;
  }

  setLeftTray(on) { this.el.classList.toggle('left-tray', on); }

  // ---------------------------------------------------------------- each frame

  update({ speed, selected, placing }) {
    const b = this.battle;
    const L = this.last;
    if (L.lives !== b.lives) { this.lives.textContent = b.lives; L.lives = b.lives; this.lives.parentElement.classList.toggle('low', b.lives <= b.diff.lives * 0.25); }
    const cash = Math.floor(b.cash);
    if (L.cash !== cash) {
      this.cash.textContent = cash.toLocaleString();
      L.cash = cash;
      for (const [k, btn] of this.trayButtons) btn.classList.toggle('poor', b.cash < b.price(TOWERS[k].cost));
    }
    const rk = `${b.round}/${b.rounds}/${b.freeplay}`;
    if (L.round !== rk) {
      this.roundEl.textContent = b.freeplay ? `Round ${b.round} · Freeplay` : `Round ${Math.max(b.round, 0)}/${b.rounds}`;
      L.round = rk;
    }
    if (L.speed !== speed) { this.speedBtn.textContent = `${speed}×`; this.speedBtn.classList.toggle('fast', speed > 1); L.speed = speed; }
    // Start in the build phase; the speed toggle while a round runs
    const phase = b.phase;
    if (L.phase !== phase || L.nextRound !== b.round) {
      L.phase = phase; L.nextRound = b.round;
      const building = phase === 'build';
      this.startBtn.classList.toggle('running', !building);
      this.startBtn.querySelector('.label').textContent = building ? (b.round === 0 ? 'Start' : `Round ${b.round + 1}`) : `${speed}×`;
      this.startBtn.querySelector('.go').textContent = building ? '▶' : '⏩';
      this.startBtn.title = building ? 'Start the round (Space)' : 'Speed (Space)';
      this.renderPreview(building ? b.preview() : null);
    }
    if (phase !== 'build' && L.startSpeed !== speed) { this.startBtn.querySelector('.label').textContent = `${speed}×`; L.startSpeed = speed; }
    if (phase === 'build') L.startSpeed = null;
    if (this.heroBtn) this.heroBtn.hidden = !!b.hero;
    this.renderBoss();
    this.renderAbilities();
    this.renderPanel(selected);
    for (const [k, btn] of this.trayButtons) btn.classList.toggle('on', placing === k);
    this.heroBtn?.classList.toggle('on', placing === 'hero');
  }

  renderPreview(p) {
    this.preview.replaceChildren();
    if (!p) { this.preview.hidden = true; return; }
    this.preview.hidden = false;
    if (p.boss) this.preview.append(h('span', { class: 'chip boss', title: BOSSES[p.boss].name }, h('i', { html: bossIcon(p.boss) }), 'Boss!'));
    for (const g of p.types.slice(0, 5)) {
      this.preview.append(h('span', { class: 'chip', title: `${g.count} × ${BALLOONS[g.type].name}` }, h('i', { html: balloonIcon(g.type) }), `${g.count}`));
    }
  }

  renderBoss() {
    const b = this.battle;
    const boss = b.boss?.alive ? b.boss : null;
    this.bossBar.hidden = !boss;
    if (!boss) { this.last.bossKind = null; return; }
    const B = boss.boss;
    if (this.last.bossKind !== B.kind) {
      this.last.bossKind = B.kind;
      this.bossFill = h('i', { class: 'fill' });
      this.shellFill = h('i', { class: 'shell' });
      const pips = h('span', { class: 'pips' });
      for (let k = 1; k <= B.phases; k++) {
        const pip = h('i', { class: 'pip' });
        pip.style.left = `${(1 - k / (B.phases + 1)) * 100}%`;
        pips.append(pip);
      }
      this.bossBar.replaceChildren(h('i', { class: 'ico', html: bossIcon(B.kind) }), h('div', { class: 'bar-wrap' }, h('b', {}, BOSSES[B.kind].name), h('div', { class: 'bar' }, this.bossFill, this.shellFill, pips)));
    }
    this.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    this.shellFill.style.width = B.shellMax ? `${(B.shell / B.shellMax) * 100}%` : '0%';
  }

  renderAbilities() {
    const b = this.battle;
    const hero = b.hero;
    this.abilities.hidden = !hero;
    if (!hero) return;
    const def = HEROES[b.heroId];
    if (!this.abilityBtns) {
      this.abilityBtns = def.abilities.map((ab, i) => {
        const cd = h('i', { class: 'cd' });
        const btn = h('button', { class: 'abtn', title: `${ab.name}: ${ab.desc}`, 'aria-label': ab.name, onclick: () => this.act.ability(i) }, h('b', {}, ab.name.split(' ').map((w) => w[0]).join('')), cd, h('small', {}, `L${ab.level}`));
        this.abilities.append(btn);
        return { btn, cd, ab };
      });
    }
    this.abilityBtns.forEach(({ btn, cd, ab }, i) => {
      const locked = hero.level < ab.level;
      const left = Math.max(0, hero.abilityReady[i] - b.time);
      const ready = !locked && left <= 0 && b.phase === 'wave';
      btn.classList.toggle('locked', locked);
      btn.classList.toggle('ready', ready);
      cd.style.height = locked ? '100%' : `${Math.min(1, left / ab.cd) * 100}%`;
    });
  }

  renderPanel(sel) {
    const b = this.battle;
    if (sel == null) { if (!this.panel.hidden) { this.panel.hidden = true; this.last.panel = null; } return; }
    const t = sel === 'hero' ? b.hero : b.towers.find((x) => x.id === sel);
    if (!t) { this.panel.hidden = true; this.last.panel = null; return; }
    const ups = sel === 'hero' ? [] : nextUpgrades(t.kind, t.level, t.branch);
    const afford = ups.map((u) => b.cash >= b.price(u.cost) ? 1 : 0).join('');
    const moveLeft = sel === 'hero' ? Math.max(0, Math.ceil(t.moveReady - b.time)) : 0;
    const key = `${sel}:${t.level}:${t.branch}:${t.mode}:${afford}:${moveLeft}:${sel === 'hero' ? Math.floor(t.xp) : t.pops}`;
    if (key === this.last.panel) return;
    this.last.panel = key;
    this.panel.hidden = false;
    const a = this.act;
    const modeBtn = t.s.attack !== 'none' && t.s.attack !== 'blades' && t.s.range ? h('button', { class: 'mode', title: 'Targeting (T)', onclick: () => a.target(sel, MODES[(MODES.indexOf(t.mode) + 1) % MODES.length]) }, 'Target: ', h('b', {}, MODE_NAMES[t.mode])) : null;
    if (sel === 'hero') {
      const def = HEROES[b.heroId];
      const next = HERO_XP[t.level + 1];
      const xpPct = next ? ((t.xp - HERO_XP[t.level]) / (next - HERO_XP[t.level])) * 100 : 100;
      this.panel.replaceChildren(
        h('button', { class: 'x', 'aria-label': 'Close', onclick: () => a.select(null) }, '✕'),
        h('div', { class: 'sel-head' }, h('i', { html: heroIcon(b.heroId) }), h('div', {}, h('b', {}, def.name), h('small', {}, `Level ${t.level} · ${t.pops} pops`))),
        h('div', { class: 'xp' }, h('i', { style: { width: `${xpPct}%` } })),
        modeBtn,
        h('button', { class: 'up', disabled: moveLeft > 0 || !!t.moving, onclick: () => a.moveHero() }, moveLeft > 0 ? `Move (in ${moveLeft}s)` : 'Move hero'),
        h('ul', { class: 'ab-list' }, def.abilities.map((ab) => h('li', { class: t.level >= ab.level ? '' : 'dim' }, h('b', {}, `L${ab.level} ${ab.name}:`), ` ${ab.desc}`))));
      return;
    }
    const def = TOWERS[t.kind];
    const refund = Math.floor(t.spent * SELL_RATE);
    const upBtns = ups.map((u) => {
      const cost = b.price(u.cost);
      return h('button', { class: `up ${u.branch ? `br-${u.branch}` : ''}`, disabled: b.cash < cost, title: u.desc, onclick: () => a.upgrade(sel, u.branch) },
        h('b', {}, u.path && u.level === 4 ? u.path : u.name), h('small', {}, u.desc), h('span', { class: 'cost' }, `$${cost}`));
    });
    this.panel.replaceChildren(
      h('button', { class: 'x', 'aria-label': 'Close', onclick: () => a.select(null) }, '✕'),
      h('div', { class: 'sel-head' }, h('i', { html: towerIcon(t.kind) }), h('div', {}, h('b', {}, levelName(t.kind, t.level, t.branch)), h('small', {}, `${def.name} · level ${t.level} · ${t.pops} pops${t.s.income ? ` · $${t.s.income} a round` : ''}`))),
      h('div', { class: 'levels' }, [1, 2, 3, 4, 5].map((l) => h('i', { class: l <= t.level ? (l >= 4 ? `on br-${t.branch}` : 'on') : '' }))),
      upBtns.length ? h('div', { class: `ups ${upBtns.length > 1 ? 'two' : ''}` }, upBtns) : h('p', { class: 'top-level' }, 'Fully upgraded'),
      h('div', { class: 'row2' }, modeBtn, h('button', { class: 'sell', title: 'Sell (S)', onclick: () => a.sell(sel) }, `Sell $${refund}`)));
  }

  // ---------------------------------------------------------------- bits

  showConfirm(x, y, ok) {
    this.confirmBox.hidden = false;
    const W = window.innerWidth, H = window.innerHeight;
    this.confirmBox.style.left = `${Math.max(60, Math.min(W - 60, x))}px`;
    this.confirmBox.style.top = `${Math.max(90, Math.min(H - 60, y + 46))}px`;
    this.confirmBox.querySelector('.yes').disabled = !ok;
  }

  hideConfirm() { this.confirmBox.hidden = true; }

  showTip(text, { ms = 0, anchor = null } = {}) {
    this.tip.hidden = false;
    this.tip.replaceChildren(h('i', { html: heroIcon('nettle') }), h('span', {}, text));
    this.tip.className = `tip ${anchor ?? ''}`;
    clearTimeout(this.tipTimer);
    if (ms) this.tipTimer = setTimeout(() => this.hideTip(), ms);
  }

  hideTip() { this.tip.hidden = true; }

  float(x, y, text, cls = '') {
    if (this.floaters.childElementCount > 24) this.floaters.firstChild.remove();
    const f = h('span', { class: `float ${cls}` }, text);
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;
    this.floaters.append(f);
    setTimeout(() => f.remove(), 1100);
  }

  /** Small health bars over giants, placed by screen position */
  giantBars(list) {
    while (this.bars.childElementCount < list.length) this.bars.append(h('i', { class: 'gbar' }, h('i', {})));
    [...this.bars.children].forEach((el, i) => {
      const g = list[i];
      if (!g) { el.style.display = 'none'; return; }
      el.style.display = '';
      el.style.transform = `translate(${g.x - 22}px, ${g.y - 30}px)`;
      el.firstChild.style.width = `${g.f * 100}%`;
    });
  }

  remove() { this.el.remove(); clearTimeout(this.tipTimer); }
}
