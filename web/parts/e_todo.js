/* ============================================================
   代辦事項：日期、提醒時間、提醒方式（可複選、自動擋掉衝突）、條列清單或文字、完成／延期、月曆看過往紀錄
   ============================================================ */
const saveTodos = debounce(() => { IDB.put('kv', 'todos', DB.todos).catch(saveErr); dataChanged(); }, 150);
const MODES = [['vib', '📳', '震動提醒', '只震動'], ['vibn', '📳', '震動＋通知', '震動＋通知，不響'], ['notif', '🔔', '通知', '通知＋響鈴'], ['full', '🖥️', '全螢幕', '鎖定畫面也跳出']];
const MODE_GROUP = ['vib', 'vibn', 'notif'];   /* 這三個是「怎麼提醒」，只能選一個；全螢幕可以和任何一個一起用 */
const modeIcons = L => (L || []).map(m => (MODES.find(x => x[0] === m) || [])[1] || '').join('');
const modeTxt = L => (L || []).map(m => (MODES.find(x => x[0] === m) || [])[2]).filter(Boolean).join('＋') || '不提醒';
/* 勾選提醒方式：回傳 [新的清單, 說明]。震動＝不響鈴，所以和「通知（響鈴）」互斥；「震動提醒」和「震動＋通知」重複，也只能留一個 */
function modeToggle(L, m) { L = (L || []).slice(); if (L.includes(m)) return [L.filter(x => x !== m), ''];
  let why = ''; if (MODE_GROUP.includes(m)) { const old = L.filter(x => MODE_GROUP.includes(x)); if (old.length) { why = m === 'notif' ? '「通知」會響鈴，和震動（不響鈴）不能同時選，已改成「通知」' : old.includes('notif') ? '選了震動就代表不響鈴，已取消會響鈴的「通知」' : '「震動提醒」和「震動＋通知」只能選一個'; L = L.filter(x => !MODE_GROUP.includes(x)); } }
  L.push(m); return [L, why]; }
function modeBlocked(L, m) { if (L.includes(m) || !MODE_GROUP.includes(m)) return ''; const o = L.find(x => MODE_GROUP.includes(x)); if (!o) return ''; return '會取代目前選項'; }
const todoAt = t => t.time ? new Date(t.date + 'T' + t.time + ':00').getTime() : null;
const todoProg = t => t.type === 'list' ? [(t.items || []).filter(i => i.done).length, (t.items || []).length] : null;
const todoTitle = t => t.title || (t.type === 'list' ? ((t.items || [])[0] || {}).t : String(t.text || '').split('\n')[0]) || '（未命名代辦）';
const isOverdue = t => !t.done && (t.date < ymd(new Date()) || (t.date === ymd(new Date()) && t.time && todoAt(t) < Date.now()));

const TV = {ym: null, day: null, showDone: true};
function renderTodo() { const box = $('#todoBody'); if (!box) return; const now = new Date(), today = ymd(now); if (!TV.ym) TV.ym = [now.getFullYear(), now.getMonth()];
  const [Y, Mo] = TV.ym, pre = `${Y}-${String(Mo + 1).padStart(2, '0')}`, mon = DB.todos.filter(t => t.date.startsWith(pre)), over = DB.todos.filter(isOverdue);
  const tdy = DB.todos.filter(t => t.date === today); $('#todoSub').textContent = `今天 ${tdy.length} 件・未完成 ${tdy.filter(t => !t.done).length}${over.length ? '・逾期 ' + over.length : ''}`;
  const cell = k => { const L = DB.todos.filter(t => t.date === k); if (!L.length) return shCellMini(k); const n = L.filter(t => !t.done).length, od = L.some(isOverdue);
    return `<em class="tdN ${n ? od ? 'od' : '' : 'ok'}">${n ? n + ' 件' : '✓'}</em>` + shCellMini(k); };
  const L = (TV.day ? mon.filter(t => t.date === TV.day) : mon).filter(t => TV.showDone || !t.done).sort((a, b) => a.date.localeCompare(b.date) || (a.done - b.done) || String(a.time || '99').localeCompare(String(b.time || '99')));
  const days = []; L.forEach(t => { let g = days.find(x => x.d === t.date); if (!g) days.push(g = {d: t.date, L: []}); g.L.push(t); });
  box.innerHTML = `${over.length ? `<button class="odBar card" data-a="over"><span>⚠️</span><span class="grow"><b>逾期未完成 ${over.length} 件</b><small>${over.slice(0, 3).map(t => esc(todoTitle(t))).join('、')}</small></span><span class="acDGo">處理 ›</span></button>` : ''}
    ${calMonth(Y, Mo, {sel: TV.day, cell, extra: 'tdCal'})}
    ${lunarStrip()}
    ${TV.day ? `<div class="dayBar2"><b>📅 只看 ${dayLabel(TV.day)}</b>${dayInfoLine(TV.day)}<div><button class="btn sm" data-a="add">＋ 這天新增</button><button class="btn sm" data-a="all">看整個月</button></div></div>` : ''}
    ${days.map(g => `<div class="acDay"><span>${dayLabel(g.d)}${g.d === today ? '・今天' : ''}</span><b class="${g.L.every(t => t.done) ? 'pos' : ''}">${g.L.filter(t => t.done).length}/${g.L.length}</b></div>${g.L.map(todoCard).join('')}`).join('')
      || `<div class="empty mealEmpty"><span class="big">📝</span>${TV.day ? '這天' : '這個月'}沒有代辦<br><span class="small">按上面的「＋ 新增代辦」</span></div>`}`;
}
/* 月曆格子裡的小班別點 */
const shCellMini = k => { const t = shiftOf(k); return t ? `<i class="shD" style="--c:${t.color}" title="${esc(t.name)}"></i>` : ''; };
function todoCard(t) { const p = todoProg(t), od = isOverdue(t);
  return `<div class="tdR card ${t.done ? 'done' : ''} ${od ? 'od' : ''}" data-id="${t.id}"><button class="tdChk" data-a="done" aria-label="完成">${t.done ? '✓' : ''}</button>
    <button class="tdMain" data-a="edit"><b>${esc(todoTitle(t))}</b><small>${t.time ? '🕒 ' + t.time + '・' : ''}${modeIcons(t.modes) ? modeIcons(t.modes) + '・' : ''}${p ? `☑️ ${p[0]}/${p[1]}` : t.text && t.title ? esc(String(t.text).slice(0, 24)) : ''}${(t.post || []).length ? '・⏩ 延期 ' + t.post.length + ' 次' : ''}${t.done && t.doneAt ? '・完成於 ' + new Date(t.doneAt).toLocaleString('zh-TW', {hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'}) : ''}</small>
    ${p && p[1] ? `<span class="tdBar"><i style="width:${Math.round(p[0] / p[1] * 100)}%"></i></span>` : ''}</button>${t.done ? '' : '<button class="btn sm" data-a="post">⏩ 延期</button>'}</div>`; }
function initTodo() {
  const box = $('#todoBody'); calSwipe(box, TV, renderTodo);
  box.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d]'); if (!t) return; buzz(10);
    if (await calNavClick(t, TV, () => { TV.day = null; renderTodo(); })) return;
    if (t.dataset.d) { TV.day = TV.day === t.dataset.d ? null : t.dataset.d; renderTodo(); return; }
    const a = t.dataset.a, row = t.closest('.tdR'), td = row && DB.todos.find(x => x.id === row.dataset.id);
    if (a === 'all') TV.day = null; else if (a === 'add') await editTodo(null, TV.day); else if (a === 'over') await overdueSheet();
    else if (a === 'done') { todoDone(td, !td.done); } else if (a === 'edit') await editTodo(td); else if (a === 'post') await postponeTodo(td);
    renderTodo(); });
  $('#tdAdd').onclick = async () => { buzz(10); await editTodo(null, TV.day); renderTodo(); };
  $('#tdToday').onclick = () => { buzz(10); const n = new Date(); TV.ym = [n.getFullYear(), n.getMonth()]; TV.day = ymd(n); renderTodo(); };
  $('#tdFind').onclick = () => { buzz(10); searchSheet(); };
  $('#tdDone').onclick = () => { buzz(10); TV.showDone = !TV.showDone; $('#tdDone').textContent = TV.showDone ? '✓ 隱藏' : '✓ 顯示'; renderTodo(); };
}
function todoDone(t, v) { t.done = v; t.doneAt = v ? Date.now() : 0; if (v && t.type === 'list') (t.items || []).forEach(i => i.done = true); saveTodos(); buzz(v ? 30 : 10); if (v) toastUndo('✅ 完成「' + todoTitle(t) + '」', () => { t.done = false; t.doneAt = 0; saveTodos(); renderTodo(); }); }

function editTodo(src, day) { return new Promise(res => { const isNew = !src; const t = src ? JSON.parse(JSON.stringify(src)) : {id: 't' + uid(), date: day || ymd(new Date()), time: '', modes: ['notif'], type: 'list', title: '', text: '', items: [], done: false, post: [], t: Date.now()};
  let saved = false; const sh = sheet({title: isNew ? '新增代辦' : '編輯代辦', full: true, foot: `${isNew ? '' : '<button class="btn danger" data-a="del">刪除</button>'}${isNew ? '' : `<button class="btn" data-a="post">延期</button><button class="btn ${t.done ? '' : 'olive'}" data-a="done">${t.done ? '未完成' : '完成'}</button>`}<button class="btn pri" data-a="ok">儲存</button>`, onClose() { res(saved); }});
  let why = '';
  const draw = () => { sh.body.innerHTML = `<div class="fld2"><button class="tpBtn" data-a="date"><small>日期</small><b>${dayLabel(t.date)}</b></button><button class="tpBtn" data-a="time"><small>提醒時間</small><b>${t.time || '不提醒'}</b></button></div>
    <div class="h3">提醒方式 <small class="muted" style="font-weight:600">可以複選</small></div>
    <div class="modeG ${t.time ? '' : 'dis'}">${MODES.map(([id, ic, n, d]) => { const on = t.modes.includes(id), bl = modeBlocked(t.modes, id); return `<button class="${on ? 'on' : ''} ${bl ? 'blk' : ''}" data-m="${id}"><i>${on ? '☑' : '☐'}</i><span><b>${ic} ${n}</b><small>${bl ? '⚠️ ' + bl : d}</small></span></button>`; }).join('')}</div>
    <div class="small ${why ? '' : 'muted'}" style="margin:.35rem 0 .2rem;${why ? 'color:var(--danger);font-weight:700' : ''}">${why || (t.time ? '目前：' + modeTxt(t.modes) : '先設定提醒時間，才會在那個時間提醒你')}</div>
    ${t.time && t.modes.length ? '<button class="btn sm" data-a="tst" style="margin:.3rem 0 .2rem">🧪 30 秒後測試這個提醒方式</button>' : ''}
    <div class="field" style="margin-top:.7rem"><label>標題</label><input id="tdTi" value="${esc(t.title)}" placeholder="例如：交月報、買牛奶"></div>
    <div class="seg" data-seg="type"><button data-v="list" class="${t.type === 'list' ? 'on' : ''}">☑️ 條列清單</button><button data-v="text" class="${t.type === 'text' ? 'on' : ''}">📝 直接寫內容</button></div>
    ${t.type === 'list' ? listEditor('it', t.items, '新增一項，按 Enter') : `<textarea id="tdTx" rows="7" placeholder="寫下要做的事…" style="margin-top:.6rem">${esc(t.text)}</textarea>`}
    ${(t.post || []).length ? `<div class="h3">延期紀錄</div><div class="postL">${t.post.slice().reverse().map(p => `<div>⏩ ${esc(p.from)} → <b>${esc(p.to)}</b><small>${new Date(p.at).toLocaleDateString('zh-TW')}</small></div>`).join('')}</div>` : ''}`;
    bindList(sh.body, 'it', t.items, () => { sync(); draw(); }); };
  const sync = () => { const a = $('#tdTi', sh.body), b = $('#tdTx', sh.body); if (a) t.title = a.value.trim(); if (b) t.text = b.value; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b || b.closest('.lsEd')) return; buzz(8); sync(); const d = b.dataset;
    if (d.m) { if (!t.time) { const v = await timePick(''); if (!v) return; t.time = v; } const r = modeToggle(t.modes, d.m); t.modes = r[0]; why = r[1]; if (why) buzz(30); draw(); return; }
    why = ''; if (b.closest('[data-seg="type"]')) { if (d.v === 'list' && t.type === 'text' && t.text.trim() && !t.items.length) t.items = t.text.split('\n').map(x => x.trim()).filter(Boolean).map(x => ({t: x, done: false}));
      else if (d.v === 'text' && t.type === 'list' && !t.text.trim() && t.items.length) t.text = t.items.map(i => (i.done ? '✓ ' : '・') + i.t).join('\n'); t.type = d.v; }
    else if (d.a === 'tst') { testRemind(t.modes, 30, todoTitle(t)); return; }
    else if (d.a === 'date') { const k = await datePick(t.date); if (k) t.date = k; } else if (d.a === 'time') { const v = await timePick(t.time); if (v != null) t.time = v; if (!t.time) t.modes = t.modes.length ? t.modes : ['notif']; } else return;
    draw(); });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); sync(); const a = b.dataset.a;
    if (a === 'del') { if (!await ask('刪除這個代辦？', '刪除', true)) return; const i = DB.todos.findIndex(x => x.id === t.id), old = DB.todos.splice(i, 1)[0]; saveTodos(); saved = true; sh.close(); toastUndo('已刪除代辦', () => { DB.todos.push(old); saveTodos(); renderTodo(); }); return; }
    if (!t.title && !t.text.trim() && !t.items.length) { toast('寫點內容吧'); return; }
    if (t.time && !t.modes.length) { toast('請至少選一種提醒方式，或把提醒時間清除'); return; }
    if (a === 'done') { t.done = !t.done; t.doneAt = t.done ? Date.now() : 0; if (t.done && t.type === 'list') t.items.forEach(i => i.done = true); }
    if (a === 'post') { const r = await postponeAsk(t); if (!r) return; }
    const i = DB.todos.findIndex(x => x.id === t.id); if (i >= 0) DB.todos[i] = t; else DB.todos.push(t); saveTodos(); saved = true; sh.close();
    if (a === 'ok' && t.time && todoAt(t) > Date.now()) { toast(`🔔 ${whenTxt(todoAt(t))}・${modeTxt(t.modes)}`); needNotif(); } else if (a === 'done' && t.done) buzz(30); }); }); }
/* 條列清單編輯器（代辦、計劃、注意事項共用）：打勾、改字、刪除、拖曳排序 */
function listEditor(k, L, ph) { return `<div class="lsEd" data-ls="${k}"><div class="lsL">${L.map((x, i) => `<div class="lsR ${x.done ? 'done' : ''}" data-i="${i}"><span class="grip"></span><button class="lsC" data-la="chk">${x.done ? '✓' : ''}</button><input class="grow" value="${esc(x.t)}" data-la="txt"><button class="ic" data-la="rm">✕</button></div>`).join('')}</div>
  <div class="lsAdd"><input placeholder="${esc(ph || '新增一項')}" data-la="new" enterkeyhint="done"><button class="btn sm" data-la="add">＋</button></div></div>`; }
function bindList(root, k, L, redraw) { const box = root.querySelector(`[data-ls="${k}"]`); if (!box || box.dataset.b) return; box.dataset.b = 1;
  const add = () => { const i = box.querySelector('[data-la="new"]'), v = i.value.trim(); if (!v) return; v.split('\n').map(x => x.trim()).filter(Boolean).forEach(x => L.push({t: x, done: false})); redraw(); setTimeout(() => { const n = root.querySelector(`[data-ls="${k}"] [data-la="new"]`); if (n) n.focus(); }, 30); };
  box.addEventListener('click', e => { const b = e.target.closest('[data-la]'); if (!b) return; const a = b.dataset.la, r = b.closest('.lsR'), i = r ? +r.dataset.i : -1;
    if (a === 'chk') { buzz(12); L[i].done = !L[i].done; r.classList.toggle('done', L[i].done); b.textContent = L[i].done ? '✓' : ''; } else if (a === 'rm') { buzz(10); L.splice(i, 1); redraw(); } else if (a === 'add') { buzz(10); add(); } });
  box.addEventListener('input', e => { const b = e.target; if (b.dataset.la === 'txt') L[+b.closest('.lsR').dataset.i].t = b.value; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.dataset.la === 'new') { e.preventDefault(); add(); } });
  box.addEventListener('paste', e => { if (e.target.dataset.la !== 'new') return; const t = (e.clipboardData || {}).getData && e.clipboardData.getData('text'); if (t && t.includes('\n')) { e.preventDefault(); e.target.value = t; add(); } });
  sortable(box.querySelector('.lsL'), {item: '.lsR', handle: '.grip', handleOnly: true, onSort(f, t) { moveItem(L, f, t); redraw(); }}); }

/* 延期：快速選項或自己選日期時間 */
function postponeAsk(t) { return new Promise(res => { let ok = false; const sh = sheet({title: '⏩ 延期到什麼時候？', onClose() { res(ok); }}); const at = todoAt(t) || Date.now();
  const opts = [['+10', '10 分鐘後'], ['+30', '30 分鐘後'], ['+60', '1 小時後'], ['tm', '明天同一時間'], ['tm9', '明天早上 9:00'], ['wk', '下週同一天'], ['pick', '📅 自己選日期時間']];
  sh.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">原本：${dayLabel(t.date)}${t.time ? ' ' + t.time : ''}</div><div class="spk c2">${opts.map(([v, n]) => `<button data-v="${v}"><span>${n}</span></button>`).join('')}</div>`;
  sh.body.onclick = async e => { const b = e.target.closest('[data-v]'); if (!b) return; buzz(12); const v = b.dataset.v, from = t.date + (t.time ? ' ' + t.time : ''); let d = new Date(Math.max(at, Date.now())), date, time = t.time;
    if (v[0] === '+') { d = new Date(Date.now() + +v.slice(1) * 60000); date = ymd(d); time = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    else if (v === 'tm' || v === 'tm9') { const x = ymdDate(t.date) < ymdDate(ymd(new Date())) ? new Date() : ymdDate(t.date); x.setDate(x.getDate() + 1); date = ymd(x); if (v === 'tm9') time = '09:00'; }
    else if (v === 'wk') { const x = ymdDate(t.date); x.setDate(x.getDate() + 7); date = ymd(x); }
    else { const k = await datePick(t.date); if (!k) return; const tm = await timePick(t.time || '09:00'); date = k; if (tm != null) time = tm; }
    t.date = date; t.time = time; if (time && !t.modes.length) t.modes = ['notif']; (t.post = t.post || []).push({from, to: date + (time ? ' ' + time : ''), at: Date.now()}); ok = true; sh.close(); toast('⏩ 延到 ' + dayLabel(date).slice(5) + (time ? ' ' + time : '')); }; }); }
async function postponeTodo(t) { if (await postponeAsk(t)) saveTodos(); }
function overdueSheet() { return new Promise(res => { const sh = sheet({title: '⚠️ 逾期未完成', full: true, foot: '<button class="btn" data-a="allTm">全部延到明天</button><button class="btn olive" data-a="allDone">全部完成</button>', onClose() { res(); }});
  const draw = () => { const L = DB.todos.filter(isOverdue).sort((a, b) => a.date.localeCompare(b.date)); sh.body.innerHTML = L.map(todoCard).join('') || '<div class="empty"><span class="big">🎉</span>沒有逾期的代辦了</div>'; };
  draw(); sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const r = b.closest('.tdR'), t = r && DB.todos.find(x => x.id === r.dataset.id);
    if (b.dataset.a === 'done') todoDone(t, true); else if (b.dataset.a === 'post') await postponeTodo(t); else if (b.dataset.a === 'edit') await editTodo(t); draw(); });
  sh.foot.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(15); const L = DB.todos.filter(isOverdue);
    if (b.dataset.a === 'allDone') L.forEach(t => { t.done = true; t.doneAt = Date.now(); }); else { const d = new Date(); d.setDate(d.getDate() + 1); L.forEach(t => { (t.post = t.post || []).push({from: t.date + (t.time ? ' ' + t.time : ''), to: ymd(d) + (t.time ? ' ' + t.time : ''), at: Date.now()}); t.date = ymd(d); }); }
    saveTodos(); draw(); }; }); }
/* 搜尋：代辦、計劃、專案 */
function searchSheet() { const sh = sheet({title: '🔍 搜尋', full: true}); sh.body.innerHTML = '<div class="searchBox"><input id="sq" type="search" placeholder="搜尋代辦、計劃、專案…"></div><div id="sqR" style="margin-top:.8rem"></div>';
  const run = () => { const q = $('#sq', sh.body).value.trim().toLowerCase(); if (!q) { $('#sqR', sh.body).innerHTML = ''; return; } const hit = s => String(s || '').toLowerCase().includes(q);
    const T = DB.todos.filter(t => hit(t.title) || hit(t.text) || (t.items || []).some(i => hit(i.t))).slice(0, 40), P = DB.plans.filter(p => hit(p.title) || hit(p.loc) || hit(p.text) || hit(p.ntext) || (p.items || []).some(i => hit(i.t))).slice(0, 40), J = DB.projects.filter(p => hit(p.name) || Object.values(p.days || {}).some(d => hit(d.plan) || hit(d.note)));
    $('#sqR', sh.body).innerHTML = (T.length ? '<div class="h3">代辦</div>' + T.map(t => `<button class="sqI card" data-t="${t.id}"><b>${esc(todoTitle(t))}</b><small>${dayLabel(t.date)}${t.done ? '・✅' : ''}</small></button>`).join('') : '') + (P.length ? '<div class="h3">計劃</div>' + P.map(p => `<button class="sqI card" data-p="${p.id}"><b>${esc(p.title)}</b><small>${dayLabel(p.date)}${p.loc ? '・📍' + esc(p.loc) : ''}</small></button>`).join('') : '') + (J.length ? '<div class="h3">專案</div>' + J.map(p => `<button class="sqI card" data-j="${p.id}"><b>${esc(p.icon || '')} ${esc(p.name)}</b></button>`).join('') : '') || '<div class="empty">找不到符合的項目</div>'; };
  sh.body.addEventListener('input', run); setTimeout(() => $('#sq', sh.body).focus(), 250);
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-t],[data-p],[data-j]'); if (!b) return; buzz(10);
    if (b.dataset.t) { await editTodo(DB.todos.find(t => t.id === b.dataset.t)); renderTodo(); } else if (b.dataset.p) { await editPlan(DB.plans.find(p => p.id === b.dataset.p)); renderPlan(); } else { await projDetail(DB.projects.find(p => p.id === b.dataset.j)); renderProg(); } run(); }); }
