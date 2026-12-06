// Zero-dependency local server, same routes as the Vercel deploy.
// node server.js  ->  http://localhost:3000/restaurant
const http = require('http');
const fs = require('fs');
const path = require('path');
const chat = require('./api/chat');

const PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const LANES = ['restaurant', 'realestate', 'gym', 'salon'];

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const q = Object.fromEntries(url.searchParams);
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  res.send = (s) => res.end(s);

  if (url.pathname.startsWith('/api/chat')) {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => { req.body = body; req.query = q; chat(req, res); });
    return;
  }
  const lane = url.pathname.split('/')[1];
  if (url.pathname === '/' || LANES.includes(lane)) {
    req.query = { ...q, page: '1', slug: LANES.includes(lane) ? lane : 'restaurant' };
    return require('./lib/page')(req, res);
  }
  const file = path.join(__dirname, 'public', url.pathname);
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'text/plain');
    res.end(data);
  });
}).listen(PORT, () => console.log(`Lane demos running: http://localhost:${PORT}/restaurant`));
