// Lane: real estate office. Fictional agency. Sales are matched against a 240-listing
// catalogue by a trained two-tower ranker (lib/reco.js); rentals use the small rent
// list below, since the catalogue holds sale prices only.
// Real behaviour: it qualifies the lead (buy or rent, area, budget), matches against
// the inventory, and books a viewing slot instead of promising a callback.

const core = require('../core');
const reco = require('../reco');
const { L, pick, hasAny, extractPhone, extractDay, weekdayOf, parseTime, fmtTime, minutes, fromMinutes, extractName, norm, stripPhone, refCode, parseMoney } = core;

const cfg = {
  slug: 'realestate',
  nameAr: 'دار للعقارات',
  nameEn: 'Dar Real Estate',
  emoji: '🏠',
  typeEn: 'real estate office',
  addressAr: '١٢ شارع مصطفى النحاس، مدينة نصر، القاهرة',
  addressEn: '12 Mostafa El Nahas St., Nasr City, Cairo',
  hoursAr: 'السبت للخميس من ١١ الصبح لـ ٧ بالليل، الجمعة مقفول',
  hoursEn: 'Saturday to Thursday, 11 AM to 7 PM. Closed Friday.',
  chips: ['عندكم شقق للإيجار؟ 🏠', 'عايز شقة ٣ غرف في التجمع 💰', 'ممكن أعاين إمتى؟ 📅', 'العمولة كام؟ 📄', 'Do you speak English?'],
  footerEn: 'Interactive demo built by the5vs. Dar Real Estate is fictional, the listings are invented, nothing is sent to a real office.',
  refPrefix: 'DR',
  commissionSale: '2.5%',
  commissionRent: 'شهر إيجار',
  viewingStart: 11 * 60,
  viewingEnd: 18 * 60,
};

// Every listing is invented. area key, type, beds, size, price (sale total or monthly rent)
const inventory = [
  { id: 'nasr-2br', ar: 'شقة ١١٠م، ٢ غرف، مدينة نصر - مصطفى النحاس', en: '110 m² 2-bedroom flat, Nasr City, Mostafa El Nahas', area: 'nasr', beds: 2, size: 110, deal: 'sale', price: 3400000, delivery: 'جاهزة للاستلام', deliveryEn: 'ready now', note: 'الطابق الرابع، بأسانسير، فيو مفتوح', noteEn: '4th floor, lift, open view' },
  { id: 'tagamo-3br', ar: 'شقة ١٦٥م، ٣ غرف، التجمع الخامس - بيت الوطن', en: '165 m² 3-bedroom flat, New Cairo, Beit El Watan', area: 'tagamo', beds: 3, size: 165, deal: 'sale', price: 5600000, delivery: 'تسليم ٢٠٢٧', deliveryEn: 'delivery 2027', note: 'كمبوند، مقدم ١٠٪ وتقسيط ٧ سنين', noteEn: 'compound, 10% down and 7-year plan' },
  { id: 'maadi-studio', ar: 'استوديو ٦٥م مفروش، المعادي - دجلة', en: '65 m² furnished studio, Maadi, Degla', area: 'maadi', beds: 1, size: 65, deal: 'rent', price: 9500, delivery: 'متاح فوراً', deliveryEn: 'available now', note: 'مفروش بالكامل، شامل الصيانة', noteEn: 'fully furnished, maintenance included' },
  { id: 'zayed-villa', ar: 'فيلا ٣٢٠م، ٤ غرف، الشيخ زايد - إيليجانس', en: '320 m² 4-bedroom villa, Sheikh Zayed, Elegance', area: 'zayed', beds: 4, size: 320, deal: 'sale', price: 12500000, delivery: 'جاهزة للاستلام', deliveryEn: 'ready now', note: 'حديقة ١٢٠م وقراج لسيارتين', noteEn: '120 m² garden, two-car garage' },
  { id: 'tagamo-office', ar: 'مكتب ١٢٠م، التجمع الخامس - مول كايرو بيزنس', en: '120 m² office, New Cairo, Cairo Business Mall', area: 'tagamo', beds: 0, size: 120, deal: 'rent', price: 45000, delivery: 'متاح فوراً', deliveryEn: 'available now', note: 'تشطيب كامل، تكييف مركزي', noteEn: 'fully finished, central AC' },
  { id: 'maadi-2br', ar: 'شقة ١٢٠م مفروشة، ٢ غرف، المعادي - زهراء المعادي', en: '120 m² furnished 2-bedroom flat, Maadi, Zahraa', area: 'maadi', beds: 2, size: 120, deal: 'rent', price: 18000, delivery: 'من أول الشهر', deliveryEn: 'from the 1st', note: 'مفروشة، قريبة من المترو', noteEn: 'furnished, close to the metro' },
  { id: 'sokhna-chalet', ar: 'شاليه ٩٥م، العين السخنة - بورتو السخنة', en: '95 m² chalet, Ain Sokhna, Porto Sokhna', area: 'sokhna', beds: 2, size: 95, deal: 'sale', price: 4200000, delivery: 'جاهز للاستلام', deliveryEn: 'ready now', note: 'فيو بحر، على البحر مباشرة', noteEn: 'sea view, seafront' },
];

const AREAS = {
  nasr: { ar: 'مدينة نصر', en: 'Nasr City', kw: ['مدينة نصر', 'نصر', 'nasr', 'مدينه نصر'] },
  tagamo: { ar: 'التجمع الخامس', en: 'New Cairo', kw: ['التجمع', 'تجمع', 'القاهرة الجديدة', 'tagamo', 'new cairo', 'fifth settlement', 'بيت الوطن'] },
  maadi: { ar: 'المعادي', en: 'Maadi', kw: ['المعادي', 'معادي', 'maadi', 'degla', 'دجلة'] },
  zayed: { ar: 'الشيخ زايد', en: 'Sheikh Zayed', kw: ['زايد', 'الشيخ زايد', 'zayed', 'sheikh zayed'] },
  sokhna: { ar: 'العين السخنة', en: 'Ain Sokhna', kw: ['السخنة', 'sokhna', 'عين السخنه', 'بورتو'] },
  october: { ar: 'السادس من أكتوبر', en: '6th of October', kw: ['اكتوبر', 'أكتوبر', '6 october', 'october', '6th of october'] },
  zamalek: { ar: 'الزمالك', en: 'Zamalek', kw: ['الزمالك', 'زمالك', 'zamalek'] },
  rehab: { ar: 'الرحاب', en: 'Rehab', kw: ['الرحاب', 'رحاب', 'rehab'] },
  madinaty: { ar: 'مدينتي', en: 'Madinaty', kw: ['مدينتي', 'madinaty'] },
};

// The sale catalogue speaks neighbourhood names; the lane speaks area keys.
const AREA_TO_NEIGHBOURHOOD = {
  nasr: 'Nasr City', tagamo: 'New Cairo', maadi: 'Maadi', zayed: 'Sheikh Zayed',
  october: '6th of October', zamalek: 'Zamalek', rehab: 'Rehab', madinaty: 'Madinaty',
};
const NEIGHBOURHOOD_TO_AREA = Object.fromEntries(
  Object.entries(AREA_TO_NEIGHBOURHOOD).map(([k, v]) => [v, k]));

const FEATURE_AR = {
  garden: 'حديقة', roof: 'روف', pool: 'حمام سباحة', elevator: 'أسانسير', parking: 'جراج',
  security: 'أمن', gym: 'جيم', balcony: 'بلكونة', furnished: 'مفروشة', maid_room: 'غرفة خادمة',
};
const TYPE_AR = {
  apartment: 'شقة', duplex: 'دوبلكس', townhouse: 'تاون هاوس', villa: 'فيلا',
  penthouse: 'بنتهاوس', studio: 'استوديو',
};
const TYPE_EN = {
  apartment: 'flat', duplex: 'duplex', townhouse: 'townhouse', villa: 'villa',
  penthouse: 'penthouse', studio: 'studio',
};
// What a buyer means by "flat": anything that is not a villa, a studio or an office.
const FLAT_TYPES = ['apartment', 'duplex', 'townhouse', 'penthouse'];
const NEIGHBOURHOOD_AR = {
  'New Cairo': 'التجمع الخامس', 'Sheikh Zayed': 'الشيخ زايد', '6th of October': 'السادس من أكتوبر',
  Maadi: 'المعادي', 'Nasr City': 'مدينة نصر', Zamalek: 'الزمالك', Rehab: 'الرحاب', Madinaty: 'مدينتي',
};
const FINISHING_AR = {
  core: 'على الطوب', semi: 'نصف تشطيب', finished: 'تشطيب كامل', lux: 'سوبر لوكس',
};
const DELIVERY_LABEL = {
  ready: ['جاهزة للاستلام', 'ready now'],
  '2026': ['تسليم ٢٠٢٦', 'delivery 2026'],
  '2027': ['تسليم ٢٠٢٧', 'delivery 2027'],
};

// A ranked catalogue listing in the shape the lane's messages expect.
function toUnit(r, why) {
  const L = r.listing;
  const [delAr, delEn] = DELIVERY_LABEL[L.delivery];
  const featsAr = L.features.map((f) => FEATURE_AR[f]).join('، ');
  const featsEn = L.features.join(', ');
  return {
    id: `r-${NEIGHBOURHOOD_TO_AREA[L.neighbourhood]}-${L.id}`,
    ar: `${TYPE_AR[L.type]} ${core.arDigits(String(L.size_m2))}م، ${core.arDigits(String(L.beds))} غرف، ${NEIGHBOURHOOD_AR[L.neighbourhood]}`,
    en: `${L.size_m2} m² ${L.beds}-bedroom ${TYPE_EN[L.type]}, ${L.neighbourhood}`,
    area: NEIGHBOURHOOD_TO_AREA[L.neighbourhood],
    beds: L.beds,
    size: L.size_m2,
    deal: 'sale',
    price: L.price_egp,
    delivery: delAr,
    deliveryEn: delEn,
    note: `${featsAr} · ${FINISHING_AR[L.finishing]}`,
    noteEn: `${featsEn} · ${L.finishing}`,
    why: why || [],
    whyAr: r.whyAr || [],
  };
}

const FACTS = [
  { id: 'commission', kw: ['عموله', 'عمولة', 'commission', 'نسبه', 'نسبة', 'سمسره', 'سمسرة'],
    ar: `عمولتنا ${cfg.commissionSale} من سعر البيع على المشتري، وفي الإيجار ${cfg.commissionRent}. مفيش أي رسوم غيرها، وبتتكتب في العقد.`,
    en: `Our commission is ${cfg.commissionSale} of the sale price, paid by the buyer, and ${cfg.commissionRent} on rentals. Nothing else, and it is written into the contract.` },
  { id: 'installments', kw: ['تقسيط', 'اقساط', 'أقساط', 'مقدم', 'installment', 'installments', 'down payment', 'deposit', 'تمويل', 'mortgage', 'قرض'],
    ar: 'الوحدات الجديدة بتقبل مقدم ١٠٪ وتقسيط لحد ٧ سنين مع المطور. الوحدات الجاهزة من مالك بتختلف: بعض الملاك بيقسطوا سنة أو سنتين، وده بنأكده في المعاينة. التمويل البنكي متاح لو حابب، بنجهزلك الأوراق.',
    en: 'New units take 10% down with up to 7-year developer plans. Ready units from owners vary: some take a year or two of installments and we confirm that at the viewing. Bank mortgage is possible and we prepare the paperwork.' },
  { id: 'furnished', kw: ['مفروش', 'مفروشه', 'furnished', 'فرش'],
    ar: 'عندنا وحدات مفروشة للإيجار في المعادي، والصور والأسعار بتتبعتلك قبل المعاينة عشان متضيعش وقتك.',
    en: 'We have furnished rentals in Maadi, and photos and prices go to you before the viewing so you do not waste a trip.' },
  { id: 'sell', kw: ['عايز ابيع', 'أبيع', 'بيع شقتي', 'sell my', 'selling my', 'عندي شقة للبيع', 'عندي وحدة للبيع'],
    ar: 'بناخد الوحدة من المالك، بنعمل تقييم مجاني، وبنصورها ونعرضها على عملاء جاهزين. العمولة ٢.٥٪ من البيع. سيبلي اسمك ورقمك وحدد لي المساحة والمنطقة وأنا أرتّب تقييم.',
    en: 'We take the unit from the owner, do a free valuation, photograph it and show it to ready buyers. Commission is 2.5% of the sale. Leave your name and number with the size and area and I will arrange the valuation.' },
  { id: 'trust', kw: ['بتاخدوا عموله مني', 'انتوا مالكين', 'مالكين', 'المالكين', 'وسيط', 'بتشتغلوا لصالح مين', 'represent', 'are you the owner', 'owner or agent', 'مضمون', 'trust', 'legit'],
    ar: 'إحنا مكتب وسيط، بنشتغل لصالح العميل اللي بيدور على وحدة أو بيبيع. كل حاجة بتتكتب في عقد، ومفيش أي مبلغ بيتدفع قبل التعاقد.',
    en: 'We are a brokerage: we work for the client who is buying or selling. Everything goes into a contract and nothing is paid before signing.' },
  { id: 'mortgage', kw: ['بنك', 'bank', 'تمويل عقاري'],
    ar: 'التمويل البنكي متاح لبعض الوحدات، بنجهزلك الأوراق وبنمشي معاك في الإجراءات. نسبة الفايدة بتختلف حسب البنك.',
    en: 'Bank financing is available on some units. We prepare the paperwork and walk you through it; the rate depends on the bank.' },
];

const INTENTS = {
  price: ['سعر', 'اسعار', 'بكام', 'كام', 'price', 'prices', 'cost', 'how much', 'متر', 'المتر'],
  rent: ['ايجار', 'إيجار', 'للايجار', 'للايجار', 'rent', 'rental', 'lease', 'ايجار شهري', 'استئجار'],
  buy: ['اشتري', 'شراء', 'للبيع', 'بيع', 'buy', 'purchase', 'sale', 'for sale', 'تمليك'],
  search: ['عايز شقه', 'عاوز شقه', 'بدور على', 'بيدور على', 'محتاج شقه', 'looking for', 'i want a', 'do you have', 'عندكم', 'available', 'متاح'],
  viewing: ['معاينه', 'معاينة', 'اعاين', 'أعاين', 'اشوف', 'أشوف', 'زياره', 'زيارة', 'viewing', 'view', 'visit', 'see the flat', 'معاد'],
  hours: ['مواعيد', 'بتفتحوا', 'hours', 'open', 'closing', 'بتقفلوا'],
  location: ['فين', 'عنوان', 'مكان', 'location', 'address', 'where'],
  office: ['مكتب', 'office', 'اداري', 'إداري', 'محل', 'shop', 'retail'],
  villa: ['فيلا', 'villa', 'تاون هاوس', 'townhouse'],
  studio: ['استوديو', 'studio'],
};

// ---------- extraction ----------
function matchArea(text) {
  const n = norm(text);
  const toks = core.tokens(n);
  let best = null, bestLen = 0;
  for (const [k, a] of Object.entries(AREAS)) for (const w of a.kw) {
    if (core.matches(n, toks, w) && norm(w).length > bestLen) { best = k; bestLen = norm(w).length; }
  }
  return best;
}
function extractBeds(text) {
  const t = norm(stripPhone(text));
  if (/استوديو|studio/.test(t)) return 1;
  const m = t.match(/(\d)\s*(?:غرف|غرفه|غرفة|bed|beds|bedroom|bedrooms|اوض|أوض)/) || t.match(/(?:غرفتين|غرفتين|2 bedrooms|two bedrooms)/);
  if (m) return Number(m[1]) || 2;
  if (/غرفه واحده|غرفة واحدة|one bedroom|1 bed/.test(t)) return 1;
  if (/غرفتين|two bed/.test(t)) return 2;
  if (/تلات غرف|ثلاث غرف|3 bed|three bed/.test(t)) return 3;
  return null;
}
function extractDeal(text) {
  if (hasAny(text, INTENTS.rent)) return 'rent';
  if (hasAny(text, INTENTS.buy)) return 'sale';
  return null;
}
function extractPropertyType(text) {
  if (hasAny(text, INTENTS.office)) return 'office';
  if (hasAny(text, INTENTS.villa)) return 'villa';
  if (hasAny(text, INTENTS.studio)) return 'studio';
  return 'flat';
}
// Budget: sale budgets are millions, rent budgets are thousands a month
function extractBudget(text, deal) {
  const t = norm(stripPhone(text));
  if (!/(مليون|million|الف|thousand|k\b|تحت|اقل من|أقل من|under|below|max|بحد اقصي|بحد أقصى|\d{4,})/.test(t)) return null;
  const money = parseMoney(text);
  if (!money) return null;
  if (deal === 'rent' || money < 100000) return { deal: 'rent', value: money < 1000 ? money * 1000 : money };
  return { deal: 'sale', value: money };
}

// ---------- matching ----------
// Sale prices read as millions with trailing zeros trimmed: a full digit string
// like ١,٩٨٠,٠٠٠ renders its Arabic zeros as dots at phone width and looks cut off.
function millionsAr(v) {
  const t = (v / 1e6).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return core.arDigits(t) + ' مليون';
}
function millionsEn(v) {
  return (v / 1e6).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') + 'M';
}
const fmtPrice = (u, ar) => (u.deal === 'rent'
  ? (ar ? `${core.arDigits(u.price.toLocaleString('en-US'))} جنيه في الشهر` : `EGP ${u.price.toLocaleString('en-US')}/month`)
  : (ar ? `${millionsAr(u.price)} جنيه` : `EGP ${millionsEn(u.price)}`));

function search(d) {
  if (d.deal === 'rent') {
    return inventory.filter((u) => {
      if (u.deal !== 'rent') return false;
      if (d.area && u.area !== d.area) return false;
      if (d.type === 'office' && u.beds !== 0) return false;
      if (d.type === 'studio' && u.beds !== 1) return false;
      if (d.type === 'flat' && u.beds === 0) return false;
      if (d.beds && u.beds && u.beds !== d.beds) return false;
      if (d.budget && u.price > d.budget * 1.1) return false;
      return true;
    }).sort((a, b) => a.price - b.price);
  }
  // Sales: the trained ranker over the 240-listing catalogue. It filters on the
  // stated requirements first and orders what is left, so an empty result means
  // nothing meets them - the lane's "nothing matches" path, not a near miss.
  if (d.type === 'office') return []; // the catalogue holds no offices
  const criteria = {};
  if (d.budget) criteria.budget = d.budget;
  if (d.beds) criteria.beds = d.beds;
  if (d.area && AREA_TO_NEIGHBOURHOOD[d.area]) criteria.neighbourhoods = [AREA_TO_NEIGHBOURHOOD[d.area]];
  const types = d.type === 'villa' ? ['villa'] : d.type === 'studio' ? ['studio'] : FLAT_TYPES;
  if (types.length === 1) criteria.type = types[0];
  const out = reco.rank(criteria, 12);
  if (!out.fits) return [];
  return out.results
    .filter((r) => types.includes(r.listing.type))
    .slice(0, 6)
    .map((r) => toUnit(r, r.why));
}

function unitCard(session, u) {
  const whyAr = u.whyAr && u.whyAr.length ? '\n  ✓ ' + u.whyAr.join(' · ') : '';
  const whyEn = u.why && u.why.length ? '\n  ✓ ' + u.why.join(' · ') : '';
  return L(session,
    `• ${u.ar}\n  ${fmtPrice(u, true)} · ${u.delivery} · ${u.note}${whyAr}`,
    `• ${u.en}\n  ${fmtPrice(u, false)} · ${u.deliveryEn} · ${u.noteEn}${whyEn}`);
}

function presentMatches(session) {
  const d = session.data;
  const hits = search(d);
  session.matches = hits.map((u) => u.id);
  session.matchedUnits = hits;
  if (!hits.length) {
    session.flow = 'cb_name';
    session.callback = { kind: 'search', note: JSON.stringify({ deal: d.deal, area: d.area, beds: d.beds, budget: d.budget }) };
    session.data = {};
    return L(session,
      `مفيش وحدة مطابقة للمواصفات دي عندي دلوقتي. بس الفريق بيدور على الطلبات اللي زي كده وبيبلغك أول ما تلاقي حاجة.\n\nاسمك الكريم؟`,
      `Nothing in my current list matches those details. Our team searches for requests like this and tells you as soon as something comes up.\n\nMay I have your name?`);
  }
  session.flow = 'viewing';
  session.step = 'pick';
  const list = hits.slice(0, 3).map((u) => unitCard(session, u)).join('\n\n');
  const more = hits.length > 3 ? L(session, `\n\nوفيه ${hits.length - 3} غيرهم في نفس النطاق.`, `\n\nAnd ${hits.length - 3} more in the same range.`) : '';
  return L(session,
    `دي أقرب وحدات للي طلبته:\n\n${list}${more}\n\nتحب تعاين أنهي واحدة؟ (اكتب اسمها أو رقمها) أو قولي مواصفات تانية وأنا أعدل البحث.`,
    `Closest matches to what you asked for:\n\n${list}${more}\n\nWhich one would you like to view? (name it) Or tell me different criteria and I will search again.`);
}

// ---------- viewing slots ----------
const viewings = new Map(); // key day|time -> count
function slotKey(day, t) { return day + '|' + t; }
function viewingCapacity(day, t) {
  if (weekdayOf(day) === 5) return 0; // closed Friday
  return 2 - (viewings.get(slotKey(day, t)) || 0);
}
function nextSlots(day, t) {
  const out = [];
  for (let m = t + 60; m <= cfg.viewingEnd; m += 60) if (viewingCapacity(day, m) > 0) out.push(m);
  return out.slice(0, 3);
}

function fill(session, text, step) {
  const d = session.data;
  const got = [];
  const deal = extractDeal(text);
  if (deal) { d.deal = deal; got.push('deal'); }
  const area = matchArea(text);
  if (area) { d.area = area; got.push('area'); }
  const beds = extractBeds(text);
  if (beds) { d.beds = beds; got.push('beds'); }
  const type = extractPropertyType(text);
  if (type !== 'flat' && hasAny(text, [...INTENTS.office, ...INTENTS.villa, ...INTENTS.studio])) { d.type = type; got.push('type'); }
  const budget = extractBudget(text, d.deal);
  if (budget) { d.budget = budget.value; if (!d.deal) d.deal = budget.deal; got.push('budget'); }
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
  if (step === 'name' && !d.name && text.trim().length <= 30 && !deal && !area && !tm) {
    const bare = core.cleanName(stripPhone(text));
    if (bare && bare.length >= 2 && !core.questionLike(bare)) { d.name = bare; got.push('name'); }
  }
  // picking a unit from the shortlist by name or keyword
  if (session.matches && session.matches.length) {
    const n = norm(text);
    const toks = core.tokens(n);
    const pool = session.matchedUnits || inventory;
    const hit = pool.find((u) => session.matches.includes(u.id) && (u.id.split('-').some((part) => core.matches(n, toks, part)) || core.matches(n, toks, AREAS[u.area] && AREAS[u.area].en.split(' ')[0])));
    if (hit) { d.unitId = hit.id; got.push('unit'); }
  }
  return got;
}

function findUnit(session, id) {
  const pool = (session && session.matchedUnits) || [];
  return pool.find((u) => u.id === id) || inventory.find((u) => u.id === id);
}

function ask(session, step) {
  const d = session.data;
  switch (step) {
    case 'deal':
      return L(session, 'بتدور على شراء ولا إيجار؟', 'Are you looking to buy or to rent?');
    case 'area':
      return L(session, 'أنهي منطقة تهمك؟ عندنا مدينة نصر، التجمع الخامس، المعادي، الشيخ زايد، والعين السخنة.', 'Which area? We cover Nasr City, New Cairo, Maadi, Sheikh Zayed and Ain Sokhna.');
    case 'budget':
      return L(session, `ميزانيتك في حدود كام؟ ${d.deal === 'rent' ? '(الإيجار الشهري)' : '(سعر الشراء)'}`, `What is your budget? ${d.deal === 'rent' ? '(monthly rent)' : '(purchase price)'}`);
    case 'beds':
      return L(session, 'كام غرفة نوم محتاج؟', 'How many bedrooms do you need?');
    case 'pick':
      return L(session, 'أنهي وحدة تحب تعاينها؟', 'Which unit would you like to view?');
    case 'day':
      return L(session, 'أنهي يوم يناسبك للمعاينة؟ المعاينات من السبت للخميس، والجمعة مقفول.', 'Which day suits you for the viewing? We do viewings Saturday to Thursday, closed Friday.');
    case 'time':
      return L(session, 'الساعة كام؟ المعاينات من ١١ لـ ٦.', 'What time? Viewings run 11 AM to 6 PM.');
    case 'name':
      return L(session, 'المعاينة باسم مين؟', 'What name is the viewing under?');
    default:
      return confirmCard(session);
  }
}

function nextMissing(session) {
  const d = session.data;
  if (session.flow === 'search') {
    if (!d.deal) return 'deal';
    if (!d.area) return 'area';
    if (d.budget == null && !d.askedBudget) return 'budget';
    return null;
  }
  if (!d.unitId) return 'pick';
  if (!d.day) return 'day';
  if (d.timeMin == null) return 'time';
  if (!d.name) return 'name';
  return null;
}

function confirmCard(session) {
  const d = session.data;
  const u = findUnit(session, d.unitId);
  session.flow = 'confirm';
  return L(session,
    `أكدلي المعاينة:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n🏠 ${u ? u.ar : ''}\n📅 ${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)}\n📍 ${cfg.addressAr}\n\nصح كده؟ (أيوه للتأكيد)`,
    `Please confirm the viewing:\n\n👤 ${d.name}${d.phone ? ' (' + d.phone + ')' : ''}\n🏠 ${u ? u.en : ''}\n📅 ${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)}\n📍 ${cfg.addressEn}\n\nIs that right? (say "yes" to confirm)`);
}

function doneReply(session) {
  const d = session.data;
  const u = findUnit(session, d.unitId);
  const ref = refCode(cfg.refPrefix);
  viewings.set(slotKey(d.day, d.timeMin), (viewings.get(slotKey(d.day, d.timeMin)) || 0) + 1);
  session.flow = null;
  session.data = {};
  session.step = null;
  return L(session,
    `اتسجلت المعاينة ✅\nرقم الطلب: ${ref}\n${u ? u.ar : ''}\n${d.day} الساعة ${fmtTime(fromMinutes(d.timeMin), true)} في مكتبنا: ${cfg.addressAr}\n\nهيبعتلك المستشار صور وأوراق الوحدة قبل المعاينة.${d.phone ? ` وأي تأكيد هيوصلك على ${d.phone}.` : ''}`,
    `Viewing booked ✅\nReference: ${ref}\n${u ? u.en : ''}\n${d.day} at ${fmtTime(fromMinutes(d.timeMin), false)} at our office: ${cfg.addressEn}\n\nThe consultant sends you photos and the unit papers before the viewing.${d.phone ? ` Confirmations go to ${d.phone}.` : ''}`);
}

function advance(session) {
  const d = session.data;
  if (session.flow === 'search') {
    const step = nextMissing(session);
    if (!step) return presentMatches(session);
    if (step === 'budget') d.askedBudget = true;
    session.step = step;
    return ask(session, step);
  }
  // viewing
  if (d.day && d.timeMin != null && viewingCapacity(d.day, d.timeMin) <= 0) {
    if (weekdayOf(d.day) === 5) {
      d.day = null;
      return L(session, 'الجمعة مقفول، بنعاين السبت للخميس. أنهي يوم تحب؟', 'We are closed Friday; viewings run Saturday to Thursday. Which day suits you?');
    }
    const alts = nextSlots(d.day, d.timeMin);
    d.timeMin = null;
    session.pendingAlts = alts;
    return L(session, `الوقت ده محجوز. أقرب مواعيد متاحة: ${alts.map((m) => fmtTime(fromMinutes(m), true)).join(' / ') || 'مفيش في نفس اليوم'}. تحب واحد منهم؟`,
      `That slot is taken. Nearest open times: ${alts.map((m) => fmtTime(fromMinutes(m), false)).join(' / ') || 'nothing that day'}. Would one of those work?`);
  }
  const step = nextMissing(session);
  if (!step) return confirmCard(session);
  session.step = step;
  return ask(session, step);
}

function startSearch(session, text) {
  session.flow = 'search';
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
    return [L(session, 'قولي "أيوه" للتأكيد، أو قولي إيه اللي يتغير (الوحدة، اليوم، الوقت أو الاسم).', 'Say "yes" to confirm, or tell me what to change (unit, day, time or name).')];
  }
  const step = session.step || nextMissing(session);
  const got = fill(session, text, step);
  if (got.includes('time')) session.pendingAlts = null;
  if (!got.length) {
    session.fails = (session.fails || 0) + 1;
    if (session.fails >= 3) {
      session.fails = 0;
      session.callback = { kind: 'general' };
      session.flow = 'cb_name';
      session.data = {};
      return [L(session, 'خليني أسجل طلبك وفريقنا يكلمك ويظبط المعاينة بنفسه. اسمك الكريم؟', 'Let me log this and have the team call you to set the viewing. May I have your name?')];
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
    return L(session, `تمام يا ${nm}! ورقم موبايلك عشان المستشار يكلمك؟`, `Thanks ${nm}! And your mobile so the consultant can call?`);
  }
  const ph = extractPhone(text);
  if (!ph) {
    if (hasAny(text, core.COMMON.no) || /بدون رقم|no number|skip/i.test(text)) {
      session.flow = null;
      return L(session, 'تمام، سجلت طلبك والفريق هيرد عليك هنا.', 'Done, I logged it and the team will reply here.');
    }
    return L(session, 'محتاج رقم موبايلك عشان المستشار يكلمك (مثلاً 01012345678)، أو اكتب "بدون رقم".', 'I need your mobile so the consultant can call (e.g. 01012345678), or type "no number".');
  }
  session.flow = null;
  const name = cb.name || '';
  const note = cb.note ? ` (${cb.note})` : '';
  session.callback = {};
  return L(session, `سجلت طلبك يا ${name} ✅ المستشار هيكلمك على ${ph} خلال نص ساعة في مواعيد العمل.`, `Logged it, ${name} ✅ The consultant will call you on ${ph} within half an hour during office hours.`);
}

// ---------- info ----------
function factReply(session, text) {
  const n = norm(text);
  const toks = core.tokens(n);
  let best = null, bestLen = 0;
  for (const f of FACTS) for (const k of f.kw) if (core.matches(n, toks, k) && norm(k).length > bestLen) { best = f; bestLen = norm(k).length; }
  return best ? L(session, best.ar, best.en) : null;
}
function priceReply(session, text) {
  const area = matchArea(text);
  const deal = extractDeal(text);
  const hits = inventory.filter((u) => (!area || u.area === area) && (!deal || u.deal === deal));
  if (!hits.length) return null;
  if (/متر|meter|sqm|per m/.test(norm(text)) && hits.length === 1) {
    const u = hits[0];
    const per = Math.round(u.price / u.size);
    return L(session, `متر ${u.ar.split('،')[0]} بيطلع حوالي ${per.toLocaleString('en-US')} جنيه للمتر.`, `That unit works out around EGP ${per.toLocaleString('en-US')} per square metre.`);
  }
  const list = hits.slice(0, 4).map((u) => unitCard(session, u)).join('\n\n');
  return L(session, `دي الأسعار الحالية${area ? ' في ' + AREAS[area].ar : ''}:\n\n${list}\n\nالأسعار قابلة للتفاوض بسيط، والعمولة ${cfg.commissionSale} على المشتري. تحب تعاين واحدة؟`,
    `Current prices${area ? ' in ' + AREAS[area].en : ''}:\n\n${list}\n\nPrices are slightly negotiable and commission is ${cfg.commissionSale} on the buyer side. Would you like to view one?`);
}
function hoursReply(session) {
  return L(session, `مواعيدنا: ${cfg.hoursAr}. المعاينات بتبدأ من ١١ لـ ٦.`, `We're open ${cfg.hoursEn} Viewings run 11 AM to 6 PM.`);
}
function locationReply(session) {
  return L(session, `📍 ${cfg.addressAr}\n🕐 ${cfg.hoursAr}`, `📍 ${cfg.addressEn}\n🕐 ${cfg.hoursEn}`);
}
function infoAnswer(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  if (hasAny(text, INTENTS.hours)) return hoursReply(session);
  if (hasAny(text, INTENTS.location)) return locationReply(session);
  if (hasAny(text, INTENTS.price) || /متر|meter|sqm/.test(norm(text))) return priceReply(session, text);
  return null;
}

function greeting(session) {
  return L(session,
    `أهلاً بيك في ${cfg.nameAr} ${cfg.emoji} أنا المساعد الذكي للمكتب. قوللي بتدور على إيه (شراء أو إيجار، المنطقة، والميزانية) وأنا أوريك الوحدات المتاحة وأحجزلك معاينة.`,
    `Welcome to ${cfg.nameEn} ${cfg.emoji} I'm the office's AI assistant. Tell me what you're after (buy or rent, area, budget), and I'll show you what is available and book a viewing.`);
}
function nudge(session) {
  return pick([
    L(session, 'معاك 😊 بتدور على شراء ولا إيجار، وفي أنهي منطقة؟', "I'm here 😊 Are you buying or renting, and in which area?"),
    L(session, 'تحت أمرك! قوللي المنطقة والميزانية وأنا أوريك الوحدات المتاحة.', 'At your service. Tell me the area and budget and I will show you what is available.'),
  ], session.turns);
}
function capabilities(session) {
  return L(session, 'أقدر أوريك الوحدات المتاحة (بيع وإيجار)، أقولك الأسعار والتفاصيل، أحجزلك معاينة، أشرح العمولة والتقسيط، وأسجل طلب لو مفيش حاجة مطابقة.',
    'I can show available units for sale and rent, share prices and details, book a viewing, explain commission and payment plans, and log a search request if nothing matches.');
}
function deflect(session) {
  return L(session, 'أنا مساعد المكتب، مش هقدر أخرج عن شغلي 😄 بس أقدر ألاقيلك وحدة أحسن من أي إجابة. بتدور على شراء ولا إيجار؟',
    "I'm the office assistant, so I'll stay in my lane 😄 But I can find you a unit better than any answer. Buying or renting?");
}
function fallback(session, text) {
  const fact = factReply(session, text);
  if (fact) return fact;
  return pick([
    L(session, 'خليني أساعدك بسرعة: بتدور على شراء ولا إيجار، وفي أنهي منطقة، وبميزانية كام؟ وأنا أوريك المتاح.',
      'Let me help quickly: buying or renting, which area, and what budget? I will show you what is available.'),
    L(session, 'ممكن توضحلي طلبك: شراء ولا إيجار، المنطقة، وعدد الغرف؟ وأنا أظبطلك قائمة.',
      'Tell me your request: buy or rent, the area, and how many bedrooms, and I will put a list together.'),
  ], session.turns);
}

function answer(session, text) {
  if (session.flow === 'cb_name' || session.flow === 'cb_phone') return [handleCallback(session, text)];
  if (session.flow === 'search' || session.flow === 'viewing' || session.flow === 'confirm') {
    if (hasAny(text, core.COMMON.exit) && !hasAny(text, core.COMMON.yes)) {
      session.flow = null; session.data = {}; session.step = null;
      return [L(session, 'تمام، وقفت هنا 😊 لو حبيت نكمل قولي "بدور على شقة".', 'Fine, I stopped there 😊 Say "looking for a flat" whenever you want to continue.')];
    }
    if (core.questionLike(text)) {
      const info = infoAnswer(session, text);
      if (info) return [info, ask(session, session.step || 'deal')];
    }
    return handleFlow(session, text);
  }
  if (hasAny(text, core.COMMON.greeting)) return [greeting(session)];
  if (hasAny(text, core.COMMON.capabilities)) return [capabilities(session)];
  if (hasAny(text, FACTS.find((f) => f.id === 'sell').kw)) return [startCallback(session, factReply(session, text))];

  const priceQ = hasAny(text, INTENTS.price) || /متر|meter|sqm/.test(norm(text));
  if (priceQ && core.questionLike(text) && !extractBudget(text, null)) {
    const pr = priceReply(session, text);
    if (pr) return [pr];
  }
  if (hasAny(text, INTENTS.viewing) && weekdayOf(extractDay(text)) === 5) {
    return [L(session, 'الجمعة مقفول، بنعاين من السبت للخميس. أنهي يوم يناسبك؟', 'We are closed Friday; viewings run Saturday to Thursday. Which day suits you?')];
  }
  const hasCriteria = !!(matchArea(text) || extractDeal(text) || extractBeds(text) || extractBudget(text, null));
  const wantsSearch = hasAny(text, INTENTS.search) || hasCriteria;
  const info = infoAnswer(session, text);
  if (wantsSearch && (hasCriteria || hasAny(text, INTENTS.search))) {
    // a pure price question gets the price list; a real search starts the qualification
    if (info && !hasCriteria) return [info];
    if (hasCriteria) return [startSearch(session, text)];
  }
  if (info) return [info];
  if (hasAny(text, INTENTS.viewing)) return [startSearch(session, text)];
  return null;
}

function systemPrompt(session) {
  return `You are the WhatsApp assistant of ${cfg.nameEn} (${cfg.nameAr}), a ${cfg.typeEn} in Cairo. The agency and its listings are fictional; this is a demo.
Reply in ${session.lang === 'en' ? 'English' : 'Egyptian Arabic'} unless the client clearly uses the other language. Under 40 words, practical.
Facts: hours ${cfg.hoursEn} Viewings 11 AM-6 PM. Commission ${cfg.commissionSale} of a sale, ${cfg.commissionRent} on rentals. New units take 10% down and up to 7-year plans.
Listings: sales are ranked from a 240-unit catalogue by a trained model, so quote only the units the lane's shortlist gives you; rentals come from the rent list (${inventory.filter((u) => u.deal === 'rent').map((u) => `${u.en} EGP ${u.price}/month`).join('; ')}).
Rules: never invent a listing, price, address or policy. Never promise a unit is reserved. Qualify (buy or rent, area, budget) and book a viewing through the flow. Never say "I can't" or "I don't know".`;
}

module.exports = {
  slug: cfg.slug,
  meta: { nameAr: cfg.nameAr, nameEn: cfg.nameEn, emoji: cfg.emoji, chips: cfg.chips, footerEn: cfg.footerEn, typeEn: cfg.typeEn },
  answer, greeting, nudge, capabilities, deflect, fallback, systemPrompt, startCallback,
  _reset() { viewings.clear(); },
  _inventory: inventory,
};
