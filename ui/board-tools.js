'use strict';
// Both menus belong to the board. A draft is still validated by Logic before
// replacing the current study. Colors and piece artwork never change the FEN.
(() => {
  const squareMenu = $('squareMenu'), looks = $('lookMenu');
  let target = '', importing = false;
  function position(menu, anchor) {
    const r = anchor.getBoundingClientRect(), space = 9;
    const left = Math.max(space, Math.min(innerWidth - menu.offsetWidth - space,
      menu === looks ? r.right - menu.offsetWidth : (r.left + r.right - menu.offsetWidth) / 2));
    const top = r.bottom + menu.offsetHeight + 2 * space < innerHeight && menu !== looks
      ? r.bottom + space : Math.max(space, r.top - space - menu.offsetHeight);
    menu.style.left = left + 'px';
    menu.style.top = Math.min(top, innerHeight - space - menu.offsetHeight) + 'px';
  }
  const describe = p => (isWhite(p) ? 'White ' : 'Black ') + names[p.toLowerCase()];
  const replace = p => {
    const at = target;
    squareMenu.hidePopover();
    if (!at || waiting || game !== 'study') return;
    if (openPieces()) {
      place(null, at, p);
      if (matchMedia('(max-width: 740px)').matches) $('apply').scrollIntoView({ block:'nearest' });
    }
  };
  for (const p of symbols) {
    const item = document.createElement('button');
    item.dataset.replace = p;
    item.innerHTML = piece(p);
    item.title = describe(p);
    item.setAttribute('aria-label', item.title);
    item.onclick = () => replace(p);
    $('replacePieces').append(item);
  }
  $('removeHere').onclick = () => replace('erase');
  window.boardTools = {
    onSquare(square) {
      if (game !== 'study' || drag || waiting || !board) return;
      if (window.sharingSession?.following) {
        window.sharingSession.cancelAuto?.();
        toast('Pause tracking before changing a piece.');
        return;
      }
      selected = null;
      draw();
      target = square;
      const p = pieces[square];
      $('squareTitle').textContent = square + ' · ' + (p ? describe(p) : 'Empty');
      $('removeHere').disabled = !p;
      for (const b of $('replacePieces').children) b.disabled = p === b.dataset.replace;
      squareMenu.showPopover();
      position(squareMenu, document.querySelector('[data-square="' + square + '"]'));
      squareMenu.querySelector('[data-replace]:enabled')?.focus({ preventScroll: true });
    },
  };
  for (const menu of [squareMenu, looks]) {
    window.addEventListener('resize', () => menu.hidePopover());
    window.addEventListener('scroll', () => menu.hidePopover(), {passive:true});
  }
  const palettes = { sage:'Sage', garden:'Garden', walnut:'Walnut', slate:'Slate' };
  const styles = { meridian:'Meridian', ink:'Ink' };
  function refresh() {
    $('looks').replaceChildren();
    for (const [code, name] of Object.entries(palettes)) {
      const b = document.createElement('button');
      b.dataset.theme = code;
      b.innerHTML = '<i aria-hidden="true"></i>' + name;
      b.setAttribute('aria-pressed', String(prefs.theme === code));
      b.onclick = () => {
        prefs.theme = code;
        save();
        theme();
        refresh();
        $('looks').querySelector('[aria-pressed=true]').focus({ preventScroll:true });
      };
      $('looks').append(b);
    }
    $('pieceLooks').replaceChildren();
    const sets = customSet ? {...styles, custom:'Custom'} : styles;
    for (const [code, name] of Object.entries(sets)) {
      const b = document.createElement('button');
      b.dataset.style = code;
      const pieces = code === 'custom' ? customSet : null;
      b.innerHTML = '<span>' + piece('N',code,pieces) + piece('n',code,pieces) + '</span>' + name;
      b.setAttribute('aria-pressed', String((customSet && !prefs.hideCustom ? 'custom' : prefs.pieceStyle) === code));
      b.onclick = () => {
        if (code !== 'custom') prefs.pieceStyle = code;
        prefs.hideCustom = code !== 'custom';
        save();
        redrawPieces();
        refresh();
        $('pieceLooks').querySelector('[aria-pressed=true]').focus({ preventScroll:true });
      };
      $('pieceLooks').append(b);
    }
    $('resetPieces').hidden = !customSet;
  }
  looks.addEventListener('beforetoggle', e => {
    if (e.newState === 'open') {
      window.sharingSession?.cancelAuto?.();
      refresh();
      requestAnimationFrame(() => position(looks, $('boardLook')));
    }
  });
  $('importPieces').onclick = () => {
    if (!importing) $('quickFiles').click();
  };
  $('resetPieces').onclick = () => {
    localStorage.removeItem('pieceSet');
    customSet = null;
    prefs.pieceStyle = 'meridian';
    prefs.hideCustom = false;
    save();
    redrawPieces();
    refresh();
    position(looks, $('boardLook'));
  };
  $('quickFiles').onchange = async e => {
    if (!e.target.files.length || importing) return;
    importing = $('importPieces').disabled = $('resetPieces').disabled = true;
    try {
      const next = await readPieces(e.target.files);
      if (!store('pieceSet', next)) throw Error('Try smaller PNG files. Your pieces are unchanged.');
      customSet = next;
      prefs.hideCustom = false;
      save();
      redrawPieces();
      refresh();
      $('lookHint').textContent = 'Custom pieces saved on this PC.';
    } catch (e) {
      $('lookHint').textContent = e.message;
    } finally {
      e.target.value = '';
      importing = $('importPieces').disabled = $('resetPieces').disabled = false;
      if (looks.matches(':popover-open')) position(looks, $('boardLook'));
    }
  };
})();
