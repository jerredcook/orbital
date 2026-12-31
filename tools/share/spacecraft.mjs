// spacecraft.mjs — the handful of spacecraft that get a share page of their own (tools/share/render.mjs).
//
// These are the ones the welcome card already offers by name.  The words are written by hand, so they say
// only what stays true: no crew by name, nothing that was news once.  What does change comes from the build:
// how high each satellite flies and how long an orbit takes (from its line in the satellite list this build
// publishes: Hubble has sunk some 30 miles in a few years), how many objects are in orbit and how many of
// them are Starlinks (tools/share/numbers.mjs), and how many of Hubble's and Webb's pictures are in the star view.
//
// Every line is a whole sentence with its subject first ("It is about 260 miles up and orbits Earth every 93
// minutes", not "About 260 miles up, orbiting Earth every 93 minutes"): the site's owner writes that way.
//
// Each picture is public/share/<slug>.jpg, a 1200×630 cut of a screenshot of the app
// (tools/make-share-cards.mjs), with `credit` written on it where it shows somebody else's work.
import { plus, siteFacts } from './numbers.mjs';

/**
 * Where a satellite flies, from its line in a TLE list: { miles, minutes }, the height of its orbit above the
 * equator and the time one orbit takes.  null if the list does not have it.
 */
export function orbitFromTle(text, norad) {
  const line = new RegExp(`^2 ${String(norad).padStart(5, '0')} .*$`, 'm').exec(String(text || ''));
  const laps = line ? parseFloat(line[0].slice(52, 63)) : NaN;            // a day
  if (!(laps > 0)) return null;
  const km = Math.cbrt(398600.4418 / ((2 * Math.PI * laps / 86400) ** 2));   // the orbit's half-width, from Kepler's third law
  return { miles: (km - 6378.137) / 1.609344, minutes: 1440 / laps };
}
/** "It is about 260 miles up and orbits Earth every 93 minutes.", or `otherwise` when the orbit is not known. */
export const whereItFlies = (orbit, otherwise) => (orbit
  ? `It is about ${Math.round(orbit.miles / 10) * 10} miles up and orbits Earth every ${Math.round(orbit.minutes)} minutes.` : otherwise);

/**
 * `hubble`, `webb`: pictures in the star view.  `starlinks`: how many in the catalog (0 if unknown).
 * `orbits`: { iss, hubble, tiangong } from orbitFromTle (each may be missing).
 * `counts`: { active, inactive, rocketBodies, debris }, how many objects are in each list (see numbers.mjs).
 */
export function spacecraft({ hubble, webb, starlinks = 0, orbits = {}, counts = {} }) {
  const { objects, working } = siteFacts({ counts });
  const some = plus(starlinks);                                          // "11,000+"
  const everything = `Orbital is a free 3D map that shows ${objects ? `all ${objects}` : 'all of the'} tracked objects in Earth orbit at their current positions.`;
  // (this sentence is the owner's own, from their description of the site)
  const overhead = 'You can also drop a point on the globe and it lists what is traveling overhead.';
  return [
    {
      slug: 'iss', name: 'The International Space Station',
      title: 'Where is the International Space Station right now?',
      where: whereItFlies(orbits.iss, 'It is about 250 miles up and orbits Earth every 90 minutes.'),
      description: `See where the International Space Station (ISS) is right now and what it is flying over. ${everything}`,
      text: [
        'The International Space Station (ISS) is about the size of a football field and astronauts have been living on it since November 2000. It moves at about 17,500 mph, so it only takes a few minutes to cross the sky.',
        `Orbital shows where the ISS is right now and what it is flying over. ${overhead}`,
      ],
      go: { hash: 'sat=25544', label: 'Track the ISS live' },
      alt: 'The International Space Station over Earth, with its orbit details beside it',
      credit: 'Earth imagery © Esri · Orbits: CelesTrak',
    },
    {
      slug: 'hubble', name: 'The Hubble Space Telescope',
      title: 'Where is the Hubble Space Telescope right now?',
      where: whereItFlies(orbits.hubble, 'It is almost 300 miles up and orbits Earth every 94 minutes.'),
      description: `See where the Hubble Space Telescope is right now in Orbital, a free 3D map of everything in Earth orbit. You can also fly out to ${hubble} of Hubble’s pictures and see them at their actual distances.`,
      text: [
        'Hubble launched in April 1990 and it is still working. Astronauts flew up on the Space Shuttle five times to repair it and add new instruments (the last time was in 2009).',
        `Orbital shows where Hubble is right now. You can also fly out to ${hubble} of Hubble’s pictures and see them at their actual distances.`,
      ],
      go: { hash: 'sat=20580', label: 'See where Hubble is now' },
      alt: 'The Hubble Space Telescope over Earth, with its orbit details beside it',
      credit: 'Earth imagery © Esri · Orbits: CelesTrak',
    },
    {
      slug: 'tiangong', name: 'Tiangong, China’s space station',
      title: 'Where is China’s Tiangong space station right now?',
      where: whereItFlies(orbits.tiangong, 'It is about 240 miles up and orbits Earth every 92 minutes.'),
      description: `See where China’s Tiangong space station is right now and what it is flying over. ${everything}`,
      text: [
        'Tiangong is China’s space station (the name means “heavenly palace”). China launched the first module in April 2021 and there has been a crew of three living on it since June 2022.',
        `Orbital shows where Tiangong is right now and what it is flying over. ${overhead}`,
      ],
      go: { hash: 'sat=48274', label: 'Track Tiangong live' },
      alt: 'Tiangong over Earth, with its orbit details beside it',
      credit: 'Earth imagery © Esri · Orbits: CelesTrak',
    },
    {
      slug: 'starlink', name: 'Starlink',
      title: some ? `See all ${some} Starlink satellites live` : 'See all of the Starlink satellites live',
      where: `There are ${some || 'thousands'} of them in orbit a few hundred miles up.`,
      description: `Orbital shows ${some ? `all ${some}` : 'all of the'} Starlink satellites at their current positions. It is a free 3D map of everything in Earth orbit with no accounts and no ads.`,
      text: [
        `Starlink is SpaceX’s satellite internet service. SpaceX has ${some || 'thousands of'} Starlink satellites in orbit right now${some && working ? ` (out of about ${working} working satellites in total)` : ''} and launches more almost every week.`,
        'Orbital shows all of them at their current positions so you can see how they cover the Earth.',
      ],
      go: { hash: 'group=starlink', label: 'See the Starlink satellites live' },
      alt: 'Earth wrapped in thousands of dots, each one a Starlink satellite',
      credit: 'Earth imagery © Esri · Orbits: CelesTrak',
    },
    {
      slug: 'webb', name: 'The James Webb Space Telescope',
      title: 'Where is the James Webb Space Telescope?',
      where: 'It is about a million miles from Earth.',
      description: `The James Webb Space Telescope is about a million miles from Earth. You can fly up to it in Orbital (a free 3D map of space) and then fly out to ${webb} of its pictures.`,
      text: [
        'The James Webb Space Telescope doesn’t orbit the Earth like Hubble does. It orbits the Sun about a million miles away from us (four times farther than the Moon), and its sunshield blocks the heat from the Sun, Earth and Moon so it stays cold enough to see infrared light. It launched on December 25, 2021.',
        `You can fly up to Webb in Orbital and see it up close. You can also fly out to ${webb} of Webb’s pictures and see them at their actual distances.`,
      ],
      go: { hash: 'jwst', label: 'Fly up to Webb' },
      alt: 'The James Webb Space Telescope, its gold mirror facing out',
    },
  ];
}

/** How many of the star view’s pictures a telescope took, read from how their captions begin. */
const TOOK = { Hubble: 'This is Hubble’s ', Webb: 'This is the Webb telescope’s ' };     // how each one's captions begin
export const picturesFrom = (STOPS, telescope) => STOPS.filter((s) => s.caption && TOOK[telescope] && s.caption.startsWith(TOOK[telescope])).length;
