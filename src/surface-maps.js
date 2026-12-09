// surface-maps.js — which worlds have a globe you can descend to, and the pictures
// draped on each.  Pure data and arithmetic (no Cesium), so the test suite can read
// it; src/bodyglobe.js turns it into imagery layers.
//
// A world's `layers` are draped bottom to top:
//
//   local  a map this app ships (public/textures/…), as one picture.  `center` is the
//          east longitude in the middle of the picture: most of Steve Albers' maps are
//          drawn 0…360° (centre 180), and bodyglobe.js rolls those half way round so
//          longitude 0 lands where the globe expects it.  `upsideDown` marks a map
//          drawn south-up (Solar System Scope's Venus), which is turned over.
//   tiles  a ready-made tile pyramid, two tiles wide at level 0 (NASA Solar System
//          Treks; the Murray Lab's Mars CTX mosaic).  `lonShift: 180` marks a pyramid
//          laid out 0…360° although it is addressed as −180…180° (Treks' Titan).
//   wms    USGS Astrogeology's map server, which draws each tile on request.  Asked for
//          512-pixel tiles (a quarter of the requests), JPEG where a tile is all
//          picture and PNG where part of it was never photographed, so the map below
//          shows through.  `north` stops the layer at that latitude; `saturation: 0`
//          takes the colour out of it.
//   wash   the first local map again, faintly, over everything from level `from` up: the
//          colour of the small map over the detail of a sharper grey one.
//
// `from` is the globe's tile level at which a layer starts to show (left out = always).
// The mission mosaics show from the start: one that only came in part-way down would
// leave the middle of the globe a different colour from its edge, where the tiles are
// coarser.  `maxLevel` is where a pyramid, or the photographs behind a USGS map, run out.
//
// `home` is the [east longitude, latitude] the globe opens over, where longitude 0 would
// show the side no spacecraft saw well, or miss the thing the world is known for.

const TREK = 'https://trek.nasa.gov/tiles';
const trek = (body, layer, ext, col = '{x}') => `${TREK}/${body}/EQ/${layer}/1.0.0/default/default028mm/{z}/{y}/${col}.${ext}`;
export const USGS_WMS = 'https://planetarymaps.usgs.gov/cgi-bin/mapserv';
export const WMS_FORMAT = 'image/vnd.jpeg-png';
export const WMS_TILE = 512;

const SSS = 'Solar System Scope (CC BY 4.0)';
const ALBERS = 'S. Albers (NASA/JPL/USGS data)';
const TREKS = 'NASA Solar System Treks';
const USGS = 'USGS Astrogeology';

const planetMap = (file, credit = `map © ${SSS}`, more = {}) => ({ kind: 'local', dir: 'planets', file, center: 0, credit, ...more });
const moonMap = (file, center, credit = `map ${ALBERS}`) => ({ kind: 'local', dir: 'moons', file, center, credit });
const usgs = (map, layers, maxLevel, credit, more = {}) => ({ kind: 'wms', map, layers, maxLevel, credit: `${credit} · ${USGS}`, ...more });
// A grey mission mosaic under a faint wash of the colour map: the detail of one, the colour of the other.
const GREY = { contrast: 1.35 };
const WASH = { kind: 'wash', alpha: 0.42 };

export const SURFACE_MAPS = {
  // ---- planets and dwarf planets ----
  Mercury: { layers: [{ kind: 'tiles', url: trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_LOI_Mosaic_Global_166m', 'jpg'), maxLevel: 7,
    credit: `NASA/JHUAPL/Carnegie MESSENGER MDIS · ${TREKS}` }] },
  Venus: { layers: [
    planetMap('venus.jpg', undefined, { upsideDown: true }),
    usgs('venus/venus', 'MAGELLAN_color', 4, 'NASA/JPL Magellan radar'),
    // Past the colour map: Magellan's full-resolution radar strips, 75 m a pixel, in grey,
    // under a wash of the colour.  The strips have gaps; the colour map with its colour
    // taken out sits under them, so a gap is a soft patch and not an orange block.
    usgs('venus/venus', 'MAGELLAN_color', 4, 'NASA/JPL Magellan radar', { from: 5, saturation: 0 }),
    usgs('venus/venus', 'MAGELLAN', 9, 'Magellan FMAP', { from: 5, contrast: 1.5 }), { kind: 'wash', alpha: 0.55, from: 5 },
  ] },
  Mars: { minZoom: 30, layers: [
    { kind: 'tiles', url: trek('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 'jpg'), maxLevel: 7, credit: `NASA/USGS Viking MDIM2.1 · ${TREKS}` },
    // The Bruce Murray Lab's global CTX mosaic (~5 m a pixel), an Esri-hosted service on the
    // same 2×1 tiling.  It shows past Viking's depth; where CTX has a gap the tile 404s and
    // the colour Viking map shows through.
    { kind: 'tiles', url: 'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/{z}/{y}/{x}', from: 8, maxLevel: 12, tileSize: 512,
      credit: 'CTX mosaic: NASA/JPL/MSSS · Caltech Murray Lab · Esri' },
  ] },
  Jupiter: { layers: [planetMap('jupiter.jpg')] },
  Saturn: { layers: [planetMap('saturn.jpg')] },
  Uranus: { layers: [planetMap('uranus.jpg')] },
  Neptune: { layers: [planetMap('neptune.jpg')] },
  // The FC photo mosaic (59 pixels a degree, about 140 m) — not its _ClrShade_ sibling,
  // which is a rainbow-tinted elevation map.
  Ceres: { layers: [{ kind: 'tiles', url: trek('Ceres', 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', 'jpg'), maxLevel: 5, credit: `NASA/JPL/MPS/DLR Dawn FC mosaic · ${TREKS}` }] },
  Pluto: { home: [175, 15], layers: [
    planetMap('pluto.jpg', 'map S. Albers (NASA New Horizons data)', { center: 180 }),
    usgs('pluto/pluto', 'NEWHORIZONS_PLUTO_MOSAIC', 5, 'NASA/JHUAPL/SwRI New Horizons mosaic', GREY), WASH,
  ] },

  // ---- moons ----
  Io: { moon: true, layers: [
    moonMap('io.jpg', 180),
    usgs('jupiter/io', 'SSI_VGR_color', 4, 'NASA/JPL Galileo & Voyager colour mosaic'),
  ] },
  Europa: { moon: true, layers: [
    moonMap('europa.jpg', 180),
    usgs('jupiter/europa', 'GALILEO_VOYAGER', 5, 'NASA/JPL Galileo & Voyager mosaic', GREY), WASH,
  ] },
  Ganymede: { moon: true, layers: [
    moonMap('ganymede.jpg', 180),
    usgs('jupiter/ganymede', 'GALILEO_VOYAGER', 4, 'NASA/JPL Galileo & Voyager mosaic', GREY), WASH,
  ] },
  Callisto: { moon: true, layers: [
    moonMap('callisto.jpg', 180, 'map B. Jónsson (NASA/JPL data)'),
    usgs('jupiter/callisto', 'GALILEO_VOYAGER', 4, 'NASA/JPL Galileo & Voyager mosaic', GREY), WASH,
  ] },
  Mimas: { moon: true, home: [-112, 0], layers: [{ kind: 'tiles', url: trek('Mimas', 'MI_170630_DLR_basemap', 'jpg'), maxLevel: 4, credit: `NASA/JPL/SSI/DLR Cassini mosaic · ${TREKS}` }] },
  Enceladus: { moon: true, layers: [{ kind: 'tiles', url: trek('Enceladus', 'Enceladus_Cassini_mosaic_global_110m', 'jpg'), maxLevel: 5, credit: `NASA/JPL/SSI Cassini mosaic · ${TREKS}` }] },
  Tethys: { moon: true, home: [-129, 25], layers: [{ kind: 'tiles', url: trek('Tethys', 'TE_131203_DLR_basemap', 'jpg'), maxLevel: 4, credit: `NASA/JPL/SSI/DLR Cassini mosaic · ${TREKS}` }] },
  Dione: { moon: true, home: [75, 0], layers: [{ kind: 'tiles', url: trek('Dione', 'Dione_Cassini_Voyageglobal_154m', 'jpg'), maxLevel: 5, credit: `NASA/JPL/SSI Cassini & Voyager mosaic · ${TREKS}` }] },
  Rhea: { moon: true, layers: [{ kind: 'tiles', url: trek('Rhea', 'RH_120803_DLR_basemap', 'jpg'), maxLevel: 4, credit: `NASA/JPL/SSI/DLR Cassini mosaic · ${TREKS}` }] },
  // Cassini's camera at 938 nm, a wavelength that gets through the haze.  The pyramid is
  // laid out 0…360°, so its columns are shifted half way round.
  Titan: { moon: true, home: [167, -10], layers: [{ kind: 'tiles', url: trek('Titan', 'TitanISS2018June.proj.scale', 'jpg', '{sx}'), maxLevel: 3, lonShift: 180,
    credit: `NASA/JPL/SSI Cassini near-infrared mosaic · ${TREKS}` }] },
  Iapetus: { moon: true, layers: [{ kind: 'tiles', url: trek('Iapetus', 'IA_080529_DLR_basemap', 'jpg'), maxLevel: 4, credit: `NASA/JPL/SSI/DLR Cassini mosaic · ${TREKS}` }] },
  Phoebe: { moon: true, layers: [{ kind: 'tiles', url: trek('Phoebe', 'PH_060315_DLR_basemap', 'jpg'), maxLevel: 2, credit: `NASA/JPL/SSI/DLR Cassini mosaic · ${TREKS}` }] },
  Triton: { moon: true, layers: [
    moonMap('triton.jpg', 0),
    // Voyager 2 saw the southern half in sunlight; north of the equator the mosaic is the
    // noise of the terminator, so it stops there and the local map carries on.  It comes
    // in only once you are close, so the whole globe does not wear a line round its middle.
    usgs('neptune/triton', 'TRITON_VOYAGER2', 4, 'NASA/JPL Voyager 2 mosaic', { from: 3, north: 0, saturation: 0 }), { ...WASH, from: 3 },
  ] },
  Charon: { moon: true, layers: [
    moonMap('charon.jpg', 0, 'map S. Albers (NASA New Horizons data)'),
    usgs('pluto/charon', 'NEWHORIZONS_CHARON_MOSAIC', 4, 'NASA/JHUAPL/SwRI New Horizons mosaic', GREY), WASH,
  ] },
};

export const surfaceMap = (name) => (Object.hasOwn(SURFACE_MAPS, name) ? SURFACE_MAPS[name] : null);
/** The moons you can descend to (the Moon has its own view, src/moon.js). */
export const hasMoonSurface = (name) => !!surfaceMap(name)?.moon;

/** Does zooming in on this world bring in sharper pictures than the map the app ships? */
export const sharpensUpClose = (name) => !!surfaceMap(name)?.layers.some((l) => l.kind !== 'local' && l.kind !== 'wash');

/** The credit line under a world's globe: every layer's credits, in drape order, each said once. */
export function creditLine(name) {
  const m = surfaceMap(name);
  if (!m) return '';
  const parts = m.layers.flatMap((l) => (l.credit ? l.credit.split(' · ') : []));
  return `${name}: ${[...new Set(parts)].join(' · ')}`;
}

/** USGS's map file for a body, as the address the tiles are asked from. */
export const wmsUrl = (map) => `${USGS_WMS}?map=/maps/${map}_simp_cyl.map`;

/**
 * The column to ask a pyramid for, when the pyramid is laid out `lonShift` degrees east of
 * where the globe's own grid puts it.  Level z is 2^(z+1) columns round.
 */
export function shiftedColumn(x, level, lonShift = 0) {
  const columns = 2 ** (level + 1);
  const by = Math.round(lonShift / 360 * columns);
  return (((x + by) % columns) + columns) % columns;
}

/** How many pixels round the equator a layer's deepest level has. */
export function pixelsRound(layer) {
  if (layer.kind === 'tiles') return 2 ** (layer.maxLevel + 1) * (layer.tileSize || 256);
  if (layer.kind === 'wms') return 2 ** (layer.maxLevel + 1) * WMS_TILE;
  return 2048;
}

/** The sharpest a world's globe gets, in metres a pixel at the equator, given its radius in metres. */
export function sharpest(name, radiusM) {
  const m = surfaceMap(name);
  if (!m) return Infinity;
  return 2 * Math.PI * radiusM / Math.max(...m.layers.filter((l) => l.kind !== 'wash').map(pixelsRound));
}
