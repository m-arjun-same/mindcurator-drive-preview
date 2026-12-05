/* Mind Curator Studio — drive: the store. Plain JS, no framework.
   It is the only bridge between the page (DOM) and the stage (three.js):
   the DOM writes input and intents here, the stage reads them every frame and writes back what it measured.
   Game states are a small state machine: loading → start → driving ⇄ arriving → panel, plus map, menu, page and failed. */
(function () {
  'use strict';
  var MC = window.MC = window.MC || {};
  var STATES = {
    loading: ['start', 'driving', 'panel', 'page', 'failed'],
    start: ['driving', 'page', 'menu'],
    driving: ['arriving', 'panel', 'map', 'menu', 'page', 'start'],
    arriving: ['driving', 'panel', 'map', 'menu', 'page'],
    panel: ['driving', 'arriving', 'panel', 'page', 'menu', 'map'],
    map: ['driving', 'arriving', 'panel', 'page', 'menu'],
    menu: ['driving', 'arriving', 'start', 'panel', 'page', 'map'],
    page: ['driving', 'arriving', 'start', 'failed', 'menu', 'page'],
    failed: ['page']
  };
  var subs = {}, S = MC.Store = {
    state: 'loading', prev: 'loading',
    progress: 0, stage: '',
    /* input: written by keyboard / touch / gamepad handlers, read by the car */
    input: { steer: 0, gas: 0, brake: 0, hand: 0, boost: 0, lookX: 0, lookY: 0, looking: false },
    /* intents: one-shot requests from the page, consumed by the stage */
    intents: [],
    /* measured by the stage, read by the HUD */
    car: { x: 0, z: 0, y: 0, heading: 0, speed: 0, onRoad: true },
    near: -1,            // index of the place whose ring the car is in, or -1
    open: -1,            // index of the place whose panel is open, or -1
    target: 0,           // index of the waypoint place
    targetDist: 0, targetBearing: 0,
    stamps: [],          // collected step slugs
    vehicle: 'van', quality: 'auto', tier: 2, touch: false, noGL: false, fps: 0,
    on: function (k, f) { (subs[k] = subs[k] || []).push(f); return S; },
    emit: function (k, a, b) { var l = subs[k]; if (l) for (var i = 0; i < l.length; i++) l[i](a, b); },
    set: function (k, v) { if (S[k] === v) return; var o = S[k]; S[k] = v; S.emit(k, v, o); },
    can: function (to) { return STATES[S.state] && STATES[S.state].indexOf(to) >= 0; },
    go: function (to) { if (to === S.state) return true; if (!S.can(to)) return false; S.prev = S.state; S.state = to; S.emit('state', to, S.prev); return true; },
    intent: function (type, data) { S.intents.push({ type: type, data: data }); },
    driving: function () { return S.state === 'driving' || S.state === 'arriving'; }
  };
  try { var st = JSON.parse(localStorage.getItem('mcd-stamps') || '[]'); if (Array.isArray(st)) S.stamps = st.filter(function (x) { return typeof x === 'string'; }); var v = localStorage.getItem('mcd-veh'); if (v === 'van' || v === 'suv' || v === 'convertible') S.vehicle = v; var q = localStorage.getItem('mcd-q'); if (q === 'high' || q === 'mid' || q === 'low' || q === 'auto') S.quality = q; } catch (e) {}
  S.save = function () { try { localStorage.setItem('mcd-stamps', JSON.stringify(S.stamps)); localStorage.setItem('mcd-veh', S.vehicle); localStorage.setItem('mcd-q', S.quality); } catch (e) {} };
})();
