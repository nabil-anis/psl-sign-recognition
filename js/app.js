/* PSL site — interaction and motion. Plain JS, no framework. */
(() => {
  // The offline cache is filled only after the models are ready (or after 15 s), so it never
  // competes with the first model download for bandwidth.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let done = false;
    window.__swRegister = () => { if (done) return; done = true; setTimeout(() => navigator.serviceWorker.register('sw.js').catch(() => {}), 1500); };
    addEventListener('load', () => setTimeout(window.__swRegister, 15000));
  }
  const D = window.PSL;
  const C = D.classes;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);
  const argmax = (a) => { let k = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[k]) k = i; return k; };
  const idxOf = (name) => C.findIndex((c) => c.name === name);
  const sampleSrc = (file) => `samples/${file.toLowerCase().replace(/\.jpe?g$/, '')}.jpg`;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const el = (tag, attrs = {}, parent) => {
    const ns = ['svg','circle','path','line','text','g','rect','clipPath','defs','linearGradient','stop'].includes(tag);
    const n = ns ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else n.setAttribute(k, v);
    }
    if (parent) parent.appendChild(n);
    return n;
  };

  // ---------------------------------------------------------------- reveal
  const onReveal = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      (onReveal.get(e.target) || []).forEach((fn) => fn());
      onReveal.delete(e.target);
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });
  const reveal = (node, fn) => {
    if (fn) {
      if (node.classList.contains('in')) { fn(); return; }
      onReveal.set(node, [...(onReveal.get(node) || []), fn]);
    }
    io.observe(node);
  };
  $$('.rv').forEach((n) => reveal(n));

  // ---------------------------------------------------------------- counters
  function countUp(node, dur = 1600) {
    const target = parseFloat(node.dataset.count), dec = +(node.dataset.dec || 0);
    const sup = node.querySelector('sup'); const tail = sup ? sup.outerHTML : '';
    if (reduce) { node.innerHTML = target.toFixed(dec) + tail; return; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      node.innerHTML = (target * easeOut(p)).toFixed(dec) + tail;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  $$('[data-count]').forEach((n) => {
    reveal(n.closest('.rv') || n, () => countUp(n));
  });

  // ---------------------------------------------------------------- nav
  const nav = $('#nav');
  let lastY = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('scrolled', y > 24);
    nav.classList.toggle('hide', y > 600 && y > lastY + 4);
    if (y < lastY - 4) nav.classList.remove('hide');
    lastY = y;
  }, { passive: true });
  const links = $$('.nav a.link');
  const secIO = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['demo', 'results', 'letters', 'training', 'method'].forEach((id) => secIO.observe(document.getElementById(id)));

  // ---------------------------------------------------------------- segmented controls
  function segmented(root, onChange) {
    const pill = $('.pill', root);
    const btns = $$('button', root);
    const place = (b) => { pill.style.left = b.offsetLeft + 'px'; pill.style.width = b.offsetWidth + 'px'; };
    btns.forEach((b) => b.addEventListener('click', () => {
      if (b.classList.contains('on')) return;
      btns.forEach((x) => x.classList.toggle('on', x === b));
      place(b); onChange(b);
    }));
    const init = () => place(btns.find((b) => b.classList.contains('on')));
    init(); addEventListener('resize', init); document.fonts && document.fonts.ready.then(init);
    if (window.ResizeObserver) new ResizeObserver(init).observe(root);   // e.g. the Settings button appearing beside the tabs
  }

  // ================================================================ data
  let PRED = [];          // per-test-image predictions from the browser re-verification
  const ready = fetch('models/test_predictions.json').then((r) => r.json()).then((j) => { PRED = j; return j; });

  // ================================================================ hero specimen
  ready.then(() => {
    const card = $('#specCard');
    const pick = C.map((c) => PRED.find((p) => p.label === c.name && p.tmRef === c.name && p.mnRef === c.name) || PRED.find((p) => p.label === c.name));
    const imgs = pick.map((p) => el('img', { src: sampleSrc(p.file), alt: '' }, card));
    const glyph = $('#specGlyph'), name = $('#specName'), idx = $('#specIdx'), ring = $('#specRing');
    const PERIOD = 3400;
    let i = 0;
    const show = (k) => {
      imgs.forEach((im, j) => im.classList.toggle('on', j === k));
      glyph.classList.add('out');
      setTimeout(() => {
        glyph.textContent = C[k].glyph; name.textContent = C[k].name;
        idx.textContent = String(k + 1).padStart(2, '0') + ' / 10';
        glyph.classList.remove('out');
      }, 260);
      ring.style.transition = 'none'; ring.style.strokeDashoffset = 1;
      ring.getBoundingClientRect();
      ring.style.transition = `stroke-dashoffset ${PERIOD}ms linear`; ring.style.strokeDashoffset = 0;
    };
    show(0);
    if (!reduce) setInterval(() => { if (!document.hidden && scrollY < innerHeight) { i = (i + 1) % C.length; show(i); } }, PERIOD);
  });
  requestAnimationFrame(() => setTimeout(() => document.body.classList.add('ready'), 60));

  // ================================================================ demo
  const stage = $('#stage'), stageImg = $('#stageImg'), video = $('#stageVideo'), dropHint = $('#dropHint');
  const status = $('#status'), statusText = $('span', status), truth = $('#truth');
  const fileIn = $('#file'), thumbs = $('#thumbs'), samplesBox = $('#samplesBox');
  const cards = { mn: $('#cardMN'), tm: $('#cardTM') };
  const lat = { mn: [], tm: [] };
  let models = null, loading = null, mode = 'samples', current = null, camStream = null, camTimer = 0;

  // bars
  for (const k of ['mn', 'tm']) {
    const bars = $('.bars', cards[k]);
    C.forEach((c) => bars.insertAdjacentHTML('beforeend',
      `<div class="bar"><span class="u">${c.glyph}</span><span class="n">${c.name}</span><span class="t"><i></i></span><span class="v">—</span></div>`));
  }

  function setStatus(text, busy) { statusText.textContent = text; status.classList.toggle('busy', !!busy); }

  function loadModels() {
    if (loading) return loading;
    setStatus('Loading both models (11.6 MB)…', true);
    loading = (async () => {
      await new Promise((r) => (window.tf ? r() : addEventListener('load', r, { once: true })));
      await tf.ready(); performance.mark('psl:tf-ready');
      const frac = { tm: 0, mn: 0 }, W = { tm: 2.3, mn: 9.3 };   // MB, for a combined percentage
      const prog = (k) => (f) => { frac[k] = f; setStatus(`Loading both models… ${Math.round(100 * (frac.tm * W.tm + frac.mn * W.mn) / (W.tm + W.mn))}%`, true); };
      const [tm, mn] = await Promise.all([
        tf.loadLayersModel('models/tm/model.json', { onProgress: prog('tm') }),
        tf.loadLayersModel('models/mobilenetv2/model.json', { onProgress: prog('mn') })]);
      // Warm up once with the real preprocessing paths, so shader compilation is not counted
      // as latency. On WebGL the shaders of both models are first compiled in parallel
      // (compile-only pass), then one real pass runs. Warm-up output is thrown away.
      performance.mark('psl:models-downloaded');
      setStatus('Preparing the models on your device…', true);
      const dummy = new ImageData(300, 400);
      const xt = PSLPre.forTeachableMachine(dummy), xm = PSLPre.forMobileNetV2(dummy);
      await Promise.all([xt.data(), xm.data()]);
      const be = tf.backend();
      if (tf.getBackend() === 'webgl' && typeof be.checkCompileCompletionAsync === 'function') {
        try {
          tf.env().set('ENGINE_COMPILE_ONLY', true);
          const outs = [tm.predict(xt), mn.predict(xm)];
          tf.env().set('ENGINE_COMPILE_ONLY', false);
          performance.mark('psl:compile-queued');
          await be.checkCompileCompletionAsync();
          be.getUniformLocations(); performance.mark('psl:compiled');
          tf.dispose(outs);
        } catch (e) { tf.env().set('ENGINE_COMPILE_ONLY', false); console.warn('parallel shader compile unavailable', e); }
      }
      const yt = tm.predict(xt); await yt.data(); performance.mark('psl:tm-first');
      const ym = mn.predict(xm); await ym.data(); performance.mark('psl:mn-first');
      tf.dispose([xt, xm, yt, ym]); performance.mark('psl:models-ready');
      models = { tm, mn };
      if (window.__swRegister) window.__swRegister();   // offline cache starts only once the models are in
      setStatus(`Models ready · running on ${tf.getBackend() === 'webgl' ? 'your GPU (WebGL)' : tf.getBackend()}`, false);
      return models;
    })().catch((e) => { console.error(e); setStatus('Could not load the models. Serve this folder over http (see serve.ps1).', false); throw e; });
    return loading;
  }

  function setCardSource(text) { for (const k of ['mn', 'tm']) $('.srcbadge', cards[k]).textContent = text; }
  // `over` replaces the headline (used by the live camera's "Uncertain" state).
  function render(k, probs, truthIdx, ms, over, live) {
    const card = cards[k];
    const dp = live ? 0 : 1;   // live camera: whole percents, so the digits do not flicker
    card.classList.remove('idle');
    if (!over) card.classList.remove('uncertain');
    const top = argmax(probs);
    const g = $('.top .g span', card);
    const glyph = over ? over.glyph : C[top].glyph;
    if (g.textContent !== glyph && g.dataset.next !== glyph) {
      g.dataset.next = glyph;
      g.classList.add('swap');
      setTimeout(() => { g.textContent = g.dataset.next; g.classList.remove('swap'); }, 180);
    }
    $('.top .name', card).innerHTML = over ? over.name : `${C[top].name}<small>top prediction</small>`;
    $('.top .conf', card).innerHTML = over ? over.conf : `${(probs[top] * 100).toFixed(dp)}%<small>confidence</small>`;
    $$('.bar', card).forEach((b, i) => {
      $('i', b).style.width = (probs[i] * 100).toFixed(2) + '%';
      $('.v', b).textContent = (probs[i] * 100).toFixed(dp) + '%';
      b.classList.toggle('lead', i === top);
      b.classList.toggle('truth-row', i === truthIdx);
    });
    $('.lat', card).textContent = `${ms.toFixed(1)} ms forward pass, here`;
    return top;
  }

  function updateLiveLatency() {
    if (!lat.tm.length) return;
    $('#liveLat').innerHTML = `On this device (${tf.getBackend()}, forward pass only), median of ${lat.tm.length} run${lat.tm.length > 1 ? 's' : ''}: ` +
      `<b class="mn">MobileNetV2 ${median(lat.mn).toFixed(1)} ms</b> · <b class="tm">Teachable Machine ${median(lat.tm).toFixed(1)} ms</b>`;
  }

  async function classify(source, { crop, meta, quiet, raw } = {}) {
    const m = await loadModels();
    const px = PSLPre.pixels(source, crop);
    const run = (k, prep) => {
      const x = prep(px); x.dataSync();             // finish preprocessing before the clock starts
      const t0 = performance.now();
      const y = m[k].predict(x); const p = Array.from(y.dataSync());
      const ms = performance.now() - t0; tf.dispose([x, y]);
      lat[k].push(ms); if (lat[k].length > 40) lat[k].shift();
      return [p, ms];
    };
    const [pm, msm] = run('mn', PSLPre.forMobileNetV2);
    const [pt, mst] = run('tm', PSLPre.forTeachableMachine);
    updateLiveLatency();
    if (raw) return { pm, pt, msm, mst };
    const ti = meta ? idxOf(meta.label) : -1;
    setCardSource(meta ? 'Test-set image · labelled' : 'Uploaded image');
    const a = render('mn', pm, ti, msm), b = render('tm', pt, ti, mst);
    if (!quiet) showVerdict(meta, a, b);
    return { pm, pt, mnTop: a, tmTop: b };
  }

  function showVerdict(meta, mnTop, tmTop) {
    if (!meta) {
      const same = mnTop === tmTop;
      truth.innerHTML = `<span>${same ? `Both models read this as <b>${C[mnTop].name} <bdi class="ur">${C[mnTop].glyph}</bdi></b>.` : `They disagree: <b class="mn">${C[mnTop].name}</b> vs <b class="tm">${C[tmTop].name}</b>.`}</span><span class="verdict">${same ? 'agree' : 'disagree'}</span>`;
      return;
    }
    const ti = idxOf(meta.label), okM = mnTop === ti, okT = tmTop === ti;
    const v = okM && okT ? 'both correct' : okM ? 'only MobileNetV2 correct' : okT ? 'only Teachable Machine correct' : 'both wrong';
    const pid = meta.file.split('-')[0];
    truth.innerHTML = `<span>Truth: <b>${meta.label} <bdi class="ur">${C[ti].glyph}</bdi></b> · signer ${pid}, unseen during training</span><span class="verdict">${v}</span>`;
  }

  function scanFx() {
    if (reduce) return;
    stage.classList.remove('scanning'); void stage.offsetWidth; stage.classList.add('scanning');
  }

  function showImage(src, meta) {
    stopCamera();
    video.hidden = true; dropHint.hidden = true;
    stage.classList.add('loading');
    const img = stageImg;
    img.onload = async () => {
      img.hidden = false; scanFx();
      try {
        const r = await classify(img, { meta });
        if (!meta && mode === 'upload' && r) { lastUpload = { ...r, scored: false }; scoreUpload(); }
      } finally { stage.classList.remove('loading'); }
    };
    img.src = src;
  }

  // samples
  let sampleSet = [];
  function drawThumbs(randomise) {
    sampleSet = C.map((c) => {
      const pool = PRED.filter((p) => p.label === c.name);
      return randomise ? pool[Math.floor(Math.random() * pool.length)] : (pool.find((p) => p.tmRef === c.name && p.mnRef === c.name) || pool[0]);
    });
    thumbs.innerHTML = '';
    sampleSet.forEach((p, i) => {
      const b = el('button', { title: `${p.label} · ${p.file}` }, thumbs);
      b.innerHTML = `<img src="${sampleSrc(p.file)}" alt="${p.label} sign" loading="lazy"><span>${C[i].glyph} ${p.label}</span>`;
      b.style.opacity = 0; b.style.transform = 'translateY(8px)';
      setTimeout(() => { b.style.transition = 'opacity .5s, transform .6s var(--ease-out)'; b.style.opacity = 1; b.style.transform = 'none'; }, 30 * i);
      b.addEventListener('click', () => {
        $$('button', thumbs).forEach((x) => x.classList.toggle('on', x === b));
        current = p; showImage(sampleSrc(p.file), p);
      });
    });
  }
  $('#shuffle').addEventListener('click', () => { drawThumbs(true); $('button', thumbs).click(); });

  // start loading once the demo is near, then auto-run the first sample
  const demoIO = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    demoIO.disconnect();
    loadModels().then(() => { if (!current && mode === 'samples') $('button', thumbs)?.click(); }).catch(() => {});
  }, { rootMargin: '400px 0px' });
  ready.then(() => { drawThumbs(false); demoIO.observe($('#demo')); });
  // Start downloading and preparing the models right after the page appears, so they are
  // usually ready before anyone reaches the demo.
  (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => loadModels().catch(() => {}), { timeout: 1200 });

  // settings drawer (slides in from the right, so the picture and both cards fit one screen)
  // Easter egg: tapping the logo tells the project's story.
{
  const egg = $('#egg'), card = egg.querySelector('.egg-card');
  let back = null;
  const show = (on) => {
    if (on) { back = document.activeElement; egg.hidden = false; requestAnimationFrame(() => egg.classList.add('show')); card.focus(); }
    else { egg.classList.remove('show'); setTimeout(() => { egg.hidden = true; }, 350); if (back) back.focus(); }
  };
  $('.brand').addEventListener('click', (e) => { e.preventDefault(); show(true); });
  $('#eggClose').addEventListener('click', () => show(false));
  egg.addEventListener('click', (e) => { if (e.target === egg) show(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !egg.hidden) show(false); });
}
const drawer = $('#drawer'), scrim = $('#scrim'), setBtn = $('#setBtn');
  document.body.append(drawer, scrim);           // fixed overlay: keep it out of transformed ancestors
  function openDrawer(on) {
    drawer.classList.toggle('open', on); scrim.classList.toggle('open', on);
    drawer.inert = !on; setBtn.setAttribute('aria-expanded', String(on));
    if (on) $('#drawerClose').focus(); else if (document.activeElement && drawer.contains(document.activeElement)) setBtn.focus();
  }
  setBtn.addEventListener('click', () => openDrawer(!drawer.classList.contains('open')));
  $('#drawerClose').addEventListener('click', () => openDrawer(false));
  scrim.addEventListener('click', () => openDrawer(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('open')) openDrawer(false); });

  // source tabs
  segmented($('#srcTabs'), (b) => setMode(b.dataset.src, true));
  // Hand finder (22 MB, only for the camera): fetch it as soon as someone heads for the
  // Camera tab, and on laptops/desktops once the models are ready, so the camera starts fast.
  // After loading, one detection on a blank frame prepares MediaPipe's GPU programs too.
  let handWarm = null;
  const prefetchHand = () => {
    if (handState === 'failed' || handWarm) return handWarm;
    handWarm = PSLHand.load('VIDEO').then(async () => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 480;
      c.getContext('2d').fillRect(0, 0, 640, 480);
      await PSLHand.detect(c, performance.now());
    }).catch(() => { handWarm = null; });
    return handWarm;
  };
  const camTab = $('#srcTabs [data-src=camera]');
  ['pointerenter', 'focus', 'pointerdown', 'touchstart'].forEach((ev) => camTab.addEventListener(ev, prefetchHand, { once: true, passive: true }));
  const saveData = navigator.connection && navigator.connection.saveData;
  if (matchMedia('(pointer: fine)').matches && !saveData) loadModels().then(() => setTimeout(prefetchHand, 1500)).catch(() => {});
  function setMode(m, byUser) {
    mode = m;
    setBtn.hidden = m === 'samples';
    if (m === 'samples') openDrawer(false);
    $('.demo').classList.toggle('cam', m === 'camera');
    if (byUser && m === 'camera') $('.input-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    upLab.hidden = m !== 'upload';
    if (m !== 'upload') lastUpload = null;
    drawScore();
    samplesBox.style.display = m === 'samples' ? '' : 'none';
    if (m !== 'camera') stopCamera();
    if (m === 'upload') { resetCards('choose an image'); stageImg.hidden = true; dropHint.hidden = false; truth.innerHTML = '<span>Drop, paste or choose a photo of a hand sign.</span>'; }
    if (m === 'samples') { if (current) showImage(sampleSrc(current.file), current); else $('button', thumbs)?.click(); }
    if (m === 'camera') startCamera();
  }

  stage.addEventListener('click', () => { if (mode === 'upload') fileIn.click(); });
  fileIn.addEventListener('change', () => fileIn.files[0] && useFile(fileIn.files[0]));
  function useFile(f) {
    if (!f.type.startsWith('image/')) return;
    if (mode !== 'upload') $('#srcTabs [data-src=upload]').click();
    showImage(URL.createObjectURL(f), null);
  }
  ['dragenter', 'dragover'].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); stage.classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); stage.classList.remove('dragging'); }));
  stage.addEventListener('drop', (e) => e.dataTransfer.files[0] && useFile(e.dataTransfer.files[0]));
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) useFile(f); });

  // ---------------------------------------------------------------- session score
  // Live accuracy for the visitor's own signs: only counted when they say which letter it is.
  const scoreBox = $('#score'), upLab = $('#upLab');
  $$('.letterSel').forEach((s) => C.forEach((c) => s.insertAdjacentHTML('beforeend', `<option value="${c.name}">${c.name} ${c.glyph}</option>`)));
  const blank = () => ({ tm: { n: 0, ok: 0 }, mn: { n: 0, ok: 0 } });
  let score = { commit: blank(), frame: blank(), upload: blank(), perLetter: {} };
  let lastUpload = null;
  const pct = (o) => (o.n ? `${o.ok}/${o.n} <small>(${Math.round((100 * o.ok) / o.n)}%)</small>` : '—');
  function drawScore() {
    const rows = [['Camera, committed letters', score.commit], ['Camera, every frame', score.frame], ['Uploads', score.upload]];
    let html = '<table><tr><th></th><th class="mn">MobileNetV2</th><th class="tm">Teachable M.</th></tr>' +
      rows.map(([k, o]) => `<tr><td>${k}</td><td>${pct(o.mn)}</td><td>${pct(o.tm)}</td></tr>`).join('');
    const letters = Object.keys(score.perLetter);
    if (letters.length) html += letters.map((l) => `<tr><td>&nbsp;&nbsp;${l} <bdi class="ur">${C[idxOf(l)].glyph}</bdi>, frames</td><td>${pct(score.perLetter[l].mn)}</td><td>${pct(score.perLetter[l].tm)}</td></tr>`).join('');
    $('#scoreBody').innerHTML = html + '</table>';
    const any = ['commit', 'frame', 'upload'].some((k) => score[k].mn.n);
    scoreBox.hidden = !(any || mode === 'camera' || mode === 'upload');
  }
  $('#scoreReset').addEventListener('click', () => { score = { commit: blank(), frame: blank(), upload: blank(), perLetter: {} }; if (lastUpload) lastUpload.scored = false; drawScore(); });
  function scoreFrame(target, raw, shownNow) {      // camera: one classified frame
    if (target < 0) return;
    const name = C[target].name;
    const pl = (score.perLetter[name] = score.perLetter[name] || blank());
    for (const k of ['mn', 'tm']) {
      score.frame[k].n++; pl[k].n++;
      if (raw[k] === target) { score.frame[k].ok++; pl[k].ok++; }
      if (shownNow[k] !== -1) { score.commit[k].n++; if (shownNow[k] === target) score.commit[k].ok++; }
    }
    drawScore();
  }
  function scoreUpload() {
    const ti = idxOf($('#upTarget').value);
    if (!lastUpload || ti < 0) return;
    if (!lastUpload.scored) {
      for (const [k, top] of [['mn', lastUpload.mnTop], ['tm', lastUpload.tmTop]]) { score.upload[k].n++; if (top === ti) score.upload[k].ok++; }
      lastUpload.scored = true; lastUpload.label = ti; drawScore();
    }
    render('mn', lastUpload.pm, ti, lat.mn.at(-1) || 0); render('tm', lastUpload.pt, ti, lat.tm.at(-1) || 0);
    const okM = lastUpload.mnTop === ti, okT = lastUpload.tmTop === ti;
    const v = okM && okT ? 'both correct' : okM ? 'only MobileNetV2 correct' : okT ? 'only Teachable Machine correct' : 'both wrong';
    truth.innerHTML = `<span>You said: <b>${C[ti].name} <bdi class="ur">${C[ti].glyph}</bdi></b> · MobileNetV2 read ${C[lastUpload.mnTop].name}, Teachable Machine read ${C[lastUpload.tmTop].name}</span><span class="verdict">${v}</span>`;
  }
  $('#upTarget').addEventListener('change', () => {
    if (lastUpload && lastUpload.scored) {   // relabelling an already-counted upload: undo its count first
      const old = lastUpload.label;
      if (old >= 0) for (const [k, top] of [['mn', lastUpload.mnTop], ['tm', lastUpload.tmTop]]) { score.upload[k].n--; if (top === old) score.upload[k].ok--; }
      lastUpload.scored = false;
    }
    scoreUpload();
    if (lastUpload) lastUpload.label = idxOf($('#upTarget').value);
  });

  // ---------------------------------------------------------------- camera
  // One frame is grabbed per tick and BOTH models get the same pixels. Each model keeps its
  // own preprocessing (preprocess.js). Optional hand framing (handcrop.js) only chooses the
  // region; it never changes a model. Live readouts are smoothed over ~1 s and say
  // "Uncertain" instead of naming a letter until a prediction is confident AND steady.
  const guide = $('#guide'), guideText = $('#guideText');
  const overlay = $('#overlay'), octx = overlay.getContext('2d');
  const camCtl = $('#camCtl');
  const opt = { frame: $('#optFrame'), flip: $('#optFlip'), tm: $('#optTM'), thr: $('#optThr'), diag: $('#optDiag'), expo: $('#optExpo'), mnres: $('#optMNRes'), cam: $('#optCam') };
  async function listCameras() {    // labels are only available after permission is granted
    try {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const cur = opt.cam.value;
      opt.cam.innerHTML = '<option value="">Default camera</option>' + cams.map((c, i) => `<option value="${c.deviceId}">${c.label || 'Camera ' + (i + 1)}</option>`).join('');
      opt.cam.value = cams.some((c) => c.deviceId === cur) ? cur : '';
      opt.cam.closest('label').hidden = cams.length < 2;
    } catch (e) { /* enumerateDevices unsupported: keep default */ }
  }
  opt.cam.addEventListener('change', () => { if (mode === 'camera') { stopCamera(); startCamera(); } });
  const grab = document.createElement('canvas'), gctx = grab.getContext('2d', { willReadFrequently: true });
  const diagBox = $('#diag');
  let camGen = 0, handState = 'unknown', lastFrame = null, lastDet = null;
  // recent handedness as it appears in the classified (possibly mirrored) image; informational
  const orient = { votes: [] };
  const resetOrient = () => { orient.votes = []; };
  const orientHint = () => {
    if (orient.votes.length < 15) return '';
    const right = orient.votes.filter((h) => h === 'Right').length / orient.votes.length;
    return right < 0.25 ? 'Your hand looks reversed compared with the training photos: try the other Orientation setting.' : '';
  };

  function setGuide(state, hold = 0, text) {
    guide.dataset.state = state;
    guide.style.setProperty('--hold', Math.min(1, hold).toFixed(3));
    guideText.textContent = text || (state === 'lock' ? 'Holding steady' : state === 'settle' ? 'Hold still…' : 'Show one hand to the camera');
  }
  opt.thr.addEventListener('input', () => ($('#thrOut').textContent = Math.round(opt.thr.value * 100) + '%'));
  opt.diag.addEventListener('change', () => { diagBox.hidden = !(opt.diag.checked && mode === 'camera'); });
  for (const k of ['frame', 'flip', 'tm', 'expo', 'mnres']) opt[k].addEventListener('change', () => { stab.mn.reset(); stab.tm.reset(); resetOrient(); });
  // preview orientation = model-input orientation
  const syncPreview = () => video.classList.toggle('raw', opt.flip.value !== 'mirror');
  opt.flip.addEventListener('change', syncPreview); syncPreview();
  C.forEach((c) => $('#dLabel').insertAdjacentHTML('beforeend', `<option value="${c.name}">${c.name} ${c.glyph}</option>`));

  // Rolling-window stabiliser for one model.
  function stabiliser() {
    // WINDOW: smoothing span. Slow devices still average at least MIN_FRAMES frames
    // (up to MAX_SPAN ms old) so they can reach a decision.
    // The shown scores are an exponential moving average of the model's own outputs
    // (time constant TAU): every frame counts, older ones fade out smoothly, so the bars do
    // not jump when a frame drops out of a fixed window. Nothing is added or rescaled: the
    // average of probabilities is still a probability distribution from the model.
    const WINDOW = 800, MAX_SPAN = 2500, HOLD = 400, MIN_FRAMES = 3, MIN_STABILITY = 0.6, RELEASE = 0.1, TAU = 350;
    let buf = [], cand = -1, since = 0, shown = -1, ema = null, lastT = 0;
    return {
      reset() { buf = []; cand = -1; since = 0; shown = -1; ema = null; },
      push(p, now, thr) {
        buf.push({ t: now, p, k: argmax(p) });
        buf = buf.filter((b, i) => now - b.t <= WINDOW || (i >= buf.length - MIN_FRAMES && now - b.t <= MAX_SPAN));
        if (!ema) ema = p.slice();
        else { const a = 1 - Math.exp(-(now - lastT) / TAU); ema = ema.map((v, i) => v + a * (p[i] - v)); }
        lastT = now;
        const mean = ema.slice();
        const k = argmax(mean), conf = mean[k];
        const stability = buf.filter((b) => b.k === k).length / buf.length;   // share of raw frames agreeing
        if (k !== cand) { cand = k; since = now; }
        const held = now - since;
        // hysteresis: keep a shown letter while it stays on top and near the threshold
        if (shown !== -1 && (k !== shown || conf < thr - RELEASE || stability < MIN_STABILITY - RELEASE)) shown = -1;
        if (shown === -1 && buf.length >= MIN_FRAMES && conf >= thr && stability >= MIN_STABILITY && held >= HOLD) shown = k;
        const top3 = mean.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
        return { mean, k, conf, stability, held, hold: HOLD, shown, top3, n: buf.length };
      },
    };
  }
  const stab = { mn: stabiliser(), tm: stabiliser() };

  function renderLive(k, st, ms) {
    const card = cards[k];
    const uncertain = st.shown === -1;
    render(k, st.mean, -1, ms, uncertain ? {
      glyph: '?', name: `Uncertain<small>best guess ${C[st.k].name}, not yet confident</small>`,
      conf: `${(st.conf * 100).toFixed(0)}%<small>below threshold or unsteady</small>`,
    } : null, true);
    card.classList.toggle('uncertain', uncertain);
    const meta = $('.livemeta', card); meta.hidden = false;
    meta.innerHTML =
      `<span>Top 3: ${st.top3.map(([v, i]) => `${C[i].name} ${(v * 100).toFixed(0)}%`).join(' · ')}</span>` +
      `<span class="stab">stability ${(st.stability * 100).toFixed(0)}%<i style="--s:${st.stability.toFixed(2)}"></i></span>` +
      `<span>${ms.toFixed(1)} ms forward pass · averaged over ~0.35 s (${st.n} frame${st.n > 1 ? 's' : ''} in the last ${(0.8).toFixed(1)} s)</span>`;
  }

  // Map a box in grab-space (possibly mirrored) to the on-screen stage (video is shown mirrored, cover-fit).
  function drawOverlay(box, vw, vh, mirrored, state) {
    const r = overlay.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    overlay.width = Math.round(r.width * dpr); overlay.height = Math.round(r.height * dpr);
    octx.clearRect(0, 0, overlay.width, overlay.height);
    if (!box) return;
    const s = Math.min(r.width / vw, r.height / vh), ox = (r.width - vw * s) / 2, oy = (r.height - vh * s) / 2;   // video is contain-fit (whole frame shown)
    // the preview shows the same orientation as the classified image, so the box maps directly
    const left = ox + box.x * s;
    octx.save(); octx.scale(dpr, dpr);
    octx.setLineDash([7, 5]); octx.lineWidth = 2;
    octx.strokeStyle = state === 'ok' ? 'rgba(255,255,255,.95)' : 'rgba(255,190,120,.95)';
    octx.strokeRect(left, oy + box.y * s, box.w * s, box.h * s);
    octx.restore();
  }

  async function runModels(px, wantDiag) {
    const m = await loadModels();
    const prepTM = opt.tm.value === 'native' ? PSLPre.forTeachableMachineNative : PSLPre.forTeachableMachine;
    const prepMN = opt.mnres.value === 'aa' ? PSLPre.forMobileNetV2Antialiased : PSLPre.forMobileNetV2;
    const out = {};
    for (const [k, prep] of [['mn', prepMN], ['tm', prepTM]]) {
      const x = prep(px); await x.data();
      let diag = null;
      if (wantDiag) {
        const [mn, mx] = tf.tidy(() => [x.min().dataSync()[0], x.max().dataSync()[0]]);
        diag = { img: PSLPre.inputToImageData(x), shape: x.shape, dtype: x.dtype, min: mn, max: mx };
      }
      const t0 = performance.now();
      const y = m[k].predict(x); const p = Array.from(await y.data());   // async read-back: does not freeze the page
      const ms = performance.now() - t0; tf.dispose([x, y]);
      lat[k].push(ms); if (lat[k].length > 40) lat[k].shift();
      out[k] = { p, ms, diag };
    }
    updateLiveLatency();
    return out;
  }

  const letter = (i) => `<b>${C[i].name} <bdi class="ur">${C[i].glyph}</bdi></b>`;
  const dlog = [];
  let prevRaw = { mn: -1, tm: -1 }, prevShown = { mn: -1, tm: -1 };
  $('#camTarget').addEventListener('change', () => { prevShown = { mn: -1, tm: -1 }; stab.mn.reset(); stab.tm.reset(); });

  let lastVideoTime = -1;
  // keep the guide corners on the picture itself (the video is contain-fit, with empty bands around it)
  function fitGuide(vw, vh) {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    const s = Math.min(r.width / vw, r.height / vh), w = vw * s, h = vh * s;
    guide.style.inset = `${((r.height - h) / 2).toFixed(1)}px ${((r.width - w) / 2).toFixed(1)}px`;
  }
  async function frameTick(gen) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh || video.readyState < 2) return;            // no decoded frame yet
    if (video.currentTime === lastVideoTime) return;          // same frame as last tick: skip
    lastVideoTime = video.currentTime;
    fitGuide(vw, vh);
    const t0 = performance.now();
    if (grab.width !== vw || grab.height !== vh) { grab.width = vw; grab.height = vh; }
    gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.drawImage(video, 0, 0, vw, vh);   // raw camera pixels

    let det = null, dms = 0;
    const useHand = opt.frame.value === 'hand' && handState !== 'failed';
    if (useHand) {
      const d0 = performance.now();
      try { det = await PSLHand.detect(grab, d0); handState = 'ok'; }
      catch (e) { console.error(e); handState = 'failed'; setStatus('Hand finder could not start on this device; using the whole camera view.', false); }
      dms = performance.now() - d0;
      if (gen !== camGen) return;
    }
    // Orientation is a manual setting and never changes between frames. Default: mirrored,
    // so the models see exactly the on-screen preview. Evidence: MediaPipe (which assumes
    // selfie-mirrored input) labels 123/124 test photos "Right"; a right hand in a mirrored
    // selfie view is also "Right". The handedness guess is only used for a hint below.
    const mirrored = opt.flip.value === 'mirror';
    if (det) {
      // det comes from the raw frame; mirroring the frame swaps the handedness label
      orient.votes.push(mirrored ? (det.handedness === 'Left' ? 'Right' : 'Left') : det.handedness);
      if (orient.votes.length > 30) orient.votes.shift();
    }
    if (mirrored) { gctx.setTransform(-1, 0, 0, 1, vw, 0); gctx.drawImage(video, 0, 0, vw, vh); gctx.setTransform(1, 0, 0, 1, 0, 0); }
    if (det && mirrored) det.box = { ...det.box, x: vw - det.box.x - det.box.w };

    let crop, feedback = 'ok', hint = '';
    if (useHand && handState === 'ok') {
      if (det) lastDet = { det, t: t0, mirrored };
      else if (lastDet && t0 - lastDet.t < 400 && lastDet.mirrored === mirrored) det = lastDet.det;   // brief detector miss: reuse the last box
      if (!det) {
        stab.mn.reset(); stab.tm.reset(); drawOverlay(null, vw, vh, mirrored);
        setGuide('search', 0, 'No hand found');
        truth.innerHTML = '<span>No hand found. Hold one hand up, palm or back towards the camera, with your wrist in view.</span><span class="verdict">searching</span>';
        for (const k of ['mn', 'tm']) { cards[k].classList.add('uncertain'); }
        if (opt.diag.checked) diagShow({ vw, vh, mirrored, det, crop: null, dms, t0 });
        return;
      }
      crop = PSLHand.cropFor(det, vw, vh);
      const side = Math.max(det.box.w, det.box.h);
      if (side < 0.18 * Math.min(vw, vh)) { feedback = 'far'; hint = 'Move your hand closer to the camera'; }
      else if (crop.shrunk > 0.15) { feedback = 'edge'; hint = 'Move your hand towards the centre / a little further back'; }
    } else {
      const want = 3 / 4; let w = vw, h = vh;   // the stage is 3:4 cover-fit: classify the visible region
      if (vw / vh > want) w = Math.round(vh * want); else h = Math.round(vw / want);
      crop = { x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2), w, h, shrunk: 0 };
      hint = 'Fill most of the view with your hand';
    }
    drawOverlay(crop, vw, vh, mirrored, feedback);
    let px = gctx.getImageData(crop.x, crop.y, crop.w, crop.h);
    // Exposure: the dataset photos are bright (mean luminance 165/255). Dim webcam images
    // push both models towards "Pay" (validation/REPORT.md §10), so the region is brightened.
    const rawLum = PSLPre.lumaMean(px);
    let gain = 1;
    if (opt.expo.checked) { const e = PSLPre.normaliseExposure(px); px = e.img; gain = e.gain; }
    if (feedback === 'ok' && rawLum < 60) { feedback = 'dark'; hint = 'Too dark: add light in front of you'; }
    lastFrame = { px, crop, mirrored, vw, vh, det, rawLum, gain };
    const pre = performance.now() - t0 - dms;
    const r = await runModels(px, opt.diag.checked);
    if (gen !== camGen) return;

    const now = performance.now(), thr = +opt.thr.value;
    const sm = stab.mn.push(r.mn.p, now, thr), st = stab.tm.push(r.tm.p, now, thr);
    // session score: per-frame top-1, and one attempt each time a model commits to a new letter
    const commit = {};
    for (const [k, s] of [['mn', sm], ['tm', st]]) { commit[k] = s.shown !== -1 && s.shown !== prevShown[k] ? s.shown : -1; prevShown[k] = s.shown; }
    scoreFrame(idxOf($('#camTarget').value), { mn: argmax(r.mn.p), tm: argmax(r.tm.p) }, commit);
    renderLive('mn', sm, r.mn.ms); renderLive('tm', st, r.tm.ms); if (!performance.getEntriesByName('cam:first').length) performance.mark('cam:first');
    lastFrame.r = r; lastFrame.sm = sm; lastFrame.st = st;

    const anyShown = sm.shown !== -1 || st.shown !== -1;
    const lead = sm.conf >= st.conf ? sm : st;
    if (feedback !== 'ok') setGuide('search', 0, hint);
    else if (anyShown) setGuide('lock', 1);
    else setGuide('settle', Math.min(lead.held / lead.hold, 1));
    if (sm.shown !== -1 && st.shown !== -1) {
      truth.innerHTML = sm.shown === st.shown
        ? `<span>${letter(sm.shown)}: both models agree</span><span class="verdict">steady</span>`
        : `<span><span class="mn">MobileNetV2</span> says ${letter(sm.shown)}, <span class="tm">Teachable Machine</span> says ${letter(st.shown)}</span><span class="verdict">split decision</span>`;
    } else if (anyShown) {
      const [who, s, other] = sm.shown !== -1 ? ['<span class="mn">MobileNetV2</span>', sm, 'Teachable Machine'] : ['<span class="tm">Teachable Machine</span>', st, 'MobileNetV2'];
      truth.innerHTML = `<span>${who} reads ${letter(s.shown)}; ${other} is uncertain</span><span class="verdict">partial</span>`;
    } else {
      truth.innerHTML = `<span>${hint && feedback !== 'ok' ? hint + '. ' : ''}Uncertain: hold the sign still. ${orientHint()}</span><span class="verdict">uncertain</span>`;
    }
    for (const k of ['mn', 'tm']) {
      const raw = argmax(r[k].p);
      if (raw !== prevRaw[k]) { dlog.unshift(`${(now / 1000).toFixed(1)}s ${k === 'mn' ? 'MNV2' : 'TM  '} raw top-1 → ${C[raw].name} (${(r[k].p[raw] * 100).toFixed(0)}%)`); prevRaw[k] = raw; }
    }
    dlog.length = Math.min(dlog.length, 40);
    if (opt.diag.checked) diagShow({ vw, vh, mirrored, det, crop, dms, pre, t0, r, sm, st });
  }

  function fit(canvas, img) {   // draw ImageData into a canvas (letterboxed to its size)
    const c = canvas.getContext('2d');
    const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height;
    tmp.getContext('2d').putImageData(img, 0, 0);
    if (canvas.id === 'dMN' || canvas.id === 'dTM') { c.putImageData(img, 0, 0); return; }
    const S = 320; canvas.width = S; canvas.height = S;
    const s = Math.min(S / img.width, S / img.height);
    c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, S, S);
    c.drawImage(tmp, (S - img.width * s) / 2, (S - img.height * s) / 2, img.width * s, img.height * s);
    return { s, ox: (S - img.width * s) / 2, oy: (S - img.height * s) / 2 };
  }
  function diagShow(d) {
    const raw = gctx.getImageData(0, 0, d.vw, d.vh);
    const g = fit($('#dRaw'), raw);
    if (d.crop) {
      const c = $('#dRaw').getContext('2d'); c.setLineDash([5, 4]); c.strokeStyle = '#c96442'; c.lineWidth = 2;
      c.strokeRect(g.ox + d.crop.x * g.s, g.oy + d.crop.y * g.s, d.crop.w * g.s, d.crop.h * g.s);
    }
    $('#dRawCap').textContent = `frame ${d.vw}×${d.vh} · ${d.mirrored ? 'mirrored (as on screen)' : 'not mirrored'}`;
    if (!d.r) { $('#dInfo').textContent = `no hand detected (detector ${d.dms.toFixed(1)} ms)`; return; }
    if (!d.r.mn.diag || !d.r.tm.diag) return;   // frame started before diagnostics were switched on
    fit($('#dCrop'), lastFrame.px);
    $('#dCropCap').textContent = `region ${d.crop.w}×${d.crop.h} at (${d.crop.x},${d.crop.y})`;
    fit($('#dMN'), d.r.mn.diag.img); fit($('#dTM'), d.r.tm.diag.img);
    const s = (x) => `${JSON.stringify(x.shape)} ${x.dtype}, min ${x.min.toFixed(3)}, max ${x.max.toFixed(3)}`;
    $('#dMNCap').textContent = `MobileNetV2 input: stretch, ${opt.mnres.value === 'aa' ? 'antialiased bilinear' : 'bilinear'}, /127.5−1`;
    $('#dTMCap').textContent = `TM input: ${opt.tm.value === 'native' ? 'centre square, bicubic' : 'stretch, bicubic'}, /127.5−1`;
    $('#dInfo').textContent = [
      `backend        ${tf.getBackend()}`,
      `framing        ${opt.frame.value}${handState === 'failed' ? ' (hand finder failed → whole view)' : ''}`,
      `hand           ${d.det ? `${d.det.handedness} ${(d.det.score ?? 0).toFixed(2)}, box ${Math.round(d.det.box.w)}×${Math.round(d.det.box.h)}` : '—'}`,
      `MNV2 input     ${s(d.r.mn.diag)}`,
      `TM input       ${s(d.r.tm.diag)}`,
      `channel order  RGB (canvas RGBA, alpha dropped)`,
      `brightness     region ${lastFrame.rawLum.toFixed(0)}/255 → ×${lastFrame.gain.toFixed(2)}${opt.expo.checked ? '' : ' (auto exposure off)'} · dataset ${PSLPre.DATASET_LUMA}`,
      `hand finder    ${d.dms.toFixed(1)} ms`,
      `crop+read      ${d.pre.toFixed(1)} ms`,
      `MNV2 forward   ${d.r.mn.ms.toFixed(1)} ms`,
      `TM forward     ${d.r.tm.ms.toFixed(1)} ms (incl. JS bicubic resize before)`,
      `threshold      ${Math.round(opt.thr.value * 100)}%`,
      `orientation    ${d.mirrored ? 'mirrored = preview' : 'not mirrored'} · hand looks ${orient.votes.length ? Math.round(100 * orient.votes.filter((h) => h === 'Right').length / orient.votes.length) + '% like the training photos (Right)' : '—'}`,
      `models agree   ${argmax(d.r.mn.p) === argmax(d.r.tm.p) ? 'yes (raw top-1)' : 'no (raw top-1)'} · shown: MNV2 ${d.sm.shown === -1 ? 'Uncertain' : C[d.sm.shown].name}, TM ${d.st.shown === -1 ? 'Uncertain' : C[d.st.shown].name}`,
      `stable         MNV2 ${(d.sm.stability * 100).toFixed(0)}% · TM ${(d.st.stability * 100).toFixed(0)}% of recent frames agree`,
    ].join('\n');
    $('#dProbs').textContent = 'idx class    MNV2 raw  smooth | TM raw  smooth\n' + C.map((c, i) =>
      `${String(i).padStart(2)}  ${c.name.padEnd(5)} ${(d.r.mn.p[i] * 100).toFixed(1).padStart(6)}% ${(d.sm.mean[i] * 100).toFixed(1).padStart(6)}% | ${(d.r.tm.p[i] * 100).toFixed(1).padStart(5)}% ${(d.st.mean[i] * 100).toFixed(1).padStart(6)}%`).join('\n');
    $('#dLog').textContent = 'top-1 changes (newest first)\n' + dlog.join('\n');
  }

  let consented = false;
  $('#dSave').addEventListener('click', async () => {
    if (!lastFrame || !lastFrame.r) { alert('No classified frame yet.'); return; }
    if (!consented && !confirm('Save the current camera frame and the region the models saw as image files on this device? Nothing is uploaded.')) return;
    consented = true;
    const lab = $('#dLabel').value || 'unlabelled', ts = new Date().toISOString().replace(/[:.]/g, '-');
    const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    const png = (img) => new Promise((res) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(img, 0, 0); c.toBlob(res, 'image/png'); });
    const f = lastFrame;
    dl(await png(f.px), `psl-${ts}-region-${lab}.png`);
    dl(await png(gctx.getImageData(0, 0, f.vw, f.vh)), `psl-${ts}-frame-${lab}.png`);
    dl(new Blob([JSON.stringify({ label: lab === 'unlabelled' ? null : lab, classes: C.map((c) => c.name), mirrored: f.mirrored, crop: f.crop, frame: [f.vw, f.vh],
      settings: { framing: opt.frame.value, orientation: opt.flip.value, tmInput: opt.tm.value, threshold: +opt.thr.value }, backend: tf.getBackend(),
      mn: f.r.mn.p, tm: f.r.tm.p, mnSmoothed: f.sm.mean, tmSmoothed: f.st.mean }, null, 1)], { type: 'application/json' }), `psl-${ts}-outputs-${lab}.json`);
  });

  // One camera request at a time: a second getUserMedia while the first is pending (e.g. a
  // tab switch during the permission prompt) makes some systems refuse both. If the first
  // try fails for a reason other than permission, retry once with the plainest request.
  let camRequest = null, pausedByHide = false;
  function openCamera() {
    if (camRequest) return camRequest;
    camRequest = (async () => {
      try {
        const id = opt.cam.value;
        return await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 960 }, ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }) }, audio: false });
      } catch (e) {
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e;
        console.warn('camera: first attempt failed, retrying with { video: true }', e);
        await new Promise((r) => setTimeout(r, 500));
        return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    })();
    camRequest.finally(() => { camRequest = null; }).catch(() => {});
    return camRequest;
  }
  function resetCards(text) {   // clear results from another tab so they can't be mistaken for camera output
    setCardSource('—');
    for (const k of ['mn', 'tm']) {
      const card = cards[k];
      card.classList.add('idle'); card.classList.remove('uncertain');
      const g = $('.top .g span', card);
      g.textContent = '·'; g.dataset.next = '';
      $('.top .name', card).innerHTML = `—<small>${text}</small>`;
      $('.top .conf', card).innerHTML = '—<small>confidence</small>';
      $$('.bar', card).forEach((b) => { $('i', b).style.width = '0%'; $('.v', b).textContent = '—'; b.classList.remove('lead', 'truth-row'); });
      $('.lat', card).textContent = '—';
      $('.livemeta', card).hidden = true;
    }
  }

  async function startCamera() {
    const gen = ++camGen;
    pausedByHide = false;
    resetCards('waiting for the camera');
    stageImg.hidden = true; dropHint.hidden = true; camCtl.hidden = false;
    diagBox.hidden = !opt.diag.checked;
    truth.innerHTML = '<span>Starting the camera…</span><span class="verdict">live</span>';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      truth.innerHTML = '<span>This browser cannot use a camera here (it needs https or localhost). Try Upload instead.</span>'; return;
    }
    performance.mark('cam:start');
    loadModels().catch(() => {});
    if (opt.frame.value === 'hand' && handState !== 'failed') prefetchHand();   // in parallel with the camera prompt
    let stream;
    try {
      stream = await openCamera();
    } catch (e) {
      if (gen !== camGen || mode !== 'camera') return;
      const n = e && e.name;
      const why = n === 'NotAllowedError' || n === 'SecurityError' ? 'Camera permission was denied. Allow the camera for this site in the address bar, then press Try again.'
        : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'No camera was found.'
        : n === 'NotReadableError' || n === 'AbortError' ? 'The camera is busy. Close other apps or tabs that use it, then press Try again.'
        : 'The camera could not start.';
      truth.innerHTML = `<span>${why} <small class="err">(${n || 'Error'}: ${(e && e.message) || 'no details'})</small></span><button class="verdict retry" id="camRetry">Try again</button>`;
      $('#camRetry').addEventListener('click', () => startCamera());
      return;
    }
    if (gen !== camGen || mode !== 'camera') { stream.getTracks().forEach((t) => t.stop()); return; }
    camStream = stream; performance.mark('cam:stream');
    video.srcObject = stream; video.hidden = false; overlay.hidden = false;
    try { await video.play(); } catch (e) { /* autoplay with muted video normally succeeds */ }
    guide.hidden = false; setGuide('search', 0, 'Loading the models…');
    await loadModels(); performance.mark('cam:models');
    if (opt.frame.value === 'hand' && handState !== 'failed') {
      setGuide('search', 0, 'Loading the hand finder…');
      try { await PSLHand.load('VIDEO'); } catch (e) { console.error(e); handState = 'failed'; setStatus('Hand finder unavailable; using the whole camera view.', false); }
    }
    performance.mark('cam:hand'); lastDet = null; stab.mn.reset(); stab.tm.reset(); dlog.length = 0; prevRaw = { mn: -1, tm: -1 }; resetOrient(); lastVideoTime = -1;
    setCardSource('Live camera');
    listCameras();
    setTMNote();
    const loop = async () => {
      if (gen !== camGen || !camStream) return;
      const t = performance.now();
      try { await frameTick(gen); } catch (e) { console.error(e); }
      if (gen !== camGen) return;
      camTimer = setTimeout(loop, Math.max(30, 110 - (performance.now() - t)));   // ≈9 fps when the device keeps up
    };
    loop();
  }
  function setTMNote() {
    $('.prepnote', cards.tm).textContent = mode === 'camera' && opt.tm.value === 'native' ? 'input 224 × 224, centre square, bicubic' : 'input 224 × 224, bicubic';
  }
  opt.tm.addEventListener('change', setTMNote);
  function stopCamera() {
    camGen++;
    clearTimeout(camTimer);
    if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
    video.srcObject = null;
    video.hidden = true; guide.hidden = true; overlay.hidden = true; camCtl.hidden = true; diagBox.hidden = true;
    for (const k of ['mn', 'tm']) { cards[k].classList.remove('uncertain'); $('.livemeta', cards[k]).hidden = true; }
    setTMNote();
  }
  // release the camera when the tab is hidden; resume when it comes back
  document.addEventListener('visibilitychange', () => {
    if (mode !== 'camera') return;
    if (document.hidden) { if (camStream) { stopCamera(); pausedByHide = true; } }   // never interrupt a start in progress
    else if (pausedByHide) startCamera();
  });
  addEventListener('pagehide', () => stopCamera());

  // ================================================================ evaluation: published vs live
  // Every results chart reads from S(): either the published Python evaluation (js/data.js)
  // or a run of both models over the 124 test images in this browser ("Live").
  function computeStats(rows) {            // rows: [{ label, tm, mn }] as class indices
    const out = { total: rows.length };
    for (const m of ['tm', 'mn']) {
      const M = C.map(() => C.map(() => 0));
      rows.forEach((r) => M[r.label][r[m]]++);
      const perClass = {}; let P = 0, R = 0, F = 0, WF = 0, correct = 0;
      C.forEach((c, i) => {
        const tp = M[i][i], row = M[i].reduce((a, b) => a + b, 0), col = M.reduce((a, r) => a + r[i], 0);
        const p = col ? tp / col : 0, r = row ? tp / row : 0, f = p + r ? (2 * p * r) / (p + r) : 0;
        perClass[c.name] = [p, r, f]; P += p; R += r; F += f; WF += f * row; correct += tp;
      });
      const n = C.length, N = rows.length || 1;
      out[m] = { confusion: M, perClass, overall: { correct, accuracy: (100 * correct) / N, precision: (100 * P) / n, recall: (100 * R) / n, f1: (100 * F) / n, wf1: (100 * WF) / N } };
    }
    let both = 0, neither = 0, tmOnly = 0, mnOnly = 0;
    rows.forEach((r) => { const a = r.tm === r.label, b = r.mn === r.label; if (a && b) both++; else if (!a && !b) neither++; else if (a) tmOnly++; else mnOnly++; });
    out.mcnemar = { both, neither, tmOnly, mnOnly, p: mcnemarExact(tmOnly, mnOnly) };
    return out;
  }
  function mcnemarExact(b, c) {            // two-sided exact binomial test on discordant pairs
    const n = b + c; if (!n) return 1;
    let lg = [0]; for (let i = 1; i <= n; i++) lg[i] = lg[i - 1] + Math.log(i);
    let s = 0; for (let k = 0; k <= Math.min(b, c); k++) s += Math.exp(lg[n] - lg[k] - lg[n - k] - n * Math.LN2);
    return Math.min(1, 2 * s);
  }
  const SRC = {
    cur: 'pub', live: null,
    pub: {
      total: D.overall.total, mcnemar: D.mcnemar,
      tm: { confusion: D.confusion.tm, overall: D.overall.tm, perClass: Object.fromEntries(C.map((c) => [c.name, D.perClass[c.name].tm])) },
      mn: { confusion: D.confusion.mn, overall: D.overall.mn, perClass: Object.fromEntries(C.map((c) => [c.name, D.perClass[c.name].mn])) },
      pred: (p) => ({ tm: p.tmRef, mn: p.mnRef }),
    },
  };
  const S = () => SRC[SRC.cur];
  const srcListeners = [];
  const onSource = (fn) => srcListeners.push(fn);
  function setSource(s) {
    SRC.cur = s;
    $$('[data-src-tag]').forEach((n) => { n.textContent = s === 'live' ? `Live: computed in this browser · ${SRC.live.when}` : 'Published figures'; n.classList.toggle('is-live', s === 'live'); });
    srcListeners.forEach((f) => f());
  }
  window.PSLStats = { computeStats, SRC };   // exposed for tools/ checks

  // Live test-set run: both models, research-protocol preprocessing, the 124 bundled images.
  (() => {
    const btn = $('#runTest'), note = $('#srcNote'), liveBtn = $('#srcCtl [data-s=live]');
    liveBtn.disabled = true;
    segmented($('#srcCtl'), (b) => setSource(b.dataset.s));
    const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('could not load ' + src)); i.src = src; });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const label = btn.textContent;
      try {
        await ready;
        btn.textContent = 'Loading models…';
        const m = await loadModels();
        const rows = [], ms = { tm: [], mn: [] }, preds = new Map();
        for (let i = 0; i < PRED.length; i++) {
          const p = PRED[i];
          btn.textContent = `Scoring image ${i + 1} of ${PRED.length}…`;
          const px = PSLPre.pixels(await loadImage(sampleSrc(p.file)));
          const r = {};
          for (const [k, prep] of [['tm', PSLPre.forTeachableMachine], ['mn', PSLPre.forMobileNetV2]]) {
            const x = prep(px); x.dataSync();
            const t0 = performance.now();
            const y = m[k].predict(x); const pr = y.dataSync();
            ms[k].push(performance.now() - t0); tf.dispose([x, y]);
            r[k] = argmax(pr);
          }
          rows.push({ label: idxOf(p.label), tm: r.tm, mn: r.mn });
          preds.set(p.file, { tm: C[r.tm].name, mn: C[r.mn].name });
          if (i % 3 === 2) await new Promise((res) => setTimeout(res, 0));   // keep the page responsive
        }
        const st = computeStats(rows);
        const agree = { tm: PRED.filter((p) => preds.get(p.file).tm === p.tmRef).length, mn: PRED.filter((p) => preds.get(p.file).mn === p.mnRef).length };
        SRC.live = { ...st, pred: (p) => preds.get(p.file), when: new Date().toLocaleTimeString(), ms: { tm: median(ms.tm), mn: median(ms.mn) }, agree };
        ms.tm.forEach((v) => lat.tm.push(v)); ms.mn.forEach((v) => lat.mn.push(v));
        lat.tm.splice(0, Math.max(0, lat.tm.length - 40)); lat.mn.splice(0, Math.max(0, lat.mn.length - 40));
        updateLiveLatency();
        liveBtn.disabled = false;
        if (SRC.cur === 'live') setSource('live'); else liveBtn.click();
        note.innerHTML = `Live run at ${SRC.live.when} (${tf.getBackend()}): MobileNetV2 <b>${st.mn.overall.correct}/${st.total}</b>, Teachable Machine <b>${st.tm.overall.correct}/${st.total}</b>. ` +
          `It matches the published per-image predictions on ${agree.mn}/${st.total} (MobileNetV2) and ${agree.tm}/${st.total} (Teachable Machine) images. ` +
          `Median forward pass: ${SRC.live.ms.mn.toFixed(1)} ms and ${SRC.live.ms.tm.toFixed(1)} ms. The images on this page are 360 px copies of the test photos, so a few borderline ones can come out differently from the published full-resolution run. Switch back to "Published" for the paper's figures.`;
        btn.textContent = 'Run again';
      } catch (e) {
        console.error(e); note.textContent = 'The live run failed: ' + e.message; btn.textContent = label;
      } finally { btn.disabled = false; }
    });
  })();

  // ================================================================ tie dots
  const tip = $('#tip');
  function placeTip(e, html) {
    tip.innerHTML = html; tip.style.opacity = 1;
    const x = Math.min(innerWidth - 150, e.clientX + 16), y = Math.min(innerHeight - 220, e.clientY + 16);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const hideTip = () => (tip.style.opacity = 0);

  ready.then(() => {
    const svg = $('#dots svg');
    const pr = (p) => S().pred(p);
    const groups = [
      { key: 'both', test: (p) => pr(p).tm === p.label && pr(p).mn === p.label, x: 16, y: 54, cols: 10, fill: 'var(--ink-2)', label: 'both correct' },
      { key: 'mn', test: (p) => pr(p).tm !== p.label && pr(p).mn === p.label, x: 318, y: 54, cols: 5, fill: 'var(--clay)', label: 'MobileNetV2 only' },
      { key: 'tm', test: (p) => pr(p).tm === p.label && pr(p).mn !== p.label, x: 318, y: 176, cols: 5, fill: 'var(--olive)', label: 'Teachable M. only' },
      { key: 'no', test: (p) => pr(p).tm !== p.label && pr(p).mn !== p.label, x: 318, y: 298, cols: 5, fill: 'var(--rule-2)', label: 'both wrong' },
    ];
    const S0 = 25.5;
    const dots = [];
    PRED.forEach((p, i) => {
      const g = groups.find((g) => g.test(p));
      const k = (g.n = (g.n || 0) + 1) - 1;
      const c = el('circle', { r: 8.5, cx: 40 + (i % 12) * 32.7, cy: 40 + Math.floor(i / 12) * 34, fill: 'var(--rule)' }, svg);
      c.style.cursor = 'default';
      c.addEventListener('mousemove', (e) => {
        const ok = (v) => (v === p.label ? '✓' : '✗ ' + v);
        placeTip(e, `<img src="${sampleSrc(p.file)}" style="width:120px;height:150px;object-fit:cover;border-radius:7px;margin-bottom:8px"><b style="color:var(--ink)">${p.label}</b> · ${p.file.split('-')[0]}<br><span class="mn">MNV2 ${ok(pr(p).mn)}</span><br><span class="tm">TM ${ok(pr(p).tm)}</span>`);
      });
      c.addEventListener('mouseleave', hideTip);
      dots.push({ c, g, k, i });
    });
    for (const g of groups) {
      g.t = el('text', { x: g.x - 8, y: g.y - 26, class: 'lbl', text: `${g.label} · ${g.n}` }, svg);
    }
    const place = () => {
      for (const d of dots) {
        d.c.style.transitionDelay = reduce ? '0s' : `${(d.k * 14) + (d.g.key === 'both' ? 0 : 300)}ms`;
        d.c.setAttribute('cx', d.g.x + (d.k % d.g.cols) * S0);
        d.c.setAttribute('cy', d.g.y + Math.floor(d.k / d.g.cols) * S0);
        d.c.setAttribute('fill', d.g.fill);
      }
    };
    onSource(() => {
      groups.forEach((g) => (g.n = 0));
      for (const d of dots) { d.g = groups.find((g) => g.test(PRED[d.i])); d.k = (d.g.n = d.g.n + 1) - 1; }
      groups.forEach((g) => (g.t.textContent = `${g.label} · ${g.n}`));
      if ($('#dots').classList.contains('grouped')) place();
    });
    reveal($('#dots'), () => {
      setTimeout(() => {
        $('#dots').classList.add('grouped');
        place();
      }, 350);
    });
  });

  // tie headline text follows the source
  onSource(() => {
    const s = S(), mc = s.mcnemar, t = s.tm.overall.correct, m = s.mn.overall.correct, n = s.total;
    $('#tieLede').textContent = SRC.cur === 'live'
      ? `In this browser, MobileNetV2 got ${m} and Teachable Machine got ${t} of the ${n} test images right.`
      : `Each model got ${m} of the ${n} test images right.`;
    [['#lgBoth', mc.both], ['#lgMN', mc.mnOnly], ['#lgTM', mc.tmOnly], ['#lgNo', mc.neither]].forEach(([id, v]) => ($(id).textContent = v));
    const dis = mc.tmOnly + mc.mnOnly;
    $('#tieQuote').innerHTML = `Of the ${dis} images where they disagree, MobileNetV2 wins ${mc.mnOnly} and Teachable Machine ${mc.tmOnly}, so McNemar's exact test gives p&nbsp;=&nbsp;${mc.p.toFixed(2)}. ${mc.p < 0.05 ? 'That difference is statistically significant on this data.' : 'On this data, neither model is measurably better.'}`;
  });

  // ================================================================ metric grid
  (() => {
    const m = $('#metrics');
    const rows = [['Accuracy', 'accuracy'], ['Macro precision', 'precision'], ['Macro recall', 'recall'], ['Macro F1', 'f1']];
    const cells = rows.map(([k, key], i) => {
      const d = el('div', { class: 'metric rv', style: `--d:${i}` }, m);
      reveal(d);
      return { d, k, key };
    });
    const draw = () => {
      const s = S();
      cells.forEach(({ d, k, key }) => {
        const a = s.mn.overall[key], b = s.tm.overall[key];
        const note = key === 'accuracy' ? `Exact match on ${s.total} images${SRC.cur === 'live' ? ', this browser' : ''}`
          : key === 'f1' ? `Difference: ${Math.abs(a - b).toFixed(2)} points` : 'Unweighted mean over letters';
        d.innerHTML = `<div class="k">${k}</div><div class="pair">
        <div><span class="m mn">MobileNetV2</span><span class="val">${a.toFixed(2)}<small>%</small></span></div>
        <div><span class="m tm">Teachable Machine</span><span class="val">${b.toFixed(2)}<small>%</small></span></div>
      </div><div class="note">${note}</div>`;
      });
    };
    draw(); onSource(draw);
  })();

  // ================================================================ dumbbell
  (() => {
    const root = $('#dumb');
    const pos = (v) => Math.max(0, ((v - 0.4) / 0.6) * 100);   // values under 0.4 sit on the left edge
    const rows = C.map((c) => {
      const r = el('div', { class: 'r' }, root);
      r.innerHTML = `<span class="u">${c.glyph}</span><span class="nm">${c.name}</span><span class="track"><span class="seg"></span><span class="pt t"></span><span class="pt m"></span></span><span class="vals"></span>`;
      return { r, c };
    });
    root.insertAdjacentHTML('beforeend', `<div class="axis"><span></span><span></span><div><span>0.4</span><span>0.6</span><span>0.8</span><span>1.0</span></div><span></span></div>`);
    let k = 2;
    const draw = (animate) => {
      rows.forEach(({ r, c }, i) => {
        const s = S(), t = s.tm.perClass[c.name][k], m = s.mn.perClass[c.name][k];
        const pc = { n: s.mn.confusion[i].reduce((a, b) => a + b, 0) };
        const lo = Math.min(t, m), hi = Math.max(t, m);
        const delay = animate ? `${i * 45}ms` : '0ms';
        $$('.pt, .seg', r).forEach((n) => (n.style.transitionDelay = delay));
        $('.pt.t', r).style.left = pos(t) + '%';
        $('.pt.m', r).style.left = pos(m) + '%';
        $('.seg', r).style.left = pos(lo) + '%';
        $('.seg', r).style.width = pos(hi) - pos(lo) + '%';
        $('.vals', r).innerHTML = `<span class="mn">${m.toFixed(2)}</span> · <span class="tm">${t.toFixed(2)}</span>`;
        r.title = `${c.name}: MobileNetV2 ${m.toFixed(3)}, Teachable Machine ${t.toFixed(3)} (n = ${pc.n})`;
      });
    };
    // start collapsed at the left edge, then sweep in
    rows.forEach(({ r }) => { $$('.pt', r).forEach((n) => (n.style.left = '0%')); $('.seg', r).style.left = '0%'; $('.seg', r).style.width = '0%'; });
    reveal(root, () => setTimeout(() => draw(true), 150));
    segmented($('#metricCtl'), (b) => { k = +b.dataset.k; draw(true); });
    onSource(() => draw(true));
  })();

  // ================================================================ confusion matrix
  (() => {
    const cm = $('#cm'), read = $('#cmRead'), list = $('#cmList');
    let which = 'mn';
    cm.insertAdjacentHTML('beforeend', '<span class="axis-x">predicted →</span><span class="axis-y">← true letter</span>');
    el('div', {}, cm);
    const colH = C.map((c) => el('div', { class: 'h col', text: c.glyph, title: c.name }, cm));
    const rowH = [], cells = [];
    C.forEach((c, i) => {
      rowH.push(el('div', { class: 'h', text: c.glyph, title: c.name }, cm));
      cells.push(C.map((_, j) => {
        const d = el('div', { class: 'c', style: `--w:${i + j}` }, cm);
        d.addEventListener('mouseenter', () => focus(i, j));
        d.addEventListener('mouseleave', blur);
        return d;
      }));
    });
    const color = (m, i, j, v, n) => {
      if (!v) return ['var(--paper-2)', 'transparent'];
      if (i === j) { const p = Math.round(25 + 75 * (v / n)); return [`color-mix(in srgb, ${m === 'mn' ? 'var(--clay)' : 'var(--olive)'} ${p}%, var(--paper-2))`, p > 55 ? '#fff' : 'var(--ink)']; }
      const p = Math.round(10 + 11 * v); return [`color-mix(in srgb, var(--ink) ${p}%, var(--paper-2))`, p > 50 ? '#fff' : 'var(--ink)'];
    };
    function paint() {
      const M = S()[which].confusion;
      M.forEach((row, i) => {
        const n = row.reduce((a, b) => a + b, 0);
        row.forEach((v, j) => {
          const [bg, fg] = color(which, i, j, v, n);
          const d = cells[i][j];
          d.style.background = bg; d.style.color = fg; d.textContent = v; d.classList.toggle('z', !v);
        });
      });
      const errs = [];
      M.forEach((row, i) => row.forEach((v, j) => { if (i !== j && v) errs.push([v, i, j]); }));
      errs.sort((a, b) => b[0] - a[0]);
      list.innerHTML = errs.slice(0, 5).map(([v, i, j]) =>
        `<li><span><bdi class="ur">${C[i].glyph}</bdi> ${C[i].name} → ${C[j].name} <bdi class="ur">${C[j].glyph}</bdi></span><b>${v} image${v > 1 ? 's' : ''}</b></li>`).join('');
    }
    function focus(i, j) {
      const M = S()[which].confusion, n = M[i].reduce((a, b) => a + b, 0), v = M[i][j];
      cells.forEach((r, a) => r.forEach((d, b) => d.classList.toggle('dim', a !== i && b !== j)));
      rowH.forEach((h, a) => h.classList.toggle('hl', a === i)); colH.forEach((h, b) => h.classList.toggle('hl', b === j));
      read.innerHTML = i === j
        ? `<div class="big"><span class="u">${C[i].glyph}</bdi> ${C[i].name} recognised</div><p>${v} of ${n} ${C[i].name} test images were labelled correctly (${((v / n) * 100).toFixed(0)}% recall).</p>`
        : `<div class="big"><span class="u">${C[i].glyph}</bdi> ${C[i].name} → ${C[j].name} <span class="u">${C[j].glyph}</bdi></div><p>${v ? `${v} of ${n} ${C[i].name} images were called ${C[j].name}.` : `No ${C[i].name} image was called ${C[j].name}.`}</p>`;
    }
    function blur() {
      cells.flat().forEach((d) => d.classList.remove('dim'));
      [...rowH, ...colH].forEach((h) => h.classList.remove('hl'));
    }
    paint();
    reveal(cm);
    segmented($('#cmCtl'), (b) => {
      which = b.dataset.m;
      cells.flat().forEach((d) => (d.style.transitionDelay = `${(+d.style.getPropertyValue('--w')) * 22}ms`));
      paint();
    });
    onSource(paint);
  })();

  // ================================================================ efficiency: reveal handles the bars via CSS

  // ================================================================ training curve
  (() => {
    const svg = $('#curve');
    const H = D.history, W = 1000, X0 = 64, X1 = 980, Y0 = 336, Y1 = 22;
    const x = (i) => X0 + (i / 19) * (X1 - X0);
    const domains = { acc: [0.2, 1], loss: [0, 2.4] };
    let mode = 'acc';
    const y = (v) => { const [a, b] = domains[mode]; return Y0 - ((v - a) / (b - a)) * (Y0 - Y1); };
    const line = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const area = (arr) => line(arr) + `L${x(19)},${Y0}L${x(0)},${Y0}Z`;

    const defs = el('defs', {}, svg);
    const clip = el('clipPath', { id: 'curveClip' }, defs);
    const clipRect = el('rect', { x: 0, y: -20, width: W, height: 420 }, clip);
    clipRect.style.transformOrigin = '0 0'; clipRect.style.transform = 'scaleX(0)';
    clipRect.style.transition = reduce ? 'none' : 'transform 2.2s cubic-bezier(.65,0,.35,1)';
    const grad = el('linearGradient', { id: 'curveGrad', x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#c96442' }, grad); el('stop', { offset: 1, 'stop-color': '#c96442', 'stop-opacity': 0 }, grad);

    const grid = el('g', { class: 'grid' }, svg);
    const body = el('g', { 'clip-path': 'url(#curveClip)' }, svg);
    const pArea = el('path', { class: 'area', fill: 'url(#curveGrad)' }, body);
    const pTrain = el('path', { class: 'ln', stroke: 'var(--clay)' }, body);
    const pVal = el('path', { class: 'ln', stroke: 'var(--ink-2)', 'stroke-dasharray': '5 6' }, body);
    [pArea, pTrain, pVal].forEach((p) => (p.style.transition = reduce ? 'none' : 'd 1s cubic-bezier(.16,1,.3,1)'));
    const hover = el('g', { class: 'hover', style: 'opacity:0;transition:opacity .2s' }, svg);
    const hl = el('line', { y1: Y1, y2: Y0 }, hover);
    const dT = el('circle', { r: 5, fill: 'var(--clay)', stroke: '#fff', 'stroke-width': 2 }, hover);
    const dV = el('circle', { r: 5, fill: 'var(--ink-2)', stroke: '#fff', 'stroke-width': 2 }, hover);
    const tipG = el('g', {}, hover);
    const tipBg = el('rect', { rx: 8, width: 150, height: 62, fill: '#fff', stroke: 'var(--rule)' }, tipG);
    const t1 = el('text', { class: 'tip', x: 12, y: 22, fill: 'var(--muted)' }, tipG);
    const t2 = el('text', { class: 'tip', x: 12, y: 38, fill: 'var(--clay)' }, tipG);
    const t3 = el('text', { class: 'tip', x: 12, y: 53, fill: 'var(--ink-2)' }, tipG);
    const hit = el('rect', { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1, fill: 'transparent' }, svg);

    function drawGrid() {
      grid.innerHTML = '';
      const [a, b] = domains[mode]; const steps = 4;
      for (let s = 0; s <= steps; s++) {
        const v = a + ((b - a) * s) / steps;
        el('line', { x1: X0, x2: X1, y1: y(v), y2: y(v) }, grid);
        el('text', { x: X0 - 14, y: y(v) + 4, 'text-anchor': 'end', text: mode === 'acc' ? Math.round(v * 100) + '%' : v.toFixed(1) }, grid);
      }
      [1, 5, 10, 15, 20].forEach((e) => el('text', { x: x(e - 1), y: Y0 + 26, 'text-anchor': 'middle', text: e === 1 ? 'epoch 1' : e }, grid));
    }
    function drawLines() {
      const tr = mode === 'acc' ? H.acc : H.loss, va = mode === 'acc' ? H.valAcc : H.valLoss;
      for (const [p, d] of [[pTrain, line(tr)], [pVal, line(va)], [pArea, area(tr)]]) { p.style.d = `path("${d}")`; p.setAttribute('d', d); }
    }
    drawGrid(); drawLines();
    reveal(svg.closest('.curve'), () => setTimeout(() => (clipRect.style.transform = 'scaleX(1)'), 200));
    segmented($('#curveCtl'), (b) => { mode = b.dataset.c; drawGrid(); drawLines(); });

    hit.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(19, Math.round(((px - X0) / (X1 - X0)) * 19)));
      const tr = mode === 'acc' ? H.acc : H.loss, va = mode === 'acc' ? H.valAcc : H.valLoss;
      const fmt = (v) => (mode === 'acc' ? (v * 100).toFixed(1) + '%' : v.toFixed(3));
      hl.setAttribute('x1', x(i)); hl.setAttribute('x2', x(i));
      dT.setAttribute('cx', x(i)); dT.setAttribute('cy', y(tr[i]));
      dV.setAttribute('cx', x(i)); dV.setAttribute('cy', y(va[i]));
      t1.textContent = `epoch ${i + 1}`; t2.textContent = `train ${fmt(tr[i])}`; t3.textContent = `val   ${fmt(va[i])}`;
      const tx = x(i) + (i > 13 ? -166 : 16);
      tipG.setAttribute('transform', `translate(${tx},${Y1 + 8})`);
      hover.style.opacity = 1;
    });
    hit.addEventListener('mouseleave', () => (hover.style.opacity = 0));
  })();

  // ================================================================ participant split
  (() => {
    const svg = $('#splitViz svg');
    const [tr, va, te] = [D.dataset.split.train, D.dataset.split.validation, D.dataset.split.test];
    const N = tr[1] + va[1] + te[1];
    // deterministic shuffle so dots fly to scattered destinations
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - 0.5);
    const buckets = [
      { n: tr[1], x: 0, cols: 19, fill: 'var(--ink-2)', name: 'train', imgs: tr[0] },
      { n: va[1], x: 560, cols: 4, fill: 'var(--faint)', name: 'validation', imgs: va[0] },
      { n: te[1], x: 860, cols: 5, fill: 'var(--clay)', name: 'test', imgs: te[0] },
    ];
    const assign = [];
    buckets.forEach((b, bi) => { for (let k = 0; k < b.n; k++) assign.push([bi, k]); });
    const spacing = 1160 / N;
    el('text', { x: 0, y: 14, text: `${N} signers` }, svg);
    const dots = order.map((slot, i) => {
      const [bi, k] = assign[slot]; const b = buckets[bi];
      const c = el('circle', { class: 'p', r: 6, cx: 0, cy: 0, fill: 'var(--rule-2)' }, svg);
      c.style.transform = `translate(${spacing * i + spacing / 2}px, 40px)`;
      return { c, b, k, i };
    });
    buckets.forEach((b) => {
      el('text', { x: b.x, y: 214, class: 'n', text: `${b.n} signers` }, svg);
      el('text', { x: b.x, y: 242, text: `${b.name} · ${b.imgs} images` }, svg);
    });
    reveal($('#splitViz'), () => setTimeout(() => {
      for (const d of dots) {
        const tx = d.b.x + 6 + (d.k % d.b.cols) * 22, ty = 96 + Math.floor(d.k / d.b.cols) * 22;
        d.c.style.transitionDelay = reduce ? '0s' : `${d.i * 12}ms`;
        d.c.style.transform = `translate(${tx}px, ${ty}px)`;
        d.c.setAttribute('fill', d.b.fill);
      }
    }, 250));
  })();
})();
