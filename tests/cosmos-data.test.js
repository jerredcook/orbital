import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { encodeGalaxies, decodeGalaxies, galaxyTint, cosmosCaption, COSMOS_FROM_LY, H0, EDGE_LY, EDGE_MPC } from '../src/cosmos-data.js';
import { STOPS, stopById, sunCaption, fmtLy, fmtSpeed, LY_PER_PC, PICTURES, pictureById, placePicture } from '../src/galaxy-data.js';

const file = (name) => new URL(`../public/galaxy/${name}`, import.meta.url);
const len = (p) => Math.hypot(p[0], p[1], p[2]);

describe('the galaxy file format', () => {
  const some = [
    { l: 0, b: 0, kpc: 0, M: -24, t: 4 },                       // the Milky Way, here
    { l: 280.47, b: -32.89, kpc: 50, M: -20.3, t: 9 },          // about where the Large Magellanic Cloud is
    { l: 121.17, b: -21.57, kpc: 770, M: -23.6, t: 3 },         // Andromeda
    { l: 283.78, b: 74.49, kpc: 16500, M: -25.2, t: -4 },       // M87, in Virgo
    { l: 150.58, b: -13.26, kpc: 65600, M: -26.1, t: -2 },      // NGC 1275, in Perseus
    { l: 359.999, b: 89.9, kpc: 91000, M: -22, t: null },       // at the edge, shape not known
  ];

  it('gives every galaxy back where it was put, in parsecs', () => {
    const back = decodeGalaxies(encodeGalaxies(some));
    expect(back.count).toBe(some.length);
    expect([back.pos[0], back.pos[1], back.pos[2]]).toEqual([0, 0, 0]);
    some.forEach((g, i) => {
      if (!g.kpc) return;
      const got = [back.pos[3 * i], back.pos[3 * i + 1], back.pos[3 * i + 2]], rad = Math.PI / 180, d = g.kpc * 1000;
      const want = [d * Math.cos(g.b * rad) * Math.cos(g.l * rad), d * Math.cos(g.b * rad) * Math.sin(g.l * rad), d * Math.sin(g.b * rad)];
      expect(Math.hypot(got[0] - want[0], got[1] - want[1], got[2] - want[2]) / d, `galaxy ${i}`).toBeLessThan(4e-4);
      expect(Math.abs(back.mag[i] - g.M)).toBeLessThanOrEqual(1 / 30 + 1e-6);
      expect(back.type[i]).toBe(g.t == null ? 99 : g.t);
    });
  });

  it('takes eight bytes a galaxy after a sixteen-byte header', () => {
    expect(encodeGalaxies(some).byteLength).toBe(16 + 8 * some.length);
  });

  it('refuses a file that is not one, or is cut short, or is the star file', () => {
    expect(() => decodeGalaxies(new ArrayBuffer(4))).toThrow(/not a galaxy file/);
    expect(() => decodeGalaxies(new TextEncoder().encode('<!doctype html><html>…not found…').buffer)).toThrow(/not a galaxy file/);
    const whole = encodeGalaxies(some);
    expect(() => decodeGalaxies(whole.slice(0, whole.byteLength - 3))).toThrow(/cut short/);
    const stars = readFileSync(file('stars.bin'));
    expect(() => decodeGalaxies(stars.buffer.slice(stars.byteOffset, stars.byteOffset + 64))).toThrow(/not a galaxy file/);
  });

  it('colours ellipticals warm and irregulars cool, and the unknown in between', () => {
    const e = galaxyTint(-5), irr = galaxyTint(10), unknown = galaxyTint(99);
    expect(e[0]).toBeGreaterThan(e[2] + 0.2);                    // more red than blue
    expect(irr[2]).toBeGreaterThan(e[2]);
    expect(unknown[2]).toBeGreaterThan(e[2]); expect(unknown[2]).toBeLessThan(irr[2] + 1e-9);
    for (const c of [e, irr, unknown]) for (const v of c) { expect(v).toBeGreaterThanOrEqual(0.25); expect(v).toBeLessThanOrEqual(1); }
  });
});

describe('the galaxy file the app ships (public/galaxy/)', () => {
  const info = JSON.parse(readFileSync(file('galaxies.json'), 'utf8'));
  const bin = readFileSync(file('galaxies.bin'));
  const g = decodeGalaxies(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const at = (name) => { const e = info.names.find((n) => n[1] === name); return e ? [g.pos[3 * e[0]], g.pos[3 * e[0] + 1], g.pos[3 * e[0] + 2]] : null; };
  const mly = (name) => len(at(name)) * LY_PER_PC / 1e6;
  const lonLat = (p) => [((Math.atan2(p[1], p[0]) * 180 / Math.PI) + 360) % 360, Math.asin(p[2] / len(p)) * 180 / Math.PI];

  it('has the galaxies it says it has, and says how each distance was got', () => {
    expect(g.count).toBe(info.counts.galaxies);
    expect(g.count).toBeGreaterThan(12_000); expect(g.count).toBeLessThan(25_000);
    expect(info.counts.measured + info.counts.fromRedshift + 1).toBe(g.count);      // + the Milky Way
    expect(info.counts.measured).toBeGreaterThan(2000);
    expect(info.h0).toBe(H0); expect(info.h0).toBe(75);
  });

  it('puts the Milky Way first, at the middle', () => {
    expect(info.names[0]).toEqual([0, 'Milky Way']);
    expect([g.pos[0], g.pos[1], g.pos[2]]).toEqual([0, 0, 0]);
    expect(g.mag[0]).toBeCloseTo(-24, 1);
  });

  it('stops at 300 million light-years, and has nothing on top of us', () => {
    expect(EDGE_LY).toBe(300e6); expect(EDGE_MPC).toBeCloseTo(91.98, 1);
    let far = 0, near = Infinity;
    for (let i = 1; i < g.count; i++) { const d = Math.hypot(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]); if (d > far) far = d; if (d < near) near = d; }
    expect(far * LY_PER_PC).toBeLessThan(EDGE_LY * 1.002);
    expect(far * LY_PER_PC).toBeGreaterThan(EDGE_LY * 0.99);          // it does go all the way out
    expect(near * LY_PER_PC).toBeGreaterThan(50_000);                 // nothing nearer than the nearest dwarf companions
  });

  it('has the neighbours at their measured distances, though they are coming toward us', () => {
    expect(mly('Large Magellanic Cloud')).toBeCloseTo(0.163, 1);
    expect(mly('Andromeda Galaxy')).toBeGreaterThan(2.4); expect(mly('Andromeda Galaxy')).toBeLessThan(2.6);
    expect(mly('Triangulum Galaxy')).toBeGreaterThan(2.6); expect(mly('Triangulum Galaxy')).toBeLessThan(3.1);
    expect(mly('Centaurus A')).toBeGreaterThan(11); expect(mly('Centaurus A')).toBeLessThan(13.5);
    expect(mly('Whirlpool Galaxy')).toBeGreaterThan(20); expect(mly('Whirlpool Galaxy')).toBeLessThan(30);
    const [l, b] = lonLat(at('Andromeda Galaxy'));
    expect(l).toBeCloseTo(121.2, 0); expect(b).toBeCloseTo(-21.6, 0);
  });

  it('has the great clusters where they are', () => {
    expect(mly('Virgo Cluster')).toBeGreaterThan(48); expect(mly('Virgo Cluster')).toBeLessThan(58);
    expect(mly('Fornax Cluster')).toBeGreaterThan(55); expect(mly('Fornax Cluster')).toBeLessThan(68);
    expect(mly('Perseus Cluster')).toBeGreaterThan(200); expect(mly('Perseus Cluster')).toBeLessThan(250);
    // a cluster is a crowd: hundreds of galaxies within 8 million light-years of Virgo's middle
    const v = at('Virgo Cluster'); let crowd = 0;
    for (let i = 1; i < g.count; i++) if (Math.hypot(g.pos[3 * i] - v[0], g.pos[3 * i + 1] - v[1], g.pos[3 * i + 2] - v[2]) * LY_PER_PC < 8e6) crowd++;
    expect(crowd).toBeGreaterThan(150);
  });

  it('is empty along the plane of the Milky Way, which hides what is behind it', () => {
    let low = 0, all = 0;
    for (let i = 1; i < g.count; i++) {
      const p = [g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]], d = len(p);
      if (d * LY_PER_PC < 30e6) continue;                               // (the nearest are known by other means)
      all++; if (Math.abs(Math.asin(p[2] / d)) * 180 / Math.PI < 4) low++;
    }
    expect(low / all).toBeLessThan(0.004);                              // an even sky would have 7% there
  });

  it('can reach every galaxy stop', () => {
    const stops = STOPS.filter((s) => s.at.galaxy);
    expect(stops.map((s) => s.id)).toEqual(['virgo-cluster', 'fornax-cluster', 'perseus-cluster']);
    for (const s of stops) {
      const p = at(s.at.galaxy);
      expect(p, s.id).toBeTruthy();
      expect(s.range, s.id).toBeGreaterThan(1e5); expect(s.range, s.id).toBeLessThan(len(p) * 0.9);   // the stop is nearer the galaxy than home is
      expect(s.caption, s.id).toMatch(/^This is the /);
    }
    expect(stopById('andromeda').label).toBe('Andromeda Galaxy');
  });

  it('hangs each picture of a galaxy on that galaxy’s dot', () => {
    const shown = PICTURES.filter((p) => p.galaxy);
    expect(shown.map((p) => p.id)).toEqual(['large-magellanic-cloud', 'small-magellanic-cloud', 'barnards-galaxy', 'andromeda', 'triangulum-galaxy', 'wlm', 'ngc-300', 'ngc-55', 'ngc-4214', 'ngc-2403', 'ngc-247', 'cigar-galaxy', 'sculptor-galaxy', 'ngc-7793', 'm81', 'centaurus-a', 'ngc-4945', 'm83', 'ngc-1313', 'ngc-4449', 'black-eye-galaxy', 'ngc-1705', 'ngc-4618', 'ngc-3621', 'pinwheel-galaxy', 'm106', 'whirlpool-galaxy', 'ngc-2787', 'ngc-7090', 'ngc-2500', 'ngc-2683', 'm66', 'ngc-2903', 'ngc-6744', 'ngc-3628', 'm96', 'ngc-1792', 'm95', 'ngc-1512', 'ngc-1433', 'ngc-3511', 'needle-galaxy', 'ngc-2283', 'sombrero-galaxy', 'ngc-4051', 'ngc-5248', 'ngc-7331', 'ngc-2841', 'm99', 'ngc-4522', 'm60', 'ngc-4402', 'ngc-4394', 'ngc-4302', 'ngc-3810', 'ngc-4689', 'ngc-4388', 'the-eyes', 'm100', 'ngc-4571', 'ngc-4526', 'ngc-5866', 'ngc-5907', 'ngc-4753', 'ngc-1566', 'ngc-4535', 'ngc-1672', 'fornax-a', 'ngc-1232', 'ngc-3981', 'ngc-5921', 'ngc-5584', 'antennae-galaxies', 'ngc-4639', 'ngc-2775', 'ngc-3169', 'ngc-2566', 'ngc-5806', 'ngc-7727', 'ngc-6000', 'ngc-7049', 'ngc-1309', 'ngc-3583', 'ngc-7714', 'ngc-2336', 'ngc-7541', 'ngc-6902', 'ngc-2207', 'ngc-5728', 'ngc-4650a', 'ngc-3147', 'ngc-3256', 'ngc-5468', 'ngc-976', 'ngc-7469', 'ngc-7252', 'ngc-7038', 'arp-220', 'ngc-2623', 'ic-1623', 'stephans-quintet']);
    for (const p of shown) {
      const dot = at(p.galaxy), d = len(dot) * LY_PER_PC;
      expect(dot, p.id).toBeTruthy();
      expect(Math.abs(p.ly - d) / d, p.id).toBeLessThan(0.01);                 // the number in the table is the map's own, rounded
      // hung at the map's distance, as the view does it: the dot is inside the picture, or (the Magellanic
      // Cloud, a strip of a galaxy ten times its size) within a picture-width of it
      const q = placePicture({ ...p, ly: d }), off = [0, 1, 2].map((k) => dot[k] - q.center[k]);
      const x = Math.abs(off[0] * q.right[0] + off[1] * q.right[1] + off[2] * q.right[2]) / q.halfW, y = Math.abs(off[0] * q.up[0] + off[1] * q.up[1] + off[2] * q.up[2]) / q.halfH;
      if (p.id === 'large-magellanic-cloud') expect(Math.hypot(...off), p.id).toBeLessThan(2 * q.halfW);
      else if (p.id === 'centaurus-a') { expect(x, p.id).toBeLessThan(0.9); expect(y, p.id).toBeLessThan(0.9); }   // a close-up of the dust lane, framed off the core: the core is in the picture, toward a corner
      else { expect(x, p.id).toBeLessThan(0.75); expect(y, p.id).toBeLessThan(0.75); }
      expect(Math.abs(len(q.center) - len(dot)) / len(dot), p.id).toBeLessThan(1e-3);
    }
    // a galaxy's core in the middle of its picture, for the ones centred on it
    for (const id of ['ngc-4618', 'ngc-2500', 'ngc-4753', 'ngc-5921', 'ngc-5806', 'ngc-3583', 'ngc-7541', 'ngc-5468', 'ngc-7038', 'ngc-5248', 'ngc-4394', 'ngc-3810', 'ngc-4689', 'ngc-4571', 'ngc-5907', 'ngc-2336', 'ngc-5728', 'ngc-3147', 'ngc-3511', 'ngc-4388', 'ngc-4639', 'ngc-1705', 'ngc-4522', 'ngc-4402', 'ngc-4526', 'ngc-2775', 'ngc-1792', 'ngc-2283', 'ngc-2566', 'black-eye-galaxy', 'ngc-7090', 'ngc-2683', 'm60', 'ngc-5866', 'ngc-5584', 'ngc-7049', 'ngc-1309', 'ngc-2623', 'ngc-4535', 'ngc-3981', 'ngc-7727', 'ngc-6902', 'wlm', 'm95', 'm99', 'ic-1623', 'ngc-1512', 'ngc-3256', 'ngc-7469', 'ngc-7252', 'arp-220', 'ngc-1313', 'm96', 'ngc-1433', 'ngc-4214', 'ngc-4449', 'ngc-2841', 'ngc-7793', 'needle-galaxy', 'small-magellanic-cloud', 'barnards-galaxy', 'ngc-300', 'ngc-55', 'ngc-247', 'ngc-4945', 'ngc-3621', 'ngc-2903', 'ngc-1566', 'ngc-1232', 'triangulum-galaxy', 'cigar-galaxy', 'sculptor-galaxy', 'm81', 'm83', 'pinwheel-galaxy', 'whirlpool-galaxy', 'm106', 'sombrero-galaxy', 'ngc-1672', 'fornax-a', 'stephans-quintet']) {   // (the Antennae are two galaxies: the dot is one of them; the Quintet's dot is the pair at its middle; the close-ups of M66, NGC 6744, M100 and NGC 2403 are framed off their cores; NGC 4650A's picture is barely an arcminute across, and the catalog's place for it is a fifth of an arcminute from its middle)
      const p = PICTURES.find((v) => v.id === id), dot = at(p.galaxy), q = placePicture({ ...p, ly: len(dot) * LY_PER_PC }), off = [0, 1, 2].map((k) => dot[k] - q.center[k]);
      expect(Math.hypot(...off) / q.halfW, id).toBeLessThan(0.3);
    }
  });

  it('lists the galaxies nearest first, pictures and clusters together, after the pictures inside the Milky Way', () => {
    const where = (s) => (s.at.galaxy ? len(at(s.at.galaxy)) : s.at.picture && pictureById(s.at.picture).galaxy ? len(at(pictureById(s.at.picture).galaxy)) : null);
    const far = STOPS.map(where), first = far.findIndex((d) => d != null);
    expect(far.slice(first).every((d) => d != null)).toBe(true);              // nothing but galaxies from the first one on
    expect(far.slice(first).length).toBe(104);
    expect([...far.slice(first)].sort((a, b) => a - b)).toEqual(far.slice(first));
    expect(STOPS[first].id).toBe('large-magellanic-cloud');
    // seventeen nebulae and clusters in the Magellanic Clouds are the last of the pictures that aren't of a whole galaxy
    // (and one in the Triangulum Galaxy)
    expect(STOPS.slice(first - 18, first).map((t) => t.id)).toEqual(['tarantula-nebula', 'n159', 'cosmic-reef', 'ngc-2035', 'n44', 'n49', 'n55', 'ngc-2074', 'snr-0509', 'sn-1987a', 'ngc-1850', 'ngc-2100', 'n11', 'ngc-602', 'ngc-371', 'ngc-290', 'ngc-346', 'ngc-604']);
    // sizes that make sense: Andromeda's strip about 100,000 light-years long, the Sombrero's picture a bit over 100,000 at the map's distance
    const wide = (id) => { const p = PICTURES.find((v) => v.id === id); return 2 * placePicture({ ...p, ly: len(at(p.galaxy)) * LY_PER_PC }).halfW * LY_PER_PC; };
    expect(wide('andromeda')).toBeGreaterThan(95e3); expect(wide('andromeda')).toBeLessThan(110e3);
    expect(wide('large-magellanic-cloud')).toBeGreaterThan(4300); expect(wide('large-magellanic-cloud')).toBeLessThan(4800);   // the release's "4,600 light-years across"
    expect(wide('fornax-a')).toBeGreaterThan(0.9e6); expect(wide('fornax-a')).toBeLessThan(1.05e6);                            // …and "960,000"
  });
});

describe('the words on the way out', () => {
  it('hands over from the stars to the galaxies once you have left the Milky Way', () => {
    expect(COSMOS_FROM_LY).toBe(60_000);
    expect(sunCaption(50_000)).toMatch(/mapped stars/);
    const seen = new Set();
    for (const ly of [80e3, 400e3, 2e6, 20e6, 100e6, 300e6, 560e6]) { const c = cosmosCaption(ly); expect(c.length).toBeGreaterThan(40); seen.add(c); }
    expect(seen.size).toBe(5);
    expect(cosmosCaption(80e3)).toMatch(/^You have left the Milky Way/);
    expect(cosmosCaption(2e6)).toMatch(/Local Group/);
    expect(cosmosCaption(560e6)).toMatch(/blank wedge/);
  });

  it('writes the long distances and the silly speeds the way a person would read them', () => {
    expect(fmtLy(12003)).toBe('12,000');
    expect(fmtLy(163_400)).toBe('163,000');
    expect(fmtLy(999_400)).toBe('999,000');
    expect(fmtLy(999_600)).toBe('1.0 million');
    expect(fmtLy(2.51e6)).toBe('2.5 million');
    expect(fmtLy(51.2e6)).toBe('51 million');
    expect(fmtLy(560e6)).toBe('560 million');
    expect(fmtSpeed(2.6e12)).toBe('moving at 2.6 trillion times the speed of light');
    expect(fmtSpeed(4.1e15)).toBe('moving at 4.1 quadrillion times the speed of light');
    expect(fmtSpeed(139.2e9)).toBe('moving at 139.2 billion times the speed of light');
  });
});
