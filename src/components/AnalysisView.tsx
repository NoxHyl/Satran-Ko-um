import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ChevronFirst,
  ChevronLeft,
  ChevronRight,
  ChevronLast,
  RotateCw,
  Play,
  Pause,
  Sparkles,
  Loader2,
  Eye,
  EyeOff,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { InteractiveBoard, type BoardArrow } from './InteractiveBoard';
import { EvalBar } from './EvalBar';
import { EvalChart } from './EvalChart';
import { GameReportPanel } from './GameReportPanel';
import {
  ARCHETYPE_LABELS,
  CATEGORY_META,
  PHASE_LABELS,
  type AnalyzedGame,
  type EvalScore,
  type GameReportAI,
} from '../types/chess';
import {
  computeMaterialBalance,
  formatDeltaCp,
  formatEvalScore,
} from '../chess/analysis';
import { stockfishEngine, type PositionEvaluation } from '../services/stockfishEngine';
import { requestMoveExplanation } from '../services/coachApi';
import { playChessSound } from '../chess/sound';

interface AnalysisViewProps {
  game: AnalyzedGame | null;
  fenOnly?: string | null;
  recurringPatterns: Array<{ label: string; count: number }>;
  onSaveMoveExplanation: (gameId: string, ply: number, text: string) => void;
  onSaveReport: (gameId: string, report: GameReportAI) => void;
  onStartReplayForGame: (gameId: string) => void;
  onBackHome: () => void;
}

type RightTab = 'coach' | 'moves' | 'report';

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  game,
  fenOnly = null,
  recurringPatterns,
  onSaveMoveExplanation,
  onSaveReport,
  onStartReplayForGame,
  onBackHome,
}) => {
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [activeTab, setActiveTab] = useState<RightTab>(fenOnly ? 'coach' : 'coach');
  const [showArrows, setShowArrows] = useState(true);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Free exploration state (when user moves pieces manually on board)
  const [exploreFen, setExploreFen] = useState<string | null>(fenOnly);
  const [exploreEval, setExploreEval] = useState<PositionEvaluation | null>(null);
  const [exploreBusy, setExploreBusy] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);

  // AI move explanation state
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  const moveRowRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  // Reset board orientation & ply when switching games or FEN
  useEffect(() => {
    if (game) {
      setCurrentPly(0);
      setExploreFen(null);
      setExploreEval(null);
      setExploreError(null);
      setOrientation(game.userSide === 'black' ? 'black' : 'white');
      setAutoPlay(false);
    } else if (fenOnly) {
      setExploreFen(fenOnly);
      setExploreEval(null);
      setOrientation(fenOnly.split(' ')[1] === 'b' ? 'black' : 'white');
    }
  }, [game?.id, fenOnly]);

  // Run real live Stockfish evaluation whenever user enters free exploration mode or FEN mode
  useEffect(() => {
    if (!exploreFen) return;
    let cancelled = false;
    setExploreBusy(true);
    setExploreError(null);

    stockfishEngine
      .evaluatePosition(exploreFen, {
        depth: 13,
        multipv: 3,
        onUpdate: (ev) => {
          if (!cancelled) setExploreEval(ev);
        },
      })
      .then((res) => {
        if (!cancelled) {
          setExploreEval(res);
          setExploreBusy(false);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.message === 'ABORTED') return;
        if (!cancelled) {
          setExploreError(err instanceof Error ? err.message : 'Motor hatası.');
          setExploreBusy(false);
        }
      });

    return () => {
      cancelled = true;
      stockfishEngine.stopCurrent();
    };
  }, [exploreFen]);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay || !game || exploreFen) return;
    if (currentPly >= game.moves.length) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setCurrentPly((p) => {
        const next = Math.min(game.moves.length, p + 1);
        const mv = game.moves[next - 1];
        if (mv) {
          playChessSound(mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move', soundEnabled);
        }
        return next;
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [autoPlay, currentPly, game, exploreFen, soundEnabled]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!game) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setExploreFen(null);
        setAutoPlay(false);
        setCurrentPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setExploreFen(null);
        setAutoPlay(false);
        setCurrentPly((p) => {
          const next = Math.min(game.moves.length, p + 1);
          const mv = game.moves[next - 1];
          if (mv && next !== p) {
            playChessSound(mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move', soundEnabled);
          }
          return next;
        });
      } else if (e.key === 'Home') {
        setExploreFen(null);
        setCurrentPly(0);
      } else if (e.key === 'End') {
        setExploreFen(null);
        setCurrentPly(game.moves.length);
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, soundEnabled]);

  // Auto-scroll active move in list
  useEffect(() => {
    if (activeTab === 'moves' && moveRowRefs.current[currentPly]) {
      moveRowRefs.current[currentPly]?.scrollIntoView({ block: 'nearest' });
    }
  }, [currentPly, activeTab]);

  const currentMove = game && currentPly > 0 ? game.moves[currentPly - 1] : null;
  const activeFen =
    exploreFen ||
    (currentMove ? currentMove.fenAfter : game?.initialFen || fenOnly || new Chess().fen());

  const activeEval: EvalScore = useMemo(() => {
    if (exploreFen && exploreEval) return exploreEval.score;
    if (currentMove) return currentMove.evalAfter;
    if (game && game.moves[0]) return game.moves[0].evalBefore;
    return { cp: 0, mate: null };
  }, [exploreFen, exploreEval, currentMove, game]);

  const materialBalance = useMemo(() => computeMaterialBalance(activeFen), [activeFen]);

  const arrows: BoardArrow[] = useMemo(() => {
    if (!showArrows) return [];
    const list: BoardArrow[] = [];
    if (exploreFen && exploreEval?.bestMoveUci && exploreEval.bestMoveUci.length >= 4) {
      list.push({
        from: exploreEval.bestMoveUci.slice(0, 2),
        to: exploreEval.bestMoveUci.slice(2, 4),
        color: '#81B64C',
      });
      return list;
    }
    if (currentMove) {
      const isBad =
        currentMove.category === 'mistake' ||
        currentMove.category === 'blunder' ||
        currentMove.category === 'missed_win' ||
        currentMove.category === 'inaccuracy';
      if (isBad) {
        list.push({
          from: currentMove.from,
          to: currentMove.to,
          color: currentMove.category === 'inaccuracy' ? '#F0C15C' : '#E05252',
        });
      }
      if (
        currentMove.bestMoveUci &&
        currentMove.bestMoveUci.length >= 4 &&
        currentMove.bestMoveUci.toLowerCase() !== currentMove.uci.toLowerCase()
      ) {
        list.push({
          from: currentMove.bestMoveUci.slice(0, 2),
          to: currentMove.bestMoveUci.slice(2, 4),
          color: '#81B64C',
        });
      }
    } else if (game && game.moves[0]?.bestMoveUci?.length >= 4) {
      list.push({
        from: game.moves[0].bestMoveUci.slice(0, 2),
        to: game.moves[0].bestMoveUci.slice(2, 4),
        color: '#81B64C',
      });
    }
    return list;
  }, [showArrows, exploreFen, exploreEval, currentMove, game]);

  const handleBoardMove = (from: string, to: string, promotion?: string) => {
    try {
      const c = new Chess(activeFen);
      const res = c.move({ from, to, promotion });
      playChessSound(res.captured ? 'capture' : res.san.includes('+') ? 'check' : 'move', soundEnabled);
      setAutoPlay(false);
      setExploreFen(c.fen());
    } catch {
      // illegal move ignored
    }
  };

  const handleRequestExplanation = async () => {
    if (!game || !currentMove) return;
    setExplainLoading(true);
    setExplainError(null);
    try {
      const text = await requestMoveExplanation(
        currentMove,
        `${game.opening.name} (${game.opening.variant})`
      );
      onSaveMoveExplanation(game.id, currentMove.ply, text);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Açıklama alınamadı.');
    } finally {
      setExplainLoading(false);
    }
  };

  const jumpToPly = (ply: number) => {
    if (!game) return;
    setExploreFen(null);
    setExploreEval(null);
    setAutoPlay(false);
    setExplainError(null);
    const clamped = Math.max(0, Math.min(game.moves.length, ply));
    setCurrentPly(clamped);
    if (clamped > 0) {
      const mv = game.moves[clamped - 1];
      playChessSound(mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move', soundEnabled);
    }
  };

  // Group moves into full move rows for the move list table
  const moveRows = useMemo(() => {
    if (!game) return [];
    const rows: Array<{ moveNumber: number; white?: typeof game.moves[0]; black?: typeof game.moves[0] }> = [];
    for (let i = 0; i < game.moves.length; i += 2) {
      rows.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: game.moves[i],
        black: game.moves[i + 1],
      });
    }
    return rows;
  }, [game]);

  if (!game && !fenOnly) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-white">Henüz seçili bir maç yok</h2>
        <p className="mt-2 text-sm text-[#A8B0BA]">
          Analiz ekranını kullanmak için önce bir PGN maçı analiz edin veya kayıtlı maçlarınızdan
          birini açın.
        </p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-6 rounded-md bg-[#81B64C] px-5 py-2.5 text-sm font-semibold text-[#111315] hover:bg-[#93C75E]"
        >
          Ana Sayfaya Dön
        </button>
      </main>
    );
  }

  const topPlayer =
    orientation === 'white'
      ? { name: game?.black || 'Siyah', elo: game?.blackElo, accuracy: game?.blackStats.accuracy, mat: materialBalance < 0 ? Math.abs(materialBalance) : 0 }
      : { name: game?.white || 'Beyaz', elo: game?.whiteElo, accuracy: game?.whiteStats.accuracy, mat: materialBalance > 0 ? materialBalance : 0 };

  const bottomPlayer =
    orientation === 'white'
      ? { name: game?.white || 'Beyaz', elo: game?.whiteElo, accuracy: game?.whiteStats.accuracy, mat: materialBalance > 0 ? materialBalance : 0 }
      : { name: game?.black || 'Siyah', elo: game?.blackElo, accuracy: game?.blackStats.accuracy, mat: materialBalance < 0 ? Math.abs(materialBalance) : 0 };

  const replayCount = game ? game.moves.filter((m) => m.isReplayCandidate).length : 0;

  return (
    <main className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6 lg:py-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px]">
        {/* CENTER COLUMN: Eval Bar + Chessboard + Player bars + Controls */}
        <section className="flex flex-col items-center">
          <div className="flex w-full max-w-[660px] flex-col gap-2">
            {/* Top player nameplate */}
            <div className="flex items-center justify-between px-1 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate font-semibold text-[#F3F4F6]">{topPlayer.name}</span>
                {topPlayer.elo && (
                  <span className="font-mono text-xs text-[#7B8490] tabular-nums">({topPlayer.elo})</span>
                )}
                {topPlayer.mat > 0 && (
                  <span className="font-mono text-xs font-semibold text-[#81B64C] tabular-nums">
                    +{topPlayer.mat}
                  </span>
                )}
              </div>
              {game && (
                <span className="font-mono text-xs text-[#A8B0BA] tabular-nums">
                  %{topPlayer.accuracy?.toFixed(1)} doğruluk
                </span>
              )}
            </div>

            {/* Eval Bar + Interactive Board */}
            <div className="flex items-stretch gap-2">
              <EvalBar score={activeEval} orientation={orientation} className="self-stretch" />
              <div className="flex-1">
                <InteractiveBoard
                  fen={activeFen}
                  orientation={orientation}
                  interactive
                  onMove={handleBoardMove}
                  lastMove={
                    !exploreFen && currentMove
                      ? { from: currentMove.from, to: currentMove.to }
                      : null
                  }
                  lastMoveCategory={!exploreFen && currentMove ? currentMove.category : null}
                  arrows={arrows}
                />
              </div>
            </div>

            {/* Bottom player nameplate */}
            <div className="flex items-center justify-between px-1 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate font-semibold text-[#F3F4F6]">{bottomPlayer.name}</span>
                {bottomPlayer.elo && (
                  <span className="font-mono text-xs text-[#7B8490] tabular-nums">({bottomPlayer.elo})</span>
                )}
                {bottomPlayer.mat > 0 && (
                  <span className="font-mono text-xs font-semibold text-[#81B64C] tabular-nums">
                    +{bottomPlayer.mat}
                  </span>
                )}
              </div>
              {game && (
                <span className="font-mono text-xs text-[#A8B0BA] tabular-nums">
                  %{bottomPlayer.accuracy?.toFixed(1)} doğruluk
                </span>
              )}
            </div>

            {/* Transport & utility bar */}
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#262B31] bg-[#1B1E22] px-2.5 py-2">
              <div className="flex items-center gap-1">
                {game && (
                  <>
                    <button
                      type="button"
                      onClick={() => jumpToPly(0)}
                      disabled={currentPly === 0 && !exploreFen}
                      className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white disabled:opacity-35"
                      title="Başlangıç (Home)"
                      aria-label="Başlangıca git"
                    >
                      <ChevronFirst className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPly(currentPly - 1)}
                      disabled={currentPly === 0 && !exploreFen}
                      className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white disabled:opacity-35"
                      title="Önceki hamle (←)"
                      aria-label="Önceki hamle"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExploreFen(null);
                        setAutoPlay((a) => !a);
                      }}
                      className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white"
                      title="Otomatik oynat"
                      aria-label={autoPlay ? 'Duraklat' : 'Otomatik oynat'}
                    >
                      {autoPlay ? <Pause className="h-4 w-4 text-[#81B64C]" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPly(currentPly + 1)}
                      disabled={currentPly >= game.moves.length && !exploreFen}
                      className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white disabled:opacity-35"
                      title="Sonraki hamle (→)"
                      aria-label="Sonraki hamle"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPly(game.moves.length)}
                      disabled={currentPly >= game.moves.length && !exploreFen}
                      className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white disabled:opacity-35"
                      title="Son hamle (End)"
                      aria-label="Son hamleye git"
                    >
                      <ChevronLast className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowArrows((v) => !v)}
                  className={`flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showArrows ? 'bg-[#23272C] text-[#81B64C]' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                  title="Motor oklarını göster/gizle"
                >
                  {showArrows ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">Oklar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                  className="flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white"
                  title="Tahtayı çevir (F)"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Çevir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className="rounded p-2 text-[#D1D5DB] transition-colors hover:bg-[#23272C] hover:text-white"
                  title={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
                  aria-label={soundEnabled ? 'Sesi kapat' : 'Sesi aç'}
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#6B7280]" />}
                </button>
              </div>
            </div>

            {/* Free exploration notice */}
            {exploreFen && game && (
              <div className="flex items-center justify-between rounded-md border border-[#81B64C]/35 bg-[#1B1E22] px-3 py-2 text-xs">
                <span className="text-[#D1D5DB]">
                  Serbest inceleme modu aktif — canlı Stockfish değerlendirmesi gösteriliyor.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setExploreFen(null);
                    setExploreEval(null);
                  }}
                  className="shrink-0 font-semibold text-[#81B64C] hover:underline"
                >
                  Maça dön
                </button>
              </div>
            )}

            {/* Opening banner strip */}
            {game && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#9CA3AF]">
                <span>
                  {game.opening.eco} · {game.opening.name} ({game.opening.variant})
                </span>
                <span className="font-mono tabular-nums">
                  Derinlik {game.depth} · {game.result}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: Coach / Move List / Report */}
        <aside className="flex flex-col overflow-hidden rounded-lg border border-[#2B3036] bg-[#1B1E22] lg:h-[calc(100vh-100px)] lg:min-h-[600px]">
          {/* Tab header */}
          <div className="flex shrink-0 border-b border-[#262B31] bg-[#16191D]">
            {game ? (
              (
                [
                  { id: 'coach', label: 'Koç & Hamle' },
                  { id: 'moves', label: 'Hamleler' },
                  { id: 'report', label: 'Maç Raporu' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 whitespace-nowrap border-b-2 py-3 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'border-[#81B64C] text-white'
                      : 'border-transparent text-[#8B949E] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))
            ) : (
              <div className="px-4 py-3 text-xs font-semibold text-white">
                Canlı FEN İncelemesi (Stockfish 19)
              </div>
            )}
          </div>

          {/* Scrollable content area */}
          <div className="flex-1 overflow-y-auto p-4">
            {/* FREE EXPLORATION / FEN MODE */}
            {exploreFen && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Canlı Stockfish Analizi</h3>
                  {exploreBusy && (
                    <span className="flex items-center gap-1.5 text-xs text-[#81B64C]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Hesaplanıyor...
                    </span>
                  )}
                </div>

                {exploreError && (
                  <p className="rounded border border-[#E05252]/40 bg-[#E05252]/10 p-2.5 text-xs text-[#F5B7B7]">
                    {exploreError}
                  </p>
                )}

                {exploreEval && (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between rounded-md border border-[#262B31] bg-[#14171A] px-3.5 py-3">
                      <span className="text-xs text-[#9CA3AF]">Değerlendirme (Beyaz)</span>
                      <span className="font-mono text-xl font-bold text-white tabular-nums">
                        {formatEvalScore(exploreEval.score)}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-[#A8B0BA]">
                        En İyi Devam Yolları (Derinlik {exploreEval.depth})
                      </div>
                      {exploreEval.lines.map((line) => (
                        <div
                          key={line.multipv}
                          className="rounded border border-[#262B31] bg-[#14171A] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between font-mono tabular-nums">
                            <span className="font-semibold text-[#81B64C]">
                              {formatEvalScore(line.score)}
                            </span>
                            <span className="text-[11px] text-[#7B8490]">#{line.multipv}</span>
                          </div>
                          <div className="mt-1 font-mono text-[#E5E7EB]">
                            {line.pvSan.join(' ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
                  <div className="mb-1 text-[11px] text-[#7B8490]">Güncel FEN</div>
                  <div className="break-all font-mono text-[11px] text-[#A8B0BA]">{exploreFen}</div>
                </div>
              </div>
            )}

            {/* COACH & MOVE TAB */}
            {!exploreFen && activeTab === 'coach' && game && (
              <div className="space-y-4">
                {/* Evaluation Graph always reachable */}
                <EvalChart
                  moves={game.moves}
                  currentPly={currentPly}
                  onSelectPly={jumpToPly}
                />

                {!currentMove ? (
                  <div className="space-y-3 rounded-md border border-[#262B31] bg-[#14171A] p-4">
                    <h3 className="text-sm font-semibold text-white">Analiz Hazır</h3>
                    <p className="text-xs leading-relaxed text-[#A8B0BA]">
                      <span className="text-white">{game.white}</span> ile{' '}
                      <span className="text-white">{game.black}</span> arasındaki maç Stockfish 19
                      tarafından derinlik {game.depth} seviyesinde analiz edildi. Hamleler arasında
                      ilerlemek için ok tuşlarını kullanın veya{' '}
                      <span className="text-[#81B64C]">Hamleler</span> sekmesinden istediğiniz
                      hamleye tıklayın.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => jumpToPly(1)}
                        className="rounded-md bg-[#81B64C] px-3.5 py-2 text-xs font-semibold text-[#111315] hover:bg-[#93C75E]"
                      >
                        İlk Hamleye Git
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('report')}
                        className="rounded-md border border-[#2B3036] bg-[#23272C] px-3.5 py-2 text-xs font-medium text-white hover:border-[#3F464F]"
                      >
                        Maç Raporunu Gör
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Move classification card */}
                    {(() => {
                      const meta = CATEGORY_META[currentMove.category];
                      return (
                        <div
                          className="rounded-md border p-4"
                          style={{
                            borderColor: meta.border,
                            backgroundColor: meta.bg,
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex h-6 min-w-7 items-center justify-center rounded px-1.5 font-mono text-xs font-extrabold text-[#111315]"
                                  style={{ backgroundColor: meta.color }}
                                >
                                  {meta.symbol}
                                </span>
                                <span className="text-lg font-bold text-white">
                                  {currentMove.moveNumber}.
                                  {currentMove.color === 'b' ? '..' : ''} {currentMove.san}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-semibold" style={{ color: meta.color }}>
                                {meta.label}
                                <span className="ml-2 font-normal text-[#A8B0BA]">
                                  · {PHASE_LABELS[currentMove.phase]}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono text-xs text-[#E5E7EB] tabular-nums">
                              Doğruluk %{currentMove.accuracy.toFixed(0)}
                            </span>
                          </div>

                          {currentMove.mistakeArchetype && (
                            <div className="mt-2 text-xs text-[#E5E7EB]">
                              Tespit: {ARCHETYPE_LABELS[currentMove.mistakeArchetype]}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Exact Stockfish Metrics (White's perspective) */}
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
                        <div className="text-[#8B949E]">Oynanan hamle</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                          {currentMove.san}
                        </div>
                      </div>
                      <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
                        <div className="text-[#8B949E]">Motorun önerisi</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-[#81B64C]">
                          {currentMove.bestMoveSan}
                        </div>
                      </div>
                      <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
                        <div className="text-[#8B949E]">Öncesi → Sonrası (Beyaz)</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                          {formatEvalScore(currentMove.evalBefore)} →{' '}
                          {formatEvalScore(currentMove.evalAfter)}
                        </div>
                      </div>
                      <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
                        <div className="text-[#8B949E]">Değerlendirme değişimi</div>
                        <div
                          className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                            currentMove.cpLoss >= 100 ? 'text-[#E05252]' : 'text-[#E5E7EB]'
                          }`}
                        >
                          {formatDeltaCp(currentMove.deltaWhiteCp)}
                        </div>
                      </div>
                    </div>

                    {/* AI Chess Coach Turkish explanation */}
                    <div className="rounded-md border border-[#2B3036] bg-[#14171A] p-4">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <Sparkles className="h-3.5 w-3.5 text-[#81B64C]" />
                          Satranç Antrenörü Açıklaması
                        </span>
                        <button
                          type="button"
                          onClick={handleRequestExplanation}
                          disabled={explainLoading}
                          className="flex items-center gap-1 rounded bg-[#23272C] px-2.5 py-1 text-[11px] font-medium text-[#81B64C] transition-colors hover:bg-[#2B3036] disabled:opacity-60"
                        >
                          {explainLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                          {currentMove.aiExplanation ? 'Yenile' : 'Açıkla'}
                        </button>
                      </div>

                      {explainError && (
                        <p className="mb-2 rounded border border-[#E05252]/40 bg-[#E05252]/10 p-2 text-xs text-[#F5B7B7]">
                          {explainError}
                        </p>
                      )}

                      {explainLoading ? (
                        <div className="flex items-center gap-2 py-2 text-xs text-[#9CA3AF]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#81B64C]" />
                          Antrenör hamlenizi Türkçe olarak açıklıyor...
                        </div>
                      ) : currentMove.aiExplanation ? (
                        <p className="text-[13px] leading-relaxed text-[#E5E7EB]">
                          {currentMove.aiExplanation}
                        </p>
                      ) : (
                        <p className="text-xs leading-relaxed text-[#9CA3AF]">
                          Stockfish bulgularına dayalı sade ve öğretici Türkçe açıklama almak için{' '}
                          <button
                            type="button"
                            onClick={handleRequestExplanation}
                            className="font-semibold text-[#81B64C] hover:underline"
                          >
                            Açıkla
                          </button>{' '}
                          butonuna tıklayın.
                        </p>
                      )}
                    </div>

                    {/* Better alternatives (MultiPV lines) */}
                    {currentMove.topLines.length > 0 && (
                      <div>
                        <div className="mb-2 text-xs font-semibold text-[#D1D5DB]">
                          Daha İyi Alternatifler (Stockfish)
                        </div>
                        <div className="space-y-1.5">
                          {currentMove.topLines.slice(0, 3).map((line) => (
                            <div
                              key={line.multipv}
                              className="rounded border border-[#262B31] bg-[#14171A] px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between font-mono tabular-nums">
                                <span className="font-semibold text-[#81B64C]">
                                  {formatEvalScore(line.score)}
                                </span>
                                <span className="text-[11px] text-[#7B8490]">
                                  Derinlik {line.depth}
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[#E5E7EB]">
                                {line.pvSan.join(' ')}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quick mistake replay shortcut */}
                    {replayCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onStartReplayForGame(game.id)}
                        className="flex w-full items-center justify-center gap-2 rounded-md border border-[#2B3036] bg-[#23272C] py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#81B64C] hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-[#81B64C]" />
                        Hatalarımı Tekrar Çalış ({replayCount})
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* MOVES LIST TAB */}
            {!exploreFen && activeTab === 'moves' && game && (
              <div className="space-y-3">
                <EvalChart
                  moves={game.moves}
                  currentPly={currentPly}
                  onSelectPly={jumpToPly}
                />

                <div className="overflow-hidden rounded-md border border-[#262B31] bg-[#14171A]">
                  <div className="grid grid-cols-[44px_1fr_1fr] border-b border-[#262B31] bg-[#181B20] px-2 py-1.5 text-[11px] font-medium text-[#8B949E]">
                    <span>#</span>
                    <span>Beyaz</span>
                    <span>Siyah</span>
                  </div>
                  <div className="divide-y divide-[#1E2228]">
                    {moveRows.map((row) => (
                      <div
                        key={row.moveNumber}
                        className="grid grid-cols-[44px_1fr_1fr] items-center text-xs"
                      >
                        <span className="px-2 py-1.5 font-mono text-[#6B7280] tabular-nums">
                          {row.moveNumber}.
                        </span>
                        {[row.white, row.black].map((mv, i) => {
                          if (!mv) return <span key={i} className="px-2 py-1.5" />;
                          const isSelected = currentPly === mv.ply;
                          const meta = CATEGORY_META[mv.category];
                          const showSymbol =
                            mv.category === 'brilliant' ||
                            mv.category === 'inaccuracy' ||
                            mv.category === 'mistake' ||
                            mv.category === 'blunder' ||
                            mv.category === 'missed_win' ||
                            mv.category === 'book';
                          return (
                            <button
                              key={mv.ply}
                              ref={(el) => {
                                moveRowRefs.current[mv.ply] = el;
                              }}
                              type="button"
                              onClick={() => jumpToPly(mv.ply)}
                              className={`flex items-center justify-between gap-1 px-2 py-1.5 text-left font-mono transition-colors ${
                                isSelected
                                  ? 'bg-[#81B64C]/22 font-semibold text-white'
                                  : 'text-[#E5E7EB] hover:bg-[#22272D]'
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                {mv.san}
                                {showSymbol && (
                                  <span
                                    className="text-[11px] font-bold"
                                    style={{ color: meta.color }}
                                    title={meta.label}
                                  >
                                    {meta.symbol}
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] text-[#7B8490] tabular-nums">
                                {formatEvalScore(mv.evalAfter)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* REPORT TAB */}
            {!exploreFen && activeTab === 'report' && game && (
              <GameReportPanel
                game={game}
                recurringPatterns={recurringPatterns}
                onSaveReport={(report) => onSaveReport(game.id, report)}
                onJumpToPly={(ply) => {
                  jumpToPly(ply);
                  setActiveTab('coach');
                }}
                onStartReplay={() => onStartReplayForGame(game.id)}
              />
            )}
          </div>
        </aside>
      </div>
    </main>
  );
};
