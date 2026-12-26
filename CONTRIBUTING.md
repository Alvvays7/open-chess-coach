# Contributing

Thanks for helping make free chess coaching better! Here's how.

## Report a bug

[Open an issue](https://github.com/Alvvays7/open-chess-coach/issues/new) and include:

1. What you did, step by step, so someone else can see it happen too.
2. What you expected, and what happened instead (any error message helps).
3. Your browser and device.
4. If it's about a specific game, the PGN or a link to it.

A wrong move label ("this wasn't a blunder!") is a useful report too. Please
include the game and the move.

## Suggest a feature

Open an issue describing the problem it solves for a player, not only the
solution. "I keep forgetting my opening mistakes" is more useful than "add a
button". Check the open issues first so it isn't a duplicate.

## Contribute code

1. Fork the repo and create a branch.
2. Install and run it locally (Node.js 22.11 or newer):

   ```bash
   npm install
   npm run dev
   ```

3. Make your change. Keep it focused: one fix or feature per pull request.
4. Before opening the pull request, run the checks. The site only deploys
   when all of them pass:

   ```bash
   npm run lint
   npm test
   npm run build && npm run test:e2e
   ```

   - `npm test` runs the unit tests in `tests/unit` in a few seconds. They
     check the move ratings, coach comments and game summaries against
     reviews recorded from the real engine (`tests/fixtures`).
   - `npm run test:e2e` runs the browser tests in `tests/e2e` against the
     built site: paste and review a game, pick your side, saved games,
     practice, dead links.
   - Fixed a bug? Add a test that fails without your fix. For a game the
     coach got wrong, add it to `tests/fixtures/games.mjs`, run
     `npm run dev` and then `npm run test:record` to record its review, and
     test what the coach should say.

5. If you changed the engine, depth or move labels, rerun the accuracy check
   at `http://localhost:3000/bench` and put the before and after numbers in
   the pull request. See [BENCHMARK.md](docs/BENCHMARK.md).
6. Open a pull request explaining what changed and why, with a screenshot if
   it changes how something looks.

[README.md](README.md#where-things-are) has a map of where each feature lives in the code.

### A few principles

- **Free and private.** No accounts, no tracking, no paid-only features. Games
  and keys stay on the user's device.
- **The engine judges, the AI explains.** Everything must work without an AI
  key. The AI only adds explanations on top of what Stockfish found.
- **Plain words.** Coach text is for a 500-1500 player: short sentences, no jargon.

## Artwork and design

New coach faces, piece sets or design ideas are welcome. Open an issue with a
sketch or example first so we can talk it through.

## License

By contributing you agree that your contribution is licensed under the
project's license, the GNU AGPL v3 (see `LICENCE`). This project is based on
[Chesskit](https://github.com/GuillaumeSD/Chesskit); fixes that also apply to
Chesskit are worth offering upstream too.
