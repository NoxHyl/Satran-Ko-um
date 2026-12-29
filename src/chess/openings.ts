import type { OpeningAnalysis } from '../types/chess';

export interface OpeningEntry {
  eco: string;
  name: string;
  variant: string;
  moves: string[]; // SAN moves from starting position
  alternatives?: string[]; // Good continuation suggestions in Turkish/SAN
}

/**
 * Curated ECO opening database in Turkish for accurate theory detection,
 * deviation ply tracking, and alternative theory move suggestions.
 */
export const OPENING_BOOK: OpeningEntry[] = [
  // e4 openings
  { eco: 'B00', name: 'Şah Piyonu Açılışı', variant: 'Ana Hat', moves: ['e4'] },
  { eco: 'B01', name: 'İskandinav Savunması', variant: 'Ana Hat', moves: ['e4', 'd5'] },
  { eco: 'B01', name: 'İskandinav Savunması', variant: 'Alış Varyantı', moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'] },
  { eco: 'B01', name: 'İskandinav Savunması', variant: 'Modern Varyant', moves: ['e4', 'd5', 'exd5', 'Nf6'] },
  { eco: 'B02', name: 'Alekhine Savunması', variant: 'Ana Hat', moves: ['e4', 'Nf6'] },
  { eco: 'B06', name: 'Modern Savunma', variant: 'Robatsch', moves: ['e4', 'g6', 'd4', 'Bg7'] },
  { eco: 'B07', name: 'Pirc Savunması', variant: 'Ana Hat', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B10', name: 'Caro-Kann Savunması', variant: 'Ana Hat', moves: ['e4', 'c6'] },
  { eco: 'B12', name: 'Caro-Kann Savunması', variant: 'İlerleme Varyantı', moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'] },
  { eco: 'B13', name: 'Caro-Kann Savunması', variant: 'Değişim Varyantı', moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'] },
  { eco: 'B18', name: 'Caro-Kann Savunması', variant: 'Klasik Varyant', moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'] },
  { eco: 'B20', name: 'Sicilya Savunması', variant: 'Ana Hat', moves: ['e4', 'c5'] },
  { eco: 'B22', name: 'Sicilya Savunması', variant: 'Alapin Varyantı', moves: ['e4', 'c5', 'c3'] },
  { eco: 'B23', name: 'Sicilya Savunması', variant: 'Kapalı Sicilya', moves: ['e4', 'c5', 'Nc3'] },
  { eco: 'B30', name: 'Sicilya Savunması', variant: 'Rossolimo / Eski Sicilya', moves: ['e4', 'c5', 'Nf3', 'Nc6'] },
  { eco: 'B33', name: 'Sicilya Savunması', variant: 'Sveshnikov Varyantı', moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'] },
  { eco: 'B40', name: 'Sicilya Savunması', variant: 'e6 Sicilya', moves: ['e4', 'c5', 'Nf3', 'e6'] },
  { eco: 'B44', name: 'Sicilya Savunması', variant: 'Taimanov Varyantı', moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6'] },
  { eco: 'B50', name: 'Sicilya Savunması', variant: 'd6 Sicilya', moves: ['e4', 'c5', 'Nf3', 'd6'] },
  { eco: 'B70', name: 'Sicilya Savunması', variant: 'Ejderha Varyantı', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'] },
  { eco: 'B90', name: 'Sicilya Savunması', variant: 'Najdorf Varyantı', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { eco: 'B92', name: 'Sicilya Savunması', variant: 'Najdorf – Opocensky', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2'] },
  { eco: 'B96', name: 'Sicilya Savunması', variant: 'Najdorf – Bg5', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5'] },
  { eco: 'C00', name: 'Fransız Savunması', variant: 'Ana Hat', moves: ['e4', 'e6'] },
  { eco: 'C01', name: 'Fransız Savunması', variant: 'Değişim Varyantı', moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'] },
  { eco: 'C02', name: 'Fransız Savunması', variant: 'İlerleme Varyantı', moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5'] },
  { eco: 'C11', name: 'Fransız Savunması', variant: 'Klasik Varyant', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
  { eco: 'C15', name: 'Fransız Savunması', variant: 'Winawer Varyantı', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },
  { eco: 'C20', name: 'Açık Oyun', variant: 'e4 e5', moves: ['e4', 'e5'] },
  { eco: 'C21', name: 'Merkez Oyunu', variant: 'Danimarka / Merkez', moves: ['e4', 'e5', 'd4', 'exd4'] },
  { eco: 'C23', name: 'Fil Açılışı', variant: 'Ana Hat', moves: ['e4', 'e5', 'Bc4'] },
  { eco: 'C24', name: 'Fil Açılışı', variant: 'Berlin Savunması', moves: ['e4', 'e5', 'Bc4', 'Nf6'] },
  { eco: 'C25', name: 'Viyana Oyunu', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nc3'] },
  { eco: 'C28', name: 'Viyana Oyunu', variant: 'Viyana Gambiti', moves: ['e4', 'e5', 'Nc3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C30', name: 'Şah Gambiti', variant: 'Ana Hat', moves: ['e4', 'e5', 'f4'] },
  { eco: 'C33', name: 'Şah Gambiti', variant: 'Kabul Edilmiş', moves: ['e4', 'e5', 'f4', 'exf4'] },
  { eco: 'C41', name: 'Philidor Savunması', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'd6'] },
  { eco: 'C42', name: 'Petrov Savunması', variant: 'Rus Savunması', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { eco: 'C42', name: 'Petrov Savunması', variant: 'Klasik Alış', moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'] },
  { eco: 'C44', name: 'Şah Atı Açılışı', variant: 'İskoç / Ponziani', moves: ['e4', 'e5', 'Nf3', 'Nc6'] },
  { eco: 'C45', name: 'İskoç Oyunu', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'] },
  { eco: 'C45', name: 'İskoç Oyunu', variant: 'Schmidt Varyantı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6'] },
  { eco: 'C46', name: 'Üç At Oyunu', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'] },
  { eco: 'C47', name: 'Dört At Oyunu', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { eco: 'C48', name: 'Dört At Oyunu', variant: 'İspanyol Varyantı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5'] },
  { eco: 'C50', name: 'İtalyan Açılışı', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C50', name: 'İtalyan Açılışı', variant: 'Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { eco: 'C51', name: 'İtalyan Açılışı', variant: 'Evans Gambiti', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'] },
  { eco: 'C53', name: 'İtalyan Açılışı', variant: 'Klasik (c3)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'] },
  { eco: 'C54', name: 'İtalyan Açılışı', variant: 'Giuoco Pianissimo', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3'] },
  { eco: 'C54', name: 'İtalyan Açılışı', variant: 'Ana Hat (d4)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'] },
  { eco: 'C55', name: 'İki At Savunması', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C57', name: 'İki At Savunması', variant: 'Kızarmış Ciğer Saldırısı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'] },
  { eco: 'C58', name: 'İki At Savunması', variant: 'Polerio Varyantı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'] },
  { eco: 'C60', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C65', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Berlin Savunması', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { eco: 'C68', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Değişim Varyantı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'] },
  { eco: 'C70', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Morphy Savunması', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'] },
  { eco: 'C78', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Morphy – Nf6', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'] },
  { eco: 'C84', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Kapalı Savunma', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'] },
  { eco: 'C88', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Kapalı – Ana Hat', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3'] },
  { eco: 'C89', name: 'İspanyol Açılışı (Ruy Lopez)', variant: 'Marshall Saldırısı', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'] },
  // Scholar's Mate attempt
  { eco: 'C20', name: 'Wayward Vezir Saldırısı', variant: 'Çoban Matı Denemesi', moves: ['e4', 'e5', 'Qh5'] },
  { eco: 'C20', name: 'Wayward Vezir Saldırısı', variant: 'Erken Vezir Çıkışı', moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'] },

  // d4 openings
  { eco: 'A40', name: 'Vezir Piyonu Açılışı', variant: 'Ana Hat', moves: ['d4'] },
  { eco: 'A45', name: 'Trompowsky / Hint Oyunu', variant: 'd4 Nf6', moves: ['d4', 'Nf6'] },
  { eco: 'A46', name: 'Londra Sistemi', variant: 'Hint Kurulumu', moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bf4'] },
  { eco: 'A80', name: 'Hollanda Savunması', variant: 'Ana Hat', moves: ['d4', 'f5'] },
  { eco: 'D00', name: 'Vezir Piyonu Açılışı', variant: 'Simetrik d4 d5', moves: ['d4', 'd5'] },
  { eco: 'D02', name: 'Londra Sistemi', variant: 'Klasik Kurulum', moves: ['d4', 'd5', 'Bf4'] },
  { eco: 'D02', name: 'Londra Sistemi', variant: 'Ana Hat', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  { eco: 'D06', name: 'Vezir Gambiti', variant: 'Ana Hat', moves: ['d4', 'd5', 'c4'] },
  { eco: 'D10', name: 'Slav Savunması', variant: 'Ana Hat', moves: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'D15', name: 'Slav Savunması', variant: 'Üç At', moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'] },
  { eco: 'D20', name: 'Vezir Gambiti', variant: 'Kabul Edilmiş', moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D30', name: 'Vezir Gambiti', variant: 'Reddedilmiş (QGD)', moves: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D35', name: 'Vezir Gambiti Reddedilmiş', variant: 'Değişim Varyantı', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5'] },
  { eco: 'D37', name: 'Vezir Gambiti Reddedilmiş', variant: 'Klasik Varyant', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3'] },
  { eco: 'D52', name: 'Vezir Gambiti Reddedilmiş', variant: 'Cambridge Springs', moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'e3', 'c6', 'Nf3', 'Qa5'] },
  { eco: 'D70', name: 'Grünfeld Savunması', variant: 'Ana Hat', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { eco: 'E00', name: 'Katalan Açılışı', variant: 'Ana Hat', moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'] },
  { eco: 'E12', name: 'Vezir Hint Savunması', variant: 'Ana Hat', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { eco: 'E20', name: 'Nimzo-Hint Savunması', variant: 'Ana Hat', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'E60', name: 'Şah Hint Savunması', variant: 'Ana Hat', moves: ['d4', 'Nf6', 'c4', 'g6'] },
  { eco: 'E61', name: 'Şah Hint Savunması', variant: 'Klasik Gelişim', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'] },
  { eco: 'E90', name: 'Şah Hint Savunması', variant: 'Ana Hat (Nf3)', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'] },

  // Flank openings
  { eco: 'A04', name: 'Reti Açılışı', variant: 'Zukertort', moves: ['Nf3'] },
  { eco: 'A05', name: 'Reti Açılışı', variant: 'Hint Kurulumu', moves: ['Nf3', 'Nf6'] },
  { eco: 'A09', name: 'Reti Açılışı', variant: 'Ana Hat (c4)', moves: ['Nf3', 'd5', 'c4'] },
  { eco: 'A10', name: 'İngiliz Açılışı', variant: 'Ana Hat', moves: ['c4'] },
  { eco: 'A15', name: 'İngiliz Açılışı', variant: 'Anglo-Hint', moves: ['c4', 'Nf6'] },
  { eco: 'A20', name: 'İngiliz Açılışı', variant: 'Ters Sicilya', moves: ['c4', 'e5'] },
  { eco: 'A30', name: 'İngiliz Açılışı', variant: 'Simetrik Varyant', moves: ['c4', 'c5'] },
  { eco: 'A02', name: 'Bird Açılışı', variant: 'Ana Hat', moves: ['f4'] },
  { eco: 'A00', name: 'Sokolsky / Polonya Açılışı', variant: 'Ana Hat', moves: ['b4'] },
  { eco: 'A01', name: 'Larsen Açılışı', variant: 'Nimzowitsch-Larsen', moves: ['b3'] },
];

export function detectOpening(sanMoves: string[]): {
  eco: string;
  name: string;
  variant: string;
  lastTheoryPly: number;
  theoryAlternatives: string[];
} {
  let bestMatch: OpeningEntry | null = null;
  let longestLen = 0;

  for (const entry of OPENING_BOOK) {
    if (entry.moves.length > sanMoves.length) continue;
    let matches = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sanMoves[i] !== entry.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && entry.moves.length >= longestLen) {
      longestLen = entry.moves.length;
      bestMatch = entry;
    }
  }

  // Also gather alternative theory continuations at the exact deviation ply
  const altSet = new Set<string>();
  const prefixLen = bestMatch ? bestMatch.moves.length : 0;

  for (const entry of OPENING_BOOK) {
    if (entry.moves.length <= prefixLen) continue;
    let matchesPrefix = true;
    for (let i = 0; i < prefixLen; i++) {
      if (sanMoves[i] !== entry.moves[i]) {
        matchesPrefix = false;
        break;
      }
    }
    if (matchesPrefix) {
      const nextMove = entry.moves[prefixLen];
      if (nextMove && nextMove !== sanMoves[prefixLen]) {
        altSet.add(nextMove);
      }
    }
  }

  if (!bestMatch) {
    return {
      eco: 'A00',
      name: 'Standart Dışı Açılış',
      variant: 'Teori Dışı Başlangıç',
      lastTheoryPly: 0,
      theoryAlternatives: ['e4', 'd4', 'c4', 'Nf3'].filter((m) => m !== sanMoves[0]),
    };
  }

  return {
    eco: bestMatch.eco,
    name: bestMatch.name,
    variant: bestMatch.variant,
    lastTheoryPly: bestMatch.moves.length,
    theoryAlternatives: Array.from(altSet).slice(0, 4),
  };
}

export function buildOpeningAnalysis(
  sanMoves: string[],
  openingMistakes: OpeningAnalysis['openingMistakes']
): OpeningAnalysis {
  const detected = detectOpening(sanMoves);
  const hasDeviation = detected.lastTheoryPly < sanMoves.length && detected.lastTheoryPly > 0;

  return {
    eco: detected.eco,
    name: detected.name,
    variant: detected.variant,
    lastTheoryPly: detected.lastTheoryPly,
    deviationPly: hasDeviation ? detected.lastTheoryPly + 1 : null,
    deviationSan: hasDeviation ? sanMoves[detected.lastTheoryPly] : null,
    theoryAlternatives: detected.theoryAlternatives,
    openingMistakes,
  };
}
