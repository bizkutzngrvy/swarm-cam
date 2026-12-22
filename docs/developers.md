# For developers

Swarm Cam is a zero-dependency Node 20+ local server and a set of plain browser pages. Start here if you want to understand how it works, hook up a build pipeline, customize the interface, or contribute.

## Core documentation

- [How data reaches the board](architecture.md): live server contract (`/live/feed.json`), auto-detect readers, manual board isolation, and Stream desk messaging.
- [Connect your build pipeline](stack.md): send local JSON events from build scripts or render jobs with `tools/hook.py`.
- [Custom interface builder](../package/START.md) and [reader contract](../package/CONTRACT.md): build a separate view while keeping the isolated reader.
- [Type and wordmarks](type.md): Handheld font outlines and how to rebuild `type.css`.
- [Verify a build](release.md): unit tests, live engine tests, browser suites, manifest verification, and reproducible ZIP packing.
- [Contribute](../CONTRIBUTING.md): Git hooks, scrub denylist, commit format, and pull request checks.
- [Security](../SECURITY.md): read-only boundaries, loopback protections, and private vulnerability reporting.

## Early design proposals

These documents are early design explorations kept for reference. They describe ideas beyond version 0.1.0 and are not promises about the current release.

- [Feed and piece interface](feed.md)
- [Foundation specification](specs/foundation.md)
- [Beginner specification](specs/beginner.md)
- [Moderate specification](specs/moderate.md)
- [Advanced specification](specs/advanced.md)
- [Streamer specification](specs/streamer.md)
