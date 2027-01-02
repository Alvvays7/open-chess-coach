// What the coach says at the top of "Your coach": the one thing to work on
// now, in your own numbers, and the button that starts it.
import { CoachGameRecord, CoachStats } from "@/lib/coachHistory";
import { Phase } from "@/lib/gameReport";
import { findPatterns, PatternId } from "@/lib/patterns";
import { duePuzzles, focusOn, nextDueAt, Puzzle } from "@/lib/practice";
import { waitFor } from "@/lib/practiceVoice";
import { weekNews } from "@/lib/weekly";
import type { CoachTalk } from "@/sections/playCoach/states";

export interface NextStep {
  talk: CoachTalk;
  // Without a link, the button opens the box that reviews your games.
  action?: { label: string; href?: string };
}

export const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}`;
export const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;

export const reviewLink = (recordId: string, ply: number) =>
  `/?review=${encodeURIComponent(recordId)}&ply=${ply}`;

export const REVIEW_MORE = { label: "Review more games" };

const WORK_ON: Record<PatternId, (times: string) => string> = {
  "allowed-mate": (n) =>
    `Let's look after your king first. You let them force checkmate ${n}`,
  "missed-mate": (n) =>
    `Let's finish games faster. You had a forced checkmate and missed it ${n}`,
  "hung-piece": (n) =>
    `Let's stop giving pieces away. You left one hanging ${n}`,
  "allowed-fork": (n) => `Forks keep catching you. You walked into one ${n}`,
  "missed-material": (n) =>
    `There was more to take than you saw. You missed a chance to win material ${n}`,
  "missed-fork": (n) => `Let's look for forks. You missed one ${n}`,
  "threw-advantage": (n) =>
    `You get winning positions. Now let's keep them: you let one slip ${n}`,
  "missed-quiet": (n) => `Let's look at quiet moves. You missed one ${n}`,
  deep: (n) =>
    `Let's look further ahead. Some of your moves seem fine, then cost you a few moves later: ${n}`,
};

const PHASE_TIPS: Record<Phase, string> = {
  opening:
    "Learn the first 8 to 10 moves of the openings you play, and castle before you attack.",
  middlegame:
    "Before every move, ask what their last move threatens, and check every capture and check.",
  endgame:
    "Endgames are the easiest part to learn: a few king and pawn ideas go a long way.",
};

const practise = (label: string, puzzles: Puzzle[], focus?: string) => ({
  label: `${label} (${puzzles.length})`,
  href: `/practice${focus ? `?focus=${focus}` : ""}`,
});

const workOn = (
  records: CoachGameRecord[],
  stats: CoachStats | null,
  puzzles: Puzzle[],
  startHint: string
): NextStep => {
  if (!stats)
    return {
      talk: {
        mood: "happy",
        text: `Hi! I'm your coach. ${startHint}`,
        note: "Then I'll show you what to work on first.",
      },
    };

  const { games } = stats;
  // One or two games say little: describe them, don't diagnose yet.
  if (games < 3) {
    const blunders = Math.round(stats.blundersPerGame * games);
    return {
      talk: {
        mood: "happy",
        text: `Here's a first look: ${Math.round(stats.accuracy)}% accuracy and ${blunders ? plural(blunders, "blunder") : "no blunders"} in ${plural(games, "game")}.`,
        note: `That's too little to know your habits. Review ${3 - games} more and I'll tell you what to work on first.`,
      },
      action: REVIEW_MORE,
    };
  }

  const unsure =
    games < 5 ? ` That's from only ${games} games, so I'm not sure yet.` : "";
  const due = duePuzzles(puzzles);
  const [top] = findPatterns(records, 1);

  if (!top) {
    const share = Math.round(stats.phaseShare[stats.weakestPhase] * 100);
    return {
      talk: share
        ? {
            mood: "thinking",
            text: `No mistake keeps coming back. You lose the most ground in the ${stats.weakestPhase}: ${share}% of it.`,
            note: PHASE_TIPS[stats.weakestPhase] + unsure,
          }
        : {
            mood: "happy",
            text: `I went through ${games} games and nothing went badly wrong.`,
            note: "Review more and I'll keep looking.",
          },
      action: due.length ? practise("Practice my mistakes", due) : REVIEW_MORE,
    };
  }

  const where =
    top.games === games
      ? `at least once in each of your ${games} games`
      : `in ${top.games} of your ${games} games`;
  const text = `${WORK_ON[top.id](times(top.count))}, ${where}.`;
  const mine = focusOn(puzzles, top.id);
  const mineDue = duePuzzles(mine);
  if (mineDue.length)
    return {
      talk: { mood: "thinking", text, note: top.text + unsure },
      action: practise("Practice these", mineDue, top.id),
    };

  const back = nextDueAt(mine);
  const [example] = top.examples;
  return {
    talk: {
      mood: back ? "happy" : "thinking",
      text,
      note: back
        ? `You've done these puzzles for now. The next one comes back in ${waitFor(back - Date.now())}.`
        : top.text + unsure,
    },
    action: due.length
      ? practise("Practice my other mistakes", due)
      : {
          label: "Look at one again",
          href: reviewLink(example.recordId, example.ply),
        },
  };
};

// How your week went comes first, when there's news. What to work on follows.
export const nextStep = (...args: Parameters<typeof workOn>): NextStep => {
  const step = workOn(...args);
  const [records] = args;
  const news = weekNews(records);
  if (!news) return step;
  const sameThing = findPatterns(records, 1)[0]?.id === news.about;
  return {
    ...step,
    talk: {
      mood: news.better ? "happy" : "thinking",
      text: news.text,
      note: !sameThing
        ? step.talk.text
        : news.better
          ? "It's still the first thing I'd work on, so let's keep at it."
          : "So let's work on that first.",
    },
  };
};
