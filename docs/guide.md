# Working with your projects

New to Swarm Cam? Start with the [first-time guide](start.md).

When you start Swarm Cam with `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz` (or double-click a launcher), your browser opens in live mode and automatically finds active Claude Code and Codex sessions from the last 24 hours. Manual reports in `package/board` appear right beside those live threads.

If you open `index.html` directly from an unzipped folder with nothing running, Swarm Cam opens the eight example projects. Choose **My reports** to view manual reports only. Keep a separate, trusted folder outside version control for manual reports. Anyone with access to a shared or synced folder may see your reports and previews.

## Use Swarm Cam

- **Go to it** opens the thread waiting for you. Answer in the original app. **Seen** quiets the alert in this tab. It never answers or closes a task.
- **My agents** shows what Swarm Cam found by itself, with any manual reports beside it. **My reports** shows only the manual ones. **Example** shows eight made-up projects.
- Select a row to pin its preview and details on the right. Select **Pinned** to follow the newest report again. On narrow screens, use **Back to the list** to return to the thread list.
- Use the star to watch a thread and the priority control to change its place in the list. These preferences stay local to your browser and folder.
- The top count combines working main agents and their working helpers. A plus sign means some counts are uncertain. At 20 minutes without activity, Swarm Cam flags a working thread and drops it from the active count. This is a freshness indicator; it cannot tell if a process stopped.
- A main agent can read **Done** while agents it handed work to are still running, because their own records do not always name it.
- Choose **More**, then **Threads**, to filter by tool or model and find **Needs me**.
- **Next update** changes only the example. **Replay** starts the example over.

## Add another tool manually

Auto-detect covers Claude Code and Codex. To bring in another tool (such as Gemini CLI, Grok, or a custom agent), give that agent access to your unzipped Swarm Cam folder and point it to the [reporting instructions](../package/skills/report-to-the-board/SKILL.md).

Use the same project name and a distinct task name for each agent:

> Report your progress to this Swarm Cam folder using `package/skills/report-to-the-board/SKILL.md`. Keep your updates under project "Store redesign" as thread "Mobile checkout".

Open **My reports** (or stay in live mode, where manual reports appear beside live sessions). Select **Store redesign** to see its threads and previews together. Pick a platform or model to narrow the list, or choose **All** to clear filters.

## Practice with the example

Open `index.html` (or choose **Example** from the header) to explore eight fictional builds offline without connecting an AI.

- **Breakwater** is a game built in **Unreal Engine**. Its **Level lighting** feature has a **Spillway visibility** thread (`Gemini CLI` / `Gemini`), while the dawn or dusk question comes from `ChatGPT` / `GPT` in a separate thread.
- **Ops Hive** is a Python automation. Search for **bug reports** in **Threads** to see its triage and dashboard threads together.
- Combine **Gemini CLI**, **Gemini**, and **Needs me** to isolate **Foundry Props** (stuck on overlapping UV seams).
- Choose **Next update** three times from the start to see **The Lantern Keepers** (an AI film series) ask for a narrator voice choice.
- After ten updates, choose **Replay** to start over.

## Move manual reports to a new version

Live mode reads your Claude Code and Codex sessions directly, so upgrading `npx` takes no migration. Follow these steps only if you keep manual reports in `package/board/` inside an unzipped folder.

**Never unzip over your working folder.** A fresh copy ships with an empty report list and a blank stream selection. Overwriting hides existing reports even if their files remain.

1. Stop any manual report writers and close any audience window. Keep the old folder intact as a backup. Export any saved layout in **Layout studio** first.
2. Unzip the new version into a **new folder**. Open `index.html` once and check that **My reports** and the **Stream desk** audience window start empty.
3. Give a trusted file-capable agent both folders and ask:

   > Move my Swarm Cam manual board into the new empty copy. Copy only my trusted report list, the reports it names, and their local previews. Leave my original folder alone. Keep the new stream blank. Tell me which projects and questions made it across.

4. Import your layout in the new **Layout studio** and choose **Save layout**. Compare counts and previews, then point manual writers at the new folder.

## Find a missing update

| What you see | What to check |
| --- | --- |
| Empty live board | Run `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz --check` to see what was found. Auto-detect shows Claude Code and Codex sessions from the last 24 hours. |
| Fictional example | Start Swarm Cam with `npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz` for live mode, or choose **My reports** for manual reports. |
| Missing manual report | Ask your AI to confirm it saved and registered the report in `package/board/agents.js` inside the folder you opened. |
| No matches | Choose **All**. A model filter hides threads whose model is unknown. |
| Stale or unknown time | Check the original tool. **Stale** means there has been no update for at least five minutes. An agent waiting for your answer goes stale too. |
| Last good report | Ask the writer to repair the file named in the warning. The last good update stays visible until then. |
| Preview unavailable | Ask the writer to check the local copy, or use a still image if a clip will not play. |
| Reader stopped | Unzip the whole archive and use a current browser with local file isolation enabled. |

## Stream one preview

Open [Stream desk](../package/desk.html) from Swarm Cam. Keep the desk on your private monitor. Open the audience window and check that it is completely blank. Allow the pop-up if asked. Practice before capturing anything.

1. Pick a still image or silent clip with **Choose media** (or ask your AI to prepare a clean copy for you to review on Stream desk). A saved suggestion in `package/onair.js` is only a private reminder; it never puts anything on air by itself.
2. To include optional words, pick a thread from **My reports** or the example and choose **Add project**. Sessions Swarm Cam found by itself are not listed here. Turn on **What is behind a change** only if you want those listed details included. Drafting notes here never sends instructions to an agent.
3. Press **Review for air**. Read every word and watch the entire clip. Cancel to remove anything sensitive. Press **Show on air** to send that exact approved copy to the audience window. Later changes require a new review and release.
4. Capture only the audience window in your streaming software. Press **Clear now** to go blank immediately, or **Take a break** to show "Back in a moment". Closing the desk also clears the audience window. Hide the capture source first when you need an instant cut.

Stream desk accepts JPG, PNG, WebP, MP4, or WebM up to 64 MB and sends pixels up to 1920 by 1080 with no audio. Any text baked into the image itself will be visible. Keep the desk and audience window open in the same Chromium browser. Keep the audience window visible: if it is minimized or covered for several minutes, the browser may slow it down and it shows "Back in a moment". If the desk itself freezes, **Clear now** cannot answer, so hide the capture source in OBS.

## Finish a session

Stop capture and press **Clear now** on Stream desk if streaming. Press `Ctrl+C` in the Swarm Cam terminal window (or close it) and close the browser tabs. Swarm Cam installs no background service.
