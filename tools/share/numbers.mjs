// numbers.mjs — the counts the share pages quote.  They come from what the build publishes, never from
// memory: how many objects are in each of the four satellite lists, how many stars are in the star view
// and how many telescope pictures.  With a count missing, a page says the same thing without the number.

const say = (n) => n.toLocaleString('en-US');

/** "17,000" from 16,904 (to the thousand); "2,900" from 2,861 (to the hundred). */
export const nearest = (n, to) => say(Math.round(n / to) * to);

/** "32,000+" from 32,690: a count rounded down to the thousand.  '' when the count is not known. */
export const plus = (n) => (n >= 1000 ? `${say(Math.floor(n / 1000) * 1000)}+` : '');

const total = ({ active = 0, inactive = 0, rocketBodies = 0, debris = 0 } = {}) => (
  active >= 1000 && inactive && rocketBodies && debris ? active + inactive + rocketBodies + debris : 0);

/**
 * What Orbital shows in orbit, counted from the four lists:
 * "all 32,000+ tracked objects at their current positions: about 17,000 working satellites, 2,900 dead ones,
 * 2,200 spent rocket bodies and 10,700 pieces of debris".  `counts`: { active, inactive, rocketBodies, debris }.
 */
export function inOrbit(counts = {}) {
  if (!total(counts)) return 'all of the tracked objects in orbit at their current positions';
  const { active, inactive, rocketBodies, debris } = counts;
  return `all ${plus(total(counts))} tracked objects at their current positions: about ${nearest(active, 1000)} working satellites, ${nearest(inactive, 100)} dead ones, ${nearest(rocketBodies, 100)} spent rocket bodies and ${nearest(debris, 100)} pieces of debris`;
}

/**
 * The facts any page may quote:
 *   objects    "32,000+", everything in the four lists ('' when one is missing)
 *   working    "17,000", the working satellites ('' when not known)
 *   showing    inOrbit(counts)
 *   stars      "415,000", the stars in the star view, rounded down to the thousand ('' when not known)
 *   pictures   221, the telescope pictures (0 when not known)
 */
export function siteFacts({ counts = {}, stars = 0, pictures = 0 } = {}) {
  return {
    objects: plus(total(counts)),
    working: counts.active >= 1000 ? nearest(counts.active, 1000) : '',
    showing: inOrbit(counts),
    stars: stars >= 1000 ? say(Math.floor(stars / 1000) * 1000) : '',
    pictures,
  };
}
