// Headless browser validation (Test B). Serves this folder, opens tools/validate.html in
// Chromium, and runs the site's own preprocessing + TF.js models on image sets.
//
//   node tools/validate_browser.mjs                 # all experiments on samples/ (124 test images)
//   node tools/validate_browser.mjs --images DIR    # also score your own images, e.g. saved
//                                                   # webcam captures named <anything>-<label>.png
//   node tools/validate_browser.mjs --only baseline,mirror
//
// Requires Node 18+ and the `playwright` package with Chromium. Results go to validation/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'validation');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only') ? opt('--only').split(',') : null;
const extraDir = opt('--images');
const run = (name) => !only || only.includes(name);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = u.startsWith('/__extra/') && extraDir ? path.join(path.resolve(extraDir), u.slice(9)) : path.join(ROOT, u);
  if (!f.startsWith(ROOT) && !(extraDir && f.startsWith(path.resolve(extraDir)))) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }).end(b);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const CLASSES = ['Alif', 'Bay', 'Chay', 'Daal', 'Dal', 'Pay', 'Ray', 'Seen', 'Taay', 'Zay'];
const tests = JSON.parse(fs.readFileSync(path.join(ROOT, 'models/test_predictions.json'), 'utf8'));
const files = tests.map((t) => ({ file: t.file, label: t.label, src: base + 'samples/' + t.file.toLowerCase().replace(/\.jpe?g$/, '') + '.jpg' }));

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function session(backend) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto(base + 'tools/validate.html');
  const info = await page.evaluate((b) => window.V.loadModels(b), backend);
  console.log('models loaded', JSON.stringify(info));
  return { page, info };
}
async function over(page, list, o, label) {
  const rows = [];
  for (let i = 0; i < list.length; i++) {
    const r = await page.evaluate(([s, oo]) => window.V.evalImage(s, oo), [list[i].src, o]);
    rows.push({ file: list[i].file, label: list[i].label, ...r });
    if ((i + 1) % 31 === 0) console.log(`  ${label} ${i + 1}/${list.length}`);
  }
  return rows;
}
const save = (name, obj) => { fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj)); console.log('wrote validation/' + name); };
const meta = (info) => ({ when: new Date().toISOString(), userAgent: null, ...info });

const { page, info } = await session(undefined);    // default backend (WebGL if available)
meta.ua = await page.evaluate(() => navigator.userAgent);

if (run('baseline')) {
  const rows = await over(page, files, { variants: ['site', 'centercrop', 'bgr', '01', '255', 'double'], want: { stats: true } }, 'baseline');
  save('browser_baseline.json', { meta: meta(info), rows });
}
if (run('mirror')) save('browser_mirror.json', { meta: meta(info), rows: await over(page, files, { mirror: true }, 'mirror') });
if (run('framing')) {
  const rows = [];
  for (const f of files) rows.push({ file: f.file, label: f.label, ...(await page.evaluate((s) => window.V.framing(s), f.src)) });
  save('framing_test.json', { meta: meta(info), rows });
}
if (run('handcrop')) save('browser_handcrop.json', { meta: meta(info), rows: await over(page, files, { handcrop: true }, 'handcrop') });
if (run('zoom')) {
  const out = {};
  for (const z of [0.6, 0.4, 0.25]) {
    out['full_' + z] = await over(page, files, { zoom: z }, 'zoom ' + z);
    out['hand_' + z] = await over(page, files, { zoom: z, handcrop: true }, 'zoom+hand ' + z);
  }
  save('browser_zoom.json', { meta: meta(info), runs: out });
}
if (run('lighting')) {
  // Webcam-like conditions on the 124 test photos, scored with the old and new live paths.
  const conds = {
    clean: null,
    dim50: { gain: 0.5 }, dim30: { gain: 0.3 },
    noise20: { noise: 20, seed: 7 },
    dim45_noise12_warm: { gain: 0.45, noise: 12, seed: 11, cast: [8, 0, -10] },
  };
  const out = {};
  for (const [k, deg] of Object.entries(conds)) out[k] = await over(page, files, { variants: ['site', 'expo', 'live'], deg, upscale: 480 }, 'lighting ' + k);
  save('browser_lighting.json', { meta: meta(info), note: 'photos drawn 480 px tall, degraded, then preprocessed', runs: out });
}
if (run('cpu')) {
  const s = await session('cpu');
  save('browser_cpu.json', { meta: meta(s.info), rows: await over(s.page, files, {}, 'cpu') });
}
if (extraDir) {
  // Labels come from the file name: the last "-" or "_" separated token that names a class.
  const ex = fs.readdirSync(extraDir).filter((f) => /\.(jpe?g|png)$/i.test(f)).map((f) => {
    const tok = f.replace(/\.[^.]+$/, '').split(/[-_ ]/).reverse().find((t) => CLASSES.some((c) => c.toLowerCase() === t.toLowerCase()));
    return { file: f, label: tok ? CLASSES.find((c) => c.toLowerCase() === tok.toLowerCase()) : null, src: base + '__extra/' + encodeURIComponent(f) };
  });
  const rows = await over(page, ex, { variants: ['site'] }, 'extra');
  const hand = await over(page, ex, { handcrop: true }, 'extra+hand');
  save('browser_extra.json', { meta: meta(info), dir: path.resolve(extraDir), rows, hand });
}
await browser.close();
server.close();
