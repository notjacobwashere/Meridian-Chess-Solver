'use strict';
// This opt-in only lasts for one HUD link. A tracked move is committed by
// the normal video matcher, never by an input acknowledgement.
(() => {
  const colorName = color => color === 'w' ? 'White' : 'Black';
  const toggle = $('autoPlay'), prompt = $('autoDialog'), hint = $('autoHint');
  let epoch = 0, session = 0, side = '', nativeReady = false, crop = '';
  let confirmedSide = '';
  let link = '', watching = '', replay = false, attempt = null, pending = null;
  let refreshed = -1, resampled = -1, awaitingFrame = null;
  let requestRevision = -1, lastSent = '', enabledAt = 0;
  const post = (op, fields = {}) => window.chrome.webview.postMessage(
    'autoplay:' + JSON.stringify({op, session, ...fields}));
  function message(text = '', warn = false) {
    if (hint.textContent !== text) hint.textContent = text;
    hint.hidden = !text;
    hint.dataset.state = warn ? 'warning' : 'active';
  }
  function off(text = '', fromHost = false) {
    if (session && !fromHost) post('off');
    session = 0;
    nativeReady = false;
    attempt = pending = null;
    requestRevision = -1;
    awaitingFrame = null;
    crop = side = '';
    if (prompt.open) prompt.close();
    toggle.setAttribute('aria-checked', 'false');
    toggle.title = 'Play completed moves on a permitted practice board';
    message(text, !!text);
  }
  function linkState(state, color, review) {
    if (!state || (watching && color !== watching)) {
      off();
      if (!state) lastSent = '';
    }
    link = state;
    watching = color;
    replay = review;
    toggle.hidden = !state;
    toggle.disabled = !!review;
    if (review) toggle.title = 'AutoPlay is unavailable in a study replay';
  }
  const reason = () => {
    if (!link || replay || !sharingSession.following || game !== 'study' || !board)
      return 'Link the HUD to a practice board first.';
    if (board.end) return 'The game has ended.';
    if (prefs.mode === 'maximum' && prefs.infinite) return 'Choose a time limit for AutoPlay.';
    if (prefs.side !== 'both' && prefs.side !== watching)
      return 'Choose the bottom player or Both sides before enabling AutoPlay.';
    if (sharingSession.blocked || waiting) return 'Wait for the board to match.';
    return '';
  };
  toggle.onclick = () => {
    if (session) { off(); window.sharingSession?.refreshHud(); return; }
    const why = reason();
    if (why) { message(why, true); return; }
    confirmedSide = watching;
    $('retryPlay').hidden = lastSent !== revision + '/' + board.fen;
    $('autoSide').innerHTML = piece(watching === 'w' ? 'K' : 'k') +
      '<span>Play ' + colorName(watching) + ' only · Bottom player</span>';
    $('enableAuto').textContent = 'Play as ' + colorName(watching);
    window.sharingSession?.renewLink();
    prompt.showModal();
    $('cancelAuto').focus();
  };
  $('dismissAuto').onclick = $('cancelAuto').onclick = () => prompt.close();
  $('enableAuto').onclick = () => {
    const why = reason();
    prompt.close();
    if (why) { message(why, true); return; }
    if (!watching || watching !== confirmedSide || !['w','b'].includes(watching)) return;
    session = ++epoch;
    refreshed = resampled = -1;
    awaitingFrame = null;
    side = watching;
    enabledAt = performance.now();
    toggle.setAttribute('aria-checked','true');
    toggle.title = 'Disable AutoPlay for ' + colorName(side);
    message('Bring the practice window to the front. Esc stops AutoPlay.');
    window.sharingSession?.renewLink();
    // Only a deliberate confirmation can authorize another attempt.
    const retry = !$('retryPlay').hidden && lastSent === revision + '/' + board.fen;
    if (retry) lastSent = '';
    post('arm', {side, retry});
    window.sharingSession?.refreshHud();
    // Obtain a current service result even after restoring an in-memory line.
    if (board.turn === side && !busy && !waiting) {
      requestRevision = revision;
      start(true);
    }
  };
  const reasons = {
    focus:'The linked window lost focus.',
    changed:'The window, board or active tab changed.',
    cancelled:'Stopped with Esc.',
    failed:'Move input stopped. Check the practice board.',
    pointer:'The cursor moved off the target. Keep the mouse still until the move finishes.',
    noPress:'Windows did not register the primary button press.',
    noRelease:'Could not verify the button release. Check the board before resuming.',
    timeout:'Bring the linked game to the front and try again.',
    held:'Mouse or keyboard input detected.',
    missing:'Check the shared board before trying again.',
    delivery:'No response from the Windows input service. Relink the HUD.',
    mismatch:'The visible board did not match the shared position.',
    uncertain:'Could not verify the moving piece. Check the position.',
    picker:'Confirm the promotion on the shared board.',
    stale:'The move could no longer be verified. Check the position.',
    expired:'The shared video is delayed. Keep the board visible and check sharing.',
    clock:'The board timestamp is ahead of Windows. Check the system clock.',
    analysis:'Analysis stopped before a move was confirmed.',
    refresh:'The engine and board still disagree after a fresh analysis.',
    coverage:'Keep the entire board visible in front.',
    surface:'Share just the game window or browser tab.',
  };
  const stop = code => off('AutoPlay off · ' + (reasons[code] || 'Check the linked board.'));
  function refreshAnalysis() {
    if (refreshed === revision || key === stoppedKey) { stop('refresh'); return; }
    refreshed = requestRevision = revision;
    attempt = null;
    message('AutoPlay · Rechecking the move…');
    if (!busy) start(true);
  }
  function receive(m) {
    if (!session || m.session !== session) return;
    if (m.state === 'ready') {
      nativeReady = true;
      message('AutoPlay · ' + colorName(side) + ' only · Esc to stop');
    } else if (m.state === 'sent' && pending && pending.key === m.key) {
      pending.ack = true;
      pending.since = performance.now();
      message('Waiting for ' + pending.san + ' on the board…');
    } else if (m.state === 'refresh' || m.state === 'resample') {
      if (!pending || pending.key !== m.key || pending.ack || pending.picker) return;
      if (pending.revision !== revision || board.turn !== side || waiting || board.end ||
          lastSent !== revision + '/' + board.fen) { stop('mismatch'); return; }
      lastSent = '';
      const rejected = pending;
      pending = attempt = null;
      if (m.state === 'resample') {
        if (resampled === revision) { stop('expired'); return; }
        resampled = revision;
        awaitingFrame = {after:rejected.frameNumber, since:performance.now()};
        message('AutoPlay · Waiting for fresh video…');
      } else refreshAnalysis();
    } else if (m.state === 'idle' && pending && !pending.ack && pending.key === m.key) {
      // The native guard explicitly confirmed that no input was sent.
      lastSent = '';
      pending = attempt = null;
      message('AutoPlay · Waiting for the mouse to settle');
    } else if (m.state !== 'sent' && m.state !== 'idle') {
      off('AutoPlay off · ' + (reasons[m.state] || 'HUD disconnected.'), true);
    }
  }
  function progressed(plan) {
    if (!session) return;
    if (plan.orientation !== side || plan.fresh || plan.snapshot || plan.at !== board.ply) {
      stop('changed');
      return;
    }
    if (!plan.moves?.length) return;
    if (pending && plan.moves[0] !== pending.move) { stop('mismatch'); return; }
    if (!pending && board.turn === side) { stop('held'); return; }
    attempt = pending = null;
    requestRevision = -1;
    awaitingFrame = null;
  }
  function candidate(best, confirmed) {
    return !!(session && nativeReady && side === watching && confirmed && board.turn === side &&
      !waiting && !busy && !board.end && !skipTurn() && !drag && !selected && !promotionDialog &&
      !document.querySelector('dialog[open],:popover-open') &&
      result?.done && !result.stopped && !result.practice && result.key === key && result.key !== stoppedKey &&
      result.best === best && result.rows?.[0]?.uci === best && board.legal.includes(best) &&
      result.book !== 'choose' && !result.pick && !pending && !unlimited());
  }
  function pulse({confirmed, move, layout, geometry, surface, verify, holding, frameNumber}) {
    if (!session) return;
    const now = performance.now();
    if (surface && !['window','browser'].includes(surface)) { stop('surface'); return; }
    if (watching !== side || (crop && crop !== geometry)) { stop('changed'); return; }
    if (!nativeReady) {
      if (now - enabledAt > 21500) stop('timeout');
      return;
    }
    if (prefs.side !== 'both' && prefs.side !== side || unlimited()) { stop('changed'); return; }
    if (board?.end) { off('AutoPlay off · Game over'); return; }
    if (pending) {
      const age = now - pending.since;
      if (frameNumber > pending.frameNumber) pending.fresh = true;
      if (age > (pending.move.length === 5 ? 6200 : 4500)) {
        if (!pending.ack) stop('delivery');
        else if (!pending.fresh)
          off('AutoPlay off · No new video after ' + pending.san + '. Share the practice window again.');
        else if (pending.move.length === 5) stop('picker');
        else if (pending.selection)
          off('AutoPlay off · The source square changed but ' + pending.san + ' did not finish. Check the selection and turn.');
        else if (!confirmed)
          off('AutoPlay off · Could not match the position after ' + pending.san + '. Check the board outline.');
        else
          off('AutoPlay off · No board change for ' + pending.san + '. Windows registered the press. Check the turn and whether the board accepts manual moves.');
      }
      return;
    }
    // A sliding remote piece can look like a drag. Only a confirmed
    // physical press cancels. Never act during either kind of motion.
    if (awaitingFrame) {
      if (now - awaitingFrame.since > 2500) { stop('expired'); return; }
      if (frameNumber <= awaitingFrame.after) return;
      awaitingFrame = null;
    }
    if (holding || !confirmed || waiting) { attempt = null; return; }
    if (!crop) crop = geometry;
    if (board.turn !== side) {
      attempt = null;
      message('Playing ' + colorName(side) + ' · Waiting for ' + colorName(board.turn) + ' · Esc to stop');
      return;
    }
    if (requestRevision !== revision && (!result || result.book === 'choose') && !busy) {
      requestRevision = revision;
      start(true);
      return;
    }
    if (!candidate(move, confirmed)) {
      attempt = null;
      if (key === stoppedKey) { stop('analysis'); return; }
      if (!busy && result && (result.stopped || !result.best)) { refreshAnalysis(); return; }
      message('AutoPlay · Analyzing for ' + colorName(side) + ' · Esc to stop');
      return;
    }
    const id = revision + '/' + board.fen;
    if (lastSent === id) { stop('missing'); return; }
    const identity = [session,revision,key,move,geometry].join('/');
    if (!attempt || attempt.id !== identity) {
      attempt = {id:identity, at:now};
      message('AutoPlay · Checking ' + result.rows[0].san + ' · Esc to stop');
      return;
    }
    if (now - attempt.at < 200) return;
    const sample = verify(move);
    if (!sample) { attempt = null; stop('mismatch'); return; }
    if (sample.error) { stop(sample.error); return; }
    if (!candidate(move, confirmed)) { stop('stale'); return; }
    // Do not reissue an unacknowledged move. Only a legal matching board
    // change, or a native "no input was sent" receipt, can release it.
    lastSent = id;
    pending = {revision, key, move, frameNumber, fresh:false, san:result.rows[0].san, since:now, ack:false, picker:false};
    attempt = null;
    message('AutoPlay · Playing ' + pending.san + '…');
    post('move', {key,revision,move,layout,...sample,stamp:Date.now()});
  }
  function observeInput(frame) {
    if (!pending || pending.selection) return;
    const sq=pending.move.slice(0,2);
    const cell=side==='w'?sq:files[7-files.indexOf(sq[0])]+(9-Number(sq[1]));
    pending.selection=frame.hints || (frame.changed.includes(cell) && !frame.mark);
  }
  function promotion(sample) {
    if (!session || !pending?.ack || pending.move.length !== 5 || pending.picker || pending.revision !== revision)
      return;
    if (performance.now() - pending.since < 345) return;
    const data = sample(pending.move);
    if (!data) { pending.seen = null; return; }
    if (!pending.seen || data.options !== pending.seen.options) {
      pending.seen = {options:data.options,at:performance.now()};
      return;
    }
    if (performance.now() - pending.seen.at < 135) return;
    pending.picker = true;
    post('promote', {key:pending.key,revision,move:pending.move,...data,stamp:Date.now()});
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && session) { e.preventDefault(); off(); }
  });
  window.trackedPlay = {
    get active() { return !!session; },
    get confirming() { return !!pending; },
    get promoting() { return !!pending && pending.move.length === 5; },
    linkState, off, receive, candidate, pulse, progressed, promotion, observeInput,
  };
})();
