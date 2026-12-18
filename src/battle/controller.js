// A battle from start to end (ai/plan_0.md, Part 3): the sim stepped at a fixed rate (×1, ×2 or ×3), the view and HUD drawn from it,
// taps turned into commands, the sim's events into effects, sounds, tips and cards. It saves a snapshot when each round starts and
// ends (Continue on the home page), keeps the one from the round's start for Retry, and pays the rewards for a win.
import { Battle, DT } from '../sim/battle.js';
import { worldOf } from '../sim/world.js';
import { randomSeed } from '../sim/rng.js';
import { BattleView } from './view.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { unlockedTowers, rewardWin, recordLoss } from '../meta/progress.js';
import { TOWERS } from '../content/towers.js';
import { HEROES } from '../content/heroes.js';
import { BOSSES } from '../content/bosses.js';
import { BALLOONS } from '../content/balloons.js';

const SPEEDS = [1, 2, 3];
const MODES = ['first', 'last', 'strong', 'close'];

export class BattleController {
  constructor(app, { map, difficulty, hero, resume = null }) {
    this.app = app;
    this.map = map;
    this.difficulty = difficulty;
    this.ui = app.ui;
    this.audio = app.audio;
    this.settings = app.settings;
    const profile = app.profile;
    let battle = null;
    if (resume?.snap) {
      battle = Battle.restore(resume.snap, map);
      if (!battle) this.ui.toast("The saved battle couldn't be read, so this is a new one.");
    }
    if (!battle) {
      battle = new Battle({ map, difficulty, hero, seed: randomSeed(), unlocked: unlockedTowers(profile) });
      profile.stats.played++;
      app.saveProfile();
    }
    this.battle = battle;
    this.difficulty = battle.difficulty;
    this.roundSnap = battle.snapshot();
    this.speedIdx = 0;
    this.acc = 0;
    this.paused = false;
    this.over = false;
    this.selected = null;
    this.popsCounted = 0;
    this.tips = !profile.tipsDone && !resume ? { step: 0 } : null;
    // the 3D, the HUD, the input
    this.view = new BattleView(app.stage, worldOf(map), battle);
    Object.defineProperty(this.view, 'paused', { get: () => this.paused }); // the view rests while the battle is paused
    this.view.fx.setReduced(this.settings.effects === 'reduced' || this.settings.reducedMotion);
    this.view.onFrame = (dt, t) => this.frame(dt, t);
    this.hud = new Hud(this.ui.root, { battle, settings: this.settings, actions: this.actions() });
    this.input = new Input({ stage: app.stage, view: this.view, battle, hud: this.hud, ctl: this, settings: this.settings });
    app.stage.setWorld(this.view);
    this.fit = () => requestAnimationFrame(() => { this.view.setInsets(this.hud.insets()); });
    this.view.onResize = () => this.fit();
    this.view.setInsets(this.hud.insets());
    this.view.rig.snap();
    this.fit();
    this.wireUi();
    this.save();
    this.audio.ensure();
    if (this.settings.music > 0) this.audio.startMusic();
    if (this.tips) this.tip();
    else if (battle.round === 0) this.say(`${map.name}: ${BOSSES[map.boss].name} waits at round ${battle.rounds}.`, 2600);
  }

  actions() {
    return {
      speed: () => this.speed(),
      pause: () => this.pause(),
      start: () => this.startOrSpeed(),
      trayDown: (k, e) => this.input.trayDown(k, e),
      upgrade: (id, br) => this.upgrade(id, br),
      sell: (id) => this.sell(id),
      target: (id, mode) => this.target(id, mode),
      select: (id) => this.select(id),
      ability: (i) => this.ability(i),
      moveHero: () => this.moveHero(),
      confirmPlace: () => this.input.commitPlace(),
      cancelPlace: () => this.input.cancelPlace()
    };
  }

  wireUi() {
    const ui = this.ui;
    ui.on('resume', () => this.resume());
    ui.on('retry', () => this.retry());
    ui.on('restart', () => this.restart());
    ui.on('quit', () => this.quit());
    ui.on('freeplay', () => this.freeplay());
  }

  get speedMul() { return SPEEDS[this.speedIdx]; }

  // ---------------------------------------------------------------- the frame

  frame(dt, t) {
    const b = this.battle;
    if (!this.paused && !this.over) {
      this.acc += dt * this.speedMul;
      let steps = 0;
      while (this.acc >= DT && steps < 10) {
        b.step();
        this.acc -= DT;
        steps++;
        this.events();
        if (this.over || this.paused) break;
      }
      if (steps >= 10) this.acc = 0;
    }
    const alpha = this.paused || this.over ? 1 : Math.min(1, this.acc / DT);
    this.view.draw(dt, t, alpha);
    this.hud.update({ speed: this.speedMul, selected: this.selected, placing: this.input.placing?.kind ?? null });
    // bars over the giants
    const bars = [];
    for (const g of b.balloons) {
      if (!g.giant || g.boss || !g.alive || g.hidden || g.hp >= g.maxHp) continue;
      const s = this.app.stage.screenOf(g.x, g.y + g.r * 1.3, g.z);
      if (s) bars.push({ x: s.x, y: s.y, f: g.hp / g.maxHp });
      if (bars.length >= 14) break;
    }
    this.hud.giantBars(bars);
    if (this.input.placing?.confirm) this.input.showConfirm();
  }

  events() {
    const b = this.battle;
    const profile = this.app.profile;
    for (const ev of b.drain()) {
      this.view.event(ev, this.audio);
      switch (ev.e) {
        case 'leak': {
          const s = this.app.stage.screenOf(ev.x, ev.y, ev.z);
          if (s) this.hud.float(s.x, s.y, `−${ev.lives} ♥`, 'leak');
          if (ev.boss) this.say(`${BOSSES[this.map.boss].name} reached the Lighthouse!`, 2500);
          break;
        }
        case 'roundEnd':
          this.say(`Round ${ev.n} cleared · +$${ev.income}`, 1800);
          this.audio.coin();
          this.roundSnap = b.snapshot();
          this.save();
          if (this.tips) this.tip('roundEnd');
          if (this.settings.autoStart) setTimeout(() => { if (!this.over && !this.paused && b.phase === 'build') this.start(); }, 1200);
          break;
        case 'round':
          if (ev.boss) this.say(`${BOSSES[ev.boss].name} is coming!`, 2600);
          break;
        case 'newType':
          if (!profile.seen.balloons.includes(ev.type) && BALLOONS[ev.type]) {
            profile.seen.balloons.push(ev.type);
            this.app.saveProfile();
            if (profile.seen.balloons.length > 1) this.card(ev.type);
          }
          break;
        case 'boss':
          if (!profile.seen.bosses.includes(ev.kind)) {
            profile.seen.bosses.push(ev.kind);
            this.app.saveProfile();
            this.card(`boss:${ev.kind}`);
          }
          break;
        case 'heroLevel': {
          const s = this.app.stage.screenOf(ev.x, ev.y + 2, ev.z);
          if (s) this.hud.float(s.x, s.y, `Level ${ev.level}!`, 'xp');
          const ab = HEROES[b.heroId].abilities.find((a) => a.level === ev.level);
          if (ab) this.say(`${HEROES[b.heroId].name} learned ${ab.name}!`, 2400);
          break;
        }
        case 'won': setTimeout(() => this.win(), 1400); this.over = true; break;
        case 'lost': setTimeout(() => this.lose(), 900); this.over = true; break;
      }
    }
  }

  // ---------------------------------------------------------------- commands

  say(text, ms = 1600) { this.ui.toast(text, ms); }

  cmd(c) {
    const r = this.battle.cmd(c);
    if (!r.ok && r.reason) this.say(cap(r.reason));
    return r;
  }

  place(kind, x, z) {
    const r = this.cmd({ t: 'place', kind, x, z });
    if (r.ok) { this.select(null); if (this.tips) this.tip('placed'); }
    return r;
  }

  placeHero(x, z) {
    const r = this.cmd({ t: 'hero', x, z });
    if (r.ok && this.tips) this.tip('hero');
    return r;
  }

  upgrade(id, branch) { const r = this.cmd({ t: 'upgrade', id, branch }); if (r.ok && this.tips) this.tip('upgraded'); }
  sell(id) { const r = this.cmd({ t: 'sell', id }); if (r.ok) { this.select(null); this.say(`Sold for $${r.refund}`, 1200); } }
  target(id, mode) { this.cmd({ t: 'target', id, mode }); }
  cycleTarget(id) {
    const t = id === 'hero' ? this.battle.hero : this.battle.towers.find((x) => x.id === id);
    if (t) this.target(id, MODES[(MODES.indexOf(t.mode) + 1) % MODES.length]);
  }
  ability(i) { this.cmd({ t: 'ability', i }); }
  moveHero() { this.select(null); this.input.startPlace('move'); this.say('Choose where your hero goes', 1400); }

  select(id) {
    this.selected = id;
    this.view.selected = id;
    if (id != null) { this.input.placing && this.input.cancelPlace(); if (this.tips) this.tip('selected'); }
  }

  startOrSpeed() { if (this.battle.phase === 'build') this.start(); else this.speed(); }

  start() {
    const b = this.battle;
    if (b.phase !== 'build') return;
    this.roundSnap = b.snapshot();
    this.save();
    const r = this.cmd({ t: 'start' });
    if (r.ok && this.tips) this.tip('started');
  }

  speed() { this.speedIdx = (this.speedIdx + 1) % SPEEDS.length; }

  // ---------------------------------------------------------------- pause, retry, results

  pause() {
    if (this.over || this.paused) return;
    this.paused = true;
    this.input.cancelPlace();
    this.ui.showPause({ canRetry: !!this.roundSnap && this.battle.round > 0, round: Math.max(1, this.battle.phase === 'build' ? this.battle.round + 1 : this.battle.round) });
  }

  autoPause() { if (!this.over && this.battle.phase === 'wave') this.pause(); }

  resume() {
    this.ui.close('pause');
    this.ui.close('settings');
    this.paused = false;
    this.acc = 0;
  }

  card(type) {
    this.paused = true;
    this.ui.showCard(type, () => { this.paused = false; this.acc = 0; });
  }

  /** Back to the start of this round: towers, cash and lives as they were */
  retry() {
    const snap = this.roundSnap;
    this.dispose();
    this.app.battle = new BattleController(this.app, { map: this.map, difficulty: this.difficulty, hero: this.battle.heroId, resume: snap ? { snap } : null });
  }

  restart() {
    this.dispose();
    this.app.saves.clearBattle();
    this.app.battle = new BattleController(this.app, { map: this.map, difficulty: this.difficulty, hero: this.app.profile.hero });
  }

  quit(reset = false) {
    this.countPops();
    if (reset || this.over) this.app.saves.clearBattle();
    this.dispose();
    this.app.battleEnded();
  }

  freeplay() {
    this.ui.close('result');
    const r = this.battle.continueFreeplay();
    if (r.ok) { this.over = false; this.save(); this.say('Freeplay: the rounds keep getting harder. No more rewards, just glory.', 3000); }
  }

  win() {
    const p = this.app.profile;
    this.countPops();
    const reward = rewardWin(p, this.map.id, this.difficulty);
    this.app.saveProfile();
    this.app.saves.clearBattle();
    this.audio.jingle(true);
    this.view.fx.burst(0, 8, 0, ['#ffd166', '#ff6f91', '#5fc7ff', '#7ed957', '#ffffff'], 200, { speed: 16, up: 8, life: 2.2, size: 2 });
    this.ui.showWin({ reward, map: this.map, difficulty: this.difficulty, lives: this.battle.lives, maxLives: this.battle.diff.lives, round: this.battle.round, pops: this.battle.stats.pops });
    if (p.tipsDone === false) { p.tipsDone = true; this.app.saveProfile(); }
  }

  lose() {
    recordLoss(this.app.profile);
    this.countPops();
    this.app.saveProfile();
    this.audio.jingle(false);
    this.ui.showLose({ map: this.map, difficulty: this.difficulty, round: this.battle.round, boss: this.battle.round >= this.battle.rounds });
  }

  countPops() {
    const p = this.app.profile;
    const n = this.battle.stats.pops - this.popsCounted;
    if (n > 0) { p.stats.pops += n; this.popsCounted += n; }
    p.stats.leaked = (p.stats.leaked ?? 0);
    this.app.saveProfile();
  }

  save() {
    if (this.over || !this.roundSnap) return;
    this.app.saves.saveBattle({ map: this.map.id, difficulty: this.difficulty, snap: this.roundSnap, at: Date.now() });
  }

  // ---------------------------------------------------------------- tips on the first battle

  tip(on = null) {
    const t = this.tips;
    const b = this.battle;
    const first = TOWERS.quill.name;
    const show = (text, ms = 0) => this.hud.showTip(text, { ms });
    if (t.step === 0) { show(`Hi! Drag a ${first} from the tray onto the grass beside the path.`); t.step = 1; return; }
    if (t.step === 1 && on === 'placed') { show(b.towers.length < 2 ? 'Nice! One more would help. Then press ▶ to send the Drift.' : 'Press ▶ when you\'re ready.'); if (b.towers.length >= 2) t.step = 2; return; }
    if (t.step === 1 && on === 'started') t.step = 2;
    if (t.step === 2 && on === 'started') { show('Balloons follow the path to the Lighthouse. Each one that gets there costs lives.', 4500); t.step = 3; return; }
    if (t.step === 3 && on === 'roundEnd') {
      show(b.heroId && !b.hero ? `Place ${HEROES[b.heroId].name} too: heroes are free and level up as they fight.` : 'Tap a tower to upgrade it. Pops and each round pay cash.', 6000);
      t.step = 4;
      return;
    }
    if (t.step === 4 && (on === 'selected' || on === 'hero')) { show('Upgrades make towers stronger. At level 4 you choose one of two paths.', 5000); t.step = 5; return; }
    if (t.step >= 4 && on === 'roundEnd' && b.round >= 3) {
      show('You\'ve got it! Watch the preview by ▶ to see what\'s coming next.', 4000);
      this.tips = null;
      this.app.profile.tipsDone = true;
      this.app.saveProfile();
    }
  }

  // ---------------------------------------------------------------- the rest

  setTier(name) { this.view.setTier(this.app.stage.tier); this.view.rebuildTowers(); }

  settingsChanged(key, value) {
    if (key === 'leftTray') { this.hud.setLeftTray(value); this.fit(); }
    if (key === 'effects' || key === 'reducedMotion') this.view.fx.setReduced(this.settings.effects === 'reduced' || this.settings.reducedMotion);
  }

  dispose() {
    this.over = true;
    this.input.dispose();
    this.hud.remove();
    this.view.clearTransient();
    this.ui.closeAll();
  }

  /** For scripts and checks (window.__game.battle()) */
  testApi() {
    const b = this.battle;
    return {
      obs: b.observe(),
      paused: this.paused,
      over: this.over,
      speed: this.speedMul,
      selected: this.selected,
      screenOf: (x, y, z) => this.app.stage.screenOf(x, y ?? b.terrain.heightAt(x, z), z),
      spots: (kind, opts) => b.spots(kind, opts),
      whyNot: (kind, x, z) => b.whyNotAt(kind, x, z),
      price: (kind) => b.price(TOWERS[kind].cost),
      trayRect: (kind) => this.hud.trayButtons.get(kind)?.getBoundingClientRect().toJSON() ?? this.hud.heroBtn?.getBoundingClientRect().toJSON(),
      insets: this.hud.insets(),
      setSpeed: (n) => { this.speedIdx = Math.max(0, SPEEDS.indexOf(n)); },
      hash: b.hash()
    };
  }
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
