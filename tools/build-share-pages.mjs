// build-share-pages.mjs — write the share pages into the built site (dist/).
//
//   npm run build          (this runs by itself straight after, as `postbuild`)
//   node tools/build-share-pages.mjs [folder]     (by hand, into dist/ or another folder)
//
// One page for each telescope picture in the star view, one for each of a few well-known spacecraft, a
// gallery, and sitemap.xml: see tools/share/render.mjs for why.  The pages are made from the app's own data
// each build, so they are never committed.  Their pictures are: the preview cards and thumbnails in
// public/galaxy/cards and public/galaxy/thumbs, and the spacecraft cards in public/share, all made by
// tools/make-share-cards.mjs and committed.  A picture with no card stops the build, because its page
// would go out with a broken preview.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AKA, PICTURES, STOPS } from '../src/galaxy-data.js';
import { galleryPage, pictureEntries, picturePage, sitePaths, sitemapXml, spacecraftIndexPage, spacecraftPage } from './share/render.mjs';
import { siteFacts } from './share/numbers.mjs';
import { orbitFromTle, picturesFrom, spacecraft } from './share/spacecraft.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || join(ROOT, 'dist'));
if (!existsSync(join(OUT, 'index.html'))) { console.error(`build-share-pages: ${OUT} has no built site in it (run \`npm run build\`)`); process.exit(1); }

const put = (path, text) => { const f = join(OUT, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
const entries = pictureEntries(PICTURES, STOPS, AKA);

const missing = [];
for (const e of entries) for (const kind of ['cards', 'thumbs']) if (!existsSync(join(OUT, 'galaxy', kind, `${e.id}.jpg`))) missing.push(`galaxy/${kind}/${e.id}.jpg`);

// How high the three satellites fly, how many Starlinks there are and how many objects are in orbit all come
// from the four lists this build publishes, and the number of stars from the star view's own file.  With one
// of them missing, the pages say the same thing without the number.
const list = (name) => { try { return readFileSync(join(OUT, 'data', `${name}.tle`), 'utf8'); } catch { return ''; } };
const objects = (text) => (text.match(/^1 /gm) || []).length;
const tle = list('active');
const counts = { active: objects(tle), inactive: objects(list('inactive')), rocketBodies: objects(list('rocketbodies')), debris: objects(list('debris')) };
let stars = 0;
try { stars = JSON.parse(readFileSync(join(OUT, 'galaxy', 'galaxy.json'), 'utf8')).counts.stars; } catch { /* no star file: the pages say "real stars" without a count */ }
const about = siteFacts({ counts, stars, pictures: entries.length });
const crafts = spacecraft({
  hubble: picturesFrom(STOPS, 'Hubble'), webb: picturesFrom(STOPS, 'Webb'),
  starlinks: (tle.match(/^STARLINK/gm) || []).length, counts,
  orbits: { iss: orbitFromTle(tle, 25544), hubble: orbitFromTle(tle, 20580), tiangong: orbitFromTle(tle, 48274) },
});
for (const s of crafts) if (!existsSync(join(OUT, 'share', `${s.slug}.jpg`))) missing.push(`share/${s.slug}.jpg`);

if (missing.length) {
  console.error(`build-share-pages: ${missing.length} picture(s) missing, so their pages would have no preview:\n  ${missing.slice(0, 12).join('\n  ')}${missing.length > 12 ? '\n  …' : ''}\nMake them with: node tools/make-share-cards.mjs`);
  process.exit(1);
}

for (const e of entries) put(`pictures/${e.id}/index.html`, picturePage(e, about));
put('pictures/index.html', galleryPage(entries, about));
for (const s of crafts) put(`satellites/${s.slug}/index.html`, spacecraftPage(s, about));
put('satellites/index.html', spacecraftIndexPage(crafts, about));
put('sitemap.xml', sitemapXml(sitePaths(entries, crafts)));
console.log(`share pages: ${entries.length} pictures, ${crafts.length} spacecraft, a gallery and sitemap.xml → ${OUT}`);
for (const s of crafts.slice(0, 4)) console.log(`  ${s.slug}: ${s.where}`);
console.log(`  in orbit: ${about.showing}`);
console.log(`  stars: ${about.stars || 'not counted'}`);
