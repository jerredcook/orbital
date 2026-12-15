# Third-party data, imagery & models

Orbital's code is MIT (see LICENSE); the assets and live data it uses are not.
Everything below keeps its own terms — check them before reusing any bundled
file outside this project, and note that **the Albers / Jónsson maps are
personal, non-commercial use only**.

## Bundled in the repo

| Asset | Source | Terms |
|---|---|---|
| Planet & Sun surface maps (`public/textures/planets/`, except below) | [Solar System Scope](https://www.solarsystemscope.com/textures/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (resized) |
| Pluto, Ceres maps (`public/textures/planets/`), most moon maps (`public/textures/moons/`) | [Steve Albers' planetary maps](https://stevealbers.net/albers/sos/sos.html), compiled from public-domain NASA / JPL / USGS spacecraft imagery (Voyager, Galileo, Cassini, New Horizons, Dawn) | personal, **non-commercial** use |
| Callisto map | [Björn Jónsson](https://bjj.mmedia.is/) | personal, **non-commercial** use |
| Our Moon's map | Solar System Scope | CC BY 4.0 |
| Spacecraft 3D models (`public/models/`) | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) and [science.nasa.gov](https://science.nasa.gov/3d-resources/) | public domain / NASA media guidelines (recompressed: Draco + WebP) |
| Stars: beyond the solar system, and in the system view's sky (`public/galaxy/stars.bin`, `sky-stars.bin`, `galaxy.json`) | [ESA Gaia](https://www.cosmos.esa.int/web/gaia) Data Release 4 (via [ARI Heidelberg](https://gaia.ari.uni-heidelberg.de/)); star names and ~2,150 stars from the [HYG 4.1 catalog](https://github.com/astronexus/HYG-Database) | Gaia data: credit ESA/Gaia/DPAC. HYG: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) — **share-alike**: a changed copy of these three files must carry the same license |
| Galaxies beyond the Milky Way (`public/galaxy/galaxies.bin`, `galaxies.json`) | The [2MASS Redshift Survey](http://tdc-www.harvard.edu/2mrs/) (Huchra et al. 2012, ApJS 199, 26), its group catalog (Tully 2015, AJ 149, 171) and [Cosmicflows-3](https://vizier.cfa.harvard.edu/viz-bin/VizieR?-source=J/AJ/152/50) distances (Tully, Courtois & Sorce 2016, AJ 152, 50), from the VizieR catalogue service (CDS, Strasbourg; CfA mirror) | published research catalogs, used with citation as their authors and VizieR ask |
| Roman pictures in the star view (`public/galaxy/pictures/orion.jpg`, `carina.jpg`, `core.jpg`, `magellanic-cloud.jpg`, `fornax-a.jpg`) | NASA's [Nancy Grace Roman Space Telescope first images](https://science.nasa.gov/mission/roman-space-telescope/first-images) — credit **NASA, STScI, Caltech/IPAC** (image processing: J. DePasquale, A. Pagan, R. Hurt, D. Fadda, M. Rizzo, R. Akeson, A. Bellini) | NASA / STScI material: free to use as in the public domain, with credit ([STScI content use policy](https://www.stsci.edu/copyright)) |
| More Hubble and Webb pictures in the star view (`public/galaxy/pictures/rho-ophiuchi.jpg`, `ring.jpg`, `cats-eye.jpg`, `butterfly.jpg`, `lagoon.jpg`, `bubble.jpg`) | [ESA/Webb](https://esawebb.org/images/) and [ESA/Hubble](https://esahubble.org/images/) archives — Rho Ophiuchi: NASA, ESA, CSA, STScI, K. Pontoppidan, A. Pagan (STScI) · Ring: ESA/Webb, NASA, CSA, M. Barlow, N. Cox, R. Wesson · Cat's Eye: ESA, NASA, HEIC and the Hubble Heritage Team (STScI/AURA) · Butterfly: NASA, ESA and the Hubble SM4 ERO Team · Lagoon: NASA, ESA, STScI · Bubble: NASA, ESA, Hubble Heritage Team | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as distributed by ESA; credited on screen at each stop |
| Hubble pictures of galaxies in the star view (`public/galaxy/pictures/andromeda.jpg`, `triangulum.jpg`, `m81.jpg`, `centaurus-a.jpg`, `m83.jpg`, `pinwheel.jpg`, `whirlpool.jpg`, `sombrero.jpg`, `antennae.jpg`) | [ESA/Hubble](https://esahubble.org/images/) archive — Andromeda ([heic2501a](https://esahubble.org/images/heic2501a/)): NASA, ESA, B. Williams (University of Washington) · Triangulum ([heic1901a](https://esahubble.org/images/heic1901a/)): NASA, ESA, and M. Durbin, J. Dalcanton, and B. F. Williams (University of Washington) · Centaurus A ([heic1110a](https://esahubble.org/images/heic1110a/)): NASA, ESA, and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration; acknowledgment: R. O’Connell (University of Virginia) and the WFC3 Scientific Oversight Committee · M83 ([heic1403a](https://esahubble.org/images/heic1403a/)): NASA, ESA, and the Hubble Heritage Team (STScI/AURA); acknowledgement: William Blair (Johns Hopkins University) · M81 ([heic0710a](https://esahubble.org/images/heic0710a/)): NASA, ESA and the Hubble Heritage Team (STScI/AURA); acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics) · Pinwheel ([heic0602a](https://esahubble.org/images/heic0602a/)): European Space Agency & NASA; acknowledgements: project investigators for the original Hubble data: K.D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), and Y.-H. Chu (University of Illinois, Urbana); image processing: Davide De Martin (ESA/Hubble); CFHT image: Canada-France-Hawaii Telescope/J.-C. Cuillandre/Coelum; NOAO image: George Jacoby, Bruce Bohannan, Mark Hanna/NOAO/AURA/NSF · Whirlpool ([heic0506a](https://esahubble.org/images/heic0506a/)): NASA, ESA, S. Beckwith (STScI) and the Hubble Heritage Team (STScI/AURA) · Sombrero ([opo0328a](https://esahubble.org/images/opo0328a/)): NASA/ESA and the Hubble Heritage Team (STScI/AURA) · Antennae ([potw1345a](https://esahubble.org/images/potw1345a/)): ESA/Hubble & NASA | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as distributed by ESA ([usage terms](https://esahubble.org/copyright/)); resized here; credited on screen at each stop |
| Hubble and Webb pictures in the star view (`public/galaxy/pictures/helix.jpg`, `horsehead.jpg`, `crab.jpg`, `pillars.jpg`) | [ESA/Hubble](https://esahubble.org/images/) and [ESA/Webb](https://esawebb.org/images/) archives — Helix: NASA, ESA, C.R. O'Dell (Vanderbilt), M. Meixner, P. McCullough, G. Bacon (STScI) · Horsehead: NASA, ESA, Hubble Heritage Team (AURA/STScI) · Crab: NASA, ESA, J. Hester, A. Loll (Arizona State University) · Pillars of Creation: NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as distributed by ESA ([usage terms](https://esahubble.org/copyright/)); credited on screen at each stop |
| Gaia all-sky picture (`public/galaxy/sky.jpg`) | [ESA/Gaia/DPAC](https://www.esa.int/ESA_Multimedia/Missions/Gaia) | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) — **share-alike** (resized and re-saved as JPEG here) |
| Fallback element set (`public/fallback/active.tle`) | [CelesTrak](https://celestrak.org/) | CelesTrak data, credit Dr. T.S. Kelso |
| Asteroid / Trojan / Hilda / family orbits (`public/*.json`) | JPL Small-Body Database / Horizons | public domain, credit NASA/JPL |

## Streamed at runtime

| Service | Used for | Terms |
|---|---|---|
| [CelesTrak](https://celestrak.org/) | live TLEs + SATCAT | be polite (rate limits); credit CelesTrak |
| [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | all fetched orbital elements (via `tools/fetch-*-elements.mjs`) | public domain, credit NASA/JPL |
| Esri World Imagery | Earth base imagery | Esri terms of use, attributed on-screen |
| [NASA Solar System Treks](https://trek.nasa.gov/) | surface tile pyramids: the Moon, Mars, Mercury, Ceres, Titan, and Mimas, Enceladus, Tethys, Dione, Rhea, Iapetus, Phoebe | NASA media guidelines, attributed on-screen |
| [USGS Astrogeology](https://www.usgs.gov/centers/astrogeology-science-center) map server (`planetarymaps.usgs.gov`) | mission mosaics streamed onto the surface globes of Venus, Pluto, Charon, Triton, Io, Europa, Ganymede, Callisto (NASA Magellan, New Horizons, Voyager and Galileo data) | US Government work, public domain; attributed on-screen.  No published usage policy was found: tiles are asked for only when a visitor opens one of those globes, 512 px at a time, and the test suites never ask for any |
| Caltech Murray Lab / Esri | Mars CTX high-res mosaic | attributed on-screen |
| Cesium ion | Earth terrain/credit widget default | attributed on-screen |
| [GoatCounter](https://www.goatcounter.com/) | anonymous usage counts on the live site only (`src/analytics.js`) — no cookies, no personal data | free for non-commercial use |

## Libraries

| Library | License |
|---|---|
| [CesiumJS](https://cesium.com/platform/cesiumjs/) | Apache-2.0 |
| [satellite.js](https://github.com/shashwatak/satellite-js) | MIT |
| [Vite](https://vitejs.dev/) (build) | MIT |
| [Vitest](https://vitest.dev/) (tests) | MIT |
