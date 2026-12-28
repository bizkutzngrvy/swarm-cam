# Swarm Cam and Bloodshot

[Bloodshot](https://github.com/anomalyco/bloodshot) turns code into pictures and films with real light and lenses. This folder holds two complete Bloodshot films about Swarm Cam, the page that shows them, and one script that builds both.

**[Open the page](https://bizkutzngrvy.github.io/swarm-cam/bloodshot/)**

## What "works with Bloodshot" means

Bloodshot writes PNG pictures and MP4 clips. Swarm Cam already shows both. When a Claude Code or Codex session saves a render in its project folder while it works, Swarm Cam can find it. There is no plug-in and nothing to connect.

- Save renders in a folder such as `renders`, no more than a few folders deep. Swarm Cam skips folders named `target`, `tmp` and `cache`, and Bloodshot builds into `target`.
- A render that lands up to 15 minutes after the session's last step still counts. Each session keeps its newest eight. A picture can be up to 40 MB and a clip up to 150 MB.
- [A test](../tests/live/bloodshot.test.mjs) puts a real Bloodshot picture and a real Bloodshot clip through the board. The repository runs it on Mac, Windows and Linux. It does not run Bloodshot.
- **Stream desk** takes the pictures and clips too. We put a picture and three clips on air. It never sends sound.

## Build it

You need a Mac with Apple silicon and macOS 15 or newer, up-to-date Apple command line tools (`xcode-select --install`), Python 3.9 or newer, and [FFmpeg](https://ffmpeg.org). From the top of this repository:

```sh
bash bloodshot/film.sh setup
bash bloodshot/film.sh build frontpage
bash bloodshot/film.sh run frontpage --stills renders --at f330
```

`setup` downloads the exact Bloodshot code we used (commit `a6574e5`, 189 commits after release 0.1.1), then runs Bloodshot's own setup, which fetches its compiler and checks each download. That took us from 30 seconds to 2 min 16 s. The first `build` took 4 min 12 s. The last line writes `renders/f330.png`: the board with one build waiting for an answer.

Everything lands in `bloodshot/.engine`, which Git ignores. Delete that folder to remove it all.

## Render more

| To get | Add to `film.sh run frontpage` |
| --- | --- |
| A larger picture | `--size 2880x1372 --scale 1` |
| A clip of the board filling up | `--fps 30 --from 0ms --to 5200ms --no-audio --render renders/arrive.mp4` |
| Every option | `--help` |

Put these in front of the command to change the view:

| Setting | View |
| --- | --- |
| `SWARM_TALL=1` | The phone board, two builds wide. Use with `--size 1170x2532`. |
| `SWARM_NEAR=1` | Close to the question |
| `SWARM_SUN=1` | The sun moves from early to late |

For the release film, use `departures` instead of `frontpage`. All 1,800 frames took 71 minutes on our Mac.

## Put your own builds on the board

1. Run `build` once, then copy `bloodshot/.engine/assets/frontpage` to a new folder.
2. Edit `builds.txt` in that folder: eight lines, `NAME | JOB`, up to 20 characters on each side. Use capital letters, digits and `? ' - . /`.
3. Replace `pic_0.jpg` to `pic_7.jpg` with your pictures, 16:9. The seventh build is the one that stops to ask, and `answer.jpg` is its finished picture. Its question, `DAWN OR DUSK?`, is written in `frontpage.blood`; change it there and build again.
4. Replace `plate.png` (3400 x 140), which says the builds are made up.
5. Run `SWARM_ASSETS=/full/path/to/your/folder bash bloodshot/film.sh run frontpage --stills renders --at f330`.

New names and pictures alone do not need a new build.

## Files

| File | What it is |
| --- | --- |
| `frontpage.blood` | The hall on the page: the board, the bee, the sun and the walk to the question |
| `departures.blood` | The 30-second release film, picture and sound |
| `film.sh` | Sets up, builds and renders |
| `assets.py`, `pictures.txt`, `bee/` | The pictures each film uses, and the bee as readable numbers |
| `wall.py` | Makes the plaster on the back wall |
| `MEASURED.md` | Every time and test result we quote, and how we got it |
| `index.html`, `page.css`, `page.js`, `plain.css` | The page. It plays finished renders; it does not run Bloodshot. |

The pictures and clips are the `bloodshot-*` files in [`package/sample/pictures`](../package/sample/pictures).

## Limits

- We ran this only on Macs with Apple silicon. Bloodshot describes other systems in [its setup guide](https://github.com/anomalyco/bloodshot/blob/main/docs/setup.md).
- Bloodshot is young and changes fast. These films are written for commit `a6574e5` and may not build with another version.
- Of Bloodshot's own 2,488 checks, 2,486 passed on our Mac. Two, about blending neighbouring frames, did not finish.
- Bloodshot's sound check still marks five spots in Departures.

Times and test results are in [How we measured](MEASURED.md).

Bloodshot is a separate project, copyright 2026 Anomaly, under the [MIT License](https://github.com/anomalyco/bloodshot/blob/main/LICENSE). Its code is not copied here. Anomaly did not make or endorse these films.
