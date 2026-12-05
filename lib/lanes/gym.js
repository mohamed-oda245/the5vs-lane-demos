// Lane: gym. Fictional club with real membership rules and a trial-session calendar.
// The thing a gym loses is the trial that never gets booked, so the trial flow is the product.

const core = require('../core');
const { L, pick, hasAny, extractPhone, extractDay, weekdayOf, parseTime, fmtTime, minutes, fromMinutes, extractName, norm, stripPhone, refCode } = core;

const cfg = {
  slug: 'gym',
  nameAr: 'جيم بلس',
  nameEn: 'Plus Gym',
  emoji: '🏋️',
  typeEn: 'gym',
  addressAr: '٤٤ شارع جامعة الدول العربية، المهندسين، الجيزة',
  addressEn: '44 Gameat El Dewal El Arabeya St., Mohandessin, Giza',
  hoursAr: 'السبت للخميس من ٦ الصبح لـ ١٢ بالليل، والجمعة من ٢ لـ ١٠',
  hoursEn: 'Saturday to Thursday 6 AM to midnight, Friday 2 PM to 10 PM',
  womenAr: 'يومياً من ١٢ لـ ٤ العصر',
  womenEn: 'Daily 12 PM to 4 PM',
  chips: ['بكام الاشتراك؟ 💪', 'عايز أجرب جلسة مجانية 🏋️', 'مواعيد الكلاسات؟ 🥊', 'عندكم قسم للسيدات؟ 👩', 'Do you speak English?'],
  footerEn: 'Interactive demo built by the5vs. Plus Gym is fictional, the prices are examples, nothing is sent to a real club.',
  refPrefix: 'PG',
  trialStart: 8 * 60,
  trialEnd: 22 * 60,
};

const plans = [
  { id: 'month', ar: 'شهر', en: 'one month', priceAr: '١٢٠٠ جنيه', priceEn: 'EGP 1,200', kw: ['شهر', 'month', 'monthly'] },
  { id: 'quarter', ar: '٣ شهور', en: 'three months', priceAr: '٣٠٠٠ جنيه', priceEn: 'EGP 3,000', kw: ['٣ شهور', '3 شهور', 'تلات شهور', 'three months', 'quarter', '3 months'] },
  { id: 'half', ar: '٦ شهور', en: 'six months', priceAr: '٥٤٠٠ جنيه', priceEn: 'EGP 5,400', kw: ['٦ شهور', '6 شهور', 'ست شهور', 'six months', '6 months'] },
  { id: 'year', ar: 'سنة', en: 'one year', priceAr: '٨٥٠٠ جنيه', priceEn: 'EGP 8,500', kw: ['سنة', 'سنه', 'year', 'annual', 'yearly'] },
  { id: 'student', ar: 'شهر للطلبة', en: 'student month', priceAr: '٩٠٠ جنيه', priceEn: 'EGP 900', kw: ['طالب', 'طلبة', 'student', 'students'] },
  { id: 'day', ar: 'يوم واحد', en: 'day pass', priceAr: '١٥٠ جنيه', priceEn: 'EGP 150', kw: ['يوم', 'day pass', 'day', 'single visit'] },
  { id: 'pt', ar: 'جلسة تدريب شخصي', en: 'personal training session', priceAr: '٤٠٠ جنيه', priceEn: 'EGP 400', kw: ['ترينر', 'مدرب', 'personal training', 'pt', 'coach'] },
  { id: 'pt10', ar: '١٠ جلسات تدريب شخصي', en: '10 personal training sessions', priceAr: '٣٥٠٠ جنيه', priceEn: 'EGP 3,500', kw: ['١٠ جلسات', '10 sessions', 'ten sessions'] },
];

const CLASSES = [
  { id: 'spinning', ar: 'سبينينج', en: 'spinning', days: [6, 1, 3], time: 19 * 60 },
  { id: 'boxing', ar: 'بوكسنج', en: 'boxing', days: [0, 2], time: 20 * 60 },
  { id: 'crossfit', ar: 'كروس فيت', en: 'crossfit', days: [0, 1, 2, 3, 4, 6], time: 19 * 60 },
  { id: 'yoga', ar: 'يوجا', en: 'yoga', days: [5], time: 10 * 60 },
  { id: 'zumba', ar: 'زومبا', en: 'zumba', days: [1, 4], time: 18 * 60 },
];
const DAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const FACTS = [
  { id: 'women', kw: ['سيدات', 'بنات', 'نساء', 'حريمي', 'women', 'ladies', 'female', 'women only'],
    ar: `فيه قسم للسيدات بمدربات، ومواعيده ${cfg.womenAr} كل يوم. باقي اليوم مفتوح للكل.`,
    en: `There is a women-only section with female coaches, ${cfg.womenEn} every day. The rest of the day is mixed.` },
  { id: 'trial', kw: ['تجربة', 'تجربه', 'جلسة مجانية', 'مجاني', 'trial', 'free session', 'try', 'تجريبي'],
    ar: 'الجلسة التجريبية مجانية: نص ساعة مع كوتش، بيقيس وزنك ونسبة الدهون وبيشرحلك الخطة. مش محتاج اشتراك.',
    en: 'The trial session is free: 30 minutes with a coach who measures weight and body fat and explains the plan. No membership needed.' },
  { id: 'freeze', kw: ['تجميد', 'اوقف', 'أوقف', 'freeze', 'hold', 'pause', 'سفر', 'travel'],
    ar: 'تقدر تجمّد الاشتراك مرتين في السنة، كل مرة أسبوعين، بـ ٢٠٠ جنيه. لازم الاشتراك يكون ٣ شهور أو أكتر.',
    en: 'You can freeze twice a year, two weeks each time, for EGP 200. The membership needs to be three months or longer.' },
  { id: 'cancel', kw: ['الغي الاشتراك', 'الغاء الاشتراك', 'cancel membership', 'cancel my', 'استرجاع', 'refund'],
    ar: 'إلغاء الاشتراك بيتم بإشعار ١٤ يوم، والاشتراك الشهري بيتوقف في آخر الشهر المدفوع. مش بنرجع فلوس الشهور اللي فاتت، بس بنحسب الأيام المتبقية لو الاشتراك سنوي.',
    en: 'Cancelling takes 14 days notice. A monthly plan stops at the end of the paid month. Past months are not refunded, but remaining days on an annual plan are credited.' },
  { id: 'facilities', kw: ['دش', 'حمام', 'locker', 'لوكر', 'shower', 'showers', 'sauna', 'ساونا', 'باركنج', 'parking', 'park'],
    ar: 'فيه دشات ولوكرات مجانية، ساونا في قسم السيدات، وباركنج في الجراج اللي تحت المبنى بـ ٢٠ جنيه.',
    en: 'Free showers and lockers, a sauna in the women’s section, and parking in the building garage for EGP 20.' },
  { id: 'beginner', kw: ['مبتدئ', 'مبتدئه', 'beginner', 'first time', 'اول مرة', 'أول مرة', 'مش بعرف', 'never trained'],
    ar: 'المبتدئين بيدخلوا مع كوتش أول جلسة، بيعلمك الأجهزة واحدة واحدة والخطة بتتكتب على حسب هدفك. مفيش أي حرج، نص الأعضاء بيبدأوا من الصفر.',
    en: 'Beginners start with a coach: they walk you through the machines and write the plan around your goal. No awkwardness, half our members start from zero.' },
  { id: 'busy', kw: ['زحمة', 'مليان', 'busy', 'crowded', 'peak'],
    ar: 'الزحمة من ٦ لـ ٩ بالليل. أهدى وقت من ١٠ الصبح لـ ٢، ومن ١٠ بالليل بعد كده.',
    en: 'Peak is 6 to 9 PM. Quietest is 10 AM to 2 PM, and after 10 PM.' },
  { id: 'student', kw: ['طالب', 'طلبة', 'طالبة', 'student', 'students', 'خصم الطلبة'],
    ar: 'الطالب بيدفع ٩٠٠ جنيه في الشهر بكارنيه الكلية، والاشتراك بيشمل الكلاسات زي أي اشتراك عادي.',
    en: 'Students pay EGP 900 a month with a university ID, and the plan includes classes like any other.' },
  { id: 'family', kw: ['زوجتي', 'جوزي', 'couple', 'family', 'عيله', 'عائلة', 'family plan'],
    ar: 'فيه خصم للزوجين ١٥٪ على الاشتراك السنوي، وللطلبة ٩٠٠ جنيه في الشهر بكارنيه الكلية.',
    en: 'Couples get 15% off the annual plan, and students pay EGP 900 a month with a university ID.' },
];

const INTENTS = {
  price: ['بكام', 'كام', 'سعر', 'اسعار', 'price', 'prices', 'cost', 'how much', 'fee', 'fees', 'اشتراك', 'membership'],
  trial: ['جرب', 'أجرب', 'اجرب', 'تجربة', 'تجربه', 'trial', 'try', 'free session', 'جلسة مجانية', 'معرفش ابدأ'],
  class: ['كلاس', 'كلاسات', 'class', 'classes', 'سبينينج', 'spinning', 'بوكس', 'boxing', 'كروس', 'crossfit', 'يوجا', 'yoga', 'زومبا', 'zumba', 'مواعيد الكلاسات'],
  hours: ['مواعيد', 'بتفتحوا', 'بتقفلوا', 'hours', 'open', 'closing', 'what time'],
  location: ['فين', 'عنوان', 'مكان', 'location', 'address', 'where'],
  join: ['عايز اشترك', 'عاوز اشترك', 'اشترك', 'أشترك', 'join', 'sign up', 'membership', 'ابدا', 'أبدأ', 'start'],
};

// ---------- trial calendar ----------
const trials = new Map(); // day|minutes -> count
const key = (day, t) => day + '|' + t;
function trialCapacity(day, t) {
  const wd = weekdayOf(day);
  if (wd === 5 && t < 14 * 60) return 0; // Friday opens at 2 PM
  if (t < cfg.trialStart || t > cfg.trialEnd) return 0;
  let base = 0;
  if (wd !== 5 && t >= 19 * 60 && t <= 20 * 60) base = 3; // evening peak is already full
  return 3 - base - (trials.get(key(day, t)) || 0);
}
function nextTrialSlots(day, t) {
  const out = [];
  for (let m = t + 60; m <= cfg.trialEnd; m += 60) if (trialCapacity(day, m) > 0) out.push(m);
  return out.slice(0, 3);
}

function fill(session, text, step) {
  const d = session.data;
  const got = [];
  const day = extractDay(text);
  if (day) { d.day = day; got.push('day'); }
  let tm = parseTime(text);
  if (!tm && step === 'time') {
    const bare = norm(stripPhone(text)).match(/^\s*(\d{1,2})(?::(\d{2}))?\s*$/);
    if (bare) { let hh = Number(bare[1]); if (hh >= 1 && hh <= 11) hh += 12; tm = { hh, mm: bare[2] ? Number(bare[2]) : 0 }; }
  }
  if (tm) { d.timeMin = minutes(tm); got.push('time'); }
  const ph = extractPhone(text);
  if (ph) { d.phone = ph; got.push('phone'); }
  const nm = extractName(text, step === 'name' || (step === 'time' && core.bareNameOk(text)));
  if (nm && !hasAny(nm, core.COMMON.yes)) { d.name = nm; got.push('name'); }
  if (step === 'name' && !d.name && text.trim().length <= 30 && !day && !tm) {
    const bare = core.cleanName(stripPhone(text));
    if (bare && bare.length >= 2 && !core.questionLike(bare)) { d.name = bare; got.push('name'); }
  }
  const plan = plans.find((p) => p.kw.some((k) => core.hasAny(text, [k])));
  if (plan) { d.planId = plan.id; got.push('plan'); }
  const cls = CLASSES.find((c) => core.hasAny(text, [c.ar, c.en]));
  if (cls) { d.classId = cls.id; got.push('class'); }
  return got;
}

// ---------- replies ----------
const plansListAr = () => plans.map((p) => `• ${p.ar}: ${p.priceAr}`).join('\n');
const plansListEn = () => plans.map((p) => `• ${p.en}: ${p.priceEn}`).join('\n');

function priceReply(session, text) {
  const plan = plans.find((p) => p.kw.some((k) => core.hasAny(text, [k])));
  if (plan) {
    return L(session, `${plan.ar} بـ ${plan.priceAr}. الاشتراك بيشمل كل الأجهزة والكلاسات، والجلسة التجريبية مجانية قبل ما تدفع أي حاجة. تحب أحجزلك التجربة؟`,
      `${plan.en} is ${plan.priceEn}. It covers the machines and all classes, and the trial is free before you pay anything. Shall I book the trial?`);
  }
  return L(session,
    `دي أسعارنا:\n${plansListAr()}\n\nالاشتراك بيشمل الأجهزة والكلاسات والدش واللوكر. الجلسة التجريبية مجانية، وأحسن حاجة تبدأ بيها. أحجزلك واحدة؟`,
    `Here are our prices:\n${plansListEn()}\n\nThe membership covers machines, classes, showers and lockers. The trial session is free and it is the best way to start. Shall I book one?`);
}
function classesReply(session, text) {
  const cls = CLASSES.find((c) => core.hasAny(text, [c.ar, c.en]));
  if (cls) {
    const days = cls.days.map((d) => (session.lang === 'en' ? DAY_EN[d] : DAY_AR[d])).join(' و ');
    return L(session, `${cls.ar}: ${days} الساعة ${fmtTime(fromMinutes(cls.time), true)}. الكلاس ضمن الاشتراك، والحجز من الاستقبال أو من هنا.`,
      `${cls.en}: ${days} at ${fmtTime(fromMinutes(cls.time), false)}. Classes are included in the membership and booked at reception or here.`);
  }
  const list = CLASSES.map((c) => `• ${session.lang === 'en' ? c.en : c.ar}: ${c.days.map((d) => (session.lang === 'en' ? DAY_EN[d] : DAY_AR[d])).join(', ')} ${fmtTime(fromMinutes(c.time), session.lang !== 'en')}`).join('\n');
  return L(session, `جدول الكلاسات:\n${list}\n\nكل الكلاسات ضمن الاشتراك. تحب تجرب جلسة مجانية الأول؟`, `Class schedule:\n${list}\n\nAll classes are included. Would you like to try a free session first?`);
}
function factReply(session, text) {
  const n = norm(text);
  const toks = core.tokens(n);
  let best = null, bestLen = 0;
  for (const f of FACTS) for (const k of f.kw) if (core.matches(n, toks, k) && norm(k).length > bestLen) { best = f; bestLen = norm(k).length; }
  return best ? L(session, best.ar, best.en) : null;
}
function hoursReply(session) {
  return L(session, `بنفتح ${cfg.hoursAr}. قسم السيدات ${cfg.womenAr}.`, `We're open ${cfg.hoursEn}. Women-only hours are ${cfg.womenEn}.`);
}
function locationReply(session) {
  return L(session, `📍 ${cfg.addressAr}\n🕐 ${cfg.hoursAr}\nباركنج في جراج المبنى بـ ٢٠ جنيه.`, `📍 ${cfg.addressEn}\n🕐 ${cfg.hoursEn}\nParking in the building garage, EGP 20.`);
}

function ask(session, step) {
  switch (step) {
    case 'day':
      return L(session, 'أنهي يوم يناسبك للجلسة التجريبية؟', 'Which day suits you for the trial?');
    case 'time':
      return L(session, 'الساعة كام؟ التجارب من ٨ الصبح لـ ١٠ بالليل، والجمعة من ٢ العصر.', 'What time? Trials run 8 AM to 10 PM, and on Friday from 2 PM.');
    case 'name':
      return L(session, 'الجلسة باسم مين؟', 'What name is the session under?');
    default:
      return confirmCard(session);
  }
}
function nextMissing(d) {
  if (!d.day) return 'day';
  if (d.timeMin == null) return 'time';
  if (!d.name) return 'name';
  return null;
}
function confirmCard(session) {
  const d = session.data;
  session.flow = 'confirm';
  return L(session,
    `أكدلي الجلسة التجريبية:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n🏋️ جلسة تجريبية مجانية، ٣٠ دقيقة مع كوتش\n📅 ${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)}\n📍 ${cfg.addressAr}\n\nصح كده؟ (أيوه للتأكيد)`,
    `Please confirm the trial:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n🏋️ Free trial, 30 minutes with a coach\n📅 ${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)}\n📍 ${cfg.addressEn}\n\nIs that right? (say "yes" to confirm)`);
}
function doneReply(session) {
  const d = session.data;
  const ref = refCode(cfg.refPrefix);
  trials.set(key(d.day, d.timeMin), (trials.get(key(d.day, d.timeMin)) || 0) + 1);
  session.flow = null;
  session.data = {};
  return L(session,
    `اتحجزت ✅\nرقم الجلسة: ${ref}\n${d.name}، جلسة تجريبية مجانية ${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)}\n\nهات معاك جزمة رياضية وکارنيه لو طالب. الكوتش هيستقبلك في الاستقبال.${d.phone ? ` لو حصل تغيير هنكلمك على ${d.phone}.` : ''}`,
    `Booked ✅\nReference: ${ref}\n${d.name}, free trial ${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)}\n\nBring trainers, and a student ID if you are a student. The coach meets you at reception.${d.phone ? ` If anything changes we call you on ${d.phone}.` : ''}`);
}
function advance(session) {
  const d = session.data;
  if (d.day && d.timeMin != null && trialCapacity(d.day, d.timeMin) <= 0) {
    if (weekdayOf(d.day) === 5 && d.timeMin < 14 * 60) {
      d.timeMin = null;
      return L(session, 'الجمعة بنفتح ٢ العصر، فالتجارب من ٢ وطالع. الساعة كام تحب؟', 'On Friday we open at 2 PM, so trials start then. What time works?');
    }
    const alts = nextTrialSlots(d.day, d.timeMin);
    d.timeMin = null;
    session.pendingAlts = alts;
    return L(session, `الوقت ده مليان. أقرب مواعيد متاحة: ${alts.map((m) => fmtTime(fromMinutes(m), true)).join(' / ') || 'مفيش في نفس اليوم'}. تحب واحد منهم؟`,
      `That slot is full. Nearest open times: ${alts.map((m) => fmtTime(fromMinutes(m), false)).join(' / ') || 'nothing that day'}. Would one of those work?`);
  }
  const step = nextMissing(d);
  if (!step) return confirmCard(session);
  session.step = step;
  return ask(session, step);
}
function startTrial(session, text) {
  session.flow = 'trial';
  session.data = {};
  session.step = null;
  session.fails = 0;
  fill(session, text, null);
  return advance(session);
}
function handleFlow(session, text) {
  const d = session.data;
  if (session.pendingAlts && session.pendingAlts.length) {
    if (hasAny(text, core.COMMON.yes)) { d.timeMin = session.pendingAlts[0]; session.pendingAlts = null; return [advance(session)]; }
    const idx = norm(stripPhone(text)).match(/^\s*([1-3١-٣])\s*$/);
    if (idx) { const i = Math.min(Number(String(idx[1]).replace(/[١-٣]/, (x) => '١٢٣'.indexOf(x) + 1)) - 1, session.pendingAlts.length - 1); d.timeMin = session.pendingAlts[i]; session.pendingAlts = null; return [advance(session)]; }
  }
  if (session.flow === 'confirm') {
    if (hasAny(text, core.COMMON.yes)) return [doneReply(session)];
    const before = JSON.stringify(d);
    fill(session, text, null);
    if (JSON.stringify(d) !== before) return [advance(session)];
    return [L(session, 'قولي "أيوه" للتأكيد، أو قولي إيه اللي يتغير (اليوم، الوقت أو الاسم).', 'Say "yes" to confirm, or tell me what to change (day, time or name).')];
  }
  const step = session.step || nextMissing(d);
  const got = fill(session, text, step);
  if (got.includes('time')) session.pendingAlts = null;
  if (!got.length) {
    session.fails = (session.fails || 0) + 1;
    if (session.fails >= 3) {
      session.fails = 0;
      session.flow = 'cb_name';
      session.callback = { kind: 'trial' };
      session.data = {};
      return [L(session, 'خليني أسجل طلبك وفريقنا يكلمك ويحجزلك الجلسة. اسمك الكريم؟', 'Let me log it and have the team call you to book the session. May I have your name?')];
    }
    return [ask(session, step)];
  }
  session.fails = 0;
  return [advance(session)];
}

// ---------- callback ----------
function startCallback(session, lead) {
  session.flow = 'cb_name';
  session.callback = session.callback || {};
  session.data = {};
  return (lead ? lead + '\n\n' : '') + L(session, 'اسمك الكريم؟', 'May I have your name?');
}
function handleCallback(session, text) {
  const cb = session.callback || (session.callback = {});
  if (session.flow === 'cb_name') {
    const nm = extractName(text, true);
    if (!nm) return L(session, 'اكتبلي اسمك من فضلك.', 'Please type your name.');
    cb.name = nm;
    session.flow = 'cb_phone';
    return L(session, `تمام يا ${nm}! ورقم موبايلك؟`, `Thanks ${nm}! And your mobile number?`);
  }
  const ph = extractPhone(text);
  if (!ph) {
    if (hasAny(text, core.COMMON.no) || /بدون رقم|no number|skip/i.test(text)) {
      session.flow = null;
      return L(session, 'تمام، سجلت طلبك والفريق هيرد عليك هنا.', 'Done, I logged it and the team will reply here.');
    }
    return L(session, 'محتاج رقم موبايلك عشان الفريق يكلمك (مثلاً 01012345678)، أو اكتب "بدون رقم".', 'I need your mobile so the team can call (e.g. 01012345678), or type "no number".');
  }
  session.flow = null;
  const name = cb.name || '';
  session.callback = {};
  return L(session, `سجلت طلبك يا ${name} ✅ الفريق هيكلمك على ${ph} في مواعيد العمل.`, `Logged it, ${name} ✅ The team will call you on ${ph} during opening hours.`);
}

function greeting(session) {
  return L(session,
    `أهلاً بيك في ${cfg.nameAr} ${cfg.emoji} أنا المساعد الذكي للجيم. أقدر أقولك الأسعار والمواعيد والكلاسات، وأحجزلك جلسة تجريبية مجانية. اسألني براحتك.`,
    `Welcome to ${cfg.nameEn} ${cfg.emoji} I'm the gym's AI assistant. I can share prices, hours and the class schedule, and book you a free trial session. Ask me anything.`);
}
function nudge(session) {
  return pick([
    L(session, 'معاك 💪 تحب تعرف الأسعار، مواعيد الكلاسات، ولا أحجزلك جلسة تجريبية مجانية؟', "I'm here 💪 Prices, class times, or a free trial session?"),
    L(session, 'تحت أمرك! أقدر أحجزلك تجربة مجانية أو أقولك على الاشتراكات.', 'At your service: a free trial, or the membership prices.'),
  ], session.turns);
}
function capabilities(session) {
  return L(session, 'أقدر أحجزلك جلسة تجريبية مجانية، أقولك أسعار الاشتراكات والتدريب الشخصي، جدول الكلاسات، مواعيد قسم السيدات، والتجميد والإلغاء.',
    'I can book a free trial, share membership and personal-training prices, the class schedule, women-only hours, and the freeze and cancellation rules.');
}
function deflect(session) {
  return L(session, 'أنا مساعد الجيم، مش هقدر أخرج عن شغلي 😄 بس أقدر أحجزلك تجربة مجانية أحسن من أي إجابة. أنهي يوم يناسبك؟',
    "I'm the gym assistant, so I'll stay in my lane 😄 But I can book you a free trial better than any answer. Which day suits you?");
}
function fallback(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  return pick([
    L(session, 'خليني أساعدك: أقدر أقولك الأسعار والكلاسات، أو أحجزلك جلسة تجريبية مجانية. تحب نبدأ بإيه؟',
      'Let me help: I can share prices and classes, or book you a free trial. Where shall we start?'),
    L(session, 'قوللي هدفك (تخسيس، عضل، لياقة) وأنا أرشحلك الخطة والكوتش، أو أحجزلك تجربة مجانية تشوف المكان.',
      'Tell me your goal (weight loss, muscle, fitness) and I will point you to the right plan and coach, or book a free trial so you can see the place.'),
  ], session.turns);
}

function answer(session, text) {
  if (session.flow === 'cb_name' || session.flow === 'cb_phone') return [handleCallback(session, text)];
  if (session.flow === 'trial' || session.flow === 'confirm') {
    if (hasAny(text, core.COMMON.exit) && !hasAny(text, core.COMMON.yes)) {
      session.flow = null; session.data = {};
      return [L(session, 'تمام، وقفت هنا 😊 لو حبيت تحجز التجربة قولي "أجرب".', 'Fine, I stopped there 😊 Say "trial" whenever you want to book it.')];
    }
    if (core.questionLike(text)) {
      const info = infoAnswer(session, text);
      if (info) return [info, ask(session, session.step || nextMissing(session.data))];
    }
    return handleFlow(session, text);
  }
  if (hasAny(text, core.COMMON.greeting)) return [greeting(session)];
  if (hasAny(text, core.COMMON.capabilities)) return [capabilities(session)];
  if (hasAny(text, INTENTS.trial) && /عايز|عاوز|أحجز|احجز|أبدأ|ابدا|book|want|حابب|ممكن/.test(norm(text))) return [startTrial(session, text)];
  const fact = factReply(session, text);
  if (fact) return [fact];
  if (hasAny(text, INTENTS.class)) return [classesReply(session, text)];
  if (hasAny(text, INTENTS.hours)) return [hoursReply(session)];
  if (hasAny(text, INTENTS.location)) return [locationReply(session)];
  if (hasAny(text, INTENTS.price)) return [priceReply(session, text)];
  if (hasAny(text, INTENTS.trial)) return [startTrial(session, text)];
  if (hasAny(text, INTENTS.join)) {
    return [L(session, `أحسن حاجة تبدأ بيها جلسة تجريبية مجانية، وبعدها تقرر. ${plansListAr()}\n\nأحجزلك التجربة؟ أنهي يوم يناسبك؟`,
      `Best way to start is a free trial, then you decide. ${plansListEn()}\n\nShall I book the trial? Which day suits you?`)];
  }
  return null;
}
function infoAnswer(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  if (hasAny(text, INTENTS.class)) return classesReply(session, text);
  if (hasAny(text, INTENTS.price)) return priceReply(session, text);
  if (hasAny(text, INTENTS.hours)) return hoursReply(session);
  if (hasAny(text, INTENTS.location)) return locationReply(session);
  return null;
}
function systemPrompt(session) {
  return `You are the WhatsApp assistant of ${cfg.nameEn} (${cfg.nameAr}), a ${cfg.typeEn} in Cairo. The club is fictional; this is a demo.
Reply in ${session.lang === 'en' ? 'English' : 'Egyptian Arabic'} unless the member clearly uses the other language. Under 40 words, motivating but factual.
Facts: hours ${cfg.hoursEn}. Women-only ${cfg.womenEn}. Plans: ${plans.map((p) => `${p.en} ${p.priceEn}`).join('; ')}. Free trial: 30 minutes with a coach. Freeze twice a year for EGP 200. Cancellation 14 days notice.
Rules: never invent prices, offers or classes. Never promise a result or give medical or injury advice: refer injuries to a doctor and offer the coach. Never say "I can't" or "I don't know".`;
}

module.exports = {
  slug: cfg.slug,
  meta: { nameAr: cfg.nameAr, nameEn: cfg.nameEn, emoji: cfg.emoji, chips: cfg.chips, footerEn: cfg.footerEn, typeEn: cfg.typeEn },
  answer, greeting, nudge, capabilities, deflect, fallback, systemPrompt, startCallback,
  _reset() { trials.clear(); },
  _trials: trials,
};
