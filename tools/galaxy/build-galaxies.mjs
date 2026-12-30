// build-galaxies.mjs — make public/galaxy/galaxies.bin and galaxies.json, the galaxies out to
// 300 million light-years, from the two catalogs tools/galaxy/fetch-galaxies.mjs downloads.
//
//   node tools/galaxy/build-galaxies.mjs
//
// WHICH GALAXIES.  Every galaxy of the 2MASS Redshift Survey (brighter than K = 11.75; none within
// 5° of the plane of the Milky Way, which hides them) as grouped by Tully 2015, plus the galaxies of
// Cosmicflows-3 the survey lacks (the Magellanic Clouds, Andromeda, Triangulum and the nearby
// dwarfs), out to 300 million light-years.  And the Milky Way, first, at the middle.
//
// HOW FAR EACH ONE IS.  Two ways, and each group of galaxies gets the better of them:
//   • from its redshift: the group's velocity (Tully's, in the frame of the cosmic background, adjusted)
//     divided by the Hubble constant, 75 km/s per megaparsec.  Wrong by however fast the group is
//     really moving — some 300 km/s, so about 4 megaparsecs, near or far;
//   • measured: the Cosmicflows-3 distances of the group's members, averaged, each weighted by the
//     error the catalog gives it (5% for a Cepheid distance, 20% and more for the Tully-Fisher
//     relation).  Better than the redshift when the group is near, or has many measured members.
//     (That is how Andromeda, which is coming toward us, gets a distance.)  Cosmicflows-3 prints a
//     group distance of its own, but its groups are not always the survey's: it puts the Whirlpool's
//     companion in a nearer cloud of galaxies.
//   A galaxy of Cosmicflows-3 that the survey lacks gets its own measured distance, or the redshift
//   one if that is better.
//
// DEPTH INSIDE A GROUP.  Both ways give one distance for a whole group, which would draw every cluster
// as a flat plate facing us.  Where each member lies across the sky is real.  How deep it lies inside
// its group is not measured, so members are spread in depth as widely as they are spread across the
// sky (the same scatter, drawn from a generator seeded by the galaxy's catalog number, so the file
// builds the same every time).  A group's brightest member stays at the group's distance, and a
// member whose own distance is known more finely than the group is deep sits at its own.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeGalaxies, decodeGalaxies, H0, EDGE_MPC } from '../../src/cosmos-data.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.GALAXY_CACHE || join(HERE, 'cache', 'galaxies');
const OUT = process.env.GALAXY_OUT || join(HERE, '..', '..', 'public', 'galaxy');
const PECULIAR = 300;                              // km/s: how far off a redshift distance is, typically
const HUBBLE_ERR = PECULIAR / H0;                  // …which is this many megaparsecs, at any distance

function table(file) {
  const lines = readFileSync(join(CACHE, file), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  const head = lines[0].split('\t'), rows = [];
  for (const l of lines.slice(3)) { const f = l.split('\t'); if (f.length === head.length) rows.push(Object.fromEntries(head.map((h, i) => [h, f[i].trim()]))); }
  return rows;
}
const num = (s) => (s === '' || s == null ? null : Number(s));
const rad = Math.PI / 180;
const unit = (l, b) => [Math.cos(b * rad) * Math.cos(l * rad), Math.cos(b * rad) * Math.sin(l * rad), Math.sin(b * rad)];
const apart = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));   // radians
// a repeatable bell-curve number from a catalog number
function bell(seed) {
  let s = (seed * 2654435761) >>> 0;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s + 0.5) / 4294967296; };
  next(); next();
  const g = Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
  return Math.max(-2.5, Math.min(2.5, g));
}

const survey = table('groups.tsv'), cf3 = table('cf3.tsv');
const measured = new Map();                        // PGC → { d (Mpc), n (measurements behind it), name, ... }
for (const r of cf3) {
  const d = num(r.Dist), eDM = num(r.e_DM) || 0.5;
  // an error of e in distance modulus is an error of e × ln(10)/5 in the logarithm of the distance
  if (d > 0) measured.set(Number(r.PGC), { d, s: eDM * Math.LN10 / 5, name: r.Name, l: num(r.GLON), b: num(r.GLAT), t: num(r.MType), K: num(r.Ksmag), B: num(r.Bmag), hv: num(r.HV), vcmb: num(r.Vcmba) });
}
const better = (m) => m && m.s * m.d < HUBBLE_ERR;       // is this measured distance finer than a redshift one?

// ---- the survey's galaxies, group by group ----
const nests = new Map();
for (const r of survey) { const k = r.Nest === '0' || r.Nest === '' ? `solo${r.PGC}` : r.Nest; if (!nests.has(k)) nests.set(k, []); nests.get(k).push(r); }
const out = [], seen = new Set();
let nMeasured = 0, nRedshift = 0, nGroups = 0;
for (const members of nests.values()) {
  // the group's measured distance: its measured members' distances, averaged as logarithms (the errors are in proportion), finest heaviest
  const got = members.map((r) => measured.get(Number(r.PGC))).filter(Boolean);
  const w = got.reduce((a, m) => a + 1 / (m.s * m.s), 0);
  const best = got.length ? { d: Math.exp(got.reduce((a, m) => a + Math.log(m.d) / (m.s * m.s), 0) / w), s: 1 / Math.sqrt(w) } : null;
  const useMeasured = better(best);
  const D = useMeasured ? best.d : num(members[0]['<Vcmba>']) / H0;
  if (!(D > 0) || D > EDGE_MPC) continue;
  if (members.length > 1) nGroups++;
  // how wide the group is on the sky, as a length: the depth scatter
  const dirs = members.map((r) => unit(num(r.GLON), num(r.GLAT)));
  const mid = [0, 1, 2].map((k) => dirs.reduce((a, d) => a + d[k], 0)), ml = Math.hypot(...mid) || 1; for (let k = 0; k < 3; k++) mid[k] /= ml;
  const sigma = members.length < 2 ? 0 : Math.sqrt(dirs.reduce((a, d) => a + apart(d, mid) ** 2, 0) / dirs.length / 2) * D;
  const brightest = Number(members[0].PGC1);
  for (const r of members) {
    const pgc = Number(r.PGC), K = num(r.Kmag), own = measured.get(pgc);
    const fine = own && own.s * own.d < Math.max(sigma, 0.3);        // its own distance, known more finely than the group is deep
    const d = fine ? own.d : Math.max(0.02, D + (pgc === brightest ? 0 : sigma * bell(pgc)));
    if (d > EDGE_MPC) continue;
    seen.add(pgc);
    out.push({ pgc, l: num(r.GLON), b: num(r.GLAT), mpc: d, M: K - 5 * Math.log10(d) - 25, t: num(r.MType) > 10 ? null : num(r.MType), hv: num(r.HV), K, name: measured.get(pgc)?.name || '' });
    if (useMeasured || fine) nMeasured++; else nRedshift++;
  }
}
// ---- the measured galaxies the survey does not have ----
let nAdded = 0;
for (const [pgc, m] of measured) {
  if (seen.has(pgc) || m.l == null) continue;
  const d = better(m) ? m.d : m.vcmb > 0 ? m.vcmb / H0 : null;
  if (!(d > 0) || d > EDGE_MPC) continue;
  const K = m.K != null ? m.K : m.B != null ? m.B - 2.8 : null;      // no infrared brightness: a typical blue-minus-infrared colour for a small galaxy
  if (K == null) continue;
  out.push({ pgc, l: m.l, b: m.b, mpc: d, M: K - 5 * Math.log10(d) - 25, t: m.t, hv: m.hv, K, name: m.name });
  nAdded++; if (better(m)) nMeasured++; else nRedshift++;
}
out.sort((a, b) => a.mpc - b.mpc);

// ---- the ones with names ----
// Found by the name Cosmicflows-3 gives, or by where they are in the sky (galactic longitude, latitude).
const NAMED = [
  ['Large Magellanic Cloud', { name: 'LMC' }], ['Small Magellanic Cloud', { name: 'SMC' }],
  ['Barnard’s Galaxy', { at: [25.34, -18.40] }],
  ['Andromeda Galaxy', { name: 'NGC0224' }], ['Triangulum Galaxy', { name: 'NGC0598' }], ['WLM', { at: [75.86, -73.62] }], ['NGC 300', { at: [299.21, -79.42] }], ['NGC 55', { at: [332.88, -75.73] }],
  ['NGC 4214', { at: [160.25, 78.07] }], ['NGC 2403', { at: [150.57, 29.19] }], ['NGC 247', { at: [113.95, -83.56] }],
  ['Sculptor Galaxy', { at: [97.36, -87.96] }], ['NGC 7793', { at: [4.52, -77.17] }], ['M81', { name: 'NGC3031' }], ['Cigar Galaxy', { at: [141.41, 40.57] }], ['Centaurus A', { name: 'NGC5128' }],
  ['NGC 4945', { at: [305.27, 13.34] }], ['M83', { at: [314.58, 31.97] }], ['NGC 1313', { at: [283.36, -44.64] }], ['NGC 4449', { at: [136.85, 72.40] }], ['NGC 3621', { at: [281.21, 26.10] }], ['Pinwheel Galaxy', { at: [102.04, 59.77] }], ['Whirlpool Galaxy', { at: [104.85, 68.56] }],
  ['M106', { at: [138.32, 68.84] }], ['M66', { at: [241.96, 64.42] }], ['NGC 2903', { at: [208.71, 44.54] }], ['NGC 6744', { at: [332.22, -26.15] }], ['M96', { at: [234.44, 57.01] }], ['M95', { at: [233.95, 56.37] }], ['NGC 1512', { at: [248.67, -48.17] }], ['NGC 1433', { at: [255.69, -51.20] }], ['Needle Galaxy', { at: [230.76, 86.44] }],
  ['Sombrero Galaxy', { at: [298.46, 51.15] }], ['NGC 2841', { at: [166.94, 44.15] }], ['M99', { at: [270.43, 75.19] }], ['Virgo Cluster', { at: [283.78, 74.49] }],
  ['M100', { at: [271.14, 76.90] }], ['NGC 1566', { at: [264.31, -43.39] }], ['NGC 1672', { at: [268.78, -38.99] }], ['NGC 1232', { at: [208.77, -57.81] }],
  ['Fornax Cluster', { at: [236.72, -53.64] }], ['Fornax A', { at: [240.16, -56.69] }], ['Antennae Galaxies', { name: 'NGC4038' }],
  ['Black Eye Galaxy', { at: [315.682, 84.423] }], ['NGC 7090', { at: [341.297, -45.385] }], ['NGC 2683', { at: [190.454, 38.761] }], ['M60', { at: [295.874, 74.318] }], ['NGC 4302', { at: [272.518, 75.683] }],
  ['NGC 5866', { at: [92.034, 52.489] }], ['NGC 5584', { at: [345.114, 54.856] }], ['NGC 7049', { at: [350.371, -44.061] }], ['NGC 1309', { at: [202.202, -53.157] }], ['NGC 2623', { at: [198.840, 33.973] }],
  ['NGC 1792', { at: [241.695, -36.453] }], ['NGC 2283', { at: [228.671, -9.381] }], ['NGC 3169', { at: [238.202, 45.647] }], ['NGC 2566', { at: [245.549, 5.878] }],
  ['NGC 1705', { at: [261.078, -38.744] }], ['NGC 7331', { at: [93.722, -20.724] }], ['NGC 4522', { at: [288.934, 71.562] }], ['NGC 4402', { at: [278.786, 74.785] }], ['NGC 4526', { at: [290.159, 70.138] }],
  ['NGC 2775', { at: [223.266, 33.988] }], ['NGC 7714', { at: [88.220, -55.565] }], ['NGC 2207', { at: [228.684, -17.008] }],
  ['NGC 2787', { at: [144.046, 38.047] }], ['NGC 3511', { at: [272.900, 33.408] }], ['NGC 4388', { at: [279.122, 74.335] }], ['NGC 4639', { at: [294.294, 75.985] }],
  ['NGC 4051', { at: [148.876, 70.088] }], ['NGC 5248', { at: [335.927, 68.747] }], ['NGC 4394', { at: [268.216, 79.324] }], ['NGC 3810', { at: [252.944, 67.216] }], ['NGC 4689', { at: [299.073, 76.607] }], ['NGC 4571', { at: [287.528, 76.657] }],
  ['NGC 5907', { at: [91.584, 51.088] }], ['NGC 2336', { at: [133.960, 28.217] }], ['NGC 5728', { at: [337.324, 38.099] }], ['NGC 3147', { at: [136.290, 39.463] }],
  ['NGC 4618', { at: [130.561, 75.835] }], ['NGC 2500', { at: [168.001, 31.565] }], ['NGC 4753', { at: [303.421, 61.671] }], ['NGC 5921', { at: [8.122, 47.940] }], ['NGC 5806', { at: [359.089, 50.197] }], ['NGC 6000', { at: [343.299, 19.166] }],
  ['NGC 3583', { at: [158.117, 61.629] }], ['NGC 7541', { at: [82.842, -50.655] }], ['NGC 5468', { at: [334.867, 52.695] }], ['NGC 976', { at: [152.836, -35.870] }], ['NGC 7038', { at: [352.327, -43.575] }],
  ['NGC 3628', { at: [240.85, 64.78] }], ['NGC 4438', { at: [280.35, 74.83] }], ['NGC 4535', { at: [290.07, 70.64] }], ['NGC 3981', { at: [285.57, 41.10] }], ['NGC 7727', { at: [70.94, -67.61] }], ['NGC 6902', { at: [356.87, -34.68] }],
  ['NGC 4650A', { at: [301.58, 22.14] }], ['NGC 3256', { at: [277.37, 11.73] }], ['NGC 7469', { at: [83.10, -45.47] }], ['NGC 7252', { at: [28.44, -56.15] }], ['Arp 220', { at: [36.63, 53.03] }], ['IC 1623', { at: [145.20, -79.66] }],
  ['Centaurus Cluster', { at: [302.40, 21.56] }], ['Hydra Cluster', { name: 'NGC3311' }], ['Perseus Cluster', { name: 'NGC1275' }],
  ['Stephan’s Quintet', { at: [93.25, -20.98] }],          // NGC 7318, the pair at its middle (NGC 7320, the nearer one in front, has its own dot)
];
const names = [[0, 'Milky Way']];
console.log('named galaxies (check each against what it should be):');
for (const [label, how] of NAMED) {
  let i = -1;
  if (how.name) i = out.findIndex((g) => g.name === how.name);
  else { const want = unit(...how.at); let near = 0.05 * rad; out.forEach((g, k) => { const a = apart(unit(g.l, g.b), want); if (a < near) { near = a; i = k; } }); }
  if (i < 0) { console.error(`  ✗ ${label}: not found`); process.exitCode = 1; continue; }
  const g = out[i];
  names.push([i + 1, label]);                      // +1: the Milky Way goes in first
  console.log(`  ${label.padEnd(24)} PGC ${String(g.pgc).padEnd(7)} ${(g.mpc * 3.26156).toFixed(g.mpc < 3 ? 2 : 1).padStart(6)} million ly   v ${String(g.hv).padStart(5)} km/s   K ${g.K?.toFixed(2)}   M ${g.M.toFixed(1)}`);
}

const all = [{ l: 0, b: 0, kpc: 0, M: -24.0, t: 4 }, ...out.map((g) => ({ l: g.l, b: g.b, kpc: g.mpc * 1000, M: g.M, t: g.t }))];
const buf = encodeGalaxies(all);
const back = decodeGalaxies(buf);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'galaxies.bin'), Buffer.from(buf));
writeFileSync(join(OUT, 'galaxies.json'), `${JSON.stringify({
  counts: { galaxies: back.count, measured: nMeasured, fromRedshift: nRedshift, groups: nGroups, notInTheSurvey: nAdded },
  h0: H0, edgeLy: Math.round(EDGE_MPC * 3.26156e6),
  names,
})}\n`);
console.log(`${back.count.toLocaleString('en-US')} galaxies (${nMeasured.toLocaleString('en-US')} with a measured distance, ${nRedshift.toLocaleString('en-US')} from a redshift; ${nGroups.toLocaleString('en-US')} groups; ${nAdded} not in the survey) → ${buf.byteLength.toLocaleString('en-US')} bytes`);
