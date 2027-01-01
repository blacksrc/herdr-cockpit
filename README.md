# Cockpit for Herdr

See how fast your Claude Code agents use up your limits, when you'll run out, and who is
waiting for you: gauges and warnings in [Herdr](https://herdr.dev)'s status bar, and
the rest a click away at the side.

**[Try it in your browser](https://blacksrc.github.io/herdr-cockpit/)**, with made-up
numbers, before you install it.

![Herdr with Cockpit at its side, next to an agent at work: the 5-hour limit runs out around 12:05, 50 minutes before its reset. Under that the speed, past its limit, what's left of both limits, the fuel saver, the 5-hour window's chart and the agents, the one that waits for an answer on top, two with their pull request. Below, Cockpit's gauges in the status bar (sample data)](preview.png)

## Install

You need the Herdr desktop app (0.1.18 or later) and Claude Code, on Linux or macOS.
With Herdr open, run:

```sh
curl -fsSL https://github.com/blacksrc/herdr-cockpit/releases/latest/download/cockpit.tar.gz | tar -xz -C ~/.config/herdr-app/mods && sleep 2 && herdr-app do mod.open '{"name":"cockpit"}'
```

Cockpit opens with two steps: **Add** puts it in your status bar and at the side, and
**Connect** lets Claude Code tell it your limits. That changes one line in
`~/.claude/settings.json`, which it can show you first, and keeps a copy of the old file. If
nothing opens, choose **Cockpit** in the command palette. It keeps itself up to date.

Or tell your Herdr agent: "Add the mod at github.com/blacksrc/herdr-cockpit".

The 5-hour and 7-day limits need a Pro, Max or Ultra plan. With an API key Cockpit shows what
you spend instead.

## In the status bar

- **Speed:** tokens per minute, all agents together. The red arrow is your speed limit: the
  pace that uses up the 5-hour limit exactly at its reset.
- **5h and 7d:** what's left of each limit, when it runs out if that's before the reset ("out
  15:50"), and once it's used up, when you can go on ("back 16:40").
- **ctx:** how full the focused agent's context is.
- **Dates:** a dot on a day from your calendars, and on the day before.
- **CO₂:** today's estimate (off until you turn it on).
- **Warnings**, each only while there is one:

  | In the status bar              | Means                                                                                             |
  | ------------------------------ | ------------------------------------------------------------------------------------------------- |
  | needs you                      | An agent has been waiting for you                                                                 |
  | runs out early                 | A limit runs out before its reset, if you go on like this                                         |
  | back 16:40                     | A limit stopped an agent, or it landed before one                                                 |
  | context full, cache going cold | The agent's context is nearly full, or its prompt cache is about to expire                        |
  | runaway, fast mode             | An agent alone burns faster than the limit without a break, or is in fast mode                    |
  | not reporting                  | A working agent has stopped reporting to Cockpit                                                  |
  | no internet, trouble at Claude | The internet is down, or Claude's status page reports a problem (both off until you turn them on) |

A click opens the page behind it, or jumps to the agent a warning is about (with several
that wait, click again for the next). A right click
hides it, and Settings brings it back: Settings → Status bar has three ready sizes (Small,
Normal and Everything) and a switch for each thing, also for a mark that says whether you're
too fast (▲), on pace (◆) or have some to spare (▼), and for the time to each reset.

## At the side

Click the gauges and Cockpit opens next to your terminals, like Herdr's Files and Changes;
click again and it closes. If you'd rather have a window over them, pick that in Settings →
General → Cockpit opens.

- **Claude:** at the top, whether your limit lasts until the reset, when it runs out, or when
  you can go on. Under it every gauge at full size, charts of the 5-hour window, the week and
  the last 14 days, and each agent's context, share of the limit and what it's doing. One
  that waits for you is on top, with what it wants ("wants to run the tests"). Click an agent
  to jump to it, or the model or effort at the top to change them: every version your account
  can use is there.
- **Pull requests:** an agent on a branch with an open pull request says how its review goes
  ("PR 42, changes requested"), and a click there opens it. On GitLab it's a merge request.
- **What a break costs:** Claude keeps a conversation in a cache for up to an hour. After a
  longer break your next message reads all of it again. "cold ≈ 3%" beside an agent means
  that this takes about 3% of your 5-hour limit, and a warning names the price a few minutes
  before.
- **With an API key,** the top says what you spent today and what a usual day costs, each
  agent has its cost, and a break its price in dollars. The status bar has "$9.40 today" in
  place of the limits. They're Claude Code's own estimates, at list prices.
- **Logbook:** your last four months or the whole year as a calendar, the more a day used
  the brighter; then where your use went, by project and by conversation, and the habit
  whose change would save you the most. Click a day to see only that one, a project for its
  days and conversations, and a conversation to go to it, or to copy the command that opens
  it again.
- **CO₂:** about how much your Claude Code use puts out. See [CO₂](#co).
- **Network:** whether you're online and where it breaks if not, a speed test, a ping chart
  and your connection's details. Nothing about Claude.
- **Dates:** the next birthdays of writers, artists and thinkers, culture days and days
  off, and your own. See [Dates](#dates).
- **Settings** (the gear): every item on or off. Hover over one for what it does.

Without a mouse: Alt+L goes into Cockpit, Tab and the arrows move, Enter clicks and Escape goes
back to your terminal. Every control has a name for screen readers. More about that in
[Accessibility](.github/ACCESSIBILITY.md).

<p>
  <img src="logbook.png" width="24%" align="top" alt="Cockpit's Logbook page: the last twelve months as calendars with the busier days brighter, each project's part of the last 30 days, and what would save the most (sample data)">
  <img src="co2.png" width="24%" align="top" alt="Cockpit's CO₂ page: about 251 g today, a bar for each of the last 14 days, the month so far, today's electricity and water, and each agent's part of it (sample data)">
  <img src="network.png" width="24%" align="top" alt="Cockpit's Network page: online with 18 ms to the internet, a speed test, a ping chart of the router and the internet, and the connection's details (sample data)">
  <img src="dates.png" width="24%" align="top" alt="Cockpit's Dates page on 23 March: a lane for each calendar and for your own dates over the next four weeks, then the next eight dates, from Akira Kurosawa's birthday to World Theatre Day (sample data)">
</p>

The speed bar on Claude's page moves with your speed, in one of sixteen looks. A click on it
in Cockpit shows the next one. Settings → Speed shows them all, and **Surprise me** there
gives you another one every day.

![The speed bar's sixteen looks, moving: Tide, Flight, Fire, Equalizer, Stars, Waves, Heartbeat, Snake, Hamster, Race, City, Train, Aquarium, Popcorn, Storm and Bar go from calm to fast, turn amber near the speed limit's red arrow and red past it, and calm down again (sample data)](looks.gif)

## Keys

Every page is in the command palette, and Cockpit works [without a mouse](.github/ACCESSIBILITY.md).
Two things are worth a key of their own. Put them in the `global` part of
`~/.config/herdr-app/keys.json`, with any keys you like:

```json
"alt-shift-down": "cockpit.waiting",
"ctrl-shift-g": "cockpit.panel"
```

The first goes to the agent that has waited for you the longest; press it again for the next
one. (Herdr's own Alt+Down goes to the next agent, waiting or not.) The second opens and
closes Cockpit.

## When a limit runs low

- **Fuel saver:** when a limit would run out before its reset, a line under the gauges
  offers one step down for the agent using the most: the next model (Opus to Sonnet, say)
  or less effort. Nothing changes until you click.
- **Soft landing** (off until you turn it on in Settings → Warnings): when 5% of the
  5-hour limit is left and it won't last until the reset, Cockpit asks each agent at work to
  finish its step, leave the files working and stop with a note on what comes next. Nothing
  is cut off half-way, and after the reset it tells them to go on.
- **Resume at reset:** when a limit stopped an agent and it hasn't carried on by itself 5
  minutes after the reset, Cockpit looks at its screen and, unless it's asking you
  something, types "continue" into it. Settings → Warnings switches this off.
- **Spare fuel:** a green "spare 58%" shortly before a reset, when much would go unused: a
  good time to start something big.

## Dates

Settings → Dates picks your calendars. There are 36: African, Arabic, Australian, Austrian,
Belgian, Brazilian, Canadian, Chinese, Czech, Danish, Dutch, Finnish, French, German, Greek,
Hungarian, Indian, Irish, Italian, Japanese, Korean, Latin American, Norwegian, Persian,
Polish, Portuguese, Romanian, Russian, Spanish, Swedish, Swiss, Turkish, UK, Ukrainian, US and
World.

They're about culture most of all: the birthdays of over 1,300 writers, artists, musicians,
film makers and thinkers, and days such as Bloomsday and World Poetry Day. The Persian,
Swedish and UK ones also have the days off, flag days and traditions. You pick which kinds
show. And while a limit is used up, there's one of them to read: who was born on this day.

<details>
<summary><b>Your own dates:</b> birthdays and the like, in <code>dates.json</code></summary>

They go in `~/.config/herdr-app/data/cockpit/dates.json`. **Create dates.json** in Settings →
Dates starts one, and Settings → Dates lists anything it can't read.

```json
[
  { "name": "Mum's birthday", "when": "03-14", "kind": "people" },
  { "name": "Burns Night", "about": "haggis and poems", "when": "01-25", "search": "Burns Night" },
  { "name": "Office closed", "about": "Friday after Easter", "when": "easter+5", "kind": "dayOff" }
]
```

Each needs a `name` and a `when`:

| `when`      | Falls on                                                                 |
| ----------- | ------------------------------------------------------------------------ |
| `12-25`     | that date every year (MM-DD)                                             |
| `easter+1`  | a day after Easter Sunday (`easter-2` two days before, `easter` the day) |
| `fa:07-20`  | a date in the Persian calendar: 20 Mehr                                  |
| `fri:06-19` | the first Friday on or after 19 June                                     |
| `2-sun:05`  | the second Sunday in May (`1` to `5`, or `last`: `last-mon:08`)          |

Weekdays are `mon` to `sun`. Any rule can end in `@YYYY/N` for every Nth year from YYYY:
`2-sun:09@2026/4` is Sweden's election day.

The rest is up to you: `about` is a few words after the name, `kind` (`dayOff`, `flag`,
`tradition`, `people` or `culture`) changes how the date looks, `search` is what a click looks
up on the web, and `"substitute": true` gives the next free weekday off when a day off falls on
a weekend. For a birthday, `born` can be the year, and `name` just the name: `"name": "Mum",
"born": 1958` shows as "Mum's birthday today" in the status bar.

</details>

**Adding a calendar, or a name to one:** each is one file in
[`src/core/calendars`](src/core/calendars), like `swedish.ts`. Name your sources at the top (two
for a birthday), and leave out people and days that stand for a dictatorship, a regime or its
ideology. `pnpm test` checks every rule.

## CO₂

About how much CO₂ your Claude Code use puts out, with its electricity and water: today, day
by day, by agent, and since Cockpit began counting. **It's a rough estimate: the real number
could be a third of it, or double.** Anthropic publishes no figures, so Cockpit multiplies
the tokens in your transcripts by other people's numbers.

<details>
<summary><b>The numbers</b>, where they come from, and what isn't counted</summary>

| Watt-hours per million tokens | Opus, Fable | Sonnet | Haiku |
| ----------------------------- | ----------: | -----: | ----: |
| New, or written to the cache  |         319 |    191 |    64 |
| Read again from the cache     |        31.9 |   19.1 |   6.4 |
| Output                        |         957 |    574 |   191 |

So 2.7 million tokens on Opus (56,000 written to the cache, 2,580,000 read from it and 20,500
of output) take 0.12 kWh, or about 41 g of CO₂.

- **Energy:** [Watershed's white paper](https://watershed.com/blog/ai-emissions-framework)
  (its October 2026 update), which works it out from what Google publishes about Gemini:
  0.29 Wh per 1,000 tokens of input and 0.87 of output, plus 10% for the data centre.
- **The cache:** a token read again counts as a tenth of a new one, as in
  [Zeke Hausfather's study](https://www.theclimatebrink.com/p/the-real-energy-use-of-agentic-ai)
  of his own Claude Code use. Nearly all the tokens an agent uses are read again, and only
  Anthropic knows how much cheaper they are. His range is 1% to 25%, and that's where "a
  third, or double" comes from.
- **Sonnet and Haiku:** 60% and 20% of a large model, rounded from
  [LeanLM's comparison](https://leanlm.ai/blog/llm-energy-per-million-tokens).
- **CO₂:** 341 g per kWh, the average US power grid (eGRID 2024, as in Watershed's paper),
  since Anthropic doesn't say where its data centres are. Settings → CO₂ also has the EU's
  210 g and the world's 458 g
  ([Ember, 2025](https://ourworldindata.org/grapher/carbon-intensity-electricity)). For
  another number, put `"co2": { "grid": 45 }` in
  `~/.config/herdr-app/data/cockpit/config.json`. Past days follow it too.
- **Water:** 4.9 litres per kWh, most of it to make the electricity
  ([Berkeley Lab](https://eta-publications.lbl.gov/sites/default/files/2024-12/us_data_center_energy_usage_report_lbnl-2001637.pdf)).
- **The everyday things:** a phone charge is 0.019 kWh
  ([US EPA](https://www.epa.gov/energy/greenhouse-gas-equivalencies-calculator-calculations-and-references)),
  an hour of video streaming 0.077 kWh with its screen
  ([IEA](https://www.iea.org/commentaries/the-carbon-footprint-of-streaming-video-fact-checking-the-headlines)),
  and an average petrol car puts out 162 g a kilometre
  ([UK government, 2026](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026)).

Not counted: training the models, building the machines, your own computer, and Claude
outside Claude Code (claude.ai, the apps, the API).

The first time, Cockpit reads the last month of your transcripts, which can take a few
minutes. After that it keeps its own count, so nothing is lost when Claude Code deletes old
transcripts.

</details>

## Privacy

Cockpit reads token counts and what each agent is doing from your transcripts, your limits
from Claude Code's status line, and the models to pick from in Claude Code's own list. It
never reads credentials, and your numbers and dates never leave your computer. The Logbook
also keeps the folders you worked in and your conversations' titles, in a file only you can
read; Settings → Agents → Hide names leaves them out of what's shown.
**Connect** puts a small pass-through, `cockpit-tap`, in front of your own status-line
command, which keeps printing what it did.

It goes online only for these:

| For             | It asks                                                                                                                                        | When                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Updates         | api.github.com, and github.com for a new version                                                                                               | Once a day, and for the news after an update; Settings → General switches both off |
| Network page    | Cloudflare's 1.1.1.1 (its answer has your external IP), cp.cloudflare.com if that fails, your DNS server, and pings to 1.1.1.1 and your router | While it's open: every 30 s, when your network changes, and a ping a second        |
| Speed test      | speed.cloudflare.com, about 60 MB                                                                                                              | When you click Run test                                                            |
| No internet     | 1.1.1.1, and the rest of the Network page's checks if that fails                                                                               | Once a minute, if you turn it on                                                   |
| Claude's status | status.claude.com                                                                                                                              | Every 5 minutes, if you turn it on                                                 |

Clicking a date opens a Google search for it in your browser.

## Uninstall

In Settings → General, **Disconnect…** Claude Code. Then, with Cockpit still open, take it out
of your layout and delete it, with its settings and your `dates.json`:

```sh
herdr-app do cockpit.remove && sleep 3 && rm -rf ~/.config/herdr-app/mods/cockpit ~/.config/herdr-app/data/cockpit ~/.cache/herdr-cockpit
```

The backups of Claude Code's settings stay: `~/.claude/settings.json.cockpit-backup-*`.

## Development

```sh
pnpm install && pnpm herdr:link   # link mods/cockpit into Herdr
pnpm dev                          # rebuild on save; Herdr reloads it
pnpm verify                       # lint, format, typecheck, test, build
```

`herdr-app do cockpit.demo` switches to sample data, as in the pictures here.
[RECIPE.md](RECIPE.md) describes all of Cockpit for an agent that installs or rebuilds it, and
[web/README.md](web/README.md) the demo in the browser.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).
release-please collects them in a release pull request; merging it publishes the release and
the web demo. Installed copies update within a day, after checking the download's SHA-256 sum;
a copy that's a link or a git checkout never replaces itself.

## License

[MIT](LICENSE)
