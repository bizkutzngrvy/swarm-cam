/* Invented sample feed. The same data as feed.json, wrapped so a page opened from disk can load it. */
CC.feed({
  "sample": true,
  "about": "Invented sample. No real project or person. Tool names are plain text and say nothing about who made this.",
  "loop_sec": 60,
  "threads": [
    {
      "id": "im1",
      "project": "Breakwater",
      "title": "Spillway path",
      "tool": "Claude Code",
      "model": "Sonnet",
      "state": "working",
      "said": "Make the path to the intake station easy to spot from the spillway.",
      "doing": "Lighting the path",
      "seen_sec": 6,
      "since_min": 9,
      "areas": [
        "maps/dam/path",
        "maps/dam/signs"
      ],
      "next": [
        "Mist test",
        "Light the tunnel entrance",
        "Check the route in rain"
      ],
      "helpers": [
        {
          "id": "im1h1",
          "job": "Path lights",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Adjusting the path lights",
          "model": null,
          "areas": [
            "maps/dam/path"
          ]
        },
        {
          "id": "im1h2",
          "job": "Route signs",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Placing signs along the path",
          "model": null,
          "areas": [
            "maps/dam/signs"
          ]
        },
        {
          "id": "im1h3",
          "job": "Map markers",
          "tool": "Claude Code",
          "state": "done",
          "doing": null,
          "model": null,
          "areas": [
            "ui/hud"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "im1m1",
          "kind": "picture",
          "src": "sample/pictures/iron-meridian.jpg",
          "label": "Intake station",
          "at_min": -12
        }
      ],
      "project_type": "Game",
      "stack": "Unreal Engine",
      "feature": "Dam approach"
    },
    {
      "id": "im2",
      "project": "Breakwater",
      "title": "Opening sky",
      "tool": "Codex",
      "model": "GPT",
      "state": "asks",
      "said": "Try two skies for the opening shot of the dam.",
      "doing": "Waiting for your pick",
      "seen_sec": 14,
      "since_min": 3,
      "areas": [
        "maps/dam/sky"
      ],
      "next": [
        "Light test",
        "Match the water reflections"
      ],
      "helpers": [
        {
          "id": "im2h1",
          "job": "Reflections",
          "tool": "Codex",
          "state": "working",
          "doing": "Checking the sky in the water",
          "model": null,
          "areas": [
            "maps/dam/water"
          ]
        }
      ],
      "question": {
        "text": "Dawn or dusk?",
        "options": [
          "Soft dawn",
          "Golden dusk"
        ],
        "since_min": 3
      },
      "makes": [],
      "project_type": "Game",
      "stack": "Unreal Engine",
      "feature": "Sky lighting"
    },
    {
      "id": "im3",
      "project": "Breakwater",
      "title": "Spillway visibility",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "working",
      "said": "Light the spillway after a storm. Keep the intake visible.",
      "doing": "Balancing the spray",
      "seen_sec": 20,
      "since_min": 15,
      "areas": [
        "maps/dam/lighting"
      ],
      "next": [
        "Fog pass",
        "Check visibility in mist"
      ],
      "helpers": [
        {
          "id": "im3h1",
          "job": "Fog",
          "tool": "Gemini CLI",
          "state": "working",
          "doing": "Testing fog density",
          "model": null,
          "areas": [
            "maps/dam/lighting"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "im3m1",
          "kind": "video",
          "src": "sample/pictures/iron-meridian.webm",
          "label": "Spillway test",
          "at_min": -5
        }
      ],
      "project_type": "Game",
      "stack": "Unreal Engine",
      "feature": "Level lighting"
    },
    {
      "id": "im4",
      "project": "Breakwater",
      "title": "River sound layers",
      "tool": "Grok Bot",
      "model": "Grok",
      "state": "working",
      "said": "Make the water roar along the path and fade as I enter the tunnel.",
      "doing": "Mixing the rapids",
      "seen_sec": 9,
      "since_min": 4,
      "areas": [
        "maps/dam/path",
        "audio/water"
      ],
      "next": [
        "Echo test"
      ],
      "helpers": [
        {
          "id": "im4h1",
          "job": "Water layers",
          "tool": "Grok Bot",
          "state": "working",
          "doing": "Mixing three layers",
          "model": null,
          "areas": [
            "audio/water"
          ]
        }
      ],
      "question": null,
      "makes": [],
      "project_type": "Game",
      "stack": "Unreal Engine",
      "feature": "Level audio"
    },
    {
      "id": "cc1",
      "project": "Cloud Climb",
      "title": "Island seven",
      "tool": "Claude Code",
      "model": "Sonnet",
      "state": "working",
      "said": "Ten floating islands, each one a little harder.",
      "doing": "Building island seven",
      "seen_sec": 11,
      "since_min": 20,
      "areas": [
        "levels/islands"
      ],
      "next": [
        "Moving pads",
        "Checkpoint test"
      ],
      "helpers": [
        {
          "id": "cc1h1",
          "job": "Jump pads",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Tuning pad height",
          "model": null,
          "areas": [
            "levels/islands"
          ]
        },
        {
          "id": "cc1h2",
          "job": "Playtest bot",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Running all islands",
          "model": null,
          "areas": [
            "tests/obby"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "cc1m1",
          "kind": "picture",
          "src": "sample/pictures/cloud-climb.jpg",
          "label": "Island seven",
          "at_min": -6
        },
        {
          "id": "cc1m2",
          "kind": "video",
          "src": "sample/pictures/cloud-climb.webm",
          "label": "Wind temple",
          "at_min": -1
        }
      ],
      "project_type": "Game",
      "stack": "Roblox Studio",
      "feature": "Sky islands"
    },
    {
      "id": "cc2",
      "project": "Cloud Climb",
      "title": "Retry failed saves",
      "tool": "Codex",
      "model": "GPT",
      "state": "working",
      "said": "A shop for trails and hats. Saves must never lose coins.",
      "doing": "Retrying saves",
      "seen_sec": 18,
      "since_min": 7,
      "areas": [
        "data/saves"
      ],
      "next": [
        "Price list",
        "Receipt check"
      ],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "Game",
      "stack": "Roblox Studio",
      "feature": "Inventory"
    },
    {
      "id": "cc3",
      "project": "Cloud Climb",
      "title": "Mobile layout",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "working",
      "said": "Big buttons that work on a phone.",
      "doing": "Sizing shop buttons",
      "seen_sec": 25,
      "since_min": 5,
      "areas": [
        "ui/shop"
      ],
      "next": [
        "Phone test",
        "Hat previews"
      ],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "Game",
      "stack": "Roblox Studio",
      "feature": "Shop"
    },
    {
      "id": "lk1",
      "project": "The Lantern Keepers",
      "title": "Lighthouse reveal",
      "tool": "Claude Code",
      "model": "Opus",
      "state": "done",
      "said": "Establish the lighthouse in the opening scene.",
      "doing": null,
      "seen_sec": 40,
      "since_min": 30,
      "areas": [],
      "next": [],
      "helpers": [],
      "question": null,
      "makes": [
        {
          "id": "lk1m1",
          "kind": "picture",
          "src": "sample/pictures/the-lantern-keepers.jpg",
          "label": "Lighthouse at midnight",
          "at_min": -30
        },
        {
          "id": "lk1m2",
          "kind": "video",
          "src": "sample/pictures/the-lantern-keepers.webm",
          "label": "Beacon study",
          "at_min": -1
        }
      ],
      "project_type": "AI film series",
      "stack": "DaVinci Resolve",
      "feature": "Opening scene"
    },
    {
      "id": "lk2",
      "project": "The Lantern Keepers",
      "title": "Shot timing",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "working",
      "said": "Twelve shots for the opening scene, with timing.",
      "doing": "Timing shots 5 to 8",
      "seen_sec": 12,
      "since_min": 10,
      "areas": [
        "intro/shots"
      ],
      "next": [
        "Style frames"
      ],
      "helpers": [
        {
          "id": "lk2h1",
          "job": "Style frames",
          "tool": "Gemini CLI",
          "state": "working",
          "doing": "Frame for shot three",
          "model": null,
          "areas": [
            "intro/frames"
          ]
        }
      ],
      "question": null,
      "makes": [],
      "project_type": "AI film series",
      "stack": "DaVinci Resolve",
      "feature": "Opening scene"
    },
    {
      "id": "lk3",
      "project": "The Lantern Keepers",
      "title": "Narrator casting",
      "tool": "Grok Bot",
      "model": "Grok",
      "state": "working",
      "said": "A warm narrator and a slow piano theme.",
      "doing": "Writing the theme",
      "seen_sec": 30,
      "since_min": 6,
      "areas": [
        "intro/sound"
      ],
      "next": [
        "Voice tests",
        "Theme in two lengths"
      ],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "AI film series",
      "stack": "DaVinci Resolve",
      "feature": "Dialogue"
    },
    {
      "id": "lk4",
      "project": "The Lantern Keepers",
      "title": "Final edit",
      "tool": "Codex",
      "model": "GPT",
      "state": "working",
      "said": "Cut the opening scene to ninety seconds.",
      "doing": "Waiting for shots",
      "seen_sec": 50,
      "since_min": 2,
      "areas": null,
      "next": null,
      "helpers": null,
      "question": null,
      "makes": null,
      "project_type": "AI film series",
      "stack": "DaVinci Resolve",
      "feature": "Opening scene"
    },
    {
      "id": "oh1",
      "project": "Ops Hive",
      "title": "Triage by severity",
      "tool": "Codex",
      "model": "GPT",
      "state": "working",
      "said": "Sort new bug reports by game and how bad they are.",
      "doing": "Sorting 200 bugs",
      "seen_sec": 7,
      "since_min": 18,
      "areas": [
        "agents/triage"
      ],
      "next": [
        "Find repeats"
      ],
      "helpers": [
        {
          "id": "oh1h1",
          "job": "Identify game",
          "tool": "Codex",
          "state": "working",
          "doing": "Sorting",
          "model": null,
          "areas": [
            "agents/triage/a"
          ]
        },
        {
          "id": "oh1h2",
          "job": "Rate severity",
          "tool": "Codex",
          "state": "working",
          "doing": "Sorting",
          "model": null,
          "areas": [
            "agents/triage/b"
          ]
        },
        {
          "id": "oh1h3",
          "job": "Find duplicates",
          "tool": "Codex",
          "state": "working",
          "doing": "Sorting",
          "model": null,
          "areas": [
            "agents/triage/c"
          ]
        },
        {
          "id": "oh1h4",
          "job": "Review priorities",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Checking ten priority labels",
          "model": null,
          "areas": [
            "agents/judge"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "oh1m1",
          "kind": "picture",
          "src": "sample/pictures/ops-hive.jpg",
          "label": "Bug routing map",
          "at_min": -8
        }
      ],
      "project_type": "Automation",
      "stack": "Python",
      "feature": "Bug reports"
    },
    {
      "id": "oh2",
      "project": "Ops Hive",
      "title": "Priority dashboard",
      "tool": "Claude Code",
      "model": "Sonnet",
      "state": "done",
      "said": "One page that shows which reports need attention.",
      "doing": null,
      "seen_sec": 45,
      "since_min": 25,
      "areas": [],
      "next": [],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "Automation",
      "stack": "Python",
      "feature": "Bug reports"
    },
    {
      "id": "fp1",
      "project": "Foundry Props",
      "title": "Texture seams",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "stuck",
      "said": "Game-ready crates and barrels under 5000 triangles.",
      "doing": "UV seams overlap",
      "seen_sec": 16,
      "since_min": 12,
      "areas": [
        "props/crates"
      ],
      "next": [
        "Barrels"
      ],
      "helpers": [],
      "question": null,
      "makes": [
        {
          "id": "fp1m1",
          "kind": "picture",
          "src": "sample/pictures/foundry-props.jpg",
          "label": "Cargo hold",
          "at_min": -10
        }
      ],
      "project_type": "3D assets",
      "stack": "Blender",
      "feature": "Cargo crates"
    },
    {
      "id": "fp2",
      "project": "Foundry Props",
      "title": "Weathered metal",
      "tool": "Claude Code",
      "model": "Sonnet",
      "state": "working",
      "said": "Worn metal with a little rust.",
      "doing": "Painting the barrel",
      "seen_sec": 22,
      "since_min": 8,
      "areas": [
        "props/barrels"
      ],
      "next": [
        "Crate paint"
      ],
      "helpers": [
        {
          "id": "fp2h1",
          "job": "Rust masks",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Edge wear",
          "model": null,
          "areas": [
            "props/barrels/masks"
          ]
        }
      ],
      "question": null,
      "makes": [],
      "project_type": "3D assets",
      "stack": "Blender",
      "feature": "Fuel barrels"
    },
    {
      "id": "lt1",
      "project": "Low Tide Beats",
      "title": "Kick drum patterns",
      "tool": "Grok Bot",
      "model": "Grok",
      "state": "working",
      "said": "A slow beat with a deep bass for night drives.",
      "doing": "Testing three beats",
      "seen_sec": 13,
      "since_min": 4,
      "areas": null,
      "next": [
        "Bass line",
        "Fill at bar 16"
      ],
      "helpers": null,
      "question": null,
      "makes": [
        {
          "id": "lt1m1",
          "kind": "picture",
          "src": "sample/pictures/low-tide-beats.jpg",
          "label": "Pads at night",
          "at_min": -4
        }
      ],
      "project_type": "Music",
      "stack": "Ableton Live",
      "feature": "Rhythm section"
    },
    {
      "id": "lt2",
      "project": "Low Tide Beats",
      "title": "Bass balance",
      "tool": "Claude Code",
      "model": "Sonnet",
      "state": "working",
      "said": "Loud enough for a phone, never harsh.",
      "doing": "Balancing bass",
      "seen_sec": 19,
      "since_min": 6,
      "areas": [
        "mix/master"
      ],
      "next": [
        "Phone test"
      ],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "Music",
      "stack": "Ableton Live",
      "feature": "Mastering"
    },
    {
      "id": "ks1",
      "project": "Kite Studio",
      "title": "Product showcase",
      "tool": "Claude Code",
      "model": "Opus",
      "state": "working",
      "said": "One page that says what we make, fast on a phone.",
      "doing": "Writing the headline",
      "seen_sec": 10,
      "since_min": 14,
      "areas": [
        "site/landing"
      ],
      "next": [
        "Speed test",
        "Contact form copy"
      ],
      "helpers": [
        {
          "id": "ks1h1",
          "job": "Copy",
          "tool": "Claude Code",
          "state": "working",
          "doing": "Hero lines",
          "model": null,
          "areas": [
            "site/landing/copy"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "ks1m1",
          "kind": "picture",
          "src": "sample/pictures/kite-studio.jpg",
          "label": "Home page draft",
          "at_min": -3
        }
      ],
      "project_type": "Website",
      "stack": "Next.js",
      "feature": "Home page"
    },
    {
      "id": "ks2",
      "project": "Kite Studio",
      "title": "Logo colors",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "done",
      "said": "Choose two colors for the shop logo.",
      "doing": null,
      "seen_sec": 55,
      "since_min": 40,
      "areas": [],
      "next": [],
      "helpers": [],
      "question": null,
      "makes": [],
      "project_type": "Website",
      "stack": "Next.js",
      "feature": "Brand identity"
    },
    {
      "id": "ed1",
      "project": "Ember Drift",
      "title": "Tire grip",
      "tool": "Codex",
      "model": "GPT",
      "state": "working",
      "said": "Drifts that feel good with a keyboard.",
      "doing": "Tuning tire grip",
      "seen_sec": 8,
      "since_min": 16,
      "areas": [
        "car/physics"
      ],
      "next": [
        "Gamepad test"
      ],
      "helpers": [
        {
          "id": "ed1h1",
          "job": "Grip tests",
          "tool": "Codex",
          "state": "working",
          "doing": "Ten laps per setting",
          "model": null,
          "areas": [
            "tests/grip"
          ]
        }
      ],
      "question": null,
      "makes": [
        {
          "id": "ed1m1",
          "kind": "picture",
          "src": "sample/pictures/ember-drift.jpg",
          "label": "Mountain pass",
          "at_min": -2
        },
        {
          "id": "ed1m2",
          "kind": "video",
          "src": "sample/pictures/ember-drift.webm",
          "label": "Engine test",
          "at_min": -1
        }
      ],
      "project_type": "Game",
      "stack": "Three.js",
      "feature": "Car physics"
    },
    {
      "id": "ed2",
      "project": "Ember Drift",
      "title": "Road markings",
      "tool": "Gemini CLI",
      "model": "Gemini",
      "state": "unknown",
      "said": null,
      "doing": null,
      "seen_sec": 1500,
      "since_min": null,
      "areas": null,
      "next": null,
      "helpers": null,
      "question": null,
      "makes": null,
      "project_type": "Game",
      "stack": "Three.js",
      "feature": "Track art"
    }
  ],
  "events": [
    {
      "t": 5,
      "thread": "fp2",
      "set": {
        "makes": [
          {
            "id": "fp2m1",
            "kind": "picture",
            "src": "sample/pictures/foundry-props-2.jpg",
            "label": "Barrel with rust",
            "at_min": 0
          }
        ]
      }
    },
    {
      "t": 9,
      "thread": "cc2",
      "set": {
        "areas": [
          "data/saves",
          "ui/shop"
        ],
        "doing": "Wiring the buy button"
      }
    },
    {
      "t": 15,
      "thread": "lk3",
      "set": {
        "state": "asks",
        "doing": "Waiting for your pick",
        "question": {
          "text": "Narrator voice: warm and low, or bright and quick?",
          "options": [
            "Warm and low",
            "Bright and quick"
          ],
          "since_min": 0
        }
      }
    },
    {
      "t": 21,
      "thread": "im2",
      "set": {
        "state": "working",
        "question": null,
        "doing": "Testing dusk"
      }
    },
    {
      "t": 27,
      "thread": "fp1",
      "set": {
        "state": "working",
        "doing": "Re-cutting the crate seams"
      }
    },
    {
      "t": 31,
      "thread": "cc2",
      "set": {
        "areas": [
          "data/saves"
        ],
        "doing": "Retrying saves"
      }
    },
    {
      "t": 35,
      "thread": "im3",
      "set": {
        "makes": [
          {
            "id": "im3m1",
            "kind": "video",
            "src": "sample/pictures/iron-meridian.webm",
            "label": "Spillway test",
            "at_min": -5
          },
          {
            "id": "im3m2",
            "kind": "picture",
            "src": "sample/pictures/iron-meridian-2.jpg",
            "label": "Turbine detail",
            "at_min": 0
          }
        ]
      }
    },
    {
      "t": 40,
      "thread": "lt2",
      "set": {
        "state": "done",
        "doing": null,
        "next": []
      }
    },
    {
      "t": 46,
      "thread": "lk3",
      "set": {
        "state": "working",
        "question": null,
        "doing": "Recording the warm voice"
      }
    },
    {
      "t": 52,
      "thread": "oh1",
      "set": {
        "helpers": [
          {
            "id": "oh1h1",
            "job": "Identify game",
            "tool": "Codex",
            "state": "done",
            "doing": null,
            "model": null,
            "areas": []
          },
          {
            "id": "oh1h2",
            "job": "Rate severity",
            "tool": "Codex",
            "state": "working",
            "doing": "Sorting",
            "model": null,
            "areas": [
              "agents/triage/b"
            ]
          },
          {
            "id": "oh1h3",
            "job": "Find duplicates",
            "tool": "Codex",
            "state": "working",
            "doing": "Sorting",
            "model": null,
            "areas": [
              "agents/triage/c"
            ]
          },
          {
            "id": "oh1h4",
            "job": "Review priorities",
            "tool": "Claude Code",
            "state": "working",
            "doing": "Checking ten priority labels",
            "model": null,
            "areas": [
              "agents/judge"
            ]
          }
        ]
      }
    }
  ]
});
