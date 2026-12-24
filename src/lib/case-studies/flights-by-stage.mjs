// "The same 40 flights, two ways" on /work/bags-at-risk: 40 synthetic departures, with the bags of each one by
// stage of work, the bags at risk of missing the flight and the bags whose place is unknown. The component
// (src/components/FlightsByStage.astro) draws both views, and public/js/flights-by-stage.js switches between
// them. Every flight and every count comes from here, so the page, the component and the tests agree.

/** The stages a departing bag passes through, in order. */
export const STAGES = [
  { id: 'checkin', name: 'Check-in' },
  { id: 'bhs', name: 'Baggage handling system' },
  { id: 'makeup', name: 'Make-up' },
  { id: 'loading', name: 'Loading' },
];

const COUNT = 40;
const FIRST = { number: 301, minutes: 14 * 60 + 35 }; // ZZ 301 leaves at 14:35, as in the loader prototype
const EVERY = 5; // minutes between departures

// The share of a flight's bags at each stage, in per cent: the sooner it leaves, the further along they are.
const PROGRESS = [[5, 10, 35, 50], [10, 20, 45, 25], [30, 35, 30, 5], [60, 30, 10, 0]];

// The flights with something to look at: bags at risk and bags unknown, by stage. Every other flight has none.
const EXCEPTIONS = {
  305: { risk: { loading: 3 } },
  309: { risk: { makeup: 6 } },
  313: { unknown: { makeup: 4 } },
  317: { risk: { makeup: 5 } },
  323: { risk: { makeup: 3 }, unknown: { bhs: 2 } },
  327: { risk: { bhs: 4 } },
  331: { risk: { bhs: 3 } },
  339: { risk: { bhs: 1 } },
  345: { risk: { checkin: 1 } },
  351: { unknown: { bhs: 3 } },
};

const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const sum = (list) => list.reduce((n, x) => n + x, 0);
const byStage = (counts = {}) => Object.fromEntries(STAGES.map((s) => [s.id, counts[s.id] ?? 0]));

/** The 40 flights in departure order. Bags are split by stage; at risk and unknown are parts of those bags. */
export function buildFlights() {
  return Array.from({ length: COUNT }, (_, i) => {
    const number = FIRST.number + 2 * i;
    const total = 160 + ((i * 47) % 140);
    const shares = PROGRESS[Math.floor(i / (COUNT / PROGRESS.length))];
    const split = shares.map((p) => Math.floor((total * p) / 100));
    split[shares.indexOf(Math.max(...shares))] += total - sum(split);
    const e = EXCEPTIONS[number] ?? {};
    return {
      flight: `ZZ ${number}`,
      departs: clock(FIRST.minutes + EVERY * i),
      total,
      bags: Object.fromEntries(STAGES.map((s, k) => [s.id, split[k]])),
      risk: byStage(e.risk),
      unknown: byStage(e.unknown),
    };
  });
}

export const riskOf = (f) => sum(Object.values(f.risk));
export const unknownOf = (f) => sum(Object.values(f.unknown));
/** A flight that needs nobody: nothing at risk, and nothing unknown. */
export const isClear = (f) => riskOf(f) === 0 && unknownOf(f) === 0;

/** The same flights grouped by stage: the bags at risk and unknown there, and the flights they are on, soonest first. */
export function groupByStage(flights) {
  return STAGES.map((s) => ({
    ...s,
    bags: sum(flights.map((f) => f.bags[s.id])),
    risk: sum(flights.map((f) => f.risk[s.id])),
    unknown: sum(flights.map((f) => f.unknown[s.id])),
    flights: flights.filter((f) => f.risk[s.id] || f.unknown[s.id])
      .map((f) => ({ flight: f.flight, departs: f.departs, risk: f.risk[s.id], unknown: f.unknown[s.id] })),
  }));
}

/** The totals both views share, and the line each view shows. */
export function summary(flights) {
  const stages = groupByStage(flights);
  const risk = sum(flights.map(riskOf));
  const unknown = sum(flights.map(unknownOf));
  const clear = flights.filter(isClear).length;
  const worst = stages.reduce((a, b) => (b.risk > a.risk ? b : a));
  return {
    flights: flights.length,
    bags: sum(flights.map((f) => f.total)),
    risk,
    unknown,
    clear,
    worst,
    stageLine: `By stage of work: start at ${worst.name.toLowerCase()}, with ${worst.risk} of the ${risk} bags at risk.`,
    listLine: `As a list: ${flights.length} rows, and ${clear} of them need nobody.`,
  };
}

/** Throws if the flights break a rule the explainer relies on; returns true otherwise. */
export function checkFlights(flights) {
  if (new Set(flights.map((f) => f.flight)).size !== flights.length) throw new Error('each flight appears once');
  for (const f of flights) {
    if (!/^ZZ \d{3}$/.test(f.flight)) throw new Error(`${f.flight}: flights use the synthetic code ZZ`);
    if (sum(Object.values(f.bags)) !== f.total) throw new Error(`${f.flight}: its stages add up to its bags`);
    for (const s of STAGES) {
      if (f.risk[s.id] + f.unknown[s.id] > f.bags[s.id]) throw new Error(`${f.flight}: more bags flagged than there are at ${s.name}`);
    }
  }
  const stages = groupByStage(flights);
  if (sum(stages.map((s) => s.risk)) !== sum(flights.map(riskOf))) throw new Error('both views count the same bags at risk');
  if (sum(stages.map((s) => s.unknown)) !== sum(flights.map(unknownOf))) throw new Error('both views count the same unknown bags');
  return true;
}
