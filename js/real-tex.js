/* Mind Curator Studio — drive: surface textures made in code (own procedural code, three.js 0.182).
   Every map is computed here from tileable noise fields: colour, height → normal, roughness. No image files.
   MC.RT.set(name) → { map, normalMap, roughnessMap }   ·   MC.RT.tri(name, opts) → a standard material that lays the
   set on any mesh from three sides in object space (so merged, uv-less parts get real surfaces and nothing swims). */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var RT = MC.RT = { size: 512, aniso: 4, cache: {}, fields: {} };

  /* ---------- tileable noise fields ---------- */
  function hsh(x, y, s) { var n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function fbmField(size, p, oct, seed, gain) {
    var f = new Float32Array(size * size), amp = 1, tot = 0, o, x, y;
    for (o = 0; o < oct; o++) {
      var per = p << o, lat = new Float32Array(per * per), i; for (i = 0; i < per * per; i++) lat[i] = hsh(i % per, (i / per) | 0, seed + o * 13.7);
      var sc = per / size;
      for (y = 0; y < size; y++) { var fy = y * sc, iy = fy | 0, ty = fy - iy; ty = ty * ty * (3 - 2 * ty); var r0 = (iy % per) * per, r1 = ((iy + 1) % per) * per;
        for (x = 0; x < size; x++) { var fx = x * sc, ix = fx | 0, tx = fx - ix; tx = tx * tx * (3 - 2 * tx); var c0 = ix % per, c1 = (ix + 1) % per;
          var a = lat[r0 + c0], b = lat[r0 + c1], c = lat[r1 + c0], d = lat[r1 + c1]; f[y * size + x] += (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) * amp; } }
      tot += amp; amp *= gain == null ? 0.5 : gain; if (per * 2 > size) { o++; break; }
    }
    for (i = 0; i < f.length; i++) f[i] /= tot; return f;
  }
  function whiteField(size, seed) { var f = new Float32Array(size * size), s = seed * 9301 + 49297; for (var i = 0; i < f.length; i++) { s = (s * 9301 + 49297) % 233280; f[i] = s / 233280; } return f; }
  /* cellular: F1 distance and F2-F1 edge, tileable, n cells across */
  function cellField(size, n, seed) {
    var px = new Float32Array(n * n), py = new Float32Array(n * n), i, x, y, f1 = new Float32Array(size * size), ed = new Float32Array(size * size), id = new Float32Array(size * size);
    for (i = 0; i < n * n; i++) { px[i] = hsh(i % n, (i / n) | 0, seed) * 0.9 + 0.05; py[i] = hsh(i % n, (i / n) | 0, seed + 5.3) * 0.9 + 0.05; }
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
      var u = x / size * n, v = y / size * n, cx = u | 0, cy = v | 0, a = 9, b = 9, bi = 0;
      for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) { var gx = cx + k, gy = cy + j, ci = ((gy + n) % n) * n + (gx + n) % n, dx = gx + px[ci] - u, dy = gy + py[ci] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; bi = ci; } else if (d < b) b = d; }
      a = Math.sqrt(a); b = Math.sqrt(b); f1[y * size + x] = a; ed[y * size + x] = b - a; id[y * size + x] = hsh(bi, 3, seed + 9);
    }
    return { f1: f1, edge: ed, id: id };
  }
  function F(name) {
    var c = RT.fields, s = RT.size; if (c[name]) return c[name];
    if (name === 'a') c.a = fbmField(s, 4, 6, 1.1);          // big soft blotches
    else if (name === 'b') c.b = fbmField(s, 8, 5, 7.3);      // medium
    else if (name === 'c') c.c = fbmField(s, 32, 4, 3.7);     // fine
    else if (name === 'd') c.d = fbmField(s, 64, 3, 5.9, 0.7);// very fine, gritty
    else if (name === 'w') c.w = whiteField(s, 4);
    else if (name === 'w2') c.w2 = whiteField(s, 19);
    else if (name === 'cell') c.cell = cellField(s, 9, 2.2);
    else if (name === 'cell2') c.cell2 = cellField(s, 26, 8.1);
    else if (name === 'cell3') c.cell3 = cellField(s, 5, 4.4);
    return c[name];
  }
  function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ss(a, b, v) { var t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hex(h) { return [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]; }
  function mix3(o, a, b, t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; }
  RT.c01 = c01; RT.ss = ss; RT.F = F; RT.fbmField = fbmField;

  function tex(data, w, h, srgb, wrap) {
    var t = new T.DataTexture(data, w, h, T.RGBAFormat, T.UnsignedByteType); t.wrapS = t.wrapT = wrap === false ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = RT.aniso; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
  }
  RT.tex = tex;
  /* paint(w, h, fn) : fn(i, x, y, out) fills out = [r, g, b, height, rough] (all 0..1, colour in sRGB). Returns the three maps. */
  function paint(w, h, fn, nStrength, wrapY) {
    var n = w * h, col = new Uint8Array(n * 4), hgt = new Float32Array(n), rm = new Uint8Array(n * 4), nm = new Uint8Array(n * 4), o = [0, 0, 0, 0, 0], i, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; o[0] = o[1] = o[2] = 0.5; o[3] = 0.5; o[4] = 0.9; fn(i, x, y, o);
      col[i * 4] = c01(o[0]) * 255; col[i * 4 + 1] = c01(o[1]) * 255; col[i * 4 + 2] = c01(o[2]) * 255; col[i * 4 + 3] = 255; hgt[i] = o[3]; var r = c01(o[4]) * 255; rm[i * 4] = 255; rm[i * 4 + 1] = r; rm[i * 4 + 2] = 0; rm[i * 4 + 3] = 255; }
    var st = (nStrength == null ? 2 : nStrength) * (w / 256);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; var xl = (x + w - 1) % w, xr = (x + 1) % w, yu = (y + h - 1) % h, yd = (y + 1) % h;
      var dx = (hgt[y * w + xl] - hgt[y * w + xr]) * st, dy = (hgt[yu * w + x] - hgt[yd * w + x]) * st, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nm[i * 4] = (dx * l * 0.5 + 0.5) * 255; nm[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255; nm[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nm[i * 4 + 3] = 255; }
    return { map: tex(col, w, h, true), normalMap: tex(nm, w, h, false), roughnessMap: tex(rm, w, h, false), w: w, h: h };
  }
  RT.paint = paint;

  /* ---------- the recipes ---------- */
  var R = {};
  R.grass = function (S) {
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w'), dk = hex(0x2f4a1c), md = hex(0x4c6a26), lt = hex(0x71873a), st = hex(0x8c8a4c), so = hex(0x4a3b28), t = [0, 0, 0];
    return paint(S, S, function (i, x, y, o) {
      var blade = d[i] * 0.6 + w[i] * 0.4, big = a[i], m = b[i]; mix3(t, dk, md, ss(0.25, 0.75, blade)); mix3(t, t, lt, ss(0.62, 0.95, blade) * 0.8); mix3(t, t, st, ss(0.55, 0.8, m) * 0.35 * ss(0.4, 0.9, c[i]));
      mix3(t, t, so, ss(0.74, 0.5, blade + (big - 0.5) * 0.5) * 0.0 + ss(0.3, 0.12, blade) * 0.55); var k = 0.86 + big * 0.28; o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = blade * 0.8 + c[i] * 0.4; o[4] = 0.82 + w[i] * 0.14;
    }, 2.6);
  };
  R.drygrass = function (S) {
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w2'), dk = hex(0x6a5a34), md = hex(0x9a8850), lt = hex(0xc0ad70), gr = hex(0x6c7238), so = hex(0x705a40), t = [0, 0, 0];
    return paint(S, S, function (i, x, y, o) {
      var blade = d[(i + 977) % d.length] * 0.6 + w[i] * 0.4; mix3(t, dk, md, ss(0.2, 0.7, blade)); mix3(t, t, lt, ss(0.6, 0.95, blade) * 0.8); mix3(t, t, gr, ss(0.5, 0.75, b[i]) * 0.45); mix3(t, t, so, ss(0.34, 0.14, blade) * 0.6 + ss(0.62, 0.8, a[i]) * 0.25);
      var k = 0.88 + a[i] * 0.24; o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = blade * 0.7 + c[i] * 0.4; o[4] = 0.88 + w[i] * 0.1;
    }, 2.4);
  };
  R.sand = function (S) { // also the desert floor and the beach: fine grain, soft ripples, a few pebbles. Kept light and neutral-warm so a tint can turn it red
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w'), cl = F('cell2'), ba = hex(0xd8c6a0), dk = hex(0xb8a27c), pb = hex(0x8f8474), t = [0, 0, 0];
    return paint(S, S, function (i, x, y, o) {
      var rip = Math.sin((y / S * 34 + b[i] * 5) * 6.283) * 0.5 + 0.5, g = d[i] * 0.5 + w[i] * 0.5, peb = ss(0.16, 0.08, cl.f1[i]) * ss(0.78, 0.9, cl.id[i]);
      mix3(t, dk, ba, c01(0.25 + g * 0.6 + rip * 0.15 + (a[i] - 0.5) * 0.6)); mix3(t, t, pb, peb * 0.85); var k = 0.94 + c[i] * 0.12; o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = g * 0.35 + rip * 0.18 + peb * 0.9 + c[i] * 0.2; o[4] = 0.93 - peb * 0.2;
    }, 1.8);
  };
  R.soil = function (S) { // packed earth with stones: road shoulders, bare patches
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w2'), cl = F('cell2'), ba = hex(0xa58f6c), dk = hex(0x857257), li = hex(0xc2ae88), pb = hex(0xb9b2a2), t = [0, 0, 0];
    return paint(S, S, function (i, x, y, o) {
      var g = d[i] * 0.55 + w[i] * 0.45, peb = ss(0.2, 0.1, cl.f1[i]) * ss(0.72, 0.86, cl.id[i]); mix3(t, dk, ba, ss(0.2, 0.7, g + (a[i] - 0.5) * 0.7)); mix3(t, t, li, ss(0.6, 0.9, c[i]) * 0.5);
      mix3(t, t, pb, peb * (0.5 + cl.id[i] * 0.5)); o[0] = t[0]; o[1] = t[1]; o[2] = t[2]; o[3] = g * 0.4 + c[i] * 0.3 + peb; o[4] = 0.95 - peb * 0.25;
    }, 1.5);
  };
  R.rock = function (S) { // weathered rock: strata, cracks, lichen-free and neutral so the biome tint decides grey or red
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), cl = F('cell'), c3 = F('cell3'), ba = hex(0x8c877e), dk = hex(0x5e5a54), li = hex(0xb4aea2), t = [0, 0, 0];
    return paint(S, S, function (i, x, y, o) {
      var strata = Math.sin((y / S * 9 + a[i] * 2.4 + b[i] * 0.8) * 6.283) * 0.5 + 0.5, crack = ss(0.07, 0.0, cl.edge[i]) * 0.9 + ss(0.05, 0.0, c3.edge[i]), rid = Math.abs(b[i] - 0.5) * 2;
      mix3(t, dk, ba, c01(0.2 + strata * 0.35 + c[i] * 0.55)); mix3(t, t, li, ss(0.55, 0.95, d[i]) * 0.55 + (1 - rid) * 0.12); var k = (1 - c01(crack) * 0.55) * (0.9 + cl.id[i] * 0.2);
      o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = strata * 0.3 + c[i] * 0.35 + d[i] * 0.2 + (1 - rid) * 0.2 - c01(crack) * 0.8; o[4] = 0.86 + d[i] * 0.12;
    }, 3.2);
  };
  R.bark = function (S) { // vertical ridged bark, neutral brown-grey
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), ba = hex(0x6a5846), dk = hex(0x3a2e25), li = hex(0x8f7d66), t = [0, 0, 0], s = S;
    return paint(S, S, function (i, x, y, o) {
      var yy = (y >> 2), u = b[yy * s + x] * 0.6 + c[((y >> 1) % s) * s + x] * 0.4, rid = 1 - Math.abs(Math.sin((x / s * 14 + u * 2.2 + a[i] * 1.5) * 3.1416)); rid = Math.pow(rid, 1.6);
      var plate = ss(0.5, 0.6, c[((y >> 3) % s) * s + ((x * 2) % s)]); mix3(t, dk, ba, c01(rid * 0.9 + d[i] * 0.3)); mix3(t, t, li, ss(0.7, 1, rid) * 0.6 * (0.5 + d[i]));
      var k = 1 - plate * 0.18; o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = rid * 0.8 + d[i] * 0.2 - plate * 0.25; o[4] = 0.92;
    }, 4.2);
  };
  R.wood = function (S) { // sawn planks running along v, six across; light neutral so a tint sets the stain
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), ba = hex(0xd6c2a0), dk = hex(0xa48a62), kn = hex(0x6e5a40), t = [0, 0, 0], s = S;
    return paint(S, S, function (i, x, y, o) {
      var pl = Math.floor(x / s * 6), px = (x / s * 6) % 1, off = hsh(pl, 3, 1.7), yy = Math.floor((y + off * s) % s), gi = (yy >> 3) * s + ((x * 3 + pl * 61) % s);
      var grain = Math.sin((px * 9 + b[gi] * 7 + a[(yy >> 2) * s + x] * 3) * 6.283) * 0.5 + 0.5, fine = d[(yy >> 1) * s + x], gap = ss(0.035, 0.0, Math.min(px, 1 - px)), end = ss(0.012, 0.0, Math.abs(((y / s + off) % 1) - 0.5));
      var knot = ss(0.09, 0.02, Math.hypot(px - 0.3 - off * 0.4, ((y / s * 3 + off * 5) % 1) - 0.5)) * (off > 0.45 ? 1 : 0);
      mix3(t, dk, ba, c01(0.35 + grain * 0.4 + fine * 0.35)); mix3(t, t, kn, knot * 0.8); var k = (0.86 + off * 0.24) * (1 - c01(gap + end) * 0.7);
      o[0] = t[0] * k; o[1] = t[1] * k; o[2] = t[2] * k; o[3] = 0.6 + grain * 0.12 + fine * 0.1 - c01(gap + end) * 0.6; o[4] = 0.72 + fine * 0.14;
    }, 2.2);
  };
  R.plaster = function (S) { // painted render: fine trowel bumps, faint streaks; near white, tinted by the part colour
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w');
    return paint(S, S, function (i, x, y, o) {
      var k = 0.9 + c[i] * 0.07 + (a[i] - 0.5) * 0.1 - ss(0.62, 0.9, b[(y >> 2) * S + x]) * 0.05; o[0] = k; o[1] = k * 0.995; o[2] = k * 0.985; o[3] = c[i] * 0.5 + d[i] * 0.35 + w[i] * 0.1; o[4] = 0.88 + d[i] * 0.1;
    }, 1.5);
  };
  R.roof = function (S) { // overlapping clay tiles in 8 courses, neutral so the part colour decides terracotta or slate
    var a = F('a'), c = F('c'), d = F('d');
    return paint(S, S, function (i, x, y, o) {
      var row = y / S * 8, ri = Math.floor(row), ry = row - ri, cx = (x / S * 8 + (ri % 2) * 0.5), ci = Math.floor(cx), tx = cx - ci, id = hsh(ci, ri, 2.9);
      var barrel = Math.sin(tx * 3.1416), lip = ss(0.0, 0.12, ry), k = (0.74 + id * 0.3) * (0.62 + barrel * 0.38) * (0.7 + lip * 0.3) * (0.9 + c[i] * 0.2);
      o[0] = k; o[1] = k * 0.98; o[2] = k * 0.96; o[3] = barrel * 0.55 + (1 - ry) * 0.45 + d[i] * 0.08; o[4] = 0.8 + d[i] * 0.15;
    }, 3.4);
  };
  R.paving = function (S) { // stone setts for the plazas and paths, neutral warm grey
    var a = F('a'), c = F('c'), d = F('d'), w = F('w');
    return paint(S, S, function (i, x, y, o) {
      var row = y / S * 8, ri = Math.floor(row), ry = row - ri, cx = x / S * 4 + (ri % 2) * 0.5, ci = Math.floor(cx), tx = cx - ci, id = hsh(ci, ri, 6.1);
      var j = Math.min(ss(0.0, 0.035, tx) * ss(1.0, 0.965, tx), ss(0.0, 0.07, ry) * ss(1.0, 0.93, ry)), k = (0.8 + id * 0.2) * (0.9 + c[i] * 0.16) * (0.45 + j * 0.55) + (w[i] - 0.5) * 0.04;
      o[0] = k; o[1] = k * 0.985; o[2] = k * 0.96; o[3] = j * 0.7 + d[i] * 0.2 + id * 0.1; o[4] = 0.84 + d[i] * 0.12 - j * 0.04;
    }, 2.6);
  };
  R.concrete = function (S) {
    var a = F('a'), b = F('b'), c = F('c'), d = F('d'), w = F('w'), cl = F('cell3');
    return paint(S, S, function (i, x, y, o) {
      var crack = ss(0.02, 0.0, cl.edge[i]) * ss(0.5, 0.7, a[i]), pit = ss(0.86, 0.95, w[i]) * 0.2, k = (0.84 + c[i] * 0.1 + (a[i] - 0.5) * 0.14 + (b[i] - 0.5) * 0.08) * (1 - crack * 0.5) - pit;
      o[0] = k; o[1] = k * 0.99; o[2] = k * 0.975; o[3] = c[i] * 0.3 + d[i] * 0.3 - crack - pit * 2; o[4] = 0.9;
    }, 1.6);
  };
  R.metal = function (S) { // painted / galvanised metal: faint brushed lines, tiny dents
    var a = F('a'), c = F('c'), d = F('d');
    return paint(S, S, function (i, x, y, o) { var br = d[(y >> 4) * S + x], k = 0.95 + br * 0.05 + (a[i] - 0.5) * 0.04; o[0] = o[1] = o[2] = k; o[3] = br * 0.25 + c[i] * 0.12; o[4] = 0.38 + br * 0.2 + a[i] * 0.1; }, 0.8);
  };
  R.fabric = function (S) { // woven canvas: awnings, umbrellas, seats
    var c = F('c'), d = F('d');
    return paint(S, S, function (i, x, y, o) { var wx = Math.sin(x / S * 6.283 * 96) * 0.5 + 0.5, wy = Math.sin(y / S * 6.283 * 96) * 0.5 + 0.5, k = 0.86 + (wx * wy) * 0.1 + c[i] * 0.06; o[0] = o[1] = o[2] = k; o[3] = wx * 0.5 + wy * 0.5; o[4] = 0.94; }, 1.2);
  };
  /* the road: 256 x 1024 px = one lane-pair wide by 12 m long. Aggregate, wheel tracks, cracks, a patch, worn paint. */
  R.asphalt = function (S) {
    var W = S / 2, Hh = S * 2, a = fbmField(S * 2, 4, 6, 2.3), ag = whiteField(S * 2, 11), ag2 = whiteField(S * 2, 23), fine = fbmField(S * 2, 64, 3, 9.9, 0.7), cl = cellField(S * 2, 7, 5.5), s2 = S * 2;
    var ba = hex(0x3b3b3c), li = hex(0x77756f), dk = hex(0x19191a), pa = hex(0xe6e0cc), ye = hex(0xd8a82a), pt = hex(0x2a2a2b), t = [0, 0, 0];
    return paint(W, Hh, function (i, x, y, o) {
      var u = x / W, v = y / Hh, j = y * s2 + ((x * 2) % s2), jj = ((y * 2) % s2) * s2 + ((x * 4) % s2), n = a[j], st = ag[jj], st2 = ag2[jj], f = fine[jj];
      mix3(t, ba, li, ss(0.86, 0.99, st) * 0.75); mix3(t, t, dk, ss(0.84, 0.98, st2) * 0.8); var k = 0.82 + f * 0.3 + (n - 0.5) * 0.3;
      var track = Math.exp(-Math.pow((u - 0.28) / 0.075, 2)) + Math.exp(-Math.pow((u - 0.72) / 0.075, 2)); k *= 1 + track * 0.12; var oil = Math.exp(-Math.pow((u - 0.28 - 0.0) / 0.2, 2)) * 0 + Math.exp(-Math.pow((u - 0.5) / 0.03, 2)) * 0;
      var crack = ss(0.016, 0.004, cl.edge[j]) * ss(0.52, 0.66, n), inPatch = (u > 0.56 && u < 0.9 && v > 0.61 && v < 0.74) ? 1 : 0, seal = ss(0.012, 0.0, Math.abs(u - 0.56)) * (v > 0.61 && v < 0.74 ? 1 : 0) + ss(0.004, 0.0, Math.abs(v - 0.61)) * (u > 0.56 && u < 0.9 ? 1 : 0);
      if (inPatch) { mix3(t, t, pt, 0.6); k *= 0.9; }
      t[0] *= k; t[1] *= k; t[2] *= k; mix3(t, t, dk, c01(crack + seal) * 0.85);
      var wear = ss(0.3, 0.75, f * 0.6 + ag[j] * 0.25 + n * 0.5), edge = (ss(0.03, 0.036, u) * ss(0.066, 0.06, u) + ss(0.934, 0.94, u) * ss(0.97, 0.964, u)), dash = ss(0.484, 0.49, u) * ss(0.516, 0.51, u) * ss(0.075, 0.08, v) * ss(0.49, 0.485, v);
      var pe = edge * (0.55 + wear * 0.45) * (1 - crack), pd = dash * (0.6 + wear * 0.4) * (1 - crack); mix3(t, t, pa, pe * 0.92); mix3(t, t, ye, pd * 0.95);
      o[0] = t[0]; o[1] = t[1]; o[2] = t[2]; o[3] = 0.5 + (st - 0.5) * 0.5 + f * 0.25 - c01(crack + seal) * 1.2 + (pe + pd) * 0.12 - inPatch * 0.05; o[4] = 0.9 - track * 0.1 - (pe + pd) * 0.3 - inPatch * 0.12 + f * 0.06;
    }, 2.4);
  };
  /* leaf atlas, 2 x 2: [0] broadleaf spray, [1] second broadleaf spray, [2] conifer bough, [3] bush / dry spray. Alpha is the leaf mask;
     colour is bled into the empty texels so the small mip levels do not go dark at the leaf edges. */
  R.leaves = function (S) {
    var cv = document.createElement('canvas'); cv.width = cv.height = S; var g = cv.getContext('2d', { willReadFrequently: true }), h = S / 2, r = K.rnd(41), q, n;
    function leaf(x, y, len, wid, ang, c1, c2) { g.save(); g.translate(x, y); g.rotate(ang); var gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.3, -wid, len * 0.75, -wid * 0.8, len, 0); g.bezierCurveTo(len * 0.75, wid * 0.8, len * 0.3, wid, 0, 0); g.fill(); g.strokeStyle = 'rgba(20,40,10,.35)'; g.lineWidth = Math.max(1, S / 512); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0); g.stroke(); g.restore(); }
    function twig(x0, y0, x1, y1, w, c) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    function green(l, hue, sat) { return 'hsl(' + (hue == null ? 96 : hue) + ',' + (sat == null ? 38 : sat) + '%,' + l + '%)'; }
    for (q = 0; q < 2; q++) { // broadleaf sprays: a few twigs fanning up from the bottom centre, leaves in pairs
      g.save(); g.translate(q * h, 0); g.beginPath(); g.rect(0, 0, h, h); g.clip();
      for (n = 0; n < 7; n++) { var a = -Math.PI / 2 + (n / 6 - 0.5) * 2.3 + (r() - 0.5) * 0.25, L = h * (0.36 + r() * 0.1), bx = h / 2, by = h * 0.96 - (n % 2) * h * 0.1, ex = bx + Math.cos(a) * L * 1.15, ey = Math.max(h * 0.06, by + Math.sin(a) * L * 1.5); twig(bx, by, ex, ey, h * 0.012, '#4a3a26');
        for (var m = 0; m < 9; m++) { var tt = 0.18 + m / 9 * 0.84, lx = bx + (ex - bx) * tt, ly = by + (ey - by) * tt, la = a + (m % 2 ? 1 : -1) * (0.7 + r() * 0.5), li = 24 + r() * 16 + (q ? 3 : 0); leaf(lx, ly, h * (0.1 + r() * 0.055), h * (0.036 + r() * 0.018), la, green(li + 9, 92 + r() * 22, 34 + r() * 14), green(li, 100 + r() * 16, 36 + r() * 10)); } }
      g.restore();
    }
    g.save(); g.translate(0, h); g.beginPath(); g.rect(0, 0, h, h); g.clip(); // conifer bough: a drooping stem with needle fans
    twig(h * 0.5, h * 0.98, h * 0.5, h * 0.04, h * 0.02, '#4c3a28');
    for (n = 0; n < 15; n++) { var ty = h * (0.94 - n / 15 * 0.88), wd = h * (0.44 - n / 15 * 0.3); for (var sd = -1; sd <= 1; sd += 2) { var ex2 = h * 0.5 + sd * wd, ey2 = ty - wd * 0.42; twig(h * 0.5, ty, ex2, ey2, h * 0.008, '#4a3c2a');
        for (m = 0; m < 16; m++) { var t2 = m / 16, nx = h * 0.5 + (ex2 - h * 0.5) * t2, ny = ty + (ey2 - ty) * t2, nl = h * (0.05 + r() * 0.035) * (1 - t2 * 0.35); g.strokeStyle = green(17 + r() * 15, 108 + r() * 26, 30 + r() * 14); g.lineWidth = Math.max(1, h * 0.0075); g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + sd * nl * 0.5, ny - nl); g.stroke(); g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + sd * nl * 0.3, ny + nl * 0.85); g.stroke(); } } }
    g.restore();
    g.save(); g.translate(h, h); g.beginPath(); g.rect(0, 0, h, h); g.clip(); // bush spray: small dense leaves on wiry stems
    for (n = 0; n < 11; n++) { var a3 = -Math.PI / 2 + (n / 10 - 0.5) * 2.6 + (r() - 0.5) * 0.2, L3 = h * (0.4 + r() * 0.42), ex3 = h / 2 + Math.cos(a3) * L3 * 0.9, ey3 = Math.max(h * 0.05, h * 0.97 + Math.sin(a3) * L3); twig(h / 2, h * 0.97, ex3, ey3, h * 0.008, '#54452e');
      for (m = 0; m < 13; m++) { var t3 = 0.15 + m / 13 * 0.88, li3 = 24 + r() * 16; leaf(h / 2 + (ex3 - h / 2) * t3, h * 0.97 + (ey3 - h * 0.97) * t3, h * (0.05 + r() * 0.035), h * (0.02 + r() * 0.012), a3 + (m % 2 ? 1 : -1) * (0.8 + r() * 0.6), green(li3 + 8, 84 + r() * 26, 30 + r() * 12), green(li3, 92 + r() * 20, 32 + r() * 10)); } }
    g.restore();
    var im = g.getImageData(0, 0, S, S), d = im.data, i, cnt = 0, sr = 0, sg = 0, sb = 0;
    for (i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; cnt++; }
    sr = sr / cnt | 0; sg = sg / cnt | 0; sb = sb / cnt | 0; for (i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = sr; d[i + 1] = sg; d[i + 2] = sb; }
    var t = new T.DataTexture(new Uint8Array(d.buffer.slice(0)), S, S, T.RGBAFormat, T.UnsignedByteType); t.flipY = false; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
    return { map: t, w: S, h: S, coverage: cnt / (S * S) };
  };
  /* four noise fields in one texture, for shaders (clouds, stains, wind) */
  R.noise = function (S) {
    var s = Math.min(256, S), a = fbmField(s, 4, 6, 1.9), b = fbmField(s, 8, 5, 6.1), c = fbmField(s, 16, 4, 3.3), w = whiteField(s, 7), d = new Uint8Array(s * s * 4);
    for (var i = 0; i < s * s; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = c[i] * 255; d[i * 4 + 3] = w[i] * 255; }
    var t = tex(d, s, s, false); t.anisotropy = 1; return { map: t };
  };

  RT.set = function (name) {
    if (RT.cache[name]) return RT.cache[name];
    var S = RT.size; if (name === 'leaves') S = Math.max(512, RT.size); var o = R[name](S); o.name = name; return (RT.cache[name] = o);
  };
  RT.has = function (name) { return !!R[name]; };
  RT.freeFields = function () { RT.fields = {}; };

  /* ---------- three-sided material: lays a set on a mesh without uvs, in the mesh's own space ---------- */
  var TRI_V0 = 'varying vec3 vTriP; varying vec3 vTriN; varying mat3 vTriM;\n',
    TRI_V1 = '#include <begin_vertex>\n vTriP = position; vTriN = normal; vTriM = normalMatrix;\n#ifdef USE_INSTANCING\n vTriM = normalMatrix * mat3(instanceMatrix);\n#endif\n',
    TRI_F0 = 'uniform sampler2D triMap; uniform sampler2D triNor; uniform sampler2D triRgh; uniform vec4 triK; varying vec3 vTriP; varying vec3 vTriN; varying mat3 vTriM;\n' +
      'vec3 triW(){ vec3 w = pow(abs(normalize(vTriN)), vec3(6.0)); return w / (w.x + w.y + w.z); }\n',
    TRI_F1 = '#include <color_fragment>\n vec3 tw = triW(); vec2 tux = vTriP.zy * triK.x, tuy = vTriP.xz * triK.x, tuz = vTriP.xy * triK.x;\n' +
      ' vec3 tcol = texture2D(triMap, tux).rgb * tw.x + texture2D(triMap, tuy).rgb * tw.y + texture2D(triMap, tuz).rgb * tw.z; diffuseColor.rgb *= mix(vec3(1.0), tcol * triK.w, triK.y);\n',
    TRI_F2 = '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * mix(1.0, (texture2D(triRgh, tux).g * tw.x + texture2D(triRgh, tuy).g * tw.y + texture2D(triRgh, tuz).g * tw.z) * 1.12, triK.y), 0.04, 1.0);\n',
    TRI_F3 = '#include <normal_fragment_maps>\n { vec3 N0 = normalize(vTriN); vec3 tx = texture2D(triNor, tux).xyz * 2.0 - 1.0, ty = texture2D(triNor, tuy).xyz * 2.0 - 1.0, tz = texture2D(triNor, tuz).xyz * 2.0 - 1.0;\n' +
      '  tx.xy *= triK.z; ty.xy *= triK.z; tz.xy *= triK.z; vec3 nx = vec3(0.0, tx.y, tx.x) + vec3(sign(N0.x) * tx.z, 0.0, 0.0), ny = vec3(ty.x, 0.0, ty.y) + vec3(0.0, sign(N0.y) * ty.z, 0.0), nz = vec3(tz.x, tz.y, 0.0) + vec3(0.0, 0.0, sign(N0.z) * tz.z);\n' +
      '  vec3 on = normalize(N0 + (nx - vec3(sign(N0.x),0.0,0.0)) * tw.x + (ny - vec3(0.0,sign(N0.y),0.0)) * tw.y + (nz - vec3(0.0,0.0,sign(N0.z))) * tw.z); vec3 vn = normalize(vTriM * on); normal = gl_FrontFacing ? vn : -vn; }\n';
  RT.patchTri = function (mat, set, o) {
    o = o || {}; var k = new T.Vector4(o.scale == null ? 0.5 : o.scale, o.mix == null ? 1 : o.mix, o.bump == null ? 1 : o.bump, o.gain == null ? 1 : o.gain);
    mat.userData.tri = { set: set, k: k }; var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(mat, sh, r); sh.uniforms.triMap = { value: set.map }; sh.uniforms.triNor = { value: set.normalMap }; sh.uniforms.triRgh = { value: set.roughnessMap }; sh.uniforms.triK = { value: k };
      sh.vertexShader = TRI_V0 + sh.vertexShader.replace('#include <begin_vertex>', TRI_V1);
      sh.fragmentShader = TRI_F0 + sh.fragmentShader.replace('#include <color_fragment>', TRI_F1).replace('#include <roughnessmap_fragment>', TRI_F2).replace('#include <normal_fragment_maps>', TRI_F3);
    };
    mat.customProgramCacheKey = function () { return 'tri' + set.name + (o.key || ''); }; mat.needsUpdate = true; return mat;
  };
  RT.tri = function (name, o) {
    o = o || {}; var m = new T.MeshStandardMaterial({ vertexColors: o.vertexColors !== false, color: o.color == null ? 0xffffff : o.color, roughness: o.roughness == null ? 0.9 : o.roughness, metalness: o.metalness || 0, side: o.side || T.FrontSide, envMapIntensity: o.env == null ? 1 : o.env });
    return RT.patchTri(m, RT.set(name), o);
  };
})();
