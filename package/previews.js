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
  function elapsed(value,kind='other') {
    const minutes=Math.floor((Date.now()-Date.parse(value))/60000);
    if (!Number.isFinite(minutes)) return 'Time unknown';
    if (minutes<0) return 'Check timestamp';
    if (minutes<1) return kind==='old' ? 'Last seen just now' : 'Just updated';
    const time=minutes<120 ? minutes+' min' : Math.floor(minutes/60)+' h';
    if (kind==='old') return 'Last seen '+time+' ago';
    if (kind==='asks') return 'Waiting '+time;
    if (kind==='stuck') return 'Stopped '+time+' ago';
    if (kind==='done') return 'Finished '+time+' ago';
    return (minutes>=STALE?'Stale / ':'Updated ')+time+' ago';
  }
  function ageLabel(t) {
    const label=document.createElement('span');
    label.dataset.reportTime=from(t);
    label.dataset.reportKind=t.old ? 'old' : kind(t);
    label.className='report-age';
    label.textContent=elapsed(label.dataset.reportTime,label.dataset.reportKind);
    return label;
  }
  setInterval(()=>{
    for (const label of document.querySelectorAll('[data-report-time]')) {
      const value=elapsed(label.dataset.reportTime,label.dataset.reportKind);
      if (label.textContent!==value) label.textContent=value;
    }
  },15000);
  return {media,latest,ageLabel,elapsed,kind,from,need,load,loadWithRetry,livePath};
})();
