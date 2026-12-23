// galaxy.js — the Galaxy view: fly out of the solar system through the stars
// Gaia has mapped, and back.
//
// One level above the System view.  It is not a Cesium scene: 416,000 points
// and a sky picture need only a small WebGL program of their own, on a canvas
// laid over the System view while that view's render loop is paused.
//
//   • Each star is a point at its measured place (parsecs, galactic frame, the
//     Sun at the origin).  The shader works out how bright it would look from
//     the camera, so flying toward a star brightens it as it really would.
//   • Out to about 80 light-years that brightness is true.  Farther out the
//     exposure rises with distance, or the mapped stars would fade to nothing
//     as they shrink to a patch; the intro text says so.
//   • The backdrop is ESA's all-sky picture from Gaia.  It is the view from the
//     Sun, so it fades out as the camera leaves the Sun's neighbourhood.
//   • A black hole cannot be seen.  Each is marked with a ring, and up close
//     drawn as a dark disc with its star circling it, labelled "not to scale".
//
// The star file and what is in it: src/galaxy-data.js, tools/galaxy/.

import { decodeStars, tint, STOPS, TOUR, stayFor, stopRank, findRank, stopById, holeCaption, sunCaption, fmtLy, fmtSpeed, PICTURES, pictureById, placePicture, slug, starCaption, galaxyCaption, LY_PER_PC as LY } from './galaxy-data.js';
import { decodeGalaxies, galaxyTint, cosmosCaption, COSMOS_FROM_LY } from './cosmos-data.js';
import { writeHash } from './deeplink.js';

const $ = (id) => document.getElementById(id);
const BASE = import.meta.env.BASE_URL;
const MIN_R = 0.004, MAX_R = 750e6 / LY;         // how close and how far the camera may go, parsecs
const HOME_R = 14 / LY, START_R = 0.25 / LY, OUT_R = 12000 / LY;
const FAR_R = 560e6 / LY;                            // "Fly out" a second time: far enough to take in every galaxy in the map
const STARS_END = 10000;                             // parsecs: past this range the black holes and star names are one dot, and are left out
const GALAXIES_FROM = 20000;                         // parsecs: the range at which the galaxies begin to show
// How fast the exposure rises with distance; the largest and smallest star in pixels; how much the widest views are dimmed.
const TUNE = { k: 2.2, big: 7, small: 1.1, fade: 0.65 };
const RINGS = [1, 10, 100, 1000, 10000, 1e5, 1e6, 1e7, 1e8];   // light-years, drawn in the galactic plane round the Sun
const VIOLET = '#C39BFF';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const ease = (x) => x * x * (3 - 2 * x);

const STAR_VS = `
  attribute vec3 aPos; attribute float aMag; attribute vec3 aCol;
  uniform mat4 uVP; uniform vec3 uCam; uniform float uDpr, uLim, uMax, uMin, uGain;
  varying vec4 vCol;
  void main() {
    float d = max(distance(aPos, uCam), 1e-7);                 // parsecs from the camera
    float m = aMag + 5.0 * log(d) / log(10.0) - 5.0;            // how bright it looks from here
    float b = pow(10.0, -0.4 * (m - uLim));                     // 1 at the faintest star shown at full strength
    gl_Position = uVP * vec4(aPos, 1.0);
    if (b < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = uDpr * clamp(2.1 * pow(b, 0.25), uMin, uMax);
    vCol = vec4(aCol, clamp(b, 0.0, 1.0) * uGain);
  }`;
const STAR_FS = `
  precision mediump float; varying vec4 vCol;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float core = exp(-r * r * 5.0), halo = 0.2 * exp(-r * r * 1.4) * (1.0 - r);
    gl_FragColor = vec4(mix(vCol.rgb, vec3(1.0), core * 0.55) * (core + halo) * vCol.a, 1.0);
  }`;
// The sky: an all-sky picture in galactic coordinates, the galactic centre in the middle.
// A telescope picture: a flat sheet hung in space (galaxy-data.js: PICTURES), added to the light
// behind it, so its black sky costs nothing, and faded out toward its edges.
const PIC_VS = 'attribute vec2 aXY; uniform mat4 uVP; uniform vec3 uC, uR, uT; varying vec2 vUV; void main() { vUV = aXY * 0.5 + 0.5; gl_Position = uVP * vec4(uC + aXY.x * uR + aXY.y * uT, 1.0); }';
const PIC_FS = `
  precision mediump float;
  uniform sampler2D uPic; uniform float uGain, uRound; varying vec2 vUV;
  void main() {
    vec2 e = min(vUV, 1.0 - vUV);
    float a = smoothstep(0.0, 0.06, e.x) * smoothstep(0.0, 0.06, e.y);
    // a picture that is all stars to its edges (the middle of a round cluster) fades out in a circle: a square of stars looks like a mistake
    a = mix(a, 1.0 - smoothstep(0.5, 1.0, length(vUV * 2.0 - 1.0)), uRound);
    gl_FragColor = vec4(texture2D(uPic, vec2(vUV.x, 1.0 - vUV.y)).rgb * a * uGain, 1.0);
  }`;
const SKY_VS = 'attribute vec2 aXY; varying vec2 vXY; void main() { vXY = aXY; gl_Position = vec4(aXY, 0.0, 1.0); }';
const SKY_FS = `
  precision highp float; varying vec2 vXY;
  uniform vec3 uS, uU, uF; uniform vec2 uTan; uniform float uGain; uniform sampler2D uSky;
  void main() {
    vec3 d = normalize(uF + vXY.x * uTan.x * uS + vXY.y * uTan.y * uU);
    vec2 uv = vec2(0.5 - atan(d.y, d.x) / 6.2831853, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / 3.14159265);
    gl_FragColor = vec4(texture2D(uSky, uv).rgb * uGain, 1.0);
  }`;

/**
 * pause()   stop whatever scene is rendering underneath; returns a function that starts it again
 * onHide()  called after the view closes (main restores the address bar)
 */
export function initGalaxyView({ pause, onHide }) {
  const box = $('galaxyContainer'), cvs = $('galaxy-stars'), ovl = $('galaxy-overlay'), ctx = ovl.getContext('2d');
  const elDist = $('galaxy-dist'), elSpeed = $('galaxy-speed'), elCap = $('galaxy-caption'), elStatus = $('galaxy-status');
  const elAttr = $('galaxy-attr'), attrBase = elAttr.textContent;
  const elIntroStars = $('galaxy-intro-stars'), elIntroFar = $('galaxy-intro-far'), elOut = $('galaxy-out'), elHome = $('galaxy-home');
  let wasFar = false;
  try { if (!window.matchMedia('(pointer: coarse)').matches) document.querySelector('.galaxy-hint-more').textContent = 'click a name to fly to it'; } catch { /* keep "tap" */ }
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  let visible = false, resume = null, raf = 0;
  let data = null, loading = null;                 // { count, pos, mag, col, names, byName, holes, places }
  let cosmosAsked = false, cosmosFailed = false;
  let cosmos = null;                               // the galaxies, once they have come: { count, pos, mag, col, names, byName }
  let gl = null, G = null, skyImg = null;           // G: the programs, buffers and uniform slots of the live context
  const cam = { focus: [0, 0, 0], range: HOME_R, yaw: 2.2, pitch: 0.32 };
  let W = 0, H = 0, dpr = 1, eye = [0, 0, 0], basis = null;
  const VP = new Float32Array(16);
  let flight = null, focusId = 'sun', idle = false, pendingStop = null;
  let prev = 0, lastD = null, speed = 0, lastWords = 0, skyDim = 1;

  // ---- the stops ----
  const stopsEl = $('galaxy-stops');
  for (const s of STOPS) {
    // the telescope pictures are a second group, under their own heading, and the galaxies (pictures of them, and clusters) a third
    const group = s.at.galaxy || pictureById(s.at.picture)?.galaxy ? ['galaxies', 'Galaxies'] : s.at.picture ? ['pictures', 'Telescope pictures'] : null;
    if (group && !stopsEl.querySelector(`.galaxy-label-${group[0]}`)) { const h = document.createElement('div'); h.className = `galaxy-label galaxy-label-group galaxy-label-${group[0]}`; h.textContent = group[1]; stopsEl.appendChild(h); }
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'galaxy-stop'; b.dataset.stop = s.id; b.textContent = s.label; b.setAttribute('aria-pressed', String(s.id === 'sun'));
    b.addEventListener('click', () => flyToStop(s.id));
    stopsEl.appendChild(b);
  }
  // The list scrolls inside itself (a row across the top on a phone, a column otherwise).  `bring` puts
  // one of its children at the start of what shows; `reveal` does that only when the child is out of sight.
  const rowwise = () => getComputedStyle(stopsEl).flexDirection === 'row';
  // (The search box stays put at the head of the list while the rest scrolls under it: a child is in
  // sight only if it is clear of the box.)
  const findBox = stopsEl.querySelector('.galaxy-find');
  function bring(el) {
    if (!el || !el.offsetWidth) return;
    const first = el === stopsEl.firstElementChild || el === stopsEl.querySelector('.galaxy-label') || el === stopsEl.querySelector('button');
    stopsEl.scrollTo({ [rowwise() ? 'left' : 'top']: first ? 0 : (rowwise() ? el.offsetLeft - stopsEl.offsetLeft - findBox.offsetWidth - 18 : el.offsetTop - findBox.offsetHeight - 6), behavior: reduced() ? 'auto' : 'smooth' });
  }
  function reveal(el) {
    if (!el || !el.offsetWidth) return;
    const a = el.getBoundingClientRect(), b = stopsEl.getBoundingClientRect(), row = rowwise();
    if (a.left < b.left + (row ? findBox.offsetWidth : 0) - 1 || a.right > b.right + 1 || a.top < b.top + (row ? 0 : findBox.offsetHeight) - 1 || a.bottom > b.bottom + 1) bring(el);
  }
  const markStop = () => { stopsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stop === focusId))); reveal(stopsEl.querySelector(`button[data-stop="${focusId}"]`)); tripWords(); };
  const P = (i) => [data.pos[3 * i], data.pos[3 * i + 1], data.pos[3 * i + 2]];
  // The telescope pictures: where each hangs, its image once it has arrived, and its texture.
  const pics = PICTURES.map((p) => ({ ...p, ...placePicture(p), img: null, tex: null }));
  const picOf = (stop) => pics.find((p) => p.id === stop.at.picture) || null;
  const picOfGalaxy = Object.fromEntries(pics.filter((p) => p.galaxy).map((p) => [p.galaxy, p]));
  // A stop out among the galaxies (a cluster, or a picture of a galaxy) has to wait for the galaxies to load.
  const needsGalaxies = (stop) => !!(stop && (stop.at.galaxy || picOf(stop)?.galaxy));
  const GP = (i) => [cosmos.pos[3 * i], cosmos.pos[3 * i + 1], cosmos.pos[3 * i + 2]];
  // Anything the view puts a name on can be flown to: a tap on the name, or a link (#galaxy=deneb).  The
  // ones in STOPS have their own captions; for the rest a stop is made on the spot, and `adhoc` is the
  // one made last (the one the view is at, when it is at one).
  let adhoc = null;
  const stopOf = (id) => (adhoc && adhoc.id === id ? adhoc : stopById(id));
  function resolve(id) {
    const key = String(id).toLowerCase(), listed = stopById(key);
    if (listed) return listed;
    if (!data) return null;
    const star = data.bySlug[key];
    if (star) return { id: key, label: star, at: { star }, range: 2.5, caption: starCaption(star, data.mag[data.byName[star]]), adhoc: true };
    const k = data.holes.findIndex((h) => slug(h.n) === key);
    if (k === 0) return stopById('black-hole');
    if (k > 0) return { id: key, label: data.holes[k].n, at: { hole: k }, range: 1.2, adhoc: true };
    const galaxy = cosmos && cosmos.bySlug[key];
    if (!galaxy) return null;
    const own = STOPS.find((t) => t.at.galaxy === galaxy || pictureById(t.at.picture)?.galaxy === galaxy);
    return own || { id: key, label: galaxy, at: { galaxy }, range: /Cluster$/.test(galaxy) ? 6e6 : 1.2e5, caption: galaxyCaption(galaxy, cosmos.count), adhoc: true };
  }
  const placeOf = (stop) => (stop.at.galaxy ? (cosmos && cosmos.byName[stop.at.galaxy] != null ? GP(cosmos.byName[stop.at.galaxy]) : null) : stop.at.picture ? picOf(stop)?.center : stop.at.place ? data.places[stop.at.place] : stop.at.hole != null ? data.holes[stop.at.hole]?.p : data.byName[stop.at.star] != null ? P(data.byName[stop.at.star]) : null);

  // ---- find: the box at the head of the list narrows it as you type ----
  // It matches the stops by their labels and their other names (M31, Eagle Nebula), and, past the list,
  // anything else the map has a name for: 782 stars, the other black holes, the named galaxies with no
  // stop of their own.  Enter flies to the best match (the one outlined); Esc clears the box.
  const elFind = $('galaxy-find');
  const elFound = document.createElement('div'); elFound.id = 'galaxy-found'; elFound.hidden = true; stopsEl.appendChild(elFound);
  let findFirst = null;
  const listedStar = new Set(STOPS.map((t) => t.at.star).filter(Boolean));
  function others(q) {
    const out = [];
    const add = (name, go) => { const r = findRank(name, q); if (r >= 0) out.push({ name, go, r }); };
    if (data) {
      for (const key of Object.keys(data.bySlug)) { const name = data.bySlug[key]; if (!listedStar.has(name) && !stopById(key)) add(name, key); }
      data.holes.forEach((h, k) => { if (k > 0) add(h.n, slug(h.n)); });
    }
    if (cosmos) for (const key of Object.keys(cosmos.bySlug)) { const name = cosmos.bySlug[key]; if (!stopById(key) && !STOPS.some((t) => t.at.galaxy === name || pictureById(t.at.picture)?.galaxy === name)) add(name, key); }
    return out.sort((a, b) => a.r - b.r || a.name.localeCompare(b.name)).slice(0, 8);
  }
  function find() {
    const q = elFind.value.trim(), on = q.length > 0, was = stopsEl.classList.contains('galaxy-finding');
    if (on && !was && !rowwise()) stopsEl.style.minWidth = `${stopsEl.offsetWidth}px`;   // the panel keeps its width while its longer names are out of it
    if (!on) stopsEl.style.minWidth = '';
    stopsEl.classList.toggle('galaxy-finding', on);
    let best = null;
    for (const b of stopsEl.querySelectorAll('button[data-stop]')) {
      const r = on ? stopRank(stopById(b.dataset.stop), q) : 0;
      b.hidden = on && r < 0; b.classList.remove('galaxy-first');
      if (on && r >= 0 && (!best || r < best.r)) best = { el: b, go: b.dataset.stop, r };
    }
    // a group's heading goes when every stop under it has
    for (const h of stopsEl.querySelectorAll('.galaxy-label')) {
      let any = !on;
      for (let n = h.nextElementSibling; n && !any && !n.classList.contains('galaxy-label') && n !== elFound; n = n.nextElementSibling) any = !n.hidden;
      h.hidden = !any;
    }
    elFound.textContent = '';
    const more = on && q.length >= 2 ? others(q) : [];
    if (more.length) {
      const h = document.createElement('div'); h.className = 'galaxy-label galaxy-label-group'; h.textContent = 'Also in the map'; elFound.appendChild(h);
      for (const m of more) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'galaxy-stop'; b.dataset.go = m.go; b.textContent = m.name;
        b.addEventListener('click', () => pick(m.go));
        elFound.appendChild(b);
        if (!best || m.r < best.r) best = { el: b, go: m.go, r: m.r };
      }
    } else if (on && !best) {
      const none = document.createElement('div'); none.className = 'galaxy-label galaxy-label-group galaxy-none';
      none.textContent = q.length < 2 || (data && cosmos) ? 'Nothing by that name' : 'Still loading the names…';
      elFound.appendChild(none);
    }
    elFound.hidden = !elFound.firstChild;
    findFirst = best ? best.go : null;
    if (best) best.el.classList.add('galaxy-first');
    if (on !== was || on) stopsEl.scrollTo({ left: 0, top: 0 });
  }
  function clearFind() { if (!elFind.value && !stopsEl.classList.contains('galaxy-finding')) return; elFind.value = ''; find(); markStop(); }   // the list is whole again: its pressed stop comes back into sight
  // A result was chosen: the list goes back to whole (its pressed stop comes into sight), and the keyboard goes away on a phone.
  function pick(go) { clearFind(); if (document.activeElement === elFind) cvs.focus({ preventScroll: true }); flyToStop(go); }
  elFind.addEventListener('input', find);
  elFind.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (findFirst) pick(findFirst); } });
  stopsEl.addEventListener('click', (e) => { if (e.target.closest('button[data-stop]')) clearFind(); });   // a stop picked from a narrowed list

  // ---- the tour: the sights in TOUR, one after another, hands-free ----
  // `trip` is where it has got to: which stop, and whether it is on the way there ('fly'), there ('stay',
  // with `left` seconds to go) or held up until the galaxies have loaded ('wait').  After the last stop it
  // flies home and ends.  Any hand on the view, or on another button, ends it where it is.
  const elTour = $('galaxy-tour');
  let trip = null, tripPace = 1, tripAsked = false, tripCut = false;   // tripCut: it was stopped part-way, so the button offers to go on
  const tripAt = () => TOUR.indexOf(focusId);
  const tripMore = () => tripCut && tripAt() >= 0 && tripAt() < TOUR.length - 1;
  function tripWords() {
    const on = !!trip, more = !on && tripMore();
    const stop = on ? `■ Stop the tour · ${trip.i < TOUR.length ? `${trip.i + 1} of ${TOUR.length}` : 'heading home'}` : '';
    elTour.querySelector('.gt-wide').textContent = on ? stop : more ? '▶ Go on with the tour' : '▶ Take the tour';
    elTour.querySelector('.gt-narrow').textContent = on ? stop : more ? '▶ Go on' : '▶ Tour';
    elTour.setAttribute('aria-pressed', String(on));
    box.classList.toggle('galaxy-on-tour', on);
  }
  // Hands-free means nobody is touching the screen, and a phone left alone goes dark in a minute or two:
  // the tour asks the screen to stay on while it runs (where the browser has a way to ask), and lets go after.
  let awake = null;
  function stayAwake(on) {
    try {
      if (on && !awake && navigator.wakeLock) navigator.wakeLock.request('screen').then((lock) => { if (trip && !awake) awake = lock; else lock.release().catch(() => {}); }).catch(() => {});
      else if (!on && awake) { awake.release().catch(() => {}); awake = null; }
    } catch { /* no way to ask here: the screen keeps its own time */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && trip) { awake = null; stayAwake(true); } });   // the browser drops the lock when the page is hidden
  function endTrip(done = false) { if (!trip) return; trip = null; tripCut = !done; stayAwake(false); tripWords(); }
  function tripGo() {
    const home = trip.i >= TOUR.length, stop = stopById(home ? 'sun' : TOUR[trip.i]);
    if (needsGalaxies(stop) && !cosmos) { trip.phase = 'wait'; return; }
    trip.phase = 'fly'; trip.waited = 0;
    flyToStop(stop.id, (home ? 10 : 7) / tripPace, true);
    tripWords();
  }
  function startTrip() {
    if (!data) { tripAsked = true; return; }
    tripAsked = false;
    trip = { i: tripMore() ? tripAt() + 1 : 0, phase: 'fly', left: 0, waited: 0 };
    stayAwake(true);
    tripGo();
  }
  function tripTick(dt) {
    if (trip.phase === 'wait') { if (cosmos) tripGo(); else if (cosmosFailed) { trip.i = TOUR.length; tripGo(); } return; }   // no galaxies to be had: home
    const stop = stopOf(focusId), pic = stop && stop.at.picture ? picOf(stop) : null;
    if (trip.phase === 'fly') {
      if (flight) return;
      if (trip.i >= TOUR.length) { endTrip(true); return; }
      trip.phase = 'stay'; trip.left = stayFor(stop.caption) / tripPace;
      return;
    }
    // there.  A picture that is still on its way gets a few seconds' grace before the clock starts.
    if (pic && !pic.tex && !pic.failed && (trip.waited += dt) < 8) return;
    if (!reduced()) { if (pic) cam.range *= Math.exp(-dt * 0.011 * tripPace); else cam.yaw += dt * 0.03 * tripPace; }   // drift in on a picture, round a star
    if ((trip.left -= dt) <= 0) { trip.i++; tripGo(); }
  }
  elTour.addEventListener('click', () => { if (trip) endTrip(); else startTrip(); });

  // ---- loading ----
  function status(text, retry) {
    elStatus.hidden = !text;
    elStatus.firstElementChild.textContent = text || '';
    $('galaxy-retry').hidden = !retry;
  }
  function load() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    status('Loading the stars…');
    const get = (file, kind) => fetch(`${BASE}galaxy/${file}`).then((r) => { if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`); return r[kind](); });
    loading = Promise.all([get('stars.bin', 'arrayBuffer'), get('galaxy.json', 'json')]).then(([buf, info]) => {
      const s = decodeStars(buf);
      // one colour per step of the colour index, then a byte triple per star
      const shades = new Map(), col = new Uint8Array(s.count * 3);
      for (let i = 0; i < s.count; i++) {
        const key = Math.round(s.ci[i] * 100);
        let c = shades.get(key);
        if (!c) { c = tint(key / 100).map((v) => Math.round(v * 255)); shades.set(key, c); }
        col[3 * i] = c[0]; col[3 * i + 1] = c[1]; col[3 * i + 2] = c[2];
      }
      data = { count: s.count, pos: s.pos, mag: s.mag, col, names: info.names, byName: Object.fromEntries(info.names.map(([i, n]) => [n, i])), bySlug: Object.fromEntries(info.names.filter(([i]) => i !== 0).map(([, n]) => [slug(n), n])), holes: info.holes || [], places: info.places || {} };
      $('galaxy-count').textContent = s.count.toLocaleString('en-US');
      status('');
      return data;
    }).catch((err) => {
      loading = null;
      status('The stars didn’t load. Check your connection and try again.', true);
      throw err;
    });
    // The sky is a nicety: the view works without it.
    if (!skyImg) { const img = new Image(); img.onload = () => { skyImg = img; if (G) uploadSky(); }; img.src = `${BASE}galaxy/sky.jpg`; }
    // The galaxies beyond are a nicety too: without them the far view is only darker.
    if (!cosmos && !cosmosAsked) {
      cosmosAsked = true; cosmosFailed = false;
      Promise.all([get('galaxies.bin', 'arrayBuffer'), get('galaxies.json', 'json')]).then(([buf, info]) => {
        const g = decodeGalaxies(buf), col = new Uint8Array(g.count * 3);
        for (let i = 0; i < g.count; i++) { const c = galaxyTint(g.type[i]); col[3 * i] = Math.round(c[0] * 255); col[3 * i + 1] = Math.round(c[1] * 255); col[3 * i + 2] = Math.round(c[2] * 255); }
        cosmos = { count: g.count, pos: g.pos, mag: g.mag, col, names: info.names, byName: Object.fromEntries(info.names.map(([i, n]) => [n, i])), bySlug: Object.fromEntries(info.names.filter(([i]) => i !== 0).map(([, n]) => [slug(n), n])) };
        $('galaxy-far-count').textContent = g.count.toLocaleString('en-US');
        // a picture of a galaxy hangs on that galaxy's own dot: at the distance the map has for it
        for (const p of pics) { const i = p.galaxy ? cosmos.byName[p.galaxy] : null; if (i != null) Object.assign(p, placePicture({ ...p, ly: Math.hypot(...GP(i)) * LY })); }
        if (G) uploadCosmos();
        if (elFind.value) find();                     // a name typed before the galaxies came may be one of theirs
        if (pendingStop && visible && data && G) { const id = pendingStop; pendingStop = null; if (resolve(id)) flyToStop(id); else writeHash({ galaxy: true }); }   // a name nothing here has: the link forgets it
      }).catch(() => { cosmosAsked = false; cosmosFailed = true; });
    }
    return loading;
  }
  $('galaxy-retry').addEventListener('click', () => { load().then(begin).catch(() => {}); });

  // ---- drawing set-up (again after a lost graphics context) ----
  function uploadSky() {
    gl.bindTexture(gl.TEXTURE_2D, G.skyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, skyImg);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    G.sky = true;
  }
  // A telescope picture is fetched when it is first wanted: when its stop is picked, or when it is big
  // enough on the screen to draw.  Pictures are a nicety: a stop whose picture has not come (or never
  // comes) is still a place to fly to.  A failed fetch is tried again, but not more than once in 20 s.
  function want(p) {
    if (p.img || p.asked || (p.failed && performance.now() - p.failed < 20000)) return;
    p.asked = true;
    const img = new Image();
    img.onload = () => { p.img = img; if (G) uploadPic(p); };
    img.onerror = () => { p.asked = false; p.failed = performance.now(); };
    img.src = `${BASE}galaxy/pictures/${p.file}`;
  }
  function uploadCosmos() {
    const buffer = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; };
    G.cosmos = [
      { b: buffer(cosmos.pos), l: G.attrs[0].l, size: 3, type: gl.FLOAT, norm: false },
      { b: buffer(cosmos.mag), l: G.attrs[1].l, size: 1, type: gl.FLOAT, norm: false },
      { b: buffer(cosmos.col), l: G.attrs[2].l, size: 3, type: gl.UNSIGNED_BYTE, norm: true },
    ];
  }
  function uploadPic(p) {
    p.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    // A picture wider than this graphics card takes (the Andromeda strip is 4,096 across) goes in at half size, or a quarter.
    let src = p.img, w = src.naturalWidth, h = src.naturalHeight;
    const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    if (Math.max(w, h) > most) {
      while (Math.max(w, h) > most) { w /= 2; h /= 2; }
      src = document.createElement('canvas'); src.width = w; src.height = h; src.getContext('2d').drawImage(p.img, 0, 0, w, h);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    const pow2 = (n) => (n & (n - 1)) === 0;                    // WebGL 1 makes smaller copies only of power-of-two pictures
    const small = pow2(w) && pow2(h);
    if (small) gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  function setupGL() {
    gl = gl || cvs.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) { status('This view needs WebGL, and this browser has it switched off.'); return false; }
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
      gl.linkProgram(p);
      return p;
    };
    const stars = program(STAR_VS, STAR_FS), sky = program(SKY_VS, SKY_FS), pic = program(PIC_VS, PIC_FS);
    const slots = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
    const buffer = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; };
    G = {
      stars, skyProg: sky, skyTex: gl.createTexture(), sky: false,     // sky: is the picture uploaded yet
      U: slots(stars, ['uVP', 'uCam', 'uDpr', 'uLim', 'uMax', 'uMin', 'uGain']),
      SU: slots(sky, ['uS', 'uU', 'uF', 'uTan', 'uGain', 'uSky']),
      attrs: [
        { b: buffer(data.pos), l: gl.getAttribLocation(stars, 'aPos'), size: 3, type: gl.FLOAT, norm: false },
        { b: buffer(data.mag), l: gl.getAttribLocation(stars, 'aMag'), size: 1, type: gl.FLOAT, norm: false },
        { b: buffer(data.col), l: gl.getAttribLocation(stars, 'aCol'), size: 3, type: gl.UNSIGNED_BYTE, norm: true },
      ],
      quad: buffer(new Float32Array([-1, -1, 3, -1, -1, 3])), skyXY: gl.getAttribLocation(sky, 'aXY'),
      picProg: pic, PU: slots(pic, ['uVP', 'uC', 'uR', 'uT', 'uGain', 'uRound', 'uPic']), picXY: gl.getAttribLocation(pic, 'aXY'),
      sheet: buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])),
      // "The brighter of the two" blending, for the pictures.  Nearly every WebGL has it; without it they are added, dimmer.
      max: gl.getExtension('EXT_blend_minmax'),
    };
    if (cosmos) uploadCosmos();
    for (const p of pics) { p.tex = null; if (p.img) uploadPic(p); }      // a new context has none of the old one's textures
    gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0.016, 0.024, 0.043, 1);
    if (skyImg) uploadSky();
    resize();
    return true;
  }
  cvs.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G = null; });
  cvs.addEventListener('webglcontextrestored', () => { if (data) setupGL(); });

  // Where names may not go: behind the panels and buttons.  [left, top, right, bottom] each, in the view's own pixels.
  let blocked = [];
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = box.clientWidth; H = box.clientHeight;
    if (!W || !H) return;
    for (const c of [cvs, ovl]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    if (gl) gl.viewport(0, 0, cvs.width, cvs.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fitAttr();
  }
  window.addEventListener('resize', () => { if (visible) resize(); });
  // On a phone or a narrow window the credit line runs under the readout, and a picture's own credit makes
  // it a line or more taller: tell the stylesheet how tall, so the readout sits above it and not on it.
  // The panels move with it, so this is also where the fence for names is measured.
  function fitAttr() {
    box.style.setProperty('--galaxy-attr-h', `${elAttr.offsetHeight}px`);
    const o = box.getBoundingClientRect();
    blocked = ['galaxy-exit', 'galaxy-intro', 'galaxy-stops', 'galaxy-readout'].map((id) => $(id).getBoundingClientRect()).filter((r) => r.width > 0)
      .map((r) => [r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6]);
    fitFoot();
  }
  // The app's notices (a pass coming up, the catalog updated, a new version) come up from the foot of the
  // window, which here is where the readout and its buttons are: one of them sat on Fly out and Fly home
  // for as long as it showed, 45 seconds for a pass.  The stylesheet lifts them clear by --galaxy-foot,
  // how far the top of the readout is from the foot of the window.
  const elReadout = $('galaxy-readout');
  function fitFoot() {
    const r = elReadout.getBoundingClientRect();
    if (r.height) document.documentElement.style.setProperty('--galaxy-foot', `${Math.round(window.innerHeight - r.top)}px`);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fitFoot).observe(elReadout);   // a longer caption makes it taller

  // ---- the camera circles a focus (the Sun to begin with) at a range, in parsecs ----
  // The tangents of half the view, across and up (the view is wider on a phone held upright).
  const viewTan = () => { const t = 1 / Math.tan((H > W ? 62 : 50) * Math.PI / 360); return [W / H / t, 1 / t]; };
  function updateCamera() {
    const cp = Math.cos(cam.pitch);
    eye = [cam.focus[0] + cam.range * cp * Math.cos(cam.yaw), cam.focus[1] + cam.range * cp * Math.sin(cam.yaw), cam.focus[2] + cam.range * Math.sin(cam.pitch)];
    const f = norm(sub(cam.focus, eye)), s = norm(cross(f, [0, 0, 1])), u = cross(s, f);
    const near = cam.range * 0.02, far = Math.max(1e7, cam.range * 60), t = 1 / Math.tan((H > W ? 62 : 50) * Math.PI / 360), a = W / H;
    basis = { s, u, f, tan: [a / t, 1 / t] };
    const view = [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1];
    const proj = [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += proj[k * 4 + r] * view[c * 4 + k]; VP[c * 4 + r] = v; }
  }
  const project = (p) => {
    const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
    if (w <= 1e-9) return null;
    return [(0.5 + 0.5 * (VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w) * W, (0.5 - 0.5 * (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w) * H];
  };
  const seenMag = (i) => data.mag[i] + 5 * Math.log10(Math.max(Math.hypot(data.pos[3 * i] - eye[0], data.pos[3 * i + 1] - eye[1], data.pos[3 * i + 2] - eye[2]), 1e-7)) - 5;

  // ---- flights ----
  // Turning is by the clock, not by the frame, so a fast screen does not spin twice as far.
  // `face`, when given, is where the camera should end up looking from: [yaw, pitch].
  function flyTo(to, range, seconds, face) {
    const from = cam.focus.slice(), r0 = cam.range, gap = Math.hypot(...sub(to, from)), yaw0 = cam.yaw, pitch0 = cam.pitch;
    const swing = face ? Math.atan2(Math.sin(face[0] - yaw0), Math.cos(face[0] - yaw0)) : 0;       // the short way round
    const peak = Math.max(r0, range, gap * 0.9);
    // Already there (the same stop pressed again): nothing to fly, so the view stays as it is.
    const there = gap < range * 0.02, turn = there ? 0 : 0.15 * seconds;
    idle = false;
    if (there && Math.abs(Math.log(r0 / range)) < 0.05) { flight = null; return; }
    flight = { t: 0, to, gap: there ? 0 : gap, dur: reduced() ? 0.01 : there ? 1.5 : seconds, step: (x) => { const s = ease(x); cam.focus = from.map((v, k) => v + (to[k] - v) * s); cam.range = Math.exp((1 - s) * (1 - s) * Math.log(r0) + 2 * s * (1 - s) * Math.log(peak) + s * s * Math.log(range));
      if (face) { cam.yaw = yaw0 + swing * s; cam.pitch = pitch0 + (face[1] - pitch0) * s; } else cam.yaw = yaw0 + turn * x; } };
  }
  function zoomTo(range, seconds) {
    const r0 = cam.range, p0 = cam.pitch, p1 = 0.3, yaw0 = cam.yaw;       // settle a little above the galaxy's plane, where its flatness shows
    flight = { t: 0, dur: reduced() ? 0.01 : seconds, step: (x) => { const s = ease(x); cam.range = Math.exp(Math.log(r0) + (Math.log(range) - Math.log(r0)) * s); cam.pitch = p0 + (p1 - p0) * s; cam.yaw = yaw0 + 0.096 * seconds * x; } };
    idle = false;
  }
  function flyToStop(id, seconds = 6, onTour = false) {
    if (!onTour) endTrip();
    const key = String(id).toLowerCase(), stop = resolve(key);
    if (!data) { if (!/^[a-z0-9-]{1,60}$/.test(key)) return false; pendingStop = key; return true; }          // asked for before the stars arrived
    if (!stop) { if (cosmos || !/^[a-z0-9-]{1,60}$/.test(key)) return false; pendingStop = key; return true; }   // not a star: it may be a galaxy, and they have not arrived
    if (needsGalaxies(stop) && !cosmos) { pendingStop = stop.id; return true; }   // asked for before the galaxies arrived: they fly there when they come
    const to = placeOf(stop);
    if (!to) return false;
    pendingStop = null; adhoc = stop.adhoc ? stop : null;
    focusId = stop.id; markStop();
    const p = stop.at.picture ? picOf(stop) : null;
    if (p) {
      want(p);
      // A picture: stop where it fits the screen whichever way it is turned (so by its diagonal), on the
      // Sun's side of it, so it looks as it does from Earth.
      const d = norm(p.center), tan = viewTan(), fit = Math.hypot(p.halfW, p.halfH) / Math.min(tan[0], tan[1]) / 0.62;
      flyTo(to, fit, seconds, [Math.atan2(-d[1], -d[0]), Math.asin(-d[2])]);
    } else flyTo(to, stop.range, seconds);
    writeHash({ galaxy: stop.id === 'sun' ? true : stop.id });
    return true;
  }
  const span = (a, b) => Math.max(0.25, Math.min(1.25, Math.abs(Math.log(a / b)) / Math.log(OUT_R / 0.12)));   // a share of the full trip's time
  $('galaxy-out').addEventListener('click', () => {
    if (!data) return;
    endTrip();
    if (focusId !== 'sun') { flyToStop('sun', 3); window.setTimeout(() => { if (visible && focusId === 'sun') zoomTo(OUT_R, 34); }, reduced() ? 50 : 3100); }
    // one press goes to the edge of the stars; from there, another goes out among the galaxies
    else if (cam.range < OUT_R * 0.8) zoomTo(OUT_R, 34 * span(OUT_R, cam.range));
    else zoomTo(FAR_R, 30 * span(FAR_R, cam.range));
  });
  $('galaxy-home').addEventListener('click', () => {
    if (!data) return;
    endTrip();
    if (focusId !== 'sun') { focusId = 'sun'; markStop(); writeHash({ galaxy: true }); flyTo([0, 0, 0], 0.12, 8); }
    else zoomTo(0.12, 26 * span(cam.range, 0.12));
  });

  // ---- hands on: drag to turn, scroll or pinch to move in and out, arrow keys and + − ----
  const pts = new Map(); let pinch = 0;
  const hands = () => { flight = null; idle = false; endTrip(); };
  const setRange = (r) => { cam.range = Math.max(MIN_R, Math.min(MAX_R, r)); };
  // A tap on a name flies there.  A tap is one finger (or the mouse) down and up in the same place, soon;
  // anything else is a drag or a pinch.  A finger gets a wider margin round the name than a mouse does.
  let names = [], press = null;
  const nameAt = (e) => {
    const o = cvs.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top, pad = e.pointerType === 'mouse' ? 0 : 9;
    let best = null;
    for (const n of names) {
      if (x < n.x0 - pad || x > n.x1 + pad || y < n.y0 - pad || y > n.y1 + pad) continue;
      const d = Math.abs(y - (n.y0 + n.y1) / 2);
      if (!best || d < best.d) best = { n, d };
    }
    return best && best.n;
  };
  cvs.addEventListener('pointerdown', (e) => { cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; press = pts.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), name: nameAt(e) } : null; hands(); });
  cvs.addEventListener('pointermove', (e) => {
    if (!pts.size && e.pointerType === 'mouse') cvs.style.cursor = nameAt(e) ? 'pointer' : '';
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press = null;
    const was = pts.get(e.pointerId); if (!was) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { cam.yaw -= (e.clientX - was[0]) * 0.006; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - was[1]) * 0.006)); }
    else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && d > 0) setRange(cam.range * pinch / d); pinch = d; }
  });
  for (const ev of ['pointerup', 'pointercancel']) cvs.addEventListener(ev, (e) => {
    pts.delete(e.pointerId); pinch = 0;
    const p = press; press = null;
    if (ev === 'pointerup' && p && p.id === e.pointerId && p.name && data && performance.now() - p.t < 700) flyToStop(p.name.go);
  });
  cvs.addEventListener('wheel', (e) => { e.preventDefault(); hands(); setRange(cam.range * Math.exp(e.deltaY * 0.0016)); }, { passive: false });
  cvs.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
    const zoom = { '+': 0.8, '=': 0.8, '-': 1.25, _: 1.25 }[e.key];
    if (!turn && !zoom) return;
    e.preventDefault(); hands();
    if (turn) { cam.yaw += turn[0]; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + turn[1])); } else setRange(cam.range * zoom);
  });

  // ---- one frame ----
  function drawStars(far, boost) {
    const skyGain = 0.85 * skyDim * (1 - Math.max(0, Math.min(1, Math.log(cam.range / 45) / Math.log(12))));
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (G.sky && skyGain > 0.01) {
      gl.disable(gl.BLEND); gl.useProgram(G.skyProg);
      for (const a of G.attrs) gl.disableVertexAttribArray(a.l);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.enableVertexAttribArray(G.skyXY); gl.vertexAttribPointer(G.skyXY, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(G.SU.uS, basis.s); gl.uniform3fv(G.SU.uU, basis.u); gl.uniform3fv(G.SU.uF, basis.f); gl.uniform2fv(G.SU.uTan, basis.tan); gl.uniform1f(G.SU.uGain, skyGain);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.skyTex); gl.uniform1i(G.SU.uSky, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(G.skyXY);
    }
    gl.enable(gl.BLEND); gl.useProgram(G.stars);
    for (const a of G.attrs) { gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.enableVertexAttribArray(a.l); gl.vertexAttribPointer(a.l, a.size, a.type, a.norm, 0, 0); }
    const U = G.U;
    gl.uniformMatrix4fv(U.uVP, false, VP); gl.uniform3fv(U.uCam, eye); gl.uniform1f(U.uDpr, dpr);
    gl.uniform1f(U.uLim, 7.4 + boost); gl.uniform1f(U.uMax, Math.max(TUNE.big, 56 - far * 34)); gl.uniform1f(U.uMin, Math.max(TUNE.small, 1.6 - far * 0.4));
    // From far outside, every star is in one dot: they fade out, and the dot that stands for the Milky Way among the galaxies takes over.
    const starFade = Math.max(0, Math.min(1, 1 - Math.log10(cam.range / 3e5) / 0.7));
    gl.uniform1f(U.uGain, starFade * Math.max(0.4, 1 - TUNE.fade * Math.max(0, far - 1.2)));   // the widest views pile every star into the middle: turn them all down a little
    if (starFade > 0) gl.drawArrays(gl.POINTS, 0, data.count);
    drawGalaxies();
    drawPictures();
  }

  // The galaxies, with the stars' own shader: a point each, as bright as it would look from the camera.
  // The exposure follows the camera out, so that a big galaxy as far away as the middle of the view is a
  // clear dot whatever the scale: a galaxy like ours at that distance is drawn about four times as bright
  // as the faintest point shown at full strength.
  function drawGalaxies() {
    const show = Math.max(0, Math.min(1, Math.log10(cam.range / GALAXIES_FROM) / 0.5));
    if (!G.cosmos || show <= 0) return;
    for (const a of G.cosmos) { gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.enableVertexAttribArray(a.l); gl.vertexAttribPointer(a.l, a.size, a.type, a.norm, 0, 0); }
    const U = G.U;
    // …and more than that close to home, where there are few galaxies and most are small: within 10 million
    // light-years the exposure is two magnitudes deeper, so the dwarfs show.
    const deep = 2.2 * Math.max(0, Math.min(1, 1 - Math.log10(cam.range / 3e6) / 1.3));
    gl.uniform1f(U.uLim, -23.5 + 5 * Math.log10(cam.range) - 5 + 1.4 + deep);
    gl.uniform1f(U.uMax, 7); gl.uniform1f(U.uMin, 1.1 + 0.2 * deep / 2.2); gl.uniform1f(U.uGain, show);
    gl.drawArrays(gl.POINTS, 0, cosmos.count);
  }

  // The telescope pictures, over the stars.  One fades out as the camera comes right up to it, where
  // it would be a wall of blur, and is not drawn at all from where it would be a speck.
  // A picture does not add to what is behind it: each pixel shows the brighter of the two.  Seen from
  // the Sun, a picture lies over the very patch of the sky backdrop it is a picture of, and adding the
  // two would burn it white (the Milky Way's core, most of all).
  // The pictures of other galaxies belong to the view from outside: from in among the mapped stars
  // they are left out (the sky backdrop already has Andromeda and the Magellanic Clouds in it).
  function drawPictures() {
    let first = true;
    const outside = Math.max(0, Math.min(1, (Math.hypot(...eye) - 8000) / 4000));
    for (const p of pics) {
      const away = Math.hypot(...sub(p.center, eye)), size = Math.max(p.halfW, p.halfH);
      const gain = Math.max(0, Math.min(1, (away / size - 0.5) / 0.9)) * (p.galaxy ? outside : 1);
      if (gain <= 0 || size / away * H < (p.galaxy ? 8 : 3)) continue;        // (a galaxy has its dot until its picture is worth fetching)
      if (!p.tex) { want(p); continue; }
      if (first) {
        first = false;
        for (const a of G.attrs) gl.disableVertexAttribArray(a.l);
        gl.useProgram(G.picProg); gl.bindBuffer(gl.ARRAY_BUFFER, G.sheet); gl.enableVertexAttribArray(G.picXY); gl.vertexAttribPointer(G.picXY, 2, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(G.PU.uVP, false, VP); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(G.PU.uPic, 0);
        if (G.max) gl.blendEquation(G.max.MAX_EXT);
      }
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform3fv(G.PU.uC, p.center); gl.uniform3fv(G.PU.uR, p.right.map((v) => v * p.halfW)); gl.uniform3fv(G.PU.uT, p.up.map((v) => v * p.halfH)); gl.uniform1f(G.PU.uGain, (G.max ? 0.95 : 0.6) * gain); gl.uniform1f(G.PU.uRound, p.round ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (!first) { gl.disableVertexAttribArray(G.picXY); if (G.max) gl.blendEquation(gl.FUNC_ADD); }
  }

  function drawOverlay(now, far, boost) {
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px ui-monospace, Menlo, monospace'; ctx.textBaseline = 'middle';
    const dSun = Math.hypot(...eye) * LY;
    // rings round the Sun, in the plane of the galaxy
    for (const ly of RINGS) {
      const k = ly / dSun; if (k < 0.05 || k > 0.62) continue;
      ctx.strokeStyle = `rgba(94, 200, 229, ${0.4 * Math.min(1, (k - 0.05) * 14, (0.62 - k) * 9)})`; ctx.lineWidth = 1; ctx.beginPath();
      let pen = false, tag = null;
      for (let j = 0; j <= 120; j++) { const a = j / 120 * 2 * Math.PI, q = project([ly / LY * Math.cos(a), ly / LY * Math.sin(a), 0]); if (!q) { pen = false; continue; } if (pen) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); pen = true; if (!tag || q[0] > tag[0]) tag = q; }
      ctx.stroke();
      if (tag && tag[0] < W - 90) { ctx.fillStyle = 'rgba(94, 200, 229, 0.75)'; ctx.fillText(ly === 1 ? '1 light-year' : ly >= 1e6 ? `${ly / 1e6} million light-years` : `${ly.toLocaleString('en-US')} light-years`, tag[0] + 6, tag[1]); }
    }
    const taken = [];
    names = [];
    // `go`, when given, is where a tap on the name leads (an id for flyToStop)
    const label = (p, text, colour, go) => {
      const x0 = p[0] - 5, x1 = p[0] + 13 + ctx.measureText(text).width, y0 = p[1] - 8, y1 = p[1] + 8;
      if (x1 > W || y0 < 0 || y1 > H || blocked.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1])) return false;
      if (taken.some((t) => Math.abs(t[0] - p[0]) < 84 && Math.abs(t[1] - p[1]) < 15)) return false;
      taken.push(p); ctx.fillStyle = colour; ctx.fillText(text, p[0] + 9, p[1]);
      if (go) names.push({ text, go, x0: x0 - 4, y0: y0 - 3, x1, y1: y1 + 3 });
      return true;
    };
    const sun = project([0, 0, 0]);
    if (sun) { ctx.strokeStyle = '#FFB454'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(sun[0], sun[1], 7, 0, 7); ctx.stroke(); label(sun, dSun > 40000 ? 'Milky Way' : 'Sun', '#FFB454', 'sun'); }

    // Black holes.  From far off, a violet ring where each one is.  Up close, a picture of what is
    // there: a dark disc for the hole (which gives no light, and is far too small to see) and the
    // star that circles it.  The picture is not to scale, and says so.
    const holes = (cam.range > STARS_END ? [] : data.holes).map((h) => ({ h, away: Math.hypot(h.p[0] - cam.focus[0], h.p[1] - cam.focus[1], h.p[2] - cam.focus[2]) })).sort((a, b) => a.away - b.away);
    holes.forEach(({ h, away }, rank) => {
      const q = project(h.p); if (!q || q[0] < 8 || q[0] > W - 8 || q[1] < 8 || q[1] > H - 8) return;
      const a = Math.max(0, Math.min(1, cam.range * 5 / Math.max(away, 1e-6) - 1));
      if (a <= 0) return;
      ctx.globalAlpha = a;
      if (rank === 0 && away < cam.range * 0.05 && cam.range < 60) {
        const R = 26, tilt = 0.42, turn = (now / 1000) / Math.max(5, Math.min(40, h.days / 30)) * 2 * Math.PI;   // a slow orbit takes longer on screen, within reason
        const sx = q[0] + R * Math.cos(turn), sy = q[1] + R * tilt * Math.sin(turn), front = Math.sin(turn) > 0;
        const star = () => { const c = tint(h.starCi).map((v) => Math.round(v * 255)); ctx.fillStyle = `rgb(${c[0]}, ${c[1]}, ${c[2]})`; ctx.beginPath(); ctx.arc(sx, sy, 3, 0, 7); ctx.fill(); };
        ctx.strokeStyle = 'rgba(195, 155, 255, 0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(q[0], q[1], R, R * tilt, 0, 0, 7); ctx.stroke();
        if (!front) star();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(q[0], q[1], 8, 0, 7); ctx.fill();
        ctx.strokeStyle = VIOLET; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(q[0], q[1], 8.7, 0, 7); ctx.stroke();
        if (front) star();
        const wide = `${h.n} · black hole · ${Math.round(h.m)} Suns`, x = q[0] + R + 4, fits = x + 14 + ctx.measureText(wide).width < W;
        taken.push([x, q[1] - 7], [x, q[1] + 7]);
        ctx.fillStyle = 'rgba(195, 155, 255, 0.95)'; ctx.fillText(fits ? wide : h.n, x + 9, q[1] - 7);
        ctx.fillStyle = 'rgba(195, 155, 255, 0.7)'; ctx.fillText(fits ? `Not to scale. The real thing is about ${Math.round(5.9 * h.m)} km wide.` : 'not to scale', x + 9, q[1] + 8);
      } else {
        ctx.strokeStyle = VIOLET; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(q[0], q[1], 7, 0, 7); ctx.stroke();
        if (rank < 5 && far < 1.9) label([q[0] + 3, q[1]], h.n, 'rgba(195, 155, 255, 0.95)', slug(h.n));
      }
      ctx.globalAlpha = 1;
    });

    // the telescope pictures, by name, while they are small enough to miss
    for (const p of pics) {
      const q = project(p.center), away = Math.hypot(...sub(p.center, eye));
      if (q && q[0] > 8 && q[0] < W - 40 && q[1] > 8 && q[1] < H - 8 && Math.max(p.halfW, p.halfH) / away < 0.09 && far < 2.2 && cam.range < STARS_END && !p.galaxy) {
        ctx.strokeStyle = 'rgba(255, 180, 84, 0.8)'; ctx.lineWidth = 1; ctx.strokeRect(q[0] - 4, q[1] - 4, 8, 8);
        label([q[0] + 2, q[1]], p.name, 'rgba(255, 180, 84, 0.9)', STOPS.find((t) => t.at.picture === p.id)?.id);
      }
    }

    // names: the stars nearest the focus first, then the brightest in view
    const inView = [];
    for (const [i, n] of (cam.range > STARS_END ? [] : data.names)) {
      if (i === 0) continue;
      const q = project(P(i));
      if (q && q[0] > 8 && q[0] < W - 40 && q[1] > 8 && q[1] < H - 8) inView.push({ n, q, m: seenMag(i) - boost, d: Math.hypot(data.pos[3 * i] - cam.focus[0], data.pos[3 * i + 1] - cam.focus[1], data.pos[3 * i + 2] - cam.focus[2]) });
    }
    const near = inView.filter((s) => s.d < cam.range * 1.2 && s.m < 9).sort((a, b) => a.d - b.d).slice(0, W < 700 ? 5 : 9);
    const bright = inView.filter((s) => s.m < 2.6).sort((a, b) => a.m - b.m).slice(0, W < 700 ? 5 : 10);
    for (const s of new Set([...near, ...bright])) { const ac = /^(Rigil Kentaurus|Toliman)$/.test(s.n); label(s.q, ac ? 'Alpha Centauri' : s.n, 'rgba(232, 239, 248, 0.8)', ac ? 'alpha-centauri' : slug(s.n)); }

    // out among the galaxies: the ones with names, nearest the middle of the view first
    if (cosmos && cam.range > GALAXIES_FROM * 1.5) {
      const seen = [], stop = stopOf(focusId), here = stop?.at.galaxy || (stop?.at.picture ? picOf(stop)?.galaxy : null);        // the one flown to is always named…
      for (const [i, n] of cosmos.names) {
        if (i === 0) continue;
        const p = GP(i), q = project(p), away = Math.hypot(...sub(p, cam.focus)), pic = picOfGalaxy[n];
        if (pic && pic.tex && Math.max(pic.halfW, pic.halfH) / Math.hypot(...sub(pic.center, eye)) >= 0.09) continue;   // …until its picture is big enough to speak for itself
        // not the ones too far off to be a dot at this scale, nor the ones that have run together in the middle of the view
        if (q && q[0] > 8 && q[0] < W - 40 && q[1] > 8 && q[1] < H - 8 && Math.hypot(...sub(p, eye)) < cam.range * 9 && Math.hypot(...p) > cam.range * 0.02 && (away > cam.range * 0.06 || n === here)) seen.push({ n, q, away });
      }
      seen.sort((a, b) => a.away - b.away);
      for (const s of seen.slice(0, W < 700 ? 6 : 12)) label(s.q, s.n, 'rgba(232, 239, 248, 0.85)', slug(s.n));
    }
    return dSun;
  }

  function words(now, dSun, dt) {
    if (lastD !== null && dt > 0) speed += (Math.abs(dSun - lastD) / dt - speed) * (1 - Math.exp(-dt / 0.2));
    lastD = dSun;
    if (now - lastWords < 120) return;                        // a few times a second is plenty
    lastWords = now;
    elSpeed.textContent = flight ? fmtSpeed(speed * 31557600) : '';        // only on a flight: circling a stop is not travelling
    const stop = stopOf(focusId), fd = Math.hypot(...cam.focus) * LY;
    // The big number is how far from the Sun.  On the way it is the camera's distance, running; at a stop
    // it is the distance of the thing itself (the camera circles it a little way off, and two numbers that
    // nearly agree read as a mistake).  Over the last third of the way there the one eases into the other.
    let shown = dSun;
    if (focusId !== 'sun') { const left = flight && flight.gap > 0 ? Math.hypot(...sub(cam.focus, flight.to)) / flight.gap : 0, k = Math.max(0, 1 - left / 0.33); shown = dSun + (fd - dSun) * k * k * (3 - 2 * k); }
    elDist.firstElementChild.textContent = fmtLy(shown);
    const text = focusId === 'sun' ? (cosmos && dSun >= COSMOS_FROM_LY ? cosmosCaption(dSun) : sunCaption(dSun)) : stop.at.hole != null ? holeCaption(data.holes[stop.at.hole], stop.at.hole === 0) : stop.caption;
    if (elCap.textContent !== text) elCap.textContent = text;
    // Out among the galaxies the panel says so, and the list turns to its Galaxies group; back among the
    // stars, both turn back.  (A stop that was picked is already in view: only a free flight moves the list.)
    const far = !!cosmos && dSun >= COSMOS_FROM_LY;
    if (far !== wasFar) {
      wasFar = far;
      elIntroStars.hidden = far; elIntroFar.hidden = !far;
      if (focusId === 'sun') bring(far ? stopsEl.querySelector('.galaxy-label-galaxies') : stopsEl.firstElementChild);
      fitAttr();
    }
    // Fly out has nowhere to go at the far edge, nor Fly home at home
    const still = focusId === 'sun' && !flight;
    elOut.disabled = still && cam.range >= FAR_R * 0.98; elHome.disabled = still && cam.range <= 0.12 * 1.05;
    // whose picture this is, while at one
    const pic = stop.at.picture ? picOf(stop) : null, credit = pic ? `${attrBase} · This picture: ${pic.credit}` : attrBase;
    if (elAttr.textContent !== credit) { elAttr.textContent = credit; fitAttr(); }
  }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    raf = requestAnimationFrame(frame);
    if (!data || !G || !W) return;
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    if (flight) { flight.t += dt / flight.dur; flight.step(Math.min(1, flight.t)); if (flight.t >= 1) { flight = null; lastWords = 0; } }   // (the readout is rewritten on the frame a flight ends, not up to 120 ms later: its last number in flight is not quite the stop's)
    else if (idle) cam.yaw += dt * 0.02;
    if (trip) tripTick(dt);
    updateCamera();
    // At a telescope picture the sky backdrop is turned down, so the picture is not lost against the Milky Way.
    skyDim += ((stopOf(focusId)?.at.picture ? 0.4 : 1) - skyDim) * (1 - Math.exp(-dt / 0.9));
    // Out to about 80 light-years a star is as bright as it would really look.  Beyond that the
    // exposure rises with distance, so the mapped stars stay in view as a cloud round the Sun.
    const far = Math.log10(Math.max(1, cam.range / 25));      // 0 out to about 80 light-years, 1 at 800, 2 at 8,000
    const boost = TUNE.k * far;                               // (5 would hold every star steady; less lets the cloud dim and tighten as it shrinks)
    drawStars(far, boost);
    if (probe) { const done = probe; probe = null; done(countLit()); }
    words(now, drawOverlay(now, far, boost), dt);
  }

  // For the test suites: how much of the picture just drawn is lit (a share, 0…1).  Read straight
  // after drawing, which is the only moment a WebGL canvas can be read back.
  let probe = null;
  function countLit() {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 150) lit++;
    return lit / (w * h);
  }

  // The stars are in: set up the drawing and start the opening move.
  function begin() {
    if (!visible || !data) return;
    if (!G && !setupGL()) return;
    resize();
    if (pendingStop) {
      const id = pendingStop; pendingStop = null;
      if (resolve(id)) { cam.range = HOME_R; flyToStop(id); return; }
      if (!cosmos) pendingStop = id; else writeHash({ galaxy: true });   // not a stop or a star: a galaxy, perhaps, once they come.  Meanwhile, the usual opening.
    }
    // Arriving from the solar system: start just outside it, with the Sun a single point, and pull back to its neighbours.
    cam.focus = [0, 0, 0]; cam.range = START_R; cam.yaw = 2.2; cam.pitch = 0.32; focusId = 'sun'; markStop();
    flight = null; zoomTo(HOME_R, 9);
    idle = !reduced();
    if (tripAsked) startTrip();                    // #galaxy=tour: straight off on the tour
  }

  function show(stopId) {
    const tour = String(stopId || '').toLowerCase() === 'tour';
    if (tour) stopId = null;
    if (visible) { if (tour) { if (!trip) startTrip(); } else if (stopId) flyToStop(stopId); return; }
    visible = true; tripAsked = tour;
    resume = pause ? pause() : null;
    box.hidden = false;
    document.body.classList.add('galaxy-mode');
    pendingStop = stopId && /^[a-z0-9-]{1,60}$/.test(String(stopId).toLowerCase()) ? String(stopId).toLowerCase() : null;
    writeHash({ galaxy: pendingStop && pendingStop !== 'sun' ? pendingStop : true });
    lastD = null; speed = 0; prev = performance.now();
    resize();
    load().then(begin).catch(() => {});
    if (!raf) raf = requestAnimationFrame(frame);
    cvs.focus({ preventScroll: true });
  }
  function hide() {
    if (!visible) return;
    visible = false; flight = null; tripAsked = false; endTrip(); clearFind();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    box.hidden = true;
    document.body.classList.remove('galaxy-mode');
    if (resume) { resume(); resume = null; }
    if (onHide) onHide(); else writeHash(null);
  }
  $('galaxy-exit').addEventListener('click', hide);

  return {
    show, hide, flyToStop,
    get visible() { return visible; },
    get ready() { return visible && !!data && !!G; },
    get count() { return data ? data.count : 0; },
    // for the test suites and the console
    get cam() { return cam; },
    get focus() { return focusId; },
    get flying() { return !!flight; },
    get holes() { return data ? data.holes : []; },
    get galaxies() { return cosmos ? cosmos.count : 0; },
    galaxyAt: (name) => (cosmos && cosmos.byName[name] != null ? GP(cosmos.byName[name]) : null),
    get pictures() { return pics.map((p) => ({ id: p.id, galaxy: p.galaxy || null, center: p.center, right: p.right, up: p.up, halfW: p.halfW, halfH: p.halfH, drawn: !!p.tex })); },
    screenOf: (p) => project(p),
    // For the app's keys: "/" puts the cursor in the box; Esc, while the box has words or the cursor, clears it and
    // hands the keys back to the view (and says so, so the same Esc does not also leave the stars).
    focusFind: () => { elFind.focus(); elFind.select(); },
    get finding() { return document.activeElement === elFind; },
    escapeFind: () => { const had = !!elFind.value || document.activeElement === elFind; clearFind(); if (document.activeElement === elFind) cvs.focus({ preventScroll: true }); return had; },
    get tour() { return trip ? { at: Math.min(trip.i, TOUR.length), of: TOUR.length, phase: trip.phase } : null; },
    startTour: () => { if (!trip) startTrip(); },
    set tourPace(v) { tripPace = Math.max(0.1, Number(v) || 1); },   // the test suites hurry it along
    get names() { return names.map((n) => ({ text: n.text, go: n.go, x: (n.x0 + n.x1) / 2, y: (n.y0 + n.y1) / 2 })); },
    litShare: () => new Promise((done) => { probe = done; }),
  };
}
