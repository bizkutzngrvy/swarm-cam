# For developers

Swarm Cam is a zero-dependency Node 20+ local server and a set of plain browser pages. Start here if you want to understand how it works, hook up a build pipeline, customize the interface, or contribute.

## Core documentation

- [How data reaches the board](architecture.md): live server contract (`/live/feed.json`), auto-detect readers, manual board isolation, and Stream desk messaging.
- [Connect your build pipeline](stack.md): send local JSON events from build scripts or render jobs with `tools/hook.py`.
- [Custom interface builder](../package/START.md) and [reader contract](../package/CONTRACT.md): build a separate view while keeping the isolated reader.
- [Type and wordmarks](type.md): Handheld font outlines and how to rebuild `type.css`.
- [Verify a build](release.md): unit tests, live engine tests, browser suites, manifest verification, and reproducible ZIP packing.
- [Contribute](../CONTRIBUTING.md): Git hooks, scrub denylist, commit format, and pull request checks.
- [Security](https://github.com/bizkutzngrvy/swarm-cam/blob/main/SECURITY.md): read-only boundaries, loopback protections, and private vulnerability reporting.
