/* A one-shot field of typeset cells. Only its irregular edge changes each frame. */
(() => {
  'use strict';
  const gate = window.SongDongOpening;
  if (!gate) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'home-opening-mask';
  canvas.setAttribute('aria-hidden', 'true');
  let frame = 0;
  gate.signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    canvas.remove();
  }, {once: true});

  function hash(x, y, seed) {
    let n = Math.imul(x + seed, 374761393) ^ Math.imul(y + 7, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const smooth = t => t * t * (3 - 2 * t);
  function noise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const dx = smooth(x - ix), dy = smooth(y - iy);
    const top = hash(ix, iy, seed) * (1 - dx) + hash(ix + 1, iy, seed) * dx;
    const bottom = hash(ix, iy + 1, seed) * (1 - dx) + hash(ix + 1, iy + 1, seed) * dx;
    return top * (1 - dy) + bottom * dy;
  }
  function threshold(x, y, seed) {
    return .66 * noise(x, y, seed) + .22 * noise(x * 2.6, y * 2.6, seed + 13)
      + .08 * noise(x * 5.4, y * 5.4, seed + 23) + .04 * hash(Math.round(x * 37), Math.round(y * 37), seed);
  }

  function printTile(cell, row, paper, pixel, ground) {
    const tile = document.createElement('canvas');
    tile.width = cell * 29;
    tile.height = row * 19;
    const pen = tile.getContext('2d');
    pen.fillStyle = paper;
    pen.fillRect(0, 0, tile.width, tile.height);
    const glyphs = '0123456789[]{}<>:+/=.~*SD';
    pen.font = Math.round(row * .78) + 'px ui-monospace, Menlo, Consolas, monospace';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (let y = 0; y < 19; y++) {
      for (let x = 0; x < 29; x++) {
        const glyph = Math.floor(hash(x, y, 57) * glyphs.length);
        pen.fillStyle = hash(x, y, 19) > .77 ? ground : pixel;
        pen.globalAlpha = .52 + .44 * hash(x, y, 9);
        pen.fillText(glyphs[glyph], (x + .5) * cell, (y + .52) * row);
      }
    }
    return tile;
  }

  function start() {
    const ctx = canvas.getContext('2d');
    if (!ctx || !document.querySelector('main .home-page')) { gate.stop(); return; }
    const styles = document.documentElement.style;
    const paper = styles.getPropertyValue('--home-paper').trim();
    const ground = styles.getPropertyValue('--home-ground').trim();
    const pixel = styles.getPropertyValue('--home-pixel').trim();
    if (!paper || !ground || !pixel) { gate.stop(); return; }
    const width = document.documentElement.clientWidth, height = window.innerHeight;
    window.addEventListener('resize', () => {
      if (document.documentElement.clientWidth !== width || Math.abs(innerHeight - height) > 2) gate.stop();
    }, {passive: true, signal: gate.signal});
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const pitch = Math.max(width < 700 ? 6 : 8, Math.sqrt(width * height / 17500));
    const cell = Math.max(1, Math.round(pitch * scale));
    const row = Math.round(cell * 1.25);
    const columns = Math.ceil(canvas.width / cell), rows = Math.ceil(canvas.height / row);
    const printed = ctx.createPattern(printTile(cell, row, paper, pixel, ground), 'repeat');
    const form = new Uint8Array(columns * rows), reveal = new Uint8Array(form.length);
    const island = Math.max(110, Math.min(310, Math.min(width, height) * .42)) * scale;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const at = y * columns + x, u = x * cell / island, v = y * row / island;
        form[at] = Math.round(255 * threshold(u + .3, v + .7, 17));
        reveal[at] = Math.round(255 * threshold(u + 1.3, v + .9, 41));
      }
    }

    // Fill adjacent cells in a single run. Character shapes are rasterized only once.
    function fillRuns(field, limit, uncover) {
      ctx.beginPath();
      for (let y = 0; y < rows; y++) {
        let from = -1;
        const offset = y * columns;
        for (let x = 0; x <= columns; x++) {
          const ink = x < columns && (uncover ? field[offset + x] >= limit : field[offset + x] < limit);
          if (ink && from < 0) from = x;
          if (!ink && from >= 0) {
            ctx.rect(from * cell, y * row, (x - from) * cell, row);
            from = -1;
          }
        }
      }
      ctx.fillStyle = printed;
      ctx.fill();
    }

    const formMs = 395, holdMs = 70, clearMs = 640;
    const duration = formMs + holdMs + clearMs;
    const started = performance.now();
    function draw(now) {
      const elapsed = now - started;
      if (elapsed >= duration) { gate.stop(); return; }
      if (elapsed < formMs) {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        fillRuns(form, 256 * elapsed / formMs, false);
      } else if (elapsed < formMs + holdMs) {
        ctx.fillStyle = printed;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        fillRuns(reveal, 256 * (elapsed - formMs - holdMs) / clearMs, true);
      }
      frame = requestAnimationFrame(draw);
    }
    document.body.append(canvas);
    draw(started);
    gate.ready();
  }
  // Measure the viewport on its first frame, after the mobile layout is established.
  frame = requestAnimationFrame(() => {
    try { start(); } catch { gate.stop(); }
  });
})();
