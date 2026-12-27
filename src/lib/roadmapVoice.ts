// What the coach says at the top of the Roadmap: your stage, and the one goal
// to reach next. Also how a goal is checked against your games.
import { GraduateTarget, ROADMAP, RoadmapStage } from "@/data/roadmap";
import { CoachStats } from "@/lib/coachHistory";
import { plural } from "@/lib/nextStep";
import type { CoachTalk } from "@/sections/playCoach/states";

// The goals are checked on your recent form: your last GOAL_WINDOW games by
// the date you played them, and only once there are MIN_GAMES (fewer is too
// few to tell luck from level).
export const GOAL_WINDOW = 20;
export const MIN_GAMES = 10;

export const targetMet = (t: GraduateTarget, stats: CoachStats) => {
  const v = stats[t.metric];
  return t.op === "<=" ? v <= t.value : v >= t.value;
};

// Your number for a goal. One decimal, or two when one would make a goal you
// just missed look met ("1.7" for 1.74).
export const formatMetric = (t: GraduateTarget, stats: CoachStats) => {
  const v = stats[t.metric];
  const rounded = Number(v.toFixed(1));
  const looksMet = t.op === "<=" ? rounded <= t.value : rounded >= t.value;
  const text = v.toFixed(looksMet && !targetMet(t, stats) ? 2 : 1);
  return t.metric === "accuracy" ? `${text}%` : text;
};

const goalInWords = ({ metric, value }: GraduateTarget): string => {
  switch (metric) {
    case "accuracy":
      return `get your accuracy up to ${value}%`;
    case "blundersPerGame":
      return `get down to ${plural(value, "blunder")} a game`;
    case "mistakesPerGame":
      return `get down to ${plural(value, "mistake")} a game`;
    case "missedChancesPerGame":
      return value < 1
        ? "miss no more than one chance every other game"
        : `miss no more than ${plural(value, "chance")} a game`;
  }
};

export interface RoadmapTalk {
  talk: CoachTalk;
  cleared?: boolean; // ready to move up a stage
}

export const roadmapTalk = ({
  stage,
  knowsStage,
  stats,
  skillsLeft,
  beyondRating,
}: {
  stage: RoadmapStage;
  knowsStage: boolean;
  stats: CoachStats | null; // your last GOAL_WINDOW games
  skillsLeft: number;
  beyondRating?: number;
}): RoadmapTalk => {
  const n = ROADMAP.indexOf(stage) + 1;
  const top = ROADMAP[ROADMAP.length - 1].to;
  if (beyondRating)
    return {
      talk: {
        mood: "excited",
        text: `You're past this roadmap: it ends at ${top}, and you're at about ${beyondRating} (Chess.com rapid).`,
        note: "The stages are still here to review, and I keep working on your own games with you.",
      },
    };
  if (!knowsStage)
    return {
      talk: {
        mood: "happy",
        text: "Let's find where you are.",
        note: "Type your rating below, or let me review a few of your games and I'll work it out.",
      },
    };

  const text = `You're in stage ${n}: ${stage.title}.`;
  const games = stats?.games ?? 0;
  if (!stats || games < MIN_GAMES)
    return {
      talk: {
        mood: "thinking",
        text,
        note: games
          ? `Review ${MIN_GAMES - games} more of your games and I'll check your goals. ${plural(games, "game")} is too few to be sure.`
          : `Review ${MIN_GAMES} of your games and I'll check your goals.`,
      },
    };

  const next = stage.targets.find((t) => !targetMet(t, stats));
  if (next)
    return {
      talk: {
        mood: "thinking",
        text,
        note: `Next goal: ${goalInWords(next)}. You're at ${formatMetric(next, stats)} over your last ${games} games.`,
      },
    };

  if (n === ROADMAP.length)
    return {
      talk: {
        mood: "excited",
        text: `Your games hit every goal, all the way to ${top}!`,
        note: skillsLeft
          ? `Keep reviewing your games, and tick off the last ${plural(skillsLeft, "skill")} below as you learn them.`
          : "Every skill is ticked too. Keep reviewing your games to stay sharp.",
      },
    };
  return {
    cleared: true,
    talk: {
      mood: "excited",
      meme: "cool",
      text: `You cleared stage ${n}: ${stage.title}!`,
      note: `Your last ${games} games hit every goal. Ready for stage ${n + 1}: ${ROADMAP[n].title}?`,
    },
  };
};
