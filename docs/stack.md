# Connect your build pipeline

Swarm Cam auto-detects Claude Code and Codex sessions on its own. If you also run local build scripts, test runners, or render jobs, you can put their status, previews, and questions right beside your live agents on the same board.

The [local hook](../tools/hook.py) accepts one JSON event on standard input and updates one thread in `package/board/`. It uses Python 3.9 or newer and the Python standard library. The Swarm Cam viewer and live server run without Python.

## Try it in a working copy

Use an unzipped folder outside any Git checkout you plan to publish. Ask your AI to try an event for you:

> Add my Unreal Engine game Breakwater to Swarm Cam. Under Ranked play, track a thread called Four player test. My build runner finished the test. Show that it passed and ask if I want a second run at 128 ticks. It runs without a model.

Open Swarm Cam in live mode or open [My reports](../package/overview.html). Look for **Breakwater** under **Needs me**. Your build runner is the platform and the model is unreported. A live agent in Claude Code or Codex can work on the same project without overwriting the build test result.

## Send an event

Give one trusted local process access to your working folder and pass this JSON event to `tools/hook.py` on standard input:

```json
{
  "id": "ranked-four-player",
  "project": "Breakwater",
  "project_type": "Game",
  "stack": "Unreal Engine",
  "feature": "Ranked play",
  "thread": "Four player test",
  "platform": "Build runner",
  "model": null,
  "state": "asks",
  "progress": "Four players passed at 64 ticks",
  "question": "Run again at 128 ticks?"
}
```

From Python:

```python
import json
from pathlib import Path
import subprocess
import sys


def send_result(workspace: Path, event: dict):
    hook = workspace / "tools" / "hook.py"
    subprocess.run([sys.executable, "-I", str(hook)],
                   input=json.dumps(event), text=True, check=True, timeout=30)
```

Any language can do the same: start the hook, write JSON to standard input, and check the exit code. To test by hand, save `event.json` and run this from the top of your working folder (success prints nothing):

```sh
python3 -I tools/hook.py < event.json
```

Send a complete event each time. The hook keeps nothing from the previous update, so leaving out a preview clears it from that thread. To close a question, send the same `id` with `state` set to `done`, put the result in `progress`, and omit `question`. Swarm Cam picks up the update on its next three-second refresh. Keep run numbers out of `id` so updates stay on one thread.

| Event field | Meaning |
| --- | --- |
| `id` | Stable ID unique to the board. Use 1 to 58 lowercase letters, digits, or dashes, starting with a letter or digit. |
| `project`, `project_type`, `stack` | Group by exact project name. Type and stack describe the project and its tools. |
| `feature`, `thread` | Part of the project and the specific job. `thread` maps to `title` on the board. |
| `platform`, `model` | Tool reporting the result and model used (`platform` maps to `tool`). Omit unknown values. |
| `state`, `progress`, `question` | Use `working`, `asks`, `stuck`, `done`, or `unknown`. Include `question` only for `asks`. A `stuck` task should state why in `progress`. |
| `preview`, `preview_label` | Optional filename and caption. Copy an approved image or silent clip into [board/pictures](../package/board/pictures/) first. Use a fresh simple name like `run-104.png` or `pass-27.webm` for each new render. |

Only `id`, `project`, `thread`, and `state` are required. The hook validates types, lengths, state, and local preview names, stamps UTC time, and writes a complete local report. On error, it exits nonzero, prints why, and leaves the last good report in place. Maximum input size is 64 KiB.

| Field | Maximum characters |
| --- | --- |
| `project_type` | 48 |
| `project`, `stack`, `platform`, `model` | 80 |
| `feature`, `preview_label` | 120 |
| `thread` | 160 |
| `progress` | 200 |
| `question` | 300 |

## Wrap a build step

This helper runs one command and updates its thread without letting a board problem change your build exit code:

```python
import shutil


def run_step(workspace: Path, event: dict, command: list, shot: Path, run: str) -> int:
    def show(state, progress, picture=None):
        update = {**event, "state": state, "progress": progress}
        try:
            if picture and picture.is_file():
                update["preview"] = f"{event['id']}-{run}{picture.suffix.lower()}"
                shutil.copyfile(picture, workspace / "package/board/pictures" / update["preview"])
            send_result(workspace, update)
        except (OSError, subprocess.SubprocessError):
            print("Board not updated. The build result stands.", file=sys.stderr)

    show("working", f"Run {run} started")
    state, progress = "stuck", f"Run {run} stopped before it finished"
    try:
        code = subprocess.run(command).returncode
        state, progress = "done" if code == 0 else "stuck", f"Run {run} exited with code {code}"
        return code
    finally:
        show(state, progress, shot)
```

Example call where `bake.py` writes a preview image per run:

```python
run = "104"
event = {"id": "spillway-bake", "project": "Breakwater", "project_type": "Game",
         "stack": "Unreal Engine", "feature": "Level lighting",
         "thread": "Spillway light bake", "platform": "Build runner"}
shot = Path(f"out/spillway-{run}.png")
sys.exit(run_step(Path("swarmcam"), event, [sys.executable, "bake.py", run], shot, run))
```

- **Run number:** Use letters, digits, and dashes. Pick a new number on retries so each picture keeps a fresh filename.
- **Picture:** Save a distinct file per run instead of reusing `latest.png`. Only wire in pictures you are comfortable showing on the board.
- **Status:** Nonzero exits become `stuck` and show up under **Needs me**. If a process is killed outright, its thread stays `working` and turns stale after five minutes.

## Adapt what you need

- **Parallel jobs:** Give each job its own `id`. On Mac and Linux, hook calls serialize file writes so parallel jobs can share a folder on local disk. On Windows, run hook calls one at a time. Avoid editing `agents.js` from an AI agent at the exact same time a build hook writes.
- **Retire a thread:** The manual board reads up to 100 registered files. Stop the job, then remove its filename from [agents.js](../package/board/agents.js).
- **Stream safety:** A manual report or hook event never puts anything on air. Use [Stream desk](guide.md#stream-one-preview) to review and release any preview for viewers. Keep logs, credentials, and home paths out of events.
