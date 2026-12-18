// The battle: pure JS, a fixed step (30 a second), a seeded RNG, no three.js and no DOM (ai/plan_0.md, Decision 12). Everything the
// player does is a command, so a battle is its seed plus its command log: the balance scripts run it in Node far faster than real
// time, a playtest's bug replays exactly, and an autosave is a snapshot taken between rounds.
import { BALLOONS } from '../content/balloons.js';
import { TOWERS, statsOf, nextUpgrades } from '../content/towers.js';
import { HEROES, heroStats, heroLevelOf, HERO_XP } from '../content/heroes.js';
import { BOSSES } from '../content/bosses.js';
import { DIFFICULTIES, roundBonus, roundXp, priceAt, SELL_RATE } from '../content/economy.js';
import { roundOf, previewOf } from '../content/rounds.js';
import { Rng, hash32 } from './rng.js';
import { Grid } from './grid.js';
import { worldOf } from './world.js';
import { visibleStretches, inStretches, LOW, HIGH } from './sight.js';
import { FLAG_TUNNEL } from './path.js';

export const DT = 1 / 30;
export const SNAPSHOT_VERSION = 1;
const MODES = ['first', 'last', 'strong', 'close'];
const tmp = { x: 0, y: 0, z: 0, dx: 0, dz: 0, flags: 0 };

export class Battle {
  /**
   * @param o.map        a map definition (content/maps)
   * @param o.difficulty 'easy' | 'normal' | 'hard'
   * @param o.hero       a hero id, or null
   * @param o.seed       the RNG's seed
   * @param o.unlocked   the tower kinds that can be built (null: all)
   * @param o.events     false to skip events (headless sims)
   */
  constructor({ map, difficulty = 'normal', hero = null, seed = 1, unlocked = null, events = true }) {
    this.map = map;
    this.difficulty = difficulty;
    this.diff = DIFFICULTIES[difficulty];
    this.heroId = hero;
    this.seed = seed >>> 0;
    this.unlocked = unlocked ? [...unlocked] : Object.keys(TOWERS);
    this.wantEvents = events;
    const w = worldOf(map);
    this.tracks = w.tracks;
    this.terrain = w.terrain;
    this.rng = new Rng(this.seed);
    this.tick = 0;
    this.time = 0;
    this.cash = this.diff.cash;
    this.lives = this.diff.lives;
    this.round = 0;
    this.rounds = this.diff.rounds;
    this.freeplay = false;
    this.phase = 'build';
    this.balloons = [];
    this.towers = [];
    this.hero = null;
    this.projectiles = [];
    this.patches = [];
    this.queue = [];
    this.nextId = 1;
    this.events = [];
    this.log = [];
    this.effects = {};
    this.boss = null;
    this.seen = new Set();
    this.stats = { pops: 0, leaked: 0, earned: 0, spent: 0, damage: {}, leaksByRound: [], livesByRound: [], cashByRound: [] };
    this.grid = new Grid(-42, -26, 42, 26, 3);
  }

  // ---------------------------------------------------------------- commands

  /** Applies a command now: { t: 'place' | 'upgrade' | 'sell' | 'target' | 'start' | 'hero' | 'ability', … }. Returns { ok, reason } */
  cmd(c) {
    const r = this.apply(c);
    if (r.ok) this.log.push({ tick: this.tick, c });
    return r;
  }

  apply(c) {
    if (this.phase === 'won' || this.phase === 'lost') return no('the battle is over');
    switch (c.t) {
      case 'place': return this.place(c.kind, c.x, c.z);
      case 'upgrade': return this.upgrade(c.id, c.branch);
      case 'sell': return this.sell(c.id);
      case 'target': return this.setTarget(c.id, c.mode);
      case 'start': return this.startRound();
      case 'hero': return this.placeHero(c.x, c.z);
      case 'ability': return this.useAbility(c.i);
      default: return no(`unknown command ${c.t}`);
    }
  }

  price(cost) { return priceAt(cost, this.difficulty); }

  /** Why a tower (or the hero, kind 'hero') can't stand at (x, z), or null */
  whyNotAt(kind, x, z, ignore = null) {
    const foot = kind === 'hero' ? HEROES[this.heroId]?.foot ?? 0.8 : TOWERS[kind].foot;
    const why = this.terrain.whyNot(x, z, foot);
    if (why) return why;
    for (const t of this.towers) if (t !== ignore && Math.hypot(t.x - x, t.z - z) < t.foot + foot) return 'too close to a tower';
    if (this.hero?.placed && this.hero !== ignore && Math.hypot(this.hero.x - x, this.hero.z - z) < this.hero.foot + foot) return 'too close to your hero';
    return null;
  }

  place(kind, x, z) {
    const def = TOWERS[kind];
    if (!def) return no('no such tower');
    if (!this.unlocked.includes(kind)) return no('not unlocked yet');
    const cost = this.price(def.cost);
    if (this.cash < cost) return no('not enough cash');
    x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
    const why = this.whyNotAt(kind, x, z);
    if (why) return no(why);
    const t = this.makeTower(kind, x, z, this.nextId++);
    t.spent = cost;
    this.cash -= cost;
    this.stats.spent += cost;
    this.towers.push(t);
    this.emit({ e: 'place', id: t.id, kind, x, y: t.y, z });
    return { ok: true, id: t.id };
  }

  makeTower(kind, x, z, id) {
    const y = this.terrain.heightAt(x, z);
    const t = {
      id, kind, x, y, z, level: 1, branch: null, mode: 'first', spent: 0, cd: 0, foot: TOWERS[kind].foot,
      base: statsOf(kind, 1, null), s: null, vis: visibleStretches(this.terrain, this.tracks, x, y, z),
      heightBonus: this.heightBonus(x, y, z), disabledUntil: 0, pops: 0, damage: 0, phase: 0, aim: 0, fired: -1,
      beam: null, beamTime: 0, flareT: 0
    };
    t.s = { ...t.base };
    return t;
  }

  /** +10% range for each 1.5 units a tower stands above the nearest path */
  heightBonus(x, y, z) {
    let best = Infinity, py = 0;
    for (const tr of this.tracks) {
      for (let s = 0; s < tr.n; s += 4) {
        const d = (tr.xs[s] - x) ** 2 + (tr.zs[s] - z) ** 2;
        if (d < best) { best = d; py = tr.ys[s]; }
      }
    }
    return 0.1 * Math.max(0, Math.floor((y - py + 0.2) / 1.5));
  }

  upgrade(id, branch = null) {
    const t = this.towers.find((x) => x.id === id);
    if (!t) return no('no such tower');
    const next = nextUpgrades(t.kind, t.level, t.branch);
    if (!next.length) return no('already at the top');
    const u = next.length === 1 ? next[0] : next.find((n) => n.branch === branch);
    if (!u) return no('choose a branch');
    const cost = this.price(u.cost);
    if (this.cash < cost) return no('not enough cash');
    this.cash -= cost;
    this.stats.spent += cost;
    t.spent += cost;
    t.level = u.level;
    if (u.branch) t.branch = u.branch;
    t.base = statsOf(t.kind, t.level, t.branch);
    this.emit({ e: 'upgrade', id, level: t.level, branch: t.branch, x: t.x, y: t.y, z: t.z });
    return { ok: true };
  }

  sell(id) {
    const i = this.towers.findIndex((x) => x.id === id);
    if (i < 0) return no('no such tower');
    const t = this.towers[i];
    const refund = Math.floor(t.spent * SELL_RATE);
    this.cash += refund;
    this.towers.splice(i, 1);
    this.emit({ e: 'sell', id, refund, x: t.x, y: t.y, z: t.z, kind: t.kind });
    return { ok: true, refund };
  }

  setTarget(id, mode) {
    const t = id === 'hero' ? this.hero : this.towers.find((x) => x.id === id);
    if (!t || !MODES.includes(mode)) return no('no such tower or mode');
    t.mode = mode;
    return { ok: true };
  }

  placeHero(x, z) {
    if (!this.heroId) return no('no hero');
    x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
    const h = this.hero;
    if (h?.moving) return no('already moving');
    if (h?.placed && this.time < h.moveReady) return no('not ready to move');
    const why = this.whyNotAt('hero', x, z, h);
    if (why) return no(why);
    const y = this.terrain.heightAt(x, z);
    if (!h) {
      const def = HEROES[this.heroId];
      this.hero = {
        id: 'hero', kind: 'hero', heroId: this.heroId, x, y, z, foot: def.foot, xp: 0, level: 1, mode: 'first', cd: 0, placed: true,
        abilityReady: def.abilities.map(() => 0), moveReady: 0, moving: null, s: null, base: heroStats(this.heroId, 1),
        vis: visibleStretches(this.terrain, this.tracks, x, y, z), heightBonus: this.heightBonus(x, y, z), disabledUntil: 0, pops: 0,
        damage: 0, aim: 0, fired: -1, phase: 0
      };
      this.hero.s = { ...this.hero.base };
      this.emit({ e: 'hero', x, y, z });
    } else {
      h.moving = { fx: h.x, fy: h.y, fz: h.z, x, y, z, start: this.time, end: this.time + 2 };
      h.moveReady = this.time + 20;
      this.emit({ e: 'heroMove', x, y, z });
    }
    return { ok: true };
  }

  // ---------------------------------------------------------------- rounds

  startRound() {
    if (this.phase !== 'build') return no('a round is running');
    this.round++;
    this.phase = 'wave';
    const r = roundOf(this.map, this.round, this.difficulty);
    const nPaths = this.tracks.length;
    r.groups.forEach((g, gi) => {
      const path = g.path != null ? g.path % nPaths : gi % nPaths;
      for (let k = 0; k < g.count; k++) this.queue.push({ t: this.time + g.at + k * g.gap, type: g.type, path, hp: r.hpScale });
    });
    if (r.boss) this.queue.push({ t: this.time + 1.5, type: 'boss', boss: r.boss, path: 0, hp: r.hpScale });
    this.queue.sort((a, b) => a.t - b.t);
    this.roundLeaks = 0;
    this.emit({ e: 'round', n: this.round, boss: r.boss });
    return { ok: true };
  }

  endRound() {
    const n = this.round;
    this.stats.leaksByRound.push(this.roundLeaks);
    this.stats.livesByRound.push(this.lives);
    if (n >= this.rounds && !this.freeplay) {
      this.phase = 'won';
      this.emit({ e: 'won', round: n });
      return;
    }
    let income = roundBonus(n);
    for (const t of this.towers) if (t.s.income) income += t.s.income;
    this.cash += income;
    this.stats.earned += income;
    this.stats.cashByRound.push(this.cash);
    if (this.hero) this.giveXp(roundXp(n));
    this.phase = 'build';
    this.effects = {};
    this.emit({ e: 'roundEnd', n, income });
  }

  /** After a win: keep going, with rounds that keep getting harder */
  continueFreeplay() {
    if (this.phase !== 'won') return no('not won');
    this.freeplay = true;
    this.phase = 'build';
    let income = roundBonus(this.round);
    for (const t of this.towers) if (t.s.income) income += t.s.income;
    this.cash += income;
    return { ok: true };
  }

  /** What the next round brings (the preview by ▶) */
  preview(n = this.round + 1) { return previewOf(this.map, n, this.difficulty); }

  // ---------------------------------------------------------------- the step

  step() {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.tick++;
    this.time = this.tick * DT;
    this.spawn();
    this.moveBalloons();
    this.grid.clear();
    for (const b of this.balloons) this.grid.insert(b);
    this.buffs();
    this.heroStep();
    for (const t of this.towers) this.towerStep(t);
    if (this.hero?.placed && !this.hero.moving) this.towerStep(this.hero);
    this.projectileStep();
    this.patchStep();
    this.statusStep();
    if (this.balloons.some((b) => !b.alive)) this.balloons = this.balloons.filter((b) => b.alive);
    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = 'lost';
      this.emit({ e: 'lost', round: this.round });
      return;
    }
    if (this.phase === 'wave' && !this.queue.length && !this.balloons.length) this.endRound();
  }

  spawn() {
    while (this.queue.length && this.queue[0].t <= this.time) {
      const q = this.queue.shift();
      if (q.type === 'boss') this.spawnBoss(q.boss, q.path, q.hp);
      else this.spawnBalloon(q.type, q.path, 0, q.hp);
    }
  }

  spawnBalloon(type, path, dist, hpScale, lat = null) {
    const def = BALLOONS[type];
    const hp = Math.max(1, Math.round(def.hp * hpScale * (def.giant ? 1 : 1)));
    const b = {
      id: this.nextId++, type, def, hp, maxHp: hp, path, dist, lat: lat ?? (def.giant ? this.rng.range(-0.3, 0.3) : this.rng.range(-0.55, 0.55)),
      speed: def.speed * this.diff.speed, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vz: 0, r: def.r, fly: def.fly, giant: !!def.giant,
      mist: !!def.traits?.mist, foil: !!def.traits?.foil, frost: !!def.traits?.frost, patch: !!def.traits?.patch, rubber: !!def.traits?.rubber,
      alive: true, slowUntil: 0, slowF: 1, freezeUntil: 0, stunUntil: 0, burnUntil: 0, burnDps: 0, burnSrc: null, brittleUntil: 0,
      brittle: 0, lastHit: -9, stripped: false, boss: null, follow: null, hpScale, drops: 0, born: this.time, hidden: false, speedMul: 1, hit: -9
    };
    this.place3(b);
    b.px = b.x; b.py = b.y; b.pz = b.z;
    this.balloons.push(b);
    if (!this.seen.has(type) && !def.part) { this.seen.add(type); this.emit({ e: 'newType', type }); }
    return b;
  }

  spawnBoss(kind, path, hpScale) {
    const def = BOSSES[kind];
    const b = this.spawnBalloon('puff', path, 0, 1, 0);
    // the boss's HP is its own (the difficulty's `boss` scale), apart from the round's toughness, so the two can be tuned apart
    const hp = Math.round(def.hp * this.diff.boss);
    Object.assign(b, {
      type: 'boss', def: { ...def, bounty: 300 + 100 * this.map.index, leak: 1e9 }, hp, maxHp: hp, speed: def.speed * this.diff.speed, r: def.r,
      fly: def.fly, giant: true, mist: false
    });
    b.boss = {
      kind, phase: 0, phases: this.diff.phases, shell: def.shell ? Math.round(def.shell * this.diff.boss) : 0,
      shellMax: def.shell ? Math.round(def.shell * this.diff.boss) : 0, emberAt: this.time + 6, cloakUntil: 0, dashUntil: 0
    };
    this.boss = b;
    if (def.tentacles) {
      for (let i = 0; i < def.tentacles; i++) {
        const t = this.spawnBalloon('tentacle', path, 0, this.diff.boss, -1.5 + i);
        t.follow = b;
        t.followLat = -1.5 + i;
      }
    }
    this.emit({ e: 'boss', kind, hp });
  }

  /** A balloon's position from its path, distance and offset */
  place3(b) {
    const tr = this.tracks[b.path];
    tr.at(b.dist, tmp);
    b.x = tmp.x + tmp.dz * b.lat;
    b.z = tmp.z - tmp.dx * b.lat;
    b.y = tmp.y + b.fly;
    b.hidden = !!(tmp.flags & FLAG_TUNNEL);
  }

  moveBalloons() {
    const t = this.time;
    const cyclone = this.effects.cyclone > t;
    const stat = this.effects.static > t ? this.effects.staticAt : null;
    for (const b of this.balloons) {
      b.px = b.x; b.py = b.y; b.pz = b.z;
      if (b.follow) {
        if (b.follow.alive) {
          b.dist = Math.max(0, b.follow.dist - 2.6);
          b.lat = b.followLat;
          this.place3(b);
          b.vx = (b.x - b.px) / DT; b.vz = (b.z - b.pz) / DT;
          continue;
        }
        b.follow = null;
      }
      let v = b.speed * b.speedMul;
      if (b.boss) {
        if (b.boss.dashUntil > t) v *= 2;
        if (cyclone) v *= 0.5;
      } else {
        if (cyclone) v = 0;
        if (b.stunUntil > t) v = 0;
        if (!b.frost) {
          if (b.freezeUntil > t) v *= b.giant ? 0.7 : 0;
          if (b.slowUntil > t) v *= b.slowF;
        }
        if (stat && (b.x - stat.x) ** 2 + (b.z - stat.z) ** 2 < 81) v *= 0.5;
      }
      if (b.boss && b.stunUntil > t) v = 0;
      b.dist += v * DT;
      const tr = this.tracks[b.path];
      if (b.dist >= tr.length) { this.leak(b); continue; }
      this.place3(b);
      b.vx = (b.x - b.px) / DT; b.vz = (b.z - b.pz) / DT;
    }
  }

  leak(b) {
    b.alive = false;
    if (b.def.part) return;
    // a giant that's nearly popped costs less: 30% of its leak, plus the rest by the HP it has left
    const lost = b.boss ? this.lives : Math.ceil(b.def.leak * (b.giant ? 0.3 + 0.7 * (b.hp / b.maxHp) : 1));
    this.lives -= lost;
    this.roundLeaks = (this.roundLeaks ?? 0) + lost;
    this.stats.leaked += lost;
    if (b.boss) { this.boss = null; this.stats.bossLeft = b.hp / b.maxHp; }
    this.emit({ e: 'leak', type: b.type, lives: lost, x: b.x, y: b.y, z: b.z, boss: !!b.boss });
  }

  // ---------------------------------------------------------------- damage

  /** Damage to a balloon from a source (a tower, the hero or an effect), after its traits */
  damage(b, amount, dtype, src = null) {
    if (!b.alive || amount <= 0) return 0;
    let a = amount;
    const s = src?.s;
    if (b.giant && s?.giantMult) a *= s.giantMult;
    if (b.boss && src?.bossBuff) a *= 1 + src.bossBuff;
    if (b.boss?.shell > 0) {
      // Blast, Fire and Shock crack the shell; anything else only chips it (35%)
      b.boss.shell -= dtype === 'blast' || dtype === 'fire' || dtype === 'shock' || dtype === 'pure' ? a : a * 0.35;
      b.hit = this.time;
      if (b.boss.shell <= 0) { b.boss.shell = 0; this.emit({ e: 'shell', x: b.x, y: b.y, z: b.z }); }
      return 0;
    }
    if (b.foil && !b.stripped && dtype === 'sharp') a = Math.min(a, 1);
    if (b.rubber && dtype === 'blast') a *= 0.5;
    if (b.frost && dtype === 'fire') a *= 2;
    if (b.brittleUntil > this.time) a *= 1 + b.brittle;
    const before = b.hp;
    b.hp -= a;
    b.lastHit = this.time;
    b.hit = this.time;
    const dealt = Math.min(before, a);
    if (src) {
      src.damage = (src.damage ?? 0) + dealt;
      const key = src.kind === 'hero' ? `hero:${src.heroId}` : src.kind ?? 'effect';
      this.stats.damage[key] = (this.stats.damage[key] ?? 0) + dealt;
    }
    if (b.hp <= 0.0001) this.pop(b, src);
    else {
      if (b.def.drops) this.dropCheck(b);
      if (b.boss) this.phaseCheck(b);
    }
    return dealt;
  }

  pop(b, src) {
    b.alive = false;
    b.hp = 0;
    const bounty = b.def.bounty ?? 1;
    this.cash += bounty;
    this.stats.earned += bounty;
    this.stats.pops++;
    if (src) src.pops = (src.pops ?? 0) + 1;
    if (src?.kind === 'hero') this.giveXp(bounty);
    this.emit({ e: 'pop', type: b.type, x: b.x, y: b.y, z: b.z, giant: b.giant, boss: b.boss?.kind ?? null, by: src?.kind ?? null });
    if (b.boss) {
      this.boss = null;
      for (const o of this.balloons) if (o.follow === b) o.follow = null;
      return;
    }
    if (b.type === 'tentacle') {
      const boss = this.balloons.find((o) => o.boss && o.alive);
      if (boss) {
        boss.speedMul *= 1.15;
        this.damage(boss, boss.maxHp * 0.1, 'pure', null);
      }
      return;
    }
    for (const [type, n] of b.def.children ?? []) {
      for (let k = 0; k < n; k++) {
        const c = this.spawnBalloon(type, b.path, Math.max(0, b.dist - k * 0.45 * (b.giant ? 1.4 : 1)), b.hpScale);
        if (b.burnUntil > this.time && !c.giant) { c.burnUntil = b.burnUntil; c.burnDps = b.burnDps; c.burnSrc = b.burnSrc; }
      }
    }
  }

  dropCheck(b) {
    const frac = b.hp / b.maxHp;
    while (b.drops < 3 && frac < 1 - (b.drops + 1) * 0.25) {
      b.drops++;
      for (const [type, n] of b.def.drops) for (let k = 0; k < n; k++) this.spawnBalloon(type, b.path, Math.max(0, b.dist - 1 - k * 0.6), b.hpScale);
      this.emit({ e: 'drop', x: b.x, y: b.y, z: b.z });
    }
  }

  phaseCheck(b) {
    const B = b.boss;
    const frac = b.hp / b.maxHp;
    while (B.phase < B.phases && frac < 1 - (B.phase + 1) / (B.phases + 1)) {
      B.phase++;
      this.bossPhase(b, B.phase);
    }
  }

  bossPhase(b, k) {
    const B = b.boss;
    const ring = (type, n) => {
      for (let i = 0; i < n; i++) this.spawnBalloon(type, b.path, Math.max(0, b.dist + 1.5 - (i % 6) * 0.7), b.hpScale, ((i % 3) - 1) * 0.5);
    };
    switch (B.kind) {
      case 'gasbag':
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.05);
        ring('patch', 6 + 2 * k);
        break;
      case 'kraken':
        ring('zip', 8 + 2 * k);
        break;
      case 'snowglobe': {
        B.shell = Math.round(B.shellMax * 0.2);
        let near = null, nd = Infinity;
        for (const t of this.towers) { const d = (t.x - b.x) ** 2 + (t.z - b.z) ** 2; if (d < nd) { nd = d; near = t; } }
        if (near) { near.disabledUntil = this.time + 3; this.emit({ e: 'frozen', id: near.id, x: near.x, y: near.y, z: near.z }); }
        break;
      }
      case 'cinder':
        ring('foil', 6 + 2 * k);
        break;
      case 'monarch': {
        const step = (k - 1) % 4;
        if (step === 0) { ring('rubber', 6 + 2 * k); ring('foil', 4 + k); }
        else if (step === 1) B.cloakUntil = this.time + 7;
        else if (step === 2) B.dashUntil = this.time + 4;
        else this.spawnBalloon('zeppelin', b.path, Math.max(0, b.dist - 3), b.hpScale);
        break;
      }
    }
    this.emit({ e: 'bossPhase', kind: B.kind, phase: k, x: b.x, y: b.y, z: b.z });
  }

  // ---------------------------------------------------------------- towers

  /** Auras and timed effects into each tower's stats: rate, range, Sight, boss damage, burning */
  buffs() {
    const t = this.time;
    const towers = this.hero?.placed ? [...this.towers, this.hero] : this.towers;
    const auras = this.towers.filter((a) => a.base.aura);
    const mira = this.hero?.placed && HEROES[this.heroId].globalSight;
    const hx = this.hero?.x, hz = this.hero?.z;
    for (const tw of towers) {
      let rate = 0, range = 0, sight = !!tw.base.sight, boss = 0;
      for (const a of auras) {
        if (a === tw) continue;
        const d2 = (a.x - tw.x) ** 2 + (a.z - tw.z) ** 2;
        const s = a.base;
        if (d2 <= s.aura * s.aura) {
          rate = Math.max(rate, s.auraRate ?? 0);
          range = Math.max(range, s.auraRange ?? 0);
          if (s.auraSight) sight = true;
          boss = Math.max(boss, s.auraBoss ?? 0);
        }
        if (s.sightAura && d2 <= s.sightAura * s.sightAura) sight = true;
      }
      if (mira) sight = true;
      if (this.effects.eyes > t && (tw.x - hx) ** 2 + (tw.z - hz) ** 2 <= 100) { rate += 0.5; sight = true; }
      if (this.effects.tailwind > t) rate += 0.6;
      if (this.effects.constellation > t) range += 0.25;
      const s = tw.s;
      Object.assign(s, tw.base);
      s.range = tw.base.range * (1 + tw.heightBonus + range);
      s.rateMul = 1 + rate;
      s.sight = sight;
      tw.bossBuff = boss;
      tw.kindle = this.effects.kindle > t && tw !== this.hero && (tw.x - hx) ** 2 + (tw.z - hz) ** 2 <= 100;
    }
  }

  /** Whether a tower can aim at a balloon: in range, seen (line of sight, not in a tunnel), and Mist only with Sight */
  canSee(tw, b, range2) {
    if (!b.alive || b.hidden) return false;
    const dx = b.x - tw.x, dz = b.z - tw.z;
    if (dx * dx + dz * dz > range2) return false;
    if ((b.mist || (b.boss && b.boss.cloakUntil > this.time)) && !tw.s.sight) return false;
    const vis = tw.vis[b.path];
    return inStretches(b.giant ? vis.high : vis.low, b.dist);
  }

  /** The tower's target by its mode, or null */
  target(tw, range = tw.s.range) {
    const r2 = range * range;
    let best = null, score = -Infinity;
    const mode = tw.mode;
    this.grid.each(tw.x, tw.z, range, (b) => {
      if (!this.canSee(tw, b, r2)) return;
      const remain = this.tracks[b.path].length - b.dist;
      let sc;
      if (mode === 'first') sc = -remain;
      else if (mode === 'last') sc = remain;
      else if (mode === 'strong') sc = (b.boss ? 1e7 : 0) + b.hp * 1000 - remain * 0.001;
      else sc = -((b.x - tw.x) ** 2 + (b.z - tw.z) ** 2);
      if (sc > score) { score = sc; best = b; }
    });
    return best;
  }

  towerStep(tw) {
    const s = tw.s;
    if (s.attack === 'none' || !s.range) return;
    if (tw.disabledUntil > this.time) { tw.beam = null; return; }
    if (s.attack === 'beam') return this.beamStep(tw);
    if (s.attack === 'blades') {
      tw.cd -= DT * s.rateMul;
      if (tw.cd > 0) return;
      tw.cd += s.tick;
      const r2 = s.range * s.range;
      let any = false;
      this.grid.each(tw.x, tw.z, s.range, (b) => {
        if (!b.alive || b.hidden) return;
        if ((b.x - tw.x) ** 2 + (b.z - tw.z) ** 2 > r2) return;
        this.damage(b, s.dmg, s.dtype, tw);
        any = true;
      });
      if (any) { tw.fired = this.time; this.emit({ e: 'fire', id: tw.id, kind: 'blades' }); }
      return;
    }
    tw.cd -= DT * s.rateMul;
    if (tw.cd > 0) return;
    const target = this.target(tw);
    if (!target) { tw.cd = 0; return; }
    tw.cd += 1 / s.rate;
    tw.aim = Math.atan2(target.x - tw.x, target.z - tw.z);
    tw.fired = this.time;
    this.attack(tw, target);
  }

  /** Where a balloon will be in `t` seconds, roughly (straight-line lead) */
  lead(b, t) { return { x: b.x + b.vx * t, z: b.z + b.vz * t }; }

  attack(tw, target) {
    const s = tw.s;
    const top = tw.y + (tw.kind === 'hero' ? 1.2 : 1.6);
    switch (s.attack) {
      case 'dart': {
        const dist = Math.hypot(target.x - tw.x, target.z - tw.z);
        const p = this.lead(target, dist / s.speed);
        let ang = Math.atan2(p.x - tw.x, p.z - tw.z);
        if (s.spread) ang += this.rng.range(-s.spread, s.spread);
        this.shoot(tw, s.proj, tw.x, top, tw.z, ang, s.speed, (s.range * 1.3) / s.speed, target.y);
        break;
      }
      case 'ring': {
        tw.phase = (tw.phase + 0.37) % (Math.PI * 2);
        for (let i = 0; i < s.pins; i++) this.shoot(tw, s.proj, tw.x, tw.y + 1.0, tw.z, tw.phase + (i / s.pins) * Math.PI * 2, s.speed, s.range / s.speed, tw.y + 1.4);
        break;
      }
      case 'lob': {
        const p = this.lead(target, s.flight);
        this.projectiles.push(this.proj(tw, s.proj, tw.x, top, tw.z, { lob: { sx: tw.x, sy: top, sz: tw.z, tx: p.x, ty: target.y - 0.4, tz: p.z, t0: this.time, T: s.flight } }));
        break;
      }
      case 'bee': {
        for (let i = 0; i < s.bees; i++) {
          const p = this.proj(tw, 'bee', tw.x + this.rng.range(-0.4, 0.4), top, tw.z + this.rng.range(-0.4, 0.4), { home: target, life: s.life });
          p.vx = Math.sin(tw.aim + this.rng.range(-1, 1)) * s.speed;
          p.vz = Math.cos(tw.aim + this.rng.range(-1, 1)) * s.speed;
          this.projectiles.push(p);
        }
        break;
      }
      case 'cone': {
        const half = s.cone / 2;
        const r2 = s.range * s.range;
        let n = 0;
        this.grid.each(tw.x, tw.z, s.range, (b) => {
          if (n >= s.pierce || !b.alive || b.hidden) return;
          const dx = b.x - tw.x, dz = b.z - tw.z;
          if (dx * dx + dz * dz > r2) return;
          if (half < 3.1) {
            let da = Math.atan2(dx, dz) - tw.aim;
            da = Math.atan2(Math.sin(da), Math.cos(da));
            if (Math.abs(da) > half) return;
          }
          n++;
          this.chill(b, s);
          this.damage(b, s.dmg, s.dtype, tw);
          if (tw.kindle) this.ignite(b, 3, 3, tw);
        });
        this.emit({ e: 'fire', id: tw.id, kind: 'cone', aim: tw.aim, cone: s.cone, range: s.range });
        break;
      }
      case 'chain': {
        const hits = [target];
        const pts = [[target.x, target.y, target.z]];
        let last = target;
        for (let c = 1; c < s.chains; c++) {
          let best = null, bd = s.chainRange * s.chainRange;
          this.grid.each(last.x, last.z, s.chainRange, (b) => {
            if (!b.alive || b.hidden || hits.includes(b)) return;
            if (b.mist && !s.sight) return;
            const d = (b.x - last.x) ** 2 + (b.z - last.z) ** 2;
            if (d < bd) { bd = d; best = b; }
          });
          if (!best) break;
          hits.push(best);
          pts.push([best.x, best.y, best.z]);
          last = best;
        }
        for (const b of hits) {
          this.damage(b, s.dmg, s.dtype, tw);
          if (tw.kindle) this.ignite(b, 3, 3, tw);
        }
        this.emit({ e: 'zap', id: tw.id, from: [tw.x, top + 0.6, tw.z], pts });
        break;
      }
    }
    if (s.attack !== 'chain' && s.attack !== 'cone') this.emit({ e: 'fire', id: tw.id, kind: s.attack, proj: s.proj });
  }

  chill(b, s) {
    if (b.frost) return;
    const t = this.time;
    if (s.freeze && !b.boss) { b.freezeUntil = Math.max(b.freezeUntil, t + s.freeze); }
    if (s.slow && !(b.boss && b.boss.kind === 'cinder')) {
      b.slowF = Math.min(b.slowUntil > t ? b.slowF : 1, s.slow);
      b.slowUntil = Math.max(b.slowUntil, t + s.slowDur);
    }
    if (s.brittle) { b.brittle = Math.max(b.brittleUntil > t ? b.brittle : 0, s.brittle); b.brittleUntil = t + 3; }
  }

  ignite(b, dps, dur, src) {
    if (!b.alive) return;
    b.burnDps = Math.max(b.burnUntil > this.time ? b.burnDps : 0, dps);
    b.burnUntil = Math.max(b.burnUntil, this.time + dur);
    b.burnSrc = src;
  }

  beamStep(tw) {
    const s = tw.s;
    const r2 = s.range * s.range;
    if (!tw.beam || !this.canSee(tw, tw.beam, r2)) {
      const t = this.target(tw);
      if (t !== tw.beam) tw.beamTime = 0;
      tw.beam = t;
    }
    const b = tw.beam;
    if (!b) return;
    tw.aim = Math.atan2(b.x - tw.x, b.z - tw.z);
    tw.fired = this.time;
    tw.beamTime += DT;
    let dps = s.dmg;
    if (s.ramp) dps = s.dmg + (s.ramp - s.dmg) * Math.min(1, tw.beamTime / s.rampTime);
    dps *= s.rateMul;
    b.beamed = this.time; // (for the view: a held beam doesn't flash)
    this.damage(b, dps * DT, s.dtype, tw);
    if (s.burn) this.ignite(b, s.burn.dps, s.burn.dur, tw);
    if (s.flare) {
      tw.flareT -= DT;
      if (tw.flareT <= 0 && b.alive) {
        tw.flareT = s.flare.every;
        this.patches.push({ x: b.x, z: b.z, y: b.y - b.fly, r: s.flare.r, dps: s.flare.dps, until: this.time + s.flare.dur, src: tw });
        this.emit({ e: 'flare', x: b.x, y: b.y - b.fly, z: b.z, r: s.flare.r, dur: s.flare.dur });
      }
    }
  }

  proj(src, kind, x, y, z, extra = {}) {
    const s = src.s;
    return {
      id: this.nextId++, kind, src, x, y, z, px: x, py: y, pz: z, vx: 0, vz: 0, vy: 0, ty: y, life: 1, pierce: s.pierce ?? 1, dmg: s.dmg,
      dtype: s.dtype, hits: [], alive: true, ...extra
    };
  }

  shoot(src, kind, x, y, z, ang, speed, life, ty) {
    const p = this.proj(src, kind, x, y, z, { life, ty });
    p.vx = Math.sin(ang) * speed;
    p.vz = Math.cos(ang) * speed;
    p.vy = (ty - y) / Math.max(0.05, life * 0.7);
    this.projectiles.push(p);
    return p;
  }

  projectileStep() {
    const t = this.time;
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.px = p.x; p.py = p.y; p.pz = p.z;
      if (p.lob) {
        const L = p.lob;
        const u = Math.min(1, (t - L.t0) / L.T);
        p.x = L.sx + (L.tx - L.sx) * u;
        p.z = L.sz + (L.tz - L.sz) * u;
        p.y = L.sy + (L.ty - L.sy) * u + Math.sin(Math.PI * u) * (2 + L.T * 3);
        if (u >= 1) { this.explode(p, L.tx, L.ty, L.tz); p.alive = false; }
        continue;
      }
      if (p.home !== undefined) {
        // a bee: find something to sting, steer to it
        p.life -= DT;
        if (p.life <= 0) { p.alive = false; continue; }
        if (!p.home || !p.home.alive || p.home.hidden) p.home = this.beeTarget(p);
        const sp = p.src.s.speed;
        if (p.home) {
          const dx = p.home.x - p.x, dz = p.home.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          p.vx += (dx / d * sp - p.vx) * 0.25;
          p.vz += (dz / d * sp - p.vz) * 0.25;
          p.y += (p.home.y - p.y) * 0.2;
        }
        p.x += p.vx * DT; p.z += p.vz * DT;
        this.collide(p, 0.35);
        continue;
      }
      p.life -= DT;
      p.x += p.vx * DT; p.z += p.vz * DT;
      p.y += p.vy * DT;
      if ((p.vy > 0 && p.y > p.ty) || (p.vy < 0 && p.y < p.ty)) { p.y = p.ty; p.vy = 0; }
      this.collide(p, p.kind === 'harpoon' ? 0.4 : 0.25);
      if (p.life <= 0) p.alive = false;
    }
    if (this.projectiles.some((p) => !p.alive)) this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  beeTarget(p) {
    const tw = p.src;
    const range = tw.s.range + 2;
    let best = null, bd = Infinity;
    this.grid.each(p.x, p.z, 6, (b) => {
      if (!b.alive || b.hidden || p.hits.includes(b.id)) return;
      if ((b.x - tw.x) ** 2 + (b.z - tw.z) ** 2 > range * range) return;
      const d = (b.x - p.x) ** 2 + (b.z - p.z) ** 2;
      if (d < bd) { bd = d; best = b; }
    });
    if (!best) best = this.target(tw, range);
    return best;
  }

  /** A projectile's swept hit test against balloons, on the ground plane */
  collide(p, pr) {
    const ax = p.px, az = p.pz, bx = p.x, bz = p.z;
    const sx = bx - ax, sz = bz - az;
    const len2 = sx * sx + sz * sz || 1e-6;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const reach = Math.sqrt(len2) / 2 + 2.5;
    const found = [];
    this.grid.each(mx, mz, reach, (b) => {
      if (!b.alive || b.hidden || p.hits.includes(b.id)) return;
      const u = Math.max(0, Math.min(1, ((b.x - ax) * sx + (b.z - az) * sz) / len2));
      const cx = ax + sx * u - b.x, cz = az + sz * u - b.z;
      const rr = b.r + pr;
      if (cx * cx + cz * cz <= rr * rr) found.push([u, b]);
    });
    if (!found.length) return;
    found.sort((a, b) => a[0] - b[0]);
    const s = p.src.s;
    for (const [, b] of found) {
      if (p.pierce <= 0) break;
      p.hits.push(b.id);
      p.pierce--;
      if (s.strip && b.foil) b.stripped = true;
      let dmg = p.dmg;
      if (s.crit && this.rng.next() < s.crit) dmg *= s.critMult;
      this.damage(b, dmg, p.dtype, p.src);
      if (p.src.kindle) this.ignite(b, 3, 3, p.src);
      if (s.knock && b.alive && !b.giant) b.dist = Math.max(0, b.dist - s.knock);
      if (s.drag && b.alive && b.giant) b.dist = Math.max(0, b.dist - (b.boss ? 2 : s.drag) * 0.25);
      this.emit({ e: 'hit', kind: p.kind, x: b.x, y: b.y, z: b.z });
    }
    if (p.pierce <= 0) p.alive = false;
  }

  explode(p, x, y, z) {
    const s = p.src.s;
    this.blast(p.src, x, y, z, s.splash, p.dmg, s.pierce, p.dtype, s.stun);
    if (s.burn) {
      this.grid.each(x, z, s.splash, (b) => { if ((b.x - x) ** 2 + (b.z - z) ** 2 <= s.splash * s.splash) this.ignite(b, s.burn.dps, s.burn.dur, p.src); });
    }
    if (s.cluster) {
      for (let i = 0; i < s.cluster; i++) {
        const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(1, 3);
        const cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r;
        this.blast(p.src, cx, y, cz, 1.3, s.clusterDmg, 8, p.dtype, 0);
        if (s.burn) this.grid.each(cx, cz, 1.3, (b) => { if ((b.x - cx) ** 2 + (b.z - cz) ** 2 <= 1.69) this.ignite(b, s.burn.dps, s.burn.dur, p.src); });
      }
    }
  }

  blast(src, x, y, z, r, dmg, maxHits, dtype, stun) {
    const r2 = r * r;
    const list = [];
    this.grid.each(x, z, r, (b) => {
      if (!b.alive || b.hidden) return;
      const d = (b.x - x) ** 2 + (b.z - z) ** 2;
      if (d <= r2 + b.r * b.r) list.push([d, b]);
    });
    list.sort((a, b) => a[0] - b[0]);
    for (const [, b] of list.slice(0, maxHits ?? 99)) {
      this.damage(b, dmg, dtype, src);
      if (stun && b.alive && !b.giant) b.stunUntil = Math.max(b.stunUntil, this.time + stun);
      if (src?.kindle) this.ignite(b, 3, 3, src);
    }
    this.emit({ e: 'boom', x, y, z, r, dtype });
  }

  patchStep() {
    if (!this.patches.length) return;
    const t = this.time;
    for (const f of this.patches) {
      if (f.until <= t) continue;
      this.grid.each(f.x, f.z, f.r, (b) => {
        if (b.alive && !b.hidden && (b.x - f.x) ** 2 + (b.z - f.z) ** 2 <= f.r * f.r) this.damage(b, f.dps * DT, 'fire', f.src);
      });
    }
    this.patches = this.patches.filter((f) => f.until > t);
  }

  statusStep() {
    const t = this.time;
    for (const b of this.balloons) {
      if (!b.alive) continue;
      if (b.burnUntil > t) this.damage(b, b.burnDps * DT, 'fire', b.burnSrc);
      if (b.patch && b.alive && t - b.lastHit > 2 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + DT * b.hpScale);
      if (b.boss && b.alive) this.bossStep(b);
    }
  }

  bossStep(b) {
    const B = b.boss;
    if (B.kind === 'cinder' && this.time >= B.emberAt) {
      B.emberAt = this.time + 7;
      const hit = [];
      for (const t of this.towers) {
        if ((t.x - b.x) ** 2 + (t.z - b.z) ** 2 <= 16) { t.disabledUntil = this.time + 2; hit.push(t.id); }
      }
      this.emit({ e: 'embers', x: b.x, y: b.y, z: b.z, towers: hit });
    }
  }

  // ---------------------------------------------------------------- the hero

  giveXp(n) {
    const h = this.hero;
    if (!h) return;
    h.xp += n;
    const lvl = heroLevelOf(h.xp);
    if (lvl > h.level) {
      h.level = lvl;
      h.base = heroStats(this.heroId, lvl);
      this.emit({ e: 'heroLevel', level: lvl, x: h.x, y: h.y, z: h.z });
    }
  }

  heroStep() {
    const h = this.hero;
    if (!h?.moving) return;
    const m = h.moving;
    if (this.time >= m.end) {
      h.x = m.x; h.y = m.y; h.z = m.z;
      h.vis = visibleStretches(this.terrain, this.tracks, h.x, h.y, h.z);
      h.heightBonus = this.heightBonus(h.x, h.y, h.z);
      h.moving = null;
    }
  }

  useAbility(i) {
    const h = this.hero;
    if (!h?.placed) return no('place your hero first');
    const a = HEROES[this.heroId].abilities[i];
    if (!a) return no('no such ability');
    if (h.level < a.level) return no(`needs level ${a.level}`);
    if (this.time < h.abilityReady[i]) return no('not ready');
    if (this.phase !== 'wave') return no('only during a round');
    h.abilityReady[i] = this.time + a.cd;
    const t = this.time;
    const all = this.balloons.filter((b) => b.alive && !b.hidden);
    const near = (r) => all.filter((b) => (b.x - h.x) ** 2 + (b.z - h.z) ** 2 <= r * r);
    const strongest = (n) => all.slice().sort((a2, b) => (b.boss ? 1e9 : 0) + b.hp - ((a2.boss ? 1e9 : 0) + a2.hp)).slice(0, n);
    const first = (n) => all.slice().sort((a2, b) => (this.tracks[a2.path].length - a2.dist) - (this.tracks[b.path].length - b.dist)).slice(0, n);
    const fx = { s: { ...h.s, pierce: 3, dmg: 2 }, kind: 'hero', heroId: this.heroId };
    switch (a.fx) {
      case 'storm':
        for (let k = 0; k < 40; k++) this.shoot(Object.assign(fx, { x: h.x, y: h.y, z: h.z }), 'quill', h.x, h.y + 1.2, h.z, (k / 40) * Math.PI * 2, 30, 10 / 30, h.y + 1.6);
        break;
      case 'eyes': this.effects.eyes = t + a.dur; break;
      case 'thousand': for (const b of near(14)) this.damage(b, 25, 'sharp', h); break;
      case 'gust':
        for (const b of near(10)) if (!b.boss) b.dist = Math.max(0, b.dist - (b.giant ? 3 : 8));
        break;
      case 'tailwind': this.effects.tailwind = t + a.dur; break;
      case 'cyclone': this.effects.cyclone = t + a.dur; break;
      case 'firework':
        for (const b of first(3)) this.blast(h, b.x, b.y, b.z, 3, 20, 40, 'fire', 0);
        break;
      case 'kindle': this.effects.kindle = t + a.dur; break;
      case 'phoenix': for (const b of all) { this.damage(b, 60, 'fire', h); this.ignite(b, 4, 3, h); } break;
      case 'static': this.effects.static = t + a.dur; this.effects.staticAt = { x: h.x, z: h.z }; break;
      case 'overload':
        for (const b of all) if (b.giant) { b.stunUntil = t + (b.boss ? 1 : 2); this.damage(b, 50, 'shock', h); }
        break;
      case 'net': for (const b of strongest(30)) this.damage(b, 200, 'shock', h); break;
      case 'star': { const [b] = strongest(1); if (b) this.damage(b, 150, 'shock', h); break; }
      case 'constellation': this.effects.constellation = t + a.dur; break;
      case 'starfall': {
        const [top] = strongest(1);
        if (top) this.damage(top, 2000, 'shock', h);
        for (const b of strongest(31).slice(1)) this.damage(b, 50, 'shock', h);
        break;
      }
    }
    this.emit({ e: 'ability', i, fx: a.fx, x: h.x, y: h.y, z: h.z });
    return { ok: true };
  }

  // ---------------------------------------------------------------- views of the state

  emit(e) { if (this.wantEvents) this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }

  /** What a player sees: for the strategies and the test hooks */
  observe() {
    return {
      map: this.map.id, difficulty: this.difficulty, round: this.round, rounds: this.rounds, phase: this.phase, cash: this.cash,
      lives: this.lives, time: this.time, unlocked: this.unlocked, freeplay: this.freeplay,
      mapBoss: this.map.boss, // told at the start of the battle
      towers: this.towers.map((t) => ({ id: t.id, kind: t.kind, x: t.x, z: t.z, y: t.y, level: t.level, branch: t.branch, mode: t.mode, spent: t.spent, pops: t.pops })),
      hero: this.hero ? { x: this.hero.x, z: this.hero.z, level: this.hero.level, xp: this.hero.xp, ready: this.hero.abilityReady.map((r) => Math.max(0, r - this.time)), moving: !!this.hero.moving } : null,
      heroId: this.heroId,
      balloons: this.balloons.length,
      boss: this.boss ? { kind: this.boss.boss.kind, hp: this.boss.hp, maxHp: this.boss.maxHp, phase: this.boss.boss.phase, shell: this.boss.boss.shell } : null,
      next: this.phase === 'build' ? this.preview() : null
    };
  }

  /** A hash of the state, for tests and replays */
  hash() {
    const parts = [this.tick, this.cash.toFixed(3), this.lives, this.round, this.phase, this.rng.s];
    for (const t of this.towers) parts.push(t.id, t.kind, t.x, t.z, t.level, t.branch, t.mode, t.pops);
    for (const b of this.balloons) parts.push(b.id, b.type, b.hp.toFixed(3), b.dist.toFixed(3));
    if (this.hero) parts.push(this.hero.x, this.hero.z, this.hero.xp);
    return hash32(parts.join('|'));
  }

  // ---------------------------------------------------------------- snapshots (between rounds)

  snapshot() {
    if (this.phase !== 'build') return null;
    const h = this.hero;
    return {
      v: SNAPSHOT_VERSION, map: this.map.id, difficulty: this.difficulty, heroId: this.heroId, seed: this.seed, rng: this.rng.s,
      tick: this.tick, cash: this.cash, lives: this.lives, round: this.round, freeplay: this.freeplay, nextId: this.nextId,
      unlocked: this.unlocked, seen: [...this.seen], stats: JSON.parse(JSON.stringify(this.stats)),
      towers: this.towers.map((t) => ({ id: t.id, kind: t.kind, x: t.x, z: t.z, level: t.level, branch: t.branch, mode: t.mode, spent: t.spent, pops: t.pops, damage: t.damage })),
      hero: h ? { x: h.moving ? h.moving.x : h.x, z: h.moving ? h.moving.z : h.z, xp: h.xp, mode: h.mode, ready: h.abilityReady.map((r) => r - this.time), move: h.moveReady - this.time, pops: h.pops, damage: h.damage } : null
    };
  }

  /** A battle from a snapshot, or null if it can't be read */
  static restore(snap, map, opts = {}) {
    if (!snap || snap.v !== SNAPSHOT_VERSION || snap.map !== map.id) return null;
    try {
      const b = new Battle({ map, difficulty: snap.difficulty, hero: snap.heroId, seed: snap.seed, unlocked: snap.unlocked, ...opts });
      b.rng.s = snap.rng | 0;
      b.tick = snap.tick;
      b.time = b.tick * DT;
      b.cash = snap.cash;
      b.lives = snap.lives;
      b.round = snap.round;
      b.freeplay = !!snap.freeplay;
      b.nextId = snap.nextId;
      b.seen = new Set(snap.seen);
      b.stats = snap.stats;
      for (const s of snap.towers) {
        const t = b.makeTower(s.kind, s.x, s.z, s.id);
        Object.assign(t, { level: s.level, branch: s.branch, mode: s.mode, spent: s.spent, pops: s.pops, damage: s.damage ?? 0 });
        t.base = statsOf(t.kind, t.level, t.branch);
        t.s = { ...t.base };
        b.towers.push(t);
      }
      if (snap.hero) {
        const saveTime = b.time;
        b.placeHero(snap.hero.x, snap.hero.z);
        const h = b.hero;
        if (h) {
          h.xp = 0;
          b.giveXp(snap.hero.xp);
          h.mode = snap.hero.mode;
          h.abilityReady = snap.hero.ready.map((r) => saveTime + r);
          h.moveReady = saveTime + snap.hero.move;
          h.pops = snap.hero.pops;
          h.damage = snap.hero.damage ?? 0;
        }
      }
      b.events.length = 0;
      return b;
    } catch (e) {
      console.warn('restore', e);
      return null;
    }
  }

  // ---------------------------------------------------------------- for the strategies: good places to build

  /**
   * Spots a tower could stand (every unit), each with how much path it covers within its range (`cover`, path units it can see). The
   * cover counts the path without line of sight, then `top` of them are checked against the terrain.
   */
  spots(kind, { range = null, top = 40 } = {}) {
    const def = kind === 'hero' ? null : TOWERS[kind];
    // a tower with no reach of its own (the Coin Mill, the Lantern's aura) still wants to be near the path: scored as if it reached 6
    const r = range ?? ((def ? statsOf(kind, 1).range : heroStats(this.heroId, 1).range) || 6);
    const key = `${kind}:${r}`;
    this.spotCache ??= new Map();
    let list = this.spotCache.get(key);
    if (!list) {
      list = [];
      const W = this.terrain.W / 2 - 1, D = this.terrain.D / 2 - 1;
      for (let x = -W; x <= W; x += 1) {
        for (let z = -D; z <= D; z += 1) {
          if (this.terrain.whyNot(x, z, def?.foot ?? 0.8)) continue;
          let cover = 0, prog = 0;
          for (const tr of this.tracks) {
            for (let s = 0; s < tr.n; s += 2) {
              if ((tr.xs[s] - x) ** 2 + (tr.zs[s] - z) ** 2 <= r * r) { cover += 0.5; prog += s / tr.n; }
            }
          }
          if (cover > 0) list.push({ x, z, cover, prog: prog / Math.max(1, cover * 2) });
        }
      }
      list.sort((a, b) => b.cover - a.cover);
      // line of sight for the best of them
      for (const sp of list.slice(0, top * 3)) {
        const y = this.terrain.heightAt(sp.x, sp.z);
        const vis = visibleStretches(this.terrain, this.tracks, sp.x, y, sp.z, r * 1.2);
        let seen = 0;
        vis.forEach((v, pi) => {
          const tr = this.tracks[pi];
          for (const [a, b] of v.low) {
            for (let d = Math.max(0, a); d < Math.min(tr.length, b); d += 0.5) {
              const s = tr.index(d);
              if ((tr.xs[s] - sp.x) ** 2 + (tr.zs[s] - sp.z) ** 2 <= r * r) seen += 0.5;
            }
          }
        });
        sp.cover = seen;
        sp.checked = true;
      }
      list = list.filter((s) => s.checked).sort((a, b) => b.cover - a.cover);
      this.spotCache.set(key, list);
    }
    return list.filter((s) => !this.whyNotAt(kind, s.x, s.z)).slice(0, top);
  }
}

function no(reason) { return { ok: false, reason }; }

/** Plays a command log onto a fresh battle (the same seed): for replays and tests */
export function replay(opts, log, untilTick = Infinity) {
  const b = new Battle(opts);
  let i = 0;
  while (b.tick < untilTick && b.phase !== 'won' && b.phase !== 'lost') {
    while (i < log.length && log[i].tick <= b.tick) b.cmd(log[i++].c);
    if (b.phase === 'build' && i >= log.length) break;
    b.step();
  }
  return b;
}

export { LOW, HIGH, HERO_XP };
