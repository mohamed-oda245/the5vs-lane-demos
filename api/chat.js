// Web backend: GET /api/chat?slug=restaurant (lane meta) and POST { sessionId, text, slug }.
// Sessions live in memory per instance; a demo does not need more, see README.
const { handleMessage, newSession, laneOf } = require('../lib/engine');
const { llmReply } = require('../lib/llm');
const pageHandler = require('../lib/page');

const sessions = global.__laneSessions || (global.__laneSessions = new Map());
const TTL_MS = 60 * 60 * 1000;

function getSession(id) {
  const hit = sessions.get(id);
  if (hit && Date.now() - hit.touched < TTL_MS) {
    hit.touched = Date.now();
    return hit.session;
  }
  const session = newSession();
  sessions.set(id, { session, touched: Date.now() });
  if (sessions.size > 800) for (const [k, v] of sessions) if (Date.now() - v.touched > TTL_MS) sessions.delete(k);
  return session;
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET' && req.query && req.query.page) return pageHandler(req, res);
  const slug = String((req.query && req.query.slug) || 'restaurant').replace(/[^\w-]/g, '');
  if (req.method === 'GET') {
    const lane = laneOf(slug);
    const m = lane.meta;
    res.status(200).json({
      slug,
      nameAr: m.nameAr,
      nameEn: m.nameEn,
      emoji: m.emoji,
      chips: m.chips,
      footerEn: m.footerEn,
      typeEn: m.typeEn,
      lane: lane.business ? (lane.config && lane.config.lane) || 'business' : slug,
      themeKey: m.themeKey || slug,
      bannerAr: m.bannerAr || null,
      bannerEn: m.bannerEn || null,
      checked: lane.business && lane.config && lane.config.provenance ? lane.config.provenance.checked : null,
      greet: lane.greeting({ lang: 'ar', turns: 0 }),
    });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const sessionId = String(body.sessionId || 'anon').slice(0, 80);
    const text = String(body.text || '').slice(0, 1000);
    const lane = String(body.slug || 'restaurant').slice(0, 40);
    const session = getSession(sessionId + ':' + lane);
    const { replies } = await handleMessage(session, text, lane, llmReply);
    res.status(200).json({ replies });
  } catch (e) {
    res.status(200).json({ replies: ['حصل خطأ صغير، جرب تاني من فضلك. / Something went wrong, please try again.'] });
  }
};
