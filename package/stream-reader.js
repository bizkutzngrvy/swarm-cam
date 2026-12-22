'use strict';
// Private desk only. A saved selection can suggest a file, never approve one.
function begin(e) {
  if (e.source !== parent || e.data !== 'read') return;
  window.removeEventListener('message', begin);
  let count = 0, selection = null, failed = false;
  window.CC = { onair(data) { count++; selection = data; } };
  window.addEventListener('error', () => { failed = true; });
  const script = document.createElement('script');
  script.src = 'onair.js?t=' + Date.now();
  script.onload = () => {
    const picks = selection?.projects;
    const file = !failed && count === 1 && Array.isArray(picks) && picks.length === 1 ? picks[0]?.picture : null;
    const empty = !failed && count === 1 && Array.isArray(picks) && picks.length === 0;
    parent.postMessage({file: empty ? '' : typeof file === 'string' ? file : null}, '*');
  };
  script.onerror = () => parent.postMessage({file:null}, '*');
  document.head.append(script);
}
window.addEventListener('message',begin);
parent.postMessage('ready','*');
