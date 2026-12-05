// Optional free-tier LLM fallback for questions outside the scripted intents.
// Any OpenAI-compatible endpoint works: Groq, Gemini's compatible endpoint, or OpenAI.
// With no key set the lanes answer from their own templates, which is the tested path.

function provider() {
  if (process.env.GROQ_API_KEY) return { url: 'https://api.groq.com/openai/v1/chat/completions', key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b' };
  if (process.env.GEMINI_API_KEY) return { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || 'gemini-2.0-flash' };
  if (process.env.OPENAI_API_KEY) return { url: 'https://api.openai.com/v1/chat/completions', key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  return null;
}

async function llmReply(session, userText, systemPrompt) {
  const p = provider();
  if (!p) throw new Error('no LLM provider configured');
  const body = {
    model: p.model,
    messages: [{ role: 'system', content: systemPrompt }, ...(session.history || []).slice(-6), { role: 'user', content: userText }],
    max_tokens: 300,
    temperature: 0.4,
  };
  if (p.model.includes('gpt-oss')) body.reasoning_effort = 'low';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  let res;
  try {
    res = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify(body), signal: ctrl.signal });
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new Error('LLM HTTP ' + res.status);
  const data = await res.json();
  const out = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!out) throw new Error('empty LLM response');
  session.history = [...(session.history || []).slice(-6), { role: 'user', content: userText }, { role: 'assistant', content: out }];
  return out.trim();
}

module.exports = { llmReply, provider };
