/* Mind Curator Studio — drive: the stage core (own procedural code, three.js 0.182).
   One renderer, one scene, one camera. Builds the island: a height grid (also used by the car, so nothing raycasts the
   ground), the ring road and the cross road, water, vegetation in culled chunks, sky, sun with a shadow box that follows
   the car, a code-made environment map, and the graded final image. Reads quality from the store. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K, S = MC.Store;
  var D = MC.D = { ready: false, q: {}, colliders: [], places: [], roads: [], tick: [] };
  if (!T || !K) return;

  var WATER_Y = D.WATER_Y = -0.4, X0 = -272, Z0 = -200, SW = 544, SD = 400, LX = 244, LZ = 174, ROAD_HW = D.ROAD_HW = 3.4;
  var SKYTOP = 0x1f72e0, SKYHOR = 0xa6d6f7;
  var renderer, scene, camera, sun, hemi, sky, water, sunDir, envTex, CELL, NX, NZ, H, RD, post = null, clouds = null, cloudMat = null, SETS = [];
  var _c = new T.Color(), _d = new T.Object3D();

  function rnd(seed) { var s = seed; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ss(a, b, v) { var t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  D.c01 = c01; D.ss = ss; D.rnd = rnd;

  /* ---------- quality ---------- */
  function detectQ() {
    var m = /[?&]q=(high|mid|low)/.exec(location.search), pick = m ? m[1] : (S.quality !== 'auto' ? S.quality : ''), name = '';
    try { var gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) {}
    var soft = /swiftshader|llvmpipe|software|basic render/i.test(name), mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
    var mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    var base = (mobile || mem <= 4 || cores <= 4) ? 0 : 1; // auto never starts on high; the meter steps down from here
    var tier = pick ? { high: 2, mid: 1, low: 0 }[pick] : soft ? 0 : base;
    var lite = soft && !pick, cap = mobile ? 1.5 : 2;
    D.q = { tier: tier, lock: !!pick, soft: soft, mobile: mobile, lite: lite, cap: cap, base: base, step: 0, acc: 0, n: 0, last: 0, seen: 0, grassK: 1, leafShadow: true };
    var sm = /[?&]slow=([0-9.]+)/.exec(location.search); D.q.slow = sm ? parseFloat(sm[1]) : 0; // test flag: pretend every frame took this many ms
    tierValues(); D.q.veg = lite ? 0.25 : [0.5, 0.8, 1][tier]; D.q.cell = lite ? 4 : 2; D.q.env = !lite;
    S.tier = tier;
  }
  function tierValues() {
    var q = D.q, t = q.tier;
    q.pr = q.lite ? 0.6 : Math.min(window.devicePixelRatio || 1, [1, 1.5, 2][t], q.cap);
    var prm = /[?&]pr=([0-9.]+)/.exec(location.search); if (prm) q.pr = Math.max(0.3, Math.min(2, parseFloat(prm[1]) || 1)); // test flag: fixed pixel ratio
    q.shadows = t > 0 && !q.lite; q.size = t > 1 ? 2048 : 1024; q.post = t > 1 && !q.lite; q.grassK = 1; q.leafShadow = true; q.far = [150, 210, 320][t];
  }
  function applyQ() {
    var q = D.q; renderer.setPixelRatio(q.pr); sun.castShadow = q.shadows;
    if (sun.shadow.mapSize.x !== q.size) { sun.shadow.mapSize.set(q.size, q.size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (!q.post && post) disposePost();
    document.documentElement.setAttribute('data-post', q.post ? '1' : '0');
    (D.qHooks || []).forEach(function (f) { f(q); });
    D.resize(); S.tier = q.tier; S.emit('tier', q.tier);
  }
  D.setQuality = function (name) { // 'auto' | 'high' | 'mid' | 'low' : runtime switch (geometry density stays as built)
    var q = D.q; S.quality = name; S.save(); if (q.lite && name === 'auto') return;
    if (name === 'auto') { q.lock = false; q.tier = q.base; q.step = 0; q.seen = 0; } else { q.lock = true; q.tier = { high: 2, mid: 1, low: 0 }[name]; }
    q.lite = false; tierValues(); applyQ();
  };
  function stepDown() { // pixel ratio first, then effects, then shadows, then density
    var q = D.q; if (q.lock || q.lite || q.step >= 6) return; q.step++;
    if (q.step === 1) q.pr = Math.min(q.pr, 1);
    else if (q.step === 2) { q.post = false; q.leafShadow = false; q.grassK = 0.5; }
    else if (q.step === 3) { q.shadows = false; q.far = Math.min(q.far, 150); }
    else if (q.step === 4) { q.pr = Math.min(q.pr, 0.8); q.grassK = 0.25; }
    else if (q.step === 5) { q.grassK = 0; q.far = 110; }
    else q.pr = Math.min(q.pr, 0.62);
    applyQ();
  }
  D.stepDown = stepDown;
  function meter(dtMs) { // the first seconds use a short window and a 40 fps bar, later a longer window and a 30 fps bar
    var q = D.q; if (q.lock) { q.acc = q.n = 0; return; }
    if (q.slow) dtMs = q.slow;
    if (q.seen++ < 8) return; // shader compile frames
    var early = q.seen < 400, win = early ? 20 : 45, bar = early ? 25 : 33;
    q.acc += dtMs; q.n++; if (q.n >= win || (early && q.acc > 1200 && q.n >= 6)) { var avg = q.acc / q.n; S.fps = Math.round(1000 / avg); if (avg > bar) stepDown(); q.acc = q.n = 0; }
  }
  function std(o) {
    if (D.q.lite) { var l = {}; ['color', 'map', 'vertexColors', 'side', 'transparent', 'opacity'].forEach(function (k) { if (o && o[k] != null) l[k] = o[k]; }); return new T.MeshLambertMaterial(l); }
    return new T.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o || {}));
  }
  D.std = std;
  function liteMaterials() { ['matte', 'satin', 'metal', 'paint', 'glass'].forEach(function (k) { K.M[k] = new T.MeshLambertMaterial({ vertexColors: true }); }); K.M.clear = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false, side: T.DoubleSide }); K.M.clay = new T.MeshLambertMaterial({ color: 0xF1E8D2 }); }

  /* ---------- the map: roads, sites, land ---------- */
  function loopXZ(a) { var w = 1 + 0.06 * Math.sin(3 * a + 0.7) + 0.035 * Math.sin(5 * a + 2.1); return [-Math.cos(a) * 158 * w, -Math.sin(a) * 100 * w]; }
  var LAKES = [[-100, 42, 20, 10], [80, -46, 20, 10]];
  function land(x, z) {
    var e = 1 - (x / LX) * (x / LX) - (z / LZ) * (z / LZ) + Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.06) * 0.12 + Math.sin((x - z) * 0.11) * 0.05;
    for (var i = 0; i < LAKES.length; i++) { var l = LAKES[i], v = (Math.hypot((x - l[0]) / l[2], (z - l[1]) / l[3]) - 1) * 0.5; if (v < e) e = v; }
    return c01(e / 0.13);
  }
  function baseH(x, z) { return 2.3 + 1.3 * Math.sin(x * 0.021 + 0.5) * Math.cos(z * 0.026 - 0.3) + 0.6 * Math.sin((x + z) * 0.012 + 2.0); }
  function noise(x, z) { return Math.sin(x * 0.11) * Math.cos(z * 0.13) * 1.6 + Math.sin(x * 0.047 + 1.7) * Math.sin(z * 0.06 + 0.4) * 2.6 + Math.sin((x + z) * 0.23) * 0.5; }
  var sites = [];
  function heightRaw(x, z, d) {
    var m = land(x, z); if (m <= 0) return -2.4;
    var flat = ss(7, 24, d), far = ss(20, 42, d), roll = Math.max(0, noise(x, z) + 2.4) * 0.5 + (K.fbm(x * 0.07, z * 0.07, 4) - 0.35) * 2.6;
    var ridge = Math.max(0, Math.sin(x * 0.052 + z * 0.021) * Math.cos(z * 0.071 + 0.6)) * (6 + K.fbm(x * 0.045 + 9, z * 0.045, 3) * 9) * far;
    var h = baseH(x, z) + Math.max(-0.25, roll) * flat + ridge * (0.55 + 0.9 * K.fbm(x * 0.13, z * 0.13 + 4, 2));
    for (var i = 0; i < sites.length; i++) { var s = sites[i], dx = x - s.x, dz = z - s.z, r2 = s.r + s.blend; if (dx * dx + dz * dz < r2 * r2) { var k = ss(s.r, r2, Math.sqrt(dx * dx + dz * dz)); h = s.h + (h - s.h) * k; } }
    var mm = m * m * (3 - 2 * m); return h * mm - (1 - mm) * 2.4;
  }

  /* road samples in a coarse hash, for distance queries while the grid is built */
  var rs = [], hash = {}, HC = 44;
  function addRoadSamples(pts) { for (var i = 0; i < pts.length; i++) { var p = pts[i], k = Math.floor(p.x / HC) + ',' + Math.floor(p.z / HC); (hash[k] = hash[k] || []).push(p); rs.push(p); } }
  function roadDistSlow(x, z) {
    var cx = Math.floor(x / HC), cz = Math.floor(z / HC), best = HC * HC, i, j, n, l, p, dx, dz, d;
    for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) { l = hash[(cx + i) + ',' + (cz + j)]; if (!l) continue; for (n = 0; n < l.length; n++) { p = l[n]; dx = p.x - x; dz = p.z - z; d = dx * dx + dz * dz; if (d < best) best = d; } }
    return Math.sqrt(best);
  }

  /* grid lookups: exact on the terrain triangles, so the wheels sit on what is drawn */
  D.heightAt = function (x, z) {
    var fx = (x - X0) / CELL, fz = (z - Z0) / CELL; if (fx < 0 || fz < 0 || fx >= NX || fz >= NZ) return -2.4;
    var ix = fx | 0, iz = fz | 0, i = iz * (NX + 1) + ix; fx -= ix; fz -= iz;
    var a = H[i], b = H[i + NX + 1], d = H[i + 1], c = H[i + NX + 2];
    return fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  };
  D.roadDistAt = function (x, z) {
    var fx = (x - X0) / CELL, fz = (z - Z0) / CELL; if (fx < 0 || fz < 0 || fx >= NX || fz >= NZ) return 44;
    var ix = fx | 0, iz = fz | 0, i = iz * (NX + 1) + ix; fx -= ix; fz -= iz;
    return (RD[i] * (1 - fx) + RD[i + 1] * fx) * (1 - fz) + (RD[i + NX + 1] * (1 - fx) + RD[i + NX + 2] * fx) * fz;
  };
  D.nearestRoad = function (x, z) { var best = 1e9, bp = rs[0]; for (var i = 0; i < rs.length; i++) { var p = rs[i], dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz; if (d < best) { best = d; bp = p; } } return bp; };

  /* ---------- textures made in code ---------- */
  function roadTexture() {
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; var g = cv.getContext('2d'), r = rnd(11), i;
    g.fillStyle = '#4a4742'; g.fillRect(0, 0, 256, 512);
    for (i = 0; i < 5200; i++) { var v = 50 + r() * 50 | 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 4) + ',' + (0.25 + r() * 0.4) + ')'; g.fillRect(r() * 256, r() * 512, 1 + r() * 2, 1 + r() * 2); }
    g.fillStyle = 'rgba(30,28,26,.09)'; g.fillRect(40, 0, 36, 512); g.fillRect(92, 0, 30, 512); g.fillRect(136, 0, 30, 512); g.fillRect(180, 0, 36, 512);
    g.fillStyle = '#EDE4CC'; g.fillRect(9, 0, 6, 512); g.fillRect(241, 0, 6, 512);
    g.fillStyle = '#FFC72C'; g.fillRect(125, 40, 6, 210);
    var t = new T.CanvasTexture(cv); t.wrapS = T.ClampToEdgeWrapping; t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
  }
  /* warm brick paving for the lanes into the side plazas */
  function paverTexture() {
    var cv = document.createElement('canvas'); cv.width = cv.height = 256; var g = cv.getContext('2d'), r = rnd(23), x, y;
    g.fillStyle = '#8a4a2c'; g.fillRect(0, 0, 256, 256);
    for (y = 0; y < 8; y++) for (x = -1; x < 4; x++) { var v = r(); g.fillStyle = 'hsl(' + (16 + v * 10) + ',' + (52 + r() * 14) + '%,' + (42 + r() * 12) + '%)'; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); }
    var t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 0.6); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
  }
  D.paverTexture = paverTexture;
  /* a strip that follows a list of points {x,z,tx,tz} and the ground; 5 vertices across so it hugs the terrain */
  function ribbon(pts, hw, y, mat, vScale, closed) {
    var v = [], uv = [], idx = [], n = pts.length, across = 5, s, a, dist = 0, cnt = closed ? n + 1 : n;
    for (s = 0; s < cnt; s++) {
      var p = pts[s % n]; if (s) { var q = pts[(s - 1) % n]; dist += Math.hypot(p.x - q.x, p.z - q.z); }
      for (a = 0; a < across; a++) { var o = (a / (across - 1) * 2 - 1) * hw, x = p.x - p.tz * o, z = p.z + p.tx * o; v.push(x, D.heightAt(x, z) + y, z); uv.push(a / (across - 1), dist / (vScale || 10)); }
      if (s < cnt - 1) for (a = 0; a < across - 1; a++) { var i0 = s * across + a, i1 = i0 + across; idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1); }
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    var m = new T.Mesh(g, mat); m.receiveShadow = true; return m;
  }
  D.ribbon = ribbon;
  function samplePath(curve, step) { var len = curve.getLength(), n = Math.max(2, Math.round(len / step)), out = [], closed = curve.closed, cnt = closed ? n : n + 1; for (var i = 0; i < cnt; i++) { var u = i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u); out.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, u: u }); } out.len = len; return out; }

  /* ---------- vegetation: a few shapes, instanced in chunks so the frustum can drop what is off screen ---------- */
  function treeGeos() {
    var G = {};
    G.pine = K.merge([{ g: K.cyl(0.09, 0.15, 0.8, 7), c: 0x5a4028, m: K.mx([0, 0.4, 0]) }, { g: K.shade(K.cone(0.86, 1.2, 10), 0.7, 1.08), c: 0x245c43, m: K.mx([0, 1.2, 0]) }, { g: K.shade(K.cone(0.66, 1.05, 10), 0.74, 1.1), c: 0x2d6e4c, m: K.mx([0.03, 1.8, 0.02]) }, { g: K.shade(K.cone(0.45, 0.95, 10), 0.8, 1.14), c: 0x3a8257, m: K.mx([0, 2.38, 0]) }]);
    G.leaf = K.merge([{ g: K.cyl(0.1, 0.17, 1.0, 7), c: 0x6a4a2c, m: K.mx([0, 0.5, 0]) }, { g: K.shade(K.blob(0.95, 2, 0.2, 2), 0.7, 1.14), c: 0x4f9a4a, m: K.mx([0, 1.75, 0], null, [1, 0.9, 1]) }, { g: K.shade(K.blob(0.62, 2, 0.22, 5), 0.74, 1.12), c: 0x5fae52, m: K.mx([0.55, 1.35, 0.25]) }, { g: K.shade(K.blob(0.55, 2, 0.22, 8), 0.74, 1.1), c: 0x46904a, m: K.mx([-0.5, 1.4, -0.3]) }]);
    G.bush = K.merge([{ g: K.shade(K.blob(0.55, 1, 0.25, 3), 0.7, 1.1), c: 0x5b9a4c, m: K.mx([0, 0.3, 0], null, [1, 0.7, 1]) }, { g: K.shade(K.blob(0.36, 1, 0.25, 6), 0.7, 1.1), c: 0x6aa655, m: K.mx([0.42, 0.22, 0.1], null, [1, 0.7, 1]) }]);
    G.rock = K.merge([{ g: K.shade(K.blob(0.9, 2, 0.3, 4), 0.7, 1.1), c: 0xffffff, m: K.mx([0, 0.3, 0], null, [1, 0.62, 0.85]) }, { g: K.shade(K.blob(0.5, 1, 0.3, 9), 0.7, 1.1), c: 0xf0f0f0, m: K.mx([0.75, 0.16, 0.3], null, [1, 0.6, 1]) }]);
    G.cactus = K.merge([{ g: K.cap(0.16, 1.3, 10), c: 0x4f8a4c, m: K.mx([0, 0.9, 0]) }, { g: K.cap(0.1, 0.5, 8), c: 0x4f8a4c, m: K.mx([0.42, 1.25, 0]) }, { g: K.cap(0.1, 0.22, 8), c: 0x4f8a4c, m: K.mx([0.27, 0.98, 0], [0, 0, Math.PI / 2]) }, { g: K.cap(0.09, 0.36, 8), c: 0x569252, m: K.mx([-0.38, 1.05, 0]) }, { g: K.cap(0.09, 0.2, 8), c: 0x569252, m: K.mx([-0.24, 0.84, 0], [0, 0, Math.PI / 2]) }]);
    G.mesa = K.merge([{ g: K.shade(K.lathe([[0, 0], [1.25, 0], [1.05, 0.55], [0.92, 0.6], [0.84, 1.25], [0.7, 1.32], [0.62, 1.8], [0, 1.84]], 14), 0.7, 1.08), c: 0xffffff }]);
    G.tuft = K.merge([{ g: K.cone(0.1, 0.5, 4), c: 0xffffff, m: K.mx([0, 0.22, 0], [0.2, 0, 0.15]) }, { g: K.cone(0.09, 0.42, 4), c: 0xe8e8e8, m: K.mx([0.12, 0.18, 0.05], [-0.25, 0, -0.3]) }, { g: K.cone(0.09, 0.38, 4), c: 0xf4f4f4, m: K.mx([-0.1, 0.16, -0.08], [0.1, 0, 0.4]) }]);
    return G;
  }
  var CHX = 4, CHZ = 3; // finer culling chunks off the light tier (set in build)
  function instancedChunks(geo, mat, list, cast) { // list: [x, y, z, scale, rotY, colour, sy]
    var buckets = {}, out = [];
    list.forEach(function (t) { var k = Math.min(CHX - 1, Math.max(0, Math.floor((t[0] - X0) / SW * CHX))) + '_' + Math.min(CHZ - 1, Math.max(0, Math.floor((t[2] - Z0) / SD * CHZ))); (buckets[k] = buckets[k] || []).push(t); });
    Object.keys(buckets).forEach(function (k) {
      var l = buckets[k], m = new T.InstancedMesh(geo, mat, l.length);
      l.forEach(function (t, i) { _d.position.set(t[0], t[1], t[2]); _d.scale.set(t[3], t[3] * (t[6] || 1), t[3]); _d.rotation.set(0, t[4] || 0, 0); _d.updateMatrix(); m.setMatrixAt(i, _d.matrix); m.setColorAt(i, _c.set(t[5] == null ? 0xffffff : t[5])); });
      m.castShadow = cast !== false; m.receiveShadow = false; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; scene.add(m); out.push(m);
    });
    return out;
  }
  D.instancedChunks = instancedChunks;

  /* ---------- water ---------- */
  var WV = '#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  var WF = '#include <common>\n#include <fog_pars_fragment>\nuniform float uT; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform sampler2D uH; uniform vec4 uRect; varying vec3 vW;\n' +
    'void main(){ vec2 uv = (vW.xz - uRect.xy) / uRect.zw; float inside = step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);\n' +
    ' float h = mix(-2.4, texture2D(uH, uv).r * 8.0 - 4.0, inside); float dep = clamp((-0.4 - h) / 1.7, 0.0, 1.0); vec2 p = vW.xz; float t = uT;\n' +
    ' vec2 g = vec2(cos(p.x*0.35 + t*0.9 + sin(p.y*0.2)), cos(p.y*0.42 - t*0.7 + sin(p.x*0.17))) * 0.07;\n' +
    ' g += vec2(cos(p.x*1.3 - t*1.6 + p.y*0.6), cos(p.y*1.1 + t*1.3 - p.x*0.5)) * 0.04; g += vec2(cos(p.x*3.1 + t*2.2 + p.y), cos(p.y*2.7 - t*2.0 - p.x)) * 0.016;\n' +
    ' vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); vec3 v = normalize(cameraPosition - vW); float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.55 + 0.05;\n' +
    ' vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, dep)); col = mix(col, uSky, fr);\n' +
    ' float sp = pow(max(dot(reflect(-normalize(uSun), n), v), 0.0), 140.0); col += vec3(1.0, 0.95, 0.85) * sp * 1.5; col += vec3(1.0) * smoothstep(0.085, 0.11, length(g)) * 0.05;\n' +
    ' float shore = 1.0 - clamp((-0.4 - h) / 0.55, 0.0, 1.0); float band = sin(t * 1.3 + sin(p.x * 0.45 + t * 0.4) * 2.0 + sin(p.y * 0.5) * 2.0) * 0.5 + 0.5;\n' +
    ' float foam = smoothstep(0.5, 0.98, shore) * (0.72 + 0.28 * band) + smoothstep(0.05, 0.5, shore) * 0.12 * band; col = mix(col, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.8 * inside);\n' +
    ' gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';

  /* ---------- the graded final image (high tier): scene → target → one full-screen pass with vignette, a little
     contrast and saturation, light grain, then tone mapping. Lower tiers draw straight to the screen. ---------- */
  var PV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var PF = 'uniform sampler2D tScene; uniform float uT; uniform float uBoost; varying vec2 vUv;\n' +
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' +
    'uniform sampler2D tBloom; uniform float uBloom;\n' +
    'void main(){ vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom; vec2 q = vUv - 0.5; float v = smoothstep(0.86, 0.28, length(q * vec2(1.0, 0.86)));\n' +
    ' c *= mix(0.62 - uBoost * 0.12, 1.0, v); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.08); c = (c - 0.18) * 1.05 + 0.18; c = max(c, 0.0);\n' +
    ' c += (hash(vUv * vec2(1920.0, 1080.0) + fract(uT) * 97.0) - 0.5) * 0.022 * (0.35 + l);\n' +
    ' gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  /* bloom (high tier only): bright parts of the lit image, taken before tone mapping, are blurred down a chain of
     half-size targets and added back, so lamps, lit windows, head and tail lamps and sun glints glow. */
  var B_PRE = 'uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;\n' +
    'vec3 pre(vec2 uv){ vec3 c = min(texture2D(tSrc, uv).rgb, vec3(24.0)); float br = max(c.r, max(c.g, c.b)); float k = smoothstep(1.25, 2.6, br); return c * k / (1.0 + br * 0.12); }\n' +
    'void main(){ vec3 s = pre(vUv + uPx * vec2(-1.0, -1.0)) + pre(vUv + uPx * vec2(1.0, -1.0)) + pre(vUv + uPx * vec2(-1.0, 1.0)) + pre(vUv + uPx * vec2(1.0, 1.0)); gl_FragColor = vec4(s * 0.25, 1.0); }';
  var B_DOWN = 'uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;\n' +
    'void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 4.0; s += texture2D(tSrc, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, 1.0)).rgb; gl_FragColor = vec4(s / 8.0, 1.0); }';
  var B_UP = 'uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uPx; uniform float uK; varying vec2 vUv;\n' +
    'void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 4.0; s += (texture2D(tSrc, vUv + uPx * vec2(-1.0, 0.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, 0.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(0.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(0.0, 1.0)).rgb) * 2.0;\n' +
    ' s += texture2D(tSrc, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uPx * vec2(1.0, 1.0)).rgb; gl_FragColor = vec4(s / 16.0 * uK + texture2D(tAdd, vUv).rgb, 1.0); }';
  var BLN = 5, bPre, bDown, bUp, bQuad, bScene;
  function bloomTargets(w, h) {
    var a = { down: [], up: [] }; for (var i = 0; i < BLN; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); var o = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, d = new T.WebGLRenderTarget(w, h, o); d.texture.colorSpace = T.LinearSRGBColorSpace; a.down.push(d); if (i < BLN - 1) { var u = new T.WebGLRenderTarget(w, h, o); u.texture.colorSpace = T.LinearSRGBColorSpace; a.up.push(u); } }
    return a;
  }
  function bloomPass(mat, src, target, add) { mat.uniforms.tSrc.value = src.texture; mat.uniforms.uPx.value.set(1 / src.width, 1 / src.height); if (add) mat.uniforms.tAdd.value = add.texture; bQuad.material = mat; renderer.setRenderTarget(target); renderer.render(bScene, postCam); }
  function bloom() {
    var b = post.bl, i; bloomPass(bPre, post.rt, b.down[0]); for (i = 1; i < BLN; i++) bloomPass(bDown, b.down[i - 1], b.down[i]);
    var src = b.down[BLN - 1]; for (i = BLN - 2; i >= 0; i--) { bloomPass(bUp, src, b.up[i], b.down[i]); src = b.up[i]; }
    return src.texture;
  }
  var postScene, postCam, postMat, _sz = new T.Vector2();
  function ensurePost() {
    renderer.getDrawingBufferSize(_sz); if (post && post.w === _sz.x && post.h === _sz.y) return;
    if (post) disposePost();
    var rt = new T.WebGLRenderTarget(_sz.x, _sz.y, { type: T.HalfFloatType, samples: 4, depthBuffer: true }); rt.texture.colorSpace = T.LinearSRGBColorSpace;
    if (!postScene) { postScene = new T.Scene(); postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); postMat = new T.ShaderMaterial({ uniforms: { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0.55 }, uT: { value: 0 }, uBoost: { value: 0 } }, vertexShader: PV, fragmentShader: PF, depthTest: false, depthWrite: false }); var qd = new T.Mesh(new T.PlaneGeometry(2, 2), postMat); qd.frustumCulled = false; postScene.add(qd);
      var mk = function (fs, u) { return new T.ShaderMaterial({ uniforms: Object.assign({ tSrc: { value: null }, uPx: { value: new T.Vector2() } }, u || {}), vertexShader: PV, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false }); };
      bPre = mk(B_PRE); bDown = mk(B_DOWN); bUp = mk(B_UP, { tAdd: { value: null }, uK: { value: 1.0 } }); bScene = new T.Scene(); bQuad = new T.Mesh(new T.PlaneGeometry(2, 2), bPre); bQuad.frustumCulled = false; bScene.add(bQuad); }
    post = { rt: rt, w: _sz.x, h: _sz.y, bl: bloomTargets(_sz.x, _sz.y) };
  }
  function disposePost() { post.rt.dispose(); post.bl.down.concat(post.bl.up).forEach(function (t) { t.dispose(); }); post = null; }

  /* ---------- sun and its shadow box: follows the car, snapped to whole texels so shadows do not crawl ---------- */
  var _r = new T.Vector3(), _u = new T.Vector3(), _t = new T.Vector3(), _up = new T.Vector3(0, 1, 0), HALF = 40;
  D.aimSun = function (x, y, z) {
    if (!D.q.shadows) return;
    var tex = HALF * 2 / sun.shadow.mapSize.x; _t.set(x, y, z);
    var a = Math.round(_t.dot(_r) / tex) * tex, b = Math.round(_t.dot(_u) / tex) * tex, c = _t.dot(sunDir);
    _t.copy(_r).multiplyScalar(a).addScaledVector(_u, b).addScaledVector(sunDir, c);
    sun.target.position.copy(_t); sun.position.copy(sunDir).multiplyScalar(170).add(_t); sun.target.updateMatrixWorld();
  };

  /* ---------- time of day: mid-morning -> afternoon -> golden hour -> dusk (lamps on) -> back. It never goes dark.
     ?tod=day|gold|dusk|0..1 holds one moment. ---------- */
  var TOD = [
    { t: 0.00, top: 0x1f72e0, hor: 0xa6d6f7, sun: 0xfff0d8, si: 3.0, hs: 0xd6e8ff, hg: 0x8a7350, hk: 1.0, ex: 1.04, n: 0.0, el: 0.74, az: 0.0, cl: 0xffffff, ek: 1.0, deep: 0x176a98, shal: 0x58c2c4 },
    { t: 0.46, top: 0x1f72e0, hor: 0xa6d6f7, sun: 0xfff0d8, si: 3.0, hs: 0xd6e8ff, hg: 0x8a7350, hk: 1.0, ex: 1.04, n: 0.0, el: 0.66, az: 0.35, cl: 0xffffff, ek: 1.0, deep: 0x176a98, shal: 0x58c2c4 },
    { t: 0.60, top: 0x2f72d0, hor: 0xf9cf96, sun: 0xffd29a, si: 2.8, hs: 0xcfd6f2, hg: 0x8a6a48, hk: 0.95, ex: 1.02, n: 0.35, el: 0.33, az: 0.55, cl: 0xffe2bf, ek: 0.8, deep: 0x1c5f8c, shal: 0x6fb7b0 },
    { t: 0.70, top: 0x2b3a8c, hor: 0xf59a62, sun: 0xffb088, si: 1.7, hs: 0xa9b6f0, hg: 0x6f5a50, hk: 1.25, ex: 1.02, n: 1.0, el: 0.15, az: 0.62, cl: 0xff9f86, ek: 0.5, deep: 0x1b3f78, shal: 0x7a6f9a },
    { t: 0.86, top: 0x2b3a8c, hor: 0xf59a62, sun: 0xffb088, si: 1.7, hs: 0xa9b6f0, hg: 0x6f5a50, hk: 1.25, ex: 1.02, n: 1.0, el: 0.15, az: 0.62, cl: 0xff9f86, ek: 0.5, deep: 0x1b3f78, shal: 0x7a6f9a },
    { t: 0.93, top: 0x3a72c4, hor: 0xf7cf9a, sun: 0xffc98a, si: 2.6, hs: 0xcfd6f2, hg: 0x8a6a48, hk: 0.95, ex: 1.02, n: 0.3, el: 0.4, az: 0.3, cl: 0xffe8cc, ek: 0.8, deep: 0x1c5f8c, shal: 0x6fb7b0 },
    { t: 1.00, top: 0x1f72e0, hor: 0xa6d6f7, sun: 0xfff0d8, si: 3.0, hs: 0xd6e8ff, hg: 0x8a7350, hk: 1.0, ex: 1.04, n: 0.0, el: 0.74, az: 0.0, cl: 0xffffff, ek: 1.0, deep: 0x176a98, shal: 0x58c2c4 }
  ];
  var TODLEN = 320, todHold = null, _c2 = new T.Color(), AZ0 = Math.atan2(0.45, -0.5);
  (function () { var m = /[?&]tod=([a-z0-9.]+)/.exec(location.search); if (m) todHold = { day: 0.2, gold: 0.6, dusk: 0.78 }[m[1]]; if (m && todHold == null) todHold = parseFloat(m[1]) || 0; })();
  function mixHex(target, a, b, k) { return target.set(a).lerp(_c2.set(b), k); }
  D.night = 0; D.tod = 0;
  D.setTod = function (p) {
    p = p - Math.floor(p); D.tod = p; var i = 0; while (i < TOD.length - 2 && TOD[i + 1].t <= p) i++;
    var a = TOD[i], b = TOD[i + 1], k = ss(0, 1, (p - a.t) / (b.t - a.t)), L = function (key) { return a[key] + (b[key] - a[key]) * k; }, u = sky.material.uniforms, el = L('el'), az = AZ0 + L('az'), hh = Math.sqrt(1 - el * el);
    D.night = L('n'); sunDir.set(Math.cos(az) * hh, el, Math.sin(az) * hh); _r.crossVectors(_up, sunDir).normalize(); _u.crossVectors(sunDir, _r).normalize();
    mixHex(u.uTop.value, a.top, b.top, k); mixHex(u.uHor.value, a.hor, b.hor, k); mixHex(u.uSunCol.value, a.sun, b.sun, k); u.uSun.value.copy(sunDir); u.uNight.value = D.night;
    scene.fog.color.copy(u.uHor.value).lerp(u.uTop.value, 0.12); scene.background.copy(scene.fog.color);
    mixHex(sun.color, a.sun, b.sun, k); sun.intensity = L('si'); mixHex(hemi.color, a.hs, b.hs, k); mixHex(hemi.groundColor, a.hg, b.hg, k); hemi.intensity = (D.q.env ? 0.62 : 1.5) * L('hk');
    renderer.toneMappingExposure = L('ex'); scene.environmentIntensity = 0.5 * L('ek');
    if (cloudMat) mixHex(cloudMat.color, a.cl, b.cl, k);
    var wu = water.material.uniforms; if (wu) { wu.uSun.value.copy(sunDir); mixHex(wu.uDeep.value, a.deep, b.deep, k); mixHex(wu.uShallow.value, a.shal, b.shal, k); wu.uSky.value.copy(u.uHor.value).lerp(u.uTop.value, 0.35); } else mixHex(water.material.color, 0x4fb0cc, 0x5a6fae, D.night);
    if (K.M.glow) K.M.glow.color.setScalar(D.q.post ? 1 + 2.6 * D.night : 1);
  };

  /* ---------- build ---------- */
  D.build = function (canvas, onStage) {
    var t0 = performance.now(), i, s; D.marks = []; function mark(n, p) { D.marks.push(n + ':' + Math.round(performance.now() - t0)); if (onStage) onStage(n, p); }
    renderer = D.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    detectQ(); renderer.setPixelRatio(D.q.pr); K.makeMaterials(); if (D.q.lite) liteMaterials();
    CELL = D.q.cell; NX = SW / CELL; NZ = SD / CELL; if (!D.q.lite && D.q.tier > 0) { CHX = 6; CHZ = 4; }
    sunDir = D.sunDir = new T.Vector3(-0.5, 0.74, 0.45).normalize(); _r.crossVectors(new T.Vector3(0, 1, 0), sunDir).normalize(); _u.crossVectors(sunDir, _r).normalize();
    envTex = D.q.env ? K.makeEnv(renderer, sunDir) : null; mark('env', 0.12);
    scene = D.scene = new T.Scene(); scene.fog = new T.Fog(SKYHOR, 130, 560); scene.environment = envTex; scene.environmentIntensity = 0.5; scene.background = new T.Color(SKYHOR);
    camera = D.camera = new T.PerspectiveCamera(55, 1, 0.4, 1600);
    sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), K.skyMaterial(SKYTOP, SKYHOR, sunDir, 1)); sky.renderOrder = -1000; sky.frustumCulled = false; scene.add(sky);
    sky.material.uniforms.uCir.value = D.q.lite ? 0 : 1;
    hemi = new T.HemisphereLight(0xd6e8ff, 0x8a7350, D.q.env ? 0.62 : 1.5); scene.add(hemi);
    sun = D.sun = new T.DirectionalLight(0xfff0d8, 3.0); sun.castShadow = D.q.shadows; sun.shadow.mapSize.set(D.q.size, D.q.size);
    var sc = sun.shadow.camera; sc.left = -HALF; sc.right = HALF; sc.top = HALF; sc.bottom = -HALF; sc.near = 10; sc.far = 360; sc.updateProjectionMatrix(); sun.shadow.normalBias = 0.1; sun.shadow.bias = -0.0005; sun.shadow.radius = 3; scene.add(sun, sun.target);

    // roads: a ring road (closed) through the eight steps, and a cross road through the middle past the four side spots
    var ctrl = []; for (i = 0; i < 28; i++) { var lp = loopXZ(i / 28 * Math.PI * 2); ctrl.push(new T.Vector3(lp[0], 0, lp[1])); }
    var loopC = new T.CatmullRomCurve3(ctrl, true, 'centripetal'), loop = samplePath(loopC, 2); loop.closed = true;
    var wp = loopXZ(0), ep = loopXZ(Math.PI), crossC = new T.CatmullRomCurve3([[wp[0], wp[1]], [-112, 7], [-60, -5], [0, 6], [60, -5], [112, 7], [ep[0], ep[1]]].map(function (p) { return new T.Vector3(p[0], 0, p[1]); }), false, 'centripetal'), cross = samplePath(crossC, 2);
    D.loop = loop; D.cross = cross; addRoadSamples(loop); addRoadSamples(cross);
    function crossAt(x) { var b = cross[0], bd = 1e9; for (var n = 0; n < cross.length; n++) { var dd = Math.abs(cross[n].x - x); if (dd < bd) { bd = dd; b = cross[n]; } } return b; }
    function loopNear(x, z) { var b = 0, bd = 1e9; for (var n = 0; n < loop.length; n++) { var dx = loop[n].x - x, dz = loop[n].z - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; b = n; } } return b; }
    D.loopNear = loopNear;

    // places: the eight steps on the ring, four side spots on the cross road
    var P = D.places = [];
    for (s = 0; s < 8; s++) {
      var q = loopXZ((s + 0.5) / 8 * Math.PI * 2), li = loopNear(q[0], q[1]), p = loop[li], out = (p.x * -p.tz + p.z * p.tx) > 0 ? 1 : -1, nx = -p.tz * out, nz = p.tx * out;
      P.push({ kind: 'step', i: s, slug: MC.STEPS[s].slug, name: MC.STEPS[s].name, x: p.x, z: p.z, r: 9, li: li, tx: p.tx, tz: p.tz, sx: p.x + nx * 17.5, sz: p.z + nz * 17.5, nx: nx, nz: nz, sr: 10, blend: 8 });
    }
    [['showroom', 'Showroom', -78, -43, 38, 9], ['packages', 'Packages', -28, 32, 21, 8], ['papers', 'Papers', 30, -28, 17, 7.5], ['contact', 'Contact', 88, 27, 13, 7]].forEach(function (d, n) {
      var c = crossAt(d[2]), side = d[3] < c.z ? -1 : 1;
      P.push({ kind: 'side', i: 8 + n, slug: d[0], name: d[1], x: d[2], z: d[3], r: d[5], sx: d[2], sz: d[3], sr: d[4], blend: 10, jx: c.x, jz: c.z, side: side, paved: true });
    });
    P.forEach(function (pl) { sites.push({ x: pl.sx, z: pl.sz, r: pl.sr, blend: pl.blend, h: baseH(pl.sx, pl.sz) }); });
    // open-country set pieces get a level pad too (dropped if a road turns out to be too close)
    SETS = [{ k: 'barn', x: 10, z: 54, r: 10, ry: 0.5 }, { k: 'windmill', x: 2, z: -62, r: 5.5, ry: 0.4 }, { k: 'cabin', x: -64, z: 55, r: 7.5, ry: -1.91 }, { k: 'camp', x: 118, z: -30, r: 8.5, ry: 2.2 }, { k: 'tower', x: 122, z: 38, r: 4.5, ry: 0.3 }]
      .filter(function (d) { return roadDistSlow(d.x, d.z) > d.r + 6; });
    SETS.forEach(function (d) { sites.push({ x: d.x, z: d.z, r: d.r, blend: 7, h: baseH(d.x, d.z) + 0.2 }); });
    (function () { // the robot screen building: beside the first stretch of road, on stop 1's side just ahead of the spawn point, corner turned to the spawn point
      var f = P[0], p = loop[(f.li - 21 + loop.length) % loop.length], sd = (f.nx * -p.tz + f.nz * p.tx) > 0 ? 1 : -1, nx = -p.tz * sd, nz = p.tx * sd, dx = -p.tx - nx, dz = -p.tz - nz, l = Math.hypot(dx, dz); dx /= l; dz /= l;
      var ox = p.x + nx * 15, oz = p.z + nz * 15, sp0 = loop[(f.li - 38 + loop.length) % loop.length]; dx = sp0.x - ox; dz = sp0.z - oz; l = Math.hypot(dx, dz); dx /= l; dz /= l; D.spawnK = -38; // the rounded corner (screen + robot) looks straight back up the road at the spawn point
      D.cornerSpot = { x: ox, z: oz, dx: dx, dz: dz, cx: ox - dx * 12.7, cz: oz - dz * 12.7 };
      sites.push({ x: D.cornerSpot.cx, z: D.cornerSpot.cz, r: 17, blend: 8, h: baseH(p.x, p.z) + 0.15 });
    })();
    // short lanes from the cross road into each side spot
    D.spurs = []; P.forEach(function (pl) { if (pl.kind !== 'side') return; var pts = [], len = Math.hypot(pl.x - pl.jx, pl.z - pl.jz), n = Math.ceil(len / 2), tx = (pl.x - pl.jx) / len, tz = (pl.z - pl.jz) / len; for (var k = 0; k <= n; k++) pts.push({ x: pl.jx + tx * len * k / n, z: pl.jz + tz * len * k / n, tx: tx, tz: tz }); pts.len = len; D.spurs.push(pts); addRoadSamples(pts.slice(0, Math.max(2, n - Math.floor(pl.sr / 2)))); });
    D.roads = [loop, cross].concat(D.spurs);
    mark('route', 0.2);

    // the height grid and the road-distance grid
    var cnt = (NX + 1) * (NZ + 1), ix, iz, x, z, d; H = new Float32Array(cnt); RD = new Float32Array(cnt); var hmap = new Uint8Array(cnt);
    for (iz = 0; iz <= NZ; iz++) for (ix = 0; ix <= NX; ix++) { x = X0 + ix * CELL; z = Z0 + iz * CELL; i = iz * (NX + 1) + ix; d = Math.min(44, roadDistSlow(x, z)); RD[i] = d; H[i] = heightRaw(x, z, d); hmap[i] = Math.round(c01((H[i] + 4) / 8) * 255); }
    D.grid = { H: H, RD: RD, NX: NX, NZ: NZ, CELL: CELL, X0: X0, Z0: Z0, SW: SW, SD: SD };
    P.forEach(function (pl) { pl.y = D.heightAt(pl.x, pl.z); pl.sy = D.heightAt(pl.sx, pl.sz); });
    mark('grid', 0.34);

    // terrain: 4 x 4 chunks cut from the grid, normals from the grid so the chunk edges do not show
    var TCX = 4, TCZ = 4, grain = K.grainTexture(128, 0.82, 1.0, 5, 6); grain.repeat.set(90, 66);
    var gmat = std({ vertexColors: true, map: grain, roughness: 0.96 }), cA = new T.Color(), cB = new T.Color(), nrm = new T.Vector3();
    function hAt(a, b) { return H[Math.max(0, Math.min(NZ, b)) * (NX + 1) + Math.max(0, Math.min(NX, a))]; }
    for (var cz = 0; cz < TCZ; cz++) for (var cx = 0; cx < TCX; cx++) {
      var ax = cx * NX / TCX, az = cz * NZ / TCZ, w = NX / TCX, dd = NZ / TCZ, pos = new Float32Array((w + 1) * (dd + 1) * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), uvs = new Float32Array((w + 1) * (dd + 1) * 2), idx = [], o = 0, land0 = false;
      for (iz = 0; iz <= dd; iz++) for (ix = 0; ix <= w; ix++) {
        var gx = ax + ix, gz = az + iz, h = hAt(gx, gz); x = X0 + gx * CELL; z = Z0 + gz * CELL; if (h > -2.3) land0 = true;
        nrm.set(hAt(gx - 1, gz) - hAt(gx + 1, gz), 2 * CELL, hAt(gx, gz - 1) - hAt(gx, gz + 1)).normalize();
        var k = (x + 170) / 340, slope = 1 - nrm.y, n1 = K.fbm(x * 0.09 + 3, z * 0.09, 3), n2 = K.fbm(x * 0.4, z * 0.4 + 7, 2);
        cA.set(0x4f9a46).lerp(cB.set(0x7fb650), c01(n1 * 1.6 - 0.3)).lerp(cB.set(n1 > 0.52 ? 0xd9b23f : 0x9fbf4a), c01((k - 0.36) * 2.1 + (n1 - 0.5) * 0.5)).lerp(cB.set(0xcf7440), c01((k - 0.7) * 3 + (n1 - 0.5) * 0.4));
        cA.lerp(cB.set(k > 0.6 ? 0x9a4f30 : k > 0.4 ? 0x8a6a34 : 0x5c5a2e), c01((slope - 0.1) * 3.4));
        if (h > 9) cA.lerp(cB.set(k > 0.6 ? 0xb0603c : 0x7a5a36), c01((h - 9) / 3) * 0.7);
        if (h > 15 && k < 0.62) cA.lerp(cB.set(0xF4F1EA), c01((h - 15) / 2.5 + (n2 - 0.5)));
        cA.lerp(cB.set(0xEBC985), 1 - ss(0.1, 0.62, h)); if (h < WATER_Y) cA.lerp(cB.set(0xcdb878), c01((WATER_Y - h) / 1.6));
        var j = 0.9 + n2 * 0.2; pos[o * 3] = x; pos[o * 3 + 1] = h; pos[o * 3 + 2] = z; nor[o * 3] = nrm.x; nor[o * 3 + 1] = nrm.y; nor[o * 3 + 2] = nrm.z; col[o * 3] = cA.r * j; col[o * 3 + 1] = cA.g * j; col[o * 3 + 2] = cA.b * j; uvs[o * 2] = (x - X0) / SW; uvs[o * 2 + 1] = (z - Z0) / SD;
        if (ix < w && iz < dd) { var a0 = o, b0 = o + w + 1; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); } o++;
      }
      if (!land0) continue;
      var tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(pos, 3)); tg.setAttribute('normal', new T.BufferAttribute(nor, 3)); tg.setAttribute('color', new T.BufferAttribute(col, 3)); tg.setAttribute('uv', new T.BufferAttribute(uvs, 2)); tg.setIndex(idx);
      var tm = new T.Mesh(tg, gmat); tm.userData.terrain = true; tm.receiveShadow = true; tm.matrixAutoUpdate = false; scene.add(tm);
    }
    var ht = new T.DataTexture(hmap, NX + 1, NZ + 1, T.RedFormat, T.UnsignedByteType); ht.minFilter = ht.magFilter = T.LinearFilter; ht.unpackAlignment = 1; ht.needsUpdate = true;
    water = new T.Mesh(new T.PlaneGeometry(3600, 3600), D.q.lite ? new T.MeshBasicMaterial({ color: 0x4fb0cc }) : new T.ShaderMaterial({ uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uT: { value: 0 }, uSun: { value: sunDir.clone() }, uDeep: { value: new T.Color(0x176a98) }, uShallow: { value: new T.Color(0x58c2c4) }, uSky: { value: new T.Color(SKYHOR).lerp(new T.Color(SKYTOP), 0.35) }, uH: { value: null }, uRect: { value: new T.Vector4(X0, Z0, SW, SD) } }]), vertexShader: WV, fragmentShader: WF, fog: true }));
    if (water.material.uniforms) water.material.uniforms.uH.value = ht; water.userData.water = true; water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.matrixAutoUpdate = false; water.updateMatrix(); scene.add(water);
    mark('terrain', 0.5);

    // roads, shoulders, lanes, posts
    var rtx = roadTexture(), rmat = std({ map: rtx, roughness: 0.82 }), smat = std({ color: 0xb98848, roughness: 1 }); rmat.polygonOffset = true; rmat.polygonOffsetFactor = -2; rmat.polygonOffsetUnits = -2; smat.polygonOffset = true; smat.polygonOffsetFactor = -1; smat.polygonOffsetUnits = -1;
    var rmat2 = rmat.clone(); rmat2.polygonOffsetFactor = -1.5; rmat2.polygonOffsetUnits = -1.5; D.roadMat = rmat; D.paveMat = std({ map: paverTexture(), roughness: 0.9 }); D.paveMat.polygonOffset = true; D.paveMat.polygonOffsetFactor = -1; D.paveMat.polygonOffsetUnits = -1;
    [ribbon(loop, ROAD_HW + 1.1, 0.05, smat, 10, true), ribbon(cross, ROAD_HW + 1.1, 0.05, smat, 10), ribbon(cross, ROAD_HW, 0.1, rmat2, 12), ribbon(loop, ROAD_HW, 0.13, rmat, 12, true)].forEach(function (m, n) { m.userData[n < 2 ? 'shoulder' : 'road'] = true; m.matrixAutoUpdate = false; scene.add(m); });
    D.spurs.forEach(function (sp) { var m = ribbon(sp, 2.6, 0.08, D.paveMat, 10); m.userData.pave = true; m.matrixAutoUpdate = false; scene.add(m); });
    var posts = [], np = Math.floor(loop.len / 9);
    for (s = 1; s < np; s++) { var pp = loop[Math.round(s * 9 / 2) % loop.length], sd = s % 2 ? 1 : -1, px = pp.x - pp.tz * (ROAD_HW + 0.75) * sd, pz = pp.z + pp.tx * (ROAD_HW + 0.75) * sd; posts.push([px, D.heightAt(px, pz), pz, 1, 0, 0xffffff]); }
    instancedChunks(K.merge([{ g: K.rbox(0.1, 0.66, 0.1, 0.035), c: 0xF4EEDD, m: K.mx([0, 0.32, 0]) }, { g: K.rbox(0.115, 0.13, 0.115, 0.035), c: 0xD43D2A, m: K.mx([0, 0.52, 0]) }]), std({ vertexColors: true, roughness: 0.7 }), posts);
    mark('road', 0.58);

    // vegetation and scenery: smooth shapes from scenery.js, instanced in culled chunks. Leaves and stone take the
    // per-instance colour; trunks and stems keep their own.
    var lod = (D.q.tier > 1 && !D.q.lite) ? 1 : 0, Scn = MC.Scn, G = Scn.geos(lod), r1 = rnd(31), L = {}, VEG = D.q.veg, want = Math.round(3400 * VEG), tries = 0, count = 0, col2 = D.colliders;
    Object.keys(G).forEach(function (kd) { L[kd] = []; });
    var FLOWER = [0xE8447A, 0xF7B81C, 0xE4572E, 0x8E5AD9, 0xF08FB0, 0x3F8FE0, 0xD9344A];
    function hsl(h, sv, l) { return _c.setHSL(h, sv, l).getHex(); }
    function nearSite(tx, tz, pad) { var n; for (n = 0; n < P.length; n++) if (Math.hypot(tx - P[n].sx, tz - P[n].sz) < P[n].sr + pad + (P[n].kind === 'step' ? 6 : 0) || (P[n].kind === 'step' && Math.hypot(tx - P[n].x, tz - P[n].z) < 22)) return true; for (n = 0; n < SETS.length; n++) if (Math.hypot(tx - SETS[n].x, tz - SETS[n].z) < SETS[n].r + pad - 1) return true; return false; }
    var TREE = { oak: 1, poplar: 1, acacia: 1, pine: 1, spruce: 1 }, kept = [], CAP = D.q.lite ? 110 : 230;
    function put(kind, x, z, sc, tint, cr, sy) { // simple and clean: a few well spaced trees, nothing else scattered
      count++; if (!TREE[kind] || kept.length >= CAP) return; for (var kq = 0; kq < kept.length; kq++) if (Math.abs(kept[kq][0] - x) < 15 && Math.abs(kept[kq][1] - z) < 15) return; var cs0 = D.cornerSpot; if (cs0 && Math.hypot(x - cs0.cx, z - cs0.cz) < 24) return; kept.push([x, z]); count--;
      L[kind].push([x, D.heightAt(x, z) - 0.05, z, sc, r1() * 6.28, tint, sy || 1]); if (cr) col2.push({ x: x, z: z, r: cr * sc + 0.15 }); count++; }
    while (tries++ < 30000 && count < want) {
      var tx = (r1() * 2 - 1) * 250, tz = (r1() * 2 - 1) * 180, th = D.heightAt(tx, tz), rd = D.roadDistAt(tx, tz); if (th < 0.55 || rd < 8.5 || nearSite(tx, tz, 2.5)) continue;
      var kk = (tx + 170) / 340, clump = K.fbm(tx * 0.06 + 20, tz * 0.06, 3), scv = 0.75 + r1() * 0.85, q = r1(), v = r1();
      if (kk < 0.42 + (clump - 0.5) * 0.3) { // forest
        if (th > 13) continue;
        if (clump < 0.38 && r1() < 0.7) { if (r1() < 0.5) continue; if (q < 0.5) put('flowers', tx, tz, scv * 1.5, FLOWER[v * FLOWER.length | 0]); else if (q < 0.8) put('bloom', tx, tz, scv * 1.2, FLOWER[v * FLOWER.length | 0]); else put('bush', tx, tz, scv * 1.2, hsl(0.29, 0.5, 0.42)); continue; }
        if (th > 6 || q < 0.42) put(v < 0.5 ? 'pine' : 'spruce', tx, tz, scv * 1.3, hsl(0.36 + v * 0.06, 0.45, 0.3 + r1() * 0.1), 0.3);
        else if (q < 0.74) put('oak', tx, tz, scv * 1.2, v < 0.08 ? hsl(0.06 + r1() * 0.05, 0.75, 0.5) : hsl(0.26 + v * 0.07, 0.52, 0.4 + r1() * 0.1), 0.3);
        else if (q < 0.82) put('poplar', tx, tz, scv * 1.2, hsl(0.27 + v * 0.05, 0.55, 0.37), 0.3);
        else if (q < 0.91) put('bush', tx, tz, scv * 1.2, hsl(0.29, 0.5, 0.4 + v * 0.08));
        else put('rock', tx, tz, scv, hsl(0.085, 0.34, 0.4 + v * 0.1), 0.8);
      } else if (kk < 0.7 + (clump - 0.5) * 0.2) { // farm country
        if (th > 10 || r1() < 0.15) continue;
        if (q < 0.26) put('oak', tx, tz, scv * 1.15, v < 0.18 ? hsl(0.1 + r1() * 0.03, 0.8, 0.52) : hsl(0.21 + v * 0.1, 0.56, 0.44), 0.3);
        else if (q < 0.38) put('poplar', tx, tz, scv * 1.25, hsl(0.25 + v * 0.06, 0.58, 0.39), 0.3);
        else if (q < 0.47) put('acacia', tx, tz, scv * 1.2, hsl(0.23 + v * 0.04, 0.5, 0.44), 0.3);
        else if (q < 0.64) put('bloom', tx, tz, scv * 1.3, FLOWER[v * FLOWER.length | 0]);
        else if (q < 0.76) put('flowers', tx, tz, scv * 1.6, FLOWER[v * FLOWER.length | 0]);
        else if (q < 0.84) put('bush', tx, tz, scv * 1.3, hsl(0.2, 0.55, 0.45));
        else if (q < 0.9) put('rock', tx, tz, scv, hsl(0.075, 0.45, 0.44), 0.8);
        else if (q < 0.96 && rd > 12) put('bale', tx, tz, 0.9 + v * 0.2, 0xffffff, 0.75);
        else put('spruce', tx, tz, scv * 1.15, hsl(0.33, 0.45, 0.36), 0.3);
      } else { // desert
        if (r1() < 0.22) continue;
        if (q < 0.2 && th < 8) put('saguaro', tx, tz, scv * 1.3, hsl(0.34, 0.45, 0.46), 0.3);
        else if (q < 0.3) put('barrel', tx, tz, scv * 1.2, hsl(0.3, 0.5, 0.46), 0.35);
        else if (q < 0.42) put('pear', tx, tz, scv * 1.1, hsl(0.37, 0.42, 0.46), 0.4);
        else if (q < 0.64) put('rock', tx, tz, scv * 1.2, hsl(0.04, 0.62, 0.5), 0.8);
        else if (q < 0.74 && rd > 18 && th < 7) put('mesa', tx, tz, 2.2 + v * 2.6, hsl(0.035 + r1() * 0.02, 0.64, 0.52), 1.15, 0.8 + r1() * 0.7);
        else if (q < 0.8 && rd > 13) put('hoodoo', tx, tz, 1.1 + v * 1.1, hsl(0.05, 0.62, 0.54), 0.5);
        else if (q < 0.88) put('acacia', tx, tz, scv * 1.1, hsl(0.2, 0.42, 0.4), 0.3);
        else if (q < 0.95) put('bush', tx, tz, scv, hsl(0.17, 0.5, 0.42));
        else put('flowers', tx, tz, scv * 1.5, v < 0.5 ? 0xF7B81C : 0x8E5AD9);
      }
    }
    // the verges: flowers and small plants along the road, in colour
    var nv = Math.round(1500 * VEG), r2 = rnd(77), made = 0; tries = 0;
    while (tries++ < 30000 && made < nv) {
      var ux = (r2() * 2 - 1) * 200, uz = (r2() * 2 - 1) * 130, ud = D.roadDistAt(ux, uz); if (ud < 4.9 || ud > 11 || nearSite(ux, uz, 0.5) || D.heightAt(ux, uz) < 0.6) continue;
      var uk = (ux + 170) / 340, uq = r2(), uc = FLOWER[r2() * FLOWER.length | 0], us = 0.8 + r2() * 0.7; made++;
      if (uk < 0.42) { if (uq < 0.6) put('flowers', ux, uz, us * 1.3, uc); else if (uq < 0.72 && ud > 5.5) put('mushroom', ux, uz, us * 1.3, 0xffffff); else if (uq < 0.78 && ud > 7.5) put('logs', ux, uz, us, 0xffffff, 0.6); else put('bush', ux, uz, us, hsl(0.29, 0.5, 0.42)); }
      else if (uk < 0.7) { if (uq < 0.55) put('flowers', ux, uz, us * 1.4, uc); else if (uq < 0.75) put('sunflower', ux, uz, us, 0xffffff); else put('bloom', ux, uz, us, uc); }
      else { if (uq < 0.2 && ud > 6.5) put('barrel', ux, uz, us, hsl(0.3, 0.5, 0.46), 0.35); else if (uq < 0.38 && ud > 6.5) put('pear', ux, uz, us * 0.8, hsl(0.37, 0.42, 0.46), 0.4); else if (uq < 0.75) put('flowers', ux, uz, us * 1.4, uq < 0.5 ? 0xF7B81C : uq < 0.62 ? 0x8E5AD9 : 0xE4572E); else put('bush', ux, uz, us, hsl(0.17, 0.5, 0.42)); }
    }
    // sunflower fields on the farm country, and palms round the desert lake
    var fstep = 1.25 / Math.sqrt(Math.max(0.25, VEG)); [[22, 72, 9], [-14, -78, 8], [46, 62, 7], [34, 22, 6]].forEach(function (f) {
      for (var fx = -f[2]; fx <= f[2]; fx += fstep) for (var fz = -f[2]; fz <= f[2]; fz += fstep) { if (fx * fx + fz * fz > f[2] * f[2]) continue; var sx2 = f[0] + fx + (r2() - 0.5) * 0.3, sz2 = f[1] + fz + (r2() - 0.5) * 0.3; if (D.roadDistAt(sx2, sz2) < 7.5 || nearSite(sx2, sz2, 1.5) || D.heightAt(sx2, sz2) < 1) continue; put('sunflower', sx2, sz2, 0.9 + r2() * 0.35, 0xffffff); }
    });
    var npalm = lod ? 26 : 12; for (i = 0; i < npalm; i++) { var pa = i / npalm * 6.28 + r2() * 0.3, pr = 1.18 + r2() * 0.6, pxx = LAKES[1][0] + Math.cos(pa) * LAKES[1][2] * pr, pzz = LAKES[1][1] + Math.sin(pa) * LAKES[1][3] * pr; if (D.roadDistAt(pxx, pzz) < 7.5 || D.heightAt(pxx, pzz) < 0.3 || nearSite(pxx, pzz, 1)) continue; put('palm', pxx, pzz, 1 + r2() * 0.5, hsl(0.27, 0.55, 0.42), 0.22); if (r2() < 0.6) put('bloom', pxx + 1.4, pzz + 0.8, 1.1, FLOWER[i % FLOWER.length]); }
    function tintMat(m, wind) { // instance colour only where aTint says so; optional sway
      m.onBeforeCompile = function (sh) {
        if (wind) sh.uniforms.uWind = D.wind;
        sh.vertexShader = 'attribute float aTint;\n' + (wind ? 'uniform float uWind;\n' : '') + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz = color.rgb * mix(vec3(1.0), instanceColor.xyz, aTint);\n#endif');
        if (wind) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float wy = max(transformed.y, 0.0); float wp = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23; transformed.x += (sin(uWind * 1.7 + wp) + 0.5 * sin(uWind * 3.1 + wp * 1.7)) * 0.022 * wy * wy; transformed.z += cos(uWind * 1.3 + wp * 1.3) * 0.016 * wy * wy;\n#endif');
      };
      m.customProgramCacheKey = function () { return 'veg' + (wind ? 1 : 0) + (m.side || 0); }; return m;
    }
    D.wind = { value: 0 };
    var vm = tintMat(std({ vertexColors: true, roughness: 0.9 }), true), vs = tintMat(std({ vertexColors: true, roughness: 0.92 }), false), v2 = tintMat(std({ vertexColors: true, roughness: 0.9, side: T.DoubleSide }), true);
    // tidy trees beside each stop's building: two flanking it, one at a front corner of the forecourt
    P.forEach(function (pl, n) { if (pl.kind !== 'step' || !L.oak) return; var ux = -pl.nz, uz = pl.nx, wd = pl.slug === 'go-live' ? 11.6 : pl.slug === 'build' ? 10.8 : 9.8;
      [[-wd - 2.6, -3.4, 1.1], [wd + 2.2, -4.2, 0.95], [n % 2 ? wd + 1.6 : -wd - 1.6, 4.6, 0.85]].forEach(function (q, k) { var x = pl.sx + ux * q[0] + pl.nx * -q[1], z = pl.sz + uz * q[0] + pl.nz * -q[1]; L.oak.push([x, D.heightAt(x, z) - 0.05, z, q[2], (n * 1.7 + k * 2.1) % 6.28, hsl(0.27 + (k % 2) * 0.03, 0.52, 0.44), 1]); col2.push({ x: x, z: z, r: 0.3 * q[2] + 0.15 }); }); });
    D.vegLists = L; D.vegMeshes = {}; Object.keys(L).forEach(function (kind) { if (L[kind].length) D.vegMeshes[kind] = instancedChunks(G[kind], Scn.two[kind] ? v2 : Scn.stone[kind] ? vs : vm, L[kind], D.q.lite ? false : !Scn.noShadow[kind]); });
    D.veg = function (kind, list) { if (!TREE[kind]) return; if (list.length && G[kind]) instancedChunks(G[kind], Scn.two[kind] ? v2 : Scn.stone[kind] ? vs : vm, list, D.q.lite ? false : !Scn.noShadow[kind]); };
    D.vegMat = vm; D.vegCount = count; D.treeGeos = G; D.vegKinds = {}; Object.keys(L).forEach(function (kd) { D.vegKinds[kd] = L[kd].length; });
    // set pieces in the open country
    D.setList = [];
    SETS.forEach(function (d) {
      var g = d.k === 'arch' ? Scn.arch(lod) : Scn[d.k](), y = D.heightAt(d.x, d.z), cs = Math.cos(d.ry), sn = Math.sin(d.ry); g.position.set(d.x, y, d.z); g.rotation.y = d.ry; scene.add(g); D.setList.push(d);
      function solid(lx, lz, rr) { col2.push({ x: d.x + lx * cs + lz * sn, z: d.z - lx * sn + lz * cs, r: rr }); }
      if (d.k === 'barn') { solid(0, -2.2, 3.9); solid(0, 2.2, 3.9); solid(5.4, -1.6, 1.9); }
      else if (d.k === 'windmill') { solid(0, 0, 2.3); var wheel = g.userData.spin; D.tick.push(function (t) { wheel.rotation.z = t * 0.45; }); }
      else if (d.k === 'cabin') { solid(-1.2, 0, 3.1); solid(1.2, 0, 3.1); }
      else if (d.k === 'camp') { solid(-3.2, -1.2, 1.7); solid(3.0, -1.6, 1.7); solid(0.2, -4.4, 1.7); solid(0, -1.5, 1.0); }
      else if (d.k === 'tower') solid(0, 0, 2.0);
      else if (d.k === 'arch') { solid(-4.2, 0, 1.7); solid(4.2, 0, 1.7); }
    });
    // a pier and a rowing boat on the forest lake
    var pier = Scn.pier(); pier.position.set(LAKES[0][0] + LAKES[0][2] + 2.5, WATER_Y - 0.12, LAKES[0][1]); pier.rotation.y = Math.PI / 2; scene.add(pier);
    // clouds: soft clusters, white on top and sky blue beneath, drifting slowly round the island
    var cl = [], rc = rnd(77), ncl = D.q.lite ? 14 : 24; for (i = 0; i < ncl; i++) { var ca = i / ncl * 6.28 + rc(), crr = 300 + rc() * 380; cl.push([Math.cos(ca) * crr, 74 + rc() * 70, Math.sin(ca) * crr * 0.85, 26 + rc() * 30, rc() * 6, 0.85 + rc() * 0.3]); }
    var cs2 = lod ? 1 : 0, cgeo = K.puffs([[0, 0, 0, 1, 0.5, cs2 ? 14 : 9, cs2 ? 8 : 5], [1.15, -0.06, 0.2, 0.76, 0.5, cs2 ? 12 : 8, cs2 ? 7 : 5], [-1.05, -0.1, -0.1, 0.7, 0.5, cs2 ? 12 : 8, cs2 ? 7 : 5], [0.45, 0.2, -0.35, 0.62, 0.55, cs2 ? 10 : 7, cs2 ? 6 : 4], [-0.5, 0.16, 0.4, 0.54, 0.5, cs2 ? 10 : 7, cs2 ? 6 : 4], [1.9, -0.12, -0.1, 0.42, 0.45, 8, 5]], 0.3, 5);
    K.vcol(cgeo, function (x, y, z, nx, ny) { var kc = c01(0.55 + ny * 0.7 + y * 0.5); return [0.7 + 0.3 * kc, 0.8 + 0.2 * kc, 0.95 + 0.05 * kc]; });
    cloudMat = new T.MeshBasicMaterial({ vertexColors: true, fog: false }); clouds = new T.InstancedMesh(cgeo, cloudMat, cl.length);
    cl.forEach(function (t, n) { _d.position.set(t[0], t[1], t[2]); _d.scale.set(t[3], t[3] * t[5], t[3] * 0.8); _d.rotation.set(0, t[4], 0); _d.updateMatrix(); clouds.setMatrixAt(n, _d.matrix); }); clouds.frustumCulled = false; clouds.castShadow = false; scene.add(clouds);
    D.tick.push(function (t) { clouds.rotation.y = t * 0.006; D.setTod(todHold != null ? todHold : 0.1 + t / TODLEN); });
    D.setTod(todHold != null ? todHold : 0.1);
    mark('veg', 0.68);

    if (MC.buildPlaces) MC.buildPlaces(mark);
    // colliders into a hash grid
    var CG = 8, cgrid = {}; D.colliders.forEach(function (c) { var x0 = Math.floor((c.x - c.r - 2) / CG), x1 = Math.floor((c.x + c.r + 2) / CG), z0 = Math.floor((c.z - c.r - 2) / CG), z1 = Math.floor((c.z + c.r + 2) / CG); for (var a = x0; a <= x1; a++) for (var b = z0; b <= z1; b++) (cgrid[a + ',' + b] = cgrid[a + ',' + b] || []).push(c); });
    D.collidersNear = function (x, z) { return cgrid[Math.floor(x / CG) + ',' + Math.floor(z / CG)]; };
    if (MC.Real) MC.Real.apply(D, mark);
    window.addEventListener('resize', D.resize); applyQ();
    D.ready = true; D.buildMs = Math.round(performance.now() - t0); mark('ready', 1);
  };

  D.resize = function () {
    if (!renderer) return; var w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); D.vw = w; D.vh = h;
  };

  /* ---------- one frame: called by the single rAF loop in the car module ---------- */
  D.render = function (time, dtMs, boost) {
    sky.position.copy(camera.position); for (var ti = 0; ti < D.tick.length; ti++) D.tick[ti](time, dtMs);
    if (sky.material.uniforms.uT) sky.material.uniforms.uT.value = time; if (water.material.uniforms) water.material.uniforms.uT.value = time; if (D.wind) D.wind.value = time;
    if (D.q.post) { ensurePost(); renderer.setRenderTarget(post.rt); renderer.render(scene, camera); D.calls = renderer.info.render.calls; D.tris = renderer.info.render.triangles; postMat.uniforms.tBloom.value = bloom(); renderer.setRenderTarget(null); postMat.uniforms.tScene.value = post.rt.texture; postMat.uniforms.uT.value = time; postMat.uniforms.uBoost.value = boost || 0; renderer.render(postScene, postCam); }
    else { renderer.render(scene, camera); D.calls = renderer.info.render.calls; D.tris = renderer.info.render.triangles; }
    meter(dtMs);
  };
  D.info = function () { var i = renderer.info; return { calls: D.calls, tris: D.tris, geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs ? i.programs.length : 0 }; };
})();
