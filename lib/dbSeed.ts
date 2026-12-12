import * as SQLite from 'expo-sqlite';
import { PHRASE_PACK_EXTENSION } from './phrasePackExtension';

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
  next_review_at: string | null;
  review_level: number;
  acceptable_variants: string | null;
  skill_tags: string | null;
}

export type PhrasePackItem = Omit<
  SeedPhrase,
  'isBookmarked' | 'isMastered' | 'next_review_at' | 'review_level' | 'acceptable_variants' | 'skill_tags'
> & {
  acceptableVariants?: string[];
  skillTags?: string[];
};

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function getPhraseDbVariants(phrase: SeedPhrase): string[] {
  const fromDb = parseJsonStringArray(phrase.acceptable_variants);
  const pool = [phrase.spoken, phrase.casual, phrase.workplace, phrase.formal, ...fromDb];
  return [...new Set(pool.map((s) => s.trim()).filter(Boolean))];
}

export const CATEGORY_UNLOCK: Record<
  PhraseCategory,
  { requires?: PhraseCategory; minMasteredInPrior: number }
> = {
  workplace: { minMasteredInPrior: 0 },
  daily_life: { requires: 'workplace', minMasteredInPrior: 4 },
  small_talk: { requires: 'daily_life', minMasteredInPrior: 4 },
  reactions: { requires: 'small_talk', minMasteredInPrior: 4 },
};

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlockedAt: string | null;
}

export interface AppSettings {
  dailyGoal: number;
  autoPlayModelAfterRecord: boolean;
  onboardingComplete: boolean;
}

export function getPhraseVariant(
  phrase: Pick<SeedPhrase, 'spoken' | 'workplace' | 'casual' | 'formal'>,
  tone: PhraseTone
): string {
  if (tone === 'workplace') return phrase.workplace || phrase.spoken;
  if (tone === 'formal') return phrase.formal || phrase.spoken;
  return phrase.casual || phrase.spoken;
}

const CORE_PHRASE_PACK: PhrasePackItem[] = [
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
  },
  {
    id: 'pk-011',
    category: 'workplace',
    written: 'I want to talk to you about the deadline.',
    spoken: 'I wanna talk t'ya bout the deadline.',
    phonetic: '/aɪ ˈwɑː.nə tɔːk tə jə baʊt ðə ˈdɛd.laɪn/',
    logicTip: '"Want to" becomes "wanna"; "talk to you" links into "talk t\'ya".',
    workplace: "I'd like to discuss the deadline with you.",
    casual: 'I wanna talk t\'ya bout the deadline.',
    formal: 'I would like to speak with you regarding the deadline.',
    audioKey: 'pk-011',
  },
  {
    id: 'pk-012',
    category: 'workplace',
    written: 'Could you give me a minute?',
    spoken: 'Couldja gimme a minute?',
    phonetic: '/ˈkʊd.dʒə ˈɡɪm.i ə ˈmɪn.ɪt/',
    logicTip: '"Could you" softens to "couldja"; "give me" collapses to "gimme".',
    workplace: 'Could you spare me a minute?',
    casual: 'Couldja gimme a minute?',
    formal: 'Might I have a brief moment of your time?',
    audioKey: 'pk-012',
  },
  {
    id: 'pk-013',
    category: 'workplace',
    written: 'I have got to run to a meeting.',
    spoken: "I gotta run t'a meetin'.",
    phonetic: '/aɪ ˈɡɑː.tə rʌn tə ˈmiː.tɪŋ/',
    logicTip: '"Have got to" is almost always "gotta" in fast speech.',
    workplace: 'I need to head into a meeting now.',
    casual: "I gotta run t'a meetin'.",
    formal: 'I must leave for a meeting shortly.',
    audioKey: 'pk-013',
  },
  {
    id: 'pk-014',
    category: 'workplace',
    written: 'What is going on with the project?',
    spoken: "What's goin' on with the project?",
    phonetic: '/wʌts ˈɡoʊ.ɪŋ ɑːn wɪð ðə ˈprɑː.dʒɛkt/',
    logicTip: '"What is" contracts to "what\'s"; final "g" on "-ing" often drops.',
    workplace: 'Can you update me on the project status?',
    casual: "What's goin' on with the project?",
    formal: 'What is the current status of the project?',
    audioKey: 'pk-014',
  },
  {
    id: 'pk-015',
    category: 'workplace',
    written: 'Let us sync up after lunch.',
    spoken: "Let's sync up after lunch.",
    phonetic: '/lets sɪŋk ʌp ˈæf.tər lʌntʃ/',
    logicTip: '"Let us" always contracts to "let\'s" in planning speech.',
    workplace: "Let's align after lunch.",
    casual: "Let's sync up after lunch.",
    formal: 'Shall we reconnect following lunch?',
    audioKey: 'pk-015',
  },
  {
    id: 'pk-016',
    category: 'workplace',
    written: 'I am not sure I agree with that.',
    spoken: "I'm not sure I agree with that.",
    phonetic: '/aɪm nɑːt ʃʊr aɪ əˈɡriː wɪð ðæt/',
    logicTip: '"I am" → "I\'m" is the default in conversational disagreement.',
    workplace: 'I am hesitant to agree with that approach.',
    casual: "I'm not sure I agree with that.",
    formal: 'I am not entirely convinced of that position.',
    audioKey: 'pk-016',
  },
  {
    id: 'pk-017',
    category: 'workplace',
    written: 'Can you send it to me by end of day?',
    spoken: 'Cancha send it t\'me by enda day?',
    phonetic: '/ˈkæn.tʃə sɛnd ɪt tə mi baɪ ˈɛn.də deɪ/',
    logicTip: '"Can you" → "cancha"; "end of" reduces to "enda".',
    workplace: 'Please send it to me by end of day.',
    casual: 'Cancha send it t\'me by enda day?',
    formal: 'Would you be able to send it to me by the end of the day?',
    audioKey: 'pk-017',
  },
  {
    id: 'pk-018',
    category: 'daily_life',
    written: 'What do you want for dinner?',
    spoken: 'Whaddya want fer dinner?',
    phonetic: '/ˈwʌd.jə wɑːnt fər ˈdɪn.ər/',
    logicTip: '"What do you" → "whaddya"; "for" often sounds like "fer".',
    workplace: 'What would everyone like for dinner?',
    casual: 'Whaddya want fer dinner?',
    formal: 'What would you prefer for dinner this evening?',
    audioKey: 'pk-018',
  },
  {
    id: 'pk-019',
    category: 'daily_life',
    written: 'I am going to pick up the kids.',
    spoken: "I'm gonna pick up the kids.",
    phonetic: '/aɪm ˈɡɑː.nə pɪk ʌp ðə kɪdz/',
    logicTip: 'Future plans compress with "gonna" and dropped "g" on "going".',
    workplace: 'I need to pick up the children.',
    casual: "I'm gonna pick up the kids.",
    formal: 'I will be picking up the children shortly.',
    audioKey: 'pk-019',
  },
  {
    id: 'pk-020',
    category: 'daily_life',
    written: 'Did you remember to lock the door?',
    spoken: 'Didja remember t\'lock the door?',
    phonetic: '/ˈdɪd.dʒə rɪˈmɛm.bər tə lɑːk ðə dɔːr/',
    logicTip: '"To lock" loses its vowel: "t\'lock".',
    workplace: 'Please confirm the door was locked.',
    casual: 'Didja remember t\'lock the door?',
    formal: 'Did you remember to lock the door?',
    audioKey: 'pk-020',
  },
  {
    id: 'pk-021',
    category: 'daily_life',
    written: 'I have got a lot of errands to run.',
    spoken: "I got a lotta errands t'run.",
    phonetic: '/aɪ ɡɑːt ə ˈlɑː.tə ˈɛr.ənz tə rʌn/',
    logicTip: '"Have" drops; "lot of" → "lotta".',
    workplace: 'I have several errands to complete.',
    casual: "I got a lotta errands t'run.",
    formal: 'I have many errands to attend to today.',
    audioKey: 'pk-021',
  },
  {
    id: 'pk-022',
    category: 'daily_life',
    written: 'We should probably leave pretty soon.',
    spoken: 'We should prolly leave pretty soon.',
    phonetic: '/wi ʃʊd ˈprɑː.li liv ˈprɪt.i sun/',
    logicTip: '"Probably" routinely reduces to "prolly" in casual plans.',
    workplace: 'We should plan to depart shortly.',
    casual: 'We should prolly leave pretty soon.',
    formal: 'We ought to leave fairly soon.',
    audioKey: 'pk-022',
  },
  {
    id: 'pk-023',
    category: 'daily_life',
    written: 'I am kind of tired today.',
    spoken: "I'm kinda tired today.",
    phonetic: '/aɪm ˈkaɪn.də taɪərd təˈdeɪ/',
    logicTip: '"Kind of" → "kinda" is extremely common.',
    workplace: 'I am a bit fatigued today.',
    casual: "I'm kinda tired today.",
    formal: 'I am somewhat tired today.',
    audioKey: 'pk-023',
  },
  {
    id: 'pk-024',
    category: 'daily_life',
    written: 'Let me grab my jacket real quick.',
    spoken: 'Lemme grab my jacket real quick.',
    phonetic: '/ˈlɛm.i ɡræb maɪ ˈdʒæk.ɪt riːl kwɪk/',
    logicTip: '"Let me" → "lemme" before quick actions.',
    workplace: 'Allow me a moment to retrieve my jacket.',
    casual: 'Lemme grab my jacket real quick.',
    formal: 'Permit me to fetch my jacket briefly.',
    audioKey: 'pk-024',
  },
  {
    id: 'pk-025',
    category: 'daily_life',
    written: 'Do you want to come with us?',
    spoken: 'D\'ya wanna come with us?',
    phonetic: '/dʒə ˈwɑː.nə kʌm wɪð ʌs/',
    logicTip: '"Do you" → "d\'ya" invites sound friendly, not stiff.',
    workplace: 'Would you like to join us?',
    casual: 'D\'ya wanna come with us?',
    formal: 'Would you care to accompany us?',
    audioKey: 'pk-025',
  },
  {
    id: 'pk-026',
    category: 'small_talk',
    written: 'How is it going?',
    spoken: "How's it goin'?",
    phonetic: '/haʊz ɪt ˈɡoʊ.ɪn/',
    logicTip: 'The classic greeting drops sounds and links "is" to "it".',
    workplace: 'How are things progressing?',
    casual: "How's it goin'?",
    formal: 'How are you doing today?',
    audioKey: 'pk-026',
  },
  {
    id: 'pk-027',
    category: 'small_talk',
    written: 'What have you been up to?',
    spoken: 'Whatcha been up to?',
    phonetic: '/ˈwɑː.tʃə bɪn ʌp tu/',
    logicTip: '"What have you" → "whatcha" is a staple small-talk reduction.',
    workplace: 'What have you been working on lately?',
    casual: 'Whatcha been up to?',
    formal: 'What have you been occupied with recently?',
    audioKey: 'pk-027',
  },
  {
    id: 'pk-028',
    category: 'small_talk',
    written: 'That sounds like a lot of fun.',
    spoken: 'That sounds like a lotta fun.',
    phonetic: '/ðæt saʊndz laɪk ə ˈlɑː.tə fʌn/',
    logicTip: '"Lot of" → "lotta" before nouns like fun, work, stuff.',
    workplace: 'That sounds quite enjoyable.',
    casual: 'That sounds like a lotta fun.',
    formal: 'That sounds tremendously enjoyable.',
    audioKey: 'pk-028',
  },
  {
    id: 'pk-029',
    category: 'small_talk',
    written: 'I have not seen you in forever.',
    spoken: "I haven't seen ya in forever.",
    phonetic: '/aɪ ˈhæv.ənt sin jə ɪn fəˈrɛv.ər/',
    logicTip: '"You" → "ya" after consonants in warm reunions.',
    workplace: 'It has been quite some time.',
    casual: "I haven't seen ya in forever.",
    formal: 'It has been a very long time since we last met.',
    audioKey: 'pk-029',
  },
  {
    id: 'pk-030',
    category: 'small_talk',
    written: 'We should hang out sometime soon.',
    spoken: 'We should hang out some time soon.',
    phonetic: '/wi ʃʊd hæŋ aʊt sʌm taɪm sun/',
    logicTip: 'Stress stays on content words; function words shrink.',
    workplace: 'We should connect outside of work soon.',
    casual: 'We should hang out some time soon.',
    formal: 'We should arrange to meet again soon.',
    audioKey: 'pk-030',
  },
  {
    id: 'pk-031',
    category: 'small_talk',
    written: 'Tell me about your weekend.',
    spoken: 'Tell me boutcher weekend.',
    phonetic: '/tɛl mi baʊt.tʃər ˈwiːk.ɛnd/',
    logicTip: '"About your" can link into "boutcher" in fast chat.',
    workplace: 'How was your weekend?',
    casual: 'Tell me boutcher weekend.',
    formal: 'Please tell me about your weekend.',
    audioKey: 'pk-031',
  },
  {
    id: 'pk-032',
    category: 'reactions',
    written: 'No way, that is amazing!',
    spoken: 'No way, that\'s amazing!',
    phonetic: '/noʊ weɪ ðæts əˈmeɪ.zɪŋ/',
    logicTip: 'Excitement speeds up contractions like "that is" → "that\'s".',
    workplace: 'That outcome is remarkable.',
    casual: 'No way, that\'s amazing!',
    formal: 'That is truly impressive.',
    audioKey: 'pk-032',
  },
  {
    id: 'pk-033',
    category: 'reactions',
    written: 'I cannot believe that happened.',
    spoken: "I can't believe that happened.",
    phonetic: '/aɪ kænt bɪˈliv ðæt ˈhæp.ənd/',
    logicTip: '"Cannot" → "can\'t" carries the disbelief stress.',
    workplace: 'That result is hard to accept.',
    casual: "I can't believe that happened.",
    formal: 'I find it difficult to believe that occurred.',
    audioKey: 'pk-033',
  },
  {
    id: 'pk-034',
    category: 'reactions',
    written: 'That is exactly what I was thinking.',
    spoken: "That's exactly what I was thinkin'.",
    phonetic: '/ðæts ɪɡˈzækt.li wʌt aɪ wəz ˈθɪŋ.kɪn/',
    logicTip: 'Agreement phrases drop final consonants on "-ing".',
    workplace: 'That aligns with my view as well.',
    casual: "That's exactly what I was thinkin'.",
    formal: 'That is precisely what I was thinking.',
    audioKey: 'pk-034',
  },
  {
    id: 'pk-035',
    category: 'reactions',
    written: 'Oh my gosh, you are kidding.',
    spoken: 'Oh my gosh, yer kiddin\'.',
    phonetic: '/oʊ maɪ ɡɑːʃ jər ˈkɪd.ɪn/',
    logicTip: '"You are" → "yer" in exclamations sounds natural, not sloppy.',
    workplace: 'Surely that cannot be serious.',
    casual: 'Oh my gosh, yer kiddin\'.',
    formal: 'You must be joking.',
    audioKey: 'pk-035',
  },
];

export const EXPANDED_PHRASE_PACK: PhrasePackItem[] = [...CORE_PHRASE_PACK, ...PHRASE_PACK_EXTENSION];

const REVIEW_INTERVAL_DAYS = [1, 2, 4, 7, 14, 30] as const;

const ACHIEVEMENT_CATALOG: { id: string; title: string; description: string }[] = [
  { id: 'first_lesson', title: 'First rep', description: 'Finish one full phrase practice.' },
  { id: 'streak_3', title: 'On a roll', description: 'Reach a 3-day practice streak.' },
  { id: 'streak_7', title: 'Week warrior', description: 'Reach a 7-day practice streak.' },
  { id: 'mastered_5', title: 'Five down', description: 'Mark 5 phrases as mastered.' },
  { id: 'mastered_15', title: 'Reduction pro', description: 'Mark 15 phrases as mastered.' },
  { id: 'daily_goal', title: 'Daily goal', description: 'Hit your daily lesson goal.' },
  { id: 'review_due_clear', title: 'Caught up', description: 'Clear all review-due phrases in one day.' },
  { id: 'daily_challenge', title: 'Challenge ace', description: 'Complete today’s daily challenge phrase.' },
  { id: 'mastered_30', title: 'Half deck', description: 'Mark 30 phrases as mastered.' },
];

let dbInstance: SQLite.SQLiteDatabase | null = null;

export interface PracticeStats {
  masteredCount: number;
  totalCount: number;
  practicedToday: number;
  lessonsToday: number;
  streakDays: number;
  reviewDueCount: number;
  dailyGoal: number;
  dailyGoalMet: boolean;
}

export function localDateKey(date = new Date()): string {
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

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync('speakez_offline.db');
  }
  return dbInstance;
}

function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return localDateKey(dt);
}

async function ensurePhraseColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const tableInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(phrases);');
  const names = new Set(tableInfo.map((col) => col.name));
  if (!names.has('isMastered')) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN isMastered INTEGER DEFAULT 0;');
  }
  if (!names.has('next_review_at')) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN next_review_at TEXT;');
  }
  if (!names.has('review_level')) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN review_level INTEGER DEFAULT 0;');
  }
  if (!names.has('acceptable_variants')) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN acceptable_variants TEXT;');
  }
  if (!names.has('skill_tags')) {
    await db.execAsync('ALTER TABLE phrases ADD COLUMN skill_tags TEXT;');
  }
}

async function ensureDefaultMeta(db: SQLite.SQLiteDatabase): Promise<void> {
  const defaults: Record<string, string> = {
    daily_goal: '5',
    auto_play_model: '1',
    onboarding_complete: '0',
  };
  for (const [key, value] of Object.entries(defaults)) {
    await db.runAsync(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO NOTHING;`,
      [key, value]
    );
  }
}

async function seedAchievementRows(db: SQLite.SQLiteDatabase): Promise<void> {
  for (const item of ACHIEVEMENT_CATALOG) {
    await db.runAsync(
      `INSERT INTO achievements (id, title, description, unlocked_at)
       VALUES (?, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description;`,
      [item.id, item.title, item.description]
    );
  }
}

export async function getAppSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM app_meta WHERE key IN ('daily_goal', 'auto_play_model', 'onboarding_complete');`
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    dailyGoal: Math.max(1, Number(map.get('daily_goal')) || 5),
    autoPlayModelAfterRecord: map.get('auto_play_model') !== '0',
    onboardingComplete: map.get('onboarding_complete') === '1',
  };
}

export async function setAppMeta(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value]
  );
}

export async function getAchievements(): Promise<Achievement[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    description: string;
    unlocked_at: string | null;
  }>(`SELECT id, title, description, unlocked_at FROM achievements ORDER BY id ASC;`);
  return (rows ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    unlockedAt: r.unlocked_at,
  }));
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
      isMastered INTEGER DEFAULT 0,
      next_review_at TEXT,
      review_level INTEGER DEFAULT 0,
      acceptable_variants TEXT,
      skill_tags TEXT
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
    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      unlocked_at TEXT
    );
  `);

  await ensurePhraseColumns(db);
  await ensureDefaultMeta(db);
  await seedAchievementRows(db);

  await db.withTransactionAsync(async () => {
    for (const item of EXPANDED_PHRASE_PACK) {
      const variantsJson = JSON.stringify(item.acceptableVariants ?? []);
      const tagsJson = JSON.stringify(item.skillTags ?? ['reductions']);
      await db.runAsync(
        `INSERT INTO phrases (id, category, written, spoken, phonetic, logicTip, workplace, casual, formal, audioKey, isBookmarked, isMastered, next_review_at, review_level, acceptable_variants, skill_tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           category = excluded.category,
           written = excluded.written,
           spoken = excluded.spoken,
           phonetic = excluded.phonetic,
           logicTip = excluded.logicTip,
           workplace = excluded.workplace,
           casual = excluded.casual,
           formal = excluded.formal,
           audioKey = excluded.audioKey,
           acceptable_variants = excluded.acceptable_variants,
           skill_tags = excluded.skill_tags;`,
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
          item.audioKey,
          variantsJson,
          tagsJson,
        ]
      );
    }
  });

  await ensureDailyChallengePhrase(db);
  return db;
}

export async function getMasteredCountByCategory(): Promise<Record<PhraseCategory, number>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ category: PhraseCategory; c: number }>(
    `SELECT category, SUM(CASE WHEN isMastered = 1 THEN 1 ELSE 0 END) AS c FROM phrases GROUP BY category;`
  );
  const map: Record<PhraseCategory, number> = {
    workplace: 0,
    daily_life: 0,
    small_talk: 0,
    reactions: 0,
  };
  for (const row of rows ?? []) {
    map[row.category] = row.c ?? 0;
  }
  return map;
}

export function isCategoryUnlocked(
  category: PhraseCategory,
  masteredByCategory: Record<PhraseCategory, number>
): boolean {
  const rule = CATEGORY_UNLOCK[category];
  if (!rule.requires) return true;
  return (masteredByCategory[rule.requires] ?? 0) >= rule.minMasteredInPrior;
}

async function listUnlockedPhraseIds(
  db: SQLite.SQLiteDatabase,
  masteredByCategory: Record<PhraseCategory, number>
): Promise<string[]> {
  const rows = await db.getAllAsync<{ id: string; category: PhraseCategory }>(
    `SELECT id, category FROM phrases ORDER BY id ASC;`
  );
  return (rows ?? [])
    .filter((r) => isCategoryUnlocked(r.category, masteredByCategory))
    .map((r) => r.id);
}

export async function ensureDailyChallengePhrase(db?: SQLite.SQLiteDatabase): Promise<string | null> {
  const conn = db ?? (await getDatabase());
  const today = localDateKey();
  const dateRow = await conn.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'daily_challenge_date';`
  );
  const phraseRow = await conn.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'daily_challenge_phrase_id';`
  );
  if (dateRow?.value === today && phraseRow?.value) {
    return phraseRow.value;
  }

  const mastered = await getMasteredCountByCategory();
  const candidates = await listUnlockedPhraseIds(conn, mastered);
  if (candidates.length === 0) return null;

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  await conn.runAsync(
    `INSERT INTO app_meta (key, value) VALUES ('daily_challenge_date', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [today]
  );
  await conn.runAsync(
    `INSERT INTO app_meta (key, value) VALUES ('daily_challenge_phrase_id', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [pick]
  );
  return pick;
}

export async function getDailyChallengePhraseId(): Promise<string | null> {
  const db = await getDatabase();
  return ensureDailyChallengePhrase(db);
}

export async function markDailyChallengeComplete(phraseId: string): Promise<void> {
  const db = await getDatabase();
  const today = localDateKey();
  const target = await getDailyChallengePhraseId();
  if (target !== phraseId) return;
  await db.runAsync(
    `INSERT INTO app_meta (key, value) VALUES ('daily_challenge_done_date', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [today]
  );
  await unlockAchievementIfNeeded('daily_challenge');
}

export function isPhraseReviewDue(phrase: Pick<SeedPhrase, 'next_review_at'>, today = localDateKey()): boolean {
  if (!phrase.next_review_at) return true;
  return phrase.next_review_at <= today;
}

async function countReviewDue(db: SQLite.SQLiteDatabase, today: string): Promise<number> {
  const mastered = await getMasteredCountByCategory();
  const rows = await db.getAllAsync<{ category: PhraseCategory; next_review_at: string | null }>(
    `SELECT category, next_review_at FROM phrases;`
  );
  return (rows ?? []).filter(
    (row) =>
      isCategoryUnlocked(row.category, mastered) &&
      isPhraseReviewDue({ next_review_at: row.next_review_at }, today)
  ).length;
}

export async function syncMasteryReviewState(phraseId: string, isMastered: number): Promise<void> {
  const db = await getDatabase();
  const today = localDateKey();
  if (isMastered === 1) {
    await db.runAsync(
      `UPDATE phrases SET next_review_at = ?, review_level = CASE WHEN review_level < 3 THEN 3 ELSE review_level END WHERE id = ?;`,
      [addDaysToDateKey(today, REVIEW_INTERVAL_DAYS[3]), phraseId]
    );
    return;
  }
  await db.runAsync(
    `UPDATE phrases SET next_review_at = NULL, review_level = 0 WHERE id = ?;`,
    [phraseId]
  );
}

export async function advancePhraseReviewSchedule(phraseId: string): Promise<void> {
  const db = await getDatabase();
  const today = localDateKey();
  const phrase = await db.getFirstAsync<{ review_level: number; isMastered: number }>(
    `SELECT review_level, isMastered FROM phrases WHERE id = ?;`,
    [phraseId]
  );
  if (!phrase) return;

  const nextLevel = Math.min(
    REVIEW_INTERVAL_DAYS.length - 1,
    (phrase.review_level ?? 0) + 1
  );
  const days = phrase.isMastered === 1 ? REVIEW_INTERVAL_DAYS[nextLevel] : REVIEW_INTERVAL_DAYS[Math.min(nextLevel, 3)];

  await db.runAsync(
    `UPDATE phrases SET review_level = ?, next_review_at = ? WHERE id = ?;`,
    [nextLevel, addDaysToDateKey(today, days), phraseId]
  );
}

export async function unlockAchievementIfNeeded(id: string): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ unlocked_at: string | null }>(
    `SELECT unlocked_at FROM achievements WHERE id = ?;`,
    [id]
  );
  if (!row || row.unlocked_at) return false;
  const stamp = localDateKey() + 'T12:00:00.000Z';
  await db.runAsync(`UPDATE achievements SET unlocked_at = ? WHERE id = ?;`, [stamp, id]);
  return true;
}

export async function evaluateAchievements(stats: PracticeStats): Promise<string[]> {
  const unlockedTitles: string[] = [];
  const checks: [string, boolean][] = [
    ['first_lesson', stats.lessonsToday >= 1],
    ['streak_3', stats.streakDays >= 3],
    ['streak_7', stats.streakDays >= 7],
    ['mastered_5', stats.masteredCount >= 5],
    ['mastered_15', stats.masteredCount >= 15],
    ['mastered_30', stats.masteredCount >= 30],
    ['daily_goal', stats.dailyGoalMet],
    ['review_due_clear', stats.reviewDueCount === 0 && stats.totalCount > 0],
  ];
  for (const [id, ok] of checks) {
    if (!ok || !(await unlockAchievementIfNeeded(id))) continue;
    const def = ACHIEVEMENT_CATALOG.find((item) => item.id === id);
    unlockedTitles.push(def?.title ?? id);
  }
  return unlockedTitles;
}

export interface PracticeLogResult {
  stats: PracticeStats;
  newBadgeTitles: string[];
}

export async function getPracticeStats(): Promise<PracticeStats> {
  const db = await getDatabase();
  const today = localDateKey();
  const settings = await getAppSettings();

  const counts = await db.getFirstAsync<{ mastered: number; total: number }>(
    `SELECT
       SUM(CASE WHEN isMastered = 1 THEN 1 ELSE 0 END) AS mastered,
       COUNT(*) AS total
     FROM phrases;`
  );

  const practicedTodayRow = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(*) AS c FROM practice_log WHERE practiced_at = ?;`,
    [today]
  );

  const lessonsTodayRow = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(DISTINCT phrase_id) AS c FROM practice_log WHERE practiced_at = ?;`,
    [today]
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

  const lessonsToday = lessonsTodayRow?.c ?? 0;
  const reviewDueCount = await countReviewDue(db, today);

  return {
    masteredCount: counts?.mastered ?? 0,
    totalCount: counts?.total ?? 0,
    practicedToday: practicedTodayRow?.c ?? 0,
    lessonsToday,
    streakDays,
    reviewDueCount,
    dailyGoal: settings.dailyGoal,
    dailyGoalMet: lessonsToday >= settings.dailyGoal,
  };
}

export async function logPhrasePractice(phraseId: string): Promise<PracticeLogResult> {
  const db = await getDatabase();
  const today = localDateKey();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO practice_log (phrase_id, practiced_at) VALUES (?, ?);`,
      [phraseId, today]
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

  await advancePhraseReviewSchedule(phraseId);
  const stats = await getPracticeStats();
  const newBadgeTitles = await evaluateAchievements(stats);
  return { stats, newBadgeTitles };
}
