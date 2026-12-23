const A = require('./engine.js');
const [seed, level] = process.argv.slice(2).map(Number);
const p = A.generate(seed, level);
console.log(p.languages.map(l => l.name + ': ' + l.laws.map(x => x.text).join('  THEN  ')).join('\n'));
for (const e of p.entries) console.log((e.gloss).padEnd(12), e.forms.map(f=>f.padEnd(7)).join(''), e.loan ? 'LOAN' : '*'+e.proto, e.solutions.length>1?'also '+e.solutions:'');
