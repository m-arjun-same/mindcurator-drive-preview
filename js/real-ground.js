/* Mind Curator Studio — drive: ground, road and water surfaces (own procedural code, three.js 0.182).
   Runs after the island is built. The terrain keeps its shape; each vertex gets a splat weight (grass, dry grass, sand /
   soil, rock) worked out from biome, slope, height and distance to the road, and the material blends four tiled surface
   sets by those weights at two scales, with detail normals. The road gets an asphalt set, the water reflects the sky. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var RG = MC.RG = {};
  function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ss(a, b, v) { var t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t); }

  /* ---------- terrain ---------- */
  var GV0 = 'attribute vec4 aSplat; attribute float aShade; varying vec4 vSplat; varying float vShade; varying vec3 vGP; varying vec3 vGN;\n',
    GV1 = '#include <begin_vertex>\n vSplat = aSplat; vShade = aShade; vGP = position; vGN = normal;\n',
    GF0 = 'uniform sampler2D gA0; uniform sampler2D gA1; uniform sampler2D gA2; uniform sampler2D gA3; uniform sampler2D gN0; uniform sampler2D gN2; uniform sampler2D gN3; uniform sampler2D gNz; varying vec4 vSplat; varying float vShade; varying vec3 vGP; varying vec3 vGN;\n' +
      'vec4 gW; vec2 gUV; float gFar;\n',
    GF1 = ' gUV = vGP.xz; float nA = texture2D(gNz, gUV * 0.017).r, nB = texture2D(gNz, gUV * 0.071).g, nC = texture2D(gNz, gUV * 0.31).b;\n' +
      ' gW = vSplat; gW.x *= 0.55 + nB * 0.9; gW.y *= 0.55 + (1.0 - nB) * 0.9; gW.z *= 0.7 + nC * 0.6; gW.w *= 0.6 + nA * 0.8; gW = gW * gW; gW /= max(gW.x + gW.y + gW.z + gW.w, 1e-4);\n' +
      ' gFar = smoothstep(18.0, 90.0, length(vViewPosition));\n' +
      ' vec3 a0 = mix(texture2D(gA0, gUV * 0.43).rgb, texture2D(gA0, gUV * 0.083 + 0.37).rgb, 0.35 + 0.45 * gFar);\n' +
      ' vec3 a1 = mix(texture2D(gA1, gUV * 0.39).rgb, texture2D(gA1, gUV * 0.079 + 0.21).rgb, 0.35 + 0.45 * gFar);\n' +
      ' vec3 a2 = mix(texture2D(gA2, gUV * 0.31).rgb, texture2D(gA2, gUV * 0.067 + 0.53).rgb, 0.35 + 0.45 * gFar);\n' +
      ' vec3 a3 = mix(texture2D(gA3, gUV * 0.23).rgb, texture2D(gA3, gUV * 0.047 + 0.11).rgb, 0.4 + 0.4 * gFar);\n' +
      ' vec3 tint = vColor.rgb; vec3 alb = a0 * gW.x + a1 * gW.y + a2 * tint * gW.z + a3 * tint * gW.w;\n' +
      ' alb *= (0.8 + 0.42 * nA) * (0.9 + 0.2 * texture2D(gNz, gUV * 0.0041 + 0.4).g) * vShade; diffuseColor.rgb = alb;\n',
    GF2 = '#include <normal_fragment_maps>\n { vec3 d0 = texture2D(gN0, gUV * 0.43).xyz * 2.0 - 1.0, d2 = texture2D(gN2, gUV * 0.31).xyz * 2.0 - 1.0, d3 = texture2D(gN3, gUV * 0.23).xyz * 2.0 - 1.0, d3b = texture2D(gN3, gUV * 0.047 + 0.11).xyz * 2.0 - 1.0;\n' +
      '  vec2 dn = d0.xy * (gW.x + gW.y) * 0.9 + d2.xy * gW.z * 0.7 + (d3.xy * 1.3 + d3b.xy * 0.9) * gW.w; dn *= 1.0 - gFar * 0.7; vec3 wn = normalize(normalize(vGN) + vec3(dn.x, 0.0, dn.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }\n';
  RG.terrainMaterial = function () {
    var RTx = MC.RT, g = RTx.set('grass'), dg = RTx.set('drygrass'), sa = RTx.set('sand'), ro = RTx.set('rock'), nz = RTx.set('noise');
    var m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.55 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.gA0 = { value: g.map }; sh.uniforms.gA1 = { value: dg.map }; sh.uniforms.gA2 = { value: sa.map }; sh.uniforms.gA3 = { value: ro.map };
      sh.uniforms.gN0 = { value: g.normalMap }; sh.uniforms.gN2 = { value: sa.normalMap }; sh.uniforms.gN3 = { value: ro.normalMap }; sh.uniforms.gNz = { value: nz.map };
      sh.vertexShader = GV0 + sh.vertexShader.replace('#include <begin_vertex>', GV1);
      sh.fragmentShader = GF0 + sh.fragmentShader.replace('#include <color_fragment>', GF1).replace('#include <normal_fragment_maps>', GF2);
    };
    m.customProgramCacheKey = function () { return 'realground'; }; return m;
  };
  /* weights for one ground point. Returns [grass, dry, sand, rock, tintR, tintG, tintB, grassDensity] */
  var _o = new Float32Array(8);
  RG.splatAt = function (D, x, z, h, ny, rd) {
    var k = (x + 170) / 340, n1 = K.fbm(x * 0.09 + 3, z * 0.09, 3), n2 = K.fbm(x * 0.031 + 11, z * 0.031 - 4, 3), slope = 1 - ny;
    var plain = c01((k - 0.36) * 2.1 + (n1 - 0.5) * 0.5), desert = c01((k - 0.7) * 3 + (n1 - 0.5) * 0.4);
    var rock = c01((slope - 0.085) * 4.2) + (h > 9 ? c01((h - 9) / 3.5) * 0.6 : 0); rock = c01(rock);
    var beach = 1 - ss(0.12, 0.7, h), bare = ss(0.62, 0.8, n2) * 0.55 * (1 - desert), shoulder = rd == null ? 0 : ss(6.6, 4.3, rd);
    var sand = c01(Math.max(beach, desert, bare * 0.8, shoulder * 0.85)), veg = (1 - sand) * (1 - rock * 0.92), grass = veg * (1 - plain), dry = veg * plain;
    rock *= 1 - beach; var tr = 1, tg = 1, tb = 1;
    if (desert > 0 && beach < 0.5) { var q = desert * (1 - beach); tr = 1 - 0.06 * q; tg = 1 - 0.36 * q; tb = 1 - 0.52 * q; }           // red earth
    if (shoulder > 0 || bare > 0) { var s2 = c01(Math.max(shoulder, bare)) * (1 - desert) * (1 - beach); tr *= 1 - 0.3 * s2; tg *= 1 - 0.38 * s2; tb *= 1 - 0.48 * s2; } // packed soil
    if (h < D.WATER_Y) { var u = c01((D.WATER_Y - h) / 1.6); tr *= 1 - 0.3 * u; tg *= 1 - 0.14 * u; tb *= 1 - 0.1 * u; }
    _o[0] = grass; _o[1] = dry; _o[2] = sand; _o[3] = rock; _o[4] = tr; _o[5] = tg; _o[6] = tb; _o[7] = c01(veg * (1 - desert * 1.4) * (0.35 + 0.65 * ss(0.3, 0.55, n1 * 0.5 + n2 * 0.5 + 0.12)) * (1 - shoulder)); return _o;
  };
  RG.terrain = function (D, meshes, shadeFn) {
    var mat = RG.terrainMaterial(); RG.groundMat = mat;
    meshes.forEach(function (m) {
      var g = m.geometry, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, sp = new Float32Array(p.count * 4), sh = new Float32Array(p.count);
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), o = RG.splatAt(D, x, z, p.getY(i), n.getY(i), D.roadDistAt(x, z)); sp[i * 4] = o[0]; sp[i * 4 + 1] = o[1]; sp[i * 4 + 2] = o[2]; sp[i * 4 + 3] = o[3]; c.setXYZ(i, o[4], o[5], o[6]); sh[i] = shadeFn ? shadeFn(x, z) : 1; }
      g.setAttribute('aSplat', new T.BufferAttribute(sp, 4)); g.setAttribute('aShade', new T.BufferAttribute(sh, 1)); c.needsUpdate = true; m.material = mat;
    });
    return mat;
  };

  /* ---------- road, shoulder, paving ---------- */
  var RF0 = 'uniform sampler2D gNz; varying vec3 vRP;\n', RV0 = 'varying vec3 vRP;\n', RV1 = '#include <begin_vertex>\n vRP = (modelMatrix * vec4(position, 1.0)).xyz;\n',
    RF1 = '#include <map_fragment>\n { float s1 = texture2D(gNz, vRP.xz * 0.013).r, s2 = texture2D(gNz, vRP.xz * 0.06).g; diffuseColor.rgb *= (0.78 + 0.34 * s1) * (0.9 + 0.2 * s2); }\n';
  function stain(m) { m.onBeforeCompile = function (sh) { sh.uniforms.gNz = { value: MC.RT.set('noise').map }; sh.vertexShader = RV0 + sh.vertexShader.replace('#include <begin_vertex>', RV1); sh.fragmentShader = RF0 + sh.fragmentShader.replace('#include <map_fragment>', RF1); }; m.customProgramCacheKey = function () { return 'stain'; }; return m; }
  function offs(m, src) { m.polygonOffset = true; m.polygonOffsetFactor = src ? src.polygonOffsetFactor : -1; m.polygonOffsetUnits = src ? src.polygonOffsetUnits : -1; return m; }
  RG.roadMaterial = function (src) { var a = MC.RT.set('asphalt'); return offs(stain(new T.MeshStandardMaterial({ map: a.map, normalMap: a.normalMap, roughnessMap: a.roughnessMap, roughness: 1, metalness: 0, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 0.6 })), src); };
  /* a tiled set on a strip or a disc: u, v scaled; colour tints the set */
  RG.surfaceMaterial = function (name, color, rep, src) {
    var s = MC.RT.set(name), map = s.map.clone(), nm = s.normalMap.clone(), rm = s.roughnessMap.clone(); [map, nm, rm].forEach(function (t) { t.repeat.set(rep[0], rep[1]); t.needsUpdate = true; });
    return offs(stain(new T.MeshStandardMaterial({ map: map, normalMap: nm, roughnessMap: rm, color: color, roughness: 1, metalness: 0, envMapIntensity: 0.5 })), src);
  };

  /* ---------- water ---------- */
  var WV = '#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  RG.waterMaterial = function (D, hTex, rect) {
    var WF = '#include <common>\n#include <fog_pars_fragment>\n' + MC.RS.GLSL + 'uniform vec3 uDeep; uniform vec3 uShallow; uniform sampler2D uH; uniform vec4 uRect; uniform vec2 uHR; varying vec3 vW;\n' +
      'vec2 wav(vec2 p, float t){ vec2 g = vec2(0.0); g += vec2(cos(p.x*0.31 + t*0.8 + sin(p.y*0.19)), cos(p.y*0.37 - t*0.62 + sin(p.x*0.16))) * 0.06;\n' +
      ' g += vec2(cos(p.x*1.17 - t*1.5 + p.y*0.55), cos(p.y*1.03 + t*1.2 - p.x*0.46)) * 0.035; g += (texture2D(uSkyN, p * 0.05 + t * vec2(0.012, 0.007)).gb - 0.5) * 0.16 + (texture2D(uSkyN, p * 0.19 - t * vec2(0.02, 0.013)).bg - 0.5) * 0.09; return g; }\n' +
      'void main(){ vec2 uv = (vW.xz - uRect.xy) / uRect.zw; float inside = step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);\n' +
      ' float h = mix(-2.4, texture2D(uH, uv).r * uHR.x + uHR.y, inside); float wd = max(-0.4 - h, 0.0); float dep = clamp(wd / 1.9, 0.0, 1.0); float t = uSkyT; vec2 g = wav(vW.xz, t);\n' +
      ' float dist = length(cameraPosition - vW); g *= 1.0 / (1.0 + dist * 0.006); vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); vec3 v = normalize(cameraPosition - vW);\n' +
      ' float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0); vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.02; vec3 refl = skColor(normalize(r), 0.0);\n' +
      ' vec3 sc = skSunCol(); float sp = pow(max(dot(normalize(r), uSunD), 0.0), 380.0); refl += sc * sp * 9.0 * uSkyK.x;\n' +
      ' vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 1.0, dep)) * (0.35 + 0.65 * max(uSunD.y, 0.0)) * uSkyK.x * 1.6; vec3 col = mix(body, refl, fr);\n' +
      ' float shore = 1.0 - clamp(wd / 0.5, 0.0, 1.0); float fn = texture2D(uSkyN, vW.xz * 0.23 + t * vec2(0.03, 0.017)).b; float band = sin(t * 1.1 + wd * 9.0 + fn * 5.0) * 0.5 + 0.5;\n' +
      ' float foam = smoothstep(0.55, 0.98, shore + (fn - 0.5) * 0.45) * 0.85 + smoothstep(0.1, 0.6, shore) * band * smoothstep(0.42, 0.7, fn) * 0.55; col = mix(col, vec3(0.9, 0.93, 0.95) * uSkyK.x * 1.5, clamp(foam, 0.0, 1.0) * inside);\n' +
      ' gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';
    var u = T.UniformsUtils.merge([T.UniformsLib.fog, { uDeep: { value: new T.Color(0x0c3d52) }, uShallow: { value: new T.Color(0x3f9b96) }, uRect: { value: rect }, uHR: { value: new T.Vector2(8, -4) }, uT: { value: 0 } }]);
    var su = MC.RS.uniforms(); for (var k in su) u[k] = su[k]; u.uH = { value: hTex };
    return new T.ShaderMaterial({ uniforms: u, vertexShader: WV, fragmentShader: WF, fog: true });
  };
})();
