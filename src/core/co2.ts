// The CO₂ page: about how much greenhouse gas, electricity and water the
// tokens in days.json took.
//
// Anthropic publishes no figures, so this is an estimate from other people's
// (the README lists the sources, and what isn't counted). days.json keeps
// tokens, never grams: another power grid picked in Settings, or a better
// number in a later version, changes the past days too.

import { formatDate, formatTokens, MONTH_NAMES, MONTHS, trimZero } from "./format.ts";
import {
  addUse,
  dayKey,
  HISTORY_DAYS,
  historyDays,
  noUse,
  type History,
  type Use,
} from "./history.ts";
import { countTokens, type TokenCounts } from "./transcript.ts";

/**
 * Watt-hours per million tokens on a large model. Watershed (2026) has 0.29 Wh
 * per 1,000 tokens of input and 0.87 of output, times 1.1 for the data centre.
 * A token read again from the prompt cache counts as a tenth of a new one.
 * Researchers assume anything from 1% to 25% (Hausfather, 2026), and nearly
 * all the tokens an agent reads are such: that's why the page says it could be
 * a third of this, or double.
 */
const WH_PER_MILLION: Readonly<TokenCounts> = {
  input: 319,
  cacheCreate: 319,
  cacheRead: 31.9,
  output: 957,
};
/** What Sonnet and Haiku take of that (LeanLM, 2026). */
const MEDIUM_TAKES = 0.6;
const SMALL_TAKES = 0.2;

/** Litres of water per kWh, most of it to make the electricity (Berkeley Lab, 2024). */
const LITRES_PER_KWH = 4.9;

/** The power grids to pick from, in grams of CO₂ (and other gases, as CO₂) per kWh: eGRID 2024; Ember, 2025. */
export const GRIDS = [
  { grams: 341, label: "US", name: "the average US power grid" },
  { grams: 210, label: "EU", name: "the average EU power grid" },
  { grams: 458, label: "World", name: "the world's average power grid" },
] as const;

/** Charging a phone once (US EPA). */
const KWH_PER_CHARGE = 0.019;
/** An hour of video streaming, the servers, network and screen (IEA, 2020). */
const KWH_PER_STREAMED_HOUR = 0.077;
/** An average petrol car (UK government, 2026). */
const GRAMS_PER_CAR_KM = 162;

function whOf(t: TokenCounts): number {
  return (
    (t.input * WH_PER_MILLION.input +
      t.cacheCreate * WH_PER_MILLION.cacheCreate +
      t.cacheRead * WH_PER_MILLION.cacheRead +
      t.output * WH_PER_MILLION.output) /
    1e6
  );
}

/** The electricity some use took, in watt-hours. */
export function wattHours(use: Use): number {
  let wh = whOf(use);
  // It counts every model's tokens as a large one's: take off what the smaller ones save.
  if (use.medium) wh -= whOf(use.medium) * (1 - MEDIUM_TAKES);
  if (use.small) wh -= whOf(use.small) * (1 - SMALL_TAKES);
  return Math.max(0, wh);
}

/** "1.1", "12.4", "120": one decimal, and none from 100 on. */
function decimal(v: number): string {
  return v < 99.95 ? trimZero(v.toFixed(1)) : String(Math.round(v));
}

/** "41 g", "1.1 kg"; below a gram "0.4 g". */
export function formatGrams(g: number): string {
  if (!(g > 0)) return "0 g";
  if (g < 0.05) return "<0.1 g";
  if (g < 0.95) return `${g.toFixed(1)} g`;
  return g < 999.5 ? `${Math.round(g)} g` : `${decimal(g / 1000)} kg`;
}

/** "85 Wh", "0.12 kWh", "1.2 kWh". */
export function formatEnergy(wh: number): string {
  if (!(wh > 0)) return "0 Wh";
  if (wh < 0.05) return "<0.1 Wh";
  if (wh < 0.95) return `${wh.toFixed(1)} Wh`;
  if (wh < 99.5) return `${Math.round(wh)} Wh`;
  return `${wh < 995 ? (wh / 1000).toFixed(2) : decimal(wh / 1000)} kWh`;
}

/** "0.6 litres", "1 litre", "60 ml". */
export function formatWater(litres: number): string {
  if (!(litres > 0)) return "0 ml";
  if (litres < 0.001) return "<1 ml";
  if (litres < 0.0995) return `${Math.round(litres * 1000)} ml`;
  const n = decimal(litres);
  return `${n} ${n === "1" ? "litre" : "litres"}`;
}

/** "1.6 hours", "38 minutes". */
export function formatHours(hours: number): string {
  const minutes = hours * 60;
  if (minutes < 0.5) return "<1 minute";
  if (minutes < 1.5) return "1 minute";
  if (minutes < 59.5) return `${Math.round(minutes)} minutes`;
  const n = decimal(hours);
  return `${n} ${n === "1" ? "hour" : "hours"}`;
}

/** "260 m", "1.4 km". */
export function formatDistance(km: number): string {
  const m = km * 1000;
  if (m < 0.5) return m > 0 ? "<1 m" : "0 m";
  if (m < 99.5) return `${Math.round(m)} m`;
  return m < 995 ? `${Math.round(m / 10) * 10} m` : `${decimal(km)} km`;
}

/** "6", "0.4", "1.2k". */
function formatCount(n: number): string {
  if (n < 0.05) return "<0.1";
  return n < 0.95 ? n.toFixed(1) : formatTokens(Math.round(n));
}

/** "0.12 kWh · 2.7M tokens", cache reads included. */
function usedWords(use: Use): string {
  return `${formatEnergy(wattHours(use))} · ${formatTokens(countTokens(use, "all"))} tokens`;
}

/** A number with what it is, and on hover where it comes from. */
export interface Figure {
  value: string;
  label: string;
  tip: string;
}

/** One day of the page's chart. */
export interface Co2Bar {
  /** Its day of the month, under its bar. */
  label: string;
  grams: number;
  today: boolean;
  /** "Tue 22 Dec: 35 g · 0.10 kWh · 2.3M tokens". */
  tip: string;
}

/** What an agent open in Herdr used today, in all its sessions. */
export interface AgentUse {
  address: string;
  pane: string;
  name: string;
  use: Use;
}

export interface Co2Agent {
  /** Its terminal, and its pane to jump to; null on the line for all other use. */
  address: string | null;
  pane: string | null;
  name: string;
  /** "14 g". */
  value: string;
  /** Of the biggest line's. */
  fraction: number;
  tip: string;
}

export interface Co2View {
  /** "41 g": today so far. */
  today: string;
  todayTip: string;
  /** The last two weeks, oldest first, today's last. */
  bars: Co2Bar[];
  /** The tallest bar's grams, never 0. */
  max: number;
  /** "avg 35 g a day"; null with nothing used in those weeks. */
  average: { text: string; tip: string } | null;
  /** This month and everything so far, then today's electricity and water. */
  totals: Figure[];
  /** Today in things one can picture; empty on a day without any use yet. */
  comparisons: Figure[];
  /** Today by agent, the biggest first, then all other use; empty when no open agent used any. */
  agents: Co2Agent[];
  /** What kind of number this is. */
  note: string;
}

/** The page's state: still counting the past month the first time, nothing to count yet, or the numbers. */
export type Co2State = "counting" | "nothing" | "ready";

export interface Co2Model {
  state: Co2State;
  /** Null until it's ready: a number from half of the transcripts would be too low. */
  view: Co2View | null;
}

/** "Since 25 Nov", with the year when it's not this one. */
function since(first: string, today: string): string {
  const [y = "", m = "", d = ""] = first.split("-");
  const year = today.startsWith(y) ? "" : ` ${y}`;
  return `Since ${Number(d)} ${MONTHS[Number(m) - 1] ?? ""}${year}`;
}

function comparisons(wh: number, grams: number): Figure[] {
  const kwh = wh / 1000;
  const charges = formatCount(kwh / KWH_PER_CHARGE);
  return [
    {
      value: charges,
      label: charges === "1" ? "phone charge" : "phone charges",
      tip: `A charge takes about ${KWH_PER_CHARGE} kWh (US EPA).`,
    },
    {
      value: formatHours(kwh / KWH_PER_STREAMED_HOUR),
      label: "of video streaming",
      tip: `An hour takes about ${KWH_PER_STREAMED_HOUR} kWh, the screen included (IEA).`,
    },
    {
      value: formatDistance(grams / GRAMS_PER_CAR_KM),
      label: "by petrol car",
      tip: `An average petrol car puts out about ${GRAMS_PER_CAR_KM} g a kilometre (UK government, 2026).`,
    },
  ];
}

function byAgent(
  agents: readonly AgentUse[],
  today: Use,
  gramsOf: (use: Use) => number,
): Co2Agent[] {
  const open = agents
    .map((a) => ({ ...a, grams: gramsOf(a.use) }))
    .filter((a) => a.grams > 0)
    .toSorted((a, b) => b.grams - a.grams);
  if (open.length === 0) return [];
  const rest = Math.max(0, gramsOf(today) - open.reduce((sum, a) => sum + a.grams, 0));
  const top = Math.max(rest, open[0]?.grams ?? 0);
  const lines: Co2Agent[] = open.map((a) => ({
    address: a.address,
    pane: a.pane,
    name: a.name,
    value: formatGrams(a.grams),
    fraction: a.grams / top,
    tip: `${a.name}: ${formatGrams(a.grams)} · ${usedWords(a.use)} today`,
  }));
  // Next to nothing left over is rounding, not other use.
  if (rest >= 0.05) {
    lines.push({
      address: null,
      pane: null,
      name: "Closed, or outside Herdr",
      value: formatGrams(rest),
      fraction: rest / top,
      tip: "Sessions whose agent is closed, and Claude Code outside Herdr.",
    });
  }
  return lines;
}

/**
 * The CO₂ page from what days.json counted, on a power grid of `grid` grams
 * per kWh; `agents` are the ones open in Herdr, with what each used today.
 */
export function co2Model(
  h: Pick<History, "days" | "older" | "first" | "scanned">,
  agents: readonly AgentUse[],
  grid: number,
  now: number,
): Co2Model {
  if (!h.scanned) return { state: "counting", view: null };
  if (h.first === null) return { state: "nothing", view: null };
  const gramsOf = (use: Use) => (wattHours(use) * grid) / 1000;
  const key = dayKey(now);
  const today: Use = h.days[key] ?? noUse();
  const wh = wattHours(today);
  const grams = gramsOf(today);

  const bars = historyDays(h.days, now).map(({ from, totals, today: isToday }): Co2Bar => {
    const day = gramsOf(totals);
    const used =
      wattHours(totals) > 0 ? `${formatGrams(day)} · ${usedWords(totals)}` : "nothing used";
    return {
      label: String(new Date(from * 1000).getDate()),
      grams: day,
      today: isToday,
      tip: `${formatDate(from)}${isToday ? ", today" : ""}: ${used}`,
    };
  });
  const usedBars = bars.filter((b) => b.grams > 0);
  const average = usedBars.reduce((sum, b) => sum + b.grams, 0) / Math.max(1, usedBars.length);

  const month = noUse();
  const all = noUse();
  addUse(all, h.older);
  for (const [day, use] of Object.entries(h.days)) {
    addUse(all, use);
    if (day.slice(0, 7) === key.slice(0, 7)) addUse(month, use);
  }
  const gridName = GRIDS.find((g) => g.grams === grid)?.name ?? `a power grid of ${grid} g per kWh`;

  return {
    state: "ready",
    view: {
      today: formatGrams(grams),
      todayTip: `${usedWords(today)} so far today, at ${grid} g of CO₂ per kWh.`,
      bars,
      max: Math.max(Number.MIN_VALUE, ...bars.map((b) => b.grams)),
      average:
        usedBars.length === 0
          ? null
          : {
              text: `avg ${formatGrams(average)} a day`,
              tip: `The average of the ${usedBars.length === 1 ? "one day" : `${usedBars.length} days`} with any use in the last ${HISTORY_DAYS}.`,
            },
      totals: [
        // Counting that began this month makes both the same.
        ...(h.first.slice(0, 7) === key.slice(0, 7)
          ? []
          : [
              {
                value: formatGrams(gramsOf(month)),
                label: MONTH_NAMES[Number(key.slice(5, 7)) - 1] ?? "",
                tip: `${usedWords(month)} this month so far.`,
              },
            ]),
        {
          value: formatGrams(gramsOf(all)),
          label: since(h.first, key),
          tip: `${usedWords(all)}: everything Cockpit has counted.`,
        },
        {
          value: formatEnergy(wh),
          label: "Electricity today",
          tip: "In the data centre, its cooling included.",
        },
        {
          value: formatWater((wh / 1000) * LITRES_PER_KWH),
          label: "Water today",
          tip: `About ${LITRES_PER_KWH} litres per kWh, most of it to make the electricity (Berkeley Lab, for the US).`,
        },
      ],
      comparisons: wh > 0 ? comparisons(wh, grams) : [],
      agents: byAgent(agents, today, gramsOf),
      note: `An estimate from Watershed's 2026 numbers and ${gridName}. It could be a third of this, or double. Anthropic publishes no figures.`,
    },
  };
}
