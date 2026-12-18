// The battle's 3D world (ai/plan_0.md, Part 3): the map, the towers and the hero, the Drift, shots and effects, drawn from the sim's
// state each frame with positions interpolated between its steps. Sim events (pops, blasts, zaps) become effects here.
import { Scene, Group, Mesh, Color } from 'three';
import { CameraRig } from '../render/camera.js';
import { makeSky, Clouds, makeLights, makeFog } from '../render/sky.js';
import { MapView } from '../render/terrain.js';
import { makeTower } from '../render/towers.js';
import { makeHero } from '../render/heroes.js';
import { BalloonView } from '../render/balloons.js';
import { FxView } from '../render/fx.js';
import { Builder } from '../render/kit.js';
import { glow } from '../render/materials.js';
import { BALLOONS } from '../content/balloons.js';
import { BOSSES } from '../content/bosses.js';

const POP_COLORS = ['#ffffff', '#ffe08a'];
// models are drawn a little larger than their footprints, so they read on a phone
export const TOWER_SCALE = 1.3, HERO_SCALE = 1.5;

export class BattleView {
  constructor(stage, world, battle) {
    this.stage = stage;
    this.world = world;
    this.battle = battle;
    this.tier = stage.tier;
    this.scene = new Scene();
    this.rig = new CameraRig();
    this.camera = this.rig.camera;
    const pal = world.map.palette;
    this.scene.background = new Color(pal.skyBottom);
    this.scene.fog = makeFog(pal, 90, 260);
    this.scene.add(makeSky(pal));
    this.lights = makeLights(pal, this.tier, 36);
    this.scene.add(this.lights.group);
    this.clouds = new Clouds(this.tier.clouds, { y: -14, spread: 150 });
    this.scene.add(this.clouds.group);
    this.mapView = new MapView(world, this.tier);
    this.scene.add(this.mapView.group);
    const W = world.terrain.W / 2, D = world.terrain.D / 2;
    let maxY = 3;
    for (const t of world.tracks) for (let i = 0; i < t.n; i += 8) maxY = Math.max(maxY, t.ys[i] + 2);
    this.rig.setBounds({ minX: -W, maxX: W, minZ: -D, maxZ: D, minY: -0.5, maxY });
    this.towerGroup = new Group();
    this.scene.add(this.towerGroup);
    this.towers = new Map();
    this.balloons = new BalloonView(this.tier);
    this.scene.add(this.balloons.group);
    this.fx = new FxView(this.tier, this.scene);
    this.scene.add(this.fx.group);
    this.hero = null;
    this.ghost = null;
    this.selected = null;
    this.alpha = 1;
    this.frozenMarks = new Map();
  }

  // ---------------------------------------------------------------- the stage's world interface

  resize(w, h) { this.rig.setViewport(w, h, this.insets ?? this.rig.insets); this.onResize?.(w, h); }
  setInsets(ins) { this.insets = ins; this.rig.setViewport(this.stage.width, this.stage.height, ins); }
  setTier(t) { this.tier = t; this.lights.setTier(t); }
  // at rest: the build phase with nothing moving, or paused under a card or the pause menu (the stage then draws at its idle rate)
  idle() { return (this.paused || this.battle.phase === 'build') && this.rig.settled && !this.ghost; }
  update(dt, t) { this.onFrame?.(dt, t); }

  // ---------------------------------------------------------------- per frame

  draw(dt, t, alpha) {
    const b = this.battle;
    this.alpha = alpha;
    this.rig.update(dt);
    this.clouds.update(dt);
    this.mapView.update(dt, t);
    // towers: build, rebuild on upgrade, remove on sale
    const live = new Set();
    for (const tw of b.towers) {
      live.add(tw.id);
      let v = this.towers.get(tw.id);
      if (!v || v.level !== tw.level || v.branch !== tw.branch) {
        if (v) this.towerGroup.remove(v.group);
        v = makeTower(tw.kind, tw.level, tw.branch, { outline: this.tier.outlines });
        v.group.position.set(tw.x, tw.y - 0.02, tw.z);
        v.group.scale.setScalar(TOWER_SCALE);
        this.towerGroup.add(v.group);
        this.towers.set(tw.id, v);
        this.mapView.clearTrees(tw.x, tw.z, tw.foot + 1.1);
      }
      v.update(dt, t, tw, b.time);
      this.frozenMark(tw, b.time);
      if (tw.s.attack === 'beam' && tw.beam?.alive && !tw.beam.hidden && tw.disabledUntil <= b.time) {
        const tgt = tw.beam;
        const heat = tw.s.ramp ? Math.min(1, tw.beamTime / tw.s.rampTime) : 0.2;
        const x = tgt.px + (tgt.x - tgt.px) * alpha, y = tgt.py + (tgt.y - tgt.py) * alpha, z = tgt.pz + (tgt.z - tgt.pz) * alpha;
        this.fx.beam(tw.id, [tw.x + Math.sin(tw.aim) * 0.6, tw.y + 1.6, tw.z + Math.cos(tw.aim) * 0.6], [x, y, z], heat);
      }
    }
    for (const [id, v] of this.towers) if (!live.has(id)) { this.towerGroup.remove(v.group); this.towers.delete(id); this.frozenMark({ id, disabledUntil: 0 }, 0); }
    // the hero
    const h = b.hero;
    if (h && !this.hero) {
      this.hero = makeHero(h.heroId, { outline: this.tier.outlines, scale: HERO_SCALE });
      this.towerGroup.add(this.hero.group);
      this.mapView.clearTrees(h.x, h.z, 1.6);
    }
    if (h && this.hero) {
      let x = h.x, y = h.y, z = h.z;
      if (h.moving) {
        const m = h.moving, u = Math.min(1, (b.time - m.start) / (m.end - m.start));
        x = m.fx + (m.x - m.fx) * u; z = m.fz + (m.z - m.fz) * u;
        y = m.fy + (m.y - m.fy) * u + Math.sin(u * Math.PI) * 2.5;
        this.hero.group.rotation.y = Math.atan2(m.x - m.fx, m.z - m.fz);
        if (u > 0.95) this.mapView.clearTrees(m.x, m.z, 1.6);
      } else {
        let d = h.aim - this.hero.group.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.hero.group.rotation.y += d * Math.min(1, dt * 10);
      }
      this.hero.group.position.set(x, y, z);
      this.hero.update(dt, t, { attack: h.fired >= 0 ? b.time - h.fired : null, moving: !!h.moving });
    }
    this.balloons.update(b.balloons, alpha, b.time, t);
    this.fx.updateProjectiles(b.projectiles, alpha);
    this.fx.update(dt);
    // the selection's range
    if (this.ghost) { /* the input draws the ghost's ring */ } else if (this.selected) {
      const s = this.selected === 'hero' ? b.hero : b.towers.find((x) => x.id === this.selected);
      if (s) this.fx.showRange(s.x, s.y, s.z, s.s.range || 0, true, s.s.aura || 0);
      else { this.selected = null; this.fx.hideRange(); }
    } else this.fx.hideRange();
  }

  frozenMark(tw, time) {
    const on = tw.disabledUntil > time;
    let m = this.frozenMarks.get(tw.id);
    if (on && !m) {
      m = new Mesh(new Builder().ico(1.1, { c: '#bfeaff' }, 1).build(), glow('#bfeaff', 0.4));
      m.position.set(tw.x, tw.y + 1.1, tw.z);
      this.scene.add(m);
      this.frozenMarks.set(tw.id, m);
    } else if (!on && m) {
      this.scene.remove(m);
      this.frozenMarks.delete(tw.id);
    }
  }

  // ---------------------------------------------------------------- events from the sim

  event(ev, audio) {
    const fx = this.fx;
    switch (ev.e) {
      case 'pop': {
        if (ev.boss) {
          fx.burst(ev.x, ev.y, ev.z, ['#ffd166', '#ff6f91', '#5fc7ff', '#7ed957', '#ffffff'], 160, { speed: 14, up: 6, life: 1.6, size: 2.2 });
          fx.ring(ev.x, ev.y - 2, ev.z, 12, '#ffd166', { life: 1.0 });
          this.rig.shake = 1.2;
          audio.pop(true); audio.boom();
          break;
        }
        const c = BALLOONS[ev.type]?.color ?? '#ffffff';
        fx.burst(ev.x, ev.y, ev.z, [c, c, ...POP_COLORS], ev.giant ? 40 : 7, { speed: ev.giant ? 8 : 4, life: ev.giant ? 0.9 : 0.45, size: ev.giant ? 1.6 : 0.9 });
        if (ev.giant) { fx.ring(ev.x, ev.y, ev.z, 3, c, { life: 0.5 }); this.rig.shake = Math.max(this.rig.shake, 0.4); }
        audio.pop(ev.giant);
        break;
      }
      case 'boom':
        fx.ring(ev.x, ev.y - 0.4, ev.z, ev.r, ev.dtype === 'fire' ? '#ff8a2a' : '#fff1c4', { life: 0.35 });
        fx.burst(ev.x, ev.y, ev.z, ev.dtype === 'fire' ? ['#ff8a2a', '#ffd166'] : ['#d8cbb8', '#9b8f80'], 6, { speed: 4, life: 0.4 });
        audio.boom();
        break;
      case 'zap':
        fx.arc(ev.from, ev.pts);
        audio.zap();
        break;
      case 'fire': {
        const tw = ev.id === 'hero' ? this.battle.hero : this.battle.towers.find((t) => t.id === ev.id);
        if (!tw) break;
        if (ev.kind === 'cone') {
          fx.cone(tw.x, tw.y + 1.3, tw.z, ev.aim, ev.cone, ev.range);
          audio.whoosh();
        } else if (ev.kind === 'blades') {
          /* the blades spin */
        } else audio.shot(ev.kind);
        break;
      }
      case 'flare': fx.patch(ev.x, ev.y, ev.z, ev.r, ev.dur); break;
      case 'leak':
        fx.ring(ev.x, ev.y, ev.z, 2, '#ff5d73', { life: 0.5 });
        for (const l of this.mapView.lighthouses) fx.ring(l.x, l.y + 0.3, l.z, 3, '#ff5d73', { life: 0.6 });
        audio.leak();
        if (ev.boss) this.rig.shake = 1.5;
        break;
      case 'shell':
        fx.burst(ev.x, ev.y, ev.z, ['#ffffff', '#bfeaff'], 60, { speed: 9, life: 1, size: 1.6 });
        audio.boom();
        break;
      case 'bossPhase':
        fx.ring(ev.x, ev.y - 1, ev.z, 8, BOSSES[ev.kind].color, { life: 0.8 });
        this.rig.shake = 0.8;
        audio.roar();
        break;
      case 'boss': audio.horn(); audio.roar(); break;
      case 'drop': fx.burst(ev.x, ev.y, ev.z, ['#ff9f5a', '#ffffff'], 10, { speed: 5 }); break;
      case 'embers':
        fx.burst(ev.x, ev.y, ev.z, ['#ff7a2a', '#ffd166'], 50, { speed: 7, up: 3, life: 0.9 });
        fx.ring(ev.x, ev.y - 3, ev.z, 5, '#ff7a2a', { life: 0.6 });
        break;
      case 'frozen': fx.ring(ev.x, ev.y + 0.2, ev.z, 2, '#bfeaff', { life: 0.6 }); break;
      case 'place': case 'upgrade':
        fx.ring(ev.x, ev.y + 0.1, ev.z, 2.2, '#ffffff', { life: 0.45 });
        fx.burst(ev.x, ev.y + 0.6, ev.z, ['#ffffff', '#ffd166'], ev.e === 'upgrade' ? 22 : 10, { speed: 4, up: 3, life: 0.6 });
        if (ev.e === 'upgrade') audio.upgrade(); else audio.place();
        break;
      case 'sell':
        fx.burst(ev.x, ev.y + 0.6, ev.z, ['#ffd166', '#c0861a'], 14, { speed: 5, up: 4, life: 0.7 });
        audio.coin();
        break;
      case 'hero': case 'heroMove':
        fx.ring(ev.x, ev.y + 0.1, ev.z, 2, '#ffd166', { life: 0.6 });
        audio.place();
        break;
      case 'heroLevel':
        fx.ring(ev.x, ev.y + 0.2, ev.z, 3, '#ffd166', { life: 0.8 });
        fx.burst(ev.x, ev.y + 1.5, ev.z, ['#ffd166', '#ffffff'], 30, { speed: 4, up: 4, life: 0.9 });
        audio.upgrade();
        break;
      case 'ability': this.abilityFx(ev, audio); break;
    }
  }

  abilityFx(ev, audio) {
    const fx = this.fx;
    const big = { life: 0.9, from: 0.1 };
    switch (ev.fx) {
      case 'storm': fx.ring(ev.x, ev.y + 1, ev.z, 10, '#f0e2c0', big); break;
      case 'thousand': fx.ring(ev.x, ev.y + 0.5, ev.z, 14, '#f0e2c0', big); fx.burst(ev.x, ev.y + 2, ev.z, ['#f0e2c0', '#ffffff'], 80, { speed: 14, life: 0.8 }); break;
      case 'gust': fx.ring(ev.x, ev.y + 0.5, ev.z, 10, '#eaf6ff', big); audio.whoosh(); break;
      case 'cyclone': case 'tailwind': case 'eyes': case 'kindle': case 'constellation':
        fx.ring(ev.x, ev.y + 0.3, ev.z, ev.fx === 'eyes' || ev.fx === 'kindle' ? 10 : 30, { cyclone: '#eaf6ff', tailwind: '#bfe6ff', eyes: '#ffe08a', kindle: '#ff8a2a', constellation: '#c9b7ff' }[ev.fx], big);
        audio.whoosh();
        break;
      case 'static': fx.ring(ev.x, ev.y + 0.3, ev.z, 9, '#9ad0ff', big); audio.zap(); break;
      case 'firework': case 'phoenix':
        for (const b of this.battle.balloons.slice(0, ev.fx === 'phoenix' ? 60 : 6)) fx.burst(b.x, b.y, b.z, ['#ff8a2a', '#ffd166', '#ff5d3a'], 6, { speed: 5, life: 0.6 });
        audio.boom();
        break;
      case 'overload': case 'net': case 'star': case 'starfall':
        for (const b of this.battle.balloons.filter((x) => x.alive).slice(0, 30)) fx.arc([b.x, b.y + 12, b.z], [[b.x, b.y, b.z]], ev.fx.startsWith('star') ? '#ffe26b' : '#bfe6ff');
        audio.zap();
        break;
    }
  }

  clearTransient() { this.fx.clear(); this.balloons.clear(); }

  /** Rebuilds the towers' models (after the graphics level changes) */
  rebuildTowers() {
    for (const v of this.towers.values()) this.towerGroup.remove(v.group);
    this.towers.clear();
    if (this.hero) { this.towerGroup.remove(this.hero.group); this.hero = null; }
  }
}

