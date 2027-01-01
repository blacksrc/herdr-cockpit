// Opens the built web demo (web/out) in Chrome and clicks through it: every
// page of the panel, at the side and in a window, the Logbook's year, a calendar
// of the Dates page, the status bar's sizes, every group of settings, every look
// of the speed bar and every theme. Fails on any error, on anything asked of another site, on a page
// that's wider than its window, on a text without a size (Herdr's own size for it
// doesn't follow its zoom), on a hover text that isn't in lines (Herdr shows it as
// it comes), on a control without a name for screen readers, and on parts
// that move to different places under one id. `CHROME` names the browser, if it isn't one of the usual.
// Run by CI, and before the demo goes online: `node scripts/check-web.ts`.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hoverText } from "../src/core/format.ts";

const BROWSERS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
/** Where GitHub Pages has the page. */
const PLACE = "/herdr-cockpit/";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
};
const out = fileURLToPath(new URL("../web/out/", import.meta.url));
const problems = new Set<string>();

const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  const file = path === PLACE ? "index.html" : path.slice(PLACE.length);
  try {
    if (!path.startsWith(PLACE)) throw new Error("not in the page's folder");
    const body = readFileSync(join(out, file));
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain" }).end(body);
  } catch {
    problems.add(`the page asks for ${path}, which isn't there`);
    response.writeHead(404).end();
  }
});
await new Promise<void>((done) => void server.listen(0, "127.0.0.1", done));
const listens = server.address();
const port = typeof listens === "object" ? listens?.port : null;
const site = `http://127.0.0.1:${port}${PLACE}`;

// ---- Chrome, over its DevTools protocol ---------------------------------------------

const browser =
  process.env.CHROME ?? BROWSERS.find((name) => spawnSync("which", [name]).status === 0);
if (browser === undefined) {
  console.error(`No ${BROWSERS.join(", ")} here: name your browser's program in CHROME.`);
  process.exit(1);
}
const profile = mkdtempSync(join(tmpdir(), "cockpit-web-"));
const chrome = spawn(
  browser,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    // GitHub's machines may not let Chrome have its sandbox. It opens only this page.
    ...(process.env.CI ? ["--no-sandbox"] : []),
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
const stopped = new Promise((done) => chrome.once("exit", done));

/** Ends the check: with what's wrong, or with what was fine. */
async function finish(fine: string): Promise<never> {
  chrome.kill();
  await stopped;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  for (const problem of problems) console.error(`✘ ${problem}`);
  if (problems.size === 0) console.log(fine);
  process.exit(problems.size === 0 ? 0 : 1);
}
setTimeout(() => {
  problems.add("the check takes longer than a minute");
  void finish("");
}, 60_000).unref();

const address = await new Promise<string>((found, failed) => {
  let said = "";
  chrome.stderr.on("data", (part: Buffer) => {
    said += part.toString();
    const at = /ws:\/\/\S+/.exec(said);
    if (at) found(at[0]);
  });
  void stopped.then(() => failed(new Error(`${browser} stopped: ${said}`)));
});
const socket = new WebSocket(address);
await new Promise((done) => socket.addEventListener("open", done, { once: true }));

/** What Chrome says something is: a value, an error or its words. */
interface Remote {
  value?: unknown;
  description?: string;
}
interface Thrown {
  text: string;
  exception?: Remote;
}
/** The parts of Chrome's answers and events that are read here. */
interface Message {
  id?: number;
  method?: string;
  error?: { message: string };
  result?: { targetId?: string; sessionId?: string; result?: Remote; exceptionDetails?: Thrown };
  params?: {
    type?: string;
    args?: Remote[];
    entry?: { level: string; text: string; url?: string };
    request?: { url: string };
    exceptionDetails?: Thrown;
  };
}
type Result = NonNullable<Message["result"]>;

const words = (e: Thrown): string => e.exception?.description ?? e.text;
let session: string | undefined;
let sent = 0;
const answers = new Map<number, (answer: Message) => void>();
async function send(method: string, params: object = {}): Promise<Result> {
  const id = ++sent;
  const answer = new Promise<Message>((done) => void answers.set(id, done));
  socket.send(JSON.stringify({ id, method, params, sessionId: session }));
  const { result, error } = await answer;
  if (error) problems.add(`Chrome's ${method}: ${error.message}`);
  return result ?? {};
}
socket.addEventListener("message", ({ data }) => {
  const message: Message = JSON.parse(String(data));
  if (message.id !== undefined) answers.get(message.id)?.(message);
  const { type, args = [], entry, request, exceptionDetails } = message.params ?? {};
  if (exceptionDetails) problems.add(words(exceptionDetails));
  if (type === "error" && message.method === "Runtime.consoleAPICalled")
    problems.add(args.map((a) => a.description ?? String(a.value)).join(" "));
  if (entry?.level === "error") problems.add(`${entry.text} ${entry.url ?? ""}`);
  if (request && !request.url.startsWith(site) && !request.url.startsWith("data:"))
    problems.add(`the page asks for ${request.url}`);
});

// ---- the page -----------------------------------------------------------------------

/** The value of `code` in the page. */
async function ask(code: string): Promise<unknown> {
  const answer = await send("Runtime.evaluate", { expression: code, returnByValue: true });
  if (answer.exceptionDetails) throw new Error(`${code}: ${words(answer.exceptionDetails)}`);
  return answer.result?.value;
}
const askText = async (code: string): Promise<string> => String(await ask(code));
async function askList(code: string): Promise<string[]> {
  const list = await ask(code);
  return Array.isArray(list) ? list.map(String) : [];
}
/** Waits until `code` is true in the page. */
async function until(what: string, code: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if ((await ask(code)) === true) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`it doesn't come: ${what}`);
}
const SIDE = "#column:not([hidden])";
const WINDOW = ".window";
/** Where Cockpit's panel is: the column at the side, or a window. */
let place = SIDE;
/** The part of the panel that Cockpit calls `id`. */
const part = (id: string): string => `document.querySelector('${place} [data-id="${id}"]')`;
/** What an element shows: its texts, without those that are only for a screen reader. */
const shown = (element: string): string =>
  `[...(${element}?.querySelectorAll("[aria-hidden]") ?? [])].map((e) => e.textContent).join("")`;
const text = (id: string): Promise<string> => askText(shown(part(id)));
/** The names of the parts that start with `start`. */
const all = (start: string, and = ""): Promise<string[]> =>
  askList(
    `[...document.querySelectorAll('${place} [data-id^="${start}"]${and}')].map((e) => e.dataset.id)`,
  );
const titled = (title: string): string =>
  `${shown(`(${part("panel-header")} ?? ${part("settings-header")})`)}.startsWith(${JSON.stringify(title)})`;
/** One panel is open, in its place. Cockpit opens the next one before it closes this one. */
const alone = (): string =>
  `document.querySelectorAll("${SIDE}, ${WINDOW}").length === 1 && !!document.querySelector("${place}")`;
/** The texts, in the panel and the status bar, that nothing around them gives a size. */
const sizeless = (): string =>
  `[...document.querySelectorAll("${place}, #strip")].flatMap((root) =>
    [...root.querySelectorAll("*")]
      .filter((e) => e.ariaHidden && e.textContent.trim())
      .filter((e) => { while (e !== root && !e.style.fontSize) e = e.parentElement; return e === root; })
      .map((e) => e.textContent))`;
/**
 * What takes clicks, in the panel and the status bar, but has no button with a
 * name in it. A day of the Logbook's year has none: its month says the sum.
 */
const nameless = (): string =>
  `[...document.querySelectorAll("${place} .k, #strip .k")]
    .filter((e) => e.style.cursor === "pointer" && !/^(log-day-2|dropdown-)/.test(e.dataset.id))
    .filter((e) => !(e.matches("button") ? e : e.querySelector("button"))?.ariaLabel)
    .map((e) => e.dataset.id ?? e.textContent)`;
/**
 * The ids that moving parts share although they go to different places. Herdr
 * has one motion for an id, so all of them would end up where the last one goes.
 */
const mixedUp = (): string =>
  `Object.entries(Object.groupBy(
      [...document.querySelectorAll("${place} [data-id], #strip [data-id]")].filter((e) => e.style.transition),
      (e) => e.dataset.id))
    .filter(([, same]) => new Set(same.map((e) =>
      e.style.transitionProperty.split(", ").map((side) => e.style[side]).join())).size > 1)
    .map(([id]) => id)`;
const hoverTexts = (): Promise<string[]> =>
  askList(`[...document.querySelectorAll("[data-tip]")].map((e) => e.dataset.tip)`);
/** Clicks a part and waits until `then` is true, in the place the panel has by then. */
async function click(id: string, then: () => string, to = place): Promise<void> {
  await ask(`${part(id)}.click()`);
  place = to;
  await until(`what a click on ${id} shows`, `${alone()} && ${then()}`);
  for (const said of await askList(sizeless())) problems.add(`"${said}" has no text size`);
  for (const control of await askList(nameless()))
    problems.add(`${control} has no name for screen readers`);
  for (const shared of await askList(mixedUp()))
    problems.add(`${shared} is the id of parts that move to different places`);
  for (const said of await hoverTexts())
    if (said.split("\n").some((line) => hoverText(line) !== line))
      problems.add(`the hover text "${said}" isn't in lines`);
}
/** Where the middle of an element is, for the mouse. */
async function middleOf(element: string): Promise<{ x?: number; y?: number }> {
  const middle = `(({ x, y, width, height }) => [x + width / 2, y + height / 2])(${element}.getBoundingClientRect())`;
  const [x, y] = (await askList(middle)).map(Number);
  return { x, y };
}
/** A press in the middle of an element, for what looks at where it was pressed, or with which button. */
async function press(element: string, button: "left" | "right" = "left"): Promise<void> {
  const at = await middleOf(element);
  for (const type of ["mousePressed", "mouseReleased"])
    await send("Input.dispatchMouseEvent", { type, ...at, button, clickCount: 1 });
}
/** Points at a part with a hover text of several lines: its label shows them as they are. */
async function pointAt(id: string): Promise<void> {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...(await middleOf(part(id))) });
  const tip = `document.getElementById("tip")`;
  await until(
    `the hover text of ${id}`,
    `!${tip}.hidden && ${tip}.textContent === ${part(id)}.dataset.tip`,
  );
  const lines = await askText(
    `Math.round((${tip}.clientHeight - 10) / parseFloat(getComputedStyle(${tip}).lineHeight))`,
  );
  const said = await askText(`${tip}.textContent`);
  if (Number(lines) !== said.split("\n").length)
    problems.add(`the hover text "${said}" shows in ${lines} lines`);
}
/** On Claude's page: what closes the open list of models, and of efforts. */
async function openLists(): Promise<void> {
  await click("menu-claude", () => titled(""));
  for (const kind of ["model", "effort"]) {
    const list = part(`dropdown-${kind}`);
    const closers: Record<string, () => Promise<unknown>> = {
      Escape: () => send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape" }),
      "a press next to it": () => press(part("menu-claude")),
      "a press outside the panel": () => press(`document.getElementById("term")`),
    };
    for (const [what, close] of Object.entries(closers)) {
      await click(`header-${kind}`, () => `!!${list}`);
      await close();
      await until(`the end of the ${kind} list, by ${what}`, `!${list}`);
    }
  }
}
/** In the Logbook: all twelve months, a day of them by itself, and a project. */
async function lookBack(): Promise<void> {
  await click("menu-logbook", () => titled("Logbook"));
  await pointAt("log-title");
  const months = `document.querySelectorAll('${place} [data-id^="log-month-"]').length`;
  await click("log-whole", () => `${months} === 12`);
  const [day = "a day with use"] = await all("log-day-", '[data-tip*="new tokens"]');
  await press(part(day));
  await until(`the day that was pressed, ${day}`, `!!${part("log-day")}`);
  await click("log-day", () => `!${part("log-day")}`);
  const [project = "a project"] = await all("log-row-/");
  await click(project, () => `!!${part("log-back")}`);
}
/** In Settings → Dates: a calendar that isn't picked yet, which then has its lane on the Dates page. */
async function pickCalendar(): Promise<void> {
  const lanes = async (): Promise<string[]> => {
    await click("menu-dates", () => titled("Dates"));
    return all("dates-lane-");
  };
  const before = await lanes();
  const lane = "dates-lane-czech";
  if (before.includes(lane)) problems.add(`${lane} is there before it's picked`);
  await click("menu-settings", () => titled("Settings"));
  await click("group-dates", () => titled("Dates"));
  const picked = `parseInt(${shown(part("calendars"))})`;
  const count = Number(await ask(picked));
  await click("set-calendars.czech", () => `${picked} === ${count + 1}`);
  const after = await lanes();
  if (!after.includes(lane) || after.length !== before.length + 1)
    problems.add(`with ${lane} picked the lanes are ${after.join(", ")}`);
}
const inBar = (id: string): string => `document.querySelector('#strip [data-id="strip-${id}"]')`;
/** Whether a switch in Settings is on. */
const on = (path: string): string =>
  `${part(`set-${path}`)}.querySelector("button").ariaChecked === "true"`;
/** In the status bar: what a right click hides, and brings back; in Settings, its sizes and their picture. */
async function setBar(): Promise<void> {
  const week = inBar("sevenDay");
  const note = `document.querySelector(".note")`;
  await press(week, "right");
  await until("the 7-day limit gone by a right click, and a note", `!${week} && !!${note}`);
  await ask(`${note}.click()`);
  await until("the 7-day limit back by the note", `!!${week} && !${note}`);
  await click("menu-settings", () => titled("Settings"));
  await click("group-bar", () => titled("Status bar"));
  // What each size has that the one before didn't; the last is the sample's own again.
  for (const [i, path] of ["strip.fiveHour", "strip.sevenDay", "strip.glide"].entries()) {
    await click(`bar-size-${i}`, () => `${on(path)} && !!${part("picture-fiveHour")}`);
    const more = ["strip.sevenDay", "strip.glide"].slice(i);
    for (const other of more)
      if ((await ask(on(other))) === true) problems.add(`size ${i} of the bar has ${other}`);
  }
  await click("bar-size-3", () => `!(${on("strip.glide")}) && ${on("co2.strip")}`);
  const live = await askList(
    `[...document.querySelectorAll('${place} [data-id^="picture-"]')].filter((e) => e.style.cursor === "pointer").map((e) => e.dataset.id)`,
  );
  for (const id of live) problems.add(`${id} takes clicks, but is only a picture`);
}
/** Goes through the menu, and returns its pages. */
async function turnPages(): Promise<string[]> {
  const pages = await all("menu-");
  for (const page of pages) {
    // Settings is a gear: its hover text says its name.
    const name = (await text(page)) || (await askText(`${part(page)}.dataset.tip`));
    const title = page === "menu-claude" ? "" : name;
    await click(page, () => titled(title));
  }
  return pages;
}

async function open(width: number, theme: string): Promise<void> {
  const size = { width, height: 900, deviceScaleFactor: 1, mobile: false };
  await send("Emulation.setDeviceMetricsOverride", size);
  await send("Page.navigate", { url: `${site}?theme=${theme}` });
  await until(`the panel, on a page of ${width} px`, `!!${part("panel-speed")}`);
  if (await ask("document.documentElement.scrollWidth > innerWidth"))
    problems.add(`at ${width} px the page is wider than its window`);
}

async function check(): Promise<string> {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  session = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  for (const domain of ["Runtime", "Log", "Network", "Page"]) await send(`${domain}.enable`);

  await open(390, "paper");
  await open(1440, "ink");
  const strip = `document.getElementById("strip").textContent`;
  const before = await askText(strip);

  const pages = await turnPages();
  await openLists();
  await lookBack();
  await pickCalendar();
  await setBar();
  await click("menu-settings", () => titled("Settings"));
  const groups = await all("group-");
  for (const group of groups) {
    const row = await text(group);
    await click(group, () => `!!${part("back")}`);
    const title = await text("settings-header");
    if (!row.startsWith(title)) problems.add(`${group} opens ${title}`);
    await click("back", () => titled("Settings"));
  }

  await click("group-speed", () => titled("Speed"));
  // A look's tile says its name under its picture, which can have letters of its own.
  const surprise = "style-surprise";
  const tiles = (await all("style-", "[data-tip]")).filter((id) => id !== surprise);
  const looks = await Promise.all(tiles.map(text));
  const bar = `document.querySelector('${place} [data-tip*=". Click for the next "]')`;
  /** Clicks on the speed bar until a look comes again, and counts them. */
  const turnLooks = async (): Promise<number> => {
    const seen = new Set<string>();
    for (;;) {
      const tip = await askText(`${bar}.dataset.tip`);
      const name = tip.slice(0, tip.indexOf(". Click")).replace("Today's surprise: ", "");
      if (seen.has(name)) return seen.size;
      seen.add(name);
      if (!looks.some((tile) => tile.endsWith(name)))
        problems.add(`Settings doesn't have the look "${name}"`);
      await ask(`${bar}.click()`);
      await until(`the look after ${name}`, `${bar}.dataset.tip !== ${JSON.stringify(tip)}`);
    }
  };
  await click("menu-claude", () => `!!${bar}`);
  const clicked = await turnLooks();
  if (clicked !== looks.length) problems.add(`clicks show ${clicked} of ${looks.length} looks`);
  // With "Surprise me" they go through those that move: all but the plain bar.
  await click("menu-settings", () => titled("Settings"));
  await click("group-speed", () => titled("Speed"));
  await click(surprise, () => `${shown(part(surprise))}.includes("today it's")`);
  await click("menu-claude", () => `${bar}?.dataset.tip.startsWith("Today's surprise")`);
  const surprises = await turnLooks();
  if (surprises !== looks.length - 1) problems.add(`"Surprise me" has ${surprises} looks`);

  await ask(`${part("close-panel")}.click()`);
  await until("the column's end", `!document.querySelector("${place}")`);
  await ask(`document.querySelector('#strip [data-id="strip-speed"]').click()`);
  await until("the column, from the status bar", `${alone()} && !!${bar}`);
  for (const [choice, to] of [
    ["set-panel.place-1", WINDOW],
    ["set-panel.place-0", SIDE],
  ] as const) {
    await click("menu-settings", () => titled("Settings"));
    await click("group-general", () => titled("General"));
    await click(choice, () => titled("General"), to);
    await turnPages();
  }

  const themes = await askList(
    `[...document.querySelectorAll("#themes button")].map((b) => (b.click(), b.textContent))`,
  );
  await until("other numbers in the status bar", `${strip} !== ${JSON.stringify(before)}`);
  for (const [what, found] of Object.entries({ pages, groups, looks, themes }))
    if (found.length < 5) problems.add(`only ${found.length} ${what}`);
  return `${pages.length} pages, ${groups.length} groups of settings, ${looks.length} looks, ${themes.length} themes`;
}
await check().then(
  (seen) => finish(`The web demo works: ${seen}, no errors.`),
  (e: unknown) => {
    problems.add(e instanceof Error ? e.message : String(e));
    return finish("");
  },
);
