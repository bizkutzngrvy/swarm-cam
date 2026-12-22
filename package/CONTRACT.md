# Contract

What the pages read, what they must show, and what `checks/page-checks.js` tests. The pages work like air traffic control for agent swarms, whatever AI tools the agents run on: who runs, on which tool, in which project, who waits on the person, who is stuck, where two agents report the same area, and what comes next. The prompts point here. When a prompt and this file disagree, this file wins.

The bundled board calls the reporting agents **main agents** and the people or agents they delegate to **helpers**. The first example asks **Dawn or dusk?** for the opening sky in Breakwater. In Stream desk, **Last prompt** is the selected report's `said` field. **Next note** is a private draft for viewers until the operator reviews and releases it. It never goes to the agent.

## The folder you build

```
my-command-center/
  popout.html        the whole command center, for you, in its own window
  overlay.html       the see-through panel for your streaming program
  app/               your page code and styles (names are up to you)
  looks/             copied from the package
  sample/            copied from the package
  board/             copied from the package (starts empty)
  reader/            copied from the package, never edited: reads the board in a separate hidden frame
  checks/            copied from the package, never edited
  pictures/          copied from the package: your own pictures for the overlay
  onair.js           copied from the package (releases nothing)
  settings.js        copied from the package
```

Copy `looks`, `sample`, `board`, `reader`, `checks`, `pictures`, `onair.js` and `settings.js` as they are. Write everything else yourself. A filled copy of a skill, if the person wants one, goes in `skills/` of the build folder.

## Who writes which file

A page opened from disk (`file://`) is not allowed to read JSON files. It is allowed to load a script. So each data file calls one function.

| File | Calls | Written by | Runs where |
| --- | --- | --- | --- |
| `settings.js` | `CC.settings(settings)` | the person | in the page |
| `onair.js` | `CC.onair(onair)` | the person | in the overlay |
| `looks/looks.js` | `CC.looks(list)` | the package, or the person | in the page |
| `sample/feed.js`, `sample/onair.js` | `CC.feed(feed)`, `CC.onair(onair)` | the package | `feed.js` in the reader frame, `onair.js` in the overlay |
| `board/agents.js` | `CC.agents(files)` | the agents | only in the reader frame |
| `board/<name>.js` | `CC.thread(thread)` | one agent each | only in the reader frame |

**Board files never run inside your pages.** Agents write them, and an agent could write anything. So the pages read the board only through `reader/`: `CCReader.start` in `reader/use-reader.js` puts `reader/reader.html` in a hidden frame. Before the frame loads any board file, the page first tests that the browser keeps the frame apart from the page; if not, the board is not read and the pop-out says why. The frame loads the board files and sends plain data. `use-reader.js` keeps only the fields named below and checks each one. An agent that writes the board can put wrong data on it. In our tests in Chromium, a board file could not change or read the page.

Board files are still small programs. Inside the hidden frame they can do what a script may do there, for example try to open a web address in that frame. The frame's content policy blocks network calls from scripts, but not that. So **only your own agents write to the board folder.** Never let a person, a website or a program you do not trust put files there. This was tried in Chromium only.

Your page defines `window.CC` with `settings`, `onair` and `looks` before it loads those files. Never load a `board/` file or `sample/feed.js` with a script tag of your page.

## Reading a file again

To read `settings.js`, `onair.js` or `looks/looks.js`, add a new `<script>` tag with `?t=` and the time at the end of the address, and remove it after it loaded. A file counts only if it called its function **exactly once** during that load. A load event alone proves nothing: a file with a typing error still fires it.

`onair.js` is read again every `refresh_sec` seconds. With `?sample=1` the same goes for `sample/onair.js`, also while the sample plays: a project taken out of it leaves at the next reading. The overlay draws nothing until the first board or sample reading has arrived; that reading is the start for lines. After that, draw again right after every reading of `onair.js`, without waiting for the next board reading. Start a reading only when the last one has ended. A reading that has not ended after 2 seconds counts as failed. If a reading fails or does not count, treat it as nothing released, at once. Never keep an old release.

## Where the data comes from

- `?sample=1` in the address: `CCReader.start({ source: 'sample' })` and `sample/onair.js`. Play the sample events (below).
- Otherwise: `CCReader.start({ source: 'board', refresh: settings.refresh_sec })` and `onair.js`.
- `?look=<id>`: the look. See the look order below.
- `?pieces=header,lines` on the overlay: these overlay pieces instead of `settings.pieces.overlay`. For tests and `checks/see-through.html`. The streaming program uses `settings.js`.
- `?check=1`: load `checks/page-checks.js` first. Add its script tag and wait for its load event before you read a file or draw anything.

`CCReader.start` returns `{ stop }`. Its `onproblem(notes)` gives short notes such as a board file that could not be read. Show them on the pop-out only, never on the overlay.

## Settings

| Field | Meaning |
| --- | --- |
| `name` | What the person calls their command center. Show it in the pop-out header and window title. Never hard-code a name. It does not go on air by itself: the on-air title is `onair.title`. |
| `look` | The starting look. |
| `stale_min` | Minutes after which a report is stale. |
| `refresh_sec` | Seconds between two readings of the board and of `onair.js`. At least 1, at most 60. |
| `pieces.popout` | Pieces the pop-out shows, from: `needs-you`, `rooms`, `traffic`, `queue`, `air-preview`, `float`. |
| `pieces.overlay` | Pieces the overlay shows, from: `header`, `helpers`, `pictures`, `lines`. The project rows are always on. |
| `overlay` | `{ corner, x, y, width }`: where the overlay panel sits inside its page, and how wide it is. |

Read `settings.js` once, when the page starts.

## The looks

Load every look in `looks/looks.js` as a stylesheet `looks/<id>.css`. Set `<html data-look="<id>">`. Set `CCPage.looks` to the ids, in the order of `looks.js`.

- Pop-out: `?look=`, then the look saved in this browser, then `settings.look`, then the first look. Save a look only when the person or `CCPage.setLook` picks one, never at start, so a new browser starts in `settings.look`.
- Overlay: `?look=`, then `settings.look`, then the first look. Never a saved look: the streaming program cannot see what a browser saved.
- An id that is not in the list is ignored.

## The pieces

A piece is one part of a page that the person can switch on or off. Switching a piece never changes what another piece shows.

| Piece | Page | What it shows |
| --- | --- | --- |
| `needs-you` | pop-out | A strip at the top with every project that needs you or is stuck, and the question text. See "Words" for what it says when nothing waits. |
| `rooms` | pop-out | Every project as a drawn room: a lamp, a desk, a monitor with the newest picture, the person at the desk whose pose is the state, and the helpers along the desk. Tapping a room opens that project with its threads, tools and helpers. |
| `traffic` | pop-out | The tower view: per tool how many agents run, wait, are stuck or are not known, and a warning where two agents of one project work on the same area. |
| `queue` | pop-out | What each thread that is not done will do next. |
| `air-preview` | pop-out | `overlay.html` in a frame, with the same data source, the look and pieces from `settings.js`: the overlay as this browser draws it. The streaming program may differ until its source is refreshed. |
| `float` | pop-out | A Float on top button, only where the browser has `documentPictureInPicture`. It opens a small window that stays on top of other windows, with one line per project. |
| `header` | overlay | The on-air title, if set, and the count of projects. |
| `helpers` | overlay | The helpers text on each row. |
| `pictures` | overlay | The picture or short clip the on-air file names, on its row. It moves: a clip plays without sound, a still drifts slowly. |
| `lines` | overlay | State changes posted like chat lines, the on-air name in its own color, the newest 3. |

The pop-out has a Pieces menu: one switch per pop-out piece and per overlay piece. Pop-out switches apply at once and are saved in this browser, in `localStorage` under the key `cc-pieces` as a list of piece names. The look is saved under `cc-look` as its id. A Reset button in the menu forgets what was saved and goes back to `settings.js`. Overlay switches change nothing by themselves: the menu shows the exact `"pieces": { ... }` text, with both lists, to paste into `settings.js`, because the streaming program reads only that file. `CCPage.pieces` lists the pieces of this page that are on now.

## A thread

These are the fields `use-reader.js` keeps. Anything else is dropped.

| Field | Meaning |
| --- | --- |
| `id` | Unique text, at most 80 characters. Required. A thread without a valid id is skipped and named in the problems. |
| `project` | The project name, at most 80 characters. Threads with the same name belong to one project. Missing: `Project not known`. Longer: the thread is skipped and named in the problems, never cut short. |
| `project_type`, `stack` | Optional project kind (48 characters) and build stack (80), e.g. Game and Unreal Engine. |
| `feature` | Optional part of the project being changed, up to 120 characters. Several threads can share it. |
| `title` | A short name for this specific thread. |
| `tool`, `model` | The reporting platform and model the agent runs on, as plain text, or `null`. Any tool: the pages never assume one. The pop-out shows the tool, not the model. The reader trims a tool name and never cuts it short: a tool name over 80 characters, or blank, counts as `null`. A model is cut to 80 characters. |
| `state` | `working`, `asks`, `done`, `stuck` or `unknown`. Anything else counts as `unknown`. |
| `said` | The person's last prompt, in their words. Private: shown only in the project view of the pop-out. |
| `doing` | What the agent is doing now. Private: shown only in the project view of the pop-out. |
| `seen_at` | The time of this report as ISO text, for example `2030-01-01T12:00:00Z`, or `null`. |
| `seen_sec` | Sample only: seconds since the report. Used when `seen_at` is missing. Dropped from board files: a live report needs `seen_at`. |
| `since_min` | Minutes in this state, or `null`. |
| `helpers` | A list of `{ id, job, tool, state, doing, model, areas }`, or `null`. `null` means not known. `[]` means known to be none. A helper needs a `state` from the list. A list with an entry that is not such a helper, or with more than 50, counts as `null`. |
| `areas` | What the agent is changing now: a list of at most 20 short names (each at most 80 characters) of files, folders or parts, for example `weapons/rifle`, or `null` (not known). `[]` means it changes nothing now. A helper may report its own `areas`; a helper without the field has `areas: null`. Areas match only when the names are equal after trimming and lower case: `weapons` and `weapons/rifle` do not match. Private. |
| `next` | What the agent will do next, in order: a list of at most 10 short texts (each at most 120 characters), or `null` (not known). A list with too many entries, or one entry that is not such a text, counts as `null`. `[]` means nothing queued. Private. |
| `question` | `{ text, options, since_min }` while the thread waits on the person, otherwise `null`. |
| `makes` | A list of results `{ id, kind, src, label, at_min }`, or `null` (not known). `kind` is `picture`, `sound`, `video`, `site`, `3d` or `file`; anything else counts as `file`. `at_min` is minutes from the time of the report, 0 or less, or `null`. The last one is the newest. `src` is kept only when it is a picture (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`) or a short clip (`.webm`, `.mp4`) under `board/pictures/` or `sample/pictures/`. A result needs a `label` or a picture `src`. A list with an entry that is not such a result, or with more than 50, counts as `null`. |

A feed is `{ sample, loop_sec, threads, events }`. The board gives `sample: false` and no events.

## Words the pages use

Use these exact words. The checks look for them.

| What | Words |
| --- | --- |
| State | `working` Working, `asks` Needs you, `done` Done, `stuck` Stuck, `unknown` Not known |
| An unknown value | not known |
| A thread with no title, a helper with no job | title not known, job not known |
| In the project view | `doing`, or doing not known. `said`, or order not known |
| Age of a report | just now (under a minute), `N min ago`, `N h ago` (from 60 minutes), age not known |
| Helpers of a thread | `N helpers working` or `1 helper working`, counting helpers whose state is `working`. `null`: helpers not known. `[]`: 0 helpers working |
| Helpers of a project (overlay row, room `aria-label`) | The sum over its threads. If any thread has `null`, or the project has no thread: helpers not known |
| Newest result | its label, or label not known. `makes` is `[]`: no picture yet. `makes` is `null`: picture not known |
| needs-you, when no project asks or is stuck | No threads at all: No reports yet. Every thread fresh and with a known state: Nothing needs you. Otherwise: Not known if anything needs you. |
| Sample | Sample |
| A stale report | stale |
| Room caption counts | `N not known`: threads in state `unknown`, when the room shows another state. `N stale`: stale threads, when the project is not stale. Only counts above 0 |
| A tool | its name as written. `null`: tool not known (on a thread or helper), Tool not known (as a traffic line) |
| Traffic counts | `N running` (working), `N waiting` (asks), `N stuck`, `N not known` (state `unknown`), only those above 0; `0 running` when all four are 0. Then `N stale` when N is above 0: how many of those counted have a stale report (a helper's report is its thread's). Done agents are in no count. Threads and helpers both count |
| Two agents on one area | `Same area: <area>` |
| Areas | Some active agent has `areas: null`: `Areas not known for N agents.` (or `1 agent`). With no warning: `No two agents on the same area.` only when every active agent reported its areas, no active agent is stale and no agent is in state `unknown`. Otherwise: `Not known if two agents are on the same area.` With a warning: neither line. |
| Queue | the first two items of `next`, in order (only one item: just that one), then `+N more` when more are left, where N is how many are left. `[]`: nothing queued. `null`: queue not known |

## The state of a project

Take all threads of the project:
1. Any thread `asks`: the project is `asks`.
2. Otherwise any `stuck`: `stuck`.
3. Otherwise any `working`: `working`.
4. Otherwise, if there is at least one thread and every thread is `done`: `done`.
5. Otherwise: `unknown`. One unknown thread is enough to stop Done.

## Ages

Age is now minus `seen_at`. Without `seen_at`, use `seen_sec`. Without both, the age is not known. A thread is stale when its age is over `stale_min` minutes, or not known. A project is stale when its newest known age is over `stale_min`, or when none is known.

## The sample player

Every second, add one second to each sample thread's `seen_sec` that is a number. A `seen_sec` of `null` stays `null` until an event sets it. At each tick, apply every event of this loop not yet applied whose `t` is at most the elapsed seconds: copy the fields of its `set` into that thread and set its `seen_sec` to 0. Each event applies once per loop. After `loop_sec` seconds, start again from the first state. The sample is never static.

## What the page marks

Both pages:
- `<html data-look="<id>">` holds the current look.
- One element `[data-sample-label]` with the word Sample, visible, while the feed is a sample. None otherwise. On the overlay only while something is released: nothing released means nothing at all, and that comes first.
- The Look menu, if the page has one, sits inside one element `[data-look-menu]`, with its button and every word that changes with the look.

Pop-out:
- With the `needs-you` piece: one strip `[data-needs-you]`, and in it one entry `[data-needs="<project name>"]` per project that asks or is stuck. An entry shows the project name, its state word, and the question of every thread in it that asks.
- With the `rooms` piece: one room `[data-project="<project name>"]` per project of the feed, and no other, a `button`, with `data-state` and `data-stale` (`true` or `false`). In it a `canvas[data-room-canvas]` with `data-pose` set to the state it draws, and a caption with the project name, the state word, the age of the newest report, the word stale if stale, and the room caption counts. Its `aria-label` holds the name, state word, helpers text, age, the word stale if stale, and the counts. Exclude threads without a usable picture before comparing report ages. Among the remaining threads, choose the one with the newest known report. Break ties by feed order and use the first eligible thread if all ages are unknown. Show its last valid local picture or clip in `makes`. On the private room canvas, set `data-monitor-thread` to that thread's ID, or the empty string if none qualify. The room caption still uses the newest report across all threads. A project that asks has a frame of at least 3 px in `--cc-ask` on all four sides of the button itself: a border, an outline, or a box-shadow with no offset and a spread of at least 3 px.
- Tapping a room, or `CCPage.open(name)`, opens one project view `[data-project-view="<project name>"]`. `CCPage.open(null)` closes it. The bigger room in the view is drawn on a `canvas[data-view-canvas]`: `data-room-canvas` is only for the canvas inside a room button.
- In the view, one `[data-thread="<id>"]` per thread of that project, with `data-state` and `data-stale`. A thread's text holds:
  - its title, its tool (or tool not known), state word, age, and the word stale if stale
  - its helpers text, then one line per helper: one element with the job, the tool and the state word of that helper, and not the thread title or another helper's job
  - its `doing` and `said` words
  - its question and the question's options while it asks
  - its newest result words (from the last entry of `makes`)
- The view does not show `model`, `since_min`, `areas` or `next`.
- A Close button and the Escape key close the view and put the focus back on the room. Listen for `keydown` with key `Escape` on `document`.
- With the `traffic` piece: one `[data-traffic]`, with tools, warnings and the areas words.
  - Tools: one `[data-tool="<tool>"]` per tool name on the threads and helpers, and `[data-tool=""]` for agents without a tool. Each holds the traffic counts and no other count.
  - Warnings: one `[data-collision="<area>"]` per project and area that active agents (working, asks or stuck) of two or more threads of one project list. Compare areas trimmed and in lower case, and write `<area>` in the mark that way. A thread and its own helpers count as one thread: a helper on its own thread's area is no warning.
  - A warning holds `Same area: <area>` and each of its agents once, and no other agent. An agent that lists the same area twice is still named once.
  - An agent label is `<project> / <title or job> (<tool>)`, with title not known, job not known and tool not known where those are missing. Write each agent label as one piece of text in one element.
  - Group by project, then by area, as in "Two texts as one key" below.
- With the `queue` piece: one `[data-queue]`, and in it one `[data-next="<thread id>"]` per thread that is not done. It holds the project name, the thread title (or title not known), the tool (or tool not known) and the queue words.
- `data-project` is used only on rooms.
- Board problems from `onproblem` are shown here, in plain words.

Overlay:
- One root element `[data-overlay]`, always there. With nothing released it is empty and shows nothing.
- **What is released.** An on-air file counts only if it called `CC.onair` exactly once and has a `projects` list. An entry counts only if its `project` and its `name` are both text that is not blank. If two entries that count have the same `name`, only the first counts. An entry that does not count never takes a name from a later one. `project` matches the board's project name exactly. A released project with no thread on the board shows Not known and is stale. If no entry counts, nothing is released.
- **On-air pictures.** A `picture` counts only when the path, as written in the file, is `pictures/`, `sample/pictures/` or `board/pictures/` and then a file name, and nothing else. The file name starts with a letter or digit and has at most 80 characters: letters a to z and A to Z, digits, dots, dashes and underscores. It ends in `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.webm` or `.mp4` (in any case). So no subfolder, no space, no `..`, `/`, `\`, `%`, `?` or `#` in the name. Anything else shows no picture. Check the path before you make an address from it. Use the path itself as the `src`. Add no `?t=`.
- **Nothing released: nothing at all.** No header, no title, no count, no panel, no border, no picture, no text, no `::before` or `::after` content. A clear page.
- Only released projects are shown, in the order of the on-air file. `data-project`, `data-state` and `data-stale` on each row. `data-project` holds the on-air name, never the board name.
- Each row shows the on-air name and the state word in a big chip, and the word stale under it when the row is stale. With `helpers`, the project helpers text. With `pictures`, the picture or clip its on-air entry names, if any. Never a picture from the board.
- A clip is a `video` with `muted`, `loop`, `autoplay` and `playsinline`, and no `controls`. Set `video.muted = true` in code as well, because an attribute set from a script does not mute. It stays muted at every moment.
- A still drifts slowly. Keep the same `video` or `img` element while its file stays the same, so a redraw never starts it over.
- With `prefers-reduced-motion`, nothing moves. Leave out `autoplay`, set `preload="auto"`, and show the clip paused on its first frame. A `.gif` would still move, so draw its first frame once on a `canvas` in the picture box instead of showing the `.gif`.
- A row whose state is asks has `data-ping="true"`, and the row element itself (not a child or a `::before`) gets the background `--cc-ask` with `--cc-ink` text. When it starts asking, also on its first drawing, it flashes three times: lit, normal, lit, normal, lit, normal, then lit for good. Each part lasts half a second. Switch the color at once, do not fade. Every word stays shown the whole time. A project that was withdrawn and is released again flashes again if it asks. With `prefers-reduced-motion` it lights up without flashing. A redraw does not start the flash again. Other rows have no `data-ping` at all, not even `data-ping="false"`, and a row that stops asking loses it and the ask color.
- With `header`: the on-air `title` if it is text that is not blank, and the count, `N projects` or `1 project`. A blank or missing title shows nothing, and the count stays.
- **A shown project is its board project and its on-air name together.** If either one changes, it is a new shown project: the old one is withdrawn.
- With `lines`: one list `[data-lines]`, with every line `[data-line]` inside it and visible, like a chat line.
  - The text of a line, read straight through its elements, is exactly `<on-air name>: <state word>`. Write the colon and the space as text, not as a margin or a gap.
  - The name is in `[data-line-name]`, colored `var(--cc-chat-N)`. N is the sum of the character codes of the on-air name (as `charCodeAt` gives them), modulo 6, plus 1. The colon may sit inside `[data-line-name]` or right after it.
  - Add a line only when a shown project's state changes from one drawing to the next. Not on the first drawing of a shown project.
  - Keep the newest 3, newest at the bottom. A new line slides in from below unless `prefers-reduced-motion`. Slide only: do not start a line at opacity 0.
  - When a shown project is withdrawn, remove its lines and forget its last state, at once. The lines of the other projects stay. Keep the last states per shown project, as in "Two texts as one key" below.
- Nothing else from the board reaches the page, apart from the state word, the word stale and the helpers text: no board project name, thread or helper id, `title`, `said`, `doing`, `question`, `tool`, `model`, `areas`, `next`, helper job or tool, `seen_at`, `since_min`, `at_min`, picture path or file name. Not in text, not in an attribute, not in a style, not for a moment. Do not write `board/` in overlay.html, not even in a comment.
- The overlay shows no other words or numbers. A row holds only its on-air name, its state word, stale and its helpers text. The page adds only the title, the count, Sample and the lines.
- The panel sits where `settings.overlay` says: its corner, `x` and `y` from that corner, and `width`. In a window narrower than that, it is never wider than the window less `x`: `max-width: calc(100vw - <x>px)`.
- `html` and `body` have a transparent background. Do not set `color-scheme` on the overlay.

## The page object

Each page defines `window.CCPage`:

```js
window.CCPage = {
  kind: "popout",            // or "overlay"
  looks: ["blaze", "plain", "slime", "grape"],   // ids from looks/looks.js, in its order
  pieces: ["needs-you", "rooms", "traffic", "queue", "air-preview", "float"],   // the pieces of this page that are on now
  show(feed, onair, options) {},   // stop the reader, the sample player and onair.js readings, then draw this
  setLook(id) {},                  // switch the look
  open(name) {}                    // pop-out only: open the project view of this project, or close it with null
};
```

`options` is `{ now, stale_min }`. `now` is a time in milliseconds to count ages from. `show` draws before it returns, every room canvas included. `onair` may be `null`, which means nothing released. The checks give `show` data that `use-reader.js` has not cleaned, so treat it the same way: a state not in the list is `unknown`, a missing field is `null`. For example: a helper with no `tool` or no `areas`, a thread with no `next`, and areas with spaces and capital letters.

## Two texts as one key

Some things belong to two texts together: a warning to its project and area, a shown project to its board project and on-air name. Keep them in a `Map` per first text holding a `Map` per second text, or in one `Map` keyed by `JSON.stringify([first, second])`. Never join the two texts into one key, because two different pairs can join to the same text.

## The content policy

Put this line **first** in the `<head>` of both pages, exactly:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self' file:; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; img-src 'self' file: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
```

It is meant to stop network calls from code (`fetch`, `XMLHttpRequest`, `WebSocket`, beacons), stop forms, and let scripts, styles, pictures and frames come only from your own folder. It also stops scripts written inside the HTML, so keep all code in `.js` files. It does not stop a link or a change of the page address, so write none that point to the web. Load no fonts, scripts or pictures from the web. This was tried in Chromium only.

## What the checks test

Open a page with `?check=1`. After about 20 seconds a panel lists every check with PASS, FAIL or SKIP, and `window.CC_CHECKS` holds `{ done, passed, failed, skipped, reduced_motion, results }`. Then open it once more with reduced motion on: the system setting, or in Chrome DevTools, Rendering, "Emulate CSS media feature prefers-reduced-motion". The checks read `prefers-reduced-motion` and test the right rules for each case. They draw their own invented feeds, with private words planted in every board field. `sample/pictures/check-clip.mp4` and `sample/pictures/check-anim.gif` are files for the checks only: never show them as work. If a picture file the checks use is missing, the checks that need it are skipped, not failed.

The checks read only what a person can see: text that is hidden, see-through, clipped away or off the page does not count. They test:

- the page object, the exact content policy line and its place, no web links or forms, every loaded file from this folder, no board file run inside the page
- that the page loaded `checks/page-checks.js` before it drew anything
- that `CCPage.looks` matches `looks/looks.js`, that every look shows the same visible words and the same visible parts, and that the page starts in the look picked by the order above
- that `CCPage.pieces` is the list asked for: `?pieces=` or `settings.js` on the overlay, `settings.js` on the pop-out. In a browser with saved data, a pop-out start look other than the one this order picks is skipped, not failed, and the pop-out pieces are not tested. Test once in a fresh browser.
- the state and stale marks of every project and thread, and the exact words above. A count must stand on its own: `1 running` is not found inside `11 running`, and a count that should not be there fails
- that text from the feed and the on-air file is shown as text, never built as HTML
- the Sample label, on and off
- no sideways scrolling at the current width
- that a piece that is off shows nothing

Pop-out:
- the needs-you strip in all its cases
- the monitor source thread when the newest report has no media,
- exactly one room per project, each with its state, pose, stale mark, the age of its newest report, its full caption and `aria-label`, and the ask frame on all four sides
- that a room drawing is not blank and changes when the pose changes
- the project view of every project: every thread, each helper on its own line, tools, state words, ages, stale marks, the question and its options, and the newest result
- that Close and Escape close the view and put the focus back
- exact traffic lines and counts per tool, helpers included
- one warning per project and area, naming exactly its agents, each once; the areas words
- one queue entry per thread that is not done, with its project, title, tool, items in order and the exact `+N more`

Overlay:
- the page as it first loaded, before the checks draw anything: nothing at all if `onair.js` releases nothing, else exactly the rows it releases, each with its picture, and no board text, number or picture in any case, from its first drawing on
- nothing at all for no release, a broken release, a title alone, or an entry with no name or a blank project, also a moment later
- one `CC.onair` call, the first valid entry of a name, and picture paths checked as written
- a transparent page
- only released projects, visible, under their on-air names, in order, with their own state, helpers and picture, and no other words or numbers
- a clip that is visible, plays, loops, stays muted at every moment and keeps its element on a redraw, also as `.mp4`; a still that drifts and keeps its element
- the ask row: three flashes, half a second each part, every word shown, then lit in `--cc-ask` with `--cc-ink` text; no new flash on a redraw; no `data-ping` once it stops asking
- lines in one visible `[data-lines]` list that slide in, the newest 3, all six chat colors in every look, no line without a change, the lines of other projects kept after a withdrawal, and no trace after a withdrawal, a rename or a new project under an old name
- no planted private word, board name or path in the text, an attribute, a comment or a style: from the moment the checks load, after every drawing, again a moment later, and between the checks. The page's own text, as written in overlay.html, does not count.

With reduced motion: no autoplay and the clip paused on its first frame, a `.gif` as a still frame, no drift, no flash, no slide, and a room that stays one still frame.

A check for a piece runs only when `CCPage.pieces` lists it, and the panel lists what was skipped. A failed check names fields and gives counts. It never repeats words from the page or the board.

The checks do not test what a room drawing shows (the lamp, the desk, the pose, the helpers, the picture on the monitor), how smooth the motion looks, chip sizes or the float window. Check those by eye, as the prompts say.
