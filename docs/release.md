# Verify a build

Run these checks from the repository root. You need Node.js 20 or newer for the live server, live engine tests, JavaScript unit tests, and browser checks. You need Python 3.10 or newer, Git, FFmpeg, and FFprobe for the full repository test suite, and Playwright with Chromium for the browser suites. Read the skip count before calling a run complete.

## Check an existing copy

If you have a trusted ZIP digest, verify it before extracting into a fresh folder. The bundled manifest detects changes to listed files, though it cannot prove who built the archive.

```sh
python3 -I tools/release.py verify
python3 -B -m unittest discover -s tests -v
```

To run the live auto-detect engine tests (Mac, Windows, and Linux):

```sh
node --test tests/live/
```

If manifest verification fails on an untouched copy, check for a missing or altered file and restore the clean copy rather than regenerating the manifest.

## Check a change

In a Git clone, [enable the hooks and set up your denylist](../CONTRIBUTING.md#prepare-a-clone). Inspect your diff and stage only intended files. The [manifest tool](../tools/release.py) reads paths from the Git index and contents from disk, so resolve unstaged edits in tracked files first.

```sh
python3 scrub/scrub.py
python3 -I tools/release.py manifest
git diff -- MANIFEST.sha256
```

Review every added, removed, or changed entry in `MANIFEST.sha256`, stage it, re-run verification, unit tests, and live engine tests, then run the browser checks below.

## Exercise the pages

The overlay under `tests/browser/reference` is a test fixture for the optional custom builder contract. Never capture it on air. The shipped product uses the single audience window opened from Stream desk.

Install Playwright outside the source tree using the version pinned in [browser.yml](../.github/workflows/browser.yml). Pass the absolute path to its `index.mjs` as the first argument (or omit it if Node already resolves Playwright):

```sh
node tests/browser/live-board.mjs /path/to/playwright/index.mjs
node tests/browser/traffic.mjs /path/to/playwright/index.mjs
node tests/browser/projects.mjs /path/to/playwright/index.mjs
node tests/browser/air.mjs /path/to/playwright/index.mjs
node tests/browser/studio.mjs /path/to/playwright/index.mjs
node tests/browser/run_checks.mjs /path/to/playwright/index.mjs
```

`run_checks.mjs` takes several minutes and prints one line per check. The other suites finish in under a minute each.

| Script | What it exercises |
| --- | --- |
| [traffic.mjs](../tests/browser/traffic.mjs) | Main Swarm Cam board at six widths, setup, Needs you, ten example events, replay, live and local refresh, and literal text |
| [air.mjs](../tests/browser/air.mjs) | Stream desk private review, released text, path-free silent frames, withdrawal, and lost desk recovery |
| [projects.mjs](../tests/browser/projects.mjs) | Project overview, thread filters, ten updates, 100 synthetic reports, recovery from a broken report, and stream separation |
| [live-board.mjs](../tests/browser/live-board.mjs) | Live board states: looking, found, nothing found, one tool missing, stopped, and back again |
| [studio.mjs](../tests/browser/studio.mjs) | Layout studio five layouts, keyboard navigation, saved settings, layout export and import, board mode, and empty workspace |
| [run_checks.mjs](../tests/browser/run_checks.mjs) | Reference pages and deliberate failure tests from disk and through a temporary loopback server |

Testing Chromium at a narrow width does not prove phone browser compatibility. Verify any custom build and capture setup separately.

## What runs on a pull request

| Workflow | What it checks |
| --- | --- |
| [title.yml](../.github/workflows/title.yml) | Pull request title format |
| [pr.yml](../.github/workflows/pr.yml) | File sizes, privacy scan on files and branch commits, manifest integrity, unit tests, and reproducible ZIP verification |
| [live.yml](../.github/workflows/live.yml) | Auto-detect tests and the packed file on Mac, Windows, and Linux, with Node 20 and 24 |
| [browser.yml](../.github/workflows/browser.yml) | Each browser suite in Chromium |

All workflows run with read-only repository permissions and never publish or upload artifacts externally. Check reference logs with `python3 -I tools/check_skips.py run.log`.

## Build a matching ZIP

Build from a clean checkout with only the empty board templates (`package/board/agents.js`, `package/onair.js`, and picture folder notes). The packer refuses working state in those locations even after a manifest refresh.

Choose a new destination path outside the repository (the packer refuses to overwrite an existing file):

```sh
python3 -I tools/release.py zip ../swarmcam-copy.zip
```

The archive packs the manifest and its listed files in sorted order with fixed timestamps and executable bits preserved. Extract the resulting ZIP into a fresh folder and repeat verification on that copy.
