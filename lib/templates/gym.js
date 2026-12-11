// Gym lane template: the same config-driven assistant, plus what a gym is asked about.
// A gym config adds programmes, facilities and (only if the business publishes one) a trial.
// Nothing here hard-codes a club: Binous Gym in Dubai and a Cairo club are both configs.
const core = require('../core');
const { buildBusiness, priceOf } = require('./business');

const L = core.L;

function buildGym(cfg) {
  return buildBusiness(cfg, {
    themeKey: 'gym',
    serviceStep: false, // a gym visit is not tied to a plan: the plan is chosen at the club
    capabilitiesAr: 'الاشتراكات وأسعار التدريب الشخصي والبرامج والمواعيد',
    capabilitiesEn: 'memberships, personal-training prices, programmes and hours',
    bookingNounAr: 'زيارة أو جلسة مع كوتش',
    bookingNounEn: 'visit or a session with a coach',
    serviceQuestionAr: 'تحب تحجز إيه؟',
    serviceQuestionEn: 'What would you like to book?',
    confirmNoteAr: 'الفرع بيتأكد من التوفر ويأكدلك الميعاد، مفيش ميعاد محجوز قبل كده.',
    confirmNoteEn: 'The front desk checks availability and confirms the time. Nothing is held until they do.',
    groupReply(session, hit, text) {
      const ar = session.lang !== 'en';
      if (hit.group !== 'pt') return null;
      const n = core.norm(text);
      if (/\d+\s*(sessions|جلس)/.test(n) || /ten|twenty|عشر/.test(n)) return null; // they named a pack size
      const pt = (cfg.services || []).filter((s) => s.group === 'pt');
      if (!pt.length) return null;
      return L(session,
        `التدريب الشخصي:\n${pt.map((p) => `• ${p.ar}: ${priceOf(cfg, p, true)}`).join('\n')}\n\nتحب أسجللك طلب جلسة مع كوتش؟`,
        `Personal training:\n${pt.map((p) => `• ${p.en}: ${priceOf(cfg, p, false)}`).join('\n')}\n\nShall I log a session request with a coach?`);
    },
    extraAnswer(session, text) {
      const ar = session.lang !== 'en';
      const n = core.norm(text);
      const toks = core.tokens(n);

      // Programmes, e.g. bodybuilding, MMA, boxing, Muay Thai
      const programs = cfg.programs || [];
      let prog = null;
      let bestLen = 0;
      for (const p of programs) {
        for (const k of p.kw || [p.en, p.ar].filter(Boolean)) {
          if (core.matches(n, toks, k) && core.norm(k).length > bestLen) { prog = p; bestLen = core.norm(k).length; }
        }
      }
      if (prog) {
        const note = ar ? prog.noteAr || prog.noteEn || '' : prog.noteEn || prog.noteAr || '';
        const price = priceOf(cfg, prog, ar);
        return L(session,
          `${prog.ar}${price ? ': ' + price : ''}.${note ? ' ' + note : ''}`,
          `${prog.en}${price ? ': ' + price : ''}.${note ? ' ' + note : ''}`);
      }
      if (programs.length && core.hasAny(text, ['برامج', 'برنامج', 'كلاسات', 'programmes', 'programs', 'classes', 'training'])) {
        return L(session,
          `البرامج عندنا:\n${programs.map((p) => `• ${p.ar}${priceOf(cfg, p, true) ? ': ' + priceOf(cfg, p, true) : ''}`).join('\n')}\n\nتحب أسجللك زيارة تجرب فيها؟`,
          `Our programmes:\n${programs.map((p) => `• ${p.en}${priceOf(cfg, p, false) ? ': ' + priceOf(cfg, p, false) : ''}`).join('\n')}\n\nShall I log a visit so you can try them?`);
      }

      // Facilities
      const facilities = cfg.facilities || [];
      let fac = null;
      let facLen = 0;
      for (const f of facilities) {
        for (const k of f.kw || [f.en, f.ar].filter(Boolean)) {
          if (core.matches(n, toks, k) && core.norm(k).length > facLen) { fac = f; facLen = core.norm(k).length; }
        }
      }
      if (fac) return L(session, fac.ar, fac.en);

      // Trial: only what the business publishes.
      if (core.hasAny(text, ['تجربة', 'تجربه', 'جلسة مجانية', 'trial', 'free session', 'try the gym'])) {
        if (cfg.trial && (cfg.trial.ar || cfg.trial.en)) return L(session, cfg.trial.ar, cfg.trial.en);
        return L(session,
          'مفيش جلسة تجريبية معلنة على موقعنا، فالفرع هو اللي يأكدلك لو فيه ترتيب زيارة. تحب أسجل طلب زيارة؟',
          'No trial session is published on our site, so the front desk confirms whether a visit can be arranged. Shall I log a visit request?');
      }

      // Membership list
      if (core.hasAny(text, ['اشتراك', 'اشتراكات', 'membership', 'memberships', 'plans', 'باقات'])) {
        const plans = (cfg.services || []).filter((s) => (s.group || 'membership') === 'membership');
        if (plans.length) {
          return L(session,
            `الاشتراكات:\n${plans.map((p) => `• ${p.ar}: ${priceOf(cfg, p, true) || ''}`).join('\n')}\n\n${cfg.membershipNoteAr || 'تحب أسجللك زيارة؟'}`,
            `Memberships:\n${plans.map((p) => `• ${p.en}: ${priceOf(cfg, p, false) || ''}`).join('\n')}\n\n${cfg.membershipNoteEn || 'Shall I log a visit?'}`);
        }
      }
      return null;
    },
  });
}

module.exports = { buildGym };
