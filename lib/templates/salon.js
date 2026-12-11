// Salon lane template: the same config-driven assistant, plus what a salon is asked about.
// The flow is service, then who does it, then branch, day, time, name and number, and it ends
// as a request the front desk confirms. Named stylists come from the config: a salon that
// publishes no names gets "whoever is free", never an invented one.
const core = require('../core');
const { buildBusiness, priceOf } = require('./business');

const L = core.L;

function buildSalon(cfg) {
  return buildBusiness(cfg, {
    themeKey: 'salon',
    capabilitiesAr: 'أسعار الخدمات والفروع والمواعيد',
    capabilitiesEn: 'service prices, branches and hours',
    bookingNounAr: 'ميعاد',
    bookingNounEn: 'appointment',
    serviceQuestionAr: 'تحب تعمل إيه؟',
    serviceQuestionEn: 'What would you like done?',
    confirmNoteAr: 'الفرع بيتأكد من التوفر ويأكدلك الميعاد، مفيش ميعاد محجوز قبل كده.',
    confirmNoteEn: 'The front desk checks availability and confirms the time. Nothing is held until they do.',
    teamFallbackAr: 'الفرع بيأكدلك مين متاح في الميعاد اللي تختاره.',
    teamFallbackEn: 'The branch tells you who is free at the time you pick.',
    extraAnswer(session, text) {
      const ar = session.lang !== 'en';
      const services = cfg.services || [];

      // A whole group, e.g. hair, beard, skin, packages
      const groups = cfg.groups || [];
      for (const g of groups) {
        if (core.hasAny(text, g.kw || [])) {
          const rows = services.filter((s) => s.group === g.id);
          if (rows.length) {
            return L(session,
              `${g.ar}:\n${rows.map((s) => `• ${s.ar}: ${priceOf(cfg, s, true) || ''}`).join('\n')}`,
              `${g.en}:\n${rows.map((s) => `• ${s.en}: ${priceOf(cfg, s, false) || ''}`).join('\n')}`);
          }
        }
      }

      // Packages
      if (cfg.packages && cfg.packages.length && core.hasAny(text, ['باكدج', 'باكدجات', 'باقة', 'باقات', 'package', 'packages'])) {
        return L(session,
          `الباكدجات:\n${cfg.packages.map((p) => `• ${p.ar}: ${priceOf(cfg, p, true) || ''}`).join('\n')}\n${cfg.packagesNoteAr || ''}`.trim(),
          `Packages:\n${cfg.packages.map((p) => `• ${p.en}: ${priceOf(cfg, p, false) || ''}`).join('\n')}\n${cfg.packagesNoteEn || ''}`.trim());
      }

      // Kids
      if (cfg.kidsNoteAr || cfg.kidsNoteEn) {
        if (core.hasAny(text, ['اطفال', 'أطفال', 'طفل', 'kids', 'kid', 'child', 'children', 'ابني'])) {
          return L(session, cfg.kidsNoteAr, cfg.kidsNoteEn);
        }
      }

      // Payment
      if (cfg.paymentNoteAr || cfg.paymentNoteEn) {
        if (core.hasAny(text, ['فيزا', 'كاش', 'دفع', 'card', 'cash', 'payment', 'pay', 'فيزا كارد'])) {
          return L(session, cfg.paymentNoteAr, cfg.paymentNoteEn);
        }
      }

      // Walk-in policy
      if (cfg.walkInNoteAr || cfg.walkInNoteEn) {
        if (core.hasAny(text, ['بدون ميعاد', 'من غير ميعاد', 'walk in', 'walk-in', 'walkin', 'بدون حجز', 'without booking'])) {
          return L(session, cfg.walkInNoteAr, cfg.walkInNoteEn);
        }
      }

      // Full service list
      if (core.hasAny(text, ['خدمات', 'الخدمات', 'خدمه', 'قائمة', 'services', 'service list', 'menu', 'price list'])) {
        return L(session,
          `الخدمات:\n${services.map((s) => `• ${s.ar}: ${priceOf(cfg, s, true) || ''}`).join('\n')}\n\nتحب أحجزلك واحدة؟`,
          `Services:\n${services.map((s) => `• ${s.en}: ${priceOf(cfg, s, false) || ''}`).join('\n')}\n\nShall I book one?`);
      }
      return null;
    },
  });
}

module.exports = { buildSalon };
