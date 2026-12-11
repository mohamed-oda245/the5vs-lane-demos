// Loads the per-business configs and turns each one into a lane.
//
// The validation is the point. A demo shown to a real business must never carry a value that
// business did not publish, so a config that is missing a price, a source or a currency fails
// loudly at load time instead of shipping a blank or a guess.
const fs = require('fs');
const path = require('path');
const { buildGym } = require('./templates/gym');
const { buildSalon } = require('./templates/salon');
const { DAY_KEYS } = require('./templates/business');

const DIR = path.join(__dirname, '..', 'data', 'businesses');
const TIME_RE = /^([01]\d|2[0-3]|24):[0-5]\d$/;

function loadConfigs(dir) {
  dir = dir || DIR;
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  return files.map((f) => {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    let cfg;
    try { cfg = JSON.parse(raw); } catch (e) { throw new Error(`${f}: not valid JSON (${e.message})`); }
    cfg.__file = f;
    return cfg;
  });
}

function validate(cfg) {
  const errs = [];
  const req = (cond, msg) => { if (!cond) errs.push(msg); };
  req(cfg.slug && /^[a-z0-9-]+$/.test(cfg.slug), 'slug missing or not lower-case-with-dashes');
  req(['gym', 'salon'].includes(cfg.lane), `lane must be gym or salon (got ${cfg.lane})`);
  req(cfg.name && cfg.name.ar && cfg.name.en, 'name.ar and name.en are required');
  req(cfg.currency && cfg.currency.ar && cfg.currency.en, 'currency.ar and currency.en are required');
  req(cfg.provenance && cfg.provenance.checked, 'provenance.checked (the date the values were read) is required');
  req(cfg.provenance && Array.isArray(cfg.provenance.sources) && cfg.provenance.sources.length > 0, 'provenance.sources must list at least one source URL');
  req(cfg.bannerAr && cfg.bannerEn, 'bannerAr and bannerEn (the not-affiliated notice) are required');
  req(cfg.footerEn, 'footerEn is required');

  const ids = new Set();
  for (const s of cfg.services || []) {
    req(s.id && !ids.has(s.id), `service id missing or duplicated: ${s.id}`);
    ids.add(s.id);
    req(s.ar && s.en, `service ${s.id} needs ar and en names`);
    req(typeof s.price === 'number' && s.price > 0, `service ${s.id} needs a numeric price`);
    req(Array.isArray(s.kw) && s.kw.length > 0, `service ${s.id} needs keywords so it can be matched`);
  }
  req((cfg.services || []).length > 0, 'at least one service is required');

  for (const b of cfg.branches || []) {
    req(b.id && b.ar && b.en, 'every branch needs id, ar and en');
    req(b.phone, `branch ${b.id} needs a phone number`);
  }

  const days = (cfg.hours && cfg.hours.days) || {};
  const keys = Object.keys(days);
  req(keys.length > 0, 'hours.days is required');
  for (const k of keys) {
    req(DAY_KEYS.includes(k), `hours.days has an unknown day key: ${k}`);
    const row = days[k];
    req(Array.isArray(row) && row.length === 2, `hours.days.${k} must be [open, close]`);
    if (Array.isArray(row)) {
      req(TIME_RE.test(String(row[0])), `hours.days.${k} open must be HH:MM`);
      req(row[1] === null || TIME_RE.test(String(row[1])), `hours.days.${k} close must be HH:MM or null`);
    }
  }
  const anyUnknownClose = keys.some((k) => Array.isArray(days[k]) && days[k][1] === null);
  req(!anyUnknownClose || (cfg.hours && cfg.hours.closeNote && cfg.hours.closeNote.ar && cfg.hours.closeNote.en),
    'when a closing time is left out, hours.closeNote must explain why in ar and en');
  return errs;
}

function buildAll(dir) {
  const dirToUse = dir || DIR;
  const configs = loadConfigs(dirToUse);
  const lanes = {};
  for (const cfg of configs) {
    const errs = validate(cfg);
    if (errs.length) throw new Error(`business config ${cfg.__file}:\n  - ${errs.join('\n  - ')}`);
    const lane = cfg.lane === 'salon' ? buildSalon(cfg) : buildGym(cfg);
    if (lanes[lane.slug]) throw new Error(`duplicate business slug: ${lane.slug}`);
    lanes[lane.slug] = lane;
  }
  return lanes;
}

module.exports = { buildAll, validate, loadConfigs };
