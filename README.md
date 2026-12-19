# Open Chess Coach

**Free chess game review and a personal AI coach, for everyone.**

Load your games from Chess.com or Lichess, get a full engine review, and have
any AI you choose explain your mistakes in plain words, then build you a
training plan from 500 all the way to 2000.

**Try it now: https://alvvays7.github.io/open-chess-coach/**

No accounts, no paywall, no tracking. Everything runs in your browser, and your
games and AI key stay on your device.

## What you can do

- **Game review.** Stockfish runs in your browser and checks every move:
  accuracy, game rating, move labels (Brilliant, Best, Mistake, Blunder…), an
  evaluation graph and the best lines.
- **"Explain this move".** On any move, the AI coach explains what went wrong,
  why the engine's move is better, and one habit to remember.
- **Game summary.** Your key moments (click to jump to them) and a short
  coach write-up: the story of the game, what went well, lessons, and one
  exercise to practice.
- **Coach page.** Every reviewed game is summarized on your device: accuracy
  trend, blunders and missed chances per game, where you lose your advantage
  (opening, middlegame, endgame) and your openings. The AI turns it into a
  7-day training plan toward your goal rating.
- **Roadmap 500 → 2000.** Five stages, each with skills to tick off, free
  practice links (Lichess puzzles by theme, Lichess Practice), and targets
  checked against your own games.
- Plus everything from Chesskit: play against Stockfish, an analysis board,
  and a game database in your browser.

## Bring your own AI

Open **Menu → AI Coach Settings** and pick one:

| Option | Cost | Notes |
| --- | --- | --- |
| Ollama | Free | Runs on your computer. Install [Ollama](https://ollama.com), run `ollama pull llama3.1`, and start it with `OLLAMA_ORIGINS=*` so the page can reach it. |
| OpenRouter | Free models available | One key, many models. |
| Gemini | Free tier | Key from Google AI Studio. |
| ChatGPT (OpenAI) | Paid per use | A game costs a few cents at most. |
| Claude (Anthropic) | Paid per use | A game costs a few cents at most. |
| Other | Varies | Any OpenAI-compatible server (LM Studio, llama.cpp, vLLM, Groq…). |

Your key is stored only in your browser and is sent only to the provider you
picked. Stockfish decides which moves are good or bad; the AI only explains,
so it is told never to invent tactics the engine did not find. The game review
and key moments work without any AI.

## Run it yourself

Requires [Node.js](https://nodejs.org) 22.11 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

To build a static site you can host anywhere (GitHub Pages, Netlify,
Cloudflare Pages…):

```bash
npm run build
```

The site is written to `out/`. To host it in a sub-folder (like GitHub
Pages does), set the folder at build time:
`NEXT_PUBLIC_BASE_PATH=/open-chess-coach npm run build`. Pushing to `main`
deploys automatically through `.github/workflows/deploy-pages.yml`.

## Where things are

| Feature | Code |
| --- | --- |
| AI providers and settings | `src/lib/ai.ts`, `src/pages/ai-settings.tsx` |
| Coach prompts | `src/lib/coach.ts` |
| Key moments and phase stats | `src/lib/gameReport.ts` |
| Explain this move | `src/sections/analysis/panelBody/analysisTab/explainMove.tsx` |
| Game summary | `src/sections/analysis/panelBody/analysisTab/gameSummary.tsx` |
| Saved stats and Coach page | `src/lib/coachHistory.ts`, `src/pages/coach.tsx` |
| Roadmap content and page | `src/data/roadmap.ts`, `src/pages/roadmap.tsx` |
| App name and credits | `src/branding.ts` |

## Credits and license

Open Chess Coach is built on [Chesskit](https://github.com/GuillaumeSD/Chesskit)
by GuillaumeSD, which provides the board, Stockfish integration, move
classification and game loading. Chess engine: [Stockfish](https://stockfishchess.org)
via [stockfish.js](https://github.com/nmrugg/stockfish.js).

Licensed under the GNU Affero General Public License v3, like Chesskit: you
may use, change and share it freely, but if you share or host a modified
version, its source code must stay open under the same license. See `LICENCE`
and `COPYING.md` (which also lists the licenses of the piece sets).
