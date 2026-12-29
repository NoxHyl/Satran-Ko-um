import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  XCircle,
  Lightbulb,
  Eye,
  ArrowRight,
  RotateCcw,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { InteractiveBoard, type BoardArrow } from './InteractiveBoard';
import {
  ARCHETYPE_LABELS,
  CATEGORY_META,
  PHASE_LABELS,
  type AnalyzedGame,
  type AnalyzedMove,
  type MistakeArchetype,
  type MistakePracticeRecord,
} from '../types/chess';
import { formatEvalScore, scoreToEffectiveCp, winProbWhite } from '../chess/analysis';
import { stockfishEngine } from '../services/stockfishEngine';
import { requestRetryExplanation } from '../services/coachApi';
import { playChessSound } from '../chess/sound';

interface MistakeItem {
  key: string;
  game: AnalyzedGame;
  move: AnalyzedMove;
  record?: MistakePracticeRecord;
}

interface MistakeReplayViewProps {
  games: AnalyzedGame[];
  practiceRecords: Record<string, MistakePracticeRecord>;
  initialGameFilter?: string | null;
  onRecordPractice: (record: MistakePracticeRecord) => void;
  onOpenGame: (game: AnalyzedGame) => void;
  onBackHome: () => void;
}

export const MistakeReplayView: React.FC<MistakeReplayViewProps> = ({
  games,
  practiceRecords,
  initialGameFilter = null,
  onRecordPractice,
  onOpenGame,
  onBackHome,
}) => {
  const [gameFilter, setGameFilter] = useState<string>(initialGameFilter || 'all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'blunder' | 'mistake' | 'missed_win'>('all');
  const [archetypeFilter, setArchetypeFilter] = useState<'all' | MistakeArchetype>('all');
  const [currentIndex, setCurrentIndex] = useState(0);

  const [displayFen, setDisplayFen] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'checking' | 'correct' | 'wrong' | 'revealed'>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [hintActive, setHintActive] = useState(false);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);

  useEffect(() => {
    if (initialGameFilter) {
      setGameFilter(initialGameFilter);
      setCurrentIndex(0);
    }
  }, [initialGameFilter]);

  const allMistakes: MistakeItem[] = useMemo(() => {
    const items: MistakeItem[] = [];
    for (const game of games) {
      if (gameFilter !== 'all' && game.id !== gameFilter) continue;
      for (const move of game.moves) {
        if (!move.isReplayCandidate) continue;
        if (categoryFilter !== 'all' && move.category !== categoryFilter) continue;
        if (archetypeFilter !== 'all' && move.mistakeArchetype !== archetypeFilter) continue;
        const key = `${game.id}:${move.ply}`;
        items.push({
          key,
          game,
          move,
          record: practiceRecords[key],
        });
      }
    }
    // Unsolved items first, then biggest win probability loss
    items.sort((a, b) => {
      const aSolved = a.record?.solved ? 1 : 0;
      const bSolved = b.record?.solved ? 1 : 0;
      if (aSolved !== bSolved) return aSolved - bSolved;
      return b.move.winProbLoss - a.move.winProbLoss;
    });
    return items;
  }, [games, gameFilter, categoryFilter, archetypeFilter, practiceRecords]);

  const activeItem = allMistakes[currentIndex] || allMistakes[0] || null;

  useEffect(() => {
    if (currentIndex >= allMistakes.length && allMistakes.length > 0) {
      setCurrentIndex(0);
    }
  }, [allMistakes.length, currentIndex]);

  useEffect(() => {
    if (!activeItem) return;
    setDisplayFen(activeItem.move.fenBefore);
    setStatus('idle');
    setFeedback(null);
    setAiNote(null);
    setHintActive(false);
    setArrows([]);
  }, [activeItem?.key]);

  const availableArchetypes = useMemo(() => {
    const set = new Set<MistakeArchetype>();
    for (const g of games) {
      for (const m of g.moves) {
        if (m.isReplayCandidate && m.mistakeArchetype) {
          set.add(m.mistakeArchetype);
        }
      }
    }
    return Array.from(set);
  }, [games]);

  const solvedCount = useMemo(
    () => allMistakes.filter((item) => item.record?.solved).length,
    [allMistakes]
  );

  const handleUserMove = async (from: string, to: string, promotion?: string) => {
    if (!activeItem || status === 'checking' || status === 'correct' || status === 'revealed') {
      return;
    }

    const mv = activeItem.move;
    const uci = `${from}${to}${promotion ?? ''}`;
    const chess = new Chess(mv.fenBefore);
    let played;
    try {
      played = chess.move({ from, to, promotion });
    } catch {
      return;
    }

    const nextFen = chess.fen();
    setDisplayFen(nextFen);
    setStatus('checking');
    setFeedback(null);
    setAiNote(null);
    setHintActive(false);

    const isExactBest = uci.toLowerCase() === mv.bestMoveUci.toLowerCase();
    const isOriginalBlunder = uci.toLowerCase() === mv.uci.toLowerCase();

    try {
      // Evaluate the user's attempted move with real Stockfish!
      let userEval = mv.evalBefore;
      let isGoodEnough = isExactBest;

      if (!isExactBest) {
        const res = await stockfishEngine.evaluatePosition(nextFen, {
          depth: 11,
          multipv: 1,
        });
        userEval = chess.isCheckmate()
          ? { cp: null, mate: mv.color === 'w' ? 1 : -1 }
          : res.score;

        const wpBest =
          mv.color === 'w' ? winProbWhite(mv.evalBefore) : 100 - winProbWhite(mv.evalBefore);
        const wpUser =
          mv.color === 'w' ? winProbWhite(userEval) : 100 - winProbWhite(userEval);
        const wpDrop = Math.max(0, wpBest - wpUser);

        isGoodEnough = !isOriginalBlunder && wpDrop <= 3.5;
      }

      const prevRecord = activeItem.record;
      const newAttempts = (prevRecord?.attempts ?? 0) + 1;

      if (isGoodEnough) {
        playChessSound('correct', true);
        setStatus('correct');
        setFeedback(
          isExactBest
            ? `Harika! Stockfish'in en iyi hamlesi olan ${mv.bestMoveSan} hamlesini buldunuz.`
            : `Çok iyi! ${played.san} hamlesi de pozisyonu güçlü tutuyor. (Motorun ilk tercihi: ${mv.bestMoveSan})`
        );
        setArrows(
          mv.bestMoveUci.length >= 4
            ? [{ from: mv.bestMoveUci.slice(0, 2), to: mv.bestMoveUci.slice(2, 4), color: '#81B64C' }]
            : []
        );
        onRecordPractice({
          key: activeItem.key,
          gameId: activeItem.game.id,
          ply: mv.ply,
          attempts: newAttempts,
          solved: true,
          lastPracticedAt: new Date().toISOString(),
          archetype: mv.mistakeArchetype,
        });
      } else {
        playChessSound('wrong', true);
        setStatus('wrong');
        const userScoreText = formatEvalScore(userEval);
        const bestScoreText = formatEvalScore(mv.evalBefore);
        const cpDrop = Math.abs(scoreToEffectiveCp(mv.evalBefore) - scoreToEffectiveCp(userEval));

        setFeedback(
          isOriginalBlunder
            ? `Bu maçta yaptığınız aynı hata (${played.san}) oldu. Pozisyon ${bestScoreText} yerine ${userScoreText} seviyesine düşüyor. Başka bir hamle deneyin!`
            : `${played.san} en iyi çözüm değil (değerlendirme ${bestScoreText} → ${userScoreText}, yaklaşık ${(cpDrop / 100).toFixed(2)} piyon fark). Tekrar deneyin!`
        );
        setArrows([{ from, to, color: '#E05252' }]);

        onRecordPractice({
          key: activeItem.key,
          gameId: activeItem.game.id,
          ply: mv.ply,
          attempts: newAttempts,
          solved: prevRecord?.solved ?? false,
          lastPracticedAt: new Date().toISOString(),
          archetype: mv.mistakeArchetype,
        });

        // Ask Gemini Turkish coach why the retry move wasn't ideal
        setAiLoading(true);
        try {
          const text = await requestRetryExplanation({
            fen: mv.fenBefore,
            userMoveSan: played.san,
            bestMoveSan: mv.bestMoveSan,
            userEvalText: userScoreText,
            bestEvalText: bestScoreText,
            originalBlunderSan: mv.san,
            color: mv.color,
            bestLineSan: mv.topLines[0]?.pvSan || [],
          });
          setAiNote(text);
        } catch {
          // Stockfish feedback is already shown clearly; keep AI error subtle
          setAiNote(null);
        } finally {
          setAiLoading(false);
        }
      }
    } catch (err) {
      setStatus('idle');
      setDisplayFen(mv.fenBefore);
      setFeedback(err instanceof Error ? err.message : 'Hamle kontrol edilirken hata oluştu.');
    }
  };

  const handleRetrySame = () => {
    if (!activeItem) return;
    setDisplayFen(activeItem.move.fenBefore);
    setStatus('idle');
    setFeedback(null);
    setAiNote(null);
    setArrows([]);
  };

  const handleRevealSolution = () => {
    if (!activeItem) return;
    const mv = activeItem.move;
    const chess = new Chess(mv.fenBefore);
    try {
      const from = mv.bestMoveUci.slice(0, 2);
      const to = mv.bestMoveUci.slice(2, 4);
      const promo = mv.bestMoveUci.length >= 5 ? mv.bestMoveUci[4] : undefined;
      chess.move({ from, to, promotion: promo });
      setDisplayFen(chess.fen());
      setArrows([{ from, to, color: '#81B64C' }]);
    } catch {
      // keep fen
    }
    setStatus('revealed');
    setHintActive(false);
    setFeedback(
      `Doğru hamle: ${mv.bestMoveSan}. Devam yolu: ${mv.topLines[0]?.pvSan.slice(0, 4).join(' ') || mv.bestMoveSan}`
    );
  };

  const handleNext = () => {
    if (allMistakes.length === 0) return;
    setCurrentIndex((i) => (i + 1) % allMistakes.length);
  };

  const handleSimilarPractice = () => {
    if (!activeItem?.move.mistakeArchetype) return;
    setArchetypeFilter(activeItem.move.mistakeArchetype);
    setGameFilter('all');
    setCurrentIndex(0);
  };

  if (games.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-white">Hata Tekrarlama Modu</h1>
        <p className="mt-2 text-sm text-[#A8B0BA]">
          Bu mod yalnızca kendi analiz edilmiş maçlarınızdaki hatalardan alıştırmalar üretir.
          Henüz kayıtlı maçınız bulunmuyor.
        </p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-6 rounded-md bg-[#81B64C] px-5 py-2.5 text-sm font-semibold text-[#111315] hover:bg-[#93C75E]"
        >
          İlk Maçımı Analiz Et
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1340px] px-4 py-6 sm:px-6">
      {/* Header & Filters */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#24282E] pb-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Hata Tekrarlama Modu</h1>
          <p className="mt-1 text-xs text-[#9CA3AF] sm:text-sm">
            Kendi maçlarınızda yaptığınız hataları yeniden çözerek kalıcı alışkanlık kazanın.
            Çözülen: <span className="font-mono font-semibold text-[#81B64C] tabular-nums">{solvedCount} / {allMistakes.length}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={gameFilter}
            onChange={(e) => {
              setGameFilter(e.target.value);
              setCurrentIndex(0);
            }}
            className="rounded-md border border-[#2B3036] bg-[#1B1E22] px-3 py-1.5 text-xs text-[#E5E7EB] focus:border-[#81B64C] focus:outline-none"
          >
            <option value="all">Tüm Maçlarım</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.white} – {g.black}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as typeof categoryFilter);
              setCurrentIndex(0);
            }}
            className="rounded-md border border-[#2B3036] bg-[#1B1E22] px-3 py-1.5 text-xs text-[#E5E7EB] focus:border-[#81B64C] focus:outline-none"
          >
            <option value="all">Tüm Hatalar</option>
            <option value="blunder">Büyük Hatalar</option>
            <option value="mistake">Hatalar</option>
            <option value="missed_win">Kaçırılan Fırsatlar</option>
          </select>

          <select
            value={archetypeFilter}
            onChange={(e) => {
              setArchetypeFilter(e.target.value as typeof archetypeFilter);
              setCurrentIndex(0);
            }}
            className="rounded-md border border-[#2B3036] bg-[#1B1E22] px-3 py-1.5 text-xs text-[#E5E7EB] focus:border-[#81B64C] focus:outline-none"
          >
            <option value="all">Tüm Hata Türleri</option>
            {availableArchetypes.map((a) => (
              <option key={a} value={a}>
                {ARCHETYPE_LABELS[a]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!activeItem ? (
        <div className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-10 text-center">
          <p className="text-sm text-[#D1D5DB]">
            Seçili filtrelere uygun hata pozisyonu bulunamadı.
          </p>
          <button
            type="button"
            onClick={() => {
              setGameFilter('all');
              setCategoryFilter('all');
              setArchetypeFilter('all');
            }}
            className="mt-4 rounded-md border border-[#2B3036] bg-[#23272C] px-4 py-2 text-xs font-medium text-white hover:border-[#81B64C]"
          >
            Filtreleri Sıfırla
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          {/* Interactive Board */}
          <div className="flex flex-col items-center">
            <div className="w-full max-w-[600px]">
              <div className="mb-2 flex items-center justify-between text-xs text-[#A8B0BA]">
                <span>
                  {activeItem.move.color === 'w' ? 'Beyaz' : 'Siyah'} oynar — En iyi hamleyi bulun
                </span>
                <span className="font-mono tabular-nums">
                  Soru {currentIndex + 1} / {allMistakes.length}
                </span>
              </div>

              <InteractiveBoard
                fen={displayFen || activeItem.move.fenBefore}
                orientation={activeItem.move.color === 'b' ? 'black' : 'white'}
                interactive={status === 'idle' || status === 'wrong'}
                onMove={handleUserMove}
                arrows={arrows}
                hintSquare={
                  hintActive && activeItem.move.bestMoveUci.length >= 2
                    ? activeItem.move.bestMoveUci.slice(0, 2)
                    : null
                }
              />
            </div>
          </div>

          {/* Coaching & Controls Panel */}
          <aside className="flex flex-col gap-4 rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                <span>
                  {activeItem.game.white} – {activeItem.game.black}
                </span>
                <span className="font-mono tabular-nums">
                  {activeItem.move.moveNumber}.{activeItem.move.color === 'b' ? '..' : ''}
                </span>
              </div>
              <h2 className="mt-1 text-base font-semibold text-white">
                {PHASE_LABELS[activeItem.move.phase]} pozisyonunda daha iyi hamleyi bulun
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="font-semibold"
                  style={{ color: CATEGORY_META[activeItem.move.category].color }}
                >
                  {CATEGORY_META[activeItem.move.category].label}
                </span>
                <span className="text-[#555C65]">·</span>
                <span className="text-[#A8B0BA]">
                  Maçta oynanan: <span className="font-mono text-white">{activeItem.move.san}</span>
                </span>
              </div>
              {activeItem.move.mistakeArchetype && (
                <div className="mt-1 text-xs text-[#8B949E]">
                  Kategori: {ARCHETYPE_LABELS[activeItem.move.mistakeArchetype]}
                </div>
              )}
            </div>

            {/* Feedback Banner */}
            {status === 'checking' && (
              <div className="flex items-center gap-2 rounded-md border border-[#2B3036] bg-[#14171A] p-3 text-xs text-[#D1D5DB]">
                <Loader2 className="h-4 w-4 animate-spin text-[#81B64C]" />
                Hamleniz Stockfish ile kontrol ediliyor...
              </div>
            )}

            {status === 'correct' && feedback && (
              <div className="rounded-md border border-[#81B64C]/40 bg-[#81B64C]/12 p-3.5 text-xs leading-relaxed text-[#E2F2CE]">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#A5D970]">
                  <CheckCircle2 className="h-4 w-4" />
                  Doğru Çözüm
                </div>
                {feedback}
              </div>
            )}

            {status === 'wrong' && feedback && (
              <div className="space-y-2.5 rounded-md border border-[#E05252]/40 bg-[#E05252]/10 p-3.5 text-xs leading-relaxed text-[#F5B7B7]">
                <div className="flex items-center gap-1.5 font-semibold text-[#F28B82]">
                  <XCircle className="h-4 w-4" />
                  Tekrar Deneyin
                </div>
                <p>{feedback}</p>
                {aiLoading && (
                  <div className="flex items-center gap-1.5 border-t border-[#E05252]/20 pt-2 text-[#E5E7EB]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#81B64C]" />
                    Antrenör yorumluyor...
                  </div>
                )}
                {aiNote && (
                  <div className="border-t border-[#E05252]/20 pt-2 text-[#F3F4F6]">
                    <span className="mb-0.5 flex items-center gap-1 font-semibold text-[#81B64C]">
                      <Sparkles className="h-3 w-3" /> Antrenör Notu
                    </span>
                    {aiNote}
                  </div>
                )}
              </div>
            )}

            {status === 'revealed' && feedback && (
              <div className="rounded-md border border-[#F0C15C]/40 bg-[#F0C15C]/10 p-3.5 text-xs leading-relaxed text-[#F6E2B3]">
                {feedback}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              {status === 'wrong' && (
                <button
                  type="button"
                  onClick={handleRetrySame}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#81B64C] px-3 py-2 text-xs font-semibold text-[#111315] hover:bg-[#93C75E]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Tekrar Dene
                </button>
              )}

              {(status === 'idle' || status === 'wrong') && (
                <>
                  <button
                    type="button"
                    onClick={() => setHintActive(true)}
                    className="flex items-center gap-1.5 rounded-md border border-[#2B3036] bg-[#23272C] px-3 py-2 text-xs font-medium text-[#E5E7EB] hover:border-[#F0C15C]"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-[#F0C15C]" />
                    İpucu
                  </button>
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    className="flex items-center gap-1.5 rounded-md border border-[#2B3036] bg-[#23272C] px-3 py-2 text-xs font-medium text-[#E5E7EB] hover:border-[#81B64C]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#81B64C]" />
                    Doğru Hamleyi Göster
                  </button>
                </>
              )}

              {(status === 'correct' || status === 'revealed') && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#81B64C] px-4 py-2.5 text-xs font-semibold text-[#111315] hover:bg-[#93C75E]"
                >
                  Sonraki Hata
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Extra utilities */}
            <div className="mt-auto space-y-2 border-t border-[#262B31] pt-4 text-xs">
              {activeItem.move.mistakeArchetype && (
                <button
                  type="button"
                  onClick={handleSimilarPractice}
                  className="w-full rounded-md border border-[#2B3036] bg-[#14171A] px-3 py-2 text-left text-[#D1D5DB] transition-colors hover:border-[#81B64C]"
                >
                  Benzer pozisyonları çalış:{' '}
                  <span className="font-semibold text-white">
                    {ARCHETYPE_LABELS[activeItem.move.mistakeArchetype]}
                  </span>
                </button>
              )}

              <div className="flex items-center justify-between pt-1 text-[#8B949E]">
                <button
                  type="button"
                  onClick={() => onOpenGame(activeItem.game)}
                  className="hover:text-white"
                >
                  Maç analizini aç
                </button>
                <span className="font-mono tabular-nums">
                  Deneme: {activeItem.record?.attempts ?? 0}
                  {activeItem.record?.solved ? ' · Çözüldü' : ''}
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
};
