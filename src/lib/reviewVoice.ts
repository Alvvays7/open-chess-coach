// What the coach says in a review about a move that wasn't an error: one short
// thought about what the move does. He keeps a notebook during the game, so he
// remembers what happened and doesn't tell you the same thing twice.
import { Chess, Color, Move, PieceSymbol, Square } from "chess.js";
import {
  atRisk,
  cap,
  castles,
  isAlone,
  isEndgame,
  isOpenFile,
  isPassed,
  moveNumber,
  newlyAttacked,
  newlySafe,
  PIECE_NAME,
  pieces,
  playUci,
  safeFork,
  squaresApart,
  toDo,
  VALUE,
} from "@/lib/boardFacts";
import { aboutTheGame } from "@/lib/quietMoves";

// The coach's notebook for one game, filled in move by move.
export interface GameNotes {
  moves: Move[]; // the game so far, this move included
  said: Map<string, number[]>; // sentences and their shapes: when he said them
  loose?: { ply: number; square: Square }; // a piece the last error left loose
  offered?: { ply: number; square: Square }; // a piece given up on purpose
  hung: Record<Color, number>; // pieces each side has left loose
  lowest: number; // the student's worst winning chances so far, 0-100
  standing?: string; // who he last said was doing better
  planned?: number; // when he last suggested what to do next
  nodded?: number; // when he last had only a word to say
  counted?: { key: string; at: number; times: number }; // counting pieces
  runners: Map<Square, number>; // free pawns he pointed at, and how often
}

export const newNotes = (moves: Move[] = []): GameNotes => ({
  moves,
  said: new Map(),
  hung: { w: 0, b: 0 },
  lowest: 50,
  runners: new Map(),
});

// Two sentences that differ only in the piece or the square sound the same.
const shape = (s: string) =>
  s
    .replace(/\b([a-h][1-8]|[a-h](?=-file))\b/g, "_")
    .replace(/\b(pawn|knight|bishop|rook|queen|king|White|Black)s?\b/g, "_")
    .replace(
      /\d+|\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi,
      "_"
    );

const isShort = (s: string) => s.split(" ").length <= 3;

// Picks the sentence used least so far. The same thing in other squares counts
// as a repeat too: it comes up `max` times a game at most, and never twice
// within a few moves. When everything here has been said, there's no answer,
// and he talks about something else. `always` is for what can't be left out,
// like the reason for a mistake: then he uses the one he said longest ago.
export type Say = (options: string[], max?: number) => string | undefined;

const PAUSE = 12; // half-moves before he may say something like it again

export const sayer = (notes: GameNotes, ply: number, always = false): Say => {
  const times = (key: string) => notes.said.get(key) ?? [];
  const lastTime = (o: string) => times(shape(o)).at(-1) ?? -Infinity;
  return (options, max = 2) => {
    const turned = options.map((_, i) => options[(i + ply) % options.length]);
    const fresh = turned
      .filter(
        (o) =>
          times(shape(o)).length < max &&
          ply - lastTime(o) >= PAUSE &&
          (isShort(o) || !times(`exactly ${o}`).length)
      )
      .sort((a, b) => times(shape(a)).length - times(shape(b)).length);
    const next =
      fresh[0] ??
      (always
        ? turned.sort((a, b) => lastTime(a) - lastTime(b))[0]
        : undefined);
    if (next)
      for (const key of [shape(next), `exactly ${next}`])
        notes.said.set(key, [...times(key), ply]);
    return next;
  };
};

const and = (names: string[]) => names.join(" and ");

const COUNT = ["no", "one", "two", "three", "four"];

// Where the mover would checkmate if they could move again right away.
const mateThreat = (move: Move): string | undefined => {
  if (new Chess(move.after).inCheck()) return undefined;
  const parts = move.after.split(" ");
  parts[1] = move.color;
  parts[3] = "-";
  try {
    const mate = new Chess(parts.join(" "))
      .moves()
      .find((s) => s.endsWith("#"));
    return mate?.match(/[a-h][1-8](?=[^a-h]*$)/)?.[0];
  } catch {
    return undefined; // the other side is in check
  }
};

// The point of a move that isn't about taking anything, as "it …". Used to
// say what a better move would have done; `next` is the mover's move after it.
export const point = (
  move: Move,
  yours: boolean,
  next?: Move,
  earlier: Move[] = [] // the game so far
): string | undefined => {
  const after = new Chess(move.after);
  const enemy = move.color === "w" ? "b" : "w";
  const my = yours ? "your" : "the";
  const the = yours ? "the" : "your";
  const name = (p: { type: PieceSymbol; square: Square }) =>
    `${PIECE_NAME[p.type]} on ${p.square}`;
  if (castles(move)) return "it gets the king to safety";
  if (move.captured) {
    if (!atRisk(after, move.to))
      return `it picks up ${yours ? "a" : "your"} ${PIECE_NAME[move.captured]}`;
    if (VALUE[move.captured] === VALUE[move.piece])
      return `it trades ${my} ${PIECE_NAME[move.piece]} for ${the} ${PIECE_NAME[move.captured]}`;
  }
  if (after.inCheck()) return "it comes with check";
  const attacked = newlyAttacked(move, enemy);
  if (attacked) return `it attacks ${the} ${name(attacked)}`;
  if (
    move.piece !== "p" &&
    atRisk(new Chess(move.before), move.from) > 0 &&
    atRisk(after, move.to) === 0
  )
    return `it gets ${my} ${PIECE_NAME[move.piece]} out of danger`;
  const safe = newlySafe(move, 1);
  if (safe) return `it looks after ${my} ${name(safe)}`;
  const met = goesAfter(move);
  if (met) return `it goes after ${the} ${name(met)}`;
  if (isFirstOut(move, earlier)) return "it brings a new piece into the game";
  if (takesCenter(move)) return "it takes space in the center";
  if (move.piece === "r" && isOpenFile(after, move.to))
    return "it gives the rook a file with no pawns in the way";
  if (move.piece === "p" && isPassed(after, move.to, move.color))
    return "it gets that pawn closer to becoming a queen";
  const pawn = newlyAttacked(move, enemy, 1);
  if (pawn) return `it goes after ${the} pawn on ${pawn.square}`;
  if (next && castles(next) && !canCastle(move.before, move.color))
    return `then ${yours ? "you" : "they"} can castle next`;
  if (
    next &&
    takesCenter(next) &&
    after.attackers(next.to, move.color).includes(move.to)
  )
    return `it helps ${yours ? "you " : ""}to push the pawn to ${next.to} next`;
  return undefined;
};

// A piece worth as much as the one that moved, or more, that it attacks from
// its new square and didn't attack before.
const goesAfter = (move: Move) => {
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  return pieces(after).find(
    (p) =>
      p.color !== move.color &&
      p.type !== "k" &&
      VALUE[p.type] >= VALUE[move.piece] &&
      after.attackers(p.square, move.color).includes(move.to) &&
      !before.attackers(p.square, move.color).includes(move.from)
  );
};

const canCastle = (fen: string, color: Color) => {
  const parts = fen.split(" ");
  parts[1] = color;
  parts[3] = "-";
  return new Chess(parts.join(" "), { skipValidation: true })
    .moves()
    .some((m) => m.startsWith("O-O"));
};

// What an answer does right away, to go after "can …": "and attack your queen
// on c3". Nothing when the piece could simply be taken there.
const strikes = (reply: Move, your: string): string | undefined => {
  const after = new Chess(reply.after);
  const victim = reply.color === "w" ? "b" : "w";
  if (atRisk(after, reply.to) > 0) return undefined;
  const hit = newlyAttacked(reply, victim);
  if (hit) return `and attack ${your} ${PIECE_NAME[hit.type]} on ${hit.square}`;
  if (after.inCheck()) return "with check";
  if (
    reply.captured === "p" &&
    isPassed(new Chess(reply.before), reply.to, victim) &&
    reply.to[1] === (victim === "w" ? "7" : "2")
  )
    return "just before it becomes a queen";
  const pawn = newlyAttacked(reply, victim, 1);
  return pawn && `and go after ${your} pawn on ${pawn.square}`;
};

// What a move allowed that the better one would have prevented: "Black can
// move the bishop to c5 with check".
export const allowed = (
  reply: Move | undefined,
  better: Move,
  their: { name: string; your: string }
): string | undefined => {
  const does = reply && strikes(reply, their.your);
  if (!does) return undefined;
  const still = playUci(better.after, reply.lan);
  if (still && strikes(still, their.your) === does) return undefined;
  return `${their.name} can ${toDo(reply)} ${does}`;
};

// A knight or bishop leaving the square it started on, for the first time.
const isFirstOut = (move: Move, earlier: Move[]) =>
  moveNumber(move) <= 14 &&
  (move.piece === "n" ? "bg" : move.piece === "b" ? "cf" : "").includes(
    move.from[0]
  ) &&
  move.from[1] === (move.color === "w" ? "1" : "8") &&
  move.to[1] !== move.from[1] &&
  !earlier.some((m) => m.color === move.color && m.to === move.from);

const takesCenter = (move: Move) =>
  moveNumber(move) <= 12 &&
  ["d4", "e4", "d5", "e5"].includes(move.to) &&
  !move.captured &&
  move.piece === "p";

export interface GoodMove {
  move: Move;
  yours: boolean; // the student's move
  reply?: Move; // the engine's answer to it
  next?: Move; // and the mover's move after that
  gain: number; // what the mover ends up winning, in pawns
  mateIn?: number; // the mover can force checkmate
  nearlyOver?: boolean; // forced checkmate in 3 moves or fewer, for either side
  win: number; // the student's winning chances after it, 0-100
  opening?: string;
}

// What a good move does. Every option is a different thing to say; the first
// that's true, and hasn't been said too often, is what you hear.
export const whatItDid = (
  g: GoodMove,
  notes: GameNotes,
  say: Say
): string | undefined => {
  const { move, yours, reply } = g;
  const before = new Chess(move.before);
  const after = new Chess(move.after);
  const enemy: Color = move.color === "w" ? "b" : "w";
  const Mover = move.color === "w" ? "White" : "Black";
  const Rival = move.color === "w" ? "Black" : "White";
  const piece = PIECE_NAME[move.piece];
  const last = notes.moves.at(-2);
  const mine = notes.moves.at(-3);
  // One list for your move, one for theirs.
  const tell = (you: string[], they: string[], max?: number) =>
    say(yours ? you : they, max);
  // The piece isn't simply taken on its new square.
  const stays = reply?.to !== move.to;
  const target = (p: { type: PieceSymbol; square: Square }) =>
    `${PIECE_NAME[p.type]} on ${p.square}`;

  if (move.captured) notes.runners.delete(move.to);

  // Each entry runs only when nothing before it had something to say.
  const thoughts: (() => string | undefined | false)[] = [
    () =>
      g.mateIn === 1 &&
      tell(
        [
          `Whatever ${Rival} does, you have checkmate next move.`,
          "Checkmate is one move away. Do you see it?",
        ],
        [
          `${Mover} has checkmate next move, whatever you play.`,
          `${Mover} is one move away from checkmate.`,
        ],
        1
      ),
    () =>
      !!g.mateIn &&
      g.mateIn > 1 &&
      g.mateIn <= 5 &&
      tell(
        [
          `You can force checkmate from here, in ${g.mateIn} moves. See if you can find it.`,
          `Stay on it. The checkmate is ${g.mateIn} moves away.`,
        ],
        [
          `${Mover} can force checkmate from here. It takes ${g.mateIn} more moves.`,
        ],
        1
      ),
    () =>
      !!g.nearlyOver &&
      !g.mateIn &&
      tell(
        ["There's no way to stop the checkmate now."],
        [`${Mover} can't stop the checkmate now, if you find it.`],
        1
      ),
    // Losing, and a piece goes next: nothing smaller matters more.
    () => {
      const goes = reply?.captured;
      if (!goes || !stays || move.captured || g.gain > -2) return false;
      if (VALUE[goes] < 3 || (yours ? g.win : 100 - g.win) >= 50) return false;
      if (!atRisk(after, reply.to)) return false;
      const lost = `${PIECE_NAME[goes]} on ${reply.to}`;
      const taker = PIECE_NAME[reply.piece];
      return tell(
        [`${Rival} can take your ${lost} with the ${taker}.`],
        [`You can take the ${lost} with your ${taker}.`]
      );
    },
    () => {
      if (!move.promotion) return false;
      const made = PIECE_NAME[move.promotion];
      if (!stays)
        return tell(
          [`${Rival} has to give something up for your new ${made}.`],
          [`A new ${made} for ${Mover}, but you can take it.`]
        );
      return tell(
        [
          `There it is, a new ${made}! That pawn went all the way.`,
          `Another ${made}. ${Rival} won't enjoy this.`,
        ],
        [`${Mover} has a new ${made} now.`, `That pawn made it: a new ${made}.`]
      );
    },
    () => {
      const fork = safeFork(move);
      if (fork.length < 2 || !stays) return false;
      const both = and(fork.map((p) => PIECE_NAME[p]));
      return tell(
        [
          `Two targets at once: your ${piece} hits the ${both}.`,
          ...(fork.includes("k")
            ? []
            : [`A fork! ${Rival} can't easily save both the ${both}.`]),
          `Your ${piece} goes after the ${both} together. That's called a fork.`,
        ],
        [
          `Careful, a fork: the ${piece} attacks your ${both} together.`,
          `Your ${both} are both under attack from that ${piece}.`,
        ]
      );
    },
    ...takes(),
    () =>
      castles(move) &&
      tell(
        [
          "Your king is tucked away, and the rook joins the game.",
          "Good, now you don't have to worry about your king so much.",
        ],
        [
          `${Mover}'s king is safer over there.`,
          `${Mover} gets the king out of the middle.`,
        ]
      ),
    () => {
      if (!stays) return false;
      const square = mateThreat(move);
      return (
        !!square &&
        tell(
          [
            `That sets up a threat: checkmate on ${square}.`,
            `If ${Rival} isn't careful, it's checkmate on ${square}.`,
          ],
          [
            `Watch out, ${Mover} wants to checkmate you on ${square}.`,
            `See the threat? It's checkmate on ${square}.`,
          ]
        )
      );
    },
    () => {
      const hit = stays && newlyAttacked(move, enemy);
      return (
        !!hit &&
        tell(
          [
            `Now the ${target(hit)} is under attack.`,
            `The ${target(hit)} has to decide what to do now.`,
            `${Rival} has to think about the ${target(hit)} now.`,
            `Nice, you're going after the ${target(hit)}.`,
            `The ${target(hit)} can't feel comfortable there.`,
          ],
          [
            `Watch your ${target(hit)}, ${Mover} is after it.`,
            `That attacks your ${target(hit)}.`,
            `Your ${target(hit)} needs some attention now.`,
            `See what it's aiming at? Your ${target(hit)}.`,
            `${Mover} wants your ${target(hit)}.`,
          ]
        )
      );
    },
    () => {
      if (!before.inCheck()) return false;
      if (
        move.piece === "k" &&
        isAlone(before, move.color) &&
        /[ah]|[18]/.test(move.to)
      )
        return (
          tell(
            ["Your king is stuck at the edge now."],
            [
              `${Mover}'s king is at the edge of the board now. That's where you want it.`,
            ],
            1
          ) ??
          tell(["Out of check."], [`${Mover} steps away.`, "The king runs."])
        );
      if (move.piece === "k")
        return tell(
          [
            "Out of check.",
            "You step away.",
            "A safe square.",
            "The king moves.",
          ],
          [`${Mover} steps away.`, "Out of check.", "The king runs."]
        );
      return tell(
        [`Your ${piece} blocks the check.`, `The ${piece} gets in the way.`],
        [
          `The ${piece} blocks your check.`,
          `${Mover} puts the ${piece} in between.`,
        ]
      );
    },
    () => {
      if (!after.inCheck()) return false;
      if (mine?.san.includes("+"))
        return tell(["And another check.", "Check again."], ["Check again."]);
      return tell(
        ["Check.", "Check!", `${Rival} has to answer that check first.`],
        ["Check.", "You're in check, so that comes first."]
      );
    },
    () =>
      !!g.opening &&
      tell(
        [`This is called the ${g.opening}.`, `Now you're in the ${g.opening}.`],
        [`This is called the ${g.opening}.`, `That makes it the ${g.opening}.`]
      ),
    () =>
      stays &&
      move.piece !== "p" &&
      atRisk(before, move.from) > 0 &&
      atRisk(after, move.to) === 0 &&
      tell(
        [
          `Your ${piece} was under attack there, so that makes sense.`,
          `Good, the ${piece} gets out of trouble.`,
          `You saw that your ${piece} was in danger.`,
          `The ${piece} is safer on ${move.to}.`,
        ],
        [
          `${Mover} saw you were after the ${piece}.`,
          `The ${piece} runs away from you.`,
          `Your attack on the ${piece} worked: it had to move.`,
        ],
        2
      ),
    () => {
      const safe = newlySafe(move, 1);
      return (
        !!safe &&
        reply?.to !== safe.square &&
        tell(
          [
            `That looks after your ${target(safe)}.`,
            `Your ${target(safe)} was in danger. Not anymore.`,
            `Now nobody can just take your ${target(safe)}.`,
          ],
          [
            `${Mover} looks after the ${target(safe)}.`,
            `So much for winning the ${target(safe)}: it's safe now.`,
          ],
          2
        )
      );
    },
    () => {
      if (!isFirstOut(move, notes.moves)) return false;
      const long = ["b2", "g2", "b7", "g7"].includes(move.to);
      if (long && move.piece === "b")
        return tell(
          ["Your bishop gets a long diagonal there. It'll see a lot."],
          [`${Mover}'s bishop gets a long diagonal there.`],
          1
        );
      return tell(
        [
          `Your ${piece} is in the game now.`,
          `That ${piece} wasn't doing much at home. Much better.`,
          `Hello, ${piece}. Always good to bring a new piece out.`,
        ],
        [
          `${Mover} brings the ${piece} out.`,
          `${Mover}'s ${piece} joins the game.`,
        ],
        1
      );
    },
    () =>
      takesCenter(move) &&
      tell(
        [
          "Straight for the center. I like that.",
          "You want your share of the center, and you should.",
        ],
        [
          `${Mover} grabs some space in the middle.`,
          `${Mover} wants a share of the center.`,
        ],
        1
      ),
    () => {
      if (move.piece !== "p" || !isPassed(after, move.to, move.color))
        return false;
      const left = Math.abs(Number(move.to[1]) - (move.color === "w" ? 8 : 1));
      if (left > 4) return false;
      const steps = left === 1 ? "One step" : `${cap(COUNT[left])} steps`;
      // The first time he points at a pawn; after that he only follows it.
      const told = notes.runners.get(move.from) ?? 0;
      const another = [...notes.runners.keys()].some(
        (s) => after.get(s)?.type === "p" && after.get(s)?.color === move.color
      );
      notes.runners.delete(move.from);
      const text = told
        ? told === 1 || left === 1
          ? tell(
              [
                left === 1 ? "One more step!" : `Keep going. ${steps} left.`,
                left === 1 ? "It's almost there." : `Closer. ${steps} now.`,
              ],
              [
                left === 1
                  ? "One more step for it."
                  : `Closer: ${steps.toLowerCase()} now.`,
                left === 1
                  ? "It's almost there."
                  : `It keeps coming. ${steps} left.`,
              ]
            )
          : undefined
        : another
          ? tell(
              [`And here's a second one that can run, on ${move.to}.`],
              [`Now the pawn on ${move.to} is running too.`],
              1
            )
          : tell(
              [
                `${steps} to go, and no pawn can stop it.`,
                `Run, little pawn! ${steps} left.`,
                `That pawn is getting dangerous. ${steps} from a new queen.`,
              ],
              [
                `Keep an eye on that pawn: ${steps.toLowerCase()} from a new queen.`,
                `That pawn is becoming a problem. ${steps} left.`,
              ],
              1
            );
      notes.runners.set(move.to, told + (text ? 1 : 0));
      return text;
    },
    () => {
      if (move.piece !== "r") return false;
      const row = move.to[1];
      const pawns = pieces(after).filter(
        (p) => p.type === "p" && p.color === enemy && p.square[1] === row
      );
      if (row === (move.color === "w" ? "7" : "2") && pawns.length >= 2)
        return tell(
          [
            `Your rook is right in among ${Rival}'s pawns. That's a great spot.`,
          ],
          ["That rook is right in among your pawns now."],
          1
        );
      return (
        isOpenFile(after, move.to) &&
        move.from[0] !== move.to[0] &&
        tell(
          [
            `No pawns on the ${move.to[0]}-file, so your rook can look all the way down.`,
            "Rooks love a line without pawns, and you gave yours one.",
          ],
          [`${Mover}'s rook takes the open ${move.to[0]}-file.`],
          1
        )
      );
    },
    () => {
      if (move.piece !== "k" || !isEndgame(after)) return false;
      const friend = pieces(after).find(
        (p) =>
          p.type === "p" &&
          p.color === move.color &&
          isPassed(after, p.square, move.color) &&
          squaresApart(p.square, move.to) === 1 &&
          squaresApart(p.square, move.from) > 1
      );
      if (friend)
        return tell(
          [
            `Your king walks along with the pawn on ${friend.square}. Good team.`,
          ],
          [`${Mover}'s king comes to help the pawn on ${friend.square}.`],
          2
        );
      const center = (s: Square) =>
        Math.min(
          ...(["d4", "e4", "d5", "e5"] as const).map((c) => squaresApart(s, c))
        );
      return (
        center(move.to) < center(move.from) &&
        tell(
          [
            "With so few pieces left, your king can come out and fight.",
            "Your king heads for the middle, where it can do more.",
          ],
          [`${Mover}'s king is coming out to play.`],
          1
        )
      );
    },
    () => {
      const pawn = stays && newlyAttacked(move, enemy, 1);
      return (
        !!pawn &&
        tell(
          [
            `Now you're looking at the pawn on ${pawn.square}.`,
            `The pawn on ${pawn.square} is a nice target.`,
            `You've got your eye on the pawn on ${pawn.square}.`,
          ],
          [
            `${Mover} has an eye on your pawn on ${pawn.square}.`,
            `Your pawn on ${pawn.square} could use some help.`,
          ],
          2
        )
      );
    },
    () => {
      const homes = move.color === "w" ? ["c1", "f1"] : ["c8", "f8"];
      const freed = homes.find(
        (h) =>
          before.get(h as Square)?.type === "b" &&
          before.get(h as Square)?.color === move.color &&
          squaresApart(h as Square, move.from) === 1 &&
          h[0] !== move.from[0]
      );
      return (
        !!freed &&
        move.piece === "p" &&
        tell(
          ["That opens a door for your bishop."],
          [`Now ${Mover}'s bishop can get out.`],
          1
        )
      );
    },
    () => {
      if (move.piece !== "p") return false;
      const row = Number(move.to[1]) + (move.color === "w" ? 1 : -1);
      const kept = [-1, 1]
        .map((d) => String.fromCharCode(move.to.charCodeAt(0) + d) + row)
        .find(
          (s) =>
            /^[bg][45]$/.test(s) &&
            before
              .attackers(s as Square, enemy)
              .some((a) => "nb".includes(before.get(a)!.type))
        );
      return (
        !!kept &&
        tell(
          [`That keeps ${Rival}'s pieces out of ${kept}.`],
          [`${Mover} doesn't want your pieces on ${kept}.`],
          1
        )
      );
    },
    () =>
      mine?.to === move.from &&
      mine.from === move.to &&
      move.piece !== "p" &&
      tell(["And back again."], ["And back again."], 1),
    () => {
      const king = pieces(after).find(
        (p) => p.type === "k" && p.color === enemy
      );
      return (
        !!king &&
        "nqr".includes(move.piece) &&
        !isEndgame(after) &&
        squaresApart(move.to, king.square) <= 3 &&
        squaresApart(move.to, king.square) <
          squaresApart(move.from, king.square) &&
        tell(
          [
            `Your ${piece} is getting close to ${Rival}'s king.`,
            `More company for ${Rival}'s king.`,
          ],
          [`That ${piece} is getting close to your king.`],
          1
        )
      );
    },
    () =>
      !!g.next &&
      castles(g.next) &&
      tell(
        ["You can think about castling next."],
        [`${Mover} is getting ready to castle.`],
        1
      ),
    () => !g.nearlyOver && standing(),
    () => aboutTheGame(g, notes, say),
  ];

  function takes(): (() => string | undefined | false)[] {
    if (!move.captured) return [];
    const taken = PIECE_NAME[move.captured];
    const worth = VALUE[move.captured];
    const loose = notes.loose;
    const takesBack = last?.captured && last.to === move.to;
    // It gets taken back, and was worth more than what it took. With the game
    // lost either way the rating can still be good, so say that too.
    const chances = yours ? g.win : 100 - g.win;
    const givesUp = () => {
      const lost = chances <= 10;
      return tell(
        [
          `You give up your ${piece} for a ${taken}${lost ? ", but you were losing anyway" : ""}.`,
        ],
        [
          `${Mover} gives up the ${piece} for your ${taken}${lost ? ", but was losing anyway" : ""}.`,
        ]
      );
    };
    return [
      () =>
        notes.offered?.ply === notes.moves.length - 1 &&
        notes.offered.square === move.to &&
        tell(
          ["You take it, but that was the idea."],
          [`${Mover} takes it, just as you wanted.`]
        ),
      // The piece the last error left loose.
      () =>
        !!loose &&
        loose.square === move.to &&
        loose.ply === notes.moves.length - 1 &&
        tell(
          [
            `You saw it! That ${taken} was there for the taking.`,
            `Thank you very much, a ${taken}.`,
            `And you didn't let that ${taken} get away.`,
          ],
          [
            `And there goes your ${taken}.`,
            `${Mover} noticed the ${taken}, sadly.`,
            `That's the ${taken} we were worried about.`,
          ]
        ),
      () => {
        if (!takesBack || !last?.captured) return false;
        const lost = VALUE[last.captured];
        if (stays && mine?.to !== move.to && worth - lost >= 2)
          return tell(
            [
              `You gave a ${PIECE_NAME[last.captured]} and got a ${taken}. Good business.`,
            ],
            [
              `${Mover} gave a ${PIECE_NAME[last.captured]} and got your ${taken} for it.`,
            ]
          );
        if (
          move.captured === "q" &&
          last.captured === "q" &&
          !pieces(after).some((p) => p.type === "q")
        )
          return tell(
            ["The queens are gone. Things get calmer now."],
            ["No more queens. Things get calmer now."]
          );
        return (
          tradeDone(last) || tell(["You take back."], [`${Mover} takes back.`])
        );
      },
      // Something you attacked with your last move, and now you have it.
      () => {
        const wanted = mine && newlyAttacked(mine, enemy);
        return (
          !takesBack &&
          stays &&
          worth >= 3 &&
          g.gain >= worth &&
          wanted?.square === move.to &&
          tell(
            [`You went after that ${taken} last move, and now it's yours.`],
            [`${Mover} was after that ${taken}, and now it's gone.`]
          )
        );
      },
      () => {
        if (takesBack) return false;
        if (!stays)
          return move.piece === move.captured
            ? tell(
                [`You're trading ${taken}s.`, `A ${taken} for a ${taken}.`],
                [`${Mover} offers to trade ${taken}s.`]
              )
            : VALUE[move.piece] === worth
              ? tell(
                  [`Your ${piece} for the ${taken}. A fair trade.`],
                  [`${Mover} trades a ${piece} for your ${taken}.`]
                )
              : VALUE[move.piece] > worth && g.gain < 0 && chances < 50
                ? givesUp()
                : tell(
                    [`You take the ${taken}, and ${Rival} will take back.`],
                    [`${Mover} takes your ${taken}, but you can take back.`]
                  );
        if (g.gain < worth)
          return tell(
            [`You take the ${taken}.`, `The ${taken} on ${move.to} comes off.`],
            [
              `${Mover} takes your ${taken}.`,
              `The ${taken} on ${move.to} is gone.`,
            ]
          );
        return worth >= 3
          ? tell(
              [
                `That's a whole ${taken}. It should make a big difference.`,
                `You win a ${taken}!`,
              ],
              [`${Mover} wins your ${taken}.`, `That costs you the ${taken}.`]
            )
          : tell(
              [
                `The pawn on ${move.to} is yours.`,
                "A pawn is a pawn. They add up.",
                `You pick up the pawn on ${move.to}.`,
              ],
              [
                `${Mover} picks up your pawn on ${move.to}.`,
                `There goes the pawn on ${move.to}.`,
              ]
            );
      },
    ];
  }

  // What a trade left behind.
  function tradeDone(first: Move): string | undefined | false {
    const file = move.to[0];
    const pawnsOn = (board: Chess, f: string) =>
      pieces(board).filter(
        (p) => p.type === "p" && p.color === move.color && p.square[0] === f
      ).length;
    if (move.piece === "p" && pawnsOn(after, file) === 2)
      return tell(
        [`You have two pawns on the ${file}-file now, one behind the other.`],
        [
          `That leaves ${Mover} with two pawns on the ${file}-file, one behind the other.`,
        ],
        1
      );
    const opened = [move.from, first.from].find(
      (s) =>
        "abcdefgh".includes(s[0]) &&
        !isOpenFile(new Chess(first.before), s) &&
        isOpenFile(after, s)
    );
    if (opened && pieces(after).some((p) => p.type === "r"))
      return say(
        [`The ${opened[0]}-file has no pawns left now. Good for a rook.`],
        1
      );
    if (stays && first.captured === move.captured && move.captured !== "p")
      return say([
        `So that's one ${PIECE_NAME[move.captured!]} each.`,
        `You both lose a ${PIECE_NAME[move.captured!]}, so nothing changes.`,
      ]);
    return undefined;
  }

  // Now and then, on a quiet move: who is doing better, when that changed.
  function standing(): string | undefined | false {
    if (moveNumber(move) < 10 || move.captured || reply?.captured) return false;
    const student: Color = yours ? move.color : enemy;
    const rival = student === "w" ? "Black" : "White";
    const { win } = g;
    const now =
      win >= 90
        ? "winning"
        : win >= 70
          ? "better"
          : win <= 10
            ? "losing"
            : win <= 30
              ? "worse"
              : win > 42 && win < 58
                ? "even"
                : undefined;
    if (!now || now === notes.standing) return false;
    const said = say(
      {
        winning: [
          "You're winning this. No need to rush.",
          "This is going your way now.",
        ],
        better: [
          "I'd rather have your side here.",
          "You're a bit better now. Keep going.",
        ],
        even: ["It's about even right now.", "Nobody is really better here."],
        worse: [
          `${rival} is a bit better here, so take your time.`,
          "It's a little harder for you now.",
        ],
        losing: [
          `This is hard to hold now, so make ${rival} work for it.`,
          `${rival} is winning, but games like this still get turned around.`,
        ],
      }[now],
      1
    );
    if (said) notes.standing = now;
    return said;
  }

  for (const thought of thoughts) {
    const text = thought();
    if (text) return text;
  }
  return undefined;
};

// When there's nothing worth telling, a word is enough, and only now and then.
export const NOD = {
  yours: ["Makes sense.", "I like it.", "Sure, why not."],
  theirs: ["Nothing to fear there.", "Fair enough.", "Your turn."],
};
