/* Mind Curator Studio — drive: the realism pass. Runs once at the end of the island build and swaps the toy surfaces for
   real ones: physical sky and light, splatted ground, asphalt, sky-reflecting water, real trees and grass, surfaced
   buildings, and the graded image with ambient occlusion and bloom. The lite (software) path is left alone. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var Real = MC.Real = { on: false };
  Real.apply = function (D, mark) {
    if (D.q.lite || /[?&]real=0/.test(location.search)) return false;
    var RT = MC.RT, tier = D.q.tier, scene = D.scene, t0 = performance.now(); Real.on = true; Real.marks = [];
    function lap(n) { Real.marks.push(n + ':' + Math.round(performance.now() - t0)); }
    RT.size = tier > 1 ? 512 : 256; RT.aniso = Math.min(tier > 1 ? 8 : 4, D.renderer.capabilities.getMaxAnisotropy());
    // sky, sun, fog, environment
    if (D.setTod) { D.setTod(0.2); D.setTod = function () {}; D.night = 0; }
    MC.RS.build(D, {}); lap('sky');
    // ground
    var terr = [], roads = [], shoulders = [], paves = [], water = null;
    scene.traverse(function (o) { if (!o.isMesh) return; var u = o.userData; if (u.terrain) terr.push(o); else if (u.road) roads.push(o); else if (u.shoulder) shoulders.push(o); else if (u.pave) paves.push(o); else if (u.water) water = o; });
    if (MC.RV && !Real.shadeAt) Real.shadeAt = MC.RV.shadeGrid(D); MC.RG.terrain(D, terr, Real.shadeAt); lap('terrain');
    var rm = {}; roads.forEach(function (m) { var k = m.material.uuid; m.material = rm[k] || (rm[k] = MC.RG.roadMaterial(m.material)); });
    if (shoulders.length) { var sm = MC.RG.surfaceMaterial('soil', 0xd9cdb6, [1, 2.2], shoulders[0].material); shoulders.forEach(function (m) { m.material = sm; }); }
    if (D.paveMat) { var pm = RT.tri('paving', { vertexColors: false, color: 0xd6ccb8, scale: 0.36, roughness: 0.95, env: 0.5 }); pm.polygonOffset = true; pm.polygonOffsetFactor = D.paveMat.polygonOffsetFactor; pm.polygonOffsetUnits = D.paveMat.polygonOffsetUnits; scene.traverse(function (o) { if (o.isMesh && o.material === D.paveMat) o.material = pm; }); D.paveMat = Real.paveMat = pm; }
    lap('road');
    if (water && water.material.uniforms && water.material.uniforms.uH) { var old = water.material; water.material = MC.RG.waterMaterial(D, old.uniforms.uH.value, old.uniforms.uRect.value); old.dispose(); }
    lap('water');
    if (MC.RV) { MC.RV.build(D); lap('veg'); }
    if (MC.RB) { MC.RB.build(D); lap('built'); }
    if (MC.RP) { MC.RP.build(D); lap('post'); }
    RT.freeFields(); D.realMs = Math.round(performance.now() - t0);
    return true;
  };
})();
