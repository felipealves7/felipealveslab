// "Twelve bags, four moments" on /work/flight-status: one synthetic departure whose bags are placed by what has
// been heard of each one. A bag is a list of events with times; its state at any moment is worked out from them, and
// every count, line and list on the page comes from that. The component (src/components/FlightBags.astro) draws it,
// and public/js/flight-bags.js switches the moment and the state shown.

export const FLIGHT = { number: 'ZZ 321', departs: '15:25' };

/** The moments shown, and the one the page starts on. */
export const MOMENTS = ['13:35', '14:05', '14:35', '15:05'];
export const START = 2;

/** The states of a bag that is not loaded, in the order it passes through them. */
export const WAITING = [
  { id: 'air', name: 'In the air', where: 'in the air' },
  { id: 'ground', name: 'On the ground', where: 'on the ground' },
  { id: 'system', name: 'In the baggage system', where: 'in the baggage system' },
  { id: 'carousel', name: 'At the carousel', where: 'at the carousel' },
];

/** When the inbound flights of the connecting bags land. */
export const INBOUND = { 'ZZ 118': '13:55', 'ZZ 142': '14:30' };

/** Each bag's events: into the baggage system, out at the carousel, loaded into a ULD, and taken off again. */
export const BAGS = [
  { tag: 'ZZ 215104', entered: '12:55', out: '13:25', loaded: '13:50', uld: 'AKE 41315 ZZ' },
  { tag: 'ZZ 215109', entered: '13:00', out: '13:30', loaded: '13:55', uld: 'AKE 41315 ZZ' },
  { tag: 'ZZ 215113', entered: '13:10', out: '13:45', loaded: '14:00', uld: 'AKE 41315 ZZ' },
  { tag: 'ZZ 215120', entered: '13:15', out: '13:50', loaded: '14:10', uld: 'AKE 41315 ZZ', cancelled: '14:25', off: '14:55' },
  { tag: 'ZZ 215126', entered: '13:25', out: '14:00', loaded: '14:20', uld: 'AKE 41315 ZZ' },
  { tag: 'ZZ 215131', entered: '13:30', out: '14:15', loaded: '14:30', uld: 'AKE 41315 ZZ' },
  { tag: 'ZZ 330417', from: 'ZZ 118', entered: '14:02', out: '14:25', loaded: '14:40', uld: 'AKE 41322 ZZ' },
  { tag: 'ZZ 330422', from: 'ZZ 118', entered: '14:10', out: '14:32', loaded: '14:45', uld: 'AKE 41322 ZZ' },
  { tag: 'ZZ 330428', from: 'ZZ 118', entered: '14:15', out: '14:40', loaded: '14:50', uld: 'AKE 41322 ZZ' },
  { tag: 'ZZ 330435', from: 'ZZ 118', entered: '14:20', out: '14:50', loaded: '15:10', uld: 'AKE 41322 ZZ' },
  { tag: 'ZZ 330561', from: 'ZZ 142', entered: '14:40', out: '15:00', loaded: '15:12', uld: 'AKE 41322 ZZ' },
  { tag: 'ZZ 330566', from: 'ZZ 142', entered: '14:48' },
];

const by = (time, now) => Boolean(time) && time <= now; // times are hh:mm on one day, so they compare as text

/** Where a bag is at a moment, from the last thing heard of it: its state, and that last event in words. */
export function placeAt(bag, now) {
  if (by(bag.off, now)) return { state: 'off', last: `Taken off, ${bag.off}` };
  if (by(bag.loaded, now)) {
    if (by(bag.cancelled, now)) return { state: 'loaded', mustComeOff: true, last: `Passenger not flying, ${bag.cancelled}. Take it off ${bag.uld}` };
    return { state: 'loaded', last: `Loaded into ${bag.uld}, ${bag.loaded}` };
  }
  if (by(bag.out, now)) return { state: 'carousel', last: `Out at the carousel, ${bag.out}` };
  if (by(bag.entered, now)) return { state: 'system', last: `Into the baggage system, ${bag.entered}` };
  if (by(INBOUND[bag.from], now)) return { state: 'ground', last: `${bag.from} landed, ${INBOUND[bag.from]}` };
  return { state: 'air', last: `${bag.from} lands at ${INBOUND[bag.from]}` };
}

/** The counts at a moment. Checked in is every bag still on the flight; not loaded is what is left of it. */
export function countAt(bags, now) {
  const places = bags.map((b) => placeAt(b, now));
  const n = (state) => places.filter((p) => p.state === state).length;
  const checkedIn = places.length - n('off');
  const loaded = n('loaded');
  return {
    now,
    checkedIn,
    loaded,
    notLoaded: checkedIn - loaded,
    ...Object.fromEntries(WAITING.map((s) => [s.id, n(s.id)])),
    mustComeOff: places.filter((p) => p.mustComeOff).length,
  };
}

const list = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** The counts of a moment in words. */
export function lineAt(c) {
  const where = WAITING.filter((s) => c[s.id]).map((s) => `${c[s.id]} ${s.where}`);
  const alert = c.mustComeOff ? ` ${c.mustComeOff} loaded bag has to come off.` : '';
  return `At ${c.now}, ${c.loaded} of ${c.checkedIn} bags are loaded. Still to come: ${list(where)}.${alert}`;
}

/** The rows of the table: one count at the four moments. */
export function rowsFor(bags) {
  const counts = MOMENTS.map((m) => countAt(bags, m));
  const row = (id, name, part = false) => ({ id, name, part, counts: counts.map((c) => c[id]) });
  return [
    row('checkedIn', 'Checked in'),
    row('loaded', 'Loaded'),
    row('notLoaded', 'Not loaded'),
    ...WAITING.map((s) => row(s.id, s.name, true)),
  ];
}

/** Throws if the bags break a rule the explainer relies on; returns true otherwise. */
export function checkBags(bags) {
  if (new Set(bags.map((b) => b.tag)).size !== bags.length) throw new Error('each bag has its own tag');
  for (const b of bags) {
    if (!/^ZZ \d{6}$/.test(b.tag)) throw new Error(`${b.tag}: tags use the synthetic code ZZ`);
    if (b.from && !INBOUND[b.from]) throw new Error(`${b.tag}: its inbound flight has a landing time`);
    if (!b.from && !(b.entered <= MOMENTS[0])) throw new Error(`${b.tag}: a bag checked in here is in the system by the first moment`);
    const times = [INBOUND[b.from], b.entered, b.out, b.loaded, b.cancelled, b.off].filter(Boolean);
    if (times.some((t, i) => i && t <= times[i - 1])) throw new Error(`${b.tag}: its events are in order`);
    if (times.at(-1) >= FLIGHT.departs) throw new Error(`${b.tag}: every event is before departure`);
  }
  for (const m of MOMENTS) {
    const c = countAt(bags, m);
    if (WAITING.reduce((n, s) => n + c[s.id], 0) !== c.notLoaded) throw new Error(`${m}: the four states add up to not loaded`);
  }
  return true;
}
