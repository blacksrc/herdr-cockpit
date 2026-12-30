// The Logbook's sample for demo mode: a year of made-up projects, and a month
// of made-up conversations in them. The same numbers every time, so a day
// keeps its color however often it's drawn.

import { dayKey, KEEP_DAYS, lastDays } from "./history.ts";
import { emptyLogbook, nothingSpent, type Logbook } from "./logbook.ts";

const YEAR = 366;

interface SampleProject {
  name: string;
  /** Days back: when it began, and when it ended. */
  from: number;
  to: number;
  /** How often it's worked on, and how much of a day it takes then. */
  often: number;
  much: number;
}

const PROJECTS: readonly SampleProject[] = [
  { name: "shop-api", from: 170, to: 0, often: 0.8, much: 1 },
  { name: "website", from: 330, to: 0, often: 0.6, much: 0.75 },
  { name: "mobile-app", from: 95, to: 0, often: 0.55, much: 0.6 },
  { name: "infra", from: YEAR, to: 0, often: 0.22, much: 0.5 },
  { name: "design-system", from: YEAR, to: 0, often: 0.12, much: 0.4 },
  { name: "old-shop", from: YEAR, to: 200, often: 0.7, much: 0.9 },
];

/** Days back without any work: a holiday, and a long weekend. */
const OFF: ReadonlyArray<readonly [from: number, to: number]> = [
  [165, 150],
  [6, 5],
];

interface SampleConversation {
  title: string;
  /** In PROJECTS. */
  project: number;
  /** Days back: from when to when it was used. */
  from: number;
  to: number;
  /** Against the project's others. */
  much: number;
  /** The part of it used while it was big, the part for reading it again, and the breaks it went cold in. */
  big: number;
  long: number;
  breaks: number;
}

const talk = (
  title: string,
  project: number,
  [from, to]: readonly [number, number],
  much: number,
  { big = 0.1, long = 0.06, breaks = 0 } = {},
): SampleConversation => ({ title, project, from, to, much, big, long, breaks });

/** The first five are the sample's open agents, in their order. */
const CONVERSATIONS: readonly SampleConversation[] = [
  talk("Move the auth checks into one middleware", 0, [2, 0], 1.6, { big: 0.31, long: 0.14 }),
  talk("New landing page", 1, [4, 0], 1.2),
  talk("Fix the flaky checkout tests", 0, [0, 0], 0.6),
  talk("Rewrite the guides", 1, [8, 0], 0.4),
  talk("Database migrations", 0, [6, 0], 0.5, { breaks: 1 }),
  talk("Checkout rewrite", 0, [26, 3], 3, { big: 0.71, long: 0.33 }),
  talk("Rate limits", 0, [30, 14], 1, { breaks: 4 }),
  talk("Offline mode", 2, [28, 1], 2, { big: 0.54, long: 0.26 }),
  talk("Push notifications", 2, [19, 9], 0.8),
  talk("Better search", 1, [30, 10], 1.1, { breaks: 2 }),
  talk("Product page speed", 1, [21, 12], 0.7),
  talk("Faster builds", 3, [30, 0], 1),
  talk("Backups", 3, [17, 8], 0.6),
  talk("Dark mode colors", 4, [30, 0], 1),
];

/** A number between 0 and 1, the same for the same two. */
function roll(a: number, b: number): number {
  let x = Math.imul(a * 7919 + b * 104_729 + 17, 2_654_435_761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2_246_822_519) >>> 0;
  return ((x ^ (x >>> 13)) >>> 0) / 2 ** 32;
}

/** What a project weighs on the day `back` days ago; 0 on a day without it. */
function weightOf(p: SampleProject, index: number, back: number, weekend: boolean): number {
  if (back > p.from || back < p.to) return 0;
  if (OFF.some(([from, to]) => back <= from && back >= to)) return 0;
  if (back > 0 && roll(back, index) >= p.often * (weekend ? 0.3 : 1)) return 0;
  return p.much * (0.15 + 1.3 * roll(back, index + 9) ** 2);
}

/** Of a heavy day in the sample: thousandths of a dollar, and new tokens. */
const WEIGHT = 40_000;
const TOKENS = 2.1e6;

function sample(now: number): Logbook {
  const b = { ...emptyLogbook(), listedAt: now, scanned: true };
  PROJECTS.forEach(({ name }, i) => {
    b.projects[`-home-you-${name}`] = { id: String(i + 1), dir: `/home/you/${name}` };
  });
  CONVERSATIONS.forEach((c, i) => {
    b.conversations[`demo-${i + 1}`] = {
      project: String(c.project + 1),
      title: c.title,
      named: false,
      at: now,
      days: {},
    };
  });
  const midnights = lastDays(now, YEAR);
  midnights.forEach((midnight, i) => {
    const back = midnights.length - 1 - i;
    const day = dayKey(midnight);
    const weekend = [0, 6].includes(new Date(midnight * 1000).getDay());
    PROJECTS.forEach((p, project) => {
      const much = weightOf(p, project, back, weekend);
      if (much === 0) return;
      (b.days[day] ??= {})[project + 1] = [much * WEIGHT, Math.round(much * TOKENS)];
      if (back >= KEEP_DAYS) return;
      const having = CONVERSATIONS.filter((c) => c.project === project);
      // A day none of them says it was used goes to the last of them.
      const those = having.filter((c) => back <= c.from && back >= c.to);
      const used = those.length > 0 ? those : having.slice(-1);
      const total = used.reduce((sum, c) => sum + c.much, 0);
      for (const c of used) {
        const all = (much * WEIGHT * c.much) / total;
        const kept = b.conversations[`demo-${CONVERSATIONS.indexOf(c) + 1}`];
        if (!kept) continue;
        // Its breaks are in its last days.
        const broke = back - c.to < c.breaks ? 1 : 0;
        const spent = { all, big: all * c.big, long: all * c.long, cold: broke * all * 0.3 };
        kept.days[day] = { ...nothingSpent(), ...spent, breaks: broke };
        kept.at = back === 0 ? now : midnight + 17 * 3600;
      }
    });
  });
  return b;
}

let last: { day: string; book: Logbook } | null = null;

/** The sample as of `now` (unix seconds), made once a day. */
export function demoLogbook(now: number): Logbook {
  const day = dayKey(now);
  if (last?.day !== day) last = { day, book: sample(now) };
  return last.book;
}
