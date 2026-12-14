/* Card engine: cards, hand evaluation, hand descriptions, equity and outs.
   A card is an integer 0..51: rank = c >> 2 (0 = deuce .. 12 = ace), suit = c & 3. */
(function (root) {
  'use strict';
  const RANKS = '23456789TJQKA';
  const SUITS = 'shdc';
  const SUIT_SYM = ['♠', '♥', '♦', '♣'];
  const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];
  const RANK_NAME = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
  const RANK_PLURAL = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
  const CATS = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];

  const rank = (c) => c >> 2;
  const suit = (c) => c & 3;
  const card = (r, s) => (r << 2) | s;
  const parse = (str) => card(RANKS.indexOf(str[0].toUpperCase()), SUITS.indexOf(str[1].toLowerCase()));
  const parseAll = (str) => str.trim().split(/\s+/).map(parse);
  const str = (c) => RANKS[rank(c)] + SUITS[suit(c)];

  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function deck(exclude) {
    const ex = new Set(exclude || []);
    const d = [];
    for (let c = 0; c < 52; c++) if (!ex.has(c)) d.push(c);
    return d;
  }

  // Score layout: category in the top bits, then up to five tie-break ranks of 4 bits each.
  const pack = (cat, rs) => { let s = cat; for (let i = 0; i < 5; i++) s = s * 16 + (rs[i] === undefined ? 0 : rs[i]); return s; };
  const catOf = (score) => Math.floor(score / 1048576);

  // Highest straight in a 13-bit rank mask, or -1. Returns the top rank (3 for the 5-high wheel).
  function straightTop(mask) {
    for (let top = 12; top >= 4; top--) {
      const need = 0x1f << (top - 4);
      if ((mask & need) === need) return top;
    }
    if ((mask & 0x100f) === 0x100f) return 3; // A-2-3-4-5
    return -1;
  }

  // Evaluate 5 to 7 cards. Returns a comparable score (higher is better).
  function evaluate(cards) {
    const cnt = new Array(13).fill(0), sc = [0, 0, 0, 0], smask = [0, 0, 0, 0];
    let mask = 0;
    for (const c of cards) { const r = c >> 2, s = c & 3; cnt[r]++; sc[s]++; smask[s] |= 1 << r; mask |= 1 << r; }
    let fs = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
    if (fs >= 0) {
      const t = straightTop(smask[fs]);
      if (t >= 0) return pack(8, [t]);
    }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 12; r >= 0; r--) {
      if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r); else if (cnt[r] === 1) singles.push(r);
    }
    if (quads.length) {
      const k = [...trips, ...pairs, ...singles].sort((a, b) => b - a)[0];
      return pack(7, [quads[0], k]);
    }
    if (trips.length >= 2 || (trips.length && pairs.length)) {
      const p = Math.max(trips[1] === undefined ? -1 : trips[1], pairs[0] === undefined ? -1 : pairs[0]);
      return pack(6, [trips[0], p]);
    }
    if (fs >= 0) {
      const rs = [];
      for (let r = 12; r >= 0 && rs.length < 5; r--) if (smask[fs] & (1 << r)) rs.push(r);
      return pack(5, rs);
    }
    const st = straightTop(mask);
    if (st >= 0) return pack(4, [st]);
    if (trips.length) return pack(3, [trips[0], ...singles.slice(0, 2)]);
    if (pairs.length >= 2) {
      const k = [...pairs.slice(2), ...singles].sort((a, b) => b - a)[0];
      return pack(2, [pairs[0], pairs[1], k]);
    }
    if (pairs.length) return pack(1, [pairs[0], ...singles.slice(0, 3)]);
    return pack(0, singles.slice(0, 5));
  }

  function combos(arr, k) {
    const out = [];
    (function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let i = start; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); }
    })(0, []);
    return out;
  }

  // The five cards that make the best hand (first best combination found).
  function bestFive(cards) {
    if (cards.length === 5) return cards.slice();
    let best = null, bs = -1;
    for (const c5 of combos(cards, 5)) { const s = evaluate(c5); if (s > bs) { bs = s; best = c5; } }
    return best;
  }

  function tiebreaks(score) {
    const out = [];
    let s = score;
    for (let i = 0; i < 5; i++) { out.unshift(s % 16); s = Math.floor(s / 16); }
    return out;
  }

  function catName(score) {
    const c = catOf(score);
    if (c === 8 && tiebreaks(score)[0] === 12) return CATS[9];
    return CATS[c];
  }
  // Category index for display: 0..9, with royal flush as 9.
  function catIndex(score) { const c = catOf(score); return c === 8 && tiebreaks(score)[0] === 12 ? 9 : c; }

  const hi = (r) => RANK_NAME[r] + '-high';
  function describe(score) {
    const c = catOf(score), t = tiebreaks(score), P = RANK_PLURAL, N = RANK_NAME;
    switch (c) {
      case 0: return `High card, ${N[t[0]]} (then ${t.slice(1).map((r) => RANKS[r]).join(' ')})`;
      case 1: return `Pair of ${P[t[0]]}, ${N[t[1]]} kicker`;
      case 2: return `Two pair, ${P[t[0]]} and ${P[t[1]]}, ${N[t[2]]} kicker`;
      case 3: return `Three ${P[t[0]]}`;
      case 4: return `Straight, ${hi(t[0])}`;
      case 5: return `Flush, ${hi(t[0])}`;
      case 6: return `Full house, ${P[t[0]]} full of ${P[t[1]]}`;
      case 7: return `Four ${P[t[0]]}`;
      case 8: return t[0] === 12 ? 'Royal flush' : `Straight flush, ${hi(t[0])}`;
    }
    return '';
  }

  // Build a random five-card hand of a given category (0..9).
  function makeHand(cat) {
    for (let tries = 0; tries < 500; tries++) {
      const h = makeTry(cat);
      if (h && new Set(h).size === 5 && catIndex(evaluate(h)) === cat) return shuffle(h);
    }
    throw new Error('makeHand failed for ' + cat);
  }
  function distinctRanks(n, avoid) {
    const pool = shuffle([...Array(13).keys()].filter((r) => !(avoid || []).includes(r)));
    return pool.slice(0, n);
  }
  const rs = () => rnd(4);
  const straightRanks = (top) => (top === 3 ? [3, 2, 1, 0, 12] : [top, top - 1, top - 2, top - 3, top - 4]);
  function suitsFor(r, n) { return shuffle([0, 1, 2, 3]).slice(0, n).map((s) => card(r, s)); }
  function makeTry(cat) {
    switch (cat) {
      case 9: { const s = rs(); return [8, 9, 10, 11, 12].map((r) => card(r, s)); }
      case 8: { const s = rs(); return straightRanks(3 + rnd(9)).map((r) => card(r, s)); }
      case 7: { const [q, k] = distinctRanks(2); return [...suitsFor(q, 4), card(k, rs())]; }
      case 6: { const [t, p] = distinctRanks(2); return [...suitsFor(t, 3), ...suitsFor(p, 2)]; }
      case 5: { const s = rs(); return distinctRanks(5).map((r) => card(r, s)); }
      case 4: return straightRanks(3 + rnd(10)).map((r) => card(r, rs()));
      case 3: { const [t, a, b] = distinctRanks(3); return [...suitsFor(t, 3), card(a, rs()), card(b, rs())]; }
      case 2: { const [p1, p2, k] = distinctRanks(3); return [...suitsFor(p1, 2), ...suitsFor(p2, 2), card(k, rs())]; }
      case 1: { const [p, a, b, c] = distinctRanks(4); return [...suitsFor(p, 2), card(a, rs()), card(b, rs()), card(c, rs())]; }
      case 0: return distinctRanks(5).map((r) => card(r, rs()));
    }
    return null;
  }

  // Monte Carlo all-in equity. hands: array of [c1, c2]. Returns array of equity shares (0..1), ties split.
  function equity(hands, board, trials) {
    board = board || [];
    const used = hands.flat().concat(board);
    const d = deck(used), need = 5 - board.length, eq = new Array(hands.length).fill(0);
    const b = board.slice();
    for (let t = 0; t < trials; t++) {
      // partial Fisher-Yates for the cards we need
      for (let i = 0; i < need; i++) { const j = i + rnd(d.length - i); const x = d[i]; d[i] = d[j]; d[j] = x; b[board.length + i] = d[i]; }
      let best = -1, winners = [];
      for (let h = 0; h < hands.length; h++) {
        const s = evaluate([hands[h][0], hands[h][1], ...b]);
        if (s > best) { best = s; winners = [h]; } else if (s === best) winners.push(h);
      }
      for (const w of winners) eq[w] += 1 / winners.length;
    }
    return eq.map((x) => x / trials);
  }

  // Exact equity on the turn or river (enumerates remaining cards). For 4- or 5-card boards.
  function equityExact(hands, board) {
    const d = deck(hands.flat().concat(board)), eq = new Array(hands.length).fill(0);
    const runouts = board.length === 5 ? [[]] : board.length === 4 ? d.map((c) => [c]) : combos(d, 5 - board.length);
    for (const r of runouts) {
      const b = board.concat(r);
      let best = -1, winners = [];
      hands.forEach((h, i) => { const s = evaluate(h.concat(b)); if (s > best) { best = s; winners = [i]; } else if (s === best) winners.push(i); });
      for (const w of winners) eq[w] += 1 / winners.length;
    }
    return eq.map((x) => x / runouts.length);
  }

  // Cards that give the player a straight or better when the board alone would not.
  function drawOuts(hole, board, minCat) {
    const out = [];
    for (const c of deck(hole.concat(board))) {
      const withC = board.concat(c);
      const mine = catOf(evaluate(hole.concat(withC)));
      const boardOnly = withC.length >= 5 ? catOf(evaluate(withC)) : -1;
      if (mine >= minCat && boardOnly < minCat) out.push(c);
    }
    return out;
  }

  // "AKs", "AKo", "77" for two hole cards
  function shorthand(h) {
    const [a, b] = rank(h[0]) >= rank(h[1]) ? h : [h[1], h[0]];
    if (rank(a) === rank(b)) return RANKS[rank(a)] + RANKS[rank(b)];
    return RANKS[rank(a)] + RANKS[rank(b)] + (suit(a) === suit(b) ? 's' : 'o');
  }

  const PK = { RANKS, SUITS, SUIT_SYM, SUIT_NAME, RANK_NAME, RANK_PLURAL, CATS, rank, suit, card, parse, parseAll, str,
    rnd, shuffle, deck, evaluate, catOf, catIndex, catName, describe, bestFive, combos, makeHand, equity, equityExact, drawOuts, shorthand, tiebreaks };
  if (typeof module !== 'undefined' && module.exports) module.exports = PK; else root.PK = PK;
})(typeof self !== 'undefined' ? self : this);
