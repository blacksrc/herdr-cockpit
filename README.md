# Cockpit for Herdr

A speed tape, fuel gauges and warning lights for your Claude Code agents, in
[Herdr](https://herdr.dev)'s status bar.

![Cockpit's panel, its Network and Claude pages side by side with the menu along their bottom edge (the Claude page showing the fuel saver, 14 days of daily use and each agent's 5-hour share), above its strip in Herdr's status bar (sample data)](preview.png)

## Install

You need the Herdr desktop app (0.1.18 or later) and Claude Code, on Linux or macOS.
With Herdr open, run:

```sh
curl -fsSL https://github.com/blacksrc/herdr-cockpit/releases/latest/download/cockpit.tar.gz | tar -xz -C ~/.config/herdr-app/mods && sleep 2 && herdr-app do mod.open '{"name":"cockpit"}'
```

Cockpit opens with two buttons: **Add** puts it in your status bar, and **Connect…**
lets Claude Code report its limits to it (you see the change to
`~/.claude/settings.json` first, and a backup is kept). If it doesn't open, choose
**Cockpit** in the command palette. From then on it keeps itself up to date (Settings →
General → Updates).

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
- **Fuel saver:** when a limit is set to run dry before it resets, a line under the
  gauges names the agent using the most and offers one step down: the next model (Opus to
  Sonnet, say) or effort level. Nothing changes until you click; it types `/model` or
  `/effort` into that agent, never into one asking you something.
- **Resume at reset:** when a usage limit stops an agent and it hasn't carried on by itself
  5 minutes after the limit resets, Cockpit types "continue" into it (HOLD shows when).
  Never into an agent asking you something or showing a menu. Switch it off in Settings →
  Warning lights.
- **The panel** (click the gauges; click them again to close it, or press Esc once you've
  clicked in it) has a menu along its bottom edge: Claude, Network, Dates and Settings.
  - **Claude:** everything at full size, a glide path chart of the 5-hour window with your
    usual one faintly behind it, or of the week, day by day, or your daily use over the
    last 14 days, a bar a day with its tokens and cost on hover (a switch picks which), and
    each agent's context, prompt cache, share of the 5-hour window (which one is using up
    your limit) and what it's doing right now ("editing hub.ts", "waiting for you · 3m").
    Click an agent to jump to it, or the model or effort at the top to change them.
  - **Network:** a plain network tool, nothing about Claude. Whether you're online and
    where it breaks (link, router, DNS, internet, or a sign-in page in the way), a speed
    test, a live ping chart of your router and the internet, and the connection: Wi-Fi
    or cable, internal and external IP, router, DNS and VPN. Click an address to copy it.
  - **Dates:** days off, flag days and people's days from the calendars you pick, and
    your own dates, a lane each over the next four weeks, then the next dates in a list.
    Click one to look it up on the web. See [Dates](#dates).
- **NET light** (off until you turn it on): "net no internet" in the status bar when the
  internet is down, and a note when it's back. Click it for the Network page.
- **Dates dot:** "● Juldagen & Christmas Day today" in the status bar on a date's day and
  the day before. Hover for every date; click for the Dates page.

Settings are the last item in the panel's menu: a list of groups, one for each thing
(Speed, Limits, Agents, Warning lights, Network, Dates and General), and a page for each.
Hover over any setting for what it does. They're saved in
`~/.config/herdr-app/data/cockpit/config.json`.

The 5-hour and 7-day limits need a Pro, Max or Ultra plan; with an API key you get
everything else.

## Dates

![Cockpit's Dates page on 25 December: a lane each for the Persian, Swedish and UK calendars and for your own dates (Mine) over the next four weeks, then the next eight dates (sample data)](dates.png)

The Dates page shows the calendars you pick in Settings → Dates (Persian, Swedish and UK so
far) and your own dates. Settings → Dates also picks the kinds of date: days off, flag and
national days, traditions and food days (off at first), and people's days.

### Your own dates

Birthdays and other dates of your own go in
`~/.config/herdr-app/data/cockpit/dates.json`. Settings → Dates → **Create dates.json**
starts it with an example. Your dates show as a lane called Mine, whatever kinds are
picked, and they never leave your computer. Edits show at once, and Settings → Dates lists
anything it can't read.

```json
[
  { "name": "Mum's birthday", "when": "03-14", "kind": "people" },
  { "name": "Burns Night", "about": "haggis and poems", "when": "01-25", "search": "Burns Night" },
  { "name": "Office closed", "about": "Friday after Easter", "when": "easter+5", "kind": "dayOff" }
]
```

Each date needs a `name` and a `when`. The rest is up to you:

- `about`: a few words shown after the name.
- `kind`: `dayOff`, `flag`, `tradition` or `people`. It only changes how the date looks
  (a day off stands out).
- `search`: what a click looks up on the web. Without it, a click does nothing.
- `substitute`: `true` on a day off that also gives the next free weekday off when it falls
  on a weekend, as UK bank holidays do.

`when` is one of:

| `when`      | Falls on                                                                 |
| ----------- | ------------------------------------------------------------------------ |
| `12-25`     | that date every year (MM-DD)                                             |
| `easter+1`  | a day after Easter Sunday (`easter-2` two days before, `easter` the day) |
| `fa:07-20`  | a date in the Persian calendar: 20 Mehr                                  |
| `fri:06-19` | the first Friday on or after 19 June                                     |
| `2-sun:05`  | the second Sunday in May (`1` to `5`, or `last`: `last-mon:08`)          |

Weekdays are `mon` to `sun`. Any rule can end in `@YYYY/N` for every Nth year from YYYY:
`2-sun:09@2026/4` is Sweden's election day.

### Adding a calendar

A country's or a culture's calendar is one file in
[`src/core/calendars`](src/core/calendars), like `swedish.ts`: its dates in its own
language, a few English words for each, a rule and a kind. Name your sources at the top so
anyone can check them, and leave out days that celebrate a dictatorship, a regime or its
ideology. `pnpm test` checks every rule.

## Privacy

Cockpit reads token counts from your transcripts and your limits from Claude Code's
status line, through `cockpit-tap`, a small pass-through that Connect puts in front of
your own status-line command (which keeps printing what it did). It never reads
credentials and keeps its files private.

It reaches the network only in these cases:

- **STATUS light**, when you turn it on: status.claude.com every 5 minutes.
- **Network page**, while it's open:
  - Cloudflare's 1.1.1.1 over HTTPS every 30 s, which also tells your external IP.
  - A lookup of cloudflare.com through your own DNS.
  - With the ping chart on, a ping a second to your router and to 1.1.1.1.
- **Run test:** speed.cloudflare.com, about 60 MB.
- **NET light**, when you turn it on: one request to 1.1.1.1 a minute.
- **Updates**, on by default: api.github.com once a day, and a new version's download from
  github.com. Switch it off in Settings → General → Updates.

The connection's details come from your computer's own tools (`ip`, `nmcli`, `route`,
`networksetup`). Cloudflare sees your IP address, as any website does. For screen sharing,
Settings → Network → Hide external IP shows it as dots until you click it.

Dates are worked out on your computer, and `dates.json` stays there. Clicking a date opens
a web search for it in your browser.

## Uninstall

In Settings → General, **Remove** Cockpit from the status bar and **Disconnect…** Claude
Code.
Then:

```sh
rm -rf ~/.config/herdr-app/mods/cockpit ~/.config/herdr-app/data/cockpit ~/.cache/herdr-cockpit
```

`data/cockpit` holds your settings and your own dates: keep a copy of `dates.json` if
you'll want them again.

## Development

```sh
pnpm install && pnpm herdr:link   # link mods/cockpit into Herdr
pnpm dev                          # rebuild on save; Herdr reloads it
pnpm verify                       # lint, format, typecheck, test, build
```

`herdr-app do cockpit.demo` switches to sample data (that's `preview.png` and `dates.png`).
`cockpit.claude`, `cockpit.network`, `cockpit.dates` and `cockpit.speedtest` open the panel on a page.
[RECIPE.md](RECIPE.md) describes the whole thing for an agent to rebuild or install.

### Releases

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org)
(`feat:`, `fix:`). On every push to `main`, release-please keeps a release pull request up
to date with the next version and the changelog. Merging it publishes the release, and the
Release workflow checks it and attaches `cockpit.tar.gz` and `SHA256SUMS`. Installed copies
find it within a day, check it against its SHA-256 sum and `herdr-app check`, and move it
in file by file. A copy that's a link or a git checkout, like one from `pnpm herdr:link`,
never replaces itself.

## License

[MIT](LICENSE)
