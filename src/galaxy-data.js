// galaxy-data.js — the star file for the Galaxy view, and the words that go with it.
//
// The pure part: packing and unpacking public/galaxy/stars.bin, the stops you
// can fly to, and the captions.  The view itself is src/galaxy.js; the file is
// built by tools/galaxy/build-galaxy.mjs.
//
// stars.bin — little-endian:
//   bytes 0-3    "OGX1"
//   bytes 4-7    uint32   number of stars
//   bytes 8-11   float32  ln of the farthest distance, in parsecs
//   bytes 12-15  (unused)
//   then 8 bytes a star:
//     uint16  galactic longitude   0…65535  →  0…360°
//     uint16  galactic latitude    0…65535  →  −90…+90°
//     uint16  distance             0 = at the Sun; 1…65535 → ln(parsecs) from 0 to the value above
//     uint8   absolute magnitude   (M + 12) × 6       (−12 … +30.5, a sixth of a magnitude a step)
//     uint8   colour index B−V     (ci + 0.5) × 100   (−0.5 … +2.05)
//
// Eight bytes instead of sixteen halves the download (3.3 MB for 416,000 stars).
// The cost is precision: a star's direction is good to 20 arcseconds and its
// distance to one part in 7,000 — about 0.02 parsecs at the Pleiades, far finer
// than anything the view can show.  Positions are in the galactic frame: x toward
// the galactic centre, z toward the galactic north pole, the Sun at the origin.

import { equatorialToGalactic } from './sky-frame.js';

export const LY_PER_PC = 3.26156;
const MAGIC = 'OGX1', HEADER = 16, PER_STAR = 8;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** stars: [{ p: [x, y, z] parsecs, M: absolute magnitude, ci: B−V }] → ArrayBuffer */
export function encodeStars(stars) {
  let far = 1;
  for (const s of stars) far = Math.max(far, Math.hypot(s.p[0], s.p[1], s.p[2]));
  const lnMax = Math.log(far * 1.001);
  const buf = new ArrayBuffer(HEADER + stars.length * PER_STAR), dv = new DataView(buf);
  for (let k = 0; k < 4; k++) dv.setUint8(k, MAGIC.charCodeAt(k));
  dv.setUint32(4, stars.length, true);
  dv.setFloat32(8, lnMax, true);
  const scale = dv.getFloat32(8, true);                       // as the reader will see it
  stars.forEach((s, i) => {
    const o = HEADER + i * PER_STAR, d = Math.hypot(s.p[0], s.p[1], s.p[2]);
    let lon = 0, lat = 32768, dist = 0;
    if (d > 0) {
      lon = Math.round((((Math.atan2(s.p[1], s.p[0]) / (2 * Math.PI)) % 1) + 1) % 1 * 65536) % 65536;
      lat = clamp(Math.round((Math.asin(clamp(s.p[2] / d, -1, 1)) / Math.PI + 0.5) * 65535), 0, 65535);
      dist = clamp(Math.round(Math.log(Math.max(d, 1)) / scale * 65535), 1, 65535);   // nothing but the Sun is nearer than a parsec
    }
    dv.setUint16(o, lon, true); dv.setUint16(o + 2, lat, true); dv.setUint16(o + 4, dist, true);
    dv.setUint8(o + 6, clamp(Math.round((s.M + 12) * 6), 0, 255));
    dv.setUint8(o + 7, clamp(Math.round((s.ci + 0.5) * 100), 0, 255));
  });
  return buf;
}

/** ArrayBuffer → { count, pos: Float32Array(3n) parsecs, mag: Float32Array(n), ci: Float32Array(n) }.  Throws on a file that is not one. */
export function decodeStars(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < HEADER || [0, 1, 2, 3].some((k) => dv.getUint8(k) !== MAGIC.charCodeAt(k))) throw new Error('not a star file');
  const count = dv.getUint32(4, true), scale = dv.getFloat32(8, true);
  if (buf.byteLength !== HEADER + count * PER_STAR) throw new Error('the star file is cut short');
  const pos = new Float32Array(count * 3), mag = new Float32Array(count), ci = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = HEADER + i * PER_STAR, dist = dv.getUint16(o + 4, true);
    if (dist) {
      const lon = dv.getUint16(o, true) / 65536 * 2 * Math.PI, lat = (dv.getUint16(o + 2, true) / 65535 - 0.5) * Math.PI;
      const d = Math.exp(dist / 65535 * scale), c = Math.cos(lat);
      pos[3 * i] = d * c * Math.cos(lon); pos[3 * i + 1] = d * c * Math.sin(lon); pos[3 * i + 2] = d * Math.sin(lat);
    }
    mag[i] = dv.getUint8(o + 6) / 6 - 12;
    ci[i] = dv.getUint8(o + 7) / 100 - 0.5;
  }
  return { count, pos, mag, ci };
}

/** A B−V colour index → [r, g, b] 0…1, a little more saturated than the eye would give. */
export function tint(ci) {
  const t = 4600 * (1 / (0.92 * ci + 1.7) + 1 / (0.92 * ci + 0.62)), k = clamp(t, 1000, 40000) / 100;   // Ballesteros' formula, then a black-body tint
  let r, g, b;
  if (k <= 66) { r = 255; g = 99.47 * Math.log(k) - 161.12; b = k <= 19 ? 0 : 138.52 * Math.log(k - 10) - 305.04; }
  else { r = 329.7 * (k - 60) ** -0.1332; g = 288.12 * (k - 60) ** -0.0755; b = 255; }
  const c = [r, g, b].map((v) => clamp(v, 0, 255) / 255), m = Math.max(...c);
  return c.map((v) => 0.25 + 0.75 * (v / m) ** 1.6);
}

// ---- the stops ----
// `at` names what to fly to: a star by its name in galaxy.json, a place, or a black hole.
// `range` is how far off the camera stops, in parsecs.
export const STOPS = [
  { id: 'sun', label: 'The Sun', at: { star: 'Sun' }, range: 14 / LY_PER_PC },
  { id: 'alpha-centauri', label: 'Alpha Centauri', at: { star: 'Rigil Kentaurus' }, range: 1.1,
    caption: 'Alpha Centauri is the nearest star system. Its faint companion, Proxima, is the closest star of all.' },
  { id: 'sirius', label: 'Sirius', at: { star: 'Sirius' }, range: 1.6,
    caption: 'Sirius is the brightest star in Earth’s night sky. It’s twice the Sun’s mass and practically next door.' },
  { id: 'vega', label: 'Vega', at: { star: 'Vega' }, range: 3,
    caption: 'Vega is the star astronomers used for years as the zero point of the brightness scale.' },
  { id: 'pleiades', label: 'The Pleiades', at: { place: 'Pleiades' }, range: 28,
    caption: 'The Pleiades are a cluster of hot blue stars that formed together about 100 million years ago.' },
  { id: 'betelgeuse', label: 'Betelgeuse', at: { star: 'Betelgeuse' }, range: 30,
    caption: 'Betelgeuse is a red supergiant in Orion’s shoulder. It’s near the end of its life and will go supernova.' },
  { id: 'black-hole', label: 'Nearest black hole', at: { hole: 0 }, range: 1.2 },
  // Telescope pictures (PICTURES, below), nearest first.  The view works out the range that fits each on the screen.
  // These are the ones inside the Milky Way; the pictures of other galaxies are in the group after.
  { id: 'rho-ophiuchi', label: 'Rho Ophiuchi', at: { picture: 'rho-ophiuchi' }, range: 1,
    caption: 'You’re looking at the Rho Ophiuchi cloud the way the Webb telescope saw it in 2023. It’s the closest place to us where stars are being born, and the red jets come from newborn stars. It’s a flat picture, set where the cloud is.' },
  { id: 'ngc-6729', label: 'NGC 6729', at: { picture: 'ngc-6729' }, range: 1,
    caption: 'You’re looking at the nebula NGC 6729 the way the Very Large Telescope in Chile saw it. It’s one of the nearest places to us where stars are being born, and the arcs and streaks are gas the newborn stars are shooting out. It’s a flat picture, set where the nebula is.' },
  { id: 'l1527', label: 'L1527', at: { picture: 'l1527' }, range: 1,
    caption: 'You’re looking at the cloud L1527 the way the Webb telescope saw it in 2022. A star only about 100,000 years old is hidden in the pinch of the hourglass, and its light is spilling out above and below the disc of gas it’s forming from. It’s a flat picture, set where the cloud is.' },
  { id: 'ghost-nebula', label: 'Ghost Nebula', at: { picture: 'ghost-nebula' }, range: 1,
    caption: 'You’re looking at the Ghost Nebula, IC 63, the way the Hubble telescope saw it. The giant star Gamma Cassiopeiae, a few light-years away, lights it up and makes it glow. The same light is slowly wearing the cloud away. It’s a flat picture, set where the nebula is.' },
  { id: 'lupus-3', label: 'Lupus 3', at: { picture: 'lupus-3' }, range: 4,
    caption: 'You’re looking at the dark cloud Lupus 3 the way a telescope at the European Southern Observatory in Chile saw it. New stars are forming inside the black cloud, and the two bright blue ones beside it are young stars that have already blown their way out. It’s a flat picture, set where the cloud is.' },
  { id: 'hh-49-50', label: 'HH 49/50', at: { picture: 'hh-49-50' }, range: 1,
    caption: 'You’re looking at the jet HH 49/50 the way the Webb telescope saw it in 2025. A newborn star off the edge of the picture is firing gas into the cloud at 100 to 300 kilometers a second, and this is the glowing wake. The spiral galaxy at its tip is far behind it and only happens to line up. It’s a flat picture, set where the jet is.' },
  { id: 'helix-nebula', label: 'Helix Nebula', at: { picture: 'helix-nebula' }, range: 3,
    caption: 'You’re looking at the Helix Nebula the way the Hubble telescope saw it. It’s the glowing shell a dying star like the Sun threw off, and one of the closest of its kind. It’s a flat picture, set where the nebula is.' },
  { id: 'l483', label: 'L483', at: { picture: 'l483' }, range: 1,
    caption: 'You’re looking at the cloud L483 the way the Webb telescope saw it. Two stars are forming in the pinch of the hourglass, and for tens of thousands of years they’ve been firing out jets of gas, which light up the lobes above and below. It’s a flat picture, set where the cloud is.' },
  { id: 'pencil-nebula', label: 'Pencil Nebula', at: { picture: 'pencil-nebula' }, range: 5,
    caption: 'You’re looking at the Pencil Nebula the way a telescope at the European Southern Observatory in Chile saw it. It’s a small piece of the wreck of a star that blew up about 11,000 years ago, and it’s still plowing through space at about 400,000 miles an hour. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-1333', label: 'NGC 1333', at: { picture: 'ngc-1333' }, range: 2,
    caption: 'You’re looking at the star cluster NGC 1333 the way the Webb telescope saw it in infrared light. It’s a cloud where stars are being born. Some of the faintest dots aren’t stars at all: they’re newborn brown dwarfs, no heavier than giant planets, drifting on their own. It’s a flat picture, set where the cluster is.' },
  { id: 'hh-211', label: 'HH 211', at: { picture: 'hh-211' }, range: 1,
    caption: 'You’re looking at the jet called HH 211 the way the Webb telescope saw it. A star only a few tens of thousands of years old, hidden in the middle, is shooting gas out both ways at about 100 kilometers a second. It’s a flat picture, set where the jet is.' },
  { id: 'egg-nebula', label: 'Egg Nebula', at: { picture: 'egg-nebula' }, range: 1,
    caption: 'You’re looking at the Egg Nebula the way the Hubble telescope saw it. A dying star, hidden in the dust at the middle, has been shedding its outer layers, and beams of its light shine out through gaps in the dust and light them up as rings. In time the star will become a white dwarf. It’s a flat picture, set where the nebula is.' },
  { id: 'ic-348', label: 'IC 348', at: { picture: 'ic-348' }, range: 2,
    caption: 'You’re looking at the middle of the star cluster IC 348 the way the Webb telescope saw it in infrared light. The pink curtains are dust reflecting the light of its young stars. Hidden among them are three brown dwarfs lighter than eight Jupiters, too small to be stars. It’s a flat picture, set where the cluster is.' },
  { id: 'dumbbell-nebula', label: 'Dumbbell Nebula', at: { picture: 'dumbbell-nebula' }, range: 2,
    caption: 'You’re looking at the Dumbbell Nebula the way the Very Large Telescope in Chile saw it in 1998. It’s the glowing gas a dying star threw off, and it was the first nebula of its kind anyone noticed, back in 1764. It’s a flat picture, set where the nebula is.' },
  { id: 'toby-jug-nebula', label: 'Toby Jug Nebula', at: { picture: 'toby-jug-nebula' }, range: 2,
    caption: 'You’re looking at the Toby Jug Nebula the way the Very Large Telescope in Chile saw it. It’s a cloud of dust around a red giant star about five times the Sun’s mass, which is shedding its outer layers near the end of its life. It’s a flat picture, set where the nebula is.' },
  { id: 'horsehead-nebula', label: 'Horsehead Nebula', at: { picture: 'horsehead-nebula' }, range: 2,
    caption: 'You’re looking at the Horsehead Nebula the way the Hubble telescope saw it in infrared light. It’s a dark cloud of dust in Orion, not far from the Orion Nebula. It’s a flat picture, set where the nebula is.' },
  { id: 'serpens-nebula', label: 'Serpens Nebula', at: { picture: 'serpens-nebula' }, range: 2,
    caption: 'You’re looking at the Serpens Nebula the way the Webb telescope saw it. The red streaks at one corner are jets from newborn stars, and they all point the same way, which nobody had seen before this picture. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-1999', label: 'NGC 1999', at: { picture: 'ngc-1999' }, range: 1,
    caption: 'You’re looking at the nebula NGC 1999 the way the Hubble telescope saw it. It’s dust lit by the newborn star at its middle, like fog around a street lamp. The black keyhole isn’t a dark cloud in front of it: it’s an empty hole in the nebula. It’s a flat picture, set where the nebula is.' },
  { id: 'orion-nebula', label: 'Orion Nebula', at: { picture: 'orion-nebula' }, range: 22,
    caption: 'You’re looking at the Orion Nebula the way NASA’s new Roman telescope saw it in October 2026. New stars are forming in that cloud of gas, which is 42 light-years across. It’s a flat picture, set where the nebula is.' },
  { id: 'm78', label: 'M78', at: { picture: 'm78' }, range: 10,
    caption: 'You’re looking at the nebula M78 the way a telescope at the European Southern Observatory in Chile saw it. It has no glow of its own: the blue is starlight bouncing off dust, from young stars buried in the cloud. It’s a flat picture, set where the nebula is.' },
  { id: 'flame-nebula', label: 'Flame Nebula', at: { picture: 'flame-nebula' }, range: 14,
    caption: 'You’re looking at the Flame Nebula the way the VISTA telescope in Chile saw it in infrared light. In ordinary light, dust hides its middle. Infrared shows the cluster of newborn stars inside. The bright blue star beside it is Alnitak, in Orion’s Belt. It’s a flat picture, set where the nebula is.' },
  { id: 'eso-577-24', label: 'ESO 577-24', at: { picture: 'eso-577-24' }, range: 3,
    caption: 'You’re looking at the nebula ESO 577-24 the way the Very Large Telescope in Chile saw it. It’s the last breath of a dying star, the bright dot at the middle. The glow will last only about 10,000 years before it fades from sight. It’s a flat picture, set where the nebula is.' },
  { id: 'hh-46-47', label: 'HH 46/47', at: { picture: 'hh-46-47' }, range: 1,
    caption: 'You’re looking at the jets called HH 46 and HH 47 the way the Hubble telescope saw them. A newborn star, hidden from view, is shooting out thin streams of gas, and they glow where they slam into the gas around it. It’s a flat picture, set where the jets are.' },
  { id: 'medusa-nebula', label: 'Medusa Nebula', at: { picture: 'medusa-nebula' }, range: 3,
    caption: 'You’re looking at the Medusa Nebula the way the Very Large Telescope in Chile saw it in 2015. A star like the Sun is shedding its outer layers here, at the very end of its life. The Sun will do the same in about five billion years. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-1514', label: 'NGC 1514', at: { picture: 'ngc-1514' }, range: 2,
    caption: 'You’re looking at the nebula NGC 1514 the way the Webb telescope saw it in infrared light. A dying star in the middle, one of a pair, has been shedding gas for at least 4,000 years, and the two rings are dust that only shows in infrared. It’s a flat picture, set where the nebula is.' },
  { id: 'hh-24', label: 'HH 24', at: { picture: 'hh-24' }, range: 1,
    caption: 'You’re looking at a newborn star called HH 24 the way the Hubble telescope saw it. The star is hidden in the dark cloud at the middle, and the two thin streams are jets of gas shooting out from its poles. Where a jet hits the gas around it, it leaves glowing knots. It’s a flat picture, set where the star is.' },
  { id: 'hh-110', label: 'HH 110', at: { picture: 'hh-110' }, range: 1,
    caption: 'You’re looking at HH 110 the way the Hubble telescope saw it. It’s a geyser of hot gas from a newborn star. Astronomers think it’s a jet that hit a dense cloud and bounced off in a new direction. It’s a flat picture, set where the jet is.' },
  { id: 'ngc-5189', label: 'NGC 5189', at: { picture: 'ngc-5189' }, range: 2,
    caption: 'You’re looking at the nebula NGC 5189 the way the Hubble telescope saw it. A dying star in its middle threw this gas off in bursts, and the S shape may come from a companion star tugging on it. It’s a flat picture, set where the nebula is.' },
  { id: 'red-rectangle', label: 'Red Rectangle', at: { picture: 'red-rectangle' }, range: 1,
    caption: 'You’re looking at the Red Rectangle the way the Hubble telescope saw it. From the ground it looked like a red box, which gave it the name. Hubble showed it’s really an X with rungs like a ladder, made by a dying star that has a close companion. It’s a flat picture, set where the nebula is.' },
  { id: 'veil-nebula', label: 'Veil Nebula', at: { picture: 'veil-nebula' }, range: 3,
    caption: 'You’re looking at a small piece of the Veil Nebula the way the Hubble telescope saw it in 2015. It’s the wreck of a star that blew up more than 10,000 years ago, and it’s still spreading out. It’s a flat picture, set where the nebula is.' },
  { id: 'cone-nebula', label: 'Cone Nebula', at: { picture: 'cone-nebula' }, range: 2,
    caption: 'You’re looking at the top of the Cone Nebula the way the Hubble telescope saw it in 2002. The whole pillar of gas and dust is seven light-years tall, and the light of hot stars above it is slowly wearing it away. It’s a flat picture, set where the nebula is.' },
  { id: 'ring-nebula', label: 'Ring Nebula', at: { picture: 'ring-nebula' }, range: 1,
    caption: 'You’re looking at the Ring Nebula the way the Webb telescope saw it in 2023. It’s a shell of gas a dying star blew off, about a light-year across. It’s a flat picture, set where the nebula is.' },
  { id: 'southern-ring-nebula', label: 'Southern Ring Nebula', at: { picture: 'southern-ring-nebula' }, range: 1,
    caption: 'You’re looking at the Southern Ring Nebula the way the Webb telescope saw it in 2022, in one of its first pictures. A dying star in the middle has been throwing off these shells of gas for thousands of years. It’s a flat picture, set where the nebula is.' },
  { id: 'abell-33', label: 'Abell 33', at: { picture: 'abell-33' }, range: 2,
    caption: 'You’re looking at the nebula Abell 33 the way the Very Large Telescope in Chile saw it. It’s a nearly perfect bubble of gas thrown off by a dying star, and the bright star on its rim only lines up with it by chance, like a diamond on a ring. It’s a flat picture, set where the nebula is.' },
  { id: 'hubbles-variable-nebula', label: 'Hubble’s Variable Nebula', at: { picture: 'hubbles-variable-nebula' }, range: 1,
    caption: 'You’re looking at Hubble’s Variable Nebula the way the Hubble telescope saw it. Both are named for the astronomer Edwin Hubble, who studied this cloud. The young star at its tip lights it up like a fan, and clumps of dust near the star cast moving shadows that change how it looks. It’s a flat picture, set where the nebula is.' },
  { id: 'cats-eye-nebula', label: 'Cat’s Eye Nebula', at: { picture: 'cats-eye-nebula' }, range: 1,
    caption: 'You’re looking at the Cat’s Eye Nebula the way the Hubble telescope saw it. A dying star puffed off those shells of gas one after another, about 1,500 years apart. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-1788', label: 'NGC 1788', at: { picture: 'ngc-1788' }, range: 12,
    caption: 'You’re looking at the nebula NGC 1788 the way a telescope at the European Southern Observatory in Chile saw it. It’s a cloud of dust lit from inside by a cluster of young stars, and the winds of the giant stars in Orion are shaping it. It’s a flat picture, set where the nebula is.' },
  { id: 'gum-15', label: 'Gum 15', at: { picture: 'gum-15' }, range: 15,
    caption: 'You’re looking at the nebula Gum 15 the way a telescope at the European Southern Observatory in Chile saw it. The hot young stars inside it make the gas glow red, and within a few million years their light will blow the whole cloud apart. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-7027', label: 'NGC 7027', at: { picture: 'ngc-7027' }, range: 1,
    caption: 'You’re looking at the nebula NGC 7027, nicknamed the Jewel Bug, the way the Hubble telescope saw it. The dying star at its middle puffed off gas in smooth, even shells for centuries. Lately it has started blasting out jets and bubbles that break the pattern up. It’s a flat picture, set where the nebula is.' },
  { id: 'ic-5148', label: 'IC 5148', at: { picture: 'ic-5148' }, range: 2,
    caption: 'You’re looking at the nebula IC 5148 the way a telescope at the European Southern Observatory in Chile saw it. It’s a shell of gas a couple of light-years wide, thrown off by a dying star, and it’s still growing at more than 110,000 miles an hour. It’s a flat picture, set where the nebula is.' },
  { id: 's106', label: 'S106', at: { picture: 's106' }, range: 2,
    caption: 'You’re looking at the nebula S106 the way the Hubble telescope saw it. A young, massive star in the middle is blowing gas out in two directions, which gives the cloud its hourglass shape. It’s a flat picture, set where the nebula is.' },
  { id: 'ic-1295', label: 'IC 1295', at: { picture: 'ic-1295' }, range: 4,
    caption: 'You’re looking at the nebula IC 1295 the way the Very Large Telescope in Chile saw it. It’s a bubble of gas thrown off by a dying star, and the green glow comes from oxygen. The star is the blue-white dot at its middle, on its way to becoming a white dwarf. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-6072', label: 'NGC 6072', at: { picture: 'ngc-6072' }, range: 1,
    caption: 'You’re looking at the nebula NGC 6072 the way the Webb telescope saw it in infrared light. A dying star at the middle is throwing off gas in several directions at once. Astronomers think a second star close by is what pulls it into this lopsided shape. It’s a flat picture, set where the nebula is.' },
  { id: 'southern-owl-nebula', label: 'Southern Owl Nebula', at: { picture: 'southern-owl-nebula' }, range: 3,
    caption: 'You’re looking at the Southern Owl Nebula the way the Very Large Telescope in Chile saw it. It’s a bubble of gas nearly four light-years across, thrown off by a dying star, and it will fade away within a few tens of thousands of years. It’s a flat picture, set where the nebula is.' },
  { id: 'little-ghost-nebula', label: 'Little Ghost Nebula', at: { picture: 'little-ghost-nebula' }, range: 1,
    caption: 'You’re looking at the Little Ghost Nebula, NGC 6369, the way the Hubble telescope saw it. It’s gas thrown off by a dying star, the faint dot at the middle, and the star’s ultraviolet light makes the ring glow. It’s a flat picture, set where the nebula is.' },
  { id: 'seagull-nebula', label: 'Seagull Nebula', at: { picture: 'seagull-nebula' }, range: 18,
    caption: 'You’re looking at the head of the Seagull Nebula the way a telescope at the European Southern Observatory in Chile saw it. The bright star at the middle is the seagull’s eye, and its light makes the gas around it glow red. The whole bird is more than 100 light-years from wingtip to wingtip. It’s a flat picture, set where the nebula is.' },
  { id: 'butterfly-nebula', label: 'Butterfly Nebula', at: { picture: 'butterfly-nebula' }, range: 2,
    caption: 'You’re looking at the Butterfly Nebula the way the Hubble telescope saw it in 2009. Its wings are gas thrown off by a dying star, moving at more than 600,000 miles an hour. It’s a flat picture, set where the nebula is.' },
  { id: 'lagoon-nebula', label: 'Lagoon Nebula', at: { picture: 'lagoon-nebula' }, range: 3,
    caption: 'You’re looking at the heart of the Lagoon Nebula the way the Hubble telescope saw it in 2018. A giant young star in the middle is blasting the gas around it into ridges and peaks. It’s a flat picture, set where the nebula is.' },
  { id: 'cats-paw-nebula', label: 'Cat’s Paw Nebula', at: { picture: 'cats-paw-nebula' }, range: 4,
    caption: 'You’re looking at part of the Cat’s Paw Nebula the way the Webb telescope saw it in 2025. Massive young stars are carving these hollows into the cloud they were born in, and the blue glow is their light spilling through. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-6188', label: 'NGC 6188', at: { picture: 'ngc-6188' }, range: 40,
    caption: 'You’re looking at the nebula NGC 6188 the way a telescope at the European Southern Observatory in Chile saw it. The bright cluster beside it is only a few million years old, and its light is wearing away the edge of the dark cloud. It’s a flat picture, set where the nebula is.' },
  { id: 'twin-jet-nebula', label: 'Twin Jet Nebula', at: { picture: 'twin-jet-nebula' }, range: 1,
    caption: 'You’re looking at the Twin Jet Nebula the way the Hubble telescope saw it. There are two stars at its middle, not one, which is why the gas streams out in two lobes. From how fast the lobes are growing, the outburst that made them happened only about 1,200 years ago. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-2440', label: 'NGC 2440', at: { picture: 'ngc-2440' }, range: 1,
    caption: 'You’re looking at the nebula NGC 2440 the way the Hubble telescope saw it. It’s the last show of a star like the Sun, which has thrown off its outer layers. What’s left of the star is the white dot at the middle, and its ultraviolet light makes the gas glow. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-2899', label: 'NGC 2899', at: { picture: 'ngc-2899' }, range: 3,
    caption: 'You’re looking at the nebula NGC 2899 the way the Very Large Telescope in Chile saw it. It has two stars at its middle, which is thought to be why it’s so even on both sides. Nobody knows its distance well: it’s somewhere from 3,000 to 6,500 light-years away, and this is the middle of that range. It’s a flat picture, set where the nebula is.' },
  { id: 'trifid-nebula', label: 'Trifid Nebula', at: { picture: 'trifid-nebula' }, range: 3,
    caption: 'You’re looking at a small corner of the Trifid Nebula the way the Hubble telescope saw it in 2026. A hot star outside the picture is wearing this cloud away, and the thin streak near its tip is a jet from a newborn star still hidden inside. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-2392', label: 'NGC 2392', at: { picture: 'ngc-2392' }, range: 1,
    caption: 'You’re looking at the nebula NGC 2392 the way the Hubble telescope saw it. It was one of the first things Hubble looked at after astronauts serviced the telescope in December 1999. It’s shells and streamers of gas around a dying star like the Sun. It’s a flat picture, set where the nebula is.' },
  { id: 'boomerang-nebula', label: 'Boomerang Nebula', at: { picture: 'boomerang-nebula' }, range: 1,
    caption: 'You’re looking at the Boomerang Nebula the way the Hubble telescope saw it. It’s gas blown off by a dying star, and it’s the coldest place anyone has found in the universe: about one degree above absolute zero, colder than empty space. It’s a flat picture, set where the nebula is.' },
  { id: 'dark-wolf-nebula', label: 'Dark Wolf Nebula', at: { picture: 'dark-wolf-nebula' }, range: 50,
    caption: 'You’re looking at the Dark Wolf Nebula the way the VLT Survey Telescope in Chile saw it. The wolf is a cloud of cold dust that blocks the light behind it, and the red glow all around is hydrogen lit by young stars. It’s a flat picture, set where the nebula is.' },
  { id: 'omega-nebula', label: 'Omega Nebula', at: { picture: 'omega-nebula' }, range: 30,
    caption: 'You’re looking at the Omega Nebula, M17, the way a telescope at the European Southern Observatory in Chile saw it. It’s a cloud of gas where stars are being born, and the pink is hydrogen lit up by the newborn ones. It’s a flat picture, set where the nebula is.' },
  { id: 'sharpless-29', label: 'Sharpless 29', at: { picture: 'sharpless-29' }, range: 60,
    caption: 'You’re looking at the nebula Sharpless 29 the way the VLT Survey Telescope in Chile saw it. It’s a wide stretch of gas and dust where stars are forming, and the red glow is hydrogen lit by the newborn stars inside it. It’s a flat picture, set where the nebula is.' },
  { id: 'rcw-38', label: 'RCW 38', at: { picture: 'rcw-38' }, range: 8,
    caption: 'You’re looking at the star cluster RCW 38 the way the Very Large Telescope in Chile saw it in infrared light. It holds hundreds of young, hot, massive stars, and more are still forming in the blue glow at its middle. It’s a flat picture, set where the cluster is.' },
  { id: 'prawn-nebula', label: 'Prawn Nebula', at: { picture: 'prawn-nebula' }, range: 30,
    caption: 'You’re looking at part of the Prawn Nebula the way a telescope at the European Southern Observatory in Chile saw it. It’s a cloud about 250 light-years across where stars are forming, and it’s so faint to the eye that few people have ever seen it. It’s a flat picture, set where the nebula is.' },
  { id: 'pillars-of-creation', label: 'Pillars of Creation', at: { picture: 'pillars-of-creation' }, range: 8,
    caption: 'You’re looking at the Pillars of Creation the way the Webb telescope saw them in 2022. They’re columns of gas and dust in the Eagle Nebula, a few light-years tall, with new stars forming inside. It’s a flat picture, set where the pillars are.' },
  { id: 'crab-nebula', label: 'Crab Nebula', at: { picture: 'crab-nebula' }, range: 6,
    caption: 'You’re looking at the Crab Nebula the way the Hubble telescope saw it. It’s what’s left of a star that people on Earth watched explode in the year 1054. It’s a flat picture, set where the nebula is.' },
  { id: 'monkey-head-nebula', label: 'Monkey Head Nebula', at: { picture: 'monkey-head-nebula' }, range: 6,
    caption: 'You’re looking at part of the Monkey Head Nebula the way the Hubble telescope saw it in infrared light, in the picture for its 24th birthday in 2014. Hot young stars outside the picture are carving these columns out of the cloud. It’s a flat picture, set where the nebula is.' },
  { id: 'running-chicken-nebula', label: 'Running Chicken Nebula', at: { picture: 'running-chicken-nebula' }, range: 30,
    caption: 'You’re looking at the Running Chicken Nebula the way a telescope at the European Southern Observatory in Chile saw it. Hot young stars make its gas glow red, and the small dark blobs near them are thick clots of dust that the starlight is wearing away. It’s a flat picture, set where the nebula is.' },
  { id: 'jewel-box', label: 'Jewel Box', at: { picture: 'jewel-box' }, range: 20,
    caption: 'You’re looking at the Jewel Box the way a telescope at the European Southern Observatory in Chile saw it. It’s a cluster of about a hundred young stars, most of them blue, with one red giant among them that gives it its name. It’s a flat picture, set where the cluster is.' },
  { id: 'southern-crab-nebula', label: 'Southern Crab Nebula', at: { picture: 'southern-crab-nebula' }, range: 1,
    caption: 'You’re looking at the Southern Crab Nebula the way the Hubble telescope saw it for its 29th birthday. Two stars at its middle make it: a red giant sheds gas, a white dwarf pulls it in, and the outbursts that follow blow twin bubbles out to either side. It’s a flat picture, set where the nebula is.' },
  { id: 'm4', label: 'M4', at: { picture: 'm4' }, range: 30,
    caption: 'You’re looking at the star cluster M4 the way a telescope at the European Southern Observatory in Chile saw it. It’s one of the closest globular clusters to us: a ball of tens of thousands of ancient stars. In Earth’s sky it sits right beside the red star Antares. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-6397', label: 'NGC 6397', at: { picture: 'ngc-6397' }, range: 25,
    caption: 'You’re looking at the star cluster NGC 6397 the way a telescope at the European Southern Observatory in Chile saw it. It’s one of the closest globular clusters to us: about 400,000 stars, more than 13 billion years old, with a middle that has collapsed in on itself and packed tight. It’s a flat picture, set where the cluster is.' },
  { id: 'gum-41', label: 'Gum 41', at: { picture: 'gum-41' }, range: 40,
    caption: 'You’re looking at the nebula Gum 41 the way a telescope at the European Southern Observatory in Chile saw it. The hot young stars at its middle make the hydrogen around them glow red. The glow is spread so thin that nobody noticed the nebula until the middle of the last century. It’s a flat picture, set where the nebula is.' },
  { id: 'carina-nebula', label: 'Carina Nebula', at: { picture: 'carina-nebula' }, range: 60,
    caption: 'You’re looking at part of the Carina Nebula the way NASA’s new Roman telescope saw it. This stretch of gas and dust is 180 light-years across and full of newborn stars. It’s a flat picture, set where the nebula is.' },
  { id: 'bubble-nebula', label: 'Bubble Nebula', at: { picture: 'bubble-nebula' }, range: 6,
    caption: 'You’re looking at the Bubble Nebula the way the Hubble telescope saw it in 2016. A massive star blew that bubble with its wind, and it’s 7 light-years across. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-3293', label: 'NGC 3293', at: { picture: 'ngc-3293' }, range: 40,
    caption: 'You’re looking at the star cluster NGC 3293 the way a telescope at the European Southern Observatory in Chile saw it. Its stars all formed together less than 10 million years ago, and the red glow is what’s left of the cloud they came from. It’s a flat picture, set where the cluster is.' },
  { id: 'hourglass-nebula', label: 'Hourglass Nebula', at: { picture: 'hourglass-nebula' }, range: 1,
    caption: 'You’re looking at the Hourglass Nebula the way the Hubble telescope saw it in 1996. It’s gas thrown off by a dying star much like the Sun. From the ground it looked like a few rings, and Hubble was the first to show its real shape. It’s a flat picture, set where the nebula is.' },
  { id: 'pismis-24', label: 'Pismis 24', at: { picture: 'pismis-24' }, range: 2,
    caption: 'You’re looking at the star cluster Pismis 24 the way the Hubble telescope saw it. Its brightest star was thought to weigh as much as 300 Suns, until Hubble showed it’s really two stars of about 100 Suns each. Their light is carving the cloud beside them. It’s a flat picture, set where the cluster is.' },
  { id: 'ant-nebula', label: 'Ant Nebula', at: { picture: 'ant-nebula' }, range: 1,
    caption: 'You’re looking at the Ant Nebula the way the Hubble telescope saw it. From the ground it looks like the head and body of an ant. Up close it’s two fiery lobes of gas thrown out by a dying star like the Sun. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-281', label: 'NGC 281', at: { picture: 'ngc-281' }, range: 2,
    caption: 'You’re looking at part of the nebula NGC 281 the way the Hubble telescope saw it. The dark shapes are dense knots of dust and gas called Bok globules, blocking the glow behind them. Knots like these are where new stars can form. It’s a flat picture, set where the nebula is.' },
  { id: 'rcw-34', label: 'RCW 34', at: { picture: 'rcw-34' }, range: 10,
    caption: 'You’re looking at the nebula RCW 34 the way the Very Large Telescope in Chile saw it. Young stars heat the gas in its brightest part, and when the hot gas reaches the edge of the cloud it bursts out like champagne from a bottle. It’s a flat picture, set where the nebula is.' },
  { id: 'm22', label: 'M22', at: { picture: 'm22' }, range: 15,
    caption: 'You’re looking at the middle of the star cluster M22 the way the Hubble telescope saw it. It’s one of the closest globular clusters to us, and its stars are 12 to 13 billion years old, nearly as old as the universe. It’s a flat picture, set where the cluster is.' },
  { id: 'fleming-1', label: 'Fleming 1', at: { picture: 'fleming-1' }, range: 8,
    caption: 'You’re looking at the nebula Fleming 1 the way the Very Large Telescope in Chile saw it. Two white dwarf stars circle each other at its middle, and their orbit is why the jets on either side curl into matching S shapes. It’s a flat picture, set where the nebula is.' },
  { id: 'cassiopeia-a', label: 'Cassiopeia A', at: { picture: 'cassiopeia-a' }, range: 20,
    caption: 'You’re looking at Cassiopeia A the way the Hubble telescope saw it. It’s the shell of a star that blew up about 350 years ago, as seen from Earth, and it’s still flying outward. It’s a flat picture, set where the shell is.' },
  { id: 'westerlund-1', label: 'Westerlund 1', at: { picture: 'westerlund-1' }, range: 15,
    caption: 'You’re looking at the star cluster Westerlund 1 the way the Webb telescope saw it. It’s the heaviest young cluster known in the Milky Way, with tens of thousands of stars only a few million years old, and dust hides nearly all of it from ordinary telescopes. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-2467', label: 'NGC 2467', at: { picture: 'ngc-2467' }, range: 60,
    caption: 'You’re looking at the nebula NGC 2467 the way a telescope at the European Southern Observatory in Chile saw it. It’s a busy cloud of newborn stars, sometimes called the Skull and Crossbones, and the colors here show different gases, not what your eye would see. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-6752', label: 'NGC 6752', at: { picture: 'ngc-6752' }, range: 60,
    caption: 'You’re looking at the star cluster NGC 6752 the way a telescope at the European Southern Observatory in Chile saw it. It’s a ball of old stars, and one of the brightest clusters of its kind in the sky: on a dark night in the south you can just see it without a telescope. It’s a flat picture, set where the cluster is.' },
  { id: 'wolf-rayet-124', label: 'Wolf-Rayet 124', at: { picture: 'wolf-rayet-124' }, range: 8,
    caption: 'You’re looking at the star Wolf-Rayet 124 the way the Webb telescope saw it in 2022. It’s about 30 times the Sun’s mass and it’s throwing off its outer layers, which is what a star like this does not long before it blows up. It’s a flat picture, set where the star is.' },
  { id: '47-tucanae', label: '47 Tucanae', at: { picture: '47-tucanae' }, range: 12,
    caption: 'You’re looking at the middle of 47 Tucanae the way the Hubble telescope saw it. It’s a ball of about a million stars, some of the oldest in the Milky Way, and it’s the cluster that shows beside the Small Magellanic Cloud in that picture. It’s a flat picture, set where the cluster is.' },
  { id: 'thors-helmet', label: 'Thor’s Helmet', at: { picture: 'thors-helmet' }, range: 20,
    caption: 'You’re looking at the Thor’s Helmet Nebula the way the Very Large Telescope in Chile saw it in 2012. The bubble is blown by the wind from a massive star in its middle, one that’s near the end of its life. It’s a flat picture, set where the nebula is.' },
  { id: 'sh2-284', label: 'Sh2-284', at: { picture: 'sh2-284' }, range: 120,
    caption: 'You’re looking at the nebula Sh2-284 the way the VLT Survey Telescope in Chile saw it. The bright part is about 150 light-years across. The cluster of young stars at its middle is blowing the gas outward and carving pillars along its edges. It’s a flat picture, set where the nebula is.' },
  { id: 'ag-carinae', label: 'AG Carinae', at: { picture: 'ag-carinae' }, range: 2,
    caption: 'You’re looking at the star AG Carinae the way the Hubble telescope saw it for its 31st birthday. It’s one of the brightest stars in our galaxy, and the shell of gas and dust it threw off is about five light-years wide, a little more than the distance from the Sun to Alpha Centauri. It’s a flat picture, set where the star is.' },
  { id: 'omega-centauri', label: 'Omega Centauri', at: { picture: 'omega-centauri' }, range: 40,
    caption: 'You’re looking at the middle of Omega Centauri the way the Hubble telescope saw it. It’s a ball of about 10 million stars, the biggest cluster of its kind in the Milky Way, and from the southern half of the world you can see it without a telescope. It’s a flat picture, set where the cluster is.' },
  { id: 'westerlund-2', label: 'Westerlund 2', at: { picture: 'westerlund-2' }, range: 40,
    caption: 'You’re looking at the star cluster Westerlund 2 the way the Hubble telescope saw it, in the picture chosen for Hubble’s 25th birthday in 2015. About 3,000 stars, only 2 million years old, are lighting up the cloud they were born in. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-3603', label: 'NGC 3603', at: { picture: 'ngc-3603' }, range: 20,
    caption: 'You’re looking at the star cluster NGC 3603 the way the Hubble telescope saw it. Thousands of hot young stars are packed into its middle, and their light and wind have blown a hollow in the cloud around them. It’s a flat picture, set where the cluster is.' },
  { id: 'v838-monocerotis', label: 'V838 Monocerotis', at: { picture: 'v838-monocerotis' }, range: 15,
    caption: 'You’re looking at the star V838 Monocerotis the way the Hubble telescope saw it in 2004. In 2002 it flared up to 600,000 times the Sun’s brightness, and what you see is that flash still spreading out, lighting up the dust around the star. It’s a flat picture, set where the star is.' },
  { id: 'm107', label: 'M107', at: { picture: 'm107' }, range: 80,
    caption: 'You’re looking at the star cluster M107 the way a telescope at the European Southern Observatory in Chile saw it. It’s a ball of thousands of old stars, about 80 light-years across. It’s a flat picture, set where the cluster is.' },
  { id: 'm13', label: 'M13', at: { picture: 'm13' }, range: 20,
    caption: 'You’re looking at the middle of the star cluster M13 the way the Hubble telescope saw it. It’s a ball of several hundred thousand stars, nearly as old as the universe, and in 1974 astronomers beamed a radio message toward it from Arecibo. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-6362', label: 'NGC 6362', at: { picture: 'ngc-6362' }, range: 80,
    caption: 'You’re looking at the star cluster NGC 6362 the way a telescope at the European Southern Observatory in Chile saw it. It’s a ball of ancient stars. A few of them look oddly young and blue: they’re thought to be stars that merged with a neighbor or stole its gas. It’s a flat picture, set where the cluster is.' },
  { id: 'milky-way-core', label: 'Milky Way core', at: { picture: 'milky-way-core' }, range: 1100,
    caption: 'You’re looking at the heart of the Milky Way the way NASA’s new Roman telescope saw it, with 300 million stars in one picture. Drag to swing around it and you’ll see every star in this map far behind it. It’s a flat picture, set where the core is.' },
  { id: 'm92', label: 'M92', at: { picture: 'm92' }, range: 20,
    caption: 'You’re looking at the star cluster M92 the way the Hubble telescope saw it. It’s one of the brightest globular clusters in the Milky Way, with about 330,000 stars packed tight. On a dark night you can just see it without a telescope. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-6440', label: 'NGC 6440', at: { picture: 'ngc-6440' }, range: 10,
    caption: 'You’re looking at the star cluster NGC 6440 the way the Webb telescope saw it in infrared light. It’s a tightly packed ball of old stars in the crowded middle of the Milky Way, and it holds several pulsars, the spinning cores of dead stars. It’s a flat picture, set where the cluster is.' },
  { id: 'm80', label: 'M80', at: { picture: 'm80' }, range: 20,
    caption: 'You’re looking at the star cluster M80 the way the Hubble telescope saw it. It’s one of the most tightly packed clusters in the Milky Way: hundreds of thousands of old stars, held together by their own gravity. It’s a flat picture, set where the cluster is.' },
  { id: 'm15', label: 'M15', at: { picture: 'm15' }, range: 20,
    caption: 'You’re looking at the star cluster M15 the way the Hubble telescope saw it. It’s one of the most tightly packed clusters known, about 12 billion years old, and its stars crowd in toward a middle that may hold a black hole. It’s a flat picture, set where the cluster is.' },
  { id: 'm79', label: 'M79', at: { picture: 'm79' }, range: 40,
    caption: 'You’re looking at the star cluster M79 the way the Hubble telescope saw it. It holds about 150,000 stars in a ball roughly 120 light-years across, and it’s 11.7 billion years old. It’s a flat picture, set where the cluster is.' },
  { id: 'tarantula-nebula', label: 'Tarantula Nebula', at: { picture: 'tarantula-nebula' }, range: 300,
    caption: 'You’re looking at the Tarantula Nebula the way the Webb telescope saw it in 2022. It isn’t in our galaxy: it’s in the Large Magellanic Cloud, the galaxy next door, and it’s the biggest and brightest cloud of newborn stars anywhere near us. It’s a flat picture, set where the nebula is.' },
  { id: 'n159', label: 'N159', at: { picture: 'n159' }, range: 150,
    caption: 'You’re looking at the nebula N159 the way the Webb telescope saw it in infrared light. It’s in the Large Magellanic Cloud, and this stretch of it is about 230 light-years across. The hot, massive stars forming inside it make the gas around them glow. It’s a flat picture, set where the nebula is.' },
  { id: 'cosmic-reef', label: 'Cosmic Reef', at: { picture: 'cosmic-reef' }, range: 600,
    caption: 'You’re looking at two nebulae in the Large Magellanic Cloud the way the Hubble telescope saw them, in the picture chosen for its 30th birthday in 2020. The red one is lit by a cluster of stars each ten or more times the Sun’s mass. The blue one was blown by a single giant star. It’s a flat picture, set where the nebulae are.' },
  { id: 'ngc-2035', label: 'NGC 2035', at: { picture: 'ngc-2035' }, range: 300,
    caption: 'You’re looking at the nebula NGC 2035 the way the Very Large Telescope in Chile saw it. It’s in the Large Magellanic Cloud, and it shows both ends of a star’s life: clouds lit by newborn stars, beside the wispy wreck of one that blew up. It’s a flat picture, set where the nebula is.' },
  { id: 'n44', label: 'N44', at: { picture: 'n44' }, range: 1500,
    caption: 'You’re looking at the nebula N44 the way a telescope at the European Southern Observatory in Chile saw it. It’s in the Large Magellanic Cloud, about 1,000 light-years across, and the hollow at its heart was blown by the winds and explosions of massive stars. It’s a flat picture, set where the nebula is.' },
  { id: 'n49', label: 'N49', at: { picture: 'n49' }, range: 100,
    caption: 'You’re looking at the nebula N49 the way the Hubble telescope saw it. It’s in the Large Magellanic Cloud, and it’s the wreck of a massive star that blew up thousands of years ago. The glowing threads are sheets of what the star threw out. It’s a flat picture, set where the nebula is.' },
  { id: 'n55', label: 'N55', at: { picture: 'n55' }, range: 300,
    caption: 'You’re looking at the nebula N55 the way the Very Large Telescope in Chile saw it. It’s in the Large Magellanic Cloud, inside a giant bubble that earlier stars blew. The blue stars lighting it are only a few million years old, and some of them will blow up and scatter it. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-2074', label: 'NGC 2074', at: { picture: 'ngc-2074' }, range: 100,
    caption: 'You’re looking at part of the nebula NGC 2074 the way the Hubble telescope saw it on its 100,000th trip around the Earth. It’s in the Large Magellanic Cloud, near the Tarantula Nebula. New stars are forming here, and their light is wearing away the dark pillars of dust. It’s a flat picture, set where the nebula is.' },
  { id: 'snr-0509', label: 'SNR 0509', at: { picture: 'snr-0509' }, range: 20,
    caption: 'You’re looking at the bubble SNR 0509 the way the Hubble telescope saw it. It’s in the Large Magellanic Cloud, and it’s the blast wave of a star that blew up. The bubble is 23 light-years across and still growing at more than 11 million miles an hour. It’s a flat picture, set where the bubble is.' },
  { id: 'sn-1987a', label: 'SN 1987A', at: { picture: 'sn-1987a' }, range: 40,
    caption: 'You’re looking at the wreck of Supernova 1987A the way the Hubble telescope saw it in 2017. It’s in the Large Magellanic Cloud, and when its light reached Earth in 1987 it was the nearest supernova seen in almost 400 years. It’s the small bright ring at the middle, among red clouds of hydrogen. It’s a flat picture, set where the wreck is.' },
  { id: 'ngc-1850', label: 'NGC 1850', at: { picture: 'ngc-1850' }, range: 40,
    caption: 'You’re looking at the star cluster NGC 1850 the way the Hubble telescope saw it. It’s in the Large Magellanic Cloud, and it’s two clusters in one: a big one in the middle and a smaller, younger one of hot blue stars beside it. The blue threads are gas left by stars that blew up. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-2100', label: 'NGC 2100', at: { picture: 'ngc-2100' }, range: 200,
    caption: 'You’re looking at the star cluster NGC 2100 the way a telescope at the European Southern Observatory in Chile saw it. It’s in the Large Magellanic Cloud, beside the Tarantula Nebula, and the colored wisps around it are the nebula’s outer edge. It’s a flat picture, set where the cluster is.' },
  { id: 'n11', label: 'N11', at: { picture: 'n11' }, range: 300,
    caption: 'You’re looking at part of the nebula N11 the way the Hubble telescope saw it. It’s in the Large Magellanic Cloud, and it’s one of the busiest places for making new stars anywhere near us. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-602', label: 'NGC 602', at: { picture: 'ngc-602' }, range: 200,
    caption: 'You’re looking at the star cluster NGC 602 the way the Hubble telescope saw it. It’s out on the edge of the Small Magellanic Cloud, and its young stars have hollowed out the cloud they were born in. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-371', label: 'NGC 371', at: { picture: 'ngc-371' }, range: 250,
    caption: 'You’re looking at the nebula NGC 371 the way the Very Large Telescope in Chile saw it. It’s in the Small Magellanic Cloud. A cluster of stars formed here, and the red shell is the hydrogen left over, lit by those same stars. It’s a flat picture, set where the nebula is.' },
  { id: 'ngc-290', label: 'NGC 290', at: { picture: 'ngc-290' }, range: 40,
    caption: 'You’re looking at the star cluster NGC 290 the way the Hubble telescope saw it. It’s in the Small Magellanic Cloud, about 65 light-years across, and its stars all formed together from one cloud. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-346', label: 'NGC 346', at: { picture: 'ngc-346' }, range: 400,
    caption: 'You’re looking at the star cluster NGC 346 the way the Webb telescope saw it. It’s the brightest place where stars are forming in the Small Magellanic Cloud, and the pink ribbons are gas and dust still falling in to make more. It’s a flat picture, set where the cluster is.' },
  { id: 'ngc-604', label: 'NGC 604', at: { picture: 'ngc-604' }, range: 500,
    caption: 'You’re looking at NGC 604 the way the Webb telescope saw it. It isn’t in our galaxy: it’s a cloud in the Triangulum Galaxy where more than 200 of the hottest, heaviest kind of star are forming at once. It’s a flat picture, set where the cloud is.' },
  // Galaxies (src/cosmos-data.js; names as in galaxies.json), nearest first.  Ranges in parsecs, like the rest.
  // Some are a telescope picture hung on the galaxy's dot; the clusters are a place among the dots.
  { id: 'large-magellanic-cloud', label: 'Large Magellanic Cloud', at: { picture: 'large-magellanic-cloud' }, range: 3000,
    caption: 'You’re looking at the middle of the Large Magellanic Cloud the way NASA’s new Roman telescope saw it in November 2026. It’s a small galaxy next door to ours, and nearly every dot in the picture is one of its stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'small-magellanic-cloud', label: 'Small Magellanic Cloud', at: { picture: 'small-magellanic-cloud' }, range: 1.5e4,
    caption: 'You’re looking at the Small Magellanic Cloud the way the VISTA telescope in Chile saw it in infrared light. It’s one of the Milky Way’s small neighbor galaxies, and from the southern half of the world you can see it without a telescope. The tight ball of stars beside it is 47 Tucanae, a cluster in our own galaxy that happens to be in front. It’s a flat picture, set where the galaxy is.' },
  { id: 'barnards-galaxy', label: 'Barnard’s Galaxy', at: { picture: 'barnards-galaxy' }, range: 1e4,
    caption: 'You’re looking at Barnard’s Galaxy the way a telescope at the European Southern Observatory in Chile saw it. It’s a small, shapeless galaxy in our neighborhood, about a tenth the size of the Milky Way, and the pink bubbles are clouds where stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'andromeda', label: 'Andromeda Galaxy', at: { picture: 'andromeda' }, range: 6e4,
    caption: 'You’re looking at the Andromeda Galaxy the way the Hubble telescope saw it, in a picture that took more than 10 years to make. It’s the nearest big galaxy to ours, and on a dark night it’s the farthest thing you can see with your own eyes. It’s a flat picture, set where the galaxy is.' },
  { id: 'triangulum-galaxy', label: 'Triangulum Galaxy', at: { picture: 'triangulum-galaxy' }, range: 2e4,
    caption: 'You’re looking at the middle of the Triangulum Galaxy the way the Hubble telescope saw it, in about 54 pictures stitched into one. It’s the third big galaxy in our neighborhood, after Andromeda and the Milky Way. It’s a flat picture, set where the galaxy is.' },
  { id: 'wlm', label: 'WLM', at: { picture: 'wlm' }, range: 2e4,
    caption: 'You’re looking at the galaxy WLM the way the VLT Survey Telescope in Chile saw it. It’s a small, lonely dwarf on the edge of our group of galaxies, so far from the others that it may never have met one. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-300', label: 'NGC 300', at: { picture: 'ngc-300' }, range: 6e4,
    caption: 'You’re looking at the galaxy NGC 300 the way a telescope at the European Southern Observatory in Chile saw it. It’s a spiral a lot like the Triangulum Galaxy, and close enough that telescopes can pick out its single stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-55', label: 'NGC 55', at: { picture: 'ngc-55' }, range: 6e4,
    caption: 'You’re looking at the galaxy NGC 55 the way a telescope at the European Southern Observatory in Chile saw it. We see it edge-on, and it’s a lot like what the Large Magellanic Cloud would look like from the side. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4214', label: 'NGC 4214', at: { picture: 'ngc-4214' }, range: 1e4,
    caption: 'You’re looking at the middle of the galaxy NGC 4214 the way the Hubble telescope saw it. It’s a dwarf galaxy, much smaller than ours, in the middle of a burst of star-making: the bright knots are clusters only a few million years old. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2403', label: 'NGC 2403', at: { picture: 'ngc-2403' }, range: 2e4,
    caption: 'You’re looking at part of the galaxy NGC 2403 the way the Hubble telescope saw it in 2004. One of the two bright stars in it is a supernova, a star that had just blown up when the picture was taken. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-247', label: 'NGC 247', at: { picture: 'ngc-247' }, range: 8e4,
    caption: 'You’re looking at the galaxy NGC 247 the way a telescope at the European Southern Observatory in Chile saw it. It’s a spiral tipped well over toward us, and one of the nearest to the Milky Way in the southern sky. It’s a flat picture, set where the galaxy is.' },
  { id: 'cigar-galaxy', label: 'Cigar Galaxy', at: { picture: 'cigar-galaxy' }, range: 3e4,
    caption: 'You’re looking at the Cigar Galaxy, M82, the way the Hubble telescope saw it. It’s making new stars ten times faster than the Milky Way does, and the red plumes are gas they’ve blown out of its middle. It’s a flat picture, set where the galaxy is.' },
  { id: 'sculptor-galaxy', label: 'Sculptor Galaxy', at: { picture: 'sculptor-galaxy' }, range: 6e4,
    caption: 'You’re looking at the Sculptor Galaxy the way the VLT Survey Telescope in Chile saw it. It’s a spiral like ours, seen nearly edge-on, and it’s making new stars so fast that astronomers call it a starburst galaxy. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7793', label: 'NGC 7793', at: { picture: 'ngc-7793' }, range: 5e4,
    caption: 'You’re looking at the galaxy NGC 7793 the way a telescope at the European Southern Observatory in Chile saw it. It’s a small spiral whose arms are broken into patches, with pink clouds where stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'm81', label: 'M81', at: { picture: 'm81' }, range: 4e4,
    caption: 'You’re looking at the galaxy M81 the way the Hubble telescope saw it. Its spiral arms wind all the way in to the middle, and Hubble’s view is sharp enough to pick out single stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'centaurus-a', label: 'Centaurus A', at: { picture: 'centaurus-a' }, range: 1e4,
    caption: 'You’re looking at a close-up of the galaxy Centaurus A the way the Hubble telescope saw it in 2011. That dark band is a lane of dust across the galaxy’s middle, and new stars are forming inside it. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4945', label: 'NGC 4945', at: { picture: 'ngc-4945' }, range: 8e4,
    caption: 'You’re looking at the galaxy NGC 4945 the way a telescope at the European Southern Observatory in Chile saw it. It’s a spiral much like ours, seen edge-on, with a giant black hole feeding at its middle. It’s a flat picture, set where the galaxy is.' },
  { id: 'm83', label: 'M83', at: { picture: 'm83' }, range: 3e4,
    caption: 'You’re looking at the galaxy M83, also called the Southern Pinwheel, the way the Hubble telescope saw it. It’s one of the nearest spiral galaxies with a bar of stars across its middle, like the Milky Way has. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1313', label: 'NGC 1313', at: { picture: 'ngc-1313' }, range: 4e4,
    caption: 'You’re looking at the galaxy NGC 1313 the way the Very Large Telescope in Chile saw it. It’s a lopsided spiral making stars at a furious rate, and nobody is sure why: it has no neighbor near enough to have stirred it up. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4449', label: 'NGC 4449', at: { picture: 'ngc-4449' }, range: 3e4,
    caption: 'You’re looking at the galaxy NGC 4449 the way the Hubble telescope saw it. It’s a dwarf galaxy about the size of the Large Magellanic Cloud, and new stars are forming all across it at once. It’s a flat picture, set where the galaxy is.' },
  { id: 'black-eye-galaxy', label: 'Black Eye Galaxy', at: { picture: 'black-eye-galaxy' }, range: 20000,
    caption: 'You’re looking at the middle of the Black Eye Galaxy, M64, the way the Hubble telescope saw it. The dark band of dust in front of its bright core gives it the name. It’s what’s left after two galaxies collided and merged. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1705', label: 'NGC 1705', at: { picture: 'ngc-1705' }, range: 10000,
    caption: 'You’re looking at the galaxy NGC 1705 the way the Hubble telescope saw it. It’s a small, shapeless galaxy that has just been through a burst of star-making. Galaxies like it hold little but hydrogen and helium, so they’re thought to resemble the first galaxies there ever were. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4618', label: 'NGC 4618', at: { picture: 'ngc-4618' }, range: 20000,
    caption: 'You’re looking at the galaxy NGC 4618 the way the Hubble telescope saw it. It’s unusual among spirals: it has only one arm. It’s about a third as wide as the Milky Way, and the pull of a neighbor may be what shaped it. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3621', label: 'NGC 3621', at: { picture: 'ngc-3621' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 3621 the way a telescope at the European Southern Observatory in Chile saw it. It’s a spiral with no bulge of old stars in its middle, which suggests it has never run into another galaxy. It’s a flat picture, set where the galaxy is.' },
  { id: 'pinwheel-galaxy', label: 'Pinwheel Galaxy', at: { picture: 'pinwheel-galaxy' }, range: 5e4,
    caption: 'You’re looking at the Pinwheel Galaxy the way the Hubble telescope saw it in 2006, in the biggest picture of a spiral galaxy it had ever taken. We see it face-on, which is why its spiral arms look like a pinwheel. It’s a flat picture, set where the galaxy is.' },
  { id: 'm106', label: 'M106', at: { picture: 'm106' }, range: 4e4,
    caption: 'You’re looking at the galaxy M106 the way the Hubble telescope saw it. Those red streamers that don’t follow the spiral are glowing gas, stirred up by the giant black hole in the galaxy’s middle. It’s a flat picture, set where the galaxy is.' },
  { id: 'whirlpool-galaxy', label: 'Whirlpool Galaxy', at: { picture: 'whirlpool-galaxy' }, range: 4e4,
    caption: 'You’re looking at the Whirlpool Galaxy the way the Hubble telescope saw it in 2005. The small galaxy at the tip of its arm has been drifting past it for hundreds of millions of years. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2787', label: 'NGC 2787', at: { picture: 'ngc-2787' }, range: 5000,
    caption: 'You’re looking at the middle of the galaxy NGC 2787 the way the Hubble telescope saw it. Tightly wound rings of dark dust circle its bright core, like the grooves on a record. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7090', label: 'NGC 7090', at: { picture: 'ngc-7090' }, range: 40000,
    caption: 'You’re looking at the galaxy NGC 7090 the way the Hubble telescope saw it. We see it edge-on. The pink patches are clouds of hydrogen where stars are forming, and the dark streaks are dust in front of the galaxy’s light. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2500', label: 'NGC 2500', at: { picture: 'ngc-2500' }, range: 20000,
    caption: 'You’re looking at the galaxy NGC 2500 the way the Hubble telescope saw it. It’s a barred spiral, like the Milky Way, and it’s still making stars, though unevenly: one half has many more star-forming clouds than the other. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2683', label: 'NGC 2683', at: { picture: 'ngc-2683' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 2683, nicknamed the UFO Galaxy, the way the Hubble telescope saw it. It’s a spiral seen almost edge-on, which gives it the shape of a flying saucer from an old movie. It’s a flat picture, set where the galaxy is.' },
  { id: 'm66', label: 'M66', at: { picture: 'm66' }, range: 4e4,
    caption: 'You’re looking at the middle of the galaxy M66 the way the Hubble telescope saw it. Its arms are lopsided because two neighbor galaxies have been pulling on it. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2903', label: 'NGC 2903', at: { picture: 'ngc-2903' }, range: 4e4,
    caption: 'You’re looking at the middle of the galaxy NGC 2903 the way the Hubble telescope saw it. It’s a spiral with a bar across its middle, like the Milky Way, and a ring of new stars is forming around its core. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-6744', label: 'NGC 6744', at: { picture: 'ngc-6744' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy NGC 6744 the way the Hubble telescope saw it. Of all the galaxies near us it’s one of the most like the Milky Way, only bigger. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3628', label: 'NGC 3628', at: { picture: 'ngc-3628' }, range: 60000,
    caption: 'You’re looking at the middle of the galaxy NGC 3628 the way the Very Large Telescope in Chile saw it. It’s a spiral seen exactly edge-on, so a band of dust hides its arms. The pull of its two neighbors, M65 and M66, has bent the band out of shape. It’s a flat picture, set where the galaxy is.' },
  { id: 'm96', label: 'M96', at: { picture: 'm96' }, range: 5e4,
    caption: 'You’re looking at the galaxy M96 the way the Hubble telescope saw it. It’s about the size of the Milky Way but lopsided: its core is off-center and its arms are uneven, probably from the pull of its neighbors. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1792', label: 'NGC 1792', at: { picture: 'ngc-1792' }, range: 60000,
    caption: 'You’re looking at the galaxy NGC 1792 the way the Very Large Telescope in Chile saw it. It’s a spiral that’s making new stars fast, and its patchy look comes from dust scattered all through its disc. It’s a flat picture, set where the galaxy is.' },
  { id: 'm95', label: 'M95', at: { picture: 'm95' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy M95 the way the Webb telescope saw it in infrared light. It’s a spiral with a bar across its middle, and the bright ring around the core is where its new stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1512', label: 'NGC 1512', at: { picture: 'ngc-1512' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy NGC 1512 the way the Webb telescope saw it in infrared light. It’s a spiral with a bar across its middle, and the orange is dust lit up from inside by new stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1433', label: 'NGC 1433', at: { picture: 'ngc-1433' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy NGC 1433 the way the Webb telescope saw it in infrared light. The orange is glowing dust, and it traces a tight ring around the core where new stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3511', label: 'NGC 3511', at: { picture: 'ngc-3511' }, range: 30000,
    caption: 'You’re looking at the middle of the galaxy NGC 3511 the way the Hubble telescope saw it. It’s a spiral tilted about 70 degrees to us, partway between face-on and edge-on. The pink spots are clouds of gas lit by newborn stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'needle-galaxy', label: 'Needle Galaxy', at: { picture: 'needle-galaxy' }, range: 6e4,
    caption: 'You’re looking at the middle of the Needle Galaxy, NGC 4565, the way the Very Large Telescope in Chile saw it. It’s a spiral like ours seen exactly edge-on, so its dust shows as a dark line down the middle. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2283', label: 'NGC 2283', at: { picture: 'ngc-2283' }, range: 30000,
    caption: 'You’re looking at the galaxy NGC 2283 the way the Webb telescope saw it in infrared light. It’s a spiral with loosely wound arms, and the red-orange threads are clouds of gas and dust lit by the young stars inside them. It’s a flat picture, set where the galaxy is.' },
  { id: 'sombrero-galaxy', label: 'Sombrero Galaxy', at: { picture: 'sombrero-galaxy' }, range: 7e4,
    caption: 'You’re looking at the Sombrero Galaxy the way the Hubble telescope saw it. We see it almost edge-on, so the ring of dust around its rim shows as a dark band across the middle. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4051', label: 'NGC 4051', at: { picture: 'ngc-4051' }, range: 40000,
    caption: 'You’re looking at the middle of the galaxy NGC 4051 the way the Hubble telescope saw it. Three of its stars have been seen to explode, in 1983, 2003 and 2010. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5248', label: 'NGC 5248', at: { picture: 'ngc-5248' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 5248 the way the Hubble telescope saw it. It’s a spiral with two strong arms that sweep from near its core right out through its disc. The pink spots along them are clouds lit by newborn stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7331', label: 'NGC 7331', at: { picture: 'ngc-7331' }, range: 40000,
    caption: 'You’re looking at the middle of the galaxy NGC 7331 the way the Hubble telescope saw it. It’s about the size and shape of the Milky Way, so it’s often called our galaxy’s twin. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2841', label: 'NGC 2841', at: { picture: 'ngc-2841' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy NGC 2841 the way the Hubble telescope saw it. Its arms aren’t two clean spirals: they’re hundreds of short, patchy pieces wound tightly around a bright core. It’s a flat picture, set where the galaxy is.' },
  { id: 'm99', label: 'M99', at: { picture: 'm99' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy M99 the way the Webb telescope saw it in infrared light. It’s one of the spirals of the Virgo Cluster, and the orange lanes are dust lit up by the young stars inside them. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4522', label: 'NGC 4522', at: { picture: 'ngc-4522' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4522 the way the Hubble telescope saw it. It’s racing through the Virgo Cluster at more than 6 million miles an hour, and the thin gas between the cluster’s galaxies is stripping its own gas away as it goes. It’s a flat picture, set where the galaxy is.' },
  { id: 'm60', label: 'M60', at: { picture: 'm60' }, range: 1e5,
    caption: 'You’re looking at the galaxies M60 and NGC 4647 the way the Hubble telescope saw them. M60 is the giant ball of old stars in the middle, and NGC 4647 is the small spiral beside it. They overlap in our sky, and they may be just starting to pull on each other. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-4402', label: 'NGC 4402', at: { picture: 'ngc-4402' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4402 the way the Hubble telescope saw it. It’s falling into the Virgo Cluster, and the pressure of the cluster’s thin hot gas is bending its disc of dust into a bow and blowing its gas away. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4394', label: 'NGC 4394', at: { picture: 'ngc-4394' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4394 the way the Hubble telescope saw it. It’s a textbook barred spiral: a bar of stars cuts across its middle, and a bright arm starts from each end of the bar. It’s a flat picture, set where the galaxy is.' },
  { id: 'virgo-cluster', label: 'Virgo Cluster', at: { galaxy: 'Virgo Cluster' }, range: 7e6,
    caption: 'You’re at the Virgo Cluster, the nearest big cluster of galaxies. More than a thousand galaxies are packed in here, and their pull tugs on ours.' },
  { id: 'ngc-4302', label: 'NGC 4302', at: { picture: 'ngc-4302' }, range: 80000,
    caption: 'You’re looking at the galaxies NGC 4302 and NGC 4298 the way the Hubble telescope saw them for its 27th birthday. Both are spirals about the same distance from us. We see one edge-on and the other nearly face-on. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-3810', label: 'NGC 3810', at: { picture: 'ngc-3810' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 3810 the way the Hubble telescope saw it. Its bright middle is making many new stars, and Hubble can pick out single stars in the dusty arms around it. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4689', label: 'NGC 4689', at: { picture: 'ngc-4689' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4689 the way the Hubble telescope saw it. It’s a spiral in Coma Berenices, the only constellation named for a real person from history: Queen Berenice of Egypt, and her hair. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4388', label: 'NGC 4388', at: { picture: 'ngc-4388' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4388 the way the Hubble telescope saw it. Life in the Virgo Cluster is changing it: its outskirts have gone smooth like an elliptical galaxy’s, while its middle still has the dust lanes and arms of a spiral. It’s a flat picture, set where the galaxy is.' },
  { id: 'the-eyes', label: 'The Eyes', at: { picture: 'the-eyes' }, range: 1e5,
    caption: 'You’re looking at a pair of galaxies called The Eyes the way the Very Large Telescope in Chile saw them. The bigger one, NGC 4438, used to be a spiral until collisions pulled it out of shape. The two are about 100,000 light-years apart. It’s a flat picture, set where the galaxies are.' },
  { id: 'm100', label: 'M100', at: { picture: 'm100' }, range: 5e4,
    caption: 'You’re looking at the middle of the galaxy M100 the way the Hubble telescope saw it in 2018. It’s one of the big spirals of the Virgo Cluster, and one of the first things Hubble photographed after its blurry mirror was fixed in 1993. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4571', label: 'NGC 4571', at: { picture: 'ngc-4571' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4571 the way the Hubble telescope saw it. It’s one of more than a thousand galaxies in the Virgo Cluster, which is part of a still bigger group that includes the Milky Way. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4526', label: 'NGC 4526', at: { picture: 'ngc-4526' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4526 the way the Hubble telescope saw it. It’s in the Virgo Cluster, and the black hole at its middle has the mass of 450 million Suns. Two of its stars have been seen to explode, in 1969 and 1994. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5866', label: 'NGC 5866', at: { picture: 'ngc-5866' }, range: 60000,
    caption: 'You’re looking at the galaxy NGC 5866 the way the Hubble telescope saw it. We see its disc almost exactly edge-on, so its dust shows as a sharp dark line that cuts the galaxy in two. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5907', label: 'NGC 5907', at: { picture: 'ngc-5907' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 5907, the Knife Edge Galaxy, the way the Hubble telescope saw it. It’s a spiral like the Milky Way, but we see it edge-on, like the rim of a plate, so its arms don’t show. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4753', label: 'NGC 4753', at: { picture: 'ngc-4753' }, range: 30000,
    caption: 'You’re looking at the middle of the galaxy NGC 4753 the way the Hubble telescope saw it. The tangled lanes of dust around its core are thought to be what’s left of a small galaxy it swallowed about 1.3 billion years ago. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1566', label: 'NGC 1566', at: { picture: 'ngc-1566' }, range: 6e4,
    caption: 'You’re looking at the galaxy NGC 1566 the way the Hubble telescope saw it. Its two arms wind out from a small, very bright middle, where gas is falling into a giant black hole. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4535', label: 'NGC 4535', at: { picture: 'ngc-4535' }, range: 50000,
    caption: 'You’re looking at the middle of the galaxy NGC 4535 the way the Webb telescope saw it in infrared light. It’s a spiral with a bar across its middle, and the orange is dust that traces the bar and the two arms winding out from its ends. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1672', label: 'NGC 1672', at: { picture: 'ngc-1672' }, range: 6e4,
    caption: 'You’re looking at the galaxy NGC 1672 the way the Hubble telescope saw it. It has a bar of stars across its middle, and the pink clouds strung along its arms are where new stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'fornax-cluster', label: 'Fornax Cluster', at: { galaxy: 'Fornax Cluster' }, range: 5e6,
    caption: 'You’re at the Fornax Cluster, a smaller knot of galaxies. Its brightest member, Fornax A, is the next stop on the list, in one of the Roman telescope’s first pictures.' },
  { id: 'fornax-a', label: 'Fornax A', at: { picture: 'fornax-a' }, range: 6e5,
    caption: 'You’re looking at the galaxy Fornax A the way NASA’s new Roman telescope saw it in November 2026. Those faint shells of stars around it are left over from the smaller galaxies it has merged with. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1232', label: 'NGC 1232', at: { picture: 'ngc-1232' }, range: 1.5e5,
    caption: 'You’re looking at the galaxy NGC 1232 the way the Very Large Telescope in Chile saw it in 1998. We see it face-on, with all its arms laid out, and it’s about twice as wide as the Milky Way. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3981', label: 'NGC 3981', at: { picture: 'ngc-3981' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 3981 the way the Very Large Telescope in Chile saw it. It’s a spiral tilted toward us, so you can see right into its bright middle, where there’s a giant black hole. It’s in the same group of galaxies as the Antennae. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5921', label: 'NGC 5921', at: { picture: 'ngc-5921' }, range: 30000,
    caption: 'You’re looking at the middle of the galaxy NGC 5921 the way the Hubble telescope saw it. Like the Milky Way, it’s a spiral with a bar of stars across its middle. About half of all spirals have one. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5584', label: 'NGC 5584', at: { picture: 'ngc-5584' }, range: 60000,
    caption: 'You’re looking at the galaxy NGC 5584 the way the Hubble telescope saw it. Hubble can pick out single stars in it. Astronomers timed the ones that pulse to work out how far away it is, and from that, how fast the universe is expanding. It’s a flat picture, set where the galaxy is.' },
  { id: 'antennae-galaxies', label: 'Antennae Galaxies', at: { picture: 'antennae-galaxies' }, range: 5e4,
    caption: 'You’re looking at the Antennae Galaxies the way the Hubble telescope saw them. They’re two spiral galaxies that have been colliding for a few hundred million years, and the crash is setting off bursts of new stars. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-4639', label: 'NGC 4639', at: { picture: 'ngc-4639' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 4639 the way the Hubble telescope saw it. It’s a spiral with a bar through its bright core. Each of the bright spots in its arms is a cloud several hundred light-years across, full of new stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2775', label: 'NGC 2775', at: { picture: 'ngc-2775' }, range: 60000,
    caption: 'You’re looking at the galaxy NGC 2775 the way the Hubble telescope saw it. Its arms are feathery tufts, not clean spirals, which is a sign that its star-making has been quiet for a long time. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3169', label: 'NGC 3169', at: { picture: 'ngc-3169' }, range: 4e5,
    caption: 'You’re looking at the galaxies NGC 3169 and NGC 3166 the way a telescope at the European Southern Observatory in Chile saw them. They’re only about 50,000 light-years apart, half the width of the Milky Way, and each one’s pull has bent the other out of shape. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-2566', label: 'NGC 2566', at: { picture: 'ngc-2566' }, range: 50000,
    caption: 'You’re looking at the galaxy NGC 2566 the way the Webb telescope saw it in infrared light. It’s a spiral with a long bar across its middle, and the red is gas and dust along the bar and the arms, where its new stars are forming. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5806', label: 'NGC 5806', at: { picture: 'ngc-5806' }, range: 80000,
    caption: 'You’re looking at the galaxy NGC 5806 the way the Hubble telescope saw it. One of its stars blew up in 2004, and the fading glow is still in this picture: a faint yellowish dot in its disc. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7727', label: 'NGC 7727', at: { picture: 'ngc-7727' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 7727 the way the Very Large Telescope in Chile saw it. It’s what’s left of two galaxies that began merging about a billion years ago. Their two giant black holes are still at its middle, 1,600 light-years apart. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-6000', label: 'NGC 6000', at: { picture: 'ngc-6000' }, range: 80000,
    caption: 'You’re looking at the galaxy NGC 6000 the way the Hubble telescope saw it. Its yellow middle is old, cool stars, and its blue outskirts are young, hot ones. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7049', label: 'NGC 7049', at: { picture: 'ngc-7049' }, range: 60000,
    caption: 'You’re looking at the middle of the galaxy NGC 7049 the way the Hubble telescope saw it. A lacy ring of dust circles its core, lit from behind by the millions of stars around it. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-1309', label: 'NGC 1309', at: { picture: 'ngc-1309' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 1309 the way the Hubble telescope saw it. It’s a spiral we see face-on, with blue arms full of young stars around a yellow core of old ones. The small galaxies around it are much farther away. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3583', label: 'NGC 3583', at: { picture: 'ngc-3583' }, range: 80000,
    caption: 'You’re looking at the galaxy NGC 3583 the way the Hubble telescope saw it. It’s a barred spiral with two arms, and two of its white dwarf stars have been seen to explode, in 1975 and 2015. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7714', label: 'NGC 7714', at: { picture: 'ngc-7714' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 7714 the way the Hubble telescope saw it. A smaller galaxy, just out of the frame, passed close by 100 to 200 million years ago. Its pull dragged out the golden loop and the long tails of stars, and set off a burst of new ones. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2336', label: 'NGC 2336', at: { picture: 'ngc-2336' }, range: 2e5,
    caption: 'You’re looking at the galaxy NGC 2336 the way the Hubble telescope saw it. It’s a giant: 200,000 light-years across, about twice the width of the Milky Way. The blue in its arms is young stars, and the redder middle is old ones. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7541', label: 'NGC 7541', at: { picture: 'ngc-7541' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 7541 the way the Hubble telescope saw it. It’s a barred spiral that’s making stars faster than usual, which fits the idea that a bar funnels gas inward and feeds new stars. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-6902', label: 'NGC 6902', at: { picture: 'ngc-6902' }, range: 3e5,
    caption: 'You’re looking at the galaxy NGC 6902 the way one of the SPECULOOS telescopes in Chile saw it. They’re small telescopes built to hunt for planets around nearby stars, and this was the first picture this one took. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-2207', label: 'NGC 2207', at: { picture: 'ngc-2207' }, range: 2e5,
    caption: 'You’re looking at the galaxies NGC 2207 and IC 2163 the way the Hubble telescope saw them. The smaller one, IC 2163, is swinging past the bigger one, and the pull between them has stretched its arms out into long streamers. Someday they’ll merge into one. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-5728', label: 'NGC 5728', at: { picture: 'ngc-5728' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 5728 the way the Hubble telescope saw it. It looks like a calm barred spiral, but the black hole at its middle is feeding, and pouring out energy that this picture doesn’t show. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-4650a', label: 'NGC 4650A', at: { picture: 'ngc-4650a' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 4650A the way the Very Large Telescope in Chile saw it in 1998. It’s two things at once: a flat disc of old stars, and a ring of gas and young stars circling over its poles, left from a collision. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3147', label: 'NGC 3147', at: { picture: 'ngc-3147' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 3147 the way the Hubble telescope saw it. We see this spiral almost face-on, with every arm laid out. Hubble found a thin disc of gas whirling around the black hole at its middle at more than a tenth of the speed of light. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-3256', label: 'NGC 3256', at: { picture: 'ngc-3256' }, range: 1e5,
    caption: 'You’re looking at NGC 3256 the way the Webb telescope saw it. It’s what’s left when two spiral galaxies collide: they ran into each other about 500 million years ago, and the crash set off the burst of new stars glowing red here. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-5468', label: 'NGC 5468', at: { picture: 'ngc-5468' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 5468 the way the Hubble telescope saw it. Five of its stars have been seen to explode since 1999, each bright enough to spot from more than 130 million light-years away. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-976', label: 'NGC 976', at: { picture: 'ngc-976' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 976 the way the Hubble telescope saw it. It looks calm, but one of its stars has blown up as a supernova, and explosions like that are how astronomers measure the distance to galaxies this far away. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7469', label: 'NGC 7469', at: { picture: 'ngc-7469' }, range: 1e5,
    caption: 'You’re looking at the galaxy NGC 7469 the way the Webb telescope saw it. We see it face-on, with a ring of new stars around a giant black hole that’s feeding in its middle. The six-pointed star is the telescope’s doing: anything that bright gets spikes. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7252', label: 'NGC 7252', at: { picture: 'ngc-7252' }, range: 3e5,
    caption: 'You’re looking at the galaxy NGC 7252, nicknamed Atoms for Peace, the way a telescope at the European Southern Observatory in Chile saw it. It’s the wreck of two galaxies that collided hundreds of millions of years ago, and the long streamers are stars the crash flung out. It’s a flat picture, set where the galaxy is.' },
  { id: 'ngc-7038', label: 'NGC 7038', at: { picture: 'ngc-7038' }, range: 2e5,
    caption: 'You’re looking at the galaxy NGC 7038 the way the Hubble telescope saw it. Hubble spent 15 hours on this picture, because the galaxy is one of the stepping stones astronomers use to measure distances across the universe. It’s a flat picture, set where the galaxy is.' },
  { id: 'perseus-cluster', label: 'Perseus Cluster', at: { galaxy: 'Perseus Cluster' }, range: 2.2e7,
    caption: 'You’re at the Perseus Cluster, one of the heaviest things within 300 million light-years. It sits in a long wall of galaxies that runs across this side of the map.' },
  { id: 'arp-220', label: 'Arp 220', at: { picture: 'arp-220' }, range: 1e5,
    caption: 'You’re looking at Arp 220 the way the Webb telescope saw it. It’s two galaxies in the last stage of merging, and it glows with the light of more than a trillion Suns, nearly all of it in infrared. It’s a flat picture, set where the galaxies are.' },
  { id: 'ngc-2623', label: 'NGC 2623', at: { picture: 'ngc-2623' }, range: 2e5,
    caption: 'You’re looking at the galaxy NGC 2623 the way the Hubble telescope saw it. It’s two galaxies near the end of a collision. Their cores have already merged into one, and the two long tails are stars the crash flung out. It’s a flat picture, set where the galaxy is.' },
  { id: 'ic-1623', label: 'IC 1623', at: { picture: 'ic-1623' }, range: 1e5,
    caption: 'You’re looking at IC 1623 the way the Webb telescope saw it. It’s two galaxies plunging into each other, and the collision has set off star-making about twenty times faster than the Milky Way’s. It’s a flat picture, set where the galaxies are.' },
  { id: 'stephans-quintet', label: 'Stephan’s Quintet', at: { picture: 'stephans-quintet' }, range: 3e5,
    caption: 'You’re looking at Stephan’s Quintet the way the Webb telescope saw it in 2022. Four of these galaxies are caught in a slow collision, and they’re the farthest picture in this map. The fifth, the bluish one, is much nearer to us and just happens to line up. It’s a flat picture, set where the four are.' },
];
export const stopById = (id) => STOPS.find((s) => s.id === String(id).toLowerCase()) || null;

// ---- finding a stop by typing ----
// Other names people know a stop by.  The search box at the head of the list matches these as well as
// the label, so "M31" finds Andromeda and "eagle" the Pillars of Creation.
export const AKA = {
  'alpha-centauri': ['Rigil Kentaurus', 'Proxima Centauri'], sirius: ['Dog Star'], pleiades: ['M45', 'Seven Sisters'],
  'l1527': ['protostar'], 'helix-nebula': ['NGC 7293'], 'horsehead-nebula': ['Barnard 33'], 'orion-nebula': ['M42'],
  'veil-nebula': ['Cygnus Loop', 'NGC 6960'], 'cone-nebula': ['NGC 2264'], 'ring-nebula': ['M57'], 'southern-ring-nebula': ['NGC 3132'],
  'cats-eye-nebula': ['NGC 6543'], s106: ['Sharpless 2-106', 'Sh2-106'], 'butterfly-nebula': ['NGC 6302'], 'lagoon-nebula': ['M8'],
  'cats-paw-nebula': ['NGC 6334'], 'trifid-nebula': ['M20'], 'pillars-of-creation': ['Eagle Nebula', 'M16'], 'crab-nebula': ['M1'],
  'carina-nebula': ['NGC 3372', 'Eta Carinae'], 'bubble-nebula': ['NGC 7635'], 'cassiopeia-a': ['Cas A'], 'wolf-rayet-124': ['WR 124'],
  '47-tucanae': ['NGC 104', '47 Tuc'], 'thors-helmet': ['NGC 2359'], 'omega-centauri': ['NGC 5139'], 'v838-monocerotis': ['V838 Mon'],
  'milky-way-core': ['Galactic Center', 'Sagittarius A'], 'tarantula-nebula': ['30 Doradus', 'NGC 2070'],
  'dumbbell-nebula': ['M27'], m78: ['NGC 2068'], 'medusa-nebula': ['Abell 21'], 'cosmic-reef': ['NGC 2014', 'NGC 2020'], 'ngc-602': ['N90'],
  'needle-galaxy': ['NGC 4565'], m100: ['NGC 4321'], 'omega-nebula': ['M17', 'Swan Nebula'], 'monkey-head-nebula': ['NGC 2174'],
  'hh-49-50': ['Herbig-Haro 49/50', 'Cosmic Tornado'], l483: ['Lynds 483'], 'toby-jug-nebula': ['IC 2220'], 'ngc-1514': ['Crystal Ball Nebula'],
  'ngc-6188': ['Fighting Dragons of Ara', 'NGC 6193'], 'ngc-2467': ['Skull and Crossbones Nebula'], wlm: ['Wolf-Lundmark-Melotte'], m95: ['NGC 3351'], m99: ['NGC 4254'], 'ic-1623': ['VV 114'],
  'ngc-6729': ['R Coronae Australis', 'R CrA'], 'ngc-1788': ['Cosmic Bat'], 'gum-15': ['RCW 32'], 'southern-owl-nebula': ['ESO 378-1'], 'sharpless-29': ['Sh2-29', 'NGC 6559'],
  'ngc-2035': ['Dragon’s Head Nebula'], n44: ['LHA 120-N 44'],
  'pencil-nebula': ['NGC 2736', 'Vela supernova remnant'], 'flame-nebula': ['NGC 2024'], 'seagull-nebula': ['IC 2177', 'Sh2-292', 'Gum 1'], 'sh2-284': ['Sharpless 2-284', 'Dolidze 25'],
  'ghost-nebula': ['IC 63', 'Gamma Cassiopeiae'], 'southern-crab-nebula': ['Hen 2-104'], 'hourglass-nebula': ['MyCn 18'], 'pismis-24': ['NGC 6357', 'Lobster Nebula', 'War and Peace Nebula'], 'ag-carinae': ['AG Car'], m80: ['NGC 6093'], n49: ['DEM L 190'],
  'black-eye-galaxy': ['M64', 'NGC 4826', 'Evil Eye Galaxy'], 'ngc-2683': ['UFO Galaxy'], m60: ['NGC 4649', 'NGC 4647', 'Arp 116'], 'ngc-4302': ['NGC 4298'], 'ngc-5866': ['Spindle Galaxy', 'M102'], 'ngc-2623': ['Arp 243'],
  'eso-577-24': ['Abell 36'], m4: ['NGC 6121'], 'rcw-34': ['Gum 19'], n159: ['LHA 120-N 159'], n55: ['LHA 120-N 55'], 'ngc-3169': ['NGC 3166'],
  'egg-nebula': ['CRL 2688'], 'ngc-7027': ['Jewel Bug Nebula'], 'twin-jet-nebula': ['M2-9', 'Minkowski’s Butterfly'], 'ngc-2207': ['IC 2163'], 'ngc-7714': ['Arp 284'],
  'hh-24': ['Herbig-Haro 24'], 'red-rectangle': ['HD 44179'], 'hubbles-variable-nebula': ['NGC 2261', 'R Monocerotis'], 'ant-nebula': ['Menzel 3', 'Mz 3'], m92: ['NGC 6341'], m79: ['NGC 1904'], 'snr-0509': ['SNR B0509-67.5'],
  'little-ghost-nebula': ['NGC 6369'], 'ngc-281': ['Pacman Nebula', 'Bok globules'], m22: ['NGC 6656'], 'sn-1987a': ['Supernova 1987A'], 'ngc-5907': ['Knife Edge Galaxy', 'Splinter Galaxy'], 'ngc-5248': ['Caldwell 45'],
  'dark-wolf-nebula': ['Wolf Nebula'], m107: ['NGC 6171'], 'fleming-1': ['Fg 1'],
  'ngc-1999': ['Cosmic Keyhole'], 'hh-46-47': ['Herbig-Haro 46/47'], 'hh-110': ['Herbig-Haro 110'], n11: ['LHA 120-N 11'],
  'ngc-3628': ['Hamburger Galaxy', 'Leo Triplet'], 'the-eyes': ['NGC 4438', 'NGC 4435', 'Markarian’s Eyes'], 'ngc-4535': ['Lost Galaxy'], 'ngc-7727': ['Arp 222'],
  'hh-211': ['Herbig-Haro 211'], 'jewel-box': ['NGC 4755', 'Kappa Crucis'], 'ngc-7252': ['Atoms for Peace'],
  m13: ['Hercules Globular Cluster', 'NGC 6205'], m15: ['NGC 7078'], 'prawn-nebula': ['IC 4628'], 'running-chicken-nebula': ['IC 2944', 'Lambda Centauri Nebula'], m96: ['NGC 3368'],
  'large-magellanic-cloud': ['LMC'], 'small-magellanic-cloud': ['SMC', 'NGC 292'], 'barnards-galaxy': ['NGC 6822'], andromeda: ['M31', 'NGC 224'],
  'triangulum-galaxy': ['M33', 'NGC 598'], 'cigar-galaxy': ['M82', 'NGC 3034'], 'sculptor-galaxy': ['NGC 253'], m81: ['Bode’s Galaxy', 'NGC 3031'],
  'centaurus-a': ['NGC 5128', 'Cen A'], m83: ['Southern Pinwheel', 'NGC 5236'], 'pinwheel-galaxy': ['M101', 'NGC 5457'], m106: ['NGC 4258'],
  'whirlpool-galaxy': ['M51', 'NGC 5194'], m66: ['NGC 3627', 'Leo Triplet'], 'sombrero-galaxy': ['M104', 'NGC 4594'], 'virgo-cluster': ['M87'],
  'fornax-a': ['NGC 1316'], 'antennae-galaxies': ['NGC 4038', 'NGC 4039'], 'perseus-cluster': ['NGC 1275'], 'stephans-quintet': ['HCG 92', 'NGC 7318'],
};
/** A name as the search compares it: no accents, apostrophes, spaces or case.  "Cat’s Eye Nebula" → "catseyenebula". */
export const foldName = (t) => slug(String(t).replace(/[’'‘`]/g, '')).replace(/-/g, '');
/**
 * How well a name answers what was typed: 0 if the name begins with it, 1 if one of its words does
 * ("ring" in "Southern Ring Nebula"), 2 if it has it somewhere else, −1 if not at all.  Spaces don't
 * count, so "ngc300" finds "NGC 300" and "cats eye" the Cat's Eye.
 */
export function findRank(name, typed) {
  const q = foldName(typed);
  if (!q) return -1;
  const words = slug(String(name).replace(/[’'‘`]/g, '')).split('-'), all = words.join('');
  if (all.startsWith(q)) return 0;
  for (let i = 1; i < words.length; i++) if (words.slice(i).join('').startsWith(q)) return 1;
  return all.includes(q) ? 2 : -1;
}
/** The best of findRank over a stop's label and its other names (−1: none of them). */
export function stopRank(stop, typed) {
  let best = -1;
  for (const n of [stop.label, ...(AKA[stop.id] || [])]) { const r = findRank(n, typed); if (r >= 0 && (best < 0 || r < best)) best = r; }
  return best;
}

// ---- the tour ----
// The sights, nearest first, flown hands-free: a few stars, then pictures inside the Milky Way, then
// out through the galaxies to the farthest picture in the map.  It ends by flying home.
export const TOUR = ['alpha-centauri', 'sirius', 'pleiades', 'orion-nebula', 'pillars-of-creation', 'omega-centauri', 'milky-way-core',
  'large-magellanic-cloud', 'andromeda', 'whirlpool-galaxy', 'virgo-cluster', 'stephans-quintet'];
/** How long the tour stays at a stop: time to read its caption (about 200 words a minute) and look, in seconds. */
export const stayFor = (caption) => Math.max(8, Math.min(16, 5 + String(caption || '').trim().split(/\s+/).length * 0.3));

// ---- anything with a name ----
// Every star and galaxy the view puts a name on can be flown to by tapping the name, and linked to
// (#galaxy=deneb).  The few in STOPS have a caption written for them; the rest get one made here.

/** A name as it goes in a link: "Rigil Kentaurus" → "rigil-kentaurus", "Lusitânia" → "lusitania". */
export const slug = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** What to say at a star that has no stop of its own, from its absolute magnitude: how much light it gives off beside the Sun's (4.83). */
export function starCaption(name, absMag) {
  const L = 10 ** (0.4 * (4.83 - absMag));
  const two = (v) => { const k = 10 ** (Math.floor(Math.log10(v)) - 1); return (Math.round(v / k) * k).toLocaleString('en-US', { maximumFractionDigits: 1 }); };   // two figures: 54,000, 23, 1.7
  const light = L >= 1.5 ? `about ${two(L)} times as much light as the Sun`
    : L > 0.67 ? 'about as much light as the Sun'
    : L >= 0.01 ? `about ${Math.max(1, Math.round(L * 100))}% of the light the Sun does`
    : 'less than 1% of the light the Sun does';
  return `You’re at ${name}. It gives off ${light}.`;
}

/** What to say at a galaxy or a cluster that has no stop of its own. */
export function galaxyCaption(name, count) {
  const the = /(Galaxy|Galaxies|Cloud|Cluster)$/.test(name) ? 'the ' : '';
  return /Cluster$/.test(name) ? `You’re at ${the}${name}, one of the big clusters of galaxies in this map.`
    : `You’re at ${the}${name}, one of the ${count.toLocaleString('en-US')} galaxies in this map.`;
}

// ---- telescope pictures ----
// A picture a telescope took, hung in the map where the thing it shows is, as big as that
// thing is, and turned the way it lies on the sky.  Seen from the Sun it covers the patch
// of sky it was taken of; fly round it and it is plainly a flat picture.
//
//   ra, dec    J2000 degrees of the point the release gives for the object
//   ref        where that point falls in the picture, as fractions [from the left, from the top]
//   northCW    how far north is turned clockwise from the picture's "up", degrees (east is
//              a quarter turn anticlockwise from north: the pictures are not mirrored)
//   widthDeg   how much sky the picture's width covers;  aspect = width / height in pixels
//   ly         distance, light-years
//   round      the picture fades out in a circle, not along its four sides (a round cluster of stars
//              that fills the frame)
//   galaxy     for a picture of another galaxy: its name in galaxies.json.  The view hangs the
//              picture at that galaxy's own distance in the map, so that it sits on its dot
//              (`ly` here is the same number, rounded, for before the galaxies have loaded)
//
// Where the numbers come from.  The three Roman pictures: the release gives a position but
// not which way is north, so ref, northCW and the scale were measured by matching each
// picture's bright stars to Gaia's (15 of the 30 brightest for Orion, 7 for the core, 4 for
// Carina).  The Hubble and Webb pictures: ESA's archive pages (esahubble.org, esawebb.org)
// give the middle of the picture, its field and "north is N° left/right of vertical".
// Every picture was then checked a second way, by turning it against a north-up survey
// view of the same field (DSS2, 2MASS or Pan-STARRS, from CDS's hips2fits service) and
// taking the turn that fits best: each came out within a degree of the number here.  The
// one exception is the Cat's Eye, a small round blob in every survey, which no turn fits
// better than another; its number is ESA's alone.
// Omega Centauri, a field of nothing but stars, was checked against 2MASS, where it fits best.
// Two small ones no fit can turn were laid over a survey by eye instead: the Southern Ring (round,
// like the Cat's Eye; over 2MASS, where its stars land on the survey's) and the Trifid close-up
// (over Pan-STARRS, where the pillar and its stars do).
// L1527 is a dark cloud with hardly a star in it, and 47 Tucanae's middle is burnt out in every survey:
// their numbers are the pages' alone.  (For what it shows: 2MASS has L1527's one glow on the side the
// page's turn puts it, and the best turn of 47 Tucanae against 2MASS is the page's to a tenth of a degree.)
// The Tarantula's page gives a position but no field or turn: its width here is the release's "340
// light-years across" at its 161,000, and its turn is the fit's against 2MASS, which lands on that width
// and that position to within a third of a percent.  The Cat's Paw, a cloud that glows in infrared and
// not in visible light, was laid over 2MASS by eye at its page's numbers.
// Fifteen are from ESO's archive (eso.org), which gives the same numbers on its pages: the Dumbbell, M78,
// the Medusa, Thor's Helmet, the Small Magellanic Cloud, Barnard's Galaxy, NGC 300, NGC 55, NGC 247, the
// Sculptor Galaxy, NGC 7793, NGC 4945, NGC 3621, the Needle Galaxy and NGC 1232.  The pages' turns hold up,
// but several of their centres do not (NGC 1232's is 12% of the picture's width off, NGC 4945's and
// NGC 55's 6 to 7%, M78's and the Dumbbell's 3 to 4%), and Sculptor's field is 4% too wide.  Those have
// the fit's numbers here, which put every bright star on the survey's; the Medusa, Thor's Helmet, NGC 300,
// NGC 3621 and the Needle have their pages'.  (One was left out for this: ESO's close-up of the Omega
// Nebula came out in three different places against three surveys, a fifth of its width apart.  The
// Omega picture here is a wider one of ESO's, half a degree across, which fits to a third of a percent.)
// Of the later Hubble ones, NGC 4449's centre is the one DSS2 and Pan-STARRS agree on, 3% of its width
// from the page's; for NGC 2841 the first fit wandered and Pan-STARRS confirmed the page.  M96 has no
// stars to speak of round it and its fits drift with the scale allowed: laid over Pan-STARRS, the one
// small galaxy and the one star in the frame land on the survey's at the page's numbers, and not at the
// fits'.  Two more of ESO's pages have centres well off: the Running Chicken's by 28% of the picture's
// width, NGC 1313's by 8%.  Both have the fit's here, which put the stars and the dark globules on the
// survey's.  M13 and M15, like the other cluster cores, fit 2MASS at their pages' turns to a tenth of a degree.
// The same again for the Jewel Box (ESO's page a third of the picture's width off; the fit's centre is the
// cluster's catalogued place) and NGC 7252 (2%, and a turn of 1.6° that the survey does not bear out),
// and for NGC 2467 (22% of its width) and the Toby Jug (5%), and for Abell 33 (28%), NGC 2035 (18%),
// Lupus 3 (16%), N44 (14%) and NGC 1788 (4%): the first two and N44 land on those objects' catalogued
// places, and all five have crisp stars laid over DSS2.  And again in the batch after: the fit's centre
// for the Flame (23% of the picture's width from the page's), NGC 371 (20%), The Eyes (19%: the page gives
// NGC 4438's own place, not the picture's middle), the Pencil Nebula (16%), the Seagull's head (15%),
// Gum 41 (11%), NGC 3628 (9%) and IC 1295 (4%), each with its stars on the survey's (2MASS for the Flame);
// RCW 38 (over 2MASS), Sh2-284, NGC 3981, NGC 7727, NGC 6902 and Webb's NGC 4535 fit at their pages' numbers.
// Seventeen more of Hubble's came after those, fitted the same way.  Three of their pages give the object's
// catalogued place where the picture's middle is somewhere else: Pismis 24 (the cluster sits high in a tall
// frame, 35% of its width from the middle), NGC 1309 (10%) and M60 with NGC 4647 (the page's place is nearly
// NGC 4647's; the picture's middle is M60's core).  Those have the fit's centre with the page's field and
// turn, each checked laid over 2MASS or Pan-STARRS.  For NGC 2683, an edge-on galaxy, the fit settled half
// a turn round: its dust lane is on the survey's side at the page's turn, so the page's stands.  The
// Hourglass, the Southern Crab and AG Carinae are too small for a survey to hold and keep their pages'.
// Thirteen more from Webb and ESO fit at their pages' numbers (NGC 1333, NGC 6072 and N159 over 2MASS, Webb's
// two galaxies over Pan-STARRS, the rest over DSS2), but for the pair NGC 3169 and NGC 3166, whose page is
// 2% of the width and a turn of 1.6° off.  NGC 2899's distance is the middle of the 3,000 to 6,500
// light-years its release gives; NGC 6072's 3,300 is NASA's figure (its ESA page gives none).  (Left out:
// NGC 3572, which has no distance anyone agrees on, and Webb's HH 46/47, whose page gives no field.)
// Thirteen more of Hubble's: eight galaxies fitted over Pan-STARRS (NGC 1705 over DSS2) at their pages'
// numbers, but NGC 7714, whose page is 15% of the picture's width off its middle (the fit's centre puts the
// galaxy and the one bright star on the survey's).  NGC 2775 and NGC 4526 are too round and smooth for the
// fit to hold their turn or scale, NGC 1705 has no stars in its frame, and the five small nebulae (the Egg,
// NGC 7027, the Twin Jet, NGC 2440, NGC 2392) are too small for any survey: all keep their pages' numbers.
// NGC 7027's 3,000 light-years is NASA's figure; its ESA page gives none.  (Left out: Hubble's NGC 891,
// potw1220a, which shows one end of the disc and not the core, so it cannot hang on the galaxy's dot.)
// Twelve more of Hubble's after those, all at their pages' numbers: eight fitted to within 1% (NGC 2261,
// NGC 3511 and NGC 4639 over Pan-STARRS, the Ant and SNR 0509 over DSS2, M92, M79 and HH 24 over 2MASS).
// NGC 2074 is in a part of the LMC that DSS2 burns out: laid over 2MASS at its page's numbers, its star
// cluster falls on the survey's.  The Red Rectangle and NGC 2787 are too small for any survey.
// Seventeen more of Hubble's, all at their pages' numbers.  The galaxies were first sifted by distance: a
// galaxy went in only if the map's distance for it is within a tenth of the one its release gives (eleven of
// twenty-two passed; one of those, NGC 4536, is framed on an arm with the core outside the picture).
// Nine more from ESO and Webb.  M107's page is 3% of the width off its picture's middle and IC 5148's 2%:
// both have the fit's centre.  Fleming 1 would not fit (the bright nebula swamps the stars): laid over DSS2
// at its page's turn and field, three stars beside it land on the survey's, 1.6% of the width to one side,
// and its centre here is moved by that much.  The rest keep their pages' numbers.  (Left out: Webb's Red
// Spider Nebula, whose distance is put anywhere from 3,000 to 8,000 light-years.)
// Fifteen more of Hubble's, the eleven galaxies sifted by distance as before (eleven of twenty-five passed).
// All fit at their pages' numbers but HH 110, which no fit would hold: laid over Pan-STARRS, four of its
// stars sit 23% of the picture's width from the survey's at the page's centre, and on them at the centre
// given here.
// (Left out: Hubble's NGC 1569, opo0838a.  It fits, but its credit runs to some 500 characters, and on a
// phone that pushes the caption up over the picture.)
// (Left out: ESO's close-up of NGC 6357.  Its page gives a field about twice what the instrument sees,
// and no fit placed it.)  Three of Webb's have nothing a survey can
// hold on to (L483 and HH 49/50 are dark clouds, NGC 1514 is round) and keep their pages' numbers.  (A caution learned on NGC 3621 and NGC 247: left free, the fit can
// settle on a galaxy at the wrong size or upside down, because a galaxy's glow outweighs the stars round
// it.  Hold the scale near the page's, S0=0.97 S1=1.03, and look at the result laid over the survey.)
// The galaxies.  Thirteen are from ESA's Hubble and Webb archives, with the page's numbers, checked the
// same way (each within a degree).  M106 is the exception: its page gives a field a fifth too small and
// a turn 2° off.  Its numbers here are the fit's, which DSS2 and Pan-STARRS agree on, and which put the
// galaxy's core on the survey's.  Centaurus A's picture is a close-up 2.7 arcminutes wide, too
// small for a survey view to fit by itself: it was laid over DSS2 by eye, where its dust lane
// runs the way the survey's does and the galaxy's core falls in the corner it should.  The Pinwheel's page position is 0.07° off its picture's middle,
// so its centre here is the one that fit, which lands on the galaxy's core.  The two Roman
// pictures were fitted: Fornax A by matching 22 of
// its brightest stars to the 2MASS catalogue (its `ref` is where the galaxy's core falls), the
// Large Magellanic Cloud by laying it over the DSS2 survey view, where its nebulae land on
// theirs.  That one's middle is half a degree from the position on its release page.
// The files are in public/galaxy/pictures/, squeezed to powers of two for the graphics card.
export const PICTURES = [
  { id: 'rho-ophiuchi', name: 'Rho Ophiuchi', file: 'rho-ophiuchi.jpg', ra: 246.62733, dec: -24.38539, ly: 390, widthDeg: 6.65 / 60, aspect: 12778 / 11968, ref: [0.5, 0.5], northCW: -80.6,
    credit: 'NASA, ESA, CSA, STScI, K. Pontoppidan (STScI), A. Pagan (STScI)' },
  { id: 'ngc-6729', name: 'NGC 6729', file: 'ngc-6729.jpg', ra: 285.39271, dec: -37.00542, ly: 400, widthDeg: 7.18 / 60, aspect: 2139 / 2140, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/Sergey Stepanenko' },
  { id: 'l1527', name: 'L1527', file: 'l1527.jpg', ra: 69.97379, dec: 26.05247, ly: 460, widthDeg: 2.25 / 60, aspect: 4373 / 4462, ref: [0.5, 0.5], northCW: -100.5,
    credit: 'NASA, ESA, CSA, and STScI, J. DePasquale (STScI)' },
  { id: 'ghost-nebula', name: 'Ghost Nebula', file: 'ghost.jpg', ra: 14.78229, dec: 60.89982, ly: 550, widthDeg: 2.69 / 60, aspect: 4072 / 4133, ref: [0.5, 0.5], northCW: -97.9,
    credit: 'ESA/Hubble, NASA' },
  { id: 'lupus-3', name: 'Lupus 3', file: 'lupus-3.jpg', ra: 242.28984, dec: -39.08629, ly: 600, widthDeg: 0.5827, aspect: 8828 / 8607, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/F. Comeron' },
  { id: 'hh-49-50', name: 'HH 49/50', file: 'hh-49-50.jpg', ra: 166.48958, dec: -77.55063, ly: 630, widthDeg: 2.15 / 60, aspect: 4152 / 5044, ref: [0.5, 0.5], northCW: 152.6,
    credit: 'NASA, ESA, CSA, STScI' },
  { id: 'helix-nebula', name: 'Helix Nebula', file: 'helix.jpg', ra: 337.42467, dec: -20.83703, ly: 650, widthDeg: 27.26 / 60, aspect: 6145 / 6623, ref: [0.5, 0.5], northCW: -0.3,
    credit: 'NASA, ESA, C.R. O’Dell (Vanderbilt), M. Meixner, P. McCullough and G. Bacon (STScI)' },
  { id: 'l483', name: 'L483', file: 'l483.jpg', ra: 274.38154, dec: -4.66155, ly: 650, widthDeg: 2.22 / 60, aspect: 4328 / 4581, ref: [0.5, 0.5], northCW: 92.4,
    credit: 'NASA, ESA, CSA, STScI' },
  { id: 'pencil-nebula', name: 'Pencil Nebula', file: 'pencil.jpg', ra: 134.95562, dec: -46.01049, ly: 800, widthDeg: 0.5516, aspect: 1, ref: [0.5, 0.5], northCW: -90,
    credit: 'ESO' },
  { id: 'ngc-1333', name: 'NGC 1333', file: 'ngc-1333.jpg', ra: 52.24900, dec: 31.32640, ly: 960, widthDeg: 4.46 / 60, aspect: 4096 / 3350, ref: [0.5, 0.5], northCW: -18.8,
    credit: 'ESA/Webb, NASA & CSA, A. Scholz, K. Muzic, A. Langeveld, R. Jayawardhana' },
  { id: 'hh-211', name: 'HH 211', file: 'hh-211.jpg', ra: 55.98738, dec: 32.01374, ly: 1000, widthDeg: 2.01 / 60, aspect: 3846 / 3141, ref: [0.5, 0.5], northCW: -14.5,
    credit: 'ESA/Webb, NASA, CSA, T. Ray (Dublin Institute for Advanced Studies)' },
  { id: 'egg-nebula', name: 'Egg Nebula', file: 'egg.jpg', ra: 315.57754, dec: 36.69345, ly: 1000, widthDeg: 1.1 / 60, aspect: 1668 / 1552, ref: [0.5, 0.5], northCW: -45.0,
    credit: 'ESA/Hubble & NASA, B. Balick (University of Washington)' },
  { id: 'ic-348', name: 'IC 348', file: 'ic-348.jpg', ra: 56.14313, dec: 32.16033, ly: 1000, widthDeg: 3.97 / 60, aspect: 3788 / 5077, ref: [0.5, 0.5], northCW: -17.8,
    credit: 'NASA, ESA, CSA, STScI, and K. Luhman (Penn State University) and C. Alves de Oliveira (European Space Agency)' },
  { id: 'dumbbell-nebula', name: 'Dumbbell Nebula', file: 'dumbbell.jpg', ra: 299.89979, dec: 22.71758, ly: 1200, widthDeg: 0.1148, aspect: 2044 / 2042, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/I. Appenzeller, W. Seifert, O. Stahl, M. Zamani' },
  { id: 'toby-jug-nebula', name: 'Toby Jug Nebula', file: 'toby-jug.jpg', ra: 119.20242, dec: -59.12279, ly: 1200, widthDeg: 0.1174, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'horsehead-nebula', name: 'Horsehead Nebula', file: 'horsehead.jpg', ra: 85.25413, dec: -2.45331, ly: 1300, widthDeg: 5.78 / 60, aspect: 2704 / 2826, ref: [0.5, 0.5], northCW: -103,
    credit: 'NASA, ESA and the Hubble Heritage Team (AURA/STScI)' },
  { id: 'serpens-nebula', name: 'Serpens Nebula', file: 'serpens.jpg', ra: 277.48250, dec: 1.24297, ly: 1300, widthDeg: 6.59 / 60, aspect: 12682 / 8036, ref: [0.5, 0.5], northCW: -108.9,
    credit: 'NASA, ESA, CSA, STScI, K. Pontoppidan (NASA’s Jet Propulsion Laboratory), J. Green (Space Telescope Science Institute)' },
  { id: 'ngc-1999', name: 'NGC 1999', file: 'ngc-1999.jpg', ra: 84.10312, dec: -6.71462, ly: 1350, widthDeg: 2.78 / 60, aspect: 1665 / 1780, ref: [0.5, 0.5], northCW: 24.8,
    credit: 'ESA/Hubble & NASA, ESO, K. Noll' },
  { id: 'orion-nebula', name: 'Orion Nebula', file: 'orion.jpg', ra: 83.84279, dec: -5.40823, ly: 1400, widthDeg: 1.7, aspect: 6695 / 7000, ref: [0.508, 0.496], northCW: 30,
    credit: 'NASA, STScI, Caltech/IPAC' },
  { id: 'm78', name: 'M78', file: 'm78.jpg', ra: 86.67388, dec: 0.09332, ly: 1400, widthDeg: 0.5727, aspect: 8679 / 8411, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/Igor Chekalin' },
  { id: 'flame-nebula', name: 'Flame Nebula', file: 'flame.jpg', ra: 85.43928, dec: -2.07544, ly: 1400, widthDeg: 0.7140, aspect: 7546 / 9233, ref: [0.5, 0.5], northCW: -10,
    credit: 'ESO/J. Emerson/VISTA. Acknowledgment: Cambridge Astronomical Survey Unit' },
  { id: 'eso-577-24', name: 'ESO 577-24', file: 'eso-577-24.jpg', ra: 205.17237, dec: -19.88521, ly: 1400, widthDeg: 6.76 / 60, aspect: 1609 / 1751, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'hh-46-47', name: 'HH 46/47', file: 'hh-46-47.jpg', ra: 126.43500, dec: -51.01009, ly: 1400, widthDeg: 2.27 / 60, aspect: 3437 / 3082, ref: [0.5, 0.5], northCW: -73.0,
    credit: 'ESA/Hubble & NASA, B. Nisini' },
  { id: 'medusa-nebula', name: 'Medusa Nebula', file: 'medusa.jpg', ra: 112.29721, dec: 13.26584, ly: 1500, widthDeg: 6.91 / 60, aspect: 3293 / 3430, ref: [0.5, 0.5], northCW: -0.1,
    credit: 'ESO' },
  { id: 'ngc-1514', name: 'NGC 1514', file: 'ngc-1514.jpg', ra: 62.32042, dec: 30.77596, ly: 1500, widthDeg: 4.28 / 60, aspect: 2315 / 2278, ref: [0.5, 0.5], northCW: -8.8,
    credit: 'NASA, ESA, CSA, STScI, Michael Ressler (NASA-JPL), Dave Jones (IAC)' },
  { id: 'hh-24', name: 'HH 24', file: 'hh-24.jpg', ra: 86.53808, dec: -0.16883, ly: 1500, widthDeg: 1.72 / 60, aspect: 1028 / 1218, ref: [0.5, 0.5], northCW: -10.3,
    credit: 'ESA/Hubble & NASA, D. Padgett (GSFC), T. Megeath (University of Toledo), and B. Reipurth (University of Hawaii)' },
  { id: 'hh-110', name: 'HH 110', file: 'hh-110.jpg', ra: 87.85121, dec: 2.90965, ly: 1500, widthDeg: 2.58 / 60, aspect: 3883 / 3052, ref: [0.5, 0.5], northCW: 150.0,
    credit: 'NASA, ESA and the Hubble Heritage team (STScI/AURA)' },
  { id: 'ngc-5189', name: 'NGC 5189', file: 'ngc-5189.jpg', ra: 203.38663, dec: -65.97400, ly: 1800, widthDeg: 2.62 / 60, aspect: 3964 / 4224, ref: [0.5, 0.5], northCW: -43.7,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'red-rectangle', name: 'Red Rectangle', file: 'red-rectangle.jpg', ra: 94.99287, dec: -10.63746, ly: 2300, widthDeg: 0.48 / 60, aspect: 1154 / 817, ref: [0.5, 0.5], northCW: 107.0,
    credit: 'ESA/Hubble and NASA' },
  { id: 'veil-nebula', name: 'Veil Nebula', file: 'veil.jpg', ra: 311.42758, dec: 30.96498, ly: 2400, widthDeg: 7.11 / 60, aspect: 10681 / 7121, ref: [0.5, 0.5], northCW: -137.7,
    credit: 'NASA, ESA, Hubble Heritage Team' },
  { id: 'cone-nebula', name: 'Cone Nebula', file: 'cone.jpg', ra: 100.30158, dec: 9.42683, ly: 2500, widthDeg: 3.43 / 60, aspect: 4136 / 3102, ref: [0.5, 0.5], northCW: 4.2,
    credit: 'NASA, Holland Ford (JHU), the ACS Science Team and ESA' },
  { id: 'ring-nebula', name: 'Ring Nebula', file: 'ring.jpg', ra: 283.39504, dec: 33.02928, ly: 2500, widthDeg: 2.14 / 60, aspect: 4097 / 4156, ref: [0.5, 0.5], northCW: 140.2,
    credit: 'ESA/Webb, NASA, CSA, M. Barlow, N. Cox, R. Wesson' },
  { id: 'southern-ring-nebula', name: 'Southern Ring Nebula', file: 'southern-ring.jpg', ra: 151.75704, dec: -40.43643, ly: 2500, widthDeg: 2.42 / 60, aspect: 4833 / 4501, ref: [0.5, 0.5], northCW: 112.0,
    credit: 'NASA, ESA, CSA, STScI, and the Webb ERO Production Team' },
  { id: 'abell-33', name: 'Abell 33', file: 'abell-33.jpg', ra: 144.78759, dec: -2.81290, ly: 2500, widthDeg: 0.1209, aspect: 3446 / 3460, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'hubbles-variable-nebula', name: 'Hubble’s Variable Nebula', file: 'ngc-2261.jpg', ra: 99.78771, dec: 8.75406, ly: 2500, widthDeg: 2.46 / 60, aspect: 1472 / 1505, ref: [0.5, 0.5], northCW: 29.5,
    credit: 'NASA/ESA and The Hubble Heritage Team (AURA/STScI)' },
  { id: 'cats-eye-nebula', name: 'Cat’s Eye Nebula', file: 'cats-eye.jpg', ra: 269.63858, dec: 66.63282, ly: 3000, widthDeg: 1.17 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -144.6,
    credit: 'ESA, NASA, HEIC and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-1788', name: 'NGC 1788', file: 'ngc-1788.jpg', ra: 76.71408, dec: -3.35724, ly: 3000, widthDeg: 0.4398, aspect: 6670 / 5018, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'gum-15', name: 'Gum 15', file: 'gum-15.jpg', ra: 131.23896, dec: -41.25068, ly: 3000, widthDeg: 34.34 / 60, aspect: 8660 / 7419, ref: [0.5, 0.5], northCW: 179.6,
    credit: 'ESO' },
  { id: 'ngc-7027', name: 'NGC 7027', file: 'ngc-7027.jpg', ra: 316.75725, dec: 42.23636, ly: 3000, widthDeg: 1.16 / 60, aspect: 1764 / 1249, ref: [0.5, 0.5], northCW: 2.9,
    credit: 'NASA, ESA, and J. Kastner (RIT)' },
  { id: 'ic-5148', name: 'IC 5148', file: 'ic-5148.jpg', ra: 329.89447, dec: -39.38625, ly: 3000, widthDeg: 4.18 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -0.9,
    credit: 'ESO' },
  { id: 's106', name: 'S106', file: 's106.jpg', ra: 306.85858, dec: 37.37761, ly: 3300, widthDeg: 2.87 / 60, aspect: 4356 / 3202, ref: [0.5, 0.5], northCW: -72.2,
    credit: 'NASA & ESA' },
  { id: 'ic-1295', name: 'IC 1295', file: 'ic-1295.jpg', ra: 283.65126, dec: -8.83045, ly: 3300, widthDeg: 0.1135, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-6072', name: 'NGC 6072', file: 'ngc-6072.jpg', ra: 243.24463, dec: -36.23062, ly: 3300, widthDeg: 2.25 / 60, aspect: 4320 / 4602, ref: [0.5, 0.5], northCW: 91.0,
    credit: 'NASA, ESA, CSA, STScI' },
  { id: 'southern-owl-nebula', name: 'Southern Owl Nebula', file: 'southern-owl.jpg', ra: 171.68313, dec: -34.37081, ly: 3500, widthDeg: 6.7 / 60, aspect: 3188 / 2950, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'little-ghost-nebula', name: 'Little Ghost Nebula', file: 'little-ghost.jpg', ra: 262.33650, dec: -23.75991, ly: 3500, widthDeg: 1.2 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -42.2,
    credit: 'NASA/ESA and The Hubble Heritage Team (STScI/AURA)' },
  { id: 'seagull-nebula', name: 'Seagull Nebula', file: 'seagull.jpg', ra: 106.11604, dec: -10.47137, ly: 3700, widthDeg: 0.4325, aspect: 6554 / 6528, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'butterfly-nebula', name: 'Butterfly Nebula', file: 'butterfly.jpg', ra: 258.43233, dec: -37.10348, ly: 4000, widthDeg: 2.35 / 60, aspect: 3526 / 4110, ref: [0.5, 0.5], northCW: 128.4,
    credit: 'NASA, ESA and the Hubble SM4 ERO Team' },
  { id: 'lagoon-nebula', name: 'Lagoon Nebula', file: 'lagoon.jpg', ra: 270.91425, dec: -24.38049, ly: 4000, widthDeg: 3.19 / 60, aspect: 4782 / 6028, ref: [0.5, 0.5], northCW: 45.1,
    credit: 'NASA, ESA, STScI' },
  { id: 'cats-paw-nebula', name: 'Cat’s Paw Nebula', file: 'cats-paw.jpg', ra: 260.17504, dec: -35.82716, ly: 4000, widthDeg: 5.76 / 60, aspect: 11055 / 12138, ref: [0.5, 0.5], northCW: 95.1,
    credit: 'NASA, ESA, CSA, STScI' },
  { id: 'ngc-6188', name: 'NGC 6188', file: 'ngc-6188.jpg', ra: 250.33471, dec: -48.76028, ly: 4000, widthDeg: 62.04 / 60, aspect: 17388 / 18660, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'twin-jet-nebula', name: 'Twin Jet Nebula', file: 'twin-jet.jpg', ra: 256.40808, dec: -10.14238, ly: 4000, widthDeg: 0.82 / 60, aspect: 988 / 826, ref: [0.5, 0.5], northCW: -92.9,
    credit: 'ESA/Hubble & NASA. Acknowledgement: Judy Schmidt' },
  { id: 'ngc-2440', name: 'NGC 2440', file: 'ngc-2440.jpg', ra: 115.48067, dec: -18.20847, ly: 4000, widthDeg: 1.24 / 60, aspect: 1241 / 1207, ref: [0.5, 0.5], northCW: -8.9,
    credit: 'NASA, ESA, and K. Noll (STScI)' },
  { id: 'ngc-2899', name: 'NGC 2899', file: 'ngc-2899.jpg', ra: 141.76271, dec: -56.10684, ly: 4500, widthDeg: 7.21 / 60, aspect: 1720 / 1730, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'trifid-nebula', name: 'Trifid Nebula', file: 'trifid.jpg', ra: 270.61938, dec: -23.07418, ly: 5000, widthDeg: 2.69 / 60, aspect: 4074 / 3943, ref: [0.5, 0.5], northCW: -44.9,
    credit: 'NASA, ESA, STScI. Image processing: J. DePasquale (STScI)' },
  { id: 'ngc-2392', name: 'NGC 2392', file: 'ngc-2392.jpg', ra: 112.29529, dec: 20.91202, ly: 5000, widthDeg: 1.25 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -168.4,
    credit: 'NASA, ESA, Andrew Fruchter (STScI), and the ERO team (STScI + ST-ECF)' },
  { id: 'boomerang-nebula', name: 'Boomerang Nebula', file: 'boomerang.jpg', ra: 191.19208, dec: -54.52046, ly: 5000, widthDeg: 1.32 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -59.6,
    credit: 'European Space Agency, NASA' },
  { id: 'dark-wolf-nebula', name: 'Dark Wolf Nebula', file: 'dark-wolf.jpg', ra: 253.54167, dec: -43.38611, ly: 5300, widthDeg: 1.0, aspect: 1, ref: [0.5, 0.5], northCW: -90,
    credit: 'ESO/VPHAS+ team' },
  { id: 'omega-nebula', name: 'Omega Nebula', file: 'omega.jpg', ra: 275.26308, dec: -16.18748, ly: 5500, widthDeg: 35.44 / 60, aspect: 8940 / 8354, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'sharpless-29', name: 'Sharpless 29', file: 'sharpless-29.jpg', ra: 272.41837, dec: -24.02489, ly: 5500, widthDeg: 62.83 / 60, aspect: 17603 / 14731, ref: [0.5, 0.5], northCW: -90,
    credit: 'ESO' },
  { id: 'rcw-38', name: 'RCW 38', file: 'rcw-38.jpg', ra: 134.73696, dec: -47.53277, ly: 5500, widthDeg: 7.92 / 60, aspect: 4455 / 4494, ref: [0.5, 0.5], northCW: 0.8,
    credit: 'ESO/K. Muzic' },
  { id: 'prawn-nebula', name: 'Prawn Nebula', file: 'prawn.jpg', ra: 254.74367, dec: -40.21720, ly: 6000, widthDeg: 34.17 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'pillars-of-creation', name: 'Pillars of Creation', file: 'pillars.jpg', ra: 274.72992, dec: -13.85174, ly: 6500, widthDeg: 4.21 / 60, aspect: 8423 / 14589, ref: [0.5, 0.5], northCW: 2.6,
    credit: 'NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI)' },
  { id: 'crab-nebula', name: 'Crab Nebula', file: 'crab.jpg', ra: 83.63554, dec: 22.01524, ly: 6500, widthDeg: 6.41 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'NASA, ESA, J. Hester and A. Loll (Arizona State University)' },
  { id: 'monkey-head-nebula', name: 'Monkey Head Nebula', file: 'monkey-head.jpg', ra: 92.29117, dec: 20.45907, ly: 6500, widthDeg: 3.97 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 145.1,
    credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'running-chicken-nebula', name: 'Running Chicken Nebula', file: 'running-chicken.jpg', ra: 174.75203, dec: -63.51094, ly: 6500, widthDeg: 0.5658, aspect: 8579 / 7763, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'jewel-box', name: 'Jewel Box', file: 'jewel-box.jpg', ra: 193.41422, dec: -60.36511, ly: 6500, widthDeg: 0.3385, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'southern-crab-nebula', name: 'Southern Crab Nebula', file: 'southern-crab.jpg', ra: 212.96758, dec: -51.44137, ly: 7000, widthDeg: 1.39 / 60, aspect: 2100 / 2460, ref: [0.5, 0.5], northCW: -16.3,
    credit: 'NASA, ESA, and STScI' },
  { id: 'm4', name: 'M4', file: 'm4.jpg', ra: 245.89604, dec: -26.51455, ly: 7000, widthDeg: 31.68 / 60, aspect: 7982 / 7712, ref: [0.5, 0.5], northCW: 0, round: true,
    credit: 'ESO. Acknowledgement: ESO Imaging Survey' },
  { id: 'ngc-6397', name: 'NGC 6397', file: 'ngc-6397.jpg', ra: 265.17542, dec: -53.67422, ly: 7200, widthDeg: 15.78 / 60, aspect: 3882 / 3873, ref: [0.5, 0.5], northCW: 0, round: true,
    credit: 'ESO' },
  { id: 'gum-41', name: 'Gum 41', file: 'gum-41.jpg', ra: 172.71347, dec: -63.79400, ly: 7300, widthDeg: 0.4954, aspect: 7508 / 7519, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'carina-nebula', name: 'Carina Nebula', file: 'carina.jpg', ra: 159.24583, dec: -58.61667, ly: 7600, widthDeg: 1.4, aspect: 6000 / 3731, ref: [0.491, 0.693], northCW: 80,
    credit: 'NASA, STScI, Caltech/IPAC' },
  { id: 'bubble-nebula', name: 'Bubble Nebula', file: 'bubble.jpg', ra: 350.17538, dec: 61.19122, ly: 8000, widthDeg: 5.19 / 60, aspect: 7857 / 7462, ref: [0.5, 0.5], northCW: -33.6,
    credit: 'NASA, ESA, Hubble Heritage Team' },
  { id: 'ngc-3293', name: 'NGC 3293', file: 'ngc-3293.jpg', ra: 158.94567, dec: -58.21783, ly: 8000, widthDeg: 34.44 / 60, aspect: 8682 / 8436, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/G. Beccari' },
  { id: 'hourglass-nebula', name: 'Hourglass Nebula', file: 'hourglass.jpg', ra: 204.89633, dec: -67.38115, ly: 8000, widthDeg: 0.41 / 60, aspect: 540 / 537, ref: [0.5, 0.5], northCW: 155.4,
    credit: 'Raghvendra Sahai and John Trauger (JPL), the WFPC2 science team, and NASA/ESA' },
  { id: 'pismis-24', name: 'Pismis 24', file: 'pismis-24.jpg', ra: 261.18376, dec: -34.18584, ly: 8000, widthDeg: 2.62 / 60, aspect: 3140 / 5057, ref: [0.5, 0.5], northCW: -171.7,
    credit: 'NASA, ESA and Jesús Maíz Apellániz (Instituto de Astrofísica de Andalucía, Spain). Acknowledgement: Davide De Martin (ESA/Hubble)' },
  { id: 'ant-nebula', name: 'Ant Nebula', file: 'ant.jpg', ra: 244.30567, dec: -51.98614, ly: 8000, widthDeg: 1.78 / 60, aspect: 1072 / 708, ref: [0.5, 0.5], northCW: 100.1,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-281', name: 'NGC 281', file: 'ngc-281.jpg', ra: 13.26554, dec: 56.64476, ly: 9000, widthDeg: 2.4 / 60, aspect: 2873 / 3885, ref: [0.5, 0.5], northCW: -113.0,
    credit: 'NASA, ESA, and The Hubble Heritage Team (STScI/AURA). Acknowledgment: P. McCullough (STScI)' },
  { id: 'rcw-34', name: 'RCW 34', file: 'rcw-34.jpg', ra: 134.13700, dec: -43.12368, ly: 10000, widthDeg: 7.23 / 60, aspect: 3439 / 3500, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'm22', name: 'M22', file: 'm22.jpg', ra: 279.10088, dec: -23.90270, ly: 10000, widthDeg: 3.42 / 60, aspect: 3916 / 4000, ref: [0.5, 0.5], northCW: -93.7, round: true,
    credit: 'ESA/Hubble & NASA' },
  { id: 'fleming-1', name: 'Fleming 1', file: 'fleming-1.jpg', ra: 172.15340, dec: -52.93467, ly: 10000, widthDeg: 5.77 / 60, aspect: 1382 / 592, ref: [0.5, 0.5], northCW: 126.8,
    credit: 'ESO/H. Boffin' },
  { id: 'cassiopeia-a', name: 'Cassiopeia A', file: 'cassiopeia-a.jpg', ra: 350.85875, dec: 58.81487, ly: 11000, widthDeg: 8.55 / 60, aspect: 10252 / 7379, ref: [0.5, 0.5], northCW: -0.4,
    credit: 'NASA, ESA, and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgement: Robert A. Fesen (Dartmouth College, USA) and James Long (ESA/Hubble)' },
  { id: 'westerlund-1', name: 'Westerlund 1', file: 'westerlund-1.jpg', ra: 251.76621, dec: -45.85133, ly: 12000, widthDeg: 5.76 / 60, aspect: 11179 / 7299, ref: [0.5, 0.5], northCW: -75.7,
    credit: 'ESA/Webb, NASA & CSA, M. Zamani (ESA/Webb), M. G. Guarcello (INAF-OAPA) and the EWOCS team' },
  { id: 'ngc-2467', name: 'NGC 2467', file: 'ngc-2467.jpg', ra: 118.16704, dec: -26.36716, ly: 13000, widthDeg: 0.4952, aspect: 1, ref: [0.5, 0.5], northCW: 90,
    credit: 'ESO' },
  { id: 'ngc-6752', name: 'NGC 6752', file: 'ngc-6752.jpg', ra: 287.72033, dec: -59.97938, ly: 14000, widthDeg: 0.5423, aspect: 8221 / 8023, ref: [0.5, 0.5], northCW: 0, round: true,
    credit: 'ESO' },
  { id: 'wolf-rayet-124', name: 'Wolf-Rayet 124', file: 'wolf-rayet-124.jpg', ra: 287.87925, dec: 16.86036, ly: 15000, widthDeg: 2.21 / 60, aspect: 4416 / 4349, ref: [0.5, 0.5], northCW: 40.6,
    credit: 'NASA, ESA, CSA, STScI, Webb ERO Production Team' },
  { id: '47-tucanae', name: '47 Tucanae', file: '47-tucanae.jpg', ra: 6.02779, dec: -72.08134, ly: 15000, widthDeg: 2.8 / 60, aspect: 3359 / 3288, ref: [0.5, 0.5], northCW: -14.8, round: true,
    credit: 'NASA, ESA, and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgment: J. Mack (STScI) and G. Piotto (University of Padova, Italy)' },
  { id: 'thors-helmet', name: 'Thor’s Helmet', file: 'thors-helmet.jpg', ra: 109.62538, dec: -13.23017, ly: 15000, widthDeg: 7.21 / 60, aspect: 3424 / 3437, ref: [0.5, 0.5], northCW: -90.1,
    credit: 'ESO/B. Bailleul' },
  { id: 'sh2-284', name: 'Sh2-284', file: 'sh2-284.jpg', ra: 101.28746, dec: 0.21359, ly: 15000, widthDeg: 45 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/VPHAS+ team. Acknowledgement: CASU' },
  { id: 'ag-carinae', name: 'AG Carinae', file: 'ag-carinae.jpg', ra: 164.04817, dec: -60.45356, ly: 15000, widthDeg: 2.44 / 60, aspect: 3687 / 2276, ref: [0.5, 0.5], northCW: -49.9,
    credit: 'NASA, ESA and STScI' },
  { id: 'omega-centauri', name: 'Omega Centauri', file: 'omega-centauri.jpg', ra: 201.69279, dec: -47.47375, ly: 17000, widthDeg: 9.16 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -6.1, round: true,
    credit: 'ESA/Hubble & NASA, M. Häberle (MPIA)' },
  { id: 'westerlund-2', name: 'Westerlund 2', file: 'westerlund-2.jpg', ra: 156.02708, dec: -57.76345, ly: 20000, widthDeg: 7.44 / 60, aspect: 8919 / 6683, ref: [0.5, 0.5], northCW: -8.8,
    credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA), A. Nota (ESA/STScI), and the Westerlund 2 Science Team' },
  { id: 'ngc-3603', name: 'NGC 3603', file: 'ngc-3603.jpg', ra: 168.78588, dec: -61.26243, ly: 20000, widthDeg: 3.24 / 60, aspect: 3885 / 3904, ref: [0.5, 0.5], northCW: -61.6,
    credit: 'NASA, ESA and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration' },
  { id: 'v838-monocerotis', name: 'V838 Monocerotis', file: 'v838-monocerotis.jpg', ra: 106.02138, dec: -3.84682, ly: 20000, widthDeg: 2.84 / 60, aspect: 3400 / 3382, ref: [0.5, 0.5], northCW: -0.2,
    credit: 'NASA, ESA, and The Hubble Heritage Team (AURA/STScI)' },
  { id: 'm107', name: 'M107', file: 'm107.jpg', ra: 248.12295, dec: -13.03936, ly: 21000, widthDeg: 31.04 / 60, aspect: 7830 / 7134, ref: [0.5, 0.5], northCW: -90, round: true,
    credit: 'ESO/ESO Imaging Survey' },
  { id: 'm13', name: 'M13', file: 'm13.jpg', ra: 250.41979, dec: 36.45978, ly: 25000, widthDeg: 3.53 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 0, round: true,
    credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-6362', name: 'NGC 6362', file: 'ngc-6362.jpg', ra: 262.97958, dec: -67.04859, ly: 25000, widthDeg: 28.51 / 60, aspect: 7189 / 7001, ref: [0.5, 0.5], northCW: 0, round: true,
    credit: 'ESO' },
  { id: 'milky-way-core', name: 'Milky Way core', file: 'core.jpg', ra: 266.41683, dec: -29.00781, ly: 26000, widthDeg: 2.98, aspect: 3617 / 4000, ref: [0.395, 0.623], northCW: 120.8,
    credit: 'NASA, STScI, Caltech/IPAC' },
  { id: 'm92', name: 'M92', file: 'm92.jpg', ra: 259.28071, dec: 43.13643, ly: 27000, widthDeg: 3.47 / 60, aspect: 4167 / 4090, ref: [0.5, 0.5], northCW: -28.1, round: true,
    credit: 'ESA/Hubble & NASA. Acknowledgement: Gilles Chapdelaine' },
  { id: 'ngc-6440', name: 'NGC 6440', file: 'ngc-6440.jpg', ra: 267.21771, dec: -20.35949, ly: 28000, widthDeg: 1.84 / 60, aspect: 3597 / 2300, ref: [0.5, 0.5], northCW: 92.4, round: true,
    credit: 'ESA/Webb, NASA & CSA, P. Freire. Acknowledgement: M. Cadelano and C. Pallanca' },
  { id: 'm80', name: 'M80', file: 'm80.jpg', ra: 244.26096, dec: -22.97519, ly: 33000, widthDeg: 2.93 / 60, aspect: 1777 / 1864, ref: [0.5, 0.5], northCW: 55.4, round: true,
    credit: 'The Hubble Heritage Team (AURA/STScI/NASA/ESA)' },
  { id: 'm15', name: 'M15', file: 'm15.jpg', ra: 322.49204, dec: 12.16712, ly: 35000, widthDeg: 2.48 / 60, aspect: 3749 / 4028, ref: [0.5, 0.5], northCW: -46.7, round: true,
    credit: 'NASA, ESA' },
  // not in the Milky Way, but not a picture of a galaxy either: a nebula in the Large Magellanic Cloud, at the distance its release gives
  { id: 'm79', name: 'M79', file: 'm79.jpg', ra: 81.04517, dec: -24.52355, ly: 40000, widthDeg: 2.51 / 60, aspect: 1503 / 1002, ref: [0.5, 0.5], northCW: -0.1, round: true,
    credit: 'NASA and ESA. Acknowledgement: S. Djorgovski (Caltech) and F. Ferraro (University of Bologna)' },
  { id: 'tarantula-nebula', name: 'Tarantula Nebula', file: 'tarantula.jpg', ra: 84.69943, dec: -69.09565, ly: 161000, widthDeg: 0.1210, aspect: 14557 / 8418, ref: [0.5, 0.5], northCW: -13.5,
    credit: 'NASA, ESA, CSA, and STScI' },
  { id: 'n159', name: 'N159', file: 'n159.jpg', ra: 84.97058, dec: -69.75457, ly: 161000, widthDeg: 5.04 / 60, aspect: 9694 / 6463, ref: [0.5, 0.5], northCW: -24.4,
    credit: 'ESA/Webb, NASA & CSA, E. Sabbi, M. Zamani (ESA/Webb). Acknowledgement: M. H. Özsaraç' },
  { id: 'cosmic-reef', name: 'Cosmic Reef', file: 'cosmic-reef.jpg', ra: 83.09729, dec: -67.70118, ly: 163000, widthDeg: 11.37 / 60, aspect: 17043 / 11710, ref: [0.5, 0.5], northCW: -24.0,
    credit: 'NASA, ESA, and STScI' },
  { id: 'ngc-2035', name: 'NGC 2035', file: 'ngc-2035.jpg', ra: 83.93706, dec: -67.58699, ly: 163000, widthDeg: 0.1204, aspect: 3438 / 3445, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'n44', name: 'N44', file: 'n44.jpg', ra: 80.56209, dec: -67.96065, ly: 163000, widthDeg: 0.5387, aspect: 3984 / 3996, ref: [0.5, 0.5], northCW: 0.25,
    credit: 'ESO' },
  // …and one in the Small Magellanic Cloud
  { id: 'n49', name: 'N49', file: 'n49.jpg', ra: 81.50421, dec: -66.08120, ly: 163000, widthDeg: 2.0 / 60, aspect: 2603 / 2783, ref: [0.5, 0.5], northCW: 174.7,
    credit: 'NASA/ESA and The Hubble Heritage Team (STScI/AURA)' },
  { id: 'n55', name: 'N55', file: 'n55.jpg', ra: 83.07621, dec: -66.43770, ly: 163000, widthDeg: 7.12 / 60, aspect: 1694 / 1776, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-2074', name: 'NGC 2074', file: 'ngc-2074.jpg', ra: 84.78583, dec: -69.50558, ly: 163000, widthDeg: 2.5 / 60, aspect: 1502 / 1482, ref: [0.5, 0.5], northCW: -82.1,
    credit: 'NASA, ESA and M. Livio (STScI)' },
  { id: 'snr-0509', name: 'SNR 0509', file: 'snr-0509.jpg', ra: 77.38413, dec: -67.52175, ly: 163000, widthDeg: 1.23 / 60, aspect: 2942 / 2287, ref: [0.5, 0.5], northCW: -156.1,
    credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA). Acknowledgement: J. Hughes (Rutgers University)' },
  { id: 'sn-1987a', name: 'SN 1987A', file: 'sn-1987a.jpg', ra: 83.86692, dec: -69.26987, ly: 163000, widthDeg: 2.4 / 60, aspect: 3645 / 4000, ref: [0.5, 0.5], northCW: -11.1,
    credit: 'NASA, ESA, and R. Kirshner (Harvard-Smithsonian Center for Astrophysics and Gordon and Betty Moore Foundation) and P. Challis (Harvard-Smithsonian Center for Astrophysics)' },
  { id: 'ngc-1850', name: 'NGC 1850', file: 'ngc-1850.jpg', ra: 77.19558, dec: -68.76375, ly: 163000, widthDeg: 1.83 / 60, aspect: 2210 / 1546, ref: [0.5, 0.5], northCW: 47.9,
    credit: 'ESA, NASA and Martino Romaniello (European Southern Observatory, Germany)' },
  { id: 'ngc-2100', name: 'NGC 2100', file: 'ngc-2100.jpg', ra: 85.53358, dec: -69.21190, ly: 163000, widthDeg: 8.99 / 60, aspect: 2029 / 1956, ref: [0.5, 0.5], northCW: -0.7,
    credit: 'ESO' },
  { id: 'n11', name: 'N11', file: 'n11.jpg', ra: 74.19388, dec: -66.43869, ly: 163000, widthDeg: 6.29 / 60, aspect: 4000 / 3932, ref: [0.5, 0.5], northCW: 0.1,
    credit: 'NASA, ESA and Jesús Maíz Apellániz (Instituto de Astrofísica de Andalucía, Spain)' },
  { id: 'ngc-602', name: 'NGC 602', file: 'ngc-602.jpg', ra: 22.37025, dec: -73.55562, ly: 200000, widthDeg: 3.13 / 60, aspect: 3749 / 3659, ref: [0.5, 0.5], northCW: -90,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration' },
  { id: 'ngc-371', name: 'NGC 371', file: 'ngc-371.jpg', ra: 15.89925, dec: -72.05496, ly: 200000, widthDeg: 0.1148, aspect: 2065 / 2068, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/Manu Mejias' },
  { id: 'ngc-290', name: 'NGC 290', file: 'ngc-290.jpg', ra: 12.81104, dec: -73.16199, ly: 200000, widthDeg: 1.42 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 21.8,
    credit: 'European Space Agency & NASA. Acknowledgements: Davide De Martin (ESA/Hubble) and Edward W. Olszewski (University of Arizona, USA)' },
  { id: 'ngc-346', name: 'NGC 346', file: 'ngc-346.jpg', ra: 14.76800, dec: -72.17381, ly: 210000, widthDeg: 4.11 / 60, aspect: 7884 / 11451, ref: [0.5, 0.5], northCW: 5.4,
    credit: 'NASA, ESA, CSA, STScI, A. Pagan (STScI)' },
  // …and one in the Triangulum Galaxy, at the distance the map gives that galaxy
  { id: 'ngc-604', name: 'NGC 604', file: 'ngc-604.jpg', ra: 23.64142, dec: 30.78253, ly: 2.97e6, widthDeg: 2.16 / 60, aspect: 4159 / 3374, ref: [0.5, 0.5], northCW: 65.3,
    credit: 'NASA, ESA, CSA, STScI' },
  // other galaxies, nearest first
  { id: 'large-magellanic-cloud', name: 'Large Magellanic Cloud', galaxy: 'Large Magellanic Cloud', file: 'magellanic-cloud.jpg', ra: 80.34355, dec: -69.50579, ly: 163000, widthDeg: 1.595, aspect: 52205 / 31171, ref: [0.5, 0.5], northCW: 80.75,
    credit: 'NASA, STScI, Caltech/IPAC' },
  { id: 'small-magellanic-cloud', name: 'Small Magellanic Cloud', galaxy: 'Small Magellanic Cloud', file: 'small-magellanic-cloud.jpg', ra: 13.89004, dec: -72.94570, ly: 196e3, widthDeg: 5.7957, aspect: 43223 / 38236, ref: [0.5, 0.5], northCW: -2.0,
    credit: 'ESO/VISTA VMC' },
  { id: 'barnards-galaxy', name: 'Barnard’s Galaxy', galaxy: 'Barnard’s Galaxy', file: 'barnards-galaxy.jpg', ra: 296.22968, dec: -14.79785, ly: 1.565e6, widthDeg: 0.4270, aspect: 6480 / 5868, ref: [0.5, 0.5], northCW: -90,
    credit: 'ESO' },
  { id: 'andromeda', name: 'Andromeda Galaxy', galaxy: 'Andromeda Galaxy', file: 'andromeda.jpg', ra: 10.93242, dec: 41.38581, ly: 2.51e6, widthDeg: 140.60 / 60, aspect: 42208 / 9870, ref: [0.5, 0.5], northCW: 125.0,
    credit: 'NASA, ESA, B. Williams (University of Washington)' },
  { id: 'triangulum-galaxy', name: 'Triangulum Galaxy', galaxy: 'Triangulum Galaxy', file: 'triangulum.jpg', ra: 23.49192, dec: 30.67168, ly: 2.97e6, widthDeg: 20.18 / 60, aspect: 34372 / 19345, ref: [0.5, 0.5], northCW: 105.3,
    credit: 'NASA, ESA, and M. Durbin, J. Dalcanton, and B. F. Williams (University of Washington)' },
  { id: 'wlm', name: 'WLM', galaxy: 'WLM', file: 'wlm.jpg', ra: 0.48237, dec: -15.45009, ly: 3.13e6, widthDeg: 29.48 / 60, aspect: 8271 / 6137, ref: [0.5, 0.5], northCW: 90,
    credit: 'ESO. Acknowledgement: VST/Omegacam Local Group Survey' },
  { id: 'ngc-300', name: 'NGC 300', galaxy: 'NGC 300', file: 'ngc-300.jpg', ra: 13.72288, dec: -37.68424, ly: 6.49e6, widthDeg: 30.22 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -0.1,
    credit: 'ESO' },
  { id: 'ngc-55', name: 'NGC 55', galaxy: 'NGC 55', file: 'ngc-55.jpg', ra: 3.77080, dec: -39.22036, ly: 6.49e6, widthDeg: 0.5802, aspect: 4396 / 4008, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-4214', name: 'NGC 4214', galaxy: 'NGC 4214', file: 'ngc-4214.jpg', ra: 183.91325, dec: 36.32775, ly: 9.59e6, widthDeg: 2.54 / 60, aspect: 3848 / 3273, ref: [0.5, 0.5], northCW: 168.4,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgment: R. O’Connell (University of Virginia) and the WFC3 Scientific Oversight Committee' },
  { id: 'ngc-2403', name: 'NGC 2403', galaxy: 'NGC 2403', file: 'ngc-2403.jpg', ra: 114.24354, dec: 65.60234, ly: 10.37e6, widthDeg: 3.23 / 60, aspect: 3880 / 3952, ref: [0.5, 0.5], northCW: 140.0,
    credit: 'NASA, ESA, A.V. Filippenko (University of California, Berkeley), P. Challis (Harvard-Smithsonian Center for Astrophysics), et al.' },
  { id: 'ngc-247', name: 'NGC 247', galaxy: 'NGC 247', file: 'ngc-247.jpg', ra: 11.79591, dec: -20.75484, ly: 11.48e6, widthDeg: 0.5618, aspect: 8517 / 5295, ref: [0.5, 0.5], northCW: 90,
    credit: 'ESO' },
  { id: 'cigar-galaxy', name: 'Cigar Galaxy', galaxy: 'Cigar Galaxy', file: 'm82.jpg', ra: 148.97917, dec: 69.68171, ly: 11.5e6, widthDeg: 7.91 / 60, aspect: 9500 / 7400, ref: [0.5, 0.5], northCW: -50.1,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: J. Gallagher (University of Wisconsin), M. Mountain (STScI) and P. Puxley (NSF)' },
  { id: 'sculptor-galaxy', name: 'Sculptor Galaxy', galaxy: 'Sculptor Galaxy', file: 'sculptor.jpg', ra: 11.87878, dec: -25.30302, ly: 11.6e6, widthDeg: 0.651, aspect: 11596 / 9168, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/INAF-VST. Acknowledgement: A. Grado/L. Limatola/INAF-Capodimonte Observatory' },
  { id: 'ngc-7793', name: 'NGC 7793', galaxy: 'NGC 7793', file: 'ngc-7793.jpg', ra: 359.45405, dec: -32.58865, ly: 11.74e6, widthDeg: 0.2043, aspect: 3667 / 1964, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'm81', name: 'M81', galaxy: 'M81', file: 'm81.jpg', ra: 148.89108, dec: 69.07226, ly: 11.8e6, widthDeg: 18.85 / 60, aspect: 22620 / 15200, ref: [0.5, 0.5], northCW: -114.0,
    credit: 'NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics)' },
  { id: 'centaurus-a', name: 'Centaurus A', galaxy: 'Centaurus A', file: 'centaurus-a.jpg', ra: 201.34396, dec: -43.00662, ly: 11.9e6, widthDeg: 2.66 / 60, aspect: 4027 / 4174, ref: [0.5, 0.5], northCW: 69.1,
    credit: 'NASA, ESA, and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgment: R. O’Connell (University of Virginia) and the WFC3 Scientific Oversight Committee' },
  { id: 'ngc-4945', name: 'NGC 4945', galaxy: 'NGC 4945', file: 'ngc-4945.jpg', ra: 196.33926, dec: -49.48257, ly: 12.1e6, widthDeg: 0.366, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'm83', name: 'M83', galaxy: 'M83', file: 'm83.jpg', ra: 204.25154, dec: -29.86319, ly: 13.4e6, widthDeg: 7.52 / 60, aspect: 11405 / 7419, ref: [0.5, 0.5], northCW: 84.7,
    credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA). Acknowledgement: William Blair (Johns Hopkins University)' },
  { id: 'ngc-1313', name: 'NGC 1313', galaxy: 'NGC 1313', file: 'ngc-1313.jpg', ra: 49.57888, dec: -66.49001, ly: 13.86e6, widthDeg: 0.1115, aspect: 2007 / 1811, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-4449', name: 'NGC 4449', galaxy: 'NGC 4449', file: 'ngc-4449.jpg', ra: 187.03710, dec: 44.09728, ly: 13.93e6, widthDeg: 5.1 / 60, aspect: 8736 / 5630, ref: [0.5, 0.5], northCW: 141.2,
    credit: 'NASA, ESA, A. Aloisi (STScI/ESA), and The Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration' },
  { id: 'black-eye-galaxy', name: 'Black Eye Galaxy', galaxy: 'Black Eye Galaxy', file: 'm64.jpg', ra: 194.18058, dec: 21.68399, ly: 17.29e6, widthDeg: 1.49 / 60, aspect: 897 / 1065, ref: [0.5, 0.5], northCW: 155.4,
    credit: 'NASA/ESA and The Hubble Heritage Team (AURA/STScI)' },
  { id: 'ngc-1705', name: 'NGC 1705', galaxy: 'NGC 1705', file: 'ngc-1705.jpg', ra: 73.55813, dec: -53.36121, ly: 18.0e6, widthDeg: 2.59 / 60, aspect: 3919 / 2192, ref: [0.5, 0.5], northCW: -47.0,
    credit: 'ESA/Hubble & NASA, R. Chandar' },
  { id: 'ngc-4618', name: 'NGC 4618', galaxy: 'NGC 4618', file: 'ngc-4618.jpg', ra: 190.38692, dec: 41.14631, ly: 21.07e6, widthDeg: 3.18 / 60, aspect: 3811 / 4000, ref: [0.5, 0.5], northCW: -16.1,
    credit: 'ESA/Hubble & NASA, I. Karachentsev' },
  { id: 'ngc-3621', name: 'NGC 3621', galaxy: 'NGC 3621', file: 'ngc-3621.jpg', ra: 169.57000, dec: -32.81371, ly: 21.85e6, widthDeg: 27.99 / 60, aspect: 3530 / 3124, ref: [0.5, 0.5], northCW: 90,
    credit: 'ESO and Joe DePasquale' },
  { id: 'pinwheel-galaxy', name: 'Pinwheel Galaxy', galaxy: 'Pinwheel Galaxy', file: 'pinwheel.jpg', ra: 210.80059, dec: 54.35029, ly: 23.0e6, widthDeg: 0.2205, aspect: 15852 / 12392, ref: [0.5, 0.5], northCW: 3.5,
    credit: 'European Space Agency & NASA. Acknowledgements: Project Investigators for the original Hubble data: K.D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), and Y.-H. Chu (University of Illinois, Urbana). Image processing: Davide De Martin (ESA/Hubble). CFHT image: Canada-France-Hawaii Telescope/J.-C. Cuillandre/Coelum. NOAO image: George Jacoby, Bruce Bohannan, Mark Hanna/NOAO/AURA/NSF' },
  { id: 'm106', name: 'M106', galaxy: 'M106', file: 'm106.jpg', ra: 184.73688, dec: 47.29912, ly: 23.8e6, widthDeg: 0.135, aspect: 7910 / 6178, ref: [0.5, 0.5], northCW: 32.25,
    credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA), and R. Gendler (for the Hubble Heritage Team). Acknowledgment: J. GaBany' },
  { id: 'whirlpool-galaxy', name: 'Whirlpool Galaxy', galaxy: 'Whirlpool Galaxy', file: 'whirlpool.jpg', ra: 202.46808, dec: 47.21317, ly: 23.8e6, widthDeg: 9.56 / 60, aspect: 11477 / 7965, ref: [0.5, 0.5], northCW: 91.9,
    credit: 'NASA, ESA, S. Beckwith (STScI) and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-2787', name: 'NGC 2787', galaxy: 'NGC 2787', file: 'ngc-2787.jpg', ra: 139.82779, dec: 69.20336, ly: 24.17e6, widthDeg: 0.57 / 60, aspect: 753 / 736, ref: [0.5, 0.5], northCW: -125.1,
    credit: 'NASA/ESA and The Hubble Heritage Team' },
  { id: 'ngc-7090', name: 'NGC 7090', galaxy: 'NGC 7090', file: 'ngc-7090.jpg', ra: 324.12246, dec: -54.55638, ly: 27.14e6, widthDeg: 3.23 / 60, aspect: 3869 / 3574, ref: [0.5, 0.5], northCW: -124.1,
    credit: 'ESA/Hubble & NASA. Acknowledgement: R. Tugral' },
  { id: 'ngc-2500', name: 'NGC 2500', galaxy: 'NGC 2500', file: 'ngc-2500.jpg', ra: 120.47100, dec: 50.73749, ly: 27.27e6, widthDeg: 2.77 / 60, aspect: 4000 / 3693, ref: [0.5, 0.5], northCW: -1.0,
    credit: 'ESA/Hubble & NASA' },
  { id: 'ngc-2683', name: 'NGC 2683', galaxy: 'NGC 2683', file: 'ngc-2683.jpg', ra: 133.17150, dec: 33.42461, ly: 29.19e6, widthDeg: 6.31 / 60, aspect: 7564 / 3919, ref: [0.5, 0.5], northCW: 131.5,
    credit: 'ESA/Hubble & NASA' },
  { id: 'm66', name: 'M66', galaxy: 'M66', file: 'm66.jpg', ra: 170.06637, dec: 12.98191, ly: 29.3e6, widthDeg: 3.26 / 60, aspect: 3903 / 2702, ref: [0.5, 0.5], northCW: -57.0,
    credit: 'NASA, ESA and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgement: Davide De Martin and Robert Gendler' },
  { id: 'ngc-2903', name: 'NGC 2903', galaxy: 'NGC 2903', file: 'ngc-2903.jpg', ra: 143.04188, dec: 21.49438, ly: 30.4e6, widthDeg: 3.9 / 60, aspect: 5903 / 3959, ref: [0.5, 0.5], northCW: -64.2,
    credit: 'ESA/Hubble & NASA, L. Ho, J. Lee and the PHANGS-HST Team' },
  { id: 'ngc-6744', name: 'NGC 6744', galaxy: 'NGC 6744', file: 'ngc-6744.jpg', ra: 287.43067, dec: -63.85200, ly: 33.1e6, widthDeg: 2.67 / 60, aspect: 4052 / 3899, ref: [0.5, 0.5], northCW: 59.3,
    credit: 'NASA, ESA, and the LEGUS team' },
  { id: 'ngc-3628', name: 'NGC 3628', galaxy: 'NGC 3628', file: 'ngc-3628.jpg', ra: 170.06214, dec: 13.56456, ly: 34.15e6, widthDeg: 0.1141, aspect: 2040 / 1572, ref: [0.5, 0.5], northCW: 0.25,
    credit: 'ESO' },
  { id: 'm96', name: 'M96', galaxy: 'M96', file: 'm96.jpg', ra: 161.69108, dec: 11.81986, ly: 38.3e6, widthDeg: 2.73 / 60, aspect: 4134 / 4216, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESA/Hubble & NASA and the LEGUS Team. Acknowledgement: R. Gendler' },
  { id: 'ngc-1792', name: 'NGC 1792', galaxy: 'NGC 1792', file: 'ngc-1792.jpg', ra: 76.31271, dec: -37.97979, ly: 39.52e6, widthDeg: 6.77 / 60, aspect: 2297 / 2304, ref: [0.5, 0.5], northCW: 0.1,
    credit: 'ESO/P. Barthel' },
  { id: 'm95', name: 'M95', galaxy: 'M95', file: 'm95.jpg', ra: 160.99075, dec: 11.70418, ly: 39.64e6, widthDeg: 3.64 / 60, aspect: 3466 / 2030, ref: [0.5, 0.5], northCW: 24.5,
    credit: 'NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team' },
  { id: 'ngc-1512', name: 'NGC 1512', galaxy: 'NGC 1512', file: 'ngc-1512.jpg', ra: 60.97517, dec: -43.34734, ly: 39.96e6, widthDeg: 3.62 / 60, aspect: 3445 / 2088, ref: [0.5, 0.5], northCW: -18.4,
    credit: 'NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team' },
  { id: 'ngc-1433', name: 'NGC 1433', galaxy: 'NGC 1433', file: 'ngc-1433.jpg', ra: 55.50804, dec: -47.22091, ly: 40.5e6, widthDeg: 3.03 / 60, aspect: 2898 / 2048, ref: [0.5, 0.5], northCW: -29.7,
    credit: 'NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team' },
  { id: 'ngc-3511', name: 'NGC 3511', galaxy: 'NGC 3511', file: 'ngc-3511.jpg', ra: 165.84808, dec: -23.08723, ly: 40.67e6, widthDeg: 2.64 / 60, aspect: 3995 / 3897, ref: [0.5, 0.5], northCW: 17.5,
    credit: 'ESA/Hubble & NASA, D. Thilker' },
  { id: 'needle-galaxy', name: 'Needle Galaxy', galaxy: 'Needle Galaxy', file: 'ngc-4565.jpg', ra: 189.08679, dec: 25.98723, ly: 41.5e6, widthDeg: 6.85 / 60, aspect: 2048 / 2046, ref: [0.5, 0.5], northCW: 180,
    credit: 'ESO' },
  { id: 'ngc-2283', name: 'NGC 2283', galaxy: 'NGC 2283', file: 'ngc-2283.jpg', ra: 101.46863, dec: -18.20965, ly: 42.1e6, widthDeg: 2.22 / 60, aspect: 4328 / 4036, ref: [0.5, 0.5], northCW: 52.1,
    credit: 'ESA/Webb, NASA & CSA, A. Leroy' },
  { id: 'sombrero-galaxy', name: 'Sombrero Galaxy', galaxy: 'Sombrero Galaxy', file: 'sombrero.jpg', ra: 189.99704, dec: -11.62275, ly: 42.6e6, widthDeg: 9.57 / 60, aspect: 11472 / 6429, ref: [0.5, 0.5], northCW: 5.0,
    credit: 'NASA/ESA and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-4051', name: 'NGC 4051', galaxy: 'NGC 4051', file: 'ngc-4051.jpg', ra: 180.79529, dec: 44.53028, ly: 42.62e6, widthDeg: 2.6 / 60, aspect: 3939 / 2923, ref: [0.5, 0.5], northCW: -18.0,
    credit: 'ESA/Hubble & NASA, D. Crenshaw and O. Fox' },
  { id: 'ngc-5248', name: 'NGC 5248', galaxy: 'NGC 5248', file: 'ngc-5248.jpg', ra: 204.38429, dec: 8.88178, ly: 44.19e6, widthDeg: 2.52 / 60, aspect: 3672 / 4000, ref: [0.5, 0.5], northCW: -13.2,
    credit: 'ESA/Hubble & NASA, F. Belfiore, J. Lee and the PHANGS-HST Team' },
  { id: 'ngc-7331', name: 'NGC 7331', galaxy: 'NGC 7331', file: 'ngc-7331.jpg', ra: 339.27225, dec: 34.40873, ly: 46.7e6, widthDeg: 2.68 / 60, aspect: 4000 / 2992, ref: [0.5, 0.5], northCW: 56.3,
    credit: 'ESA/Hubble & NASA/D. Milisavljevic (Purdue University)' },
  { id: 'ngc-2841', name: 'NGC 2841', galaxy: 'NGC 2841', file: 'ngc-2841.jpg', ra: 140.51363, dec: 50.97617, ly: 47.6e6, widthDeg: 2.58 / 60, aspect: 3897 / 3044, ref: [0.5, 0.5], northCW: -84.4,
    credit: 'NASA, ESA and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgment: M. Crockett and S. Kaviraj (Oxford University, UK), R. O’Connell (University of Virginia), B. Whitmore (STScI) and the WFC3 Scientific Oversight Committee' },
  { id: 'm99', name: 'M99', galaxy: 'M99', file: 'm99.jpg', ra: 184.71121, dec: 14.42259, ly: 48.49e6, widthDeg: 3.65 / 60, aspect: 3473 / 1941, ref: [0.5, 0.5], northCW: -59.8,
    credit: 'NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team' },
  { id: 'ngc-4522', name: 'NGC 4522', galaxy: 'NGC 4522', file: 'ngc-4522.jpg', ra: 188.41342, dec: 9.17670, ly: 49.22e6, widthDeg: 3.06 / 60, aspect: 1, ref: [0.5, 0.5], northCW: -56.7,
    credit: 'NASA & ESA' },
  { id: 'm60', name: 'M60', galaxy: 'M60', file: 'm60.jpg', ra: 190.91909, dec: 11.55318, ly: 50.17e6, widthDeg: 6.14 / 60, aspect: 7373 / 6220, ref: [0.5, 0.5], northCW: -0.3,
    credit: 'NASA, ESA' },
  { id: 'ngc-4402', name: 'NGC 4402', galaxy: 'NGC 4402', file: 'ngc-4402.jpg', ra: 186.53158, dec: 13.11454, ly: 51.07e6, widthDeg: 2.85 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 15.1,
    credit: 'NASA & ESA' },
  { id: 'ngc-4394', name: 'NGC 4394', galaxy: 'NGC 4394', file: 'ngc-4394.jpg', ra: 186.48229, dec: 18.21360, ly: 51.2e6, widthDeg: 3.05 / 60, aspect: 3662 / 3950, ref: [0.5, 0.5], northCW: -0.2,
    credit: 'ESA/Hubble & NASA. Acknowledgement: Judy Schmidt (Geckzilla)' },
  { id: 'ngc-4302', name: 'NGC 4302', galaxy: 'NGC 4302', file: 'ngc-4302.jpg', ra: 185.40854, dec: 14.59658, ly: 51.35e6, widthDeg: 4.91 / 60, aspect: 7345 / 7853, ref: [0.5, 0.5], northCW: -9.7,
    credit: 'NASA, ESA, and M. Mutchler (STScI)' },
  { id: 'ngc-3810', name: 'NGC 3810', galaxy: 'NGC 3810', file: 'ngc-3810.jpg', ra: 175.24304, dec: 11.46736, ly: 51.92e6, widthDeg: 3.2 / 60, aspect: 3841 / 1935, ref: [0.5, 0.5], northCW: -66.1,
    credit: 'ESA/Hubble and NASA' },
  { id: 'ngc-4689', name: 'NGC 4689', galaxy: 'NGC 4689', file: 'ngc-4689.jpg', ra: 191.93979, dec: 13.76284, ly: 52.06e6, widthDeg: 2.36 / 60, aspect: 3575 / 3821, ref: [0.5, 0.5], northCW: 62.1,
    credit: 'ESA/Hubble & NASA, D. Thilker, J. Lee and the PHANGS-HST Team' },
  { id: 'ngc-4388', name: 'NGC 4388', galaxy: 'NGC 4388', file: 'ngc-4388.jpg', ra: 186.44383, dec: 12.66514, ly: 52.08e6, widthDeg: 2.51 / 60, aspect: 3807 / 2679, ref: [0.5, 0.5], northCW: -26.4,
    credit: 'ESA/Hubble & NASA' },
  { id: 'the-eyes', name: 'The Eyes', galaxy: 'NGC 4438', file: 'the-eyes.jpg', ra: 186.92550, dec: 13.02811, ly: 52.3e6, widthDeg: 0.1248, aspect: 1781 / 1499, ref: [0.5, 0.5], northCW: 120,
    credit: 'ESO' },
  { id: 'm100', name: 'M100', galaxy: 'M100', file: 'm100.jpg', ra: 185.72408, dec: 15.81758, ly: 52.4e6, widthDeg: 2.43 / 60, aspect: 3679 / 3645, ref: [0.5, 0.5], northCW: -8.1,
    credit: 'NASA, ESA' },
  { id: 'ngc-4571', name: 'NGC 4571', galaxy: 'NGC 4571', file: 'ngc-4571.jpg', ra: 189.23371, dec: 14.22069, ly: 52.52e6, widthDeg: 2.7 / 60, aspect: 4000 / 3856, ref: [0.5, 0.5], northCW: 160.5,
    credit: 'ESA/Hubble & NASA, J. Lee and the PHANGS-HST Team' },
  { id: 'ngc-4526', name: 'NGC 4526', galaxy: 'NGC 4526', file: 'ngc-4526.jpg', ra: 188.51225, dec: 7.70039, ly: 52.66e6, widthDeg: 2.6 / 60, aspect: 3120 / 2715, ref: [0.5, 0.5], northCW: 18.8,
    credit: 'ESA/Hubble & NASA. Acknowledgement: Judy Schmidt' },
  { id: 'ngc-5866', name: 'NGC 5866', galaxy: 'NGC 5866', file: 'ngc-5866.jpg', ra: 226.62642, dec: 55.76019, ly: 53.86e6, widthDeg: 2.66 / 60, aspect: 3190 / 3756, ref: [0.5, 0.5], northCW: -79.9,
    credit: 'NASA, ESA, and The Hubble Heritage Team (STScI/AURA)' },
  { id: 'ngc-5907', name: 'NGC 5907', galaxy: 'NGC 5907', file: 'ngc-5907.jpg', ra: 228.97263, dec: 56.32800, ly: 53.88e6, widthDeg: 4.44 / 60, aspect: 2663 / 1061, ref: [0.5, 0.5], northCW: 65.5,
    credit: 'ESA/Hubble & NASA, R. de Jong. Acknowledgement: Judy Schmidt (Geckzilla)' },
  { id: 'ngc-4753', name: 'NGC 4753', galaxy: 'NGC 4753', file: 'ngc-4753.jpg', ra: 193.09146, dec: -1.19969, ly: 54.1e6, widthDeg: 1.82 / 60, aspect: 2756 / 1722, ref: [0.5, 0.5], northCW: -0.1,
    credit: 'ESA/Hubble & NASA, L. Kelsey' },
  { id: 'ngc-1566', name: 'NGC 1566', galaxy: 'NGC 1566', file: 'ngc-1566.jpg', ra: 65.00112, dec: -54.93667, ly: 55.7e6, widthDeg: 2.77 / 60, aspect: 4182 / 3897, ref: [0.5, 0.5], northCW: -129.1,
    credit: 'ESA/Hubble & NASA. Acknowledgement: Flickr user Det58' },
  { id: 'ngc-4535', name: 'NGC 4535', galaxy: 'NGC 4535', file: 'ngc-4535.jpg', ra: 188.58408, dec: 8.19681, ly: 55.7e6, widthDeg: 1.89 / 60, aspect: 1803 / 1869, ref: [0.5, 0.5], northCW: 17.4,
    credit: 'NASA, ESA, CSA, STScI, J. Lee (STScI), T. Williams (Oxford), PHANGS Team' },
  { id: 'ngc-1672', name: 'NGC 1672', galaxy: 'NGC 1672', file: 'ngc-1672.jpg', ra: 71.4325, dec: -59.24595, ly: 57.9e6, widthDeg: 4.42 / 60, aspect: 5302 / 3805, ref: [0.5, 0.5], northCW: -34.0,
    credit: 'NASA, ESA' },
  { id: 'fornax-a', name: 'Fornax A', galaxy: 'Fornax A', file: 'fornax-a.jpg', ra: 50.67375, dec: -37.20833, ly: 61.4e6, widthDeg: 0.9213, aspect: 30237 / 19976, ref: [0.4672, 0.4570], northCW: -57,
    credit: 'NASA, STScI, Caltech/IPAC' },
  { id: 'ngc-1232', name: 'NGC 1232', galaxy: 'NGC 1232', file: 'ngc-1232.jpg', ra: 47.45484, dec: -20.57640, ly: 65.1e6, widthDeg: 0.1134, aspect: 10027 / 10105, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-3981', name: 'NGC 3981', galaxy: 'NGC 3981', file: 'ngc-3981.jpg', ra: 179.03012, dec: -19.89472, ly: 71.2e6, widthDeg: 7.22 / 60, aspect: 1719 / 1775, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-5921', name: 'NGC 5921', galaxy: 'NGC 5921', file: 'ngc-5921.jpg', ra: 230.48233, dec: 5.06989, ly: 71.88e6, widthDeg: 1.35 / 60, aspect: 2043 / 1844, ref: [0.5, 0.5], northCW: -43.8,
    credit: 'ESA/Hubble & NASA, J. Walsh. Acknowledgement: R. Colombari' },
  { id: 'ngc-5584', name: 'NGC 5584', galaxy: 'NGC 5584', file: 'ngc-5584.jpg', ra: 215.59771, dec: -0.38608, ly: 72.0e6, widthDeg: 2.34 / 60, aspect: 3539 / 4016, ref: [0.5, 0.5], northCW: 155.7,
    credit: 'NASA, ESA, A. Riess (STScI/JHU), L. Macri (Texas A & M University), and the Hubble Heritage Team (STScI/AURA)' },
  { id: 'antennae-galaxies', name: 'Antennae Galaxies', galaxy: 'Antennae Galaxies', file: 'antennae.jpg', ra: 180.47425, dec: -18.87538, ly: 72.0e6, widthDeg: 2.80 / 60, aspect: 4240 / 4211, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESA/Hubble & NASA' },
  { id: 'ngc-4639', name: 'NGC 4639', galaxy: 'NGC 4639', file: 'ngc-4639.jpg', ra: 190.71775, dec: 13.25695, ly: 72.44e6, widthDeg: 2.4 / 60, aspect: 3646 / 3816, ref: [0.5, 0.5], northCW: 58.5,
    credit: 'ESA/Hubble & NASA' },
  { id: 'ngc-2775', name: 'NGC 2775', galaxy: 'NGC 2775', file: 'ngc-2775.jpg', ra: 137.58429, dec: 7.03808, ly: 72.5e6, widthDeg: 2.58 / 60, aspect: 3913 / 3345, ref: [0.5, 0.5], northCW: 60.1,
    credit: 'ESA/Hubble & NASA, J. Lee and the PHANGS-HST Team. Acknowledgement: Judy Schmidt (Geckzilla)' },
  { id: 'ngc-3169', name: 'NGC 3169', galaxy: 'NGC 3169', file: 'ngc-3169.jpg', ra: 153.51943, dec: 3.44739, ly: 74.5e6, widthDeg: 21.43 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO/Igor Chekalin' },
  { id: 'ngc-2566', name: 'NGC 2566', galaxy: 'NGC 2566', file: 'ngc-2566.jpg', ra: 124.69133, dec: -25.49986, ly: 76.45e6, widthDeg: 2.05 / 60, aspect: 3995 / 4387, ref: [0.5, 0.5], northCW: 91.1,
    credit: 'ESA/Webb, NASA & CSA, A. Leroy' },
  { id: 'ngc-5806', name: 'NGC 5806', galaxy: 'NGC 5806', file: 'ngc-5806.jpg', ra: 224.99829, dec: 1.89228, ly: 86.7e6, widthDeg: 2.94 / 60, aspect: 3519 / 1582, ref: [0.5, 0.5], northCW: 95.3,
    credit: 'ESA/Hubble & NASA' },
  { id: 'ngc-7727', name: 'NGC 7727', galaxy: 'NGC 7727', file: 'ngc-7727.jpg', ra: 354.97592, dec: -12.29249, ly: 90.5e6, widthDeg: 7.24 / 60, aspect: 1724 / 1714, ref: [0.5, 0.5], northCW: -0.3,
    credit: 'ESO' },
  { id: 'ngc-6000', name: 'NGC 6000', galaxy: 'NGC 6000', file: 'ngc-6000.jpg', ra: 237.46075, dec: -29.39297, ly: 98.3e6, widthDeg: 2.35 / 60, aspect: 3558 / 1918, ref: [0.5, 0.5], northCW: -31.0,
    credit: 'ESA/Hubble & NASA, A. Filippenko. Acknowledgement: M. H. Özsaraç' },
  { id: 'ngc-7049', name: 'NGC 7049', galaxy: 'NGC 7049', file: 'ngc-7049.jpg', ra: 319.75071, dec: -48.56199, ly: 100.9e6, widthDeg: 1.47 / 60, aspect: 1766 / 1948, ref: [0.5, 0.5], northCW: -46.2,
    credit: 'NASA, ESA and W. Harris (McMaster University, Ontario, Canada)' },
  { id: 'ngc-1309', name: 'NGC 1309', galaxy: 'NGC 1309', file: 'ngc-1309.jpg', ra: 50.52604, dec: -15.40121, ly: 101.7e6, widthDeg: 2.87 / 60, aspect: 3440 / 3208, ref: [0.5, 0.5], northCW: -3.0,
    credit: 'NASA, ESA, The Hubble Heritage Team (STScI/AURA) and A. Riess (STScI)' },
  { id: 'ngc-3583', name: 'NGC 3583', galaxy: 'NGC 3583', file: 'ngc-3583.jpg', ra: 168.54504, dec: 48.31819, ly: 103.5e6, widthDeg: 2.42 / 60, aspect: 3660 / 3639, ref: [0.5, 0.5], northCW: 153.0,
    credit: 'ESA/Hubble & NASA, A. Riess et al.' },
  { id: 'ngc-7714', name: 'NGC 7714', galaxy: 'NGC 7714', file: 'ngc-7714.jpg', ra: 354.05021, dec: 2.15153, ly: 106.4e6, widthDeg: 2.72 / 60, aspect: 3269 / 2240, ref: [0.5, 0.5], northCW: -14.8,
    credit: 'ESA, NASA. Acknowledgement: A. Gal-Yam (Weizmann Institute of Science)' },
  { id: 'ngc-2336', name: 'NGC 2336', galaxy: 'NGC 2336', file: 'ngc-2336.jpg', ra: 111.76504, dec: 80.17599, ly: 107.3e6, widthDeg: 6.44 / 60, aspect: 4000 / 1580, ref: [0.5, 0.5], northCW: -104.1,
    credit: 'ESA/Hubble & NASA, V. Antoniou. Acknowledgement: Judy Schmidt' },
  { id: 'ngc-7541', name: 'NGC 7541', galaxy: 'NGC 7541', file: 'ngc-7541.jpg', ra: 348.68208, dec: 4.53290, ly: 108.0e6, widthDeg: 2.65 / 60, aspect: 4000 / 2918, ref: [0.5, 0.5], northCW: 25.9,
    credit: 'ESA/Hubble & NASA, A. Riess et al.' },
  { id: 'ngc-6902', name: 'NGC 6902', galaxy: 'NGC 6902', file: 'ngc-6902.jpg', ra: 306.11879, dec: -43.65100, ly: 121.4e6, widthDeg: 10.62 / 60, aspect: 1835 / 1838, ref: [0.5, 0.5], northCW: -0.2,
    credit: 'ESO/SPECULOOS Team/E. Jehin' },
  { id: 'ngc-2207', name: 'NGC 2207', galaxy: 'NGC 2207', file: 'ngc-2207.jpg', ra: 94.10458, dec: -21.37628, ly: 121.55e6, widthDeg: 4.82 / 60, aspect: 2907 / 1486, ref: [0.5, 0.5], northCW: -168.8,
    credit: 'NASA/ESA and The Hubble Heritage Team (STScI)' },
  { id: 'ngc-5728', name: 'NGC 5728', galaxy: 'NGC 5728', file: 'ngc-5728.jpg', ra: 220.59887, dec: -17.25245, ly: 122.3e6, widthDeg: 2.3 / 60, aspect: 3479 / 3110, ref: [0.5, 0.5], northCW: -31.7,
    credit: 'ESA/Hubble, A. Riess et al., J. Greene' },
  { id: 'ngc-4650a', name: 'NGC 4650A', galaxy: 'NGC 4650A', file: 'ngc-4650a.jpg', ra: 191.20396, dec: -40.71373, ly: 127.6e6, widthDeg: 1.23 / 60, aspect: 2152 / 2456, ref: [0.5, 0.5], northCW: -45.8,
    credit: 'ESO' },
  { id: 'ngc-3147', name: 'NGC 3147', galaxy: 'NGC 3147', file: 'ngc-3147.jpg', ra: 154.22383, dec: 73.40048, ly: 133.7e6, widthDeg: 2.64 / 60, aspect: 1, ref: [0.5, 0.5], northCW: 130.5,
    credit: 'ESA/Hubble & NASA, A. Riess et al.' },
  { id: 'ngc-3256', name: 'NGC 3256', galaxy: 'NGC 3256', file: 'ngc-3256.jpg', ra: 156.96567, dec: -43.90291, ly: 134.9e6, widthDeg: 2.2 / 60, aspect: 4206 / 3528, ref: [0.5, 0.5], northCW: -53.0,
    credit: 'ESA/Webb, NASA & CSA, L. Armus, A. Evans' },
  { id: 'ngc-5468', name: 'NGC 5468', galaxy: 'NGC 5468', file: 'ngc-5468.jpg', ra: 211.64587, dec: -5.45437, ly: 141.4e6, widthDeg: 2.62 / 60, aspect: 3979 / 3897, ref: [0.5, 0.5], northCW: 157.7,
    credit: 'ESA/Hubble & NASA, A. Riess et al. Acknowledgements: Judy Schmidt (Geckzilla)' },
  { id: 'ngc-976', name: 'NGC 976', galaxy: 'NGC 976', file: 'ngc-976.jpg', ra: 38.49692, dec: 20.97758, ly: 153.5e6, widthDeg: 1.75 / 60, aspect: 2649 / 3288, ref: [0.5, 0.5], northCW: 31.2,
    credit: 'ESA/Hubble & NASA, D. Jones, A. Riess et al.' },
  { id: 'ngc-7469', name: 'NGC 7469', galaxy: 'NGC 7469', file: 'ngc-7469.jpg', ra: 345.81304, dec: 8.87471, ly: 196.9e6, widthDeg: 2.15 / 60, aspect: 4121 / 4103, ref: [0.5, 0.5], northCW: -117.9,
    credit: 'ESA/Webb, NASA & CSA, L. Armus, A. S. Evans' },
  { id: 'ngc-7252', name: 'NGC 7252', galaxy: 'NGC 7252', file: 'ngc-7252.jpg', ra: 335.18133, dec: -24.66794, ly: 197.5e6, widthDeg: 0.2951, aspect: 4473 / 4536, ref: [0.5, 0.5], northCW: 0,
    credit: 'ESO' },
  { id: 'ngc-7038', name: 'NGC 7038', galaxy: 'NGC 7038', file: 'ngc-7038.jpg', ra: 318.78108, dec: -47.21901, ly: 209.3e6, widthDeg: 2.7 / 60, aspect: 4000 / 3803, ref: [0.5, 0.5], northCW: 38.0,
    credit: 'ESA/Hubble & NASA, D. Jones. Acknowledgement: G. Anand, L. Shatz' },
  { id: 'arp-220', name: 'Arp 220', galaxy: 'Arp 220', file: 'arp-220.jpg', ra: 233.73858, dec: 23.50290, ly: 245.1e6, widthDeg: 1.67 / 60, aspect: 3267 / 3864, ref: [0.5, 0.5], northCW: 41.5,
    credit: 'NASA, ESA, CSA, K. Pontoppidan (STScI), A. Pagan (STScI)' },
  { id: 'ngc-2623', name: 'NGC 2623', galaxy: 'NGC 2623', file: 'ngc-2623.jpg', ra: 129.60046, dec: 25.75424, ly: 252.9e6, widthDeg: 2.83 / 60, aspect: 3396 / 2347, ref: [0.5, 0.5], northCW: 134.8,
    credit: 'NASA, ESA and A. Evans (Stony Brook University, New York, University of Virginia & National Radio Astronomy Observatory, Charlottesville, USA)' },
  { id: 'ic-1623', name: 'IC 1623', galaxy: 'IC 1623', file: 'ic-1623.jpg', ra: 16.94658, dec: -17.50547, ly: 262.3e6, widthDeg: 1.86 / 60, aspect: 1774 / 1693, ref: [0.5, 0.5], northCW: -98.1,
    credit: 'ESA/Webb, NASA & CSA, L. Armus & A. Evans. Acknowledgement: R. Colombari' },
  { id: 'stephans-quintet', name: 'Stephan’s Quintet', galaxy: 'Stephan’s Quintet', file: 'stephans-quintet.jpg', ra: 338.99821, dec: 33.95840, ly: 277e6, widthDeg: 6.34 / 60, aspect: 12654 / 12132, ref: [0.5, 0.5], northCW: 62.0,
    credit: 'NASA, ESA, CSA, and STScI' },
];
export const pictureById = (id) => PICTURES.find((p) => p.id === id) || null;

/**
 * Where a picture hangs, in the galactic frame, parsecs:
 * { center, right, up (unit vectors along the picture's own right and up), halfW, halfH }.
 */
export function placePicture(pic) {
  const rad = Math.PI / 180, ra = pic.ra * rad, dec = pic.dec * rad, th = pic.northCW * rad;
  const d = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];        // to the object
  const east = [-Math.sin(ra), Math.cos(ra), 0];                                                 // the way right ascension grows
  const north = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
  const c = Math.cos(th), s = Math.sin(th);
  // On the sky east is to the LEFT of north, so the picture's right is west when north is up.
  const right = equatorialToGalactic(east.map((e, k) => -c * e + s * north[k]));
  const up = equatorialToGalactic(east.map((e, k) => s * e + c * north[k]));
  const dist = pic.ly / LY_PER_PC, halfW = Math.tan(pic.widthDeg / 2 * rad) * dist, halfH = halfW / pic.aspect;
  const at = equatorialToGalactic(d).map((v) => v * dist);
  // the release's point is at `ref`; the middle of the picture is a step from it
  const dx = (0.5 - pic.ref[0]) * 2 * halfW, dy = (pic.ref[1] - 0.5) * 2 * halfH;
  return { center: at.map((v, k) => v + right[k] * dx + up[k] * dy), right, up, halfW, halfH };
}

/** The words for a black hole: h = { n, m (solar masses), days } from galaxy.json. */
export function holeCaption(h, nearest) {
  return `${h.n} is ${nearest ? 'the nearest black hole in Gaia’s new list' : 'one of the black holes in Gaia’s new list'}. It’s about ${Math.round(h.m)} times the Sun’s mass and gives off no light, so you can’t see it. Gaia found it by the wobble of the star that circles it every ${Math.round(h.days).toLocaleString('en-US')} days.`;
}

/** The caption while the view is centred on the Sun, by how far out the camera is (light-years). */
export function sunCaption(ly) {
  return ly < 1.5 ? 'That’s the Sun from out past the planets. Everything we’ve ever launched is inside that one point of light.'
    : ly < 9 ? 'These are the Sun’s nearest neighbors. Alpha Centauri is 4.3 light-years away, so the light you’d see from it left over four years ago.'
    : ly < 40 ? 'This is the local neighborhood. Sirius, Procyon, Altair and Vega are all within 25 light-years.'
    : ly < 110 ? 'You’d need a telescope to see the Sun from about 60 light-years away. Look for the ring that marks it.'
    : ly < 300 ? 'Our earliest radio broadcasts have only made it about 120 light-years. Nothing past here has heard from us yet.'
    : ly < 900 ? 'Most of the bright stars in Earth’s sky, including the Pleiades and Betelgeuse, are 300 to 900 light-years out.'
    : ly < 4500 ? 'You’re only seeing the galaxy’s brightest stars out here. The faint ones aren’t in this map.'
    : 'This patch of mapped stars is about 25,000 light-years wide. The whole galaxy is four times that.';
}

/** A distance in light-years, for reading: 0.012 · 4.3 · 446 · 12,000 · 163,000 · 2.5 million · 214 million */
export function fmtLy(ly) {
  if (ly >= 999_500) { const m = ly / 1e6; return `${m < 9.95 ? m.toFixed(1) : Math.round(m).toLocaleString('en-US')} million`; }
  if (ly >= 100_000) return (Math.round(ly / 1000) * 1000).toLocaleString('en-US');
  const v = ly < 0.1 ? ly.toFixed(3) : ly < 10 ? ly.toFixed(1) : ly < 1000 ? Math.round(ly) : Math.round(ly / 10) * 10;
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: ly < 0.1 ? 3 : ly < 10 ? 1 : 0 });
}

/** A speed in multiples of light speed, for reading; '' when too slow to be worth saying. */
export function fmtSpeed(timesC) {
  if (!(timesC > 50)) return '';
  const n = timesC >= 1e15 ? `${(timesC / 1e15).toFixed(1)} quadrillion` : timesC >= 1e12 ? `${(timesC / 1e12).toFixed(1)} trillion` : timesC >= 1e9 ? `${(timesC / 1e9).toFixed(1)} billion` : timesC >= 1e6 ? `${(timesC / 1e6).toFixed(1)} million` : Math.round(timesC).toLocaleString('en-US');
  return `moving at ${n} times the speed of light`;
}
