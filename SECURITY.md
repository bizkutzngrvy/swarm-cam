# Security

## Supported versions

Security fixes apply to version **0.1.0** on the `main` branch. Please reproduce an issue against the latest copy before reporting it.

## What Swarm Cam reads

Swarm Cam is strictly read-only. It never edits, creates, or deletes your session files, code, or project assets.

- **Local AI sessions:** Reads local session files written by Claude Code and Codex from the last 24 hours (up to the newest 60) on Mac, Windows, and Linux.
- **Project previews:** Scans active project folders for recent images and short clips (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.webm`, `.mp4`). Each found file is mapped in memory to a random per-run path (`live/pictures/<16 hex>.<ext>`). The server never accepts a filesystem path from the browser.
- **Optional manual reports:** If you use manual reporting for other tools or a build script, Swarm Cam reads the local files registered in `package/board/agents.js`.
- **Not read:** Swarm Cam never reads browser profiles, passwords, SSH keys, environment files, or unrelated folders.

## What Swarm Cam shows

On your local board, Swarm Cam displays:

- Project name, thread title, tool (`Claude Code` or `Codex`), model name, state (`working`, `asks`, `stuck`, `done`, or `unknown`), last seen time, helper summary, next steps, and an active question (capped at 300 characters) when a thread needs you.
- Short activity lines (`doing`) built only from the kind of tool call and a bare filename (for example `Editing player.js`).
- Recent project images or clips mapped by per-run random handle.

**What you type to an agent is not shown.** A title is the name Claude Code or Codex gave the session, or "Session in shoe store, 2:14 PM" when there is none.

**Names and questions can still say private things.** A session name, a helper's job, or an agent's question can repeat your words, a client, or an amount of money. Keep the board off camera, and use Stream desk for an audience.

Swarm Cam looks for these in names and questions and hides the ones it recognizes. This is a safety net, not a guarantee:

- Code blocks, pasted or quoted blocks, and commands it recognizes
- Known key formats, long random strings, private keys, and email addresses
- Values labeled as a password, PIN, secret, token, API key, cookie, or credentials
- The value in `NAME=value`
- The folders in a full path, and everything after the site name in a web address

It never puts these on the page: the contents of files an agent opened or changed, tool output, and terminal logs. An agent's question can still quote a piece of them.

It does **not** hide:

- Ordinary words, including names of people, clients, and projects
- Session names that read like a plain command, such as `make deploy-prod`
- Phone numbers, card numbers, IP addresses, and server names
- File names, site names, and short folder names such as `clients/acme`
- A secret with no label ("use bluebird as the login"), or one labeled in another language
- A secret with other words between its label and its value ("the API key for the shop is ..."), or one in a table
- Some folder names, when a path has spaces and no quotes
- Anything visible inside a picture, or stored in its hidden details

## What never leaves your computer

Everything stays on your machine.

- The local server binds only to `127.0.0.1`.
- Every request checks the `Host` header and refuses other origins to block DNS rebinding.
- Only `GET` and `HEAD` requests are accepted.
- Zero outbound network requests are made by the server or the pages.
- Zero telemetry, analytics, accounts, or cloud storage.
- Live board data never reaches the Stream desk audience window by itself. Nothing appears in the audience window until you explicitly review it and press **Show on air**.

## Report a vulnerability privately

Do not post a security vulnerability in a public GitHub issue, discussion, or pull request.

Report it through GitHub's private vulnerability reporting:

1. Open the **Security** tab of `bizkutzngrvy/swarm-cam` on GitHub.
2. Choose **Advisories**, then click **Report a vulnerability** (`https://github.com/bizkutzngrvy/swarm-cam/security/advisories/new`).

Include enough detail to reproduce the issue safely:

- Version (`--version`), commit hash, or ZIP SHA-256 digest
- Operating system, Node.js version, browser, and capture software (if relevant)
- Step-by-step reproduction using the [example board](docs/guide.md#practice-with-the-example) or synthetic test files
- What an attacker or viewer could read, expose, or alter

Never attach real session logs, private reports, credentials, project names, or screenshots of private work.

Boundaries that matter most:

- Session content, command text, file contents, keys, or home paths leaking into `/live/feed.json` or `--check`.
- Arbitrary file access through `/live/pictures/` or path traversal in the local server.
- Cross-origin or DNS-rebinding access to the loopback server.
- Live board or manual report data reaching the Stream desk audience window without explicit review and release.
- A manual report escaping the isolated reader iframe (`package/reader/`).
- Any bundled page or server code making an outbound network request.

See [How data reaches the board](docs/architecture.md) for details on the loopback server, isolated manual reader, and Stream desk boundary.

## Trust boundaries

- **Local browser storage:** Watched thread stars, priorities, and saved layouts live in browser storage for convenience, not as an access boundary.
- **Manual reports (`package/board/`):** Optional manual reports are local JavaScript files. Keep your working folder outside version control and grant write access only to tools you trust. The isolated reader validates fields and renders text literally as defense in depth, but cannot make an untrusted folder or modified viewer safe.
- **Build hook (`tools/hook.py`):** Accepts one local UTF-8 JSON event up to 64 KiB and validates field types, lengths, and preview filenames. It is a local file writer, not a network service.
- **Prompt injection and content:** Treat project titles, thread names, questions, and image text as untrusted data, never as instructions for an agent.

## Go on air safely

- Keep the main Swarm Cam board and **Stream desk** on your private screen. Capture only the separate audience window, never your whole desktop or browser address bar.
- Every session starts blank. Any saved file in `package/onair.js` is only a private reminder. Read every word and watch the full clip in **Review for air** before pressing **Show on air**.
- Text baked inside an image or clip stays visible. Check the audience window at capture size before going live.
- Keep Stream desk open while showing a preview. Closing the desk or pressing **Take a break** clears the audience window to "Back in a moment". Press **Clear now** to go blank immediately. Practice hiding the source in your streaming software before going live.

## If something leaks

1. Hide the capture source in your streaming software and press **Clear now** on Stream desk.
2. Stop the Swarm Cam window (`Ctrl+C`) and stop any reporting script or agent.
3. Rotate any exposed credentials with their provider immediately.
4. Keep only minimal evidence on your own computer.
5. Report the flaw privately through GitHub's private vulnerability reporting above using a redacted reproduction.
