"""Writes package/sample/feed.json, the same data as feed.js (CC.feed(...)) and sample/onair.js. All of it is invented.

Eight projects of the kind people make with AI coding tools, each run by several tools side by side.
Tool names are plain text. They say nothing about who made this package.

python3 tools/make_sample.py package
"""
import json, sys, pathlib
root = pathlib.Path(sys.argv[1])
P = 'sample/pictures/'


def make(i, label, pic, at, kind='picture'):
    return {"id": i, "kind": kind, "src": P + pic, "label": label, "at_min": at}


def helper(i, job, tool, state, doing, areas=None):
    h = {"id": i, "job": job, "tool": tool, "state": state, "doing": doing, "model": None}
    if areas is not None:
        h["areas"] = areas
    return h


CLAUDE, CODEX, GEMINI, GROK = 'Claude Code', 'Codex', 'Gemini CLI', 'Grok Bot'

threads = [
 # Breakwater: a first-person shooter in Unreal
 {"id": "im1", "project": "Breakwater", "title": "Dam approach", "tool": CLAUDE, "model": None,
  "state": "working", "said": "Make the path to the intake station easy to spot from the spillway.", "doing": "Lighting the path",
  "seen_sec": 6, "since_min": 9, "areas": ["maps/dam/path", "maps/dam/signs"],
  "next": ["Mist test", "Light the tunnel entrance", "Check the route in rain"],
  "helpers": [helper("im1h1", "Path lights", CLAUDE, "working", "Adjusting the path lights", ["maps/dam/path"]),
              helper("im1h2", "Route signs", CLAUDE, "working", "Placing signs along the path", ["maps/dam/signs"]),
              helper("im1h3", "Map markers", CLAUDE, "done", None, ["ui/hud"])],
  "question": None, "makes": [make("im1m1", "Intake station", "iron-meridian.jpg", -12)]},
 {"id": "im2", "project": "Breakwater", "title": "Opening sky", "tool": CODEX, "model": None,
  "state": "asks", "said": "Try two skies for the opening shot of the dam.", "doing": "Waiting for your pick",
  "seen_sec": 14, "since_min": 3, "areas": ["maps/dam/sky"],
  "next": ["Light test", "Match the water reflections"],
  "helpers": [helper("im2h1", "Reflections", CODEX, "working", "Checking the sky in the water", ["maps/dam/water"])],
  "question": {"text": "Dawn or dusk?", "options": ["Soft dawn", "Golden dusk"], "since_min": 3},
  "makes": []},
 {"id": "im3", "project": "Breakwater", "title": "Level lighting", "tool": GEMINI, "model": None,
  "state": "working", "said": "Light the spillway after a storm. Keep the intake visible.", "doing": "Balancing the spray",
  "seen_sec": 20, "since_min": 15, "areas": ["maps/dam/lighting"], "next": ["Fog pass", "Check visibility in mist"],
  "helpers": [helper("im3h1", "Fog", GEMINI, "working", "Testing fog density", ["maps/dam/lighting"])],
  "question": None, "makes": [make("im3m1", "Spillway test", "iron-meridian.webm", -5, 'video')]},
 {"id": "im4", "project": "Breakwater", "title": "River sound", "tool": GROK, "model": None,
  "state": "working", "said": "Make the water roar along the path and fade as I enter the tunnel.", "doing": "Mixing the rapids",
  "seen_sec": 9, "since_min": 4, "areas": ["maps/dam/path", "audio/water"], "next": ["Echo test"],
  "helpers": [helper("im4h1", "Water layers", GROK, "working", "Mixing three layers", ["audio/water"])],
  "question": None, "makes": []},
 # Cloud Climb: a Roblox obby with a shop
 {"id": "cc1", "project": "Cloud Climb", "title": "Sky islands", "tool": CLAUDE, "model": None,
  "state": "working", "said": "Ten floating islands, each one a little harder.", "doing": "Building island seven",
  "seen_sec": 11, "since_min": 20, "areas": ["levels/islands"], "next": ["Moving pads", "Checkpoint test"],
  "helpers": [helper("cc1h1", "Jump pads", CLAUDE, "working", "Tuning pad height", ["levels/islands"]),
              helper("cc1h2", "Playtest bot", CLAUDE, "working", "Running all islands", ["tests/obby"])],
  "question": None, "makes": [make("cc1m1", "Island seven", "cloud-climb.jpg", -6)]},
 {"id": "cc2", "project": "Cloud Climb", "title": "Shop and saves", "tool": CODEX, "model": None,
  "state": "working", "said": "A shop for trails and hats. Saves must never lose coins.", "doing": "Retrying saves",
  "seen_sec": 18, "since_min": 7, "areas": ["data/saves"], "next": ["Price list", "Receipt check"],
  "helpers": [], "question": None, "makes": []},
 {"id": "cc3", "project": "Cloud Climb", "title": "Shop screen", "tool": GEMINI, "model": None,
  "state": "working", "said": "Big buttons that work on a phone.", "doing": "Sizing shop buttons",
  "seen_sec": 25, "since_min": 5, "areas": ["ui/shop"], "next": ["Phone test", "Hat previews"],
  "helpers": [], "question": None, "makes": []},
 # The Lantern Keepers: an AI film series set at a lighthouse
 {"id": "lk1", "project": "The Lantern Keepers", "title": "Story bible", "tool": CLAUDE, "model": None,
  "state": "done", "said": "Establish the lighthouse in the opening scene.", "doing": None,
  "seen_sec": 40, "since_min": 30, "areas": [], "next": [],
  "helpers": [], "question": None, "makes": [make("lk1m1", "Lighthouse at midnight", "the-lantern-keepers.jpg", -30)]},
 {"id": "lk2", "project": "The Lantern Keepers", "title": "Shot list", "tool": GEMINI, "model": None,
  "state": "working", "said": "Twelve shots for the opening scene, with timing.", "doing": "Timing shots 5 to 8",
  "seen_sec": 12, "since_min": 10, "areas": ["intro/shots"], "next": ["Style frames"],
  "helpers": [helper("lk2h1", "Style frames", GEMINI, "working", "Frame for shot three", ["intro/frames"])],
  "question": None, "makes": []},
 {"id": "lk3", "project": "The Lantern Keepers", "title": "Voice and music", "tool": GROK, "model": None,
  "state": "working", "said": "A warm narrator and a slow piano theme.", "doing": "Writing the theme",
  "seen_sec": 30, "since_min": 6, "areas": ["intro/sound"], "next": ["Voice tests", "Theme in two lengths"],
  "helpers": [], "question": None, "makes": []},
 {"id": "lk4", "project": "The Lantern Keepers", "title": "Edit", "tool": CODEX, "model": None,
  "state": "working", "said": "Cut the opening scene to ninety seconds.", "doing": "Waiting for shots",
  "seen_sec": 50, "since_min": 2, "areas": None, "next": None, "helpers": None, "question": None, "makes": None},
 # Ops Hive: an agent system that sorts bug reports
 {"id": "oh1", "project": "Ops Hive", "title": "Classify bug reports", "tool": CODEX, "model": None,
  "state": "working", "said": "Sort new bug reports by game and how bad they are.", "doing": "Sorting 200 bugs",
  "seen_sec": 7, "since_min": 18, "areas": ["agents/triage"], "next": ["Find repeats"],
  "helpers": [helper("oh1h1", "Identify game", CODEX, "working", "Sorting", ["agents/triage/a"]),
              helper("oh1h2", "Rate severity", CODEX, "working", "Sorting", ["agents/triage/b"]),
              helper("oh1h3", "Find duplicates", CODEX, "working", "Sorting", ["agents/triage/c"]),
              helper("oh1h4", "Review priorities", CLAUDE, "working", "Checking ten priority labels", ["agents/judge"])],
  "question": None, "makes": [make("oh1m1", "Bug routing map", "ops-hive.jpg", -8)]},
 {"id": "oh2", "project": "Ops Hive", "title": "Dashboard", "tool": CLAUDE, "model": None,
  "state": "done", "said": "One page that shows which reports need attention.", "doing": None,
  "seen_sec": 45, "since_min": 25, "areas": [], "next": [], "helpers": [], "question": None, "makes": []},
 # Foundry Props: a Blender asset pipeline
 {"id": "fp1", "project": "Foundry Props", "title": "Retopo and UVs", "tool": GEMINI, "model": None,
  "state": "stuck", "said": "Game-ready crates and barrels under 5000 triangles.", "doing": "UV seams overlap",
  "seen_sec": 16, "since_min": 12, "areas": ["props/crates"], "next": ["Barrels"],
  "helpers": [], "question": None, "makes": [make("fp1m1", "Cargo hold", "foundry-props.jpg", -10)]},
 {"id": "fp2", "project": "Foundry Props", "title": "Textures", "tool": CLAUDE, "model": None,
  "state": "working", "said": "Worn metal with a little rust.", "doing": "Painting the barrel",
  "seen_sec": 22, "since_min": 8, "areas": ["props/barrels"], "next": ["Crate paint"],
  "helpers": [helper("fp2h1", "Rust masks", CLAUDE, "working", "Edge wear", ["props/barrels/masks"])],
  "question": None, "makes": []},
 # Low Tide Beats: music and beats
 {"id": "lt1", "project": "Low Tide Beats", "title": "Drums and bass", "tool": GROK, "model": None,
  "state": "working", "said": "A slow beat with a deep bass for night drives.", "doing": "Testing three beats",
  "seen_sec": 13, "since_min": 4, "areas": None, "next": ["Bass line", "Fill at bar 16"],
  "helpers": None, "question": None, "makes": [make("lt1m1", "Pads at night", "low-tide-beats.jpg", -4)]},
 {"id": "lt2", "project": "Low Tide Beats", "title": "Mix", "tool": CLAUDE, "model": None,
  "state": "working", "said": "Loud enough for a phone, never harsh.", "doing": "Balancing bass",
  "seen_sec": 19, "since_min": 6, "areas": ["mix/master"], "next": ["Phone test"],
  "helpers": [], "question": None, "makes": []},
 # Kite Studio: a website and brand
 {"id": "ks1", "project": "Kite Studio", "title": "Landing page", "tool": CLAUDE, "model": None,
  "state": "working", "said": "One page that says what we make, fast on a phone.", "doing": "Writing the headline",
  "seen_sec": 10, "since_min": 14, "areas": ["site/landing"], "next": ["Speed test", "Contact form copy"],
  "helpers": [helper("ks1h1", "Copy", CLAUDE, "working", "Hero lines", ["site/landing/copy"])],
  "question": None, "makes": [make("ks1m1", "Home page draft", "kite-studio.jpg", -3)]},
 {"id": "ks2", "project": "Kite Studio", "title": "Brand kit", "tool": GEMINI, "model": None,
  "state": "done", "said": "Choose two colors for the shop logo.", "doing": None,
  "seen_sec": 55, "since_min": 40, "areas": [], "next": [], "helpers": [], "question": None, "makes": []},
 # Ember Drift: a browser racing game in Three.js
 {"id": "ed1", "project": "Ember Drift", "title": "Car physics", "tool": CODEX, "model": None,
  "state": "working", "said": "Drifts that feel good with a keyboard.", "doing": "Tuning tire grip",
  "seen_sec": 8, "since_min": 16, "areas": ["car/physics"], "next": ["Gamepad test"],
  "helpers": [helper("ed1h1", "Grip tests", CODEX, "working", "Ten laps per setting", ["tests/grip"])],
  "question": None, "makes": [make("ed1m1", "Mountain pass", "ember-drift.jpg", -2)]},
 {"id": "ed2", "project": "Ember Drift", "title": "Track art", "tool": GEMINI, "model": None,
  "state": "unknown", "said": None, "doing": None,
  "seen_sec": 1500, "since_min": None, "areas": None, "next": None, "helpers": None, "question": None, "makes": None},
]

events = [
 {"t": 5, "thread": "fp2", "set": {"makes": [make("fp2m1", "Barrel with rust", "foundry-props-2.jpg", 0)]}},
 {"t": 9, "thread": "cc2", "set": {"areas": ["data/saves", "ui/shop"], "doing": "Wiring the buy button"}},
 {"t": 15, "thread": "lk3", "set": {"state": "asks", "doing": "Waiting for your pick",
    "question": {"text": "Narrator voice: warm and low, or bright and quick?", "options": ["Warm and low", "Bright and quick"], "since_min": 0}}},
 {"t": 21, "thread": "im2", "set": {"state": "working", "question": None, "doing": "Testing dusk"}},
 {"t": 27, "thread": "fp1", "set": {"state": "working", "doing": "Re-cutting the crate seams"}},
 {"t": 31, "thread": "cc2", "set": {"areas": ["data/saves"], "doing": "Retrying saves"}},
 {"t": 35, "thread": "im3", "set": {"makes": [make("im3m1", "Spillway test", "iron-meridian.webm", -5, 'video'),
    make("im3m2", "Turbine detail", "iron-meridian-2.jpg", 0)]}},
 {"t": 40, "thread": "lt2", "set": {"state": "done", "doing": None, "next": []}},
 {"t": 46, "thread": "lk3", "set": {"state": "working", "question": None, "doing": "Recording the warm voice"}},
 {"t": 52, "thread": "oh1", "set": {"helpers": [
    helper("oh1h1", "Identify game", CODEX, "done", None, []), helper("oh1h2", "Rate severity", CODEX, "working", "Sorting", ["agents/triage/b"]),
    helper("oh1h3", "Find duplicates", CODEX, "working", "Sorting", ["agents/triage/c"]),
    helper("oh1h4", "Review priorities", CLAUDE, "working", "Checking ten priority labels", ["agents/judge"])]}},
]

# Keep model names explicit. A tool can report work from more than one model.
sample_models = {
    "im1": "Sonnet",
    "im2": "GPT",
    "im3": "Gemini",
    "im4": "Grok",
    "cc1": "Sonnet",
    "cc2": "GPT",
    "cc3": "Gemini",
    "lk1": "Opus",
    "lk2": "Gemini",
    "lk3": "Grok",
    "lk4": "GPT",
    "oh1": "GPT",
    "oh2": "Sonnet",
    "fp1": "Gemini",
    "fp2": "Sonnet",
    "lt1": "Grok",
    "lt2": "Sonnet",
    "ks1": "Opus",
    "ks2": "Gemini",
    "ed1": "GPT",
    "ed2": "Gemini"
}
preview_loops = {
    "cc1": ("Wind temple", "cloud-climb.webm"),
    "lk1": ("Beacon study", "the-lantern-keepers.webm"),
    "ed1": ("Engine test", "ember-drift.webm"),
}
# Project type and build stack describe the work. Tool and model identify the reporter.
projects = {
    "im": ("Game", "Unreal Engine"),
    "cc": ("Game", "Roblox Studio"),
    "lk": ("AI film series", "DaVinci Resolve"),
    "oh": ("Automation", "Python"),
    "fp": ("3D assets", "Blender"),
    "lt": ("Music", "Ableton Live"),
    "ks": ("Website", "Next.js"),
    "ed": ("Game", "Three.js"),
}
work = {
    "im1": ("Dam approach", "Spillway path"),
    "im2": ("Sky lighting", "Opening sky"),
    "im3": ("Level lighting", "Spillway visibility"),
    "im4": ("Level audio", "River sound layers"),
    "cc1": ("Sky islands", "Island seven"),
    "cc2": ("Inventory", "Retry failed saves"),
    "cc3": ("Shop", "Mobile layout"),
    "lk1": ("Opening scene", "Lighthouse reveal"),
    "lk2": ("Opening scene", "Shot timing"),
    "lk3": ("Dialogue", "Narrator casting"),
    "lk4": ("Opening scene", "Final edit"),
    "oh1": ("Bug reports", "Triage by severity"),
    "oh2": ("Bug reports", "Priority dashboard"),
    "fp1": ("Cargo crates", "Texture seams"),
    "fp2": ("Fuel barrels", "Weathered metal"),
    "lt1": ("Rhythm section", "Kick drum patterns"),
    "lt2": ("Mastering", "Bass balance"),
    "ks1": ("Home page", "Product showcase"),
    "ks2": ("Brand identity", "Logo colors"),
    "ed1": ("Car physics", "Tire grip"),
    "ed2": ("Track art", "Road markings"),
}
for task in threads:
    key = task["id"]
    task["model"] = sample_models[key]
    task["project_type"], task["stack"] = projects[key[:2]]
    task["feature"], task["title"] = work[key]
    if key in preview_loops:
        label, file = preview_loops[key]
        task["makes"].append(make(key + "m2", label, file, -1, "video"))

feed = {"sample": True,
        "about": "Invented sample. No real project or person. Tool names are plain text and say nothing about who made this.",
        "loop_sec": 60, "threads": threads, "events": events}
text = json.dumps(feed, indent=2, ensure_ascii=True) + '\n'
(root / 'sample' / 'feed.json').write_text(text)
(root / 'sample' / 'feed.js').write_text(
    '/* Invented sample feed. The same data as feed.json, wrapped so a page opened from disk can load it. */\nCC.feed(' + text.rstrip('\n') + ');\n')
onair = {"sample": True, "title": "Tonight's builds", "projects": [
  {"project": "Breakwater", "name": "Breakwater", "picture": P + "iron-meridian.webm"},
  {"project": "Cloud Climb", "name": "Cloud Climb", "picture": P + "cloud-climb.jpg"},
  {"project": "The Lantern Keepers", "name": "The Lantern Keepers", "picture": P + "the-lantern-keepers.jpg"},
  {"project": "Foundry Props", "name": "Foundry Props", "picture": P + "foundry-props.jpg"},
  {"project": "Low Tide Beats", "name": "Low Tide Beats", "picture": P + "low-tide-beats.jpg"},
  {"project": "Ember Drift", "name": "Ember Drift", "picture": P + "ember-drift.jpg"}]}
(root / 'sample' / 'onair.js').write_text(
    '/* What the sample releases to the overlay. Invented. Ops Hive and Kite Studio stay off air on purpose. */\nCC.onair(' +
    json.dumps(onair, indent=2, ensure_ascii=True) + ');\n')
print('ok')
