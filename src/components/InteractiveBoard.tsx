import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { ChessPiece } from './ChessPieces';
import { CATEGORY_META, type MoveCategory } from '../types/chess';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

interface InteractiveBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean | void | Promise<void>;
  lastMove?: { from: string; to: string } | null;
  lastMoveCategory?: MoveCategory | null;
  arrows?: BoardArrow[];
  hintSquare?: string | null;
  className?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(sq: string, orientation: 'white' | 'black'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  if (orientation === 'white') {
    return { x: fileIdx + 0.5, y: rankIdx + 0.5 };
  }
  return { x: 7 - fileIdx + 0.5, y: 7 - rankIdx + 0.5 };
}

export const InteractiveBoard: React.FC<InteractiveBoardProps> = ({
  fen,
  orientation,
  interactive = true,
  onMove,
  lastMove = null,
  lastMoveCategory = null,
  arrows = [],
  hintSquare = null,
  className = '',
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<string | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const board = useMemo(() => chess.board(), [chess]);

  const inCheckSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r][f];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[f]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess, board]);

  const legalMovesFromSelected = useMemo(() => {
    const activeSq = selectedSquare || draggedFrom;
    if (!activeSq || !interactive) return [];
    try {
      return chess.moves({ square: activeSq as Square, verbose: true });
    } catch {
      return [];
    }
  }, [chess, selectedSquare, draggedFrom, interactive]);

  const legalTargetSet = useMemo(
    () => new Map(legalMovesFromSelected.map((m) => [m.to, Boolean(m.captured)])),
    [legalMovesFromSelected]
  );

  const displayRanks = orientation === 'white' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'white' ? FILES : [...FILES].reverse();

  const attemptMove = (from: string, to: string) => {
    if (!interactive || !onMove || from === to) return;
    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return;

    if (matching.some((m) => m.promotion)) {
      const piece = chess.get(from as Square);
      setPendingPromotion({ from, to, color: piece?.color || chess.turn() });
      return;
    }

    onMove(from, to);
    setSelectedSquare(null);
    setDraggedFrom(null);
    setHoverSquare(null);
  };

  const handleSquareClick = (sq: string) => {
    if (!interactive) return;

    if (selectedSquare && legalTargetSet.has(sq as Square)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq as Square);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare((prev) => (prev === sq ? null : sq));
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, sq: string) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq as Square);
    if (!piece || piece.color !== chess.turn()) {
      e.preventDefault();
      return;
    }
    setDraggedFrom(sq);
    setSelectedSquare(sq);
    e.dataTransfer.setData('text/plain', sq);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetSq: string) => {
    e.preventDefault();
    const fromSq = e.dataTransfer.getData('text/plain') || draggedFrom;
    setHoverSquare(null);
    setDraggedFrom(null);
    if (fromSq && fromSq !== targetSq) {
      attemptMove(fromSq, targetSq);
    }
  };

  const badgeMeta = lastMoveCategory ? CATEGORY_META[lastMoveCategory] : null;

  return (
    <div
      className={`relative aspect-square w-full select-none overflow-hidden rounded-md border border-[#2B3036] bg-[#1B1E22] shadow-[0_8px_28px_rgba(0,0,0,0.45)] ${className}`}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}`;
            const origRankIdx = RANKS.indexOf(rank);
            const origFileIdx = FILES.indexOf(file);
            const piece = board[origRankIdx][origFileIdx];
            const isLight = (origRankIdx + origFileIdx) % 2 === 0;

            const isLastFrom = lastMove?.from === sq;
            const isLastTo = lastMove?.to === sq;
            const isSelected = selectedSquare === sq;
            const isCheck = inCheckSquare === sq;
            const isHint = hintSquare === sq;
            const isDropTarget = hoverSquare === sq && legalTargetSet.has(sq as Square);
            const legalCapture = legalTargetSet.get(sq as Square);
            const isLegal = legalTargetSet.has(sq as Square);

            let bgColor = isLight ? '#E7E9D3' : '#739552';
            if (isSelected) {
              bgColor = isLight ? '#F5F682' : '#BACA44';
            } else if (isLastFrom || isLastTo) {
              bgColor = isLight ? '#ECEC7E' : '#B9CA43';
            } else if (isHint) {
              bgColor = isLight ? '#F5D57C' : '#C9A23F';
            }

            const showFileLabel = rIdx === 7;
            const showRankLabel = fIdx === 0;
            const labelColor = isLight ? '#638045' : '#E7E9D3';

            return (
              <div
                key={sq}
                data-square={sq}
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => {
                  if (!interactive) return;
                  e.preventDefault();
                  if (hoverSquare !== sq) setHoverSquare(sq);
                }}
                onDragLeave={() => {
                  if (hoverSquare === sq) setHoverSquare(null);
                }}
                onDrop={(e) => handleDrop(e, sq)}
                className="relative flex items-center justify-center transition-colors duration-100"
                style={{
                  backgroundColor: bgColor,
                  boxShadow: isDropTarget
                    ? 'inset 0 0 0 3px rgba(255,255,255,0.65)'
                    : isCheck
                    ? 'inset 0 0 22px rgba(224, 52, 52, 0.9)'
                    : undefined,
                }}
              >
                {showRankLabel && (
                  <span
                    className="pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold leading-none sm:text-[11px]"
                    style={{ color: labelColor }}
                  >
                    {rank}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold leading-none sm:text-[11px]"
                    style={{ color: labelColor }}
                  >
                    {file}
                  </span>
                )}

                {piece && (
                  <div
                    draggable={interactive && piece.color === chess.turn()}
                    onDragStart={(e) => handleDragStart(e, sq)}
                    onDragEnd={() => {
                      setDraggedFrom(null);
                      setHoverSquare(null);
                    }}
                    className={`relative z-10 h-[86%] w-[86%] transition-transform duration-100 ${
                      interactive && piece.color === chess.turn()
                        ? 'cursor-grab active:cursor-grabbing'
                        : 'cursor-default'
                    } ${draggedFrom === sq ? 'opacity-45' : 'opacity-100'}`}
                  >
                    <ChessPiece code={`${piece.color}${piece.type.toUpperCase()}`} />
                  </div>
                )}

                {isLegal && !legalCapture && (
                  <span className="pointer-events-none absolute z-20 h-[28%] w-[28%] rounded-full bg-black/22" />
                )}

                {isLegal && legalCapture && (
                  <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[4px] border-black/24 sm:border-[5px]" />
                )}

                {isLastTo && badgeMeta && (
                  <span
                    className="pointer-events-none absolute -right-[2px] -top-[2px] z-30 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border border-[#111315] px-1 text-[10px] font-extrabold leading-none text-[#111315] shadow-md sm:h-[24px] sm:min-w-[24px] sm:text-[11px]"
                    style={{ backgroundColor: badgeMeta.color }}
                    title={badgeMeta.label}
                  >
                    {badgeMeta.symbol}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG overlay for engine & move arrows */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 8 8"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <defs>
            {arrows.map((arrow, i) => (
              <marker
                key={`marker-${i}`}
                id={`arrow-head-${i}`}
                markerWidth="3.2"
                markerHeight="3.2"
                refX="2.1"
                refY="1.6"
                orient="auto"
              >
                <polygon points="0 0.2, 2.8 1.6, 0 3" fill={arrow.color} />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow, i) => {
            const start = squareToCoords(arrow.from, orientation);
            const end = squareToCoords(arrow.to, orientation);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            const shortenEnd = 0.26;
            const x2 = end.x - (dx / len) * shortenEnd;
            const y2 = end.y - (dy / len) * shortenEnd;
            return (
              <line
                key={`line-${i}-${arrow.from}-${arrow.to}`}
                x1={start.x}
                y1={start.y}
                x2={x2}
                y2={y2}
                stroke={arrow.color}
                strokeWidth="0.18"
                strokeLinecap="round"
                strokeOpacity="0.88"
                markerEnd={`url(#arrow-head-${i})`}
              />
            );
          })}
        </svg>
      )}

      {/* Pawn promotion picker */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[1px]">
          <div className="rounded-lg border border-[#2B3036] bg-[#1B1E22] p-3 shadow-2xl">
            <p className="mb-2 text-center text-xs font-medium text-[#D1D5DB]">
              Terfi edilecek taşı seçin
            </p>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-md border border-[#2B3036] bg-[#23272C] p-1.5 transition-colors hover:border-[#81B64C] hover:bg-[#2B3036]"
                  aria-label={promo}
                >
                  <ChessPiece code={`${pendingPromotion.color}${promo.toUpperCase()}`} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-2 w-full rounded py-1 text-xs text-[#9CA3AF] hover:bg-[#23272C] hover:text-white"
            >
              İptal
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
