// bodyglobe.js — descend to a world's surface, the way moon.js does for the Moon.
//
// "Entering" a planet or a moon from the solar-system view spins up a Cesium globe
// scoped to that world's own ellipsoid (so the camera math, tiling and zoom limits
// are the world's), clad in real imagery you can zoom into.  Which pictures go on
// which world is data, in src/surface-maps.js:
//   • Mars, Mercury, Ceres, Titan and Saturn's icy moons — NASA Solar System Treks
//     tile pyramids, sharper the closer you get;
//   • Venus, Pluto, Charon, Triton and Jupiter's four big moons — the map the app
//     ships, with USGS Astrogeology's full-resolution mission mosaics streamed in
//     over it as you zoom;
//   • the gas giants — their map as one picture (a navigable world all the same).
//
// One globe lives at a time on a shared container: switching worlds destroys the
// old viewer and builds the new one, keeping the WebGL-context count low (Earth,
// Moon, System, and at most one of these).  Exiting hands control back to the
// solar-system view via the onExit callback supplied by the caller.

import {
  Viewer, Globe, GeographicProjection, GeographicTilingScheme, Ellipsoid, ImageryLayer,
  UrlTemplateImageryProvider, SingleTileImageryProvider, WebMapServiceImageryProvider,
  EllipsoidTerrainProvider, Credit, Cartesian3, Color, Rectangle,
} from 'cesium';
import { BODIES } from './ephemeris.js';
import { MOON_FACTS } from './moon-data.js';
import { marksFor, addSurfaceMarkers } from './surface.js';
import { surfaceMap, creditLine, wmsUrl, shiftedColumn, sharpest, sharpensUpClose, WMS_FORMAT, WMS_TILE } from './surface-maps.js';
import { watchViewer } from './recover.js';

const BASE = import.meta.env.BASE_URL;
const $ = (id) => document.getElementById(id);

/** A world's radius in metres: a planet's from the ephemeris table, a moon's from its facts. */
const radiusOf = (name) => BODIES[name]?.radius ?? (MOON_FACTS[name]?.r ?? 100) * 1000;
/** The colour the bare globe shows before any picture arrives (and if none ever does). */
const bareColor = (name) => Color.multiplyByScalar(
  Color.fromCssColorString(BODIES[name]?.color || MOON_FACTS[name]?.tint || '#888888'), 0.35, new Color()).withAlpha(1);

// A local map as the address of a picture laid out the way the globe expects: longitude 0
// in the middle, north up.  Maps drawn 0…360° are rolled half way round and south-up maps
// turned over, on a canvas, once a file; everything else is used as it is.
const turned = new Map();
function localMapUrl(layer) {
  const url = `${BASE}textures/${layer.dir}/${layer.file}`;
  const roll = layer.center === 180, flip = !!layer.upsideDown;
  if (!roll && !flip) return Promise.resolve(url);
  if (!turned.has(url)) {
    turned.set(url, new Promise((resolve) => {
      const img = new Image();
      img.onerror = () => resolve(url);                       // no picture: let the provider report it
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const g = c.getContext('2d');
          if (flip) { g.translate(c.width, c.height); g.rotate(Math.PI); }
          if (roll) { g.drawImage(img, c.width / 2, 0); g.drawImage(img, -c.width / 2, 0); } else g.drawImage(img, 0, 0);
          c.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : url), 'image/jpeg', 0.92);
        } catch { resolve(url); }
      };
      img.src = url;
    }));
  }
  return turned.get(url);
}

// One imagery layer for one entry of a world's `layers` (see surface-maps.js).
function layerFor(spec, map, tilingScheme) {
  const opts = {};
  if (spec.from) opts.minimumTerrainLevel = spec.from;      // the LAYER's level, not the provider's — see below
  if (spec.alpha != null) opts.alpha = spec.alpha;
  if (spec.contrast) opts.contrast = spec.contrast;
  if (spec.saturation != null) opts.saturation = spec.saturation;
  if (spec.north != null) opts.rectangle = Rectangle.fromDegrees(-180, -90, 180, spec.north);
  const credit = spec.credit ? new Credit(spec.credit) : undefined;
  if (spec.kind === 'local' || spec.kind === 'wash') {
    const src = spec.kind === 'wash' ? map.layers.find((l) => l.kind === 'local') : spec;
    return ImageryLayer.fromProviderAsync(localMapUrl(src).then((url) => SingleTileImageryProvider.fromUrl(url, { credit })), opts);
  }
  if (spec.kind === 'wms') {
    return new ImageryLayer(new WebMapServiceImageryProvider({
      url: wmsUrl(spec.map), layers: spec.layers, parameters: { format: WMS_FORMAT, transparent: true },
      tilingScheme, tileWidth: WMS_TILE, tileHeight: WMS_TILE, maximumLevel: spec.maxLevel, enablePickFeatures: false, credit,
    }), opts);
  }
  // The Treks (and CTX) pyramids are equirectangular — 2×1 tiles at level 0 — so they
  // MUST use a GeographicTilingScheme.  UrlTemplateImageryProvider otherwise defaults to
  // WebMercator (1×1 at level 0), which misaddresses the tiles (only the western
  // hemisphere, stretched, with the markers floating over the wrong terrain).
  const size = spec.tileSize || 256;
  return new ImageryLayer(new UrlTemplateImageryProvider({
    url: spec.url, maximumLevel: spec.maxLevel, tilingScheme, tileWidth: size, tileHeight: size, credit,
    customTags: { sx: (_provider, x, _y, level) => shiftedColumn(x, level, spec.lonShift) },
  }), opts);
}

let viewer = null;        // the single live body globe
let activeName = null;
let onExitCb = null;
let visible = false;

function makeViewer(name) {
  const R = radiusOf(name);
  const ellipsoid = new Ellipsoid(R, R, R);
  const map = surfaceMap(name);
  const tilingScheme = new GeographicTilingScheme({ ellipsoid });

  // Passing the ellipsoid to the Viewer (not just its Globe) is what scopes the
  // camera controller to this body — see moon.js for the gory detail.
  const v = new Viewer('bodyContainer', {
    requestRenderMode: true,   // a still surface globe — render on camera move / tile load only (battery)
    ellipsoid,
    globe: new Globe(ellipsoid),
    mapProjection: new GeographicProjection(ellipsoid),
    baseLayer: false,
    terrainProvider: new EllipsoidTerrainProvider({ ellipsoid }),
    skyAtmosphere: false,
    baseLayerPicker: false, geocoder: false, homeButton: false,
    sceneModePicker: false, navigationHelpButton: false, animation: false,
    timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
  });
  watchViewer(v, 'planet');

  // The mosaics are uniformly-lit albedo maps; leave lighting off so the whole
  // globe reads (enabling it would re-impose a terminator and black out half).
  v.scene.globe.enableLighting = false;
  v.scene.globe.showGroundAtmosphere = false;
  v.scene.globe.baseColor = bareColor(name);   // not Cesium's ocean blue while the pictures load
  v.scene.fog.enabled = false;
  v.scene.moon = undefined;

  // The pictures, bottom to top.  A sharper layer that starts part-way down is gated by
  // the LAYER's minimumTerrainLevel (skip it until the globe has refined that far) — NOT
  // the provider's minimumLevel, which would clamp every terrain tile up to that level and
  // fire thousands of requests at the wide global view (Cesium warns against exactly that).
  for (const spec of map.layers) v.imageryLayers.add(layerFor(spec, map, tilingScheme));

  const ctrl = v.scene.screenSpaceCameraController;
  ctrl.minimumZoomDistance = map.minZoom ?? closest(name, R);
  ctrl.maximumZoomDistance = R * 5;
  addSurfaceMarkers(v, ellipsoid, marksFor(name));   // landing sites and places to see, where we have them
  const [lon, lat] = map.home || [0, 0];
  v.camera.setView({ destination: Cartesian3.fromDegrees(lon, lat, R * 1.4, ellipsoid) });
  return v;
}

// How near the surface the camera may come, in metres.  Where sharper pictures stream in,
// as near as leaves about 400 of their pixels across the view (closer is only blur); a
// world with nothing but its one map keeps the old floor, 3% of its radius.
function closest(name, R) {
  return sharpensUpClose(name) ? Math.max(150, sharpest(name, R) * 350) : R * 0.03;
}

function show(name, onExit) {
  if (viewer && activeName !== name) { viewer.destroy(); viewer = null; }
  if (!viewer) { viewer = makeViewer(name); activeName = name; }
  onExitCb = onExit;
  if (window.__orbital) window.__orbital.bodyViewer = viewer;   // debug
  visible = true;
  $('bodyContainer').hidden = false;
  $('body-exit').hidden = false;
  $('body-attr').hidden = false;
  $('body-attr').textContent = creditLine(name);
  viewer.useDefaultRenderLoop = true;
  viewer.resize();
}

function hide() {
  if (!visible) return;
  visible = false;
  $('bodyContainer').hidden = true;
  $('body-exit').hidden = true;
  $('body-attr').hidden = true;
  if (viewer) viewer.useDefaultRenderLoop = false;
  const cb = onExitCb; onExitCb = null;
  if (cb) cb();
}

export function initBodyGlobes() {
  $('body-exit').addEventListener('click', hide);
  // Esc is handled by main.js's dispatcher (via systemView.stepBack → this hide).
  return { show, hide, get visible() { return visible; } };
}
