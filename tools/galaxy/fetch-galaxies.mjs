// fetch-galaxies.mjs — download the two galaxy catalogs the far end of the star view is built from,
// into tools/galaxy/cache/galaxies/.
//
//   node tools/galaxy/fetch-galaxies.mjs     (skips what is already there; then: node tools/galaxy/build-galaxies.mjs)
//
// Two requests, to the VizieR mirror at the Harvard-Smithsonian Center for Astrophysics.  (The home
// copy at CDS Strasbourg was not answering in December 2026; the mirror holds the same tables.)
//
//   groups.tsv   Tully 2015, "Galaxy Groups: A 2MASS Catalog", AJ 149, 171 — table 5 (VizieR J/AJ/149/171).
//                The 43,000 galaxies of the 2MASS Redshift Survey (Huchra et al. 2012, ApJS 199, 26:
//                every galaxy brighter than K = 11.75 outside the plane of the Milky Way), each with
//                the group it belongs to and that group's velocity.
//   cf3.tsv      Tully, Courtois & Sorce 2016, "Cosmicflows-3", AJ 152, 50 — table 3 (VizieR J/AJ/152/50).
//                17,669 galaxies whose distances were MEASURED (Cepheids, the tip of the red giant
//                branch, supernovae, the Tully-Fisher relation…), not read off a redshift.
//
// The run stops at the first answer that is not a full table.
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'cache', 'galaxies');
const VIZIER = process.env.ORBITAL_VIZIER || 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const UA = { 'User-Agent': 'orbital-galaxy-build/1 (node)' };
const TABLES = [
  { file: 'groups.tsv', source: 'J/AJ/149/171/table5', out: 'PGC,GLON,GLAT,MType,HV,Vls,Vcmba,Kmag,Nest,Nmb,PGC1,Dist,<Vcmba>,sigP', atLeast: 40000 },
  { file: 'cf3.tsv', source: 'J/AJ/152/50/table3', out: 'PGC,Dist,r_Dist,o_Dist,e_DM,GLON,GLAT,MType,Bmag,Ksmag,HV,Vcmba,Name', atLeast: 17000 },
];

mkdirSync(OUT, { recursive: true });
for (const t of TABLES) {
  const path = join(OUT, t.file);
  if (existsSync(path)) { console.log(`${t.file}: already here`); continue; }
  const url = `${VIZIER}?${new URLSearchParams({ '-source': t.source, '-out.max': 'unlimited', '-out': t.out })}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) { console.error(`${t.file}: HTTP ${res.status} — stopping`); process.exit(1); }
  const text = await res.text();
  const rows = text.split('\n').filter((l) => /^\s*\d/.test(l)).length;
  if (rows < t.atLeast) { console.error(`${t.file}: only ${rows} rows, expected at least ${t.atLeast} — stopping, nothing written`); process.exit(1); }
  writeFileSync(path, text);
  console.log(`${t.file}: ${rows.toLocaleString('en-US')} rows`);
}
