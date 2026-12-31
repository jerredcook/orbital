// make-share-cards.mjs — the pictures the share pages need (tools/share/render.mjs).
//
//   node tools/make-share-cards.mjs                  cards and thumbnails for every picture that lacks one
//   node tools/make-share-cards.mjs m92,n49          …for these pictures, made again
//   node tools/make-share-cards.mjs --all            …for every picture, made again
//   node tools/make-share-cards.mjs --spacecraft     the spacecraft cards, from the running app (see below)
//
// For each telescope picture in the star view it writes two files, and both are committed:
//   public/galaxy/cards/<id>.jpg    1200×630, what a link preview shows: the picture, its name, how far it
//                                   is, and its credit (a preview shows the card alone, so the credit is on it)
//   public/galaxy/thumbs/<id>.jpg   360×360, for the gallery
// Run it after adding a picture: the build stops if a picture has no card.
//
// The spacecraft cards (public/share/<slug>.jpg) are screenshots of the app itself, so they need the built
// site running:   npm run build && node scripts/serve-dist.mjs 4173   (in another terminal)
// The app is the local build; its satellite data comes from the live site (as in make-guide-shots.mjs), so
// the pictures show today's sky and no "data is old" warning.  Nothing here contacts CelesTrak, and the
// satellite's photo from Wikimedia is left out: a card should hold nothing but the app.
//
// Everything is drawn by headless Chrome from a small HTML page, which is how the site's own card is made
// (tools/make-og-image.mjs): the same fonts and colours, and no image library to install.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PICTURES, fmtLy } from '../src/galaxy-data.js';
import { CARD } from './share/render.mjs';
import { spacecraft } from './share/spacecraft.mjs';
import { CELESTRAK, WIKIMEDIA } from '../scripts/celestrak-stub.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PICS = join(ROOT, 'public', 'galaxy', 'pictures');
const OUT = { cards: join(ROOT, 'public', 'galaxy', 'cards'), thumbs: join(ROOT, 'public', 'galaxy', 'thumbs'), share: join(ROOT, 'public', 'share') };
for (const d of Object.values(OUT)) mkdirSync(d, { recursive: true });

const args = process.argv.slice(2);
const named = args.filter((a) => !a.startsWith('--')).flatMap((a) => a.split(',')).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--enable-gpu'] });

// ---- drawing: a page of plain HTML, with the pictures served from disk ----
const FONT = `-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif`;
const served = new Map();                               // name → file on disk
const sheets = new Map();                               // one page for each size drawn (a page resized between two screenshots can smear the second)
async function sheetFor(size) {
  const key = `${size.width}x${size.height}`;
  if (!sheets.has(key)) {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.route('http://cards.local/**', (route) => {
      const f = served.get(decodeURIComponent(new URL(route.request().url()).pathname.slice(1)));
      return f ? route.fulfill({ path: f }) : route.abort();
    });
    await page.goto('about:blank');
    sheets.set(key, page);
  }
  return sheets.get(key);
}
async function draw(html, size, file, quality) {
  const sheet = await sheetFor(size);
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:${size.width}px;height:${size.height}px;overflow:hidden;background:#05070C">${html}</body>`);
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
  await sheet.evaluate(async () => { await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); if (window.fit) window.fit(); });
  await sheet.screenshot({ path: file, type: 'jpeg', quality });
}
/** An <img> that covers a box of w×h with a picture whose true shape is `a` (width over height), whatever shape its file is. */
const cover = (src, a, w, h, at = '50%') => {
  const W = a >= w / h ? h * a : w, H = a >= w / h ? h : w / a;
  return `<img src="http://cards.local/${encodeURIComponent(src)}" style="position:absolute;left:50%;top:${at};width:${W.toFixed(1)}px;height:${H.toFixed(1)}px;transform:translate(-50%,-${at})">`;
};
// The card: the look of the site's own (public/og.jpg), with the picture where that one has the globe.
const TEXT = `
  <div style="position:absolute;inset:0;background:linear-gradient(90deg,#05070C 0%,#05070C 39%,rgba(5,7,12,0.55) 50%,rgba(5,7,12,0) 62%)"></div>
  <div style="position:absolute;left:72px;top:0;width:430px;height:${CARD.height}px;display:flex;flex-direction:column;justify-content:center;font-family:${FONT};color:#E8EFF8">
    <div style="font:600 28px ui-monospace,Menlo,monospace;letter-spacing:0.42em;color:#7FD4F5;margin-bottom:26px">ORBITAL</div>
    <div id="name" style="font-size:66px;font-weight:700;line-height:1.05;letter-spacing:-0.02em;overflow-wrap:break-word">%NAME%</div>
    <div style="font-size:27px;line-height:1.35;color:#A9B8CB;margin-top:22px">%SUB%</div>
  </div>
  <script>window.fit = () => { const n = document.getElementById('name'); if (!n) return; let s = 66; while (s > 34 && (n.scrollHeight > 290 || n.scrollWidth > 430)) { s -= 2; n.style.fontSize = s + 'px'; } };</script>`;
const cardHtml = ({ img, aspect, name, sub, credit }) => `
  <div style="position:absolute;right:0;top:0;width:700px;height:${CARD.height}px;overflow:hidden">${cover(img, aspect, 700, CARD.height)}</div>
  ${TEXT.replace('%NAME%', esc(name)).replace('%SUB%', esc(sub))}
  ${credit ? `<div style="position:absolute;right:14px;bottom:10px;max-width:560px;text-align:right;font:13px/1.3 ${FONT};color:rgba(232,239,248,0.78);text-shadow:0 1px 3px #000,0 0 8px #000;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">Picture: ${esc(credit)}</div>` : ''}`;

// ---- the telescope pictures ----
if (!args.includes('--spacecraft')) {
  const want = args.includes('--all') ? PICTURES
    : named.length ? named.map((id) => PICTURES.find((p) => p.id === id) || (console.error(`no picture called ${id}`), process.exit(1)))
      : PICTURES.filter((p) => !existsSync(join(OUT.cards, `${p.id}.jpg`)) || !existsSync(join(OUT.thumbs, `${p.id}.jpg`)));
  let bytes = 0;
  for (const p of want) {
    served.set(p.file, join(PICS, p.file));
    const card = join(OUT.cards, `${p.id}.jpg`), thumb = join(OUT.thumbs, `${p.id}.jpg`);
    await draw(cardHtml({ img: p.file, aspect: p.aspect, name: p.name, sub: `${fmtLy(p.ly)} light-years from the Sun`, credit: p.credit }), CARD, card, 80);
    await draw(cover(p.file, p.aspect, 360, 360), { width: 360, height: 360 }, thumb, 72);
    bytes += statSync(card).size + statSync(thumb).size;
    console.log(`  ${p.id}  card ${(statSync(card).size / 1024).toFixed(0)} KB, thumb ${(statSync(thumb).size / 1024).toFixed(0)} KB`);
  }
  console.log(`${want.length} picture(s), ${(bytes / 1048576).toFixed(1)} MB`);
}

// ---- the spacecraft: a screenshot of the app at each one ----
if (args.includes('--spacecraft')) {
  const SITE = process.env.SMOKE_URL || `http://localhost:${process.env.PORT || '4173'}/orbital/`;
  const LIVE = (process.env.ORBITAL_SITE_BASE || 'https://jerredcook.github.io/orbital').replace(/\/$/, '');
  const VIEW = { width: 1440, height: 756 };                    // the card's shape, at the size the app is laid out for
  const crafts = spacecraft({ hubble: 0, webb: 0 }).filter((s) => !named.length || named.includes(s.slug));
  for (const s of crafts) {
    const app = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await app.route(CELESTRAK, (route) => route.abort('blockedbyclient'));
    await app.route(WIKIMEDIA, (route) => route.abort('blockedbyclient'));
    await app.route(`${SITE}data/**`, async (route) => {
      const res = await fetch(`${LIVE}/data/${route.request().url().split('/data/')[1]}`);
      if (!res.ok) return route.abort('failed');
      return route.fulfill({ status: 200, contentType: res.headers.get('content-type') || 'application/octet-stream', body: Buffer.from(await res.arrayBuffer()) });
    });
    const page = await app.newPage();
    await page.addInitScript(() => { try { localStorage.setItem('orbital.welcomed', '1'); } catch { /* storage blocked */ } });
    const sat = s.go.hash.startsWith('sat=') ? s.go.hash.slice(4) : null;
    await page.goto(sat ? SITE : `${SITE}#${s.go.hash}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__orbital?.catalog?.length > 5000 && window.__orbital.feedSettled, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__orbital.viewer.scene.globe.tilesLoaded, null, { timeout: 60000 }).catch(() => {});
    if (sat) {                                                    // a satellite: the welcome card's chip flies into a close-up of its model (the plain #sat= link stands off)
      await page.locator('#help-toggle').click();
      await page.locator(`.welcome-chip[data-go="sat:${sat}"]`).click();
      await page.waitForFunction(() => !document.getElementById('infopanel').hidden, null, { timeout: 30000 });
    }
    await sleep(16000);                                           // the fly-in, the model and the sharp map tiles
    if (s.go.hash === 'jwst') {                                   // on a slow turntable (src/showpieces.js): wait for the gold mirror, as make-guide-shots.mjs does
      await page.waitForFunction((t) => { const a = ((Date.now() / 1000) * 0.1) % (2 * Math.PI); return a >= t && a < t + 0.03; }, 5.6, { timeout: 80000, polling: 50 });
    }
    const old = await page.evaluate(() => !document.getElementById('drift-badge')?.hidden && !!document.getElementById('drift-badge')?.textContent.trim());
    if (old) console.warn(`  ! ${s.slug}: the "positions extrapolated" warning is showing — the data is old`);
    const shot = join(OUT.share, `.${s.slug}.png`);
    await page.screenshot({ path: shot });
    await app.close();
    served.set(`${s.slug}.png`, shot);
    const file = join(OUT.share, `${s.slug}.jpg`);
    await draw(`<div style="position:absolute;inset:0">${cover(`${s.slug}.png`, VIEW.width / VIEW.height, CARD.width, CARD.height)}</div>${s.credit ? `<div style="position:absolute;right:16px;bottom:10px;font:13px ${FONT};color:rgba(232,239,248,0.7);text-shadow:0 1px 3px #000,0 0 8px #000">${esc(s.credit)}</div>` : ''}`, CARD, file, 84);
    unlinkSync(shot);                                             // the screenshot was only the way to the card
    console.log(`  ${s.slug}  ${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
}
await browser.close();
