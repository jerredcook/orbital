// cosmos-data.js — the galaxies beyond the Milky Way, for the far end of the star view.
//
// The pure part: packing and unpacking public/galaxy/galaxies.bin, the colour of a galaxy,
// and the words for the view from out there.  The view is src/galaxy.js; the file is built
// by tools/galaxy/build-galaxies.mjs from two published catalogs (see that file).
//
// galaxies.bin — little-endian:
//   bytes 0-3    "OGG1"
//   bytes 4-7    uint32   number of galaxies
//   bytes 8-11   float32  ln of the farthest distance, in kiloparsecs
//   bytes 12-15  (unused)
//   then 8 bytes a galaxy:
//     uint16  galactic longitude   0…65535  →  0…360°
//     uint16  galactic latitude    0…65535  →  −90…+90°
//     uint16  distance             0 = here (the Milky Way); 1…65535 → ln(kiloparsecs) from 0 to the value above
//     uint8   absolute magnitude in the near-infrared K band   (−12 − M) × 15   (−12 … −29, a fifteenth of a magnitude a step)
//     uint8   shape, on de Vaucouleurs' scale + 6   (1 = −5, a smooth elliptical … 16 = 10, a ragged irregular; 0 = not known)
//
// The same frame as the star file: x toward the centre of the Milky Way, z toward its north
// pole, the Sun at the origin (at these distances, the Sun and the Milky Way are one point).

import { tint, LY_PER_PC } from './galaxy-data.js';

const MAGIC = 'OGG1', HEADER = 16, PER = 8;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The Hubble constant used for every distance that comes from a redshift, km/s per megaparsec (Cosmicflows-3's own value). */
export const H0 = 75;
/** How far the map goes, in light-years and in megaparsecs. */
export const EDGE_LY = 300e6;
export const EDGE_MPC = EDGE_LY / LY_PER_PC / 1e6;

/** galaxies: [{ l, b (degrees), kpc, M (absolute K magnitude), t (shape −5…10, or null) }] → ArrayBuffer */
export function encodeGalaxies(galaxies) {
  let far = 1;
  for (const g of galaxies) far = Math.max(far, g.kpc);
  const buf = new ArrayBuffer(HEADER + galaxies.length * PER), dv = new DataView(buf);
  for (let k = 0; k < 4; k++) dv.setUint8(k, MAGIC.charCodeAt(k));
  dv.setUint32(4, galaxies.length, true);
  dv.setFloat32(8, Math.log(far * 1.001), true);
  const scale = dv.getFloat32(8, true);
  galaxies.forEach((g, i) => {
    const o = HEADER + i * PER;
    dv.setUint16(o, Math.round(((g.l % 360) + 360) % 360 / 360 * 65536) % 65536, true);
    dv.setUint16(o + 2, clamp(Math.round((g.b / 180 + 0.5) * 65535), 0, 65535), true);
    dv.setUint16(o + 4, g.kpc > 0 ? clamp(Math.round(Math.log(Math.max(g.kpc, 1)) / scale * 65535), 1, 65535) : 0, true);
    dv.setUint8(o + 6, clamp(Math.round((-12 - g.M) * 15), 0, 255));
    dv.setUint8(o + 7, g.t == null || !Number.isFinite(g.t) ? 0 : clamp(Math.round(g.t) + 6, 1, 16));
  });
  return buf;
}

/**
 * ArrayBuffer → { count, pos: Float32Array(3n) in PARSECS (the star view's unit), mag: Float32Array(n), type: Int8Array(n) (−5…10; 99 = not known) }.
 * Throws on a file that is not one.
 */
export function decodeGalaxies(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < HEADER || [0, 1, 2, 3].some((k) => dv.getUint8(k) !== MAGIC.charCodeAt(k))) throw new Error('not a galaxy file');
  const count = dv.getUint32(4, true), scale = dv.getFloat32(8, true);
  if (buf.byteLength !== HEADER + count * PER) throw new Error('the galaxy file is cut short');
  const pos = new Float32Array(count * 3), mag = new Float32Array(count), type = new Int8Array(count);
  for (let i = 0; i < count; i++) {
    const o = HEADER + i * PER, dist = dv.getUint16(o + 4, true);
    if (dist) {
      const lon = dv.getUint16(o, true) / 65536 * 2 * Math.PI, lat = (dv.getUint16(o + 2, true) / 65535 - 0.5) * Math.PI;
      const d = Math.exp(dist / 65535 * scale) * 1000, c = Math.cos(lat);
      pos[3 * i] = d * c * Math.cos(lon); pos[3 * i + 1] = d * c * Math.sin(lon); pos[3 * i + 2] = d * Math.sin(lat);
    }
    mag[i] = -12 - dv.getUint8(o + 6) / 15;
    const t = dv.getUint8(o + 7);
    type[i] = t ? t - 6 : 99;
  }
  return { count, pos, mag, type };
}

/**
 * The colour a galaxy is drawn in, from its shape: ellipticals are old stars and look yellow-orange;
 * spirals and irregulars are still making stars and look whiter and bluer.  [r, g, b] 0…1.
 */
export function galaxyTint(type) {
  const t = type === 99 || type == null ? 2 : clamp(type, -5, 10);
  return tint(1.05 - (t + 5) / 15 * 0.7);          // colour index 1.05 (an elliptical) … 0.35 (an irregular)
}

/**
 * What the far view says while it is centred on home, by how far out the camera is (light-years).
 * Takes over from sunCaption (galaxy-data.js) once the camera has left the Milky Way.
 */
export const COSMOS_FROM_LY = 60_000;
export function cosmosCaption(ly) {
  return ly < 600_000 ? 'You have left the Milky Way. Every star in the map is inside that one dot, and the two small galaxies right next to it are the Magellanic Clouds.'
    : ly < 8e6 ? 'This is the Local Group, which is our own small group of galaxies. Andromeda is the other big galaxy in it and it is 2.5 million light-years away.'
    : ly < 45e6 ? 'Every point out here is a galaxy. Most of them are in small groups like ours.'
    : ly < 160e6 ? 'Look for the Virgo Cluster (the tight group about 50 million light-years away). It has more than a thousand galaxies in it.'
    : 'You are seeing 300 million light-years of galaxies. They group together in clusters and in long walls, and there is empty space between them. The blank wedge is where the Milky Way blocks our view.';
}
