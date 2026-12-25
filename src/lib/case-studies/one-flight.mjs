// The bags of one synthetic flight, from the moment each is handed over to the scan that lets it on board. The
// picture on /work/aviation-platform (src/lib/pictures/permission.mjs) draws one line per bag. The flight is the one
// of the loader prototype on the same page, and the bag that is refused is the prototype's offloaded one.
import { makeRng } from '../artifacts/prng.mjs';

export const FLIGHT = { number: 'ZZ 301', departs: '14:35' };
export const BAG_COUNT = 180;
/** Its passenger isn't flying, so the scan says no. */
export const REFUSED = 'ZZ 214851';

// Minutes before departure. Set for this example only.
const DESK = { opens: 205, closes: 92 };
const LANDINGS = [172, 138, 112];
const LAST_LOADED = 50;

/**
 * Every bag with four times, in minutes before departure: handed over (at a check-in desk, or off the flight it
 * connects from), into the baggage system, out at the carousel, and scanned by a loader.
 */
export function buildFlight({ seed = 301, bags = BAG_COUNT } = {}) {
  const rng = makeRng(seed);
  const list = Array.from({ length: bags }, (_, i) => {
    const connecting = rng.chance(0.42);
    // Two draws averaged: most people check in around the middle of the window.
    const middle = (rng.next() + rng.next()) / 2;
    const handed = connecting ? rng.pick(LANDINGS) - rng.int(0, 9) : Math.round(DESK.opens - middle * (DESK.opens - DESK.closes));
    const entered = handed - (connecting ? rng.int(8, 18) : rng.int(3, 7));
    const out = Math.max(entered - rng.int(12, 26), LAST_LOADED + 8);
    const scanned = Math.max(out - rng.int(4, 20), LAST_LOADED);
    return { tag: `ZZ ${214700 + i}`, connecting, handed, entered, out, scanned, loaded: true };
  });
  const refused = list.find((b) => b.tag === REFUSED);
  Object.assign(refused, { connecting: false, handed: 146, entered: 139, out: 121, scanned: 108, loaded: false });
  return list;
}

/** Throws if the bags break a rule the picture relies on; returns true otherwise. */
export function checkFlight(bags) {
  if (new Set(bags.map((b) => b.tag)).size !== bags.length) throw new Error('each bag has its own tag');
  for (const b of bags) {
    if (!/^ZZ \d{6}$/.test(b.tag)) throw new Error(`${b.tag}: tags use the synthetic code ZZ`);
    if (!(b.handed > b.entered && b.entered > b.out && b.out > b.scanned && b.scanned > 0)) throw new Error(`${b.tag}: its events are in order, before departure`);
  }
  if (bags.filter((b) => !b.loaded).length !== 1) throw new Error('one bag is refused');
  return true;
}
