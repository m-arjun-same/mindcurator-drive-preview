/* Mind Curator Studio — drive: the realism pass. Runs once at the end of the island build and swaps the toy surfaces for
   real ones: physical sky and light, splatted ground, asphalt, sky-reflecting water, real trees and grass, surfaced
   buildings, and the graded image with ambient occlusion and bloom. The lite (software) path is left alone. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC = window.MC || {}, K = MC.K; if (!T || !K) return;
  var Real = MC.Real = { on: false };
  Real.corner = function (D) {
    var cs = D.cornerSpot; if (!cs) return; var x = cs.x, z = cs.z, th = Math.atan2(cs.dx, cs.dz) - Math.PI / 4, c = Math.cos(th), sn = Math.sin(th), y = -1e9, i, j;
    function w(lx, lz) { return [x + lx * c + lz * sn, z - lx * sn + lz * c]; }
    for (i = 0; i <= 3; i++) for (j = 0; j <= 3; j++) { var p = w(-i * 6, -j * 6); y = Math.max(y, D.heightAt(p[0], p[1])); }
    var b = MC.Corner.build({ tier: D.q.tier, renderer: D.renderer }), g = b.group; g.position.set(x, y + 0.05, z); g.rotation.y = th;
    var skirt = new THREE.Mesh(new THREE.BoxGeometry(18.6, 8, 18.6), MC.RT.tri('concrete', { vertexColors: false, color: 0x8a8782, scale: 0.4 })); skirt.position.set(-9, -4.02, -9); skirt.receiveShadow = true; g.add(skirt);
    g.traverse(function (o) { if (o.isMesh && !o.isSkinnedMesh) { o.castShadow = D.q.shadows !== false; } });
    D.scene.add(g); (b.colliders || []).forEach(function (cc) { var p = w(cc.x, cc.z); D.colliders.push({ x: p[0], z: p[1], r: cc.r }); });
    Real.cornerB = b; Real.cornerAt = [x, y, z, th];
  };
  Real.town = function (D) {
    var pts = D.cross, n = pts.length, from = -1, to = -1, i, P = D.places || [], sp = [];
    for (i = 0; i < n; i++) if (Math.abs(pts[i].x) < 72) { if (from < 0) from = i; to = i; }
    if (from < 0) return;
    (D.spurs || []).forEach(function (s) { s.forEach(function (p) { sp.push(p); }); });
    function skip(x, z) { var k; for (k = 0; k < P.length; k++) if (Math.hypot(x - P[k].sx, z - P[k].sz) < P[k].sr + 4) return true; for (k = 0; k < sp.length; k++) if (Math.hypot(x - sp[k].x, z - sp[k].z) < 7) return true; return false; }
    MC.Town.init({ renderer: D.renderer, tier: D.q.tier });
    var mid = Math.round((from + to) / 2) - from;
    var t = MC.Town.along({ pts: pts, from: from, to: to, heightAt: D.heightAt, roadHalfWidth: 3.4, sidewalk: 3.2, sides: [-1, 1], density: 0.85, seed: 11, tier: D.q.tier, crossings: [6, mid, to - from - 6], skip: skip, lines: false, chunk: 400 });
    D.scene.add(t.group); (t.colliders || []).forEach(function (c) { D.colliders.push({ x: c.x, z: c.z, r: c.r }); });
    D.tick.push(function (time) { t.update(time); });
    // clear the old planting out of the town strip
    var L = D.vegLists || {}, cut = 3.4 + 3.2 + 14;
    function inTown(x, z) { for (var k = from; k <= to; k += 2) if (Math.hypot(x - pts[k].x, z - pts[k].z) < cut) return true; return false; }
    Object.keys(L).forEach(function (kd) { L[kd] = L[kd].filter(function (it) { return !inTown(it[0], it[2]); }); });
    Real.townB = t; Real.townCut = inTown;
  };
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
    if (MC.Town && !/[?&]town=0/.test(location.search)) { try { Real.town(D); } catch (e) { console.warn('town', e); } lap('town'); }
    if (MC.RV) { MC.RV.build(D); lap('veg'); }
    if (MC.RB) { MC.RB.build(D); lap('built'); }
    if (MC.RP) { MC.RP.build(D); lap('post'); }
    // the corner-screen building behind the showroom ring: placed on the first tick, when the places are laid out
    if (MC.Corner && !/[?&]corner=0/.test(location.search)) { var placed = false; D.tick.push(function (time, dt) { if (!placed) { placed = true; try { Real.corner(D); } catch (e) { console.warn('corner', e); } } if (Real.cornerB) Real.cornerB.update(time, (dt || 16) / 1000); }); }
    D.feat = function (name, on) { var n = 0; D.scene.traverse(function (o) { var f = o.userData.feat || (o.userData.water ? 'water' : o === (MC.RV && MC.RV.grassMesh) ? 'grass' : Real.townB && o === Real.townB.group ? 'town' : Real.cornerB && o === Real.cornerB.group ? 'corner' : ''); if (f === name) { o.visible = on; n++; } }); return n; };
    // runtime quality: thin the grass, drop leaf shadows, cull far tree chunks
    var gm = MC.RV && MC.RV.grassMesh, gfull = gm ? gm.geometry.index.count : 0, trees = [];
    D.scene.traverse(function (o) { if (o.userData.feat === 'leaves' || o.userData.feat === 'wood') { if (!o.boundingSphere) o.computeBoundingSphere(); trees.push(o); } });
    D.qHooks = D.qHooks || []; D.qHooks.push(function (q) {
      if (gm) { gm.visible = q.grassK > 0; gm.geometry.setDrawRange(0, Math.floor(gfull * q.grassK / 9) * 9); }
      trees.forEach(function (o) { if (o.userData.feat === 'leaves' && !o.userData.far) o.castShadow = q.shadows && q.leafShadow; });
    });
    var tk = 0; D.tick.push(function () { if (tk++ % 6) return; var c = D.camera.position, far = D.q.far || 220; var near = D.q.tier > 1 ? 85 : 55; for (var i = 0; i < trees.length; i++) { var o = trees[i]; if (o.userData.far) continue; var b = o.boundingSphere, d = Math.hypot(b.center.x - c.x, b.center.z - c.z) - b.radius, on = d < far, l = o.userData.lod; if (l) { var nr = d < near; o.visible = on && nr; l.visible = on && !nr; } else o.visible = on; } });
    RT.freeFields(); D.realMs = Math.round(performance.now() - t0);
    return true;
  };
})();
