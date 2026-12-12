import * as SQLite from 'expo-sqlite';

export type PhraseCategory = 'workplace' | 'daily_life' | 'small_talk' | 'reactions';
export type PhraseTone = 'workplace' | 'casual' | 'formal';

export interface SeedPhrase {
  id: string;
  category: PhraseCategory;
  written: string;
  spoken: string;
  phonetic: string;
  logicTip: string;
  workplace: string;
  casual: string;
  formal: string;
  audioKey: string;
  isBookmarked: number;
  isMastered: number;
}

export function getPhraseVariant(
  phrase: Pick<SeedPhrase, 'spoken' | 'workplace' | 'casual' | 'formal'>,
  tone: PhraseTone
): string {
  if (tone === 'workplace') return phrase.workplace || phrase.spoken;
  if (tone === 'formal') return phrase.formal || phrase.spoken;
  return phrase.casual || phrase.spoken;
}

export const EXPANDED_PHRASE_PACK: Omit<SeedPhrase, 'isBookmarked' | 'isMastered'>[] = [
  {
    id: 'pk-001',
    category: 'workplace',
    written: 'What did you do?',
    spoken: 'Whadja do?',
    phonetic: '/wʌd.ʒə duː/',
    logicTip: 'When "did" and "you" pair, the "d" and "y" blend into a smooth "ja" sound.',
    workplace: 'What did you end up doing today?',
    casual: 'Whadja do?',
    formal: 'What did you do earlier today?',
    audioKey: 'pk-001'
  },
  {
    id: 'pk-002',
    category: 'workplace',
    written: 'What do you want to do?',
    spoken: 'Whaddya wanna do?',
    phonetic: '/wʌd.jə wɑː.nə duː/',
    logicTip: '"What do you" reduces to "whaddya" and "want to" softens into "wanna".',
    workplace: 'How would you like to proceed with this item?',
    casual: 'Whaddya wanna do?',
    formal: 'What would you prefer to do next?',
    audioKey: 'pk-002'
  },
  {
    id: 'pk-003',
    category: 'daily_life',
    written: 'Did you eat yet?',
    spoken: 'Jeet yet?',
    phonetic: '/dʒiːt jet/',
    logicTip: 'In rapid speech, "Did you" collapses entirely into the single sound "J".',
    workplace: 'Have you had a chance to grab lunch?',
    casual: 'Jeet yet?',
    formal: 'Have you eaten yet?',
    audioKey: 'pk-003'
  },
  {
    id: 'pk-004',
    category: 'daily_life',
    written: 'I am going to get a cup of coffee.',
    spoken: 'Imma get a cuppa coffee.',
    phonetic: '/ɪm.ə ɡɛt ə kʌp.ə kɑː.fi/',
    logicTip: '"I am going to" compresses to "Imma", and "cup of" reduces to "cuppa".',
    workplace: 'I am heading out to grab some coffee.',
    casual: 'Imma get a cuppa coffee.',
    formal: 'I think I will get a cup of coffee.',
    audioKey: 'pk-004'
  },
  {
    id: 'pk-005',
    category: 'small_talk',
    written: 'What are you going to do about it?',
    spoken: 'Whatcha gonna do bout it?',
    phonetic: '/wɑː.tʃə ɡɑː.nə duː baʊt ɪt/',
    logicTip: '"What are you" reduces to "whatcha", and "going to" turns into "gonna".',
    workplace: 'What is our strategy to resolve this issue?',
    casual: 'Whatcha gonna do bout it?',
    formal: 'How do you plan to handle this situation?',
    audioKey: 'pk-005'
  },
  {
    id: 'pk-006',
    category: 'reactions',
    written: "I don't know what to tell you.",
    spoken: "I dunno whut t' tell ya.",
    phonetic: '/aɪ dʌ.noʊ wʌt tə tɛl jə/',
    logicTip: '"Don't know" drops the "t" sound to become "dunno", and "you" softens to "ya".',
    workplace: 'I am not sure how to advise on this right now.',
    casual: "I dunno whut t' tell ya.",
    formal: 'I wish I had a better answer for you.',
    audioKey: 'pk-006'
  },
  {
    id: 'pk-007',
    category: 'workplace',
    written: 'I am going to send the report.',
    spoken: "I'm gonna send the report.",
    phonetic: '/aɪm ˈɡɑː.nə sɛnd ðə rɪˈpɔːrt/',
    logicTip: '"Going to" often reduces to "gonna" when speakers are moving quickly through plans.',
    workplace: "I'm gonna loop you in after I send the report.",
    casual: "I'm gonna send the report.",
    formal: 'I am going to send the report shortly.',
    audioKey: 'pk-007'
  },
  {
    id: 'pk-008',
    category: 'daily_life',
    written: 'Let me know when you arrive.',
    spoken: 'Lemme know when ya get here.',
    phonetic: '/ˈlɛm.i noʊ wɛn jə ɡɛt hɪr/',
    logicTip: '"Let me" softens to "lemme"; "you" becomes "ya" in casual check-ins.',
    workplace: 'Please let me know when you arrive.',
    casual: 'Lemme know when ya get here.',
    formal: 'Kindly inform me when you have arrived.',
    audioKey: 'pk-008'
  },
  {
    id: 'pk-009',
    category: 'small_talk',
    written: 'Did you see the game last night?',
    spoken: 'Didja see the game last night?',
    phonetic: '/ˈdɪd.dʒə siː ðə ɡeɪm læst naɪt/',
    logicTip: '"Did you" frequently links into "didja" in friendly conversation.',
    workplace: 'Did you happen to catch the game last night?',
    casual: 'Didja see the game last night?',
    formal: 'Were you able to watch the game last evening?',
    audioKey: 'pk-009'
  },
  {
    id: 'pk-010',
    category: 'reactions',
    written: 'You have got to be kidding me.',
    spoken: "Ya gotta be kiddin' me.",
    phonetic: '/jə ˈɡɑː.tə bi ˈkɪd.ɪn mi/',
    logicTip: '"You have got to" collapses to "ya gotta" with a softened final consonant on "kidding".',
    workplace: 'That outcome is hard to believe.',
    casual: "Ya gotta be kiddin' me.",
    formal: 'Surely you must be joking.',
    audioKey: 'pk-010'
  }
];

let dbInstance: SQLite.SQLiteDatabase | null = null;

export interface PracticeStats {
  masteredCount: number;
  totalCount: number;
  practicedToday: number;
  streakDays: number;
}

function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function previousLocalDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const prev = new Date(y, m - 1, d);
  prev.setDate(prev.getDate() - 1);
  return localDateKey(prev);
}

/** Local wall-clock timestamp (no UTC `Z`) so day filters match the device timezone. */
function localPracticeTimestamp(date = new Date()): string {
  const day = localDateKey(date);
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${day}T${h}:${min}:${s}.${ms}`;
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync('speakez_offline.db');
  }
  return dbInstance;
}

export async function seedLocalDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await getDatabase();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS phrases (
      id TEXT PRIMARY KEY NOT NULL,
      category TEXT NOT NULL,
      written TEXT NOT NULL,
      spoken TEXT NOT NULL,
      phonetic TEXT NOT NULL,
      logicTip TEXT,
      workplace TEXT,
      casual TEXT,
      formal TEXT,
      audioKey TEXT NOT NULL,
      isBookmarked INTEGER DEFAULT 0,
      isMastered INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS practice_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phrase_id TEXT NOT NULL,
      practiced_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  // Safe schema migration if upgrading from an earlier table version missing isMastered
  const tableInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(phrases);');
  const hasMasteredCol = tableInfo.some((col) => col.name === 'isMastered');
  if (!hasMasteredCol) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN isMastered INTEGER DEFAULT 0;');
  }

  await db.withTransactionAsync(async () => {
    for (const item of EXPANDED_PHRASE_PACK) {
      await db.runAsync(
        `INSERT INTO phrases (id, category, written, spoken, phonetic, logicTip, workplace, casual, formal, audioKey, isBookmarked, isMastered)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)
         ON CONFLICT(id) DO UPDATE SET
           category = excluded.category,
           written = excluded.written,
           spoken = excluded.spoken,
           phonetic = excluded.phonetic,
           logicTip = excluded.logicTip,
           workplace = excluded.workplace,
           casual = excluded.casual,
           formal = excluded.formal,
           audioKey = excluded.audioKey;`,
        [
          item.id,
          item.category,
          item.written,
          item.spoken,
          item.phonetic,
          item.logicTip,
          item.workplace,
          item.casual,
          item.formal,
          item.audioKey
        ]
      );
    }
  });

  return db;
}

export async function getPracticeStats(): Promise<PracticeStats> {
  const db = await getDatabase();
  const today = localDateKey();

  const counts = await db.getFirstAsync<{ mastered: number; total: number }>(
    `SELECT
       SUM(CASE WHEN isMastered = 1 THEN 1 ELSE 0 END) AS mastered,
       COUNT(*) AS total
     FROM phrases;`
  );

  const practicedTodayRow = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(*) AS c FROM practice_log WHERE practiced_at LIKE ?;`,
    [`${today}%`]
  );

  const meta = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'streak_days';`
  );
  const lastMeta = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'last_practice_date';`
  );

  let streakDays = meta ? Number(meta.value) || 0 : 0;
  const lastDate = lastMeta?.value ?? null;
  if (lastDate && lastDate !== today && lastDate !== previousLocalDateKey(today)) {
    streakDays = 0;
  }

  return {
    masteredCount: counts?.mastered ?? 0,
    totalCount: counts?.total ?? 0,
    practicedToday: practicedTodayRow?.c ?? 0,
    streakDays,
  };
}

export async function logPhrasePractice(phraseId: string): Promise<PracticeStats> {
  const db = await getDatabase();
  const today = localDateKey();
  const practicedAt = localPracticeTimestamp();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO practice_log (phrase_id, practiced_at) VALUES (?, ?);`,
      [phraseId, practicedAt]
    );

    const lastMeta = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM app_meta WHERE key = 'last_practice_date';`
    );
    const streakMeta = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM app_meta WHERE key = 'streak_days';`
    );

    const lastDate = lastMeta?.value ?? null;
    let streak = streakMeta ? Number(streakMeta.value) || 0 : 0;

    if (lastDate === today) {
      // same day — streak unchanged
    } else if (lastDate === previousLocalDateKey(today)) {
      streak += 1;
    } else {
      streak = 1;
    }

    await db.runAsync(
      `INSERT INTO app_meta (key, value) VALUES ('last_practice_date', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
      [today]
    );
    await db.runAsync(
      `INSERT INTO app_meta (key, value) VALUES ('streak_days', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
      [String(streak)]
    );
  });

  return getPracticeStats();
}
