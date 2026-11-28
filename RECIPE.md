# Cockpit

An instrument strip at the right end of Herdr's status bar for Claude Code usage: a speed
tape of tokens per minute against a red speed-limit line, fuel gauges for the 5-hour and
7-day limits, the focused agent's context, and warning lights. Clicking it opens a small
window with every instrument at full size, each agent's context and prompt cache, and
Settings, where every item can be switched on or off.

![Cockpit](preview.png)

## Installing it (for the agent doing it)

1. Copy `mods/cockpit` to `~/.config/herdr-app/mods/cockpit` (rename it if the name is
   taken) and run `herdr-app check` on it.
2. Tell the person: Cockpit runs `sh`, `tail`, `awk`, `wc`, `find`, `mkdir` and `hc`
   (only when they pick a model or effort in its header); reads
   `~/.claude/projects/**/*.jsonl` and `~/.claude/settings.json`; edits
   `~/.claude/settings.json` only when they connect it; and makes no network requests
   unless they turn on its STATUS light.
3. Open it and put it in the status bar: `herdr-app do mod.open '{"name":"cockpit"}'`
   (wait a second or two after copying), then `herdr-app do cockpit.setup`. On one of
   Herdr's own layouts this writes a copy with the strip (`main-cockpit`) and switches to
   it; on the person's own layout it adds the strip in place.
4. Ask before connecting Claude Code. With their yes, run `herdr-app do cockpit.connect`,
   or let them click Connect…, which previews the change to settings.json.
5. Offer `keys.json` (`ctrl-shift-g` opens the panel); ask before replacing a key they use.

## What you see

- **Strip** (30px high, 580px wide, Herdr's `chrome` background, a 1px `border` line on
  top, 11.8px `muted` text, numbers in Geist Mono). The instruments sit at the block's right
  end with a 1px divider just before them; room they don't need stays plain status bar.
  Left to right:
  - a gauge icon, a 46×5px speed tape, the speed ("18.4k/min", or "18%/h" as a share of
    the 5-hour limit per hour);
  - `5h` fuel: a 34×4px bar of what's left and the percent (green above 40%, amber below,
    red below 15%), then the glide-slope mark (▲ above the line that empties the window
    at its reset, ◆ on it, ▼ below), the range ("42m": how long it lasts at this speed,
    amber when that's before the reset, red under 30 minutes) and the reset ("↻4h41m");
  - `7d` fuel and its reset, `ctx 64%` for the focused agent;
  - spare fuel, green like a light: "spare 58%" when at least 40% of the 5-hour limit is
    left within 30 minutes of its reset (or of the 7-day one within a day), and this speed
    won't use it up (Settings → Fuel);
  - lit warning lights as a colored dot and a lowercase word ("wait"; HOLD adds when its
    agent goes on: "hold 16:40"); RUNAWAY, WAIT and HOLD jump to their agent when
    clicked, STATUS opens the status page.
  - Before Claude Code is connected: "connect Claude" in the accent color with a plug icon.
  - Smart strip (a setting): only the instrument that matters most right now. Quiet (a
    setting): only the icon and lit lights while no agent works.
- **Panel** (a 460px-wide window just above the strip, as tall as what it shows), top to bottom:
  - a 44px header bar with a divider below: gauge icon, "Cockpit", then the model and the
    effort as dropdowns ("Opus 5.5 ▾", "effort max ▾") and "updated 12s ago", all on one
    baseline, then settings (sliders) and close icon buttons. A dropdown lists Fable, Opus,
    Sonnet and Haiku, or auto, low, medium, high, xhigh and max, the current one ticked;
    picking one types `/model <alias>` or `/effort <level>` into that agent with `hc send`.
    While the agent waits on a question the list is disabled and says why;
  - speed: a 26px readout and its unit, the speed limit ("speed limit ≈ 22k", red) or
    "learning the speed limit", a 10px tape across the panel with round tick labels, then
    the range line ("Range 42m at this speed · resets in 4h 41m");
  - fuel: 5-hour and 7-day side by side, each with its value ("65% left"), a 6px bar, the
    reset and the pace ("empty by Sat at this pace", amber), or near a reset with fuel
    that would go unused, "58% to spare: use it before the reset" in green;
  - glide path: "Glide path · 5-hour" with "▲ 8 pts above" on the right, then a 64px chart
    from the window's opening to its reset: the dashed glide path, real use as a line with
    a light fill, a dot at now and a dashed projection at this speed (red when it empties
    before the reset), with the times underneath; and faintly, your usual window, with
    "· faster than usual" (or "as usual", "slower than usual") after the title;
  - the usual window: Cockpit samples the 5-hour limit as it's reported (when it moves,
    and every 5 minutes) into `data/cockpit/windows.json` (times and percentages only, the
    last 30 windows), and draws the median of the finished windows it saw from near their
    opening, once there are 3 (Settings → Panel → Usual window);
  - agents: column heads, then a row per Claude Code agent (40px, 8px corners, the focused
    one highlighted): a status dot, its name with "now doing" under it, and the chosen
    columns: context (bar and percent), prompt cache, speed, cost, lines changed, time. Up
    to six show; with more, only the rows scroll;
  - now doing: from the newest main-thread line of the agent's transcript: the tool it
    runs ("editing hub.ts", a Bash call's own description, "searching for TODO"), "writing
    a reply" or "thinking", with how long past a minute ("· 2m"); "waiting for you · 3m",
    "finished 4m ago", "idle for 25m" otherwise, and a stop at a limit ("resumes 16:40")
    first. Privacy mode leaves out names ("editing a file"). Off: 28px one-line rows;
  - a footer with a divider above: every enabled light as a pill, lit ones tinted.
- **Setup card** at the top of the panel until both are done: "Put Cockpit in your status
  bar" with Add, and "Connect Claude Code" with Connect…; each turns into a tick. An ×
  hides it (Settings → Panel → Setup card).
- **Settings** (in the same window): Claude Code's connection with Connect…/Disconnect…
  and a preview of the change; the status bar placement with Add or Remove; then switches and choices grouped as Status bar, Panel,
  Agent columns, Warning lights, Runaway/wait/status, Speed, Fuel, Context, Display and
  Refresh. Every row explains itself in a tooltip. Then the config file's path and
  "Reset to defaults".

## How it behaves

- The speed is tokens per minute over the last 2 minutes across every Claude Code session,
  counted once per message. "New" tokens leave out cache reads; Settings can count all
  tokens or output only.
- The speed limit is `(100 − used%) × tokens per point ÷ minutes to the reset`. Tokens per
  point come from the last hour while Cockpit watches, or else from the whole window since it
  opened (all transcript tokens since then ÷ used%), once the transcripts are read back to the
  window's start. Over the limit the tape and readout turn red; within 15% of it, amber.
- Range is `(100 − used%) × tokens per point ÷ speed`. The glide path is the straight line
  from 0% at the window's opening to 100% at its reset; within 5 points counts as on it.
- PACE lights when the average pace since a window opened (or the last 30 minutes, a
  setting) would empty it before it resets. CTX lights at 80% context (red at 90%). CACHE
  lights when the focused agent's prompt cache expires within a minute. FAST lights when a
  busy agent runs in fast mode. STALE lights when a working agent hasn't reported for 10
  minutes while Claude Code is connected. RUNAWAY lights when one agent's own speed,
  averaged over 15 minutes of non-stop work (it never waited for you), beats the speed limit
  (20k a minute until it's learned). WAIT lights when an agent has waited for you for 2
  minutes. HOLD lights when a usage limit stopped an agent (its row says "resumes 16:40").
  STATUS (off by default) lights when status.claude.com reports Claude Code or the
  Claude API degraded (amber) or down (red); it's read every 5 minutes.
- Resume at reset (on by default): Claude Code writes a limit's refusal into the transcript
  (`apiError: "usage_limit_reached"` with `resetsAt` and `rateLimitType`). When an agent's
  last main-thread turn is one, Cockpit types "continue" into it with `hc send` a minute
  after the reset, only within 30 minutes of it, never while the agent is blocked or
  working, at most twice (3 minutes apart). While a limit is 95% used or an agent waits,
  Cockpit keeps reading every 30 s even with Herdr's window hidden.
- Agent status dots: working amber, blocked red, done blue, idle a hollow ring.
- Fills and the limit line glide (native width and left transitions), as fast as the Bar
  animation setting says; nothing animates on a timer. Work pauses while the window is
  hidden (except for Resume at reset, above). The speed and bars refresh at the Refresh every setting while an agent works
  (every 30 s when none does); limits update the moment Claude Code reports them.
- Clicking the strip opens the panel; clicking it again closes it. The window can be dragged;
  its controls don't start a drag. Clicking an agent focuses its pane.
- When the 5-hour window resets, Claude Code drops it from idle sessions' status lines;
  Cockpit keeps the last window it saw (in `data/cockpit/limits.json`) and shows it full,
  "new window", until a session reports the next one.

## Built from

- **Layout:** a `row` in place of `status`: `workspace-status`, then `cockpit` with
  `props.role = "strip"`. The panel is `openOverlay({ kind: "window", key: "cockpit-panel",
  at, props: { role: "panel", window: true } })`; `mod.open` shows it as a dialog.
- **Mod:** `mods/cockpit/main.js` is built from TypeScript in `src/`. One shared engine
  (`src/host/hub.ts`) reads the data; one copy at a time owns it, and the others redraw when
  it publishes.
- **Data:**
  - `bin/cockpit-tap` (POSIX sh) wraps Claude Code's `statusLine.command`. It saves
    `{v, at, terminal: $HC_TERMINAL_ID, data}` to `~/.cache/herdr-cockpit/claude/<session>.json`
    (mode 600, atomic rename), then `exec`s the original command with the same stdin.
  - Cockpit watches that folder with `watchFolder`, and finds transcripts with
    `find ~/.claude/projects -name '*.jsonl' -mmin -305` (subagents' included, each counted
    toward its session). It reads new bytes with `tail -c +offset | awk`, keeping whole lines.
  - Status-line fields used: `rate_limits.five_hour`, `rate_limits.seven_day`,
    `context_window`, `prompt_cache`, `model`, `effort`, `fast_mode`, `cost` (USD, lines
    added and removed, API time), `session_id`, `transcript_path`.
  - STATUS only: `fetch("https://status.claude.com/api/v2/summary.json")` every 5 minutes.
- **Herdr functions:** `agents`, `focused`, `theme`, `settings`, `exec` (and `hc send` through
  it), `readTextFile`, `writeTextFile`, `watchFolder`, `openOverlay`, `closeOverlay`,
  `nextCommand`, `props`, `run("pane.focus")`, `checking`, `window`, `fetch`.
- **Commands:** `cockpit.panel`, `cockpit.settings`, `cockpit.connect`, `cockpit.disconnect`.
- **Settings file:** `~/.config/herdr-app/data/cockpit/config.json`, every setting written out.

## Watch out

- A popup opened from a key or the palette lands at the pointer, which may be outside
  the window: the panel is a `window` overlay with an explicit `at` instead.
- A window or dialog with no `height` is as tall as its content and follows it, but a
  window keeps its top edge where it opened and can't be moved by its mod. The strip
  places it from the panel's last measured height (give or take agents since); when the
  panel measures something else, it closes and opens again in the right place (not after
  it was dragged). The window has no `key`: a key remembers where it was last dropped
  (`windows.json`), even 2px off by a click, and then ignores `at`.
- Herdr's QuickJS has no `Intl`, `TextEncoder` or `structuredClone`, and
  `import.meta.url` is undefined. The mod finds its folder from a stack trace, falling back
  to `mods/cockpit`.
- `fs/promises` may only write under `~/.config/herdr-app`: the tap folder is made with
  `exec("mkdir")`, and `settings.json` is written with `writeTextFile` (compare-and-swap).
  A symlinked `settings.json` is written through its link.
- Claude Code repeats a message's usage on 2–4 transcript lines: count by message id.
- Rate limits reach the status line only after a session's first reply, and an idle session
  keeps rewriting old numbers: take the highest usage within a window, and a later reset
  over an earlier one. Once a window resets, every idle session leaves it out: remember the
  last window seen (saved in `data/cockpit/limits.json`) and show it full ("new window")
  rather than letting the gauge vanish.
- Herdr clips an element's children to a rectangle, not its rounded corners: give each fill
  at least its bar's height in width, keep marks off the round ends, and paint the overspeed
  stripes as the whole bar's pill with the part before the limit cut away.
- `items_baseline` doesn't line up text of different sizes. Align bottoms (`items_end`) and
  lift the smaller text by 0.454 × the size difference (Geist's metrics at GPUI's 1.618
  line height); measure on a `herdr-app shot`, since a row centred on a fractional pixel can
  round a pixel off.
- Typing into an agent (`hc send`) presses Enter: never do it while the agent is blocked on
  a question or permission, where Enter would answer it.
- status.claude.com lists every Claude product; most incidents (claude.ai, add-ins) don't
  touch Claude Code. By default STATUS watches only the "Claude Code" and "Claude API"
  components and the open incidents that name them.
- Keep what Cockpit writes private: the tap folder is 700 and its readings 600, and the
  settings.json backup is created empty under `umask 077` before `writeTextFile` fills it
  (a rewrite keeps a file's mode; a new file gets the default one).
- Readings are files any program of the person's could write: only read transcript paths
  they name that are `.jsonl` files inside `<claude>/projects/`.
- Connect must work without a settings.json (create it, only if it's still missing), and
  the panel answers commands itself while no strip shows.
- During development, the first key command after a hot reload can reach the old build;
  switch layouts away and back to start the mod fresh.

## Done when

- `herdr-app check mods/cockpit` passes and `pnpm verify` is green.
- The strip shows a moving speed while an agent works, and fuel gauges within a reply of
  connecting.
- Clicking the strip opens the panel above it; a second click closes it.
- Switching an item off in Settings removes it at once and writes `config.json`. Editing
  `config.json` by hand changes the strip within a second.
- Connect shows the change, writes a backup, and the person's status line still prints the
  same. Disconnect puts back the original command, byte for byte.
