// Boot (ai/plan_0.md, Part 1): probe the device and pick a graphics level, start the stage, draw the home island and its menu, and mark
// the page interactive. The battle is a separate chunk, fetched while the player looks at the menu.
import './shell/style.css';
import { probeDevice, chooseTier, stepTier, TIERS } from './render/quality.js';
import { Stage } from './render/stage.js';
import { HomeWorld } from './render/home.js';
import { UI } from './shell/ui.js';
import { Synth } from './audio/synth.js';
import { Saves, newProfile } from './save/profile.js';
import { buyHero } from './meta/progress.js';
import { mapById } from './content/maps/index.js';
import { DIFFICULTIES } from './content/economy.js';
import { HEROES } from './content/heroes.js';
import { installTestHooks } from './debug/testHooks.js';

const GAME = { ...__GAME__, version: __APP_VERSION__ };
const loadBattle = () => import('./battle/index.js');

class App {
  constructor() {
    this.game = GAME;
    this.saves = new Saves();
    this.profile = this.saves.loadProfile();
    this.settings = this.saves.loadSettings();
    this.audio = new Synth();
    this.ui = new UI({ audio: this.audio, game: GAME });
    this.battle = null;
  }

  async boot() {
    const ui = this.ui;
    ui.progress(15, 'Checking your device…');
    this.info = probeDevice();
    if (!this.info.webgl2) {
      ui.fatal(`<h2>WebGL 2 isn't available</h2><p>${GAME.title} draws in 3D with WebGL 2. Try a current Chrome, Edge, Firefox or Safari, or turn on hardware acceleration in your browser's settings.</p>`);
      return;
    }
    this.autoTier = chooseTier(this.info);
    const tier = this.settings.graphics !== 'auto' && TIERS[this.settings.graphics] ? this.settings.graphics : this.autoTier;
    ui.progress(35, 'Raising the islands…');
    try {
      this.stage = new Stage(document.getElementById('gl'), { tierName: tier, info: this.info });
    } catch (e) {
      ui.fatal(`<h2>3D couldn't start</h2><p>${String(e.message || e)}</p>`);
      return;
    }
    this.stage.onTierDrop = (why) => {
      if (this.settings.graphics !== 'auto' || this.stage.tierName === 'low') return;
      const next = stepTier(this.stage.tierName, -1);
      this.stage.setTier(next);
      this.battle?.setTier?.(next);
      ui.toast(`Graphics lowered to ${next} to keep things smooth (Settings to change).`);
    };
    this.stage.onContextLost = () => ui.toast('The graphics card reset; restoring…');
    this.applyAudio();
    ui.progress(70, 'Inflating balloons…');
    this.home = new HomeWorld(this.stage);
    this.home.showHero(this.profile.hero);
    this.stage.setWorld(this.home);
    this.stage.start();
    this.wire();
    this.showHome();
    ui.progress(100, 'Ready');
    // interactive: the home page is drawn and its buttons work
    requestAnimationFrame(() => {
      ui.hideLoading();
      window.__tti = performance.now();
      performance.mark?.('pop:interactive');
    });
    installTestHooks(this);
    // the battle chunk, while the player reads the menu
    const prefetch = () => loadBattle().then(() => { this.battleReady = true; }).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(prefetch, { timeout: 1500 }); else setTimeout(prefetch, 600);
    // a saved battle to come back to (?resume in the address opens it at once, for tests)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.battle?.autoPause?.(); });
  }

  applyAudio() {
    const s = this.settings;
    this.audio.setMuted(!s.sound);
    this.audio.setVolume(s.volume);
    this.audio.setMusic(s.music);
  }

  saveProfile() { this.saves.saveProfile(this.profile); }

  resumeInfo() {
    const b = this.saves.loadBattle();
    if (!b) return null;
    const map = mapById(b.map);
    if (!map) return null;
    return { ...b, mapName: map.name, diffName: DIFFICULTIES[b.difficulty]?.name ?? b.difficulty, round: b.snap.round };
  }

  showHome() {
    this.home.setFocus('home');
    this.home.showHero(this.profile.hero);
    this.ui.showHome({ profile: this.profile, resume: this.resumeInfo() });
  }

  wire() {
    const ui = this.ui;
    const s = () => ({ profile: this.profile });
    ui.on('play', () => ui.showMaps(s()));
    ui.on('heroes', () => { this.home.setFocus('hall'); ui.showHeroes(s()); });
    ui.on('heroPreview', (id) => this.home.showHero(id));
    ui.on('heroesClosed', () => { this.home.setFocus('home'); this.home.showHero(this.profile.hero); });
    ui.on('bring', (id) => { if (this.profile.heroes.includes(id)) { this.profile.hero = id; this.saveProfile(); this.refreshHome(); } });
    ui.on('buy', (id) => {
      const r = buyHero(this.profile, id);
      if (r.ok) { this.saveProfile(); this.audio.coin(); ui.toast(`${HEROES[id].name} joins you!`); this.refreshHome(); } else ui.toast(r.reason);
    });
    ui.on('towers', () => ui.showWorkshop(s()));
    ui.on('guide', () => ui.showGuide(s()));
    ui.on('settings', () => this.openSettings());
    ui.on('start', (mapId, difficulty) => this.startBattle({ mapId, difficulty }));
    ui.on('continue', () => {
      const b = this.saves.loadBattle();
      if (b) this.startBattle({ mapId: b.map, difficulty: b.difficulty, resume: b });
    });
  }

  /** Redraws the home menu under whatever's open (coins, hero) */
  refreshHome() {
    if (!this.battle) this.ui.refreshHome({ profile: this.profile, resume: this.resumeInfo() });
  }

  openSettings() {
    const info = { autoTier: this.autoTier, tier: this.stage.tierName, gpu: this.info.gpu.replace(/\s*\(.*?\)\s*/g, ' ').slice(0, 60) };
    this.ui.showSettings(this.settings, info, async (key, value) => {
      if (key === 'reset') {
        if (await this.ui.confirm('Reset all progress? Stars, coins, heroes and the saved battle will be lost.', 'Reset', 'Keep')) {
          this.saves.reset();
          this.profile = newProfile();
          this.saveProfile();
          this.ui.closeAll();
          if (this.battle) this.battle.quit(true); else this.showHome();
          this.ui.toast('Progress reset.');
        }
        return;
      }
      this.settings[key] = value;
      this.saves.saveSettings(this.settings);
      if (key === 'graphics') {
        const t = value === 'auto' ? this.autoTier : value;
        this.stage.setTier(t);
        this.battle?.setTier?.(t);
        this.ui.close('settings');
        this.openSettings();
      }
      if (['sound', 'volume', 'music'].includes(key)) this.applyAudio();
      this.battle?.settingsChanged?.(key, value);
    });
  }

  async startBattle({ mapId, difficulty, resume = null }) {
    const ui = this.ui;
    ui.closeAll();
    let mod;
    try {
      if (!this.battleReady) ui.toast('Loading the battle…', 1200);
      mod = await loadBattle();
    } catch (e) {
      ui.toast("The battle couldn't load. Check your connection and try again.");
      this.showHome();
      return;
    }
    this.audio.ensure();
    this.battle = mod.startBattle(this, { map: mapById(mapId), difficulty, hero: this.profile.hero, resume });
  }

  /** Called by the battle when it's over and the player goes home */
  battleEnded() {
    this.battle = null;
    this.stage.setWorld(this.home);
    this.showHome();
  }
}

const app = new App();
window.__app = app;
app.boot().catch((e) => {
  console.error(e);
  app.ui.fatal(`<h2>Something went wrong</h2><p>${String(e?.message || e)}</p>`);
});
