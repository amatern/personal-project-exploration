// For any two possible ancestral words one sound apart, how many sisters lose the difference?
const A = require('./engine.js');
const S = [...A.PROTO_C + A.PROTO_V];
for (const level of [1, 2, 3]) {
  let pairs = 0, two = 0, three = 0; const why = {};
  for (let seed = 1; seed <= 60; seed++) {
    const p = A.generate(seed, level);
    for (const e of p.entries.filter(e => !e.loan)) {
      for (let i = 0; i < e.proto.length; i++) for (const c of S) {
        const w = e.proto.slice(0, i) + c + e.proto.slice(i + 1);
        if (w === e.proto || !A.isProto(w)) continue;
        pairs++;
        const lost = p.languages.filter((l, j) => A.derive(l.rules, w) === e.forms[j]);
        if (lost.length === 2) { two++; const k = lost.map(l => l.laws.map(x => x.id).join('+')).join(' | '); why[k] = (why[k] || 0) + 1; }
        if (lost.length === 3) three++;
      }
    }
  }
  console.log(`level ${level}: blurred by two sisters ${(100*two/pairs).toFixed(2)}%, by all three ${(100*three/pairs).toFixed(2)}%`);
  console.log(Object.entries(why).sort((a,b)=>b[1]-a[1]).slice(0,4));
}
