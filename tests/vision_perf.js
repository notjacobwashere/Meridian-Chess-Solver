// A/B replay. Include hot and cold caches, cursor borders, changing
// highlights, animated centers and fully unrelated board crops.
() => {
  const out = { verified: 0, runs: {} };
  const old = BaselineVision.read,
    current = BoardVision.read;
  const frames = window.testFrames;
  const sequences = {
    stable: frames.flatMap((f, i) => (i % 12 === 0 ? Array(16).fill(f) : [])),
    changed: frames,
    tracking: [],
  };
  for (let n = 0; n < frames.length; n += 12) {
    const start = frames[n],
      moved = frames[n + 2];
    const near = new Uint8ClampedArray(start);
    for (const i of [15, 31]) {
      for (let y = 0; y < 48; y++) {
        const pos = 4 * (((i >> 3) * 48 + y) * 384 + (i % 8) * 48);
        near.set(moved.subarray(pos, pos + 192), pos);
      }
    }
    const center = new Uint8ClampedArray(near);
    center[4 * ((48 + 40) * 384 + 7 * 48 + 38)] ^= 187;
    const border = new Uint8ClampedArray(near);
    for (let y = 1; y < 47; y++) {
      const j = 4 * ((3 * 48 + y) * 384 + 7 * 48 + 1);
      border[j] ^= 255;
    }
    const source = new Uint8ClampedArray(near);
    source[4 * (5 * 384 + 3)] ^= 127;
    sequences.tracking.push(
      start,
      start,
      start,
      near,
      border,
      border,
      center,
      source,
      near,
      near,
      near,
      near,
      start,
      start,
    );
  }
  function run(list, read, verify) {
    let previous = null;
    const cache = [];
    const t = performance.now();
    for (const data of list) {
      const f = read(data, previous, cache);
      if (verify) {
        if (JSON.stringify(f) !== JSON.stringify(old(data, previous))) throw Error('Vision result changed');
        out.verified++;
      }
      previous = f.grid;
    }
    return Math.round((((performance.now() - t) * 1000) / list.length) * 100) / 100;
  }
  for (const [kind, list] of Object.entries(sequences)) {
    run(list, current, true);
    const rounds = [[], []];
    for (let i = 0; i < 11; i++) {
      for (const arm of i % 2 ? [0, 1] : [1, 0]) rounds[arm].push(run(list, arm ? current : old, false));
    }
    const medians = rounds.map((values) => [...values].sort((a, b) => a - b)[5]);
    out.runs[kind] = { frames: list.length, medians_us: medians, rounds_us: rounds };
  }
  return out;
};
