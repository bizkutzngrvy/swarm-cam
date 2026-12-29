# First-time guide

This guide takes you from nothing installed to seeing your own AI agents in Swarm Cam on Mac, Windows, or Linux.

If you only want to look around first, choose **Code > Download ZIP** on GitHub, unzip the folder, and open `index.html` in your browser. You will see eight example projects with nothing installed.

## 1. Install Node (if you do not have it)

Swarm Cam needs Node 20 or newer. Node is free software that runs local tools. If you plan to use **Option A (Ask your AI)** below, your AI can check and help install Node for you.

### Check if you already have Node

1. Open your terminal app:
   - **Mac:** Press `Command + Space`, type `Terminal`, and press Enter.
   - **Windows:** Open the Start menu, type `cmd`, and open **Command Prompt**.
   - **Linux:** Open your system's **Terminal** app.
2. Type `node -v` and press Enter.
3. **You should see:** a version number like `v20.18.0` or `v22.11.0`. If the first number is `20` or higher, skip to [step 2](#2-start-swarm-cam).

### Install Node 20 or newer

- **Mac:** Go to [nodejs.org](https://nodejs.org), download the **LTS** installer, open it, and click through the setup. Close and reopen Terminal, then run `node -v`. **You should see:** `v20` or higher.
- **Windows:** Go to [nodejs.org](https://nodejs.org), download the **LTS** installer, and run it with the default choices. Close and reopen Command Prompt, then run `node -v`. **You should see:** `v20` or higher.
- **Linux:** Install Node 20 or newer from [nodejs.org](https://nodejs.org) or your system package manager, then run `node -v`. **You should see:** `v20` or higher.

## 2. Start Swarm Cam

Pick whichever way feels easiest.

### Option A: Ask your AI (fastest if you already use Claude Code or Codex)

1. Open Claude Code, Codex, or any assistant that can run commands on your computer.
2. Paste this sentence (it works even if Node is not installed yet):

> Check if I have Node 20 or newer (help me install it from nodejs.org if not), then start Swarm Cam in the background with `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz` and give me the link.

3. **You should see:** your AI check Node, start Swarm Cam in the background, and hand you the local link to open in your browser.

### Option B: Paste one line (Mac, Windows, Linux)

1. Open Terminal (Mac or Linux) or Command Prompt (Windows). On Windows, PowerShell may answer "running scripts is disabled"; Command Prompt works.
2. Paste this line and press Enter. The long line is normal, and so is a line starting with `npm warn`:

```sh
npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz
```

3. **You should see:** a short message saying Swarm Cam is running on your computer, and your browser opening automatically to the Swarm Cam board.

### Option C: Download ZIP and double-click (no terminal)

1. On GitHub, choose **Code > Download ZIP**.
2. Unzip the download into a normal folder (for example on your Desktop or in Documents).
   - **Mac:** Double-click the ZIP file.
   - **Windows:** Right-click the ZIP file and choose **Extract All**.
3. Start Swarm Cam from inside the unzipped folder:
   - **Mac:** These steps are for macOS 15 and newer. (On an older Mac, right-click the file, choose **Open**, then **Open** again.)
     1. Double-click `Start Swarm Cam.command`.
     2. macOS blocks downloaded scripts that are not notarized and shows a warning saying Apple could not verify `Start Swarm Cam.command` is free of malware. Click **Done** (do not click **Move to Trash**).
     3. Open **Apple menu > System Settings**, click **Privacy & Security** in the sidebar, and scroll down to **Security**.
     4. Next to the notice that `Start Swarm Cam.command` was blocked, click **Open Anyway**. (This button stays available for about an hour after you try to open the file.)
     5. Enter your Mac password or use Touch ID if asked, then click **Open** (or **Open Anyway**) on the confirmation box.
     6. **You should see:** a small Terminal window open, followed by Swarm Cam opening in your browser. If Node is missing, the window tells you in plain words and gives you `nodejs.org`.
   - **Windows:**
     1. Double-click `Start Swarm Cam.bat`.
     2. Windows SmartScreen shows a blue box saying **Windows protected your PC**. That warning is normal for a batch file downloaded from the web.
     3. Choose **More info**, then choose **Run anyway**.
     4. **You should see:** a small black command window open, followed by Swarm Cam opening in your browser. If Node is missing, the window tells you in plain words and gives you `nodejs.org`.
   - **Linux:**
     1. Open Terminal inside the unzipped folder.
     2. Run `node bin/swarm-cam.mjs`.
     3. **You should see:** a message with the local web address, and Swarm Cam opening in your browser.

Keep the small terminal or command window open while you use Swarm Cam. Closing it stops the live feed.

## 3. See your own agents on screen

1. When the browser tab opens, Swarm Cam looks for Claude Code and Codex sessions from the last 24 hours (up to the 60 newest).
2. **You should see:**
   - The active agent count at the top, with tiles for **Claude Code** and **Codex**.
   - One row per active build showing its project, what it is doing right now (for example `Editing player.js`), its status (**Working**, **Asks you**, **Stuck**, **Done**, or **Unknown**), and the newest picture found in that project.
   - A **Needs you** bar at the top whenever an agent asks a question or stops with an error.
3. Click any row to pin its preview and details on the right. Click **Overview** for the picture wall: every project and its latest picture.
4. When a row asks you something, click **Go to it** to read the question, then switch back to Claude Code or Codex to reply. Swarm Cam is read-only and never sends replies for you.
5. The board updates as soon as an agent writes something, while the Swarm Cam window stays open.

### Helpful options

Put any option after the start line (for example `... swarm-cam.tgz --check`):

- `--check` prints a plain-word report of which tools and sessions Swarm Cam found, with no session text or private content.
- `--no-open` starts Swarm Cam without opening a browser tab.
- `--port 4848` picks a specific local address number.
- `--version` prints the version number.
- `--help` lists all options.

## Stop, start again, update, or remove it

### Stop it

1. Click the terminal or command window where Swarm Cam is running.
2. Press `Ctrl+C` (or close that window).
3. **You should see:** the command prompt return, and the browser tab show that the connection stopped.

If your AI started it, there is no window: tell your AI "Stop Swarm Cam". It may also stop when you close that chat. Once it is stopped, nothing is left running.

### Start it again

1. Run the start line again, ask your AI to start it, or double-click `Start Swarm Cam.command` (Mac) or `Start Swarm Cam.bat` (Windows).
2. **You should see:** your browser open straight to your current sessions.

### Update to a newer version

- **If you use the ZIP download:**
  1. Stop Swarm Cam and download the new ZIP from GitHub.
  2. Unzip it into a **new folder**. Never unzip over an old folder if you have manual reports in `package/board`.
  3. If you saved a custom layout in Layout studio, export it first and import it in the new copy. See [Move manual reports to a new version](guide.md#move-manual-reports-to-a-new-version).
- **If you use the start line:** Stop the running window, then copy the start line from the [front page](../README.md#start) again. The line has the version number in it, so the old line keeps starting the old version.

### Remove it completely

Swarm Cam installs no background service, no startup item, and no account.

1. Stop Swarm Cam (`Ctrl+C` or close its window).
2. **If you used the ZIP download:** delete the unzipped folder and the ZIP file.
3. **If you used `npx`:** npm keeps a small cached copy in its temporary `_npx` folder (`~/.npm/_npx` on Mac and Linux, or `%LOCALAPPDATA%\npm-cache\_npx` on Windows). Delete that folder if you want no cached copy left.
   npm may also keep the download in its general cache. `npm cache clean --force` empties that cache for every npm tool.
4. **You should see:** nothing running and the folder gone.

## When something goes wrong

### Nothing shows up

1. Look at the status line near the top of the board. Swarm Cam prints plain-word notes for each tool (for example if no Claude Code or Codex sessions were found in the last 24 hours).
2. Run a quick turn in Claude Code or Codex, then wait three seconds.
3. **You should see:** the active thread appear on the board.
4. Still empty? Run this in your terminal:

```sh
npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz --check
```

5. **You should see:** a plain-word report showing where Swarm Cam looked and how many sessions it found, with no session text. Older sessions from more than 24 hours ago are not shown.

### A wrong picture shows up

1. In live mode, Swarm Cam shows images and short clips that an agent made while working on that project.
2. Ask the agent to save a new preview image in the project folder. **You should see:** the new picture, usually within 15 seconds and up to about 40 in a very large project. A picture saved more than 15 minutes after the task ended may not appear.
3. If you want full control over which picture appears for a build, switch that task to manual reporting (see [Add another tool](#add-another-tool)).
4. Never show the main board directly to an audience. Always use **Stream desk** so you review every picture before viewers see it.

### The page says it stopped

1. Check whether the Swarm Cam terminal window was closed or your computer went to sleep.
2. Start Swarm Cam again using your preferred option in [step 2](#2-start-swarm-cam).
3. **You should see:** the open Swarm Cam tab reconnect by itself within a few seconds. If Swarm Cam took another port, use the tab it opened.

### The port is taken

A port is just the local address number your browser uses to talk to Swarm Cam on your own computer.

1. Swarm Cam tries `4747` first. If another program is already using `4747`, Swarm Cam automatically picks the next free number (`4748`, `4749`, and so on) and opens the right address for you.
2. **You should see:** Swarm Cam open normally at the new address.
3. If you want to pick a number yourself (for example so a bookmark stays the same), add `--port 4848` after the start line:

```sh
npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz --port 4848
```

## Use it on stream safely

Live agent data never goes to the audience window by itself. Keep the main Swarm Cam tab and **Stream desk** on your private monitor. Use Chrome, Edge, or another Chromium browser for this part.

1. On the board, choose **More**, then **Stream desk**.
2. Click **Open audience window** (allow the pop-up if your browser asks). **You should see:** a completely blank window.
3. In OBS or your streaming software, add a window capture for **only** that audience window. Crop out the browser address bar and tabs, and never capture your whole desktop.
4. Back in the private **Stream desk**, click **Choose media** and pick a picture or silent clip file from your computer. The **Project details** side is optional, and its list stays empty unless you use manual reports.
5. Click **Review for air**. Read every single word and watch the full clip from start to finish. Make sure no private text, file name, or key appears inside the picture itself.
6. Click **Show on air**. **You should see:** that exact approved preview appear in the audience window.
7. Click **Clear now** anytime to go blank immediately, or **Take a break** to show "Back in a moment". Closing Stream desk also clears the audience window. Before going live, practice clicking **Clear now** and hiding the source in OBS.

More streaming tips and limits are in [Working with projects](guide.md#stream-one-preview) and [Security](https://github.com/bizkutzngrvy/swarm-cam/blob/main/SECURITY.md#go-on-air-safely).

## Add another tool

Swarm Cam finds **Claude Code** and **Codex** by itself. For any other tool (Gemini CLI, Grok, Cursor, Windsurf, or another agent):

1. [Download Swarm Cam](https://github.com/bizkutzngrvy/swarm-cam/archive/refs/heads/main.zip) and unzip it, then start it by double-clicking the launcher in that folder. Stop any other Swarm Cam first: a copy started with the one-line command does not read this folder.
2. Give that AI tool access to your Swarm Cam folder.
3. Paste this sentence (replacing the names in brackets):

> Report your progress to this Swarm Cam folder using `package/skills/report-to-the-board/SKILL.md`. Keep your updates under project "My Game" as thread "Lighting pass".

4. **You should see:** your agent's thread appear beside your live Claude Code and Codex threads (or under **My reports** if you open `index.html` directly).
5. Want a build script or render tool to post updates without an AI chat? Follow [Connect your build pipeline](stack.md).

## Limits to know

- Auto-detect reads local session files written by Anthropic (Claude Code) and OpenAI (Codex). Those companies own those files and can change their format. Each reader fails on its own, says so on screen, and leaves the rest of the board working.
- Swarm Cam is read-only. It cannot answer an agent, approve a prompt, or stop a run for you.
- It cannot see a permission prompt in Codex. That thread shows as working.
- Sessions run on the web or on another computer do not appear.
- A main agent can read **Done** while agents it handed work to are still running.
- Tested by automated checks on Mac, Windows and Linux.
