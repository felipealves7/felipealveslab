import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { FIELDS } from './data/records.ts';

// Every Lab experiment is one Markdown file. A page that breaks this schema fails the build,
// so a malformed page cannot go live. Files starting with "_" (the template) are ignored.
// Career labs name a lane. Pages in The Human Variable series (series: human-variable) do not.
// field and answer feed the cards on the home page and the Lab (src/lib/records.mjs).
// A page with format: story is told on a stage of its own (src/components/StoryPage.astro), with the story in
// its Markdown and its picture in src/lib/stories/.
const lab = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/lab' }),
  schema: z.object({
    title: z.string().min(5),
    type: z.enum(['production-like demo', 'research study', 'experiment']),
    lane: z.enum(['data engineering', 'conversational BI and evaluation', 'wildcard']).optional(),
    series: z.enum(['human-variable']).optional(),
    format: z.enum(['story']).optional(),
    status: z.enum(['building', 'live', 'retired']),
    question: z.string().min(15),
    // The answer in one or two plain sentences: the page's hero and the Lab cards show it.
    finding: z.string().min(20).max(280).optional(),
    // The label on its card. Work cases in the same field link to it (src/data/records.ts).
    field: z.enum(FIELDS).optional(),
    // The big number on its card and what it measures, both taken from the finding.
    answer: z.object({ value: z.string().min(1).max(12), label: z.string().min(10).max(200) }).optional(),
    payer: z.string().min(5),
    dataSource: z.string().min(5),
    dataLicence: z.string().min(2),
    dataFreshness: z.coerce.date(),
    synthetic: z.boolean(),
    limits: z.string().min(40),
    // The tools and methods really used, for a reader who hires. Beside the checks on a story, in the notes elsewhere.
    skills: z.string().min(20).max(200).optional(),
    runningCost: z.string().min(2),
    builtBy: z.url(),
    published: z.coerce.date().optional(),
  }).refine((d) => d.series === 'human-variable' || d.lane !== undefined, {
    message: 'lane is required unless series is human-variable',
    path: ['lane'],
  }),
});

export const collections = { lab };
