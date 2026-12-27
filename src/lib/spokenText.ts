// The coach's words the way a person would say them out loud: "Nxc3" is
// "knight takes c3". Only for the voice; the text on screen stays as it is.
const PIECE: Record<string, string> = {
  K: "king",
  Q: "queen",
  R: "rook",
  B: "bishop",
  N: "knight",
};

// Nf3, Nbd2, exd5, Qh4xe1+, e8=Q#, O-O. A plain "e4" is said as it's written.
const MOVE =
  "(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN]|[a-h][1-8])[+#]?";

const sayMove = (move: string): string => {
  const ending = move.endsWith("#")
    ? " checkmate"
    : move.endsWith("+")
      ? " check"
      : "";
  const san = move.replace(/[+#]$/, "");
  if (san === "O-O") return `castles kingside${ending}`;
  if (san === "O-O-O") return `castles queenside${ending}`;
  const [, piece, from, takes, to, promoted] =
    /^([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?$/.exec(san)!;
  const mover = [PIECE[piece], from].filter(Boolean).join(" ");
  const step = takes ? " takes " : mover ? " to " : "";
  const crowned = promoted ? `, promoting to a ${PIECE[promoted]}` : "";
  return `${mover}${step}${to}${crowned}${ending}`;
};

// "+0.26", "-1.40", "+M3": the numbers strong players get.
const sayEval = (_: string, sign: string, mate: string, n: string) =>
  mate
    ? `mate in ${n} for ${sign === "+" ? "White" : "Black"}`
    : `${sign === "+" ? "plus" : "minus"} ${n}`;

export const spokenText = (text: string): string =>
  text
    // "3... Qe7" and "5. Nxf7"
    .replace(
      new RegExp(`\\b(\\d+)(?:\\.{3}|…|\\.)\\s*(?=${MOVE}(?![\\w-]))`, "g"),
      "move $1, "
    )
    // A short breath between the moves of a line.
    .replace(
      new RegExp(
        `(?<![\\w-])(${MOVE}) (?=(?:move \\d+, )?${MOVE}(?![\\w-]))`,
        "g"
      ),
      "$1, "
    )
    .replace(new RegExp(`(?<![\\w-])${MOVE}(?![\\w-])`, "g"), sayMove)
    .replace(/(?<![\w.])([+-])(M?)(\d+(?:\.\d+)?)/g, sayEval)
    .replace(/\s*→\s*/g, " to ")
    .replace(/\s*!!/g, "!")
    .replace(/•\s*/g, "")
    // Computers read a small "a4" as "uh four".
    .replace(/\ba([1-8])\b/g, "A$1")
    .replace(/\ba (?=takes [a-h][1-8]\b)/g, "A ");
