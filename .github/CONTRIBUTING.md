# Contributing

Bugs, ideas and calendars are all welcome.

- **A bug or an idea:**
  [open an issue](https://github.com/blacksrc/herdr-cockpit/issues/new/choose).
- **A small fix, or a name for a calendar:** open a pull request right away. The rules for
  calendars are under [Dates](../README.md#dates) in the README.
- **Something new, or a change to how Cockpit looks:** open an issue first, so the idea is
  agreed on before you build it.
- **A security problem:** in private, please. See [Security](SECURITY.md).

Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Setting up

You need Node 24 or later, pnpm and Herdr. The commands are under
[Development](../README.md#development) in the README.

## Before you open a pull request

- `pnpm verify` passes. It also builds `mods/cockpit/main.js`: commit that file with your
  change.
- What can be worked out without Herdr goes in `src/core`, with a test in `test`.
- Cockpit has to work for everybody: on Linux and macOS, with any theme and any status line.
- No real data in code, tests or pictures: no names of projects or conversations, no IP
  addresses. `herdr-app do cockpit.demo` switches to sample data.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org). `fix:` and
  `feat:` ones become the release notes, so write them for the people who use Cockpit.
- If Cockpit behaves differently after your change, `README.md` and `RECIPE.md` say so too.
