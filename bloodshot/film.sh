#!/bin/bash
# Build and render the Swarm Cam films with Bloodshot. For a Mac with Apple silicon.
#
#   bash bloodshot/film.sh setup                        fetch Bloodshot at the version we tested
#   bash bloodshot/film.sh build frontpage              compile a film and let Bloodshot check it
#   bash bloodshot/film.sh run frontpage FLAGS...       any Bloodshot flag: --stills, --render, --help
#
# Everything downloaded or built stays in bloodshot/.engine. Delete that folder to undo it all.
# To use another place, set BLOODSHOT_DIR to a full path.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
B="${BLOODSHOT_DIR:-$HERE/.engine}"
PIN=a6574e5c3ec24bcf8d8feb0b96de4a161fd93fd7 # December 27, 2026: 189 commits after v0.1.1
say() { echo "film.sh: $*" >&2; exit 1; }
case "$B" in /*) ;; *) say "BLOODSHOT_DIR must be a full path" ;; esac

# The compiler, the caches and temporary files stay inside the engine folder.
inside() {
  export HOME="$B/home" CFFIXED_USER_HOME="$B/home" TMPDIR="$B/tmp"
  export XDG_CACHE_HOME="$B/cache/xdg" XDG_DATA_HOME="$B/cache/xdg-data" BLOOD_CACHE_DIR="$B/cache/blood"
  export BLOODSHOT_OIDN_PREFIX="$HOME/.local/opt" BLOODSHOT_OIDN_LIB="$HOME/.local/opt/oidn/lib/libOpenImageDenoise.dylib"
  export BLOODSHOT_DENOISE="${BLOODSHOT_DENOISE:-oidn}" BLOODSHOT_SPP="${BLOODSHOT_SPP:-8}"
  unset GH_TOKEN GITHUB_TOKEN
}

film() {
  case "${1:-}" in frontpage | departures) FILM="$1" ;; *) say "name a film: frontpage or departures" ;; esac
  [ -d "$B/src" ] || say "run 'film.sh setup' first"
  python3 -I "$HERE/assets.py" "$B/assets"
  export SWARM_ASSETS="${SWARM_ASSETS:-$B/assets/frontpage}" BEE_FILM_ASSETS="$B/assets/departures"
}

case "${1:-}" in
  setup)
    [ "$(uname -s)-$(uname -m)" = Darwin-arm64 ] || say "tested only on a Mac with Apple silicon. For Linux and Windows, see Bloodshot's own guide."
    for tool in git python3 ffmpeg xcrun; do command -v "$tool" >/dev/null || say "$tool is missing. See bloodshot/README.md."; done
    mkdir -p "$B"/{home,tmp,cache/xdg,cache/xdg-data,cache/blood}; chmod 700 "$B/cache/blood"
    inside
    [ -d "$B/src" ] || git clone -q https://github.com/anomalyco/bloodshot "$B/src"
    cd "$B/src"; git checkout -q "$PIN"
    ./scripts/bloodshot setup
    echo "Ready. Next: bash bloodshot/film.sh build frontpage" ;;
  build)
    film "${2:-}"; inside; cd "$B/src"
    mkdir -p src/examples/studies
    cp "$HERE/$FILM.blood" src/examples/studies/
    ./scripts/bloodshot verify "$FILM" ;;
  run)
    film "${2:-}"; shift 2; inside
    [ -x "$B/src/target/$FILM" ] || say "run 'film.sh build $FILM' first"
    # paths you give are read from the folder you are in
    "$B/src/target/$FILM" "$@" ;;
  *) sed -n '2,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
