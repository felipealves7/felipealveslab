// The hand-built pages as records, for the cards on the home page, /work and /lab: the three Work
// cases and sinalvo. Lab experiments come from the content collection (src/content/lab/), and
// src/lib/records.mjs merges both into one list of cards. A new case is one more record here.
//
// Every value here comes from its page, and scripts/records.test.mjs checks each record against it.

/** The fields the site files its work under: the label on every card. The Lab schema uses the same list. */
export const FIELDS = ['Finance', 'Aviation', 'Energy', 'Roads', 'Tenders'] as const;
export type Field = (typeof FIELDS)[number];

/** A headline figure: a number and what it measures, or words where there is no number. */
export interface Figure {
  value: string;
  /** What the number measures. A result in words may stand alone. */
  label?: string;
}

/** What a Work row's frame shows where the case has no still: words and numbers from the case page. */
export interface Panel {
  /** One line above the rows. */
  heading?: string;
  /** Label and value pairs, such as two rules and the day each one picks. */
  rows?: { label: string; value: string }[];
  /** One large figure that restates the case's illustration, such as "3 lists → 1 ranking". */
  figure?: string;
}

/** The small frame beside a case on the home page, 140 px wide: the same artifact in fewer words.
 *  It shows the first still where there is one, or else the panel's rows or its figure. */
export interface Thumb {
  /** The panel's rows with shorter labels. The values are the panel's own, in its order. */
  rows?: { label: string; value: string }[];
  /** The panel's figure in its numbers alone, such as "3 → 1". */
  figure?: string;
  /** The line under it, in Felipe's first person, which still names the data as synthetic. */
  label: string;
}

/** The record's main artifact, shown in a frame on its card. */
export interface Artifact {
  /** A still exported from the artifact, served from public/. Left out where the page draws the artifact itself. */
  still?: string;
  /** The still's alt text. */
  alt?: string;
  /** More stills from the same artifact, shown after the first on the Work page. */
  more?: { still: string; alt: string }[];
  /** What the frame shows where there is no still. */
  panel?: Panel;
  /** The line under the frame, in Felipe's first person: what it shows, and that its data is synthetic where it is. */
  label: string;
  /** The home page's small frame. Every Work case has one. */
  thumb?: Thumb;
}

/** Where the Work page's row words a case differently from its card on the home page. */
export interface RowWording {
  /** A shorter summary. */
  summary?: string;
  /** The result as the row says it, where it reads as a sentence. */
  result?: string;
  /** Shown as "My part" in place of the role, where the role alone undersells the part played. */
  part?: string;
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
  /** A line of public context, shown after the result where other cases show their tools. */
  context?: string;
  /** Lab pages in the same field. Relations are stored here only: a Lab page finds its cases from them. */
  related: string[];
  row?: RowWording;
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
    href: '/work/finance-forecasting',
    world: 'work',
    kind: 'Case',
    title: 'Keeping a group-wide cash forecast true to how Finance works',
    summary: 'I co-own the Group’s cash-flow forecasting product with Data Science, on the Finance side. I trace gaps between forecast and actual to source data, integration and rules, and close them.',
    organisation: 'Emirates Group Finance',
    role: 'Finance Data Analytics Specialist',
    years: '2026–now',
    tools: 'Dataiku · Treasury',
    result: { value: '4 gaps closed', label: 'between forecast and actual: opening against closing balances, book against bank, an outstation’s late invoices, payroll timing' },
    field: 'Finance',
    related: ['ask-the-ledger'],
    row: {
      summary: 'I co-own the Group’s cash-flow forecasting product with Data Science, on the Finance side, and close the gaps between forecast and actual.',
      result: '4 gaps closed: opening against closing balances, book against bank, an outstation’s late invoices, payroll timing',
    },
    artifact: {
      label: 'From my illustration on the case: the two payroll-date rules, on synthetic payroll',
      panel: {
        heading: 'A salary paid on the 25th, once early on the 22nd',
        rows: [
          { label: 'Old rule: earliest date seen', value: '22nd' },
          { label: 'New rule: most frequent', value: '25th' },
        ],
      },
      thumb: {
        rows: [
          { label: 'Earliest seen', value: '22nd' },
          { label: 'Most frequent', value: '25th' },
        ],
        label: 'Payroll timing as I model it · synthetic figures',
      },
    },
  },
  {
    slug: 'aviation-platform',
    href: '/work/aviation-platform',
    world: 'work',
    kind: 'Case',
    title: 'Rebuilding an airport baggage system, from discovery to first release',
    summary: 'I ran discovery, set the roadmap and led the product work with engineers, designers and architects to the first release, in an operation where 99.9% of bags reach their owner on time.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2024–25',
    result: { value: 'First release live · five-year roadmap' },
    context: 'DXB: 99.9% of bags on time, 82M+ bags in 2022',
    field: 'Aviation',
    related: ['aviation-reliability', 'airport-data-contract'],
    artifact: {
      still: '/assets/case-studies/aviation/loader-load.webp',
      alt: 'Green screen with a tick: LOAD. Right flight, right class. Tag ZZ 214893, ZZ 301, Economy. Place it in AKE 41207 ZZ; 24 bags in this unit.',
      more: [
        {
          still: '/assets/case-studies/aviation/loader-wrong-flight.webp',
          alt: 'Red screen with a cross: DO NOT LOAD. Wrong flight. Tag ZZ 214877, booked on ZZ 305 to Manchester. Send it back to sortation.',
        },
        {
          still: '/assets/case-studies/aviation/loader-offloaded.webp',
          alt: 'Red screen with a cross: DO NOT LOAD. Baggage offloaded. Tag ZZ 214851. An offloaded bag cannot be loaded into a unit.',
        },
      ],
      label: 'My Figma prototype of a loader’s check, on synthetic flights, tags and units.',
      thumb: { label: 'My Figma prototype · synthetic data' },
    },
  },
  {
    slug: 'risk-analysis',
    href: '/work/risk-analysis',
    world: 'work',
    kind: 'Case',
    title: 'Spotting risky traders in Brazil’s power market',
    summary: 'I led the delivery of a framework that watches each trader’s exposure, equity and leverage, from the rules to the data and the reports.',
    organisation: 'CCEE, Brazil’s power market',
    role: 'Business Analyst',
    years: '2021–22',
    tools: 'SQL + SAS',
    result: { value: '−32%', label: 'trading-agent leverage against the previous 12-month average' },
    field: 'Energy',
    related: ['brazil-power-price-contract', 'brazil-lockdown-power-load'],
    row: {
      summary: 'A framework that watches each trader’s exposure, equity and leverage, built with Internal Audit and Market Security.',
      part: 'Led the delivery, from the rules to the data and the reports',
    },
    artifact: {
      label: 'From my illustration on the case: three warning lists combined into one score, for synthetic market participants.',
      panel: { figure: '3 lists → 1 ranking' },
      thumb: { figure: '3 → 1', label: 'Three warning lists become one ranking · synthetic data' },
    },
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
