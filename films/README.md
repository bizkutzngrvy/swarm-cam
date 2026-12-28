# Film source

The code for the hall on the [Swarm Cam page](https://bizkutzngrvy.github.io/swarm-cam/welcome/) and for the 30-second film "Departures". You do not need any of this to use Swarm Cam.

## Build it

You need a Mac with Apple silicon and macOS 15 or newer, up-to-date Apple command line tools (`xcode-select --install`), Python 3.9 or newer, and [FFmpeg](https://ffmpeg.org). From the top of this repository:

```sh
bash films/film.sh setup
bash films/film.sh build frontpage
bash films/film.sh run frontpage --stills renders --at f330
```

`setup` downloads the exact renderer code we used (Bloodshot, commit `a6574e5`), then runs its setup, which fetches its compiler and checks each download. The last line writes `renders/f330.png`: the board with one build waiting for an answer.

Everything the script downloads or builds lands in `films/.engine`, which Git ignores. Your renders go where you point them, here `renders`. Delete both folders to remove it all.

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

For the release film, use `departures` instead of `frontpage`. All 1,800 frames took 71 minutes on one Apple M3 Pro Mac.

## Put your own builds on the board

1. Run `build` once, then copy `films/.engine/assets/frontpage` to a new folder.
2. Edit `builds.txt` in that folder: eight lines, `NAME | JOB`, up to 20 characters on each side. Use capital letters, digits and `? ' - . /`.
3. Replace `pic_0.jpg` to `pic_7.jpg` with your pictures, 16:9. The seventh build is the one that stops to ask, and `answer.jpg` is its finished picture. Its question, `DAWN OR DUSK?`, is written in `frontpage.blood`; change it there and build again.
4. Run `SWARM_ASSETS=/full/path/to/your/folder bash films/film.sh run frontpage --stills renders --at f330`.

New names and pictures alone do not need a new build.

## Files

| File | What it is |
| --- | --- |
| `frontpage.blood` | The hall on the page: the board, the bee, the sun and the walk to the question |
| `departures.blood` | The 30-second release film, picture and sound |
| `film.sh` | Sets up, builds and renders |
| `assets.py`, `pictures.txt`, `bee/` | The pictures each film uses, and the bee as readable numbers |
| `wall.py` | Makes the plaster on the back wall |

The pictures and clips are the `hall-*` files in [`package/sample/pictures`](../package/sample/pictures).

## Limits

- Tested only on Macs with Apple silicon.
- The films are written for that exact commit and may not build with another version.

Credits are in [NOTICE.md](../NOTICE.md).
