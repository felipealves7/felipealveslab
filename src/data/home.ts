// The home page's list of pieces, by subject, in the order of my career. For each piece it holds only what no other
// page says: what the work was in professional words, and the skills it shows. Titles and addresses come from the
// pieces' own records (src/data/records.ts and src/content/lab/), so a title changes in one place. The first piece of
// a subject is drawn large. scripts/home.test.mjs checks every line against its page.

export interface HomePiece {
  /** The piece's slug, as its record or its Lab page has it. */
  slug: string;
  /** What the work was, in one professional sentence. */
  how: string;
  /** The skills it shows, in a few words. The page's own facts name the tools really used. */
  skills: string;
  /** For the large piece of a subject: what its picture shows. */
  text?: string;
  /** Shown in place of the page's title, where that title names the work instead of what I found. */
  title?: string;
}

export interface Subject {
  id: string;
  name: string;
  /** Where I did this kind of work, and when. */
  where: string;
  /** My part in it, in one line. */
  text: string;
  pieces: readonly HomePiece[];
}

export const SUBJECTS: readonly Subject[] = [
  {
    id: 'airports',
    name: 'Airports',
    where: 'Emirates and dnata, 2022 to 2026',
    text: 'Technical product owner, rebuilding dnata’s baggage system at Dubai airport.',
    pieces: [
      {
        slug: 'aviation-platform',
        text: 'One flight, 180 bags, a line for each. The orange one stays behind, because its owner isn’t flying.',
        how: 'A baggage system rebuilt, from the first interviews to the first release.',
        skills: 'product ownership, discovery, roadmap',
      },
      { slug: 'baggage-discovery', how: 'Six weeks of research with a designer, before the first requirement.', skills: 'field research, FigJam' },
      { slug: 'uld-planning', how: 'Planning the containers a flight needs.', skills: 'product design, user stories' },
      { slug: 'bags-at-risk', how: 'A home screen for people who watch 40 flights at once.', skills: 'product design, Excel analysis' },
      { slug: 'flight-status', how: 'The screen that finds every bag not loaded yet.', skills: 'specification, user stories' },
      {
        slug: 'aviation-reliability',
        title: 'The average delay didn’t move. 30,335 more flights were cancelled.',
        how: 'A pipeline and a dashboard on 11.7 million US flights.',
        skills: 'SQL, dbt, Tableau',
      },
      {
        slug: 'airport-data-contract',
        title: 'Six runways are zero feet long',
        how: '19 rules that check a public list of the world’s runways every week.',
        skills: 'data contract, GitHub Actions',
      },
    ],
  },
  {
    id: 'power',
    name: 'Power',
    where: 'CCEE, Brazil’s power market, 2016 to 2022',
    text: 'First the SQL behind the market’s bills, then its rules, then its risk.',
    pieces: [
      {
        slug: 'risk-analysis',
        text: 'Three teams, each with its own five worst traders. The orange one is on none of the lists, and first when you add them up.',
        how: 'A risk framework for Brazil’s power traders.',
        skills: 'SQL, SAS, data modelling',
      },
      { slug: 'brazil-power-lunch-and-dinner', how: 'The picture at the top of this page, in full: six years of hourly prices.', skills: 'JavaScript, public data' },
      {
        slug: 'brazil-lockdown-power-load',
        title: 'In April 2020, Brazil’s working days used less power than a Saturday',
        how: 'What lockdown did to power use, hour by hour.',
        skills: 'dbt, DuckDB',
      },
    ],
  },
  {
    id: 'money',
    name: 'Money',
    where: 'Emirates Group Finance, since 2026',
    text: 'I co-own the group’s cash forecast with Data Science.',
    pieces: [
      {
        slug: 'finance-forecasting',
        text: 'Every dot is a payday. One went out three days early, and from then on the forecast, in orange, expected all of them early.',
        how: 'Finding why the group’s cash forecast was off.',
        skills: 'SQL, Python, Dataiku',
      },
      {
        slug: 'ask-the-ledger',
        title: 'I gave an AI the whole internet. It got 6 answers out of 60.',
        how: 'An assistant for finance questions, and the exam I set it.',
        skills: 'LLM evaluation, Python, dbt',
      },
      {
        slug: 'sinalvo',
        title: 'I spent a week trying to kill my own idea. It worked.',
        how: 'A week of tests on 360,217 public notices, before spending any money.',
        skills: 'product discovery',
      },
    ],
  },
  {
    id: 'people',
    name: 'People',
    where: 'The Human Variable, my own series',
    text: 'Questions about how people actually behave, tested on data about many people.',
    pieces: [
      {
        slug: 'spring-clock-change-road-deaths',
        text: 'The lines pile up state by state and spring by spring. The bumps cancel out, except in the five working days after the clocks change.',
        how: 'What the clock change does on the road, in 29 years of records.',
        skills: 'statistics, JavaScript',
      },
    ],
  },
];

/** The most pieces the home page lists. One more means one leaves. */
export const MOST_PIECES = 15;

/** For a reader in a hurry: the piece closest to each kind of work, in the order the page names them. */
export const SHORTCUTS: readonly { word: string; slug: string }[] = [
  { word: 'product', slug: 'aviation-platform' },
  { word: 'finance', slug: 'finance-forecasting' },
  { word: 'data engineering', slug: 'aviation-reliability' },
  { word: 'risk', slug: 'risk-analysis' },
  { word: 'AI', slug: 'ask-the-ledger' },
];

/** Pieces the home page leaves out, each with the piece whose page links to it. */
export const LINKED_FROM: Readonly<Record<string, string>> = {
  'brazil-power-price-contract': 'brazil-power-lunch-and-dinner',
};
