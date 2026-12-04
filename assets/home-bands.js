/* A changing height field. The ink for each height stays the same as its contours travel. */
globalThis.SongDongHomeBands = (() => {
  'use strict';
  const size = 288, lattice = 49, period = 24, levels = 2048;
  const stops = [
    [-1.05, 165, 213, 232], [-.86, 121, 177, 221], [-.70, 74, 111, 182],
    [-.62, 78, 123, 184], [-.53, 146, 203, 220], [-.44, 174, 222, 223],
    [-.32, 155, 212, 209], [-.22, 96, 172, 174], [-.14, 39, 112, 124],
    [-.07, 35, 99, 115], [.015, 49, 110, 119],
    [.19, 38, 87, 108], [.34, 23, 63, 86], [.46, 30, 82, 104],
    [.56, 69, 141, 161], [.64, 154, 215, 226], [.685, 177, 223, 236],
    [.75, 86, 151, 211], [.83, 62, 89, 161], [.94, 40, 53, 100],
    [1.18, 20, 32, 62], [1.55, 13, 27, 46]
  ];
  const low = stops[0][0], high = stops[stops.length - 1][0];
  const toIndex = (levels - 1) / (high - low);
  const tau = Math.PI * 2;

  function inkTable() {
    const bytes = new Uint8ClampedArray(levels * 4);
    let j = 1;
    for (let i = 0; i < levels; i++) {
      const height = low + i / toIndex;
      while (j < stops.length - 1 && height > stops[j][0]) j++;
      const a = stops[j - 1], b = stops[j];
      const mix = (height - a[0]) / (b[0] - a[0]);
      for (let c = 0; c < 3; c++) bytes[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * mix;
      bytes[i * 4 + 3] = 255;
    }
    return new Uint32Array(bytes.buffer);
  }

  function pool(x, y, cx, cy, rx, ry) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    return Math.exp(-dx * dx - dy * dy);
  }

  function heightAt(u, v, angle) {
    // A dark inlet above, a folded shelf below and an open teal centre.
    // The two sides travel with different phases rather than translating the sheet.
    const x = u + .10 * Math.sin(5.2 * v + .53) + .043 * Math.sin(9 * v - 2.1 * u)
      + .078 * Math.sin(angle + 4.2 * v - 1.5 * u);
    const y = v + .087 * Math.sin(5.6 * u - 1.1 + .8 * v) + .030 * Math.sin(10 * u + 2 * v)
      + .062 * Math.cos(angle - 3.1 * u + 2.6 * v);
    const field = .13 + .14 * x + .045 * Math.sin(4 * x + 2 * y)
      + 1.26 * pool(x, y, .88, -.035, .53, .32)
      - .98 * pool(x, y, -.04, .17, .37, .43)
      - 1.16 * pool(x, y, .38, 1.07, .43, .35)
      + .98 * pool(x, y, 1.17, .86, .45, .35);
    return (field - low) * toIndex;
  }

  function makeField() {
    // Evaluate the smooth geometry on a small grid just once. Each screen
    // frame then needs only a few multiplies and a colour-table lookup.
    const grid = new Float32Array(lattice * lattice);
    const poses = Array.from({length: 4}, (_, pose) => {
      const map = new Float32Array(size * size);
      for (let y = 0; y < lattice; y++) {
        for (let x = 0; x < lattice; x++)
          grid[y * lattice + x] = heightAt(x / (lattice - 1), y / (lattice - 1), pose * tau / 4);
      }
      for (let y = 0; y < size; y++) {
        const gy = y * (lattice - 1) / (size - 1), iy = Math.min(lattice - 2, Math.floor(gy));
        const fy = gy - iy, row = iy * lattice;
        for (let x = 0; x < size; x++) {
          const gx = x * (lattice - 1) / (size - 1), ix = Math.min(lattice - 2, Math.floor(gx));
          const fx = gx - ix, at = row + ix;
          const top = grid[at] + fx * (grid[at + 1] - grid[at]);
          const bottom = grid[at + lattice] + fx * (grid[at + lattice + 1] - grid[at + lattice]);
          map[y * size + x] = top + fy * (bottom - top);
        }
      }
      return map;
    });
    const colors = inkTable();
    return function paint(pixels, seconds) {
      const t = (seconds % period) * tau / period, sin = Math.sin(t), cos = Math.cos(t);
      const even = .25 * (1 + Math.cos(2 * t)), odd = .5 - even;
      const w0 = even + .5 * cos, w1 = odd + .5 * sin, w2 = even - .5 * cos, w3 = odd - .5 * sin;
      const [a, b, c, d] = poses;
      for (let i = 0; i < pixels.length; i++) {
        const value = Math.round(a[i] * w0 + b[i] * w1 + c[i] * w2 + d[i] * w3);
        pixels[i] = colors[Math.max(0, Math.min(levels - 1, value))];
      }
    };
  }
  return {size, makeField};
})();
