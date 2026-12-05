/* Mind Curator Studio — vehicles (own procedural code, three.js). No model files.
   Each body is a lofted skin: smooth cross-sections along the length (monotone cubic between keys), wheel arches cut in, real window
   openings cut out of the skin, an inner shell so the cabin is closed, and glass / seals / seams / trim laid on the skin as offset patches.
   Wheels are one mesh each (tyre + rim share one atlas material) so they spin and the fronts steer.
   Materials come from K.M (kit.js + real-car.js); a missing key falls back to a kit material, so lite mode works too.
   Axes: +x forward, +y up, +z right. */
(function () {
  var T = window.THREE, MC = window.MC, K = MC && MC.K; if (!T || !K) return;
  var lerp = K.lerp, c01 = K.c01, PI = Math.PI, FIELDS = ['w', 'wb', 'yb', 'yl', 'yt', 'wt', 'rt', 'rb', 'cr'];
  /* ring layout (half): 0 bottom centre · 1 · rocker arc → iR · lower side → iB (belt) · iB+1 (belt twin) · iS (shoulder) · window side → iG · roof arc → iA · roof → H (centre) */
  var NB = 4, NU = 2, NS = 5, GF = [0, 0.1, 0.37, 0.64, 0.9, 1], NG = 5, NT = 6, RF = [0, 0.24, 0.48, 0.72, 0.94, 1], NR = 5;
  var iR = 1 + NB, iB = iR + NS, iS = iB + 2, iG = iS + NG, iA = iG + NT, H = iA + NR, N = 2 * H, WIN0 = iS + 1, WIN1 = iS + 4, THICK = 0.022;

  /* ---------- materials ---------- */
  var FALL = { carpaint: 'paint', chrome: 'metal', interior: 'matte', rubber: 'matte', plastic: 'satin', wheel: 'matte', carglass: 'clear', lamp: 'clear' };
  var OUT = { carglass: 'clear', lamp: 'clear' }; // see-through parts report a kit key the game already treats as "casts no shadow"
  function mat(k) { if (!K.M.carpaint && K.makeCarMaterials) K.makeCarMaterials(); return K.M[k] || K.M[FALL[k]] || K.M.matte; }
  function boxUV(g, s) { // per-face box projection in metres, for the tiling paint flake
    var p = g.attributes.position.array, n = g.attributes.normal.array, c = p.length / 3, uv = new Float32Array(c * 2), i, q;
    for (i = 0; i < c; i += 3) {
      var ax = Math.abs(n[i * 3] + n[i * 3 + 3] + n[i * 3 + 6]), ay = Math.abs(n[i * 3 + 1] + n[i * 3 + 4] + n[i * 3 + 7]), az = Math.abs(n[i * 3 + 2] + n[i * 3 + 5] + n[i * 3 + 8]);
      for (q = 0; q < 3; q++) { var v = (i + q) * 3, o = (i + q) * 2; if (ax >= ay && ax >= az) { uv[o] = p[v + 2] * s; uv[o + 1] = p[v + 1] * s; } else if (ay >= az) { uv[o] = p[v] * s; uv[o + 1] = p[v + 2] * s; } else { uv[o] = p[v] * s; uv[o + 1] = p[v + 1] * s; } }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  }
  function bake(b, g) {
    for (var k in b.p) {
      var geo = K.merge(b.p[k]); boxUV(geo, 4); var m = new T.Mesh(geo, mat(k)), key = OUT[k] || k; m.userData.mat = key; m.userData.part = k;
      m.castShadow = !(key === 'glow' || key === 'clear' || key === 'glass'); m.receiveShadow = k !== 'glow' && key !== 'clear' && k !== 'chrome';
      if (k === 'carglass') m.renderOrder = 2; if (k === 'lamp') m.renderOrder = 3; g.add(m);
    }
    return g;
  }
  function tube(pts, r, rad, closed, seg) { var g = new T.TubeGeometry(new T.CatmullRomCurve3(pts, !!closed, 'catmullrom', 0.5), seg || Math.max(6, pts.length * 2), r, rad || 6, !!closed); g.deleteAttribute('uv'); return g; }
  var _q = new T.Quaternion(), _e = new T.Euler(), _X = new T.Vector3(1, 0, 0), _d = new T.Vector3();
  /* a box (or any geometry made along x) laid from p0 to p1 */
  function beam(b, key, col, p0, p1, wy, wz, geo) {
    _d.subVectors(p1, p0); var len = _d.length(); _q.setFromUnitVectors(_X, _d.normalize()); _e.setFromQuaternion(_q);
    b.add(key, geo || K.box(len, wy, wz), col, [(p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2], [_e.x, _e.y, _e.z]);
  }
  /* make an indexed geometry face towards +y (sign 1) or -y on average: lathes used as dishes */
  function faceY(g, sign) {
    var n = g.attributes.normal, s = 0, i; for (i = 0; i < n.count; i++) s += n.getY(i);
    if (s * sign < 0) { var ix = g.index.array, t; for (i = 0; i < ix.length; i += 3) { t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    return g;
  }
  /* smooth the normals of a faceted solid: each corner takes the area-weighted normals of the faces that meet there within deg */
  function soft(g, deg) {
    var p = g.attributes.position.array, n = p.length / 9, fn = new Float32Array(n * 3), map = {}, i, q, k, cs = Math.cos((deg || 50) * PI / 180), out = new Float32Array(p.length);
    for (i = 0; i < n; i++) { var o = i * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2]; fn[i * 3] = ay * bz - az * by; fn[i * 3 + 1] = az * bx - ax * bz; fn[i * 3 + 2] = ax * by - ay * bx;
      for (q = 0; q < 3; q++) { k = Math.round(p[o + q * 3] * 2000) + '_' + Math.round(p[o + q * 3 + 1] * 2000) + '_' + Math.round(p[o + q * 3 + 2] * 2000); (map[k] = map[k] || []).push(i); } }
    for (i = 0; i < n; i++) { var fx = fn[i * 3], fy = fn[i * 3 + 1], fz = fn[i * 3 + 2], fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
      for (q = 0; q < 3; q++) { var o2 = i * 9 + q * 3, list = map[Math.round(p[o2] * 2000) + '_' + Math.round(p[o2 + 1] * 2000) + '_' + Math.round(p[o2 + 2] * 2000)], sx = 0, sy = 0, sz = 0;
        for (k = 0; k < list.length; k++) { var j = list[k] * 3, gx = fn[j], gy = fn[j + 1], gz = fn[j + 2], gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; if ((fx * gx + fy * gy + fz * gz) / (fl * gl) > cs) { sx += gx; sy += gy; sz += gz; } }
        var sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1; out[o2] = sx / sl; out[o2 + 1] = sy / sl; out[o2 + 2] = sz / sl; } }
    g.setAttribute('normal', new T.BufferAttribute(out, 3)); return g;
  }
  function sbox(w, h, d, r, seg) { var g = K.rbox(w, h, d, r, Math.min(seg || 1, 2)); return soft(g.index ? g.toNonIndexed() : g, 50); }
  function V(x, y, z) { return new T.Vector3(x, y, z); }
  function mirrorPair(fn) { fn(1); fn(-1); }

  /* ---------- lofted body ---------- */
  function Loft(spec) {
    var keys = [], prev = {}, self = this, n, i;
    spec.keys.forEach(function (k) { var o = { x: k.x }; FIELDS.forEach(function (f) { o[f] = k[f] != null ? k[f] : prev[f]; }); keys.push(o); prev = o; });
    this.keys = keys; this.spec = spec; this.cache = {}; this.sh = spec.sh == null ? 0.02 : spec.sh; this.si = spec.si == null ? 0.03 : spec.si; n = keys.length; this.m = {};
    FIELDS.forEach(function (f) { // monotone cubic tangents: smooth panels, no overshoot at steps
      var d = [], m = []; for (i = 0; i < n - 1; i++) d.push((keys[i + 1][f] - keys[i][f]) / (keys[i + 1].x - keys[i].x));
      m[0] = d[0]; m[n - 1] = d[n - 2];
      for (i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { var h0 = keys[i].x - keys[i - 1].x, h1 = keys[i + 1].x - keys[i].x, w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); } }
      self.m[f] = m;
    });
    this.holes = spec.holes || []; this.x0 = keys[0].x; this.x1 = keys[n - 1].x; this.bulge = spec.bulge || [0.02, 0.02];
  }
  Loft.prototype.sec = function (x) {
    var k = this.keys, n = k.length, m = this.m; if (x <= k[0].x) return k[0]; if (x >= k[n - 1].x) return k[n - 1];
    for (var i = 0; i < n - 2; i++) if (x < k[i + 1].x) break;
    var a = k[i], b = k[i + 1], h = b.x - a.x, t = (x - a.x) / h, t2 = t * t, t3 = t2 * t, o = {};
    FIELDS.forEach(function (f) { o[f] = (2 * t3 - 3 * t2 + 1) * a[f] + (t3 - 2 * t2 + t) * h * m[f][i] + (-2 * t3 + 3 * t2) * b[f] + (t3 - t2) * h * m[f][i + 1]; }); return o;
  };
  Loft.prototype.archY = function (x) { var a = this.spec.arches || [], y = -1e9; for (var i = 0; i < a.length; i++) { var dx = x - a[i].x, R = a[i].r; if (Math.abs(dx) < R) y = Math.max(y, a[i].y + Math.sqrt(R * R - dx * dx)); } return y; };
  /* half cross-section at x: H+1 points [y, z, tone, shade] from bottom centre, up the right side, to the roof centre */
  Loft.prototype.ring = function (x) {
    var key = Math.round(x * 20000), c = this.cache[key]; if (c) return c;
    var p = this.sec(x), ay = this.archY(x), af = c01((ay - p.yb) / 0.05), yb = Math.max(p.yb, ay), yl = Math.max(p.yl, yb + 0.05), o = [], k, a, s, f;
    var rb = Math.min(lerp(p.rb, 0.022, af), (yl - yb) * 0.9, p.wb * 0.9), ud = lerp(0.55, 0.3, af);
    o.push([yb, 0, 2, ud], [yb, p.wb - rb, 2, ud]);
    for (k = 1; k <= NB; k++) { a = k / NB * PI / 2; o.push([yb + rb - rb * Math.cos(a), p.wb - rb + rb * Math.sin(a), k <= NU ? 2 : 0, k <= NU ? ud : lerp(0.5, 0.74, (k - NU) / (NB - NU))]); }
    for (k = 1; k <= NS; k++) { s = k / NS; o.push([lerp(yb + rb, yl, s), p.wb + (p.w - p.wb) * (1 - (1 - s) * (1 - s)), 0, lerp(0.74, 1, c01(s / 0.6))]); }
    o.push([yl, p.w, 1, 1]);
    var g = c01(Math.abs(p.yt - yl) / 0.15), sh = this.sh * g, si = this.si * g;
    o.push([yl + sh, p.w - si, 1, 1]);
    var rt = Math.max(0.001, Math.min(p.rt, (p.yt - yl - sh) * 0.85, p.wt * 0.9)), ys = p.yt - rt, wt = Math.min(p.wt, p.w - si), fl = wt - rt;
    for (k = 1; k <= NG; k++) { f = GF[k]; o.push([lerp(yl + sh, ys, f), lerp(p.w - si, wt, f) + 0.012 * g * Math.sin(PI * f), 1, 1]); }
    for (k = 1; k <= NT; k++) { a = k / NT * PI / 2; o.push([ys + rt * Math.sin(a), fl + rt * Math.cos(a), 1, 1]); }
    for (k = 1; k <= NR; k++) { f = RF[k]; o.push([p.yt + p.cr * (1 - (1 - f) * (1 - f)), fl * (1 - f), 1, 1]); }
    return (this.cache[key] = o);
  };
  Loft.prototype.pt = function (x, u, out) {
    u = ((u % N) + N) % N; var r = this.ring(x), s = 1; if (u > H) { u = N - u; s = -1; }
    var i = Math.min(H - 1, Math.floor(u)), t = u - i, a = r[i], b = r[i + 1]; return out.set(x, lerp(a[0], b[0], t), s * lerp(a[1], b[1], t));
  };
  var _P = new T.Vector3(), _A = new T.Vector3(), _B = new T.Vector3(), _C = new T.Vector3(), _D = new T.Vector3(), _N = new T.Vector3();
  Loft.prototype.nrm = function (x, u, out) { this.pt(x + 0.012, u, _A).sub(this.pt(x - 0.012, u, _B)); this.pt(x, u + 0.07, _C).sub(this.pt(x, u - 0.07, _D)); return out.crossVectors(_A, _C).normalize(); };
  /* point on the skin pushed out by off */
  Loft.prototype.sp = function (x, u, off, out) { out = out || new T.Vector3(); this.nrm(x, u, _N); this.pt(x, u, out); return out.addScaledVector(_N, off || 0); };
  Loft.prototype.stations = function () {
    var k = this.keys, xs = [], i, s, x0 = this.x0, x1 = this.x1;
    for (i = 0; i < k.length - 1; i++) { var n = Math.max(2, Math.ceil((k[i + 1].x - k[i].x) / 0.075), Math.ceil(Math.abs(k[i + 1].yt - k[i].yt) / 0.1)); for (s = 0; s < n; s++) xs.push(lerp(k[i].x, k[i + 1].x, s / n)); }
    xs.push(x1);
    (this.spec.arches || []).forEach(function (a) { for (var q = 0; q <= 16; q++) xs.push(a.x + a.r * Math.cos(q / 16 * PI)); xs.push(a.x - a.r - 0.006, a.x + a.r + 0.006); });
    this.holes.forEach(function (h) { xs.push(h.x0, h.x1); });
    xs = xs.filter(function (v) { return v >= x0 && v <= x1; }).sort(function (a, b) { return a - b; });
    var out = [xs[0]]; for (i = 1; i < xs.length; i++) if (xs[i] - out[out.length - 1] > 0.0025) out.push(xs[i]); return out;
  };
  /* body → bag: painted skin, dark underside, inner shell, both end faces (outside and inside) */
  Loft.prototype.build = function (bag, o) {
    o = o || {}; var sp = this.spec, xs = this.stations(), n = xs.length, pos = [], col = [], icol = [], iP = [], iU = [], iI = [], i, j, r, p, c, q, self = this;
    var tones = [sp.colA, sp.colB == null ? sp.colA : sp.colB, sp.colU == null ? 0x1a1917 : sp.colU].map(function (h) { return new T.Color(h); });
    var cF = new T.Color(sp.colFloor == null ? 0x262321 : sp.colFloor), cD = new T.Color(sp.colCard == null ? 0x6f665a : sp.colCard), cH = new T.Color(sp.colHead == null ? 0xcfc8b8 : sp.colHead);
    function near(x) { var b = 0; for (var e = 1; e < n; e++) if (Math.abs(xs[e] - x) < Math.abs(xs[b] - x)) b = e; return b; }
    this.holes.forEach(function (h) { h.i0 = near(h.x0); h.i1 = near(h.x1); h.x0 = xs[h.i0]; h.x1 = xs[h.i1]; });
    function holed(i, j) { for (var e = 0; e < self.holes.length; e++) { var h = self.holes[e]; if (i >= h.i0 && i < h.i1 && j >= h.u0 && j < h.u1) return true; } return false; }
    for (i = 0; i < n; i++) { r = this.ring(xs[i]); for (j = 0; j < N; j++) { q = j <= H ? j : N - j; p = r[q]; pos.push(xs[i], p[0], (j <= H ? 1 : -1) * p[1]); c = tones[p[2]]; col.push(c.r * p[3], c.g * p[3], c.b * p[3]); c = q <= iR ? cF : q <= iB + 1 ? cD : cH; var sd = q <= iR ? 0.8 : lerp(0.75, 1, c01((q - iR) / 4)); icol.push(c.r * sd, c.g * sd, c.b * sd); } }
    for (i = 0; i < n - 1; i++) for (j = 0; j < N; j++) {
      if (holed(i, j)) continue; var a = i * N + j, b = i * N + (j + 1) % N, cc = (i + 1) * N + j, d = (i + 1) * N + (j + 1) % N, jf = j < H ? j : N - 1 - j;
      (jf <= NU ? iU : iP).push(a, cc, b, b, cc, d); if (!o.innerX || (xs[i] >= o.innerX[0] - 1e-4 && xs[i + 1] <= o.innerX[1] + 1e-4)) iI.push(a, b, cc, b, d, cc);
    }
    var all = new T.BufferGeometry(); all.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); all.setIndex(iP.concat(iU)); all.computeVertexNormals();
    var nor = all.attributes.normal, pa = all.attributes.position, ca = new T.Float32BufferAttribute(col, 3);
    function part(idx, P, Nn, C) { var g = new T.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', Nn); g.setAttribute('color', C); g.setIndex(idx); return g; }
    bag.add(o.paint || 'carpaint', part(iP, pa, nor, ca)); bag.add(o.under || 'rubber', part(iU, pa, nor, ca));
    var ip = new Float32Array(pos.length), inn = new Float32Array(pos.length); for (i = 0; i < pos.length; i++) { ip[i] = pos[i] - nor.array[i] * THICK; inn[i] = -nor.array[i]; }
    bag.add(o.inner || 'interior', part(iI, new T.BufferAttribute(ip, 3), new T.BufferAttribute(inn, 3), new T.Float32BufferAttribute(icol, 3)));
    for (var e = 0; e < 2; e++) { bag.add(o.paint || 'carpaint', this.face(e ? this.x1 : this.x0, e ? 1 : -1, this.bulge[e], null)); bag.add(o.inner || 'interior', this.face(e ? this.x1 - THICK : this.x0 + THICK, e ? -1 : 1, -this.bulge[e], cF)); }
    this.xs = xs;
  };
  /* a filled cross-section at x facing dir (+1 forward, -1 back): end faces and bulkheads. bulge pushes the middle out along dir */
  var TQ = [-1, -0.72, -0.38, 0, 0.38, 0.72, 1];
  Loft.prototype.face = function (x, dir, bulge, colr, ymax) {
    var r = this.ring(Math.max(this.x0, Math.min(this.x1, x))), pos = [], col = [], idx = [], j, q, y0 = r[0][0], y1 = r[H][0], sp = this.spec, c = new T.Color();
    var tones = [sp.colA, sp.colB == null ? sp.colA : sp.colB, sp.colU == null ? 0x1a1917 : sp.colU];
    for (j = 0; j <= H; j++) { var p = r[j], bj = bulge * Math.pow(Math.max(0, Math.sin(PI * c01((p[0] - y0) / Math.max(1e-4, y1 - y0)))), 0.6), y = ymax != null ? Math.min(p[0], ymax) : p[0];
      for (q = 0; q < 7; q++) { var t = TQ[q]; pos.push(x + dir * bj * (1 - t * t), y, t * p[1]); if (colr) c.copy(colr); else c.set(tones[p[2]]).multiplyScalar(p[3]); col.push(c.r, c.g, c.b); } }
    for (j = 0; j < H; j++) for (q = 0; q < 6; q++) { var a = j * 7 + q, b = a + 1, cc = a + 7, d = cc + 1; if (dir > 0) idx.push(a, cc, b, b, cc, d); else idx.push(a, b, cc, b, d, cc); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  /* x of the bulged end face (e 0 rear, 1 front) at height y, side z */
  Loft.prototype.capX = function (e, y, z) {
    var x = e ? this.x1 : this.x0, r = this.ring(x), y0 = r[0][0], y1 = r[H][0], Z = 0.01, j;
    for (j = 1; j < H; j++) if (r[j][0] <= y && r[j + 1][0] >= y) { Z = Math.max(Z, lerp(r[j][1], r[j + 1][1], c01((y - r[j][0]) / Math.max(1e-5, r[j + 1][0] - r[j][0])))); }
    var t = c01(Math.abs(z) / Z); return x + (e ? 1 : -1) * this.bulge[e] * Math.pow(Math.max(0, Math.sin(PI * c01((y - y0) / (y1 - y0)))), 0.6) * (1 - t * t);
  };
  /* a piece of the skin, pushed out a little: glass, trim. x0..x1 along the car, u0..u1 around it */
  Loft.prototype.patch = function (x0, x1, u0, u1, o) {
    o = o || {}; var nx = o.nx || Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.06)), nu = o.nu || Math.max(2, Math.ceil(Math.abs(u1 - u0) * 1.5)), off = o.off == null ? 0.008 : o.off, rd = o.round || 0;
    var pos = [], nor = [], idx = [], xm = (x0 + x1) / 2, um = (u0 + u1) / 2, hx = (x1 - x0) / 2, hu = (u1 - u0) / 2, i, j, fl = o.flip ? -1 : 1;
    for (i = 0; i <= nx; i++) for (j = 0; j <= nu; j++) {
      var a = i / nx * 2 - 1, b = j / nu * 2 - 1, x = xm + a * Math.sqrt(1 - rd * b * b / 2) * hx, u = um + b * Math.sqrt(1 - rd * a * a / 2) * hu;
      this.nrm(x, u, _N); this.pt(x, u, _P); pos.push(_P.x + _N.x * off, _P.y + _N.y * off, _P.z + _N.z * off); nor.push(_N.x * fl, _N.y * fl, _N.z * fl);
    }
    for (i = 0; i < nx; i++) for (j = 0; j < nu; j++) { var q = i * (nu + 1) + j, q2 = q + 1, q3 = q + nu + 1, q4 = q3 + 1; if (o.flip) idx.push(q, q2, q3, q2, q4, q3); else idx.push(q, q3, q2, q2, q3, q4); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  };
  /* rounded rectangle on the skin, as samples {x, u, nx, nu, sq} going round once */
  Loft.prototype.loop = function (x0, x1, u0, u1, rx, ru) {
    var out = [], i;
    function edge(ax, au, bx, bu, nx, nu) { var n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax) / 0.05, Math.abs(bu - au) / 0.5))); for (i = 0; i < n; i++) { var t = i / n; out.push({ x: lerp(ax, bx, t), u: lerp(au, bu, t), nx: nx, nu: nu, sq: null }); } }
    function corner(cx, cu, a0, qx, qu) { for (i = 0; i < 6; i++) { var a = a0 + i / 6 * PI / 2; out.push({ x: cx + Math.cos(a) * rx, u: cu + Math.sin(a) * ru, nx: Math.cos(a), nu: Math.sin(a), sq: [qx, qu, Math.sign(qx - (x0 + x1) / 2), Math.sign(qu - (u0 + u1) / 2)] }); } }
    edge(x0 + rx, u0, x1 - rx, u0, 0, -1); corner(x1 - rx, u0 + ru, -PI / 2, x1, u0); edge(x1, u0 + ru, x1, u1 - ru, 1, 0); corner(x1 - rx, u1 - ru, 0, x1, u1);
    edge(x1 - rx, u1, x0 + rx, u1, 0, 1); corner(x0 + rx, u1 - ru, PI / 2, x0, u1); edge(x0, u1 - ru, x0, u0 + ru, -1, 0); corner(x0 + rx, u0 + ru, PI, x0, u0);
    return out;
  };
  /* a band round a rounded rectangle on the skin: seals, seams, the body-colour corner fill of a window. a, b = inner and outer offset in metres (+ is outward) */
  Loft.prototype.frame = function (x0, x1, u0, u1, o) {
    o = o || {}; var L = this.loop(x0, x1, u0, u1, o.rx == null ? 0.05 : o.rx, o.ru == null ? 0.4 : o.ru), ku = o.ku || 0.12, kx = o.kx || 1, a = o.a == null ? -0.006 : o.a, b = o.b == null ? 0.006 : o.b, off = o.off == null ? 0.004 : o.off;
    var pos = [], nor = [], idx = [], n = L.length, i, s, xc0 = this.x0 + 0.002, xc1 = this.x1 - 0.002;
    for (i = 0; i < n; i++) {
      s = L[i]; var xi = s.x + s.nx * a / kx, ui = s.u + s.nu * a / ku, xo = s.x + s.nx * b / kx, uo = s.u + s.nu * b / ku;
      if (o.square && s.sq) { xo = s.sq[0] + s.sq[2] * b / kx; uo = s.sq[1] + s.sq[3] * b / ku; }
      xi = Math.max(xc0, Math.min(xc1, xi)); xo = Math.max(xc0, Math.min(xc1, xo));
      this.nrm(xi, ui, _N); this.pt(xi, ui, _P); pos.push(_P.x + _N.x * off, _P.y + _N.y * off, _P.z + _N.z * off); nor.push(_N.x, _N.y, _N.z);
      this.nrm(xo, uo, _N); this.pt(xo, uo, _P); pos.push(_P.x + _N.x * off, _P.y + _N.y * off, _P.z + _N.z * off); nor.push(_N.x, _N.y, _N.z);
    }
    // winding: make the first real triangle face the way the skin does
    var flip = false; for (i = 0; i < n; i++) { var k = (i + 1) % n; _A.set(pos[k * 6] - pos[i * 6], pos[k * 6 + 1] - pos[i * 6 + 1], pos[k * 6 + 2] - pos[i * 6 + 2]); _B.set(pos[i * 6 + 3] - pos[i * 6], pos[i * 6 + 4] - pos[i * 6 + 1], pos[i * 6 + 5] - pos[i * 6 + 2]); _C.crossVectors(_A, _B); if (_C.lengthSq() > 1e-10) { flip = _C.x * nor[i * 6] + _C.y * nor[i * 6 + 1] + _C.z * nor[i * 6 + 2] < 0; break; } }
    for (i = 0; i < n; i++) { var p0 = i * 2, p1 = p0 + 1, p2 = ((i + 1) % n) * 2, p3 = p2 + 1; if (flip) idx.push(p0, p1, p2, p2, p1, p3); else idx.push(p0, p2, p1, p2, p3, p1); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  };
  /* points along the skin at constant u */
  Loft.prototype.line = function (x0, x1, u, off, n) { var o = []; n = n || Math.max(4, Math.ceil(Math.abs(x1 - x0) / 0.08)); for (var i = 0; i <= n; i++) o.push(this.sp(lerp(x0, x1, i / n), u, off)); return o; };
  /* points along a wheel-arch edge */
  Loft.prototype.archPts = function (a, side, off, out) {
    var yb = this.sec(a.x).yb, t0 = Math.asin(Math.max(-0.9, Math.min(0.9, (yb - a.y) / a.r))) + 0.05, o = [], i, n = 22;
    for (i = 0; i <= n; i++) { var th = lerp(t0, PI - t0, i / n), x = a.x + Math.cos(th) * (a.r - 0.001), p = this.sp(x, side > 0 ? iR : N - iR, off); p.z += side * (out || 0); o.push(p); }
    return o;
  };

  /* ---------- body kit shared by the three ---------- */
  /* one window: opening is already cut (spec.holes); this adds the body-colour corner fill, the rubber seal and the glass */
  function glaze(L, b, h, o) {
    o = o || {}; var rx = o.rx == null ? 0.06 : o.rx, ru = o.ru == null ? 0.45 : o.ru, ku = o.ku || 0.14, kx = o.kx || 1, x0 = Math.min(h.x0, h.x1), x1 = Math.max(h.x0, h.x1);
    b.add('carpaint', L.frame(x0, x1, h.u0, h.u1, { rx: rx, ru: ru, ku: ku, kx: kx, a: -0.002, b: 0.014, off: 0.0035, square: true }), o.col);
    b.add(o.sealKey || 'rubber', L.frame(x0, x1, h.u0, h.u1, { rx: rx, ru: ru, ku: ku, kx: kx, a: -0.016, b: 0.004, off: 0.007 }), o.seal == null ? 0x0d0d0d : o.seal);
    if (o.trim != null) b.add('chrome', L.frame(x0, x1, h.u0, h.u1, { rx: rx, ru: ru, ku: ku, kx: kx, a: 0.004, b: 0.011, off: 0.008 }), o.trim);
    b.add('carglass', L.patch(x0, x1, h.u0, h.u1, { off: -0.006 }), o.glass == null ? 0x1c2a2c : o.glass);
  }
  function seam(L, b, key, x0, x1, u0, u1, o) { o = o || {}; b.add(key, L.frame(x0, x1, u0, u1, { rx: o.rx == null ? 0.04 : o.rx, ru: o.ru == null ? 0.4 : o.ru, ku: o.ku || 0.12, kx: o.kx || 1, a: -0.0035, b: 0.0035, off: 0.003 }), 0x070707); }
  function seamLine(L, b, key, x, u0, u1) { b.add(key, L.patch(x - 0.0035, x + 0.0035, u0, u1, { off: 0.003, nx: 1, nu: Math.ceil(Math.abs(u1 - u0) * 2) }), 0x070707); }
  /* round lamp facing along x (dir +1 front, -1 rear): chrome bezel + reflector bowl, emissive core, clear lens */
  function roundLamp(b, x, y, z, r, dir, o) {
    o = o || {}; var ry = dir > 0 ? 0 : PI;
    b.push([x, y, z], [0, ry, 0]);
    b.add(o.bezelKey || 'chrome', K.tor(r, r * 0.14, 6, 24), o.bezel == null ? 0xE8E8E8 : o.bezel, [0, 0, 0], [0, PI / 2, 0]);
    var pts = [], i; for (i = 0; i <= 8; i++) { var t = i / 8; pts.push([Math.max(0.001, r * 0.96 * t), -r * 0.42 * (1 - t * t)]); }
    var bowl = faceY(K.lathe(pts, 24), 1);
    b.add('chrome', bowl, o.bowl == null ? 0xDADADA : o.bowl, [0, 0, 0], [0, 0, -PI / 2]);
    b.add('glow', K.sph(r * (o.core || 0.36), 12, 8), o.glow == null ? 0xFFF1CF : o.glow, [-r * 0.2, 0, 0]);
    b.add('lamp', K.sph(r * 0.95, 16, 8), o.lens == null ? 0xF2F6F8 : o.lens, [-r * 0.06, 0, 0], null, [0.36, 1, 1]);
    b.pop();
  }
  /* box lamp with a ribbed lens (tail lamps, indicators) */
  function boxLamp(b, x, y, z, w, h, dir, glow, lens, ribs) {
    b.add('chrome', sbox(0.02, h + 0.02, w + 0.02, 0.008), 0xDCDCDC, [x - dir * 0.006, y, z]);
    b.add('glow', sbox(0.02, h, w, 0.008), glow, [x, y, z]);
    for (var i = 0; i < ribs; i++) b.add('lamp', K.box(0.012, h / ribs * 0.72, w * 0.94), lens, [x + dir * 0.008, y - h / 2 + (i + 0.5) * h / ribs, z]);
  }
  /* number plate: frame, blank plate, the letters MC made of strokes. Faces along x (dir) */
  function plate(b, x, y, z, dir, colr, key) {
    b.push([x, y, z], [0, dir > 0 ? 0 : PI, 0]);
    b.add(key, sbox(0.014, 0.115, 0.335, 0.006), 0x0b0b0b); b.add(key, K.box(0.006, 0.092, 0.31), colr, [0.0065, 0, 0]);
    var c = 0x101010, t = 0.008, x1 = 0.0105, st = function (y0, z0, y1, z1) { var dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dy * dy + dz * dz); b.add(key, K.box(0.003, len + t, t), c, [x1, (y0 + y1) / 2, (z0 + z1) / 2], [Math.atan2(dz, dy), 0, 0]); };
    // seen from the front, text reads left to right = +z to -z … M
    st(-0.026, 0.062, 0.026, 0.062); st(0.026, 0.062, -0.004, 0.04); st(-0.004, 0.04, 0.026, 0.018); st(0.026, 0.018, -0.026, 0.018);
    // C
    st(0.026, -0.022, -0.026, -0.022); st(0.026, -0.022, 0.026, -0.058); st(-0.026, -0.022, -0.026, -0.058);
    b.pop();
  }
  function mirror(b, x, y, z, s, o) { // door mirror: stalk, shell, reflecting face looking back
    o = o || {}; var r = o.r || 0.07, key = o.key || 'chrome', col = o.col == null ? 0xE6E6E6 : o.col;
    beam(b, key, col, V(x, y - 0.05, z - s * 0.1), V(x, y, z), 0.016, 0.016);
    if (o.square) { b.add(key, sbox(0.07, r * 1.5, r * 2.1, 0.025), col, [x, y, z + s * r]); b.add('chrome', sbox(0.008, r * 1.25, r * 1.8, 0.003), 0xF0F4F6, [x - 0.036, y, z + s * r]); }
    else { b.add(key, K.sph(r, 16, 10), col, [x + 0.012, y, z + s * r * 0.6], null, [0.5, 1, 1]); b.add('chrome', K.cyl(r * 0.9, r * 0.9, 0.006, 20), 0xF0F4F6, [x - 0.012, y, z + s * r * 0.6], [0, 0, PI / 2]); }
  }
  function seat(b, x, y, z, o) { // cushion top at y; faces +x
    o = o || {}; var w = o.w || 0.46, col = o.col == null ? 0x8a7355 : o.col, hb = o.hb || 0.56, d = o.d || 0.46, c2 = K.mix(col, 0x000000, 0.25);
    var cu = sbox(d, 0.13, w, 0.045, 1); K.shade(cu, 0.7, 1); b.add('interior', cu, col, [x, y - 0.065, z]);
    var bk = sbox(0.12, hb, w, 0.05, 1); K.shade(bk, 0.72, 1); b.add('interior', bk, col, [x - d / 2 - 0.01, y + hb / 2 - 0.05, z], [0, 0, 0.16]);
    for (var i = -1; i <= 1; i++) if (i) b.add('interior', K.box(0.008, hb * 0.8, 0.012), c2, [x - d / 2 + 0.053, y + hb / 2 - 0.04, z + i * w * 0.2], [0, 0, 0.16]); // piping
    if (o.head !== false) { var hx = x - d / 2 - 0.01 - Math.sin(0.16) * (hb / 2 + 0.11); b.add('interior', sbox(0.1, 0.16, w * 0.52, 0.04, 1), col, [hx, y + hb + 0.07, z], [0, 0, 0.16]); mirrorPair(function (s) { b.add('chrome', K.cyl(0.007, 0.007, 0.1, 6), 0xCFCFCF, [hx + 0.012, y + hb - 0.02, z + s * w * 0.13], [0, 0, 0.16]); }); }
  }
  function steering(b, x, y, z, r, tilt, o) { // rim centre at x,y,z; tilt = lean back from vertical
    o = o || {}; b.push([x, y, z], [0, 0, -tilt]);
    b.add('interior', K.tor(r, r * 0.085, 8, 28), o.rim == null ? 0x161514 : o.rim, null, [0, PI / 2, 0]);
    for (var i = 0; i < 3; i++) { var a = PI / 2 + i * PI * 2 / 3; b.add(o.spokeKey || 'interior', K.box(0.012, r * 0.95, 0.022), o.spoke == null ? 0x1c1b1a : o.spoke, [0, Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5], [a - PI / 2, 0, 0]); }
    b.add(o.spokeKey || 'interior', K.cyl(r * 0.24, r * 0.24, 0.03, 14), o.hub == null ? 0x1c1b1a : o.hub, [0.005, 0, 0], [0, 0, PI / 2]);
    b.add('interior', K.cyl(0.02, 0.02, 0.42, 8), 0x1a1918, [0.21, 0, 0], [0, 0, PI / 2]);
    b.pop();
  }
  function wiper(L, b, key, xa, ua, xb, ub) { var p0 = L.sp(xa, ua, 0.022), p1 = L.sp(xb, ub, 0.016); b.add(key, K.cyl(0.014, 0.014, 0.02, 8), 0x101010, [p0.x, p0.y, p0.z]); beam(b, key, 0x101010, p0, p1, 0.008, 0.012); beam(b, key, 0x0a0a0a, L.sp(lerp(xa, xb, 0.3), lerp(ua, ub, 0.3), 0.009), L.sp(xb + (xb - xa) * 0.05, ub + (ub - ua) * 0.05, 0.009), 0.01, 0.006); }

  /* ---------- wheels: one mesh each. uv picks a band of the wheel atlas (real-car.js): tyre uses real uv, the rest one point per band ---------- */
  var UVM = [0.5, 0.583], UVP = [0.5, 0.75], UVD = [0.5, 0.917], _Y = new T.Vector3(0, 1, 0);
  function wheelGeo(parts) {
    var out = K.merge(parts), n = out.attributes.position.count, uv = new Float32Array(n * 2), o = 0, i;
    parts.forEach(function (p) { var g = p.g.index ? p.g.toNonIndexed() : p.g, c = g.attributes.position.count, a = p.keep ? g.attributes.uv.array : null; for (i = 0; i < c; i++) { uv[(o + i) * 2] = a ? a[i * 2] : p.uv[0]; uv[(o + i) * 2 + 1] = a ? a[i * 2 + 1] : p.uv[1]; } o += c; if (g !== p.g) g.dispose(); });
    out.setAttribute('uv', new T.BufferAttribute(uv, 2)); return out;
  }
  function wheel(R, w, st) {
    var parts = [], hw = w / 2, Rr = R * st.rimR, s = R - Rr, i, a, SEG = 40;
    function add(uv, g, c, pos, rot, scl) { parts.push({ g: g, c: c, m: K.mx(pos, rot, scl), uv: uv }); }
    function rod(uv, c, p0, p1, r) { _d.subVectors(p1, p0); var len = _d.length(), m = new T.Matrix4(); _q.setFromUnitVectors(_Y, _d.normalize()); m.compose(p0.clone().add(p1).multiplyScalar(0.5), _q, new T.Vector3(1, 1, 1)); parts.push({ g: K.cyl(r, r, len, 4, true), c: c, m: m, uv: uv }); }
    // tyre: profile across the section, bead → sidewall bulge → shoulder → tread → shoulder → sidewall → bead
    var prof = [[Rr, -0.80], [Rr + 0.25 * s, -0.98], [Rr + 0.55 * s, -1.05], [Rr + 0.84 * s, -0.97], [R - 0.014, -0.80], [R - 0.004, -0.55], [R, -0.28], [R, 0], [R, 0.28], [R - 0.004, 0.55], [R - 0.014, 0.80], [Rr + 0.84 * s, 0.97], [Rr + 0.55 * s, 1.05], [Rr + 0.25 * s, 0.98], [Rr, 0.80]];
    var ts = [], cols = [], TY = new T.Color(0x1d1d1d), WW = new T.Color(0xEDE7D6), tA = 11.76 / 14, tB = 12.5 / 14;
    for (i = 0; i <= 14; i++) { ts.push(i / 14); cols.push(st.white && i === 12 ? WW : TY); }
    if (st.white) { ts.push(tA, tA + 0.0015, tB, tB + 0.0015); cols.push(TY, WW, WW, TY); }
    var order = ts.map(function (t, k) { return k; }).sort(function (p, q) { return ts[p] - ts[q]; }), pts = [];
    order.forEach(function (k) { var t = ts[k] * 14, j = Math.min(13, Math.floor(t)), f = t - j; pts.push(new T.Vector2(lerp(prof[j][0], prof[j + 1][0], f), lerp(prof[j][1], prof[j + 1][1], f) * hw)); });
    var tg = new T.LatheGeometry(pts, SEG), np = pts.length, uvA = tg.attributes.uv, ca = new Float32Array(tg.attributes.position.count * 3), reps = Math.round(2 * PI * R / (st.pitch || 0.07));
    for (i = 0; i <= SEG; i++) for (a = 0; a < np; a++) { var vi = i * np + a, k = order[a]; uvA.setXY(vi, i / SEG * reps, 0.004 + ts[k] * 0.488); ca[vi * 3] = cols[k].r; ca[vi * 3 + 1] = cols[k].g; ca[vi * 3 + 2] = cols[k].b; }
    tg.setAttribute('color', new T.BufferAttribute(ca, 3)); tg.rotateX(PI / 2);
    parts.push({ g: tg, c: null, m: new T.Matrix4(), keep: true });
    // rim lip, barrel, back plate, axle stub
    add(st.lipBand || UVM, K.tor(Rr + 0.003, 0.011, 6, 36), st.lip == null ? 0xE4E4E4 : st.lip, [0, 0, hw * 0.80]);
    add(st.barrelBand || UVD, K.cyl(Rr - 0.003, Rr - 0.003, hw * 1.5, 36, true), st.barrel == null ? 0x2a2a2a : st.barrel, [0, 0, hw * 0.05], [PI / 2, 0, 0]);
    add(UVD, K.cyl(Rr + 0.004, Rr + 0.004, 0.012, 28), 0x0b0b0b, [0, 0, -hw * 0.72], [PI / 2, 0, 0]);
    var f;
    if (st.kind === 'cap') { // painted steel wheel, slots, chrome dog-dish hubcap and trim ring
      add(UVP, K.lathe([[0.001, 0.62 * hw], [Rr * 0.52, 0.62 * hw], [Rr * 0.62, 0.44 * hw], [Rr * 0.8, 0.42 * hw], [Rr * 0.88, 0.58 * hw], [Rr - 0.003, 0.78 * hw]], 32), st.rim, null, [PI / 2, 0, 0]);
      for (i = 0; i < 12; i++) { a = i / 12 * PI * 2; add(UVD, K.cyl(0.013, 0.013, 0.004, 8), 0x050505, [Math.cos(a) * Rr * 0.71, Math.sin(a) * Rr * 0.71, 0.43 * hw + 0.003], [PI / 2, 0, 0], [1, 1, 1.9]); }
      add(UVM, K.lathe([[0.001, 1.0 * hw], [Rr * 0.14, 0.99 * hw], [Rr * 0.3, 0.93 * hw], [Rr * 0.42, 0.82 * hw], [Rr * 0.49, 0.7 * hw], [Rr * 0.52, 0.62 * hw]], 32), 0xECECEC, null, [PI / 2, 0, 0]);
      add(UVM, K.tor(Rr * 0.93, 0.008, 5, 32), 0xE4E4E4, [0, 0, 0.7 * hw]);
    } else if (st.kind === 'alloy') { // five twin spokes, hub with nuts, brake disc behind
      f = hw * 0.5;
      add(UVM, K.cyl(Rr * 0.8, Rr * 0.8, 0.022, 24), 0x8c8e90, [0, 0, hw * 0.02], [PI / 2, 0, 0]); add(UVD, K.cyl(Rr * 0.34, Rr * 0.34, 0.05, 20), 0x1c1c1c, [0, 0, hw * 0.12], [PI / 2, 0, 0]);
      for (i = 0; i < 5; i++) { a = i / 5 * PI * 2 + PI / 2; for (var q = -1; q <= 1; q += 2) { var a2 = a + q * 0.17, sg = sbox(Rr * 0.84, 0.036, 0.034, 0.012, 1); add(UVM, sg, st.rim, [Math.cos(a2) * Rr * 0.55, Math.sin(a2) * Rr * 0.55, f + 0.01], [0, 0, a2 - q * 0.13]); }
        add(UVM, K.cyl(0.013, 0.013, 0.03, 6), 0x9a9a9a, [Math.cos(a) * 0.075, Math.sin(a) * 0.075, f + 0.03], [PI / 2, 0, 0]); }
      add(UVM, K.cyl(0.105, 0.115, 0.05, 24), st.rim, [0, 0, f + 0.012], [PI / 2, 0, 0]); add(UVD, K.cyl(0.04, 0.045, 0.02, 16), 0x151515, [0, 0, f + 0.045], [PI / 2, 0, 0]);
      add(UVM, K.tor(Rr - 0.012, 0.016, 5, 28), st.rim, [0, 0, hw * 0.72]);
    } else { // wire wheel: two laced spoke layers, chrome hub, knock-off spinner, brake disc behind
      add(UVM, K.cyl(Rr * 0.7, Rr * 0.7, 0.016, 32), 0x7a7c7e, [0, 0, -hw * 0.25], [PI / 2, 0, 0]);
      for (i = 0; i < 24; i++) { a = i / 24 * PI * 2; var tw = (i % 2 ? 0.42 : -0.42);
        rod(UVM, 0xF0F0F0, V(Math.cos(a) * 0.05, Math.sin(a) * 0.05, hw * 0.92), V(Math.cos(a + tw) * (Rr - 0.008), Math.sin(a + tw) * (Rr - 0.008), hw * 0.3), 0.0045);
        rod(UVM, 0xD8D8D8, V(Math.cos(a + 0.13) * 0.06, Math.sin(a + 0.13) * 0.06, hw * 0.1), V(Math.cos(a + 0.13 - tw) * (Rr - 0.008), Math.sin(a + 0.13 - tw) * (Rr - 0.008), hw * 0.55), 0.0045); }
      add(UVM, K.cyl(0.05, 0.062, hw * 0.9, 18), 0xE8E8E8, [0, 0, hw * 0.5], [PI / 2, 0, 0]); add(UVM, K.sph(0.05, 14, 10), 0xF2F2F2, [0, 0, hw * 0.96], null, [1, 1, 0.7]);
      add(UVM, sbox(0.19, 0.03, 0.018, 0.008), 0xF2F2F2, [0, 0, hw * 1.02]);
    }
    var m = new T.Mesh(wheelGeo(parts), mat('wheel')); m.userData.mat = 'wheel'; m.castShadow = true; m.receiveShadow = true; return m;
  }
  function mount(g, R, w, xf, xr, zc, st) {
    var proto = wheel(R, w, st), wheels = [], steer = [], cal = null;
    if (st.caliper != null) cal = K.merge([{ g: sbox(0.15, 0.07, 0.05, 0.012, 1), c: st.caliper }]);
    [[xf, zc, 1], [xf, -zc, 1], [xr, zc, 0], [xr, -zc, 0]].forEach(function (q, i) {
      var piv = new T.Group(), spin = new T.Group(), m = i ? proto.clone() : proto; piv.position.set(q[0], R, q[1]); if (q[1] < 0) m.rotation.y = PI;
      spin.add(m); piv.add(spin); g.add(piv); wheels.push(spin); if (q[2]) steer.push(piv);
      if (cal && q[2]) { var c = new T.Mesh(cal, mat('plastic')), s = q[1] < 0 ? -1 : 1; c.position.set(-R * st.rimR * 0.5, R * st.rimR * 0.36, s * w * 0.03); c.rotation.z = -0.95; c.userData.mat = 'plastic'; c.castShadow = false; piv.add(c); }
    });
    g.userData.wheels = wheels; g.userData.steer = steer; g.userData.R = R; g.userData.base = xf - xr; g.userData.wheelProto = proto;
  }
  function axles(b, key, R, W, xs) { xs.forEach(function (x) { b.add(key, K.cyl(0.035, 0.035, (W - 0.12) * 2, 8), 0x141414, [x, R, 0], [PI / 2, 0, 0]); }); }
  function finish(b, R, w, xf, xr, zc, st) { var g = new T.Group(); bake(b, g); mount(g, R, w, xf, xr, zc, st); return g; }
  /* blade bumper wrapping the corners; dir +1 front, -1 rear */
  function bumper(b, key, col, xe, y, zw, dir, r, sy, lo) {
    var pts = [V(xe - dir * 0.13, y, -zw - 0.035), V(xe - dir * 0.02, y, -zw - 0.01), V(xe + dir * 0.055, y, -zw + 0.1), V(xe + dir * 0.078, y, -zw * 0.5), V(xe + dir * 0.085, y, 0), V(xe + dir * 0.078, y, zw * 0.5), V(xe + dir * 0.055, y, zw - 0.1), V(xe - dir * 0.02, y, zw + 0.01), V(xe - dir * 0.13, y, zw + 0.035)];
    var g = tube(pts, r, 8, false, 28); g.translate(0, -y, 0); g.scale(1, sy, 1); g.translate(0, y, 0); K.shade(g, lo == null ? 0.62 : lo, 1); b.add(key, g, col);
    mirrorPair(function (s) { b.add(key, K.sph(r, 10, 8), col, [xe - dir * 0.13, y, s * (zw + 0.035)], null, [1, sy, 1]); });
  }
  function archLips(L, b, key, col, r, out) { (L.spec.arches || []).forEach(function (a) { mirrorPair(function (s) { b.add(key, tube(L.archPts(a, s, 0.004, out), r, 5, false, 26), col); }); }); }

  /* ---------- camper van ---------- */
  function buildVan() {
    var W = 0.70, R = 0.342, ra = 0.395, XF = 0.985, XR = -0.985, YEL = 0xFFB300, CRM = 0xF4EDD9, CH = 0xE8E8E8, SEAT = 0xB4875A, DY = -0.195, i;
    var win = [[0.54, 1.12], [-0.06, 0.42], [-0.66, -0.18], [-1.26, -0.78]], side = [], ws, rw;
    win.forEach(function (q) { side.push({ x0: q[0], x1: q[1], u0: WIN0, u1: WIN1 }, { x0: q[0], x1: q[1], u0: N - WIN1, u1: N - WIN0 }); });
    ws = [{ x0: 1.268, x1: 1.445, u0: iA, u1: H - 1 }, { x0: 1.268, x1: 1.445, u0: H + 1, u1: N - iA }]; rw = { x0: -1.50, x1: -1.35, u0: iA + 1, u1: N - iA - 1 };
    var L = new Loft({ colA: YEL, colB: CRM, colCard: 0x9a8f7c, colHead: 0xe2dccd, bulge: [0.03, 0.035], holes: side.concat(ws, [rw]), arches: [{ x: XF, y: R, r: ra }, { x: XR, y: R, r: ra }], keys: [
      { x: -1.58, w: 0.58, wb: 0.52, yb: 0.40, yl: 0.92, yt: 0.97, wt: 0.50, rt: 0.04, rb: 0.08, cr: 0.01 },
      { x: -1.53, w: 0.655, wb: 0.60, yb: 0.33, yl: 0.93, yt: 1.20, wt: 0.56, rt: 0.10 },
      { x: -1.40, w: 0.695, wb: 0.645, yb: 0.28, yl: 0.93, yt: 1.58, wt: 0.585, rt: 0.20 },
      { x: -1.18, w: 0.70, wb: 0.65, yb: 0.27, yl: 0.93, yt: 1.705, wt: 0.60, rt: 0.22, rb: 0.08, cr: 0.03 },
      { x: -0.6, yt: 1.725 }, { x: 0.6, yt: 1.725 }, { x: 1.0, yt: 1.70, rt: 0.20 },
      { x: 1.16, yt: 1.63, rt: 0.15 }, { x: 1.24, yt: 1.52, rt: 0.11 },
      { x: 1.47, yt: 1.02, w: 0.69, rt: 0.07 },
      { x: 1.53, yt: 0.97, w: 0.66, wb: 0.61, yb: 0.31, yl: 0.925, wt: 0.585, rt: 0.05 },
      { x: 1.58, w: 0.59, wb: 0.53, yb: 0.40, yl: 0.91, yt: 0.94, wt: 0.54, rt: 0.04, cr: 0.01 }] });
    var b = new K.Bag(); L.build(b);
    side.forEach(function (h) { glaze(L, b, h, { col: CRM, rx: 0.07, ru: 0.5, ku: 0.19 }); });
    ws.forEach(function (h) { glaze(L, b, h, { col: CRM, rx: 0.026, ru: 0.5, ku: 0.11, kx: 2.4 }); });
    glaze(L, b, rw, { col: CRM, rx: 0.022, ru: 0.5, ku: 0.09, kx: 3.0 });
    // trim: chrome belt line, roof gutter, arch lips
    mirrorPair(function (s) { var u = function (v) { return s > 0 ? v : N - v; };
      b.add('chrome', tube(L.line(-1.50, 1.50, u(iB - 0.12), 0.004, 40), 0.007, 5, false, 60), CH);
      b.add('carpaint', tube(L.line(-1.30, 1.12, u(iG + 1.8), 0.004, 30), 0.009, 5, false, 44), CRM);
      // shut lines: cab door, and the side doors on the right
      seam(L, b, 'rubber', 0.47, 1.17, u(iR + 0.7), u(iG + 0.7), { rx: 0.05, ru: 0.5 });
      if (s > 0) { seam(L, b, 'rubber', -0.72, 0.44, u(iR + 0.7), u(iG + 0.7), { rx: 0.05, ru: 0.5 }); seamLine(L, b, 'rubber', -0.12, u(iR + 0.7), u(iG + 0.7)); }
      var hp = [L.sp(0.56, u(iB - 1.5), 0.014)]; if (s > 0) hp.push(L.sp(-0.19, u(iB - 1.5), 0.014), L.sp(-0.05, u(iB - 1.5), 0.014));
      hp.forEach(function (p) { b.add('chrome', sbox(0.11, 0.024, 0.022, 0.009), CH, [p.x, p.y, p.z]); b.add('chrome', K.cyl(0.016, 0.016, 0.012, 10), CH, [p.x - 0.03, p.y - 0.045, p.z - s * 0.008], [PI / 2, 0, 0]); });
      mirror(b, 1.21, 1.13, s * 0.75, s, { r: 0.068 });
      // lamps
      var hx = L.capX(1, 0.74, 0.43); roundLamp(b, hx + 0.012, 0.74, s * 0.43, 0.098, 1);
      b.add('chrome', K.sph(0.034, 10, 8), CH, [L.capX(1, 0.9, 0.5) - 0.002, 0.9, s * 0.5], null, [0.7, 0.8, 1.3]); b.add('glow', K.sph(0.027, 10, 8), 0xFF9A1E, [L.capX(1, 0.9, 0.5) + 0.01, 0.9, s * 0.5], null, [0.6, 0.8, 1.3]);
      var tx = L.capX(0, 0.72, 0.47); boxLamp(b, tx - 0.012, 0.72, s * 0.47, 0.075, 0.15, -1, 0xE02A1C, 0xD82418, 5); b.add('glow', K.sph(0.022, 8, 6), 0xFFA838, [tx - 0.014, 0.83, s * 0.47], null, [0.5, 1, 1]);
      // overriders, mud flaps
      b.add('carpaint', K.cap(0.026, 0.11, 8), CRM, [1.672, 0.415, s * 0.36]); b.add('carpaint', K.cap(0.026, 0.11, 8), CRM, [-1.672, 0.415, s * 0.36]);
      b.add('rubber', K.box(0.012, 0.15, 0.2), 0x0c0c0c, [XR - ra - 0.012, 0.25, s * 0.58]);
    });
    archLips(L, b, 'carpaint', YEL, 0.013, 0.002);
    // nose: cream V with a chrome edge, round badge, plate
    var vp = [], vi = [], NZ = 32, e = [], j;
    for (i = 0; i <= NZ; i++) { var z = lerp(-0.553, 0.553, i / NZ), yv = 0.43 + 0.83 * Math.sqrt(z * z + 0.0025); e.push(V(L.capX(1, yv, z) + 0.008, yv, z)); for (j = 0; j <= 4; j++) { var y = lerp(yv, 0.906, j / 4); vp.push(L.capX(1, y, z) + 0.0045, y, z); } }
    for (i = 0; i < NZ; i++) for (j = 0; j < 4; j++) { var a = i * 5 + j, c = a + 5; vi.push(a, a + 1, c, a + 1, c + 1, c); }
    var vg = new T.BufferGeometry(); vg.setAttribute('position', new T.Float32BufferAttribute(vp, 3)); vg.setIndex(vi); vg.computeVertexNormals(); b.add('carpaint', vg, CRM); b.add('chrome', tube(e, 0.005, 4, false, 48), CH);
    var bx = L.capX(1, 0.80, 0); b.add('chrome', K.cyl(0.085, 0.085, 0.016, 28), CH, [bx + 0.008, 0.80, 0], [0, 0, -PI / 2]); b.add('carpaint', K.cyl(0.064, 0.064, 0.02, 28), YEL, [bx + 0.01, 0.80, 0], [0, 0, -PI / 2]);
    bumper(b, 'carpaint', CRM, 1.58, 0.41, 0.655, 1, 0.03, 1.9); bumper(b, 'carpaint', CRM, -1.58, 0.41, 0.655, -1, 0.03, 1.9);
    plate(b, 1.703, 0.41, 0, 1, 0xF4F1E6, 'rubber'); plate(b, L.capX(0, 0.47, 0) - 0.008, 0.47, 0, -1, 0xF4F1E6, 'rubber');
    wiper(L, b, 'rubber', 1.452, H - 1.0, 1.39, H - 3.3); wiper(L, b, 'rubber', 1.452, H + 3.0, 1.39, H + 0.7);
    // tail: engine lid outline, louvres, exhaust, fuel cap, antenna
    var lid = [], lz = 0.36, ly0 = 0.50, ly1 = 0.86, lc = 0.05; [[ly0, -lz + lc], [ly0, lz - lc], [ly0 + lc, lz], [ly1 - lc, lz], [ly1, lz - lc], [ly1, -lz + lc], [ly1 - lc, -lz], [ly0 + lc, -lz]].forEach(function (q) { lid.push(V(L.capX(0, q[0], q[1]) - 0.003, q[0], q[1])); });
    b.add('rubber', tube(lid, 0.004, 4, true, 48), 0x070707);
    for (i = 0; i < 6; i++) mirrorPair(function (s) { b.add('rubber', sbox(0.012, 0.012, 0.15, 0.004), 0x080808, [L.capX(0, 0.62 + i * 0.026, 0.14) - 0.003, 0.62 + i * 0.026, s * 0.14]); });
    b.add('chrome', K.cyl(0.012, 0.012, 0.05, 8), CH, [L.capX(0, 0.56, 0) - 0.01, 0.56, 0], [0, 0, PI / 2]);
    b.add('chrome', K.cyl(0.024, 0.024, 0.16, 12, true), 0xCFCFCF, [-1.63, 0.265, -0.33], [0, 0, PI / 2]); b.add('rubber', K.cyl(0.02, 0.02, 0.15, 10), 0x050505, [-1.628, 0.265, -0.33], [0, 0, PI / 2]);
    var fp = L.sp(-1.36, iB - 1.6, 0.004); b.add('carpaint', K.cyl(0.05, 0.05, 0.008, 20), YEL, [fp.x, fp.y, fp.z], [PI / 2, 0, 0]); b.add('rubber', K.tor(0.052, 0.003, 4, 24), 0x070707, [fp.x, fp.y, fp.z + 0.002]);
    b.add('chrome', K.cyl(0.004, 0.006, 0.62, 5), 0xCFCFCF, [1.36, 1.28, -0.655], [0, 0, 0.12]); b.add('rubber', K.cyl(0.012, 0.014, 0.03, 8), 0x101010, [1.325, 0.98, -0.655]);
    // roof rack and luggage
    b.push([0, DY, 0]);
    mirrorPair(function (s) { b.add('chrome', K.cap(0.015, 1.86, 8), CH, [-0.14, 2.03, s * 0.43], [0, 0, PI / 2]); [-1.0, -0.14, 0.72].forEach(function (x) { b.add('chrome', K.cyl(0.012, 0.012, 0.11, 6), CH, [x, 1.975, s * 0.43]); }); });
    [-1.02, -0.58, -0.14, 0.3, 0.74].forEach(function (x) { b.add('chrome', K.cap(0.012, 0.86, 6), CH, [x, 2.03, 0], [PI / 2, 0, 0]); });
    var lug = function (g, col, pos, rot) { K.shade(g, 0.7, 1); b.add('interior', g, col, pos, rot); };
    lug(sbox(0.66, 0.2, 0.44, 0.04, 3), 0xB8763A, [-0.62, 2.15, -0.14]); b.add('interior', K.box(0.035, 0.206, 0.446), 0x4a2f1c, [-0.8, 2.15, -0.14]); b.add('interior', K.box(0.035, 0.206, 0.446), 0x4a2f1c, [-0.44, 2.15, -0.14]); b.add('chrome', sbox(0.1, 0.016, 0.02, 0.006), CH, [-0.62, 2.2, 0.085]);
    lug(sbox(0.5, 0.27, 0.5, 0.05, 3), 0x1F8A84, [0.04, 2.185, 0.1]); b.add('chrome', sbox(0.12, 0.02, 0.03, 0.008), CH, [0.04, 2.33, 0.1]);
    lug(K.cyl(0.1, 0.1, 0.72, 20), 0xD8402A, [0.52, 2.15, 0], [PI / 2, 0, 0]); b.add('interior', K.cyl(0.103, 0.103, 0.04, 20), 0xF2E9D2, [0.52, 2.15, 0.2], [PI / 2, 0, 0]); b.add('interior', K.cyl(0.103, 0.103, 0.04, 20), 0xF2E9D2, [0.52, 2.15, -0.2], [PI / 2, 0, 0]);
    lug(sbox(0.3, 0.2, 0.3, 0.02, 2), 0x9a6a3c, [-0.7, 2.15, 0.25]);
    b.pop();
    // cabin
    mirrorPair(function (s) { seat(b, 0.80, 0.90, s * 0.31, { w: 0.52, hb: 0.5, d: 0.4, col: SEAT }); });
    b.add('interior', K.box(0.46, 0.06, 1.2), 0x3a342c, [0.80, 0.765, 0]); b.add('interior', K.box(0.03, 0.62, 1.24), 0x9a8f7c, [0.52, 0.66, 0]);
    seat(b, -0.34, 0.63, 0, { w: 1.12, hb: 0.48, d: 0.42, col: SEAT, head: false }); b.add('interior', K.box(0.38, 0.2, 1.1), 0x3a342c, [-0.34, 0.41, 0]);
    var cab = sbox(0.44, 0.5, 0.3, 0.02, 1); K.shade(cab, 0.7, 1); b.add('interior', cab, 0xB98A55, [0.2, 0.55, -0.46]); b.add('interior', K.box(0.46, 0.02, 0.32), 0xE9E2CF, [0.2, 0.81, -0.46]);
    b.add('interior', K.box(0.92, 0.05, 1.28), 0x8c8372, [-1.07, 0.9, 0]);
    var dash = sbox(0.15, 0.2, 1.22, 0.05, 3); K.shade(dash, 0.7, 1); b.add('interior', dash, 0xE9E2CF, [1.40, 0.92, 0]);
    b.add('interior', K.cyl(0.07, 0.07, 0.03, 20), 0x151515, [1.325, 0.95, 0.31], [0, 0, PI / 2]); b.add('chrome', K.tor(0.07, 0.006, 6, 24), CH, [1.31, 0.95, 0.31], [0, PI / 2, 0]);
    steering(b, 1.17, 1.07, 0.31, 0.195, 0.95, { rim: 0xE9E2CF, spoke: 0xE9E2CF, hub: 0x202020 });
    b.add('interior', K.cyl(0.008, 0.008, 0.4, 6), 0x151515, [1.05, 0.95, 0.02], [0, 0, 0.3]); b.add('interior', K.sph(0.025, 10, 8), 0x151515, [0.99, 1.14, 0.02]);
    b.add('chrome', sbox(0.012, 0.05, 0.16, 0.006), 0xF0F4F6, [1.27, 1.5, 0]);
    axles(b, 'rubber', R, W, [XF, XR]);
    return finish(b, R, 0.19, XF, XR, W - 0.115, { kind: 'cap', rimR: 0.6, rim: CRM, white: true, pitch: 0.06 });
  }

  /* ---------- 4x4 ---------- */
  function buildSUV() {
    var W = 0.74, R = 0.41, ra = 0.475, XF = 1.02, XR = -1.02, COL = 0x00645E, PL = 0x151515, CH = 0xDADCDE, SEAT = 0x9b7a55, DY = -0.185, i;
    var side = [], ws = { x0: 0.375, x1: 0.538, u0: iA, u1: N - iA }, rw = { x0: -1.551, x1: -1.506, u0: iA, u1: N - iA };
    [[-0.34, 0.47], [-1.36, -0.50]].forEach(function (q) { side.push({ x0: q[0], x1: q[1], u0: WIN0, u1: WIN1 }, { x0: q[0], x1: q[1], u0: N - WIN1, u1: N - WIN0 }); });
    var L = new Loft({ colA: COL, colB: COL, sh: 0.012, si: 0.02, colCard: 0x3c3b3a, colHead: 0xc9c5bb, bulge: [0.012, 0.015], holes: side.concat([ws, rw]), arches: [{ x: XF, y: R, r: ra }, { x: XR, y: R, r: ra }], keys: [
      { x: -1.58, w: 0.68, wb: 0.63, yb: 0.62, yl: 1.02, yt: 1.06, wt: 0.60, rt: 0.04, rb: 0.06, cr: 0.01 },
      { x: -1.555, w: 0.725, wb: 0.67, yb: 0.52, yl: 1.03, yt: 1.22, wt: 0.63, rt: 0.06 },
      { x: -1.50, w: 0.74, wb: 0.69, yb: 0.47, yl: 1.03, yt: 1.66, wt: 0.645, rt: 0.09 },
      { x: -1.40, yt: 1.755, wt: 0.65, rt: 0.10, rb: 0.06, cr: 0.02 },
      { x: 0.10, yt: 1.765 }, { x: 0.24, yt: 1.74, rt: 0.09 }, { x: 0.34, yt: 1.66, wt: 0.655, rt: 0.07 },
      { x: 0.56, yt: 1.16, wt: 0.69, rt: 0.05 }, { x: 0.64, yt: 1.125, wt: 0.70, cr: 0.03 },
      { x: 1.40, yt: 1.09, wt: 0.70, yl: 1.02 },
      { x: 1.53, w: 0.725, wb: 0.67, yb: 0.52, yt: 1.05, wt: 0.66, yl: 1.0 },
      { x: 1.60, w: 0.67, wb: 0.62, yb: 0.60, yl: 0.97, yt: 1.0, wt: 0.61 }] });
    var b = new K.Bag(); L.build(b, { under: 'plastic', innerX: [-9, 0.7] });
    side.forEach(function (h) { glaze(L, b, h, { col: COL, rx: 0.05, ru: 0.4, ku: 0.19, sealKey: 'plastic' }); });
    glaze(L, b, ws, { col: COL, rx: 0.02, ru: 0.5, ku: 0.13, kx: 2.5, sealKey: 'plastic' }); glaze(L, b, rw, { col: COL, rx: 0.006, ru: 0.5, ku: 0.13, kx: 8, sealKey: 'plastic' });
    mirrorPair(function (s) { var u = function (v) { return s > 0 ? v : N - v; }, lo = Math.min(u(iR - 0.6), u(iR + 1.0)), hi = Math.max(u(iR - 0.6), u(iR + 1.0));
      b.add('plastic', L.patch(-1.5, 1.52, lo, hi, { off: 0.008, nu: 6 }), PL);                                   // lower cladding
      b.add('plastic', sbox(1.12, 0.045, 0.15, 0.02), 0x1b1b1b, [0, 0.435, s * 0.765]);                          // side step
      seam(L, b, 'plastic', -0.42, 0.52, u(iR + 1.3), u(iG + 0.6), { rx: 0.04, ru: 0.4 });
      var hp = L.sp(-0.32, u(iB - 0.9), 0.014); b.add('plastic', sbox(0.12, 0.028, 0.024, 0.01), PL, [hp.x, hp.y, hp.z]);
      mirror(b, 0.50, 1.15, s * 0.745, s, { square: true, key: 'plastic', col: PL, r: 0.072 });
      // lamps: round LED ring units, amber strip, fog lamp; ribbed tail lamps
      var hx = L.capX(1, 0.86, 0.50); roundLamp(b, hx + 0.014, 0.86, s * 0.50, 0.098, 1, { bezelKey: 'plastic', bezel: 0x1a1a1a, bowl: 0x8a8c8e, core: 0.26 });
      b.add('glow', K.tor(0.074, 0.007, 6, 28), 0xF2F6FF, [hx + 0.02, 0.86, s * 0.50], [0, PI / 2, 0]);
      b.add('glow', sbox(0.02, 0.03, 0.14, 0.008), 0xFF9A1E, [hx + 0.008, 0.715, s * 0.50]);
      b.add('chrome', K.tor(0.04, 0.006, 5, 20), 0x9a9c9e, [1.701, 0.61, s * 0.52], [0, PI / 2, 0]); b.add('glow', K.sph(0.036, 12, 8), 0xFFF1CF, [1.698, 0.61, s * 0.52], null, [0.3, 1, 1]);
      var tx = L.capX(0, 0.86, 0.585); boxLamp(b, tx - 0.012, 0.86, s * 0.585, 0.085, 0.2, -1, 0xE02A1C, 0xD82418, 6); b.add('glow', sbox(0.02, 0.045, 0.085, 0.008), 0xFFA838, [tx - 0.012, 1.0, s * 0.585]);
      // roof rails
      b.add('plastic', K.cap(0.02, 1.62, 8), 0x1c1c1c, [-0.56, 2.0 + DY, s * 0.56], [0, 0, PI / 2]); [-1.2, -0.56, 0.08].forEach(function (x) { b.add('plastic', K.cyl(0.02, 0.026, 0.07, 8), PL, [x, 1.972 + DY, s * 0.56]); });
      [XF, XR].forEach(function (x) { b.add('plastic', K.box(0.012, 0.17, 0.24), 0x0c0c0c, [x - ra - 0.02, 0.37, s * 0.6]); });
    });
    archLips(L, b, 'plastic', PL, 0.04, 0.004);
    seam(L, b, 'plastic', 0.66, 1.52, iG + 4, N - iG - 4, { rx: 0.06, ru: 0.7, ku: 0.13 });
    wiper(L, b, 'plastic', 0.55, H - 0.5, 0.505, H - 3.2); wiper(L, b, 'plastic', 0.55, H + 2.7, 0.505, H);
    // grille, bumpers, skid plate, plates
    var gx = L.capX(1, 0.86, 0); b.add('plastic', sbox(0.03, 0.2, 0.74, 0.02), 0x0c0c0c, [gx - 0.002, 0.86, 0]); for (i = -2; i <= 2; i++) b.add('plastic', sbox(0.02, 0.022, 0.72, 0.008), 0x2c2c2c, [gx + 0.012, 0.86 + i * 0.038, 0]);
    b.add('chrome', sbox(0.012, 0.03, 0.16, 0.006), CH, [gx + 0.024, 0.86, 0]);
    var fb = sbox(0.2, 0.22, 1.52, 0.07, 3); K.shade(fb, 0.55, 1); b.add('plastic', fb, 0x1d1d1d, [1.60, 0.61, 0]); b.add('chrome', sbox(0.16, 0.05, 0.66, 0.02), 0x9a9c9e, [1.615, 0.5, 0], [0, 0, 0.5]);
    var rb = sbox(0.16, 0.2, 1.5, 0.06, 3); K.shade(rb, 0.55, 1); b.add('plastic', rb, 0x1d1d1d, [-1.575, 0.63, 0]);
    plate(b, 1.705, 0.66, 0, 1, 0xF4F1E6, 'plastic'); plate(b, -1.66, 0.63, -0.42, -1, 0xF4F1E6, 'plastic');
    b.add('plastic', K.box(0.12, 0.14, 0.22), PL, [-1.6, 0.98, 0]);
    b.add('chrome', K.cyl(0.03, 0.03, 0.16, 12, true), 0xBFC1C3, [-1.62, 0.46, 0.45], [0, 0, PI / 2]); b.add('plastic', K.cyl(0.026, 0.026, 0.15, 10), 0x050505, [-1.618, 0.46, 0.45], [0, 0, PI / 2]);
    var fp = L.sp(-1.24, N - (iB - 1.3), 0.004); b.add('carpaint', K.cyl(0.06, 0.06, 0.008, 20), COL, [fp.x, fp.y, fp.z], [PI / 2, 0, 0]); b.add('plastic', K.tor(0.062, 0.003, 4, 24), 0x070707, [fp.x, fp.y, fp.z - 0.002]);
    b.add('plastic', K.cyl(0.005, 0.008, 0.7, 5), 0x151515, [0.86, 1.42, -0.62], [0, 0, 0.3]);
    // roof basket with kit
    b.push([0, DY, 0]);
    [-1.16, -0.86, -0.56, -0.26, 0.04].forEach(function (x) { b.add('plastic', K.cap(0.014, 1.1, 6), 0x1c1c1c, [x, 2.01, 0], [PI / 2, 0, 0]); });
    mirrorPair(function (s) { b.add('plastic', K.cap(0.014, 1.24, 6), 0x1c1c1c, [-0.56, 2.11, s * 0.5], [0, 0, PI / 2]); [-1.16, -0.56, 0.04].forEach(function (x) { b.add('plastic', K.cyl(0.011, 0.011, 0.1, 5), 0x1c1c1c, [x, 2.06, s * 0.5]); }); });
    b.add('plastic', K.cap(0.014, 0.98, 6), 0x1c1c1c, [0.06, 2.11, 0], [PI / 2, 0, 0]); b.add('plastic', K.cap(0.014, 0.98, 6), 0x1c1c1c, [-1.18, 2.11, 0], [PI / 2, 0, 0]);
    var lug = function (g, col, pos, rot) { K.shade(g, 0.7, 1); b.add('interior', g, col, pos, rot); };
    lug(sbox(0.3, 0.36, 0.2, 0.04, 2), 0xD8402A, [-0.96, 2.2, -0.26]); lug(sbox(0.3, 0.36, 0.2, 0.04, 2), 0xD8402A, [-0.96, 2.2, -0.02]); b.add('interior', K.cyl(0.03, 0.03, 0.05, 10), 0x141414, [-0.88, 2.4, -0.26]); b.add('interior', K.cyl(0.03, 0.03, 0.05, 10), 0x141414, [-0.88, 2.4, -0.02]);
    lug(K.cyl(0.11, 0.11, 0.86, 20), 0x7FA05A, [-0.3, 2.13, 0], [PI / 2, 0, 0]); b.add('interior', K.cyl(0.113, 0.113, 0.04, 20), 0x2c2c28, [-0.3, 2.13, 0.25], [PI / 2, 0, 0]); b.add('interior', K.cyl(0.113, 0.113, 0.04, 20), 0x2c2c28, [-0.3, 2.13, -0.25], [PI / 2, 0, 0]);
    lug(sbox(0.42, 0.18, 0.5, 0.03, 2), 0x55554e, [-0.76, 2.11, 0.24]);
    b.pop();
    // cabin
    mirrorPair(function (s) { seat(b, 0.06, 0.80, s * 0.34, { w: 0.5, hb: 0.6, d: 0.44, col: SEAT }); seat(b, -0.5, 0.92, s * 0.31, { w: 0.58, hb: 0.5, d: 0.42, col: SEAT }); });
    b.add('interior', K.box(0.46, 0.2, 1.24), 0x242322, [0.06, 0.6, 0]); b.add('interior', K.box(0.3, 0.32, 1.24), 0x242322, [-0.43, 0.65, 0]); b.add('interior', K.box(0.8, 0.04, 1.3), 0x2c2b2a, [-1.1, 0.93, 0]);
    b.add('interior', sbox(0.6, 0.24, 0.2, 0.04), 0x1c1b1a, [0.08, 0.7, 0]); b.add('interior', K.cyl(0.01, 0.01, 0.14, 6), 0x9a9a9a, [0.24, 0.86, 0]); b.add('interior', K.sph(0.028, 10, 8), 0x0c0c0c, [0.24, 0.94, 0]);
    var dash = sbox(0.26, 0.22, 1.32, 0.07, 3); K.shade(dash, 0.65, 1); b.add('interior', dash, 0x242322, [0.50, 1.0, 0]);
    b.add('interior', sbox(0.1, 0.1, 0.36, 0.04), 0x181818, [0.42, 1.1, 0.34]); b.add('plastic', sbox(0.02, 0.15, 0.26, 0.01), 0x06080c, [0.365, 1.06, 0]);
    steering(b, 0.3, 1.04, 0.34, 0.17, 0.42);
    b.add('interior', L.face(0.64, -1, 0, new T.Color(0x151515)));
    b.add('chrome', sbox(0.012, 0.05, 0.18, 0.006), 0xF0F4F6, [0.38, 1.56, 0]);
    axles(b, 'plastic', R, W, [XF, XR]);
    var g = finish(b, R, 0.27, XF, XR, W - 0.14, { kind: 'alloy', rimR: 0.62, rim: 0xB9BCBF, lip: 0xB9BCBF, barrel: 0x242424, caliper: 0xC8201A, pitch: 0.105 });
    var sp = g.userData.wheelProto.clone(); sp.position.set(-1.715, 0.98, 0); sp.rotation.set(0, -PI / 2, 0); g.add(sp);
    return g;
  }

  /* ---------- convertible ---------- */
  function buildConv() {
    var W = 0.70, R = 0.315, ra = 0.375, XF = 1.05, XR = -1.02, RED = 0xE0170F, CH = 0xECECEC, LEA = 0xD8BE92, DKL = 0x2a1d16, i;
    var pit = { x0: -0.58, x1: 0.34, u0: iA, u1: N - iA };
    var L = new Loft({ colA: RED, colB: RED, sh: 0.006, si: 0.008, colCard: 0xB89A6C, colHead: 0x241a14, colFloor: 0x231b17, bulge: [0.02, 0.025], holes: [pit], arches: [{ x: XF, y: R, r: ra }, { x: XR, y: R, r: ra }], keys: [
      { x: -1.65, w: 0.46, wb: 0.40, yb: 0.42, yl: 0.58, yt: 0.62, wt: 0.42, rt: 0.04, rb: 0.07, cr: 0.01 },
      { x: -1.58, w: 0.60, wb: 0.54, yb: 0.34, yl: 0.64, yt: 0.70, wt: 0.55, rt: 0.06 },
      { x: -1.35, w: 0.685, wb: 0.63, yb: 0.27, yl: 0.72, yt: 0.79, wt: 0.62, rt: 0.08, cr: 0.03 },
      { x: -0.62, w: 0.70, wb: 0.645, yb: 0.25, yl: 0.77, yt: 0.85, wt: 0.635, rt: 0.07, cr: 0.02 },
      { x: -0.1, yl: 0.735, yt: 0.805 }, { x: 0.40, yl: 0.78, yt: 0.875, cr: 0.04 }, { x: 0.9, yl: 0.74, yt: 0.84, cr: 0.05 },
      { x: 1.35, w: 0.68, wb: 0.63, yb: 0.27, yl: 0.66, yt: 0.75, wt: 0.61, cr: 0.05 },
      { x: 1.56, w: 0.61, wb: 0.55, yb: 0.33, yl: 0.58, yt: 0.66, wt: 0.54, rt: 0.06 },
      { x: 1.65, w: 0.48, wb: 0.42, yb: 0.42, yl: 0.52, yt: 0.57, wt: 0.44, rt: 0.04, cr: 0.01 }] });
    var b = new K.Bag(); L.build(b, { innerX: [-0.7, 0.45] });
    // cockpit opening: body-colour corner fill and a padded rim
    b.add('carpaint', L.frame(pit.x0, pit.x1, pit.u0, pit.u1, { rx: 0.09, ru: 0.7, ku: 0.135, a: -0.004, b: 0.016, off: 0.0035, square: true }), RED);
    var rim = L.loop(pit.x0, pit.x1, pit.u0, pit.u1, 0.09, 0.7).map(function (q) { return L.sp(q.x, q.u, -0.004); }); b.add('interior', tube(rim, 0.019, 6, true, 64), DKL);
    b.add('interior', L.face(0.37, -1, 0, new T.Color(0x1c1512))); b.add('interior', L.face(-0.61, 1, 0, new T.Color(0x6e5a3e)));
    mirrorPair(function (s) { var u = function (v) { return s > 0 ? v : N - v; };
      b.add('chrome', tube(L.line(-0.6, 0.63, u(iB - 1.2), 0.004, 16), 0.006, 5, false, 24), CH);
      seam(L, b, 'rubber', -0.50, 0.33, u(iR + 0.6), u(iA - 0.5), { rx: 0.05, ru: 0.5 });
      var hp = L.sp(-0.4, u(iB - 0.4), 0.012); b.add('chrome', sbox(0.1, 0.022, 0.02, 0.008), CH, [hp.x, hp.y, hp.z]);
      mirror(b, 0.32, 0.94, s * 0.63, s, { r: 0.05 });
      // seats
      seat(b, -0.2, 0.50, s * 0.29, { w: 0.46, hb: 0.5, d: 0.44, col: LEA });
      // nose: headlamp pods on the wings, indicators; tail lamps
      var pod = K.sph(0.118, 20, 14); b.add('carpaint', pod, RED, [1.40, 0.655, s * 0.47], null, [1.75, 1, 1]); roundLamp(b, 1.585, 0.66, s * 0.47, 0.092, 1);
      b.add('chrome', K.sph(0.034, 10, 8), CH, [1.632, 0.5, s * 0.36], null, [0.6, 1, 1.2]); b.add('glow', K.sph(0.027, 10, 8), 0xFF9A1E, [1.642, 0.5, s * 0.36], null, [0.6, 1, 1.2]);
      roundLamp(b, L.capX(0, 0.555, 0.33) - 0.014, 0.555, s * 0.33, 0.052, -1, { glow: 0xE02A1C, lens: 0xD82418, core: 0.8, bowl: 0x8a2018 });
      b.add('glow', K.sph(0.026, 10, 8), 0xFFA838, [-1.615, 0.56, s * 0.455], null, [0.5, 1, 1]);
      b.add('chrome', K.cap(0.024, 0.1, 8), CH, [1.742, 0.39, s * 0.3]); b.add('chrome', K.cap(0.024, 0.1, 8), CH, [-1.742, 0.39, s * 0.3]);
      // luggage rack rails
      b.add('chrome', K.cap(0.011, 0.5, 6), CH, [-1.14, 0.855, s * 0.22], [0, 0, PI / 2 + 0.07]);
    });
    archLips(L, b, 'carpaint', RED, 0.012, 0.002);
    seam(L, b, 'rubber', 0.52, 1.50, iA - 1.5, N - iA + 1.5, { rx: 0.09, ru: 0.9, ku: 0.1 }); seam(L, b, 'rubber', -1.50, -0.76, iA - 1.5, N - iA + 1.5, { rx: 0.09, ru: 0.9, ku: 0.1 });
    b.add('chrome', tube(L.line(0.56, 1.46, H, 0.004, 14), 0.006, 6, false, 28), CH);
    // windscreen: curved glass in a chrome frame, wipers
    function G(t, h, off) { var xb = 0.415 - 0.075 * t * t, yb2 = 0.868 + 0.042 * (1 - t * t); return V(xb - 0.2 * h + (off || 0), yb2 + 0.37 * h, t * 0.575 * (1 - 0.06 * h)); }
    var gp = [], gi = [], gi2 = [], NW = 18; for (i = 0; i <= NW; i++) { var t = i / NW * 2 - 1, p0 = G(t, 0), p1 = G(t, 1); gp.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z); }
    for (i = 0; i < NW; i++) { var a = i * 2; gi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); gi2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    [gi, gi2].forEach(function (ix) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add('carglass', g, 0x24383a); });
    var fr = [], bs = []; fr.push(G(-1, -0.02)); for (i = 0; i <= 4; i++) fr.push(G(-1, i / 4)); for (i = 1; i < NW; i++) fr.push(G(i / NW * 2 - 1, 1)); for (i = 4; i >= 0; i--) fr.push(G(1, i / 4)); fr.push(G(1, -0.02));
    for (i = 0; i <= NW; i++) bs.push(G(i / NW * 2 - 1, 0));
    b.add('chrome', tube(fr, 0.011, 8, false, 48), CH); b.add('chrome', tube(bs, 0.012, 5, false, 24), CH);
    [-0.5, 0.15].forEach(function (t) { var p0 = G(t, 0.03, 0.022), p1 = G(t + 0.5, 0.2, 0.016); b.add('chrome', K.cyl(0.012, 0.012, 0.02, 8), CH, [p0.x, p0.y, p0.z]); beam(b, 'rubber', 0x101010, p0, p1, 0.008, 0.012); });
    b.add('chrome', sbox(0.012, 0.045, 0.15, 0.006), 0xF0F4F6, [0.255, 1.17, 0]);
    // cockpit: dash with dials, wheel, tunnel, gear lever, folded hood
    var dash = sbox(0.14, 0.2, 1.12, 0.05, 3); K.shade(dash, 0.7, 1); b.add('interior', dash, DKL, [0.315, 0.745, 0]);
    [[0.2, 0.05], [0.38, 0.05], [0.0, 0.03], [-0.1, 0.03], [-0.2, 0.03]].forEach(function (q) { b.add('interior', K.cyl(q[1], q[1], 0.012, 20), 0x0c0c0c, [0.24, 0.765, q[0]], [0, 0, PI / 2]); b.add('chrome', K.tor(q[1], 0.005, 6, 24), CH, [0.236, 0.765, q[0]], [0, PI / 2, 0]); });
    steering(b, 0.06, 0.80, 0.29, 0.175, 0.36, { rim: 0x6b4526, spokeKey: 'chrome', spoke: CH, hub: CH });
    var tun = sbox(0.92, 0.18, 0.17, 0.05, 2); K.shade(tun, 0.7, 1); b.add('interior', tun, 0x4a3a2a, [-0.1, 0.36, 0]);
    b.add('chrome', K.cyl(0.008, 0.008, 0.16, 6), CH, [0.04, 0.52, 0], [0, 0, 0.25]); b.add('interior', K.sph(0.026, 10, 8), 0x0c0c0c, [0.02, 0.6, 0]);
    var hood = sbox(0.3, 0.1, 1.14, 0.045, 3); K.shade(hood, 0.7, 1); b.add('interior', hood, 0x15171c, [-0.72, 0.885, 0]);
    // nose grille, bumpers, plates, exhausts, fuel cap, antenna
    b.add('chrome', sbox(0.03, 0.17, 0.6, 0.08, 3), CH, [1.652, 0.495, 0]); b.add('rubber', sbox(0.03, 0.12, 0.54, 0.055), 0x090909, [1.66, 0.495, 0]); for (i = -4; i <= 4; i++) b.add('chrome', K.box(0.012, 0.115, 0.01), CH, [1.677, 0.495, i * 0.056]);
    bumper(b, 'chrome', CH, 1.65, 0.385, 0.565, 1, 0.026, 1.5, 0.85); bumper(b, 'chrome', CH, -1.65, 0.385, 0.565, -1, 0.026, 1.5, 0.85);
    plate(b, 1.77, 0.385, 0, 1, 0xF4F1E6, 'rubber'); plate(b, L.capX(0, 0.5, 0) - 0.008, 0.5, 0, -1, 0xF4F1E6, 'rubber');
    [-0.23, -0.31].forEach(function (z) { b.add('chrome', K.cyl(0.024, 0.024, 0.16, 12, true), 0xD0D0D0, [-1.69, 0.275, z], [0, 0, PI / 2]); b.add('rubber', K.cyl(0.02, 0.02, 0.15, 10), 0x050505, [-1.688, 0.275, z], [0, 0, PI / 2]); });
    var fp = L.sp(-1.34, H - 2.2, 0.006); b.add('chrome', K.cyl(0.04, 0.045, 0.014, 20), CH, [fp.x, fp.y, fp.z]);
    b.add('chrome', K.cyl(0.004, 0.006, 0.6, 5), 0xCFCFCF, [-1.3, 1.06, -0.6], [0, 0, 0.1]);
    // luggage rack with a case on the boot
    [-1.36, -1.14, -0.92].forEach(function (x, k) { b.add('chrome', K.cap(0.01, 0.5, 6), CH, [x, 0.84 + k * 0.016, 0], [PI / 2, 0, 0]); });
    var cs = sbox(0.44, 0.17, 0.62, 0.035, 2); K.shade(cs, 0.72, 1); b.add('interior', cs, 0xB8763A, [-1.14, 0.96, 0], [0, 0, 0.07]); b.add('interior', K.box(0.446, 0.176, 0.035), 0x4a2f1c, [-1.14, 0.96, 0.16], [0, 0, 0.07]); b.add('interior', K.box(0.446, 0.176, 0.035), 0x4a2f1c, [-1.14, 0.96, -0.16], [0, 0, 0.07]);
    axles(b, 'rubber', R, W, [XF, XR]);
    return finish(b, R, 0.185, XF, XR, W - 0.12, { kind: 'wire', rimR: 0.62, lip: 0xECECEC, barrel: 0xCFCFCF, barrelBand: UVM, pitch: 0.06 });
  }

  K.vehicles = { van: buildVan, suv: buildSUV, convertible: buildConv };
})();
