'use strict';

// Installation runs in the native host. Only named commands cross this bridge.
const postUpdate = (command) => window.chrome.webview.postMessage('updates:' + command);
let updateState = null;
// The running service reports its actual version independently of the app version.
window.renderEngine = () => {
  const version = window.logicVersion || updateState?.logic || '';
  for (const label of all('[data-logic-version]')) label.textContent = version;
  if ($('engineName') && window.engineName) $('engineName').textContent = window.engineName + ' · NNUE';
};
window.meridianUpdates = {
  receive(state) {
    updateState = state;
    $('settings').classList.toggle('updateBadge', state.pending || state.available);
    $('settings').title = state.pending
      ? 'Restart to finish updating'
      : state.available
        ? 'Updates available'
        : 'Settings';
    if ($('settingsPage') && $('modal').open) paintUpdates();
  },
};
function checkedText(iso) {
  if (!iso) return 'No recent check';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'No recent check';
  return (
    'Last checked ' +
    date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  );
}
function paintUpdates() {
  const s = updateState;
  if (!s) return;
  $('updatePanel').dataset.phase = s.phase;
  $('solverVersion').textContent = s.solver;
  window.renderEngine();
  $('checkedAt').textContent = s.managed ? checkedText(s.prefs.checkedAt) : 'Local build';
  $('autoSetup').checked = s.prefs.automaticSetup;
  $('checkOnStart').checked = s.prefs.checkOnStart;
  $('autoInstall').checked = s.prefs.automaticInstall;
  for (const key of ['autoSetup', 'checkOnStart', 'autoInstall']) {
    $(key).disabled = !s.managed || s.busy || (key === 'autoInstall' && !s.prefs.checkOnStart);
  }
  const changed = (tag, next) => (next && tag !== next && (s.pending || s.available) ? '→ ' + next : '');
  $('solverNew').textContent = changed(s.solver, s.pending ? s.nextSolver : s.prefs.latest);
  const title = !s.managed
    ? 'Development build'
    : s.busy
      ? s.note
      : s.phase === 'error'
        ? 'Update interrupted'
        : s.pending
          ? 'Ready to restart'
          : s.available
            ? 'Updates available'
            : s.prefs.checkedAt
              ? 'Up to date'
              : 'Software updates';
  $('updateHeading').textContent = title;
  $('updateDetails').textContent = !s.managed
    ? 'Open the standalone app to manage updates.'
    : s.busy
      ? s.percent >= 0
        ? s.percent + '% complete'
        : 'Your current session stays open.'
      : s.note ||
        (s.available
          ? 'A new standalone version is ready to install.'
          : 'One download updates the app and built-in engine.');
  show('updateMeter', s.busy);
  if (s.percent < 0) $('updateMeter').removeAttribute('value');
  else $('updateMeter').value = s.percent;
  show('checkUpdates', !s.pending && !s.busy);
  $('checkUpdates').disabled = s.busy || !s.managed || s.pending;
  show('installUpdates', s.available && !s.pending && !s.busy);
  show('restartUpdates', s.pending && !s.busy);
  show('cancelUpdate', s.busy);
  show('restoreUpdate', s.restore && !s.busy);
  show('repairUpdate', s.managed && !s.pending && !s.busy && !s.available);
  $('checkUpdates').classList.toggle('primary', !s.available);
  $('updatesTab').classList.toggle('hasNews', s.pending || s.available);
}
function setupUpdateControls() {
  function dismiss() {
    show('updateConfirmation', false);
    show('updateButtons', true);
  }
  const prompt = (command, title, info) => {
    $('confirmUpdate').textContent = title;
    $('confirmDetails').textContent = info;
    show('updateConfirmation', true);
    show('updateButtons', false);
    $('confirmUpdate').onclick = () => {
      dismiss();
      postUpdate(command);
    };
    $('backUpdate').focus();
  };
  $('backUpdate').onclick = dismiss;
  $('checkUpdates').onclick = () => postUpdate('check');
  $('installUpdates').onclick = () => postUpdate('install');
  $('cancelUpdate').onclick = () => postUpdate('cancel');
  $('restartUpdates').onclick = () =>
    prompt(
      'restart',
      'Restart now',
      'Your saved study will reopen. Restarting ends any window share, search or practice session. Unsaved board edits will be lost.',
    );
  $('repairUpdate').onclick = () =>
    prompt(
      'repair',
      'Repair app',
      'Restore the board and engine from the standalone app on this PC. Your study and preferences stay in place.',
    );
  $('restoreUpdate').onclick = () =>
    prompt(
      'restore',
      'Restore previous',
      'Restore your previous installation on the next launch. Automatic update installation will turn off.',
    );
  for (const key of ['autoSetup', 'checkOnStart', 'autoInstall'])
    $(key).onchange = () => {
      if (!$('checkOnStart').checked) $('autoInstall').checked = false;
      postUpdate(
        'prefs:' + ['autoSetup', 'checkOnStart', 'autoInstall'].map((id) => +$(id).checked).join(''),
      );
    };
  paintUpdates();
  postUpdate('state');
}
function switchSettings(tab) {
  for (const name of ['general', 'engine', 'updates']) {
    const selected = name === tab;
    $(name + 'Tab').setAttribute('aria-selected', String(selected));
    $(name + 'Tab').tabIndex = selected ? 0 : -1;
    show(name + 'Page', selected);
  }
  show('settingsActions', tab !== 'updates');
  show('poweredInfo', tab === 'general');
  $('modal').scrollTop = 0;
}
$('settings').onclick = () => {
  if (!board || waiting) return;
  dialog('Settings', $('settingsTemplate').innerHTML);
  $('sidePref').innerHTML = $('analyzeSide').innerHTML;
  $('endingSize').textContent = (tableCount >= 145 ? '3–5' : '3–4') + ' pieces';
  const tabs = ['general', 'engine', 'updates'];
  tabs.forEach((tab, index) => {
    $(tab + 'Tab').onclick = () => switchSettings(tab);
    $(tab + 'Tab').onkeydown = (event) => {
      const i = { ArrowRight: (index + 1) % 3, ArrowLeft: (index + 2) % 3, Home: 0, End: 2 }[event.key];
      if (i === undefined) return;
      event.preventDefault();
      $(tabs[i] + 'Tab').focus();
      switchSettings(tabs[i]);
    };
  });
  switchSettings(updateState?.available || updateState?.pending ? 'updates' : 'general');
  window.renderEngine();
  setupUpdateControls();
  let pendingSet = customSet;
  const syncPieces = () => {
    $('pieceName').textContent = pendingSet ? 'Custom pieces' : 'Meridian';
    $('pieceReset').hidden = !pendingSet;
    const saved = customSet;
    customSet = pendingSet;
    $('pieceSample').innerHTML = piece('N') + piece('n');
    customSet = saved;
  };
  syncPieces();
  const slot = $('pieceFiles'),
    apply = $('saveSettings');
  $('pieceLoad').onclick = () => {
    show('pieceHint', true);
    slot.click();
  };
  $('pieceReset').onclick = () => {
    pendingSet = null;
    syncPieces();
    $('err').textContent = '';
  };
  slot.onchange = async () => {
    if (!slot.files.length) return;
    apply.disabled = $('pieceLoad').disabled = $('pieceReset').disabled = true;
    try {
      const decoded = await readPieces(slot.files);
      if (!slot.isConnected) return;
      pendingSet = decoded;
      syncPieces();
      $('err').textContent = '';
    } catch (e) {
      if (slot.isConnected) $('err').textContent = e.message;
    } finally {
      slot.value = '';
      if (slot.isConnected) apply.disabled = $('pieceLoad').disabled = $('pieceReset').disabled = false;
    }
  };
  $('threads').add(new Option('Auto (' + defaultThreads + ')', 0));
  for (let i = 1; i <= cpu; i++) $('threads').add(new Option(i, i));
  for (let n = 64; n <= 4096; n *= 2) $('memory').add(new Option(n + ' MB', n));
  $('threads').value = prefs.threads;
  $('memory').value = prefs.memory;
  $('theme').value = prefs.theme;
  $('appearance').value = prefs.appearance;
  $('arrowsPref').value = prefs.arrows;
  $('sidePref').value = prefs.side;
  $('auto').checked = prefs.auto;
  $('forget').onclick = () => {
    localStorage.removeItem('study');
    localStorage.removeItem('beforeCapture');
    results.clear();
    $('forget').textContent = 'Cleared';
  };
  $('saveSettings').onclick = () => {
    if (pendingSet !== customSet) {
      try {
        if (pendingSet) localStorage.setItem('pieceSet', JSON.stringify(pendingSet));
        else localStorage.removeItem('pieceSet');
      } catch {
        $('err').textContent = 'Local storage is full. Try smaller PNGs.';
        return;
      }
      customSet = pendingSet;
      redrawPieces();
    }
    const before = prefs.auto,
      changed = +$('threads').value !== prefs.threads || +$('memory').value !== prefs.memory;
    prefs.threads = +$('threads').value;
    prefs.memory = +$('memory').value;
    prefs.auto = $('auto').checked;
    $('quickAuto').checked = prefs.auto;
    if (!prefs.auto) clearTimeout(autoTimer);
    prefs.theme = $('theme').value;
    prefs.appearance = $('appearance').value;
    prefs.arrows = $('arrowsPref').value;
    save();
    theme();
    closeModal();
    arrows();
    const wasBusy = busy;
    const sideChanged = prefs.side !== $('sidePref').value;
    if (sideChanged) chooseSide($('sidePref').value);
    else if (skipTurn()) lines();
    if ((changed && wasBusy && busy) || (!sideChanged && !before && prefs.auto && game === 'study' && !busy))
      start();
  };
};

postUpdate('state');
