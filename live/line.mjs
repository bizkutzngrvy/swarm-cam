// The open line to each page: what changed goes out at once, and a sign of life every few seconds.
const MOST = 16, STUCK = 15000;

export class Line {
  constructor(feed, { most = MOST, stuck = STUCK } = {}) {
    Object.assign(this, { feed, most, stuck, pages: new Set(), end: null });
  }

  /** Takes a page on. False when there are enough: that page asks by itself, as before. */
  add(res) {
    if (this.pages.size >= this.most) return false;
    const page = { res, full: false, had: false, next: null, timer: null };
    res.on('close', () => this.leave(page));      // before anything else, so that no page stays behind
    res.on('error', () => this.leave(page));
    res.on('drain', () => {
      clearTimeout(page.timer);
      page.full = false;
      const next = page.next;
      page.next = null;
      if (next) this.give(page, next);
    });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' });
    this.pages.add(page);
    this.end ??= this.feed.follow((text, still) => { for (const p of this.pages) this.give(p, text, still); });
    const now = this.feed.current();
    if (now) this.give(page, now);
    else {
      // The picture is too old to hand out. The next reading goes to this page even when nothing changed in it.
      res.flushHeaders();
      this.feed.refresh().then(text => { if (this.pages.has(page) && !page.had) this.give(page, text); }, () => {});
    }
    return true;
  }

  /** A slow page never piles up memory: while it is full, only the newest picture waits for it. */
  give(page, text, still = false) {
    if (!still) page.had = true;
    if (page.full) { if (!still) page.next = text; return; }
    if (page.res.write(still ? `event: still\ndata: ${text}\n\n` : `data: ${text}\n\n`)) return;
    page.full = true;
    page.timer = setTimeout(() => page.res.destroy(), this.stuck);
    page.timer.unref();
  }

  leave(page) {
    clearTimeout(page.timer);
    this.pages.delete(page);
    if (!this.pages.size) { this.end?.(); this.end = null; }
  }
}
