import React from 'react';
import type { AppView } from '../types/chess';

interface TopNavProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  hasActiveGame: boolean;
  onStartNewAnalysis: () => void;
}

const NAV_ITEMS: Array<{ view: AppView; label: string }> = [
  { view: 'home', label: 'Ana Sayfa' },
  { view: 'analysis', label: 'Maç Analizi' },
  { view: 'replay', label: 'Hata Tekrarı' },
  { view: 'progress', label: 'Gelişimim' },
  { view: 'history', label: 'Analizlerim' },
];

export const TopNav: React.FC<TopNavProps> = ({
  currentView,
  onNavigate,
  hasActiveGame,
  onStartNewAnalysis,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-[#24282E] bg-[#111315]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-white transition-opacity hover:opacity-90"
        >
          Satranç Koçum
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden items-center gap-6 md:flex" aria-label="Ana menü">
          {NAV_ITEMS.map((item) => {
            const isActive = currentView === item.view;
            const disabled = item.view === 'analysis' && !hasActiveGame && currentView !== 'analysis';
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                disabled={disabled}
                className={`shrink-0 whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-[#81B64C] text-white'
                    : disabled
                    ? 'cursor-not-allowed border-transparent text-[#555C65]'
                    : 'border-transparent text-[#A8B0BA] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="shrink-0 whitespace-nowrap rounded-md bg-[#81B64C] px-3.5 py-2 text-xs font-semibold text-[#111315] transition-colors hover:bg-[#93C75E] sm:px-4 sm:text-sm"
          >
            Yeni Maç Analiz Et
          </button>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        className="flex items-center gap-1 overflow-x-auto border-t border-[#1F2328] px-3 py-1.5 md:hidden"
        aria-label="Mobil menü"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = currentView === item.view;
          const disabled = item.view === 'analysis' && !hasActiveGame && currentView !== 'analysis';
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              disabled={disabled}
              className={`shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-[#23272C] text-[#81B64C]'
                  : disabled
                  ? 'text-[#555C65]'
                  : 'text-[#A8B0BA] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
