// Engine tests: node test/engine.test.js
const PK = require('../js/poker.js');
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } };
const ev = (s) => PK.evaluate(PK.parseAll(s));
const cat = (s) => PK.catName(ev(s));

// Categories
const cases = [
  ['Ah Kh Qh Jh Th', 'Royal flush'], ['5s 4s 3s 2s As', 'Straight flush'], ['9c 8c 7c 6c 5c', 'Straight flush'],
  ['Qd Qs Qh Qc 2d', 'Four of a kind'], ['3d 3s 3h 9c 9d', 'Full house'], ['Kd 9d 7d 4d 2d', 'Flush'],
  ['5d 4c 3h 2s Ad', 'Straight'], ['Ad Kc Qh Js Td', 'Straight'], ['Qd Kc Ah 2s 3d', 'High card'],
  ['7d 7c 7h Ks 2d', 'Three of a kind'], ['7d 7c 5h 5s 2d', 'Two pair'], ['7d 7c 5h Ks 2d', 'One pair'], ['7d 9c 5h Ks 2d', 'High card'],
  // seven cards
  ['Ah Kh 2h 3h 4h 5h 9c', 'Straight flush'], ['As Ad Ac Ks Kd Kc 2h', 'Full house'], ['As Ad Ks Kd Qs Qd 2h', 'Two pair'],
  ['2h 3h 4h 5h 9h 6c 7c', 'Flush'], ['Ah Ad Ac As 2c 2d 2h', 'Four of a kind'],
];
for (const [h, c] of cases) ok(cat(h) === c, `${h} should be ${c}, got ${cat(h)}`);

// Comparisons
const gt = (a, b) => ok(ev(a) > ev(b), `${a} should beat ${b}`);
const eq = (a, b) => ok(ev(a) === ev(b), `${a} should tie ${b}`);
gt('6s 5d 4h 3c 2s', '5s 4d 3h 2c As');           // 6-high straight beats wheel
gt('Ah Ad 9c 8s 2d', 'Ah Ad 9c 7s 6d');           // kicker
gt('Kh Kd 3c 3s 2d', 'Qh Qd Jc Js Ad');            // two pair top pair
gt('Kh Kd 3c 3s 4d', 'Kh Kd 3c 3s 2d');            // two pair kicker
gt('2h 2d 2c As Ad', 'Ah Kh Qh Jh 9h');            // full house over flush
gt('Qh Qd Qc 2s 2d', 'Jh Jd Jc As Ad');
gt('Ah Jh 9h 7h 2h', 'Ah Jh 9h 6h 5h');
eq('Ah Kd Qc Js 9h', 'As Kc Qd Jh 9s');
ok(PK.describe(ev('Kh Kd 3c 3s 4d')) === 'Two pair, Kings and Threes, Four kicker', 'describe two pair');
ok(PK.describe(ev('5d 4c 3h 2s Ad')) === 'Straight, Five-high', 'describe wheel');

// makeHand produces every category
for (let c = 0; c < 10; c++) for (let i = 0; i < 300; i++) { const h = PK.makeHand(c); ok(h.length === 5 && new Set(h).size === 5 && PK.catIndex(PK.evaluate(h)) === c, 'makeHand ' + c); }

// Random check of evaluate on 7 cards against brute force best-of-21
for (let i = 0; i < 3000; i++) {
  const d = PK.shuffle(PK.deck()).slice(0, 7);
  ok(PK.evaluate(d) === PK.evaluate(PK.bestFive(d)), 'bestFive matches ' + d.map(PK.str).join(' '));
}

// Category frequencies over random 7-card hands are about right (known: pair ~43.8%, two pair ~23.5%, flush ~3.03%, straight ~4.62%)
const freq = new Array(10).fill(0), N = 200000;
for (let i = 0; i < N; i++) freq[PK.catOf(PK.evaluate(PK.shuffle(PK.deck()).slice(0, 7)))]++;
const near = (c, p, tol) => ok(Math.abs(freq[c] / N - p) < tol, `freq ${PK.CATS[c]} ${(freq[c] / N).toFixed(4)} vs ${p}`);
near(1, 0.438, 0.005); near(2, 0.235, 0.005); near(4, 0.0462, 0.002); near(5, 0.0303, 0.002); near(6, 0.026, 0.002);

// Equity: AA vs KK about 82/18, AKo vs QQ about 43/57
const e1 = PK.equity([PK.parseAll('Ah Ad'), PK.parseAll('Kh Kd')], [], 40000);
ok(Math.abs(e1[0] - 0.82) < 0.015, 'AA vs KK ' + e1[0]);
const e2 = PK.equity([PK.parseAll('Ah Kd'), PK.parseAll('Qh Qs')], [], 40000);
ok(Math.abs(e2[0] - 0.43) < 0.015, 'AKo vs QQ ' + e2[0]);
const e3 = PK.equityExact([PK.parseAll('Ah Kh'), PK.parseAll('Qs Qd')], PK.parseAll('2h 7h Qc Jd'));
ok(Math.abs(e3[0] - 10 / 44) < 1e-9, 'turn exact ' + e3[0]); // 7 clean hearts (Jh, Qh fill QQ up) + 3 non-heart tens
// Outs: flush draw = 9, OESD = 8, combo = 15
ok(PK.drawOuts(PK.parseAll('Ah Kh'), PK.parseAll('2h 7h 9c'), 4).length === 9, 'flush draw 9');
ok(PK.drawOuts(PK.parseAll('9c 8d'), PK.parseAll('7h 6s 2c'), 4).length === 8, 'OESD 8');
ok(PK.drawOuts(PK.parseAll('9h 8h'), PK.parseAll('7h 6h Kc'), 4).length === 15, 'combo 15');
ok(PK.drawOuts(PK.parseAll('9c 8d'), PK.parseAll('6h 5s Kc'), 4).length === 4, 'gutshot 4');
ok(PK.shorthand(PK.parseAll('Kh As')) === 'AKo' && PK.shorthand(PK.parseAll('7h 7s')) === '77', 'shorthand');

console.log(fail ? fail + ' failures' : 'All engine tests passed');
process.exit(fail ? 1 : 0);
