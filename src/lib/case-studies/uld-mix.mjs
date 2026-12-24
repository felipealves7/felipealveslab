// "Six ULDs, and the wrong six" on /work/uld-planning: one synthetic flight, its ULD requirement and the ULDs
// registered for it. The component (src/components/UldMixPlanner.astro) draws the starting state, which needs
// no script; public/js/uld-mix.js lets the reader move ULDs between the flight and the pool. The flight, the
// ULDs and every count come from here, so the page, the component, the script and the tests agree.

/** The flight, the one the loader prototype on /work/aviation-platform also uses. */
export const FLIGHT = { number: 'ZZ 301', departs: '14:35' };

/** The two classes of ULD this example uses, and how many of each the flight needs. */
export const CLASSES = [
  { id: 'economy', name: 'Economy', needed: 4 },
  { id: 'mixed', name: 'Mixed', needed: 2 },
];

/** Where each ULD stands at the start: a slot ("economy-1"), or "extra:<class>" when it is registered beyond the plan. */
export const START = [
  { id: 'AKE 41207 ZZ', at: 'economy-1' },
  { id: 'AKE 41212 ZZ', at: 'economy-2' },
  { id: 'AKE 41219 ZZ', at: 'economy-3' },
  { id: 'AKE 41226 ZZ', at: 'mixed-1' },
  { id: 'AKE 41233 ZZ', at: 'mixed-2' },
  { id: 'AKE 41240 ZZ', at: 'extra:mixed' },
];

/** One slot per ULD the flight needs, made from the requirement before any ULD arrives. */
export const slotsFor = (classes) =>
  classes.flatMap((c) => Array.from({ length: c.needed }, (_, i) => ({ id: `${c.id}-${i + 1}`, cls: c.id, name: `${c.name} ${i + 1}` })));

/** The class a place registers a ULD under, or null in the pool. */
export const classAt = (at) => (at === 'pool' ? null : at.startsWith('extra:') ? at.slice('extra:'.length) : at.replace(/-\d+$/, ''));

/** Needed, registered and the gap, class by class. Short and extra are never netted against each other. */
export function countMix(classes, units) {
  const rows = classes.map((c) => {
    const registered = units.filter((u) => classAt(u.at) === c.id).length;
    return { id: c.id, name: c.name, needed: c.needed, registered, short: Math.max(c.needed - registered, 0), extra: Math.max(registered - c.needed, 0) };
  });
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  return { rows, needed: sum('needed'), registered: sum('registered'), pool: units.filter((u) => u.at === 'pool').length };
}

/** The gap of one class in words: "1 short", "1 extra" or "matches". */
export const gapText = (r) => (r.short ? `${r.short} short` : r.extra ? `${r.extra} extra` : 'matches');

/** The line above the plan, for any state of the ULDs. */
export function mixLine(mix) {
  const gaps = mix.rows.filter((r) => r.short || r.extra).map((r) => `${r.name.toLowerCase()} is ${gapText(r)}`);
  const total = `${mix.registered} of ${mix.needed} ULDs registered`;
  if (!gaps.length) return `${total}, and the mix is right.`;
  return `${total}${mix.registered === mix.needed ? ', but the mix is wrong' : ''}: ${gaps.join(', ')}.`;
}

/** Throws if the starting state breaks a rule the explainer relies on; returns true otherwise. */
export function checkStart(classes, units) {
  const slots = new Set(slotsFor(classes).map((s) => s.id));
  if (new Set(units.map((u) => u.id)).size !== units.length) throw new Error('each ULD needs its own number');
  const taken = units.map((u) => u.at).filter((at) => slots.has(at));
  if (new Set(taken).size !== taken.length) throw new Error('a slot holds one ULD');
  for (const u of units) {
    if (!/^[A-Z]{3} \d{5} ZZ$/.test(u.id)) throw new Error(`${u.id}: a ULD number is a type, five digits and the synthetic owner ZZ`);
    if (u.at !== 'pool' && !slots.has(u.at) && !(u.at.startsWith('extra:') && classes.some((c) => c.id === classAt(u.at)))) throw new Error(`${u.id}: unknown place ${u.at}`);
  }
  const mix = countMix(classes, units);
  if (mix.registered !== mix.needed) throw new Error('the total matches at the start');
  if (mix.rows.every((r) => !r.short && !r.extra)) throw new Error('the mix is wrong at the start');
  return true;
}
