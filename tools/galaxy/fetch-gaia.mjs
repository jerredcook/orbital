// fetch-gaia.mjs — download the star catalogs the Galaxy view is built from, into tools/galaxy/cache/.
//
//   node tools/galaxy/fetch-gaia.mjs        (skips what is already there; then: node tools/galaxy/build-galaxy.mjs)
//
// This fetches the big part: about 414,000 stars from Gaia Data Release 4's main table, by way of the
// Gaia service at ARI Heidelberg (a Gaia partner data centre; ESA's own archive capped anonymous queries
// at 50,000 rows and 60 seconds in the release week, December 2026).  One query at a time, and the run
// stops at the first refusal, error or cut-short answer.  The last query (the luminous far stars) goes
// through the background queue, where it waited 50 minutes on 4 December 2026.
//
// Three small files are fetched by hand, once (each is one request):
//   cache/hygdata_v41.csv           https://github.com/astronexus/HYG-Database  →  hyg/CURRENT/hygdata_v41.csv
//   cache/gaia-nearest-stars.csv    ESA Gaia Archive (https://gea.esac.esa.int/tap-server/tap/sync), ADQL:
//       SELECT TOP 2000 common_name, simbad, hip, source_id, ra, dec, distance_pc, gal_u, gal_v, gal_w, g_mag, bp_rp, sptype, objtype
//       FROM gaiadr4.nearest_stars_dynamics ORDER BY distance_pc
//   cache/gaia-black-holes.csv      the same service:
//       SELECT gaia_black_hole_name, source_id, ra, dec, parallax, parallax_error, m2, m2_lower, m2_upper, m1, period, eccentricity,
//              phot_g_mean_mag, bp_rp, confidence_level, refute_reason FROM gaiadr4.bh_two_body_orbit ORDER BY parallax DESC
// The sky picture (public/galaxy/sky.jpg) is ESA's Gaia DR4 all-sky image in galactic coordinates, 3200×1600,
// saved as a JPEG: https://www.esa.int/ESA_Multimedia/Missions/Gaia  (credit ESA/Gaia/DPAC, CC BY-SA 3.0 IGO).
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'cache', 'gaia');
const TAP = 'https://gaia.ari.uni-heidelberg.de/tap';
const UA = { 'User-Agent': 'orbital-galaxy-build/1 (node)' };
const COLS = 'l, b, parallax, parallax_over_error, phot_g_mean_mag, bp_rp';
const G = 'phot_g_mean_mag', GOOD = 'parallax_over_error > 5';
const SLICES = [
  // every star brighter than G 9.5, in pieces small enough to come straight back
  { name: 'b0', where: `${G} < 7.9 AND ${GOOD}` },
  { name: 'b1', where: `${G} >= 7.9 AND ${G} < 8.5 AND ${GOOD}` },
  { name: 'b2', where: `${G} >= 8.5 AND ${G} < 8.9 AND ${GOOD}` },
  { name: 'b3', where: `${G} >= 8.9 AND ${G} < 9.2 AND ${GOOD}` },
  { name: 'b4', where: `${G} >= 9.2 AND ${G} < 9.5 AND ${GOOD}` },
  // the luminous ones (absolute magnitude under −1) out to G 12 and 4,000 parsecs: slow, so queued
  { name: 'far', queued: true, where: `${G} >= 9.5 AND ${G} < 12 AND parallax > 0.25 AND ${GOOD} AND parallax < POWER(10, (9 - ${G})/5)` },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const form = (extra, where) => ({ method: 'POST', redirect: 'manual', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', MAXREC: '1000000', ...extra, QUERY: `SELECT ${COLS} FROM gaiadr4.gaia_source WHERE ${where}` }) });
const stop = (msg) => { console.error(msg); process.exit(1); };
mkdirSync(OUT, { recursive: true });

for (const { name, where, queued } of SLICES) {
  const file = join(OUT, `${name}.csv`);
  if (existsSync(file)) { console.log(`${name}: already here`); continue; }
  const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 1000);
  let text;
  if (!queued) {
    const res = await fetch(`${TAP}/sync`, { ...form({}, where), signal: AbortSignal.timeout(300000) }).catch((err) => stop(`${name}: ${err.message} after ${secs()} s`));
    text = await res.text();
    if (!res.ok) stop(`${name}: HTTP ${res.status}: ${text.replace(/\s+/g, ' ').slice(0, 300)}`);
  } else {
    const sub = await fetch(`${TAP}/async`, form({ PHASE: 'RUN' }, where));
    const job = sub.headers.get('location');
    if (sub.status !== 303 || !job) stop(`${name}: not accepted, HTTP ${sub.status}`);
    console.log(`${name}: queued as ${job}`);
    let phase = '';
    for (;;) {
      await sleep(15000);
      const r = await fetch(`${job}/phase`, { headers: UA });
      if (!r.ok) stop(`${name}: HTTP ${r.status} asking how it is going`);
      phase = (await r.text()).trim();
      if (!['PENDING', 'QUEUED', 'EXECUTING'].includes(phase)) break;
      if (secs() > 3 * 3600) stop(`${name}: still ${phase} after three hours — it is left in the queue: ${job}`);
    }
    if (phase !== 'COMPLETED') stop(`${name}: ${phase} after ${secs()} s`);
    const res = await fetch(`${job}/results/result`, { headers: UA });
    text = await res.text();
    if (!res.ok) stop(`${name}: HTTP ${res.status} fetching the result`);
  }
  if (!text.startsWith('l,b,')) stop(`${name}: not the table asked for: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
  const rows = text.trimEnd().split('\n').length - 1;
  if (rows >= 1000000 || rows === 20000) stop(`${name}: ${rows} rows — probably cut short at a limit`);
  writeFileSync(file, text);
  console.log(`${name}: ${rows} rows in ${secs()} s`);
}
