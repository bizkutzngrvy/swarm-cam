# Moderate package specification

Design proposal. For the current viewer, see [the project guide](../guide.md). This package depends on [Foundation](foundation.md).

## Who and problem

Pick up a project and see what changed, what is running now, and why you kept one idea instead of another. If you use one AI plan for several projects, see which work uses up its limits and decide what you can leave for later.

Combine the short Previously recap with a project journal that includes active threads. Put In Your Words search inside that journal. Keep the Five Places board as an optional organizing view and add a focus window for one project. Use a fictional family recipe site with real offline sample interactions. Start with imported sample recipes, cleanup and a formatted searchable site. Then show an alternate serving size and an ingredient substitution as reviewable variants. For one recipe, show two branch attempts side by side from the same starting point. The person keeps one in the journal and can revisit both results. Finish with a small local sample in which invited contributors can propose an idea, review a variant, and see what changed. Include a home project with its own journal, active threads, results and focus view. Open that project directly from the board. Community contributions in the sample are fixtures.

## Pieces and user stories

| Piece | What it lets the builder do |
| --- | --- |
| Project journal | Reopen each project at its saved checkpoint. See the purpose, decisions, branches, and approved pictures before and after an observed change. Switch between same-stage variants in either direction. The picture, evidence and source link follow the selected variant. Place the active thread beside its result and show the available helper/model/job evidence on one press. |
| Search in your words | Find known chats by approved own words, project name, or permitted source metadata. Always show the project name next to the matching excerpt. Keep the pending question visible at every width and with any filter, including zero results. Say "Nothing found. Try another word." for an empty result. |
| Five Places | Pin and reorder up to five threads. Keep other threads in a searchable drawer and surface its confirmed requests. Cards show measured tokens with the tool, scope and period when known. Select a project to open its own journal and focus window. Moving a card changes only the board. |
| Focus window | Follow one project's active threads, elapsed time and measured minutes, tokens or requests. Show the matching plan's short-window and weekly headroom, when each resets, and which tasks used it. Use a fictional $100 plan in the sample and identify projects using a different tool. Let the person toggle "Can wait" locally and compare a sourced estimate to headroom. Keep the fixed charge separate. |

## Data and safety

Read approved thread, helper, model, question, and result events. For journal and search, ingest only explicitly granted local excerpts or notes and documented branch lineage from a supported source or an authorized workspace history import. Leave gaps visible where a chat, branch, result or cloud-only source is unavailable. Checkpoints are recorded locally by the person, with no earlier history fabricated. Unmeasured use, reset time and estimates are unknown. Show measured token counts on board cards and in focus detail when the source provides them. Bind usage and estimates to the correct tool, plan, scope, period and unit. Projects using a different tool show that tool and get no allocation from the selected plan. Calculate remaining percentages from the reported used percentages. A fixed plan price is separate from usage and overages. Show unallocated usage where the evidence cannot tie it to a task. Future demand is either a sourced estimate or unknown. Marking work as able to wait changes only a local note. Generate summary text from known local observations or explicit user notes. Keep private text, output captures and queue history out of external services and public views.

The package never reads ungranted chat history, pushes a branch, publishes a site, invites people, submits reviews, or spends. Handoffs open the source thread by verified ID when supported. Local pins, checkpoints, and notes have retention and purge controls under Foundation. Search suggestions support arrow keys and Escape. Modal focus stays inside and returns to the opener. Size the stage rail, notice and dialogs so long names and many stages leave labels and actions usable.

## Acceptance

1. Open the recipe sample offline. Search by ingredient after import, inspect the previous checkpoint and the two branch attempts, and trace a contributed revision to its thread and helper. Keep one branch outcome in the journal and verify both attempts remain visible and the source stays untouched. Toggle a same-stage variant twice and check the evidence and source target each time. Withhold the parent record and see unknown lineage.
2. With the recipe question pending, search for an unmatched term and verify that the request stays visible. Check that the Choir calendar example always includes the project name. Pin five chats, leave a sixth in the drawer, and see a confirmed request for it. Reorder and reopen without touching source tools.
3. Open the fictional $100 plan and see tasks driving usage, elapsed time, remaining units, and one task the person marks as able to wait. Inspect the assumptions of any future demand estimate. Remove the plan limit and see measured usage with unknown headroom and no available-capacity claim. Switch to a project using another tool and verify that its spend and token counts do not change the shown plan. Switch to an offline source to see stale age. Purge stored excerpts and confirm search and the journal discard them while unrelated granted projects stay available.
4. Open the home project from the board and follow its own stages and current threads. Exercise empty threads, missing pictures, a null plan, a 90-character title and a 25-stage journal. Keep the request and controls reachable at phone width.

Out of scope are running the work from the board, cloud sync, hosted community accounts, Git writes, automatic summaries sent to a model, or subscription management.
