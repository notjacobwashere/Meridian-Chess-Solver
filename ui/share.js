'use strict';
// Window pixels stay in the WebView. The rules service receives square colors and optional highlighted squares.
(() => {
  const dialog = $('shareDialog'),
    video = $('capture'),
    canvas = $('surface'),
    crop = $('crop');
  const live = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const sample = document.createElement('canvas');
  sample.width = sample.height = BoardVision.size;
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
  let baseline = null,
    heldFrame = null,
    waitForNew = null;
  let scanKey = '',
    scanSince = 0,
    manualCrop = false,
    nextPreviewLocate = 0;
  let idleSequence = 0,
    idleUntil = 0;
  // getVideoPlaybackQuality advances when the decoder receives a frame.
  // Time alone cannot tell whether the captured window is still repainting.
  const sequence = () => video.getVideoPlaybackQuality?.().totalVideoFrames || 0;
  function clearReview() {
    scanKey = '';
    scanSince = 0;
    CapturedPosition.hide();
  }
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
    heldFrame = waitForNew = null;
    dirtySince = nextLocate = idleUntil = 0;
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
    baseline = null;
    manualCrop = false;
    autoCrop = true;
    nextPreviewLocate = 0;
    clearReview();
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
    ctx.clearRect(0, 0, BoardVision.size, BoardVision.size);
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
        heldFrame = { seq: frame.seq, signature: frame.signature };
        discard();
        dirtySince = 0;
        message('Waiting for drop', 'drag');
        return;
      }
      if (held) {
        // Begin a new stability window on release, even if the piece has
        // remained motionless over a legal square for several seconds.
        const last = heldFrame;
        reset();
        waitForNew = last;
        message('Checking move');
        // This was captured before the host confirmed button-up.
        // It may be the last hovering frame even on a fast machine.
        return;
      }
      if (waitForNew) {
        if (waitForNew.seq > 0 && frame.seq === waitForNew.seq && frame.signature === waitForNew.signature)
          return;
        waitForNew = null;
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
    clearReview();
    manualCrop = false;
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
    clearReview();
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
    manualCrop = !!rect && rect[2] >= 112;
    clearReview();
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
    clearReview();
    discard();
    $('follow').disabled = true;
    frame(true);
  };
  $('shareSide').onchange = () => frame(true);
  function locate() {
    return BoardVision.locate(live, canvas.width, canvas.height);
  }
  const reverse = (grid) => [...grid].reverse().join('');
  const oriented = (grid, side) => (side === 'b' ? reverse(grid) : grid);
  function sampleBoard() {
    const [x, y, d] = rect,
      size = BoardVision.size;
    const scale = video.videoWidth / Math.min(video.videoWidth, 1200);
    const sy = video.videoHeight / Math.round(video.videoHeight / scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, x * scale, y * sy, d * scale, d * sy, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    const frame = BoardVision.read(data, !dialog.open && baseline?.grid);
    frame.signature = [frame.grid, frame.mark, frame.changed.join(''), frame.hints, frame.hover].join(':');
    frame.seq = sequence();
    // Never hold a frame across a native/WebView callback.
    if (dialog.open) frame.pixels = data;
    return frame;
  }
  function rememberFrame(frame) {
    baseline = { grid: frame.grid, mark: frame.mark, changed: frame.changed };
  }
  function inMotion(frame, base) {
    // A selected source, legal destination dots and an unpaired tint
    // are not a completed move. Last move colors can persist during a drag.
    if (frame.hints || frame.hover) return true;
    if (!frame.mark && frame.changed.length) {
      if (
        !base ||
        frame.changed.some((s) => frame.grid[squares.indexOf(s)] === '.' || !base.changed.includes(s))
      )
        return true;
    }
    return !!(base && base.mark && base.mark === frame.mark && frame.grid !== base.grid);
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
    const correcting = plan.at < board.ply && mode !== 'review' && !plan.fresh && !plan.snapshot;
    const relocked = blocked;
    const changed = plan.snapshot || plan.fresh || plan.at !== board.ply || plan.moves.length;
    rememberFrame(frame);
    reset();
    unblock();
    if (connecting || changedSide) setView(plan.orientation);
    if (changed) {
      if (plan.snapshot || plan.fresh)
        store('beforeCapture', {...snapshot(),branches});
      const action = plan.snapshot ? 'fen' : plan.fresh ? 'new' : plan.moves.length ? 'synchronize' : 'jump';
      const data = plan.snapshot
        ? { text: plan.fen }
        : plan.fresh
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
    const flipped =
      orientationChoice === 'auto' &&
      oriented(frame.grid, orientation === 'w' ? 'b' : 'w') === signature(pieces);
    if (mode !== 'review' && !flipped && inMotion(frame, baseline)) {
      // Discard every proposal predating a selection, even if Windows did
      // not report a press (e.g. a touch drag or a delayed captured frame).
      discard();
      message('Waiting for drop', 'drag');
      if (!dirtySince) dirtySince = now;
      if (now - dirtySince > 1700 && now >= nextLocate) {
        nextLocate = now + 1600;
        if (!manualCrop) relocate();
      }
      if (now - dirtySince > 3500 && !blocked) syncing('Waiting for clear board');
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
      const settle = mode === 'review' ? 150 : flipped ? 235 : correction ? 530 : frame.mark ? 215 : 505;
      const samples = frame.mark || flipped || mode === 'review' ? 3 : 4;
      // A legal shape is insufficient. Require separate observations over
      // time after release, and never commit from a backend callback alone.
      if (plan.status === 'match' && observation.ticks >= samples && elapsed >= settle) {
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
    if (!manualCrop && now - dirtySince > 700 && now >= nextLocate) {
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
    let frame = rect ? sampleBoard() : null;
    if (
      frame &&
      !manualCrop &&
      now >= nextPreviewLocate &&
      (frame.boardContrast < 60 ||
        !frame.grid.includes('w') ||
        !frame.grid.includes('b') ||
        (!setupPlan && proposal?.plan?.status === 'unmatched'))
    ) {
      nextPreviewLocate = now + 1250;
      const fresh = locate();
      if (fresh && fresh.some((v, i) => Math.abs(v - rect[i]) > 2)) {
        rect = fresh;
        discard();
        clearReview();
        paintRect();
        frame = sampleBoard();
      }
    }
    const transient = frame && source !== 'review' && inMotion(frame, null);
    let plan = !frame
      ? null
      : transient
        ? { status: 'moving' }
        : source === 'scan'
          ? { status: 'unmatched' }
          : matchPlan(frame, source, choice, true);
    const canRead =
      frame &&
      ['auto', 'scan'].includes(source) &&
      ['unmatched', 'ambiguous', 'incomplete', 'repeated'].includes(plan.status) &&
      frame.boardContrast >= 60 &&
      frame.grid.includes('w') &&
      frame.grid.includes('b');
    if (canRead) {
      const key = [frame.signature, source, choice, revision].join('/');
      if (key !== scanKey) {
        clearReview();
        scanKey = key;
        scanSince = now;
      }
      if (now - scanSince >= 320) plan = CapturedPosition.review(key, frame.pixels, frame, choice);
      else plan = { status: 'reading' };
    } else if (scanKey) clearReview();
    if (frame) delete frame.pixels;
    const matched = plan?.status === 'match';
    displayOrientation(plan?.orientation || (choice === 'auto' ? null : choice));
    setupPlan = matched ? { frame, plan } : null;
    $('follow').disabled = !matched || muted;
    let hint;
    if (muted) hint = 'Waiting for the shared window to become visible.';
    else if (!rect) hint = 'Looking for a board. Drag over all 64 squares to select it.';
    else if (plan.snapshot) hint = plan.hint;
    else if (plan.status === 'moving') hint = 'Release the piece and clear any selected square.';
    else if (plan.status === 'reading') hint = 'Reading pieces…';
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
      manualCrop = false;
      nextPreviewLocate = 0;
      clearReview();
      paintRect();
      if (follow) message('Finding board');
    }
    if (!dialog.open && !follow) return;
    if (dialog.open) {
      if (force || lastTime !== video.currentTime || proposal || scanKey || !rect) setupGrid();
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
    // Skip repeated decoding only when a stable position is already in
    // sync. Pending moves and Windows button checks always see fresh samples.
    if (
      !force &&
      !held &&
      !blocked &&
      !waitForNew &&
      !dirtySince &&
      !resumePending &&
      idleSequence &&
      now < idleUntil &&
      sequence() === idleSequence
    )
      return;
    const frame = sampleBoard();
    if (oriented(frame.grid, orientation) === signature(pieces) && !held) {
      idleSequence = frame.seq;
      idleUntil = now + 430;
      if ((!baseline || (frame.mark && frame.mark !== baseline.mark)) && !inMotion(frame, null))
        rememberFrame(frame);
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
    if (plan.snapshot) {
      const latest = sampleBoard();
      if (latest.signature !== sample.signature || !CapturedPosition.same(latest.pixels, latest)) {
        clearReview();
        discard();
        $('follow').disabled = true;
        $('matchHint').textContent = 'Position changed. Reading again…';
        return;
      }
    }
    mode = $('syncStart').value === 'review' ? 'review' : 'current';
    orientationChoice = $('orientation').value;
    sideChoice = $('shareSide').value;
    dialog.close();
    begin();
    applyPlan(plan, sample, true);
  };
})();
