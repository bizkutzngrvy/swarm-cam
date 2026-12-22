# Make your own look

A look is one CSS file of colors and letters. It never changes what the pages show, only how it looks.

1. Copy `blaze.css` to a new file, for example `mine.css`.
2. In the copy, delete the line `:root,` (only the default look has it), and change `:root[data-look="blaze"]` to `:root[data-look="mine"]`.
3. Change the values. Keep every name that starts with `--cc-`. The pages need all of them.
4. Add one line to `looks.js`: `{ "id": "mine", "name": "Mine" }`. The `id` must match the file name and the name in step 2.
5. Open `checks/looks.html` in your browser. It shows every look and tests that text stays readable on its background. Fix any line marked FAIL.
6. Pick it with the Look menu on the pop-out, or set `"look": "mine"` in `settings.js` for the overlay.

You can also ask your AI: "Make me a look called mine, in dark blue and gold. Follow looks/MAKE-YOUR-OWN.md and run checks/looks.html."

## The names

| Name | Used for |
| --- | --- |
| `--cc-bg` | Page background of the pop-out |
| `--cc-panel` | Cards and panels, and the back wall of each room |
| `--cc-deep` | Inner boxes, picture frames, the floor of each room and a dark monitor |
| `--cc-line` | Borders and dividers, and the wall lines of each room |
| `--cc-text` | Main text |
| `--cc-muted` | Second text: ages, helper counts |
| `--cc-accent` | The look's main color: header bar, Working chip, focus ring, the lamp in each room |
| `--cc-ask` | Needs you: the chip, the frame of a project that waits on you, and the `?` drawn in a room on `--cc-panel` |
| `--cc-good` | Done chip, and the check mark drawn in a room on `--cc-panel` |
| `--cc-bad` | Stuck chip, and the `!` drawn in a room on `--cc-panel` |
| `--cc-ink` | Text on accent, ask, good and bad chips |
| `--cc-air` | The see-through panel of the overlay. Keep it partly clear, for example `rgba(10, 10, 10, 0.74)` |
| `--cc-air-text` | Text on the overlay |
| `--cc-chat-1` to `--cc-chat-6` | Six colors for project names in the overlay's chat lines. Each must read on the air panel |
| `--cc-title-font` | Letters of titles and project names. Use fonts your computer has. Web fonts are not loaded |
| `--cc-body-font` | Letters of all other text |
| `--cc-title-case` | `none` or `uppercase` for titles |
| `--cc-title-spacing` | Space between title letters, for example `0.025em` |

## Readable text

`checks/looks.html` tests these pairs. Contrast is how far a text color is from its background. It wants at least 4.5 to 1:

- text and muted on bg and on panel
- ink on accent, ask, good and bad
- accent on bg
- air text and each chat color on the air panel, laid over pure black and over pure white, because you do not know what game is behind it

The `?`, `!` and check mark drawn in a room are shapes, not text. The checks test ask, bad and good on panel at 3 to 1 for them.
