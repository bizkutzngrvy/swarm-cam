#!/usr/bin/env node
// Kept simple on purpose: an old Node must get as far as the sentence below.
if (Number(process.versions.node.split('.')[0]) < 20) {
  console.log('Swarm Cam needs Node.js 20 or newer. This computer has ' + process.versions.node + '.\nGet the current one at https://nodejs.org, then start Swarm Cam again.');
  process.exitCode = 1;
} else {
  import('../live/start.mjs').then(function (m) { return m.main(process.argv.slice(2)); }).then(function (code) {
    process.exitCode = code;
  }).catch(function (e) {
    console.log('Swarm Cam had a problem and stopped: ' + String(e && e.code || 'unknown reason') + '.\nStart it again. If it happens again, run it with --check and report what it says.');
    process.exitCode = 1;
  });
}
