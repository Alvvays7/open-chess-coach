// The 500 → 2200 improvement path. Ratings are Chess.com rapid ratings.
// Each stage's goals are how real players at the top of that stage play on
// average: measured on 601 rated rapid games (about 160 player-games per
// stage), with the app's own blunder, mistake and accuracy rules. See
// docs/CALIBRATION.md and scripts/calibrate/ to check or redo it.

export interface RoadmapResource {
  label: string;
  url: string;
}

export interface RoadmapSkill {
  id: string;
  tags?: string[]; // mistake tags from your games that belong to this skill
  text: string;
  resources?: RoadmapResource[];
}

export interface GraduateTarget {
  metric:
    | "blundersPerGame"
    | "mistakesPerGame"
    | "accuracy"
    | "missedChancesPerGame";
  op: "<=" | ">=";
  value: number;
  label: string;
}

export interface RoadmapStage {
  id: string;
  from: number;
  to: number;
  title: string;
  focus: string;
  why: string;
  skills: RoadmapSkill[];
  targets: GraduateTarget[];
}

const puzzle = (theme: string, label: string): RoadmapResource => ({
  label: `Lichess puzzles: ${label}`,
  url: `https://lichess.org/training/${theme}`,
});
const PRACTICE: RoadmapResource = {
  label: "Lichess Practice",
  url: "https://lichess.org/practice",
};

export const ROADMAP: RoadmapStage[] = [
  {
    id: "foundations",
    from: 400,
    to: 800,
    title: "Stop giving pieces away",
    focus: "Safety first: no free pieces, basic checkmates",
    why: "At this level most games are decided by a piece left hanging. Fix that and you win far more games, often without learning anything else.",
    skills: [
      {
        id: "f-values",
        text: "Know the piece values (pawn 1, knight 3, bishop 3, rook 5, queen 9) and never trade down without a reason.",
      },
      {
        id: "f-blundercheck",
        tags: ["hung-piece", "allowed-mate"],
        text: "Before every move ask: what does my opponent threaten, and is any piece of mine undefended?",
        resources: [puzzle("hangingPiece", "Hanging piece")],
      },
      {
        id: "f-mates",
        text: "Checkmate with king + queen and with king + rook against a lone king.",
        resources: [PRACTICE],
      },
      {
        id: "f-mate1",
        tags: ["missed-mate", "allowed-mate"],
        text: "Spot mate-in-one for both sides.",
        resources: [puzzle("mateIn1", "Mate in 1")],
      },
      {
        id: "f-opening",
        tags: ["opening"],
        text: "Opening basics: control the center, develop knights and bishops, castle early, don't move the queen out early.",
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 2,
        label: "2 or fewer blunders per game",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 75,
        label: "Average accuracy of 75% or more",
      },
    ],
  },
  {
    id: "tactics",
    from: 800,
    to: 1100,
    title: "See the tactics",
    focus: "Forks, pins, skewers, and checking every capture",
    why: "Once you stop hanging pieces, games are won by whoever spots the two-move trick first.",
    skills: [
      {
        id: "t-cct",
        tags: ["hung-piece", "missed-material"],
        text: "Every move, look at all Checks, Captures and Threats (yours and theirs) before deciding.",
      },
      {
        id: "t-fork",
        tags: ["missed-fork", "allowed-fork"],
        text: "Forks, especially knight forks and queen forks.",
        resources: [puzzle("fork", "Fork")],
      },
      {
        id: "t-pin",
        text: "Pins and skewers: use them, and get out of them.",
        resources: [puzzle("pin", "Pin"), puzzle("skewer", "Skewer")],
      },
      {
        id: "t-backrank",
        text: "Back-rank mates, and making luft (an escape square) for your own king.",
        resources: [puzzle("backRankMate", "Back rank mate")],
      },
      {
        id: "t-repertoire",
        tags: ["opening"],
        text: "Pick one opening as White and one reply each to 1.e4 and 1.d4 as Black. Learn the ideas, not long move lists.",
      },
      {
        id: "t-kp",
        tags: ["endgame"],
        text: "King and pawn endgames: opposition and the 'square of the pawn'.",
        resources: [puzzle("pawnEndgame", "Pawn endgame"), PRACTICE],
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 1.7,
        label: "1.7 or fewer blunders per game",
      },
      {
        metric: "missedChancesPerGame",
        op: "<=",
        value: 1,
        label:
          "Punish your opponent's mistakes: 1 missed chance per game at most",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 77,
        label: "Average accuracy of 77% or more",
      },
    ],
  },
  {
    id: "calculation",
    from: 1100,
    to: 1400,
    title: "Calculate and convert",
    focus: "Look 3 moves deep and turn advantages into wins",
    why: "Players here know the basic tricks. The difference is calculating them correctly and finishing games you are winning.",
    skills: [
      {
        id: "c-candidates",
        tags: ["missed-material", "missed-mate", "missed-fork"],
        text: "List 2-3 candidate moves and calculate forcing lines 3 moves deep before playing.",
        resources: [
          puzzle("mateIn2", "Mate in 2"),
          puzzle("discoveredAttack", "Discovered attack"),
        ],
      },
      {
        id: "c-defense",
        tags: ["allowed-mate", "allowed-fork"],
        text: "Defend: find the move that stops the opponent's threat instead of ignoring it.",
        resources: [puzzle("defensiveMove", "Defensive move")],
      },
      {
        id: "c-convert",
        tags: ["threw-advantage"],
        text: "When ahead in material, trade pieces (not pawns) and keep it simple.",
      },
      {
        id: "c-structures",
        text: "Understand pawn weaknesses: isolated, doubled and backward pawns, and what they mean for your pieces.",
      },
      {
        id: "c-rookend",
        tags: ["endgame"],
        text: "Basic rook endgames: rooks behind passed pawns, cut off the enemy king, Lucena and Philidor ideas.",
        resources: [puzzle("rookEndgame", "Rook endgame"), PRACTICE],
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 1.7,
        label: "1.7 or fewer blunders per game",
      },
      {
        metric: "mistakesPerGame",
        op: "<=",
        value: 1.9,
        label: "Fewer than 2 mistakes per game",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 79,
        label: "Average accuracy of 79% or more",
      },
    ],
  },
  {
    id: "strategy",
    from: 1400,
    to: 1700,
    title: "Have a plan",
    focus: "Strategic plans, piece activity and endgame technique",
    why: "Tactics alone stop working once opponents rarely blunder. You need to know what to do in quiet positions.",
    skills: [
      {
        id: "s-plan",
        text: "In every middlegame, name a plan: a pawn break, a weak square to occupy, or a bad piece to improve.",
      },
      {
        id: "s-pieces",
        text: "Outposts, open files, good vs bad bishops, and when to trade which piece.",
      },
      {
        id: "s-quiet",
        tags: ["missed-quiet"],
        text: "Find strong quiet moves, not just captures and checks.",
        resources: [
          puzzle("quietMove", "Quiet move"),
          puzzle("intermezzo", "Intermezzo"),
        ],
      },
      {
        id: "s-endgames",
        tags: ["endgame"],
        text: "Minor-piece endgames and more rook endgames; know which endgames are draws.",
        resources: [puzzle("endgame", "Endgame")],
      },
      {
        id: "s-masters",
        text: "Study annotated master games in your openings to learn their typical plans.",
        resources: [
          { label: "Lichess Studies", url: "https://lichess.org/study" },
        ],
      },
      {
        id: "s-clock",
        text: "Time management: spend your time on critical moments, not on obvious moves.",
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 1.6,
        label: "1.6 or fewer blunders per game",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 80,
        label: "Average accuracy of 80% or more",
      },
    ],
  },
  {
    id: "mastery",
    from: 1700,
    to: 2000,
    title: "Play clean chess",
    focus: "Prophylaxis, deep calculation and a reliable repertoire",
    why: "Near 2000, games are lost by small inaccuracies that pile up. Consistency is the skill.",
    skills: [
      {
        id: "m-prophylaxis",
        tags: ["allowed-fork", "allowed-mate"],
        text: "Before each move, ask what your opponent wants to do and whether you should stop it first.",
      },
      {
        id: "m-calc",
        tags: ["missed-quiet", "threw-advantage"],
        text: "Calculate longer, non-forcing lines and check your final position with a 'blunder check'.",
        resources: [
          puzzle("sacrifice", "Sacrifice"),
          puzzle("deflection", "Deflection"),
        ],
      },
      {
        id: "m-repertoire",
        text: "Deepen your repertoire with model games and your own engine-checked deviations.",
      },
      {
        id: "m-selfanalysis",
        text: "Analyze your games yourself first, then compare with the engine here to find blind spots.",
      },
      {
        id: "m-long",
        text: "Play some longer time controls (15+10 or slower) to build calculation discipline.",
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 1.2,
        label: "1.2 or fewer blunders per game",
      },
      {
        metric: "mistakesPerGame",
        op: "<=",
        value: 1.6,
        label: "1.6 or fewer mistakes per game",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 83,
        label: "Average accuracy of 83% or more",
      },
    ],
  },
  {
    id: "expert",
    from: 2000,
    to: 2200,
    title: "Expert level",
    focus: "Deep calculation, endgame technique and real preparation",
    why: "Past 2000, opponents rarely give anything away. Games are decided by who calculates further, converts small edges in the endgame and knows their openings deeper.",
    skills: [
      {
        id: "e-calc",
        tags: ["missed-quiet", "missed-material"],
        text: "Calculate long, branching lines to the end before you move, then check them against the engine here.",
        resources: [
          puzzle("veryLong", "Very long puzzles"),
          puzzle("quietMove", "Quiet move"),
        ],
      },
      {
        id: "e-defence",
        tags: ["allowed-mate", "allowed-fork"],
        text: "Defend worse positions stubbornly: find the moves that make your opponent's win as hard as possible.",
        resources: [puzzle("defensiveMove", "Defensive move")],
      },
      {
        id: "e-endgames",
        tags: ["threw-advantage"],
        text: "Theoretical endgames: Lucena and Philidor, opposite-colored bishops, and converting an extra pawn.",
        resources: [puzzle("rookEndgame", "Rook endgame"), PRACTICE],
      },
      {
        id: "e-prep",
        text: "Prepare your repertoire in depth: know the plans and typical middlegames, not just the first moves.",
        resources: [
          { label: "Lichess Studies", url: "https://lichess.org/study" },
        ],
      },
      {
        id: "e-convert",
        tags: ["threw-advantage"],
        text: "Turn small advantages into wins: improve your worst piece, trade when ahead, avoid giving counterplay.",
      },
      {
        id: "e-classical",
        text: "Play longer games (30 minutes or more), ideally over the board, and analyze each one yourself before the engine.",
      },
    ],
    targets: [
      {
        metric: "blundersPerGame",
        op: "<=",
        value: 1,
        label: "1 blunder per game or fewer",
      },
      {
        metric: "mistakesPerGame",
        op: "<=",
        value: 1.3,
        label: "1.3 or fewer mistakes per game",
      },
      {
        metric: "missedChancesPerGame",
        op: "<=",
        value: 0.5,
        label: "Miss at most one chance every other game",
      },
      {
        metric: "accuracy",
        op: ">=",
        value: 86,
        label: "Average accuracy of 86% or more",
      },
    ],
  },
];

export const stageForRating = (rating: number): RoadmapStage =>
  ROADMAP.find((s) => rating < s.to) ?? ROADMAP[ROADMAP.length - 1];
