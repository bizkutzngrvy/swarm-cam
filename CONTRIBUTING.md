# Contributing to Swarm Cam

Pick one issue and describe what someone should see when it is fixed. Use the [example builds](docs/guide.md#practice-with-the-example) or synthetic session fixtures to reproduce the problem. For a security concern, follow [SECURITY.md](SECURITY.md).

Code, documentation, original sample artwork, fonts, and other original assets use the [MIT License](LICENSE). Read [NOTICE.md](NOTICE.md) for brand mark terms and third-party notices before contributing artwork, lettering, or media.

## Open an issue

Search existing issues, then choose **Report a bug** or **Suggest a change**. A small fix can go straight to a pull request. Agree on a large change in an issue first, especially if it touches auto-detect readers, local server security, the report format, or Stream desk.

Never attach real Claude Code or Codex session files, real manual reports, or screenshots of private work. Write a small synthetic example as text instead. When reproducing someone else's manual-report issue, do not run files they attached; read the text and retype the minimal case into a fresh folder.

## Prepare a clone

Work in a Git clone (or a clone of your fork). Branch from `main` using `type/short-purpose`. Enable the repository hooks once per clone:

```sh
git config core.hooksPath scrub/hooks
mkdir -p .scrub
touch .scrub/denylist.txt
```

Add your private terms to `.scrub/denylist.txt`, one per line. Git ignores `.scrub/`. The hooks refuse to run if that file is missing.

The hooks also require a GitHub no-reply email address (`git config user.email`) for commits and any `Co-authored-by` trailers. Keep real projects, conversations, names, credentials, home paths, and work screenshots out of commits and issues.

## Make the change

- For behavior changes, start with a failing test covering the failure and expected output. For visual changes, capture before and after views using the example data.
- Follow [How data reaches the board](docs/architecture.md) when changing a session reader, server route, manual reader, or preview picker. Check what happens when a file disappears or a session format changes.
- Keep commits small. Format subjects and pull request titles as `type(scope): summary`, at most 72 characters, with no trailing period. [Allowed types](rules/commit_format.py) are `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, and `chore`.

### Choose the checks

Run the first row for every pull request, including documentation edits, plus each matching row below. See [Verify a build](docs/release.md) for prerequisites and full commands.

| You changed | Run |
| --- | --- |
| Anything | `scrub/scrub.py`, `tools/release.py manifest` and `verify`, then the Python unit tests |
| `bin/swarm-cam.mjs`, `live/`, launchers | `node --test tests/live/` |
| `index.html`, `package/swarm.*`, `package/bee.*` | `traffic.mjs` |
| `overview.html`, `home.*`, or overview, projects, or stream pages in `package/` | `projects.mjs` |
| `package/desk.*`, `package/stream*`, `package/air-copy.js`, or `package/onair.js` | `air.mjs` and `projects.mjs` |
| `package/studio.*` | `studio.mjs` |
| `package/layouts/` | Import each changed preset in Layout studio by hand |
| `package/checks/`, `package/looks/`, `package/settings.js`, or `tests/browser/reference/` | `run_checks.mjs` |
| `type.css`, `package/previews.js`, `package/reader/`, `package/sample/`, or `package/board/` | All browser suites |

To run one Python test file while iterating:

```sh
python3 -B -m unittest discover -s tests -p test_hook.py -v
```

If you cannot run a browser suite locally, open the pull request and note that under Evidence; CI runs every suite.

### Update the manifest

`MANIFEST.sha256` stores the digest of every other tracked file. Stage new, renamed, and deleted files first, then regenerate the manifest and stage it. See [Check a change](docs/release.md#check-a-change). Never merge manifest conflicts by hand; resolve the other files, stage them, run `python3 -I tools/release.py manifest`, and stage the result.

### Add sample pictures or clips

Use only material you have permission to ship under the [MIT License](LICENSE), and record new sample sources in [NOTICE.md](NOTICE.md). Keep binary media at or below 5 MiB. Run `python3 scrub/scrub.py --clean-media <files>` on copies to strip hidden metadata (clips require FFmpeg and FFprobe), and inspect visible pixels and audio by hand.

## Open a pull request

[Update the manifest and run the checks](docs/release.md) before opening a pull request against `main`. Fill out the [pull request template](.github/pull_request_template.md) with the tested commit, evidence, and rollback notes. Keep temporary test output out of the repository.

[title.yml](.github/workflows/title.yml) checks the PR title, [pr.yml](.github/workflows/pr.yml) checks privacy rules, manifest integrity, unit tests, and archive packing, and [browser.yml](.github/workflows/browser.yml) runs the browser suites in Chromium. The CI privacy scan checks emails, phone numbers, and home paths; only your local hooks check `.scrub/denylist.txt`.

## What happens to your pull request

1. The owner approves the automated checks before they run on code from outside.
2. The checks run on Mac, Windows and Linux. An automatic code review and a code scan run too.
3. The owner reads the change and decides. Nothing from outside merges by itself, and `main` accepts changes only through a pull request with every check green.

Changes to the start files, the `live/` reader, Stream desk, the checks, or `.github/` get the closest look. Please follow the [code of conduct](CODE_OF_CONDUCT.md).
