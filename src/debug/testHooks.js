// window.__game: what the scripted players and the checks read and do (ai/plan_0.md, "Checks"). Reading is free; the actions go
// through the same paths a tap does, so a script plays like a human.
export function installTestHooks(app) {
  window.__game = {
    version: app.game.version,
    tier: () => app.stage?.tierName,
    tti: () => window.__tti,
    fps: () => (app.stage ? 1000 / app.stage.governor.ema : 0),
    info: () => app.info,
    profile: () => JSON.parse(JSON.stringify(app.profile)),
    screen: () => (app.battle ? 'battle' : app.ui.top ?? 'home'),
    overlays: () => app.ui.stack.map((o) => o.name),
    setProfile(p) { Object.assign(app.profile, p); app.saveProfile(); app.refreshHome(); },
    start: (mapId, difficulty = 'easy') => app.startBattle({ mapId, difficulty }),
    battle: () => app.battle?.testApi?.() ?? null,
    frame: () => ({ cpuUpdate: app.stage?.cpuUpdate, cpuRender: app.stage?.cpuRender, calls: app.stage?.renderer.info.render.calls, tris: app.stage?.renderer.info.render.triangles, pixelRatio: app.stage?.pixelRatio, scale: app.stage?.governor.scale })
  };
}
