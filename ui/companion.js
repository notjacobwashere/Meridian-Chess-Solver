'use strict';
// Offline tools. A study revision scopes every async reply. Every extra search
// is explicit and shares the same cancellable engine as regular analysis.
window.studyTools = (() => {
  const cards = [];
  let serial = 0,
    pending = null,
    uiHits = 0,
    avoided = 0,
    earlyFinishes = 0,
    fullChecks = 0,
    lastUsage,
    usageTimer;
  let recent = [],
    prior = null,
    difficulty = '',
    studyReview = null;
  const savedMoves = 'openingRepertoire';
  const lessons = 'meridianLessons';
  function savedDeck() {
    const data = load(lessons, []);
    const valid = (m) => typeof m?.uci === 'string' && typeof m.san === 'string' && typeof m.pv === 'string';
    return Array.isArray(data)
      ? data
          .filter(
            (x) =>
              typeof x?.fen === 'string' && typeof x.white === 'boolean' && valid(x.best) && valid(x.played),
          )
          .slice(0, 80)
      : [];
  }
  let hasSaved = savedDeck().length > 0;
  function favorites() {
    const data = load(savedMoves, {});
    return typeof data === 'object' && !Array.isArray(data) ? data : {};
  }
  const readable = (bet) => (bet.mate != null ? 'M' + bet.mate : (bet.cp / 100).toFixed(2));
  const trainingLabels = ['Missed mate', 'Allows mate', 'Blunder', 'Mistake', 'Inaccuracy'];
  const openingStyle = {
    e2e4: 'Open lines · central pawn',
    d2d4: 'Central control · supported pawn',
    g1f3: 'Flexible · develop a knight',
    c2c4: 'English · flank pressure',
  };
  const extras = () => window.sharingSession?.following;
  function gap(m) {
    const [a, b] = m?.rows || [];
    if (!a || !b || a.depth !== b.depth || a.bound || b.bound || a.cp == null || b.cp == null) return null;
    const margin = (a.cp - b.cp) * (board.turn === 'w' ? 1 : -1);
    return margin < 0 ? null : margin;
  }
  function likely(move) {
    if (!move || (document.hidden && !extras()) || window.sharingSession?.blocked) return false;
    if (board.legal.length === 1) return true;
    if (!result?.done || result.book || result.cached || result.stopped || game !== 'study') return false;
    if (result.proof?.mate > 1) return true;
    if (result.evidence) {
      const e = result.evidence;
      if (result.decision === 'rechecked' || e.flags?.length || ['close', 'changing'].includes(e.level))
        return false;
      if (e.level === 'confirmed') return e.checkRun >= 3 && e.gap >= 35;
    }
    return result.trend?.run >= 4 && (gap(result) ?? 0) >= 35;
  }
  function classify(m) {
    if (m?.proof) return ['Proven', 'All defenses in the displayed mating proof were checked.'];
    if (board.legal.length === 1) return ['Forced', 'Only one legal move is available.'];
    if (m?.book) {
      if (m.pick && m.pick !== m.best) {
        return [
          'Opening',
          'You selected this prepared alternative. The three-line search ranked ' + m.rows[0].san + ' first.',
        ];
      }
      const same = m.focusMove === m.best;
      return [
        'Opening',
        'Prepared in advance with Stockfish 19. ' +
          (same
            ? 'Both searches agreed on the first move.'
            : 'The separate Focus search preferred a close alternative.') +
          ' Focus depth ' +
          m.focusDepth +
          '.',
      ];
    }
    const a = m?.rows?.[0];
    if (!a) return [];
    if (board.tb && maxEnabled('tables'))
      return ['Endgame', 'Table information is available. Check the halfmove clock and draw rules.'];
    const ev = m.evidence;
    if (ev?.level === 'confirmed')
      return [
        'Checked',
        'All three lines were compared at depth ' +
          a.depth +
          '. A second search considered every legal move and agreed at depth ' +
          ev.checkDepth +
          '. Analyze again uses the full clock.',
      ];
    if (m.decision === 'rechecked')
      return [
        'Reviewed',
        'The extra check was inconclusive. The engine spent the remaining time comparing all three lines.',
      ];
    if (ev?.flags?.includes('draw'))
      return [
        'Draw risk',
        'The current position has occurred before or the halfmove count is near 100. Check the draw rules before continuing.',
      ];
    if (ev?.flags?.includes('promotion'))
      return ['Critical', 'A pawn is one rank away from promotion. Check the available promotion choices.'];
    if (ev?.flags?.includes('offer'))
      return [
        'Critical',
        'The moved piece can be taken. Look at the reply and the follow-up before accepting a material trade.',
      ];
    if (ev?.level === 'changing')
      return ['Changing', 'The lead changed at the last complete depth. A longer search may help.'];
    if (board.check || a.mate != null || a.uci.length === 5 || gap(m) >= 100 || m.review?.offer || difficulty)
      return [
        'Critical',
        difficulty ||
          (board.check
            ? 'Your king is in check.'
            : a.mate != null
              ? 'The search sees a mating line. Check the continuation.'
              : a.uci.length === 5
                ? 'Promotion choice can change the outcome.'
                : m.review?.offer
                  ? 'The leading line offers material.'
                  : 'The two highest comparable evaluations are at least one pawn apart.'),
      ];
    if (ev?.level === 'close')
      return ['Close', 'The two leaders were within 0.20 at depth ' + ev.through + '.'];
    if (ev?.level === 'steady')
      return [
        'Stable',
        'One move led for ' +
          ev.run +
          ' consecutive depths. The recent score range was ' +
          (ev.swing / 100).toFixed(2) +
          ' pawns.',
      ];
    if (!ev && m.trend?.run >= 4 && !a.bound)
      return ['Stable', 'The same move led for ' + m.trend.run + ' complete depths.'];
    if (gap(m) != null && gap(m) < 20)
      return ['Close', 'Less than 0.20 separates the two leading lines at the same depth.'];
    return [
      'Uncertain',
      'There is limited evidence of a stable lead. Try a longer search before relying on the ranking.',
    ];
  }
  const lineKey = () => JSON.stringify([board.root, board.moves.map((m) => m.uci), prefs.side]);
  function boardChanged(msg) {
    if (pending) pending = null;
    if (studyReview?.group !== lineKey()) cards.length = 0;
    difficulty = '';
    if (['new', 'fen', 'pgn', 'sample', 'init', 'alternate'].includes(msg.action)) {
      recent = [];
      studyReview = null;
      prior = null;
    } else if (!['play', 'synchronize'].includes(msg.action) || board.ply !== prior?.ply + 1) prior = null;
  }
  function finished(m) {
    if (m.stopped || !m.rows.length || game !== 'study' || skipTurn()) return;
    if (m.book || m.cached) avoided += budget();
    else if (m.early) {
      earlyFinishes++;
      avoided += Math.max(0, budget() - m.seconds);
    } else if (m.decision === 'rechecked') fullChecks++;
    const a = m.rows[0];
    if (a.bound) return;
    if (
      prior &&
      prior.ply + 1 === board.ply &&
      a.cp != null &&
      prior.cp != null &&
      Math.abs(prior.cp - a.cp) >= 150
    )
      difficulty = 'Evaluation moved by at least 1.50 from the previous position. Check the last move.';
    prior = { ply: board.ply, cp: a.cp };
    recent = recent.filter((x) => x.ply < board.ply);
    recent.push({
      ply: board.ply,
      score: a.mate != null ? Math.sign(a.mate) * 10 : Math.max(-10, Math.min(10, a.cp / 100)),
    });
    recent = recent.slice(-12);
  }
  function refresh(vs) {
    const allowed = game === 'study' && !skipTurn() && !window.sharingSession?.blocked;
    const ready = allowed && vs.length && result.done;
    show('lineTools', !!ready);
    show('reviewGame', game === 'study' && (!!board?.moves.length || hasSaved || cards.length > 0));
    if (!ready) return;
    const shown = displayedLine(vs);
    const [heading, hint] =
      shown.uci !== result.rows[0].uci && !result.book
        ? ['Alternative', 'This is a candidate from the three-line search.']
        : classify(result);
    $('whyMove').textContent = 'Why ' + shown.san + '?';
    $('whyMove').title = heading + ' · ' + hint;
    $('whyMove').dataset.level = heading;
    show('bookMoves', !!result.book);
    $('bookMoves').textContent = result.book === 'choose' ? 'Choose' : 'Repertoire';
    $('compareMove').disabled = !!extras();
    $('compareMove').title = extras()
      ? 'Pause tracking to compare another move'
      : 'Calculate your move against the engine choice';
  }
  const boardKey = () => board.fen.split(' ').slice(0, 4).join(' ');
  function pick(uci) {
    if (
      !result?.book ||
      !board.legal.includes(uci) ||
      waiting ||
      skipTurn() ||
      window.sharingSession?.blocked
    )
      return;
    closeModal();
    if (extras()) {
      if (!result.rows.some((r) => r.uci === uci))
        return toast('This move has no prepared evaluation. Try it in a separate study.');
      window.sharingSession?.cancelAuto?.();
      result.pick = uci;
      preview = -1;
      lines();
      toast('Showing this choice until the board changes.');
    } else change('play', { uci });
  }
  function repertoire() {
    if (!result?.book || skipTurn()) return;
    if (!result.choices) {
      dialog('Opening repertoire', '<p>Reading moves…</p>');
      request('bookChoices', {});
      return;
    }
    const id = boardKey(),
      saved = favorites(),
      own = Array.isArray(saved[id]) ? saved[id] : [];
    const combined = [...result.rows];
    for (const m of result.choices || []) if (!combined.some((r) => r.uci === m.uci)) combined.push(m);
    let html =
      '<p>Choose a move for ' +
      (board.turn === 'w' ? 'White' : 'Black') +
      '. Stars save favorites on this PC. Scores are from White’s perspective.</p><div class="repertoireList">';
    for (const v of combined) {
      const prepared = v.depth != null;
      const desc = (board.ply === 0 && openingStyle[v.uci]) || v.opening || describeMove(v);
      html +=
        '<div><button class="openingPick" data-uci="' +
        esc(v.uci) +
        '" ' +
        (extras() && !prepared ? 'disabled' : '') +
        '><strong>' +
        esc(v.san) +
        '</strong><span>' +
        esc(desc) +
        '</span><b>' +
        (prepared ? esc(score(v)) : 'Library') +
        '</b></button><button class="starMove" data-uci="' +
        esc(v.uci) +
        '" aria-label="Favorite ' +
        esc(v.san) +
        '" aria-pressed="' +
        own.includes(v.uci) +
        '">' +
        (own.includes(v.uci) ? '★' : '☆') +
        '</button></div>';
    }
    dialog(
      'Opening repertoire',
      html +
        '</div><p>Library moves are unscored opening examples. Saved preferences never override an evaluation.</p><button class="outline wide" id="fullBookSearch">Calculate this position now</button>',
    );
    for (const el of all('.openingPick')) el.onclick = () => pick(el.dataset.uci);
    for (const el of all('.starMove'))
      el.onclick = () => {
        const uci = el.dataset.uci,
          idx = own.indexOf(uci);
        if (idx < 0) own.push(uci);
        else own.splice(idx, 1);
        if (own.length) saved[id] = own;
        else delete saved[id];
        if (!store(savedMoves, saved)) {
          if (idx < 0) own.pop();
          else own.splice(idx, 0, uci);
          return;
        }
        $('err').textContent = '';
        el.textContent = idx < 0 ? '★' : '☆';
        el.setAttribute('aria-pressed', String(idx < 0));
        lines();
      };
    $('fullBookSearch').onclick = () => {
      closeModal();
      start();
    };
  }
  function favorite(uci) {
    const moves = favorites()[boardKey()];
    return Array.isArray(moves) && moves.includes(uci);
  }
  function cancelTask() {
    if (pending?.engine) send('stop');
    pending = null;
  }
  function request(action, data, engine = false) {
    cancelTask();
    if (engine) {
      cancelForecast();
      clearTimeout(autoTimer);
      if (busy) {
        send('stop');
        stoppedKey = key;
        busy = false;
        if (result) result.stopped = true;
        status('Stopped');
        runButton();
      }
    }
    pending = { key: 'study-' + ++serial, revision, action, engine };
    send(action, { ...jobSettings(), ...data, key: pending.key });
  }
  function why() {
    if (!result?.rows.length || skipTurn() || window.sharingSession?.blocked) return;
    const first = displayedLine();
    const [heading, note] =
      first.uci !== result.rows[0].uci && !result.book
        ? ['Alternative', 'This is a candidate from the three-line search.']
        : classify(result);
    dialog(
      'Why ' + displayedLine().san + '?',
      '<div class="evidence"><b>' +
        esc(heading) +
        '</b><p>' +
        esc(note) +
        '</p></div><div id="facts">Checking legal replies…</div>',
    );
    const ordered = [first, ...result.rows.filter((r) => r !== first)];
    request('explain', { lines: ordered.map((r) => r.moves) });
  }
  function explain(m) {
    if (!$('facts')) return;
    const lead = m.lines[0];
    let html =
      '<h3>What changes</h3><ul>' + lead.facts.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>';
    if (result?.forcingChecks)
      html +=
        '<p>The engine examined ' +
        Number(result.forcingChecks) +
        (result.forcingChecks === 1 ? ' checking sacrifice' : ' checking sacrifices') +
        ' before comparing all legal moves.</p>';
    if (lead.ideas?.length)
      html +=
        '<h3>Patterns in the line</h3><ul>' +
        lead.ideas.map((idea) => '<li>' + esc(idea) + '</li>').join('') +
        '</ul>';
    if (lead.reply) html += '<p>The expected reply is <strong>' + esc(lead.reply) + '</strong>.</p>';
    html +=
      '<h3>' +
      (board.check ? 'King safety' : 'Threats if you passed') +
      '</h3><p>' +
      (m.threats.length
        ? m.threats.map(esc).join('<br>')
        : 'No immediate mate or unrecapturable capture of a minor or major piece was found. Longer threats are possible.') +
      '</p>';
    if (m.lines.length > 1)
      html +=
        '<h3>Alternatives</h3>' +
        m.lines
          .slice(1)
          .map(
            (v) =>
              '<p><b>' +
              esc(v.san) +
              '</b> · ' +
              esc(v.ideas?.[0] || v.facts[0]) +
              (v.reply ? ' Reply ' + esc(v.reply) + '.' : '') +
              '</p>',
          )
          .join('');
    $('facts').innerHTML =
      html +
      '<small>These observations describe the position and the calculated line. Stability is not a guarantee.</small>';
  }
  const depthChoice =
    '<label class="formlabel">Review depth<select id="reviewDepth"><option value="quick">Quick · 250k nodes</option><option value="deep">Deep · 2M nodes</option></select></label>';
  function compare() {
    if (extras() || skipTurn() || !result?.done) return;
    dialog(
      'Compare a move',
      '<p>Compare any legal move with a fresh Stockfish recommendation. The engine uses equal budgets for the two candidates.</p><label class="formlabel">Your move<select id="candidateMove"></select></label>' +
        depthChoice +
        '<div class="actions"><button class="primary" id="judgeMove" disabled>Compare</button></div><div id="comparison"></div>',
    );
    request('legalList', {});
    $('judgeMove').onclick = () => {
      $('judgeMove').disabled = true;
      $('comparison').textContent = 'Checking both lines…';
      request('compare', { uci: $('candidateMove').value, deep: $('reviewDepth').value === 'deep' }, true);
    };
  }
  function grade(row) {
    return esc(row.label) + (row.loss ? ' · ' + (row.loss / 100).toFixed(2) + ' pawns lost' : '');
  }
  function pair(row) {
    const entries =
      row.best.uci === row.played.uci
        ? [['Match', row.best]]
        : [
            ['Engine', row.best],
            ['Played', row.played],
          ];
    return (
      '<div class="evidence"><b>' +
      grade(row) +
      '</b><p>Scores favor the moving side when positive.' +
      (row.checked ? ' Rechecked at twice the node budget.' : '') +
      '</p></div>' +
      entries
        .map(
          ([name, m]) =>
            '<div class="pairLine"><strong>' +
            name +
            ' · ' +
            esc(m.san) +
            '</strong><b>' +
            esc(readable(m)) +
            ' · d' +
            m.depth +
            '</b><p>' +
            esc(m.pv) +
            '</p></div>',
        )
        .join('')
    );
  }
  function reviewGame() {
    if (extras()) return toast('Pause following before reviewing a game.');
    if (game !== 'study' || !board || waiting) return;
    const group = lineKey();
    if (studyReview?.group !== group) {
      studyReview = null;
      cards.length = 0;
    }
    dialog(
      'Game review',
      '<p>Review the selected line' +
        (prefs.side === 'both' ? ' for both sides' : ' for ' + sideName() + ' only') +
        '. A larger swing gets a second check. Grades are estimates from these searches.</p><div class="reviewControls">' +
        depthChoice +
        '<button class="primary" id="judgeGame">Review ' +
        board.moves.length +
        ' plies</button></div>' +
        '<div id="reviewStatus" role="status"></div><div id="gradeList"></div><div class="trainingTools"><button id="drill" hidden>Practice mistakes</button>' +
        '<button id="saveLessons" hidden>Save exercises</button><button id="savedDrill" hidden>Saved practice</button><button id="clearDrill" hidden>Clear saved</button></div>',
    );
    $('judgeGame').disabled = !board.moves.length;
    $('judgeGame').onclick = () => {
      if (pending?.engine) {
        cancelTask();
        $('judgeGame').textContent = 'Review again';
        $('reviewStatus').textContent = 'Stopped. Completed moves remain available.';
        drillButtons();
        return;
      }
      studyReview = { group, rows: [], complete: false };
      $('gradeList').replaceChildren();
      $('judgeGame').textContent = 'Stop';
      $('reviewStatus').textContent = 'Starting review…';
      cards.length = 0;
      request('review', { deep: $('reviewDepth').value === 'deep' }, true);
      drillButtons();
    };
    $('drill').onclick = () => exercise([...cards], 0);
    $('saveLessons').onclick = () => {
      const saved = [],
        seen = new Set();
      for (const item of [...cards, ...savedDeck()]) {
        const id = item.fen + ' ' + item.best.uci;
        if (!seen.has(id)) {
          saved.push(item);
          seen.add(id);
        }
        if (saved.length === 80) break;
      }
      if (!store(lessons, saved)) return;
      $('err').textContent = '';
      hasSaved = !!saved.length;
      $('saveLessons').textContent = 'Saved locally';
      drillButtons();
    };
    $('savedDrill').onclick = () => exercise(savedPractice(), 0);
    $('clearDrill').onclick = () => {
      localStorage.removeItem(lessons);
      hasSaved = false;
      drillButtons();
    };
    if (studyReview) {
      for (const row of studyReview.rows) appendGrade(row);
      $('reviewStatus').textContent =
        studyReview.rows.length + ' moves reviewed' + (studyReview.complete ? '' : ' · partial');
    }
    drillButtons();
  }
  function savedPractice() {
    return savedDeck().filter((x) => prefs.side === 'both' || prefs.side === (x.white ? 'w' : 'b'));
  }
  function drillButtons() {
    if (!$('drill')) return;
    const active = !!pending?.engine;
    show('drill', !active && cards.length > 0);
    show('saveLessons', !active && cards.length > 0);
    show('savedDrill', !active && savedPractice().length > 0);
    show('clearDrill', !active && hasSaved);
  }
  function appendGrade(row) {
    const node = document.createElement('details');
    const serious = trainingLabels.includes(row.label);
    node.classList.toggle('swing', serious);
    node.innerHTML =
      '<summary><span>' +
      row.num +
      (row.white ? '. ' : '... ') +
      esc(row.played.san) +
      '</span><span>' +
      grade(row) +
      '</span></summary>';
    node.ontoggle = () => {
      if (!node.open || node.children.length > 1) return;
      const content = document.createElement('div');
      content.innerHTML = pair(row) + '<button class="outline wide">Go to this position</button>';
      content.querySelector('button').onclick = () => {
        cancelTask();
        closeModal();
        change('jump', { ply: row.index });
      };
      node.append(content);
    };
    $('gradeList').append(node);
  }
  function exercise(deck, i) {
    cancelTask();
    const row = deck[i];
    const map = unpack(row.fen);
    const squares = Array.from({ length: 64 }, (_, j) => {
      const index = row.white ? j : 63 - j,
        col = index % 8,
        rank = 8 - Math.floor(index / 8);
      const sq = files[col] + rank;
      return (
        '<span class="' +
        ((rank + col) % 2 ? 'dark' : '') +
        '" data-sq="' +
        sq +
        '">' +
        (symbols.includes(map[sq]) ? piece(map[sq]) : '') +
        (j % 8 === 0 ? '<sup>' + rank + '</sup>' : '') +
        (j >= 56 ? '<sub>' + files[col] + '</sub>' : '') +
        '</span>'
      );
    }).join('');
    const options = [row.played, row.best];
    if (Math.random() < 0.5) options.reverse();
    dialog(
      'Practice · ' + (i + 1) + ' of ' + deck.length,
      '<p>' +
        (row.white ? 'White' : 'Black') +
        ' to move. Which move did the review prefer?</p><div class="quizBoard">' +
        squares +
        '</div>' +
        '<div class="answerChoices">' +
        options.map((v) => '<button class="outline">' + esc(v.san) + '</button>').join('') +
        '</div><div id="answerFeedback" role="status"></div>',
    );
    all('.answerChoices button').forEach(
      (button, j) =>
        (button.onclick = () => {
          const correct = options[j].uci === row.best.uci;
          all('.answerChoices button').forEach((el, k) => {
            el.disabled = true;
            el.classList.toggle('right', options[k].uci === row.best.uci);
          });
          for (const el of all('.quizBoard span'))
            if ([row.best.uci.slice(0, 2), row.best.uci.slice(2, 4)].includes(el.dataset.sq))
              el.classList.add('target');
          $('answerFeedback').innerHTML =
            '<strong>' +
            (correct ? 'Correct' : 'Try ' + esc(row.best.san)) +
            '</strong><p>' +
            esc(row.best.pv) +
            '</p><button id="nextLesson" class="primary wide">' +
            (i + 1 === deck.length ? 'Back to review' : 'Next exercise') +
            '</button>';
          $('nextLesson').onclick = () => (i + 1 < deck.length ? exercise(deck, i + 1) : reviewGame());
        }),
    );
  }
  function coach(row) {
    if (pending.action === 'compare') {
      if ($('comparison') && !row.done) $('comparison').innerHTML = pair(row);
      if (row.done && $('judgeMove')) $('judgeMove').disabled = false;
    } else if ($('gradeList') && studyReview) {
      if (!row.done) {
        if (studyReview.rows.at(-1)?.index >= row.index) return;
        studyReview.rows.push(row);
        if (trainingLabels.includes(row.label)) cards.push(row);
        appendGrade(row);
        $('reviewStatus').textContent = 'Ply ' + (row.index + 1) + ' of ' + row.total;
        drillButtons();
      } else {
        studyReview.complete = true;
        $('reviewStatus').textContent =
          studyReview.rows.length +
          ' moves reviewed · ' +
          cards.length +
          ' to practice · ' +
          elapsed(row.seconds);
        $('judgeGame').textContent = 'Review again';
      }
    }
    if (row.done) {
      pending = null;
      drillButtons();
    }
  }
  function dashboard() {
    const priorPanel = $('usagePanel');
    if (priorPanel) {
      priorPanel.remove();
      clearInterval(usageTimer);
      return;
    }
    const node = document.createElement('div');
    node.id = 'usagePanel';
    const items = [
      'Service CPU',
      'Stockfish CPU',
      'Stockfish CPU time',
      'Fresh requests',
      'Opening hits',
      'Saved hits',
      'Predictions used',
      'Search budget skipped',
      'Early finishes',
      'Full comparisons resumed',
    ];
    node.innerHTML =
      '<h3>Session performance</h3><div class="usageGrid">' +
      items.map((label) => '<span>' + label + '<b>–</b></span>').join('') +
      '</div><small>CPU share across logical processors for the chess service and engine. Skipped time includes lookups and the unused portion of early searches. CPU time adds up work across threads.</small>';
    $('usageView').parentNode.after(node);
    lastUsage = null;
    send('usage');
    clearInterval(usageTimer);
    usageTimer = setInterval(() => {
      if (!$('usagePanel') || !$('modal').open) clearInterval(usageTimer);
      else if (!document.hidden) send('usage');
    }, 1000);
  }
  function usage(m) {
    if (!$('usagePanel')) return;
    const pct = (field) => {
      if (
        !lastUsage ||
        m.stamp <= lastUsage.stamp ||
        m[field] === null ||
        lastUsage[field] === null ||
        m[field] < lastUsage[field] ||
        (field === 'engine' && m.active !== lastUsage.active)
      )
        return '–';
      return ((100 * (m[field] - lastUsage[field])) / (m.stamp - lastUsage.stamp) / m.cores).toFixed(1) + '%';
    };
    const values = [
      pct('service'),
      m.active ? pct('engine') : 'Asleep',
      m.engine === null ? '–' : m.engine === 0 ? '0 s' : elapsed(m.engine),
      m.fresh,
      m.bookHits,
      m.savedHits + uiHits,
      m.adopted + ' / ' + m.forecasts,
      avoided ? elapsed(avoided) : '0 s',
      earlyFinishes,
      fullChecks,
    ];
    all('#usagePanel b').forEach((el, i) => (el.textContent = values[i]));
    lastUsage = m;
  }
  function receive(m) {
    if (m.type === 'usage') {
      usage(m);
      return true;
    }
    if (typeof m.key !== 'string' || !m.key.startsWith('study-')) return false;
    if (!pending || pending.key !== m.key || pending.revision !== revision || !$('modal').open) return true;
    if (m.type === 'bookChoices' && result?.book) {
      pending = null;
      result.choices = m.choices;
      repertoire();
    } else if (m.type === 'explanation') {
      explain(m);
      pending = null;
    } else if (m.type === 'legalList' && $('candidateMove')) {
      for (const [san, uci] of m.choices) $('candidateMove').add(new Option(san, uci));
      $('candidateMove').value = result?.rows?.[1]?.uci || m.choices[0][1];
      $('judgeMove').disabled = false;
      pending = null;
    } else if (m.type === 'coach') coach(m);
    else if (m.type === 'failure' || m.type === 'error') {
      $('err').textContent = m.message;
      pending = null;
      if ($('judgeMove')) $('judgeMove').disabled = false;
      if ($('judgeGame')) $('judgeGame').textContent = 'Review again';
      drillButtons();
    }
    return true;
  }
  $('whyMove').onclick = why;
  $('compareMove').onclick = compare;
  $('bookMoves').onclick = repertoire;
  $('reviewGame').onclick = reviewGame;
  $('modal').addEventListener('close', () => {
    cancelTask();
    clearInterval(usageTimer);
  });
  return {
    refresh,
    pick,
    favorite,
    dashboard,
    receive,
    likely,
    finished,
    boardChanged,
    restored() {
      uiHits++;
      avoided += budget();
    },
    history() {
      return recent.map((r) => r.score);
    },
  };
})();
