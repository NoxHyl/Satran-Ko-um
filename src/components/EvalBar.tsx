import React from 'react';
import type { EvalScore } from '../types/chess';
import { formatEvalScore, winProbWhite } from '../chess/analysis';

interface EvalBarProps {
  score: EvalScore;
  orientation: 'white' | 'black';
  className?: string;
}

/**
 * Vertical evaluation bar always displaying White's advantage clearly.
 */
export const EvalBar: React.FC<EvalBarProps> = ({ score, orientation, className = '' }) => {
  const whitePct =
    score.mate !== null && score.mate !== undefined
      ? score.mate > 0
        ? 100
        : 0
      : Math.max(3, Math.min(97, winProbWhite(score)));

  const label = formatEvalScore(score);
  const whiteIsAhead = whitePct >= 50;

  return (
    <div
      className={`relative flex w-7 shrink-0 flex-col overflow-hidden rounded-md border border-[#2B3036] bg-[#23272C] sm:w-8 ${className}`}
      aria-label={`Motor değerlendirmesi (Beyaz açısından): ${label}`}
      title={`Değerlendirme (Beyaz açısından): ${label}`}
    >
      {/* Top half depends on orientation */}
      {orientation === 'white' ? (
        <>
          <div
            className="w-full bg-[#24282D] transition-[height] duration-200 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full bg-[#F1F2E8] transition-[height] duration-200 ease-out"
            style={{ height: `${whitePct}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#F1F2E8] transition-[height] duration-200 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full bg-[#24282D] transition-[height] duration-200 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
        </>
      )}

      {/* Midline tick */}
      <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px bg-[#81B64C]/45" />

      {/* Score text */}
      <span
        className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[9px] font-bold leading-none tabular-nums sm:text-[10px] ${
          (orientation === 'white' && whiteIsAhead) || (orientation === 'black' && !whiteIsAhead)
            ? 'bottom-1.5'
            : 'top-1.5'
        } ${whiteIsAhead ? 'text-[#111315]' : 'text-[#F3F4F6]'}`}
      >
        {label}
      </span>
    </div>
  );
};
