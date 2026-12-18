// The build (from board's and card's shared/vite.js, for one game):
// - The version: v.ab12, the first four characters of the commit (WORKERS_CI_COMMIT_SHA on Cloudflare's builds, else git), put into
//   the markup so it paints with the loading screen, and into the JS as __APP_VERSION__.
// - Two builds: the site into dist/, and with --mode single one HTML file with everything inlined, copied to dist/pop-isles.html.
// - What loads before the home page is one script (three, the stage, the home island, the shell). The battle (the sim, the content,
//   the map builder, towers, balloons and effects) is a dynamic import, prefetched once the home page is interactive.
// - dist/_headers: assets cached for a year, the HTML revalidated, card's CSP (which lets Cloudflare's analytics beacon run), and the
//   offline file served with no-transform, so Cloudflare adds nothing to a file meant to work without a network.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export const GAME = {
  id: 'pop-isles',
  title: 'Pop Isles',
  tagline: 'Pop the Drift before it reaches the Lighthouse',
  repo: 'https://github.com/doublependu/tower-defense',
  domain: 'td0.maize.live',
  port: 5311
};
export const SINGLE_NAME = `${GAME.id}.html`;

// Slice the full hash: --short=4 grows when four characters are ambiguous
export function commitPrefix() {
  const env = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 4);
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 4);
  } catch {
    return 'dev0';
  }
}

export const BEACON_SCRIPT = 'https://static.cloudflareinsights.com';
export const BEACON_REPORT = 'https://cloudflareinsights.com';

/** The content security policy the site is served with (card's): nothing from outside but Cloudflare's analytics beacon */
export function cspFor() {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${BEACON_SCRIPT}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' data: ${BEACON_REPORT}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'"
  ].join('; ');
}

/**
 * dist/_headers. The offline file is linked as /pop-isles.html, which Workers assets redirect to /pop-isles (their default
 * html_handling drops the .html): both get a day's cache and `no-transform`, so Cloudflare injects no beacon into it.
 */
export function headersFor(id = GAME.id) {
  return `# Vite puts a hash of each file's contents in its name under assets/
/assets/*
  Cache-Control: public, max-age=31536000, immutable

/
  Cache-Control: public, max-age=0, must-revalidate
/index.html
  Cache-Control: public, max-age=0, must-revalidate

# The offline file, where it's linked and where it's served after the redirect
/${id}
  Cache-Control: public, max-age=86400, no-transform
/${id}.html
  Cache-Control: public, max-age=86400, no-transform

/*
  Content-Security-Policy: ${cspFor()}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`;
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  const version = commitPrefix();
  const fill = () => ({
    name: 'pop-shell',
    transformIndexHtml: (html) => {
      let out = html
        .replaceAll('%APP_VERSION%', version)
        .replaceAll('%REPO_URL%', GAME.repo)
        .replaceAll('%SINGLE_NAME%', SINGLE_NAME)
        .replaceAll('%TITLE%', GAME.title)
        .replaceAll('%TAGLINE%', GAME.tagline);
      // The single file can fetch nothing, its icon included
      if (single && existsSync('public/favicon.svg')) {
        const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync('public/favicon.svg', 'utf8').trim())}`;
        out = out.replace('href="./favicon.svg"', `href="${icon}"`);
      }
      return out;
    }
  });
  const placeSingle = () => ({
    name: 'place-single',
    apply: 'build',
    closeBundle() {
      mkdirSync('dist', { recursive: true });
      copyFileSync('dist-single/index.html', `dist/${SINGLE_NAME}`);
      rmSync('dist-single', { recursive: true, force: true });
    }
  });
  const headers = () => ({
    name: 'pop-headers',
    apply: 'build',
    writeBundle() { writeFileSync('dist/_headers', headersFor()); }
  });
  return {
    base: './',
    define: {
      __SINGLE__: JSON.stringify(single),
      __APP_VERSION__: JSON.stringify(`v.${version}`),
      __GAME__: JSON.stringify({ ...GAME, singleName: SINGLE_NAME, site: `https://${GAME.domain}/` })
    },
    plugins: [fill(), ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : [headers()]), ...(single ? [placeSingle()] : [])],
    resolve: { dedupe: ['three'] },
    build: {
      target: 'es2022',
      outDir: single ? 'dist-single' : 'dist',
      emptyOutDir: true,
      assetsInlineLimit: single ? 100000000 : 4096,
      chunkSizeWarningLimit: 1500,
      modulePreload: { polyfill: false },
      reportCompressedSize: false
    },
    server: { port: GAME.port, strictPort: true, host: true },
    preview: { port: GAME.port + 100, strictPort: true }
  };
});
