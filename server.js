const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), cp = require('cookie-parser'), path = require('path');
const app = express(), SECRET = process.env.JWT_SECRET || 'dev-secret-ozgartiring';
const url = process.env.DATABASE_URL;
const pool = new Pool({ connectionString: url, ssl: url && !/railway\.internal|localhost|127\.0\.0\.1/.test(url) ? { rejectUnauthorized: false } : false });
const q = (s, p) => pool.query(s, p).then(r => r.rows);
const w = f => (req, res) => f(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server xatosi' }); });
const code = () => 'MA' + Math.random().toString(36).slice(2, 7).toUpperCase();
const auth = role => (req, res, next) => {
  try { const u = jwt.verify(req.cookies.t, SECRET); if (role && u.role !== role) throw 0; req.u = u; next(); }
  catch { res.status(401).json({ error: 'Kirish talab qilinadi' }); }
};
app.set('trust proxy', 1);
app.use('/.well-known', express.static(path.join(__dirname, 'public', '.well-known'), { dotfiles: 'allow' }));
app.use(express.json({ limit: '12mb' }), cp(), express.static(path.join(__dirname, 'public')));

async function init() {
  await q(`CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, role TEXT NOT NULL, full_name TEXT NOT NULL, phone TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, promo_code TEXT UNIQUE, referred_by INT REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS courses(id SERIAL PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_groups(id SERIAL PRIMARY KEY, course_id INT REFERENCES courses(id) ON DELETE CASCADE, name TEXT NOT NULL, schedule TEXT);
CREATE TABLE IF NOT EXISTS students(user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, group_id INT REFERENCES study_groups(id) ON DELETE SET NULL, monthly_fee INT DEFAULT 0, paid BOOLEAN DEFAULT false, next_payment DATE DEFAULT CURRENT_DATE);
CREATE TABLE IF NOT EXISTS attendance(id SERIAL PRIMARY KEY, student_id INT REFERENCES users(id) ON DELETE CASCADE, day DATE NOT NULL, status TEXT NOT NULL, score INT DEFAULT 0, UNIQUE(student_id, day));
CREATE TABLE IF NOT EXISTS announcements(id SERIAL PRIMARY KEY, title TEXT NOT NULL, body TEXT, kind TEXT DEFAULT 'yangilik', group_id INT REFERENCES study_groups(id) ON DELETE CASCADE, created_at TIMESTAMPTZ DEFAULT now());`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS perms TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bonus_paid BOOLEAN DEFAULT false;
ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS teacher_id INT REFERENCES users(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS lesson_reports(id SERIAL PRIMARY KEY, teacher_id INT REFERENCES users(id) ON DELETE CASCADE, group_id INT REFERENCES study_groups(id) ON DELETE CASCADE, day DATE NOT NULL, topic TEXT NOT NULL, homework TEXT, note TEXT, seen BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());`);
  await q(`CREATE TABLE IF NOT EXISTS vocab_levels(id TEXT PRIMARY KEY, title TEXT NOT NULL, difficulty TEXT, sort INT DEFAULT 0, qcount INT DEFAULT 0, ver INT DEFAULT 1, data JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS group_modules(group_id INT REFERENCES study_groups(id) ON DELETE CASCADE, module TEXT, is_open BOOLEAN DEFAULT false, PRIMARY KEY(group_id, module));
CREATE TABLE IF NOT EXISTS group_levels(group_id INT REFERENCES study_groups(id) ON DELETE CASCADE, level_id TEXT REFERENCES vocab_levels(id) ON DELETE CASCADE, PRIMARY KEY(group_id, level_id));
CREATE TABLE IF NOT EXISTS vocab_results(id SERIAL PRIMARY KEY, student_id INT REFERENCES users(id) ON DELETE CASCADE, level_id TEXT REFERENCES vocab_levels(id) ON DELETE CASCADE, points INT, correct INT, total INT, seconds INT, taken_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS student_vocab(student_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, custom BOOLEAN DEFAULT false);
CREATE TABLE IF NOT EXISTS student_levels(student_id INT REFERENCES users(id) ON DELETE CASCADE, level_id TEXT REFERENCES vocab_levels(id) ON DELETE CASCADE, PRIMARY KEY(student_id, level_id));`);
  await q(`ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_english BOOLEAN DEFAULT false;
CREATE TABLE IF NOT EXISTS homework(id SERIAL UNIQUE, student_id INT REFERENCES users(id) ON DELETE CASCADE, unit INT, task TEXT, img BYTEA, status TEXT DEFAULT 'submitted', comment TEXT DEFAULT '', submitted_at TIMESTAMPTZ DEFAULT now(), reviewed_by INT, PRIMARY KEY(student_id, unit, task));
CREATE TABLE IF NOT EXISTS audit_sheets(id SERIAL PRIMARY KEY, group_id INT REFERENCES study_groups(id) ON DELETE CASCADE, week DATE NOT NULL, teacher_id INT REFERENCES users(id) ON DELETE CASCADE, data JSONB NOT NULL DEFAULT '{}', accepted_by INT REFERENCES users(id) ON DELETE SET NULL, accepted_at TIMESTAMPTZ, updated_at TIMESTAMPTZ DEFAULT now(), UNIQUE(group_id, week));`);
  await q(`CREATE TABLE IF NOT EXISTS score_snapshot(id INT PRIMARY KEY DEFAULT 1, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS score_map_courses(local_id TEXT PRIMARY KEY, group_id INT REFERENCES study_groups(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS score_map_students(local_id TEXT PRIMARY KEY, student_id INT UNIQUE REFERENCES users(id) ON DELETE CASCADE);`);
  const ph = process.env.ADMIN_PHONE, pw = process.env.ADMIN_PASSWORD;
  if (ph && pw && !(await q("SELECT 1 FROM users WHERE role='admin'")).length)
    await q("INSERT INTO users(role,full_name,phone,password_hash) VALUES('admin','Administrator',$1,$2)", [ph.replace(/\s/g, ''), bcrypt.hashSync(pw, 10)]);
}

// ---- Auth
app.post('/api/login', w(async (req, res) => {
  const { phone, password } = req.body;
  const [u] = await q('SELECT * FROM users WHERE phone=$1', [String(phone || '').replace(/\s/g, '')]);
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) return res.status(401).json({ error: "Telefon yoki parol noto'g'ri" });
  res.cookie('t', jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: '30d' }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 2592e6 });
  res.json({ role: u.role });
}));
app.get('/api/me', w(async (req, res) => {
  let t; try { t = jwt.verify(req.cookies.t, SECRET); } catch { return res.status(401).json({ error: 'Kirish talab qilinadi' }); }
  const [u] = await q('SELECT role, full_name, perms FROM users WHERE id=$1', [t.id]);
  if (!u) return res.status(401).json({ error: 'Kirish talab qilinadi' });
  res.json({ id: t.id, role: u.role, name: u.full_name, perms: effPerms(u) });
}));
app.post('/api/logout', (req, res) => { res.clearCookie('t'); res.json({ ok: 1 }); });

// ---- Admin
const ALL = ['groups', 'students', 'payments', 'attendance', 'announcements', 'referrals', 'reports', 'report_send', 'homework'];
// O'qituvchi hech qachon guruh/o'quvchi/to'lov/referral bo'limlariga ega bo'lmaydi (ruxsat berilgan bo'lsa ham)
const TD = ['groups', 'students', 'payments', 'referrals', 'reports'];
const effPerms = u => u.role === 'admin' ? ALL : (u.perms || '').split(',').filter(Boolean).filter(x => u.role !== 'teacher' || !TD.includes(x));
const NEED = [
  ['GET', /^\/stats$/, ['students', 'payments']],
  ['GET', /^\/(courses|groups)$/, ['groups', 'students', 'attendance', 'announcements']],
  [null, /^\/(courses|groups)/, ['groups']],
  ['PATCH', /^\/students\/\d+\/pay$/, ['payments']],
  ['GET', /^\/students$/, ['students', 'payments']],
  [null, /^\/students/, ['students']],
  [null, /^\/attendance/, ['attendance']],
  [null, /^\/announcements/, ['announcements']],
  [null, /^\/referrals/, ['referrals']],
  [null, /^\/reports/, ['reports', 'report_send']],
  [null, /^\/homework/, ['homework']]
];
const A = async (req, res, next) => {
  try {
    let t; try { t = jwt.verify(req.cookies.t, SECRET); } catch { return res.status(401).json({ error: 'Kirish talab qilinadi' }); }
    const [u] = await q('SELECT id, role, full_name, perms FROM users WHERE id=$1', [t.id]);
    if (!u || u.role === 'student') return res.status(401).json({ error: 'Kirish talab qilinadi' });
    const ps = effPerms(u);
    req.u = { id: u.id, role: u.role, name: u.full_name, perms: ps };
    if (u.role !== 'admin') {
      const p = req.path.replace('/api/admin', ''), r = NEED.find(n => (!n[0] || n[0] === req.method) && n[1].test(p));
      if (!r || !r[2].some(x => ps.includes(x))) return res.status(403).json({ error: "Ruxsat yo'q" });
    }
    next();
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server xatosi' }); }
};
const adminOnly = (req, res, next) => req.u.role === 'admin' ? next() : res.status(403).json({ error: "Ruxsat yo'q" });
const okGroup = async (u, gid) => u.role !== 'teacher' || (await q('SELECT 1 FROM study_groups WHERE id=$1 AND teacher_id=$2', [gid, u.id])).length > 0;
const canReport = async (u, gid) => u.role === 'admin' || (await q('SELECT 1 FROM study_groups WHERE id=$1 AND teacher_id=$2', [gid, u.id])).length > 0;
const cl = (p, role) => (Array.isArray(p) ? p : []).filter(x => ALL.includes(x) && !(role === 'teacher' && TD.includes(x))).join(',');

// Xodimlar (faqat admin)
app.get('/api/admin/staff', A, adminOnly, w(async (req, res) => res.json(await q("SELECT id, full_name, phone, role, perms FROM users WHERE role IN ('teacher','manager') ORDER BY role, full_name"))));
app.post('/api/admin/staff', A, adminOnly, w(async (req, res) => {
  const { full_name, phone, password, role, perms } = req.body;
  if (!full_name || !phone || !password || !['teacher', 'manager'].includes(role)) return res.status(400).json({ error: 'Ism, telefon, parol va rol kerak' });
  try { await q('INSERT INTO users(role,full_name,phone,password_hash,perms) VALUES($1,$2,$3,$4,$5)', [role, full_name, phone.replace(/\s/g, ''), bcrypt.hashSync(password, 10), cl(perms, role)]); res.json({ ok: 1 }); }
  catch (e) { if (e.code === '23505') return res.status(400).json({ error: 'Bu telefon raqam allaqachon bor' }); throw e; }
}));
app.patch('/api/admin/staff/:id', A, adminOnly, w(async (req, res) => {
  const [r0] = await q('SELECT role FROM users WHERE id=$1', [req.params.id]);
  await q("UPDATE users SET perms=$1 WHERE id=$2 AND role IN ('teacher','manager')", [cl(req.body.perms, r0 && r0.role), req.params.id]);
  if (req.body.password) await q("UPDATE users SET password_hash=$1 WHERE id=$2 AND role IN ('teacher','manager')", [bcrypt.hashSync(req.body.password, 10), req.params.id]);
  res.json({ ok: 1 });
}));
app.delete('/api/admin/staff/:id', A, adminOnly, w(async (req, res) => { await q("DELETE FROM users WHERE id=$1 AND role IN ('teacher','manager')", [req.params.id]); res.json({ ok: 1 }); }));

// Guruhlar: o'qituvchi faqat o'zinikini ko'radi; admin o'qituvchi biriktiradi
app.get('/api/admin/groups', A, w(async (req, res) => res.json(await q(`SELECT g.*, c.name cname, COALESCE(c.is_english,false) english, t.full_name tname FROM study_groups g JOIN courses c ON c.id=g.course_id
  LEFT JOIN users t ON t.id=g.teacher_id WHERE ($1::int IS NULL OR g.teacher_id=$1) ORDER BY c.name, g.name`, [req.u.role === 'teacher' ? req.u.id : null]))));
app.patch('/api/admin/groups/:id', A, adminOnly, w(async (req, res) => { await q('UPDATE study_groups SET teacher_id=$1 WHERE id=$2', [req.body.teacher_id || null, req.params.id]); res.json({ ok: 1 }); }));

// O'quvchini tahrirlash
app.patch('/api/admin/students/:id', A, w(async (req, res) => {
  const { full_name, phone, group_id, monthly_fee, password } = req.body;
  if (!full_name || !phone) return res.status(400).json({ error: 'Ism va telefon kerak' });
  try {
    await q("UPDATE users SET full_name=$1, phone=$2 WHERE id=$3 AND role='student'", [full_name, phone.replace(/\s/g, ''), req.params.id]);
    if (password) await q('UPDATE users SET password_hash=$1 WHERE id=$2', [bcrypt.hashSync(password, 10), req.params.id]);
    await q('UPDATE students SET group_id=$1, monthly_fee=$2 WHERE user_id=$3', [group_id || null, monthly_fee || 0, req.params.id]);
    res.json({ ok: 1 });
  } catch (e) { if (e.code === '23505') return res.status(400).json({ error: 'Bu telefon raqam band' }); throw e; }
}));

// Davomat: o'qituvchi faqat o'z guruhida
app.get('/api/admin/attendance', A, w(async (req, res) => {
  if (!(await okGroup(req.u, req.query.group_id))) return res.status(403).json({ error: "Bu guruh sizniki emas" });
  if (await lockedCourse(req.query.group_id)) return res.json(await groupLocal(req.query.group_id, req.query.date));
  res.json(await q(`SELECT u.id, u.full_name, a.status, COALESCE(a.score,0) score FROM students s JOIN users u ON u.id=s.user_id
    LEFT JOIN attendance a ON a.student_id=u.id AND a.day=$2 WHERE s.group_id=$1 ORDER BY u.full_name`, [req.query.group_id, req.query.date]));
}));
app.post('/api/admin/attendance', A, w(async (req, res) => {
  const { date, rows } = req.body;
  if (rows && rows.length) {
    const [g0] = await q('SELECT group_id FROM students WHERE user_id=$1', [rows[0].student_id]);
    if (g0 && await lockedCourse(g0.group_id)) return res.status(409).json({ error: "Bu guruh davomati skoring ilovasidan olinadi (asosiy manba). Davomatni noutbukdagi skoring ilovasida belgilang." });
  }
  for (const r of rows) {
    if (!r.status) continue;
    if (req.u.role === 'teacher' && !(await q('SELECT 1 FROM students s JOIN study_groups g ON g.id=s.group_id WHERE s.user_id=$1 AND g.teacher_id=$2', [r.student_id, req.u.id])).length) continue;
    await q(`INSERT INTO attendance(student_id,day,status,score) VALUES($1,$2,$3,$4) ON CONFLICT(student_id,day) DO UPDATE SET status=$3, score=$4`, [r.student_id, date, r.status, Math.max(0, parseInt(r.score) || 0)]);
  }
  res.json({ ok: 1 });
}));

// Referral + bonus
app.get('/api/admin/referrals', A, w(async (req, res) => res.json(await q(`SELECT u.id, u.full_name, u.promo_code,
  (SELECT count(*) FROM users r WHERE r.referred_by=u.id)::int cnt,
  COALESCE((SELECT json_agg(json_build_object('id', r.id, 'name', r.full_name, 'paid', r.bonus_paid)) FROM users r WHERE r.referred_by=u.id), '[]') friends
  FROM users u WHERE u.role='student' ORDER BY cnt DESC, u.full_name`))));
app.patch('/api/admin/referrals/:id/bonus', A, w(async (req, res) => { await q('UPDATE users SET bonus_paid = NOT bonus_paid WHERE id=$1 AND referred_by IS NOT NULL', [req.params.id]); res.json({ ok: 1 }); }));

// Dars hisobotlari: o'qituvchi yuboradi, admin va menejer ('reports' ruxsati) ko'radi
app.get('/api/admin/reports', A, w(async (req, res) => res.json(await withLocalCounts(await q(`SELECT r.group_id, r.id, to_char(r.day,'YYYY-MM-DD') AS day, r.topic, r.homework, r.note, r.seen, t.full_name teacher, g.name gname,
  (SELECT count(*) FROM attendance a JOIN students s ON s.user_id=a.student_id WHERE s.group_id=r.group_id AND a.day=r.day AND a.status='keldi')::int present,
  (SELECT count(*) FROM attendance a JOIN students s ON s.user_id=a.student_id WHERE s.group_id=r.group_id AND a.day=r.day AND a.status<>'keldi')::int absent
  FROM lesson_reports r JOIN users t ON t.id=r.teacher_id JOIN study_groups g ON g.id=r.group_id
  WHERE ($1::int IS NULL OR r.teacher_id=$1) ORDER BY r.created_at DESC LIMIT 50`, [req.u.perms.includes('reports') ? null : req.u.id])))));
app.post('/api/admin/reports', A, w(async (req, res) => {
  if (!req.u.perms.includes('report_send')) return res.status(403).json({ error: "Ruxsat yo'q" });
  const { group_id, day, topic, homework, note } = req.body;
  if (!group_id || !day || !topic) return res.status(400).json({ error: 'Guruh, sana va mavzu kerak' });
  if (!(await canReport(req.u, group_id))) return res.status(403).json({ error: 'Hisobotni faqat o\'zingizga biriktirilgan guruh uchun yuborish mumkin' });
  await q('INSERT INTO lesson_reports(teacher_id,group_id,day,topic,homework,note) VALUES($1,$2,$3,$4,$5,$6)', [req.u.id, group_id, day, topic, homework || '', note || '']);
  if (homework && homework.trim()) await q("INSERT INTO announcements(title,body,kind,group_id) VALUES($1,$2,'vazifa',$3)", ['Uyga vazifa: ' + topic, homework, group_id]);
  res.json({ ok: 1 });
}));
app.patch('/api/admin/reports/:id/seen', A, w(async (req, res) => {
  if (!req.u.perms.includes('reports')) return res.status(403).json({ error: "Ruxsat yo'q" });
  await q('UPDATE lesson_reports SET seen=true WHERE id=$1', [req.params.id]); res.json({ ok: 1 });
}));
app.get('/api/admin/stats', A, w(async (req, res) => {
  const [s] = await q(`SELECT (SELECT count(*) FROM students)::int students,
    (SELECT count(*) FROM students WHERE NOT paid OR next_payment<CURRENT_DATE)::int debtors,
    (SELECT count(*) FROM attendance WHERE day=CURRENT_DATE AND status='keldi')::int today,
    (SELECT count(*) FROM users WHERE referred_by IS NOT NULL)::int referrals`);
  s.today += await localToday();
  res.json(s);
}));
app.get('/api/admin/courses', A, w(async (req, res) => res.json(await q('SELECT * FROM courses ORDER BY name'))));
app.post('/api/admin/courses', A, w(async (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: 'Kurs nomi kerak' });
  await q('INSERT INTO courses(name,is_english) VALUES($1,$2)', [req.body.name, !!req.body.is_english]); res.json({ ok: 1 });
}));
app.delete('/api/admin/courses/:id', A, w(async (req, res) => { await q('DELETE FROM courses WHERE id=$1', [req.params.id]); res.json({ ok: 1 }); }));
app.get('/api/admin/groups', A, w(async (req, res) => res.json(await q('SELECT g.*, c.name cname FROM study_groups g JOIN courses c ON c.id=g.course_id ORDER BY c.name, g.name'))));
app.post('/api/admin/groups', A, w(async (req, res) => {
  const { course_id, name, schedule } = req.body;
  if (!course_id || !name) return res.status(400).json({ error: 'Kurs va guruh nomi kerak' });
  await q('INSERT INTO study_groups(course_id,name,schedule) VALUES($1,$2,$3)', [course_id, name, schedule || '']); res.json({ ok: 1 });
}));
app.delete('/api/admin/groups/:id', A, w(async (req, res) => { await q('DELETE FROM study_groups WHERE id=$1', [req.params.id]); res.json({ ok: 1 }); }));

app.get('/api/admin/students', A, w(async (req, res) => res.json(await q(`SELECT u.id, u.full_name, u.phone, u.promo_code, s.group_id, g.name gname, s.monthly_fee,
  (NOT s.paid OR s.next_payment<CURRENT_DATE) debt, to_char(s.next_payment,'YYYY-MM-DD') next_payment
  FROM users u JOIN students s ON s.user_id=u.id LEFT JOIN study_groups g ON g.id=s.group_id ORDER BY u.full_name`))));
app.post('/api/admin/students', A, w(async (req, res) => {
  const { full_name, phone, password, group_id, monthly_fee, promo } = req.body;
  if (!full_name || !phone || !password) return res.status(400).json({ error: 'Ism, telefon va parol kerak' });
  let ref = null;
  if (promo && promo.trim()) {
    const [r] = await q('SELECT id FROM users WHERE promo_code=$1', [promo.trim().toUpperCase()]);
    if (!r) return res.status(400).json({ error: 'Promo-kod topilmadi' });
    ref = r.id;
  }
  try {
    const [u] = await q("INSERT INTO users(role,full_name,phone,password_hash,promo_code,referred_by) VALUES('student',$1,$2,$3,$4,$5) RETURNING id",
      [full_name, phone.replace(/\s/g, ''), bcrypt.hashSync(password, 10), code(), ref]);
    await q('INSERT INTO students(user_id,group_id,monthly_fee) VALUES($1,$2,$3)', [u.id, group_id || null, monthly_fee || 0]);
    res.json({ ok: 1 });
  } catch (e) { if (e.code === '23505') return res.status(400).json({ error: 'Bu telefon raqam allaqachon bor' }); throw e; }
}));
app.patch('/api/admin/students/:id/pay', A, w(async (req, res) => {
  await q(`UPDATE students SET paid = NOT (paid AND next_payment>=CURRENT_DATE),
    next_payment = CASE WHEN paid AND next_payment>=CURRENT_DATE THEN next_payment ELSE GREATEST(next_payment,CURRENT_DATE)+30 END WHERE user_id=$1`, [req.params.id]);
  res.json({ ok: 1 });
}));
app.delete('/api/admin/students/:id', A, w(async (req, res) => { await q("DELETE FROM users WHERE id=$1 AND role='student'", [req.params.id]); res.json({ ok: 1 }); }));

app.get('/api/admin/attendance', A, w(async (req, res) => res.json(await q(`SELECT u.id, u.full_name, a.status, COALESCE(a.score,0) score
  FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN attendance a ON a.student_id=u.id AND a.day=$2
  WHERE s.group_id=$1 ORDER BY u.full_name`, [req.query.group_id, req.query.date]))));
app.post('/api/admin/attendance', A, w(async (req, res) => {
  const { date, rows } = req.body;
  for (const r of rows) if (r.status) await q(`INSERT INTO attendance(student_id,day,status,score) VALUES($1,$2,$3,$4)
    ON CONFLICT(student_id,day) DO UPDATE SET status=$3, score=$4`, [r.student_id, date, r.status, Math.max(0, parseInt(r.score) || 0)]);
  res.json({ ok: 1 });
}));

app.get('/api/admin/announcements', A, w(async (req, res) => res.json(await q(`SELECT a.id,a.title,a.body,a.kind,g.name gname FROM announcements a LEFT JOIN study_groups g ON g.id=a.group_id ORDER BY a.created_at DESC`))));
app.post('/api/admin/announcements', A, w(async (req, res) => {
  const { title, body, kind, group_id } = req.body;
  if (!title) return res.status(400).json({ error: 'Sarlavha kerak' });
  await q('INSERT INTO announcements(title,body,kind,group_id) VALUES($1,$2,$3,$4)', [title, body || '', kind || 'yangilik', group_id || null]); res.json({ ok: 1 });
}));
app.delete('/api/admin/announcements/:id', A, w(async (req, res) => { await q('DELETE FROM announcements WHERE id=$1', [req.params.id]); res.json({ ok: 1 }); }));
app.get('/api/admin/referrals', A, w(async (req, res) => res.json(await q(`SELECT u.id, u.full_name, u.promo_code,
  (SELECT count(*) FROM users r WHERE r.referred_by=u.id)::int cnt,
  (SELECT string_agg(r.full_name, ', ') FROM users r WHERE r.referred_by=u.id) friends
  FROM users u WHERE u.role='student' ORDER BY cnt DESC, u.full_name`))));

// ---- Student
const S = auth('student');
app.get('/api/student/home', S, w(async (req, res) => {
  const id = req.u.id;
  const [me] = await q(`SELECT u.full_name, u.promo_code, s.group_id, g.name gname, COALESCE(c.is_english,false) english, s.monthly_fee,
    (NOT s.paid OR s.next_payment<CURRENT_DATE) debt, to_char(s.next_payment,'YYYY-MM-DD') next_payment
    FROM users u JOIN students s ON s.user_id=u.id LEFT JOIN study_groups g ON g.id=s.group_id LEFT JOIN courses c ON c.id=g.course_id WHERE u.id=$1`, [id]);
  const att = await q("SELECT to_char(day,'YYYY-MM-DD') AS day, status, score FROM attendance WHERE student_id=$1 ORDER BY day DESC LIMIT 90", [id]);
  const [{ c }] = await q('SELECT count(*)::int c FROM users WHERE referred_by=$1', [id]);
  const news = await q("SELECT title, body, kind, to_char(created_at,'YYYY-MM-DD') d FROM announcements WHERE group_id IS NULL OR group_id=$1 ORDER BY created_at DESC LIMIT 30", [me.group_id]);
  const lo = await studentLocal(id);
  res.json({ me, att: lo ? lo.att : att, src: lo ? 'local' : 'crm', crit: lo ? lo.crit : null, friends: c, news });
}));
app.get('/api/student/leaderboard', S, w(async (req, res) => {
  const rows = await q(`SELECT u.id, u.full_name, COALESCE(SUM(a.score),0)::int score FROM students s JOIN users u ON u.id=s.user_id
    LEFT JOIN attendance a ON a.student_id=u.id WHERE s.group_id=(SELECT group_id FROM students WHERE user_id=$1)
    GROUP BY u.id ORDER BY score DESC, u.full_name LIMIT 20`, [req.u.id]);
  res.json(rows.map((r, i) => ({ rank: i + 1, full_name: r.full_name, score: r.score, is_me: r.id === req.u.id })));
}));

// ---- Modullar: lug'at testi (boshqaruv faqat adminda; natijalar o'quvchi qurilmasidan keladi)
app.post('/api/admin/vocab/import', A, adminOnly, w(async (req, res) => {
  const tasks = (req.body.tasks || []).filter(t => t && t.id && t.title && t.quiz && Array.isArray(t.quiz.questions));
  let i = 0;
  for (const t of tasks) {
    const qs = t.quiz.questions.filter(x => x && x.q && Array.isArray(x.options) && x.options.length > 1 && x.options[x.correct] !== undefined)
      .map(x => ({ q: String(x.q), options: x.options.map(String), correct: x.correct }));
    if (!qs.length) continue;
    const data = JSON.stringify({ questions: qs, timePerQ: +t.quiz.timePerQ || 5, nextDelay: +t.quiz.nextDelay || 2 });
    await q(`INSERT INTO vocab_levels(id,title,difficulty,sort,qcount,data) VALUES($1,$2,$3,$4,$5,$6::jsonb)
      ON CONFLICT(id) DO UPDATE SET title=$2, difficulty=$3, sort=$4, qcount=$5,
      ver = CASE WHEN vocab_levels.data = $6::jsonb THEN vocab_levels.ver ELSE vocab_levels.ver + 1 END, data=$6::jsonb`,
      [String(t.id), String(t.title), t.difficulty || '', i++, qs.length, data]);
  }
  if (!i) return res.status(400).json({ error: "Faylda lug'at darajalari topilmadi" });
  res.json({ ok: 1, count: i });
}));
app.get('/api/admin/vocab/levels', A, adminOnly, w(async (req, res) => res.json(await q('SELECT id, title, difficulty, qcount FROM vocab_levels ORDER BY sort, title'))));
app.get('/api/admin/vocab/group/:gid', A, adminOnly, w(async (req, res) => {
  const [m] = await q("SELECT is_open FROM group_modules WHERE group_id=$1 AND module='lugat'", [req.params.gid]);
  const l = await q('SELECT level_id FROM group_levels WHERE group_id=$1', [req.params.gid]);
  const students = await q('SELECT u.id, u.full_name FROM students s JOIN users u ON u.id=s.user_id WHERE s.group_id=$1 ORDER BY u.full_name', [req.params.gid]);
  res.json({ open: !!(m && m.is_open), level_ids: l.map(x => x.level_id), students });
}));
app.post('/api/admin/vocab/group/:gid', A, adminOnly, w(async (req, res) => {
  const g = req.params.gid, { open, level_ids } = req.body;
  await q("INSERT INTO group_modules(group_id,module,is_open) VALUES($1,'lugat',$2) ON CONFLICT(group_id,module) DO UPDATE SET is_open=$2", [g, !!open]);
  await q('DELETE FROM group_levels WHERE group_id=$1', [g]);
  if ((level_ids || []).length) await q('INSERT INTO group_levels(group_id,level_id) SELECT $1, id FROM vocab_levels WHERE id = ANY($2::text[])', [g, level_ids]);
  res.json({ ok: 1 });
}));
app.get('/api/admin/vocab/results', A, adminOnly, w(async (req, res) => res.json(await q(`SELECT u.full_name, l.title, r.points, to_char(r.taken_at,'YYYY-MM-DD HH24:MI') AS taken
  FROM vocab_results r JOIN users u ON u.id=r.student_id JOIN vocab_levels l ON l.id=r.level_id JOIN students s ON s.user_id=u.id
  WHERE ($1::int IS NULL OR s.group_id=$1) ORDER BY r.taken_at DESC LIMIT 100`, [req.query.group_id || null]))));

app.get('/api/admin/vocab/student/:id', A, adminOnly, w(async (req, res) => {
  const [c] = await q('SELECT custom FROM student_vocab WHERE student_id=$1', [req.params.id]), custom = !!(c && c.custom);
  const l = custom ? await q('SELECT level_id FROM student_levels WHERE student_id=$1', [req.params.id])
    : await q('SELECT gl.level_id FROM group_levels gl JOIN students s ON s.group_id=gl.group_id WHERE s.user_id=$1', [req.params.id]);
  res.json({ custom, level_ids: l.map(x => x.level_id) });
}));
app.post('/api/admin/vocab/student/:id', A, adminOnly, w(async (req, res) => {
  const id = req.params.id, { custom, level_ids } = req.body;
  await q('INSERT INTO student_vocab(student_id,custom) VALUES($1,$2) ON CONFLICT(student_id) DO UPDATE SET custom=$2', [id, !!custom]);
  await q('DELETE FROM student_levels WHERE student_id=$1', [id]);
  if ((level_ids || []).length) await q('INSERT INTO student_levels(student_id,level_id) SELECT $1, id FROM vocab_levels WHERE id = ANY($2::text[])', [id, level_ids]);
  res.json({ ok: 1 });
}));
// O'quvchiga ochiq darajalar: alohida ro'yxat bo'lsa shu, bo'lmasa guruh ro'yxati ($1 = guruh, $2 = o'quvchi)
const ALLOWED = `SELECT level_id FROM student_levels WHERE student_id=$2 AND EXISTS (SELECT 1 FROM student_vocab WHERE student_id=$2 AND custom)
  UNION ALL SELECT level_id FROM group_levels WHERE group_id=$1 AND NOT EXISTS (SELECT 1 FROM student_vocab WHERE student_id=$2 AND custom)`;
const myGroup = async id => ((await q('SELECT group_id FROM students WHERE user_id=$1', [id]))[0] || {}).group_id;
const vocabOpen = async g => !!g && (await q("SELECT 1 FROM group_modules WHERE group_id=$1 AND module='lugat' AND is_open", [g])).length > 0;
app.get('/api/student/vocab/manifest', S, w(async (req, res) => {
  const g = await myGroup(req.u.id);
  if (!(await vocabOpen(g))) return res.json({ open: false, levels: [] });
  const levels = await q(`SELECT l.id, l.title, l.difficulty, l.qcount, l.ver,
    (SELECT max(points) FROM vocab_results r WHERE r.student_id=$2 AND r.level_id=l.id) best
    FROM vocab_levels l WHERE l.id IN (${ALLOWED}) ORDER BY l.sort`, [g, req.u.id]);
  res.json({ open: true, levels });
}));
app.get('/api/student/vocab/level/:id', S, w(async (req, res) => {
  const g = await myGroup(req.u.id);
  const [l] = (await vocabOpen(g)) ? await q(`SELECT l.data FROM vocab_levels l WHERE l.id=$3 AND l.id IN (${ALLOWED})`, [g, req.u.id, req.params.id]) : [];
  if (!l) return res.status(403).json({ error: 'Bu daraja sizga ochilmagan' });
  res.set('Cache-Control', 'private, max-age=31536000, immutable'); res.json(l.data);
}));
app.post('/api/student/vocab/results', S, w(async (req, res) => {
  const g = await myGroup(req.u.id);
  if (!(await vocabOpen(g))) return res.status(403).json({ error: 'Modul yopiq' });
  let n = 0;
  for (const it of (req.body.items || []).slice(0, 50)) {
    const [l] = await q(`SELECT l.qcount FROM vocab_levels l WHERE l.id=$3 AND l.id IN (${ALLOWED})`, [g, req.u.id, it.level_id]);
    if (!l) continue;
    const total = l.qcount, correct = Math.min(Math.max(parseInt(it.correct) || 0, 0), total), d = new Date(it.taken_at);
    await q('INSERT INTO vocab_results(student_id,level_id,points,correct,total,seconds,taken_at) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [req.u.id, it.level_id, Math.round(100 * correct / total), correct, total, Math.max(0, parseInt(it.seconds) || 0), isNaN(d) ? new Date() : d]); n++;
  }
  res.json({ ok: 1, saved: n });
}));

// ---- Ingliz tili kursi: darslik uyga vazifasi (rasm) va o'qituvchi hisobot varag'i
const isEnglish = async gid => { const [g] = await q('SELECT g.id, g.name, g.schedule, COALESCE(c.is_english,false) english FROM study_groups g JOIN courses c ON c.id=g.course_id WHERE g.id=$1', [gid]); return g && g.english ? g : null; };
const attc = a => `CASE ${a}.status WHEN 'keldi' THEN '+' WHEN 'kelmadi' THEN '-' WHEN 'sababli' THEN '-' ELSE '' END`;
app.patch('/api/admin/courses/:id', A, adminOnly, w(async (req, res) => { await q('UPDATE courses SET is_english=$1 WHERE id=$2', [!!req.body.is_english, req.params.id]); res.json({ ok: 1 }); }));

app.get('/api/admin/reports/audit', A, w(async (req, res) => {
  const { group_id, week } = req.query;
  if (!group_id || !week) return res.status(400).json({ error: 'Guruh va sana kerak' });
  if (!(await okGroup(req.u, group_id))) return res.status(403).json({ error: 'Bu guruh sizniki emas' });
  const group = await isEnglish(group_id);
  if (!group) return res.status(400).json({ error: 'Bu guruh ingliz tili kursiga tegishli emas' });
  const [sheet] = await q(`SELECT a.id, a.teacher_id, t.full_name teacher, a.data, a.accepted_by, (SELECT full_name FROM users WHERE id=a.accepted_by) accepted_name,
    to_char(a.accepted_at,'YYYY-MM-DD HH24:MI') AS accepted_at FROM audit_sheets a JOIN users t ON t.id=a.teacher_id WHERE a.group_id=$1 AND a.week=$2`, [group_id, week]);
  const students = await q(`SELECT u.id, u.full_name, ${attc('a1')} sat, ${attc('a2')} sun FROM students s JOIN users u ON u.id=s.user_id
    LEFT JOIN attendance a1 ON a1.student_id=u.id AND a1.day=$2::date LEFT JOIN attendance a2 ON a2.student_id=u.id AND a2.day=$2::date+1
    WHERE s.group_id=$1 ORDER BY u.full_name`, [group_id, week]);
  if (await lockedCourse(group_id)) {
    const d2 = new Date(Date.parse(week) + 864e5).toISOString().slice(0, 10), a = await groupLocal(group_id, week), b = await groupLocal(group_id, d2);
    const mk = x => x.status === 'keldi' ? '+' : x.status === 'kelmadi' ? '-' : '';
    students.forEach(st => { st.sat = mk(a.find(x => x.id === st.id) || {}); st.sun = mk(b.find(x => x.id === st.id) || {}); });
  }
  res.json({ group, sheet: sheet || null, students });
}));
app.post('/api/admin/reports/audit', A, w(async (req, res) => {
  if (!req.u.perms.includes('report_send')) return res.status(403).json({ error: "Ruxsat yo'q" });
  const { group_id, week, data } = req.body;
  if (!group_id || !week || !data) return res.status(400).json({ error: "Ma'lumot to'liq emas" });
  if (!(await canReport(req.u, group_id))) return res.status(403).json({ error: 'Hisobotni faqat o\'zingizga biriktirilgan guruh uchun yuborish mumkin' });
  if (!(await isEnglish(group_id))) return res.status(400).json({ error: 'Bu guruh ingliz tili kursiga tegishli emas' });
  const [ex] = await q('SELECT teacher_id FROM audit_sheets WHERE group_id=$1 AND week=$2', [group_id, week]);
  if (ex && ex.teacher_id !== req.u.id && req.u.role !== 'admin') return res.status(403).json({ error: "Bu varaq boshqa o'qituvchiniki" });
  await q(`INSERT INTO audit_sheets(group_id,week,teacher_id,data) VALUES($1,$2,$3,$4::jsonb)
    ON CONFLICT(group_id,week) DO UPDATE SET data=$4::jsonb, updated_at=now(), accepted_by=NULL, accepted_at=NULL`, [group_id, week, req.u.id, JSON.stringify(data)]);
  res.json({ ok: 1 });
}));
app.get('/api/admin/reports/audit/list', A, w(async (req, res) => res.json(await q(`SELECT a.id, a.group_id, to_char(a.week,'YYYY-MM-DD') AS week, g.name gname, t.full_name teacher, a.accepted_by IS NOT NULL accepted
  FROM audit_sheets a JOIN study_groups g ON g.id=a.group_id JOIN users t ON t.id=a.teacher_id WHERE ($1::int IS NULL OR a.teacher_id=$1)
  ORDER BY a.week DESC, a.updated_at DESC LIMIT 50`, [req.u.perms.includes('reports') ? null : req.u.id]))));
app.patch('/api/admin/reports/audit/:id/accept', A, w(async (req, res) => {
  if (!req.u.perms.includes('reports')) return res.status(403).json({ error: "Ruxsat yo'q" });
  await q('UPDATE audit_sheets SET accepted_by=$1, accepted_at=now() WHERE id=$2', [req.u.id, req.params.id]); res.json({ ok: 1 });
}));

app.get('/api/admin/homework', A, w(async (req, res) => {
  const { group_id, unit, status } = req.query;
  if (group_id && !(await okGroup(req.u, group_id))) return res.status(403).json({ error: 'Bu guruh sizniki emas' });
  res.json(await q(`SELECT h.id, u.full_name, h.unit, h.task, h.status, h.comment, to_char(h.submitted_at,'YYYY-MM-DD HH24:MI') AS at, (h.img IS NOT NULL) has_img
    FROM homework h JOIN users u ON u.id=h.student_id JOIN students s ON s.user_id=u.id JOIN study_groups g ON g.id=s.group_id
    WHERE ($1::int IS NULL OR s.group_id=$1) AND ($2::int IS NULL OR h.unit=$2) AND ($3::text IS NULL OR h.status=$3) AND ($4::int IS NULL OR g.teacher_id=$4)
    ORDER BY (h.status='submitted') DESC, h.submitted_at DESC LIMIT 100`, [group_id || null, unit || null, status || null, req.u.role === 'teacher' ? req.u.id : null]));
}));
app.get('/api/admin/homework/:id/img', A, w(async (req, res) => {
  const [h] = await q('SELECT h.img FROM homework h JOIN students s ON s.user_id=h.student_id JOIN study_groups g ON g.id=s.group_id WHERE h.id=$1 AND ($2::int IS NULL OR g.teacher_id=$2)', [req.params.id, req.u.role === 'teacher' ? req.u.id : null]);
  if (!h || !h.img) return res.status(404).json({ error: "Rasm topilmadi yoki muddati o'tgan" });
  res.set('Content-Type', 'image/jpeg'); res.set('Cache-Control', 'private, max-age=3600'); res.send(h.img);
}));
app.patch('/api/admin/homework/:id', A, w(async (req, res) => {
  const { status, comment } = req.body;
  if (!['accepted', 'redo'].includes(status)) return res.status(400).json({ error: 'Holat noto\'g\'ri' });
  await q(`UPDATE homework SET status=$1, comment=$2, reviewed_by=$3 FROM students s JOIN study_groups g ON g.id=s.group_id
    WHERE homework.id=$4 AND s.user_id=homework.student_id AND ($5::int IS NULL OR g.teacher_id=$5)`, [status, String(comment || '').slice(0, 300), req.u.id, req.params.id, req.u.role === 'teacher' ? req.u.id : null]);
  res.json({ ok: 1 });
}));

app.get('/api/student/homework', S, w(async (req, res) => res.json(await q("SELECT unit, task, status, comment, to_char(submitted_at,'YYYY-MM-DD HH24:MI') AS at FROM homework WHERE student_id=$1", [req.u.id]))));
app.post('/api/student/homework/:unit/:task', S, express.raw({ type: 'image/jpeg', limit: '1mb' }), w(async (req, res) => {
  const unit = parseInt(req.params.unit), task = req.params.task;
  if (!(unit >= 1 && unit <= 10) || !/^[ABCD]$/.test(task)) return res.status(400).json({ error: 'Topshiriq noto\'g\'ri' });
  const [g] = await q('SELECT s.group_id FROM students s WHERE s.user_id=$1', [req.u.id]);
  if (!g || !(await isEnglish(g.group_id))) return res.status(403).json({ error: 'Bu bo\'lim ingliz tili guruhlari uchun' });
  if (!Buffer.isBuffer(req.body) || req.body.length < 1000) return res.status(400).json({ error: 'Rasm kelmadi' });
  await q(`INSERT INTO homework(student_id,unit,task,img,status,comment,submitted_at) VALUES($1,$2,$3,$4,'submitted','',now())
    ON CONFLICT(student_id,unit,task) DO UPDATE SET img=$4, status='submitted', comment='', submitted_at=now(), reviewed_by=NULL`, [req.u.id, unit, task, req.body]);
  res.json({ ok: 1 });
}));
// Joy tejash: 60 kundan eski vazifa rasmlari o'chiriladi (holat va izoh qoladi)
const purge = () => q("UPDATE homework SET img=NULL WHERE img IS NOT NULL AND submitted_at < now() - interval '60 days'").catch(() => { });
setInterval(purge, 6 * 36e5); setTimeout(purge, 30000);

// ---- Rasmiy skoring tizimi (noutbukdagi miradel-scoring ilovasi bilan sinxron)
// SKORING-BOSHI
let SNAP = null; const SCACHE = new Map();
async function loadSnap() { const [r] = await q('SELECT data, updated_at FROM score_snapshot WHERE id=1'); SNAP = r ? { db: r.data, updated: r.updated_at } : null; SCACHE.clear(); }
const sNum = v => (v === '' || v == null || isNaN(v)) ? null : Math.max(0, Math.min(100, +v));
const sMean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const dayScore = r => sMean([r.kelish, r.topshiriq, r.uyga, ...(r.extras || []).map(e => e.score)].map(sNum).filter(x => x != null));
const sPrev = ym => { let [y, m] = ym.split('-').map(Number); m--; if (!m) { m = 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };
const monthEnt = (db, sid, ym) => Object.entries((db.records || {})[sid] || {}).filter(([d]) => d.startsWith(ym)).sort((a, b) => a[0].localeCompare(b[0]))
  .map(([d, r]) => ({ d, r, s: dayScore(r) })).filter(e => e.s != null);
function statsOf(db, s, ym) {
  const ents = monthEnt(db, s.id, ym), l = ((db.tasks || {})[s.id] || []).filter(t => String(t.given).startsWith(ym));
  const tasks = { given: l.length, done: l.filter(t => t.status === 'done').length, missed: l.filter(t => t.status === 'missed').length };
  if (!ents.length) return { id: s.id, name: s.name, n: 0, avg: null, att: null, prev: null, tasks };
  const pe = monthEnt(db, s.id, sPrev(ym));
  return { id: s.id, name: s.name, n: ents.length, avg: sMean(ents.map(e => e.s)), att: sMean(ents.map(e => sNum(e.r.kelish)).filter(v => v != null)), prev: pe.length ? sMean(pe.map(e => e.s)) : null, tasks, ents };
}
function rankMonth(ym) {
  if (SCACHE.has(ym)) return SCACHE.get(ym);
  const db = SNAP.db, rows = [];
  (db.courses || []).forEach(c => (c.students || []).forEach(s => rows.push({ ...statsOf(db, s, ym), cid: c.id, cname: c.name })));
  const ranked = rows.filter(r => r.n).sort((a, b) => b.avg - a.avg || b.n - a.n || a.name.localeCompare(b.name, 'uz'));
  const give = (list, k) => list.forEach((r, i) => r[k] = i && list[i - 1].avg === r.avg ? list[i - 1][k] : i + 1);
  give(ranked, 'rc'); [...new Set(ranked.map(r => r.cid))].forEach(cid => give(ranked.filter(r => r.cid === cid), 'rg'));
  const R = { rows, ranked }; SCACHE.set(ym, R); return R;
}
// SKORING-OXIRI
// ---- Davomat va ballar: skoring ilovasi (noutbuk) — ASOSIY MANBA
// Kunlik umumiy ball ko'rsatilmaydi: o'quvchi har bir mezon bo'yicha foizni alohida ko'radi (kelish, topshiriq, uyga, qo'shimcha mashqlar).
const recView = r => ({ kelish: sNum(r.kelish), topshiriq: sNum(r.topshiriq), uyga: sNum(r.uyga), extras: (r.extras || []).map(e => ({ name: e.name, score: sNum(e.score) })).filter(e => e.score != null) });
const critOf = recs => {
  const m = k => { const a = sMean(recs.map(r => sNum(r[k])).filter(x => x != null)); return a == null ? null : Math.round(a); }, ex = {};
  recs.forEach(r => (r.extras || []).forEach(e => { const v = sNum(e.score); if (v != null) (ex[e.name] = ex[e.name] || []).push(v); }));
  return { kelish: m('kelish'), topshiriq: m('topshiriq'), uyga: m('uyga'), extras: Object.entries(ex).map(([name, v]) => ({ name, avg: Math.round(sMean(v)) })) };
};
// Skoring guruhi CRM guruhiga bog'langan bo'lsa, shu guruhning davomati faqat skoring ma'lumotidan olinadi.
const lockedCourse = async gid => { if (!SNAP || !gid) return null; const [r] = await q('SELECT local_id FROM score_map_courses WHERE group_id=$1', [gid]); return r ? r.local_id : null; };
const localRec = (sid, day) => ((SNAP.db.records || {})[sid] || {})[day] || null;
const recStatus = r => { const k = r ? sNum(r.kelish) : null; return k == null ? null : k > 0 ? 'keldi' : 'kelmadi'; };
async function groupLocal(gid, day) {
  const rows = await q('SELECT u.id, u.full_name, m.local_id FROM students s JOIN users u ON u.id=s.user_id LEFT JOIN score_map_students m ON m.student_id=u.id WHERE s.group_id=$1 ORDER BY u.full_name', [gid]);
  return rows.map(u => {
    const r = u.local_id ? localRec(u.local_id, day) : null, k = r ? sNum(r.kelish) : null;
    return { id: u.id, full_name: u.full_name, status: recStatus(r), late: k != null && k > 0 && k < 100, ...(r ? recView(r) : { kelish: null, topshiriq: null, uyga: null, extras: [] }), src: 'local', updated: SNAP.updated };
  });
}
async function studentLocal(uid) {
  if (!SNAP) return null;
  const [m] = await q('SELECT local_id FROM score_map_students WHERE student_id=$1', [uid]);
  if (!m) return null;
  const recs = Object.entries((SNAP.db.records || {})[m.local_id] || {}).sort((a, b) => b[0].localeCompare(a[0])).filter(([, r]) => recStatus(r)).slice(0, 90);
  const att = recs.map(([d, r]) => { const k = sNum(r.kelish); return { day: d, status: recStatus(r), late: k > 0 && k < 100, ...recView(r) }; });
  return { att, crit: critOf(recs.map(([, r]) => r)) };
}
async function localToday() {
  if (!SNAP) return 0;
  const day = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10), m = await q('SELECT local_id FROM score_map_students');
  return m.filter(x => recStatus(localRec(x.local_id, day)) === 'keldi').length;
}
async function withLocalCounts(rows) {
  if (!SNAP) return rows;
  for (const r of rows) if (await lockedCourse(r.group_id)) { const g = await groupLocal(r.group_id, r.day); r.present = g.filter(x => x.status === 'keldi').length; r.absent = g.filter(x => x.status === 'kelmadi').length; r.local = true; }
  return rows;
}

const syncGate = (req, res) => {
  const k = String(process.env.SYNC_KEY || '').trim();
  if (!k) { res.status(503).json({ error: "Serverda SYNC_KEY o'rnatilmagan (Railway > Variables)" }); return false; }
  if (k.length < 16) { res.status(503).json({ error: "Serverdagi SYNC_KEY juda qisqa: kamida 16 belgi bo'lishi kerak (Railway > Variables)" }); return false; }
  const h = String(req.headers['x-sync-key'] || '').trim();
  if (h.length !== k.length || !require('crypto').timingSafeEqual(Buffer.from(h), Buffer.from(k))) { res.status(401).json({ error: "Kalit noto'g'ri: skoring ilovasidagi kalit Railway dagi SYNC_KEY bilan bir xil bo'lishi kerak" }); return false; }
  return true;
};
app.get('/api/scoring/ping', (req, res) => { if (syncGate(req, res)) res.json({ ok: 1, updated: SNAP && SNAP.updated }); });
app.post('/api/scoring/sync', w(async (req, res) => {
  if (!syncGate(req, res)) return;
  const d = req.body;
  if (!d || !Array.isArray(d.courses) || !d.records || typeof d.records !== 'object') return res.status(400).json({ error: "Ma'lumot tuzilmasi noto'g'ri" });
  const n = d.courses.reduce((x, c) => x + ((c.students || []).length), 0);
  if (!n) return res.status(400).json({ error: "Bo'sh ma'lumot yuborildi (o'quvchi yo'q)" });
  await q(`INSERT INTO score_snapshot(id,data,updated_at) VALUES(1,$1::jsonb,now()) ON CONFLICT(id) DO UPDATE SET data=$1::jsonb, updated_at=now()`,
    [JSON.stringify({ courses: d.courses, records: d.records, tasks: d.tasks || {} })]);
  await loadSnap(); res.json({ ok: 1, courses: d.courses.length, students: n });
}));

app.get('/api/admin/scoring', A, adminOnly, w(async (req, res) => {
  const cm = await q('SELECT local_id, group_id FROM score_map_courses'), sm = await q('SELECT local_id, student_id FROM score_map_students');
  const groups = await q('SELECT g.id, g.name, c.name cname FROM study_groups g JOIN courses c ON c.id=g.course_id ORDER BY c.name, g.name');
  const crm = await q('SELECT u.id, u.full_name, s.group_id FROM students s JOIN users u ON u.id=s.user_id ORDER BY u.full_name');
  const db = SNAP && SNAP.db, cs = db ? (db.courses || []) : [];
  res.json({ rank: db ? rankMonth(new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 7)).ranked.slice(0, 10).map(r => ({ rank: r.rc, name: r.name, cname: r.cname, avg: Math.round(r.avg) })) : [], snap: db ? { updated: SNAP.updated, courses: cs.length, students: cs.reduce((x, c) => x + (c.students || []).length, 0), days: Object.values(db.records || {}).reduce((x, r) => x + Object.keys(r).length, 0) } : null,
    courses: cs.map(c => ({ id: c.id, name: c.name, students: (c.students || []).map(s => ({ id: s.id, name: s.name })) })), groups, crm,
    cmap: Object.fromEntries(cm.map(x => [x.local_id, x.group_id])), smap: Object.fromEntries(sm.map(x => [x.local_id, x.student_id])) });
}));
app.post('/api/admin/scoring/map', A, adminOnly, w(async (req, res) => {
  const { courses = {}, students = {} } = req.body, used = new Set();
  await q('DELETE FROM score_map_courses'); await q('DELETE FROM score_map_students');
  for (const [l, g] of Object.entries(courses)) if (parseInt(g)) await q('INSERT INTO score_map_courses(local_id,group_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [l, parseInt(g)]);
  for (const [l, u] of Object.entries(students)) { const id = parseInt(u); if (id && !used.has(id)) { used.add(id); await q('INSERT INTO score_map_students(local_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [l, id]); } }
  res.json({ ok: 1 });
}));
app.get('/api/student/scoring', S, w(async (req, res) => {
  const [m] = await q('SELECT local_id FROM score_map_students WHERE student_id=$1', [req.u.id]);
  if (!m || !SNAP) return res.json({ mapped: false });
  const ym = /^\d{4}-\d\d$/.test(req.query.month || '') ? req.query.month : new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 7);
  const R = rankMonth(ym), me = R.rows.find(r => r.id === m.local_id);
  if (!me) return res.json({ mapped: false });
  const months = [...new Set(Object.keys((SNAP.db.records || {})[m.local_id] || {}).map(d => d.slice(0, 7)).concat(ym))].sort();
  const lst = (arr, k) => { const l = arr.map(r => ({ rank: r[k], name: r.name, avg: Math.round(r.avg), me: r.id === me.id })), t = l.slice(0, 10), mi = l.find(x => x.me); if (mi && !t.includes(mi)) t.push(mi); return { list: t, size: l.length }; };
  const grp = lst(R.ranked.filter(r => r.cid === me.cid), 'rg'), cen = lst(R.ranked, 'rc');
  res.json({ mapped: true, month: ym, months, updated: SNAP.updated, cname: me.cname,
    me: { n: me.n, avg: me.avg == null ? null : Math.round(me.avg), att: me.att == null ? null : Math.round(me.att), prev: me.prev == null ? null : Math.round(me.prev), tasks: me.tasks, rg: me.rg || null, rc: me.rc || null },
    days: (me.ents || []).map(e => ({ d: e.d, ...recView(e.r) })), crit: critOf((me.ents || []).map(e => e.r)), top: { group: grp, center: cen } });
}));

if (!process.env.JWT_SECRET) console.warn('DIQQAT: JWT_SECRET o\'rnatilmagan. Railway > Variables ga uzun tasodifiy qiymat qo\'ying.');
const PORT = process.env.PORT || 3000;
init().then(() => loadSnap()).then(() => app.listen(PORT, () => console.log('Miradel ishga tushdi:', PORT))).catch(e => { console.error(e); process.exit(1); });
