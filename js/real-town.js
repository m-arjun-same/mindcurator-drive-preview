/* Mind Curator Studio — real town kit (own code, three.js r182, needs js/kit.js).
   MC.Town: code-made texture atlases, street props, shop buildings, a skyline and `along()` which dresses a road as a town street.
   Units are metres, +y up. Props: origin at ground contact, local +z points to the road, local +x runs along it. */
(function () {
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K, Town = MC.Town = {};
  if (!T || !K) return;
  var PI = Math.PI, UP = [0, 1, 0];
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(r, a) { return a[Math.min(a.length - 1, Math.floor(r() * a.length))]; }
  function cl(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }
  var _col = new T.Color(), _cc = {};
  function colr(c) { if (c == null) return WHITE; if (c.length) return c; var k = _cc[c]; if (!k) { _col.set(c); k = _cc[c] = [_col.r, _col.g, _col.b]; } return k; }
  function mul(c, k) { c = colr(c); return [c[0] * k, c[1] * k, c[2] * k]; }
  function mixc(a, b, t) { a = colr(a); b = colr(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  var WHITE = [1, 1, 1];

  /* ================= geometry buffer: position, normal, uv, colour; non-indexed ================= */
  function Buf(wuv) { this.n = 0; this.cap = 768; this.P = new Float32Array(this.cap * 3); this.N = new Float32Array(this.cap * 3); this.U = new Float32Array(this.cap * 2); this.C = new Float32Array(this.cap * 3); this.wuv = wuv || [0.5, 0.5]; }
  Buf.prototype.need = function (k) {
    if (this.n + k <= this.cap) return; var c = this.cap; while (c < this.n + k) c *= 2;
    var P = new Float32Array(c * 3), N = new Float32Array(c * 3), U = new Float32Array(c * 2), C = new Float32Array(c * 3);
    P.set(this.P.subarray(0, this.n * 3)); N.set(this.N.subarray(0, this.n * 3)); U.set(this.U.subarray(0, this.n * 2)); C.set(this.C.subarray(0, this.n * 3));
    this.P = P; this.N = N; this.U = U; this.C = C; this.cap = c;
  };
  Buf.prototype.v = function (p, nx, ny, nz, u, v, c) { var i = this.n++, a = i * 3; this.P[a] = p[0]; this.P[a + 1] = p[1]; this.P[a + 2] = p[2]; this.N[a] = nx; this.N[a + 1] = ny; this.N[a + 2] = nz; this.U[i * 2] = u; this.U[i * 2 + 1] = v; this.C[a] = c[0]; this.C[a + 1] = c[1]; this.C[a + 2] = c[2]; };
  /* quad a,b,c,d (uv: a = u0v0, b = u1v0, c = u1v1, d = u0v1). hint = wanted facing; nrm = fixed shading normal */
  Buf.prototype.quad = function (a, b, c, d, uv, col, hint, nrm) {
    var ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
    var nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, flip = false; nx /= l; ny /= l; nz /= l;
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { flip = true; nx = -nx; ny = -ny; nz = -nz; }
    if (nrm) { nx = nrm[0]; ny = nrm[1]; nz = nrm[2]; }
    var u0, v0, u1, v1; if (uv && uv.length === 4) { u0 = uv[0]; v0 = uv[1]; u1 = uv[2]; v1 = uv[3]; } else { var w = uv || this.wuv; u0 = u1 = w[0]; v0 = v1 = w[1]; }
    col = colr(col); this.need(6);
    if (!flip) { this.v(a, nx, ny, nz, u0, v0, col); this.v(b, nx, ny, nz, u1, v0, col); this.v(c, nx, ny, nz, u1, v1, col); this.v(a, nx, ny, nz, u0, v0, col); this.v(c, nx, ny, nz, u1, v1, col); this.v(d, nx, ny, nz, u0, v1, col); }
    else { this.v(a, nx, ny, nz, u0, v0, col); this.v(c, nx, ny, nz, u1, v1, col); this.v(b, nx, ny, nz, u1, v0, col); this.v(a, nx, ny, nz, u0, v0, col); this.v(d, nx, ny, nz, u0, v1, col); this.v(c, nx, ny, nz, u1, v1, col); }
    return this;
  };
  Buf.prototype.tri = function (a, b, c, col, hint, uv) {
    var ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
    var nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, flip = false; nx /= l; ny /= l; nz /= l;
    if (hint && nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { flip = true; nx = -nx; ny = -ny; nz = -nz; }
    var w = uv || this.wuv; col = colr(col); this.need(3); this.v(a, nx, ny, nz, w[0], w[1], col); this.v(flip ? c : b, nx, ny, nz, w[0], w[1], col); this.v(flip ? b : c, nx, ny, nz, w[0], w[1], col); return this;
  };
  /* rectangle o + ux*[0..w] + uy*[0..h], covered with a repeating atlas tile (split at tile edges). normal = ux × uy */
  Buf.prototype.tiled = function (o, ux, uy, w, h, tile, tsU, tsV, col, offU, offV) {
    offU = offU || 0; offV = offV || 0; var du = tile[2] - tile[0], dv = tile[3] - tile[1], e = 1e-5, a = offU, guard = 0;
    while (a < offU + w - e && guard++ < 400) {
      var ka = Math.floor(a / tsU + e), na = Math.min(offU + w, (ka + 1) * tsU), fa = a / tsU - ka, fa1 = fa + (na - a) / tsU, b = offV, g2 = 0;
      while (b < offV + h - e && g2++ < 400) {
        var kb = Math.floor(b / tsV + e), nb = Math.min(offV + h, (kb + 1) * tsV), fb = b / tsV - kb, fb1 = fb + (nb - b) / tsV, x0 = a - offU, x1 = na - offU, y0 = b - offV, y1 = nb - offV;
        this.quad([o[0] + ux[0] * x0 + uy[0] * y0, o[1] + ux[1] * x0 + uy[1] * y0, o[2] + ux[2] * x0 + uy[2] * y0], [o[0] + ux[0] * x1 + uy[0] * y0, o[1] + ux[1] * x1 + uy[1] * y0, o[2] + ux[2] * x1 + uy[2] * y0],
          [o[0] + ux[0] * x1 + uy[0] * y1, o[1] + ux[1] * x1 + uy[1] * y1, o[2] + ux[2] * x1 + uy[2] * y1], [o[0] + ux[0] * x0 + uy[0] * y1, o[1] + ux[1] * x0 + uy[1] * y1, o[2] + ux[2] * x0 + uy[2] * y1],
          [tile[0] + du * fa, tile[1] + dv * fb, tile[0] + du * fa1, tile[1] + dv * fb1], col);
        b = nb;
      }
      a = na;
    }
    return this;
  };
  /* axis box; faces string picks sides (x X y Y z Z), default all but the bottom. uv = one rect for the +z face, the rest plain */
  Buf.prototype.box = function (x0, y0, z0, x1, y1, z1, col, faces, zuv, col2) {
    faces = faces || 'xXYzZ'; var c2 = col2 || col;
    if (faces.indexOf('Z') >= 0) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], zuv, zuv ? (col2 ? col : WHITE) : col);
    if (faces.indexOf('z') >= 0) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], null, c2);
    if (faces.indexOf('X') >= 0) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], null, c2);
    if (faces.indexOf('x') >= 0) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], null, c2);
    if (faces.indexOf('Y') >= 0) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], null, c2);
    if (faces.indexOf('y') >= 0) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], null, c2);
    return this;
  };
  var _nm = new T.Matrix3(), ORD = [0, 2, 1];
  /* add a three geometry (kit shapes have no uv → plain texel). uv = [u, v] or a rect to map the geometry's own uv into */
  Buf.prototype.addGeo = function (g, m, col, uv) {
    var src = g.index ? g.toNonIndexed() : g; if (!src.attributes.normal) src.computeVertexNormals();
    var p = src.attributes.position.array, nn = src.attributes.normal.array, gu = src.attributes.uv ? src.attributes.uv.array : null, gc = src.attributes.color ? src.attributes.color.array : null, cnt = src.attributes.position.count;
    var c = colr(col), e = m ? m.elements : null, flip = m ? m.determinant() < 0 : false, rect = uv && uv.length === 4 && gu, w = uv && uv.length === 2 ? uv : this.wuv, ne = null;
    if (m) { _nm.getNormalMatrix(m); ne = _nm.elements; }
    this.need(cnt);
    for (var i = 0; i < cnt; i++) {
      var j = flip ? (i - i % 3) + ORD[i % 3] : i, x = p[j * 3], y = p[j * 3 + 1], z = p[j * 3 + 2], nx = nn[j * 3], ny = nn[j * 3 + 1], nz = nn[j * 3 + 2], o = this.n++, a = o * 3;
      if (e) { var X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; z = Z; var A = ne[0] * nx + ne[3] * ny + ne[6] * nz, B = ne[1] * nx + ne[4] * ny + ne[7] * nz, Cc = ne[2] * nx + ne[5] * ny + ne[8] * nz, l = Math.sqrt(A * A + B * B + Cc * Cc) || 1; nx = A / l; ny = B / l; nz = Cc / l; }
      this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.N[a] = nx; this.N[a + 1] = ny; this.N[a + 2] = nz;
      if (rect) { this.U[o * 2] = uv[0] + (uv[2] - uv[0]) * gu[j * 2]; this.U[o * 2 + 1] = uv[1] + (uv[3] - uv[1]) * gu[j * 2 + 1]; } else { this.U[o * 2] = w[0]; this.U[o * 2 + 1] = w[1]; }
      this.C[a] = c[0] * (gc ? gc[j * 3] : 1); this.C[a + 1] = c[1] * (gc ? gc[j * 3 + 1] : 1); this.C[a + 2] = c[2] * (gc ? gc[j * 3 + 2] : 1);
    }
    if (src !== g) src.dispose(); g.dispose(); return this;
  };
  Buf.prototype.g = function (geo, col, pos, rot, scl, uv) { return this.addGeo(geo, K.mx(pos, rot, scl), col, uv); };
  /* append another buffer, moved by a rigid (or uniformly scaled) matrix; tint multiplies its colours */
  Buf.prototype.append = function (b, m, tint) {
    if (!b || !b.n) return this; this.need(b.n); var e = m ? m.elements : null, P = b.P, N = b.N, o = this.n * 3, n3 = b.n * 3, i, s = 1;
    if (e) { s = 1 / (Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]) || 1); for (i = 0; i < n3; i += 3) { var x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2]; this.P[o + i] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.P[o + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.P[o + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; this.N[o + i] = (e[0] * nx + e[4] * ny + e[8] * nz) * s; this.N[o + i + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) * s; this.N[o + i + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) * s; } }
    else { this.P.set(P.subarray(0, n3), o); this.N.set(N.subarray(0, n3), o); }
    this.U.set(b.U.subarray(0, b.n * 2), this.n * 2);
    if (tint) { tint = colr(tint); for (i = 0; i < n3; i += 3) { this.C[o + i] = b.C[i] * tint[0]; this.C[o + i + 1] = b.C[i + 1] * tint[1]; this.C[o + i + 2] = b.C[i + 2] * tint[2]; } } else this.C.set(b.C.subarray(0, n3), o);
    this.n += b.n; return this;
  };
  Buf.prototype.geo = function () {
    var g = new T.BufferGeometry(), n = this.n;
    g.setAttribute('position', new T.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(this.N.slice(0, n * 3), 3));
    g.setAttribute('uv', new T.BufferAttribute(this.U.slice(0, n * 2), 2)); g.setAttribute('color', new T.BufferAttribute(this.C.slice(0, n * 3), 3));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
  Town.Buf = Buf;

  /* ================= canvas helpers ================= */
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tone(hex, k, a) { var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16); return 'rgba(' + cl(r * k) + ',' + cl(g * k) + ',' + cl(b * k) + ',' + (a == null ? 1 : a) + ')'; }
  function grey(v, a) { v = cl(v); return 'rgba(' + v + ',' + v + ',' + v + ',' + (a == null ? 1 : a) + ')'; }
  /* soft blotches that wrap around the tile */
  function blotch(c, W, H, n, r, cols, a0, a1, s0, s1) {
    for (var i = 0; i < n; i++) {
      var x = r() * W, y = r() * H, s = s0 + r() * (s1 - s0), col = pick(r, cols), a = a0 + r() * (a1 - a0);
      for (var dx = -1; dx <= 0; dx++) for (var dy = -1; dy <= 0; dy++) { var px = x + dx * W + (x < W / 2 ? W : 0), py = y + dy * H + (y < H / 2 ? H : 0), g = c.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, tone(col, 1, a)); g.addColorStop(1, tone(col, 1, 0)); c.fillStyle = g; c.fillRect(px - s, py - s, s * 2, s * 2); }
    }
  }
  function speck(c, W, H, n, r, cols, a, s) { for (var i = 0; i < n; i++) { c.fillStyle = tone(pick(r, cols), 1, a * (0.4 + r() * 0.6)); var k = s * (0.5 + r()); c.fillRect(r() * W, r() * H, k, k); } }
  var DUMMY = mkCanvas(1, 1).getContext('2d');
  function Atlas(size, base, withH, ormSize, hr) {
    hr = hr || 1; this.S = size; this.SH = size * hr; this.base = base; this.k = size / base; this.cv = mkCanvas(size, size * hr); this.c = this.cv.getContext('2d');
    if (withH) { this.hv = mkCanvas(size, size * hr); this.h = this.hv.getContext('2d'); this.h.fillStyle = '#808080'; this.h.fillRect(0, 0, size, size * hr); }
    if (ormSize) { this.ov = mkCanvas(ormSize, ormSize * hr); this.o = this.ov.getContext('2d'); this.o.fillStyle = 'rgb(0,220,0)'; this.o.fillRect(0, 0, ormSize, ormSize * hr); this.ok = ormSize / base; }
  }
  /* paint one cell (coordinates in base units). tile = true: painted once on a wrapping tile with a gutter, so it can repeat without seams */
  Atlas.prototype.cell = function (x, y, w, h, fn, tile) {
    var k = this.k, S = this.S, SH = this.SH, o = this.o || DUMMY, uv;
    if (this.o) { o.save(); o.setTransform(this.ok, 0, 0, this.ok, x * this.ok, y * this.ok); o.beginPath(); o.rect(0, 0, w, h); o.clip(); }
    if (tile) {
      var pad = 8, iw = w - 2 * pad, ih = h - 2 * pad, tc = mkCanvas(Math.round(iw * k), Math.round(ih * k)), tcx = tc.getContext('2d'), th = this.h ? mkCanvas(tc.width, tc.height) : null, thx = th ? th.getContext('2d') : DUMMY;
      tcx.scale(k, k); if (th) { thx.scale(k, k); thx.fillStyle = '#808080'; thx.fillRect(0, 0, iw, ih); }
      fn(tcx, thx, o, iw, ih);
      var self = this, blit = function (ctx, src) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(x * k, y * k, w * k, h * k); ctx.clip(); for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) ctx.drawImage(src, (x + pad) * k + dx * src.width, (y + pad) * k + dy * src.height); ctx.restore(); };
      blit(this.c, tc); if (th) blit(this.h, th);
      uv = [(x + pad) * k / S, 1 - (y + pad + ih) * k / SH, (x + pad + iw) * k / S, 1 - (y + pad) * k / SH];
    } else {
      var cs = [this.c, this.h], i;
      for (i = 0; i < 2; i++) if (cs[i]) { cs[i].save(); cs[i].setTransform(k, 0, 0, k, x * k, y * k); cs[i].beginPath(); cs[i].rect(0, 0, w, h); cs[i].clip(); }
      fn(this.c, this.h || DUMMY, o, w, h);
      for (i = 0; i < 2; i++) if (cs[i]) cs[i].restore();
      var ins = 1; uv = [(x * k + ins) / S, 1 - ((y + h) * k - ins) / SH, ((x + w) * k - ins) / S, 1 - (y * k + ins) / SH];
    }
    if (this.o) o.restore();
    return uv;
  };
  function normalFromHeight(hcv, outSize, strength) {
    var S = outSize, SH = Math.round(outSize * hcv.height / hcv.width), t = mkCanvas(S, SH), cx = t.getContext('2d'); cx.drawImage(hcv, 0, 0, S, SH);
    var im = cx.getImageData(0, 0, S, SH), d = im.data, out = cx.createImageData(S, SH), o = out.data, x, y;
    for (y = 0; y < SH; y++) { var yu = ((y - 1 + SH) % SH) * S, yd = ((y + 1) % SH) * S, yy = y * S; for (x = 0; x < S; x++) { var l = d[(yy + (x - 1 + S) % S) * 4], r = d[(yy + (x + 1) % S) * 4], u = d[(yu + x) * 4], dn = d[(yd + x) * 4], nx = (l - r) / 255 * strength, ny = (dn - u) / 255 * strength, k = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (yy + x) * 4; o[i] = cl((nx * k * 0.5 + 0.5) * 255); o[i + 1] = cl((ny * k * 0.5 + 0.5) * 255); o[i + 2] = cl((k * 0.5 + 0.5) * 255); o[i + 3] = 255; } }
    cx.putImageData(out, 0, 0); return t;
  }
  var texBytes = 0;
  function tex(cv, srgb, aniso, repeat) { var t = new T.CanvasTexture(cv); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso || 1; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; texBytes += cv.width * cv.height * 4 * 1.34; return t; }

  /* ================= painters: facade atlas ================= */
  function paintBrick(c, h, W, H, pal, mortar, seed) {
    var r = rng(seed), rows = 32, cols = 10, bh = H / rows, bw = W / cols, m = Math.max(0.8, bh * 0.16);
    c.fillStyle = mortar; c.fillRect(0, 0, W, H); h.fillStyle = grey(70); h.fillRect(0, 0, W, H);
    for (var j = 0; j < rows; j++) for (var i = 0; i <= cols; i++) {
      var x = i * bw - (j % 2) * bw / 2, y = j * bh, k = 0.86 + r() * 0.26, col = tone(pick(r, pal), k), hv = grey(175 + r() * 60);
      for (var q = 0; q < 2; q++) { var px = x + q * W; if (px > W) continue; c.fillStyle = col; c.fillRect(px + m / 2, y + m / 2, bw - m, bh - m); h.fillStyle = hv; h.fillRect(px + m / 2, y + m / 2, bw - m, bh - m); c.fillStyle = 'rgba(255,240,220,0.10)'; c.fillRect(px + m / 2, y + m / 2, bw - m, bh * 0.22); c.fillStyle = 'rgba(40,10,0,0.13)'; c.fillRect(px + m / 2, y + bh * 0.72, bw - m, bh * 0.2); }
    }
    speck(c, W, H, 900, r, ['#3a1c10', '#f0d0b0'], 0.16, 1.1); blotch(c, W, H, 10, r, ['#2a1408', '#ffe2c0'], 0.03, 0.09, W * 0.1, W * 0.3);
  }
  function paintPlaster(c, h, W, H, seed) {
    var r = rng(seed); c.fillStyle = '#f1ece2'; c.fillRect(0, 0, W, H);
    blotch(c, W, H, 26, r, ['#ffffff', '#cdbfa6', '#bfb49e'], 0.05, 0.14, W * 0.08, W * 0.32); speck(c, W, H, 1400, r, ['#a89c88', '#ffffff'], 0.13, 1);
    blotch(h, W, H, 60, r, ['#b0b0b0', '#585858'], 0.1, 0.3, W * 0.02, W * 0.08);
  }
  function paintConcrete(c, h, W, H) {
    var r = rng(77); c.fillStyle = '#e4e4e0'; c.fillRect(0, 0, W, H); blotch(c, W, H, 20, r, ['#ffffff', '#b9bcbc'], 0.05, 0.14, W * 0.1, W * 0.3); speck(c, W, H, 900, r, ['#8f9494', '#ffffff'], 0.12, 1);
    c.fillStyle = 'rgba(70,76,80,0.55)'; h.fillStyle = grey(60);
    for (var i = 0; i < 2; i++) { c.fillRect(i * W / 2 - 0.7, 0, 1.4, H); c.fillRect(0, i * H / 2 - 0.7, W, 1.4); h.fillRect(i * W / 2 - 1, 0, 2, H); h.fillRect(0, i * H / 2 - 1, W, 2); }
    c.fillStyle = 'rgba(60,66,70,0.5)'; for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) for (var q = 0; q < 4; q++) { c.beginPath(); c.arc(a * W / 2 + (q % 2 ? W * 0.42 : W * 0.08), b * H / 2 + (q < 2 ? H * 0.08 : H * 0.42), 1.5, 0, 7); c.fill(); }
  }
  function paintRoof(c, h, W, H) { var r = rng(31); c.fillStyle = '#6d6a64'; c.fillRect(0, 0, W, H); blotch(c, W, H, 18, r, ['#8c877c', '#4a4844'], 0.08, 0.2, W * 0.1, W * 0.3); speck(c, W, H, 2600, r, ['#a39d90', '#3b3a37', '#8a8073'], 0.5, 1.5); c.fillStyle = 'rgba(30,30,30,0.35)'; c.fillRect(0, H / 2 - 0.6, W, 1.2); c.fillRect(W / 2 - 0.6, 0, 1.2, H); }
  function paintShutter(c, h, W, H) {
    var n = 22, sh = H / n; for (var i = 0; i < n; i++) { var g = c.createLinearGradient(0, i * sh, 0, (i + 1) * sh); g.addColorStop(0, '#eef0f0'); g.addColorStop(0.55, '#c3c8ca'); g.addColorStop(1, '#7f878b'); c.fillStyle = g; c.fillRect(0, i * sh, W, sh); var gh = h.createLinearGradient(0, i * sh, 0, (i + 1) * sh); gh.addColorStop(0, grey(210)); gh.addColorStop(1, grey(70)); h.fillStyle = gh; h.fillRect(0, i * sh, W, sh); }
    var r = rng(9); blotch(c, W, H, 8, r, ['#6d5a48'], 0.04, 0.1, W * 0.1, W * 0.25);
  }
  function paintAwning(c, W, H, a, b) { var n = 6, sw = W / n; for (var i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * sw, 0, sw, H); } var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  function paintRiser(c, h, W, H) { var r = rng(5), n = 12, m = 4, tw = W / n, thh = H / m; c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, W, H); for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) { c.fillStyle = tone('#f4f1ea', 0.86 + r() * 0.14); c.fillRect(i * tw + 0.6, j * thh + 0.6, tw - 1.2, thh - 1.2); h.fillStyle = grey(190); h.fillRect(i * tw + 0.8, j * thh + 0.8, tw - 1.6, thh - 1.6); } }
  function glassFill(c, h, o, x, y, w, hh, warm) {
    var g = c.createLinearGradient(0, y, 0, y + hh); if (warm) { g.addColorStop(0, '#6f9fc0'); g.addColorStop(0.3, '#4a6272'); g.addColorStop(1, '#3a332c'); } else { g.addColorStop(0, '#8cc0e6'); g.addColorStop(0.4, '#3f6f96'); g.addColorStop(1, '#1b2e42'); }
    c.fillStyle = g; c.fillRect(x, y, w, hh); h.fillStyle = grey(96); h.fillRect(x, y, w, hh); o.fillStyle = 'rgb(0,26,120)'; o.fillRect(x, y, w, hh);
  }
  function glint(c, x, y, w, hh) { c.save(); c.beginPath(); c.rect(x, y, w, hh); c.clip(); c.fillStyle = 'rgba(255,255,255,0.13)'; c.beginPath(); c.moveTo(x + w * 0.1, y + hh); c.lineTo(x + w * 0.55, y); c.lineTo(x + w * 0.75, y); c.lineTo(x + w * 0.3, y + hh); c.fill(); c.beginPath(); c.moveTo(x + w * 0.82, y + hh * 0.5); c.lineTo(x + w, y + hh * 0.2); c.lineTo(x + w, y + hh * 0.34); c.lineTo(x + w * 0.9, y + hh * 0.5); c.fill(); c.restore(); }
  function paintWindow(c, h, o, W, H, v) {
    var fc = ['#f6f3ec', '#2c5140', '#f6f3ec', '#6a3f2a', '#f6f3ec', '#30363b'][v], m = W * 0.09, gx = m, gy = m, gw = W - 2 * m, gh = H - 2 * m, i;
    c.fillStyle = fc; c.fillRect(0, 0, W, H); h.fillStyle = grey(215); h.fillRect(0, 0, W, H); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(m - 1.5, m - 1.5, gw + 3, gh + 3);
    glassFill(c, h, o, gx, gy, gw, gh);
    if (v === 0) { for (i = 0; i < 2; i++) { var cx = i ? gx + gw * 0.72 : gx, cw = gw * 0.28; c.fillStyle = 'rgba(244,232,206,0.93)'; c.fillRect(cx, gy, cw, gh); c.fillStyle = 'rgba(150,120,80,0.28)'; for (var q = 1; q < 4; q++) c.fillRect(cx + cw * q / 4, gy, 1.2, gh); } }
    else if (v === 1) { c.fillStyle = 'rgba(236,230,214,0.93)'; c.fillRect(gx, gy, gw, gh * 0.72); c.fillStyle = 'rgba(90,80,60,0.4)'; for (i = 1; i < 26; i++) c.fillRect(gx, gy + gh * 0.72 * i / 26, gw, 0.9); }
    else if (v === 2) { c.fillStyle = '#b5532f'; c.fillRect(gx + gw * 0.3, gy + gh - 16, gw * 0.4, 16); c.fillStyle = '#3f9a3a'; for (i = 0; i < 9; i++) { c.beginPath(); c.ellipse(gx + gw * (0.3 + 0.05 * i), gy + gh - 22 - (i % 3) * 7, 8, 13, (i - 4) * 0.25, 0, 7); c.fill(); } }
    else if (v === 3) { c.fillStyle = 'rgba(226,202,160,0.95)'; c.fillRect(gx, gy, gw, gh * 0.56); c.fillStyle = 'rgba(120,90,50,0.5)'; c.fillRect(gx, gy + gh * 0.56 - 2, gw, 2); }
    else if (v === 4) { c.fillStyle = 'rgba(255,255,255,0.62)'; c.fillRect(gx, gy, gw, gh); c.fillStyle = 'rgba(190,200,210,0.5)'; for (i = 0; i < 8; i++) c.fillRect(gx + gw * i / 8, gy, 1.4, gh); c.fillStyle = 'rgba(214,88,120,0.9)'; c.fillRect(gx, gy, gw, gh * 0.09); }
    else { var g = c.createLinearGradient(0, gy, 0, gy + gh); g.addColorStop(0, 'rgba(255,205,110,0.75)'); g.addColorStop(1, 'rgba(210,120,50,0.6)'); c.fillStyle = g; c.fillRect(gx, gy + gh * 0.25, gw, gh * 0.75); c.fillStyle = 'rgba(255,240,190,0.95)'; c.beginPath(); c.arc(gx + gw * 0.5, gy + gh * 0.42, 9, 0, 7); c.fill(); }
    glint(c, gx, gy, gw, gh);
    c.fillStyle = fc; h.fillStyle = grey(215); o.fillStyle = 'rgb(0,200,0)'; var t = W * 0.045, bars = [[W / 2 - t / 2, gy, t, gh], [gx, gy + gh * 0.44 - t / 2, gw, t]];
    for (i = 0; i < 2; i++) { c.fillRect.apply(c, bars[i]); h.fillRect.apply(h, bars[i]); o.fillRect.apply(o, bars[i]); }
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(gx, gy, gw, 3); c.fillRect(gx, gy, 2.5, gh);
  }
  function paintDoor(c, h, o, W, H, v) {
    var dc = v ? '#2b3a44' : '#1f6b55', fr = v ? '#d9dcdc' : '#f1e9d6', m = W * 0.08, th = H * 0.16;
    c.fillStyle = fr; c.fillRect(0, 0, W, H); h.fillStyle = grey(215); h.fillRect(0, 0, W, H);
    glassFill(c, h, o, m, m, W - 2 * m, th - m, true); glint(c, m, m, W - 2 * m, th - m);
    c.fillStyle = dc; c.fillRect(m, th + m * 0.5, W - 2 * m, H - th - m * 0.5); h.fillStyle = grey(150); h.fillRect(m, th + m * 0.5, W - 2 * m, H - th - m * 0.5);
    var gx = m + W * 0.12, gy = th + H * 0.06, gw = W - 2 * m - W * 0.24, gh = v ? H * 0.62 : H * 0.36;
    glassFill(c, h, o, gx, gy, gw, gh, true); glint(c, gx, gy, gw, gh);
    if (!v) { c.fillStyle = tone(dc, 0.72); c.fillRect(gx, gy + gh + H * 0.05, gw, H * 0.24); c.fillStyle = tone(dc, 1.25); c.fillRect(gx + 3, gy + gh + H * 0.05 + 3, gw - 6, 2); h.fillStyle = grey(110); h.fillRect(gx, gy + gh + H * 0.05, gw, H * 0.24); }
    else { c.fillStyle = '#fff6e0'; c.fillRect(gx + gw * 0.2, gy + gh * 0.3, gw * 0.6, gh * 0.12); c.fillStyle = '#c23a2b'; c.font = 'bold ' + (gh * 0.09) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OPEN', gx + gw / 2, gy + gh * 0.365); }
    c.fillStyle = '#e8c35a'; c.fillRect(W - m - W * 0.1, th + H * 0.4, W * 0.04, H * 0.1); o.fillStyle = 'rgb(0,60,220)'; o.fillRect(W - m - W * 0.1, th + H * 0.4, W * 0.04, H * 0.1);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(m, th + m * 0.5, W - 2 * m, 3); c.fillStyle = '#5c5a56'; c.fillRect(0, H - 3, W, 3);
  }
  function paintShop(c, h, o, W, H, v) {
    var fr = v ? '#2e3b36' : '#3a2a22', m = W * 0.035, i, j, r = rng(40 + v);
    c.fillStyle = fr; c.fillRect(0, 0, W, H); h.fillStyle = grey(210); h.fillRect(0, 0, W, H);
    var gx = m, gy = m, gw = W - 2 * m, gh = H - 2 * m; glassFill(c, h, o, gx, gy, gw, gh, true);
    var g = c.createLinearGradient(0, gy, 0, gy + gh); g.addColorStop(0, 'rgba(120,150,170,0.0)'); g.addColorStop(0.28, v ? 'rgba(232,170,96,0.75)' : 'rgba(240,214,160,0.8)'); g.addColorStop(1, v ? 'rgba(120,70,40,0.85)' : 'rgba(150,110,70,0.85)'); c.fillStyle = g; c.fillRect(gx, gy, gw, gh);
    if (!v) { for (j = 0; j < 3; j++) { var sy = gy + gh * (0.42 + j * 0.19); c.fillStyle = '#6b4a30'; c.fillRect(gx + gw * 0.05, sy, gw * 0.9, 3); for (i = 0; i < 15; i++) { var bw = gw * 0.045, bh = gh * (0.07 + r() * 0.07); c.fillStyle = pick(r, ['#e2483a', '#f2b632', '#3f8fd0', '#44a860', '#f4f0e6', '#e9799a', '#7a53b0', '#f08a2c']); c.fillRect(gx + gw * 0.07 + i * gw * 0.058, sy - bh, bw, bh); } } }
    else { for (i = 0; i < 3; i++) { var lx = gx + gw * (0.22 + i * 0.28); c.fillStyle = '#2a2420'; c.fillRect(lx - 0.6, gy + gh * 0.2, 1.2, gh * 0.18); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(lx, gy + gh * 0.4, 7, 0, 7); c.fill(); var hg = c.createRadialGradient(lx, gy + gh * 0.4, 2, lx, gy + gh * 0.4, 30); hg.addColorStop(0, 'rgba(255,230,150,0.5)'); hg.addColorStop(1, 'rgba(255,230,150,0)'); c.fillStyle = hg; c.fillRect(lx - 30, gy + gh * 0.4 - 30, 60, 60); }
      c.fillStyle = '#4a3324'; c.fillRect(gx + gw * 0.08, gy + gh * 0.72, gw * 0.84, gh * 0.28); c.fillStyle = '#7a5235'; c.fillRect(gx + gw * 0.08, gy + gh * 0.72, gw * 0.84, 4); c.fillStyle = '#f4efe4'; for (i = 0; i < 5; i++) c.fillRect(gx + gw * (0.14 + i * 0.16), gy + gh * 0.72 - 10, 9, 10); }
    glint(c, gx, gy, gw, gh); c.fillStyle = 'rgba(255,255,255,0.82)'; c.fillRect(gx, gy + gh * 0.9, gw, 2.5);
    c.fillStyle = fr; h.fillStyle = grey(210); o.fillStyle = 'rgb(0,190,0)'; c.fillRect(W / 2 - m * 0.4, gy, m * 0.8, gh); h.fillRect(W / 2 - m * 0.4, gy, m * 0.8, gh); o.fillRect(W / 2 - m * 0.4, gy, m * 0.8, gh); c.fillRect(gx, gy + gh * 0.17, gw, m * 0.6); o.fillRect(gx, gy + gh * 0.17, gw, m * 0.6);
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(gx, gy, gw, 4);
  }
  function paintRibbon(c, h, o, W, H) { var m = H * 0.07; c.fillStyle = '#2b3136'; c.fillRect(0, 0, W, H); h.fillStyle = grey(210); h.fillRect(0, 0, W, H); glassFill(c, h, o, m, m, W - 2 * m, H - 2 * m); glint(c, m, m, W - 2 * m, H - 2 * m); c.fillStyle = 'rgba(240,236,226,0.85)'; c.fillRect(m + (W - 2 * m) * 0.5, m, (W - 2 * m) * 0.25, (H - 2 * m) * 0.6); c.fillStyle = '#2b3136'; o.fillStyle = 'rgb(0,190,0)'; for (var i = 1; i < 4; i++) { c.fillRect(m + (W - 2 * m) * i / 4 - 1.5, m, 3, H - 2 * m); o.fillRect(m + (W - 2 * m) * i / 4 - 1.5, m, 3, H - 2 * m); } }
  function paintAC(c, W, H) {
    c.fillStyle = '#e9e8e2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#9a9a94'; c.lineWidth = 2; c.strokeRect(2, 2, W - 4, H - 4); var cx = W * 0.4, cy = H * 0.5, R = H * 0.38, i;
    c.fillStyle = '#3c4042'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); c.strokeStyle = '#d5d5cf'; c.lineWidth = 1.3; for (i = 1; i < 6; i++) { c.beginPath(); c.arc(cx, cy, R * i / 6, 0, 7); c.stroke(); } for (i = 0; i < 12; i++) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(i * PI / 6) * R, cy + Math.sin(i * PI / 6) * R); c.stroke(); }
    c.fillStyle = '#b9b9b2'; for (i = 0; i < 9; i++) c.fillRect(W * 0.8, H * (0.14 + i * 0.085), W * 0.14, H * 0.035);
  }

  /* ================= painters: prop / sign atlas (1024 units) ================= */
  var FONT = '"Liberation Sans", "DejaVu Sans", Arial, sans-serif', SERIF = '"Liberation Serif", "DejaVu Serif", Georgia, serif';
  function fit(c, txt, x, y, maxW, px, font, col, weight) { c.font = (weight || 'bold') + ' ' + px + 'px ' + font; var w = c.measureText(txt).width; if (w > maxW) c.font = (weight || 'bold') + ' ' + (px * maxW / w) + 'px ' + font; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y); }
  var WORDS = ['CAFE', 'BAKERY', 'BOOKS', 'FLOWERS', 'STUDIO', 'PRINT', 'TAILOR', 'MARKET', 'PHARMACY', 'HOTEL', 'MIND CURATOR STUDIO', 'GROCER'];
  var BOARD = [['#1f7a6c', '#fff4d8', 0], ['#f3e3bd', '#8a3b1e', 1], ['#27406b', '#ffe9a6', 1], ['#e9578a', '#ffffff', 0], ['#22262b', '#f2c94c', 0], ['#f4f1e8', '#d23b2a', 0], ['#7b2e3a', '#f8e8c8', 1], ['#2f8f3e', '#ffffff', 0], ['#ffffff', '#1f9a52', 0], ['#243a5e', '#f6d98a', 1], ['#101a3a', '#ffffff', 0], ['#f2b632', '#3a2412', 0]];
  function paintBoard(c, W, H, i) {
    var b = BOARD[i]; c.fillStyle = b[0]; c.fillRect(0, 0, W, H); var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.14)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = b[1]; c.lineWidth = 3; c.strokeRect(9, 9, W - 18, H - 18); fit(c, WORDS[i], W / 2, H / 2 + 3, W - 70, i === 10 ? 52 : 74, b[2] ? SERIF : FONT, b[1]);
    if (i === 10) { c.fillStyle = '#35d0c0'; c.fillRect(26, H / 2 - 3, 14, 6); c.fillRect(W - 40, H / 2 - 3, 14, 6); }
  }
  function paintRound(c, S, k) {
    var m = S / 2, R = S * 0.46; c.lineCap = 'round'; c.lineJoin = 'round';
    if (k === 2) { c.fillStyle = '#ffffff'; c.beginPath(); for (var i = 0; i < 8; i++) { var a = PI / 8 + i * PI / 4; c[i ? 'lineTo' : 'moveTo'](m + Math.cos(a) * R * 1.05, m + Math.sin(a) * R * 1.05); } c.closePath(); c.fill(); c.fillStyle = '#cf2a22'; c.beginPath(); for (i = 0; i < 8; i++) { a = PI / 8 + i * PI / 4; c[i ? 'lineTo' : 'moveTo'](m + Math.cos(a) * R * 0.95, m + Math.sin(a) * R * 0.95); } c.closePath(); c.fill(); fit(c, 'STOP', m, m + 2, S * 0.74, S * 0.34, FONT, '#ffffff'); return; }
    if (k === 3) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(m, m, R, 0, 7); c.fill(); c.fillStyle = '#1b62c4'; c.beginPath(); c.arc(m, m, R * 0.93, 0, 7); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = S * 0.11; c.beginPath(); c.moveTo(m, m + R * 0.55); c.lineTo(m, m - R * 0.3); c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(m, m - R * 0.72); c.lineTo(m - R * 0.38, m - R * 0.2); c.lineTo(m + R * 0.38, m - R * 0.2); c.closePath(); c.fill(); return; }
    c.fillStyle = '#d3261f'; c.beginPath(); c.arc(m, m, R, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(m, m, R * 0.76, 0, 7); c.fill();
    if (k === 1) { fit(c, '30', m, m + 3, S * 0.6, S * 0.5, FONT, '#16181a'); return; }
    c.strokeStyle = '#16181a'; c.lineWidth = S * 0.085; c.beginPath(); c.moveTo(m + R * 0.3, m + R * 0.5); c.lineTo(m + R * 0.3, m - R * 0.1); c.arc(m, m - R * 0.1, R * 0.3, 0, PI, true); c.lineTo(m - R * 0.3, m + R * 0.12); c.stroke();
    c.fillStyle = '#16181a'; c.beginPath(); c.moveTo(m - R * 0.3, m + R * 0.52); c.lineTo(m - R * 0.56, m + R * 0.1); c.lineTo(m - R * 0.04, m + R * 0.1); c.closePath(); c.fill();
    c.strokeStyle = '#d3261f'; c.lineWidth = S * 0.09; c.beginPath(); c.moveTo(m - R * 0.6, m - R * 0.6); c.lineTo(m + R * 0.6, m + R * 0.6); c.stroke();
  }
  var PLATES = ['ELM ST', 'MAPLE AVE', 'CURATOR WAY', 'STUDIO LN'];
  function paintPlate(c, W, H, i) { c.fillStyle = i % 2 ? '#1f4fa0' : '#1c7a44'; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.strokeRect(4, 4, W - 8, H - 8); fit(c, PLATES[i], W / 2, H / 2 + 2, W - 30, 36, FONT, '#ffffff'); }
  function paintVending(c, W, H) {
    var r = rng(3), i, j; c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, W, H); c.fillStyle = '#12324f'; c.fillRect(6, 6, W - 12, H * 0.58);
    for (j = 0; j < 3; j++) { c.fillStyle = '#eaf3f8'; c.fillRect(9, 9 + j * H * 0.19, W - 18, H * 0.17); for (i = 0; i < 8; i++) { var col = pick(r, ['#e03c31', '#f2a41c', '#2f86d6', '#3fae5a', '#7a4a2a', '#f4f0e6', '#b04ad0', '#17a8a0']); c.fillStyle = col; c.fillRect(13 + i * (W - 26) / 8, 14 + j * H * 0.19, (W - 26) / 8 - 4, H * 0.115); c.fillStyle = '#ffffff'; c.fillRect(15 + i * (W - 26) / 8, 12 + j * H * 0.19, (W - 26) / 8 - 8, 3); c.fillStyle = '#2a2a2a'; c.fillRect(15 + i * (W - 26) / 8, 9 + j * H * 0.19 + H * 0.142, (W - 26) / 8 - 8, 3); } }
    c.fillStyle = '#d6dbdc'; c.fillRect(6, H * 0.64, W - 12, H * 0.1); c.fillStyle = '#20262a'; c.fillRect(W * 0.62, H * 0.655, W * 0.26, H * 0.03); c.fillRect(W * 0.62, H * 0.7, W * 0.1, H * 0.025); fit(c, 'DRINKS', W * 0.32, H * 0.69, W * 0.44, 15, FONT, '#d23b2a');
    c.fillStyle = '#20262a'; c.fillRect(W * 0.14, H * 0.8, W * 0.72, H * 0.13); c.fillStyle = '#3a4248'; c.fillRect(W * 0.17, H * 0.82, W * 0.66, H * 0.09);
  }
  function paintHazard(c, W, H) { c.fillStyle = '#f5c518'; c.fillRect(0, 0, W, H); c.fillStyle = '#1a1a1a'; for (var i = -2; i < 6; i++) { c.beginPath(); c.moveTo(i * W / 3, H); c.lineTo(i * W / 3 + W / 6, H); c.lineTo(i * W / 3 + W / 6 + W / 2, 0); c.lineTo(i * W / 3 + W / 2, 0); c.closePath(); c.fill(); } }
  function paintPoster(c, W, H) { c.fillStyle = '#fff7e4'; c.fillRect(0, 0, W, H); c.fillStyle = '#d23b2a'; c.fillRect(0, 0, W, H * 0.24); fit(c, 'MENU', W / 2, H * 0.13, W * 0.8, 22, FONT, '#ffffff'); var r = rng(8); for (var i = 0; i < 5; i++) { c.fillStyle = pick(r, ['#f2a41c', '#3fae5a', '#7a4a2a', '#e9799a']); c.beginPath(); c.arc(W * 0.2, H * (0.36 + i * 0.125), 6, 0, 7); c.fill(); c.fillStyle = '#4a4038'; c.fillRect(W * 0.34, H * (0.345 + i * 0.125), W * 0.5, 3); c.fillRect(W * 0.34, H * (0.375 + i * 0.125), W * 0.32, 2); } }
  function paintTreeGrate(c, W, H) { c.fillStyle = '#4b4a47'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d1c1a'; var n = 9; for (var i = 0; i < n; i++) for (var j = 0; j < 2; j++) { c.fillRect(8 + i * (W - 16) / n + 2, 8 + j * (H / 2 - 4), (W - 16) / n - 5, H / 2 - 14); } c.fillStyle = '#4b4a47'; c.beginPath(); c.arc(W / 2, H / 2, W * 0.26, 0, 7); c.fill(); c.fillStyle = '#5a4634'; c.beginPath(); c.arc(W / 2, H / 2, W * 0.2, 0, 7); c.fill(); c.strokeStyle = '#7a7873'; c.lineWidth = 2.5; c.strokeRect(3, 3, W - 6, H - 6); }
  function paintBark(c, W, H) { var r = rng(12); c.fillStyle = '#6e5440'; c.fillRect(0, 0, W, H); for (var i = 0; i < 70; i++) { c.fillStyle = tone(pick(r, ['#4a3626', '#8a6c52', '#5c4634', '#9a8068']), 1, 0.6); c.fillRect(r() * W, r() * H, 1.5 + r() * 2.5, 8 + r() * 30); } }
  function paintWood(c, W, H) { var r = rng(14); for (var i = 0; i < 6; i++) { c.fillStyle = tone('#b8733a', 0.85 + r() * 0.3); c.fillRect(0, i * H / 6, W, H / 6 - 1.5); c.fillStyle = 'rgba(60,30,10,0.5)'; c.fillRect(0, (i + 1) * H / 6 - 1.5, W, 1.5); } speck(c, W, H, 200, r, ['#7a4520', '#e0a060'], 0.3, 2); }
  function paintPoleTex(c, W, H) { var r = rng(15); c.fillStyle = '#c9c4b8'; c.fillRect(0, 0, W, H); speck(c, W, H, 700, r, ['#8f8a7e', '#f0ece2', '#a59f92'], 0.4, 1.6); blotch(c, W, H, 6, r, ['#8a8478', '#e8e2d6'], 0.08, 0.2, 10, 40); }
  function paintLicence(c, W, H) { c.fillStyle = '#f4f2e6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#2a2a2a'; c.lineWidth = 1.5; c.strokeRect(1.5, 1.5, W - 3, H - 3); fit(c, 'MC 2026', W / 2, H / 2 + 1, W - 10, 16, FONT, '#1c2430'); }

  /* ================= painters: decals (1024 units, alpha) ================= */
  function wear(c, x, y, w, h, r, n, s) { c.save(); c.globalCompositeOperation = 'destination-out'; for (var i = 0; i < n; i++) { c.fillStyle = 'rgba(0,0,0,' + (0.25 + r() * 0.6) + ')'; var k = s * (0.4 + r()); c.fillRect(x + r() * w, y + r() * h, k * (1 + r() * 2), k); } c.restore(); }
  function paintManhole(c, S) {
    var m = S / 2, R = S * 0.44, i, r = rng(21), g = c.createRadialGradient(m, m, R * 0.9, m, m, S * 0.5); g.addColorStop(0, 'rgba(52,48,44,0.85)'); g.addColorStop(1, 'rgba(52,48,44,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S);
    c.fillStyle = '#8d877c'; c.beginPath(); c.arc(m, m, R, 0, 7); c.fill(); c.fillStyle = '#4a4641'; c.beginPath(); c.arc(m, m, R * 0.93, 0, 7); c.fill(); c.fillStyle = '#6f695f'; c.beginPath(); c.arc(m, m, R * 0.86, 0, 7); c.fill();
    c.strokeStyle = '#3a3733'; c.lineWidth = S * 0.012; for (i = 1; i <= 4; i++) { c.beginPath(); c.arc(m, m, R * 0.86 * i / 4.6, 0, 7); c.stroke(); }
    c.lineWidth = S * 0.01; for (i = 0; i < 24; i++) { var a = i * PI / 12; c.beginPath(); c.moveTo(m + Math.cos(a) * R * 0.2, m + Math.sin(a) * R * 0.2); c.lineTo(m + Math.cos(a) * R * 0.84, m + Math.sin(a) * R * 0.84); c.stroke(); }
    c.fillStyle = '#9a9488'; for (i = 0; i < 24; i++) for (var q = 1; q < 4; q++) { var a2 = (i + 0.5) * PI / 12, rr = R * (0.28 + q * 0.165); c.beginPath(); c.arc(m + Math.cos(a2) * rr, m + Math.sin(a2) * rr, S * 0.011, 0, 7); c.fill(); }
    c.fillStyle = '#56514a'; c.beginPath(); c.arc(m, m, R * 0.17, 0, 7); c.fill(); c.fillStyle = '#2a2826'; c.beginPath(); c.arc(m - R * 0.6, m, S * 0.014, 0, 7); c.arc(m + R * 0.6, m, S * 0.014, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(m, m, R, 0, 7); c.clip(); var sg = c.createLinearGradient(0, m - R, 0, m + R); sg.addColorStop(0, 'rgba(255,240,210,0.16)'); sg.addColorStop(1, 'rgba(0,0,0,0.2)'); c.fillStyle = sg; c.fillRect(0, 0, S, S); speck(c, S, S, 500, r, ['#2a2622', '#b8ae9c', '#7a5a3c'], 0.35, 3); c.restore();
  }
  function paintGrate(c, W, H) { c.fillStyle = 'rgba(40,38,36,0.9)'; c.fillRect(0, 0, W, H); c.fillStyle = '#777168'; c.fillRect(6, 6, W - 12, H - 12); c.fillStyle = '#15130f'; var n = 11; for (var j = 0; j < n; j++) for (var i = 0; i < 2; i++) c.fillRect(16 + i * (W - 26) / 2, 16 + j * (H - 30) / n, (W - 26) / 2 - 8, (H - 30) / n - 7); c.strokeStyle = '#9b9488'; c.lineWidth = 3; c.strokeRect(7, 7, W - 14, H - 14); var r = rng(4); speck(c, W, H, 200, r, ['#7a5a3c', '#2a2622'], 0.3, 3); }
  function paintPaint(c, W, H, col, seed) { var r = rng(seed); c.fillStyle = col; c.fillRect(0, 0, W, H); speck(c, W, H, 300, r, ['#b9b4a8'], 0.35, 4); wear(c, 0, 0, W, H, r, 260, 4); }
  function paintArrow(c, W, H) { var r = rng(6); c.fillStyle = '#f2f0e8'; c.beginPath(); c.moveTo(W / 2, 8); c.lineTo(W - 20, H * 0.36); c.lineTo(W * 0.62, H * 0.36); c.lineTo(W * 0.62, H - 8); c.lineTo(W * 0.38, H - 8); c.lineTo(W * 0.38, H * 0.36); c.lineTo(20, H * 0.36); c.closePath(); c.fill(); wear(c, 0, 0, W, H, r, 220, 4); }
  function paintPatch(c, W, H, v) {
    var r = rng(30 + v), i; c.fillStyle = v ? 'rgba(92,90,86,0.6)' : 'rgba(44,43,44,0.5)'; c.beginPath(); var n = 40; for (i = 0; i < n; i++) { var t = i / n, px, py, j = 5 + r() * 7; if (t < 0.25) { px = 14 + (W - 28) * t * 4; py = j; } else if (t < 0.5) { px = W - j; py = 14 + (H - 28) * (t - 0.25) * 4; } else if (t < 0.75) { px = W - 14 - (W - 28) * (t - 0.5) * 4; py = H - j; } else { px = j; py = H - 14 - (H - 28) * (t - 0.75) * 4; } c[i ? 'lineTo' : 'moveTo'](px, py); } c.closePath(); c.fill();
    c.strokeStyle = 'rgba(16,15,15,0.8)'; c.lineWidth = v ? 4 : 2.5; c.stroke(); c.save(); c.clip(); speck(c, W, H, 700, r, v ? ['#8a8680', '#4a4846'] : ['#4a4848', '#141414'], 0.5, 2.5); c.restore();
  }
  function paintStain(c, S, v) { var r = rng(50 + v), n = v ? 9 : 4; for (var i = 0; i < n; i++) { var x = S * (0.3 + r() * 0.4), y = S * (0.3 + r() * 0.4), s = S * (0.12 + r() * 0.2), g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(18,15,14,' + (0.3 + r() * 0.25) + ')'); g.addColorStop(0.6, 'rgba(18,15,14,0.14)'); g.addColorStop(1, 'rgba(18,15,14,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S); } }
  function paintCrack(c, W, H, v) { var r = rng(60 + v), y = H / 2, x = 6; c.strokeStyle = 'rgba(14,13,13,0.85)'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, y); while (x < W - 10) { x += 6 + r() * 16; y += (r() - 0.5) * 20; y = Math.max(14, Math.min(H - 14, y)); c.lineTo(x, y); if (r() < 0.14) { c.lineTo(x + 8 + r() * 14, y + (r() - 0.5) * 44); c.moveTo(x, y); } } c.stroke(); }

  /* ================= painters: sidewalk cross-section (1024 units = 3.2 m; kerb at the bottom edge) ================= */
  function paintWalk(c, h, S) {
    var r = rng(71), u = S / 32, i, j, pav = ['#cc7752', '#dc8e66', '#bb6341', '#e6a882', '#d3845c', '#ecc9a4', '#ad5c3e', '#da9673', '#c56a4a', '#e2b08c'];
    c.fillStyle = '#7d6a5a'; c.fillRect(0, 0, S, S); h.fillStyle = grey(60); h.fillRect(0, 0, S, S);
    for (j = -1; j < 26; j++) for (i = 0; i < 32; i++) {
      var m = (((i - j) % 4) + 4) % 4, w = 0, hh = 0; if (m === 0) { w = 2; hh = 1; } else if (m === 3) { w = 1; hh = 2; } else continue;
      var col = tone(pick(r, pav), 0.9 + r() * 0.2), hv = grey(170 + r() * 50), g = u * 0.055;
      for (var q = 0; q < 2; q++) { var px = (i - q * 32) * u; if (px + w * u < 0) continue; c.fillStyle = col; c.fillRect(px + g, j * u + g, w * u - 2 * g, hh * u - 2 * g); h.fillStyle = hv; h.fillRect(px + g * 1.4, j * u + g * 1.4, w * u - 2.8 * g, hh * u - 2.8 * g); }
    }
    /* tactile strip, 1.4–1.72 m from the kerb */
    var ty = S - 1.72 * 320 * S / 1024, th = 0.32 * 320 * S / 1024, tw = S / 10;
    for (i = 0; i < 10; i++) { c.fillStyle = tone('#f4c21c', 0.92 + r() * 0.12); c.fillRect(i * tw + 1, ty + 1, tw - 2, th - 2); h.fillStyle = grey(150); h.fillRect(i * tw + 1, ty + 1, tw - 2, th - 2); for (j = 0; j < 4; j++) { c.fillStyle = '#ffdc4a'; c.fillRect(i * tw + tw * 0.1, ty + th * (0.13 + j * 0.22), tw * 0.8, th * 0.09); c.fillStyle = 'rgba(120,80,0,0.35)'; c.fillRect(i * tw + tw * 0.1, ty + th * (0.22 + j * 0.22), tw * 0.8, th * 0.03); h.fillStyle = grey(245); h.fillRect(i * tw + tw * 0.1, ty + th * (0.13 + j * 0.22), tw * 0.8, th * 0.09); } }
    /* cream slabs 0.2–0.6 m, kerb stones 0–0.2 m */
    var sy = S - 0.6 * 320 * S / 1024, sh = 0.4 * 320 * S / 1024;
    for (i = 0; i < 8; i++) { c.fillStyle = tone(pick(r, ['#ead9b8', '#e2cfa8', '#f0e2c6', '#dcc7a2']), 0.95 + r() * 0.1); c.fillRect(i * S / 8 + 1.2, sy + 1.2, S / 8 - 2.4, sh - 2.4); h.fillStyle = grey(200); h.fillRect(i * S / 8 + 2, sy + 2, S / 8 - 4, sh - 4); }
    var ky = S - 0.2 * 320 * S / 1024, kh = S - ky;
    for (i = 0; i < 4; i++) { c.fillStyle = tone('#d4cfc4', 0.93 + r() * 0.12); c.fillRect(i * S / 4 + 1, ky + 1, S / 4 - 2, kh - 1); h.fillStyle = grey(225); h.fillRect(i * S / 4 + 2, ky + 2, S / 4 - 4, kh - 2); }
    c.save(); c.beginPath(); c.rect(0, ky, S, kh); c.clip(); speck(c, S, S, 3000, r, ['#9a958a', '#f4f1ea', '#b8b2a6'], 0.5, 1.6); c.restore();
    speck(c, S, S, 2600, r, ['#5a4030', '#fff0dc'], 0.14, 1.6); blotch(c, S, S, 14, r, ['#3a2a20', '#fff2e0'], 0.03, 0.08, S * 0.06, S * 0.2);
  }
  function paintLeaf(c, S, tier) {
    var r = rng(88), q, i;
    for (q = 0; q < 4; q++) { var ox = (q % 2) * S / 2, oy = Math.floor(q / 2) * S / 2, m = S / 4, n = 46 + q * 6;
      for (i = 0; i < n; i++) { var a = r() * 6.283, d = Math.sqrt(r()) * m * 0.8, x = ox + m + Math.cos(a) * d, y = oy + m + Math.sin(a) * d, l = m * (0.2 + r() * 0.16), k = 0.62 + r() * 0.5; c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = tone(pick(r, ['#ffffff', '#f0ffd8', '#d8f0c0', '#fff8c8']), k); c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.62, l, 0); c.quadraticCurveTo(0, l * 0.62, -l, 0); c.fill(); c.strokeStyle = 'rgba(60,90,40,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); c.restore(); } }
  }
  function paintTower(c, W, H) {
    var r = rng(17), g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#a9d4f2'); g.addColorStop(0.5, '#5f9fd4'); g.addColorStop(1, '#3f7fbd'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    var nx = 8, ny = 16, i, j; for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { c.fillStyle = 'rgba(' + (r() < 0.2 ? '255,255,255,' + (0.1 + r() * 0.25) : '10,40,90,' + (r() * 0.22)) + ')'; c.fillRect(i * W / nx, j * H / ny, W / nx, H / ny); }
    c.fillStyle = 'rgba(235,245,252,0.75)'; for (i = 0; i <= nx; i++) c.fillRect(i * W / nx - 0.8, 0, 1.6, H); for (j = 0; j <= ny; j++) c.fillRect(0, j * H / ny - 1.2, W, 2.4);
  }

  /* ================= init: atlases + shared materials ================= */
  var A = Town.A = {}, P = Town.P = {}, D = Town.D = {}, M = Town.M = {}, LEAFUV = [];
  Town.words = WORDS; Town.signals = []; Town.tier = 2; Town.ready = false;
  Town.init = function (o) {
    o = o || {}; if (Town.ready) return Town;
    var tier = Town.tier = o.tier == null ? 2 : o.tier, rnd = o.renderer, an = rnd ? Math.min(rnd.capabilities.getMaxAnisotropy(), tier === 2 ? 8 : tier === 1 ? 4 : 2) : 1, i;
    texBytes = 0;
    /* facade atlas */
    var fa = new Atlas(tier === 2 ? 2048 : 1024, 1024, tier > 0, 512, 1.5);
    A.brick = [fa.cell(0, 0, 256, 256, function (c, h, o2, W, H) { paintBrick(c, h, W, H, ['#b5482e', '#c2553a', '#a84028', '#cc6442', '#b85034', '#9c3a26'], '#d9c8b4', 1); }, true),
      fa.cell(256, 0, 256, 256, function (c, h, o2, W, H) { paintBrick(c, h, W, H, ['#cf7a45', '#d98a52', '#c46e3c', '#e09a62', '#c97843'], '#ead9c0', 2); }, true),
      fa.cell(512, 0, 256, 256, function (c, h, o2, W, H) { paintBrick(c, h, W, H, ['#7e4a36', '#8a5540', '#70402f', '#94604a'], '#cdbba6', 3); }, true)];
    A.plaster = fa.cell(768, 0, 256, 256, function (c, h, o2, W, H) { paintPlaster(c, h, W, H, 4); }, true);
    A.concrete = fa.cell(0, 256, 256, 256, function (c, h, o2, W, H) { paintConcrete(c, h, W, H); }, true);
    A.roof = fa.cell(256, 256, 256, 256, function (c, h, o2, W, H) { paintRoof(c, h, W, H); }, true);
    A.shutter = fa.cell(512, 256, 256, 256, function (c, h, o2, W, H) { o2.fillStyle = 'rgb(0,110,160)'; o2.fillRect(0, 0, 256, 256); paintShutter(c, h, W, H); }, true);
    var aw = [['#d8372c', '#fbf6ea'], ['#1f8a5a', '#fbf6ea'], ['#1f9aa6', '#17808c'], ['#f2a81e', '#fbf6ea']], ap = [[768, 256], [896, 256], [768, 768], [896, 768]];
    A.awn = aw.map(function (a, k) { return fa.cell(ap[k][0], ap[k][1], 128, 128, function (c, h, o2, W, H) { paintAwning(c, W, H, a[0], a[1]); }, true); });
    var wr = fa.cell(768, 384, 128, 128, function (c, h, o2, W, H) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); }); A.white = [(wr[0] + wr[2]) / 2, (wr[1] + wr[3]) / 2];
    A.ac = fa.cell(896, 384, 128, 128, function (c, h, o2, W, H) { paintAC(c, W, H); });
    A.win = []; for (i = 0; i < 6; i++) (function (v) { A.win.push(fa.cell(v * 128, 512, 128, 256, function (c, h, o2, W, H) { paintWindow(c, h, o2, W, H, v); })); })(i);
    A.door = [0, 1].map(function (v) { return fa.cell(768 + v * 128, 512, 128, 256, function (c, h, o2, W, H) { paintDoor(c, h, o2, W, H, v); }); });
    A.shop = [0, 1].map(function (v) { return fa.cell(v * 256, 768, 256, 256, function (c, h, o2, W, H) { paintShop(c, h, o2, W, H, v); }); });
    A.ribbon = fa.cell(512, 768, 256, 128, function (c, h, o2, W, H) { paintRibbon(c, h, o2, W, H); });
    A.riser = fa.cell(512, 896, 256, 128, function (c, h, o2, W, H) { o2.fillStyle = 'rgb(0,90,0)'; o2.fillRect(0, 0, 256, 128); paintRiser(c, h, W, H); }, true);
    paintExtra(fa);
    var ft = tex(fa.cv, true, an), fo = tex(fa.ov, false, 1), fn = tier > 0 ? tex(normalFromHeight(fa.hv, 1024, 3.2), false, an) : null;
    M.facade = new T.MeshStandardMaterial({ map: ft, normalMap: fn, roughnessMap: fo, metalnessMap: fo, roughness: 1, metalness: 1, vertexColors: true, envMapIntensity: 1.1 });
    fa.hv = fa.h = null;
    /* prop + sign atlas */
    var pa = new Atlas(tier === 2 ? 2048 : tier === 1 ? 1024 : 512, 1024);
    P.board = {}; P.boardBg = {}; WORDS.forEach(function (w, k) { P.board[w] = pa.cell((k % 2) * 512, Math.floor(k / 2) * 128, 512, 128, function (c, h, o2, W, H) { paintBoard(c, W, H, k); }); P.boardBg[w] = BOARD[k][0]; });
    P.round = {}; ['noU', 'speed30', 'stop', 'oneway'].forEach(function (n, k) { P.round[n] = pa.cell(k * 128, 768, 128, 128, function (c) { paintRound(c, 128, k); }); });
    P.plate = PLATES.map(function (n, k) { return pa.cell(512 + (k % 2) * 256, 768 + Math.floor(k / 2) * 64, 256, 64, function (c, h, o2, W, H) { paintPlate(c, W, H, k); }); });
    var pw = pa.cell(0, 896, 64, 64, function (c) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64); }); P.white = [(pw[0] + pw[2]) / 2, (pw[1] + pw[3]) / 2];
    P.hazard = pa.cell(64, 896, 64, 64, function (c) { paintHazard(c, 64, 64); });
    P.licence = pa.cell(0, 960, 64, 32, function (c) { paintLicence(c, 64, 32); });
    P.vending = pa.cell(128, 896, 128, 128, function (c) { paintVending(c, 128, 128); });
    P.poster = pa.cell(256, 896, 96, 128, function (c) { paintPoster(c, 96, 128); });
    P.treeGrate = pa.cell(352, 896, 128, 128, function (c) { paintTreeGrate(c, 128, 128); });
    P.bark = pa.cell(480, 896, 64, 128, function (c) { paintBark(c, 64, 128); });
    P.wood = pa.cell(544, 896, 128, 128, function (c) { paintWood(c, 128, 128); });
    P.pole = pa.cell(672, 896, 96, 128, function (c) { paintPoleTex(c, 96, 128); });
    P.ac = pa.cell(768, 896, 128, 128, function (c) { paintAC(c, 128, 128); });
    P.soil = pa.cell(896, 896, 128, 128, function (c) { var r = rng(2); c.fillStyle = '#4a3626'; c.fillRect(0, 0, 128, 128); speck(c, 128, 128, 500, r, ['#2e2118', '#6e553c', '#3f6b2a'], 0.7, 3); });
    var pt = tex(pa.cv, true, an);
    M.prop = new T.MeshStandardMaterial({ map: pt, vertexColors: true, roughness: 0.6, metalness: 0.06, envMapIntensity: 0.9 });
    M.glow = new T.MeshBasicMaterial({ map: pt, vertexColors: true, toneMapped: false });
    M.signal = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    M.paint = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
    M.glass = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 });
    /* decals */
    var da = new Atlas(tier === 0 ? 512 : 1024, 1024);
    D.manhole = da.cell(0, 0, 384, 384, function (c) { paintManhole(c, 384); });
    D.grate = da.cell(384, 0, 192, 384, function (c) { paintGrate(c, 192, 384); });
    D.white = da.cell(576, 0, 192, 192, function (c) { paintPaint(c, 192, 192, '#f4f2ea', 3); });
    D.yellow = da.cell(576, 192, 192, 192, function (c) { paintPaint(c, 192, 192, '#f2c21c', 5); });
    D.arrow = da.cell(768, 0, 256, 384, function (c) { paintArrow(c, 256, 384); });
    D.patch = [da.cell(0, 384, 384, 256, function (c) { paintPatch(c, 384, 256, 0); }), da.cell(384, 384, 256, 256, function (c) { paintPatch(c, 256, 256, 1); })];
    D.stain = [da.cell(640, 384, 192, 192, function (c) { paintStain(c, 192, 0); }), da.cell(832, 384, 192, 192, function (c) { paintStain(c, 192, 1); })];
    D.crack = [da.cell(0, 640, 512, 128, function (c) { paintCrack(c, 512, 128, 0); }), da.cell(512, 640, 512, 128, function (c) { paintCrack(c, 512, 128, 1); })];
    D.cover = da.cell(0, 768, 192, 192, function (c) { c.fillStyle = '#5d5952'; c.fillRect(0, 0, 192, 192); c.fillStyle = '#7d776c'; for (var a = 0; a < 8; a++) for (var b = 0; b < 8; b++) if ((a + b) % 2) c.fillRect(12 + a * 21, 12 + b * 21, 19, 19); c.strokeStyle = '#2a2826'; c.lineWidth = 5; c.strokeRect(5, 5, 182, 182); c.fillStyle = '#2a2826'; c.fillRect(20, 92, 24, 8); c.fillRect(148, 92, 24, 8); });
    M.decal = new T.MeshStandardMaterial({ map: tex(da.cv, true, an), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.9, metalness: 0, vertexColors: true });
    /* sidewalk */
    var WS = tier === 0 ? 512 : 1024, wc = mkCanvas(WS, WS), wh = mkCanvas(WS, WS); paintWalk(wc.getContext('2d'), wh.getContext('2d'), WS);
    M.walk = new T.MeshStandardMaterial({ map: tex(wc, true, an, true), normalMap: tier > 0 ? tex(normalFromHeight(wh, 512, 2.6), false, an, true) : null, roughness: 0.86, metalness: 0, vertexColors: true });
    /* leaves */
    var LS = tier === 0 ? 256 : 512, lc = mkCanvas(LS, LS); paintLeaf(lc.getContext('2d'), LS, tier);
    M.leaf = new T.MeshStandardMaterial({ map: tex(lc, true, 1), alphaTest: 0.4, vertexColors: true, roughness: 0.78, metalness: 0 });
    for (i = 0; i < 4; i++) LEAFUV.push([(i % 2) * 0.5 + 0.01, 1 - (Math.floor(i / 2) + 1) * 0.5 + 0.01, (i % 2 + 1) * 0.5 - 0.01, 1 - Math.floor(i / 2) * 0.5 - 0.01]);
    /* towers */
    var tc = mkCanvas(128, 256); paintTower(tc.getContext('2d'), 128, 256);
    M.tower = new T.MeshStandardMaterial({ map: tex(tc, true, an, true), roughness: 0.28, metalness: 0.25, envMapIntensity: 1.2 });
    Town.textureBytes = Math.round(texBytes); Town.ready = true; return Town;
  };

  /* ================= prop parts ================= */
  var _v1 = new T.Vector3(), _v2 = new T.Vector3(), _q = new T.Quaternion(), _m = new T.Matrix4(), _s1 = new T.Vector3(1, 1, 1), _up = new T.Vector3(0, 1, 0);
  function PB() { return new Buf(P.white); }
  /* rod from a to c; r at a, r2 at c; uv rect wraps a texture round it */
  function rod(b, a, c, r, col, n, r2, uv) {
    _v1.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); var l = _v1.length(); _q.setFromUnitVectors(_up, _v1.normalize()); _m.compose(_v2.set((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2), _q, _s1);
    b.addGeo(uv ? new T.CylinderGeometry(r2 == null ? r : r2, r, l, n || 6, 1, true) : K.cyl(r2 == null ? r : r2, r, l, n || 6), _m, col, uv); return b;
  }
  var INS = [[0.02, 0], [0.05, 0.02], [0.03, 0.05], [0.06, 0.08], [0.03, 0.11], [0.05, 0.14], [0.02, 0.17], [0, 0.17]];
  function leafCards(buf, c, rad, n, size, R, dark, light, flat) {
    dark = colr(dark); light = colr(light);
    for (var i = 0; i < n; i++) {
      var th = R() * 6.283, y = R() * 1.55 - 0.55, s = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))), dx = Math.cos(th) * s, dz = Math.sin(th) * s, k = 0.7 + R() * 0.36;
      var px = c[0] + dx * rad[0] * k, py = c[1] + Math.min(1, y) * rad[1] * k, pz = c[2] + dz * rad[2] * k, nx = dx, ny = Math.min(1, y) + 0.45, nz = dz, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      var fx = dx + (R() - 0.5) * 0.9, fy = y * (flat || 1) + (R() - 0.5) * 0.9, fz = dz + (R() - 0.5) * 0.9, ax = R() - 0.5, ay = R() - 0.5, az = R() - 0.5;
      var rx = fy * az - fz * ay, ry = fz * ax - fx * az, rz = fx * ay - fy * ax; l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1; rx /= l; ry /= l; rz /= l;
      var ux = fy * rz - fz * ry, uy = fz * rx - fx * rz, uz = fx * ry - fy * rx; l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
      var h = size * (0.75 + R() * 0.5) / 2, t = Math.max(0, Math.min(1, 0.45 + Math.min(1, y) * 0.5 + (R() - 0.5) * 0.45)), col = [dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t, dark[2] + (light[2] - dark[2]) * t], uv = LEAFUV[Math.floor(R() * 4) % 4], N = [nx, ny, nz];
      var a = [px - rx * h - ux * h, py - ry * h - uy * h, pz - rz * h - uz * h], b = [px + rx * h - ux * h, py + ry * h - uy * h, pz + rz * h - uz * h], cc = [px + rx * h + ux * h, py + ry * h + uy * h, pz + rz * h + uz * h], d = [px - rx * h + ux * h, py - ry * h + uy * h, pz - rz * h + uz * h];
      buf.quad(a, b, cc, d, uv, col, null, N); buf.quad(b, a, d, cc, [uv[2], uv[1], uv[0], uv[3]], col, null, N);
    }
  }
  function mkPole(variant) {
    var b = PB(), steel = 0x6a6f72, arm = 0x5d554c, can = 0xc9cecb, i;
    b.g(new T.CylinderGeometry(0.125, 0.185, 9.3, 12, 1, true), 0xffffff, [0, 4.65, 0], null, null, P.pole); b.g(K.cyl(0.125, 0.125, 0.02, 12), 0xcfc9bc, [0, 9.3, 0]);
    b.g(new T.CylinderGeometry(0.192, 0.2, 1.0, 12, 1, true), 0xffffff, [0, 1.2, 0], null, null, P.hazard);
    for (i = 0; i < (Town.tier ? 12 : 6); i++) b.g(K.cyl(0.011, 0.011, 0.2, Town.tier ? 4 : 3), steel, [(i % 2 ? 1 : -1) * 0.2, 2.5 + i * 0.5, 0], [0, 0, PI / 2]);
    b.g(K.box(0.1, 0.1, 2.3), arm, [0.13, 8.75, 0]); rod(b, [0.13, 8.72, 0.7], [0.1, 8.25, 0], 0.016, steel, 4); rod(b, [0.13, 8.72, -0.7], [0.1, 8.25, 0], 0.016, steel, 4);
    b.g(K.box(0.09, 0.09, 1.7), arm, [0.13, 7.85, 0]);
    var at = [[0.13, 8.8, -1.0], [0.13, 8.8, -0.42], [0.13, 8.8, 1.0], [0.13, 7.9, -0.75], [0.13, 7.9, 0.75]];
    for (i = 0; i < at.length; i++) { b.g(K.lathe(INS, Town.tier ? 8 : 5), 0xf2efe6, at[i]); at[i] = [at[i][0], at[i][1] + 0.16, at[i][2]]; }
    if (!variant) for (i = 0; i < 2; i++) { var sx = i ? -0.42 : 0.42, sy = i ? 6.35 : 6.9; b.g(K.cyl(0.26, 0.26, 0.78, 14), can, [sx, sy, 0]); b.g(K.sph(0.26, 12, 6), 0xd9dedb, [sx, sy + 0.39, 0], null, [1, 0.3, 1]); b.g(K.box(0.3, 0.07, 0.07), steel, [sx * 0.5, sy + 0.2, 0]); b.g(K.box(0.3, 0.07, 0.07), steel, [sx * 0.5, sy - 0.2, 0]); b.g(K.lathe(INS, Town.tier ? 8 : 5), 0xf2efe6, [sx - 0.08, sy + 0.44, 0.08], null, 0.8); b.g(K.lathe(INS, Town.tier ? 8 : 5), 0xf2efe6, [sx + 0.08, sy + 0.44, -0.08], null, 0.8); rod(b, [sx - 0.08, sy + 0.58, 0.08], [0.13, 7.9, 0.3 * (i ? -1 : 1)], 0.012, 0x222426, 3); for (var f = 0; f < 6; f++) b.g(K.box(0.02, 0.5, 0.1), 0xb4bab7, [sx + Math.cos(f * PI / 3) * 0.28, sy - 0.05, Math.sin(f * PI / 3) * 0.28], [0, -f * PI / 3 + PI / 2, 0]); }
    b.g(K.rbox(0.24, 0.32, 0.14, 0.02), 0x8f979a, [0, 5.75, 0.2]); b.g(K.box(0.05, 0.05, 0.3), steel, [0, 6.22, 0.2]);
    b.box(-0.07, 1.95, 0.17, 0.07, 2.2, 0.185, 0xf4f1e6, 'xXYZ'); b.box(-0.05, 2.05, 0.185, 0.05, 2.1, 0.187, 0x2a4a9a, 'Z');
    at.push([0, 6.22, 0.36]);
    return { prop: b, attach: at };
  }
  function mkLamp() {
    var b = PB(), g = PB(), grey1 = 0xaab2b4;
    b.g(K.cyl(0.065, 0.1, 6.8, 10), grey1, [0, 3.4, 0]); b.g(K.cyl(0.125, 0.15, 0.8, 10), 0x7c8588, [0, 0.4, 0]); b.g(K.cyl(0.08, 0.08, 0.1, 10), 0x7c8588, [0, 6.75, 0]);
    b.addGeo(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0, 6.7, 0), new T.Vector3(0, 8.7, 0.45), new T.Vector3(0, 8.05, 2.55)), 12, 0.045, 6, false), null, grey1);
    b.g(K.sph(1, 14, 8), 0xc3cacc, [0, 7.98, 2.9], [0.12, 0, 0], [0.21, 0.1, 0.44]); g.g(K.sph(1, 12, 6), [1, 0.97, 0.86], [0, 7.92, 2.92], [0.12, 0, 0], [0.16, 0.06, 0.36]);
    return { prop: b, glow: g };
  }
  function mkTraffic(dir) {
    dir = dir || -1; var b = PB(), dk = 0x596268, hd = 0x2a2f33, lamps = [], i;
    b.g(K.cyl(0.085, 0.11, 6.4, 10), dk, [0, 3.2, 0]); b.g(K.cyl(0.15, 0.17, 0.5, 10), 0x474e53, [0, 0.25, 0]); b.g(K.sph(0.09, 8, 6), dk, [0, 6.4, 0]);
    rod(b, [0, 5.9, 0], [0, 5.9, 4.7], 0.07, dk, 8, 0.05); rod(b, [0, 6.35, 0], [0, 5.95, 2.7], 0.018, dk, 4);
    b.g(K.rbox(0.26, 0.46, 1.36, 0.04), hd, [dir * 0.2, 5.9, 3.55]); b.g(K.box(0.1, 0.08, 0.08), dk, [dir * 0.06, 5.9, 3.55]);
    b.box(Math.min(dir * 0.2, dir * 0.22) - 0.005, 5.6, 2.8, Math.max(dir * 0.2, dir * 0.22) + 0.005, 6.2, 4.3, 0xf2f2ee, 'xXYzZy');
    var roles = ['g', 'a', 'r'];
    for (i = 0; i < 3; i++) { var z = 3.55 + (i - 1) * 0.43, l = PB(); l.g(new T.CircleGeometry(0.145, 18), WHITE, [dir * 0.335, 5.9, z], [0, dir * PI / 2, 0]); lamps.push({ buf: l, role: roles[i] }); b.g(K.cyl(0.165, 0.165, 0.2, 12, true), 0x1b1e20, [dir * 0.42, 5.9, z], [0, 0, PI / 2]); b.g(K.cyl(0.165, 0.165, 0.2, 12, true), 0x1b1e20, [dir * 0.42, 5.9, z], [0, 0, PI / 2], [1, -1, 1]); }
    b.g(K.rbox(0.3, 0.64, 0.2, 0.03), hd, [0, 2.75, 0.2]);
    var pr = PB(); pr.g(new T.PlaneGeometry(0.21, 0.21), WHITE, [0, 2.9, 0.305]); lamps.push({ buf: pr, role: 'ps' }); var pg = PB(); pg.g(new T.PlaneGeometry(0.21, 0.21), WHITE, [0, 2.6, 0.305]); lamps.push({ buf: pg, role: 'pg' });
    b.g(K.rbox(0.13, 0.22, 0.1, 0.02), 0xf2c21c, [0, 1.15, 0.14]); b.g(K.cyl(0.025, 0.025, 0.03, 8), 0xd23b2a, [0, 1.15, 0.2], [PI / 2, 0, 0]);
    return { prop: b, lamps: lamps };
  }
  function mkSign(kind) {
    var b = PB(), pc = 0xb8bec0;
    if (kind === 'name' || kind === 'name2') {
      var k = kind === 'name' ? 0 : 2; b.g(K.cyl(0.035, 0.035, 3.3, 8), pc, [0, 1.65, 0]); b.g(K.sph(0.05, 8, 6), pc, [0, 3.3, 0]);
      b.quad([-0.45, 2.95, 0.012], [0.45, 2.95, 0.012], [0.45, 3.18, 0.012], [-0.45, 3.18, 0.012], P.plate[k]); b.quad([0.45, 2.95, -0.012], [-0.45, 2.95, -0.012], [-0.45, 3.18, -0.012], [0.45, 3.18, -0.012], P.plate[k]);
      b.quad([0.012, 2.68, 0.45], [0.012, 2.68, -0.45], [0.012, 2.91, -0.45], [0.012, 2.91, 0.45], P.plate[k + 1]); b.quad([-0.012, 2.68, -0.45], [-0.012, 2.68, 0.45], [-0.012, 2.91, 0.45], [-0.012, 2.91, -0.45], P.plate[k + 1]);
      return { prop: b };
    }
    b.g(K.cyl(0.03, 0.03, 3.0, 8), pc, [0, 1.5, 0]);
    var oct = kind === 'stop', geo = function () { return oct ? new T.CircleGeometry(0.37, 8, PI / 8) : new T.CircleGeometry(0.33, 24); };
    b.g(geo(), 0xffffff, [0.036, 2.6, 0], [0, PI / 2, 0], null, P.round[kind] || P.round.noU); b.g(geo(), 0x9aa0a2, [0.032, 2.6, 0], [0, -PI / 2, 0]);
    if (kind === 'noU' || kind === 'speed30') { b.quad([0.036, 1.98, 0.2], [0.036, 1.98, -0.2], [0.036, 2.17, -0.2], [0.036, 2.17, 0.2], null, 0xf6f4ec); b.quad([0.037, 2.05, 0.14], [0.037, 2.05, -0.14], [0.037, 2.07, -0.14], [0.037, 2.07, 0.14], null, 0x22262a); b.quad([0.037, 2.1, 0.14], [0.037, 2.1, -0.14], [0.037, 2.12, -0.14], [0.037, 2.12, 0.14], null, 0x22262a); b.quad([0.032, 1.98, -0.2], [0.032, 1.98, 0.2], [0.032, 2.17, 0.2], [0.032, 2.17, -0.2], null, 0x9aa0a2); }
    return { prop: b };
  }
  function mkHydrant() {
    var b = PB(), red = 0xe3291d, dk = 0xb51d14;
    b.g(K.lathe([[0.19, 0], [0.19, 0.05], [0.135, 0.07], [0.125, 0.5], [0.155, 0.52], [0.155, 0.56], [0.125, 0.58], [0.12, 0.64], [0.09, 0.72], [0.045, 0.76], [0.045, 0.82], [0, 0.82]], 16), red);
    b.g(K.cyl(0.06, 0.06, 0.42, 10), red, [0, 0.42, 0], [0, 0, PI / 2]); b.g(K.cyl(0.078, 0.078, 0.06, 8), dk, [0.23, 0.42, 0], [0, 0, PI / 2]); b.g(K.cyl(0.078, 0.078, 0.06, 8), dk, [-0.23, 0.42, 0], [0, 0, PI / 2]);
    b.g(K.cyl(0.085, 0.085, 0.22, 12), red, [0, 0.38, 0.13], [PI / 2, 0, 0]); b.g(K.cyl(0.1, 0.1, 0.06, 8), dk, [0, 0.38, 0.26], [PI / 2, 0, 0]); b.g(K.cyl(0.035, 0.035, 0.05, 5), dk, [0, 0.845, 0]);
    for (var i = 0; i < 8; i++) b.g(K.cyl(0.014, 0.014, 0.03, 5), dk, [Math.cos(i * PI / 4) * 0.165, 0.06, Math.sin(i * PI / 4) * 0.165]);
    return { prop: b };
  }
  function mkBin(colour) {
    var blue = colour === 'blue', body = colour === 'green' || colour == null ? 0x2f8a4a : blue ? 0x2a6fc0 : colour, h = blue ? 0.74 : 1.02, t = blue ? 0.26 : 0.29, a = t * 0.84, b = PB(), i;
    var bt = [[-a, 0, a], [a, 0, a], [a, 0, -a], [-a, 0, -a]], tp = [[-t, h, t], [t, h, t], [t, h, -t], [-t, h, -t]];
    for (i = 0; i < 4; i++) { var j = (i + 1) % 4; b.quad(bt[i], bt[j], tp[j], tp[i], null, body); var mx = (bt[i][0] + bt[j][0]) / 2, mz = (bt[i][2] + bt[j][2]) / 2; b.g(K.box(i % 2 ? 0.02 : 0.05, h * 0.8, i % 2 ? 0.05 : 0.02), mul(body, 0.8), [mx * 1.09, h * 0.5, mz * 1.09]); }
    b.g(K.rbox(t * 2 + 0.07, 0.08, t * 2 + 0.07, 0.03), mul(body, 1.18), [0, h + 0.035, 0]); b.g(K.rbox(t * 1.2, 0.05, t * 1.2, 0.02), mul(body, 1.05), [0, h + 0.09, 0]); b.g(K.box(0.2, 0.03, 0.04), mul(body, 0.7), [0, h + 0.02, t + 0.05]);
    return { prop: b };
  }
  function mkCone() {
    var b = PB(), or = 0xff6a1a, wh = 0xf6f4ee, segs = [[0.035, 0.26, or], [0.26, 0.38, wh], [0.38, 0.5, or], [0.5, 0.58, wh], [0.58, 0.72, or]], rr = function (y) { return 0.14 - (y - 0.035) * 0.1606; };
    b.g(K.box(0.38, 0.035, 0.38), 0xe85a12, [0, 0.0175, 0]);
    segs.forEach(function (s) { b.g(K.cyl(rr(s[1]), rr(s[0]), s[1] - s[0], 12, true), s[2], [0, (s[0] + s[1]) / 2, 0]); }); b.g(K.cyl(0.03, 0.03, 0.01, 8), or, [0, 0.72, 0]);
    return { prop: b };
  }
  function mkPlanter(variant, seed) {
    var b = PB(), l = new Buf([0.25, 0.75]), R = rng(seed || 5), tier = Town.tier;
    if (variant === 1) {
      b.g(K.lathe([[0.2, 0], [0.29, 0.5], [0.31, 0.52], [0.31, 0.58], [0.27, 0.58], [0.25, 0.54], [0, 0.54]], 14), 0xc8643a); rod(b, [0, 0.5, 0], [0.03, 1.35, 0], 0.045, 0xffffff, 6, 0.03, P.bark);
      b.g(K.blob(0.4, 1, 0.25, 3), 0x2c6a25, [0.03, 1.72, 0]); leafCards(l, [0.03, 1.72, 0], [0.58, 0.55, 0.58], tier ? 26 : 14, 0.55, R, 0x2f7a22, 0xa4dc3e);
    } else {
      b.addGeo(new T.BoxGeometry(1.1, 0.46, 0.44), K.mx([0, 0.23, 0]), 0xffffff, P.wood); b.quad([-0.5, 0.465, 0.17], [0.5, 0.465, 0.17], [0.5, 0.465, -0.17], [-0.5, 0.465, -0.17], P.soil);
      b.g(K.blob(0.26, 1, 0.3, 7), 0x2c6a25, [0, 0.66, 0], null, [1.7, 0.8, 0.7]); leafCards(l, [0, 0.7, 0], [0.52, 0.3, 0.2], tier ? 20 : 10, 0.4, R, 0x2f7a22, 0x9bd63c);
      leafCards(l, [0, 0.86, 0], [0.45, 0.12, 0.16], tier ? 8 : 4, 0.2, R, pick(R, [0xe9407a, 0xf2b01c, 0xf4f0e6, 0xd8322a]), 0xffe6f0);
    }
    return { prop: b, leaf: l };
  }
  function mkBench() {
    var b = PB(), dk = 0x2a2d30, i;
    for (i = -1; i <= 1; i++) b.addGeo(new T.BoxGeometry(1.6, 0.04, 0.12), K.mx([0, 0.45, i * 0.14]), 0xffffff, P.wood);
    for (i = 0; i < 2; i++) b.addGeo(new T.BoxGeometry(1.6, 0.11, 0.035), K.mx([0, 0.66 + i * 0.16, -0.25 - i * 0.03], [-0.18, 0, 0]), 0xffffff, P.wood);
    for (i = -1; i <= 1; i += 2) { b.g(K.box(0.06, 0.43, 0.42), dk, [i * 0.66, 0.215, 0]); rod(b, [i * 0.66, 0.4, -0.2], [i * 0.66, 0.9, -0.3], 0.025, dk, 5); b.g(K.box(0.05, 0.03, 0.4), dk, [i * 0.66, 0.6, 0.02]); rod(b, [i * 0.66, 0.44, 0.2], [i * 0.66, 0.6, 0.2], 0.02, dk, 5); }
    return { prop: b };
  }
  function mkVending(variant) {
    var b = PB(), g = PB(), col = [0xd8322a, 0x2b6fb8, 0xf3f3ee][variant || 0];
    b.g(K.rbox(1.0, 1.83, 0.72, 0.03), col, [0, 0.915, 0]); b.g(K.box(0.9, 0.05, 0.62), 0x2a2d30, [0, 0.03, 0]);
    g.quad([-0.45, 0.14, 0.364], [0.45, 0.14, 0.364], [0.45, 1.76, 0.364], [-0.45, 1.76, 0.364], P.vending, [0.97, 0.97, 0.97]);
    return { prop: b, glow: g };
  }
  function mkBollard() { var b = PB(); b.g(K.cyl(0.07, 0.08, 0.85, 10), 0x2f3336, [0, 0.425, 0]); b.g(K.sph(0.072, 10, 6), 0x2f3336, [0, 0.85, 0]); b.g(K.cyl(0.074, 0.077, 0.1, 10, true), 0xf5c518, [0, 0.68, 0]); return { prop: b }; }
  function mkGuard(len) {
    len = len || 4; var b = PB(), n = Math.ceil(len / 2) + 1, wh = 0xf2f2ee, i;
    for (i = 0; i < n; i++) { var x = -len / 2 + i * len / (n - 1); b.g(K.cyl(0.032, 0.032, 0.9, 6), wh, [x, 0.45, 0]); b.g(K.sph(0.04, 6, 4), wh, [x, 0.9, 0]); }
    b.g(K.cyl(0.026, 0.026, len, 6), wh, [0, 0.82, 0], [0, 0, PI / 2]); b.g(K.cyl(0.026, 0.026, len, 6), wh, [0, 0.48, 0], [0, 0, PI / 2]); b.g(K.cyl(0.02, 0.02, len, 5), wh, [0, 0.18, 0], [0, 0, PI / 2]);
    return { prop: b };
  }
  function mkAC() { var b = PB(); b.box(-0.43, 0.08, -0.17, 0.43, 0.72, 0.17, 0xe6e5df, 'xXYzZ', P.ac); b.g(K.box(0.7, 0.08, 0.3), 0x55595c, [0, 0.04, 0]); rod(b, [0.4, 0.5, -0.17], [0.4, 1.4, -0.3], 0.02, 0xd8d6cc, 5); return { prop: b }; }
  function mkTree(variant) {
    var tier = Town.tier, R = rng(101 + (variant || 0) * 37), b = PB(), l = new Buf([0.25, 0.75]), lean = (R() - 0.5) * 1.2, top = [lean * 0.25, 2.7, (R() - 0.5) * 0.2], i;
    b.box(-0.65, 0, -0.65, 0.65, 0.035, 0.65, 0x4b4a47, 'xXzZ'); b.quad([-0.65, 0.035, 0.65], [0.65, 0.035, 0.65], [0.65, 0.035, -0.65], [-0.65, 0.035, -0.65], P.treeGrate);
    rod(b, [0, 0, 0], [lean * 0.1, 1.35, 0.03], 0.17, 0xffffff, 8, 0.135, P.bark); rod(b, [lean * 0.1, 1.35, 0.03], top, 0.135, 0xffffff, 8, 0.1, P.bark);
    var cy = 4.25 + R() * 0.4, c = [top[0], cy, top[2]], rx = 1.75 + R() * 0.4, ry = 1.35 + R() * 0.25, nb = tier ? 5 : 3;
    for (i = 0; i < nb; i++) { var a = i * 6.283 / nb + R(), e = [c[0] + Math.cos(a) * rx * 0.55, cy - 0.3 + R() * 0.7, c[2] + Math.sin(a) * rx * 0.55]; rod(b, [top[0], top[1] - 0.25 - R() * 0.4, top[2]], e, 0.07, 0x6a503c, 5, 0.025); }
    b.g(K.blob(1, 1, 0.3, 11 + (variant || 0)), 0x2a6423, c, null, [rx * 0.7, ry * 0.7, rx * 0.7]);
    var lobes = [[0, 0, 0, 1], [0.95, -0.3, 0.4, 0.6], [-0.85, -0.2, -0.5, 0.62], [0.2, 0.55, -0.7, 0.55], [-0.3, -0.35, 0.9, 0.55]], n = tier === 2 ? 22 : tier === 1 ? 14 : 7;
    for (i = 0; i < lobes.length; i++) { var L = lobes[i]; leafCards(l, [c[0] + L[0] * rx * 0.7, cy + L[1] * ry, c[2] + L[2] * rx * 0.7], [rx * L[3], ry * L[3], rx * L[3]], Math.round(n * (i ? 0.75 : 1.6)), (tier ? 1.25 : 1.9) * (i ? 0.85 : 1), R, 0x2a7420, 0xa2dc40); }
    return { prop: b, leaf: l };
  }
  /* loft a car body through cross-section stations: [x, halfWidth, yBottom, yBelt, greenhouseHeight, sideGlassToNext, topGlassToNext] */
  function loftBody(st, paint, glass, col, rw) {
    var ns = st.length, NR = 14, V = [], Nn = [], i, j, k;
    for (i = 0; i < ns; i++) {
      var s = st[i], x = s[0], hw = s[1], yb = s[2], ys = s[3], gh = s[4], t = Math.max(0, Math.min(1, gh / 0.4)), w = 0.9 + (rw - 0.9) * t;
      var half = [[0, yb], [hw * 0.86, yb], [hw, yb + 0.1], [hw, ys - 0.14], [hw * 0.975, ys], [hw * w, ys + gh - 0.06 * t + 0.02 * (1 - t)], [hw * w * 0.6, ys + gh + 0.035 * (1 - t)], [0, ys + gh + 0.02 + 0.03 * (1 - t)]], ring = [];
      for (j = 0; j < 8; j++) ring.push([x, half[j][1], half[j][0]]); for (j = 6; j >= 1; j--) ring.push([x, half[j][1], -half[j][0]]);
      V.push(ring); Nn.push(ring.map(function () { return [0, 0, 0]; }));
    }
    var faces = [];
    for (i = 0; i < ns - 1; i++) for (j = 0; j < NR; j++) {
      var j2 = (j + 1) % NR, a = V[i][j], b = V[i][j2], c = V[i + 1][j2], d = V[i + 1][j], ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], fx = d[0] - b[0], fy = d[1] - b[1], fz = d[2] - b[2];
      var nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, my = (a[1] + b[1] + c[1] + d[1]) / 4 - (st[i][2] + st[i][3] + st[i][4]) / 2 * 0.9, mz = (a[2] + b[2] + c[2] + d[2]) / 4, flip = ny * my + nz * mz < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      var ids = [[i, j], [i, j2], [i + 1, j2], [i + 1, j]]; for (k = 0; k < 4; k++) { var nn = Nn[ids[k][0]][ids[k][1]]; nn[0] += nx; nn[1] += ny; nn[2] += nz; }
      var side = j === 4 || j === 9, topq = j >= 5 && j <= 8, isG = (side && st[i][5]) || (topq && st[i][6]);
      faces.push({ ids: ids, flip: flip, g: isG });
    }
    for (i = 0; i < ns; i++) for (j = 0; j < NR; j++) { var q = Nn[i][j], l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; }
    var gc = colr(0x1a2a36), pc = colr(col);
    faces.forEach(function (f) {
      var B = f.g ? glass : paint, cc = f.g ? gc : pc, o = f.flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; B.need(6);
      for (var q2 = 0; q2 < 6; q2++) { var id = f.ids[o[q2]], p = V[id[0]][id[1]], n = Nn[id[0]][id[1]]; B.v(p, n[0], n[1], n[2], B.wuv[0], B.wuv[1], cc); }
    });
    [0, ns - 1].forEach(function (e) { var ring = V[e], cy = 0, sgn = e ? -1 : 1; for (j = 0; j < NR; j++) cy += ring[j][1] / NR; for (j = 0; j < NR; j++) paint.tri([ring[0][0], cy, 0], ring[j], ring[(j + 1) % NR], pc, [sgn * (st[0][0] > st[ns - 1][0] ? 1 : -1), 0, 0]); });
  }
  function wheel(b, x, z, r, w, hw) {
    var s = z > 0 ? 1 : -1, zc = s * (hw - w / 2 + 0.015);
    b.g(K.cyl(r, r, w, 14), 0x1b1b1d, [x, r, zc], [PI / 2, 0, 0]); b.g(K.cyl(r * 0.62, r * 0.62, w + 0.012, 10), 0xc4c8cc, [x, r, zc], [PI / 2, 0, 0]); b.g(K.cyl(r * 0.2, r * 0.2, w + 0.03, 8), 0x55595e, [x, r, zc], [PI / 2, 0, 0]);
    b.g(K.cyl(r + 0.075, r + 0.075, 0.02, 12), 0x121214, [x, r + 0.02, s * (hw - 0.012)], [PI / 2, 0, 0]);
  }
  function mkCar(colour, van) {
    var paint = PB(), glass = PB(), b = PB(), col = colour == null ? (van ? 0xf4f4f0 : 0x2f5fb3) : colour, st, hw, L, wx, r, i;
    if (van) { hw = 0.85; L = 2.35; wx = 1.45; r = 0.33;
      st = [[2.36, 0.62, 0.42, 0.66, 0, 0, 0], [2.3, 0.8, 0.3, 0.86, 0.02, 0, 0], [2.08, 0.85, 0.27, 1.0, 0.04, 0, 0], [1.82, 0.85, 0.26, 1.08, 0.06, 0, 1], [1.28, 0.85, 0.26, 1.1, 0.8, 1, 0], [0.35, 0.85, 0.26, 1.1, 0.84, 0, 0], [0.2, 0.85, 0.26, 1.1, 0.84, 1, 0], [-0.9, 0.85, 0.26, 1.1, 0.84, 0, 0], [-1.05, 0.85, 0.26, 1.1, 0.84, 1, 0], [-2.0, 0.85, 0.26, 1.1, 0.84, 0, 0], [-2.26, 0.85, 0.26, 1.1, 0.83, 0, 0], [-2.34, 0.8, 0.3, 1.1, 0.78, 0, 0], [-2.36, 0.7, 0.4, 1.05, 0.7, 0, 0]];
    } else { hw = 0.88; L = 2.15; wx = 1.3; r = 0.31;
      st = [[2.15, 0.6, 0.4, 0.58, 0, 0, 0], [2.07, 0.8, 0.3, 0.68, 0.02, 0, 0], [1.8, 0.86, 0.25, 0.76, 0.03, 0, 0], [1.2, 0.88, 0.23, 0.85, 0.04, 0, 0], [0.8, 0.88, 0.23, 0.9, 0.05, 0, 1], [0.42, 0.88, 0.23, 0.92, 0.3, 1, 1], [0.05, 0.88, 0.23, 0.93, 0.51, 1, 0], [-0.95, 0.88, 0.23, 0.93, 0.52, 1, 1], [-1.3, 0.88, 0.23, 0.93, 0.3, 0, 1], [-1.6, 0.87, 0.23, 0.93, 0.06, 0, 0], [-1.98, 0.84, 0.27, 0.9, 0.03, 0, 0], [-2.1, 0.76, 0.33, 0.8, 0.02, 0, 0], [-2.15, 0.6, 0.42, 0.7, 0, 0, 0]];
    }
    loftBody(st, paint, glass, col, van ? 0.9 : 0.8);
    for (i = 0; i < 4; i++) wheel(b, (i < 2 ? 1 : -1) * wx, i % 2 ? 1 : -1, r, 0.2, hw);
    var fy = van ? 0.7 : 0.62, ty = van ? 0.9 : 0.78;
    b.g(K.box(0.14, 0.17, hw * 1.8), 0x2a2c2f, [L - 0.03, 0.36, 0]); b.g(K.box(0.14, 0.17, hw * 1.8), 0x2a2c2f, [-L + 0.03, 0.38, 0]); b.g(K.box(0.04, 0.12, hw * 0.9), 0x17181a, [L - 0.04, fy - 0.1, 0]);
    for (i = -1; i <= 1; i += 2) { glass.g(K.box(0.08, 0.13, 0.32), 0xfdfdf4, [L - 0.1, fy, i * hw * 0.66]); glass.g(K.box(0.07, van ? 0.34 : 0.12, van ? 0.12 : 0.34), 0xc01818, [-L + 0.06, ty, i * hw * (van ? 0.86 : 0.64)]); paint.g(K.box(0.12, 0.09, 0.17), col, [van ? 1.5 : 0.62, van ? 1.2 : 0.99, i * (hw + 0.09)]); b.g(K.box(0.02, 0.16, 0.012), 0x2a2c2f, [van ? 0.75 : -0.42, (van ? 1.1 : 0.93) + 0.2, i * hw * 0.99], [0, 0, 0], [1, van ? 3.6 : 2.4, 1]); }
    b.quad([L + 0.045, 0.3, 0.2], [L + 0.045, 0.3, -0.2], [L + 0.045, 0.42, -0.2], [L + 0.045, 0.42, 0.2], P.licence); b.quad([-L - 0.045, 0.32, -0.2], [-L - 0.045, 0.32, 0.2], [-L - 0.045, 0.44, 0.2], [-L - 0.045, 0.44, -0.2], P.licence);
    if (van) { glass.quad([-2.365, 1.2, -0.62], [-2.365, 1.2, 0.62], [-2.35, 1.72, 0.58], [-2.35, 1.72, -0.58], null, 0x1a2a36, [-1, 0, 0]); b.box(-1.9, 1.0, hw + 0.004, 0.1, 1.04, hw + 0.012, 0x2f6fc0, 'Z'); b.box(-1.9, 1.0, -hw - 0.012, 0.1, 1.04, -hw - 0.004, 0x2f6fc0, 'z'); }
    return { paint: paint, glass: glass, prop: b };
  }

  /* ---- public prop builders: each returns { <material name>: BufferGeometry, ... } (materials in MC.Town.M) ---- */
  var cache = {};
  function part(key, fn) { return cache[key] || (cache[key] = fn()); }
  function pub(o) { var r = {}; for (var k in o) { if (o[k] && o[k].isBuf) r[k] = o[k].geo(); else if (k === 'lamps') r.lamps = o.lamps.map(function (l) { return { role: l.role, geo: l.buf.geo() }; }); else r[k] = o[k]; } return r; }
  Buf.prototype.isBuf = true;
  var parts = Town.parts = {
    pole: function (v) { return part('pole' + (v || 0), function () { return mkPole(v || 0); }); }, lamp: function () { return part('lamp', mkLamp); },
    trafficLight: function (dir) { return part('tl' + (dir || -1), function () { return mkTraffic(dir || -1); }); }, sign: function (k) { return part('sign' + k, function () { return mkSign(k || 'noU'); }); },
    hydrant: function () { return part('hyd', mkHydrant); }, bin: function (c) { return part('bin' + c, function () { return mkBin(c); }); }, cone: function () { return part('cone', mkCone); },
    planter: function (v, s) { return part('pl' + (v || 0) + '_' + (s || 0), function () { return mkPlanter(v || 0, s || 5); }); }, bench: function () { return part('bench', mkBench); }, vending: function (v) { return part('vend' + (v || 0), function () { return mkVending(v || 0); }); },
    bollard: function () { return part('boll', mkBollard); }, guardRail: function (len) { return part('gr' + (len || 4), function () { return mkGuard(len || 4); }); }, acUnit: function () { return part('ac', mkAC); },
    streetTree: function (v) { return part('tree' + (v || 0), function () { return mkTree(v || 0); }); }, parkedCar: function (c) { return part('car' + c, function () { return mkCar(c, false); }); }, parkedVan: function (c) { return part('van' + c, function () { return mkCar(c, true); }); }
  };
  Object.keys(parts).forEach(function (k) { Town[k] = function (a, b) { return pub(parts[k](a, b)); }; });
  /* ready-made THREE.Group of one prop, for a host that wants a single object */
  Town.object = function (name, a, b) {
    var o = parts[name](a, b), g = new T.Group(); for (var k in o) if (o[k] && o[k].isBuf && o[k].n) { var m = new T.Mesh(o[k].geo(), M[k]); m.castShadow = k !== 'glow'; m.receiveShadow = k !== 'glow' && k !== 'glass'; g.add(m); }
    if (o.lamps) o.lamps.forEach(function (l) { var m = new T.Mesh(l.buf.geo(), new T.MeshBasicMaterial({ color: 0x222222, toneMapped: false })); m.userData.role = l.role; g.add(m); });
    return g;
  };

  /* ================= buildings ================= */
  function Wall(buf, ox, oy, oz, rx, rz, phase) { this.b = buf; this.ox = ox; this.oy = oy; this.oz = oz; this.r = [rx, 0, rz]; this.n = [-rz, 0, rx]; this.ph = phase || 0; }
  Wall.prototype.pt = function (u, v, out) { out = out || 0; return [this.ox + this.r[0] * u + this.n[0] * out, this.oy + v, this.oz + this.r[2] * u + this.n[2] * out]; };
  Wall.prototype.rect = function (u0, v0, u1, v1, out, tile, ts, col, tsV) { if (u1 - u0 < 1e-4 || v1 - v0 < 1e-4) return; this.b.tiled(this.pt(u0, v0, out), this.r, UP, u1 - u0, v1 - v0, tile, ts, tsV || ts, col, u0 + this.ph, v0 + 4); };
  Wall.prototype.flat = function (u0, v0, u1, v1, out, uv, col) { this.b.quad(this.pt(u0, v0, out), this.pt(u1, v0, out), this.pt(u1, v1, out), this.pt(u0, v1, out), uv, col, this.n); };
  Wall.prototype.box = function (u0, v0, u1, v1, o0, o1, uv, col, bottom, fc) {
    var r = this.r, n = this.n; this.flat(u0, v0, u1, v1, o1, uv, fc || (uv ? WHITE : col));
    this.b.quad(this.pt(u0, v0, o0), this.pt(u0, v0, o1), this.pt(u0, v1, o1), this.pt(u0, v1, o0), null, col, [-r[0], 0, -r[2]]); this.b.quad(this.pt(u1, v0, o0), this.pt(u1, v0, o1), this.pt(u1, v1, o1), this.pt(u1, v1, o0), null, col, r);
    this.b.quad(this.pt(u0, v1, o1), this.pt(u1, v1, o1), this.pt(u1, v1, o0), this.pt(u0, v1, o0), null, col, UP);
    if (bottom) this.b.quad(this.pt(u0, v0, o1), this.pt(u1, v0, o1), this.pt(u1, v0, o0), this.pt(u0, v0, o0), null, mul(col, 0.7), [0, -1, 0]);
  };
  Wall.prototype.recess = function (u0, v0, u1, v1, dp, col) {
    var r = this.r; this.b.quad(this.pt(u0, v0, 0), this.pt(u0, v0, -dp), this.pt(u0, v1, -dp), this.pt(u0, v1, 0), null, col, r); this.b.quad(this.pt(u1, v0, 0), this.pt(u1, v0, -dp), this.pt(u1, v1, -dp), this.pt(u1, v1, 0), null, col, [-r[0], 0, -r[2]]);
    this.b.quad(this.pt(u0, v1, 0), this.pt(u1, v1, 0), this.pt(u1, v1, -dp), this.pt(u0, v1, -dp), null, mul(col, 0.7), [0, -1, 0]); this.b.quad(this.pt(u0, v0, 0), this.pt(u1, v0, 0), this.pt(u1, v0, -dp), this.pt(u0, v0, -dp), null, col, UP);
  };
  /* one wall cell with a recessed opening */
  function winCell(W, u0, v0, u1, v1, a0, b0, a1, b1, tile, ts, tint, uv, trim, dp, sill, lintel) {
    W.rect(u0, v0, u1, b0, 0, tile, ts, tint); W.rect(u0, b1, u1, v1, 0, tile, ts, tint); W.rect(u0, b0, a0, b1, 0, tile, ts, tint); W.rect(a1, b0, u1, b1, 0, tile, ts, tint);
    W.recess(a0, b0, a1, b1, dp, mul(trim, 0.86)); W.flat(a0, b0, a1, b1, -dp, uv);
    if (sill) W.box(a0 - 0.09, b0 - 0.09, a1 + 0.09, b0, 0, 0.1, null, trim, true);
    if (lintel) W.box(a0 - 0.1, b1, a1 + 0.1, b1 + 0.17, 0, 0.04, null, trim);
  }
  function hexNum(s) { return typeof s === 'string' ? parseInt(s.slice(1), 16) : s; }

  /* ================= facade kit: extra atlas cells ================= */
  var CHALK = ['OPEN', 'CAFE', 'STUDIO', 'BAKERY', 'BOOKS', 'FLOWERS', 'MIND CURATOR STUDIO', '~'];
  function paintStone(c, h, W, H) {
    var r = rng(91), rows = 6, rh = H / rows; c.fillStyle = '#b9a586'; c.fillRect(0, 0, W, H); h.fillStyle = grey(60); h.fillRect(0, 0, W, H);
    for (var j = 0; j < rows; j++) { var x = 0; while (x < W - 1) { var bw = Math.min(W - x, W * (0.16 + r() * 0.2)); if (W - x - bw < W * 0.1) bw = W - x; c.fillStyle = tone(pick(r, ['#ecd9b4', '#e0c89c', '#f3e4c6', '#d6bc90', '#e8cfa4']), 0.94 + r() * 0.1); c.fillRect(x + 1, j * rh + 1, bw - 2, rh - 2); h.fillStyle = grey(180 + r() * 50); h.fillRect(x + 1.5, j * rh + 1.5, bw - 3, rh - 3); c.fillStyle = 'rgba(255,250,235,0.22)'; c.fillRect(x + 1, j * rh + 1, bw - 2, 2.5); x += bw; } }
    speck(c, W, H, 1200, r, ['#8a7658', '#fff6e2'], 0.16, 1.3); blotch(c, W, H, 10, r, ['#6a5638', '#fff2d8'], 0.03, 0.09, W * 0.08, W * 0.25);
  }
  function paintRoofTiles(c, h, W, H) {
    var r = rng(93), rows = 8, cols = 8, th = H / rows, tw = W / cols; c.fillStyle = '#6e3018'; c.fillRect(0, 0, W, H);
    for (var j = 0; j < rows; j++) for (var i = -1; i < cols; i++) { var x = i * tw + (j % 2) * tw / 2, y = j * th, col = tone(pick(r, ['#cf6a3e', '#bf5932', '#dc7c4e', '#b04e2c', '#c96238']), 0.9 + r() * 0.2);
      var px = x, g = c.createLinearGradient(0, y, 0, y + th); g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); c.fillStyle = col; c.beginPath(); c.moveTo(px + 0.7, y); c.lineTo(px + tw - 0.7, y); c.lineTo(px + tw - 0.7, y + th * 0.62); c.quadraticCurveTo(px + tw / 2, y + th * 1.12, px + 0.7, y + th * 0.62); c.closePath(); c.fill(); c.fillStyle = g; c.fill(); var gh = h.createLinearGradient(0, y, 0, y + th); gh.addColorStop(0, grey(90)); gh.addColorStop(1, grey(235)); h.fillStyle = gh; h.fillRect(px + 1, y, tw - 2, th * 0.9); }
  }
  function paintPane(c, h, o, W, H, v) {
    var fc = v ? '#1f8a6a' : '#2f7fd6', m = W * 0.1, gx = m, gy = m * 0.9, gw = W - 2 * m, gh = H - 1.8 * m, i;
    c.fillStyle = fc; c.fillRect(0, 0, W, H); h.fillStyle = grey(215); h.fillRect(0, 0, W, H); var g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.1)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    var gg = c.createLinearGradient(0, gy, 0, gy + gh); gg.addColorStop(0, '#4f7f86'); gg.addColorStop(0.45, '#2c4a4c'); gg.addColorStop(1, '#1c2c2c'); c.fillStyle = gg; c.fillRect(gx, gy, gw, gh); h.fillStyle = grey(96); h.fillRect(gx, gy, gw, gh); o.fillStyle = 'rgb(0,26,120)'; o.fillRect(gx, gy, gw, gh);
    c.fillStyle = 'rgba(255,214,150,0.22)'; c.fillRect(gx, gy + gh * 0.55, gw, gh * 0.45); c.fillStyle = 'rgba(240,232,214,0.38)'; c.fillRect(gx, gy, gw * 0.16, gh); c.fillRect(gx + gw * 0.84, gy, gw * 0.16, gh); glint(c, gx, gy, gw, gh);
    c.fillStyle = fc; h.fillStyle = grey(215); o.fillStyle = 'rgb(0,200,0)'; var t = W * 0.055, bars = [[W / 2 - t / 2, gy, t, gh], [gx, gy + gh / 3 - t / 2, gw, t], [gx, gy + gh * 2 / 3 - t / 2, gw, t]];
    for (i = 0; i < 3; i++) { c.fillRect.apply(c, bars[i]); h.fillRect.apply(h, bars[i]); o.fillRect.apply(o, bars[i]); } c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(gx, gy, gw, 3); c.fillRect(gx, gy, 2.5, gh);
  }
  function paintArchDoor(c, h, o, W, H) {
    var r = rng(95), x0 = 20, x1 = W - 20, ay = 72, ar = (x1 - x0) / 2, i; c.fillStyle = '#f6f1e6'; c.fillRect(0, 0, W, H); h.fillStyle = grey(225); h.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(150,135,110,0.55)'; c.lineWidth = 1; for (i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, i * H / 9); c.lineTo(W, i * H / 9); c.stroke(); } speck(c, W, H, 300, r, ['#cdbfa6', '#ffffff'], 0.25, 1.4);
    var path = function (cx) { cx.beginPath(); cx.moveTo(x0, H); cx.lineTo(x0, ay); cx.arc(W / 2, ay, ar, PI, 0, false); cx.lineTo(x1, H); cx.closePath(); };
    path(c); c.fillStyle = '#2f7fd6'; c.fill(); path(h); h.fillStyle = grey(120); h.fill(); c.save(); path(c); c.clip();
    for (i = 0; i < 6; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,40,0.08)'; c.fillRect(x0 + i * (x1 - x0) / 6, 0, (x1 - x0) / 6, H); c.fillStyle = 'rgba(10,30,80,0.35)'; c.fillRect(x0 + i * (x1 - x0) / 6, 0, 1, H); }
    c.strokeStyle = 'rgba(0,0,30,0.45)'; c.lineWidth = 7; c.beginPath(); c.moveTo(x0, H); c.lineTo(x0, ay); c.arc(W / 2, ay, ar, PI, PI * 1.6, false); c.stroke(); c.restore();
    c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(W / 2, ay + 22, 25, 0, 7); c.fill(); c.fillStyle = '#31423f'; c.beginPath(); c.arc(W / 2, ay + 22, 21, 0, 7); c.fill(); o.fillStyle = 'rgb(0,26,120)'; o.beginPath(); o.arc(W / 2, ay + 22, 21, 0, 7); o.fill();
    c.strokeStyle = '#f4f1ea'; c.lineWidth = 2; c.beginPath(); c.moveTo(W / 2 - 8, ay + 22); c.lineTo(W / 2 - 6, ay + 32); c.lineTo(W / 2 + 6, ay + 32); c.lineTo(W / 2 + 8, ay + 22); c.closePath(); c.stroke(); c.beginPath(); c.arc(W / 2 + 10, ay + 26, 4, -PI / 2, PI / 2); c.stroke(); for (i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(W / 2 + i * 5, ay + 18); c.quadraticCurveTo(W / 2 + i * 5 + 3, ay + 13, W / 2 + i * 5, ay + 8); c.stroke(); }
    c.fillStyle = '#1c2630'; c.fillRect(x0 + 9, H * 0.58, 5, H * 0.2); c.fillRect(x0 + 9, H * 0.58, 9, 4); c.fillRect(x0 + 9, H * 0.78 - 4, 9, 4); o.fillStyle = 'rgb(0,70,200)'; o.fillRect(x0 + 9, H * 0.58, 6, H * 0.2);
    c.fillStyle = '#b9b0a0'; c.fillRect(0, H - 4, W, 4);
  }
  function paintPanelDoor(c, h, o, W, H) {
    var m = W * 0.09, dc = '#b8322a', i, j; c.fillStyle = '#f3ead6'; c.fillRect(0, 0, W, H); h.fillStyle = grey(220); h.fillRect(0, 0, W, H);
    c.fillStyle = dc; c.fillRect(m, H * 0.2, W - 2 * m, H * 0.8); h.fillStyle = grey(150); h.fillRect(m, H * 0.2, W - 2 * m, H * 0.8);
    c.save(); c.beginPath(); c.moveTo(m, H * 0.18); c.arc(W / 2, H * 0.18, W / 2 - m, PI, 0); c.closePath(); c.clip(); glassFill(c, h, o, 0, 0, W, H * 0.18, true); c.strokeStyle = '#f3ead6'; c.lineWidth = 3; for (i = 1; i < 4; i++) { c.beginPath(); c.moveTo(W / 2, H * 0.18); c.lineTo(W / 2 + Math.cos(PI + i * PI / 4) * W, H * 0.18 + Math.sin(PI + i * PI / 4) * W); c.stroke(); } c.restore();
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++) { var px = m + W * 0.07 + i * (W - 2 * m - W * 0.07) / 2, py = H * (0.25 + j * 0.36), pw = (W - 2 * m - W * 0.21) / 2, ph = H * (j ? 0.3 : 0.3); c.fillStyle = tone(dc, 0.78); c.fillRect(px, py, pw, ph); c.fillStyle = tone(dc, 1.2); c.fillRect(px + 2, py + ph - 3, pw - 2, 3); c.fillRect(px + pw - 3, py + 2, 3, ph - 2); h.fillStyle = grey(110); h.fillRect(px, py, pw, ph); }
    c.fillStyle = '#e8c35a'; c.beginPath(); c.arc(W - m - W * 0.1, H * 0.6, 4.5, 0, 7); c.fill(); c.fillRect(W / 2 - 12, H * 0.585, 24, 5); o.fillStyle = 'rgb(0,60,220)'; o.fillRect(W / 2 - 12, H * 0.585, 24, 5);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(m, H * 0.2, W - 2 * m, 3); c.fillStyle = '#8f887c'; c.fillRect(0, H - 4, W, 4);
  }
  function paintLouvre(c, h, W, H) {
    var n = 20, m = W * 0.1, sh = (H - 2 * m) / n; c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, W, H); h.fillStyle = grey(220); h.fillRect(0, 0, W, H);
    for (var i = 0; i < n; i++) { var y = m + i * sh, g = c.createLinearGradient(0, y, 0, y + sh); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#d2d2cc'); g.addColorStop(1, '#6f6f6a'); c.fillStyle = g; c.fillRect(m, y, W - 2 * m, sh); var gh = h.createLinearGradient(0, y, 0, y + sh); gh.addColorStop(0, grey(200)); gh.addColorStop(1, grey(60)); h.fillStyle = gh; h.fillRect(m, y, W - 2 * m, sh); }
    c.fillStyle = '#f4f4f0'; c.fillRect(m, H / 2 - 3, W - 2 * m, 6); c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(W - 3, 0, 3, H); c.fillRect(0, H - 3, W, 3);
  }
  function squiggle(c, x, y, w, amp, r, col, lw) { c.strokeStyle = col; c.lineWidth = lw || 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); for (var t = 0; t <= 1.001; t += 0.08) c.lineTo(x + w * t, y + Math.sin(t * 14 + r() * 2) * amp * (0.5 + r())); c.stroke(); }
  function paintChalk(c, W, H, word) {
    var r = rng(97 + word.length); c.fillStyle = '#2b3a35'; c.fillRect(0, 0, W, H); blotch(c, W, H, 6, r, ['#55655f', '#1c2824'], 0.1, 0.25, 10, 40);
    if (word === '~') { for (var i = 0; i < 4; i++) squiggle(c, 12 + r() * 10, 12 + i * 13, W - 36 - r() * 30, 1.6, r, 'rgba(240,238,226,0.85)'); return; }
    fit(c, word, W / 2, H * 0.46, W - 18, word.length > 8 ? 17 : 30, SERIF, 'rgba(246,244,232,0.95)', 'italic bold'); squiggle(c, W * 0.2, H * 0.84, W * 0.6, 1.2, r, 'rgba(246,220,140,0.9)');
  }
  function paintScribble(c, W, H) { var r = rng(99), i; c.fillStyle = '#2b3a35'; c.fillRect(0, 0, W, H); blotch(c, W, H, 8, r, ['#55655f', '#1c2824'], 0.1, 0.25, 10, 50); for (i = 0; i < 7; i++) { squiggle(c, 12, 16 + i * 15, W * (0.3 + r() * 0.3), 1.5, r, 'rgba(240,238,226,0.85)'); c.fillStyle = 'rgba(240,238,226,0.6)'; for (var q = 0; q < 6; q++) c.fillRect(W * 0.66 + q * 5, 15.5 + i * 15, 2, 1.6); } c.strokeStyle = 'rgba(246,220,140,0.9)'; c.lineWidth = 1.6; c.strokeRect(6, 6, W - 12, H - 12); }
  function paintCup(c, W, H) {
    var m = W / 2, i; c.fillStyle = '#2b3a35'; c.fillRect(0, 0, W, H); c.strokeStyle = '#f4f1ea'; c.lineWidth = 4; c.beginPath(); c.arc(m, m, W * 0.43, 0, 7); c.stroke(); c.lineWidth = 3.5; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(m - 20, m - 2); c.lineTo(m - 15, m + 24); c.lineTo(m + 13, m + 24); c.lineTo(m + 18, m - 2); c.closePath(); c.stroke(); c.beginPath(); c.arc(m + 22, m + 9, 9, -PI / 2, PI / 2); c.stroke(); c.beginPath(); c.moveTo(m - 28, m + 31); c.lineTo(m + 26, m + 31); c.stroke();
    for (i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(m - 1 + i * 11, m - 10); c.quadraticCurveTo(m + 5 + i * 11, m - 19, m - 1 + i * 11, m - 28); c.stroke(); }
  }
  function paintExtra(fa) {
    A.stone = fa.cell(0, 1024, 256, 256, function (c, h, o, W, H) { paintStone(c, h, W, H); }, true);
    A.tiles = fa.cell(256, 1024, 256, 256, function (c, h, o, W, H) { o.fillStyle = 'rgb(0,170,0)'; o.fillRect(0, 0, 256, 256); paintRoofTiles(c, h, W, H); }, true);
    A.pane = [0, 1].map(function (v) { return fa.cell(512 + v * 128, 1024, 128, 256, function (c, h, o, W, H) { paintPane(c, h, o, W, H, v); }); });
    A.door.push(fa.cell(768, 1024, 128, 256, function (c, h, o, W, H) { paintArchDoor(c, h, o, W, H); }), fa.cell(896, 1024, 128, 256, function (c, h, o, W, H) { paintPanelDoor(c, h, o, W, H); }));
    A.louvre = fa.cell(0, 1280, 128, 256, function (c, h, o, W, H) { paintLouvre(c, h, W, H); });
    A.cup = fa.cell(128, 1280, 128, 128, function (c, h, o, W, H) { paintCup(c, W, H); });
    A.scribble = fa.cell(256, 1280, 128, 128, function (c, h, o, W, H) { paintScribble(c, W, H); });
    A.wood = fa.cell(128, 1408, 128, 128, function (c, h, o, W, H) { paintWood(c, W, H); });
    A.chalk = {}; CHALK.forEach(function (wd, k) { A.chalk[wd] = fa.cell(512 + (k % 4) * 128, 1280 + Math.floor(k / 4) * 64, 128, 64, function (c, h, o, W, H) { paintChalk(c, W, H, wd); }); });
  }

  /* ================= facade props (internal: buffers keyed by material) ================= */
  var IRON = 0x34363a, WOODC = 0x8a5a36, TERRA = 0xc8643a, FB = function () { return new Buf(A.white); }, LB = function () { return new Buf([0.25, 0.75]); };
  /* leaf cards lying against a wall (facing +z) */
  function wallCards(l, pts, size, R, dark, light) {
    dark = colr(dark); light = colr(light);
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], s = size * (0.7 + R() * 0.6) / 2, a = R() * 6.283, ca = Math.cos(a) * s, sa = Math.sin(a) * s, tz = (R() - 0.5) * 0.5 * s, t = Math.max(0, Math.min(1, 0.3 + R() * 0.7)), col = [dark[0] + (light[0] - dark[0]) * t, dark[1] + (light[1] - dark[1]) * t, dark[2] + (light[2] - dark[2]) * t], uv = LEAFUV[Math.floor(R() * 4) % 4];
      l.quad([p[0] - ca + sa, p[1] - sa - ca, p[2] - tz], [p[0] + ca + sa, p[1] + sa - ca, p[2] + tz], [p[0] + ca - sa, p[1] + sa + ca, p[2] + tz * 0.5], [p[0] - ca - sa, p[1] - sa + ca, p[2] - tz * 0.5], uv, col, [0, 0, 1], [0, 0.45, 0.89]);
    }
  }
  var fp = {
    awning: function (w, ca, cbk, opt) {
      opt = opt || {}; var f = FB(), out = opt.out || 1.25, drop = opt.drop || 0.5, sag = opt.sag == null ? 0.07 : opt.sag, n = Math.max(2, Math.round(w / (Town.tier ? 0.4 : 0.6))), sw = w / n, seg = Town.tier ? 2 : 1, i, k, prof = [];
      for (k = 0; k <= seg; k++) { var t = k / seg; prof.push([-(drop * t) - sag * Math.sin(PI * t), 0.03 + out * t]); }
      for (i = 0; i < n; i++) {
        var x0 = -w / 2 + i * sw, x1 = x0 + sw, col = i % 2 ? cbk : ca, e = prof[seg];
        for (k = 0; k < seg; k++) { var a = prof[k], b = prof[k + 1]; f.quad([x0, b[0], b[1]], [x1, b[0], b[1]], [x1, a[0], a[1]], [x0, a[0], a[1]], null, col, UP); f.quad([x0, b[0] - 0.008, b[1]], [x1, b[0] - 0.008, b[1]], [x1, a[0] - 0.008, a[1]], [x0, a[0] - 0.008, a[1]], null, mul(col, 0.5), [0, -1, 0]); }
        f.quad([x0, e[0] - 0.13, e[1]], [x1, e[0] - 0.13, e[1]], [x1, e[0], e[1]], [x0, e[0], e[1]], null, col, [0, 0, 1]); f.tri([x0, e[0] - 0.13, e[1]], [x1, e[0] - 0.13, e[1]], [(x0 + x1) / 2, e[0] - 0.22, e[1]], col, [0, 0, 1]);
        f.quad([x0, e[0] - 0.13, e[1] - 0.006], [x1, e[0] - 0.13, e[1] - 0.006], [x1, e[0], e[1] - 0.006], [x0, e[0], e[1] - 0.006], null, mul(col, 0.5), [0, 0, -1]);
      }
      var nb = 2; for (i = 0; i < nb; i++) { var bx = -w / 2 + 0.12 + i * (w - 0.24) / (nb - 1); rod(f, [bx, -drop - 0.42, 0.02], [bx, -drop + 0.0, 0.03 + out * 0.96], 0.014, IRON, 4); rod(f, [bx, -0.05, 0.02], [bx, -drop - 0.42, 0.02], 0.014, IRON, 4); }
      rod(f, [-w / 2, -drop - 0.01, 0.03 + out], [w / 2, -drop - 0.01, 0.03 + out], 0.012, IRON, 4);
      return { facade: f };
    },
    flowerBox: function (w, seed, flower) {
      var f = FB(), l = LB(), R = rng(seed || 3), tier = Town.tier, fc = flower == null ? pick(R, [0xffffff, 0xffffff, 0xff8a2a, 0xf06a9a]) : flower;
      f.box(-w / 2, -0.2, 0, w / 2, 0, 0.22, WOODC, 'xXYZy', A.wood); rod(f, [-w / 2 + 0.1, -0.2, 0.2], [-w / 2 + 0.1, -0.42, 0.01], 0.012, IRON, 3); rod(f, [w / 2 - 0.1, -0.2, 0.2], [w / 2 - 0.1, -0.42, 0.01], 0.012, IRON, 3);
      leafCards(l, [0, 0.1, 0.13], [w / 2, 0.22, 0.17], Math.round(w * (tier ? 10 : 6)), 0.32, R, 0x2f7a22, 0xa6de42); leafCards(l, [0, -0.12, 0.25], [w / 2, 0.18, 0.05], Math.round(w * (tier ? 5 : 2)), 0.24, R, 0x2f7a22, 0x8ccc38); leafCards(l, [0, 0.24, 0.17], [w / 2 * 0.9, 0.1, 0.13], Math.round(w * (tier ? 9 : 4)), 0.15, R, fc, mixc(fc, 0xffffff, 0.5));
      return { facade: f, leaf: l };
    },
    ivy: function (w, h, seed) {
      var l = LB(), f = FB(), R = rng(seed || 4), tier = Town.tier, pts = [], ns = Math.max(2, Math.round(w / 0.45)), i;
      for (i = 0; i < ns; i++) { var x = -w / 2 + R() * w, y = 0, top = h * (0.45 + R() * 0.55), px = x; while (y < top) { var ny = y + 0.3, nx = Math.max(-w / 2, Math.min(w / 2, x + (R() - 0.5) * 0.3)); if (tier) f.quad([x - 0.012, y, 0.015], [x + 0.012, y, 0.015], [nx + 0.012, ny, 0.015], [nx - 0.012, ny, 0.015], null, 0x5a4630, [0, 0, 1]); var k = 2; while (k--) pts.push([nx + (R() - 0.5) * 0.5, ny + (R() - 0.5) * 0.3, 0.05 + R() * 0.1]); x = nx; y = ny; } }
      wallCards(l, pts, 0.36, R, 0x2a7420, 0x9ed63e); return { leaf: l, facade: f };
    },
    hangingBasket: function (seed) {
      var f = FB(), l = LB(), R = rng(seed || 6); rod(f, [0, 0, 0], [0, 0.05, 0.42], 0.013, IRON, 4); rod(f, [0, -0.28, 0.02], [0, 0.03, 0.3], 0.01, IRON, 3);
      for (var i = 0; i < 3; i++) rod(f, [0, 0.04, 0.4], [Math.cos(i * 2.1) * 0.15, -0.36, 0.4 + Math.sin(i * 2.1) * 0.15], 0.004, IRON, 3);
      f.addGeo(new T.SphereGeometry(0.17, 10, 5, 0, PI * 2, PI / 2, PI / 2), K.mx([0, -0.36, 0.4]), 0x7a5232, A.white); leafCards(l, [0, -0.3, 0.4], [0.26, 0.2, 0.26], Town.tier ? 16 : 8, 0.26, R, 0x2f7a22, 0xa6de42); leafCards(l, [0, -0.5, 0.4], [0.22, 0.14, 0.22], Town.tier ? 6 : 3, 0.2, R, 0x2f7a22, 0x8ccc38);
      return { facade: f, leaf: l };
    },
    hangingSign: function (text) {
      var f = FB(), uv = A.chalk[text] || A.chalk.OPEN, y1 = -0.1, y0 = -0.36, z0 = 0.12, z1 = 0.64; rod(f, [0, 0, 0], [0, 0, 0.7], 0.014, IRON, 4); rod(f, [0, -0.25, 0.01], [0, 0, 0.3], 0.01, IRON, 3); rod(f, [0, 0, 0.2], [0, y1, 0.2], 0.005, IRON, 3); rod(f, [0, 0, 0.56], [0, y1, 0.56], 0.005, IRON, 3);
      f.box(-0.014, y0 - 0.02, z0 - 0.02, 0.014, y1 + 0.02, z1 + 0.02, WOODC, 'xXYzZy'); f.quad([0.016, y0, z1], [0.016, y0, z0], [0.016, y1, z0], [0.016, y1, z1], uv); f.quad([-0.016, y0, z0], [-0.016, y0, z1], [-0.016, y1, z1], [-0.016, y1, z0], uv);
      return { facade: f };
    },
    chalkboard: function (text) {
      var f = FB(), uv = A.chalk[text] || A.chalk.CAFE; f.box(-0.45, 0, 0, 0.45, 0.8, 0.035, WOODC, 'xXYZy', A.wood);
      f.quad([-0.4, 0.46, 0.038], [0.4, 0.46, 0.038], [0.4, 0.76, 0.038], [-0.4, 0.76, 0.038], uv); f.quad([-0.4, 0.04, 0.038], [0.4, 0.04, 0.038], [0.4, 0.46, 0.038], [-0.4, 0.46, 0.038], A.scribble);
      return { facade: f };
    },
    aFrame: function (text) {
      var f = FB(), uv = A.chalk[text] || A.chalk.OPEN, hw = 0.3, ht = 0.95, sp = 0.3, s, n = 1 / Math.hypot(ht, sp);
      for (s = -1; s <= 1; s += 2) {
        var P4 = function (x, t, o) { return [x, ht * t + o * sp * n, s * (sp * (1 - t) + 0.012 + o * ht * n)]; }, hint = [0, 0.3, s];
        f.quad(P4(-hw, 0, 0), P4(hw, 0, 0), P4(hw, 1, 0), P4(-hw, 1, 0), A.wood, null, hint); f.quad(P4(-hw, 0, -0.02), P4(hw, 0, -0.02), P4(hw, 1, -0.02), P4(-hw, 1, -0.02), null, mul(WOODC, 0.6), [0, -0.3, -s]);
        var a = P4(s > 0 ? -hw + 0.04 : hw - 0.04, 0.62, 0.006), b = P4(s > 0 ? hw - 0.04 : -hw + 0.04, 0.62, 0.006), c = P4(s > 0 ? hw - 0.04 : -hw + 0.04, 0.94, 0.006), d = P4(s > 0 ? -hw + 0.04 : hw - 0.04, 0.94, 0.006); f.quad(a, b, c, d, s > 0 ? uv : A.chalk['~'], null, hint);
        a = P4(s > 0 ? -hw + 0.04 : hw - 0.04, 0.12, 0.006); b = P4(s > 0 ? hw - 0.04 : -hw + 0.04, 0.12, 0.006); c = P4(s > 0 ? hw - 0.04 : -hw + 0.04, 0.62, 0.006); d = P4(s > 0 ? -hw + 0.04 : hw - 0.04, 0.62, 0.006); f.quad(a, b, c, d, A.scribble, null, hint);
      }
      return { facade: f };
    },
    bicycle: function (colour) {
      var b0 = PB(), b = PB(), col = colour == null ? 0xd8322a : colour, sil = 0xc9cdd0, dk = 0x1c1c1e, i, s;
      for (s = -1; s <= 1; s += 2) { var cx = s * 0.52; b0.g(K.tor(0.31, 0.022, 5, 16), dk, [cx, 0.335, 0]); b0.g(K.tor(0.285, 0.009, 3, 16), sil, [cx, 0.335, 0]); for (i = 0; i < 4; i++) { var a = i * PI / 4; rod(b0, [cx - Math.cos(a) * 0.28, 0.335 - Math.sin(a) * 0.28, 0], [cx + Math.cos(a) * 0.28, 0.335 + Math.sin(a) * 0.28, 0], 0.004, sil, 3); } b0.g(K.cyl(0.025, 0.025, 0.08, 6), sil, [cx, 0.335, 0], [PI / 2, 0, 0]); b0.addGeo(new T.TorusGeometry(0.34, 0.012, 3, 8, PI * 0.8), K.mx([cx, 0.335, 0], [0, 0, PI * 0.25]), col, P.white); }
      var BB = [-0.06, 0.3, 0], RA = [-0.52, 0.335, 0], FA = [0.52, 0.335, 0], ST = [-0.2, 0.74, 0], HT = [0.34, 0.86, 0], HB = [0.38, 0.62, 0], t = 0.017;
      rod(b0, BB, ST, t, col, 5); rod(b0, [-0.16, 0.6, 0], HB, t, col, 5); rod(b0, BB, HB, t, col, 5); rod(b0, RA, BB, 0.012, col, 4); rod(b0, RA, ST, 0.012, col, 4); rod(b0, HB, FA, 0.014, col, 4); rod(b0, HB, HT, 0.02, col, 5); rod(b0, HT, [0.31, 1.0, 0], 0.012, sil, 4); rod(b0, [0.31, 1.0, -0.26], [0.31, 1.0, 0.26], 0.012, sil, 4);
      rod(b0, [0.31, 1.0, 0.17], [0.27, 1.0, 0.28], 0.017, dk, 4); rod(b0, [0.31, 1.0, -0.17], [0.27, 1.0, -0.28], 0.017, dk, 4); rod(b0, ST, [-0.22, 0.88, 0], 0.012, sil, 4); b0.g(K.rbox(0.25, 0.05, 0.13, 0.02), dk, [-0.24, 0.9, 0]);
      b0.g(K.cyl(0.08, 0.08, 0.012, 10), sil, [-0.06, 0.3, 0.04], [PI / 2, 0, 0]); rod(b0, [-0.06, 0.3, 0.06], [0.05, 0.2, 0.06], 0.01, sil, 3); b0.g(K.box(0.08, 0.02, 0.07), dk, [0.06, 0.2, 0.1]);
      b0.addGeo(new T.BoxGeometry(0.3, 0.2, 0.26), K.mx([0.56, 0.84, 0]), 0xffffff, P.wood); rod(b0, [-0.72, 0.6, 0], [-0.3, 0.62, 0], 0.01, sil, 3); rod(b0, [-0.6, 0.335, 0], [-0.62, 0.6, 0], 0.008, sil, 3);
      b.append(b0, new T.Matrix4().makeTranslation(0, 0, 0.34).multiply(new T.Matrix4().makeRotationX(-0.17))); return { prop: b };
    },
    pot: function (kind, seed) {
      var b = PB(), l = LB(), R = rng(seed || 8), tier = Town.tier, fc = pick(R, [0xff8a2a, 0xffffff, 0xf06a9a, 0xf2c21c]);
      if (kind === 1) { b.g(K.lathe([[0.2, 0], [0.29, 0.5], [0.31, 0.52], [0.31, 0.58], [0.27, 0.58], [0.25, 0.54], [0, 0.54]], 14), TERRA); rod(b, [0, 0.5, 0], [0.03, 1.2, 0], 0.04, 0xffffff, 6, 0.028, P.bark); b.g(K.blob(0.36, 1, 0.25, 3), 0x2c6a25, [0.03, 1.55, 0]); leafCards(l, [0.03, 1.55, 0], [0.55, 0.5, 0.55], tier ? 26 : 12, 0.5, R, 0x2f7a22, 0xa4dc3e); }
      else if (kind === 2) { b.g(K.lathe([[0.22, 0], [0.36, 0.2], [0.38, 0.22], [0.38, 0.26], [0.33, 0.26], [0, 0.24]], 14), TERRA); leafCards(l, [0, 0.36, 0], [0.4, 0.2, 0.4], tier ? 16 : 8, 0.3, R, 0x2f7a22, 0xa6de42); leafCards(l, [0, 0.46, 0], [0.36, 0.1, 0.36], tier ? 14 : 6, 0.15, R, fc, mixc(fc, 0xffffff, 0.4)); }
      else { b.g(K.lathe([[0.13, 0], [0.2, 0.34], [0.22, 0.35], [0.22, 0.4], [0.18, 0.4], [0, 0.38]], 12), TERRA); b.g(K.blob(0.2, 1, 0.3, 5), 0x2c6a25, [0, 0.58, 0]); leafCards(l, [0, 0.62, 0], [0.34, 0.3, 0.34], tier ? 18 : 9, 0.3, R, 0x2f7a22, 0xa6de42); leafCards(l, [0, 0.78, 0], [0.28, 0.14, 0.28], tier ? 9 : 4, 0.15, R, fc, mixc(fc, 0xffffff, 0.4)); }
      return { prop: b, leaf: l };
    },
    wallLamp: function () {
      var b = PB(), g = PB(); b.g(K.rbox(0.1, 0.2, 0.03, 0.01), IRON, [0, 0, 0.015]); rod(b, [0, 0.02, 0.02], [0, 0.14, 0.26], 0.012, IRON, 4); rod(b, [0, 0.14, 0.26], [0, 0.08, 0.3], 0.008, IRON, 3);
      b.g(K.cone(0.11, 0.07, 6), IRON, [0, 0.085, 0.3]); b.g(K.cyl(0.05, 0.05, 0.015, 6), IRON, [0, -0.15, 0.3]); for (var i = 0; i < 6; i++) rod(b, [Math.cos(i * PI / 3) * 0.09, 0.05, 0.3 + Math.sin(i * PI / 3) * 0.09], [Math.cos(i * PI / 3) * 0.055, -0.15, 0.3 + Math.sin(i * PI / 3) * 0.055], 0.006, IRON, 3);
      g.g(K.cyl(0.08, 0.05, 0.19, 6), [1, 0.9, 0.62], [0, -0.05, 0.3]); return { prop: b, glow: g };
    },
    cafeTable: function (colour) {
      var b = PB(), cc = colour == null ? 0x2f7fd6 : colour, s, i; b.addGeo(new T.CylinderGeometry(0.36, 0.36, 0.035, 18), K.mx([0, 0.74, 0]), 0xffffff, P.wood); b.g(K.cyl(0.03, 0.03, 0.72, 6), IRON, [0, 0.37, 0]); b.g(K.cyl(0.2, 0.22, 0.025, 12), IRON, [0, 0.0125, 0]);
      for (s = -1; s <= 1; s += 2) { var cx = s * 0.66; b.g(K.rbox(0.38, 0.035, 0.38, 0.012), cc, [cx, 0.46, 0]); for (i = 0; i < 4; i++) rod(b, [cx + (i % 2 ? 0.16 : -0.16), 0, i < 2 ? 0.16 : -0.16], [cx + (i % 2 ? 0.15 : -0.15), 0.45, i < 2 ? 0.15 : -0.15], 0.014, cc, 4); rod(b, [cx + s * 0.17, 0.45, 0.15], [cx + s * 0.2, 0.9, 0.15], 0.014, cc, 4); rod(b, [cx + s * 0.17, 0.45, -0.15], [cx + s * 0.2, 0.9, -0.15], 0.014, cc, 4); b.g(K.rbox(0.03, 0.16, 0.36, 0.01), cc, [cx + s * 0.195, 0.8, 0]); }
      return { prop: b };
    }
  };
  Town.facadeProps = {};
  Object.keys(fp).forEach(function (k) {
    Town.facadeProps[k] = function () {
      if (!Town.ready) Town.init({}); var o = fp[k].apply(null, arguments), ps = [], g = new T.Group();
      for (var q in o) if (o[q] && o[q].isBuf && o[q].n) { var m = new T.Mesh(o[q].geo(), M[q]); m.castShadow = q !== 'glow'; m.receiveShadow = q !== 'glow'; g.add(m); ps.push({ geo: m.geometry, material: M[q] }); }
      return { geo: ps[0] && ps[0].geo, material: ps[0] && ps[0].material, parts: ps, group: g };
    };
  });

  /* ================= building generator: modular facade ================= */
  var FRAMEC = [0x2f7fd6, 0x1f8a6a], SHUTC = [0x2f7fd6, 0x1f8a6a, 0xb8322a, 0xf4f1ea, 0x3d5a80, 0x7a4a2a], AWN = [[0xf2b21e, 0xfbf6ea], [0xd8372c, 0xfbf6ea], [0x1f8a5a, 0xfbf6ea], [0x2f7fd6, 0xfbf6ea], [0x1f9aa6, 0x17808c], [0xc8643a, 0xf3e3bd], [0xf06a9a, 0xfbf6ea]];
  function buildBuilding(spec) {
    var w = spec.w || 8, d = spec.d || 9, fl = Math.max(1, spec.floors || 3), st = spec.style || 'brick', R = rng((spec.seed || 1) * 7919 + 13), tier = spec.tier == null ? Town.tier : spec.tier;
    var f = FB(), p = PB(), lf = LB(), gw = PB(), street = [], gh = 3.7, fh = 3.05, H = gh + (fl - 1) * fh, hw = w / 2, ts = 2.4, tile, tint, trim, avg, i, k;
    if (st === 'brick') { var bk = spec.brick != null ? spec.brick : Math.floor(R() * 3) % 3; tile = A.brick[bk]; tint = mul(WHITE, 0.95 + R() * 0.05); trim = pick(R, [0xf6f1e6, 0xefe8d8, 0xe2d6c0]); avg = [0xb9502f, 0xd08048, 0x80503a][bk]; }
    else if (st === 'stone') { tile = A.stone; tint = colr(pick(R, [0xffffff, 0xfff0d8, 0xf6e4d0, 0xf0f0e6])); trim = pick(R, [0xf6f1e6, 0x8a5a44]); avg = 0xe2cea6; }
    else if (st === 'plaster') { tile = A.plaster; tint = colr(pick(R, [0xf6e6bd, 0xf0cf9a, 0xfaf6ee, 0xcfe4ea, 0xf6c9b8, 0xcfe2bd, 0xf0b07e, 0xf7de82, 0xe8a9a0, 0xbfd8ee])); trim = pick(R, [0xfaf6ee, 0xe8e0d0, 0x8a5a44]); avg = 0xf1ece2; }
    else { tile = A.concrete; tint = colr(pick(R, [0xf2f4f4, 0xdde8ee, 0xf6ecd8, 0xc6d6dc, 0xf2d9c4])); trim = 0x3a4046; avg = 0xe4e4e0; }
    var modern = st === 'modern', pitched = spec.roof ? spec.roof === 'pitched' : (!modern && fl <= 3 && R() < 0.42), par = pitched ? 0.12 : modern ? 0.5 : 0.78, top = H + par, side = mul(tint, 0.9);
    var front = spec.front || (modern ? 'shop' : R() < 0.5 ? 'cafe' : 'shop'), cafe = front === 'cafe', pv = spec.pane != null ? (R(), spec.pane) : Math.floor(R() * 2) % 2, winType = modern ? 'ribbon' : (spec.rich ? (R(), true) : R() < 0.55) ? 'pane' : 'sash', shutters = !modern && R() < (winType === 'pane' ? 0.65 : 0.3), shc = winType === 'pane' && R() < 0.7 ? FRAMEC[pv] : pick(R, SHUTC), wv = Math.floor(R() * 6) % 6, dp = modern ? 0.08 : 0.17;
    var F = new Wall(f, -hw, 0, 0, 1, 0, R() * 5), Lw = new Wall(f, -hw, 0, -d, 0, 1, R() * 5), Rw = new Wall(f, hw, 0, 0, 0, -1, R() * 5), Bw = new Wall(f, hw, 0, -d, -1, 0, R() * 5);
    var add = function (o, x, y, z, ry) { var m = K.mx([x, y, z], [0, ry || 0, 0]); if (o.facade) f.append(o.facade, m); if (o.leaf) lf.append(o.leaf, m); if (o.prop) p.append(o.prop, m); if (o.glow) gw.append(o.glow, m); };
    var ch = function (pr) { var v = R(); return spec.rich ? true : v < pr; };
    var word = spec.sign || pick(R, WORDS.slice(0, 10)), chalkWord = A.chalk[word] ? word : pick(R, ['OPEN', 'CAFE']), aw = spec.awning != null ? (R(), AWN[spec.awning]) : pick(R, AWN), sv = Math.floor(R() * 2) % 2;
    /* --- ground floor --- */
    var pil = cafe ? 0 : 0.34, shopTop = 2.82, dw = 1.15, dpos = Math.floor(R() * 3) % 3, us = cafe ? 0.5 : pil, ue = w - us, du0 = dpos === 0 ? us : dpos === 1 ? ue - dw : (us + ue) / 2 - dw / 2, dt = spec.door != null ? (R(), spec.door) : cafe ? pick(R, [2, 2, 3, 0]) : pick(R, [0, 1, 1, 3]), dark = mul(trim, 0.55), doorC = du0 + dw / 2;
    var drawDoor = function () {
      if (dt === 2) F.box(du0 - 0.12, 0, du0 + dw + 0.12, 2.75, 0, 0.07, A.door[2], trim);
      else { F.recess(du0, 0, du0 + dw, shopTop - (cafe ? 0.32 : 0), 0.22, mul(trim, 0.8)); F.flat(du0, 0, du0 + dw, shopTop - (cafe ? 0.32 : 0), -0.22, A.door[dt]); if (cafe) F.box(du0 - 0.1, 2.5, du0 + dw + 0.1, 2.68, 0, 0.05, null, trim, true); }
      F.box(du0 - 0.12, 0, du0 + dw + 0.12, 0.05, 0, 0.3, null, 0xd8d0c0);
    };
    if (cafe) {
      var ops = [{ a: du0, b: du0 + dw, door: 1 }], spans = [[us, du0 - 0.35], [du0 + dw + 0.35, ue]], wins = [];
      spans.forEach(function (s) { var L = s[1] - s[0]; if (L < 1.7) return; var n = Math.max(1, Math.floor(L / 2.5)), sl = L / n; for (var q = 0; q < n; q++) { var c0 = s[0] + (q + 0.5) * sl; wins.push(c0); ops.push({ a: c0 - 0.72, b: c0 + 0.72 }); } });
      ops.sort(function (a, b) { return a.a - b.a; }); var cur = 0;
      ops.forEach(function (op) {
        F.rect(cur, 0, op.a, gh, 0, tile, ts, tint); cur = op.b;
        if (op.door) { if (dt === 2) F.rect(op.a, 0, op.b, gh, 0, tile, ts, tint); else F.rect(op.a, 2.5, op.b, gh, 0, tile, ts, tint); drawDoor(); return; }
        var b0 = 0.95, b1 = 2.55; F.rect(op.a, 0, op.b, b0, 0, tile, ts, tint); F.rect(op.a, b1, op.b, gh, 0, tile, ts, tint); F.recess(op.a, b0, op.b, b1, dp, mul(trim, 0.86)); F.flat(op.a, b0, op.b, b1, -dp, winType === 'sash' ? A.win[wv] : A.pane[pv]);
        F.box(op.a - 0.1, b0 - 0.1, op.b + 0.1, b0, 0, 0.11, null, trim, true); F.box(op.a - 0.12, b1, op.b + 0.12, b1 + 0.2, 0, 0.05, null, trim);
        var q = R(); if (spec.rich) q = (op.a + op.b) / 2 < doorC ? 0.6 : 0.1; if (q < 0.5) add(fp.flowerBox(1.5, 1 + Math.floor(R() * 50)), -hw + (op.a + op.b) / 2, b0 - 0.1, 0.11); else if (q < 0.8) { add(fp.chalkboard(chalkWord), -hw + (op.a + op.b) / 2, 0.03, 0.0); if (spec.rich) street.push({ kind: 'bicycle', o: fp.bicycle(0xd8322a), lx: -hw + (op.a + op.b) / 2 - 0.5, lz: 0.05, yaw: 0 }); } else street.push({ kind: 'bicycle', o: fp.bicycle(pick(R, [0xd8322a, 0x2f7fd6, 0x1f8a5a, 0xf2b21e])), lx: -hw + (op.a + op.b) / 2, lz: 0.02, yaw: R() < 0.5 ? 0 : PI });
      });
      F.rect(cur, 0, w, gh, 0, tile, ts, tint);
      if (ch(0.8)) { var aL = Math.max(0.3, Math.min(du0, wins.length ? Math.min.apply(null, wins) - 0.72 : du0) - 0.3), aR = Math.min(w - 0.3, Math.max(du0 + dw, wins.length ? Math.max.apply(null, wins) + 0.72 : 0) + 0.3); if (R() < 0.45 && wins.length) { var nw = wins.reduce(function (a, b) { return Math.abs(b - doorC) < Math.abs(a - doorC) ? b : a; }); aL = Math.min(du0, nw - 0.72) - 0.3; aR = Math.max(du0 + dw, nw + 0.72) + 0.3; } add(fp.awning(aR - aL, aw[0], aw[1], { out: 1.15, drop: 0.42 }), -hw + (aL + aR) / 2, 2.98, 0.02); }
      var sideDir = doorC > w / 2 ? -1 : 1;
      if (ch(0.6)) { var iw = 1.1 + R() * 0.8, ix = R() < 0.5 ? iw / 2 + 0.05 : w - iw / 2 - 0.05; add(fp.ivy(iw, Math.min(H - 0.3, 3.2 + R() * 3.2), 1 + Math.floor(R() * 90)), -hw + ix, 0, 0.0); }
      if (ch(0.55)) add(fp.hangingBasket(1 + Math.floor(R() * 50)), -hw + doorC + sideDir * (dw / 2 + 0.28), 2.62, 0.0);
      if (ch(0.7)) add(fp.hangingSign(R() < 0.6 ? 'OPEN' : chalkWord), -hw + doorC - sideDir * (dw / 2 + 0.3), 2.5, dt === 2 ? 0.07 : 0.0);
      if (ch(0.6)) add(fp.wallLamp(), -hw + doorC - sideDir * (dw / 2 + 0.34), 2.05, 0.0);
      if (ch(0.55)) street.push({ kind: 'aFrame', o: fp.aFrame(chalkWord), lx: -hw + doorC + sideDir * 1.25, lz: 1.0, yaw: (R() - 0.5) * 0.6 });
      var np = 1 + Math.floor(R() * 3); for (i = 0; i < np; i++) street.push({ kind: 'pot', o: fp.pot(Math.floor(R() * 3) % 3, 1 + Math.floor(R() * 60)), lx: -hw + doorC - sideDir * (dw / 2 + 0.45 + i * 0.55), lz: 0.36 + (i % 2) * 0.12, yaw: R() * 6 });
      if (w >= 7 && ch(0.35)) street.push({ kind: 'cafeTable', o: fp.cafeTable(pick(R, [0x2f7fd6, 0x1f8a5a, 0xd8322a, 0xf4f1ea])), lx: -hw + (doorC > w / 2 ? 2.0 : w - 2.0), lz: 1.0, yaw: (R() - 0.5) * 0.5 });
      var sh0 = Math.min(0.5, (w - 1.3) / 4), Fp0 = new Wall(p, -hw, 0, 0, 1, 0); F.box(w / 2 - sh0 * 2 - 0.06, 3.04, w / 2 + sh0 * 2 + 0.06, 3.16 + sh0, 0, 0.05, null, WOODC, true); Fp0.flat(w / 2 - sh0 * 2, 3.1, w / 2 + sh0 * 2, 3.1 + sh0, 0.058, P.board[word] || P.board.CAFE);
    } else {
      var gl = [], shut = R() < 0.08; if (du0 - us > 0.7) gl.push([us, du0 - 0.14]); if (ue - (du0 + dw) > 0.7) gl.push([du0 + dw + 0.14, ue]);
      F.box(0, 0, pil, gh, 0, 0.06, null, trim); F.box(w - pil, 0, w, gh, 0, 0.06, null, trim); F.rect(pil, shopTop, w - pil, gh, 0, tile, ts, tint); drawDoor();
      if (du0 - us > 0.01) F.flat(du0 - 0.14, 0, du0, shopTop, 0, null, trim); if (ue - du0 - dw > 0.01) F.flat(du0 + dw, 0, du0 + dw + 0.14, shopTop, 0, null, trim);
      if (du0 - us <= 0.7 && du0 - us > 0.01) F.flat(us, 0, du0 - 0.14, shopTop, 0, null, trim); if (ue - (du0 + dw) <= 0.7 && ue - du0 - dw > 0.01) F.flat(du0 + dw + 0.14, 0, ue, shopTop, 0, null, trim);
      gl.forEach(function (g) { var a = g[0], b = g[1], n = Math.ceil((b - a) / 2.6), pw = (b - a) / n; F.rect(a, 0, b, 0.5, 0, A.riser, 1.2, mixc(tint, WHITE, 0.6), 0.4); F.recess(a, 0.5, b, shopTop, 0.12, dark); F.box(a, 0.5, b, 0.56, 0, 0.05, null, trim); for (var q = 0; q < n; q++) F.flat(a + q * pw, 0.5, a + (q + 1) * pw, shopTop, -0.12, shut ? A.shutter : A.shop[sv]); });
      var suv = P.board[word] || P.board.CAFE, sh = Math.min(0.66, (w - 1.3) / 4), sw2 = sh * 4, sv0 = shopTop + 0.1, Fp = new Wall(p, -hw, 0, 0, 1, 0);
      F.box(pil, sv0 - 0.05, w - pil, sv0 + sh + 0.05, 0, 0.07, null, hexNum(P.boardBg[word] || '#333333'), true); Fp.flat(w / 2 - sw2 / 2, sv0, w / 2 + sw2 / 2, sv0 + sh, 0.078, suv);
      if (!modern && R() < 0.68) add(fp.awning(w - 2 * pil + 0.2, aw[0], aw[1], { out: 1.2, drop: 0.46 }), 0, shopTop + 0.03, 0.075); else if (modern) F.box(pil - 0.1, shopTop, w - pil + 0.1, shopTop + 0.09, 0, 1.0, null, 0x3a4046, true);
      if (!modern && R() < 0.3) add(fp.hangingSign(chalkWord), -hw + 0.17, 2.6, 0.06); if (R() < 0.35) add(fp.wallLamp(), hw - 0.17, 2.3, 0.06);
      if (R() < 0.35) street.push({ kind: 'aFrame', o: fp.aFrame(chalkWord), lx: -hw + doorC + (doorC > w / 2 ? -1.3 : 1.3), lz: 1.0, yaw: (R() - 0.5) * 0.6 });
    }
    if (!modern) F.box(0, gh - 0.1, w, gh + 0.1, 0, 0.1, null, trim, true); else F.flat(0, gh - 0.06, w, gh + 0.06, 0.012, null, trim);
    /* --- upper floors --- */
    var upper = function (W, len, tn, isFront) {
      var nb = Math.max(1, Math.round(len / 2.7)), bw = len / nb;
      for (var kf = 1; kf < fl; kf++) for (var b = 0; b < nb; b++) {
        var v0 = gh + (kf - 1) * fh, u0 = b * bw, ww, wh, sl, uv;
        if (modern) { ww = Math.min(2.6, bw * 0.84); wh = 1.45; sl = 0.95; uv = A.ribbon; } else { ww = Math.min(shutters ? 1.12 : 1.35, bw * (shutters ? 0.42 : 0.52)); wh = 1.62; sl = 0.85; uv = winType === 'pane' ? A.pane[pv] : A.win[(wv + (R() < 0.4 ? Math.floor(R() * 6) : 0)) % 6]; }
        var a0 = u0 + (bw - ww) / 2, a1 = u0 + (bw + ww) / 2, b0 = v0 + sl, b1 = b0 + wh;
        winCell(W, u0, v0, u0 + bw, v0 + fh, a0, b0, a1, b1, tile, ts, tn, uv, trim, dp, !modern, !modern && tier > 0);
        if (shutters) { var sw = ww / 2; W.box(a0 - sw - 0.03, b0, a0 - 0.03, b1, 0, 0.045, A.louvre, mul(shc, 0.7), false, shc); W.box(a1 + 0.03, b0, a1 + sw + 0.03, b1, 0, 0.045, A.louvre, mul(shc, 0.7), false, shc); }
        if (isFront && !modern && R() < (tier ? (cafe ? 0.5 : 0.28) : 0.12)) add(fp.flowerBox(ww + 0.2, 1 + Math.floor(R() * 80)), -hw + (a0 + a1) / 2, b0 - 0.1, 0.11);
        else if (tier === 2 && !modern && R() < 0.07) W.box(u0 + bw / 2 - 0.4, b0 - 0.78, u0 + bw / 2 + 0.4, b0 - 0.2, 0, 0.28, A.ac, 0xdcdbd4, true);
      }
      W.rect(0, H, len, top, 0, tile, ts, tn);
    };
    upper(F, w, tint, true);
    if (!modern && !pitched) F.box(0, H - 0.02, w, H + 0.22, 0, 0.16, null, trim, true);
    var cs = spec.corner === true ? [1, 1] : spec.corner === -1 ? [1, 0] : spec.corner === 1 ? [0, 1] : [0, 0];
    [[Lw, cs[0]], [Rw, cs[1]]].forEach(function (e) {
      var W = e[0]; if (!e[1]) W.rect(0, 0, d, top, 0, tile, ts, side); else { winCell(W, 0, 0, d, gh, d / 2 - 1.3, 0.5, d / 2 + 1.3, shopTop, tile, ts, side, A.shop[1 - sv], trim, 0.12, true, false); upper(W, d, side, false); }
      if (pitched) { var rise = d * 0.27, ns = 5; for (var q = 0; q < ns; q++) { var y0 = top + rise * q / ns, y1 = top + rise * (q + 1) / ns, h0 = d / 2 * (1 - q / ns), h1 = d / 2 * (1 - (q + 1) / ns); if (h1 > 0.01) W.rect(d / 2 - h1, y0 - top + top, d / 2 + h1, y1, 0, tile, ts, side); W.b.tri(W.pt(d / 2 - h0, y0), W.pt(d / 2 - h1, y0), W.pt(d / 2 - h1, y1), mul(avg, 0.85), W.n); W.b.tri(W.pt(d / 2 + h0, y0), W.pt(d / 2 + h1, y0), W.pt(d / 2 + h1, y1), mul(avg, 0.85), W.n); } }
    });
    Bw.rect(0, 0, w, top, 0, tile, ts, mul(side, 0.94));
    for (k = 1; k < fl; k++) for (i = 0; i < 2; i++) Bw.flat(w * (0.25 + i * 0.5) - 0.55, gh + (k - 1) * fh + 0.9, w * (0.25 + i * 0.5) + 0.55, gh + (k - 1) * fh + 2.4, 0.015, A.win[(wv + i + k) % 6]);
    Bw.flat(w * 0.5 - 0.5, 0, w * 0.5 + 0.5, 2.3, 0.015, A.door[0]);
    var sk = [0.6, 0.58, 0.55]; F.rect(0, -2, w, 0, 0, A.concrete, ts, sk); Lw.rect(0, -2, d, 0, 0, A.concrete, ts, sk); Rw.rect(0, -2, d, 0, 0, A.concrete, ts, sk); Bw.rect(0, -2, w, 0, 0, A.concrete, ts, sk);
    if (tier > 0) rod(f, F.pt(w - 0.14, 0, 0.09), F.pt(w - 0.14, H + (pitched ? 0 : 0), 0.09), 0.045, mul(trim, 0.55), 6);
    /* --- roof --- */
    var yR = H + 0.12, pc = mul(side, 0.8), cp = modern ? 0x3a4046 : trim, t = 0.24, hTop = top + 0.07;
    if (pitched) {
      var rise2 = d * 0.27, tanv = rise2 / (d / 2), ov = 0.42, yE = top - ov * tanv, Ls = Math.hypot(d / 2 + ov, rise2 + ov * tanv), uy = [0, (rise2 + ov * tanv) / Ls, -(d / 2 + ov) / Ls], ox = 0.28;
      f.tiled([-hw - ox, yE + 0.03, ov], [1, 0, 0], uy, w + 2 * ox, Ls, A.tiles, 1.7, 1.7, WHITE, 0, 0); f.tiled([hw + ox, yE + 0.03, -d - ov], [-1, 0, 0], [0, uy[1], -uy[2]], w + 2 * ox, Ls, A.tiles, 1.7, 1.7, WHITE, 0, 0);
      f.quad([-hw - ox, yE, ov], [hw + ox, yE, ov], [hw + ox, top + rise2, -d / 2], [-hw - ox, top + rise2, -d / 2], null, 0x5a3a26, [0, -1, 0]); f.quad([-hw - ox, yE, -d - ov], [hw + ox, yE, -d - ov], [hw + ox, top + rise2, -d / 2], [-hw - ox, top + rise2, -d / 2], null, 0x5a3a26, [0, -1, 0]);
      f.box(-hw - ox, yE - 0.1, ov - 0.02, hw + ox, yE + 0.04, ov + 0.03, trim, 'xXYZy'); rod(f, [-hw - ox, yE - 0.02, ov + 0.09], [hw + ox, yE - 0.02, ov + 0.09], 0.065, 0x4a4f54, 6);
      rod(f, [-hw - ox, top + rise2 + 0.04, -d / 2], [hw + ox, top + rise2 + 0.04, -d / 2], 0.09, 0xa84a2a, 6);
      if (R() < 0.75) { var chx = -hw + 1 + R() * (w - 2.7), chz = -d / 2 - 0.4 - R() * 1.2, chb = top + rise2 * (1 - (Math.abs(chz + d / 2) + 0.7) / (d / 2)) - 0.1, cht = top + rise2 + 0.75, ct = A.brick[0];
        new Wall(f, chx, chb, chz + 0.7, 1, 0).rect(0, 0, 0.7, cht - chb, 0, ct, ts, WHITE); new Wall(f, chx + 0.7, chb, chz, -1, 0).rect(0, 0, 0.7, cht - chb, 0, ct, ts, WHITE); new Wall(f, chx, chb, chz, 0, 1).rect(0, 0, 0.7, cht - chb, 0, ct, ts, WHITE); new Wall(f, chx + 0.7, chb, chz + 0.7, 0, -1).rect(0, 0, 0.7, cht - chb, 0, ct, ts, WHITE);
        f.box(chx - 0.06, cht, chz - 0.06, chx + 0.76, cht + 0.1, chz + 0.76, 0xd8d0c0, 'xXYzZy'); f.g(K.cyl(0.11, 0.13, 0.3, 8), 0xb8552f, [chx + 0.35, cht + 0.25, chz + 0.35]); }
      hTop = top + rise2 + 0.15;
    } else {
      f.tiled([-hw, yR, 0], [1, 0, 0], [0, 0, -1], w, d, A.roof, 3, 3, WHITE, 0, 0);
      f.quad([-hw, yR, -t], [hw, yR, -t], [hw, top, -t], [-hw, top, -t], null, pc, [0, 0, -1]); f.quad([-hw, yR, -d + t], [hw, yR, -d + t], [hw, top, -d + t], [-hw, top, -d + t], null, pc, [0, 0, 1]);
      f.quad([-hw + t, yR, 0], [-hw + t, yR, -d], [-hw + t, top, -d], [-hw + t, top, 0], null, pc, [1, 0, 0]); f.quad([hw - t, yR, 0], [hw - t, yR, -d], [hw - t, top, -d], [hw - t, top, 0], null, pc, [-1, 0, 0]);
      f.box(-hw - 0.05, top, -t, hw + 0.05, top + 0.07, 0.05, cp); f.box(-hw - 0.05, top, -d - 0.05, hw + 0.05, top + 0.07, -d + t, cp); f.box(-hw - 0.05, top, -d + t, -hw + t, top + 0.07, -t, cp); f.box(hw - t, top, -d + t, hw + 0.05, top + 0.07, -t, cp);
      var na = tier ? 1 + Math.floor(R() * 3) : 1;
      for (i = 0; i < na; i++) { var ax = -hw + 1 + R() * (w - 2), az = -1.2 - R() * (d - 2.6); f.box(ax - 0.45, yR + 0.1, az - 0.2, ax + 0.45, yR + 0.76, az + 0.2, 0xdcdbd4, 'xXYzZ', A.ac); f.box(ax - 0.4, yR, az - 0.15, ax + 0.4, yR + 0.1, az + 0.15, 0x55595c, 'xXzZ'); }
      if (R() < 0.55) { var tx = -hw + 1.2 + R() * (w - 2.4), tz = -d + 1.3 + R() * 1.5, tc = pick(R, [0xd9dde0, 0x3f86c4, 0xeae6da]); f.g(K.cyl(0.62, 0.62, 1.3, 14), tc, [tx, yR + 1.15, tz]); f.g(K.cone(0.66, 0.28, 14), mul(tc, 0.85), [tx, yR + 1.94, tz]); for (k = 0; k < 4; k++) f.g(K.box(0.07, 0.5, 0.07), 0x6a6f72, [tx + (k % 2 ? 0.4 : -0.4), yR + 0.25, tz + (k < 2 ? 0.4 : -0.4)]); }
      if (R() < 0.6) { var nx = -hw + 0.8 + R() * (w - 1.6), nz = -1 - R() * (d - 2); rod(f, [nx, yR, nz], [nx, yR + 2.7, nz], 0.022, 0x8a8f92, 4); for (k = 0; k < 3; k++) f.g(K.box(0.95 - k * 0.22, 0.022, 0.022), 0x8a8f92, [nx, yR + 1.9 + k * 0.3, nz]); }
      if (fl >= 3 && tier && R() < 0.5) { var hx = -hw + 0.6, hz = -d + 0.6, hwl = [new Wall(f, hx, yR, hz + 2.3, 1, 0), new Wall(f, hx + 2.3, yR, hz, -1, 0), new Wall(f, hx, yR, hz, 0, 1), new Wall(f, hx + 2.3, yR, hz + 2.3, 0, -1)]; hwl.forEach(function (W2) { W2.rect(0, 0, 2.3, 2.3, 0, tile, ts, side); }); f.box(hx - 0.08, yR + 2.3, hz - 0.08, hx + 2.38, yR + 2.4, hz + 2.38, cp, 'xXYzZy'); hwl[0].flat(0.65, 0, 1.65, 2.05, 0.012, A.door[0]); }
    }
    return { facade: f, prop: p, leaf: lf, glow: gw, street: street, w: w, d: d, h: hTop, word: word, door: [du0, du0 + dw], eave: H, front: front, roof: pitched ? 'pitched' : 'flat' };
  }
  /* MC.Town.building(spec) → { group, geo: { facade, prop, leaf, glow }, w, d, h }. Front faces local +z at z = 0, body runs to z = -d, base at y = 0 (skirt to -2).
     spec: { w, d, floors, style: 'brick'|'plaster'|'stone'|'modern', seed, sign, corner, front: 'cafe'|'shop', roof: 'pitched'|'flat', streetProps: false to leave the pavement items out } */
  Town.building = function (spec) {
    if (!Town.ready) Town.init({}); spec = spec || {}; var b = buildBuilding(spec), g = new T.Group(), geo = {}, meshes = [], tris = 0, bufs = { facade: b.facade, prop: b.prop, leaf: b.leaf, glow: b.glow };
    if (spec.streetProps !== false) b.street.forEach(function (it) { var m = K.mx([it.lx, 0, it.lz], [0, it.yaw || 0, 0]); for (var q in it.o) if (it.o[q] && it.o[q].isBuf) bufs[q].append(it.o[q], m); });
    for (var q in bufs) if (bufs[q].n) { geo[q] = bufs[q].geo(); var m1 = new T.Mesh(geo[q], M[q]); m1.castShadow = q !== 'glow'; m1.receiveShadow = q !== 'glow'; g.add(m1); meshes.push(m1); tris += bufs[q].n / 3; }
    return { group: g, geo: geo, meshes: meshes, w: b.w, d: b.d, h: b.h, sign: b.word, front: b.front, roof: b.roof, street: b.street.map(function (it) { return { kind: it.kind, x: it.lx, z: it.lz, yaw: it.yaw }; }), triangles: Math.round(tris) };
  };

  /* ================= skyline ================= */
  Town.skyline = function (o) {
    o = o || {}; if (!Town.ready) Town.init({});
    var n = o.count || (Town.tier ? 70 : 36), R = rng(o.seed || 9), c = o.center || { x: 0, z: 0 }, rad = o.radius || 520, dep = o.depth == null ? 220 : o.depth, a0 = o.arc ? o.arc[0] : 0, a1 = o.arc ? o.arc[1] : PI * 2, sky = colr(o.skyColor == null ? 0xbfdcf2 : o.skyColor), haze = o.haze == null ? 0.32 : o.haze;
    var g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); var uv = g.attributes.uv; for (var q = 8; q < 12; q++) uv.setXY(q, 0.5, 0.02);
    var mat = M.tower.clone(); mat.map = M.tower.map.clone(); mat.map.repeat.set(3, 7); mat.map.needsUpdate = true;
    var mesh = new T.InstancedMesh(g, mat, n), m = new T.Matrix4(), ps = new T.Vector3(), sc = new T.Vector3(), qt = new T.Quaternion(), e = new T.Euler(), col = new T.Color();
    for (var i = 0; i < n; i++) {
      var a = a0 + (a1 - a0) * ((i + R()) / n), r = rad + R() * dep, h = (o.minH || 40) + Math.pow(R(), 1.7) * ((o.maxH || 170) - (o.minH || 40)), w = 18 + R() * 26, d = 18 + R() * 26, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      ps.set(x, (o.baseY || 0) - 6, z); sc.set(w, h + 6, d); qt.setFromEuler(e.set(0, R() * PI, 0)); mesh.setMatrixAt(i, m.compose(ps, qt, sc));
      var t = pick(R, [[0.72, 0.86, 1], [0.6, 0.8, 1], [0.9, 0.95, 1], [0.7, 0.92, 0.95], [1, 0.97, 0.9]]), hz = Math.min(0.8, haze + (r - rad) / Math.max(1, dep) * 0.3); col.setRGB(t[0] + (sky[0] * 1.4 - t[0]) * hz, t[1] + (sky[1] * 1.4 - t[1]) * hz, t[2] + (sky[2] * 1.4 - t[2]) * hz); mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.name = 'town-skyline'; return mesh;
  };

  /* ================= along(): dress a road as a town street ================= */
  function wire(B, a, b, sag, rad, col, seg) {
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], hl = Math.sqrt(dx * dx + dz * dz) || 1, sx = -dz / hl, sz = dx / hl, prev = null, c = colr(col), dirs = [[0, 1, 0], [sx * 0.866, -0.5, sz * 0.866], [-sx * 0.866, -0.5, -sz * 0.866]];
    for (var i = 0; i <= seg; i++) {
      var t = i / seg, px = a[0] + dx * t, py = a[1] + dy * t - sag * 4 * t * (1 - t), pz = a[2] + dz * t, ring = dirs.map(function (q) { return [px + q[0] * rad, py + q[1] * rad, pz + q[2] * rad]; });
      if (prev) for (var k = 0; k < 3; k++) { var k2 = (k + 1) % 3; B.quad(prev[k], ring[k], ring[k2], prev[k2], null, c, [dirs[k][0] + dirs[k2][0], dirs[k][1] + dirs[k2][1], dirs[k][2] + dirs[k2][2]]); }
      prev = ring;
    }
  }
  var LAMP_ON = { g: [0.1, 1, 0.5], a: [1, 0.72, 0.05], r: [1, 0.12, 0.08], ps: [1, 0.15, 0.1], pg: [0.15, 1, 0.5] };
  Town.cycle = 20;
  Town.update = function (time) { for (var i = 0; i < Town.signals.length; i++) Town.signals[i].tick(time); };
  Town.along = function (o) {
    if (!Town.ready) Town.init({ tier: o.tier });
    var pts = o.pts, n = pts.length, from = Math.max(0, o.from || 0), to = Math.min(n - 1, o.to == null ? n - 1 : o.to), hw = o.roadHalfWidth || 3.4, sw = o.sidewalk == null ? 3.2 : o.sidewalk, sides = o.sides || [-1, 1];
    var tier = o.tier == null ? Town.tier : Math.min(o.tier, Town.tier), dens = o.density == null ? 0.8 : o.density, seed = o.seed || 1, R = rng(seed * 2654435761), H = o.heightAt || function () { return 0; }, skip = o.skip || function () { return false; };
    var roadY = o.roadY == null ? 0.03 : o.roadY, KH = 0.15, left = (o.traffic || 'left') === 'left', chunkLen = o.chunk || 120, wantB = o.buildings !== false, lines = o.lines !== false, i, j, k;
    var S = new Float32Array(n); for (i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    for (i = 0; i < n; i++) { var p0 = pts[i]; if (p0.tx == null) { var pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n - 1, i + 1)], ll = Math.hypot(pb.x - pa.x, pb.z - pa.z) || 1; p0.tx = (pb.x - pa.x) / ll; p0.tz = (pb.z - pa.z) / ll; } }
    var s0 = S[from], s1 = S[to];
    function at(s) {
      var lo = from, hi = to - 1; if (s <= s0) lo = from; else if (s >= s1) lo = to - 1; else { while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (S[mid] <= s) lo = mid; else hi = mid - 1; } }
      var a = pts[lo], b = pts[lo + 1], t = Math.max(0, Math.min(1, (s - S[lo]) / ((S[lo + 1] - S[lo]) || 1))), tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, l = Math.hypot(tx, tz) || 1;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: tx / l, tz: tz / l };
    }
    function off(p, side, dist) { return [p.x - side * p.tz * dist, p.z + side * p.tx * dist]; }
    var nCh = Math.max(1, Math.ceil((s1 - s0) / chunkLen)), chunks = []; for (i = 0; i < nCh; i++) chunks.push({});
    function cb(s, mat) { var c = chunks[Math.max(0, Math.min(nCh - 1, Math.floor((s - s0) / chunkLen)))]; return c[mat] || (c[mat] = new Buf(mat === 'facade' ? A.white : mat === 'leaf' ? [0.25, 0.75] : P.white)); }
    function frame(x, y, z, zx, zz, yaw) { var m = new T.Matrix4(); m.set(zz, 0, zx, x, 0, 1, 0, y, -zx, 0, zz, z, 0, 0, 0, 1); if (yaw) m.multiply(new T.Matrix4().makeRotationY(yaw)); return m; }
    var items = [], colliders = [], boxes = [], sigs = [], sigBuf = new Buf([0, 0]);
    var byKind = {};
    function putAt(kind, parts2, x, z, zx, zz, yaw, s, side, yBase) {
      if (skip(x, z)) return null; var y = yBase == null ? H(x, z) + KH : yBase, m = frame(x, y, z, zx, zz, yaw);
      for (var q in parts2) if (parts2[q] && parts2[q].isBuf) { cb(s, q).append(parts2[q], m); byKind[kind] = (byKind[kind] || 0) + parts2[q].n / 3; }
      items.push({ kind: kind, x: x, y: y, z: z, s: s, side: side }); return { m: m, x: x, y: y, z: z };
    }
    function put(kind, parts2, s, side, dist, yaw, onRoad) { var p = at(s), q = off(p, side, dist); return putAt(kind, parts2, q[0], q[1], side * p.tz, -side * p.tx, yaw, s, side, onRoad ? H(q[0], q[1]) + roadY : null); }
    function travel(side) { return left ? -side : side; }
    var cr = (o.crossings || []).filter(function (c) { return c > from + 2 && c < to - 2; }), crS = cr.map(function (c) { return S[c]; });
    function nearCross(s, r) { for (var q = 0; q < crS.length; q++) if (Math.abs(crS[q] - s) < r) return true; return false; }

    /* ---- sidewalk + kerb ---- */
    sides.forEach(function (side) {
      var ds = [0, 0.2, sw * 0.5, sw + (wantB ? 0.45 : 0)], prev = null;
      for (var ii = from; ii <= to; ii++) {
        var p = pts[ii], row = ds.map(function (dd) { var q = off(p, side, hw + dd); return [q[0], H(q[0], q[1]) + KH, q[1]]; }), mid = off(p, side, hw + sw * 0.5);
        row.sk = skip(mid[0], mid[1]); row.b = [row[0][0], row[0][1] - KH - 0.12, row[0][2]]; row.e = [row[3][0], row[3][1] - 0.8, row[3][2]]; row.u = S[ii] / 3.2;
        if (prev && !row.sk && !prev.sk) {
          var B = cb(S[ii], 'walk'), u0 = prev.u, u1 = row.u, rd = [side * p.tz, 0, -side * p.tx];
          B.quad(prev.b, row.b, row[0], prev[0], [u0, 0.006, u1, 0.056], [0.86, 0.86, 0.86], rd);
          for (var jj = 0; jj < 3; jj++) B.quad(prev[jj], row[jj], row[jj + 1], prev[jj + 1], [u0, ds[jj] / 3.2, u1, ds[jj + 1] / 3.2], WHITE, UP);
          B.quad(prev[3], row[3], row.e, prev.e, [u0, 0.006, u1, 0.056], [0.6, 0.6, 0.6], [-rd[0], 0, -rd[2]]);
        }
        prev = row;
      }
    });

    /* ---- road decals (drawn in this order: wear, lines, crossings, covers) ---- */
    function decal(s, lat, len, wid, uv, col, yaw, sub) {
      var p = at(s), cx = p.x - p.tz * lat, cz = p.z + p.tx * lat; if (skip(cx, cz)) return;
      var c = Math.cos(yaw || 0), sn = Math.sin(yaw || 0), ax = p.tx * c - p.tz * sn, az = p.tz * c + p.tx * sn, bx = -az, bz = ax, B = cb(s, 'decal'), ns = sub || 1, L = roadY + 0.012;
      function P3(a, b) { var x = cx + ax * a + bx * b, z = cz + az * a + bz * b; return [x, H(x, z) + L, z]; }
      for (var q = 0; q < ns; q++) { var a0 = -len / 2 + len * q / ns, a1 = -len / 2 + len * (q + 1) / ns; B.quad(P3(a0, -wid / 2), P3(a0, wid / 2), P3(a1, wid / 2), P3(a1, -wid / 2), [uv[0], uv[1] + (uv[3] - uv[1]) * q / ns, uv[2], uv[1] + (uv[3] - uv[1]) * (q + 1) / ns], col, UP); }
    }
    var span = s1 - s0, nWear = Math.round(span * dens * (tier ? 0.2 : 0.07));
    for (i = 0; i < nWear; i++) {
      var ws = s0 + 2 + R() * (span - 4), wl = (R() - 0.5) * 2 * (hw - 0.9), wk = R();
      if (wk < 0.22) decal(ws, wl, 2 + R() * 2.4, 1.1 + R() * 1.1, D.patch[0], WHITE, (R() - 0.5) * 0.2, 2); else if (wk < 0.4) decal(ws, wl, 1.2 + R() * 0.8, 1.2 + R() * 0.8, D.patch[1], WHITE, (R() - 0.5) * 0.3);
      else if (wk < 0.75) { var ss = 1.4 + R() * 2.2; decal(ws, wl, ss, ss, D.stain[R() < 0.5 ? 0 : 1], WHITE, R() * 6.28); } else decal(ws, wl * 0.8, 0.7, 3 + R() * 2.5, D.crack[R() < 0.5 ? 0 : 1], WHITE, PI / 2 + (R() - 0.5) * 1.2, 2);
    }
    if (lines) {
      var lineAt = function (lat, wid, dash, uvr) {
        for (var ii = from; ii < to; ii++) {
          if (dash && ((ii - from) % 4) > 1) continue; if (nearCross((S[ii] + S[ii + 1]) / 2, 3.2)) continue;
          var a = pts[ii], b = pts[ii + 1], B = cb(S[ii], 'decal'), L = roadY + 0.012, P3 = function (p, l) { var x = p.x - p.tz * l, z = p.z + p.tx * l; return [x, H(x, z) + L, z]; };
          if (skip(a.x, a.z)) continue; B.quad(P3(a, lat - wid / 2), P3(a, lat + wid / 2), P3(b, lat + wid / 2), P3(b, lat - wid / 2), uvr, WHITE, UP);
        }
      };
      var lu = [D.white[0], D.white[1], D.white[0] + (D.white[2] - D.white[0]) * 0.25, D.white[3]];
      lineAt(0, 0.13, true, lu); lineAt(hw - 0.2, 0.12, false, lu); lineAt(-hw + 0.2, 0.12, false, lu);
    }
    crS.forEach(function (cs) {
      for (var lat = -hw + 0.5; lat <= hw - 0.5 + 1e-3; lat += 0.92) decal(cs, lat, 3.2, 0.48, D.white, WHITE, 0, 2);
      [-1, 1].forEach(function (side) { var dir = travel(side); decal(cs - dir * 3.1, side * hw / 2, 0.42, hw - 0.4, D.white, WHITE, 0); if (tier) decal(cs - dir * 10, side * hw / 2, 3, 1, D.arrow, WHITE, dir > 0 ? 0 : PI, 2); });
    });
    sides.forEach(function (side) { for (var gs = s0 + 6 + R() * 6; gs < s1 - 3; gs += 15 + R() * 6) decal(gs, side * (hw - 0.29), 0.9, 0.46, D.grate, WHITE, 0); });
    for (var ms = s0 + 9; ms < s1 - 4; ms += 30 + R() * 16) { if (nearCross(ms, 3)) ms += 4; decal(ms, (R() - 0.5) * hw * 0.9, 1.2, 1.2, D.manhole, WHITE, R() * 6.28); if (tier && R() < 0.5) decal(ms + 6 + R() * 6, (R() - 0.5) * hw, 0.62, 0.62, D.cover, WHITE, 0); }

    /* ---- kerbside furniture ---- */
    var used = {}, slot = function (s) { return Math.round((s - s0) / 1.75); };
    function free(side, s, r) { for (var q = -r; q <= r; q++) if (used[side + ':' + (slot(s) + q)]) return false; return true; }
    function take(side, s, r) { for (var q = -r; q <= r; q++) used[side + ':' + (slot(s) + q)] = 1; }
    function coll(r0, x, z, r) { colliders.push({ x: x, z: z, r: r, kind: r0 }); }
    crS.forEach(function (cs, ci) {
      sides.forEach(function (side) {
        var dir = travel(side), tl = parts.trafficLight(dir * side), r = put('trafficLight', { prop: tl.prop }, cs - dir * 3.7, side, hw + 0.45);
        if (r) { coll('signal', r.x, r.z, 0.25); var sg = { x: r.x, y: r.y + 5.9, z: r.z, state: 'g', phase: ci * 7.3, ranges: [] }; tl.lamps.forEach(function (l) { var st = sigBuf.n; sigBuf.append(l.buf, r.m); sg.ranges.push({ role: l.role, start: st, count: l.buf.n }); }); sigs.push(sg); }
        put('sign', parts.sign(ci % 2 ? 'name2' : 'name'), cs + dir * 3.3, side, hw + 0.45); put('bollard', parts.bollard(), cs - 2.3, side, hw + 0.32); put('bollard', parts.bollard(), cs + 2.3, side, hw + 0.32);
        take(side, cs, 3);
      });
    });
    var sA = sides[0], sB = sides.length > 1 ? sides[1] : sides[0], poles = [];
    for (var ps = s0 + 5, pk = 0; ps < s1 - 2; ps += 28, pk++) {
      var pp = ps; if (!free(sA, pp, 0)) pp += 3.5; var pr = put('pole', parts.pole(pk % 3 === 1 ? 1 : 0), pp, sA, hw + 0.5);
      if (!pr) continue; pr.s = pp; pr.side = sA; pr.at = parts.pole(pk % 3 === 1 ? 1 : 0).attach; pr.drops = 0; poles.push(pr); coll('pole', pr.x, pr.z, 0.3); take(sA, pp, 0);
      if (pk === 0) { if (put('hydrant', parts.hydrant(), pp + 2.0, sA, hw + 0.62, -0.5)) coll('hydrant', items[items.length - 1].x, items[items.length - 1].z, 0.3); put('bin', parts.bin('green'), pp + 3.05, sA, hw + 0.8, 0.12); put('bin', parts.bin('blue'), pp + 3.75, sA, hw + 0.72, -0.1); put('cone', parts.cone(), pp + 4.6, sA, hw + 0.5); take(sA, pp + 2.6, 1); take(sA, pp + 4.4, 0); }
    }
    for (var ls = s0 + (sA === sB ? 19 : 12); ls < s1 - 2; ls += 24) { var lp = ls; if (!free(sB, lp, 0)) lp += 3.5; var lr = put('lamp', parts.lamp(), lp, sB, hw + 0.5); if (lr) { coll('lamp', lr.x, lr.z, 0.25); take(sB, lp, 0); } }
    sides.forEach(function (side, si) {
      for (var tsn = s0 + 8.75 + si * 5.25; tsn < s1 - 3; tsn += tier ? 10.5 : 17.5) { if (!free(side, tsn, 0) || R() > 0.55 + dens * 0.45) continue; var tr = put('tree', parts.streetTree(Math.floor(R() * 4) % 4), tsn, side, hw + 0.9, R() * 6.28); if (tr) { coll('tree', tr.x, tr.z, 0.35); take(side, tsn, 0); } }
    });
    var SIGNS = ['speed30', 'noU', 'oneway', 'stop'], lastHyd = {}, lastSign = {};
    sides.forEach(function (side) {
      lastHyd[side] = side === sA ? s0 + 7 : -99; lastSign[side] = -99;
      for (var fs = s0 + 3.5; fs < s1 - 2; fs += 3.5) {
        if (!free(side, fs, 0) || R() > dens * (tier ? 0.62 : 0.3)) continue; var q = R(), dir = travel(side), rr;
        if (q < 0.2) { put('bin', parts.bin('green'), fs - 0.4, side, hw + 0.78, (R() - 0.5) * 0.3); put('bin', parts.bin('blue'), fs + 0.35, side, hw + 0.72, (R() - 0.5) * 0.3); }
        else if (q < 0.3 && fs - lastHyd[side] > 45) { rr = put('hydrant', parts.hydrant(), fs, side, hw + 0.6, (R() - 0.5)); if (rr) coll('hydrant', rr.x, rr.z, 0.3); lastHyd[side] = fs; }
        else if (q < 0.5) { var nc = 1 + Math.floor(R() * 3), onr = R() < 0.5 && !nearCross(fs, 5); for (var c2 = 0; c2 < nc; c2++) put('cone', parts.cone(), fs + c2 * 0.9 - 0.6, side, onr ? hw - 0.5 - R() * 0.2 : hw + 0.45, R() * 6, onr); }
        else if (q < 0.68 && fs - lastSign[side] > 24) { put('sign', parts.sign(pick(R, SIGNS)), fs, side, hw + 0.4, dir * side === 1 ? 0 : PI); lastSign[side] = fs; }
        else if (q < 0.78) { for (var b2 = -1; b2 <= 1; b2++) put('bollard', parts.bollard(), fs + b2 * 1.15, side, hw + 0.3); }
        else if (q < 0.9 && tier) put('guardRail', parts.guardRail(3.2), fs, side, hw + 0.24);
        else put('bench', parts.bench(), fs, side, hw + 0.95, PI);
        take(side, fs, 0);
      }
    });
    /* parked vehicles in the kerbside strip */
    var CARS = [0x2f5fb3, 0xc8322b, 0xf2f2ee, 0x2b2f33, 0xd9a82a, 0x3f8f6a, 0x9aa3ab, 0x1f8f9a], parked = [];
    if (hw >= 3.2 && o.vehicles !== false) sides.forEach(function (side) {
      for (var vs = s0 + 11 + R() * 5; vs < s1 - 8; vs += 7.5) {
        if (nearCross(vs, 13) || R() > dens * (tier ? 0.34 : 0.11)) continue; var clash = false; for (var q = 0; q < parked.length; q++) if (parked[q].side !== side && Math.abs(parked[q].s - vs) < 13) clash = true; if (clash) continue;
        var van = R() < 0.28, dir = travel(side), car = van ? parts.parkedVan(pick(R, [0xf4f4f0, 0xf4f4f0, 0xe9e2c8])) : parts.parkedCar(pick(R, CARS)), vr = put(van ? 'van' : 'car', car, vs, side, hw - 1.02, dir === -side ? 0 : PI, true);
        if (vr) { parked.push({ s: vs, side: side }); for (var e = -1; e <= 1; e++) { var vp = at(vs + e * 1.35), vq = off(vp, side, hw - 1.02); coll('vehicle', vq[0], vq[1], 1.0); } }
      }
    });

    /* ---- buildings ---- */
    if (wantB) sides.forEach(function (side, si) {
      var s = s0 + 0.5 + R() * 2, prev = null, bi = 0, words = WORDS.slice(0, 10).concat(WORDS[11]), wi = Math.floor(R() * words.length), mcDone = false;
      while (s < s1 - 3.5) {
        var w = 6 + Math.floor(R() * 5) * 1.2, d = 8 + R() * 3, fl = pick(R, [2, 3, 3, 3, 4, 2, 4]), stq = R(), style = stq < 0.42 ? 'brick' : stq < 0.68 ? 'plaster' : stq < 0.84 ? 'stone' : 'modern';
        if (prev && R() < 0.13) s += 1.6 + R() * 1.8;
        var sc = s + w / 2, tries = 0, p, c, nr, ok = false;
        while (tries++ < 60) {
          p = at(sc); c = off(p, side, hw + sw + 0.03); nr = [-side * p.tz, side * p.tx];
          if (!prev) { ok = true; break; }
          var nfx = c[0] - p.tx * w / 2, nfz = c[1] - p.tz * w / 2, nbx = nfx + nr[0] * d, nbz = nfz + nr[1] * d;
          if ((nfx - prev.fx) * prev.tx + (nfz - prev.fz) * prev.tz >= 0.03 && (nbx - prev.bx) * prev.tx + (nbz - prev.bz) * prev.tz >= 0.03 && (prev.fx - nfx) * p.tx + (prev.fz - nfz) * p.tz <= -0.03 && (prev.bx - nbx) * p.tx + (prev.bz - nbz) * p.tz <= -0.03) { ok = true; break; }
          sc += 0.4;
        }
        if (!ok || sc + w / 2 > s1 + 1) break;
        s = sc + w / 2;
        var mcx = c[0] + nr[0] * d / 2, mcz = c[1] + nr[1] * d / 2; if (skip(mcx, mcz) || skip(c[0], c[1])) continue;
        var by = -1e9; for (k = -2; k <= 2; k++) { var fx = c[0] + p.tx * w * k / 4, fz = c[1] + p.tz * w * k / 4; by = Math.max(by, H(fx, fz)); } by += KH;
        var word = words[wi++ % words.length]; if (!mcDone && bi === 2 && si === 0) { word = 'MIND CURATOR STUDIO'; mcDone = true; }
        var bd = buildBuilding({ w: w, d: d, floors: fl, style: style, seed: seed * 1000 + bi + si * 400, sign: word, tier: tier }), zx = side * p.tz, zz = -side * p.tx, m = frame(c[0], by, c[1], zx, zz);
        cb(sc, 'facade').append(bd.facade, m); cb(sc, 'prop').append(bd.prop, m); cb(sc, 'leaf').append(bd.leaf, m); cb(sc, 'glow').append(bd.glow, m); byKind.building = (byKind.building || 0) + (bd.facade.n + bd.prop.n + bd.leaf.n + bd.glow.n) / 3; items.push({ kind: 'building', x: mcx, y: by, z: mcz, s: sc, side: side, w: w, d: d, h: bd.h, sign: word });
        var loc = function (lx, lz) { return [c[0] + zz * lx + zx * lz, c[1] - zx * lx + zz * lz]; };
        boxes.push({ x: mcx, z: mcz, hw: w / 2, hd: d / 2, ax: zz, az: -zx, h: bd.h });
        var gx = Math.max(1, Math.ceil(w / 3.2)), gz = Math.max(1, Math.ceil(d / 3.2)), cr2 = Math.max(w / gx, d / gz) * 0.56;
        for (var a = 0; a < gx; a++) for (var b = 0; b < gz; b++) if (a === 0 || b === 0 || a === gx - 1 || b === gz - 1) { var q2 = loc(-w / 2 + (a + 0.5) * w / gx, -(b + 0.5) * d / gz); coll('building', q2[0], q2[1], cr2); }
        bd.street.forEach(function (it, ix) { if (!tier && (it.kind === 'bicycle' || it.kind === 'cafeTable' || (it.kind === 'pot' && ix % 2))) return; var q4 = loc(it.lx, it.lz); putAt(it.kind, it.o, q4[0], q4[1], zx, zz, it.yaw, sc, side); if (it.kind === 'cafeTable') coll('table', q4[0], q4[1], 0.5); });
        /* shopfront dressing */
        var doorMid = (bd.door[0] + bd.door[1]) / 2 - w / 2, clear = function (lx) { return Math.abs(lx - doorMid) > 1.25; }, dress = function (kind, pr2, lx, lz, yaw) { if (!clear(lx)) return null; var q3 = loc(lx, lz); return putAt(kind, pr2, q3[0], q3[1], zx, zz, yaw, sc, side); };
        if (bd.front !== 'cafe' && R() < 0.3 + dens * 0.6) dress('planter', parts.planter(R() < 0.4 ? 1 : 0, 1 + Math.floor(R() * 4)), -w / 2 + 0.85, 0.5);
        if (bd.front !== 'cafe' && R() < 0.15 + dens * 0.5) dress('planter', parts.planter(R() < 0.4 ? 1 : 0, 1 + Math.floor(R() * 4)), w / 2 - 0.85, 0.5);
        if (bd.front === 'cafe') { } else if (R() < dens * 0.28) dress('bench', parts.bench(), (R() - 0.5) * (w - 4), 0.42);
        else if (R() < dens * 0.24) { var vd = dress('vending', parts.vending(Math.floor(R() * 3) % 3), (R() < 0.5 ? -1 : 1) * (w / 2 - 1.9), 0.46); if (vd) coll('vending', vd.x, vd.z, 0.6); }
        if (tier && R() < dens * 0.14) dress('acUnit', parts.acUnit(), (R() - 0.5) * (w - 3), 0.3);
        /* drop wire from the nearest pole */
        if (tier) for (k = 0; k < poles.length; k++) { var pl = poles[k]; if (pl.side === side && pl.drops < 2 && Math.abs(pl.s - sc) < 13) { var a3 = new T.Vector3(pl.at[5][0], pl.at[5][1], pl.at[5][2]).applyMatrix4(pl.m), lx2 = Math.max(-w / 2 + 0.4, Math.min(w / 2 - 0.4, (pl.s - sc) * (side > 0 ? -1 : 1) * 0.4)), e3 = new T.Vector3(lx2, Math.min(bd.eave - 0.25, 6.4), 0.04).applyMatrix4(m); wire(cb(pl.s, 'prop'), [a3.x, a3.y, a3.z], [e3.x, e3.y, e3.z], 0.22, 0.013, 0x15171a, 5); pl.drops++; break; } }
        prev = { fx: c[0] + p.tx * w / 2, fz: c[1] + p.tz * w / 2, bx: c[0] + p.tx * w / 2 + nr[0] * d, bz: c[1] + p.tz * w / 2 + nr[1] * d, tx: p.tx, tz: p.tz }; bi++;
      }
    });
    /* ---- wires between poles ---- */
    var wsel = tier ? [0, 1, 2, 3, 4, 5] : [0, 2, 3, 5], vA = new T.Vector3(), vB = new T.Vector3();
    for (i = 0; i < poles.length - 1; i++) wsel.forEach(function (ai) {
      var pa2 = poles[i], pb2 = poles[i + 1]; vA.set(pa2.at[ai][0], pa2.at[ai][1], pa2.at[ai][2]).applyMatrix4(pa2.m); vB.set(pb2.at[ai][0], pb2.at[ai][1], pb2.at[ai][2]).applyMatrix4(pb2.m);
      wire(cb(pa2.s, 'prop'), [vA.x, vA.y, vA.z], [vB.x, vB.y, vB.z], ai === 5 ? 0.85 + R() * 0.3 : 0.45 + R() * 0.45, ai === 5 ? 0.028 : 0.016, 0x15171a, tier === 2 ? 10 : tier === 1 ? 7 : 5);
    });

    /* ---- bake ---- */
    var group = new T.Group(), SH = { facade: [1, 1], prop: [1, 1], paint: [1, 1], glass: [1, 0], glow: [0, 0], leaf: [1, 1], walk: [0, 1], decal: [0, 1] }, tris = 0, meshes = 0; group.name = 'town-street';
    var byMat = {};
    chunks.forEach(function (c, ci) { for (var q in c) if (c[q].n) { var mesh = new T.Mesh(c[q].geo(), M[q]); mesh.castShadow = !!SH[q][0]; mesh.receiveShadow = !!SH[q][1]; mesh.name = 'town-' + q + '-' + ci; if (q === 'decal') mesh.renderOrder = 2; group.add(mesh); tris += c[q].n / 3; byMat[q] = (byMat[q] || 0) + Math.round(c[q].n / 3); meshes++; c[q] = null; } });
    if (sigBuf.n) {
      var sm = new T.Mesh(sigBuf.geo(), M.signal), ca = sm.geometry.attributes.color; sm.name = 'town-signals'; group.add(sm); tris += sigBuf.n / 3; meshes++;
      sigs.forEach(function (sg) {
        sg.set = function (state, walk) { sg.state = state; sg.ranges.forEach(function (r) { var on = r.role === state || (r.role === 'pg' && walk) || (r.role === 'ps' && !walk), c = LAMP_ON[r.role], q = on ? 1 : 0.09; for (var v = r.start; v < r.start + r.count; v++) ca.setXYZ(v, c[0] * q + (on ? 0 : 0.015), c[1] * q + (on ? 0 : 0.015), c[2] * q + (on ? 0 : 0.015)); }); ca.needsUpdate = true; };
        sg.tick = function (time) { var t = ((time + sg.phase) % Town.cycle + Town.cycle) % Town.cycle, st = t < Town.cycle * 0.45 ? 'g' : t < Town.cycle * 0.55 ? 'a' : 'r', walk = st === 'r' && t > Town.cycle * 0.6 && t < Town.cycle * 0.93; if (st !== sg.state || walk !== sg.walk) { sg.walk = walk; sg.set(st, walk); } };
        sg.state = ''; sg.tick(0); Town.signals.push(sg);
      });
    }
    return { group: group, colliders: colliders, boxes: boxes, items: items, signals: sigs, stats: { triangles: Math.round(tris), meshes: meshes, byMaterial: byMat, byKind: byKind }, update: function (time) { for (var q = 0; q < sigs.length; q++) sigs[q].tick(time); },
      dispose: function () { group.traverse(function (m) { if (m.isMesh) m.geometry.dispose(); }); sigs.forEach(function (sg) { var q = Town.signals.indexOf(sg); if (q >= 0) Town.signals.splice(q, 1); }); } };
  };
})();
