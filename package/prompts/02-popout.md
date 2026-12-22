# 02 The pop-out: `popout.html`

The whole command center, for the person only, in its own browser window. It is never put into the streaming program. It works like air traffic control for agent swarms: who runs, on which tool, in which project, who waits on you, who is stuck, where two agents report the same area, and what comes next. Read `CONTRACT.md` first.

**Few words, big states.** Show a word only when it helps a glance. State words are big. Details wait in the project view until the person taps a room. Never drop an unknown or a stale mark to save space: a room says how many of its threads are Not known or stale, and the project view shows each one.

## What it shows, top to bottom

1. **The bar.** The `name` from `settings.js` (also the window title: `document.title`), the Sample label while the feed is a sample, the Look menu (prompt 04) inside `[data-look-menu]`, the Pieces menu, a Pop out button, and the Float on top button when the `float` piece is on (8 below). Nothing else.
2. **Problems.** The notes from `onproblem`, in a small box. Hide the box when there are none.
3. **needs-you** (piece). A strip `[data-needs-you]` with one entry `[data-needs="<project>"]` per project that asks or is stuck: the project name, the state word, and the question with its options as plain text (not buttons: the person answers in their own tool). When nothing asks or is stuck, the needs-you words from `CONTRACT.md`.
4. **rooms** (piece). The main view: one drawn room per project, in a grid. See "The rooms" below.
5. **traffic** (piece). The tower view. See "Traffic" below.
6. **queue** (piece). What each thread does next. See "The queue" below.
7. **air-preview** (piece). A frame with `overlay.html`, the same data source (add `?sample=1` when the pop-out has it), with no `look` or `pieces` in its address. Label: "Overlay preview (from settings.js)". Make the frame at least `settings.overlay.width` plus `x` pixels wide, so the overlay is not squeezed: a narrow side column cuts the names. When the window is narrower, put the frame under the other pieces at full width.
8. **float** (piece). A Float on top button, shown only when `'documentPictureInPicture' in window`. On the person's click it calls `documentPictureInPicture.requestWindow({ width: 340, height: 420 })`, copies the look's custom properties onto the new window's `<html>`, and draws one line per project: name, state word, age, and the word stale if stale. Redraw it on every update. If the request fails, say why on the pop-out and keep going.

## The rooms

Every project is a room, drawn on a `<canvas>`, and the person at the desk shows the state. Each room is a `<button data-project="<name>" data-state data-stale>` with:

- the canvas `[data-room-canvas]`, 16 wide to 10 high, with `data-pose` set to the pose it draws now (the project state)
- under it, a caption: the project name (title font), the state word in a big chip, and one short line with the age of the newest report (`4 min ago`, `age not known`) and the word `stale` when the project is stale. Then the room caption counts from `CONTRACT.md`: `1 not known` when a thread is Not known while the room shows another state, `2 stale` when threads are stale but the project is not. The helpers text is not in the caption, because the room draws the helpers. It is in the room's `aria-label`, with the other caption words.

Draw the room in this order, using only the look's colors (read them with `getComputedStyle(document.documentElement).getPropertyValue('--cc-...')`):
1. A back wall in `--cc-panel`, a floor in `--cc-deep`, thin wall panel lines in `--cc-line`.
2. A hanging lamp in `--cc-accent` with a soft cone of light, and the lamp off (no cone, the whole room dark) when the state is unknown.
3. A desk across the lower third, a monitor on it. Exclude threads without a usable picture before comparing report ages. Among the remaining threads, choose the one with the newest known report. Break ties by feed order and use the first eligible thread if all ages are unknown. Show its last valid local picture or clip in `makes`. On the private room canvas, set `data-monitor-thread` to that thread's ID, or the empty string if none qualify. The room caption still uses the newest report across all threads. A still, or the current frame of a clip. No picture: a dark screen. If the picture fails to load, a dark screen and the caption keeps its words.
4. The person at the desk. Pose by state:
   - working: at the keyboard, hands moving a little
   - asks: one arm up, a `?` sign over the head in `--cc-ask`
   - stuck: head down on the desk, a `!` sign in `--cc-bad`
   - done: leaning back, arms up, a check mark in `--cc-good`
   - unknown: the chair is empty and the lamp is off
5. The helpers: one small figure per known helper along the desk, at most 8, then a small `+N`. A working helper bobs a little. A done helper sits still. A helper that asks has a small `?`, a stuck one a small `!`, and one in state unknown is a dashed outline. If any thread of the project has `helpers: null`, add one dashed outline figure with a `?`. No helpers at all: none.
6. Stale: lay a dark veil of about 45 percent over the whole room.

Animate with `requestAnimationFrame`, about 30 frames a second, and stop drawing while the window is hidden. With `prefers-reduced-motion`, draw one still frame per update. `CCPage.show` draws every room canvas once before it returns. Draw the canvas at the size it is shown, times `devicePixelRatio` (at most 2).

A project that asks gets a frame of at least 3 px in `--cc-ask` on all four sides of the room button itself (a border, an outline, or a box-shadow with no offset and a spread of at least 3 px). Do not write said, doing or titles in the grid. Chip colors are the same as on the overlay (prompt 03, "Rows").

**Tapping a room opens that project.** Clicking or pressing Enter on a room opens the project view `[data-project-view="<name>"]` over the grid, and `CCPage.open(name)` does the same (the checks use it). The view shows a bigger copy of the room, on its own `canvas[data-view-canvas]` (never `data-room-canvas`, which counts the rooms), and one row `[data-thread="<id>"]` per thread with `data-state` and `data-stale`:
- the title, the tool name as plain text (`tool not known` when it is `null`), the state word, the age, and `stale` if stale
- the helpers text (`2 helpers working`), then one line per helper, each in its own element: job (`job not known`), tool (`tool not known`), state word
- what it is doing (`doing`, or `doing not known`) and the person's order (`said`, or `order not known`)
- the question and its options while the thread asks
- the newest result words (its label, `label not known`, `no picture yet`, `picture not known`)

When the view opens, move the focus to its Close button. A Close button and the Escape key close the view and put the focus back on the room. Listen for `keydown` with key `Escape` on `document`. `CCPage.open(null)` closes it. The view redraws on every update and closes when its project leaves the feed.

## Traffic

`[data-traffic]`, a small tower view in three parts:
1. **Tools.** One line `[data-tool="<tool>"]` per tool name found on the threads and helpers, in the order first seen, plus `[data-tool=""]` for agents whose tool is not known, with the words `Tool not known`. Each line: the tool name, then `N running`, `N waiting`, `N stuck`, `N not known`. Write only the counts above 0, and `0 running` when all four are 0. Then `N stale` for how many of those have a stale report, only when N is above 0. Threads and helpers both count as agents; a helper's report is its thread's. Done agents are in no count. Running is `working`, waiting is `asks`, not known is `unknown`.
2. **Same area.** One warning `[data-collision="<area>"]` per project and area that active agents of two or more threads of one project list in `areas` (active: working, asks or stuck).
   - A thread and its own helpers count as one thread, so a helper on its own thread's area is no warning.
   - Compare areas trimmed and in lower case, and write `<area>` in the mark that way. Only equal names match: `weapons` and `weapons/rifle` do not. A helper without `areas` counts as `areas: null`.
   - The words: `Same area: <area>`, then each agent on it once as `<project> / <title or job> (<tool>)`, and no other agent. Use `title not known`, `job not known` or `tool not known` where one is missing. Write each agent label as one piece of text in one element.
   - An agent that lists the same area twice is still named once.
   - Group by project, then by area: see "Two texts as one key" in `CONTRACT.md`.
3. **Honest about gaps.** When some active agents have `areas: null`, add `Areas not known for N agents.` (or `1 agent`). When there is no warning, add one more line: `No two agents on the same area.` only when every active agent reported its areas, no active agent is stale and no agent is in state unknown. Otherwise `Not known if two agents are on the same area.` With a warning: neither line.

## The queue

`[data-queue]`. One entry `[data-next="<thread id>"]` per thread that is not done, in project order. An entry holds the project name, the thread title (or `title not known`) and the tool (or `tool not known`). Then the first two items of its `next` list in order (only one item: just that one), and `+N more` when more are left, where N is how many are left. `next: []` reads `nothing queued`. `next: null` reads `queue not known`.

## The Pieces menu

One switch per piece of both pages (see `CONTRACT.md`). Start from `settings.js`. Pop-out switches apply at once; save them in this browser with `localStorage` under the key `cc-pieces`, as a list of piece names, wrapped in `try`. A Reset button forgets the saved switches and goes back to `settings.js`. Overlay switches change nothing by themselves. Under the switches, show the exact `"pieces": { ... }` text, with both lists, to paste into `settings.js`, with one line: "The overlay in your streaming program reads settings.js, not this menu." Set `CCPage.pieces` to the pop-out pieces that are on now.

## Its own window

The Pop out button opens the same page in a separate window:

```js
var w = window.open(location.href, 'command-center', 'popup,width=1100,height=760');
if (!w) { /* the browser blocked it: say "Your browser blocked the new window. Allow pop-ups for this page, or use the steps in prompt 06." */ }
```

Hide the button in that window, where `window.name === 'command-center'`. Prompt 06 adds the steps for an app-style window on each computer.

## Sizes

- Desktop: rooms fill the width, 3 to 4 a row from 1100 px wide. Traffic and queue sit beside or under the grid.
- Phone width (390 px): one column, nothing wider than the screen, buttons at least 44 px tall, no sideways scrolling. The project view fills the screen.
- State chips: at least 16 px bold letters in the grid, 20 px in the project view.
- Long names wrap or end with an ellipsis in the caption; the full name is in the project view.

## Looks and letters

Use only the `--cc-` custom properties for color and fonts, also on the canvas. Look colors on the canvas: see `looks/MAKE-YOUR-OWN.md`. Titles and project names use `--cc-title-font`, `text-transform: var(--cc-title-case)` and `letter-spacing: var(--cc-title-spacing)`. Everything else uses `--cc-body-font`. Square corners. No emoji as icons: draw the `?`, `!` and check mark yourself. Redraw every room when the look changes.

## Keyboard and calm

Every button is reachable with Tab and has a visible focus ring in `--cc-accent`. Each room button has an `aria-label` with the project name, state word, helpers text, age, the word stale if stale, and the room caption counts, so a screen reader hears what the canvas shows. Respect `prefers-reduced-motion`: no moving people, no sliding.

## Redraw without restarting

The page draws again every few seconds. Keep the elements that stay, and change only what changed: a room keeps its canvas and its loaded picture, an open project view keeps its scroll and focus, and nothing that moves starts over.

## Check this step

1. Open `popout.html?check=1` and wait about 20 seconds. The panel must say 0 failed. Fix the page, never the checks. Then do it once more with reduced motion on (see `CONTRACT.md`, "What the checks test").
2. Open `popout.html?sample=1` and watch for a minute: people change pose, a new picture lands on a monitor, a project asks and then works again, a same-area warning comes and goes.
3. Tap a room: its project view opens with every thread, tool and helper. Escape closes it. In Ember Drift, one thread says Not known and stale, and its room says `1 not known` and `1 stale`.
4. Look at the parts the checks cannot see: the drawing in each room, the picture on a monitor, the poses and the helpers. The checks test only the marks and the words.
5. Make the window 390 px wide: one column, no sideways scrolling.
6. Click Pop out: a second window opens with the same page.
