# Changelog

## 0.2.0 (2026-12-29)

### New look

- The board, threads page, layout studio, stream desk, viewers' window and public page share one new look, with pictures made to match the bee.
- On a phone, most buttons, filters and stand-alone links outside the board are at least 44 pixels high. Small controls on the board stay small.
- A thread that is stuck and also asks a question says **Needs you** on every page, as on the board.
- The README pictures show the new look.

### Faster live board

- The board shows a change as soon as an agent writes it, no longer up to three seconds later. Asking every three seconds stays as the fallback.
- An older answer no longer covers newer news, and one missed answer no longer marks the board as stopped.
- When Swarm Cam stops, the board keeps the last known questions, stuck and finished threads, and no longer names a file it could not read.
- The tile of each tool counts its stuck threads.
- One rule for age on every page: a working thread is stale after 20 minutes. A thread that waits for you says how long it waits.
- Stream desk: **Clear now** and **Take a break** stay in reach while you scroll, and **Show on air** is never cut off.
- The threads page and the studio build again only what changed. The keyboard keeps its place, clips play on, and a list or menu you opened stays put.
- Who waits for you now and who waited before a stop are counted apart.
- A report is marked old when its own source cannot be read, one file at a time, and an old "was stuck" time no longer grows.
- A small project picture that failed to load comes back by itself, and two threads that show the same file keep their own names.

## 0.1.1 (2026-12-22)

- A very long run of slashes, or a long chain of words like `pass_pass-`, no longer holds up the board.

## 0.1.0 (2026-12-22)

First public release of Swarm Cam.

### Live board and auto-detect

- Start in one step with `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.0/swarm-cam.tgz` on Node 20 or newer with zero dependencies, or double-click `Start Swarm Cam.command` (Mac) or `Start Swarm Cam.bat` (Windows).
- Automatically discovers local Claude Code and Codex sessions from the last 24 hours (newest 60) on Mac, Windows, and Linux, refreshing every three seconds.
- Finds recent project images and short clips automatically and serves them through per-run random handles.
- Surfaces pending questions and stuck threads in the **Needs you** bar at the top, with plain-word status notes when a tool has no recent sessions or changes format.
- Shows helpers under the main agent that started them.
- Includes `--check`, `--no-open`, `--port N`, `--version`, and `--help` options.

### Views, customization, and streaming

- Unified bee and glass look with the bundled Handheld typeface across every page.
- **Example mode**: open `index.html` directly with nothing installed to explore eight fictional builds across games, film, 3D, music, web, and automation.
- **Layout studio**: switch between Focus, Project wall, Compare, Decisions, and By model, pick a typeface and accent, save locally, or export layout JSON.
- **Stream desk**: private review desk and separate blank audience window. Live board data never appears on air until you review every word and preview and press **Show on air**.
- **Manual reporting and build hook**: any other AI tool can report via `package/skills/report-to-the-board/SKILL.md`, and local build scripts can report via `tools/hook.py`, standing beside live threads.

### Privacy and licensing

- Read-only local server bound to `127.0.0.1` with Host validation, `GET`/`HEAD` only, no outbound requests, no accounts, and no telemetry.
- Code, documentation, sample artwork, fonts, and other original assets are licensed under the [MIT License](LICENSE). See [NOTICE.md](NOTICE.md) for Swarm Cam brand mark terms and sample sources.
