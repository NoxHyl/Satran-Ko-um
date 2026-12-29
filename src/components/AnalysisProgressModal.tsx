import React from 'react';
import { Loader2, X } from 'lucide-react';
import type { AnalysisProgress } from '../types/chess';

interface AnalysisProgressModalProps {
  progress: AnalysisProgress;
  onCancel: () => void;
}

export const AnalysisProgressModal: React.FC<AnalysisProgressModalProps> = ({
  progress,
  onCancel,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-lg border border-[#2B3036] bg-[#1B1E22] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-5 w-5 animate-spin text-[#81B64C]" />
            <h2 className="text-base font-semibold text-white">Stockfish Analizi Sürüyor</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-[#9CA3AF] transition-colors hover:bg-[#23272C] hover:text-white"
            aria-label="Analizi iptal et"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-sm text-[#D1D5DB]">{progress.message}</p>

        <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-[#111315]">
          <div
            className="h-full bg-[#81B64C] transition-all duration-150"
            style={{ width: `${Math.max(3, Math.min(100, progress.percent))}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[#9CA3AF] tabular-nums">
          <span>
            Pozisyon {progress.currentPly} / {progress.totalPlies} · Derinlik {progress.depth}
          </span>
          <span className="font-mono font-semibold text-[#F3F4F6]">%{progress.percent}</span>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#2B3036] bg-[#23272C] px-4 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#3F464F] hover:text-white"
          >
            Analizi Durdur
          </button>
        </div>
      </div>
    </div>
  );
};
