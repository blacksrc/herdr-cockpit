#!/bin/sh
# Links this repo's mod into Herdr for development. Run `pnpm dev` alongside:
# every save rebuilds mods/cockpit/main.js and Herdr reloads it in a second.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
herdr_home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
target=$herdr_home/mods/cockpit
if [ -L "$target" ]; then
  echo "Already linked: $target -> $(readlink "$target")"
  exit 0
fi
if [ -e "$target" ]; then
  echo "$target already exists and isn't a link. Move it away first." >&2
  exit 1
fi
ln -s "$here/mods/cockpit" "$target"
echo "Linked $target -> $here/mods/cockpit"
herdr-app check "$target"
