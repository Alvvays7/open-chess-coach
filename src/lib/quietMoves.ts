// What the coach talks about when a move doesn't do much by itself: how the
// game stands, what to aim for, the pawns that could become queens, a piece
// nobody is looking after. All of it is read off the board or the engine's
// line, and he brings each thing up once.
import { Chess, Color, Square } from "chess.js";
import {
  cap,
  isAlone,
  isEndgame,
  isPassed,
  moveNumber,
  PIECE_NAME,
  pieces,
  squaresApart,
  toDo,
} from "@/lib/boardFacts";
import type { GameNotes, GoodMove, Say } from "@/lib/reviewVoice";

type Thought = () => string | undefined | false;

const NUMBER = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const plural = (n: number, name: string) =>
  n === 1 ? `one more ${name}` : `${NUMBER[n] ?? n} more ${name}s`;
const steps = (n: number) => (n === 1 ? "one step" : `${NUMBER[n]} steps`);

// What each side has more of: { more: ["one more rook"], fewer: [...] }.
const compare = (board: Chess, color: Color) => {
  const diff = { q: 0, r: 0, minor: 0, p: 0 };
  for (const p of pieces(board)) {
    if (p.type === "k") continue;
    const kind = p.type === "n" || p.type === "b" ? "minor" : p.type;
    diff[kind] += p.color === color ? 1 : -1;
  }
  const name = { q: "queen", r: "rook", minor: "piece", p: "pawn" };
  const kinds = Object.keys(diff) as (keyof typeof diff)[];
  const list = (sign: 1 | -1) =>
    kinds
      .filter((k) => diff[k] * sign > 0)
      .map((k) => plural(diff[k] * sign, name[k]))
      .join(" and ");
  return {
    more: list(1),
    fewer: list(-1),
    points: 9 * diff.q + 5 * diff.r + 3 * diff.minor + diff.p,
  };
};

// The passed pawn closest to becoming a queen, and how far it has to go.
const runner = (board: Chess, color: Color) =>
  pieces(board)
    .filter(
      (p) =>
        p.type === "p" && p.color === color && isPassed(board, p.square, color)
    )
    .map((p) => ({
      square: p.square,
      left: Math.abs(Number(p.square[1]) - (color === "w" ? 8 : 1)),
    }))
    .sort((a, b) => a.left - b.left)[0];

const movesOf = (board: Chess, color: Color) => {
  const parts = board.fen().split(" ");
  parts[1] = color;
  parts[3] = "-";
  return new Chess(parts.join(" "), { skipValidation: true });
};

export const aboutTheGame = (
  g: GoodMove,
  notes: GameNotes,
  say: Say
): string | undefined => {
  const { move, yours, win } = g;
  const enemy: Color = move.color === "w" ? "b" : "w";
  const you: Color = yours ? move.color : enemy;
  const them: Color = you === "w" ? "b" : "w";
  const Rival = them === "w" ? "White" : "Black";
  const Mover = move.color === "w" ? "White" : "Black";
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  const nr = moveNumber(move);
  const all = pieces(after);
  const kingOf = (c: Color) =>
    all.find((p) => p.type === "k" && p.color === c)!.square;
  const has = (c: Color, types: string) =>
    all.some((p) => p.color === c && types.includes(p.type));
  // Nothing is being taken right now, so counting pieces makes sense.
  const since = (at = -99) => notes.moves.length - at;
  // What to do next, or what to aim for: not one piece of advice after another.
  const advise = (options: string[], max: number) => {
    const told = say(options, max);
    if (told) notes.planned = notes.moves.length;
    return told;
  };
  const settled =
    !g.reply?.captured && !after.inCheck() && !(move.captured && g.gain <= 0);
  const ending = isEndgame(after);
  const lonely = isAlone(after, you) || isAlone(after, them);

  // Only the king is left on the other side.
  const hunt: Thought[] = [
    () => {
      if (!yours || !isAlone(after, them) || !has(you, "qr")) return false;
      const helper = has(you, "q") ? "queen" : "rook";
      const king = kingOf(them);
      const atEdge = /[ah]|[18]/.test(king);
      // With more pieces around, the king may not be needed at all.
      const alone =
        all.filter((p) => p.color === you && !"pk".includes(p.type)).length ===
        1;
      const far = squaresApart(kingOf(you), king) > 2;
      const room = after.moves().length;
      return (
        (atEdge
          ? undefined
          : say(
              [
                `The plan from here: push ${Rival}'s king to the edge of the board. That's where checkmate happens.`,
              ],
              1
            )) ??
        (!alone
          ? undefined
          : far
            ? say(
                [
                  `Bring your king closer too. The ${helper} can't checkmate alone.`,
                ],
                1
              )
            : say(
                [
                  `Your king and ${helper} are working together now. That's how it's done.`,
                ],
                1
              )) ??
        (helper === "queen"
          ? say(
              [
                `One thing to be careful with: if ${Rival}'s king has nowhere to go and isn't in check, it's a draw.`,
              ],
              1
            )
          : undefined) ??
        (!after.inCheck() && room >= 1 && room <= 3
          ? say(
              [
                `${Rival}'s king has only ${NUMBER[room]} square${room === 1 ? "" : "s"} left to go to.`,
              ],
              2
            )
          : undefined)
      );
    },
    () =>
      !yours &&
      isAlone(after, them) &&
      say(
        [
          `${Rival} has only the king left, so there's nothing to be afraid of. Take your time.`,
        ],
        1
      ),
  ];

  const pawns: Thought[] = [
    () => {
      if (!ending || !settled || lonely) return false;
      const mine = runner(after, you);
      const theirs = runner(after, them);
      // He's already following this one.
      const known = notes.runners.has((mine ?? theirs)?.square);
      if (mine && theirs)
        return say(
          [
            `It's a race now: your pawn on ${mine.square} needs ${steps(mine.left)}, and ${Rival}'s pawn on ${theirs.square} needs ${steps(theirs.left)}.`,
          ],
          1
        );
      if (known) return false;
      if (mine)
        return say(
          [
            `Your pawn on ${mine.square} is the one to push: no pawn can stop it.`,
          ],
          1
        );
      return (
        !!theirs &&
        say(
          [
            `Don't lose sight of ${Rival}'s pawn on ${theirs.square}: none of your pawns can stop it, so a piece has to.`,
          ],
          1
        )
      );
    },
    // Two pawns that ran into each other.
    () => {
      if (move.piece !== "p" || move.captured) return false;
      const front = (move.to[0] +
        (Number(move.to[1]) + (move.color === "w" ? 1 : -1))) as Square;
      return (
        after.get(front)?.type === "p" &&
        after.get(front)?.color === enemy &&
        say([`The pawns on ${move.to} and ${front} block each other now.`], 1)
      );
    },
    // A way out for a king that could have been trapped on the last row.
    () => {
      const row = move.color === "w" ? "1" : "8";
      const king = kingOf(move.color);
      if (
        move.piece !== "p" ||
        king[1] !== row ||
        "cdef".includes(king[0]) ||
        squaresApart(king, move.from) !== 1 ||
        after.attackers(move.from, enemy).length
      )
        return false;
      const wasOpen = movesOf(before, move.color)
        .moves({ square: king, verbose: true })
        .some((m) => m.to[1] !== row);
      return (
        !wasOpen &&
        say(
          yours
            ? [
                `That gives your king a way out on ${move.from}, so it can't get trapped on the last row.`,
              ]
            : [`Now ${Mover}'s king has a way out on ${move.from}.`],
          1
        )
      );
    },
  ];

  const pieceTalk: Thought[] = [
    () => {
      if (nr < 5 || nr > 20) return false;
      const home = (c: Color) =>
        all.filter(
          (p) =>
            "nb".includes(p.type) &&
            p.color === c &&
            p.square[1] === (c === "w" ? "1" : "8") &&
            (p.type === "n" ? /[bg]/ : /[cf]/).test(p.square[0])
        );
      const left = home(you);
      const minors = all.filter(
        (p) => p.color === you && "nb".includes(p.type)
      ).length;
      if (!left.length)
        return (
          yours &&
          minors >= 3 &&
          say(
            ["All your knights and bishops are out now. That's a good start."],
            1
          )
        );
      return left.length === 1
        ? say(
            [
              `Your ${PIECE_NAME[left[0].type]} on ${left[0].square} is the last one still at home. Find it a job.`,
            ],
            1
          )
        : nr >= 7 &&
            left.length === 2 &&
            say(
              [
                `Your ${PIECE_NAME[left[0].type]} on ${left[0].square} and ${PIECE_NAME[left[1].type]} on ${left[1].square} would like to join the game.`,
              ],
              1
            );
    },
    () =>
      nr >= 8 &&
      nr <= 25 &&
      has(you, "q") &&
      has(them, "q") &&
      /[de]/.test(kingOf(them)[0]) &&
      kingOf(them)[1] === (them === "w" ? "1" : "8") &&
      say(
        [`${Rival}'s king is still in the middle. That's something to aim at.`],
        1
      ),
    () => {
      if (!settled || nr < 8) return false;
      // Nobody protects it, and nobody attacks it yet.
      const alone = (c: Color) =>
        all.find(
          (p) =>
            p.color === c &&
            "nbr".includes(p.type) &&
            p.square !== move.to &&
            p.square[1] !== (c === "w" ? "1" : "8") &&
            !after.attackers(p.square, c).length &&
            !after.attackers(p.square, c === "w" ? "b" : "w").length
        );
      const mine = alone(you);
      const theirs = alone(them);
      return (
        (!!theirs &&
          yours &&
          !isAlone(after, them) &&
          say(
            [
              `${Rival}'s ${PIECE_NAME[theirs.type]} on ${theirs.square} has no protection. Keep that in mind.`,
            ],
            1
          )) ||
        (!!mine &&
          !yours &&
          say(
            [
              `Nothing protects your ${PIECE_NAME[mine.type]} on ${mine.square} at the moment. It's fine, but remember it.`,
            ],
            1
          ))
      );
    },
    () => {
      if (nr < 14 || ending || !yours) return false;
      const row = you === "w" ? "1" : "8";
      const rook = all.find(
        (p) =>
          p.type === "r" &&
          p.color === you &&
          (p.square === `a${row}` || p.square === `h${row}`) &&
          !notes.moves.some((m) => m.to === p.square || m.from === p.square)
      );
      return (
        !!rook &&
        say(
          [
            `Your rook on ${rook.square} hasn't moved yet. It would love something to do.`,
          ],
          1
        )
      );
    },
  ];

  const standing: Thought[] = [
    // Who has more, when that changed since he last counted.
    () => {
      if (nr < 8 || !settled || lonely) return false;
      const { more, fewer, points } = compare(after, you);
      const key = `${more}/${fewer}`;
      const { counted } = notes;
      const at = notes.moves.length;
      // Not again and again, and not when anyone can see who's ahead.
      if (
        Math.abs(points) >= 9 ||
        (counted &&
          (counted.key === key || counted.times > 2 || since(counted.at) < 12))
      )
        return false;
      const told = say(
        more && fewer
          ? [
              `Count the pieces: you have ${more}, and ${Rival} has ${fewer}.`,
              `So you have ${more}, against ${fewer} for ${Rival}.`,
            ]
          : more
            ? [
                `You have ${more} than ${Rival} now.`,
                `Count the pieces: you have ${more}.`,
              ]
            : fewer
              ? [
                  `${Rival} has ${fewer} than you now.`,
                  `Count the pieces: ${Rival} has ${fewer}.`,
                ]
              : ["Count the pieces and it's all even."],
        1
      );
      if (told) notes.counted = { key, at, times: (counted?.times ?? 0) + 1 };
      return told;
    },
    // What to aim for.
    () => {
      if (since(notes.planned) < 8) return false;
      const { points } = compare(after, you);
      if (win <= 15 && points <= -3)
        return advise(
          [
            ...(has(you, "nbrq")
              ? [
                  `When you're behind, don't trade pieces. Every trade makes it easier for ${Rival}.`,
                ]
              : [
                  "Remember, you can still save this: if you have no legal move and you're not in check, it's a draw.",
                ]),
            `What to aim for now: make it as hard as you can. ${Rival} still has to finish the job.`,
            ...(ending && has(you, "p")
              ? ["Your pawns are your best hope now. One of them has to run."]
              : []),
          ],
          1
        );
      if (win >= 85 && points >= 3 && has(them, "nbrq"))
        return advise(
          [
            "You have more, so trading pieces is good for you. With fewer left, the extra ones count more.",
            "All you need to do from here is keep everything protected.",
          ],
          1
        );
      return false;
    },
  ];

  const plans: Thought[] = [
    // What the engine would do next, when nothing has to be taken first.
    () => {
      const plan = yours ? g.next : g.reply;
      if (
        !plan ||
        plan.captured ||
        /[+#]/.test(plan.san) ||
        !settled ||
        nr < 4 ||
        win < 15 ||
        since(notes.planned) < 16
      )
        return false;
      return advise(
        yours
          ? [
              `A good next step is to ${toDo(plan)}.`,
              `Next, I'd like to see you ${toDo(plan)}.`,
            ]
          : [
              `A good answer is to ${toDo(plan)}.`,
              `I'd ${toDo(plan)} now.`,
              `Your turn. How about this: ${toDo(plan)}?`,
            ],
        1
      );
    },
    // The same piece again and again.
    () => {
      const own = notes.moves.filter((_, i) => (notes.moves.length - i) % 2);
      let run = 0;
      for (let i = own.length - 1; i > 0 && own[i].from === own[i - 1].to; i--)
        run++;
      const name = PIECE_NAME[move.piece];
      return (
        run >= 2 &&
        say(
          yours
            ? [
                `That's ${NUMBER[run + 1] ?? run + 1} moves in a row with your ${name}.`,
              ]
            : [
                `${Mover} has moved that ${name} ${NUMBER[run + 1] ?? run + 1} times in a row now.`,
              ],
          1
        )
      );
    },
  ];

  for (const thought of [
    ...hunt,
    // Checkmate is coming: nothing else matters now.
    ...(g.nearlyOver ? [] : [...pawns, ...standing, ...pieceTalk, ...plans]),
  ]) {
    const text = thought();
    if (text) return cap(text);
  }
  return undefined;
};
