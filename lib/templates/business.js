// Config-driven business assistant: one template, one JSON config per business.
//
// A config supplies every fact the assistant is allowed to say: the business's name, its
// services and prices, its hours, its branches, its currency and where each value came from.
// The template supplies the conversation: language handling, the booking flow, the handoff to
// the front desk, the safety rails. Nothing in here knows a price, an hour or a service name.
//
// Two rules the code enforces rather than trusts:
//   1. A value the config does not carry is never said. Where the business's own pages disagree,
//      the config leaves the value out and the assistant says the branch confirms it.
//   2. A booking ends as a logged request the front desk confirms, never as a slot the assistant
//      promised. These businesses book on a sheet, a phone or a system we do not control.
const core = require('../core');

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const L = core.L;

function hhmm(s) {
  if (s == null) return null;
  const [h, m] = String(s).split(':').map(Number);
  if (Number.isNaN(h)) return null;
  return { hh: h, mm: m || 0 };
}

// "1,800" in Arabic-Indic digits with the Arabic currency word, or "AED 1,800" in English.
function money(cfg, value, ar) {
  const cur = cfg.currency;
  const n = Number(value);
  const num = n.toLocaleString('en-US');
  return ar ? `${core.arDigits(num)} ${cur.ar}` : `${cur.en} ${num}`;
}

function priceOf(cfg, item, ar) {
  if (item.price == null) return null;
  const base = money(cfg, item.price, ar);
  if (item.priceFrom) return ar ? `من ${base}` : `from ${base}`;
  return base;
}

function clockText(t, ar) {
  if (!t) return '';
  if (t.hh === 24 || t.hh === 0) return ar ? '١٢ بالليل' : 'midnight';
  return core.fmtTime(t, ar);
}

// 0 = Sunday ... 6 = Saturday
function hoursFor(cfg, wd) {
  const row = cfg.hours && cfg.hours.days && cfg.hours.days[DAY_KEYS[wd]];
  if (!row) return { closed: true };
  const open = hhmm(row[0]);
  const close = hhmm(row[1]);
  return { closed: false, open, close, closeUnknown: close == null };
}

function minutesOf(t) { return t ? t.hh * 60 + t.mm : null; }

// Is a request at this minute on this weekday inside the published hours?
// Returns 'ok', 'closed' (that day is not open), 'early', 'late' or 'unknown' (closing time not published).
function timeCheck(cfg, wd, tmin) {
  const h = hoursFor(cfg, wd);
  if (h.closed) return { verdict: 'closed' };
  const open = minutesOf(h.open);
  if (open != null && tmin < open) return { verdict: 'early', open: h.open };
  if (h.closeUnknown) return { verdict: 'unknown' };
  let close = minutesOf(h.close);
  if (close === 0 || close < open) close += 24 * 60;
  if (tmin > close - 30) return { verdict: 'late', close: h.close };
  return { verdict: 'ok' };
}

function buildBusiness(cfg, opts) {
  opts = opts || {};
  const services = cfg.services || [];
  const branches = cfg.branches || [];
  const kindAr = cfg.typeAr || '';
  const kindEn = cfg.typeEn || '';
  const prefix = cfg.refPrefix || 'T5';

  // ---------- lookups ----------
  function findService(text) {
    const n = core.norm(text);
    const toks = core.tokens(n);
    let best = null;
    let bestLen = 0;
    for (const s of services) {
      for (const k of s.kw || []) {
        if (core.matches(n, toks, k) && core.norm(k).length > bestLen) {
          best = s;
          bestLen = core.norm(k).length;
        }
      }
    }
    return best;
  }

  function findServices(text) {
    const n = core.norm(text);
    const toks = core.tokens(n);
    const hits = [];
    for (const s of services) {
      let len = 0;
      for (const k of s.kw || []) if (core.matches(n, toks, k)) len = Math.max(len, core.norm(k).length);
      if (len >= 3) hits.push({ s, len });
    }
    hits.sort((a, b) => b.len - a.len);
    return hits.map((h) => h.s);
  }

  function findBranch(text) {
    const n = core.norm(text);
    const toks = core.tokens(n);
    let best = null;
    let bestLen = 0;
    for (const b of branches) {
      for (const k of b.kw || [b.en, b.ar].filter(Boolean)) {
        if (core.matches(n, toks, k) && core.norm(k).length > bestLen) {
          best = b;
          bestLen = core.norm(k).length;
        }
      }
    }
    return best;
  }

  function findMember(text) {
    const team = cfg.team || [];
    const n = core.norm(text);
    const toks = core.tokens(n);
    for (const m of team) {
      for (const k of m.kw || [m.en, m.ar].filter(Boolean)) {
        if (core.matches(n, toks, k)) return m;
      }
    }
    return null;
  }

  function serviceById(id) { return services.find((s) => s.id === id) || null; }
  function branchById(id) { return branches.find((b) => b.id === id) || null; }

  // ---------- text builders ----------
  function serviceLine(s, ar) {
    const price = priceOf(cfg, s, ar);
    const name = ar ? s.ar : s.en;
    return price ? `• ${name}: ${price}` : `• ${name}`;
  }

  function serviceList(ar, filter) {
    const rows = services.filter((s) => (filter ? filter(s) : true));
    return rows.map((s) => serviceLine(s, ar)).join('\n');
  }

  function hoursText(ar) {
    const parts = [];
    const rows = [];
    for (let wd = 0; wd < 7; wd++) rows.push(hoursFor(cfg, wd));
    const same = rows.every((r) => JSON.stringify(r) === JSON.stringify(rows[0]));
    if (same && !rows[0].closed) {
      const open = clockText(rows[0].open, ar);
      const close = rows[0].closeUnknown ? null : clockText(rows[0].close, ar);
      parts.push(close
        ? L({ lang: ar ? 'ar' : 'en' }, `بنفتح كل يوم من ${open} لـ ${close}.`, `We are open every day from ${open} to ${close}.`)
        : L({ lang: ar ? 'ar' : 'en' }, `بنفتح كل يوم من ${open}.`, `We open every day at ${open}.`));
    } else {
      const lines = [];
      for (let wd = 0; wd < 7; wd++) {
        const h = rows[wd];
        const day = ar ? DAY_AR[wd] : DAY_EN[wd];
        if (h.closed) { lines.push(ar ? `• ${day}: مقفول` : `• ${day}: closed`); continue; }
        const open = clockText(h.open, ar);
        lines.push(h.closeUnknown
          ? (ar ? `• ${day}: من ${open}` : `• ${day}: from ${open}`)
          : (ar ? `• ${day}: ${open} – ${clockText(h.close, ar)}` : `• ${day}: ${open} – ${clockText(h.close, ar)}`));
      }
      parts.push((ar ? 'مواعيدنا:\n' : 'Our hours:\n') + lines.join('\n'));
    }
    if (cfg.hours && cfg.hours.closeNote) {
      parts.push(ar ? cfg.hours.closeNote.ar : cfg.hours.closeNote.en);
    }
    return parts.join('\n\n');
  }

  function branchText(b, ar) {
    const lines = [`📍 ${b.ar || b.en} / ${b.en || b.ar}`];
    if (b.addressAr || b.addressEn) lines.push(ar ? b.addressAr || b.addressEn : b.addressEn || b.addressAr);
    if (b.phone) lines.push(`📞 ${b.phone}`);
    return lines.join('\n');
  }

  function branchList(ar) {
    if (!branches.length) return '';
    const grouped = branches.some((b) => b.areaAr || b.areaEn);
    if (grouped) {
      const order = [];
      const byArea = new Map();
      for (const b of branches) {
        const area = ar ? b.areaAr || b.areaEn || '' : b.areaEn || b.areaAr || '';
        if (!byArea.has(area)) { byArea.set(area, []); order.push(area); }
        byArea.get(area).push(`${ar ? b.ar : b.en}${b.phone ? ' (' + b.phone + ')' : ''}`);
      }
      return order.map((area) => `${area}: ${byArea.get(area).join('، ')}`).join('\n');
    }
    return branches.map((b) => `• ${ar ? b.ar : b.en}${b.addressAr || b.addressEn ? ' – ' + (ar ? b.addressAr || b.addressEn : b.addressEn || b.addressAr) : ''}${b.phone ? ' – ' + b.phone : ''}`).join('\n');
  }

  // ---------- intents ----------
  const INTENTS = {
    price: ['بكام', 'كام', 'سعر', 'اسعار', 'أسعار', 'price', 'prices', 'cost', 'how much', 'fee', 'fees', 'بكم', 'التكلفة', 'تمن'],
    hours: ['مواعيد', 'بتفتحوا', 'بتقفلوا', 'مفتوح', 'hours', 'open', 'opening', 'closing', 'what time', 'وقت العمل', 'امتى'],
    location: ['فين', 'عنوان', 'مكان', 'فرع', 'فروع', 'location', 'address', 'where', 'branch', 'branches', 'near'],
    booking: ['احجز', 'أحجز', 'حجز', 'ميعاد', 'معاد', 'موعد', 'book', 'booking', 'appointment', 'reserve', 'reservation', 'available', 'متاح'],
    team: ['مين', 'مصفف', 'حلاق', 'كوتش', 'مدرب', 'coach', 'trainer', 'barber', 'stylist', 'who works', 'الفريق', 'team'],
    phone: ['رقم', 'تليفون', 'موبايل', 'phone', 'number', 'call', 'اتصل'],
  };

  function greeting(session) {
    return L(session,
      `أهلاً بيك في ${cfg.name.ar} ${cfg.emoji || ''}\nأنا المساعد الذكي بتاع ${kindAr || 'المكان'}. أقدر أقولك ${opts.capabilitiesAr || 'الأسعار والمواعيد والفروع'}، وأسجل طلب ${opts.bookingNounAr || 'ميعاد'} والفرع يأكدلك. اسألني براحتك.`,
      `Welcome to ${cfg.name.en} ${cfg.emoji || ''}\nI'm the AI assistant for the ${kindEn || 'business'}. I can share ${opts.capabilitiesEn || 'prices, hours and branches'}, and log a booking request that the front desk confirms. Ask me anything.`);
  }

  function nudge(session) {
    return core.pick([
      L(session, 'تحت أمرك! تحب تعرف الأسعار، المواعيد، ولا أحجزلك ميعاد؟', 'At your service: prices, hours, or shall I book you in?'),
      L(session, 'أقدر أساعدك في الأسعار والمواعيد والفروع، وأسجل طلب ميعاد. تحب نبدأ بإيه؟', 'I can help with prices, hours and branches, and log a booking request. Where shall we start?'),
    ], session.turns);
  }

  function capabilities(session) {
    return L(session,
      `أقدر أقولك ${opts.capabilitiesAr || 'الأسعار والمواعيد والفروع'}، وأسجل طلب ${opts.bookingNounAr || 'ميعاد'} باسمك ورقمك، والفرع يأكد الميعاد.`,
      `I can share ${opts.capabilitiesEn || 'prices, hours and branches'}, and log a booking request with your name and number; the front desk confirms it.`);
  }

  function deflect(session) {
    return L(session,
      `أنا مساعد ${cfg.name.ar}، مش هقدر أخرج عن شغلي 😄 بس أقدر أسجللك طلب ميعاد أو أقولك الأسعار والمواعيد.`,
      `I'm the ${cfg.name.en} assistant, so I'll stay in my lane 😄 I can log a booking request or share prices and hours.`);
  }

  function priceReply(session, text) {
    const ar = session.lang !== 'en';
    const hit = findService(text);
    if (hit && opts.groupReply) {
      const grouped = opts.groupReply(session, hit, text);
      if (grouped) return grouped;
    }
    if (hit) {
      const price = priceOf(cfg, hit, ar);
      const extra = ar ? hit.noteAr || '' : hit.noteEn || '';
      return L(session,
        `${hit.ar}${price ? ' بـ ' + price : ''}.${extra ? ' ' + extra : ''}\nتحب أسجللك طلب ميعاد؟`,
        `${hit.en}${price ? ' is ' + price : ''}.${extra ? ' ' + extra : ''}\nShall I log a booking request?`);
    }
    return L(session,
      `دي أسعارنا:\n${serviceList(true)}\n\n${opts.priceFooterAr || ''}تحب أحجزلك؟`,
      `Here are our prices:\n${serviceList(false)}\n\n${opts.priceFooterEn || ''}Shall I book you in?`);
  }

  function hoursReply(session) {
    return L(session, hoursText(true), hoursText(false));
  }

  function locationReply(session, text) {
    const ar = session.lang !== 'en';
    const b = findBranch(text);
    if (b) return branchText(b, ar);
    if (branches.length === 1) return branchText(branches[0], ar) + '\n\n' + hoursText(ar);
    return L(session,
      `عندنا ${core.arDigits(branches.length)} فروع:\n${branchList(true)}\n\nتحب تحجز في أنهي فرع؟`,
      `We have ${branches.length} branches:\n${branchList(false)}\n\nWhich one would you like?`);
  }

  // ---------- booking flow ----------
  function ask(session, step) {
    const d = session.data;
    switch (step) {
      case 'service': {
        const cap = cfg.serviceQuestionLimit || 12;
        const shown = services.slice(0, cap);
        const moreAr = services.length > shown.length ? '\n(أو اكتب اسم الخدمة اللي عايزها)' : '';
        const moreEn = services.length > shown.length ? '\n(or type the service you want)' : '';
        return L(session,
          `${opts.serviceQuestionAr || 'تحب تعمل إيه؟'}\n${shown.map((s) => serviceLine(s, true)).join('\n')}${moreAr}`,
          `${opts.serviceQuestionEn || 'What would you like?'}\n${shown.map((s) => serviceLine(s, false)).join('\n')}${moreEn}`);
      }
      case 'branch':
        return L(session, `في أنهي فرع؟\n${branchList(true)}`, `Which branch?\n${branchList(false)}`);
      case 'member':
        return L(session, `تحب مع مين؟ ${(cfg.team || []).map((m) => m.ar).join(' / ')}، أو أي حد متاح.`, `Who would you like? ${(cfg.team || []).map((m) => m.en).join(' / ')}, or whoever is free.`);
      case 'day':
        return L(session, `${opts.dayQuestionAr || 'أنهي يوم يناسبك؟'}`, `${opts.dayQuestionEn || 'Which day suits you?'}`);
      case 'time': {
        const wd = core.weekdayOf(session.data.day);
        return L(session, `${opts.timeQuestionAr || 'الساعة كام؟'} ${hoursShort(true, wd)}`, `${opts.timeQuestionEn || 'What time?'} ${hoursShort(false, wd)}`);
      }
      case 'name':
        return L(session, 'الطلب باسم مين؟', 'What name is the request under?');
      case 'phone':
        return L(session, 'ورقم موبايلك عشان الفرع يأكد؟', 'And your mobile number so the front desk can confirm?');
      default:
        return reviewCard(session);
    }
  }

  function hoursShort(ar, wd) {
    const h = hoursFor(cfg, wd == null ? core.nowDate().getDay() : wd);
    if (h.closed) return L({ lang: ar ? 'ar' : 'en' }, 'النهارده مقفول.', 'We are closed today.');
    const open = clockText(h.open, ar);
    return h.closeUnknown
      ? L({ lang: ar ? 'ar' : 'en' }, `بنفتح ${open}.`, `We open at ${open}.`)
      : L({ lang: ar ? 'ar' : 'en' }, `بنفتح ${open} لـ ${clockText(h.close, ar)}.`, `We are open ${open} to ${clockText(h.close, ar)}.`);
  }

  function nextMissing(d) {
    if (opts.serviceStep !== false && !(d.serviceIds && d.serviceIds.length)) return 'service';
    if (branches.length > 1 && !d.branchId) return 'branch';
    if ((cfg.team || []).length && !d.memberId) return 'member';
    if (!d.day) return 'day';
    if (d.timeMin == null) return 'time';
    if (!d.name) return 'name';
    if (!d.phone) return 'phone';
    return null;
  }

  function reviewCard(session) {
    const ar = session.lang !== 'en';
    const d = session.data;
    const s = serviceById(d.serviceId);
    const b = branchById(d.branchId) || (branches.length === 1 ? branches[0] : null);
    const m = (cfg.team || []).find((x) => x.id === d.memberId);
    const lines = [];
    lines.push(ar ? 'أكدلي الطلب:' : 'Please confirm the request:');
    lines.push('');
    const itemIcon = cfg.itemEmoji || '✂️';
    const chosen = (d.serviceIds || []).map(serviceById).filter(Boolean);
    for (const item of chosen) {
      lines.push(`${itemIcon} ${ar ? item.ar : item.en}${priceOf(cfg, item, ar) ? ' – ' + priceOf(cfg, item, ar) : ''}`);
    }
    if (chosen.length > 1 && chosen.every((x) => typeof x.price === 'number' && !x.priceFrom)) {
      const total = chosen.reduce((a, x) => a + x.price, 0);
      lines.push(ar ? `الإجمالي: ${money(cfg, total, true)}` : `Total: ${money(cfg, total, false)}`);
    }
    if (b) lines.push(`📍 ${ar ? b.ar : b.en}`);
    if (m) lines.push(`👤 ${ar ? m.ar : m.en}`);
    lines.push(`📅 ${d.day} ${clockText(core.fromMinutes(d.timeMin), ar)}`);
    lines.push(`${ar ? '👤' : '👤'} ${d.name} – ${d.phone}`);
    lines.push('');
    lines.push(opts.confirmNoteAr ? (ar ? opts.confirmNoteAr : opts.confirmNoteEn) : (ar ? 'الفرع بيأكد الميعاد بعد كده.' : 'The front desk confirms the time after this.'));
    lines.push(ar ? '(أيوه للتأكيد)' : '(say "yes" to confirm)');
    session.flow = 'review';
    return lines.join('\n');
  }

  function loggedReply(session) {
    const ar = session.lang !== 'en';
    const d = session.data;
    const chosen = (d.serviceIds || []).map(serviceById).filter(Boolean);
    const b = branchById(d.branchId) || (branches.length === 1 ? branches[0] : null);
    const ref = core.refCode(prefix);
    session.flow = null;
    const name = d.name;
    const phone = d.phone;
    const when = `${d.day} ${clockText(core.fromMinutes(d.timeMin), ar)}`;
    session.data = {};
    const head = ar ? `تم تسجيل الطلب ✅\nرقم الطلب: ${ref}` : `Request logged ✅\nReference: ${ref}`;
    const body = [
      `${name}${chosen.length ? ' – ' + chosen.map((x) => (ar ? x.ar : x.en)).join(' + ') : ''}`,
      b ? (ar ? b.ar : b.en) : null,
      when,
      phone,
    ].filter(Boolean).join('\n');
    const tail = ar
      ? 'ده طلب مش ميعاد مؤكد: الفرع بيتأكد من التوفر وبيكلمك على الرقم ده.'
      : 'This is a request, not a confirmed slot: the front desk checks availability and calls you on that number.';
    return `${head}\n${body}\n\n${tail}`;
  }

  function fill(session, text, step) {
    const d = session.data;
    const got = [];
    const named = findServices(text);
    if (named.length) {
      d.serviceIds = d.serviceIds || [];
      for (const s of named.slice(0, 2)) if (!d.serviceIds.includes(s.id)) d.serviceIds.push(s.id);
      d.serviceId = d.serviceIds[0];
      got.push('service');
    }
    const b = findBranch(text);
    if (b && !d.branchId) { d.branchId = b.id; got.push('branch'); }
    const m = findMember(text);
    if (m && !d.memberId) { d.memberId = m.id; got.push('member'); }
    const day = core.extractDay(text);
    if (day) { d.day = day; got.push('day'); }
    let tm = core.parseTime(text);
    if (!tm && step === 'time') {
      const bare = core.norm(core.stripPhone(text)).match(/^\s*(\d{1,2})(?::(\d{2}))?\s*$/);
      if (bare) { let hh = Number(bare[1]); if (hh >= 1 && hh <= 11) hh += 12; tm = { hh, mm: bare[2] ? Number(bare[2]) : 0 }; }
    }
    if (tm) { d.timeMin = core.minutes(tm); got.push('time'); }
    const ph = core.extractPhone(text);
    if (ph) { d.phone = ph; got.push('phone'); }
    const nm = core.extractName(text, step === 'name' || (step === 'time' && core.bareNameOk(text)));
    if (nm && !core.hasAny(nm, core.COMMON.yes)) { d.name = nm; got.push('name'); }
    if (step === 'name' && !d.name && text.trim().length <= 30 && !day && !tm) {
      const bare = core.cleanName(core.stripPhone(text));
      if (bare && bare.length >= 2 && !core.questionLike(bare)) { d.name = bare; got.push('name'); }
    }
    if (step === 'phone' && !d.phone) {
      const digits = core.westernDigits(text).replace(/\D/g, '');
      if (digits.length >= 8 && digits.length <= 15) { d.phone = digits; got.push('phone'); }
    }
    return got;
  }

  function advance(session) {
    const d = session.data;
    const step = nextMissing(d);
    if (!step) return reviewCard(session);
    session.step = step;
    return ask(session, step);
  }

  function startBooking(session, text) {
    session.flow = 'book';
    session.data = {};
    session.step = null;
    session.fails = 0;
    fill(session, text, null);
    return advance(session);
  }

  function handleFlow(session, text) {
    const d = session.data;
    if (session.flow === 'review') {
      if (core.hasAny(text, core.COMMON.yes)) return [loggedReply(session)];
      const before = JSON.stringify(d);
      fill(session, text, null);
      if (JSON.stringify(d) !== before) return [advance(session)];
      return [L(session, 'قولي "أيوه" للتأكيد، أو قولي إيه اللي يتغير (اليوم، الوقت، الفرع أو الاسم).', 'Say "yes" to confirm, or tell me what to change (day, time, branch or name).')];
    }
    const step = session.step || nextMissing(d);
    const got = fill(session, text, step);
    if (!got.length) {
      session.fails = (session.fails || 0) + 1;
      if (session.fails >= 3) {
        session.fails = 0;
        session.flow = 'cb_name';
        session.data = {};
        return [L(session, 'خليني أسجل طلبك وفريقنا يكلمك. اسمك الكريم؟', 'Let me log it and have the team call you. May I have your name?')];
      }
      return [ask(session, step)];
    }
    session.fails = 0;
    // A time that falls outside the published hours is never accepted.
    if (got.includes('time') && d.day && d.timeMin != null) {
      const wd = core.weekdayOf(d.day);
      if (wd != null) {
        const chk = timeCheck(cfg, wd, d.timeMin);
        if (chk.verdict === 'closed') {
          d.timeMin = null;
          return [L(session, `إحنا مقفولين ${d.day}. تحب يوم تاني؟`, `We are closed on ${d.day}. Would another day work?`)];
        }
        if (chk.verdict === 'early' || chk.verdict === 'late') {
          d.timeMin = null;
          const ar = session.lang !== 'en';
          return [L(session,
            `الوقت ده بره مواعيدنا. ${hoursShort(true, wd)} تحب وقت تاني؟`,
            `That time is outside our hours. ${hoursShort(false, wd)} Would another time work?`)];
        }
      }
    }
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
      const nm = core.extractName(text, true);
      if (!nm) return L(session, 'اكتبلي اسمك من فضلك.', 'Please type your name.');
      cb.name = nm;
      session.flow = 'cb_phone';
      return L(session, `تمام يا ${nm}! ورقم موبايلك؟`, `Thanks ${nm}! And your mobile number?`);
    }
    const ph = core.extractPhone(text);
    if (!ph) {
      if (core.hasAny(text, core.COMMON.no) || /بدون رقم|no number|skip/i.test(text)) {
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

  // ---------- routing ----------
  function answer(session, text) {
    if (session.flow === 'cb_name' || session.flow === 'cb_phone') return [handleCallback(session, text)];
    if (session.flow === 'book' || session.flow === 'review') {
      if (core.hasAny(text, core.COMMON.exit) && !core.hasAny(text, core.COMMON.yes)) {
        session.flow = null;
        session.data = {};
        return [L(session, 'تمام، وقفت هنا 😊 لو حبيت تحجز قولي "أحجز".', 'Fine, I stopped there 😊 Say "book" whenever you want to.')];
      }
      if (core.questionLike(text)) {
        const info = infoAnswer(session, text);
        if (info) return [info, ask(session, session.step || nextMissing(session.data))];
      }
      return handleFlow(session, text);
    }
    if (core.hasAny(text, core.COMMON.greeting)) return [greeting(session)];
    if (core.hasAny(text, core.COMMON.capabilities)) return [capabilities(session)];

    // A booking verb plus a service, or a plain booking verb, starts the flow.
    const svc = findService(text);
    const wantsBook = core.hasAny(text, INTENTS.booking);
    if (wantsBook && svc) return [startBooking(session, text)];
    if (wantsBook && opts.bookingOnVerb !== false) return [startBooking(session, text)];

    if (svc) return [priceReply(session, text)];
    const extra = opts.extraAnswer ? opts.extraAnswer(session, text) : null;
    if (extra) return [extra];
    if (core.hasAny(text, INTENTS.hours)) return [hoursReply(session)];
    if (core.hasAny(text, INTENTS.location)) return [locationReply(session, text)];
    if (core.hasAny(text, INTENTS.phone) && branches.length) return [locationReply(session, text)];
    if (core.hasAny(text, INTENTS.team)) return [teamReply(session, text)];
    if (core.hasAny(text, INTENTS.price)) return [priceReply(session, text)];
    return null;
  }

  function teamReply(session, text) {
    const ar = session.lang !== 'en';
    const team = cfg.team || [];
    if (!team.length) {
      return L(session,
        `مفيش أسماء منشورة على الموقع، فأي حد متاح في الفرع بيشتغل. ${opts.teamFallbackAr || ''}`.trim(),
        `No names are published on the site, so whoever is free at the branch takes it. ${opts.teamFallbackEn || ''}`.trim());
    }
    const lines = team.map((m) => `• ${ar ? m.ar : m.en}${m.noteAr || m.noteEn ? ' – ' + (ar ? m.noteAr || m.noteEn : m.noteEn || m.noteAr) : ''}`);
    return L(session, `الفريق:\n${lines.join('\n')}\n\nتحب تحجز مع مين؟`, `The team:\n${lines.join('\n')}\n\nWho would you like?`);
  }

  function infoAnswer(session, text) {
    const svc = findService(text);
    if (svc) return priceReply(session, text);
    const extra = opts.extraAnswer ? opts.extraAnswer(session, text) : null;
    if (extra) return extra;
    if (core.hasAny(text, INTENTS.hours)) return hoursReply(session);
    if (core.hasAny(text, INTENTS.location)) return locationReply(session, text);
    if (core.hasAny(text, INTENTS.team)) return teamReply(session, text);
    if (core.hasAny(text, INTENTS.price)) return priceReply(session, text);
    return null;
  }

  function fallback(session, text) {
    const info = infoAnswer(session, text);
    if (info) return info;
    return core.pick([
      L(session, 'خليني أساعدك: أقدر أقولك الأسعار والمواعيد والفروع، أو أسجللك طلب ميعاد. تحب نبدأ بإيه؟',
        'Let me help: I can share prices, hours and branches, or log a booking request. Where shall we start?'),
      L(session, `أقدر أساعدك في ${opts.capabilitiesAr || 'الأسعار والمواعيد'}، وأسجل طلب ميعاد والفرع يأكد. تحب إيه؟`,
        `I can help with ${opts.capabilitiesEn || 'prices and hours'}, and log a booking request the front desk confirms. What would you like?`),
    ], session.turns);
  }

  function systemPrompt(session) {
    const ar = session.lang === 'en' ? 'English' : 'Egyptian Arabic';
    const facts = [
      `Name: ${cfg.name.en} (${cfg.name.ar}).`,
      `Services and prices: ${services.map((s) => `${s.en} ${priceOf(cfg, s, false) || ''}`.trim()).join('; ')}.`,
      `Hours: ${hoursText(false).replace(/\n/g, ' ')}`,
      branches.length ? `Branches: ${branches.map((b) => `${b.en}${b.addressEn ? ' (' + b.addressEn + ')' : ''}`).join('; ')}.` : '',
    ].filter(Boolean).join('\n');
    return `You are the WhatsApp assistant of ${cfg.name.en}, a ${kindEn} in ${cfg.city && cfg.city.en ? cfg.city.en : 'Egypt'}. This is a demo built by the5vs.
Reply in ${ar} unless the customer clearly uses the other language. Under 40 words, helpful and factual.
${facts}
Rules: only use the facts above. Never invent a price, service, hour or branch. Never promise a confirmed slot: take the request and say the front desk confirms. Never say "I can't" or "I don't know".`;
  }

  const lane = {
    slug: cfg.slug,
    business: true,
    config: cfg,
    meta: {
      nameAr: cfg.name.ar,
      nameEn: cfg.name.en,
      emoji: cfg.emoji || '💬',
      chips: cfg.chips || [],
      footerEn: cfg.footerEn || `Demo built by the5vs. Not affiliated with ${cfg.name.en}.`,
      typeEn: kindEn,
      bannerEn: cfg.bannerEn,
      bannerAr: cfg.bannerAr,
      themeKey: cfg.themeKey || opts.themeKey || 'restaurant',
    },
    answer,
    greeting,
    nudge,
    capabilities,
    deflect,
    fallback,
    systemPrompt,
    startCallback,
    _reset() { /* no in-memory calendar: the front desk holds the diary */ },
  };
  return lane;
}

module.exports = { buildBusiness, hoursFor, timeCheck, money, priceOf, DAY_KEYS, DAY_AR, DAY_EN };
