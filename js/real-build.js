/* Mind Curator Studio — drive: proper buildings (own procedural code). One family for the eight stops and the four side
   spots: clear massing, walls with real thickness, recessed framed windows with glass, a real door, a pitched or flat
   roof, a fascia for the name and a paved forecourt. Minimal decoration. Each building merges into one mesh per material.
   MC.RB.make(id) -> { group, w, d, h, sign: { x, y, z, w, h }, solids: [[x, z, r]...] }   (local: front faces +z, ground y = 0)
   MC.RB.build(D)  -> swaps the plain wall / roof / paving materials for the textured ones (called by the realism pass). */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var RB = MC.RB = {}, PI = Math.PI, TH = 0.34, PL = 0.4, GLASS = 0x2a4f62, DARK = 0x26211c, WHITE = 0xF6F1E6, STONE = 0xB9AE9C, BRASS = 0xE8C25A;

  function mats() {
    var M = K.M; if (M.wall || !M.matte) return;
    M.wall = M.matte.clone(); M.roof = M.matte.clone(); M.roof.roughness = 0.8;
    M.pave = M.matte.clone(); M.pave.polygonOffset = true; M.pave.polygonOffsetFactor = -1; M.pave.polygonOffsetUnits = -1;
  }
  function bx(b, m, c, x0, x1, y0, y1, z0, z1) { if (x1 - x0 < 0.002 || y1 - y0 < 0.002 || z1 - z0 < 0.002) return; b.add(m, K.box(x1 - x0, y1 - y0, z1 - z0), c, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]); }
  function shade(hex, k) { var c = new T.Color(hex); c.multiplyScalar(k); return c.getHex(); }

  /* an opening in a wall frame (x along the wall, z = 0 the outer face): frame, glass or door leaf, sill, head */
  function opening(b, o, S) {
    var a = o.x - o.w / 2, e = o.x + o.w / 2, f = 0.09, zr = -0.17, i, n;
    bx(b, 'satin', S.frame, a, e, o.y1 - f, o.y1, zr - 0.08, zr + 0.05); bx(b, 'satin', S.frame, a, a + f, o.y0, o.y1 - f, zr - 0.08, zr + 0.05); bx(b, 'satin', S.frame, e - f, e, o.y0, o.y1 - f, zr - 0.08, zr + 0.05);
    bx(b, 'satin', S.trim, a - 0.12, e + 0.12, o.y1, o.y1 + 0.14, -0.04, 0.05);                                  // head
    if (o.kind === 'd') {
      var leaves = o.w > 1.7 ? 2 : 1, lw = (o.w - 2 * f) / leaves;
      for (i = 0; i < leaves; i++) {
        var l0 = a + f + i * lw, l1 = l0 + lw, top = o.y1 - f;
        bx(b, 'satin', S.door, l0 + 0.012, l1 - 0.012, o.y0, top, zr - 0.07, zr);
        bx(b, 'glass', GLASS, l0 + 0.16, l1 - 0.16, o.y0 + 1.12, top - 0.18, zr, zr + 0.016);
        bx(b, 'satin', shade(S.door, 0.82), l0 + 0.16, l1 - 0.16, o.y0 + 0.2, o.y0 + 0.92, zr, zr + 0.02);
        var hx = leaves === 2 ? (i ? l0 + 0.07 : l1 - 0.12) : l1 - 0.14; bx(b, 'metal', BRASS, hx, hx + 0.05, o.y0 + 0.95, o.y0 + 1.22, zr, zr + 0.075);
      }
      bx(b, 'matte', S.stone, a - 0.3, e + 0.3, o.y0 - 0.2, o.y0, -0.1, 0.75);                                    // step
      bx(b, 'matte', S.stone, a - 0.5, e + 0.5, 0.06, o.y0 - 0.2, 0.0, 1.15);
    } else {
      bx(b, 'satin', S.frame, a, e, o.y0, o.y0 + f, zr - 0.08, zr + 0.05);
      bx(b, 'glass', GLASS, a + f, e - f, o.y0 + f, o.y1 - f, zr - 0.05, zr - 0.02);
      n = o.kind === 's' ? Math.max(1, Math.round(o.w / 1.5) - 1) : (o.w > 1.05 ? 1 : 0);
      for (i = 1; i <= n; i++) { var mxx = a + (e - a) * i / (n + 1); bx(b, 'satin', S.frame, mxx - 0.03, mxx + 0.03, o.y0 + f, o.y1 - f, zr - 0.06, zr + 0.03); }
      if (o.kind === 's') bx(b, 'satin', S.frame, a + f, e - f, o.y1 - 0.62, o.y1 - 0.56, zr - 0.06, zr + 0.03);
      else if (o.y1 - o.y0 > 1.2) { var ty = o.y0 + (o.y1 - o.y0) * 0.62; bx(b, 'satin', S.frame, a + f, e - f, ty - 0.025, ty + 0.025, zr - 0.06, zr + 0.03); }
      bx(b, 'satin', S.trim, a - 0.12, e + 0.12, o.y0 - 0.1, o.y0, -0.1, 0.11);                                    // sill
    }
  }
  /* one storey of one wall: solid boxes around the openings, so every opening has a real reveal */
  function wall(b, len, y0, y1, ops, S, col) {
    var x = -len / 2, c = col == null ? S.wall : col; ops = (ops || []).slice().sort(function (p, q) { return p.x - q.x; });
    ops.forEach(function (o) { var a = o.x - o.w / 2, e = o.x + o.w / 2; bx(b, 'wall', c, x, a, y0, y1, -TH, 0); bx(b, 'wall', c, a, e, y0, o.y0, -TH, 0); bx(b, 'wall', c, a, e, o.y1, y1, -TH, 0); opening(b, o, S); x = e; });
    bx(b, 'wall', c, x, len / 2, y0, y1, -TH, 0);
  }
  /* opening specs: [x, w, kind] with kind d = door, w = window, s = shopfront glazing, t = tall window */
  function ops(list, y, up) {
    return (list || []).map(function (q) {
      var k = q[2] || 'w';
      if (k === 'd') return { x: q[0], w: q[1], kind: 'd', y0: y, y1: y + 2.35 };
      if (k === 's') return { x: q[0], w: q[1], kind: 's', y0: y + 0.5, y1: y + 2.65 };
      if (k === 't') return { x: q[0], w: q[1], kind: 'w', y0: y + 0.5, y1: y + 2.5 };
      return { x: q[0], w: q[1], kind: 'w', y0: y + (up ? 0.85 : 1.0), y1: y + (up ? 2.25 : 2.35) };
    });
  }
  function evenWins(len, n, w, k) { var o = [], i; for (i = 0; i < n; i++) o.push([-len / 2 + len * (i + 0.5) / n, w, k || 'w']); return o; }
  /* a box volume: plinth, four walls per storey, string courses. P = { w, d, st: [heights], front: [[ops] per storey], side, back, sideR } */
  function body(b, P, S) {
    var w = P.w, d = P.d, y = PL, s;
    bx(b, 'matte', S.stone, -w / 2 - 0.08, w / 2 + 0.08, 0.04, PL, -d / 2 - 0.08, d / 2 + 0.08);
    for (s = 0; s < P.st.length; s++) {
      var y1 = y + P.st[s], up = s > 0, sd = (P.side || [])[s], sr = P.sideR ? P.sideR[s] : sd, bk = (P.back || [])[s];
      b.push([0, 0, d / 2]); wall(b, w, y, y1, ops((P.front || [])[s], y, up), S); b.pop();
      b.push([0, 0, -d / 2], [0, PI, 0]); wall(b, w, y, y1, ops(bk, y, up), S); b.pop();
      b.push([w / 2, 0, 0], [0, PI / 2, 0]); wall(b, d - 2 * TH, y, y1, ops(sr, y, up), S); b.pop();
      b.push([-w / 2, 0, 0], [0, -PI / 2, 0]); wall(b, d - 2 * TH, y, y1, ops(sd, y, up), S); b.pop();
      if (s < P.st.length - 1) { bx(b, 'satin', S.trim, -w / 2 - 0.05, w / 2 + 0.05, y1 - 0.08, y1 + 0.08, d / 2 - 0.02, d / 2 + 0.05); bx(b, 'satin', S.trim, -w / 2 - 0.05, w / 2 + 0.05, y1 - 0.08, y1 + 0.08, -d / 2 - 0.05, -d / 2 + 0.02); bx(b, 'satin', S.trim, w / 2 - 0.02, w / 2 + 0.05, y1 - 0.08, y1 + 0.08, -d / 2, d / 2); bx(b, 'satin', S.trim, -w / 2 - 0.05, -w / 2 + 0.02, y1 - 0.08, y1 + 0.08, -d / 2, d / 2); }
      y = y1;
    }
    return y;
  }
  /* roofs */
  function flatRoof(b, w, d, y, S, ph) {
    ph = ph == null ? 0.55 : ph; var o = 0.14, t = 0.24;
    bx(b, 'satin', S.trim, -w / 2 - o, w / 2 + o, y, y + 0.2, -d / 2 - o, d / 2 + o);                             // cornice slab
    bx(b, 'roof', shade(S.roof, 0.8), -w / 2 + t, w / 2 - t, y + 0.2, y + 0.26, -d / 2 + t, d / 2 - t);             // deck
    bx(b, 'wall', S.wall, -w / 2, w / 2, y + 0.2, y + 0.2 + ph, d / 2 - t, d / 2); bx(b, 'wall', S.wall, -w / 2, w / 2, y + 0.2, y + 0.2 + ph, -d / 2, -d / 2 + t);
    bx(b, 'wall', S.wall, w / 2 - t, w / 2, y + 0.2, y + 0.2 + ph, -d / 2 + t, d / 2 - t); bx(b, 'wall', S.wall, -w / 2, -w / 2 + t, y + 0.2, y + 0.2 + ph, -d / 2 + t, d / 2 - t);
    var c = y + 0.2 + ph, e = 0.06;
    bx(b, 'satin', S.roof, -w / 2 - e, w / 2 + e, c, c + 0.1, d / 2 - t - e, d / 2 + e); bx(b, 'satin', S.roof, -w / 2 - e, w / 2 + e, c, c + 0.1, -d / 2 - e, -d / 2 + t + e);
    bx(b, 'satin', S.roof, w / 2 - t - e, w / 2 + e, c, c + 0.1, -d / 2 + t, d / 2 - t); bx(b, 'satin', S.roof, -w / 2 - e, -w / 2 + t + e, c, c + 0.1, -d / 2 + t, d / 2 - t);
    return c + 0.1;
  }
  function gableRoof(b, w, d, y, rise, S, ov) { // ridge along x
    ov = ov == null ? 0.5 : ov; var p = Math.atan(rise / (d / 2)), run = d / 2 + ov, Ls = run / Math.cos(p), cy = y + rise - run / 2 * Math.tan(p) + 0.1;
    b.add('roof', K.box(w + 2 * ov, 0.16, Ls), S.roof, [0, cy, run / 2], [p, 0, 0]); b.add('roof', K.box(w + 2 * ov, 0.16, Ls), S.roof, [0, cy, -run / 2], [-p, 0, 0]);
    b.add('satin', K.box(w + 2 * ov + 0.04, 0.14, 0.34), shade(S.roof, 0.82), [0, y + rise + 0.17, 0]);                                // ridge cap
    b.add('satin', K.box(w + 2 * ov + 0.02, 0.2, 0.07), S.trim, [0, y + rise - run * Math.tan(p) + 0.04, run - 0.02], [p, 0, 0]);      // eave boards
    b.add('satin', K.box(w + 2 * ov + 0.02, 0.2, 0.07), S.trim, [0, y + rise - run * Math.tan(p) + 0.04, -run + 0.02], [-p, 0, 0]);
    var s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, rise); s.closePath();
    [-1, 1].forEach(function (k) { var g = new T.ExtrudeGeometry(s, { depth: TH, bevelEnabled: false }); g.translate(0, 0, -TH / 2); g.rotateY(PI / 2); g.deleteAttribute('uv'); b.add('wall', g, S.wall, [k * (w / 2 - TH / 2), y, 0]); });
    return y + rise + 0.24;
  }
  function hipRoof(b, w, d, y, rise, S, ov) {
    ov = ov == null ? 0.5 : ov; var hw = w / 2 + ov, hd = d / 2 + ov, r = Math.max(0.01, hw - hd), yy = y + 0.12;
    var A = [-hw, yy, hd], B = [hw, yy, hd], C = [hw, yy, -hd], E = [-hw, yy, -hd], R1 = [-r, yy + rise, 0], R2 = [r, yy + rise, 0], v = [];
    [[A, B, R2], [A, R2, R1], [B, C, R2], [C, E, R1], [C, R1, R2], [E, A, R1]].forEach(function (t) { t.forEach(function (q) { v.push(q[0], q[1], q[2]); }); });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); b.add('roof', g, S.roof);
    bx(b, 'satin', S.trim, -hw, hw, y, y + 0.14, -hd, hd);                                                         // eave slab
    b.add('satin', K.box(2 * r + 0.3, 0.12, 0.3), shade(S.roof, 0.82), [0, yy + rise + 0.02, 0]);
    return yy + rise + 0.1;
  }
  /* a few plain extras */
  function fascia(b, S, x, y, w, h, z) { h *= 1.38; bx(b, 'satin', DARK, x - w / 2, x + w / 2, y - h / 2, y + h / 2, z, z + 0.09); bx(b, 'satin', S.accent, x - w / 2 - 0.05, x + w / 2 + 0.05, y - h / 2 - 0.06, y - h / 2, z, z + 0.11); return { x: x, y: y, z: z + 0.1, w: w - 0.24, h: h - 0.14 }; }
  function awning(b, x, y, w, z, colA, colB) {
    var n = Math.max(3, Math.round(w / 0.55)), sw = w / n, i, dep = 1.25, drop = 0.5, a = Math.atan(drop / dep), L = Math.hypot(dep, drop);
    for (i = 0; i < n; i++) { var c = i % 2 ? colB : colA, cx = x - w / 2 + sw * (i + 0.5); b.add('matte', K.box(sw, 0.05, L), c, [cx, y - drop / 2, z + dep / 2], [a, 0, 0]); b.add('matte', K.box(sw, 0.2, 0.04), c, [cx, y - drop - 0.09, z + dep]); }
    [-1, 1].forEach(function (k) { b.add('satin', K.box(0.04, 0.04, dep), DARK, [x + k * (w / 2 - 0.03), y - drop - 0.02, z + dep / 2]); });
  }
  function canopy(b, S, x, y, w, z) { bx(b, 'satin', S.trim, x - w / 2, x + w / 2, y, y + 0.12, z, z + 1.1); bx(b, 'satin', S.accent, x - w / 2, x + w / 2, y + 0.12, y + 0.16, z, z + 1.1); }
  function lamp(b, x, y, z) { bx(b, 'satin', DARK, x - 0.05, x + 0.05, y - 0.02, y + 0.2, z, z + 0.14); bx(b, 'satin', DARK, x - 0.11, x + 0.11, y - 0.26, y - 0.2, z + 0.03, z + 0.25); bx(b, 'glow', 0xFFE2A8, x - 0.08, x + 0.08, y - 0.2, y - 0.04, z + 0.06, z + 0.22); }
  function chimney(b, S, x, z, y0, y1) { bx(b, 'wall', S.wall, x - 0.4, x + 0.4, y0, y1, z - 0.4, z + 0.4); bx(b, 'satin', S.trim, x - 0.48, x + 0.48, y1, y1 + 0.12, z - 0.48, z + 0.48); bx(b, 'matte', DARK, x - 0.22, x + 0.22, y1 + 0.12, y1 + 0.3, z - 0.22, z + 0.22); }
  function forecourt(b, w, zf, depth, zb) { bx(b, 'pave', 0xffffff, -w / 2, w / 2, -0.5, 0.06, zb, zf + depth); }

  /* styles: one family, a different clean colour each */
  function style(wall, roof, door, accent, o) { o = o || {}; return { wall: wall, roof: roof, door: door, accent: accent, trim: o.trim || WHITE, frame: o.frame || WHITE, stone: o.stone || STONE }; }
  var SLATE = 0x4F5B66, TILE = 0xB8553A, TEAL = 0x2F7F7A, RED = 0xC8402C, YEL = 0xF2B41C, NAVY = 0x27425C, GREEN = 0x4E8A5B;

  /* the twelve buildings. Body sits back from the site centre so the forecourt lies between it and the road. */
  var DEF = {
    // 1 Understand: a single-storey cafe-like studio front, pitched tile roof, striped awning over the big window
    'understand': function (b) { var S = style(0xF1E3C4, TILE, TEAL, TEAL), w = 11, d = 7.2, y;
      y = body(b, { w: w, d: d, st: [4.1], front: [[[-3.6, 1.2, 'd'], [1.4, 5.2, 's']]], side: [evenWins(d - 2 * TH, 2, 1.2)], back: [evenWins(w, 3, 1.2)] }, S);
      gableRoof(b, w, d, y, 2.3, S); awning(b, 1.4, PL + 2.95, 5.8, d / 2, TEAL, WHITE); lamp(b, -4.75, PL + 2.3, d / 2); chimney(b, S, 3.6, -1.6, y + 0.6, y + 3.0);
      return { S: S, w: w, d: d, h: y + 2.5, sign: fascia(b, S, 0, PL + 3.55, 6.4, 0.72, d / 2) }; },
    // 2 Free Sample: a white gallery with a tall glazed front and a flat roof
    'free-sample': function (b) { var S = style(0xF4EFE6, 0x3b4046, YEL, YEL, { frame: 0x2e3338 }), w = 11.5, d = 7, y;
      y = body(b, { w: w, d: d, st: [4.6], front: [[[-4.1, 1.2, 'd'], [1.0, 7.0, 's']]], side: [evenWins(d - 2 * TH, 1, 2.2, 't')], back: [evenWins(w, 3, 1.2)] }, S);
      var top = flatRoof(b, w, d, y, S, 0.6); canopy(b, S, -4.1, PL + 2.62, 2.2, d / 2);
      return { S: S, w: w, d: d, h: top, sign: fascia(b, S, 1.0, PL + 3.65, 6.6, 0.76, d / 2) }; },
    // 3 Quote: a two-storey office with its gable to the street
    'quote': function (b) { var S = style(0xE9D9B8, SLATE, RED, RED), w = 8.4, d = 9, y;
      y = body(b, { w: w, d: d, st: [3.5, 3.1], front: [[[-2.1, 1.2, 'd'], [1.6, 2.6, 't']], [[-2.1, 1.3], [0, 1.3], [2.1, 1.3]]], side: [evenWins(d - 2 * TH, 3, 1.2), evenWins(d - 2 * TH, 3, 1.2)], back: [evenWins(w, 2, 1.2), evenWins(w, 2, 1.2)] }, S);
      b.push([0, 0, 0], [0, PI / 2, 0]); gableRoof(b, d, w, y, 2.6, S); b.pop(); bx(b, 'glass', GLASS, -0.45, 0.45, y + 0.6, y + 1.5, d / 2 - 0.18, d / 2 + 0.05); bx(b, 'satin', S.trim, -0.56, 0.56, y + 0.49, y + 1.61, d / 2 - 0.1, d / 2 + 0.03);
      canopy(b, S, -2.1, PL + 2.62, 2.0, d / 2); lamp(b, 3.5, PL + 2.4, d / 2);
      return { S: S, w: w, d: d, h: y + 2.8, sign: fascia(b, S, 0, PL + 3.5 + 0.02, 5.2, 0.62, d / 2) }; },
    // 4 Build: a wide workshop, tall glazed bays, flat roof with a raised roof light
    'build': function (b) { var S = style(0xD98F63, 0x3b4046, 0x30475E, YEL, { frame: 0x2e3338 }), w = 13, d = 7.6, y;
      y = body(b, { w: w, d: d, st: [4.8], front: [[[-4.9, 1.9, 'd'], [-1.2, 3.2, 's'], [3.4, 3.2, 's']]], side: [evenWins(d - 2 * TH, 2, 1.3, 't')], back: [evenWins(w, 4, 1.2)] }, S);
      var top = flatRoof(b, w, d, y, S, 0.5); bx(b, 'wall', S.wall, -3.2, 3.2, y + 0.2, y + 1.3, -1.6, 1.6); bx(b, 'glass', GLASS, -3.0, 3.0, y + 0.55, y + 1.1, 1.6, 1.62); bx(b, 'satin', S.roof, -3.4, 3.4, y + 1.3, y + 1.42, -1.8, 1.8);
      return { S: S, w: w, d: d, h: top + 1, sign: fascia(b, S, 1.1, PL + 3.75, 7.4, 0.76, d / 2) }; },
    // 5 Approval: a symmetric two-storey hall with a central double door
    'approval': function (b) { var S = style(0xF3DC9C, TEAL, NAVY, TEAL), w = 11, d = 7.4, y;
      y = body(b, { w: w, d: d, st: [3.7, 3.1], front: [[[-3.6, 1.6, 't'], [0, 1.9, 'd'], [3.6, 1.6, 't']], [[-3.6, 1.4], [0, 1.4], [3.6, 1.4]]], side: [evenWins(d - 2 * TH, 2, 1.2), evenWins(d - 2 * TH, 2, 1.2)], back: [evenWins(w, 3, 1.2), evenWins(w, 3, 1.2)] }, S);
      var top = hipRoof(b, w, d, y, 2.2, S); canopy(b, S, 0, PL + 2.62, 3.0, d / 2); lamp(b, -1.6, PL + 2.2, d / 2); lamp(b, 1.6, PL + 2.2, d / 2);
      return { S: S, w: w, d: d, h: top, sign: fascia(b, S, 0, PL + 3.72, 5.6, 0.6, d / 2) }; },
    // 6 Go-Live: a single-storey station with a square tower at one end
    'go-live': function (b) { var S = style(0xF4EFE6, RED, RED, RED), w = 9, d = 7, y, ty;
      y = body(b, { w: w, d: d, st: [4.1], front: [[[-2.6, 1.2, 'd'], [1.3, 4.2, 's']]], side: [evenWins(d - 2 * TH, 2, 1.2)], back: [evenWins(w, 2, 1.2)] }, S);
      flatRoof(b, w, d, y, S, 0.5);
      b.push([w / 2 + 1.9, 0, 0.4]); ty = body(b, { w: 3.8, d: 4.4, st: [4.1, 3.0, 2.6], front: [[[0, 1.4, 't']], [[0, 1.3]], [[0, 1.3]]], side: [[], [[0, 1.2]], [[0, 1.2]]], back: [[], [[0, 1.2]], [[0, 1.2]]] }, S); var top = hipRoof(b, 3.8, 4.4, ty, 1.9, S, 0.4); b.pop();
      return { S: S, w: w + 3.8, d: d, h: top, cx: 1.9, sign: fascia(b, S, 0, PL + 3.6, 6.0, 0.72, d / 2) }; },
    // 7 Handover: a two-storey house, pitched roof along the street, chimney, door canopy
    'handover': function (b) { var S = style(0xD98F63, SLATE, 0xF4EFE6, YEL), w = 10, d = 7, y;
      y = body(b, { w: w, d: d, st: [3.5, 3.0], front: [[[-3.0, 1.5, 't'], [0, 1.2, 'd'], [3.0, 1.5, 't']], [[-3.0, 1.3], [0, 1.3], [3.0, 1.3]]], side: [evenWins(d - 2 * TH, 2, 1.2), evenWins(d - 2 * TH, 2, 1.2)], back: [evenWins(w, 3, 1.2), evenWins(w, 3, 1.2)] }, S);
      gableRoof(b, w, d, y, 2.4, S); chimney(b, S, -3.4, -1.2, y + 0.8, y + 3.3); canopy(b, S, 0, PL + 2.62, 2.2, d / 2); lamp(b, 1.0, PL + 2.2, d / 2);
      return { S: S, w: w, d: d, h: y + 2.7, sign: fascia(b, S, 0, PL + 3.5 + 0.02, 5.0, 0.6, d / 2) }; },
    // 8 After-Care: a low garden-shop front with a hip roof and an awning
    'after-care': function (b) { var S = style(0xDCE6D2, GREEN, GREEN, GREEN), w = 10.5, d = 7, y;
      y = body(b, { w: w, d: d, st: [4.0], front: [[[-3.5, 1.2, 'd'], [1.3, 4.6, 's']]], side: [evenWins(d - 2 * TH, 2, 1.2)], back: [evenWins(w, 3, 1.2)] }, S);
      var top = hipRoof(b, w, d, y, 2.1, S); awning(b, 1.3, PL + 2.95, 5.2, d / 2, GREEN, WHITE); lamp(b, -4.6, PL + 2.3, d / 2);
      return { S: S, w: w, d: d, h: top, sign: fascia(b, S, 0, PL + 3.5, 6.0, 0.66, d / 2) }; },
    // Showroom: a glazed pavilion, glass on all four sides, flat roof with a deep overhang
    'showroom': function (b) { var S = style(0xF4EFE6, 0x3b4046, YEL, YEL, { frame: 0x2e3338 }), w = 10, d = 8, y, L = d - 2 * TH;
      y = body(b, { w: w, d: d, st: [4.6], front: [[[-3.4, 2.0, 'd'], [1.6, 5.2, 's']]], side: [[[0, L - 1.6, 's']]], back: [[[0, w - 2.2, 's']]] }, S);
      bx(b, 'satin', S.trim, -w / 2 - 1.1, w / 2 + 1.1, y, y + 0.26, -d / 2 - 1.1, d / 2 + 1.1); bx(b, 'satin', S.roof, -w / 2 - 1.1, w / 2 + 1.1, y + 0.26, y + 0.36, -d / 2 - 1.1, d / 2 + 1.1);
      return { S: S, w: w, d: d, h: y + 0.4, sign: fascia(b, S, 1.6, PL + 3.7, 5.2, 0.72, d / 2), fc: 0 }; },
    // Packages: a long shop, four bays under one awning line
    'packages': function (b) { var S = style(0xF1E3C4, TILE, RED, RED), w = 15, d = 6, y;
      y = body(b, { w: w, d: d, st: [4.2], front: [[[-5.4, 2.6, 's'], [-1.9, 2.6, 's'], [1.5, 1.3, 'd'], [5.0, 3.2, 's']]], side: [evenWins(d - 2 * TH, 1, 1.4)], back: [evenWins(w, 4, 1.2)] }, S);
      gableRoof(b, w, d, y, 2.0, S);
      return { S: S, w: w, d: d, h: y + 2.3, sign: fascia(b, S, 0, PL + 3.62, 8.0, 0.74, d / 2), fc: 0 }; },
    // Papers: a two-storey office with a hip roof
    'papers': function (b) { var S = style(0xEAD9B5, TEAL, 0x7a3a2a, TEAL), w = 10, d = 6.4, y;
      y = body(b, { w: w, d: d, st: [3.6, 3.0], front: [[[-3.2, 1.5, 't'], [0, 1.3, 'd'], [3.2, 1.5, 't']], [[-3.2, 1.3], [0, 1.3], [3.2, 1.3]]], side: [evenWins(d - 2 * TH, 2, 1.1), evenWins(d - 2 * TH, 2, 1.1)], back: [evenWins(w, 3, 1.2), evenWins(w, 3, 1.2)] }, S);
      var top = hipRoof(b, w, d, y, 2.0, S); canopy(b, S, 0, PL + 2.62, 2.2, d / 2); lamp(b, -1.1, PL + 2.2, d / 2); lamp(b, 1.1, PL + 2.2, d / 2);
      return { S: S, w: w, d: d, h: top, sign: fascia(b, S, 0, PL + 3.62, 4.8, 0.58, d / 2), fc: 0 }; },
    // Contact: a small post office with a pitched roof, gable to the front
    'contact': function (b) { var S = style(0xF4EFE6, RED, RED, RED), w = 6.4, d = 5.4, y;
      y = body(b, { w: w, d: d, st: [3.9], front: [[[-1.5, 1.2, 'd'], [1.4, 2.0, 't']]], side: [evenWins(d - 2 * TH, 1, 1.2)], back: [evenWins(w, 2, 1.1)] }, S);
      b.push([0, 0, 0], [0, PI / 2, 0]); gableRoof(b, d, w, y, 2.0, S, 0.45); b.pop(); lamp(b, -2.6, PL + 2.3, d / 2);
      return { S: S, w: w, d: d, h: y + 2.2, sign: fascia(b, S, 0, PL + 3.25, 4.4, 0.6, d / 2), fc: 0 }; }
  };
  RB.ids = Object.keys(DEF);
  /* zb: how far the body sits behind the site centre (the forecourt takes the front) */
  RB.make = function (id, zb) {
    mats(); var b = new K.Bag(), def = DEF[id]; if (!def) return null; zb = zb == null ? 2.4 : zb;
    b.push([0, 0, -zb]); var r = def(b); b.pop();
    var fc = r.fc == null ? 5.6 : r.fc, cx = r.cx || 0; if (fc > 0) forecourt(b, r.w + 4.4, r.d / 2 - zb, fc, -r.d / 2 - zb - 1.0);
    var g = b.build(); g.children.forEach(function (m) { m.userData.rb = m.userData.mat; m.castShadow = m.userData.mat !== 'glow' && m.userData.mat !== 'pave'; m.receiveShadow = true; }); g.name = 'building-' + id;
    var solids = [], n = Math.max(1, Math.round(r.w / r.d)), i; for (i = 0; i < n; i++) solids.push([cx - r.w / 2 + r.w * (i + 0.5) / n, -zb, r.d / 2 + 0.35]);
    r.sign.z -= zb; return { group: g, w: r.w, d: r.d, h: r.h, sign: r.sign, solids: solids, front: r.d / 2 - zb, fc: fc };
  };
  /* textured surfaces, once the realism pass has its textures: plaster walls, tiled roofs, paving */
  RB.build = function (D) {
    var RT = MC.RT, M = K.M; if (!RT || !M.wall) return;
    var wm = RT.tri('plaster', { vertexColors: true, scale: 0.42, roughness: 0.9, env: 0.6, gain: 1.22, key: 'bw' }), rm = RT.tri('roof', { vertexColors: true, scale: 0.5, roughness: 0.82, env: 0.6, key: 'br' });
    var pm = RT.tri('paving', { vertexColors: false, color: 0xd9cfbb, scale: 0.36, roughness: 0.95, env: 0.5, key: 'bp' }); pm.polygonOffset = true; pm.polygonOffsetFactor = -1; pm.polygonOffsetUnits = -1;
    D.scene.traverse(function (o) { if (!o.isMesh) return; if (o.material === M.wall) o.material = wm; else if (o.material === M.roof) o.material = rm; else if (o.material === M.pave) o.material = pm; });
  };
})();
