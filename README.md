# Cockpit for Herdr

A speed tape, fuel gauges and warning lights for your Claude Code agents, in
[Herdr](https://herdr.dev)'s status bar.

![Cockpit's panel above its strip in Herdr's status bar (sample data)](preview.png)

## Install

You need the Herdr desktop app (0.1.18 or later) and Claude Code, on Linux or macOS.
With Herdr open, run:

```sh
curl -fsSL https://github.com/blacksrc/herdr-cockpit/archive/main.tar.gz | tar -xz -C ~/.config/herdr-app/mods --strip-components=2 herdr-cockpit-main/mods/cockpit && sleep 2 && herdr-app do mod.open '{"name":"cockpit"}'
```

Cockpit opens with two buttons: **Add** puts it in your status bar, and **Connect…**
lets Claude Code report its limits to it (you see the change to
`~/.claude/settings.json` first, and a backup is kept). If it doesn't open, choose
**Cockpit** in the command palette. Run the same command again to update.

Or tell your Herdr agent: "Add herdr.dev/mods/blacksrc/herdr-cockpit".

## What it shows

- **Speed:** tokens per minute across your agents, against a red **speed limit**, the
  pace that uses what's left of your 5-hour limit exactly by its reset.
- **5h and 7d:** what's left of each usage limit and when it resets, with a glide-slope
  mark (▲ too fast, ◆ on pace, ▼ fuel to spare) and the range at your current speed.
- **Warning lights:** PACE, CTX, CACHE, FAST, STALE, RUNAWAY, WAIT, HOLD and STATUS
  (Claude's status page; off until you turn it on).
- **Spare fuel:** near a reset with much left that would go unused, a green "spare 58%":
  a good time to start something big.
- **Resume at reset:** when a usage limit stops an agent, Cockpit types "continue" into
  it a minute after the limit resets (HOLD shows when). Switch it off in Settings.
- **The panel** (click the strip): everything at full size, a chart of the 5-hour
  window with your usual one faintly behind it, and each agent's context, prompt cache and what it's doing right now
  ("editing hub.ts", "waiting for you · 3m"). Click an agent to jump to it, or the model
  or effort in the header to change them.

Settings are behind the sliders icon in the panel; hover over any of them for what it
does. They're saved in `~/.config/herdr-app/data/cockpit/config.json`.

The 5-hour and 7-day limits need a Pro, Max or Ultra plan; with an API key you get
everything else.

## Privacy

Cockpit reads token counts from your transcripts and your limits from Claude Code's
status line, through `cockpit-tap`, a small pass-through that Connect puts in front of
your own status-line command (which keeps printing what it did). It never reads
credentials, keeps its files private, and makes no network requests unless you turn on
STATUS.

## Uninstall

In Settings, **Remove** Cockpit from the status bar and **Disconnect…** Claude Code.
Then:

```sh
rm -rf ~/.config/herdr-app/mods/cockpit ~/.config/herdr-app/data/cockpit ~/.cache/herdr-cockpit
```

## Development

```sh
pnpm install && pnpm herdr:link   # link mods/cockpit into Herdr
pnpm dev                          # rebuild on save; Herdr reloads it
pnpm verify                       # lint, format, typecheck, test, build
```

`herdr-app do cockpit.demo` switches to sample data (that's `preview.png`).
[RECIPE.md](RECIPE.md) describes the whole thing for an agent to rebuild or install.

## License

[MIT](LICENSE)
