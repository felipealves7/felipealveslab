// "The same 40 flights, two ways" on /work/bags-at-risk: 40 synthetic departures at one moment, each with its stage
// of handling and, for some, one thing that is late. The component (src/components/FlightsByStage.astro) draws both
// views, and public/js/flights-by-stage.js switches between them. The three connecting bags of the worked example on
// the same page are here too. Every flight and every count comes from here, so the page, the component and the tests
// agree.

/** The stages of handling a departure, in order. */
export const STAGES = [
  { id: 'planning', name: 'Planning', about: 'What the flight needs, and its ULD slots' },
  { id: 'execution', name: 'Execution', about: 'Bags loaded into ULDs' },
  { id: 'closeout', name: 'Close-out', about: 'ULDs closed and sent to the aircraft' },
  { id: 'departed', name: 'After departure', about: 'What was left behind' },
];

/** How a flight is doing, from fine to urgent. */
export const STATUSES = ['On track', 'Attention', 'Critical'];

export const NOW = '13:50';
const COUNT = 40;
const FIRST = { number: 269, minutes: 13 * 60 + 15 }; // so that ZZ 301 leaves at 14:35, as in the loader prototype
const EVERY = 5; // minutes between departures
// Where the stages change, in minutes before departure. They are set for this example only.
const PLANNING_ENDS = 120;
const EXECUTION_ENDS = 30;

// The flights with something late, and how far along it is. Every other flight is on track.
const LATE = {
  273: { status: 'Attention', why: '4 bags left behind' },
  285: { status: 'Critical', why: '2 ULDs not closed' },
  291: { status: 'Attention', why: '1 ULD not closed' },
  295: { status: 'Critical', why: '18 bags at the carousel, not loaded' },
  299: { status: 'Critical', why: '1 bag to take off, still loaded' },
  305: { status: 'Attention', why: '9 bags at the carousel, not loaded' },
  311: { status: 'Attention', why: '2 ULDs not registered' },
  317: { status: 'Attention', why: '1 ULD not registered' },
  333: { status: 'Attention', why: 'No ULD requirement yet' },
  341: { status: 'Attention', why: 'No ULD requirement yet' },
};

const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The stage of a flight, from the minutes left before it departs. */
export function stageAt(departs, now = NOW) {
  const left = minutesOf(departs) - minutesOf(now);
  if (left < 0) return 'departed';
  if (left < EXECUTION_ENDS) return 'closeout';
  return left < PLANNING_ENDS ? 'execution' : 'planning';
}

/** The 40 flights in departure order. */
export function buildFlights() {
  return Array.from({ length: COUNT }, (_, i) => {
    const number = FIRST.number + 2 * i;
    const departs = clock(FIRST.minutes + EVERY * i);
    return { flight: `ZZ ${number}`, departs, stage: stageAt(departs), ...(LATE[number] ?? { status: 'On track', why: '' }) };
  });
}

export const isLate = (f) => f.status !== 'On track';
const urgency = (f) => STATUSES.indexOf(f.status);

/** The same flights grouped by stage: how many are on track, and the late ones, most urgent first, then soonest. */
export function groupByStage(flights) {
  return STAGES.map((s) => {
    const here = flights.filter((f) => f.stage === s.id);
    const late = here.filter(isLate).sort((a, b) => urgency(b) - urgency(a) || a.departs.localeCompare(b.departs));
    return { ...s, flights: here.length, onTrack: here.length - late.length, critical: late.filter((f) => f.status === 'Critical').length, late };
  });
}

/** The totals both views share, and the line each view shows. */
export function summary(flights) {
  const late = flights.filter(isLate).length;
  const worst = groupByStage(flights).reduce((a, b) => (b.critical > a.critical ? b : a));
  return {
    flights: flights.length,
    late,
    onTrack: flights.length - late,
    worst,
    stageLine: `By stage: start at ${worst.name.toLowerCase()}, where ${worst.late.length} flights have something late and ${worst.critical} are critical.`,
    listLine: `As a list: ${flights.length} rows, and ${flights.length - late} of them need nobody.`,
  };
}

/** Throws if the flights break a rule the explainer relies on; returns true otherwise. */
export function checkFlights(flights) {
  if (new Set(flights.map((f) => f.flight)).size !== flights.length) throw new Error('each flight appears once');
  for (const f of flights) {
    if (!/^ZZ \d{3}$/.test(f.flight)) throw new Error(`${f.flight}: flights use the synthetic code ZZ`);
    if (f.stage !== stageAt(f.departs)) throw new Error(`${f.flight}: its stage follows from its departure`);
    if (!STATUSES.includes(f.status)) throw new Error(`${f.flight}: unknown status ${f.status}`);
    if (isLate(f) !== Boolean(f.why)) throw new Error(`${f.flight}: a late flight says why, and only a late one`);
  }
  const stages = groupByStage(flights);
  if (stages.some((s) => s.flights === 0)) throw new Error('every stage has flights');
  if (stages.reduce((n, s) => n + s.late.length, 0) !== flights.filter(isLate).length) throw new Error('both views show the same late flights');
  return true;
}

/** The worked example: three connecting bags, with times in minutes. The usual times are synthetic. */
export const TRAVEL = { usual: 45, short: 25 };
const CLOSE = 10; // a margin under this many minutes is at risk
export const BAGS = [
  { name: 'Bag A', connection: 80 },
  { name: 'Bag B', connection: 50 },
  { name: 'Bag C', connection: 35 },
].map((b) => {
  const margin = b.connection - TRAVEL.usual;
  return { ...b, margin, short: b.connection - TRAVEL.short, flag: margin < 0 ? 'Critical' : margin < CLOSE ? 'At risk' : 'On time' };
});
