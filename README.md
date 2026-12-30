# ORBITAL — live satellite tracker

A 3D real-time visualization of everything tracked in Earth orbit — about
17,000 active satellites to begin with, and the inactive satellites, rocket
bodies and debris (over 30,000 objects in all) one tick away — rendered on a
CesiumJS globe with live SGP4 propagation.

## Quick start

```bash
npm install
npm run dev
```

Open the printed localhost URL.  The satellites come from the site's own
`data/` folder, never from CelesTrak directly; on a laptop that folder is
built, with no network access, from the snapshot committed with the code
(`npm run dev` and `npm run build` do it for you — `tools/prepare-data.mjs`).

No API keys or accounts are required.  The globe streams Esri World
Imagery — high-resolution satellite photography, street-level in
populated areas — keylessly, with on-screen attribution.  Zoom from the
full constellation view all the way down to ~80 m above your own
street.  (If you ever add a Cesium Ion token you can swap in Bing
Aerial + World Terrain for 3D relief; see the provider block at the
top of `src/main.js`.)

**Install it as an app.**  Orbital is a PWA (`public/manifest.webmanifest`,
`public/sw.js`, icons in `public/icons/` from `tools/icon.svg`).  On Android,
open it in Chrome and tap **Install app** — or the **Install** button on the
welcome screen; on iPhone, Share → **Add to Home Screen**.  It then launches
full-screen from a home-screen icon and updates itself whenever the site is
redeployed (the service worker serves navigations network-first, and caches the
app's own hashed assets stale-while-revalidate; cross-origin tiles/TLE feeds are
left to the network).  The first visit hands the service worker a list of what
the page loaded, so one visit is enough for the app to reopen on a dead
connection (from the cached shell and the cached element sets).

## Controls

| Action | Input |
|---|---|
| Rotate globe | left-drag |
| Zoom | scroll / pinch |
| Tilt | middle-drag or ctrl-drag |
| Select satellite | click a point |
| What the dots are | blue / violet / yellow / orange: **active satellites** by orbit (LEO / MEO / GEO / HEO); pink: **inactive satellites**; green: **rocket bodies**; grey: **debris** and objects not yet identified. Each has a legend row with a live count and a switch. The globe opens with the active satellites only; the other three kinds start switched off, and a visitor's choice of them is kept on their device (`src/legend-prefs.js`). Headline counts (the first-visit card, the timeline, capture mode) count active satellites only |
| Search | `/` or click the search box (name or NORAD ID) |
| Deselect / close | `Esc` or click empty space |
| First visit | a small starter card beside the globe (never over it): the live satellite count, and four ways in — **Find the Space Station**, **Watch 1957 → today**, **Take the tour**, **Fly out to the stars and galaxies**. It goes away for good once you pick a satellite, press one of its buttons or use the top bar (`src/starter.js`) |
| Help | the `?` button opens the welcome card (a 3-tip intro + quick-jump chips). **"See everything it can do"** opens the full in-app guide — its own scrollable page documenting every feature, also reachable at `#guide` |
| Time warp | − / + buttons, NOW to return to real time |
| Launch timeline | legend toggle, or open the app at **`#timeline`** to land straight in it, playing — scrub or ▶-play from 1957 to today and watch the tracked population accumulate by launch year; era banners flash the milestones. A run takes about 40 s at normal speed and is paced, not linear: the sparse early decades go by quickly and the Starlink years get a third of the time (the same pacing as capture mode). While it is on, a readout on the globe shows the year, how many of today's active satellites had been launched by then, play/pause and ✕ — so it works on a phone without opening the drawer |
| Conjunctions | legend toggle — every pair now within 5/10/25 km; click a list row to fly there |
| Screening | select a satellite → "Screen close approaches" — its passes within 25 km over the next 24 h |
| Ground station | legend toggle → **⌖ set location** → click the globe to drop a station; a worker predicts every satellite pass over the next 24 h (above 10/25/50°), streamed and sorted by rise time with peak elevation and duration. Click a pass to jump the clock to its peak and fly to the satellite. The station persists across sessions |
| See the spacecraft | select → Follow → scroll in; inside 150 km the dot becomes a 3D model |
| Visit the Moon | `◐ Moon` in the top bar — a separate lunar globe you can rotate and zoom down to the surface; `← Back to Earth` or `Esc` returns |
| Fly the solar system | `☉ System` in the top bar — a heliocentric view of the Sun, all eight planets on their real orbits, the five dwarf planets (Ceres, Pluto, Haumea, Makemake, Eris) on their real tilted/eccentric paths (dashed orbits), famous comets (Halley, Encke, Hale-Bopp, NEOWISE) on their real plunges (glowing orbits — select one to frame its whole sweep), the three known interstellar visitors (ʻOumuamua, Borisov, 3I/ATLAS) on their unbound hyperbolic paths (open violet arcs), the asteroid belt, the two Jupiter Trojan clouds (~60° ahead of and behind Jupiter), the Hilda group's 3:2-resonance triangle, the major asteroid families as coloured rings (toggle + legend, top-right), major moons, Saturn's rings, and an accurate NASA star sky; click anything — planet, dwarf planet, moon, or robotic spacecraft — to fly to it and orbit/zoom around it (like the tracker does Earth), down to just above its surface; a moon opens a panel with its size, orbit, discovery and a fact, and a spacecraft opens one with its operator, arrival, status and mission; a planet's panel has a **Show moon orbits** button to ring it with its natural satellites' paths; toggle **True scale**; from Earth drop into the satellite tracker or the Moon; `Esc` / exit returns |
| Fly out to the stars | In the system view, **✦ Fly out to the stars** — 415,000 real stars from ESA's Gaia DR4 at their measured distances. Drag to turn, scroll or pinch to move; **Fly out** goes 12,000 light-years, and pressed again goes on out to 17,000 galaxies across 300 million light-years; and there are stops at Alpha Centauri, Sirius, Vega, the Pleiades, Betelgeuse, the nearest known black hole, and 120 telescope pictures hung where the things in them are: Roman's Orion Nebula, Carina Nebula and Milky Way core; Webb's Pillars of Creation, Rho Ophiuchi, L1527, HH 49/50, L483, NGC 1333, HH 211, IC 348, Serpens Nebula, NGC 1514, Ring Nebula, Southern Ring Nebula, NGC 6072, Cat's Paw Nebula, Westerlund 1, Wolf-Rayet 124 and NGC 6440; Hubble's Ghost, Egg, Helix, Horsehead, Veil, Cone, Crab, Cat's Eye, S106, Butterfly, Twin Jet, Lagoon, Trifid, Monkey Head, Southern Crab, Hourglass, Red Rectangle, Ant, Hubble's Variable, Little Ghost, Boomerang and Bubble nebulae, NGC 1999, HH 46/47, HH 110, HH 24, NGC 281, M22, NGC 5189, NGC 7027, NGC 2440, NGC 2392, Pismis 24, M92, M79, Cassiopeia A, AG Carinae, 47 Tucanae, Omega Centauri, M13, M80, M15, Westerlund 2, NGC 3603 and V838 Monocerotis; the European Southern Observatory's NGC 6729, Lupus 3, Pencil, Dumbbell, Toby Jug, Flame, Medusa, Abell 33, NGC 1788, Gum 15, Seagull, Southern Owl, Omega, Sharpless 29, Prawn, Running Chicken and Gum 41 nebulae, M78, IC 1295, NGC 6188, RCW 38, the Jewel Box, NGC 3293, NGC 2467, Thor's Helmet, Sh2-284, ESO 577-24, NGC 2899, M4, RCW 34, NGC 6752, IC 5148, the Dark Wolf Nebula, NGC 6397, Fleming 1, M107 and NGC 6362; and eighteen in other galaxies (Webb's Tarantula Nebula, N159 and NGC 346, Hubble's Cosmic Reef, N49, NGC 2074, SNR 0509, SN 1987A, NGC 1850, N11, NGC 290 and NGC 602 and ESO's NGC 2035, N44, N55, NGC 2100 and NGC 371, in the Magellanic Clouds, and Webb's NGC 604, in Triangulum). Out among the galaxies there are stops at 101 of them in their pictures (Hubble's Andromeda, Triangulum, NGC 4214, NGC 2403, M81, the Cigar Galaxy, Centaurus A, M83, NGC 4449, Black Eye Galaxy, Pinwheel, M106, Whirlpool, NGC 7090, NGC 2683, M66, NGC 2903, NGC 6744, M96, Sombrero, NGC 2841, M60, NGC 4302, M100, NGC 5866, NGC 1566, NGC 1672, NGC 5584, Antennae, NGC 7049, NGC 1309, NGC 2623, NGC 1705, NGC 7331, NGC 4522, NGC 4402, NGC 4526, NGC 2775, NGC 7714, NGC 2207, NGC 2787, NGC 3511, NGC 4388, NGC 4639, NGC 4051, NGC 5248, NGC 4394, NGC 3810, NGC 4689, NGC 4571, NGC 5907, NGC 2336, NGC 5728, NGC 3147, NGC 4618, NGC 2500, NGC 4753, NGC 5921, NGC 5806, NGC 6000, NGC 3583, NGC 7541, NGC 5468, NGC 976 and NGC 7038; Roman's Large Magellanic Cloud and Fornax A; the European Southern Observatory's Small Magellanic Cloud, Barnard's Galaxy, WLM, NGC 300, NGC 55, NGC 247, Sculptor Galaxy, NGC 7793, NGC 4945, NGC 1313, NGC 3621, NGC 3628, NGC 1792, Needle Galaxy, The Eyes, NGC 1232, NGC 3981, NGC 3169, NGC 7727, NGC 6902, NGC 4650A and NGC 7252; Webb's M95, NGC 1512, NGC 1433, NGC 2283, M99, NGC 4535, NGC 2566, NGC 3256, NGC 7469, Arp 220, IC 1623 and Stephan's Quintet, the farthest at 277 million light-years) and at the Virgo, Fornax and Perseus clusters. **▶ Take the tour** flies twelve of the sights hands-free, nearest first, and home again. `#galaxy` links straight in, and `#galaxy=tour` starts the tour |
| See moons & rings | In the system view, click a planet — the camera frames its moons (Galilean, Titan, Luna, Triton…) and, for Saturn, its rings |
| Descend to a planet or a moon | Select a planet, or one of 14 moons (Jupiter's four big ones, eight of Saturn's, Triton, Charon) → **Descend to the surface**.  The globe wears the mission mosaics, sharper as you zoom: NASA Treks tiles on Mars, Mercury, Ceres, Titan and Saturn's icy moons; USGS Astrogeology's mosaics streamed over the shipped map on Venus, Pluto, Charon, Triton, Io, Europa, Ganymede and Callisto; the gas giants as their one map.  Famous places are labeled (Olympus Mons, Pluto's heart, Pele, where Huygens landed).  On Mars, keep zooming and the colour Viking overview gives way to the ~5 m/px CTX mosaic — ~46× sharper, real craters and channels under every landing site; landing sites are pinned at their real coordinates — gold = crewed, orange = rover, cyan = lander; `← Back` / `Esc` returns |
| Landing sites | Mars rovers & landers (Viking → Perseverance, Zhurong), the Moon's Apollo + Luna/Lunokhod/Surveyor/Chang'e/Chandrayaan sites, and Venus's Venera landers — visible on the surface globes, near-side only as you rotate |
| Planetary spacecraft | Fly to a planet to see its robotic orbiters alongside its moons, colored by status (a legend, top-right, explains them): **bright cyan** = operating, **dim slate** = derelict (dead but still in orbit), and craft that **deorbited fade out** (orange) and are gone. The **Spacecraft timeline** (bottom-left) plays/scrubs from 1971 by arrival year — with the deorbit fades animating live — and flashes its own era banners |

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

Design decisions worth knowing before you extend it:

- **Two propagation paths.**  The web worker recomputes all ~14k positions
  every 600 ms at the simulation clock's current time — at global zoom
  that is far below one pixel of motion per update.  The *selected*
  satellite is additionally propagated every frame on the main thread so
  close-up motion and the live altitude/speed readout are smooth.
- **Positions are Earth-fixed (ECF).**  satellite.js propagates in ECI;
  the worker converts with the GMST for the sample time, and Cesium's
  default frame is Earth-fixed, so coordinates drop straight in.
- **Orbit track** is one full period sampled in ECI and projected at the
  current GMST — the classic closed ellipse, not the ground-relative
  spiral.  Swap the per-sample `gmst` if you prefer ground tracks.
- **Regime classification** (LEO/MEO/GEO/HEO) is derived from SATCAT
  period and apsis data, falling back to TLE mean motion.  Debris keeps
  its regime for the info panel but renders as its own legend category.
- **Rendering is one draw call.**  `swarm.js` is a hand-rolled Cesium
  primitive: positions live in two float32 vertex buffers (high/low
  encoded for relative-to-eye precision), per-point color alpha doubles
  as the visibility flag, and picking uses a per-point pick-ID color
  attribute.  Each worker tick is two `bufferSubData` uploads.  It uses
  undocumented-but-exported Cesium renderer internals (`DrawCommand`,
  `ShaderProgram`, …), so treat Cesium upgrades as API-break suspects.
- **Conjunctions are a spatial hash in the worker** — uniform grid with
  cell size = threshold, each object checks its 27 neighbor cells, exact
  distance test on candidates, O(n + pairs) per tick.  Pairs closer than
  250 m are dropped as docked/same-complex (ISS and CSS modules each have
  their own NORAD IDs and would otherwise pin the list at 0.0 km).  The
  overlay polylines are pooled, never removed: `PolylineCollection.
  removeAll()` destroys polyline materials and crashes the render loop on
  the next add if you share or reuse them.
- **Closest-approach forecasts run in a second worker** so a TCA batch
  (~50 ms/pair: 30 s coarse grid over 24 h + ternary refinement) never
  stalls the position ticks.  It receives only the two TLEs per pair.
  Results cache per pair until their TCA passes.  Caveat: a 30 s grid
  can miss the true minimum of a fast-crossing encounter (closest window
  ≪ 1 s); candidates come from the live view, which surfaces co-moving
  pairs, so the smooth-curve assumption holds in practice.
- **Screening one target against the catalog** prefilters by altitude
  band (perigee–apogee overlap ± 75 km — an object whose band can't
  reach the target's can never come close), then sweeps survivors on a
  120 s coarse grid against precomputed target positions, with a 15 s
  fine scan wherever a pair dips under 950 km (the worst excursion a
  120 s gap can hide at LEO crossing speeds) and ternary refinement
  under 300 km.  Uses `satellite.sgp4` (minutes-since-epoch) directly
  rather than `satellite.propagate` — skipping per-call Date/jday math
  makes an ISS screen (~9k candidates, ~6.5M propagations) take about a
  second.  Crossing geometries are caught, not just co-moving ones: the
  staged gates were validated against an independent 1 s brute-force
  search on a 51.6° × 120.4° inclination pair.
- **Ground-station passes** (`src/passes.worker.js`) reuse that screening shape
  for a different question: when does each satellite rise above *your* horizon?
  The worker builds the station's ECF position + local east/north/up basis once,
  precomputes per-step GMST (advanced linearly — `gmst0 + ω·Δt` — so the ECI→ECF
  rotation is a couple of multiplies, not a `gstime` call, per sample), then for
  every satellite walks a 60 s grid computing elevation = `asin(los·up / |los|)`.
  Each above-horizon run becomes a pass; the min-elevation crossings are bisected
  for exact rise/set and the peak is ternary-refined.  The look-angle math was
  checked against `satellite.ecfToLookAngles` (agrees to 0.0000°), and rise/set
  bisect to el ≈ the threshold within ~0.01°.  A latitude prefilter (station |lat|
  vs the satellite's max sub-point latitude + the horizon's Earth-central angle)
  skips the never-visible; near-geostationary objects are dropped and any run
  spanning the whole window is discarded, since neither is a discrete *pass*.
  Clicking a pass flies `viewer.clock` to its peak so the catalog snaps to that
  instant and the satellite is framed over the station.
- **Solar System view** (`src/solarsystem.js`) is a third Cesium Viewer with
  the globe switched off (`globe: false`) — there's no body to stand on out in
  heliocentric space.  Planet positions come from JPL low-precision Keplerian
  elements (`src/ephemeris.js`, validated: Earth's heliocentric longitude lands
  within a degree of reality), and *everything* — positions and radii — passes
  through one switchable readable⟷true scale mapping (`src/scale.js`).  Hard-won
  Cesium gotchas, all the way down: (1) orbit polylines **must** set
  `arcType: NONE` — the default GEODESIC densifies each segment along Earth's
  ellipsoid and OOM-crashes the renderer with billion-metre arcs; (2) entity
  ellipsoids silently drop **image** materials (they render flat white — no
  texture coordinates), so planets are `Primitive` + `EllipsoidGeometry`
  (POSITION_NORMAL_AND_ST) + `MaterialAppearance`, moved each frame by writing
  `modelMatrix`; (3) billboards only render from a real image **URL** here —
  `<canvas>`/data-URL images and `sizeInMeters` billboards silently don't draw
  (the Sun glow is a PNG file, pixel-sized with `scaleByDistance`); (4)
  `flyToBoundingSphere`'s `HeadingPitchRange` is singular at the geocentre, so
  the opening camera is aimed at the origin explicitly.  The shared Earth clock
  drives the planets, hand-ticked each frame because its own render loop is idle
  while this view is up.  The stars are a real NASA all-sky map on a *finite*
  celestial sphere (not an infinite skybox), so the imagery gains detail as you
  zoom out toward it; the camera's zoom-out is capped just inside the sphere so
  you approach the stars without flying through them.
- **Belt, moons, rings** ride on the same scale map.  The asteroid belt
  ([src/belt.js](src/belt.js)) reuses the satellite swarm primitive
  (`new SatSwarm(n, { boundingRadius })`) — 14k orbits Kepler-solved on a
  throttled tick and run through `scenePosition`, one draw call.  The same
  module also renders **Jupiter's Trojans**: ~2,700 of the real largest members
  on a second swarm (cooler tint), no procedural fill — their osculating
  elements already librate ~±60° from Jupiter and share its period, so the two
  clouds (L4 leading, L5 trailing, ~1.5:1 like the real camps) form and co-move
  on their own.  It also renders the major **asteroid families** as their own
  coloured swarm (toggle + legend, top-right): 14 families (Vesta, Flora, Eos,
  Themis, Koronis, Hygiea, Eunomia, Hungaria…), ~600 brightest members each,
  tinted by taxonomy.  A family is a cluster in *proper*-element space (a, e,
  sin i), **not** in physical position — its members are spread all around their
  orbits — so each member carries its real Nesvorný proper a/e/i (the tightest
  family signature) and is given a *random* orbital phase: the result is a set of
  inclined, coloured rings threading the belt (Themis and Hygiea overlapping in
  radius but split by inclination; Hungaria a high-i ring inside the belt; Koronis
  a tight low-i band), not blobs.  And the **Hilda group** — ~1,150 asteroids in
  3:2 mean-motion resonance with Jupiter (a ≈ 3.97 AU) — rides the same machinery
  with its real angles kept (like the Trojans, not the families): locked in
  resonance they librate around Jupiter's L3/L4/L5 and trace the famous **Hilda
  triangle**, which rotates with Jupiter (verified: a present-day snapshot shows a
  ~2× density contrast peaking at the three vertices, minimum toward Jupiter).
  Two-body propagation reproduces today's snapshot and smears the triangle only
  under long time-warp.  Belt, Trojans, Hildas and families all run through one
  generic `createKeplerSwarm` core (per-point colour for families).  Moons (Luna,
  the Galileans + Amalthea, seven of Saturn's, five Uranian, Triton + Proteus)
  carry real JPL mean elements — period and *inclination*, so each orbit tilts
  realistically (Iapetus and retrograde Triton stand out of plane).  Each is a
  marker+label entity whose `CallbackProperty` position is the host planet's
  position plus an inclined circular offset — sized to the planet's *rendered*
  radius in readable mode (so they clear the exaggerated disc) and to their real
  distance in true scale.  **Manmade orbiters** (Mars's fleet, Akatsuki, Juno,
  BepiColombo, plus historic Mariner 9 / Viking / Magellan / Galileo / Cassini)
  ride the same machinery, each carrying arrival + end years and a deorbit flag.
  `probeAppearance(year)` maps that to a look — operating (cyan), derelict (dim),
  or deorbiting (orange, alpha fading over ~1.5 yr) — driven by the *fractional*
  timeline year so the fades animate during playback; with the timeline off it
  uses today's date, so the default view shows each craft's real present status.
  Their orbits are schematic (real altitudes are ~1–1.5 planet radii) — the point
  is what's there, when it arrived, and whether it's still alive.  Saturn's rings
  are a hand-built double-sided annulus geometry
  (UV.s = inner→outer) with the alpha ring texture, transformed each frame to
  Saturn's position and tilt.
- **Descend to a planet** ([src/bodyglobe.js](src/bodyglobe.js)) reuses the
  moon.js pattern — a Cesium globe scoped to the planet's own `Ellipsoid` (passed
  to the *Viewer*, so the camera controller collides against the right surface),
  clad in the layers [src/surface-maps.js](src/surface-maps.js) lists for it.  One
  globe lives at a time on a shared container — switching planets destroys and
  rebuilds it — to keep the WebGL-context count low.  The system scene idles
  beneath and is restored on exit; a guard flag keeps the system view's Esc from
  firing while a planet globe owns it.
- **Mars zooms in for real.**  On top of the colour Viking base sits the Bruce
  Murray Lab global **CTX mosaic** (~5 m/px, ~46× finer; Esri-hosted, keyless),
  added as a second imagery layer.  It's gated by the layer's `minimumTerrainLevel`
  so it loads only once you descend past Viking's depth (using the provider's
  `minimumLevel` instead would clamp every tile up to level 8 and fire tens of
  thousands of requests at the global view — Cesium warns against exactly that);
  where CTX has a gap the colour Viking base shows through.  **Tiling-scheme
  gotcha, the hard-won one:** Treks/CTX pyramids are equirectangular (2×1 tiles at
  level 0), but `UrlTemplateImageryProvider` *defaults to WebMercator* (1×1) —
  leaving it implicit (as the Mars, Mercury **and** Moon globes originally did)
  misaddresses the tiles so only the western hemisphere renders, stretched, with
  the geographic landing-site markers floating over the wrong terrain.  Every
  Treks/CTX provider is now handed an explicit `GeographicTilingScheme`.  (Earth's
  Esri World Imagery genuinely *is* Web Mercator, so it keeps the default.)
- **Every other world's pictures are data** ([src/surface-maps.js](src/surface-maps.js)):
  a pile of layers per world, bottom to top.  `local` is a map the app ships;
  `tiles` a ready-made pyramid (NASA Treks, the CTX mosaic); `wms` USGS
  Astrogeology's map server, asked for 512-pixel tiles in `image/vnd.jpeg-png`
  (JPEG where a tile is all picture, PNG with a clear hole where nothing was
  photographed, so the layer below shows through); `wash` the local map again,
  faintly, to put its colour back over a sharper grey mosaic.  Three things that
  bit: (1) most of the shipped Albers maps are drawn 0…360°, the mosaics −180…180°,
  and Solar System Scope's Venus is drawn south-up — the local map is rolled or
  turned on a canvas once, before it goes on the globe (each offset was measured
  by correlating the map against the mosaic); (2) Treks' Titan pyramid is laid
  out 0…360° although addressed as −180…180°, so its columns are asked for half
  way round (`shiftedColumn`); (3) a sharper layer that only starts part-way down
  leaves the middle of the globe a different colour from its limb, where the
  tiles are coarser, so the mosaics show from level 0.  How near the camera may
  come is worked out from the sharpest layer (about 350 of its pixels across
  the view).  With both servers unreachable the globe still opens on the shipped
  map (`mapServersDown` in the bad-day suite).  **The test suites never ask USGS
  for a tile**: its server draws each one to order, so `scripts/celestrak-stub.mjs`
  answers it with a clear pixel in every browser the suites open.

## Roadmap (good Claude Code sessions)

1. **More debris** — the full SATCAT DEB population via space-track.org
   GP data (~25k more objects).  The swarm renderer won't blink; the
   SGP4 worker may want batching by then.
2. **More real models** — 17 spacecraft have real models now; ESA
   publishes Sentinel/Galileo models (Sketchfab, CC-BY-NC-SA) and the
   mapping in `modelFor` takes one line per spacecraft.  TESS and JWST
   models are already in `public/models/`, waiting for their element
   sets to appear in the catalog.
3. **Smarter refresh cadence** — the site refreshes its data from CelesTrak
   every four hours (see below); a nicety would be scheduling that off
   CelesTrak's own update times instead of a fixed interval.
4. **All-vs-all screening** — per-target screening exists; the full
   SOCRATES-style catalog × catalog sweep is ~18k targets × the same
   pipeline.  Needs smarter sieving (orbit-path/MOID filter after the
   band filter) and probably batching across several workers.
5. **More worlds and detail** — the overview, asteroid belt, major moons (with
   real JPL elements and inclinations), Saturn's rings, an accurate NASA star
   sky, and descend-to-surface globes for every planet all ship now.  Worth doing
   next: **3D terrain relief** on the surface globes — `CustomHeightmapTerrainProvider`
   is the hook, but it needs a global MOLA/LOLA elevation grid, which (unlike the
   imagery) Treks doesn't expose as open tiles; sourcing/hosting a downsampled DEM
   (or adding a Cesium Ion token, which has Mars terrain ready-made) is the
   blocker.  The Jupiter Trojans, the major main-belt asteroid families
   (Themis, Eos, Koronis…) and the Hilda group (3:2 resonance triangle) now ship
   as their own swarms; still open: higher-res / regional imagery
   (Mars CTX/HiRISE) on the surface globes.

Data freshness and resilience:

- **The site serves its own satellite data.**  Browsers never contact
  CelesTrak or Space-Track.  Every four hours the deploy workflow runs
  `tools/fetch-data.mjs`, which asks two sources:
  - **Space-Track** (U.S. Space Command) for everything in orbit — about
    32,700 objects: working satellites, dead ones, spent rocket bodies and
    debris — with owner, launch date and site, in one request.  It needs
    an account; the login is in the `SPACETRACK_USER` /
    `SPACETRACK_PASSWORD` repository secrets (`tools/spacetrack.mjs` has
    the terms: redistribution is approved "conditioned on appropriate
    citation", element data at most once an hour).
  - **CelesTrak** for its curated active list, which decides which
    satellites count as active — one request, about once a day (the list
    changes slowly; in between, the one the site has is reused, and a
    satellite launched since is presumed active).  The app says so where
    it matters: a presumed satellite's panel reads "Presumed active", and
    if CelesTrak stays unreachable until the list is three days older than
    the orbits, the foot of the welcome card gives the list's date and
    warns that a few satellites may be shown as active or inactive wrongly
    (`activeListNote` in `src/data.js`).
  The result is validated (`tools/satellite-data.mjs`,
  `tools/tle-snapshot.mjs`), built into the site as `data/active.tle`,
  `inactive.tle`, `rocketbodies.tle`, `debris.tle`, `satcat.json` (owner,
  launch and type per object) and `meta.json`, put through all three
  browser suites, and published — nothing is committed.  A push within 3½
  hours of the last refresh reuses the live site's copy and asks nobody; a
  pull-request build never asks.  A new visitor downloads about 2.0 MB
  from GitHub Pages.  (Until 0.4.0 every browser fetched ~9 MB from
  CelesTrak directly.  It rate-limits and then firewalls heavy clients —
  on this project's second day, 12 June 2026, a caching bug made every
  page reload during development download the 2.7 MB catalog file again
  (41 times) and the active list (85 times, ignoring the refusals), and
  the developer's home address stayed firewalled until CelesTrak lifted
  the block on 20 November, once the fixes were confirmed — and for
  one visitor in four the download never arrived.)
- **"What is this?"** — `data/about.json` holds, for each object anything is
  known about, a one-line description, a photo and the English Wikipedia
  article (from Wikidata, where an entry exists: ~7,500 objects, ~1,900
  photos), and what the satellite was for and when it is believed to have
  stopped working (from GCAT: every payload ever launched).  It is gathered
  about once a day by `tools/fetch-about.mjs` — one Wikidata query, one GCAT
  file, and the Commons API for the author and licence of any photo not
  already credited — merged by `tools/about-data.mjs`, and loaded by the app
  the first time something is selected (`src/about.js`).  It has its own
  stamp, so its daily change never makes a browser download the elements
  again, and nothing about it can fail a deploy: if a source is missing the
  site keeps the file it has.  A photo with no known credit is left out; the
  text is shown as text (it comes from sources anyone can edit); an end date
  is only stated for a satellite the active list no longer carries.
- **Without Space-Track** — a fork with no login, or a run where it does
  not deliver — CelesTrak alone is used: fresh active satellites, and the
  rest of the catalogue kept as the site last had it (or, with nothing to
  keep, CelesTrak's three debris clouds and catalog file, as before 0.5.0).
  A laptop build has active satellites only, from the committed snapshot.
  If Space-Track delivers nothing for two days the run is marked failed
  after deploying, so the owner hears about an expired account.
  Space-Track allows one catalogue request an hour; the time of the last one
  is remembered between runs (the same `.fetch-state.json`), so a run that
  fetched and then failed its tests is not followed by another fetch.
- **When the refresh fails.**  CelesTrak's
  [usage policy](https://celestrak.org/usage-policy.php) asks automated
  clients to stop at the first answer that is not HTTP 200 and tell a human;
  ignoring that gets the address firewalled.  So the first failed answer —
  an error status, a timeout, a page that is not the list — ends that run's
  requests, fails a scheduled run (GitHub emails the owner), and starts a
  24-hour hold during which nothing asks CelesTrak (`.fetch-state.json`,
  carried between runs in the Actions cache).  The site keeps the data it
  has; a code push still deploys, carrying the live data forward.  After
  three days without new elements the app's "positions extrapolated" badge
  appears.
  A run that cannot CONNECT to CelesTrak at all is different: GitHub's
  runners share addresses with every other GitHub user and some are
  firewalled already (about one run in three, in the first day).  That ends
  the run's requests but starts no hold — nothing was answered, and the next
  run comes from another address.  A scheduled run fails only when CelesTrak
  answers with an error, or when the site's data is 12 hours old.
- **Six-digit catalogue numbers.**  Numbers passed 99,999 on 11 July 2026.
  The TLE text format has five characters for the number, and CelesTrak
  leaves newer objects out of TLE-format answers entirely — until 0.4.1 the
  app was missing about 1,400 objects, four months of launches among them.
  The fetch now asks for OMM CSV, which carries everything, and
  `tools/omm.mjs` writes it out as element text with Alpha-5 numbers above
  99,999 (`A0000` = 100000 … `Z9999` = 339999, the convention Space-Track
  uses).  SGP4 never reads the number; `src/catalog-parse.js` decodes it for
  display, search and links.  The conversion is tested against a real
  CelesTrak sample, against the SGP4 library's reading of each line, and by
  reproducing all ~16,000 lines of the committed snapshot byte for byte.
  The longer-term route is to feed OMM straight to SGP4
  (`json2satrec`, available now that the app is on satellite.js 7).
- **What a browser does.**  It keeps the last data it downloaded (Cache
  Storage) with its stamp — a hash of the three files, from `meta.json`.
  Boot draws that saved copy at once (`loadCatalogLocal()`), then asks for
  `meta.json` (a few hundred bytes) — on every page load, and every 30
  minutes after — and downloads the lists only if the stamp has changed.
  So a reload always shows the latest data; its date is at the foot of the
  welcome card, under the version.  When they have, it diffs the
  NORAD ID set against a persisted snapshot, hot-swaps the catalog in place
  — `applyCatalog()` carries each dot's last position and the current
  selection across, so the swap is not visible — and toasts what changed:
  new IDs are launches, dropped IDs are decays/delistings.  A >20% size
  jump is treated as a partial load or its recovery and rebaselined
  silently.
- **When the site's data cannot be read.**  Every request is bounded by a
  timeout.  A returning visitor keeps the saved copy; a first visit falls
  back to the snapshot committed with the code
  (`public/fallback/active.tle`, replaced every Monday with the live
  site's copy by `.github/workflows/refresh-snapshot.yml`); if that is
  gone too, a notice with Retry.  Attempts are spaced ≥ 20 minutes apart.

Design notes for the 3D close-up view:

- **Selected satellite renders as a 3D model inside 150 km** (`Follow`,
  then scroll in).  Real published models cover ISS, Hubble, Terra, Aqua,
  Aura, ICESat-2, Landsat 8/9, Sentinel-6A/B, OCO-2, Suomi NPP, Swift,
  Fermi, Chandra, GRACE-FO, and the TDRS fleet (NASA solar system site +
  github.com/nasa/NASA-3D-Resources); everything else gets a
  class-appropriate generic from `tools/make-models.mjs` (bus-with-wings,
  Starlink flat-panel, a nav-sat with a nadir antenna farm and no dish for
  the Galileo/GPS/BeiDou constellations, an EO/SAR bus with the long
  side-mounted antenna for the Sentinels, spent stage, debris shard) picked
  by NORAD ID / name pattern in `modelFor`.  Each real model carries a scale factor —
  the published GLBs' units are wildly inconsistent (native Terra is
  26 km long, native TDRS is 0.9 m).  `tools/fix-models.mjs` strips
  texture bindings that reference missing UV sets, which otherwise kill
  Cesium's shader compile (Terra, Hubble shipped that way).
- **Planetary probes in the solar-system view** swap dot→model up close too,
  each nadir-locked to its planet with a short comet-tail.  Juno, Cassini and
  MRO use their real NASA models (`REAL_PROBES` in `solarsystem.js`); the rest
  use a generic deep-space-probe build from `make-models.mjs`.  (Craft with a
  very long magnetometer boom — MESSENGER, Magellan, Galileo — stay generic:
  the real GLB shrinks the body to a speck at icon scale.)
- **Solar-system positions are real.** Planets use JPL's low-precision
  Keplerian elements; the moons (`moon-elements.js`), the probes
  (`probe-elements.js`), the dwarf planets (`dwarf-elements.js`) and the comets
  (`comet-elements.js`) carry real osculating elements from **JPL Horizons**
  (ecliptic J2000 — planet-centred for moons/probes, heliocentric for dwarfs and
  comets), fetched by the `fetch-moon-elements` / `fetch-probe-elements` /
  `fetch-dwarf-elements` / `fetch-comet-elements` tools and propagated with the
  shared Kepler solver in `ephemeris.js`.  The five IAU dwarf planets (Ceres,
  Pluto, Haumea, Makemake, Eris) ride their real tilted, eccentric orbits
  (verified <0.02° vs Horizons) with dashed orbit rings — Pluto crossing
  Neptune's path, Eris out past 90 AU at 44° inclination.  Pluto and Ceres are
  textured globes (real New Horizons / Dawn maps); Haumea, Makemake and Eris
  stay solid-tinted.  Pluto carries **all five moons**: Charon (elements from
  Horizons, 0.0° vs fresh vectors) — half Pluto's size on its steeply-tipped
  6.4-day orbit, a true binary, with its real New Horizons map — plus the four
  chaotic-tumbling moonlets Styx, Nix, Kerberos and Hydra.  The small moons use
  **barycentric** Horizons elements (Pluto-centred osculating elements are
  wrecked by Charon's pull — Styx shows e≈0.5!) and their published sidereal
  periods (the binary's 6.4-day forcing aliases the two-epoch derivation);
  verified within ~2° of Horizons vectors across 18 months.  Both Pluto
  ("Explore the globe", its 2k New Horizons map — the best global data that
  exists) and Ceres ("Descend to the surface", the real Dawn FC photo-mosaic
  tile pyramid from NASA Treks, ~140 m/px) can be entered as navigable globes.  Four
  famous comets (Halley, Encke, Hale-Bopp, NEOWISE) trace their real plunges
  (verified <0.1° vs Horizons) as cyan glowing orbits — no sphere (the nucleus is
  a speck); selecting one frames its whole sweep, capped so the giant long-period
  orbits keep the planets in view.  The `fetch-comet-elements` tool auto-resolves
  the latest apparition record for periodic comets.
- **Interstellar visitors are unbound.** ʻOumuamua, Borisov and 3I/ATLAS
  (`interstellar-elements.js`, from `fetch-interstellar-elements`) are on
  **hyperbolic** orbits (e = 1.2 / 3.3 / 6.1), so `ephemeris.js` gains a
  hyperbolic Kepler solver (`M = e·sinh(H) − H`) and an open-arc renderer — violet
  trajectories that arrive, swing once past the Sun and leave, rather than closed
  loops.  Propagated by mean motion (no period exists) and verified <0.05° vs
  Horizons, positions and distances both.  The major moons land within ~1° of Horizons — the tiny, fast-
  precessing inner moonlets within a few degrees.  The fetch derives each moon's
  precise mean-longitude rate in two steps (a short baseline pins an unambiguous
  coarse rate; a long baseline counted with *that* rate gives the precise period),
  because the raw osculating period mis-counts turns for fast moons over many
  orbits.  Probes get their real orbit shape + orientation (Juno's eccentric polar
  ellipse, etc.), eccentricity capped and periapsis anchored so it frames sensibly
  — re-sized to the planet on a **True scale** toggle; selecting a probe draws its
  real orbit ring.  Craft Horizons doesn't track keep a generic illustrative orbit.
- **Showpieces** (`SHOWPIECES` in `src/showpieces.js`) — craft that never enter Earth's
  catalog because they don't orbit Earth.  Lagrange-point observatories (JWST,
  WMAP at L2; SOHO, DSCOVR, ACE at L1), deep-space probes (Voyager 1 & 2,
  Pioneer 10, New Horizons) and other heliocentric/solar craft (Parker Solar
  Probe, Spitzer, Kepler, Ulysses, Deep Space 1).  Each is its own entity (L1/L2 positioned off
  the live Sun direction; deep-space ones parked in a fixed far direction, real
  distance in the blurb) with a slow turntable, reachable by **search** (word-
  boundary matched) or a `#<id>` deep-link, and rendered only when you're near
  it.  All use real public-domain NASA models.
- The model entity's position/orientation are `CallbackProperty`s that
  propagate SGP4 at exact render time.  Don't switch them to imperative
  per-tick updates: Cesium's tracked-camera update runs before clock-tick
  listeners, so stepped positions lag the camera by one frame — at 200 m
  range and 7.6 km/s the model visibly tears.  Orientation is +X along
  velocity, +Z zenith.
5. **Desktop wrap** — `npm create tauri-app`, point it at this Vite
   project; you get a native menu-bar app for ~10 MB.
6. **Ground stations & passes** — ships now (legend → **Ground station**):
   drop a station on the globe and a worker predicts every pass over the next
   24 h.  Worth extending: a pass detail card (rise/peak/set azimuths, magnitude),
   sun-lit vs eclipsed passes for naked-eye visibility, and multiple saved
   stations.

## Data sources

- Orbital elements and catalogue details for everything in orbit:
  [Space-Track.org](https://www.space-track.org) (U.S. Space Command, 18th
  Space Defense Squadron), redistributed under its blanket approval for
  basic SSA data, with this citation.
- Which satellites are active: [CelesTrak](https://celestrak.org) (Dr. T.S.
  Kelso).  Both are fetched by the deploy workflow and served from this
  site, and both are credited, with links, at the foot of the side panel
  and of the in-app guide.  Please respect their bandwidth — if you fork this, keep the
  refresh at four hours or slower, and never fetch from a browser or a test.
- Descriptions, photos and article links: [Wikidata](https://www.wikidata.org)
  (CC0) and [Wikimedia Commons](https://commons.wikimedia.org) — each photo
  under its own licence, credited with its author where it is shown.
- What each satellite was for and when it stopped working: data from GCAT
  (J. McDowell, [planet4589.org/space/gcat](https://planet4589.org/space/gcat)),
  CC-BY.
- The close approaches shown are computed from these public elements, which
  Space-Track warns "should not be used for conjunction assessment
  prediction".  They illustrate how crowded orbit is; they are not warnings.
- Spacecraft 3D models: courtesy NASA (solarsystem.nasa.gov 3D resources
  and github.com/nasa/NASA-3D-Resources).  Spacecraft without a published
  model get a generated class-generic, not a real design.
- Globe imagery: Esri World Imagery (© Esri — Maxar, Earthstar
  Geographics, and the GIS User Community), streamed from
  server.arcgisonline.com with attribution displayed in-app.
- Lunar imagery: NASA/USGS LRO WAC Global Mosaic (303 ppd, ~100 m/px),
  streamed keylessly from NASA's Solar System Treks (trek.nasa.gov).
  The Moon is a *second* Viewer on the `Ellipsoid.MOON` globe — and the
  ellipsoid must be passed to the Viewer (`ellipsoid: Ellipsoid.MOON`),
  not just its `Globe`: `scene.ellipsoid` is what the camera controller
  collides against, so a Moon globe with an Earth `scene.ellipsoid`
  renders the right sphere but fences the camera off 6,378 km out and
  you can never reach the surface.  Earth's WGS84 math is untouched
  because the two scenes hold their own ellipsoids.
- The galaxies beyond the Milky Way (`public/galaxy/galaxies.bin`, `galaxies.json`; the far end of
  the star view, reached by flying out twice): 17,574 galaxies out to 300 million light-years,
  built by `tools/galaxy/build-galaxies.mjs` from two catalogs that `tools/galaxy/fetch-galaxies.mjs`
  downloads from the VizieR mirror at CfA Harvard (the home copy at CDS was not answering in
  December 2026).  **Which galaxies:** the 2MASS Redshift Survey (Huchra et al. 2012; every galaxy
  brighter than K = 11.75, none within 5° of the Milky Way's plane) as grouped by Tully (2015), plus
  the Cosmicflows-3 galaxies the survey lacks (the Magellanic Clouds, Andromeda, the nearby dwarfs).
  **How far:** each group gets the better of two distances — its velocity over a Hubble constant of
  75 km/s/Mpc (wrong by the group's own motion, about 4 Mpc anywhere), or the error-weighted average
  of its members' measured Cosmicflows-3 distances (better when near, or when many were measured).
  Cosmicflows-3's own group column is not used: its groups differ from the survey's (it puts the
  Whirlpool's companion in a nearer cloud).  **The one thing filled in:** both ways give a whole
  group one distance, which would draw each cluster as a flat plate facing us, so members are
  spread in depth as widely as they are spread across the sky (a repeatable scatter seeded by
  catalog number); the brightest member stays put, and a member whose own distance is finer than
  the group is deep sits at its own.  `src/cosmos-data.js` has the file format (8 bytes a galaxy,
  the star file's scheme in kiloparsecs) and the captions.  In the view the galaxies are drawn with
  the stars' shader and their own exposure, which follows the camera out; the stars fade into one
  dot between 1 and 5 million light-years, and the black holes, star names and picture labels are
  left out past 33,000.
- Telescope pictures in the star view (`public/galaxy/pictures/`): the Orion Nebula, part
  of the Carina Nebula and the Milky Way's core from the **Nancy Grace Roman Space Telescope**'s first images
  (released 7 December 2026; credit NASA, STScI, Caltech/IPAC), scaled down from NASA's
  33 MB copies.  Each is a flat sheet hung at the nebula's position and distance, as wide
  as the sky it covers, facing the Sun (`PICTURES` and `placePicture` in
  `src/galaxy-data.js`).  Each pixel is drawn as the brighter of the picture and what is
  behind it (`EXT_blend_minmax`), so the picture's black sky vanishes, and so that from
  the Sun, where a picture lies over the very patch of the Gaia sky backdrop it shows,
  the two do not add up to white.  The core picture hangs 26,000 light-years out, twice
  as far as the edge of the star map; its measured turn (7 stars) agrees to within a
  degree with the picture being lined up on the galactic plane, south up.  The
  releases give a position but not which way is north, so each picture's turn, scale and
  centre were measured by matching its bright stars to Gaia's: 15 of the 30 brightest for
  Orion (north is 30° clockwise of up); only 4 for Carina (80°), which has few bright
  stars that are not saturated, so treat that one as good to a few degrees.  Flying to
  one stops on the Sun's side of it, at the range where its diagonal fits the screen.
  Ten more come from ESA's Hubble and Webb archives (esahubble.org, esawebb.org, CC BY 4.0;
  the pictures themselves are NASA/ESA/STScI work): Webb's Pillars of Creation, Rho Ophiuchi
  and Ring Nebula, and Hubble's Helix, Horsehead, Crab, Cat's Eye, Butterfly, Lagoon and
  Bubble nebulae.  (The Cat's Eye is the one picture the second check below could not
  confirm: it is a small round blob in every survey.)  Those pages state each picture's centre, field and
  turn ("north is N° left of vertical").  Every picture, Roman's included, was then checked
  a second way: turned against a north-up DSS2 or 2MASS view of the same field from CDS's
  `hips2fits` service, the best-fitting turn came out within a degree of the number used.
  A picture is fetched only when it is first wanted (its stop is picked, or it is big enough
  on screen to draw), and each stop shows its own picture's credit.  That credit line sits
  beside the caption box in a wide window; under 1,280 pixels (and on a phone) it runs along
  the foot, and the view measures its height so the caption box and the Fly-to list stop
  above it.  The Fly-to list scrolls inside itself and follows the flight: past 60,000
  light-years it turns to its Galaxies group, and back near the Sun to its top (only on a free
  flight; a stop you picked is brought into view instead).  Every name the view draws takes a
  tap: `resolve()` in `src/galaxy.js` turns a link word (`slug()` of the name, so
  `#galaxy=deneb` or `#galaxy=hydra-cluster`) into one of the stops or, for the 782 named
  stars, the other black holes and the named galaxies without one, a stop made on the spot
  with a caption from `starCaption()` / `galaxyCaption()`.  At a stop the big number is the
  distance of the thing itself (the camera circles it a little way off); on a flight it is
  the camera's, easing into the other over the last third of the way.  At a picture stop the
  Gaia sky backdrop is turned down so the picture is not lost against the Milky Way.
  **The tour** (`TOUR` in `src/galaxy-data.js`, flown by `tripTick()` in `src/galaxy.js`) is
  twelve of the stops in order: it flies to each, stays as long as its caption takes to read
  (`stayFor()`, 8 to 16 seconds, drifting in on a picture or round a star), goes on, and after
  the last flies home.  About four minutes in all.  Any hand on the view, or any other button,
  ends it where it is, and the button then offers to go on from there.  While it runs its
  button is the only one in the row, and it holds a screen wake lock where the browser has
  one, so a phone left alone doesn't go dark halfway.
  **The search box** at the head of the Fly-to list (`find()` in `src/galaxy.js`) narrows the
  list as you type: `stopRank()` matches a stop's label and its other names (`AKA` in
  `src/galaxy-data.js`: M31, Eagle Nebula, LMC), ignoring case, accents, apostrophes and
  spaces, and ranks a name that begins with the words over a word that does.  Past the list it
  offers up to eight more from everything else the map has a name for (the named stars, the
  other black holes, the named galaxies without a stop).  Enter flies to the best match; Esc
  clears the box before it leaves the view; `/` puts the cursor in it.  On a narrow screen the
  box is a round button at the left end of the row that opens when it takes the cursor.
  **Adding a picture**: the numbers come from the picture's archive page and are checked with
  `tools/galaxy/fit-picture.mjs`, which lays the picture over a survey view of the same sky
  (the notes above `PICTURES` in `src/galaxy-data.js` say what was found for each).  A picture with `round: true` (Omega Centauri, which is
  stars to its edges) fades out in a circle and not along its four sides.
- Pictures of other galaxies (`public/galaxy/pictures/`; the entries of `PICTURES` with a
  `galaxy`): Hubble's Andromeda mosaic, Triangulum, M81, Centaurus A, M83, Pinwheel, Whirlpool, Sombrero and Antennae from ESA's
  archive, and Roman's Large Magellanic Cloud bar and Fornax A.  Each hangs on its galaxy's
  dot: in the direction the picture was taken, at the distance the galaxy file has for that
  galaxy (the view re-places them when the galaxies load; `ly` in the table is the same
  number, rounded, and a unit test holds the two together).  So the Sombrero's picture is at
  43 million light-years, its group's distance, not the 30 million its release page quotes.
  They are not drawn from in among the mapped stars (within about 30,000 light-years of the
  Sun), where the Gaia backdrop already shows Andromeda and the Clouds, and are fetched only
  once they are about 16 pixels across.  A stop at one waits for the galaxy file, like the
  cluster stops.  The ESA pictures use their pages' centre, field and turn, each checked
  against DSS2 as above (within a degree); the Pinwheel's page position is 0.07° off its
  picture's middle, so its centre is the fitted one, which lands on the galaxy's core.
  The Pinwheel's credit is the longest by far and is shown whole, like the rest; on a
  phone the caption box moves up to make room for it.  Centaurus A's picture is a close-up
  2.7 arcminutes wide, too small for the survey fit: it was laid over DSS2 by eye (its dust
  lane runs the way the survey's does, and the galaxy's core falls in the corner it should).  The two Roman ones were fitted, because the
  release position is not the picture's middle: Fornax A by matching 22 of its 80 brightest
  2MASS stars (north is 57° anticlockwise of up, the field 0.92° wide, the core at 0.467,
  0.457 of the picture); the Magellanic Cloud by laying it over DSS2 at every turn, scale and
  offset (north 81° clockwise, 1.6° wide, its middle at RA 80.34° Dec −69.51°, half a degree
  from the page's position), then confirmed by eye: its nebulae land on the survey's.
  The Andromeda strip ships 4,096 pixels wide; a graphics card that takes less gets it halved.
- The stars beyond the solar system (`public/galaxy/`): positions, brightness and colour from
  **ESA's Gaia Data Release 4** (ESA/Gaia/DPAC), fetched through the Gaia service at
  [ARI Heidelberg](https://gaia.ari.uni-heidelberg.de/) by `tools/galaxy/fetch-gaia.mjs` and
  packed by `tools/galaxy/build-galaxy.mjs` (8 bytes a star; `src/galaxy-data.js` has the
  format).  The sample is every star brighter than G 9.5 with a parallax good to 20%, plus the
  luminous ones (absolute magnitude under −1) out to G 12 and 4,000 parsecs.  The 359 nearest
  stars and the 26 named black holes are Gaia's own DR4 tables.  Star names, and about 2,150
  stars Gaia gives no distance for (the very brightest, and faint ones within 80 light-years),
  come from the [HYG 4.1 catalog](https://github.com/astronexus/HYG-Database) (CC BY-SA 4.0).
  The sky behind them is ESA's Gaia DR4 all-sky picture (ESA/Gaia/DPAC, CC BY-SA 3.0 IGO).
- Planet & Sun surface maps: [Solar System Scope](https://www.solarsystemscope.com/textures/)
  equirectangular textures (CC BY 4.0), fetched into `public/textures/planets/`
  by `tools/fetch-textures.mjs`.
- Moon surface maps: 18 of the major moons (the Galileans, the round Saturnian
  and Uranian moons, Triton, Charon, plus our Moon) carry real equirectangular
  maps — our Moon from Solar System Scope (CC BY 4.0), the rest compiled by
  [Steve Albers](https://stevealbers.net/albers/sos/sos.html) and
  [Björn Jónsson](https://bjj.mmedia.is/) from public-domain Voyager / Galileo /
  Cassini / Clementine imagery.  `tools/fetch-moon-textures.mjs` downloads and
  downscales them (2k JPG) into `public/textures/moons/`.  Pluto (the New
  Horizons heart) and Ceres (Dawn, Occator's bright spots) carry real Albers
  maps too, via `tools/fetch-dwarf-textures.mjs`; `tools/soften-map-gaps.mjs`
  then softens the honest data gaps (Charon's unimaged south, Ceres' polar
  bands) by extending boundary tones — no invented terrain — and gives the
  polar rows the standard converge-to-uniform treatment.  **Note:** the Albers /
  Jónsson maps are licensed for *personal, non-commercial* use — fine for this
  project, but swap them for the underlying public-domain USGS/NASA mosaics if
  you take it commercial.  The Martian moons, Titan (permanent haze) and the
  small irregular moons have no useful global map and stay flat-tinted.  Planet
  positions are computed locally from
  JPL's low-precision Keplerian elements (no service, no key); see
  `src/ephemeris.js`.
- Surface globes: NASA Solar System Treks tile pyramids — Mars (Viking
  MDIM2.1 color), Mercury (MESSENGER MDIS), Ceres (Dawn FC), Titan (Cassini ISS,
  938 nm) and Mimas, Enceladus, Tethys, Dione, Rhea, Iapetus and Phoebe (Cassini
  ISS; DLR and USGS mosaics) — the same source and tiling as the Moon.
  [USGS Astrogeology](https://www.usgs.gov/centers/astrogeology-science-center)'s
  map server (`planetarymaps.usgs.gov`, keyless, open to browsers) supplies the
  mosaics over the shipped maps of Venus (Magellan radar, to 75 m/px), Pluto and
  Charon (New Horizons), Triton (Voyager 2), and Io, Europa, Ganymede and
  Callisto (Galileo and Voyager).  The gas giants use their local map as a
  single-tile globe.  Mars also layers the global
  **CTX mosaic** (~5 m/px) — the [Bruce Murray Laboratory](https://murray-lab.caltech.edu/CTX/)
  beta01 mosaic (NASA/JPL/MSSS · Caltech), streamed keylessly from Esri's
  `astro.arcgis.com` on the same Mars_2000 geographic tiling.
- Asteroid belt: ~3,200 real largest main-belt asteroids (H < 12.5) with
  osculating elements from NASA/JPL's
  [Small-Body Database](https://ssd-api.jpl.nasa.gov/) (fetched by
  `tools/fetch-asteroids.mjs` → `public/asteroids.json`), plus procedural fill to
  ~14k for density.  Jupiter Trojans: ~2,700 real largest members (H < 13.5)
  from the same database (`tools/fetch-trojans.mjs` → `public/trojans.json`), all
  real — no fill.  Hilda group: ~1,150 asteroids selected by the 3:2-resonance
  orbital signature (a ≈ 3.97 AU, e < 0.3, H < 15) from the same database
  (`tools/fetch-hildas.mjs` → `public/hildas.json`).  Asteroid families: member
  proper elements (a, e, sin i) for 14
  families from NASA PDS's [Nesvorný HCM Asteroid Families V2.0](https://sbnarchive.psi.edu/pds4/non_mission/ast.nesvorny.families_V2_0/)
  (Nesvorný 2024, doi:10.26033/5hyq-6k90; public domain), brightest ~600 each via
  `tools/fetch-families.mjs` → `public/families.json`.  Saturn's ring map: Solar
  System Scope (CC BY 4.0).
- Night sky of the system view: ESA's Gaia DR4 all-sky picture (`public/galaxy/sky.jpg`,
  ESA/Gaia/DPAC, CC BY-SA 3.0 IGO) on a celestial sphere, with the 56,000 stars brighter
  than magnitude 8 drawn over it as points (`public/galaxy/sky-stars.bin`).  Both are in
  galactic coordinates and are turned into the planets' ecliptic frame by `src/sky-frame.js`,
  so the Milky Way crosses the planets' plane at its real angle.
- Authoritative upstream: US Space Force 18th SDS via space-track.org
  (free account; needed only if you outgrow CelesTrak).

## Versions and releases

The version lives in `package.json`; the build is the commit it was built from.
Both are baked into the bundle and written to `version.json` beside it
(`vite.config.js`, `src/version.js`), and shown at the foot of the welcome card
(the **?** button) as `v0.6.2 · 5151e47`.  A running copy re-reads `version.json` when it returns
to the foreground or comes back online, and offers a refresh if the build has
changed — it never reloads by itself.

To cut a release: bump the LAST number of `version` in `package.json` (0.6.1 →
0.6.2, for a fix or a feature alike — the first two numbers change only when
the owner says so), add an entry to
[`CHANGELOG.md`](CHANGELOG.md), commit, then `git tag vX.Y.Z && git push --tags`
once that commit has passed the deploy gate.  The automated data commits (launch
data twice a week, the committed satellite snapshot once a week) change the
build, not the version; the four-hourly satellite-data refresh changes neither —
it republishes the same build with new data, so nobody is offered a refresh.

## Recording a clip

Add `?clip` to the URL (`…/orbital/?clip`, or `?clip=60` for a ~60 s run) for
capture mode: every panel and button is hidden, leaving the globe, a large year
and count, the era banners and a small wordmark + address.  Start your screen
recorder, then press **Space** (on a touchscreen, tap): the opening frame holds
for a couple of seconds, then the launch timeline plays 1957 → today while the
globe turns; **R** replays, **Esc** exits.  Mouse clicks are ignored, so
clicking the window while setting up the recording will not start it.  The count is how many of
today's active satellites (CelesTrak's active catalog) had been launched by that
year — not a census of that year, and not everything in orbit: dead satellites
and debris are left out.  See `src/clip.js`.

## Privacy & usage counts

The live site (not local dev, forks, or tests) sends anonymous usage counts to
[GoatCounter](https://www.goatcounter.com/): a page view, which features were
opened (`orbital/use/…`, including which button of the first-visit card was
pressed: `starter-iss`, `starter-timeline`, `starter-tour`, `starter-close`, and
whether an About link was followed: `about-wikipedia`, `about-photo`), and a coarse "which visit is this" bucket
(`orbital/visit/…`, `orbital/back-after/…`).  No cookies, no fingerprinting, nothing that identifies a
person; the visit counter itself stays in the browser's localStorage.  See
`src/analytics.js`.  To exclude your own device, open the site once with
`#toggle-goatcounter` on the end of the URL.

Selecting a satellite that has a photo loads that photo from Wikimedia Commons
(`commons.wikimedia.org`), so Wikimedia sees that request — without a referrer —
as it would if you opened the image yourself.  Nothing else is fetched from a
third party when you select something.

It also counts failures, as a bare category with no message, stack or detail:
`orbital/error/…` (`script`, `promise`, `network`, `boot`, `render/…`,
`webgl-lost`, `worker-propagator`, `worker-tca`, `worker-passes`,
`worker-gave-up`) and `orbital/degraded/…` (`catalog-stale`, `catalog-bundled`
— new data could not be loaded and a saved copy or the committed snapshot was
shown instead — plus why, as one of `feed-timeout`, `feed-http-4xx`,
`feed-http-5xx`, `feed-http-other`, `feed-network`, `feed-bad-data`).  Each is sent at
most once per page load, so a count reads as "visitors this happened to".

A stopped 3D view is counted as
`orbital/error/render/<view>/<where>/<kind>/<when>`, each part a fixed label
chosen in the browser (`src/recover.js`): the view (`earth`, `moon`, `system`,
`planet`); where it stopped (`draw` — the drawing itself — or `frame` — the
app's own per-frame code); the kind of failure (`type`, `reference`,
`recursion`, `shader`, `framebuffer`, `memory`, `texture`, `not-a-number`,
`unsupported`, `cesium-check`, `cesium-runtime`, `range`, `other`); and when
(`first-frame`, `early` — the view's first 20 seconds — or `later`).  The
error's own text is read only to pick the label and is never sent.

## When things break

What the app does about its own bad days (`src/recover.js`,
`src/worker-guard.js`, `src/data.js`, `public/sw.js`):

| Failure | What the visitor gets |
| --- | --- |
| The site's satellite data is slow, unreachable, or not satellite data | A returning visitor sees nothing: the saved copy is drawn at once and kept. A first visit waits one short limit (8 s), then gets the snapshot committed with the code |
| Space-Track does not deliver | Active satellites still refresh from CelesTrak; dead satellites, rocket bodies and debris stay as they were. After two days the run is marked failed so the owner hears |
| CelesTrak is down or blocks the refresh | Visitors are unaffected: the scheduled run fails, the site keeps its data, and the app warns once the elements are three days old |
| The photos-and-descriptions file is missing, or a photo will not load | The panel shows what it always did; no gap, no error |
| Newer data arrives mid-visit | Swapped in place: the dots do not jump and the selected satellite stays selected |
| Every data source is gone | A "couldn't load" notice with **Retry**; system, Moon and guide views still open |
| Map imagery blocked | Satellites, search and selection work over a blank globe |
| A worker fails to load, crashes, or stalls (30 s watchdog) | It is replaced and re-sent its state; after 3 failures in a minute the app stops retrying and offers a reload |
| The device takes the graphics context | Reloads quietly on return if the tab was in the background (at most once a minute); otherwise a card with **Reload**. The URL hash restores the view |
| No network on a later launch | Opens from the service worker's cache |
| Corrupt saved settings, malformed links | Ignored; defaults apply |
| A newer build is deployed mid-session | A toast offers **Refresh** (or **Later**) |
| The launch-data API returns junk | The scheduled refresh fails validation (`tools/launch-data.mjs`), commits nothing, and the site keeps the last good file |

All of it is exercised in a real browser by `npm run smoke:failures`
(`scripts/smoke-failures.mjs`), which the deploy is gated on alongside the
desktop and phone passes.

**The gate.**  A deploy is four jobs (`.github/workflows/deploy.yml`): *build*
(fetch the data, unit tests, build the site), *test* (the browser suites, each
on its own runner against that exact build — desktop, phone, and the bad-day
suite split in two with `SHARD=n/2`), *deploy* (only if every test job
passed), and *attention* (fails the run after deploying when a data source
needs a person).  Running the suites side by side takes a deploy from about 22
minutes to about 10.
