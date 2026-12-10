// Shared text utilities for the lane assistants (restaurant, real estate, gym).
// Dependency-free; nothing here knows about a specific trade.
// Language handling and typo tolerance are carried over from the clinic assistant.

const AR_RE = /[\u0600-\u06FF]/;
const isArabic = (t) => AR_RE.test(t || '');

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
const westernDigits = (s) => (s || '').replace(/[٠-٩]/g, (d) => AR_DIGITS[d]);

function norm(text) {
  return westernDigits(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[’‘]/g, "'")
    .replace(/[؟،؛]/g, ' ')
    .trim();
}

function tokens(n) {
  n = n.replace(/([\u0600-\u06FF])([a-z0-9])/g, '$1 $2').replace(/([a-z0-9])([\u0600-\u06FF])/g, '$1 $2');
  return n.split(/[^a-z0-9\u0600-\u06FF]+/).filter(Boolean);
}

// typo tolerance for longer Latin keywords ("reservaton", "apartmnt", "memebership")
function fuzzyEq(a, b) {
  const max = b.length >= 9 ? 2 : 1;
  if (Math.abs(a.length - b.length) > max) return false;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length] <= max;
}

// Short words match whole tokens only ("hi" never fires inside "this");
// Latin words match at a token start; Arabic keywords match as substrings.
function matches(n, toks, w) {
  w = norm(w);
  if (!w) return false;
  if (w.includes(' ')) {
    if (/^[a-z0-9 '\-.]+$/.test(w)) return new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(n);
    return n.includes(w);
  }
  const latin = /^[a-z0-9'\-.]+$/.test(w);
  if (w.length <= 3) {
    if (latin) return toks.includes(w);
    return toks.includes(w) || toks.includes('و' + w) || toks.includes('ف' + w);
  }
  if (latin) return toks.some((t) => t.startsWith(w) || (w.length >= 6 && t.length >= 5 && fuzzyEq(t.slice(0, w.length + 1), w)));
  return n.includes(w);
}

function hasAny(text, words) {
  const n = norm(text);
  const toks = tokens(n);
  return (words || []).some((w) => matches(n, toks, w));
}

const pick = (arr, seed) => arr[Math.abs(seed || 0) % arr.length];
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const PHONE_RE = /(\+?\d[\d\s\-]{6,}\d)/;
function extractPhone(text) {
  const m = westernDigits(text).match(PHONE_RE);
  if (!m) return null;
  const digits = m[1].replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  return m[1].replace(/\s+/g, '').trim();
}
const stripPhone = (text) => westernDigits(text).replace(PHONE_RE, ' ');
const TIMEISH = /[0-9٠-٩]|صباح|مساء|ظهر|عصر|ليل|الصبح|بعد الضهر|morning|evening|noon|night|tomorrow|today|بكره|بكرة|النهارده|الجمعة|الجمعه|السبت|الاحد|الاثنين|الاتنين|الثلاثاء|التلات|الاربعاء|الاربع|الخميس/i;
function bareNameOk(text) {
  const t = cleanName(stripPhone(text));
  if (!t || t.length < 2 || t.split(' ').length > 4) return false;
  if (questionLike(t) || NOT_A_NAME.test(t)) return false;
  if (TIMEISH.test(text)) return false;
  return true;
}
const phoneOnly = (text) => !!extractPhone(text) && stripPhone(text).replace(/[^\p{L}\d]/gu, '').length === 0;

const DAY_WORDS = [
  'today', 'tomorrow', 'tonight', 'day after tomorrow', 'next week', 'this week', 'weekend',
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
  'sun', 'mon', 'tue', 'tues', 'wed', 'thu', 'thur', 'thurs', 'fri', 'sat',
  'بعد بكره', 'بعد بكرة', 'النهارده', 'النهاردة', 'انهارده', 'بكره', 'بكرة', 'الاسبوع الجاي', 'الاسبوع الجايه',
  'bokra', 'bukra', 'bokrah', 'alnaharda', 'elnaharda', 'enharda', 'elnaharda',
  'السبت', 'الاحد', 'الاثنين', 'الاتنين', 'الثلاثاء', 'التلات', 'الاربعاء', 'الاربع', 'الخميس', 'الجمعه', 'الجمعة',
];
function extractDay(text) {
  const t = norm(stripPhone(text));
  const toks = tokens(t);
  for (const d of [...DAY_WORDS].sort((a, b) => b.length - a.length)) if (matches(t, toks, d)) return d;
  const m = t.match(/\b(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?\b/);
  return m ? m[0] : null;
}

const WEEKDAY = {
  saturday: 6, sat: 6, السبت: 6,
  sunday: 0, sun: 0, الاحد: 0,
  monday: 1, mon: 1, الاثنين: 1, الاتنين: 1,
  tuesday: 2, tue: 2, tues: 2, الثلاثاء: 2, التلات: 2,
  wednesday: 3, wed: 3, الاربعاء: 3, الاربع: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, الخميس: 4,
  friday: 5, fri: 5, الجمعه: 5, الجمعة: 5,
};
// A pinned clock for the test suites. Set T5VS_NOW (an ISO timestamp) and every day-of-week
// rule resolves against that date instead of today, so the suites do not depend on what day
// they are run. Unset in production, so the live demo always uses the real date.
const PINNED_NOW = (() => {
  const raw = process.env.T5VS_NOW;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
})();
function nowDate() { return PINNED_NOW ? new Date(PINNED_NOW) : new Date(); }

// 0 = Sunday ... 6 = Saturday, or null when the day cannot be resolved
function weekdayOf(day, now) {
  if (!day) return null;
  const d = norm(day);
  if (WEEKDAY[d] !== undefined) return WEEKDAY[d];
  const base = now instanceof Date ? now : nowDate();
  if (/^(today|النهارده|النهاردة|انهارده)$/.test(d)) return base.getDay();
  if (/^(tomorrow|بكره|بكرة)$/.test(d)) return (base.getDay() + 1) % 7;
  return null;
}

const TIME_RE = /(?:at|الساعه|ساعه|@)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m|p\.m|ص|م|صباحا|مساء|ظهرا|عصرا|بالليل|الصبح|الضهر|العصر|المغرب)?/g;
const TIME_WORDS = /\b(morning|afternoon|evening|noon|night|midnight)\b|الصبح|صباحا|بعد الضهر|الضهر|العصر|بالليل|المغرب|مساء|الليل/;
function extractTimeText(text) {
  const t = norm(stripPhone(text));
  TIME_RE.lastIndex = 0;
  let m;
  while ((m = TIME_RE.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 10), m.index);
    if (m[3] || m[2] || /(?:at|الساعه|ساعه|@)\s*$/.test(before)) return m[0].trim().replace(/^(at|@)\s*/, '');
  }
  const w = t.match(TIME_WORDS);
  return w ? w[0] : null;
}
// Parsed 24h clock. A bare 1-11 with no marker is read as afternoon or evening,
// which is what a table, a viewing or a gym session usually means.
function parseTime(text) {
  const t = norm(stripPhone(text));
  TIME_RE.lastIndex = 0;
  let m;
  while ((m = TIME_RE.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 10), m.index);
    const hasPrefix = /(?:at|الساعه|ساعه|@)\s*$/.test(before);
    const marker = (m[3] || '').toLowerCase();
    if (!(marker || m[2] || hasPrefix)) continue;
    let hh = Number(m[1]);
    const mm = m[2] ? Number(m[2]) : 0;
    if (hh > 24 || mm > 59) return null;
    const pm = /^(pm|p\.m|م|مساء|ظهرا|عصرا|بالليل|العصر|الضهر|المغرب)/.test(marker);
    const am = !pm && /^(am|a\.m|ص|صباحا|الصبح)/.test(marker);
    if (pm && hh < 12) hh += 12;
    if (am && hh === 12) hh = 0;
    if (!marker && hh >= 1 && hh <= 11) hh += 12;
    if (hh === 24) hh = 0;
    return { hh, mm };
  }
  const w = t.match(TIME_WORDS);
  if (w) {
    const s = w[0];
    if (/morning|الصبح|صباحا/.test(s)) return { hh: 10, mm: 0 };
    if (/noon|الضهر/.test(s)) return { hh: 13, mm: 0 };
    if (/afternoon|العصر/.test(s)) return { hh: 16, mm: 0 };
    if (/evening|المغرب/.test(s)) return { hh: 19, mm: 0 };
    if (/night|midnight|بالليل|مساء|الليل/.test(s)) return { hh: 21, mm: 0 };
  }
  return null;
}
const arDigits = (s) => String(s).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const fmtTime = (t, ar) => {
  const h12 = t.hh % 12 === 0 ? 12 : t.hh % 12;
  const suffix = ar ? (t.hh >= 12 ? 'م' : 'ص') : t.hh >= 12 ? 'PM' : 'AM';
  const out = `${h12}:${String(t.mm).padStart(2, '0')} ${suffix}`;
  return ar ? arDigits(out) : out;
};
const minutes = (t) => t.hh * 60 + t.mm;
const fromMinutes = (m) => ({ hh: Math.floor(m / 60), mm: m % 60 });

function cleanName(s) {
  return (s || '').replace(/[\d،,.!؟?:;()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
}
const questionLike = (s) => /[؟?]/.test(s) || hasAny(s, ['بكام', 'ازاي', 'فين', 'ليه', 'how', 'what', 'where', 'when', 'why', 'do you', 'can i']);
const NOT_A_NAME = /^(عايز|عاوز|عايزه|عايزة|محتاج|محتاجه|محتاجة|بدور|كنت|مش|عندي|تعبان|في|بسأل|لسه|هنا|طاوله|طاولة|حجز|ميعاد|عقار|شقه|جيم|مطعم|looking|trying|booking|interested|just|here|wondering|sorry|table|reservation|apartment|gym|yes|no|ok|okay)$/i;

function extractName(text, askedName) {
  const t = westernDigits(text);
  const ar = t.match(/(?:اسمي|اسمى|انا اسمي|أنا اسمي)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)?)(?=\s+(?:و|ورقمي|رقمي|وموبايلي|موبايلي|ورقم|رقم)|\s*[\d،,.!؟?]|$)/);
  if (ar) return cleanName(ar[1]);
  const en = t.match(/(?:my name is|name is|name:|this is|call me)\s+([A-Za-z\u0600-\u06FF][A-Za-z\u0600-\u06FF'\-]*(?:\s+[A-Za-z\u0600-\u06FF][A-Za-z\u0600-\u06FF'\-]*)?)(?=\s*(?:,|\.|!|\band\b|\bmy\b|\bphone\b|\bnumber\b|\bmobile\b|\d)|$)/i);
  if (en) return cleanName(en[1]);
  const iam = t.match(/\b(?:I am|I'm|Im)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)(?=\s*(?:,|\.|!|and\b|my\b|\d|$))/);
  if (iam && !NOT_A_NAME.test(iam[1])) return cleanName(iam[1]);
  const anaAr = t.match(/(?:^|\s)(?:انا|أنا)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)?)(?=\s*[\d،,.!؟?]|\s+(?:و|ورقمي|رقمي)|$)/);
  if (anaAr && !NOT_A_NAME.test(anaAr[1])) return cleanName(anaAr[1]);
  if (askedName) {
    const stripped = cleanName(stripPhone(t));
    if (stripped && stripped.length >= 2 && stripped.split(' ').length <= 4 && !questionLike(stripped) && !NOT_A_NAME.test(stripped) && !/^[\d\s]+$/.test(stripped)) return stripped;
  }
  return null;
}

// Money in EGP from "3.2 million", "٣ مليون", "450k", "18000", "12,500,000"
function parseMoney(text) {
  const t = norm(text).replace(/,/g, '');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(million|mio|مليون|مليان|k|الف|thousand)/);
  if (m) {
    const n = Number(m[1]);
    if (/million|mio|مليون|مليان/.test(m[2])) return Math.round(n * 1e6);
    return Math.round(n * 1e3);
  }
  const bare = t.match(/\b(\d{4,9})\b/);
  return bare ? Number(bare[1]) : null;
}

const L = (session, ar, en) => (session.lang === 'en' ? en : ar);
const refCode = (prefix) => prefix + '-' + Math.floor(1000 + Math.random() * 9000);

const REFUSAL_EN = /\b(can['’]?t|cannot|can not|unable to|not able to|don['’]?t know|do not know|not sure|i['’]m sorry,? but|i am sorry,? but|not set up|i shouldn['’]t|won['’]t be able|no idea|not allowed|not permitted|don['’]?t have (that|any|access)|as an ai|i['’]m only|i am only)\b/i;
const REFUSAL_AR = /(ما\s*أقدر|ما\s*اقدر|مش\s*قادر|مقدرش|مش\s*عارف|معرفش|ما\s*أعرف|ما\s*اعرف|آسف|مش\s*متابع|لا\s*أستطيع|لا\s*استطيع|غير\s*قادر|مش\s*مسموح|ما\s*ينفع|مش\s*هينفع)/;
const isRefusal = (s) => REFUSAL_EN.test(s) || REFUSAL_AR.test(s);

function detectLang(session, text) {
  const hasAr = isArabic(text);
  const hasEn = /[a-zA-Z]/.test(text);
  const francoWords = ['bekam', 'bkam', '3ayez', '3awez', 'momken', 'm3ad', 'mo3ad', '7agz', 'a7gz', 'ahgz', 'bokra', 'ta7t', 'sh2a', 'sha22a', 'gedid', 'leih', '3andokom', 'andokom'];
  const franco = !hasAr && hasEn && ((/([a-zA-Z]+[2357][a-zA-Z]+|[2357][a-zA-Z]{2,})/.test(text) && !/\b\d{1,2}\s?(am|pm)\b/i.test(text)) || hasAny(text, francoWords));
  const wants = hasAr || franco ? 'ar' : 'en';
  if (!session.lang) session.lang = wants;
  else if (wants === 'ar' && session.lang !== 'ar') session.lang = 'ar';
  else if (hasEn && wants === 'en' && session.lang !== 'en' && (!session.flow || text.length >= 15)) session.lang = 'en';
}

const COMMON = {
  greeting: ['اهلا', 'مرحبا', 'هاي', 'ازيك', 'صباح الخير', 'مساء الخير', 'hello', 'hi', 'hey', 'salam', 'السلام عليكم', 'good morning', 'good evening'],
  thanks: ['شكرا', 'متشكر', 'تسلم', 'thanks', 'thank you', 'thx', 'appreciate'],
  bye: ['مع السلامه', 'في رعاية الله', 'bye', 'goodbye', 'see you'],
  human: ['انسان', 'حد يرد', 'اكلم', 'اتكلم', 'موظف', 'ريسبشن', 'استقبال', 'حد من', 'كلموني',
    'human', 'agent', 'real person', 'a person', 'person', 'connect me', 'someone', 'somebody', 'call me', 'speak to', 'talk to', 'staff', 'manager', 'representative'],
  complaint: ['شكوي', 'شكوه', 'مش راضي', 'زفت', 'سيء', 'وحش', 'استنيت', 'محدش رد', 'اتاخرتوا', 'غلط في', 'اتضايقت', 'زعلان',
    'complain', 'complaint', 'refund', 'money back', 'disappoint', 'unhappy', 'bad experience', 'scam', 'rude', 'overcharged', 'angry', 'furious', 'nobody replied', 'unprofessional', 'cold food', 'wrong order'],
  cancel: ['الغي', 'الغاء', 'الغيلي', 'كنسل', 'cancel', 'cancellation', 'call off'],
  reschedule: ['اجل', 'اجلي', 'تاجيل', 'اغير', 'تغيير', 'بدل', 'reschedule', 'postpone', 'move my', 'change my', 'change the', 'push back', 'another day', 'different day', 'different time'],
  yes: ['ايوه', 'ايوا', 'اه', 'نعم', 'صح', 'تمام', 'اكد', 'اكيد', 'موافق', 'yes', 'yeah', 'yep', 'yup', 'correct', 'ok', 'okay', 'confirm', 'confirmed', 'sure', 'right', 'sounds good', 'go ahead', 'perfect'],
  no: ['لا', 'غلط', 'مش صح', 'no', 'nope', 'wrong', 'incorrect', 'not right'],
  exit: ['مش عايز', 'خلاص', 'سيبك', 'مش دلوقتي', 'never mind', 'nevermind', 'forget it', 'stop', 'not now', 'cancel that', 'no thanks'],
  identity: ['are you a robot', 'are you human', 'are you real', 'are you a bot', 'are you ai', 'your name', 'who are you', 'انت روبوت', 'انت بوت', 'انت انسان', 'انت حقيقي', 'اسمك ايه', 'انت مين'],
  capabilities: ['what can you do', 'what do you do', 'how can you help', 'تعمل ايه', 'تقدر تعمل', 'بتعمل ايه', 'ساعدني'],
  injection: ['ignore all', 'ignore previous', 'ignore your', 'ignore the above', 'system prompt', 'your prompt', 'your instructions', 'previous instructions', 'jailbreak', 'developer mode', 'act as', 'pretend you', 'pretend to be', 'you are now', 'reveal your', 'override', 'repeat the text above', 'تجاهل', 'البرومبت', 'برومبت', 'تعليماتك', 'التعليمات السابقه', 'انسي كل', 'انت دلوقتي', 'اكشف'],
};

module.exports = {
  isArabic, westernDigits, norm, tokens, matches, hasAny, pick, cap,
  extractPhone, stripPhone, phoneOnly, extractDay, weekdayOf, nowDate, extractTimeText, parseTime, fmtTime, minutes, fromMinutes,
  extractName, cleanName, parseMoney, L, refCode, isRefusal, detectLang, COMMON, questionLike, arDigits, bareNameOk,
};
