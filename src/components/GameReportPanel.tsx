import React, { useState } from 'react';
import { Loader2, Sparkles, RotateCcw, AlertTriangle, CheckCircle2, BookOpen } from 'lucide-react';
import type { AnalyzedGame, AnalyzedMove, GameReportAI } from '../types/chess';
import { ARCHETYPE_LABELS, CATEGORY_META, PHASE_LABELS } from '../types/chess';
import { formatEvalScore } from '../chess/analysis';
import { requestGameReport } from '../services/coachApi';

interface GameReportPanelProps {
  game: AnalyzedGame;
  recurringPatterns: Array<{ label: string; count: number }>;
  onSaveReport: (report: GameReportAI) => void;
  onJumpToPly: (ply: number) => void;
  onStartReplay: () => void;
}

const REPORT_CATEGORIES = [
  'brilliant',
  'best',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'blunder',
  'missed_win',
] as const;

export const GameReportPanel: React.FC<GameReportPanelProps> = ({
  game,
  recurringPatterns,
  onSaveReport,
  onJumpToPly,
  onStartReplay,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const biggestMove = game.biggestMistakePly
    ? game.moves.find((m) => m.ply === game.biggestMistakePly)
    : undefined;

  const bestMoves = game.bestMovePlies
    .map((p) => game.moves.find((m) => m.ply === p))
    .filter((m): m is AnalyzedMove => Boolean(m));

  const worstMoves = game.worstMovePlies
    .map((p) => game.moves.find((m) => m.ply === p))
    .filter((m): m is AnalyzedMove => Boolean(m));

  const replayCount = game.moves.filter((m) => m.isReplayCandidate).length;

  const handleGenerateAI = async () => {
    setLoading(true);
    setError(null);
    try {
      const report = await requestGameReport(game, recurringPatterns);
      onSaveReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rapor oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 pb-4 text-sm">
      {/* Header summary & accuracy */}
      <div className="grid grid-cols-2 gap-3 rounded-md border border-[#262B31] bg-[#14171A] p-3.5">
        <div>
          <div className="truncate text-xs text-[#9CA3AF]">Beyaz · {game.white}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-white tabular-nums">
              %{game.whiteStats.accuracy.toFixed(1)}
            </span>
            <span className="font-mono text-[11px] text-[#7B8490] tabular-nums">
              ACPL {game.whiteStats.acpl}
            </span>
          </div>
        </div>
        <div className="border-l border-[#262B31] pl-3">
          <div className="truncate text-xs text-[#9CA3AF]">Siyah · {game.black}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-white tabular-nums">
              %{game.blackStats.accuracy.toFixed(1)}
            </span>
            <span className="font-mono text-[11px] text-[#7B8490] tabular-nums">
              ACPL {game.blackStats.acpl}
            </span>
          </div>
        </div>
      </div>

      {/* Category breakdown table */}
      <div>
        <h3 className="mb-2 text-xs font-semibold text-[#D1D5DB]">Hamle Dağılımı</h3>
        <div className="divide-y divide-[#22272D] rounded-md border border-[#262B31] bg-[#14171A]">
          {REPORT_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const wc = game.whiteStats.counts[cat];
            const bc = game.blackStats.counts[cat];
            if (wc === 0 && bc === 0) return null;
            return (
              <div
                key={cat}
                className="flex items-center justify-between px-3 py-1.5 text-xs"
              >
                <span className="flex items-center gap-2 text-[#D1D5DB]">
                  <span
                    className="inline-flex h-5 w-6 items-center justify-center rounded text-[10px] font-bold text-[#111315]"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.symbol}
                  </span>
                  {meta.label}
                </span>
                <div className="flex items-center gap-5 font-mono tabular-nums">
                  <span className="w-6 text-right text-white">{wc}</span>
                  <span className="w-6 text-right text-[#A8B0BA]">{bc}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase accuracies */}
      <div>
        <h3 className="mb-2 text-xs font-semibold text-[#D1D5DB]">Oyun Aşaması Performansı</h3>
        <div className="grid grid-cols-3 gap-2">
          {(['opening', 'middlegame', 'endgame'] as const).map((phase) => {
            const wVal = game.whiteStats[`${phase}Accuracy`];
            const bVal = game.blackStats[`${phase}Accuracy`];
            return (
              <div
                key={phase}
                className="rounded-md border border-[#262B31] bg-[#14171A] p-2.5"
              >
                <div className="text-[11px] text-[#9CA3AF]">{PHASE_LABELS[phase]}</div>
                <div className="mt-1 space-y-0.5 font-mono text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#8B949E]">B</span>
                    <span className="text-white">{wVal !== null ? `%${wVal}` : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8B949E]">S</span>
                    <span className="text-[#D1D5DB]">{bVal !== null ? `%${bVal}` : '—'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tactical & Positional Metrics */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
          <div className="text-[#9CA3AF]">Taktik & Mat</div>
          <div className="mt-2 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Kaçırılan taktik</span>
              <span className="font-mono text-white">
                {game.whiteStats.missedTactics} / {game.blackStats.missedTactics}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Kaçırılan mat</span>
              <span className="font-mono text-white">
                {game.whiteStats.missedMates} / {game.blackStats.missedMates}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Taş kaybı (piyon)</span>
              <span className="font-mono text-white">
                {game.whiteStats.materialLost} / {game.blackStats.materialLost}
              </span>
            </div>
          </div>
        </div>
        <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3">
          <div className="text-[#9CA3AF]">Konumsal Göstergeler</div>
          <div className="mt-2 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Şah güvenliği</span>
              <span className="font-mono text-white">
                {game.whiteStats.kingSafetyScore} / {game.blackStats.kingSafetyScore}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Taş geliştirme</span>
              <span className="font-mono text-white">
                {game.whiteStats.developmentScore} / {game.blackStats.developmentScore}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A8B0BA]">Merkez kontrolü</span>
              <span className="font-mono text-white">
                {game.whiteStats.centerControlScore} / {game.blackStats.centerControlScore}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Opening Analysis */}
      <div className="rounded-md border border-[#262B31] bg-[#14171A] p-3.5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white">
          <BookOpen className="h-3.5 w-3.5 text-[#C7A27C]" />
          Açılış Analizi
        </div>
        <div className="text-sm font-medium text-[#F3F4F6]">
          {game.opening.eco} · {game.opening.name}
        </div>
        <div className="text-xs text-[#9CA3AF]">{game.opening.variant}</div>

        <div className="mt-2.5 space-y-1.5 text-xs text-[#D1D5DB]">
          {game.opening.deviationPly ? (
            <p>
              Teoriden çıkış:{' '}
              <button
                type="button"
                onClick={() => onJumpToPly(game.opening.deviationPly!)}
                className="font-mono font-semibold text-[#81B64C] hover:underline"
              >
                {Math.ceil(game.opening.deviationPly / 2)}.
                {game.opening.deviationPly % 2 === 0 ? '..' : ''} {game.opening.deviationSan}
              </button>
            </p>
          ) : (
            <p className="text-[#9CA3AF]">Maç erken aşamada veya teori içinde sona erdi.</p>
          )}
          {game.opening.theoryAlternatives.length > 0 && (
            <p className="text-[#A8B0BA]">
              Alternatif teori hamleleri:{' '}
              <span className="font-mono text-[#E5E7EB]">
                {game.opening.theoryAlternatives.join(', ')}
              </span>
            </p>
          )}
          {game.opening.openingMistakes.length > 0 && (
            <div className="pt-1">
              <div className="mb-1 text-[#F0C15C]">Açılışta yapılan hatalar:</div>
              <div className="flex flex-wrap gap-1.5">
                {game.opening.openingMistakes.map((om) => (
                  <button
                    key={om.ply}
                    type="button"
                    onClick={() => onJumpToPly(om.ply)}
                    className="rounded border border-[#2B3036] bg-[#1B1E22] px-2 py-1 font-mono text-[11px] text-[#E5E7EB] hover:border-[#E6912C]"
                  >
                    {om.moveNumber}.{om.color === 'b' ? '..' : ''}
                    {om.san} → {om.bestSan}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Biggest Mistake section */}
      {biggestMove && (
        <div className="rounded-md border border-[#E05252]/35 bg-[#E05252]/8 p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F5B7B7]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#E05252]" />
              En Büyük Hatam
            </span>
            <button
              type="button"
              onClick={() => onJumpToPly(biggestMove.ply)}
              className="font-mono text-xs font-semibold text-white hover:text-[#81B64C]"
            >
              {biggestMove.moveNumber}.{biggestMove.color === 'b' ? '..' : ''}
              {biggestMove.san}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#E5E7EB]">
            Değerlendirme{' '}
            <span className="font-mono font-semibold">{formatEvalScore(biggestMove.evalBefore)}</span>{' '}
            →{' '}
            <span className="font-mono font-semibold text-[#F5B7B7]">
              {formatEvalScore(biggestMove.evalAfter)}
            </span>{' '}
            değişti. Motorun önerdiği hamle:{' '}
            <span className="font-mono font-semibold text-[#81B64C]">{biggestMove.bestMoveSan}</span>
            {biggestMove.mistakeArchetype ? ` (${ARCHETYPE_LABELS[biggestMove.mistakeArchetype]})` : ''}.
          </p>
          {game.aiReport?.biggestMistakeExplanation && (
            <p className="mt-2 border-t border-[#E05252]/20 pt-2 text-xs leading-relaxed text-[#E5E7EB]">
              {game.aiReport.biggestMistakeExplanation}
            </p>
          )}
        </div>
      )}

      {/* Gemini AI Full Coaching Report */}
      <div className="rounded-md border border-[#2B3036] bg-[#14171A] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Sparkles className="h-3.5 w-3.5 text-[#81B64C]" />
            Yapay Zekâ Maç Sonu Koçluk Raporu
          </h3>
          <button
            type="button"
            onClick={handleGenerateAI}
            disabled={loading}
            className="flex items-center gap-1.5 rounded bg-[#81B64C] px-3 py-1.5 text-[11px] font-semibold text-[#111315] transition-colors hover:bg-[#93C75E] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-3 w-3 animate-spin" />}
            {game.aiReport ? 'Raporu Yenile' : 'Rapor Oluştur'}
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded border border-[#E05252]/40 bg-[#E05252]/10 p-2.5 text-xs text-[#F5B7B7]">
            {error}
          </div>
        )}

        {!game.aiReport && !loading && (
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Stockfish analiz sonuçlarına dayalı genel maç değerlendirmesi, aşama yorumları ve bu
            maçtan çıkarmanız gereken 3 somut ders için yukarıdaki butona tıklayın.
          </p>
        )}

        {loading && (
          <div className="flex items-center gap-2 py-4 text-xs text-[#A8B0BA]">
            <Loader2 className="h-4 w-4 animate-spin text-[#81B64C]" />
            Yapay zekâ antrenörü Stockfish verilerinizi yorumluyor...
          </div>
        )}

        {game.aiReport && !loading && (
          <div className="space-y-4 text-xs leading-relaxed text-[#D1D5DB]">
            <div>
              <div className="mb-1 font-semibold text-white">Genel Değerlendirme</div>
              <p>{game.aiReport.generalSummary}</p>
            </div>

            <div className="space-y-2 border-t border-[#262B31] pt-3">
              <div>
                <span className="font-semibold text-white">Açılış: </span>
                {game.aiReport.openingAssessment}
              </div>
              <div>
                <span className="font-semibold text-white">Orta Oyun: </span>
                {game.aiReport.middlegameAssessment}
              </div>
              <div>
                <span className="font-semibold text-white">Oyun Sonu: </span>
                {game.aiReport.endgameAssessment}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[#262B31] pt-3">
              <div>
                <span className="font-semibold text-white">Şah Güvenliği: </span>
                {game.aiReport.kingSafetyNote}
              </div>
              <div>
                <span className="font-semibold text-white">Taş Geliştirme: </span>
                {game.aiReport.developmentNote}
              </div>
              <div>
                <span className="font-semibold text-white">Merkez Kontrolü: </span>
                {game.aiReport.centerControlNote}
              </div>
            </div>

            {/* 3 Concrete Lessons */}
            <div className="rounded-md border border-[#81B64C]/35 bg-[#81B64C]/8 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#C6E6A4]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#81B64C]" />
                Bu Maçtan Öğrenmem Gereken 3 Şey
              </div>
              <ol className="space-y-2 pl-4 list-decimal text-[#E5E7EB]">
                {game.aiReport.threeLessons.map((lesson, idx) => (
                  <li key={idx}>{lesson}</li>
                ))}
              </ol>
            </div>

            {game.aiReport.personalizedAdvice && (
              <div className="border-t border-[#262B31] pt-3">
                <div className="mb-1 font-semibold text-white">Kişisel Antrenman Önerisi</div>
                <p>{game.aiReport.personalizedAdvice}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Best & Worst move jump lists */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold text-[#81B64C]">En İyi Hamleler</h3>
          <div className="space-y-1">
            {bestMoves.length === 0 ? (
              <p className="text-xs text-[#7B8490]">Öne çıkan parlak/en iyi hamle kaydı yok.</p>
            ) : (
              bestMoves.map((m) => (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => onJumpToPly(m.ply)}
                  className="flex w-full items-center justify-between rounded bg-[#14171A] px-2.5 py-1.5 text-xs hover:bg-[#23272C]"
                >
                  <span className="font-mono text-white">
                    {m.moveNumber}.{m.color === 'b' ? '..' : ''}
                    {m.san}
                  </span>
                  <span className="font-mono text-[#81B64C] tabular-nums">
                    {formatEvalScore(m.evalAfter)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold text-[#E05252]">En Kötü Hamleler</h3>
          <div className="space-y-1">
            {worstMoves.length === 0 ? (
              <p className="text-xs text-[#7B8490]">Büyük hata tespit edilmedi.</p>
            ) : (
              worstMoves.map((m) => (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => onJumpToPly(m.ply)}
                  className="flex w-full items-center justify-between rounded bg-[#14171A] px-2.5 py-1.5 text-xs hover:bg-[#23272C]"
                >
                  <span className="font-mono text-white">
                    {m.moveNumber}.{m.color === 'b' ? '..' : ''}
                    {m.san}
                  </span>
                  <span className="font-mono text-[#E05252] tabular-nums">
                    {formatEvalScore(m.evalAfter)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {replayCount > 0 && (
        <button
          type="button"
          onClick={onStartReplay}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#81B64C]/50 bg-[#81B64C]/12 py-2.5 text-xs font-semibold text-[#C6E6A4] transition-colors hover:bg-[#81B64C]/22"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Bu Maçtaki {replayCount} Hatayı Tekrar Çalış
        </button>
      )}
    </div>
  );
};
