// Checks the two builds (from board's shared/tools): dist/ has index.html, _headers and pop-isles.html; both carry the same version,
// v.xxxx (four hex characters of the commit) or v.dev0; the single file opens from disk with nothing fetched (no script, style or
// preload pointing at a file or a server, no ./assets/ path, no import() of a server), and links to Maize.Live and the repo.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const singleName = 'pop-isles.html';
const problems = [], warnings = [];
const fail = (msg) => problems.push(msg);
const warn = (msg) => (process.env.STRICT ? problems : warnings).push(msg);
const remote = (url) => !/^(data:|blob:|#|about:)/.test(url);

for (const f of ['index.html', '_headers', singleName]) if (!existsSync(join(dist, f))) fail(`no dist/${f}`);
const VERSION = /\bv\.([0-9a-f]{4}|dev0)\b/;
let version = null;
if (existsSync(join(dist, 'index.html'))) {
  const site = readFileSync(join(dist, 'index.html'), 'utf8');
  version = site.match(/id="version"[^>]*>\s*(v\.[^<\s]+)/)?.[1] ?? null;
  if (!version || !VERSION.test(version)) fail(`index.html has no version v.xxxx: found ${version}`);
  if (!site.includes('maize.live')) fail('index.html has no link to Maize.Live');
  if (!/github\.com\/[^"'`\s]+\/tower-defense/.test(site)) fail('index.html has no "Fork me on GitHub" link to the repo');
}
if (existsSync(join(dist, '_headers'))) {
  const headers = readFileSync(join(dist, '_headers'), 'utf8');
  if (!/\/assets\/\*[\s\S]*immutable/.test(headers)) fail('_headers doesn\'t cache /assets/* as immutable');
  if (!/pop-isles\.html[\s\S]*no-transform/.test(headers)) fail('_headers doesn\'t serve the offline file with no-transform');
}
let mb = '?';
if (existsSync(join(dist, singleName))) {
  const text = readFileSync(join(dist, singleName), 'utf8');
  mb = (Buffer.byteLength(text) / 1024 / 1024).toFixed(2);
  const single = text.match(/id="version"[^>]*>\s*(v\.[^<\s]+)/)?.[1] ?? null;
  if (single !== version) fail(`versions differ: ${singleName} has ${single}, index.html ${version}`);
  for (const m of text.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) if (remote(m[1])) fail(`${singleName} loads a script: ${m[1]}`);
  for (const m of text.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
    if (!href || !remote(href) || /^(canonical|alternate|author|license)$/i.test(rel)) continue;
    if (/icon/i.test(rel)) warn(`${singleName} links an icon file (${href})`);
    else fail(`${singleName} loads a file: <link rel="${rel}" href="${href}">`);
  }
  for (const m of text.matchAll(/["'`]\.?\/assets\/[^"'`]{1,80}["'`]/g)) fail(`${singleName} points into assets/: ${m[0]}`);
  for (const m of text.matchAll(/\bimport\(\s*["'`](https?:[^"'`]+)["'`]\s*\)/g)) fail(`${singleName} imports from a server: ${m[1]}`);
  for (const m of text.matchAll(/\bimport\(\s*["'`](\.\.?\/[^"'`]+)["'`]\s*\)/g)) warn(`${singleName} has import("${m[1]}"): that chunk isn't inlined`);
  if (!text.includes('maize.live')) fail(`${singleName} has no link to Maize.Live`);
  if (!/github\.com\/[^"'`\s]+\/tower-defense/.test(text)) fail(`${singleName} has no link to the repo`);
}
for (const w of warnings) console.warn(`check-dist: warning: ${w}`);
for (const p of problems) console.error(`check-dist: ${p}`);
if (problems.length) process.exit(1);
console.log(`check-dist: ok (index.html, _headers, ${singleName} ${mb} MB opens from disk, version ${version}${warnings.length ? `, ${warnings.length} warning(s)` : ''})`);
