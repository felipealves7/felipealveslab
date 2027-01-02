// The Lab pages told as stories: for each one, what its picture needs. The words are in the page's Markdown.
import * as power from './power.mjs';
import * as clock from './clock.mjs';
import * as weekend from './weekend.mjs';
import * as balance from './balance.mjs';
import * as gsf from './gsf.mjs';
import powerStory from '../../../data/power-by-hour/story.json' with { type: 'json' };
import powerResults from '../../../data/power-by-hour/results.json' with { type: 'json' };
import clockStory from '../../../data/dst-crashes/story.json' with { type: 'json' };
import weekendStory from '../../../data/power-lockdown/story.json' with { type: 'json' };
import balanceStory from '../../../data/aviation-minutes/story.json' with { type: 'json' };
import gsfStory from '../../../data/brazil-gsf/story.json' with { type: 'json' };

const SCENES = {
  'brazil-power-lunch-and-dinner': () => ({ script: power.script, description: power.describe(powerStory), still: power.still(powerStory), data: power.picture(powerStory, powerResults) }),
  'spring-clock-change-road-deaths': () => ({ script: clock.script, description: clock.describe(clockStory), still: clock.still(clockStory), data: clock.picture(clockStory) }),
  'brazil-lockdown-power-load': () => ({ script: weekend.script, description: weekend.describe(weekendStory), still: weekend.still(weekendStory), data: weekend.picture(weekendStory) }),
  'aviation-reliability': () => ({ script: balance.script, description: balance.describe(balanceStory), still: balance.still(balanceStory), data: balance.picture(balanceStory) }),
  'brazil-gsf': () => ({ script: gsf.script, description: gsf.describe(gsfStory), still: gsf.still(gsfStory), data: gsf.picture(gsfStory) }),
};

/** The pages that have a picture. */
export const STORY_PAGES = Object.keys(SCENES);

/** A story's script, its picture in words, its still, and the data its script reads. */
export function scene(slug) {
  if (!SCENES[slug]) throw new Error(`"${slug}" has format: story, so give it a picture in src/lib/stories/`);
  return SCENES[slug]();
}
