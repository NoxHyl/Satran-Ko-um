import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import type { AnalyzedMove } from '../types/chess';
import { formatEvalScore, scoreToEffectiveCp } from '../chess/analysis';

interface EvalChartProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface ChartDatum {
  ply: number;
  label: string;
  evalPawns: number;
  rawText: string;
  category: string;
}

export const EvalChart: React.FC<EvalChartProps> = ({ moves, currentPly, onSelectPly }) => {
  const data: ChartDatum[] = moves.map((m) => {
    const cp = scoreToEffectiveCp(m.evalAfter);
    return {
      ply: m.ply,
      label: `${m.moveNumber}.${m.color === 'b' ? '..' : ''}${m.san}`,
      evalPawns: Math.max(-8, Math.min(8, Math.round((cp / 100) * 100) / 100)),
      rawText: formatEvalScore(m.evalAfter),
      category: m.category,
    };
  });

  if (data.length === 0) return null;

  return (
    <div className="h-[120px] w-full rounded-md border border-[#262B31] bg-[#14171A] px-2 pt-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 6, left: -24, bottom: 2 }}
          onClick={(state) => {
            if (state && typeof state.activeLabel === 'number') {
              onSelectPly(state.activeLabel);
            } else if (state && state.activeTooltipIndex !== undefined) {
              const idx = Number(state.activeTooltipIndex);
              if (!Number.isNaN(idx) && data[idx]) {
                onSelectPly(data[idx].ply);
              }
            }
          }}
        >
          <defs>
            <linearGradient id="evalFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#81B64C" stopOpacity={0.38} />
              <stop offset="95%" stopColor="#81B64C" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <XAxis dataKey="ply" hide />
          <YAxis
            domain={[-8, 8]}
            ticks={[-6, 0, 6]}
            tick={{ fontSize: 10, fill: '#6B7280' }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine y={0} stroke="#3B424A" strokeDasharray="3 3" />
          {currentPly > 0 && (
            <ReferenceLine x={currentPly} stroke="#81B64C" strokeWidth={1.5} />
          )}
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const d = payload[0].payload as ChartDatum;
              return (
                <div className="rounded border border-[#2B3036] bg-[#1B1E22] px-2.5 py-1.5 text-xs shadow-lg">
                  <div className="font-semibold text-white">{d.label}</div>
                  <div className="font-mono text-[#81B64C] tabular-nums">
                    Beyaz açısından: {d.rawText}
                  </div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="evalPawns"
            stroke="#81B64C"
            strokeWidth={1.8}
            fill="url(#evalFill)"
            isAnimationActive={false}
            className="cursor-pointer"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
