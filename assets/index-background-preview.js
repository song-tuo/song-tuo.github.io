/* One persistent, passive background layer follows the index's own scroll. */
(() => {
  'use strict';
  const nav = document.querySelector('.site-nav');
  const main = document.querySelector('main');
  if (!nav || !main || document.querySelector('[data-index-photo]')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'index-photo-backdrop';
  backdrop.dataset.indexPhoto = '';
  backdrop.setAttribute('aria-hidden', 'true');
  const surface = document.createElement('div');
  surface.className = 'index-photo-surface';
  backdrop.append(surface);
  // Paint above the page's original backdrop and below its content column.
  document.body.insertBefore(backdrop, main);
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
  queue(true);
})();
