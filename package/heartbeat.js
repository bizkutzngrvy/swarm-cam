'use strict';
// A monotonic deadline cannot be extended by setting the system clock back.
// Some machines suspend the monotonic clock during sleep. Use the wall clock
// only to reject an uncertain interval, never to extend a release.
window.AirHeartbeat = function () {
  let last = performance.now(), wall = Date.now();
  return function current(renew = false) {
    const now = performance.now(), date = Date.now();
    const age = now - last, elapsed = date - wall;
    // null means an uncertain clock. false means a normal timeout.
    if (!(age >= 0 && elapsed >= 0 && Math.abs(elapsed - age) < 500)) return null;
    if (age >= 6000 || elapsed >= 6000) return false;
    if (renew) { last = now; wall = date; }
    return true;
  };
};
