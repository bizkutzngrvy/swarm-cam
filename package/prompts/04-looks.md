# 04 Looks: the Look menu and your own look

A look changes colors and letters only. It never changes what is shown, where, or how much. Four looks ship in `looks/`: Blaze (the default), Plain, Slime, Grape.

## How a look works

Each look is one CSS file that sets the `--cc-` custom properties on `:root[data-look="<id>"]`. `blaze.css` also sets them on `:root`, so Blaze is the fallback. Your pages use only these properties for color and fonts. To switch, set `data-look` on `<html>`. Nothing else changes.

## Build

Prompt 01 already loads every look, picks the start look and gives `CCPage.setLook`. This step adds the menu.

1. **`CCPage.setLook(id)`** also redraws anything that copies colors, such as the float window.
2. **The Look menu (pop-out only),** inside one element `[data-look-menu]`. A button in the bar that shows the current look's name. It opens a list of all looks, each with a small square in that look's `--cc-accent`. The look stylesheets match only `<html>`, so to read a look's accent, set `data-look` on `<html>` to that id, read `--cc-accent` with `getComputedStyle(document.documentElement)`, and set it back, in one go with no drawing in between. Do it once, after the stylesheets load. Choosing one calls `setLook`. Escape closes the list and returns focus to the button. Under the list, one line: "The overlay in your streaming program uses the look in settings.js."
3. **The overlay** has no menu: it uses `?look=` or `settings.look`, never a saved look.
4. **The air-preview frame** shows the look from `settings.js`, because that is what the streaming program shows.

## Fonts

Use the font names the look gives. Only fonts installed on the computer work, because nothing is loaded from the web. Impact and Arial come with Windows and Mac. Many Linux systems lack Impact, so the looks fall back to other fonts.

## Make your own look

If the person wants a look of their own, for example in their stream's colors and fonts, follow `looks/MAKE-YOUR-OWN.md`. Ask them for two to four colors and the fonts they use. Make sure every `--cc-` name is set.

## Check this step

1. Open `checks/looks.html`: every look says PASS for every pair.
2. Open `popout.html?check=1` and `overlay.html?check=1`: the look checks pass for every look, and the words on the page stay the same in every look.
3. Open `popout.html?sample=1&look=slime` and `checks/see-through.html?look=grape`: the colors change, the content does not.
