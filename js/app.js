/* Hold'em Trainer: screens, sessions, progress and storage. */
(function () {
  'use strict';
  const PK = window.PK, D = window.DRILLS, C = window.CONTENT;
  const { esc, cardsHTML, cardHTML, LETTERS } = D;
  const app = document.getElementById('app');
  const TOPIC = Object.fromEntries(D.TOPICS.map((t) => [t.id, t]));
  const GROUPS = [...new Set(D.TOPICS.map((t) => t.group))];

  // ---------------------------------------------------------------- Storage
  const KEY = 'holdemTrainer.v1';
  const defaults = () => ({ v: 1, settings: { len: 10, four: false }, recent: {}, totals: {}, days: [], sessions: [] });
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (!d || d.v !== 1) return defaults();
      const def = defaults();
      return Object.assign(def, d, { settings: Object.assign(def.settings, d.settings || {}) });
    } catch (e) { return defaults(); }
  }
  let data = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { toast('Could not save progress.'); } }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  function record(topic, right) {
    (data.recent[topic] = data.recent[topic] || []).push(right ? 1 : 0);
    if (data.recent[topic].length > 30) data.recent[topic].shift();
    const t = (data.totals[topic] = data.totals[topic] || { n: 0, c: 0 });
    t.n++; if (right) t.c++;
    const k = dayKey(Date.now());
    if (!data.days.includes(k)) { data.days.push(k); if (data.days.length > 400) data.days.shift(); }
    save();
  }
  function acc(topic) { const r = data.recent[topic]; return r && r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; }
  function streak() {
    const set = new Set(data.days); let n = 0; const d = new Date();
    if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const pct = (x) => (x === null || x === undefined ? '–' : Math.round(x * 100) + '%');
  function weakest(n) {
    return D.TOPICS.map((t) => ({ id: t.id, a: (data.recent[t.id] || []).length >= 4 ? acc(t.id) : null }))
      .filter((x) => x.a !== null).sort((a, b) => a.a - b.a).slice(0, n).filter((x) => x.a < 0.9).map((x) => x.id);
  }

  // ---------------------------------------------------------------- UI helpers
  function show(html) { app.innerHTML = html; window.scrollTo(0, 0); }
  let toastT = null;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2500);
  }
  function applyDeck() { document.body.classList.toggle('four', !!data.settings.four); }
  applyDeck();

  // ---------------------------------------------------------------- Navigation
  let screen = 'home';
  const SCREENS = { home: renderHome, learn: renderLearn, progress: renderProgress, settings: renderSettings, results: renderResults };
  function go(name, arg) {
    screen = name;
    if (name !== 'home') history.pushState({ s: name }, '');
    SCREENS[name](arg);
  }
  window.addEventListener('popstate', () => {
    if (screen === 'play' && run && run.done.length) { finish(); return; }
    run = null; screen = 'home'; renderHome();
  });

  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (screen === 'home') renderHome(); });
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  // ---------------------------------------------------------------- Home
  function renderHome() {
    const st = streak(), weak = weakest(3);
    const total = Object.values(data.totals).reduce((s, t) => s + t.n, 0);
    const groups = GROUPS.map((g) => `<h3>${esc(g)}</h3>` + D.TOPICS.filter((t) => t.group === g).map((t) => {
      const a = acc(t.id);
      return `<button class="topic" data-act="start" data-topic="${t.id}"><span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span><em class="${a === null ? 'new' : a >= 0.8 ? 'good' : a >= 0.5 ? 'mid' : 'low'}">${a === null ? 'New' : pct(a)}</em></button>`;
    }).join('')).join('');
    show(`<div class="screen home">
      <header class="hdr"><h1><span class="logo">♠</span> Hold'em Trainer</h1><div class="streak" title="Days in a row">🔥 ${st}</div></header>
      ${total ? '' : '<p class="muted">Short quizzes to learn Texas Hold\'em: reading hands, the flow of a hand, and the odds. New to the game? Start with <b>Learn</b>.</p>'}
      <button class="big primary" data-act="start" data-topic="mix">Quick mix<small>${data.settings.len} questions from every topic</small></button>
      ${weak.length ? `<button class="big" data-act="start" data-topic="weak">Practice weak spots<small>${weak.map((id) => esc(TOPIC[id].name)).join(', ')}</small></button>` : ''}
      <nav class="row3"><button data-act="go" data-to="learn">Learn</button><button data-act="go" data-to="progress">Progress</button><button data-act="go" data-to="settings">Settings</button></nav>
      ${groups}
      ${!standalone() ? (installEvt ? '<button class="install" data-act="install">Install on this phone</button>'
        : '<p class="muted center small">To install: open your browser menu (⋮) and tap <b>Add to Home screen</b> or <b>Install app</b>.</p>') : ''}
    </div>`);
  }

  // ---------------------------------------------------------------- Sessions
  let run = null;
  function startSession(topic) {
    let topics;
    if (topic === 'mix') topics = D.TOPICS.map((t) => t.id);
    else if (topic === 'weak') topics = weakest(3);
    else topics = [topic];
    if (!topics.length) topics = D.TOPICS.map((t) => t.id);
    const weights = {};
    for (const id of topics) { const a = acc(id); weights[id] = a === null ? 1.3 : 1 + 2 * (1 - a); }
    run = { label: topic === 'mix' ? 'Quick mix' : topic === 'weak' ? 'Weak spots' : TOPIC[topic].name, topic, topics, weights,
      len: data.settings.len, done: [], cur: null, seen: new Set(), lastTopic: null };
    screen = 'play';
    history.pushState({ s: 'play' }, '');
    next();
  }
  function pickTopic() {
    let ids = run.topics;
    if (ids.length > 2 && run.lastTopic) ids = ids.filter((id) => id !== run.lastTopic);
    const tot = ids.reduce((s, id) => s + run.weights[id], 0);
    let x = Math.random() * tot;
    for (const id of ids) { x -= run.weights[id]; if (x < 0) return id; }
    return ids[ids.length - 1];
  }
  function next() {
    if (run.done.length >= run.len) return finish();
    let q;
    for (let i = 0; i < 20; i++) { const id = pickTopic(); q = TOPIC[id].gen(); if (!run.seen.has(q.key)) break; }
    run.seen.add(q.key); run.lastTopic = q.topic;
    run.cur = { q, state: 'ask', order: [], picked: new Set() };
    renderPlay();
  }

  function renderPlay() {
    const { q } = run.cur, n = run.done.length;
    const right = run.done.filter((d) => d.right).length;
    let ui = '';
    if (q.kind === 'choice') {
      ui = `<div class="choices${q.small || q.choices.some((c) => c.length > 40) ? ' long' : ''}${q.choices.length === 2 ? ' two' : ''}">` +
        q.choices.map((c, i) => `<button class="ch" data-act="choose" data-i="${i}">${esc(c)}</button>`).join('') + '</div>';
    } else if (q.kind === 'order') {
      ui = '<div class="hands">' + q.hands.map((h, i) => `<button class="hand" data-act="order" data-i="${i}"><span class="hl">${LETTERS[i]}</span>${cardsHTML(h)}<span class="slot"></span></button>`).join('') + '</div>'
        + '<button class="ghost" data-act="order-clear">Start over</button>';
    } else if (q.kind === 'pick5') {
      ui = `<div class="lbl">Your cards</div><div class="pickrow">${q.hole.map((c) => pickCard(c)).join('')}</div>
        <div class="lbl">Board</div><div class="pickrow">${q.board.map((c) => pickCard(c)).join('')}</div>
        <button class="big primary center-btn" data-act="pick-check" disabled>Check (0 of 5)</button>`;
    }
    show(`<div class="screen play">
      <div class="topbar"><button class="x" data-act="quit" aria-label="End session">✕</button><span>${Math.min(n + 1, run.len)} / ${run.len}</span><span class="muted">${n ? right + ' right' : ''}</span></div>
      <div class="qtype">${esc(TOPIC[q.topic].name)}</div>
      <h2 class="qh">${esc(q.head)}</h2>
      <div class="qbody">${q.body || ''}</div>
      <div id="ans">${ui}</div>
      <div id="fb" hidden></div>
    </div>`);
  }
  const pickCard = (c) => `<button class="pick" data-act="pick" data-c="${c}">${cardHTML(c)}</button>`;

  function answered(right, extraHTML) {
    const { q } = run.cur;
    run.cur.state = 'done';
    run.done.push({ q, right });
    record(q.topic, right);
    const fb = document.getElementById('fb');
    fb.hidden = false;
    fb.className = 'fb ' + (right ? 'ok' : 'no');
    fb.innerHTML = `<div class="fb-h">${right ? 'Correct' : 'Not quite'}</div>${extraHTML || ''}<div class="fb-x">${q.explain}</div>
      <button class="big primary" data-act="next">${run.done.length >= run.len ? 'See results' : 'Next'}</button>`;
    setTimeout(() => fb.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  }

  function choose(i) {
    const { q } = run.cur;
    if (run.cur.state !== 'ask') return;
    const btns = app.querySelectorAll('.ch');
    btns.forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add('right'); else if (j === i) b.classList.add('wrong'); });
    run.cur.chosen = i;
    answered(i === q.answer);
  }

  function orderTap(i) {
    const cur = run.cur;
    if (cur.state !== 'ask') return;
    const at = cur.order.indexOf(i);
    if (at >= 0) cur.order = cur.order.slice(0, at); else cur.order.push(i);
    const n = cur.q.hands.length;
    if (cur.order.length === n - 1) cur.order.push([...Array(n).keys()].find((k) => !cur.order.includes(k)));
    paintOrder();
    if (cur.order.length === n) checkOrder();
  }
  function paintOrder() {
    app.querySelectorAll('.hand').forEach((el) => {
      const i = +el.dataset.i, at = run.cur.order.indexOf(i);
      el.querySelector('.slot').textContent = at >= 0 ? ordinal(at + 1) : '';
      el.classList.toggle('set', at >= 0);
    });
  }
  const ordinal = (k) => ['1st', '2nd', '3rd', '4th', '5th'][k - 1];
  function checkOrder() {
    const cur = run.cur, q = cur.q;
    const right = cur.order.every((v, k) => v === q.answer[k]);
    app.querySelectorAll('.hand').forEach((el) => {
      const i = +el.dataset.i; el.disabled = true;
      const mine = cur.order.indexOf(i), truth = q.answer.indexOf(i);
      el.classList.add(mine === truth ? 'right' : 'wrong');
      if (mine !== truth) el.querySelector('.slot').innerHTML = `<s>${ordinal(mine + 1)}</s> ${ordinal(truth + 1)}`;
    });
    const clr = app.querySelector('[data-act="order-clear"]'); if (clr) clr.remove();
    answered(right, right ? '' : `<p>Strongest to weakest: <b>${q.answer.map((i) => LETTERS[i]).join(' › ')}</b></p>`);
  }

  function pickTap(c) {
    const cur = run.cur;
    if (cur.state !== 'ask') return;
    if (cur.picked.has(c)) cur.picked.delete(c); else if (cur.picked.size < 5) cur.picked.add(c);
    app.querySelectorAll('.pick').forEach((el) => el.classList.toggle('on', cur.picked.has(+el.dataset.c)));
    const btn = app.querySelector('[data-act="pick-check"]');
    btn.disabled = cur.picked.size !== 5;
    btn.textContent = cur.picked.size === 5 ? 'Check' : `Check (${cur.picked.size} of 5)`;
  }
  function pickCheck() {
    const cur = run.cur;
    if (cur.state !== 'ask' || cur.picked.size !== 5) return;
    const s = PK.evaluate([...cur.picked]);
    const right = s === cur.q.best;
    app.querySelectorAll('.pick').forEach((el) => { el.disabled = true; });
    app.querySelector('[data-act="pick-check"]').remove();
    answered(right, right ? '' : `<p>Your five make <b>${esc(PK.describe(s))}</b>.</p>`);
  }

  function finish() {
    const r = run;
    run = null;
    if (!r.done.length) { screen = 'home'; return renderHome(); }
    data.sessions.push({ ts: Date.now(), t: r.topic, n: r.done.length, c: r.done.filter((d) => d.right).length });
    if (data.sessions.length > 300) data.sessions.shift();
    save();
    screen = 'results';
    renderResults(r);
  }

  function answerText(q) {
    if (q.kind === 'choice') return q.choices[q.answer];
    if (q.kind === 'order') return 'Order: ' + q.answer.map((i) => LETTERS[i]).join(' › ');
    if (q.kind === 'pick5') return PK.describe(q.best);
    return '';
  }
  function renderResults(r) {
    if (!r) return renderHome();
    const right = r.done.filter((d) => d.right).length, n = r.done.length;
    const missed = r.done.filter((d) => !d.right);
    const msg = right === n ? 'Perfect round!' : right / n >= 0.8 ? 'Nice work.' : right / n >= 0.5 ? 'Getting there.' : 'Keep at it. Review the misses below.';
    show(`<div class="screen results">
      <header class="hdr"><h1>${esc(r.label)}</h1></header>
      <div class="score">${right} / ${n}<span>${msg}</span></div>
      ${missed.length ? '<h2>Review</h2>' + missed.map((d) => `<details class="rev"><summary><b>${esc(TOPIC[d.q.topic].name)}</b>: ${esc(d.q.head)}<br><span class="muted small">Answer: ${esc(answerText(d.q))}</span></summary>
        <div class="qbody">${d.q.kind === 'order' ? '<div class="hands">' + d.q.hands.map((h, i) => `<div class="hand static"><span class="hl">${LETTERS[i]}</span>${cardsHTML(h)}</div>`).join('') + '</div>' : d.q.kind === 'pick5' ? `<div class="lbl">Cards</div>${cardsHTML(d.q.hole)} ${cardsHTML(d.q.board)}` : d.q.body || ''}</div>
        <div class="fb-x">${d.q.explain}</div></details>`).join('') : ''}
      <div class="row2"><button class="primary" data-act="start" data-topic="${esc(r.topic)}">Go again</button><button data-act="home">Home</button></div>
    </div>`);
  }

  // ---------------------------------------------------------------- Learn
  function renderLearn() {
    const secs = C.LEARN.map((s) => {
      let body = s.intro ? `<p>${esc(s.intro)}</p>` : '';
      if (s.items) body += s.items.map(([name, cards, note], i) => `<div class="rk"><div class="rk-h"><span class="rk-n">${i + 1}</span><b>${esc(name)}</b></div>${cardsHTML(PK.parseAll(cards))}<p class="small muted">${esc(note)}</p></div>`).join('');
      if (s.steps) body += '<dl class="steps">' + s.steps.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('') + '</dl>';
      if (s.outro) body += `<p class="small muted">${esc(s.outro)}</p>`;
      if (s.id === 'positions') body = D.tableSVG(9, 0, [], ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO']) + body;
      return `<details class="learn"${s.id === 'rankings' ? ' open' : ''}><summary>${esc(s.title)}</summary>${body}</details>`;
    }).join('');
    const gl = C.TERMS.slice().sort((a, b) => a.term.localeCompare(b.term)).map((t) => `<dt>${esc(t.term)}</dt><dd>${esc(t.def)}</dd>`).join('');
    show(`<div class="screen">
      <header class="hdr"><button class="ghost" data-act="home">‹ Home</button><h1>Learn</h1><span></span></header>
      ${secs}
      <details class="learn"><summary>Glossary (${C.TERMS.length} terms)</summary><input id="gsearch" class="search" type="search" placeholder="Search terms"><dl class="steps gloss">${gl}</dl></details>
    </div>`);
    const inp = document.getElementById('gsearch');
    inp.addEventListener('input', () => {
      const v = inp.value.trim().toLowerCase();
      app.querySelectorAll('.gloss dt').forEach((dt) => {
        const dd = dt.nextElementSibling, hit = !v || (dt.textContent + ' ' + dd.textContent).toLowerCase().includes(v);
        dt.hidden = dd.hidden = !hit;
      });
    });
  }

  // ---------------------------------------------------------------- Progress
  function renderProgress() {
    const total = Object.values(data.totals).reduce((s, t) => s + t.n, 0);
    const correct = Object.values(data.totals).reduce((s, t) => s + t.c, 0);
    const bars = GROUPS.map((g) => `<h3>${esc(g)}</h3>` + D.TOPICS.filter((t) => t.group === g).map((t) => {
      const a = acc(t.id), tt = data.totals[t.id];
      return `<div class="bar"><span class="bn">${esc(t.name)}<small>${tt ? tt.n + ' answered' : 'Not tried yet'}</small></span><span class="bt"><span class="bf" style="width:${a === null ? 0 : Math.round(a * 100)}%"></span></span><span class="bv">${pct(a)}</span></div>`;
    }).join('')).join('');
    const recent = data.sessions.slice(-8).reverse().map((s) => `<li>${new Date(s.ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${esc(s.t === 'mix' ? 'Quick mix' : s.t === 'weak' ? 'Weak spots' : (TOPIC[s.t] || { name: s.t }).name)}, ${s.c}/${s.n}</li>`).join('');
    show(`<div class="screen">
      <header class="hdr"><button class="ghost" data-act="home">‹ Home</button><h1>Progress</h1><span></span></header>
      <div class="stats"><div><b>${total}</b><span>answered</span></div><div><b>${total ? pct(correct / total) : '–'}</b><span>all-time accuracy</span></div><div><b>${streak()}</b><span>day streak</span></div></div>
      <p class="small muted">Bars show accuracy on your last 30 answers in each topic. Quick mix leans toward your weaker topics.</p>
      ${bars}
      ${recent ? `<h2>Recent sessions</h2><ul class="recent">${recent}</ul>` : ''}
    </div>`);
  }

  // ---------------------------------------------------------------- Settings
  function renderSettings() {
    const S = data.settings;
    show(`<div class="screen">
      <header class="hdr"><button class="ghost" data-act="home">‹ Home</button><h1>Settings</h1><span></span></header>
      <div class="label">Questions per session</div>
      <div class="seg">${[5, 10, 20].map((n) => `<button class="${S.len === n ? 'on' : ''}" data-act="len" data-n="${n}">${n}</button>`).join('')}</div>
      <label class="chk big"><input type="checkbox" id="four" ${S.four ? 'checked' : ''}> Four-color deck<small>Diamonds blue, clubs green, so suits are easier to tell apart.</small></label>
      <div class="sample">${cardsHTML(PK.parseAll('As Kh Qd Jc'))}</div>
      <div class="row2"><button data-act="export">Export backup</button><button data-act="import">Import backup</button></div>
      <input type="file" id="file" accept="application/json" hidden>
      <button class="danger" data-act="reset">Reset all progress</button>
      <p class="muted small center">Works offline once installed. Progress stays on this phone. Version ${window.APP_VERSION}.</p>
    </div>`);
    document.getElementById('four').addEventListener('change', (e) => { data.settings.four = e.target.checked; save(); applyDeck(); });
    document.getElementById('file').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => { const d = JSON.parse(t); if (!d || d.v !== 1) throw new Error(); localStorage.setItem(KEY, t); data = load(); applyDeck(); toast('Backup imported.'); renderSettings(); })
        .catch(() => toast('That file isn\'t a Hold\'em Trainer backup.'));
    });
  }

  // ---------------------------------------------------------------- Events
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'start') startSession(el.dataset.topic);
    else if (act === 'go') go(el.dataset.to);
    else if (act === 'home') { if (history.state && history.state.s) history.back(); else { screen = 'home'; renderHome(); } }
    else if (act === 'choose') choose(+el.dataset.i);
    else if (act === 'order') orderTap(+el.dataset.i);
    else if (act === 'order-clear') { run.cur.order = []; paintOrder(); }
    else if (act === 'pick') pickTap(+el.dataset.c);
    else if (act === 'pick-check') pickCheck();
    else if (act === 'next') next();
    else if (act === 'quit') { if (run && run.done.length) finish(); else { run = null; history.back(); } }
    else if (act === 'len') { data.settings.len = +el.dataset.n; save(); renderSettings(); }
    else if (act === 'export') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.download = 'holdem-trainer-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    }
    else if (act === 'import') document.getElementById('file').click();
    else if (act === 'reset') { if (confirm('Erase all progress on this phone?')) { data = defaults(); save(); applyDeck(); toast('Progress reset.'); renderSettings(); } }
    else if (act === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderHome(); }); }
  });

  renderHome();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
