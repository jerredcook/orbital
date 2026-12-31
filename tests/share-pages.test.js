// The share pages (tools/share/): one small static page for each telescope picture and a few spacecraft,
// written into the built site so a search engine can find them and a shared link previews the thing itself.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AKA, PICTURES, STOPS, fmtLy } from '../src/galaxy-data.js';
import {
  SITE, captionParts, galleryPage, howFar, pictureDescription, pictureEntries, picturePage,
  sitePaths, sitemapXml, spacecraftIndexPage, spacecraftPage,
} from '../tools/share/render.mjs';
import { inOrbit, plus, siteFacts } from '../tools/share/numbers.mjs';
import { orbitFromTle, picturesFrom, spacecraft, whereItFlies } from '../tools/share/spacecraft.mjs';

const file = (p) => fileURLToPath(new URL(`../public/${p}`, import.meta.url));
const entries = pictureEntries(PICTURES, STOPS, AKA);
const counts = { active: 16904, inactive: 2861, rocketBodies: 2213, debris: 10712 };     // the four lists, one day in December 2026
const crafts = spacecraft({ hubble: picturesFrom(STOPS, 'Hubble'), webb: picturesFrom(STOPS, 'Webb'), starlinks: 11199, counts });
const about = siteFacts({ counts, stars: 415713, pictures: entries.length });
const by = (id) => entries.find((e) => e.id === id);

describe('the share pages: pictures', () => {
  it('has an entry for every picture, with its stop’s words and its neighbours', () => {
    expect(entries.length).toBe(PICTURES.length);
    expect(entries.map((e) => e.id)).toEqual(PICTURES.map((p) => p.id));
    expect(entries[0].nearer).toBe(null);
    expect(entries[entries.length - 1].farther).toBe(null);
    const p = by('pillars-of-creation');
    expect(p.caption).toMatch(/^This is the Webb telescope’s 2022 picture of the Pillars of Creation\./);
    expect(p.aka).toContain('Eagle Nebula');
    expect(entries[entries.indexOf(p) - 1].id).toBe(p.nearer.id);
    expect(entries[entries.indexOf(p) + 1].id).toBe(p.farther.id);
  });

  it('ships a preview card and a thumbnail for every picture (tools/make-share-cards.mjs)', () => {
    for (const e of entries) {
      expect(existsSync(file(`galaxy/cards/${e.id}.jpg`)), `card for ${e.id}`).toBe(true);
      expect(existsSync(file(`galaxy/thumbs/${e.id}.jpg`)), `thumbnail for ${e.id}`).toBe(true);
    }
  });

  it('keeps what a caption says about the thing and drops what it says about the 3D view', () => {
    for (const e of entries) {
      const { lead, facts } = captionParts(e.caption, e.id);
      expect(lead, e.id).toMatch(/^This is (an? .*picture of .+ from .+|.+’s .*picture of .+)\.$/);
      expect(facts.length, e.id).toBeGreaterThan(20);
      for (const t of [lead, facts]) {
        expect(t, e.id).not.toMatch(/flat picture/);
        expect(t, e.id).not.toMatch(/\bdrag\b|\bthis map\b/i);     // words for someone already flying
      }
    }
    expect(captionParts(by('ngc-6000').caption, 'ngc-6000')).toEqual({
      lead: 'This is Hubble’s picture of the galaxy NGC 6000.',
      facts: 'The yellow center has old, cool stars and the blue outer parts have young, hot stars.',
    });
    expect(captionParts(by('southern-ring-nebula').caption, 'southern-ring-nebula').lead).toBe('This is the Webb telescope’s 2022 picture of the Southern Ring Nebula (it was one of Webb’s first pictures).');
    expect(captionParts(by('milky-way-core').caption, 'milky-way-core').facts).toMatch(/You can swing around it in Orbital /);
  });

  it('describes each picture in a sentence or three, for a search result or a link preview', () => {
    for (const e of entries) {
      const d = pictureDescription(e);
      // the caption's own sentences, and then where to see it: "This is Hubble’s picture of X. … You can fly out to it in Orbital, …"
      expect(d.startsWith(`${captionParts(e.caption, e.id).lead} `), e.id).toBe(true);
      expect(d.endsWith(' You can fly out to it in Orbital, a free 3D map of space.'), e.id).toBe(true);
      expect(d.split('Orbital').length, e.id).toBe(2);              // named once
      expect(d, e.id).not.toMatch(/flat picture|this map/);
      expect(d.length, e.id).toBeGreaterThan(150);
      expect(d.length, e.id).toBeLessThan(520);
    }
    expect(pictureDescription(by('crab-nebula'))).toBe('This is Hubble’s picture of the Crab Nebula. It is what is left of a star that exploded, and people on Earth saw the explosion in the year 1054. You can fly out to it in Orbital, a free 3D map of space.');
    expect(pictureDescription(by('milky-way-core'))).toBe('This is a picture of the core of the Milky Way from NASA’s new Roman telescope. There are 300 million stars in this one picture. You can fly out to it in Orbital, a free 3D map of space.');
    expect(howFar(6500)).toBe('6,500 light-years from the Sun');
    expect(howFar(23.8e6)).toBe('24 million light-years from the Sun');
  });

  it('writes a page that names the picture, shows it in its real shape, credits it and leads into the app', () => {
    for (const e of entries) {
      const h = picturePage(e);
      expect(h, e.id).not.toMatch(/undefined|NaN|\[object/);
      expect(h, e.id).toContain(`<link rel="canonical" href="${SITE}pictures/${e.id}/">`);
      expect(h, e.id).toContain(`<meta property="og:image" content="${SITE}galaxy/cards/${e.id}.jpg">`);
      expect(h, e.id).toContain(`href="../../#galaxy=${e.id}"`);
      expect(h, e.id).toContain(`src="../../galaxy/pictures/${e.file}"`);
      expect(h, e.id).toContain(`aspect-ratio:${+e.aspect.toFixed(4)}`);
      expect((h.match(/<h1>/g) || []).length, e.id).toBe(1);
    }
    const h = picturePage(by('pillars-of-creation'), about);
    expect(h).toContain('<title>Pillars of Creation (6,500 light-years away) - Orbital</title>');
    expect(h).toContain(`<p class="pitch">Click on the “Fly there in Orbital” button to fly out to this picture through 415,000 real stars at their actual distances. Orbital is a free 3D map of space with ${entries.length} real telescope pictures in it.</p>`);
    expect(h).toContain('<footer>Orbital shows all 32,000+ tracked objects in Earth orbit at their current positions. You can also fly out to the solar system, the stars and other galaxies. It is a free site with no accounts and no ads. ');
    // with nothing counted, the same sentences without the numbers
    const bare = picturePage(by('pillars-of-creation'));
    expect(bare).toContain('to fly out to this picture through real stars at their actual distances. Orbital is a free 3D map of space.</p>');
    expect(bare).toContain('<footer>Orbital shows all of the tracked objects in Earth orbit at their current positions. ');
    expect(h).toContain('<h1>Pillars of Creation</h1>');
    expect(h).toContain('<p class="where">6,500 light-years from the Sun</p>');
    expect(h).toContain('<p class="aka">Related names: Eagle Nebula, M16</p>');
    expect(by('l1527').aka).toEqual(['protostar']);                // a word the search box answers to, not a name
    expect(picturePage(by('l1527'))).not.toContain('Related names');
    expect(h).toContain('Sources and licenses</a>');
    expect(h).not.toMatch(/flat picture/);
    // a credit with an ampersand, a name with an apostrophe: escaped, not broken
    expect(picturePage(by('ngc-4618'))).toContain('Picture: ESA/Hubble &amp; NASA, I. Karachentsev.');
    expect(picturePage(by('hubbles-variable-nebula'))).toContain('<h1>Hubble’s Variable Nebula</h1>');
  });

  it('lists every picture in the gallery once, nebulae first and then galaxies', () => {
    const h = galleryPage(entries);
    for (const e of entries) expect(h.split(`<a href="${e.id}/">`).length, e.id).toBe(2);
    const near = entries.filter((e) => !e.galaxy).length, far = entries.filter((e) => e.galaxy).length;
    expect(h).toContain(`<h1>${entries.length} telescope pictures you can fly to</h1>`);
    expect(h).toContain(`<p class="pitch">There are ${near} pictures here and the nearest ones are first.</p>`);
    expect(h).toContain(`<p class="pitch">There are ${far} pictures here and the nearest ones are first.</p>`);
    expect(h).toContain('<p class="where">These are real pictures from Hubble, Webb, Roman and the European Southern Observatory (ESO).</p>');
    expect(h.indexOf('<h2>Nebulae and star clusters</h2>')).toBeLessThan(h.indexOf('<h2>Galaxies</h2>'));
    expect(h).toContain(`<b>Whirlpool Galaxy</b><span>${fmtLy(by('whirlpool-galaxy').ly)} light-years</span>`);
  });
});

describe('the share pages: spacecraft', () => {
  it('has the five the welcome card offers, each with its card and a link into the app', () => {
    expect(crafts.map((s) => s.slug)).toEqual(['iss', 'hubble', 'tiangong', 'starlink', 'webb']);
    expect(crafts.map((s) => s.go.hash)).toEqual(['sat=25544', 'sat=20580', 'sat=48274', 'group=starlink', 'jwst']);
    for (const s of crafts) {
      expect(existsSync(file(`share/${s.slug}.jpg`)), `card for ${s.slug}`).toBe(true);
      const h = spacecraftPage(s);
      expect(h, s.slug).not.toMatch(/undefined|NaN|\[object/);
      expect(h, s.slug).toContain(`<link rel="canonical" href="${SITE}satellites/${s.slug}/">`);
      expect(h, s.slug).toContain(`<meta property="og:image" content="${SITE}share/${s.slug}.jpg">`);
      expect(h, s.slug).toContain(`href="../../#${s.go.hash}"`);
      expect(s.description.length, s.slug).toBeGreaterThan(90);
    }
    const h = spacecraftIndexPage(crafts, about);
    for (const s of crafts) expect(h).toContain(`<a href="${s.slug}/">`);
    expect(h).toContain('Orbital shows all 32,000+ tracked objects at their current positions: about 17,000 working satellites, 2,900 dead ones, 2,200 spent rocket bodies and 10,700 pieces of debris. Here are');
    expect(spacecraftIndexPage(crafts)).toContain('Orbital shows all of the tracked objects in orbit at their current positions. Here are');
  });

  it('counts what it says it counts', () => {
    const hubble = picturesFrom(STOPS, 'Hubble'), webb = picturesFrom(STOPS, 'Webb');
    expect(hubble).toBeGreaterThan(100);
    expect(webb).toBeGreaterThan(25);
    expect(crafts[1].text[1]).toContain(`You can also fly out to ${hubble} of Hubble’s pictures and see them at their actual distances.`);
    expect(crafts[4].text[1]).toContain(`You can also fly out to ${webb} of Webb’s pictures and see them at their actual distances.`);
    expect(plus(11199)).toBe('11,000+');
    expect(plus(32690)).toBe('32,000+');
    expect(plus(999)).toBe('');
    expect(plus(0)).toBe('');
    expect(crafts[3].where).toBe('There are 11,000+ of them in orbit a few hundred miles up.');
    expect(crafts[3].title).toBe('See all 11,000+ Starlink satellites live');
    expect(crafts[3].text[0]).toContain('SpaceX has 11,000+ Starlink satellites in orbit right now (out of about 17,000 working satellites in total) and launches');
    expect(crafts[0].description).toContain('Orbital is a free 3D map that shows all 32,000+ tracked objects in Earth orbit at their current positions.');
    // with no lists to count, it says so without the numbers
    const bare = spacecraft({ hubble: 1, webb: 1 });
    expect(bare[3].where).toBe('There are thousands of them in orbit a few hundred miles up.');
    expect(bare[3].title).toBe('See all of the Starlink satellites live');
    expect(bare[3].text[0]).toContain('SpaceX has thousands of Starlink satellites in orbit right now and launches');
    expect(bare[3].description).toContain('Orbital shows all of the Starlink satellites at');
    expect(bare[0].description).toContain('shows all of the tracked objects in Earth orbit');
    expect(siteFacts()).toEqual({ objects: '', working: '', showing: 'all of the tracked objects in orbit at their current positions', stars: '', pictures: 0 });
    expect(siteFacts({ counts, stars: 415713, pictures: 221 })).toMatchObject({ objects: '32,000+', working: '17,000', stars: '415,000', pictures: 221 });
    expect(inOrbit()).toBe('all of the tracked objects in orbit at their current positions');
    expect(inOrbit({ ...counts, debris: 0 })).toBe('all of the tracked objects in orbit at their current positions');
    expect(inOrbit(counts)).toBe('all 32,000+ tracked objects at their current positions: about 17,000 working satellites, 2,900 dead ones, 2,200 spent rocket bodies and 10,700 pieces of debris');
  });

  it('says how high a satellite flies from the list the build publishes, not from memory', () => {
    const list = 'ISS (ZARYA)\n1 25544U 98067A   26327.91294508  .00005691  00000-0  10921-3 0  9995\n2 25544  51.6322 229.6520 0007379  58.6021 301.5689 15.49568558596519\n';
    const iss = orbitFromTle(list, 25544);
    expect(iss.minutes).toBeCloseTo(92.93, 1);                 // 1440 minutes ÷ 15.4957 laps a day
    expect(iss.miles).toBeGreaterThan(255); expect(iss.miles).toBeLessThan(265);
    expect(orbitFromTle(list, 20580)).toBe(null);
    expect(orbitFromTle('', 25544)).toBe(null);
    expect(whereItFlies(iss, 'x')).toBe('It is about 260 miles up and orbits Earth every 93 minutes.');
    expect(whereItFlies(null, 'x')).toBe('x');
    expect(spacecraft({ hubble: 1, webb: 1, orbits: { iss } })[0].where).toBe('It is about 260 miles up and orbits Earth every 93 minutes.');
    expect(spacecraft({ hubble: 1, webb: 1 })[1].where).toBe('It is almost 300 miles up and orbits Earth every 94 minutes.');
  });

  // The site's owner has sent this wording back twice for sounding machine-written: labels where a sentence
  // belongs ("About 260 miles up, orbiting Earth every 93 minutes"), passives ("is placed at its actual
  // distance"), pictures that "hang".  What the pages add around the captions is whole sentences, subject first.
  it('says everything in whole sentences, the way the owner writes', () => {
    const not = /\bis placed\b|\bare placed\b|\bhang|\bhung\b|nearest first|will next pass|big telescopes|really are|sign up|, orbiting|^About |^From |^Nearly /;
    for (const s of [...crafts, ...spacecraft({ hubble: 1, webb: 1 })]) {
      expect(s.where, s.slug).toMatch(/^(It is|There are) .+\.$/);
      for (const t of [s.where, s.description, ...s.text]) {
        expect(t, s.slug).not.toMatch(not);
        for (const sentence of t.split(/(?<=[.?])\s+(?=[A-Z])/)) expect(sentence, s.slug).toMatch(/^(It|Its|You|Orbital|See|There|The|Hubble|Tiangong|Starlink|SpaceX|China|Astronauts) /);
      }
    }
    const added = (h) => h.replace(/<p class="about">[^]*?<\/p>/, '').replace(/<[^>]+>/g, ' ');     // less the caption, which is the app's
    for (const h of [picturePage(by('pillars-of-creation'), about), galleryPage(entries, about), spacecraftIndexPage(crafts, about), spacecraftPage(crafts[0], about)]) {
      expect(added(h)).not.toMatch(not);
    }
  });
});

describe('the sitemap', () => {
  it('names the app, the guide and every share page, each once and in full', () => {
    const paths = sitePaths(entries, crafts);
    expect(paths.length).toBe(2 + 1 + entries.length + 1 + crafts.length);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.slice(0, 3)).toEqual(['', 'guide/', 'pictures/']);
    const xml = sitemapXml(paths);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect((xml.match(/<url>/g) || []).length).toBe(paths.length);
    expect(xml).toContain(`<loc>${SITE}</loc>`);
    expect(xml).toContain(`<loc>${SITE}pictures/whirlpool-galaxy/</loc>`);
    expect(xml).toContain(`<loc>${SITE}satellites/iss/</loc>`);
  });
});
