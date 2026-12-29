import type { AnalyzedGame, GameReportAI, MistakePracticeRecord } from '../types/chess';

const DB_NAME = 'satranc-kocum-db';
const DB_VERSION = 1;
const GAMES_STORE = 'games';
const PRACTICE_STORE = 'mistakePractice';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Tarayıcınız kalıcı yerel depolamayı (IndexedDB) desteklemiyor.'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(GAMES_STORE)) {
        const store = db.createObjectStore(GAMES_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(PRACTICE_STORE)) {
        db.createObjectStore(PRACTICE_STORE, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB açılamadı.'));
  });
  return dbPromise;
}

export async function saveGame(game: AnalyzedGame): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GAMES_STORE, 'readwrite');
    tx.objectStore(GAMES_STORE).put(game);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Maç kaydedilemedi.'));
  });
}

export async function getAllGames(): Promise<AnalyzedGame[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GAMES_STORE, 'readonly');
    const req = tx.objectStore(GAMES_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as AnalyzedGame[]) ?? [];
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('Kayıtlı maçlar okunamadı.'));
  });
}

export async function deleteGame(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GAMES_STORE, PRACTICE_STORE], 'readwrite');
    tx.objectStore(GAMES_STORE).delete(id);
    const pStore = tx.objectStore(PRACTICE_STORE);
    const cursorReq = pStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      const val = cursor.value as MistakePracticeRecord;
      if (val.gameId === id) {
        cursor.delete();
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Maç silinemedi.'));
  });
}

export async function updateMoveExplanation(
  gameId: string,
  ply: number,
  explanation: string
): Promise<AnalyzedGame | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GAMES_STORE, 'readwrite');
    const store = tx.objectStore(GAMES_STORE);
    const getReq = store.get(gameId);
    let updated: AnalyzedGame | null = null;
    getReq.onsuccess = () => {
      const game = getReq.result as AnalyzedGame | undefined;
      if (!game) return;
      const move = game.moves.find((m) => m.ply === ply);
      if (move) {
        move.aiExplanation = explanation;
        store.put(game);
        updated = game;
      }
    };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Açıklama kaydedilemedi.'));
  });
}

export async function updateGameAIReport(
  gameId: string,
  report: GameReportAI
): Promise<AnalyzedGame | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GAMES_STORE, 'readwrite');
    const store = tx.objectStore(GAMES_STORE);
    const getReq = store.get(gameId);
    let updated: AnalyzedGame | null = null;
    getReq.onsuccess = () => {
      const game = getReq.result as AnalyzedGame | undefined;
      if (!game) return;
      game.aiReport = report;
      store.put(game);
      updated = game;
    };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('Rapor kaydedilemedi.'));
  });
}

export async function savePracticeRecord(record: MistakePracticeRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PRACTICE_STORE, 'readwrite');
    tx.objectStore(PRACTICE_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Çalışma kaydı güncellenemedi.'));
  });
}

export async function getAllPracticeRecords(): Promise<Record<string, MistakePracticeRecord>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PRACTICE_STORE, 'readonly');
    const req = tx.objectStore(PRACTICE_STORE).getAll();
    req.onsuccess = () => {
      const map: Record<string, MistakePracticeRecord> = {};
      for (const r of (req.result as MistakePracticeRecord[]) ?? []) {
        map[r.key] = r;
      }
      resolve(map);
    };
    req.onerror = () => reject(req.error ?? new Error('Çalışma kayıtları okunamadı.'));
  });
}
