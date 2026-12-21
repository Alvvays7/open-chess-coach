// Tricky games the tests check the coach against. Each one was found as a
// real bug at some point. `npm run test:record` reviews them with the real
// engine and saves the results next to this file, so the unit tests run in
// seconds without Stockfish.
export const GAMES = {
  // Knights out and back twice: a draw by threefold repetition.
  repetition: `[White "Ann"]
[Black "Bob"]
[Result "1/2-1/2"]

1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2`,

  // Black sets a trap and mates: White's 5. Nxf7 is the losing mistake.
  trapMate: `[White "Gus"]
[Black "Hal"]
[Date "2026.12.20"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,

  // The same trap, but White resigns.
  trapResign: `[White "Gus"]
[Black "Hal"]
[Result "0-1"]
[Termination "Hal won by resignation"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 0-1`,

  // Black is winning but loses on time.
  winningButFlagged: `[White "Gus"]
[Black "Hal"]
[Result "1-0"]
[Termination "Gus won on time"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 1-0`,

  // From a set-up position, White stalemates instead of mating.
  stalemate: `[White "Ann"]
[Black "Bob"]
[Result "1/2-1/2"]
[SetUp "1"]
[FEN "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"]

1. Kh6 1/2-1/2`,

  // A main-line Ruy Lopez: book moves with gaps in the openings list.
  ruyLopez: `[White "Cy"]
[Black "Di"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 1-0`,

  // Scholar's mate.
  scholarsMate: `[White "Eve"]
[Black "Fay"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`,
};
