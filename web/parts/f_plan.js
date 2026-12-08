/* ============================================================
   工作／學習計劃：日、週、月、三個月、半年、整年檢視；提醒、內容、地點／會議室、注意事項；讀取手機日曆（含 Google 日曆）
   ============================================================ */
const savePlans = debounce(() => { IDB.put('kv', 'plans', DB.plans).catch(saveErr); dataChanged(); }, 150);
const KINDS = [['work', '💼', '工作', '#a2613a'], ['study', '📚', '學習', '#3f6185'], ['meet', '👥', '會議', '#6e5896'], ['life', '🌿', '生活', '#5f8a4a']];
const kindOf = k => KINDS.find(x => x[0] === k) || KINDS[0];
const REPS = [['none', '不重複'], ['daily', '每天'], ['wd', '平日'], ['weekly', '每週'], ['monthly', '每月'], ['work', '我的上班日']];
const REMS = [[0, '準時'], [5, '5 分前'], [10, '10 分前'], [15, '15 分前'], [30, '30 分前'], [60, '1 小時前'], [120, '2 小時前'], [1440, '1 天前']];
const VIEWS = [['d', '日'], ['w', '週'], ['m', '月'], ['3', '三個月'], ['6', '半年'], ['12', '整年']];
const planColor = p => p.color || kindOf(p.kind)[3];
/* 計劃在 k 這天有沒有（含重複、跨天） */
function planOn(p, k) { if ((p.ex || {})[k]) return false; const r = (p.rep || {}).type || 'none', until = (p.rep || {}).until;
  if (r === 'none') return k >= p.date && k <= (p.end && p.end > p.date ? p.end : p.date);
  if (k < p.date || (until && k > until)) return false; const d = ymdDate(k), d0 = ymdDate(p.date);
  switch (r) { case 'daily': return true; case 'wd': return d.getDay() > 0 && d.getDay() < 6; case 'weekly': return d.getDay() === d0.getDay(); case 'monthly': return d.getDate() === d0.getDate(); case 'work': return isMyWork(k); } return false; }
function plansOn(k) { return DB.plans.filter(p => planOn(p, k)).sort((a, b) => (b.allDay - a.allDay) || String(a.start || '').localeCompare(String(b.start || ''))); }
const planTime = p => p.allDay ? '整天' : (p.start || '') + (p.stop ? '–' + p.stop : '');
const planTimeH = p => p.allDay ? '整天' : `${p.start || ''}${p.stop ? `<small>～${p.stop}</small>` : ''}`;

/* ---------- 手機日曆（Android CalendarContract：手機上同步的 Google 日曆、Outlook… 都讀得到） ---------- */
const Cal = {ev: {}, cals: null,
  on() { return !!(IS_APP && NB.calEvents && S.calSync); },
  load(Y, Mo, span) { if (!this.on()) return; const a = new Date(Y, Mo, 1), b = new Date(Y, Mo + (span || 1), 1); const key = ymd(a) + '_' + (span || 1); if (this.ev[key] && Date.now() - this.ev[key].t < 120000) return;
    try { const L = JSON.parse(NB.calEvents(a.getTime(), b.getTime(), (S.calIds || []).join(',')) || '[]'); this.ev[key] = {t: Date.now(), L}; } catch (e) { this.ev[key] = {t: Date.now(), L: []}; } },
  on_(k) { if (!this.on()) return []; const s = ymdDate(k).getTime(), e = s + 864e5, seen = new Set(), out = [];
    const mine = GCal.ids();
    Object.values(this.ev).forEach(o => o.L.forEach(x => { const id = x.id + '_' + x.begin; if (seen.has(id) || mine.has(+x.id)) return; if (x.begin < e && (x.end > s || (x.end === x.begin && x.begin >= s))) { if (x.allDay && x.end <= s + 1) return; seen.add(id); out.push(x); } })); return out.sort((a, b) => b.allDay - a.allDay || a.begin - b.begin); },
  clear() { this.ev = {}; }
};
const evTime = x => x.allDay ? '整天' : new Date(x.begin).toTimeString().slice(0, 5) + '–' + new Date(x.end).toTimeString().slice(0, 5);

const PV = {view: null, ym: null, day: null};
function renderPlan() { const box = $('#planBody'); if (!box) return; const now = new Date(), today = ymd(now); PV.view = PV.view || S.planView || 'm'; PV.day = PV.day || today; if (!PV.ym) PV.ym = [now.getFullYear(), now.getMonth()];
  $$('#planVw button').forEach(b => b.classList.toggle('on', b.dataset.v === PV.view));
  const v = PV.view, [Y, Mo] = PV.ym; let html = '';
  if (v === 'm') { Cal.load(Y, Mo, 1); const cell = k => { const n = plansOn(k).length + Cal.on_(k).length; return shCellMini(k) + (n ? `<em class="plN">${n} 項</em>` : ''); };
    html = calMonth(Y, Mo, {sel: PV.day, cell, extra: 'plCal'}) + lunarStrip() + dayList(PV.day); }
  else if (v === 'd') { const d = ymdDate(PV.day); Cal.load(d.getFullYear(), d.getMonth(), 1); html = dayNav(PV.day, dayLabel(PV.day) + (PV.day === today ? '・今天' : '')) + dayTimeline(PV.day); }
  else if (v === 'w') { const d0 = ymdDate(PV.day); d0.setDate(d0.getDate() - ((d0.getDay() - (S.wkStart || 0) + 7) % 7)); Cal.load(d0.getFullYear(), d0.getMonth(), 2);
    const ks = Array.from({length: 7}, (_, i) => { const d = new Date(d0); d.setDate(d.getDate() + i); return ymd(d); });
    html = dayNav(PV.day, `${ks[0].slice(5).replace('-', '/')} – ${ks[6].slice(5).replace('-', '/')}`, 7) + `<div class="wkL">${ks.map(k => { const L = plansOn(k), E = Cal.on_(k), T = DB.todos.filter(t => t.date === k), dd = ymdDate(k), h = holName(k);
      return `<div class="wkD card ${k === today ? 'tdy' : ''}"><button class="wkH" data-go="${k}"><b class="${dd.getDay() % 6 === 0 || h ? 'we' : ''}">${dd.getDate()}</b><small>週${MWD[dd.getDay()]}</small>${shChip(shiftOf(k))}${h ? `<em class="hol">${esc(h)}</em>` : ''}</button><div class="wkI">${L.map(p => `<button class="plS" data-p="${p.id}" data-k="${k}" style="--c:${planColor(p)}"><span>${p.allDay ? '整天' : esc(p.start || '')}</span><b>${esc(p.title)}</b></button>`).join('')}${E.map(x => `<button class="plS" data-ev="${esc(JSON.stringify({t: x.title, b: x.begin, e: x.end, a: x.allDay, l: x.loc || '', c: x.cal || '', d: x.desc || ''}))}" style="--c:${x.color || '#7d6c57'}"><span>${x.allDay ? '整天' : new Date(x.begin).toTimeString().slice(0, 5)}</span><b>${esc(x.title || '（無標題）')}</b></button>`).join('')}${T.length ? `<button class="plS td" data-tdd="${k}"><span>代辦</span><b>${T.filter(t => t.done).length}/${T.length} 完成</b></button>` : ''}${!L.length && !E.length && !T.length ? '<span class="muted small">—</span>' : ''}</div></div>`; }).join('')}</div>`; }
  else { const n = +v; Mini3 = n === 3; const start = n === 12 ? [Y, 0] : n === 6 ? [Y, Mo < 6 ? 0 : 6] : [Y, Math.floor(Mo / 3) * 3]; Cal.load(start[0], start[1], n);
    const title = n === 12 ? `${Y} 年` : n === 6 ? `${Y} 年${start[1] ? '下' : '上'}半年` : `${Y} 年 ${start[1] + 1}–${start[1] + 3} 月`;
    html = `<div class="calTop pnav"><button class="calNav" data-pn="-1">${TRI_L}</button><button class="calYM" data-a="ymY"><span class="v"><b>${esc(title)}</b></span><i class="dd">${TRI_D}</i></button><button class="calNav" data-pn="1">${TRI_R}</button></div>
      <div class="miniG n${n}">${Array.from({length: n}, (_, i) => { const d = new Date(start[0], start[1] + i, 1); return miniMonth(d.getFullYear(), d.getMonth()); }).join('')}</div>
      <div class="miniLg small muted"><span><i class="lg1"></i>1 項</span><span><i class="lg2"></i>2–3 項</span><span><i class="lg3"></i>4 項以上</span><span>點日期看那天</span></div>${periodList(start, n)}`; }
  box.innerHTML = html; const L = DB.plans.length; $('#planSub').textContent = `${L} 個計劃${Cal.on() ? '・📱 手機日曆已連動' : ''}`; }
const evRow = x => `<button class="plR ev" data-ev="${esc(JSON.stringify({t: x.title, b: x.begin, e: x.end, a: x.allDay, l: x.loc || '', c: x.cal || '', d: x.desc || ''}))}" style="--c:${x.color || '#7d6c57'}"><span class="plT">${x.allDay ? '整天' : evTime(x).replace('–', '<small>～') + '</small>'}</span><span class="grow"><b>📱 ${esc(x.title || '（無標題）')}</b>${x.loc ? `<small>📍 ${esc(x.loc)}</small>` : ''}</span></button>`;
function planRow(p, k) { const kd = kindOf(p.kind), it = p.type === 'list' ? (p.items || []) : []; return `<button class="plR" data-p="${p.id}" data-k="${k}" style="--c:${planColor(p)}"><span class="plT">${planTimeH(p)}</span><span class="grow"><b>${kd[1]} ${esc(p.title)}</b>${p.loc || p.room ? `<small>📍 ${esc([p.room, p.loc].filter(Boolean).join('・'))}</small>` : ''}${it.length ? `<small class="muted">☑️ ${it.filter(i => i.done).length}/${it.length}</small>` : ''}${(p.remind || []).length ? `<small class="muted">🔔 ${p.remind.map(m => (REMS.find(r => r[0] === m) || [0, m + '分前'])[1]).join('、')}</small>` : ''}</span>${(p.rep || {}).type && p.rep.type !== 'none' ? '<i class="plRep">🔁</i>' : ''}</button>`; }
function dayList(k) { const L = plansOn(k), E = Cal.on_(k), T = DB.todos.filter(t => t.date === k), h = holName(k), s = shiftOf(k);
  return `<div class="acDay"><span>${dayLabel(k)}</span><b>${s ? shChip(s) + ' ' + esc(s.name) : ''}</b></div>${dayInfoLine(k, 'pl')}${L.map(p => planRow(p, k)).join('')}${E.map(evRow).join('')}
    ${T.length ? `<button class="plTd card" data-tdd="${k}">📝 這天的代辦 ${T.filter(t => t.done).length}/${T.length} 完成 ›</button>` : ''}${!L.length && !E.length ? `<div class="empty mealEmpty"><span class="big">🗓️</span>這天沒有計劃<br><button class="btn sm pri" data-a="addOn" style="margin-top:.6rem">＋ 在這天建立</button></div>` : `<button class="alAdd" data-a="addOn">＋ 在 ${k.slice(5).replace('-', '/')} 新增計劃</button>`}`; }
function dayNav(k, label, step) { return `<div class="calTop pnav"><button class="calNav" data-dn="-${step || 1}">${TRI_L}</button><button class="calYM" data-a="pickDay"><span class="v"><b>${esc(label)}</b></span><i class="dd">${TRI_D}</i></button><button class="calNav" data-dn="${step || 1}">${TRI_R}</button></div>`; }
function dayTimeline(k) { const L = plansOn(k), E = Cal.on_(k), T = DB.todos.filter(t => t.date === k), s = shiftOf(k), h = holName(k), HH = 60;
  const allD = L.filter(p => p.allDay).map(p => planRow(p, k)).concat(E.filter(x => x.allDay).map(evRow)).join('');
  const toMin = t => { const [a, b] = String(t || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
  const blocks = L.filter(p => !p.allDay && p.start).map(p => ({s: toMin(p.start), e: Math.max(toMin(p.start) + 30, p.stop ? toMin(p.stop) : toMin(p.start) + 60), h: `<button class="tlB" data-p="${p.id}" data-k="${k}" style="--c:${planColor(p)}"><b>${esc(p.title)}</b><small>${planTime(p)}${p.room || p.loc ? '・📍' + esc(p.room || p.loc) : ''}</small></button>`}))
    .concat(E.filter(x => !x.allDay).map(x => { const b = new Date(x.begin), e = new Date(x.end), sm = ymd(b) === k ? b.getHours() * 60 + b.getMinutes() : 0, em = ymd(e) === k ? e.getHours() * 60 + e.getMinutes() : 1440; return {s: sm, e: Math.max(sm + 30, em), h: `<button class="tlB ev" style="--c:${x.color || '#7d6c57'}" data-ev="${esc(JSON.stringify({t: x.title, b: x.begin, e: x.end, a: x.allDay, l: x.loc || '', c: x.cal || '', d: x.desc || ''}))}"><b>📱 ${esc(x.title)}</b><small>${evTime(x)}</small></button>`}; }))
    .concat(T.filter(t => t.time).map(t => ({s: toMin(t.time), e: toMin(t.time) + 30, h: `<button class="tlB td ${t.done ? 'done' : ''}" data-td="${t.id}"><b>📝 ${esc(todoTitle(t))}</b><small>${t.time}</small></button>`}))).sort((a, b) => a.s - b.s);
  const cols = []; blocks.forEach(b => { let c = cols.findIndex(e => e <= b.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = b.e; b.c = c; });
  const nc = Math.max(1, cols.length), nowM = k === ymd(new Date()) ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
  const shBand = s && !s.off && s.start && s.end ? (() => { const a = toMin(s.start), b = toMin(s.end) > a ? toMin(s.end) : 1440; return `<div class="tlShift" style="top:${a / 60 * HH + 8}px;height:${(b - a) / 60 * HH}px;--c:${s.color}"><span>${esc(s.name)} ${s.start}–${s.end}</span></div>`; })() : '';
  return `<div class="tlHd card">${s ? shChip(s) + ' <b>' + esc(s.name) + '</b>' : '<b>未排班</b>'}${h ? '<span>🎌 ' + esc(h) + '</span>' : ''}<span class="grow"></span><button class="btn sm pri" data-a="addOn">＋ 新增</button></div>
    ${allD ? `<div class="tlAll">${allD}</div>` : ''}<div class="tlW card" id="tlW"><div class="tlG" style="height:${24 * HH + 16}px">${Array.from({length: 24}, (_, i) => `<div class="tlH" style="top:${i * HH + 8}px"><span>${String(i).padStart(2, '0')}:00</span></div>`).join('')}${shBand}
      ${blocks.map(b => `<div class="tlP ${(b.e - b.s) < 45 ? 'tiny' : ''}" style="top:${b.s / 60 * HH + 8}px;height:${Math.max(26, (b.e - b.s) / 60 * HH - 2)}px;left:calc(3.2rem + (100% - 3.4rem) * ${b.c / nc});width:calc((100% - 3.4rem) / ${nc} - 3px)">${b.h}</div>`).join('')}
      ${nowM >= 0 ? `<div class="tlNow" style="top:${nowM / 60 * HH + 8}px"></div>` : ''}<button class="tlAddArea" data-a="tlAdd" aria-label="點時間新增"></button></div></div>`; }
let Mini3 = false;
function tlScrollNow() { setTimeout(() => { const g = $('#tlW'), pb = $('#pgPlan .pgBody'); if (!g || !pb) return; const h = Math.max(0, new Date().getHours() - 1); pb.scrollTop = g.offsetTop + h * 60 - 40; }, 60); }
function miniMonth(Y, Mo) { const first = new Date(Y, Mo, 1), nd = new Date(Y, Mo + 1, 0).getDate(), today = ymd(new Date()); let c = '';
  for (let i = 0; i < first.getDay(); i++) c += '<span></span>';
  for (let d = 1; d <= nd; d++) { const k = ymd(new Date(Y, Mo, d)), n = plansOn(k).length + Cal.on_(k).length, t = shiftOf(k), h = holName(k), dw = (first.getDay() + d - 1) % 7;
    c += `<button data-go="${k}" class="${k === today ? 'tdy' : ''} ${n ? 'l' + (n > 3 ? 3 : n > 1 ? 2 : 1) : ''} ${dw % 6 === 0 || h ? 'we' : ''}" ${t ? `style="--s:${t.color}"` : ''}>${d}${t && !t.off && Mini3 ? '<i></i>' : ''}</button>`; }
  return `<div class="mini card"><button class="miniT" data-mo="${Y}-${Mo}">${Mo + 1} 月</button><div class="miniW">${MWD.map(w => `<span>${w}</span>`).join('')}</div><div class="miniD">${c}</div></div>`; }
function periodList(start, n) { const a = ymd(new Date(start[0], start[1], 1)), b = ymd(new Date(start[0], start[1] + n, 0)); const L = DB.plans.filter(p => (p.rep || {}).type === 'none' || !(p.rep || {}).type).filter(p => p.date >= a && p.date <= b).sort((x, y) => x.date.localeCompare(y.date));
  return L.length ? `<div class="h3">期間內的計劃（${L.length}）</div>${L.slice(0, 60).map(p => `<div class="pdRow"><span>${p.date.slice(5).replace('-', '/')}</span>${planRow(p, p.date)}</div>`).join('')}` : ''; }
function initPlan() {
  const box = $('#planBody'); calSwipe(box, PV, () => { PV.day = null; renderPlan(); });
  $('#planVw').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; buzz(10); PV.view = b.dataset.v; S.planView = PV.view; saveS(); const d = ymdDate(PV.day || ymd(new Date())); PV.ym = [d.getFullYear(), d.getMonth()]; renderPlan(); if (PV.view === 'd' && PV.day === ymd(new Date())) tlScrollNow(); });
  box.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d],[data-p],[data-ev],[data-go],[data-dn],[data-pn],[data-mo],[data-tdd],[data-td]'); if (!t) return; buzz(10); const d = t.dataset;
    if (PV.view === 'm' && await calNavClick(t, PV, renderPlan)) return;
    if (d.d) { PV.day = d.d; renderPlan(); return; }
    if (d.go) { PV.day = d.go; PV.view = 'd'; renderPlan(); return; } if (d.mo) { const [y, m] = d.mo.split('-').map(Number); PV.ym = [y, m]; PV.view = 'm'; PV.day = ymd(new Date(y, m, 1)); renderPlan(); return; }
    if (d.dn) { const x = ymdDate(PV.day); x.setDate(x.getDate() + +d.dn); PV.day = ymd(x); PV.ym = [x.getFullYear(), x.getMonth()]; renderPlan(); return; }
    if (d.pn) { const n = +PV.view, x = new Date(PV.ym[0], PV.ym[1] + n * +d.pn, 1); PV.ym = [x.getFullYear(), x.getMonth()]; renderPlan(); return; }
    if (d.tdd) { showTab('Todo'); const x = ymdDate(d.tdd); TV.ym = [x.getFullYear(), x.getMonth()]; TV.day = d.tdd; renderTodo(); return; }
    if (d.td) { await editTodo(DB.todos.find(x => x.id === d.td)); renderPlan(); return; }
    if (d.p) { await editPlan(DB.plans.find(p => p.id === d.p), null, d.k); renderPlan(); return; }
    if (d.ev) { evSheet(JSON.parse(d.ev)); return; }
    if (d.a === 'addOn') { await editPlan(null, PV.day); renderPlan(); }
    else if (d.a === 'tlAdd') { const r = t.getBoundingClientRect(), m = Math.max(0, Math.min(1410, Math.floor((e.clientY - r.top - 8) / 60 * 2) * 30)), hh = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); await editPlan(null, PV.day, null, hh); renderPlan(); }
    else if (d.a === 'pickDay') { const k = await datePick(PV.day); if (k) { PV.day = k; const x = ymdDate(k); PV.ym = [x.getFullYear(), x.getMonth()]; renderPlan(); } }
    else if (d.a === 'ymY') { const r = await ymPick(PV.ym[0], PV.ym[1], 'y'); if (r) { PV.ym = r; renderPlan(); } } });
  $('#plAdd').onclick = async () => { buzz(10); await editPlan(null, PV.day); renderPlan(); };
  $('#plToday').onclick = () => { buzz(10); const n = new Date(); PV.day = ymd(n); PV.ym = [n.getFullYear(), n.getMonth()]; renderPlan(); if (PV.view === 'd') tlScrollNow(); };
  $('#plCal').onclick = () => { buzz(10); calSettings(); }; $('#plFind').onclick = () => { buzz(10); searchSheet(); };
}
function evSheet(x) { const sh = sheet({title: '📱 手機日曆'}); sh.body.innerHTML = `<div class="h3" style="margin-top:0">${esc(x.t || '（無標題）')}</div><div class="evD card"><div>🕒 ${esc(x.a ? dayLabel(ymd(new Date(x.b))) + ' 整天' : new Date(x.b).toLocaleString('zh-TW', {hour12: false}) + ' – ' + new Date(x.e).toTimeString().slice(0, 5))}</div>${x.l ? `<div>📍 ${esc(x.l)}</div>` : ''}<div>🗂️ ${esc(x.c)}</div>${x.d ? `<div class="small" style="white-space:pre-wrap">${esc(x.d)}</div>` : ''}</div><div class="small muted" style="margin-top:.6rem">這是手機日曆（例如 Google 日曆）的行程，請到原本的日曆 App 修改。</div>${x.l ? `<button class="btn block" data-a="map" style="margin-top:.6rem">🗺️ 在地圖上看</button>` : ''}`;
  sh.body.onclick = e => { if (e.target.closest('[data-a="map"]')) openUrl('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.l)); }; }

/* ---------- 編輯計劃 ---------- */
function editPlan(src, day, occK, startT) { return new Promise(res => { const isNew = !src; const p = src ? JSON.parse(JSON.stringify(src)) : {id: 'p' + uid(), title: '', kind: 'work', color: '', date: day || ymd(new Date()), end: '', allDay: false, start: startT || '09:00', stop: startT ? String(Math.min(23, +startT.slice(0, 2) + 1)).padStart(2, '0') + startT.slice(2) : '10:00', rep: {type: 'none', until: ''}, remind: [10], rmode: ['notif'], type: 'list', items: [], text: '', loc: '', room: '', ntype: 'list', nitems: [], ntext: '', ex: {}, t: Date.now()};
  let saved = false, why = ''; const sh = sheet({title: isNew ? '新增計劃' : '編輯計劃', full: true, foot: `${isNew ? '' : '<button class="btn danger" data-a="del">刪除</button><button class="btn" data-a="cal">📱 日曆</button>'}<button class="btn pri" data-a="ok">儲存</button>`, onClose() { res(saved); }});
  const draw = () => { const r = p.rep || {type: 'none'};
    sh.body.innerHTML = `<div class="field"><label>標題</label><input id="plTi" value="${esc(p.title)}" placeholder="例如：週會、讀第 3 章、看牙醫"></div>
      <div class="chipRow">${KINDS.map(([id, ic, n, c]) => `<button class="chip ${p.kind === id ? 'on' : ''}" data-kd="${id}" style="--kc:${c}">${ic} ${n}</button>`).join('')}</div>
      <div class="fld2" style="margin-top:.7rem"><button class="tpBtn" data-a="date"><small>${p.end ? '開始日' : '日期'}</small><b>${dayLabel(p.date)}</b></button><button class="tpBtn" data-a="end"><small>結束日（跨天才填）</small><b>${p.end ? dayLabel(p.end) : '同一天'}</b></button></div>
      <div class="setR card"><div class="t"><b>整天</b></div><button class="sw2 ${p.allDay ? 'on' : ''}" data-a="allDay"></button></div>
      ${p.allDay ? '' : `<div class="fld2"><button class="tpBtn" data-a="start"><small>開始</small><b>${p.start || '--:--'}</b></button><button class="tpBtn" data-a="stop"><small>結束</small><b>${p.stop || '--:--'}</b></button></div>`}
      <div class="setR card col"><div class="t"><b>重複</b></div><div class="seg grid3" data-seg="rep">${REPS.map(([v, n]) => `<button data-v="${v}" class="${r.type === v ? 'on' : ''}">${n}</button>`).join('')}</div>${r.type !== 'none' ? `<button class="btn sm" data-a="until" style="margin-top:.5rem">重複到：${r.until ? dayLabel(r.until) : '不限'}</button>` : ''}</div>
      <div class="h3">🔔 提醒</div><div class="chipRow">${REMS.map(([m, n]) => `<button class="chip ${(p.remind || []).includes(m) ? 'on' : ''}" data-rm="${m}">${n}</button>`).join('')}</div>
      ${(p.remind || []).length ? `<div class="modeG sm">${MODES.map(([id, ic, n, d]) => { const on = (p.rmode || []).includes(id), bl = modeBlocked(p.rmode || [], id); return `<button class="${on ? 'on' : ''} ${bl ? 'blk' : ''}" data-md="${id}"><i>${on ? '☑' : '☐'}</i><span><b>${ic} ${n}</b><small>${bl ? '⚠️ ' + bl : d}</small></span></button>`; }).join('')}</div><div class="small" style="${why ? 'color:var(--danger);font-weight:700' : 'color:var(--muted)'}">${why || '提醒方式：' + modeTxt(p.rmode)}</div><button class="btn sm" data-a="tst" style="margin-top:.35rem">🧪 30 秒後測試這個提醒方式</button>` : ''}
      <div class="h3">📍 地點・會議室</div><div class="field"><label>會議室</label><input id="plRm" value="${esc(p.room)}" placeholder="例如：3F 大會議室"></div>
      <div class="field"><label>地點</label><button class="locBtn ${p.loc ? 'has' : ''}" data-a="loc"><span class="gRi">${p.loc ? '📍' : '🗺️'}</span><span class="t"><b>${p.loc ? esc(p.loc) : '選擇地點'}</b><small>${p.loc ? esc(p.addr || (p.lat != null ? '已標在地圖上' : '只有文字（沒有標在地圖上）')) : '用地圖搜尋店名、公司或地址'}</small></span><span class="chev">›</span></button>
      ${p.loc ? `<div class="locActs"><button class="btn sm" data-a="nav">🧭 導航</button><button class="btn sm" data-a="map">🗺️ Google 地圖</button><button class="btn sm" data-a="locX">✕ 清除</button></div>` : ''}</div>
      <div class="h3">📋 內容</div><div class="seg" data-seg="type"><button data-v="list" class="${p.type === 'list' ? 'on' : ''}">☑️ 條列清單</button><button data-v="text" class="${p.type === 'text' ? 'on' : ''}">📝 自行輸入</button></div>
      ${p.type === 'list' ? listEditor('it', p.items, '新增一項（議程、要讀的章節…）') : `<textarea id="plTx" rows="5" placeholder="內容…" style="margin-top:.6rem">${esc(p.text)}</textarea>`}
      <div class="h3">⚠️ 注意事項</div><div class="seg" data-seg="ntype"><button data-v="list" class="${p.ntype === 'list' ? 'on' : ''}">☑️ 條列清單</button><button data-v="text" class="${p.ntype === 'text' ? 'on' : ''}">📝 自行輸入</button></div>
      ${p.ntype === 'list' ? listEditor('nt', p.nitems, '例如：帶筆電、帶名片') : `<textarea id="plNx" rows="4" placeholder="注意事項…" style="margin-top:.6rem">${esc(p.ntext)}</textarea>`}
      ${!isNew && occK && (p.rep || {}).type !== 'none' ? `<button class="btn block danger" data-a="skipOcc" style="margin-top:1rem">只刪除 ${dayLabel(occK)} 這一次</button>` : ''}`;
    bindList(sh.body, 'it', p.items, () => { sync(); draw(); }); bindList(sh.body, 'nt', p.nitems, () => { sync(); draw(); }); };
  const sync = () => { const g = id => $(id, sh.body); if (g('#plTi')) p.title = g('#plTi').value.trim(); if (g('#plRm')) p.room = g('#plRm').value.trim(); if (g('#plLo')) p.loc = g('#plLo').value.trim(); if (g('#plTx')) p.text = g('#plTx').value; if (g('#plNx')) p.ntext = g('#plNx').value; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b || b.closest('.lsEd')) return; buzz(8); sync(); const d = b.dataset;
    if (d.md) { const r = modeToggle(p.rmode || [], d.md); p.rmode = r[0]; why = r[1]; if (why) buzz(30); draw(); return; } why = '';
    if (d.kd) { p.kind = d.kd; p.color = ''; } else if (d.rm != null) { const m = +d.rm, L = p.remind = p.remind || []; L.includes(m) ? L.splice(L.indexOf(m), 1) : L.push(m); L.sort((a, b) => a - b); if (L.length && !(p.rmode || []).length) p.rmode = ['notif']; }
    else if (b.closest('.seg')) { const k = b.closest('.seg').dataset.seg; if (k === 'rep') p.rep = {type: d.v, until: (p.rep || {}).until || ''}; else p[k] = d.v; }
    else if (d.a === 'date') { const k = await datePick(p.date); if (k) { p.date = k; if (p.end && p.end < k) p.end = ''; } } else if (d.a === 'end') { const k = await datePick(p.end || p.date); if (k) p.end = k > p.date ? k : ''; }
    else if (d.a === 'allDay') p.allDay = !p.allDay; else if (d.a === 'start' || d.a === 'stop') { const v = await timePick(p[d.a]); if (v != null) p[d.a] = v; }
    else if (d.a === 'until') { const k = await datePick(p.rep.until || p.date); p.rep.until = k && k >= p.date ? k : ''; }
    else if (d.a === 'tst') { testRemind(p.rmode && p.rmode.length ? p.rmode : ['notif'], 30, p.title || '計劃提醒'); return; }
    else if (d.a === 'map') { openUrl(gmUrl(p)); return; } else if (d.a === 'nav') { openUrl(navUrl(p)); return; }
    else if (d.a === 'loc') { sync(); const r = await locPick(p); if (r === undefined) return; Object.assign(p, r); }
    else if (d.a === 'locX') { Object.assign(p, {loc: '', addr: '', lat: null, lon: null, gid: ''}); }
    else if (d.a === 'skipOcc') { const o = DB.plans.find(x => x.id === p.id); if (o) { (o.ex = o.ex || {})[occK] = 1; GCal.push(o); savePlans(); saved = true; sh.close(); toast('已刪除 ' + dayLabel(occK) + ' 這一次'); } return; }
    else return; draw(); });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); sync();
    if (b.dataset.a === 'del') { if (!await ask(`刪除「${p.title || '這個計劃'}」${(p.rep || {}).type !== 'none' ? '（包含所有重複）' : ''}？`, '刪除', true)) return; const i = DB.plans.findIndex(x => x.id === p.id), old = DB.plans.splice(i, 1)[0]; GCal.remove(old); savePlans(); saved = true; sh.close(); toastUndo('已刪除計劃', () => { DB.plans.push(old); GCal.push(old); savePlans(); renderPlan(); }); return; }
    if (b.dataset.a === 'cal') { toPhoneCal(p); return; }
    if (!p.title) { toast('請輸入標題'); return; } if (!p.allDay && p.start && p.stop && p.stop <= p.start && !p.end) { if (!await ask('結束時間比開始早，要當成跨到隔天嗎？', '是，跨到隔天')) return; const x = ymdDate(p.date); x.setDate(x.getDate() + 1); p.end = ymd(x); }
    p.t = Date.now(); const i = DB.plans.findIndex(x => x.id === p.id); if (i >= 0) DB.plans[i] = p; else DB.plans.push(p); GCal.push(p); savePlans(); saved = true; sh.close(); toast('✅ 已儲存「' + p.title + '」'); if ((p.remind || []).length) needNotif(); }); }); }
/* 加到手機日曆（App：系統的新增行程畫面；網頁：Google 日曆網頁） */
function toPhoneCal(p) { const b = p.allDay ? ymdDate(p.date) : new Date(p.date + 'T' + (p.start || '09:00') + ':00'), e = p.allDay ? (() => { const x = ymdDate(p.end || p.date); x.setDate(x.getDate() + 1); return x; })() : new Date((p.end || p.date) + 'T' + (p.stop || p.start || '10:00') + ':00');
  const desc = [p.type === 'list' ? (p.items || []).map(i => '・' + i.t).join('\n') : p.text, p.ntype === 'list' ? (p.nitems || []).map(i => '⚠️ ' + i.t).join('\n') : p.ntext].filter(Boolean).join('\n\n'), loc = [p.room, p.loc].filter(Boolean).join('・');
  if (IS_APP && NB.calInsert) { NB.calInsert(p.title, b.getTime(), e.getTime(), !!p.allDay, loc, desc); return; }
  const f = d => p.allDay ? ymd(d).replace(/-/g, '') : d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  openUrl(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(p.title)}&dates=${f(b)}/${f(e)}&location=${encodeURIComponent(loc)}&details=${encodeURIComponent(desc)}`); }
/* 手機日曆設定：開關、選擇要顯示哪些日曆 */
/* ---------- 計劃同步到 Google 日曆：寫進手機上 Google 帳號的日曆，由 Google 同步到雲端 ---------- */
const GCal = {
  on() { return !!(IS_APP && NB.calWrite && S.gcalOn && S.gcalId); },
  ids() { const s = new Set(); DB.plans.forEach(p => (p.gev || []).forEach(i => s.add(+i))); return s; },
  ics: (k, hm) => { const d = new Date(k + 'T' + (hm || '00:00') + ':00'); return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); },
  utcDay: k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); },
  items(p) { const r = (p.rep || {}).type || 'none', until = (p.rep || {}).until, all = !!p.allDay || !p.start;
    const desc = [p.type === 'list' ? (p.items || []).map(i => '・' + i.t).join('\n') : p.text, p.ntype === 'list' ? (p.nitems || []).map(i => '⚠️ ' + i.t).join('\n') : p.ntext, '（由' + APP_NAME + '同步）'].filter(Boolean).join('\n\n');
    const base = {title: p.title || '（未命名計劃）', desc, loc: [p.room, p.loc].filter(Boolean).join('・'), allDay: all};
    const one = k => { const e = p.end && p.end > k && r === 'none' ? p.end : k;
      if (all) return Object.assign({}, base, {begin: this.utcDay(k), end: this.utcDay(e) + 864e5});
      const b = new Date(k + 'T' + p.start + ':00').getTime(); let en = new Date(e + 'T' + (p.stop || p.start) + ':00').getTime(); if (en <= b) en = b + 3600e3; return Object.assign({}, base, {begin: b, end: en}); };
    if (r === 'none') return [one(p.date)];
    if (r === 'work') { const out = [], t0 = ymd(new Date()); for (let i = 0; i < 120; i++) { const d = new Date(); d.setDate(d.getDate() + i); const k = ymd(d); if (k >= p.date && planOn(p, k)) out.push(one(k)); } return out.slice(0, 90); }
    const f = one(p.date), rr = {daily: 'FREQ=DAILY', wd: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY'}[r] + (until ? ';UNTIL=' + (all ? until.replace(/-/g, '') : this.ics(until, '23:59')) : '');
    const ex = Object.keys(p.ex || {}).map(k => all ? k.replace(/-/g, '') + 'T000000Z' : this.ics(k, p.start)).join(',');
    return [Object.assign(f, {rrule: rr, dur: all ? 'P1D' : 'P' + Math.round((f.end - f.begin) / 1000) + 'S', exdate: ex})]; },
  push(p) { if (!this.on() || !p) return; try { const r = JSON.parse(NB.calWrite(JSON.stringify({del: p.gev || [], cal: +S.gcalId, items: this.items(p)}))); p.gev = r.ids || []; if (r.err) toast('⚠️ 同步到 Google 日曆失敗：' + (r.err === 'perm' ? '需要日曆權限' : r.err), 4000); } catch (e) { console.error(e); } },
  remove(p) { if (IS_APP && NB.calDelete && p && (p.gev || []).length) { NB.calDelete(JSON.stringify(p.gev)); p.gev = []; } },
  all() { DB.plans.forEach(p => this.push(p)); savePlans(); S.gcalAt = Date.now(); saveS(); },
  /* 「我的上班日」重複的計劃只寫未來 120 天，每週補寫一次 */
  refresh() { if (!this.on() || Date.now() - (S.gcalAt || 0) < 7 * 864e5) return; DB.plans.filter(p => (p.rep || {}).type === 'work').forEach(p => this.push(p)); savePlans(); S.gcalAt = Date.now(); saveS(); }
};
function calSettings() { if (!IS_APP || !NB.calList) { dialog('📱 連動手機日曆', '安裝 Android App 後，可以直接讀取手機上的日曆（包含同步到手機的 Google 日曆、Outlook…），顯示在「計劃」頁。<br><br>網頁版可以在每個計劃按「加到手機日曆」，送到 Google 日曆。', [['知道了', null]]); return; }
  const st = () => { try { return JSON.parse(NB.permState()).cal; } catch (e) { return false; } };
  const sh = sheet({title: '📱 手機日曆／Google 日曆', full: true, onClose() { Cal.clear(); saveS(); renderPlan(); }});
  const draw = () => { const ok = st(); let L = []; if (ok) { try { L = JSON.parse(NB.calList() || '[]'); } catch (e) {} }
    sh.body.innerHTML = `<div class="setR card"><div class="t"><b>在計劃頁顯示手機日曆</b><small>${ok ? '已允許讀取日曆' : '需要「讀取日曆」權限'}</small></div><button class="sw2 ${S.calSync && ok ? 'on' : ''}" data-a="sw"></button></div>
      ${ok && L.length ? `<div class="h3">要顯示的日曆</div>${L.map(c => `<div class="setR card calR"><span class="pcS sm" style="background:${esc(c.color)}"></span><div class="t"><b>${esc(c.name)}</b><small>${esc(c.acc)}</small></div><button class="sw2 ${!S.calIds || S.calIds.includes(String(c.id)) ? 'on' : ''}" data-cal="${c.id}"></button></div>`).join('')}` : ''}
      <div class="h3" style="margin-top:1rem">📤 把計劃同步到 Google 日曆</div>
      <div class="setR card"><div class="t"><b>新增、修改、刪除計劃時自動同步</b><small>${GCal.on() ? '同步到：' + esc(((L.find(c => String(c.id) === String(S.gcalId)) || {}).name) || '') : '選一個 Google 帳號的日曆'}</small></div><button class="sw2 ${GCal.on() ? 'on' : ''}" data-a="gsw"></button></div>
      ${S.gcalOn && ok ? `<div class="spk c1">${L.filter(c => c.w).sort((a, b) => (b.type === 'com.google') - (a.type === 'com.google')).map(c => `<button data-gcal="${c.id}" class="${String(S.gcalId) === String(c.id) ? 'on' : ''}"><span>${c.type === 'com.google' ? '🟢 ' : ''}${esc(c.name)}${c.acc && c.acc !== c.name ? '・' + esc(c.acc) : ''}</span></button>`).join('')}</div>
        ${GCal.on() ? '<button class="btn block" data-a="gall" style="margin-bottom:.6rem">🔄 把現有的計劃全部同步一次</button>' : ''}` : ''}
      <div class="callout">Google 日曆會透過手機的帳號同步（手機「設定 → 帳號 → Google → 日曆同步」要開啟）。同步過去的計劃不會在這裡重複顯示；在 Google 日曆改了不會改回 App，請在 App 裡改。</div>`; };
  draw(); sh.body.onclick = async e => { const b = e.target.closest('[data-a],[data-cal],[data-gcal]'); if (!b) return; buzz(10);
    if (b.dataset.a === 'gsw') { const p = permState() || {}; if (!p.calw) { NB.permAsk('cal'); S.gcalOn = true; saveS(); setTimeout(draw, 1500); return; } if (GCal.on() || S.gcalOn) { if (GCal.on() && !await ask('停止同步？已經同步過去的計劃要從 Google 日曆刪掉嗎？', '刪掉', false, '保留')) {} else if (GCal.on()) { DB.plans.forEach(x => GCal.remove(x)); savePlans(); } S.gcalOn = false; } else S.gcalOn = true; }
    else if (b.dataset.gcal) { S.gcalId = b.dataset.gcal; S.gcalOn = true; saveS(); draw(); if (DB.plans.length && await ask(`要把現有的 ${DB.plans.length} 個計劃都同步到這個日曆嗎？`, '全部同步', false, '之後新增的才同步')) { busy('同步中…'); GCal.all(); busy(false); toast('✅ 已同步'); } }
    else if (b.dataset.a === 'gall') { busy('同步中…'); GCal.all(); busy(false); toast('✅ 已全部同步'); }
    else if (b.dataset.a === 'sw') { if (!st()) { NB.permAsk('cal'); S.calSync = true; saveS(); setTimeout(draw, 1500); return; } S.calSync = !S.calSync; }
    else { let L = []; try { L = JSON.parse(NB.calList()).map(c => String(c.id)); } catch (er) {} const cur = new Set(S.calIds || L), id = String(b.dataset.cal); cur.has(id) ? cur.delete(id) : cur.add(id); S.calIds = cur.size === L.length ? null : [...cur]; }
    saveS(); draw(); }; }
