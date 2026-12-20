# How accurate is the review?

We compare our review with Lichess's, on games Lichess's server has already analysed.
Our review uses the same engine, depth and move labels as the Review page.
Anyone can rerun it in their own browser: open **/bench** on the site
([live](https://alvvays7.github.io/open-chess-coach/bench)) and press *Run benchmark*.

## Latest results (December 2026)

30 rated Lichess games (blitz and rapid, players about 1250-2000), 2,425 moves.
Stockfish 18 Lite in the browser, depth 18, about 29 seconds per game.

| Check | Result |
| --- | --- |
| Famous brilliant moves rated well (Morphy's Qb8+, Réti's Qd8+, Lasker's Qxh7+, Fischer's Be6) | **4 of 4** (3 Brilliant, 1 Great) |
| Our blunders that Lichess also flags | **73 of 73 (100%)** |
| Our mistakes + blunders that Lichess also calls a mistake or blunder | **93%** |
| Lichess's blunders we call a mistake or blunder | **84%** |
| Lichess's mistakes + blunders we call a mistake or blunder | **71%** |
| Flagged moves at most one level apart | **91%** |
| Accuracy % vs Lichess's | **±4.8 points** on average; 75% of players within 5 |

Every move, Lichess (rows) vs ours (columns):

|            | Fine | Inaccuracy | Mistake | Blunder |
| ---------- | ---: | ---------: | ------: | ------: |
| Fine       | 1988 | 60 | 4 | 0 |
| Inaccuracy | 68 | 80 | 8 | 0 |
| Mistake    | 12 | 27 | 30 | 0 |
| Blunder    | 2 | 21 | 52 | 73 |

### What this means

- **When we say blunder, it is one.** We never called a move Lichess thought was fine a
  blunder, and famous sacrifices are rated Brilliant, not mistakes.
- **We are a little gentler than Lichess.** Both use the same win-chance formula and the same
  lines for inaccuracies (a 5-point drop in win chance) and mistakes (10 points). For blunders we
  use a 20-point drop, like chess.com; Lichess uses 15. That is why 52 Lichess blunders show up as
  our mistakes.
- **The rest is engine depth.** Most other disagreements are positions around +2 to +4, where our
  depth-18 browser search and Lichess's deeper server search differ by about a pawn.

## Rerunning

- In the browser: open `/bench`, pick 3, 10 or 30 games. Results stay in your browser.
- New games: `npm run bench:data` fetches fresh analysed games from the Lichess API into
  `public/bench/dataset.json`. Player names are dropped; only ratings and Lichess's judgments are kept.

Rerun it after any change to the engine, depth or move labels.
