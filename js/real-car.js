/* Mind Curator Studio — vehicle materials (own code, three.js). Loaded after kit.js and before vehicles.js.
   Adds car-specific entries to MC.K.M. All textures are made here in code (small DataTextures, shared by every vehicle):
     flake   256px  white-noise normal map: metallic flake under the clearcoat
     peel    128px  low, tileable ripple for the clearcoat (orange peel)
     tread   128x256 normal map: lower half = tyre (sidewall | tread | sidewall), upper half flat
     wheelRM 128x256 R = ambient occlusion, G = roughness, B = metalness; bands in v:
             0..0.5 tyre, 0.5..0.667 bright metal, 0.667..0.833 painted steel, 0.833..1 dark matte
   In "lite" mode (K.M.paint is a MeshLambertMaterial) every entry is a plain MeshLambertMaterial instead. */
(function () {
  var T = window.THREE, MC = window.MC, K = MC && MC.K; if (!T || !K) return;
  var tex = null;

  function dataTex(d, w, h) {
    var t = new T.DataTexture(d, w, h, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  /* height field (w*h floats, wraps in x, optionally in y) → RGBA normal map */
  function normalFrom(hf, w, h, sx, sy, wrapY) {
    var d = new Uint8Array(w * h * 4), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var xl = (x + w - 1) % w, xr = (x + 1) % w, yd = wrapY ? (y + h - 1) % h : Math.max(0, y - 1), yu = wrapY ? (y + 1) % h : Math.min(h - 1, y + 1);
      var nx = -(hf[y * w + xr] - hf[y * w + xl]) * sx, ny = -(hf[yu * w + x] - hf[yd * w + x]) * sy, l = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * w + x) * 4;
      d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    return d;
  }
  function makeTextures() {
    if (tex) return tex; tex = {};
    var r = K.rnd(77), i, x, y, S = 256, d = new Uint8Array(S * S * 4);
    // flake: each texel a slightly tilted mirror; G of the same map doubles as a roughness multiplier
    for (i = 0; i < S * S; i++) { var a = r() * 6.283, t = r() * r() * 0.5, g = 0.8 + r() * 0.2; d[i * 4] = (Math.cos(a) * t * 0.5 + 0.5) * 255; d[i * 4 + 1] = (Math.sin(a) * t * 0.5 + 0.5) * 255; d[i * 4 + 2] = 255; d[i * 4 + 3] = g * 255; }
    tex.flake = dataTex(d, S, S);
    var dr = new Uint8Array(S * S * 4); for (i = 0; i < S * S; i++) { var q = d[i * 4 + 3]; dr[i * 4] = 255; dr[i * 4 + 1] = q; dr[i * 4 + 2] = 255; dr[i * 4 + 3] = 255; }
    tex.flakeR = dataTex(dr, S, S);
    // orange peel: a few whole-number sine waves, so it tiles
    var P = 128, hf = new Float32Array(P * P), w = [[3, 2, 0.4], [5, -4, 1.9], [2, 7, 4.1], [9, 5, 2.2], [-7, 8, 0.7], [11, -3, 5.0]];
    for (y = 0; y < P; y++) for (x = 0; x < P; x++) { var s = 0; for (i = 0; i < w.length; i++) s += Math.sin((x * w[i][0] + y * w[i][1]) / P * 6.2832 + w[i][2]) / (1 + i * 0.4); hf[y * P + x] = s; }
    tex.peel = dataTex(normalFrom(hf, P, P, 1.2, 1.2, true), P, P);
    // tyre: v 0..1 of the lower half runs bead → sidewall → shoulder → tread → shoulder → sidewall → bead; u is one tread pitch
    var W = 128, H = 256, TH = 128, th = new Float32Array(W * H), rm = new Uint8Array(W * H * 4);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var u = x / W, v = y / TH, hgt = 0, ao = 1, ro = 0.5, me = 1, k = (y * W + x) * 4;
      if (y < TH) {
        me = 0; ro = 0.92;
        if (v > 0.286 && v < 0.714) { // tread band
          var c = (v - 0.286) / 0.428, cc = Math.abs(c - 0.5) * 2, groove = 0, rib;
          rib = Math.min(Math.abs(c - 0.5), Math.abs(c - 0.27), Math.abs(c - 0.73)); if (rib < 0.035) groove = 1;                      // three grooves round the tyre
          var ph = (u + (c < 0.5 ? c : 1 - c) * 0.9) % 1; if (ph < 0) ph += 1; if (ph < 0.16 && cc > 0.08) groove = 1;                    // slanted cross cuts, mirrored each side
          var ph2 = (u * 2 + 0.3) % 1; if (cc > 0.78 && ph2 < 0.3) groove = 1;                                                           // shoulder notches
          hgt = groove ? 0 : 1; ao = groove ? 0.35 : 1; ro = groove ? 1 : 0.88;
        } else { // sidewall: two raised rings and a band of fine ribs
          var sw = v < 0.286 ? v / 0.286 : (1 - v) / 0.286; hgt = 0.5 + (Math.abs(sw - 0.78) < 0.03 ? 0.25 : 0) + (Math.abs(sw - 0.3) < 0.025 ? 0.25 : 0) + (sw > 0.45 && sw < 0.62 && (u * 4 % 1) < 0.5 ? 0.12 : 0);
        }
      } else { var bnd = (y - TH) / TH; if (bnd < 0.333) { me = 1; ro = 0.16; } else if (bnd < 0.667) { me = 0; ro = 0.36; } else { me = 0; ro = 0.7; } hgt = 0.5; }
      th[y * W + x] = hgt; rm[k] = ao * 255; rm[k + 1] = ro * 255; rm[k + 2] = me * 255; rm[k + 3] = 255;
    }
    // soften the height a little so the groove walls are slopes, not single-texel cliffs
    var th2 = new Float32Array(W * H); for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var yy0 = Math.max(0, y - 1), yy1 = Math.min(H - 1, y + 1); th2[y * W + x] = (th[y * W + x] * 2 + th[y * W + (x + 1) % W] + th[y * W + (x + W - 1) % W] + th[yy0 * W + x] + th[yy1 * W + x]) / 6; }
    var tn = normalFrom(th2, W, H, 2.2, 3.2, false); for (y = TH - 2; y < H; y++) for (x = 0; x < W; x++) { k = (y * W + x) * 4; tn[k] = 128; tn[k + 1] = 128; tn[k + 2] = 255; }
    tex.tread = dataTex(tn, W, H); tex.wheelRM = dataTex(rm, W, H);
    tex.tread.wrapT = tex.wheelRM.wrapT = T.ClampToEdgeWrapping;
    return tex;
  }
  K.carTextures = makeTextures;

  K.makeCarMaterials = function (renderer) {
    var M = K.M, lite = !!(M.paint && M.paint.isMeshLambertMaterial), keys = ['carpaint', 'chrome', 'interior', 'rubber', 'plastic', 'wheel'];
    if (lite) {
      keys.forEach(function (k) { M[k] = new T.MeshLambertMaterial({ vertexColors: true, side: k === 'wheel' ? T.DoubleSide : T.FrontSide }); });
      M.carglass = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false });
      M.lamp = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false });
      M.tyre = M.wheel; return M;
    }
    var t = makeTextures(), an = renderer && renderer.capabilities ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1; t.tread.anisotropy = t.wheelRM.anisotropy = an;
    M.carpaint = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25,
      normalMap: t.flake, normalScale: new T.Vector2(0.1, 0.1), roughnessMap: t.flakeR, clearcoatNormalMap: t.peel, clearcoatNormalScale: new T.Vector2(0.02, 0.02) });
    M.chrome = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 1, envMapIntensity: 1.25 });
    M.carglass = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.02, metalness: 0.35, transparent: true, opacity: 0.3, envMapIntensity: 2.6, depthWrite: false });
    M.lamp = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.4, envMapIntensity: 2, depthWrite: false });
    M.interior = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.2 });
    M.rubber = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.5 });
    M.plastic = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.8 });
    M.wheel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, roughnessMap: t.wheelRM, metalnessMap: t.wheelRM, aoMap: t.wheelRM, aoMapIntensity: 1, normalMap: t.tread, normalScale: new T.Vector2(1.6, 1.6), envMapIntensity: 1.1, side: T.DoubleSide });
    M.tyre = M.wheel;
    return M;
  };
})();
