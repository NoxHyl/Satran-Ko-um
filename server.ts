import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const app = express();
app.use(express.json({ limit: '512kb' }));

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_KEY');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

function sanitizeText(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'MISSING_GEMINI_KEY') {
    return {
      status: 503,
      message:
        'Yapay zekâ antrenörü için GEMINI_API_KEY tanımlı değil. Lütfen Settings > Secrets panelinden anahtarınızı kontrol edin.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API anahtarı geçersiz veya yetkisiz görünüyor. Lütfen Settings > Secrets panelinden kontrol edin.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API kota sınırına ulaşıldı. Lütfen kısa bir süre sonra tekrar deneyin.',
    };
  }
  return {
    status: 502,
    message: 'Yapay zekâ antrenörü şu anda yanıt veremedi. Lütfen tekrar deneyin.',
  };
}

const COACH_SYSTEM_INSTRUCTION = `Sen deneyimli, sabırlı ve öğretici bir Türkçe satranç antrenörüsün.
Görevin: Stockfish satranç motorunun ürettiği kesin analiz verilerini amatör ve orta seviye oyuncuların rahatça anlayabileceği sade, samimi ve öğretici Türkçe açıklamalara dönüştürmektir.

KESİN KURALLAR:
1. ASLA kendi başına hamle doğruluğu uydurma veya motor değerlendirmesine aykırı konuşma. Sana verilen Stockfish değerlendirmesi, kategori, en iyi hamle ve devam yolu tek gerçektir.
2. Kullanıcıyı küçümseyen, alaycı veya sert bir dil kullanma; destekleyici ama dürüst ol.
3. Gereksiz ağır profesyonel terimlerden kaçın. Eğer bir kavramdan bahsedersen (ör. tempo, açmaz, çatal) ne anlama geldiğini kısaca hissettir.
4. Sadece neyin yanlış/doğru olduğunu değil, TAKTİKSEL ve KONUMSAL olarak NEDEN öyle olduğunu anlat.
5. Türkçe taş kısaltmalarını gerektiğinde doğal kullan (At, Fil, Kale, Vezir, Şah, piyon) ve verilen hamle notasyonunu parantez içinde anlaşılır tut.
6. Tüm değerlendirmeler Beyaz açısından standartlaştırılmıştır (+ Beyaz üstün, - Siyah üstün).`;

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/coach/explain-move', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const playedSan = sanitizeText(body.playedSan, 20);
    const bestSan = sanitizeText(body.bestSan, 20);
    const categoryLabel = sanitizeText(body.categoryLabel, 60);
    const sideLabel = body.color === 'b' ? 'Siyah' : 'Beyaz';
    const moveNumber = Math.max(1, Math.round(sanitizeNumber(body.moveNumber, 1)));
    const phaseLabel = sanitizeText(body.phaseLabel, 40);
    const evalBeforeText = sanitizeText(body.evalBeforeText, 20);
    const evalAfterText = sanitizeText(body.evalAfterText, 20);
    const deltaWhiteText = sanitizeText(body.deltaWhiteText, 20);
    const fenBefore = sanitizeText(body.fenBefore, 120);
    const fenAfter = sanitizeText(body.fenAfter, 120);
    const openingName = sanitizeText(body.openingName, 120);
    const bestLineSan = Array.isArray(body.bestLineSan)
      ? body.bestLineSan.slice(0, 6).map((x: unknown) => sanitizeText(x, 16)).join(' ')
      : '';
    const altLinesSummary = Array.isArray(body.altLines)
      ? body.altLines
          .slice(0, 3)
          .map(
            (l: { scoreText?: unknown; pvSan?: unknown }) =>
              `${sanitizeText(l.scoreText, 16)}: ${
                Array.isArray(l.pvSan)
                  ? l.pvSan.slice(0, 5).map((m: unknown) => sanitizeText(m, 16)).join(' ')
                  : ''
              }`
          )
          .join(' | ')
      : '';
    const mistakeArchetype = sanitizeText(body.mistakeArchetypeLabel, 80);

    if (!playedSan || !fenBefore) {
      res.status(400).json({ error: 'Geçersiz hamle verisi gönderildi.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Aşağıdaki hamleyi Stockfish verilerine dayanarak 3-4 cümleyle sade ve öğretici Türkçe olarak açıkla:

- Hamle: ${moveNumber}. ${sideLabel === 'Siyah' ? '...' : ''}${playedSan} (${sideLabel})
- Oyun aşaması: ${phaseLabel || 'Orta oyun'}
${openingName ? `- Açılış: ${openingName}` : ''}
- Stockfish kategorisi: ${categoryLabel}
- Hamle öncesi değerlendirme (Beyaz açısından): ${evalBeforeText}
- Hamle sonrası değerlendirme (Beyaz açısından): ${evalAfterText}
- Değerlendirme değişimi (Beyaz açısından): ${deltaWhiteText}
- Motorun önerdiği en iyi hamle: ${bestSan || playedSan}
${bestLineSan ? `- En iyi devam yolu: ${bestLineSan}` : ''}
${altLinesSummary ? `- Diğer motor alternatifleri: ${altLinesSummary}` : ''}
${mistakeArchetype ? `- Tespit edilen hata türü: ${mistakeArchetype}` : ''}
- Hamle öncesi FEN: ${fenBefore}
- Hamle sonrası FEN: ${fenAfter}

Yanıtta:
1. Oynanan hamlenin neden bu kategoride olduğunu (taktiksel/konumsal neden, şah güvenliği, taş geliştirme, merkez veya boşta kalan taş gibi) somut olarak açıkla.
2. Eğer oynanan hamle en iyi hamle değilse, ${bestSan} hamlesinin neyi daha iyi yaptığını veya hangi tehdidi karşıladığını anlat.
3. Doğrudan açıklama metniyle başla; başlık, markdown veya madde işareti kullanma.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: COACH_SYSTEM_INSTRUCTION,
      input: prompt,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error('EMPTY_RESPONSE');
    }

    res.json({ explanation: text });
  } catch (err) {
    console.error('explain-move error:', err);
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/coach/explain-retry', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const fen = sanitizeText(body.fen, 120);
    const userMoveSan = sanitizeText(body.userMoveSan, 20);
    const bestMoveSan = sanitizeText(body.bestMoveSan, 20);
    const userEvalText = sanitizeText(body.userEvalText, 20);
    const bestEvalText = sanitizeText(body.bestEvalText, 20);
    const originalBlunderSan = sanitizeText(body.originalBlunderSan, 20);
    const sideLabel = body.color === 'b' ? 'Siyah' : 'Beyaz';
    const bestLineSan = Array.isArray(body.bestLineSan)
      ? body.bestLineSan.slice(0, 5).map((x: unknown) => sanitizeText(x, 16)).join(' ')
      : '';

    if (!fen || !userMoveSan || !bestMoveSan) {
      res.status(400).json({ error: 'Eksik pozisyon bilgisi.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Oyuncu kendi maçında yaptığı ${originalBlunderSan} hatasını düzeltmeye çalışıyor (${sideLabel} oynuyor).
- Pozisyon FEN: ${fen}
- Oyuncunun az önce denediği hamle: ${userMoveSan} (Stockfish sonucu, Beyaz açısından: ${userEvalText})
- Motorun en iyi hamlesi: ${bestMoveSan} (Stockfish sonucu, Beyaz açısından: ${bestEvalText})
${bestLineSan ? `- En iyi devam yolu: ${bestLineSan}` : ''}

2-3 kısa ve cesaretlendirici cümleyle Türkçe olarak açıkla:
1. ${userMoveSan} hamlesinin neden tam olarak en iyi çözüm olmadığını (hangi tehdit veya fırsatı kaçırdığını) belirt.
2. Doğru hamlenin fikrine küçük bir ipucu ver (direkt cevabı bağırmadan ama öğretici şekilde).
Markdown veya liste kullanma.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: COACH_SYSTEM_INSTRUCTION,
      input: prompt,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error('EMPTY_RESPONSE');
    }

    res.json({ explanation: text });
  } catch (err) {
    console.error('explain-retry error:', err);
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/coach/game-report', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const gameSummary = body.gameSummary;
    if (!gameSummary || typeof gameSummary !== 'object') {
      res.status(400).json({ error: 'Geçersiz maç özeti verisi.' });
      return;
    }

    const ai = getAiClient();
    const historicalContext = Array.isArray(body.recurringPatterns) && body.recurringPatterns.length > 0
      ? `\nKullanıcının önceki maçlarında tekrarlayan hata örüntüleri:\n${body.recurringPatterns
          .slice(0, 5)
          .map((p: { label?: unknown; count?: unknown }) => `- ${sanitizeText(p.label, 80)}: ${sanitizeNumber(p.count)} kez`)
          .join('\n')}`
      : '\nKullanıcının henüz önceki maç geçmişi yok veya yeterli değil; yalnızca bu maça odaklan.';

    const prompt = `Aşağıdaki Stockfish analiz özetine dayanarak kapsamlı ama anlaşılır bir Türkçe maç sonu koçluk raporu oluştur.
Tüm veriler gerçek Stockfish motor sonuçlarıdır; sayı veya hamle uydurma.

Maç verileri:
${JSON.stringify(gameSummary).slice(0, 12000)}
${historicalContext}

Her alanı doğal, öğretici, samimi ve somut Türkçe cümlelerle doldur.
Özellikle:
- "threeLessons" dizisinde kullanıcının bir sonraki maçında hemen uygulayabileceği TAM 3 somut, özgün ders ver (klişe cümlelerden kaçın).
- "personalizedAdvice" alanında eğer önceki maçlardan tekrarlayan hata örüntüleri varsa bunları bu maçla ilişkilendirip özel antrenman önerisi ver.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: COACH_SYSTEM_INSTRUCTION,
      input: prompt,
      generation_config: { thinking_level: 'medium' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            generalSummary: { type: 'string', description: 'Genel maç değerlendirmesi (3-4 cümle)' },
            openingAssessment: { type: 'string', description: 'Açılış değerlendirmesi (2-3 cümle)' },
            middlegameAssessment: { type: 'string', description: 'Orta oyun değerlendirmesi (2-3 cümle)' },
            endgameAssessment: { type: 'string', description: 'Oyun sonu değerlendirmesi (2-3 cümle)' },
            biggestMistakeExplanation: { type: 'string', description: 'En büyük hatanın detaylı ama sade açıklaması' },
            threeLessons: {
              type: 'array',
              items: { type: 'string' },
              description: 'Bir sonraki maçta uygulanabilecek tam 3 somut ders',
            },
            kingSafetyNote: { type: 'string', description: 'Şah güvenliği değerlendirmesi (1-2 cümle)' },
            developmentNote: { type: 'string', description: 'Taş geliştirme değerlendirmesi (1-2 cümle)' },
            centerControlNote: { type: 'string', description: 'Merkez kontrolü değerlendirmesi (1-2 cümle)' },
            personalizedAdvice: { type: 'string', description: 'Geçmiş maçlara göre özel antrenman tavsiyesi' },
          },
          required: [
            'generalSummary',
            'openingAssessment',
            'middlegameAssessment',
            'endgameAssessment',
            'biggestMistakeExplanation',
            'threeLessons',
            'kingSafetyNote',
            'developmentNote',
            'centerControlNote',
            'personalizedAdvice',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new Error('EMPTY_RESPONSE');
    }

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const lessonsArr = Array.isArray(parsed.threeLessons)
      ? parsed.threeLessons.slice(0, 3).map((x) => sanitizeText(x, 300))
      : [];
    while (lessonsArr.length < 3) {
      lessonsArr.push('Hamle yapmadan önce rakibin son hamlesinin yarattığı tehdidi kısaca kontrol et.');
    }

    res.json({
      report: {
        generalSummary: sanitizeText(parsed.generalSummary, 1000),
        openingAssessment: sanitizeText(parsed.openingAssessment, 800),
        middlegameAssessment: sanitizeText(parsed.middlegameAssessment, 800),
        endgameAssessment: sanitizeText(parsed.endgameAssessment, 800),
        biggestMistakeExplanation: sanitizeText(parsed.biggestMistakeExplanation, 900),
        threeLessons: [lessonsArr[0], lessonsArr[1], lessonsArr[2]],
        kingSafetyNote: sanitizeText(parsed.kingSafetyNote, 500),
        developmentNote: sanitizeText(parsed.developmentNote, 500),
        centerControlNote: sanitizeText(parsed.centerControlNote, 500),
        personalizedAdvice: sanitizeText(parsed.personalizedAdvice, 700),
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('game-report error:', err);
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    const fallbackDist = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(path.join(distDir, 'index.html')) ? distDir : fallbackDist;
    app.use(express.static(staticDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API uç noktası bulunamadı.' });
        return;
      }
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Satranç Koçum sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});
