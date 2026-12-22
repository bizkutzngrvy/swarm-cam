---
name: make-the-shots
description: For an AI agent generating or animating the shots of a film. Make shots in small batches, judge each one against the shot list, the frames and the cast, keep a log, and remake only what fails. Use after style frames and the cast sheet.
---

# Make the shots

This skill is for the agent. The person decides what is good. Small batches, judged one by one, so a bad idea costs one shot and not twenty.

## Do

1. Say how many shots you will make, in how many takes, and the cost or time if you know it. Wait for a yes.
2. Make the key shots first, in a batch of at most five.
3. For each take, check: does it match its line in the shot list, its picked frame and the cast sheet? Is the motion clean? Is anything broken (hands, text, faces, objects that melt)?
4. Keep the best take, write why in the log, and move the rest to a rejects folder.
5. Then the other shots, batch by batch.

## Gate

Do not go on until:
- Every kept take passed the check.
- The log has one line per take: shot, take, kept or not, why.
- The person said yes to the key shots.

## Show the person and ask

- The key shots in order, with the rejects one click away.
- On the board: `asks` with "Key shots: keep, or remake any?"
- A new yes when the count or cost grows past what was agreed.

## Review loop

- Remake only what failed, and say what you changed. Three failed takes in a row: stop and change the plan, not the luck.
- Watch the kept shots in order with the sound off. If one jumps out, it goes back.

## Leave behind

- `film/takes/` with kept and rejected takes, and `film/log.md`.

## Never

- Run a large or paid batch without a yes.
- Throw away rejects; move them aside.
- Fix a broken shot by hiding it in the cut.
