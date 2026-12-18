'use strict';
// Local board vision. All buffers stay in the browser. Only a color grid,
// suggested UCI highlight and user-approved position can reach the service.
const BoardVision = (() => {
  const cell = 48,
    size = cell * 8;
  const labels = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i % 8] + (8 - (i >> 3)));
  const parity = (i) => ((i >> 3) + i) & 1;
  const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const central = (rows) =>
    [0, 1, 2].map((k) => rows.map((rgb) => rgb[k]).sort((a, b) => a - b)[rows.length >> 1]);
  function locate(live, w, h) {
    if (Math.min(w, h) < 112) return null;
    const p = live.getImageData(0, 0, w, h).data;
    // A board has seven long, equally spaced internal edges on EACH axis.
    // Accumulate contrast over the whole picture. Pieces can obscure some
    // edges on every scan line in the middle of a game.
    const xs = new Uint32Array(w),
      ys = new Uint32Array(h);
    const sampleStep = Math.max(1, Math.floor(Math.min(w, h) / 420));
    for (let y = 1; y < h - 1; y += sampleStep) {
      for (let x = 1; x < w - 1; x++) {
        const i = 4 * (y * w + x);
        if (
          Math.abs(p[i - 4] - p[i + 4]) + Math.abs(p[i - 3] - p[i + 5]) + Math.abs(p[i - 2] - p[i + 6]) >
          58
        )
          xs[x]++;
      }
    }
    for (let y = 1; y < h - 1; y++) {
      let i = 4 * (y * w + 1);
      for (let x = 1; x < w - 1; x += sampleStep, i += 4 * sampleStep) {
        const a = i - 4 * w,
          b = i + 4 * w;
        if (Math.abs(p[a] - p[b]) + Math.abs(p[a + 1] - p[b + 1]) + Math.abs(p[a + 2] - p[b + 2]) > 58)
          ys[y]++;
      }
    }
    function axes(raw) {
      const n = raw.length,
        peaks = [],
        byCell = new Map();
      for (let j = 1; j < n - 1; j++) {
        if (raw[j] < 14 / sampleStep || raw[j] < raw[j - 1] || raw[j] < raw[j + 1]) continue;
        const before = peaks.at(-1);
        if (before && j - before.index < 5) {
          if (raw[j] > before.weight) {
            before.index = j;
            before.weight = raw[j];
          }
        } else peaks.push({ index: j, weight: raw[j] });
      }
      // For a sharp browser edge at x, the gradient straddles x-1 and x.
      const lines = peaks
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 64)
        .map(({ index: i, weight }) => {
          let s = 0,
            m = 0;
          for (let x = Math.max(0, i - 2); x <= Math.min(n - 1, i + 2); x++) {
            const a = Math.max(0, raw[x] - weight * 0.26);
            m += (x + 0.5) * a;
            s += a;
          }
          return { x: m / s, weight };
        })
        .sort((a, b) => a.x - b.x);
      // Fit the grid to the edges themselves. Scoring by area alone can
      // select a surrounding frame or the border outside the last rank.
      const min = 13.8,
        max = (Math.min(w, h) + 5) / 8;
      const lookup = new Array(n);
      for (const l of lines) {
        for (let k = Math.max(0, Math.floor(l.x - 3)); k <= Math.min(n - 1, Math.ceil(l.x + 3)); k++)
          if (!lookup[k] || lookup[k].weight < l.weight) lookup[k] = l;
      }
      for (let i = 0; i < lines.length; i++)
        for (let j = i + 1; j < lines.length; j++) {
          const diff = lines[j].x - lines[i].x;
          for (let gap = 6; gap >= 4; gap--) {
            const unit = diff / gap;
            if (unit < min || unit > max) continue;
            for (let first = 1; first <= 7 - gap; first++) {
              const left = lines[i].x - first * unit;
              if (left < -3 || left + unit * 8 > n + 3) continue;
              let hits = 0,
                sw = 0,
                si = 0,
                sx = 0,
                six = 0,
                sii = 0;
              for (let k = 1; k <= 7; k++) {
                const v = lookup[Math.round(left + k * unit)];
                if (!v || v.weight * sampleStep < unit * 1.08 || Math.abs(v.x - left - k * unit) > 2.65)
                  continue;
                const weight = Math.min((v.weight * sampleStep) / unit, 8);
                hits++;
                sw += weight;
                si += k * weight;
                sx += v.x * weight;
                six += k * v.x * weight;
                sii += k * k * weight;
              }
              if (hits < 5) continue;
              const u = (six * sw - si * sx) / (sii * sw - si * si),
                start = (sx - u * si) / sw;
              if (start < -2.2 || start + u * 8 > n + 2.2 || u < min) continue;
              const key = Math.round(start / 3) + '/' + Math.round(u);
              const score = sw + hits * 2;
              if (!byCell.has(key) || byCell.get(key).score < score)
                byCell.set(key, { start: Math.max(0, start), u, score });
            }
          }
        }
      return [...byCell.values()].sort((a, b) => b.score - a.score).slice(0, 16);
    }
    const ax = axes(xs),
      ay = axes(ys);
    let best = null,
      score = 0;
    for (const a of ax)
      for (const b of ay) {
        if (Math.abs(a.u - b.u) > Math.max(0.9, a.u * 0.015)) continue;
        const x = a.start,
          y = b.start,
          d = Math.min(4 * (a.u + b.u), w - x, h - y);
        const rows = [[], []];
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++) {
            const i = 4 * (w * Math.floor(y + ((r + 0.19) * d) / 8) + Math.floor(x + ((c + 0.875) * d) / 8));
            rows[(r + c) % 2].push([p[i], p[i + 1], p[i + 2]]);
          }
        const colors = rows.map(central);
        if (distance(colors[0], colors[1]) < 65) continue;
        const hits = rows.reduce(
          (sum, row, index) => sum + row.filter((v) => distance(v, colors[index]) < 58).length,
          0,
        );
        const quality = hits * (0.48 + (a.score + b.score) / 168) * d;
        if (hits >= 48 && quality > score) {
          score = quality;
          best = [x, y, d];
        }
      }
    return best;
  }

  // Take several pixels per corner. Rank/file labels, a cursor and the
  // outline of a hovered square should not decide a background by themselves.
  const taps = [5, 10, 16, 32].flatMap((y) => [3, 4, 43, 44].map((x) => 4 * (y * size + x)));
  const scratch = new Uint8Array(16);
  function background(data, offset) {
    // Nine identical samples determine both middle elements of a 16-value
    // median. Use the exact sorted fallback at edges or on textured boards.
    const first = offset + taps[0];
    let equal = 1;
    for (let i = 1; i < taps.length; i++) {
      const n = offset + taps[i];
      if (
        data[first] === data[n] &&
        data[first + 1] === data[n + 1] &&
        data[first + 2] === data[n + 2] &&
        ++equal >= 9
      )
        return [data[first], data[first + 1], data[first + 2]];
    }
    // Sixteen bytes per channel. Accumulate in sorted order without
    // allocating 192 JS arrays or comparison callbacks per board.
    const median = [0, 0, 0];
    for (let channel = 0; channel < 3; channel++) {
      for (let i = 0; i < 16; i++) {
        const value = data[offset + taps[i] + channel];
        let j = i;
        while (j && scratch[j - 1] > value) {
          scratch[j] = scratch[j - 1];
          j--;
        }
        scratch[j] = value;
      }
      median[channel] = (scratch[7] + scratch[8]) >> 1;
    }
    scratch.fill(0);
    return median;
  }
  function highlights(bg, grid) {
    const med = [0, 1].map((k) => central(bg.filter((_, i) => parity(i) === k)));
    const changed = [],
      checks = [];
    for (let i = 0; i < 64; i++) {
      const base = med[parity(i)];
      const tile = bg[i];
      const red = Math.abs(tile[0] - base[0]),
        green = Math.abs(tile[1] - base[1]),
        blue = Math.abs(tile[2] - base[2]);
      if (Math.max(red, green, blue) <= 26 || red + green + blue <= 48) continue;
      // Ignore the reddish check overlay only on a visible piece.
      if (grid[i] !== '.' && tile[0] > tile[1] + 55 && tile[1] - base[1] < -26) checks.push(i);
      else changed.push(i);
    }
    const from = changed.find((i) => grid[i] === '.'),
      to = changed.find((i) => grid[i] !== '.');
    let mark = '';
    if (changed.length === 2 && from != null && to != null) {
      // Fit one translucent last-move overlay to both tile backgrounds.
      // After subtracting the tints, the observed difference must be a
      // scaled version of the original checkerboard difference. This also
      // works for two squares of the same color or a fully opaque highlight.
      const base = med[parity(from)].map((v, k) => v - med[parity(to)][k]);
      const observed = bg[from].map((v, k) => v - bg[to][k]);
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const amount = Math.max(0, Math.min(1, dot(observed, base) / Math.max(1, dot(base, base))));
      if (
        distance(
          observed,
          base.map((x) => x * amount),
        ) < 56
      )
        mark = labels[from] + labels[to];
    }
    return {
      mark,
      changed: changed.map((i) => labels[i]),
      checks: checks.map((i) => labels[i]),
      boardContrast: distance(med[0], med[1]),
    };
  }
  // Flat empty tiles and clear piece centers need no second pass. These
  // checks prove the same predicates as measure() before returning early.
  function quick(p, words, offset, bg) {
    const start = (offset >> 2) + 7 * size + 9,
      word = words[start];
    const n = start * 4;
    if (Math.max(Math.abs(p[n] - bg[0]), Math.abs(p[n + 1] - bg[1]), Math.abs(p[n + 2] - bg[2])) <= 15) {
      let flat = true;
      outer: for (let y = 0; y < 34; y++) {
        const row = start + y * size;
        for (let x = row; x < row + 30; x += 6)
          if (
            words[x] !== word ||
            words[x + 1] !== word ||
            words[x + 2] !== word ||
            words[x + 3] !== word ||
            words[x + 4] !== word ||
            words[x + 5] !== word
          ) {
            flat = false;
            break outer;
          }
      }
      if (flat) return '.';
    }
    let contrast = 0,
      ink = 0,
      outside = 0,
      top = 38,
      bottom = 0,
      balance = 0;
    const floor = Math.max(...bg) < 90 ? 24 : 49;
    for (let y = 16; y < 38; y++)
      for (let x = 19; x < 29; x++) {
        const n = offset + 4 * (y * size + x),
          a = p[n],
          b = p[n + 1],
          c = p[n + 2];
        const luminosity = a + 2 * b + c;
        if (luminosity > 680) balance++;
        if (luminosity < 480) balance--;
        if (Math.max(Math.abs(a - bg[0]), Math.abs(b - bg[1]), Math.abs(c - bg[2])) <= floor) continue;
        contrast++;
        if (Math.min(a, b, c) > 155 || Math.max(a, b, c) < 143 || Math.abs(a - c) < 40) ink++;
        if ((x - 23.5) ** 2 + (y - 23.5) ** 2 > 52) outside++;
        top = Math.min(top, y);
        bottom = y;
      }
    if (contrast >= 72 && ink >= 25 && bottom - top >= 13 && outside >= 45) return balance > 0 ? 'w' : 'b';
    return '';
  }
  function measure(p, offset, bg) {
    const floor = Math.max(...bg) < 90 ? 24 : 49;
    let contrast = 0,
      ink = 0,
      white = 0,
      black = 0,
      small = 0,
      dot = 0;
    let left = 47,
      right = 0,
      top = 47,
      bottom = 0;
    for (let y = 7; y <= 40; y++)
      for (let x = 9; x <= 38; x++) {
        const n = offset + 4 * (y * size + x),
          a = p[n],
          b = p[n + 1],
          c = p[n + 2];
        const delta = Math.max(Math.abs(a - bg[0]), Math.abs(b - bg[1]), Math.abs(c - bg[2]));
        if (delta > floor) {
          contrast++;
          if (Math.min(a, b, c) > 155 || Math.max(a, b, c) < 143 || Math.abs(a - c) < 40) ink++;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
        if (x >= 19 && x < 29 && y >= 16 && y < 38) {
          const l = (a + 2 * b + c) / 4;
          if (l > 170) white++;
          if (l < 120) black++;
        }
        if (delta > 15) {
          if ((x - 23.5) ** 2 + (y - 23.5) ** 2 <= 52) dot++;
          else small++;
        }
      }
    const hint = dot > 55 && small < 45;
    const empty = hint || contrast < 72 || ink < 25 || bottom - top < 13;
    return { color: empty ? '.' : white > black ? 'w' : 'b', hint };
  }
  // A lifted piece can remain on one legal destination for seconds.
  // Test only newly occupied squares for a drop outline or displaced sprite.
  function hovering(data, offset, bg) {
    const delta = (x, y) => {
      const p = offset + 4 * (y * size + x);
      return Math.max(
        Math.abs(data[p] - bg[0]),
        Math.abs(data[p + 1] - bg[1]),
        Math.abs(data[p + 2] - bg[2]),
      );
    };
    let edges = 0;
    for (let i = 9; i < 39; i += 3) {
      if (delta(1, i) > 27 && delta(46, i) > 27 && delta(i, 1) > 27 && delta(i, 46) > 27) edges++;
    }
    if (edges >= 7) return true;
    let left = 47,
      right = 0,
      top = 47,
      bottom = 0;
    const floor = Math.max(...bg) < 90 ? 24 : 49;
    for (let y = 5; y <= 42; y++)
      for (let x = 5; x <= 42; x++) {
        if (delta(x, y) <= floor) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
    return Math.abs(left + right - 47) > 13 || Math.abs(top + bottom - 49) > 14;
  }
  // Reuse only a previously proven, occupied quick() result. All 220 center
  // pixels and the measured background must match exactly. No empty, uncertain,
  // highlight or hover classification ever comes from a previous frame.
  function sameCenter(words, offset, prior, at) {
    let n = (offset >> 2) + 16 * size + 19;
    for (let row = 0; row < 22; row++, n += size, at += 10) {
      if (
        words[n] !== prior[at] ||
        words[n + 1] !== prior[at + 1] ||
        words[n + 2] !== prior[at + 2] ||
        words[n + 3] !== prior[at + 3] ||
        words[n + 4] !== prior[at + 4] ||
        words[n + 5] !== prior[at + 5] ||
        words[n + 6] !== prior[at + 6] ||
        words[n + 7] !== prior[at + 7] ||
        words[n + 8] !== prior[at + 8] ||
        words[n + 9] !== prior[at + 9]
      )
        return false;
    }
    return true;
  }
  function read(data, previous, cache) {
    if (cache && !cache.center) {
      cache.center = new Uint32Array(64 * 220);
      cache.color = new Int32Array(64);
      cache.side = new Array(64);
    }
    const words = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);
    let grid = '',
      hints = 0,
      hover = false;
    const bg = [];
    for (let i = 0; i < 64; i++) {
      const offset = 4 * cell * ((i >> 3) * size + (i % 8));
      const color = background(data, offset);
      bg.push(color);
      let side;
      const tone = (color[0] << 16) | (color[1] << 8) | color[2];
      if (
        cache &&
        cache.side[i] &&
        cache.color[i] === tone &&
        sameCenter(words, offset, cache.center, i * 220)
      ) {
        side = cache.side[i];
      } else {
        side = quick(data, words, offset, color);
        if (cache) {
          cache.side[i] = '';
          if (side && side !== '.' && previous && previous[i] === side) {
            cache.side[i] = side;
            cache.color[i] = tone;
            let from = (offset >> 2) + 16 * size + 19,
              at = i * 220;
            for (let y = 0; y < 22; y++, from += size)
              for (let x = 0; x < 10; x++) cache.center[at++] = words[from + x];
          }
        }
      }
      if (!side) {
        const info = measure(data, offset, color);
        side = info.color;
        hints += info.hint;
      }
      if (previous && side !== '.' && side !== previous[i] && !hover) hover = hovering(data, offset, color);
      grid += side;
    }
    return { grid, hints, hover, bg, ...highlights(bg, grid) };
  }
  // Describe an occupied square by width, ink coverage and asymmetry in
  // horizontal bands. Coordinates and the outer board border are excluded.
  // No image, fragment of a piece set or frame is stored as a template.
  function features(data, frame) {
    return frame.bg.map((bg, index) => {
      if (frame.grid[index] === '.') return null;
      const offset = 4 * cell * ((index >> 3) * size + (index % 8));
      const profile = [],
        mass = [],
        offsets = [];
      const wood = bg[0] - bg[1] > 18 && bg[1] - bg[2] > 17;
      const threshold = wood ? 50 : Math.max(...bg) < 110 ? 21 : 32;
      for (let y = 2; y < 46; y++) {
        let lo = 48,
          hi = -1,
          count = 0;
        for (let x = y <= 13 ? 7 : 3; x < (y >= 37 ? 41 : 45); x++) {
          const n = offset + 4 * (size * y + x);
          const delta = Math.max(
            Math.abs(data[n] - bg[0]),
            Math.abs(data[n + 1] - bg[1]),
            Math.abs(data[n + 2] - bg[2]),
          );
          if (delta < threshold || (wood && data[n] - data[n + 1] > 16 && data[n + 1] - data[n + 2] > 15))
            continue;
          lo = Math.min(lo, x);
          hi = x;
          count++;
        }
        const ok = count >= 2 && hi >= 16 && lo <= 31;
        profile.push(ok ? hi - lo + 1 : 0);
        mass.push(ok ? count : 0);
        offsets.push(ok ? Math.abs(hi + lo - 47) : 0);
      }
      const avg = (x, i, n) => Math.round(x.slice(i, i + n).reduce((a, b) => a + b, 0) / n);
      const bands = Array.from({ length: 11 }, (_, k) => avg(profile, 4 * k, 4));
      const fill = Array.from({ length: 5 }, (_, k) => avg(mass, 8 * k, 8));
      const lean = Array.from({ length: 4 }, (_, k) => avg(offsets, 8 * k, 8));
      return bands.concat(fill, lean);
    });
  }
  // Median geometry by style, ordered pawn, knight, bishop, rook, queen, king.
  // The first 11 columns are spans, the next 5 are fill and the last 4
  // measure left/right imbalance. All are scalar statistics at a 48px scale.
  // prettier-ignore
  const profiles = [
    // Flat silhouettes with cream pieces and dark green shadows.
    [
      [0,0,7,18,19,17,12,17,21,11,0,0,12,18,14,16,0,0,0,0],
      [1,15,21,27,30,29,22,21,25,30,15,7,24,30,21,28,4,4,1,3],
      [2,8,11,14,20,22,21,21,26,31,17,5,12,18,21,28,0,2,1,1],
      [0,0,0,24,24,24,24,24,25,29,15,0,10,24,24,27,0,0,0,0],
      [7,16,34,31,26,21,16,20,25,31,35,8,31,23,18,28,0,1,1,1],
      [12,14,31,33,30,28,18,19,25,31,34,11,32,28,18,28,3,1,0,1],
    ],
    [
      [0,0,8,13,13,14,12,12,21,25,13,0,10,13,12,22,0,0,0,0],
      [1,8,19,24,28,31,27,21,25,29,11,4,21,28,22,26,4,2,2,4],
      [2,8,11,18,22,23,23,20,25,30,12,5,12,20,21,26,1,1,1,1],
      [0,10,25,23,20,18,19,20,25,30,12,4,22,19,20,27,0,1,1,1],
      [4,20,25,38,36,30,26,23,26,29,11,9,24,30,22,26,0,0,0,0],
      [4,12,14,32,36,38,34,28,25,30,12,8,22,32,30,27,0,0,0,0]
    ],
    [
      [0,8,17,19,18,14,12,16,24,28,7,4,18,16,14,26,0,0,0,0],
      [4,16,25,30,34,34,30,30,32,34,9,10,26,33,29,33,2,1,2,3],
      [3,8,14,20,24,22,16,18,32,34,9,5,17,22,16,32,0,0,0,0],
      [7,28,28,28,20,18,20,20,32,34,9,16,26,18,19,32,0,0,0,0],
      [8,27,37,36,30,26,23,24,32,34,9,13,28,26,20,29,1,2,0,0],
      [6,8,18,33,34,30,24,25,32,34,9,6,24,31,22,32,0,0,0,0]
    ],
    [
      [0,0,8,13,12,14,12,12,21,25,10,0,10,13,12,23,0,0,1,0],
      [1,8,18,24,28,31,28,21,24,28,10,4,20,28,22,26,4,2,2,4],
      [2,8,10,18,22,24,23,20,24,28,10,5,12,21,22,26,0,1,0,1],
      [0,10,24,23,20,18,19,20,24,29,11,4,22,18,19,26,0,1,1,1],
      [4,20,25,38,36,30,26,23,24,28,10,6,19,22,16,16,0,0,0,0],
      [4,12,14,32,37,38,34,28,25,28,10,8,22,32,30,26,0,0,0,0]
    ],
    [
      [0,4,10,10,16,17,14,23,27,28,7,2,9,16,18,27,0,0,1,0],
      [0,12,18,26,29,33,37,38,30,24,13,4,21,30,33,26,6,3,1,1],
      [0,6,7,16,21,21,16,16,26,36,17,3,11,20,16,28,0,1,0,0],
      [0,18,24,23,18,18,18,20,24,30,8,6,22,18,18,22,0,0,0,0],
      [0,21,34,38,34,32,30,28,24,26,10,6,18,23,23,20,0,2,1,1],
      [0,3,4,13,36,38,36,30,25,27,11,2,7,34,32,24,0,1,1,1]
    ],
    [
      [0,1,10,12,11,16,10,13,20,27,10,1,11,13,11,23,0,0,0,0],
      [0,4,14,24,32,33,31,26,27,28,10,2,18,30,24,27,2,2,2,4],
      [2,6,9,18,23,24,20,16,18,35,14,4,14,22,16,25,0,0,0,0],
      [0,10,26,26,20,20,20,21,26,30,12,4,25,19,20,26,0,0,1,0],
      [0,14,18,28,40,32,28,25,24,25,10,4,13,24,18,18,0,0,0,0],
      [0,6,5,32,38,39,36,30,24,26,10,4,15,34,28,23,0,0,0,0]
    ],
    [
      [0,1,9,11,9,14,8,11,17,25,14,0,6,8,6,14,0,1,0,0],
      [1,5,15,24,32,34,32,25,26,28,14,2,15,20,16,14,3,3,1,6],
      [1,6,8,18,23,24,21,17,16,32,16,3,9,16,12,18,0,0,0,1],
      [0,7,26,26,20,20,20,20,24,30,15,2,19,16,16,21,0,0,1,0],
      [0,13,17,14,39,35,28,24,23,24,12,2,6,18,16,18,0,1,0,0],
      [0,3,6,18,34,38,34,29,24,24,12,2,10,24,21,18,0,0,2,2]
    ]
  ];
  const kinds = 'pnbrqk';
  const weight = [0.45, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12, 1.5, 1.5, 1.5, 1.5];
  function cost(v, ref) {
    let sum = 0;
    for (let j = 0; j < v.length; j++) sum += weight[j] * (v[j] - ref[j]) ** 2;
    return sum;
  }
  // Coordinates can settle orientation even when only the kings and a pawn
  // remain. Compare each visible corner label only with the two possible
  // symbols at that screen location. No general OCR or stored board images.
  let referenceLetters;
  function glyph(w, h, ink) {
    let l = w,
      t = h,
      r = -1,
      b = -1,
      area = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = ink[y * w + x];
        area += a;
        if (a < 0.43) continue;
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
    const wide = r - l + 1,
      high = b - t + 1;
    if (wide < 2 || high < 4 || wide > 10 || high > 13 || area < 7 || area > 78) return null;
    const v = new Float32Array(25);
    for (let y = t; y <= b; y++)
      for (let x = l; x <= r; x++) {
        const x0 = ((x - l) * 4) / wide,
          y0 = ((y - t) * 6) / high,
          x1 = ((x - l + 1) * 4) / wide,
          y1 = ((y - t + 1) * 6) / high;
        for (let i = Math.floor(y0); i < y1; i++)
          for (let j = Math.floor(x0); j < x1; j++)
            v[4 * i + j] +=
              ink[y * w + x] *
              (Math.min(x1, j + 1) - Math.max(x0, j)) *
              (Math.min(y1, i + 1) - Math.max(y0, i));
      }
    v[24] = wide / high;
    return v;
  }
  function alphabet() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 22;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const result = {};
    for (const symbol of '12345678abcdefgh') {
      const set = (result[symbol] = []);
      for (const font of ['Arial', 'Segoe UI'])
        for (const px of [8, 10, 12, 13]) {
          ctx.clearRect(0, 0, 22, 22);
          ctx.font = 'bold ' + px + 'px ' + font;
          ctx.fillText(symbol, 3, 16);
          const data = ctx.getImageData(0, 0, 22, 22).data;
          const v = glyph(
            22,
            22,
            Array.from({ length: 22 * 22 }, (_, i) => data[4 * i + 3] / 255),
          );
          if (v) set.push(v);
        }
    }
    return result;
  }
  function readCoordinates(data, frame) {
    const palette = [0, 1].map((k) => central(frame.bg.filter((_, i) => parity(i) === k)));
    if (distance(...palette) < 100) return '';
    let white = 0,
      black = 0;
    for (let n = 0; n < 16; n++) {
      const rank = n < 8,
        i = rank ? n * 8 : 56 + n - 8;
      if (frame.changed.includes(labels[i]) || frame.checks.includes(labels[i])) continue;
      const bg = frame.bg[i],
        dir = palette[1 - parity(i)].map((a, k) => a - bg[k]);
      const length = dir[0] ** 2 + dir[1] ** 2 + dir[2] ** 2;
      if (!length) continue;
      const top = cell * (i >> 3) + (rank ? 1 : 33),
        left = cell * (i % 8) + (rank ? 1 : 37);
      const alpha = [];
      for (let y = top; y < top + 14; y++)
        for (let x = left; x < left + 10; x++) {
          const offset = 4 * (y * size + x);
          const a = data[offset] - bg[0],
            b = data[offset + 1] - bg[1],
            c = data[offset + 2] - bg[2];
          const v = Math.min(1, (a * dir[0] + b * dir[1] + c * dir[2]) / length);
          const diff = Math.abs(a - v * dir[0]) + Math.abs(b - v * dir[1]) + Math.abs(c - v * dir[2]);
          alpha.push(v > 0.15 && diff < 70 ? v : 0);
        }
      const v = glyph(10, 14, alpha);
      if (!v) continue;
      referenceLetters ??= alphabet();
      function mismatch(symbol) {
        let best = Infinity;
        for (const ref of referenceLetters[symbol]) {
          let error = 0;
          for (let k = 0; k < v.length; k++) error += (v[k] - ref[k]) ** 2;
          best = Math.min(error, best);
        }
        return best;
      }
      const a = mismatch('87654321abcdefgh'[n]),
        b = mismatch('12345678hgfedcba'[n]);
      if (Math.min(a, b) > 2.55 || Math.abs(a - b) < 0.22) continue;
      if (a < b) white++;
      else black++;
    }
    if (Math.max(white, black) < 5 || Math.abs(white - black) < 4) return '';
    return white > black ? 'w' : 'b';
  }

  function identify(data, frame, piecesOnly = false) {
    const observed = features(data, frame);
    let best = Infinity,
      chosen;
    // Pick a coherent style for this board. Cap the contribution of a
    // badly occluded square so it cannot decide the entire style.
    for (const refs of profiles) {
      const scores = observed.map((v) =>
        v ? refs.map((ref, i) => [cost(v, ref), kinds[i]]).sort((a, b) => a[0] - b[0]) : null,
      );
      let total = 0;
      for (const row of scores) if (row) total += Math.min(450, row[0][0]);
      if (total < best) {
        best = total;
        chosen = scores;
      }
    }
    let placement = '',
      balance = 0,
      home = 0;
    const uncertain = [];
    for (let i = 0; i < 64; i++) {
      const row = chosen[i];
      if (!row) {
        placement += '.';
        continue;
      }
      const [score, kind] = row[0],
        white = frame.grid[i] === 'w';
      if (score > 165 || row[1][0] - score < 62) uncertain.push(i);
      placement += white ? kind.toUpperCase() : kind;
      const rank = i >> 3;
      balance += (white ? 1 : -1) * (rank - 3.5) * (kind === 'p' ? 1.6 : 1);
      if (kind === 'k') {
        if ((white && rank === 7) || (!white && rank === 0)) home++;
        if ((white && rank === 0) || (!white && rank === 7)) home--;
      }
    }
    const bias = balance + home * 6;
    // A king can be at either end of a sparse board. Require legible
    // coordinates or a manual choice when the piece distribution is weak.
    const labelsSide = piecesOnly ? '' : readCoordinates(data, frame);
    const geometry =
      Math.abs(bias) >= 17 && observed.filter(Boolean).length >= 6 ? (bias > 0 ? 'w' : 'b') : '';
    return { placement, uncertain, side: labelsSide || geometry, labelsSide };
  }
  return { size, cell, locate, read, features, identify };
})();
