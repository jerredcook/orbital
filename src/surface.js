// surface.js — landing sites pinned on the body globes.
//
// When you descend to a surface (bodyglobe.js; the Moon via moon.js), these mark
// where things have touched down, at their real
// coordinates: crewed missions in gold, rovers in orange, landers in cyan.  The
// markers depth-test against the globe, so far-side sites hide as you rotate.

import {
  Cartesian3, Color, Cartesian2, LabelStyle, VerticalOrigin, NearFarScalar,
} from 'cesium';

const KIND_COLOR = {
  crewed: '#FFD166',   // human landings
  rover: '#FF8C5A',    // mobile robots
  lander: '#6FE0FF',   // stationary landers / sample return / impactors
  place: '#E8EFF8',    // a named feature worth flying down to
};

// [name, latitude °, east longitude °, kind].
export const SURFACE = {
  Mars: [
    ['Viking 1', 22.48, 312.05, 'lander'], ['Viking 2', 47.97, 134.26, 'lander'],
    ['Pathfinder', 19.10, 326.75, 'lander'], ['Spirit', -14.57, 175.48, 'rover'],
    ['Opportunity', -1.95, 354.47, 'rover'], ['Phoenix', 68.22, 234.30, 'lander'],
    ['Curiosity', -4.59, 137.44, 'rover'], ['InSight', 4.50, 135.62, 'lander'],
    ['Perseverance', 18.44, 77.45, 'rover'], ['Zhurong', 25.07, 109.93, 'rover'],
  ],
  Moon: [
    ['Apollo 11', 0.67, 23.47, 'crewed'], ['Apollo 12', -3.01, -23.42, 'crewed'],
    ['Apollo 14', -3.65, -17.47, 'crewed'], ['Apollo 15', 26.13, 3.63, 'crewed'],
    ['Apollo 16', -8.97, 15.50, 'crewed'], ['Apollo 17', 20.19, 30.77, 'crewed'],
    ['Luna 2', 29.10, 0.0, 'lander'], ['Surveyor 1', -2.47, -43.34, 'lander'],
    ['Lunokhod 1', 38.24, -35.00, 'rover'], ['Chang’e 3', 44.12, -19.51, 'lander'],
    ['Chang’e 4', -45.45, 177.60, 'lander'], ['Chang’e 5', 43.06, -51.92, 'lander'],
    ['Chandrayaan-3', -69.37, 32.32, 'lander'],
  ],
  Venus: [
    ['Venera 9', 31.01, 291.64, 'lander'], ['Venera 13', -7.50, 303.00, 'lander'],
    ['Venera 14', -13.25, 310.19, 'lander'],
  ],
  Titan: [['Huygens', -10.57, 167.66, 'lander']],   // 192.34° W
};

// The places a world is known for, for the globes in bodyglobe.js: [name, latitude °,
// east longitude °, 'place'].  Planetary gazetteers give most of these in west
// longitude; they are converted here (east = 360 − west).
const W = (west) => 360 - west;
export const PLACES = {
  Mercury: [['Caloris Basin', 31.65, W(198.02), 'place']],
  Venus: [['Maxwell Montes', 65.2, 3.3, 'place'], ['Alpha Regio', -25.5, 0.3, 'place'], ['Aphrodite Terra', -5.8, 104.8, 'place']],
  Mars: [['Olympus Mons', 18.65, 226.2, 'place'], ['Valles Marineris', -13.9, 300.8, 'place'], ['Hellas Basin', -42.4, 70.5, 'place']],
  Ceres: [['Occator Crater', 19.82, 239.33, 'place'], ['Ahuna Mons', -10.48, 316.2, 'place']],
  Pluto: [['Sputnik Planitia', 20, 178, 'place'], ['Wright Mons', -21.4, 173.2, 'place']],
  Charon: [['Mordor Macula', 80, 0, 'place']],
  Io: [['Pele', -18.7, W(255.3), 'place'], ['Loki Patera', 13, W(308.8), 'place'], ['Prometheus', -1.52, W(153.94), 'place']],
  Europa: [['Pwyll Crater', -25.25, W(271.44), 'place'], ['Conamara Chaos', 9.7, W(272.7), 'place']],
  Ganymede: [['Galileo Regio', 47, W(129.6), 'place'], ['Tros Crater', 11.1, W(27.3), 'place']],
  Callisto: [['Valhalla', 14.7, W(56), 'place'], ['Asgard', 32.2, W(139.9), 'place']],
  Mimas: [['Herschel Crater', -1.4, W(111.8), 'place']],
  Enceladus: [['Tiger stripes', -80, W(300), 'place']],
  Tethys: [['Odysseus Crater', 32.8, W(128.9), 'place'], ['Ithaca Chasma', -14, W(6), 'place']],
  Rhea: [['Inktomi Crater', -14.1, W(112.1), 'place']],
  Titan: [['Kraken Mare', 68, W(310), 'place'], ['Ligeia Mare', 79, W(248), 'place'], ['Xanadu', -15, W(100), 'place']],
  Iapetus: [['Cassini Regio', 0, W(92.5), 'place']],
};

/** Everything marked on a world's globe: where things landed, then the places to see. */
export const marksFor = (name) => [...(SURFACE[name] || []), ...(PLACES[name] || [])];

export function addSurfaceMarkers(viewer, ellipsoid, sites) {
  if (!sites || !sites.length) return;
  const R = ellipsoid.maximumRadius;
  const h = R * 0.004;
  const markers = [];
  for (const [name, lat, lon, kind] of sites) {
    const color = Color.fromCssColorString(KIND_COLOR[kind] || KIND_COLOR.lander);
    const position = Cartesian3.fromDegrees(lon, lat, h, ellipsoid);
    const entity = viewer.entities.add({
      name,
      position,
      point: {
        pixelSize: kind === 'place' ? 5 : 7, color,
        outlineColor: Color.BLACK.withAlpha(0.6), outlineWidth: 1,
        // Draw on top of the globe (which otherwise depth-occludes surface
        // markers); far-side ones are hidden by the horizon cull below.  Use a
        // large finite distance — Cesium quietly drops Infinity here.
        disableDepthTestDistance: 1e15,
      },
      label: {
        text: name,
        font: '500 12px Inter, system-ui, sans-serif',
        fillColor: color, style: LabelStyle.FILL_AND_OUTLINE,
        outlineColor: Color.fromCssColorString('#05070C').withAlpha(0.9), outlineWidth: 2.5,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -8),
        disableDepthTestDistance: 1e15,
        translucencyByDistance: new NearFarScalar(R * 0.5, 1.0, R * 4, 0.0),
      },
    });
    markers.push({ entity, dir: Cartesian3.normalize(position, new Cartesian3()) });
  }

  // Horizon cull: a surface point is visible when the angle from the sub-camera
  // point is within the horizon, i.e. dot(point̂, camerâ) > R / |camera|.  Hides
  // far-side sites (and their always-on-top labels) as you rotate the globe.
  const camDir = new Cartesian3();
  viewer.scene.preRender.addEventListener(() => {
    const cam = viewer.camera.positionWC;
    const limb = R / Cartesian3.magnitude(cam);
    Cartesian3.normalize(cam, camDir);
    for (const m of markers) m.entity.show = Cartesian3.dot(m.dir, camDir) > limb;
  });
}
