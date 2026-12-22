# Layout studio

Start Swarm Cam (see the [first-time guide](start.md)) or open `index.html` directly, then select **Layout studio**. On a narrow screen, find it under **Set up with AI**. Use **Example** to try views with the fictional builds, or switch to your live board or **My projects** for your own work. The studio checks for changes every three seconds while open.

## Try a layout

Pick a thumbnail or use the previous and next buttons. On a phone, swipe the thumbnail row. When a thumbnail has focus, use the left and right arrow keys. Choose **Open board** to hide the controls. Choose **Edit layout** or press Escape to bring them back.

| View | Try it | Importable preset |
| --- | --- | --- |
| Focus | Switch projects using the strip. In the example, Gemini in Gemini CLI made the dam preview while GPT in Codex asks about the server tick rate in another thread. | [Night shift](../package/layouts/focus.json) |
| Project wall | Pick two, three, or four columns. Narrow screens fit fewer columns. Open a picture to inspect its thread. | [Mission control](../package/layouts/wall.json) |
| Compare | Pick two different files. To compare takes of one feature, keep both with distinct labels. A clip and its poster can show the same scene. | [Review desk](../package/layouts/compare.json) |
| Decisions | Click a question to inspect the task. Answer in the original tool. The adjacent image may come from another thread, so check its caption. | [Decision inbox](../package/layouts/queue.json) |
| By model | Each column holds one model's threads. Choose **By platform** to group by AI tool instead. | [Model bench](../package/layouts/lanes.json) |

## Keep or share your design

Set a name, [typeface](type.md), and accent. Switch off fields to make more room for previews. **Save layout** remembers a design for this page and source in this browser when local storage is available. Export before renaming a folder, switching browsers, or [moving manual reports to a new copy](guide.md#move-manual-reports-to-a-new-version). **Reset** previews defaults; save again to keep the reset. A link carrying layout settings opens that choice even when a different one was saved.

Choose **Export layout** and check the board name before sharing. The exported file contains only the name and layout settings, never reports or pictures. **Import layout** previews it; select **Save layout** to keep it. Importing a layout never starts a stream. Hiding fields is a visual choice; only the [Stream desk audience window](guide.md#stream-one-preview) is meant for public capture.

## Ask your AI

> Make a board called Night shift with two columns. Show the platform and model, hide thread details, and use the rounded Handheld typeface. Keep my reports and stream selection unchanged.

Give your AI the folder, then open the link it returns. To make that design your default in Layout studio, choose **Edit layout**, then **Save layout**.

Board links accept the settings below except `version`, plus `board=1` to open without the editor and `sample` to use the example builds. Encode the name for a URL and keep the link local if the name is private. A link does not write to browser storage, and invalid settings are ignored together. Exported layout files use JSON up to 8192 bytes.

| Field | Values |
| --- | --- |
| `version` | `1` |
| `name` | 1 to 48 characters, including spaces |
| `view` | `focus`, `wall`, `compare`, `queue`, `lanes` |
| `group` | `model`, `tool` |
| `columns` | `"2"`, `"3"`, or `"4"` |
| `face` | `Handheld`, `Circuit`, `Signal`, `Panel`, `Index` |
| `accent` | `lime`, `sky`, `gold`, `paper` |
| `credits`, `features`, `asks` | `true` or `false` |

For a build pipeline, see [Connect your build pipeline](stack.md). To build a separate interface, keep the reader contract and see [package/START.md](../package/START.md).
