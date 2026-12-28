<div align="center">

<img src="public/apple-touch-icon.png" width="72" alt="">

# Open Chess Coach

**A free chess coach. Review your games, or play live against him.**<br>
No account, no paywall. Stockfish runs in your browser, and your games stay on your device.

[![Open the app](https://img.shields.io/badge/Open_the_app-5B8A3C?style=for-the-badge)](https://alvvays7.github.io/open-chess-coach/)

[![Deploy](https://github.com/Alvvays7/open-chess-coach/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Alvvays7/open-chess-coach/actions/workflows/deploy-pages.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENCE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/play-dark.png">
  <img src="docs/screenshots/play.png" alt="A game against the coach: he stops a blunder with 'Careful! I can take your knight there', the move is taken back, he gives a hint, and a better move is played">
</picture>

</div>

## What it does

- **Play a live game against the coach.** He tells you what each move does and stops you before a costly mistake counts: *"Careful! I can take your knight there."* Take it back, or play on. Stuck? A hint gives you an idea first, then the piece, then the move. He plays at your level, down to 300, and makes the mistakes real players make there ([how →](docs/CALIBRATION.md#how-strong-the-coach-plays)).
- **Review any game, move by move.** The coach says what happened in plain words: *"That leaves your knight on f3 open. Black can take it with the pawn."* Retry a mistake yourself, or watch the engine's line play out on the board.
- **Play on from any position.** In a review, pick a move and play it out against the coach, or take back a mistake and try again. One tap brings you back to the review.
- **Your games in one click.** Add your Chess.com or Lichess username once and your recent games are ready to review. Or paste any PGN or Lichess link.
- **Practice your own mistakes.** Every mistake becomes a puzzle, from games you review and games against the coach, and spaced repetition brings it back until you get it. When none are due, there are ready-made puzzles from Lichess at your level. Set a daily goal and keep a streak.
- **A coach page that knows your weak spots.** The one mistake to work on now, with a button that starts just those puzzles. Then which phase costs you the most, how you use your clock, and how your accuracy is trending.
- **Your openings.** How you score in each one, where your theory ends, and the slip you keep making, with the better move.
- **A roadmap from 500 to 2200.** Six stages with goals measured on real players' games, checked against your own.
- **Ask an AI (optional).** Connect a free Gemini key, or any AI you like, to ask "what am I doing wrong?" and get answers from your own games.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/review-dark.png">
  <img src="docs/screenshots/review.png" alt="A game review: the coach reacting to Morphy's brilliant 16. Qb8+ in the Opera Game">
</picture>

<table>
  <tr>
    <td><img src="docs/screenshots/phone-play.png" alt="Playing the coach on a phone"></td>
    <td><img src="docs/screenshots/phone-review.png" alt="Review on a phone"></td>
    <td><img src="docs/screenshots/phone-practice.png" alt="Practice on a phone"></td>
    <td><img src="docs/screenshots/phone-coach.png" alt="Coach page on a phone"></td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/coach.png" alt="The coach page: the one thing to work on now with a button to practice it, what keeps costing you points, and where you lose your advantage" width="820"></p>

## How accurate is it?

We checked our review against Lichess's own analysis on 30 real games (2,425 moves). [Full results →](docs/BENCHMARK.md)

- **Every move we call a blunder, Lichess flags too** (73 of 73).
- **Famous brilliant moves are rated Brilliant,** like Morphy's Qb8+ and Réti's Qd8+ (4 of 4).
- **Accuracy within about 5 points** of Lichess's, on average.

Move labels follow Chess.com's lines, so we're a little gentler than Lichess about calling a move a blunder. Anyone can rerun the check at [`/bench`](https://alvvays7.github.io/open-chess-coach/bench). The roadmap's goals come from 601 rated games: [how →](docs/CALIBRATION.md)

## Bring your own AI (optional)

Everything above works without any AI. An AI adds the chat, deeper "why?" explanations, a written game summary and a weekly plan. Open **AI coach settings** (the sparkle icon at the top right) and pick one:

| Provider | Cost |
| --- | --- |
| **Gemini** (Google) | Free tier. Get a key at [Google AI Studio](https://aistudio.google.com). |
| **Ollama** | Free, runs on your computer. Install [Ollama](https://ollama.com), run `ollama pull llama3.1`, and start it with `OLLAMA_ORIGINS=*`. |
| **OpenRouter** | Some models are free. |
| **ChatGPT** (OpenAI), **Claude** (Anthropic) | Pay per use, a fraction of a cent per game. |
| **Other** | Any OpenAI-compatible server (LM Studio, llama.cpp, vLLM, Groq…). |

Your key stays in your browser and is sent only to the provider you pick. The AI never judges moves: Stockfish does, and the AI is told not to invent anything the engine didn't find. Player names are never sent.

## Privacy

No accounts, no tracking, no server. Your games, stats, practice and AI key are saved in your browser. The app only contacts Chess.com or Lichess when you load your games, and your AI provider when you ask it something. A backup file on the Coach page moves everything to another device.

## Run it yourself

Requires [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
```

`npm run build` writes a static site to `out/` that you can host anywhere. For a sub-folder, as on GitHub Pages, set `NEXT_PUBLIC_BASE_PATH=/open-chess-coach` when building. Pushing to `main` tests and deploys this repository automatically.

With Docker (served by nginx at https://localhost:10443, with a self-signed certificate for local use):

```bash
docker compose -f docker/docker-compose-prod.yml up --build
```

Tests: `npm test` (unit), and `npm run build && npm run test:e2e` (browser tests in Chrome and in Safari's engine on an iPhone screen).

## Where things are

| Feature | Code |
| --- | --- |
| What the coach says after each move | `src/lib/commentary.ts`, `src/sections/analysis/panelBody/analysisTab/` |
| Game summary | `src/lib/gameStory.ts` |
| Your games from Chess.com and Lichess | `src/lib/myAccounts.ts`, `src/sections/loadGame/` |
| Coach page and saved stats | `src/sections/coach/`, `src/lib/nextStep.ts` (his words), `src/lib/coachHistory.ts`, `src/lib/patterns.ts` |
| Playing the coach | `src/lib/playCoach.ts`, `src/lib/coachSummary.ts`, `src/lib/humanMoves.ts` (his moves), `src/lib/coachVoice.ts` (his words), `src/sections/playCoach/` |
| Practice, streak and daily goal | `src/pages/practice.tsx`, `src/lib/practice.ts`, `src/lib/starters.ts` (ready-made puzzles), `src/lib/habit.ts` |
| Openings | `src/pages/openings.tsx` |
| Roadmap | `src/sections/roadmap/`, `src/lib/roadmapVoice.ts` (the coach's words), `src/data/roadmap.ts` |
| AI providers, prompts and chat | `src/lib/ai.ts`, `src/lib/coach.ts`, `src/lib/coachChat.ts` |

## Contributing

Bug reports, ideas and pull requests are welcome. Use **Report a problem** at the bottom of any page, or see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and license

Built on [Chesskit](https://github.com/GuillaumeSD/Chesskit) by GuillaumeSD, which provides the board, the Stockfish integration, move classification and game loading. Chess engine: [Stockfish](https://stockfishchess.org) via [stockfish.js](https://github.com/nmrugg/stockfish.js).

Licensed under the GNU Affero General Public License v3, like Chesskit: you may use, change and share it freely, but if you share or host a modified version, its source code must stay open under the same license. See [LICENCE](LICENCE) and [COPYING.md](COPYING.md), which also lists the piece sets' licenses.
