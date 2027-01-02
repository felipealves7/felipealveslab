import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { FIELDS } from './data/records.ts';

// Every Lab experiment is one Markdown file. A page that breaks this schema fails the build,
// so a malformed page cannot go live. Files starting with "_" (the template) are ignored.
// Career labs name a lane. Pages in The Human Variable series (series: human-variable) do not.
// field and answer feed the cards on the home page and the Lab (src/lib/records.mjs).
// A page with format: story is told on a stage of its own (src/components/StoryPage.astro), with the story in
// its Markdown and its picture in src/lib/stories/. A page with format: short is one short page laid out like a
// Work case (src/components/ShortPage.astro), with its picture in src/lib/pictures/.
const lab = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/lab' }),
  schema: z.object({
    title: z.string().min(5),
    type: z.enum(['production-like demo', 'research study', 'experiment']),
    lane: z.enum(['data engineering', 'conversational BI and evaluation', 'wildcard']).optional(),
    series: z.enum(['human-variable']).optional(),
    format: z.enum(['story', 'short']).optional(),
    // On a short page: the work's professional name, above the title, what its picture's data is, up to four facts
    // beside the words, and where its code is. A story may have the line above its title too.
    subject: z.string().min(5).max(60).optional(),
    caption: z.string().min(10).max(140).optional(),
    facts: z.array(z.tuple([z.string().min(2).max(14), z.string().min(3).max(140)])).max(4).optional(),
    code: z.url().optional(),
    status: z.enum(['building', 'live', 'retired']),
    question: z.string().min(15),
    // The answer in one or two plain sentences: the page's header shows it, and so does a search result.
    finding: z.string().min(20).max(280).optional(),
    // The field on the line above the page's title.
    field: z.enum(FIELDS).optional(),
    // The number that matters and what it measures, both taken from the finding.
    answer: z.object({ value: z.string().min(1).max(12), label: z.string().min(10).max(200) }).optional(),
    payer: z.string().min(5),
    dataSource: z.string().min(5),
    dataLicence: z.string().min(2),
    dataFreshness: z.coerce.date(),
    synthetic: z.boolean(),
    limits: z.string().min(40),
    // The tools and methods really used, for a reader who hires. Beside the checks on a story, among the facts on a
    // short page, in the notes elsewhere.
    skills: z.string().min(20).max(200).optional(),
    runningCost: z.string().min(2),
    builtBy: z.url(),
    published: z.coerce.date().optional(),
  }).refine((d) => d.series === 'human-variable' || d.lane !== undefined, {
    message: 'lane is required unless series is human-variable',
    path: ['lane'],
  }).refine((d) => d.format !== 'short' || [d.subject, d.caption, d.facts, d.code, d.skills, d.finding, d.answer].every(Boolean), {
    message: 'a short page needs subject, caption, facts, code, skills, finding and answer',
    path: ['format'],
  }),
});

export const collections = { lab };
