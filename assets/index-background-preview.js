/* One persistent, passive background layer follows the index's own scroll. */
(() => {
  'use strict';
  const nav = document.querySelector('.site-nav');
  const surface = document.querySelector('[data-index-photo] .index-photo-surface');
  if (!nav || !surface) return;
  let frame = 0, needsSize = true;
  function paint() {
    frame = 0;
    if (needsSize) {
      surface.style.height = Math.max(nav.scrollHeight, nav.clientHeight) + 'px';
      needsSize = false;
    }
    surface.style.transform = `translate3d(0,${-nav.scrollTop}px,0)`;
  }
  function queue(measure = false) {
    needsSize ||= measure;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  nav.addEventListener('scroll', () => queue(), {passive:true});
  window.addEventListener('resize', () => queue(true), {passive:true});
  window.addEventListener('pageshow', () => queue(true));
  document.addEventListener('navigationcommit', () => queue(true));
  const observer = new ResizeObserver(() => queue(true));
  observer.observe(nav);
  const content = nav.querySelector('.page-content');
  if (content) observer.observe(content);
  paint();
})();
