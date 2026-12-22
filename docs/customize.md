# Customize Swarm Cam

Start with the smallest change that fits your setup. Keep manual working copies separate from any source checkout. See [NOTICE.md](../NOTICE.md#license) for license and brand mark terms.

| What you want | What to use | What changes |
| --- | --- | --- |
| Auto-detect Claude Code and Codex | [First-time guide](start.md) | Runs the local read-only server and opens your live sessions automatically. |
| A different layout for the same work | [Layout studio](studio.md) | Name, view, accent, columns, grouping, and visible fields. Your sessions and reports stay untouched. |
| One layout across machines | [Layout presets](../package/layouts) | Export the settings, check the board name, import on the other machine, and save. No reports or pictures travel with it. |
| Another AI tool on the board | [Reporting instructions](../package/skills/report-to-the-board/SKILL.md) | A new writer owns one thread file in `package/board/`. Register it once and match the project name. |
| A build step that shows its result | [Build hook](stack.md) | Sends a local status, question, or preview from any script or runner. Give each producer a stable task ID. |
| A custom interface | [Builder guide](../package/START.md) and [reader contract](../package/CONTRACT.md) | Change the view in a separate copy. Keep the reader isolated and repeat the browser checks. |
| One public preview on stream | [Stream desk](guide.md#stream-one-preview) | Review and release a still or silent clip, with optional project details. |

## Try it without editing a file

> Open the example in Compare. Put Breakwater next to Cloud Climb. Then show me the Decisions view.

For your own board, try:

> Make a wall called Night shift with two columns and a sky blue accent. Keep platform, model, and questions visible. Leave the audience window blank.

**Compare** starts with two available files; switch them with its selectors. Use **Edit layout** and **Save layout** to keep your settings. Your board starts in Focus by default, Project wall uses up to four columns where the screen fits them, and By model can switch to By platform.

## Follow one update

One tool such as Claude Code can run several models, so a model name alone does not identify the tool. A single project can have one thread with a preview and a separate thread with a question. Give each manual thread its own feature, tool, and model when known, and leave unknown fields `null`.

See [How data reaches the board](architecture.md) to trace live sessions and manual reports through the code, and [Verify a build](release.md) after making changes.
