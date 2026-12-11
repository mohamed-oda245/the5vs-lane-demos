// One conversation engine, three lanes. The engine owns language, safety rails,
// handoff and the optional LLM fallback; each lane owns its trade, its flow and its facts.
const core = require('./core');
// The four invented lane demos, plus one lane per real business in data/businesses/.
const LANES = {
  restaurant: require('./lanes/restaurant'),
  realestate: require('./lanes/realestate'),
  gym: require('./lanes/gym'),
  salon: require('./lanes/salon'),
  ...require('./businesses').buildAll(),
};

function laneOf(slug) {
  return LANES[slug] || LANES.restaurant;
}
function newSession() {
  return { lang: null, flow: null, data: {}, step: null, fails: 0, turns: 0, handedOff: false, history: [], profile: {} };
}

async function askLLM(session, text, lane, llm) {
  try {
    let out = await llm(session, text, lane.systemPrompt(session));
    if (out && !core.isRefusal(out)) return out.trim();
    out = await llm(session, text + '\n\n(Answer helpfully in one or two short sentences, no apologies, then offer the most likely next step.)', lane.systemPrompt(session));
    if (out && !core.isRefusal(out)) return out.trim();
  } catch (e) { /* fall through to the lane's own template */ }
  return null;
}

async function handleMessage(session, rawText, slug, llm) {
  const lane = laneOf(slug);
  const text = (rawText || '').trim();
  if (!text) {
    if (!session.lang) session.lang = 'ar';
    return { replies: [lane.nudge(session)] };
  }
  core.detectLang(session, text);
  session.turns += 1;

  if (core.hasAny(text, core.COMMON.injection)) return { replies: [lane.deflect(session)] };
  if (core.hasAny(text, core.COMMON.complaint)) return { replies: [lane.startCallback(session, complaintLead(session, lane))] };
  if (core.hasAny(text, core.COMMON.human) && !core.extractPhone(text) && session.flow !== 'confirm') {
    return { replies: [lane.startCallback(session, core.L(session, 'أكيد، أوصلك بحد من الفريق.', 'Of course, I will connect you with the team.'))] };
  }
  if (core.hasAny(text, core.COMMON.identity)) {
    return { replies: [core.L(session,
      `أنا المساعد الذكي بتاع ${lane.meta.nameAr} ${lane.meta.emoji}، برد على الأسئلة وبحجز. مش إنسان، بس بعرف أعمل شغلي كويس 😄`,
      `I'm the AI assistant at ${lane.meta.nameEn} ${lane.meta.emoji}. I answer questions and take bookings. Not a person, but I know the job 😄`)] };
  }
  if (core.hasAny(text, core.COMMON.thanks)) {
    return { replies: [core.L(session, 'العفو 😊 لو احتجت أي حاجة أنا هنا.', 'Anytime 😊 I am here if you need anything else.')] };
  }

  const own = await lane.answer(session, text);
  if (own && own.length) return { replies: own.filter(Boolean) };

  if (llm) {
    const out = await askLLM(session, text, lane, llm);
    if (out) return { replies: [out] };
  }
  return { replies: [lane.fallback(session, text)] };
}

function complaintLead(session, lane) {
  return core.L(session,
    `حقك علينا ومعاك كل الحق تزعل 🙏 بصعّد الموضوع دلوقتي، والمدير نفسه هو اللي هيتصرف.`,
    `You have every right to be upset 🙏 I'm escalating this to the manager now so it is handled personally.`);
}

module.exports = { handleMessage, newSession, laneOf, LANES, isRefusal: core.isRefusal };
