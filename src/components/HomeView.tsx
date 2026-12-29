import React, { useRef, useState } from 'react';
import { Upload, FileText, ChevronRight, BarChart3, History, RotateCcw } from 'lucide-react';
import type {
  AnalyzedGame,
  AppView,
  DepthPreset,
  PlayerPerspective,
} from '../types/chess';
import { SAMPLE_PGNS, splitMultiplePgns, validateFenString } from '../chess/pgn';
import { PWAInstallCard } from './PWAInstallButton';

interface HomeViewProps {
  games: AnalyzedGame[];
  onAnalyzePgn: (pgn: string, userSide: PlayerPerspective, depthPreset: DepthPreset) => void;
  onOpenFen: (fen: string) => void;
  onOpenGame: (game: AnalyzedGame) => void;
  onNavigate: (view: AppView) => void;
  importError: string | null;
  onClearError: () => void;
}

type ImportMode = 'paste' | 'file' | 'fen';

export const HomeView: React.FC<HomeViewProps> = ({
  games,
  onAnalyzePgn,
  onOpenFen,
  onOpenGame,
  onNavigate,
  importError,
  onClearError,
}) => {
  const [importMode, setImportMode] = useState<ImportMode>('paste');
  const [pgnText, setPgnText] = useState('');
  const [fenText, setFenText] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [userSide, setUserSide] = useState<PlayerPerspective>('both');
  const [depthPreset, setDepthPreset] = useState<DepthPreset>('balanced');
  const [multiPgns, setMultiPgns] = useState<string[]>([]);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const errorToShow = localError || importError;

  const handleSubmit = () => {
    setLocalError(null);
    onClearError();

    if (importMode === 'fen') {
      const check = validateFenString(fenText);
      if (!check.valid) {
        setLocalError(check.error || 'Geçersiz FEN.');
        return;
      }
      onOpenFen(fenText.trim());
      return;
    }

    if (!pgnText.trim()) {
      setLocalError('Lütfen bir PGN metni yapıştırın veya dosya seçin.');
      return;
    }

    const parts = splitMultiplePgns(pgnText);
    if (parts.length > 1) {
      setMultiPgns(parts);
      return;
    }

    onAnalyzePgn(pgnText, userSide, depthPreset);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    onClearError();
    setUploadedName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPgnText(text);
      const parts = splitMultiplePgns(text);
      if (parts.length > 1) {
        setMultiPgns(parts);
      } else {
        setMultiPgns([]);
      }
    };
    reader.onerror = () => {
      setLocalError('Dosya okunurken bir hata oluştu.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const totalMistakes = games.reduce((sum, g) => sum + g.mistakeCount + g.blunderCount, 0);
  const avgAccuracy =
    games.length > 0
      ? Math.round(
          (games.reduce((sum, g) => {
            if (g.userSide === 'white') return sum + g.whiteStats.accuracy;
            if (g.userSide === 'black') return sum + g.blackStats.accuracy;
            return sum + (g.whiteStats.accuracy + g.blackStats.accuracy) / 2;
          }, 0) /
            games.length) *
            10
        ) / 10
      : null;

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:py-10">
      {/* Header headline */}
      <div className="mb-8 max-w-2xl">
        <h1 className="text-[clamp(1.85rem,3.4vw,2.6rem)] font-bold leading-[1.15] tracking-tight text-white [text-wrap:balance]">
          Maçlarınızı Stockfish ile analiz edin, hatalarınızdan öğrenin
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#A8B0BA]">
          PGN dosyanızı yükleyin veya hamleleri yapıştırın. Tarayıcınızda çalışan gerçek
          Stockfish 19 motoru her hamleyi inceler, yapay zekâ antrenörü ise sade Türkçe ile açıklar.
        </p>
      </div>

      {/* Main 2-column balanced grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Import & Analyze Card */}
        <section className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5 sm:p-6 lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Yeni Maç Analiz Et</h2>
            <div className="flex items-center gap-1 rounded-md bg-[#111315] p-1">
              {(
                [
                  { id: 'paste', label: 'PGN Yapıştır' },
                  { id: 'file', label: 'PGN Yükle' },
                  { id: 'fen', label: 'FEN Pozisyonu' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setImportMode(tab.id);
                    setLocalError(null);
                    setMultiPgns([]);
                  }}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    importMode === tab.id
                      ? 'bg-[#23272C] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {importMode === 'paste' && (
            <div>
              <label
                htmlFor="pgn-textarea"
                className="mb-2 block text-xs font-medium text-[#A8B0BA]"
              >
                PGN metnini aşağıya yapıştırın
              </label>
              <textarea
                id="pgn-textarea"
                value={pgnText}
                onChange={(e) => {
                  setPgnText(e.target.value);
                  setLocalError(null);
                  setMultiPgns([]);
                }}
                rows={7}
                placeholder={`[White "Beyaz"]\n[Black "Siyah"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 ...`}
                className="w-full rounded-md border border-[#2B3036] bg-[#111315] p-3 font-mono text-xs leading-relaxed text-[#E5E7EB] placeholder-[#555C65] focus:border-[#81B64C] focus:outline-none"
              />
            </div>
          )}

          {importMode === 'file' && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pgn,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-md border border-dashed border-[#383F47] bg-[#111315] px-4 py-10 text-center transition-colors hover:border-[#81B64C]"
              >
                <Upload className="mb-2.5 h-7 w-7 text-[#81B64C]" />
                <span className="text-sm font-medium text-white">
                  {uploadedName ? uploadedName : 'PGN dosyası seçmek için tıklayın'}
                </span>
                <span className="mt-1 text-xs text-[#7B8490]">
                  Chess.com, Lichess veya standart .pgn / .txt dosyaları desteklenir
                </span>
              </button>
              {pgnText && (
                <div className="mt-3 flex items-center justify-between text-xs text-[#A8B0BA]">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[#81B64C]" />
                    {multiPgns.length > 1
                      ? `${multiPgns.length} maç bulundu`
                      : `${pgnText.split(/\s+/).length} karakter yüklendi`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPgnText('');
                      setUploadedName(null);
                      setMultiPgns([]);
                    }}
                    className="text-[#9CA3AF] hover:text-white"
                  >
                    Temizle
                  </button>
                </div>
              )}
            </div>
          )}

          {importMode === 'fen' && (
            <div>
              <label
                htmlFor="fen-input"
                className="mb-2 block text-xs font-medium text-[#A8B0BA]"
              >
                İncelemek istediğiniz FEN pozisyonunu girin
              </label>
              <input
                id="fen-input"
                type="text"
                value={fenText}
                onChange={(e) => {
                  setFenText(e.target.value);
                  setLocalError(null);
                }}
                placeholder="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3"
                className="w-full rounded-md border border-[#2B3036] bg-[#111315] px-3 py-2.5 font-mono text-xs text-[#E5E7EB] placeholder-[#555C65] focus:border-[#81B64C] focus:outline-none"
              />
              <p className="mt-2 text-xs text-[#7B8490]">
                FEN pozisyonunu etkileşimli tahtada açıp canlı Stockfish motoruyla inceleyebilirsiniz.
              </p>
            </div>
          )}

          {/* Options row for PGN analysis */}
          {importMode !== 'fen' && (
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#262B31] pt-4 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#A8B0BA]">
                  Hangi tarafla oynadınız?
                </span>
                <div className="flex items-center gap-1 rounded-md bg-[#111315] p-1">
                  {(
                    [
                      { id: 'white', label: 'Beyaz' },
                      { id: 'black', label: 'Siyah' },
                      { id: 'both', label: 'Her İkisi' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setUserSide(opt.id)}
                      className={`flex-1 whitespace-nowrap rounded py-1.5 text-xs font-medium transition-colors ${
                        userSide === opt.id
                          ? 'bg-[#23272C] text-white'
                          : 'text-[#8B949E] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#A8B0BA]">
                  Motor derinliği
                </span>
                <div className="flex items-center gap-1 rounded-md bg-[#111315] p-1">
                  {(
                    [
                      { id: 'fast', label: 'Hızlı (10)' },
                      { id: 'balanced', label: 'Dengeli (12)' },
                      { id: 'deep', label: 'Derin (15)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDepthPreset(opt.id)}
                      className={`flex-1 whitespace-nowrap rounded py-1.5 text-xs font-medium transition-colors ${
                        depthPreset === opt.id
                          ? 'bg-[#23272C] text-white'
                          : 'text-[#8B949E] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {multiPgns.length > 1 && (
            <div className="mt-4 rounded-md border border-[#2B3036] bg-[#111315] p-3">
              <p className="mb-2 text-xs font-medium text-[#E5E7EB]">
                Dosyada {multiPgns.length} maç bulundu. Analiz etmek istediğiniz maçı seçin:
              </p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {multiPgns.map((block, idx) => {
                  const whiteMatch = block.match(/\[White\s+"([^"]+)"\]/);
                  const blackMatch = block.match(/\[Black\s+"([^"]+)"\]/);
                  const label =
                    whiteMatch && blackMatch
                      ? `${whiteMatch[1]} – ${blackMatch[1]}`
                      : `Maç #${idx + 1}`;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onAnalyzePgn(block, userSide, depthPreset)}
                      className="flex w-full items-center justify-between rounded bg-[#1B1E22] px-3 py-2 text-left text-xs text-[#E5E7EB] transition-colors hover:bg-[#23272C] hover:text-[#81B64C]"
                    >
                      <span className="truncate">{label}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {errorToShow && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-[#E05252]/40 bg-[#E05252]/10 px-3.5 py-2.5 text-xs text-[#F5B7B7]"
            >
              {errorToShow}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-md bg-[#81B64C] px-5 py-2.5 text-sm font-semibold text-[#111315] transition-colors hover:bg-[#93C75E]"
            >
              {importMode === 'fen' ? 'Tahtada Aç' : 'Stockfish ile Analiz Et'}
            </button>
            <span className="text-xs text-[#7B8490]">
              Analizler tarayıcınızda yerel olarak saklanır
            </span>
          </div>

          {/* Unanalyzed sample PGN shortcuts */}
          {importMode === 'paste' && (
            <div className="mt-6 border-t border-[#262B31] pt-4">
              <p className="mb-2.5 text-xs font-medium text-[#8B949E]">
                Hemen denemek için analiz edilmemiş örnek PGN yükleyin:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SAMPLE_PGNS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setPgnText(sample.pgn);
                      setLocalError(null);
                      setMultiPgns([]);
                    }}
                    className="rounded-md border border-[#282D33] bg-[#14171A] px-3 py-2 text-left transition-colors hover:border-[#81B64C]/60"
                  >
                    <div className="truncate text-xs font-semibold text-[#E5E7EB]">
                      {sample.title}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#7B8490]">
                      {sample.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: History & Progress Summary */}
        <aside className="flex flex-col gap-5 lg:col-span-5">
          {/* Quick stats card */}
          <div className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Gelişim İstatistiklerim</h2>
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="flex items-center gap-1 text-xs font-medium text-[#81B64C] hover:text-[#93C75E]"
              >
                Detaylar
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {games.length === 0 ? (
              <p className="text-sm leading-relaxed text-[#8B949E]">
                Henüz kayıtlı bir maç analiziniz yok. İlk maçınızı analiz ettiğinizde doğruluk
                oranınız, açılış performansınız ve hata örüntüleriniz burada izlenecek.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-4 border-t border-[#262B31] pt-4">
                <div>
                  <div className="text-xs text-[#8B949E]">Analiz</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                    {games.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#8B949E]">Ort. Doğruluk</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#81B64C] tabular-nums">
                    %{avgAccuracy ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#8B949E]">Kayıtlı Hata</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#E6912C] tabular-nums">
                    {totalMistakes}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="flex items-center justify-center gap-2 rounded-md border border-[#2B3036] bg-[#23272C] px-3 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#3F464F] hover:text-white"
              >
                <BarChart3 className="h-3.5 w-3.5 text-[#81B64C]" />
                Gelişim Grafiği
              </button>
              <button
                type="button"
                onClick={() => onNavigate('replay')}
                className="flex items-center justify-center gap-2 rounded-md border border-[#2B3036] bg-[#23272C] px-3 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#3F464F] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#81B64C]" />
                Hata Tekrarı
              </button>
            </div>
          </div>

          {/* Recent analyses */}
          <div className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Önceki Analizlerim</h2>
              {games.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="flex items-center gap-1 text-xs font-medium text-[#81B64C] hover:text-[#93C75E]"
                >
                  Tümünü gör
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {games.length === 0 ? (
              <div className="flex items-center gap-3 rounded-md bg-[#14171A] px-3.5 py-4 text-xs text-[#8B949E]">
                <History className="h-4 w-4 shrink-0 text-[#555C65]" />
                <span>Analiz ettiğiniz maçlar burada listelenecek.</span>
              </div>
            ) : (
              <div className="divide-y divide-[#252A30]">
                {games.slice(0, 4).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onOpenGame(g)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-[#81B64C]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#F3F4F6]">
                        {g.white} – {g.black}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8B949E]">
                        <span className="truncate">{g.opening.name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{g.result}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{Math.ceil(g.moves.length / 2)} hamle</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                      <div className="text-[#E5E7EB]">%{g.whiteStats.accuracy.toFixed(0)} / %{g.blackStats.accuracy.toFixed(0)}</div>
                      <div className="text-[#E6912C]">
                        {g.blunderCount > 0 ? `${g.blunderCount} büyük hata` : `${g.mistakeCount} hata`}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <PWAInstallCard />
        </aside>
      </div>
    </main>
  );
};
