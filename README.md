# ORBITAL - live satellite tracker

Orbital shows all 32,000+ tracked objects at their current positions: about
17,000 working satellites, 2,900 dead ones, 2,200 spent rocket bodies and 10,700
pieces of debris.  You can also fly out to the solar system, the stars and other
galaxies.  It is a free site with no accounts and no ads.

The live site is at https://jerredcook.github.io/orbital/ and there is a
[user guide](https://jerredcook.github.io/orbital/guide/).

Orbital is a live 3D map.  It opens with the working satellites only, and you
can switch on the other three kinds in the side panel.  It computes positions
with SGP4 (satellite.js) in a web worker and draws with CesiumJS.

## Quick start

```bash
npm install
npm run dev
```

Open the printed localhost URL.  The app loads the satellites from the site's
own `data/` folder and never from CelesTrak directly.  `npm run dev` and
`npm run build` create that folder on your laptop from the snapshot committed
with the code (`tools/prepare-data.mjs`), and they do not need network access.

You do not need any API keys or accounts.  The globe streams Esri World Imagery
without a key and shows the attribution on screen.  The imagery is
high-resolution satellite photography (street-level in populated areas).  You
can zoom from the view of the whole constellation all the way down to ~80 m
above your own street.  (If you ever add a Cesium Ion token, you can swap in
Bing Aerial and World Terrain for 3D relief.  See the provider block at the top
of `src/main.js`.)

**Install it as an app.**  Orbital is a PWA (`public/manifest.webmanifest`,
`public/sw.js`, icons in `public/icons/` from `tools/icon.svg`).  Open it in
Chrome on Android and tap **Install app** (or the **Install** button on the
welcome screen).  On an iPhone, tap Share and then **Add to Home Screen**.  It
then opens full-screen from an icon on the home screen and updates itself
whenever the site is redeployed.  (The service worker serves navigations
network-first and caches the app's own hashed assets stale-while-revalidate.  It
leaves cross-origin tiles and TLE feeds to the network.)  The first visit gives
the service worker a list of what the page loaded, so one visit is enough for
the app to reopen offline (from the cached shell and the cached element sets).

## Controls

| Action | Input |
|---|---|
| Rotate globe | left-drag |
| Zoom | scroll / pinch |
| Tilt | middle-drag or ctrl-drag |
| Select satellite | click a dot |
| What the dots are | Blue, violet, yellow and orange are **active satellites** by orbit (LEO / MEO / GEO / HEO), pink is **inactive satellites**, green is **rocket bodies** and gray is **debris** and objects not yet identified. Each color has a legend row with a live count and a switch. The globe opens with the active satellites only. The other three kinds start switched off, and your device keeps your choice (`src/legend-prefs.js`). Headline counts (the first-visit card, the timeline, capture mode) count active satellites only |
| Search | `/` or click the search box (name or NORAD ID) |
| Deselect / close | `Esc` or click empty space |
| First visit | A small starter card beside the globe (never over it) has the live satellite count and four buttons: **Find the Space Station**, **Watch 1957 → today**, **Take the tour**, **Fly out to the stars and galaxies**. It goes away for good once you pick a satellite, press one of them or use the top bar (`src/starter.js`) |
| Help | The `?` button opens the welcome card (a 3-tip intro and quick-jump chips). **"Read the guide"** opens the full in-app guide. It is its own scrollable page documenting every feature (also at `#guide`) |
| Time warp | − / + buttons, NOW to return to real time |
| Launch timeline | Use the side panel toggle, or open the app at **`#timeline`** to go straight to it, playing. Scrub or ▶-play from 1957 to today to watch the tracked objects add up by launch year, and era banners show the milestones. A run takes about 40 s at normal speed and is not linear. The sparse early decades go by quickly and the Starlink years get a third of the time (the same pacing as capture mode). While it is on, a readout on the globe shows the year, how many of today's active satellites had been launched by then, play/pause and ✕, so it works on a phone without opening the side panel |
| Conjunctions | side panel toggle: every pair now within 5/10/25 km (click a row to fly there) |
| Screening | select a satellite → "Screen close approaches": its passes within 25 km over the next 24 h |
| Ground station | side panel toggle → **⌖ set location** → click the globe to drop a station (it is saved for next time). A worker predicts every satellite pass over the next 24 h (above 10/25/50°). They stream in sorted by rise time, with peak elevation and duration. Click a pass to jump the clock to its peak and fly to the satellite |
| See the spacecraft | select → Follow → scroll in: the dot becomes a 3D model inside 150 km |
| Visit the Moon | `◐ Moon` (top bar) opens a separate lunar globe you can rotate and zoom down to the surface. `← Back to Earth` or `Esc` returns |
| Fly the solar system | `☉ System` (top bar) opens a heliocentric view of the Sun, all eight planets on their real orbits, the five dwarf planets (Ceres, Pluto, Haumea, Makemake, Eris) on their real tilted, eccentric orbits (dashed), comets (Halley, Encke, Hale-Bopp, NEOWISE) on their real orbits (glowing, and selecting one frames the whole orbit) and the three known interstellar visitors (ʻOumuamua, Borisov, 3I/ATLAS) on their unbound hyperbolic paths (open violet arcs). It also has the asteroid belt, the two Jupiter Trojan clouds (~60° ahead of and behind Jupiter), the Hilda group's 3:2-resonance triangle, the major asteroid families as colored rings (toggle and legend, top right), major moons, Saturn's rings, and ESA's Gaia star sky. Click anything (planet, dwarf planet, moon or robotic spacecraft) to fly to it and orbit or zoom around it (like the tracker does with Earth), down to just above its surface. A moon opens a panel with its size, orbit, discovery and a fact, and a spacecraft opens one with its operator, arrival, status and mission. A planet's panel has a **Show moon orbits** button that draws its moons' orbits. Toggle **True scale**. From Earth you can drop into the satellite tracker or the Moon. `Esc` or exit returns |
| Fly out to the stars | In the system view, **✦ Fly out to the stars** flies you through 415,000 real stars from ESA's Gaia DR4 at their actual distances. Drag to turn, scroll or pinch to move. **Fly out** goes 12,000 light-years, and a second press goes on out to 17,000 galaxies across 300 million light-years. There are stops at Alpha Centauri, Sirius, Vega, the Pleiades, Betelgeuse, the nearest known black hole, and 120 telescope pictures where the objects in them are: Roman's Orion Nebula, Carina Nebula and Milky Way core; Webb's Pillars of Creation, Rho Ophiuchi, L1527, HH 49/50, L483, NGC 1333, HH 211, IC 348, Serpens Nebula, NGC 1514, Ring Nebula, Southern Ring Nebula, NGC 6072, Cat's Paw Nebula, Westerlund 1, Wolf-Rayet 124 and NGC 6440; Hubble's Ghost, Egg, Helix, Horsehead, Veil, Cone, Crab, Cat's Eye, S106, Butterfly, Twin Jet, Lagoon, Trifid, Monkey Head, Southern Crab, Hourglass, Red Rectangle, Ant, Hubble's Variable, Little Ghost, Boomerang and Bubble nebulae, NGC 1999, HH 46/47, HH 110, HH 24, NGC 281, M22, NGC 5189, NGC 7027, NGC 2440, NGC 2392, Pismis 24, M92, M79, Cassiopeia A, AG Carinae, 47 Tucanae, Omega Centauri, M13, M80, M15, Westerlund 2, NGC 3603 and V838 Monocerotis; the European Southern Observatory's NGC 6729, Lupus 3, Pencil, Dumbbell, Toby Jug, Flame, Medusa, Abell 33, NGC 1788, Gum 15, Seagull, Southern Owl, Omega, Sharpless 29, Prawn, Running Chicken and Gum 41 nebulae, M78, IC 1295, NGC 6188, RCW 38, the Jewel Box, NGC 3293, NGC 2467, Thor's Helmet, Sh2-284, ESO 577-24, NGC 2899, M4, RCW 34, NGC 6752, IC 5148, the Dark Wolf Nebula, NGC 6397, Fleming 1, M107 and NGC 6362; and eighteen in other galaxies (Webb's Tarantula Nebula, N159 and NGC 346, Hubble's Cosmic Reef, N49, NGC 2074, SNR 0509, SN 1987A, NGC 1850, N11, NGC 290 and NGC 602 and ESO's NGC 2035, N44, N55, NGC 2100 and NGC 371, in the Magellanic Clouds, and Webb's NGC 604, in Triangulum). There are also stops at 101 of the galaxies in their pictures (Hubble's Andromeda, Triangulum, NGC 4214, NGC 2403, M81, the Cigar Galaxy, Centaurus A, M83, NGC 4449, Black Eye Galaxy, Pinwheel, M106, Whirlpool, NGC 7090, NGC 2683, M66, NGC 2903, NGC 6744, M96, Sombrero, NGC 2841, M60, NGC 4302, M100, NGC 5866, NGC 1566, NGC 1672, NGC 5584, Antennae, NGC 7049, NGC 1309, NGC 2623, NGC 1705, NGC 7331, NGC 4522, NGC 4402, NGC 4526, NGC 2775, NGC 7714, NGC 2207, NGC 2787, NGC 3511, NGC 4388, NGC 4639, NGC 4051, NGC 5248, NGC 4394, NGC 3810, NGC 4689, NGC 4571, NGC 5907, NGC 2336, NGC 5728, NGC 3147, NGC 4618, NGC 2500, NGC 4753, NGC 5921, NGC 5806, NGC 6000, NGC 3583, NGC 7541, NGC 5468, NGC 976 and NGC 7038; Roman's Large Magellanic Cloud and Fornax A; the European Southern Observatory's Small Magellanic Cloud, Barnard's Galaxy, WLM, NGC 300, NGC 55, NGC 247, Sculptor Galaxy, NGC 7793, NGC 4945, NGC 1313, NGC 3621, NGC 3628, NGC 1792, Needle Galaxy, The Eyes, NGC 1232, NGC 3981, NGC 3169, NGC 7727, NGC 6902, NGC 4650A and NGC 7252; Webb's M95, NGC 1512, NGC 1433, NGC 2283, M99, NGC 4535, NGC 2566, NGC 3256, NGC 7469, Arp 220, IC 1623 and Stephan's Quintet, the farthest at 277 million light-years) and at the Virgo, Fornax and Perseus clusters. **▶ Take the tour** flies to twelve of the stops by itself, nearest first, and then home. `#galaxy` links straight in, and `#galaxy=tour` starts the tour |
| Share a picture or a spacecraft | Each telescope picture in the star view has its own page (for example `pictures/pillars-of-creation/`), and there are also pages for five well-known spacecraft (`satellites/iss/`, `hubble`, `tiangong`, `starlink`, `webb`). Each page shows the picture, says what it is, and has a button that opens the map at that spot. When you share a link to one of these pages, the preview shows the picture. `pictures/` is a gallery of all of them, and `sitemap.xml` lists every page for search engines |
| See moons & rings | Click a planet in the system view and the camera frames its moons (Galilean, Titan, Luna, Triton…), and its rings for Saturn |
| Descend to a planet or a moon | Select a planet, or one of 14 moons (Jupiter's four big ones, eight of Saturn's, Triton, Charon) → **Descend to the surface**.  The mission mosaics on the globe get sharper as you zoom. Mars, Mercury, Ceres, Titan and Saturn's icy moons have NASA Treks tiles. Venus, Pluto, Charon, Triton, Io, Europa, Ganymede and Callisto have USGS Astrogeology's mosaics streamed over the shipped map. The gas giants have one map each.  Named places are labeled (Olympus Mons, Pluto's heart, Pele, where Huygens landed).  Keep zooming on Mars and the color Viking overview changes to the ~5 m/px CTX mosaic (~46× sharper, real craters and channels under every landing site). Landing sites are pinned at their real coordinates (gold = crewed, orange = rover, cyan = lander). `← Back` / `Esc` returns |
| Landing sites | The surface globes show Mars rovers and landers (Viking → Perseverance, Zhurong), the Moon's Apollo and Luna/Lunokhod/Surveyor/Chang'e/Chandrayaan sites, and Venus's Venera landers (near side only as you rotate) |
| Planetary spacecraft | Fly to a planet to see its robotic orbiters alongside its moons, colored by status (the top-right legend explains them): **bright cyan** = operating, **dim slate** = derelict (dead but still in orbit), and spacecraft that **deorbited fade out** (orange) and are gone. The **Spacecraft timeline** (bottom left) plays or scrubs from 1971 by arrival year, animates the deorbit fades live, and shows its own era banners |

## Architecture

```
index.html                  UI shell (top bar, legend, info panel, time bar)
src/style.css               dark telemetry theme
src/main.js                 Cesium scene, picking, selection, UI wiring
src/swarm.js                custom GPU point-cloud primitive (one draw call)
src/moon.js                 standalone lunar globe (Moon ellipsoid + LRO imagery)
src/solarsystem.js          heliocentric view: Sun, planets, rings, moons, sky
src/galaxy.js               the stars beyond the solar system: its own small WebGL view over the system view
src/galaxy-data.js          the star file's format, the stops, the telescope pictures and the captions (pure)
src/cosmos-data.js          the galaxy file's format and the captions for the view from outside the Milky Way (pure)
src/sky-frame.js            galactic ⟷ ecliptic: places the Gaia sky and stars behind the planets (pure)
src/bodyglobe.js            descend to a planet's or a moon's surface globe
src/surface-maps.js         which worlds have a globe, and the pictures draped on each (pure)
src/surface.js              landing sites and named places pinned on the surface globes
src/ephemeris.js            JPL Keplerian planet positions (pure, no Cesium globe)
src/scale.js                readable ⟷ true-scale mapping for the system view
src/belt.js                 belt + Trojans + Hildas + families: Kepler swarms
src/data.js                 loads the satellite data from the site's data/ folder; saved copy + update checks
src/catalog-parse.js        TLE / SATCAT parsing and orbit classification (pure; shared with the build tools)
src/decode.js               SATCAT owner & launch-site code expansion
src/propagator.worker.js    SGP4 for the full catalog, off the main thread
src/tca.worker.js           closest-approach search for conjunction pairs
src/passes.worker.js        ground-station pass prediction (look-angle sweep)
tools/make-models.mjs       generates the generic spacecraft GLBs
public/models/              ISS + Hubble (NASA) and generated generics
```

These are the design decisions that are worth knowing before you extend it:

- **Two propagation paths.**  The web worker recomputes every position in the
  catalog (32,000+ objects) every 600 ms at the simulation clock's current time.  That is far below one pixel of
  motion per update at global zoom.  The main thread also propagates the
  *selected* satellite every frame, so close-up motion and the live
  altitude/speed readout are smooth.
- **Positions are Earth-fixed (ECF).**  satellite.js propagates in ECI, and the
  worker converts with the GMST for the sample time.  Cesium's default frame is
  Earth-fixed, so the coordinates go in without another conversion.
- **The orbit track** is one full period sampled in ECI and projected at the
  current GMST.  That draws a closed ellipse instead of the ground-relative
  spiral.  Swap in the per-sample `gmst` if you prefer ground tracks.
- **Regime classification** (LEO/MEO/GEO/HEO) comes from SATCAT period and apsis
  data, and it falls back to TLE mean motion.  Debris keeps its regime for the
  info panel, but the globe draws it as its own legend category.
- **Rendering is one draw call.**  `swarm.js` is a custom Cesium primitive.  It
  keeps positions in two float32 vertex buffers (high/low encoded for
  relative-to-eye precision).  The alpha of each point's color is also its
  visibility flag, and picking uses a per-point pick-ID color attribute.  Each
  worker tick is two `bufferSubData` uploads.  The primitive uses Cesium
  renderer internals that are exported but not documented (`DrawCommand`,
  `ShaderProgram`, …), so treat every Cesium upgrade as something that may break
  it.
- **Conjunctions are a spatial hash in the worker.**  The hash is a uniform grid
  with cell size = threshold.  Each object checks its 27 neighbor cells, and the
  worker runs an exact distance test on the candidates.  That costs O(n + pairs)
  per tick.  The worker drops pairs closer than 250 m as docked or part of the
  same complex (the ISS and CSS modules each have their own NORAD IDs and would
  otherwise keep the top of the list at 0.0 km).  The main thread pools the
  overlay polylines and never removes them, because
  `PolylineCollection.removeAll()` destroys polyline materials and crashes the
  render loop on the next add if you share or reuse them.
- **Closest-approach forecasts run in a second worker**, so a TCA batch
  (~50 ms/pair: a 30 s coarse grid over 24 h, then ternary refinement) never
  stalls the position ticks.  The worker receives only the two TLEs for each
  pair.  The app caches the result for each pair until that pair's TCA has
  passed.  The caveat is that a 30 s grid can miss the true minimum of a
  fast-crossing encounter (closest window ≪ 1 s).  The candidates come from the
  live view, which finds co-moving pairs, so the smooth-curve assumption holds
  in practice.
- **Screening one target against the catalog** first filters by altitude band
  (perigee-to-apogee overlap ± 75 km).  An object whose band can't reach the
  target's band can never come close.  It then sweeps the objects that are left
  on a 120 s coarse grid against precomputed target positions.  It runs a 15 s
  fine scan wherever a pair comes under 950 km (the worst excursion a 120 s gap
  can hide at LEO crossing speeds) and a ternary refinement under 300 km.  It
  uses `satellite.sgp4` (minutes-since-epoch) directly instead of
  `satellite.propagate`.  Skipping the per-call Date/jday math makes an ISS
  screen (~9k candidates, ~6.5M propagations) take about a second.  It catches
  crossing geometries as well as co-moving ones.  The staged gates were
  validated against an independent 1 s brute-force search on a 51.6° × 120.4°
  inclination pair.
- **Ground-station passes** (`src/passes.worker.js`) follow the same pattern as
  that screening to find when each satellite rises above *your* horizon.  The
  worker builds the station's ECF position and local east/north/up basis once.
  It precomputes the GMST for each step by advancing it linearly
  (`gmst0 + ω·Δt`), so the ECI→ECF rotation costs a couple of multiplies per
  sample instead of a `gstime` call.  It then walks a 60 s grid for every
  satellite and computes elevation = `asin(los·up / |los|)`.  Each run above the
  horizon becomes a pass.  The worker bisects the min-elevation crossings to get
  the exact rise and set, and it refines the peak with a ternary search.  The
  look-angle math was checked against `satellite.ecfToLookAngles` (it agrees to
  0.0000°), and rise/set bisect to el ≈ the threshold within ~0.01°.  A latitude
  prefilter (station |lat| vs the satellite's max sub-point latitude + the
  horizon's Earth-central angle) skips the satellites that are never visible.
  Near-geostationary objects are dropped, and any run that spans the whole
  window is discarded, since neither is a discrete *pass*.  Clicking a pass
  moves `viewer.clock` to the peak of the pass, so the catalog jumps to that
  instant and the camera frames the satellite over the station.
- **The Solar System view** (`src/solarsystem.js`) is a third Cesium Viewer with
  the globe switched off (`globe: false`), because there is no body under the
  camera in heliocentric space.  Planet positions come from JPL low-precision
  Keplerian elements (`src/ephemeris.js`).  They were validated by checking that
  Earth's heliocentric longitude comes out within a degree of the real value.
  *Everything* (positions and radii) passes through one switchable readable⟷true
  scale mapping (`src/scale.js`).  There are four Cesium problems to know about
  here.  (1) Orbit polylines **must** set `arcType: NONE`.  The default GEODESIC
  densifies each segment along Earth's ellipsoid, and with billion-meter arcs
  the renderer runs out of memory and crashes.  (2) Entity ellipsoids silently
  drop **image** materials (they render flat white because they have no texture
  coordinates).  So the planets are a `Primitive` with `EllipsoidGeometry`
  (POSITION_NORMAL_AND_ST) and `MaterialAppearance`, and the view moves them
  each frame by writing `modelMatrix`.  (3) Billboards only render from a real
  image **URL** here.  `<canvas>`/data-URL images and `sizeInMeters` billboards
  silently don't draw (the Sun glow is a PNG file, pixel-sized with
  `scaleByDistance`).  (4) `flyToBoundingSphere`'s `HeadingPitchRange` is
  singular at the geocenter, so the view aims the opening camera at the origin
  explicitly.  The shared Earth clock drives the planets.  The Earth loop that
  normally ticks that clock is idle while this view is up, so this view ticks it
  by hand each frame.  The stars are ESA's Gaia all-sky picture on a *finite*
  celestial sphere (not an infinite skybox), so the imagery gains detail as you
  zoom out toward it.  The view caps the camera's zoom-out just inside the
  sphere, so you approach the stars without flying through them.
- **The belt, the moons and the rings** all use the same scale map.  The
  asteroid belt ([src/belt.js](src/belt.js)) reuses the satellite swarm
  primitive (`new SatSwarm(n, { boundingRadius })`).  It solves Kepler's
  equation for 14k orbits on a throttled tick, runs them through
  `scenePosition`, and draws them in one draw call.  The same module also
  renders **Jupiter's Trojans**.  They are ~2,700 of the real largest members on
  a second swarm (cooler tint), and there is no procedural fill.  Their
  osculating elements already librate ~±60° from Jupiter and share its period,
  so the two clouds (L4 leading, L5 trailing, ~1.5:1 like the real ones) form
  and move with Jupiter on their own.  The module also renders the major
  **asteroid families** as their own colored swarm (with a toggle and a legend
  at the top right).  There are 14 families (Vesta, Flora, Eos, Themis, Koronis,
  Hygiea, Eunomia, Hungaria…) with the ~600 brightest members of each, tinted by
  taxonomy.  A family is a cluster in *proper*-element space (a, e, sin i) and
  **not** in physical position (its members are spread all around their orbits).
  So each member carries its real Nesvorný proper a/e/i (the tightest family
  signature) and gets a *random* orbital phase.  The result is a set of
  inclined, colored rings through the belt instead of blobs.  Themis and Hygiea
  overlap in radius but are split by inclination, Hungaria is a high-i ring
  inside the belt, and Koronis is a tight low-i band.  The **Hilda group** is
  ~1,150 asteroids in 3:2 mean-motion resonance with Jupiter (a ≈ 3.97 AU).  It
  uses the same code and keeps its real angles (like the Trojans and unlike the
  families).  The Hildas are locked in resonance, so they librate around
  Jupiter's L3/L4/L5 and trace the **Hilda triangle**, which rotates with
  Jupiter.  (A present-day snapshot confirms this.  It shows a ~2× density
  contrast that peaks at the three vertices and has its minimum toward Jupiter.)
  Two-body propagation reproduces today's snapshot and smears the triangle only
  under long time-warp.  The belt, the Trojans, the Hildas and the families all
  run through one generic `createKeplerSwarm` core (with per-point color for the
  families).  The moons (Luna, the Galileans and Amalthea, seven of Saturn's,
  five Uranian, Triton and Proteus) carry real JPL mean elements.  These include
  period and *inclination*, so each orbit tilts realistically (Iapetus and
  retrograde Triton are visibly out of the plane).  Each moon is an entity with
  a marker and a label, and its `CallbackProperty` position is the host planet's
  position plus an inclined circular offset.  The view sizes the offset to the
  planet's *rendered* radius in readable mode (so the moons clear the
  exaggerated disk) and to their real distance in true scale.  The **manmade
  orbiters** (Mars's orbiters, Akatsuki, Juno, BepiColombo, plus the historic
  Mariner 9, Viking, Magellan, Galileo and Cassini) use the same code.  Each one
  carries its arrival and end years and a deorbit flag.  `probeAppearance(year)`
  maps those to a look: operating (cyan), derelict (dim), or deorbiting (orange,
  alpha fading over ~1.5 yr).  It uses the *fractional* timeline year, so the
  fades animate during playback.  It uses today's date when the timeline is off,
  so the default view shows each spacecraft's real present status.  Their orbits
  are schematic (real altitudes are ~1 to 1.5 planet radii).  The view is meant
  to show what is there, when it arrived, and whether it is still working.
  Saturn's rings are a custom double-sided annulus geometry (UV.s = inner→outer)
  with the alpha ring texture, and the view transforms it each frame to Saturn's
  position and tilt.
- **Descend to a planet** ([src/bodyglobe.js](src/bodyglobe.js)) reuses the
  moon.js pattern.  It is a Cesium globe scoped to the planet's own `Ellipsoid`
  (passed to the *Viewer*, so the camera controller collides against the right
  surface), and it shows the layers that
  [src/surface-maps.js](src/surface-maps.js) lists for that planet.  Only one
  globe exists at a time, on a shared container, to keep the WebGL-context count
  low.  Switching planets destroys it and builds a new one.  The system scene
  idles underneath and comes back when you exit.  A guard flag stops the system
  view from acting on Esc while a planet globe is open.
- **Mars has a second, sharper layer.**  The Bruce Murray Lab global **CTX
  mosaic** (~5 m/px, ~46× finer, Esri-hosted, keyless) is a second imagery layer
  on top of the color Viking base.  The layer's `minimumTerrainLevel` gates it,
  so it loads only once you descend past Viking's depth.  (Using the provider's
  `minimumLevel` instead would clamp every tile up to level 8 and send tens of
  thousands of requests at the global view, and Cesium warns against exactly
  that.)  The color Viking base shows through where CTX has a gap.  **The tiling
  scheme needs care.**  Treks/CTX pyramids are equirectangular (2×1 tiles at
  level 0), but `UrlTemplateImageryProvider` *defaults to WebMercator* (1×1).
  Leaving it implicit (as the Mars, Mercury **and** Moon globes originally did)
  addresses the tiles wrongly.  Then only the western hemisphere renders
  (stretched), and the geographic landing-site markers sit over the wrong
  terrain.  Every Treks/CTX provider now gets an explicit
  `GeographicTilingScheme`.  (Earth's Esri World Imagery really *is* Web
  Mercator, so it keeps the default.)
- **Every other world's pictures are data**
  ([src/surface-maps.js](src/surface-maps.js)).  Each world has a list of layers
  from bottom to top.  `local` is a map that ships with the app.  `tiles` is a
  ready-made pyramid (NASA Treks, the CTX mosaic).  `wms` is USGS Astrogeology's
  map server.  The app asks it for 512-pixel tiles in `image/vnd.jpeg-png` (JPEG
  where a tile is all picture, and PNG with a clear hole where nothing was
  photographed, so the layer below shows through).  `wash` is the local map
  again, drawn faintly, to put its color back over a sharper gray mosaic.  Three
  things caused problems.  (1) Most of the shipped Albers maps are drawn 0…360°,
  the mosaics are drawn −180…180°, and Solar System Scope's Venus is drawn
  south-up.  The app rolls or turns the local map on a canvas once, before it
  goes on the globe (each offset was measured by correlating the map against the
  mosaic).  (2) Treks' Titan pyramid is laid out 0…360° although it is addressed
  as −180…180°, so the app asks for its columns halfway around
  (`shiftedColumn`).  (3) A sharper layer that only starts partway down leaves
  the middle of the globe a different color from its limb, where the tiles are
  coarser, so the mosaics show from level 0.  The app works out how near the
  camera may come from the sharpest layer (about 350 of its pixels across the
  view).  The globe still opens on the shipped map when both servers are
  unreachable (`mapServersDown` in the failure suite).  **The test suites never
  ask USGS for a tile.**  Its server draws each one to order, so
  `scripts/celestrak-stub.mjs` answers those requests with a clear pixel in
  every browser the suites open.

## Roadmap (good Claude Code sessions)

1. **More debris.**  Add the full SATCAT DEB population from space-track.org GP
   data (~25k more objects).  The swarm renderer can handle that many, and the
   SGP4 worker may need batching by then.
2. **More real models.**  17 spacecraft have real models now.  ESA publishes
   Sentinel and Galileo models (Sketchfab, CC-BY-NC-SA), and the mapping in
   `modelFor` takes one line per spacecraft.  The TESS and JWST models are
   already in `public/models/`, and the app will use them once their element
   sets appear in the catalog.
3. **Smarter refresh cadence.**  The site refreshes its data from CelesTrak
   every four hours (see below).  It would be nice to schedule that from
   CelesTrak's own update times instead of a fixed interval.
4. **All-vs-all screening.**  Per-target screening exists.  The full
   SOCRATES-style catalog × catalog sweep is ~18k targets × the same pipeline.
   It needs smarter sieving (an orbit-path/MOID filter after the band filter)
   and probably batching across several workers.
5. **More worlds and detail.**  The overview, the asteroid belt, the major moons
   (with real JPL elements and inclinations), Saturn's rings, ESA's Gaia
   star sky, and descend-to-surface globes for every planet all ship now.  The
   next thing worth doing is **3D terrain relief** on the surface globes.
   `CustomHeightmapTerrainProvider` is the hook, but it needs a global MOLA/LOLA
   elevation grid, and Treks doesn't expose one as open tiles (unlike the
   imagery).  The blocker is sourcing and hosting a downsampled DEM (or adding a
   Cesium Ion token, which has Mars terrain ready-made).  The Jupiter Trojans,
   the major main-belt asteroid families (Themis, Eos, Koronis…) and the Hilda
   group (3:2 resonance triangle) now ship as their own swarms.  Higher-res /
   regional imagery (Mars CTX/HiRISE) on the surface globes is still open.

Data freshness and resilience:

- **The site serves its own satellite data.**  Browsers never contact CelesTrak
  or Space-Track.  The deploy workflow runs `tools/fetch-data.mjs` every four
  hours, and it asks two sources:
  - It asks **Space-Track** (U.S. Space Command) for everything in orbit.  That
    is about 32,700 objects (working satellites, dead ones, spent rocket bodies
    and debris) with the owner, launch date and site of each, in one request.
    Space-Track needs an account, and the login is in the `SPACETRACK_USER` and
    `SPACETRACK_PASSWORD` repository secrets (`tools/spacetrack.mjs` has the
    terms: redistribution is approved "conditioned on appropriate citation",
    element data at most once an hour).
  - It asks **CelesTrak** for its curated active list, which decides which
    satellites count as active.  That is one request about once a day.  The list
    changes slowly, so the fetch reuses the list the site already has between
    those requests, and it presumes that a satellite launched since then is
    active.  The app tells the visitor about this in two places.  The panel of a
    presumed satellite says that Orbital shows it as active because it launched
    recently.  If CelesTrak stays unreachable
    until the list is three days older than the orbits, the bottom of the
    welcome card gives the list's date and warns that a few satellites may be
    shown as active or inactive wrongly (`activeListNote` in `src/data.js`).
  The workflow validates the result (`tools/satellite-data.mjs`,
  `tools/tle-snapshot.mjs`) and builds it into the site as `data/active.tle`,
  `inactive.tle`, `rocketbodies.tle`, `debris.tle`, `satcat.json` (owner, launch
  and type per object) and `meta.json`.  It then puts the site through all three
  browser suites and publishes it without committing anything.  A push within
  3½ hours of the last refresh reuses the live site's copy and asks neither
  source.  A pull-request build never asks.  A new visitor downloads about
  2.0 MB from GitHub Pages.  (Every browser fetched ~9 MB from CelesTrak
  directly until 0.4.0.  CelesTrak rate-limits heavy clients and then firewalls
  them, and the download never arrived for one visitor in four.  A caching bug
  on this project's second day (12 June 2026) made every page reload during
  development download the 2.7 MB catalog file again (41 times) and the active
  list (85 times, ignoring the refusals).  The developer's home address stayed
  firewalled until CelesTrak lifted the block on 20 November, once the fixes
  were confirmed.)
- **"What is this?"**  `data/about.json` has a one-line description, a photo and
  the English Wikipedia article for each object that has a Wikidata entry
  (~7,500 objects, ~1,900 photos).  It also has what each satellite was for and
  when it is believed to have stopped working.  That part comes from GCAT, which
  lists every payload ever launched.  `tools/fetch-about.mjs` gathers it about
  once a day with one Wikidata query, one GCAT file, and the Commons API for the
  author and license of any photo that is not already credited.
  `tools/about-data.mjs` merges it, and the app loads it the first time you
  select something (`src/about.js`).  It has its own stamp, so its daily change
  never makes a browser download the elements again.  Nothing about it can fail
  a deploy.  If a source is missing, the site keeps the file it has.  A photo
  with no known credit is left out.  The text is shown as text (it comes from
  sources anyone can edit).  An end date is only stated for a satellite that the
  active list no longer carries.
- **Without Space-Track.**  A fork with no login uses CelesTrak alone, and so
  does a run where Space-Track does not deliver.  It gets fresh active
  satellites and keeps the rest of the catalog as the site last had it.  (It
  uses CelesTrak's three debris clouds and catalog file if there is nothing to
  keep, as it did before 0.5.0.)  A laptop build has active satellites only,
  from the committed snapshot.  If Space-Track delivers nothing for two days,
  the workflow marks the run failed after deploying, so the owner finds out
  about an expired account.  Space-Track allows one catalog request an hour.
  The fetch remembers the time of the last one between runs (in the same
  `.fetch-state.json`), so a run that fetched and then failed its tests is not
  followed by another fetch.
- **When the refresh fails.**  CelesTrak's
  [usage policy](https://celestrak.org/usage-policy.php) asks automated clients
  to stop at the first answer that is not HTTP 200 and tell a human.  CelesTrak
  firewalls the address of a client that ignores this.  So the first failed
  answer (an error status, a timeout, or a page that is not the list) ends that
  run's requests, fails a scheduled run (GitHub emails the owner), and starts a
  24-hour hold.  Nothing asks CelesTrak during the hold (`.fetch-state.json`,
  carried between runs in the Actions cache).  The site keeps the data it has.
  A code push still deploys and carries the live data forward.  The app's
  "positions extrapolated" badge appears after three days without new elements.
  A run that cannot CONNECT to CelesTrak at all is different.  GitHub's runners
  share addresses with every other GitHub user, and CelesTrak has already
  firewalled some of those addresses (about one run in three, in the first day).
  That ends the run's requests but does not start a hold (nothing was answered,
  and the next run comes from another address).  A scheduled run fails only when
  CelesTrak answers with an error, or when the site's data is 12 hours old.
- **Six-digit catalog numbers.**  Catalog numbers passed 99,999 on 11 July 2026.
  The TLE text format has five characters for the number, and CelesTrak leaves
  newer objects out of TLE-format answers entirely.  The app was missing about
  1,400 objects until 0.4.1, including four months of launches.  The fetch now
  asks for OMM CSV, which carries everything.  `tools/omm.mjs` writes it out as
  element text with Alpha-5 numbers above 99,999 (`A0000` = 100000 … `Z9999` =
  339999, the convention Space-Track uses).  SGP4 never reads the number, and
  `src/catalog-parse.js` decodes it for display, search and links.  The tests
  check the conversion against a real CelesTrak sample, against the SGP4
  library's reading of each line, and by reproducing all ~16,000 lines of the
  committed snapshot byte for byte.  The longer-term route is to feed OMM
  straight to SGP4 (`json2satrec`, which is available now that the app is on
  satellite.js 7).
- **What a browser does.**  It keeps the last data it downloaded (in Cache
  Storage) with its stamp, which is a hash of the three files that comes from
  `meta.json`.  The app draws that saved copy at once when it starts
  (`loadCatalogLocal()`).  It then asks for `meta.json` (a few hundred bytes) on
  every page load and every 30 minutes after that, and it downloads the lists
  only if the stamp has changed.  So a reload always shows the latest data, and
  the date of the data is at the bottom of the welcome card, under the version.
  The app diffs the NORAD ID set against a saved snapshot after each download
  and swaps the new catalog in place.  `applyCatalog()` carries each dot's last
  position and the current selection across, so you do not see the swap.  The
  app then shows a toast with what changed (new IDs are launches, dropped IDs
  are decays or delistings).  It treats a size jump of more than 20% as a
  partial load or the recovery from one, and it takes the new set as its
  baseline without a toast.
- **When the site's data cannot be read.**  Every request has a timeout.  A
  returning visitor keeps the saved copy.  A first visit falls back to the
  snapshot committed with the code (`public/fallback/active.tle`, which
  `.github/workflows/refresh-snapshot.yml` replaces every Monday with the live
  site's copy).  The app shows a notice with Retry if that is gone too.  It
  spaces the attempts ≥ 20 minutes apart.

Design notes for the 3D close-up view:

- **The selected satellite renders as a 3D model inside 150 km** (`Follow`, then
  scroll in).  There are real published models for the ISS, Hubble, Terra, Aqua,
  Aura, ICESat-2, Landsat 8/9, Sentinel-6A/B, OCO-2, Suomi NPP, Swift, Fermi,
  Chandra, GRACE-FO, and the TDRS satellites (NASA solar system site and
  github.com/nasa/NASA-3D-Resources).  Everything else gets a generic model for
  its class from `tools/make-models.mjs`.  The generic models are a bus with
  wings, a Starlink flat panel, a nav-sat with a nadir antenna farm and no dish
  for the Galileo, GPS and BeiDou constellations, an EO/SAR bus with the long
  side-mounted antenna for the Sentinels, a spent stage and a debris shard.
  `modelFor` picks one by NORAD ID or name pattern.  Each real model carries a
  scale factor, because the units of the published GLBs are not consistent
  (native Terra is 26 km long and native TDRS is 0.9 m).  `tools/fix-models.mjs`
  strips texture bindings that reference missing UV sets, which otherwise make
  Cesium's shader compile fail (Terra and Hubble were published that way).
- **Planetary probes in the solar-system view** also change from a dot to a
  model up close.  Each one is nadir-locked to its planet and has a short tail
  behind it along its orbit.  Juno, Cassini and MRO use their real NASA models
  (`REAL_PROBES` in `solarsystem.js`), and the rest use a generic
  deep-space-probe model from `make-models.mjs`.  Spacecraft with a very long
  magnetometer boom (MESSENGER, Magellan, Galileo) stay generic, because the
  real GLB makes the body too small to see at icon scale.
- **Solar-system positions are real.**  The planets use JPL's low-precision
  Keplerian elements.  The moons (`moon-elements.js`), the probes
  (`probe-elements.js`), the dwarf planets (`dwarf-elements.js`) and the comets
  (`comet-elements.js`) carry real osculating elements from **JPL Horizons**.
  The elements are ecliptic J2000 (planet-centered for moons and probes,
  heliocentric for dwarfs and comets).  The `fetch-moon-elements`,
  `fetch-probe-elements`, `fetch-dwarf-elements` and `fetch-comet-elements`
  tools fetch them, and the shared Kepler solver in `ephemeris.js` propagates
  them.  The five IAU dwarf planets (Ceres, Pluto, Haumea, Makemake, Eris)
  follow their real tilted, eccentric orbits (verified <0.02° vs Horizons) and
  have dashed orbit rings.  Pluto's orbit crosses Neptune's, and Eris is out
  past 90 AU at 44° inclination.  Pluto and Ceres are textured globes (real New
  Horizons and Dawn maps).  Haumea, Makemake and Eris stay solid-tinted.  Pluto
  carries **all five moons**.  Charon (elements from Horizons, 0.0° vs fresh
  vectors) is half Pluto's size and is on a steeply tipped 6.4-day orbit.  The
  two make a true binary, and Charon has its real New Horizons map.  The other
  four are the small, chaotically tumbling moons Styx, Nix, Kerberos and Hydra.
  The small moons use **barycentric** Horizons elements, because Charon's
  gravity makes Pluto-centered osculating elements useless (Styx shows e≈0.5).
  They also use their published sidereal periods (the binary's 6.4-day forcing
  aliases the two-epoch derivation).  They are verified within ~2° of Horizons
  vectors across 18 months.  You can enter both Pluto and Ceres as navigable
  globes.  Pluto ("Explore the globe") uses its 2k New Horizons map, which is
  the best global data that exists.  Ceres ("Descend to the surface") uses the
  real Dawn FC photo-mosaic tile pyramid from NASA Treks (~140 m/px).  Four
  well-known comets (Halley, Encke, Hale-Bopp, NEOWISE) follow their real orbits
  (verified <0.1° vs Horizons), and the view draws them as cyan glowing orbits.
  A comet has no sphere (the nucleus is too small to see).  Selecting one frames
  its whole orbit, capped so that the giant long-period orbits keep the planets
  in view.  The `fetch-comet-elements` tool auto-resolves the latest apparition
  record for periodic comets.
- **Interstellar visitors are unbound.**  ʻOumuamua, Borisov and 3I/ATLAS
  (`interstellar-elements.js`, from `fetch-interstellar-elements`) are on
  **hyperbolic** orbits (e = 1.2 / 3.3 / 6.1), so `ephemeris.js` has a
  hyperbolic Kepler solver (`M = e·sinh(H) − H`) and a renderer for open arcs.
  The arcs are violet trajectories that arrive, pass the Sun once and leave
  (they are not closed loops).  The solver propagates them by mean motion (no
  period exists).  They are verified <0.05° vs Horizons, for both positions and
  distances.  The major moons come out within ~1° of Horizons, and the tiny,
  fast-precessing inner moons come out within a few degrees.  The fetch derives
  each moon's precise mean-longitude rate in two steps.  A short baseline fixes
  an unambiguous coarse rate, and a long baseline counted with *that* rate gives
  the precise period.  It does this because the raw osculating period mis-counts
  turns for fast moons over many orbits.  Probes get their real orbit shape and
  orientation (Juno's eccentric polar ellipse, etc.).  The view caps the
  eccentricity and anchors the periapsis so the orbit frames sensibly, and it
  re-sizes the orbit to the planet when you toggle **True scale**.  Selecting a
  probe draws its real orbit ring.  Spacecraft that Horizons doesn't track keep
  a generic illustrative orbit.
- **Spacecraft that do not orbit Earth** (`SHOWPIECES` in `src/showpieces.js`)
  never enter Earth's catalog.  They are the Lagrange-point observatories (JWST
  and WMAP at L2, and SOHO, DSCOVR and ACE at L1), the deep-space probes
  (Voyager 1 & 2, Pioneer 10, New Horizons) and other heliocentric/solar
  spacecraft (Parker Solar Probe, Spitzer, Kepler, Ulysses, Deep Space 1).  Each
  is its own entity that turns slowly.  The app places the L1/L2 ones from the
  live direction of the Sun.  It puts the deep-space ones in a fixed far
  direction, and the blurb gives the real distance.  You can reach one by
  **search** (matched on word boundaries) or by a `#<id>` deep-link, and Orbital
  only renders it when you are near it.  All of them use real public-domain NASA
  models.
- The model entity's position and orientation are `CallbackProperty`s that
  propagate SGP4 at the exact render time.  Don't switch them to imperative
  per-tick updates.  Cesium's tracked-camera update runs before clock-tick
  listeners, so stepped positions lag the camera by one frame, and the model
  visibly tears at 200 m range and 7.6 km/s.  Orientation is +X along velocity
  and +Z toward zenith.
5. **Desktop wrap.**  Run `npm create tauri-app` and point it at this Vite
   project.  You get a native menu-bar app for ~10 MB.
6. **Ground stations and passes.**  This ships now (**Ground station** in the
   side panel).  You can drop a station on the globe and a worker predicts every
   pass over the next 24 h.  It would be worth adding a pass detail card
   (rise/peak/set azimuths, magnitude), sun-lit vs eclipsed passes for naked-eye
   visibility, and multiple saved stations.

## Data sources

- Orbital elements and catalogue details for everything in orbit:
  [Space-Track.org](https://www.space-track.org) (U.S. Space Command, 18th
  Space Defense Squadron), redistributed under its blanket approval for
  basic SSA data, with this citation.
- Which satellites are active: [CelesTrak](https://celestrak.org)
  (Dr. T.S. Kelso).  The deploy workflow fetches both and this site serves them.
  The app credits both, with links, at the bottom of the side panel and of the
  in-app guide.  Please respect their bandwidth.  If you fork this, keep the
  refresh at four hours or slower, and never fetch from a browser or a test.
- Descriptions, photos and article links: [Wikidata](https://www.wikidata.org)
  (CC0) and [Wikimedia Commons](https://commons.wikimedia.org).  Each photo is
  under its own license, and the app credits its author where it shows the
  photo.
- What each satellite was for and when it stopped working: data from GCAT
  (J. McDowell, [planet4589.org/space/gcat](https://planet4589.org/space/gcat)),
  CC-BY.
- Orbital computes the close approaches it shows from these public elements,
  which Space-Track warns "should not be used for conjunction assessment
  prediction".  They illustrate how crowded orbit is and they are not warnings.
- Spacecraft 3D models: courtesy NASA (solarsystem.nasa.gov 3D resources and
  github.com/nasa/NASA-3D-Resources).  A spacecraft without a published model
  gets a generated generic model for its class, which is not its real design.
- Globe imagery: Esri World Imagery (© Esri, Maxar, Earthstar
  Geographics, and the GIS User Community), streamed from
  server.arcgisonline.com with attribution displayed in-app.
- Lunar imagery: NASA/USGS LRO WAC Global Mosaic (303 ppd, ~100 m/px), streamed
  keylessly from NASA's Solar System Treks (trek.nasa.gov).  The Moon is a
  *second* Viewer on the `Ellipsoid.MOON` globe.  You must pass the ellipsoid to
  the Viewer (`ellipsoid: Ellipsoid.MOON`) and not just to its `Globe`.  The
  camera controller collides against `scene.ellipsoid`, so a Moon globe with an
  Earth `scene.ellipsoid` renders the right sphere but stops the camera 6,378 km
  out, and you can never reach the surface.  Earth's WGS84 math is not affected,
  because the two scenes hold their own ellipsoids.
- The galaxies beyond the Milky Way (`public/galaxy/galaxies.bin`,
  `galaxies.json`) are the far end of the star view, and you reach them by
  flying out twice.  There are 17,574 galaxies out to 300 million light-years.
  `tools/galaxy/build-galaxies.mjs` builds them from two catalogs that
  `tools/galaxy/fetch-galaxies.mjs` downloads from the VizieR mirror at CfA
  Harvard (the home copy at CDS was not answering in December 2026).  **Which
  galaxies.**  They are the 2MASS Redshift Survey (Huchra et al. 2012; every
  galaxy brighter than K = 11.75, none within 5° of the Milky Way's plane) as
  grouped by Tully (2015), plus the Cosmicflows-3 galaxies the survey lacks (the
  Magellanic Clouds, Andromeda, the nearby dwarfs).  **How far.**  Each group
  gets the better of two distances.  The first is its velocity over a Hubble
  constant of 75 km/s/Mpc (wrong by the group's own motion, about 4 Mpc
  anywhere).  The second is the error-weighted average of its members' measured
  Cosmicflows-3 distances (better when the group is near, or when many members
  were measured).  The build does not use Cosmicflows-3's own group column,
  because its groups differ from the survey's (it puts the Whirlpool's companion
  in a nearer cloud).  **The one thing filled in.**  Both ways give a whole
  group one distance, which would draw each cluster as a flat plate facing us,
  so the build spreads the members in depth as widely as they are spread across
  the sky (a repeatable scatter seeded by catalog number).  The brightest member
  of a group stays at the group's distance, and a member whose own distance is
  known more finely than the group is deep keeps its own distance.
  `src/cosmos-data.js` has the file format (8 bytes a galaxy, the star file's
  scheme in kiloparsecs) and the captions.  The view draws the galaxies with the
  stars' shader and their own exposure, which follows the camera out.  The stars
  fade into one dot between 1 and 5 million light-years, and the view leaves out
  the black holes, star names and picture labels past 33,000.
- Telescope pictures in the star view (`public/galaxy/pictures/`): the Orion
  Nebula, part of the Carina Nebula and the Milky Way's core from the **Nancy
  Grace Roman Space Telescope**'s first images (released 7 December 2026; credit
  NASA, STScI, Caltech/IPAC), scaled down from NASA's 33 MB copies.  Each
  picture is a flat sheet at the nebula's position and distance.  It is as wide
  as the sky it covers and it faces the Sun (`PICTURES` and `placePicture` in
  `src/galaxy-data.js`).  The view draws each pixel as the brighter of the
  picture and what is behind it (`EXT_blend_minmax`).  That makes the picture's
  black sky disappear.  It also keeps the picture and the backdrop from adding
  up to white when you look from the Sun, where a picture lies over the same
  patch of the Gaia sky backdrop that it shows.  The core picture is
  26,000 light-years out, which is twice as far as the edge of the star map.
  Its measured turn (7 stars) agrees to within a degree with the picture being
  lined up on the galactic plane, south up.  The releases give a position but
  not which way is north, so each picture's turn, scale and center were measured
  by matching its bright stars to Gaia's.  The match used 15 of the 30 brightest
  stars for Orion (north is 30° clockwise of up).  It used only 4 for Carina
  (80°), which has few bright stars that are not saturated, so treat that one as
  good to a few degrees.  A flight to a picture stops on the Sun's side of it,
  at the range where its diagonal fits the screen.
  Ten more come from ESA's Hubble and Webb archives (esahubble.org, esawebb.org,
  CC BY 4.0; the pictures themselves are NASA/ESA/STScI work): Webb's Pillars of
  Creation, Rho Ophiuchi and Ring Nebula, and Hubble's Helix, Horsehead, Crab,
  Cat's Eye, Butterfly, Lagoon and Bubble nebulae.  (The Cat's Eye is the one
  picture that the second check below could not confirm, because it is a small
  round blob in every survey.)  Those pages state each picture's center, field
  and turn ("north is N° left of vertical").  Every picture (including Roman's)
  was then checked a second way.  Each one was turned against a north-up DSS2 or
  2MASS view of the same field from CDS's `hips2fits` service, and the
  best-fitting turn came out within a degree of the number used.
  The view fetches a picture only when it is first needed (when you pick its
  stop, or when it is big enough on screen to draw), and each stop shows its own
  picture's credit.  That credit line is beside the caption box in a wide
  window.  It runs along the bottom when the window is under 1,280 pixels wide
  (and on a phone), and the view measures its height so the caption box and the
  Fly-to list stop above it.  The Fly-to list scrolls inside itself and follows
  the flight.  It scrolls to its Galaxies group when the camera is past
  60,000 light-years, and back to its top when the camera is near the Sun again.
  It only does this on a free flight.  When you pick a stop, the list brings
  that stop into view instead.  You can click every name that the view draws.
  `resolve()` in `src/galaxy.js` turns a link word (`slug()` of the name, so
  `#galaxy=deneb` or `#galaxy=hydra-cluster`) into one of the stops.  It makes a
  stop on the spot for the 782 named stars, the other black holes and the named
  galaxies without one, and the caption comes from `starCaption()` or
  `galaxyCaption()`.  The big number at a stop is the distance of the object
  itself (the camera moves around it a short distance away).  It is the camera's
  distance during a flight, and it eases into the object's distance over the
  last third of the way.  The view turns the Gaia sky backdrop down at a picture
  stop, so the picture is not lost against the Milky Way.
  **The tour** (`TOUR` in `src/galaxy-data.js`, flown by `tripTick()` in
  `src/galaxy.js`) is twelve of the stops in order.  It flies to each one, stays
  as long as its caption takes to read (`stayFor()`, 8 to 16 seconds, drifting
  in on a picture or around a star), goes on to the next, and flies home after
  the last one.  It takes about four minutes in all.  The tour ends where it is
  if you click or touch the view or press any other button, and its button then
  offers to go on from there.  Its button is the only one in the row while the
  tour runs.  The tour also holds a screen wake lock where the browser has one,
  so a phone's screen doesn't turn off partway through.
  **The search box** at the top of the Fly-to list (`find()` in `src/galaxy.js`)
  narrows the list as you type.  `stopRank()` matches a stop's label and its
  other names (`AKA` in `src/galaxy-data.js`: M31, Eagle Nebula, LMC).  It
  ignores case, accents, apostrophes and spaces, and it ranks a name that begins
  with what you typed above a name where a later word begins with it.  The
  search box offers up to eight more after the list, from everything else the
  map has a name for (the named stars, the other black holes, the named galaxies
  without a stop).  Enter flies to the best match, Esc clears the box before it
  leaves the view, and `/` puts the cursor in the box.  The box is a round
  button at the left end of the row on a narrow screen, and it opens when it
  takes the cursor.
  **Adding a picture.**  Take the numbers from the picture's archive page and
  check them with `tools/galaxy/fit-picture.mjs`, which lays the picture over a
  survey view of the same sky (the notes above `PICTURES` in
  `src/galaxy-data.js` say what was found for each).  A picture with
  `round: true` (Omega Centauri, which has stars all the way to its edges) fades
  out in a circle and not along its four sides.  Then run
  `node tools/make-share-cards.mjs`, which makes the picture's preview card and
  thumbnail (`public/galaxy/cards/`, `public/galaxy/thumbs/`).  The build stops
  if a picture has none.
- **The share pages** (`pictures/<id>/`, `pictures/`, `satellites/<name>/`, `sitemap.xml`) are not in the
  repo: `npm run build` writes them into `dist/` straight after Vite, from the same `PICTURES`
  and `STOPS` the star view uses (`tools/build-share-pages.mjs`, with the words and the HTML in
  `tools/share/`).  The app is a single page, so before these pages every picture and satellite
  was only reachable by a `#` link.  Search engines do not index `#` links, and a link preview
  of one looks the same as the front page.  Each share page has its own title, description and
  preview card, and a button that opens the app at that spot.  The numbers on the spacecraft
  pages (how many objects are in orbit, how many are Starlinks, how high the ISS is) are counted
  from the satellite lists at build time.  The spacecraft cards (`public/share/`) are screenshots
  of the app, retaken with `node tools/make-share-cards.mjs --spacecraft` while the built site
  is being served.  The file `public/googleed13ea0531007a68.html` is Google Search Console's
  proof that the owner controls the site (the sitemap is submitted there).  It has to stay in
  the repo, because Google checks for it again from time to time.
- Pictures of other galaxies (`public/galaxy/pictures/`; the entries of
  `PICTURES` with a `galaxy`): Hubble's Andromeda mosaic, Triangulum, M81,
  Centaurus A, M83, Pinwheel, Whirlpool, Sombrero and Antennae from ESA's
  archive, and Roman's Large Magellanic Cloud bar and Fornax A.  The view puts
  each picture on its galaxy's dot.  That is in the direction the picture was
  taken and at the distance the galaxy file has for that galaxy.  (The view
  places the pictures again when the galaxies load.  `ly` in the table is the
  same number, rounded, and a unit test keeps the two in agreement.)  So the
  Sombrero's picture is at 43 million light-years (its group's distance) instead
  of the 30 million that its release page quotes.  The view does not draw these
  pictures while the camera is among the mapped stars (within about
  30,000 light-years of the Sun), because the Gaia backdrop already shows
  Andromeda and the Clouds from there.  It fetches a picture only once it is
  about 16 pixels across.  A stop at one of these pictures waits for the galaxy
  file, as the cluster stops do.  The ESA pictures use the center, field and
  turn from their pages, and each was checked against DSS2 as above (within a
  degree).  The Pinwheel's page position is 0.07° off the middle of its picture,
  so its center is the fitted one, which falls on the galaxy's core.  The
  Pinwheel's credit is the longest by far, and the view shows all of it, like
  the rest.  The caption box moves up on a phone to make room for it.  Centaurus
  A's picture is a close-up 2.7 arcminutes wide, which is too small for the
  survey fit.  It was laid over DSS2 by eye (its dust lane runs the way the
  survey's does, and the galaxy's core falls in the corner it should).  The two
  Roman pictures were fitted, because the release position is not the picture's
  middle.  Fornax A was fitted by matching 22 of its 80 brightest 2MASS stars
  (north is 57° counterclockwise of up, the field 0.92° wide, the core at 0.467,
  0.457 of the picture).  The Magellanic Cloud was fitted by laying it over DSS2
  at every turn, scale and offset (north 81° clockwise, 1.6° wide, its middle at
  RA 80.34° Dec −69.51°, half a degree from the page's position).  A check by
  eye then confirmed it (its nebulae fall on the survey's).  The Andromeda strip
  ships 4,096 pixels wide, and a graphics card that cannot take a texture that
  wide gets it at half the size.
- The stars beyond the solar system (`public/galaxy/`): positions, brightness
  and color from **ESA's Gaia Data Release 4** (ESA/Gaia/DPAC).
  `tools/galaxy/fetch-gaia.mjs` fetches them through the Gaia service at
  [ARI Heidelberg](https://gaia.ari.uni-heidelberg.de/), and
  `tools/galaxy/build-galaxy.mjs` packs them (8 bytes a star;
  `src/galaxy-data.js` has the format).  The sample is every star brighter than
  G 9.5 with a parallax good to 20%, plus the luminous ones (absolute magnitude
  under −1) out to G 12 and 4,000 parsecs.  The 359 nearest stars and the 26
  named black holes are Gaia's own DR4 tables.  Star names, and about 2,150
  stars that Gaia gives no distance for (the very brightest, and faint ones
  within 80 light-years), come from the
  [HYG 4.1 catalog](https://github.com/astronexus/HYG-Database) (CC BY-SA 4.0).
  The sky behind them is ESA's Gaia DR4 all-sky picture (ESA/Gaia/DPAC, CC BY-SA
  3.0 IGO).
- Planet & Sun surface maps: [Solar System Scope](https://www.solarsystemscope.com/textures/)
  equirectangular textures (CC BY 4.0), fetched into `public/textures/planets/`
  by `tools/fetch-textures.mjs`.
- Moon surface maps: 18 of the major moons (the Galileans, the round Saturnian
  and Uranian moons, Triton, Charon, plus our Moon) carry real equirectangular
  maps.  Our Moon's map is from Solar System Scope (CC BY 4.0), and the rest
  were compiled by [Steve Albers](https://stevealbers.net/albers/sos/sos.html)
  and [Björn Jónsson](https://bjj.mmedia.is/) from public-domain Voyager /
  Galileo / Cassini / Clementine imagery.  `tools/fetch-moon-textures.mjs`
  downloads and downscales them (2k JPG) into `public/textures/moons/`.  Pluto
  (the New Horizons heart) and Ceres (Dawn, Occator's bright spots) carry real
  Albers maps too, via `tools/fetch-dwarf-textures.mjs`.
  `tools/soften-map-gaps.mjs` then softens the real gaps in the data (Charon's
  unimaged south, Ceres' polar bands) by extending the tones at the boundary,
  without inventing terrain, and gives the polar rows the standard
  converge-to-uniform treatment.  **Note:** the Albers / Jónsson maps are
  licensed for *personal, non-commercial* use.  That is fine for this project,
  but swap them for the underlying public-domain USGS/NASA mosaics if you take
  it commercial.  The Martian moons, Titan (permanent haze) and the small
  irregular moons have no useful global map and stay flat-tinted.  Orbital
  computes planet positions locally from JPL's low-precision Keplerian elements
  (no service, no key).  See `src/ephemeris.js`.
- Surface globes: NASA Solar System Treks tile pyramids for Mars (Viking MDIM2.1
  color), Mercury (MESSENGER MDIS), Ceres (Dawn FC), Titan (Cassini ISS, 938 nm)
  and Mimas, Enceladus, Tethys, Dione, Rhea, Iapetus and Phoebe (Cassini ISS;
  DLR and USGS mosaics).  They are the same source and tiling as the Moon.
  [USGS Astrogeology](https://www.usgs.gov/centers/astrogeology-science-center)'s
  map server (`planetarymaps.usgs.gov`, keyless, open to browsers) supplies the
  mosaics over the shipped maps of Venus (Magellan radar, to 75 m/px), Pluto and
  Charon (New Horizons), Triton (Voyager 2), and Io, Europa, Ganymede and
  Callisto (Galileo and Voyager).  The gas giants use their local map as a
  single-tile globe.  Mars also layers the global **CTX mosaic** (~5 m/px).  It
  is the [Bruce Murray Laboratory](https://murray-lab.caltech.edu/CTX/) beta01
  mosaic (NASA/JPL/MSSS · Caltech), streamed keylessly from Esri's
  `astro.arcgis.com` on the same Mars_2000 geographic tiling.
- Asteroid belt: ~3,200 real largest main-belt asteroids (H < 12.5) with
  osculating elements from NASA/JPL's
  [Small-Body Database](https://ssd-api.jpl.nasa.gov/) (fetched by
  `tools/fetch-asteroids.mjs` → `public/asteroids.json`), plus procedural fill to
  ~14k for density.  Jupiter Trojans: ~2,700 real largest members (H < 13.5)
  from the same database (`tools/fetch-trojans.mjs` → `public/trojans.json`), all
  real, with no fill.  Hilda group: ~1,150 asteroids selected by the 3:2-resonance
  orbital signature (a ≈ 3.97 AU, e < 0.3, H < 15) from the same database
  (`tools/fetch-hildas.mjs` → `public/hildas.json`).  Asteroid families: member
  proper elements (a, e, sin i) for 14
  families from NASA PDS's [Nesvorný HCM Asteroid Families V2.0](https://sbnarchive.psi.edu/pds4/non_mission/ast.nesvorny.families_V2_0/)
  (Nesvorný 2024, doi:10.26033/5hyq-6k90; public domain), brightest ~600 each via
  `tools/fetch-families.mjs` → `public/families.json`.  Saturn's ring map: Solar
  System Scope (CC BY 4.0).
- Night sky of the system view: ESA's Gaia DR4 all-sky picture
  (`public/galaxy/sky.jpg`, ESA/Gaia/DPAC, CC BY-SA 3.0 IGO) on a celestial
  sphere.  The view draws the 56,000 stars brighter than magnitude 8 over it as
  points (`public/galaxy/sky-stars.bin`).  Both are in galactic coordinates, and
  `src/sky-frame.js` turns them into the planets' ecliptic frame, so the Milky
  Way crosses the planets' plane at its real angle.
- Authoritative upstream: US Space Force 18th SDS via space-track.org
  (free account; needed only if you outgrow CelesTrak).

## Versions and releases

The version is in `package.json`, and the build is the commit it was built from.
The build step puts both into the bundle and writes them to `version.json`
beside it (`vite.config.js`, `src/version.js`).  The app shows them at the
bottom of the welcome card (the **?** button) as `v0.6.2 · 5151e47`.  A running
copy re-reads `version.json` when it returns to the foreground or comes back
online.  It offers a refresh if the build has changed, and it never reloads by
itself.

To cut a release, bump the LAST number of `version` in `package.json` (0.6.1 →
0.6.2, for a fix or a feature alike).  The first two numbers change only when
the owner says so.  Then add an entry to [`CHANGELOG.md`](CHANGELOG.md), commit,
and run `git tag vX.Y.Z && git push --tags` once that commit has passed the
deploy gate.  The automated data commits (launch data twice a week, the
committed satellite snapshot once a week) change the build but not the version.
The four-hourly satellite-data refresh changes neither one.  It republishes the
same build with new data, so nobody is offered a refresh.

## Recording a clip

Add `?clip` to the URL (`…/orbital/?clip`, or `?clip=60` for a ~60 s run) to get
capture mode.  It hides every panel and button and leaves the globe, a large
year and count, the era banners and a small wordmark and address.  Start your
screen recorder, then press **Space** (or tap on a touchscreen).  The opening
frame holds for a couple of seconds, and then the launch timeline plays 1957 →
today while the globe turns.  **R** replays it and **Esc** exits.  Capture mode
ignores mouse clicks, so clicking the window while you set up the recording will
not start it.  The count is how many of today's active satellites (CelesTrak's
active catalog) had been launched by that year.  It is not a census of that
year, and it is not everything in orbit (dead satellites and debris are left
out).  See `src/clip.js`.

## Privacy & usage counts

The live site (not local dev, forks, or tests) sends anonymous usage counts to
[GoatCounter](https://www.goatcounter.com/).  It sends a page view, which
features were opened (`orbital/use/…`, including which button of the first-visit
card was pressed: `starter-iss`, `starter-timeline`, `starter-tour`,
`starter-close`, and whether an About link was followed: `about-wikipedia`,
`about-photo`), and a coarse "which visit is this" bucket (`orbital/visit/…`,
`orbital/back-after/…`).  It uses no cookies and no fingerprinting, and it sends
nothing that identifies a person.  The visit counter itself stays in the
browser's localStorage.  See `src/analytics.js`.  To exclude your own device,
open the site once with `#toggle-goatcounter` on the end of the URL.  The share
pages (`pictures/…`, `satellites/…`) send a page view each, the same way and
under the same rules.

Selecting a satellite that has a photo loads that photo from Wikimedia Commons
(`commons.wikimedia.org`).  Wikimedia sees that request (without a referrer) the
same way it would if you opened the image yourself.  The app does not fetch
anything else from a third party when you select something.

It also counts failures.  It sends only a category for each one, with no
message, stack or detail.  The categories are `orbital/error/…` (`script`,
`promise`, `network`, `boot`, `render/…`, `webgl-lost`, `worker-propagator`,
`worker-tca`, `worker-passes`, `worker-gave-up`) and `orbital/degraded/…`
(`catalog-stale`, `catalog-bundled`, plus the reason as one of `feed-timeout`,
`feed-http-4xx`, `feed-http-5xx`, `feed-http-other`, `feed-network`,
`feed-bad-data`).  The first two degraded categories mean that the app could not
load new data and showed a saved copy or the committed snapshot instead.  The
app sends each one at most once per page load, so a count reads as "visitors
this happened to".

The app counts a stopped 3D view as
`orbital/error/render/<view>/<where>/<kind>/<when>`.  Each part is a fixed label
chosen in the browser (`src/recover.js`).  The parts are the view (`earth`,
`moon`, `system`, `planet`), where it stopped (`draw` for the drawing itself, or
`frame` for the app's own per-frame code), the kind of failure (`type`,
`reference`, `recursion`, `shader`, `framebuffer`, `memory`, `texture`,
`not-a-number`, `unsupported`, `cesium-check`, `cesium-runtime`, `range`,
`other`), and when (`first-frame`, `early` for the view's first 20 seconds, or
`later`).  The app reads the error's own text only to pick the label and never
sends it.

## When things break

This is what the app does when something fails (`src/recover.js`,
`src/worker-guard.js`, `src/data.js`, `public/sw.js`):

| Failure | What the visitor gets |
| --- | --- |
| The site's satellite data is slow, unreachable, or not satellite data | A returning visitor notices nothing (the saved copy is drawn at once and kept). A first visit waits one short limit (8 s), then gets the committed snapshot |
| Space-Track does not deliver | Active satellites still refresh from CelesTrak. Dead satellites, rocket bodies and debris stay as they were. After two days the run is marked failed so the owner knows |
| CelesTrak is down or blocks the refresh | Visitors are unaffected. The scheduled run fails, the site keeps its data, and the app warns once the elements are three days old |
| The photos-and-descriptions file is missing, or a photo will not load | The panel shows what it always did (no gap or error) |
| Newer data arrives mid-visit | It swaps in place. The dots don't jump and the selected satellite stays selected |
| Every data source is gone | A "couldn't load" notice with **Retry**. System, Moon and guide views still open |
| Map imagery blocked | Satellites, search and selection work over a blank globe |
| A worker fails to load, crashes, or stalls (30 s watchdog) | It is replaced and re-sent its state. After 3 failures in a minute the app stops retrying and offers a reload |
| The device takes the graphics context | It reloads quietly when you return to a background tab (at most once a minute). Otherwise a card offers **Reload**. The URL hash restores the view |
| No network on a later launch | Opens from the service worker's cache |
| Corrupt saved settings, malformed links | Ignored; defaults apply |
| A newer build is deployed mid-session | A toast offers **Refresh** (or **Later**) |
| The launch-data API returns junk | The scheduled refresh fails validation (`tools/launch-data.mjs`), commits nothing, and the site keeps the last good file |

`npm run smoke:failures` (`scripts/smoke-failures.mjs`) tests all of this in a
real browser.  A deploy has to pass it as well as the desktop and phone suites.

**The gate.**  A deploy is four jobs (`.github/workflows/deploy.yml`): *build*
(fetch the data, run the unit tests, build the site), *test* (the browser
suites, each on its own runner against that exact build: desktop, phone, and the
failure suite split in two with `SHARD=n/2`), *deploy* (only if every test job
passed), and *attention* (fails the run after deploying when a data source needs
a person).  Running the suites side by side takes a deploy from about 22 minutes
to about 10.
