'use strict';
// A frame cannot prove castling rights, prior repetitions or the halfmove
// clock. Review the recognized board before starting a new study from it.
const CapturedPosition = (() => {
  const square = (i) => files[i % 8] + (8 - (i >> 3));
  const index = (s) => (8 - Number(s[1])) * 8 + files.indexOf(s[0]);
  const orient = (i, side) => (side === 'b' ? 63 - i : i);
  const rights = all('#scanCastle input');
  let item = null,
    seq = 0;
  const sideOf = (p) => (isWhite(p) ? 'w' : 'b');
  function hide() {
    if (!item) return;
    item = null;
    show('positionReview', false);
    show('positionFields', false);
    $('scanBoard').replaceChildren();
    $('scanEdit').replaceChildren();
  }
  function render() {
    const { display, side, uncertain, edit } = item;
    const list = document.createDocumentFragment();
    display.forEach((p, i) => {
      const occupied = p !== '.';
      const tile = document.createElement(occupied ? 'button' : 'span');
      if (((i >> 3) + i) % 2) tile.className = 'dark';
      if (occupied) {
        tile.dataset.index = i;
        const name =
          (side ? square(orient(i, side)) + ' · ' : '') +
          (isWhite(p) ? 'White ' : 'Black ') +
          names[p.toLowerCase()];
        tile.title = name + ' · Change piece';
        tile.setAttribute('aria-label', tile.title);
        tile.setAttribute('aria-pressed', String(edit === i));
        tile.innerHTML = piece(p);
        if (uncertain.has(i)) tile.classList.add('doubt');
      }
      list.append(tile);
    });
    $('scanBoard').replaceChildren(list);
    $('scanCount').textContent = 64 - display.filter((p) => p === '.').length + ' pieces';
    $('scanTip').textContent =
      edit >= 0
        ? 'Choose a piece or click the square again'
        : uncertain.size
          ? 'Check the marked pieces'
          : 'Click a piece to correct it';
    show('scanEdit', edit >= 0);
    $('scanEdit').replaceChildren();
    if (edit >= 0) {
      const white = isWhite(display[edit]);
      for (const kind of 'pnbrqk') {
        const token = white ? kind.toUpperCase() : kind;
        const button = document.createElement('button');
        button.dataset.kind = token;
        button.title = names[kind];
        button.setAttribute('aria-label', 'Set ' + names[kind]);
        button.innerHTML = piece(token);
        $('scanEdit').append(button);
      }
    }
  }
  function at(s) {
    return item.display[orient(index(s), item.side)];
  }
  function updateFields(initial = false) {
    const turn = $('scanTurn').value;
    const chosen = $('scanEP').value;
    for (const input of rights) {
      const right = input.value,
        white = isWhite(right),
        rank = white ? '1' : '8';
      const file = right.toLowerCase() === 'k' ? 'h' : 'a';
      const possible =
        item.side && at('e' + rank) === (white ? 'K' : 'k') && at(file + rank) === (white ? 'R' : 'r');
      if (initial || !possible || input.disabled) input.checked = !!possible;
      input.disabled = !possible;
    }
    const ep = $('scanEP');
    ep.replaceChildren(new Option('None', '-'));
    if (turn && item.side) {
      const [start, pass, end, piece] = turn === 'w' ? ['7', '6', '5', 'p'] : ['2', '3', '4', 'P'];
      for (const file of files) {
        if (at(file + start) !== '.' || at(file + pass) !== '.' || at(file + end) !== piece) continue;
        const target = file + pass;
        ep.add(new Option(target, target));
        if (initial ? item.move === file + start + file + end : chosen === target) ep.value = target;
      }
    }
    ep.disabled = ep.options.length === 1;
  }
  function fen() {
    const grid = item.side === 'b' ? [...item.display].reverse() : item.display;
    const placement = grid
      .join('')
      .match(/.{8}/g)
      .map((rank) => rank.replace(/\.+/g, (dots) => String(dots.length)))
      .join('/');
    const castle =
      rights
        .filter((e) => e.checked && !e.disabled)
        .map((e) => e.value)
        .join('') || '-';
    return [placement, $('scanTurn').value, castle, $('scanEP').value, '0', '1'].join(' ');
  }
  function check() {
    $('follow').disabled = true;
    item.fen = null;
    item.error = '';
    item.check = 'capture-' + ++seq;
    if (!item.side || !$('scanTurn').value || item.edit >= 0) return;
    item.pending = fen();
    send('validate', { check: item.check, text: item.pending });
  }
  function validated(reply) {
    if (!item || reply.check !== item.check) return;
    item.error = reply.error || '';
    item.fen = item.error ? null : item.pending;
  }
  function describe() {
    if (!item.side) return 'Select the bottom color to orient this position.';
    if (item.edit >= 0) return 'Select the correct piece on the preview.';
    if (!$('scanTurn').value) return 'Position detected. Choose whose turn it is and check castling rights.';
    if (item.error) return item.error + ' Check the detected pieces or import a FEN.';
    if (!item.fen) return 'Checking position…';
    return (
      (item.uncertain.size
        ? 'Check marked pieces, turn and castling. '
        : 'Check the pieces, turn and castling. ') + 'Following starts a new study.'
    );
  }
  function review(key, data, frame, choice) {
    if (item?.key !== key) {
      const read = BoardVision.identify(data, frame);
      const side = choice === 'auto' ? read.side : choice;
      const move =
        frame.mark && side
          ? [frame.mark.slice(0, 2), frame.mark.slice(2)].map((s) => square(orient(index(s), side))).join('')
          : '';
      item = {
        key,
        side,
        original: read.placement,
        display: [...read.placement],
        move,
        uncertain: new Set(read.uncertain),
        edit: -1,
      };
      let turn = '';
      if (move) {
        const target = at(move.slice(2));
        if (target !== '.') turn = sideOf(target) === 'w' ? 'b' : 'w';
      }
      $('scanTurn').value = turn;
      show('positionReview', true);
      show('positionFields', true);
      render();
      updateFields(true);
      check();
    }
    return {
      status: item.fen ? 'match' : 'reviewing',
      orientation: item.side,
      fen: item.fen,
      hint: describe(),
      snapshot: true,
      moves: [],
      at: 0,
    };
  }
  function same(data, frame) {
    if (!item?.fen || item.edit >= 0 || item.fen !== fen()) return false;
    return item.original === BoardVision.identify(data, frame).placement;
  }
  $('scanBoard').onclick = (e) => {
    const tile = e.target.closest('button[data-index]');
    if (!tile || !item) return;
    const i = Number(tile.dataset.index);
    item.edit = item.edit === i ? -1 : i;
    render();
    check();
    if (item.edit >= 0) $('scanEdit').querySelector('button')?.focus({ preventScroll: true });
  };
  $('scanEdit').onclick = (e) => {
    const tile = e.target.closest('button[data-kind]');
    if (!tile || !item || item.edit < 0) return;
    item.display[item.edit] = tile.dataset.kind;
    item.uncertain.delete(item.edit);
    item.edit = -1;
    render();
    updateFields();
    check();
  };
  $('scanTurn').onchange = () => {
    if (item) {
      updateFields();
      check();
    }
  };
  for (const el of [...rights, $('scanEP')])
    el.onchange = () => {
      if (item) check();
    };
  return { review, validated, same, hide };
})();
