#!/bin/bash
# Double click to start Swarm Cam on a Mac.
cd "$(dirname "$0")" || exit 1

# A double click does not always know the places where Node.js gets installed.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.local/bin"
if ! command -v node >/dev/null 2>&1; then
  for d in "$HOME"/.nvm/versions/node/*/bin "$HOME"/.local/share/fnm/node-versions/*/installation/bin; do
    [ -x "$d/node" ] && PATH="$PATH:$d"
  done
fi
export PATH

if ! command -v node >/dev/null 2>&1; then
  echo "Swarm Cam needs Node.js, a free program that is not on this Mac yet."
  echo "Get it at https://nodejs.org, install it, then double click Start Swarm Cam again."
  echo
  read -r -p "Press Return to close this window. "
  exit 1
fi

node bin/swarm-cam.mjs "$@"
code=$?
if [ "$code" -ne 0 ]; then
  echo
  read -r -p "Press Return to close this window. "
fi
exit "$code"
