import { askAi, isAiConfigured, loadAiSettings } from "@/lib/ai";
import { buildExplainMovePrompt, COACH_SYSTEM } from "@/lib/coach";
import { usePlayersData } from "@/hooks/usePlayersData";
import { atom, useAtom, useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { currentPositionAtom, gameAtom } from "../../states";

export type Explanation =
  | { status: "loading" }
  | { status: "done"; text: string }
  | { status: "error"; text: string };

// Kept across move navigation, keyed by the position + move, so going back shows it again.
const explanationsAtom = atom<Record<string, Explanation>>({});

// Move number from the FEN's full-move counter.
const moveNumberOf = (fen: string) => Number(fen.split(" ")[5]) || 1;

// The AI's "Why?" for the move on the board. The coach bubble shows the result.
export const useMoveExplanation = () => {
  const position = useAtomValue(currentPositionAtom);
  const { white, black } = usePlayersData(gameAtom);
  const [explanations, setExplanations] = useAtom(explanationsAtom);
  const [notConfigured, setNotConfigured] = useState(false);
  // Read after mount: settings live in this browser's storage.
  const [configured, setConfigured] = useState(false);
  useEffect(() => setConfigured(isAiConfigured(loadAiSettings())), []);

  const move = position.lastMove;
  const before = position.lastEval;
  const key = move ? `${move.before}|${move.san}` : "";
  const current = key ? explanations[key] : undefined;
  const canExplain = !!(move && before && position.eval);

  const explain = async (alreadySaid?: string) => {
    if (!move || !before || !position.eval) return;
    const settings = loadAiSettings();
    if (!isAiConfigured(settings)) {
      setNotConfigured(true);
      return;
    }
    setNotConfigured(false);
    setExplanations((e) => ({ ...e, [key]: { status: "loading" } }));

    const prompt = buildExplainMovePrompt({
      fenBefore: move.before,
      fenAfter: move.after,
      san: move.san,
      color: move.color,
      moveNumber: moveNumberOf(move.before),
      classification: position.eval?.moveClassification,
      linesBefore: before.lines,
      lineAfter: position.eval?.lines[0],
      bestMoveUci: before.bestMove,
      playerRating: move.color === "w" ? white.rating : black.rating,
      opening: position.eval?.opening ?? position.opening,
      alreadySaid,
    });

    try {
      const text = await askAi(settings, {
        system: COACH_SYSTEM,
        prompt,
        maxTokens: 300,
      });
      setExplanations((e) => ({
        ...e,
        [key]: { status: "done", text: text.trim() || "(empty answer)" },
      }));
    } catch (err) {
      setExplanations((e) => ({
        ...e,
        [key]: {
          status: "error",
          text: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  };

  // The explanation for a given move, e.g. while the board plays a line
  // past it. Same key as above: "<fen before>|<san>".
  const byKey = (k: string) => explanations[k];

  return { current, explain, canExplain, notConfigured, configured, byKey };
};
