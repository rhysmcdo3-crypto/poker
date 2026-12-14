# Hold'em Trainer

An installable, offline quiz app for learning Texas Hold'em. Served at https://rhysmcdo3-crypto.github.io/poker/.

**Hand strength**
- Rank the hands: put 2 to 5 hands in order, strongest first. About half are close calls decided by kickers or second pairs.
- Name the hand: five cards, or two hole cards plus a board.
- Find the best five: tap the five cards that make your best hand from seven.
- Who wins?: showdowns with 2 or 3 players, including kickers and split pots.

**The table**
- Turn order: a table diagram with the button; who posts the blinds, who acts first and last, position names (6- and 9-handed).
- Rules and game flow: 42 questions on streets, betting, min-raises, side pots, showdown order, heads-up rules.
- Terminology: 66 terms, both directions.

**Odds**
- Count your outs: flush, straight and combo draws on the flop or turn, with the out cards shown.
- Chance to hit: rule of 2 and 4 against the exact numbers.
- Pot odds, and Call or fold? with a draw against a bet.
- Preflop matchups: coin flips, dominated hands, pair vs pair (equity from a 12,000-deal simulation).

Plus a Learn section (hand rankings, how a hand plays out, positions, odds cheat sheet, searchable glossary), progress by topic, a "weak spots" session, a day streak, a four-color deck option and JSON backup. Data stays on the phone.

## Files

| Path | What it is |
|---|---|
| `js/poker.js` | Cards, 5-to-7-card hand evaluator, hand descriptions, equity and outs |
| `js/content.js` | Glossary, rules questions and Learn pages |
| `js/drills.js` | Question generators for every topic |
| `js/app.js` | Screens, sessions, progress and storage |
| `sw.js` | Service worker that caches the app for offline use |
| `test/` | Engine tests (categories, comparisons, known frequencies and equities) and drill tests (1,500 questions per topic) |

## Test

```
node test/engine.test.js && node test/drills.test.js
```

## Updating

After changing any file, bump `VERSION` in `sw.js` and `APP_VERSION` in `index.html` so installed phones update. The service worker only clears caches starting with `pk-`, because other apps share this github.io site.
