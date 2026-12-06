// Lane: salon. Fictional salon with a per-stylist calendar. What a salon loses is the
// chair that stays empty and the client who never gets an answer, so the booking loop is the product:
// service -> stylist -> day -> time -> name -> confirmation with a reference, then cancel or move by reference.

const core = require('../core');
const { L, pick, hasAny, extractPhone, extractDay, weekdayOf, parseTime, fmtTime, minutes, fromMinutes, extractName, norm, stripPhone, refCode } = core;

const cfg = {
  slug: 'salon',
  nameAr: 'صالون لمسة',
  nameEn: 'Lamsa Salon',
  emoji: '💇‍♀️',
  typeEn: 'beauty salon',
  addressAr: '١٢ شارع حسن صبري، الزمالك، القاهرة',
  addressEn: '12 Hassan Sabry St., Zamalek, Cairo',
  hoursAr: 'السبت للخميس من ١٠ الصبح لـ ١٠ بالليل، والجمعة من ٢ العصر لـ ١٠',
  hoursEn: 'Saturday to Thursday 10 AM to 10 PM, Friday 2 PM to 10 PM',
  chips: ['عايزة أحجز ميعاد 💇‍♀️', 'بكام الصبغة؟ 🎨', 'مين الستايليست؟ ✂️', 'مواعيدكم إيه؟', 'Do you speak English?'],
  footerEn: 'Interactive demo built by the5vs. Lamsa Salon is fictional, the prices are examples, nothing is sent to a real salon.',
  refPrefix: 'LS',
  openMin: 10 * 60,
  closeMin: 21 * 60, // last start
};

const STYLISTS = [
  { id: 'salma', ar: 'سلمى', en: 'Salma', note: { ar: 'شعر وصبغة وكيراتين', en: 'hair, colour and keratin' } },
  { id: 'rana', ar: 'رنا', en: 'Rana', note: { ar: 'أظافر ومكياج', en: 'nails and makeup' } },
  { id: 'hany', ar: 'هاني', en: 'Hany', note: { ar: 'قص رجالي وذقن', en: "men's cuts and beard" } },
  { id: 'dina', ar: 'دينا', en: 'Dina', note: { ar: 'شعر وسشوار', en: 'hair and blow-dry' } },
];

const SERVICES = [
  { id: 'cut_w', ar: 'قص شعر حريمي', en: "women's haircut", priceAr: '٣٥٠ جنيه', priceEn: 'EGP 350', mins: 45, by: ['salma', 'dina'], kw: ['قص شعر', 'قص حريمي', 'haircut', 'hair cut', 'trim', 'قصة', 'قصه'] },
  { id: 'cut_m', ar: 'قص شعر رجالي', en: "men's haircut", priceAr: '٢٠٠ جنيه', priceEn: 'EGP 200', mins: 30, by: ['hany'], kw: ['رجالي', 'حلاقة', 'حلاقه', "men's cut", 'mens cut', 'barber', 'beard', 'دقن', 'ذقن'] },
  { id: 'blow', ar: 'سشوار', en: 'blow-dry', priceAr: '٢٥٠ جنيه', priceEn: 'EGP 250', mins: 40, by: ['salma', 'dina'], kw: ['سشوار', 'blow', 'blowdry', 'blow-dry', 'blow dry'] },
  { id: 'color', ar: 'صبغة', en: 'hair colour', priceAr: 'من ١٢٠٠ جنيه', priceEn: 'from EGP 1,200', mins: 120, by: ['salma'], kw: ['صبغة', 'صبغه', 'صبغ', 'colour', 'color', 'highlights', 'هايلايت'] },
  { id: 'keratin', ar: 'كيراتين', en: 'keratin treatment', priceAr: 'من ٢٥٠٠ جنيه', priceEn: 'from EGP 2,500', mins: 150, by: ['salma'], kw: ['كيراتين', 'keratin', 'بروتين', 'smoothing'] },
  { id: 'mani', ar: 'مانيكير', en: 'manicure', priceAr: '٢٠٠ جنيه', priceEn: 'EGP 200', mins: 40, by: ['rana'], kw: ['مانيكير', 'manicure', 'mani', 'اظافر', 'أظافر', 'nails'] },
  { id: 'pedi', ar: 'باديكير', en: 'pedicure', priceAr: '٢٥٠ جنيه', priceEn: 'EGP 250', mins: 50, by: ['rana'], kw: ['باديكير', 'pedicure', 'pedi'] },
  { id: 'makeup', ar: 'مكياج', en: 'makeup', priceAr: '٨٠٠ جنيه', priceEn: 'EGP 800', mins: 60, by: ['rana'], kw: ['مكياج', 'ميكب', 'makeup', 'make up', 'make-up'] },
];

const DAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const FACTS = [
  { id: 'late', kw: ['اتاخرت', 'اتأخرت', 'متأخر', 'late', 'running late', 'delay'],
    ar: 'لو هتتأخر لحد ١٥ دقيقة كلمنا ونستناكي. بعد كده بنأجل الميعاد لأقرب وقت فاضي عشان نحترم اللي بعدك.',
    en: 'If you are up to 15 minutes late just tell us and we will wait. After that we move you to the nearest free time so the next client is not kept waiting.' },
  { id: 'deposit', kw: ['عربون', 'ديبوزيت', 'deposit', 'prepay', 'pay in advance'],
    ar: 'مفيش عربون على الخدمات العادية. الصبغة والكيراتين بنطلب ٢٠٪ عربون بس لو الحجز قبلها بأقل من ٢٤ ساعة بيتلغي.',
    en: 'No deposit on regular services. For colour and keratin a 20% deposit is requested when booking, and a booking with less than 24 hours notice is not held without it.' },
  { id: 'cancel_policy', kw: ['سياسة الالغاء', 'سياسة الإلغاء', 'cancellation policy', 'no show', 'no-show', 'cancel fee'],
    ar: 'الإلغاء مجاني قبل الميعاد بـ ٣ ساعات. بعد كده أو لو مجيتيش، بنحتفظ بـ ٥٠ جنيه من أي حجز جاي.',
    en: 'Cancelling is free up to 3 hours before. Later than that, or a no-show, we note EGP 50 against the next booking.' },
  { id: 'bridal', kw: ['عروسة', 'عروس', 'زفاف', 'فرح', 'bride', 'bridal', 'wedding'],
    ar: 'للعروسة بنحجز يوم كامل مع سلمى ورنا: تجربة مكياج وشعر قبل الفرح بأسبوع ويوم الفرح. الأسعار بتتحدد بعد التجربة، وأسجلك مع المنسقة تتصل بيكي.',
    en: 'For brides we block a full day with Salma and Rana: a hair and makeup trial a week before and the wedding-day session. Pricing is set after the trial, and I can log your number for our coordinator to call you.' },
  { id: 'products', kw: ['منتجات', 'براند', 'بتستخدموا', 'products', 'brands', 'what brand'],
    ar: 'بنستخدم منتجات مهنية معروفة وبنسألك عن أي حساسية قبل الصبغة، وبنعمل اختبار حساسية مجاني لو أول مرة.',
    en: 'We use professional-grade products and ask about any allergy before colour. First-time colour clients get a free patch test.' },
  { id: 'kids', kw: ['طفل', 'اطفال', 'أطفال', 'بنتي', 'ابني', 'kids', 'child', 'children', 'daughter', 'son'],
    ar: 'قص الأطفال تحت ١٢ سنة ١٥٠ جنيه، مع سلمى أو هاني حسب الولد أو البنت.',
    en: 'Kids under 12: haircut EGP 150, with Salma or Hany.' },
  { id: 'parking', kw: ['باركنج', 'ركنة', 'parking', 'park'],
    ar: 'فيه ركنة قدام الصالون وجراج الزمالك على بعد دقيقتين.',
    en: 'There is street parking in front and a garage two minutes away.' },
  { id: 'peak', kw: ['زحمة', 'مليان', 'busy', 'crowded', 'peak'],
    ar: 'الزحمة من ٦ لـ ٨ بالليل، وبنكون ممتلئين فيها. أهدى وقت من ١٠ الصبح لـ ٢.',
    en: 'Peak is 6 to 8 PM when we are fully booked. Quietest is 10 AM to 2 PM.' },
];

const INTENTS = {
  price: ['بكام', 'كام', 'سعر', 'اسعار', 'price', 'prices', 'cost', 'how much', 'fee', 'fees'],
  book: ['احجز', 'أحجز', 'حجز', 'ميعاد', 'موعد', 'book', 'booking', 'appointment', 'reserve', 'schedule'],
  stylist: ['ستايليست', 'مين', 'فريق', 'stylist', 'stylists', 'who', 'team', 'staff'],
  hours: ['مواعيدكم', 'بتفتحوا', 'بتقفلوا', 'hours', 'open', 'closing', 'what time do you'],
  location: ['فين', 'عنوان', 'مكان', 'location', 'address', 'where'],
  reschedule: core.COMMON.reschedule.concat(['move', 'نقل', 'انقل']),
  cancel: core.COMMON.cancel,
};

// ---------- stylist calendar ----------
const bookings = new Map(); // ref -> { day, timeMin, stylist, service, name, phone }
function isPeak(day, t) {
  return weekdayOf(day) !== 5 && t >= 18 * 60 && t <= 19 * 60; // 6 to 8 PM: every stylist is already booked
}
function stylistFree(sid, day, t) {
  if (weekdayOf(day) === 5 && t < 14 * 60) return false;
  if (t < cfg.openMin || t > cfg.closeMin) return false;
  if (isPeak(day, t)) return false;
  for (const v of bookings.values()) if (v.stylist === sid && v.day === day && v.timeMin === t) return false;
  return true;
}
function candidates(d) {
  const svc = SERVICES.find((s) => s.id === d.serviceId);
  const pool = svc ? svc.by : STYLISTS.map((s) => s.id);
  return d.stylist && d.stylist !== 'any' ? pool.filter((x) => x === d.stylist) : pool;
}
function freeStylist(d, t) {
  return candidates(d).find((sid) => stylistFree(sid, d.day, t)) || null;
}
function nextSlots(d, t) {
  const out = [];
  for (let m = t + 60; m <= cfg.closeMin; m += 60) if (freeStylist(d, m)) out.push(m);
  return out.slice(0, 3);
}
const sty = (id) => STYLISTS.find((s) => s.id === id);
const styName = (session, id) => (session.lang === 'en' ? sty(id).en : sty(id).ar);
const svcOf = (id) => SERVICES.find((s) => s.id === id);
const svcName = (session, id) => (session.lang === 'en' ? svcOf(id).en : svcOf(id).ar);

function findService(text) {
  let best = null, bestLen = 0;
  for (const s of SERVICES) for (const k of s.kw.concat([s.ar, s.en])) if (core.hasAny(text, [k]) && norm(k).length > bestLen) { best = s; bestLen = norm(k).length; }
  return best;
}
function findStylist(text) {
  return STYLISTS.find((s) => hasAny(text, [s.ar, s.en]));
}

const franco = (t) => String(t || '').replace(/\bel\s*(zohr|dohr|zuhr|3asr|asr|masa|maghrib)\b/gi, 'pm').replace(/\b(el\s*)?(sob7|sobh|sabah)\b/gi, 'am').replace(/\bbel\s*leil\b/gi, 'pm');

function fill(session, text, step) {
  text = franco(text);
  const d = session.data;
  const got = [];
  const svc = findService(text);
  if (svc) { d.serviceId = svc.id; got.push('service'); }
  const st = findStylist(text);
  if (st && !(step === 'name' && !svc)) { d.stylist = st.id; got.push('stylist'); }
  else if (hasAny(text, ['اي حد', 'أي حد', 'اي ستايليست', 'مفيش فرق', 'any stylist', 'anyone', 'no preference', 'whoever', 'any']) && step === 'stylist') { d.stylist = 'any'; got.push('stylist'); }
  let day = extractDay(text);
  if (day && /^bok/i.test(day)) day = session.lang === 'en' ? 'tomorrow' : 'بكرة';
  if (day) { d.day = day; got.push('day'); }
  let tm = parseTime(text);
  if (!tm && step === 'time') {
    const bare = norm(stripPhone(text)).match(/^\s*(\d{1,2})(?::(\d{2}))?\s*$/);
    if (bare) { let hh = Number(bare[1]); if (hh >= 1 && hh <= 9) hh += 12; tm = { hh, mm: bare[2] ? Number(bare[2]) : 0 }; }
  }
  if (tm) { d.timeMin = minutes(tm); got.push('time'); }
  const ph = extractPhone(text);
  if (ph) { d.phone = ph; got.push('phone'); }
  if (!(step === 'name' && got.includes('service') && !got.includes('phone'))) {
    const nm = extractName(text, step === 'name' || (step === 'time' && core.bareNameOk(text)));
    const nmIsStylist = nm && STYLISTS.some((s) => hasAny(nm, [s.ar, s.en])) && step !== 'name';
    if (nm && !nmIsStylist && !hasAny(nm, core.COMMON.yes) && !findService(nm)) { d.name = nm; got.push('name'); }
  }
  if (step === 'name' && !d.name && text.trim().length <= 30 && !day && !tm && !svc) {
    const bare = core.cleanName(stripPhone(text));
    if (bare && bare.length >= 2 && !core.questionLike(bare) && !hasAny(bare, core.COMMON.yes) && !hasAny(bare, core.COMMON.no)) { d.name = bare; got.push('name'); }
  }
  return got;
}

// ---------- replies ----------
const svcListAr = () => SERVICES.map((s) => `• ${s.ar}: ${s.priceAr}`).join('\n');
const svcListEn = () => SERVICES.map((s) => `• ${s.en}: ${s.priceEn}`).join('\n');

function priceReply(session, text) {
  const svc = findService(text);
  if (svc) {
    return L(session, `${svc.ar}: ${svc.priceAr}، حوالي ${core.arDigits(svc.mins)} دقيقة مع ${svc.by.map((b) => sty(b).ar).join(' أو ')}. أحجزلك ميعاد؟`,
      `${svc.en}: ${svc.priceEn}, about ${svc.mins} minutes with ${svc.by.map((b) => sty(b).en).join(' or ')}. Shall I book you in?`);
  }
  return L(session, `دي أسعارنا:\n${svcListAr()}\n\nالأسعار بتختلف حسب طول الشعر في الصبغة والكيراتين. أحجزلك ميعاد؟`,
    `Here are our prices:\n${svcListEn()}\n\nColour and keratin vary with hair length. Shall I book you in?`);
}
function stylistReply(session) {
  const list = STYLISTS.map((s) => `• ${session.lang === 'en' ? s.en : s.ar}: ${session.lang === 'en' ? s.note.en : s.note.ar}`).join('\n');
  return L(session, `فريقنا:\n${list}\n\nتحبي أحجزلك مع واحدة منهم؟`, `Our team:\n${list}\n\nWould you like me to book you with one of them?`);
}
function factReply(session, text) {
  const n = norm(text);
  const toks = core.tokens(n);
  let best = null, bestLen = 0;
  for (const f of FACTS) for (const k of f.kw) if (core.matches(n, toks, k) && norm(k).length > bestLen) { best = f; bestLen = norm(k).length; }
  return best ? L(session, best.ar, best.en) : null;
}
function hoursReply(session) {
  return L(session, `بنفتح ${cfg.hoursAr}.`, `We are open ${cfg.hoursEn}.`);
}
function locationReply(session) {
  return L(session, `📍 ${cfg.addressAr}\n🕐 ${cfg.hoursAr}\nفيه ركنة قدام الصالون.`, `📍 ${cfg.addressEn}\n🕐 ${cfg.hoursEn}\nStreet parking in front.`);
}

function ask(session, step) {
  const d = session.data;
  switch (step) {
    case 'service':
      return L(session, 'تحبي إيه؟ قص، سشوار، صبغة، كيراتين، مانيكير، باديكير ولا مكياج؟', 'What would you like: haircut, blow-dry, colour, keratin, manicure, pedicure or makeup?');
    case 'stylist': {
      const pool = candidates(d).map((x) => styName(session, x));
      return L(session, `مع مين تحبي؟ ${pool.join(' أو ')}، أو أي حد متاح.`, `Who would you like? ${pool.join(' or ')}, or whoever is free.`);
    }
    case 'day':
      return L(session, 'أنهي يوم يناسبك؟', 'Which day suits you?');
    case 'time':
      return L(session, 'الساعة كام؟ بنستقبل من ١٠ الصبح لـ ١٠ بالليل، والجمعة من ٢ العصر.', 'What time? We take clients 10 AM to 10 PM, and on Friday from 2 PM.');
    case 'name':
      return L(session, 'الحجز باسم مين؟', 'What name is the booking under?');
    default:
      return confirmCard(session);
  }
}
function nextMissing(d) {
  if (!d.serviceId) return 'service';
  if (!d.stylist && svcOf(d.serviceId).by.length > 1) {
    if (d.stylistAsked) d.stylist = 'any';
    else return 'stylist';
  }
  if (!d.day) return 'day';
  if (d.timeMin == null) return 'time';
  if (!d.name) return 'name';
  return null;
}
function confirmCard(session) {
  const d = session.data;
  session.flow = 'confirm';
  const sid = freeStylist(d, d.timeMin);
  d.assigned = sid;
  const s = svcOf(d.serviceId);
  return L(session,
    `أكدلي الحجز:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n✂️ ${s.ar}، ${s.priceAr}\n💁‍♀️ مع ${sty(sid).ar}\n📅 ${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)}\n📍 ${cfg.addressAr}\n\nصح كده؟ (أيوه للتأكيد)`,
    `Please confirm the booking:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n✂️ ${s.en}, ${s.priceEn}\n💁‍♀️ With ${sty(sid).en}\n📅 ${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)}\n📍 ${cfg.addressEn}\n\nIs that right? (say "yes" to confirm)`);
}
function doneReply(session) {
  const d = session.data;
  const sid = d.assigned && stylistFree(d.assigned, d.day, d.timeMin) ? d.assigned : freeStylist(d, d.timeMin);
  if (!sid) { session.flow = 'trial'; return advance(session); }
  const ref = refCode(cfg.refPrefix);
  bookings.set(ref, { day: d.day, timeMin: d.timeMin, stylist: sid, service: d.serviceId, name: d.name, phone: d.phone });
  session.flow = null;
  session.data = {};
  session.pendingAlts = null;
  const s = svcOf(d.serviceId);
  return L(session,
    `اتحجز ✅\nرقم الحجز: ${ref}\n${d.name}، ${s.ar} مع ${sty(sid).ar} ${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)}\n\nالإلغاء مجاني قبلها بـ ٣ ساعات. للإلغاء أو التعديل ابعتلي رقم الحجز.${d.phone ? ` لو حصل تغيير هنكلمك على ${d.phone}.` : ''}`,
    `Booked ✅\nReference: ${ref}\n${d.name}, ${s.en} with ${sty(sid).en}, ${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)}\n\nCancelling is free up to 3 hours before. To cancel or move it, send me the reference.${d.phone ? ` If anything changes we call you on ${d.phone}.` : ''}`);
}
function advance(session) {
  const d = session.data;
  if (d.serviceId && d.stylist && d.stylist !== 'any' && !svcOf(d.serviceId).by.includes(d.stylist)) {
    const who = styName(session, d.stylist);
    const pool = svcOf(d.serviceId).by.map((x) => styName(session, x)).join(session.lang === 'en' ? ' or ' : ' أو ');
    d.stylist = null;
    return L(session, `${who} مش بتعمل ${svcName(session, d.serviceId)}، بس ${pool} بيعملوها. تحبي مين؟`, `${who} does not do ${svcName(session, d.serviceId)}, but ${pool} do. Who would you like?`);
  }
  if (d.day && d.timeMin != null && !freeStylist(d, d.timeMin)) {
    if (weekdayOf(d.day) === 5 && d.timeMin < 14 * 60) {
      d.timeMin = null;
      return L(session, 'الجمعة بنفتح ٢ العصر. الساعة كام تحبي؟', 'On Friday we open at 2 PM. What time works?');
    }
    const alts = nextSlots(d, d.timeMin);
    d.timeMin = null;
    session.pendingAlts = alts;
    return L(session, `الوقت ده مليان${d.stylist && d.stylist !== 'any' ? ' عند ' + styName(session, d.stylist) : ''}. أقرب مواعيد فاضية: ${alts.map((m) => fmtTime(fromMinutes(m), true)).join(' / ') || 'مفيش في نفس اليوم'}. تحبي واحد منهم؟`,
      `That slot is full${d.stylist && d.stylist !== 'any' ? ' with ' + styName(session, d.stylist) : ''}. Nearest open times: ${alts.map((m) => fmtTime(fromMinutes(m), false)).join(' / ') || 'nothing that day'}. Would one of those work?`);
  }
  const step = nextMissing(d);
  if (!step) return confirmCard(session);
  session.step = step;
  if (step === 'stylist') d.stylistAsked = true;
  return ask(session, step);
}
function startBooking(session, text) {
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
    if (JSON.stringify(d) === before && text.trim().length <= 30) fill(session, text, 'name');
    if (JSON.stringify(d) !== before) return [advance(session)];
    return [L(session, 'قولي "أيوه" للتأكيد، أو قولي إيه اللي يتغير (الخدمة، اليوم، الوقت أو الاسم).', 'Say "yes" to confirm, or tell me what to change (service, day, time or name).')];
  }
  const step = session.step || nextMissing(d);
  const got = fill(session, text, step);
  if (step === 'stylist' && !got.includes('stylist') && !d.stylist) { d.stylist = 'any'; got.push('stylist'); }
  if (got.includes('time')) session.pendingAlts = null;
  if (!got.length) {
    session.fails = (session.fails || 0) + 1;
    if (session.fails >= 3) {
      session.fails = 0;
      session.flow = 'cb_name';
      session.callback = { kind: 'booking' };
      session.data = {};
      return [L(session, 'خليني أسجل طلبك وفريقنا يكلمك ويحجزلك. اسمك الكريم؟', 'Let me log it and have the team call you to book. May I have your name?')];
    }
    return [ask(session, step)];
  }
  session.fails = 0;
  return [advance(session)];
}

// ---------- cancel / move by reference ----------
function lookup(text) {
  const ref = (stripPhone(text).match(/\b[A-Za-z]{2}-?\d{3,5}\b/) || [])[0];
  const phone = extractPhone(text);
  for (const [r, v] of bookings) {
    if ((ref && r.toUpperCase().replace('-', '') === ref.toUpperCase().replace('-', '')) || (phone && v.phone === phone)) return [r, v];
  }
  return [null, null];
}
function startChange(session, kind, text) {
  const [r, v] = lookup(text);
  session.data = {};
  if (!v) {
    session.flow = 'change_ref';
    session.changeKind = kind;
    return L(session, 'ابعتلي رقم الحجز (زي LS-1234) أو رقم الموبايل اللي اتحجز بيه وأنا ألاقيه.', 'Send me the booking reference (like LS-1234) or the mobile number it was booked with and I will find it.');
  }
  if (kind === 'cancel') {
    bookings.delete(r);
    session.flow = null;
    return L(session, `اتلغى الحجز ${r} ✅ الوقت اتفتح لغيرك. لو حابة تحجزي تاني أنا هنا.`, `Booking ${r} is cancelled ✅ The slot is free again. If you want a new one, I am here.`);
  }
  session.flow = 'change_when';
  session.change = v;
  session.changeRef = r;
  return L(session, `لاقيت الحجز ${r}: ${svcName(session, v.service)} مع ${styName(session, v.stylist)} ${v.day} الساعة ${fmtTime(fromMinutes(v.timeMin), true)}. أنهي يوم ووقت تحبي بدل كده؟`,
    `Found booking ${r}: ${svcName(session, v.service)} with ${styName(session, v.stylist)}, ${v.day} at ${fmtTime(fromMinutes(v.timeMin), false)}. What day and time would you like instead?`);
}
function handleChangeRef(session, text) {
  const [r] = lookup(text);
  if (!r) return L(session, 'مش لاقي حجز بالرقم ده. اتأكدي من الرقم (زي LS-1234) أو ابعتي رقم الموبايل.', 'No booking matches that. Check the reference (like LS-1234) or send the mobile number.');
  return startChange(session, session.changeKind || 'cancel', text);
}
function handleChangeWhen(session, text) {
  text = franco(text);
  const v = session.change;
  const day = extractDay(text) || v.day;
  let tm = parseTime(text);
  if (!tm) {
    const bare = norm(stripPhone(text)).match(/^\s*(\d{1,2})(?::(\d{2}))?\s*$/);
    if (bare) { let hh = Number(bare[1]); if (hh >= 1 && hh <= 9) hh += 12; tm = { hh, mm: bare[2] ? Number(bare[2]) : 0 }; }
  }
  const t = tm ? minutes(tm) : v.timeMin;
  if (!extractDay(text) && !tm) return L(session, 'قولي اليوم أو الساعة الجديدة.', 'Tell me the new day or time.');
  const probe = { day, stylist: v.stylist, serviceId: v.service };
  bookings.delete(session.changeRef);
  if (!stylistFree(v.stylist, day, t)) {
    bookings.set(session.changeRef, v);
    const alts = nextSlots(probe, t);
    return L(session, `الوقت ده مش متاح مع ${styName(session, v.stylist)}. أقرب مواعيد: ${alts.map((m) => fmtTime(fromMinutes(m), true)).join(' / ') || 'مفيش في نفس اليوم'}. قولي الوقت اللي يناسبك.`,
      `That time is not free with ${styName(session, v.stylist)}. Nearest: ${alts.map((m) => fmtTime(fromMinutes(m), false)).join(' / ') || 'nothing that day'}. Tell me which works.`);
  }
  const nv = { ...v, day, timeMin: t };
  bookings.set(session.changeRef, nv);
  session.flow = null;
  return L(session, `اتعدل ✅ ${session.changeRef}: ${svcName(session, v.service)} مع ${styName(session, v.stylist)} ${day} الساعة ${fmtTime(fromMinutes(t), true)}.`,
    `Moved ✅ ${session.changeRef}: ${svcName(session, v.service)} with ${styName(session, v.stylist)}, ${day} at ${fmtTime(fromMinutes(t), false)}.`);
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
    `أهلاً بيكي في ${cfg.nameAr} ${cfg.emoji} أنا المساعد الذكي للصالون. أقدر أقولك الأسعار والمواعيد، وأحجزلك مع الستايليست اللي تحبيها وتاخدي رقم حجز على طول. اسأليني براحتك.`,
    `Welcome to ${cfg.nameEn} ${cfg.emoji} I'm the salon's AI assistant. I can share prices and hours, and book you with the stylist you like and give you a reference right away. Ask me anything.`);
}
function nudge(session) {
  return pick([
    L(session, 'معاكي 💇‍♀️ تحبي تعرفي الأسعار، الفريق، ولا أحجزلك ميعاد؟', "I'm here 💇‍♀️ Prices, the team, or shall I book you in?"),
    L(session, 'تحت أمرك! أقدر أحجزلك ميعاد أو أقولك على الأسعار.', 'At your service: I can book you in or share the prices.'),
  ], session.turns);
}
function capabilities(session) {
  return L(session, 'أقدر أحجزلك ميعاد مع الستايليست، أقولك أسعار الخدمات، الفريق، المواعيد والعنوان، وألغي أو أعدل أي حجز برقم الحجز.',
    'I can book an appointment with a stylist, share service prices, the team, hours and address, and cancel or move a booking with its reference.');
}
function deflect(session) {
  return L(session, 'أنا مساعد الصالون، مش هقدر أخرج عن شغلي 😄 بس أقدر أحجزلك ميعاد أحسن من أي إجابة. تحبي إيه؟',
    "I'm the salon assistant, so I'll stay in my lane 😄 But I can book you in better than any answer. What would you like?");
}
function fallback(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  return pick([
    L(session, 'خليني أساعدك: أقدر أقولك الأسعار والفريق، أو أحجزلك ميعاد. تحبي نبدأ بإيه؟', 'Let me help: I can share prices and the team, or book you in. Where shall we start?'),
    L(session, 'قوليلي إيه اللي محتاجاه (قص، صبغة، أظافر، مكياج) وأنا أرشحلك الستايليست وأحجزلك.', 'Tell me what you need (cut, colour, nails, makeup) and I will suggest the stylist and book you.'),
  ], session.turns);
}

function answer(session, text) {
  if (session.flow === 'cb_name' || session.flow === 'cb_phone') return [handleCallback(session, text)];
  if (session.flow === 'change_ref') return [handleChangeRef(session, text)];
  if (session.flow === 'change_when') return [handleChangeWhen(session, text)];
  if (session.flow === 'trial' || session.flow === 'confirm') {
    if (hasAny(text, core.COMMON.exit) && !hasAny(text, core.COMMON.yes)) {
      session.flow = null; session.data = {}; session.pendingAlts = null;
      return [L(session, 'تمام، وقفت هنا 😊 لو حبيتي تحجزي قولي "عايزة أحجز".', 'Fine, I stopped there 😊 Say "book" whenever you want to.')];
    }
    if (core.questionLike(text) && !extractDay(text) && !parseTime(text)) {
      const info = infoAnswer(session, text);
      if (info) return [info, session.flow === 'confirm' ? confirmCard(session) : ask(session, session.step || nextMissing(session.data))];
    }
    return handleFlow(session, text);
  }
  const hasRef = /\b[A-Za-z]{2}-?\d{3,5}\b/.test(stripPhone(text));
  if (hasAny(text, INTENTS.cancel) && (hasRef || extractPhone(text) || hasAny(text, ['حجز', 'الحجز', 'ميعاد', 'الميعاد', 'موعد', 'booking', 'appointment', 'reservation', 'my booking']))) return [startChange(session, 'cancel', text)];
  if (hasAny(text, INTENTS.reschedule) && (hasRef || extractPhone(text) || hasAny(text, ['حجز', 'الحجز', 'ميعاد', 'الميعاد', 'موعد', 'booking', 'appointment', 'my booking']))) return [startChange(session, 'move', text)];
  if (hasAny(text, core.COMMON.greeting) && text.trim().length < 25) return [greeting(session)];
  if (hasAny(text, core.COMMON.capabilities)) return [capabilities(session)];
  if (hasAny(text, INTENTS.book) && /عايز|عاوز|عايزة|عايزه|أحجز|احجز|book|want|حابب|حابة|ممكن|need|would like/i.test(norm(text))) return [startBooking(session, text)];
  const fact = factReply(session, text);
  if (fact) return [fact];
  if (hasAny(text, INTENTS.price)) return [priceReply(session, text)];
  if (hasAny(text, INTENTS.stylist)) return [stylistReply(session)];
  if (hasAny(text, INTENTS.hours)) return [hoursReply(session)];
  if (hasAny(text, INTENTS.location)) return [locationReply(session)];
  if (hasAny(text, INTENTS.book) || findService(text)) return [startBooking(session, text)];
  return null;
}
function infoAnswer(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  if (hasAny(text, INTENTS.price)) return priceReply(session, text);
  if (hasAny(text, INTENTS.stylist)) return stylistReply(session);
  if (hasAny(text, INTENTS.hours)) return hoursReply(session);
  if (hasAny(text, INTENTS.location)) return locationReply(session);
  return null;
}
function systemPrompt(session) {
  return `You are the WhatsApp assistant of ${cfg.nameEn} (${cfg.nameAr}), a ${cfg.typeEn} in Cairo. The salon is fictional; this is a demo.
Reply in ${session.lang === 'en' ? 'English' : 'Egyptian Arabic'} unless the client clearly uses the other language. Under 40 words, warm and factual.
Facts: hours ${cfg.hoursEn}. Services: ${SERVICES.map((s) => `${s.en} ${s.priceEn}`).join('; ')}. Stylists: ${STYLISTS.map((s) => `${s.en} (${s.note.en})`).join('; ')}. Cancelling is free up to 3 hours before.
Rules: never invent prices, offers or stylists. Never give medical or skin advice: suggest a patch test and the stylist. Never say "I can't" or "I don't know".`;
}

module.exports = {
  slug: cfg.slug,
  meta: { nameAr: cfg.nameAr, nameEn: cfg.nameEn, emoji: cfg.emoji, chips: cfg.chips, footerEn: cfg.footerEn, typeEn: cfg.typeEn },
  answer, greeting, nudge, capabilities, deflect, fallback, systemPrompt, startCallback,
  _reset() { bookings.clear(); },
  _bookings: bookings,
};
