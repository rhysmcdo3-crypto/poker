// Drill tests: node test/drills.test.js
const PK = require('../js/poker.js');
const D = require('../js/drills.js');
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; if (fail < 30) console.log('FAIL', m); } };
for (const t of D.TOPICS) {
  const n = t.id === 'preflop' ? 150 : 1500;
  const t0 = Date.now(), ans = {};
  for (let i = 0; i < n; i++) {
    const q = t.gen();
    ok(q.topic === t.id, t.id + ' topic');
    if (q.kind === 'choice') {
      ok(q.choices.length >= 2 && q.answer >= 0 && q.answer < q.choices.length, t.id + ' answer index ' + JSON.stringify(q.choices) + q.answer);
      ok(new Set(q.choices).size === q.choices.length, t.id + ' duplicate choices ' + JSON.stringify(q.choices));
      ans[q.choices[q.answer]] = (ans[q.choices[q.answer]] || 0) + 1;
    } else if (q.kind === 'order') {
      const sc = q.hands.map(PK.evaluate);
      for (let j = 0; j + 1 < q.answer.length; j++) ok(sc[q.answer[j]] > sc[q.answer[j + 1]], 'rank order');
      ok(q.hands.length >= 2 && q.hands.length <= 5, 'rank count');
    } else if (q.kind === 'pick5') {
      ok(PK.evaluate(q.hole.concat(q.board)) === q.best && q.hole.length === 2 && q.board.length === 5, 'pick5');
    }
    ok(q.explain && q.head, t.id + ' text');
  }
  const ms = (Date.now() - t0) / n;
  console.log(t.id.padEnd(9), ms.toFixed(2) + ' ms/q', t.id === 'outs' || t.id === 'callfold' || t.id === 'position' ? JSON.stringify(ans) : '');
}
// showdown answers include a split pot sometimes, and are correct
let split = 0;
for (let i = 0; i < 1000; i++) { const q = D.showdown(); if (q.choices[q.answer] === 'Split pot') split++; }
ok(split > 30 && split < 300, 'split share ' + split);
// pot odds answer math
const q = D.potOdds(); ok(/%$/.test(q.choices[q.answer]), 'pot odds format');
console.log(fail ? fail + ' failures' : 'All drill tests passed');
process.exit(fail ? 1 : 0);
