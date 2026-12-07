/* PSL site — interaction and motion. Plain JS, no framework. */
(() => {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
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
      await tf.ready();
      const [tm, mn] = await Promise.all([tf.loadLayersModel('models/tm/model.json'), tf.loadLayersModel('models/mobilenetv2/model.json')]);
      // warm up with the real preprocessing paths so shader compilation isn't counted as latency
      const dummy = new ImageData(300, 400);
      for (let r = 0; r < 2; r++) {
        tf.tidy(() => { tm.predict(PSLPre.forTeachableMachine(dummy)).dataSync(); mn.predict(PSLPre.forMobileNetV2(dummy)).dataSync(); });
      }
      models = { tm, mn };
      setStatus(`Models ready · running on ${tf.getBackend() === 'webgl' ? 'your GPU (WebGL)' : tf.getBackend()}`, false);
      return models;
    })().catch((e) => { console.error(e); setStatus('Could not load the models. Serve this folder over http (see serve.ps1).', false); throw e; });
    return loading;
  }

  function render(k, probs, truthIdx, ms) {
    const card = cards[k];
    card.classList.remove('idle');
    const top = argmax(probs);
    const g = $('.top .g span', card);
    if (g.textContent !== C[top].glyph) {
      g.classList.add('swap');
      setTimeout(() => { g.textContent = C[top].glyph; g.classList.remove('swap'); }, 180);
    }
    $('.top .name', card).innerHTML = `${C[top].name}<small>top prediction</small>`;
    $('.top .conf', card).innerHTML = `${(probs[top] * 100).toFixed(1)}%<small>confidence</small>`;
    $$('.bar', card).forEach((b, i) => {
      $('i', b).style.width = (probs[i] * 100).toFixed(2) + '%';
      $('.v', b).textContent = (probs[i] * 100).toFixed(1) + '%';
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
    const a = render('mn', pm, ti, msm), b = render('tm', pt, ti, mst);
    if (!quiet) showVerdict(meta, a, b);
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
      try { await classify(img, { meta }); } finally { stage.classList.remove('loading'); }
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

  // source tabs
  segmented($('#srcTabs'), (b) => setMode(b.dataset.src));
  function setMode(m) {
    mode = m;
    samplesBox.style.display = m === 'samples' ? '' : 'none';
    if (m !== 'camera') stopCamera();
    if (m === 'upload') { stageImg.hidden = true; dropHint.hidden = false; truth.innerHTML = '<span>Drop, paste or choose a photo of a hand sign.</span>'; }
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

  // camera: framing guide + one-second smoothing
  const guide = $('#guide'), guideText = $('#guideText');
  function setGuide(state, hold = 0) {
    guide.dataset.state = state;
    guide.style.setProperty('--hold', Math.min(1, hold).toFixed(3));
    guideText.textContent = state === 'lock' ? 'Holding steady' : state === 'settle' ? 'Hold still…' : 'Fit your hand inside the corners';
  }

  const live = (() => {
    const WINDOW = 1000, HOLD = 900, MIN_CONF = 0.5;
    let buf = [], cand = -1, since = 0, shown = '';
    const mean = (key) => {
      const out = new Array(C.length).fill(0);
      for (const r of buf) r[key].forEach((v, i) => (out[i] += v / buf.length));
      return out;
    };
    function say(key, html, verdict) {
      if (key === shown) return;
      shown = key;
      truth.innerHTML = `<span>${html}</span><span class="verdict">${verdict}</span>`;
    }
    return {
      reset() { buf = []; cand = -1; since = 0; shown = ''; },
      push(r) {
        const now = performance.now();
        buf.push({ t: now, pm: r.pm, pt: r.pt });
        buf = buf.filter((b) => now - b.t <= WINDOW);
        const am = mean('pm'), at = mean('pt');
        const km = render('mn', am, -1, r.msm), kt = render('tm', at, -1, r.mst);
        // the two models vote together; the letter must win for HOLD ms to count as steady
        const both = am.map((v, i) => (v + at[i]) / 2);
        const k = argmax(both), conf = both[k];
        if (conf < 0.35) { cand = -1; setGuide('search'); say('search', 'Looking for a sign. Hold one hand inside the corners, against a plain wall.', 'live'); return; }
        if (k !== cand) { cand = k; since = now; }
        const held = now - since;
        const letter = (i) => `<b>${C[i].name} <bdi class="ur">${C[i].glyph}</bdi></b>`;
        if (held < HOLD || conf < MIN_CONF) {
          setGuide('settle', held / HOLD);
          say('settle' + k, `Reading ${letter(k)}… hold still`, 'settling');
          return;
        }
        setGuide('lock', 1);
        if (km === kt) say('lock' + k, `${letter(k)}: both models agree`, `steady · ${Math.round(conf * 100)}%`);
        else say(`lock${km}-${kt}`, `<span class="mn">MobileNetV2</span> says ${letter(km)}, <span class="tm">Teachable Machine</span> says ${letter(kt)}`, 'split decision');
      },
    };
  })();

  async function startCamera() {
    stageImg.hidden = true; dropHint.hidden = true;
    truth.innerHTML = '<span>Hold one hand up against a plain wall and sign a letter.</span><span class="verdict">live</span>';
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' }, audio: false });
    } catch (e) {
      truth.innerHTML = '<span>Camera unavailable or permission denied. Try Upload instead.</span>';
      return;
    }
    if (mode !== 'camera') { stopCamera(); return; }
    video.srcObject = camStream; video.hidden = false; await video.play();
    guide.hidden = false; setGuide('search');
    await loadModels();
    live.reset();
    const tick = async () => {
      if (mode !== 'camera' || !camStream) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw && vh) {
        // the stage is 3:4, object-fit: cover; classify exactly the visible region
        const want = 3 / 4; let w = vw, h = vh;
        if (vw / vh > want) w = Math.round(vh * want); else h = Math.round(vw / want);
        const r = await classify(video, { crop: { x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2), w, h }, raw: true });
        if (mode === 'camera') live.push(r);
      }
      camTimer = setTimeout(tick, 120);
    };
    tick();
  }
  function stopCamera() {
    clearTimeout(camTimer);
    if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
    video.hidden = true; guide.hidden = true;
  }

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
    const groups = [
      { key: 'both', test: (p) => p.tmRef === p.label && p.mnRef === p.label, x: 16, y: 54, cols: 10, fill: 'var(--ink-2)', label: 'both correct' },
      { key: 'mn', test: (p) => p.tmRef !== p.label && p.mnRef === p.label, x: 318, y: 54, cols: 5, fill: 'var(--clay)', label: 'MobileNetV2 only' },
      { key: 'tm', test: (p) => p.tmRef === p.label && p.mnRef !== p.label, x: 318, y: 176, cols: 5, fill: 'var(--olive)', label: 'Teachable M. only' },
      { key: 'no', test: (p) => p.tmRef !== p.label && p.mnRef !== p.label, x: 318, y: 298, cols: 5, fill: 'var(--rule-2)', label: 'both wrong' },
    ];
    const S = 25.5;
    const dots = [];
    PRED.forEach((p, i) => {
      const g = groups.find((g) => g.test(p));
      const k = (g.n = (g.n || 0) + 1) - 1;
      const c = el('circle', { r: 8.5, cx: 40 + (i % 12) * 32.7, cy: 40 + Math.floor(i / 12) * 34, fill: 'var(--rule)' }, svg);
      c.style.cursor = 'default';
      c.addEventListener('mousemove', (e) => {
        const ok = (v) => (v === p.label ? '✓' : '✗ ' + v);
        placeTip(e, `<img src="${sampleSrc(p.file)}" style="width:120px;height:150px;object-fit:cover;border-radius:7px;margin-bottom:8px"><b style="color:var(--ink)">${p.label}</b> · ${p.file.split('-')[0]}<br><span class="mn">MNV2 ${ok(p.mnRef)}</span><br><span class="tm">TM ${ok(p.tmRef)}</span>`);
      });
      c.addEventListener('mouseleave', hideTip);
      dots.push({ c, g, k, i });
    });
    for (const g of groups) {
      el('text', { x: g.x - 8, y: g.y - 26, class: 'lbl', text: `${g.label} · ${g.n}` }, svg);
    }
    reveal($('#dots'), () => {
      setTimeout(() => {
        $('#dots').classList.add('grouped');
        for (const d of dots) {
          d.c.style.transitionDelay = reduce ? '0s' : `${(d.k * 14) + (d.g.key === 'both' ? 0 : 300)}ms`;
          d.c.setAttribute('cx', d.g.x + (d.k % d.g.cols) * S);
          d.c.setAttribute('cy', d.g.y + Math.floor(d.k / d.g.cols) * S);
          d.c.setAttribute('fill', d.g.fill);
        }
      }, 350);
    });
  });

  // ================================================================ metric grid
  (() => {
    const m = $('#metrics');
    const rows = [['Accuracy', 'accuracy', 'Exact match on 124 images'], ['Macro precision', 'precision', 'Unweighted mean over letters'], ['Macro recall', 'recall', 'Unweighted mean over letters'], ['Macro F1', 'f1', 'Difference: 0.006 points']];
    rows.forEach(([k, key, note], i) => {
      const d = el('div', { class: 'metric rv', style: `--d:${i}` }, m);
      d.innerHTML = `<div class="k">${k}</div><div class="pair">
        <div><span class="m mn">MobileNetV2</span><span class="val">${D.overall.mn[key].toFixed(2)}<small>%</small></span></div>
        <div><span class="m tm">Teachable Machine</span><span class="val">${D.overall.tm[key].toFixed(2)}<small>%</small></span></div>
      </div><div class="note">${note}</div>`;
      reveal(d);
    });
  })();

  // ================================================================ dumbbell
  (() => {
    const root = $('#dumb');
    const pos = (v) => ((v - 0.4) / 0.6) * 100;
    const rows = C.map((c) => {
      const r = el('div', { class: 'r' }, root);
      r.innerHTML = `<span class="u">${c.glyph}</span><span class="nm">${c.name}</span><span class="track"><span class="seg"></span><span class="pt t"></span><span class="pt m"></span></span><span class="vals"></span>`;
      return { r, c };
    });
    root.insertAdjacentHTML('beforeend', `<div class="axis"><span></span><span></span><div><span>0.4</span><span>0.6</span><span>0.8</span><span>1.0</span></div><span></span></div>`);
    let k = 2;
    const draw = (animate) => {
      rows.forEach(({ r, c }, i) => {
        const pc = D.perClass[c.name], t = pc.tm[k], m = pc.mn[k];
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
      const M = D.confusion[which];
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
      const M = D.confusion[which], n = M[i].reduce((a, b) => a + b, 0), v = M[i][j];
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
