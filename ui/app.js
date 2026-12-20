'use strict';
const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)];
const send = (action, data = {}) => window.chrome.webview.postMessage(JSON.stringify({ action, ...data }));
const esc = (x) =>
  String(x).replace(
    /[&"<>']/g,
    (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;', "'": '&#39;' })[c],
  );
const show = (id, yes) => ($(id).hidden = !yes);
function load(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    if ($('modal')?.open && $('err'))
      $('err').textContent = 'Could not save on this PC. Check available storage and try again.';
    else toast('Could not save locally. Export the game to keep it.');
    return false;
  }
}
const symbols = 'KQRBNPkqrbnp';
const storedSet = load('pieceSet');
let customSet =
  storedSet && [...symbols].every((k) => /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(storedSet[k]))
    ? storedSet
    : null;
async function readPieces(files) {
  const set = {};
  for (const file of files) {
    const name = /^([wb])([kqrbnp])\.png$/i.exec(file.name);
    if (!name) continue;
    const token = name[1].toLowerCase() === 'w' ? name[2].toUpperCase() : name[2].toLowerCase();
    if (file.size > 2000000 || set[token]) throw Error('Use one PNG per piece, up to 2 MB each.');
    const head = new DataView(await file.slice(0, 24).arrayBuffer());
    if (
      head.byteLength !== 24 ||
      head.getUint32(0) !== 0x89504e47 ||
      head.getUint32(4) !== 0x0d0a1a0a ||
      head.getUint32(16) !== head.getUint32(20) ||
      head.getUint32(16) > 2048
    )
      throw Error('Use square PNGs up to 2048 pixels.');
    const img = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = c.height = Math.min(img.width, 160);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    set[token] = c.toDataURL('image/png');
  }
  if (Object.keys(set).length !== 12)
    throw Error('Choose all 12 files together. Use names like wK.png and bK.png.');
  return set;
}
function redrawPieces() {
  for (const el of all('#palette [data-piece], #replacePieces [data-replace]'))
    el.innerHTML = piece(el.dataset.piece || el.dataset.replace);
  for (const el of all('.linePiece[data-symbol]')) if (el.dataset.symbol) el.innerHTML = piece(el.dataset.symbol);
  draw();
}
let prefs = {
  mode: 'balanced',
  width: 3,
  side: 'both',
  duration: 15,
  infinite: false,
  flip: false,
  auto: true,
  arrows: 'one',
  threads: 0,
  memory: 512,
  rememberAnalysis: true,
  thinkAhead: false,
  crossCheck: true,
  showStrategy: true,
  bookMode: 'smart',
  resources: 'adaptive',
  hudSize: '100',
  hudOpacity: '100',
  hudPlacement: 'auto',
  hudDetail: 'normal',
  theme: 'sage',
  pieceStyle: 'meridian',
  appearance: 'dark',
  ...load('prefs', {}),
};
const maxKeys = [
  'parallel',
  'tables',
  'verify',
  'early',
  'reuse',
  'ahead',
  'tactical',
  'material',
  'stability',
  'endings',
  'transpositions',
];
prefs.maximum = Object.fromEntries(maxKeys.map((name) => [name, prefs.maximum?.[name] !== false]));
function maximumSummary(options) {
  return maxKeys.filter((k) => options[k]).length + ' of ' + maxKeys.length + ' enabled';
}
function describeAdvancedButton() {
  const text = 'Advanced Maximum reasoning settings, ' + maximumSummary(prefs.maximum);
  $('advancedSettings').title = text;
  $('advancedSettings').setAttribute('aria-label', text);
}
const maxEnabled = (name) => prefs.mode !== 'maximum' || prefs.maximum[name];
// Use the measured profile only when the native service reports compatible
// hardware. A manual CPU choice always takes precedence.
const usePerformanceCores = () =>
  performanceThreads === 8 &&
  prefs.threads === 0 &&
  prefs.resources !== 'performance' &&
  prefs.crossCheck &&
  game === 'study' &&
  prefs.width === 3 &&
  ['light', 'balanced'].includes(prefs.mode);
const engineThreads = () =>
  maxEnabled('parallel') ? prefs.threads || (usePerformanceCores() ? performanceThreads : defaultThreads) : 1;
const mayForecast = () =>
  prefs.resources !== 'efficient' && (prefs.mode === 'maximum' ? prefs.maximum.ahead : prefs.thinkAhead);
const persistStudies = () => prefs.rememberAnalysis && maxEnabled('reuse') && game === 'study';
const reasoningOptions = () => ({
  tables: maxEnabled('tables'),
  early: maxEnabled('early'),
  verify: maxEnabled('verify'),
  tactical: maxEnabled('tactical'),
  material: maxEnabled('material'),
  stability: maxEnabled('stability'),
  endings: maxEnabled('endings'),
  transpositions: maxEnabled('transpositions'),
});
const adaptiveOptions = () => ({
  enabled: game === 'study' && maxEnabled('stability'),
  confirm: prefs.crossCheck !== false,
  strategy: prefs.showStrategy !== false,
});
const save = () => store('prefs', prefs);
let tableCount = 0,
  tableCoverage = null,
  forecasting = false,
  board = null,
  revision = 0,
  cpu = 1,
  defaultThreads = 1,
  performanceThreads = 0,
  game = 'study',
  human = 'w',
  waiting = false,
  paused = false;
// Cache only completed study searches, never engine turns or interrupted analyses.
const results = new Map();
let ignoreThrough = -1;
let practiceLimit = 0,
  practiceStart = 0,
  previous = null;
const unlimited = () => game === 'study' && prefs.mode === 'maximum' && prefs.infinite;
const skipTurn = () =>
  game === 'study' && !!board && !board.end && ['w', 'b'].includes(prefs.side) && board.turn !== prefs.side;
const sideName = () => (prefs.side === 'w' ? 'White' : 'Black');
const budget = () => (prefs.mode === 'light' ? 0.7 : prefs.mode === 'balanced' ? 3 : prefs.duration);
function identity() {
  // The same FEN reached by different histories can have different draw
  // claims. Keep the exact root, line, clocks, hardware and candidate count.
  return JSON.stringify([
    board.root,
    board.moves.slice(0, board.ply).map((m) => m.uci),
    board.fen,
    engineThreads(),
    usePerformanceCores(),
    reasoningOptions(),
    prefs.memory,
    prefs.width,
  ]);
}
// Short studies have separate keys and can never replace a full-clock search.
const shortKey = (id) => id + '|cross-check|' + prefs.mode;
function recallStudy() {
  const id = identity();
  let entry = results.get(id);
  let keyToUse = id;
  if (!entry || entry.budget < budget()) {
    if (!prefs.crossCheck || prefs.mode === 'maximum') return;
    keyToUse = shortKey(id);
    entry = results.get(keyToUse);
  }
  if (entry) {
    results.delete(keyToUse);
    results.set(keyToUse, entry);
  }
  return entry;
}
function remember(m) {
  if (
    !maxEnabled('reuse') ||
    m.book ||
    m.key <= ignoreThrough ||
    game !== 'study' ||
    !m.done ||
    m.stopped ||
    !m.rows.length ||
    m.key !== key ||
    unlimited()
  )
    return;
  const id = m.early ? shortKey(identity()) : identity();
  const previousSearch = results.get(id);
  const spent = m.cached && !m.early ? m.budget : budget();
  if (previousSearch && previousSearch.budget > spent) return;
  results.delete(id);
  results.set(id, { budget: spent, value: m });
  if (results.size > 256) results.delete(results.keys().next().value);
}
let key = 0,
  stoppedKey = -1,
  busy = false,
  started = 0,
  result = null,
  preview = -1,
  selected = null,
  drag = null,
  toastTimer,
  autoTimer,
  afterBoard = null;
const files = 'abcdefgh',
  initial = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const names = { p: 'pawn', k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
all('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
function toast(s) {
  $('toast').textContent = s;
  show('toast', true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => show('toast', false), 3500);
}
function dialog(title, content) {
  window.sharingSession?.cancelAuto?.();
  $('modalTitle').textContent = title;
  $('body').innerHTML = content;
  $('err').textContent = '';
  if (!$('modal').open) $('modal').showModal();
}
const closeModal = () => $('modal').close();
$('close').onclick = closeModal;
$('modal').addEventListener('click', (e) => {
  const r = $('modal').getBoundingClientRect();
  if (
    e.target === $('modal') &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    closeModal();
});
function setGame(next) {
  if (next === 'edit') window.sharingSession?.manualChange();
  if (next === 'practice') window.sharingSession?.stop();
  $('share').disabled = next !== 'study';
  game = next;
  paused = false;
  selected = null;
  document.body.dataset.workspace = next;
  for (const id of ['study', 'practice']) {
    const current = id === (next === 'edit' ? 'study' : next);
    $(id).classList.toggle('active', current);
    $(id).setAttribute('aria-pressed', String(current));
  }
  $('practice').disabled = next === 'edit';
  $('edit').disabled = next === 'practice';
  $('edit').classList.toggle('active', next === 'edit');
  $('edit').setAttribute('aria-expanded', String(next === 'edit'));
  document.querySelector('.history').inert = next === 'edit';
  document.querySelector('.engine').inert = next === 'edit';
  show('book', game === 'study');
  show('note', game === 'study');
  show('editor', game === 'edit');
  if (next !== 'edit') {
    $('squareMenu').hidePopover();
    $('editor').removeAttribute('data-square');
  }
  $('board').classList.toggle('editing', game === 'edit');
  for (const id of ['first', 'prev', 'next', 'last', 'new', 'import', 'export'])
    $(id).disabled = game === 'edit';
  $('candTitle').textContent = game === 'practice' ? 'Practice' : 'Best moves';
  show('widthChoice', game !== 'practice');
}
function change(action, data = {}, cb = null, shared = false) {
  if (waiting) return;
  if (!shared) window.sharingSession?.manualChange();
  previous = { result, status: $('status').textContent, live: busy };
  invalidate(action === 'play' || action === 'synchronize');
  waiting = true;
  afterBoard = cb;
  send(action, { revision, ...data });
}
function aheadIndicator(active) {
  show('stopAhead', active);
  show('status', !active);
}
$('stopAhead').onclick = () => cancelForecast();
function cancelForecast() {
  aheadIndicator(false);
  if (forecasting) send('stop');
  forecasting = false;
}
function invalidate(keepForecast = false) {
  clearTimeout(autoTimer);
  if (!keepForecast) cancelForecast();
  else aheadIndicator(false);
  if (busy) send('stop');
  busy = false;
  key++;
  result = null;
  preview = -1;
  selected = null;
}
let otherLegal = [],
  branches = load('study')?.branches || [],
  future = [];
function snapshot() {
  return { pgn: board.pgn, path: board.moves.map((m) => m.uci), ply: board.ply };
}
function manualMoves(square) {
  return game === 'study' && pieces[square] && isWhite(pieces[square]) !== (board.turn === 'w')
    ? otherLegal
    : board.legal;
}
function glide(old, action) {
  if (!old || game === 'edit' || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const delta = action === 'alternate' ? 1 : board.ply - old.ply;
  if (
    !['play', 'jump', 'alternate', 'variation', 'synchronize'].includes(action) ||
    !(Math.abs(delta) === 1 || (action === 'synchronize' && delta > 1 && delta <= 4))
  )
    return;
  if (
    action !== 'alternate' &&
    old.moves.slice(0, Math.min(old.ply, board.ply)).some((m, i) => m.uci !== board.moves[i]?.uci)
  )
    return;
  const origins = new Map();
  function slide(from, to) {
    if (delta < 0) [from, to] = [to, from];
    origins.set(to, origins.get(from) || from);
    origins.delete(from);
  }
  for (const move of delta < 0 ? [old.moves[old.ply - 1]] : board.moves.slice(board.ply - delta, board.ply)) {
    const from = move.uci.slice(0, 2),
      to = move.uci.slice(2, 4);
    slide(from, to);
    if (move.san.startsWith('O-O'))
      slide((to[0] === 'g' ? 'h' : 'a') + to[1], (to[0] === 'g' ? 'f' : 'd') + to[1]);
  }
  const size = $('squares').getBoundingClientRect().width / 8;
  for (const [to, from] of origins) {
    const node = $('squares').querySelector('[data-square="' + to + '"] .man');
    if (!node) continue;
    const [x, y] = coords(from),
      [u, v] = coords(to);
    node.parentElement.style.zIndex = '2';
    const anim = node.animate(
      [
        { transform: 'translate3d(' + (x - u) * size + 'px,' + (y - v) * size + 'px,0)' },
        { transform: 'none' },
      ],
      { duration: Math.min(380, 245 + Math.hypot(x - u, y - v) * 20), easing: 'cubic-bezier(.3,.02,.22,1)' },
    );
    anim.onfinish = () => node.parentElement?.style.removeProperty('z-index');
  }
}
function render(msg) {
  const oldBoard = board;
  previous = null;
  if (msg.action === 'alternate') branches = [...branches.slice(-31), snapshot()];
  if (['new', 'sample', 'fen', 'pgn'].includes(msg.action)) branches = [];
  if (msg.action !== 'init') future = [];
  otherLegal = msg.otherLegal || [];
  board = msg.state;
  window.studyTools?.boardChanged(msg);
  tableCount = msg.tables;
  tableCoverage = msg.coverage;
  revision = msg.revision;
  cpu = msg.cpu;
  defaultThreads = msg.threads;
  performanceThreads = msg.performanceThreads || 0;
  prefs.threads = Math.min(prefs.threads, cpu);
  waiting = false;
  const callback = afterBoard;
  afterBoard = null;
  if (callback) callback();
  store('study', { ...snapshot(), branches });
  if (game === 'practice' && msg.action === 'play') practiceLimit = board.ply;
  if (['new', 'sample', 'fen', 'pgn', 'init'].includes(msg.action)) results.clear();
  if ($('modal').open && !$('settingsPage')) closeModal();
  draw();
  glide(oldBoard, msg.action);
  historyView();
  modes();
  clearStats();
  let terminal = board.end;
  status(terminal ? 'Game over' : paused ? 'Paused' : 'Ready', 'ok');
  runButton();
  lines();
  if (game === 'practice' && !terminal && board.turn !== human && !paused) start(true);
  else if (
    game === 'study' &&
    !terminal &&
    !skipTurn() &&
    prefs.auto &&
    !(msg.action === 'init' && prefs.mode === 'maximum' && (prefs.infinite || prefs.duration > 60))
  ) {
    const saved = !window.trackedPlay?.active && maxEnabled('reuse') && !unlimited() && !wantsChoice() && recallStudy();
    if (saved && saved.budget >= budget() && (prefs.mode !== 'maximum' || saved.value.review)) {
      cancelForecast();
      result = { ...saved.value, key };
      window.studyTools?.restored();
      metrics(result);
      status(saved.budget > budget() ? 'Saved · ' + elapsed(saved.budget) : 'Saved result', 'ok');
      lines();
      runButton();
    } else if (msg.action === 'jump') autoTimer = setTimeout(() => start(true), 90);
    else start(true);
  }
}
function error(m) {
  if (m.key != null && m.key !== key) return;
  window.sharingSession?.cancelAuto?.();
  if (m.type === 'error') {
    waiting = false;
    afterBoard = null;
  }
  if (m.action === 'note' || m.action === 'preview') {
    if ($('modal').open) $('err').textContent = m.message;
    else toast(m.message);
    return;
  }
  busy = false;
  if (previous && m.type === 'error') {
    result = previous.result;
    status(previous.live ? 'Stopped' : previous.status);
    previous = null;
    draw();
  } else status('Stopped');
  runButton();
  lines();
  if ($('modal').open) $('err').textContent = m.message;
  else toast(m.message);
}
window.chrome.webview.addEventListener('message', ({ data: m }) => {
  if (window.studyTools?.receive(m)) return;
  if (m.type === 'info' && m.product === 'Meridian-Logic' && m.protocol === 1) {
    if (/^\d+\.\d+(?:\.\d+)?$/.test(m.version)) {
      window.logicVersion = 'v' + m.version;
      window.engineName = m.engine;
      window.renderEngine?.();
    }
    return;
  }
  if (m.type === 'memoryCleared') {
    if (!m.ok) toast('Saved analysis could not be cleared. Please try again.');
    else if ($('clearAnalysis')) $('clearAnalysis').textContent = 'Cleared';
    return;
  }
  if (m.type === 'tables') return window.tableStatus?.(m);
  if (m.type === 'updates') return window.meridianUpdates?.receive(m);
  if (
    promotionDialog &&
    m.key === promotionDialog.key &&
    ['promotion', 'error', 'failure', 'retry'].includes(m.type)
  ) {
    return promotionDialog.receive(m);
  }
  if (m.type === 'hud') return window.sharingSession?.hud(m.state);
  if (m.type === 'autoPlay') return window.trackedPlay?.receive(m);
  if (m.type === 'match') return window.sharingSession?.matched(m);
  if (m.type === 'primary') return window.sharingSession?.primary(m);
  if (m.type === 'board') return render(m);
  if (m.type === 'openings') return searchResults(m);
  if (m.type === 'note' && m.revision === revision) {
    board.comment = m.text;
    board.pgn = m.pgn;
    historyView();
    closeModal();
    store('study', { ...snapshot(), branches });
    return;
  }
  if (m.type === 'preview' && m.revision === revision) return explore(m.frames);
  if (m.type === 'valid' && String(m.check).startsWith('capture-')) return CapturedPosition.validated(m);
  if (m.type === 'valid') return checkEditor(m);
  if (m.type === 'error' || m.type === 'failure') return error(m);
  if (m.type === 'warning' || m.type === 'unavailable') return toast(m.message);
  if (m.key !== key || game === 'edit' || skipTurn()) return;
  if (m.type === 'ahead') return aheadIndicator(m.active && forecasting);
  if (m.type === 'retry') status('Restarting');
  if (m.type !== 'result') return;
  if (m.key === stoppedKey) {
    if (!m.done || !m.rows.length) return;
    m.stopped = true;
  }
  result = m;
  remember(m);
  if (promotionDialog && !promotionDialog.started) promotionDialog.follow(m);
  if (m.done) {
    busy = false;
    status(
      m.stopped
        ? game === 'practice'
          ? 'Paused'
          : 'Stopped'
        : m.book
          ? m.book === 'choose'
            ? 'Choose opening'
            : 'Smart book'
          : m.cached
            ? m.budget > budget()
              ? 'Saved · ' + elapsed(m.budget)
              : 'Saved result'
            : m.predicted
              ? 'Prepared'
              : m.early
                ? m.proof
                  ? 'Mate verified'
                  : 'Cross-checked'
                : 'Complete',
      'ok',
    );
    if (game === 'practice' && !m.stopped && m.best && board.turn !== human) {
      change('play', { uci: m.best }, () => forecast(m.rows[0]?.moves[1]));
      return;
    }
    window.studyTools?.finished(m);
    if (game === 'study' && !m.stopped && !m.book && !m.cached && prefs.auto && !promotionDialog)
      forecast(m.best);
  } else
    status(
      game === 'practice'
        ? 'Thinking'
        : m.phase === 'checking'
          ? 'Cross-checking'
          : m.phase === 'comparing'
            ? 'Comparing'
            : 'Analyzing',
      'live',
    );
  metrics(m);
  lines();
  runButton();
});
function metrics(m) {
  $('depth').textContent = m.depth || '–';
  $('depth').title = m.evidence?.checkDepth
    ? 'Three lines at depth ' +
      m.depth +
      '. A separate single-line search agreed at depth ' +
      m.evidence.checkDepth +
      '.'
    : 'Stockfish search depth in plies. A forced mate can reach the depth limit quickly.';
  $('rateLabel').textContent = m.book ? 'Source' : 'Nodes/sec';
  if (m.book) {
    $('nps').textContent = 'Book';
    $('nps').title = short(m.preparedNodes) + ' nodes in the stored iteration. No live engine search.';
    $('time').textContent = elapsed(m.seconds);
    $('time').title = 'Time to read and check the prepared line on this PC';
    return;
  }
  $('nps').textContent = short(m.nps);
  $('nps').title =
    m.nps.toLocaleString() +
    ' nodes/sec' +
    (m.threads
      ? ' · ' +
        m.threads +
        (m.performanceCores ? ' P-cores' : m.threads === 1 ? ' CPU thread' : ' CPU threads')
      : '') +
    (m.hashfull != null ? ' · ' + (m.hashfull / 10).toFixed(1) + '% hash usage' : '');
  $('time').textContent = elapsed(m.seconds);
  $('time').title =
    (m.cached ? 'Saved analysis · ' : m.predicted ? 'Includes advance calculation · ' : '') +
    m.nodes.toLocaleString() +
    ' nodes · ' +
    m.hits +
    ' tablebase hits';
}
const levels = ['light', 'balanced', 'maximum'];
function slider(index) {
  const input = $('reasoning');
  input.value = index;
  input.style.setProperty('--fill', index * 50 + '%');
  input.setAttribute(
    'aria-valuetext',
    [
      'Light, 0.7 seconds',
      'Balanced, 3 seconds',
      'Maximum, ' + (prefs.infinite && game !== 'practice' ? 'unlimited' : prefs.duration + ' seconds'),
    ][index],
  );
  all('[data-mode]').forEach((b, i) => b.classList.toggle('active', i === index));
}
$('reasoning').oninput = (e) => slider(Number(e.target.value));
$('reasoning').onchange = (e) => {
  if (!board || waiting) {
    modes();
    return;
  }
  const level = levels[Number(e.target.value)];
  if (level !== prefs.mode) {
    prefs.mode = level;
    modeChange();
  }
};
function chooseSide(side, shared = false) {
  if (!shared) window.sharingSession?.sideChanged(side);
  if (side !== 'both') cancelForecast();
  prefs.side = side;
  save();
  modes();
  if (!board || waiting || game !== 'study') return;
  if (skipTurn()) {
    invalidate();
    clearStats();
    lines();
    runButton();
  } else if (!board.end && !busy && !result) {
    status('Ready', 'ok');
    lines();
    runButton();
    if (prefs.auto) start(true);
  }
}
$('analyzeSide').onchange = (e) => chooseSide(e.target.value);
function elapsedLimit(seconds) {
  return seconds % 3600 === 0 ? seconds / 3600 + ' h'
    : seconds % 60 === 0 ? seconds / 60 + ' min' : seconds + ' s';
}
function modes() {
  slider(levels.indexOf(prefs.mode));
  show('sideLabel', game === 'study');
  $('analyzeSide').value = prefs.side;
  all('[data-mode]').forEach((b) => {
    b.classList.toggle('active', prefs.mode === b.dataset.mode);
    b.setAttribute('aria-pressed', prefs.mode === b.dataset.mode);
  });
  show('limits', prefs.mode === 'maximum');
  describeAdvancedButton();
  show('autoLabel', game === 'study');
  $('quickAuto').checked = prefs.auto;
  $('widthChoice').value = String(prefs.width);
  $('maxLabel').title = prefs.infinite && game !== 'practice' ? 'Unlimited' : prefs.duration + ' s';
  $('maxLabel').dataset.time = prefs.infinite && game !== 'practice' ? '∞' : elapsedLimit(prefs.duration);
  $('infinite').checked = prefs.infinite && game !== 'practice';
  $('infinite').disabled = game === 'practice';
  $('duration').value = prefs.duration;
  $('duration').disabled = $('infinite').checked;
}
function modeChange() {
  window.sharingSession?.cancelAuto?.();
  cancelForecast();
  save();
  modes();
  if (busy || (prefs.auto && game === 'study' && !board.end)) start(true);
  else {
    invalidate();
    clearStats();
    lines();
    status(board.end ? 'Game over' : paused ? 'Paused' : 'Ready', 'ok');
    runButton();
  }
}
all('[data-mode]').forEach(
  (b) =>
    (b.onclick = () => {
      if (!board || waiting) return;
      if (prefs.mode === b.dataset.mode) return;
      prefs.mode = b.dataset.mode;
      modeChange();
    }),
);
$('duration').onchange = () => {
  prefs.duration = Math.min(86400, Math.max(1, Math.round(+$('duration').value || 15)));
  modeChange();
};
$('infinite').onchange = () => {
  prefs.infinite = $('infinite').checked;
  modeChange();
};
function status(t, cls = '') {
  if (skipTurn() && !window.sharingSession?.blocked) {
    t = 'Waiting';
    cls = '';
  }
  $('status').className = cls;
  $('status').title = $('status').textContent = t;
}
function clearStats() {
  $('rateLabel').textContent = 'Nodes/sec';
  $('depth').textContent = $('nps').textContent = '–';
  $('time').textContent = '0.0s';
  $('time').title = $('nps').title = '';
}
function runButton() {
  const p = game === 'practice',
    b = $('run'),
    max = prefs.mode === 'maximum';
  const limit = max
    ? prefs.infinite && !p
      ? '∞'
      : prefs.duration + 's'
    : prefs.mode === 'light'
      ? '0.7s'
      : '3s';
  show('run', !p || (!board?.end && board?.turn !== human));
  document.querySelector('.stats').hidden = p || skipTurn() || game === 'edit' || !!window.sharingSession?.blocked;
  if (window.sharingSession?.blocked) {
    b.textContent = 'Syncing board';
    b.classList.remove('busy');
    b.disabled = true;
    status('Resyncing');
    return;
  }
  if (skipTurn()) {
    b.textContent = (board.turn === 'b' ? 'Black' : 'White') + ' to move';
    b.classList.remove('busy');
    b.disabled = true;
    status('Manual');
    return;
  }
  b.classList.toggle('busy', busy);
  b.disabled = waiting || !board || !!board.end || game === 'edit' || (p && board.turn === human);
  const text = board?.end
    ? 'Game over'
    : busy
      ? p
        ? 'Pause engine'
        : 'Stop analysis'
      : p
        ? board.turn === human
          ? 'Your move'
          : 'Play engine move'
        : result?.book
          ? 'Calculate now'
          : result
            ? 'Analyze again'
            : 'Start analysis';
  b.innerHTML =
    icon(busy ? 'stop' : 'play', 17) + text + (!busy && !board?.end ? '<small>· ' + limit + '</small>' : '');
}
function jobSettings() {
  return {
    key,
    revision,
    mode: prefs.mode,
    duration: unlimited() ? 0 : prefs.duration,
    threads: engineThreads(),
    performanceCores: usePerformanceCores(),
    advanced: reasoningOptions(),
    adaptive: adaptiveOptions(),
    memory: prefs.memory,
    practice: game === 'practice',
    resources: prefs.resources,
    trend: true,
    focus: prefs.width === 1,
    side: game === 'study' ? prefs.side : 'both',
  };
}
// A single quiet prediction. An incoming board must match every ply before
// the service can expose this work. Never launch an unbounded prediction.
function forecast(expected) {
  if (
    !mayForecast() ||
    result?.book ||
    (prefs.resources === 'adaptive' && !window.studyTools?.likely(expected)) ||
    !expected ||
    board.end ||
    !board.legal.includes(expected) ||
    window.sharingSession?.blocked ||
    (game === 'study' && prefs.side !== 'both') ||
    unlimited()
  )
    return;
  forecasting = true;
  send('ponder', {
    ...jobSettings(),
    expected,
    notify: true,
    persist: persistStudies(),
  });
}
function wantsChoice() {
  return prefs.bookMode === 'choose' && board.ply <= 10 && game === 'study' && prefs.mode !== 'maximum';
}
function start(reuse = false) {
  if (
    !board ||
    board.end ||
    waiting ||
    window.sharingSession?.blocked ||
    skipTurn() ||
    game === 'edit' ||
    (game === 'practice' && board.turn === human)
  )
    return;
  clearTimeout(autoTimer);
  const request = JSON.stringify([
    revision,
    jobSettings().mode,
    budget(),
    unlimited(),
    engineThreads(),
    usePerformanceCores(),
    prefs.memory,
    prefs.width,
    game,
    prefs.side,
    reasoningOptions(),
    adaptiveOptions(),
    prefs.bookMode,
  ]);
  if (reuse && busy && start.request === request) return;
  start.request = request;
  busy = true;
  result = null;
  preview = -1;
  paused = false;
  started = performance.now();
  ++key;
  status('Analyzing', 'live');
  clearStats();
  runButton();
  lines();
  forecasting = false;
  aheadIndicator(false);
  const autoBook =
    reuse && game === 'study' && prefs.mode !== 'maximum' && board.ply <= 10 ? prefs.bookMode : '';
  const opening = window.trackedPlay?.active && autoBook === 'choose' ? '' : autoBook;
  send('start', { ...jobSettings(), reuse, autoBook:opening, persist:persistStudies() });
  tickElapsed();
}
$('quickAuto').onchange = () => {
  prefs.auto = $('quickAuto').checked;
  if (!prefs.auto) {
    window.sharingSession?.cancelAuto?.();
    cancelForecast();
  }
  save();
  clearTimeout(autoTimer);
  if (skipTurn()) lines();
  if (prefs.auto && !busy && !result) start(true);
};
$('widthChoice').onchange = () => {
  prefs.width = Number($('widthChoice').value);
  modeChange();
};
function toggle() {
  if (busy) {
    window.sharingSession?.cancelAuto?.();
    send('stop');
    stoppedKey = key;
    busy = false;
    paused = game === 'practice';
    status(paused ? 'Paused' : 'Stopped');
    lines();
    runButton();
  } else start();
}
$('run').onclick = toggle;
const elapsed = (s) =>
  s < 0.1
    ? (s < 0.001 ? '<1' : Math.round(s * 1000)) + ' ms'
    : s < 60
      ? s.toFixed(1) + 's'
      : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const short = (n) =>
  n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n);
let elapsedTimer;
function tickElapsed() {
  clearTimeout(elapsedTimer);
  if (!busy) return;
  elapsedTimer = setTimeout(
    () => {
      if (!busy) return;
      if (!document.hidden) $('time').textContent = elapsed((performance.now() - started) / 1000);
      tickElapsed();
    },
    document.hidden ? 600 : 100,
  );
}
function score(v) {
  if (!v) return '–';
  if (v.mate != null) return (v.mate < 0 ? '−' : '') + 'M' + Math.abs(v.mate);
  if (Math.abs(v.cp) > 19000) return v.cp < 0 ? '−TB' : '+TB';
  return (v.cp > 0 ? '+' : '') + (v.cp / 100).toFixed(2);
}
function gauge(v) {
  const checkmate = game !== 'edit' && board?.end?.startsWith('Checkmate');
  const value = checkmate
    ? board.turn === 'w'
      ? -100
      : 100
    : v
      ? v.mate != null
        ? Math.sign(v.mate) * 100
        : v.cp / 100
      : 0;
  const pct = 50 + 49 * Math.tanh(value / 4.5),
    top = value < 0 ? !prefs.flip : prefs.flip;
  $('bar').style.height = pct + '%';
  const el = $('score');
  el.textContent = checkmate
    ? '#'
    : v
      ? v.mate != null
        ? 'M' + Math.abs(v.mate)
        : Math.abs(value) > 190
          ? 'TB'
          : Math.abs(value).toFixed(1)
      : '–';
  el.style.top = top ? '8px' : 'auto';
  el.style.bottom = top ? 'auto' : '8px';
  el.style.color = value < 0 ? 'white' : '#1c302a';
  el.title = score(v);
  $('position').classList.toggle('flipped', prefs.flip);
}
function describeMove(v) {
  if (v.san.startsWith('O-O')) return v.san.startsWith('O-O-O') ? 'Castle queenside' : 'Castle kingside';
  const from = v.uci.slice(0, 2),
    to = v.uci.slice(2, 4),
    what = names[pieces[from]?.toLowerCase()] || 'piece';
  return (
    what[0].toUpperCase() +
    what.slice(1) +
    ' ' +
    from +
    ' → ' +
    to +
    (v.uci[4] ? ' · Promote to ' + names[v.uci[4]] : '')
  );
}
function checksPanel(vs) {
  const button = $('positionChecks');
  button.hidden = true;
  if (!vs.length || prefs.mode !== 'maximum' || window.sharingSession?.blocked || game !== 'study') return;
  const info = result.review ?? {},
    labels = [],
    rows = [];
  const add = (name, text) =>
    rows.push('<section><strong>' + esc(name) + '</strong><p>' + esc(text) + '</p></section>');
  if (info.corner) {
    labels.push('Fortress · Draw');
    add(
      'Defended promotion corner',
      'The bishop cannot cover the rook pawn’s promotion square. The king occupies it and the tablebase confirms a draw.',
    );
  }
  if (info.threats?.length) {
    labels.push('Tactical warning');
    for (const t of info.threats)
      add(
        t.move,
        t.reply === 'stalemate'
          ? 'This move ends the game in stalemate.'
          : 'Allows immediate mate by ' + t.reply + '.',
      );
  }
  if (info.offer) {
    labels.push('Piece offered');
    add(
      'Capture check',
      'The moved piece is worth ' +
        info.offer.cost +
        ' more material points than it took. A capture may still be unfavorable.',
    );
    for (const r of info.offer.replies)
      add(
        r.take,
        r.mate
          ? 'Allows immediate mate by ' + r.mate + '.'
          : 'Legal capture. No mate in one was found in reply.',
      );
  }
  if (result.trend) {
    const t = result.trend;
    labels.push(t.run >= 4 ? 'Steady for ' + t.run + ' depths' : 'Lead under review');
    add(
      'Move stability',
      vs[0].san +
        ' led for ' +
        t.run +
        ' consecutive recorded depths through depth ' +
        t.through +
        '. The lead changed ' +
        t.changes +
        ' times. Stability does not guarantee the move is best.',
    );
  }
  if (info.gap != null) {
    const kind = info.gap <= 20 ? 'Close decision' : info.gap >= 150 ? 'Large gap' : 'Evaluation gap';
    if (kind !== 'Evaluation gap') labels.unshift(kind);
    add(
      kind,
      'The two leading moves are separated by ' +
        (info.gap / 100).toFixed(2) +
        ' pawns at the same search depth.',
    );
  }
  if (info.checked)
    add(
      'Immediate replies',
      'Checked ' +
        info.checked +
        ' candidate' +
        (info.checked > 1 ? 's' : '') +
        ' for mate in one and stalemate.' +
        (info.threats.length ? '' : ' None found.'),
    );
  if (!rows.length) return;
  button.textContent = (labels[0] || 'Position checks') + '  ›';
  button.title = 'See position checks for ' + vs[0].san;
  button.onclick = () =>
    dialog('Position checks · ' + esc(vs[0].san), '<div class="checkResults">' + rows.join('') + '</div>');
  button.hidden = false;
}
function displayedLine(vs = result?.rows || []) {
  return (result?.book && result.pick && vs.find((r) => r.uci === result.pick)) || vs[0];
}
function lines() {
  const rows = $('rows'),
    p = game === 'practice';
  const vs = p || skipTurn() ? [] : result?.rows || [];
  const footprint = !p && !skipTurn() && !board.end && !window.sharingSession?.blocked && (busy || vs.length)
    ? String(prefs.width) : '';
  if (rows.dataset.lines !== footprint) rows.dataset.lines = footprint;
  window.studyTools?.refresh(vs);
  window.sharingSession?.refreshHud();
  checksPanel(vs);
  gauge(displayedLine(vs));
  arrows();
  let msg =
    board.end ||
    (p
      ? paused
        ? 'Engine paused. Resume when ready.'
        : board.turn === human
          ? 'Your move as ' + (human === 'w' ? 'White' : 'Black') + '.'
          : 'Stockfish is thinking…'
      : busy
        ? 'Calculating the strongest lines…'
        : 'Start analysis to compare legal moves.');
  if (skipTurn()) {
    const turn = board.turn === 'b' ? 'Black' : 'White';
    msg = window.sharingSession?.following
      ? 'Waiting for ' + turn + ' on the shared board.'
      : 'Move a ' + turn.toLowerCase() + ' piece on the board.';
    msg += prefs.auto || window.trackedPlay?.active
      ? ' Analysis resumes on ' + sideName() + '’s turn.'
      : ' Analysis is enabled for ' + sideName() + ' only.';
  }
  if (window.sharingSession?.blocked)
    msg = !$('promoted').hidden
      ? 'Select the piece that was played using the buttons above the board. Tracking will resume.'
      : 'Looking for a matching position. Keep the full board visible.';
  show('tb', maxEnabled('tables') && !!board.tb && !p && !skipTurn() && !window.sharingSession?.blocked);
  if (board.tb && !p) {
    const t = board.tb;
    $('tb').textContent =
      'Syzygy · ' +
      t.label +
      ' for side to move · DTZ ' +
      t.dtz +
      (Math.abs(t.dtz) + t.clock >= 100 ? ' · Check 50-move clock' : '');
    $('tb').title =
      'Table outcome from a reset halfmove clock. DTZ measures distance to a pawn move, capture or mate.';
  }
  $('candTitle').textContent = p
    ? 'Practice'
    : result?.book === 'choose'
      ? 'Choose an opening'
      : result?.book
        ? 'Opening moves'
        : prefs.width === 1
          ? 'Best move'
          : 'Best moves';
  show('widthChoice', !p);
  if (!vs.length) {
    rows.innerHTML = '<div class="blank">' + esc(msg) + '</div>';
    if (!p && window.sharingSession?.blocked) {
      const reconnect = document.createElement('button');
      reconnect.id = 'reviewShared';
      reconnect.className = 'outline wide';
      reconnect.textContent = 'Review shared position';
      reconnect.onclick = () => $('expandShare').click();
      rows.append(reconnect);
    }
    if (p) rows.innerHTML += '<button id="exitPractice" class="outline wide">Review in analysis</button>';
    if (p) {
      $('exitPractice').onclick = review;
      const last = board.moves[board.ply - 1];
      if (last && board.ply > practiceStart && board.turn === human && !board.end) {
        const label = document.createElement('div');
        label.className = 'lastPlayed';
        label.textContent =
          'Stockfish played ' + last.san + ' · ' + last.uci.slice(0, 2) + ' → ' + last.uci.slice(2, 4);
        rows.prepend(label);
      }
    }
    return;
  }
  if (rows.children.length !== vs.length || !rows.firstElementChild?.classList.contains('line')) {
    rows.replaceChildren();
    for (let i = 0; i < vs.length; i++) {
      const b = document.createElement('div');
      b.className = 'line';
      b.innerHTML =
        '<button class="playmove"><span class="linePiece" aria-hidden="true"></span><span class="linebody"><strong></strong><small class="detail"></small><span></span></span><span class="value"></span></button><button class="inspect" title="Explore continuation" aria-label="Explore continuation">' +
        icon('next', 17) +
        '</button>';
      b.onmouseenter = b.onfocusin = () => {
        preview = i;
        arrows();
      };
      b.onmouseleave = b.onfocusout = () => {
        preview = -1;
        arrows();
      };
      b.querySelector('.playmove').onclick = () => {
        if (waiting) return;
        if (result?.book) studyTools.pick(b.dataset.uci);
        else change('play', { uci: b.dataset.uci });
      };
      b.querySelector('.inspect').onclick = () => {
        if (!waiting) send('preview', { revision, moves: b.moves });
      };
      rows.appendChild(b);
    }
  }
  vs.forEach((v, i) => {
    const b = rows.children[i];
    const choosing = result.book === 'choose' && !result.pick;
    const selected = !choosing && (result.pick ? v.uci === result.pick : i === 0);
    b.classList.toggle('leading', selected);
    const verb = result.book && window.sharingSession?.following ? 'Show ' : 'Play ';
    b.classList.toggle('favorited', !!result.book && !!window.studyTools?.favorite(v.uci));
    const mark = b.querySelector('.linePiece');
    const symbol = pieces[v.uci.slice(0, 2)];
    if (mark.dataset.symbol !== symbol || !mark.firstChild) {
      mark.innerHTML = symbol ? piece(symbol) : '';
      mark.dataset.symbol = symbol || '';
    }
    b.querySelector('.value').textContent = (v.bound || '') + score(v);
    const proof = i === 0 && result?.proof;
    b.querySelector('.value').title = proof
      ? proof.mate === 1
        ? 'Checkmate verified on the board'
        : 'Mate in ' +
          (proof.mate === 2 ? 'two' : 'three') +
          ' verified against ' +
          proof.replies +
          (proof.replies === 1 ? ' legal reply' : ' legal replies')
      : "White's perspective · Positive favors White";
    b.querySelector('.linebody').dataset.depth = 'd' + v.depth;
    b.querySelector('.detail').textContent =
      (result.book ? v.opening || describeMove(v) : describeMove(v)) + (proof ? ' · Mate verified' : '');
    b.querySelector('strong').textContent = v.san;
    b.querySelector('.linebody span').textContent =
      v.pv.replace(/^\d+\.(?:\.\.)?\s*\S+\s*/, '') || 'No further moves reported';
    b.moves = v.moves;
    b.querySelector('.playmove').title = verb + v.san + ' · Depth ' + v.depth + '\n' + v.pv;
    b.dataset.uci = v.uci;
    b.querySelector('.inspect').setAttribute('aria-label', 'Explore ' + v.san);
    b.querySelector('.playmove').setAttribute('aria-label', verb + v.san + ', evaluation ' + score(v));
  });
}
function historyView() {
  const node = $('moves');
  node.replaceChildren();
  const practice = game === 'practice',
    visible = practice ? board.moves.slice(0, practiceLimit) : board.moves;
  $('count').textContent = visible.length
    ? 'Move ' + (board.ply ? visible[board.ply - 1].num : 1) + ' of ' + visible.at(-1).num
    : 'Start';
  if (!visible.length) node.innerHTML = '<div class="blank">Make a move to begin the game.</div>';
  let pair;
  visible.forEach((m, i) => {
    if (m.white || !i) {
      pair = document.createElement('span');
      pair.className = 'pair';
      node.appendChild(pair);
    }
    if (m.white || !i) {
      const n = document.createElement('i');
      n.textContent = m.num + (m.white ? '.' : '…');
      pair.appendChild(n);
    }
    const b = document.createElement('button');
    b.textContent = m.san;
    if (i + 1 === board.ply) b.className = 'current';
    b.onclick = () => jump(i + 1);
    pair.appendChild(b);
    if (!practice && m.other.length) {
      const x = document.createElement('button');
      x.className = 'branch';
      x.title = 'Other variations';
      x.innerHTML = icon('branch', 15);
      x.onclick = () => {
        dialog('Choose a variation', '<div class="branchlist"></div>');
        for (const option of [m, ...m.other]) {
          const y = document.createElement('button');
          y.textContent = option.san;
          y.onclick = () => {
            closeModal();
            change('play', { uci: option.uci, at: i }, () => setGame('study'));
          };
          document.querySelector('.branchlist').appendChild(y);
        }
      };
      pair.appendChild(x);
    }
  });
  const selectedMove = node.querySelector('.current');
  if (selectedMove) node.scrollTop = selectedMove.offsetTop - node.clientHeight / 2 + 16;
  else node.scrollTop = 0;
  $('comment').textContent = [
    board.claim ? 'Draw available · ' + board.claim : '',
    practice ? '' : board.comment,
  ]
    .filter(Boolean)
    .join(' · ');
  show('comment', !!$('comment').textContent);
  $('first').disabled = !board.ply;
  $('prev').disabled = !board.ply && !(game === 'study' && branches.length);
  $('last').disabled = board.ply === visible.length;
  $('next').disabled = $('last').disabled && !(game === 'study' && future.length);
}
function jump(ply) {
  if (game === 'edit' || waiting || ply === board.ply || ply < 0 || ply > board.moves.length) return;
  if (game === 'practice') {
    if (ply > practiceLimit) return;
    const isWhite = ply === 0 ? board.moves[0]?.white : !board.moves[ply - 1].white;
    paused = (isWhite ? 'w' : 'b') !== human;
  }
  change('jump', { ply });
}
$('first').onclick = () => jump(0);
$('last').onclick = () => jump(game === 'practice' ? practiceLimit : board.moves.length);
function stepStudy(direction) {
  const undo = direction < 0,
    source = undo ? branches : future,
    dest = undo ? future : branches;
  if (game !== 'study' || !source.length || (undo && board.ply > 1)) return jump(board.ply + direction);
  const current = snapshot();
  change('init', source[source.length - 1], () => {
    source.pop();
    dest.push(current);
  });
}
$('prev').onclick = () => stepStudy(-1);
$('next').onclick = () => stepStudy(1);
$('flip').onclick = () => {
  prefs.flip = !prefs.flip;
  save();
  draw();
  gauge(game === 'study' ? displayedLine() : null);
};
function review() {
  if (!board || waiting) return;
  invalidate();
  setGame('study');
  draw();
  historyView();
  modes();
  clearStats();
  lines();
  runButton();
  status(board.end ? 'Game over' : 'Ready', 'ok');
  if (prefs.auto) start(true);
}
$('study').onclick = () => {
  if (game === 'practice') review();
};
$('new').onclick = () => {
  dialog(
    'New game',
    '<p>Start from the standard position or reopen the example. Export your current game first if you want to keep it.</p><button class="outline wide" id="browseOpenings">' +
      icon('book') +
      'Browse openings</button><div class="actions"><button id="sample">Italian Game</button><button class="primary" id="reset">New game</button></div>',
  );
  $('browseOpenings').onclick = openBook;
  const saved = load('beforeCapture');
  if (saved?.pgn) {
    const restore = document.createElement('button');
    restore.className = 'outline wide';
    restore.id = 'restoreCapture';
    restore.textContent = 'Restore study from before board capture';
    restore.onclick = () => {
      if (waiting) return;
      const prior = load('study');
      change('init', { pgn: saved.pgn, ply: saved.ply, path: saved.path }, () => {
        branches = saved.branches || [];
        future = [];
        if (prior?.pgn) store('beforeCapture', prior);
        setGame('study');
      });
    };
    $('browseOpenings').after(restore);
  }
  $('sample').onclick = () => change('sample', {}, () => setGame('study'));
  $('reset').onclick = () => change('new', {}, () => setGame('study'));
};
$('practice').onclick = () => {
  if (!board || waiting) return;
  dialog(
    'Practice against Stockfish',
    '<p>Choose your color. The engine plays at full strength using the selected time limit. Hints stay hidden until you return to analysis.</p><div class="choice"><button class="active" id="asW">White</button><button id="asB">Black</button></div><div class="actions"><button id="fromBoard">Current position</button><button class="primary" id="fromStart">New game</button></div>',
  );
  let side = 'w';
  for (const id of ['asW', 'asB'])
    $(id).onclick = () => {
      side = id === 'asW' ? 'w' : 'b';
      $('asW').classList.toggle('active', side === 'w');
      $('asB').classList.toggle('active', side === 'b');
    };
  function begin() {
    practiceStart = practiceLimit = board.ply;
    human = side;
    prefs.flip = side === 'b';
    save();
    setGame('practice');
  }
  $('fromBoard').disabled = !!board.end || game === 'edit';
  $('fromBoard').onclick = () => change('jump', { ply: board.ply }, begin);
  $('fromStart').onclick = () => change('new', {}, begin);
};
let pieces = {},
  draft = {},
  editHistory = [],
  editAt = 0,
  tool = '',
  check = 0;
const rights = 'KQkq';
const isWhite = (p) => p === p.toUpperCase();
function coords(s) {
  let x = files.indexOf(s[0]),
    y = 8 - Number(s[1]);
  return prefs.flip ? [7 - x, 7 - y] : [x, y];
}
function unpack(fen) {
  const out = {};
  fen
    .split(' ')[0]
    .split('/')
    .forEach((rank, i) => {
      let j = 0;
      for (const c of rank) {
        if (+c) j += +c;
        else out[files[j++] + (8 - i)] = c;
      }
    });
  return out;
}
function draw() {
  if (!board) return;
  const focused = document.activeElement?.closest('#squares [data-square]')?.dataset.square;
  const ed = game === 'edit',
    opening = board.opening;
  pieces = ed ? draft : unpack(board.fen);
  const white = ed ? $('side').value === 'w' : board.turn === 'w';
  show('eco', !ed && !!opening && game === 'study');
  $('eco').textContent = opening?.[0] || '';
  const name = board.white !== '?' || board.black !== '?' ? board.white + ' vs ' + board.black : '';
  $('title').textContent = ed
    ? 'Editing position'
    : game === 'practice'
      ? 'You vs Stockfish'
      : name ||
        opening?.[1].split(':')[0] ||
        (board.fen === initial
          ? 'Starting position'
          : board.root === initial
            ? 'Game analysis'
            : 'Custom position');
  $('title').title = opening?.[1] || name;
  $('turn').textContent =
    (!ed && board.end) || (white ? 'White' : 'Black') + ' to move' + (!ed && board.check ? ' · Check' : '');
  $('turn').classList.toggle('black', !white);
  $('turn').classList.toggle('ended', !ed && !!board.end);
  const last = !ed && board.ply ? board.moves[board.ply - 1].uci : '',
    from = selected;
  const out = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const s = files[prefs.flip ? 7 - col : col] + (prefs.flip ? row + 1 : 8 - row),
        p = pieces[s];
      const target = !ed && from && manualMoves(from).some((m) => m.startsWith(from + s));
      const can = ed ? p || tool : playable(s);
      const cls = [
        'cell',
        (row + col) % 2 ? 'dark' : '',
        last.includes(s) ? 'last' : '',
        s === from ? 'chosen' : '',
        !ed && board.check === s ? 'check' : '',
        can ? 'can' : '',
        target ? 'target' : '',
        target && p ? 'capture' : '',
      ].join(' ');
      out.push(
        '<div class="' +
          cls +
          '" role="button" tabindex="' +
          (s === (focused || selected || 'e4') ? '0' : '-1') +
          '" aria-label="' +
          s +
          (p ? ' ' + (isWhite(p) ? 'White ' : 'Black ') + names[p.toLowerCase()] : ' empty') +
          '" data-square="' +
          s +
          '">' +
          (p ? piece(p) : '') +
          (col === 0 ? '<span class="rank">' + s[1] + '</span>' : '') +
          (row === 7 ? '<span class="file">' + s[0] + '</span>' : '') +
          '</div>',
      );
    }
  $('squares').innerHTML = out.join('');
  if (focused) $('squares').querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  arrows();
}
function arrows() {
  const v = result?.rows || [];
  let items = prefs.arrows === 'three' ? [2, 1, 0] : [0];
  if (result?.book === 'choose' && !result.pick) items = [];
  if (result?.book && result.pick) items = [v.findIndex((r) => r.uci === result.pick)];
  if (preview >= 0 && preview < v.length) items = [preview];
  if (game !== 'study' || skipTurn() || selected || prefs.arrows === 'none') items = [];
  const overlay = $('arrows');
  const key = JSON.stringify([prefs.flip, items.map((i) => [i, v[i]?.uci])]);
  if (overlay.dataset.render === key) return;
  overlay.dataset.render = key;
  overlay.innerHTML = items
    .map((i) => {
      if (!v[i]) return '';
      const m = v[i].uci,
        target = m.slice(2, 4);
      const [a, b] = coords(m.slice(0, 2)),
        [c, d] = coords(target);
      const angle = (Math.atan2(d - b, c - a) * 180) / Math.PI;
      const tip = Math.hypot(c - a, d - b) * 100 - 36;
      const color = ['#e5a724', '#337ec1', '#9858bd'][i];
      const active = i === (preview >= 0 && preview < v.length ? preview : 0);
      return `<g opacity="${active ? 0.95 : 0.65}" color="${color}">
      <path transform="translate(${a * 100 + 50} ${b * 100 + 50}) rotate(${angle})" fill="currentColor" stroke="#35240a" stroke-opacity=".28" stroke-width="1.5" stroke-linejoin="round" d="M15 -6 H${tip - 24} V-16 L${tip} 0 L${tip - 24} 16 V6 H15 A6 6 0 0 1 15 -6Z"/>
      <circle data-target="${target}" cx="${c * 100 + 50}" cy="${d * 100 + 50}" r="36" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="${active ? 6 : 4}" />
    </g>`;
    })
    .join('');
}
function playable(s) {
  return (
    !!pieces[s] &&
    manualMoves(s).some((m) => m.startsWith(s)) &&
    (game === 'study' || (board.turn === human && !busy))
  );
}
let promotionDialog = null,
  promotionTicket = 0;
function endPromotion() {
  if (promotionDialog?.active && promotionDialog.revision === revision) send('stop');
  promotionDialog = null;
}
$('modal').addEventListener('close', () => {
  if (!$('modal').open) endPromotion();
});
function advisePromotion(prefix) {
  const msg = $('promoteAdvice'),
    compare = $('comparePieces');
  const current = revision;
  const view = (promotionDialog = {
    key: --promotionTicket,
    revision: current,
    started: false,
    active: false,
    render(m, restricted) {
      if (!$('modal').open || current !== revision) return;
      const best = m?.best || m?.rows?.[0]?.uci;
      const choice = best?.slice(0, 4) === prefix ? best[4] : '';
      for (const button of all('.promotion button')) {
        const k = button.dataset.kind;
        button.classList.toggle('recommended', choice === k);
        const row = m?.rows?.find((v) => v.uci === prefix + k);
        const outcome = m?.promotionProof?.outcomes?.[prefix + k];
        button.querySelector('small').textContent = outcome || (row ? (row.bound || '') + score(row) : '');
      }
      const proof = m?.promotionProof;
      if (choice && proof?.best.length === 1) {
        const outcome = proof.outcomes[prefix + choice];
        msg.textContent =
          (outcome === 'Mate'
            ? 'Mate in one'
            : outcome === 'Win'
              ? 'Only winning promotion'
              : 'Only drawing promotion') +
          ' · ' +
          names[choice];
        return;
      }
      msg.textContent = choice
        ? (m.done && !m.stopped ? 'Recommended' : 'Current choice') +
          ' · ' +
          names[choice] +
          (restricted ? ' for this promotion' : '')
        : restricted
          ? 'Comparing all four pieces…'
          : 'Analyzing the position…';
    },
    follow(m) {
      if (current !== revision || !$('modal').open) return;
      view.render(m, false);
      if (m.done && !m.stopped && m.best?.slice(0, 4) !== prefix) beginCompare(false);
    },
    receive(m) {
      if (!view.active || current !== revision) return;
      if (m.type === 'retry') return;
      if (m.type !== 'promotion' || m.stopped) {
        msg.textContent = 'Comparison unavailable. Choose a piece.';
        view.active = false;
        return;
      }
      view.render(m, true);
      if (m.done) view.active = false;
    },
  });
  function beginCompare(explicit) {
    if (view.started || current !== revision || skipTurn() || waiting || game !== 'study') return;
    if (explicit && busy) toggle();
    clearTimeout(autoTimer);
    cancelForecast();
    view.active = view.started = true;
    show('comparePieces', false);
    view.render(null, true);
    send('promote', { ...jobSettings(), prefix, key: view.key, focus: false });
  }
  compare.onclick = () => beginCompare(true);
  if (!busy && (!result || result.stopped || result.best?.slice(0, 4) !== prefix)) beginCompare(false);
  else {
    if (result) view.render(result, false);
    compare.textContent = busy ? 'Stop main search and compare four' : 'Compare all four';
  }
}
function attempt(a, b) {
  const moves = manualMoves(a),
    action = moves === otherLegal ? 'alternate' : 'play';
  const options = moves.filter((u) => u.startsWith(a + b));
  if (!options.length) return false;
  if (options.length === 1) {
    change(action, { uci: options[0] });
    return true;
  }
  const assist = action === 'play' && game === 'study' && !skipTurn() && !window.sharingSession?.blocked;
  dialog(
    'Promote pawn',
    '<div class="promotion"></div>' +
      (assist
        ? '<div id="promoteAdvice" role="status">Analyzing the position…</div><button id="comparePieces" class="outline wide">Compare all four</button>'
        : ''),
  );
  for (const m of options) {
    const el = document.createElement('button');
    el.innerHTML = piece(isWhite(pieces[a]) ? m[4].toUpperCase() : m[4]);
    el.dataset.kind = m[4];
    el.title = names[m[4]];
    el.innerHTML += '<span>' + names[m[4]] + '</span><small></small>';
    el.onclick = () => {
      endPromotion();
      closeModal();
      change(action, { uci: m });
    };
    document.querySelector('.promotion').appendChild(el);
  }
  if (assist) advisePromotion(a + b);
  return true;
}
function touch(s) {
  if (game === 'edit') {
    if (tool) {
      place(null, s, tool);
      return;
    }
    if (selected && selected !== s) {
      place(selected, s, draft[selected]);
      return;
    }
    selected = draft[s] && selected !== s ? s : null;
  } else {
    if (selected && attempt(selected, s)) return;
    if (pieces[s] && !playable(s) && game === 'study' && !board.end)
      toast(
        board.check && isWhite(pieces[s]) !== (board.turn === 'w')
          ? (board.turn === 'w' ? 'White' : 'Black') +
              ' to move. Use Edit pieces for free placement.'
          : 'This piece has no legal move.',
      );
    selected = selected !== s && playable(s) ? s : null;
  }
  draw();
}
function pointer(e) {
  if (e.button !== 0 || !board || waiting || !e.isPrimary) return;
  // Recover when a previous release happened outside the window.
  if (drag) cancelDrag();
  const cell = e.target.closest('[data-square],[data-piece]');
  if (!cell) return;
  e.preventDefault();
  const s = cell.dataset.square,
    p = cell.dataset.piece || pieces[s];
  // The individual cells are replaced during a drag. Capture on their stable parent.
  const surface = s ? $('squares') : $('palette');
  if (surface.hasPointerCapture(e.pointerId) || e.buttons & 1) surface.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    s,
    p,
    cell,
    dragging: false,
    can: !!p && (game === 'edit' || playable(s)),
  };
}
$('squares').onpointerdown = $('palette').onpointerdown = pointer;
$('squares').oncontextmenu = (e) => {
  e.preventDefault();
  const s = e.target.closest('[data-square]')?.dataset.square;
  if (waiting || !board || drag) return;
  if (s && game === 'edit') place(null, s, 'erase');
  else if (s && game === 'study') window.boardTools?.onSquare(s);
  else {
    selected = null;
    draw();
  }
};
window.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id || !drag.can) return;
  if (!drag.dragging && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
    drag.dragging = true;
    if (drag.s) {
      selected = drag.s;
      draw();
      document.querySelector('[data-square="' + drag.s + '"]').classList.add('dragging');
    }
    const ghost = document.createElement('div');
    ghost.id = 'ghost';
    ghost.innerHTML = piece(drag.p);
    ghost.style.width = $('board').clientWidth / 8 + 'px';
    document.body.appendChild(ghost);
  }
  if (drag.dragging) {
    $('ghost').style.left = e.clientX + 'px';
    $('ghost').style.top = e.clientY + 'px';
  }
});
function cancelDrag() {
  drag = null;
  $('ghost')?.remove();
  selected = null;
  draw();
}
window.addEventListener('pointercancel', cancelDrag);
window.addEventListener('blur', () => {
  if (drag) cancelDrag();
});
window.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const { s, p, dragging } = drag;
  drag = null;
  $('ghost')?.remove();
  const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-square]')?.dataset.square;
  if (dragging) {
    selected = null;
    if (game === 'edit' && t) place(s, t, p);
    else if (game !== 'edit' && t && attempt(s, t)) {
      if (!waiting) draw();
    } else {
      if (game === 'study' && t && t !== s)
        toast('That move is illegal. Select the piece to see its legal squares.');
      draw();
    }
  } else if (!s) chooseTool(p);
  else if (t === s) touch(s);
});
$('squares').onkeydown = (e) => {
  const s = e.target.dataset.square;
  if (!s) return;
  if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && game === 'study') {
    e.preventDefault();
    window.boardTools?.onSquare(s);
    return;
  }
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 };
  if (e.key === 'Enter' || e.key === ' ' || e.key in moves) {
    e.stopPropagation();
    e.preventDefault();
    if (waiting) return;
    if (e.key in moves) {
      const list = all('#squares .cell'),
        idx = list.indexOf(e.target),
        target = idx + moves[e.key],
        n = list[target];
      if (Math.abs(moves[e.key]) === 1 && Math.floor(idx / 8) !== Math.floor(target / 8)) return;
      if (n) {
        e.target.tabIndex = -1;
        n.tabIndex = 0;
        n.focus();
      }
    } else {
      touch(s);
    }
  }
};
function compose() {
  const rows = [];
  for (let i = 8; i; i--) {
    let row = '',
      spaces = 0;
    for (const f of files) {
      const p = draft[f + i];
      if (p) {
        row += (spaces || '') + p;
        spaces = 0;
      } else spaces++;
    }
    rows.push(row + (spaces || ''));
  }
  return [
    rows.join('/'),
    $('side').value,
    [...rights].filter((c) => $(c).checked).join('') || '-',
    $('ep').value,
    $('half').value,
    $('full').value,
  ].join(' ');
}
function editDraw(record = true) {
  const fen = compose();
  if (record && fen !== editHistory[editAt]) {
    editHistory.splice(editAt + 1);
    editHistory.push(fen);
    editAt = editHistory.length - 1;
  }
  $('back').disabled = editAt === 0;
  $('forward').disabled = editAt === editHistory.length - 1;
  $('apply').disabled = true;
  send('validate', { text: fen, check: ++check });
  draw();
}
function editLoad(fen, record = true) {
  draft = unpack(fen);
  const [, side, r, ep, half, full] = fen.split(' ');
  $('side').value = side;
  $('ep').value = ep;
  $('half').value = half;
  $('full').value = full;
  for (const c of rights) $(c).checked = r.includes(c);
  selected = null;
  editDraw(record);
}
function chooseTool(p) {
  selected = null;
  tool = tool === p ? '' : p;
  all('#palette button').forEach((el) => {
    el.classList.toggle('active', el.dataset.piece === tool);
    el.setAttribute('aria-pressed', String(el.dataset.piece === tool));
  });
  $('erase').classList.toggle('active', tool === 'erase');
  draw();
}
function place(src, dest, p) {
  if (src) delete draft[src];
  if (p === 'erase') delete draft[dest];
  else draft[dest] = p;
  selected = null;
  for (const [c, k, r, pieceName] of [
    ['K', 'e1', 'h1', 'K'],
    ['Q', 'e1', 'a1', 'K'],
    ['k', 'e8', 'h8', 'k'],
    ['q', 'e8', 'a8', 'k'],
  ]) {
    if (draft[k] !== pieceName || draft[r] !== (k === 'e1' ? 'R' : 'r')) $(c).checked = false;
  }
  editDraw();
}
function checkEditor(m) {
  if (m.check !== check || game !== 'edit') return;
  $('validation').textContent = m.error || 'Valid position';
  $('validation').className = m.error ? 'bad' : '';
  $('apply').disabled = !!m.error;
}
for (const n of '36') for (const f of files) $('ep').add(new Option(f + n, f + n));
for (const p of 'KQRBNPkqrbnp') {
  const el = document.createElement('button');
  el.dataset.piece = p;
  el.innerHTML = piece(p);
  el.title = (isWhite(p) ? 'White ' : 'Black ') + names[p.toLowerCase()];
  el.setAttribute('aria-label', el.title);
  el.setAttribute('aria-pressed', 'false');
  el.onclick = (e) => {
    if (!e.detail) chooseTool(p);
  };
  $('palette').appendChild(el);
}
for (const id of ['side', 'ep', 'half', 'full', ...rights]) $(id).oninput = () => editDraw();
function openPieces() {
  if (!board || waiting || game !== 'study' || drag) return false;
  invalidate();
  setGame('edit');
  editHistory = [];
  editAt = -1;
  tool = '';
  editLoad(board.fen);
  chooseTool('');
  clearStats();
  gauge(null);
  runButton();
  return true;
}
$('edit').onclick = () => {
  if (game === 'edit') return $('cancelEdit').click();
  if (openPieces() && matchMedia('(max-width: 740px)').matches)
    $('palette').scrollIntoView({ block: 'nearest' });
};
$('erase').onclick = () => chooseTool('erase');
$('cancelEdit').onclick = () => {
  if (game === 'edit' && !waiting) review();
};
$('clear').onclick = () => editLoad('8/8/8/8/8/8/8/8 w - - 0 1');
$('initial').onclick = () => editLoad(initial);
$('back').onclick = () => {
  if (editAt > 0) editLoad(editHistory[--editAt], false);
};
$('forward').onclick = () => {
  if (editAt + 1 < editHistory.length) editLoad(editHistory[++editAt], false);
};
$('apply').onclick = () => {
  if (waiting || game !== 'edit' || $('apply').disabled) return;
  if (compose() === board.fen) return review();
  const original = { ...snapshot(), branches };
  change('fen', { text: compose() }, () => {
    branches = [...original.branches.slice(-31), { pgn: original.pgn, path: original.path, ply: original.ply }];
    setGame('study');
  });
};
function transfer(read) {
  if (!board || game === 'edit' || waiting) return;
  let fmt = 'fen';
  dialog(
    read ? 'Import a position or game' : 'Export',
    '<div class="choice"><button id="fen" class="active">FEN</button><button id="pgn">PGN</button></div>' +
      '<textarea id="notation" spellcheck="false" aria-label="Chess notation" ' +
      (read ? 'placeholder="Paste a FEN position or PGN game"' : 'readonly') +
      '></textarea>' +
      '<p id="hint"></p><div class="actions">' +
      (read
        ? '<input id="file" type="file" accept=".pgn,.fen,.txt" hidden><button id="browse">Open file</button><button class="primary" id="load">Import</button>'
        : '<button id="copy">' +
          icon('copy') +
          'Copy</button><button class="primary" id="download">Save file</button>') +
      '</div>',
  );
  const field = $('notation');
  function select(f) {
    fmt = f;
    $('fen').classList.toggle('active', fmt === 'fen');
    $('pgn').classList.toggle('active', fmt === 'pgn');
    $('err').textContent = '';
    $('hint').textContent =
      fmt === 'fen'
        ? 'A single position with all six fields.'
        : read
          ? 'Import one standard chess game. Use the move list to step through it.'
          : 'Complete game with comments and variations. FEN exports only the position on the board.';
    if (!read) field.value = board[fmt];
  }
  $('fen').onclick = () => select('fen');
  $('pgn').onclick = () => select('pgn');
  select('fen');
  if (read) {
    field.oninput = () => {
      if (field.value.trim())
        select(field.value.trim().split(/\s+/)[0].split('/').length === 8 ? 'fen' : 'pgn');
    };
    $('load').onclick = () => change(fmt, { text: field.value.trim() }, () => setGame('study'));
    $('browse').onclick = () => $('file').click();
    $('file').onchange = async () => {
      const f = $('file').files[0];
      if (!f) return;
      if (f.size > 1000000) {
        $('err').textContent = 'Choose a single game under 1 MB.';
        return;
      }
      field.value = await f.text();
      field.oninput();
    };
  } else {
    $('copy').onclick = async () => {
      field.select();
      try {
        await navigator.clipboard.writeText(field.value);
        $('copy').textContent = 'Copied';
      } catch {
        $('err').textContent = 'Press Ctrl+C to copy the selection.';
      }
    };
    $('download').onclick = () => window.chrome.webview.postMessage('save-' + fmt + ':' + field.value);
  }
  field.focus();
}
$('import').onclick = () => transfer(true);
$('export').onclick = () => transfer(false);
function theme() {
  const appearance = prefs.appearance === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.appearance = appearance;
  window.chrome.webview.postMessage('appearance:' + appearance);
  const palette = {
    garden: ['#ebedcf', '#78985d'],
    sage: ['#e7ecdb', '#73988a'],
    walnut: ['#f3e1c6', '#b6815e'],
    slate: ['#e2ebf1', '#738fa6'],
  }[prefs.theme] || ['#ebedcf', '#78985d'];
  document.documentElement.style.setProperty('--light', palette[0]);
  document.documentElement.style.setProperty('--dark', palette[1]);
}
window.addEventListener('keydown', (e) => {
  if (
    !board ||
    waiting ||
    $('modal').open ||
    $('shareDialog').open ||
    $('autoDialog').open ||
    document.querySelector(':popover-open') ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
  )
    return;
  const button = {
    ArrowLeft: game === 'edit' ? 'back' : 'prev',
    ArrowRight: game === 'edit' ? 'forward' : 'next',
    Home: 'first',
    End: 'last',
    e: 'edit',
    E: 'edit',
    f: 'flip',
    F: 'flip',
    ' ': 'run',
  }[e.key];
  if (button && !(e.key === ' ' && e.target.tagName === 'BUTTON')) {
    e.preventDefault();
    $(button).click();
  } else if (e.key === 'Escape') {
    if (drag) cancelDrag();
    else if (game === 'edit') {
      if (tool || selected) chooseTool('');
      else $('cancelEdit').click();
    }
    else {
      selected = null;
      draw();
    }
  }
});
theme();
modes();
setGame('study');
send('info');
send('init', load('study', { emptyBoard: prefs.bookMode !== 'always' }));

function favoriteOpenings(group) {
  const entries = load(group, []);
  return Array.isArray(entries)
    ? entries.filter(
        (r) => Array.isArray(r) && r.length === 3 && r.every((value) => typeof value === 'string'),
      )
    : [];
}
function openBook() {
  if (!board || waiting) return;
  dialog(
    'Opening library',
    '<section id="bookHere" hidden></section><p>Search 3,865 named positions. Choosing a line below starts a new study.</p><input type="search" aria-label="Search openings" maxlength="120" id="lookup" placeholder="Try Najdorf, Italian or C60"><div class="savedOpeningTools"><label>Save for <select id="repSide"><option value="w">White</option><option value="b">Black</option></select></label><button id="onlySaved" aria-pressed="false">★ Favorites</button></div><div id="matches"></div>',
  );
  const input = $('lookup');
  $('repSide').value = prefs.side === 'both' ? board.turn : prefs.side;
  $('repSide').onchange = () => input.oninput();
  $('onlySaved').onclick = () => {
    const b = $('onlySaved');
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    input.oninput();
  };
  input.oninput = () => {
    $('bookHere').hidden = true;
    if ($('onlySaved').getAttribute('aria-pressed') === 'true') {
      const tags = input.value.trim().toLowerCase().split(/\s+/);
      const items = favoriteOpenings('repertoire-' + $('repSide').value).filter((row) =>
        tags.every((t) => row.join(' ').toLowerCase().includes(t)),
      );
      searchResults({ revision, items, query: input.value, savedOnly: true });
    } else send('openings', { revision, query: input.value, here: showBookMoves() });
  };
  input.focus();
  input.oninput();
}
$('book').onclick = openBook;
function showBookMoves() {
  return game === 'study' && !skipTurn() && !board.end && !waiting && !window.sharingSession?.blocked;
}
function searchResults(m) {
  if (
    !$('lookup') ||
    $('lookup').value !== m.query ||
    ($('onlySaved').getAttribute('aria-pressed') === 'true') !== !!m.savedOnly
  )
    return;
  const here = $('bookHere');
  here.replaceChildren();
  here.hidden = true;
  if (m.revision === revision && m.choices?.length && showBookMoves()) {
    here.hidden = false;
    here.innerHTML =
      '<strong>From this position</strong><p>Try a move in your study. Counts show library lines, not win rates.</p><div></div>';
    for (const { uci, san, count } of m.choices) {
      const b = document.createElement('button');
      b.innerHTML = esc(san) + ' <small>' + Number(count).toLocaleString() + '</small>';
      b.title = san + ' appears in ' + count + (count === 1 ? ' line' : ' lines');
      b.dataset.move = uci;
      b.onclick = () => {
        if (m.revision === revision && showBookMoves()) change('play', { uci });
      };
      here.lastChild.appendChild(b);
    }
  }
  const list = $('matches');
  list.replaceChildren();
  list.scrollTop = 0;
  if (!m.items.length)
    list.innerHTML = m.savedOnly
      ? '<p>No matches in this repertoire. Turn off Favorites and select the star beside an opening to add it.</p>'
      : '<p>No openings found. Try a shorter name.</p>';
  const group = 'repertoire-' + $('repSide').value;
  const saved = favoriteOpenings(group);
  for (const [eco, title, pgn] of m.items) {
    const b = document.createElement('button');
    b.innerHTML = '<strong>' + esc(eco) + ' &nbsp; ' + esc(title) + '</strong><span>' + esc(pgn) + '</span>';
    b.onclick = () => change('pgn', { text: pgn + ' *' }, () => setGame('study'));
    const row = document.createElement('div'),
      star = document.createElement('button');
    row.className = 'savedOpeningRow';
    star.className = 'saveOpening';
    star.setAttribute(
      'aria-label',
      'Save ' + title + ' for ' + ($('repSide').value === 'w' ? 'White' : 'Black'),
    );
    const update = () => {
      const active = saved.some((v) => v[2] === pgn);
      star.setAttribute('aria-pressed', String(active));
      star.textContent = active ? '★' : '☆';
    };
    update();
    star.onclick = () => {
      const index = saved.findIndex((v) => v[2] === pgn);
      if (index !== -1) saved.splice(index, 1);
      else saved.push([eco, title, pgn]);
      if (!store(group, saved)) {
        if (index !== -1) saved.splice(index, 0, [eco, title, pgn]);
        else saved.pop();
        return;
      }
      $('err').textContent = '';
      if (m.savedOnly) $('lookup').oninput();
      else update();
    };
    row.append(b, star);
    list.append(row);
  }
}
$('note').onclick = () => {
  if (!board || waiting) return;
  dialog(
    'Position note',
    '<p>Your note is saved with this move and included in PGN exports.</p><textarea id="noteText" aria-label="Position note" maxlength="8000"></textarea><div class="actions"><button class="primary" id="record">Save note</button></div>',
  );
  $('noteText').value = board.comment || '';
  $('noteText').focus();
  $('record').onclick = () => send('note', { revision, text: $('noteText').value });
};

function explore(frames) {
  let i = Math.min(1, frames.length - 1);
  const defenses = result?.best === frames[1]?.uci ? result?.proof?.defenses : null;
  const selectedReply =
    defenses?.findIndex((pair) => pair[0].uci === frames[2]?.uci && pair[1].uci === frames[3]?.uci) ?? -1;
  const verified = selectedReply >= 0 && frames.length === 4;
  dialog(
    verified ? 'Verified mate in two' : 'Explore continuation',
    '<div class="mini" id="mini"></div><div id="steps"></div><div class="actions"><button aria-label="Previous move" id="earlier">' +
      icon('prev') +
      '</button><button id="later" aria-label="Next move">' +
      icon('next') +
      '</button><button class="primary" id="add">Add to study</button></div>',
  );
  if (verified) {
    const group = document.createElement('label');
    group.id = 'verifiedReplies';
    const count = defenses.length;
    group.textContent = count === 1 ? 'Only legal reply' : 'All ' + count + ' legal replies';
    const select = document.createElement('select');
    select.id = 'defenseChoice';
    select.setAttribute('aria-label', 'Opponent reply and verified checkmate');
    defenses.forEach(([reply, mate], index) => {
      select.add(new Option(reply.label + ' → ' + mate.label, index));
    });
    select.selectedIndex = selectedReply;
    select.onchange = () => {
      frames = [...frames.slice(0, 2), ...defenses[select.selectedIndex]];
      frames.forEach((frame, k) => ($('steps').children[k].textContent = frame.label));
      i = 2;
      update();
    };
    if (count === 1) select.disabled = true;
    group.append(select);
    $('steps').before(group);
  }
  function update() {
    const pos = unpack(frames[i].fen),
      last = frames[i].uci || '';
    let view = '';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const sq = files[prefs.flip ? 7 - c : c] + (prefs.flip ? r + 1 : 8 - r);
        view +=
          '<div class="cell ' +
          ((r + c) % 2 ? 'dark ' : '') +
          (last.includes(sq) ? 'last' : '') +
          '">' +
          (pos[sq] ? piece(pos[sq]) : '') +
          '</div>';
      }
    $('mini').innerHTML = view;
    $('earlier').disabled = !i;
    $('later').disabled = i === frames.length - 1;
    $('add').disabled = !i;
    all('#steps button').forEach((b, k) => b.classList.toggle('focus', i === k));
    const b = $('steps').children[i];
    $('steps').scrollTop = b.offsetTop - 35;
  }
  frames.forEach((f, k) => {
    const b = document.createElement('button');
    b.textContent = f.label;
    b.onclick = () => {
      i = k;
      update();
    };
    $('steps').appendChild(b);
  });
  $('earlier').onclick = () => {
    if (i > 0) i--;
    update();
  };
  $('later').onclick = () => {
    if (i + 1 < frames.length) i++;
    update();
  };
  $('add').onclick = () => change('variation', { moves: frames.slice(1, i + 1).map((f) => f.uci) });
  update();
}
