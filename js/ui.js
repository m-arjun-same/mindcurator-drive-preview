/* Mind Curator Studio — drive: the page side (own code). Loader, start screen, HUD, sheets, menu, map, plain page, input.
   It talks to the 3D stage only through MC.Store: it writes input and intents, and reads what the stage measured. */
(function () {
  'use strict';
  var MC = window.MC, S = MC.Store, C = MC.CONFIG, V = MC.V || 1, d = document, body = d.body;
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var QS = location.search, AUTO = /[?&]autodrive=1/.test(QS), DEBUG = /[?&]debug=1/.test(QS);
  var WA = 'https://wa.me/' + C.WHATSAPP, MAIL = 'mailto:' + C.EMAIL, IG = 'https://www.instagram.com/' + C.INSTAGRAM + '/';
  function wa(text) { return WA + '?text=' + encodeURIComponent(text); }
  var VEH = [['van', 'Van'], ['suv', '4x4'], ['convertible', 'Convertible']];
  var SIDE = [['showroom', 'Showroom'], ['packages', 'Packages'], ['papers', 'Papers'], ['contact', 'Contact']];
  var SLUGS = MC.STEPS.map(function (s) { return s.slug; }).concat(SIDE.map(function (s) { return s[0]; }));
  function placeName(i) { return i < 8 ? MC.STEPS[i].name : SIDE[i - 8][1]; }
  S.touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0; var coarse = S.touch && (window.matchMedia ? matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 760 : true);
  function narrow() { return innerWidth <= 760; }
  if (coarse) body.classList.add('coarse');

  /* ---------- loader and boot ---------- */
  var ldn = $('ldn'), ldb = $('ldb'), ldw = $('ldw'), prog = 0, booted = false, failTimer;
  function progress(p, what) { prog = Math.max(prog, p); ldn.textContent = Math.round(prog * 100); ldb.style.width = (prog * 100) + '%'; if (what) ldw.textContent = what; }
  function loadScript(src) { return new Promise(function (ok, no) { var s = d.createElement('script'); s.src = src + '?v=' + V; s.onload = ok; s.onerror = function () { no(new Error('load ' + src)); }; d.head.appendChild(s); }); }
  function hasGL() { try { var c = d.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } }
  function fail(why) { if (booted && S.state !== 'loading') return; clearTimeout(failTimer); S.noGL = true; S.state = 'failed'; setState('failed'); body.classList.remove('is-loading'); $('stage').style.display = 'none'; showPage(why || 'The 3D drive could not start on this device, so here is everything as a page.'); if (DEBUG) console.log('[drive] fallback: ' + why); }
  function boot() {
    if (/[?&]nogl=1/.test(QS) || !hasGL()) return fail('This browser cannot show the 3D drive, so here is everything as a page.');
    failTimer = setTimeout(function () { fail('The 3D drive took too long to start, so here is everything as a page.'); }, 45000);
    var list = ['vendor/three.iife.min.js', 'js/kit.js', 'js/scenery.js', 'js/real-car.js', 'js/vehicles.js', 'js/real-corner.js', 'js/landmarks.js', 'js/real-build.js', 'js/real-tex.js', 'js/real-sky.js', 'js/real-ground.js', 'js/real-veg.js', 'js/real.js', 'js/stage-core.js', 'js/stage-places.js', 'js/stage-car.js'], i = 0;
    progress(0.04, 'Loading the engine');
    var chain = Promise.resolve(); list.forEach(function (src) { chain = chain.then(function () { return loadScript(src); }).then(function () { i++; progress(0.04 + i / list.length * 0.22); }); });
    var fonts = d.fonts && d.fonts.load ? Promise.all(['400 40px Anton', '500 20px "DM Sans"', '700 20px "DM Sans"', '400 40px Yellowtail'].map(function (f) { return d.fonts.load(f); })).catch(function () {}) : Promise.resolve();
    Promise.all([chain, Promise.race([fonts, new Promise(function (r) { setTimeout(r, 4000); })])]).then(function () {
      progress(0.3, 'Building the island');
      return new Promise(function (ok) { setTimeout(ok, 60); });
    }).then(function () {
      MC.D.build($('stage'), function (name, p) { progress(0.3 + p * 0.66); });
      MC.Drive.init(); buildBaseMap();
      progress(1, 'Ready'); clearTimeout(failTimer); booted = true;
      setTimeout(ready, 350);
    }).catch(function (e) { if (window.console) console.error(e); fail(); });
  }
  function ready() {
    body.classList.remove('is-loading'); $('hud').hidden = false; $('touch').hidden = !coarse;
    var m = /^#\/go\/([a-z-]+)/.exec(location.hash), idx = m ? SLUGS.indexOf(m[1]) : -1;
    if (/^#\/page/.test(location.hash)) { S.go('start'); setState('start'); $('start').hidden = false; showPage(); }
    else if (idx >= 0) { S.intent('jump', { i: idx, open: true }); }
    else if (AUTO) { S.go('start'); S.intent('start', { skip: true }); }
    else { S.go('start'); setState('start'); $('start').hidden = false; }
    setTimeout(function () { if (MC.D.loadShots) MC.D.loadShots(); }, 1200);
  }

  /* ---------- state → page ---------- */
  var dimTimer;
  function setState(st) {
    body.setAttribute('data-state', st); var drv = st === 'driving' || st === 'arriving'; body.setAttribute('data-driving', drv ? '1' : '0');
    if (st !== 'start') hideStart();
    $('hdprompt').hidden = !(st === 'arriving' && S.near >= 0);
    if (st === 'arriving') prompt();
    clearTimeout(dimTimer); body.classList.remove('dim'); if (drv) dimTimer = setTimeout(function () { if (S.driving()) body.classList.add('dim'); }, 3500);
  }
  S.on('state', setState);
  function hideStart() { var s = $('start'); if (s.hidden) return; s.classList.add('out'); setTimeout(function () { s.hidden = true; s.classList.remove('out'); }, 520); }
  function prompt() { var p = $('hdprompt'); if (S.near < 0) { p.hidden = true; return; } p.innerHTML = (coarse ? '<kbd>↑</kbd>Tap to open ' : '<kbd>E</kbd>Press E to open ') + esc(placeName(S.near)); p.hidden = false; }
  S.on('near', function () { if (S.state === 'arriving' || S.state === 'driving') { if (S.near >= 0) prompt(); else $('hdprompt').hidden = true; } });

  /* ---------- start screen ---------- */
  function vehButtons(el, cb) { el.innerHTML = VEH.map(function (v) { return '<button type="button" role="radio" data-v="' + v[0] + '" aria-checked="' + (S.vehicle === v[0]) + '" aria-pressed="' + (S.vehicle === v[0]) + '">' + v[1] + '</button>'; }).join(''); el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.intent('vehicle', b.getAttribute('data-v')); [].forEach.call(el.children, function (c) { var on = c === b; c.setAttribute('aria-checked', on); c.setAttribute('aria-pressed', on); }); if (cb) cb(); }; }
  vehButtons($('stveh'));
  $('stkeys').innerHTML = coarse ? 'Steer with the pad on the left. Gas and brake are on the right. Tap the yellow button when you reach a stop.' : '<kbd>W A S D</kbd> or <kbd>arrows</kbd> drive · <kbd>Space</kbd> brake · <kbd>Shift</kbd> boost · <kbd>E</kbd> open a stop · <kbd>M</kbd> map · <kbd>R</kbd> back to the road';
  $('hdhelp').innerHTML = '<kbd>W A S D</kbd> drive · <kbd>Space</kbd> brake · <kbd>Shift</kbd> boost · <kbd>E</kbd> open · <kbd>M</kbd> map · <kbd>R</kbd> reset';
  $('stgo').onclick = function () { S.intent('start'); setTimeout(function () { $('hdhelp').classList.add('off'); }, 12000); };
  $('stpage').onclick = function () { showPage(); };

  /* ---------- keyboard: writes input and intents into the store ---------- */
  var keys = {};
  function applyKeys() { var i = S.input; i.steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); i.gas = keys.up ? 1 : 0; i.brake = keys.down ? 1 : 0; i.hand = keys.space ? 1 : 0; i.boost = keys.shift ? 1 : 0; }
  var KM = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift' };
  addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; var st = S.state, k = KM[e.code];
    if (st === 'page' || st === 'failed') { if (e.code === 'Escape' && st === 'page') hidePage(); return; }
    if (k) { if (S.driving()) { keys[k] = true; applyKeys(); e.preventDefault(); } else if (e.code === 'Space' && d.activeElement && d.activeElement.tagName === 'BUTTON') return; else if (st !== 'panel' && st !== 'menu') e.preventDefault(); return; }
    if (e.repeat) return;
    if (e.code === 'Escape') { if (st === 'menu') closeMenu(); else if (st === 'map') closeMap(); else if (st === 'panel') S.intent('close'); }
    else if (e.code === 'KeyE' || e.code === 'Enter') { if (st === 'start' && e.code === 'Enter') { if (d.activeElement && d.activeElement.tagName === 'BUTTON' && d.activeElement.id !== 'stgo') return; S.intent('start'); e.preventDefault(); } else if (st === 'arriving') { S.intent('open'); e.preventDefault(); } }
    else if (e.code === 'KeyM') { if (st === 'map') closeMap(); else if (S.driving()) openMap(); }
    else if (e.code === 'KeyR') { if (S.driving()) S.intent('reset'); }
  });
  addEventListener('keyup', function (e) { var k = KM[e.code]; if (k) { keys[k] = false; applyKeys(); } });
  addEventListener('blur', function () { keys = {}; applyKeys(); });
  S.on('state', function (st) { if (st !== 'driving' && st !== 'arriving') { keys = {}; applyKeys(); S.input.gas = S.input.brake = S.input.steer = S.input.boost = 0; knob(0); } });

  /* ---------- touch controls ---------- */
  var stick = $('tcstick'), knobEl = $('tcknob'), stickId = null;
  function knob(v) { knobEl.style.transform = 'translateX(' + (v * 40) + 'px)'; }
  function stickMove(e) { var r = stick.getBoundingClientRect(), v = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2 - 30))); S.input.steer = Math.abs(v) < 0.08 ? 0 : v; knob(v); }
  stick.addEventListener('pointerdown', function (e) { stickId = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (x) {} stickMove(e); e.preventDefault(); });
  stick.addEventListener('pointermove', function (e) { if (e.pointerId === stickId) stickMove(e); });
  function stickEnd(e) { if (e.pointerId !== stickId) return; stickId = null; S.input.steer = 0; knob(0); }
  stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
  function hold(id, key) { var el = $(id); function set(on, e) { S.input[key] = on ? 1 : 0; el.classList.toggle('on', !!on); if (e) e.preventDefault(); } el.addEventListener('pointerdown', function (e) { try { el.setPointerCapture(e.pointerId); } catch (x) {} set(1, e); }); el.addEventListener('pointerup', function (e) { set(0, e); }); el.addEventListener('pointercancel', function (e) { set(0, e); }); el.addEventListener('contextmenu', function (e) { e.preventDefault(); }); }
  hold('tcgas', 'gas'); hold('tcbrake', 'brake'); hold('tcboost', 'boost');
  $('tcreset').addEventListener('click', function () { S.intent('reset'); });
  /* drag on the world to look around when stopped; a plain tap picks a showroom screen */
  var cv = $('stage'), drag = null;
  cv.addEventListener('pointerdown', function (e) { if (!S.driving()) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; S.input.looking = true; });
  cv.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 8) drag.moved = true; S.input.lookX -= dx * 0.006; S.input.lookY += dy * 0.004; });
  function dragEnd(e) { if (!drag || e.pointerId !== drag.id) return; if (!drag.moved) S.intent('pick', { x: e.clientX, y: e.clientY }); drag = null; S.input.looking = false; }
  cv.addEventListener('pointerup', dragEnd); cv.addEventListener('pointercancel', function () { drag = null; S.input.looking = false; });
  S.on('pick', function (i) { if (i >= 0 && MC.WORK[i]) openSite(i); });
  d.addEventListener('gesturestart', function (e) { e.preventDefault(); }); d.addEventListener('touchmove', function (e) { if (!e.target.closest('.sh-in,#page')) e.preventDefault(); }, { passive: false });

  /* ---------- HUD ---------- */
  var hdsp = $('hdsp'), hdwn = $('hdwn'), hdwd = $('hdwd'), hdarrow = $('hdarrow'), hdwl = $('hdwl'), hdn = $('hdn'), acc = 0, lastSp = -1, lastD = -1, lastT = -2;
  function hud(dt) {
    acc += dt; drawMini(); if (acc < 0.12) return; acc = 0;
    var sp = Math.round(Math.abs(S.car.speed) * 3.6); if (sp !== lastSp) { hdsp.textContent = sp; lastSp = sp; }
    if (S.target !== lastT) { lastT = S.target; hdwn.textContent = placeName(S.target); hdwl.textContent = S.target < 8 ? 'Next stop ' + (S.target + 1) + '/8' : 'Heading to'; }
    var dd = Math.round(S.targetDist / 5) * 5; if (dd !== lastD) { lastD = dd; hdwd.textContent = dd < 12 ? 'Here' : dd + ' m'; }
    hdarrow.style.transform = 'rotate(' + (-S.targetBearing * 57.2958).toFixed(0) + 'deg)';
  }
  S.on('frame', hud);
  function stampsUI() { hdn.textContent = S.stamps.length; }
  S.on('stamp', function (slug, n) { stampsUI(); var b = $('hdstamps'); b.classList.add('pop'); setTimeout(function () { b.classList.remove('pop'); }, 700); var t = $('hdtoast'); t.hidden = true; void t.offsetWidth; t.innerHTML = '<i>' + n + '</i>Stamp ' + n + ' of 8 collected'; t.hidden = false; setTimeout(function () { t.hidden = true; }, 2700); });
  stampsUI(); hdwn.textContent = placeName(S.target);
  $('hdprompt').onclick = function () { S.intent('open'); };
  $('hdway').onclick = function () { openMap(); }; $('hdmap').onclick = function () { openMap(); }; $('hdmenu').onclick = function () { openMenu(); }; $('hdstamps').onclick = function () { openMenu(); };
  $('hdbrand').onclick = function (e) { e.preventDefault(); openMenu(); };

  /* ---------- minimap and map (2D canvas, drawn from what the stage published in the store) ---------- */
  var base = null, BS = 2, mini = $('mini'), mg = mini.getContext('2d');
  function buildBaseMap() {
    var W = S.world, G = W.grid, w = Math.round(G.SW * BS), h = Math.round(G.SD * BS); base = d.createElement('canvas'); base.width = w; base.height = h; var g = base.getContext('2d'), im = g.createImageData(G.NX + 1, G.NZ + 1), i, n = (G.NX + 1) * (G.NZ + 1);
    for (i = 0; i < n; i++) { var hh = G.H[i], x = (i % (G.NX + 1)) / G.NX, r, gg, b; if (hh < W.waterY) { r = 47; gg = 110; b = 128; } else if (hh < W.waterY + 0.7) { r = 232; gg = 214; b = 170; } else { var k = Math.min(1, hh / 9); if (x < 0.42) { r = 96 + k * 40; gg = 150 + k * 20; b = 84; } else if (x < 0.68) { r = 188 + k * 20; gg = 176; b = 104; } else { r = 214; gg = 150 - k * 20; b = 104; } } im.data[i * 4] = r; im.data[i * 4 + 1] = gg; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255; }
    var tmp = d.createElement('canvas'); tmp.width = G.NX + 1; tmp.height = G.NZ + 1; tmp.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, w, h);
    g.lineCap = g.lineJoin = 'round'; function px(p) { return [(p.x - G.X0) * BS, (p.z - G.Z0) * BS]; }
    [[11, '#2B2118'], [6.5, '#F5EEDC']].forEach(function (s) { g.lineWidth = s[0]; g.strokeStyle = s[1]; W.roads.forEach(function (rd, ri) { g.beginPath(); rd.forEach(function (p, k) { var q = px(p); if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); if (ri === 0) g.closePath(); g.stroke(); }); });
    W.places.forEach(function (pl) { if (pl.kind !== 'side') return; var q = px({ x: pl.sx, z: pl.sz }); g.fillStyle = '#F5EEDC'; g.beginPath(); g.arc(q[0], q[1], pl.sr * BS * 0.8, 0, 6.3); g.fill(); });
  }
  function pin(g, x, y, r, label, fill, ink) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); g.fillStyle = ink; g.font = '400 ' + Math.round(r * 1.25) + 'px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y + r * 0.08); }
  var miniT = 0;
  function drawMini() {
    if (!base || (S.state !== 'driving' && S.state !== 'arriving')) return; var now = performance.now(); if (now - miniT < 66) return; miniT = now;
    var W = S.world, G = W.grid, cw = mini.width, c = cw / 2, zoom = 0.82, cx = (S.car.x - G.X0) * BS, cz = (S.car.z - G.Z0) * BS, phi = S.car.heading - Math.PI / 2;
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#2f6e80'; mg.fillRect(0, 0, cw, cw);
    mg.translate(c, c * 1.18); mg.rotate(phi); mg.scale(zoom, zoom); mg.translate(-cx, -cz); mg.drawImage(base, 0, 0);
    for (var i = 0; i < W.places.length; i++) { var pl = W.places[i], x = (pl.x - G.X0) * BS, z = (pl.z - G.Z0) * BS, done = i < 8 && S.stamps.indexOf(pl.slug) >= 0; mg.save(); mg.translate(x, z); mg.rotate(-phi); if (i === S.target) { mg.fillStyle = 'rgba(255,199,44,.4)'; mg.beginPath(); mg.arc(0, 0, 30, 0, 6.3); mg.fill(); } pin(mg, 0, 0, 17, i < 8 ? String(i + 1) : pl.name[0], done ? '#2fae86' : i < 8 ? '#FFC72C' : '#F5EEDC', done ? '#fff' : '#2B2118'); mg.restore(); }
    mg.setTransform(1, 0, 0, 1, 0, 0);
    // target on the rim when it is off the map
    var t = W.places[S.target]; if (t && S.targetDist * BS * zoom > c * 0.86) { var a = -S.targetBearing - Math.PI / 2; mg.fillStyle = '#FFC72C'; mg.beginPath(); mg.arc(c + Math.cos(a) * c * 0.88, c + Math.sin(a) * c * 0.88, 13, 0, 6.3); mg.fill(); }
    mg.translate(c, c * 1.18); mg.fillStyle = '#D43D2A'; mg.strokeStyle = '#fff'; mg.lineWidth = 5; mg.lineJoin = 'round'; mg.beginPath(); mg.moveTo(0, -24); mg.lineTo(16, 17); mg.lineTo(0, 8); mg.lineTo(-16, 17); mg.closePath(); mg.stroke(); mg.fill(); mg.setTransform(1, 0, 0, 1, 0, 0);
  }
  function pinCode(i) { return i < 8 ? i + 1 : ['S', 'PK', 'PA', 'C'][i - 8]; }
  function openMap() {
    if (!base || !S.go('map')) return; var m = $('map'), cvs = $('mapc'), g = cvs.getContext('2d'), W = S.world, G = W.grid; m.hidden = false;
    var sc = Math.min(cvs.width / base.width, cvs.height / base.height), ox = (cvs.width - base.width * sc) / 2, oy = (cvs.height - base.height * sc) / 2; g.fillStyle = '#2f6e80'; g.fillRect(0, 0, cvs.width, cvs.height); g.drawImage(base, ox, oy, base.width * sc, base.height * sc);
    var cx = ox + (S.car.x - G.X0) * BS * sc, cz = oy + (S.car.z - G.Z0) * BS * sc; g.save(); g.translate(cx, cz); g.rotate(Math.PI / 2 - S.car.heading); g.fillStyle = '#D43D2A'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 12); g.lineTo(0, 6); g.lineTo(-12, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
    $('mappins').innerHTML = W.places.map(function (pl, i) { var x = (ox + (pl.x - G.X0) * BS * sc) / cvs.width * 100, y = (oy + (pl.z - G.Z0) * BS * sc) / cvs.height * 100, done = i < 8 && S.stamps.indexOf(pl.slug) >= 0; return '<button type="button" data-i="' + i + '" class="' + (i < 8 ? '' : 'side') + (done ? ' done' : '') + '" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%" aria-label="Jump to ' + esc(placeName(i)) + '"><i>' + pinCode(i) + '</i><span>' + esc(placeName(i)) + '</span></button>'; }).join('');
    $('maplist').innerHTML = W.places.map(function (pl, i) { var done = i < 8 && S.stamps.indexOf(pl.slug) >= 0; return '<button type="button" data-i="' + i + '" class="' + (i < 8 ? '' : 'side') + (done ? ' done' : '') + '"><i>' + pinCode(i) + '</i><b>' + esc(placeName(i)) + '</b></button>'; }).join('');
  }
  function closeMap(silent) { $('map').hidden = true; if (!silent && S.state === 'map') S.go(S.near >= 0 ? 'arriving' : 'driving'); }
  $('mpx').onclick = function () { closeMap(); };
  $('maplist').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; closeMap(true); jump(+b.getAttribute('data-i')); };
  $('mappins').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; closeMap(true); jump(+b.getAttribute('data-i')); };
  function jump(i, open) { closeSheetDom(); S.intent('target', i); S.intent('jump', { i: i, open: !!open }); }

  /* ---------- sheets ---------- */
  var sheet = $('sheet'), shin = $('shin'), menu = $('menu'), mnin = $('mnin');
  function sheetSize() { S.sheet = narrow() ? { bottom: Math.round(Math.min(innerHeight * 0.62, innerHeight)) } : { side: Math.min(460, innerWidth) }; }
  var shTok = 0, mnTok = 0;
  function showSheet(html) { var tk = ++shTok; shin.innerHTML = html; sheet.hidden = false; shin.scrollTop = 0; sheetSize(); void sheet.offsetWidth; setTimeout(function () { if (tk === shTok) sheet.classList.add('in'); }, 20); }
  function closeSheetDom() { var tk = ++shTok; if (sheet.hidden) return; sheet.classList.remove('in'); setTimeout(function () { if (tk === shTok) sheet.hidden = true; }, 660); }
  $('shx').onclick = function () { S.intent('close'); };
  S.on('open', function (i) {
    if (i < 0) { closeSheetDom(); try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) {} return; }
    try { history.replaceState(null, '', location.pathname + location.search + '#/go/' + SLUGS[i]); } catch (e) {}
    showSheet(i < 8 ? stepHTML(i) : i === 8 ? showroomHTML() : i === 9 ? packagesHTML() : i === 10 ? papersHTML() : contactHTML());
  });
  function chips(list) { return '<ol class="chips">' + list.map(function (t, i) { return '<li><b>' + (i + 1) + '</b>' + esc(t) + '</li>'; }).join('') + '</ol>'; }
  function cards(list, cls) { return '<div class="cards">' + list.map(function (p) { return '<div class="card ' + (cls || '') + '"><h4>' + esc(p.name) + '</h4><p>' + esc(p.text) + '</p></div>'; }).join('') + '</div>'; }
  function contactBtns(text) { return '<a class="btn btn-teal" target="_blank" rel="noopener" href="' + wa(text) + '">WhatsApp ' + esc(C.PHONE_LABEL) + '</a>'; }
  function stepHTML(i) {
    var s = MC.STEPS[i], n = S.stamps.length, nxt = (i + 1) % 8, fresh = S._fresh === s.slug; S._fresh = null;
    var h = '<p class="sh-k">Step ' + (i + 1) + ' of 8 · ' + esc(s.full) + '</p><h2 class="sh-t">' + esc(s.name) + '</h2><p class="sh-n">' + esc(s.nick) + '</p>';
    h += '<div class="stamp' + (fresh ? ' new' : '') + '"><i>' + (i + 1) + '</i>Stamp collected · ' + n + ' of 8</div>';
    h += '<p class="sh-big">' + esc(s.headline.join(' ')) + '</p><h3 class="sh-h">' + esc(s.aboutHead) + '</h3>' + s.about.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + chips(s.stops);
    if (s.papers) h += '<h3 class="sh-h">' + esc(s.papersTitle) + '</h3>' + cards(s.papers);
    h += '<div class="acts">';
    h += i < 7 ? '<button class="btn btn-go" type="button" data-next="' + nxt + '">Drive to next: ' + esc(MC.STEPS[nxt].name) + '</button>' : '<button class="btn btn-go" type="button" data-next="9">Drive to Packages</button>';
    h += contactBtns('Hi Mind Curator Studio, I would like a free sample homepage.') + '</div>';
    if (i === 0 || i === 1) h += '<div class="acts"><button class="btn btn-line" type="button" data-jump="8">See the live websites</button></div>';
    if (i === 2 || i === 5 || i === 6) h += '<div class="acts"><button class="btn btn-line" type="button" data-jump="10">See all 4 documents</button></div>';
    if (i === 4 || i === 7) h += '<div class="acts"><button class="btn btn-line" type="button" data-jump="9">See the packages</button></div>';
    return h;
  }
  S.on('stamp', function (slug) { S._fresh = slug; });
  function pkgCards() { return '<div class="cards">' + MC.PACKAGES.map(function (p) { var care = !p.inr; return '<div class="card ' + (p.id === 'premium' ? 'dk' : care ? 'yl' : '') + '"><h4>' + esc(p.name) + '</h4><div class="pr">' + (care || !C.SHOW_PRICES ? esc(p.quote || 'Ask for a quote') : esc(p.inr) + '<small>/ ' + esc(p.usd) + '</small>') + '</div><p>' + esc(p.sub) + '</p><ul><li>' + esc(p.l) + '</li><li>' + esc(p.r) + '</li></ul></div>'; }).join('') + '</div>'; }
  function packagesHTML() { return '<p class="sh-k">Side stop · Packages</p><h2 class="sh-t">Packages</h2><p class="sh-n">Three builds and a care plan</p>' + pkgCards() + '<p>' + esc(MC.CARE) + '</p><p>Every project starts with a free sample homepage. Revision rounds are part of the package: Basic includes 1 revision, Advance includes 2 revisions.</p><div class="acts">' + contactBtns('Hi Mind Curator Studio, I would like to talk about a website package.') + '<button class="btn btn-line" type="button" data-next="-1">Back to the road</button></div>'; }
  function docCards() { return '<div class="cards">' + MC.DOCS.map(function (dc, i) { return '<div class="card"><h4>' + dc.n + '. ' + esc(dc.name) + '</h4><p>' + esc(MC.DOCTEXT[i]) + '</p></div>'; }).join('') + '</div>'; }
  function papersHTML() { return '<p class="sh-k">Side stop · Papers</p><h2 class="sh-t">Papers</h2><p class="sh-n">Everything in writing</p><h3 class="sh-h">The 4 documents</h3>' + docCards() + '<h3 class="sh-h">Two ways to work</h3>' + cards(MC.PATHS, 'dk') + '<div class="acts"><button class="btn btn-line" type="button" data-next="-1">Back to the road</button></div>'; }
  function contactLinks() { return '<div class="links"><a target="_blank" rel="noopener" href="' + WA + '">WhatsApp<span>' + esc(C.PHONE_LABEL) + '</span></a><a href="tel:+' + C.WHATSAPP + '">Call<span>' + esc(C.PHONE_LABEL) + '</span></a><a href="' + MAIL + '">Email<span>' + esc(C.EMAIL) + '</span></a><a target="_blank" rel="noopener" href="' + IG + '">Instagram<span>@' + esc(C.INSTAGRAM) + '</span></a></div>'; }
  function contactHTML() { return '<p class="sh-k">Side stop · Contact</p><h2 class="sh-t">Contact</h2><p class="sh-n">Mind Curator Studio, Hyderabad</p><p style="margin-top:16px">' + esc(MC.FACTS[1]) + ' ' + esc(MC.FACTS[2]) + '</p>' + contactLinks() + '<div class="acts"><button class="btn btn-line" type="button" data-next="-1">Back to the road</button></div>'; }
  function shots(lazy) { return '<div class="shots">' + MC.WORK.map(function (w, i) { return '<a href="' + esc(w.url) + '" target="_blank" rel="noopener" data-site="' + i + '"><img ' + (lazy ? 'loading="lazy" ' : '') + 'src="' + esc(w.img) + '?v=' + V + '" width="960" height="600" alt="Screenshot of ' + esc(w.title) + '"><b>' + esc(w.title) + '</b></a>'; }).join('') + '</div>'; }
  function showroomHTML() { return '<p class="sh-k">Side stop · Showroom</p><h2 class="sh-t">Showroom</h2><p class="sh-n">' + MC.WORK.length + ' live websites</p><p style="margin-top:14px">' + esc(MC.STEPS[0].storiesIntro) + ' Tap a screen in the world, or pick one here. Each opens the live site.</p>' + shots(true) + '<div class="acts"><button class="btn btn-line" type="button" data-next="-1">Back to the road</button></div>'; }
  function openSite(i) { var w = MC.WORK[i]; if (S.state !== 'panel') { if (S.near !== 8) return; S.intent('open'); } setTimeout(function () { showSheet('<p class="sh-k">Showroom · Live website ' + (i + 1) + ' of ' + MC.WORK.length + '</p><h2 class="sh-t" style="font-size:clamp(30px,3.4vw,42px)">' + esc(w.title) + '</h2><div class="site"><img src="' + esc(w.img) + '?v=' + V + '" width="960" height="600" alt="Screenshot of ' + esc(w.title) + '"></div><p>' + esc(w.desc || w.line || '') + '</p><div class="acts"><a class="btn btn-go" target="_blank" rel="noopener" href="' + esc(w.url) + '">Open the live site</a><button class="btn btn-line" type="button" data-all="1">All ' + MC.WORK.length + ' websites</button></div>'); }, S.state === 'panel' ? 0 : 80); }
  shin.addEventListener('click', function (e) {
    var b = e.target.closest('[data-next],[data-jump],[data-all]'); if (!b) return;
    if (b.hasAttribute('data-all')) return showSheet(showroomHTML());
    if (b.hasAttribute('data-jump')) return jump(+b.getAttribute('data-jump'), true);
    var n = +b.getAttribute('data-next'); S.intent('next', n < 0 ? null : n);
  });

  /* ---------- menu ---------- */
  function menuHTML() {
    var h = '<p class="sh-k">Menu</p><h2 class="sh-t" style="font-size:44px">Jump to</h2><div class="jump" id="mnjump">';
    MC.STEPS.forEach(function (s, i) { h += '<button type="button" data-i="' + i + '" class="' + (S.stamps.indexOf(s.slug) >= 0 ? 'done' : '') + '"><i>' + (i + 1) + '</i>' + esc(s.name) + '</button>'; });
    SIDE.forEach(function (s, i) { h += '<button type="button" data-i="' + (8 + i) + '" class="side"><i>' + s[1][0] + '</i>' + s[1] + '</button>'; });
    h += '</div><div class="acts" style="margin-top:12px"><button class="btn btn-line" type="button" id="mnmap">Open the map</button></div>';
    h += '<h3 class="sh-h">Vehicle</h3><div class="seg" id="mnveh"></div>';
    h += '<h3 class="sh-h">Picture quality</h3><div class="seg" id="mnq">' + ['auto', 'high', 'mid', 'low'].map(function (q) { return '<button type="button" data-q="' + q + '" aria-pressed="' + (S.quality === q) + '">' + q[0].toUpperCase() + q.slice(1) + '</button>'; }).join('') + '</div>';
    h += '<h3 class="sh-h">Contact</h3>' + contactLinks();
    h += '<div class="acts"><button class="btn" type="button" id="mnpage">Read as a page</button></div>';
    h += '<h3 class="sh-h">Controls</h3><p>' + (coarse ? 'Steer with the pad on the left. Gas, brake and boost are on the right. Reset puts you back on the road. Drag the view to look around when stopped.' : 'W A S D or the arrow keys to drive. Space brakes hard, Shift boosts, R puts you back on the road, E or Enter opens a stop, M opens the map, Esc closes. Drag the view to look around when stopped. A gamepad works too.') + '</p>';
    return h;
  }
  function openMenu() {
    if (S.state === 'menu') return closeMenu(); if (S.state === 'panel') S.intent('close'); menuFrom = S.state === 'start' ? 'start' : 'drive';
    if (!S.go('menu')) { if (S.state === 'panel') { setTimeout(openMenu, 60); } return; }
    mnin.innerHTML = menuHTML(); vehButtons($('mnveh')); menu.hidden = false; mnin.scrollTop = 0; var tk = ++mnTok; void menu.offsetWidth; setTimeout(function () { if (tk === mnTok) menu.classList.add('in'); }, 20);
    $('mnjump').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; closeMenu(true); jump(+b.getAttribute('data-i'), true); };
    $('mnq').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.intent('quality', b.getAttribute('data-q')); [].forEach.call(this.children, function (c) { c.setAttribute('aria-pressed', c === b); }); };
    $('mnpage').onclick = function () { closeMenu(true); showPage(); }; $('mnmap').onclick = function () { closeMenu(); setTimeout(openMap, 30); };
  }
  var menuFrom = 'drive';
  function closeMenu(silent) { var tk = ++mnTok; menu.classList.remove('in'); setTimeout(function () { if (tk === mnTok) menu.hidden = true; }, 660); if (S.state === 'menu') { if (menuFrom === 'start' && !silent) S.go('start'); else { S.state = 'driving'; S.emit('state', S.near >= 0 ? (S.state = 'arriving') : 'driving', 'menu'); } } }
  $('mnx').onclick = function () { closeMenu(); };

  /* ---------- the plain page: every step, package, paper and contact; also the fallback ---------- */
  var pageFrom = 'start';
  function pageHTML(note) {
    var h = '<div class="pg"><div class="pg-top"><b>Mind Curator Studio</b>' + (S.noGL ? '' : '<button class="btn btn-go" type="button" id="pgback" style="min-height:48px;font-size:15px">Back to the drive</button>') + '</div>';
    if (note) h += '<p class="note">' + esc(note) + '</p>';
    h += '<h1>How your website gets made, in eight steps.</h1>' + MC.FACTS.map(function (f) { return '<p>' + esc(f) + '</p>'; }).join('');
    h += '<div class="acts" style="justify-content:flex-start"><a class="btn btn-teal" style="flex:0 1 auto" target="_blank" rel="noopener" href="' + wa('Hi Mind Curator Studio, I would like a free sample homepage.') + '">WhatsApp ' + esc(C.PHONE_LABEL) + '</a></div>';
    h += '<h2 id="pg-steps">The eight steps</h2>';
    MC.STEPS.forEach(function (s, i) { h += '<div class="step"><small>Step ' + (i + 1) + ' of 8 · ' + esc(s.nick) + '</small><h3>' + esc(s.full) + '</h3><p><b>' + esc(s.aboutHead) + '</b></p>' + s.about.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + chips(s.stops) + '</div>'; });
    h += '<h2 id="pg-packages">Packages</h2>' + pkgCards() + '<p>' + esc(MC.CARE) + '</p>';
    h += '<h2 id="pg-papers">The 4 documents</h2>' + docCards() + '<h2>Two ways to work</h2>' + cards(MC.PATHS, 'dk');
    h += '<h2 id="pg-work">' + MC.WORK.length + ' live websites</h2>' + shots(true);
    h += '<h2 id="pg-contact">Contact</h2><p>Mind Curator Studio, Hyderabad, India.</p>' + contactLinks() + '</div>';
    return h;
  }
  function showPage(note) {
    var p = $('page'); if (S.state !== 'failed') { if (S.state === 'panel') S.intent('close'); pageFrom = S.state === 'start' || S.state === 'loading' ? 'start' : 'drive'; if (!S.go('page')) { S.state = 'page'; S.emit('state', 'page'); } }
    p.innerHTML = pageHTML(note); p.hidden = false; p.scrollTop = 0; var b = $('pgback'); if (b) b.onclick = hidePage; try { p.focus({ preventScroll: true }); } catch (e) {}
  }
  function hidePage() { $('page').hidden = true; if (pageFrom === 'start') { S.state = 'start'; S.emit('state', 'start', 'page'); $('start').hidden = false; } else { S.state = S.near >= 0 ? 'arriving' : 'driving'; S.emit('state', S.state, 'page'); } }
  addEventListener('hashchange', function () { var m = /^#\/go\/([a-z-]+)/.exec(location.hash), i = m ? SLUGS.indexOf(m[1]) : -1; if (i >= 0 && booted && S.open !== i && S.state !== 'failed') { if (S.state === 'page') hidePage(); if (S.state === 'menu') closeMenu(true); closeMap(true); jump(i, true); } });
  addEventListener('resize', function () { if (S.state === 'panel') sheetSize(); });

  MC.UI = { openMenu: openMenu, openMap: openMap, showPage: showPage, jump: jump };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})();
