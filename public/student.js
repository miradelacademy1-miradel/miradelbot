const T = { home: ['home', 'Bosh'], top: ['trophy', 'Reyting'], mod: ['grid', 'Modul'], news: ['bell', 'Yangilik'], ref: ['gift', "Do'stlar"] };
let D;
const R = {
  home: () => {
    const a = D.att, m = D.me, k = a.filter(x => x.status === 'keldi').length, p = a.length ? Math.round(k * 100 / a.length) : 0, sc = a.reduce((s, x) => s + (x.score || 0), 0);
    const st = { keldi: 'Keldi', kelmadi: 'Kelmadi', sababli: 'Sababli' };
    return `<div class=row><h1>Salom, ${e(m.full_name.split(' ')[0])}</h1><div class=tools>${refreshBtn()}${themeBtn()}<button class=ibtn onclick=out() aria-label="Chiqish">${ic('out')}</button></div></div>
<div class="card c-teal row"><div><div class=muted style="color:#fff">Davomat</div><div class=big>${p}%</div><div class=muted style="color:#fff">${e(m.gname || 'Guruhsiz')}</div></div>
<svg width=120 height=120 viewBox="0 0 120 120"><circle cx=60 cy=60 r=52 fill=none style="stroke:var(--ring-bg)" stroke-width=14 /><circle cx=60 cy=60 r=52 fill=none style="stroke:var(--ring)" stroke-width=14 stroke-linecap=round stroke-dasharray="${p * 3.267} 327" transform="rotate(-90 60 60)"/></svg></div>
${D.src === 'local' ? critCard(D.crit, a.length) : `<div class=grid><div class="card c-mus"><div class=muted>${D.src === 'local' ? "O'rtacha ball" : 'Ball'}</div><div class=big style="font-size:46px">${sc}</div></div><div class="card c-lil"><div class=muted style="color:#fff">Darslar</div><div class=big style="font-size:46px">${a.length}</div></div></div>`}
<div class="card ${m.debt ? 'c-coral' : ''}" style="margin-top:12px"><b style="font-size:20px">${m.debt ? "Qarzdor" : "To'langan"}</b><div class=muted style="color:inherit">Keyingi to'lov: ${m.next_payment} · ${Number(m.monthly_fee).toLocaleString('uz')} so'm</div></div>
<h2>Oxirgi darslar</h2>${a.slice(0, 8).map(x => `<div class=card style="padding:14px 20px;margin-bottom:8px"><div class=row><b>${x.day}</b><span class="pill ${x.status === 'keldi' && !x.late ? 'ok' : x.status === 'kelmadi' ? 'bad' : 'sb'}">${x.late ? 'Kechikdi' : st[x.status] || x.status}</span></div>${D.src === 'local' ? `<div class=muted style="margin-top:8px;color:inherit;line-height:1.7">${chips(x)}</div>` : `<div class=muted>${x.score} ball</div>`}</div>`).join('') || '<p class=muted>Hali dars belgilanmagan.</p>'}`;
  },
  top: async () => {
    const r = await api('student/leaderboard'), cl = ['c-coral', '', 'c-mus'];
    return `<h1>Reyting</h1><div class="card c-teal">${r.map(x => `<div class="rk ${x.rank <= 3 && x.rank != 2 ? cl[x.rank - 1] : ''}" style="${x.rank === 2 ? 'background:var(--cream)' : x.rank > 3 ? 'background:#ffffff26' : ''};${x.is_me ? 'outline:3px solid #fff' : ''}"><span>#${x.rank} ${e(x.full_name)}</span><span>${x.score}</span></div>`).join('') || '<p>Guruh topilmadi.</p>'}</div>`;
  },
  news: () => `<h1>Yangiliklar</h1>${D.news.map((n, i) => `<div class="card ${['c-lil', '', 'c-teal'][i % 3]}"><span class="pill ${i % 3 === 1 ? 'ok' : ''}" style="background:#ffffff40">${ic(n.kind === 'vazifa' ? 'doc' : 'bell')} ${n.kind === 'vazifa' ? 'Uyga vazifa' : 'Yangilik'}</span><h2>${e(n.title)}</h2><p>${e(n.body)}</p><div class=muted style="color:inherit">${n.d}</div></div>`).join('') || '<p class=muted>Hozircha e\'lon yo\'q.</p>'}`,
  ref: () => `<h1>Do'stlarni taklif qiling</h1><div class="card c-coral"><div class=muted style="color:#fff">Sizning promo-kodingiz</div><div class=big style="font-size:44px;letter-spacing:2px">${D.me.promo_code}</div><div style="margin:12px 0">Taklif qilgan do'stlar: <b>${D.friends}</b></div>
<button class=btn onclick=copy()>${ic('copy')} Nusxalash</button><button class=btn style="margin-top:8px;background:#fff;color:var(--ink)" onclick=share()>${ic('share')} Ulashish</button></div>`
};
R.mod = async () => {
  let m; try { m = await api('student/vocab/manifest'); } catch { try { m = JSON.parse(localStorage.getItem('lg_man')); } catch { } }
  const on = m && m.open;
  return `<h1>Modullar</h1><div class="card ${on ? 'c-teal' : ''}"><h2>Lug'at testi</h2><p class=muted style="color:inherit">${on ? m.levels.length + " ta daraja ochiq" : "Hozircha yopiq. O'qituvchingiz ochganda shu yerda ko'rinadi."}</p>${on ? `<a class=btn style="display:block;text-align:center;text-decoration:none;margin-top:12px" href="/modules/lugat.html">Ochish</a>` : ''}</div>`;
};
const pc = v => v == null ? '—' : v + '%';
function critBars(c) {
  return [['Darsga kelish', c.kelish], ['Topshiriq', c.topshiriq], ['Uyga vazifa', c.uyga], ...c.extras.map(x => [x.name, x.avg])].map(([l, v]) => `<div style="margin:10px 0 4px"><div class=row><span>${e(l)}</span><b style="color:${skCol(v)}">${pc(v)}</b></div><div style="height:8px;border-radius:9px;background:#00000018;overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${v || 0}%;background:${skCol(v)}"></i></div></div>`).join('');
}
const critCard = (c, n) => `<div class=card style="margin-bottom:12px"><div class=muted style="margin-bottom:4px">Nimalardan foiz olgansiz · oxirgi ${n} ta dars</div>${critBars(c)}</div>`;
const chips = x => [['Kelish', x.kelish], ['Topshiriq', x.topshiriq], ['Uyga vazifa', x.uyga], ...(x.extras || []).map(z => [z.name, z.score])].map(([l, v]) => `${e(l)}: <b style="color:${skCol(v)}">${pc(v)}</b>`).join(' · ');
let skm = '', skv = 'group';
const MN = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const skCol = p => p == null ? '#9ca3af' : p >= 90 ? '#16a34a' : p >= 75 ? '#2563eb' : p >= 60 ? '#f59e0b' : '#dc2626';
const skGrade = p => p == null ? '—' : p >= 90 ? "A'lo" : p >= 75 ? 'Yaxshi' : p >= 60 ? 'Qoniqarli' : 'Yaxshilash kerak';
function skGo(m) { skm = m; go('top'); }
function skView(v) { skv = v; go('top'); }
function scoreView(s) {
  const m = s.me, i = s.months.indexOf(s.month), pv = s.months[i - 1], nx = s.months[i + 1], L = s.top[skv], d = m.prev != null && m.avg != null ? m.avg - m.prev : null;
  const lbl = ym => MN[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
  const empty = !m.n;
  return `<h1>Reyting</h1><div class=row style="margin-bottom:10px"><button class="pill sb" ${pv ? `onclick="skGo('${pv}')"` : 'disabled'}>‹</button><b>${lbl(s.month)}</b><button class="pill sb" ${nx ? `onclick="skGo('${nx}')"` : 'disabled'}>›</button></div>
${empty ? `<div class=card><h2>Bu oy natija hali yo'q</h2><p class=muted>Dars natijalari kiritilgach shu yerda ko'rinadi.</p></div>` : `<div class="card c-teal row"><div><div class=muted style="color:#fff">Oylik natija · ${skGrade(m.avg)}</div><div class=big>${m.avg}%</div>${d != null ? `<div style="margin-top:6px;font-weight:700">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : ''}${d}% oldingi oyga nisbatan</div>` : ''}</div>
<svg width=110 height=110 viewBox="0 0 120 120"><circle cx=60 cy=60 r=52 fill=none style="stroke:var(--ring-bg)" stroke-width=14 /><circle cx=60 cy=60 r=52 fill=none style="stroke:var(--ring)" stroke-width=14 stroke-linecap=round stroke-dasharray="${m.avg * 3.267} 327" transform="rotate(-90 60 60)"/></svg></div>
<div class=grid><div class="card c-mus"><div class=muted>Guruhda</div><div class=big style="font-size:40px">#${m.rg || '—'}</div><div class=muted>${s.top.group.size} ta o'quvchidan</div></div><div class="card c-lil"><div class=muted style="color:#fff">Markazda</div><div class=big style="font-size:40px">#${m.rc || '—'}</div><div class=muted style="color:#fff">${s.top.center.size} ta o'quvchidan</div></div></div>
<div class=grid style="margin-top:12px"><div class=card><div class=muted>Davomat</div><div class=big style="font-size:36px">${m.att == null ? '—' : m.att + '%'}</div></div><div class=card><div class=muted>Uyga vazifa</div><div class=big style="font-size:36px">${m.tasks.done}/${m.tasks.given}</div></div></div>
<div class=card style="margin-top:12px"><div class=muted style="margin-bottom:4px">Nimalardan foiz olgansiz (oy bo'yicha o'rtacha · ${m.n} ta dars)</div>${critBars(s.crit)}</div>
<div class=card style="margin-top:12px"><div class=muted style="margin-bottom:6px">Kunlar bo'yicha</div>${s.days.map(x => `<div style="padding:8px 0;border-bottom:1px solid #00000012"><b>${x.d.slice(8)}.${x.d.slice(5, 7)}</b> <span class=muted style="color:inherit;line-height:1.8">${chips(x)}</span></div>`).join('')}</div>`}
<div class=row style="margin:14px 0 8px"><h2 style="margin:0">Reyting jadvali</h2><div class=tools><button class="pill ${skv === 'group' ? 'ok' : 'sb'}" onclick="skView('group')">Guruh</button><button class="pill ${skv === 'center' ? 'ok' : 'sb'}" onclick="skView('center')">Markaz</button></div></div>
<div class=card style="padding:14px">${L.list.length ? L.list.map(x => `<div class=rk style="${x.me ? 'outline:3px solid var(--ring);' : ''}background:${x.rank === 1 ? 'var(--mus)' : 'var(--cream)'}"><span>#${x.rank} ${e(x.name)}</span><span style="color:${skCol(x.avg)}">${x.avg}%</span></div>`).join('') : `<p class=muted>Hali reyting yo'q.</p>`}</div>
<p class=muted style="text-align:center;margin-top:8px">Yangilangan: ${new Date(s.updated).toLocaleString('uz')}</p>`;
}
const topOld = R.top;
R.top = async () => {
  let s; try { s = await api('student/scoring' + (skm ? '?month=' + skm : '')); } catch { s = { mapped: false }; }
  return s.mapped ? scoreView(s) : topOld();
};
let bu = null;
R.book = async () => {
  const h = await api('student/homework'), m = {}; h.forEach(x => m[x.unit + x.task] = x);
  if (bu === null) return `<h1>Darslik</h1><p class=muted style="margin-bottom:12px">Uyga vazifani kitobdan daftaringizga bajaring, rasmga olib shu yerga yuklang. Har bir topshiriq alohida yuklanadi.</p>` + UNITS.map((u, i) => {
    const t = 'ABCD'.split(''), n = t.filter(k => m[(i + 1) + k]).length, ok = t.filter(k => (m[(i + 1) + k] || {}).status === 'accepted').length;
    return `<button class="card row" style="width:100%;border:0;text-align:left;font:inherit;color:inherit;cursor:pointer" onclick="openU(${i + 1})"><div><b>Unit ${i + 1}</b><div class=muted style="color:inherit">${e(u)}</div></div><span class="pill ${ok === 4 ? 'ok' : 'sb'}">${n}/4 yuborilgan</span></button>`;
  }).join('');
  return `<div class=row><h1>Unit ${bu}</h1><button class="pill sb" onclick="openU(null)">Orqaga</button></div><p class=muted style="margin-bottom:10px">${e(UNITS[bu - 1])}</p>` + 'ABCD'.split('').map(t => {
    const x = m[bu + t], cls = !x ? 'sb' : x.status === 'accepted' ? 'ok' : x.status === 'redo' ? 'bad' : 'sb';
    return `<div class=card><div class=row><b>${t}. ${TASKS[t]}</b><span class="pill ${cls}">${x ? HS[x.status] : 'Yuklanmagan'}</span></div>${x && x.comment ? `<p class=muted style="color:inherit;margin-top:6px">${e(x.comment)}</p>` : ''}${x && x.status === 'accepted' ? '' : `<button class=btn style="margin-top:10px" onclick="pick(${bu},'${t}')">${ic('camera')} ${x ? 'Qayta yuklash' : 'Rasm yuklash'}</button>`}</div>`;
  }).join('');
};
function openU(n) { bu = n; go('book'); }
function pick(u, t) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => upload(u, t, i.files[0]); i.click(); }
async function shrink(f) {
  const bm = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .7));
}
async function upload(u, t, f) {
  if (!f) return;
  try {
    toast('Yuklanmoqda...');
    const r = await fetch(`/api/student/homework/${u}/${t}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await shrink(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 413 ? 'Rasm juda katta' : d.error || 'Xatolik');
    _c.clear(); toast('Yuborildi'); go('book');
  } catch (x) { toast(x.message === 'Failed to fetch' ? "Internet yo'q" : x.message); }
}
const msg = () => `Miradel Academy'da o'qishni boshlang! Ro'yxatdan o'tishda mening promo-kodimni ayting: ${D.me.promo_code}`;
async function copy() { try { await navigator.clipboard.writeText(D.me.promo_code); toast('Nusxalandi'); } catch { toast(D.me.promo_code); } }
async function share() { if (navigator.share) { try { await navigator.share({ text: msg() }); } catch { } } else { await navigator.clipboard.writeText(msg()); toast('Matn nusxalandi'); } }
async function go(t) { nav(T, t, 'go'); $('#main').innerHTML = await R[t](); }
api('student/home').then(d => { D = d; if (d.me.english) T.book = ['book', 'Darslik']; go('home'); }).catch(x => toast(x.message));
