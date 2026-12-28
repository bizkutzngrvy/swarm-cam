# Source and usage

Swarm Cam is an independent project. All bundled examples and screenshots use fictional builds and original assets. No creator recordings, streams, or endorsements are included.

## License

The [MIT License](LICENSE) covers this repository's code, documentation, original sample artwork, fonts, and other original assets, including the copyright in the bee and wordmark artwork. You may use, modify, fork, and share the repository, in whole or in part, including commercially, as long as you keep the copyright and permission notices. Identified third-party material keeps its own terms and notices.

### Brand marks

Swarm Cam and the bee are project brand marks. You may reproduce them in copies and forks and use them to identify or credit the original project. Use your own name and logo when presenting a modified version as your product. The license grants no permission to imply official status, affiliation, sponsorship, or endorsement.

## Sample material

Project names, work reports, decisions, and model assignments in the example board are fictional. Tool and model names in the sample identify example labels only and imply no endorsement or partnership.

The sample pictures for the eight fictional projects were made with an AI image generator (OpenAI ImageGen), with local effects added for the four short motion loops (Breakwater, Cloud Climb, The Lantern Keepers, and Ember Drift). These previews show what an agent build might produce; they are not recordings of playable games. The older Blender scripts in [tools/render](tools/render) generate separate test scenes. Breakwater files keep the `iron-meridian` filenames for bundled compatibility checks, and `check-clip.mp4` is a separate color-bar test fixture. Platform badges use plain text initials with no third-party logos.

Optional render scripts overwrite intermediate outputs; inspect them before running and use a scratch folder. See [MANIFEST.sha256](MANIFEST.sha256) for packaged files. Third-party tools and references, including Node.js, browsers, AI tools, Python, Git, FFmpeg, Blender, Playwright, and projects linked from `package/packs/video/OTHER-WORK.md`, remain subject to their own terms and notices.

## The film

"Where's my car?", the film linked from the README, is hosted by GitHub and is not part of this repository. It shows the fictional example board. Its pilot, scenery, and car pictures were made with an AI image generator, and its music with ElevenLabs. The MIT License does not cover the film or its music.

## The Bloodshot films

The hall in [bloodshot](bloodshot) and the film "Departures" were rendered from the code in that folder with [Bloodshot](https://github.com/anomalyco/bloodshot) at commit a6574e5 (189 commits after 0.1.1), copyright 2026 Anomaly, MIT License. Bloodshot is downloaded by the build script and is not included here. The project makes no claim of endorsement or partnership. The `bloodshot-*` files in `package/sample/pictures` are those renders and the pictures they use: the fictional sample pictures described above, Swarm Cam's own screens, lettering set in Handheld, and a plaster texture made by `bloodshot/wall.py`. The sound in "Departures" is made by the film's code.

## Type and lettering

The [type drawings](tools/type/build.py) and Handheld lettering in `brand/` were created for Swarm Cam and ship with the project under the MIT License. No third-party font files or game logos are included. FontTools, Brotli, and Skia PathOps are optional build tools. See [Type and wordmarks](docs/type.md) for coverage and rebuild instructions.
