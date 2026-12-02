/* ============================================================
   工作／學習進度追蹤：每個專案拆成每天的進度、每晚確認、落後警告、自動重排、燃盡圖、專注計時、週報
   ============================================================ */
const saveProj = debounce(() => { IDB.put('kv', 'projects', DB.projects).catch(saveErr); IDB.put('kv', 'plog', DB.plog).catch(saveErr); dataChanged(); }, 150);
const SKIPS = [['off', '我的休假日不排'], ['gov', '政府假日不排'], ['we', '週末不排'], ['none', '每天都排']];
const UNITS = ['頁', '題', '項', '章', '節', '小時', '件', '%', '份', '支', '單元'];
const allUnits = () => [...UNITS, ...(S.units || []).filter(u => !UNITS.includes(u))];
/* 每天怎麼記錄：range＝第幾到第幾（頁數）、count＝直接輸入數量、pct＝拉進度條（目標的幾 %） */
const REC = [['range', '📄 第幾到第幾'], ['count', '🔢 輸入數量'], ['pct', '🎚️ 拉進度條']];
const recOf = p => p.rec || (p.unit === '頁' ? 'range' : p.unit === '%' ? 'pct' : 'count');
const stepOf = p => ['小時', '%'].includes(p.unit) ? .5 : 1;
function unitPick(cur) { return new Promise(res => { let ok = false; const sh = sheet({title: '單位', onClose() { if (!ok) res(null); }});
  const draw = () => { sh.body.innerHTML = `<div class="spk c3">${allUnits().map(u => `<button data-u="${esc(u)}" class="${u === cur ? 'on' : ''}"><span>${u === cur ? '✓ ' : ''}${esc(u)}</span></button>`).join('')}<button data-a="add"><span>✏️ 自訂</span></button></div>${(S.units || []).length ? '<div class="small muted">長按自訂的單位可以刪除</div>' : ''}`; };
  draw(); sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; buzz(10);
    if (b.dataset.u) { ok = true; sh.close(); res(b.dataset.u); return; }
    const v = ((await askText('自訂單位（例如：張、篇、公里、組）', '')) || '').trim().slice(0, 6); if (!v) return; S.units = [...new Set([...(S.units || []), v])]; saveS(); ok = true; sh.close(); res(v); });
  sh.body.addEventListener('contextmenu', async e => { const b = e.target.closest('[data-u]'); if (!b || UNITS.includes(b.dataset.u)) return; e.preventDefault(); if (await ask(`刪除自訂單位「${b.dataset.u}」？`, '刪除', true)) { S.units = (S.units || []).filter(u => u !== b.dataset.u); saveS(); draw(); } }); }); }
const ST = {done: ['✅', '完成', '#4f7a3a'], part: ['🌓', '部分', '#c98a2b'], miss: ['❌', '沒做', '#b8452f']};
const PSTAT = {done: ['🏁', '已完成', '#4f7a3a'], ahead: ['🚀', '超前', '#3f6185'], ok: ['🟢', '進度正常', '#4f7a3a'], warn: ['🟡', '稍微落後', '#c98a2b'], behind: ['🔴', '落後', '#b8452f'], late: ['⏰', '已逾期', '#b8452f'], wait: ['⏳', '還沒開始', '#7d6c57']};
const projLive = () => DB.projects.filter(p => !p.arch);
function projDays(p) { const out = []; if (!p.start || !p.end) return out; const d = ymdDate(p.start), e = ymdDate(p.end);
  for (; d <= e; d.setDate(d.getDate() + 1)) { const k = ymd(d), dw = d.getDay(); if (p.skip === 'off' && !isMyWork(k)) continue; if (p.skip === 'gov' && govOff(k)) continue; if (p.skip === 'we' && (dw === 0 || dw === 6)) continue; out.push(k); } return out; }
const fmtQ = (p, q) => (Math.round(q * 10) / 10) + (p.unit === '%' ? '%' : ' ' + p.unit);
/* 平均分配剩下的量到 from（含）之後的每一天，並產生每天的進度文字 */
function projPlan(p, from) { const days = projDays(p); from = from || p.start; p.days = p.days || {};
  const past = days.filter(k => k < from), fut = days.filter(k => k >= from); let doneQ = 0; past.forEach(k => { const d = p.days[k]; if (d) doneQ += dayDone(d); });
  Object.keys(p.days).forEach(k => { if (k >= from && !fut.includes(k) && !p.days[k].st) delete p.days[k]; });
  const remain = Math.max(0, (+p.total || 0) - doneQ), n = fut.length; if (!n) return; const intU = !['小時', '%'].includes(p.unit) && Number.isInteger(+p.total), base = intU ? Math.floor(remain / n) : remain / n, extra = intU ? Math.round(remain - base * n) : 0; let acc = doneQ;
  fut.forEach((k, i) => { const q = intU ? base + (i < extra ? 1 : 0) : i === n - 1 ? (+p.total || 0) - acc : Math.round(base * 10) / 10; const a = acc, b = acc + q; acc = b; const old = p.days[k] || {};
    p.days[k] = Object.assign(old, {qty: Math.max(0, Math.round(q * 10) / 10), a: Math.round(a * 10) / 10, plan: old.manual ? old.plan : planText(p, a, b)}); }); }
function planText(p, a, b) { const r = x => Math.round(x * 10) / 10, u = p.unit; if (p.tpl) return p.tpl.replace(/\{a\}/g, r(a)).replace(/\{from\}/g, Math.floor(a) + 1).replace(/\{b\}|\{to\}/g, r(b)).replace(/\{q\}/g, r(b - a)).replace(/\{u\}/g, u);
  if (recOf(p) === 'range' && Number.isInteger(r(a)) && Number.isInteger(r(b)) && b - a >= 1) return `第 ${r(a) + 1}–${r(b)} ${u}`; return `完成 ${r(b - a)}${u === '%' ? '%' : ' ' + u}（累計 ${r(b)}${u === '%' ? '%' : ''}）`; }
const dayDone = d => !d || !d.st ? 0 : d.st === 'done' ? (d.act != null && d.act !== '' ? +d.act : +d.qty || 0) : d.st === 'part' ? +d.act || 0 : 0;
function projStat(p) { const today = ymd(new Date()), days = projDays(p), D = p.days || {}; const total = +p.total || 0;
  const done = Object.values(D).reduce((s, d) => s + dayDone(d), 0); const dueDays = days.filter(k => k < today || (k === today && D[k] && D[k].st)); const due = dueDays.reduce((s, k) => s + (+(D[k] || {}).qty || 0), 0);
  const avg = days.length ? total / days.length : 0, pct = total ? Math.min(100, done / total * 100) : 0, exp = total ? Math.min(100, due / total * 100) : 0;
  const unchecked = days.filter(k => k < today && D[k] && !D[k].st && (+D[k].qty || 0) > 0); let streak = 0; for (const k of days.filter(k => k <= today).reverse()) { const d = D[k]; if (k === today && (!d || !d.st)) continue; if (d && d.st === 'done') streak++; else break; }
  let missRun = 0; for (const k of days.filter(k => k < today).reverse()) { const d = D[k]; if (d && (d.st === 'miss' || (!d.st && +d.qty))) missRun++; else break; }
  const past = days.filter(k => k < today).length, pace = past ? done / past : 0, left = total - done; let fc = null; if (left <= 0) fc = null; else if (pace > 0) { const need = Math.ceil(left / pace), fut = days.filter(k => k >= today); fc = fut[need - 1] || (() => { const x = ymdDate(p.end); x.setDate(x.getDate() + Math.ceil((need - fut.length) * 1.4)); return ymd(x); })(); }
  let st; if (total && done >= total - 1e-9) st = 'done'; else if (today < p.start) st = 'wait'; else if (today > p.end) st = 'late'; else { const gap = done - due; st = gap >= avg * 1.5 && avg > 0 ? 'ahead' : gap >= -1e-9 ? 'ok' : -gap <= avg * 1.01 ? 'warn' : 'behind'; }
  const left2 = days.filter(k => k >= today).length; return {done, due, total, pct, exp, st, unchecked, streak, missRun, fc, daysLeft: left2, avg, need: left2 ? Math.max(0, left) / left2 : left}; }
const focusMin = (pid, k) => DB.plog.filter(x => x.pid === pid && (!k || x.k === k)).reduce((s, x) => s + x.min, 0);
/* 警示：落後、逾期、連續沒完成、快到期、里程碑、沒確認的日子 */
function projAlerts() { const out = [], today = ymd(new Date()); projLive().forEach(p => { const s = projStat(p), nm = (p.icon || '') + ' ' + p.name;
  const L0 = out.length;
  if (s.st === 'late') out.push(['🔴', `${nm} 已超過截止日 ${p.end.slice(5).replace('-', '/')}，還差 ${fmtQ(p, s.total - s.done)}`, p.id]);
  else if (s.st === 'behind') out.push(['🔴', `${nm} 落後 ${fmtQ(p, s.due - s.done)}，之後每天要做 ${fmtQ(p, s.need)} 才趕得上`, p.id]);
  else if (s.st === 'warn') out.push(['🟡', `${nm} 稍微落後 ${fmtQ(p, s.due - s.done)}`, p.id]);
  if (s.missRun >= 2 && out.length === L0) out.push(['⚠️', `${nm} 已連續 ${s.missRun} 天沒完成`, p.id]);
  if (s.unchecked.length) out.push(['📝', `${nm} 有 ${s.unchecked.length} 天還沒確認進度`, p.id, 'chk']);
  if (s.st !== 'done' && s.daysLeft > 0 && s.daysLeft <= 3) out.push(['⏳', `${nm} 只剩 ${s.daysLeft} 個工作天`, p.id]);
  if (s.fc && s.fc > p.end && (s.st === 'ok' || s.st === 'ahead')) out.push(['📉', `${nm} 照目前速度預計 ${s.fc.slice(5).replace('-', '/')} 才完成（晚於截止日）`, p.id]);
  (p.ms || []).filter(m => !m.done && m.date >= today && dayDiff(today, m.date) <= 3).forEach(m => out.push(['🚩', `${nm} 里程碑「${m.name}」在 ${m.date.slice(5).replace('-', '/')}`, p.id])); }); return out; }

const GV = {ym: null, day: null};
function renderProg() { const box = $('#progBody'); if (!box) return; const now = new Date(), today = ymd(now); if (!GV.ym) GV.ym = [now.getFullYear(), now.getMonth()];
  const live = projLive(), tk = GV.day || today, todayL = live.filter(p => (p.days || {})[tk] && (+p.days[tk].qty || p.days[tk].plan)), al = projAlerts();
  $('#progSub').textContent = `進行中 ${live.filter(p => projStat(p).st !== 'done').length} 個專案・${todayL.filter(p => !p.days[tk].st).length ? '今天還有 ' + todayL.filter(p => !p.days[tk].st).length + ' 項待確認' : '今天的進度都確認了'}`;
  const cell = k => { const L = live.filter(p => (p.days || {})[k] && +(p.days[k].qty || 0)); if (!L.length) return shCellMini(k); return `<span class="pgDots">${L.slice(0, 4).map(p => { const d = p.days[k]; const c = d.st ? ST[d.st][2] : k < today ? '#b8452f' : 'var(--border)'; return `<i style="--c:${c};--p:${planColorP(p)}" class="${d.st ? 'st' : k < today ? 'ms' : ''}"></i>`; }).join('')}</span>` + shCellMini(k); };
  box.innerHTML = `<div class="pgToday card"><div class="pgTH"><b>${tk === today ? '📌 今天的進度' : '📌 ' + dayLabel(tk) + ' 的進度'}</b><span class="grow"></span>${todayL.length ? `<button class="btn sm pri" data-a="check" data-k="${tk}">✔ 確認${tk === today ? '今天' : '這天'}進度</button>` : ''}</div>
      ${todayL.length ? todayL.map(p => { const d = p.days[tk]; return `<div class="pgTR" data-p="${p.id}"><span class="pgPI" style="--c:${planColorP(p)}">${esc(p.icon || '📁')}</span><button class="grow pgTM" data-a="open"><b>${esc(p.name)}</b><small>${esc(d.plan || fmtQ(p, d.qty))}</small></button>
        <div class="pgQB">${['done', 'part', 'miss'].map(s => `<button class="${d.st === s ? 'on ' + s : ''}" data-q="${s}" aria-label="${ST[s][1]}">${ST[s][0]}</button>`).join('')}</div></div>`; }).join('') : `<div class="muted small" style="padding:.4rem 0">${live.length ? '這天沒有排進度' : '還沒有專案，按「＋ 新增專案」把工作或學習拆成每天的進度'}</div>`}</div>
    ${al.length ? `<div class="pgAl card"><b>🔔 進度提醒</b>${al.slice(0, 8).map(([i, t, id, a]) => `<button class="pgAR" data-p="${id}" data-a="${a || 'open'}"><span>${i}</span><span class="grow">${esc(t)}</span><span class="acDGo">›</span></button>`).join('')}</div>` : ''}
    ${calMonth(GV.ym[0], GV.ym[1], {sel: GV.day, cell, extra: 'pgCal'})}
    <div class="pgLg small muted"><span><i style="--c:#4f7a3a"></i>完成</span><span><i style="--c:#c98a2b"></i>部分</span><span><i style="--c:#b8452f"></i>沒完成／未確認</span><span><i style="--c:var(--border)"></i>預定</span></div>
    <div class="h3">專案（${live.length}）</div>${live.length ? live.map(projCard).join('') : '<div class="empty mealEmpty"><span class="big">📈</span>還沒有專案<br><span class="small">例如：讀完一本書 300 頁、兩週內寫完報告、準備證照考試</span></div>'}`;
}
const planColorP = p => p.color || (p.kind === 'study' ? '#3f6185' : '#a2613a');
function projCard(p) { const s = projStat(p), ps = PSTAT[s.st]; return `<button class="pjC card" data-p="${p.id}" data-a="open"><div class="pjH"><span class="pgPI" style="--c:${planColorP(p)}">${esc(p.icon || '📁')}</span><span class="grow"><b>${esc(p.name)}</b><small>${p.kind === 'study' ? '📚 學習' : '💼 工作'}・${p.start.slice(5).replace('-', '/')}–${p.end.slice(5).replace('-', '/')}${s.daysLeft && s.st !== 'done' ? '・剩 ' + s.daysLeft + ' 天' : ''}</small></span><span class="pjS" style="--c:${ps[2]}">${ps[0]} ${ps[1]}</span></div>
  <div class="pjBar"><i style="width:${s.pct}%;--c:${planColorP(p)}"></i><em style="left:${s.exp}%" title="今天應該到這裡"></em></div>
  <div class="pjF"><span><b>${Math.round(s.pct)}%</b>（${fmtQ(p, s.done)} / ${fmtQ(p, s.total)}）</span>${s.streak ? `<span>🔥 連續 ${s.streak} 天</span>` : ''}${s.fc && s.st !== 'done' ? `<span>預計 ${s.fc.slice(5).replace('-', '/')} 完成</span>` : ''}${focusMin(p.id) ? `<span>⏱ ${Math.round(focusMin(p.id) / 6) / 10} 小時</span>` : ''}</div></button>`; }
function initProg() {
  const box = $('#progBody'); calSwipe(box, GV, renderProg);
  box.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d],[data-q]'); if (!t) return; buzz(10);
    if (await calNavClick(t, GV, renderProg)) return; if (t.dataset.d) { GV.day = GV.day === t.dataset.d ? null : t.dataset.d; renderProg(); return; }
    const pr = t.closest('[data-p]'), p = pr && DB.projects.find(x => x.id === pr.dataset.p), tk = GV.day || ymd(new Date());
    if (t.dataset.q) { const d = p.days[tk]; if (t.dataset.q === 'part') { await checkIn(tk, p.id); } else { d.st = d.st === t.dataset.q ? null : t.dataset.q; d.at = Date.now(); if (d.st === 'done') d.act = null; saveProj(); buzz(d.st === 'done' ? 35 : 15); if (d.st === 'miss') await carryAsk(p, tk); } renderProg(); return; }
    const a = t.dataset.a; if (a === 'check') await checkIn(t.dataset.k); else if (a === 'open') await projDetail(p); else if (a === 'chk') await checkIn(projStat(p).unchecked[0], p.id);
    renderProg(); });
  $('#pjAdd').onclick = async () => { buzz(10); await editProj(); renderProg(); };
  $('#pjCheck').onclick = async () => { buzz(10); await checkIn(ymd(new Date())); renderProg(); };
  $('#pjFocus').onclick = () => { buzz(10); Focus.open(); };
  $('#pjMore').onclick = async () => { buzz(10); await projMore(); renderProg(); };
}

/* ---------- 新增／編輯專案 ---------- */
const PICONS = ['📁', '📚', '💼', '🧪', '🔬', '📝', '💻', '📊', '🎓', '🏋️', '🗂️', '📐', '🧾', '🎯', '✍️', '🧠', '📖', '🛠️'];
function editProj(src) { return new Promise(res => { const isNew = !src, t0 = new Date(), t1 = new Date(); t1.setDate(t1.getDate() + 13);
  const p = src ? JSON.parse(JSON.stringify(src)) : {id: 'j' + uid(), name: '', kind: 'study', icon: '📚', color: '', start: ymd(t0), end: ymd(t1), unit: '頁', total: 100, skip: 'off', tpl: '', checkAt: '', days: {}, ms: [], prio: 'mid', arch: false, t: Date.now()};
  let saved = false; const sh = sheet({title: isNew ? '新增專案' : '專案設定', full: true, foot: `${isNew ? '' : '<button class="btn danger" data-a="del" style="flex:0 0 auto">刪除</button>'}<button class="btn pri" data-a="ok">${isNew ? '建立並排好每天進度' : '儲存'}</button>`, onClose() { res(saved); }});
  const draw = () => { const n = projDays(p).length, per = n ? (+p.total || 0) / n : 0;
    sh.body.innerHTML = `<div class="fld2"><button class="tyC lg" data-a="icon" style="--c:${planColorP(p)}">${esc(p.icon)}</button><div class="field grow"><label>專案名稱</label><input id="pjN" value="${esc(p.name)}" placeholder="例如：讀完一本小說、寫完企劃書"></div></div>
      <div class="seg" data-seg="kind"><button data-v="study" class="${p.kind === 'study' ? 'on' : ''}">📚 學習</button><button data-v="work" class="${p.kind === 'work' ? 'on' : ''}">💼 工作</button></div>
      <div class="fld2" style="margin-top:.7rem"><button class="tpBtn" data-a="start"><small>開始</small><b>${dayLabel(p.start)}</b></button><button class="tpBtn" data-a="end"><small>截止</small><b>${dayLabel(p.end)}</b></button></div>
      <div class="fld2"><div class="field"><label>總量</label><input id="pjT" type="number" inputmode="decimal" value="${esc(p.total)}"></div><div class="field"><label>單位</label><button class="tpBtn wide" data-a="unit" style="min-height:2.9rem;justify-content:center"><b>${esc(p.unit)} ›</b></button></div></div>
      <div class="setR card col"><div class="t"><b>哪些日子要排進度</b><small>依「我的班表」可以避開休假日</small></div><div class="seg grid2" data-seg="skip">${SKIPS.map(([v, t]) => `<button data-v="${v}" class="${p.skip === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="pjPrev card">共 <b>${n}</b> 天，平均每天 <b>${fmtQ(p, per)}</b>${n ? `<small>例如第一天：${esc(planText(p, 0, !['小時', '%'].includes(p.unit) && Number.isInteger(+p.total) ? Math.ceil(per) : per))}</small>` : '<small style="color:var(--danger)">期間內沒有可以排的日子</small>'}</div>
      <div class="setR card col"><div class="t"><b>每天怎麼記錄進度</b><small>${{range: `像讀書頁數：填「第 幾–幾 ${esc(p.unit)}」`, count: `直接填今天做了幾 ${esc(p.unit)}`, pct: '拉進度條：今天完成目標的幾 %'}[recOf(p)]}</small></div><div class="seg" data-seg="rec">${REC.map(([v, t]) => `<button data-v="${v}" class="${recOf(p) === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="setR card"><div class="t"><b>每天確認進度的時間</b><small>${p.checkAt ? '這個專案在 ' + p.checkAt + ' 提醒' : '跟著設定頁（' + (S.progCheck || '21:00') + '）'}</small></div><button class="btn sm" data-a="chk">${p.checkAt || '預設'}</button></div>
      <div class="h3">🚩 里程碑</div>${(p.ms || []).map((m, i) => `<div class="msRow"><span>${m.date.slice(5).replace('-', '/')}</span><b class="grow">${esc(m.name)}</b><button class="ic" data-msd="${i}">✕</button></div>`).join('')}<button class="btn sm" data-a="ms">＋ 加里程碑</button>
      <div class="h3">顏色</div><div class="colG">${SH_COLORS.map(c => `<button class="${planColorP(p) === c ? 'on' : ''}" data-col="${c}" style="--c:${c}"></button>`).join('')}</div>`; };
  const sync = () => { const g = id => $(id, sh.body); if (g('#pjN')) p.name = g('#pjN').value.trim(); if (g('#pjT')) p.total = parseFloat(g('#pjT').value) || 0; };
  draw(); sh.body.addEventListener('change', () => { sync(); draw(); });
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; buzz(8); sync(); const d = b.dataset;
    if (b.closest('.seg')) { const k = b.closest('.seg').dataset.seg; p[k] = d.v; if (k === 'rec') { p.recSet = true; p.tpl = ''; } if (k === 'kind' && PICONS.slice(0, 3).includes(p.icon)) p.icon = d.v === 'study' ? '📚' : '💼'; }
    else if (d.col) p.color = d.col; else if (d.a === 'icon') { const v = await emojiPick(p.icon); if (v) p.icon = v; }
    else if (d.a === 'start' || d.a === 'end') { const k = await datePick(p[d.a]); if (k) { p[d.a] = k; if (p.end < p.start) p[d.a === 'start' ? 'end' : 'start'] = k; } }
    else if (d.a === 'chk') { const v = await timePick(p.checkAt || S.progCheck); if (v != null) p.checkAt = v; }
    else if (d.a === 'unit') { const u = await unitPick(p.unit); if (u) { p.unit = u; if (!p.recSet) p.rec = ''; } }
    else if (d.a === 'ms') { const k = await datePick(p.end); if (!k) return; const n = ((await askText('里程碑名稱', '', '例如：完成初稿、期中考')) || '').trim(); if (n) (p.ms = p.ms || []).push({id: uid(), date: k, name: n, done: false}); p.ms.sort((a, b) => a.date.localeCompare(b.date)); }
    else if (d.msd != null) p.ms.splice(+d.msd, 1); else return; draw(); });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); sync();
    if (b.dataset.a === 'del') { if (!await ask(`刪除專案「${p.name}」和所有進度紀錄？`, '刪除', true)) return; DB.projects = DB.projects.filter(x => x.id !== p.id); DB.plog = DB.plog.filter(x => x.pid !== p.id); saveProj(); saved = 'del'; sh.close(); return; }
    if (!p.name) { toast('請輸入專案名稱'); return; } if (!(p.total > 0)) { toast('總量要大於 0'); return; } if (!projDays(p).length) { toast('期間內沒有可以排的日子'); return; }
    const old = src && JSON.stringify([src.start, src.end, src.total, src.skip, src.unit, src.tpl, recOf(src)]), chg = !src || old !== JSON.stringify([p.start, p.end, p.total, p.skip, p.unit, p.tpl, recOf(p)]);
    if (chg) { if (!isNew && !await ask('期間、總量或排程方式改了，要從今天起重新平均分配剩下的進度嗎？（已確認的日子不變）', '重新分配', false, '只存設定')) { /* 只存設定 */ } else projPlan(p, isNew ? p.start : (ymd(new Date()) > p.start ? ymd(new Date()) : p.start)); }
    const i = DB.projects.findIndex(x => x.id === p.id); if (i >= 0) DB.projects[i] = p; else DB.projects.push(p); saveProj(); saved = true; sh.close(); if (isNew) toast(`✅ 已排好 ${projDays(p).length} 天的進度`); }); }); }

/* ---------- 每晚確認進度 ---------- */
/* 今天做了多少：頁數＝兩個框（第幾到第幾）、數量＝加減按鈕、進度條＝目標的幾 % */
const r1 = x => Math.round(x * 10) / 10;
function recBox(p, d, t) { const q = +d.qty || 0, m = recOf(p), u = esc(p.unit), act = t.act === '' || t.act == null ? (t.st === 'done' ? q : '') : +t.act;
  if (m === 'range') { const a0 = (d.a != null ? Math.floor(d.a) : 0) + 1; if (t.ra == null) { t.ra = a0; t.rb = act === '' ? '' : a0 + Math.max(0, Math.round(act)) - 1; }
    return `<div class="recBox"><label>今天做到</label><div class="rngIn">第<input type="number" inputmode="numeric" data-f="ra" value="${esc(t.ra)}">–<input type="number" inputmode="numeric" data-f="rb" value="${esc(t.rb)}" placeholder="${a0 + Math.round(q) - 1}">${u}</div><small class="recOut">${recOutTxt(p, d, t)}</small></div>`; }
  if (m === 'pct') { const pc = act === '' ? 0 : Math.round(Math.min(100, act / (q || 1) * 100));
    return `<div class="recBox"><label>完成目標的 <b class="recPc">${pc}%</b></label><input type="range" min="0" max="100" step="5" data-f="pct" value="${pc}"><small class="recOut">${recOutTxt(p, d, t)}</small></div>`; }
  return `<div class="recBox"><label>今天完成</label><div class="stepIn"><button data-step="-1">−</button><input type="number" inputmode="decimal" data-f="act" value="${esc(act)}" placeholder="${q}"><button data-step="1">＋</button><span>${u}</span></div><small class="recOut">${recOutTxt(p, d, t)}</small></div>`; }
function recOutTxt(p, d, t) { const q = +d.qty || 0, a = t.act === '' || t.act == null ? null : +t.act; return a == null ? `目標 ${fmtQ(p, q)}` : `${fmtQ(p, a)} / 目標 ${fmtQ(p, q)}${a >= q ? '・✅ 達成' : ''}`; }
function checkIn(k, only) { return new Promise(res => { k = k || ymd(new Date()); const L = projLive().filter(p => (p.days || {})[k] && (+p.days[k].qty || p.days[k].plan) && (!only || p.id === only));
  if (!L.length) { toast('這天沒有排進度'); res(); return; } const tmp = {}; L.forEach(p => { const d = p.days[k]; tmp[p.id] = {st: d.st || null, act: d.act != null ? d.act : '', note: d.note || '', carry: S.carry || 'spread'}; });
  const sh = sheet({title: '✔ 確認進度・' + dayLabel(k).slice(5), full: true, foot: '<button class="btn pri block" data-a="ok">儲存</button>', onClose() { res(); }});
  const draw = () => { sh.body.innerHTML = L.map(p => { const d = p.days[k], t = tmp[p.id]; return `<div class="ckC card" data-p="${p.id}"><div class="pjH"><span class="pgPI" style="--c:${planColorP(p)}">${esc(p.icon || '📁')}</span><span class="grow"><b>${esc(p.name)}</b><small>目標：${esc(d.plan || fmtQ(p, +d.qty || 0))}</small></span></div>
    <div class="ckB">${['done', 'part', 'miss'].map(s => `<button class="${t.st === s ? 'on ' + s : ''}" data-s="${s}"><i>${ST[s][0]}</i>${ST[s][1]}</button>`).join('')}</div>
    ${t.st === 'miss' ? '' : recBox(p, d, t)}
    ${t.st === 'part' || t.st === 'miss' ? `<div class="setR col" style="padding:.3rem 0"><div class="t"><small>沒做完的部分</small></div><div class="seg wrapSeg" data-c="1">${[['spread', '平均分到之後'], ['next', '加到下一天'], ['none', '不調整']].map(([v, n]) => `<button data-cv="${v}" class="${t.carry === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}
    <input data-f="note" value="${esc(t.note)}" placeholder="備註（遇到什麼困難、明天要注意…）" style="margin-top:.4rem"></div>`; }).join('') + '<div class="small muted">每晚的提醒時間可以在「設定 → 進度追蹤」調整。</div>'; };
  draw();
  sh.body.addEventListener('click', e => { const b = e.target.closest('[data-s],[data-cv]'); if (!b) return; buzz(12); const id = b.closest('[data-p]').dataset.p; if (b.dataset.s) { const t = tmp[id], q = +L.find(x => x.id === id).days[k].qty || 0; t.st = t.st === b.dataset.s ? null : b.dataset.s; t.ra = null; if (t.st === 'done') t.act = q; else if (t.st === 'miss') t.act = 0; else if (t.st === 'part' && +t.act >= q) t.act = ''; } else tmp[id].carry = b.dataset.cv; draw(); });
  const autoSt = (id, box) => { const t = tmp[id], p = L.find(x => x.id === id), d = p.days[k], q = +d.qty || 0; if (t.act === '' || t.act == null) return;
    const st = +t.act >= q ? 'done' : +t.act > 0 ? 'part' : 'miss'; if (st !== t.st) { t.st = st; draw(); return; }
    const o = $('.recOut', box); if (o) o.textContent = recOutTxt(p, d, t); };
  sh.body.addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; const box = e.target.closest('[data-p]'), id = box.dataset.p, t = tmp[id], p = L.find(x => x.id === id), d = p.days[k];
    if (f === 'note') { t.note = e.target.value; return; }
    if (f === 'ra' || f === 'rb') { t[f] = e.target.value; t.act = t.ra !== '' && t.rb !== '' ? Math.max(0, +t.rb - +t.ra + 1) : ''; }
    else if (f === 'pct') { t.act = r1((+d.qty || 0) * +e.target.value / 100); const pc = $('.recPc', box); if (pc) pc.textContent = e.target.value + '%'; }
    else t.act = e.target.value;
    clearTimeout(box._t); box._t = setTimeout(() => autoSt(id, box), f === 'pct' ? 300 : 900); });
  sh.body.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b) return; e.stopPropagation(); buzz(10); const box = b.closest('[data-p]'), id = box.dataset.p, t = tmp[id], p = L.find(x => x.id === id);
    const cur = t.act === '' || t.act == null ? 0 : +t.act; t.act = Math.max(0, r1(cur + +b.dataset.step * stepOf(p))); const i = $('[data-f=act]', box); if (i) i.value = t.act; autoSt(id, box); }, true);
  sh.foot.onclick = () => { buzz(30); L.forEach(p => { const d = p.days[k], t = tmp[p.id]; d.st = t.st; d.act = t.act === '' ? null : +t.act; d.note = t.note.trim(); d.at = Date.now(); if (d.st && d.st !== 'done' || (d.st === 'done' && d.act != null && d.act < d.qty)) carry(p, k, t.carry); });
    S.carry = (tmp[L[0].id] || {}).carry || S.carry; saveS(); saveProj(); sh.close(); const n = L.filter(p => p.days[k].st === 'done').length; toast(n === L.length ? '🎉 全部完成，辛苦了！' : `已記錄：完成 ${n}/${L.length}`); }; }); }
/* 沒做完的量要怎麼處理 */
function carry(p, k, how) { if (how === 'none') return; const d = p.days[k], left = Math.max(0, (+d.qty || 0) - dayDone(d)); if (left <= 0) return; const fut = projDays(p).filter(x => x > k && !(p.days[x] || {}).st);
  if (!fut.length) { const x = ymdDate(p.end); toast(`⚠️ ${p.name} 已經沒有之後的日子可以排，可以延長截止日`, 4000); return; }
  if (how === 'next') { const n = p.days[fut[0]] = p.days[fut[0]] || {qty: 0, plan: ''}; n.qty = Math.round(((+n.qty || 0) + left) * 10) / 10; n.plan = (n.plan ? n.plan + '＋' : '') + '補 ' + fmtQ(p, left); return; }
  const tomorrow = fut[0]; projPlan(p, tomorrow); }
async function carryAsk(p, k) { const v = await new Promise(r => { const sh = sheet({title: '沒完成的進度要怎麼辦？', onClose() { r(null); }}); sh.body.innerHTML = `<div class="spk c1">${[['spread', '平均分到之後的日子'], ['next', '全部加到下一天'], ['none', '先不調整']].map(([v, n]) => `<button data-v="${v}"><span>${n}</span></button>`).join('')}</div>`; sh.body.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { buzz(10); const x = b.dataset.v; sh.close(); r(x); } }; });
  if (v) { carry(p, k, v); saveProj(); } }

/* ---------- 專案詳細：統計、燃盡圖、每天進度、操作 ---------- */
function projDetail(p0) { return new Promise(res => { let p = p0; const sh = sheet({title: (p.icon || '') + ' ' + p.name, full: true, foot: '<button class="btn" data-a="set">⚙️ 設定</button><button class="btn" data-a="re">🔁 重排</button><button class="btn pri" data-a="rep">📤 報告</button>', onClose() { res(); }});
  const draw = () => { p = DB.projects.find(x => x.id === p0.id); if (!p) { sh.close(); return; } const s = projStat(p), ps = PSTAT[s.st], days = projDays(p), today = ymd(new Date());
    sh.body.innerHTML = `<div class="pjSt" style="--c:${ps[2]}"><span>${ps[0]}</span><b>${ps[1]}</b><small>${s.st === 'behind' || s.st === 'warn' ? `落後 ${fmtQ(p, s.due - s.done)}・之後每天要 ${fmtQ(p, s.need)}` : s.st === 'ahead' ? `超前 ${fmtQ(p, s.done - s.due)}` : s.st === 'late' ? `已過截止日，還差 ${fmtQ(p, s.total - s.done)}` : s.st === 'done' ? '恭喜完成！' : ''}</small></div>
      <div class="pjG"><div><small>完成</small><b>${Math.round(s.pct)}%</b><span>${fmtQ(p, s.done)} / ${fmtQ(p, s.total)}</span></div><div><small>應該到</small><b>${Math.round(s.exp)}%</b><span>${fmtQ(p, s.due)}</span></div><div><small>剩下</small><b>${s.daysLeft} 天</b><span>截止 ${p.end.slice(5).replace('-', '/')}</span></div>
        <div><small>預計完成</small><b>${s.fc ? s.fc.slice(5).replace('-', '/') : s.st === 'done' ? '✓' : '—'}</b><span>${s.fc && s.fc > p.end ? '⚠️ 會超過截止日' : '照目前速度'}</span></div><div><small>連續完成</small><b>🔥 ${s.streak}</b><span>天</span></div><div><small>專注時間</small><b>${Math.round(focusMin(p.id) / 6) / 10}</b><span>小時</span></div></div>
      <div class="h3">📉 燃盡圖</div><div class="card burn">${burnSvg(p, days)}</div>
      ${(p.ms || []).length ? `<div class="h3">🚩 里程碑</div>${p.ms.map((m, i) => `<button class="msRow ${m.done ? 'done' : ''}" data-ms="${i}"><span>${m.date.slice(5).replace('-', '/')}</span><b class="grow">${esc(m.name)}</b><i>${m.done ? '✅' : m.date < today ? '⚠️' : '⬜'}</i></button>`).join('')}` : ''}
      <div class="h3">每天的進度 <small class="muted" style="font-weight:600">點一天可以修改內容、數量或狀態</small></div>
      <div class="pdL">${days.map(k => { const d = (p.days || {})[k] || {}; const st = d.st ? ST[d.st] : null; return `<button class="pdR ${k === today ? 'tdy' : ''} ${!d.st && k < today && +d.qty ? 'unc' : ''}" data-k="${k}"><span class="pdD">${k.slice(5).replace('-', '/')}<small>週${MWD[ymdDate(k).getDay()]}</small></span><span class="grow"><b>${esc(d.plan || '—')}</b><small>${fmtQ(p, +d.qty || 0)}${d.st && d.st !== 'done' ? '・實際 ' + fmtQ(p, dayDone(d)) : ''}${d.note ? '・📝 ' + esc(d.note) : ''}${focusMin(p.id, k) ? '・⏱ ' + focusMin(p.id, k) + ' 分' : ''}</small></span><i class="pdS" style="--c:${st ? st[2] : 'var(--border)'}">${st ? st[0] : !d.st && k < today && +d.qty ? '？' : ''}</i></button>`; }).join('')}</div>
      <div class="row wrap" style="gap:.5rem;margin-top:1rem"><button class="btn grow" data-a="focus">⏱ 專注計時</button><button class="btn grow" data-a="ext">📅 延長截止日</button><button class="btn grow" data-a="arch">${p.arch ? '📤 取消封存' : '📦 封存'}</button></div>`; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-k],[data-a],[data-ms]'); if (!b) return; buzz(10); const d = b.dataset;
    if (d.k) await dayEditP(p, d.k); else if (d.ms != null) { p.ms[+d.ms].done = !p.ms[+d.ms].done; saveProj(); if (p.ms[+d.ms].done) buzz(35); }
    else if (d.a === 'focus') Focus.open(p.id); else if (d.a === 'ext') { const k = await datePick(p.end); if (k && k > p.end) { p.end = k; if (await ask('截止日延長了，要把剩下的進度重新平均分配嗎？', '重新分配', false, '不用')) projPlan(p, ymd(new Date()) > p.start ? ymd(new Date()) : p.start); saveProj(); } }
    else if (d.a === 'arch') { p.arch = !p.arch; saveProj(); toast(p.arch ? '📦 已封存（可在「更多 → 已封存」找到）' : '已取消封存'); } draw(); });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); const a = b.dataset.a;
    if (a === 'set') { const r = await editProj(p); if (r === 'del') { sh.close(); return; } } else if (a === 're') { if (await ask('從今天起，把還沒完成的量平均分配到剩下的日子？（已確認的日子不變，手動改過的文字會保留）', '重新排程')) { projPlan(p, ymd(new Date()) > p.start ? ymd(new Date()) : p.start); saveProj(); toast('🔁 已重新排程'); } }
    else if (a === 'rep') report(p); draw(); }); }); }
function dayEditP(p, k) { return new Promise(res => { const d = p.days[k] = p.days[k] || {qty: 0, plan: ''}; const sh = sheet({title: dayLabel(k) + '・' + p.name, foot: '<button class="btn pri block" data-a="ok">儲存</button>', onClose() { saveProj(); res(); }});
  sh.body.innerHTML = `<div class="field"><label>這天要做到</label><input id="dpP" value="${esc(d.plan || '')}"></div><div class="fld2"><div class="field"><label>預定量（${esc(p.unit)}）</label><input id="dpQ" type="number" inputmode="decimal" value="${esc(d.qty || 0)}"></div><div class="field"><label>實際完成</label><input id="dpA" type="number" inputmode="decimal" value="${d.act == null ? '' : esc(d.act)}" placeholder="選填"></div></div>
    <div class="ckB">${['done', 'part', 'miss'].map(s => `<button class="${d.st === s ? 'on ' + s : ''}" data-s="${s}"><i>${ST[s][0]}</i>${ST[s][1]}</button>`).join('')}</div><input id="dpN" value="${esc(d.note || '')}" placeholder="備註" style="margin-top:.6rem">`;
  sh.body.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; buzz(12); d.st = d.st === b.dataset.s ? null : b.dataset.s; $$('[data-s]', sh.body).forEach(x => x.className = d.st === x.dataset.s ? 'on ' + x.dataset.s : ''); };
  sh.foot.onclick = () => { const pl = $('#dpP', sh.body).value.trim(); if (pl !== (d.plan || '')) d.manual = true; d.plan = pl; d.qty = parseFloat($('#dpQ', sh.body).value) || 0; const a = $('#dpA', sh.body).value; d.act = a === '' ? null : +a; d.note = $('#dpN', sh.body).value.trim(); if (d.st) d.at = Date.now(); sh.close(); }; }); }
/* 燃盡圖：灰線＝預定剩餘量，彩色＝實際剩餘量 */
function burnSvg(p, days) { if (!days.length) return ''; const W = 320, H = 150, pl = 30, pb = 18, T = +p.total || 1, today = ymd(new Date()); let pr = T, ac = T; const P = [], A = [];
  days.forEach((k, i) => { const d = (p.days || {})[k] || {}; pr -= +d.qty || 0; P.push([i, Math.max(0, pr)]); if (k <= today) { ac -= dayDone(d); A.push([i, Math.max(0, ac)]); } });
  const X = i => pl + (W - pl - 6) * (i + 1) / days.length, Y = v => 6 + (H - pb - 6) * (1 - v / T), path = L => 'M' + pl + ',' + Y(T) + ' ' + L.map(([i, v]) => 'L' + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const ti = days.indexOf(today); return `<svg viewBox="0 0 ${W} ${H}" class="burnS"><line x1="${pl}" y1="${Y(0)}" x2="${W - 6}" y2="${Y(0)}" class="ax"/><line x1="${pl}" y1="6" x2="${pl}" y2="${Y(0)}" class="ax"/><text x="${pl - 4}" y="${Y(T) + 4}" text-anchor="end">${Math.round(T)}</text><text x="${pl - 4}" y="${Y(0)}" text-anchor="end">0</text>
    <text x="${pl}" y="${H - 3}">${days[0].slice(5).replace('-', '/')}</text><text x="${W - 6}" y="${H - 3}" text-anchor="end">${days[days.length - 1].slice(5).replace('-', '/')}</text>
    ${ti >= 0 ? `<line x1="${X(ti)}" y1="6" x2="${X(ti)}" y2="${Y(0)}" class="td"/>` : ''}<path d="${path(P)}" class="pl"/>${A.length ? `<path d="${path(A)}" class="ac" style="stroke:${planColorP(p)}"/>` : ''}</svg><div class="burnLg small muted"><span><i class="lgP"></i>預定剩餘</span><span><i style="background:${planColorP(p)}"></i>實際剩餘</span></div>`; }
/* 週報／專案報告（複製或分享） */
function report(p) { const L = p ? [p] : projLive(), today = new Date(), wk = Array.from({length: 7}, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 6 + i); return ymd(d); });
  const txt = `📈 ${p ? '專案報告' : '本週進度報告'}（${wk[0].slice(5).replace('-', '/')}–${wk[6].slice(5).replace('-', '/')}）\n` + L.map(p => { const s = projStat(p), D = p.days || {}; const wd = wk.filter(k => D[k] && +D[k].qty), ok = wd.filter(k => D[k].st === 'done').length;
    return `\n${p.icon || ''} ${p.name}：${PSTAT[s.st][1]}・${Math.round(s.pct)}%（${fmtQ(p, s.done)}/${fmtQ(p, s.total)}）\n　本週完成 ${ok}/${wd.length} 天${focusMin(p.id) ? '・專注 ' + Math.round(wk.reduce((t, k) => t + focusMin(p.id, k), 0)) + ' 分鐘' : ''}\n　截止 ${p.end}${s.fc ? '・預計 ' + s.fc + ' 完成' : ''}${wd.filter(k => D[k].note).map(k => `\n　📝 ${k.slice(5)} ${D[k].note}`).join('')}`; }).join('\n');
  const sh = sheet({title: '📤 進度報告', foot: '<button class="btn" data-a="copy">📋 複製</button><button class="btn pri" data-a="share">📤 分享</button>'}); sh.body.innerHTML = `<pre class="repT">${esc(txt)}</pre>`;
  sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); if (b.dataset.a === 'copy') copyText(txt); else if (IS_APP && NB.share) NB.share(txt); else if (navigator.share) navigator.share({text: txt}).catch(() => {}); else copyText(txt); }; }
function projMore() { return new Promise(res => { const sh = sheet({title: '更多', onClose() { res(); }}); const ar = DB.projects.filter(p => p.arch);
  sh.body.innerHTML = `<button class="setR card" data-a="rep" style="width:100%;text-align:left"><span class="gRi">📤</span><div class="t"><b>本週進度報告</b><small>所有專案，複製或分享</small></div><span class="chev">›</span></button>
    <button class="setR card" data-a="chk" style="width:100%;text-align:left"><span class="gRi">📝</span><div class="t"><b>補確認之前的進度</b><small>${projLive().reduce((n, p) => n + projStat(p).unchecked.length, 0)} 天還沒確認</small></div><span class="chev">›</span></button>
    <div class="h3">📦 已封存（${ar.length}）</div>${ar.map(projCard).join('') || '<div class="muted small">沒有封存的專案</div>'}`;
  sh.body.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const a = b.dataset.a;
    if (a === 'rep') report(); else if (a === 'chk') { const L = projLive().flatMap(p => projStat(p).unchecked).sort(); if (L.length) { sh.close(); await checkIn(L[0]); } else toast('都確認過了 👍'); } else if (a === 'open') { await projDetail(DB.projects.find(p => p.id === b.dataset.p)); sh.close(); } }; }); }

/* ---------- 專注計時（番茄鐘）：時間到通知，分鐘數記到專案 ---------- */
const Focus = {
  open(pid) { const live = projLive(); if (this.st) { this.view(); return; } let sel = pid || (live[0] || {}).id, min = S.focusMin || 25;
    const sh = sheet({title: '⏱ 專注計時', foot: '<button class="btn pri block" data-a="go">開始專注</button>'});
    const draw = () => { sh.body.innerHTML = `<div class="h3" style="margin-top:0">記到哪個專案</div><div class="chipRow">${live.map(p => `<button class="chip ${sel === p.id ? 'on' : ''}" data-p="${p.id}">${esc(p.icon || '')} ${esc(p.name)}</button>`).join('')}<button class="chip ${!sel ? 'on' : ''}" data-p="">不記錄</button></div>
      <div class="h3">時間</div><div class="napG">${[15, 25, 30, 45, 50, 60, 90, 120].map(m => `<button class="${min === m ? 'on' : ''}" data-m="${m}"><b>${m}</b><small>分鐘</small></button>`).join('')}</div>`; };
    draw(); sh.body.onclick = e => { const b = e.target.closest('[data-p],[data-m]'); if (!b) return; buzz(8); if (b.dataset.m) min = +b.dataset.m; else sel = b.dataset.p; draw(); };
    sh.foot.onclick = () => { buzz(30); S.focusMin = min; saveS(); sh.close(); this.st = {pid: sel, min, end: Date.now() + min * 60000, start: Date.now()}; S.focus = this.st; saveS(); dataChanged(); this.view(); }; },
  view() { const s = this.st; if (!s) return; const p = DB.projects.find(x => x.id === s.pid); const sh = sheet({title: '⏱ 專注中' + (p ? '・' + p.name : ''), foot: '<button class="btn" data-a="stop">結束並記錄</button><button class="btn danger" data-a="x" style="flex:0 0 auto">放棄</button>', onClose() { clearInterval(t); }});
    const tick = () => { const left = Math.max(0, s.end - Date.now()), m = Math.floor(left / 60000), sec = Math.floor(left % 60000 / 1000), pct = 1 - left / (s.min * 60000);
      sh.body.innerHTML = `<div class="fcRing"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" style="stroke-dashoffset:${(326.7 * (1 - pct)).toFixed(1)}"/></svg><b>${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}</b><small>${s.min} 分鐘</small></div><div class="small muted" style="text-align:center">可以關掉畫面，時間到會通知你</div>`;
      if (!left) { clearInterval(t); this.finish(true); sh.close(); } };
    const t = setInterval(tick, 1000); tick();
    sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(15); clearInterval(t); if (b.dataset.a === 'stop') this.finish(false); else { this.st = null; S.focus = null; saveS(); dataChanged(); } sh.close(); }; },
  finish(full) { const s = this.st; if (!s) return; this.st = null; S.focus = null; saveS(); const min = Math.round((Math.min(Date.now(), s.end) - s.start) / 60000); if (s.pid && min > 0) { DB.plog.push({pid: s.pid, k: ymd(new Date(s.start)), min, at: Date.now()}); saveProj(); }
    dataChanged(); buzz(80); toast(full ? `🎉 專注 ${min} 分鐘完成！` : `已記錄 ${min} 分鐘`, 3500); if (curTab === 'Prog') renderProg(); },
  resume() { if (S.focus && S.focus.end) { this.st = S.focus; if (Date.now() >= this.st.end) this.finish(true); } }
};
