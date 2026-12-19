// "Same title, different work" on /work/baggage-discovery: six synthetic people, grouped two ways.
// The component (src/components/SameTitleSorter.astro) draws them grouped by the work they do, which needs no
// script; public/js/same-title.js moves the same cards into groups by job title and back. The people, the
// groups and every count the explainer states come from here, so the page, the component and the tests agree.

/** The three kinds of work a bag passes through, each with the first thing its people need to see. */
export const WORK = [
  { id: 'departures', name: 'Departures', first: 'Each flight’s ULDs: needed, built, missing' },
  { id: 'arrivals', name: 'Arrivals', first: 'What each inbound flight carries, and where it goes next' },
  { id: 'transfers', name: 'Transfers', first: 'Transfer bags at risk of missing their flight, by minutes left' },
];

/** Two job titles, and how a group of each is named. */
export const TITLES = [
  { id: 'coordinator', name: 'Coordinator', group: 'Coordinators' },
  { id: 'team-leader', name: 'Team leader', group: 'Team leaders' },
];

/** Six synthetic people: each job title once in each kind of work. */
export const PEOPLE = [
  { id: 'p1', title: 'coordinator', work: 'departures', shift: 'Makes sure every departing flight has the ULDs it needs, on time.' },
  { id: 'p2', title: 'team-leader', work: 'departures', shift: 'Runs the crew building ULDs in the make-up area.' },
  { id: 'p3', title: 'coordinator', work: 'arrivals', shift: 'Plans how each inbound flight is unloaded, and where its ULDs go.' },
  { id: 'p4', title: 'team-leader', work: 'arrivals', shift: 'Runs the crew unloading aircraft and feeding the reclaim belts.' },
  { id: 'p5', title: 'coordinator', work: 'transfers', shift: 'Watches transfer bags whose connections are close to the MCT.' },
  { id: 'p6', title: 'team-leader', work: 'transfers', shift: 'Runs the crew that takes transfer bags to make-up for their next flight.' },
];

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (n) => NUMBER_WORDS[n] ?? String(n);

/** The kind of work and the job title a person has, by id. */
export const workOf = (id) => WORK.find((w) => w.id === id);
export const titleOf = (id) => TITLES.find((t) => t.id === id);

/**
 * The people grouped by 'title' or by 'work', in the order of TITLES or WORK, leaving out empty groups.
 * Each group lists its members and the different first things they need to see.
 */
export function groupPeople(people, by) {
  const keys = by === 'title' ? TITLES : by === 'work' ? WORK : null;
  if (!keys) throw new Error(`group by title or work, not ${by}`);
  return keys
    .map((k) => {
      const members = people.filter((p) => p[by] === k.id);
      const needs = [...new Set(members.map((p) => workOf(p.work).first))];
      return { id: k.id, name: by === 'title' ? k.group : k.name, members, needs };
    })
    .filter((g) => g.members.length > 0);
}

/**
 * One persona per group. A grouping serves its people when every group shares one first need.
 * Returns the counts and the line the explainer shows for that grouping.
 */
export function personas(people, by) {
  const groups = groupPeople(people, by);
  const needs = [...new Set(groups.map((g) => g.needs.length))];
  const each = needs.length === 1 ? needs[0] : null;
  const how = by === 'title' ? 'By job title' : 'By the work they do';
  const tail = each === 1
    ? 'and each has one thing to see first.'
    : `and each needs ${each === null ? 'several' : inWords(each)} different things first.`;
  return { personas: groups.length, needsEach: each, line: `${how}: ${groups.length} personas, ${tail}` };
}

/** Throws if the people break a rule the explainer relies on; returns true otherwise. */
export function checkPeople(people) {
  const ids = new Set(people.map((p) => p.id));
  if (ids.size !== people.length) throw new Error('each person needs their own id');
  for (const p of people) {
    if (!titleOf(p.title)) throw new Error(`${p.id}: unknown job title ${p.title}`);
    if (!workOf(p.work)) throw new Error(`${p.id}: unknown kind of work ${p.work}`);
    if (!p.shift || !/\.$/.test(p.shift)) throw new Error(`${p.id}: describe the shift in one sentence`);
  }
  for (const t of TITLES) {
    for (const w of WORK) {
      const n = people.filter((p) => p.title === t.id && p.work === w.id).length;
      if (n !== 1) throw new Error(`each job title appears once in each kind of work: ${t.name} in ${w.name} appears ${n} times`);
    }
  }
  return true;
}
