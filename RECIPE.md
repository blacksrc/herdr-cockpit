# Cockpit

Claude Code usage in Herdr. In the status bar: a speed tape of tokens per minute with a red
arrow at the speed limit, fuel gauges for the 5-hour and 7-day limits, the focused agent's
context, and warnings. A click opens the rest in a column next to the terminals:
charts, every agent's context, prompt cache and share of the limit, a network page with a
speed test, days off and birthdays of writers and artists, a CO₂ estimate, a logbook of where
your use went, and settings for every item.

![Cockpit](preview.png)

## Installing it (for the agent doing it)

1. Copy `mods/cockpit` to `~/.config/herdr-app/mods/cockpit` (rename it if the name is
   taken) and run `herdr-app check` on it.
2. Tell the person: Cockpit runs `sh`, `tail`, `awk`, `wc`, `find`, `mkdir` and `hc` (to
   type `/model` or `/effort` into an agent when they pick one, and "continue" into one a
   limit stopped, after a look at its screen: Settings → Warnings → Resume at reset
   switches that off; Soft landing beside it, off at first, asks agents to finish before a
   limit); reads `~/.claude/projects/**/*.jsonl`, `~/.claude/settings.json` and Claude
   Code's list of models in `~/.claude/cache/model-catalog`; edits `~/.claude/settings.json`
   only when they connect it. Its Network page runs `ip`, `nmcli`, `iw`, `resolvectl`
   (Linux) or `route`, `ifconfig`, `networksetup`, `ipconfig`, `scutil` (macOS), plus
   `ping`, `getent`/`dscacheutil` and `curl`. It reaches the network only while the Network
   page is open (Cloudflare's 1.1.1.1 every 30 s and when the connection changes, and
   cp.cloudflare.com when that fails, a DNS lookup, pings to the router and 1.1.1.1 once a
   second), when they press Run test (speed.cloudflare.com, about 60 MB), when they turn on
   the warning about Claude's status page (status.claude.com) or the one about the internet
   (1.1.1.1 once a minute), and once a
   day to ask api.github.com for a newer release, which it then installs over its own
   folder, with `curl`, `tar` and `herdr-app check` (Settings → General → Updates switches
   either off). Dates are worked out on the computer; clicking one opens a web search for it
   in the browser.
3. Open it and put it in the layout: `herdr-app do mod.open '{"name":"cockpit"}'`
   (wait a second or two after copying), then `herdr-app do cockpit.setup`. That adds the
   strip to the status bar and the column at the side, open. On one of Herdr's own layouts
   it writes a copy with them (`main-cockpit`) and switches to it; on the person's own
   layout it adds them in place. If they'd rather have a window over the terminals, they
   pick it in Settings → General → Cockpit opens (`"panel": { "place": "window" }` in
   `config.json`). `herdr-app do cockpit.remove` takes all of it out again.
4. Ask before connecting Claude Code. With their yes, run `herdr-app do cockpit.connect`,
   or let them click Connect on Claude's page, which says what it changes in settings.json.
5. Offer `keys.json` (`ctrl-shift-g` opens the panel, `alt-shift-down` goes to the agent that
   has waited for them the longest); ask before replacing a key they use.

## What you see

- **Strip** (30px high, 580px wide, Herdr's `chrome` background, a 1px `border` line on
  top, 11.8px `muted` text, numbers in Geist Mono). The instruments sit at the block's right
  end with a 1px divider just before them; room they don't need stays plain status bar.
  Left to right:
  - a gauge icon, a 46×5px speed tape, the speed ("18.4k/min", or "18%/h" as a share of
    the 5-hour limit per hour);
  - `5h` fuel: a 34×4px bar of what's left and the percent (green above 40%, amber below,
    red below 15%), then the pace mark (off by default: ▲ above the line that empties the
    window at its reset, ◆ on it, ▼ below), when it runs out if that's before the reset
    ("out 15:50", amber, red in the last 30 minutes) and the time to the reset (off by
    default: "↻4h41m"). Used up, it has only when you can go on ("back 16:40"). With an API
    key: "$9.40 today" in its place;
  - `7d` fuel, when it runs out ("out Thu") and its reset, `ctx 64%` for the focused agent;
  - today's CO₂ (off by default): "CO₂ 41 g", not shown while the past month
    is still being read. The first to go when the strip is short of room, before the reset
    times; a click opens the CO₂ page;
  - spare fuel, green like a warning: "spare 58%" when at least 40% of the 5-hour limit is
    left within 30 minutes of its reset (or of the 7-day one within a day), and you won't
    use it up (Settings → Limits);
  - the warnings that are on, as a colored dot and a word or two: "runs out early", "context
    full", "cache going cold", "fast mode", "not reporting", "runaway", "needs you" ("2 need
    you"), "back 16:40" (a limit stopped an agent), "trouble at Claude". Those about an agent
    that waits, runs away or was stopped jump to it when clicked; the last one opens the
    status page.
  - a date today or tomorrow from the calendars picked in Settings → Dates: a dot and "Juldagen & Rudaki Day today" in the accent, or "Franz Kafka's
    birthday tomorrow" dimmer; three or more name two and count the rest ("+1"), days off
    first and birthdays last, by name alone ("Juldagen & Isaac Newton today").
    Hover lists every one with its calendar; a click opens the Dates page. Short of room it
    drops its second name with the reset times ("Juldagen +2 today"), then the 7-day gauge
    goes, then it shows the first name alone, cut short if need be; only then does it go
    (and the 7-day gauge comes back).
  - Before Claude Code is connected: "connect Claude" in the accent color with a plug icon.
  - What shows is set in Settings → Status bar. A right click on an item turns its switch
    off (a warning's in Settings → Warnings), and a Herdr toast says so, "Hidden: 7-day
    limit", a click on which brings it back.
  - Only what matters most (a setting): one instrument, whichever that is right now. Quiet
    while idle (a setting): only the icon and the warnings that are on while no agent works.
- **Panel**: a column at the right, next to the terminals or to Files and Changes when they
  show (28% of Herdr's window to begin with, 368 to 460px; drag its edge for 368 to 640px),
  in the terminals' background color. A page taller than the column scrolls, between its top
  bar and the menu. For who picks a window: 460px wide, just above the strip, as tall as
  what it shows.
  Top to bottom:
  - a 44px top bar with a divider below: the name of the agent whose numbers these are
    ("Claude" when there's none), its model and effort as dropdowns ("Opus 5.5 ▾", "effort
    max ▾"), or "updated 12s ago" when there are none, and a close button. On the other
    pages the page's name, then on Network "checked 12:04" and a ↻ button, and on Dates
    today ("Fri 25 Dec"). The model's dropdown has a row for each family, Fable, Opus,
    Sonnet and Haiku: its name, for the newest one, and beside it every version ("5.6 5.5 5
    4.8"), the current one marked, and "usage credits" at the end of a family that costs
    those on top of the plan. The effort's lists auto, low, medium, high, xhigh and max.
    Picking one types `/model <alias or id>` or `/effort <level>` into that agent with `hc
    send`, and a note says so. While the agent waits on a question nothing can be picked,
    and the dropdown says why;
  - the answer, 26px: "Runs out around 15:50" (amber; red and "at 15:52" in the last 30
    minutes) or "Lasts until the reset", and under it "49m before the reset at 16:39, if you
    go on like this" or "at 16:39, with about 18% to spare if you go on like this". A third
    line says when the 7-day limit runs out before its reset; if that one stops you first,
    the answer is about it. "Just started" in a window's first 15 minutes, "Full again"
    between two windows. Once a limit is used up (the later one, if both are): "Back at
    16:40" and "The 5-hour limit is used up. It resets in 52m, and 2 agents go on by
    themselves then"; or in amber "Used up until 16:40" when agents go on and that costs extra
    (tokens still count 3 minutes later: usage credits, or an API key). Its tooltip says what
    the answer goes by. Under "Back at", dimmer, there's one of today's dates from the
    calendars and kinds picked to read (Settings → Dates → While you wait): "While you wait:
    the novelist Maria Edgeworth was born on this day in 1768.", or without a birthday "… today
    is Kanelbullens dag (Cinnamon Bun Day)."; another every half hour when there are more, and
    a click looks it up like one on the Dates page;
  - with an API key, which has no limits, the answer is "$9.40 today" ("Nothing spent today"),
    and under it "About $12 a day over the last 14 days" ("since Wed 25 Nov" until there are as
    many), or "Counted since 14:02" before there's a day to go by. A third line has a spend
    limit, should an organization have set one: "42% of your monthly spend limit is used ($212
    of $500). It resets on Mon at 12:00.";
  - speed: the number and its unit in a row of small text (the tooltip says what counts, and
    over what time), at its end the speed limit ("speed limit ≈ 22k", none once a limit is used
    up) or "learning the speed limit", and the speed bar under it. After a click on that, the
    new look's name stands there for 3.5 seconds ("Flight, look 3 of 16");
  - the speed bar (Settings → Speed → Speed bar; a click on it goes to the next look): a
    band across the panel, 36px high with 6px corners, filled up to the speed, with round tick
    labels under it and a small red arrow that points up at the speed limit's place between
    them. Nothing ends in a wall: water runs out in a last wave, fire in lower flames. All
    that follows the speed glides there on a soft spring.
    In the accent color, amber from 85% of the limit and red past it. A finished request
    shows as one big wave or the like, bigger for more tokens. Its looks:
    - Tide (the default): a sea in small blocks that rises and rolls faster with the speed,
      white where it's high, and a low, faint one beyond the speed; one big wave;
    - Flight: a small plane with its nose at the speed and a trail behind it, over hills and
      clouds of blocks that go by faster with the speed; a push up and ahead;
    - Fire: three rows of gas flames, blue instead of the accent; they flare up, with sparks;
    - Equalizer: 5px bars that dance, green, then amber, then red by their place on the
      scale; they all jump;
    - Stars: rows of stars that fly by, longer and faster with the speed, veiled beyond it;
      a comet;
    - Waves: three soft layers of sea that sway, and rise with the speed; a swell;
    - Heartbeat: a line over the last minute with a beat for every finished request, higher
      for a bigger one, "60 s ago" to "now" under it instead of the scale, and no arrow;
    - Snake: as long as the speed, and it crawls faster with it, over dots that go by; it
      eats an apple that you can watch go down. Past the limit it's a dragon with wings,
      spikes and fire; with nobody at work it sleeps, coiled up;
    - Hamster: a hamster in a wheel powers a string of lights that's lit up to the speed; a
      flash runs along all of it. Past the limit the lights are red and flicker, and the
      wheel takes the hamster around; with nobody at work it sleeps in there;
    - Race: an animal runs at the speed, over a ground that goes by faster and faster: a
      snail, from 25% of the limit a turtle, from 55% a rabbit, from 85% a cheetah, and past
      it the snail on a rocket. One takes over from another in a puff of smoke, and it jumps
      over a stone. With nobody at work the snail is in its shell;
    - City: houses at night whose lights are on up to the speed and blink a little, over a
      street with cars that go faster with it; fireworks. Past the limit a monster stands at
      the speed and breathes fire. With nobody at work a few windows are lit;
    - Train: a steam engine at the speed, with as many wagons behind it as fit (coal, a coach,
      a tank, crates, a giraffe), over hills and poles that go by. For a request they hop, one
      after the other. Past the limit the engine is up on its back wheels, and the wagons
      rattle. With nobody at work it waits at a station;
    - Aquarium: a striped fish at the speed, and a school of others behind it that come and go
      as it passes. They swim on: the bottom of the sea (plants that sway, corals, a chest),
      the rocks and the rays of light go by, each at its own speed. For a request food falls,
      and they dash for it. Near the limit a shadow goes to and fro, and past it a shark is
      behind the first fish, and the others get out of its way. With nobody at work the fish
      sleeps on the bottom;
    - Popcorn: a pan with corn in it, over gas flames that burn up to the speed. So far it's a
      heap of popcorn, higher at more speed, and now and then a piece pops out; for a request
      many do. Near the limit it's caramel, and past it hot chili, that jumps out ahead of the
      heap. With nobody at work the pan is cold, and a piece of popcorn sleeps in it;
    - Storm: rain up to the speed, denser and denser, out of clouds that go by with the wind,
      on a meadow with a cow that eats and looks up. A request is lightning, up to three bolts.
      Past the limit a tornado comes down at the speed, and the cow flies round it. With nobody
      at work it's a clear night, and the cow sleeps;
    - Bar: a plain 10px tape.

    Or Surprise me: another of the moving ones every day, picked by the day's number so that
    all come before one comes again. A click goes to the next surprise, and the days after go
    on from there;

    The motion has three paces (it's faster from 40% and from 85% of the limit), and stops 8
    seconds after the last agent did and the speed fell to nothing, or with Settings →
    General → Bar animation off;

  - limits: 5-hour and 7-day side by side, each a line with its reset and its value ("65%
    left") over a 6px bar, and as its tooltip "35% used, 65% left. At an even pace it would be
    40% used by now. It resets at 16:39, in 3h." With the answer off (Settings → Limits → When it runs out), each
    has a line of its own for that under the bar. Not there with
    an API key;
  - fuel saver (Settings → Limits → Fuel saver, on): while a limit runs out before its
    reset (and isn't used up yet), a line in a faint amber box under the gauges: "Make it
    last:" and the agent using the most (by tokens a minute over the runaway window, or
    else by 5-hour share), then a button for the next model down (Fable → Opus → Sonnet →
    Haiku, dearest first by price per token), one for the next effort down (max → xhigh →
    high → medium → low; none for auto) and a × that hides it until that limit resets. An
    agent already on the cheapest of both gives way to the next one. The buttons type
    `/model <alias>` or `/effort <level>` as the top bar's dropdowns do, with the same checks;
    their tooltips say a new model starts its own prompt cache (its next reply re-reads
    the whole context once);
  - glide path: "Glide path" and the switch "5-hour | Weekly | 14 days", with what its lines
    are on the right where there's room ("even pace", "your usual"), then a 64px chart from
    the window's opening to its reset: the dashed even pace, real use as a line with a light
    fill, a dot at now and a bright dashed line to where it ends if you go on like this (red
    when it runs out before the reset), with the times underneath; and faintly, your usual
    window. The chart's tooltip explains the lines, and says how this window compares ("11
    points more");
  - the usual window: Cockpit samples the 5-hour limit as it's reported (when it moves,
    and every 5 minutes) into `data/cockpit/windows.json` (times, percentages and token
    counts only, the last 30 windows), and draws the median of the finished windows it saw
    from near their opening, once there are 3 (Settings → Limits → Usual window);
  - the weekly glide path: with both limits known, a "5-hour | Weekly" segmented control
    takes the place of "· 5-hour" after the title (the last one used is kept in
    `data/cockpit/ui.json`). Weekly is the same chart over the 7-day window: a faint
    upright line at each local midnight and the days' names underneath (today's
    brighter, a day too narrow for its name left blank) instead of the times; real use
    from what Cockpit sampled of the 7-day limit (when it moves, and every 30 minutes)
    into `data/cockpit/weeks.json` (times and percentages only, this week and the two
    before); and the projection at the average pace since the week opened, as the 7-day
    gauge's note goes by. Before Cockpit has seen the start of the week, the line starts
    where it first saw it, and the mark's tooltip says since when;
  - daily use (Settings → Limits → Daily use, on): a third choice, "14 days", on the same
    switch (the only one shown when no limit is known; the title then reads "Daily use",
    and the title keeps 62px either way, so the switch stays put). A bar a day for the last
    14 days, 4px apart, as tall as the day's tokens against the busiest day (counted as the
    speedometer counts them), today's in the accent color and the rest fainter, each day's
    date under its bar (today's brighter) and on hover "Tue 22 Dec: 1.2M new tokens ·
    $14.20". On the right, "avg 1.2M a day" (the average of the days with any use). Cost is
    Claude Code's own estimate from its status line: each session's running total, the rise
    since it was last seen added to that day, counted from when Cockpit first saw one (that
    day's tooltip says "since 09:00").
    The counting behind it always runs (the CO₂ page and the Logbook need it too). The first
    time, Cockpit reads every transcript written to in the last 32 days, in the background
    ("reading past days…" until done), through a shell script that prints only each
    assistant message's time, id, model and token counts, the folders it names and the
    conversation's title (Herdr's QuickJS would choke on the JSON); then, every 5 minutes
    while the window shows (every minute while the CO₂ page or the Logbook is open), only
    what was written since. In `data/cockpit/days.json` it keeps, for each of the last 31
    days, the four token counts, how many of them were Sonnet's and Haiku's, and the cost;
    one sum of the days before those, and the first day it counted; today's tokens by
    session id; per transcript how far it was read (under a hash of its path, never the
    path); and per session its last cost. The file is written only if nobody else wrote it
    since it was read (so two Herdr windows never count anything twice). Each message counts
    once (by its id); a transcript first seen after that first read counts only from then on
    (a fork starts with copies). While there was no transcript at all, that first read is
    still to come (Claude Code's folder may be set only later). The Logbook's counts go into
    a file of their own the same way, with their own marks of how far each transcript was
    read: whichever is behind catches up by itself;
  - agents: column heads, then a row per Claude Code agent (40px, 8px corners, the focused
    one highlighted): a status dot, its name and the chosen columns (context as a bar and
    percent, prompt cache: "41m" or "cold ≈ 3%", speed, 5h share, cost, lines changed, time), and "now doing" under
    them, across the row. Who has waited for you for 3 seconds comes first, the longest wait
    on top; then the focused one, those at work and idle ones (Sort by changes that). At the
    side all of them show; in a window up to six, and with more only the rows scroll;
  - 5h share (on by default): each agent's share of the tokens used in the 5-hour window so
    far ("38%", "<1%"; the biggest in the foreground color), over every session that ran in
    its terminal, subagents included; the total also counts closed sessions and Claude Code
    outside Herdr, which have no row. Its tooltip gives the tokens and, once the cost of a
    point is learned, about how many points of the limit that is. The per-session token
    counts are kept for 5.5 hours for it. Sort by → 5-hour share puts the biggest first. With
    an API key the cost of each agent's conversation stands here, and a cold cache has its
    price in dollars ("cold ≈ $1.10");
  - now doing: from the newest main-thread line of the agent's transcript: the tool it
    runs ("editing hub.ts", a Bash call's own description, "searching for TODO"), "writing
    a reply" or "thinking", with how long past a minute ("· 2m"). While it waits for you,
    what it wants: "wants to run the flaky e2e tests · 3m", "wants to edit hub.ts", "asks
    “Where should it open?”", or "waiting for you" when the transcript doesn't tell. That's
    the first of its last message's tool calls without a result. Otherwise "finished 4m ago"
    or "idle for 25m", and a stop at a limit ("resumes 16:40") first. Privacy mode leaves out
    names ("editing a file", "wants to run a command"). Off: 28px one-line rows;
  - pull request (on by default): at the right end of that second line, the open pull request
    of the branch the agent is on, as its status line has it (`pr`): "PR 42, changes
    requested" in amber, "PR 42, approved" in green, and dim "PR 42, draft" or only "PR 42"
    while nothing is decided; on GitLab "MR 7, ready to merge". A click on it opens its page
    (only an https one) and doesn't go to the agent, and the keyboard gets to it after its
    row. Its tooltip says it in a sentence, with its age once the agent has been quiet for 5
    minutes ("seen 2h ago"). The text on the left is cut short for it if need be. One-line
    rows have it in their tooltip;
  - a footer with a divider above, only while a warning is on: each as a tinted pill in
    words ("Runs out early", "Waiting for you", "Context nearly full", "Cache going cold",
    "Fast mode", "Not reporting", "Runaway", "Stopped at the limit", "Trouble at Claude"),
    its sentence in the tooltip, and the same clicks as in the strip;
  - the menu, on every page and always in the same place: "Claude | Logbook | CO₂ |
    Network | Dates", five equal cells, what's about Claude first; then Settings behind a
    divider: a gear in a cell of 52px, with its name in a tooltip and an amber dot at its
    corner while an update waits. All are 40px high along the bottom edge, on the window's
    chrome color (the column's own at the side). The open page's is in the accent with a 2px
    line on its top edge. The page used last (never Settings) is kept in
    `data/cockpit/ui.json`.
- **Network page** (nothing in it is about Claude), top to bottom:
  - the verdict with a colored dot: "Online · 18 ms to the internet", "No internet",
    "Offline · no network", "A sign-in page is in the way", "Online, but DNS isn't
    answering"; under it the steps Link ✓ Router ✓ DNS ✓ Internet ✓ (? when it can't
    tell: many routers don't answer pings), and a sentence when something's wrong;
  - Speed test with Run test (solid; "Run again" after): Download and Upload bars with
    Mbps, "latency 2 ms · jitter <1 ms · when busy 2 ms", and when it ran and the data it
    used. Against speed.cloudflare.com with curl: 10 latency probes (each a new
    connection: the TCP handshake is the round trip, with no server time in it), downloads
    of 1, 10, 10 and 25 MB (8 more probes during the first 10 MB: "when busy"), uploads of
    1, 5 and 5 MB; the 90th percentile of the runs that took 0.1 s or more; a run taking
    6 s or more ends that direction (a slow line). The owner copy runs it, so closing the
    panel needn't stop it; the ping chart pauses meanwhile;
  - Ping (Settings → Network → Ping chart): one ping a second to the router and to
    1.1.1.1, the last 3 minutes, newest on the right; a gap and a red tick for a lost one,
    also while there's no network at all; averages and losses above it, amber from the third
    lost one. Only a system that
    has no `ping`, or doesn't allow it, gets a note instead (tried again every 30 s);
  - Connection: Wi-Fi (name, signal, band, rate) or Ethernet (device, speed), Internal
    (IPv4, and v6 when global), External (Cloudflare's trace: address and country, dots
    with "show" until clicked when Hide external IP is on), Router (with its ping), DNS,
    VPN (Tailscale, WireGuard, WARP…: "carries your internet" or "internet goes direct";
    a VPN interface counts only with an address beyond link-local, since a stopped
    Tailscale leaves tailscale0 up).
    Click an address to copy it.
  - Linux: `ip -j route get 1.1.1.1` (a lookup, it sends nothing) names the device, router
    and source address; `nmcli` the kind, Wi-Fi and DNS (`iw`, `resolvectl` and
    resolv.conf without it). macOS: `route -n get`, `ifconfig`, `networksetup`,
    `ipconfig getsummary` (newer macOS may hide the Wi-Fi name) and `scutil --dns`.
- **Dates page**, top to bottom:
  - Next four weeks: a lane per calendar picked (Settings → Dates → Calendars) in Settings'
    order, then Mine (the person's own dates) last, each 18px with its label on the left (as
    wide as the longest); 28 day columns from today, today's tinted in the accent and
    weekends faintly shaded; a 5px dot per date (up to three stacked on one day), days off in
    the accent and the rest dimmer. Hovering a dot names its dates, hovering a label says how
    many its lane has in the four weeks. Under the lanes: "today", then a date a week apart
    ("1 Jan"). In a window 14 lanes show at once, or fewer on a short screen, and the rest
    scroll;
  - Next dates: the next 8 within a year, a row each: "Today", "Tomorrow" or "Mon 28 Dec";
    the name (a day off's a little bolder) and "· Christmas Day" (its `about`, or
    "substitute day" for a weekday off standing in for a weekend one), "· writer, born 1883"
    for a birthday, cut short if need be; the calendar and "in 3 days" on the right. Hover
    for the whole of it, with the date and the kind. A click opens a web search (its
    `search`, or its name and the calendar's search word, a birthday's with what the person
    did); one of the person's own only when it names a `search`;
  - no calendar and no dates of one's own: "Pick the calendars you follow in Settings →
    Dates, or add dates of your own there. …" with Open Settings; every kind off: "Every
    kind of date is turned off in Settings → Dates."
- **CO₂ page** (how it's worked out is under "How it behaves"), top to bottom:
  - "≈ 41 g" in 26px, with "today" beside it;
  - Last 14 days: the daily use chart's bars in grams, "avg 35 g a day" on the right (the
    average of the days with any use), and on hover "Tue 22 Dec: 35 g · 0.10 kWh · 2.3M
    tokens";
  - four numbers side by side, each with its words above it: the month by its name
    ("December"; left out when counting began in it), "Since 25 Nov" (everything counted),
    "Electricity today" ("0.12 kWh") and "Water today" ("0.6 litres");
  - Today is about the same as: phone charges, hours of video streaming and the way by petrol
    car, side by side; left out on a day without use;
  - Agents today: a 26px line per open agent that used any, the most first: its name, a 150px
    bar against the longest and its grams, over every session its terminal ran today. A click
    jumps to it. Last and dimmer, "Closed, or outside Herdr": all other use. In a window up
    to six agents show; with more, or on a short screen, only they scroll;
  - under a divider, what kind of number it is: "An estimate from Watershed's 2026 numbers and
    the average US power grid. It could be a third of this, or double. Anthropic publishes no
    figures.";
  - or only a sentence: "Reading the last month of Claude Code's transcripts, once. …" the
    first time, "There's nothing to count yet. …" without any.
- **Logbook page** (how use is weighed is under "How it behaves"), top to bottom:
  - "The last 4 months" and a button "Whole year" (then "The last 12 months" and "4 months";
    the one used last is kept). Under it a small calendar for each month, four in a row: its
    name, then weeks from Monday, a square for each day up to today, 8 to 16 px as the width
    allows, 2 px apart. (A window under 800 px has no room for the whole year, nor the
    button.) One color, the theme's accent, in four steps by the square root of the day's
    use against the biggest day of the twelve months; gray without use, and fainter before
    the logbook began. Today has a thin ring. Its tooltip: "Mon 2 Nov: 1.2M new tokens.
    shop-api 60%, website 30%, infra 8% and 1 more." A click on a day with use rings it
    brightly, and the rest of the page shows that day alone. Under the calendars: "Click a
    day to see only that one.", and the shades from "less" to "more";
  - "Where it went" and "Today | 7 days | 30 days" (the one used last is kept), or with a day
    picked "Tue 22 Dec ×" in their place, whose click goes back to them;
  - "Projects | Conversations", then a line each, the most first, with a bar against the
    first and its share of all use ("19%", "<1%"). The first 8 show, then "12 more" with
    their share: a click shows them all. A project is the folder Claude Code was started in,
    by its name ("work/app" where two have the same); a worktree, Claude Code's or Herdr's,
    counts with the project it was made from. A click on one shows only its conversations,
    with "All projects › shop-api" in place of the title and the switch, and only its days
    above ("shop-api, the last 4 months"). A day over a month old has only its projects:
    "Conversations are kept for a month. Older days show projects only.". At a line's end a
    small arrow when a click opens it, or a copy sign when it copies;
  - a conversation has a second line: its project, then when it was last used ("today",
    "Tue 22 Dec") or, in amber, what made it dear: "71% over 200k tokens" (that part of it
    went to messages sent while it was that long; from 25%) or "went cold 4 times" (from 2).
    A click goes to its pane, or for a closed one copies `cd '<folder>' && claude --resume
    <id>` and says so above the menu;
  - a tip, on the amber ground of the fuel saver, about the habit whose change would save the
    most: "Save up to 18%" with "Long conversations are read again for every message. …" (from
    10% of all use) or "After a long break the whole conversation is written to the cache
    again. …" (from 5%), then the conversation to begin with: one that's open now and has 2% or
    more of it, with a button that goes there ("In “Search”, which is open now, it's 3%."), or
    else the one with the most ("In “Checkout” alone it's 13%.") and a button for the list of
    conversations. None for a single day;
  - or only a sentence while the past month is read, or without any use.
- **No internet** (Settings → Status bar → Internet, off by default): "no internet",
  "offline" or "Wi-Fi sign-in" in the strip after two failed checks in a row; a Herdr toast
  "Back online" when it's over. With the page closed its check is one HTTPS request a minute; the steps
  run only when that fails. Clicking it opens the Network page.
- **First steps**: until Claude Code is connected, Claude's page is "Two steps left" ("One step
  left" once Cockpit is in the layout) over "Then you see here when your limits run out.", the
  steps, "Not now", and the agents without the numbers that aren't there yet. 1 is "Put
  Cockpit in your status bar" with Add, and turns into a tick; 2 is "Let Claude Code tell
  Cockpit your limits" with what that changes in plain words in a box (now: no status line, or
  your own; after: Cockpit listens in, and it looks as before), Connect, and "Show the exact
  change", which puts the two commands in the box. Connect works at once, and a note says so.
  Once it's connected, a layout without Cockpit has only a small card with Add over the page.
  "Not now" and the card's × hide them (Settings → General → First steps).
- **Settings** (the menu's last page): a list of groups, one for each thing Cockpit shows,
  each a name, a line on what's in it and an arrow, with "Problems in config.json" under
  them. A group is a page of its own with an arrow back to the list before its name; Settings
  in the menu always opens the list. Its rows are what shows in the panel, then "How it
  works", and each explains itself in a tooltip. A group taller than
  there's room for scrolls, with a bar that stays visible. New kinds of thing get a group of
  their own:
  - Status bar: a picture of the bar as it is now, in as many lines as it takes, made of the
    same items but without what takes clicks. Under it "How much": Small (speed, 5-hour
    limit, when it runs out, warnings), Normal (also the 7-day limit, context and days; the
    default), Everything (also the pace mark, the time to the reset and CO₂), and "My own"
    when it's none of these, which a click on a size keeps to go back to. Then a line that
    says what a right click does, or what there's no room for in the bar. Then a switch for
    each item, with a few words on what it looks like. Internet is there too, but no size
    turns it on, since it sends requests. Last, Only what matters most and Quiet while idle;
  - Speed: the tape on Claude's page, the speed bar's look (a small picture of each, four a
    row, of which only the picked one moves, and under them a row with a question icon,
    "Surprise me · another look every day"), each agent's speed, the unit, what counts, the
    average, the tape's scale and the speed limit;
  - Limits: when it runs out, the gauges, fuel saver, the charts, the 5-hour share, what's
    left or used, amber and red, spare fuel;
  - Agents: the agent list, its columns and order, whose context shows, amber and red for it,
    and Hide names (the Logbook's too);
  - Warnings: on Claude's page, which ones, and what sets off Runaway, Waiting for you and
    Trouble at Claude, with Resume at reset and Soft landing (off by default; with 3, 5 or 10% left);
  - Network: Ping chart and Hide external IP (off by default);
  - Dates: Calendars (36, from African to World, each off until picked: a small button each,
    side by side, tinted with an accent border when picked; "3 picked. Hover one to see
    what's in it." above them), Kinds of date (Days off, Flag and national days, Traditions
    and food days (off by default), People's days, birthdays among them, and Culture days),
    While you wait (on by default), and Your own dates: Create dates.json, then the file's path with Copy path, how many
    dates work, and "Problems in dates.json";
  - CO₂: the power grid it's counted with (US, EU or World; any other number in config.json);
  - General: Claude Code's connection, with the same box and buttons as the first steps, or
    Disconnect…, which shows its change before it happens; the status bar placement with Add
    or Remove, Cockpit opens (At the side, the default, or In a window), First steps,
    Updates, Look (clock, reset times, color-blind palette, bar animation), Refresh every,
    and the config file's path with "Reset to defaults".
    Reset keeps the old file as `config.old.json`, and so does the first click in Settings
    when config.json has a mistake in it, since it writes the file anew.

## How it behaves

- The speed is tokens per minute over the last 2 minutes across every Claude Code session,
  counted once per message. "New" tokens leave out cache reads; Settings can count all
  tokens or output only.
- The speed limit is `(100 − used%) × tokens per point ÷ minutes to the reset`. Over it the
  tape and readout turn red; within 15% of it, amber.
- Tokens per point come from three places, each leaning on the next for what it's short of 20
  points: the last hour while Cockpit watched (once that moved 2 points); the whole window
  since it opened (all transcript tokens since then ÷ used%, once the transcripts are read
  back to its start); and the usual cost, the median of the last 5 finished windows with at
  least 5% used (their tokens go into `windows.json`), from which the result strays 4 times at
  most, since use on another computer moves the limit without tokens here. So a new window's
  first points, which can be off a hundredfold, don't throw it. Without earlier windows it
  takes 5 points used; until then the speed shows in tokens.
- What a break costs: with a cold prompt cache the next message writes the conversation to it
  again (`recache_tokens_if_cold`), at 1.25 times the price of new tokens, or twice for a
  cache that lasts an hour. That price ÷ the price of a point of the 5-hour limit, learned the
  same three ways (`src/core/prices.ts`), is the "≈ 3%" in the cache column. Checked against
  recorded limits: 40 such messages moved them by 1.25 times as much on average, give or take
  a lot each time. Under half a percent it only says "cold".
- When a limit runs out is one forecast for all that says so: the answer at the top, the
  strip, the warning, the chart's dashed line, the fuel saver and Soft landing. The 5-hour limit's
  goes by the mean of two speeds: used% ÷ the time since its window opened, and the tokens a
  minute of the last 30 minutes ÷ tokens per point (only the first until that's known). The
  7-day limit's goes by the average of the last whole days since its week opened, so a night
  isn't a break. Less than 5 minutes (7-day: an hour) before the reset counts as lasting. It
  shows in steps of 5 minutes, of one minute in the last 30 minutes, and a time stays until
  the forecast has moved by most of a step, so it doesn't flicker.
- Somebody pays by use (an API key, a cloud provider) when Claude Code is connected, a day in
  days.json has a cost, and no limit is known, or the last known ones reset on a day before
  that one. What a session costs counts as soon as its status line says it, and goes into
  days.json with the next count; a new session's starting point is saved at once.
- The glide path is the straight line from 0% at the window's opening to 100% at its reset;
  within 5 points counts as on it.
- The warnings. Runs out early: a limit runs out before its reset by that forecast. Context
  nearly full: 80% (red at 90%). Cache going cold: the prompt cache of the focused agent (not at
  work) or of one that waits for you goes cold within 5 minutes (within one when it lasts
  for 5), and going on after that would cost 1% of the 5-hour limit or more (with an API key,
  20 cents): "Cache going cold ≈ 7%". A click goes to that agent. Fast mode: a busy agent runs in it. Not reporting: an agent has worked for
  10 minutes without reporting while Claude Code is connected (one long step doesn't count).
  Runaway: one agent's own speed, averaged over 15 minutes of non-stop work (it never waited
  for you), beats the speed limit (20k a minute until it's learned). Waiting for you: an
  agent has for 2 minutes. Stopped at the limit: a usage limit stopped an agent (its row says
  "resumes 16:40") or it landed before one ("landed, resumes 16:40"). Trouble at Claude (off
  by default): status.claude.com reports Claude Code or the Claude API degraded (amber) or
  down (red); it's read every 5 minutes.
- Resume at reset (on by default): Claude Code writes a limit's refusal into the transcript
  (`apiError: "usage_limit_reached"` with `resetsAt` and `rateLimitType`). When an agent's
  last main-thread turn is one and it hasn't carried on by itself 5 minutes after the reset
  (newer Claude Code continues on its own about 90 s after it), Cockpit types "continue"
  into it with `hc send`: only within 30 minutes of the reset, never while the agent is
  blocked or working, never when `hc read` shows a menu near the bottom of its screen
  ("❯ 1." — Enter would pick an option such as "Switch to usage credits"), at most twice
  (3 minutes apart). A blocked agent's row says "held till 16:40". While a limit is 95% used
  (or low enough to land) or an agent waits, Cockpit keeps reading every 30 s even with
  Herdr's window hidden.
- Soft landing (off by default): once at most 5% of the 5-hour limit is left (3 and 10% to
  choose), or 1% of the weekly one, and it runs out before its reset by the forecast
  above, Cockpit types this into each agent at work with `hc send --if working` (Claude Code
  hands it over between two steps): "Automatic message from Cockpit: 95% of the 5-hour limit
  is used. It resets at 16:40. Finish the step you are on, leave the files in a working state
  and start nothing new. Then stop with a short note: what is done, and what comes next."
  Once per session and limit; only after 2 minutes of work, so a small job isn't
  interrupted; never while it's blocked; and only into agents whose own reading has that
  reset, so not into another account's or an API key's. Its row says "landing"; quiet for 5
  seconds, it has landed. A minute after the reset, with Resume at reset on, Cockpit types
  "Automatic message from Cockpit: the 5-hour limit has reset, so you can go on with your
  work. If nothing is left to do, say so and stop.", also into one still at work by the first
  message, and instead of "continue" into one the limit stopped after all; but not when
  someone talked to the agent since it landed. `landings.json` in Cockpit's data folder
  (mode 600; sessions and times) holds who was asked, written before anything is typed: a
  restart or a second Herdr window never asks twice.
- Agent status dots: working amber and pulsing, blocked red, done blue, idle a hollow ring.
- Fills glide (native width transitions, and springs for what follows the speed and for the
  speed limit's arrow), as fast as the Bar animation setting says; with it off nothing moves
  by itself, the working agents' dots neither. Nothing animates on a timer. Work pauses while
  the window is hidden (except for Resume at reset, above). The speed and bars refresh at the
  Refresh every setting while an agent works (every 30 s when none does); limits update the
  moment Claude Code reports them.
- A click on the strip opens the panel on the page of what was clicked: the gauges' is
  Claude, whatever page was shown last, the internet warning's Network, the dates dot's Dates,
  today's CO₂'s is CO₂ and "connect Claude"'s the first steps. A second click on the same
  item closes the panel, wherever the menu went since, and so does a click on an item whose
  page is already showing. "Cockpit" in the command palette and `cockpit.panel` open the page
  shown last.
- At the side the panel is a block of the layout that `layout.show` and `layout.hide` open
  and close, so it stays as it was left: through a restart, in other spaces, next to Files
  or Changes. Its × empties it at once but keeps its place for 400 ms: a terminal takes that
  place, whose own × is right there and ends what runs in it without asking, so the second
  click of a double one mustn't get to it.
- A layout without the column (Cockpit's from before 0.9, or someone's own) gets it at the
  first click on the strip, and a note says so and how to have a window. If the layout's file
  can't be changed, the panel is a window, and Settings → General says why. Picking At the
  side or In a window moves the open panel there, on the page it was on.
- "Cockpit" in the palette opens a dialog, since that's what Herdr does with a mod. With
  Cockpit in the layout that closes unseen and the panel shows in its place; before that it
  has the first steps, and Add moves on to the column.
- A window opens without taking the keyboard from the terminal. A click anywhere in it
  takes it; Esc then closes an open dropdown, or else the window, and Herdr gives the
  keyboard back to the terminal. A page change hands it on to the new window. Clicking an
  agent gives it to that agent's pane.
- The window can be dragged; its controls don't start a drag.
- `cockpit.waiting` ("Cockpit: go to the agent that needs you") focuses the pane of the agent
  that has waited for you the longest, and from one that waits the next, round and round; with
  the keyboard in Cockpit it starts at the first. With nobody to go to a note says so, for 3
  seconds. A click on "needs you" does the same.
- **Without a mouse:** Herdr's keys from pane to pane (Alt+L) go into the column, and "Cockpit:
  use the keyboard" (`cockpit.keys`) goes into the panel wherever it is, opens it first if it's
  closed, and goes back the second time. Tab and Shift-Tab go round the controls; the arrows
  through what belongs together, which is one stop for Tab (the menu, a list, a setting's
  choices, the looks, the calendars, the Logbook's days); Enter and Space click; Page Up and
  Page Down scroll. Esc closes a dropdown, or else gives the keyboard back to the terminal. A
  line in the accent color is around the control with the keyboard, while the panel has it, and
  what scrolls brings that control into sight. It comes in at the control it was on last on
  this page, or else at the page's name in the menu. When its control goes away, it goes to
  what opened that (a dropdown's word, the way back of a new page) or to the next one; from
  one window to the next, and between the side and a window, it goes along. A click with the
  mouse at the side or in the status bar never takes it from the terminal.
- **Screen readers:** each control says its name, what it does and whether it's on, so that it
  makes sense alone ("Cockpit opens: At the side", "api-refactor, in work, Opus 5.5 … Go to
  it"), and gauges, charts and titles are said in words too.
- Its menu stays put while pages change, though Herdr keeps a window's top edge and makes it
  as tall as what's in it. So every page, each group of Settings too, is a window of its own,
  opened twice: first unseen (no frame, invisible) to be measured, then where that height
  puts its bottom edge; the window before it closes once the new one shows. A dragged panel
  keeps its own bottom edge. The panel moves back into place the same way, once a second at
  most, when its height, Herdr's window or the zoom changes.
- When the 5-hour window resets, Claude Code drops it from idle sessions' status lines;
  Cockpit keeps the last window it saw (in `data/cockpit/limits.json`) and shows it full,
  "new window", until a session reports the next one.
- Usage can also fall before its reset (a bigger plan, a raised spend limit, a reset by
  Anthropic). The gauges follow it down with the first reply that says so: one asked for
  after the higher number was seen, at least 5 points lower. What idle sessions go on
  saying from before is remembered in `limits.json` and left out.
- **Updates** (Settings → General → Updates: "Check for updates" and "Install updates by
  themselves", both on by default). A minute after Herdr starts, then once a day (an hour
  after GitHub couldn't be reached), and only while Herdr's window shows, it asks
  `api.github.com/repos/blacksrc/herdr-cockpit/releases/latest` (curl, User-Agent
  `herdr-cockpit`; a 404 means no release yet). A newer release (not a draft or a
  pre-release, a plain `vX.Y.Z` tag, both files on this repository's download path) is
  downloaded to `data/cockpit/update/`, checked against `SHA256SUMS`, unpacked with fresh
  file times (`tar -m`), checked to be Cockpit at that version, and checked with `herdr-app
  check`. Then the files that changed are moved in one by one (renames, `main.js` last, then
  touched), after the old folder is copied to `update/previous`; a move that fails puts the
  old files back. Files the release doesn't have (Herdr's `gpui-kit.d.ts`, say) stay. A swap
  cut short is finished at the next start (`update.json` says one is under way; a lock in
  `update/swap.lock`, stale after 2 minutes, keeps two from running at once). The reload
  then shows a Herdr note "Cockpit updated to 0.2.0" with the first point of its notes and how
  many more there are, a line for each version that was skipped (up to three, out of GitHub's
  list of releases, asked for once more; only the newest one's first point without it, or with
  "Check for updates" off); clicking it
  opens the release's page, or the list of them after several. A version that failed isn't tried again by itself for 6 hours. A
  copy that's a link, a git checkout or the `mods/cockpit` folder of Cockpit's own
  repository never replaces itself (it still says when a version is out).
- Settings' card says "Cockpit 0.2.0" and "Up to date · checked 14:02", "0.3.0 is out: …",
  "Installing 0.3.0…", "Updated from 0.1.0", "Couldn't update to 0.3.0: …" (red, Try
  again), "No releases yet" or "Couldn't reach GitHub"; Check now, Update now and What's new
  buttons. While an update waits for a click or failed, an amber dot on Settings' gear in
  the panel's menu and on General in its list leads there, after a restart too
  (`update.json` keeps the version found).
- **Dates** come from rules (`when`, listed in `src/core/dates.ts`), worked out on the
  computer: a fixed date, days from Easter Sunday, a date in the Persian calendar (its new
  year worked out by Cockpit), the first such weekday on or after a date, the Nth or last
  such weekday of a month, and "every N years from YYYY". Nothing goes online until a date
  is clicked. A date with `born`, the year, is a birthday and `name` the person: over 1,300
  writers, artists, musicians, film makers and thinkers who have died, each checked in two
  sources (`src/core/calendars/index.ts` says how). The person's own are in
  `data/cockpit/dates.json`, a list like
  `[{"name": "Mum's birthday", "when": "03-14", "kind": "people"}]` (also `about`, `born`,
  `search`, `substitute`); it's read again when the data folder changes, like config.json.
  They show whichever kinds are picked; `kind` only sets the look. A date or field that
  can't be used is skipped and named under "Problems in dates.json". Create dates.json
  writes one example date and never writes over a file that's there.
- **CO₂** is an estimate, worked out as it's shown (`src/core/co2.ts`; the README names the
  sources) from the tokens in `data/cockpit/days.json`. Grams are never saved, so another
  power grid changes the past days too. Watt-hours per million tokens on a large model, its
  data centre included: 319 for new input and cache writes, 31.9 for cache reads, 957 for
  output; Sonnet's tokens count for 0.6 of that, Haiku's for 0.2 and any other model's in
  full. Grams are kWh times the power grid's (341 US, 210 EU, 458 world, or `co2.grid`),
  water 4.9 litres per kWh, a phone charge 0.019 kWh, an hour of streaming 0.077 kWh and a
  petrol car 162 g a kilometre. Nothing goes online for it.
- **The Logbook** weighs use by what it costs on Claude's API (`src/core/prices.ts` has the
  price list), since tokens aren't alike and Anthropic doesn't say how it counts a limit: a
  token of the answer 5 times a new one, one written to the cache 1.25 times (2 for an hour),
  one read again 0.025 to 0.1 times, each at its model's price. Only shares of that show,
  never money. The long part of a conversation is what each message reads again over 100k
  tokens. It went cold when a message came after the cache had run out (an hour, or 5 minutes
  when nothing was kept for longer) and wrote over half of at least 50k tokens again; what
  that cost is the writing less a read. Subagents count with their session, but aren't long
  or cold: nobody can help that. `data/cockpit/logbook.json` keeps each day's use by project
  for good (about 20 kB a year; the 20 biggest projects of a day by themselves), and for 31
  days each conversation's title and use by day, 400 of them at most. It's made readable only
  by the person (600), and stays under the 1 MiB Herdr reads.
- The panel remembers its page, its glide chart's limit and how many days the surprises are
  ahead in `data/cockpit/ui.json` (Herdr's localStorage keeps one store per set of props, and
  the panel's props change with its height). Each save reads the file first and changes only
  its own field.

## Built from

- **Layout:** a `row` in place of `status`: `workspace-status`, then `cockpit` with
  `props.role = "strip"`. The column is the block `cockpit-side` with `props.role = "side"`,
  a size in px, `min` 368 and `max` 640: in the row that has the column `panel` (Files and
  Changes), after that one, or else in a new row around the terminals. As a window the panel
  is `openOverlay({ kind: "window", at, props: { role: "panel", page, window: true, at,
  height } })`; `mod.open` shows it as a dialog.
- **Mod:** `mods/cockpit/main.js` is built from TypeScript in `src/`. One shared engine
  (`src/host/hub.ts`) reads the data; one copy at a time owns it, and the others redraw when
  it publishes. The speed bar's figures are drawn by `art/`: each film of `src/core/films.ts`
  becomes SVG files in `mods/cockpit/looks/`, its poses side by side. A text of spaces with
  `.frames(…)` pushes them along behind a window one pose wide (`src/ui/films.ts`), so Herdr
  plays them by itself, without a timer in the mod. Lines push down as spaces push to the
  right, so what a text like that is next to can follow any path. All texts share one clock.
  What takes a click is made by `control` in `src/ui/controls.ts`; the keyboard's way through
  them is in `src/ui/keyboard.ts` and `src/core/focus.ts`, with `"focusable": true` in
  `mod.json`.
- **Data:**
  - `bin/cockpit-tap` (POSIX sh) wraps Claude Code's `statusLine.command`. It saves
    `{v, at, terminal: $HC_TERMINAL_ID, data}` to `~/.cache/herdr-cockpit/claude/<session>.json`
    (mode 600, atomic rename), then `exec`s the original command with the same stdin.
  - Cockpit watches that folder with `watchFolder`, and finds transcripts with `find -H
    ~/.claude/projects -name '*.jsonl' -mmin -305` (subagents' included, each counted toward
    its session; `-H`, since that folder may be a link). It reads new bytes with `tail -c
    +offset | awk`, keeping whole lines.
  - The models to pick from: `catalog.config.models` in the last fetched
    `<claude>/cache/model-catalog/<account>-<hash>-cc.json` (Claude Code renews it about
    hourly), without those marked `disabled`; `provider_alias_targets` says which version an
    alias is, `billing: "usage_credits"` which cost extra. It's Claude Code's own file, not
    a documented one: without it (an API key, another provider) the dropdown shows the
    versions in `src/core/catalog.ts`.
  - Status-line fields used: `rate_limits` (`five_hour`, `seven_day`, `spend_limit`),
    `context_window`, `prompt_cache`, `model`, `effort`, `fast_mode`, `cost` (USD, lines
    added and removed, API time), `pr`, `session_id`, `transcript_path`.
  - Trouble at Claude only: `fetch("https://status.claude.com/api/v2/summary.json")` every 5 minutes.
  - Network page: see above; curl when it's there, else `fetch` (timed as a whole, and no
    speed test).
  - Dates: a file per calendar in `src/core/calendars/` (its sources named at the top;
    people and days that stand for a dictatorship, a regime or its ideology left out), and
    the person's `data/cockpit/dates.json`.
- **Herdr functions:** `agents`, `focused`, `theme`, `settings`, `exec` (and `hc send` through
  it), `readTextFile`, `writeTextFile`, `watchFolder`, `openOverlay`, `closeOverlay`,
  `layout`, `layouts`, `shared("layout")`, `run` (`pane.focus`, `layout.show`, `layout.hide`,
  `layout.switch`), `nextCommand`, `props`, `checking`, `window`, `fetch`, `notify`,
  `cx.write_to_clipboard`, `cx.focus_handle`, `cx.bind_keys`, `cx.new`, and `fs/promises`
  (`mkdir`, `readdir`, `unlink`).
- **Commands:** `cockpit.panel`, `cockpit.settings`, `cockpit.connect`, `cockpit.disconnect`,
  `cockpit.claude`, `cockpit.network`, `cockpit.dates`, `cockpit.co2` and `cockpit.logbook`
  (the panel on that page), `cockpit.keys` (the keyboard into the panel, or back),
  `cockpit.waiting` (the agent that needs you),
  `cockpit.speedtest`, `cockpit.update` (check now and install a newer version),
  `cockpit.whatsnew` (the notes). Herdr itself sends `focus` when the keyboard comes in.
- **Releases:** release-please (`.github/workflows/release.yml`,
  `release-please-config.json`) bumps `package.json` and `mods/cockpit/mod.json` in a release
  pull request; merged, a second job runs `pnpm verify`, checks the versions match the tag
  (`scripts/check-versions.ts`) and attaches `git archive --prefix=cockpit/
  HEAD:mods/cockpit` as `cockpit.tar.gz`, with `SHA256SUMS`; then the web demo of the same
  tag goes to GitHub Pages (`.github/workflows/web.yml`).
- **Web demo:** `web/` runs `src/` unchanged in a browser, on stand-ins for Herdr's modules,
  with demo mode's numbers (`web/README.md`). `scripts/check-web.ts` clicks through it.
- **Settings file:** `~/.config/herdr-app/data/cockpit/config.json`, every setting written out.

## Watch out

- Give every text a `text_size`, its own or from what's around it: without one Herdr draws it
  at a size that doesn't follow its zoom (`pnpm web:check` finds them).
- Herdr shows a tooltip on one line, however long it is, and cuts it off at the window's edge.
  It does keep line breaks: `hoverText` (`src/core/format.ts`) puts one in lines of 72
  letters at most (`pnpm web:check` finds what's longer).
- Change the person's layout in its file (`layouts/<name>.json`, with `writeTextFile`'s
  check): Herdr shows that at once and windows stay open. `layout.set` takes no more than 16
  levels, and Herdr's main layout has more once it's in a column with a bar under it.
- Herdr resets its own layouts at every start (`installed.json` lists them as
  `"layout:<name>"`): put Cockpit in a copy, and switch to it as the very last step.
- A block's copy of the view starts the first time the block shows, and goes on while it's
  hidden: let go of what a closed window would lose (an open dropdown, a shown IP address).
  Commands reach only copies that show.
- `layout()` tells right after `layout.show` or a new file what was before: ask again until
  it changed. Herdr remembers a block as hidden by its id, also for one that's new.
- A layout switch closes every copy of the view, and a closing copy cancels its pending
  calls, even a detached task's (`owner: null`): the promise never settles and `finally`
  never runs. Any busy mark set around such work must also be cleared when the copy
  closes (`src/host/jobs.ts`), or that work never runs again.
- When files change again while a reload is under way (an update, a `git pull`), Herdr
  starts every copy once more from the same code, without closing the ones it had just
  started: their timers and calls simply stop, and whatever they held in the module stays
  held. So each copy says every second that it's there, and one that misses three ticks of
  another is treated as closed (`src/core/copies.ts`).
- curl's `-w` reads its format from a file when the value starts with "@": start it with
  "\n".
- Herdr reloads a mod when one of its files gets a new modification time: a rename that
  keeps the old time (tar's default, `cp -p`) doesn't count. A program the mod started
  (`exec`) keeps running through a reload and a layout switch.
- A mod's `readTextFile` and `fs` read under the home folder and write under
  `~/.config/herdr-app`; elsewhere a read comes back empty. Right after a reload a read can
  come back empty too: `readSure` (`src/host/read.ts`) reads a file that's there again
  before it counts as gone, the updater re-reads too, and it changes `update.json` by
  reading it, editing and writing it back with `writeTextFile`'s check, never from memory.
- config.json says where Claude Code keeps its files: read it before the first look for
  transcripts, or what was used while Herdr was closed is looked for in the wrong place.
- `ping` may speak the person's language ("Zeit=", "temps="), so run it as
  `env LC_ALL=C ping`. Offline it doesn't time out, it fails at once: exit 2 on Linux
  (1 with busybox), "Network is unreachable".
- 1.1.1.1 is blocked in some networks: the internet is only gone when
  `http://cp.cloudflare.com/` doesn't answer with 204 either.
- A popup opened from a key or the palette lands at the pointer, which may be outside
  the window: the panel is a `window` overlay with an explicit `at` instead.
- A window or dialog with no `height` is as tall as its content and follows it, but a
  window keeps its top edge where it opened and can't be moved by its mod: to move it, open
  another and close the first once that one reports its size (`on_size_change`). Closing it
  first leaves a frame with neither. Herdr brings a window opened outside its own back into
  view, so one that's only there to be measured has to be `invisible()` as well. The window
  has no `key`: a key remembers where it was last dropped (`windows.json`), even 2px off by
  a click, and then ignores `at`.
- A dialog is cut off at 85% of the height of Herdr's window, its frame included (measured):
  the panel keeps under that, or its menu would be what's cut off.
- A scroll area needs a set height, with none it lays out at zero: Settings is drawn without
  one first, and then as tall as its content was. While it's open its content is measured
  inside the scroll area, and a change of height opens the window again rather than growing
  it over the status bar.
- Herdr keeps a window drag's moves and its release to itself. The first mouse move after it
  tells where the window went: `position` less `local_position` is the page's corner.
- Herdr's QuickJS has no `Intl`, `TextEncoder` or `structuredClone`, and
  `import.meta.url` is undefined. The mod finds its folder from a stack trace, falling back
  to `mods/cockpit`.
- `fs/promises` may only write under `~/.config/herdr-app`: the tap folder is made with
  `exec("mkdir")`, and `settings.json` is written with `writeTextFile` (compare-and-swap).
  A symlinked `settings.json` is written through its link.
- Claude Code repeats a message's usage on 2–4 transcript lines: count by message id.
- Rate limits reach the status line only after a session's first reply, and an idle session
  keeps rewriting old numbers: take the highest usage within a window, and a later reset
  over an earlier one, unless a new reply says it fell (`afterReply`). Once a window resets,
  every idle session leaves it out: remember the last window seen (saved in
  `data/cockpit/limits.json`) and show it full ("new window") rather than letting the gauge
  vanish.
- Herdr clips an element's children to a rectangle, not its rounded corners: give each fill
  at least its bar's height in width, and paint a picture's corners over it in the color
  behind it.
- `items_baseline` doesn't line up text of different sizes. Align bottoms (`items_end`) and
  lift the smaller text by 0.454 × the size difference (Geist's metrics at GPUI's 1.618
  line height); measure on a `herdr-app shot`, since a row centred on a fractional pixel can
  round a pixel off.
- Herdr stops a `render` that isn't done after 50 ms on the clock, also when the computer is
  just busy, and shows an error over the last view that worked. So what there is to show is
  worked out before the drawing (`redraw` in `src/main.ts`, `hub.freshen`), and what takes long
  to draw is in parts (`src/ui/kept.ts`): views of their own (`cx.new`) with 50 ms of their own,
  drawn again only when something in them changes. The speed bar's lists of frames are made with
  little work (slices of one string, no sine per block), once for each width and pace, and only
  what's in sight gets an element. A stopped drawing runs no `finally`.
- The engine's own pauses count too: now and then QuickJS cleans up its memory, for 15 to
  120 ms, whenever an object is made and there's half as much more than after the last time.
  So a timer holds 16 MB for a moment each second while it makes one (`src/core/memory.ts`),
  and the engine does it there, not in a drawing. It has 256 MB in all, with Herdr's own parts.
- Herdr takes `cx.notify(view)` for such a part only from its panel's own clicks, timers and
  tasks, and throws in a task that another copy woke (the status bar's, which reads for both).
  It misses one that comes while it draws a frame. Make the views in `init` or in the panel's
  timer, since one made in a drawing, or right after it, goes with the part that was drawn
  last, and use them again: at about 10,000 Herdr itself ends.
- Herdr's own Tab runs from a mod at the side into its tab bar, whose stops have no names. So
  every control has `tab_stop(false)` and the panel asks for Tab with `cx.bind_keys` and a
  `key_context`, once per load. Herdr forgets that when keys.json changes: from then on Tab
  arrives in `on_key_down`, like the other keys. Enter and Space click by themselves.
- Handles (`cx.focus_handle`, `ScrollHandle.new`) are made in `init`, and `focus()` throws in
  `render`: call it in a microtask after it. One handle goes from control to control. While it
  has the keyboard something has to track it, or the keys go nowhere until the next click.
- `pane.focus` takes Herdr a moment, and a drawing of the panel meanwhile cancels it: any key
  the panel hears makes one. So it stops to hear them first, holds the handle, and asks again
  until the keyboard is gone (`Board.leave`).
- With `"focusable": true`, a press of any mouse button that gets through to Herdr takes the
  keyboard from the terminal, in the status bar too: stop them all (`calm`).
- A name (`accessibility_label`) gets to a screen reader only from gpui-base's own controls, so
  one of those lies unseen over each of Cockpit's. One inside an element with a `role` of its
  own makes every name vanish. Herdr drops a mod's names in each frame that doesn't draw it (a
  terminal that prints is enough), and Orca keeps quiet about one that comes back: while the
  keyboard is in the panel something unseen moves in it, and the names get new ids when it
  comes in (`Board.awake`).
- Let Herdr do the moving: text `frames`, a `loop` on a size or place, a `transition` to a
  new one. `loop` starts over when its `from`, `to` or `period` changes, and `frames` when
  its time does: a change of pace or color fades between two layers that are always there,
  the one out of sight empty, and a new height is a glide of the box around them.
- What follows the speed is a `spring` with damping 1: a `transition` starts over from a
  standstill with every new speed, and that's a jerk each time. Two springs with the same
  `response` stay in step, so a clip's edge and what travels at its end (the last wave, the
  last flames) never come apart. Make whatever hides a cut at least as tall as what's cut, let
  a clip begin left of the picture (its width can't go below nothing, its end's place can),
  and put the width in the picture's id: nothing should glide while the column is resized.
- A gradient's `stop` takes its place as 0 to 1, not in percent.
- Typing into an agent (`hc send`) presses Enter: never do it while the agent is blocked on
  a question or permission, where Enter would answer it. It returns once a turn began, or
  after 5 s: `/model` and `/effort` begin none, so say at once that something is typed.
- Claude Code checks a typed `/model` itself: a version the account can't use is refused and
  the model stays; while the conversation is still in the old model's prompt cache it asks
  first; and what's picked becomes the default for new sessions. An alias moves on with
  each release and an id doesn't, so the newest version types its alias, as in Claude Code's
  own list. What's typed comes from a file: let nothing through but an id's letters.
- status.claude.com lists every Claude product; most incidents (claude.ai, add-ins) don't
  touch Claude Code. By default Cockpit watches only the "Claude Code" and "Claude API"
  components and the open incidents that name them.
- Keep what Cockpit writes private: the tap folder is 700 and its readings 600, and the
  settings.json backup, like the files it counts in, is created empty under `umask 077`
  before `writeTextFile` fills it (a rewrite keeps a file's mode; a new file gets the default
  one).
- Herdr's `readTextFile` reads up to 1 MiB: a file that grows with use needs a limit, or one
  day it reads as nothing and all of it is counted again.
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
- Clicking the strip's gauges opens the panel at the side on Claude's page; a second click
  closes it. After Settings → General → In a window it's a window above the strip instead,
  and the terminals have their width back.
- In a Herdr window of 1280×700 every part of every page can be reached.
- With the mouse put away, Alt+L goes into Cockpit, Tab and the arrows reach every control of
  every page with the line around it in sight, and after Esc what you type is in the terminal.
- A click on the speed bar goes to its next look, each fills up to the speed, and with no
  agent working nothing in it moves.
- Changing pages, groups of Settings too, leaves the menu where it is, in a window too, and
  there's never a moment without the panel.
- The glide chart's switch shows the week day by day, at the same height, and the panel
  opens on the one picked last.
- Switching an item off in Settings removes it at once and writes `config.json`, and so does
  a right click on it in the strip; a click on the toast about it brings it back. Editing
  `config.json` by hand changes the strip within a second.
- The Dates page shows a lane per calendar picked, all 36 of them too; a date added to
  `dates.json` shows in its Mine lane within a second, and one it can't read is named in
  Settings → Dates.
- With a limit used up and a calendar picked that has a date today, a dim line under "Back
  at" says who was born or which day it is, and a click looks it up.
- The CO₂ page's agents add up to today's number, and another power grid picked in Settings →
  CO₂ changes the past days with it.
- The Logbook's conversations add up to its projects, a click on a project shows its days and
  conversations, a click on a day shows that day alone, and a closed conversation's command
  opens it again in its folder.
- Connect says what it changes, writes a backup, and the person's status line still prints the
  same. Disconnect puts back the original command, byte for byte.
- A newer release installs within a minute of Herdr starting, the mod reloads by itself,
  and the note says which version it updated to; a release whose sum doesn't match changes
  nothing and says why.
