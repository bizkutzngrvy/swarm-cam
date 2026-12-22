# Project language

Swarm Cam lives in the command-center repository. This glossary includes earlier design proposals. See the [current architecture](docs/architecture.md) for the capabilities of the bundled viewer.

| Term | Meaning |
| --- | --- |
| Project | The work a person groups under one purpose across one or more source tools. |
| Workspace | The specifically scoped place a tool uses to hold or run work. |
| Tool | An app, terminal program, or provider that reports or produces work. |
| Host | The environment that runs a package and provides its feed and local handoffs. |
| Adapter | A translator from a source tool's supported observations to the feed's domain. |
| Adapter grant | Permission for one producer to observe specified workspace data and capabilities, within a scope that can expire or be revoked. |
| Capability | A kind of information or handoff an adapter can establish for its configured source. |
| Thread | One ongoing conversation or tracked task in a source tool. |
| Lead thread | The thread chosen as the primary place to coordinate a project. |
| Branch | A source-reported line of work derived from another thread or checkpoint. |
| Helper | A distinct agent whose source reports it working under a lead or parent. |
| Order | The person's instruction for a unit of work, in their own words if available. |
| Run | A recorded attempt by a source tool to carry out an order. |
| Event | A dated, uniquely identified observation from one source. |
| Private event | An event carrying information reserved for an authorized workspace reader. |
| Public event | A publication-approved observation whose fields are limited to the separate public feed. |
| Feed | A normalized snapshot of currently available project observations for one audience. |
| Request | A pending question or permission decision whose source requires a person's input. |
| Resolution | Source evidence that the specific pending request was answered, cancelled, or otherwise cleared. |
| Handoff | A deliberate jump to the source tool or thread, where the person takes the action. |
| Result | One observable output connected to a thread, such as a picture, sound, video, site or 3D result. |
| Build stage | One step in the beginner path from first try to original work. |
| Capture | A timestamped image, clip, or approved output stream for a result. |
| Checkpoint | A recorded point from which a person later reviews a project's progress. |
| Journal | A chronological record of project observations and the person's saved decisions. |
| Place | One of five board slots for a pinned chat. |
| Drawer | Saved chats that currently occupy no board slot. |
| Unknown | A value the available source has not established. |
| Stale | The last known observation is older than the source's freshness allowance. |
| Working | The source reports work in progress. |
| Stuck | The source establishes that progress is blocked or repeatedly failing. |
| Broken | An observed failure of the work or its output. |
| Stopped | The source reports that work ended before completion. |
| Done | The source reports completion. Human review of the result is a separate event. |
| Piece | A reusable display of one job that receives a scoped feed and reports the user's intent to its host. |
| Coach | A piece that shows a moment in the work, gives one sentence of guidance, and links to a source. |
| Project window | A private view of a source tool or approved result attached to a project tab. |
| Preset | A saved selection and arrangement of eligible pieces. |
| Plan | A subscription's known terms for one billing period, including any measured limits. |
| Charge | A billed amount linked to a receipt or a confirmed plan charge. |
| Estimate | A calculation from measured or stated quantities and an identified price list. |
| Usage | A measured quantity such as tokens, credits, minutes, or requests. |
| Headroom | Available room under a measured limit within its period. |
| Scenario | A stated what-if calculation or experiment to compare two ways of performing the same order. |
| Paired comparison | Two recorded results for the same order, with stated criteria and a human assessment when available. |
| Released amount | A billed amount or labeled estimate explicitly approved for on-air display in a selected period and currency. |
| Desk | The private operator window. One desk controls a broadcast session at a time. |
| Change release | Approval for one change and its selected audience-facing details. |
| Public feed | A snapshot limited to information the operator chose to make eligible for broadcast. |
| Slate | A safe public screen shown before arming or when permitted output cannot continue. |
| Arm | Explicit operator permission to open the broadcast output for the current approved selection. |
| Sample | Invented data, actions and original assets used to demonstrate behavior offline. |
