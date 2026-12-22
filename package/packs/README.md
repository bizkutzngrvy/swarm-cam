# Skill packs

A skill pack is a set of skills for the AI agents that do one kind of build: games, a Roblox game, a film or video series, an agent system, 3D assets, a website. The command center shows what the agents do. The packs make them do it well.

Each skill names the actions the agent must take and the checks that make the build better before it moves on. It does not name one tool or one exact recipe. It works with any AI coding tool that can read a text file.

## The shape of every pack skill

| Part | What it holds |
| --- | --- |
| Do | The actions, in order. Verbs, not tool commands. |
| Gate | What must be true before the next step. The agent stops at a gate until it is true. |
| Show the person and ask | Where the agent shows the work and asks a short question. The person decides. |
| Review loop | How the agent judges its own result and makes it better, and when it stops. |
| Leave behind | The files each step leaves, so the next agent, or the next day, can go on. |
| Never | What the agent must not do. |

## Three rules in every pack

1. **The person decides what is good.** The agent offers, shows and asks. It never picks a taste question for the person.
2. **Show before you spend.** Anything that costs money, credits or a lot of time (renders, paid generation, uploads) waits for a yes for that exact step.
3. **Report to the board,** if the person uses the board. At a gate that needs the person, set `state` to `asks` with the question, as `../skills/report-to-the-board/SKILL.md` says. List the parts you change in `areas`, and your next steps in `next`, so the person sees two agents on one thing before it breaks.

## Install a pack

Offer it first. Do not install it without a yes.
- If the person's tool loads skills from a folder, copy the pack's `skills/` folders there.
- Otherwise, add the text of the skills they want to the instructions file their tool reads for that project.

## The packs

| Pack | State |
| --- | --- |
| `video/` | Full: 11 skills, from the promise to the final gate |
| `games/` | Outline |
| `roblox/` | Outline |
| `systems/` | Outline |
| `3d/` | Outline |
| `web/` | Outline |

Product names in the packs say only what a thing is for. No company named here made or backs this package.

An outline lists the planned skills and their gates. It is not ready to install.
