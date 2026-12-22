# Build a custom layout

For the ready-to-use board, open index.html one level up. For streaming, open [Stream desk](desk.html) and capture only its audience window. This optional guide describes a separate custom build. Its overlay and the test fixture in tests/browser/reference follow an older file-based contract. Do not use either as your Swarm Cam audience window.

This folder is a prompt package. Give it to your AI coding tool and say:

> Read START.md in this folder and follow it.

Your AI then builds your command center: a few browser pages on your own computer that show what your AI agents report they are doing, whichever AI tools they run on. It works like air traffic control for your agent swarms: who is running, on which tool, in which project, who waits on you, who is stuck, where two agents report the same area, and what comes next. One page is a see-through overlay for your streaming program, like a chat box over your game. It starts empty and shows only what you release. The other is the whole command center, for your eyes only, in its own browser window. It is made for Edge, Chrome and Firefox, on Windows, Mac and Linux. There is nothing to install. Product names here say only what a thing is for. No company named here made or backs this package. So far it has been tried only in a test copy of the Chrome browser (Chromium) on a Mac.

---

## For the AI that builds it

You are building plain browser pages from these prompts. Read `CONTRACT.md` first. It is the source of truth. Then follow the prompts in order.

### Rules you keep the whole time

1. **Browser pages only.** HTML, CSS and JavaScript files that open from disk. No app, no installer, no Electron, Tauri or other desktop wrapper, no system service, no build step, no package manager, no download.
2. **Nothing leaves the computer.** No network calls, no web fonts, no scripts or pictures from the web, no accounts, no analytics. Put the content policy line from `CONTRACT.md` in every page.
3. **The pages only read.** They never write files, never send a message, never start, stop or answer an agent, never spend. They read the board only through `reader/`, so files written by agents never run inside the pages.
4. **Unknown stays unknown.** `null` shows as "not known". Never show zero, Done or "nothing needs you" without proof in the data. On the pop-out every report shows its age. On the overlay a stale row is dimmed.
5. **The audience page starts empty.** The overlay shows only what `onair.js` releases, and never agent text.
6. **Copy as they are** the folders `looks`, `sample`, `board`, `reader`, `checks`, `pictures` and the files `onair.js` and `settings.js`. The one exception during the build: the person's answers go into `settings.js`. Later the person, or you when they ask, may change `onair.js`, `board/agents.js` and add a look to `looks/`. Never change anything in `checks/` or `reader/`. When a check fails, fix the page.
7. **Text stays text.** Put feed text on the page with `textContent`, never `innerHTML`.
8. **Ask before you touch anything outside the folder you build,** such as the settings of the person's agent tools. Show the exact change first.
9. **Say what you could not test.** If you cannot open a browser, say so and give the person the steps to run the checks themselves.

### First, ask the person five short questions

Ask all five at once. If they do not answer one, use the default.

1. What should your command center be called? It can be anything. (default: `Swarm Cam`)
2. Which look: Blaze, Plain, Slime or Grape? (default: Blaze)
3. Which pieces do you want? Show the menu below. (default: all)
4. Where should I build it? (default: a new folder `my-command-center` next to this package)
5. Which computer do you stream from: Windows, Mac or Linux? (default: the one you are on)

Put the answers into the copied `settings.js` of the new folder: `name`, `look` and `pieces`. During the build that is the only change you make to a copied file. Later, and only when the person asks, the live board changes `board/`, a look of their own adds to `looks/`, and going on air changes `onair.js`. `checks/` and `reader/` are never changed.

### The menu

Every command center has the project rows on the overlay, the pop-out window and the looks. Pop-out pieces can be switched later in the Pieces menu of the pop-out. For overlay pieces the menu shows the text to paste into `settings.js`:

| Piece | Page | What it adds |
| --- | --- | --- |
| needs-you | pop-out | A strip at the top: what waits on you, and the question |
| rooms | pop-out | Every project as a drawn room: the person at the desk shows the state, helpers sit along the desk, the monitor shows the newest picture. Tap a room to open the project |
| traffic | pop-out | The tower: per AI tool, how many agents run, wait, are stuck or are not known, and a warning when two agents report the same area |
| queue | pop-out | What each thread does next |
| air-preview | pop-out | The overlay as this browser draws it, with the look and pieces in `settings.js` |
| float | pop-out | A small window that stays on top of your game, where the browser can do it |
| header | overlay | Your on-air title and the number of projects |
| helpers | overlay | How many helpers are working on each project |
| pictures | overlay | A moving picture or short clip per project, only the files you name |
| lines | overlay | A line when a project changes state, posted like chat, the project in its own color |

And these extras, built only if the person asks:

| Extra | Prompt |
| --- | --- |
| A look of your own, in your stream's colors and fonts | `looks/MAKE-YOUR-OWN.md` |
| The live board, so your real agents report to the screen | `prompts/05-live-board.md` |
| Technique skills for your agents and for testing with an audience | `skills/` (see the end of this file) |
| Skill packs for your kind of build: video and film (ready), games, Roblox, agent systems, 3D and web (outlines) | `packs/README.md` |

### The prompts, in order

| Prompt | Builds | Done when |
| --- | --- | --- |
| `prompts/01-base.md` | The folder, reading the data through the reader, states and ages, the sample player, the looks | `popout.html?sample=1` lists the 8 sample projects and they change over time |
| `prompts/02-popout.md` | `popout.html`, its own window, the pop-out pieces | `popout.html?check=1` shows 0 failed |
| `prompts/03-overlay.md` | `overlay.html`, see-through, starts empty, the overlay pieces | `overlay.html?check=1` shows 0 failed, and `checks/see-through.html` shows the overlay over a game picture |
| `prompts/04-looks.md` | The Look menu, and a look of your own if asked | `checks/looks.html` passes, and the menu switches the look |
| `prompts/05-live-board.md` | The live board (only if asked) | A test agent file shows up and turns stale by itself |
| `prompts/06-your-system.md` | Steps for the person's computer and streaming program | The person can open the pop-out as its own window and add the overlay |
| `prompts/07-check.md` | The final check and the report | Every check passes, and you told the person what you tested and what you did not |

Build one prompt at a time. Run its check before you go on.

### Skills

The `skills` folder holds technique skills, each a `SKILL.md` that many AI tools can load as a skill. If the person's tool does not load skills, paste the text into its instructions. Offer them; do not install them without a yes.

- For agents: `report-to-the-board`.
- For testing a build with an audience: `play-it-early`, `walk-your-build`, `one-change-at-a-time`, `say-how-it-feels`, `ask-for-a-slider`, `test-in-modes`, `show-every-change`, `check-your-helpers`, `build-with-your-audience`.

### When you are done

Tell the person, in plain words: where the folder is, how to open each page, which checks passed, anything you could not test, and how to change the name, look and pieces later. Reload a page after its checks: the checks leave their invented data on screen.
