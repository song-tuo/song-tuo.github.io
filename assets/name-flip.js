/* Scroll turns four registered ink portraits. The home link always keeps its original size. */
(() => {
  'use strict';
  const desktopLink = document.querySelector('.site-nav .name-flip');
  const mobileLink = document.querySelector('.mobile-header .name-flip');
  if (!desktopLink || !mobileLink) return;

  const portraits = ['raised-brow', 'wink', 'surprise', 'laugh'];
  const sheetURL = new URL('media/name-portraits-four.webp', document.currentScript.src);
  const narrow = matchMedia('(max-width: 800px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Match the reference wordmark's native wheel gain, per-frame follow and snap.
  const degreesPerWheelUnit = .25;
  const follow = .12;
  const snapDelay = 140;
  const snapDuration = 1000;
  const wrap = step => ((step % portraits.length) + portraits.length) % portraits.length;
  const clampUnit = n => Math.max(0, Math.min(1, n));
  const canvas = document.createElement('canvas').getContext('2d');
  const marks = [desktopLink, mobileLink].map(link => {
    const row = document.createElement('span');
    row.className = 'name-row';
    row.setAttribute('aria-hidden', 'true');
    const cells = portraits.map(name => {
      const cell = document.createElement('span');
      cell.className = 'name-face';
      cell.dataset.portrait = name;
      row.append(cell);
      return cell;
    });
    link.append(row);
    return {link, word: link.querySelector('.name-word'), row, cells, order: 0, visible: true};
  });

  // A glyph has a little uninked space inside its text box. Measure once per
  // font/size change so the two outer drawings meet the actual S and G.
  function align(mark) {
    if (!canvas || !mark.link.getClientRects().length) return;
    const word = mark.link.querySelector('.name-word');
    const style = getComputedStyle(word);
    canvas.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    canvas.fontKerning = 'none';
    const ink = canvas.measureText(word.textContent.trim());
    if (!Number.isFinite(ink.actualBoundingBoxRight)) return;
    mark.link.style.setProperty('--ink-start', Math.max(0, -ink.actualBoundingBoxLeft) + 'px');
    mark.link.style.setProperty('--ink-end', Math.max(0, ink.width - ink.actualBoundingBoxRight) + 'px');
  }
  const alignAll = () => marks.forEach(align);
  if ('ResizeObserver' in window) {
    const sizes = new ResizeObserver(alignAll);
    marks.forEach(mark => sizes.observe(mark.link));
  } else addEventListener('resize', alignAll, {passive: true});
  alignAll();
  document.fonts?.ready.then(alignAll);

  let active = null, ready = false, loading = false, navigating = false;
  let cover = 0, coverTarget = 0, faces = 0, facesTarget = 0;
  let rowOpen = false, snap = null, frame = 0, lastWheel = -Infinity, pendingDelta = 0;

  function paintFaces(mark, angle) {
    const position = angle / 90;
    const base = Math.floor(position), fraction = position - base;
    const outgoing = fraction < .5;
    const order = wrap(outgoing ? base : base + 1);
    for (let i = 0; i < mark.cells.length; i++) {
      const cell = mark.cells[i];
      if (order !== mark.order) cell.dataset.portrait = portraits[(order + i) % portraits.length];
      // Start and finish in sequence, but exchange all four identities at the
      // same edge of the turn. Each frame still contains four different faces.
      const start = i * .065, end = 1 - (mark.cells.length - 1 - i) * .065;
      const tilt = outgoing ? clampUnit((fraction - start) / (.5 - start))
                            : -clampUnit((end - fraction) / (end - .5));
      cell.style.transform = Math.abs(tilt) < .001 ? '' :
        'perspective(180px) rotateX(' + (tilt * 76).toFixed(2) + 'deg)';
    }
    mark.order = order;
  }

  function rest() {
    cancelAnimationFrame(frame); frame = 0;
    snap = null; rowOpen = false; lastWheel = -Infinity; pendingDelta = 0;
    cover = coverTarget = faces = facesTarget = 0;
    if (!active) return;
    paintFaces(active, 0);
    for (const panel of [active.word, active.row]) {
      panel.style.removeProperty('transform');
      panel.style.removeProperty('visibility');
    }
    active.link.classList.remove('is-showing');
    active = null;
  }

  function settleTargets(now) {
    // Land on the nearest face at the reference pace. A fully revealed strip
    // remains readable through that landing before rolling back to the name.
    const remaining = (1 - clampUnit((now - snap.start) / snapDuration)) ** 4;
    coverTarget = snap.coverEnd + (snap.cover - snap.coverEnd) * remaining;
    facesTarget = snap.end + (snap.faces - snap.end) * remaining;
    if (snap.coverEnd && now > snap.start + snapDuration) {
      const homeProgress = clampUnit((now - snap.start - snapDuration) / snapDuration);
      coverTarget = snap.coverEnd * (1 - homeProgress) ** 4;
    }
  }

  function plane(angle) {
    return 'translateZ(calc(0px - var(--name-depth))) rotateX(' + angle.toFixed(3) +
      'deg) translateZ(var(--name-depth))';
  }

  function tick(now) {
    frame = 0;
    if (!active) return;
    if (!snap && now >= lastWheel + snapDelay) {
      snap = {start: lastWheel + snapDelay, cover: coverTarget, coverEnd: Math.sign(coverTarget) * Math.round(Math.abs(coverTarget) / 90) * 90,
        faces: facesTarget, end: Math.round(facesTarget / 90) * 90};
    }
    if (snap) settleTargets(now);
    cover += (coverTarget - cover) * follow;
    active.word.style.transform = plane(cover);
    active.word.style.visibility = Math.abs(cover) >= 89.9 ? 'hidden' : '';
    active.row.style.transform = plane(cover - (cover < 0 ? -90 : 90));
    active.row.style.visibility = Math.abs(cover) < .1 ? 'hidden' : 'visible';
    if (faces !== facesTarget) {
      faces += (facesTarget - faces) * follow;
      if (Math.abs(facesTarget - faces) < .01) faces = facesTarget;
      paintFaces(active, faces);
    }
    if (snap && now >= snap.start + snapDuration && Math.abs(cover) < .1) rest();
    else frame = requestAnimationFrame(tick);
  }

  function roll(delta, now) {
    const mark = marks[narrow.matches ? 1 : 0];
    if (!mark.visible) return;
    if (!active) { active = mark; mark.link.classList.add('is-showing'); }
    if (snap) {
      settleTargets(now);
      snap = null;
      rowOpen = Math.abs(coverTarget) >= 89.99;
    }
    const angle = delta * degreesPerWheelUnit;
    if (rowOpen) facesTarget += angle;
    else {
      const total = coverTarget + angle;
      coverTarget = Math.max(-90, Math.min(90, total));
      facesTarget += total - coverTarget;
      rowOpen = Math.abs(coverTarget) === 90;
    }
    lastWheel = now;
    if (!frame) frame = requestAnimationFrame(tick);
  }

  async function prepare() {
    if (ready || loading || reduced.matches) return;
    loading = true;
    try {
      const image = new Image();
      image.src = sheetURL.href;
      await image.decode();
      for (const mark of marks) mark.link.style.setProperty('--expression-sheet', 'url("' + sheetURL.href + '")');
      ready = true;
      // Preserve wheel travel during decoding only while that gesture is still recent.
      const now = performance.now();
      if (pendingDelta && !reduced.matches && now - lastWheel < snapDelay) roll(pendingDelta, lastWheel);
      pendingDelta = 0;
    } catch { /* A missing image leaves a fully functional text link. */ }
    finally { loading = false; }
  }

  addEventListener('wheel', event => {
    if (!event.deltaY || event.ctrlKey || reduced.matches || navigating || document.hidden ||
        event.target?.closest?.('dialog, [role="dialog"], input, textarea, select')) return;
    const now = performance.now();
    if (ready) roll(event.deltaY, now);
    else {
      if (now - lastWheel >= snapDelay) pendingDelta = 0;
      pendingDelta += event.deltaY;
      lastWheel = now;
    }
  }, {capture: true, passive: true});
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const mark = marks.find(item => item.link === entry.target);
        mark.visible = entry.isIntersecting;
        if (!mark.visible && mark === active) rest();
      }
    });
    marks.forEach(mark => observer.observe(mark.link));
  }
  narrow.addEventListener('change', rest);
  reduced.addEventListener('change', () => { rest(); prepare(); });
  document.addEventListener('navigationstart', () => { navigating = true; rest(); });
  document.addEventListener('navigationend', () => { navigating = false; });
  document.addEventListener('navigationerror', () => { navigating = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  addEventListener('pagehide', rest);
  prepare();
})();
