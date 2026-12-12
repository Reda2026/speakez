import * as SQLite from 'expo-sqlite';

export type PhraseCategory = 'workplace' | 'daily_life' | 'small_talk' | 'reactions';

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
  }
];

let dbInstance: SQLite.SQLiteDatabase | null = null;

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
