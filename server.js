// Miradel Academy skoring ilovasi — tashqi kutubxonalarsiz (faqat Node.js)
// v1.2: serverga sinxronlash (Sinxron bo'limi). v1.1: zaxira nusxalar ro'yxati va tiklash qo'shildi (Reyting va Zaxira bo'limlari public/ ichida).
const http = require('http'), fs = require('fs'), path = require('path'), { exec } = require('child_process');
const PORT = 3210, ROOT = __dirname, DATA = path.join(ROOT, 'data'), DB = path.join(DATA, 'db.json'),
  PUB = path.join(ROOT, 'public');
const URL_ = `http://localhost:${PORT}`;

fs.mkdirSync(DATA, { recursive: true });
if (!fs.existsSync(DB)) fs.writeFileSync(DB, JSON.stringify({ courses: [], records: {} }, null, 2));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8' };

function openBrowser() {
  const cmd = process.platform === 'win32' ? `start "" "${URL_}"` : process.platform === 'darwin' ? `open "${URL_}"` : `xdg-open "${URL_}"`;
  exec(cmd, () => {});
}

function backupToday() {
  const day = new Date().toISOString().slice(0, 10);
  const bk = path.join(DATA, `backup-${day}.json`);
  if (fs.existsSync(DB) && !fs.existsSync(bk)) fs.copyFileSync(DB, bk);
  // faqat oxirgi 30 ta zaxira qoladi
  const olds = fs.readdirSync(DATA).filter(f => /^backup-.*\.json$/.test(f)).sort();
  olds.slice(0, Math.max(0, olds.length - 30)).forEach(f => fs.unlinkSync(path.join(DATA, f)));
}

function listBackups() {
  return fs.readdirSync(DATA).filter(f => /^backup-[\w-]+\.json$/.test(f)).sort().reverse()
    .map(f => { const s = fs.statSync(path.join(DATA, f)); return { name: f, size: s.size, mtime: s.mtime.toISOString() }; });
}

function serveFrom(dir, rel, res) {
  const p = path.normalize(path.join(dir, rel));
  if (p !== dir && !p.startsWith(dir + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); return res.end('Topilmadi'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(d);
  });
}

// --- Serverga sinxronlash (Railway dagi CRM bilan) ---
const SYNC = path.join(DATA, 'sync.json');
const readSync = () => { try { return JSON.parse(fs.readFileSync(SYNC, 'utf8')); } catch (e) { return { url: '', key: '', auto: false, last: null, status: '' }; } };
const writeSync = o => fs.writeFileSync(SYNC, JSON.stringify(o, null, 2));
function push(cb) {
  const c = readSync();
  if (!c.url || !c.key) return cb('Avval server manzili va kalitni kiriting');
  let u; try { u = new URL(c.url.replace(/\/+$/, '') + '/api/scoring/sync'); } catch (e) { return cb("Server manzili noto'g'ri"); }
  const body = fs.readFileSync(DB), mod = u.protocol === 'https:' ? require('https') : http;
  const fail = m => { const c2 = readSync(); c2.status = m; writeSync(c2); cb(m); };
  const req = mod.request(u, { method: 'POST', timeout: 25000, headers: { 'Content-Type': 'application/json', 'Content-Length': body.length, 'x-sync-key': c.key } }, res => {
    let t = ''; res.on('data', d => t += d);
    res.on('end', () => {
      if (res.statusCode !== 200) { let m = t; try { m = JSON.parse(t).error || t; } catch (e) { } return fail(`Server javobi ${res.statusCode}: ${String(m).slice(0, 140)}`); }
      const c2 = readSync(); c2.last = new Date().toISOString(); c2.status = 'ok'; writeSync(c2); cb(null);
    });
  });
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', () => fail("Internet yo'q yoki server javob bermadi. Keyinroq qayta urinib ko'ring"));
  req.end(body);
}
let autoT;
const autoPush = () => { if (readSync().auto) { clearTimeout(autoT); autoT = setTimeout(() => push(() => { }), 8000); } };
function readBody(req, cb) { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => cb(Buffer.concat(ch).toString('utf8'))); }

const server = http.createServer((req, res) => {
  const [url, query = ''] = req.url.split('?');

  if (url === '/api/db' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(DB));
  }
  if (url === '/api/db' && req.method === 'POST') {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      try {
        const txt = Buffer.concat(chunks).toString('utf8');
        JSON.parse(txt);
        backupToday();
        fs.writeFileSync(DB + '.tmp', txt);
        fs.renameSync(DB + '.tmp', DB);
        res.writeHead(200); res.end('ok');
        autoPush();
      } catch (e) { res.writeHead(400); res.end('xato'); }
    });
    return;
  }

  // --- Zaxira nusxalar ---
  if (url === '/api/backups' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(listBackups()));
  }
  if (url.startsWith('/api/backups/') && req.method === 'GET') {
    const name = decodeURIComponent(url.slice('/api/backups/'.length));
    if (!/^backup-[\w-]+\.json$/.test(name) || !fs.existsSync(path.join(DATA, name))) { res.writeHead(404); return res.end('Topilmadi'); }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` });
    return res.end(fs.readFileSync(path.join(DATA, name)));
  }
  if (url === '/api/restore' && req.method === 'POST') {
    const name = new URLSearchParams(query).get('name') || '';
    const src = path.join(DATA, name);
    if (!/^backup-[\w-]+\.json$/.test(name) || !fs.existsSync(src)) { res.writeHead(404); return res.end('Topilmadi'); }
    try {
      JSON.parse(fs.readFileSync(src, 'utf8'));
      // tiklashdan oldin hozirgi holatni saqlab qo'yamiz
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      fs.copyFileSync(DB, path.join(DATA, `backup-pre-restore-${stamp}.json`));
      fs.copyFileSync(src, DB + '.tmp');
      fs.renameSync(DB + '.tmp', DB);
      res.writeHead(200); return res.end('ok');
    } catch (e) { res.writeHead(400); return res.end('xato'); }
  }

  // --- Sinxronlash ---
  if (url === '/api/sync-config' && req.method === 'GET') {
    const c = readSync();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ url: c.url, hasKey: !!c.key, auto: !!c.auto, last: c.last, status: c.status }));
  }
  if (url === '/api/sync-config' && req.method === 'POST') {
    return readBody(req, txt => {
      try {
        const b = JSON.parse(txt), c = readSync();
        c.url = String(b.url || '').trim(); if (b.key) c.key = String(b.key).trim(); c.auto = !!b.auto;
        writeSync(c); res.writeHead(200); res.end('ok');
      } catch (e) { res.writeHead(400); res.end('xato'); }
    });
  }
  if (url === '/api/sync-push' && req.method === 'POST') {
    return push(err => {
      res.writeHead(err ? 502 : 200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(err ? { error: err } : { ok: 1 }));
    });
  }

  // --- Ilova (public/) ---
  serveFrom(PUB, url === '/' ? 'index.html' : url.replace(/^\/+/, ''), res);
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') { openBrowser(); setTimeout(() => process.exit(0), 600); }
  else { console.error(e); process.exit(1); }
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Miradel skoring ishlayapti: ${URL_}   `);
  if (!process.env.NO_BROWSER) openBrowser();
});
