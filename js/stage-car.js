/* Mind Curator Studio — drive: the car, the cameras and the one frame loop (own code).
   Reads input and intents from the store, simulates at a fixed step, writes back what the HUD needs.
   Nothing here touches the DOM; nothing in the DOM touches three.js. */
(function () {
  'use strict';
  var T = window.THREE, MC = window.MC, K = MC && MC.K, D = MC && MC.D, S = MC && MC.Store; if (!T || !K || !D) return;
  var PI = Math.PI, STEP = 1 / 120, QS = location.search, AUTO = /[?&]autodrive=1/.test(QS), DEBUG = /[?&]debug=1/.test(QS);
  var Drive = MC.Drive = { auto: AUTO, arrivals: [], frames: 0 };
  var car = null, carName = '', shadowBlob, lights = {}, R = 0.4, BASE = 2.6, HALFW = 0.8;
  var st = { x: 0, z: 0, y: 0, th: 0, vx: 0, vz: 0, fwd: 0, lat: 0, pitch: 0, roll: 0, lean: 0, dive: 0, bob: 0, bobV: 0, steer: 0, spin: 0, onRoad: true, slip: 0, braking: false, boost: 0, air: 0 };
  var cam = { mode: 'start', t: 0, yaw: 0, x: 0, y: 30, z: 0, lx: 0, ly: 0, lz: 0, fov: 55, orbit: 0, orbitT: 0, lookYaw: 0, lookPit: 0, shake: 0, sx: 0, sy: 0 };
  var c01 = D.c01, clock = 0, acc = 0, lastT = 0, running = false, inputLock = 0, ai = { wait: 0, done: false };
  function lerp(a, b, t) { return a + (b - a) * t; } function damp(a, b, k, dt) { return a + (b - a) * (1 - Math.exp(-k * dt)); }
  function angDiff(a, b) { var d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return d; }
  function ease(t) { t = c01(t); return t * t * (3 - 2 * t); }

  /* ---------- soft sprites (canvas-made) ---------- */
  function dot(inner, outer, mid) { var cv = document.createElement('canvas'); cv.width = cv.height = 64; var g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); if (mid) gr.addColorStop(0.3, mid); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); var t = new T.CanvasTexture(cv); return t; }
  var PV = 'attribute float aSize; attribute float aAlpha; varying float vA; uniform float uPx;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){ vA = aAlpha; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = aSize * uPx / max(0.1, -mvPosition.z);\n#include <fog_vertex>\n}';
  var PF = 'uniform sampler2D uMap; uniform vec3 uCol; varying float vA;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uCol, t.a * vA); if (gl_FragColor.a < 0.004) discard;\n#include <fog_fragment>\n}';
  var _o = new T.Object3D(), _aim = new T.Vector3();
  function points(n, map, col, add) {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSize', new T.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aAlpha', new T.BufferAttribute(new Float32Array(n), 1));
    var m = new T.ShaderMaterial({ uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uMap: { value: null }, uCol: { value: new T.Color(col) }, uPx: { value: 600 } }]), vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, fog: true, blending: add ? T.AdditiveBlending : T.NormalBlending });
    m.uniforms.uMap.value = map; var p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; D.scene.add(p); return p;
  }

  /* ---------- dust behind the tyres: a fixed pool, no allocation while driving ---------- */
  var DN = 90, dust, dLife = new Float32Array(DN), dVel = new Float32Array(DN * 3), dMax = new Float32Array(DN), dNext = 0, dEmit = 0, haloPts, pollen, birds, birdData = [], pools = null, beam = null;
  function puff(x, y, z, vx, vy, vz, life, size) { var i = dNext; dNext = (dNext + 1) % DN; var p = dust.geometry.attributes.position.array; p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; dVel[i * 3] = vx; dVel[i * 3 + 1] = vy; dVel[i * 3 + 2] = vz; dLife[i] = life; dMax[i] = life; dust.geometry.attributes.aSize.array[i] = size; }
  function dustStep(dt) {
    var g = dust.geometry, p = g.attributes.position.array, a = g.attributes.aAlpha.array, s = g.attributes.aSize.array, i;
    for (i = 0; i < DN; i++) { if (dLife[i] <= 0) { a[i] = 0; continue; } dLife[i] -= dt; var k = dLife[i] / dMax[i]; p[i * 3] += dVel[i * 3] * dt; p[i * 3 + 1] += dVel[i * 3 + 1] * dt; p[i * 3 + 2] += dVel[i * 3 + 2] * dt; dVel[i * 3 + 1] *= 0.97; s[i] += dt * 2.4; a[i] = Math.max(0, k) * 0.42 * Math.min(1, (1 - k) * 8); }
    g.attributes.position.needsUpdate = g.attributes.aAlpha.needsUpdate = g.attributes.aSize.needsUpdate = true;
  }
  function buildAir() {
    var soft = dot('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    dust = points(DN, soft, 0xd9c7a4, false);
    // lamp halos and landmark glows: additive points (the "bloom" on lights)
    var L = D.lampList || [], n = L.length; haloPts = points(n, soft, 0xffdf9a, true); var hp = haloPts.geometry.attributes, c = 0;
    L.forEach(function (l) { var ry = l[4] || 0; hp.position.array[c * 3] = l[0] + Math.cos(ry) * 0.8; hp.position.array[c * 3 + 1] = l[1] + 5.2; hp.position.array[c * 3 + 2] = l[2] - Math.sin(ry) * 0.8; hp.aSize.array[c] = 3.4; hp.aAlpha.array[c] = 0.55; c++; });
    // pools of lamp light on the ground: they come up with the dusk
    if (n) { pools = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: soft, color: 0xffc56a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), n); L.forEach(function (l, k) { var ry = l[4] || 0, x = l[0] + Math.cos(ry) * 0.8, z = l[2] - Math.sin(ry) * 0.8; _o.position.set(x, D.heightAt(x, z) + 0.12, z); _o.rotation.set(-PI / 2, 0, 0); _o.scale.set(11, 11, 1); _o.updateMatrix(); pools.setMatrixAt(k, _o.matrix); }); _o.rotation.set(0, 0, 0); _o.scale.set(1, 1, 1); pools.renderOrder = 2; pools.frustumCulled = false; D.scene.add(pools); }
    // pollen / leaves drifting around the camera (wrapped in a box that follows it)
    var PN = D.q.lite ? 0 : D.q.tier > 1 ? 140 : 70; if (PN) { pollen = points(PN, soft, 0xfff4cf, false); var pp = pollen.geometry.attributes, r = K.rnd(31); for (var i = 0; i < PN; i++) { pp.position.array[i * 3] = r() * 60; pp.position.array[i * 3 + 1] = r() * 14; pp.position.array[i * 3 + 2] = r() * 60; pp.aSize.array[i] = 0.12 + r() * 0.22; pp.aAlpha.array[i] = 0.35 + r() * 0.4; } pollen.userData.base = new Float32Array(pp.position.array); }
    // birds: small flocks circling over the island
    var bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.5, -0.2, 0, -0.25, -1.5, 0, -0.15, 0, 0, 0.5, 1.5, 0, -0.15, 0.2, 0, -0.25], 3)); bg.computeVertexNormals();
    var BN = D.q.lite ? 8 : 18; birds = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ color: 0x2b2a2a, side: T.DoubleSide }), BN); birds.frustumCulled = false; D.scene.add(birds); var rb = K.rnd(9);
    for (var b = 0; b < BN; b++) { var fl = b % 3; birdData.push({ cx: [-90, 40, 120][fl] + rb() * 20, cz: [-40, 60, -50][fl] + rb() * 20, r: 34 + rb() * 30, h: 30 + rb() * 16, sp: (0.1 + rb() * 0.06) * (fl % 2 ? -1 : 1), ph: rb() * 6.28, fp: rb() * 6 }); }
  }
  function airStep(t, dt) {
    dustStep(dt); var ng = D.night || 0;
    if (haloPts) haloPts.material.uniforms.uCol.value.setHex(0xffdf9a).multiplyScalar(0.1 + 0.9 * ng); if (pools) { pools.material.opacity = 0.5 * ng; pools.visible = ng > 0.02; }
    if (lights.hs) lights.hs.opacity = 0.3 + 0.5 * ng; if (beam) { beam.material.opacity = 0.34 * ng; beam.visible = ng > 0.02; }
    if (pollen) { var p = pollen.geometry.attributes.position.array, b = pollen.userData.base, n = b.length / 3, cx = D.camera.position.x, cy = D.camera.position.y, cz = D.camera.position.z; for (var i = 0; i < n; i++) { var x = b[i * 3] + t * 1.3 + Math.sin(t * 0.7 + i) * 0.6, y = b[i * 3 + 1] + Math.sin(t * 0.5 + i * 1.7) * 0.8, z = b[i * 3 + 2] + t * 0.5; p[i * 3] = cx - 30 + ((x - cx) % 60 + 60) % 60; p[i * 3 + 1] = cy - 5 + ((y - cy) % 14 + 14) % 14; p[i * 3 + 2] = cz - 30 + ((z - cz) % 60 + 60) % 60; } pollen.geometry.attributes.position.needsUpdate = true; }
    for (var k = 0; k < birdData.length; k++) { var d = birdData[k], a = d.ph + t * d.sp; _o.position.set(d.cx + Math.cos(a) * d.r, d.h + Math.sin(t * 0.6 + d.fp) * 2, d.cz + Math.sin(a) * d.r); _o.rotation.set(0, -a + (d.sp > 0 ? PI : 0), Math.sin(a) * 0.2); var fl = 0.55 + 0.45 * Math.sin(t * 7 + d.fp);
      _o.scale.set(0.9 * (0.55 + 0.45 * fl), 1, 0.9); _o.updateMatrix(); birds.setMatrixAt(k, _o.matrix); }
    birds.instanceMatrix.needsUpdate = true;
  }

  /* ---------- the vehicle ---------- */
  function disposeCar() { if (!car) return; D.scene.remove(car); var seen = []; car.traverse(function (o) { if (o.isMesh && seen.indexOf(o.geometry) < 0) { seen.push(o.geometry); o.geometry.dispose(); } }); car = null; }
  function buildCar(name) {
    disposeCar(); car = K.vehicles[name] ? K.vehicles[name]() : K.vehicles.van(); carName = name; car.rotation.order = 'YZX';
    car.traverse(function (o) { if (o.isMesh) { o.castShadow = o.userData.mat !== 'glow' && o.userData.mat !== 'glass' && o.userData.mat !== 'clear'; } });
    R = car.userData.R || 0.4; BASE = car.userData.base || 2.6;
    var bb = new T.Box3().setFromObject(car), fx = bb.max.x, rx = bb.min.x, hw = (bb.max.z - bb.min.z) / 2; HALFW = hw * 0.8; Drive.len = fx - rx; Drive.h = bb.max.y;
    // head and tail lamps: small glowing lenses plus additive halos (on every tier)
    var lg = new T.Group(), lens = new T.SphereGeometry(0.1, 12, 8), hm = new T.MeshBasicMaterial({ color: 0xfff4d0, toneMapped: false }), tm = new T.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
    var soft = lights.soft || (lights.soft = dot('rgba(255,255,255,.9)', 'rgba(255,255,255,0)', 'rgba(255,255,255,.22)'));
    var hs = new T.SpriteMaterial({ map: soft, color: 0xffe9b0, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }), ts = new T.SpriteMaterial({ map: soft, color: 0xff3a22, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3 });
    var ly = R * 2 + 0.12;
    [-1, 1].forEach(function (s) { var a = new T.Sprite(hs); a.position.set(fx + 0.06, ly, s * hw * 0.68); a.scale.setScalar(0.8); lg.add(a); var b = new T.Sprite(ts); b.position.set(rx - 0.06, ly + 0.05, s * hw * 0.7); b.scale.setScalar(0.42); lg.add(b);
      var tl = new T.Mesh(lens, tm); tl.position.set(rx - 0.01, ly + 0.05, s * hw * 0.7); tl.scale.set(0.5, 1, 1.5); lg.add(tl); });
    beam = new T.Mesh(new T.PlaneGeometry(11, 6.5), new T.MeshBasicMaterial({ map: soft, color: 0xffe2a0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); beam.rotation.x = -PI / 2; beam.position.set(fx + 5.2, 0.1, 0); beam.renderOrder = 2; lg.add(beam);
    car.add(lg); lights.hs = hs; lights.ts = ts; lights.tm = tm; lights.tail = lg.children.filter(function (o) { return o.isSprite && o.material === ts; });
    D.scene.add(car); S.vehicle = name; S.save();
    if (!shadowBlob) { var bt = dot('rgba(0,0,0,0.62)', 'rgba(0,0,0,0)'); shadowBlob = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })); shadowBlob.rotation.order = 'YZX'; shadowBlob.renderOrder = 3; shadowBlob.frustumCulled = false; D.scene.add(shadowBlob); }
    shadowBlob.userData.sx = Drive.len * 1.25; shadowBlob.userData.sz = hw * 2 * 1.5;
    poseCar(0);
  }
  var _q = new T.Quaternion(), _e = new T.Euler(0, 0, 0, 'YZX');
  function sampleGround() {
    var c = Math.cos(st.th), s = Math.sin(st.th), hb = BASE / 2, fx = c * hb, fz = -s * hb, rx = s * HALFW, rz = c * HALFW;
    var hf = D.heightAt(st.x + fx, st.z + fz), hbk = D.heightAt(st.x - fx, st.z - fz), hr = D.heightAt(st.x + rx, st.z + rz), hl = D.heightAt(st.x - rx, st.z - rz);
    st.gy = (hf + hbk + hr + hl) / 4; st.gp = Math.atan2(hf - hbk, BASE); st.gr = Math.atan2(hl - hr, HALFW * 2);
  }
  function poseCar(dt) {
    sampleGround();
    if (!dt) { st.y = st.gy; st.pitch = st.gp; st.roll = st.gr; } else { st.y = damp(st.y, st.gy, 22, dt); st.pitch = damp(st.pitch, st.gp, 12, dt); st.roll = damp(st.roll, st.gr, 12, dt); }
    car.position.set(st.x, st.y + st.bob, st.z); car.rotation.set(st.roll + st.lean, st.th, st.pitch + st.dive);
    var w = car.userData.wheels, sp = car.userData.steer, i; for (i = 0; i < w.length; i++) w[i].rotation.z = -st.spin; for (i = 0; i < sp.length; i++) sp[i].rotation.y = -st.steer * 0.48;
    shadowBlob.position.set(st.x, st.gy + 0.07, st.z); shadowBlob.rotation.set(st.gr - PI / 2, st.th, 0); _e.set(st.gr, st.th, st.gp); shadowBlob.quaternion.setFromEuler(_e); _q.setFromAxisAngle(_ax, -PI / 2); shadowBlob.quaternion.multiply(_q); shadowBlob.scale.set(shadowBlob.userData.sx, shadowBlob.userData.sz, 1);
  }
  var _ax = new T.Vector3(1, 0, 0);

  /* ---------- simulation: one fixed step ---------- */
  var MAXV = 25, MAXB = 35, REV = 9;
  function sim(dt) {
    var inp = S.input, steerIn = inp.steer, gas = inp.gas, brake = inp.brake, hand = inp.hand, boost = inp.boost, drive = S.state === 'driving' || S.state === 'arriving';
    if (Drive.auto && drive) { var a = autopilot(); steerIn = a.steer; gas = a.gas; brake = a.brake; hand = 0; boost = 0; }
    if (!drive || inputLock > 0) { steerIn = 0; gas = 0; boost = 0; brake = drive ? 0 : 0.5; hand = drive ? 0 : 1; }
    var c = Math.cos(st.th), s = Math.sin(st.th); st.fwd = st.vx * c - st.vz * s; st.lat = st.vx * s + st.vz * c;
    st.steer = damp(st.steer, steerIn, 9, dt);
    var rd = D.roadDistAt(st.x, st.z), paved = false, P = D.places, i; for (i = 8; i < P.length; i++) { var dx0 = st.x - P[i].sx, dz0 = st.z - P[i].sz; if (dx0 * dx0 + dz0 * dz0 < P[i].sr * P[i].sr) { paved = true; break; } }
    st.onRoad = rd < D.ROAD_HW + 1.2 || paved;
    var top = (boost && gas > 0 ? MAXB : MAXV) * (st.onRoad ? 1 : 0.62), F = 0;
    if (gas > 0) F += gas * 15 * Math.max(0, 1 - st.fwd / top) * (boost ? 1.5 : 1);
    if (brake > 0) { if (st.fwd > 0.6) F -= brake * 30; else F -= brake * 9 * Math.max(0, 1 + st.fwd / REV); }
    st.braking = brake > 0 && st.fwd > 0.6 || hand > 0;
    var dragK = (st.onRoad ? 0.32 : 1.25) + (hand ? 2.4 : 0) + (S.state === 'arriving' && Math.abs(st.fwd) > 10 ? 1.4 : 0);
    st.fwd += (F - st.fwd * dragK - Math.sign(st.fwd) * 0.6 * Math.min(1, Math.abs(st.fwd))) * dt;
    if (st.fwd > top) st.fwd = damp(st.fwd, top, 1.6, dt);
    // slope: gravity along the nose
    if (gas > 0 || brake > 0 || Math.abs(st.fwd) > 1.4) st.fwd -= Math.sin(st.gp || 0) * 7 * dt; else st.fwd *= Math.exp(-6 * dt);
    var grip = (hand ? 1.6 : st.onRoad ? 7.5 : 4.2) / (1 + Math.abs(st.fwd) * 0.012); st.lat *= Math.exp(-grip * dt); st.slip = Math.abs(st.lat);
    var sf = c01(Math.abs(st.fwd) / 3.5), rate = st.steer * (2.5 / (1 + Math.abs(st.fwd) / 13)) * sf * (st.fwd < 0 ? -1 : 1) * (hand ? 1.35 : 1);
    st.th -= rate * dt;
    // turning throws the body sideways a little: this is the drift
    st.lat += rate * st.fwd * 0.34 * dt * (hand ? 2.4 : 1);
    c = Math.cos(st.th); s = Math.sin(st.th); st.vx = st.fwd * c + st.lat * s; st.vz = -st.fwd * s + st.lat * c;
    var nx = st.x + st.vx * dt, nz = st.z + st.vz * dt;
    // colliders (circles), car as a circle
    var near = D.collidersNear(nx, nz), CR = 1.35;
    if (near) for (i = 0; i < near.length; i++) { var o = near[i], dx = nx - o.x, dz = nz - o.z, rr = o.r + CR, d2 = dx * dx + dz * dz; if (d2 < rr * rr && d2 > 1e-6) { var d = Math.sqrt(d2), ux = dx / d, uz = dz / d; nx = o.x + ux * rr; nz = o.z + uz * rr; var vn = st.vx * ux + st.vz * uz; if (vn < 0) { st.vx -= vn * 1.25 * ux; st.vz -= vn * 1.25 * uz; st.vx *= 0.9; st.vz *= 0.9; cam.shake = Math.min(1, cam.shake + Math.min(0.6, -vn * 0.05)); } } }
    // water and the edge of the world: push back up the slope
    var h = D.heightAt(nx, nz);
    if (h < D.WATER_Y + 0.22) { var gx = D.heightAt(nx + 1.5, nz) - D.heightAt(nx - 1.5, nz), gz = D.heightAt(nx, nz + 1.5) - D.heightAt(nx, nz - 1.5), gl = Math.hypot(gx, gz); if (gl < 1e-4) { gx = -nx; gz = -nz; gl = Math.hypot(gx, gz) || 1; } gx /= gl; gz /= gl; nx = st.x + gx * 0.05; nz = st.z + gz * 0.05; var vw = st.vx * gx + st.vz * gz; if (vw < 0) { st.vx -= vw * 1.3 * gx; st.vz -= vw * 1.3 * gz; } st.vx *= 0.94; st.vz *= 0.94; Drive.wet = (Drive.wet || 0) + 1; }
    st.x = nx; st.z = nz; st.spin += (st.vx * c - st.vz * s) * dt / R;
    // body: lean in turns, dive under braking, a little bob on rough ground
    st.lean = damp(st.lean, c01(Math.abs(rate * st.fwd) / 30) * 0.075 * Math.sign(rate * st.fwd), 6, dt); st.dive = damp(st.dive, -c01(Math.abs(F) / 30) * 0.035 * Math.sign(F), 7, dt);
    var rough = st.onRoad ? 0.004 : 0.02; st.bobV += (-st.bob * 160 - st.bobV * 9) * dt + (Math.sin(st.spin * 0.9) * rough * Math.min(1, Math.abs(st.fwd) / 6)) * 160 * dt; st.bob += st.bobV * dt;
    if (inputLock > 0) inputLock -= dt;
    clock += dt; logic(dt);
  }

  /* ---------- game logic on the stage side: arrival, stamps, waypoint ---------- */
  function nextTarget() { for (var i = 0; i < 8; i++) if (S.stamps.indexOf(MC.STEPS[i].slug) < 0) return i; return S.target < 8 ? (S.target + 1) % 8 : 0; }
  function logic(dt) {
    var P = D.places, near = -1, i; for (i = 0; i < P.length; i++) { var dx = st.x - P[i].x, dz = st.z - P[i].z; if (dx * dx + dz * dz < P[i].r * P[i].r) { near = i; break; } }
    if (near !== S.near) { S.set('near', near); if (near >= 0) { if (S.state === 'driving') { S.go('arriving'); cam.orbitT = 2.6; } if (Drive.arrivals.indexOf(P[near].slug) < 0) Drive.arrivals.push(P[near].slug); } else if (S.state === 'arriving') S.go('driving'); }
    var t = P[S.target]; if (t) { var tx = t.x - st.x, tz = t.z - st.z; S.targetDist = Math.hypot(tx, tz); S.targetBearing = angDiff(st.th, Math.atan2(-tz, tx)); }
  }
  function openPlace(i) {
    var P = D.places, pl = P[i]; if (!pl) return; S.open = i; if (pl.kind === 'step' && S.stamps.indexOf(pl.slug) < 0) { S.stamps.push(pl.slug); S.save(); S.emit('stamp', pl.slug, S.stamps.length); D.paintBeacons(); }
    if (!S.go('panel')) { S.state = 'panel'; S.emit('state', 'panel', S.prev); } S.emit('open', i); cam.mode = 'place'; cam.t = 0; cam.orbit = Math.atan2(st.z - pl.sz, st.x - pl.sx);
  }
  function closePanel() { if (S.open < 0) return; S.open = -1; S.emit('open', -1); S.state = 'panel'; S.go(S.near >= 0 ? 'arriving' : 'driving'); cam.mode = 'chase'; cam.orbitT = 0; }
  function spawnAt(i, open) {
    var pl = D.places[i]; if (!pl) return; st.x = pl.x; st.z = pl.z; st.vx = st.vz = st.fwd = st.lat = 0;
    st.th = pl.kind === 'step' ? Math.atan2(-pl.tz, pl.tx) : Math.atan2(-(pl.sz - pl.z), pl.sx - pl.x);
    poseCar(0); cam.yaw = st.th; snapCam(); logic(0); if (open) openPlace(i); else if (S.near >= 0) cam.orbitT = 0;
  }
  function resetToRoad() { var p = D.nearestRoad(st.x, st.z); st.x = p.x; st.z = p.z; st.th = Math.atan2(-p.tz, p.tx); st.vx = st.vz = st.fwd = st.lat = 0; poseCar(0); cam.yaw = st.th; snapCam(); Drive.resets = (Drive.resets || 0) + 1; }
  function intents() {
    while (S.intents.length) { var it = S.intents.shift(), d = it.data;
      if (it.type === 'start') { if (S.state === 'start') { S.go('driving'); if (d && d.skip) { cam.mode = 'chase'; snapCam(); } else { cam.mode = 'intro'; cam.t = 0; inputLock = 2.6; } } }
      else if (it.type === 'open') { if (S.near >= 0 && (S.state === 'arriving' || S.state === 'driving')) openPlace(S.near); }
      else if (it.type === 'close') closePanel();
      else if (it.type === 'jump') { if (S.open >= 0) { S.open = -1; S.emit('open', -1); } if (S.state === 'start' || S.state === 'loading') { S.state = 'driving'; S.emit('state', 'driving', 'start'); } else if (S.state !== 'driving') { S.state = 'driving'; S.emit('state', 'driving', S.prev); } cam.mode = 'chase'; spawnAt(d.i, d.open); if (!d.open) { S.state = S.near >= 0 ? 'arriving' : 'driving'; S.emit('state', S.state, 'driving'); } }
      else if (it.type === 'next') { var n = d != null ? d : nextTarget(); S.set('target', n); closePanel(); }
      else if (it.type === 'target') S.set('target', d);
      else if (it.type === 'vehicle') { if (d !== carName && K.vehicles[d]) { buildCar(d); S.emit('vehicle', d); } }
      else if (it.type === 'reset') resetToRoad();
      else if (it.type === 'quality') D.setQuality(d);
      else if (it.type === 'pick') { if (S.near === 8 || S.open === 8) S.emit('pick', D.pickBoard(d.x, d.y)); }
    }
  }

  /* ---------- autopilot for the test hook: follows the ring road, opens each place, moves on ---------- */
  var apOut = { steer: 0, gas: 0, brake: 0 };
  function autopilot() {
    var L = D.loop, i = D.loopNear(st.x, st.z), p = L[(i + 7) % L.length], want = Math.atan2(-(p.z - st.z), p.x - st.x), d = angDiff(st.th, want);
    apOut.steer = Math.max(-1, Math.min(1, -d * 2.2)); var lim = 17 - Math.min(9, Math.abs(d) * 16); apOut.gas = st.fwd < lim ? 1 : 0; apOut.brake = st.fwd > lim + 3 ? 0.6 : 0; return apOut;
  }
  function autoLogic(dt) {
    if (!Drive.auto) return;
    if (S.state === 'arriving' && S.near >= 0 && S.near < 8 && S.stamps.indexOf(D.places[S.near].slug) < 0) { S.intent('open'); ai.wait = 0.8; }
    else if (S.state === 'panel') { ai.wait -= dt; if (ai.wait <= 0) S.intent('next'); }
    if (S.stamps.length >= 8 && !ai.done) { ai.done = true; Drive.autoDone = true; }
  }

  /* ---------- cameras ---------- */
  var _v = new T.Vector3();
  function chaseGoal(out, yaw, dist, hgt) { out.set(st.x - Math.cos(yaw) * dist, st.y + hgt, st.z + Math.sin(yaw) * dist); return out; }
  function snapCam() { chaseGoal(_v, cam.yaw, 8.2, 3.3); cam.x = _v.x; cam.y = _v.y; cam.z = _v.z; cam.lx = st.x; cam.ly = st.y + 1.3; cam.lz = st.z; }
  function camera(dt, t) {
    var C = D.camera, sp = Math.abs(st.fwd), tx, ty, tz, lx, ly, lz, k = 5, fov = 55, portrait = D.vh > D.vw, inp = S.input;
    if (Drive.free) { var fr = Drive.free; C.position.set(fr[0], fr[1], fr[2]); C.lookAt(fr[3], fr[4], fr[5]); if (C.fov !== (fr[6] || 55)) { C.fov = fr[6] || 55; C.updateProjectionMatrix(); } if (cam.off) { C.clearViewOffset(); cam.off = false; } return; } // test hook: a fixed camera
    if (cam.mode === 'start') { // slow orbit around the parked car
      var cs = D.cornerSpot;
      if (cs) { // opening shot: the car in front, the robot screen building standing whole behind it; a slow sway, not an orbit
        var sw = Math.sin(t * 0.16) * 0.1, bk = portrait ? 17 : 11, ya = st.th + (portrait ? 0 : 0.2) + sw; tx = st.x - Math.cos(ya) * bk; tz = st.z + Math.sin(ya) * bk; ty = st.y + (portrait ? 3.4 : 2.5);
        var m = portrait ? 0.62 : 0.55; lx = st.x + (cs.x - st.x) * m; lz = st.z + (cs.z - st.z) * m; ly = st.y + (portrait ? 7.2 : 5.2); k = 2.5; fov = portrait ? 62 : 46;
      } else { var a = t * 0.08 + 0.6, rr = portrait ? 15 : 14; tx = st.x + Math.cos(a) * rr; tz = st.z + Math.sin(a) * rr; ty = st.y + 4.6; lx = st.x; ly = st.y + (portrait ? 2.4 : 1.2); lz = st.z; k = 2.5; fov = portrait ? 62 : 46; }
    } else if (cam.mode === 'intro') { // fly in from high above, down to the chase position
      cam.t += dt; var u = ease(cam.t / 2.8), e = 1 - u; chaseGoal(_v, st.th + e * 1.9, 8.2 + e * 120, 3.3 + e * 130); tx = _v.x; ty = _v.y; tz = _v.z; lx = st.x; ly = st.y + 1.3; lz = st.z; k = 30; fov = 55 + e * 6; cam.yaw = st.th; if (cam.t >= 2.8) cam.mode = 'chase';
    } else if (cam.mode === 'place') { // a slow orbit of the place while its panel is open
      var pl = D.places[S.open] || D.places[0]; cam.t += dt; cam.orbit += dt * 0.05; var rad = pl.kind === 'step' ? 24 : pl.sr + 12, hh = pl.kind === 'step' ? 8 : pl.slug === 'showroom' ? 20 : 11; if (portrait) { rad *= 1.5; hh *= 1.25; }
      tx = pl.sx + Math.cos(cam.orbit) * rad; tz = pl.sz + Math.sin(cam.orbit) * rad; ty = pl.sy + hh; lx = pl.sx; ly = pl.sy + (pl.kind === 'step' ? 3.4 : 3); lz = pl.sz; k = 2.2; fov = 50;
    } else {
      if (sp < 0.6 && inp.looking) { cam.lookYaw += inp.lookX; cam.lookPit = Math.max(-0.25, Math.min(0.7, cam.lookPit + inp.lookY)); } else if (sp > 1.5) { cam.lookYaw = damp(cam.lookYaw, 0, 3, dt); cam.lookPit = damp(cam.lookPit, 0, 3, dt); }
      inp.lookX = inp.lookY = 0;
      var orb = 0; if (cam.orbitT > 0) { cam.orbitT -= dt; orb = Math.sin(c01(1 - cam.orbitT / 2.6) * PI) * 0.95; }
      var rev = st.fwd < -1.5 ? 0 : 0; cam.yaw += angDiff(cam.yaw, st.th + rev) * (1 - Math.exp(-(2.6 + sp * 0.12) * dt));
      var yaw = cam.yaw + cam.lookYaw + orb, dist = (portrait ? 10.2 : 8.2) + sp * 0.07 + orb * 3, hgt = (portrait ? 4.3 : 3.3) + sp * 0.02 + cam.lookPit * 6 + orb * 1.5;
      chaseGoal(_v, yaw, dist, hgt); tx = _v.x; ty = _v.y; tz = _v.z; var la = 1.5 + sp * 0.2;
      lx = st.x + Math.cos(st.th) * la; ly = st.y + (portrait ? 2.1 : 1.4); lz = st.z - Math.sin(st.th) * la; k = 7; fov = (portrait ? 64 : 55) + c01((sp - 22) / 12) * 9 + st.boost * 3;
    }
    cam.x = damp(cam.x, tx, k, dt); cam.y = damp(cam.y, ty, k, dt); cam.z = damp(cam.z, tz, k, dt); cam.lx = damp(cam.lx, lx, k * 1.6, dt); cam.ly = damp(cam.ly, ly, k * 1.6, dt); cam.lz = damp(cam.lz, lz, k * 1.6, dt);
    var floor = D.heightAt(cam.x, cam.z) + 1.3; if (floor < D.WATER_Y + 1.3) floor = D.WATER_Y + 1.3; if (cam.y < floor) cam.y = floor;
    cam.fov = damp(cam.fov, fov, 3, dt); if (Math.abs(C.fov - cam.fov) > 0.02) { C.fov = cam.fov; C.updateProjectionMatrix(); }
    // gentle shake at speed, a knock on impact
    cam.shake = damp(cam.shake, 0, 5, dt); var sh = (cam.mode === 'chase' ? c01((sp - 14) / 22) * 0.035 + (st.onRoad ? 0 : c01(sp / 14) * 0.03) : 0) + cam.shake * 0.25;
    C.position.set(cam.x + Math.sin(t * 31) * sh, cam.y + Math.sin(t * 43 + 1) * sh, cam.z + Math.sin(t * 37 + 2) * sh); C.lookAt(cam.lx, cam.ly, cam.lz);
    // keep the subject clear of the open sheet: shift the picture, not the DOM
    var sheet = S.sheet || 0, ox = 0, oy = 0; if (S.state === 'panel' && sheet) { if (sheet.side) ox = sheet.side / 2; else oy = sheet.bottom / 2; } else if (cam.mode === 'start') { if (portrait) oy = D.vh * 0.35; else ox = -D.vw * 0.2; }
    cam.sx = damp(cam.sx, ox, 5, dt); cam.sy = damp(cam.sy, oy, 5, dt);
    if (Math.abs(cam.sx) > 0.5 || Math.abs(cam.sy) > 0.5) { C.setViewOffset(D.vw, D.vh, cam.sx, cam.sy, D.vw, D.vh); cam.off = true; } else if (cam.off) { C.clearViewOffset(); cam.off = false; }
  }

  /* ---------- per-frame visuals tied to the car ---------- */
  function effects(dt, t) {
    var sp = Math.abs(st.fwd), c = Math.cos(st.th), s = Math.sin(st.th), rxw = -c * BASE / 2, rzw = s * BASE / 2;
    st.boost = damp(st.boost, S.input.boost && S.input.gas > 0 && S.driving() ? 1 : 0, 4, dt);
    // dust: off-road, on hard turns, on hard braking
    var rate = (!st.onRoad ? sp * 1.6 : 0) + (st.slip > 1.6 ? st.slip * 6 : 0) + (st.braking && sp > 6 ? 14 : 0); dEmit += rate * dt;
    while (dEmit > 1) { dEmit -= 1; var sd = Math.random() < 0.5 ? -1 : 1; puff(st.x + rxw + s * HALFW * sd, st.gy + 0.25, st.z + rzw + c * HALFW * sd, -st.vx * 0.12 + (Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 0.9, -st.vz * 0.12 + (Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 0.7, 1.1 + Math.random() * 0.9); }
    if (lights.ts) { var on = st.braking ? 1 : 0; lights.ts.opacity = damp(lights.ts.opacity, 0.16 + on * 0.6, 14, dt); var sc = 0.42 + on * 0.5; for (var i = 0; i < lights.tail.length; i++) lights.tail[i].scale.setScalar(sc); lights.tm.color.setRGB(on ? 1.6 : 0.75, on ? 0.2 : 0.08, on ? 0.12 : 0.05); }
    airStep(t, dt);
  }

  /* ---------- the one loop ---------- */
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    if (document.hidden) { lastT = now; return; }
    var dtMs = Math.min(100, Math.max(1, now - lastT || 16.7)); lastT = now; var dt = dtMs / 1000; Drive.frames++;
    pollPad(); intents(); autoLogic(dt);
    acc += dt; var n = 0; while (acc >= STEP && n < 14) { sim(STEP); acc -= STEP; n++; } if (n === 14) acc = 0;
    poseCar(dt); S.car.x = st.x; S.car.z = st.z; S.car.y = st.y; S.car.heading = st.th; S.car.speed = st.fwd; S.car.onRoad = st.onRoad;
    var t = now / 1000; effects(dt, t); camera(dt, t); D.camera.getWorldDirection(_aim); var fr = Drive.free; if (fr) D.aimSun(fr[3], fr[4], fr[5]); else D.aimSun(st.x * 0.55 + (D.camera.position.x + _aim.x * 30) * 0.45, st.y, st.z * 0.55 + (D.camera.position.z + _aim.z * 30) * 0.45);
    var capNow = Drive._cap; D.render(t, dtMs, st.boost); S.emit('frame', dt);
    if (capNow) { Drive._cap = 0; Drive.cap = D.renderer.domElement.toDataURL('image/jpeg', 0.86); } // test hook: grab this frame
    if (DEBUG && Drive.frames % 60 === 0) { var inf = D.info(); console.log('[drive] calls ' + inf.calls + ' tris ' + inf.tris + ' geos ' + inf.geos + ' tex ' + inf.tex + ' fps ' + S.fps + ' tier ' + D.q.tier + (D.q.lite ? ' lite' : '')); S.emit('debug', inf); }
  }
  /* gamepad: optional; writes the same store input the keyboard does */
  var padOn = false;
  function pollPad() {
    if (!navigator.getGamepads) return; var g = navigator.getGamepads()[0]; if (!g || !g.connected) { if (padOn) { padOn = false; S.input.steer = S.input.gas = S.input.brake = 0; } return; }
    var ax = Math.abs(g.axes[0]) > 0.15 ? g.axes[0] : 0, b = g.buttons, gas = b[7] ? b[7].value : 0, br = b[6] ? b[6].value : 0; if (!padOn && !ax && !gas && !br) return; padOn = true;
    S.input.steer = ax; S.input.gas = gas || (b[0] && b[0].pressed ? 1 : 0); S.input.brake = br || (b[1] && b[1].pressed ? 1 : 0); S.input.boost = b[5] && b[5].pressed ? 1 : 0;
    if (b[2] && b[2].pressed && !Drive.padE) S.intent(S.state === 'panel' ? 'close' : 'open'); Drive.padE = b[2] && b[2].pressed;
  }

  Drive.init = function () {
    S.world = { grid: D.grid, roads: D.roads, places: D.places, waterY: D.WATER_Y };
    buildAir(); buildCar(S.vehicle); S.target = nextTarget();
    var first = D.places[0], L = D.loop, p = L[(first.li + (D.spawnK || -26) + L.length) % L.length]; st.x = p.x; st.z = p.z; st.th = Math.atan2(-p.tz, p.tx); poseCar(0); cam.yaw = st.th; snapCam(); var pt0 = window.innerHeight > window.innerWidth, bk0 = pt0 ? 17 : 11, ya0 = st.th + (pt0 ? 0 : 0.2); cam.x = st.x - Math.cos(ya0) * bk0; cam.z = st.z + Math.sin(ya0) * bk0; cam.y = st.y + (pt0 ? 3.4 : 2.5); if (D.cornerSpot) { cam.lx = st.x + (D.cornerSpot.x - st.x) * 0.55; cam.lz = st.z + (D.cornerSpot.z - st.z) * 0.55; cam.ly = st.y + 5.2; } else cam.ly = st.y + 1.5; cam.fov = window.innerHeight > window.innerWidth ? 62 : 46; logic(0);
    D.resize(); running = true; lastT = performance.now(); requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () { lastT = performance.now(); acc = 0; });
  };
  /* test hooks: run the simulation without waiting for frames */
  Drive.step = function (sec) { var n = Math.round(sec / STEP); for (var i = 0; i < n; i++) { if (i % 12 === 0) { intents(); autoLogic(STEP * 12); sampleGround(); } sim(STEP); } intents(); poseCar(0); S.car.x = st.x; S.car.z = st.z; S.car.heading = st.th; S.car.speed = st.fwd; return Drive.state(); };
  Drive.state = function () { return { x: +st.x.toFixed(2), z: +st.z.toFixed(2), y: +st.y.toFixed(2), th: +st.th.toFixed(3), speed: +st.fwd.toFixed(2), onRoad: st.onRoad, state: S.state, near: S.near, open: S.open, target: S.target, stamps: S.stamps.length, arrivals: Drive.arrivals.slice(), vehicle: carName, cam: cam.mode, camY: +cam.y.toFixed(2), groundAtCam: +D.heightAt(cam.x, cam.z).toFixed(2), wet: Drive.wet || 0, resets: Drive.resets || 0 }; };
  Drive.settle = function (sec) { var n = Math.round((sec || 3) * 30), t = performance.now() / 1000; for (var i = 0; i < n; i++) { intents(); camera(1 / 30, t); } };
  Drive.raw = st; Drive.cam = cam;
})();
