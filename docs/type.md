# Type and wordmarks

Handheld is the Swarm Cam typeface. The [custom wordmark](../brand/handheld.svg) stays in the header. The overview, workspace and studio use Handheld for headings, controls and body copy.

The **Typeface** control in Layout studio also offers four alternatives for the board. Saving or exporting a layout remembers your choice.

| Face | Use |
| --- | --- |
| Handheld | The default, with rounded strokes and wide counters |
| Circuit | Angular lettering and cut corners |
| Signal | A two-storey a and open curves |
| Panel | Wide letters for a distant display |
| Index | Dense model columns with a slashed zero |

Each family has Regular and Bold. Coverage is the 95 printable ASCII characters, including space. The browser supplies fallback glyphs for additional languages, symbols and emoji. Handheld also includes the complete Swarm Cam lettering as a discretionary ligature for display settings. It is off in running text so names wrap normally. Use the SVG for consistent logo reproduction across applications.

## Rebuild the web fonts

The [outlines](../tools/type/build.py) are the source. In an isolated Python environment with fonttools 4.69.1, skia-pathops 0.9.2 and brotli, run this from the root. Use an empty output folder.

    python3 -I tools/type/build.py ../font-build

Compare the generated type.css with [the bundled sheet](../type.css). It contains the ten WOFF2 faces as data URLs. The TrueType and WOFF2 files are also written separately for inspection. The app needs no font installation. Check narrow navigation, long names and counters at both weights before replacing the sheet.
