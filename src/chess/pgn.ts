import { Chess } from 'chess.js';

export interface ParsedGame {
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  event?: string;
  date?: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  initialFen: string;
  pgn: string;
  moves: Array<{
    ply: number;
    moveNumber: number;
    color: 'w' | 'b';
    san: string;
    uci: string;
    from: string;
    to: string;
    piece: string;
    captured?: string;
    promotion?: string;
    fenBefore: string;
    fenAfter: string;
  }>;
}

const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Normalizes optional Turkish SAN piece initials (A->N, F->B, K->R, V->Q, Ş->K)
 * only when standard English SAN fails to parse.
 */
function normalizeTurkishSan(text: string): string {
  return text.replace(
    /\b([AFKVŞ])([a-h1-8]?x?[a-h][1-8](?:=[AFKV])?[+#]?)\b/g,
    (_m, piece: string, rest: string) => {
      const map: Record<string, string> = { A: 'N', F: 'B', K: 'R', V: 'Q', Ş: 'K' };
      const mappedRest = rest.replace(/=([AFKV])/, (_pm, pp: string) => `=${map[pp] || pp}`);
      return `${map[piece] || piece}${mappedRest}`;
    }
  );
}

/**
 * Strips nested parentheses variations and curly-brace comments safely.
 */
function stripCommentsAndVariations(raw: string): string {
  let out = raw.replace(/\{[^}]*\}/g, ' ');
  // Remove nested variations iteratively
  let prev = '';
  while (prev !== out) {
    prev = out;
    out = out.replace(/\([^()]*\)/g, ' ');
  }
  // Remove NAGs ($1, $2, etc.) and line comments starting with ;
  out = out
    .split('\n')
    .filter((line) => !line.trim().startsWith(';'))
    .join('\n')
    .replace(/\$\d+/g, ' ');
  return out;
}

export function splitMultiplePgns(rawText: string): string[] {
  const cleaned = rawText.trim();
  if (!cleaned) return [];
  // Split only at header blocks that follow a previous game body
  const blocks = cleaned.split(/\n(?=\[Event\s+")/i).map((b) => b.trim()).filter(Boolean);
  return blocks.length > 0 ? blocks : [cleaned];
}

export function parsePgnInput(rawPgn: string): ParsedGame {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    throw new Error('Lütfen geçerli bir PGN metni girin veya dosya yükleyin.');
  }

  const sanitized = stripCommentsAndVariations(trimmed);
  const chess = new Chess();

  let loaded = false;
  try {
    chess.loadPgn(sanitized, { strict: false });
    loaded = true;
  } catch {
    loaded = false;
  }

  if (!loaded || chess.history().length === 0) {
    // Attempt Turkish notation fallback
    try {
      const headersMatch = sanitized.match(/^(\[[^\]]*\]\s*)+/);
      const headerPart = headersMatch ? headersMatch[0] : '';
      const bodyPart = headersMatch ? sanitized.slice(headersMatch[0].length) : sanitized;
      const normalized = headerPart + normalizeTurkishSan(bodyPart);
      chess.reset();
      chess.loadPgn(normalized, { strict: false });
      if (chess.history().length > 0) {
        loaded = true;
      }
    } catch {
      loaded = false;
    }
  }

  if (!loaded || chess.history().length === 0) {
    // Final attempt: extract plain move tokens directly
    const headersMatch = sanitized.match(/^(\[[^\]]*\]\s*)+/);
    const bodyPart = headersMatch ? sanitized.slice(headersMatch[0].length) : sanitized;
    const tokens = bodyPart
      .replace(/\d+\.(\.\.)?/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    const fresh = new Chess();
    let parsedCount = 0;
    for (const token of tokens) {
      const cleanToken = token.replace(/[!?]+$/, '');
      if (!cleanToken) continue;
      try {
        fresh.move(cleanToken);
        parsedCount++;
      } catch {
        // Retry with Turkish notation conversion
        try {
          fresh.move(normalizeTurkishSan(cleanToken));
          parsedCount++;
        } catch {
          break;
        }
      }
    }
    if (parsedCount === 0) {
      throw new Error(
        'PGN metni okunamadı. Lütfen geçerli bir satranç hamle dizisi veya standart PGN dosyası kullanın.'
      );
    }
    return buildParsedGameFromChess(fresh, trimmed);
  }

  return buildParsedGameFromChess(chess, trimmed);
}

function buildParsedGameFromChess(chess: Chess, originalPgn: string): ParsedGame {
  const headers = chess.getHeaders ? chess.getHeaders() : chess.header();
  const initialFen = headers?.FEN || headers?.fen || DEFAULT_FEN;
  const rawResult = headers?.Result || headers?.result || '*';
  const result: ParsedGame['result'] =
    rawResult === '1-0' || rawResult === '0-1' || rawResult === '1/2-1/2' ? rawResult : '*';

  const verboseMoves = chess.history({ verbose: true });
  const replay = new Chess(initialFen);

  const moves = verboseMoves.map((m, idx) => {
    const fenBefore = replay.fen();
    const played = replay.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
    });
    const fenAfter = replay.fen();
    const ply = idx + 1;
    const moveNumber = Math.ceil(ply / 2);

    return {
      ply,
      moveNumber,
      color: m.color,
      san: played.san,
      uci: `${played.from}${played.to}${played.promotion ?? ''}`,
      from: played.from,
      to: played.to,
      piece: played.piece,
      captured: played.captured,
      promotion: played.promotion,
      fenBefore,
      fenAfter,
    };
  });

  return {
    white: headers?.White || 'Beyaz',
    black: headers?.Black || 'Siyah',
    whiteElo: headers?.WhiteElo ?? undefined,
    blackElo: headers?.BlackElo ?? undefined,
    event: headers?.Event ?? undefined,
    date: headers?.Date ?? undefined,
    result,
    initialFen,
    pgn: originalPgn,
    moves,
  };
}

export function validateFenString(fen: string): { valid: boolean; error?: string; turn?: 'w' | 'b' } {
  const trimmed = fen.trim();
  if (!trimmed) {
    return { valid: false, error: 'Lütfen bir FEN dizisi girin.' };
  }
  try {
    const c = new Chess(trimmed);
    return { valid: true, turn: c.turn() };
  } catch {
    return { valid: false, error: 'Geçersiz FEN formatı. Lütfen standart 6 alanlı bir FEN girin.' };
  }
}

export function convertUciLineToSan(fen: string, uciMoves: string[], maxLen = 6): string[] {
  const c = new Chess(fen);
  const san: string[] = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxLen); i++) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    try {
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length >= 5 ? uci[4] : undefined;
      const move = c.move({ from, to, promotion });
      san.push(move.san);
    } catch {
      break;
    }
  }
  return san;
}

/**
 * Unanalyzed classic PGN templates strictly offered as optional import shortcuts
 * so users can immediately run real Stockfish analysis without finding a file.
 */
export const SAMPLE_PGNS: Array<{ id: string; title: string; subtitle: string; pgn: string }> = [
  {
    id: 'opera',
    title: 'Opera Maçı (Morphy, 1858)',
    subtitle: 'Philidor Savunması · 17 hamle · Taktik geliştirme dersi',
    pgn: `[Event "Paris Opera"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'italian-club',
    title: 'Kulüp Maçı — İtalyan Açılışı',
    subtitle: 'Giuoco Piano · 22 hamle · Öğretici hatalar içerir',
    pgn: `[Event "Eğitim Maçı"]
[Date "2026.05.12"]
[White "Oyuncu A"]
[Black "Oyuncu B"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 h6 8. Nbd2 a6 9. Bb3 Ba7 10. h3 Ne7 11. d4 Ng6 12. Nf1 c6 13. Ng3 Re8 14. Be3 Be6 15. Bc2 Qc7 16. Qd2 Rad8 17. Bxh6 gxh6 18. Qxh6 Nh7 19. Nh5 f6 20. Qxg6+ Kh8 21. Nxf6 Nxf6 22. Qxf6+ 1-0`,
  },
  {
    id: 'sicilian-short',
    title: 'Sicilya Ejderha — Hızlı Taktik Maç',
    subtitle: 'Sicilya Savunması · 16 hamle · Şah güvenliği hatası',
    pgn: `[Event "Yıldırım Analiz Maçı"]
[Date "2026.09.03"]
[White "Beyaz Oyuncu"]
[Black "Siyah Oyuncu"]
[Result "0-1"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 O-O 8. Qd2 Nc6 9. Bc4 Bd7 10. O-O-O Rc8 11. Bb3 Ne5 12. Kb1 Nc4 13. Bxc4 Rxc4 14. Nde2 Qa5 15. Nd5 Qxd2 16. Nxe7+ Kh8 0-1`,
  },
];
