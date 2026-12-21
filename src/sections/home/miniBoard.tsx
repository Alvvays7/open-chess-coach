// A small, still chess board for the home page: one position with the last
// move highlighted and its label, drawn the same way as the review board.
import { Box } from "@mui/material";
import Image from "next/image";
import { useAtomValue } from "jotai";
import { asset } from "@/lib/asset";
import { BOARD_DARK, BOARD_LIGHT } from "@/theme";
import { CLASSIFICATION_COLORS } from "@/constants";
import { MoveClassification } from "@/types/enums";
import { pieceSetAtom } from "@/components/board/states";

interface Props {
  fen: string;
  from: string;
  to: string;
  classification: MoveClassification;
  label: string;
}

const FILES = "abcdefgh";

// The 64 squares from a8 to h1: a piece letter or null.
const squaresOf = (fen: string): (string | null)[] =>
  fen
    .split(" ")[0]
    .split("/")
    .flatMap((row) =>
      row
        .split("")
        .flatMap((ch) => (/\d/.test(ch) ? Array(Number(ch)).fill(null) : [ch]))
    );

const CORNERS: Record<number, string> = {
  0: "6px 0 0 0",
  7: "0 6px 0 0",
  56: "0 0 0 6px",
  63: "0 0 6px 0",
};

export default function MiniBoard({
  fen,
  from,
  to,
  classification,
  label,
}: Props) {
  const pieceSet = useAtomValue(pieceSetAtom);
  const squares = squaresOf(fen);

  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(8, 1fr)",
        width: "100%",
        aspectRatio: "1",
      }}
    >
      {squares.map((piece, i) => {
        const name = `${FILES[i % 8]}${8 - Math.floor(i / 8)}`;
        const light = (Math.floor(i / 8) + (i % 8)) % 2 === 0;
        const moved = name === from || name === to;
        return (
          <Box
            key={name}
            sx={{
              position: "relative",
              bgcolor: light ? BOARD_LIGHT : BOARD_DARK,
              borderRadius: CORNERS[i],
            }}
          >
            {moved && (
              <Box
                sx={{
                  position: "absolute",
                  inset: 0,
                  bgcolor: CLASSIFICATION_COLORS[classification],
                  opacity: 0.5,
                  borderRadius: CORNERS[i],
                }}
              />
            )}
            {piece && (
              <Image
                src={asset(
                  `piece/${pieceSet}/${
                    piece === piece.toUpperCase() ? "w" : "b"
                  }${piece.toUpperCase()}.svg`
                )}
                alt=""
                fill
                sizes="48px"
                style={{ objectFit: "contain" }}
              />
            )}
            {name === to && (
              <Box
                sx={{
                  position: "absolute",
                  top: "-18%",
                  right: "-18%",
                  width: "48%",
                  height: "48%",
                  zIndex: 1,
                }}
              >
                <Image
                  src={asset(`icons/${classification}.png`)}
                  alt=""
                  fill
                  sizes="24px"
                />
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}
