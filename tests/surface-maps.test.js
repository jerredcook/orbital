import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import {
  SURFACE_MAPS, surfaceMap, hasMoonSurface, sharpensUpClose, creditLine, wmsUrl, shiftedColumn, pixelsRound, sharpest,
  USGS_WMS, WMS_TILE,
} from '../src/surface-maps.js';
import { BODIES } from '../src/ephemeris.js';
import { MOON_FACTS, MOONS } from '../src/moon-data.js';
import { SURFACE, PLACES, marksFor } from '../src/surface.js';

const worlds = Object.entries(SURFACE_MAPS);
const layersOf = (kind) => worlds.flatMap(([name, m]) => m.layers.filter((l) => l.kind === kind).map((l) => [name, l]));
const radius = (name) => BODIES[name]?.radius ?? MOON_FACTS[name].r * 1000;

describe('the worlds with a surface globe', () => {
  it('are all worlds the system view draws: a planet or dwarf planet, or a moon marked as one', () => {
    const moons = new Set(Object.values(MOONS).flat().map((m) => m[0]));
    for (const [name, m] of worlds) {
      if (m.moon) { expect(moons.has(name), name).toBe(true); expect(MOON_FACTS[name].r, name).toBeGreaterThan(0); }
      else expect(BODIES[name]?.radius, name).toBeGreaterThan(0);
    }
  });

  it('cover every planet the old table did, and the moons with a mission mosaic', () => {
    for (const name of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Ceres', 'Pluto']) expect(surfaceMap(name), name).toBeTruthy();
    for (const name of ['Io', 'Europa', 'Ganymede', 'Callisto', 'Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Iapetus', 'Phoebe', 'Triton', 'Charon']) expect(hasMoonSurface(name), name).toBe(true);
  });

  it('leave out the Moon (it has its own view), Earth, the Sun and anything unknown', () => {
    for (const name of ['Moon', 'Earth', 'Sun', 'Miranda', 'Hyperion', 'Halley', 'constructor', '__proto__', 'toString', '']) {
      expect(surfaceMap(name), name).toBeNull();
      expect(hasMoonSurface(name), name).toBe(false);
      expect(creditLine(name), name).toBe('');
    }
    expect(hasMoonSurface('Mars')).toBe(false);                    // a planet is not a moon
  });

  it('have a picture on the bottom of every pile, and a local map under every wash', () => {
    for (const [name, m] of worlds) {
      expect(m.layers.length, name).toBeGreaterThan(0);
      expect(['local', 'tiles', 'wms'], name).toContain(m.layers[0].kind);
      expect(m.layers[0].from, name).toBeUndefined();              // the bottom layer always shows
      if (m.layers.some((l) => l.kind === 'wash')) expect(m.layers.some((l) => l.kind === 'local'), name).toBe(true);
      if (m.home) { expect(Math.abs(m.home[0]), name).toBeLessThanOrEqual(180); expect(Math.abs(m.home[1]), name).toBeLessThanOrEqual(90); }
    }
  });
});

describe('the pictures', () => {
  it('ships every local map it names', () => {
    for (const [name, l] of layersOf('local')) {
      expect(existsSync(new URL(`../public/textures/${l.dir}/${l.file}`, import.meta.url)), `${name}: ${l.dir}/${l.file}`).toBe(true);
      expect([0, 180], name).toContain(l.center);
    }
  });

  it('turns Venus over: its map is drawn south-up', () => {
    expect(surfaceMap('Venus').layers[0].upsideDown).toBe(true);
    expect(layersOf('local').filter(([, l]) => l.upsideDown).map(([n]) => n)).toEqual(['Venus']);
  });

  it('asks NASA Treks and the Mars CTX service for tiles over https, by level, row and column', () => {
    for (const [name, l] of layersOf('tiles')) {
      expect(l.url, name).toMatch(/^https:\/\/(trek\.nasa\.gov\/tiles\/|astro\.arcgis\.com\/)/);
      expect(l.url, name).toMatch(/\{z\}\/\{y\}\/\{s?x\}/);
      expect(l.maxLevel, name).toBeGreaterThanOrEqual(2); expect(l.maxLevel, name).toBeLessThanOrEqual(12);
      expect(l.url.includes('{sx}'), name).toBe(l.lonShift === 180);  // a shifted pyramid asks by its shifted column, and only it
      expect(l.credit, name).toBeTruthy();
    }
  });

  it('asks USGS for a named map and layer, to a depth its photographs support', () => {
    for (const [name, l] of layersOf('wms')) {
      expect(l.map, name).toMatch(/^[a-z]+\/[a-z]+$/);
      expect(l.layers, name).toMatch(/^[A-Za-z0-9_]+$/);
      expect(l.maxLevel, name).toBeGreaterThanOrEqual(4); expect(l.maxLevel, name).toBeLessThanOrEqual(9);
      expect(l.credit, name).toContain('USGS Astrogeology');
    }
    expect(wmsUrl('jupiter/europa')).toBe(`${USGS_WMS}?map=/maps/jupiter/europa_simp_cyl.map`);
    expect(USGS_WMS).toMatch(/^https:\/\/planetarymaps\.usgs\.gov\//);
    expect(WMS_TILE).toBe(512);
  });

  it('shifts the columns of a pyramid laid out 0…360° half way round, and leaves the others alone', () => {
    expect(shiftedColumn(0, 0)).toBe(0); expect(shiftedColumn(5, 3)).toBe(5);
    expect(shiftedColumn(0, 0, 180)).toBe(1); expect(shiftedColumn(1, 0, 180)).toBe(0);      // two columns at level 0
    expect(shiftedColumn(0, 3, 180)).toBe(8); expect(shiftedColumn(15, 3, 180)).toBe(7);     // sixteen at level 3
    for (let z = 0; z < 5; z++) {
      const seen = new Set();
      for (let x = 0; x < 2 ** (z + 1); x++) seen.add(shiftedColumn(x, z, 180));
      expect(seen.size).toBe(2 ** (z + 1));                                                  // every column asked for once
    }
    expect(surfaceMap('Titan').layers[0].lonShift).toBe(180);
  });

  it('is sharper than the 2,048-pixel maps wherever it says zooming in brings more', () => {
    for (const [name] of worlds) {
      const best = Math.max(...surfaceMap(name).layers.filter((l) => l.kind !== 'wash').map(pixelsRound));
      if (sharpensUpClose(name)) expect(best, name).toBeGreaterThanOrEqual(2048); else expect(best, name).toBe(2048);
    }
    for (const name of ['Jupiter', 'Saturn', 'Uranus', 'Neptune']) expect(sharpensUpClose(name), name).toBe(false);
    for (const name of ['Europa', 'Pluto', 'Venus', 'Titan', 'Mars']) expect(sharpensUpClose(name), name).toBe(true);
  });

  it('knows how fine each world gets', () => {
    expect(sharpest('Pluto', radius('Pluto'))).toBeLessThan(300);            // New Horizons, about 230 m a pixel
    expect(sharpest('Europa', radius('Europa'))).toBeLessThan(400);
    expect(sharpest('Venus', radius('Venus'))).toBeLessThan(100);            // Magellan's radar, about 75 m
    expect(sharpest('Mars', radius('Mars'))).toBeLessThan(15);               // CTX
    expect(sharpest('Titan', radius('Titan'))).toBeGreaterThan(3000);        // the haze: about 4 km
    expect(sharpest('Jupiter', radius('Jupiter'))).toBeGreaterThan(100000);  // one 2k map
    expect(sharpest('Nowhere', 1e6)).toBe(Infinity);
  });
});

describe('the credit line', () => {
  it('names the world and every source once, in drape order', () => {
    expect(creditLine('Venus')).toBe('Venus: map © Solar System Scope (CC BY 4.0) · NASA/JPL Magellan radar · USGS Astrogeology · Magellan FMAP');
    expect(creditLine('Mars')).toBe('Mars: NASA/USGS Viking MDIM2.1 · NASA Solar System Treks · CTX mosaic: NASA/JPL/MSSS · Caltech Murray Lab · Esri');
    expect(creditLine('Callisto')).toContain('B. Jónsson');
    for (const [name] of worlds) {
      const parts = creditLine(name).replace(`${name}: `, '').split(' · ');
      expect(new Set(parts).size, name).toBe(parts.length);
      expect(parts.length, name).toBeGreaterThan(0);
    }
  });
});

describe('what is marked on the globes', () => {
  it('puts every mark on the map, on a world that has a globe', () => {
    for (const name of Object.keys(PLACES)) expect(surfaceMap(name), name).toBeTruthy();
    for (const name of [...Object.keys(PLACES), ...Object.keys(SURFACE)]) {
      const names = new Set();
      for (const [label, lat, lon, kind] of marksFor(name)) {
        expect(Math.abs(lat), label).toBeLessThanOrEqual(90);
        expect(lon, label).toBeGreaterThanOrEqual(-180); expect(lon, label).toBeLessThanOrEqual(360);
        expect(['crewed', 'rover', 'lander', 'place'], label).toContain(kind);
        expect(names.has(label), label).toBe(false); names.add(label);
      }
    }
    expect(marksFor('Jupiter')).toEqual([]);
  });

  it('has Huygens where it landed on Titan, and a few places nobody should miss', () => {
    expect(marksFor('Titan').find((m) => m[0] === 'Huygens')).toEqual(['Huygens', -10.57, 167.66, 'lander']);
    const at = (world, label) => marksFor(world).find((m) => m[0] === label);
    expect(at('Mars', 'Olympus Mons')[2]).toBeCloseTo(226.2, 1);
    expect(at('Io', 'Pele')[2]).toBeCloseTo(104.7, 1);                       // 255.3° W
    expect(at('Mimas', 'Herschel Crater')[2]).toBeCloseTo(248.2, 1);         // 111.8° W
    expect(at('Pluto', 'Sputnik Planitia')).toBeTruthy();
    expect(marksFor('Mars').filter((m) => m[3] !== 'place').length).toBe(10);   // the landers are still all there
  });
});
