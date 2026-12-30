// The calendars Cockpit ships. To add a country or a culture:
//   - add a file here like swedish.ts, with its dates in its own language, a few
//     words in English for each (`about`), a rule (`when`, see ../dates.ts) and
//     a kind. A birthday has the year too (`born`);
//   - name its sources at the top, so anyone can check them;
//   - leave out days that celebrate a dictatorship, a regime or its ideology;
//   - add it below, in alphabetical order, and run pnpm test.
//
// Birthdays are those of people who have died and are known for their work:
// writers, artists, musicians, film makers and thinkers most of all. People whose
// name is tied to a regime are left out. Each date, with its year, is the same in
// two sources or more (December 2026): the articles in the English and the German
// Wikipedia, the one in the person's own language, and Wikidata. One that no two
// agree on is left out. From the time a country still had the old (Julian)
// calendar, it's the day that country keeps: in Britain, Ireland, Denmark and
// Sweden the day of then, elsewhere the day in today's calendar.

import type { Calendar } from "../dates.ts";
import { AFRICAN } from "./african.ts";
import { ARABIC } from "./arabic.ts";
import { AUSTRALIAN } from "./australian.ts";
import { AUSTRIAN } from "./austrian.ts";
import { BELGIAN } from "./belgian.ts";
import { BRAZILIAN } from "./brazilian.ts";
import { CANADIAN } from "./canadian.ts";
import { CHINESE } from "./chinese.ts";
import { CZECH } from "./czech.ts";
import { DANISH } from "./danish.ts";
import { DUTCH } from "./dutch.ts";
import { FINNISH } from "./finnish.ts";
import { FRENCH } from "./french.ts";
import { GERMAN } from "./german.ts";
import { GREEK } from "./greek.ts";
import { HUNGARIAN } from "./hungarian.ts";
import { INDIAN } from "./indian.ts";
import { IRISH } from "./irish.ts";
import { ITALIAN } from "./italian.ts";
import { JAPANESE } from "./japanese.ts";
import { KOREAN } from "./korean.ts";
import { LATIN_AMERICAN } from "./latin-american.ts";
import { NORWEGIAN } from "./norwegian.ts";
import { PERSIAN } from "./persian.ts";
import { POLISH } from "./polish.ts";
import { PORTUGUESE } from "./portuguese.ts";
import { ROMANIAN } from "./romanian.ts";
import { RUSSIAN } from "./russian.ts";
import { SPANISH } from "./spanish.ts";
import { SWEDISH } from "./swedish.ts";
import { SWISS } from "./swiss.ts";
import { TURKISH } from "./turkish.ts";
import { UK } from "./uk.ts";
import { UKRAINIAN } from "./ukrainian.ts";
import { US } from "./us.ts";
import { WORLD } from "./world.ts";

export const CALENDARS: readonly Calendar[] = [
  AFRICAN,
  ARABIC,
  AUSTRALIAN,
  AUSTRIAN,
  BELGIAN,
  BRAZILIAN,
  CANADIAN,
  CHINESE,
  CZECH,
  DANISH,
  DUTCH,
  FINNISH,
  FRENCH,
  GERMAN,
  GREEK,
  HUNGARIAN,
  INDIAN,
  IRISH,
  ITALIAN,
  JAPANESE,
  KOREAN,
  LATIN_AMERICAN,
  NORWEGIAN,
  PERSIAN,
  POLISH,
  PORTUGUESE,
  ROMANIAN,
  RUSSIAN,
  SPANISH,
  SWEDISH,
  SWISS,
  TURKISH,
  UK,
  UKRAINIAN,
  US,
  WORLD,
];
