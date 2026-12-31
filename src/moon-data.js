// moon-data.js — the reference data for the moons shown in the system view: the
// per-planet registry (display orbit parameters), the click-to-inspect physical
// facts, and which moons have a real surface texture.  Pure data; solarsystem.js
// consumes it when it builds the moon markers, spheres and info panels.  The real
// osculating orbital elements live separately in moon-elements.js (generated).

// Major moons per planet, with real mean orbital elements (JPL):
//   [name, real orbit radius (m), sidereal period (days), display factor,
//    inclination (deg), ascending node (deg)].
// In readable mode a moon orbits at factor × the planet's *rendered* radius, so
// the moons sit just outside the exaggerated disc in a legible, correctly-ordered
// spread; in true scale they sit at their real distance (mostly invisible, as in
// reality).  Real inclinations tilt each orbit, so a moon system reads as a 3D
// family of paths rather than a flat ring (Iapetus, and retrograde Triton at
// i≈157°, stand well out of plane).  Eccentricities are ≲0.03 and invisible at
// this scale, so the orbits are taken circular.
export const MOONS = {
  Earth:   [['Moon', 3.844e8, 27.32, 3.4, 5.14, 125]],
  Mars:    [['Phobos', 9.378e6, 0.319, 1.6, 1.08, 80], ['Deimos', 2.346e7, 1.263, 2.3, 1.79, 80]],
  Jupiter: [['Amalthea', 1.815e8, 0.498, 1.6, 0.37, 0], ['Thebe', 2.218e8, 0.675, 1.8, 1.08, 90],
            ['Io', 4.217e8, 1.769, 2.1, 0.04, 0], ['Europa', 6.711e8, 3.551, 2.7, 0.47, 180],
            ['Ganymede', 1.070e9, 7.155, 3.5, 0.20, 60], ['Callisto', 1.883e9, 16.69, 4.6, 0.19, 300],
            ['Himalia', 1.146e10, 250.6, 5.2, 27.5, 30]],
  Saturn:  [['Mimas', 1.855e8, 0.942, 1.7, 1.57, 0], ['Enceladus', 2.380e8, 1.370, 2.1, 0.01, 60],
            ['Tethys', 2.947e8, 1.888, 2.5, 1.09, 120], ['Dione', 3.774e8, 2.737, 2.9, 0.02, 180],
            ['Rhea', 5.270e8, 4.518, 3.4, 0.33, 240], ['Titan', 1.222e9, 15.95, 4.4, 0.35, 300],
            ['Hyperion', 1.481e9, 21.28, 5.0, 0.43, 200], ['Iapetus', 3.561e9, 79.32, 5.7, 15.5, 80],
            ['Phoebe', 1.295e10, 550.3, 6.2, 175.2, 120]],
  Uranus:  [['Puck', 8.6e7, 0.762, 1.45, 0.32, 60], ['Miranda', 1.299e8, 1.413, 1.8, 4.34, 100],
            ['Ariel', 1.909e8, 2.520, 2.3, 0.26, 160], ['Umbriel', 2.660e8, 4.144, 2.8, 0.21, 220],
            ['Titania', 4.358e8, 8.706, 3.4, 0.34, 280], ['Oberon', 5.835e8, 13.46, 4.0, 0.06, 340]],
  Neptune: [['Larissa', 7.35e7, 0.555, 1.5, 0.20, 0], ['Proteus', 1.176e8, 1.122, 1.9, 0.52, 60],
            ['Triton', 3.548e8, 5.877, 2.9, 157, 180], ['Nereid', 5.513e9, 360.1, 4.8, 7.09, 320]],
  Pluto:   [['Charon', 1.9596e7, 6.387, 2.6, 112.9, 227],
            ['Styx', 4.3024e7, 20.16, 3.3, 112.9, 350], ['Nix', 4.9593e7, 24.85, 3.7, 112.9, 350],
            ['Kerberos', 5.8409e7, 32.17, 4.2, 113.3, 350], ['Hydra', 6.5120e7, 38.20, 4.7, 112.6, 350]],
};

// Per-moon physical data for the click-to-inspect panel and the little spheres:
// r = mean radius (km), disc = discovery year (or 'antiquity'), by = discoverer,
// tint = surface colour, fact = one notable thing.  (Public-domain facts.)
export const MOON_FACTS = {
  Moon: { r: 1737, disc: 'antiquity', by: '', tint: '#cfc7b8', fact: 'It is tidally locked, so the same side always faces Earth. It most likely formed when a Mars-sized body hit the young Earth.' },
  Phobos: { r: 11, disc: 1877, by: 'Asaph Hall', tint: '#6b6258', fact: 'It orbits Mars in 7.7 hours, which is faster than Mars spins. It is spiraling inward and will break apart or crash in about 50 million years.' },
  Deimos: { r: 6, disc: 1877, by: 'Asaph Hall', tint: '#7a7165', fact: 'It is the smaller, outer moon of Mars. A thick layer of regolith makes it look smoother than Phobos.' },
  Amalthea: { r: 84, disc: 1892, by: 'E. E. Barnard', tint: '#a85a44', fact: 'It is the reddest object in the solar system. It was also the last moon discovered by eye through a telescope.' },
  Thebe: { r: 49, disc: 1979, by: 'Voyager 1', tint: '#8a7a6a', fact: 'It is a small inner moon, and the dust that comes off it forms one of Jupiter’s faint gossamer rings.' },
  Io: { r: 1822, disc: 1610, by: 'Galileo', tint: '#e3d96b', fact: 'It is the most volcanically active object known. It has hundreds of vents, and Jupiter’s tides keep them molten.' },
  Europa: { r: 1561, disc: 1610, by: 'Galileo', tint: '#d8c9ad', fact: 'It has a global saltwater ocean under a cracked shell of ice. It is one of the best places to look for life.' },
  Ganymede: { r: 2634, disc: 1610, by: 'Galileo', tint: '#9a8f80', fact: 'It is the largest moon in the solar system (it is bigger than Mercury), and it is the only moon with its own magnetic field.' },
  Callisto: { r: 2410, disc: 1610, by: 'Galileo', tint: '#6e6258', fact: 'It is the most heavily cratered body known. Its surface is ancient and has barely changed in billions of years.' },
  Himalia: { r: 85, disc: 1904, by: 'C. D. Perrine', tint: '#7d7468', fact: 'It is the largest of Jupiter’s captured outer moons. Its orbit is distant and steeply tilted.' },
  Mimas: { r: 198, disc: 1789, by: 'William Herschel', tint: '#cdd2d8', fact: 'Its huge Herschel crater makes it look like the Death Star.' },
  Enceladus: { r: 252, disc: 1789, by: 'William Herschel', tint: '#f0f4f8', fact: 'Geysers of water ice erupt from an ocean under its surface through the “tiger stripes” at its south pole. That ice forms Saturn’s E ring.' },
  Tethys: { r: 531, disc: 1684, by: 'G. D. Cassini', tint: '#cdd2d8', fact: 'It is almost pure water ice. It has a huge canyon named Ithaca Chasma and an impact basin named Odysseus.' },
  Dione: { r: 561, disc: 1684, by: 'G. D. Cassini', tint: '#c8cdd3', fact: 'Its bright wispy streaks turned out to be a network of tall ice cliffs.' },
  Rhea: { r: 764, disc: 1672, by: 'G. D. Cassini', tint: '#c5cace', fact: 'It is Saturn’s second-largest moon. It is icy and cratered, and it may once have had a faint ring of its own.' },
  Titan: { r: 2575, disc: 1655, by: 'Christiaan Huygens', tint: '#d9a441', fact: 'It is the only moon with a thick atmosphere, and it has rivers and seas of liquid methane on its surface. The Huygens probe landed there in 2005.' },
  Hyperion: { r: 135, disc: 1848, by: 'Bond & Lassell', tint: '#9a8a72', fact: 'It is porous and looks like a sponge. It tumbles chaotically and never settles into a fixed spin.' },
  Iapetus: { r: 734, disc: 1671, by: 'G. D. Cassini', tint: '#8a7c64', fact: 'One hemisphere is bright ice and the other is as dark as coal. It also has an unusual ridge that runs along its equator.' },
  Phoebe: { r: 107, disc: 1899, by: 'W. H. Pickering', tint: '#5a544c', fact: 'Saturn captured it and it orbits backward. Debris from it forms Saturn’s huge Phoebe ring. It was the first moon discovered in a photograph.' },
  Puck: { r: 81, disc: 1985, by: 'Voyager 2', tint: '#7d7468', fact: 'It is the largest of Uranus’s small inner moons. Voyager 2 discovered it while flying past Uranus.' },
  Miranda: { r: 236, disc: 1948, by: 'Gerard Kuiper', tint: '#b8bcc2', fact: 'Its surface is a jumble of different terrains. It has the tallest known cliff (Verona Rupes), which is about 20 km high.' },
  Ariel: { r: 579, disc: 1851, by: 'William Lassell', tint: '#c2c6cc', fact: 'It is the brightest and youngest-looking moon of Uranus. Deep fault valleys cut across its surface.' },
  Umbriel: { r: 585, disc: 1851, by: 'William Lassell', tint: '#6e6e76', fact: 'It is the darkest of Uranus’s large moons. It has an unexplained bright ring on its surface named “Wunda.”' },
  Titania: { r: 789, disc: 1787, by: 'William Herschel', tint: '#a89e92', fact: 'It is the largest moon of Uranus. It has huge canyons that are up to 1,500 km long.' },
  Oberon: { r: 761, disc: 1787, by: 'William Herschel', tint: '#9a8f84', fact: 'It is the outermost large moon of Uranus. It is ancient and cratered, and some of its crater floors have dark material on them.' },
  Charon: { r: 606, disc: 1978, by: 'James Christy', tint: '#a89f96', fact: 'It is half the size of Pluto, so the two orbit a point in the space between them and form a true binary. It has a dark red cap named Mordor Macula at its north pole.' },
  Styx: { r: 6, disc: 2012, by: 'Hubble (M. Showalter)', tint: '#c4c4c0', fact: 'It is the smallest and faintest of Pluto’s moons. Astronomers found it while searching for hazards ahead of the New Horizons flyby. It is named for the river of the underworld.' },
  Nix: { r: 20, disc: 2005, by: 'Hubble (Weaver & Stern)', tint: '#cbc5bd', fact: 'It tumbles chaotically because the gravity of Pluto and Charon keeps shifting. The length of its day is unpredictable and its poles can flip. One large crater has a reddish stain.' },
  Kerberos: { r: 6, disc: 2011, by: 'Hubble (M. Showalter)', tint: '#b8b4ae', fact: 'It has two lobes (two icy pieces that are gently stuck together). Astronomers predicted before the flyby that it would be as dark as coal, but New Horizons found that it is bright.' },
  Hydra: { r: 21, disc: 2005, by: 'Hubble (Weaver & Stern)', tint: '#d0d3d6', fact: 'It is the outermost moon of Pluto and it is coated in nearly pure water ice. It spins chaotically about once every 10 hours, which is faster than any other moon of Pluto.' },
  Larissa: { r: 97, disc: 1981, by: 'H. Reitsema et al.', tint: '#7a716a', fact: 'It is a small, irregular inner moon that orbits Neptune in well under a day. Astronomers first detected it from the ground during a star occultation in 1981, and Voyager 2 confirmed it later.' },
  Proteus: { r: 210, disc: 1989, by: 'Voyager 2', tint: '#5e5a54', fact: 'It is one of the darkest objects in the solar system. It is about as big as a body can get and still be lumpy instead of round.' },
  Triton: { r: 1353, disc: 1846, by: 'William Lassell', tint: '#d6cfc0', fact: 'Neptune captured it from the Kuiper Belt and it orbits backward. It has nitrogen geysers and one of the coldest surfaces ever measured (about 38 K).' },
  Nereid: { r: 170, disc: 1949, by: 'Gerard Kuiper', tint: '#8a857c', fact: 'It has one of the most eccentric orbits of any moon. It goes far out from Neptune and back on each orbit.' },
};

// Real surface maps for the major moons (tools/fetch-moon-textures.mjs).  The
// rest — Titan's haze, the Martian moons, the small irregulars — have no useful
// global map and stay flat-tinted spheres.
export const MOON_TEX = {
  Moon: 'moon.jpg', Io: 'io.jpg', Europa: 'europa.jpg', Ganymede: 'ganymede.jpg',
  Callisto: 'callisto.jpg', Mimas: 'mimas.jpg', Enceladus: 'enceladus.jpg', Tethys: 'tethys.jpg',
  Dione: 'dione.jpg', Rhea: 'rhea.jpg', Iapetus: 'iapetus.jpg', Miranda: 'miranda.jpg',
  Ariel: 'ariel.jpg', Umbriel: 'umbriel.jpg', Titania: 'titania.jpg', Oberon: 'oberon.jpg',
  Triton: 'triton.jpg', Charon: 'charon.jpg',
};
export const MOON_TEX_DIR = `${import.meta.env.BASE_URL}textures/moons/`;
