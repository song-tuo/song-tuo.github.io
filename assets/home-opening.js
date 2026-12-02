/* Four arrangements of the same printed characters, timed before the first frame. */
(() => {
  'use strict';
  const gate = window.SongDongOpening;
  if (!gate) return;
  const media = new URL('media/', document.currentScript.src);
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

  function joinedClusters(x, y, seed) {
    const main = threshold(.82 * x, .82 * y, seed);
    const neighbor = .09 + .85 * noise(.94 * x + 1.32, .94 * y + .4, seed + 9);
    // Nearby patches grow together where either field arrives early.
    return .045 + .75 * Math.min(main, neighbor) + .25 * main;
  }
  const prints = {
    islands: {
      form: (u, v) => threshold(u + .3, v + .7, 17),
      reveal: (u, v) => threshold(u + 1.3, v + .9, 41)
    },
    flecks: {
      form: (u, v) => threshold(1.95 * u + .4, 1.95 * v + .25, 61),
      reveal: (u, v) => threshold(2.1 * u + .6, 2.1 * v + .8, 79)
    },
    joining: {
      form: (u, v) => joinedClusters(u + .24, v + .91, 91),
      reveal: (u, v) => joinedClusters(u + 1.12, v + .24, 151)
    },
    fragments: {
      form: (u, v) => threshold(.88 * u + .22, .88 * v + .7, 107),
      reveal(u, v, formed) {
        // The first dense patches linger as smaller groups of type break away.
        const crumbs = threshold(3.18 * u + .73, 3.18 * v + .64, 139);
        return .5 + 1.38 * (.46 * (1 - formed) + .54 * crumbs - .5);
      }
    }
  };
  function choosePrint() {
    const names = Object.keys(prints);
    const key = 'songdong:opening-prints:1';
    let previous = {};
    try { previous = JSON.parse(sessionStorage.getItem(key)) || {}; } catch {}
    const unplayed = previous.version === 2 && Array.isArray(previous.remaining)
      ? names.filter(name => previous.remaining.includes(name)) : [];
    const pool = unplayed.length ? unplayed : names;
    const choices = pool.length > 1 ? pool.filter(name => name !== previous.last) : pool;
    const next = choices[Math.floor(Math.random() * choices.length)];
    try {
      sessionStorage.setItem(key, JSON.stringify({version:2, last:next, remaining:pool.filter(name => name !== next)}));
    } catch {}
    return next;
  }

  function printTile(cell, row, pixel, ground) {
    const tile = document.createElement('canvas');
    tile.width = cell * 29;
    tile.height = row * 19;
    const pen = tile.getContext('2d');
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

  function prepareFields(print, columns, rows, cell, row, scale) {
    const form = new Uint8Array(columns * rows), reveal = new Uint8Array(form.length);
    const w = canvas.width, h = canvas.height;
    const island = Math.max(110 * scale, Math.min(310 * scale, Math.min(w, h) * .42));
    const byte = value => Math.round(255 * Math.max(0, Math.min(1, value)));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const at = y * columns + x;
        const u = x * cell / island, v = y * row / island;
        const formed = print.form(u, v);
        form[at] = byte(formed);
        reveal[at] = byte(print.reveal(u, v, formed));
      }
    }
    return {form, reveal};
  }

  function loadImage(name) {
    const image = new Image();
    image.src = new URL(name, media).href;
    return image.decode().then(() => image, () => null);
  }

  function start(wash, grain) {
    const ctx = canvas.getContext('2d');
    if (!ctx) { gate.stop(); return; }
    const styles = getComputedStyle(document.documentElement);
    const paper = styles.getPropertyValue('--home-paper').trim() || '#c8e1dd';
    const ground = styles.getPropertyValue('--home-ground').trim() || '#387478';
    const pixel = styles.getPropertyValue('--home-pixel').trim() || '#4d7f83';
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
    const edition = choosePrint();
    canvas.dataset.openingPrint = edition;
    const glyphs = ctx.createPattern(printTile(cell, row, pixel, ground), 'repeat');
    const sheet = document.createElement('canvas');
    sheet.width = canvas.width;
    sheet.height = canvas.height;
    const ink = sheet.getContext('2d');
    ink.fillStyle = paper;
    ink.fillRect(0, 0, sheet.width, sheet.height);
    if (wash) ink.drawImage(wash, 0, 0, sheet.width, sheet.height);
    if (grain) {
      ink.save();
      const tileScale = 120 * scale / grain.naturalWidth;
      ink.scale(tileScale, tileScale);
      ink.globalCompositeOperation = 'soft-light';
      ink.fillStyle = ink.createPattern(grain, 'repeat');
      ink.fillRect(0, 0, sheet.width / tileScale, sheet.height / tileScale);
      ink.restore();
    }
    let printed = null;
    const {form, reveal} = prepareFields(prints[edition], columns, rows, cell, row, scale);

    // Fill adjacent cells in a single run. Character shapes are rasterized only once.
    function fillRuns(field, limit, uncover, pattern) {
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
      ctx.fillStyle = pattern;
      ctx.fill();
    }

    const formMs = 395, holdMs = 70, clearMs = 640;
    const duration = formMs + holdMs + clearMs;
    const started = performance.now();
    function draw(now) {
      const elapsed = now - started;
      if (elapsed >= duration) { gate.stop(); return; }
      if (elapsed < formMs) {
        ctx.drawImage(sheet, 0, 0);
        fillRuns(form, 256 * elapsed / formMs, false, glyphs);
      } else {
        if (!printed) {
          // Once the characters have all appeared, the dissolve can reuse the finished sheet.
          ink.fillStyle = glyphs;
          ink.fillRect(0, 0, sheet.width, sheet.height);
          printed = ctx.createPattern(sheet, 'no-repeat');
        }
        if (elapsed < formMs + holdMs) {
          ctx.drawImage(sheet, 0, 0);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          fillRuns(reveal, 256 * (elapsed - formMs - holdMs) / clearMs, true, printed);
        }
      }
      frame = requestAnimationFrame(draw);
    }
    document.body.append(canvas);
    draw(started);
    gate.ready();
  }
  // A direct refresh can fetch the renderer before the parser creates the body.
  Promise.all([loadImage('pale-blue-wash.png'), loadImage('surface-grain.png')]).then(([wash, grain]) => {
    if (gate.signal.aborted) return;
    function begin() {
      if (!document.body) { frame = requestAnimationFrame(begin); return; }
      try { start(wash, grain); } catch { gate.stop(); }
    }
    frame = requestAnimationFrame(begin);
  });
})();
