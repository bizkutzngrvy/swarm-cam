# Feed and piece interface

The [current viewer](architecture.md) uses local reports. This page describes the shared sample format and its optional package fields. [Foundation](specs/foundation.md) describes proposed controls for an installed application.

## Snapshot

Every package includes `sample.json` and the same data inlined for offline use. An adapter supplies a normalized snapshot of the same shape. The sample player applies `events` at the specified elapsed seconds. Installed adapters provide observed events independently of that player. ID references are scoped to their source and workspace. Older consumers ignore optional fields they do not recognize. Keep source-specific extensions in a namespaced `extensions` object.

```json
{
  "sample": true,
  "now": "9:41 PM",
  "lead": { "thread": "t1" },
  "threads": [
    {
      "id": "t1",
      "project": "Evening Workshop",
      "tool": "sample-tool",
      "title": "Lighting pass",
      "said": "Make the lamp fade on.",
      "state": "working",
      "since_min": 4,
      "seen_sec": 3,
      "model": null,
      "parent": null,
      "branch_of": null,
      "helpers": [
        { "id": "h1", "job": "Lamp test", "model": null, "state": "working", "doing": "Checking the fade", "since_min": 2 }
      ],
      "question": null,
      "makes": [
        { "id": "r1", "at_min": -12, "kind": "picture", "src": "lamp.png", "label": "Lamp test", "by": "h1", "order": "Make the lamp fade on.", "before": null }
      ],
      "spend": [
        { "tool": "sample-tool", "kind": "usage", "amount": null, "unit": "usd", "for": "r1", "planned": null }
      ]
    }
  ],
  "events": [{ "t": 3.2, "thread": "t1", "set": {} }]
}
```

| Field | Meaning |
| --- | --- |
| `sample` | `true` identifies a fictional demonstration. Show the Sample label. Sample camera, chat and recorded speech remain labeled and limited to the sample. |
| `now`, `since_min`, `seen_sec`, `makes[].at_min` | Sample clock, time in state, age of source observation, and a signed minute offset for a result. The live broker records observation times and tracks freshness separately. |
| `threads[].state` | `working`, `asks`, `done`, `stuck`, or `unknown`. An installed source may report finer states such as `stopped` or `broken`. Done means the source reported completion. |
| `threads[].parent`, `branch_of` | Source-supported links to the parent thread and branch origin. |
| `threads[].question` | A current request, for example `{ "text": "Choose a color", "options": ["Blue", "Green"], "since_min": 2 }`. Installed sources carry a stable request ID where available. Clear a confirmed request after the matching resolution or verified turn end. |
| `helpers[].state` | The reported helper state. `waiting` means the helper is waiting on the person. A missing helper report leaves the count unknown. |
| `makes[].kind` | `picture`, `sound`, `video`, `site`, `3d`, or `file`. `src` is a reference to an approved asset. Samples can use packaged asset names or registered drawing keys. Live pieces receive scoped handles. |
| `makes[].by`, `order`, `before` | Known helper, order and preceding result. Optional `helpers` lists multiple helpers for a result. When absent, use `by` if known. Optional `run` and `recipe` identify a run and sample renderer. Resolve the result ID within its thread. |
| `events[].t`, `thread`, `set` | When to apply a sample update, its target thread when applicable, and the patch fields. An empty list plays no updates. |

Use `null` for unknown values and state what is unavailable. Only use zero when established. Keep known empty lists distinct from unavailable observations. A missing or stale question alone cannot establish whether a person is needed. A missing picture leaves approved result details usable. Text-only detail actions make their destination clear.

## Pieces and host intents

```js
Pieces.register({
  id: "preview",
  title: "Preview",
  about: "Show the selected result.",
  size: "wide",
  mount(el, feed, opts) {
    return { update(nextFeed) {}, destroy() {} };
  }
});
```

Sizes are `wide`, `tall`, `small`, and `full`. Each piece draws only inside its mount and reads the scoped snapshot and options. Keep CSS inside the piece's `.p-<id>` scope. Use `textContent` for incoming text. `destroy` removes handlers, timers and other resources the piece owns. Keep network, host storage, filesystem, process and credential access in the authorized shell or broker.

A piece reports an intentional press with a bubbling event and local IDs. This event prepares a comparison note.

```js
el.dispatchEvent(new CustomEvent("piece", {
  detail: { do: "note", thread: "t1", value: { action: "compare", make: "r1", scenario: "standard-mode" } },
  bubbles: true
}));
```

The supported intents are `open`, `answer`, and `note`. The shell validates the intent, identifies the permitted destination and controls the handoff. Answer opens a supported source. Note can prepare a local comparison. No intent can run a prompt, submit a message, approve access or spend money. Label sample handoffs as demonstrations and keep reported state until the sample timeline or a matching source event changes it.

## Optional spending and comparison fields

| Field | Meaning |
| --- | --- |
| `spend[].kind`, `amount`, `unit` | Plan charge or usage record, amount, and unit such as USD, credits or percent of limit. A null amount is unknown. Keep unlike units and currencies separate. |
| `spend[].id`, `at`, `source`, `usage` | Stable charge ID, ISO observation time, record or price ID, and measured usage keyed by unit. Deduplicate charges by stable ID. |
| `spend[].basis`, `estimate`, `plan` | Basis `receipt`, `list`, `included`, or `unknown`, optional explicit estimate marker, and plan ID if known. An estimate has a separate total and a dated price source. Count each plan once in its period. Included usage adds no charge. |
| `spend[].planned`, `evidence`, `public` | Recorded planning status, supporting facts such as order time or mode, and a source marker for display consent. Planning status is unknown without evidence. The marker never arms a public release on its own. |
| `prices[]` | Entries such as `{id, tool, date, url, ...rates}`. Keep the currency, rates and assumptions with the estimate. |
| `plans[]` | Entries such as `{id, tool, period, ...limits}`. Match plan usage by tool, period and unit. |
| `comparisons[]` | Entries such as `{thread, make, scenario, source, ...inputs, other}`. `other` points to a second actual result for the same order. Compare estimated cost changes at matched quantities. Quality judgments use the recorded pair and a human assessment. |

## Optional project, journal and presentation fields

| Field | Meaning |
| --- | --- |
| `title` | A proposed audience-facing title. Use only separately approved labels in the public projection. |
| `projects[]` | Ordered tabs with `id`, `name`, and approved placeholder `src`. Optional `goal` is the recorded purpose, and `site` is a permitted local page reference. |
| `threads[].project` | Project ID or name. Match the ID first. Resolve by name only when unambiguous. |
| `threads[].app`, `via`, `fast` | Source program, host app and known fast mode. |
| `threads[].lines` | Private terminal lines. The public projection omits this field. |
| `makes[].views` | Additional approved views of a result as `{tool, src}` entries. `src` on the result is the primary asset. |
| `example` | Marks a thread, helper, result or spoken line as an example. |
| `lead.talk[]` | Sample spoken turns as `{t, who, text, audio, went:[{thread, why}]}`. The speaker is the operator or lead. A turn without `t` predates playback. Destination and reason remain private by default. |
| `vote` | Sample chat poll as `{thread, ask, choices:[{text, votes}]}`. Voting never starts an action. Omit the poll from public bytes when unapproved. |
| `plan` | Selected plan view as `{tool, name, price, price_read, source, window_pct, week_pct, resets}`. Percentages report used capacity. The UI can calculate remaining capacity from a reported percentage. Missing limits, use and reset times remain unknown. |
| `left`, `threads[].missed`, `threads[].can_wait` | Recorded departure, change after that departure, and a recorded reason a thread can wait. A missing deferral field makes no claim. |
| `makes[].stage`, `title`, `changed` | Journal position, stage label and recorded change. |
| `makes[].branch`, `kept`, `also` | Branch pair identifier such as `a` or `b`, recorded choice, and additional result for the same stage. `also: true` does not create a new stage. |
| `makes[].decision`, `led`, `led_to` | Recorded decision, consequence and related stage. |
| `makes[].tip`, `tip_source` | A next step and its reference. |
| `makes[].before_src`, `before_label` | Approved prior view and label when an earlier result ID is unavailable. If neither reference resolves, show the prior view as unavailable. |

The operator or lead supplies journal annotations unless the adapter can report them directly. Record their source. Opening a stage variant changes the picture, evidence and handoff target together.

## Viewer projection and sample embedding

Before mounting a public piece, the broker builds a separate, read-only allowlist for the active desk, selected project and exact release. Keep private text, terminal lines, local file locations, unapproved tool metadata, unapproved votes, credentials and hidden payloads out of the projection. Use audience-facing aliases and approved asset handles. Takeover needs confirmation. A revoked change cannot return automatically with its project. A heartbeat lapse or disarmed session clears output to the slate. In an embed with no standalone output, offer an isolated full-screen sample preview and describe how to reach the standalone copy.

The prototype sample wrapper exposes `Show.start` and a handle for opening a selected result or stopping playback. Supply a sized root and a package-relative asset base. The following example uses the synthetic snapshot above.

```js
const player = Show.start(element, feed, {
  base: "sample-assets/",
  pieces: ["big", "studio"],
  open: { thread: "t1", make: "r1" }
});
// Call player.open({ thread: "t1", make: "r1" }) to inspect the result.
// Call player.stop() to stop the sample player.
```
