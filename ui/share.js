'use strict';
// Window pixels stay in the WebView. The rules service receives square colors and optional highlighted squares.
(() => {
  const dialog = $('shareDialog'),
    video = $('capture'),
    canvas = $('surface'),
    crop = $('crop');
  const live = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const sample = document.createElement('canvas');
  sample.width = sample.height = 256;
  const ctx = sample.getContext('2d', { alpha: false, willReadFrequently: true });
  const squares = Array.from({ length: 64 }, (_, i) => files[i % 8] + (8 - Math.floor(i / 8)));
  const signature = (p) => squares.map((s) => (!p[s] ? '.' : isWhite(p[s]) ? 'w' : 'b')).join('');
  const startSig = signature(unpack(initial));
  let autoCrop = true,
    stream = null,
    rect = null,
    anchor = null,
    follow = false,
    timer = 0,
    generation = 0,
    dimensions = '',
    orientation = 'w',
    sideChoice = 'auto',
    mode = 'current',
    lastTime = -1;
  let history = new Map(),
    historyBoard = null;
  // All asynchronous work belongs to the current stream, sample and study
  // revision. A click, pause, crop or new layout invalidates earlier replies.
  let serial = 0,
    mouse = null,
    proposal = null,
    observation = null,
    setupPlan = null;
  let resumePending = false,
    held = false,
    blocked = false,
    dirtySince = 0,
    nextLocate = 0,
    retryCrop = 0;
  let connected = false;
  let orientationChoice = 'auto',
    muted = false;
  const message = (text, state = '') => {
    const el = $('shareStatus');
    if (el.textContent !== text) el.textContent = text;
    if (el.dataset.state !== state) el.dataset.state = state;
    if (el.title !== text) el.title = text;
  };
  const following = () =>
    message(mode === 'review' ? 'Following replay' : board.end ? 'Game over' : 'Following board');
  function showError(s) {
    $('shareError').textContent = s;
    show('shareError', !!s);
  }
  function discard() {
    mouse = proposal = observation = setupPlan = null;
  }
  function reset() {
    discard();
    held = false;
    dirtySince = nextLocate = 0;
  }
  function unblock() {
    if (!blocked) return;
    blocked = false;
    if (board && !waiting && game === 'study') {
      status('Ready', 'ok');
      lines();
      runButton();
    }
  }
  function syncing(reason) {
    message(reason, 'retry');
    if (blocked || waiting || !follow) return;
    blocked = true;
    invalidate();
    clearStats();
    lines();
    runButton();
  }
  function stop() {
    generation++;
    show('holdShare', false);
    mode = 'current';
    connected = false;
    orientationChoice = sideChoice = 'auto';
    muted = false;
    retryCrop = 0;
    unblock();
    history.clear();
    historyBoard = null;
    clearInterval(timer);
    follow = false;
    anchor = rect = null;
    dimensions = '';
    lastTime = -1;
    reset();
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    canvas.width = canvas.height = 1;
    ctx.clearRect(0, 0, 256, 256);
    show('sharing', false);
    show('crop', false);
    $('share').classList.remove('on');
    $('share').lastChild.textContent = 'Share window';
    $('share').setAttribute('aria-label', 'Share window');
    $('chooseShare').disabled = false;
    if (dialog.open) dialog.close();
  }
  function pause(text = 'Preview only') {
    follow = false;
    resumePending = false;
    reset();
    unblock();
    $('holdShare').textContent = connected ? 'Resume' : 'Set up';
    message(text);
  }
  window.sharingSession = {
    stop,
    get blocked() {
      return blocked;
    },
    matched(m) {
      if (
        !stream ||
        !proposal ||
        m.ticket !== proposal.ticket ||
        waiting ||
        m.revision !== revision ||
        !(follow || dialog.open)
      )
        return;
      proposal.plan = m.plan;
    },
    primary(m) {
      if (!mouse || mouse.sample !== m.sample) return;
      const frame = mouse;
      mouse = null;
      if (
        !stream ||
        !follow ||
        dialog.open ||
        muted ||
        waiting ||
        drag ||
        $('modal').open ||
        game !== 'study' ||
        frame.revision !== revision ||
        performance.now() - frame.time > 300
      )
        return;
      if (m.down) {
        held = true;
        discard();
        dirtySince = 0;
        message('Waiting for drop', 'drag');
        return;
      }
      if (held) {
        // Begin a new stability window on release, even if the piece has
        // remained motionless over a legal square for several seconds.
        reset();
        message('Checking move');
      }
      followFrame(frame, performance.now());
    },
    sideChanged(side) {
      if (stream) sideChoice = side;
    },
    manualChange: () => {
      if (follow) pause('Board changed · Resume');
    },
  };
  function setup() {
    if (!board || waiting || game !== 'study') return;
    showError('');
    show('shareIntro', !stream);
    show('shareSetup', !!stream);
    $('shareHead').textContent = stream ? 'Shared window' : 'Share a window';
    if (stream) {
      pause();
      $('syncStart').querySelector('[value=review]').disabled = !board.moves.length;
      $('syncStart').value = mode === 'review' && board.moves.length ? 'review' : 'auto';
      $('shareSide').value = sideChoice;
      $('orientation').value = orientationChoice;
      $('follow').disabled = true;
      $('matchHint').textContent = 'Select the eight-by-eight board.';
    }
    if (!dialog.open) dialog.showModal();
    if (stream) frame(true);
  }
  $('share').onclick = $('expandShare').onclick = setup;
  $('findBoard').onclick = () => {
    discard();
    anchor = null;
    rect = null;
    autoCrop = true;
    paintRect();
    frame(true);
  };
  $('holdShare').onclick = () => {
    if (follow) {
      pause('Tracking paused');
      invalidate();
      clearStats();
      lines();
      status('Paused');
      runButton();
      return;
    }
    // Resuming after a pause also runs the automatic matcher. Do not require
    // the user to enter a bot reply manually just to get out of a mismatch.
    if (!connected || !rect || !stream || video.readyState < 2 || muted || waiting) {
      setup();
      return;
    }
    begin();
    resumePending = true;
    frame(true);
  };
  $('importShared').onclick = () => {
    dialog.close();
    transfer(true);
    $('modal').addEventListener(
      'close',
      () => {
        if (!stream || game !== 'study') return;
        mode = board.moves.length ? 'review' : 'current';
        setup();
      },
      { once: true },
    );
  };
  $('shareClose').onclick = $('previewOnly').onclick = () => dialog.close();
  $('endShare').onclick = $('stopCapture').onclick = stop;
  dialog.addEventListener('close', () => {
    if (!stream) {
      generation++;
      $('chooseShare').disabled = false;
    }
    anchor = null;
    if (!follow) discard();
    canvas.width = canvas.height = 1;
  });
  window.addEventListener('pagehide', stop);
  $('chooseShare').onclick = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showError('Window sharing needs a current Microsoft Edge WebView2 runtime.');
      return;
    }
    const id = ++generation;
    $('chooseShare').disabled = true;
    showError('');
    try {
      const selected = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'window', frameRate: { ideal: 10, max: 15 } },
        audio: false,
        monitorTypeSurfaces: 'exclude',
        selfBrowserSurface: 'exclude',
        systemAudio: 'exclude',
        surfaceSwitching: 'exclude',
      });
      const track = selected.getVideoTracks()[0];
      if (id !== generation || !dialog.open || !track || track.getSettings().displaySurface === 'monitor') {
        selected.getTracks().forEach((t) => t.stop());
        if (id === generation) showError('Choose just the Chess.com window, rather than a whole monitor.');
        return;
      }
      stream = selected;
      track.onended = () => {
        if (id === generation) {
          stop();
          toast('Window sharing ended.');
        }
      };
      track.onmute = () => {
        if (id !== generation) return;
        muted = true;
        reset();
        $('follow').disabled = true;
        if (follow) syncing('Waiting for window');
      };
      track.onunmute = () => {
        if (id !== generation) return;
        muted = false;
        reset();
        frame(true);
      };
      muted = !!track.muted;
      video.srcObject = stream;
      show('sharing', true);
      show('holdShare', true);
      $('share').classList.add('on');
      $('share').lastChild.textContent = 'Sharing';
      $('share').setAttribute('aria-label', 'Manage shared window');
      await video.play();
      if (id !== generation) return;
      orientation = prefs.flip ? 'b' : 'w';
      setup();
      timer = setInterval(() => frame(false), 110);
    } catch (err) {
      if (id !== generation) return;
      if (stream) {
        stop();
        toast('Could not open this window. Try another one.');
        return;
      }
      showError(
        err.name === 'NotAllowedError' || err.name === 'AbortError'
          ? 'No window was shared.'
          : 'Could not share this window. Try a visible browser window or update WebView2.',
      );
    } finally {
      if (id === generation) $('chooseShare').disabled = false;
    }
  };
  function point(e) {
    const box = canvas.getBoundingClientRect();
    return [
      (Math.max(0, Math.min(box.width, e.clientX - box.left)) * canvas.width) / box.width,
      (Math.max(0, Math.min(box.height, e.clientY - box.top)) * canvas.height) / box.height,
    ];
  }
  function paintRect() {
    show('crop', !!rect);
    if (!rect) return;
    const [x, y, d] = rect;
    Object.assign(crop.style, {
      left: (x * 100) / canvas.width + '%',
      top: (y * 100) / canvas.height + '%',
      width: (d * 100) / canvas.width + '%',
      height: (d * 100) / canvas.height + '%',
    });
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    discard();
    canvas.setPointerCapture(e.pointerId);
    anchor = point(e);
    rect = null;
    paintRect();
    $('follow').disabled = true;
  };
  canvas.onpointermove = (e) => {
    if (!anchor) return;
    const [x, y] = point(e),
      [a, b] = anchor;
    const d = Math.min(Math.abs(x - a), Math.abs(y - b));
    rect = [x < a ? a - d : a, y < b ? b - d : b, d];
    paintRect();
  };
  canvas.onpointerup = (e) => {
    if (!anchor) return;
    canvas.onpointermove(e);
    anchor = null;
    if (!rect || rect[2] < 112) {
      rect = null;
      autoCrop = true;
    }
    paintRect();
    frame(true);
  };
  canvas.onpointercancel = () => {
    anchor = null;
    rect = null;
    paintRect();
  };
  $('orientation').onchange = $('syncStart').onchange = () => {
    discard();
    $('follow').disabled = true;
    frame(true);
  };
  $('shareSide').onchange = () => frame(true);
  // Repeated, equally spaced transitions on both axes suggest a board.
  // Confirm the alternating background on at least 48 squares before offering a crop.
  function locate() {
    const w = canvas.width,
      h = canvas.height;
    if (Math.min(w, h) < 112) return null;
    const pixels = live.getImageData(0, 0, w, h).data;
    function axes(length, lines, step, stride) {
      const votes = new Map();
      for (let j = 1; j < lines; j += 3) {
        let prev = j * stride,
          last = -4;
        const edges = [];
        for (let i = 1; i < length; i++) {
          const n = prev + step;
          const gradient =
            Math.abs(pixels[n] - pixels[prev]) +
            Math.abs(pixels[n + 1] - pixels[prev + 1]) +
            Math.abs(pixels[n + 2] - pixels[prev + 2]);
          if (gradient > 62) {
            if (i > last + 2) edges.push(i);
            last = i;
          }
          prev = n;
        }
        for (let i = 0; i + 5 < edges.length; i++) {
          const cell = (edges[i + 5] - edges[i]) / 5;
          if (cell < 14 || cell * 8 > Math.min(w, h) + 5) continue;
          let regular = true;
          for (let k = 1; k < 5; k++) if (Math.abs(edges[i + k] - edges[i] - k * cell) > 2) regular = false;
          if (!regular) continue;
          for (let offset = 0; offset <= 3; offset++) {
            const start = edges[i] - offset * cell;
            if (start < -3 || start + 8 * cell > length + 3) continue;
            const key = Math.round(start / 3) + '/' + Math.round(cell);
            const v = votes.get(key) || [0, 0, 0];
            v[0] += start;
            v[1] += cell;
            v[2]++;
            votes.set(key, v);
          }
        }
      }
      return [...votes.values()]
        .sort((a, b) => b[2] - a[2])
        .slice(0, 12)
        .map(([a, b, c]) => [Math.max(0, a / c), b / c]);
    }
    const xs = axes(w, h, 4, w * 4),
      ys = axes(h, w, w * 4, 4);
    let best = null,
      score = 0;
    for (const [x, a] of xs)
      for (const [y, b] of ys) {
        if (Math.abs(a - b) > 1.2) continue;
        const d = Math.min(4 * (a + b), w - x, h - y),
          bg = [[], []];
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++) {
            const n = 4 * (w * Math.floor(y + ((r + 0.2) * d) / 8) + Math.floor(x + ((c + 0.9) * d) / 8));
            bg[(r + c) % 2].push([pixels[n], pixels[n + 1], pixels[n + 2]]);
          }
        const median = bg.map((group) =>
          [0, 1, 2].map((ch) => group.map((rgb) => rgb[ch]).sort((u, v) => u - v)[16]),
        );
        const distance = (u, v) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) + Math.abs(u[2] - v[2]);
        if (distance(median[0], median[1]) < 67) continue;
        const hits = bg.reduce((n, g, i) => n + g.filter((p) => distance(p, median[i]) < 55).length, 0);
        if (hits >= 48 && hits * d > score) {
          best = [x, y, d];
          score = hits * d;
        }
      }
    return best;
  }
  // Each cell is sampled away from coordinates, highlights and the board rim.
  // First test for an outline or contrasting fill, then estimate piece color.
  function readGrid(region, side, detail = null) {
    const backgrounds = [];
    const [x, y, d] = region,
      scale = video.videoWidth / Math.round(video.videoWidth * Math.min(1, 1200 / video.videoWidth));
    ctx.drawImage(video, x * scale, y * scale, d * scale, d * scale, 0, 0, 256, 256);
    const pixels = ctx.getImageData(0, 0, 256, 256).data;
    let sig = '';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const offset = (r * 32 * 256 + c * 32) * 4;
        const corners = [3 * 256 + 3, 3 * 256 + 28, 28 * 256 + 3, 28 * 256 + 28].map((n) => offset + n * 4);
        const bg = [0, 1, 2].map((k) => corners.map((n) => pixels[n + k]).sort((a, b) => a - b)[1]);
        if (detail) backgrounds.push(bg);
        // Compare the central fill separately from the outline. A white pawn
        // on a dark tile can otherwise have more dark pixels than light ones.
        const floor = Math.max(...bg) < 90 ? 24 : 49;
        let contrast = 0,
          light = 0,
          dark = 0,
          ink = 0;
        for (let j = 5; j < 27; j++)
          for (let i = 6; i < 26; i++) {
            const n = offset + 4 * (256 * j + i),
              a = pixels[n],
              b = pixels[n + 1],
              v = pixels[n + 2];
            const delta = Math.max(Math.abs(a - bg[0]), Math.abs(b - bg[1]), Math.abs(v - bg[2]));
            if (delta > floor) {
              contrast++;
              if (Math.min(a, b, v) > 155 || Math.max(a, b, v) < 143 || Math.abs(a - v) < 40) ink++;
            }
            if (i >= 13 && i < 19 && j >= 11 && j < 25) {
              const l = (a + 2 * b + v) / 4;
              if (l > 170) light++;
              if (l < 120) dark++;
            }
          }
        sig += contrast < 34 || ink < 12 ? '.' : light > dark ? 'w' : 'b';
      }
    if (detail) detail.mark = highlight(backgrounds, sig);
    return side === 'b' ? reverse(sig) : sig;
  }
  // Compare each square with the median background for its parity. The
  // last move can disambiguate e.g. 1.f4 b6 from 1.f3 b6 2.f4. Never use
  // a lone selection, a check overlay or a set of legal dots as a mark.
  function highlight(bg, grid) {
    const parity = (i) => ((i >> 3) + i) % 2;
    const median = [0, 1].map((k) => {
      const group = bg.filter((_, i) => parity(i) === k);
      return [0, 1, 2].map((ch) => group.map((rgb) => rgb[ch]).sort((a, b) => a - b)[16]);
    });
    const changed = [];
    for (let i = 0; i < 64; i++) {
      const delta = bg[i].map((v, ch) => v - median[parity(i)][ch]);
      const max = Math.max(...delta.map(Math.abs));
      if (max > 30 && delta.reduce((s, n) => s + Math.abs(n), 0) > 50) changed.push(i);
    }
    if (changed.length !== 2) return '';
    const from = changed.find((i) => grid[i] === '.'),
      to = changed.find((i) => grid[i] !== '.');
    return from == null || to == null ? '' : squares[from] + squares[to];
  }
  const reverse = (grid) => [...grid].reverse().join('');
  const oriented = (grid, side) => (side === 'b' ? reverse(grid) : grid);
  function sampleBoard() {
    const frame = {};
    frame.grid = readGrid(rect, 'w', frame);
    frame.signature = frame.grid + frame.mark;
    return frame;
  }
  // Build color layouts from already validated UCI moves. The PGN retains
  // turn, clocks, castling rights, annotations and the exact piece types.
  function advance(p, move) {
    const from = move.slice(0, 2),
      to = move.slice(2, 4),
      kind = p[from].toLowerCase();
    if (kind === 'p' && from[0] !== to[0] && !p[to]) delete p[to[0] + from[1]];
    if (kind === 'k' && Math.abs(files.indexOf(from[0]) - files.indexOf(to[0])) === 2) {
      const rook = (to[0] === 'g' ? 'h' : 'a') + from[1];
      p[(to[0] === 'g' ? 'f' : 'd') + from[1]] = p[rook];
      delete p[rook];
    }
    p[to] = move[4] ? (isWhite(p[from]) ? move[4].toUpperCase() : move[4]) : p[from];
    delete p[from];
    return signature(p);
  }
  function replayIndex(sig) {
    if (historyBoard !== board.moves) {
      history.clear();
      const pos = unpack(board.root);
      function record(key, index) {
        history.set(key, history.has(key) ? -1 : index);
      }
      record(signature(pos), 0);
      board.moves.forEach((m, i) => record(advance(pos, m.uci), i + 1));
      historyBoard = board.moves;
    }
    return history.get(sig);
  }
  const colorName = (side) => (side === 'w' ? 'White' : 'Black');
  function displayOrientation(side) {
    const label = side ? colorName(side) : '';
    const orientationText = side ? 'Auto · ' + label : 'Auto';
    const sideText = side ? 'Bottom · ' + label : 'Bottom player';
    const first = $('orientation').options[0],
      second = $('shareSide').options[0];
    if (first.text !== orientationText) first.text = orientationText;
    if (second.text !== sideText) second.text = sideText;
  }
  function matchPlan(frame, source, choice, setup) {
    const sides = choice === 'auto' ? [orientation, orientation === 'w' ? 'b' : 'w'] : [choice];
    const current = signature(pieces);
    for (const side of sides) {
      const sig = oriented(frame.grid, side);
      const result = { status: 'match', orientation: side, moves: [], at: board.ply };
      if (source === 'new') {
        if (sig === startSig) return { ...result, fresh: true };
      } else if (source === 'review') {
        const at = replayIndex(sig);
        if (at >= 0) return { ...result, at };
        if (at === -1) return { status: 'repeated' };
      } else if (sig === current) {
        return result;
      }
    }
    if (source === 'review' || source === 'new') return { status: 'unmatched' };
    if (source === 'auto' && setup) {
      for (const side of sides) {
        const sig = oriented(frame.grid, side);
        if (sig === startSig) {
          return { status: 'match', orientation: side, at: 0, moves: [], fresh: board.root !== initial };
        }
        const at = replayIndex(sig);
        if (at >= 0) return { status: 'match', orientation: side, at, moves: [] };
      }
    }
    const id = [revision, frame.signature, choice, source, setup].join('/');
    if (proposal?.id !== id || (!proposal.plan && performance.now() - proposal.time > 1500)) {
      proposal = { id, time: performance.now(), ticket: ++serial };
      send('match', {
        ticket: proposal.ticket,
        revision,
        grid: frame.grid,
        mark: frame.mark,
        orientation: choice,
        setup: setup && source === 'auto',
      });
    }
    return proposal.plan || { status: 'waiting' };
  }
  function begin() {
    reset();
    connected = true;
    follow = true;
    $('holdShare').textContent = 'Pause';
    following();
  }
  function setView(side) {
    orientation = side;
    prefs.flip = side === 'b';
    prefs.side = sideChoice === 'auto' ? side : sideChoice;
    save();
  }
  function applyPlan(plan, frame, connecting = false) {
    resumePending = false;
    const changedSide = orientation !== plan.orientation;
    const correcting = plan.at < board.ply && mode !== 'review' && !plan.fresh;
    const relocked = blocked;
    const changed = plan.fresh || plan.at !== board.ply || plan.moves.length;
    reset();
    unblock();
    if (connecting || changedSide) setView(plan.orientation);
    if (changed) {
      const action = plan.fresh ? 'new' : plan.moves.length ? 'synchronize' : 'jump';
      const data = plan.fresh
        ? {}
        : plan.moves.length
          ? {
              at: plan.at,
              moves: plan.moves,
              grid: oriented(frame.grid, plan.orientation),
            }
          : { ply: plan.at };
      change(
        action,
        data,
        () => {
          if (follow) {
            following();
            if (correcting) toast(plan.moves.length ? 'Board corrected · ' + plan.label : 'Board restored');
            else if (relocked) toast('Board matched again');
          }
        },
        true,
      );
    } else {
      following();
      if (connecting || changedSide) {
        selected = null;
        draw();
        gauge(result?.rows?.[0]);
        chooseSide(prefs.side, true);
      } else if (relocked && prefs.auto && !busy && !result && !skipTurn() && !board.end) start();
    }
  }
  function unchanged() {
    const resume = blocked || resumePending;
    resumePending = false;
    if (observation || held || blocked || dirtySince || proposal || mouse) reset();
    unblock();
    following();
    if (resume && prefs.auto && !busy && !result && !skipTurn() && !board.end) start();
  }
  function followFrame(frame, now) {
    if (oriented(frame.grid, orientation) === signature(pieces)) {
      unchanged();
      return;
    }
    if (!dirtySince) dirtySince = now;
    if (frame.signature !== observation?.signature) {
      observation = { signature: frame.signature, since: now, ticks: 0 };
      proposal = null;
    }
    observation.ticks++;
    const elapsed = now - observation.since;
    if (!blocked) message('Checking move');
    if (observation.ticks >= 2 && elapsed >= 75) {
      const plan = matchPlan(frame, mode, orientationChoice, false);
      const correction = plan.status === 'match' && plan.at < board.ply && mode !== 'review';
      const settle = correction ? 430 : mode === 'review' ? 150 : 235;
      // A legal shape is insufficient. Require separate observations over
      // time after release, and never commit from a backend callback alone.
      if (plan.status === 'match' && observation.ticks >= 3 && elapsed >= settle) {
        if (sampleBoard().signature !== frame.signature) {
          discard();
          return;
        }
        applyPlan(plan, frame);
        return;
      }
      if (elapsed > 950 && plan.status === 'ambiguous') {
        syncing('Multiple matches · Checking');
      } else if (elapsed > 950 && plan.status === 'repeated') {
        syncing('Repeated position · Checking');
      }
    }
    if (now - dirtySince > 1250 && !blocked) syncing('Position mismatch · Retrying');
    if (now - dirtySince > 700 && now >= nextLocate) {
      nextLocate = now + 1400;
      relocate();
    }
  }
  function drawSource() {
    const f = Math.min(1, 1200 / video.videoWidth);
    const width = Math.round(video.videoWidth * f),
      height = Math.round(video.videoHeight * f);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      paintRect();
    }
    live.drawImage(video, 0, 0, width, height);
  }
  function relocate() {
    drawSource();
    const box = locate();
    canvas.width = canvas.height = 1;
    if (!box) return false;
    if (!rect || box.some((v, i) => Math.abs(v - rect[i]) > 2)) {
      // Changing the crop only restarts the observation period. A location
      // found by edge detection is never in itself permission to apply a move.
      rect = box;
      discard();
    }
    return true;
  }
  function setupGrid() {
    drawSource();
    if (anchor) return;
    const now = performance.now();
    if (!rect && (autoCrop || now >= retryCrop)) {
      rect = locate();
      autoCrop = false;
      retryCrop = now + 1100;
      paintRect();
    }
    const source = $('syncStart').value;
    const choice = $('orientation').value;
    const frame = rect ? sampleBoard() : null;
    const plan = frame ? matchPlan(frame, source, choice, true) : null;
    const matched = plan?.status === 'match';
    displayOrientation(matched ? plan.orientation : choice === 'auto' ? null : choice);
    setupPlan = matched ? { frame, plan } : null;
    $('follow').disabled = !matched || muted;
    let hint;
    if (muted) hint = 'Waiting for the shared window to become visible.';
    else if (!rect) hint = 'Looking for a board. Drag over all 64 squares to select it.';
    else if (plan.status === 'waiting') hint = 'Matching the position…';
    else if (plan.status === 'repeated')
      hint = 'This position repeats. Pick it in Moves, then use Current position.';
    else if (plan.status === 'ambiguous')
      hint = 'More than one move sequence fits. Show the last move or import a matching FEN.';
    else if (!matched && source === 'new') hint = 'New game needs the starting position. Try Auto match.';
    else if (!matched && source === 'review')
      hint = 'No matching move in this line. Load the game PGN or choose Auto match.';
    else if (!matched)
      hint = 'Looking for a match. Check the outline, show the last move, or import a FEN or PGN.';
    else if (plan.fresh) hint = 'Starting position found. Following replaces the current study.';
    else if (plan.moves.length)
      hint =
        (plan.at < board.ply ? 'Correct to ' : 'Catch up to ') + plan.label + ' · Existing lines are kept.';
    else if (plan.at !== board.ply || source === 'review') {
      const last = board.moves[plan.at - 1];
      hint =
        'Matched ' +
        (last ? 'after ' + last.num + (last.white ? '. ' : '... ') + last.san : 'the starting position') +
        '.';
    } else hint = 'Position matched. ' + colorName(plan.orientation) + ' is at the bottom.';
    const el = $('matchHint');
    if (el.textContent !== hint) el.textContent = hint;
    el.dataset.state = matched || plan?.status === 'waiting' ? 'ok' : 'warning';
  }
  function frame(force) {
    if (!stream || video.readyState < 2 || !video.videoWidth || muted) return;
    const size = video.videoWidth + 'x' + video.videoHeight;
    if (dimensions !== size) {
      dimensions = size;
      reset();
      rect = null;
      anchor = null;
      autoCrop = true;
      paintRect();
      if (follow) message('Finding board');
    }
    if (!dialog.open && !follow) return;
    if (dialog.open) {
      if (force || lastTime !== video.currentTime || proposal || !rect) setupGrid();
      lastTime = video.currentTime;
      return;
    }
    if (waiting || drag || $('modal').open || game !== 'study') {
      reset();
      return;
    }
    const now = performance.now();
    if (!rect) {
      if (!dirtySince) dirtySince = now;
      if (now >= nextLocate) {
        nextLocate = now + 1000;
        relocate();
      }
      if (!rect) {
        if (now - dirtySince > 1000) syncing('Finding board · Retrying');
        return;
      }
    }
    if (mouse && now - mouse.time < 350) return;
    if (mouse && now - mouse.time >= 350) {
      // Never apply an unchecked frame if the host is unavailable.
      discard();
      syncing('Waiting for drag check');
    }
    const frame = sampleBoard();
    if (oriented(frame.grid, orientation) === signature(pieces) && !held) {
      unchanged();
      return;
    }
    mouse = { ...frame, revision, time: now, sample: ++serial };
    window.chrome.webview.postMessage('primary:' + mouse.sample);
  }
  $('follow').onclick = () => {
    if (!stream || !rect || waiting || video.readyState < 2 || stream.getVideoTracks()[0]?.muted) return;
    // Re-read on click. A proposal for an earlier crop can never be reused.
    frame(true);
    if ($('follow').disabled || !setupPlan) return;
    const { plan, frame: sample } = setupPlan;
    mode = $('syncStart').value === 'review' ? 'review' : 'current';
    orientationChoice = $('orientation').value;
    sideChoice = $('shareSide').value;
    dialog.close();
    begin();
    applyPlan(plan, sample, true);
  };
})();
