// The hand-built pages as records: the Work cases and sinalvo. The Lab experiments come from the content collection
// (src/content/lab/), and src/lib/records.mjs merges both into one list. A new case is one more record here. A case
// told in parts has one record for the whole (the hub) and one for each part, which names the hub as its parent.
// The home page adds what each piece was professionally and its skills in src/data/home.ts.
//
// Every value here comes from its page, and scripts/records.test.mjs checks each record against it.

/** The fields a Lab page is filed under, on the line above its title. The Lab schema uses the same list. */
export const FIELDS = ['Finance', 'Aviation', 'Energy', 'Roads', 'Tenders'] as const;
export type Field = (typeof FIELDS)[number];

/** A headline figure: a number and what it measures, or words where there is no number. */
export interface Figure {
  value: string;
  /** What the number measures. A result in words may stand alone. */
  label?: string;
}

interface RecordBase {
  /** The page's file name, and the last part of its address. */
  slug: string;
  href: string;
  title: string;
  role: string;
  years: string;
  result: Figure;
}

/** A case from Felipe's work inside an organisation. Its title names no employer, because Lab pages show it. */
export interface WorkRecord extends RecordBase {
  world: 'work';
  /** The work by its professional name, in a few words: the start of the sentence above the title. */
  subject: string;
  /** Where the work was done, as that sentence says it after "At". */
  organisation: string;
  /** For a part of a larger case: the slug of the case it belongs to (its hub). A part follows its hub here and shares
   *  its organisation; the hub's page lists its parts, and each part links back to it. */
  parent?: string;
}

/** A Lab piece built by hand rather than from the content collection. */
export interface LabRecord extends RecordBase {
  world: 'lab';
  /** The day the page first went live, YYYY-MM-DD. */
  published: string;
}

export type SiteRecord = WorkRecord | LabRecord;

/** The Work cases, newest first, then the Lab's hand-built pieces. */
export const RECORDS: readonly SiteRecord[] = [
  {
    slug: 'finance-forecasting',
    href: '/work/finance-forecasting',
    world: 'work',
    title: 'Pay people early once, and the forecast never forgets',
    subject: 'Group-wide cash forecast',
    organisation: 'Emirates Group Finance',
    role: 'Finance Data Analytics Specialist',
    years: '2026–now',
    result: { value: '4 gaps closed', label: 'between forecast and actual: opening against closing balances, book against bank, an outstation’s late invoices, payroll timing' },
  },
  {
    slug: 'aviation-platform',
    href: '/work/aviation-platform',
    world: 'work',
    title: 'Your suitcase needs permission to board',
    subject: 'Airport baggage system rebuild',
    organisation: 'Emirates and dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2023–26',
    result: { value: 'First release live · core reconciliation' },
  },
  {
    slug: 'baggage-discovery',
    href: '/work/baggage-discovery',
    world: 'work',
    parent: 'aviation-platform',
    title: 'It took 116 people to explain what happens to one suitcase',
    subject: 'Airside research',
    organisation: 'Emirates and dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2023',
    result: { value: '116 people', label: 'interviewed in six weeks, mapped into 16 processes, 38+ personas and 110+ flows' },
  },
  {
    slug: 'uld-planning',
    href: '/work/uld-planning',
    world: 'work',
    parent: 'aviation-platform',
    title: 'The flight had all six, and it was still one short',
    subject: 'ULD planning',
    organisation: 'Emirates and dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2024–25',
    result: { value: 'Built and demoed', label: 'in August 2025, after sign-off with Load Control and operations' },
  },
  {
    slug: 'bags-at-risk',
    href: '/work/bags-at-risk',
    world: 'work',
    parent: 'aviation-platform',
    title: 'Forty flights. Which one needs you now?',
    subject: 'Coordinators’ home screen',
    organisation: 'Emirates and dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2025',
    result: { value: 'Approved', label: 'by the business in July 2025, then demoed in September' },
  },
  {
    slug: 'flight-status',
    href: '/work/flight-status',
    world: 'work',
    parent: 'aviation-platform',
    title: 'This suitcase went in at 14:48 and never came out',
    subject: 'Departure flight status',
    organisation: 'Emirates and dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2025',
    result: { value: 'Built and demoed', label: 'in August 2025, brought forward so core reconciliation could be checked' },
  },
  {
    slug: 'risk-analysis',
    href: '/work/risk-analysis',
    world: 'work',
    title: 'The company to worry about can be on nobody’s list',
    subject: 'Trader risk monitoring',
    organisation: 'CCEE, Brazil’s power market',
    role: 'Business Analyst',
    years: '2021–22',
    result: { value: '−32%', label: 'trading-agent leverage against the previous 12-month average' },
  },
  {
    slug: 'sinalvo',
    href: '/case-studies/sinalvo',
    world: 'lab',
    title: 'I spent a week trying to kill my own idea. It worked.',
    role: 'Product lead, directing AI agents',
    years: '2026',
    result: { value: '87 of 24,847', label: 'public notices in one week were energy tenders to bid on, and a rival already sold the clever part. I stopped before spending money.' },
    published: '2026-11-22',
  },
];
