const http = require('http');
const fs = require('fs');
const path = require('path');
const { handler } = require('./lib/stt.js');

try { // optional .env file, no packages needed
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}

const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png' };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/transcribe') return handler(req, res);
  const file = path.join(ROOT, path.normalize(url === '/' ? '/index.html' : url));
  if (!file.startsWith(ROOT + path.sep)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
}).listen(process.env.PORT || 3000, () => console.log('Voice Khata: http://localhost:' + (process.env.PORT || 3000)));
