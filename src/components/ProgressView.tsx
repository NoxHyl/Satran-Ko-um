import React, { useMemo } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { Target, RotateCcw } from 'lucide-react';
import {
  ARCHETYPE_LABELS,
  PHASE_LABELS,
  type AnalyzedGame,
  type GamePhase,
  type MistakeArchetype,
} from '../types/chess';

interface ProgressViewProps {
  games: AnalyzedGame[];
  onStartReplay: () => void;
  onBackHome: () => void;
}

const ARCHETYPE_TRAINING_TIPS: Record<MistakeArchetype, string> = {
  hanging_piece:
    'Son maçlarınızda taşları korumasız bırakma sıklığı yüksek. Her hamleden önce "Rakibin bu kareye saldırısı var mı?" kontrolünü yapın ve kısa taktik setleri çalışın.',
  missed_tactic:
    'Önemli kazanç fırsatlarını gözden kaçırıyorsunuz. Şah çekme, taş alma ve tehdit hamlelerini her turda sırayla tarama alışkanlığı edinin.',
  missed_mate:
    'Mat ağlarını bitirmekte zorlandığınız pozisyonlar tekrarlanıyor. 1-2 hamlelik mat soruları çözmek bu refleksi hızla güçlendirir.',
  opening_drift:
    'Açılışta teori dışı kayıplar yaşıyorsunuz. Sık oynadığınız açılışın ilk 6-8 hamlesini merkez ve gelişim ilkeleriyle birlikte gözden geçirin.',
  king_safety:
    'Şah güvenliği tekrarlanan bir risk alanı. Rok atmayı geciktirmemeye ve şah önündeki piyon yapısını gereksiz yere ileri sürmemeye dikkat edin.',
  endgame_slip:
    'Oyun sonlarında doğruluk oranınız düşüyor. Şahı aktifleştirme ve geçer piyon oluşturma temellerini tekrar edin.',
  positional_error:
    'Konumsal tercihlerinizde zaman kaybı yaşanıyor. Taşların en aktif karelerini ve zayıf piyon hedeflerini değerlendirmeye odaklanın.',
};

export const ProgressView: React.FC<ProgressViewProps> = ({
  games,
  onStartReplay,
  onBackHome,
}) => {
  const analytics = useMemo(() => {
    const chrono = [...games].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let whiteWins = 0;
    let blackWins = 0;
    let draws = 0;
    let losses = 0;
    let accSum = 0;
    let totalUserMoves = 0;
    let totalUserErrors = 0;

    const phaseAcc: Record<GamePhase, number[]> = { opening: [], middlegame: [], endgame: [] };
    const archetypeCounts: Record<string, number> = {};
    const openingMap = new Map<
      string,
      { eco: string; name: string; games: number; accSum: number; wins: number }
    >();

    const trendData = chrono.map((g, idx) => {
      const side = g.userSide;
      const sideStats =
        side === 'white'
          ? g.whiteStats
          : side === 'black'
          ? g.blackStats
          : {
              accuracy: (g.whiteStats.accuracy + g.blackStats.accuracy) / 2,
              openingAccuracy:
                g.whiteStats.openingAccuracy !== null && g.blackStats.openingAccuracy !== null
                  ? (g.whiteStats.openingAccuracy + g.blackStats.openingAccuracy) / 2
                  : g.whiteStats.openingAccuracy ?? g.blackStats.openingAccuracy,
              middlegameAccuracy:
                g.whiteStats.middlegameAccuracy !== null && g.blackStats.middlegameAccuracy !== null
                  ? (g.whiteStats.middlegameAccuracy + g.blackStats.middlegameAccuracy) / 2
                  : g.whiteStats.middlegameAccuracy ?? g.blackStats.middlegameAccuracy,
              endgameAccuracy:
                g.whiteStats.endgameAccuracy !== null && g.blackStats.endgameAccuracy !== null
                  ? (g.whiteStats.endgameAccuracy + g.blackStats.endgameAccuracy) / 2
                  : g.whiteStats.endgameAccuracy ?? g.blackStats.endgameAccuracy,
            };

      accSum += sideStats.accuracy;
      if (sideStats.openingAccuracy !== null) phaseAcc.opening.push(sideStats.openingAccuracy);
      if (sideStats.middlegameAccuracy !== null)
        phaseAcc.middlegame.push(sideStats.middlegameAccuracy);
      if (sideStats.endgameAccuracy !== null) phaseAcc.endgame.push(sideStats.endgameAccuracy);

      // W/D/L
      if (g.result === '1/2-1/2') draws++;
      else if (g.result === '1-0') {
        if (side === 'black') losses++;
        else whiteWins++;
      } else if (g.result === '0-1') {
        if (side === 'white') losses++;
        else blackWins++;
      }

      const relevantMoves = g.moves.filter(
        (m) => side === 'both' || (side === 'white' && m.color === 'w') || (side === 'black' && m.color === 'b')
      );
      totalUserMoves += relevantMoves.length;
      const errMoves = relevantMoves.filter(
        (m) => m.category === 'mistake' || m.category === 'blunder' || m.category === 'missed_win'
      );
      totalUserErrors += errMoves.length;

      for (const em of errMoves) {
        if (em.mistakeArchetype) {
          archetypeCounts[em.mistakeArchetype] = (archetypeCounts[em.mistakeArchetype] || 0) + 1;
        }
      }

      const key = `${g.opening.eco}:${g.opening.name}`;
      const existing = openingMap.get(key) || {
        eco: g.opening.eco,
        name: g.opening.name,
        games: 0,
        accSum: 0,
        wins: 0,
      };
      existing.games++;
      existing.accSum += sideStats.accuracy;
      if (
        (side === 'white' && g.result === '1-0') ||
        (side === 'black' && g.result === '0-1') ||
        (side === 'both' && (g.result === '1-0' || g.result === '0-1'))
      ) {
        existing.wins++;
      }
      openingMap.set(key, existing);

      return {
        index: `#${idx + 1}`,
        label: `${g.white} – ${g.black}`,
        accuracy: Math.round(sideStats.accuracy * 10) / 10,
        errors: errMoves.length,
      };
    });

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0;

    const phaseData = (['opening', 'middlegame', 'endgame'] as const).map((phase) => ({
      phase,
      name: PHASE_LABELS[phase],
      accuracy: avg(phaseAcc[phase]),
      count: phaseAcc[phase].length,
    }));

    const hardestPhase = [...phaseData]
      .filter((p) => p.count > 0)
      .sort((a, b) => a.accuracy - b.accuracy)[0];

    const archetypeData = (Object.entries(archetypeCounts) as Array<[MistakeArchetype, number]>)
      .map(([key, count]) => ({
        key,
        name: ARCHETYPE_LABELS[key] || key,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const openings = Array.from(openingMap.values())
      .map((o) => ({
        ...o,
        avgAccuracy: Math.round((o.accSum / o.games) * 10) / 10,
        winPct: Math.round((o.wins / o.games) * 100),
      }))
      .sort((a, b) => b.games - a.games);

    return {
      totalGames: games.length,
      whiteWins,
      blackWins,
      draws,
      losses,
      avgAccuracy: games.length > 0 ? Math.round((accSum / games.length) * 10) / 10 : 0,
      avgErrorsPerMove:
        totalUserMoves > 0 ? Math.round((totalUserErrors / totalUserMoves) * 100) / 100 : 0,
      trendData,
      phaseData,
      hardestPhase,
      archetypeData,
      openings,
    };
  }, [games]);

  if (games.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-white">Gelişim İstatistiklerim</h1>
        <p className="mt-2 text-sm text-[#A8B0BA]">
          Gelişim grafiğiniz, en sık yaptığınız hata türleri ve açılış performansınız analiz
          ettiğiniz maçlar kaydedildikçe burada oluşacaktır.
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

  const topArchetype = analytics.archetypeData[0];

  return (
    <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">Gelişim İstatistiklerim</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Kaydedilmiş {analytics.totalGames} maçın gerçek Stockfish verilerine göre kişisel özetiniz.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartReplay}
          className="flex items-center gap-2 rounded-md bg-[#81B64C] px-4 py-2 text-xs font-semibold text-[#111315] hover:bg-[#93C75E]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Hataları Çalış
        </button>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Toplam Maç', value: String(analytics.totalGames) },
          { label: 'Beyaz Galibiyet', value: String(analytics.whiteWins) },
          { label: 'Siyah Galibiyet', value: String(analytics.blackWins) },
          { label: 'Beraberlik / Mağlubiyet', value: `${analytics.draws} / ${analytics.losses}` },
          { label: 'Ortalama Doğruluk', value: `%${analytics.avgAccuracy}`, accent: true },
          { label: 'Hamle Başına Hata', value: analytics.avgErrorsPerMove.toFixed(2) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-[#2B3036] bg-[#1B1E22] px-4 py-3.5"
          >
            <div className="text-xs text-[#8B949E]">{kpi.label}</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                kpi.accent ? 'text-[#81B64C]' : 'text-white'
              }`}
            >
              {kpi.value}
            </div>
          </div>
        ))}
      </section>

      {/* Personalized Pattern-Based Recommendation */}
      {topArchetype && (
        <section className="rounded-lg border border-[#81B64C]/35 bg-[#1B1E22] p-5">
          <div className="flex items-start gap-3">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-[#81B64C]" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Tekrarlayan Hata Tespiti: {topArchetype.name} ({topArchetype.count} kez)
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#D1D5DB]">
                {ARCHETYPE_TRAINING_TIPS[topArchetype.key]}
              </p>
              {analytics.hardestPhase && (
                <p className="mt-2 text-xs text-[#A8B0BA]">
                  En çok zorlanılan oyun aşaması:{' '}
                  <span className="font-semibold text-white">{analytics.hardestPhase.name}</span>{' '}
                  (ortalama doğruluk{' '}
                  <span className="font-mono text-[#F0C15C] tabular-nums">
                    %{analytics.hardestPhase.accuracy}
                  </span>
                  ).
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Progress over time */}
        <section className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Zaman İçinde Doğruluk Gelişimi</h2>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.trendData}>
                <CartesianGrid stroke="#252A30" strokeDasharray="3 3" />
                <XAxis dataKey="index" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14171A',
                    border: '1px solid #2B3036',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="accuracy"
                  name="Doğruluk %"
                  stroke="#81B64C"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: '#81B64C' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Phase performance */}
        <section className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Oyun Aşamalarına Göre Doğruluk</h2>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.phaseData}>
                <CartesianGrid stroke="#252A30" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#14171A',
                    border: '1px solid #2B3036',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="accuracy" name="Ort. Doğruluk %" fill="#81B64C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Mistake Archetypes & Opening Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">En Sık Yapılan Hata Türleri</h2>
          {analytics.archetypeData.length === 0 ? (
            <p className="text-xs text-[#8B949E]">Kayıtlı büyük hata veya taktik hata yok.</p>
          ) : (
            <div className="space-y-3">
              {analytics.archetypeData.map((item) => {
                const maxCount = analytics.archetypeData[0].count || 1;
                const widthPct = Math.round((item.count / maxCount) * 100);
                return (
                  <div key={item.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-[#E5E7EB]">{item.name}</span>
                      <span className="font-mono text-[#A8B0BA] tabular-nums">{item.count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-[#111315]">
                      <div
                        className="h-full bg-[#E6912C]"
                        style={{ width: `${Math.max(6, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Açılış Performansı</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262B31] text-[#8B949E]">
                  <th className="pb-2 font-medium">Açılış</th>
                  <th className="pb-2 text-right font-medium">Maç</th>
                  <th className="pb-2 text-right font-medium">Kazanma</th>
                  <th className="pb-2 text-right font-medium">Doğruluk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#22272D]">
                {analytics.openings.map((op) => (
                  <tr key={`${op.eco}:${op.name}`} className="text-[#E5E7EB]">
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-[#8B949E]">{op.eco}</span>{' '}
                      {op.name}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{op.games}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">%{op.winPct}</td>
                    <td className="py-2.5 text-right font-mono text-[#81B64C] tabular-nums">
                      %{op.avgAccuracy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
};
