# 05 The live board: your real agents on the screen

Build this only if the person asks for it. Until then the board is empty: the pop-out says so, and the overlay stays blank. The sample shows only with `?sample=1`.

## How it works

The board is the folder `board/` inside the command center. Each agent keeps one small file there about its own work, and adds its file name once to `board/agents.js`. The pages read those files every few seconds, through the reader in `reader/`, which keeps board files from running inside the pages. The pages never write to the board. The agents do, and only after the person switches that on for them.

An agent that writes the board can put wrong or private words on it. The pop-out shows them to the person. The overlay never shows board words, only the on-air names the person typed.

A board file is a small program. It runs only in the reader's hidden frame, but there it can do what a script may do. So only the person's own agents write to the board. Tell the person: never let anyone else, a website or an unknown program put files in `board/`.

It is made for any AI tool that can write a file. Agents in different tools report the same fields, so one board shows them side by side: the project, the state, the tool, what they change now (`areas`), what comes next (`next`), their helpers and their question. It has not been tried with real agent tools yet. The page code reads no tool settings, opens no chat history and sends nothing.

## Steps

1. **Explain it to the person first,** in three lines: what the agents will write (their project, state, what the person asked for, what they do, their question, a picture name, their AI tool and model, the names of the files and folders they change now (never their contents), what they do next, and their helpers), where (this `board/` folder, nowhere else), and that they can stop it any time by taking the instruction out again.
2. **Write a test file yourself.** Make `board/example-test.js` with one thread (project "Board test", state `working`, `seen_at` now, title "Example, made by your AI"). Add `"example-test.js"` to `board/agents.js`. Keep it until the checks at the end of this prompt are done.
3. **Give the agents the skill.** The instructions for agents are in `skills/report-to-the-board/SKILL.md`. Copy `skills/report-to-the-board/` into the build folder, as `skills/report-to-the-board/`, and in that copy fill in the full path of this `board/` folder where it says `BOARD_FOLDER`. Then offer the person one of these, and do it only after a yes:
   - if their tool loads skills from a folder, copy the skill folder there;
   - otherwise, add the skill's text to the instructions file their tool reads for that project (for example an `AGENTS.md` or `CLAUDE.md` in the project);
   - or let them paste it into the chat at the start of a session.
   Show the exact text and the exact place before you change anything.
4. **One file per agent.** A lead agent and each helper that reports gets its own file, named after the project and its job, for example `lava-run-lead.js`. Two agents never write the same file.
5. **Pictures.** If an agent makes a picture, it may copy it into `board/pictures/` and name it in `makes`. The pop-out shows it. The overlay never picks up a board picture by itself. A picture goes on air only when the person names its file in `onair.js`. Tell them to put a copy in `pictures/`, the folder agents do not write to, and name that, because an agent can replace a file in `board/pictures/` later.

## What the agents may write, and what not

They write facts about their own work only. No keys, passwords, tokens, personal data or file contents. Keep `said` and `doing` short. The board is a folder on this computer. The page code does not send it anywhere, but a synced or shared folder would. Do not keep the board in a shared folder: someone else could put a file there, and a board file is a small program. The person may also show the pop-out on screen by mistake, so short and plain is safer.

## Going on air with the live board

Nothing goes on air until the person adds a project to `onair.js`. Help them write the entries: the board's project name, the name viewers should see, and a picture they chose, or `null`.

## Check this step

1. With the test file in place, `popout.html` (without `?sample=1`) shows Board test as Working, with its age.
2. Set its `seen_at` 30 minutes back: within a few seconds it turns stale by itself.
3. Write a typing error into the test file: the pop-out names the file as a problem and keeps showing its last good report. Fix the file again.
4. `overlay.html` stays blank while `onair.js` releases nothing.
5. Add Board test to `onair.js` with the name "Test on air": the overlay shows "Test on air" and Working, and nothing else from the test file. Then take the entry out again: the overlay is blank at the next reading.
6. Take `example-test.js` out of `agents.js` and tell the person. Then run `popout.html?check=1` and `overlay.html?check=1` once more.
