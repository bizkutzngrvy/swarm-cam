/* Settings both pages read. The page address can override some of them, for example popout.html?look=blaze or ?sample=1.
   name        what you call your command center. Call it anything. Shown on the pop-out and in its window title. It does not go on air by itself.
   look        the look to start with (an id from looks/looks.js)
   stale_min   a report older than this many minutes is marked stale
   refresh_sec how often the pages read the board again
   pieces      which pieces each page shows. The pop-out has a Pieces menu that changes them in this browser only.
               The overlay in a streaming program reads only this file, so change its pieces here.
   overlay     where the overlay panel sits when its box in your streaming program (the browser source) covers the whole picture:
               corner is top-left, top-right, bottom-left or bottom-right; x and y are the distance from that corner
               in pixels; width is the panel width in pixels. If your browser source is only as big as the panel,
               place and size it in your streaming program instead, which keeps it there. */
CC.settings({
  "name": "Swarm Cam",
  "look": "blaze",
  "stale_min": 10,
  "refresh_sec": 3,
  "pieces": {
    "popout": ["needs-you", "rooms", "traffic", "queue", "air-preview", "float"],
    "overlay": ["header", "helpers", "pictures", "lines"]
  },
  "overlay": { "corner": "top-left", "x": 0, "y": 0, "width": 460 }
});
