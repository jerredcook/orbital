// tour.js — "Take the tour": a guided, narrated flight through the real sky.
// Twelve stops in two parts (five around Earth, seven beyond), each one true thing worth knowing, each riding navigation the
// app already has (select/fly, group focus, coverage, the timelines, the system
// view, the showpieces).  Manual Next/Back so people read at their own pace; a
// stop's go() prepares its own state via tidy(), so stops are order-independent
// and safe to re-enter from anywhere the user wandered off to.
//
// Copy rules: plain text (rendered with textContent), short, concrete, and only
// facts we'd defend — this is the teaching surface of the app.

// Far enough back to see the GPS shell (26,600 km from Earth's centre) across
// the longer side of any screen, with Earth still a good part of the view.
// From there a few dozen ordinary dots are lost among the stars, so this stop
// draws them larger.
const GPS_VIEW_KM = 55_000;
const GPS_DOT_SCALE = 2.4;

const STOPS = [
  {
    title: 'The International Space Station',
    story: 'This is the International Space Station (ISS). It is about the size of a football field, it is 400 km up and it moves at 7.7 km per second. It orbits Earth every 92 minutes, so the astronauts on board see 16 sunrises a day. Astronauts have been living on it since November 2000.',
    go: (d) => { d.tidy(); d.ensureEarth(); d.inspectByNorad(25544); },
  },
  {
    title: 'Starlink',
    story: 'Every dot you see now is a Starlink internet satellite. More than half of all working satellites are Starlinks. They fly in tilted rings about 550 km up, and the rings make the crisscross pattern you see. They are spread out so there is always one passing overhead.',
    go: (d) => { d.tidy(); d.ensureEarth(); d.clearSelection(); d.focusGroup('starlink'); d.flyHome(); },
  },
  {
    title: 'GPS',
    story: 'These are the GPS satellites. There are only a few dozen, but they are 20,200 km up, so each one sees a third of the planet. The glow shows how many are in view from every point on Earth. They cover the whole planet, which is why your phone always knows where it is. Their atomic clocks correct for Einstein’s relativity, and GPS would drift by kilometers a day without that.',
    // (flyOut, not flyHome: the home view sits about 16,000 km from Earth's centre,
    // INSIDE this shell — every GPS satellite was off-screen, and a tester turned
    // the empty globe round 16 times looking for them.  November 2026.)
    go: (d) => { d.tidy(); d.ensureEarth(); d.clearSelection(); d.focusGroup('gps'); d.setCoverage(true); d.setDotScale(GPS_DOT_SCALE); d.flyOut(GPS_VIEW_KM); },
  },
  {
    title: 'Geostationary orbit',
    story: 'This satellite is 35,786 km up. That is the one altitude where an orbit takes exactly as long as Earth’s rotation, so the satellite stays over one spot on the ground. Weather and TV satellites use this orbit, and they all share one crowded ring around the equator.',
    go: (d) => { d.tidy(); d.ensureEarth(); const n = d.findGeo(); if (n != null) d.gotoSat(n); },
  },
  {
    title: 'Launch history from 1957 to today',
    story: 'This animation starts with Sputnik alone in 1957. More satellites go up during the Cold War, and GPS arrives in the 70s and 80s. The numbers jump after 2019 because reusable rockets made launches cheap. Most of everything ever launched went up in the last few years.',
    go: (d) => { d.tidy(); d.ensureEarth(); d.clearSelection(); d.playTimeline(); },
  },
  {
    title: 'The Moon',
    story: 'The Moon is 384,400 km away. You could line up all of the other planets in the solar system in that gap and have room to spare. The Moon is tidally locked, so we always see the same side. Nobody had seen the far side until a spacecraft photographed it in 1959. Twelve people have walked on it.',
    go: (d) => { d.tidy(); d.showMoon(); },
  },
  {
    title: 'The solar system',
    story: 'This is the whole solar system, and every planet is at its current position. Orbital compresses the spacing so you can see everything at once. You can switch on “True scale” later to see how empty space really is. Light from the Sun takes hours to cross what you are looking at. You can click on anything here to fly to it.',
    go: (d) => { d.tidy(); d.showSystem(); },
  },
  {
    title: 'Jupiter and its moons',
    story: 'Jupiter has more mass than all of the other planets combined. The four bright moons that orbit it are the ones Galileo discovered with his small telescope in 1610. That proved that not everything orbits the Earth. Io is the most volcanically active object known, and Europa has a saltwater ocean under its ice that may be the best place to look for life.',
    go: (d) => { d.tidy(); d.gotoBody('Jupiter'); },
  },
  {
    title: 'Saturn and its rings',
    story: 'Saturn’s rings are almost pure water ice. They are billions of tumbling pieces that range from the size of dust to the size of a house. The rings are about 250,000 km wide but mostly only tens of meters thick. The tilt you see is real, and the moons move through and around them.',
    go: (d) => { d.tidy(); d.gotoBody('Saturn'); },
  },
  {
    title: 'Pluto and Charon',
    story: 'Pluto is 5.5 light-hours from the Sun. It has an area in the shape of a heart, and the bright lobe of the heart is a glacier of frozen nitrogen the size of Texas. New Horizons photographed it in 2015. Its moon Charon is so large that the two orbit a point in the space between them.',
    go: (d) => { d.tidy(); d.gotoBody('Pluto'); },
  },
  {
    title: 'Interstellar object 3I/ATLAS',
    story: 'This arc doesn’t close because 3I/ATLAS is not in orbit around the Sun. It came from interstellar space, passes the Sun once and then leaves forever. It is only the third interstellar object that astronomers have found passing through, after ʻOumuamua and Borisov.',
    go: (d) => { d.tidy(); d.gotoBody('3I/ATLAS'); },
  },
  {
    title: 'Voyager 1',
    story: 'Voyager 1 launched in 1977. It is now more than 25 billion km away in interstellar space, and it is the most distant human-made object. Its radio signal takes almost a full day to reach us, and it is still sending data back. It has a golden record of sounds from Earth bolted to its side in case anyone ever finds it.',
    go: (d) => { d.tidy(); d.ensureEarth(); d.inspectShowpiece('voyager1'); },
  },
];

// The tour is in two parts.  The first five stops stay in Earth orbit and are
// the whole tour for anyone short on time: the card counts "1 / 5", and the
// fifth stop offers "Finish here".  The other seven (the Moon, the planets, the
// Voyagers) follow for whoever wants them, counted "1 / 7".  It used to read
// "1 / 12" throughout; a first-time tester asked for "a short two or three
// steps onboarding" and clicked through the last seven stops in 65 seconds
// (November 2026).
export const SHORT_TOUR = 5;
export const TOUR_STOPS = STOPS.length;

/**
 * Pure: where stop `at` (0-based) sits — its number within its part, the
 * part's length, and whether it is the last stop of the short tour or of all.
 */
export function tourProgress(at, total = TOUR_STOPS, short = SHORT_TOUR) {
  const first = at < short;
  return {
    n: first ? at + 1 : at - short + 1,
    of: first ? short : total - short,
    endOfShort: at === short - 1 && total > short,
    last: at === total - 1,
  };
}

export function initTour(deps) {
  const $ = (id) => document.getElementById(id);
  const card = $('tour-card');
  let at = -1;   // -1 = tour off

  function render() {
    const s = STOPS[at];
    const p = tourProgress(at);
    $('tour-step').textContent = `${p.n} / ${p.of}`;
    $('tour-title').textContent = s.title;
    $('tour-story').textContent = s.story;
    $('tour-back').disabled = at === 0;
    // At the end of the short tour: stop here, or carry on to the second part.
    $('tour-hint').hidden = !p.endOfShort;
    $('tour-stop').hidden = !p.endOfShort;
    card.classList.toggle('tour-break', p.endOfShort);   // three buttons: on a phone the main one takes its own row
    $('tour-next').textContent = p.last ? 'Finish ✓' : p.endOfShort ? 'Moon and planets →' : 'Next →';
  }

  function show(i) {
    at = i;
    render();
    card.hidden = false;
    deps.closeDrawer();          // the show happens on the globe, not in the drawer
    STOPS[at].go(deps);
  }

  function start() { if (at < 0) show(0); }
  function next() { if (at < 0) return; at === STOPS.length - 1 ? end(true) : show(at + 1); }
  function back() { if (at > 0) show(at - 1); }
  function end(finished = false) {
    if (at < 0) return;
    at = -1;
    card.hidden = true;
    deps.tidy();                 // leave no tour state armed (group / coverage / timeline)
    if (finished) deps.toast('That is the end of the tour. The guide (click on the “Help” button) covers everything else.', 8000);
  }

  $('tour-next').addEventListener('click', next);
  $('tour-back').addEventListener('click', back);
  $('tour-stop').addEventListener('click', () => end(true));
  $('tour-close').addEventListener('click', () => end(false));

  return { start, next, back, end, get active() { return at >= 0; } };
}
