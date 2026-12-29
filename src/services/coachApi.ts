import type { AnalyzedGame, AnalyzedMove, GameReportAI } from '../types/chess';
import { ARCHETYPE_LABELS, CATEGORY_META, PHASE_LABELS } from '../types/chess';
import { formatDeltaCp, formatEvalScore } from '../chess/analysis';

export async function requestMoveExplanation(
  move: AnalyzedMove,
  openingName?: string
): Promise<string> {
  const res = await fetch('/api/coach/explain-move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      playedSan: move.san,
      bestSan: move.bestMoveSan,
      categoryLabel: CATEGORY_META[move.category].label,
      color: move.color,
      moveNumber: move.moveNumber,
      phaseLabel: PHASE_LABELS[move.phase],
      evalBeforeText: formatEvalScore(move.evalBefore),
      evalAfterText: formatEvalScore(move.evalAfter),
      deltaWhiteText: formatDeltaCp(move.deltaWhiteCp),
      fenBefore: move.fenBefore,
      fenAfter: move.fenAfter,
      openingName: openingName || move.openingName,
      bestLineSan: move.topLines[0]?.pvSan || [],
      altLines: move.topLines.slice(0, 3).map((l) => ({
        scoreText: formatEvalScore(l.score),
        pvSan: l.pvSan,
      })),
      mistakeArchetypeLabel: move.mistakeArchetype
        ? ARCHETYPE_LABELS[move.mistakeArchetype]
        : '',
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { explanation?: string; error?: string };
  if (!res.ok || !data.explanation) {
    throw new Error(data.error || 'Yapay zekâ açıklaması alınamadı.');
  }
  return data.explanation;
}

export async function requestRetryExplanation(params: {
  fen: string;
  userMoveSan: string;
  bestMoveSan: string;
  userEvalText: string;
  bestEvalText: string;
  originalBlunderSan: string;
  color: 'w' | 'b';
  bestLineSan: string[];
}): Promise<string> {
  const res = await fetch('/api/coach/explain-retry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as { explanation?: string; error?: string };
  if (!res.ok || !data.explanation) {
    throw new Error(data.error || 'Geri bildirim alınamadı.');
  }
  return data.explanation;
}

export async function requestGameReport(
  game: AnalyzedGame,
  recurringPatterns: Array<{ label: string; count: number }>
): Promise<GameReportAI> {
  const biggestMove = game.biggestMistakePly
    ? game.moves.find((m) => m.ply === game.biggestMistakePly)
    : undefined;

  const keyWorst = game.worstMovePlies
    .map((ply) => game.moves.find((m) => m.ply === ply))
    .filter((m): m is AnalyzedMove => Boolean(m))
    .map((m) => ({
      move: `${m.moveNumber}.${m.color === 'b' ? '..' : ''}${m.san}`,
      bestMove: m.bestMoveSan,
      category: CATEGORY_META[m.category].label,
      phase: PHASE_LABELS[m.phase],
      evalBefore: formatEvalScore(m.evalBefore),
      evalAfter: formatEvalScore(m.evalAfter),
      archetype: m.mistakeArchetype ? ARCHETYPE_LABELS[m.mistakeArchetype] : '',
    }));

  const keyBest = game.bestMovePlies
    .map((ply) => game.moves.find((m) => m.ply === ply))
    .filter((m): m is AnalyzedMove => Boolean(m))
    .map((m) => ({
      move: `${m.moveNumber}.${m.color === 'b' ? '..' : ''}${m.san}`,
      category: CATEGORY_META[m.category].label,
      phase: PHASE_LABELS[m.phase],
      evalAfter: formatEvalScore(m.evalAfter),
    }));

  const gameSummary = {
    white: game.white,
    black: game.black,
    result: game.result,
    userSide: game.userSide,
    totalMoves: Math.ceil(game.moves.length / 2),
    engineDepth: game.depth,
    opening: {
      eco: game.opening.eco,
      name: game.opening.name,
      variant: game.opening.variant,
      deviationPly: game.opening.deviationPly,
      deviationSan: game.opening.deviationSan,
      alternatives: game.opening.theoryAlternatives,
      openingMistakes: game.opening.openingMistakes,
    },
    whiteStats: game.whiteStats,
    blackStats: game.blackStats,
    biggestMistake: biggestMove
      ? {
          move: `${biggestMove.moveNumber}.${biggestMove.color === 'b' ? '..' : ''}${biggestMove.san}`,
          color: biggestMove.color === 'w' ? 'Beyaz' : 'Siyah',
          bestMove: biggestMove.bestMoveSan,
          bestLine: biggestMove.topLines[0]?.pvSan.slice(0, 5) || [],
          evalBefore: formatEvalScore(biggestMove.evalBefore),
          evalAfter: formatEvalScore(biggestMove.evalAfter),
          phase: PHASE_LABELS[biggestMove.phase],
          archetype: biggestMove.mistakeArchetype
            ? ARCHETYPE_LABELS[biggestMove.mistakeArchetype]
            : '',
        }
      : null,
    worstMoves: keyWorst,
    bestMoves: keyBest,
  };

  const res = await fetch('/api/coach/game-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameSummary, recurringPatterns }),
  });

  const data = (await res.json().catch(() => ({}))) as { report?: GameReportAI; error?: string };
  if (!res.ok || !data.report) {
    throw new Error(data.error || 'Maç raporu oluşturulamadı.');
  }
  return data.report;
}
