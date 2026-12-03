// The hand-built pages as records, for the cards on the home page, /work and /lab: the three Work
// cases and sinalvo. Lab experiments come from the content collection (src/content/lab/), and
// src/lib/records.mjs merges both into one list of cards. A new case is one more record here.
//
// Nothing here is invented. scripts/records.test.mjs checks every record against its page.

/** The fields the site files its work under: the label on every card. The Lab schema uses the same list. */
export const FIELDS = ['Finance', 'Aviation', 'Energy', 'Roads', 'Tenders'] as const;
export type Field = (typeof FIELDS)[number];

/** A headline figure: a number and what it measures, or words where there is no number. */
export interface Figure {
  value: string;
  /** What the number measures. A result in words may stand alone. */
  label?: string;
}

/** The record's main artifact, shown in a frame on its card. */
export interface Artifact {
  /** A still exported from the artifact, served from public/. Left out where the page draws the artifact itself. */
  still?: string;
  /** The still's alt text. */
  alt?: string;
  /** The line under the frame: what it shows, and that it is illustrative where it is. */
  label: string;
}

interface RecordBase {
  /** The page's file name, and the last part of its address. */
  slug: string;
  href: string;
  title: string;
  /** The page's own summary of the work. */
  summary: string;
  role: string;
  years: string;
  result: Figure;
  field: Field;
  artifact: Artifact;
}

/** A case from Felipe's work inside an organisation. Its title names no employer, because Lab pages show it. */
export interface WorkRecord extends RecordBase {
  world: 'work';
  kind: 'Case';
  organisation: string;
  /** The tools line on the card. */
  tools?: string;
  /** Lab pages in the same field. Relations are stored here only: a Lab page finds its cases from them. */
  related: string[];
}

/** A Lab piece built by hand rather than from the content collection. Its card shows the same facts as an experiment's. */
export interface LabRecord extends RecordBase {
  world: 'lab';
  kind: 'Venture';
  status: string;
  /** The day the page first went live, YYYY-MM-DD. The Lab lists its pieces newest first. */
  published: string;
  synthetic: boolean;
}

export type SiteRecord = WorkRecord | LabRecord;

/** The Work cases in the order the Work page lists them, newest first, then the Lab's hand-built pieces. */
export const RECORDS: readonly SiteRecord[] = [
  {
    slug: 'finance-forecasting',
    href: '/case-studies/finance-forecasting',
    world: 'work',
    kind: 'Case',
    title: 'Fixing a rule inside a cash-flow forecast',
    summary: 'The payroll forecast used the earliest payment date it had seen, so one early payment could pull it forward. I changed it to the date that recurs most often, and the product adopted it.',
    organisation: 'Emirates Group Finance',
    role: 'Finance Data Analytics Specialist',
    years: '2026–now',
    tools: 'Dataiku · Treasury',
    result: { value: 'Adopted', label: 'by the product' },
    field: 'Finance',
    related: ['ask-the-ledger'],
    artifact: { label: 'Made-up payroll, from the case’s illustration' },
  },
  {
    slug: 'aviation-platform',
    href: '/case-studies/aviation-platform',
    world: 'work',
    kind: 'Case',
    title: 'Rebuilding an airport baggage system, from discovery to first release',
    summary: 'I ran discovery, set the roadmap and led the product work with engineers, designers and architects to the first release, in an operation where 99.9% of bags reach their owner on time.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2024–25',
    result: { value: 'First release delivered · five-year roadmap' },
    field: 'Aviation',
    related: ['aviation-reliability', 'airport-data-contract'],
    artifact: {
      still: '/assets/case-studies/aviation/loader-load.webp',
      alt: 'Green screen with a tick: LOAD. Right flight, right class. Tag ZZ 214893, ZZ 301, Economy. Place it in AKE 41207 ZZ; 24 bags in this unit.',
      label: 'Figma prototype of a loader’s check. Illustrative screens: flights, tags and units are invented.',
    },
  },
  {
    slug: 'risk-analysis',
    href: '/case-studies/risk-analysis',
    world: 'work',
    kind: 'Case',
    title: 'Spotting risky traders in Brazil’s power market',
    summary: 'I led the delivery of a framework that watches each trader’s exposure, equity and leverage, from the rules to the data and the reports.',
    organisation: 'CCEE, Brazil’s power market',
    role: 'Business Analyst',
    years: '2021–22',
    tools: 'SQL + SAS',
    result: { value: '−32%', label: 'trading-agent leverage' },
    field: 'Energy',
    related: ['brazil-power-price-contract', 'brazil-lockdown-power-load'],
    artifact: { label: 'The case’s illustration: three warning lists combined into one score, on invented market participants.' },
  },
  {
    slug: 'sinalvo',
    href: '/case-studies/sinalvo',
    world: 'lab',
    kind: 'Venture',
    title: 'Testing a data product in a week, and deciding not to build it',
    summary: 'sinalvo was to be a daily alert of Brazil’s public energy tenders. A week of tests found a small market and a rival already selling the edge, so I stopped before spending money.',
    role: 'Product lead, directing AI agents',
    years: '2026',
    result: { value: '24,847', label: 'tender notices in the probe. A small market and a rival already selling the edge, so I stopped before spending money.' },
    field: 'Tenders',
    status: 'Stopped',
    published: '2026-11-22',
    synthetic: false,
    artifact: { label: '1 week · 8 checks · stopped before build' },
  },
];
