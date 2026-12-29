export type PieceColor = 'w' | 'b';

export type MoveCategory =
  | 'brilliant'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'missed_win';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export type MistakeArchetype =
  | 'hanging_piece'
  | 'missed_tactic'
  | 'missed_mate'
  | 'opening_drift'
  | 'king_safety'
  | 'endgame_slip'
  | 'positional_error';

export type DepthPreset = 'fast' | 'balanced' | 'deep';

export type PlayerPerspective = 'white' | 'black' | 'both';

export interface EvalScore {
  /** Evaluation in centipawns from White's perspective. Undefined only if forced mate. */
  cp: number | null;
  /** Mate in N moves from White's perspective (positive = White mates, negative = Black mates). */
  mate: number | null;
}

export interface EngineLine {
  multipv: number;
  score: EvalScore;
  depth: number;
  pvUci: string[];
  pvSan: string[];
}

export interface AnalyzedMove {
  ply: number; // 1-indexed half-move number
  moveNumber: number; // 1-indexed full move number
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  phase: GamePhase;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  /** Change in centipawns from White's perspective (after - before). */
  deltaWhiteCp: number;
  /** Loss in centipawns from the moving player's perspective (>= 0). */
  cpLoss: number;
  /** Win probability drop from the moving player's perspective (0..100). */
  winProbLoss: number;
  /** Move accuracy (0..100). */
  accuracy: number;
  bestMoveUci: string;
  bestMoveSan: string;
  /** Top alternative lines from the position before the move. */
  topLines: EngineLine[];
  category: MoveCategory;
  isTheory: boolean;
  isLeftTheory: boolean;
  openingName?: string;
  mistakeArchetype?: MistakeArchetype;
  /** Material balance (White - Black) in pawns after the move. */
  materialAfter: number;
  /** Cached AI coach explanation in Turkish (generated on request or automatically for key moves). */
  aiExplanation?: string;
  /** Whether the user is allowed to practice this move in mistake replay. */
  isReplayCandidate: boolean;
}

export interface OpeningAnalysis {
  eco: string;
  name: string;
  variant: string;
  lastTheoryPly: number;
  deviationPly: number | null;
  deviationSan: string | null;
  theoryAlternatives: string[];
  openingMistakes: Array<{
    ply: number;
    moveNumber: number;
    color: PieceColor;
    san: string;
    bestSan: string;
    category: MoveCategory;
  }>;
}

export interface SideStats {
  accuracy: number;
  acpl: number;
  openingAccuracy: number | null;
  middlegameAccuracy: number | null;
  endgameAccuracy: number | null;
  counts: Record<MoveCategory, number>;
  materialLost: number;
  missedMates: number;
  missedTactics: number;
  kingSafetyScore: number; // 0..100 deterministic heuristic from board state
  developmentScore: number; // 0..100 deterministic heuristic from board state
  centerControlScore: number; // 0..100 deterministic heuristic from board state
}

export interface GameReportAI {
  generalSummary: string;
  openingAssessment: string;
  middlegameAssessment: string;
  endgameAssessment: string;
  biggestMistakeExplanation: string;
  threeLessons: [string, string, string];
  kingSafetyNote: string;
  developmentNote: string;
  centerControlNote: string;
  personalizedAdvice?: string;
  generatedAt: string;
}

export interface AnalyzedGame {
  id: string;
  createdAt: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  event?: string;
  date?: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  pgn: string;
  initialFen: string;
  isFenAnalysis?: boolean;
  userSide: PlayerPerspective;
  depth: number;
  opening: OpeningAnalysis;
  moves: AnalyzedMove[];
  whiteStats: SideStats;
  blackStats: SideStats;
  biggestMistakePly: number | null;
  bestMovePlies: number[];
  worstMovePlies: number[];
  mistakeCount: number;
  blunderCount: number;
  aiReport?: GameReportAI;
}

export interface MistakePracticeRecord {
  key: string; // `${gameId}:${ply}`
  gameId: string;
  ply: number;
  attempts: number;
  solved: boolean;
  lastPracticedAt: string;
  archetype?: MistakeArchetype;
}

export interface AnalysisProgress {
  stage: 'preparing' | 'engine' | 'analyzing' | 'saving' | 'done' | 'error';
  currentPly: number;
  totalPlies: number;
  depth: number;
  message: string;
  percent: number;
}

export type AppView = 'home' | 'analysis' | 'replay' | 'progress' | 'history';

export const CATEGORY_META: Record<
  MoveCategory,
  {
    label: string;
    short: string;
    symbol: string;
    color: string;
    bg: string;
    border: string;
  }
> = {
  brilliant: {
    label: 'Parlak hamle',
    short: 'Parlak',
    symbol: '!!',
    color: '#26C2A3',
    bg: 'rgba(38, 194, 163, 0.14)',
    border: 'rgba(38, 194, 163, 0.35)',
  },
  best: {
    label: 'En iyi hamle',
    short: 'En iyi',
    symbol: '★',
    color: '#81B64C',
    bg: 'rgba(129, 182, 76, 0.14)',
    border: 'rgba(129, 182, 76, 0.35)',
  },
  good: {
    label: 'İyi hamle',
    short: 'İyi',
    symbol: '✓',
    color: '#95BB4A',
    bg: 'rgba(149, 187, 74, 0.11)',
    border: 'rgba(149, 187, 74, 0.28)',
  },
  book: {
    label: 'Teorik hamle',
    short: 'Teori',
    symbol: '📖',
    color: '#C7A27C',
    bg: 'rgba(199, 162, 124, 0.13)',
    border: 'rgba(199, 162, 124, 0.32)',
  },
  inaccuracy: {
    label: 'Doğru olmayan hamle',
    short: 'Kusur',
    symbol: '?!',
    color: '#F0C15C',
    bg: 'rgba(240, 193, 92, 0.13)',
    border: 'rgba(240, 193, 92, 0.34)',
  },
  mistake: {
    label: 'Hata',
    short: 'Hata',
    symbol: '?',
    color: '#E6912C',
    bg: 'rgba(230, 145, 44, 0.15)',
    border: 'rgba(230, 145, 44, 0.38)',
  },
  blunder: {
    label: 'Büyük hata',
    short: 'Büyük hata',
    symbol: '??',
    color: '#E05252',
    bg: 'rgba(224, 82, 82, 0.16)',
    border: 'rgba(224, 82, 82, 0.42)',
  },
  missed_win: {
    label: 'Kaçırılan kazanma fırsatı',
    short: 'Kaçan fırsat',
    symbol: '∅',
    color: '#D96B43',
    bg: 'rgba(217, 107, 67, 0.15)',
    border: 'rgba(217, 107, 67, 0.40)',
  },
};

export const ARCHETYPE_LABELS: Record<MistakeArchetype, string> = {
  hanging_piece: 'Taş korumasız bırakıldı',
  missed_tactic: 'Taktik fırsat kaçırıldı',
  missed_mate: 'Mat fırsatı kaçırıldı',
  opening_drift: 'Açılışta teori dışı kayıp',
  king_safety: 'Şah güvenliği riski',
  endgame_slip: 'Oyun sonu hassasiyet kaybı',
  positional_error: 'Konumsal hata',
};

export const PHASE_LABELS: Record<GamePhase, string> = {
  opening: 'Açılış',
  middlegame: 'Orta oyun',
  endgame: 'Oyun sonu',
};
