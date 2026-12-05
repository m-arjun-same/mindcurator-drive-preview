/* Mind Curator Studio — drive: the places (own procedural code). The eight step landmarks with their scenes, the four side
   spots (showroom of live websites, packages plaza, papers office, contact booth), painted signs, beacons, roadside props
   and the colliders that go with them. Every face with words on it is painted on a canvas in code. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC, K = MC && MC.K, D = MC && MC.D, S = MC && MC.Store; if (!T || !K || !D) return;
  var PI = Math.PI, CRM = 0xF2E9D2, DK = 0x26211c, YEL = 0xF6B51E, RED = 0xD43D2A, TEAL = 0x2F7F7A, WOOD = 0xB37F4C, STONE = 0xC2854F, CH = 0xDADCDE, GL = 0x1b3b42;
  var C = { cream: '#F5EEDC', ink: '#2B2118', yellow: '#FFC72C', red: '#D43D2A', teal: '#0F4C4A', paper: '#FBF7EC' };
  var _d = new T.Object3D(), _c = new T.Color();

  /* ---------- painting: an atlas of sign faces ---------- */
  function Atlas(size, scale) { this.size = size; this.k = scale; this.pages = []; this.newPage(); }
  Atlas.prototype.newPage = function () { var cv = document.createElement('canvas'); cv.width = cv.height = this.size; var g = cv.getContext('2d'); g.fillStyle = C.cream; g.fillRect(0, 0, this.size, this.size); this.pages.push({ cv: cv, g: g, x: 0, y: 0, rowH: 0 }); };
  Atlas.prototype.slot = function (w, h, draw) {
    var k = this.k, W = Math.round(w * k), Hh = Math.round(h * k), p = this.pages[this.pages.length - 1], pad = 4;
    if (p.x + W + pad > this.size) { p.x = 0; p.y += p.rowH + pad; p.rowH = 0; }
    if (p.y + Hh + pad > this.size) { this.newPage(); p = this.pages[this.pages.length - 1]; }
    var g = p.g; g.save(); g.translate(p.x, p.y); g.beginPath(); g.rect(0, 0, W, Hh); g.clip(); g.scale(k, k); draw(g, w, h); g.restore();
    var r = { page: this.pages.length - 1, u0: p.x / this.size, u1: (p.x + W) / this.size, v0: 1 - (p.y + Hh) / this.size, v1: 1 - p.y / this.size };
    p.x += W + pad; p.rowH = Math.max(p.rowH, Hh); return r;
  };
  Atlas.prototype.materials = function () { return this.pages.map(function (p) { var t = new T.CanvasTexture(p.cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return D.std({ map: t, roughness: 0.78 }); }); };
  function tracked(g, text, x, y, sp, align) { // caps with manual letter-spacing
    var w = 0, i; for (i = 0; i < text.length; i++) w += g.measureText(text[i]).width + sp; w -= sp; var sx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; g.textAlign = 'left';
    for (i = 0; i < text.length; i++) { g.fillText(text[i], sx, y); sx += g.measureText(text[i]).width + sp; }
  }
  function wrap(g, text, x, y, maxW, lh, maxLines) { var words = text.split(' '), line = '', n = 0; for (var i = 0; i < words.length; i++) { var t = line ? line + ' ' + words[i] : words[i]; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); n++; line = words[i]; if (maxLines && n >= maxLines) return n; } else line = t; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
  function fit(g, text, font, size, maxW) { do { g.font = font.replace('%', size); size -= 2; } while (g.measureText(text).width > maxW && size > 10); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  var ANTON = '400 %px Anton, Impact, "Arial Narrow", sans-serif', SANS = '500 %px "DM Sans", system-ui, sans-serif', SANSB = '700 %px "DM Sans", system-ui, sans-serif', SCRIPT = '400 %px Yellowtail, cursive';

  /* sign quads: collected per atlas page, baked into one mesh per page */
  function Signs(atlas) { this.a = atlas; this.q = []; }
  Signs.prototype.add = function (uv, w, h, pos, ry, tilt) { this.q.push({ uv: uv, m: K.mx(pos, [tilt || 0, ry || 0, 0]), w: w, h: h }); return this; };
  Signs.prototype.build = function (mats, parent) {
    var by = {}; this.q.forEach(function (q) { (by[q.uv.page] = by[q.uv.page] || []).push(q); }); var v = new T.Vector3(), n = new T.Vector3();
    Object.keys(by).forEach(function (pg) {
      var pos = [], nor = [], uv = [], idx = [], o = 0;
      by[pg].forEach(function (q) {
        [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].forEach(function (c) { v.set(c[0] * q.w / 2, c[1] * q.h / 2, 0).applyMatrix4(q.m); pos.push(v.x, v.y, v.z); n.set(0, 0, 1).transformDirection(q.m); nor.push(n.x, n.y, n.z); uv.push(c[2] ? q.uv.u1 : q.uv.u0, c[3] ? q.uv.v1 : q.uv.v0); });
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3); o += 4;
      });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      var m = new T.Mesh(g, mats[pg]); m.receiveShadow = true; parent.add(m);
    });
  };

  /* ---------- painted faces ---------- */
  function faceStep(i) { var st = MC.STEPS[i]; return function (g, w, h) {
    g.fillStyle = C.cream; g.fillRect(0, 0, w, h); g.fillStyle = C.ink; g.fillRect(0, 0, w, 58); g.fillStyle = C.yellow; g.font = SANSB.replace('%', 22); g.textBaseline = 'middle'; tracked(g, 'STEP ' + (i + 1) + ' OF 8', w / 2, 30, 5, 'center');
    g.fillStyle = C.ink; fit(g, st.name.toUpperCase(), ANTON, 104, w - 44); g.textAlign = 'center'; g.fillText(st.name.toUpperCase(), w / 2, 122);
    g.fillStyle = C.red; fit(g, st.nick, SCRIPT, 40, w - 50); g.fillText(st.nick, w / 2, 192);
  }; }
  function facePackage(p, colr) { return function (g, w, h) {
    g.fillStyle = C.paper; g.fillRect(0, 0, w, h); g.fillStyle = colr; g.fillRect(0, 0, w, 124); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = C.cream; fit(g, p.name.toUpperCase(), ANTON, 84, w - 40); g.fillText(p.name.toUpperCase(), w / 2, 66);
    g.fillStyle = C.ink;
    if (p.inr && MC.CONFIG.SHOW_PRICES) { g.font = ANTON.replace('%', 108); g.fillText(p.inr, w / 2, 206); g.font = SANSB.replace('%', 34); g.fillStyle = '#6b5d4f'; g.fillText('/ ' + p.usd, w / 2, 282); }
    else { fit(g, (p.quote || 'Ask for a quote').toUpperCase(), ANTON, 62, w - 40); g.fillText((p.quote || 'Ask for a quote').toUpperCase(), w / 2, 224); }
    g.fillStyle = C.ink; g.font = SANS.replace('%', 27); var y = 342; [p.sub, p.l, p.r].forEach(function (t) { g.fillStyle = C.red; g.beginPath(); g.arc(46, y, 6, 0, 6.3); g.fill(); g.fillStyle = C.ink; g.textAlign = 'left'; var n = wrap(g, t, 66, y, w - 96, 32, 2); y += n * 32 + 12; });
  }; }
  function faceDoc(n) { var dn = MC.DOCS[n]; return function (g, w, h) {
    g.fillStyle = C.paper; g.fillRect(0, 0, w, h); g.fillStyle = C.teal; g.fillRect(0, 0, w, 62); g.fillStyle = C.cream; g.textBaseline = 'middle'; g.font = SANSB.replace('%', 19); tracked(g, 'DOCUMENT ' + dn.n + ' OF 4', w / 2, 32, 4, 'center');
    g.fillStyle = C.ink; g.font = ANTON.replace('%', 44); g.textAlign = 'left'; var k = wrap(g, dn.name.toUpperCase(), 28, 112, w - 56, 50, 4);
    g.font = SANS.replace('%', 22); g.fillStyle = '#4b4037'; wrap(g, MC.DOCTEXT[n], 28, 112 + k * 50 + 22, w - 56, 29, 5);
    g.fillStyle = C.yellow; g.beginPath(); g.arc(w - 58, h - 58, 34, 0, 6.3); g.fill(); g.fillStyle = C.ink; g.font = ANTON.replace('%', 40); g.textAlign = 'center'; g.fillText(String(dn.n), w - 58, h - 55);
  }; }
  function facePath(i) { var p = MC.PATHS[i]; return function (g, w, h) {
    g.fillStyle = i ? C.yellow : C.ink; g.fillRect(0, 0, w, h); g.fillStyle = i ? C.ink : C.cream; g.textBaseline = 'middle'; g.font = ANTON.replace('%', 50); g.textAlign = 'left'; g.fillText(p.name.toUpperCase(), 26, 46);
    g.font = SANS.replace('%', 20); wrap(g, p.text, 26, 96, w - 52, 26, 5);
  }; }
  function faceContact(label, value, bg, fg) { return function (g, w, h) {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textBaseline = 'middle'; g.font = SANSB.replace('%', 20); tracked(g, label, 26, 38, 4, 'left');
    fit(g, value, ANTON, 62, w - 50); g.textAlign = 'left'; g.fillText(value, 26, 104);
  }; }
  function faceTitle(big, small, bg, fg, acc) { return function (g, w, h) {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = fg; fit(g, big, ANTON, 92, w - 50); g.fillText(big, w / 2, small ? h * 0.42 : h / 2 + 4);
    if (small) { g.fillStyle = acc || fg; g.font = SANSB.replace('%', 20); tracked(g, small, w / 2, h * 0.82, 4, 'center'); }
  }; }
  function faceArrow(lines, dir) { return function (g, w, h) {
    g.fillStyle = C.teal; g.fillRect(0, 0, w, h); g.fillStyle = C.cream; g.textBaseline = 'middle'; g.font = ANTON.replace('%', 46);
    lines.forEach(function (t, i) { var y = 44 + i * 58; g.textAlign = 'left'; g.fillStyle = C.cream; g.fillText(t.toUpperCase(), dir < 0 ? 96 : 26, y); g.fillStyle = C.yellow; g.save(); g.translate(dir < 0 ? 46 : w - 46, y); g.scale(dir, 1); g.beginPath(); g.moveTo(-22, -7); g.lineTo(4, -7); g.lineTo(4, -19); g.lineTo(24, 0); g.lineTo(4, 19); g.lineTo(4, 7); g.lineTo(-22, 7); g.closePath(); g.fill(); g.restore(); });
  }; }

  /* ---------- small builders ---------- */
  function place(g, x, y, z, ry, sc) { g.position.set(x, y, z); g.rotation.y = ry || 0; if (sc) g.scale.setScalar(sc); g.updateMatrixWorld(true); g.traverse(function (o) { o.matrixAutoUpdate = false; }); D.scene.add(g); return g; }
  function facing(fx, fz) { return Math.atan2(fx, fz); }
  function collide(x, z, r) { D.colliders.push({ x: x, z: z, r: r }); }
  function local(g, lx, lz) { var c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), k = g.scale.x; return [g.position.x + (lx * c + lz * s) * k, g.position.z + (-lx * s + lz * c) * k]; }
  function board(b, w, h, pos, ry, col, legs) { // a framed sign board; the painted face is added on top by the caller
    b.push(pos, [0, ry || 0, 0]); b.add('satin', K.rbox(w + 0.24, h + 0.24, 0.16, 0.06), col || DK, [0, 0, -0.09]);
    if (legs) [-1, 1].forEach(function (s) { b.add('matte', K.cyl(0.07, 0.09, pos[1] - h / 2 + 0.1, 10), DK, [s * (w / 2 - 0.3), -(pos[1] + h / 2) / 2 - 0.02, -0.12]); });
    b.pop();
  }
  /* scatter a baked group (one mesh per material) as instances */
  function scatter(group, list, cast) { group.children.forEach(function (m) { if (m.isMesh) D.instancedChunks(m.geometry, m.material, list, cast !== false && m.userData.mat !== 'glow'); }); }

  function lampPost() { var b = new K.Bag(); b.add('matte', K.cyl(0.16, 0.2, 0.3, 12), 0x3a3a38, [0, 0.15, 0]); b.add('satin', K.cyl(0.055, 0.085, 4.6, 12), 0x2f2f2d, [0, 2.5, 0]); b.add('satin', K.tor(0.55, 0.05, 8, 14, PI / 2), 0x2f2f2d, [0.55, 4.8, 0], [0, PI, 0]); b.add('satin', K.rbox(0.62, 0.14, 0.3, 0.06), 0x2f2f2d, [0.78, 5.33, 0]); b.add('glow', K.rbox(0.44, 0.06, 0.2, 0.025), 0xFFE7A8, [0.8, 5.24, 0]); return b.build(); }
  function fence() { var b = new K.Bag(); [-1.2, 1.2].forEach(function (x) { b.add('matte', K.rbox(0.16, 1.1, 0.16, 0.04), 0x8a6a48, [x, 0.5, 0]); }); b.add('matte', K.rbox(2.5, 0.11, 0.07, 0.03), 0x9a7a54, [0, 0.82, 0]); b.add('matte', K.rbox(2.5, 0.11, 0.07, 0.03), 0x9a7a54, [0, 0.45, 0]); return b.build(); }
  function bench() { var b = new K.Bag(), i; for (i = 0; i < 3; i++) b.add('satin', K.rbox(1.7, 0.06, 0.15, 0.025), WOOD, [0, 0.5, -0.17 + i * 0.17]); for (i = 0; i < 2; i++) b.add('satin', K.rbox(1.7, 0.14, 0.05, 0.02), WOOD, [0, 0.76 + i * 0.2, -0.3], [-0.14, 0, 0]); [-0.7, 0.7].forEach(function (x) { b.add('metal', K.rbox(0.07, 0.5, 0.5, 0.025), 0x3a3a38, [x, 0.25, -0.02]); b.add('metal', K.rbox(0.07, 0.62, 0.06, 0.025), 0x3a3a38, [x, 0.74, -0.3], [-0.14, 0, 0]); }); return b.build(); }
  function barrier() { var b = new K.Bag(); b.add('satin', K.rbox(0.5, 0.75, 1.7, 0.1), 0xF4EEDD, [0, 0.4, 0]); b.add('satin', K.rbox(0.52, 0.22, 1.72, 0.08), RED, [0, 0.52, 0]); return b.build(); }

  /* ---------- the showroom: a drive-in ring of screens showing the live websites ---------- */
  var boards = [], screenMesh = null, shotAtlas = null, shotTex = null, shotDirty = false;
  function backOf(b, bw, bh, col, i) { // the back of a screen: cabinet, ribs, cross brace, service box, a small lit number plate
    var bx = D.q.lite ? function (w, h, d) { return K.box(w, h, d); } : function (w, h, d, r) { return K.rbox(w, h, d, r); }, k;
    b.add('satin', bx(bw - 0.1, bh - 0.1, 0.2, 0.05), col, [0, 0, -0.36]);
    for (k = -2; k <= 2; k++) b.add('satin', bx(0.14, bh - 0.3, 0.16, 0.04), 0x1c1a17, [k * (bw - 0.6) / 4, 0, -0.5]);
    [-1, 1].forEach(function (sv) { b.add('satin', bx(bw - 0.3, 0.14, 0.16, 0.04), 0x1c1a17, [0, sv * (bh / 2 - 0.3), -0.52]); });
    [-1, 1].forEach(function (sv) { b.add('metal', bx(Math.hypot(bw - 0.6, bh - 0.6) * 0.5, 0.06, 0.06, 0.02), 0xF6B51E, [sv * (bw - 0.6) / 4, 0, -0.58], [0, 0, sv * Math.atan2(bh - 0.6, (bw - 0.6) / 2) * -1]); });
    b.add('satin', bx(0.9, 0.7, 0.3, 0.06), 0x2B2118, [bw / 2 - 1.0, -bh / 2 + 0.75, -0.62]); b.add('glow', bx(0.5, 0.12, 0.04, 0.02), i % 2 ? 0x7CF2C0 : 0xFFD27A, [bw / 2 - 1.0, -bh / 2 + 0.9, -0.79]);
  }
  /* painted plaza floors: each side place has its own ground, in colour */
  function plazaTex(kind) {
    var n = D.q.lite ? 256 : 1024, cv = document.createElement('canvas'); cv.width = cv.height = n; var g = cv.getContext('2d'), c = n / 2, r = K.rnd(9 + kind.length), i, a;
    function ring(r0, r1, col) { g.beginPath(); g.arc(c, c, r1 * c, 0, 6.2832); g.arc(c, c, r0 * c, 0, 6.2832, true); g.fillStyle = col; g.fill('evenodd'); }
    function speckle(cnt, cols, sz) { for (i = 0; i < cnt; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.25 + r() * 0.35; g.fillRect(r() * n, r() * n, sz * (0.5 + r()), sz * (0.5 + r())); } g.globalAlpha = 1; }
    function bricks(rings, colA, colB, grout) { g.fillStyle = grout; g.fillRect(0, 0, n, n); for (var k = rings; k >= 1; k--) { var r1 = k / rings, r0 = (k - 1) / rings, cnt = Math.max(6, Math.round(k * 7)); for (i = 0; i < cnt; i++) { var a0 = (i + (k % 2) * 0.5) / cnt * 6.2832, a1 = a0 + 6.2832 / cnt * 0.94; g.beginPath(); g.arc(c, c, r1 * c - n * 0.0015, a0, a1); g.arc(c, c, r0 * c + n * 0.0015, a1, a0, true); g.closePath(); g.fillStyle = r() < 0.5 ? colA : colB; g.globalAlpha = 0.8 + r() * 0.2; g.fill(); } } g.globalAlpha = 1; }
    if (kind === 'showroom') { bricks(34, '#a8553a', '#974a31', '#6e3524'); ring(0.955, 1.0, '#1F6F6A'); ring(0.925, 0.94, '#F6B51E'); ring(0.36, 0.375, '#F6B51E'); ring(0.0, 0.13, '#1F6F6A'); g.strokeStyle = 'rgba(246,181,30,.85)'; g.lineWidth = n * 0.005; for (i = 0; i < 40; i++) { a = i / 40 * 6.2832; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.56, c + Math.sin(a) * c * 0.56); g.lineTo(c + Math.cos(a) * c * 0.7, c + Math.sin(a) * c * 0.7); g.stroke(); } }
    else if (kind === 'packages') { g.fillStyle = '#b8742f'; g.fillRect(0, 0, n, n); var q = n / 14; for (i = 0; i < 14; i++) for (a = 0; a < 14; a++) { g.fillStyle = (i + a) % 2 ? '#c98a3e' : '#a9652a'; g.fillRect(i * q + 1, a * q + 1, q - 2, q - 2); } ring(0.93, 1.0, '#0F4C4A'); ring(0.9, 0.915, '#F2E3BF'); ring(0.3, 0.32, '#D43D2A'); }
    else if (kind === 'papers') { g.fillStyle = '#4f9a44'; g.fillRect(0, 0, n, n); speckle(2600, ['#63ad52', '#418a3a', '#7abf5c'], n / 110); ring(0.9, 1.0, '#3d7f39'); g.save(); g.beginPath(); g.arc(c, c, c * 0.9, 0, 6.2832); g.clip(); g.fillStyle = '#b06a3c'; g.fillRect(c - n * 0.09, 0, n * 0.18, n); g.fillRect(0, c - n * 0.06, n, n * 0.12); g.beginPath(); g.arc(c, c, c * 0.34, 0, 6.2832); g.fill(); g.strokeStyle = '#8f5230'; g.lineWidth = n * 0.004; for (i = 0; i < 44; i++) { g.beginPath(); g.moveTo(c - n * 0.09, i * n / 44); g.lineTo(c + n * 0.09, i * n / 44); g.stroke(); g.beginPath(); g.moveTo(i * n / 44, c - n * 0.06); g.lineTo(i * n / 44, c + n * 0.06); g.stroke(); } g.restore(); ring(0.33, 0.345, '#F2E3BF'); }
    else { g.fillStyle = '#D9A441'; g.fillRect(0, 0, n, n); for (i = 0; i < 24; i++) { g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, i / 24 * 6.2832, (i + 1) / 24 * 6.2832); g.closePath(); g.fillStyle = i % 2 ? '#1F7A74' : '#E0A93B'; g.fill(); } ring(0.92, 1.0, '#D43D2A'); ring(0.0, 0.3, '#D43D2A'); ring(0.3, 0.325, '#F2E3BF'); }
    speckle(D.q.lite ? 300 : 2400, ['rgba(40,20,10,.35)', 'rgba(60,30,14,.3)'], n / 420);
    var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, D.renderer.capabilities.getMaxAnisotropy()); return t;
  }
  /* shared dressing pieces, in the smooth kit */
  function hedge(b, x, z, ry, len, h) { var g = K.rbox(len, h || 1.2, 1.1, 0.42, D.q.lite ? 2 : 4); K.vcol(g, function (px, py, pz) { return 0.72 + 0.3 * (py / (h || 1.2) + 0.5) + (K.fbm(px * 3 + x, pz * 3 + py * 2, 2) - 0.5) * 0.25; }); b.add('matte', g, 0x3f8f45, [x, (h || 1.2) / 2, z], [0, ry, 0]); }
  function planter(b, x, z, col, flower) { b.add('matte', K.lathe([[0.001, 0], [0.5, 0], [0.62, 0.5], [0.7, 0.58], [0.6, 0.62], [0.001, 0.6]], 16), col || 0xB8553A, [x, 0, z]); var g = K.puffs([[0, 0.9, 0, 0.6, 0.7, 10, 7], [0.3, 0.8, 0.2, 0.4, 0.7, 8, 6], [-0.3, 0.82, -0.15, 0.4, 0.7, 8, 6]], 0.5, x); K.vcol(g, function (px, py) { return 0.7 + (py - 0.5) * 0.5; }); b.add('matte', g, 0x4c9a48, [x, 0, z]); for (var i = 0; i < 7; i++) { var a = i / 7 * 6.28 + x; b.add('matte', K.sph(0.1, 6, 4), flower || 0xE8447A, [x + Math.cos(a) * 0.42, 1.12 + Math.sin(i * 2.1) * 0.14, z + Math.sin(a) * 0.42]); } }
  function bunting(b, x0, y0, z0, x1, y1, z1, sag, cols, lit) { // a sagging line of flags (or bulbs when lit)
    var len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(4, Math.round(len / (lit ? 1.1 : 0.9))), ry = Math.atan2(x1 - x0, z1 - z0), pts = [], i;
    for (i = 0; i <= n; i++) { var u = i / n, y = y0 + (y1 - y0) * u - sag * Math.sin(u * PI), x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u; pts.push([x, y, z]); if (i === 0 || i === n) continue; if (lit) b.add('glow', K.sph(0.11, 6, 4), cols[i % cols.length], [x, y - 0.14, z]); else b.add('matte', K.cone(0.3, 0.6, 3), cols[i % cols.length], [x, y - 0.3, z], [PI, ry, 0], [1, 1, 0.12]); }
    if (!D.q.lite) b.add('satin', K.sweep(pts, function () { return 0.022; }, 4, n), 0x2b2118);
  }
  function pylon(b, x, z, h, col) { b.add('matte', K.lathe([[0.001, 0], [0.42, 0], [0.36, 0.3], [0.16, 0.5], [0.001, 0.5]], 14), 0x7a4a32, [x, 0, z]); b.add('satin', K.cyl(0.07, 0.1, h, 10), 0x2f2f2d, [x, h / 2 + 0.3, z]); b.add('paint', K.sph(0.2, 12, 8), col || YEL, [x, h + 0.42, z]); }
  function ringSpots(pl, r0, r1, n, gap, fn) { // world positions round a plaza rim, leaving the entrance clear; local +z is the entrance
    var rr = K.rnd(pl.i * 7 + 3), psg = { position: new T.Vector3(pl.sx, 0, pl.sz), rotation: { y: pl.ry }, scale: { x: 1 } };
    for (var i = 0; i < n; i++) { var a = (i + rr() * 0.6) / n * PI * 2, d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (d < gap) continue; var rad = r0 + rr() * (r1 - r0), w = local(psg, Math.sin(a) * rad, Math.cos(a) * rad); if (D.roadDistAt(w[0], w[1]) < 6.5 || D.heightAt(w[0], w[1]) < 0.4) continue; fn(w[0], w[1], rr, i); }
  }
  function dress(pl, fn) { var b = new K.Bag(), solids = []; fn(b, function (x, z, r) { solids.push([x, z, r]); }); var g = b.build(); place(g, pl.sx, pl.sy, pl.sz, pl.ry); solids.forEach(function (q) { var w = local(g, q[0], q[1]); collide(w[0], w[1], q[2]); }); }
  var FLW = [0xE8447A, 0xF7B81C, 0xE4572E, 0x8E5AD9, 0xF08FB0, 0x3F8FE0];
  function hslHex(h, sv, l) { return new T.Color().setHSL(h, sv, l).getHex(); }

  function buildShowroom(pl, atlas, mats) {
    var b = new K.Bag(), sg = new Signs(atlas), n = MC.WORK.length, per = Math.ceil(n / 2), i, R = 27, arc = PI * 1.56, a0 = -arc / 2;
    var cs = D.q.lite ? 1024 : 2048, cols = 6, rows = 7, tw = Math.floor(cs / cols), th = Math.floor(tw * 0.625);
    shotAtlas = document.createElement('canvas'); shotAtlas.width = shotAtlas.height = cs; var sgx = shotAtlas.getContext('2d'); sgx.fillStyle = '#12100e'; sgx.fillRect(0, 0, cs, cs);
    var pos = [], nor = [], uv = [], idx = [], v = new T.Vector3(), nn = new T.Vector3(), o = 0;
    for (i = 0; i < n; i++) {
      var tier = i < per ? 0 : 1, kx = tier ? i - per : i, cnt = tier ? n - per : per, a = a0 + (kx + 0.5 + tier * 0.5) / (cnt + 0.5) * arc, rad = R + tier * 1.6, y = tier ? 8.6 : 3.5, bw = 6.6, bh = bw * 0.625;
      var x = Math.sin(a) * rad, z = -Math.cos(a) * rad, ry = Math.atan2(-x, -z), tilt = tier ? 0.16 : 0;
      b.push([x, y, z], [tilt, ry, 0]); b.add('satin', K.rbox(bw + 0.34, bh + 0.34, 0.26, 0.09), 0x1c1a17, [0, 0, -0.15]); backOf(b, bw, bh, [TEAL, RED, 0x2B5FA8, YEL][i % 4], i); b.add('glow', K.rbox(bw + 0.1, 0.05, 0.05, 0.02), 0xFFE7A8, [0, bh / 2 + 0.2, 0.02]); b.pop();
      [-1, 1].forEach(function (s2) { var px = x + Math.cos(a) * s2 * (bw / 2 - 0.5) + Math.sin(a) * 0.4, pz = z + Math.sin(a) * s2 * (bw / 2 - 0.5) - Math.cos(a) * 0.4, hh = y - (tier ? 0.4 : bh / 2 - 0.2); b.add('satin', K.cyl(0.11, 0.15, hh, 12), 0x2f2f2d, [px, hh / 2, pz]); b.add('matte', K.cyl(0.26, 0.3, 0.16, 12), 0x7a4a32, [px, 0.08, pz]); if (!tier) { var w = local({ position: new T.Vector3(pl.sx, 0, pl.sz), rotation: { y: pl.ry }, scale: { x: 1 } }, px, pz); collide(w[0], w[1], 0.5); } });
      var m = K.mx([x, y, z], [tilt, ry, 0]), cx = i % cols, cy = Math.floor(i / cols), u0 = cx * tw / cs, u1 = (cx * tw + tw) / cs, v1 = 1 - cy * th / cs, v0 = 1 - (cy * th + th) / cs;
      [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(function (c) { v.set(c[0] * bw / 2, c[1] * bh / 2, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); nn.set(0, 0, 1).transformDirection(m); nor.push(nn.x, nn.y, nn.z); uv.push(c[2], c[3]); });
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3); o += 4;
      // placeholder face until the screenshot arrives: the site's own title
      sgx.fillStyle = ['#0F4C4A', '#2B2118', '#7a2c20', '#3b4a63'][i % 4]; sgx.fillRect(cx * tw, cy * th, tw, th); sgx.fillStyle = C.cream; sgx.textAlign = 'center'; sgx.textBaseline = 'middle'; fit(sgx, MC.WORK[i].title.toUpperCase(), ANTON, Math.round(th * 0.2), tw - 20); sgx.fillText(MC.WORK[i].title.toUpperCase(), cx * tw + tw / 2, cy * th + th / 2);
      boards.push({ i: i, cx: cx * tw, cy: cy * th, w: tw, h: th });
    }
    // centre piece: a round plinth with the title totem
    b.add('matte', K.cyl(4.2, 4.4, 0.34, 40), STONE, [0, 0.17, 0]); b.add('satin', K.cyl(3.6, 3.6, 0.1, 40), 0x2B2118, [0, 0.38, 0]);
    b.add('satin', K.rbox(0.5, 5.4, 0.5, 0.12), 0x2f2f2d, [0, 3.0, 0]); b.add('paint', K.sph(0.62, 24, 16), YEL, [0, 6.2, 0]);
    [0, 1, 2].forEach(function (k) { var ang = k / 3 * PI * 2 + PI; board(b, 4.6, 1.15, [Math.sin(ang) * 0.42, 4.6, Math.cos(ang) * 0.42], ang, DK); sg.add(atlas.title0, 4.6, 1.15, [Math.sin(ang) * 0.43, 4.6, Math.cos(ang) * 0.43], ang); });
    for (i = 0; i < 10; i++) { var pa = i / 10 * PI * 2; b.add('matte', K.cyl(0.34, 0.26, 0.42, 12), 0xB8553A, [Math.sin(pa) * 3.9, 0.55, Math.cos(pa) * 3.9]); b.add('matte', K.shade(K.blob(0.46, 2, 0.26, i * 3), 0.72, 1.1), 0x3f8a52, [Math.sin(pa) * 3.9, 1.0, Math.cos(pa) * 3.9]); }
    var g = b.build(); sg.build(mats, g);
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    shotTex = new T.CanvasTexture(shotAtlas); shotTex.colorSpace = T.SRGBColorSpace; shotTex.anisotropy = 4;
    screenMesh = new T.Mesh(geo, new T.MeshBasicMaterial({ map: shotTex })); g.add(screenMesh);
    place(g, pl.sx, pl.sy, pl.sz, pl.ry);
    dress(pl, function (d, solid) {
      var k, a, R2 = 31.6, arc2 = PI * 1.5, cols = [YEL, RED, 0x7CF2C0, 0xFFD27A];
      for (k = 0; k < 22; k++) { a = -arc2 / 2 + (k + 0.5) / 22 * arc2; hedge(d, Math.sin(a) * R2, -Math.cos(a) * R2, -a, 5.6, 1.5); solid(Math.sin(a) * R2, -Math.cos(a) * R2, 2.2); }
      for (k = 0; k < 8; k++) { a = -arc2 / 2 + (k + 0.5) / 8 * arc2; bunting(d, 0, 6.1, 0, Math.sin(a) * 25.6, 6.0, -Math.cos(a) * 25.6, 1.5, [0xFFE7A8, 0xFFD27A, 0xFFC56A], true); }
      [-1, 1].forEach(function (sd) { pylon(d, sd * 9.5, 34.2, 6.2, YEL); solid(sd * 9.5, 34.2, 0.6); planter(d, sd * 12.2, 33.4, 0x1F6F6A, sd > 0 ? 0xE8447A : 0xF7B81C); solid(sd * 12.2, 33.4, 0.8); planter(d, sd * 20.5, 27.5, 0xB8553A, 0x8E5AD9); solid(sd * 20.5, 27.5, 0.8); });
      bunting(d, -9.5, 6.5, 34.2, 9.5, 6.5, 34.2, 1.0, [RED, YEL, TEAL, 0xF2E3BF], false);
      for (k = 0; k < 6; k++) { a = (k + 0.5) / 6 * PI * 2; planter(d, Math.sin(a) * 6.6, Math.cos(a) * 6.6, k % 2 ? 0x1F6F6A : 0xB8553A, FLW[k]); solid(Math.sin(a) * 6.6, Math.cos(a) * 6.6, 0.8); }
    });
    var trees = [], blooms = []; ringSpots(pl, 34.6, 37.2, 30, 0.62, function (x, z, rr, n) { (n % 3 ? trees : blooms).push([x, D.heightAt(x, z) - 0.05, z, n % 3 ? 1.5 + rr() * 0.5 : 1.3, rr() * 6.28, n % 3 ? hslHex(0.27 + rr() * 0.05, 0.55, 0.36) : FLW[n % FLW.length]]); if (n % 3) collide(x, z, 0.5); });
    D.veg('poplar', trees); D.veg('bloom', blooms); collide(pl.sx, pl.sz, 4.6);
  }
  /* screenshots are drawn into the atlas as they arrive, a few at a time, after the world is up */
  D.loadShots = function () {
    var q = boards.slice(), g = shotAtlas.getContext('2d'), live = 0;
    function next() { if (!q.length) return; var bd = q.shift(), im = new Image(); live++; im.onload = function () { g.drawImage(im, bd.cx, bd.cy, bd.w, bd.h); shotDirty = true; done(); }; im.onerror = done; im.src = MC.WORK[bd.i].img + '?v=' + (MC.V || 1); }
    function done() { live--; next(); }
    next(); next(); next();
    setInterval(function () { if (shotDirty) { shotDirty = false; shotTex.needsUpdate = true; } }, 700);
  };
  var ray = new T.Raycaster(), ndc = new T.Vector2();
  D.pickBoard = function (cx, cy) { // only on a tap or click
    if (!screenMesh) return -1; ndc.set(cx / D.vw * 2 - 1, -(cy / D.vh) * 2 + 1); ray.setFromCamera(ndc, D.camera); ray.far = 90;
    var h = ray.intersectObject(screenMesh, false); return h.length ? Math.floor(h[0].faceIndex / 2) : -1;
  };

  /* ---------- packages plaza: four kiosks in an arc ---------- */
  function buildPackages(pl, atlas, mats) {
    var b = new K.Bag(), sg = new Signs(atlas), cols = [0x0F4C4A, 0xD43D2A, 0x2B2118, 0xE0A91B], i;
    board(b, 7.6, 1.9, [0, 8.6, -12.6], 0, DK); [-3.2, 3.2].forEach(function (x) { b.add('satin', K.cyl(0.14, 0.2, 7.8, 12), 0x2f2f2d, [x, 3.9, -12.74]); }); sg.add(atlas.title1, 7.6, 1.9, [0, 8.6, -12.58], 0);
    MC.PACKAGES.forEach(function (p, n) {
      var a = (n - 1.5) * 0.5, x = Math.sin(a) * 14.5, z = -Math.cos(a) * 14.5 + 5, ry = Math.atan2(-x, 3.5 - z);
      b.push([x, 0, z], [0, ry, 0]);
      b.add('matte', K.rbox(5.4, 0.3, 3.6, 0.12), STONE, [0, 0.15, 0]); b.add('satin', K.rbox(4.6, 1.15, 0.9, 0.12), CRM, [0, 0.86, 0.9]); b.add('satin', K.rbox(4.8, 0.12, 1.1, 0.05), cols[n], [0, 1.5, 0.9]);
      [-2.2, 2.2].forEach(function (px) { b.add('satin', K.cyl(0.09, 0.11, 5.6, 12), 0x2f2f2d, [px, 3.1, -0.9]); });
      for (i = 0; i < 8; i++) b.add('satin', K.rbox(0.6, 0.12, 2.5, 0.05), i % 2 ? CRM : cols[n], [-2.1 + i * 0.6, 5.72, 0.1], [0.3, 0, 0]);
      b.add('satin', K.rbox(4.2, 5.0, 0.2, 0.08), DK, [0, 3.2, -0.95]); b.add('glow', K.rbox(3.6, 0.07, 0.07, 0.03), 0xFFE7A8, [0, 5.62, -0.78]);
      b.add('matte', K.cyl(0.3, 0.24, 0.4, 12), 0xB8553A, [2.3, 0.5, 1.3]); b.add('matte', K.shade(K.blob(0.44, 2, 0.26, n * 5 + 1), 0.72, 1.1), 0x3f8a52, [2.3, 0.98, 1.3]);
      b.pop();
      var fm = K.mx([x, 0, z], [0, ry, 0]), fp = new T.Vector3(0, 3.2, -0.84).applyMatrix4(fm); sg.add(atlas.pkg[n], 3.9, 4.875, [fp.x, fp.y, fp.z], ry);
      var w = local({ position: new T.Vector3(pl.sx, 0, pl.sz), rotation: { y: pl.ry }, scale: { x: 1 } }, x, z); collide(w[0], w[1], 2.9);
    });
    var g = b.build(); sg.build(mats, g); place(g, pl.sx, pl.sy, pl.sz, pl.ry);
    [-3.2, 3.2].forEach(function (x) { var t = local(g, x, -12.74); collide(t[0], t[1], 0.5); });
    dress(pl, function (d, solid) {
      var k, cl = [0x0F4C4A, 0xD43D2A, 0xE0A91B, 0x8E5AD9];
      // a stack of wrapped parcels, tied with ribbon
      [[-14.6, 4.6, 0, 2.6, 0xD43D2A, 0xF6B51E, 0.2], [-14.2, 4.8, 2.6, 1.8, 0x0F4C4A, 0xF2E3BF, -0.4], [-14.5, 4.5, 4.4, 1.15, 0xE0A91B, 0xD43D2A, 0.7], [-11.6, 6.4, 0, 1.4, 0x8E5AD9, 0xF6B51E, 1.1]].forEach(function (q) {
        d.push([q[0], q[2], q[1]], [0, q[6], 0]); d.add('paint', K.rbox(q[3], q[3], q[3], q[3] * 0.07), q[4], [0, q[3] / 2, 0]); d.add('satin', K.rbox(q[3] + 0.04, q[3] + 0.04, q[3] * 0.16, 0.03), q[5], [0, q[3] / 2, 0]); d.add('satin', K.rbox(q[3] * 0.16, q[3] + 0.04, q[3] + 0.04, 0.03), q[5], [0, q[3] / 2, 0]);
        [-1, 1].forEach(function (sv) { d.add('satin', K.tor(q[3] * 0.17, q[3] * 0.045, 8, 16), q[5], [sv * q[3] * 0.16, q[3] + q[3] * 0.1, 0], [0, PI / 2, sv * 0.5]); }); d.pop();
      }); solid(-14.5, 4.7, 2.2); solid(-11.6, 6.4, 1.1);
      // a fruit and flower stall under a striped parasol
      d.push([14.4, 0, 4.6], [0, -0.5, 0]); d.add('matte', K.rbox(3.4, 0.9, 1.5, 0.08), 0x9a6c40, [0, 0.5, 0]);
      for (k = 0; k < 4; k++) { d.add('matte', K.rbox(0.72, 0.3, 1.2, 0.05), 0xB37F4C, [-1.2 + k * 0.8, 1.08, 0], [0.22, 0, 0]); for (var f = 0; f < 6; f++) d.add('paint', K.sph(0.14, 8, 6), [0xE4572E, 0xF7B81C, 0xD9344A, 0x6FB23A][k], [-1.4 + k * 0.8 + (f % 3) * 0.2, 1.3 + (f > 2 ? 0.1 : 0), -0.25 + (f > 2 ? 0.3 : 0) + (f % 2) * 0.12]); }
      d.add('satin', K.cyl(0.05, 0.05, 3.6, 8), 0x5a3d28, [0, 1.8, -0.9]); for (k = 0; k < 12; k++) d.add('matte', K.cone(2.5, 0.9, 3, true), k % 2 ? 0xD43D2A : 0xF2E3BF, [0, 3.6, -0.9], [0, k / 12 * PI * 2, 0], [1, 1, 0.5]); d.pop(); solid(14.4, 4.6, 2.1);
      [[-17.5, -3], [17.5, -3], [-16.6, 10.5], [16.6, 10.5]].forEach(function (q, n) { pylon(d, q[0], q[1], 5.4, cl[n]); solid(q[0], q[1], 0.6); });
      bunting(d, -17.5, 5.7, -3, -3.2, 7.6, -12.7, 1.0, cl, false); bunting(d, 17.5, 5.7, -3, 3.2, 7.6, -12.7, 1.0, cl, false); bunting(d, -17.5, 5.7, -3, -16.6, 5.7, 10.5, 0.9, [0xFFE7A8, 0xFFD27A], true); bunting(d, 17.5, 5.7, -3, 16.6, 5.7, 10.5, 0.9, [0xFFE7A8, 0xFFD27A], true);
      [[-6.4, -13.6], [6.4, -13.6], [-17.2, 3.4], [17.2, 0.6]].forEach(function (q, n) { planter(d, q[0], q[1], n % 2 ? 0x0F4C4A : 0xB8553A, FLW[n]); solid(q[0], q[1], 0.8); });
      for (k = 0; k < 5; k++) { var a = (k - 2) * 0.36 + PI; hedge(d, Math.sin(a) * 18.4, Math.cos(a) * 18.4, a + PI / 2, 5.4, 1.3); solid(Math.sin(a) * 18.4, Math.cos(a) * 18.4, 2.2); }
    });
    var trees = [], blooms = []; ringSpots(pl, 20.6, 23.4, 26, 0.6, function (x, z, rr, n) { (n % 2 ? trees : blooms).push([x, D.heightAt(x, z) - 0.05, z, n % 2 ? 1.25 + rr() * 0.5 : 1.3, rr() * 6.28, n % 2 ? hslHex(0.27 + rr() * 0.05, 0.52, 0.44) : FLW[n % FLW.length]]); if (n % 2) collide(x, z, 0.5); });
    D.veg('oak', trees); D.veg('bloom', blooms);
  }

  /* ---------- papers office ---------- */
  function gable(w, h, d) { var s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); var g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 }); g.translate(0, 0, -d / 2); g.deleteAttribute('uv'); return g; }
  function win(b, x, y, z, w, h, ry, lit) { b.add('matte', K.rbox(w + 0.16, h + 0.16, 0.1, 0.04), CRM, [x, y, z], [0, ry || 0, 0]); b.add(lit ? 'glow' : 'glass', K.rbox(w, h, 0.12, 0.03), lit ? 0xFFD98A : GL, [x, y, z], [0, ry || 0, 0]); }
  function buildPapers(pl, atlas, mats) {
    var b = new K.Bag(), sg = new Signs(atlas), i;
    b.add('matte', K.rbox(11.4, 0.3, 7.2, 0.12), STONE, [0, 0.15, -6]); b.add('matte', K.rbox(9.6, 3.6, 5.4, 0.12), CRM, [0, 2.1, -6]); b.add('matte', K.rbox(10.0, 0.24, 5.8, 0.08), 0xD9A441, [0, 3.98, -6]); b.add('matte', gable(10.2, 2.0, 6.0), 0x2F7F7A, [0, 4.05, -6]);
    b.add('matte', K.rbox(1.3, 2.4, 0.14, 0.05), 0x7a3a2a, [0, 1.5, -3.26]); b.add('metal', K.sph(0.07, 10, 8), 0xE8C25A, [0.42, 1.45, -3.16]); b.add('satin', K.rbox(2.2, 0.14, 1.0, 0.05), STONE, [0, 0.32, -2.9]);
    [-3.1, 3.1].forEach(function (x) { win(b, x, 2.3, -3.28, 1.7, 1.4, 0, true); b.add('matte', K.box(0.06, 1.4, 0.14), CRM, [x, 2.3, -3.27]); });
    win(b, 4.82, 2.3, -6, 1.6, 1.3, PI / 2, true); win(b, -4.82, 2.3, -6, 1.6, 1.3, PI / 2, true);
    board(b, 5.4, 1.2, [0, 4.75, -3.0], 0, DK); sg.add(atlas.title2, 5.4, 1.2, [0, 4.75, -2.98], 0);
    b.add('satin', K.rbox(0.5, 1.1, 0.5, 0.1), RED, [3.9, 0.75, -2.5]); b.add('satin', K.rbox(0.56, 0.16, 0.56, 0.08), RED, [3.9, 1.34, -2.5]); b.add('matte', K.box(0.3, 0.04, 0.02), DK, [3.9, 1.05, -2.24]);
    for (i = 0; i < 4; i++) { var x = -5.7 + i * 3.8, z = 2.6 - Math.abs(i - 1.5) * 0.9, ry = (1.5 - i) * 0.16; board(b, 2.72, 3.4, [x, 2.5, z], ry, WOOD, true); sg.add(atlas.doc[i], 2.72, 3.4, [x + Math.sin(ry) * 0.01, 2.5, z + 0.01], ry); }
    [0, 1].forEach(function (k) { var x = k ? 8.4 : -8.4, ry = k ? -0.7 : 0.7; board(b, 3.6, 1.58, [x, 2.0, -1.2], ry, DK, true); sg.add(atlas.path[k], 3.6, 1.58, [x + Math.sin(ry) * 0.01, 2.0, -1.2 + Math.cos(ry) * 0.01], ry); });
    [-5.4, 5.4].forEach(function (x) { b.add('matte', K.cyl(0.36, 0.28, 0.44, 12), 0xB8553A, [x, 0.52, -2.4]); b.add('matte', K.shade(K.blob(0.5, 2, 0.26, x), 0.72, 1.1), 0x3f8a52, [x, 1.05, -2.4]); });
    var g = b.build(); sg.build(mats, g); place(g, pl.sx, pl.sy, pl.sz, pl.ry);
    [[-3, -6, 3.6], [3, -6, 3.6], [-5.7, 1.3, 1.1], [-1.9, 2.2, 1.1], [1.9, 2.2, 1.1], [5.7, 1.3, 1.1], [-8.4, -1.2, 1.2], [8.4, -1.2, 1.2]].forEach(function (q) { var w = local(g, q[0], q[1]); collide(w[0], w[1], q[2]); });
    dress(pl, function (d, solid) {
      var k, bc = [0xD43D2A, 0x0F4C4A, 0xE0A91B, 0x8E5AD9, 0x2B5FA8];
      // a stack of giant books and a fountain pen standing in an ink pot
      for (k = 0; k < 5; k++) { d.push([-11.2, 0.1 + k * 0.62, -9.4], [0, 0.3 + Math.sin(k * 2.3) * 0.3, 0]); d.add('paint', K.rbox(3.3, 0.56, 2.4, 0.1), bc[k], [0, 0.28, 0]); d.add('matte', K.rbox(3.1, 0.4, 2.3, 0.04), 0xF6EBD0, [0.14, 0.28, 0]); d.add('satin', K.rbox(0.1, 0.58, 0.5, 0.03), 0xF6B51E, [-1.62, 0.28, 0.5]); d.pop(); } solid(-11.2, -9.4, 2.2);
      d.add('paint', K.lathe([[0.001, 0], [0.9, 0], [1.0, 0.3], [0.9, 1.0], [0.5, 1.2], [0.42, 1.5], [0.001, 1.5]], 20), 0x1c2a5a, [11.4, 0, -9.2]);
      d.push([11.4, 1.4, -9.2], [0.28, 0, -0.22]); d.add('paint', K.lathe([[0.001, 0], [0.05, 0.02], [0.2, 0.9], [0.22, 1.0], [0.22, 3.4], [0.16, 3.6], [0.001, 3.62]], 16), 0xD43D2A); d.add('metal', K.lathe([[0.001, -0.02], [0.05, 0], [0.2, 0.88], [0.001, 0.9]], 12), 0xE8C25A); d.add('metal', K.tor(0.23, 0.035, 8, 18), 0xE8C25A, [0, 2.3, 0], [PI / 2, 0, 0]); d.pop(); solid(11.4, -9.2, 1.2);
      // flower beds along the front, an arch of roses on the path, hedges round the garden
      [-7.2, -4.8, 4.8, 7.2].forEach(function (x, n) { planter(d, x, -2.2, n % 2 ? 0x0F4C4A : 0xB8553A, FLW[n]); solid(x, -2.2, 0.7); });
      [-1, 1].forEach(function (sd) { d.add('satin', K.cyl(0.08, 0.1, 3.4, 8), 0x3f7a55, [sd * 3.4, 1.7, 13.2]); solid(sd * 3.4, 13.2, 0.5); }); var ap = []; for (k = 0; k <= 10; k++) { var a = k / 10 * PI; ap.push([Math.cos(a) * 3.4, 3.4 + Math.sin(a) * 1.5, 13.2]); } d.add('satin', K.sweep(ap, function () { return 0.09; }, 6, 20), 0x3f7a55); ap.forEach(function (q, n) { d.add('matte', K.sph(0.3, 8, 6), n % 2 ? 0xD9344A : 0xF08FB0, [q[0], q[1] + 0.08, q[2] + (n % 2 ? 0.14 : -0.14)]); d.add('matte', K.sph(0.36, 8, 6), 0x3f8f45, [q[0] * 1.02, q[1] - 0.05, q[2]]); });
      for (k = 0; k < 12; k++) { var ha = (k + 0.5) / 12 * PI * 2; if (Math.abs(Math.atan2(Math.sin(ha), Math.cos(ha))) < 0.55) continue; hedge(d, Math.sin(ha) * 14.9, Math.cos(ha) * 14.9, ha + PI / 2, 7.2, 1.25); solid(Math.sin(ha) * 14.9, Math.cos(ha) * 14.9, 2.6); }
      [[-12.6, 4.4], [12.6, 4.4]].forEach(function (q) { pylon(d, q[0], q[1], 4.6, 0xD43D2A); solid(q[0], q[1], 0.6); }); bunting(d, -12.6, 4.9, 4.4, -4.9, 5.2, -3.3, 0.7, [0xFFE7A8, 0xFFD27A], true); bunting(d, 12.6, 4.9, 4.4, 4.9, 5.2, -3.3, 0.7, [0xFFE7A8, 0xFFD27A], true);
    });
    var trees = [], blooms = [], fl = []; ringSpots(pl, 16.6, 19.6, 26, 0.62, function (x, z, rr, n) { var t = [x, D.heightAt(x, z) - 0.05, z, n % 3 === 0 ? 1.3 + rr() * 0.5 : 1.4, rr() * 6.28, n % 3 === 0 ? hslHex(rr() < 0.3 ? 0.1 : 0.25, 0.6, 0.48) : FLW[n % FLW.length]]; (n % 3 === 0 ? trees : n % 3 === 1 ? blooms : fl).push(t); if (n % 3 === 0) collide(x, z, 0.5); });
    D.veg('oak', trees); D.veg('bloom', blooms); D.veg('flowers', fl);
  }

  /* ---------- contact booth ---------- */
  function buildContact(pl, atlas, mats) {
    var b = new K.Bag(), sg = new Signs(atlas);
    b.add('matte', K.rbox(4.2, 0.3, 4.2, 0.12), STONE, [0, 0.15, -3]); [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(function (q) { b.add('paint', K.rbox(0.3, 4.2, 0.3, 0.08), RED, [q[0], 2.4, -3 + q[1]]); });
    b.add('paint', K.rbox(2.9, 0.6, 2.9, 0.14), RED, [0, 4.6, -3]); b.add('paint', K.rbox(2.5, 0.3, 2.5, 0.12), 0xb93323, [0, 5.0, -3]); b.add('paint', K.rbox(2.7, 0.9, 2.7, 0.1), RED, [0, 0.75, -3]);
    [[0, -1.2, 0], [0, 1.2, 0], [-1.2, 0, PI / 2], [1.2, 0, PI / 2]].forEach(function (q, n) { if (n === 1) return; b.add('clear', K.rbox(2.1, 3.0, 0.06, 0.02), 0xcfe8ee, [q[0], 2.75, -3 + q[1]], [0, q[2], 0]); });
    b.add('glow', K.rbox(1.7, 0.34, 0.06, 0.03), 0xFFE7A8, [0, 4.6, -1.52]); b.add('satin', K.rbox(0.6, 0.9, 0.3, 0.08), DK, [0, 2.4, -4.0]); b.add('metal', K.tor(0.2, 0.05, 8, 16, PI), CH, [0, 2.95, -3.9], [0, 0, 0]);
    board(b, 4.6, 1.1, [0, 6.1, -3], 0, DK); b.add('satin', K.cyl(0.08, 0.08, 0.9, 10), DK, [0, 5.5, -3.1]); sg.add(atlas.title3, 4.6, 1.1, [0, 6.1, -2.98], 0);
    [-1, 0, 1].forEach(function (k, n) { var x = k * 4.9, z = 1.6 - Math.abs(k) * 1.5, ry = -k * 0.4; board(b, 4.4, 1.5, [x, 2.2, z], ry, DK, true); sg.add(atlas.con[n], 4.4, 1.5, [x + Math.sin(ry) * 0.01, 2.2, z + 0.01], ry); });
    var g = b.build(); sg.build(mats, g); place(g, pl.sx, pl.sy, pl.sz, pl.ry);
    [[0, -3, 2.3], [-4.9, 0.1, 1.5], [0, 1.6, 1.5], [4.9, 0.1, 1.5]].forEach(function (q) { var w = local(g, q[0], q[1]); collide(w[0], w[1], q[2]); });
    dress(pl, function (d, solid) {
      var k;
      // speech bubbles on poles, a pillar box, and a mast with signal rings
      [[-7.6, -6.4, 0x1F7A74, 0.5, 5.2], [7.6, -6.4, 0xE0A91B, -0.5, 4.4], [-9.6, -1.0, 0xD43D2A, 0.9, 3.4]].forEach(function (q, n) {
        d.add('satin', K.cyl(0.07, 0.1, q[4], 10), 0x2f2f2d, [q[0], q[4] / 2, q[1]]); d.add('matte', K.lathe([[0.001, 0], [0.4, 0], [0.3, 0.2], [0.001, 0.22]], 12), 0x7a4a32, [q[0], 0, q[1]]);
        d.push([q[0], q[4] + 0.9, q[1]], [0, q[3], 0]); d.add('paint', K.rbox(3.0, 1.9, 0.5, 0.24, 4), q[2]); d.add('paint', K.cone(0.36, 0.8, 4), q[2], [-0.7, -1.2, 0], [0, 0, PI + 0.5], [1, 1, 0.5]);
        [-0.75, 0, 0.75].forEach(function (x) { d.add('glow', K.sph(0.19, 10, 8), 0xFFF3D0, [x, 0, 0.24]); d.add('glow', K.sph(0.19, 10, 8), 0xFFF3D0, [x, 0, -0.24]); }); d.pop(); solid(q[0], q[1], 0.6);
      });
      d.add('paint', K.lathe([[0.001, 0], [0.5, 0], [0.5, 0.12], [0.42, 0.16], [0.42, 1.5], [0.48, 1.56], [0.46, 1.7], [0.3, 1.86], [0.001, 1.9]], 20), 0xC8281E, [6.2, 0, -2.6]); d.add('satin', K.rbox(0.5, 0.07, 0.06, 0.02), 0x1c1a17, [6.2, 1.32, -2.17]); solid(6.2, -2.6, 0.7);
      d.add('satin', K.cyl(0.1, 0.16, 8.2, 10), 0x2f2f2d, [0, 4.1, -9.2]); d.add('matte', K.lathe([[0.001, 0], [0.6, 0], [0.45, 0.3], [0.001, 0.34]], 14), 0x7a4a32, [0, 0, -9.2]); d.add('glow', K.sph(0.22, 12, 8), 0xFF5A3A, [0, 8.4, -9.2]);
      for (k = 0; k < 3; k++) d.add('glow', K.tor(0.7 + k * 0.55, 0.045, 6, 28, PI * 0.7), 0xFFD27A, [0, 7.3, -9.2], [0, 0, PI * 0.15]); solid(0, -9.2, 0.7);
      [[-4.6, -8.6], [4.6, -8.6]].forEach(function (q, n) { planter(d, q[0], q[1], n ? 0x1F7A74 : 0xB8553A, n ? 0xF7B81C : 0xE8447A); solid(q[0], q[1], 0.8); });
      bunting(d, -7.6, 5.0, -6.4, 0, 7.0, -9.2, 0.5, [0xFFE7A8, 0xFFD27A], true); bunting(d, 7.6, 4.4, -6.4, 0, 7.0, -9.2, 0.5, [0xFFE7A8, 0xFFD27A], true);
    });
    var palms = [], cacti = [], barrels = [], fl = []; ringSpots(pl, 12.4, 15.6, 24, 0.7, function (x, z, rr, n) { var y = D.heightAt(x, z) - 0.05, k = n % 4; if (k === 0) { palms.push([x, y, z, 1.1 + rr() * 0.4, rr() * 6.28, hslHex(0.27, 0.55, 0.42)]); collide(x, z, 0.4); } else if (k === 1) { cacti.push([x, y, z, 1.2 + rr() * 0.5, rr() * 6.28, hslHex(0.34, 0.45, 0.46)]); collide(x, z, 0.5); } else if (k === 2) { barrels.push([x, y, z, 1.2 + rr() * 0.5, rr() * 6.28, hslHex(0.3, 0.5, 0.46)]); collide(x, z, 0.5); } else fl.push([x, y, z, 1.6, rr() * 6.28, rr() < 0.5 ? 0xF7B81C : 0x8E5AD9]); });
    D.veg('palm', palms); D.veg('saguaro', cacti); D.veg('barrel', barrels); D.veg('flowers', fl);
  }

  /* ---------- ground lettering and arrows ---------- */
  function groundText(text, c, wid) {
    var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; var g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = ANTON.replace('%', 210); g.fillText(text.toUpperCase(), 512, 138, 1000);
    var tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    var rx = -c.tz, rz = c.tx, nu = 12, nv = 3, hgt = wid / 4, v = [], uv = [], idx = [];
    for (var j = 0; j <= nv; j++) for (var i = 0; i <= nu; i++) { var u = i / nu - 0.5, w = j / nv, x = c.x + rx * u * wid + c.tx * w * hgt, z = c.z + rz * u * wid + c.tz * w * hgt; v.push(x, D.heightAt(x, z) + 0.2, z); uv.push(i / nu, w); if (i < nu && j < nv) { var a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(v, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    var m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = 2; m.matrixAutoUpdate = false; D.scene.add(m);
  }
  function arrows() {
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var g = cv.getContext('2d'); g.strokeStyle = '#FFC72C'; g.lineWidth = 20; g.lineCap = 'round'; g.lineJoin = 'round';
    [28, 72].forEach(function (y) { g.beginPath(); g.moveTo(30, y + 30); g.lineTo(64, y); g.lineTo(98, y + 30); g.stroke(); });
    var tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; var geo = new T.PlaneGeometry(2.3, 2.3); geo.rotateX(-PI / 2);
    var L = D.loop, list = [], i; for (i = 0; i < L.length; i += 16) { var p = L[i], skip = false; D.places.forEach(function (pl) { if (pl.kind === 'step' && Math.hypot(pl.x - p.x, pl.z - p.z) < 26) skip = true; }); if (!skip) list.push(p); }
    var m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), list.length);
    list.forEach(function (p, n) { var x = p.x + p.tz * 1.7, z = p.z - p.tx * 1.7, hf = D.heightAt(x + p.tx, z + p.tz), hb = D.heightAt(x - p.tx, z - p.tz); _d.position.set(x, (hf + hb) / 2 + 0.2, z); _d.rotation.set(0, 0, 0); _d.rotation.order = 'YXZ'; _d.rotation.y = Math.atan2(-p.tx, -p.tz); _d.rotation.x = Math.atan2(hf - hb, 2); _d.scale.setScalar(1); _d.updateMatrix(); m.setMatrixAt(n, _d.matrix); });
    m.renderOrder = 2; m.frustumCulled = false; D.scene.add(m);
  }

  /* ---------- beacons: a ring on the ground, a soft pillar of light and a pin high above each place ---------- */
  var beams, rings, pinsM, targetBeam, ringMat, beamMat;
  function beacons() {
    var P = D.places, n = P.length, bg = new T.CylinderGeometry(0.35, 0.8, 46, 20, 1, true); bg.translate(0, 23, 0); var bp = bg.attributes.position, bc = new Float32Array(bp.count * 3), i;
    for (i = 0; i < bp.count; i++) { var k = Math.pow(1 - bp.getY(i) / 46, 1.6); bc[i * 3] = bc[i * 3 + 1] = bc[i * 3 + 2] = k; } bg.setAttribute('color', new T.BufferAttribute(bc, 3));
    beamMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false, toneMapped: false });
    beams = new T.InstancedMesh(bg, beamMat, n);
    var rg = new T.RingGeometry(0.94, 1, 72); rg.rotateX(-PI / 2); ringMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); rings = new T.InstancedMesh(rg, ringMat, n);
    var prof = [[0, 0], [0.36, 0.9], [0.78, 1.6], [1, 2.25], [0.9, 2.8], [0.58, 3.15], [0, 3.3]], drop = K.lathe(prof, 28); drop.scale(1, 1, 0.45);
    pinsM = new T.InstancedMesh(drop, D.q.lite ? new T.MeshLambertMaterial() : new T.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }), n);
    P.forEach(function (pl, k) {
      _d.rotation.set(0, 0, 0); _d.scale.setScalar(1); _d.position.set(pl.sx, pl.sy, pl.sz); _d.updateMatrix(); beams.setMatrixAt(k, _d.matrix);
      _d.position.set(pl.x, pl.y + 0.24, pl.z); _d.scale.set(pl.r, 1, pl.r); _d.updateMatrix(); rings.setMatrixAt(k, _d.matrix);
      pl.pinY = pl.sy + (pl.kind === 'step' ? 13 : pl.slug === 'showroom' ? 15 : 11); _d.position.set(pl.sx, pl.pinY, pl.sz); _d.scale.setScalar(1.5); _d.updateMatrix(); pinsM.setMatrixAt(k, _d.matrix);
    });
    [beams, rings, pinsM].forEach(function (m) { m.frustumCulled = false; D.scene.add(m); }); beams.renderOrder = 3; rings.renderOrder = 2;
    targetBeam = new T.Mesh(bg, beamMat.clone()); targetBeam.material.opacity = 0.5; targetBeam.scale.set(1.5, 1.5, 1.5); targetBeam.renderOrder = 3; targetBeam.frustumCulled = false; D.scene.add(targetBeam);
    D.paintBeacons();
  }
  D.paintBeacons = function () {
    D.places.forEach(function (pl, k) { var done = pl.kind === 'step' && S.stamps.indexOf(pl.slug) >= 0, col = done ? 0x3fd0a0 : pl.kind === 'step' ? 0xFFC72C : 0x7fd6ff; beams.setColorAt(k, _c.set(col)); rings.setColorAt(k, _c.set(col)); pinsM.setColorAt(k, _c.set(done ? 0x2fae86 : pl.kind === 'step' ? 0xF2B41C : 0x2f9fd8)); });
    beams.instanceColor.needsUpdate = rings.instanceColor.needsUpdate = pinsM.instanceColor.needsUpdate = true;
  };
  D.tick.push(function (t) {
    if (!beams) return; ringMat.opacity = 0.6 + 0.3 * Math.sin(t * 2.4); var pl = D.places[S.target];
    if (pl) { targetBeam.position.set(pl.sx, pl.sy, pl.sz); targetBeam.material.opacity = 0.2 + 0.07 * Math.sin(t * 3); targetBeam.material.color.set(pl.kind === 'step' ? 0xFFD766 : 0x9fe0ff); }
    var P = D.places; for (var k = 0; k < P.length; k++) { _d.position.set(P[k].sx, P[k].pinY + Math.sin(t * 1.4 + k) * 0.35, P[k].sz); _d.rotation.set(0, t * 0.8 + k, 0); _d.scale.setScalar(k === S.target ? 1.9 : 1.4); _d.updateMatrix(); pinsM.setMatrixAt(k, _d.matrix); } pinsM.instanceMatrix.needsUpdate = true;
  });

  /* ---------- everything ---------- */
  MC.buildPlaces = function (mark) {
    var P = D.places, lite = D.q.lite, atlas = new Atlas(lite ? 1024 : 2048, lite ? 0.5 : 1), i;
    atlas.step = MC.STEPS.map(function (s, n) { return atlas.slot(448, 224, faceStep(n)); });
    atlas.pkg = MC.PACKAGES.map(function (p, n) { return atlas.slot(384, 480, facePackage(p, ['#0F4C4A', '#D43D2A', '#2B2118', '#B8860B'][n])); });
    atlas.doc = MC.DOCS.map(function (d, n) { return atlas.slot(320, 400, faceDoc(n)); });
    atlas.path = [0, 1].map(function (n) { return atlas.slot(480, 210, facePath(n)); });
    atlas.con = [atlas.slot(512, 176, faceContact('WHATSAPP', MC.CONFIG.PHONE_LABEL, '#0F4C4A', C.cream)), atlas.slot(512, 176, faceContact('EMAIL', MC.CONFIG.EMAIL, C.cream, C.ink)), atlas.slot(512, 176, faceContact('INSTAGRAM', '@' + MC.CONFIG.INSTAGRAM, '#FFC72C', C.ink))];
    atlas.title0 = atlas.slot(640, 160, faceTitle('SHOWROOM', MC.WORK.length + ' LIVE WEBSITES', C.ink, C.cream, C.yellow));
    atlas.title1 = atlas.slot(640, 160, faceTitle('PACKAGES', '3 PACKAGES + CARE PLAN', C.ink, C.cream, C.yellow));
    atlas.title2 = atlas.slot(640, 142, faceTitle('PAPERS', '4 DOCUMENTS · 2 WAYS TO WORK', C.ink, C.cream, C.yellow));
    atlas.title3 = atlas.slot(640, 153, faceTitle('CONTACT', '', C.ink, C.yellow));
    atlas.jw = atlas.slot(512, 232, faceArrow(['Showroom', 'Packages', 'Papers', 'Contact'], 1)); atlas.je = atlas.slot(512, 232, faceArrow(['Contact', 'Papers', 'Packages', 'Showroom'], -1));
    var mats = atlas.materials();

    // step landmarks, each with a name board by the road, lamps, benches and planting
    var misc = new K.Bag(), msg = new Signs(atlas), lamps = [], benches = [], fences = [], barriers = [], fenceD = 0;
    P.forEach(function (pl) {
      if (pl.kind !== 'step') return;
      var l = K.landmarks[pl.i](); place(l, pl.sx, pl.sy - 0.02, pl.sz, facing(-pl.nx, -pl.nz), 1.4); collide(pl.sx, pl.sz, 5.4); collide(pl.sx - pl.tx * 3.6, pl.sz - pl.tz * 3.6, 3.6); collide(pl.sx + pl.tx * 3.6, pl.sz + pl.tz * 3.6, 3.6);
      var bx = pl.x + pl.nx * 6.6 - pl.tx * 9.5, bz = pl.z + pl.nz * 6.6 - pl.tz * 9.5, by = D.heightAt(bx, bz), ry = facing(-pl.nx * 0.55 - pl.tx, -pl.nz * 0.55 - pl.tz);
      board(misc, 4.2, 2.1, [bx, by + 3.0, bz], ry, DK, true); msg.add(atlas.step[pl.i], 4.2, 2.1, [bx + Math.sin(ry) * 0.01, by + 3.0, bz + Math.cos(ry) * 0.01], ry); collide(bx, bz, 1.5);
      [-1, 1].forEach(function (s) { var lx = pl.x + pl.nx * 5.6 + pl.tx * s * 12, lz = pl.z + pl.nz * 5.6 + pl.tz * s * 12; lamps.push([lx, D.heightAt(lx, lz), lz, 1, facing(-pl.nx, -pl.nz) - PI / 2]); collide(lx, lz, 0.35); var qx = pl.sx + pl.tx * s * 9.5 - pl.nx * 3, qz = pl.sz + pl.tz * s * 9.5 - pl.nz * 3; benches.push([qx, D.heightAt(qx, qz), qz, 1.25, facing(-pl.nx, -pl.nz)]); collide(qx, qz, 1.1); });
      // a low fence behind the scene so it reads as a place
      for (var f = -4; f <= 4; f++) { var fx = pl.sx + pl.nx * 9.2 + pl.tx * f * 2.5, fz = pl.sz + pl.nz * 9.2 + pl.tz * f * 2.5; fences.push([fx, D.heightAt(fx, fz), fz, 1, facing(pl.nx, pl.nz)]); }
      groundText(pl.name, D.loop[(pl.li - 13 + D.loop.length) % D.loop.length], Math.min(6.2, 2 + pl.name.length * 0.62));
    });
    mark('landmarks', 0.78);

    // side spots
    P.forEach(function (pl) {
      if (pl.kind !== 'side') return; var fx = pl.jx - pl.sx, fz = pl.jz - pl.sz, fl = Math.hypot(fx, fz); pl.ry = facing(fx / fl, fz / fl); pl.fx = fx / fl; pl.fz = fz / fl;
      var pm = D.std({ map: plazaTex(pl.slug), roughness: 0.92 }); pm.polygonOffset = true; pm.polygonOffsetFactor = -1; pm.polygonOffsetUnits = -1; var disc = new T.Mesh(new T.CircleGeometry(pl.sr - 1.2, 56), pm); disc.rotation.set(-PI / 2, 0, pl.ry); disc.position.set(pl.sx, pl.sy + 0.06, pl.sz); disc.receiveShadow = true; disc.matrixAutoUpdate = false; disc.updateMatrix(); D.scene.add(disc);
      // the ring sits just inside the entrance
      pl.x = pl.sx + pl.fx * (pl.sr - pl.r - 3); pl.z = pl.sz + pl.fz * (pl.sr - pl.r - 3); pl.y = pl.sy;
      if (pl.slug === 'showroom') { pl.x = pl.sx + pl.fx * 13; pl.z = pl.sz + pl.fz * 13; buildShowroom(pl, atlas, mats); }
      else if (pl.slug === 'packages') { pl.x = pl.sx + pl.fx * 9; pl.z = pl.sz + pl.fz * 9; buildPackages(pl, atlas, mats); }
      else if (pl.slug === 'papers') { pl.x = pl.sx + pl.fx * 8.5; pl.z = pl.sz + pl.fz * 8.5; buildPapers(pl, atlas, mats); }
      else { pl.x = pl.sx + pl.fx * 6.5; pl.z = pl.sz + pl.fz * 6.5; buildContact(pl, atlas, mats); }
      [-1, 1].forEach(function (s) { var lx = pl.jx - pl.fz * s * 6 + pl.fx * 6, lz = pl.jz + pl.fx * s * 6 + pl.fz * 6; lamps.push([lx, D.heightAt(lx, lz), lz, 1, facing(pl.fx, pl.fz) - PI / 2]); collide(lx, lz, 0.35); });
    });
    mark('spots', 0.9);

    // junction signposts, lamps and fences along the roads, barriers at the junctions
    var L = D.loop, X = D.cross;
    [[X[9], atlas.jw, 1], [X[X.length - 10], atlas.je, -1]].forEach(function (q) { var p = q[0], sx = p.x - p.tz * 6.2, sz = p.z + p.tx * 6.2, sy = D.heightAt(sx, sz), ry = facing(-p.tx * q[2], -p.tz * q[2]); board(misc, 4.6, 2.1, [sx, sy + 3.3, sz], ry, DK, true); msg.add(q[1], 4.6, 2.1, [sx + Math.sin(ry) * 0.01, sy + 3.3, sz + Math.cos(ry) * 0.01], ry); collide(sx, sz, 1.6); });
    for (i = 0; i < L.length; i += 15) { var p = L[i], sd = (i / 15) % 2 ? 1 : -1, lx = p.x - p.tz * 5.4 * sd, lz = p.z + p.tx * 5.4 * sd, near = false; P.forEach(function (pl) { if (Math.hypot(pl.x - lx, pl.z - lz) < 16) near = true; }); if (near) continue; lamps.push([lx, D.heightAt(lx, lz), lz, 1, facing(p.tx, p.tz) + (sd > 0 ? PI : 0)]); collide(lx, lz, 0.35); }
    for (i = 8; i < X.length - 8; i += 16) { var c = X[i], sd2 = (i / 16) % 2 ? 1 : -1, cx = c.x - c.tz * 5.4 * sd2, cz = c.z + c.tx * 5.4 * sd2; lamps.push([cx, D.heightAt(cx, cz), cz, 1, facing(c.tx, c.tz) + (sd2 > 0 ? PI : 0)]); collide(cx, cz, 0.35); }
    // fences: runs on the outside of the ring road between places, in the open country
    for (i = 0; i < L.length; i++) { var fp = L[i]; if (Math.floor(i / 24) % 3 === 0) continue; var out = (fp.x * -fp.tz + fp.z * fp.tx) > 0 ? 1 : -1, ox = fp.x - fp.tz * 7.6 * out, oz = fp.z + fp.tx * 7.6 * out, skip = false; P.forEach(function (pl) { if (Math.hypot(pl.sx - ox, pl.sz - oz) < pl.sr + 9) skip = true; }); if (skip || D.heightAt(ox, oz) < 0.8) continue; if (fenceD + 2 > 2.5) { fences.push([ox, D.heightAt(ox, oz), oz, 1, facing(fp.tx, fp.tz) + PI / 2]); fenceD = 0; } else fenceD += 2; }
    [[L[5], 1], [L[L.length - 5], 1], [L[Math.round(L.length / 2) + 5], -1], [L[Math.round(L.length / 2) - 5], -1]].forEach(function (q) { var p = q[0], out = (p.x * -p.tz + p.z * p.tx) > 0 ? 1 : -1, bx = p.x - p.tz * 6.4 * out, bz = p.z + p.tx * 6.4 * out; barriers.push([bx, D.heightAt(bx, bz), bz, 1, facing(p.tx, p.tz) + PI / 2]); collide(bx, bz, 1); });
    scatter(lampPost(), lamps); scatter(bench(), benches); scatter(fence(), fences, false); scatter(barrier(), barriers);
    D.lampList = lamps;
    var mg = misc.build(); msg.build(mats, mg); place(mg, 0, 0, 0, 0);
    arrows(); beacons();
    P.forEach(function (pl) { if (pl.kind === 'side') groundText(pl.name, { x: pl.jx + pl.fx * 7, z: pl.jz + pl.fz * 7, tx: pl.fx, tz: pl.fz }, 4.4); });
    mark('props', 0.96);
  };
})();
