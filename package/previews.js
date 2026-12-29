'use strict';
// Shared by the overview and inspector. Never use the date of a local file.
window.CCPreviews = (() => {
  const livePath = src => window.CCWorkspace?.live && CCReader.clean.livePicture(src);
  const path = src => livePath(src) ? '/' + src : src;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Animated images have no pause control. Freeze their first frame for
  // reduced motion. Local files can be drawn but cannot be read back.
  function load(element, src, base) {
    if (reduced.matches && (/\.gif$/i.test(src) || livePath(src) && /\.webp$/i.test(src))) {
      element.addEventListener('load', () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,1920/Math.max(element.naturalWidth,element.naturalHeight));
        canvas.width = Math.max(1,Math.round(scale*element.naturalWidth));
        canvas.height = Math.max(1,Math.round(scale*element.naturalHeight));
        canvas.getContext('2d').drawImage(element,0,0,canvas.width,canvas.height);
        if (location.protocol === 'file:') {
          canvas.className = element.className;
          canvas.setAttribute('aria-label',element.alt || 'Still preview');
          element.replaceWith(canvas);
        } else element.src = canvas.toDataURL();
      },{once:true});
    }
    element.src = base ? new URL(path(src),base).href : path(src);
  }
  // A report can arrive before its picture. Retry only that media node
  // while its fallback is still on the page. Leave adjacent players alone.
  function loadWithRetry(element,src,fallback,onRetry,base) {
    element.onerror = () => {
      if (!element.isConnected) return;
      element.replaceWith(fallback);
      setTimeout(() => {
        if (!fallback.isConnected) return;
        fallback.replaceWith(element);
        element.src = element.src;
        if (element.tagName === 'VIDEO') onRetry();
      },30000);
    };
    load(element,src,base);
  }
  function media(rows) {
    return rows.flatMap(owner => (owner.makes || [])
      .filter(m => CCReader.clean.picture(m.src) || livePath(m.src))
      .map(m => ({...m,owner})));
  }
  function time(item) {
    const when = Date.parse(item.owner.seen_at);
    const base = Number.isFinite(when) ? when : 0;
    const offset = Number.isFinite(item.at_min) ? Math.min(0,item.at_min) : 0;
    return base + offset * 60000;
  }
  function latest(files) {
    return files.reduce((best,file) => !best || time(file) >= time(best) ? file : best, null);
  }
  // Update age labels without restarting the clips or moving keyboard focus.
  // One rule on every page. Only work that should move goes stale, after the 20 minutes that the board uses for a stall.
  const STALE = 20;
  const kind = t => t.question || t.state === 'asks' ? 'asks' : ['stuck','done'].includes(t.state) ? t.state : 'other';
  // A wait began before the last sign of life by the minutes that the report counts.
  const from = t => t.seen_at && kind(t)==='asks' && !t.old && Number.isFinite(t.question?.since_min ?? t.since_min) ?
    new Date(Date.parse(t.seen_at)-(t.question?.since_min ?? t.since_min)*60000).toISOString() : t.seen_at||'';
  /** What a thread that needs a person is called: now, or after Swarm Cam stopped. */
  function need(t,name='Agent') {
    const stuck=!t.question && t.state==='stuck';
    return t.old ? stuck ? 'Was stuck' : name+' asked you' : stuck ? 'Stuck' : name+' needs you';
  }
  /** Who waits now, and who only did when Swarm Cam was last heard. The two are never one number. */
  function waits(now,before) {
    return [now || !before ? now+' waiting' : '', before ? before+' waited' : ''].filter(Boolean).join(' / ');
  }
  function mine(now,before) {
    return now || !before ? 'Needs me ('+now+')'+(before ? ' / before ('+before+')' : '') : 'Needed me ('+before+')';
  }
  /** A length of time in words, the same on every page. */
  function span(minutes) {
    return minutes<1 ? 'under 1 min' : minutes<120 ? Math.floor(minutes)+' min' : minutes<2880 ? Math.floor(minutes/60)+' h' : Math.floor(minutes/1440)+' days';
  }
  function elapsed(value,kind='other') {
    const minutes=Math.floor((Date.now()-Date.parse(value))/60000);
    if (!Number.isFinite(minutes)) return 'Time unknown';
    if (minutes<0) return 'Check timestamp';
    if (kind==='asks') return 'Waiting '+span(minutes);
    const ago=minutes<1 ? 'just now' : span(minutes)+' ago';
    return ({old:'Last seen ',stuck:'Stopped ',done:'Finished '}[kind] || (minutes>=STALE?'Stale / ':'Updated '))+ago;
  }
  function ageLabel(t) {
    const label=document.createElement('span');
    label.dataset.reportTime=from(t);
    label.dataset.reportKind=t.old ? 'old' : kind(t);
    label.className='report-age';
    label.textContent=elapsed(label.dataset.reportTime,label.dataset.reportKind);
    return label;
  }
  // Puts newly built parts in a box. A part that says the same as before stays the same element, so a clip
  // plays on and a picture does not blink. A part with data-part is compared piece by piece.
  const signs=new WeakMap();
  const sign=e=>e.outerHTML.replace(/(data-report-time=[^>]*>)[^<]*/g,'$1');
  const shell=e=>e.cloneNode(false).outerHTML;
  function note(part) {
    signs.set(part,sign(part));
    if (part.dataset.part) for (const e of part.children) note(e);
  }
  function put(box,parts) {
    const left=[...box.children];
    const take=test=>{const i=left.findIndex(test);return i<0 ? null : left.splice(i,1)[0];};
    const next=parts.map(part=>{
      const mark=sign(part), same=take(e=>signs.get(e)===mark);
      if (same) return same;
      const open=part.dataset.part && take(e=>e.dataset.part===part.dataset.part && shell(e)===shell(part));
      if (!open) {note(part);return part;}
      put(open,[...part.children]);signs.set(open,mark);
      return open;
    });
    for (const e of left) e.remove();
    next.forEach((e,i)=>{if (box.children[i]!==e) box.insertBefore(e,box.children[i]||null);});
  }
  /** The same, and what had the keyboard keeps it, even when it had to be built again. */
  function swap(box,parts) {
    const held=document.activeElement, inside=held!==box && box.contains(held);
    const who=e=>[e.className,e.dataset.key,e.getAttribute('href')].join('|');
    const alike=()=>[...box.querySelectorAll(held.tagName)].filter(e=>who(e)===name);
    const reach=()=>[...box.querySelectorAll('a[href],button:not(:disabled),select')], spot=inside ? reach().indexOf(held) : -1;
    const name=inside && who(held), nth=inside ? alike().indexOf(held) : -1;
    put(box,parts);
    if (!inside || document.activeElement===held) return;
    // Gone for good: the chosen one takes over, or else what stands in its place now.
    const rest=reach();
    const next=held.isConnected ? held : alike()[nth] || held.hasAttribute('aria-pressed') && box.querySelector('[aria-pressed=true]') || rest[Math.min(spot,rest.length-1)];
    next?.focus({preventScroll:true});
  }
  setInterval(()=>{
    for (const label of document.querySelectorAll('[data-report-time]')) {
      const value=elapsed(label.dataset.reportTime,label.dataset.reportKind);
      if (label.textContent!==value) label.textContent=value;
    }
  },15000);
  return {media,latest,ageLabel,elapsed,span,swap,waits,mine,kind,from,need,load,loadWithRetry,livePath};
})();
