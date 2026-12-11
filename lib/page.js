// Serves the chat page with per-lane title and social preview tags.
const fs = require('fs');
const path = require('path');
const { laneOf } = require('./engine');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

module.exports = (req, res) => {
  const slug = String((req.query && req.query.slug) || 'restaurant').replace(/[^\w-]/g, '');
  const lane = laneOf(slug);
  const m = lane.meta;
  const html = fs.readFileSync(path.join(process.cwd(), 'public', 'index.html'), 'utf8');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const title = lane.business ? `${m.nameEn} - WhatsApp demo built by the5vs` : `${m.nameEn} - WhatsApp Demo`;
  const desc = m.bannerEn || `${m.footerEn} Built by the5vs.`;
  const url = `https://${host}/${slug}`;
  const tags = `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${esc(url)}" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(desc)}" />`;
  const out = html.replace(/<title>[^<]*<\/title>/, tags);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
  res.status(200).send(out);
};
