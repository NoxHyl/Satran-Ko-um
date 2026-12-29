import { useEffect, useMemo, useRef, useState } from 'react';
import { TopNav } from './components/TopNav';
import { HomeView } from './components/HomeView';
import { AnalysisView } from './components/AnalysisView';
import { MistakeReplayView } from './components/MistakeReplayView';
import { ProgressView } from './components/ProgressView';
import { HistoryView } from './components/HistoryView';
import { AnalysisProgressModal } from './components/AnalysisProgressModal';
import {
  ARCHETYPE_LABELS,
  type AnalyzedGame,
  type AnalysisProgress,
  type AppView,
  type DepthPreset,
  type GameReportAI,
  type MistakePracticeRecord,
  type PlayerPerspective,
} from './types/chess';
import { parsePgnInput } from './chess/pgn';
import { analyzeGameWithStockfish } from './chess/analysis';
import { stockfishEngine } from './services/stockfishEngine';
import {
  deleteGame,
  getAllGames,
  getAllPracticeRecords,
  saveGame,
  savePracticeRecord,
  updateGameAIReport,
  updateMoveExplanation,
} from './services/db';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [games, setGames] = useState<AnalyzedGame[]>([]);
  const [practiceRecords, setPracticeRecords] = useState<Record<string, MistakePracticeRecord>>({});
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [fenOnly, setFenOnly] = useState<string | null>(null);
  const [replayGameFilter, setReplayGameFilter] = useState<string | null>(null);

  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const cancelSignalRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  // Load persisted data from IndexedDB on boot
  useEffect(() => {
    Promise.all([getAllGames(), getAllPracticeRecords()])
      .then(([savedGames, savedRecords]) => {
        setGames(savedGames);
        setPracticeRecords(savedRecords);
      })
      .catch((err) => {
        console.warn('Yerel veriler okunamadı:', err);
      });

    return () => {
      stockfishEngine.terminate();
    };
  }, []);

  const activeGame = useMemo(
    () => (activeGameId ? games.find((g) => g.id === activeGameId) || null : null),
    [games, activeGameId]
  );

  // Compute recurring mistake patterns across all saved games for personalized coaching
  const recurringPatterns = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of games) {
      for (const m of g.moves) {
        if (!m.isReplayCandidate || !m.mistakeArchetype) continue;
        counts[m.mistakeArchetype] = (counts[m.mistakeArchetype] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .map(([key, count]) => ({
        label: ARCHETYPE_LABELS[key as keyof typeof ARCHETYPE_LABELS] || key,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [games]);

  const handleAnalyzePgn = async (
    rawPgn: string,
    userSide: PlayerPerspective,
    depthPreset: DepthPreset
  ) => {
    setImportError(null);
    let parsed;
    try {
      parsed = parsePgnInput(rawPgn);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'PGN okunamadı.');
      return;
    }

    cancelSignalRef.current = { cancelled: false };
    setAnalysisProgress({
      stage: 'preparing',
      currentPly: 0,
      totalPlies: parsed.moves.length,
      depth: depthPreset === 'fast' ? 10 : depthPreset === 'deep' ? 15 : 12,
      message: `${parsed.moves.length} yarım hamle hazırlandı, Stockfish başlatılıyor...`,
      percent: 1,
    });

    try {
      const analyzed = await analyzeGameWithStockfish(parsed, {
        depthPreset,
        userSide,
        signal: cancelSignalRef.current,
        onProgress: (p) => setAnalysisProgress(p),
      });

      await saveGame(analyzed).catch((err) => {
        console.warn('IndexedDB kayıt uyarısı:', err);
      });

      setGames((prev) => [analyzed, ...prev]);
      setActiveGameId(analyzed.id);
      setFenOnly(null);
      setView('analysis');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Analiz sırasında bir hata oluştu.';
      if (msg !== 'ANALIZ_IPTAL' && msg !== 'ABORTED') {
        setImportError(msg);
      }
    } finally {
      setAnalysisProgress(null);
    }
  };

  const handleCancelAnalysis = () => {
    cancelSignalRef.current.cancelled = true;
    stockfishEngine.stopCurrent();
    setAnalysisProgress(null);
  };

  const handleOpenFen = (fen: string) => {
    setActiveGameId(null);
    setFenOnly(fen);
    setView('analysis');
  };

  const handleOpenGame = (game: AnalyzedGame) => {
    setActiveGameId(game.id);
    setFenOnly(null);
    setView('analysis');
  };

  const handleSaveMoveExplanation = async (gameId: string, ply: number, text: string) => {
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== gameId) return g;
        return {
          ...g,
          moves: g.moves.map((m) => (m.ply === ply ? { ...m, aiExplanation: text } : m)),
        };
      })
    );
    await updateMoveExplanation(gameId, ply, text).catch(() => undefined);
  };

  const handleSaveReport = async (gameId: string, report: GameReportAI) => {
    setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, aiReport: report } : g)));
    await updateGameAIReport(gameId, report).catch(() => undefined);
  };

  const handleRecordPractice = async (record: MistakePracticeRecord) => {
    setPracticeRecords((prev) => ({ ...prev, [record.key]: record }));
    await savePracticeRecord(record).catch(() => undefined);
  };

  const handleDeleteGame = async (gameId: string) => {
    setGames((prev) => prev.filter((g) => g.id !== gameId));
    if (activeGameId === gameId) {
      setActiveGameId(null);
    }
    setPracticeRecords((prev) => {
      const next: Record<string, MistakePracticeRecord> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v.gameId !== gameId) next[k] = v;
      }
      return next;
    });
    await deleteGame(gameId).catch(() => undefined);
  };

  const handleStartReplayForGame = (gameId: string) => {
    setReplayGameFilter(gameId);
    setView('replay');
  };

  return (
    <div className="min-h-screen bg-[#111315] text-[#F3F4F6]">
      <TopNav
        currentView={view}
        onNavigate={(nextView) => {
          if (nextView === 'replay' && view !== 'replay') {
            setReplayGameFilter(null);
          }
          setView(nextView);
        }}
        hasActiveGame={Boolean(activeGame || fenOnly)}
        onStartNewAnalysis={() => setView('home')}
      />

      {view === 'home' && (
        <HomeView
          games={games}
          onAnalyzePgn={handleAnalyzePgn}
          onOpenFen={handleOpenFen}
          onOpenGame={handleOpenGame}
          onNavigate={setView}
          importError={importError}
          onClearError={() => setImportError(null)}
        />
      )}

      {view === 'analysis' && (
        <AnalysisView
          game={activeGame}
          fenOnly={fenOnly}
          recurringPatterns={recurringPatterns}
          onSaveMoveExplanation={handleSaveMoveExplanation}
          onSaveReport={handleSaveReport}
          onStartReplayForGame={handleStartReplayForGame}
          onBackHome={() => setView('home')}
        />
      )}

      {view === 'replay' && (
        <MistakeReplayView
          games={games}
          practiceRecords={practiceRecords}
          initialGameFilter={replayGameFilter}
          onRecordPractice={handleRecordPractice}
          onOpenGame={handleOpenGame}
          onBackHome={() => setView('home')}
        />
      )}

      {view === 'progress' && (
        <ProgressView
          games={games}
          onStartReplay={() => {
            setReplayGameFilter(null);
            setView('replay');
          }}
          onBackHome={() => setView('home')}
        />
      )}

      {view === 'history' && (
        <HistoryView
          games={games}
          onOpenGame={handleOpenGame}
          onStartReplayForGame={handleStartReplayForGame}
          onDeleteGame={handleDeleteGame}
          onBackHome={() => setView('home')}
        />
      )}

      {analysisProgress && (
        <AnalysisProgressModal
          progress={analysisProgress}
          onCancel={handleCancelAnalysis}
        />
      )}
    </div>
  );
}
