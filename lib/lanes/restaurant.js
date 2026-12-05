// Lane: restaurant / café. Fictional venue, real reservation behaviour:
// a table inventory per 30-minute slot, a hold window, a terrace minimum, and a
// groups policy that hands parties of 9+ to the events team.

const core = require('../core');
const { L, pick, hasAny, extractPhone, extractDay, weekdayOf, parseTime, fmtTime, minutes, fromMinutes, extractName, norm, stripPhone, refCode } = core;

const cfg = {
  slug: 'restaurant',
  nameAr: 'كافيه ليمون',
  nameEn: 'Laymoun Café',
  emoji: '🍋',
  typeEn: 'café-restaurant',
  addressAr: '٩ شارع البرازيل، الزمالك، القاهرة',
  addressEn: '9 Brazil St., Zamalek, Cairo',
  hoursAr: 'يومياً من ٩ الصبح لـ ١ بعد نص الليل، والمطبخ بيقفل ١٢:٣٠',
  hoursEn: 'Daily 9:00 AM to 1:00 AM, kitchen closes 12:30 AM',
  chips: ['عايز أحجز طاولة 📅', 'المنيو بكام؟ 💰', 'بتقفلوا امتى؟ 🕐', 'عندكم تراس؟ 🌿', 'Do you speak English?'],
  footerEn: 'Interactive demo built by the5vs. Laymoun Café is fictional, nothing is sent to a real restaurant.',
  refPrefix: 'LM',
  openMin: 12 * 60,        // reservations start at noon
  lastSeatingMin: 23 * 60 + 30,
  slotStep: 30,
  holdMinutes: 15,
  insideTables: 8,
  terraceTables: 4,
  terraceMinimum: 350,     // EGP per person, Fri and Sat after 8pm
  serviceCharge: '12%',
  eventsFrom: 9,
};

const menu = [
  { id: 'breakfast', ar: 'فطار شرقي', en: 'Oriental breakfast', priceAr: '١٨٠ جنيه', priceEn: 'EGP 180', kw: ['فطار', 'فطور', 'breakfast'] },
  { id: 'shakshuka', ar: 'شكشوكة', en: 'Shakshuka', priceAr: '١٤٥ جنيه', priceEn: 'EGP 145', kw: ['شكشوكه', 'شكشوكة', 'shakshuka'] },
  { id: 'feteer', ar: 'فطير مشلتت', en: 'Feteer meshaltet', priceAr: '١٦٥ جنيه', priceEn: 'EGP 165', kw: ['فطير', 'مشلتت', 'feteer'] },
  { id: 'club', ar: 'كلوب ساندويتش', en: 'Club sandwich', priceAr: '١٦٥ جنيه', priceEn: 'EGP 165', kw: ['كلوب', 'ساندويتش', 'sandwich', 'club'] },
  { id: 'burger', ar: 'برجر ليمون', en: 'Laymoun burger', priceAr: '١٩٥ جنيه', priceEn: 'EGP 195', kw: ['برجر', 'burger'] },
  { id: 'chicken', ar: 'فراخ مشوية', en: 'Grilled chicken', priceAr: '٣٢٠ جنيه', priceEn: 'EGP 320', kw: ['فراخ', 'دجاج', 'chicken', 'grill'] },
  { id: 'mixed', ar: 'مشاوي مشكلة', en: 'Mixed grill', priceAr: '٤٨٠ جنيه', priceEn: 'EGP 480', kw: ['مشاوي', 'مشويات', 'mixed grill', 'kebab', 'كباب', 'kofta', 'كفته'] },
  { id: 'pasta', ar: 'باستا ألفريدو', en: 'Alfredo pasta', priceAr: '٢١٠ جنيه', priceEn: 'EGP 210', kw: ['باستا', 'مكرونه', 'pasta'] },
  { id: 'fish', ar: 'بلطي مشوي', en: 'Grilled tilapia', priceAr: '٢٦٠ جنيه', priceEn: 'EGP 260', kw: ['سمك', 'بلطي', 'fish', 'seafood'] },
  { id: 'espresso', ar: 'إسبريسو', en: 'Espresso', priceAr: '٦٥ جنيه', priceEn: 'EGP 65', kw: ['اسبريسو', 'espresso'] },
  { id: 'flatwhite', ar: 'فلات وايت', en: 'Flat white', priceAr: '٨٥ جنيه', priceEn: 'EGP 85', kw: ['فلات وايت', 'flat white', 'latte', 'لاتيه', 'cappuccino', 'كابتشينو', 'coffee', 'قهوة', 'قهوه'] },
  { id: 'turkish', ar: 'قهوة تركي', en: 'Turkish coffee', priceAr: '٥٥ جنيه', priceEn: 'EGP 55', kw: ['تركي', 'turkish'] },
  { id: 'lemonade', ar: 'ليموناضة بالنعناع', en: 'Mint lemonade', priceAr: '٧٥ جنيه', priceEn: 'EGP 75', kw: ['ليموناضه', 'ليمون', 'lemonade', 'juice', 'عصير'] },
  { id: 'omali', ar: 'أم علي', en: 'Om Ali', priceAr: '١٢٠ جنيه', priceEn: 'EGP 120', kw: ['ام علي', 'أم علي', 'om ali'] },
  { id: 'cheesecake', ar: 'تشيز كيك', en: 'Cheesecake', priceAr: '١١٠ جنيه', priceEn: 'EGP 110', kw: ['تشيز', 'cheesecake', 'cake', 'كيك', 'dessert', 'حلو'] },
  { id: 'shisha', ar: 'شيشة', en: 'Shisha', priceAr: '٩٠ جنيه', priceEn: 'EGP 90', kw: ['شيشه', 'شيشة', 'shisha', 'hookah'] },
];

const FACTS = [
  { id: 'terrace', kw: ['تراس', 'تراسه', 'بره', 'خارجي', 'outdoor', 'terrace', 'outside', 'rooftop', ' Nile', 'نيل'],
    ar: 'أيوه عندنا تراس على النيل بـ ٤ ترابيزات، وبيتفتح من ٥ العصر. الحجز عليه بيأكد قبلها بساعتين لأن الجو ممكن يغير الخطة.',
    en: 'Yes, we have a Nile-view terrace with 4 tables, open from 5 PM. Terrace bookings are confirmed two hours ahead because weather can change the plan.' },
  { id: 'vegan', kw: ['vegan', 'نباتي', 'نباتى', 'vegetarian', 'veg', 'gluten', 'جلوتين', 'allergy', 'حساسيه', 'حساسية'],
    ar: 'عندنا أطباق نباتية (شكشوكة، فطير، باستا) وأطباق من غير جلوتين (مشاوي وأسماك). قولنا أي حساسية عندك قبل الأوردر والمطبخ يظبطها.',
    en: 'We have vegetarian plates (shakshuka, feteer, pasta) and gluten-free ones (grills and fish). Tell us any allergy before you order and the kitchen works around it.' },
  { id: 'kids', kw: ['اطفال', 'أطفال', 'kids', 'kid', 'child', 'children', 'عربيه اطفال', 'stroller'],
    ar: 'الأطفال مرحب بيهم في أي وقت، وعندنا كراسي أطفال ومساحة في الدور الأرضي بتستوعب عربية الطفل. مفيش منطقة لعب، بس المكان هادي قبل ٧.',
    en: 'Children are welcome any time. We have high chairs and space on the ground floor for a stroller. No play area, but it is calm before 7 PM.' },
  { id: 'parking', kw: ['باركن', 'باركينج', 'parking', 'ركن', 'ركنه', 'عربيه', 'عربية', 'car'],
    ar: 'فيه فاليه باركنج في شارع البرازيل بجنبنا بـ ٤٠ جنيه في الساعة، والشارع نفسه باركنج بعد ٩ بالليل.',
    en: 'There is valet parking on Brazil St. next door at EGP 40 an hour, and street parking opens up after 9 PM.' },
  { id: 'wifi', kw: ['واي فاي', 'wifi', 'wi-fi', 'انترنت', 'انترنت', 'internet'],
    ar: 'الواي فاي مجاني، الباسورد على الكارت اللي على الترابيزة.',
    en: 'Wi-Fi is free, the password is on the card on your table.' },
  { id: 'birthday', kw: ['عيد ميلاد', 'birthday', 'كيك', 'cake', 'مناسبه', 'مناسبة', 'تورتة', 'تورته'],
    ar: 'بنعملك عيد الميلاد: تورتة من عندنا ٣٥٠ جنيه، أو تجيب تورتتك وبناخد ١٥٠ جنيه رسوم تقديم. بنزين الترابيزة لو عايز مفاجأة.',
    en: 'We do birthdays: a cake from us is EGP 350, or bring your own and we charge EGP 150 to serve it. We can decorate the table if you want a surprise.' },
  { id: 'delivery', kw: ['دليفري', 'توصيل', 'delivery', 'deliver', 'طلبات', 'talabat', 'elmenus', 'takeaway', 'تيك اواي', 'بتوصلوا', 'توصلوا', 'بتوصل'],
    ar: 'الطلب على البيت من خلال طلبات والمنيو، ومفيش توصيل من عندنا مباشرة. الاستلام من الفرع متاح عادي.',
    en: 'Delivery runs through Talabat and Elmenus, we do not deliver directly. Pickup from the branch is always available.' },
  { id: 'payment', kw: ['فيزا', 'كارت', 'كاش', 'دفع', 'payment', 'pay', 'visa', 'card', 'instapay', 'انستاباي', 'فوري'],
    ar: 'بندفع كاش أو فيزا أو انستاباي، وفيه ١٢٪ خدمة على الفاتورة. مفيش حد أدنى غير على التراس يوم الجمعة والسبت بعد ٨.',
    en: 'Cash, visa or InstaPay. There is a 12% service charge, and no minimum except on the terrace on Friday and Saturday after 8 PM.' },
  { id: 'minimum', kw: ['حد ادنى', 'حد أدنى', 'minimum', 'minimum charge', 'خدمه', 'خدمة', 'service charge'],
    ar: 'الخدمة ١٢٪ على كل فاتورة. الحد الأدنى ٣٥٠ جنيه للفرد على التراس يوم الجمعة والسبت بعد ٨ بالليل بس.',
    en: 'Service is 12% on every bill. The EGP 350 per person minimum applies only to the terrace on Friday and Saturday after 8 PM.' },
  { id: 'dress', kw: ['dress code', 'لبس', 'دريس', 'smart casual'],
    ar: 'مفيش دريس كود، بس بنفضل سمارت كاجوال بعد ٧ بالليل.',
    en: 'No dress code, though we lean smart casual after 7 PM.' },
  { id: 'ramadan', kw: ['رمضان', 'ramadan', 'افطار', 'إفطار', 'سحور', 'iftar', 'suhoor'],
    ar: 'في رمضان بنفتح ٥ العصر، وعندنا إفطار وسحور. الإفطار بيتم حجزه مسبقاً لأن الأماكن بتخلص.',
    en: 'In Ramadan we open at 5 PM with iftar and suhoor. Iftar is booked in advance because it fills up.' },
  { id: 'sports', kw: ['ماتش', 'match', 'football', 'كوره', 'شاشه', 'screen', 'اهلاوي', 'zamalek'],
    ar: 'بنزيع الماتشات الكبيرة على شاشة الدور الأول، وبنعلنها قبلها بيوم. الحجز بيتفضل قبل الماتش بساعتين.',
    en: 'We show the big matches on the ground-floor screen and announce them a day ahead. Bookings open two hours before kick-off.' },
  { id: 'waitlist', kw: ['ويتنج', 'waitlist', 'طابور', 'مستني', 'waiting', 'دور', 'من غير حجز', 'walk in', 'walk-in'],
    ar: 'من غير حجز بنستقبلك لو فيه مكان، ولو مليان بتحط اسمك في قائمة الانتظار وبنكلمك أول ما ترابيزة تفضى.',
    en: 'Without a booking we seat you if a table is free. If it is full, you go on the waitlist and we call you the moment a table frees up.' },
];

const INTENTS = {
  price: ['سعر', 'اسعار', 'بكام', 'كام', 'منيو', 'menu', 'price', 'prices', 'cost', 'how much', 'fee', 'rates', 'منيو'],
  hours: ['مواعيد', 'بتفتحوا', 'بتقفلوا', 'شغالين', 'hours', 'open', 'opening', 'closing', 'close', 'what time', 'بتفتح'],
  location: ['فين', 'عنوان', 'مكان', 'location', 'address', 'where', 'located', 'directions', 'لوكيشن', 'المكان'],
  reserve: ['احجز', 'حجز', 'ميعاد', 'موعد', 'طاوله', 'طاولة', 'ترابيزه', 'ترابيزة', 'book', 'bokk', 'bokking', 'booking', 'reserve', 'reservaton', 'reservation', 'table', 'tabel', 'tabl', 'a7gz', '7agz', 'm3ad', 'مواعيد طاولة'],
  events: ['مؤتمر', 'كونفرنس', 'event', 'events', 'عزومه', 'عزومة', 'حفله', 'حفلة', 'birthday party', 'شركه', 'شركة', 'corporate', 'جروب كبير', 'large group'],
  cancel: core.COMMON.cancel,
  reschedule: [...core.COMMON.reschedule, 'ااجل', 'أأجل', 'اجله', 'أجله'],
};

// ---------- table inventory ----------
// Seeded weekend occupancy so the demo behaves like a real book: Friday and Saturday
// evenings are already full, which is exactly the case a reservation bot has to handle.
const reservations = new Map(); // ref -> { day, timeMin, area, party, name, phone }
let seed = 0;

function usedTables(weekday, mins, area) {
  const weekend = weekday === 5 || weekday === 6;
  if (area === 'terrace') {
    if (weekend && mins >= 20 * 60 && mins <= 21 * 60 + 30) return cfg.terraceTables;
    if (weekend && mins >= 19 * 60) return 2;
    return 0;
  }
  if (weekend && mins >= 20 * 60 && mins <= 21 * 60 + 30) return cfg.insideTables;
  if (weekend && mins >= 19 * 60) return 5;
  if (mins >= 20 * 60 && mins <= 21 * 60) return 4;
  return 1;
}

function tablesFor(party) {
  return party <= 4 ? 1 : 2;
}
function capacityLeft(day, timeMin, area) {
  const wd = weekdayOf(day);
  const base = usedTables(wd, timeMin, area);
  let live = 0;
  for (const r of reservations.values()) {
    if (r.day === day && r.timeMin === timeMin && r.area === area) live += tablesFor(r.party);
  }
  const total = area === 'terrace' ? cfg.terraceTables : cfg.insideTables;
  return total - base - live;
}

// ---------- extraction ----------
const AR_WORDS = { 'لحالي': 1, 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تسعه': 9, 'عشره': 10 };
function extractParty(text) {
  const t = norm(stripPhone(text));
  const m = t.match(/(?:table for|tabel for|for|le|طاوله ل|طاولة ل|لـ|ل)\s*(\d{1,2})/) || t.match(/(\d{1,2})\s*(?:people|persons|pax|guests|adults|ashkhas|افراد|أفراد|اشخاص|أشخاص|ضيوف|ضيوف)/);
  if (m) { const n = Number(m[1]); if (n >= 1 && n <= 30) return n; }
  if (/لحالي|just me|only me|by myself|مفرد/.test(t)) return 1;
  for (const [w, n] of Object.entries(AR_WORDS)) if (hasAny(t, [w])) return n;
  return null;
}
function extractArea(text) {
  const t = norm(text);
  if (/تراس|تراسه|بره|خارجي|outdoor|terrace|outside|rooftop/.test(t)) return 'terrace';
  if (/داخل|جوه|جوّه|inside|indoor/.test(t)) return 'inside';
  return null;
}
function fill(session, text, step) {
  const d = session.data;
  const got = [];
  let party = extractParty(text);
  if (!party && step === 'party') {
    const bare = norm(stripPhone(text)).match(/^\s*(\d{1,2})\s*$/);
    if (bare && Number(bare[1]) >= 1 && Number(bare[1]) <= 30) party = Number(bare[1]);
  }
  if (party) { d.party = party; got.push('party'); }
  const day = extractDay(text);
  if (day) { d.day = day; got.push('day'); }
  let tm = parseTime(text);
  if (!tm && step === 'time') {
    const bare = norm(stripPhone(text)).match(/^\s*(\d{1,2})(?::(\d{2}))?\s*$/);
    if (bare) { let hh = Number(bare[1]); if (hh >= 1 && hh <= 11) hh += 12; tm = { hh, mm: bare[2] ? Number(bare[2]) : 0 }; }
  }
  if (tm) { d.timeMin = minutes(tm); got.push('time'); }
  const area = extractArea(text);
  if (area) { d.area = area; got.push('area'); }
  const ph = extractPhone(text);
  if (ph) { d.phone = ph; got.push('phone'); }
  const nm = extractName(text, step === 'name' || (step === 'time' && core.bareNameOk(text)));
  if (nm && !hasAny(nm, core.COMMON.yes)) { d.name = nm; got.push('name'); }
  if (step === 'name' && !d.name && text.trim().length <= 30 && !party && !day && !tm) {
    const bare = core.cleanName(stripPhone(text));
    if (bare && bare.length >= 2 && !core.questionLike(bare)) { d.name = bare; got.push('name'); }
  }
  return got;
}
function nextMissing(d) {
  if (!d.party) return 'party';
  if (d.party >= cfg.eventsFrom) return 'events';
  if (!d.day) return 'day';
  if (d.timeMin == null) return 'time';
  if (!d.name) return 'name';
  return null; // phone is offered on the confirm card
}

// ---------- availability ----------
function alternatives(day, timeMin, area, party) {
  const out = [];
  const step = cfg.slotStep;
  for (let delta = step; delta <= 120; delta += step) {
    for (const sign of [1, -1]) {
      const m = timeMin + sign * delta;
      if (m < cfg.openMin || m > cfg.lastSeatingMin) continue;
      if (capacityLeft(day, m, area) >= tablesFor(party)) out.push({ timeMin: m, area });
      if (out.length >= 3) return out;
    }
  }
  const other = area === 'terrace' ? 'inside' : 'terrace';
  if (capacityLeft(day, timeMin, other) >= tablesFor(party)) out.push({ timeMin, area: other });
  return out;
}
const areaAr = (a) => (a === 'terrace' ? 'التراس' : 'الداخل');
const areaEn = (a) => (a === 'terrace' ? 'the terrace' : 'inside');

// ---------- replies ----------
const menuListAr = () => menu.map((m) => `• ${m.ar}: ${m.priceAr}`).join('\n');
const menuListEn = () => menu.map((m) => `• ${m.en}: ${m.priceEn}`).join('\n');

function menuReply(session, text) {
  const n = norm(text);
  const hit = menu.find((m) => m.kw.some((k) => core.matches(n, core.tokens(n), k)));
  if (hit) {
    return L(session, `${hit.ar} بـ ${hit.priceAr}. لو حابب تحجز طاولة قولي "احجز".`,
      `${hit.en} is ${hit.priceEn}. If you'd like a table, say "book".`);
  }
  return L(session,
    `ده منيو ليمون 🍋\n${menuListAr()}\n\nالخدمة ١٢٪. تحب أحجزلك طاولة؟`,
    `Here is the Laymoun menu 🍋\n${menuListEn()}\n\nService charge is 12%. Would you like me to book a table?`);
}
function hoursReply(session) {
  return L(session, `بنفتح ${cfg.hoursAr}. آخر حجز للعشاء ١١:٣٠ بالليل. تحب أحجزلك؟`,
    `We're open ${cfg.hoursEn}. Last dinner seating is 11:30 PM. Shall I book you a table?`);
}
function locationReply(session) {
  return L(session, `📍 ${cfg.addressAr}\n🕐 ${cfg.hoursAr}\nفاليه باركنج بجنبنا بـ ٤٠ جنيه في الساعة.`,
    `📍 ${cfg.addressEn}\n🕐 ${cfg.hoursEn}\nValet parking next door, EGP 40 an hour.`);
}
function factReply(session, text) {
  const n = norm(text);
  const toks = core.tokens(n);
  let best = null, bestLen = 0;
  for (const f of FACTS) for (const k of f.kw) {
    if (core.matches(n, toks, k) && norm(k).length > bestLen) { best = f; bestLen = norm(k).length; }
  }
  return best ? L(session, best.ar, best.en) : null;
}
function eventsReply(session, party) {
  return L(session,
    `المجموعات من ${cfg.eventsFrom} أفراد وطالع بنحولها لفريق المناسبات، وهو اللي بيرتب الترابيزة والمنيو معاك. سيبلي اسمك ورقمك وهو يكلمك في نفس اليوم.\n\nاسمك؟`,
    `Groups of ${cfg.eventsFrom} or more go to our events team, who arrange the table and set menu with you. Leave your name and number and they call you the same day.\n\nYour name?`);
}

function ask(session, step) {
  const d = session.data;
  switch (step) {
    case 'party':
      return L(session, 'كام فرد؟ (المجموعات من ٩ وطالع ليها فريق مناسبات)', 'How many people? (Parties of 9+ go to our events team)');
    case 'day':
      return L(session, 'أنهي يوم؟ (النهارده، بكره، الجمعة...)', 'Which day? (today, tomorrow, Friday...)');
    case 'time':
      return L(session, `الساعة كام؟ بنستقبل حجوزات من ١٢ الضهر لـ ١١:٣٠ بالليل.`, `What time? We take reservations from 12 PM to 11:30 PM.`);
    case 'name':
      return L(session, 'الحجز باسم مين؟', 'What name is the booking under?');
    case 'phone':
      return L(session, 'ورقم موبايلك عشان نأكد الحجز عليه؟ (أو اكتب "بدون رقم")', 'And your mobile number so we can confirm? (or type "no number")');
    default:
      return confirmCard(session);
  }
}

function confirmCard(session) {
  const d = session.data;
  session.flow = 'confirm';
  const t = fmtTime(fromMinutes(d.timeMin), session.lang !== 'en');
  return L(session,
    `أكدلي الحجز:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n👥 ${core.arDigits(d.party)} أفراد\n${d.area === 'terrace' ? '🌿' : '🪑'} ${areaAr(d.area)}\n📅 ${d.day} الساعة ${t}\n\nصح كده؟ (أيوه للتأكيد، أو قولي إيه اللي يتغير)`,
    `Please confirm:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n👥 ${d.party} people\n${d.area === 'terrace' ? '🌿' : '🪑'} ${areaEn(d.area)}\n📅 ${d.day} at ${t}\n\nIs that right? (say "yes" to confirm, or tell me what to change)`);
}

function doneReply(session) {
  const d = session.data;
  const ref = refCode(cfg.refPrefix);
  reservations.set(ref, { day: d.day, timeMin: d.timeMin, area: d.area, party: d.party, name: d.name, phone: d.phone });
  const t = fmtTime(fromMinutes(d.timeMin), session.lang !== 'en');
  const min = d.area === 'terrace' && (weekdayOf(d.day) === 5 || weekdayOf(d.day) === 6) && d.timeMin >= 20 * 60;
  session.flow = null;
  session.data = {};
  return L(session,
    `اتحجز ✅\nرقم الحجز: ${ref}\n${d.name}، ${core.arDigits(d.party)} أفراد، ${areaAr(d.area)}، ${d.day} الساعة ${t}\n\nبنستناك، والترابيزة محجوزة ١٥ دقيقة بعد الميعاد.${min ? `\nالحد الأدنى على التراس يوم الجمعة والسبت بعد ٨ هو ${cfg.terraceMinimum} جنيه للفرد.` : ''}\n${d.phone ? `لو حصل تغيير هنكلمك على ${d.phone}.` : ''} للإلغاء أو التعديل ابعتلي رقم الحجز.`,
    `Booked ✅\nReference: ${ref}\n${d.name}, ${d.party} people, ${areaEn(d.area)}, ${d.day} at ${t}\n\nWe'll have your table ready and hold it 15 minutes past the time.${min ? `\nThe terrace minimum on Friday and Saturday after 8 PM is EGP ${cfg.terraceMinimum} per person.` : ''}\n${d.phone ? `If anything changes we'll call you on ${d.phone}.` : ''} To cancel or change it, send me the reference.`);
}

function startReservation(session, text) {
  session.flow = 'reserve';
  session.data = {};
  session.fails = 0;
  fill(session, text, null);
  return advance(session);
}

function advance(session) {
  const d = session.data;
  session.flow = 'reserve';
  // policy checks before asking for the next slot
  if (d.party && d.party >= cfg.eventsFrom) return eventsReply(session, d.party);
  if (d.area === 'terrace' && d.party > 4) {
    d.area = 'inside';
    return L(session, `ترابيزات التراس بتاخد ٤ أفراد، فحجزتلك داخل بس نفس الميعاد. لو عايز التراس لمجموعة أكبر ده بيتم مع فريق المناسبات.\n\n${ask(session, nextMissing(d) || 'name')}`,
      `Terrace tables seat 4, so I'll put you inside at the same time. For a bigger terrace party the events team handles it.\n\n${ask(session, nextMissing(d) || 'name')}`);
  }
  if (d.timeMin != null && d.timeMin < cfg.openMin) {
    d.timeMin = null;
    return L(session, `مفيش حجوزات قبل ١٢ الضهر، بس الفطار من غير حجز عادي. تحب أحجزلك من ١٢ وطالع؟ الساعة كام؟`,
      `We don't take reservations before noon, but breakfast is walk-in. Shall I book you from 12 PM? What time?`);
  }
  if (d.timeMin != null && d.timeMin > cfg.lastSeatingMin) {
    d.timeMin = null;
    return L(session, `آخر حجز ١١:٣٠ بالليل. تحب ١١ ولا ١١:٣٠؟`, `Last seating is 11:30 PM. Would 11:00 or 11:30 work?`);
  }
  if (d.day && d.timeMin != null && capacityLeft(d.day, d.timeMin, d.area) < tablesFor(d.party)) {
    const alts = alternatives(d.day, d.timeMin, d.area, d.party);
    d.timeMin = null;
    session.pendingAlts = alts;
    const list = alts.map((a) => `${fmtTime(fromMinutes(a.timeMin), session.lang !== 'en')} ${session.lang === 'en' ? areaEn(a.area) : areaAr(a.area)}`).join(' / ');
    return L(session,
      `الوقت ده مليان (${areaAr(d.area)}). أقرب متاح: ${list || 'مفيش في نفس اليوم'}.${alts.length ? ' تحب أحجزلك واحد منهم؟' : ' تحب أجرب يوم تاني؟'}`,
      `That slot is fully booked (${areaEn(d.area)}). Nearest available: ${list || 'nothing that day'}.${alts.length ? ' Shall I book one of those?' : ' Want me to try another day?'}`);
  }
  const step = nextMissing(d);
  if (!step) return confirmCard(session);
  session.step = step;
  return ask(session, step);
}

function handleFlow(session, text) {
  const d = session.data;
  if (session.pendingAlts && session.pendingAlts.length) {
    const idx = norm(stripPhone(text)).match(/^\s*([1-3١-٣])\s*$/) || (/(الاول|الأول|first)/.test(norm(text)) ? [null, '1'] : null);
    if (idx) {
      const i = Math.min(Number(idx[1] ? idx[1].replace(/[١-٣]/, (x) => '١٢٣'.indexOf(x) + 1) : 1) - 1, session.pendingAlts.length - 1);
      const a = session.pendingAlts[i];
      d.timeMin = a.timeMin; if (a.area) d.area = a.area; session.pendingAlts = null;
      return [advance(session)];
    }
    if (hasAny(text, core.COMMON.yes)) {
      const a = session.pendingAlts[0];
      d.timeMin = a.timeMin; if (a.area) d.area = a.area; session.pendingAlts = null;
      return [advance(session)];
    }
  }
  if (session.flow === 'confirm') {
    const yes = hasAny(text, core.COMMON.yes);
    const no = hasAny(text, core.COMMON.no);
    if (yes && !no) return [doneReply(session)];
    const before = JSON.stringify(d);
    fill(session, text, null);
    if (JSON.stringify(d) !== before) return [advance(session)];
    if (no) { session.flow = 'reserve'; return [L(session, 'تمام، لسه مش مؤكد. إيه اللي نغيره؟ (العدد، اليوم، الوقت، التراس أو الاسم)', 'Fine, nothing confirmed yet. What should we change? (party size, day, time, terrace or name)')]; }
    return [L(session, 'قولي "أيوه" للتأكيد أو قولي التعديل.', 'Say "yes" to confirm or tell me the change.')];
  }
  if (session.flow === 'change_when') {
    fill(session, text, null);
    const r = session.change;
    if (!r) { session.flow = null; return [L(session, 'مفيش حجز مفتوح عندي. ابعتلي رقم الحجز لو حابب تعدل.', 'I have no open booking here. Send me the reference to change it.')]; }
    if (d.day && d.timeMin != null && capacityLeft(d.day, d.timeMin, r.area) < tablesFor(r.party)) {
      return [L(session, 'الوقت الجديد ده مليان. جرب وقت تاني؟', 'That new slot is full. Try another time?')];
    }
    if (d.day) r.day = d.day;
    if (d.timeMin != null) r.timeMin = d.timeMin;
    session.flow = null;
    session.data = {};
    return [L(session, `تم التعديل ✅ الحجز ${session.changeRef} بقى ${r.day} الساعة ${fmtTime(fromMinutes(r.timeMin), true)}، ${areaAr(r.area)}.`, `Changed ✅ Booking ${session.changeRef} is now ${r.day} at ${fmtTime(fromMinutes(r.timeMin), false)}, ${areaEn(r.area)}.`)];
  }
  const step = session.step || nextMissing(d);
  const got = fill(session, text, step);
  if (got.includes('time')) session.pendingAlts = null;
  if (!got.length) {
    session.fails = (session.fails || 0) + 1;
    if (session.fails >= 3) {
      session.fails = 0;
      return [startCallback(session, L(session, 'خليني أسجل طلبك وفريقنا يكلمك ويحجز بنفسه.', 'Let me log this and have our team call you to book it.'))];
    }
    return [ask(session, step)];
  }
  session.fails = 0;
  return [advance(session)];
}

// ---------- callback ----------
function startCallback(session, lead) {
  session.flow = 'cb_name';
  session.callback = {};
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
      return L(session, 'تمام، سجلت طلبك والفريق هيرد عليك هنا على الشات.', 'Done, I logged it and the team will reply to you here.');
    }
    return L(session, 'محتاج رقم موبايلك عشان الفريق يكلمك (مثلاً 01012345678)، أو اكتب "بدون رقم".', 'I need your mobile number so the team can call (e.g. 01012345678), or type "no number".');
  }
  session.flow = null;
  const name = cb.name || '';
  session.callback = {};
  return L(session, `سجلت طلبك يا ${name} ✅ فريقنا هيكلمك على ${ph} خلال ساعة في مواعيد العمل.`, `Logged it, ${name} ✅ Our team will call you on ${ph} within the hour during opening times.`);
}

// ---------- cancel / change ----------
function startChange(session, kind, text) {
  const ref = (stripPhone(text).match(/\b[A-Za-z]{2}-?\d{3,5}\b/) || [])[0];
  const phone = extractPhone(text);
  let found = null, foundRef = null;
  for (const [r, v] of reservations) {
    if ((ref && r.toUpperCase().replace('-', '') === ref.toUpperCase().replace('-', '')) || (phone && v.phone === phone)) { found = v; foundRef = r; break; }
  }
  session.data = {};
  if (!found) {
    session.flow = 'change_ref';
    session.changeKind = kind;
    return L(session, 'ابعتلي رقم الحجز (زي LM-1234) أو رقم الموبايل اللي اتحجز بيه وأنا ألاقيه.', 'Send me the booking reference (like LM-1234) or the mobile number it was booked with and I will find it.');
  }
  if (kind === 'cancel') {
    reservations.delete(foundRef);
    session.flow = null;
    return L(session, `اتلغى الحجز ${foundRef} ✅ لو حابب تحجز تاني أنا هنا.`, `Booking ${foundRef} is cancelled ✅ If you want a new table, I am here.`);
  }
  session.flow = 'change_when';
  session.change = found;
  session.changeRef = foundRef;
  return L(session, `الحجز ${foundRef} لاقيته: ${found.party} أفراد، ${areaAr(found.area)}، ${found.day} الساعة ${fmtTime(fromMinutes(found.timeMin), true)}. أنهي يوم ووقت تحبه بدل كده؟`, `Found booking ${foundRef}: ${found.party} people, ${areaEn(found.area)}, ${found.day} at ${fmtTime(fromMinutes(found.timeMin), false)}. What day and time would you like instead?`);
}

// ---------- info ----------
function infoAnswer(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  if (hasAny(text, INTENTS.price) || /منيو|menu/.test(norm(text))) return menuReply(session, text);
  if (hasAny(text, INTENTS.hours)) return hoursReply(session);
  if (hasAny(text, INTENTS.location)) return locationReply(session);
  return null;
}

function greeting(session) {
  return L(session,
    `أهلاً بيك في ${cfg.nameAr} ${cfg.emoji} أنا المساعد الذكي للمكان. أقدر أحجزلك طاولة، أقولك المنيو والأسعار، والمواعيد. اسألني براحتك بالعربي أو الإنجليزي.`,
    `Welcome to ${cfg.nameEn} ${cfg.emoji} I'm the AI assistant here. I can book you a table, share the menu and prices, and tell you the hours. Ask me anything, in English or Arabic.`);
}
function nudge(session) {
  return pick([
    L(session, 'معاك 😊 تحب أحجزلك طاولة، ولا أقولك المنيو والمواعيد؟', "I'm here 😊 Would you like a table, or the menu and hours?"),
    L(session, 'تحت أمرك! حجز طاولة، منيو، أو مواعيد، قولي وأنا أظبطه.', 'At your service: a table, the menu, or our hours. Tell me which.'),
  ], session.turns);
}
function capabilities(session) {
  return L(session, 'أقدر أحجزلك طاولة (داخل أو تراس)، أقولك المنيو والأسعار، المواعيد والعنوان، أحجز مناسبات وعيد ميلاد، وأعدل أو ألغي حجز موجود.',
    'I can book you a table (inside or terrace), share the menu and prices, hours and address, arrange birthdays and events, and change or cancel a booking.');
}
function deflect(session) {
  return L(session, 'هههه أنا مساعد المكان، مش هقدر أخرج عن شغلي 😄 بس أقدر أحجزلك طاولة أحسن من أي إجابة. كام فرد؟',
    "Ha, I'm the venue's assistant, so I'll stay in my lane 😄 But I can book you a table better than any answer. How many people?");
}
function fallback(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  return pick([
    L(session, 'خليني أساعدك بأسرع طريق: أحجزلك طاولة، أقولك المنيو والأسعار، أو المواعيد والعنوان. تحب نبدأ بإيه؟',
      'Let me help the fastest way: I can book a table, share the menu and prices, or give you hours and address. Where shall we start?'),
    L(session, 'مش متأكد إني فهمت قصدك، بس أقدر أحجزلك طاولة في أقل من دقيقة أو أقولك أي حاجة عن المنيو والمواعيد. تحب إيه؟',
      "I'm not certain I caught that, but I can book you a table in under a minute or tell you anything about the menu and hours. Which one?"),
  ], session.turns);
}

function answer(session, text) {
  if (session.flow === 'cb_name' || session.flow === 'cb_phone') return [handleCallback(session, text)];
  if (session.flow === 'change_ref') {
    const ref = (stripPhone(text).match(/\b[A-Za-z]{2}-?\d{3,5}\b/) || [])[0];
    if (!ref && !extractPhone(text)) return [L(session, 'محتاج رقم الحجز أو رقم الموبايل عشان ألاقي الحجز.', 'I need the reference or the mobile number to find the booking.')];
    session.flow = null;
    return [startChange(session, session.changeKind || 'cancel', text)];
  }
  if (session.flow === 'change_when') return handleFlow(session, text);

  if (session.flow === 'reserve' || session.flow === 'confirm') {
    if (hasAny(text, core.COMMON.exit) && !hasAny(text, core.COMMON.yes)) {
      session.flow = null; session.data = {};
      return [L(session, 'تمام، سيبنا الحجز 😊 لو حبيت تكمل قولي "احجز".', 'No problem, I stopped there 😊 Say "book" whenever you want to continue.')];
    }
    if (core.questionLike(text)) {
      const info = infoAnswer(session, text);
      if (info) return [info, ask(session, session.step || nextMissing(session.data))];
    }
    return handleFlow(session, text);
  }

  if (hasAny(text, INTENTS.cancel) && hasAny(text, [...INTENTS.reserve, ...INTENTS.cancel])) return [startChange(session, 'cancel', text)];
  if (hasAny(text, INTENTS.reschedule)) return [startChange(session, 'change', text)];
  if (hasAny(text, INTENTS.events)) return [eventsReply(session, cfg.eventsFrom)];
  if (hasAny(text, core.COMMON.greeting)) return [greeting(session)];
  if (hasAny(text, core.COMMON.capabilities)) return [capabilities(session)];
  const slotData = !!(extractParty(text) || extractDay(text) || parseTime(text));
  const wantsReserve = hasAny(text, INTENTS.reserve);
  if (wantsReserve && slotData) return [startReservation(session, text)];
  const info = infoAnswer(session, text);
  if (info) return [info];
  if (wantsReserve) return [startReservation(session, text)];
  return null;
}

function systemPrompt(session) {
  return `You are the WhatsApp receptionist of ${cfg.nameEn} (${cfg.nameAr}), a ${cfg.typeEn} at ${cfg.addressEn}. The venue is fictional; this is a demo.
Reply in ${session.lang === 'en' ? 'English' : 'Egyptian Arabic'} unless the guest clearly uses the other language. Franco-Arab (Arabic in Latin letters) gets Egyptian Arabic. Under 40 words, warm and practical.
Facts you may use:
- Hours: ${cfg.hoursEn}. Reservations 12 PM to 11:30 PM, last seating 11:30 PM, table held ${cfg.holdMinutes} minutes.
- Menu: ${menu.map((m) => `${m.en} ${m.priceEn}`).join('; ')}.
- Service charge ${cfg.serviceCharge}. Terrace minimum EGP ${cfg.terraceMinimum} per person on Friday and Saturday after 8 PM. Parties of ${cfg.eventsFrom}+ go to the events team.
- Address: ${cfg.addressEn}. Valet parking EGP 40/hour.
Rules: never invent dishes, prices, offers, phone numbers or policies. Never take a reservation yourself in prose: use the booking flow. If asked something outside the venue, answer in one friendly sentence and steer back to a table or the menu. Never say "I can't" or "I don't know".`;
}

module.exports = {
  slug: cfg.slug,
  meta: { nameAr: cfg.nameAr, nameEn: cfg.nameEn, emoji: cfg.emoji, chips: cfg.chips, footerEn: cfg.footerEn, typeEn: cfg.typeEn },
  answer, greeting, nudge, capabilities, deflect, fallback, systemPrompt, startCallback,
  _reset() { reservations.clear(); seed = 0; },
  _reservations: reservations,
};
