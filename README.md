<div align="center">

# Open Chess Coach

**Free chess game review with a coach that talks you through every move.**
Practice your own mistakes, find your weak openings, and climb from 500 to 2200.
No account, no paywall, and it runs in your browser.

### [**Try it now →**](https://alvvays7.github.io/open-chess-coach/)

![The coach reacting to a brilliant move in the game review](docs/screenshots/review.png)

</div>

## Why

Good game review usually sits behind a subscription. Open Chess Coach gives
everyone the same thing for free. Stockfish runs on your own device, your games
stay on your device, and you can plug in any AI you like (or none at all).

## What it does

### 🎙️ A coach that talks after every move
Step through your game and the coach tells you what happened in plain words:
*"Spot on."*, *"It leaves your knight on f3 hanging. Black can play Bxf3."*,
*"Brilliant! You give up material, and it pays off."* Its face reacts too, with
a few meme faces saved for the really big moments.

- **Game summary first:** how the game went, the turning point and your best moment.
- **Retry the move:** on a mistake, try to find the better move yourself.
- **Show me:** play out the engine's best line on the board.
- **Why?** Ask your AI for a deeper explanation (optional).

### ⚡ Your games in one click
Add your **Chess.com** or **Lichess** username once. Your recent games show up
on the home page, ready to review, and count toward your stats automatically.
You can also paste or upload any PGN.

### 🎯 Practice your own mistakes
Every mistake from your reviewed games becomes a puzzle. You get the position
and find the move you missed. Spaced repetition brings each one back until it
sticks. Set a daily goal and keep your 🔥 streak going.

<p align="center"><img src="docs/screenshots/practice.png" alt="Practice: find a better move in a position from your own game" width="820"></p>

### 📈 A coach page that knows your weak spots
Where you lose your advantage (opening, middlegame or endgame), your progress
over your last 20 games, and a weekly training plan from your AI.

<p align="center"><img src="docs/screenshots/coach.png" alt="Coach page: where you lose your advantage" width="820"></p>
<p align="center"><img src="docs/screenshots/progress.png" alt="Progress charts: accuracy and mistakes per game" width="620"></p>

### 📖 Your openings
How you score in each opening as White and as Black, where known theory ends,
and the opening mistake you keep repeating, with the better move and a link to
the moment in your game. One click practices just your opening mistakes.

<p align="center"><img src="docs/screenshots/openings.png" alt="Openings page: score per opening and your usual slip" width="820"></p>

### 🗺️ Roadmap from 500 to 2200
Six stages with clear goals checked against your own games. The goals come
from real players: each one is how players rated at the top of that stage play
on average, measured on 601 rated games ([how →](CALIBRATION.md)). Each skill
links to the examples from your games, and the coach celebrates when you clear
a stage.

### 📤 Share your best moves
Turn any review into a clean picture to post or send to friends.

<p align="center"><img src="docs/screenshots/share-card.png" alt="Share card with a brilliant move and accuracy" width="620"></p>

## How accurate is it?

We checked our review against Lichess's own analysis on 30 real games
(2,425 moves). [Full results →](BENCHMARK.md)

- **Every move we call a blunder, Lichess flags too** (73 of 73).
- **Famous brilliant moves are rated Brilliant**, for example Morphy's Qb8+ and Réti's Qd8+ (4 of 4).
- **Accuracy within about 5 points** of Lichess's on average.

Our move labels follow chess.com's lines, so we are a little gentler than
Lichess about calling something a blunder. Anyone can rerun the check at
[`/bench`](https://alvvays7.github.io/open-chess-coach/bench).

## Bring your own AI (optional)

Everything above works **without any AI**. The engine finds the mistakes and
the coach explains them. An AI adds deeper "Why?" explanations, a written game
summary and a weekly training plan.

Open **AI settings** (the sliders icon at the top right) and pick one:

| Option | Cost | Notes |
| --- | --- | --- |
| **Ollama** | Free | Runs on your own computer. Install [Ollama](https://ollama.com), run `ollama pull llama3.1`, and start it with `OLLAMA_ORIGINS=*`. |
| **Gemini** | Free tier | Key from [Google AI Studio](https://aistudio.google.com). |
| **OpenRouter** | Free models available | One key, many models. |
| **OpenAI** | Pay per use | A game costs a fraction of a cent. |
| **Claude (Anthropic)** | Pay per use | A game costs a fraction of a cent. |
| **Other** | Varies | Any OpenAI-compatible server (LM Studio, llama.cpp, vLLM, Groq…). |

Your key is stored only in your browser and is sent only to the provider you
pick. The AI never decides which moves are good or bad. Stockfish does, and the
AI is told not to invent tactics the engine didn't find.

## Privacy

There are no accounts and no tracking. Your games, stats, practice progress
and AI key are saved in your browser on your device. The site only contacts
Chess.com or Lichess when you load your games, and your AI provider when you
ask the AI something.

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

The site is written to `out/`. To host it in a sub-folder like GitHub Pages
does, set the folder at build time:
`NEXT_PUBLIC_BASE_PATH=/open-chess-coach npm run build`. Pushing to `main`
deploys automatically through `.github/workflows/deploy-pages.yml`.

Or with Docker, served by nginx:

```bash
docker compose -f docker/docker-compose-prod.yml up --build
```

Then open https://localhost:10443. The certificate in `docker/certs` is
self-signed for trying it on your own computer, so your browser warns about
it; on a real server, mount your own certificate in its place.

## Where things are

| Feature | Code |
| --- | --- |
| Talking coach (what it says after each move) | `src/lib/commentary.ts`, `src/sections/analysis/panelBody/analysisTab/coachBubble.tsx` |
| Game summary | `src/lib/gameStory.ts` |
| Coach faces | `src/components/coachAvatar.tsx`, `public/coach/` |
| Your games from Chess.com / Lichess | `src/lib/myAccounts.ts`, `src/sections/loadGame/myGames.tsx` |
| Saved stats and Coach page | `src/lib/coachHistory.ts`, `src/pages/coach.tsx` |
| Practice, streak and daily goal | `src/lib/practice.ts`, `src/lib/habit.ts`, `src/pages/practice.tsx` |
| Openings | `src/lib/openingStats.ts`, `src/pages/openings.tsx` |
| Roadmap | `src/data/roadmap.ts`, `src/pages/roadmap.tsx` |
| Share card | `src/lib/shareCard.ts` |
| AI providers and prompts | `src/lib/ai.ts`, `src/lib/coach.ts` |
| Benchmark | `src/pages/bench.tsx`, `scripts/bench/` |

## Contributing

Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and license

Open Chess Coach is built on [Chesskit](https://github.com/GuillaumeSD/Chesskit)
by GuillaumeSD, which provides the board, Stockfish integration, move
classification and game loading. Chess engine: [Stockfish](https://stockfishchess.org)
via [stockfish.js](https://github.com/nmrugg/stockfish.js).

Licensed under the GNU Affero General Public License v3, like Chesskit. You
may use, change and share it freely, but if you share or host a modified
version, its source code must stay open under the same license. See `LICENCE`
and `COPYING.md` (which also lists the licenses of the piece sets).
