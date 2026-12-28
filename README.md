<h1><img src="media/logo.svg" alt="Swarm Cam" width="320"></h1>

**See what your Claude Code and Codex agents are making.**

![Swarm Cam in motion: a wall of project pictures, one question waiting, and one picture opened large](media/hero.webp)

I run many AI builds at once and wanted to see the work itself, not logs. [Watch the 45-second film](#what-you-will-see).

## Start

**Ask your AI.** Copy this into Claude Code or Codex:

```text
Check if I have Node 20 or newer, and help me install it from nodejs.org if not. Then start Swarm Cam in the background with this line and give me the link: npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz
```

**Or paste one line** into Terminal (Mac, Linux) or Command Prompt (Windows, not PowerShell). It needs [Node 20 or newer](https://nodejs.org), a free download. The long line is normal.

```sh
npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz
```

**Or double-click.** Choose **Code > Download ZIP**, unzip it, and open `Start Swarm Cam.command` (Mac) or `Start Swarm Cam.bat` (Windows). This also needs Node.

Node setup or Mac/Windows warnings? See the [first-time guide](docs/start.md), or open `index.html` for eight example builds with nothing installed.

## What you will see

**Where's my car?** A pilot loses a car, and Swarm Cam finds it. Every build in the film is the made-up example board.

https://github.com/user-attachments/assets/fa1611b8-f754-41f7-a2fc-9d2f27593094

One browser tab with your last 24 hours of builds: latest picture, who is working, and what needs you. The pictures here are the built-in example. Gemini, Grok, and the list of next steps appear only when a tool writes its own reports.

![Swarm Cam full board showing active agents, a Needs you prompt, and the newest project preview](media/hero.png)

## Features

| Picture wall | Needs you | On air only when you say so |
| --- | --- | --- |
| ![Picture wall showing the latest image from each build](media/wall.png) | ![Needs you bar pinning questions and stuck builds at the top](media/needs-you.png) | ![Stream desk private review before sending to the audience window](media/stream-desk.png) |
| Every build's latest picture in one grid. | Questions and stuck work stay up top. | Review one preview privately, then press **Show on air**. |

Switch views anytime in [Layout studio](docs/studio.md) (Focus, Project wall, Compare, Decisions, or By model).

## Tools it finds

**Automatic:** Claude Code and Codex, plus project pictures, on Mac, Windows, and Linux.

**Other tools:** They can report by hand. Download the ZIP, start Swarm Cam from that folder, and follow [Add another tool](docs/start.md#add-another-tool).

## Works with Bloodshot

[Bloodshot](https://github.com/anomalyco/bloodshot) turns code into pictures and films with real light. When Claude Code or Codex saves a Bloodshot render in its project folder while it works, Swarm Cam can find it. There is nothing to connect.

**[See the page we made with it](https://bizkutzngrvy.github.io/swarm-cam/bloodshot/)**, or [build both films yourself](bloodshot/README.md). Rendering was tested on Macs with Apple silicon only. Swarm Cam does not need Bloodshot, and Bloodshot's makers did not make or endorse this.

## Private and local

It only reads, and nothing leaves your computer: no account, cloud, or tracking. What you type to an agent is not shown. Session names and agents' questions are. It hides commands, code, and anything that looks like a password or key in them, but [it cannot catch everything](SECURITY.md#what-swarm-cam-shows). Keep the board off camera and use **Stream desk**, where nothing goes on air until you approve it.

Swarm Cam reads session files owned by other companies that can change without notice, and it cannot answer or stop an agent for you. Tested by automated checks on Mac, Windows and Linux.

<details>
<summary><strong>Common hitches</strong></summary>

- **Nothing shows up:** Check the status line at the top of the board. Swarm Cam shows sessions active in the last 24 hours. Start a turn in Claude Code or Codex, wait three seconds, or add `--check` after the start line for a plain-word report.
- **A wrong picture shows up:** Swarm Cam shows pictures an agent made while working. Ask the agent to save a new preview in the project folder and give it up to a minute. Never capture the main board on stream; use **Stream desk** so you approve every picture first.
- **The page says it stopped:** The Swarm Cam window was closed or your computer slept. Run the start line (or double-click the launcher) again, then refresh the tab.
- **Another app is using the same slot:** Swarm Cam moves to the next free local number by itself. To pick one yourself, add `--port 4848` after the start line.
- **Want to stop or remove it:** Press `Ctrl+C` in the Swarm Cam window (or close it). If your AI started it, there is no window: tell your AI "Stop Swarm Cam". Once it is stopped, nothing is left running. Full removal steps are in the [first-time guide](docs/start.md#stop-start-again-update-or-remove-it).

</details>

## Links

[First-time guide](docs/start.md) | [Working with projects](docs/guide.md) | [Layout studio](docs/studio.md) | [For developers](docs/developers.md) | [Security](SECURITY.md) | [Changes](CHANGELOG.md) | [MIT License](LICENSE) | [Notice and brand marks](NOTICE.md)
