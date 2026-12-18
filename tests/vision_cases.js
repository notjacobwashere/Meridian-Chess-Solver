// No window sharing or third-party images. Use the app's own original artwork.
async () => {
  const icons = {};
  for (const id of 'pnbrqkPNBRQK') {
    const im = new Image();
    im.src =
      'data:image/svg+xml,' +
      encodeURIComponent(
        piece(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" '),
      );
    await im.decode();
    icons[id] = im;
  }
  const boards = [
    initial,
    'rnbqkbnr/p1ppppp1/1p6/7p/4PP2/8/PPPP2PP/RNBQKBNR',
    'r1bq1rk1/4bppp/p2p1n2/npp1p3/4P3/2P2N1P/PPBP1PP1/RNBQR1K1',
    'r2k1bnr/p1pp1Bpp/1p6/4N1q1/3p4/2P5/PP2QPbP/RN2K2R',
    '8/5k2/8/2K5/8/4P3/2R5/8',
    '8/5k2/8/2K5/8/4P3/2R5/8', // Same sparse position with visible coordinates.
  ];
  const themes = [
    ['#ebecd0', '#739552'],
    ['#f0d9b5', '#b58863'],
    ['#dee3e6', '#8ca2ad'],
  ];
  const source = document.createElement('canvas'),
    sample = document.createElement('canvas');
  const live = source.getContext('2d', { willReadFrequently: true }),
    ctx = sample.getContext('2d', { willReadFrequently: true });
  const size = (sample.width = sample.height = BoardVision.size);
  const errors = [],
    times = [];
  let count = 0;
  for (const edge of [320, 517, 792]) {
    source.width = edge + 274;
    source.height = edge + 121;
    const x = 84,
      y = 53;
    for (const [theme, palette] of themes.entries())
      for (const [index, position] of boards.entries())
        for (const flip of [false, true]) {
          const pieces = unpack(position);
          let truth = '';
          live.fillStyle = '#252525';
          live.fillRect(0, 0, source.width, source.height);
          live.fillStyle = '#474747';
          live.fillRect(x - 19, y - 19, edge + 38, edge + 38);
          for (let i = 0; i < 64; i++) {
            const r = i >> 3,
              c = i % 8;
            const label = files[flip ? 7 - c : c] + (flip ? r + 1 : 8 - r);
            const id = pieces[label];
            truth += id || '.';
            live.fillStyle = palette[(r + c) % 2];
            const tile = edge / 8,
              left = x + c * tile,
              top = y + r * tile;
            live.fillRect(left, top, tile + 0.5, tile + 0.5);
            if (index === 1 && 'h7h5'.includes(label)) {
              live.fillStyle = 'rgba(250,255,25,.58)';
              live.fillRect(left, top, tile + 0.5, tile + 0.5);
            }
            if (id) live.drawImage(icons[id], left, top, tile, tile);
            if (index === 5 && (c === 0 || r === 7)) {
              live.fillStyle = palette[1 - ((r + c) % 2)];
              live.font = 'bold ' + Math.round(tile * 0.22) + 'px Arial';
              if (c === 0) live.fillText(label[1], left + tile * 0.048, top + tile * 0.265);
              if (r === 7) live.fillText(label[0], left + tile * 0.806, top + tile * 0.91);
            }
          }
          const key = [edge, theme, index, flip];
          count++;
          const box = BoardVision.locate(live, source.width, source.height);
          if (!box || box.some((k, i) => Math.abs([x, y, edge][i] - k) > 2.5)) {
            errors.push([key, 'crop', box]);
            continue;
          }
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(source, ...box, box[2], 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;
          const start = performance.now();
          const frame = BoardVision.read(data);
          times.push(performance.now() - start);
          const reading = BoardVision.identify(data, frame);
          if (reading.placement !== truth) errors.push([key, 'pieces', truth, reading.placement]);
          if (index < 4 && reading.side !== (flip ? 'b' : 'w'))
            errors.push([key, 'orientation', reading.side]);
          if (index === 4 && reading.side) errors.push([key, 'sparse orientation']);
          if (index === 5 && reading.labelsSide !== (flip ? 'b' : 'w'))
            errors.push([key, 'corner labels', reading.labelsSide]);
          if (index === 1 && frame.mark !== (flip ? 'a2a4' : 'h7h5'))
            errors.push([key, 'highlight', frame.mark]);
          if (frame.hints || frame.hover) errors.push([key, 'false drag']);
        }
  }
  live.fillStyle = '#252525';
  live.fillRect(0, 0, source.width, source.height);
  if (BoardVision.locate(live, source.width, source.height)) errors.push(['empty screen']);
  return { count, errors, ms: times.sort((a, b) => a - b)[Math.floor(times.length / 2)] };
};
