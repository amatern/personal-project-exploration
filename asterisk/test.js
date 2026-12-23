const A = require('./engine.js');
const assert = require('assert');

// notation
assert.equal(A.derive([A.parseRule('k > č / _{i,e}')], 'kika'), 'čika');
assert.equal(A.derive([A.parseRule('{p,t,k} > {b,d,g} / V_V')], 'tapak'), 'tabak');
assert.equal(A.derive([A.parseRule('V > 0 / VC_#')], 'tapa'), 'tap');
assert.equal(A.derive([A.parseRule('0 > y / #_{e,i}')], 'ika'), 'yika');
assert.equal(A.derive([A.parseRule('s > sh / {i,u}_')], 'isa'), 'iša');
assert.equal(A.derive([A.parseRule('k → ch / _i')], 'ki'), 'či');
assert.equal(A.derive([A.parseRule('h → ∅')], 'haha'), 'aa');
assert.throws(() => A.parseRule('k >> '));
assert.throws(() => A.parseRule('{a,b} > {c,d,e}'));
// order matters: the law of palatals
const pal = A.parseRule('k > č / _{i,e}'), col = A.parseRule('{e,o} > a');
assert.equal(A.derive([pal, col], 'keko'), 'čaka');
assert.equal(A.derive([col, pal], 'keko'), 'kaka');

// the backwards solver agrees with brute force over the whole proto space
const space = [];
const rng = A.makeRng(5);
const seen = new Set();
const C = [...A.PROTO_C], V = [...A.PROTO_V];
for (const a of C) for (const b of V) for (const c of C) { space.push(a+b+c); for (const d of V) space.push(a+b+c+d); }
for (const a of V) for (const c of C) for (const d of V) space.push(a+c+d);
for (const a of C) for (const b of V) for (const k of A.CODA) for (const o of A.ONSET2) if (k!==o) for (const d of V) space.push(a+b+k+o+d);
const protoSpace = space.filter(A.isProto);
console.log('proto space', protoSpace.length);
for (let seed = 1; seed <= 8; seed++) {
  const p = A.generate(seed, 3);
  const fwd = p.languages.map(l => protoSpace.map(w => A.derive(l.rules, w)));
  for (const e of p.entries) {
    const brute = protoSpace.filter((w, i) => e.forms.every((f, j) => fwd[j][i] === f)).sort();
    assert.deepStrictEqual(e.solutions, brute, `seed ${seed} ${e.forms}`);
  }
}
console.log('solver matches brute force');

// invariants over many puzzles
for (const level of [1, 2, 3]) {
  let t = Date.now(), worst = 0, amb = 0, total = 0, att = 0;
  const N = 300;
  for (let seed = 1; seed <= N; seed++) {
    const s = Date.now();
    const p = A.generate(seed, level);
    worst = Math.max(worst, Date.now() - s);
    att += p.attempts;
    assert.equal(p.entries.filter(e => e.loan).length, 1);
    assert.equal(new Set(p.languages.map(l => l.name)).size, 3);
    for (const e of p.entries) {
      if (e.loan) { assert.equal(e.solutions.length, 0); continue; }
      assert(e.solutions.includes(e.proto), `seed ${seed} lost ${e.proto}`);
      total++; if (e.solutions.length > 1) amb++;
    }
  }
  console.log(`level ${level}: ${N} puzzles, mean ${((Date.now()-t)/N).toFixed(0)}ms, worst ${worst}ms, attempts ${(att/N).toFixed(1)}, ambiguous words ${(100*amb/total).toFixed(1)}%`);
}
