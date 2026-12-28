# How we measured

Every time and test result quoted on the page and in the [guide](README.md) comes from this list. We ran everything on December 27 and 28, 2026, on one Mac: Apple M3 Pro, 36 GB, macOS 27.3. Other work was running on it the whole time, so a quiet Mac may be faster.

Bloodshot was at commit `a6574e5c3ec24bcf8d8feb0b96de4a161fd93fd7`, which `git describe` calls `v0.1.1-189-ga6574e5`. These are our own notes, typed in by hand. You can run the commands yourself.

## Setup and builds

| What we ran | Result | Time |
| --- | --- | --- |
| Bloodshot's `setup`, first time on this Mac | Checksums matched | 2 min 16 s |
| `film.sh setup` in an empty copy of this repository | Ready | 30 s |
| `film.sh build frontpage`, first build in that copy | CLEAN, 900 frames, 0 findings | 4 min 12 s |
| `film.sh build departures`, next build in that copy | CLEAN, 1,800 frames, 0 findings | 1 min 9 s |
| Builds after an edit, while making Departures | CLEAN on the last one | 7 s to almost 3 min |

## Renders

| What we rendered | Time |
| --- | --- |
| One 1920 x 914 picture of the hall, start to finish | 17 s |
| Wide arrival clip, 312 frames at 1920 x 914 | 428 s, about 1.4 s a frame |
| Departures, 1,800 frames | 4,233 s (71 min) |

We rendered the first 432 frames of Departures again after two fixes, which took another 902 s.

## The clean copy makes the same pictures

We rendered frame 330 of the hall and frame 900 of Departures from the empty copy and held them beside the files on the page.

- **Hall:** at 1512 x 720, the mean difference was 2.65 on a scale of 0 to 255. 0.37 percent of pixels differed by more than 40.
- **Departures:** of 36 neighbouring frames in the published film, frame 900 was the closest match. The mean difference was 3.16.

They are not identical byte for byte. The page's files are compressed, and we rendered the two at different sizes.

## Bloodshot's own tests

Bloodshot's `check` ran for 37 minutes. 2,486 of 2,488 tests passed. The other two both blend neighbouring frames, which these films do not use:

- `2x resolves linear RGBA after raw trace or merge and OIDN` reached its 10-minute limit.
- `both merge radii reduce raw and prefiltered OIDN error` waited on the graphics chip for almost 9 minutes, and we stopped it.

We do not know if that is a fault or only a busy Mac.

Bloodshot's sound check marks five sudden changes in quiet high sound in Departures. The first version had seven.

## Swarm Cam

- **Main board:** we ran the real app on a made-up Claude Code session. It found the Bloodshot pictures and a clip by itself, and the clip played.
- **Stream desk:** one picture and three clips (Dawn, the arrival and Departures) all went on air.
- **Automatic test:** `node --test tests/live/bloodshot.test.mjs`
