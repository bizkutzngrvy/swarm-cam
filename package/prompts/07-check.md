# 07 The final check and your report

The builder does not approve its own work. These checks are written by the package, not by you, and the person looks last.

## Run

1. `popout.html?check=1` and `overlay.html?check=1`, in a normal window, again at 390 px wide, and once more with reduced motion on (see "What the checks test" in `CONTRACT.md`): 0 failed. Skipped checks belong to pieces that are off; list them. Reload the pages after: the checks leave their invented data on screen.
2. `checks/looks.html`: every look passes.
3. `overlay.html` with the shipped `onair.js`: blank.
4. `popout.html?sample=1` for one minute: it moves, and nothing claims more than the sample says.
5. `checks/see-through.html?look=<id>` for every look: the overlay reads well over the game picture.
6. The pop-out at 390 px wide: one column, no sideways scrolling.
7. Read your own code once (not `checks/` or `reader/`) for these words, each as a whole word: `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `innerHTML`, `eval`, `http://`, `https://`. None may be there, except inside comments that explain why not.

If you can drive a browser, take pictures of steps 4, 5 and 6 and give the person their paths. If you cannot, say so and give the person the list above to do themselves.

## Report to the person

In plain words:
- where the folder is, and the file address of each page
- what you built, with the name, look and pieces they picked
- each check you ran and its result, with numbers, also the run with reduced motion
- what you could not test, and why
- what you changed in their tools, if anything, and how to undo it
- how to change the name, the look, the pieces and what goes on air later
