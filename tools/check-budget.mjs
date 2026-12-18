// Fails the build when what loads before the home page is interactive grows past the budget (from board's shared/tools): index.html,
// its styles and its entry script, and anything that script imports statically, gzipped. The battle chunk loads while the player
// reads the menu and is listed but not counted. The budget is 250 KB gzip (ai/plan_0.md, "Loading"); BUDGET_KB=… overrides it.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = Number(process.env.BUDGET_KB ?? 250);
const dist = join(process.cwd(), 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('check-budget: no dist/index.html: run vite build first');
  process.exit(1);
}
const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const kb = (n) => `${(n / 1024).toFixed(1).padStart(7)} KB`;
const html = readFileSync(join(dist, 'index.html'), 'utf8');

// what index.html loads, and what those scripts import statically (not import())
const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const eager = new Set(refs);
const queue = refs.filter((r) => r.endsWith('.js'));
while (queue.length) {
  const ref = queue.shift();
  const code = readFileSync(join(dist, ref), 'utf8');
  for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*)["'`]\.\/([^"'`]+\.js)["'`]/g)) {
    const dep = `assets/${m[1]}`;
    if (!eager.has(dep) && existsSync(join(dist, dep))) { eager.add(dep); queue.push(dep); }
  }
}
const rows = [['index.html', Buffer.byteLength(html), gz(html)]];
for (const ref of eager) {
  const buf = readFileSync(join(dist, ref));
  rows.push([ref + (refs.includes(ref) ? '' : '  (imported statically)'), buf.length, gz(buf)]);
}
const total = rows.reduce((a, r) => a + r[2], 0);
const lazy = [];
const assets = join(dist, 'assets');
for (const f of existsSync(assets) ? readdirSync(assets) : []) {
  if (eager.has(`assets/${f}`)) continue;
  const buf = readFileSync(join(assets, f));
  lazy.push([f, /\.(js|css)$/.test(f) ? 'lazy' : 'asset', statSync(join(assets, f)).size, /\.(js|css|svg|json)$/.test(f) ? gz(buf) : buf.length]);
}
lazy.sort((a, b) => b[3] - a[3]);
for (const [name, raw, size] of rows) console.log(`before play ${kb(size)} gz ${kb(raw)} raw  ${name}`);
for (const [name, kind, raw, size] of lazy) console.log(`${kind.padEnd(11)} ${kb(size)} gz ${kb(raw)} raw  assets/${name}`);
const lazyTotal = lazy.reduce((a, r) => a + r[3], 0);
console.log(`check-budget: ${(total / 1024).toFixed(1)} KB gzip before the home page is interactive (budget ${BUDGET_KB} KB); the battle adds ${(lazyTotal / 1024).toFixed(1)} KB, fetched while the menu shows`);
if (total / 1024 > BUDGET_KB) {
  console.error(`check-budget: over budget by ${(total / 1024 - BUDGET_KB).toFixed(1)} KB. Move something behind import().`);
  process.exit(1);
}
