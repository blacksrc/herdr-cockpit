// The calendars Cockpit ships. To add a country or a culture:
//   - add a file here like swedish.ts, with its dates in its own language, a few
//     words in English for each (`about`), a rule (`when`, see ../dates.ts) and
//     a kind;
//   - name its sources at the top, so anyone can check them;
//   - leave out days that celebrate a dictatorship, a regime or its ideology;
//   - add it below, in alphabetical order, and run pnpm test.

import type { Calendar } from "../dates.ts";
import { PERSIAN } from "./persian.ts";
import { SWEDISH } from "./swedish.ts";
import { UK } from "./uk.ts";

export const CALENDARS: readonly Calendar[] = [PERSIAN, SWEDISH, UK];
