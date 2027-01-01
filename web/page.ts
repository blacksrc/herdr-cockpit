// The page around Cockpit: a drawing of Herdr's window in Herdr's own colors,
// and the visitor's controls for the speed and the theme.

import { command, setTheme, start, stretch } from "herdr";
import mod from "../mods/cockpit/mod.json";
import Cockpit from "../src/main.ts";
import { begin, pick, speed } from "./sample.ts";
import themes from "./themes.json";

function find<E extends HTMLElement>(id: string, kind: new () => E): E {
  const el = document.getElementById(id);
  if (!(el instanceof kind)) throw new Error(`the page has no #${id}`);
  return el;
}
const $ = (id: string): HTMLElement => find(id, HTMLElement);
const [stage, screen, pace] = [$("stage"), $("screen"), find("pace", HTMLInputElement)];

// ---- Herdr's themes ---------------------------------------------------------------

type Theme = keyof typeof themes;
const NAMES: Record<Theme, string> = {
  ink: "Ink",
  graphite: "Graphite",
  moss: "Moss",
  "atom-one-dark": "Atom",
  paper: "Paper",
};
const isTheme = (name: string | null | undefined): name is Theme =>
  !!name && Object.hasOwn(NAMES, name);

/** Puts a theme on Cockpit, Herdr's window and the page around it. */
function wear(name: Theme): void {
  const colors = themes[name];
  setTheme(colors);
  const light = name === "paper";
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(colors)) root.setProperty(`--${k}`, v);
  root.setProperty(
    "--ground",
    light ? "#e9e8e3" : `color-mix(in srgb, ${colors.chrome} 55%, #000)`,
  );
  root.setProperty("--shade", light ? "#0002" : "#0007");
  root.setProperty("color-scheme", light ? "light" : "dark");
  for (const b of $("themes").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b.dataset.name === name));
}
$("themes").innerHTML = Object.entries(NAMES)
  .map(([id, name]) => `<button data-name="${id}">${name}</button>`)
  .join("");

const asked = new URLSearchParams(location.search);
const wanted = asked.get("theme");
/** The theme the visitor picked. Until then the page is light or dark as their computer is. */
let chosen: Theme | null = isTheme(wanted) ? wanted : null;
const light = matchMedia("(prefers-color-scheme: light)");
const follow = (): void => wear(chosen ?? (light.matches ? "paper" : "ink"));
light.addEventListener("change", follow);
$("themes").addEventListener("click", (e) => {
  const name = e.target instanceof HTMLElement ? e.target.dataset.name : null;
  if (!isTheme(name)) return;
  chosen = name;
  follow();
});

// ---- the window's size --------------------------------------------------------------

/**
 * As wide as the page and as high as fits below the title; on a phone a small
 * window, made smaller, that Cockpit's column fills.
 */
function fit(): void {
  const room = stage.clientWidth;
  const scale = room < 640 ? room / 480 : 1;
  const width = room / scale;
  const height = Math.round(Math.min(880, Math.max(680, (innerHeight - 170) / scale)));
  screen.style.width = `${width}px`;
  screen.style.height = `${height}px`;
  screen.style.transform = scale === 1 ? "" : `scale(${scale})`;
  stage.style.height = `${height * scale}px`;
  screen.classList.toggle("narrow", width < 1000);
  screen.classList.toggle("small", scale !== 1);
}
addEventListener("resize", fit);

// ---- Herdr's hover labels -------------------------------------------------------------

const tip = $("tip");
let over: HTMLElement | null = null;
let soon: ReturnType<typeof setTimeout> | undefined;
function quiet(): void {
  clearTimeout(soon);
  tip.hidden = true;
}
function label(el: HTMLElement): void {
  tip.textContent = el.dataset.tip ?? "";
  tip.hidden = false;
  const around = screen.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const scale = around.width / screen.offsetWidth;
  const middle = (box.left + box.width / 2 - around.left) / scale - tip.offsetWidth / 2;
  const bottom = (box.bottom - around.top) / scale + 6;
  const fits = bottom + tip.offsetHeight < screen.offsetHeight - 4;
  const above = (box.top - around.top) / scale - 6 - tip.offsetHeight;
  const most = screen.offsetWidth - tip.offsetWidth - 6;
  tip.style.left = `${Math.max(6, Math.min(most, middle))}px`;
  tip.style.top = `${fits ? bottom : above}px`;
}
screen.addEventListener("pointerover", (e) => {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null;
  if (el === over || e.pointerType === "touch") return;
  over = el;
  quiet();
  if (el !== null) soon = setTimeout(() => el.isConnected && label(el), 500);
});
screen.addEventListener("pointerdown", quiet);
screen.addEventListener("pointerleave", () => {
  over = null;
  quiet();
});

// ---- the terminal and the agents, drawn --------------------------------------------------

const SESSION = `<s>&gt;</s> Move the auth checks out of the routes into one middleware

<u>●</u> I'll read what the routes do today, then move the checks.

<u>●</u> Read(src/routes.ts)
  <s>⎿  214 lines</s>

<u>●</u> Update(src/routes.ts)
  <s>⎿  6 lines added, 23 removed</s>
     <s>38</s>  router.get("/orders", async (req, res) =&gt; {
     <s>39</s><del> -  const user = await userOf(req);              </del>
     <s>40</s><del> -  if (!user) return res.status(401).end();     </del>
     <s>41</s><ins> +  const { user } = req;                        </ins>
     <s>42</s>    res.json(await orders.of(user));

<u>●</u> Write(src/middleware/auth.ts)
  <s>⎿  31 lines</s>

`;
const began = Date.now() - 134_000;
const AGENTS = [
  { space: "shop-api", name: "test-runner", light: "needs" },
  { space: "shop-api", name: "api-refactor", light: "busy", shown: true },
  { space: "website", name: "landing-page", light: "busy" },
  { space: "shop-api", name: "db-migrations", light: "over" },
  { space: "website", name: "docs-site", light: "rest" },
];
$("crew").innerHTML = AGENTS.map(
  (a) =>
    `<li class="${a.shown ? "on" : ""}"><b>${a.space}</b><span>· ${a.name}</span><i class="${a.light}"></i></li>`,
).join("");

/** What follows the speed: the terminal's last line, the slider and its number. */
function tell(): void {
  const perMin = speed();
  const seconds = Math.floor((Date.now() - began) / 1000);
  const time = `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const now =
    perMin > 0
      ? `<q>✻ Moving the checks…</q> <s>(${time} · esc to interrupt)</s>`
      : "<s>Waiting for you.</s>";
  $("term").innerHTML = `${SESSION}${now}\n\n<s>&gt;</s> `;
  screen.classList.toggle("still", perMin === 0);
  if (drifting) pace.value = String(perMin);
  $("pace-now").textContent =
    perMin === 0 ? "nobody works" : `${(perMin / 1000).toFixed(1)}k / min`;
}

// ---- the visitor's controls -----------------------------------------------------------------

/** The speed goes up and down by itself. */
let drifting = true;
function drift(on: boolean): void {
  drifting = on;
  $("drift").setAttribute("aria-pressed", String(on));
  pick(on ? null : Number(pace.value));
  tell();
}
pace.addEventListener("input", () => drift(false));
$("drift").addEventListener("click", () => drift(!drifting));

$("copy").addEventListener("click", () => {
  const said = (text: string): void => void ($("copy").textContent = text);
  navigator.clipboard.writeText($("command").textContent ?? "").then(
    () => said("Copied"),
    // Not allowed here: the command is selected, ready for the visitor's own copy.
    () => getSelection()?.selectAllChildren($("command")),
  );
  setTimeout(() => said("Copy"), 2500);
});

// ---- Cockpit itself ---------------------------------------------------------------------------

fit();
begin(mod.version, screen.clientWidth);
follow();
start(Cockpit, screen, { strip: $("strip"), side: $("column") });
// A right click in the status bar is Cockpit's.
$("strip").addEventListener("contextmenu", (e) => e.preventDefault());
stretch($("edge"), "side");
tell();
setInterval(tell, 1000);
// `?open=network` and so on: one of Cockpit's own commands, to start with.
const first = asked.get("open");
if (first !== null) setTimeout(() => command(first), 500);
