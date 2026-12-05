/* Mind Curator Studio — drive: sky, sun and air (own procedural code, three.js 0.182).
   A single-scattering atmosphere (Rayleigh + Mie along the view ray, sun colour through its own air path), a sun disc,
   and a drifting cloud layer from tiled noise, lit from the sun side. The same GLSL function is shared with the water so
   the reflection is the sky that is drawn. MC.RS.build(stage) swaps the dome, relights the scene and bakes the env map. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var RS = MC.RS = {};

  RS.GLSL =
    'uniform vec3 uSunD; uniform float uSkyT; uniform sampler2D uSkyN; uniform vec4 uCloud; uniform vec3 uSkyK;\n' + // uCloud: cover, softness, speed, amount · uSkyK: exposure, sun disc gain, turbidity
    'const vec3 SK_BR = vec3(5.8e-6, 13.5e-6, 33.1e-6);\n' +
    'float skAir(float y){ y = clamp(y, 0.0, 1.0); return 1.0 / (y + 0.15 * pow(93.885 - degrees(acos(y)), -1.253)); }\n' +
    'vec3 skSunCol(){ float am = skAir(uSunD.y); float bm = 4.0e-6 * uSkyK.z; return exp(-(SK_BR * 8400.0 * am + bm * 1250.0 * am)); }\n' +
    'vec3 skAtmo(vec3 d){ float mu = dot(d, uSunD); float am = skAir(d.y * 0.96 + 0.04); float bm = 4.0e-6 * uSkyK.z; vec3 tr = SK_BR * 8400.0 * am; float tm = bm * 1250.0 * am;\n' +
    ' vec3 ext = exp(-(tr + tm)); float pr = 0.0596831 * (1.0 + mu * mu); float g = 0.78; float pm = 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);\n' +
    ' vec3 sun = skSunCol() * 21.0; vec3 L = sun * (SK_BR * pr + bm * pm) / (SK_BR + bm) * (1.0 - ext);\n' +
    ' L += sun * vec3(0.012, 0.016, 0.022) * (1.0 - ext) ; L = mix(L, vec3(dot(L, vec3(0.3, 0.5, 0.2))), 0.12 * (1.0 - clamp(d.y * 3.0, 0.0, 1.0)));\n' +
    ' L = max(mix(vec3(dot(L, vec3(0.3, 0.5, 0.2))), L, 1.32), 0.0); L.b *= 1.06; return L * uSkyK.x; }\n' +
    'vec4 skCloud(vec3 d){ if (d.y < 0.015 || uCloud.w <= 0.0) return vec4(0.0); vec2 p = d.xz / (d.y + 0.16); vec2 uv = p * 0.03 + uSkyT * uCloud.z * vec2(0.0021, 0.0009);\n' +
    ' float n = texture2D(uSkyN, uv).r * 0.6 + texture2D(uSkyN, uv * 2.9 + uSkyT * uCloud.z * 0.0011).g * 0.26 + texture2D(uSkyN, uv * 8.3).b * 0.14;\n' +
    ' vec2 so = normalize(uSunD.xz - d.xz * (uSunD.y / max(d.y, 0.05)) + 1e-4) * 0.02; float n2 = texture2D(uSkyN, uv + so).r * 0.56 + texture2D(uSkyN, (uv + so) * 2.9 + uSkyT * uCloud.z * 0.0011).g * 0.3 + 0.07;\n' +
    ' float a = smoothstep(uCloud.x, uCloud.x + uCloud.y, n) * smoothstep(0.015, 0.2, d.y) * uCloud.w; float lit = clamp((n - n2) * 9.0 + 0.7, 0.0, 1.0); float thick = smoothstep(uCloud.x, uCloud.x + 0.42, n);\n' +
    ' vec3 sc = skSunCol(); vec3 base = mix(vec3(0.6, 0.67, 0.8) * (0.55 + 0.45 * sc.b), vec3(1.0, 0.985, 0.96) * mix(vec3(1.0), sc, 0.6) * 1.5, lit * (1.0 - thick * 0.3));\n' +
    ' float mu = max(dot(d, uSunD), 0.0); base += sc * pow(mu, 12.0) * 0.5 * (1.0 - thick * 0.6); return vec4(base * uSkyK.x * 0.9, a); }\n' +
    'vec3 skColor(vec3 d, float disc){ vec3 c = skAtmo(d); float mu = dot(d, uSunD); c += skSunCol() * (smoothstep(0.99988, 0.99996, mu) * 60.0 + pow(max(mu, 0.0), 2600.0) * 3.0) * disc * uSkyK.y * step(0.0, d.y + 0.02);\n' +
    ' vec4 cl = skCloud(d); c = mix(c, cl.rgb, cl.a); return c; }\n';

  /* the same atmosphere in JS, for fog and light colours (linear rgb) */
  function air(y) { y = Math.max(0, Math.min(1, y)); return 1 / (y + 0.15 * Math.pow(93.885 - Math.acos(y) * 57.29578, -1.253)); }
  var BR = [5.8e-6, 13.5e-6, 33.1e-6];
  RS.sunColor = function (sd, turb) { var am = air(sd.y), bm = 4e-6 * turb; return BR.map(function (b) { return Math.exp(-(b * 8400 * am + bm * 1250 * am)); }); };
  RS.atmo = function (d, sd, turb, expo) {
    var mu = d.x * sd.x + d.y * sd.y + d.z * sd.z, am = air(d.y * 0.96 + 0.04), bm = 4e-6 * turb, sc = RS.sunColor(sd, turb), pr = 0.0596831 * (1 + mu * mu), g = 0.78, pm = 0.0795775 * (1 - g * g) / Math.pow(1 + g * g - 2 * g * mu, 1.5), amb = [0.012, 0.016, 0.022], out = [0, 0, 0];
    for (var i = 0; i < 3; i++) { var ext = Math.exp(-(BR[i] * 8400 * am + bm * 1250 * am)), sun = sc[i] * 21; out[i] = (sun * (BR[i] * pr + bm * pm) / (BR[i] + bm) * (1 - ext) + sun * amb[i] * (1 - ext)) * expo; }
    return out;
  };

  var SV = 'varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }';
  var SF = RS.GLSL + 'uniform float uDisc; varying vec3 vD;\nvoid main(){ vec3 d = normalize(vD); vec3 c = skColor(d, uDisc); if (d.y < 0.0) c = mix(c, skAtmo(vec3(d.x, 0.0, d.z)) * 0.8, clamp(-d.y * 6.0, 0.0, 1.0));\n gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

  RS.uniforms = function () { return { uSunD: RS.u.uSunD, uSkyT: RS.u.uSkyT, uSkyN: RS.u.uSkyN, uCloud: RS.u.uCloud, uSkyK: RS.u.uSkyK }; };

  RS.build = function (D, opt) {
    opt = opt || {}; var scene = D.scene, renderer = D.renderer, sd = D.sunDir.clone().normalize(), turb = opt.turbidity == null ? 1.9 : opt.turbidity, expo = opt.exposure == null ? 0.62 : opt.exposure;
    RS.u = { uSunD: { value: sd }, uSkyT: { value: 0 }, uSkyN: { value: MC.RT.set('noise').map }, uCloud: { value: new T.Vector4(opt.cover == null ? 0.49 : opt.cover, 0.08, 1, opt.clouds === false ? 0 : 1) }, uSkyK: { value: new T.Vector3(expo, 1, turb) }, uDisc: { value: 1 } };
    var mat = new T.ShaderMaterial({ uniforms: RS.u, vertexShader: SV, fragmentShader: SF, side: T.BackSide, depthWrite: false, depthTest: true, fog: false });
    var dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), mat); dome.scale.setScalar(1400); dome.renderOrder = -1000; dome.frustumCulled = false; RS.dome = dome; RS.mat = mat;
    // swap the old gradient dome and the old cloud blobs out
    var old = []; scene.traverse(function (o) { if (o.isMesh && o.material && o.material.uniforms && o.material.uniforms.uTop) old.push(o); if (o.isInstancedMesh && o.material && o.material.isMeshLambertMaterial && o.material.emissive && o.material.emissive.getHex() === 0x9fb0c0) old.push(o); });
    scene.traverse(function (o) { if (o.isInstancedMesh && o.material && o.material.isMeshBasicMaterial && o.material.fog === false) old.push(o); }); old.forEach(function (o) { o.visible = false; }); RS.old = old; scene.add(dome);
    // light: sun colour from the air it crosses; sky fill from the atmosphere overhead; ground bounce warm
    var sc = RS.sunColor(sd, turb), mx = Math.max(sc[0], sc[1], sc[2]); D.sun.color.setRGB(sc[0] / mx, sc[1] / mx, sc[2] / mx); D.sun.intensity = opt.sun == null ? 3.3 : opt.sun;
    var up = RS.atmo(new T.Vector3(0.2, 0.9, 0.1).normalize(), sd, turb, expo), hz = RS.atmo(new T.Vector3(-sd.x, 0.04, -sd.z).normalize(), sd, turb, expo), hz2 = RS.atmo(new T.Vector3(sd.z, 0.05, -sd.x).normalize(), sd, turb, expo);
    var fogc = new T.Color().setRGB((hz[0] + hz2[0]) / 2, (hz[1] + hz2[1]) / 2, (hz[2] + hz2[2]) / 2); RS.fogColor = fogc; RS.zenith = new T.Color().setRGB(up[0], up[1], up[2]);
    scene.fog = new T.FogExp2(fogc.getHex(T.LinearSRGBColorSpace), opt.fog == null ? 0.00135 : opt.fog); scene.fog.color.copy(fogc); if (scene.background && scene.background.isColor) scene.background.copy(fogc);
    scene.traverse(function (o) { if (o.isHemisphereLight) { o.color.copy(RS.zenith).lerp(fogc, 0.45); var l = Math.max(o.color.r, o.color.g, o.color.b); o.color.multiplyScalar(1 / l); o.groundColor.set(0x6b5a40); o.intensity = D.q.env ? (opt.hemi == null ? 0.38 : opt.hemi) : 1.3; RS.hemi = o; } });
    // environment map: the same sky (dim sun disc, the light does that job) over a ground-coloured floor
    if (D.q.env) {
      var es = new T.Scene(), em = mat.clone(); em.uniforms = T.UniformsUtils.clone(RS.u); em.uniforms.uSkyN.value = RS.u.uSkyN.value; em.uniforms.uDisc.value = 0.12; em.toneMapped = false; em.depthTest = false;
      em.fragmentShader = SF.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); var ed = new T.Mesh(dome.geometry, em); ed.scale.setScalar(50); es.add(ed);
      var fl = new T.Mesh(new T.CircleGeometry(49, 24), new T.MeshBasicMaterial({ color: new T.Color(opt.ground == null ? 0x4f5a34 : opt.ground).multiplyScalar(0.55) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.6; es.add(fl);
      var pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(es, 0.015); pm.dispose(); em.dispose(); fl.geometry.dispose(); fl.material.dispose();
      if (scene.environment && scene.environment.dispose) scene.environment.dispose(); scene.environment = rt.texture; scene.environmentIntensity = opt.env == null ? 0.85 : opt.env; RS.env = rt.texture;
    }
    D.tick.push(function (time) { RS.u.uSkyT.value = time; dome.position.copy(D.camera.position); });
    return RS;
  };
})();
