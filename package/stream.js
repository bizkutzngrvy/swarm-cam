'use strict';
// This page has no reader or local selection. Give one private port to the
// opening desk. Neither filenames nor media bytes are part of the protocol.
(() => {
  const surface = document.querySelector('main');
  const key = location.hash.slice(1);
  if (!opener || !/^[a-f0-9]{32}$/.test(key)) return;
  const {port1, port2} = new MessageChannel();
  const desk = window.opener;
  window.opener = null;
  const current = AirHeartbeat();
  let canvas, movie, revision = 0, stopped = false;
  function clear() {
    if (movie) {
      for (const track of movie.srcObject?.getTracks() || []) track.stop();
      movie.srcObject = null;
    }
    movie = canvas = null;
    surface.replaceChildren();
    surface.className = '';
  }
  function pause() {
    clear();
    const title = document.createElement('h1');
    title.textContent = 'Back in a moment';
    surface.append(title);
  }
  function closeLine(blank = false) {
    if (stopped) return;
    stopped = true;
    if (blank) clear();
    else if (surface.firstChild) pause();
    port1.close();
  }
  function paint(image) {
    if (!canvas || !(image instanceof ImageBitmap)) return;
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = image.width;
      canvas.height = image.height;
    }
    canvas.getContext('2d').drawImage(image, 0, 0);
    image.close();
    port1.postMessage({painted:revision});
  }
  function fitWords() {
    const copy = surface.querySelector('div');
    if (!copy) return;
    copy.style.fontSize = '';
    let size = parseFloat(getComputedStyle(copy).fontSize);
    while (copy.scrollHeight > copy.clientHeight + 1 && size > 14) {
      size -= 1;
      copy.style.fontSize = size + 'px';
    }
  }
  window.addEventListener('resize', fitWords);
  document.fonts.addEventListener('loadingdone', fitWords);
  function show(data) {
    clear();
    if (data.kind === 'pause') return pause();
    if (data.kind !== 'show' || typeof data.words !== 'string' || data.words.length > 920) return;
    if (data.image instanceof ImageBitmap) {
      canvas = document.createElement('canvas');
      paint(data.image);
      if (data.movie) {
        movie = document.createElement('video');
        movie.muted = movie.autoplay = movie.playsInline = true;
        movie.disablePictureInPicture = true;
        movie.srcObject = canvas.captureStream(25);
        surface.append(movie);
      } else surface.append(canvas);
    }
    if (data.words) {
      const copy = document.createElement('div');
      copy.textContent = data.words;
      surface.append(copy);
      if (canvas) surface.className = 'split';
      fitWords();
    }
  }
  port1.onmessage = ({data}) => {
    if (stopped || !data) return;
    if (data.kind === 'clear' && Number.isSafeInteger(data.id) && data.id > revision) clear();
    const valid = current(data.kind === 'beat');
    if (!valid || data.kind === 'end') return closeLine(valid === null || data.blank);
    if (data.kind === 'beat') return;
    if (data.kind === 'frame') {
      if (revision === data.id) paint(data.image);
      else data.image?.close();
    } else if (Number.isSafeInteger(data.id) && data.id > revision) {
      revision = data.id;
      try { show(data); port1.postMessage({seen:revision}); }
      catch { clear(); port1.postMessage('failed'); }
    }
  };
  window.addEventListener('pagehide', () => { port1.postMessage('gone'); closeLine(); });
  document.addEventListener('freeze', () => closeLine(true));
  document.addEventListener('resume', () => closeLine(true));
  // The visible window drives the heartbeat. A hidden desk can reply to
  // messages even while the browser is throttling its timers.
  let lastPing = performance.now();
  setInterval(() => {
    if (stopped) return;
    const valid = current();
    if (!valid) return closeLine(valid === null);
    const now = performance.now();
    if (now - lastPing >= 1200) {
      lastPing = now;
      port1.postMessage('here');
    }
  }, 400);
  desk.postMessage({ready:key}, '*', [port2]);
})();
