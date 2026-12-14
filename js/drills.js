/* Question generators. Each returns a question object the app renders:
   { topic, kind: 'choice' | 'order' | 'pick5', head, body (HTML), choices?, answer, explain (HTML), key }
   - choice: answer is the index into choices
   - order:  hands is an array of 5-card hands, answer is the array of hand indices from strongest to weakest
   - pick5:  cards is the 7 cards, best is the score to match */
(function (root) {
  'use strict';
  const PK = root.PK || require('./poker.js');
  const C = root.CONTENT || require('./content.js');
  const { rnd, shuffle, evaluate, describe, catIndex, CATS } = PK;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pick = (a) => a[rnd(a.length)];
  const LETTERS = 'ABCDE';

  // ---------------------------------------------------------------- Card HTML
  function cardHTML(c, opts) {
    const r = PK.RANKS[PK.rank(c)].replace('T', '10'), s = PK.suit(c);
    const cls = ['pc', 's' + s, opts && opts.dim ? 'dim' : '', opts && opts.hl ? 'hl' : ''].join(' ');
    return `<span class="${cls}" data-c="${c}"><b>${r}</b><i>${PK.SUIT_SYM[s]}</i></span>`;
  }
  function cardsHTML(cards, hlSet) {
    return `<span class="cards">${cards.map((c) => cardHTML(c, hlSet ? { hl: hlSet.has(c), dim: !hlSet.has(c) } : null)).join('')}</span>`;
  }
  const cardText = (c) => PK.RANKS[PK.rank(c)].replace('T', '10') + PK.SUIT_SYM[PK.suit(c)];

  // ---------------------------------------------------------------- Hand strength
  // Category weights so strong hands appear often enough to learn them.
  const CAT_W = [3, 3, 3, 3, 3, 3, 3, 2, 1.5, 0.6];
  function weightedCat(exclude) {
    const ids = CAT_W.map((w, i) => i).filter((i) => !(exclude || []).includes(i));
    const tot = ids.reduce((s, i) => s + CAT_W[i], 0);
    let x = Math.random() * tot;
    for (const i of ids) { x -= CAT_W[i]; if (x < 0) return i; }
    return ids[ids.length - 1];
  }

  function rankHands(opts) {
    const n = (opts && opts.n) || pick([2, 3, 3, 4, 4, 5]);
    for (let tries = 0; tries < 200; tries++) {
      let cats;
      if (Math.random() < 0.45) { // close calls: one or two categories, so kickers and second pairs decide it
        const a = weightedCat([9]), b = Math.random() < 0.5 ? a : Math.max(0, Math.min(8, a + pick([-1, 1])));
        cats = Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
      } else {
        cats = [];
        while (cats.length < n) { const c = weightedCat(cats.length < 9 ? cats : []); cats.push(c); }
      }
      const hands = cats.map((c) => PK.makeHand(c));
      if (new Set(hands.flat()).size !== hands.flat().length && Math.random() < 0.9) continue; // prefer no repeated cards
      const scores = hands.map(evaluate);
      if (new Set(scores).size !== n) continue; // no ties
      const order = [...Array(n).keys()].sort((a, b) => scores[b] - scores[a]);
      return {
        topic: 'rank', kind: 'order', key: 'rank:' + hands.flat().join(','),
        head: 'Rank these hands from strongest to weakest',
        body: '<p class="muted small">Tap the strongest hand first.</p>',
        hands, answer: order,
        explain: '<ol class="xl">' + order.map((i) => `<li><b>${LETTERS[i]}</b>: ${esc(describe(scores[i]))}</li>`).join('') + '</ol>' + closeNote(order.map((i) => scores[i])),
      };
    }
    throw new Error('rankHands failed');
  }
  function closeNote(sorted) {
    for (let i = 0; i + 1 < sorted.length; i++) {
      if (PK.catOf(sorted[i]) === PK.catOf(sorted[i + 1])) {
        const c = PK.catOf(sorted[i]);
        const why = ['compare the highest card, then the next, and so on', 'compare the pair first, then each kicker in order',
          'compare the higher pair, then the lower pair, then the kicker', 'compare the three of a kind, then the kickers',
          'the higher top card wins', 'compare the highest card, then the next, and so on', 'compare the three of a kind first, then the pair',
          'compare the four of a kind, then the kicker', 'the higher top card wins'][c];
        return `<p class="small muted">Same hand type? ${CATS[c]}: ${why}.</p>`;
      }
    }
    return '';
  }

  function catChoices(correct) {
    const pool = [correct];
    const near = shuffle([-2, -1, 1, 2].map((d) => correct + d).filter((c) => c >= 0 && c <= 9));
    while (pool.length < 4 && near.length) pool.push(near.shift());
    while (pool.length < 4) { const c = rnd(10); if (!pool.includes(c)) pool.push(c); }
    pool.sort((a, b) => b - a); // show in ranking order
    return { choices: pool.map((c) => CATS[c]), answer: pool.indexOf(correct) };
  }

  function nameHand() {
    const seven = Math.random() < 0.55;
    const target = weightedCat();
    const five = PK.makeHand(target);
    if (!seven) {
      const s = evaluate(five), ci = catIndex(s), ch = catChoices(ci);
      return { topic: 'name', kind: 'choice', key: 'name:' + five.join(','), head: 'What hand is this?',
        body: cardsHTML(five), choices: ch.choices, answer: ch.answer, explain: `<p><b>${esc(describe(s))}</b></p>` };
    }
    const extra = shuffle(PK.deck(five)).slice(0, 2);
    const all = shuffle(five.concat(extra));
    const hole = all.slice(0, 2), board = all.slice(2);
    const s = evaluate(all), ci = catIndex(s), ch = catChoices(ci);
    const best = new Set(PK.bestFive(all));
    return { topic: 'name', kind: 'choice', key: 'name:' + all.join(','), head: 'What is your best five-card hand?',
      body: `<div class="lbl">Your cards</div>${cardsHTML(hole)}<div class="lbl">Board</div>${cardsHTML(board)}`,
      choices: ch.choices, answer: ch.answer,
      explain: `<p><b>${esc(describe(s))}</b></p><div class="lbl">Best five</div>${cardsHTML(hole, best)} ${cardsHTML(board, best)}` };
  }

  function bestFive() {
    for (let t = 0; t < 100; t++) {
      const target = weightedCat([0]);
      const five = PK.makeHand(target);
      const all = shuffle(five.concat(shuffle(PK.deck(five)).slice(0, 2)));
      const s = evaluate(all);
      // Skip hands where nearly any five work (such as a flush with six suited cards is fine, but high card is dull).
      if (PK.catOf(s) === 0) continue;
      const hole = all.slice(0, 2), board = all.slice(2);
      const best = new Set(PK.bestFive(all));
      return { topic: 'best5', kind: 'pick5', key: 'best5:' + all.join(','), head: 'Tap the five cards that make your best hand',
        hole, board, best: s,
        explain: `<p><b>${esc(describe(s))}</b></p><div class="lbl">One best five</div>${cardsHTML(hole, best)} ${cardsHTML(board, best)}
          <p class="small muted">Any five cards with the same value count as correct. Cards outside the best five never matter, even for ties.</p>` };
    }
    return bestFive();
  }

  function showdown() {
    const players = Math.random() < 0.6 ? 2 : 3;
    const wantTie = players === 2 && Math.random() < 0.15;
    const wantClose = Math.random() < 0.6;
    for (let t = 0; t < 4000; t++) {
      const d = shuffle(PK.deck());
      const hands = Array.from({ length: players }, (_, i) => [d[2 * i], d[2 * i + 1]]);
      const board = d.slice(2 * players, 2 * players + 5);
      const scores = hands.map((h) => evaluate(h.concat(board)));
      const top = Math.max(...scores), winners = scores.map((s, i) => (s === top ? i : -1)).filter((i) => i >= 0);
      if (wantTie && t < 3500 && winners.length < 2) continue;
      if (!wantTie && winners.length > 1) continue;
      const sorted = scores.slice().sort((a, b) => b - a);
      if (!wantTie && wantClose && t < 3500 && PK.catOf(sorted[0]) !== PK.catOf(sorted[1])) continue;
      if (PK.catOf(top) === 0 && Math.random() < 0.7) continue;
      const names = hands.map((_, i) => 'Player ' + (i + 1));
      const choices = names.concat(players === 2 ? ['Split pot'] : []);
      const answer = winners.length > 1 ? choices.length - 1 : winners[0];
      const lines = hands.map((h, i) => {
        const b5 = new Set(PK.bestFive(h.concat(board)));
        return `<div class="sdx${winners.includes(i) ? ' win' : ''}"><strong class="pn">${names[i]}</strong>: ${esc(describe(scores[i]))}<br>${cardsHTML(h, b5)} ${cardsHTML(board, b5)}</div>`;
      }).join('');
      return { topic: 'showdown', kind: 'choice', key: 'sd:' + d.slice(0, 2 * players + 5).join(','), head: 'Showdown: who wins?',
        body: `<div class="lbl">Board</div>${cardsHTML(board)}` + hands.map((h, i) => `<div class="lbl">${names[i]}</div>${cardsHTML(h)}`).join(''),
        choices, answer,
        explain: lines + (winners.length > 1 ? '<p class="small muted">Same best five cards, so the pot is split. Suits never break ties.</p>' : '') };
    }
    return showdown();
  }

  // ---------------------------------------------------------------- Odds and math
  function drawName(flushOuts, straightOuts, straightRanks) {
    const parts = [];
    if (flushOuts) parts.push('a flush draw');
    if (straightOuts) parts.push(straightRanks >= 2 ? 'an open-ended straight draw' : 'a gutshot straight draw');
    return parts.join(' and ');
  }
  function outsDrill() {
    const want = pick([4, 8, 8, 9, 9, 12, 15]);
    for (let t = 0; t < 20000; t++) {
      const d = shuffle(PK.deck());
      const hole = d.slice(0, 2), board = d.slice(2, 2 + (Math.random() < 0.65 ? 3 : 4));
      if (new Set(board.map(PK.rank)).size !== board.length) continue; // unpaired board keeps outs to straights and flushes
      const cur = PK.catOf(evaluate(hole.concat(board)));
      if (cur > 1) continue;
      const outs = PK.drawOuts(hole, board, 4);
      if (outs.length < 4) continue;
      const fl = outs.filter((c) => PK.catOf(evaluate(hole.concat(board, [c]))) >= 5);
      const st = outs.filter((c) => !fl.includes(c));
      const stRanks = new Set(st.map(PK.rank)).size;
      // Prefer the textbook counts but allow others now and then.
      if (outs.length !== want && t < 19000) continue;
      const n = outs.length;
      const opts = new Set([n]);
      for (const x of shuffle([n - 1, n + 1, n - 2, n + 2, n - 4, n + 3, 9, 8, 4, 12, 15, 6])) { if (x > 0 && opts.size < 4) opts.add(x); }
      const choices = [...opts].sort((a, b) => a - b);
      const street = board.length === 3 ? 'Flop' : 'Turn';
      const byRank = (a, b) => PK.rank(b) - PK.rank(a);
      let x = `<p>You have <b>${drawName(fl.length, st.length, stRanks)}</b>: <b>${n} outs</b>.</p>`;
      if (fl.length) x += `<div class="lbl">Flush cards (${fl.length})</div>${cardsHTML(fl.sort(byRank))}`;
      if (st.length) x += `<div class="lbl">Straight cards${fl.length ? ' that aren\'t already flush cards' : ''} (${st.length})</div>${cardsHTML(st.sort(byRank))}`;
      if (fl.length && st.length) x += '<p class="small muted">Straight cards of your flush suit are only counted once.</p>';
      if (fl.length && !st.length) x += '<p class="small muted">13 cards per suit, minus the 4 you can see = 9.</p>';
      if (!fl.length && stRanks === 2) x += '<p class="small muted">Two ranks complete it, 4 cards each = 8.</p>';
      if (!fl.length && stRanks === 1) x += '<p class="small muted">One rank completes it, 4 cards of that rank = 4.</p>';
      return { topic: 'outs', kind: 'choice', key: 'outs:' + hole.concat(board).join(','), head: 'How many outs do you have?',
        body: `<div class="lbl">Your cards</div>${cardsHTML(hole)}<div class="lbl">${street}</div>${cardsHTML(board)}
          <p class="muted small">Count the cards that would give you a straight or a flush.</p>`,
        choices: choices.map(String), answer: choices.indexOf(n), explain: x };
    }
    return outsDrill();
  }

  const C2 = (n) => (n * (n - 1)) / 2;
  function spaced(correct, cands, gap, lo, hi) {
    const out = [correct];
    for (const c of shuffle(cands)) {
      if (out.length >= 4) break;
      if (c >= lo && c <= hi && out.every((o) => Math.abs(o - c) >= gap)) out.push(c);
    }
    let k = 1;
    while (out.length < 4) { const c = correct + gap * k * (k % 2 ? 1 : -1); k++; if (c >= lo && c <= hi && out.every((o) => Math.abs(o - c) >= gap)) out.push(c); if (k > 20) break; }
    return out.sort((a, b) => a - b);
  }

  function hitOdds() {
    const n = pick([4, 4, 6, 8, 8, 9, 9, 12, 15, 2, 5, 10]);
    const flop = Math.random() < 0.5;
    const exact = flop ? 100 * (1 - C2(47 - n) / C2(47)) : (100 * n) / 46;
    const ans = Math.round(exact);
    const rule = flop ? n * 4 : n * 2;
    const choices = spaced(ans, [flop ? n * 2 : n * 4, ans + 10, ans - 10, ans + 20, Math.round(ans / 2), ans * 2], 5, 1, 99);
    const what = { 4: 'a gutshot', 8: 'an open-ended straight draw', 9: 'a flush draw', 15: 'a flush draw plus an open-ended straight draw', 12: 'a flush draw plus a gutshot', 6: 'two overcards (hoping to pair one)', 2: 'a pocket pair hoping to hit a set' }[n];
    const ctx = flop ? 'on the flop and you\'re all-in, so you see both the turn and the river' : 'on the turn, with just the river to come';
    return { topic: 'hitodds', kind: 'choice', key: 'hit:' + n + flop, head: 'What are your chances?',
      body: `<p class="q2">You have <b>${n} outs</b>${what ? ` (${what})` : ''}. You're ${ctx}.</p><p>About how often do you hit?</p>`,
      choices: choices.map((c) => c + '%'), answer: choices.indexOf(ans),
      explain: `<p>Exactly <b>${exact.toFixed(1)}%</b>.</p><p>${flop ? `Rule of 4: ${n} × 4 = ${rule}%.` : `Rule of 2: ${n} × 2 = ${rule}%.`} ${Math.abs(rule - exact) > 4 ? 'The shortcut overstates big draws, so shade it down a bit when you have lots of outs.' : 'Close enough at the table.'}</p>
        <p class="small muted">${flop ? `Exact: 1 − (${47 - n}/47 × ${46 - n}/46). There are 47 unseen cards on the flop.` : `Exact: ${n} ÷ 46. There are 46 unseen cards on the turn.`}</p>` };
  }

  const BET_SIZES = [[1 / 4, 'a quarter-pot'], [1 / 3, 'a third-pot'], [1 / 2, 'a half-pot'], [2 / 3, 'a two-thirds-pot'], [3 / 4, 'a three-quarter-pot'], [1, 'a pot-sized'], [1.5, 'an overbet of 1.5× pot'], [2, 'an overbet of 2× pot']];
  function potSetup() {
    const [f, label] = pick(BET_SIZES);
    const unit = f === 1 / 3 || f === 2 / 3 ? 30 : f === 3 / 4 || f === 1 / 4 ? 20 : 10;
    const pot = unit * (2 + rnd(12));
    const bet = Math.round(pot * f);
    return { pot, bet, label, need: bet / (pot + 2 * bet) };
  }
  function potOdds() {
    const { pot, bet, label, need } = potSetup();
    const ans = Math.round(need * 100);
    const wrong = [Math.round((100 * bet) / (pot + bet)), Math.round((100 * bet) / pot), Math.round((100 * bet) / (pot + 2 * bet)) + 10, ans - 8];
    const choices = spaced(ans, wrong, 4, 5, 95);
    return { topic: 'potodds', kind: 'choice', key: 'pot:' + pot + ':' + bet, head: 'Pot odds',
      body: `<p class="q2">The pot is <b>$${pot}</b>. Your opponent bets <b>$${bet}</b> (${label} bet).</p><p>What is the lowest chance of winning that makes a call break even?</p>`,
      choices: choices.map((c) => c + '%'), answer: choices.indexOf(ans),
      explain: `<p>You call <b>$${bet}</b> to win a final pot of $${pot} + $${bet} + $${bet} = <b>$${pot + 2 * bet}</b>.</p><p>$${bet} ÷ $${pot + 2 * bet} = <b>${(need * 100).toFixed(1)}%</b>.</p>
        <p class="small muted">Handy ones: half-pot bet needs 25%, two-thirds pot needs 28.6%, pot-sized needs 33%, 2× pot needs 40%.</p>` };
  }

  const DRAWS = [[9, 'a flush draw'], [8, 'an open-ended straight draw'], [4, 'a gutshot straight draw'], [15, 'a flush draw and an open-ended straight draw'], [12, 'a flush draw and a gutshot']];
  function callFold() {
    const wantCall = Math.random() < 0.5;
    for (let t = 0; t < 500; t++) {
      const [n, what] = pick(DRAWS);
      const { pot, bet, need } = potSetup();
      const eq = n / 46;
      if (Math.abs(eq - need) < 0.05) continue;
      const call = eq > need;
      if (call !== wantCall && t < 450) continue;
      return { topic: 'callfold', kind: 'choice', key: 'cf:' + n + ':' + pot + ':' + bet, head: 'Call or fold?',
        body: `<p class="q2">On the turn you have <b>${what}</b> (${n} outs). The pot is <b>$${pot}</b> and your opponent bets <b>$${bet}</b>.</p><p>Ignoring future bets, should you call?</p>`,
        choices: ['Call', 'Fold'], answer: call ? 0 : 1,
        explain: `<p>Your chance to hit on the river: ${n} ÷ 46 = <b>${(eq * 100).toFixed(1)}%</b> (rule of 2: ${n * 2}%).</p>
          <p>You need: $${bet} ÷ $${pot + 2 * bet} = <b>${(need * 100).toFixed(1)}%</b>.</p>
          <p><b>${call ? 'Call' : 'Fold'}</b>: ${call ? 'you win often enough to make the call profitable.' : 'you don\'t win often enough for this price.'}</p>
          <p class="small muted">In real games, money you might win after hitting ("implied odds") can make close folds into calls.</p>` };
    }
    return callFold();
  }

  // Preflop all-in matchups, built from patterns players should know.
  const MATCHUPS = [
    { id: 'pairOvers', name: 'Pair vs two overcards', lesson: 'A pair against two higher cards is close to a coin flip, about 55/45 for the pair.',
      make() { const p = 2 + rnd(9); const a = p + 1 + rnd(12 - p), b = p + 1 + rnd(12 - p); return a === b ? null : [[p, p], [a, b]]; } },
    { id: 'pairPair', name: 'Bigger pair vs smaller pair', lesson: 'The bigger pair is about an 80/20 favorite. The smaller pair mostly needs to hit a set.',
      make() { const a = rnd(13), b = rnd(13); return a === b ? null : [[Math.max(a, b), Math.max(a, b)], [Math.min(a, b), Math.min(a, b)]]; } },
    { id: 'dominated', name: 'Dominated hand', lesson: 'Sharing a card with a bigger kicker is "domination": the better kicker is about a 70/30 favorite or better.',
      make() { const s = 3 + rnd(10); const k1 = rnd(s), k2 = rnd(s); return k1 === k2 ? null : [[s, Math.max(k1, k2)], [s, Math.min(k1, k2)]]; } },
    { id: 'oversUnders', name: 'Two overcards vs two undercards', lesson: 'Two higher cards against two lower cards is about 60/40 or a bit better. Suited, connected low cards close the gap.',
      make() { const lo1 = rnd(9), lo2 = rnd(9); if (lo1 === lo2) return null; const m = Math.max(lo1, lo2); const h1 = m + 1 + rnd(12 - m), h2 = m + 1 + rnd(12 - m); return h1 === h2 ? null : [[h1, h2], [lo1, lo2]]; } },
    { id: 'overpair', name: 'Pair vs two undercards', lesson: 'A pair higher than both of the other player\'s cards is about an 80/20 favorite or better.',
      make() { const p = 3 + rnd(10); const a = rnd(p), b = rnd(p); return a === b ? null : [[p, p], [a, b]]; } },
    { id: 'pairMid', name: 'Pair vs one over, one under', lesson: 'A pair against one higher and one lower card is about 70/30 for the pair.',
      make() { const p = 1 + rnd(11); const hi = p + 1 + rnd(12 - p), lo = rnd(p); return [[p, p], [hi, lo]]; } },
  ];
  function dealRanks(r1, r2, suited, used) {
    for (let t = 0; t < 50; t++) {
      const s1 = rnd(4), s2 = r1 === r2 ? (s1 + 1 + rnd(3)) % 4 : suited ? s1 : (s1 + 1 + rnd(3)) % 4;
      const h = [PK.card(r1, s1), PK.card(r2, s2)];
      if (!h.some((c) => used.includes(c))) return h;
    }
    return null;
  }
  function preflop() {
    for (let t = 0; t < 100; t++) {
      const m = pick(MATCHUPS), r = m.make();
      if (!r) continue;
      const h1 = dealRanks(r[0][0], r[0][1], Math.random() < 0.3, []);
      const h2 = h1 && dealRanks(r[1][0], r[1][1], Math.random() < 0.3, h1);
      if (!h2) continue;
      const flip = Math.random() < 0.5;
      const hands = flip ? [h2, h1] : [h1, h2];
      const eq = PK.equity(hands, [], 12000);
      const ans = Math.round(eq[0] * 100);
      const choices = spaced(ans, [ans + 15, ans - 15, ans + 25, ans - 25, 100 - ans, 50], 9, 5, 95);
      if (choices.length < 4) continue;
      const sh = hands.map(PK.shorthand);
      return { topic: 'preflop', kind: 'choice', key: 'pf:' + hands.flat().join(','), head: 'Preflop all-in',
        body: `<div class="lbl">Player 1 <span class="sh">${sh[0]}</span></div>${cardsHTML(hands[0])}<div class="lbl">Player 2 <span class="sh">${sh[1]}</span></div>${cardsHTML(hands[1])}
          <p>They're all-in before the flop. About how often does <b>Player 1</b> win?</p>`,
        choices: choices.map((c) => c + '%'), answer: choices.indexOf(ans),
        explain: `<p>Player 1 about <b>${ans}%</b>, Player 2 about <b>${100 - ans}%</b> (ties split).</p><p><b>${m.name}.</b> ${m.lesson}</p>` };
    }
    return preflop();
  }

  // ---------------------------------------------------------------- Table and rules
  const NAMES = ['Ana', 'Ben', 'Cara', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo'];
  const POS = { 6: ['Button', 'Small blind', 'Big blind', 'Under the gun', 'Hijack', 'Cutoff'],
    9: ['Button', 'Small blind', 'Big blind', 'Under the gun', 'UTG+1', 'UTG+2', 'Lojack', 'Hijack', 'Cutoff'] };
  function tableSVG(n, btn, folded, names) {
    const W = 300, H = 190, cx = W / 2, cy = H / 2, rx = 118, ry = 68;
    let s = `<svg class="tbl" viewBox="0 0 ${W} ${H}"><ellipse cx="${cx}" cy="${cy}" rx="${rx - 22}" ry="${ry - 18}" class="felt"/>`;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / n; // clockwise on screen
      const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      const f = folded.includes(i);
      s += `<g class="seat${f ? ' folded' : ''}"><rect x="${x - 26}" y="${y - 11}" width="52" height="22" rx="11"/><text x="${x}" y="${y + 4}">${names[i]}</text></g>`;
      if (i === btn) {
        const bx = cx + (rx - 40) * Math.cos(a), by = cy + (ry - 30) * Math.sin(a);
        s += `<circle cx="${bx}" cy="${by}" r="9" class="btn"/><text x="${bx}" y="${by + 4}" class="btnt">D</text>`;
      }
    }
    s += `<text x="${cx}" y="${cy + 4}" class="cw">clockwise ↻</text></svg>`;
    return s;
  }
  function position() {
    const n = pick([6, 6, 9, 9, 5, 4]);
    const names = NAMES.slice(0, n);
    const btn = rnd(n);
    const at = (k) => (btn + k) % n;
    const type = pick(n === 6 || n === 9 ? ['sb', 'bb', 'utg', 'flop', 'last', 'next', 'name', 'name', 'flop'] : ['sb', 'bb', 'utg', 'flop', 'last', 'next']);
    let folded = [], q, ans, x;
    if (type === 'sb') { q = 'Who posts the small blind?'; ans = at(1); x = 'The small blind is the first seat to the left (clockwise) of the button.'; }
    if (type === 'bb') { q = 'Who posts the big blind?'; ans = at(2); x = 'The big blind is two seats to the left (clockwise) of the button.'; }
    if (type === 'utg') { q = 'Before the flop, who acts first?'; ans = at(3); x = 'Preflop, the first player to act is the one left of the big blind ("under the gun"). The blinds have already put money in, so they act last.'; }
    if (type === 'next') { q = 'Who has the button on the next hand?'; ans = at(1); x = 'The button moves one seat to the left (clockwise) after every hand.'; }
    if (type === 'flop' || type === 'last') {
      // fold some players, keep at least two in
      const pool = shuffle([...Array(n).keys()]);
      folded = pool.slice(0, Math.min(n - 2, 1 + rnd(n - 2)));
      if (type === 'flop' && Math.random() < 0.6 && !folded.includes(at(1))) folded.push(at(1)); // often the small blind folded
      folded = folded.slice(0, n - 2);
      const active = [...Array(n).keys()].filter((i) => !folded.includes(i));
      const order = [...Array(n).keys()].map((j) => at(j + 1)).filter((i) => active.includes(i)); // from SB clockwise to the button
      if (type === 'flop') { q = 'Faded players have folded. On the flop, who acts first?'; ans = order[0]; x = 'After the flop, action starts with the first player still in the hand to the left of the button, and goes clockwise.'; }
      else { q = 'Faded players have folded. On the flop, who acts last?'; ans = order[order.length - 1]; x = 'After the flop, the button acts last. If the button folded, it\'s the closest player still in to the button\'s right.'; }
    }
    if (type === 'name') {
      const p = rnd(n), seat = at(p);
      const correct = POS[n][p];
      const opts = new Set([correct]);
      for (const o of shuffle(POS[n].slice())) if (opts.size < 4) opts.add(o);
      const choices = shuffle([...opts]);
      return { topic: 'position', kind: 'choice', key: 'posn:' + n + ':' + btn + ':' + seat, head: 'Positions',
        body: tableSVG(n, btn, [], names) + `<p>${n} players. What is <b>${names[seat]}</b>'s position?</p>`,
        choices, answer: choices.indexOf(correct),
        explain: `<p>${names[seat]} is the <b>${correct}</b>.</p><p class="small muted">Going clockwise from the button: ${POS[n].map((pn, j) => `${pn} ${names[at(j)]}`).join(', ')}.</p>` };
    }
    const opts = new Set([ans]);
    const near = shuffle([at(0), at(1), at(2), at(3), at(n - 1), ...[...Array(n).keys()]]);
    for (const o of near) if (opts.size < 4 && !folded.includes(o)) opts.add(o);
    const choices = shuffle([...opts]);
    return { topic: 'position', kind: 'choice', key: 'pos:' + type + n + ':' + btn + ':' + folded.join(','), head: 'Turn order',
      body: tableSVG(n, btn, folded, names) + `<p>${n} players. <b>D</b> is the button. ${q}</p>`,
      choices: choices.map((i) => names[i]), answer: choices.indexOf(ans),
      explain: `<p><b>${names[ans]}</b>. ${x}</p>` };
  }

  function rules(id) {
    const i = id === undefined ? rnd(C.RULES.length) : id;
    const r = C.RULES[i];
    const idx = shuffle(r.c.map((_, j) => j));
    return { topic: 'rules', kind: 'choice', key: 'rules:' + i, head: 'Rules and game flow', body: `<p class="q2">${esc(r.q)}</p>`,
      choices: idx.map((j) => r.c[j]), answer: idx.indexOf(r.a), explain: `<p>${esc(r.x)}</p>` };
  }

  function terms() {
    const T = C.TERMS, i = rnd(T.length), t = T[i];
    const same = shuffle(T.filter((o, j) => j !== i && o.group === t.group));
    const other = shuffle(T.filter((o, j) => j !== i && o.group !== t.group));
    const wrong = same.slice(0, 2).concat(other).slice(0, 3);
    const opts = shuffle([t].concat(wrong));
    if (Math.random() < 0.5) {
      return { topic: 'terms', kind: 'choice', key: 'term:' + i, head: 'What does this mean?', body: `<p class="term">${esc(t.term)}</p>`,
        choices: opts.map((o) => o.def), answer: opts.indexOf(t), small: true, explain: `<p><b>${esc(t.term)}</b>: ${esc(t.def)}</p>` };
    }
    return { topic: 'terms', kind: 'choice', key: 'term:' + i, head: 'Which term fits?', body: `<p class="q2">${esc(t.def)}</p>`,
      choices: opts.map((o) => o.term), answer: opts.indexOf(t), explain: `<p><b>${esc(t.term)}</b>: ${esc(t.def)}</p>` };
  }

  const TOPICS = [
    { id: 'rank', group: 'Hand strength', name: 'Rank the hands', desc: 'Put 2 to 5 hands in order', gen: rankHands },
    { id: 'name', group: 'Hand strength', name: 'Name the hand', desc: 'Read five or seven cards', gen: nameHand },
    { id: 'best5', group: 'Hand strength', name: 'Find the best five', desc: 'Pick your five from seven', gen: bestFive },
    { id: 'showdown', group: 'Hand strength', name: 'Who wins?', desc: 'Showdowns, kickers and split pots', gen: showdown },
    { id: 'position', group: 'The table', name: 'Turn order', desc: 'Blinds, button and who acts when', gen: position },
    { id: 'rules', group: 'The table', name: 'Rules and game flow', desc: `${C.RULES.length} questions`, gen: rules },
    { id: 'terms', group: 'The table', name: 'Terminology', desc: `${C.TERMS.length} poker terms`, gen: terms },
    { id: 'outs', group: 'Odds', name: 'Count your outs', desc: 'Flush and straight draws', gen: outsDrill },
    { id: 'hitodds', group: 'Odds', name: 'Chance to hit', desc: 'Rule of 2 and 4', gen: hitOdds },
    { id: 'potodds', group: 'Odds', name: 'Pot odds', desc: 'What a call needs to win', gen: potOdds },
    { id: 'callfold', group: 'Odds', name: 'Call or fold?', desc: 'Draws against a bet', gen: callFold },
    { id: 'preflop', group: 'Odds', name: 'Preflop matchups', desc: 'Flips, dominated hands, pair vs pair', gen: preflop },
  ];

  const D = { TOPICS, cardHTML, cardsHTML, cardText, esc, rankHands, nameHand, bestFive, showdown, outsDrill, hitOdds, potOdds, callFold, preflop, position, rules, terms, tableSVG, LETTERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.DRILLS = D;
})(typeof self !== 'undefined' ? self : this);
