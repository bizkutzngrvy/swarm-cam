# How data reaches the board

Swarm Cam displays projects made of one or more threads. Each thread has a stable ID so several agents can work on the same project without overwriting each other.

In version 0.2.0, Swarm Cam supports two local data paths side by side:

1. **Live auto-detect** (`bin/swarm-cam.mjs` and `live/`): reads local Claude Code and Codex session files read-only and serves a local feed.
2. **Manual reports** (`package/board/`): local report files written by any other AI tool or [build hook](stack.md), read through an isolated frame.

## Entry points

| View | Local page | Input |
| --- | --- | --- |
| Live board | `http://127.0.0.1:4747/index.html?live` | Changes sent down one open line (`GET /live/events`) the moment a session file moves, with `GET /live/feed.json` every 3 seconds as the fallback, plus manual reports in `package/board/` when present. |
| Example board | `index.html` (opened directly as a file) | Bundled [example feed](../package/sample/feed.js) with eight fictional projects. **Next update** steps through ten changes in memory. |
| Manual board | `index.html?mine` | Manual reports in `package/board/` only, refreshed every 3 seconds. |
| Project overview | `overview.html` / `package/overview.html` | Grid of project previews for the selected source. |
| Thread inspector | `package/projects.html` | Full filterable view by search, platform, model, and **Needs me**. |
| Layout studio | `package/studio.html` | Five switchable layouts (Focus, Project wall, Compare, Decisions, By model) with local save and JSON export. |
| Stream desk | `package/desk.html` | Private review desk that opens a separate blank audience window (`package/stream.html`). |

## Live auto-detect server

Running `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.2.0/swarm-cam.tgz` (or a launcher script) starts `bin/swarm-cam.mjs` on Node 20 or newer with zero external dependencies.

- **Binding and security:** Binds strictly to `127.0.0.1` on port `4747` (or the next free port if taken). Validates the `Host` header and rejects cross-origin requests to prevent DNS rebinding. Accepts `GET` and `HEAD` only. Makes no outbound network requests and collects no telemetry.
- **Feed endpoint:** `GET /live/feed.json` returns:
  - `live`: `true`
  - `version`: `"0.2.0"`
  - `at`: current UTC ISO timestamp
  - `sources`: array of `{ tool, state, found, shown, note }` where `state` is `ok`, `none`, or `error` and `note` is a plain-word explanation. Each tool reader fails independently without taking down the board.
  - `threads`: array matching the fields in [package/CONTRACT.md](../package/CONTRACT.md) (`id`, `project`, `project_type`, `stack`, `feature`, `title`, `tool`, `model`, `state`, `said`, `doing`, `seen_at`, `since_min`, `helpers`, `question`, `makes`, `areas`, `next`). Unknown values are `null`. `said` is always `null` in live mode.
  - `run`, `rev`: the start of this server and the number of the update. A page never shows a lower number over a higher one.
- **Live line:** `GET /live/events` sends the same feed as server-sent events, behind the same checks. It holds at most 16 pages, keeps one picture waiting for a slow page, and gives a sign of life every 3 seconds. One tab per browser holds the line and passes the news to the others. File watching only gives hints: a full reading every 3 seconds, while a page is open, finds what a hint missed, and within 15 seconds also a session that slept for days. A browser that cannot share one line between its tabs asks every 3 seconds instead. Swarm Cam always catches up to the current state. A question answered within about a tenth of a second may not appear.
- **Scope and freshness:** Reads Claude Code and Codex sessions from the last 24 hours, capped at the newest 60. Sub-agents appear as `helpers` under their parent thread rather than separate rows.
- **States:**
  - `working`: a turn is running and the session file moved within the last 20 minutes.
  - `asks`: an explicit question is open (in Claude Code, an approval prompt too), or the last message ends in a question (`question.text` up to 300 characters).
  - `stuck`: the last turn ended in an error or hit a limit.
  - `done`: the turn finished without a pending question.
  - `unknown`: otherwise.
- **Sanitized activity:** `doing` is constructed strictly from the tool action kind and a bare filename (for example `Editing player.js`). It never includes command text, file contents, or tool output. Titles and questions are cleaned text and can contain ordinary private words; see [Security](../SECURITY.md#what-swarm-cam-shows).
- **Pictures:** Recent project images and clips (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.webm`, `.mp4`) discovered by the server are exposed under random per-run paths (`live/pictures/<16 hex>.<ext>`). The server maintains the mapping in memory and never accepts a filesystem path from the browser.
- **Tiles:** In live mode the main board names the tile **Codex**. The example and manual reports group Codex threads under **ChatGPT**.
- **CLI flags:** `--no-open`, `--port N`, `--check` (plain-word discovery summary with no session text), `--version`, and `--help`.

## Manual report flow

Manual reports let any AI tool or local script appear alongside live threads.

1. **Write:** Follow [report-to-the-board](../package/skills/report-to-the-board/SKILL.md) to write one complete `CC.thread(...)` file per task in `package/board/` with a stable filename, stable ID, `null` for unknown values, and a UTC `seen_at` timestamp.
2. **Register:** Add the filename once to `CC.agents([...])` in `package/board/agents.js`. The [reader](../package/reader/reader.js) loads up to 100 valid names (lowercase letters, digits, and dashes, starting with a letter or digit, up to 63 characters before `.js`).
3. **Read in isolation:** Manual reports are local JavaScript, so only trusted writers should write them. [use-reader.js](../package/reader/use-reader.js) verifies iframe isolation before loading `package/board/` files, checks message origins, and validates every field. If isolation cannot be established, the reader stops and reports why.
4. **Display:** [swarm.js](../package/swarm.js) and [projects.js](../package/projects.js) render all fields as plain text. [previews.js](../package/previews.js) picks the newest reported media per thread. If a manual report breaks, the open tab keeps its last good snapshot with a warning until reloaded or fixed.
5. **Resolve:** You answer in the original tool. Swarm Cam never sends replies, starts agents, or modifies work.

For manual previews, copy approved images or silent clips into [board/pictures](../package/board/pictures/README.md) with a fresh simple filename and reference `board/pictures/<name>` in `makes`.

## Stream desk and audience window

[Stream desk](../package/desk.html) is private and separate from the audience window. Live board data never flows to the audience window automatically.

- A separate [selection reader](../package/stream-reader.js) checks any saved reminder in [package/onair.js](../package/onair.js), which never authorizes a broadcast by itself.
- [air-copy.js](../package/air-copy.js) constructs a fresh approved copy field by field from only what you choose in **Review for air**. Later board updates cannot alter a released snapshot.
- Chosen media is decoded privately inside the desk and transmitted to [stream.js](../package/stream.js) as rendered frames without audio, original paths, or metadata.
- The audience window starts blank and accepts one private `MessageChannel` port verified against a fresh random token from its opening desk. A close signal or six seconds without a heartbeat clears the window to the break slate ("Back in a moment").

## Other entry points

- [package/START.md](../package/START.md) and [package/CONTRACT.md](../package/CONTRACT.md) document the optional custom interface builder and its page checks.
