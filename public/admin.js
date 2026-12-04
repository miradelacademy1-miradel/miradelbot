const PL = { groups: 'Guruh va kurslar', students: "O'quvchilar", payments: "To'lovlar", attendance: 'Davomat', announcements: "E'lonlar", referrals: 'Referral', reports: "Hisobotlarni ko'rish", report_send: 'Hisobot yuborish', homework: 'Uyga vazifani tekshirish' };
const DEF = { teacher: ['attendance', 'report_send', 'homework'], manager: ['groups', 'students', 'payments', 'announcements', 'referrals', 'reports'] };
let ME, tab = 'home', C = [], G = [], ST = [], SL = [], editId = null;
const can = (...p) => p.some(x => ME.perms.includes(x));
const T = {
  home: ['home', 'Bosh', () => 1], grp: ['book', 'Guruh', () => can('groups')], stu: ['grad', 'Talaba', () => can('students', 'payments')],
  att: ['check', 'Davomat', () => can('attendance')], rep: ['doc', 'Hisobot', () => can('reports', 'report_send')], ann: ['bell', "E'lon", () => can('announcements')],
  ref: ['gift', 'Referral', () => can('referrals')], staff: ['user', 'Xodim', () => ME.role === 'admin'], mod: ['grid', 'Modul', () => ME.role === 'admin'], hw: ['camera', 'Vazifa', () => can('homework')], sk: ['trophy', 'Skoring', () => ME.role === 'admin']
};
const opt = (a, l = 'name') => a.map(x => `<option value="${x.id}">${e(x[l])}</option>`).join('');
const myG = () => ME.role === 'admin' ? G : G.filter(g => g.teacher_id === ME.id);
const gopt = (a = G) => a.map(g => `<option value="${g.id}">${e(g.cname)} — ${e(g.name)}</option>`).join('');
const v = id => $('#' + id).value, today = () => new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
const hdr = t => `<div class=row><h1>${t}</h1><div class=tools>${refreshBtn()}${themeBtn()}<button class=ibtn onclick=out() aria-label="Chiqish">${ic('out')}</button></div></div>`;
async function add(u, b) { try { await api(u, 'POST', b); toast('Saqlandi'); go(tab); } catch (x) { toast(x.message); } }
async function del(u) { if (confirm("O'chirilsinmi?")) { try { await api(u, 'DELETE'); go(tab); } catch (x) { toast(x.message); } } }
async function pay(id) { await api(`admin/students/${id}/pay`, 'PATCH'); go(tab); }
async function bonus(id) { await api(`admin/referrals/${id}/bonus`, 'PATCH'); go(tab); }
async function seen(id) { await api(`admin/reports/${id}/seen`, 'PATCH'); go(tab); }
async function setT(id, t) { try { await api('admin/groups/' + id, 'PATCH', { teacher_id: t }); toast('Saqlandi'); } catch (x) { toast(x.message); } }
const checked = c => [...document.querySelectorAll(c + ':checked')].map(x => x.value);
const TD = ['groups', 'students', 'payments', 'referrals', 'reports'];
const chk = (c, sel, role) => Object.entries(PL).filter(([k]) => role !== 'teacher' || !TD.includes(k)).map(([k, l]) => `<label class=chk><input type=checkbox class="${c}" value="${k}" ${sel.includes(k) ? 'checked' : ''}> ${l}</label>`).join('');
function defp(r) { $('#npl').innerHTML = chk('np', DEF[r], r); }
function addStaff() { add('admin/staff', { full_name: v('fn'), phone: v('fp'), password: v('fw'), role: v('fr'), perms: checked('.np') }); }
async function saveStaff(id) {
  try { await api('admin/staff/' + id, 'PATCH', { perms: checked('.p' + id), password: document.querySelector(`[data-id="${id}"] .npw`).value }); toast('Saqlandi'); go(tab); } catch (x) { toast(x.message); }
}
async function saveStu() {
  const b = { full_name: v('sn'), phone: v('sp'), password: v('sw'), group_id: v('sg'), monthly_fee: v('sf'), promo: v('sc') };
  try { if (editId) await api('admin/students/' + editId, 'PATCH', b); else await api('admin/students', 'POST', b); editId = null; toast('Saqlandi'); go(tab); } catch (x) { toast(x.message); }
}
function editStu(id) {
  const s = SL.find(x => x.id === id); editId = id;
  $('#sn').value = s.full_name; $('#sp').value = s.phone; $('#sw').value = ''; $('#sw').placeholder = 'Yangi parol (ixtiyoriy)';
  $('#sg').value = s.group_id || ''; $('#sf').value = s.monthly_fee; $('#sc').style.display = 'none'; $('#sb').textContent = "O'zgarishni saqlash"; scrollTo({ top: 0, behavior: 'smooth' });
}
const R = {
  home: async () => {
    const s = can('students', 'payments') ? await api('admin/stats') : null;
    return hdr(e(ME.name.split(' ')[0])) + (s ? `<div class=grid>
<div class="card c-teal"><div class=muted style="color:#fff">O'quvchilar</div><div class=big style="font-size:46px">${s.students}</div></div>
<div class="card c-coral"><div class=muted style="color:#fff">Qarzdorlar</div><div class=big style="font-size:46px">${s.debtors}</div></div>
<div class="card c-mus"><div class=muted>Bugun keldi</div><div class=big style="font-size:46px">${s.today}</div></div>
<div class="card c-lil"><div class=muted style="color:#fff">Taklif qilinganlar</div><div class=big style="font-size:46px">${s.referrals}</div></div></div>`
      : `<div class="card c-teal"><h2>Xush kelibsiz</h2><p>Pastdagi menyudan kerakli bo'limni tanlang.</p></div>`);
  },
  grp: () => `<h1>Kurs va guruhlar</h1><p class=muted style="margin-bottom:10px">Ingliz tili rejimi yoqilgan kursning guruhlarida o'quvchida «Darslik» (uyga vazifa rasmi), o'qituvchida hisobot varag'i ishlaydi.</p><div class=card><input id=cn placeholder="Kurs nomi (Ingliz tili, IT...)"><label class=chk style="margin-bottom:8px"><input type=checkbox id=ce> Ingliz tili rejimi (darslik uyga vazifasi + hisobot varag'i)</label><button class=btn onclick="add('admin/courses',{name:v('cn'),is_english:$('#ce').checked})">Kurs qo'shish</button></div>
${C.map(c => `<div class="card row c-lil"><b>${e(c.name)}</b><button class="pill ${c.is_english ? 'ok' : 'sb'}" onclick="engT(${c.id},${!c.is_english})">${c.is_english ? 'Ingliz tili rejimi: yoqilgan' : 'Ingliz tili rejimini yoqish'}</button><button class=x onclick="del('admin/courses/${c.id}')" aria-label="O'chirish">${ic('x')}</button></div>`).join('')}
<div class=card><select id=gc>${opt(C)}</select><input id=gn placeholder="Guruh nomi"><input id=gs placeholder="Jadval (Du-Chor-Ju 18:00)"><button class=btn onclick="add('admin/groups',{course_id:v('gc'),name:v('gn'),schedule:v('gs')})">Guruh qo'shish</button></div>
${G.map(g => `<div class=card><div class=row><div><b>${e(g.name)}</b><div class=muted>${e(g.cname)} · ${e(g.schedule)}${g.english ? ' · Ingliz tili rejimi' : ''}</div></div><button class=x onclick="del('admin/groups/${g.id}')" aria-label="O'chirish">${ic('x')}</button></div>
${ME.role === 'admin' ? `<select style="margin:10px 0 0" onchange="setT(${g.id},this.value)"><option value="">O'qituvchi biriktirilmagan</option>${ST.map(t => `<option value="${t.id}" ${t.id === g.teacher_id ? 'selected' : ''}>${e(t.full_name)}${t.role === 'manager' ? ' (menejer)' : ''}</option>`).join('')}</select>` : `<div class=muted>${e(g.tname || '')}</div>`}</div>`).join('')}`,
  stu: async () => {
    const S = SL = await api('admin/students'), cs = can('students');
    return `<h1>O'quvchilar</h1>` + (cs ? `<div class=card><input id=sn placeholder="Ism familiya"><input id=sp type=tel placeholder="Telefon (+998...)"><input id=sw placeholder="Parol"><select id=sg><option value="">Guruhsiz</option>${gopt()}</select><input id=sf type=number placeholder="Oylik to'lov (so'm)"><input id=sc placeholder="Do'st promo-kodi (ixtiyoriy)">
<button class=btn id=sb onclick=saveStu()>O'quvchi qo'shish</button></div>` : '') + S.map(s => `<div class=card><div class=row><div><b>${e(s.full_name)}</b><div class=muted>${e(s.phone)} · ${e(s.gname || 'Guruhsiz')}</div></div>
${cs ? `<div class=tools><button class=x onclick="editStu(${s.id})" aria-label="Tahrirlash">${ic('edit')}</button><button class=x onclick="del('admin/students/${s.id}')" aria-label="O'chirish">${ic('x')}</button></div>` : ''}</div>
<div class=row style="margin-top:10px">${can('payments') ? `<button class="pill ${s.debt ? 'bad' : 'ok'}" onclick="pay(${s.id})">${s.debt ? 'Qarzdor' : "To'langan"}</button>` : `<span class="pill ${s.debt ? 'bad' : 'ok'}">${s.debt ? 'Qarzdor' : "To'langan"}</span>`}<span class=muted>Keyingi: ${s.next_payment} · kod: ${s.promo_code}</span></div></div>`).join('');
  },
  att: () => `<h1>Davomat</h1><div class=card><select id=ag>${gopt()}</select><input id=ad type=date value="${today()}"><button class=btn onclick=loadAtt()>Ko'rsatish</button></div><div id=al></div>`,
  rep: async () => {
    const L = await api('admin/reports'), send = can('report_send'), view = can('reports');
    return `<h1>Dars hisobotlari</h1>` + (send ? `<div class=card><select id=rg>${gopt(myG())}</select><input id=rd type=date value="${today()}"><input id=rt placeholder="Dars mavzusi"><textarea id=rh rows=2 placeholder="Uyga vazifa (ixtiyoriy, o'quvchilarga ham chiqadi)"></textarea><textarea id=rn rows=2 placeholder="Izoh (ixtiyoriy)"></textarea>
<p class=muted style="margin-bottom:8px">Davomatni avval belgilang, kelgan va kelmaganlar soni avtomatik chiqadi.</p><button class=btn onclick="add('admin/reports',{group_id:v('rg'),day:v('rd'),topic:v('rt'),homework:v('rh'),note:v('rn')})">Hisobotni yuborish</button></div>` : '')
      + (L.map(r => `<div class="card ${view && !r.seen ? 'c-mus' : ''}"><div class=row><b>${e(r.gname)}</b><span class=muted style="color:inherit">${r.day}</span></div><h2>${e(r.topic)}</h2><div class=muted style="color:inherit">${e(r.teacher)} · Keldi: ${r.present} · Kelmadi: ${r.absent}</div>
${r.homework ? `<p>Vazifa: ${e(r.homework)}</p>` : ''}${r.note ? `<p>${e(r.note)}</p>` : ''}${view && !r.seen ? `<button class="pill ok" style="margin-top:8px" onclick="seen(${r.id})">${ic('check')} Ko'rildi</button>` : ''}</div>`).join('') || `<p class=muted>Hisobot yo'q.</p>`);
  },
  ann: async () => {
    const A = await api('admin/announcements');
    return `<h1>E'lonlar</h1><div class=card><input id=at placeholder="Sarlavha"><textarea id=ab rows=3 placeholder="Matn"></textarea><select id=ak><option value=yangilik>Yangilik</option><option value=vazifa>Uyga vazifa</option></select><select id=ag2><option value="">Hamma guruhlar</option>${gopt()}</select>
<button class=btn onclick="add('admin/announcements',{title:v('at'),body:v('ab'),kind:v('ak'),group_id:v('ag2')})">Joylash</button></div>
${A.map(a => `<div class="card row"><div><span class="pill ok">${a.kind === 'vazifa' ? 'Uyga vazifa' : 'Yangilik'}</span> <span class=muted>${e(a.gname || 'Hamma')}</span><h2>${e(a.title)}</h2><p>${e(a.body)}</p></div><button class=x onclick="del('admin/announcements/${a.id}')" aria-label="O'chirish">${ic('x')}</button></div>`).join('')}`;
  },
  ref: async () => {
    const r = await api('admin/referrals');
    return `<h1>Referral</h1>` + r.map((x, i) => `<div class="card ${i == 0 && x.cnt ? 'c-mus' : ''}"><div class=row><b>${e(x.full_name)}</b><span class=pill style="background:#1e1e1e;color:#fff">${x.promo_code}</span></div><div class=muted style="color:inherit">Olib kelgan: <b>${x.cnt}</b></div>
${x.friends.map(f => `<div class=row style="margin-top:8px"><span>${e(f.name)}</span><button class="pill ${f.paid ? 'ok' : 'sb'}" onclick="bonus(${f.id})">${f.paid ? 'Bonus berildi' : 'Bonus berish'}</button></div>`).join('')}</div>`).join('');
  },
  staff: () => `<h1>Xodimlar</h1><div class=card><input id=fn placeholder="Ism familiya"><input id=fp type=tel placeholder="Telefon (+998...)"><input id=fw placeholder="Parol"><select id=fr onchange="defp(this.value)"><option value=teacher>O'qituvchi</option><option value=manager>Menejer</option></select>
<div id=npl style="margin-bottom:8px">${chk('np', DEF.teacher, 'teacher')}</div><button class=btn onclick=addStaff()>Xodim qo'shish</button></div>
${ST.map(s => `<div class=card data-id="${s.id}"><div class=row><div><b>${e(s.full_name)}</b><div class=muted>${e(s.phone)} · ${s.role === 'teacher' ? "O'qituvchi" : 'Menejer'}</div></div><button class=x onclick="del('admin/staff/${s.id}')" aria-label="O'chirish">${ic('x')}</button></div>
<div style="margin:8px 0">${chk('p' + s.id, (s.perms || '').split(','), s.role)}</div><input class=npw placeholder="Yangi parol (ixtiyoriy)"><button class=btn onclick="saveStaff(${s.id})">Saqlash</button></div>`).join('')}`
};
let VL = [];
R.mod = async () => {
  VL = await api('admin/vocab/levels');
  return `<h1>Modullar</h1><div class=card><h2>Lug'at bazasi: ${VL.length} daraja</h2><p class=muted style="margin-bottom:8px">Zaxira (.json) faylini tanlang. Darajalar bazaga tushadi; o'zgargan darajalar o'quvchilarda o'zi yangilanadi.</p><input type=file id=vf accept=".json"><button class=btn onclick=importVocab()>Bazaga yuklash</button></div>
<div class=card><h2>Guruh uchun lug'at moduli</h2><select id=mg onchange=loadMod()><option value="">Guruhni tanlang</option>${gopt()}</select><div id=mb></div></div><div id=mr></div>`;
};
async function importVocab() {
  const f = $('#vf').files[0]; if (!f) return toast('Avval fayl tanlang');
  try {
    const d = JSON.parse(await f.text()), tasks = (d.tasks || []).filter(t => t.type === 'quiz' && t.quiz).map(t => ({ id: t.id, title: t.title, difficulty: t.difficulty, quiz: t.quiz }));
    const r = await api('admin/vocab/import', 'POST', { tasks }); toast(r.count + ' daraja yuklandi'); go(tab);
  } catch (x) { toast(x.message || 'Fayl xato'); }
}
async function loadMod() {
  const g = v('mg'); if (!g) { $('#mb').innerHTML = ''; $('#mr').innerHTML = ''; return; }
  const [m, r] = await Promise.all([api('admin/vocab/group/' + g), api('admin/vocab/results?group_id=' + g)]);
  $('#mb').innerHTML = `<label class=chk style="margin:8px 0"><input type=checkbox id=mo ${m.open ? 'checked' : ''}> Modul shu guruh uchun ochiq</label><div style="max-height:320px;overflow:auto;margin-bottom:8px">${VL.map(l => `<label class=chk><input type=checkbox class=lv value="${l.id}" ${m.level_ids.includes(l.id) ? 'checked' : ''}> ${e(l.title)} <span class=muted>(${l.qcount})</span></label>`).join('')}</div>
<div class=row><button class="pill sb" onclick="document.querySelectorAll('.lv').forEach(c=>c.checked=true)">Hammasi</button><button class="pill sb" onclick="document.querySelectorAll('.lv').forEach(c=>c.checked=false)">Hech biri</button></div><button class=btn style="margin-top:10px" onclick=saveMod()>Saqlash</button>`;
  $('#mb').insertAdjacentHTML('beforeend', `${VL.length ? '' : "<p class=muted>Darajalar yo'q: avval yuqoridan zaxira faylini bazaga yuklang.</p>"}<h2 style="margin-top:18px">O'quvchi uchun alohida ruxsat</h2><select id=ms onchange=loadVS()><option value="">O'quvchini tanlang</option>${opt(m.students, 'full_name')}</select><div id=mst></div>`);
  $('#mr').innerHTML = `<h2>So'nggi natijalar</h2>` + (r.map(x => `<div class="card row" style="padding:14px 20px;margin-bottom:8px"><div><b>${e(x.full_name)}</b><div class=muted>${e(x.title)} · ${x.taken}</div></div><b>${x.points}</b></div>`).join('') || `<p class=muted>Natija yo'q.</p>`);
}
async function loadVS() {
  const id = v('ms'); if (!id) { $('#mst').innerHTML = ''; return; }
  const s = await api('admin/vocab/student/' + id);
  $('#mst').innerHTML = `<label class=chk style="margin-top:8px"><input type=checkbox id=mc ${s.custom ? 'checked' : ''}> Shu o'quvchi uchun alohida darajalar (guruh ro'yxati o'rniga)</label><div style="max-height:260px;overflow:auto;margin:8px 0">${VL.map(l => `<label class=chk><input type=checkbox class=sl value="${l.id}" ${s.level_ids.includes(l.id) ? 'checked' : ''}> ${e(l.title)}</label>`).join('')}</div>
<div class=row><button class="pill sb" onclick="document.querySelectorAll('.sl').forEach(c=>c.checked=true)">Hammasi</button><button class="pill sb" onclick="document.querySelectorAll('.sl').forEach(c=>c.checked=false)">Hech biri</button></div><button class=btn style="margin-top:10px" onclick=saveVS()>Saqlash</button>`;
}
async function saveVS() { try { await api('admin/vocab/student/' + v('ms'), 'POST', { custom: $('#mc').checked, level_ids: checked('.sl') }); toast('Saqlandi'); } catch (x) { toast(x.message); } }
async function saveMod() { try { await api('admin/vocab/group/' + v('mg'), 'POST', { open: $('#mo').checked, level_ids: checked('.lv') }); toast('Saqlandi'); } catch (x) { toast(x.message); } }
let AU = null;
const lastSat = () => { const d = new Date(Date.now() + 5 * 36e5), k = (d.getUTCDay() + 1) % 7; return new Date(d - k * 864e5).toISOString().slice(0, 10); };
const sel = (l, c) => l.map(x => { const [k, t] = x.split(/:(.*)/); return `<option value="${k}" ${k === (c || '') ? 'selected' : ''}>${t || '—'}</option>`; }).join('');
async function engT(id, on) { try { await api('admin/courses/' + id, 'PATCH', { is_english: on }); toast(on ? 'Ingliz tili rejimi yoqildi' : "Ingliz tili rejimi o'chirildi"); go(tab); } catch (x) { toast(x.message); } }
R.hw = () => `<h1>Uyga vazifalar</h1><div class=card><select id=hg onchange=loadHW()><option value="">Hamma guruhlar</option>${G.filter(g => g.english).map(g => `<option value="${g.id}">${e(g.name)}</option>`).join('')}</select>
<select id=hu onchange=loadHW()><option value="">Hamma unitlar</option>${UNITS.map((u, i) => `<option value="${i + 1}">Unit ${i + 1}</option>`).join('')}</select>
<select id=hs onchange=loadHW()><option value=submitted>Tekshirilmaganlar</option><option value="">Hammasi</option><option value=accepted>Qabul qilinganlar</option><option value=redo>Qayta bajarishga</option></select></div><div id=hl></div>`;
async function loadHW() {
  try {
    const L = await api('admin/homework?' + new URLSearchParams({ group_id: v('hg'), unit: v('hu'), status: v('hs') }));
    $('#hl').innerHTML = L.map(h => `<div class=card data-id="${h.id}"><div class=row><b>${e(h.full_name)}</b><span class="pill ${h.status === 'accepted' ? 'ok' : h.status === 'redo' ? 'bad' : 'sb'}">${HS[h.status]}</span></div><div class=muted>Unit ${h.unit} · ${TASKS[h.task]} · ${h.at}</div>
${h.has_img ? `<a href="/api/admin/homework/${h.id}/img" target=_blank><img src="/api/admin/homework/${h.id}/img" loading=lazy alt="Vazifa rasmi" style="width:100%;border-radius:20px;margin:10px 0"></a>` : `<p class=muted>Rasm muddati o'tgan.</p>`}
<input class=hc placeholder="Izoh (ixtiyoriy)" value="${e(h.comment)}"><div class=row><button class="pill ok" onclick="rv(${h.id},'accepted')">${ic('check')} Qabul</button><button class="pill bad" onclick="rv(${h.id},'redo')">Qayta bajarsin</button></div></div>`).join('') || `<p class=muted>Vazifa yo'q.</p>`;
  } catch (x) { toast(x.message); }
}
async function rv(id, s) { try { await api('admin/homework/' + id, 'PATCH', { status: s, comment: document.querySelector(`[data-id="${id}"] .hc`).value }); toast('Saqlandi'); loadHW(); } catch (x) { toast(x.message); } }

// Ingliz tili guruhlari: o'qituvchi dars hisoboti varag'i (qog'oz blankaning raqamli shakli)
const repOld = R.rep;
R.rep = async () => {
  const eg = G.filter(g => g.english), mine = eg.filter(g => ME.role === 'admin' || g.teacher_id === ME.id), send = can('report_send'), L = eg.length ? await api('admin/reports/audit/list').catch(() => []) : [];
  const au = eg.length ? `<div class=card><h2>Ingliz tili: hisobot varag'i</h2>${send && !mine.length ? `<p class=muted>Sizga hali guruh biriktirilmagan: admin guruhni sizga biriktirishi kerak.</p>` : ''}${send && mine.length ? `<select id=ag3>${mine.map(g => `<option value="${g.id}">${e(g.name)}</option>`).join('')}</select><input type=date id=aw value="${lastSat()}"><p class=muted style="margin-bottom:8px">Hafta boshlanishi: shanba sanasi</p><button class=btn onclick=openAudit()>Varaqni ochish</button>` : ''}
${L.map(x => `<div class=row style="margin-top:10px"><div><b>${e(x.gname)}</b><div class=muted>${x.week} · ${e(x.teacher)}</div></div><button class="pill ${x.accepted ? 'ok' : 'sb'}" onclick="openAudit(${x.group_id},'${x.week}')">${x.accepted ? 'Qabul qilingan' : 'Ochish'}</button></div>`).join('')}<div id=au style="margin-top:14px"></div></div>` : '';
  return au + await repOld();
};
async function openAudit(gid, wk) {
  gid = gid || v('ag3'); wk = wk || v('aw'); if (!gid || !wk) return toast('Guruh va sanani tanlang');
  try {
    const r = await api(`admin/reports/audit?group_id=${gid}&week=${wk}`);
    AU = { gid, wk, r, ro: !(can('report_send') && (!r.sheet || r.sheet.teacher_id === ME.id)) };
    $('#au').innerHTML = auForm(AU);
    if (AU.ro) document.querySelectorAll('#au input,#au select,#au textarea').forEach(x => x.disabled = true);
    $('#au').scrollIntoView({ behavior: 'smooth' });
  } catch (x) { toast(x.message); }
}
function auForm(A) {
  const { r, wk } = A, d = (r.sheet && r.sheet.data) || {}, g = r.group, sun = new Date(Date.parse(wk) + 864e5).toISOString().slice(0, 10);
  const les = (p, nm) => {
    const L = d[p] || {};
    return `<div class=card style="background:#ffffff40"><h2>${nm}</h2><div class=row><input type=time id=a_${p}_from value="${L.from || ''}"><input type=time id=a_${p}_to value="${L.to || ''}"></div>
<div class=row><input id=a_${p}_unit placeholder="Unit №" value="${e(L.unit || '')}" style="max-width:110px"><input id=a_${p}_topic placeholder="Mavzu" value="${e(L.topic || '')}"></div>
<p class=muted>Classwork (50 ta mashq) bajarildimi?</p><div class=row><select id=a_${p}_cw>${sel(['', "full:To'liq 50/50", 'part:Qisman'], L.cw)}</select><input type=number id=a_${p}_cwn min=0 max=50 placeholder="/50" value="${L.cwn ?? ''}" style="max-width:90px"></div>
<p class=muted>Controlled Speaking (6 ta qolip) o'tildimi?</p><select id=a_${p}_cs>${sel(['', 'ha:Ha', "yoq:Yo'q"], L.cs)}</select>
<p class=muted>Homework (50 ta mashq) tushuntirildimi?</p><select id=a_${p}_hw>${sel(['', "ha:Ha, namuna ko'rsatildi", "yoq:Yo'q"], L.hw)}</select>
<p class=muted>Pre-Int o'quvchi 4 sikl bo'yicha ishladimi?</p>${[['gram', 'Gram'], ['read', 'Read'], ['list', 'List'], ['sw', 'Speak/Write']].map(([k, l]) => `<label class=chk><input type=checkbox class="a_${p}_pi" value="${k}" ${(L.pi || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div>`;
  };
  const mk = (id, cur) => `<select id="${id}" style="margin:0;padding:10px">${sel(['', '+:+', '-:−', '½:½'], cur)}</select>`;
  return `<h2>${e(g.name)}${g.schedule ? ' · ' + e(g.schedule) : ''}</h2><p class=muted>Hafta: ${wk} — ${sun} · O'qituvchi: ${e(r.sheet ? r.sheet.teacher : ME.name)}</p>${les('sat', 'Shanba darsi')}${les('sun', 'Yakshanba darsi')}
<h2>O'quvchilar davomati va uyga vazifa</h2><p class=muted style="margin-bottom:8px">(+) keldi/bajardi · (−) kelmadi/bajarmadi · (½) chala bajardi</p>
${r.students.map(s => { const w = (d.rows || {})[s.id] || {}; return `<div class=card data-sid="${s.id}" style="padding:14px 16px;background:#ffffff40"><b>${e(s.full_name)}</b><div class=grid style="margin-top:8px"><div><div class=muted>Shanba davomat</div>${mk('sa' + s.id, w.sa ?? s.sat)}</div><div><div class=muted>Shanba vazifa</div>${mk('sh' + s.id, w.sh)}</div><div><div class=muted>Yakshanba davomat</div>${mk('ua' + s.id, w.ua ?? s.sun)}</div><div><div class=muted>Yakshanba vazifa</div>${mk('uh' + s.id, w.uh)}</div></div><div class=muted style="margin-top:8px">O'zlashtirish (1–5 ball)</div><input type=number min=1 max=5 id="sc${s.id}" value="${w.sc ?? ''}" style="margin:0"></div>`; }).join('')}
<h2>Seshanba kungi nazorat testi uchun tavsiya</h2><p class=muted>O'quvchilar eng ko'p qiynalgan joy (qaysi qoidada xato ko'p bo'ldi?):</p><textarea id=a_hard rows=2>${e(d.hard || '')}</textarea>
<p class=muted>Uyga vazifani bajarmagan yoki sust qatnashgan o'quvchi(lar) va sababi:</p><textarea id=a_weak rows=2>${e(d.weak || '')}</textarea>
${r.sheet ? `<p class=muted style="margin:8px 0">Qabul qildi (Koordinator): ${r.sheet.accepted_name ? e(r.sheet.accepted_name) + ' · ' + r.sheet.accepted_at : '—'}</p>` : ''}
${A.ro ? '' : `<button class=btn onclick=saveAudit()>Hisobotni yuborish</button>`}
${r.sheet && can('reports') && !r.sheet.accepted_by ? `<button class=btn style="margin-top:8px;background:#fff;color:var(--ink)" onclick="acceptAudit(${r.sheet.id})">Qabul qildim</button>` : ''}`;
}
function auData() {
  const les = p => ({ from: v(`a_${p}_from`), to: v(`a_${p}_to`), unit: v(`a_${p}_unit`), topic: v(`a_${p}_topic`), cw: v(`a_${p}_cw`), cwn: v(`a_${p}_cwn`), cs: v(`a_${p}_cs`), hw: v(`a_${p}_hw`), pi: checked(`.a_${p}_pi`) }), rows = {};
  document.querySelectorAll('#au [data-sid]').forEach(c => { const i = c.dataset.sid; rows[i] = { sa: v('sa' + i), sh: v('sh' + i), ua: v('ua' + i), uh: v('uh' + i), sc: v('sc' + i) }; });
  return { sat: les('sat'), sun: les('sun'), rows, hard: v('a_hard'), weak: v('a_weak') };
}
async function saveAudit() { try { await api('admin/reports/audit', 'POST', { group_id: AU.gid, week: AU.wk, data: auData() }); toast('Hisobot yuborildi'); go(tab); } catch (x) { toast(x.message); } }
async function acceptAudit(id) { try { await api(`admin/reports/audit/${id}/accept`, 'PATCH'); toast('Qabul qilindi'); openAudit(AU.gid, AU.wk); } catch (x) { toast(x.message); } }
let SKD = null;
const skStudents = c => {
  const g = SKD.cmap[c.id], pool = SKD.crm.filter(x => x.group_id == g);
  return g ? c.students.map(s => `<div class=row style="margin-top:8px"><span style="min-width:110px">${e(s.name)}</span><select onchange="SKD.smap['${s.id}']=this.value" style="margin:0"><option value="">— bog'lanmagan —</option>${pool.map(x => `<option value="${x.id}" ${SKD.smap[s.id] == x.id ? 'selected' : ''}>${e(x.full_name)}</option>`).join('')}</select></div>`).join('') : `<p class=muted style="margin-top:8px">Avval CRM guruhini tanlang.</p>`;
};
const skHTML = () => `<h1>Skoring</h1><div class=card><b>Oxirgi sinxron:</b> ${new Date(SKD.snap.updated).toLocaleString('uz')}<div class=muted>${SKD.snap.courses} guruh · ${SKD.snap.students} o'quvchi · ${SKD.snap.days} ta kunlik yozuv</div></div>${SKD.rank.length ? `<div class=card><h2>Oylik reyting (top 10)</h2>${SKD.rank.map(x => `<div class=row style="margin-top:6px"><span>#${x.rank} ${e(x.name)} <span class=muted>${e(x.cname)}</span></span><b>${x.avg}%</b></div>`).join('')}</div>` : ''}
<div class=card><p class=muted style="margin-bottom:10px">Skoring guruhini CRM guruhiga, o'quvchisini CRM o'quvchisiga bog'lang. Bog'langan o'quvchi o'z natijasi va reytingini ilovada ko'radi.</p><button class=btn onclick=skAuto()>Ismlar bo'yicha avto moslashtirish</button></div>
${SKD.courses.map(c => `<div class=card data-lc="${c.id}"><h2>${e(c.name)}</h2><select onchange="skGroup(this)"><option value="">CRM guruhi tanlanmagan</option>${SKD.groups.map(g => `<option value="${g.id}" ${SKD.cmap[c.id] == g.id ? 'selected' : ''}>${e(g.cname)} — ${e(g.name)}</option>`).join('')}</select><div class=sks>${skStudents(c)}</div></div>`).join('')}
<button class=btn onclick=skSave()>Bog'lashni saqlash</button>`;
R.sk = async () => {
  SKD = await api('admin/scoring');
  return SKD.snap ? skHTML() : `<h1>Skoring</h1><div class=card><h2>Ma'lumot hali kelmagan</h2><p class=muted>Noutbukdagi skoring ilovasida «Sinxron» bo'limidan «Serverga yuborish» ni bosing. Railway'da SYNC_KEY o'zgaruvchisi o'rnatilgan bo'lishi kerak.</p></div>`;
};
function skGroup(sel) { const box = sel.closest('[data-lc]'), c = SKD.courses.find(x => x.id === box.dataset.lc); SKD.cmap[c.id] = sel.value; box.querySelector('.sks').innerHTML = skStudents(c); }
function skAuto() {
  const norm = s => String(s).toLowerCase().replace(/[’'‘`ʻʼ]/g, '').split(/[^a-zа-яёўқғҳ0-9]+/).filter(Boolean);
  const used = new Set(Object.values(SKD.smap).map(String)); let n = 0;
  SKD.courses.forEach(c => {
    const g = SKD.cmap[c.id]; if (!g) return;
    const pool = SKD.crm.filter(x => x.group_id == g);
    c.students.forEach(s => {
      if (SKD.smap[s.id]) return;
      const lt = norm(s.name), cand = pool.filter(x => { const ct = norm(x.full_name); return !used.has(String(x.id)) && lt.every(t => t.length > 1 ? ct.includes(t) : ct.some(y => y.startsWith(t))); });
      if (cand.length === 1) { SKD.smap[s.id] = String(cand[0].id); used.add(String(cand[0].id)); n++; }
    });
  });
  $('#main').innerHTML = skHTML(); toast(n + " ta o'quvchi moslashtirildi (saqlashni unutmang)");
}
async function skSave() {
  const courses = {}, students = {};
  SKD.courses.forEach(c => { if (SKD.cmap[c.id]) { courses[c.id] = SKD.cmap[c.id]; c.students.forEach(s => { if (SKD.smap[s.id]) students[s.id] = SKD.smap[s.id]; }); } });
  try { await api('admin/scoring/map', 'POST', { courses, students }); toast(Object.keys(students).length + " ta o'quvchi bog'landi"); } catch (x) { toast(x.message); }
}
async function loadAtt() {
  const r = await api(`admin/attendance?group_id=${v('ag')}&date=${v('ad')}`);
  if (r.length && r[0].src === 'local') {
    $('#al').innerHTML = `<p class=muted style="margin-bottom:8px">Asosiy manba: skoring ilovasi (noutbuk). Bu yerda faqat ko'rinadi, o'zgartirish skoring ilovasida. Yangilangan: ${new Date(r[0].updated).toLocaleString('uz')}</p>` + r.map(s => `<div class=card style="padding:14px 20px;margin-bottom:8px"><div class=row><b>${e(s.full_name)}</b><span class="pill ${s.status === 'keldi' && !s.late ? 'ok' : s.status === 'kelmadi' ? 'bad' : 'sb'}">${s.status ? (s.late ? 'Kechikdi' : s.status === 'keldi' ? 'Keldi' : 'Kelmadi') : "Yozuv yo'q"}</span></div>${s.status ? `<div class=muted style="margin-top:6px;line-height:1.7">${[['Kelish', s.kelish], ['Topshiriq', s.topshiriq], ['Uyga vazifa', s.uyga], ...s.extras.map(z => [z.name, z.score])].map(([l, v]) => `${e(l)}: <b>${v == null ? '—' : v + '%'}</b>`).join(' · ')}</div>` : ''}</div>`).join('');
    return;
  }
  $('#al').innerHTML = r.map(s => `<div class=card data-id="${s.id}"><b>${e(s.full_name)}</b><div class=seg>${[['keldi', 'Keldi'], ['kelmadi', 'Kelmadi'], ['sababli', 'Sababli']].map(([k, l]) => `<button data-v=${k} class="${s.status === k ? 'on ' + k : ''}" onclick="seg(this)">${l}</button>`).join('')}<input type=number class=sc value="${s.score}" min=0 max=100></div></div>`).join('')
    + (r.length ? '<button class=btn onclick=saveAtt()>Saqlash</button>' : "<p class=muted>Bu guruhda o'quvchi yo'q.</p>");
}
function seg(b) { b.parentNode.querySelectorAll('button').forEach(x => x.className = ''); b.className = 'on ' + b.dataset.v; }
async function saveAtt() {
  const rows = [...document.querySelectorAll('#al .card')].map(c => ({ student_id: c.dataset.id, status: (c.querySelector('button.on') || {}).dataset?.v, score: c.querySelector('.sc').value }));
  try { await api('admin/attendance', 'POST', { date: v('ad'), rows }); toast('Saqlandi'); } catch (x) { toast(x.message); }
}
async function go(t) {
  tab = t; editId = null;
  nav(Object.fromEntries(Object.entries(T).filter(([k, x]) => x[2]()).map(([k, x]) => [k, [x[0], x[1]]])), t, 'go');
  [C, G] = await Promise.all([api('admin/courses').catch(() => []), api('admin/groups').catch(() => [])]);
  if (ME.role === 'admin') ST = await api('admin/staff');
  try { $('#main').innerHTML = await R[t](); if (t === 'hw') loadHW(); } catch (x) { toast(x.message); }
}
api('me').then(m => { if (m.role === 'student') return location.href = '/student.html'; ME = m; go('home'); }).catch(() => location.href = '/');
