// smoke.mjs — headless behaviour check for the whole app, the safety net the
// review sessions leaned on (now committed so its coverage can't silently rot).
// It drives a real page against a running dev server and asserts the key paths
// plus the regressions the second review caught: showpiece entities survive a
// deselect, external names are HTML-escaped not executed, the dialogs manage
// focus, list rows keep keyboard focus across a rebuild, and full-catalog
// propagation pauses when the Earth view is off-screen.
//
//   npm run dev            # terminal 1 (note the port it prints)
//   PORT=5173 npm run smoke # terminal 2
//
// Or against the production build (what CI gates deploys on — note the base path):
//   npm run build && npx vite preview --port 4173 &
//   SMOKE_URL=http://localhost:4173/orbital/ npm run smoke
//
// Uses playwright-core with channel:'chrome', so it needs Google Chrome present
// but downloads no browsers.  Default port 5173 (Vite's default).
import { chromium } from 'playwright-core';
import { blockCelestrak, usgsAsked } from './celestrak-stub.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = process.env.PORT || '5173';
const URL = process.env.SMOKE_URL || `http://localhost:${PORT}/`;

const b = await chromium.launch({
  channel: 'chrome', headless: true,
  // swiftshader/angle: software WebGL so this runs on GPU-less CI runners;
  // disable-dev-shm-usage: CI containers mount a tiny /dev/shm that crashes tabs.
  args: ['--enable-unsafe-swiftshader', '--no-sandbox', '--use-gl=angle', '--enable-gpu', '--disable-dev-shm-usage'],
});
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const celestrakHits = [];
await blockCelestrak(p, celestrakHits);   // the app must never contact CelesTrak — see celestrak-stub.mjs
await p.addInitScript(() => {
  try {
    localStorage.setItem('orbital.station', JSON.stringify({ lat: 40.7128, lon: -74.006 }));
    localStorage.setItem('orbital.welcomed', '1');
  } catch { /* ignore */ }
});
const pageErrors = []; const consoleErrors = []; const dataRequests = [];
p.on('request', (r) => { if (r.url().includes('/data/')) dataRequests.push(r.url()); });
p.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 160)));
p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });

const R = {};
const check = (name, cond) => { R[name] = cond ? 'PASS' : 'FAIL'; if (process.env.SMOKE_TRACE) process.stderr.write(`[${R[name]}] ${name}\n`); };

try {
  await p.goto(URL, { waitUntil: 'load', timeout: 30000 });
  await p.waitForFunction(() => window.__orbital?.feedSettled && window.__orbital.catalog.length > 500, { timeout: 45000 });
  check('catalogLoads', await p.evaluate(() => window.__orbital.catalog.length > 500));

  // baseline showpiece entity count (they live in viewer.entities)
  const showBefore = await p.evaluate(() => window.__orbital.viewer.entities.values.filter((e) => e.point || e.label).length);
  R._showBefore = showBefore;

  // --- select ISS, live readout, orbit track ---
  await p.evaluate(() => window.__orbital.selectByIndex(window.__orbital.catalog.findIndex((s) => s.norad === 25544)));
  await sleep(1500);
  const sel = await p.evaluate(() => ({ selected: !!window.__orbital.selected, name: document.getElementById('info-name').textContent, alt: document.getElementById('info-alt').textContent }));
  check('selectWorks', sel.selected && /ISS|ZARYA/i.test(sel.name));
  check('liveAltTicks', /\d/.test(sel.alt) && sel.alt !== '—');
  await p.evaluate(() => { const t = document.getElementById('toggle-orbit'); if (!t.checked) t.click(); });
  await sleep(400);
  check('orbitTrack', await p.evaluate(() => !!window.__orbital.selected?.trackEntity));

  // --- CRIT-1: deselect must NOT destroy the showpiece entities ---
  await p.evaluate(() => document.getElementById('info-close').click());
  await sleep(400);
  const showAfter = await p.evaluate(() => window.__orbital.viewer.entities.values.filter((e) => e.point || e.label).length);
  R._showAfter = showAfter;
  check('showpiecesSurviveDeselect', showAfter >= showBefore && showBefore >= 10);

  // --- showpiece inspect AFTER a deselect actually resolves to a live entity ---
  const insp = await p.evaluate(() => {
    const box = document.getElementById('search');
    box.value = 'JWST'; box.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#search-results .result-row').click();
    const t = window.__orbital.viewer.trackedEntity;
    return { tracked: !!t, inCollection: !!t && window.__orbital.viewer.entities.values.includes(t), hash: location.hash };
  });
  await sleep(600);
  check('showpieceInspectLive', insp.tracked && insp.inCollection && /jwst/i.test(insp.hash));
  await p.keyboard.press('Escape');
  await sleep(400);

  // --- conjunctions ---
  await p.evaluate(() => { const t = document.getElementById('toggle-conj'); if (!t.checked) t.click(); });
  await sleep(2200);
  check('conjCount', await p.evaluate(() => /^\d+$/.test(document.getElementById('conj-count').textContent)));

  // --- CRIT-4: keyboard focus on a conj row survives a 600ms rebuild tick ---
  const conjFocus = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const row = document.querySelector('#conj-list .conj-row');
    if (!row) return { hadRow: false };
    row.focus();
    await nap(900);   // > one propagator tick
    return { hadRow: true, stillFocused: document.getElementById('conj-list').contains(document.activeElement) };
  });
  check('conjRowKeyboardStable', !conjFocus.hadRow || conjFocus.stillFocused);
  R._conjFocus = conjFocus;

  // --- station auto-armed → sky chart + passes ---
  await sleep(2500);
  const station = await p.evaluate(() => ({ on: document.getElementById('toggle-station').checked, sky: (window.__orbital.skyPlotted || []).length, pass: document.getElementById('pass-count').textContent }));
  check('stationAutoArmed', station.on);
  R._sky = station.sky; R._pass = station.pass;
  check('passAlertsNoThrow', await p.evaluate(() => { try { window.__orbital.checkPassAlerts(); return true; } catch { return false; } }));

  // --- screening ---
  await p.evaluate(() => window.__orbital.selectByIndex(window.__orbital.catalog.findIndex((s) => s.norad === 25544)));
  await sleep(500);
  await p.evaluate(() => document.getElementById('info-screen').click());
  await sleep(3500);
  check('screening', await p.evaluate(() => /Screening|within|km/.test(document.getElementById('info-screen').textContent)));
  await p.evaluate(() => { const s = document.getElementById('info-screen'); if (s.classList.contains('active')) s.click(); });
  await p.evaluate(() => document.getElementById('info-close').click());
  await sleep(300);

  // --- search: catalog / showpiece / body ---
  const search = await p.evaluate(() => {
    const box = document.getElementById('search'); const n = () => document.getElementById('search-results').children.length;
    box.value = 'STARLINK'; box.dispatchEvent(new Event('input', { bubbles: true })); const cat = n();
    box.value = 'VOYAGER'; box.dispatchEvent(new Event('input', { bubbles: true })); const show = n();
    box.value = 'JUPITER'; box.dispatchEvent(new Event('input', { bubbles: true })); const body = n();
    box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true }));
    return { cat, show, body };
  });
  check('searchCatalog', search.cat > 0);
  check('searchShowpiece', search.show > 0);
  check('searchBody', search.body > 0);

  // --- CRIT-2: XSS — a malicious catalog name must be escaped, not executed ---
  const xss = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__xss = 0;
    const O = window.__orbital; const list = O.catalog.slice();
    const bad = { ...list[0], name: '<img src=x onerror="window.__xss=1">PWN', norad: 999999001 };
    list.push(bad);   // append — overwriting list[0] would eat the ISS (active.tle starts with ZARYA), breaking later checks
    O.applyCatalog(list);
    await nap(300);
    const box = document.getElementById('search');
    box.value = 'PWN'; box.dispatchEvent(new Event('input', { bubbles: true }));
    await nap(200);
    const html = document.getElementById('search-results').innerHTML;
    const injected = document.querySelector('#search-results img');
    box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true }));
    return { fired: window.__xss, hasImg: !!injected, escaped: html.includes('&lt;img') };
  });
  check('xssEscaped', xss.fired === 0 && !xss.hasImg && xss.escaped);
  R._xss = xss;

  // --- CRIT-3: dialog focus management ---
  const dlg = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    document.getElementById('help-toggle').focus();
    document.getElementById('help-toggle').click();   // open welcome
    await nap(200);
    const focusInDialog = document.getElementById('welcome').contains(document.activeElement);
    document.getElementById('welcome-go').click();     // close
    await nap(200);
    const restored = document.activeElement === document.getElementById('help-toggle');
    return { focusInDialog, restored };
  });
  check('dialogFocusIn', dlg.focusInDialog);
  check('dialogFocusRestore', dlg.restored);

  // --- system / moon views ---
  await p.evaluate(() => window.__orbital.systemView.show()); await sleep(1400);
  check('systemShow', await p.evaluate(() => window.__orbital.systemView.visible));
  // The foot of the view: the credit along the bottom, the time bar and the spacecraft timeline above it.
  // (The credit grew a line in 0.6.9 and ran through the time bar at every width until 0.6.22.)
  {
    const foot = await p.evaluate(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width }; };
      return { attr: r('system-attr'), bar: r('timebar'), ptl: r('probe-timeline'), h: innerHeight }; });
    const hit = (a, c) => a.w > 0 && c.w > 0 && a.x < c.r - 1 && c.x < a.r - 1 && a.y < c.b - 1 && c.y < a.b - 1;
    R._systemFoot = `credit ${Math.round(foot.attr.y)}..${Math.round(foot.attr.b)}, time bar ${Math.round(foot.bar.y)}..${Math.round(foot.bar.b)}, timeline ${Math.round(foot.ptl.y)}..${Math.round(foot.ptl.b)}`;
    check('systemCreditClearOfTheTimeBar', foot.attr.w > 0 && foot.bar.w > 0 && !hit(foot.attr, foot.bar) && !hit(foot.attr, foot.ptl) && !hit(foot.bar, foot.ptl) && foot.attr.b <= foot.h);
  }
  await p.evaluate(() => window.__orbital.systemView.focus('Saturn')); await sleep(1200);
  await p.evaluate(() => window.__orbital.systemView.focus('Pluto')); await sleep(1200);
  await p.evaluate(() => window.__orbital.systemView.focus('Cassini')); await sleep(1200);
  check('systemFocus', await p.evaluate(() => !!window.__orbital.systemView.visible));
  // The sky behind the planets: Gaia's stars are drawn, and the camera can see as far as the sky
  // (it once could not, and Cesium's plain star box showed in its place for months).
  {
    const t0 = Date.now(); let sky = null;
    while (Date.now() - t0 < 15000) { sky = await p.evaluate(() => ({ stars: window.__orbital.systemView.skyStarCount, inSight: window.__orbital.systemView.skyInSight })); if (sky.stars) break; await sleep(250); }
    check('systemSkyHasGaiaStars', sky.stars > 40000 && sky.stars < 80000);
    check('systemSkyIsInSight', sky.inSight === true);
    check('systemStarsOverTheSky', await p.evaluate(() => window.__orbital.systemView.skyStarsOnTop));
    await p.locator('#system-scale input').check(); await sleep(1500);
    check('systemSkyInSightAtTrueScale', await p.evaluate(() => window.__orbital.systemView.skyInSight));
    // …and after the change of scale the stars are still drawn over the sky picture, not under it
    const top = async () => { const t1 = Date.now(); let ok = false; while (Date.now() - t1 < 8000 && !ok) { ok = await p.evaluate(() => window.__orbital.systemView.skyStarsOnTop && window.__orbital.systemView.skyStarCount > 40000); if (!ok) await sleep(250); } return ok; };
    check('systemStarsOverTheSkyAtTrueScale', await top());
    await p.locator('#system-scale input').uncheck(); await sleep(1500);
    check('systemStarsOverTheSkyBackAtReadableScale', await top());
    R._systemSky = sky;
  }

  // --- spacecraft arrival timeline (sys-probes.js): toggle, scrub, era flash ---
  const ptl = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    document.getElementById('ptl-toggle').click();      // on → jumps to 1970
    await nap(250);
    const at1970 = document.getElementById('ptl-label').textContent;
    const y = document.getElementById('ptl-year');
    y.value = '2005'; y.dispatchEvent(new Event('input', { bubbles: true }));
    await nap(250);
    const at2005 = document.getElementById('ptl-label').textContent;
    const era = document.getElementById('tl-era').textContent;   // crossing 1971→2005 flashes a milestone
    document.getElementById('ptl-toggle').click();      // off
    return { at1970, at2005, era };
  });
  check('probeTimeline', ptl.at1970 === '1970' && ptl.at2005 === '2005' && ptl.era.length > 0);
  R._ptl = ptl;
  // --- the Galaxy view (galaxy.js): out from the System view, to a stop, and back ---
  {
    const G = (fn, arg) => p.evaluate(fn, arg);
    const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await G(fn)) return true; await sleep(250); } return false; };
    await p.locator('#system-galaxy').click();
    const ready = await until(() => window.__orbital.galaxyView.ready, 30000);
    const opened = await G(() => ({ count: window.__orbital.galaxyView.count, mode: document.body.classList.contains('galaxy-mode'), hash: location.hash,
      systemPaused: window.__orbital.systemView.viewer.useDefaultRenderLoop === false, shown: Number(document.getElementById('galaxy-count').textContent.replace(/,/g, '')) }));
    check('galaxyOpensFromSystem', ready && opened.mode && opened.hash === '#galaxy' && opened.systemPaused);
    check('galaxyHasTheStars', opened.count > 400000 && opened.shown === opened.count);
    await until(() => !window.__orbital.galaxyView.flying, 15000);          // the opening pull-back
    const lit = await G(() => window.__orbital.galaxyView.litShare());
    check('galaxyDrawsStars', lit > 0.002 && lit < 0.9);
    const home = await G(() => ({ ly: window.__orbital.galaxyView.cam.range * 3.26156, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent }));
    check('galaxyOpensOnTheNeighborhood', Math.abs(home.ly - 14) < 0.5 && /neighborhood/.test(home.cap));
    // a stop: the nearest black hole, 657 light-years out
    await p.locator('.galaxy-stop[data-stop="black-hole"]').click();
    await until(() => !window.__orbital.galaxyView.flying, 15000);
    const bh = await G(() => { const g = window.__orbital.galaxyView, h = g.holes[0], q = g.screenOf(h.p); return { focus: g.focus, hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent,
      ly: Math.hypot(...h.p) * 3.26156, name: h.n, centred: !!q && Math.abs(q[0] - innerWidth / 2) < 4 && Math.abs(q[1] - innerHeight / 2) < 4, yaw: g.cam.yaw, pressed: document.querySelector('.galaxy-stop[aria-pressed="true"]')?.dataset.stop }; });
    check('galaxyFliesToAStop', bh.focus === 'black-hole' && bh.centred && bh.hash === '#galaxy=black-hole' && bh.pressed === 'black-hole');
    check('galaxyBlackHoleSaysItCannotBeSeen', bh.cap.includes(bh.name) && /can’t see it/.test(bh.cap) && bh.dist.startsWith(`${Math.round(bh.ly)} light-years`) && !/^This is the Sun/.test(bh.cap) && bh.ly > 500 && bh.ly < 800);
    // the same stop again: nothing to fly, so the view must not swing round
    await p.locator('.galaxy-stop[data-stop="black-hole"]').click(); await sleep(1500);
    check('galaxySameStopTwiceStaysPut', Math.abs(await G(() => window.__orbital.galaxyView.cam.yaw) - bh.yaw) < 1e-6);
    // hands on: the wheel moves out, a drag turns
    const r0 = await G(() => window.__orbital.galaxyView.cam.range);
    await p.mouse.move(700, 400); await p.mouse.wheel(0, 500); await sleep(300);
    const r1 = await G(() => window.__orbital.galaxyView.cam.range);
    await p.mouse.down(); await p.mouse.move(820, 430, { steps: 6 }); await p.mouse.up(); await sleep(200);
    check('galaxyWheelAndDrag', r1 > r0 * 1.5 && Math.abs(await G(() => window.__orbital.galaxyView.cam.yaw) - bh.yaw) > 0.3);
    // a telescope picture: Roman's Orion Nebula, hung where the nebula is
    // (a picture is fetched when it is first wanted, so none but the ones in sight from the Sun have been asked for yet)
    const askedEarly = await G(() => performance.getEntriesByType('resource').filter((e) => /galaxy\/pictures\//.test(e.name)).map((e) => e.name.split('/').pop()));
    check('galaxyPicturesLoadWhenWanted', !askedEarly.includes('pillars.jpg') && !askedEarly.includes('crab.jpg') && !askedEarly.includes('horsehead.jpg'));
    // …and the pictures of other galaxies are not for the view from in among the stars, however big they are in its sky
    check('galaxyPicturesOfGalaxiesWaitUntilYouLeave', !askedEarly.includes('andromeda.jpg') && !askedEarly.includes('magellanic-cloud.jpg'));
    await p.locator('.galaxy-stop[data-stop="orion-nebula"]').click();
    await until(() => window.__orbital.galaxyView.pictures.find((q) => q.id === 'orion-nebula').drawn, 20000);
    await until(() => window.__orbital.galaxyView.focus === 'orion-nebula' && !window.__orbital.galaxyView.flying, 15000);
    const pic = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'orion-nebula'), c = g.cam, cp = Math.cos(c.pitch);
      const eye = [c.focus[0] + c.range * cp * Math.cos(c.yaw), c.focus[1] + c.range * cp * Math.sin(c.yaw), c.focus[2] + c.range * Math.sin(c.pitch)];
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => g.screenOf(q.center.map((v, k) => v + a * q.right[k] * q.halfW + b * q.up[k] * q.halfH)));
      const mid = g.screenOf(q.center), toSun = q.center.map((v) => -v), fromPic = eye.map((v, k) => v - q.center[k]);
      return { drawn: q.drawn, hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent, pressed: document.querySelector('.galaxy-stop[aria-pressed="true"]')?.dataset.stop,
        centred: !!mid && Math.abs(mid[0] - innerWidth / 2) < 4 && Math.abs(mid[1] - innerHeight / 2) < 4,
        onScreen: corners.every((s) => s && s[0] > 0 && s[0] < innerWidth && s[1] > 0 && s[1] < innerHeight),
        span: corners[0] && corners[3] ? Math.hypot(corners[0][0] - corners[3][0], corners[0][1] - corners[3][1]) / innerHeight : 0,
        // the cosine of the angle between "from the picture to the camera" and "from the picture to the Sun"
        sunSide: (fromPic[0] * toSun[0] + fromPic[1] * toSun[1] + fromPic[2] * toSun[2]) / (Math.hypot(...fromPic) * Math.hypot(...toSun)),
        attr: document.getElementById('galaxy-attr').textContent }; });
    check('galaxyPictureIsDrawn', pic.drawn && pic.pressed === 'orion-nebula' && pic.hash === '#galaxy=orion-nebula');
    check('galaxyPictureFitsTheScreen', pic.centred && pic.onScreen && pic.span > 0.4 && pic.span < 0.8);
    check('galaxyPictureSeenFromTheSunsSide', pic.sunSide > 0.999);
    check('galaxyPictureSaysWhatItIs', /Roman telescope/.test(pic.cap) && /flat picture/.test(pic.cap) && /^1,400 light-years from the Sun/.test(pic.dist) && !/^This is the Sun/.test(pic.cap) && /NASA, STScI/.test(pic.attr));
    const litPic = await G(() => window.__orbital.galaxyView.litShare());
    check('galaxyPictureLightsTheView', litPic > 0.02);   // (the sky behind is turned down at a picture, so the picture is most of the light)
    // the farthest stop: the Milky Way's core, 26,000 light-years out, past every star in the map
    await p.locator('.galaxy-stop[data-stop="milky-way-core"]').click();
    await until(() => window.__orbital.galaxyView.focus === 'milky-way-core' && !window.__orbital.galaxyView.flying, 20000);
    await until(() => window.__orbital.galaxyView.pictures.find((q) => q.id === 'milky-way-core').drawn, 20000);
    const core = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'milky-way-core');
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => g.screenOf(q.center.map((v, k) => v + a * q.right[k] * q.halfW + b * q.up[k] * q.halfH)));
      return { drawn: q.drawn, ly: Math.hypot(...g.cam.focus) * 3.26156, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent,
        onScreen: corners.every((s) => s && s[0] > 0 && s[0] < innerWidth && s[1] > 0 && s[1] < innerHeight) }; });
    check('galaxyFliesToTheCore', core.drawn && core.onScreen && Math.abs(core.ly - 26000) < 60 && /^26,000 light-years from the Sun/.test(core.dist) && !/^This is the Sun/.test(core.cap) && /core of the Milky Way/.test(core.cap));
    const litCore = await G(() => window.__orbital.galaxyView.litShare());
    check('galaxyCoreLightsTheView', litCore > 0.02);
    // a small one, from ESA's Hubble archive: the Crab Nebula, with its own credit while you are there
    await p.locator('.galaxy-stop[data-stop="crab-nebula"]').click();
    await until(() => window.__orbital.galaxyView.focus === 'crab-nebula' && !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.pictures.find((q) => q.id === 'crab-nebula').drawn, 25000);
    const crab = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'crab-nebula');
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => g.screenOf(q.center.map((v, k) => v + a * q.right[k] * q.halfW + b * q.up[k] * q.halfH)));
      return { onScreen: corners.every((s) => s && s[0] > 0 && s[0] < innerWidth && s[1] > 0 && s[1] < innerHeight), cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent, attr: document.getElementById('galaxy-attr').textContent, rangeLy: g.cam.range * 3.26156 }; });
    check('galaxySmallPictureFitsToo', crab.onScreen && crab.rangeLy > 10 && crab.rangeLy < 80 && /1054/.test(crab.cap) && /^6,500 light-years from the Sun/.test(crab.dist) && !/^This is the Sun/.test(crab.cap));
    check('galaxyPictureCreditFollowsTheStop', /This picture: NASA, ESA, J\. Hester/.test(crab.attr) && !/Caltech/.test(crab.attr));
    // out past the stars: Fly out once goes to the edge of the star map, and again goes out among the galaxies
    await p.locator('.galaxy-stop[data-stop="sun"]').click();
    await until(() => window.__orbital.galaxyView.focus === 'sun' && !window.__orbital.galaxyView.flying, 25000);
    await until(() => window.__orbital.galaxyView.galaxies > 0, 20000);
    check('galaxiesAreLoaded', await G(() => window.__orbital.galaxyView.galaxies > 12000));
    // Names take a click.  A star that has no stop of its own: the mouse turns to a hand over its name, a click
    // flies there, the link says where, the caption is made for it, and the one big number is the star's own distance.
    {
      const pick = await G(() => window.__orbital.galaxyView.names.find((n) => n.go !== 'sun' && !document.querySelector(`.galaxy-stop[data-stop="${n.go}"]`)));
      await p.mouse.move(pick.x, pick.y);
      const hand = await G(() => getComputedStyle(document.getElementById('galaxy-stars')).cursor);
      await p.mouse.click(pick.x, pick.y);
      await until(() => window.__orbital.galaxyView.focus !== 'sun' && !window.__orbital.galaxyView.flying, 30000);
      await sleep(400);
      const at = await G(() => { const g = window.__orbital.galaxyView; return { focus: g.focus, hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent,
        ly: Math.hypot(...g.cam.focus) * 3.26156, pressed: document.querySelector('.galaxy-stop[aria-pressed="true"]')?.dataset.stop || null }; });
      R._name = { pick: pick.text, dist: at.dist, cap: at.cap };
      check('galaxyNameTakesAClick', hand === 'pointer' && at.focus === pick.go && at.hash === `#galaxy=${pick.go}` && at.pressed === null);
      check('galaxyNamedStarGetsACaption', at.cap.startsWith(`This is ${pick.text}. It gives off `) && /the Sun/.test(at.cap));
      check('galaxyStopShowsOneDistance', Math.abs(parseFloat(at.dist.replace(/,/g, '')) - at.ly) <= Math.max(0.51, at.ly * 0.02) && /light-years from the Sun$/.test(at.dist) && !/light-years/.test(at.cap));
      // …and any name works in a link, a cluster with no stop of its own included
      await G(() => { window.__orbital.galaxyView.show('hydra-cluster'); });
      await until(() => window.__orbital.galaxyView.focus === 'hydra-cluster' && !window.__orbital.galaxyView.flying, 40000);
      await sleep(400);
      const hy = await G(() => ({ hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent }));
      check('galaxyLinkToAnyName', hy.hash === '#galaxy=hydra-cluster' && /^This is the Hydra Cluster\./.test(hy.cap) && /^1\d\d million light-years from the Sun/.test(hy.dist));
      check('galaxyUnknownNameIsRefused', await G(() => window.__orbital.galaxyView.flyToStop('no-such-place') === false && window.__orbital.galaxyView.focus === 'hydra-cluster'));
      await p.locator('.galaxy-stop[data-stop="sun"]').click();
      await until(() => window.__orbital.galaxyView.focus === 'sun' && !window.__orbital.galaxyView.flying, 25000);
    }
    // The search box at the head of the list: it narrows the list as you type, knows the stops' other names,
    // and reaches every star and galaxy the map has a name for, listed or not.
    {
      const F = () => G(() => { const l = document.getElementById('galaxy-stops'), vis = (e) => e.getBoundingClientRect().width > 0;
        return { shown: [...l.querySelectorAll('button')].filter(vis).map((b) => b.textContent), first: l.querySelector('.galaxy-first')?.textContent || null,
          heads: [...l.querySelectorAll('.galaxy-label')].filter(vis).map((e) => e.textContent), value: document.getElementById('galaxy-find').value,
          active: document.activeElement.id, visible: window.__orbital.galaxyView.visible }; });
      const all = (await F()).shown.length;
      await p.locator('#galaxy-find').click();
      await p.keyboard.type('ring'); await sleep(200);
      const f1 = await F();
      R._find = `${all} stops; "ring" → ${f1.shown.join(', ')}`;
      check('galaxyFindNarrowsTheList', all >= 60 && f1.shown.join('|') === 'Ring Nebula|Southern Ring Nebula' && f1.first === 'Ring Nebula' && f1.heads.join('|') === 'Telescope pictures');
      await p.locator('#galaxy-find').fill('m31'); await sleep(200);
      const f2 = await F();
      check('galaxyFindKnowsOtherNames', f2.shown.join('|') === 'Andromeda Galaxy' && f2.heads.join('|') === 'Galaxies');
      await p.locator('#galaxy-find').fill('zzzz'); await sleep(200);
      const f3 = await F();
      check('galaxyFindSaysWhenNothingMatches', f3.shown.length === 0 && f3.heads.join('|') === 'Nothing by that name');
      // a star with no stop of its own; Enter flies to the outlined match, and the list is whole again
      await p.locator('#galaxy-find').fill('deneb'); await sleep(200);
      const f4 = await F();
      await p.keyboard.press('Enter');
      await until(() => window.__orbital.galaxyView.focus === 'deneb' && !window.__orbital.galaxyView.flying, 40000);
      const f5 = await F();
      check('galaxyFindReachesAnyNamedStar', f4.heads.includes('Also in the map') && f4.first === 'Deneb' && f5.value === '' && f5.shown.length === all && f5.active !== 'galaxy-find'
        && await G(() => location.hash === '#galaxy=deneb' && /^This is Deneb\./.test(document.getElementById('galaxy-caption').textContent)));
      // "/" puts the cursor in the box; Esc empties it and stays among the stars (only a second Esc would leave them)
      await p.keyboard.press('/'); await sleep(150);
      await p.keyboard.type('and'); await sleep(200);
      const f6 = await F();
      await p.keyboard.press('Escape'); await sleep(200);
      const f7 = await F();
      check('galaxyFindSlashAndEsc', f6.active === 'galaxy-find' && f6.value === 'and' && f6.first === 'Andromeda Galaxy' && f7.value === '' && f7.visible && f7.shown.length === all && f7.active !== 'galaxy-find');
      await p.locator('.galaxy-stop[data-stop="sun"]').click();
      await until(() => window.__orbital.galaxyView.focus === 'sun' && !window.__orbital.galaxyView.flying, 25000);
    }
    // The tour: the sights one after another, hands-free, from the nearest star to the farthest picture and
    // home again.  (Hurried along here: at its own pace it takes about four minutes.)
    {
      // A notice (a pass coming up, the catalog updated) comes up above the readout here, not over its buttons:
      // one used to sit on Fly out and Fly home for as long as it showed.
      await G(() => window.__orbital.toast('🛰 <b>ISS</b> visible pass in ~3 min · rises in the NW, peaks ~54° · go look up!', 4000));
      await sleep(400);
      const note = await G(() => { const t = document.querySelector('#toasts .toast').getBoundingClientRect(), r = document.getElementById('galaxy-readout').getBoundingClientRect();
        const hit = ['galaxy-tour', 'galaxy-out', 'galaxy-home'].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('button')?.id === id; });
        return { above: t.bottom <= r.top, onScreen: t.top >= 0 && t.left >= 0 && t.right <= innerWidth, hit }; });
      check('galaxyNoticeClearOfTheButtons', note.above && note.onScreen && note.hit.every(Boolean));
      await G(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
      const T = () => G(() => { const g = window.__orbital.galaxyView, b = document.getElementById('galaxy-tour');
        return { tour: g.tour, focus: g.focus, words: b.innerText.trim().toLowerCase(), pressed: b.getAttribute('aria-pressed'), hash: location.hash,
          others: ['galaxy-out', 'galaxy-home'].filter((k) => document.getElementById(k).getBoundingClientRect().width > 0).length }; });
      await G(() => { window.__orbital.galaxyView.tourPace = 14; });
      const t0 = await T();
      await p.locator('#galaxy-tour').click();
      await until(() => { const t = window.__orbital.galaxyView.tour; return !!t && t.at >= 2 && t.phase === 'stay'; }, 40000);
      const t1 = await T();
      R._tour = `${t0.words} → ${t1.words} at ${t1.focus}`;
      check('galaxyTourFliesTheSights', t0.words === '▶ take the tour' && t0.pressed === 'false' && t0.others === 2
        && t1.focus === 'pleiades' && t1.hash === '#galaxy=pleiades' && t1.words === '■ stop the tour · 3 of 12' && t1.pressed === 'true' && t1.others === 0);
      // a hand on the view ends it where it is, and the button offers to go on from there
      await p.mouse.move(640, 250); await p.mouse.down(); await p.mouse.move(700, 262, { steps: 5 }); await p.mouse.up();
      await sleep(300);
      const t2 = await T();
      check('galaxyTourStopsAtATouch', t2.tour === null && t2.focus === 'pleiades' && t2.words === '▶ continue the tour' && t2.others === 2);
      await p.locator('#galaxy-tour').click();
      await until(() => window.__orbital.galaxyView.tour?.phase === 'stay', 40000);
      const t3 = await T();
      check('galaxyTourGoesOnFromWhereItStopped', t3.focus === 'orion-nebula' && !!t3.tour && t3.tour.at === 3);
      // …and left alone it runs out to the last stop, flies home and hands the view back
      await G(() => { window.__orbital.galaxyView.tourPace = 40; });
      const far = await until(() => window.__orbital.galaxyView.focus === 'stephans-quintet', 90000);
      await until(() => !window.__orbital.galaxyView.tour && !window.__orbital.galaxyView.flying, 60000);
      const t4 = await T();
      check('galaxyTourEndsAtHome', far && t4.tour === null && t4.focus === 'sun' && t4.hash === '#galaxy' && t4.words === '▶ take the tour' && t4.others === 2);
      await G(() => { window.__orbital.galaxyView.tourPace = 1; });
      // The farthest picture in the map, and Webb's: Stephan's Quintet, hung on the dot of the pair at its middle.
      await p.locator('.galaxy-stop[data-stop="stephans-quintet"]').click();
      await until(() => window.__orbital.galaxyView.focus === 'stephans-quintet' && !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.pictures.find((q) => q.id === 'stephans-quintet').drawn, 40000);
      await sleep(400);
      const sq = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'stephans-quintet'), dot = g.galaxyAt('Stephan’s Quintet');
        const off = dot ? [0, 1, 2].map((k) => dot[k] - q.center[k]) : null;
        return { drawn: q.drawn, off: off ? Math.hypot(...off) / q.halfW : 9, dist: document.getElementById('galaxy-dist').textContent, cap: document.getElementById('galaxy-caption').textContent, attr: document.getElementById('galaxy-attr').textContent }; });
      check('galaxyFarthestPictureIsStephansQuintet', sq.drawn && sq.off < 0.3 && /^277 million light-years from the Sun/.test(sq.dist) && /Webb telescope/.test(sq.cap) && /This picture: NASA, ESA, CSA/.test(sq.attr));
      // Two pictures are the European Southern Observatory's, not NASA's or ESA's: the credit at the stop says so.
      await p.locator('.galaxy-stop[data-stop="sculptor-galaxy"]').click();
      await until(() => window.__orbital.galaxyView.focus === 'sculptor-galaxy' && !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.pictures.find((q) => q.id === 'sculptor-galaxy').drawn, 40000);
      await sleep(400);
      const scl = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'sculptor-galaxy'), dot = g.galaxyAt('Sculptor Galaxy');
        return { off: Math.hypot(...[0, 1, 2].map((k) => dot[k] - q.center[k])) / q.halfW, dist: document.getElementById('galaxy-dist').textContent, cap: document.getElementById('galaxy-caption').textContent, attr: document.getElementById('galaxy-attr').textContent }; });
      check('galaxyEsoPictureCreditsEso', scl.off < 0.3 && /^12 million light-years from the Sun/.test(scl.dist) && /^This is a picture of the Sculptor Galaxy/.test(scl.cap) && /This picture: ESO\/INAF-VST/.test(scl.attr));
      await p.locator('.galaxy-stop[data-stop="sun"]').click();
      await until(() => window.__orbital.galaxyView.focus === 'sun' && !window.__orbital.galaxyView.flying, 25000);
    }
    await p.locator('#galaxy-out').click();
    await until(() => !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.cam.range * 3.26156 > 11000, 60000);
    const edge = await G(() => ({ ly: window.__orbital.galaxyView.cam.range * 3.26156, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent }));
    check('flyOutStopsFirstAtTheEdgeOfTheStars', Math.abs(edge.ly - 12000) < 200 && /mapped stars/.test(edge.cap));
    await p.locator('#galaxy-out').click();
    await until(() => !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.cam.range * 3.26156 > 500e6, 70000);
    const far = await G(() => { const g = window.__orbital.galaxyView, v = g.galaxyAt('Virgo Cluster'), q = v && g.screenOf(v);
      return { ly: g.cam.range * 3.26156, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent,
        virgoLy: v ? Math.hypot(...v) * 3.26156 : 0, virgoOnScreen: !!q && q[0] > 0 && q[0] < innerWidth && q[1] > 0 && q[1] < innerHeight }; });
    check('flyOutAgainReachesTheGalaxies', far.ly > 500e6 && far.ly < 600e6 && /300 million light-years of galaxies/.test(far.cap) && /^5\d\d million/.test(far.dist));
    check('galaxiesAreWhereTheyShouldBe', far.virgoLy > 48e6 && far.virgoLy < 58e6 && far.virgoOnScreen);
    // out here the panel talks about galaxies, the list has turned to its Galaxies group, and Fly out has nowhere left to go
    await until(() => { const l = document.querySelector('#galaxy-stops .galaxy-label-galaxies').getBoundingClientRect(), b = document.getElementById('galaxy-stops').getBoundingClientRect(); return l.top >= b.top - 1 && l.bottom <= b.bottom + 1 && document.getElementById('galaxy-out').disabled; }, 8000).catch(() => {});
    const out = await G(() => { const l = document.querySelector('#galaxy-stops .galaxy-label-galaxies').getBoundingClientRect(), b = document.getElementById('galaxy-stops').getBoundingClientRect(), far = document.getElementById('galaxy-intro-far');
      return { stars: document.getElementById('galaxy-intro-stars').hidden, far: !far.hidden && far.getBoundingClientRect().height > 40, text: far.textContent, count: window.__orbital.galaxyView.galaxies.toLocaleString('en-US'),
        group: l.top >= b.top - 1 && l.bottom <= b.bottom + 1, outOff: document.getElementById('galaxy-out').disabled, homeOff: document.getElementById('galaxy-home').disabled }; });
    check('galaxyPanelFollowsYouOut', out.stars && out.far && out.text.includes(`${out.count} real galaxies`) && /galaxies around the Milky Way/.test(out.text));
    check('galaxyListTurnsToTheGalaxies', out.group);
    check('flyOutDimsAtTheFarEdge', out.outOff && !out.homeOff);
    const litFar = await G(() => window.__orbital.galaxyView.litShare());
    check('galaxiesAreDrawn', litFar > 0.005 && litFar < 0.5);
    // a cluster stop: Virgo, a place among the dots
    await p.locator('.galaxy-stop[data-stop="virgo-cluster"]').click();
    await until(() => window.__orbital.galaxyView.focus === 'virgo-cluster' && !window.__orbital.galaxyView.flying, 30000);
    const virgo = await G(() => { const g = window.__orbital.galaxyView, q = g.screenOf(g.galaxyAt('Virgo Cluster'));
      return { hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent, centred: !!q && Math.abs(q[0] - innerWidth / 2) < 4 && Math.abs(q[1] - innerHeight / 2) < 4 }; });
    check('galaxyStopFliesToACluster', virgo.centred && virgo.hash === '#galaxy=virgo-cluster' && /^This is the Virgo Cluster\./.test(virgo.cap) && /^51 million light-years from the Sun/.test(virgo.dist) && !/^This is the Sun/.test(virgo.cap));
    // a galaxy with a picture: Andromeda, 2.5 million light-years away, in Hubble's mosaic hung on its dot
    await p.locator('.galaxy-stop[data-stop="andromeda"]').click();
    await until(() => window.__orbital.galaxyView.focus === 'andromeda' && !window.__orbital.galaxyView.flying && window.__orbital.galaxyView.pictures.find((q) => q.id === 'andromeda').drawn, 40000);
    const m31 = await G(() => { const g = window.__orbital.galaxyView, q = g.pictures.find((x) => x.id === 'andromeda'), dot = g.galaxyAt('Andromeda Galaxy'), mid = g.screenOf(q.center);
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => g.screenOf(q.center.map((v, k) => v + a * q.right[k] * q.halfW + b * q.up[k] * q.halfH)));
      const off = dot.map((v, k) => v - q.center[k]);
      return { hash: location.hash, cap: document.getElementById('galaxy-caption').textContent, dist: document.getElementById('galaxy-dist').textContent, attr: document.getElementById('galaxy-attr').textContent, pressed: document.querySelector('.galaxy-stop[aria-pressed="true"]')?.dataset.stop,
        centred: !!mid && Math.abs(mid[0] - innerWidth / 2) < 4 && Math.abs(mid[1] - innerHeight / 2) < 4,
        onScreen: corners.every((s) => s && s[0] > 0 && s[0] < innerWidth && s[1] > 0 && s[1] < innerHeight),
        // the galaxy's dot is inside the picture, and the picture is as far away as the dot is
        onItsDot: Math.abs(off[0] * q.right[0] + off[1] * q.right[1] + off[2] * q.right[2]) < q.halfW && Math.abs(off[0] * q.up[0] + off[1] * q.up[1] + off[2] * q.up[2]) < q.halfH && Math.abs(Math.hypot(...q.center) / Math.hypot(...dot) - 1) < 1e-3,
        wideLy: 2 * q.halfW * 3.26156, group: document.querySelector('.galaxy-stop[data-stop="large-magellanic-cloud"]').previousElementSibling?.textContent }; });   // the heading sits just above the group's first stop
    check('galaxyStopFliesToAndromeda', m31.centred && m31.onScreen && m31.pressed === 'andromeda' && m31.hash === '#galaxy=andromeda' && /^This is Hubble’s picture of the Andromeda Galaxy/.test(m31.cap) && /^2\.5 million light-years from the Sun/.test(m31.dist) && !/^This is the Sun/.test(m31.cap));
    check('galaxyPictureHangsOnItsGalaxy', m31.onItsDot && m31.wideLy > 95e3 && m31.wideLy < 110e3 && /This picture: NASA, ESA, B\. Williams/.test(m31.attr));
    check('galaxyPictureOfAGalaxyLightsTheView', await G(() => window.__orbital.galaxyView.litShare()) > 0.01);
    check('galaxiesHaveTheirOwnGroupInTheList', m31.group === 'Galaxies' && await G(() => [...document.querySelectorAll('#galaxy-stops .galaxy-label-group')].map((e) => e.textContent).join('|')) === 'Telescope pictures|Galaxies');
    // a narrow window (a tablet, half a screen): the credit runs along the foot, under the readout and the list, not in a thin column beside them
    {
      const size = p.viewportSize();
      await p.setViewportSize({ width: 1000, height: 700 });
      await sleep(700);
      const slim = await G(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(), a = r('galaxy-attr'), b = r('galaxy-readout'), l = r('galaxy-stops'), i = r('galaxy-intro');
        return { under: a.top >= b.bottom - 1 && a.top >= l.bottom - 1 && a.bottom <= innerHeight + 1, wide: a.width > innerWidth * 0.8, short: a.height < 90, clearOfPanel: a.top > i.bottom, credit: /This picture: /.test(document.getElementById('galaxy-attr').textContent) }; });
      check('galaxyCreditRunsAlongTheFootOfANarrowWindow', slim.under && slim.wide && slim.short && slim.clearOfPanel && slim.credit);
      await p.setViewportSize(size);
      await sleep(700);
    }
    R._cosmos = { litFar: +litFar.toFixed(4), farLy: Math.round(far.ly / 1e6), virgoMly: +(far.virgoLy / 1e6).toFixed(1) };
    // …and Fly home finds the way back from out there
    await p.locator('#galaxy-home').click();
    await until(() => window.__orbital.galaxyView.focus === 'sun' && !window.__orbital.galaxyView.flying, 25000);
    check('galaxyFliesHomeFromTheCore', await G(() => Math.hypot(...window.__orbital.galaxyView.cam.focus) < 1e-6 && window.__orbital.galaxyView.cam.range < 1));
    check('galaxyCreditLeavesWithTheStop', await G(() => !/This picture/.test(document.getElementById('galaxy-attr').textContent)));
    // home again: the panel is back to the stars, the list back to its top, and now it is Fly home that has nowhere to go
    await until(() => document.getElementById('galaxy-home').disabled && document.getElementById('galaxy-stops').scrollTop < 2, 8000).catch(() => {});
    check('galaxyPanelAndListComeHomeWithYou', await G(() => !document.getElementById('galaxy-intro-stars').hidden && document.getElementById('galaxy-intro-far').hidden && document.getElementById('galaxy-stops').scrollTop < 2
      && document.getElementById('galaxy-home').disabled && !document.getElementById('galaxy-out').disabled));
    R._galaxy = { count: opened.count, lit: +lit.toFixed(4), litPicture: +litPic.toFixed(4), litCore: +litCore.toFixed(4), hole: bh.name, holeLy: Math.round(bh.ly) };
    // Esc is one level back: to the System view, which picks up where it was
    await p.keyboard.press('Escape'); await sleep(600);
    const back = await G(() => ({ galaxy: window.__orbital.galaxyView.visible, system: window.__orbital.systemView.visible, running: window.__orbital.systemView.viewer.useDefaultRenderLoop,
      mode: document.body.classList.contains('galaxy-mode'), hash: location.hash, exit: getComputedStyle(document.getElementById('system-exit')).display !== 'none' }));
    check('galaxyEscReturnsToSystem', !back.galaxy && back.system && back.running && !back.mode && back.exit && !back.hash.startsWith('#galaxy'));
  }
  // --- surface globes (bodyglobe.js, surface-maps.js): a moon's own globe, sharper up close ---
  {
    const until = async (fn, ms, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return true; await sleep(250); } return false; };
    const shown = (id) => p.evaluate((i) => { const e = document.getElementById(i); return !!e && !e.hidden && e.getClientRects().length > 0; }, id);
    const globe = () => p.evaluate(() => { const v = window.__orbital.bodyViewer, L = v.imageryLayers; return {
      layers: L.length, base: String(L.get(0).imageryProvider?.url || ''), credit: document.getElementById('body-attr').textContent,
      marks: v.entities.values.map((e) => e.name), min: v.scene.screenSpaceCameraController.minimumZoomDistance,
      lon: v.camera.positionCartographic.longitude * 180 / Math.PI, mode: document.body.classList.contains('body-mode') }; });
    // Europa: the card offers the surface, and the globe takes its sharp tiles from USGS
    await p.evaluate(() => window.__orbital.systemView.focus('Europa'));
    await until(() => !document.getElementById('moon-panel').hidden, 8000);
    check('moonCardOffersTheSurface', await shown('moon-enter'));
    usgsAsked.length = 0;
    await p.locator('#moon-enter').click();
    await until(() => !document.getElementById('body-exit').hidden && window.__orbital.bodyViewer?.imageryLayers.length === 3 && window.__orbital.bodyViewer.imageryLayers.get(0).ready, 15000);
    const eu = await globe();
    check('moonDescends', eu.mode && eu.layers === 3 && eu.credit.startsWith('Europa: ') && eu.credit.includes('USGS Astrogeology'));
    check('moonMapIsRolledToLongitudeZero', eu.base.startsWith('blob:'));       // the shipped map is drawn 0…360°
    check('surfaceCreditClearOfTimeBar', await p.evaluate(() => { const a = document.getElementById('body-attr').getBoundingClientRect(), t = document.getElementById('timebar').getBoundingClientRect();
      return a.width > 100 && a.right < t.left && a.top > 0 && a.bottom <= innerHeight; }));
    check('moonGlobeMarksPlaces', eu.marks.includes('Conamara Chaos') && eu.marks.includes('Pwyll Crater'));
    await sleep(2500);
    const asked = usgsAsked.map((u) => new globalThis.URL(u).searchParams);   // (URL is this file's address of the app)
    check('moonAsksUsgsForItsMap', asked.length > 0 && asked.length < 60 && asked.every((q) => q.get('map') === '/maps/jupiter/europa_simp_cyl.map' && q.get('layers') === 'GALILEO_VOYAGER'
      && q.get('width') === '512' && q.get('format') === 'image/vnd.jpeg-png' && q.get('transparent') === 'true' && q.get('srs') === 'EPSG:4326'));
    R._usgs = asked.length;
    // Esc is one level back: to the moon's card in the System view
    await p.keyboard.press('Escape'); await sleep(700);
    check('moonSurfaceEscReturnsToTheMoon', !(await shown('body-exit')) && await shown('moon-panel') && await p.evaluate(() => location.hash === '#moon=Europa' && !document.body.classList.contains('body-mode')));
    // Titan: NASA's tiles, and the one thing that has landed there
    await p.evaluate(() => window.__orbital.systemView.focus('Titan'));
    await until(() => document.getElementById('moon-name').textContent === 'Titan', 8000);
    await p.locator('#moon-enter').click();
    await until(() => !document.getElementById('body-exit').hidden && window.__orbital.bodyViewer?.entities.values.length > 0, 15000);
    const ti = await globe();
    check('titanHasHuygens', ti.marks.includes('Huygens') && ti.credit.includes('NASA Solar System Treks') && Math.abs(ti.lon - 167) < 1);   // it opens over the landing site
    await p.locator('#body-exit').click(); await sleep(700);
    // a moon with nothing sharper than its one map is not offered
    await p.evaluate(() => window.__orbital.systemView.focus('Miranda'));
    await until(() => document.getElementById('moon-name').textContent === 'Miranda', 8000);
    check('moonWithoutASharperMapHasNoDescend', !(await shown('moon-enter')));
    // Venus: its map is drawn south-up, so it is turned over before it goes on the globe
    await p.evaluate(() => window.__orbital.systemView.focus('Venus'));
    await until(() => !document.getElementById('sys-enter-planet').hidden, 8000);
    await p.locator('#sys-enter-planet').click();
    await until(() => !document.getElementById('body-exit').hidden && window.__orbital.bodyViewer?.imageryLayers.length === 5 && window.__orbital.bodyViewer.imageryLayers.get(0).ready, 15000);
    const ve = await globe();
    check('venusIsTheRightWayUp', ve.base.startsWith('blob:') && ve.marks.includes('Venera 9') && ve.marks.includes('Maxwell Montes'));
    check('surfaceZoomStopsWhereThePicturesDo', eu.min > 50e3 && eu.min < 200e3 && ve.min > 10e3 && ve.min < 50e3 && ti.min > 500e3);
    await p.locator('#body-exit').click(); await sleep(700);
    check('surfaceExitReturnsToSystem', await p.evaluate(() => window.__orbital.systemView.visible && !document.body.classList.contains('body-mode') && window.__orbital.systemView.viewer.useDefaultRenderLoop));
  }
  await p.evaluate(() => { if (window.__orbital.systemView.visible) window.__orbital.systemView.hide(); }); await sleep(900);
  check('systemHide', await p.evaluate(() => !window.__orbital.systemView.visible));
  await p.evaluate(() => window.__orbital.moonView.show()); await sleep(1400);
  check('moonShow', await p.evaluate(() => window.__orbital.moonView.visible));
  await p.evaluate(() => window.__orbital.moonView.hide()); await sleep(900);
  check('moonHide', await p.evaluate(() => !window.__orbital.moonView.visible));

  // --- launch timeline ---
  const tl = await p.evaluate(() => {
    document.getElementById('toggle-timeline').click();
    const y = document.getElementById('tl-year'); y.value = '1965'; y.dispatchEvent(new Event('input', { bubbles: true }));
    const label = document.getElementById('tl-label').textContent;
    document.getElementById('toggle-timeline').click();
    return label;
  });
  check('timelineScrub', /1965/.test(tl) && /tracked/.test(tl));

  // --- the guided tour: start → ISS stop selects, jump around, end tidies up ---
  const tourRes = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const O = window.__orbital;
    O.tour.start();
    await nap(1800);
    const s1 = {
      cardShown: !document.getElementById('tour-card').hidden,
      step: document.getElementById('tour-step').textContent,
      title: document.getElementById('tour-title').textContent,
      issSelected: O.selected && O.catalog[O.selected.index]?.norad === 25544,
    };
    document.getElementById('tour-next').click();   // → Starlink shell
    await nap(900);
    const s2 = { group: O.groups.activeId(), step: document.getElementById('tour-step').textContent };
    document.getElementById('tour-next').click();   // → GPS + coverage
    await nap(1200);
    const s3 = { group: O.groups.activeId(), coverage: document.getElementById('toggle-coverage').checked };
    // The GPS stop must actually show GPS satellites: the camera has to back off
    // far enough to have the shell in view (it once stayed inside it — an empty globe).
    await nap(2600);   // the 1.5 s flight, and a frame or two
    {
      const scene = O.viewer.scene, w = scene.canvas.clientWidth, h = scene.canvas.clientHeight;
      let shown = 0, onScreen = 0;
      for (let i = 0; i < O.catalog.length; i++) {
        if (!O.swarm._visible[i] || !Number.isFinite(O.lastBuf[3 * i])) continue;
        shown++;
        const P = { x: O.lastBuf[3 * i], y: O.lastBuf[3 * i + 1], z: O.lastBuf[3 * i + 2] };
        const at = scene.cartesianToCanvasCoordinates(P);
        if (!at || at.x < 0 || at.x > w || at.y < 0 || at.y > h) continue;
        // …and not behind the Earth: the sight line from the camera must clear the globe.
        const C = O.viewer.camera.positionWC, d = { x: P.x - C.x, y: P.y - C.y, z: P.z - C.z };
        const t = Math.max(0, Math.min(1, -(C.x * d.x + C.y * d.y + C.z * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z)));
        if (Math.hypot(C.x + t * d.x, C.y + t * d.y, C.z + t * d.z) > 6.4e6) onScreen++;
      }
      const c = O.viewer.camera.positionWC;
      s3.gps = { shown, onScreen, cameraKm: Math.round(Math.hypot(c.x, c.y, c.z) / 1000) };
    }
    O.tour.end();
    await nap(600);
    const done = {
      cardHidden: document.getElementById('tour-card').hidden,
      groupCleared: O.groups.activeId() === null,
      coverageOff: !document.getElementById('toggle-coverage').checked,
      active: O.tour.active,
    };
    return { s1, s2, s3, done };
  });
  check('tourStarts', tourRes.s1.cardShown && /^1 \/ 5$/.test(tourRes.s1.step) && tourRes.s1.issSelected);
  check('tourAdvances', tourRes.s2.group === 'starlink' && /^2 \/ 5$/.test(tourRes.s2.step)
    && tourRes.s3.group === 'gps' && tourRes.s3.coverage);
  // (The shell fits across the longer side of the window, so on a wide screen some
  // satellites are above and below the view: at least half must be in plain sight.)
  check('tourGpsStopShowsTheSatellites', tourRes.s3.gps.shown >= 20 && tourRes.s3.gps.onScreen >= tourRes.s3.gps.shown * 0.5 && tourRes.s3.gps.cameraKm > 40000);
  check('tourEndsClean', tourRes.done.cardHidden && tourRes.done.groupCleared && tourRes.done.coverageOff && !tourRes.done.active);
  R._tour = tourRes;

  // The tour's two parts: the fifth stop is the end of the short tour and
  // offers both ways on.  Real clicks — these buttons are new.
  {
    const card = () => p.evaluate(() => ({
      step: document.getElementById('tour-step').textContent,
      next: document.getElementById('tour-next').textContent,
      stop: !document.getElementById('tour-stop').hidden,
      hint: !document.getElementById('tour-hint').hidden,
      shown: !document.getElementById('tour-card').hidden,
      active: window.__orbital.tour.active,
    }));
    const toFifth = async () => {
      await p.evaluate(() => window.__orbital.tour.start());
      await sleep(1200);
      for (let i = 0; i < 4; i++) { await p.locator('#tour-next').click(); await sleep(900); }
    };
    await p.evaluate(() => window.__orbital.tour.start());
    await sleep(1200);
    const first = await card();
    await p.evaluate(() => window.__orbital.tour.end());
    await toFifth();
    const fifth = await card();
    await p.locator('#tour-stop').click();
    await sleep(600);
    const stopped = await card();
    const tidy = await p.evaluate(() => ({ timelineOff: !document.getElementById('toggle-timeline').checked, group: window.__orbital.groups.activeId() }));
    await toFifth();
    await p.locator('#tour-next').click();
    await sleep(1500);
    const sixth = await card();
    const moon = await p.evaluate(() => window.__orbital.moonView.visible);
    await p.locator('#tour-close').click();
    await sleep(900);
    const closed = await p.evaluate(() => ({ active: window.__orbital.tour.active, moon: window.__orbital.moonView.visible, earth: !document.body.classList.contains('moon-mode') }));
    R._tourParts = { first, fifth, stopped, tidy, sixth, moon, closed };
    check('tourShortPartOffersNoExitEarly', !first.stop && !first.hint && /^Next/.test(first.next));
    check('tourFifthStopOffersBothWays', /^5 \/ 5$/.test(fifth.step) && fifth.stop && fifth.hint && /Moon and planets/.test(fifth.next));
    check('tourFinishHereEndsItCleanly', !stopped.shown && !stopped.active && tidy.timelineOff && tidy.group === null);
    check('tourCarriesOnToTheSecondPart', /^1 \/ 7$/.test(sixth.step) && moon && !sixth.stop && !sixth.hint && sixth.active);
    if (closed.moon) { await p.evaluate(() => window.__orbital.moonView.hide()); await sleep(900); }
  }
  await p.evaluate(() => { document.getElementById('info-close')?.click(); });   // drop the tour's ISS selection
  await sleep(400);

  // --- group focus: Starlink chip filters the swarm + is deep-linkable ---
  const grp = await p.evaluate(() => {
    const O = window.__orbital;
    const chip = document.querySelector('.group-chip[data-id=starlink]');
    const count = chip?.querySelector('.g-count')?.textContent;
    chip?.click();
    const r = {
      hasChip: !!chip, count,
      active: O.groups.activeId(), hash: location.hash,
      keepStarlink: O.groups.passes({ name: 'STARLINK-1', meta: {} }),
      dropOther: O.groups.passes({ name: 'ISS (ZARYA)', meta: { owner: 'US' } }),
    };
    chip?.click();   // clear
    r.clearedActive = O.groups.activeId();
    return r;
  });
  check('groupFocus', grp.hasChip && grp.active === 'starlink' && /group=starlink/.test(grp.hash)
    && grp.keepStarlink && !grp.dropOther && grp.clearedActive === null);
  R._group = grp;

  // --- coverage overlay: toggle adds an imagery layer + a peak readout, off removes
  // it, and the overlay follows the focused group (GPS → 10° receiver mask) ---
  const cov = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const O = window.__orbital;
    const before = O.viewer.imageryLayers.length;
    document.getElementById('toggle-coverage').click();
    await nap(4500);
    const on = { layers: O.viewer.imageryLayers.length, enabled: O.coverage.enabled, count: document.getElementById('cov-count').textContent, label: document.getElementById('cov-label').textContent };
    document.querySelector('.group-chip[data-id=gps]')?.click();   // overlay follows the focused group
    await nap(4500);
    const gps = { label: document.getElementById('cov-label').textContent, mask: document.getElementById('cov-mask').textContent, count: document.getElementById('cov-count').textContent };
    document.querySelector('.group-chip[data-id=gps]')?.click();   // clear focus
    document.getElementById('toggle-coverage').click();
    await nap(400);
    return { before, on, gps, offLayers: O.viewer.imageryLayers.length };
  });
  check('coverageOverlay', cov.on.enabled && cov.on.layers > cov.before && /\d/.test(cov.on.count)
    && cov.on.label === 'Starlink' && cov.offLayers === cov.before);
  check('coverageFollowsGroup', cov.gps.label === 'GPS' && cov.gps.mask === '10°' && /\d/.test(cov.gps.count));
  R._cov = cov;

  // --- the Missions chapter — REAL interactions only (hit-tested clicks, real
  // wheel scrolling).  Synthetic element.click() once let this feature ship
  // unusable: the overlay rendered without its fixed/scroll chrome, so nothing
  // below the fold was reachable by a human, while DOM-level checks passed.
  const mi = {};
  await p.click('#missions-toggle');                              // real topbar click
  await p.locator('#missions .mi-card').first().waitFor({ state: 'visible', timeout: 8000 });
  mi.cards = await p.locator('#missions .mi-card').count();
  mi.flyBtns = await p.locator('#missions .mi-fly').count();
  // the live tail arrives async — poll (CI runners are slow under software GL)
  mi.liveRows = 0;
  for (let i = 0; i < 20 && !mi.liveRows; i++) { await sleep(500); mi.liveRows = await p.locator('#missions .mi-live-row').count(); }
  mi.liveText = await p.evaluate(() => document.getElementById('mi-live')?.textContent.slice(0, 100) ?? '');
  // Scrollability, asserted two deterministic ways (both catch the original
  // "no overlay chrome" bug, where the overlay wasn't a scroll container at all):
  // structurally, and via a real hit-tested click on the "Now" era chip that must
  // drive the container's scroll position to the live tail.  The raw mouse-wheel
  // is ALSO exercised and recorded, but not asserted — CI compositors under
  // software GL drop/delay wheel events even when human scrolling works fine
  // (observed: wheel=0 on the runner while chip-scroll hit 17,814 px).
  mi.scrollRange = await p.evaluate(() => { const el = document.getElementById('missions'); return el.scrollHeight - el.clientHeight; });
  mi.wheelTop = 0;
  for (let a = 0; a < 3 && mi.wheelTop < 500; a++) {
    await p.mouse.move(640, 400);
    await p.mouse.wheel(0, 1500);
    for (let i = 0; i < 4 && mi.wheelTop < 500; i++) { await sleep(500); mi.wheelTop = await p.evaluate(() => document.getElementById('missions').scrollTop); }
  }
  await p.locator('#missions .mi-nav-now').click();   // real click on the era chip
  // the chip scrolls smoothly (animated) — poll to completion instead of sampling mid-flight
  mi.scrollAfterNow = 0;
  for (let i = 0; i < 16 && mi.scrollAfterNow < 10000; i++) {
    await sleep(500);
    mi.scrollAfterNow = await p.evaluate(() => document.getElementById('missions').scrollTop);
  }
  // real fly-to: scroll the ISS card into view and click its button for real
  const issFly = p.locator('#missions .mi-card', { hasText: 'International Space Station' }).locator('.mi-fly');
  await issFly.scrollIntoViewIfNeeded();
  await issFly.click();
  await sleep(1500);
  mi.closed = await p.evaluate(() => document.getElementById('missions').hidden);
  mi.issSelected = await p.evaluate(() => window.__orbital.selected
    && window.__orbital.catalog[window.__orbital.selected.index]?.norad === 25544);
  check('missionsOpensReal', mi.cards > 55 && mi.flyBtns > 30);
  check('missionsScrolls', mi.scrollRange > 5000 && mi.scrollAfterNow > 10000);
  check('missionsLiveTail', mi.liveRows >= 8);
  check('missionsFlyToReal', mi.closed && mi.issSelected === true);
  R._missions = mi;
  await p.evaluate(() => { document.getElementById('info-close')?.click(); });
  await sleep(400);

  // --- partial NORAD search: "255" must now surface the ISS (25544), which the
  //     old exact-only matcher missed entirely ---
  await p.fill('#search', '255');
  await sleep(300);
  const nsearch = await p.evaluate(() => [...document.querySelectorAll('#search-results .rid')].map((e) => e.textContent));
  check('searchPartialNorad', nsearch.includes('25544'));
  R._nsearch = nsearch.slice(0, 6);
  await p.fill('#search', '');
  await sleep(150);

  // --- the catalog browser — REAL interactions (hit-tested clicks, real typing,
  //     real scroll of the virtual list). All rows must be browsable but only a
  //     window rendered; filter/regime/Enter-to-fly must all work. ---
  const cb = {};
  await p.click('#catalog-toggle');
  await p.locator('#catalog .cat-row').first().waitFor({ state: 'visible', timeout: 8000 });
  cb.renderedRows = await p.locator('#catalog .cat-row').count();     // virtual: a small window, not 17k
  cb.sizerHeight = await p.evaluate(() => document.querySelector('#catalog .cat-sizer').offsetHeight);
  // virtual scroll: jump deep, the top rendered row must change to a later index
  cb.topBefore = await p.evaluate(() => document.querySelector('#catalog .cat-id')?.textContent);
  await p.evaluate(() => { const s = document.getElementById('catalog-scroll'); s.scrollTop = 200000; s.dispatchEvent(new Event('scroll')); });
  await sleep(300);
  cb.topAfter = await p.evaluate(() => document.querySelector('#catalog .cat-id')?.textContent);
  // filter by exact NORAD ID
  await p.fill('#catalog-q', '25544');
  await sleep(400);
  cb.filterCount = await p.evaluate(() => document.getElementById('catalog-count').textContent);
  cb.filterFirst = await p.evaluate(() => document.querySelector('#catalog .cat-id')?.textContent);
  // regime chip filters (real click)
  await p.fill('#catalog-q', '');
  await sleep(200);
  await p.locator('#catalog .cat-chip', { hasText: 'GEO' }).click();
  await sleep(400);
  cb.geoAllBadges = await p.evaluate(() => [...document.querySelectorAll('#catalog .cat-badge')].every((b) => b.textContent === 'GEO'));
  // Enter-to-fly on an exact ID: closes the overlay + selects the ISS
  await p.locator('#catalog .cat-chip', { hasText: 'All' }).click();
  await p.fill('#catalog-q', '25544');
  await sleep(300);
  await p.press('#catalog-q', 'Enter');
  await sleep(1500);
  cb.flewClosed = await p.evaluate(() => document.getElementById('catalog').hidden);
  cb.flewIss = await p.evaluate(() => window.__orbital.selected && window.__orbital.catalog[window.__orbital.selected.index]?.norad === 25544);
  check('catalogVirtualizes', cb.renderedRows > 5 && cb.renderedRows < 60 && cb.sizerHeight > 100000);
  check('catalogScrolls', cb.topBefore !== cb.topAfter);
  check('catalogFilters', /^1 of/.test(cb.filterCount) && cb.filterFirst === '25544' && cb.geoAllBadges);
  check('catalogFlyTo', cb.flewClosed && cb.flewIss === true);
  R._catalog = cb;
  await p.evaluate(() => { document.getElementById('info-close')?.click(); });
  await sleep(400);

  // --- a11y landmarks + combobox ---
  const a11y = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const h1 = document.querySelector('h1'); const main = document.querySelector('[role=main], main');
    const box = document.getElementById('search'); box.focus();
    box.value = 'STARLINK'; box.dispatchEvent(new Event('input', { bubbles: true })); await nap(100);
    const expanded = box.getAttribute('aria-expanded') === 'true';
    const opts = document.querySelectorAll('#search-results [role=option]').length;
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await nap(50);
    const active = !!box.getAttribute('aria-activedescendant');
    box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true }));
    return { h1: !!(h1 && h1.textContent.trim()), main: !!main, combobox: box.getAttribute('role') === 'combobox', expanded, opts, active };
  });
  check('a11yLandmarks', a11y.h1 && a11y.main);
  check('a11yCombobox', a11y.combobox && a11y.expanded && a11y.opts > 0 && a11y.active);

  // --- idle-pause: propagation ticks on Earth, stops in System view ---
  const idle = await p.evaluate(async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const a = window.__orbital.posTicks; await nap(1600); const earth = window.__orbital.posTicks - a;
    window.__orbital.systemView.show(); await nap(500);
    const c = window.__orbital.posTicks; await nap(1600); const sys = window.__orbital.posTicks - c;
    window.__orbital.systemView.hide(); await nap(500);
    return { earth, sys };
  });
  check('propagatesInEarthView', idle.earth > 0);
  check('pausesInSystemView', idle.sys === 0);
  R._idle = idle;

  // The recovery card (recover.js) is for real failures; a healthy run must never raise it.
  check('noRecoveryCard', await p.evaluate(() => !document.getElementById('recover-card') && !window.__orbital.events.some((e) => e.startsWith('error/'))));
  // …and must not claim a newer version exists when the server has this very build.
  check('noFalseUpdatePrompt', await p.evaluate(() => !document.querySelector('.toast.update')));
  // The help card says when the data on screen was fetched — how anyone can tell
  // whether a device is up to date.
  // …and where it comes from is on screen in the side panel, each source linked.
  check('dataSourcesCredited', await p.evaluate(() => {
    const el = document.getElementById('data-credit'); const r = el.getBoundingClientRect();
    const links = [...el.querySelectorAll('a')].map((a) => a.href);
    return r.width > 0 && r.height > 0 && /Space-Track/.test(el.textContent) && /CelesTrak/.test(el.textContent)
      && links.includes('https://www.space-track.org/') && links.includes('https://celestrak.org/');
  }));
  R._dataDate = await p.evaluate(() => document.getElementById('data-version').textContent);
  check('dataDateShown', /^satellite data: \d{1,2} \w{3} \d{4},? \d\d:\d\d UTC$/.test(R._dataDate));
  check('noPageErrors', pageErrors.length === 0);

  // ---- the share pages: a static page for each telescope picture and for a few spacecraft, a gallery of the
  // pictures and a sitemap, written into the built site (tools/build-share-pages.mjs) so a search engine can
  // find them and a shared link previews the thing itself.  (A dev server has none of them: nothing to check.)
  {
    const map = await p.evaluate(async (u) => { try { const r = await fetch(`${u}sitemap.xml`); return r.ok ? await r.text() : ''; } catch { return ''; } }, URL);
    if (!map && !/\/orbital\/$/.test(URL)) R._sharePages = 'not checked: this server has no built site';
    else {
      const LIVE = 'https://jerredcook.github.io/orbital/';
      const pics = await p.evaluate(() => window.__orbital.galaxyView.pictures.map((q) => ({ id: q.id, shape: q.halfW / q.halfH })));
      const locs = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      check('sitemapNamesEveryPage', locs.length === pics.length + 9 && new Set(locs).size === locs.length && locs.every((l) => l.startsWith(LIVE))
        && locs.includes(LIVE) && locs.includes(`${LIVE}pictures/`) && pics.every((q) => locs.includes(`${LIVE}pictures/${q.id}/`)) && locs.includes(`${LIVE}satellites/iss/`));
      const s = await b.newPage({ viewport: { width: 1280, height: 800 } });
      await blockCelestrak(s, celestrakHits);
      const offSite = []; s.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('data:')) offSite.push(r.url().slice(0, 80)); });
      await s.goto(`${URL}pictures/pillars-of-creation/`, { waitUntil: 'load', timeout: 30000 });
      const pg = await s.evaluate(async (live) => {
        const i = document.querySelector('figure img'), go = document.querySelector('a.go'), g = go.getBoundingClientRect(), r = i.getBoundingClientRect();
        const card = document.querySelector('meta[property="og:image"]').content, got = await fetch(card.replace(live, new URL('../../', location.href).href));
        return { h1: document.querySelector('h1').textContent, title: document.title, loaded: i.complete && i.naturalWidth > 0, shape: r.width / r.height, go: go.getAttribute('href'),
          goSeen: g.top > 0 && g.bottom <= innerHeight, card, cardThere: got.ok && /image\/jpeg/.test(got.headers.get('content-type') || ''),
          canon: document.querySelector('link[rel=canonical]').href, words: document.querySelector('.about').textContent, credit: document.querySelector('figcaption').textContent,
          noScroll: document.documentElement.scrollWidth <= innerWidth };
      }, LIVE);
      const want = pics.find((q) => q.id === 'pillars-of-creation');
      R._sharePage = `${pg.title} | shape ${pg.shape.toFixed(3)} (the picture's: ${want ? want.shape.toFixed(3) : '?'})`;
      check('sharePageShowsThePicture', pg.h1 === 'Pillars of Creation' && pg.loaded && !!want && Math.abs(pg.shape - want.shape) < 0.01 && pg.noScroll
        && /^This is the Webb telescope’s 2022 picture of the Pillars of Creation/.test(pg.words) && !/flat picture/.test(pg.words) && /^Picture: NASA/.test(pg.credit));
      check('sharePagePreviewsItself', pg.card === `${LIVE}galaxy/cards/pillars-of-creation.jpg` && pg.cardThere && pg.canon === `${LIVE}pictures/pillars-of-creation/`);
      check('sharePageButtonInSight', pg.goSeen && pg.go === '../../#galaxy=pillars-of-creation');
      // the gallery: every picture once, and the first thumbnails there to see
      await s.goto(`${URL}pictures/`, { waitUntil: 'load', timeout: 30000 });
      await s.waitForFunction(() => { const i = document.querySelector('.grid img'); return i && i.complete; }, null, { timeout: 15000 }).catch(() => {});
      const gal = await s.evaluate(() => { const a = [...document.querySelectorAll('.grid a')].map((e) => e.getAttribute('href')), i = document.querySelector('.grid img');
        return { n: a.length, uniq: new Set(a).size, first: a[0], thumb: i.complete && i.naturalWidth === 360, noScroll: document.documentElement.scrollWidth <= innerWidth }; });
      check('galleryListsEveryPicture', gal.n === pics.length && gal.uniq === gal.n && gal.first === `${pics[0].id}/` && gal.thumb && gal.noScroll);
      // a spacecraft's page
      await s.goto(`${URL}satellites/iss/`, { waitUntil: 'load', timeout: 30000 });
      const iss = await s.evaluate(() => { const i = document.querySelector('figure img'); return { h1: document.querySelector('h1').textContent, loaded: i.complete && i.naturalWidth === 1200, go: document.querySelector('a.go').getAttribute('href') }; });
      check('spacecraftPageLeadsToTheStation', iss.h1 === 'The International Space Station' && iss.loaded && iss.go === '../../#sat=25544');
      // none of these pages asks anyone else for anything under a test (their page-view count is for the live site only)
      R._sharePagesOffSite = offSite.slice(0, 3);
      check('sharePagesStayOnSite', offSite.length === 0);
      // …and the button on a picture's page opens the app at that picture
      await s.goto(`${URL}pictures/whirlpool-galaxy/`, { waitUntil: 'load', timeout: 30000 });
      await s.locator('a.go').click();
      const there = await s.waitForFunction(() => window.__orbital?.galaxyView?.focus === 'whirlpool-galaxy' && !window.__orbital.galaxyView.flying, null, { timeout: 90000 }).then(() => true, () => false);
      check('sharePageFliesThere', there && await s.evaluate(() => location.hash === '#galaxy=whirlpool-galaxy' && /24 million/.test(document.getElementById('galaxy-dist').textContent)));
      await s.close();
    }
  }

  // ---- capture mode (?clip): it must wait for Space.  A mouse click — which
  // setting up a screen recording always involves — must NOT start it.
  {
    const c = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await blockCelestrak(c, celestrakHits);
    await c.goto(`${URL}?clip=10`, { waitUntil: 'load', timeout: 30000 });
    await c.waitForFunction(() => /press Space/.test(document.getElementById('clip-hint')?.textContent || ''), { timeout: 45000 });
    const clip = () => c.evaluate(() => ({ year: Number(document.getElementById('clip-year').textContent), hint: !document.getElementById('clip-hint').hidden, end: Number(document.getElementById('tl-year').max) }));
    // The clip hides the app's "data is old" badge, so it must carry its own
    // warning exactly when the catalog is 3+ days old (the bundled snapshot this
    // suite runs on is fresh just after a refresh and stale a week later).
    const stale = await c.evaluate(() => {
      const ep = window.__orbital.catalog.map((s) => {
        const yy = parseInt(s.l1.slice(18, 20), 10), day = parseFloat(s.l1.slice(20, 32));
        return Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (day - 1) * 86_400_000;
      }).filter(Number.isFinite).sort((x, y) => x - y);
      const ageDays = (Date.now() - ep[ep.length >> 1]) / 86_400_000;
      return { ageDays, warned: /snapshot about \d+ days old/.test(document.querySelector('#clip-hint .clip-warn')?.textContent || '') };
    });
    check('clipWarnsExactlyWhenDataIsOld', stale.warned === (Math.round(stale.ageDays) >= 3));
    await c.mouse.click(640, 360); await c.mouse.click(200, 500);
    await sleep(1800);
    const idle = await clip();
    check('clipIgnoresMouseClicks', idle.year === 1957 && idle.hint);
    await c.keyboard.press('Space');
    await sleep(1200);
    const held = await clip();
    check('clipHoldsOpeningFrame', held.year === 1957 && !held.hint);   // playing, but still on the first frame
    let moved = held;
    for (let i = 0; i < 20 && moved.year === 1957; i++) { await sleep(300); moved = await clip(); }
    check('clipStartsOnSpace', moved.year > 1957);
    let fin = moved;
    for (let i = 0; i < 60 && fin.year < fin.end; i++) { await sleep(500); fin = await clip(); }
    await sleep(1200);
    check('clipHoldsFinalFrame', fin.year === fin.end && (await clip()).year === fin.end);
    // The label must say what the dots are (today's active satellites), with
    // debris out of both the picture and the number.
    const lab = await c.evaluate(() => {
      const o = window.__orbital, text = document.getElementById('clip-count').textContent;
      const junk = /\bDEB\b|\bR\/B/;
      return {
        text, n: Number(text.split(' ')[0].replace(/\D/g, '')),
        // (a handful of new objects have no launch designator yet, so no year to appear in)
        sats: o.catalog.filter((s) => s.kind === 'SAT' && s.launchYear != null && s.launchYear <= new Date().getUTCFullYear()).length,
        junkCounted: o.catalog.filter((s) => s.kind === 'SAT' && junk.test(s.name)).length,
        debOff: ['DEB', 'DEAD', 'RB'].every((c) => !document.querySelector(`input[data-cat="${c}"]`).checked),
        stale: !!document.querySelector('#clip-hint .clip-warn'),
      };
    });
    // "today's" only on current data; on an old snapshot it must give the date instead.
    const wording = lab.stale ? /active satellites as of \d+ \w+ \d{4}$/ : /of today’s active satellites$/;
    check('clipCountIsActiveSatellites', wording.test(lab.text) && lab.n === lab.sats && lab.debOff);
    check('clipNeverCountsDebrisAsSatellites', lab.junkCounted === 0);
    await c.keyboard.press('r');
    await sleep(600);
    check('clipReplays', (await clip()).year < fin.end);
    await c.close();
  }

  // ---- a first visit on a desktop: the starter card sits beside the globe —
  // clear of the legend, the time bar and the top bar — and gives way the moment
  // the visitor reaches for the top bar themselves.
  {
    const cx = await b.newContext({ viewport: { width: 1280, height: 800 } });   // empty storage: a new visitor
    await blockCelestrak(cx, celestrakHits);
    const s = await cx.newPage();
    await s.goto(URL, { waitUntil: 'load', timeout: 30000 });
    await s.waitForFunction(() => window.__orbital?.feedSettled && window.__orbital.catalog.length > 500 && window.__orbital.lastBuf, null, { timeout: 60000 });
    await sleep(1500);
    const lay = await s.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const hit = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      const st = r('starter');
      return {
        shown: !document.getElementById('starter').hidden && st.width > 0, welcomeHidden: document.getElementById('welcome').hidden,
        inside: st.left >= 0 && st.top >= 0 && st.right <= innerWidth && st.bottom <= innerHeight,
        clear: !hit(st, r('legend')) && !hit(st, r('timebar')) && !hit(st, r('topbar')),
        verb: document.getElementById('starter-verb').textContent, head: document.getElementById('starter-head').textContent,
      };
    });
    R._starter = lay;
    check('firstVisitShowsStarterNotDialog', lay.shown && lay.welcomeHidden && lay.inside && lay.clear && lay.verb === 'Click' && /^Orbital shows [\d,]+ working satellites/.test(lay.head));
    await s.locator('#help-toggle').click();
    await sleep(300);
    check('starterYieldsToTopBar', await s.evaluate(() => document.getElementById('starter').hidden && !document.getElementById('welcome').hidden && localStorage.getItem('orbital.welcomed') === '1'));
    await s.locator('#welcome-go').click();
    await s.reload({ waitUntil: 'load' });
    await s.waitForFunction(() => window.__orbital?.feedSettled && window.__orbital.catalog.length > 500, null, { timeout: 60000 });
    check('starterShownOnlyOnce', await s.evaluate(() => document.getElementById('starter').hidden && document.getElementById('welcome').hidden));

    // The legend's own ▶ and the readout on the globe are one control: starting
    // from either shows on both, and the run is paced (sparse decades go by
    // quickly), not a flat year per second.
    await s.locator('#toggle-timeline').check();
    await s.locator('#tl-play').click();
    const t0 = Date.now();
    let yr = 1957;
    for (let i = 0; i < 80 && yr < 1975; i++) { await sleep(250); yr = await s.evaluate(() => Number(document.getElementById('tl-hud-year').textContent)); }
    const took = (Date.now() - t0) / 1000;
    R._timelinePace = { yr, took: +took.toFixed(1) };
    const both = await s.evaluate(() => ({ hud: document.getElementById('tl-hud-play').textContent, legend: document.getElementById('tl-play').textContent,
      label: document.getElementById('tl-label').textContent, year: document.getElementById('tl-hud-year').textContent }));
    check('timelineReadoutMirrorsLegend', yr >= 1975 && both.hud === '⏸' && both.legend === '⏸' && both.label.startsWith(both.year));
    await cx.close();
  }
  // The stars and galaxies are on the front door: a button on the first-visit card, and two chips on the welcome card.
  {
    const cx = await b.newContext({ viewport: { width: 1280, height: 800 } });   // empty storage: a new visitor
    await blockCelestrak(cx, celestrakHits);
    const s = await cx.newPage();
    await s.goto(URL, { waitUntil: 'load', timeout: 30000 });
    await s.waitForFunction(() => window.__orbital?.feedSettled && window.__orbital.catalog.length > 500 && window.__orbital.lastBuf, null, { timeout: 60000 });
    await sleep(1500);
    const fits = await s.evaluate(() => { const b = document.getElementById('starter-stars').getBoundingClientRect(), c = document.getElementById('starter').getBoundingClientRect(); return b.width > 100 && b.left >= c.left && b.right <= c.right && b.bottom <= c.bottom && c.bottom <= innerHeight; });
    await s.locator('#starter-stars').click();
    await s.waitForFunction(() => window.__orbital.galaxyView.ready, null, { timeout: 120000 }).catch(() => {});
    check('starterFliesOutToTheStars', fits && await s.evaluate(() => window.__orbital.galaxyView.ready && window.__orbital.galaxyView.focus === 'sun' && document.getElementById('starter').hidden && location.hash === '#galaxy'));
    await s.close();
    // The welcome card's chip, on a page of its own.  (This used to carry on in the page above, clicking its
    // way back out of the stars and the solar system first: on the CI runners, with two 3D views just opened
    // and nothing yet drawn in one of them, those two clicks could not get a turn inside 30 s, and the deploy
    // of 0.6.20 stopped there twice.  Leaving a view is checked where the suite has always checked it, above.)
    const w = await cx.newPage();
    await w.goto(URL, { waitUntil: 'load', timeout: 30000 });
    await w.waitForFunction(() => window.__orbital?.feedSettled && window.__orbital.catalog.length > 500 && window.__orbital.lastBuf, null, { timeout: 60000 });
    await sleep(1000);
    await w.locator('#help-toggle').click({ timeout: 60000 });
    await sleep(300);
    await w.locator('.welcome-chip[data-go="galaxy:whirlpool-galaxy"]').click({ timeout: 60000 });
    await w.waitForFunction(() => window.__orbital.galaxyView.focus === 'whirlpool-galaxy' && !window.__orbital.galaxyView.flying, null, { timeout: 120000 }).catch(() => {});
    check('welcomeChipFliesToAGalaxy', await w.evaluate(() => window.__orbital.galaxyView.focus === 'whirlpool-galaxy' && document.getElementById('welcome').hidden && location.hash === '#galaxy=whirlpool-galaxy' && /Whirlpool/.test(document.getElementById('galaxy-caption').textContent)));
    // …and a link that ends in #galaxy=tour opens the stars and starts the tour by itself
    await w.goto('about:blank');
    await w.goto(`${URL}#galaxy=tour`, { waitUntil: 'load', timeout: 30000 });
    await w.waitForFunction(() => !!window.__orbital?.galaxyView?.tour && window.__orbital.galaxyView.focus === 'alpha-centauri', null, { timeout: 120000 }).catch(() => {});
    check('galaxyTourLinkStartsIt', await w.evaluate(() => { const g = window.__orbital.galaxyView; return g.visible && !!g.tour && g.tour.at === 0 && g.focus === 'alpha-centauri' && /stop the tour · 1 of 12/i.test(document.getElementById('galaxy-tour').innerText); }));
    await cx.close();
  }
  // Objects catalogued since July 2026 have six-digit numbers, which the
  // element text can only carry in Alpha-5 form (tools/omm.mjs).  When the data
  // has any, they must be real citizens: positioned, searchable by their real
  // number, and shown with it — never as NaN or as the letter-coded field.
  // (The fetched data always has them; the committed snapshot may not yet.)
  {
    const six = await p.evaluate(async () => {
      const o = window.__orbital, nap = (ms) => new Promise((r) => setTimeout(r, ms));
      // Real ones only: 100000–339999 is what Alpha-5 can write.  (This suite adds a
      // fake object numbered 999999001 earlier on, for the escaping test.)
      const idx = []; for (let i = 0; i < o.catalog.length; i++) if (o.catalog[i].norad >= 100000 && o.catalog[i].norad <= 339999) idx.push(i);
      const noNaN = o.catalog.every((c) => Number.isInteger(c.norad) && c.norad > 0);
      if (!idx.length) return { count: 0, noNaN };
      let placed = 0; for (const i of idx) if (Number.isFinite(o.lastBuf[3 * i])) placed++;
      const sat = o.catalog[idx.find((i) => Number.isFinite(o.lastBuf[3 * i])) ?? idx[0]];   // one that is on screen
      const box = document.getElementById('search');
      box.value = String(sat.norad); box.dispatchEvent(new Event('input', { bubbles: true })); await nap(500);
      const row = document.querySelector('#search-results .result-row'); const rowText = row?.textContent ?? '';
      row?.click(); await nap(1200);
      const out = { count: idx.length, placed, noNaN, norad: sat.norad, rowText, selected: o.selected ? o.catalog[o.selected.index].norad : null,
        shown: document.getElementById('info-norad').textContent, hash: location.hash, year: sat.launchYear };
      document.getElementById('info-close').click(); await nap(300);
      return out;
    });
    R._sixDigit = six;
    check('everyObjectHasARealNumber', six.noNaN);
    check('sixDigitObjectsWork', six.count === 0 || (six.placed > six.count * 0.9 && six.selected === six.norad && six.shown === String(six.norad)
      && six.hash === `#sat=${six.norad}`));
  }

  // Everything else in orbit — inactive satellites, rocket bodies, debris — has
  // its own legend row, colour and label, and is never counted as a satellite.
  // (Present when the data came from Space-Track; a build from the committed
  // snapshot has active satellites only, and then only the invariants apply.)
  {
    const cats = await p.evaluate(async () => {
      const o = window.__orbital, nap = (ms) => new Promise((r) => setTimeout(r, ms));
      const num = (id) => Number(document.getElementById(id).textContent.replace(/\D/g, '')) || 0;
      const by = {}; for (const s of o.catalog) by[s.kind] = (by[s.kind] || 0) + 1;
      const legend = { active: num('count-LEO') + num('count-MEO') + num('count-GEO') + num('count-HEO'), DEAD: num('count-DEAD'), RB: num('count-RB'), DEB: num('count-DEB') };
      const out = { by, legend, kindsOk: o.catalog.every((s) => ['SAT', 'DEAD', 'RB', 'DEB'].includes(s.kind)) };
      const pick = (kind) => o.catalog.findIndex((s, i) => s.kind === kind && Number.isFinite(o.lastBuf[3 * i]) && s.norad < 900000000);
      const label = async (kind) => { const i = pick(kind); if (i < 0) return null; o.selectByIndex(i); await nap(500); const t = document.getElementById('info-regime').textContent; document.getElementById('info-close').click(); await nap(200); return t; };
      out.labels = { SAT: await label('SAT'), DEAD: await label('DEAD'), RB: await label('RB'), DEB: await label('DEB') };
      // The globe opens on the working satellites; the other three kinds are
      // unticked.  A row switches exactly its own kind on and off.
      const shown = (kind) => { let n = 0; const v = o.swarm._visible; for (let i = 0; i < o.catalog.length; i++) if (o.catalog[i].kind === kind && v[i]) n++; return n; };
      const box = document.querySelector('input[data-cat="DEAD"]');
      const ticks = (cats) => cats.map((c) => document.querySelector(`input[data-cat="${c}"]`).checked);
      out.opening = { orbits: ticks(['LEO', 'MEO', 'GEO', 'HEO']), others: ticks(['DEAD', 'RB', 'DEB']), SAT: shown('SAT'), DEAD: shown('DEAD'), RB: shown('RB'), DEB: shown('DEB') };
      // A group chip's number counts the kinds that are ticked, so it matches the dots the chip shows.
      const chipNum = (id) => { const el = document.querySelector(`.group-chip[data-id=${id}]`); return el && !el.hidden ? Number(el.querySelector('.g-count').textContent.replace(/\D/g, '')) : null; };
      const members = (test, kinds) => o.catalog.filter((s) => kinds.includes(s.kind) && test(s)).length;
      const isUs = (s) => s.meta?.owner === 'US', isStarlink = (s) => s.name.toUpperCase().startsWith('STARLINK');
      out.chips = { us: chipNum('us'), starlink: chipNum('starlink'), usWant: members(isUs, ['SAT']), starlinkWant: members(isStarlink, ['SAT']), usAll: members(isUs, ['SAT', 'DEAD', 'RB', 'DEB']) };
      box.click(); await nap(300);
      out.toggle = { onDead: shown('DEAD'), onSat: shown('SAT'), onDeb: shown('DEB'), saved: localStorage.getItem('orbital.show') };
      out.chips.usWithDead = chipNum('us'); out.chips.usWithDeadWant = members(isUs, ['SAT', 'DEAD']);
      box.click(); await nap(300);
      out.toggle.backOff = shown('DEAD');
      out.chips.usAfter = chipNum('us');
      out.toggle.savedAfter = localStorage.getItem('orbital.show');
      // An object of a hidden kind can still be picked from search or the catalog, and is drawn on its own.
      const deb = pick('DEB');
      if (deb >= 0) { o.selectByIndex(deb); await nap(600); out.hiddenKindSelected = { panel: !document.getElementById('infopanel').hidden, dotHidden: !o.swarm._visible[deb], selected: o.selected?.index === deb }; document.getElementById('info-close').click(); await nap(200); }
      return out;
    });
    R._categories = { by: cats.by, legend: cats.legend, labels: cats.labels };
    check('everyObjectHasAKind', cats.kindsOk);
    check('legendCountsMatchTheCatalogue', cats.legend.active === (cats.by.SAT || 0) && cats.legend.DEAD === (cats.by.DEAD || 0) && cats.legend.RB === (cats.by.RB || 0) && cats.legend.DEB === (cats.by.DEB || 0));
    check('labelsSayWhatAnObjectIs', /NORAD catalog$/.test(cats.labels.SAT || '') && (cats.labels.DEAD === null || /^INACTIVE SATELLITE · /.test(cats.labels.DEAD))
      && (cats.labels.RB === null || /^ROCKET BODY · /.test(cats.labels.RB)) && (cats.labels.DEB === null || /^(DEBRIS|UNIDENTIFIED OBJECT) · /.test(cats.labels.DEB)));
    R._opening = cats.opening;
    check('globeOpensOnWorkingSatellitesOnly', cats.opening.orbits.every(Boolean) && !cats.opening.others.some(Boolean)
      && cats.opening.SAT === (cats.by.SAT || 0) && cats.opening.DEAD === 0 && cats.opening.RB === 0 && cats.opening.DEB === 0);
    check('legendRowShowsItsOwnKindOnly', cats.toggle.onDead === (cats.by.DEAD || 0) && cats.toggle.onSat === cats.opening.SAT && cats.toggle.onDeb === 0 && cats.toggle.backOff === 0);
    R._chips = cats.chips;
    check('groupChipCountsWhatIsTicked', cats.chips.starlink === cats.chips.starlinkWant && cats.chips.starlink > 1000
      && (cats.chips.us === null ? cats.chips.usAll === 0 : cats.chips.us === cats.chips.usWant && cats.chips.usWithDead === cats.chips.usWithDeadWant && cats.chips.usAfter === cats.chips.usWant));
    check('legendChoiceIsRemembered', cats.toggle.saved === '{"DEAD":true,"RB":false,"DEB":false}' && cats.toggle.savedAfter === '{"DEAD":false,"RB":false,"DEB":false}');
    check('hiddenKindCanStillBeSelected', !cats.hiddenKindSelected || (cats.hiddenKindSelected.panel && cats.hiddenKindSelected.dotHidden && cats.hiddenKindSelected.selected));
  }

  // "What is this?" — the About section of the detail panel (src/about.js):
  // a photo with its credit, a description, the purpose and a link to read
  // more, for objects the site's about.json describes; nothing at all for the
  // rest.  (Present when the build has an about.json — it always should.)
  {
    const ab = await p.evaluate(async () => {
      const o = window.__orbital, nap = (ms) => new Promise((r) => setTimeout(r, ms));
      const objects = await o.loadAbout();
      if (!objects) return { available: false };
      const read = () => ({
        shown: !document.getElementById('info-about').hidden, desc: document.getElementById('about-desc').textContent, facts: document.getElementById('about-facts').textContent,
        wiki: document.getElementById('about-wiki').hidden ? null : document.getElementById('about-wiki').href,
        photo: document.getElementById('about-photo-link').hidden ? null : document.getElementById('about-photo').src, loaded: document.getElementById('about-photo').naturalWidth,
        photoPage: document.getElementById('about-photo-link').href, credit: document.getElementById('about-credit').textContent, creditLink: document.querySelector('#about-credit a')?.href ?? null,
        name: document.getElementById('info-name').textContent,
      });
      const select = async (i) => { o.selectByIndex(i); for (let k = 0; k < 20; k++) { await nap(200); if (!document.getElementById('info-about').hidden) break; } await nap(400); return read(); };
      const hubble = o.catalog.findIndex((s) => s.norad === 20580);
      const withEntry = hubble >= 0 && objects[20580] ? await select(hubble) : null;
      const bare = o.catalog.findIndex((s) => !objects[s.norad] && s.norad < 900000000);
      o.selectByIndex(bare); await nap(1200);
      const without = read();
      document.getElementById('info-close').click(); await nap(200);
      return { available: true, entries: Object.keys(objects).length, withEntry, without };
    });
    R._about = ab.available ? { entries: ab.entries, hubble: ab.withEntry && { desc: ab.withEntry.desc, facts: ab.withEntry.facts, credit: ab.withEntry.credit } } : { available: false };
    const w = ab.withEntry;
    check('aboutShowsWhatASatelliteIs', !ab.available || (!!w && w.shown && w.desc.length > 8 && /^Purpose: /.test(w.facts)
      && /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/.test(w.wiki || '')));
    check('aboutPhotoIsCredited', !ab.available || (!!w && /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/\S+\?width=\d+$/.test(w.photo || '') && w.loaded > 0
      && /^Photo: .+ · Wikimedia Commons$/.test(w.credit) && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(w.creditLink || '') && w.photoPage === w.creditLink));
    check('aboutAbsentWhenNothingIsKnown', !ab.available || (!ab.without.shown && ab.without.photo === null && ab.without.name.length > 0));
  }

  // Satellite data comes from the site itself (data/): in this whole run, no
  // page may have asked CelesTrak for anything.
  R._celestrakHits = celestrakHits.slice(0, 3);
  check('neverContactsCelestrak', celestrakHits.length === 0);
  check('dataComesFromTheSite', dataRequests.some((u) => /\/data\/meta\.json/.test(u)) && dataRequests.some((u) => /\/data\/active\.tle\?v=[0-9a-f]+/.test(u)));
} catch (e) {
  R._fatal = String(e).slice(0, 1600);   // the whole of a click's log: the reason is at the end of it
} finally {
  await b.close();
}

const fails = Object.entries(R).filter(([k, v]) => v === 'FAIL').map(([k]) => k);
console.log(JSON.stringify({ result: (fails.length || R._fatal) ? 'RED' : 'GREEN', fails, R, pageErrors, consoleErrors: consoleErrors.slice(0, 4) }, null, 1));
process.exit((fails.length || R._fatal) ? 1 : 0);
