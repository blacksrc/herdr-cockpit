# Accessibility

Cockpit should work for everybody who uses Herdr. Parts of it don't yet. This page says what
helps today, what doesn't work, and how to report a barrier.

## What helps today

- **Colors:** Settings → General → **Color-blind palette** shows blue, orange and vermillion in
  place of green, amber and red. Most colors also come with a word, a number or a mark, like
  ▲ ◆ ▼ in the status bar.
- **Motion:** Settings → General → **Bar animation** → Off. Bars then jump to their new value, and
  the moving looks of the speed bar stand still.
- **Size and contrast:** texts grow with Herdr's zoom, and the colors come from Herdr's theme,
  light or dark.
- **Keyboard:** every page is in the command palette ("Cockpit: network", "Cockpit: logbook"), and
  [keys.json](../keys.json) has a key that opens and closes Cockpit. Settings can also be typed
  into `~/.config/herdr-app/data/cockpit/config.json`; make the file if it isn't there. This one
  sets the two above, within a second:

  ```json
  { "display": { "colorBlind": true }, "animation": "off" }
  ```

## What doesn't work yet

- **Buttons and switches need a mouse.** Tab doesn't move through them. The palette and
  `config.json` are the way around it. In a terminal, `herdr-app do cockpit.setup` does what
  **Add** does, and `herdr-app do cockpit.connect` connects Claude Code (without showing you the
  change first).
- **Screen readers:** buttons, gauges and charts have no labels for them, and nobody has tested
  Cockpit with one.
- **Hover texts,** such as the help of each setting, only show under a mouse pointer.
- **Faint texts:** in Herdr's own themes the faintest grey has a contrast between 3 and 4 to 1.
  WCAG AA asks for 4.5 to 1.
- **The dot of a working agent** keeps pulsing with Bar animation off.
- **The web demo** is a drawing of Herdr's window, and needs a mouse too.

## Reporting a barrier

[Open a bug report](https://github.com/blacksrc/herdr-cockpit/issues/new?template=bug.yml) and say
what you wanted to do, what got in the way, and what you use with Cockpit, such as a screen reader
or a magnifier. You don't have to say anything about yourself.

## If you change Cockpit

- Don't let a color alone carry the meaning.
- New motion stops when Bar animation is off.
- Give every text a size, so it follows Herdr's zoom (`pnpm web:check` finds those without).
