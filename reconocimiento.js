/* Descriptores ORB de los carteles y coincidencia geométrica en el dispositivo. */
(function (scope) {
  'use strict';
  const cv = scope.jsfeat;
  const detectors = [];
  const circle = Array.from({length: 21}, (_, i) => Math.floor(Math.sqrt(100 - (i - 10) ** 2)));
  const grayType = cv.U8_t | cv.C1_t;

  function extract(bytes, width, height, limit) {
    const gray = new cv.matrix_t(width, height, grayType);
    const smooth = new cv.matrix_t(width, height, grayType);
    gray.data.set(bytes);
    cv.imgproc.gaussian_blur(gray, smooth, 5, 0);
    while (detectors.length < Math.ceil(width * height / 2)) detectors.push(new cv.keypoint_t());
    const count = cv.yape06.detect(smooth, detectors, 22);
    const ordered = detectors.slice(0, count).sort((a, b) => b.score - a.score);
    const cells = new Uint16Array(36);
    const points = [];
    for (const p of ordered) {
      const cell = Math.floor(p.y * 6 / height) * 6 + Math.floor(p.x * 6 / width);
      if (cells[cell] >= Math.ceil(limit / 14)) continue;
      cells[cell]++;
      let mx = 0, my = 0;
      for (let y = -10; y <= 10; y++) {
        const row = (p.y + y) * width + p.x;
        for (let x = -circle[y + 10]; x <= circle[y + 10]; x++) {
          const intensity = smooth.data[row + x];
          mx += x * intensity;
          my += y * intensity;
        }
      }
      points.push({x: p.x, y: p.y, angle: Math.atan2(my, mx)});
      if (points.length === limit) break;
    }
    const desc = new cv.matrix_t(32, Math.max(1, points.length), grayType);
    if (points.length) cv.orb.describe(smooth, points, points.length, desc);
    const words = new Uint32Array(desc.data.buffer, desc.data.byteOffset, points.length * 8);
    return {points, words, width, height};
  }

  function bitCount(bits) {
    bits -= (bits >>> 1) & 0x55555555;
    bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
    return (((bits + (bits >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function pairFeatures(ref, scene) {
    const pairs = [];
    for (let i = 0; i < ref.points.length; i++) {
      let best = 78, second = 94, match = -1;
      for (let j = 0; j < scene.points.length; j++) {
        let d = 0;
        for (let k = 0; k < 8; k++) {
          d += bitCount(ref.words[i * 8 + k] ^ scene.words[j * 8 + k]);
          if (d >= second) break;
        }
        if (d < best) { second = best; best = d; match = j; }
        else if (d < second) second = d;
      }
      if (match >= 0 && best < 0.81 * second) pairs.push({i, j: match, d: best});
    }
    const seen = new Set();
    return pairs.sort((a, b) => a.d - b.d).filter(p => {
      if (seen.has(p.j)) return false;
      seen.add(p.j);
      return true;
    });
  }

  function verify(ref, scene, pairs) {
    if (pairs.length < 9) return null;
    const from = pairs.map(p => ref.points[p.i]), to = pairs.map(p => scene.points[p.j]);
    const H = new cv.matrix_t(3, 3, cv.F32_t | cv.C1_t);
    const mask = new cv.matrix_t(pairs.length, 1, grayType);
    const estimator = new cv.motion_model.homography2d();
    const good = cv.motion_estimator.ransac(new cv.ransac_params_t(4, 3.6, 0.5, 0.995), estimator,
      from, to, pairs.length, H, mask, 320);
    if (!good) return null;
    const inside = pairs.filter((_, i) => mask.data[i]);
    if (inside.length < 9 || inside.length < pairs.length * 0.38) return null;
    const af = inside.map(p => ref.points[p.i]), at = inside.map(p => scene.points[p.j]);
    const span = (axis, size) => (Math.max(...af.map(p => p[axis])) - Math.min(...af.map(p => p[axis]))) / size;
    if (span('x', ref.width) < 0.20 || span('y', ref.height) < 0.20) return null;
    if (!estimator.run(af, at, H, inside.length)) return null;
    const m = H.data;
    const corners = [[0,0],[ref.width,0],[ref.width,ref.height],[0,ref.height]].map(([x,y]) => {
      const z = m[6]*x + m[7]*y + m[8];
      return [(m[0]*x+m[1]*y+m[2])/z/scene.width, (m[3]*x+m[4]*y+m[5])/z/scene.height];
    });
    if (corners.flat().some(v => !Number.isFinite(v) || v < -1 || v > 2)) return null;
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const [a,b,c] = [corners[i],corners[(i+1)%4],corners[(i+2)%4]];
      if ((b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0]) <= 0) return null;
      area += a[0]*b[1] - a[1]*b[0];
    }
    if (area < 0.035 || area > 4) return null;
    return {key: ref.key, corners, score: inside.length};
  }

  function decode(rows) {
    return rows.map(row => {
      const bytes = Uint8Array.from(atob(row.descriptors), c => c.charCodeAt(0));
      return {key: row.key, width: row.width, height: row.height, words: new Uint32Array(bytes.buffer),
        points: row.points.map(([x,y]) => ({x,y}))};
    });
  }
  function recognize(gray, width, height, references) {
    const scene = extract(gray, width, height, 285);
    if (scene.points.length < 9) return null;
    const candidates = references.map(ref => ({ref, pairs: pairFeatures(ref, scene)}))
      .sort((a, b) => b.pairs.length - a.pairs.length);
    let best = null;
    for (const c of candidates) {
      if (c.pairs.length < 9 || (best && c.pairs.length <= best.score)) break;
      const result = verify(c.ref, scene, c.pairs);
      if (result && (!best || result.score > best.score)) best = result;
    }
    return best;
  }
  scope.Carteles = {extract, decode, recognize};
})(globalThis);
