// fit-picture.mjs — where a telescope picture really lies on the sky.
//
//   node tools/galaxy/fit-picture.mjs <picture.jpg> <raDeg> <decDeg> <widthDeg> [hips]
//
// The numbers for PICTURES in src/galaxy-data.js come from each picture's archive page (the middle of
// the picture, its field, "north is N° left/right of vertical").  This is the second opinion every one
// of them gets: it lays the picture over a north-up survey view of twice the field and keeps the turn,
// scale and centre that match best.  It prints `northCW` (degrees), the true width (degrees) and the
// centre's RA and Dec, with r, how well it matched (0.8 and up is a fit to trust; a round nebula, a dark
// cloud or a burnt-out cluster core can match well at the wrong turn, so look at those by eye).
//
// The survey view comes from CDS's hips2fits service (alasky.cds.unistra.fr): three small requests a
// picture, kept beside the working files.  `hips` picks the survey: CDS/P/DSS2/color (the default),
// CDS/P/2MASS/color for star fields and dusty places, CDS/P/PanSTARRS/DR1/color-z-zg-g north of −30°.
// Needs ImageMagick (`magick`) and curl.  Run it in a scratch folder: it leaves fit_*.pgm/.jpg files there.
// Env: SPAN (reference size in picture-widths, 2), T (how far the centre may be off, 0.45 widths),
// S0, S1 (the scales tried, 0.75 to 1.3).
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const [file, ra0, dec0, width] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
const hips = process.argv[6] || 'CDS/P/DSS2/color';
const tag = file.replace(/.*\//, '').replace(/\.\w+$/, '') + '_' + hips.replace(/\W+/g, '');
const pgm = (f) => { const b = readFileSync(f); let i = 0; const t = []; while (t.length < 4) { while (b[i] === 10 || b[i] === 32) i++; const s = i; while (b[i] !== 10 && b[i] !== 32) i++; t.push(b.toString('ascii', s, i)); } i++; return { w: +t[1], h: +t[2], d: b.subarray(i) }; };
const SPAN = +(process.env.SPAN || 2);                  // the reference covers this many picture-widths

function pass(pw, grid) {
  const rw = Math.round(pw * SPAN);
  execFileSync('magick', [file, '-colorspace', 'Gray', '-resize', `${pw}x`, '-strip', '-depth', '8', `fit_${tag}_p${pw}.pgm`]);
  const ref = `fit_${tag}_r${rw}`;
  if (!existsSync(`${ref}.jpg`)) execFileSync('curl', ['-s', '-m', '90', '-o', `${ref}.jpg`, `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(hips)}&width=${rw}&height=${rw}&fov=${width * SPAN}&projection=TAN&coordsys=icrs&ra=${ra0}&dec=${dec0}&format=jpg`]);
  execFileSync('magick', [`${ref}.jpg`, '-colorspace', 'Gray', '-strip', '-depth', '8', `${ref}.pgm`]);
  const P = pgm(`fit_${tag}_p${pw}.pgm`), R = pgm(`${ref}.pgm`);
  const pts = [];
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const v = P.d[y * P.w + x]; if (v > 3) pts.push([x - P.w / 2, y - P.h / 2, v]); }   // not the black outside a mosaic
  const out = [];
  for (const th of grid.th) for (const sc of grid.sc) {
    const c = Math.cos(th * Math.PI / 180), s = Math.sin(th * Math.PI / 180);
    const uv = pts.map(([px, py, v]) => [(px * c + py * s) * sc, (-px * s + py * c) * sc, v]);
    for (const ty of grid.t) for (const tx of grid.t) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (const [u, v, a] of uv) {
        const x = Math.round(R.w / 2 + tx * pw + u), y = Math.round(R.h / 2 + ty * pw + v);
        if (x < 0 || y < 0 || x >= R.w || y >= R.h) continue;
        const b = R.d[y * R.w + x];
        n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
      }
      if (n < pts.length * 0.8) continue;
      out.push({ th, sc, tx, ty, r: (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) || 1) });
    }
  }
  out.sort((a, b) => b.r - a.r);
  return out;
}
const range = (a, b, step) => { const o = []; for (let v = a; v <= b + 1e-9; v += step) o.push(+v.toFixed(4)); return o; };
// coarse: every rotation, scales from 0.75 to 1.3, the centre anywhere within T picture-widths
const T = +(process.env.T || 0.45), S0 = +(process.env.S0 || 0.75), S1 = +(process.env.S1 || 1.3);
let best = pass(64, { th: range(0, 357, 3), sc: range(S0, S1, 0.05), t: range(-T, T, 1 / 32) });
console.log('coarse', best.slice(0, 5).map((o) => `${o.th}° ×${o.sc} (${o.tx},${o.ty}) r=${o.r.toFixed(3)}`).join(' | '));
let b = best[0];
pass(160, { th: [b.th], sc: [b.sc], t: [0] });        // makes the 160-pixel files
// the fine pass searches round the coarse centre: shift the grid by hand
const fine = (pw, th, sc, cx, cy, dth, dsc, dt) => {
  const rw = Math.round(pw * SPAN);
  const P = pgm(`fit_${tag}_p${pw}.pgm`), R = pgm(`fit_${tag}_r${rw}.pgm`), pts = [];
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const v = P.d[y * P.w + x]; if (v > 3) pts.push([x - P.w / 2, y - P.h / 2, v]); }
  const out = [];
  for (const t of range(th - dth[0], th + dth[0], dth[1])) for (const k of range(sc - dsc[0], sc + dsc[0], dsc[1])) {
    const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180);
    const uv = pts.map(([px, py, v]) => [(px * c + py * s) * k, (-px * s + py * c) * k, v]);
    for (const ty of range(cy - dt[0], cy + dt[0], dt[1])) for (const tx of range(cx - dt[0], cx + dt[0], dt[1])) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (const [u, v, a] of uv) {
        const x = Math.round(R.w / 2 + tx * pw + u), y = Math.round(R.h / 2 + ty * pw + v);
        if (x < 0 || y < 0 || x >= R.w || y >= R.h) continue;
        const bb = R.d[y * R.w + x];
        n++; sa += a; sb += bb; saa += a * a; sbb += bb * bb; sab += a * bb;
      }
      if (n < pts.length * 0.8) continue;
      out.push({ th: t, sc: k, tx, ty, r: (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) || 1) });
    }
  }
  return out.sort((x, y) => y.r - x.r)[0];
};
b = fine(160, b.th, b.sc, b.tx, b.ty, [3, 1], [0.05, 0.0125], [3 / 64, 1 / 160]);
console.log('fine  ', `${b.th}° ×${b.sc} (${b.tx.toFixed(4)},${b.ty.toFixed(4)}) r=${b.r.toFixed(3)}`);
pass(320, { th: [b.th], sc: [b.sc], t: [0] });
b = fine(320, b.th, b.sc, b.tx, b.ty, [1, 0.25], [0.0125, 0.003125], [2 / 160, 1 / 320]);
// the centre: tx, ty are in picture-widths (nominal), to the right (west) and down (south) of the reference's middle
const rad = Math.PI / 180, xi = -b.tx * width * rad, eta = -b.ty * width * rad;
const rho = Math.hypot(xi, eta), cc = Math.atan(rho), d0 = dec0 * rad;
const dec = rho ? Math.asin(Math.cos(cc) * Math.sin(d0) + eta * Math.sin(cc) * Math.cos(d0) / rho) : d0;
const ra = ra0 * rad + (rho ? Math.atan2(xi * Math.sin(cc), rho * Math.cos(d0) * Math.cos(cc) - eta * Math.sin(d0) * Math.sin(cc)) : 0);
console.log(`${tag}: northCW ${b.th > 180 ? (b.th - 360).toFixed(2) : b.th.toFixed(2)}  width ${(width * b.sc).toFixed(4)}° (×${b.sc.toFixed(4)})  centre ra ${(ra / rad).toFixed(5)} dec ${(dec / rad).toFixed(5)}  r=${b.r.toFixed(3)}`);
