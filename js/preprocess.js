// Preprocessing that reproduces the Python evaluation pipeline exactly.
//
//  Teachable Machine : PIL Image.resize((224,224))  -> bicubic, antialiased, 8-bit
//                      then (x / 127.5) - 1
//  Custom MobileNetV2: tf.keras image_dataset_from_directory -> tf.image.resize bilinear
//                      (half-pixel centres, no antialias); the model's own
//                      TFOpLambda layers did (x / 127.5) - 1, which we do here.
//
//  Teachable Machine, native: what Teachable Machine itself does when it captures training
//                      samples and predicts (@teachablemachine/image cropTo/cropTensor):
//                      centre square crop, resize, scale to [-1, 1]. Its Keras export
//                      snippet does the same (ImageOps.fit). Used for the live camera.
//
// Every model gets RGB (canvas ImageData is RGBA; alpha is dropped), NHWC, float32.
// Each model has its own function; nothing is normalised twice (the converted MobileNetV2
// graph has no preprocessing layers left, see tools/convert.html).
//
// All return a [1, 224, 224, 3] float32 tensor. `source` is anything tf.browser.fromPixels
// accepts, or an ImageData.

(function (global) {
  const SIZE = 224;
  const PREC = 22;                       // Pillow's PRECISION_BITS for 8-bit images
  const ONE = 2 ** PREC, HALF = 2 ** (PREC - 1);

  function bicubic(x) {                  // Pillow bicubic, a = -0.5
    const a = -0.5;
    x = Math.abs(x);
    if (x < 1) return ((a + 2) * x - (a + 3)) * x * x + 1;
    if (x < 2) return (((x - 5) * x + 8) * x - 4) * a;
    return 0;
  }

  function triangle(x) { x = Math.abs(x); return x < 1 ? 1 - x : 0; }   // Pillow BILINEAR

  function coeffs(inSize, outSize, filter = bicubic, radius = 2) {
    const scale = inSize / outSize;
    const filterscale = Math.max(scale, 1);
    const support = radius * filterscale;
    const bounds = new Int32Array(outSize * 2);
    const ksize = Math.ceil(support) * 2 + 1;
    const kk = new Float64Array(outSize * ksize);
    for (let xx = 0; xx < outSize; xx++) {
      const center = (xx + 0.5) * scale;
      const ss = 1 / filterscale;
      let xmin = Math.trunc(center - support + 0.5); if (xmin < 0) xmin = 0;
      let xmax = Math.trunc(center + support + 0.5); if (xmax > inSize) xmax = inSize;
      xmax -= xmin;
      let ww = 0;
      const k = new Float64Array(xmax);
      for (let x = 0; x < xmax; x++) { const w = filter((x + xmin - center + 0.5) * ss); k[x] = w; ww += w; }
      for (let x = 0; x < xmax; x++) {
        const v = ww !== 0 ? k[x] / ww : k[x];
        kk[xx * ksize + x] = v < 0 ? Math.trunc(-0.5 + v * ONE) : Math.trunc(0.5 + v * ONE);
      }
      bounds[xx * 2] = xmin; bounds[xx * 2 + 1] = xmax;
    }
    return { bounds, kk, ksize };
  }

  const clip8 = (v) => { v = Math.floor(v / ONE); return v < 0 ? 0 : v > 255 ? 255 : v; };

  // RGBA ImageData -> Uint8 RGB, w x h, exactly like Pillow's Image.resize(BICUBIC)
  function pilResize(data, inW, inH, outW, outH, filter = bicubic, radius = 2) {
    const H = coeffs(inW, outW, filter, radius), V = coeffs(inH, outH, filter, radius);
    const tmp = new Uint8Array(outW * inH * 3);
    for (let y = 0; y < inH; y++) {
      for (let xx = 0; xx < outW; xx++) {
        const xmin = H.bounds[xx * 2], xmax = H.bounds[xx * 2 + 1], o = xx * H.ksize;
        let r = HALF, g = HALF, b = HALF;
        for (let x = 0; x < xmax; x++) {
          const k = H.kk[o + x], p = ((y * inW) + x + xmin) * 4;
          r += data[p] * k; g += data[p + 1] * k; b += data[p + 2] * k;
        }
        const q = (y * outW + xx) * 3;
        tmp[q] = clip8(r); tmp[q + 1] = clip8(g); tmp[q + 2] = clip8(b);
      }
    }
    const out = new Uint8Array(outW * outH * 3);
    for (let yy = 0; yy < outH; yy++) {
      const ymin = V.bounds[yy * 2], ymax = V.bounds[yy * 2 + 1], o = yy * V.ksize;
      for (let xx = 0; xx < outW; xx++) {
        let r = HALF, g = HALF, b = HALF;
        for (let y = 0; y < ymax; y++) {
          const k = V.kk[o + y], p = ((y + ymin) * outW + xx) * 3;
          r += tmp[p] * k; g += tmp[p + 1] * k; b += tmp[p + 2] * k;
        }
        const q = (yy * outW + xx) * 3;
        out[q] = clip8(r); out[q + 1] = clip8(g); out[q + 2] = clip8(b);
      }
    }
    return out;
  }

  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d', { willReadFrequently: true });

  // Draws `source` (optionally a crop of it) at native resolution and returns its ImageData.
  function pixels(source, crop) {
    const sw = crop ? crop.w : (source.naturalWidth || source.videoWidth || source.width);
    const sh = crop ? crop.h : (source.naturalHeight || source.videoHeight || source.height);
    scratch.width = sw; scratch.height = sh;
    if (crop) sctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, sw, sh);
    else sctx.drawImage(source, 0, 0);
    return sctx.getImageData(0, 0, sw, sh);
  }

  function forTeachableMachine(img) {     // img: ImageData
    const rgb = pilResize(img.data, img.width, img.height, SIZE, SIZE);
    return tf.tidy(() => tf.tensor3d(rgb, [SIZE, SIZE, 3], 'int32').toFloat().div(127.5).sub(1).expandDims(0));
  }

  function centreSquare(img) {           // img: ImageData -> centre square ImageData
    const s = Math.min(img.width, img.height);
    if (img.width === img.height) return img;
    const x0 = Math.floor((img.width - s) / 2), y0 = Math.floor((img.height - s) / 2);
    const out = new ImageData(s, s);
    for (let y = 0; y < s; y++) out.data.set(img.data.subarray(((y + y0) * img.width + x0) * 4, ((y + y0) * img.width + x0 + s) * 4), y * s * 4);
    return out;
  }

  function forTeachableMachineNative(img) {
    return forTeachableMachine(centreSquare(img));
  }

  // [1,224,224,3] model input in [-1,1] -> ImageData, so the diagnostic panel can show
  // exactly what a model received.
  function inputToImageData(x) {
    const d = tf.tidy(() => x.squeeze(0).add(1).mul(127.5).clipByValue(0, 255).round().toInt().dataSync());
    const out = new ImageData(SIZE, SIZE);
    for (let i = 0, j = 0; i < d.length; i += 3, j += 4) { out.data[j] = d[i]; out.data[j + 1] = d[i + 1]; out.data[j + 2] = d[i + 2]; out.data[j + 3] = 255; }
    return out;
  }

  // Live camera only: antialiased (area-averaging) bilinear shrink. Training used plain
  // bilinear on clean phone photos; on noisy webcam pixels averaging removes much of the
  // sensor noise. Measured: clean test photos 103 vs 105/124, with noise 108 vs 96/124
  // (validation/REPORT.md, section 10).
  function forMobileNetV2Antialiased(img) {
    const rgb = pilResize(img.data, img.width, img.height, SIZE, SIZE, triangle, 1);
    return tf.tidy(() => tf.tensor3d(rgb, [SIZE, SIZE, 3], 'int32').toFloat().div(127.5).sub(1).expandDims(0));
  }

  // Live camera only: one gain for all channels so the region's mean luminance matches the
  // dataset photos (165/255, measured on the 124 test images), capped at 4x. Colour balance
  // and contrast shape are kept; only exposure changes. Returns a new ImageData + the gain.
  const DATASET_LUMA = 165;
  function lumaMean(img) {
    const d = img.data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return s / (d.length / 4);
  }
  // Only brightens, and only a clearly dim region (mean luminance under DARK): a normally lit
  // frame is passed through untouched. Gain capped at 2.5x to avoid blowing out skin.
  const DARK = 120;
  function normaliseExposure(img, target = DATASET_LUMA, maxGain = 2.5) {
    const lum = lumaMean(img);
    const gain = lum >= DARK ? 1 : Math.max(1, Math.min(target / Math.max(lum, 1), maxGain));
    if (gain === 1) return { img, gain, lum };
    const out = new ImageData(img.width, img.height), s = img.data, d = out.data;
    for (let i = 0; i < s.length; i += 4) {
      d[i] = Math.min(255, s[i] * gain + 0.5); d[i + 1] = Math.min(255, s[i + 1] * gain + 0.5); d[i + 2] = Math.min(255, s[i + 2] * gain + 0.5); d[i + 3] = 255;
    }
    return { img: out, gain, lum };
  }

  function forMobileNetV2(img) {          // img: ImageData
    return tf.tidy(() => tf.image
      .resizeBilinear(tf.browser.fromPixels(img).toFloat(), [SIZE, SIZE], false, true)
      .div(127.5).sub(1).expandDims(0));
  }

  global.PSLPre = { pixels, pilResize, centreSquare, forTeachableMachine, forTeachableMachineNative, forMobileNetV2, forMobileNetV2Antialiased, normaliseExposure, lumaMean, inputToImageData, SIZE, DATASET_LUMA };
})(window);
