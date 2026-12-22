# 01 Base: the folder, the data, states, ages and looks

Read `CONTRACT.md` before this prompt. This step builds the shared code both pages use.

## Make the folder

1. Make the build folder the person chose (default `my-command-center`, next to the package).
2. Copy into it, unchanged: `looks/`, `sample/`, `board/`, `reader/`, `checks/`, `pictures/`, `onair.js`, `settings.js`.
3. Write the person's answers into the copied `settings.js`: `name`, `look`, `pieces`.
4. Make `app/` for your own code. Suggested files: `app/cc.js` (shared), `app/popout.js`, `app/overlay.js`, `app/popout.css`, `app/overlay.css`. Other names are fine.

## Write the shared code (`app/cc.js`)

It must work in a page opened by double click (`file://`), in a page served from a local web server, and inside a streaming program's browser source.

1. **The hub.** Define `window.CC` with `settings`, `onair` and `looks`. Each one only records what it was given.
2. **Loading a file** (`settings.js`, `looks/looks.js`, `onair.js`, `sample/onair.js`). Add a `<script>` tag with the file's address plus `?t=` and the current time. Remove it after it loaded or failed. The file counts only if it called its function exactly once during that load. Never use `fetch` or `XMLHttpRequest`: the content policy blocks them.
3. **Start up, in this order:** `settings.js`, then `looks/looks.js` and a `<link rel="stylesheet">` for each `looks/<id>.css`, added by your code, then the look (below), then the data. Wait until the stylesheets have loaded, or a second at most, before the first drawing. If a file is missing, go on with defaults and say so on the pop-out, naming the file. That counts for each `looks/<id>.css` too: listen for the `error` event of its `<link>`.
4. **The board and the sample come only through the reader.** Load `reader/use-reader.js` in both pages, then call:
   ```js
   var reader = CCReader.start({
     source: sample ? 'sample' : 'board',
     refresh: settings.refresh_sec,
     onfeed: function (feed) { /* sample: start the player; board: draw */ },
     onproblem: function (notes) { /* pop-out: show them; overlay: ignore them */ }
   });
   ```
   It hands you a cleaned feed every reading. Never add a script tag for a `board/` file or for `sample/feed.js` yourself.
5. **The on-air file** (overlay only). Read `onair.js` (or `sample/onair.js` with `?sample=1`) at start and again every `refresh_sec` seconds, also while the sample plays. Start a reading only when the last one has ended, and give each reading its own record of calls. A reading that has not ended after 2 seconds counts as failed. If a reading fails or does not count, set the release to nothing at once. The overlay draws nothing until the first board or sample reading has arrived. After that, draw again right after every reading of `onair.js`, without waiting for the board.
6. **The address.** Read `sample`, `look`, `check` and, on the overlay, `pieces` from `location.search`.
7. **States.** Any state that is not `working`, `asks`, `done` or `stuck` is `unknown`. Work out each project's state with the five rules in `CONTRACT.md`. Keep projects in the order their first thread appears.
8. **Ages.** One function that returns the age in seconds of a thread, or `null`: `seen_at` first, then `seen_sec`. One function that turns it into words: just now, `N min ago`, `N h ago`, age not known. Stale rules as in `CONTRACT.md`.
9. **Words.** Keep the words from `CONTRACT.md` in one place: the five state words, "not known", the helper, picture and needs-you words. Never write a zero, Done, "no picture yet" or "Nothing needs you." that the data does not prove.
10. **The sample player.** Keep the feed from the reader as the clean copy. Each second: add 1 to every thread's `seen_sec` that is a number (`null` stays `null`); apply every event of this loop not yet applied whose `t` is at most the elapsed seconds (copy its `set` fields into the thread, set its `seen_sec` to 0); after `loop_sec` seconds start again from a fresh copy. Draw after each tick.
11. **Looks.** `CCPage.looks` is the list of ids from `looks/looks.js`, in its order. Pick the start look by the order in `CONTRACT.md` (the overlay never uses a saved look). `CCPage.setLook(id)` sets `data-look` on `<html>`; on the pop-out it also saves the id in `localStorage` under the key `cc-look`, inside `try`, because some browsers block storage for pages on disk.
12. **Draw hook.** The shared code calls one draw function that each page gives it: `draw(feed, onair, options)`, with `options = { now, stale_min }`.
13. **`CCPage.show`.** When the checks call `show`, first call `reader.stop()`, stop the sample player and the `onair.js` readings, then draw what they gave. Draw before `show` returns, every room canvas included.
14. **Checks.** If the address has `check=1`, load `checks/page-checks.js` first: add `<script src="checks/page-checks.js">` and wait for its `load` event before you read a file or draw anything. The checks watch the page from its first drawing.

## Both pages, the top of the HTML

```html
<!doctype html>
<html lang="en" data-look="blaze">
<head>
<meta http-equiv="Content-Security-Policy" content="...the exact line from CONTRACT.md...">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
```

The policy line comes first in `<head>`. Then your CSS, and your scripts at the end of `<body>`: `reader/use-reader.js`, `app/cc.js`, then the page's own script. No script inside the HTML itself.

## Check this step

Make a first plain `popout.html` that lists each project with its state word and age. Open `popout.html?sample=1`:
- The 8 sample projects are listed: Breakwater, Cloud Climb, The Lantern Keepers, Ops Hive, Foundry Props, Low Tide Beats, Kite Studio, Ember Drift.
- Within 30 seconds, The Lantern Keepers turns to Needs you, Breakwater turns from Needs you to Working, and Foundry Props turns from Stuck to Working.
- `popout.html?sample=1&look=slime` has other colors and the same words.
- Open `popout.html` without `?sample=1`: the board is empty, so the page says "No reports yet." and offers one link to `popout.html?sample=1`, in one place on the page. It does not show sample data as if it were real.

If you cannot open a browser yourself, say so, and go on. The checks in the next prompts will catch what is wrong once the person runs them.
