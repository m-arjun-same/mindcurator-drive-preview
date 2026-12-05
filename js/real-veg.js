/* Mind Curator Studio — drive: real vegetation. Trees with trunk, limbs and leaf-card crowns that move in the wind,
   green grass blades that follow the camera, leafy bushes and weathered rocks. Replaces the toy cones and blobs. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var RV = MC.RV = {}, _c = new T.Color();

  /* ---------- leaf cards: quads from the leaf atlas, normals bent away from the crown centre ---------- */
  var UV = { leafA: [0, 0, 0.5, 0.5], leafB: [0.5, 0, 1, 0.5], pine: [0, 0.5, 0.5, 1], bush: [0.5, 0.5, 1, 1] };
  function Cards() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // base point b, direction d (unit, base -> tip), length len, width wid, roll about d, crown centre cc, shade s
  Cards.prototype.add = function (b, d, len, wid, roll, kind, cc, s, bend) {
    var uv = UV[kind], up = Math.abs(d.y) > 0.93 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), side = new T.Vector3().crossVectors(d, up).normalize();
    side.applyAxisAngle(d, roll); var nf = new T.Vector3().crossVectors(side, d).normalize(), base = this.p.length / 3, rows = bend ? 3 : 2, r, k;
    for (r = 0; r < rows; r++) {
      var t = r / (rows - 1), ctr = b.clone().addScaledVector(d, len * t); if (bend) ctr.addScaledVector(nf, -bend * len * t * t); 
      for (k = -1; k <= 1; k += 2) {
        var v = ctr.clone().addScaledVector(side, k * wid * 0.5), nn = v.clone().sub(cc).normalize().multiplyScalar(0.75).addScaledVector(nf, 0.25).add(new T.Vector3(0, 0.35, 0)).normalize();
        this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.u.push(k < 0 ? uv[0] : uv[2], uv[3] + (uv[1] - uv[3]) * t);
        var sh = s * (0.72 + 0.28 * t); this.c.push(sh, sh, sh);
      }
    }
    for (r = 0; r < rows - 1; r++) { var o = base + r * 2; this.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  };
  Cards.prototype.geo = function () {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  };
  // a tapered limb from a to b
  function limb(a, b, r0, r1, seg, col) {
    var d = new T.Vector3().subVectors(b, a), len = d.length(), g = K.cyl(r1, r0, len, seg), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), m = new T.Matrix4().compose(new T.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
    return { g: g, c: col, m: m };
  }
  function V(x, y, z) { return new T.Vector3(x, y, z); }

  /* broadleaf: bent trunk, forking limbs, a crown of leaf sprays in clumps. About 6.4 m tall at scale 1. */
  function broadleaf(seed, lv) {
    var hi = lv > 1, far = lv < 1, rs = far ? 5 : hi ? 9 : 6; var r = K.rnd(seed), wood = [], cards = new Cards(), bark = 0xcdb696, i, j, cc = V(0, 4.3, 0);
    var t1 = V(0.12, 1.5, 0.05), t2 = V(-0.05, 2.7, -0.08);
    if (!far) wood.push({ g: K.cyl(0.3, 0.62, 0.6, rs), c: 0xb8a284, m: K.mx([0, 0.22, 0]) }); wood.push(limb(V(0, far ? 0 : 0.3, 0), t1, far ? 0.4 : 0.32, 0.25, rs, bark)); wood.push(limb(t1, t2, 0.25, 0.19, rs, bark));
    var nb = hi ? 6 : far ? 3 : 4, tips = [];
    for (i = 0; i < nb; i++) {
      var a = i / nb * 6.283 + r() * 0.7, el = 0.5 + r() * 0.55, L = 1.5 + r() * 0.9, from = i % 2 ? t2 : t1.clone().lerp(t2, 0.55), to = from.clone().add(V(Math.cos(a) * Math.cos(el) * L, Math.sin(el) * L + 0.3, Math.sin(a) * Math.cos(el) * L));
      if (!far) wood.push(limb(from, to, 0.14, 0.06, hi ? 6 : 4, bark)); tips.push(to);
      if (hi) { var to2 = to.clone().add(V(Math.cos(a + 0.8) * 0.8, 0.55 + r() * 0.4, Math.sin(a + 0.8) * 0.8)); wood.push(limb(to.clone().lerp(from, 0.3), to2, 0.05, 0.025, 5, bark)); tips.push(to2); }
    }
    tips.push(V(0, 4.6, 0)); if (!far) wood.push(limb(t2, V(0.05, 4.4, 0), 0.11, 0.04, hi ? 6 : 4, bark));
    var per = hi ? 10 : far ? 3 : 6, big = far ? 1.75 : hi ? 1 : 1.18;
    tips.forEach(function (tp, ti) {
      for (j = 0; j < per; j++) {
        var th = r() * 6.283, ph = Math.acos(1 - r() * 1.5), d = V(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.9 + 0.1, Math.sin(ph) * Math.sin(th)).normalize();
        var out = tp.clone().sub(cc); out.y *= 0.4; d.addScaledVector(out.normalize(), 0.7).normalize();
        var b = tp.clone().addScaledVector(d, -0.25 + r() * 0.3).add(V((r() - 0.5) * 0.7, (r() - 0.5) * 0.6, (r() - 0.5) * 0.7)), depth = b.clone().sub(cc).length() / 2.6;
        cards.add(b, d, (1.9 + r() * 0.8) * big, (1.9 + r() * 0.7) * big, r() * 6.283, (ti + j) % 2 ? 'leafA' : 'leafB', tp.clone().lerp(cc, 0.3).add(V(0, -0.5, 0)), 0.5 + Math.min(1, Math.max(0, (b.y - 2.4) / 2.6)) * 0.62 + Math.min(1, depth) * 0.1 + (r() - 0.5) * 0.1, far ? 0 : 0.18);
      }
    });
    return { wood: K.merge(wood), leaves: cards.geo() };
  }
  /* conifer: straight trunk, whorls of drooping boughs. About 8.2 m tall at scale 1. */
  function conifer(seed, lv) {
    var hi = lv > 1, far = lv < 1, rs = far ? 4 : hi ? 8 : 5; var r = K.rnd(seed), wood = [], cards = new Cards(), H = 8.2, tiers = hi ? 11 : far ? 5 : 8, i, j;
    wood.push(limb(V(0, 0, 0), V(0, H * 0.55, 0), 0.3, 0.15, rs, 0xc4ac8e)); if (!far) { wood.push(limb(V(0, H * 0.55, 0), V(0, H * 0.97, 0), 0.11, 0.02, rs, 0xc4ac8e)); wood.push({ g: K.cyl(0.3, 0.5, 0.5, rs), c: 0xb09a7e, m: K.mx([0, 0.15, 0]) }); }
    for (i = 0; i < tiers; i++) {
      var t = i / (tiers - 1), y = 2.0 + t * (H - 2.6), R = 2.3 * (1 - t * 0.8), n = Math.max(far ? 4 : 5, Math.round((hi ? 9 : far ? 4 : 6) * (1 - t * 0.4))), cc = V(0, y + 0.8, 0);
      for (j = 0; j < n; j++) {
        var a = (j + (i % 2) * 0.5) / n * 6.283 + (r() - 0.5) * 0.3, d = V(Math.cos(a), -0.75 - r() * 0.3, Math.sin(a)).normalize();
        cards.add(V(Math.cos(a) * 0.05, y + (r() - 0.5) * 0.25, Math.sin(a) * 0.05), d, R * (1.15 + r() * 0.25), R * (1.05 + r() * 0.25) * (far ? 1.5 : 1), (r() - 0.5) * 0.4, 'pine', cc, 0.62 + t * 0.4 + (r() - 0.5) * 0.1, far ? 0 : -0.22);
      }
    }
    for (j = 0; j < 3; j++) cards.add(V(0, H - 1.5, 0), V(0, 1, 0), 1.7, 0.95, j * 1.05, 'pine', V(0, H - 3, 0), 1.02, 0);
    return { wood: K.merge(wood), leaves: cards.geo() };
  }
  /* bush: leafy sprays fanning from the ground. About 1.2 m tall, 1.1 m radius at scale 1. */
  function bush(seed, lv) {
    var hi = lv > 1; var r = K.rnd(seed), cards = new Cards(), n = hi ? 16 : lv < 1 ? 6 : 10, j, cc = V(0, 0.2, 0);
    for (j = 0; j < n; j++) { var a = j / n * 6.283 + r() * 0.5, el = 0.35 + r() * 1.0, d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); cards.add(V(Math.cos(a) * 0.18 * r(), 0.0, Math.sin(a) * 0.18 * r()), d, 1.0 + r() * 0.55, 1.0 + r() * 0.4, r() * 6.283, 'bush', cc, 0.72 + el * 0.25 + (r() - 0.5) * 0.1, 0.25); }
    return { wood: null, leaves: cards.geo() };
  }
  /* rock: a displaced, flattened ball with a sunk base */
  function rock(seed) {
    var g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, i, v = new T.Vector3(), o = seed * 13.7;
    for (i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); var n = K.fbm(v.x * 1.1 + o, v.y * 1.1 + v.z * 0.7 + o, 3), n2 = K.fbm(v.x * 3.3 + o, v.z * 3.3 - v.y * 2.0, 2), s = 0.62 + n * 0.62 + n2 * 0.14; v.multiplyScalar(s); v.y = Math.max(-0.12, v.y * 0.72) + 0.1; p.setXYZ(i, v.x * 0.62, v.y * 0.62, v.z * 0.62); }
    g.deleteAttribute('uv'); g.computeVertexNormals(); var nm = g.attributes.normal, acc = {}, key = [], k;
    for (i = 0; i < p.count; i++) { k = Math.round(p.getX(i) * 400) + '_' + Math.round(p.getY(i) * 400) + '_' + Math.round(p.getZ(i) * 400); key.push(k); var a = acc[k] || (acc[k] = [0, 0, 0]); a[0] += nm.getX(i); a[1] += nm.getY(i); a[2] += nm.getZ(i); }
    var col = new Float32Array(p.count * 3);
    for (i = 0; i < p.count; i++) { var b = acc[key[i]], l = Math.hypot(b[0], b[1], b[2]) || 1; nm.setXYZ(i, b[0] / l, b[1] / l, b[2] / l); var sh = 0.72 + 0.28 * Math.min(1, Math.max(0, p.getY(i) / 0.5)); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = sh; }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
  }
  RV.geos = { broadleaf: broadleaf, conifer: conifer, bush: bush, rock: rock };

  /* ---------- materials ---------- */
  var WIND_V = 'uniform float uWind;\n', WIND_B = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n { float wy = max(transformed.y, 0.0); float wp = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23; float fl = sin(uWind * 2.9 + wp * 3.0 + transformed.x * 2.1 + transformed.z * 1.7) * FLUT;\n' +
    '  transformed.x += (sin(uWind * 1.3 + wp) + 0.45 * sin(uWind * 2.7 + wp * 1.7)) * 0.006 * wy * wy + fl * 0.5; transformed.z += cos(uWind * 1.1 + wp * 1.3) * 0.005 * wy * wy + fl * 0.35; transformed.y += fl * 0.3; }\n#endif\n';
  function leafMaterial(D, map, tint) {
    var m = new T.MeshStandardMaterial({ map: map, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true, roughness: 0.78, metalness: 0, color: tint, envMapIntensity: 0.55 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uWind = D.wind; sh.vertexShader = WIND_V + sh.vertexShader.replace('#include <begin_vertex>', WIND_B.replace(/FLUT/g, '0.05'));
      // crown shading: keep the bent normals on both faces, add light coming through the leaf
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);\n')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.2, 0.06);\n');
    };
    m.customProgramCacheKey = function () { return 'rvleaf'; };
    var dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: map, alphaTest: 0.42, side: T.DoubleSide });
    dm.onBeforeCompile = function (sh) { sh.uniforms.uWind = D.wind; sh.vertexShader = WIND_V + sh.vertexShader.replace('#include <begin_vertex>', WIND_B.replace(/FLUT/g, '0.05')); };
    dm.customProgramCacheKey = function () { return 'rvleafd'; };
    return { mat: m, depth: dm };
  }
  function woodMaterial(D) {
    var m = MC.RT.tri('bark', { vertexColors: true, scale: 0.55, roughness: 0.95, env: 0.4, gain: 1.5, key: 'w' }), prev = m.onBeforeCompile;
    m.onBeforeCompile = function (sh, r) { prev.call(m, sh, r); sh.uniforms.uWind = D.wind; sh.vertexShader = WIND_V + sh.vertexShader.replace('#include <begin_vertex>', WIND_B.replace(/FLUT/g, '0.0')); };
    m.customProgramCacheKey = function () { return 'rvwood'; }; return m;
  }

  /* ---------- shade under the trees, for the ground ---------- */
  var MAP = { leaf: ['leaf', 'oak', 'acacia', 'poplar', 'bloom'], pine: ['pine', 'spruce'], bush: ['bush'], rock: ['rock'] };
  RV.lists = function (D) { var L = D.vegLists, o = {}; if (!L) return null; Object.keys(MAP).forEach(function (k) { o[k] = []; MAP[k].forEach(function (n) { if (L[n]) o[k] = o[k].concat(L[n]); }); }); return o; };
  RV.shadeGrid = function (D) {
    var L = RV.lists(D), cell = 8, map = {}; if (!L) return null;
    function put(l, rad, k) { (l || []).forEach(function (t) { var key = Math.floor(t[0] / cell) + '_' + Math.floor(t[2] / cell); (map[key] = map[key] || []).push([t[0], t[2], rad * t[3], k]); }); }
    put(L.leaf, 2.4, 0.42); put(L.pine, 1.9, 0.42); put(L.bush, 0.9, 0.3); put(L.rock, 0.9, 0.3);
    return function (x, z) {
      var cx = Math.floor(x / cell), cz = Math.floor(z / cell), s = 1, i, j, k;
      for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) { var l = map[(cx + i) + '_' + (cz + j)]; if (!l) continue; for (k = 0; k < l.length; k++) { var d = Math.hypot(x - l[k][0], z - l[k][1]) / l[k][2]; if (d < 1) s *= 1 - l[k][3] * (1 - d * d); } }
      return Math.max(0.45, s);
    };
  };

  /* ---------- grass: one mesh of blades that wraps around the camera, rooted on a height map ---------- */
  function fieldTexture(D) {
    var X0 = -272, Z0 = -200, SW = 544, SD = 400, W = 272, H = 200, d = new Uint16Array(W * H * 4), hf = T.DataUtils.toHalfFloat, P = D.places || [], i, j, n;
    function ss(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
    for (j = 0; j < H; j++) for (i = 0; i < W; i++) {
      var x = X0 + (i + 0.5) / W * SW, z = Z0 + (j + 0.5) / H * SD, h = D.heightAt(x, z), rd = D.roadDistAt(x, z), kk = (x + 170) / 340, g = ss(5.0, 7.2, rd) * ss(0.7, 1.5, h) * (1 - ss(0.62, 0.74, kk)) * (1 - ss(9, 15, h)); if (MC.Real && MC.Real.townCut && MC.Real.townCut(x, z)) g = 0;
      for (n = 0; n < P.length && g > 0; n++) g *= ss(P[n].sr - 0.5, P[n].sr + 2.5, Math.hypot(x - P[n].sx, z - P[n].sz));
      var o = (j * W + i) * 4; d[o] = hf(h); d[o + 1] = hf(g); d[o + 2] = hf(ss(0.36, 0.5, kk)); d[o + 3] = hf(1);
    }
    var t = new T.DataTexture(d, W, H, T.RGBAFormat, T.HalfFloatType); t.magFilter = t.minFilter = T.LinearFilter; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true;
    return { tex: t, rect: new T.Vector4(X0, Z0, SW, SD) };
  }
  var FLOW = [[1.5, 1.5, 1.4], [1.6, 1.3, 0.2], [1.5, 0.6, 0.9], [0.5, 0.7, 1.7], [1.5, 1.5, 1.4], [1.7, 0.8, 0.2]];
  RV.grass = function (D, tier) {
    var S = tier > 1 ? 52 : 32, N = tier > 1 ? 30000 : 8000, r = K.rnd(905), BL = 4, VP = 5, nv = N * BL * VP, pos = new Float32Array(nv * 3), off = new Float32Array(nv * 4), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(N * BL * 9), v = 0, q = 0, i, b, k;
    for (i = 0; i < N; i++) {
      var tx = r() * S, tz = r() * S, rr = r();
      for (b = 0; b < BL; b++) {
        var a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), hgt = 0.12 + r() * 0.12, wid = 0.022 + r() * 0.016, lean = 0.06 + r() * 0.16, ox = (r() - 0.5) * 0.42, oz = (r() - 0.5) * 0.42, tone = 0.85 + r() * 0.3;
        var fl = null; if (fl) { hgt += 0.1; lean *= 0.4; }
        var pts = fl ? [[-0.008, 0, 0], [0.008, 0, 0], [-0.05, hgt * 0.86, lean * 0.8], [0.05, hgt * 0.86, lean * 0.8], [0, hgt + 0.03, lean]] : [[-wid, 0, 0], [wid, 0, 0], [-wid * 0.7, hgt * 0.5, lean * 0.3], [wid * 0.7, hgt * 0.5, lean * 0.3], [0, hgt, lean]];
        for (k = 0; k < VP; k++) {
          var lx = pts[k][0], ly = pts[k][1], lz = pts[k][2]; pos[v * 3] = tx; pos[v * 3 + 1] = 0; pos[v * 3 + 2] = tz;
          off[v * 4] = ox + lx * ca - lz * sa; off[v * 4 + 1] = ly; off[v * 4 + 2] = oz + lx * sa + lz * ca; off[v * 4 + 3] = rr * 0.999 + (fl && k > 1 ? 2 : 0);
          nor[v * 3] = -sa * 0.25; nor[v * 3 + 1] = 0.96; nor[v * 3 + 2] = ca * 0.25; var g = (0.42 + 0.58 * ly / hgt) * tone; if (fl && k > 1) { col[v * 3] = fl[0]; col[v * 3 + 1] = fl[1]; col[v * 3 + 2] = fl[2]; } else { col[v * 3] = g; col[v * 3 + 1] = g; col[v * 3 + 2] = g; } v++;
        }
        var o = v - VP; idx[q++] = o; idx[q++] = o + 1; idx[q++] = o + 2; idx[q++] = o + 1; idx[q++] = o + 3; idx[q++] = o + 2; idx[q++] = o + 2; idx[q++] = o + 3; idx[q++] = o + 4;
      }
    }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aOff', new T.BufferAttribute(off, 4)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setIndex(new T.BufferAttribute(idx, 1));
    var f = fieldTexture(D), u = { uGH: { value: f.tex }, uGR: { value: f.rect }, uGC: { value: new T.Vector2() }, uGS: { value: S }, uWind: D.wind };
    var m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.5 });
    m.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (n) { sh.uniforms[n] = u[n]; });
      sh.vertexShader = 'attribute vec4 aOff; uniform sampler2D uGH; uniform vec4 uGR; uniform vec2 uGC; uniform float uGS; uniform float uWind; vec4 gField; vec2 gWorld; float gK;\n' + sh.vertexShader
        .replace('#include <color_vertex>', ' gWorld = position.xz + uGS * floor((uGC - position.xz) / uGS + 0.5); gField = texture2D(uGH, (gWorld - uGR.xy) / uGR.zw);\n float gFade = 1.0 - smoothstep(0.62, 0.98, length(gWorld - uGC) / (uGS * 0.5)); gK = gField.g * gFade; float gR = fract(aOff.w); float gF = step(1.0, aOff.w); gK = step(gR, gK * 1.25) * min(1.0, gK * 1.6);\n#include <color_vertex>\n vColor *= mix(vec3(0.2, 0.5, 0.05), vec3(0.62, 0.5, 0.12), gField.b) * (0.8 + 0.4 * fract(gR * 7.0)); if (gF > 0.5) vColor = color * (1.0 - 0.6 * gField.b);\n')
        .replace('#include <begin_vertex>', ' float gy = aOff.y * gK; float gw = (sin(uWind * 1.9 + gWorld.x * 0.6 + gWorld.y * 0.45) + 0.5 * sin(uWind * 3.7 + gWorld.x * 1.9)) * 0.22 * gy;\n vec3 transformed = vec3(gWorld.x + aOff.x * gK + gw, gField.r - 0.03 + gy, gWorld.y + aOff.z * gK + gw * 0.6);\n');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);\n');
    };
    m.customProgramCacheKey = function () { return 'rvgrass'; };
    var mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'grass';
    var dir = new T.Vector3();
    D.tick.push(function () { D.camera.getWorldDirection(dir); var l = Math.hypot(dir.x, dir.z) || 1; u.uGC.value.set(D.camera.position.x + dir.x / l * S * 0.3, D.camera.position.z + dir.z / l * S * 0.3); });
    return mesh;
  };

  /* ---------- build: swap the toy plants for the real ones ---------- */
  var CHX = 6, CHZ = 4, X0 = -272, Z0 = -200, SW = 544, SD = 400, _d = new T.Object3D();
  function place(D, list, parts, sc, cast) { // parts: [{geo, mat, depth, cast}]
    var buckets = {}, out = [];
    list.forEach(function (t) { var k = Math.min(CHX - 1, Math.max(0, Math.floor((t[0] - X0) / SW * CHX))) + '_' + Math.min(CHZ - 1, Math.max(0, Math.floor((t[2] - Z0) / SD * CHZ))); (buckets[k] = buckets[k] || []).push(t); });
    Object.keys(buckets).forEach(function (k) {
      var l = buckets[k];
      parts.forEach(function (p) {
        if (!p.geo) return; var m = new T.InstancedMesh(p.geo, p.mat, l.length), m2 = p.lod ? new T.InstancedMesh(p.lod, p.mat, l.length) : null;
        l.forEach(function (t, i) { _d.position.set(t[0], t[1], t[2]); _d.scale.set(t[3] * sc, t[3] * sc * (t[6] || 1), t[3] * sc); _d.rotation.set(0, t[4] || 0, 0); _d.updateMatrix(); m.setMatrixAt(i, _d.matrix); m.setColorAt(i, p.tint ? p.tint(t) : _c.set(0xffffff)); });
        m.castShadow = p.cast !== false && D.q.shadows !== false; m.receiveShadow = !!p.recv; if (p.depth) m.customDepthMaterial = p.depth;
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; m.userData.feat = p.depth ? 'leaves' : 'wood'; D.scene.add(m); out.push(m);
        if (m2) { m2.instanceMatrix = m.instanceMatrix; m2.instanceColor = m.instanceColor; m2.castShadow = false; m2.receiveShadow = false; m2.boundingSphere = m.boundingSphere; m2.matrixAutoUpdate = false; m2.visible = false; m2.userData.feat = m.userData.feat; m2.userData.far = true; m.userData.lod = m2; D.scene.add(m2); }
      });
    });
    return out;
  }
  function split(list, n) { var o = [], i; for (i = 0; i < n; i++) o.push([]); list.forEach(function (t, i) { o[i % n].push(t); }); return o; }
  RV.build = function (D) {
    var L = RV.lists(D), old = D.vegMeshes || {}, tier = D.q.tier, hi = tier > 1; if (!L) return;
    var t0 = performance.now(); RV.t = []; function lap(n) { RV.t.push(n + ':' + Math.round(performance.now() - t0)); }
    [].concat(MAP.leaf, MAP.pine, MAP.bush, MAP.rock).forEach(function (k) { (old[k] || []).forEach(function (m) { D.scene.remove(m); m.dispose && m.dispose(); }); });
    var leaves = MC.RT.set('leaves').map; lap('tleaves'); var lm = leafMaterial(D, leaves, 0xffffff), wm = woodMaterial(D); lap('tbark'); var rockM = MC.RT.tri('rock', { vertexColors: true, scale: 0.9, roughness: 0.95, env: 0.4, gain: 1.35, key: 'r' });
    function leafTint(t) { _c.set(t[5] == null ? 0xffffff : t[5]); var h = {}; _c.getHSL(h); // forest tints are near-white: keep them fresh green; plain tints are straw: turn the crown olive-gold
      var v = ((t[0] * 12.9898 + t[2] * 78.233) % 1 + 1) % 1; return (h.s < 0.2 || (h.h > 0.2 && h.h < 0.45)) ? _c.setRGB(1.25 + v * 0.35, 1.5 + v * 0.3, 0.8 + v * 0.3) : (h.h < 0.2 && h.h > 0.09) ? _c.setRGB(1.75 + v * 0.3, 1.55 + v * 0.2, 0.7) : _c.setRGB(2.4, 1.0, 1.5); }
    function pineTint(t) { var v = ((t[0] * 3.7 + t[2] * 9.1) % 1 + 1) % 1; return _c.setRGB(0.95 + v * 0.3, 1.3 + v * 0.3, 1.0 + v * 0.2); }
    function plain() { return _c.set(0xffffff); }
    function rockTint(t) { return _c.set(t[5] == null ? 0xffffff : t[5]).multiplyScalar(1.15); }
    lap('tex');
    if (/[?&]trees=0/.test(location.search)) { L = { leaf: [], pine: [], bush: [], rock: L.rock }; }
    var lv = hi ? 2 : 1;
    split(L.leaf, hi ? 3 : 2).forEach(function (l, i) { if (!l.length) return; var g = broadleaf(11 + i * 7, lv), f = broadleaf(11 + i * 7, 0); place(D, l, [{ geo: g.wood, lod: f.wood, mat: wm, tint: plain, recv: true }, { geo: g.leaves, lod: f.leaves, mat: lm.mat, depth: lm.depth, tint: leafTint }], 0.8); });
    lap('leaf');
    split(L.pine, hi ? 2 : 1).forEach(function (l, i) { if (!l.length) return; var g = conifer(23 + i * 5, lv), f = conifer(23 + i * 5, 0); place(D, l, [{ geo: g.wood, lod: f.wood, mat: wm, tint: plain, recv: true }, { geo: g.leaves, lod: f.leaves, mat: lm.mat, depth: lm.depth, tint: pineTint }], 0.62); });
    lap('pine');
    split(L.bush, 1).forEach(function (l, i) { if (!l.length) return; var g = bush(31 + i * 3, lv); place(D, l, [{ geo: g.leaves, mat: lm.mat, depth: lm.depth, tint: leafTint, cast: hi }], 0.8); });
    split(L.rock, 2).forEach(function (l, i) { if (!l.length) return; place(D, l, [{ geo: rock(i + 1), mat: rockM, tint: rockTint, recv: true }], 1.25); });
    lap('rocks');
    (old.mesa || []).forEach(function (m) { m.material = rockM; });
    if (tier > 1 && !/[?&]grass=0/.test(location.search)) { RV.grassMesh = RV.grass(D, tier); D.scene.add(RV.grassMesh); }
    lap('grass');
    RV.leafMat = lm.mat;
    var gl = broadleaf(11, lv), gp = conifer(23, lv), gb = bush(31, lv), prevVeg = D.veg;
    D.veg = function (kind, list) {
      if (!list.length) return;
      if (MAP.leaf.indexOf(kind) >= 0) place(D, list, [{ geo: gl.wood, mat: wm, tint: plain, recv: true }, { geo: gl.leaves, mat: lm.mat, depth: lm.depth, tint: leafTint }], 0.8);
      else if (MAP.pine.indexOf(kind) >= 0) place(D, list, [{ geo: gp.wood, mat: wm, tint: plain, recv: true }, { geo: gp.leaves, mat: lm.mat, depth: lm.depth, tint: pineTint }], 0.62);
      else if (kind === 'bush') place(D, list, [{ geo: gb.leaves, mat: lm.mat, depth: lm.depth, tint: leafTint, cast: hi }], 0.8);
      else if (prevVeg) prevVeg(kind, list);
    };
  };
})();
