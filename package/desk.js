'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const dialog = document.querySelector('dialog');
  const selected = new Map();
  const allowed = /^pictures\/[A-Za-z0-9_-]{1,72}\.(jpg|jpeg|png|webp|mp4|webm)$/i;
  let threads = [], sample = false, reader, issue = false;
  let audience, key, port, pulse, id = 0, current, unlocked;
  let media = null, pending = null, live = null, loading = 0, previous;
  let lastFrame = 0, held = false;
  let paused = false, busy = false, drawing = false;
  const warn = text => { $('warning').textContent = text; };

  function buttons() {
    $('open').hidden = !!port;
    $('open').disabled = !!key;
    $('review').disabled = !port || busy || !(media || selected.size ||
      ($('behind').checked && ($('answer').value || $('order').value)));
    $('cut').disabled = !port || (!live && !paused);
    $('pause').disabled = !port || paused;
    $('lamp').toggleAttribute('data-on', !!live);
    $('lamp').textContent = !port ? 'Off air' : busy ? 'Updating' : paused ? 'Break' : held ? 'Frame held' : live ? 'On air' : 'Blank';
  }
  function cancel() {
    pending?.still?.close();
    pending = null;
    dialog.close();
    $('proof').replaceChildren();
    $('words').replaceChildren();
    $('release').disabled = true;
  }
  function changed() {
    cancel();
    buttons();
  }
  function discard(item) {
    if (!item || media === item || live?.media === item) return;
    if (item.movie) item.node.pause();
    item.node.onerror = null;
    item.node.remove();
    item.node.removeAttribute('src');
    URL.revokeObjectURL(item.url);
  }
  function resetProgram() {
    const old = live;
    live = null;
    drawing = busy = paused = held = false;
    discard(old?.media);
    $('program').textContent = 'Nothing released.';
    cancel();
  }
  function stop(note, blank = false) {
    clearInterval(pulse);
    port?.postMessage({kind:'end',blank});
    port?.close();
    port = key = null;
    unlocked?.();
    unlocked = null;
    resetProgram();
    $('status').textContent = note;
    buttons();
  }
  function cut(hold = false) {
    resetProgram();
    paused = hold;
    if (port) {
      busy = true;
      port.postMessage({kind:hold ? 'pause' : 'clear', id:++id});
    }
    if (hold) $('program').textContent = 'Back in a moment';
    buttons();
  }

  // The only media transfer is a new bitmap. Neither a File nor a URL crosses.
  function pixels(item) {
    const c = item.canvas;
    c.getContext('2d').drawImage(item.node, 0, 0, c.width, c.height);
    return c.transferToImageBitmap();
  }
  function monitor(image) {
    const monitor = $('program').querySelector('canvas');
    monitor?.getContext('2d').drawImage(image, 0, 0, monitor.width, monitor.height);
  }
  // The viewers' monitor has as many dots as it takes up on this screen, never more than were released.
  function sharpen() {
    const c = $('program').querySelector('canvas');
    const item = live?.media;
    if (!c || !item) return;
    const {width, height} = item.canvas;
    const w = Math.max(1, Math.min(width, Math.round(c.clientWidth * devicePixelRatio)));
    const h = Math.max(1, Math.round(w * height / width));
    if (c.width === w && c.height === h) return;
    // A still is the released file itself. A clip keeps the frame it shows until the next one goes out.
    const shown = item.movie ? new OffscreenCanvas(c.width, c.height) : item.node;
    if (item.movie) shown.getContext('2d').drawImage(c, 0, 0);
    c.width = w;
    c.height = h;
    monitor(shown);
  }
  new ResizeObserver(sharpen).observe($('program'));
  addEventListener('resize', sharpen);
  function animate(item, version) {
    item.node.requestVideoFrameCallback(() => {
      if (!port || id !== version || !live) return;
      if (!current()) return disconnect();
      if (!drawing) {
        try {
          const image = pixels(item);
          monitor(image);
          port.postMessage({kind:'frame', id, image}, [image]);
          drawing = true;
        } catch { cut(); warn('Video stopped. Check the file and review it again.'); return; }
      }
      animate(item, version);
    });
  }
  function disconnect(event) {
    if (port || key) stop('Disconnected. Open the audience window again.', !!event || current() === null);
  }
  document.addEventListener('freeze', disconnect);
  document.addEventListener('resume', disconnect);
  function describeRelease() {
    $('status').textContent = paused ? 'On break. Review again to resume.' :
      held ? 'Clip stopped moving. The audience window is holding the last frame. Keep the desk visible for clips.' :
      live?.media?.movie ? 'Showing a clip. Keep the desk visible for clips.' :
      live ? 'Showing the last release. Changes here stay private.' : 'Connected. The audience window is empty.';
    buttons();
  }
  function receive({data}) {
    if (!port || !current(data === 'here')) return disconnect();
    if (data === 'here') {
      port.postMessage({kind:'beat'});
      if (live?.media?.movie && !held && performance.now() - lastFrame >= 2000) {
        held = true;
        describeRelease();
      }
      return;
    }
    if (data === 'gone') return stop('Audience window closed. Open a new one to continue.');
    if (data === 'failed') {
      cut();
      warn('This browser could not display the preview. Try a still.');
      return;
    }
    if (data?.painted === id) {
      drawing = false;
      lastFrame = performance.now();
      if (held) {
        held = false;
        describeRelease();
      }
    }
    if (data?.seen === id) {
      busy = false;
      describeRelease();
    }
  }
  window.addEventListener('message', event => {
    if (!key || event.source !== audience || event.data?.ready !== key || event.ports.length !== 1) return;
    if (!current()) return disconnect();
    key = null;
    port = event.ports[0];
    port.onmessage = receive;
    port.postMessage({kind:'beat'});
    cut();
  });
  function openWindow() {
    if (port || key) return;
    if (audience && !audience.closed) audience.close();
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,'0')).join('');
    audience = window.open('stream.html#' + key, '_blank');
    if (!audience) return stop('Allow a pop-up for the audience window, then try again.');
    buttons();
    $('status').textContent = 'Opening a blank audience window...';
    current = AirHeartbeat();
    pulse = setInterval(() => {
      if (audience.closed || !current()) return disconnect();
    }, 1500);
  }
  $('open').onclick = () => {
    if (port || key) return;
    if (!navigator.locks) return openWindow();
    navigator.locks.request('swarm-cam-desk', {ifAvailable:true}, lock => {
      if (!lock) {
        $('status').textContent = 'Another desk is open. Close its audience window first.';
        return;
      }
      return new Promise(resolve => { unlocked = resolve; openWindow(); });
    }).catch(() => { if (!key && !port) openWindow(); });
  };
  window.addEventListener('pagehide', () => stop('Desk closed. Review again to resume.'));
  $('cut').onclick = () => cut();
  $('pause').onclick = () => cut(true);

  // The private reader can refresh the draft. It cannot send anything to viewers.
  function redraw() {
    $('chosen').replaceChildren();
    for (const t of selected.values()) {
      const row = document.createElement('li');
      const remove = document.createElement('button');
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + t.project + ' from draft');
      remove.onclick = () => { selected.delete(t.id); redraw(); };
      row.append(t.project + ' / ' + (t.title || 'Untitled thread'), remove);
      $('chosen').append(row);
    }
    const current = selected.values().next().value;
    $('question').textContent = current?.question?.text || 'Only your answer will appear.';
    $('add').disabled = selected.size >= 4 || !threads.length || selected.has($('threads').value);
    buttons();
  }
  function readBoard(useSample) {
    changed();
    reader?.stop();
    sample = useSample;
    selected.clear();
    threads = [];
    $('answer').value = $('order').value = '';
    $('threads').replaceChildren();
    $('threads').disabled = true;
    $('board').setAttribute('aria-pressed', String(!sample));
    $('sample').setAttribute('aria-pressed', String(sample));
    $('origin').textContent = 'Reading reports...';
    redraw();
    reader = CCReader.start({source:sample ? 'sample' : 'board', refresh:2,
      onproblem:notes => { issue = notes.length > 0; },
      onfeed:feed => {
        $('origin').textContent = issue || feed.off ? 'Check your reports. Some details may be out of date.' :
          sample ? 'Fictional projects. Viewers see an Example label.' :
          'Found sessions stay private. To show a picture, use Choose media. This list is only for manual reports.';
        if (JSON.stringify(threads) === JSON.stringify(feed.threads)) return;
        threads = feed.threads;
        const lastId = $('threads').value;
        $('threads').replaceChildren(...threads.map(t => new Option(t.project + ' / ' + (t.title || 'Untitled thread'), t.id)));
        if (threads.some(t => t.id === lastId)) $('threads').value = lastId;
        $('threads').disabled = !threads.length;
        for (const [key, old] of selected) {
          const next = threads.find(t => t.id === key && t.project === old.project);
          if (next) selected.set(key, next);
          else selected.delete(key);
        }
        redraw();
      }
    });
  }
  $('add').onclick = () => {
    const thread = threads.find(t => t.id === $('threads').value);
    if (!thread || selected.size >= 4) return;
    selected.set(thread.id, thread);
    changed();
    redraw();
  };
  $('threads').onchange = redraw;
  $('sample').onclick = () => { if (!sample) readBoard(true); };
  $('board').onclick = () => { if (sample) readBoard(false); };
  $('behind').onchange = () => { $('detail').hidden = !$('behind').checked; changed(); };
  $('answer').oninput = $('order').oninput = changed;
  // Only the operator can make a release. A report refresh may redraw the
  // draft but never switches the contents of an already open reading sheet.

  function removeMedia() {
    ++loading;
    const old = media;
    media = null;
    if (old && old === live?.media) {
      // A new draft must not pause the private decoder driving an existing release.
      $('playing').append(old.node);
      if (old.movie) old.node.play().catch(() => {});
    }
    discard(old);
    $('empty').hidden = false;
    $('legacy').hidden = !previous;
    $('remove').hidden = true;
    $('filename').textContent = 'Local files only. Up to 64 MB.';
    $('file').value = '';
    changed();
  }
  $('remove').onclick = removeMedia;
  $('pick').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    removeMedia();
    warn('');
    const token = loading;
    if (!/\.(jpe?g|png|webp|mp4|webm)$/i.test(file.name) || file.size > 64_000_000)
      return warn('Choose a JPG, PNG, WebP, MP4 or WebM file up to 64 MB.');
    const movie = /\.(mp4|webm)$/i.test(file.name);
    const node = document.createElement(movie ? 'video' : 'img');
    let url;
    try {
      const bytes = await file.arrayBuffer();
      if (token !== loading) return;
      url = URL.createObjectURL(new Blob([bytes], {type:file.type}));
      if (movie) {
        node.loop = node.autoplay = node.playsInline = node.muted = true;
        node.disablePictureInPicture = true;
      }
      else node.alt = 'Private preview';
      await new Promise((resolve, reject) => {
        node[movie ? 'onloadeddata' : 'onload'] = resolve;
        node.onerror = reject;
        node.src = url;
      });
      if (token !== loading) { URL.revokeObjectURL(url); return; }
      const width = node.videoWidth || node.naturalWidth;
      const height = node.videoHeight || node.naturalHeight;
      const zoom = Math.min(1,1920/width,1080/height);
      const canvas = new OffscreenCanvas(Math.max(1,Math.round(width*zoom)), Math.max(1,Math.round(height*zoom)));
      // The file picker exposes a basename only. Never tie an unrelated
      // draft or release to a subsequent change in the saved suggestion.
      const saved = previous === 'pictures/' + file.name ? previous : null;
      const item = {node, movie, url, canvas, saved};
      node.onerror = () => {
        if (live?.media === item) cut();
        if (media === item) removeMedia();
        warn('Cannot read that media. Check the file before trying again.');
      };
      media = item;
      $('filename').textContent = file.name;
      $('legacy').hidden = true;
      $('stage').append(node);
      $('empty').hidden = true;
      $('remove').hidden = false;
      changed();
    } catch {
      if (url) URL.revokeObjectURL(url);
      if (token === loading) warn('Cannot read that media. Try a different file or browser.');
    }
  };

  // The reading sheet and the release use exactly the same immutable string.
  $('review').onclick = event => {
    if (!event.isTrusted || !port || busy) return;
    warn('');
    try {
      const words = AirCopy.compose({sample, selected:[...selected.values()], behind:$('behind').checked,
        answer:$('answer').value, order:$('order').value});
      if (!words && !media) return;
      $('release').disabled = true;
      const still = media && !media.movie ? pixels(media) : null;
      const review = pending = Object.freeze({words, media, still});
      $('words').textContent = words;
      if (media) {
        // Require a paint opportunity after the review has actual pixels.
        // A cancelled or superseded review cannot unlock a later one.
        const ready = () => requestAnimationFrame(() => requestAnimationFrame(() => {
          if (pending === review && dialog.open) $('release').disabled = false;
        }));
        if (still) {
          const preview = document.createElement('canvas');
          preview.width = still.width;
          preview.height = still.height;
          preview.getContext('2d').drawImage(still, 0, 0);
          $('proof').replaceChildren(preview);
          ready();
        } else {
          const clip = media.node.cloneNode();
          clip.controls = clip.muted = clip.playsInline = clip.loop = clip.autoplay = true;
          clip.onloadeddata = ready;
          clip.onerror = () => {
            if (pending !== review) return;
            cancel();
            warn('Could not load this clip for review. Choose another file.');
          };
          $('proof').replaceChildren(clip);
        }
      }
      $('stop').hidden = !live && !paused;
      $('release').disabled = !!media;
      dialog.showModal();
      $('cancel').focus();
    } catch (e) { cancel(); warn(e.message); }
  };
  $('stop').onclick = () => cut();
  $('cancel').onclick = cancel;
  dialog.oncancel = cancel;
  $('release').onclick = event => {
    if (!event.isTrusted || !port || !pending || !dialog.open || busy || $('release').disabled) return;
    if (!current()) return disconnect();
    const snapshot = pending;
    pending = null; // transfer ownership of the reviewed bitmap before closing the dialog
    resetProgram();
    live = snapshot;
    busy = true;
    const {words, media:item} = snapshot;
    $('program').textContent = words;
    if (item) {
      $('program').prepend(document.createElement('canvas'));
      sharpen();
    }
    try {
      const image = snapshot.still || (item ? pixels(item) : null);
      if (image) monitor(image);
      port.postMessage({kind:'show', id:++id, words, movie:!!item?.movie, image}, image ? [image] : []);
      if (item?.movie) {
        // Autoplay may have paused the draft when it scrolled offscreen.
        // If play is blocked, the heartbeat reports a held frame.
        item.node.play().catch(() => {});
        lastFrame = performance.now();
        drawing = true;
        animate(item, id);
      }
    } catch { cut(); warn('Preview unavailable. Try a different browser or file.'); }
    buttons();
  };

  // A legacy selection is a private hint, never a release. Withdraw on a change.
  function selection(file) {
    const next = file === '' ? '' : typeof file === 'string' && allowed.test(file) ? file : null;
    if (previous === next) return;
    if (previous && live?.media?.saved === previous) cut();
    if (previous && media?.saved === previous) removeMedia();
    previous = next;
    $('legacy').hidden = !!media || next === '';
    $('legacy').textContent = next ? 'Saved selection: ' + next.slice(9) +
      '. It stays private. Choose the file, review it and press Show on air to release it.' : 'Saved selection is unavailable. Check it privately or choose media here.';
  }
  function watch() {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    if (location.protocol !== 'file:') frame.setAttribute('sandbox','allow-scripts');
    const timer = setTimeout(() => finish(), 1800);
    function finish(file) {
      clearTimeout(timer);
      window.removeEventListener('message', read);
      frame.remove();
      if (file !== undefined) selection(file);
      setTimeout(watch, 800);
    }
    function read(event) {
      if (event.source !== frame.contentWindow) return;
      if (event.data !== 'ready') return finish(event.data?.file);
      try { if (frame.contentDocument) return finish(); } catch { /* isolated */ }
      frame.contentWindow.postMessage('read','*');
    }
    window.addEventListener('message', read);
    frame.src = 'stream-reader.html?t=' + Date.now();
    document.body.append(frame);
  }
  buttons();
  watch();
  const params = new URLSearchParams(location.search);
  if (params.has('live')) $('back').href = '../index.html?live';
  if (params.has('sample')) $('back').href = '../index.html';
  document.querySelector('header a').href = $('back').href;
  readBoard(params.has('sample'));
})();
