// Touch, mouse and keys in battle (ai/plan_0.md, "The battle screen"): drag a tower from the tray onto the map (on a touch screen the
// ghost rides 60 px above the finger, and ✓/✕ confirm), or tap it in the tray and then tap the map; tap a tower to select it; pinch or
// wheel to zoom, drag to pan, right-drag or Q/E to turn. Keys: 1–0 towers, Space start or speed, F speed, U upgrade, S sell, T
// targeting, Esc cancel or pause, R reset the view.
import { MeshToonMaterial } from 'three';
import { makeTower } from '../render/towers.js';
import { TOWER_SCALE, HERO_SCALE } from './view.js';
import { makeHero } from '../render/heroes.js';
import { getToonRamp } from '../render/materials.js';
import { TOWERS, TOWER_ORDER, nextUpgrades } from '../content/towers.js';
import { heroStats } from '../content/heroes.js';

const RAISE = 60; // px the ghost rides above a finger
const ghostMat = new MeshToonMaterial({ vertexColors: true, gradientMap: getToonRamp(), transparent: true, opacity: 0.75 });

export class Input {
  constructor({ stage, view, battle, hud, ctl, settings }) {
    this.stage = stage; this.view = view; this.battle = battle; this.hud = hud; this.ctl = ctl; this.settings = settings;
    this.canvas = stage.canvas;
    this.pointers = new Map();
    this.placing = null; // { kind, x, z, ok, why, confirm }
    this.drag = null;
    this.listeners = [];
    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.listeners.push([el, ev, fn, opt]); };
    on(this.canvas, 'pointerdown', (e) => this.down(e));
    on(window, 'pointermove', (e) => this.move(e), { passive: false });
    on(window, 'pointerup', (e) => this.up(e));
    on(window, 'pointercancel', (e) => this.up(e, true));
    on(this.canvas, 'wheel', (e) => { e.preventDefault(); this.view.rig.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    on(this.canvas, 'contextmenu', (e) => e.preventDefault());
    on(window, 'keydown', (e) => this.key(e));
  }

  dispose() {
    for (const [el, ev, fn, opt] of this.listeners) el.removeEventListener(ev, fn, opt);
    this.cancelPlace();
  }

  // ---------------------------------------------------------------- the ground under a screen point

  ground(x, y) {
    const r = this.view.rig.ray(x, y);
    const t = this.battle.terrain;
    const o = r.origin, d = r.direction;
    let prev = 0;
    for (let s = 0.5; s < 400; s += 0.5) {
      const px = o.x + d.x * s, pz = o.z + d.z * s, py = o.y + d.y * s;
      if (py <= t.heightAt(px, pz)) {
        let lo = prev, hi = s;
        for (let i = 0; i < 10; i++) {
          const m = (lo + hi) / 2;
          if (o.y + d.y * m <= t.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m;
        }
        const x2 = o.x + d.x * hi, z2 = o.z + d.z * hi;
        return { x: x2, y: t.heightAt(x2, z2), z: z2 };
      }
      prev = s;
      if (py < -10) break;
    }
    return null;
  }

  /** The tower (or 'hero') under a screen point, by screen distance to its middle */
  pick(x, y) {
    const b = this.battle;
    let best = null, bd = (this.lastPointerType === 'mouse' ? 26 : 40) ** 2;
    const test = (id, tw) => {
      for (const hy of [0.4, 1.2]) {
        const s = this.stage.screenOf(tw.x, tw.y + hy, tw.z);
        if (!s) continue;
        const d = (s.x - x) ** 2 + (s.y - y) ** 2;
        if (d < bd) { bd = d; best = id; }
      }
    };
    for (const tw of b.towers) test(tw.id, tw);
    if (b.hero) test('hero', b.hero);
    return best;
  }

  // ---------------------------------------------------------------- placing

  /** From the tray: start placing a tower kind (or the hero), dragging if the pointer stays down */
  trayDown(kind, e) {
    e.preventDefault();
    this.lastPointerType = e.pointerType;
    if (this.placing?.kind === kind && !this.placing.confirm) { this.cancelPlace(); return; }
    if (kind !== 'hero' && kind !== 'move' && this.battle.cash < this.battle.price(TOWERS[kind].cost)) {
      this.ctl.say('Not enough cash');
      // it can still scroll the tray
      if (e.pointerType !== 'mouse') this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, fromTray: true, touch: true, noPlace: true };
      return;
    }
    this.startPlace(kind);
    this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, fromTray: true, touch: e.pointerType !== 'mouse' };
  }

  startPlace(kind) {
    this.cancelPlace();
    this.ctl.select(null);
    this.placing = { kind, x: 0, z: 0, ok: false, why: null, shown: false, confirm: false };
    let model;
    if (kind === 'hero' || kind === 'move') model = makeHero(this.battle.heroId, { outline: false, scale: HERO_SCALE });
    else { model = makeTower(kind, 1, null, { outline: false }); model.group.scale.setScalar(TOWER_SCALE); }
    model.group.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
    model.group.visible = false;
    this.ghost = model;
    this.view.scene.add(model.group);
    this.view.ghost = model;
  }

  /** Moves the ghost to a screen point */
  aim(x, y) {
    const p = this.placing;
    if (!p) return;
    const g = this.ground(x, y);
    if (!g) { this.ghost.group.visible = false; p.shown = false; this.view.fx.hideRange(); return; }
    p.x = Math.round(g.x * 2) / 2; p.z = Math.round(g.z * 2) / 2;
    const b = this.battle;
    const kind = p.kind === 'move' ? 'hero' : p.kind;
    p.why = b.whyNotAt(kind, p.x, p.z, p.kind === 'move' ? b.hero : null);
    p.ok = !p.why;
    const gy = b.terrain.heightAt(p.x, p.z);
    this.ghost.group.position.set(p.x, gy, p.z);
    this.ghost.group.visible = true;
    p.shown = true;
    ghostMat.color.set(p.ok ? '#ffffff' : '#ff6b6b');
    const range = kind === 'hero' ? heroStats(b.heroId, b.hero?.level ?? 1).range : TOWERS[kind].base.range;
    this.view.fx.showRange(p.x, gy, p.z, (range || 0) * (1 + b.heightBonus(p.x, gy, p.z)), p.ok, TOWERS[kind]?.base.aura ?? 0);
  }

  commitPlace() {
    const p = this.placing;
    if (!p || !p.shown) return;
    if (!p.ok) { this.ctl.say(p.why ?? "Can't build there"); return; }
    const r = p.kind === 'hero' || p.kind === 'move' ? this.ctl.placeHero(p.x, p.z) : this.ctl.place(p.kind, p.x, p.z);
    if (r?.ok) {
      const kind = p.kind;
      this.cancelPlace();
      // Shift (or a held mouse) keeps placing the same kind
      if (this.shift && kind !== 'hero' && kind !== 'move' && this.battle.cash >= this.battle.price(TOWERS[kind].cost)) this.startPlace(kind);
    }
  }

  cancelPlace() {
    if (this.ghost) { this.view.scene.remove(this.ghost.group); this.ghost = null; }
    this.view.ghost = null;
    this.placing = null;
    this.drag = null;
    this.hud.hideConfirm();
    this.view.fx.hideRange();
  }

  showConfirm() {
    const p = this.placing;
    const s = this.stage.screenOf(p.x, this.battle.terrain.heightAt(p.x, p.z), p.z);
    if (s) this.hud.showConfirm(s.x, s.y, p.ok);
    p.confirm = true;
  }

  // ---------------------------------------------------------------- pointers

  overTray(x, y) {
    const r = this.hud.tray.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  down(e) {
    this.lastPointerType = e.pointerType;
    this.canvas.focus({ preventScroll: true });
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, t: performance.now(), moved: false });
    if (this.pointers.size === 2) { this.pinch = this.pinchState(); return; }
    const p = this.placing;
    if (p) {
      // with a ghost waiting for ✓, a touch on it drags it; elsewhere it moves there
      this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, fromTray: false, touch: e.pointerType !== 'mouse' };
      if (e.pointerType !== 'mouse') { this.hud.hideConfirm(); this.aim(e.clientX, e.clientY - RAISE); }
    }
  }

  pinchState() {
    const [a, b] = [...this.pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  move(e) {
    this.lastPointerType = e.pointerType;
    const pt = this.pointers.get(e.pointerId);
    const d = this.drag;
    // a finger on the tray: along a tray that scrolls, it scrolls the tray; any other way, it drags the tower out
    if (d?.fromTray && d.touch && d.id === e.pointerId && d.mode !== 'place') {
      if (!d.mode) {
        const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
        if (Math.hypot(dx, dy) < 10) return;
        const t = this.hud.tray;
        const alongX = t.scrollWidth > t.clientWidth + 2 && Math.abs(dx) > Math.abs(dy) * 1.2;
        const alongY = t.scrollHeight > t.clientHeight + 2 && Math.abs(dy) > Math.abs(dx) * 1.2;
        d.mode = alongX || alongY ? 'scroll' : d.noPlace ? 'none' : 'place';
        d.lx = e.clientX; d.ly = e.clientY;
        if (d.mode === 'scroll' && this.placing) { this.ghost.group.visible = false; this.placing.shown = false; this.view.fx.hideRange(); }
      }
      if (d.mode === 'scroll') {
        this.hud.tray.scrollLeft -= e.clientX - d.lx; this.hud.tray.scrollTop -= e.clientY - d.ly;
        d.lx = e.clientX; d.ly = e.clientY;
      }
      if (d.mode !== 'place') return;
    }
    // placing: the ghost follows
    if (this.placing && (d?.id === e.pointerId || (!d && e.pointerType === 'mouse' && e.target === this.canvas))) {
      if (d && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true;
      if (d?.fromTray && this.overTray(e.clientX, e.clientY)) { this.ghost.group.visible = false; this.placing.shown = false; this.view.fx.hideRange(); return; }
      const raise = d?.touch ? RAISE : 0;
      this.aim(e.clientX, e.clientY - raise);
      if (pt) { pt.x = e.clientX; pt.y = e.clientY; pt.moved = true; }
      return;
    }
    if (!pt) return;
    const dx = e.clientX - pt.x, dy = e.clientY - pt.y;
    pt.x = e.clientX; pt.y = e.clientY;
    if (Math.hypot(pt.x - pt.sx, pt.y - pt.sy) > 8) pt.moved = true;
    const rig = this.view.rig;
    if (this.pointers.size === 2 && this.pinch) {
      const now = this.pinchState();
      if (this.pinch.d > 10) rig.zoomAt(now.d / this.pinch.d, now.mx, now.my);
      rig.panBy(now.mx - this.pinch.mx, now.my - this.pinch.my);
      this.pinch = now;
      return;
    }
    if (!pt.moved) return;
    if (pt.button === 2 || (e.buttons & 2)) rig.turnBy(-dx * 0.005);
    else rig.panBy(dx, dy);
  }

  up(e, cancelled = false) {
    const pt = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const d = this.drag;
    if (d?.noPlace && d.id === e.pointerId) { this.drag = null; return; }
    if (this.placing && d?.id === e.pointerId) {
      this.drag = null;
      if (cancelled) return;
      if (d.mode === 'scroll') { this.cancelPlace(); return; }
      if (d.fromTray && this.overTray(e.clientX, e.clientY)) {
        // a tap on the tray: armed; the next tap (or the mouse) picks the spot
        if (!d.moved) this.ctl.say(this.lastPointerType === 'mouse' ? 'Click the map to build' : 'Tap the map to build', 1400);
        else this.cancelPlace();
        return;
      }
      if (!this.placing.shown) return;
      if (!d.touch || this.settings.placeOnRelease) this.commitPlace();
      else this.showConfirm();
      return;
    }
    if (cancelled || !pt || pt.moved || this.pinch) return;
    // a tap
    if (this.placing) {
      if (e.pointerType === 'mouse') { this.aim(e.clientX, e.clientY); this.commitPlace(); }
      else { this.aim(e.clientX, e.clientY - RAISE); this.showConfirm(); }
      return;
    }
    if (e.target !== this.canvas) return;
    this.ctl.select(this.pick(e.clientX, e.clientY));
  }

  // ---------------------------------------------------------------- keys

  key(e) {
    if (e.target?.closest?.('input, select, textarea')) return;
    if (this.ctl.paused) { if (e.key === 'Escape' || e.key === 'p') { this.ctl.resume(); e.preventDefault(); } return; }
    this.shift = e.shiftKey;
    const b = this.battle;
    const k = e.key;
    if (/^[0-9]$/.test(k)) {
      const kinds = TOWER_ORDER.filter((t) => b.unlocked.includes(t));
      const kind = kinds[(Number(k) + 9) % 10];
      if (kind) {
        if (b.cash < b.price(TOWERS[kind].cost)) this.ctl.say('Not enough cash');
        else { this.lastPointerType = 'mouse'; this.startPlace(kind); }
      }
      e.preventDefault();
      return;
    }
    const sel = this.ctl.selected;
    switch (k) {
      case ' ': e.preventDefault(); this.ctl.startOrSpeed(); break;
      case 'f': case 'F': this.ctl.speed(); break;
      case 'Escape':
        if (this.placing) this.cancelPlace();
        else if (sel != null) this.ctl.select(null);
        else this.ctl.pause();
        break;
      case 'h': case 'H': if (b.heroId && !b.hero) { this.lastPointerType = 'mouse'; this.startPlace('hero'); } break;
      case 'u': case 'U': {
        if (sel == null || sel === 'hero') break;
        const t = b.towers.find((x) => x.id === sel);
        const ups = t ? nextUpgrades(t.kind, t.level, t.branch) : [];
        if (ups.length === 1) this.ctl.upgrade(sel, ups[0].branch);
        break;
      }
      case 's': case 'S': if (sel != null && sel !== 'hero') this.ctl.sell(sel); break;
      case 't': case 'T': if (sel != null) this.ctl.cycleTarget(sel); break;
      case 'q': case 'Q': this.view.rig.turnBy(-0.26); break;
      case 'e': case 'E': this.view.rig.turnBy(0.26); break;
      case 'r': case 'R': this.view.rig.resetView(); break;
      case '+': case '=': this.view.rig.zoomAt(1.25, window.innerWidth / 2, window.innerHeight / 2); break;
      case '-': case '_': this.view.rig.zoomAt(0.8, window.innerWidth / 2, window.innerHeight / 2); break;
    }
  }
}

