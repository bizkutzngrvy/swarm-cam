'use strict';
// Shared by the overview and inspector. Never use the date of a local file.
window.CCPreviews = (() => {
  const allowed = /^(board|sample)\/pictures\/[a-z0-9][a-z0-9._-]{0,80}\.(png|jpe?g|webp|mp4|webm)$/i;
  const livePath = src => window.CCWorkspace?.live && CCReader.clean.livePicture(src);
  const path = src => livePath(src) ? '/' + src : src;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Animated images have no pause control. Freeze their first frame for
  // reduced motion. Only same-origin live images go through the canvas.
  function load(element, src, base) {
    if (reduced.matches && livePath(src) && /\.(gif|webp)$/.test(src)) {
      element.addEventListener('load', () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,1920/Math.max(element.naturalWidth,element.naturalHeight));
        canvas.width = Math.max(1,Math.round(scale*element.naturalWidth));
        canvas.height = Math.max(1,Math.round(scale*element.naturalHeight));
        canvas.getContext('2d').drawImage(element,0,0,canvas.width,canvas.height);
        element.src = canvas.toDataURL();
      },{once:true});
    }
    element.src = base ? new URL(path(src),base).href : path(src);
  }
  function media(rows) {
    return rows.flatMap(owner => (owner.makes || [])
      .filter(m => typeof m.src === 'string' && !m.src.includes('..') && (allowed.test(m.src) || livePath(m.src)))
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
  function elapsed(value) {
    const minutes=Math.floor((Date.now()-Date.parse(value))/60000);
    if (!Number.isFinite(minutes)) return 'Time unknown';
    if (minutes<0) return 'Check timestamp';
    if (minutes<1) return 'Just updated';
    return (minutes>=5?'Stale / ':'Updated ')+minutes+' min ago';
  }
  function ageLabel(t) {
    const label=document.createElement('span');
    if (t.old) { label.className='report-age'; label.textContent='Old report'; return label; }
    label.dataset.reportTime=t.seen_at||'';
    label.className='report-age';
    label.textContent=elapsed(label.dataset.reportTime);
    return label;
  }
  setInterval(()=>{
    for (const label of document.querySelectorAll('[data-report-time]')) {
      const value=elapsed(label.dataset.reportTime);
      if (label.textContent!==value) label.textContent=value;
    }
  },15000);
  return {media,latest,ageLabel,load,livePath};
})();
