<!-- Title: type(scope): summary, 72 characters at most, no final period. See CONTRIBUTING.md. -->

Closes #

<!-- No issue? Delete the line above and say why under Summary. -->

## Summary

<!-- What changes and why, in a few lines. -->

## Evidence

<!-- Commands run and their result, or before and after with fictional data. Name the commit they ran on.
     List skipped tests, and say what you did not test. -->

## Risk

<!-- What this touches, and how to undo it. Say so if it changes auto-detect, local server boundaries, the report format, network use, or Stream desk. -->

## Checks

<!-- Leave a box empty if you could not run it, and explain under Evidence. -->

- [ ] `MANIFEST.sha256` was regenerated after the last edit or rebase, lists the intended files only, and `python3 -I tools/release.py verify` passes
- [ ] Python unit tests and live engine tests (`node --test tests/live/`) pass, with any skipped tests named under Evidence
- [ ] The browser suites for the files I changed pass, or no page, reader, report, or preview changed

## Privacy

- [ ] `python3 scrub/scrub.py` passes and the hooks ran on every commit
- [ ] I looked at each added picture, clip, and screenshot, here and in the files. They show fictional data only
