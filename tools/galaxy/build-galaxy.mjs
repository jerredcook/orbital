// build-galaxy.mjs — the star files: public/galaxy/stars.bin and galaxy.json for the Galaxy view,
// and sky-stars.bin (the naked-eye and binocular stars) for the System view's sky.
//
//   node tools/galaxy/build-galaxy.mjs            (reads tools/galaxy/cache/, writes public/galaxy/)
//
// What goes in, and where it comes from (tools/galaxy/fetch-gaia.mjs fetches the Gaia slices and says where the rest comes from):
//   cache/gaia/b*.csv, far.csv        Gaia DR4 gaia_source, by way of ARI Heidelberg: every star brighter than
//                                     G 9.5 with a parallax good to 20%, and the luminous ones (absolute
//                                     magnitude under −1) out to G 12.  near.csv (all within 25 pc) if present.
//   cache/gaia-nearest-stars.csv      Gaia DR4 nearest_stars_dynamics: the 359 named objects within ~10 parsecs
//   cache/gaia-black-holes.csv        Gaia DR4 bh_two_body_orbit: the named black holes
//   cache/hygdata_v41.csv             HYG 4.1: star names; and the stars Gaia has no distance for (the brightest)
//
// Positions are parsecs in the galactic frame (x to the galactic centre, z to the galactic north pole).
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeStars, decodeStars } from '../../src/galaxy-data.js';
const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.GALAXY_CACHE || join(HERE, 'cache');
const OUT = process.env.GALAXY_OUT || join(HERE, '..', '..', 'public', 'galaxy');
const [HYG, ARI, NEAREST, HOLES] = [join(CACHE, 'hygdata_v41.csv'), join(CACHE, 'gaia'), join(CACHE, 'gaia-nearest-stars.csv'), join(CACHE, 'gaia-black-holes.csv')];
for (const f of [HYG, ARI, NEAREST, HOLES]) if (!existsSync(f)) { console.error(`missing ${f} — see tools/galaxy/fetch-gaia.mjs`); process.exit(1); }
function readCsv(file) {
  const csv = readFileSync(file, 'utf8'), rows = [];
  let f = '', row = [], q = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (q) { if (c === '"') { if (csv[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const RAD = Math.PI / 180, ARCSEC = RAD / 3600;
// J2000 equatorial → galactic
const R = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
const toGal = (v) => R.map((m) => m[0] * v[0] + m[1] * v[1] + m[2] * v[2]);
// Gaia's BP−RP colour → roughly the B−V index the page tints by (the Sun: 0.82 → 0.65; red dwarfs level off)
const bv = (bpRp, missing) => (bpRp === '' ? missing : Number(bpRp) < 1.6 ? Number(bpRp) / 1.26 : Math.min(2.0, 1.27 + (Number(bpRp) - 1.6) * 0.25));
const len = (v) => Math.hypot(v[0], v[1], v[2]);

// ---- Gaia's main table ----
const gaia = [];
const tally = {};
for (const f of readdirSync(ARI).filter((n) => /^(b\d+|far|near)\.csv$/.test(n)).sort()) {
  const lines = readFileSync(join(ARI, f), 'utf8').trimEnd().split('\n'); let n = 0;
  for (let i = 1; i < lines.length; i++) {
    const [l, b, plx, poe, g, bpRp] = lines[i].split(',');
    const G = Number(g), p = Number(plx);
    if (!(p > 0) || !(Number(poe) > 5) || g === '') continue;
    if (f === 'near.csv' && G < 9.5) continue;                        // those are in the bright slices already
    if (p < 0.25) continue;                                           // the map stops at 4,000 parsecs: past that a bright star's distance is mostly noise
    const d = 1000 / p, cb = Math.cos(b * RAD), u = [cb * Math.cos(l * RAD), cb * Math.sin(l * RAD), Math.sin(b * RAD)];
    gaia.push({ u, d, p: u.map((v) => v * d), G, M: G - 5 * Math.log10(d) + 5, ci: bv(bpRp, G > 12 ? 2.0 : 0.65), name: '' }); n++;
  }
  tally[f] = n;
}
const hasNear = existsSync(join(ARI, 'near.csv'));
// a grid on the unit sphere, to find the Gaia stars near a direction
const CELL = 0.002, key = (u) => `${Math.floor(u[0] / CELL)},${Math.floor(u[1] / CELL)},${Math.floor(u[2] / CELL)}`;
const grid = new Map();
gaia.forEach((s, i) => { const k = key(s.u); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
const around = (u) => { const o = [], c = u.map((v) => Math.floor(v / CELL)); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const g = grid.get(`${c[0] + a},${c[1] + b},${c[2] + e}`); if (g) o.push(...g); } return o; };

// ---- HYG: each star is looked for in Gaia (moved along its proper motion from 2000 to Gaia's date, 2017.5) ----
const hygKept = [], taken = new Set();
const h = { rows: 0, noDist: 0, matched: 0, named: 0, keptBright: 0, keptNamed: 0, keptNear: 0, dropped: 0 };
for (const r of readCsv(HYG)) {
  h.rows++;
  const dist = Number(r.dist), x = Number(r.x), y = Number(r.y), z = Number(r.z), absmag = Number(r.absmag), V = Number(r.mag);
  if (r.proper === 'Sol') { hygKept.unshift({ p: [0, 0, 0], M: absmag, ci: 0.656, name: 'Sun' }); continue; }
  const pmra = Number(r.pmra) || 0, pmdec = Number(r.pmdec) || 0, YEARS = 17.5;
  const dec = (Number(r.dec) + pmdec * YEARS / 3.6e6) * RAD, ra = (Number(r.ra) * 15 + pmra * YEARS / 3.6e6 / Math.max(0.01, Math.cos(Number(r.dec) * RAD))) * RAD;
  const u = toGal([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]);
  const tol = (10 + 0.2 * Math.hypot(pmra, pmdec) * YEARS / 1000) * ARCSEC;
  let best = null;
  for (const i of around(u)) {
    if (taken.has(i)) continue;
    const s = gaia[i], ang = Math.acos(Math.min(1, s.u[0] * u[0] + s.u[1] * u[1] + s.u[2] * u[2])), dm = Math.abs(s.G - V);
    if (((ang < tol && dm < 2) || (ang < 5 * ARCSEC && dm < 4)) && (!best || ang < best.ang)) best = { i, ang };
  }
  if (best) { taken.add(best.i); h.matched++; if (r.proper) { gaia[best.i].name = r.proper; h.named++; } continue; }
  if (!(dist < 99999) || ![x, y, z, absmag].every(Number.isFinite)) { h.noDist++; continue; }   // 100000 = no measured distance
  // Not in the Gaia sample.  Kept if Gaia could not have supplied it: the bright stars (Gaia gives no distance
  // for the very brightest), anything with a name, and — when the 25-parsec Gaia list is absent — the near ones.
  const why = V < 6.5 ? 'keptBright' : r.proper ? 'keptNamed' : (!hasNear && dist < 25) ? 'keptNear' : null;
  if (!why) { h.dropped++; continue; }
  h[why]++;
  hygKept.push({ p: toGal([x, y, z]), M: absmag, ci: r.ci === '' ? 0.6 : Number(r.ci), name: r.proper });
}
// A kept HYG star that sits on a Gaia star after all (same spot, distance and brightness: the match above
// missed it, usually because another HYG entry for the same star took the Gaia star first) is a double: drop it.
let doubles = 0;
for (let k = hygKept.length - 1; k > 0; k--) {
  const s = hygKept[k], d = len(s.p), u = s.p.map((v) => v / d);
  if (around(u).some((i) => { const g = gaia[i]; return Math.acos(Math.min(1, g.u[0] * u[0] + g.u[1] * u[1] + g.u[2] * u[2])) < (d < 30 ? 90 : 20) * ARCSEC && Math.abs(g.d / d - 1) < 0.15 && Math.abs(g.M - s.M) < 1; })) { if (s.name) continue; hygKept.splice(k, 1); doubles++; }
}
const base = [...hygKept, ...gaia];           // the Sun is first

// ---- Gaia's nearest stars (several rows a star, one per kind of fit: the first is kept) ----
const seen = new Set(), near = [];
for (const r of readCsv(NEAREST)) {
  if (seen.has(r.source_id)) continue; seen.add(r.source_id);
  const p = [Number(r.gal_u), Number(r.gal_v), Number(r.gal_w)], d = Number(r.distance_pc), g = Number(r.g_mag);
  if (![...p, d, g].every(Number.isFinite) || !(d > 0) || r.g_mag === '') continue;
  near.push({ p, M: g - 5 * Math.log10(d) + 5, ci: bv(r.bp_rp, 2.0), name: r.common_name || r.simbad });
}
// Each takes the place of its entry in the list so far: the same direction, about the same distance and
// brightness.  One for one, so a bright star Gaia leaves out (Sirius A) is not removed by its faint companion.
const local = base.map((s, i) => ({ s, i, d: len(s.p) })).filter((x) => x.i > 0 && x.d < 14);
const gone = new Set();
let replaced = 0, keptName = 0;
for (const n of [...near].sort((a, b) => a.M - b.M)) {
  const d = len(n.p);
  let best = null;
  for (const x of local) {
    if (gone.has(x.i) || Math.abs(x.d / d - 1) > 0.25 || Math.abs(x.s.M - n.M) > 3) continue;
    const ang = Math.acos(Math.min(1, (x.s.p[0] * n.p[0] + x.s.p[1] * n.p[1] + x.s.p[2] * n.p[2]) / (x.d * d))) / RAD;
    if (ang < 0.3 && (!best || ang < best.ang)) best = { x, ang };
  }
  if (best) { gone.add(best.x.i); replaced++; if (best.x.s.name) { n.name = best.x.s.name; keptName++; } }
}

// ---- Gaia's black holes: the named ones ----
const holes = [];
for (const r of readCsv(HOLES)) {
  if (!r.gaia_black_hole_name || r.refute_reason || !(Number(r.parallax) > 0)) continue;
  const d = 1000 / Number(r.parallax), ra = Number(r.ra) * RAD, dec = Number(r.dec) * RAD, g = Number(r.phot_g_mean_mag);
  holes.push({ p: toGal([d * Math.cos(dec) * Math.cos(ra), d * Math.cos(dec) * Math.sin(ra), d * Math.sin(dec)]), M: g - 5 * Math.log10(d) + 5, ci: bv(r.bp_rp, 0.8),
    hole: { n: r.gaia_black_hole_name, m: Number(r.m2), lo: Number(r.m2_lower), hi: Number(r.m2_upper), days: Number(r.period), ecc: Number(r.eccentricity) || 0 } });
}
holes.sort((a, b) => len(a.p) - len(b.p));
// the star that circles a hole may be in the main sample too: drop that copy
const holeDup = new Set();
for (const hl of holes) { const d = len(hl.p), u = hl.p.map((v) => v / d); for (const i of around(u)) { const s = gaia[i]; if (Math.acos(Math.min(1, s.u[0] * u[0] + s.u[1] * u[1] + s.u[2] * u[2])) < 3 * ARCSEC) holeDup.add(s); } }

// ---- places to fly to that are not one star: the Pleiades, as the middle of the cluster's stars ----
const alc = gaia.find((s) => s.name === 'Alcyone');
const members = alc ? gaia.filter((s) => s.G > 4.5 && Math.abs(1000 / s.d - 7.38) < 0.35 && Math.acos(Math.min(1, s.u[0] * alc.u[0] + s.u[1] * alc.u[1] + s.u[2] * alc.u[2])) < 1.6 * RAD) : [];
const places = members.length > 10 ? { Pleiades: [0, 1, 2].map((k) => +(members.reduce((a, s) => a + s.p[k], 0) / members.length).toFixed(3)) } : {};

// ---- pack ----
// The star that circles a black hole is drawn by the view itself (with the hole), so it is not in the star list.
const stars = [...base.filter((s, i) => !gone.has(i) && !holeDup.has(s)), ...near];
const names = [];
stars.forEach((s, i) => { if (s.name) names.push([i, s.name]); });
const r3 = (v) => +v.toFixed(3);
const bh = holes.map((x) => ({ n: x.hole.n, p: x.p.map(r3), m: +x.hole.m.toFixed(1), lo: +x.hole.lo.toFixed(1), hi: +x.hole.hi.toFixed(1), days: Math.round(x.hole.days), ecc: +x.hole.ecc.toFixed(2), starM: +x.M.toFixed(1), starCi: +x.ci.toFixed(2) }));
const counts = { stars: stars.length, gaia: gaia.length - holeDup.size - [...gone].filter((i) => i >= hygKept.length).length, gaiaNearest: near.length, hyg: hygKept.length - [...gone].filter((i) => i < hygKept.length).length, holes: bh.length };
const bin = encodeStars(stars);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'stars.bin'), Buffer.from(bin));
// The System view's sky: the stars brighter than magnitude 8 as seen from the Sun (the Sun itself left out).
const skyStars = stars.filter((s) => { const d = len(s.p); return d > 0 && s.M + 5 * Math.log10(d) - 5 < 8; });
writeFileSync(join(OUT, 'sky-stars.bin'), Buffer.from(encodeStars(skyStars)));
writeFileSync(join(OUT, 'galaxy.json'), JSON.stringify({
  about: 'Stars for the Galaxy view (src/galaxy.js). Built by tools/galaxy/build-galaxy.mjs. Positions are parsecs in the galactic frame.',
  credit: 'ESA/Gaia/DPAC, Gaia Data Release 4 (via ARI Heidelberg). Star names and the brightest stars: HYG 4.1, astronexus.com, CC BY-SA 4.0.',
  counts, places, holes: bh, names,
}) + '\n');

// ---- report ----
const ly = (s) => (len(s.p) * 3.26156).toFixed(1);
console.log(stars.length, 'stars:', JSON.stringify(counts), '|', names.length, 'named', '|', 'stars.bin', (bin.byteLength / 1e6).toFixed(2), 'MB', '| sky-stars.bin', skyStars.length, 'stars');
{ // read it back: every star within a hair of where it was put
  const back = decodeStars(bin); let worst = 0;
  stars.forEach((s, i) => { const d = len(s.p) || 1; worst = Math.max(worst, Math.hypot(back.pos[3 * i] - s.p[0], back.pos[3 * i + 1] - s.p[1], back.pos[3 * i + 2] - s.p[2]) / d); });
  console.log('read back:', back.count, 'stars; worst position error', (worst * 100).toFixed(3) + '% of the distance');
}
console.log('Gaia slices:', JSON.stringify(tally));
console.log('HYG:', JSON.stringify(h), '| doubles dropped afterwards:', doubles);
console.log('Pleiades:', members.length, 'stars, middle at', places.Pleiades ? (len(places.Pleiades) * 3.26156).toFixed(0) + ' ly' : '—');
console.log('nearest-stars table:', near.length, '— replaced an entry:', replaced, '(kept its name:', keptName, ')');
const nearSet = new Set(near), src = (s) => (s.u ? 'Gaia' : nearSet.has(s) ? 'Gaia nearest' : 'HYG');
for (const n of ['Sun', 'Rigil Kentaurus', 'Proxima Centauri', "Barnard's Star", 'Sirius', 'Procyon', 'Vega', 'Arcturus', 'Polaris', 'Alcyone', 'Atlas', 'Electra', 'Betelgeuse', 'Rigel', 'Deneb', 'Antares', 'Canopus']) {
  const e = names.filter((q) => q[1] === n); console.log(' ', n.padEnd(17), e.length ? e.map((q) => `${ly(stars[q[0]])} ly, M ${stars[q[0]].M.toFixed(2)}, ${src(stars[q[0]])}`).join(' ; ') : '— MISSING');
}
// doubles: two entries nearly on top of each other and about as bright, within 30 pc
const close = stars.map((s, i) => ({ s, i, d: len(s.p) })).filter((x) => x.d > 0 && x.d < 30).sort((a, b) => a.s.p[0] - b.s.p[0]);
let dup = 0; const ex = [];
for (let a = 0; a < close.length; a++) for (let b = a + 1; b < close.length && close[b].s.p[0] - close[a].s.p[0] < 0.3; b++) {
  const A = close[a], B = close[b], cos = (A.s.p[0] * B.s.p[0] + A.s.p[1] * B.s.p[1] + A.s.p[2] * B.s.p[2]) / (A.d * B.d);
  if (Math.acos(Math.min(1, cos)) < 60 * ARCSEC && Math.abs(A.s.M - B.s.M) < 0.7 && src(A.s) !== src(B.s)) { dup++; if (ex.length < 6) ex.push(`${A.s.name || '?'}(${src(A.s)} ${ly(A.s)}) ~ ${B.s.name || '?'}(${src(B.s)} ${ly(B.s)})`); }
}
console.log('possible doubles within 30 pc (different sources, same spot, same brightness):', dup, ex.join(' | '));
const shells = [10, 30, 100, 300, 1000, 3000, 1e9].map((lim, k, a) => `${k ? a[k - 1] : 0}–${lim < 1e9 ? lim : '∞'} pc: ${stars.filter((s) => len(s.p) < lim && len(s.p) >= (k ? a[k - 1] : 0)).length}`);
console.log('by distance:', shells.join(' · '));
console.log('black holes:', bh.length, '—', bh.slice(0, 3).map((x) => `${x.n} ${Math.round(len(x.p) * 3.26156)} ly`).join(' | '), '| copies removed from the main sample:', holeDup.size);
