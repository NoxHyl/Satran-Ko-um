import { Chess } from 'chess.js';
import type {
  AnalyzedGame,
  AnalyzedMove,
  AnalysisProgress,
  DepthPreset,
  EvalScore,
  GamePhase,
  MistakeArchetype,
  MoveCategory,
  PieceColor,
  PlayerPerspective,
  SideStats,
} from '../types/chess';
import { buildOpeningAnalysis, detectOpening } from './openings';
import type { ParsedGame } from './pgn';
import { convertUciLineToSan } from './pgn';
import { stockfishEngine, type PositionEvaluation } from '../services/stockfishEngine';

export const DEPTH_BY_PRESET: Record<DepthPreset, number> = {
  fast: 10,
  balanced: 12,
  deep: 15,
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Converts an EvalScore (from White's perspective) into a bounded centipawn value
 * suitable for graphs, delta math, and win-probability calculations.
 */
export function scoreToEffectiveCp(score: EvalScore): number {
  if (score.mate !== null && score.mate !== undefined) {
    if (score.mate > 0) {
      return Math.max(900, 1200 - Math.abs(score.mate) * 15);
    }
    if (score.mate < 0) {
      return -Math.max(900, 1200 - Math.abs(score.mate) * 15);
    }
    return 0;
  }
  return Math.max(-1200, Math.min(1200, score.cp ?? 0));
}

/**
 * Standard Lichess-style logistic winning probability (0..100) from White's perspective.
 */
export function winProbWhite(score: EvalScore): number {
  const cp = scoreToEffectiveCp(score);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/**
 * Formats an EvalScore strictly from White's perspective:
 * e.g., "+1.45", "-0.80", "0.00", "+M3", "-M2".
 */
export function formatEvalScore(score: EvalScore): string {
  if (score.mate !== null && score.mate !== undefined) {
    if (score.mate === 0) return '0-0';
    return score.mate > 0 ? `+M${score.mate}` : `-M${Math.abs(score.mate)}`;
  }
  const cp = score.cp ?? 0;
  if (Math.abs(cp) < 5) return '0.00';
  const pawns = cp / 100;
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

export function formatDeltaCp(deltaWhiteCp: number): string {
  if (Math.abs(deltaWhiteCp) < 5) return '0.00';
  const pawns = deltaWhiteCp / 100;
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

export function computeMaterialBalance(fen: string): number {
  const c = new Chess(fen);
  let white = 0;
  let black = 0;
  for (const row of c.board()) {
    for (const sq of row) {
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] ?? 0;
      if (sq.color === 'w') white += val;
      else black += val;
    }
  }
  return white - black;
}

export function detectGamePhase(fen: string, ply: number): GamePhase {
  const c = new Chess(fen);
  let nonPawnMaterial = 0;
  for (const row of c.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'p' || sq.type === 'k') continue;
      nonPawnMaterial += PIECE_VALUES[sq.type] ?? 0;
    }
  }
  if (nonPawnMaterial <= 24 || (ply >= 60 && nonPawnMaterial <= 28)) {
    return 'endgame';
  }
  if (ply <= 20 && nonPawnMaterial >= 52) {
    return 'opening';
  }
  return 'middlegame';
}

function emptyCounts(): Record<MoveCategory, number> {
  return {
    brilliant: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    missed_win: 0,
  };
}

function computeMoveAccuracy(winProbLoss: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * Math.max(0, winProbLoss)) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function classifyMove(params: {
  playedUci: string;
  bestMoveUci: string;
  isTheory: boolean;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  color: PieceColor;
  winProbLoss: number;
  materialBefore: number;
  materialAfter: number;
  captured?: string;
  isCheckmate: boolean;
}): MoveCategory {
  if (params.isTheory) return 'book';
  if (params.isCheckmate) return 'best';

  const sideSign = params.color === 'w' ? 1 : -1;
  const beforeForSide = scoreToEffectiveCp(params.evalBefore) * sideSign;
  const afterForSide = scoreToEffectiveCp(params.evalAfter) * sideSign;
  const mateBeforeForSide =
    params.evalBefore.mate !== null ? params.evalBefore.mate * sideSign : null;
  const mateAfterForSide =
    params.evalAfter.mate !== null ? params.evalAfter.mate * sideSign : null;

  const isExactBest =
    params.playedUci.toLowerCase() === params.bestMoveUci.toLowerCase() ||
    params.winProbLoss <= 0.8;

  // Missed mate or throwing away a completely winning position into equal/losing
  if (
    !isExactBest &&
    ((mateBeforeForSide !== null && mateBeforeForSide > 0 && (mateAfterForSide === null || mateAfterForSide <= 0) && afterForSide < 350) ||
      (beforeForSide >= 280 && afterForSide <= 90 && params.winProbLoss >= 14))
  ) {
    return 'missed_win';
  }

  // Allowing forced mate when previously safe
  if (
    mateAfterForSide !== null &&
    mateAfterForSide < 0 &&
    (mateBeforeForSide === null || mateBeforeForSide > 0)
  ) {
    return 'blunder';
  }

  // Brilliant: best move that involves a real material sacrifice and achieves a strong position
  const matDeltaForSide = (params.materialAfter - params.materialBefore) * sideSign;
  if (
    isExactBest &&
    matDeltaForSide <= -1 &&
    afterForSide >= 120 &&
    !params.captured
  ) {
    return 'brilliant';
  }

  if (isExactBest) return 'best';
  if (params.winProbLoss <= 4.5) return 'good';
  if (params.winProbLoss <= 10.5) return 'inaccuracy';
  if (params.winProbLoss <= 20.5) return 'mistake';
  return 'blunder';
}

function detectMistakeArchetype(params: {
  category: MoveCategory;
  phase: GamePhase;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  color: PieceColor;
  piece: string;
  cpLoss: number;
  isLeftTheory: boolean;
  materialAfter: number;
  materialBefore: number;
  bestMoveSan: string;
  fenAfter: string;
}): MistakeArchetype | undefined {
  if (
    params.category !== 'inaccuracy' &&
    params.category !== 'mistake' &&
    params.category !== 'blunder' &&
    params.category !== 'missed_win'
  ) {
    return undefined;
  }

  const sideSign = params.color === 'w' ? 1 : -1;
  const mateBeforeForSide =
    params.evalBefore.mate !== null ? params.evalBefore.mate * sideSign : null;
  const mateAfterForSide =
    params.evalAfter.mate !== null ? params.evalAfter.mate * sideSign : null;

  if (mateBeforeForSide !== null && mateBeforeForSide > 0 && (mateAfterForSide === null || mateAfterForSide <= 0)) {
    return 'missed_mate';
  }

  if (mateAfterForSide !== null && mateAfterForSide < 0) {
    return 'king_safety';
  }

  if (params.category === 'missed_win') {
    return 'missed_tactic';
  }

  if (params.piece === 'k' && params.phase !== 'endgame' && params.cpLoss >= 120) {
    return 'king_safety';
  }

  // Check if opponent has a sharp capture on next move or huge material swing
  if (params.cpLoss >= 250) {
    const chessAfter = new Chess(params.fenAfter);
    const opponentMoves = chessAfter.moves({ verbose: true });
    const hasHighCapture = opponentMoves.some(
      (m) => m.captured && (PIECE_VALUES[m.captured] ?? 0) >= 3
    );
    if (hasHighCapture) return 'hanging_piece';
    return 'missed_tactic';
  }

  if (params.phase === 'opening' && (params.isLeftTheory || params.cpLoss >= 120)) {
    return 'opening_drift';
  }

  if (params.phase === 'endgame') {
    return 'endgame_slip';
  }

  if (params.bestMoveSan.includes('x') && params.cpLoss >= 160) {
    return 'missed_tactic';
  }

  return 'positional_error';
}

/**
 * Deterministic positional metrics from the actual game trajectory (not invented AI scores).
 */
function computePositionalHeuristics(parsed: ParsedGame, color: PieceColor): {
  kingSafetyScore: number;
  developmentScore: number;
  centerControlScore: number;
} {
  const samplePly = Math.min(parsed.moves.length, 20);
  const devChess = new Chess(
    samplePly > 0 ? parsed.moves[samplePly - 1].fenAfter : parsed.initialFen
  );

  // Development: check how many minor pieces left starting squares by move 10
  const homeSquares =
    color === 'w' ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8'];
  let developedCount = 0;
  for (const sq of homeSquares) {
    const piece = devChess.get(sq as 'b1');
    if (!piece || piece.color !== color) {
      developedCount++;
    }
  }
  const developmentScore = Math.round((developedCount / 4) * 100);

  // King safety: castling + king pawn shield check
  const hasCastled = parsed.moves.some(
    (m) => m.color === color && (m.san.startsWith('O-O') || m.san.startsWith('0-0'))
  );
  const kingMovesEarly = parsed.moves.filter(
    (m) =>
      m.color === color &&
      m.piece === 'k' &&
      !m.san.startsWith('O-O') &&
      m.moveNumber <= 12
  ).length;
  let kingSafetyScore = hasCastled ? 86 : 54;
  kingSafetyScore -= Math.min(35, kingMovesEarly * 18);
  // Check pawn shield around castled king if available
  const midPly = Math.min(parsed.moves.length, 26);
  if (midPly > 0) {
    const midChess = new Chess(parsed.moves[midPly - 1].fenAfter);
    const shieldSquares = color === 'w' ? ['f2', 'g2', 'h2'] : ['f7', 'g7', 'h7'];
    let missingShield = 0;
    for (const s of shieldSquares) {
      const p = midChess.get(s as 'f2');
      if (!p || p.type !== 'p' || p.color !== color) missingShield++;
    }
    if (hasCastled) kingSafetyScore -= missingShield * 7;
  }
  kingSafetyScore = Math.max(20, Math.min(100, kingSafetyScore));

  // Center control: occupation & legal attacks on d4, e4, d5, e5 across opening/early middlegame
  const centerSquares = ['d4', 'e4', 'd5', 'e5'] as const;
  let controlPoints = 0;
  let snapshots = 0;
  const checkPlies = [6, 10, 14, 18, 22].filter((p) => p <= parsed.moves.length);
  for (const p of checkPlies) {
    const c = new Chess(parsed.moves[p - 1].fenAfter);
    snapshots++;
    for (const sq of centerSquares) {
      const occ = c.get(sq);
      if (occ && occ.color === color) {
        controlPoints += occ.type === 'p' ? 2 : 1.5;
      }
    }
  }
  const maxPoints = Math.max(1, snapshots * 5);
  const centerControlScore = Math.max(
    18,
    Math.min(100, Math.round((controlPoints / maxPoints) * 100))
  );

  return { kingSafetyScore, developmentScore, centerControlScore };
}

function aggregateSideStats(
  moves: AnalyzedMove[],
  parsed: ParsedGame,
  color: PieceColor
): SideStats {
  const sideMoves = moves.filter((m) => m.color === color);
  const counts = emptyCounts();
  let accuracySum = 0;
  let cpLossSum = 0;
  let materialLost = 0;
  let missedMates = 0;
  let missedTactics = 0;

  const phaseAcc: Record<GamePhase, number[]> = {
    opening: [],
    middlegame: [],
    endgame: [],
  };

  for (const m of sideMoves) {
    counts[m.category]++;
    accuracySum += m.accuracy;
    cpLossSum += Math.min(m.cpLoss, 600);
    phaseAcc[m.phase].push(m.accuracy);

    if (m.mistakeArchetype === 'missed_mate') missedMates++;
    if (m.mistakeArchetype === 'missed_tactic' || m.category === 'missed_win') missedTactics++;

    const sign = color === 'w' ? 1 : -1;
    const prevMat =
      m.ply === 1
        ? computeMaterialBalance(parsed.initialFen)
        : moves[m.ply - 2]?.materialAfter ?? 0;
    const deltaMat = (m.materialAfter - prevMat) * sign;
    if (deltaMat < 0 && m.cpLoss >= 140) {
      materialLost += Math.abs(deltaMat);
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;

  const heuristics = computePositionalHeuristics(parsed, color);

  return {
    accuracy: sideMoves.length > 0 ? Math.round((accuracySum / sideMoves.length) * 10) / 10 : 100,
    acpl: sideMoves.length > 0 ? Math.round(cpLossSum / sideMoves.length) : 0,
    openingAccuracy: avg(phaseAcc.opening),
    middlegameAccuracy: avg(phaseAcc.middlegame),
    endgameAccuracy: avg(phaseAcc.endgame),
    counts,
    materialLost: Math.round(materialLost),
    missedMates,
    missedTactics,
    ...heuristics,
  };
}

/**
 * Runs REAL Stockfish WebAssembly analysis over every position in the game.
 * Never fabricates or estimates engine evaluations.
 */
export async function analyzeGameWithStockfish(
  parsed: ParsedGame,
  options: {
    depthPreset: DepthPreset;
    userSide: PlayerPerspective;
    onProgress?: (progress: AnalysisProgress) => void;
    signal?: { cancelled: boolean };
  }
): Promise<AnalyzedGame> {
  const depth = DEPTH_BY_PRESET[options.depthPreset];
  const totalMoves = parsed.moves.length;

  options.onProgress?.({
    stage: 'engine',
    currentPly: 0,
    totalPlies: totalMoves,
    depth,
    message: 'Stockfish 19 WebAssembly motoru hazırlanıyor...',
    percent: 2,
  });

  await stockfishEngine.newGame();

  // Build list of unique FENs to evaluate: initial + after every move
  const fens = [parsed.initialFen, ...parsed.moves.map((m) => m.fenAfter)];
  const evalResults: PositionEvaluation[] = [];

  for (let i = 0; i < fens.length; i++) {
    if (options.signal?.cancelled) {
      throw new Error('ANALIZ_IPTAL');
    }

    const fen = fens[i];
    const chess = new Chess(fen);

    if (chess.isGameOver()) {
      const score: EvalScore = chess.isCheckmate()
        ? { cp: null, mate: chess.turn() === 'w' ? -0 : 0 }
        : { cp: 0, mate: null };
      if (chess.isCheckmate()) {
        // The side to move has just been checkmated
        score.mate = chess.turn() === 'w' ? -1 : 1;
      }
      evalResults.push({
        fen,
        depth,
        bestMoveUci: '',
        score,
        lines: [],
      });
      continue;
    }

    const label =
      i === 0
        ? 'Başlangıç pozisyonu inceleniyor...'
        : `${Math.ceil(i / 2)}. hamle (${parsed.moves[i - 1].san}) Stockfish ile analiz ediliyor...`;

    options.onProgress?.({
      stage: 'analyzing',
      currentPly: i,
      totalPlies: totalMoves,
      depth,
      message: label,
      percent: Math.round(5 + (i / fens.length) * 90),
    });

    const evalRes = await stockfishEngine.evaluatePosition(fen, {
      depth,
      multipv: 3,
    });
    evalResults.push(evalRes);

    // Yield to browser UI thread so large games never freeze the interface
    await new Promise((r) => window.setTimeout(r, 0));
  }

  // Detect opening from full SAN sequence
  const sanMoves = parsed.moves.map((m) => m.san);
  const openingDetected = detectOpening(sanMoves);

  const analyzedMoves: AnalyzedMove[] = [];
  const openingMistakes: Array<{
    ply: number;
    moveNumber: number;
    color: PieceColor;
    san: string;
    bestSan: string;
    category: MoveCategory;
  }> = [];

  for (let i = 0; i < parsed.moves.length; i++) {
    const move = parsed.moves[i];
    const beforeEval = evalResults[i];
    const afterEval = evalResults[i + 1];

    const isCheckmate = new Chess(move.fenAfter).isCheckmate();
    const evalBefore: EvalScore = beforeEval.score;
    const evalAfter: EvalScore = isCheckmate
      ? { cp: null, mate: move.color === 'w' ? 1 : -1 }
      : afterEval.score;

    const beforeWhiteCp = scoreToEffectiveCp(evalBefore);
    const afterWhiteCp = scoreToEffectiveCp(evalAfter);
    const deltaWhiteCp = Math.round(afterWhiteCp - beforeWhiteCp);

    const sideSign = move.color === 'w' ? 1 : -1;
    const cpLoss = Math.max(0, Math.round((beforeWhiteCp - afterWhiteCp) * sideSign));

    const wpBefore = move.color === 'w' ? winProbWhite(evalBefore) : 100 - winProbWhite(evalBefore);
    const wpAfter = move.color === 'w' ? winProbWhite(evalAfter) : 100 - winProbWhite(evalAfter);
    const winProbLoss = Math.max(0, wpBefore - wpAfter);

    const bestMoveUci = beforeEval.bestMoveUci || move.uci;
    const bestSanArr = convertUciLineToSan(move.fenBefore, [bestMoveUci], 1);
    const bestMoveSan = bestSanArr[0] || move.san;

    const materialBefore = computeMaterialBalance(move.fenBefore);
    const materialAfter = computeMaterialBalance(move.fenAfter);
    const phase = detectGamePhase(move.fenBefore, move.ply);

    const isTheory = move.ply <= openingDetected.lastTheoryPly;
    const isLeftTheory = openingDetected.lastTheoryPly > 0 && move.ply === openingDetected.lastTheoryPly + 1;

    const category = classifyMove({
      playedUci: move.uci,
      bestMoveUci,
      isTheory,
      evalBefore,
      evalAfter,
      color: move.color,
      winProbLoss,
      materialBefore,
      materialAfter,
      captured: move.captured,
      isCheckmate,
    });

    const accuracy = category === 'book' ? 100 : Math.round(computeMoveAccuracy(winProbLoss) * 10) / 10;

    const mistakeArchetype = detectMistakeArchetype({
      category,
      phase,
      evalBefore,
      evalAfter,
      color: move.color,
      piece: move.piece,
      cpLoss,
      isLeftTheory,
      materialAfter,
      materialBefore,
      bestMoveSan,
      fenAfter: move.fenAfter,
    });

    const isReplayCandidate =
      (category === 'mistake' || category === 'blunder' || category === 'missed_win') &&
      (options.userSide === 'both' ||
        (options.userSide === 'white' && move.color === 'w') ||
        (options.userSide === 'black' && move.color === 'b'));

    if (
      move.ply <= Math.max(16, openingDetected.lastTheoryPly + 4) &&
      (category === 'inaccuracy' || category === 'mistake' || category === 'blunder')
    ) {
      openingMistakes.push({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        bestSan: bestMoveSan,
        category,
      });
    }

    analyzedMoves.push({
      ply: move.ply,
      moveNumber: move.moveNumber,
      color: move.color,
      san: move.san,
      uci: move.uci,
      from: move.from,
      to: move.to,
      piece: move.piece,
      captured: move.captured,
      promotion: move.promotion,
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      phase,
      evalBefore,
      evalAfter,
      deltaWhiteCp,
      cpLoss,
      winProbLoss: Math.round(winProbLoss * 10) / 10,
      accuracy,
      bestMoveUci,
      bestMoveSan,
      topLines: beforeEval.lines,
      category,
      isTheory,
      isLeftTheory,
      openingName: isTheory ? `${openingDetected.name} (${openingDetected.variant})` : undefined,
      mistakeArchetype,
      materialAfter,
      isReplayCandidate,
    });
  }

  const opening = buildOpeningAnalysis(sanMoves, openingMistakes);
  const whiteStats = aggregateSideStats(analyzedMoves, parsed, 'w');
  const blackStats = aggregateSideStats(analyzedMoves, parsed, 'b');

  // Identify biggest mistake (for user's side if specified, else overall)
  const relevantMoves =
    options.userSide === 'white'
      ? analyzedMoves.filter((m) => m.color === 'w')
      : options.userSide === 'black'
      ? analyzedMoves.filter((m) => m.color === 'b')
      : analyzedMoves;

  const sortedByLoss = [...relevantMoves]
    .filter((m) => m.category !== 'book')
    .sort((a, b) => b.winProbLoss - a.winProbLoss || b.cpLoss - a.cpLoss);

  const biggestMistake = sortedByLoss[0] && sortedByLoss[0].winProbLoss >= 5 ? sortedByLoss[0] : null;

  const bestMovePlies = analyzedMoves
    .filter((m) => m.category === 'brilliant' || (m.category === 'best' && m.cpLoss === 0))
    .slice(0, 5)
    .map((m) => m.ply);

  const worstMovePlies = [...analyzedMoves]
    .filter((m) => m.category === 'blunder' || m.category === 'mistake' || m.category === 'missed_win')
    .sort((a, b) => b.winProbLoss - a.winProbLoss)
    .slice(0, 5)
    .map((m) => m.ply);

  const mistakeCount = analyzedMoves.filter((m) => m.category === 'mistake').length;
  const blunderCount = analyzedMoves.filter(
    (m) => m.category === 'blunder' || m.category === 'missed_win'
  ).length;

  options.onProgress?.({
    stage: 'done',
    currentPly: totalMoves,
    totalPlies: totalMoves,
    depth,
    message: 'Analiz tamamlandı!',
    percent: 100,
  });

  return {
    id: `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    white: parsed.white,
    black: parsed.black,
    whiteElo: parsed.whiteElo,
    blackElo: parsed.blackElo,
    event: parsed.event,
    date: parsed.date || new Date().toISOString().slice(0, 10),
    result: parsed.result,
    pgn: parsed.pgn,
    initialFen: parsed.initialFen,
    userSide: options.userSide,
    depth,
    opening,
    moves: analyzedMoves,
    whiteStats,
    blackStats,
    biggestMistakePly: biggestMistake ? biggestMistake.ply : null,
    bestMovePlies,
    worstMovePlies,
    mistakeCount,
    blunderCount,
  };
}
