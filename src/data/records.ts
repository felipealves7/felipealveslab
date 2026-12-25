// The hand-built pages as records, for the cards on the home page, /work and /lab: the Work cases and
// sinalvo. Lab experiments come from the content collection (src/content/lab/), and src/lib/records.mjs
// merges both into one list of cards. A new case is one more record here. A case told in parts has one
// record for the whole (the hub) and one for each part, which names the hub as its parent.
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
  /** The line under it, which still names the data as synthetic. */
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
  /** The line under the frame: what it shows, and that its data is synthetic where it is. */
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
  /** The work by its professional name, in a few words: above the title, on the way back to a hub and on its parts. */
  subject: string;
  organisation: string;
  /** The tools line on the card. */
  tools?: string;
  /** A line of public context, shown after the result where other cases show their tools. */
  context?: string;
  /** Lab pages in the same field. Relations are stored here only: a Lab page finds its cases from them. */
  related: string[];
  row?: RowWording;
  /** For a part of a larger case: the slug of the case it belongs to (its hub). A part follows its hub on the
   *  Work page, shares its organisation, and is left off the home page, which shows the hubs and single cases. */
  parent?: string;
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
    title: 'Pay people early once, and the forecast never forgets',
    subject: 'Group-wide cash forecast',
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
      label: 'The two payroll-date rules, compared on synthetic payroll',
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
        label: 'Payroll date rule · synthetic data',
      },
    },
  },
  {
    slug: 'aviation-platform',
    href: '/work/aviation-platform',
    world: 'work',
    kind: 'Case',
    title: 'Your suitcase needs permission to board',
    subject: 'Airport baggage system rebuild',
    summary: 'I led the product definition for the rebuild of dnata’s baggage reconciliation system at Dubai International, from airside research to a five-year roadmap, and co-owned the core reconciliation that went live first.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2023–26',
    result: { value: 'First release live · core reconciliation' },
    context: 'DXB: 86.75M bags in 2025',
    field: 'Aviation',
    related: ['aviation-reliability', 'airport-data-contract'],
    row: {
      summary: 'I led the product definition for the rebuild of dnata’s baggage reconciliation system, from airside research to a five-year roadmap.',
      part: 'Led the product definition; owned ULD and flight management',
    },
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
      label: 'Figma prototype of a loader’s check, with synthetic flights, tags and units.',
      thumb: { label: 'Figma prototype · synthetic data' },
    },
  },
  {
    slug: 'baggage-discovery',
    href: '/work/baggage-discovery',
    world: 'work',
    kind: 'Case',
    parent: 'aviation-platform',
    title: 'It took 116 people to explain what happens to one suitcase',
    subject: 'Airside research',
    summary: 'Before the baggage rebuild had a single requirement, a designer and I spent six weeks on the airside floor. We interviewed 116 people, mapped the work into processes, personas and flows, and the first scope was written from those maps.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2023',
    tools: 'Field research · FigJam',
    result: { value: '116 people', label: 'interviewed in six weeks, mapped into 16 processes, 38+ personas and 110+ flows' },
    field: 'Aviation',
    related: ['airport-data-contract'],
    row: {
      summary: 'Six weeks on the airside floor with a designer, before the rebuild had a single requirement. The first scope was written from what we mapped.',
      part: 'Ran the research with a designer, then wrote the first scope',
    },
    artifact: {
      label: 'Six synthetic people, grouped two ways: by job title, then by the work they do.',
      panel: {
        heading: 'Same title, different work',
        rows: [
          { label: 'By job title', value: '2 personas' },
          { label: 'By the work they do', value: '3 personas' },
        ],
      },
      thumb: {
        rows: [
          { label: 'By job title', value: '2 personas' },
          { label: 'By the work', value: '3 personas' },
        ],
        label: 'Same title, different work · synthetic people',
      },
    },
  },
  {
    slug: 'uld-planning',
    href: '/work/uld-planning',
    world: 'work',
    kind: 'Case',
    parent: 'aviation-platform',
    title: 'The flight had all six, and it was still one short',
    subject: 'ULD planning',
    summary: 'A flight’s bags travel in ULDs, the containers loaded into the aircraft, and each flight needs its own mix. I designed how that requirement sits on the flight, with a slot ready for each ULD before it arrives.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2024–25',
    tools: 'Product design · User stories',
    result: { value: 'Built and demoed', label: 'in August 2025, after sign-off with Load Control and operations' },
    field: 'Aviation',
    related: ['airport-data-contract'],
    row: {
      summary: 'Each flight needs its own mix of ULDs, the containers bags fly in. In my design the requirement sits on the flight, with a slot ready for each ULD before it arrives.',
      part: 'Owned ULD planning, from the idea to the user stories',
    },
    artifact: {
      label: 'A synthetic flight with six ULDs: the total matches the plan, and the mix doesn’t.',
      panel: {
        heading: 'Six ULDs needed, six registered',
        rows: [
          { label: 'Economy: 4 needed', value: '3' },
          { label: 'Mixed: 2 needed', value: '3' },
        ],
      },
      thumb: {
        rows: [
          { label: 'Economy, of 4', value: '3' },
          { label: 'Mixed, of 2', value: '3' },
        ],
        label: 'Right total, wrong mix · synthetic flight',
      },
    },
  },
  {
    slug: 'bags-at-risk',
    href: '/work/bags-at-risk',
    world: 'work',
    kind: 'Case',
    parent: 'aviation-platform',
    title: 'Forty flights. Which one needs you now?',
    subject: 'Coordinators’ home screen',
    summary: 'Some coordinators watch up to 40 flights at once. I designed a home screen that groups them by handling stage and says what is late on each one. Beside it, connecting bags are flagged when they may miss their flight, with rules from an analysis of bag travel times.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2025',
    tools: 'Excel analysis · Product design',
    result: { value: 'Approved', label: 'by the business in July 2025, then demoed in September' },
    field: 'Aviation',
    related: ['aviation-reliability'],
    row: {
      summary: 'A home screen for coordinators who watch up to 40 flights at once: it starts from the stage where something is late, and flags the connecting bags at risk.',
      part: 'Designed the screen, and its rules with a dnata analyst',
    },
    artifact: {
      label: 'The same 40 synthetic flights, as a list and by handling stage.',
      panel: {
        heading: 'Where to look first',
        rows: [
          { label: 'As a list', value: '40 rows' },
          { label: 'By handling stage', value: '4 stages' },
        ],
      },
      thumb: {
        rows: [
          { label: 'As a list', value: '40 rows' },
          { label: 'By stage', value: '4 stages' },
        ],
        label: '40 flights, two ways · synthetic data',
      },
    },
  },
  {
    slug: 'flight-status',
    href: '/work/flight-status',
    world: 'work',
    kind: 'Case',
    parent: 'aviation-platform',
    title: 'This suitcase went in at 14:48 and never came out',
    subject: 'Departure flight status',
    summary: 'Before a flight leaves, someone has to account for every bag that isn’t loaded. I owned the screen that does it for one departing flight, placing each bag from the messages and scans it leaves behind.',
    organisation: 'Emirates / dnata, Dubai International Airport',
    role: 'Technical Product Owner',
    years: '2025',
    tools: 'Functional specification · User stories',
    result: { value: 'Built and demoed', label: 'in August 2025, brought forward so core reconciliation could be checked' },
    field: 'Aviation',
    related: ['airport-data-contract', 'aviation-reliability'],
    row: {
      summary: 'One screen for one departing flight. It splits the bags not yet loaded by where each one is, worked out from the messages and scans it leaves behind.',
      part: 'Owned the screen; wrote its specification and user stories',
    },
    artifact: {
      label: 'A synthetic flight with twelve bags, half of them loaded.',
      panel: {
        heading: 'Six bags not loaded, and where they are',
        rows: [
          { label: 'On the ground', value: '2' },
          { label: 'In the baggage system', value: '2' },
          { label: 'At the carousel', value: '2' },
        ],
      },
      thumb: {
        rows: [
          { label: 'On the ground', value: '2' },
          { label: 'In the system', value: '2' },
          { label: 'At the carousel', value: '2' },
        ],
        label: 'Bags not loaded, by place · synthetic flight',
      },
    },
  },
  {
    slug: 'risk-analysis',
    href: '/work/risk-analysis',
    world: 'work',
    kind: 'Case',
    title: 'The company to worry about can be on nobody’s list',
    subject: 'Trader risk monitoring',
    summary: 'I led the delivery of a framework that watches each trader’s exposure, equity and leverage, from the rules to the data and the reports.',
    organisation: 'CCEE, Brazil’s power market',
    role: 'Business Analyst',
    years: '2021–22',
    tools: 'SQL + SAS',
    result: { value: '−32%', label: 'trading-agent leverage against the previous 12-month average' },
    field: 'Energy',
    related: ['brazil-power-lunch-and-dinner', 'brazil-power-price-contract', 'brazil-lockdown-power-load'],
    row: {
      summary: 'A framework that watches each trader’s exposure, equity and leverage, built with Internal Audit and Market Security.',
      part: 'Led the delivery, from the rules to the data and the reports',
    },
    artifact: {
      label: 'Three warning lists joined into one score, for 24 synthetic companies.',
      panel: { figure: '3 lists → 1 ranking' },
      thumb: { figure: '3 → 1', label: 'Three warning lists become one ranking · synthetic data' },
    },
  },
  {
    slug: 'sinalvo',
    href: '/case-studies/sinalvo',
    world: 'lab',
    kind: 'Venture',
    title: 'I spent a week trying to kill my own idea. It worked.',
    summary: 'The idea was a morning email of Brazil’s public energy tenders, called sinalvo. A week of tests found a small market and a rival already selling the clever part, so I stopped before spending money.',
    role: 'Product lead, directing AI agents',
    years: '2026',
    result: { value: '87 of 24,847', label: 'public notices in one week were energy tenders to bid on, and a rival already sold the clever part. I stopped before spending money.' },
    field: 'Tenders',
    status: 'Stopped',
    published: '2026-11-22',
    synthetic: false,
    artifact: { label: '1 week · 8 checks · stopped before build' },
  },
];
