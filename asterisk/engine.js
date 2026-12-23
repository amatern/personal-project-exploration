/* Asterisk: the engine.
 *
 * A proto-language is invented, daughters are derived from it by ordered sound
 * laws, and every law is then run backwards, so that the game knows exactly
 * which ancestral forms the surviving evidence permits.
 *
 * Every segment is one character, so a word is just a string.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Asterisk = factory();
})(this, function () {
  'use strict';

  const VOWELS = 'aeiouöü';
  const CONSONANTS = 'ptkbdgmnlrswyhfvzxšč';
  const PROTO_C = 'ptkbdgmnlrswyh';
  const PROTO_V = 'aeiou';
  const CODA = 'nmlrs';
  const ONSET2 = 'ptkbdgmn';

  /* ---------- rule notation ---------- */

  // Lets a plain keyboard reach the special letters.
  function normalize(text) {
    return String(text)
      .toLowerCase()
      .replace(/sh/g, 'š')
      .replace(/ch/g, 'č')
      .replace(/o:/g, 'ö')
      .replace(/u:/g, 'ü')
      .normalize('NFC');
  }

  function parseItems(src, where) {
    const items = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '{') {
        const close = src.indexOf('}', i);
        if (close < 0) throw new Error('A “{” is never closed.');
        const members = src.slice(i + 1, close).split(',').map(s => s.trim()).filter(Boolean);
        for (const m of members) {
          if (m.length !== 1 || !(VOWELS + CONSONANTS).includes(m)) {
            throw new Error('“' + m + '” inside { } is not one of the sounds.');
          }
        }
        if (!members.length) throw new Error('Empty { }.');
        items.push({ set: members.join('') });
        i = close + 1;
      } else if (ch === 'V') {
        items.push({ set: VOWELS });
        i++;
      } else if (ch === 'C') {
        items.push({ set: CONSONANTS });
        i++;
      } else if (ch === '#') {
        if (where !== 'env') throw new Error('# (word edge) only belongs after the slash.');
        items.push({ edge: true });
        i++;
      } else if (ch === ' ') {
        i++;
      } else if ((VOWELS + CONSONANTS).includes(ch)) {
        items.push({ set: ch });
        i++;
      } else {
        throw new Error('“' + ch + '” is not one of the sounds.');
      }
    }
    return items;
  }

  // "target > result / before _ after"
  function parseRule(text) {
    // V and C are class symbols, so they survive the lowercasing.
    const src = String(text)
      .replace(/V/g, '\u0001')
      .replace(/C(?!h)/g, '\u0002');
    const s = normalize(src)
      .replace(/\u0001/g, 'V')
      .replace(/\u0002/g, 'C')
      .replace(/→/g, '>')
      .replace(/∅/g, '0')
      .trim();

    const m = s.match(/^([^>]+)>([^/]+)(?:\/(.*))?$/);
    if (!m) throw new Error('Write a law like  k > č / _i');
    const lhs = m[1].trim();
    const rhs = m[2].trim();
    const env = (m[3] || '').trim();

    let left = [];
    let right = [];
    if (env) {
      const parts = env.split('_');
      if (parts.length !== 2) throw new Error('After the slash, mark the sound’s position with one “_”.');
      left = parseItems(parts[0].trim(), 'env');
      right = parseItems(parts[1].trim(), 'env');
    }

    const target = lhs === '0' ? null : parseItems(lhs, 'target');
    const result = rhs === '0' ? null : parseItems(rhs, 'result');
    if (target && target.length !== 1) throw new Error('Change one sound (or one { } set) at a time.');
    if (result && result.length !== 1) throw new Error('A sound becomes one sound (or a matching { } set).');
    if (!target && !result) throw new Error('0 > 0 changes nothing.');

    const rule = { left, right, from: target ? target[0].set : '', to: result ? result[0].set : '' };
    if (!target) {
      if (rule.to.length !== 1) throw new Error('Insert exactly one sound.');
      if (!env) throw new Error('Say where the sound is inserted.');
    } else if (result && rule.to.length !== 1 && rule.to.length !== rule.from.length) {
      throw new Error('The two { } sets need the same number of sounds.');
    }
    return rule;
  }

  function parseLaws(block) {
    const rules = [];
    const errors = [];
    String(block).split('\n').forEach((line, i) => {
      const t = line.trim();
      if (!t || t.startsWith('//')) return;
      try {
        rules.push(parseRule(t));
      } catch (e) {
        errors.push('Line ' + (i + 1) + ': ' + e.message);
      }
    });
    return { rules, errors };
  }

  function matchSide(word, pos, items, dir) {
    // dir -1: walk leftwards from pos-1; dir +1: walk rightwards from pos.
    let p = dir < 0 ? pos - 1 : pos;
    for (let k = 0; k < items.length; k++) {
      const item = items[dir < 0 ? items.length - 1 - k : k];
      if (item.edge) {
        if (dir < 0 ? p !== -1 : p !== word.length) return false;
        continue;
      }
      if (p < 0 || p >= word.length || !item.set.includes(word[p])) return false;
      p += dir;
    }
    return true;
  }

  // All positions are judged against the input, then changed at once.
  function applyRule(rule, word) {
    let out = '';
    if (!rule.from) {
      for (let i = 0; i <= word.length; i++) {
        if (matchSide(word, i, rule.left, -1) && matchSide(word, i, rule.right, 1)) out += rule.to;
        if (i < word.length) out += word[i];
      }
      return out;
    }
    for (let i = 0; i < word.length; i++) {
      const idx = rule.from.indexOf(word[i]);
      if (idx >= 0 && matchSide(word, i, rule.left, -1) && matchSide(word, i + 1, rule.right, 1)) {
        if (rule.to) out += rule.to.length === 1 ? rule.to : rule.to[idx];
      } else {
        out += word[i];
      }
    }
    return out;
  }

  function derive(rules, word) {
    for (const r of rules) word = applyRule(r, word);
    return word;
  }

  /* ---------- running the laws backwards ---------- */

  const MAX_LEN = 8;

  function preimageRule(rule, form) {
    const cands = new Set();
    if (!rule.from) {
      // Insertion: the input had some of these sounds missing.
      const walk = (i, acc) => {
        if (i === form.length) { cands.add(acc); return; }
        walk(i + 1, acc + form[i]);
        if (form[i] === rule.to) walk(i + 1, acc);
      };
      walk(0, '');
    } else if (!rule.to) {
      // Deletion: put up to three of the lost sounds back.
      let frontier = [form];
      cands.add(form);
      for (let depth = 0; depth < 3; depth++) {
        const next = [];
        for (const f of frontier) {
          if (f.length >= MAX_LEN) continue;
          for (let i = 0; i <= f.length; i++) {
            for (const s of rule.from) {
              const g = f.slice(0, i) + s + f.slice(i);
              if (!cands.has(g)) { cands.add(g); next.push(g); }
            }
          }
        }
        frontier = next;
      }
    } else {
      const options = [];
      for (const ch of form) {
        const o = [ch];
        for (let k = 0; k < rule.from.length; k++) {
          const src = rule.from[k];
          const dst = rule.to.length === 1 ? rule.to : rule.to[k];
          if (dst === ch && src !== ch) o.push(src);
        }
        options.push(o);
      }
      const walk = (i, acc) => {
        if (i === options.length) { cands.add(acc); return; }
        for (const c of options[i]) walk(i + 1, acc + c);
      };
      walk(0, '');
    }
    const out = [];
    for (const c of cands) if (applyRule(rule, c) === form) out.push(c);
    return out;
  }

  // CVCV, CVCCV (first of the pair is n m l r s), VCV, or CVC.
  const C = '[' + PROTO_C + ']';
  const V = '[' + PROTO_V + ']';
  const PROTO_RE = new RegExp(
    '^(?:' + C + V + C + V + '|' + C + V + '[' + CODA + '][' + ONSET2 + ']' + V +
    '|' + V + C + V + '|' + C + V + C + ')$');

  function isProto(word) {
    if (!PROTO_RE.test(word)) return false;
    for (let i = 1; i < word.length; i++) if (word[i] === word[i - 1]) return false;
    return true;
  }

  // Every ancestral word that these laws would turn into this attested form.
  function ancestors(rules, form) {
    let layer = new Set([form]);
    for (let i = rules.length - 1; i >= 0; i--) {
      const prev = new Set();
      for (const f of layer) for (const p of preimageRule(rules[i], f)) if (p.length <= MAX_LEN) prev.add(p);
      layer = prev;
      if (!layer.size) break;
    }
    return [...layer].filter(isProto);
  }

  // Every ancestral word that satisfies all the daughters together.
  function solve(languages, forms) {
    let set = ancestors(languages[0].rules, forms[0]);
    for (let i = 1; i < languages.length && set.length; i++) {
      set = set.filter(w => derive(languages[i].rules, w) === forms[i]);
    }
    return set.sort();
  }

  /* ---------- the library of sound laws ---------- */

  const LIBRARY = [
    ['k > č / _{i,e}', 'palatal', 'k is pulled forward before a front vowel.'],
    ['g > y / _{i,e}', 'gfront', 'g melts into a glide before a front vowel.'],
    ['t > s / _i', 'assib', 't turns to a hiss before i.'],
    ['{p,t,k} > {b,d,g} / V_V', 'voicing', 'Voiceless stops between vowels pick up voice.'],
    ['{b,d} > {v,z} / V_V', 'lenition', 'b and d relax into fricatives between vowels.'],
    ['p > f', 'p', 'p loosens into f everywhere.'],
    ['{p,t,k} > {f,s,x} / {r,l}_', 'spirant', 'Stops after r or l become fricatives.'],
    ['V > 0 / VC_#', 'apocope', 'A final vowel falls silent.'],
    ['{b,d,g,v,z} > {p,t,k,f,s} / _#', 'finaldev', 'Voiced sounds lose voice at the end of a word.'],
    ['s > h / #_', 'debucc', 's at the start of a word fades to h.'],
    ['s > r / V_V', 'rhot', 's between vowels becomes r.'],
    ['h > 0', 'hloss', 'h is lost.'],
    ['k > h / #_', 'kh', 'k at the start of a word weakens to h.'],
    ['{e,o} > {i,u}', 'raise', 'The mid vowels rise and merge with i and u.'],
    ['{e,o} > a', 'collapse', 'e and o collapse into a.'],
    ['e > i / _#', 'finale', 'Final e closes to i.'],
    ['{a,o,u} > {e,ö,ü} / _Ci', 'umlaut', 'A vowel leans toward an i in the next syllable.'],
    ['{i,u} > {e,o} / _Ca', 'alower', 'A high vowel is lowered by an a in the next syllable.'],
    ['a > o / w_', 'round', 'a is rounded after w.'],
    ['n > m / _{p,b}', 'nasal', 'n matches the lips of the next sound.'],
    ['{m,n} > 0 / _{p,t,k}', 'nloss', 'A nasal vanishes before a voiceless stop.'],
    ['l > r', 'lr', 'l and r merge as r.'],
    ['r > l / #_', 'rl', 'Initial r becomes l.'],
    ['w > v', 'wv', 'w hardens into v.'],
    ['0 > y / #_{e,i}', 'prothy', 'A y is added before an initial front vowel.'],
    ['s > š / {i,u}_', 'ruki', 's is darkened after i or u.'],
    ['{b,d,g} > {p,t,k}', 'devoice', 'The voiced stops merge with the voiceless ones.'],
    ['y > 0 / #_', 'yloss', 'An initial y is dropped.']
  ].map(([text, id, gloss]) => ({ text, id, gloss, rule: parseRule(text) }));

  // Pairs that would undo or swallow each other within one language.
  const CLASH = [
    ['raise', 'collapse'], ['voicing', 'devoice'], ['p', 'voicing'], ['yloss', 'prothy'],
    ['raise', 'alower'], ['lr', 'rl'], ['hloss', 'debucc'], ['hloss', 'kh'], ['finaldev', 'devoice']
  ];

  // Fairness. Laws in the same group blur the same distinction, so at most one
  // daughter may draw from a group. The other two then testify against it.
  // Without this, two sisters can share a merger and a sound theory of the
  // ancestor gets rejected, which a playtest promptly found.
  const BLURS = [
    ['raise', 'collapse', 'finale', 'alower', 'umlaut', 'round'], // vowel quality
    ['voicing', 'devoice', 'finaldev'],                          // voice
    ['lr', 'rl', 'rhot'],                                        // liquids
    ['debucc', 'kh', 'hloss'],                                   // h
    ['assib', 'spirant'],                                        // t against s
    ['gfront', 'yloss', 'prothy'],                               // y
    ['nasal', 'nloss']                                           // nasals
  ];

  function blursSame(a, b, level) {
    return BLURS.some((group, g) => {
      // Below the top level, a lost final vowel counts against the vowels too.
      const members = g === 0 && level < 3 ? group.concat('apocope') : group;
      return members.includes(a) && members.includes(b);
    });
  }

  /* ---------- the world ---------- */

  const CORE = [
    'water', 'fire', 'mother', 'father', 'eye', 'hand', 'stone', 'night', 'sun', 'name',
    'two', 'dog', 'eat', 'sleep', 'house', 'blood', 'tooth', 'road'
  ];

  const HOMELANDS = [
    {
      id: 'coast', name: 'On a sea coast',
      words: ['salt sea', 'wave', 'net', 'boat', 'seal', 'tide'],
      ending: 'They lived where the land stopped. They told the hour by the tide, and the oldest of them could name a wind by its smell.'
    },
    {
      id: 'mountain', name: 'Among high mountains',
      words: ['snow', 'summit', 'goat', 'cliff', 'glacier', 'eagle'],
      ending: 'They lived above the trees. Every valley was a day’s climb from the next, which may be why their children’s languages drifted so far apart.'
    },
    {
      id: 'steppe', name: 'On open grassland',
      words: ['horse', 'grass', 'wheel', 'herd', 'felt', 'mare’s milk'],
      ending: 'They lived under the whole sky. When the grass thinned they turned their wheels and left, and their words left with them in three directions.'
    },
    {
      id: 'forest', name: 'In deep forest',
      words: ['bear', 'honey', 'bee', 'oak', 'moss', 'owl'],
      ending: 'They lived where noon was green. They knew the bee-trees one by one, and they were careful never to say the bear’s true name too loudly.'
    }
  ];

  const LEVELS = {
    1: { name: 'Apprentice', laws: 2, core: 8, minUnique: 0.9 },
    2: { name: 'Philologist', laws: 3, core: 10, minUnique: 0.85 },
    3: { name: 'Neogrammarian', laws: 4, core: 11, minUnique: 0.75 }
  };

  /* ---------- generation ---------- */

  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length)];
  }

  function shuffle(rng, list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Weighted toward the sounds that feed laws.
  const BAG_C = 'pppttttkkkkbbddggmmnnnllrrsssswwyhh';
  const BAG_V = 'aaaaeeeiiiiooouu';

  function protoWord(rng) {
    for (;;) {
      const C = () => pick(rng, BAG_C);
      const V = () => pick(rng, BAG_V);
      const r = rng();
      let w;
      if (r < 0.55) w = C() + V() + C() + V();
      else if (r < 0.8) w = C() + V() + pick(rng, CODA) + pick(rng, ONSET2) + V();
      else if (r < 0.9) w = V() + C() + V();
      else w = C() + V() + C();
      if (isProto(w)) return w;
    }
  }

  function lawCount(rule, words, rulesBefore) {
    let n = 0;
    for (const w of words) {
      const stage = derive(rulesBefore, w);
      if (applyRule(rule, stage) !== stage) n++;
    }
    return n;
  }

  // Where each law strikes a word: which sound, and what stands either side
  // of it (word edge, vowel or consonant).
  function strikes(rules, word) {
    const kind = c => (c === undefined ? '#' : VOWELS.includes(c) ? 'V' : 'C');
    const out = [];
    rules.forEach((rule, r) => {
      if (rule.from) {
        for (let i = 0; i < word.length; i++) {
          if (rule.from.includes(word[i]) && matchSide(word, i, rule.left, -1) && matchSide(word, i + 1, rule.right, 1)) {
            out.push(r + ':' + kind(word[i - 1]) + '_' + kind(word[i + 1]));
          }
        }
      } else if (applyRule(rule, word) !== word) {
        out.push(r + ':insert');
      }
      word = applyRule(rule, word);
    });
    return out;
  }

  // A loan is only catchable if every law it escaped is seen striking a native
  // word in the same position. Otherwise "except there" would explain it away.
  function provablyForeign(languages, natives, foreign) {
    return languages.every(l => {
      const attested = new Set(natives.flatMap(w => strikes(l.rules, w)));
      return strikes(l.rules, foreign).every(x => attested.has(x));
    });
  }

  function orderMatters(rules, words) {
    for (let i = 0; i + 1 < rules.length; i++) {
      const swapped = [...rules];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      if (words.some(w => derive(rules, w) !== derive(swapped, w))) return true;
    }
    return false;
  }

  function chooseLaws(rng, words, n, used, level) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const chosen = [];
      for (const law of shuffle(rng, LIBRARY)) {
        if (used.some(id => blursSame(law.id, id, level))) continue;
        // Two sisters rarely share a law, and below the top level never.
        if (used.includes(law.id) && (level < 3 || rng() < 0.8)) continue;
        const clash = CLASH.some(([a, b]) =>
          (law.id === a && chosen.some(c => c.id === b)) || (law.id === b && chosen.some(c => c.id === a)));
        if (clash) continue;
        // A law nobody can observe is not part of the puzzle.
        if (lawCount(law.rule, words, chosen.map(c => c.rule)) < 2) continue;
        chosen.push(law);
        if (chosen.length === n) break;
      }
      if (chosen.length < n) continue;
      const rules = chosen.map(c => c.rule);
      const visible = chosen.every((_, i) => {
        const without = rules.filter((__, j) => j !== i);
        return words.filter(w => derive(rules, w) !== derive(without, w)).length >= 2;
      });
      if (visible) return chosen;
    }
    return null;
  }

  function capital(w) {
    return w.charAt(0).toUpperCase() + w.slice(1);
  }

  function tryGenerate(rng, level) {
    const cfg = LEVELS[level];
    const home = pick(rng, HOMELANDS);
    const other = pick(rng, HOMELANDS.filter(h => h !== home));
    const glosses = shuffle(rng, [
      ...shuffle(rng, CORE).slice(0, cfg.core),
      ...shuffle(rng, home.words).slice(0, 3)
    ]);

    const protos = [];
    const seen = new Set();
    while (protos.length < glosses.length) {
      const w = protoWord(rng);
      if (!seen.has(w)) { seen.add(w); protos.push(w); }
    }

    const used = [];
    const languages = [];
    for (let i = 0; i < 3; i++) {
      const laws = chooseLaws(rng, protos, cfg.laws, used, level);
      if (!laws) return null;
      laws.forEach(l => used.push(l.id));
      languages.push({ laws, rules: laws.map(l => l.rule) });
    }

    if (level >= 2 && !languages.some(l => orderMatters(l.rules, protos))) return null;

    const entries = protos.map((proto, i) => ({
      gloss: glosses[i],
      proto,
      forms: languages.map(l => derive(l.rules, proto)),
      loan: false
    }));
    if (entries.some(e => e.forms.some(f => f.length < 2))) return null;

    for (const e of entries) e.solutions = solve(languages, e.forms);
    const unique = entries.filter(e => e.solutions.length === 1).length;
    if (unique / entries.length < cfg.minUnique) return null;
    if (entries.some(e => e.solutions.length > 4)) return null;

    // The intruder: a word borrowed after the family split. It fits no ancestor.
    let loan = null;
    for (let attempt = 0; attempt < 80 && !loan; attempt++) {
      const foreign = protoWord(rng);
      if (seen.has(foreign)) continue;
      if (!provablyForeign(languages, protos, foreign)) continue;
      const forms = languages.map(l => (rng() < 0.3 ? applyRule(pick(rng, l.rules), foreign) : foreign));
      if (forms.some(f => f.length < 2)) continue;
      if (solve(languages, forms).length === 0) {
        loan = { gloss: pick(rng, other.words), proto: null, forms, loan: true, solutions: [] };
      }
    }
    if (!loan) return null;
    entries.splice(Math.floor(rng() * (entries.length + 1)), 0, loan);

    // Each daughter is named by its own word for "speech".
    let names = null;
    for (let attempt = 0; attempt < 50 && !names; attempt++) {
      const speech = protoWord(rng);
      const n = languages.map(l => capital(derive(l.rules, speech)));
      if (new Set(n).size === 3 && n.every(x => x.length >= 3)) {
        names = n;
        languages.speech = speech;
      }
    }
    if (!names) return null;
    languages.forEach((l, i) => { l.name = names[i]; });

    return { level, home, other, languages, entries, speech: languages.speech };
  }

  function generate(seed, level) {
    level = LEVELS[level] ? level : 1;
    const rng = makeRng((seed * 2654435761 + level * 97) >>> 0);
    for (let attempt = 1; attempt <= 500; attempt++) {
      const p = tryGenerate(rng, level);
      if (p) {
        p.seed = seed;
        p.attempts = attempt;
        return p;
      }
    }
    throw new Error('No puzzle could be built from seed ' + seed);
  }

  return {
    VOWELS, CONSONANTS, PROTO_C, PROTO_V, CODA, ONSET2,
    LIBRARY, HOMELANDS, LEVELS,
    normalize, parseRule, parseLaws, applyRule, derive,
    preimageRule, ancestors, solve, strikes, provablyForeign, isProto, generate, makeRng
  };
});
