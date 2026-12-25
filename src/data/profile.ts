// Felipe's career as a timeline of milestones, for the About page. Each one links to the case that tells it in full,
// where there is one. scripts/home-about.test.mjs checks this file against the records.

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
  },
  {
    years: '2019',
    title: 'Shifted from systems to market rules.',
    detail: 'Energy Market Analyst: regulation into pricing and settlement formulas.',
  },
  {
    years: '2017–19',
    title: 'Moved from writing queries to designing systems.',
    detail: 'Requirements, process and data-flow diagrams, data models.',
  },
  {
    years: '2016',
    title: 'Started by turning business rules into data.',
    detail: 'Oracle, SQL/PLSQL and data loads in Brazil’s regulated electricity market.',
  },
];
