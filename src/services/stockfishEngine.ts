import type { EngineLine, EvalScore } from '../types/chess';
import { convertUciLineToSan } from '../chess/pgn';

export interface PositionEvaluation {
  fen: string;
  depth: number;
  bestMoveUci: string;
  score: EvalScore; // Always normalized to White's perspective
  lines: EngineLine[];
}

type LineHandler = (line: string) => void;

/**
 * Browser-based real Stockfish 19 WebAssembly engine running in a Web Worker.
 * Automatically falls back to stockfish-19-asm.js if WASM loading fails.
 * Always normalizes evaluation scores to White's perspective.
 */
class StockfishEngine {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private lineHandlers: Set<LineHandler> = new Set();
  private engineMode: 'wasm' | 'asm' | null = null;
  private isBusy = false;
  private activeAbort = false;
  private currentReject: ((err: Error) => void) | null = null;

  public getMode(): 'wasm' | 'asm' | null {
    return this.engineMode;
  }

  public async init(): Promise<void> {
    if (this.worker && this.readyPromise) {
      return this.readyPromise;
    }

    this.readyPromise = this.tryStartWorker('/stockfish/stockfish-19-lite-single.js', 'wasm').catch(
      async (wasmErr) => {
        console.warn('Stockfish WASM başlatılamadı, ASM.js yedeğine geçiliyor:', wasmErr);
        return this.tryStartWorker('/stockfish/stockfish-19-asm.js', 'asm');
      }
    );

    return this.readyPromise;
  }

  private tryStartWorker(scriptUrl: string, mode: 'wasm' | 'asm'): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.destroyWorkerOnly();

      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.destroyWorkerOnly();
          reject(new Error(`Stockfish motoru (${mode}) zaman aşımına uğradı.`));
        }
      }, 20000);

      let worker: Worker;
      try {
        worker = new Worker(scriptUrl);
      } catch (err) {
        clearTimeout(timeoutId);
        reject(err instanceof Error ? err : new Error('Web Worker oluşturulamadı.'));
        return;
      }

      this.worker = worker;
      let uciOk = false;

      worker.onmessage = (event: MessageEvent<string>) => {
        const text = typeof event.data === 'string' ? event.data : String(event.data ?? '');
        const lines = text.split('\n');
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          if (!settled) {
            if (line === 'uciok') {
              uciOk = true;
              worker.postMessage('setoption name Threads value 1');
              worker.postMessage('setoption name Hash value 32');
              worker.postMessage('isready');
            } else if (line === 'readyok' && uciOk) {
              settled = true;
              clearTimeout(timeoutId);
              this.engineMode = mode;
              resolve();
            }
          }

          this.lineHandlers.forEach((handler) => handler(line));
        }
      };

      worker.onerror = (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          this.destroyWorkerOnly();
          reject(new Error(err.message || `Stockfish (${mode}) yükleme hatası.`));
        }
      };

      worker.postMessage('uci');
    });
  }

  private destroyWorkerOnly(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
    this.engineMode = null;
  }

  public terminate(): void {
    this.stopCurrent();
    this.destroyWorkerOnly();
    this.readyPromise = null;
  }

  public stopCurrent(): void {
    if (this.isBusy && this.worker) {
      this.activeAbort = true;
      try {
        this.worker.postMessage('stop');
      } catch {
        // ignore
      }
      if (this.currentReject) {
        this.currentReject(new Error('ABORTED'));
        this.currentReject = null;
      }
    }
  }

  public async newGame(): Promise<void> {
    await this.init();
    if (!this.worker) return;
    await this.waitForReady('ucinewgame');
  }

  private waitForReady(command?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Stockfish worker hazır değil.'));
        return;
      }
      const timeoutId = window.setTimeout(() => {
        this.lineHandlers.delete(handler);
        resolve();
      }, 4000);

      const handler: LineHandler = (line) => {
        if (line === 'readyok') {
          clearTimeout(timeoutId);
          this.lineHandlers.delete(handler);
          resolve();
        }
      };

      this.lineHandlers.add(handler);
      if (command) {
        this.worker.postMessage(command);
      }
      this.worker.postMessage('isready');
    });
  }

  public async evaluatePosition(
    fen: string,
    options: {
      depth?: number;
      movetimeMs?: number;
      multipv?: number;
      onUpdate?: (ev: PositionEvaluation) => void;
    } = {}
  ): Promise<PositionEvaluation> {
    await this.init();
    if (!this.worker) {
      throw new Error('Satranç motoru başlatılamadı.');
    }

    // Wait briefly if another search is shutting down
    if (this.isBusy) {
      this.stopCurrent();
      await new Promise((r) => setTimeout(r, 30));
    }

    const depth = options.depth ?? 12;
    const multipv = Math.max(1, Math.min(options.multipv ?? 3, 4));
    const sideToMove: 'w' | 'b' = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const whiteMultiplier = sideToMove === 'w' ? 1 : -1;

    this.isBusy = true;
    this.activeAbort = false;

    const lineMap = new Map<number, EngineLine>();
    let highestDepth = 0;

    return new Promise<PositionEvaluation>((resolve, reject) => {
      if (!this.worker) {
        this.isBusy = false;
        reject(new Error('Satranç motoru mevcut değil.'));
        return;
      }

      const safetyTimeout = window.setTimeout(() => {
        try {
          this.worker?.postMessage('stop');
        } catch {
          // ignore
        }
      }, options.movetimeMs ? options.movetimeMs + 6000 : Math.max(12000, depth * 1800));

      const cleanup = () => {
        clearTimeout(safetyTimeout);
        this.lineHandlers.delete(handler);
        this.isBusy = false;
        this.currentReject = null;
      };

      this.currentReject = (err: Error) => {
        cleanup();
        reject(err);
      };

      const handler: LineHandler = (line) => {
        if (this.activeAbort) {
          return;
        }

        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const depthMatch = line.match(/\bdepth\s+(\d+)/);
          const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
          const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
          const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
          const pvMatch = line.match(/\bpv\s+(.+)$/);

          if (!pvMatch) return;
          // Ignore lowerbound/upperbound interim lines if we already have exact score
          const parsedDepth = depthMatch ? parseInt(depthMatch[1], 10) : 0;
          const mpvIndex = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
          const pvUci = pvMatch[1].trim().split(/\s+/).filter(Boolean);

          let score: EvalScore = { cp: 0, mate: null };
          if (mateMatch) {
            const rawMate = parseInt(mateMatch[1], 10);
            score = {
              cp: null,
              mate: rawMate * whiteMultiplier,
            };
          } else if (cpMatch) {
            const rawCp = parseInt(cpMatch[1], 10);
            score = {
              cp: rawCp * whiteMultiplier,
              mate: null,
            };
          }

          if (parsedDepth >= highestDepth) {
            highestDepth = parsedDepth;
          }

          const existing = lineMap.get(mpvIndex);
          if (!existing || parsedDepth >= existing.depth) {
            lineMap.set(mpvIndex, {
              multipv: mpvIndex,
              score,
              depth: parsedDepth,
              pvUci,
              pvSan: convertUciLineToSan(fen, pvUci, 6),
            });

            if (options.onUpdate && mpvIndex === 1 && parsedDepth >= 6) {
              const sorted = Array.from(lineMap.values()).sort((a, b) => a.multipv - b.multipv);
              options.onUpdate({
                fen,
                depth: parsedDepth,
                bestMoveUci: sorted[0]?.pvUci[0] || '',
                score: sorted[0]?.score || { cp: 0, mate: null },
                lines: sorted,
              });
            }
          }
        } else if (line.startsWith('bestmove ')) {
          const parts = line.split(/\s+/);
          const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
          cleanup();

          const sorted = Array.from(lineMap.values()).sort((a, b) => a.multipv - b.multipv);
          const primaryLine = sorted[0];

          resolve({
            fen,
            depth: primaryLine?.depth || highestDepth,
            bestMoveUci: bestMoveUci || primaryLine?.pvUci[0] || '',
            score: primaryLine?.score || { cp: 0, mate: null },
            lines: sorted,
          });
        }
      };

      this.lineHandlers.add(handler);
      this.worker.postMessage(`setoption name MultiPV value ${multipv}`);
      this.worker.postMessage(`position fen ${fen}`);
      if (options.movetimeMs) {
        this.worker.postMessage(`go movetime ${options.movetimeMs}`);
      } else {
        this.worker.postMessage(`go depth ${depth}`);
      }
    });
  }
}

export const stockfishEngine = new StockfishEngine();
