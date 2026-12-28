# The web demo

Cockpit in a browser, with made-up numbers, to see how it feels before installing it:
<https://blacksrc.github.io/herdr-cockpit/>

It isn't a copy of Cockpit. The page runs Cockpit's own code from `../src`, unchanged, and
the stand-ins in `herdr/` give it what Herdr gives a mod: elements, windows, colors and
files. So a change in Cockpit is a change in the demo too.

| Here                                | What it is                                                                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `herdr/`                            | The stand-ins: `kit.ts` for `gpui-kit`, `base.ts` for `gpui-base`, `app.ts` for `herdr` (with a layout that has Cockpit in it), `files.ts` for `fs/promises`, and what they're made of. |
| `sample.ts`                         | The numbers: Cockpit's own demo mode, at a speed that goes up and down.                                                                                                                 |
| `page.ts`, `page.css`, `index.html` | The page around it. The install command comes from the README.                                                                                                                          |
| `themes.json`                       | The colors of Herdr's own themes.                                                                                                                                                       |
| `fonts/`                            | Geist and Geist Mono, which Herdr draws with (SIL Open Font License, `OFL.txt`).                                                                                                        |

## Working on it

```sh
pnpm web:build   # writes web/out: open web/out/index.html
pnpm web:check   # clicks through all of it in Chrome
```

`?theme=paper` starts with one of Herdr's themes, and `?open=network` with a page of the
panel.

When Cockpit starts to use something of Herdr the stand-ins don't have, `pnpm typecheck` or
`pnpm web:check` fails and names it. Add it in `herdr/`, to look and act as it does in Herdr.

## Going online

The Release workflow puts the page on GitHub Pages after each successful release
(`.github/workflows/web.yml`), so it always shows the version people install. To put it
there without a release, start the "Web demo" workflow by hand.
