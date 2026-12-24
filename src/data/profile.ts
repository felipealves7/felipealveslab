// Felipe's career as data: the moves on the Work page's career strip, and the timeline of milestones.
// Work lists the milestones its cases do not tell under "Other milestones"; About shows the whole timeline,
// with a link to the case that tells a milestone in full. The wording is the site's own.
// scripts/work.test.mjs and scripts/home-about.test.mjs check this file against the records.

/** A move to a new organisation, on the career strip at the top of the Work page. */
export interface Stage {
  /** The year the stage began. The last stage runs to now. */
  from: number;
  /** Where. Phones show the text up to its first comma. */
  place: string;
  /** The organisation as the Work cases name it, up to its first comma. Work groups its cases under it. */
  employer: string;
}

/** The career strip, oldest first. Each stage's width follows the years it lasted. */
export const CAREER: readonly Stage[] = [
  { from: 2016, place: 'CCEE, Brazil', employer: 'CCEE' },
  { from: 2022, place: 'Emirates / dnata, Dubai', employer: 'Emirates / dnata' },
  { from: 2026, place: 'Group Finance', employer: 'Emirates Group Finance' },
];

/** A stage's years in words: "2016–22", or "2026–now" for the last. */
export function stageYears(stage: Stage): string {
  const i = CAREER.indexOf(stage);
  const next = CAREER[i + 1];
  return next ? `${stage.from}–${String(next.from).slice(2)}` : `${stage.from}–now`;
}

/** A milestone on the timeline. */
export interface Milestone {
  /** "2016", "2017–19" or "2026–now". */
  years: string;
  /** The milestone in one sentence. */
  title: string;
  /** One more line of detail. */
  detail: string;
  /** The Work case that tells this part in full: its record's slug in src/data/records.ts. */
  case?: string;
  /** The words of the link to that case on About, such as "The baggage case". */
  caseLink?: string;
  /** The short line under Work's "Other milestones". Left out where Work shows the milestone another way:
   *  as a case, or as a move on the career strip. */
  short?: string;
}

/** The timeline, newest first. */
export const TIMELINE: readonly Milestone[] = [
  {
    years: '2026–now',
    title: 'Finance Data Analytics Specialist, Emirates Group Finance.',
    detail: 'I co-own a cash-flow forecasting product with Data Science and improve its business rules.',
    case: 'finance-forecasting',
    caseLink: 'The forecasting case',
  },
  {
    years: '2025',
    title: 'Started leading through mentoring and delivery.',
    detail: 'Mentored junior Product Owners and led the team’s Scrum meetings.',
    short: 'Mentoring Product Owners, leading Scrum',
  },
  {
    years: '2025',
    title: 'Gave coordinators a view of 40 flights by where the problem is.',
    detail: 'A home screen the business approved, and rules that flag connecting bags at risk.',
    case: 'bags-at-risk',
    caseLink: 'The bags-at-risk case',
  },
  {
    years: '2025',
    title: 'Accounted for every bag of a departing flight on one screen.',
    detail: 'Specified Departure Flight Status, then saw it built and demoed.',
    case: 'flight-status',
    caseLink: 'The flight status case',
  },
  {
    years: '2024–25',
    title: 'Designed how a flight’s ULDs are planned before they arrive.',
    detail: 'Signed off with Load Control and operations, then built and demoed.',
    case: 'uld-planning',
    caseLink: 'The ULD planning case',
  },
  {
    years: '2023–26',
    title: 'Took a baggage-system rebuild from discovery to first release.',
    detail: 'Discovery, a five-year roadmap, then the product work with engineers, designers and architects.',
    case: 'aviation-platform',
    caseLink: 'The baggage case',
  },
  {
    years: '2023',
    title: 'Spent six weeks on the airside floor before writing a requirement.',
    detail: 'With a designer: 116 people interviewed, and the work mapped into the first scope.',
    case: 'baggage-discovery',
    caseLink: 'The discovery case',
  },
  {
    years: '2022',
    title: 'Changed industry, country and kind of job at once.',
    detail: 'Technical Product Owner at Emirates / dnata in Dubai.',
  },
  {
    years: '2021–22',
    title: 'Led delivery of an integrated market-risk framework.',
    detail: 'With Internal Audit and Market Security, at CCEE.',
    case: 'risk-analysis',
    caseLink: 'The risk case',
  },
  {
    years: '2020',
    title: 'Started working on risk, long before any dashboard.',
    detail: 'Business Analyst between audit, market security and technical teams.',
    short: 'Business Analyst: risk, before any dashboard',
  },
  {
    years: '2019',
    title: 'Shifted from systems to market rules.',
    detail: 'Energy Market Analyst: regulation into pricing and settlement formulas.',
    short: 'Energy Market Analyst: rules into pricing',
  },
  {
    years: '2017–19',
    title: 'Moved from writing queries to designing systems.',
    detail: 'Requirements, process and data-flow diagrams, data models.',
    short: 'From queries to system design',
  },
  {
    years: '2016',
    title: 'Started by turning business rules into data.',
    detail: 'Oracle, SQL/PLSQL and data loads in Brazil’s regulated electricity market.',
    short: 'Business rules into data: Oracle, SQL/PLSQL, ETL',
  },
];

/** Work's "Other milestones": the milestones with a short line, oldest first. */
export const otherMilestones = (): Milestone[] => TIMELINE.filter((m) => m.short).reverse();
