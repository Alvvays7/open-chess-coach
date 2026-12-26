# Where the Roadmap goals come from

Each Roadmap stage ends with goals ("Ready for the next stage when…"). They are
not guesses: each one is **how real players rated at the top of that stage play
on average**, measured with the same rules the app uses on your own games.

## Method (December 2026)

- **Games:** 601 rated rapid games from Lichess that Lichess's server had
  already analysed (deep Stockfish evaluation of every move). Players came
  from recent rapid arenas, then their opponents. At most 4 games per player,
  no bots. Usernames are not kept: only ratings and evaluations.
- **Ratings:** the Roadmap uses Chess.com rapid ratings, and Lichess ratings
  run higher. Lichess ratings were converted with
  [ChessGoals' rating comparison](https://www.chessgoals.com/rating-comparison/)
  (about 20,000 players, updated July 2026). For example, Chess.com 1100 ≈
  Lichess 1500 and Chess.com 2000 ≈ Lichess 2170.
- **Players:** for each stage, every side of a game rated within 100 points of
  the stage's top (about 160 player-games per stage).
- **Rules:** the app's own: win chance from the evaluation, a blunder loses
  more than 20 points of win chance, a mistake 10 to 20, accuracy with the
  Lichess formula, and a "missed chance" is an opponent's mistake or blunder
  that your reply gave back (10+ points).

The same table (`src/data/ratingScale.json`) also places you on the Roadmap:
a rating from Lichess, or from Chess.com blitz or bullet, is converted to
Chess.com rapid first. A Lichess rapid 1500 is placed at about 1100, in
stage 2, not stage 4. On the Roadmap you can say which site and speed a typed
rating is from.

## Results: average per game (middle half of players in brackets)

| Chess.com rapid | Games | Accuracy | Blunders | Mistakes | Missed chances |
| --- | ---: | --- | --- | --- | --- |
| 800 ± 100 | 161 | 74.9% (66–84) | 2.0 (1–3) | 1.8 (0–2) | 1.2 (0–2) |
| 1100 ± 100 | 161 | 77.5% (72–85) | 1.7 (0–2) | 1.9 (1–3) | 1.0 (0–2) |
| 1400 ± 100 | 159 | 79.0% (74–85) | 1.7 (0–2) | 1.9 (1–3) | 1.0 (0–2) |
| 1700 ± 100 | 167 | 80.1% (75–87) | 1.6 (0–2) | 2.0 (1–3) | 1.0 (0–2) |
| 2000 ± 100 | 163 | 83.4% (77–91) | 1.2 (0–2) | 1.6 (0–2) | 0.7 (0–1) |
| 2200 ± 100 | 160 | 86.2% (81–93) | 1.0 (0–1) | 1.3 (0–2) | 0.5 (0–1) |

## What it changed

The old goals were far too strict above 1100: they asked a 1700 player for a
blunder every other game (real players there average 1.6 per game) and a 2200
player for one blunder in five games (real: 1.0 per game). Nobody would ever
have passed them. The goals now match the table above.

Worth knowing from the data: blunders fall only slowly between 1100 and 1700
(1.7 → 1.6 per game); what improves steadily is accuracy. Strong players still
blunder about once a game in rapid.

## How your games are checked

Your numbers are averages over your **last 20 reviewed games**, by the date
you played them, the same kind of per-game average as the table. The Roadmap
gives a verdict only from 10 games: with fewer, a couple of lucky or unlucky
games would decide it (on 3 games, the blunder average can be off by about 1).

## Limits

- Lichess's server searches deeper than the app's in-browser engine, which is a
  little gentler (see [BENCHMARK.md](BENCHMARK.md)). Measured in the app, your
  numbers may look slightly better than these, so the goals are, if anything,
  a little easy.
- Rating conversions between sites are rough (±100 points).
- Games someone asked Lichess to analyse may not be perfectly typical.
- About 160 player-games per stage: averages are good to about ±0.15
  blunders and ±1 accuracy point.

## Redo it

```
npm run calibrate:data   # ~10 min, writes scripts/calibrate/games.json
npm run calibrate        # measures them, writes scripts/calibrate/results.json
```
Then update the `targets` in `src/data/roadmap.ts` and this file.

# How strong the coach plays

When you play the coach, Easy, Medium and Hard sit around your own rating, in
Chess.com rapid ratings. Stockfish can't play weaker than about 850 on that
scale, and its weak settings slip at random. So up to 1500 the coach picks his
moves **the way real players of that rating do**.

## Method (December 2026)

- **Games:** 899 rated rapid games from Lichess, ratings converted as above.
  No usernames are kept.
- **Learning:** in about 14,700 positions, the app's engine scored every legal
  move. Each move is described by 26 simple facts (how much it loses, whether
  it takes something, gives check, leaves the piece hanging, castles…), and a
  small model learned how much each one matters at each rating. A fifth of the
  positions was kept aside to check it. The result is one table of 52 numbers,
  `src/data/humanMoves.json`.
- **Playing:** he looks at every legal move for a moment, works out how likely
  a player of that rating is to choose each one, and draws one.
- **Checking:** he then played full games against himself, and those were
  measured like the real ones. "Lost per move" is the win chance given up on
  an average move while the game was still open.

## Results

| Chess.com rapid | Real players: lost per move | blunders | Coach: lost per move | blunders |
| --- | ---: | ---: | ---: | ---: |
| 300 | 4.8 | 5.7% | 4.6 | 4.6% |
| 600 | 4.6 | 5.3% | 3.9 | 3.6% |
| 900 | 3.5 | 3.1% | 3.5 | 2.7% |
| 1500 | 2.9 | 2.1% | 2.9 | 1.4% |

Each level beats the one below it (30 to 40 games each): 600 scored 84%
against 300, 900 scored 73% against 600, 1200 scored 72% against 900, 1500
scored 57% against 1200, and 1750 (Stockfish 1900) scored 77% against 1500.

Above 1500 he plays as Stockfish set to an Elo 150 points higher. The 1500
coach scored 60% against Stockfish 1600 and 33% against Stockfish 1800, which
puts the two level at about 1680.

## Limits

- He was compared with real players' games, not tested against people. Treat
  his rating as a guide: it could easily be a couple of hundred points off.
- Real players blunder a little more often than he does, mostly below 900.
- He has no plan from one move to the next, so his moves can look less
  connected than a person's.

## Redo it

```
node scripts/calibrate/fetch-moves.mjs   # ~10 min, writes moves.json
npm run calibrate:coach                  # ~6 min, writes src/data/humanMoves.json
PAIRS="900-600" GAMES=40 npx vitest run --config scripts/calibrate/vitest.config.mts --silent=false play
```
