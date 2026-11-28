# Cockpit for Herdr

Instruments for your Claude Code agents, in [Herdr](https://herdr.dev)'s status bar: a
speed tape with a speed limit, fuel gauges for your usage limits, and warning lights.

![Cockpit's panel above its strip in Herdr's status bar (sample data)](preview.png)

## What you get

**In the status bar.** Click it to open the panel.

```
◔ ━━━╱╱╱ 12.4k/min   5h ━━━ 74% ▲ 42m ↻4h41m   7d ━━━ 66% ↻Thu   ctx 28%   ● wait
```

- **Speed:** how many tokens a minute your agents use, against a red **speed limit**,
  the pace that would use exactly what's left of your 5-hour limit by its reset. Past
  it, the tape turns to red stripes, like an aircraft's overspeed band.
- **5h and 7d:** what's left of your 5-hour and weekly limits. After the 5-hour gauge
  come the **glide-slope mark** (▲ burning too fast, ◆ on pace, ▼ fuel to spare), the
  **range** (how long the 5-hour limit lasts at this speed) and the time to its reset.
- **ctx:** how full the focused agent's context window is.
- **Warning lights,** shown only while they're on (see below).

**In the panel:** every instrument at full size, a chart of the 5-hour window against
its glide path, and a row for each agent with its context and prompt cache (and,
if you like, its speed, cost, lines changed and time). Click an agent to jump to it.
Click the model or effort in the panel's header to change them.

## Install

You need the [Herdr desktop app](https://herdr.dev) (0.1.18 or later) and Claude Code,
on Linux or macOS. The usage limits need a Pro, Max or Ultra plan; with an API key you
get everything except the limits.

### The easy way: ask your agent

In Herdr, tell your agent:

> Install the Herdr mod github.com/blacksrc/herdr-cockpit in my status bar

It follows [`RECIPE.md`](RECIPE.md): it copies the mod, adds the strip to a copy of
your layout, and asks you before connecting Claude Code.

### By hand

**1. Copy the mod into Herdr.**

```sh
git clone https://github.com/blacksrc/herdr-cockpit
cp -R herdr-cockpit/mods/cockpit ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/cockpit
```

**2. Put it in your status bar.** Make your own copy of Herdr's main layout:

```sh
herdr-app do layout.clone '{"name":"main","as":"main-cockpit"}'
```

Open `~/.config/herdr-app/layouts/main-cockpit.json`, find the block whose `"id"` is
`"status"`, and replace it with this row: Herdr's own status on the left, Cockpit on
the right.

```json
{
  "id": "status",
  "type": "row",
  "size": { "px": 30 },
  "resizable": false,
  "children": [
    { "id": "status-herdr", "type": "block", "content": { "mod": "workspace-status" } },
    {
      "id": "cockpit",
      "type": "block",
      "size": { "px": 580 },
      "content": { "mod": "cockpit", "props": { "role": "strip" } }
    }
  ]
}
```

Then switch to it:

```sh
herdr-app do layout.switch '{"name":"main-cockpit"}'
```

**3. Connect Claude Code.** Click the strip, open Settings (the sliders icon) and
choose **Connect…**. Cockpit shows you the exact change to `~/.claude/settings.json`
before making it, and keeps a backup next to it. Each Claude Code session starts
reporting at its next reply.

**Optional: a key.** Merge [`keys.json`](keys.json) into `~/.config/herdr-app/keys.json`
to open the panel with `ctrl-shift-g`.

## Use

- **Hover** over anything for what it means. Every setting explains itself on hover.
- **Settings** are behind the sliders icon in the panel. They're saved to
  `~/.config/herdr-app/data/cockpit/config.json`, which you can also edit; changes apply
  at once.
- **Change an agent's model or effort:** click "Opus 5.5" or "effort max" in the panel's
  header and pick one. Cockpit types `/model sonnet` or `/effort high` into that agent's
  prompt through Herdr (`hc send`), which holds it while you're typing there. While the
  agent is waiting on a question, Cockpit doesn't type anything: pressing Enter there
  would answer it.

### Warning lights

| Light   | Comes on when                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------- |
| PACE    | At the average pace since its window opened, a limit runs dry before it resets                 |
| CTX     | The agent's context is nearly full (80% by default)                                            |
| CACHE   | The focused agent's prompt cache expires within a minute                                       |
| FAST    | An agent runs in fast mode                                                                     |
| STALE   | A working agent hasn't reported to Cockpit for 10 minutes                                      |
| RUNAWAY | One agent alone burns faster than the speed limit for 15 minutes without once stopping for you |
| WAIT    | An agent has waited for you for 2 minutes                                                      |
| STATUS  | [status.claude.com](https://status.claude.com) reports a problem with Claude Code or the API   |

Click RUNAWAY or WAIT to jump to that agent, and STATUS to open the status page.
STATUS is off until you turn it on in Settings, because it's the only thing in
Cockpit that uses the network.

### Commands

From the command palette, a key, or a shell:

```sh
herdr-app do cockpit.panel        # open or close the panel
herdr-app do cockpit.settings     # open Settings
herdr-app do cockpit.connect      # connect Claude Code without asking (for an agent installing it)
herdr-app do cockpit.disconnect
```

<details>
<summary><b>Every setting</b></summary>

All of these are in Settings, except the ones marked as file settings in Advanced.
An invalid value in `config.json` falls back to its default, and Settings lists the
problem.

| Setting                      | Default       | What it does                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Status bar**               |               |                                                                                                                                                                                                                                                                                                  |
| `strip.speed`                | `true`        | Speed tape: Your token speed in the status bar: a small tape with the speed limit marked in red, and the number beside it.                                                                                                                                                                       |
| `strip.range`                | `true`        | Range: How long the 5-hour limit lasts at your current speed, next to the 5h gauge: amber when it runs out before the reset, red under 30 minutes.                                                                                                                                               |
| `strip.fiveHour`             | `true`        | 5-hour fuel: How much of the 5-hour usage limit is left, as a small bar and a percentage.                                                                                                                                                                                                        |
| `strip.glide`                | `true`        | Glide-slope mark: A mark after the 5-hour percentage: ◆ on pace to last exactly until the reset, ▲ above that line (burning too fast), ▼ below it (fuel to spare).                                                                                                                               |
| `strip.sevenDay`             | `true`        | 7-day fuel: How much of the weekly usage limit is left. It's the first gauge to go when the status bar is narrow.                                                                                                                                                                                |
| `strip.context`              | `true`        | Context: How full the agent's context window is (see Context below for which agent).                                                                                                                                                                                                             |
| `strip.lights`               | `true`        | Warning lights: Warning lights that are on, as colored dots with a word. Lights that are off never show in the status bar.                                                                                                                                                                       |
| `strip.resetTimes`           | `false`       | Time to reset: When each limit refills, after its gauge (↻3h12m). Dropped first when the status bar is narrow.                                                                                                                                                                                   |
| `strip.smart`                | `false`       | Smart strip: One instrument instead of all of them: whichever matters most right now. The speed normally; the 5-hour fuel when it runs low; the context when it's nearly full. Warning lights still show.                                                                                        |
| `strip.quiet`                | `false`       | Quiet while idle: While no agent is working, the status bar shows only the gauge icon and any warning lights that are on.                                                                                                                                                                        |
| **Panel**                    |               |                                                                                                                                                                                                                                                                                                  |
| `panel.speed`                | `true`        | Speed tape: The big speed readout and tape, with the speed limit line and its scale.                                                                                                                                                                                                             |
| `panel.range`                | `true`        | Range: A line under the tape: how long the 5-hour limit lasts at this speed, and when it resets.                                                                                                                                                                                                 |
| `panel.fuel`                 | `true`        | Fuel gauges: The 5-hour and 7-day limits side by side, with their reset times and run-dry estimates.                                                                                                                                                                                             |
| `panel.glide`                | `true`        | Glide path chart: A chart of the 5-hour window: your real use against the straight line that would empty it exactly at the reset, with where this speed takes you.                                                                                                                               |
| `panel.agents`               | `true`        | Agents: Every Claude Code agent in Herdr, one row each. Click a row to jump to its pane.                                                                                                                                                                                                         |
| `panel.lights`               | `true`        | Warning lights: Every warning light at the bottom of the panel, lit or dark, so you can see what's being watched.                                                                                                                                                                                |
| **Agent columns**            |               |                                                                                                                                                                                                                                                                                                  |
| `agents.context`             | `true`        | Context: How full each agent's context window is, as a bar and a percentage.                                                                                                                                                                                                                     |
| `agents.cache`               | `true`        | Prompt cache: How long each agent's prompt cache stays warm. Replying after it goes cold re-reads the whole context.                                                                                                                                                                             |
| `agents.speed`               | `false`       | Speed: Each agent's own tokens per minute, so the one burning the most stands out.                                                                                                                                                                                                               |
| `agents.cost`                | `false`       | Cost: What each session would cost at API prices, as Claude Code estimates it. On Pro and Max plans you don't pay this; it shows what your plan is worth.                                                                                                                                        |
| `agents.lines`               | `false`       | Lines changed: Lines each session added and removed (+1.2k −340), as Claude Code counts them.                                                                                                                                                                                                    |
| `agents.time`                | `false`       | Time: How long Claude has spent generating in each session (its API time), not counting the time it waited for you.                                                                                                                                                                              |
| `agents.sort`                | `"focus"`     | Sort by: The agents' order: the focused one first, then those at work, then idle ones; or by speed or context (highest first); or by name. ("focus", "speed", "context", "name")                                                                                                                 |
| **Warning lights**           |               |                                                                                                                                                                                                                                                                                                  |
| `lights.pace`                | `true`        | PACE: At the average pace since a limit's window opened, it runs dry before it resets.                                                                                                                                                                                                           |
| `lights.context`             | `true`        | CTX: The agent's context is nearly full (see Context below for the threshold). Claude Code compacts or stops soon after.                                                                                                                                                                         |
| `lights.cache`               | `true`        | CACHE: The focused agent's prompt cache expires within a minute. Reply before then and the next turn is cheap; after, it re-reads the whole context.                                                                                                                                             |
| `lights.fast`                | `true`        | FAST: An agent runs in fast mode, which costs more per token.                                                                                                                                                                                                                                    |
| `lights.stale`               | `true`        | STALE: A working agent hasn't reported to Cockpit for 10 minutes. A project's own statusLine setting can bypass Cockpit's tap.                                                                                                                                                                   |
| `lights.runaway`             | `true`        | RUNAWAY: One agent, by itself, has burned faster than the speed limit (or the rate set below) for a stretch of non-stop work, without once stopping to wait for you. Click it to jump to that agent.                                                                                             |
| `lights.wait`                | `true`        | WAIT: An agent has been waiting for you (a question or a permission) for longer than the time set below. Click it to jump to that agent.                                                                                                                                                         |
| `lights.status`              | `false`       | STATUS: Claude's status page reports a problem. Cockpit reads status.claude.com every 5 minutes for this; it's the only network request Cockpit makes, and it sends nothing about you. Off until you turn it on. Click the light to open the page.                                               |
| **Runaway, wait and status** |               |                                                                                                                                                                                                                                                                                                  |
| `runaway.over`               | `"limit"`     | Runaway above: How fast one agent must burn to count as a runaway: faster than the speed limit (20k tokens per minute until the limit is learned), or a fixed rate. ("limit", "10k", "20k", "50k")                                                                                               |
| `runaway.minutes`            | `15`          | Runaway after: For how long an agent must keep that pace, working without a stop, before RUNAWAY lights. Its speed is averaged over this time. (10, 15, 30)                                                                                                                                      |
| `wait.minutes`               | `2`           | Wait after: How long an agent may wait for you before WAIT lights. (1, 2, 5)                                                                                                                                                                                                                     |
| `status.watch`               | `"claude"`    | Status watches: Which parts of the status page light STATUS: only Claude Code and the Claude API it runs on, or anything on the page (claude.ai, the console, cloud platforms…). ("claude", "all")                                                                                               |
| **Speed**                    |               |                                                                                                                                                                                                                                                                                                  |
| `speed.unit`                 | `"tokens"`    | Speed in: Tokens per minute, or the share of the 5-hour limit you burn per hour (18%/h against a limit of 9%/h says more than raw tokens). The share needs the speed limit learned first; until then the speed shows in tokens. ("tokens", "pctPerHour")                                         |
| `speed.count`                | `"new"`       | Count: Which tokens make up the speed. New leaves out cache reads, which re-send the whole context on every turn and would swamp everything else; All counts them too; Output counts only what Claude writes. ("new", "all", "output")                                                           |
| `speed.windowSec`            | `120`         | Average over: The speed is the tokens of this last stretch of time, per minute. Shorter reacts faster; longer is steadier. (60, 120, 300)                                                                                                                                                        |
| `speed.scale`                | `"15m"`       | Tape scale: What the tape's end fits: your top speed of the last 15 minutes or hour (with the speed limit always in view), or a fixed number of tokens per minute. ("15m", "1h", "25k", "50k", "100k")                                                                                           |
| `speed.limitLine`            | `true`        | Speed limit line: The red line on the tape: the speed that would use exactly what's left of the 5-hour limit by its reset. Needs a Pro, Max or Ultra plan, whose limits Claude Code reports.                                                                                                     |
| **Fuel**                     |               |                                                                                                                                                                                                                                                                                                  |
| `fuel.show`                  | `"left"`      | Show: Whether the fuel gauges count down what's left of each limit, or count up what's used. ("left", "used")                                                                                                                                                                                    |
| `fuel.paceFrom`              | `"window"`    | Run-dry estimate: How the 5-hour 'empty at … at this pace' note and the PACE light judge your pace: the average since the window opened (steady), or the last 30 minutes (quick to react, needs the speed limit learned). The 7-day limit always uses its window's average. ("window", "recent") |
| `fuel.warnBelow`             | `40`          | Amber below: A fuel gauge turns amber when less than this much of its limit is left. (30, 40, 50)                                                                                                                                                                                                |
| `fuel.critBelow`             | `15`          | Red below: A fuel gauge turns red when less than this much of its limit is left. (5, 10, 15, 20)                                                                                                                                                                                                 |
| **Context**                  |               |                                                                                                                                                                                                                                                                                                  |
| `context.source`             | `"focused"`   | Show the context of: Which agent's context the status bar and the CTX light follow: the one you're focused on (or the latest to report), or whichever is fullest. ("focused", "highest")                                                                                                         |
| `context.warnAt`             | `80`          | Amber at: A context turns amber, and CTX lights, when it's at least this full. (60, 70, 80)                                                                                                                                                                                                      |
| `context.critAt`             | `90`          | Red at: A context turns red when it's at least this full. (85, 90, 95)                                                                                                                                                                                                                           |
| **Display**                  |               |                                                                                                                                                                                                                                                                                                  |
| `display.clock`              | `"24h"`       | Clock: How times of day show: 16:40 or 4:40 PM. ("24h", "12h")                                                                                                                                                                                                                                   |
| `display.resets`             | `"relative"`  | Reset times: Whether a reset shows as the time left (in 2h 12m) or the time of day it happens (at 07:20). ("relative", "clock")                                                                                                                                                                  |
| `display.colorBlind`         | `false`       | Color-blind palette: Blue, orange and vermillion instead of green, amber and red, for red-green color blindness.                                                                                                                                                                                 |
| `display.privacy`            | `false`       | Hide agent names: Shows agents as Agent 1, Agent 2… everywhere in Cockpit, and leaves out their spaces, for screen sharing and screenshots.                                                                                                                                                      |
| **Refresh**                  |               |                                                                                                                                                                                                                                                                                                  |
| `pollSec`                    | `5`           | Refresh every: How often the speed and bars update while an agent works (every 30 seconds when none does). Limits update the moment Claude Code reports them. (1, 2, 5, 15, 30)                                                                                                                  |
| `animation`                  | `"smooth"`    | Bar animation: How bars move to a new value: they jump, or glide quickly or smoothly. ("off", "quick", "smooth")                                                                                                                                                                                 |
| **Advanced**                 |               |                                                                                                                                                                                                                                                                                                  |
| `pace.windowMin`             | `60`          | Learn the speed limit over: How far back Cockpit matches the 5-hour percentage against transcript tokens to learn what one percent costs. (10–300)                                                                                                                                               |
| `pace.minDeltaPct`           | `2`           | Smallest 5-hour change to learn from: The 5-hour percentage must move at least this much before Cockpit learns from it; smaller moves are too coarse. (1–50)                                                                                                                                     |
| `pace.glideBand`             | `5`           | On the glide path within: How far from the glide path still counts as on it (◆) rather than above (▲) or below (▼). (1–50)                                                                                                                                                                       |
| `claude.configDir`           | `"~/.claude"` | Claude Code folder: Claude Code's folder, if you moved it with CLAUDE_CONFIG_DIR. Cockpit reads transcripts from its projects/ and connects through its settings.json.                                                                                                                           |

</details>

## Privacy

- No sign-in. Cockpit never reads your credentials.
- It reads token counts from your transcripts in `~/.claude/projects`; your
  conversations stay where they are.
- No network, unless you turn on the STATUS light, which then reads
  status.claude.com every 5 minutes and sends nothing about you.

**What Connect changes.** Claude Code runs one status-line command, so Cockpit puts a
small pass-through, `cockpit-tap`, in front of yours:

```
before: bash ~/.claude/statusline-command.sh
after:  [ -f "$TAP" ] && exec sh "$TAP" 'bash ~/.claude/statusline-command.sh' || exec sh -c 'bash ~/.claude/statusline-command.sh'
```

`$TAP` is `$HOME/.config/herdr-app/mods/cockpit/bin/cockpit-tap`. It saves the status
line's JSON to `~/.cache/herdr-cockpit/claude/` (readable only by you) and runs your
command with the same input and your own umask, so your status line prints exactly
what it did before. If Cockpit is ever deleted without disconnecting, your command
still runs. A project's own `.claude/settings.json` can set a different status line;
sessions in that project then don't report to Cockpit, and STALE says so.

**What it writes:** `~/.cache/herdr-cockpit/`, `~/.config/herdr-app/data/cockpit/`
(`config.json`, `limits.json`, and `debug.json` when you ask for it with
`herdr-app do cockpit.debug`), and `~/.claude/settings.json` only when you click Connect
or Disconnect, with a backup first.

## How it works

- **Limits, context, cache, model:** from Claude Code's status line, through
  `cockpit-tap`. Each reading carries Herdr's terminal id, so Cockpit knows which agent
  it belongs to. Limits are account-wide, so the newest reading wins. When a window
  resets, Claude Code leaves it out until a session replies again; Cockpit remembers
  the last one it saw and shows it as full until then.
- **Speed:** from the transcripts (subagents included). Cockpit reads only the bytes
  added since its last look, with `tail` and `awk`, and counts each message once.
- **Speed limit and range:** Cockpit learns what one point of the 5-hour limit costs in
  tokens, by matching the limit's movement against the transcripts, then spreads what's
  left until the reset. Usage on other devices only makes it more cautious.

## Uninstall

1. Settings → **Disconnect…** (or `herdr-app do cockpit.disconnect`).
2. Switch back to your old layout (`herdr-app do layout.switch '{"name":"main"}'`).
3. Delete `~/.config/herdr-app/mods/cockpit`, `~/.config/herdr-app/data/cockpit` and
   `~/.cache/herdr-cockpit`.

## Development

TypeScript in `src/`, bundled by Rolldown into `mods/cockpit/main.js`, which is committed
because installing copies `mods/cockpit` as it is.

```sh
pnpm install
pnpm herdr:link     # link mods/cockpit into ~/.config/herdr-app/mods
pnpm dev            # rebuild on save; Herdr reloads within a second
pnpm verify         # lint, format, typecheck, test, build
```

`herdr-app do cockpit.demo` switches Cockpit to made-up agents and usage with the default
settings, and back. `preview.png` is a capture of that, so it shows nobody's sessions.

| Path                           |                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------- |
| `src/core/`                    | Everything testable without Herdr: settings, parsing, speed, pace, the view model |
| `src/host/`                    | The engine that reads files and talks to Herdr                                    |
| `src/ui/`                      | The strip, the panel and Settings                                                 |
| `mods/cockpit/bin/cockpit-tap` | The status-line pass-through (POSIX sh)                                           |
| `test/`                        | Vitest, including end-to-end runs of `cockpit-tap` and the transcript reader      |
| `types/herdr/`                 | Herdr's own type files, pinned (`pnpm types:sync` after a Herdr update)           |

Tooling: TypeScript 7, Rolldown, oxlint (type-aware, with rules that ban what Herdr's
QuickJS lacks), oxfmt, Vitest, lefthook, pnpm.

## License

[MIT](LICENSE)
