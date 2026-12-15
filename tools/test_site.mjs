// Automated checks of the website (tests 1-14 of the corrective brief).
//
//   node tools/test_site.mjs path/to/video.y4m
//
// The camera tests use Chromium's FAKE camera playing the given .y4m file: they are
// SIMULATED-camera tests of the code path, not a measure of real-webcam accuracy.
// Test 15 (a real webcam with a real signer) needs a human and is reported as such.
// Output: validation/test_site.json
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const video = process.argv[2];
if (!video) { console.error('usage: node tools/test_site.mjs video.y4m'); process.exit(1); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html';
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (e, b) => e ? res.writeHead(404).end() : res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(b));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.resolve(video)}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const results = [];
const check = (id, name, pass, detail) => { results.push({ id, name, pass, detail }); console.log(`${pass === null ? 'HUMAN' : pass ? 'PASS ' : 'FAIL '} ${id}. ${name} — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

async function openPage(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, permissions: ['camera'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {     // count camera requests and live tracks
    window.__gum = 0;
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__tracks = [];
    navigator.mediaDevices.getUserMedia = async (c) => { window.__gum++; const s = await orig(c); window.__tracks.push(...s.getTracks()); return s; };
  });
  await page.goto(base);
  await page.locator('#demo').scrollIntoViewIfNeeded();
  return { ctx, page, errors };
}

const { page, errors } = await openPage(1360, 1000);

// 1-3. models load, input shapes, class mapping (loads the same files the site serves)
const m = await page.evaluate(async () => {
  await tf.ready();
  const out = {};
  for (const [k, url] of [['tm', 'models/tm/model.json'], ['mn', 'models/mobilenetv2/model.json']]) {
    const model = await tf.loadLayersModel(url);
    const y = model.predict(tf.zeros([1, 224, 224, 3]));
    out[k] = { input: model.inputs[0].shape, output: y.shape, sum: y.sum().dataSync()[0] };
    tf.dispose(y); model.dispose();
  }
  out.classes = window.PSL.classes.map((c) => c.name);
  return out;
});
check(1, 'both models load', !!(m.tm && m.mn), 'loaded models/tm and models/mobilenetv2');
check(2, 'input/output shapes', JSON.stringify(m.tm.input) === '[null,224,224,3]' && JSON.stringify(m.mn.input) === '[null,224,224,3]' && m.tm.output[1] === 10 && m.mn.output[1] === 10 && Math.abs(m.tm.sum - 1) < 1e-3 && Math.abs(m.mn.sum - 1) < 1e-3,
  { tm: m.tm, mn: m.mn });
const expected = ['Alif', 'Bay', 'Chay', 'Daal', 'Dal', 'Pay', 'Ray', 'Seen', 'Taay', 'Zay'];
check(3, 'class mapping (alphabetical folder order, as in training)', JSON.stringify(m.classes) === JSON.stringify(expected), m.classes.join(','));

// 4. Keras vs browser: from validation/keras_vs_browser.csv (tools/keras_reference.py + validate_browser.mjs)
const csvPath = path.join(ROOT, 'validation', 'keras_vs_browser.csv');
if (fs.existsSync(csvPath)) {
  const [head, ...rows] = fs.readFileSync(csvPath, 'utf8').trim().split('\n').map((l) => l.split(','));
  const col = (n) => head.indexOf(n);
  const agreeTM = rows.filter((r) => r[col('tm_agree')] === 'yes').length, agreeMN = rows.filter((r) => r[col('mn_agree')] === 'yes').length;
  check(4, 'Keras (Python) vs browser top-1 per image, 124 test images', agreeMN === rows.length && agreeTM >= rows.length - 2,
    `MNV2 ${agreeMN}/${rows.length}, TM ${agreeTM}/${rows.length} (disagreements listed in REPORT §12)`);
} else check(4, 'Keras vs browser', false, 'validation/keras_vs_browser.csv missing');

// test-set card then camera: stale clearing (7) and camera behaviour (5, 6, 8, 9, 10, 11)
await page.click('#srcTabs [data-src=samples]');
await page.waitForFunction(() => !document.querySelector('#cardMN').classList.contains('idle'), null, { timeout: 120000 });
const before = await page.evaluate(() => ({ badge: document.querySelector('#cardMN .srcbadge').textContent, name: document.querySelector('#cardMN .top .name').innerText }));
await page.click('#srcTabs [data-src=camera]');
const justAfter = await page.evaluate(() => ({ badge: document.querySelector('#cardMN .srcbadge').textContent, idle: document.querySelector('#cardMN').classList.contains('idle'), name: document.querySelector('#cardMN .top .name').innerText }));
await page.click('#setBtn'); await page.check('#optDiag'); await page.click('#drawerClose');
const samples = [];
for (let i = 0; i < 40; i++) {     // 20 s
  await page.waitForTimeout(500);
  samples.push(await page.evaluate(() => ({
    mn: document.querySelector('#cardMN .top .name').innerText.split('\n')[0],
    tm: document.querySelector('#cardTM .top .name').innerText.split('\n')[0],
    badge: document.querySelector('#cardMN .srcbadge').textContent,
    raw: document.querySelector('#dRawCap').textContent,
    info: document.querySelector('#dInfo').textContent,
    tensors: tf.memory().numTensors,
    previewMirrored: getComputedStyle(document.querySelector('#stageVideo')).transform !== 'none',
  })));
}
check(7, 'switching mode clears stale results', before.badge.startsWith('Test-set') && justAfter.badge !== before.badge && !/Test-set/.test(justAfter.badge),
  { testSetCard: before, immediatelyAfterSwitch: justAfter });
const gum1 = await page.evaluate(() => window.__gum);
check(5, 'camera starts once (one getUserMedia per start) [simulated camera]', gum1 === 1, `getUserMedia calls: ${gum1}`);
const live = samples.filter((s) => /mirrored/.test(s.raw));
const orients = [...new Set(live.map((s) => s.raw.replace(/frame \S+ · /, '')))];
check(8, 'orientation constant for the session, preview = model input [simulated camera]', orients.length === 1 && live.every((s) => s.previewMirrored === /mirrored \(as/.test(s.raw)),
  { orientations: orients, frames: live.length });
const gains = live.map((s) => (s.info.match(/→ ×([\d.]+)/) || [])[1]).filter(Boolean).map(Number);
check(9, 'brightness not modified by default [simulated camera]', gains.length > 0 && gains.every((g) => g === 1), `gain values seen: ${[...new Set(gains)].join(',')}`);
const prepOK = live.some((s) => /MNV2 input\s+\[1,224,224,3\] float32/.test(s.info) && /TM input\s+\[1,224,224,3\] float32/.test(s.info));
const tmCap = await page.$eval('#dTMCap', (e) => e.textContent), mnCap = await page.$eval('#dMNCap', (e) => e.textContent);
check(10, 'independent preprocessing per model', prepOK && /bicubic/.test(tmCap) && /bilinear/.test(mnCap), `${mnCap} | ${tmCap}`);
// The video changes sign every few seconds, so "letter -> Uncertain -> next letter" is expected.
// Jitter = a letter that drops out and comes straight back (A>x>A within 3 samples) or a
// direct jump from one letter to another without passing through Uncertain.
const jitter = (k) => {
  const seq = samples.map((s) => s[k]).filter((v) => v !== '—'); let n = 0;
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] !== seq[i - 1] && seq[i] !== 'Uncertain' && seq[i - 1] !== 'Uncertain') n++;
    if (i >= 2 && seq[i] === seq[i - 2] && seq[i] !== seq[i - 1] && seq[i] !== 'Uncertain') n++;
  }
  return n;
};
check(11, 'no unnecessary fluctuation [simulated camera: sign changes every few s]', jitter('mn') === 0 && jitter('tm') === 0,
  { jitter: { mn: jitter('mn'), tm: jitter('tm') }, mnSeq: samples.map((s) => s.mn).join('>'), tmSeq: samples.map((s) => s.tm).join('>') });

// 6 + 14: stop, repeated start/stop, tensors and tracks
await page.click('#srcTabs [data-src=upload]');
await page.waitForTimeout(500);
const stopped = await page.evaluate(() => ({ src: !!document.querySelector('#stageVideo').srcObject, live: window.__tracks.filter((t) => t.readyState === 'live').length, badge: document.querySelector('#cardMN .srcbadge').textContent }));
check(6, 'camera stops (no live tracks, no stream) [simulated camera]', !stopped.src && stopped.live === 0, stopped);
const tensorTrace = [];
for (let i = 0; i < 6; i++) {
  await page.click('#srcTabs [data-src=camera]'); await page.waitForTimeout(2500);
  await page.click('#srcTabs [data-src=upload]'); await page.waitForTimeout(1500);   // let an in-flight frame (async read-back) finish and free its tensors
  tensorTrace.push(await page.evaluate(() => tf.memory().numTensors));
}
const after = await page.evaluate(() => ({ gum: window.__gum, live: window.__tracks.filter((t) => t.readyState === 'live').length }));
check(14, 'no leaks over 6 start/stop cycles [simulated camera]', new Set(tensorTrace).size === 1 && after.live === 0 && after.gum === 7, { tensorsAfterEachCycle: tensorTrace, ...after });

// 12. layout: side by side on desktop and on a phone (compact tiles at 390 px), both fully inside the viewport
const boxes = async (p) => p.evaluate(() => ['#cardMN', '#cardTM'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) }; }));
const desk = await boxes(page);
const mob = await openPage(390, 844);
const phone = await boxes(mob.page);
check(12, 'cards side by side at 1360 px and at 390 px (compact tiles), no horizontal overflow', desk[0].y === desk[1].y && desk[1].x > desk[0].x + desk[0].w - 1 && phone[0].y === phone[1].y && phone[1].x >= phone[0].x + phone[0].w && phone[1].x + phone[1].w <= 390,
  { desktop: desk, mobile: phone });
await mob.ctx.close();

check(13, 'no console errors', errors.length === 0, errors.length ? errors : 'none');
check(15, 'real webcam with a real signer', null, 'NEEDS HUMAN VERIFICATION: no camera is available in the test container');

fs.writeFileSync(path.join(ROOT, 'validation', 'test_site.json'), JSON.stringify({ video: path.basename(video), simulatedCamera: true, results }, null, 1));
await browser.close(); server.close();
process.exit(results.some((r) => r.pass === false) ? 1 : 0);
