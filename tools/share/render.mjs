// render.mjs — the share pages, as text.
//
// The app is one page: every satellite and telescope picture in it sits behind a # link, which a search
// engine does not index and a link preview cannot tell apart from the front page.  So the build also
// writes a small static page for each telescope picture and for a few well-known spacecraft
// (tools/build-share-pages.mjs), each with its own title, description and preview card, and a button that
// opens the app at that very place.  A gallery lists the pictures, and a sitemap lists every page.
//
// Everything here is a pure function of the app's own data (src/galaxy-data.js), so a picture added to the
// star view gets its page with no further work, and the unit tests can read what comes out.
import { esc } from '../../src/esc.js';
import { fmtLy } from '../../src/galaxy-data.js';
import { siteFacts } from './numbers.mjs';

export const SITE = 'https://jerredcook.github.io/orbital/';
export const CREDITS_URL = 'https://github.com/jerredcook/orbital/blob/main/THIRD_PARTY.md';
export const CARD = { width: 1200, height: 630 };

// A caption is written for the star view: "This is Hubble’s picture of X.  <what it is>.  It is a flat picture
// at the X’s actual distance."  A page keeps the first two parts.  The last is about the 3D view.
const TAIL = /\s*It is a flat picture at [^.]+\.$/;
// Two captions talk about the map you are flying in.  On a page they say the same thing from outside it.
const PAGE_FACTS = {
  'milky-way-core': 'There are 300 million stars in this one picture. You can swing around it in Orbital and see every star in the map far behind it.',
  'stephans-quintet': 'Four of these galaxies are slowly colliding, and this is the farthest picture in Orbital. The fifth galaxy (the bluish one) is much nearer to us and just happens to line up with them.',
};
// …and in a search result, which goes on to name Orbital anyway, they leave the map out.
const DESCRIBED = {
  'milky-way-core': 'There are 300 million stars in this one picture.',
  'stephans-quintet': 'Four of these galaxies are slowly colliding. The fifth galaxy (the bluish one) is much nearer to us and just happens to line up with them.',
};

/** A caption in its parts: `lead` ("This is Hubble’s picture of …"), and `facts` (what comes after, less the last sentence). */
export function captionParts(caption, id) {
  const body = String(caption).replace(TAIL, '').trim();
  const cut = body.search(/(?<=[.!?])\s+(?=[A-Z“‘])/);
  const lead = cut < 0 ? body : body.slice(0, cut);
  const facts = PAGE_FACTS[id] ?? (cut < 0 ? '' : body.slice(cut).trim());
  return { lead, facts };
}

/** "6,500 light-years from the Sun" */
export const howFar = (ly) => `${fmtLy(ly)} light-years from the Sun`;
const pictureUrl = (id) => `${SITE}pictures/${id}/`;
export const cardUrl = (id) => `${SITE}galaxy/cards/${id}.jpg`;

/**
 * What a page needs to know about one picture: the picture, its stop in the star view, its other names
 * and its neighbours in the list (the next one nearer the Sun, the next one farther).
 */
export function pictureEntries(PICTURES, STOPS, AKA = {}) {
  const stops = PICTURES.map((p) => STOPS.find((s) => s.at && s.at.picture === p.id));
  return PICTURES.map((p, i) => ({
    id: p.id, name: p.name, file: p.file, aspect: p.aspect, ly: p.ly, credit: p.credit, galaxy: !!p.galaxy,
    label: stops[i].label, caption: stops[i].caption, aka: AKA[p.id] || [],
    nearer: i > 0 ? { id: PICTURES[i - 1].id, name: PICTURES[i - 1].name } : null,
    farther: i < PICTURES.length - 1 ? { id: PICTURES[i + 1].id, name: PICTURES[i + 1].name } : null,
  }));
}

/**
 * The one-paragraph description a search result or a link preview shows: what the caption says, and then
 * where it can be seen.  (How far away it is goes in the page's title, which is shown beside this.)
 */
export function pictureDescription(e) {
  const { lead, facts } = captionParts(e.caption, e.id);
  return `${lead} ${DESCRIBED[e.id] || facts} You can fly out to it in Orbital, a free 3D map of space.`;
}

// ---- the page shell every share page uses ----
const CSS = `
:root{--void:#05070C;--panel:#0D131D;--hair:#1E2A3A;--ink:#C9D4E3;--bright:#E8EFF8;--dim:#8595A8;--amber:#FFB454;--mark:#7FD4F5}
*{box-sizing:border-box;margin:0}
body{background:var(--void);color:var(--ink);font:17px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--amber);text-decoration:none}a:hover{text-decoration:underline}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--hair)}
.mark{font:600 15px ui-monospace,Menlo,monospace;letter-spacing:.42em;color:var(--mark)}
.top nav{font-size:14px;display:flex;gap:18px;white-space:nowrap}
.top .n{display:none}
@media(max-width:480px){.top{padding:14px}.mark{letter-spacing:.3em}.top nav{gap:13px}.top .w{display:none}.top .n{display:inline}}
main{max-width:900px;margin:0 auto;padding:28px 20px 56px}
h1{color:var(--bright);font-size:clamp(30px,6vw,46px);line-height:1.1;letter-spacing:-.02em}
.where{color:var(--dim);margin:8px 0 22px;font-size:18px}
figure{margin:0 0 22px}
figure img{display:block;margin:0 auto;border-radius:10px;background:#000;height:auto;max-width:100%}
figcaption{color:var(--dim);font-size:13px;line-height:1.45;margin-top:8px;text-align:center}
figcaption a{color:var(--dim);text-decoration:underline}
.go{display:inline-block;background:var(--amber);color:#10151E;font-weight:700;font-size:18px;padding:14px 24px;border-radius:10px;margin:2px 0 24px}
.go:hover{text-decoration:none;filter:brightness(1.08)}
p{margin:0 0 16px}
.about{color:var(--bright);font-size:19px}h1+.about{margin-top:18px}
.pitch,.aka{color:var(--dim)}
.next{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 24px;border-top:1px solid var(--hair);margin-top:30px;padding-top:18px;font-size:15px}
.grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px;margin:16px 0 40px}
.grid a{display:block;color:var(--bright)}
.grid img{display:block;width:100%;height:auto;aspect-ratio:1;border-radius:8px;background:var(--panel)}
.grid b{display:block;font-size:15px;line-height:1.25;margin-top:8px;font-weight:600}
.grid span{display:block;color:var(--dim);font-size:13px}
.wide{grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.wide img{aspect-ratio:1200/630}
h2{color:var(--bright);font-size:22px;margin:30px 0 4px}
footer{border-top:1px solid var(--hair);padding:18px 20px 30px;color:var(--dim);font-size:13px;text-align:center}
footer a{color:var(--dim);text-decoration:underline}
`.replace(/\n/g, '');

// Count a page view the way the app does (src/analytics.js): on the live site only, never under a test.
const COUNT = `<script>if(location.hostname==='jerredcook.github.io'&&!navigator.webdriver){var s=document.createElement('script');s.async=true;s.src='https://gc.zgo.at/count.js';s.dataset.goatcounter='https://jerredcook.goatcounter.com/count';document.head.appendChild(s)}</script>`;

/**
 * A whole page.  `root` is the way back to the site's top folder from this page ("../" or "../../"),
 * `path` its address under the site, `image` the absolute address of its preview card.
 */
function page({ root, path, title, description, image, imageAlt, body, about = siteFacts() }) {
  const url = `${SITE}${path}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="max-image-preview:large">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Orbital">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="${CARD.width}">
<meta property="og:image:height" content="${CARD.height}">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="theme-color" content="#05070C">
<link rel="icon" type="image/png" sizes="32x32" href="${root}icons/favicon-32.png">
<style>${CSS}</style>
</head>
<body>
<header class="top"><a class="mark" href="${root}">ORBITAL</a><nav><a href="${root}pictures/">Pictures</a><a href="${root}satellites/">Spacecraft</a><a href="${root}"><span class="w">Open the map</span><span class="n">Map</span></a></nav></header>
<main>
${body}
</main>
<footer>Orbital shows ${about.objects ? `all ${esc(about.objects)}` : 'all of the'} tracked objects in Earth orbit at their current positions. You can also fly out to the solar system, the stars and other galaxies. It is a free site with no accounts and no ads. <a href="${root}">Open it</a> · <a href="${root}guide/">Guide</a> · <a href="${CREDITS_URL}">Picture credits and licenses</a></footer>
${COUNT}
</body>
</html>
`;
}

// ---- a telescope picture ----
export function picturePage(e, about = siteFacts()) {
  const { lead, facts } = captionParts(e.caption, e.id);
  const far = howFar(e.ly);
  // (the app's search box also answers to plain words like "protostar"; a page lists only the names)
  const names = e.aka.filter((n) => /^[A-Z0-9]/.test(n));
  // The texture is squeezed to a power of two for the graphics card; the page lets it back out to its real
  // shape.  A tall picture is held to a bit over half the window's height, so the button under it is in view.
  const a = +e.aspect.toFixed(4);
  const w = 1200, h = Math.round(w / a);
  const next = [
    e.nearer && `<a href="../${esc(e.nearer.id)}/">← Nearer: ${esc(e.nearer.name)}</a>`,
    `<a href="../">All the pictures</a>`,
    e.farther && `<a href="../${esc(e.farther.id)}/">Farther: ${esc(e.farther.name)} →</a>`,
  ].filter(Boolean).join('');
  return page({
    root: '../../', path: `pictures/${e.id}/`,
    title: `${e.name} (${fmtLy(e.ly)} light-years away) - Orbital`,
    description: pictureDescription(e),
    image: cardUrl(e.id), imageAlt: `${e.name}, a telescope picture`, about,
    body: `<h1>${esc(e.name)}</h1>
<p class="where">${esc(far)}</p>
<figure><img src="../../galaxy/pictures/${esc(e.file)}" alt="${esc(e.name)}" width="${w}" height="${h}" style="aspect-ratio:${a};width:min(100%,calc(58vh*${a}))">
<figcaption>Picture: ${esc(e.credit)}. Resized. <a href="${CREDITS_URL}">Sources and licenses</a></figcaption></figure>
<a class="go" href="../../#galaxy=${esc(e.id)}">Fly there in Orbital →</a>
<p class="about">${esc(lead)}${facts ? ` ${esc(facts)}` : ''}</p>
<p class="pitch">Click on the “Fly there in Orbital” button to fly out to this picture through ${about.stars ? `${esc(about.stars)} ` : ''}real stars at their actual distances. Orbital is a free 3D map of space${about.pictures ? ` with ${about.pictures} real telescope pictures in it` : ''}.</p>
${names.length ? `<p class="aka">Related names: ${esc(names.join(', '))}</p>\n` : ''}<nav class="next">${next}</nav>`,
  });
}

// ---- the gallery of pictures ----
export function galleryPage(entries, about = siteFacts()) {
  // (the first dozen thumbnails load with the page; the rest wait until they are scrolled to)
  const tile = (e, i) => `<li><a href="${esc(e.id)}/"><img src="../galaxy/thumbs/${esc(e.id)}.jpg" alt="" width="360" height="360"${i < 12 ? '' : ' loading="lazy"'}><b>${esc(e.name)}</b><span>${esc(fmtLy(e.ly))} light-years</span></a></li>`;
  const near = entries.filter((e) => !e.galaxy), far = entries.filter((e) => e.galaxy);
  return page({
    root: '../', path: 'pictures/',
    title: `${entries.length} telescope pictures you can fly to - Orbital`,
    description: `These are ${entries.length} real pictures from Hubble, Webb, Roman and the European Southern Observatory (ESO). You can fly out to all of them in Orbital, a free 3D map of space, and see them at their actual distances.`,
    image: `${SITE}og.jpg`, imageAlt: 'Earth surrounded by thousands of live satellite positions', about,
    body: `<h1>${entries.length} telescope pictures you can fly to</h1>
<p class="where">These are real pictures from Hubble, Webb, Roman and the European Southern Observatory (ESO).</p>
<p class="about">You can fly out to all of them in Orbital (a free 3D map of space) and see them at their actual distances. Click on one to get started.</p>
<h2>Nebulae and star clusters</h2>
<p class="pitch">There are ${near.length} pictures here and the nearest ones are first.</p>
<ul class="grid">
${near.map((e, i) => tile(e, i)).join('\n')}
</ul>
<h2>Galaxies</h2>
<p class="pitch">There are ${far.length} pictures here and the nearest ones are first.</p>
<ul class="grid">
${far.map((e) => tile(e, 99)).join('\n')}
</ul>`,
  });
}

// ---- a spacecraft ----
/** `s`: { slug, name, where, text: [paragraphs], go: { hash, label }, alt } (tools/share/spacecraft.mjs) */
export function spacecraftPage(s, about = siteFacts()) {
  return page({
    root: '../../', path: `satellites/${s.slug}/`,
    title: `${s.title} - Orbital`,
    description: s.description,
    image: `${SITE}share/${s.slug}.jpg`, imageAlt: s.alt, about,
    body: `<h1>${esc(s.name)}</h1>
<p class="where">${esc(s.where)}</p>
<figure><img src="../../share/${esc(s.slug)}.jpg" alt="${esc(s.alt)}" width="${CARD.width}" height="${CARD.height}" style="width:100%">
<figcaption>Screenshot from Orbital${s.credit ? `. ${esc(s.credit)}` : ''}</figcaption></figure>
<a class="go" href="../../#${esc(s.go.hash)}">${esc(s.go.label)} →</a>
${s.text.map((t, i) => `<p class="${i ? 'pitch' : 'about'}">${esc(t)}</p>`).join('\n')}
<nav class="next"><a href="../">More spacecraft</a><a href="../../pictures/">Telescope pictures you can fly to</a></nav>`,
  });
}

export function spacecraftIndexPage(crafts, about = siteFacts()) {
  return page({
    root: '../', path: 'satellites/',
    title: 'Spacecraft you can follow live - Orbital',
    description: `Orbital shows ${about.objects ? `all ${about.objects}` : 'all of the'} tracked objects in Earth orbit at their current positions. You can go straight to the International Space Station, Hubble, Tiangong, Starlink or the Webb telescope from here.`,
    image: `${SITE}og.jpg`, imageAlt: 'Earth surrounded by thousands of live satellite positions', about,
    body: `<h1>Spacecraft you can follow live</h1>
<p class="about">Orbital shows ${esc(about.showing)}. Here are a few of the well-known ones. Click on one to go straight to it.</p>
<ul class="grid wide">
${crafts.map((s) => `<li><a href="${esc(s.slug)}/"><img src="../share/${esc(s.slug)}.jpg" alt="" width="${CARD.width}" height="${CARD.height}" loading="lazy"><b>${esc(s.name)}</b><span>${esc(s.where)}</span></a></li>`).join('\n')}
</ul>`,
  });
}

// ---- the sitemap ----
/** Every page a search engine should know about, as addresses under the site ('' is the app itself). */
export function sitePaths(entries, crafts) {
  return ['', 'guide/', 'pictures/', ...entries.map((e) => `pictures/${e.id}/`), 'satellites/', ...crafts.map((s) => `satellites/${s.slug}/`)];
}
export function sitemapXml(paths) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `<url><loc>${esc(SITE + p)}</loc></url>`).join('\n')}
</urlset>
`;
}

export { pictureUrl };
