# 03 The overlay: `overlay.html`

A see-through panel that sits over the game in a streaming program, the way a chat box does: a row with a moving picture per project, big states, and changes posted like chat lines. Viewers see it. So it shows only what the person released in `onair.js`. Read `CONTRACT.md` first, the overlay part twice.

Keep the normal overflow on both `html` and `body`. Do not set `overflow: hidden` on either. The visibility check treats these as clipping boundaries and can flag readable lines as cut off. Size the panel to fit the viewport and let the page scroll when needed.

## The rules that make it safe

1. **It starts empty.** With the shipped `onair.js` (`projects: []`) the page draws nothing at all: no header, no title, no count, no panel, no border, no "nothing on air" note, no Sample label, no `::before` or `::after` content, no text. Just a clear page. The same when `onair.js` is missing, broken, or has no entry with a name.
2. **Only released projects,** in the order of `onair.projects`, each under its on-air `name`. Match `project` to the board's project name. A released project with no threads on the board shows Not known, and is stale. An entry needs a `project` and a `name` that are not blank. Two entries with the same name: only the first one that counts. An on-air picture only from `pictures/`, `sample/pictures/` or `board/pictures/`, with a plain file name (the exact rule is in `CONTRACT.md`). Check the path as written, before you make an address from it. Use the path itself as the `src`. Add no `?t=`.
3. **Only these fields go on air:** the on-air name, the state word, the word stale, the helpers text (piece `helpers`), the picture or clip the on-air entry names (piece `pictures`), the title and the count (piece `header`), and lines made of an on-air name and a state word (piece `lines`). Nothing else from the board: no question text, no `said`, no `doing`, no titles, tools, models, `areas`, `next`, helper jobs, times, `since_min`, `at_min`, file names or picture paths from `makes`. The overlay shows no other words or numbers, not even for a moment.
4. **Never put a board name in the page,** not even in an attribute, a `title`, an `alt`, a style or a comment. `data-project` holds the on-air name. Do not write `board/` in overlay.html, not even in a comment.
5. **Withdrawn means gone.** A shown project is its board project and its on-air name together. When the person takes a project out of `onair.js`, renames it, or puts another board project under the same name, the old one is withdrawn: its row, lines and last state go at the next reading of `onair.js`, without waiting for the board. Keep the lines and last states per shown project: see "Two texts as one key" in `CONTRACT.md`. Withdrawing one project keeps the lines of the others. Problems from the reader never show here.
6. **See-through.** `html` and `body` have `background: transparent`. Do not set `color-scheme`. The panel uses `--cc-air` as its background, which is partly clear.

## What it looks like

A panel `[data-overlay]`, `settings.overlay.width` pixels wide (default 460), and never wider than the window less `x` (`max-width: calc(100vw - <x>px)`), placed by `settings.overlay`: `corner` (top-left, top-right, bottom-left, bottom-right), with `x` and `y` pixels from that corner.

- **header** piece: a bar in `--cc-accent` with `--cc-ink` text: the on-air `title` (only if it is text that is not blank) and the count, `N projects` or `1 project`.
- **Rows**, one per released project, about 40 px tall, with `data-project`, `data-state`, `data-stale`: the picture (piece `pictures`, about 64 by 36 px, only if the entry names one), the on-air name in `--cc-title-font` at about 22 px, the project helpers text in smaller letters (piece `helpers`, see `CONTRACT.md` for the sum), and a big state chip on the right with the state word, at about 18 px bold. Chip colors: Working `--cc-accent`, Needs you `--cc-ask`, Done `--cc-good`, Stuck `--cc-bad`, all with `--cc-ink` text. Not known: no fill, a dashed border, text in `--cc-air-text`. A stale row is dimmed and its chip says stale under the state word.
- **The picture moves.** A still (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`, `.gif`) fills its box with `object-fit: cover`. It drifts slowly: scale from 1 to 1.12 and back over about 10 seconds. A clip (`.webm`, `.mp4`) is a `<video>` with `muted`, `loop`, `autoplay`, `playsinline`, no `controls` and no sound. Set `video.muted = true` in code too: an attribute added from a script does not mute. A picture that fails to load leaves an empty dark box.
- **With `prefers-reduced-motion` nothing moves.** Leave out the drift and `autoplay`, set `preload="auto"` and pause the clip on its first frame. An animated `.gif` moves even then, so draw its first frame once on a `<canvas>` in the picture box instead of showing the `.gif`.
- **The ping.** A row that asks has `data-ping="true"`. The row element itself (not a child or a `::before`) gets the background `--cc-ask`, with `--cc-ink` text and the chip in `--cc-ink` with `--cc-ask` letters. The chip keeps those colors for the whole flash, in the normal parts too. When it starts asking, also on its first drawing, it flashes three times: lit, normal, lit, normal, lit, normal, then lit for good. Each part lasts half a second. Switch the color at once, do not fade. Every word stays shown. With `prefers-reduced-motion` it lights up without flashing. A redraw does not start the flash again. A row that does not ask has no `data-ping` at all. A project that was withdrawn and is released again flashes again if it asks.
- **lines** piece: under the rows, one list `[data-lines]` with every line inside it, like a chat box: the newest 3 changes, newest at the bottom, each `[data-line]` reading exactly `On-air name: State word` when its text is read straight through. Write the colon and the space as text, not as a margin. Put the `On-air name` in `[data-line-name]`, bold, in `var(--cc-chat-N)`: N is the sum of the character codes of the on-air name (as `charCodeAt` gives them), modulo 6, plus 1, so a project keeps its color. The state word follows in `--cc-air-text`. A new line slides up from below in about 0.2 seconds, unless `prefers-reduced-motion`. Slide only: do not start a line at opacity 0. Add a line only when a shown project's state changes from one drawing to the next. No line for the first drawing of a project.
- The Sample label while the feed is a sample and something is released, small, in the header or the panel's corner.

**Redraw without restarting.** The page draws again every few seconds. Keep the rows that stay and change only what changed, so a clip, a drift, a flash or a slide never starts over.

Text on the overlay is `--cc-air-text`, with a small dark text shadow so it reads over a bright game. Long names end with an ellipsis: use `text-overflow: ellipsis`, so the whole name stays in the page. Few words: no labels, no explanations, nothing a viewer has to read twice.

## The pieces and the look

Read the pieces from `settings.pieces.overlay`, and allow `?pieces=header,lines` in the address to override them. Read the look from `?look=`, then `settings.look`. No menus on this page: a streaming program shows them to viewers. Set `CCPage.pieces` to the overlay pieces that are on.

## Check this step

1. Open `overlay.html?check=1` and wait about 20 seconds. The panel must say 0 failed. Then do it once more with reduced motion on (see `CONTRACT.md`, "What the checks test").
2. Open `overlay.html` with the shipped `onair.js`: the page is blank. That is right.
3. Open `checks/see-through.html`: an invented game picture with the sample overlay on top, where a chat box would sit. The game shows through the panel. Try `checks/see-through.html?look=grape`.
4. Watch it for a minute: pictures move, rows change state, lines post like chat in each project's color, and a row that asks flashes three times and stays lit. The checks test the timing of the motion, not how it looks, so look.
5. Read your overlay code once more. It must not use `innerHTML`, and none of these board fields may reach the page: `said`, `doing`, `question`, a thread's `title`, `tool`, `model`, `areas`, `next`, `makes`, a helper's `job` or `tool`.
