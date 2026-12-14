// Optional hand localisation for the live camera (MediaPipe Hand Landmarker, vendored in
// vendor/mediapipe, loaded only when first needed). It never touches the classifiers:
// it only decides WHICH region of the frame is handed to the unchanged preprocessing in
// preprocess.js.
//
// Why: every training/test photo is a tight crop of one hand against a wall (the hand
// spans most of the frame). A webcam frame shows the hand much smaller, next to a face,
// body and room. HAND_CROP below re-frames the camera image so the hand takes up the same
// share of the frame as in the dataset. Its constants were measured on the 124 test
// images (geometry only, no labels): see tools/validate.html → "framing stats" and
// validation/REPORT.md.
(function (global) {
  // Crop = box around the 21 landmarks, scaled and shifted to match the dataset framing.
  // Medians over the 124 test photos (validation/summary.json → framing):
  //  sh : photo height / longest side of the landmark box   = 1.637
  //  sw : photo width  / longest side of the landmark box   = 1.383   (photo W/H median 0.819)
  //  dy : photo centre below the landmark-box centre, in box heights = 0.028
  // The horizontal offset (median -0.07 box widths) is left at 0 because it depends on
  // which hand is used and on mirroring.
  const HAND_CROP = { sh: 1.637, sw: 1.383, dy: 0.028, dx: 0 };

  let landmarker = null, loading = null, lastMode = null;

  async function load(mode = 'VIDEO') {
    if (landmarker) {
      if (lastMode !== mode) { await landmarker.setOptions({ runningMode: mode }); lastMode = mode; }
      return landmarker;
    }
    if (loading) { await loading; return load(mode); }
    loading = (async () => {
      const base = new URL('vendor/mediapipe/', global.PSL_ROOT || document.baseURI).href;
      const { FilesetResolver, HandLandmarker } = await import(base + 'vision_bundle.mjs');
      const fileset = await FilesetResolver.forVisionTasks(base.replace(/\/$/, ''));
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate },
        runningMode: mode, numHands: 1,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { landmarker = await HandLandmarker.createFromOptions(fileset, opts('GPU')); }
      catch (e) { landmarker = await HandLandmarker.createFromOptions(fileset, opts('CPU')); }
      lastMode = mode;
    })();
    try { await loading; } finally { loading = null; }
    return landmarker;
  }

  // Returns { box:{x,y,w,h} in source pixels, score, handedness, points } or null.
  // For video, pass a monotonically increasing timestamp in ms.
  async function detect(source, timestampMs) {
    const lm = await load(timestampMs == null ? 'IMAGE' : 'VIDEO');
    const W = source.naturalWidth || source.videoWidth || source.width;
    const H = source.naturalHeight || source.videoHeight || source.height;
    const r = timestampMs == null ? lm.detect(source) : lm.detectForVideo(source, timestampMs);
    if (!r.landmarks || !r.landmarks.length) return null;
    const pts = r.landmarks[0].map((p) => [p.x * W, p.y * H]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const h = (r.handedness && r.handedness[0] && r.handedness[0][0]) || {};
    return { box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, score: h.score ?? null, handedness: h.categoryName ?? null, points: pts, W, H };
  }

  // Region of the frame to classify for a detected hand. The crop keeps the dataset's
  // aspect ratio; where it runs past the frame edge it is shifted back inside, and only
  // shrunk if the frame is too small. Returns integer pixel box + how much of it had to be
  // clipped (0 = fully inside).
  function cropFor(det, W, H, p = HAND_CROP) {
    const b = det.box;
    const side = Math.max(b.w, b.h);
    let h = side * p.sh, w = side * p.sw;
    let cx = b.x + b.w / 2 + p.dx * b.w, cy = b.y + b.h / 2 + p.dy * b.h;
    const full = w * h;
    if (w > W) { h *= W / w; w = W; }
    if (h > H) { w *= H / h; h = H; }
    let x = cx - w / 2, y = cy - h / 2;
    x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(H - h, y));
    return { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), shrunk: 1 - (w * h) / full };
  }

  global.PSLHand = { load, detect, cropFor, HAND_CROP };
})(window);
