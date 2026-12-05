/* Mind Curator Studio — drive: scenery shapes (own procedural code, three.js).
   Trees, rocks, desert plants, flowers and a few country set pieces. Every shape is built from smooth profiles
   (lathes, swept tubes, soft ball clusters) with painted vertex shading. Parts marked t:1 take the per-instance
   colour (leaves, petals, stone); parts marked t:0 keep their own colour (trunks, stems). lod 0 = light, 1 = full. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC, K = MC && MC.K; if (!T || !K) return;
  var PI = Math.PI, Sc = MC.Scn = {};
  function lerp(a, b, t) { return a + (b - a) * t; }
  function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /* shade a soft cluster: darker low and inside, lighter on top, a little mottling */
  function leafShade(g, y0, y1, seed) { return K.vcol(g, function (x, y, z, nx, ny) { return lerp(0.5, 1.0, c01((y - y0) / (y1 - y0))) * (0.9 + 0.1 * ny) * (0.93 + 0.14 * K.fbm(x * 2.3 + seed, z * 2.3 + y, 2)); }); }
  function trunk(pts, r0, r1, seg, col) { var g = K.sweep(pts, function (u) { return lerp(r0, r1, u) * (1 + 0.45 * Math.pow(1 - u, 6)); }, seg, pts.length * 2); K.vcol(g, function (x, y) { return 0.8 + 0.25 * K.fbm(x * 9, y * 3, 2); }); return { g: g, c: col || 0x6b4a2e, t: 0 }; }

  /* ---------- conifers: a lathe of overlapping skirts, wobbled so it is not a perfect solid of revolution ---------- */
  function pine(lod, v) {
    var tiers = lod ? 4 : 3, seg = lod ? 12 : 7, Ht = v ? 3.0 : 3.7, R = v ? 1.12 : 0.92, y0 = 0.6, pts = [[0.001, y0 + 0.1]], t;
    for (t = 0; t < tiers; t++) { var f = t / tiers, th = (Ht - y0) / tiers, yb = y0 + th * t, r = R * (1 - f * 0.8), yt = yb + th * 1.45; pts.push([r * 0.3, yb + 0.1], [r * 0.82, yb - 0.02], [r, yb + 0.05], [r * 0.74, yb + th * 0.42], [r * 0.3, Math.min(yt, Ht - 0.05)]); }
    pts.push([0.001, Ht + 0.12]);
    var g = K.lathe(pts, seg), p = g.attributes.position, i;
    for (i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.1 * Math.sin(a * 3 + y * 2.2) + 0.07 * Math.sin(a * 5 - y * 3.1 + 1.3); p.setXYZ(i, x * k, y - Math.hypot(x, z) * 0.1, z * k); }
    g.computeVertexNormals();
    K.vcol(g, function (x, y, z, nx, ny) { var rr = Math.hypot(x, z) / R; return lerp(0.58, 1.02, c01((y - y0) / (Ht - y0))) * (ny < -0.15 ? 0.6 : 1) * (0.86 + 0.3 * rr); });
    return K.merge([trunk([[0, -0.1, 0], [0.02, 0.4, 0.01], [0, 0.95, 0]], 0.13, 0.08, lod ? 8 : 6, 0x5a3d26), { g: g, t: 1 }]);
  }
  /* ---------- broadleaf trees: a bent trunk and a crown of soft balls shaded as one volume ---------- */
  function crown(list, lod, seed) { var l = list.map(function (q, i) { return [q[0], q[1], q[2], q[3], q[4] || 1, lod ? (i < 2 ? 12 : 9) : 8, lod ? (i < 2 ? 8 : 6) : 5]; }); if (!lod) l = l.slice(0, 4); var g = K.puffs(l, 0.6, seed), y0 = 1e9, y1 = -1e9, p = g.attributes.position; for (var i = 0; i < p.count; i++) { var y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; } return { g: leafShade(g, y0, y1, seed), t: 1 }; }
  function oak(lod) { return K.merge([trunk([[0, -0.1, 0], [0.04, 0.6, 0.02], [-0.03, 1.3, 0], [0.05, 1.9, 0.03]], 0.17, 0.09, lod ? 8 : 6), lod ? trunk([[0, 1.1, 0], [0.35, 1.5, 0.1], [0.6, 1.8, 0.15]], 0.07, 0.04, 6) : null, crown([[0, 2.35, 0, 1.05], [0.78, 2.0, 0.22, 0.72], [-0.74, 2.05, -0.3, 0.68], [0.1, 2.05, 0.78, 0.62], [-0.15, 2.0, -0.74, 0.6], [0.22, 3.0, -0.05, 0.64]], lod, 3)].filter(Boolean)); }
  function poplar(lod) { return K.merge([trunk([[0, -0.1, 0], [0.02, 0.7, 0], [0, 1.4, 0.02]], 0.12, 0.07, lod ? 8 : 6), crown([[0, 1.75, 0, 0.66, 1.45], [0.04, 2.9, 0.02, 0.56, 1.5], [0, 3.9, 0, 0.36, 1.6], [0.2, 2.2, -0.2, 0.4, 1.4]], lod, 8)]); }
  function acacia(lod) { return K.merge([trunk([[0, -0.1, 0], [0.1, 0.8, 0.03], [0.02, 1.6, 0], [-0.25, 2.3, -0.1]], 0.16, 0.07, lod ? 8 : 6, 0x7a5636), trunk([[0.04, 1.3, 0], [0.5, 1.9, 0.12], [0.85, 2.3, 0.2]], 0.08, 0.04, 6, 0x7a5636), crown([[0, 2.62, 0, 1.5, 0.36], [1.05, 2.5, 0.3, 0.95, 0.38], [-0.95, 2.52, -0.4, 1.0, 0.38], [0.1, 2.5, -1.05, 0.82, 0.36], [0.05, 2.5, 1.0, 0.78, 0.36], [0.2, 2.86, 0.1, 0.8, 0.34]], lod, 12)]); }
  function bush(lod, flowers) {
    var parts = [crown([[0, 0.34, 0, 0.56, 0.72], [0.44, 0.26, 0.12, 0.38, 0.72], [-0.36, 0.28, -0.2, 0.4, 0.72], [0.05, 0.3, 0.42, 0.34, 0.7]], lod, 21)];
    if (flowers) { parts[0].t = 0; parts[0].c = 0x4f8f45; var r = K.rnd(4); for (var i = 0; i < (lod ? 12 : 7); i++) { var a = r() * 6.28, e = 0.35 + r() * 0.75, rad = 0.52; parts.push({ g: K.sph(0.075, lod ? 6 : 4, lod ? 4 : 3), t: 1, m: K.mx([Math.cos(a) * Math.sin(e) * rad, 0.34 + Math.cos(e) * rad * 0.72, Math.sin(a) * Math.sin(e) * rad]) }); } }
    return K.merge(parts);
  }
  /* ---------- flowers: a low leafy mound with blossoms; the blossoms take the instance colour ---------- */
  function flowers(lod) {
    var mound = K.puffs([[0, 0.07, 0, 0.3, 0.42, lod ? 8 : 6, lod ? 5 : 4]], 0.4, 2); K.vcol(mound, function (x, y) { return 0.75 + y * 1.6; });
    var parts = [{ g: mound, c: 0x4c9440, t: 0 }], r = K.rnd(12), n = lod ? 7 : 5;
    for (var i = 0; i < n; i++) { var a = i / n * 6.28 + r(), d = 0.08 + r() * 0.2, h = 0.2 + r() * 0.2; parts.push({ g: K.cyl(0.012, 0.012, h, 3), c: 0x3f7f38, t: 0, m: K.mx([Math.cos(a) * d, h / 2, Math.sin(a) * d]) }); parts.push({ g: K.sph(0.062, lod ? 6 : 4, lod ? 4 : 3), t: 1, m: K.mx([Math.cos(a) * d, h + 0.02, Math.sin(a) * d], null, [1, 0.7, 1]) }); }
    return K.merge(parts);
  }
  /* ---------- stone: a weathered boulder, flat underneath, smooth normals, shaded by height ---------- */
  function boulder(lod, seed, sx, sy, sz) {
    var g = new T.IcosahedronGeometry(1, lod ? 3 : 2), p = g.attributes.position, v = new T.Vector3(); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); var k = 1 + (K.fbm(v.x * 1.3 + seed, v.y * 1.3 + v.z * 1.1 - seed, 2) - 0.5) * 0.85 + (K.fbm(v.x * 3.4 - seed, v.z * 3.4 + v.y * 2.9, 2) - 0.5) * 0.22; p.setXYZ(i, v.x * k * (sx || 1), Math.max(-0.22, v.y * k * (sy || 0.66)) + 0.2, v.z * k * (sz || 0.86)); }
    g = K.soft(g); K.vcol(g, function (x, y, z, nx, ny) { return (0.66 + 0.3 * c01(y / 0.8)) * (0.84 + 0.16 * ny) * (0.9 + 0.2 * K.fbm(x * 4 + seed, z * 4 + y * 3, 2)); }); return g;
  }
  function rocks(lod) { return K.merge([{ g: boulder(lod, 4), t: 1 }, { g: boulder(lod ? 2 : 1, 9, 0.5, 0.4, 0.55), t: 1, m: K.mx([0.95, -0.04, 0.35]) }]); }
  /* banded table rock for the desert */
  function mesa(lod) {
    var g = K.lathe([[0.001, -0.1], [1.34, -0.1], [1.2, 0.2], [1.02, 0.5], [0.96, 0.62], [0.9, 1.0], [0.84, 1.24], [0.74, 1.34], [0.7, 1.62], [0.62, 1.82], [0.4, 1.9], [0.001, 1.92]], lod ? 22 : 12), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.16 * (K.fbm(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + y * 0.7, 3) - 0.5) * 2 + 0.05 * Math.sin(a * 9 + y * 4); p.setXYZ(i, x * k, y, z * k); }
    g.computeVertexNormals(); K.vcol(g, function (x, y, z, nx, ny) { var band = 0.5 + 0.5 * Math.sin(y * 11 + K.fbm(x, z, 2) * 2.5); return (0.7 + 0.32 * band) * (0.8 + 0.2 * ny) * (y > 1.84 ? 1.12 : 1); });
    return K.merge([{ g: g, t: 1 }]);
  }
  function hoodoo(lod) {
    var g = K.lathe([[0.001, -0.1], [0.62, -0.1], [0.46, 0.4], [0.36, 0.9], [0.4, 1.3], [0.3, 1.8], [0.34, 2.2], [0.26, 2.6], [0.52, 2.72], [0.56, 2.95], [0.3, 3.12], [0.001, 3.14]], lod ? 14 : 8), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.2 * (K.fbm(Math.cos(a) * 2 + 2, Math.sin(a) * 2 + y, 2) - 0.5) * 2; p.setXYZ(i, x * k + Math.sin(y * 1.3) * 0.06, y, z * k); }
    g.computeVertexNormals(); K.vcol(g, function (x, y, z, nx, ny) { return (0.72 + 0.3 * (0.5 + 0.5 * Math.sin(y * 9))) * (0.82 + 0.18 * ny) * (y > 2.66 ? 0.78 : 1); });
    return K.merge([{ g: g, t: 1 }]);
  }
  /* ---------- desert plants ---------- */
  function ribs(g, n, amp) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + amp * Math.cos(a * n); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return K.vcol(g, function (x, y, z) { return 0.82 + 0.2 * Math.cos(Math.atan2(z, x) * n); }); }
  function saguaro(lod) {
    var seg = lod ? 12 : 7, col = ribs(K.lathe([[0.001, -0.1], [0.2, -0.1], [0.22, 0.6], [0.21, 1.8], [0.19, 2.3], [0.13, 2.52], [0.001, 2.6]], seg), seg > 8 ? 6 : 0, 0.07), parts = [{ g: col, t: 1 }];
    [[1, 0.95, 0.95, 0], [-1, 1.25, 0.7, 0.5]].forEach(function (q) { var s = q[0], g = K.sweep([[s * 0.15, q[1], q[3] * 0.1], [s * 0.5, q[1] + 0.04, q[3] * 0.3], [s * 0.62, q[1] + 0.3, q[3] * 0.36], [s * 0.62, q[1] + q[2], q[3] * 0.36]], function () { return 0.115; }, lod ? 8 : 6, lod ? 10 : 6, true); K.vcol(g, function (x, y) { return 0.88 + 0.1 * Math.sin(y * 6); }); parts.push({ g: g, t: 1 }); });
    parts.push({ g: K.sph(0.07, 6, 4), c: 0xF2A6B8, t: 0, m: K.mx([0.05, 2.6, 0]) }, { g: K.sph(0.06, 6, 4), c: 0xFFE08A, t: 0, m: K.mx([-0.06, 2.58, 0.05]) });
    return K.merge(parts);
  }
  function barrel(lod) {
    var g = ribs(K.lathe([[0.001, -0.05], [0.3, -0.05], [0.4, 0.2], [0.38, 0.5], [0.24, 0.7], [0.001, 0.74]], lod ? 16 : 8), lod ? 8 : 0, 0.08), parts = [{ g: g, t: 1 }];
    for (var i = 0; i < 5; i++) { var a = i / 5 * 6.28; parts.push({ g: K.sph(0.07, 6, 4), c: i % 2 ? 0xE8447A : 0xF07A2A, t: 0, m: K.mx([Math.cos(a) * 0.12, 0.74, Math.sin(a) * 0.12], null, [1, 0.6, 1]) }); }
    return K.merge(parts);
  }
  function pear(lod) {
    var parts = [], a = lod ? 10 : 7, b = lod ? 7 : 5;
    [[0, 0.36, 0, 0.4, 0, 0], [0.28, 0.82, 0.03, 0.3, 0.5, -0.5], [-0.26, 0.86, -0.03, 0.28, -0.4, 0.55], [0.36, 1.26, 0.06, 0.22, 0.9, -0.2], [-0.05, 1.3, -0.05, 0.2, -0.2, 0.2]].forEach(function (q, i) { var g = K.sph(1, a, b); K.vcol(g, function (x, y) { return 0.8 + 0.22 * y; }); parts.push({ g: g, t: 1, m: K.mx([q[0], q[1], q[2]], [0, q[4], q[5]], [q[3], q[3] * 1.25, q[3] * 0.3]) }); if (i > 0) parts.push({ g: K.sph(0.06, 6, 4), c: 0xD8327A, t: 0, m: K.mx([q[0] + (q[5] < 0 ? 0.08 : -0.08), q[1] + q[3] * 1.2, q[2]]) }); });
    return K.merge(parts);
  }
  function palm(lod) {
    var parts = [], tr = K.sweep([[0, -0.1, 0], [0.12, 1.0, 0.02], [0.4, 2.2, 0.05], [0.8, 3.3, 0.08], [1.0, 4.1, 0.1]], function (u) { return lerp(0.2, 0.11, u) * (1 + 0.35 * Math.pow(1 - u, 5)); }, lod ? 8 : 6, lod ? 16 : 8);
    K.vcol(tr, function (x, y) { return 0.78 + 0.2 * Math.sin(y * 14); }); parts.push({ g: tr, c: 0x8a6842, t: 0 });
    var n = lod ? 11 : 7, segs = lod ? 6 : 4;
    for (var f = 0; f < n; f++) {
      var a = f / n * 6.28 + (f % 2) * 0.3, len = 2.1 + (f % 3) * 0.25, lift = 0.5 + (f % 2) * 0.35, pos = [], idx = [], col = [], i;
      for (i = 0; i <= segs; i++) { var u = i / segs, d = u * len, y = lift * Math.sin(u * 1.9) * 1.1 - u * u * 1.5, w = 0.34 * Math.sin(Math.min(1, u * 1.15 + 0.08) * PI) + 0.02, cx = Math.cos(a), cz = Math.sin(a); pos.push(cx * d + cz * w, y - 0.14, cz * d - cx * w, cx * d, y, cz * d, cx * d - cz * w, y - 0.14, cz * d + cx * w); var sh = 0.72 + 0.34 * u; col.push(sh * 0.86, sh * 0.86, sh * 0.86, sh, sh, sh, sh * 0.86, sh * 0.86, sh * 0.86); if (i < segs) { var o = i * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); } }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); parts.push({ g: g, t: 1, m: K.mx([1.0, 4.12, 0.1]) });
    }
    for (var c = 0; c < 3; c++) parts.push({ g: K.sph(0.13, 7, 5), c: 0x6a4a2a, t: 0, m: K.mx([1.0 + Math.cos(c * 2.1) * 0.16, 3.98, 0.1 + Math.sin(c * 2.1) * 0.16]) });
    return K.merge(parts);
  }
  /* ---------- farm bits ---------- */
  function bale(lod) { var g = K.cyl(0.62, 0.62, 1.2, lod ? 18 : 10); K.vcol(g, function (x, y, z, nx, ny) { return Math.abs(ny) > 0.9 ? 0.74 + 0.2 * Math.sin(Math.hypot(x, z) * 34) : 0.9 + 0.12 * Math.sin(y * 30 + Math.atan2(z, x) * 3); }); return K.merge([{ g: g, c: 0xD9A53C, t: 0, m: K.mx([0, 0.6, 0], [PI / 2, 0, 0]) }]); }
  function sunflower(lod) {
    var parts = [{ g: K.cyl(0.03, 0.04, 1.5, 5), c: 0x4c8a3a, t: 0, m: K.mx([0, 0.75, 0]) }], n = lod ? 12 : 7;
    [0.55, 0.95].forEach(function (y, i) { parts.push({ g: K.sph(0.2, 6, 4), c: 0x4f9440, t: 0, m: K.mx([i ? -0.2 : 0.2, y, 0], [0, 0, i ? 0.5 : -0.5], [1, 0.14, 0.55]) }); });
    parts.push({ g: K.cyl(0.14, 0.14, 0.06, n), c: 0x5a371c, t: 0, m: K.mx([0, 1.55, 0.06], [PI / 2 - 0.25, 0, 0]) });
    for (var i = 0; i < n; i++) { var a = i / n * 6.28; parts.push({ g: K.sph(0.09, 5, 3), c: 0xF7B81C, t: 0, m: K.mx([Math.cos(a) * 0.21, 1.55 + Math.sin(a) * 0.2, 0.05 - Math.sin(a) * 0.05], [0, 0, a], [1.25, 0.5, 0.25]) }); }
    return K.merge(parts);
  }
  function logs(lod) { var parts = [], s = lod ? 12 : 7; [[0, 0.2, 0, 0], [0.42, 0.2, 0.02, 0.06], [0.21, 0.55, 0.01, -0.04]].forEach(function (q) { var g = K.cyl(0.2, 0.21, 1.7, s); K.vcol(g, function (x, y, z, nx, ny) { return Math.abs(ny) > 0.9 ? 1.5 - Math.hypot(x, z) * 2 : 0.8 + 0.2 * K.fbm(y * 3, Math.atan2(z, x) * 3, 2); }); parts.push({ g: g, c: 0x7a5232, t: 0, m: K.mx([q[0], q[1], q[2]], [PI / 2, q[3], 0]) }); }); return K.merge(parts); }
  function mushroom(lod) { var s = lod ? 10 : 6, parts = [{ g: K.lathe([[0.001, 0], [0.07, 0], [0.05, 0.2], [0.001, 0.22]], s), c: 0xF3E6C8, t: 0 }, { g: K.lathe([[0.03, 0.18], [0.2, 0.2], [0.17, 0.3], [0.08, 0.37], [0.001, 0.39]], s), c: 0xC8321E, t: 0 }]; [[0.1, 0.31, 0.02], [-0.06, 0.34, 0.07], [0, 0.33, -0.1]].forEach(function (q) { parts.push({ g: K.sph(0.025, 5, 3), c: 0xFFF3DC, t: 0, m: K.mx(q) }); }); [[0.22, 0, 0.1, 0.6], [-0.18, 0, -0.12, 0.75]].forEach(function (q) { parts.push({ g: K.lathe([[0.001, 0], [0.07, 0], [0.05, 0.2], [0.001, 0.22]], s), c: 0xF3E6C8, t: 0, m: K.mx([q[0], 0, q[2]], null, q[3]) }, { g: K.lathe([[0.03, 0.18], [0.2, 0.2], [0.17, 0.3], [0.08, 0.37], [0.001, 0.39]], s), c: 0xC8321E, t: 0, m: K.mx([q[0], 0, q[2]], null, q[3]) }); }); return K.merge(parts); }

  /* the instanced kinds; `two` = drawn double-sided (leaf blades) */
  Sc.geos = function (lod) {
    return { pine: pine(lod, 0), spruce: pine(lod, 1), oak: oak(lod), poplar: poplar(lod), acacia: acacia(lod), bush: bush(0, false), bloom: bush(0, true), flowers: flowers(0), rock: rocks(lod), mesa: mesa(lod), hoodoo: hoodoo(lod), saguaro: saguaro(lod), barrel: barrel(lod), pear: pear(lod), palm: palm(lod), bale: bale(lod), sunflower: sunflower(0), logs: logs(lod), mushroom: mushroom(0) };
  };
  Sc.stone = { rock: 1, mesa: 1, hoodoo: 1, bale: 1, logs: 1, mushroom: 1, saguaro: 1, barrel: 1, pear: 1 }; // no wind sway
  Sc.two = { palm: 1 };
  Sc.noShadow = { flowers: 1, mushroom: 1, bush: 1, bloom: 1 };
  Sc.boulder = boulder;

  /* ---------- set pieces (baked groups in the shared materials) ---------- */
  function gable(w, h, d) { var s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); var g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }); g.translate(0, 0, -d / 2); g.deleteAttribute('uv'); return g; }
  Sc.gable = gable;
  Sc.barn = function () {
    var b = new K.Bag(), RED = 0xA8321F, TRIM = 0xF3E3C3, ROOF = 0x4b3a33, i;
    b.add('matte', K.rbox(7.2, 0.3, 9.4, 0.08), 0x8a5a3a, [0, 0.1, 0]); b.add('matte', K.rbox(6.6, 3.6, 8.8, 0.06), RED, [0, 2.0, 0]); b.add('matte', gable(6.6, 2.4, 8.8), RED, [0, 3.78, 0]);
    [-1, 1].forEach(function (s) { b.add('matte', K.rbox(4.3, 0.16, 9.5, 0.05), ROOF, [s * 1.82, 5.02, 0], [0, 0, -s * 0.63]); });
    b.add('matte', K.rbox(0.5, 0.18, 9.6, 0.06), ROOF, [0, 6.2, 0]);
    [-1, 1].forEach(function (e) { var z = e * 4.43; b.add('matte', K.rbox(2.9, 3.0, 0.1, 0.03), 0x8f2a1a, [0, 1.7, z]); b.add('matte', K.rbox(3.1, 0.14, 0.14, 0.03), TRIM, [0, 3.26, z]); [-1.5, 0, 1.5].forEach(function (x) { b.add('matte', K.rbox(0.14, 3.0, 0.14, 0.03), TRIM, [x, 1.7, z]); }); [-1, 1].forEach(function (s) { b.add('matte', K.rbox(0.12, 3.3, 0.12, 0.03), TRIM, [s * 0.75, 1.7, z + e * 0.02], [0, 0, s * 0.46]); }); b.add('glass', K.cyl(0.5, 0.5, 0.1, 18), 0x24404a, [0, 4.75, z], [PI / 2, 0, 0]); b.add('matte', K.tor(0.52, 0.07, 6, 20), TRIM, [0, 4.75, z + e * 0.04]); });
    for (i = -1; i <= 1; i++) { [-1, 1].forEach(function (s) { b.add('matte', K.rbox(0.1, 1.2, 1.0, 0.03), TRIM, [s * 3.31, 2.6, i * 2.6]); b.add('glow', K.rbox(0.1, 0.96, 0.76, 0.02), 0xFFD27A, [s * 3.33, 2.6, i * 2.6]); }); }
    // silo beside it
    b.add('matte', K.cyl(1.5, 1.5, 6.4, 24), 0xC9763E, [5.4, 3.2, -1.6]); [1.2, 2.8, 4.4, 6.0].forEach(function (y) { b.add('satin', K.tor(1.52, 0.05, 6, 28), 0x6a3a24, [5.4, y, -1.6], [PI / 2, 0, 0]); }); b.add('satin', K.lathe([[1.56, 0], [1.3, 0.5], [0.8, 0.9], [0.001, 1.08]], 24), 0x8f3a26, [5.4, 6.4, -1.6]);
    return b.build();
  };
  Sc.windmill = function () {
    var b = new K.Bag(), g = new T.Group();
    b.add('matte', K.lathe([[0.001, 0], [2.0, 0], [1.9, 0.5], [1.25, 6.2], [1.3, 6.5], [0.001, 6.5]], 24), 0xE0B878); b.add('matte', K.lathe([[1.42, 6.5], [1.1, 7.2], [0.5, 7.7], [0.001, 7.8]], 24), 0x9A3322);
    b.add('matte', K.rbox(0.9, 1.7, 0.12, 0.04), 0x6a3f28, [0, 0.95, 1.93], [-0.1, 0, 0]); [2.6, 4.6].forEach(function (y, i) { b.add('glow', K.rbox(0.5, 0.7, 0.1, 0.03), 0xFFD27A, [0, y, 1.72 - i * 0.2], [-0.1, 0, 0]); });
    b.add('satin', K.cyl(0.14, 0.14, 1.2, 10), 0x4a3324, [0, 6.6, 1.5], [PI / 2, 0, 0]); b.build(g);
    var w = new K.Bag(); w.add('satin', K.sph(0.3, 12, 8), 0x9A3322, [0, 0, 0.1]);
    for (var i = 0; i < 4; i++) { w.push([0, 0, 0], [0, 0, i * PI / 2]); w.add('satin', K.rbox(0.12, 4.6, 0.1, 0.03), 0x5a3d28, [0, 2.4, 0]); w.add('matte', K.rbox(1.0, 3.3, 0.05, 0.02), 0xF0D9A8, [0.56, 2.9, 0]); for (var k = 0; k < 6; k++) w.add('satin', K.rbox(1.0, 0.05, 0.08, 0.02), 0x5a3d28, [0.56, 1.4 + k * 0.6, 0.02]); w.pop(); }
    var wheel = w.build(); wheel.position.set(0, 6.6, 2.15); g.add(wheel); g.userData.spin = wheel; return g;
  };
  Sc.cabin = function () {
    var b = new K.Bag(), LOG = 0x8a5a36, i;
    b.add('matte', K.rbox(6.4, 0.3, 5.4, 0.08), 0x6d4a30, [0, 0.12, 0]);
    for (i = 0; i < 7; i++) { [-1, 1].forEach(function (s) { b.add('matte', K.cyl(0.22, 0.22, 6.0, 10), i % 2 ? LOG : 0x7a4e2e, [0, 0.48 + i * 0.42, s * 2.3], [0, 0, PI / 2]); b.add('matte', K.cyl(0.22, 0.22, 5.0, 10), i % 2 ? 0x7a4e2e : LOG, [s * 2.8, 0.48 + i * 0.42, 0], [PI / 2, 0, 0]); }); }
    b.add('matte', gable(5.8, 2.0, 4.8), LOG, [0, 3.2, 0], [0, PI / 2, 0]); [-1, 1].forEach(function (s) { b.add('matte', K.rbox(6.9, 0.16, 3.5, 0.05), 0x3F7A55, [0, 4.1, s * 1.42], [s * 0.68, 0, 0]); }); b.add('matte', K.rbox(7.0, 0.2, 0.4, 0.06), 0x2f5f44, [0, 5.18, 0]);
    b.add('matte', K.rbox(1.1, 2.1, 0.14, 0.04), 0x5a2f1e, [0.9, 1.3, 2.5]); [-1.5].forEach(function (x) { b.add('matte', K.rbox(1.5, 1.2, 0.12, 0.04), 0xF0DDB8, [x, 1.9, 2.5]); b.add('glow', K.rbox(1.26, 0.96, 0.14, 0.03), 0xFFD27A, [x, 1.9, 2.5]); b.add('matte', K.box(0.06, 0.96, 0.16), 0xF0DDB8, [x, 1.9, 2.5]); });
    b.add('matte', K.rbox(0.9, 3.2, 0.9, 0.06), 0x9c5a3c, [-2.0, 4.0, -0.8]); b.add('matte', K.rbox(1.06, 0.2, 1.06, 0.05), 0x7a3f28, [-2.0, 5.6, -0.8]);
    b.add('matte', K.rbox(3.4, 0.14, 1.5, 0.04), 0x9a6c40, [0.4, 0.36, 3.2]); [-1.1, 1.9].forEach(function (x) { b.add('matte', K.cyl(0.09, 0.09, 2.3, 8), 0x7a4e2e, [x, 1.5, 3.8]); }); b.add('matte', K.rbox(3.6, 0.12, 1.7, 0.04), 0x3F7A55, [0.4, 2.7, 3.3], [0.18, 0, 0]);
    return b.build();
  };
  Sc.pier = function () {
    var b = new K.Bag(), i; for (i = 0; i < 9; i++) b.add('matte', K.rbox(1.8, 0.08, 0.5, 0.02), i % 2 ? 0x9a7248 : 0xa97f52, [0, 0.5, -i * 0.56]); for (i = 0; i < 4; i++) [-0.8, 0.8].forEach(function (x) { b.add('matte', K.cyl(0.09, 0.1, 1.9, 8), 0x6a4a30, [x, -0.2, -i * 1.5]); });
    // a rowing boat tied up at the end
    var hull = K.lathe([[0.001, 0], [0.4, 0.04], [0.6, 0.3], [0.64, 0.5]], 14); hull.scale(1, 1, 2.3); b.add('paint', hull, 0xD43D2A, [1.5, -0.1, -4.2]); b.add('satin', K.rbox(1.1, 0.06, 0.3, 0.02), 0xF2D9A0, [1.5, 0.27, -4.2]); b.add('satin', K.rbox(0.06, 0.06, 2.6, 0.02), 0xF2D9A0, [1.5, 0.44, -4.2], [0.2, 0.5, 0]);
    return b.build();
  };
  Sc.camp = function () {
    var b = new K.Bag(), tents = [[-3.2, -1.2, 0.5, 0xD9532E, 0xF4E2B8], [3.0, -1.6, -0.6, 0x1F7A74, 0xF4E2B8], [0.2, -4.4, 0.05, 0xE0A91B, 0xD9532E]];
    tents.forEach(function (q) { b.push([q[0], 0, q[1]], [0, q[2], 0]); for (var i = 0; i < 6; i++) [-1, 1].forEach(function (s) { b.add('matte', K.rbox(1.9, 0.07, 0.52, 0.02), i % 2 ? q[3] : q[4], [s * 0.72, 0.98, -1.3 + i * 0.52], [0, 0, -s * 0.93]); }); b.add('satin', K.cyl(0.04, 0.04, 2.0, 6), 0x5a3d28, [0, 1.0, 1.36]); b.add('satin', K.cyl(0.04, 0.04, 2.0, 6), 0x5a3d28, [0, 1.0, -1.36]); b.add('matte', gable(2.9, 1.9, 0.05), 0x7a3320, [0, 0.04, -1.36]); b.pop(); });
    // fire ring
    for (var i = 0; i < 9; i++) { var a = i / 9 * 6.28; b.add('matte', Sc.boulder(1, i + 2, 0.24, 0.2, 0.22), 0x8a4a34, [Math.cos(a) * 0.8, 0, -1.5 + Math.sin(a) * 0.8]); }
    [0, 1, 2].forEach(function (k) { b.add('matte', K.cyl(0.08, 0.09, 1.1, 8), 0x4a2f20, [0, 0.2, -1.5], [PI / 2 - 0.3, k * 2.1, 0]); });
    b.add('glow', K.lathe([[0.001, 0], [0.28, 0.1], [0.2, 0.5], [0.07, 0.9], [0.001, 1.2]], 10), 0xFF8A1E, [0, 0.12, -1.5]); b.add('glow', K.lathe([[0.001, 0], [0.15, 0.1], [0.1, 0.4], [0.001, 0.7]], 8), 0xFFE08A, [0, 0.16, -1.5]);
    [[-1.8, -2.6], [1.7, -0.2]].forEach(function (q) { b.add('matte', K.cyl(0.26, 0.26, 1.4, 10), 0x7a5232, [q[0], 0.26, q[1]], [PI / 2, q[0], 0]); });
    return b.build();
  };
  Sc.tower = function () { // a timber water tank on legs
    var b = new K.Bag(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { b.add('matte', K.rbox(0.2, 5.2, 0.2, 0.04), 0x6a4a30, [q[0] * 1.15, 2.6, q[1] * 1.15], [q[1] * 0.07, 0, -q[0] * 0.07]); });
    [1.6, 3.4].forEach(function (y) { [0, 1].forEach(function (k) { b.add('matte', K.rbox(2.9, 0.12, 0.12, 0.03), 0x6a4a30, [0, y, k ? 1.1 : -1.1]); b.add('matte', K.rbox(0.12, 0.12, 2.9, 0.03), 0x6a4a30, [k ? 1.1 : -1.1, y, 0]); }); });
    var tank = K.cyl(1.6, 1.5, 2.4, 22); K.vcol(tank, function (x, y, z) { return 0.82 + 0.18 * Math.cos(Math.atan2(z, x) * 22); }); b.add('matte', tank, 0xB5642F, [0, 6.3, 0]); [5.5, 6.3, 7.1].forEach(function (y) { b.add('metal', K.tor(1.6, 0.04, 6, 26), 0x5a3a2a, [0, y, 0], [PI / 2, 0, 0]); }); b.add('matte', K.lathe([[1.75, 0], [1.0, 0.6], [0.001, 0.9]], 22), 0x8f3a26, [0, 7.5, 0]);
    return b.build();
  };
  /* a natural stone arch for the desert */
  Sc.arch = function (lod) {
    var pts = [], i; for (i = 0; i <= 8; i++) { var a = i / 8 * PI; pts.push([Math.cos(a) * 4.2, Math.sin(a) * 4.6 - 0.4, Math.sin(a * 2) * 0.4]); }
    var g = K.sweep(pts, function (u) { return 1.25 - 0.45 * Math.sin(u * PI) + 0.5 * Math.pow(Math.abs(u - 0.5) * 2, 3); }, lod ? 14 : 8, lod ? 30 : 14), p = g.attributes.position;
    for (i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (K.fbm(x * 0.7 + 3, y * 0.7 + z, 3) - 0.5) * 0.7; p.setXYZ(i, x + k, y + k * 0.4, z + k); }
    g.computeVertexNormals(); K.vcol(g, function (x, y, z, nx, ny) { return (0.74 + 0.28 * (0.5 + 0.5 * Math.sin(y * 5 + x * 0.6))) * (0.82 + 0.18 * ny); });
    var m = new T.Mesh(K.merge([{ g: g, c: 0xC0603C }]), K.M.matte); m.castShadow = true; m.receiveShadow = true; var grp = new T.Group(); grp.add(m); return grp;
  };
})();
