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
let packState = { phase: 'idle', pack: 'rook' };
function tableControls() {
  if (!$('tableOptions')) return;
  const { phase, pack, count, total, message, index, done } = packState;
  const working = ['checking', 'downloading', 'cancelling'].includes(phase);
  const bytes = (n) => (n >= 1e9 ? Math.ceil(n / 1e7) / 100 + ' GB' : Math.ceil(n / 1e6) + ' MB');
  $('packChoice').value = pack;
  $('packChoice').disabled = working;
  $('packNote').textContent = {
    idle: 'Check local files first. No download starts until you choose Download.',
    checking: 'Checking local files and required space…',
    downloading: 'Downloading file ' + index + ' of ' + count + ' · ' + bytes(done) + ' received.',
    plan:
      count +
      ' files from Lichess, up to ' +
      bytes(total) +
      ' including promotion dependencies. Each file is verified locally.',
    ready: 'All files are verified. Reopen Meridian if you installed tables during this session.',
    installed: 'Verified and installed. Restart Meridian to use the new tables.',
    cancelled: 'Stopped. Verified files are kept so you can resume.',
    cancelling: 'Stopping the installer…',
    error: message || 'Could not install these files. Check the connection and remaining disk space.',
  }[phase];
  show('packCheck', !working && phase !== 'plan');
  show('packInstall', phase === 'plan');
  show('packCancel', working || phase === 'plan');
  $('packCancel').disabled = phase === 'cancelling';
  $('packChoice').onchange = () => {
    packState = { phase: 'idle', pack: $('packChoice').value };
    tableControls();
  };
  function request(command) {
    if (working && command !== 'cancel') return;
    packState = { pack, phase: command === 'cancel' ? (working ? 'cancelling' : 'idle') : 'checking' };
    tableControls();
    send('tables', { command, pack });
  }
  $('packCheck').onclick = () => request('plan');
  $('packInstall').onclick = () => {
    if (phase === 'plan') request('install');
  };
  $('packCancel').onclick = () => request('cancel');
}
window.tableStatus = (m) => {
  packState = { pack: packState.pack, ...m };
  tableControls();
  if (m.phase === 'installed') toast('Endgame tables ready. Restart Meridian to use them.');
};
const settingsTabs = ['general', 'engine', 'maximum', 'updates'];
function switchSettings(tab) {
  for (const name of settingsTabs) {
    const selected = name === tab;
    $(name + 'Tab').setAttribute('aria-selected', String(selected));
    $(name + 'Tab').tabIndex = selected ? 0 : -1;
    show(name + 'Page', selected);
  }
  show('settingsActions', tab !== 'updates');
  show('poweredInfo', tab === 'general');
  $('modal').scrollTop = 0;
  $(tab + 'Page').scrollTop = 0;
}
$('settings').onclick = () => openSettings();
$('advancedSettings').onclick = () => openSettings('maximum');
function openSettings(initialTab) {
  if (!board || waiting) return;
  dialog('Settings', $('settingsTemplate').innerHTML);
  $('sidePref').innerHTML = $('analyzeSide').innerHTML;
  ['settings', 'cpu', 'max', 'update'].forEach((symbol, i) =>
    $(settingsTabs[i] + 'Tab').insertAdjacentHTML('afterbegin', icon(symbol, 17)));
  const complete = tableCoverage?.complete ?? (tableCount >= 145 ? 5 : 4);
  $('endingSize').textContent =
    complete < 3
      ? 'Partial'
      : (complete === 3 ? '3' : '3–' + complete) +
        ' pieces' +
        (tableCoverage?.six ? ' + ' + tableCoverage.six + ' six-piece sets' : '');
  tableControls();
  $('tableOptions').ontoggle = () => {
    if ($('tableOptions')?.open) $('tableOptions').scrollIntoView({ block: 'nearest' });
  };
  if (['checking', 'downloading', 'cancelling', 'plan', 'installed', 'error'].includes(packState.phase))
    $('tableOptions').open = true;
  const tabs = settingsTabs;
  tabs.forEach((tab, index) => {
    $(tab + 'Tab').onclick = () => switchSettings(tab);
    $(tab + 'Tab').onkeydown = (event) => {
      const i = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowDown: (index + 1) % tabs.length,
        ArrowUp: (index + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (i === undefined) return;
      event.preventDefault();
      $(tabs[i] + 'Tab').focus();
      switchSettings(tabs[i]);
    };
  });
  switchSettings(initialTab || (updateState?.available || updateState?.pending ? 'updates' : 'general'));
  window.renderEngine();
  setupUpdateControls();
  let pendingSet = customSet;
  const syncPieces = () => {
    const visibleSet = pendingSet && !(prefs.hideCustom && pendingSet === customSet) ? pendingSet : null;
    $('pieceName').textContent = visibleSet ? 'Custom pieces' : prefs.pieceStyle === 'ink' ? 'Ink' : 'Meridian';
    $('pieceReset').hidden = !pendingSet;
    const saved = customSet;
    customSet = pendingSet;
    $('pieceSample').innerHTML =
      piece('N', prefs.pieceStyle, visibleSet) + piece('n', prefs.pieceStyle, visibleSet);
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
  const extras = ['resources', 'bookMode', 'hudSize', 'hudOpacity', 'hudPlacement', 'hudDetail'];
  for (const id of extras) $(id).value = prefs[id];
  function resourceHint() {
    const book = {
      smart: 'Light and Balanced use prepared lines when both searches support them.',
      choose: 'Pick an opening from prepared lines or your repertoire.',
      always: 'Skip the opening book. Saved analysis still follows your reuse settings.',
    }[$('bookMode').value];
    const profile = {
      adaptive: 'Prepare at the book edge and predict selectively.',
      efficient: 'Load on demand. Skip background predictions.',
      performance: 'Prepare immediately and allow enabled predictions.',
    }[$('resources').value];
    const optimized =
      performanceThreads === 8 && $('resources').value !== 'performance' && $('crossCheck').checked;
    $('threads').options[0].text = optimized
      ? 'Auto (8 / ' + defaultThreads + ')'
      : 'Auto (' + defaultThreads + ')';
    const hardware =
      optimized && +$('threads').value === 0
        ? ' Auto uses eight performance cores in three-line Light and Balanced studies. Maximum uses ' +
          defaultThreads +
          ' threads.'
        : '';
    $('resourceHint').textContent = book + ' ' + profile + hardware;
  }
  $('resources').onchange = $('bookMode').onchange = () => {
    resourceHint();
    describeMaximum();
  };
  resourceHint();
  $('usageView').onclick = () => studyTools.dashboard(true);
  $('threads').value = prefs.threads;
  $('memory').value = prefs.memory;
  $('theme').value = prefs.theme;
  $('appearance').value = prefs.appearance;
  $('arrowsPref').value = prefs.arrows;
  $('sidePref').value = prefs.side;
  $('auto').checked = prefs.auto;
  $('rememberAnalysis').checked = prefs.rememberAnalysis;
  $('thinkAhead').checked = prefs.thinkAhead;
  $('crossCheck').checked = prefs.crossCheck;
  $('showStrategy').checked = prefs.showStrategy;
  $('crossCheck').onchange = resourceHint;
  $('threads').addEventListener('change', resourceHint);
  resourceHint();
  function checkOptions(open) {
    show('searchOptions', !open);
    show('checkOptions', open);
    $('maxSearchTab').setAttribute('aria-pressed', String(!open));
    $('maxChecksTab').setAttribute('aria-pressed', String(open));
  }
  $('maxSearchTab').onclick = () => checkOptions(false);
  $('maxChecksTab').onclick = () => checkOptions(true);
  const switches = all('#maximumPage [data-maximum]');
  const draftOptions = () => Object.fromEntries(switches.map((el) => [el.dataset.maximum, el.checked]));
  const describeMaximum = () => {
    const max = draftOptions();
    const threads = +$('threads').value || defaultThreads;
    $('maxThreadInfo').textContent =
      threads === 1
        ? 'One CPU thread selected in Engine.'
        : 'Use ' + threads + ' CPU threads. Turn off for one.';
    $('maxTableInfo').textContent = 'Installed · ' + $('endingSize').textContent + '.';
    $('maxReuseInfo').textContent = $('rememberAnalysis').checked
      ? 'Reuse results with at least as much search time.'
      : 'Session only. Remember analysis is off in Engine.';
    $('maxSummary').textContent = 'Maximum only · ' + maximumSummary(max);
    $('maxEarlyInfo').textContent = max.verify
      ? 'Stop on proof in timed Focus or Practice.'
      : max.tables
        ? 'Use forced or exact endgame replies in Practice.'
        : 'Play the only legal reply in Practice.';
    $('maxAheadInfo').textContent =
      $('resources').value === 'efficient'
        ? 'Paused by the Efficient profile in Engine.'
        : $('sidePref').value === 'both'
          ? 'Prepare a reply for up to 15 s in timed Practice or Auto for both sides.'
          : 'Prepare up to 15 s in Practice. Single-side analysis skips this.';
    $('maxDetails').textContent =
      prefs.infinite && game === 'study'
        ? 'Unlimited starts fresh. Early finish, reuse and Think ahead apply only to timed searches.'
        : 'Full-strength NNUE stays on. Unlimited analysis continues after proof.';
    $('maxEnableAll').disabled = maxKeys.every((name) => max[name]);
  };
  switches.forEach((input) => {
    input.checked = prefs.maximum[input.dataset.maximum];
    input.onchange = describeMaximum;
  });
  $('maxEnableAll').onclick = () => {
    switches.forEach((input) => (input.checked = true));
    describeMaximum();
  };
  $('threads').onchange = $('rememberAnalysis').onchange = $('sidePref').onchange = describeMaximum;
  describeMaximum();
  const clearAnalysis = () => {
    cancelForecast();
    results.clear();
    ignoreThrough = key;
    send('clearMemory');
  };
  $('clearAnalysis').onclick = clearAnalysis;
  $('forget').onclick = () => {
    localStorage.removeItem('study');
    localStorage.removeItem('beforeCapture');
    clearAnalysis();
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
      prefs.hideCustom = false;
      redrawPieces();
    }
    const before = prefs.auto;
    const wasPredicting = mayForecast();
    const couldStore = persistStudies();
    const draft = draftOptions();
    const changeBook = $('bookMode').value !== prefs.bookMode;
    const resourceChange = $('resources').value !== prefs.resources;
    if (resourceChange) cancelForecast();
    for (const id of extras) prefs[id] = $(id).value;
    const changed =
      (changeBook && board.ply <= 10 && game === 'study' && prefs.mode !== 'maximum') ||
      resourceChange ||
      ($('crossCheck').checked !== prefs.crossCheck && prefs.mode !== 'maximum') ||
      +$('threads').value !== prefs.threads ||
      +$('memory').value !== prefs.memory ||
      (prefs.mode === 'maximum' &&
        maxKeys.filter((k) => !['reuse', 'ahead'].includes(k)).some((k) => prefs.maximum[k] !== draft[k]));
    prefs.maximum = draft;
    describeAdvancedButton();
    prefs.thinkAhead = $('thinkAhead').checked;
    prefs.crossCheck = $('crossCheck').checked;
    prefs.showStrategy = $('showStrategy').checked;
    prefs.rememberAnalysis = $('rememberAnalysis').checked;
    if (
      changed ||
      !mayForecast() ||
      couldStore !== persistStudies() ||
      (!$('auto').checked && game === 'study')
    )
      cancelForecast();
    if (couldStore && !persistStudies()) send('disableMemory');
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
    if (changed && !busy && game === 'study') {
      invalidate();
      clearStats();
      lines();
      status(board.end ? 'Game over' : 'Ready', 'ok');
      runButton();
    }
    if ((changed && wasBusy && busy) || ((changed || !before) && prefs.auto && game === 'study' && !busy))
      start(true);
    else if (
      !wasPredicting &&
      mayForecast() &&
      !busy &&
      prefs.auto &&
      game === 'study' &&
      result?.done &&
      !result.stopped &&
      !result.cached &&
      !result.book
    )
      forecast(result.best);
  };
}

postUpdate('state');
