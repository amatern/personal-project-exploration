/* Asterisk: the page. All puzzle logic lives in engine.js. */
(function () {
  'use strict';
  const A = window.Asterisk;
  const $ = id => document.getElementById(id);

  let puzzle = null;
  let state = null;
  let lastField = null;

  /* ---------- storage (a convenience only; the game works without it) ---------- */

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private window */ }
  }
  const stateKey = () => 'asterisk:' + puzzle.level + ':' + puzzle.seed;
  const save = () => store(stateKey(), state);

  function freshState() {
    return { guess: {}, proven: {}, given: {}, flagged: false, falseFlags: 0, notes: ['', '', ''], hints: [0, 0, 0], home: false };
  }

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const kid of kids) if (kid != null) node.append(kid);
    return node;
  }

  const clean = text => A.normalize(text).replace(/[*\s]/g, '');

  /* ---------- puzzle loading ---------- */

  function open(seed, level) {
    $('loading').hidden = false;
    $('loading').textContent = 'Digging up a language family…';
    $('game').hidden = true;
    // Let the message paint before the search for a fair puzzle begins.
    setTimeout(() => {
      try {
        puzzle = A.generate(seed, level);
      } catch (e) {
        $('loading').textContent = 'That number holds no usable family. Try another.';
        return;
      }
      state = Object.assign(freshState(), load(stateKey()) || {});
      $('seed').value = seed;
      $('level').value = puzzle.level;
      store('asterisk:last', { seed, level: puzzle.level });
      try { history.replaceState(null, '', '#f-' + seed + '-' + puzzle.level); } catch (e) { /* sandbox */ }
      render();
      $('loading').hidden = true;
      $('game').hidden = false;
    }, 30);
  }

  /* ---------- the comparative table ---------- */

  function render() {
    $('inv-c').textContent = [...A.PROTO_C].join(' ');
    $('inv-v').textContent = [...A.PROTO_V].join(' ');

    const table = $('table');
    table.textContent = '';
    const head = el('div', { class: 'row head' }, el('div', null, 'meaning'));
    for (const l of puzzle.languages) head.append(el('div', null, el('b', null, l.name)));
    head.append(el('div', null, 'your reconstruction'));
    table.append(head);

    puzzle.entries.forEach((entry, i) => table.append(buildRow(entry, i)));
    buildNotebook();
    buildFinale();
    refreshAll();
  }

  function buildRow(entry, i) {
    const row = el('div', { class: 'row', id: 'row-' + i }, el('div', { class: 'gloss' }, entry.gloss));
    entry.forms.forEach((f, j) => {
      row.append(el('div', { class: 'cell' },
        el('span', { class: 'lang' }, puzzle.languages[j].name),
        el('span', { class: 'word' }, f),
        el('span', { class: 'mine', id: 'mine-' + i + '-' + j })));
    });
    const input = el('input', {
      id: 'g-' + i, type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false',
      'aria-label': 'Reconstruction of ' + entry.gloss, maxlength: '10',
      oninput: e => {
        state.guess[i] = e.target.value;
        $('verdict-' + i).textContent = '';
        save();
        refreshNotes();
      },
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); test(i); } },
      onfocus: e => { lastField = e.target; }
    });
    input.value = state.guess[i] || '';
    row.append(el('div', { class: 'answer' },
      el('div', { class: 'entry' },
        el('span', { class: 'ast', id: 'ast-' + i, 'aria-hidden': 'true' }),
        input,
        el('button', { type: 'button', id: 'test-' + i, onclick: () => test(i) }, 'Test'),
        el('button', { type: 'button', id: 'flag-' + i, class: 'quiet', onclick: () => flag(i), title: 'Mark as the word borrowed after the split' }, 'Borrowed?')),
      el('div', { class: 'verdict', id: 'verdict-' + i, role: 'status' })));
    if (state.proven[i]) row.classList.add('old');
    return row;
  }

  function say(i, text, cls) {
    const v = $('verdict-' + i);
    v.textContent = text;
    v.className = 'verdict' + (cls ? ' ' + cls : '');
  }

  function test(i) {
    const entry = puzzle.entries[i];
    const g = clean($('g-' + i).value);
    if (!g) return say(i, 'Write the ancestral word first.');
    if (!A.isProto(g)) return say(i, 'The ancestor had no word of that shape. Check the sounds and shapes listed above the table.', 'no');
    const got = puzzle.languages.map(l => A.derive(l.rules, g));
    const hits = puzzle.languages.filter((l, j) => got[j] === entry.forms[j]).map(l => l.name);
    if (hits.length === 3) {
      state.proven[i] = true;
      state.guess[i] = g;
      $('g-' + i).value = g;
      save();
      refreshAll();
      return;
    }
    if (!hits.length) say(i, 'No daughter would have inherited it this way.', 'no');
    else say(i, 'This explains ' + hits.join(' and ') + ', but not ' + puzzle.languages.filter(l => !hits.includes(l.name)).map(l => l.name).join(' or ') + '.', 'no');
  }

  function flag(i) {
    if (puzzle.entries[i].loan) {
      state.flagged = true;
    } else {
      state.falseFlags++;
      say(i, 'This word can still be inherited. Some ancestor explains all three.', 'no');
    }
    save();
    if (state.flagged) refreshAll();
  }

  function refreshRows() {
    puzzle.entries.forEach((entry, i) => {
      const row = $('row-' + i);
      const proven = !!state.proven[i];
      const borrowed = entry.loan && state.flagged;
      row.classList.toggle('proven', proven);
      row.classList.toggle('borrowed', borrowed);
      $('g-' + i).readOnly = proven || borrowed;
      $('g-' + i).disabled = borrowed;
      $('ast-' + i).textContent = proven ? '*' : '';
      $('test-' + i).hidden = proven || borrowed;
      $('flag-' + i).hidden = proven || state.flagged;
      if (proven) {
        const others = entry.solutions.filter(s => s !== clean(state.guess[i]));
        if (state.given[i]) say(i, 'Given to you.');
        else if (others.length) say(i, 'Proven. The evidence would equally allow *' + others.join(', *') + '.');
        else say(i, 'Proven, and no other word would do.');
      }
      if (borrowed) say(i, 'Borrowed. No ancestor could have produced these.');
    });
  }

  const natives = () => puzzle.entries.map((e, i) => [e, i]).filter(([e]) => !e.loan);
  const solved = () => natives().every(([, i]) => state.proven[i]) && state.flagged;

  function refreshAll() {
    refreshRows();
    refreshNotes();
    const n = natives();
    const done = n.filter(([, i]) => state.proven[i]).length;
    $('progress').textContent = done + ' of ' + n.length + ' inherited words reconstructed. ' +
      (state.flagged ? 'The borrowed word is caught.' : 'One word here is borrowed and has not been caught.');
    $('reveal-word').hidden = done === n.length;
    $('finale').hidden = !solved();
    refreshFinale();
  }

  /* ---------- the notebook ---------- */

  function buildNotebook() {
    const pages = $('pages');
    pages.textContent = '';
    puzzle.languages.forEach((l, j) => {
      const area = el('textarea', {
        id: 'notes-' + j, spellcheck: 'false', autocapitalize: 'none', placeholder: 'k > č / _i',
        'aria-label': 'Your sound laws for ' + l.name,
        oninput: e => { state.notes[j] = e.target.value; save(); refreshNotes(); },
        onfocus: e => { lastField = e.target; }
      });
      area.value = state.notes[j] || '';
      pages.append(el('div', null,
        el('h3', null, l.name),
        area,
        el('div', { id: 'err-' + j }),
        el('p', { class: 'fit', id: 'fit-' + j }),
        el('button', {
          type: 'button', id: 'hint-' + j, class: 'quiet',
          onclick: () => { state.hints[j] = Math.min(state.hints[j] + 1, l.laws.length); save(); refreshNotes(); }
        }),
        el('ul', { class: 'revealed', id: 'revealed-' + j })));
    });
  }

  function refreshNotes() {
    puzzle.languages.forEach((l, j) => {
      const { rules, errors } = A.parseLaws(state.notes[j] || '');
      const errBox = $('err-' + j);
      errBox.textContent = '';
      for (const e of errors) errBox.append(el('p', { class: 'err' }, e));

      let tried = 0, fit = 0;
      puzzle.entries.forEach((entry, i) => {
        const cell = $('mine-' + i + '-' + j);
        const g = clean(state.guess[i] || '');
        if (!rules.length || !g || (entry.loan && state.flagged)) { cell.textContent = ''; return; }
        const out = A.derive(rules, g);
        const match = out === entry.forms[j];
        cell.textContent = (match ? '✓ ' : '✗ ') + (out || '∅');
        cell.className = 'mine ' + (match ? 'ok' : 'no');
        tried++;
        if (match) fit++;
      });
      $('fit-' + j).textContent = tried ? 'Your laws turn ' + fit + ' of ' + tried + ' reconstructions into the ' + l.name + ' word.' : '';

      const list = $('revealed-' + j);
      list.textContent = '';
      l.laws.slice(0, state.hints[j]).forEach((law, k) => list.append(el('li', null, (k + 1) + '. ' + law.text)));
      const btn = $('hint-' + j);
      btn.hidden = state.hints[j] >= l.laws.length;
      btn.textContent = state.hints[j] ? 'Reveal the next law' : 'Reveal the first law';
    });
  }

  /* ---------- the ending ---------- */

  function buildFinale() {
    const box = $('homes');
    box.textContent = '';
    A.HOMELANDS.forEach(h => box.append(el('button', {
      type: 'button', id: 'home-' + h.id,
      onclick: () => {
        if (h === puzzle.home) { state.home = true; save(); refreshFinale(); }
        else {
          $('home-msg').textContent = h === puzzle.other
            ? 'One word points that way. Ask yourself how old that word is.'
            : 'The old words don’t say that. Read their meanings again.';
        }
      }
    }, h.name)));
    $('home-msg').textContent = '';
  }

  function refreshFinale() {
    const epi = $('epilogue');
    epi.hidden = !state.home;
    A.HOMELANDS.forEach(h => $('home-' + h.id).setAttribute('aria-pressed', String(state.home && h === puzzle.home)));
    if (!state.home) return;
    $('home-msg').textContent = '';
    epi.textContent = '';

    const loan = puzzle.entries.find(e => e.loan);
    const speech = '*' + puzzle.speech;
    epi.append(el('p', { class: 'ending' }, puzzle.home.ending));
    epi.append(el('p', null,
      'Their word for the way they talked was ' + speech + '. Each daughter still uses it for itself: ' +
      puzzle.languages.map(l => l.name).join(', ') + '.'));
    epi.append(el('p', null,
      'They had no word of their own for “' + loan.gloss + '”. It came later, from strangers, after the three had already gone their ways.'));

    epi.append(el('h3', null, 'What really happened, in order'));
    const grid = el('div', { class: 'pages' });
    for (const l of puzzle.languages) {
      const ol = el('ol', null);
      for (const law of l.laws) ol.append(el('li', null, el('code', null, law.text), el('br'), law.gloss));
      grid.append(el('div', null, el('h3', null, l.name), ol));
    }
    epi.append(grid);

    const given = Object.keys(state.given).length;
    const hints = state.hints.reduce((a, b) => a + b, 0);
    const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
    epi.append(el('p', null,
      'Family no. ' + puzzle.seed + ', ' + A.LEVELS[puzzle.level].name + ': ' +
      (given || hints ? count(given, 'word') + ' given, ' + count(hints, 'law') + ' revealed.' : 'reconstructed without any help.')));
  }

  /* ---------- controls ---------- */

  $('reveal-word').addEventListener('click', () => {
    // Choose the unsolved word on which the daughters disagree most.
    const open = natives().filter(([, i]) => !state.proven[i]);
    if (!open.length) return;
    open.sort((a, b) => new Set(b[0].forms).size - new Set(a[0].forms).size);
    const [entry, i] = open[0];
    state.proven[i] = true;
    state.given[i] = true;
    state.guess[i] = entry.proto;
    $('g-' + i).value = entry.proto;
    $('row-' + i).classList.remove('old');
    save();
    refreshAll();
  });

  $('keys').addEventListener('mousedown', e => e.preventDefault());
  $('keys').addEventListener('click', e => {
    const ch = e.target.dataset.ch;
    const f = lastField;
    if (!ch || !f || !f.isConnected || f.readOnly || f.disabled) return;
    f.setRangeText(ch, f.selectionStart, f.selectionEnd, 'end');
    f.focus();
    f.dispatchEvent(new Event('input', { bubbles: true }));
  });

  $('level').addEventListener('change', () => open(Number($('seed').value) || 1, Number($('level').value)));
  $('seed').addEventListener('change', () => {
    const seed = Math.max(1, Math.min(999999, Math.floor(Number($('seed').value)) || 1));
    open(seed, Number($('level').value));
  });
  $('random').addEventListener('click', () => open(1 + Math.floor(Math.random() * 99999), Number($('level').value)));

  let resetArmed = 0;
  $('reset').addEventListener('click', () => {
    const b = $('reset');
    if (!resetArmed) {
      b.textContent = 'Press again to erase your work';
      resetArmed = setTimeout(() => { resetArmed = 0; b.textContent = 'Start this one over'; }, 3000);
      return;
    }
    clearTimeout(resetArmed);
    resetArmed = 0;
    b.textContent = 'Start this one over';
    state = freshState();
    save();
    render();
  });

  function fromHash() {
    const m = location.hash.match(/^#f-(\d{1,6})-([123])$/);
    return m ? { seed: Number(m[1]), level: Number(m[2]) } : null;
  }
  window.addEventListener('hashchange', () => {
    const h = fromHash();
    if (h && puzzle && (h.seed !== puzzle.seed || h.level !== puzzle.level)) open(h.seed, h.level);
  });

  const start = fromHash() || load('asterisk:last') || { seed: 7, level: 1 };
  $('how').open = !load('asterisk:last');
  open(start.seed, start.level);
})();
