import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { encodeStars, decodeStars, tint, STOPS, stopById, holeCaption, sunCaption, fmtLy, fmtSpeed, PICTURES, pictureById, placePicture, slug, starCaption, galaxyCaption, TOUR, stayFor, AKA, foldName, findRank, stopRank, LY_PER_PC } from '../src/galaxy-data.js';
import { readHash, writeHash } from '../src/deeplink.js';

const file = (name) => new URL(`../public/galaxy/${name}`, import.meta.url);
const dist = (p) => Math.hypot(p[0], p[1], p[2]);

describe('the star file format', () => {
  const stars = [
    { p: [0, 0, 0], M: 4.85, ci: 0.656 },                       // the Sun
    { p: [0.95, -0.9, -0.02], M: 4.38, ci: 0.71 },              // about where Alpha Centauri is
    { p: [-41.2, 127.6, -54.3], M: -2.4, ci: -0.09 },           // about where the Pleiades are
    { p: [3900, 250, -120], M: -6.1, ci: 1.6 },                 // a far supergiant
    { p: [0, 0, 55], M: 14.2, ci: 2.0 },                        // straight up out of the galaxy's plane
    { p: [0, 0, -55], M: 0, ci: 0 },                            // and straight down
    { p: [-10, -0.0001, 0], M: 1, ci: 0.3 },                    // just short of longitude 180°
  ];

  it('gives every star back where it was put, to a hair', () => {
    const back = decodeStars(encodeStars(stars));
    expect(back.count).toBe(stars.length);
    stars.forEach((s, i) => {
      const got = [back.pos[3 * i], back.pos[3 * i + 1], back.pos[3 * i + 2]], d = dist(s.p) || 1;
      expect(Math.hypot(got[0] - s.p[0], got[1] - s.p[1], got[2] - s.p[2]) / d).toBeLessThan(3e-4);
      expect(Math.abs(back.mag[i] - s.M)).toBeLessThanOrEqual(1 / 12 + 1e-6);
      expect(Math.abs(back.ci[i] - s.ci)).toBeLessThanOrEqual(0.005 + 1e-6);
    });
  });

  it('keeps the Sun exactly at the middle', () => {
    const back = decodeStars(encodeStars(stars));
    expect([back.pos[0], back.pos[1], back.pos[2]]).toEqual([0, 0, 0]);
  });

  it('takes eight bytes a star after a sixteen-byte header', () => {
    expect(encodeStars(stars).byteLength).toBe(16 + 8 * stars.length);
  });

  it('holds magnitudes and colours beyond its range at the nearest value it can', () => {
    const back = decodeStars(encodeStars([{ p: [1, 2, 3], M: -40, ci: 9 }, { p: [1, 2, 3], M: 99, ci: -9 }]));
    expect(back.mag[0]).toBe(-12); expect(back.ci[0]).toBeCloseTo(2.05, 5);
    expect(back.mag[1]).toBeCloseTo(30.5, 5); expect(back.ci[1]).toBe(-0.5);
  });

  it('refuses a file that is not one, or is cut short', () => {
    expect(() => decodeStars(new ArrayBuffer(4))).toThrow(/not a star file/);
    expect(() => decodeStars(new TextEncoder().encode('<!doctype html><html>…not found…').buffer)).toThrow(/not a star file/);
    const whole = encodeStars(stars);
    expect(() => decodeStars(whole.slice(0, whole.byteLength - 5))).toThrow(/cut short/);
  });
});

describe('the star file the app ships (public/galaxy/)', () => {
  const info = JSON.parse(readFileSync(file('galaxy.json'), 'utf8'));
  const bin = readFileSync(file('stars.bin'));
  const s = decodeStars(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const at = (name) => { const e = info.names.find((n) => n[1] === name); return e ? [s.pos[3 * e[0]], s.pos[3 * e[0] + 1], s.pos[3 * e[0] + 2]] : null; };
  const ly = (p) => dist(p) * LY_PER_PC;

  it('has the stars it says it has', () => {
    expect(s.count).toBe(info.counts.stars);
    expect(s.count).toBeGreaterThan(400_000);
    expect(info.counts.gaia + info.counts.gaiaNearest + info.counts.hyg).toBe(s.count);
    expect(info.counts.gaia / s.count).toBeGreaterThan(0.95);          // it is Gaia's map, with a few borrowed stars
  });

  it('puts the Sun first, at the middle', () => {
    expect(info.names[0]).toEqual([0, 'Sun']);
    expect([s.pos[0], s.pos[1], s.pos[2]]).toEqual([0, 0, 0]);
  });

  it('has the well-known stars at their distances', () => {
    expect(ly(at('Rigil Kentaurus'))).toBeCloseTo(4.3, 0);
    expect(ly(at('Sirius'))).toBeCloseTo(8.6, 0);
    expect(ly(at('Vega'))).toBeCloseTo(25, 0);
    expect(ly(at('Betelgeuse'))).toBeGreaterThan(400);
    expect(ly(at('Betelgeuse'))).toBeLessThan(800);
    expect(ly(at('Polaris'))).toBeGreaterThan(300);
  });

  it('has the Pleiades as a cluster at Gaia’s distance, not Hipparcos’s', () => {
    // Hipparcos put them near 390 light-years; Gaia, and every other method, about 440–445.
    const p = info.places.Pleiades;
    expect(ly(p)).toBeGreaterThan(430); expect(ly(p)).toBeLessThan(455);
    let within = 0;
    for (let i = 0; i < s.count; i++) if (Math.hypot(s.pos[3 * i] - p[0], s.pos[3 * i + 1] - p[1], s.pos[3 * i + 2] - p[2]) < 6) within++;
    expect(within).toBeGreaterThan(40);                                // a knot of stars, twenty light-years across
  });

  it('has Gaia’s black holes, nearest first, away from the star list', () => {
    expect(info.holes.length).toBe(info.counts.holes);
    expect(info.holes.length).toBeGreaterThan(10);
    const d = info.holes.map((h) => ly(h.p));
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(d[0]).toBeGreaterThan(500); expect(d[0]).toBeLessThan(800);  // Gaia-BH21: about 657 light-years
    for (const h of info.holes) { expect(h.n).toMatch(/^Gaia-BH\d+$/); expect(h.m).toBeGreaterThan(2.5); expect(h.days).toBeGreaterThan(0); }
  });

  it('can reach every stop', () => {
    for (const stop of STOPS) {
      if (stop.at.galaxy) continue;                                    // the galaxies are in their own file: tests/cosmos-data.test.js
      const p = stop.at.picture ? placePicture(pictureById(stop.at.picture)).center : stop.at.place ? info.places[stop.at.place] : stop.at.hole != null ? info.holes[stop.at.hole]?.p : at(stop.at.star);
      expect(p, stop.id).toBeTruthy();
      expect(p.every(Number.isFinite), stop.id).toBe(true);
    }
  });

  it('has no star nearer than the nearest star, and none off the map', () => {
    let nearest = Infinity, farthest = 0;
    for (let i = 1; i < s.count; i++) { const d = Math.hypot(s.pos[3 * i], s.pos[3 * i + 1], s.pos[3 * i + 2]); if (d < nearest) nearest = d; if (d > farthest) farthest = d; }
    expect(nearest * LY_PER_PC).toBeGreaterThan(4.1);                   // Proxima, 4.25 light-years
    expect(nearest * LY_PER_PC).toBeLessThan(4.4);
    expect(farthest * LY_PER_PC).toBeLessThan(13_100);                  // the map stops at 4,000 parsecs
  });
});

describe('the stops and the words', () => {
  it('finds a stop by its id, whatever the case, and nothing for nonsense', () => {
    expect(stopById('pleiades').label).toBe('The Pleiades');
    expect(stopById('Black-Hole').at).toEqual({ hole: 0 });
    expect(stopById('<script>')).toBeNull();
    expect(new Set(STOPS.map((s) => s.id)).size).toBe(STOPS.length);
    expect(STOPS[0].id).toBe('sun');
  });

  it('says plainly that a black hole cannot be seen', () => {
    const c = holeCaption({ n: 'Gaia-BH21', m: 10.2, days: 173 }, true);
    expect(c).toContain('Gaia-BH21 is the nearest black hole');
    expect(c).toContain('about 10 times the mass of the Sun');
    expect(c).toContain('you can’t see it');
    expect(c).toContain('every 173 days');
    expect(holeCaption({ n: 'Gaia-BH3', m: 31.1, days: 4400 }, false)).toContain('one of the black holes');
    expect(holeCaption({ n: 'Gaia-BH3', m: 31.1, days: 4400 }, false)).toContain('every 4,400 days');
  });

  it('has a caption for every distance from the Sun', () => {
    const seen = new Set();
    for (const d of [0.01, 0.3, 4, 14, 60, 200, 600, 2800, 12000, 50000]) { const c = sunCaption(d); expect(c.length).toBeGreaterThan(40); seen.add(c); }
    expect(seen.size).toBe(8);
    expect(sunCaption(14)).toMatch(/neighborhood/);                     // American spelling, as the app's owner writes
    expect(sunCaption(60)).toBe('You’d need a telescope to see the Sun from about 60 light-years away. Look for the ring that marks it.');
  });

  it('writes distances and speeds the way a person would read them', () => {
    expect(fmtLy(0.0123)).toBe('0.012');
    expect(fmtLy(4.25)).toBe('4.3');
    expect(fmtLy(14)).toBe('14');
    expect(fmtLy(446.4)).toBe('446');
    expect(fmtLy(12003)).toBe('12,000');
    expect(fmtSpeed(10)).toBe('');
    expect(fmtSpeed(36472)).toBe('moving at 36,472 times the speed of light');
    expect(fmtSpeed(2.6e6)).toBe('moving at 2.6 million times the speed of light');
    expect(fmtSpeed(139.2e9)).toBe('moving at 139.2 billion times the speed of light');
  });

  it('tints hot stars blue-white and cool stars orange', () => {
    const hot = tint(-0.2), sun = tint(0.65), cool = tint(1.8);
    expect(hot[2]).toBeGreaterThan(hot[0]);
    expect(cool[0]).toBeGreaterThan(cool[2] + 0.3);
    for (const c of [hot, sun, cool]) for (const v of c) { expect(v).toBeGreaterThanOrEqual(0.25); expect(v).toBeLessThanOrEqual(1); }
  });
});

describe('the telescope pictures', () => {
  const len = (v) => Math.hypot(v[0], v[1], v[2]);
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lonLat = (p) => [((Math.atan2(p[1], p[0]) * 180 / Math.PI) + 360) % 360, Math.asin(p[2] / len(p)) * 180 / Math.PI];

  it('ships every picture it names, and has a stop for each', () => {
    expect(PICTURES.length).toBe(221);
    for (const p of PICTURES) {
      expect(existsSync(file(`pictures/${p.file}`)), p.file).toBe(true);
      expect(STOPS.find((s) => s.at.picture === p.id), p.id).toBeTruthy();
      expect(p.credit).toMatch(/NASA|ESA|ESO/);                             // (two are the European Southern Observatory's)
    }
    expect(pictureById('orion-nebula').name).toBe('Orion Nebula');
    expect(pictureById('nowhere')).toBeNull();
  });

  it('hangs the Orion Nebula where it is in the sky, at its distance', () => {
    const o = placePicture(pictureById('orion-nebula')), [l, b] = lonLat(o.center);
    expect(l).toBeCloseTo(209.0, 0); expect(b).toBeCloseTo(-19.4, 0);         // the nebula's galactic longitude and latitude
    expect(len(o.center) * LY_PER_PC).toBeGreaterThan(1395); expect(len(o.center) * LY_PER_PC).toBeLessThan(1405);
    expect(2 * o.halfW * LY_PER_PC).toBeCloseTo(41.5, 0);                     // 1.7° at 1,400 light-years: the release's "42 light-years across"
    expect(o.halfW / o.halfH).toBeCloseTo(6695 / 7000, 5);
  });

  it('hangs the Carina picture in the plane of the galaxy, inside the star map', () => {
    const c = placePicture(pictureById('carina-nebula')), [l, b] = lonLat(c.center);
    expect(l).toBeGreaterThan(285.5); expect(l).toBeLessThan(287); expect(Math.abs(b)).toBeLessThan(0.6);
    expect(len(c.center)).toBeLessThan(4000);                                 // parsecs: the map's edge
    expect(2 * c.halfW * LY_PER_PC).toBeGreaterThan(170); expect(2 * c.halfW * LY_PER_PC).toBeLessThan(195);
  });

  it('hangs the Milky Way core picture at the galaxy’s centre, far outside the star map', () => {
    const c = placePicture(pictureById('milky-way-core')), [l, b] = lonLat(c.center), ly = len(c.center) * LY_PER_PC;
    expect(Math.min(l, 360 - l)).toBeLessThan(0.6); expect(b).toBeLessThan(0); expect(b).toBeGreaterThan(-0.8);   // its middle is just under the plane
    expect(ly).toBeGreaterThan(25950); expect(ly).toBeLessThan(26050);
    expect(len(c.center)).toBeGreaterThan(4000 * 1.9);                        // the map stops at 4,000 parsecs
    expect(2 * c.halfH * LY_PER_PC).toBeGreaterThan(1400); expect(2 * c.halfH * LY_PER_PC).toBeLessThan(1650);   // the release's "1,600 light-years across"
    // lined up on the galaxy's plane, south up: the picture's up is the galaxy's −z, its right the galaxy's +y (longitude grows to the right)
    expect(c.up[2]).toBeLessThan(-0.999); expect(c.right[1]).toBeGreaterThan(0.999);
  });

  it('hangs the Hubble and Webb pictures where their subjects are', () => {
    // [picture, galactic longitude °, latitude °, light-years, the picture's width in light-years]
    for (const [id, l0, b0, ly0, wide] of [['helix-nebula', 36.2, -57.1, 650, 5.2], ['horsehead-nebula', 206.9, -16.8, 1300, 2.2], ['pillars-of-creation', 17.0, 0.8, 6500, 8.0], ['crab-nebula', 184.6, -5.8, 6500, 12.1],
      ['rho-ophiuchi', 353.0, 16.9, 390, 0.75], ['ring-nebula', 63.2, 14.0, 2500, 1.56], ['cats-eye-nebula', 96.5, 29.95, 3000, 1.02], ['butterfly-nebula', 349.5, 1.06, 4000, 2.73],
      ['lagoon-nebula', 6.0, -1.2, 4000, 3.71], ['bubble-nebula', 112.2, 0.2, 8000, 12.1]]) {
      const q = placePicture(pictureById(id)), [l, b] = lonLat(q.center);
      expect(Math.abs(l - l0), id).toBeLessThan(0.3); expect(Math.abs(b - b0), id).toBeLessThan(0.3);
      expect(len(q.center) * LY_PER_PC, id).toBeCloseTo(ly0, 0);
      expect(Math.abs(2 * q.halfW * LY_PER_PC - wide) / wide, id).toBeLessThan(0.06);
    }
  });

  it('lists the picture stops nearest first, each saying it is a flat picture', () => {
    const stops = STOPS.filter((s) => s.at.picture);
    expect(stops.length).toBe(PICTURES.length);
    // nearest first inside each group of the list: the nebulae and clusters (the last few of which are out in
    // the Magellanic Clouds, past the first galaxy), then the pictures of whole galaxies
    for (const whole of [false, true]) {
      const far = stops.map((s) => pictureById(s.at.picture)).filter((q) => !!q.galaxy === whole).map((q) => q.ly);
      expect(far.length, whole ? 'galaxies' : 'nebulae').toBeGreaterThan(30);
      expect([...far].sort((a, b) => a - b)).toEqual(far);
    }
    const firstGalaxy = stops.findIndex((s) => pictureById(s.at.picture).galaxy);
    expect(stops.slice(firstGalaxy).every((s) => pictureById(s.at.picture).galaxy)).toBe(true);   // and the two groups don't mix
    expect(PICTURES.map((p) => p.id)).toEqual(stops.map((s) => s.id));
    for (const s of stops) { expect(s.caption, s.id).toMatch(/^This is /); expect(s.caption, s.id).toMatch(/ It is a flat picture at (the .+ actual distance|that distance)\.$/); }
    for (const p of PICTURES) expect(p.credit, p.id).toMatch(/NASA|ESA|ESO/);
  });

  // The app's owner sent the captions back for sounding machine-written ("Stop writing like Yoda dude, write
  // like me!"), and approved this form: "This is Hubble’s picture of the Crab Nebula. It is what is left of a
  // star that exploded, and people on Earth saw the explosion in the year 1054."  Whole sentences, the subject
  // first, the words in the order you would say them.  These are the constructions that were taken out; a new
  // caption that brings one back fails here.
  it('writes every caption as plain whole sentences, the way the owner writes', () => {
    const not = [
      [/—|–/, 'a dash'], [/[:;]/, 'a colon or a semicolon'],
      [/\b(It|They|You|That|There|What|We|Who)’(s|re|ll|ve|d)\b/i, 'a contraction'],
      [/\bblew up\b|\bblown up\b|\bblows up\b|\bwreck\b|\bbeing born\b|\bstar-making\b/, 'a story-book word'],
      [/the way .+ saw (it|them)|\bset where\b|\bYou’re looking\b/, 'the old frame'],
      [/\bat (its|the) middle\b|\bin its middle\b/, '"at its middle"'],
      [/\bdisc\b|\bcentre|\bcolour|\bneighbour|kilometre|\bmetres\b/, 'British spelling'],
      [/, (with|where|making|leaving|giving) /, 'a tail after a comma'],
    ];
    // a sentence that opens with its set-up and not its subject ("From the ground it looked like a red box")
    const setUp = /^(From|In|On|Of|Like|Up|Lately|Hidden|Where|When|Someday|After|Before|During|With|Although|While|Until|By|For|At|As|To|Seen|Because|Since|Once|Then|Here|Now|Today|Over|Under|Between|Among|Inside|Outside|Near)\b/;
    const stops = STOPS.filter((s) => s.caption);
    expect(stops.length).toBeGreaterThan(PICTURES.length);
    for (const s of stops) {
      for (const [re, what] of not) expect(re.test(s.caption) ? `${s.id} has ${what}: ${re.exec(s.caption)[0]}` : '').toBe('');
      for (const sentence of s.caption.split(/(?<=[.!?)])\s+(?=[A-Z“])/)) expect(setUp.test(sentence) ? `${s.id}: ${sentence}` : '').toBe('');
    }
    expect(stopById('pillars-of-creation').caption).toBe('This is the Webb telescope’s 2022 picture of the Pillars of Creation. They are columns of gas and dust in the Eagle Nebula that are a few light-years tall and have new stars forming inside them. It is a flat picture at the pillars’ actual distance.');
    expect(stopById('ngc-1999').caption).toMatch(/^This is Hubble’s picture of the nebula NGC 1999\. A newborn star in the middle lights up the dust around it\. The black keyhole is an actual hole in the nebula \(not a dark cloud in front of it\)\. /);
  });

  it('faces every picture at the Sun, square and the right way round', () => {
    for (const p of PICTURES) {
      const q = placePicture(p), toSun = q.center.map((v) => -v / len(q.center));
      expect(len(q.right)).toBeCloseTo(1, 6); expect(len(q.up)).toBeCloseTo(1, 6);
      expect(dotp(q.right, q.up)).toBeCloseTo(0, 6);
      expect(Math.abs(dotp(q.right, toSun))).toBeLessThan(0.01); expect(Math.abs(dotp(q.up, toSun))).toBeLessThan(0.01);
      // seen from the Sun, right × up points back at the viewer: the picture is not mirrored
      const n = [q.right[1] * q.up[2] - q.right[2] * q.up[1], q.right[2] * q.up[0] - q.right[0] * q.up[2], q.right[0] * q.up[1] - q.right[1] * q.up[0]];
      expect(dotp(n, toSun), p.id).toBeGreaterThan(0.99);
    }
  });

  it('turns a north-up picture so its up is celestial north', () => {
    const q = placePicture({ ra: 83.8, dec: -5.4, ly: 1000, widthDeg: 1, aspect: 1, ref: [0.5, 0.5], northCW: 0 });
    // celestial north in the galactic frame is the direction of declination +90°
    const pole = placePicture({ ra: 0, dec: 90, ly: 1, widthDeg: 1, aspect: 1, ref: [0.5, 0.5], northCW: 0 }).center.map((v) => v * LY_PER_PC);
    expect(dotp(q.up, pole)).toBeGreaterThan(0.99);
    const turned = placePicture({ ra: 83.8, dec: -5.4, ly: 1000, widthDeg: 1, aspect: 1, ref: [0.5, 0.5], northCW: 90 });
    expect(dotp(turned.right, pole)).toBeGreaterThan(0.99);                   // north a quarter turn clockwise: to the right
  });
});

describe('links to the Galaxy view', () => {
  const real = { location: globalThis.location, history: globalThis.history };
  afterEach(() => { globalThis.location = real.location; globalThis.history = real.history; });
  const page = (hash) => {
    globalThis.location = { hash, pathname: '/orbital/', search: '' };
    globalThis.history = { replaceState: (_s, _t, to) => { globalThis.location.hash = to.startsWith('#') ? to : ''; } };
  };

  it('reads #galaxy and #galaxy=stop', () => {
    page('#galaxy'); expect(readHash()).toEqual({ galaxy: true });
    page('#galaxy=pleiades'); expect(readHash()).toEqual({ galaxy: 'pleiades' });
    page('#galaxy='); expect(readHash()).toBeNull();
  });

  it('writes them back the same way', () => {
    page(''); writeHash({ galaxy: true }); expect(globalThis.location.hash).toBe('#galaxy');
    writeHash({ galaxy: 'black-hole' }); expect(globalThis.location.hash).toBe('#galaxy=black-hole');
    writeHash({ system: true }); expect(globalThis.location.hash).toBe('#system');
  });
});

describe('anything with a name', () => {
  it('turns a name into a link word, and never into one of the stops by accident', () => {
    expect(slug('Rigil Kentaurus')).toBe('rigil-kentaurus');
    expect(slug('Lusitânia')).toBe('lusitania');
    expect(slug('Gaia-BH26')).toBe('gaia-bh26');
    expect(slug('  61 Cyg B ')).toBe('61-cyg-b');
    // the stars that are stops are reached by the same word: their stop's id is the name's link word
    for (const s of STOPS) if (s.at.star && s.id !== 'sun' && s.id !== 'alpha-centauri') expect(slug(s.at.star)).toBe(s.id);
  });

  it('says how much light a star gives off, from its absolute magnitude', () => {
    expect(starCaption('Sirius', 1.42)).toBe('This is Sirius. It gives off about 23 times as much light as the Sun.');
    expect(starCaption('Deneb', -8.4)).toMatch(/about 200,000 times as much light as the Sun\.$/);
    expect(starCaption('A twin', 4.83)).toMatch(/about as much light as the Sun\.$/);
    expect(starCaption('A dwarf', 8)).toMatch(/about 5% as much light as the Sun\.$/);
    expect(starCaption('A dim dwarf', 15)).toMatch(/less than 1% as much light as the Sun\.$/);
    // brighter stars never read as dimmer ones
    const times = (m) => Number((starCaption('x', m).match(/about ([\d,.]+) times/) || [0, '0'])[1].replace(/,/g, ''));
    expect(times(-6)).toBeGreaterThan(times(-2)); expect(times(-2)).toBeGreaterThan(times(2));
  });

  it('says what a galaxy or a cluster is when it has no stop of its own', () => {
    expect(galaxyCaption('Hydra Cluster', 17574)).toBe('This is the Hydra Cluster. It is one of the big clusters of galaxies in this map.');
    expect(galaxyCaption('Sculptor Galaxy', 17574)).toBe('This is the Sculptor Galaxy. It is one of the 17,574 galaxies in this map.');
    expect(galaxyCaption('M81', 17574)).toMatch(/^This is M81\. It is one of /);
  });
});

describe('the tour', () => {
  it('is a list of stops, each one once, from the nearest star to the farthest picture', () => {
    expect(TOUR.length).toBe(12);
    expect(new Set(TOUR).size).toBe(TOUR.length);
    for (const id of TOUR) { const s = stopById(id); expect(s, id).toBeTruthy(); expect(s.caption, id).toBeTruthy(); }
    expect(TOUR[0]).toBe('alpha-centauri');
    expect(TOUR[TOUR.length - 1]).toBe('stephans-quintet');
    expect(TOUR).not.toContain('sun');                               // home is where it ends, not a stop on the way
    // in the order of the Fly-to list, which is nearest first
    const at = TOUR.map((id) => STOPS.findIndex((s) => s.id === id));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // the pictures on it get farther as it goes
    const ly = TOUR.map((id) => pictureById(stopById(id).at.picture)?.ly).filter(Boolean);
    expect(ly.length).toBeGreaterThan(6);
    expect([...ly].sort((a, b) => a - b)).toEqual(ly);
  });

  it('stays long enough to read each caption, and never very long', () => {
    expect(stayFor('')).toBe(8);
    expect(stayFor('A short one.')).toBe(8);
    expect(stayFor(Array(200).fill('word').join(' '))).toBe(16);
    for (const id of TOUR) {
      const words = stopById(id).caption.split(/\s+/).length, s = stayFor(stopById(id).caption);
      expect(s, id).toBeGreaterThanOrEqual(8); expect(s, id).toBeLessThanOrEqual(16);
      expect(s, id).toBeGreaterThanOrEqual(Math.min(16, words * 0.3));   // 200 words a minute, at the least
    }
  });
});

describe('finding a stop by typing', () => {
  it('compares names without case, accents, apostrophes or spaces', () => {
    expect(foldName('Cat’s Eye Nebula')).toBe('catseyenebula');
    expect(foldName("  cat's EYE ")).toBe('catseye');
    expect(foldName('NGC 300')).toBe('ngc300');
    expect(foldName('Lusitânia')).toBe('lusitania');
    expect(foldName(' ’ ')).toBe('');
  });

  it('ranks a name that begins with what was typed over a word that does, and that over the rest', () => {
    expect(findRank('Ring Nebula', 'ring')).toBe(0);
    expect(findRank('Southern Ring Nebula', 'ring')).toBe(1);
    expect(findRank('Southern Ring Nebula', 'ring neb')).toBe(1);        // the words that follow count too
    expect(findRank('Teegarden’s Star', 'den')).toBe(2);
    expect(findRank('Vega', 'ring')).toBe(-1);
    expect(findRank('NGC 300', 'ngc300')).toBe(0);
    expect(findRank('Cat’s Eye Nebula', "cat's eye")).toBe(0);
    expect(findRank('Deneb', 'DEN')).toBe(0);
    expect(findRank('Deneb', '')).toBe(-1);                              // nothing typed finds nothing
    expect(findRank('Deneb', '  ’ ')).toBe(-1);
  });

  it('finds a stop by its other names too', () => {
    const one = (q) => STOPS.filter((s) => stopRank(s, q) >= 0).map((s) => s.id);
    expect(one('m31')).toEqual(['andromeda']);
    expect(one('eagle')).toEqual(['pillars-of-creation']);
    expect(one('lmc')).toEqual(['large-magellanic-cloud']);
    expect(one('m8')).toEqual(['lagoon-nebula', 'm80', 'cigar-galaxy', 'm81', 'm83', 'virgo-cluster']);   // M8 is the Lagoon; M82, M81, M83 and M87 begin with it
    expect(stopRank(stopById('whirlpool-galaxy'), 'whirl')).toBe(0);
    expect(stopRank(stopById('whirlpool-galaxy'), 'm51')).toBe(0);
    expect(stopRank(stopById('southern-ring-nebula'), 'ring')).toBe(1);
    expect(stopRank(stopById('sun'), 'm51')).toBe(-1);
    expect(one('ngc').length).toBeGreaterThan(15);
  });

  it('gives other names only to stops that exist, and none that another stop already answers to', () => {
    for (const id of Object.keys(AKA)) { expect(stopById(id), id).toBeTruthy(); expect(Array.isArray(AKA[id]) && AKA[id].length > 0, id).toBe(true); }
    const labels = new Map(STOPS.map((s) => [foldName(s.label), s.id]));
    for (const [id, names] of Object.entries(AKA)) for (const n of names) {
      const owner = labels.get(foldName(n));
      expect(owner === undefined || owner === id, `${n} (${id})`).toBe(true);
    }
  });
});
