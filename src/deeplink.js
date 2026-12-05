// deeplink.js — mirror the current view into the URL hash so any view is
// shareable, and read it back on load.  Writes are one-way and use
// replaceState (the address bar tracks the view without spamming Back), and
// the hash is parsed once at startup; we never listen for hashchange, so there
// is no write→read feedback loop to guard against.
//
//   (none)        plain Earth view
//   #sat=25544    track an Earth satellite (by NORAD id)
//   #system       the solar-system overview
//   #body=Jupiter a planet or the Sun
//   #moon=Europa  a natural satellite in the system view
//   #probe=Juno   a robotic spacecraft in the system view
//   #luna         the Moon globe
//   #galaxy       the stars beyond the solar system (#galaxy=pleiades flies to a stop)
//   #jwst         a showpiece craft, up close (also #voyager1, #soho, …)
//   #group=starlink  the Earth view focused on a group (constellation / operator)
//   #timeline     the launch timeline, playing 1957 → today
//   #tour         start the guided tour (read-only; the tour never owns the hash)
//   #guide        the full guide overlay (read-only; never written during use)

export function writeHash(state) {
  let h = '';
  if (state) {
    if (state.sat != null) h = `sat=${state.sat}`;
    else if (state.body) h = `body=${encodeURIComponent(state.body)}`;
    else if (state.moon) h = `moon=${encodeURIComponent(state.moon)}`;
    else if (state.probe) h = `probe=${encodeURIComponent(state.probe)}`;
    else if (state.luna) h = 'luna';
    else if (state.galaxy) h = state.galaxy === true ? 'galaxy' : `galaxy=${encodeURIComponent(state.galaxy)}`;
    else if (state.show) h = state.show;
    else if (state.system) h = 'system';
    else if (state.group) h = `group=${encodeURIComponent(state.group)}`;
    else if (state.timeline) h = 'timeline';
  }
  if (location.hash.replace(/^#/, '') === h) return;            // already there
  const target = h ? `#${h}` : `${location.pathname}${location.search}`;
  history.replaceState(null, '', target);
}

export function readHash() {
  const h = location.hash.replace(/^#/, '');
  if (!h) return null;
  if (h === 'luna') return { luna: true };
  if (h === 'system') return { system: true };
  if (h === 'galaxy') return { galaxy: true };
  if (h === 'guide') return { guide: true };   // the full guide overlay
  if (h === 'tour') return { tour: true };     // start the guided tour
  if (h === 'missions') return { missions: true };   // open the missions chapter
  if (h === 'catalog') return { catalog: true };     // open the catalog browser
  if (h === 'timeline') return { timeline: true };   // play the launch timeline
  const eq = h.indexOf('=');
  if (eq < 0) return { show: h };   // a bare word is a showpiece id (jwst, voyager1, soho…)
  const k = h.slice(0, eq);
  let v;
  try { v = decodeURIComponent(h.slice(eq + 1)); }
  catch { return null; }   // malformed %-encoding in a shared link — ignore, don't abort boot
  if (!v) return null;
  if (k === 'sat' || k === 'body' || k === 'moon' || k === 'probe' || k === 'group' || k === 'galaxy') return { [k]: v };
  return null;
}
