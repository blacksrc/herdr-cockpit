# Accessibility

Cockpit should work for everybody who uses Herdr. This page says what helps today, what doesn't
work yet, and how to report a barrier.

## What helps today

- **Keyboard:** every page works without a mouse. Alt+L goes into Cockpit at the side: it's
  Herdr's own key for whatever is to the right of a terminal. "Cockpit: use the keyboard" in the
  command palette does the same, for a window too, and opens Cockpit first if it's closed. A line
  around a control shows where you are.

  | Key                | What it does                                                                             |
  | ------------------ | ---------------------------------------------------------------------------------------- |
  | Tab, Shift+Tab     | The next control, or the one before                                                      |
  | The arrows         | Through what belongs together: the menu, a list, a setting's choices, the Logbook's days |
  | Enter, Space       | A click                                                                                  |
  | Page Down, Page Up | Scroll a long page                                                                       |
  | Escape             | Closes a dropdown, or else goes back to your terminal; a window closes                   |

  Every page is in the command palette as well ("Cockpit: network", "Cockpit: logbook"), and so
  is "Cockpit: go to the agent that needs you". [keys.json](../keys.json) has a key for that,
  and one that opens and closes Cockpit.

- **Screen readers:** every button, switch, gauge and chart has a name in words, and settings say
  what they're for. With the keyboard in Cockpit, a screen reader reads each control as you get to
  it. Tested with Orca on Linux.
- **Colors:** Settings → General → **Color-blind palette** shows blue, orange and vermillion in
  place of green, amber and red. Most colors also come with a word, a number or a mark, like
  "out 15:50" in the status bar.
- **Motion:** Settings → General → **Bar animation** → Off. Bars then jump to their new value, and
  everything that moves by itself stands still, like the looks of the speed bar and the dot of a
  working agent.
- **Size and contrast:** texts grow with Herdr's zoom, and the colors come from Herdr's theme,
  light or dark.

## What doesn't work yet

- **The status bar** isn't within reach of the keyboard. All it shows is on Cockpit's pages too.
- **Screen readers around Cockpit:** Herdr says nothing yet of its own terminals and tabs, and it
  leaves out Cockpit's names now and then while the keyboard is elsewhere.
- **VoiceOver:** nobody has tried Cockpit with it, or its keys on a Mac.
- **Hover texts,** such as the help of each setting, only show under a mouse pointer. A screen
  reader gets the help of a setting with its name.
- **Faint texts:** in Herdr's own themes the faintest grey has a contrast between 3 and 4 to 1.
  WCAG AA asks for 4.5 to 1.
- **The web demo** has the browser's keys only: Tab, Enter and Space.

## Reporting a barrier

[Open a bug report](https://github.com/blacksrc/herdr-cockpit/issues/new?template=bug.yml) and say
what you wanted to do, what got in the way, and what you use with Cockpit, such as a screen reader
or a magnifier. You don't have to say anything about yourself.

## If you change Cockpit

- What takes a click is a `control` (`src/ui/controls.ts`), with a name that makes sense to
  somebody who sees nothing around it. What's drawn is also said in words, with `aloud`.
- Build a control only when it shows: the keyboard goes to each one that's built
  (`pnpm web:check` finds those that don't show).
- Don't let a color alone carry the meaning.
- New motion stops when Bar animation is off.
- Give every text a size, so it follows Herdr's zoom (`pnpm web:check` finds those without).
