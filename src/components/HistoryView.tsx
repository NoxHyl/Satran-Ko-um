import React, { useMemo, useState } from 'react';
import { Trash2, RotateCcw, Search, ChevronRight } from 'lucide-react';
import type { AnalyzedGame } from '../types/chess';

interface HistoryViewProps {
  games: AnalyzedGame[];
  onOpenGame: (game: AnalyzedGame) => void;
  onStartReplayForGame: (gameId: string) => void;
  onDeleteGame: (gameId: string) => void;
  onBackHome: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  games,
  onOpenGame,
  onStartReplayForGame,
  onDeleteGame,
  onBackHome,
}) => {
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return games;
    return games.filter(
      (g) =>
        g.white.toLowerCase().includes(q) ||
        g.black.toLowerCase().includes(q) ||
        g.opening.name.toLowerCase().includes(q) ||
        g.opening.eco.toLowerCase().includes(q)
    );
  }, [games, query]);

  if (games.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-white">Önceki Analizlerim</h1>
        <p className="mt-2 text-sm text-[#A8B0BA]">
          Henüz kaydedilmiş bir maçınız yok. Bir PGN maçı analiz ettiğinizde kalıcı olarak burada
          saklanır.
        </p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-6 rounded-md bg-[#81B64C] px-5 py-2.5 text-sm font-semibold text-[#111315] hover:bg-[#93C75E]"
        >
          Yeni Maç Analiz Et
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Önceki Analizlerim</h1>
          <p className="mt-1 text-xs text-[#9CA3AF] sm:text-sm">
            Toplam {games.length} kayıtlı analiz
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Oyuncu veya açılış ara..."
            className="w-full rounded-md border border-[#2B3036] bg-[#1B1E22] py-2 pl-9 pr-3 text-xs text-white placeholder-[#6B7280] focus:border-[#81B64C] focus:outline-none"
          />
        </div>
      </div>

      <div className="divide-y divide-[#252A30] overflow-hidden rounded-lg border border-[#2B3036] bg-[#1B1E22]">
        {filtered.map((game) => {
          const replayCount = game.moves.filter((m) => m.isReplayCandidate).length;
          return (
            <div
              key={game.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#202429]"
            >
              <button
                type="button"
                onClick={() => onOpenGame(game)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                  <span className="truncate">
                    {game.white} – {game.black}
                  </span>
                  <span className="font-mono text-xs font-normal text-[#9CA3AF] tabular-nums">
                    {game.result}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8B949E]">
                  <span>
                    {game.opening.eco} · {game.opening.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{Math.ceil(game.moves.length / 2)} hamle</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{game.date || game.createdAt.slice(0, 10)}</span>
                </div>
              </button>

              <div className="flex items-center gap-4">
                <div className="hidden text-right font-mono text-xs tabular-nums sm:block">
                  <div className="text-[#E5E7EB]">
                    %{game.whiteStats.accuracy.toFixed(1)} / %{game.blackStats.accuracy.toFixed(1)}
                  </div>
                  <div className="text-[#E6912C]">
                    {game.blunderCount} büyük hata · {game.mistakeCount} hata
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {replayCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onStartReplayForGame(game.id)}
                      className="rounded border border-[#2B3036] bg-[#23272C] p-2 text-[#81B64C] transition-colors hover:border-[#81B64C]"
                      title="Bu maçın hatalarını çalış"
                      aria-label="Bu maçın hatalarını çalış"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {confirmDeleteId === game.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteGame(game.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded bg-[#E05252] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        Sil
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded bg-[#23272C] px-2 py-1.5 text-[11px] text-[#D1D5DB]"
                      >
                        Vazgeç
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(game.id)}
                      className="rounded p-2 text-[#7B8490] transition-colors hover:bg-[#23272C] hover:text-[#E05252]"
                      title="Maçı sil"
                      aria-label="Maçı sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenGame(game)}
                    className="rounded p-2 text-[#A8B0BA] transition-colors hover:bg-[#23272C] hover:text-white"
                    aria-label="Analizi aç"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
};
