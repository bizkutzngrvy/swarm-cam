# 06 Your computer and your streaming program

Help the person open the pop-out as its own window and add the overlay to their streaming program. Give the steps for their computer only. Do not install anything. Do not change their streaming program yourself: tell them the clicks.

What has been tried so far, as of this package version: the pages, in a test copy of Chrome (Chromium) on a Mac. Not yet tried: Windows, Linux, Edge, Firefox, Safari, the app window commands below, Float on top over a game, OBS Studio and other streaming programs. Say this to the person, and ask them to tell you what they see. If there is no person to ask, as in a test build, say so, and give the steps for each computer as written here, marked not tried.

## A file address

A browser opens a file from disk with a `file:///` address. Forward slashes, and a space becomes `%20`. In these examples, `<you>` stands for the user name and `D:\Streams` for any folder.

- Windows: `D:\Streams\my-command-center\popout.html` becomes `file:///D:/Streams/my-command-center/popout.html`
- Mac: `/Users/<you>/my-command-center/popout.html` becomes `file:///Users/<you>/my-command-center/popout.html`
- Linux: `/home/<you>/my-command-center/popout.html` becomes `file:///home/<you>/my-command-center/popout.html`

If the person builds on one computer and streams from another, they copy the whole folder there first. The PowerShell command below works out the address on Windows by itself.

Work out the real address of the page in the folder you built and write it out for the person, fully encoded: a space is `%20`, a `#` is `%23`, a `?` in a folder name is `%3F`. Use that exact address in the commands below. Add `?sample=1` at the end to see the sample.

## The pop-out as its own window

The simple way, everywhere: open `popout.html` with a double click and press Pop out. A separate window opens.

For a window without tabs and address bar, Edge and Chrome have an app mode:

**Windows (PowerShell, in the build folder):**
```powershell
$url = ([System.Uri](Resolve-Path .\popout.html).Path).AbsoluteUri
Start-Process msedge -ArgumentList "--app=$url"
```
Use `chrome` instead of `msedge` for Chrome. For a desktop shortcut: right click the desktop, New, Shortcut, and enter the browser's program path followed by `--app=` and the file address, for example `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=file:///D:/Streams/my-command-center/popout.html`. Check the program path on the person's computer first.

**Mac (Terminal):**
```sh
open -na "Google Chrome" --args --app="file:///Users/<you>/my-command-center/popout.html"
```
Put the encoded address from above between the quotes. Use `"Microsoft Edge"` for Edge. If the browser is already open, the window may open in it; that is fine.

**Linux (terminal):**
```sh
google-chrome --app="file:///home/<you>/my-command-center/popout.html"
```
Put the encoded address from above between the quotes. Use `chromium` or `microsoft-edge` instead, whichever is installed.

Firefox has no `--app` switch: use the Pop out button.

## Float on top

Where the browser offers it (Edge and Chrome had `documentPictureInPicture` when this was written), the pop-out's Float on top button opens a small window that should stay above other windows. This has not been tried over a game. A game in exclusive full screen may cover it. Where a browser lacks it, the button is hidden.

Warn the person: if their streaming program captures the whole display, viewers see the floating window and the pop-out too. Capture the game or its window instead.

## The overlay in a streaming program

**OBS Studio** (Windows, Mac, Linux):
1. In the scene, Sources, plus, Browser.
2. Tick Local file and pick `overlay.html` in the build folder.
3. Width and height: the size of the panel, for example 480 by 620 for the 460 wide panel. Or the whole canvas, for example 1920 by 1080, and place the panel with `overlay` in `settings.js`.
4. Leave the custom CSS as it is or empty. The page is already see-through.
5. If the source has a Page permissions setting, pick the lowest one, No access to OBS. The overlay needs nothing from OBS.
6. Place and size the source on the canvas. OBS keeps it there.
7. The overlay reads `onair.js` and the board again every few seconds. It reads `settings.js` only when it starts: after changing it, right click the source and press Refresh.

Other streaming programs: look for a browser source with a local file or a web address. Use the file address from above. Neither OBS Studio nor any other streaming program has been tried yet. Tell the person.

**Before going live,** open `checks/see-through.html?live=1` in the browser to see your own overlay over a game picture. Without `?live=1` it shows the sample. Also open `overlay.html` itself: with nothing released it must be blank.

## Check this step

The person confirms they can open the pop-out as a window and see the overlay in their streaming program. If the overlay there shows Not known for every released project while the pop-out shows them, the streaming program did not keep the board reader apart, so the board is off there. That is the safe side, but tell the person, and put it in your report: it has not been tried. Note what worked on their computer and what did not, and put it in your final report.
