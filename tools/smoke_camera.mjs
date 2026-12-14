// End-to-end smoke test of the live camera path with Chromium's fake camera.
//
//   node tools/smoke_camera.mjs path/to/video.y4m [seconds] [framing: hand|fixed] [id=value ...] [--tag name]
//   e.g. optExpo=false optMNRes=train   (ids of the camera settings in index.html)
//
// The .y4m file is played as the webcam. The script opens the real page, switches to the
// Camera tab, turns on the diagnostic panel, and every 500 ms records what the page shows
// (both cards, the stability readout, the verdict line) plus tf.memory() to catch tensor
// leaks. Output: validation/smoke_camera_<framing>.json and a screenshot.
// This tests the code path only; it is not a measure of real webcam accuracy.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const tagAt = argv.indexOf('--tag'); const tag = tagAt >= 0 ? argv.splice(tagAt, 2)[1] : null;
const sets = argv.filter((a) => a.includes('=')).map((a) => a.split('='));
const [video, secs = '20', framing = 'hand'] = argv.filter((a) => !a.includes('='));
const name = tag || framing;
if (!video) { console.error('usage: node tools/smoke_camera.mjs video.y4m [seconds] [hand|fixed]'); process.exit(1); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => e ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(b));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.resolve(video)}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 1000 }, permissions: ['camera'], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.locator('#demo').scrollIntoViewIfNeeded();
await page.click('#srcTabs [data-src=camera]');
await page.click('#setBtn');   // settings live in the slide-out drawer
await page.selectOption('#optFrame', framing);
for (const [id, v] of sets) {
  const kind = await page.$eval('#' + id, (e) => e.type);
  if (kind === 'checkbox') await page.setChecked('#' + id, v === 'true'); else await page.selectOption('#' + id, v);
}
await page.check('#optDiag');
await page.click('#drawerClose');
const samples = [];
const t0 = Date.now();
while (Date.now() - t0 < +secs * 1000) {
  await page.waitForTimeout(500);
  samples.push(await page.evaluate(() => ({
    t: performance.now(),
    truth: document.querySelector('#truth').innerText.replace(/\s+/g, ' '),
    mn: document.querySelector('#cardMN .top .name').innerText.replace(/\s+/g, ' '),
    tm: document.querySelector('#cardTM .top .name').innerText.replace(/\s+/g, ' '),
    mnMeta: document.querySelector('#cardMN .livemeta').innerText.replace(/\s+/g, ' '),
    tmMeta: document.querySelector('#cardTM .livemeta').innerText.replace(/\s+/g, ' '),
    guide: document.querySelector('#guideText').textContent,
    tensors: window.tf ? tf.memory().numTensors : null,
    info: document.querySelector('#dInfo').textContent,
  })));
}
await page.locator('#demo').screenshot({ path: path.join(ROOT, 'validation', `smoke_camera_${name}.png`) });
await page.click('#srcTabs [data-src=samples]');
await page.waitForTimeout(500);
const after = await page.evaluate(() => ({ videoSrc: !!document.querySelector('#stageVideo').srcObject, tensors: tf.memory().numTensors }));
fs.writeFileSync(path.join(ROOT, 'validation', `smoke_camera_${name}.json`), JSON.stringify({ video: path.basename(video), framing, settings: Object.fromEntries(sets), errors, samples, after }, null, 1));
console.log(JSON.stringify({ errors, n: samples.length, first: samples[2], last: samples.at(-1), after }, null, 1));
await browser.close(); server.close();
