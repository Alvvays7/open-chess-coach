// What the coach says in Practice. He only has the position, your move and the
// good moves, so every reason is read off the board.
import { Chess, Move } from "chess.js";
import {
  atRisk,
  cap,
  PIECE_NAME,
  playUci,
  safeFork,
  toDo,
  VALUE,
} from "@/lib/boardFacts";
import { hintIdeas, ME, Rival } from "@/lib/coachHints";
import { moveBefore, movesBefore, Puzzle } from "@/lib/practice";
import { allowed, GameNotes, point, sayer } from "@/lib/reviewVoice";

const PAST: Record<string, string> = {
  castle: "castled",
  make: "made",
  take: "took",
  move: "moved",
  push: "pushed",
};
const did = (move: Move) => toDo(move).replace(/^\w+/, (verb) => PAST[verb]);

const rivalOf = (p: Puzzle): Rival =>
  p.live
    ? ME
    : p.error.color === "w"
      ? { they: "Black", their: "Black's", them: "Black" }
      : { they: "White", their: "White's", them: "White" };

const moveIn = (fen: string, san: string): Move | undefined => {
  try {
    return new Chess(fen).move(san);
  } catch {
    return undefined;
  }
};

// The worst an answer does to you, to go after "White can …".
const hurts = (reply: Move): string | undefined => {
  if (reply.san.endsWith("#")) return `checkmate you on ${reply.to}`;
  if (
    reply.captured &&
    VALUE[reply.captured] >= 3 &&
    atRisk(new Chess(reply.before), reply.to) > 0
  )
    return `take your ${PIECE_NAME[reply.captured]} on ${reply.to}`;
  const fork = safeFork(reply);
  return fork.length > 1
    ? `attack your ${fork.map((p) => PIECE_NAME[p]).join(" and ")} at once`
    : undefined;
};

// What went wrong after your move in the game: only what the review saw, and
// only when the better move doesn't allow it too.
const trouble = ({ error }: Puzzle): string | undefined => {
  const played = moveIn(error.fenBefore, error.san);
  const better = playUci(error.fenBefore, error.goodMoves[0]);
  if (!played || !better) return undefined;
  const answers = (move: Move) =>
    new Chess(move.after)
      .moves({ verbose: true })
      .map((reply) => ({ reply, harm: hurts(reply) }))
      .filter((a) => a.harm);
  const still = new Set(answers(better).map((a) => a.harm));
  const fresh = answers(played).filter((a) => !still.has(a.harm));
  const worth = (m: Move) => (m.captured ? VALUE[m.captured] : 0);
  return (
    fresh.find((a) => a.reply.san.endsWith("#")) ??
    (error.tags.includes("hung-piece")
      ? fresh
          .filter((a) => a.harm?.startsWith("take"))
          .sort((a, b) => worth(b.reply) - worth(a.reply))[0]
      : undefined) ??
    (error.tags.includes("allowed-fork")
      ? fresh.find((a) => a.harm?.startsWith("attack"))
      : undefined)
  )?.harm;
};

// Why a move is good, as one sentence.
const why = (move: Move, puzzle: Puzzle): string | undefined => {
  if (move.san.endsWith("#")) return "Checkmate!";
  if (move.promotion) return `That's a new ${PIECE_NAME[move.promotion]}.`;
  const fork = safeFork(move);
  if (fork.length > 1)
    return `It attacks the ${fork.map((p) => PIECE_NAME[p]).join(" and ")} at once.`;
  const harm = trouble(puzzle);
  const avoided =
    harm?.startsWith("checkmate") &&
    !new Chess(move.after).moves().some((m) => m.endsWith("#"));
  if (avoided) return `Now ${rivalOf(puzzle).they} can't ${harm}.`;
  if (
    move.captured === move.piece &&
    new Chess(move.after)
      .moves({ verbose: true })
      .some((reply) => reply.to === move.to)
  )
    return `It trades ${PIECE_NAME[move.piece]}s.`;
  const does = point(move, true, undefined, movesBefore(puzzle));
  return does && `${cap(does)}.`;
};

// The coach for one run of puzzles: `notes` is what he said so far, and
// `turn` counts the puzzles, so he doesn't say the same thing twice in a row.
export const practiceVoice = (
  puzzle: Puzzle,
  notes: GameNotes,
  turn: number
) => {
  const { error } = puzzle;
  const now = turn * 3; // four puzzles before he may sound the same
  const must = sayer(notes, now, true);
  const maybe = sayer(notes, now);
  const rival = rivalOf(puzzle);
  const good = playUci(error.fenBefore, error.goodMoves[0]);

  // Picks a way to say it, then fills in the names and moves. A move keeps its
  // small letter even in front: "dxe5" is a pawn move, "Dxe5" is nothing.
  const pick = (ways: string[], words: Record<string, string> = {}) => {
    const way = must(ways) ?? "";
    const text = way.replace(/\{(\w+)\}/g, (_, word) => words[word] ?? "");
    return way.startsWith("{san}") ? text : cap(text);
  };
  const because = (move: Move) => {
    const reason = why(move, puzzle);
    const said = reason && maybe([reason], 4);
    if (said || !error.san) return said;
    return maybe([
      "Better than {played}.",
      "I like that more than {played}.",
    ])?.replace("{played}", error.san);
  };
  const join = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join(" ");

  return {
    // `intro` goes before the first ready-made puzzle.
    ask: (intro?: string) => {
      const played = moveIn(error.fenBefore, error.san);
      const last = moveBefore(puzzle);
      const opponent = puzzle.live ? "me" : puzzle.opponent;
      const you = error.color === "w" ? "White" : "Black";
      if (puzzle.starter)
        return join(
          intro,
          pick(
            [
              "You're {you}. What's the best move?",
              "{they} just {last}. What would you play?",
              "You're {you}, and {they} just {last}. What now?",
              "{they} {last}. Find your best move.",
              "It's your move with {you}. What do you see?",
              "You have {you}. {they} just {last}. Any ideas?",
            ],
            { you, they: rival.they, last: last ? did(last) : "moved" }
          )
        );
      if (!played) return `You're ${you}. What's the best move?`;
      return pick(
        [
          "Against {opponent} you {did}. What's better?",
          "You {did} here. Take another look.",
          "From your game with {opponent}: you {did}. What would you play now?",
          ...(last
            ? ["{they} just {last}. You {did}, but there's better."]
            : []),
          "Remember this one against {opponent}? You {did}. Find a better move.",
          "This is where you {did}. What did you miss?",
          "Here you {did}. What else is there?",
          "In your game with {opponent} you {did}. Can you improve on that?",
        ],
        {
          opponent,
          did: did(played),
          they: rival.they,
          last: last ? did(last) : "",
        }
      );
    },

    hint: (step: 1 | 2) => {
      if (!good) return undefined;
      if (step === 2)
        return `Look at your ${PIECE_NAME[good.piece]} on ${good.from}.`;
      const harm = trouble(puzzle);
      if (harm)
        return pick(
          [
            "After your move, {they} can {harm}. How do you avoid that?",
            "The problem in the game: {they} can {harm}. What stops it?",
          ],
          { they: rival.they, harm }
        );
      const mates = good.san.endsWith("#")
        ? 1
        : error.tags.includes("missed-mate")
          ? 2
          : undefined;
      const ideas = hintIdeas(
        new Chess(error.fenBefore),
        {
          pv: [error.goodMoves[0]],
          mate: mates && (error.color === "w" ? mates : -mates),
        },
        rival
      );
      return ideas && pick(ideas);
    },

    // The engine stopped before it could tell.
    notChecked: () =>
      "Sorry, I couldn't check that move. It doesn't count. Try it again.",
    checking: () =>
      pick([
        "Hm, let me look at that one.",
        "One second, I'm checking that.",
        "Interesting. Let me see.",
      ]),

    // `reply` is the engine's answer to the move you tried, if it looked.
    wrong: (tried: Move, reply?: Move) => {
      const words = { they: rival.they };
      if (tried.san === error.san) {
        const harm = trouble(puzzle);
        return join(
          pick([
            "That's what you played in the game.",
            "Same move as in the game.",
            "You tried that one in the game.",
          ]),
          harm
            ? `${rival.they} can ${harm}.`
            : pick([
                "Look for something else.",
                "What else could you try?",
                "There's a better one.",
              ])
        );
      }
      if (new Chess(tried.after).isDraw())
        return "That's a draw right away. Look for a way to keep playing.";
      const harm = reply && hurts(reply);
      if (harm)
        return pick(
          [
            "Careful, then {they} can {harm}.",
            "Not that one: {they} can {harm}.",
            "See what happens next? {they} can {harm}.",
          ],
          { ...words, harm }
        );
      const lets =
        good && allowed(reply, good, { name: rival.they, your: "your" });
      if (lets) return pick(["Then {lets}.", "But {lets}."], { lets });
      return pick([
        "Not that one. There's something stronger.",
        "That's not it yet. Have another look.",
        "Hm, no. Keep looking.",
        "There's better. Try once more.",
      ]);
    },

    solved: (move: Move, missed: boolean) => {
      const other = good && good.san !== move.san ? good.san : undefined;
      return join(
        pick(
          missed
            ? [
                "There it is, {san}.",
                "{san}, that's better.",
                "There you go, {san}.",
                "Got it now: {san}.",
              ]
            : [
                "Yes, {san}.",
                "That's it, {san}.",
                "{san}, exactly.",
                "Good, {san}.",
                "You got it: {san}.",
                "{san} is the one.",
                "Right, {san}.",
              ],
          { san: move.san }
        ),
        because(move),
        other && !error.goodMoves.includes(move.lan)
          ? `I had ${other} in mind, but yours works too.`
          : ""
      );
    },

    // Your move was right (or he showed it), and the puzzle goes on.
    goesOn: (move: Move, reply: Move, shown: boolean) =>
      join(
        pick(
          shown
            ? ["{san} is the move.", "It starts with {san}.", "I'd play {san}."]
            : [
                "Yes, {san}.",
                "{san}, good.",
                "Right, {san}.",
                "That's it, {san}.",
              ],
          { san: move.san }
        ),
        pick(
          [
            "{they} {did}. What now?",
            "Then {they} {did}. And now?",
            "{they} {did}. How do you go on?",
            "Now {they} {did}. What's next?",
          ],
          { they: rival.they, did: did(reply) }
        )
      ),

    shown: () =>
      good &&
      join(
        pick(
          [
            "It was {san}.",
            "{san} was the move.",
            "Here it is: {san}.",
            "The answer is {san}.",
          ],
          { san: good.san }
        ),
        because(good),
        maybe([
          "You'll see this one again soon.",
          "I'll ask you again in a few minutes.",
        ])
      ),
  };
};

// "about 10 minutes", for when the next puzzle is ready.
export const waitFor = (ms: number): string => {
  const about = (n: number, unit: string) =>
    `about ${n} ${unit}${n === 1 ? "" : "s"}`;
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return about(minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 48
    ? about(hours, "hour")
    : about(Math.round(hours / 24), "day");
};
