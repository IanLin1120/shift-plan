/* ============================================================
   鬧鐘：依班別／國定假日響鈴、分類一鍵開關、小睡、睡眠模式、自訂鈴聲與文字轉語音
   ============================================================ */
const DEF_ACATS = [['上班', '💼', '#a2613a'], ['休假', '🌴', '#5f8a4a'], ['小睡片刻', '😴', '#6e5896'], ['運動', '🏃', '#3f7a74'], ['其他', '📌', '#7d6c57']];
const saveAlarms = debounce(() => { IDB.put('kv', 'alarms', DB.alarms).catch(saveErr); IDB.put('kv', 'acats', DB.acats).catch(saveErr); dataChanged(); }, 150);
const acatOf = id => DB.acats.find(c => c.id === id) || DB.acats[DB.acats.length - 1];
const RULES = [['work', '我的上班日', '依班表，休假不響'], ['off', '我的休假日', '依班表，上班不響'], ['shift', '指定班別', '例如只在夜班響'], ['week', '每週', '選星期幾'],
  ['gwork', '政府上班日', '平日＋補班日'], ['goff', '政府休假日', '週末＋國定假日'], ['daily', '每天', ''], ['once', '只響一次', '指定日期'], ['dates', '指定多天', '在月曆上點選']];
const HOLS = [['any', '照常響'], ['skip', '不響'], ['only', '只在假日響']];
const SNOOZES = [3, 5, 10, 15, 20, 30], RINGS = [1, 3, 5, 10, 20, 30];

function alarmDefault() { const c = DB.acats[0]; return {id: 'a' + uid(), on: true, time: '07:00', label: '', cat: c ? c.id : '', rule: {type: 'work', shifts: [], days: [1, 2, 3, 4, 5], date: ymd(new Date()), dates: [], hol: 'any', prev: false},
  sound: null, vib: true, ramp: null, snooze: null, ring: null, sleepOff: true, skip: {}, t: Date.now()}; }
/* 這個鬧鐘在 k 這天（班別日）要不要響 */
/* 「明天要上班才響」：看響鈴那天的隔天是不是我的上班日（依我的班表） */
const addDay = (k, n) => { const d = ymdDate(k); d.setDate(d.getDate() + n); return ymd(d); };
function tmrOk(a, k) { const c = (a.rule || {}).tmr; if (!c) return true; const tom = (a.rule || {}).prev ? k : addDay(k, 1); return c === 'work' ? isMyWork(tom) : !isMyWork(tom); }
function alarmOnDay(a, k) { const r = a.rule || {}; if (a.skip && a.skip[k]) return false; if (!tmrOk(a, k)) return false; const h = holName(k);
  if (r.hol === 'skip' && h) return false; if (r.hol === 'only' && !h) return false;
  switch (r.type) { case 'work': return isMyWork(k); case 'off': return !isMyWork(k); case 'shift': { const t = shiftOf(k); return !!t && (r.shifts || []).includes(t.code); }
    case 'week': return (r.days || []).includes(ymdDate(k).getDay()); case 'gwork': return !govOff(k); case 'goff': return govOff(k); case 'daily': return true;
    case 'once': return k === r.date; case 'dates': return (r.dates || []).includes(k); } return false; }
const alarmLive = a => a.on && acatOf(a.cat) && acatOf(a.cat).on !== false;
/* 接下來的響鈴時間（毫秒），最多 n 個、往後找 days 天 */
function alarmNext(a, from, n, days) { from = from || Date.now(); n = n || 1; days = days || 62; const out = [], [H, M] = a.time.split(':').map(Number), d0 = new Date(from); d0.setHours(0, 0, 0, 0);
  for (let i = -1; i <= days && out.length < n; i++) { const d = new Date(d0); d.setDate(d.getDate() + i); const k = ymd(d); if (!alarmOnDay(a, k)) continue;
    const at = new Date(d); if (a.rule.prev) at.setDate(at.getDate() - 1); at.setHours(H, M, 0, 0); if (at.getTime() > from) out.push(at.getTime()); }
  return out.sort((x, y) => x - y).slice(0, n); }
function nextAlarm() { let best = null; DB.alarms.forEach(a => { if (!alarmLive(a)) return; const t = alarmNext(a)[0]; if (t && (!best || t < best.t)) best = {a, t}; }); return best; }
const fmtLeft = ms => { const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60; return (d ? d + ' 天 ' : '') + (h ? h + ' 小時 ' : '') + (d ? '' : mi + ' 分'); };
const whenTxt = t => { const d = new Date(t), k = ymd(d), td = ymd(new Date()), tm = new Date(); tm.setDate(tm.getDate() + 1); const lab = k === td ? '今天' : k === ymd(tm) ? '明天' : `${d.getMonth() + 1}/${d.getDate()}(${MWD[d.getDay()]})`; return lab + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function ruleTxt(a) { const r = a.rule, R = RULES.find(x => x[0] === r.type); let s = R ? R[1] : '';
  if (r.type === 'shift') s = (r.shifts || []).map(c => (typeOf(c) || {}).name || c).join('、') || '尚未選班別'; else if (r.type === 'week') s = r.days.length === 7 ? '每天' : '每週' + r.days.map(d => MWD[d]).join(''); else if (r.type === 'once') s = dayLabel(r.date).slice(5); else if (r.type === 'dates') s = (r.dates || []).length + ' 天';
  if (r.prev) s += '・前一天響'; if (r.tmr === 'work') s += '・明天上班才響'; else if (r.tmr === 'off') s += '・明天休假才響'; if (r.hol === 'skip') s += '・國定假日不響'; else if (r.hol === 'only') s += '・只在國定假日'; return s; }
/* 鈴聲名稱：文字轉語音的顯示成「聲音風格：完整的那句話」，不截斷 */
const sndStyle = s => String((s && s.name) || '').split('：')[0];
const sndName = s => !s || s.k === 'def' ? '預設鈴聲' : s.text ? sndStyle(s) + '：' + s.text : s.name || '自訂鈴聲';

/* ---------- 鬧鐘頁 ---------- */
const AV = {fold: {}};
function renderAlarm() { const box = $('#alarmBody'); if (!box || !DB.sh) return; const nx = nextAlarm(), now = new Date();
  $('#alarmSub').textContent = nx ? `下一個：${whenTxt(nx.t)}・還有 ${fmtLeft(nx.t - Date.now())}` : '目前沒有會響的鬧鐘';
  const week = Array.from({length: 7}, (_, i) => { const d = new Date(now); d.setDate(d.getDate() + i); return ymd(d); });
  const sl = Sleep.state();
  box.innerHTML = `<div class="alNext card ${nx ? '' : 'none'}"><div class="grow"><small>${nx ? '下一個鬧鐘・' + esc(acatOf(nx.a.cat).icon + ' ' + acatOf(nx.a.cat).name) : '沒有排定的鬧鐘'}</small><b>${nx ? whenTxt(nx.t) : '--:--'}</b><span>${nx ? esc(nx.a.label || ruleTxt(nx.a)) + '・還有 ' + fmtLeft(nx.t - Date.now()) : '按「＋ 新增鬧鐘」開始'}</span></div><button class="alSrc" data-a="shift"><small>我的班表</small><b>${esc(srcShort())}</b><span>${Object.keys(DB.sh.roster).length ? '含匯入・' : ''}查看 ›</span></button></div>
    ${qgHtml()}
    <div class="wkStrip card">${week.map((k, i) => { const t = shiftOf(k), d = ymdDate(k), h = holName(k), n = DB.alarms.filter(a => alarmLive(a) && alarmOnDay(a, k)).length; return `<button data-day="${k}" class="${i === 0 ? 'tdy' : ''} ${h || d.getDay() % 6 === 0 ? 'we' : ''}"><small>${i === 0 ? '今天' : '週' + MWD[d.getDay()]}</small><b>${d.getDate()}</b>${shChip(t)}<em>${h ? esc(h.slice(0, 3)) : n ? '⏰' + n : ''}</em></button>`; }).join('')}</div>
    <div class="sleepC card ${sl.on ? 'on' : ''}"><span class="slI">${sl.on ? '🌙' : '☀️'}</span><div class="grow"><b>睡眠模式 ${sl.on ? '開啟中' : '關閉'}</b><small>${esc(Sleep.desc())}</small></div><button class="btn sm" data-a="slSet">設定</button><button class="sw2 big ${sl.on ? 'on' : ''}" data-a="sleep" role="switch" aria-checked="${sl.on}"></button></div>
    ${DB.acats.map(c => { const L = DB.alarms.filter(a => a.cat === c.id).sort((x, y) => x.time.localeCompare(y.time)); const onN = L.filter(a => a.on).length, fold = AV.fold[c.id];
      return `<div class="alSec ${c.on === false ? 'catOff' : ''} ${fold ? 'fold' : ''}" data-c="${c.id}"><div class="alSecH"><button class="alFold" data-a="fold"><span class="alCI" style="--c:${c.color}">${esc(c.icon)}</span><b>${esc(c.name)}</b><small>${L.length ? onN + '/' + L.length + ' 開啟' : '沒有鬧鐘'}</small><i class="chev2">›</i></button>
        ${L.length ? `<button class="btn sm" data-a="catAll" data-v="1">全開</button><button class="btn sm" data-a="catAll" data-v="0">全關</button>` : ''}<button class="sw2 ${c.on === false ? '' : 'on'}" data-a="catSw" role="switch" aria-checked="${c.on !== false}" aria-label="${esc(c.name)} 分類開關"></button></div>
        <div class="alList">${L.map(a => { const nx2 = alarmLive(a) && alarmNext(a)[0]; return `<div class="alR card ${a.on ? '' : 'off'}" data-id="${a.id}"><button class="alMain" data-a="edit"><span class="alT">${a.time}</span><span class="alInfo"><b>${esc(a.label || c.name)}</b><small>${esc(ruleTxt(a))}</small><small class="muted">${nx2 ? '⏰ ' + whenTxt(nx2) : c.on === false ? '分類已關閉' : a.on ? '近期不會響' : '已關閉'}${a.sound && a.sound.k !== 'def' ? '・🎵 ' + esc(sndName(a.sound)) : ''}</small></span></button><button class="sw2 ${a.on ? 'on' : ''}" data-a="sw" role="switch" aria-checked="${a.on}"></button></div>`; }).join('')}
          <button class="alAdd" data-a="add">＋ 在「${esc(c.name)}」新增鬧鐘</button></div></div>`; }).join('')}`;
}
/* ---------- 快速開關：鬧鐘頁上方四格，自訂要放哪四個分類，點一下整組開／關 ---------- */
const qCats = () => { let L = (S.qcats || []).slice(0, 4); if (!S.qcats) L = DB.acats.slice(0, 4).map(c => c.id); while (L.length < 4) L.push(''); return L.map(id => DB.acats.find(c => c.id === id) || null); };
function qgHtml() { return `<div class="qGrp card"><div class="qgH"><b>⚡ 群組快速開關</b><button class="lnk" data-a="qgSet">自訂</button></div><div class="qgG">${qCats().map((c, i) => c ? `<button class="qgB ${c.on === false ? 'off' : 'on'}" data-a="qg" data-c="${c.id}" style="--c:${c.color}"><span class="qgI">${esc(c.icon)}</span><b>${esc(c.name)}</b><small>${c.on === false ? '已關閉' : '開啟中'}</small></button>` : `<button class="qgB empty" data-a="qgSet"><span class="qgI">＋</span><b>選擇</b><small>第 ${i + 1} 格</small></button>`).join('')}</div></div>`; }
function qgSet() { return new Promise(res => { const L = qCats().map(c => c ? c.id : ''); let slot = 0; const sh = sheet({title: '⚡ 自訂快速開關', full: true, foot: '<button class="btn pri block" data-a="ok">完成</button>', onClose() { S.qcats = L; saveS(); dataChanged(); renderAlarm(); res(); }});
  const draw = () => { sh.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">先點上面的格子，再點下面的分類放進去。手機下拉的控制中心「鬧鐘群組 1～4」也會跟這裡一樣。</div>
    <div class="qgG" style="margin-bottom:1rem">${L.map((id, i) => { const c = DB.acats.find(x => x.id === id); return `<button class="qgB ${slot === i ? 'sel' : ''} ${c ? 'on' : 'empty'}" data-slot="${i}" style="--c:${c ? c.color : 'var(--border)'}"><span class="qgI">${c ? esc(c.icon) : '＋'}</span><b>${c ? esc(c.name) : '空的'}</b><small>第 ${i + 1} 格</small></button>`; }).join('')}</div>
    <div class="h3">放進第 ${slot + 1} 格</div><div class="spk c2">${DB.acats.map(c => `<button data-cat="${c.id}" class="${L[slot] === c.id ? 'on' : ''}"><span>${esc(c.icon)} ${esc(c.name)}</span></button>`).join('')}<button data-cat=""><span>✕ 清空這格</span></button></div>`; };
  draw(); sh.body.onclick = e => { const b = e.target.closest('[data-slot],[data-cat]'); if (!b) return; buzz(10);
    if (b.dataset.slot != null) slot = +b.dataset.slot; else { const id = b.dataset.cat, j = L.indexOf(id); if (id && j >= 0 && j !== slot) L[j] = L[slot]; L[slot] = id; slot = Math.min(3, slot + 1); } draw(); };
  sh.foot.onclick = () => sh.close(); }); }
function initAlarm() {
  const box = $('#alarmBody');
  box.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-day]'); if (!t) return; buzz(10);
    if (t.dataset.day) { await dayShiftSheet(t.dataset.day); renderAlarm(); return; }
    const a = t.dataset.a, sec = t.closest('.alSec'), cat = sec && DB.acats.find(c => c.id === sec.dataset.c), row = t.closest('.alR'), al = row && DB.alarms.find(x => x.id === row.dataset.id);
    if (a === 'qg') { const c = DB.acats.find(x => x.id === t.dataset.c); if (c) { c.on = c.on === false; saveAlarms(); buzz(c.on ? 25 : 15); toast(`${c.icon} ${c.name}：${c.on ? '已開啟' : '已關閉（各鬧鐘的開關會保留）'}`); renderAlarm(); } return; }
    if (a === 'qgSet') { await qgSet(); return; }
    if (a === 'shift') openShift(); else if (a === 'sleep') await Sleep.toggle(); else if (a === 'slSet') await Sleep.settings();
    else if (a === 'fold') { AV.fold[cat.id] = !AV.fold[cat.id]; sec.classList.toggle('fold'); return; }
    else if (a === 'catSw') { cat.on = cat.on === false; saveAlarms(); buzz(cat.on ? 25 : 15); toast(`${cat.icon} ${cat.name}：${cat.on ? '整個分類已開啟' : '整個分類已關閉（各鬧鐘的開關會保留）'}`); }
    else if (a === 'catAll') { const v = t.dataset.v === '1'; DB.alarms.filter(x => x.cat === cat.id).forEach(x => x.on = v); if (v) cat.on = true; saveAlarms(); toast(`${cat.icon} ${cat.name}：全部${v ? '開啟' : '關閉'}`); }
    else if (a === 'sw') { al.on = !al.on; saveAlarms(); const n = alarmLive(al) && alarmNext(al)[0]; if (n) toast('⏰ ' + whenTxt(n) + ' 響・還有 ' + fmtLeft(n - Date.now())); }
    else if (a === 'edit') await editAlarm(al); else if (a === 'add') { const n = alarmDefault(); n.cat = cat.id; if (cat.name.includes('休')) n.rule.type = 'off'; await editAlarm(n, true); }
    renderAlarm(); });
  $('#alAdd').onclick = async () => { buzz(10); await editAlarm(alarmDefault(), true); renderAlarm(); };
  $('#alNap').onclick = () => { buzz(10); napSheet(); }; $('#alShift').onclick = () => { buzz(10); openShift(); }; $('#alCats').onclick = async () => { buzz(10); await acatManage(); renderAlarm(); };
  setInterval(() => { if (curTab === 'Alarm' && !document.hidden && !sheets.length) renderAlarm(); }, 30000);
}

/* ---------- 編輯鬧鐘 ---------- */
function editAlarm(src, isNew) { return new Promise(res => { const a = JSON.parse(JSON.stringify(src)); let saved = false; const orig = JSON.stringify(src);
  /* 沒按「儲存」就關掉：有改過（例如剛選好鈴聲）就問要不要存，避免設定不見 */
  const sh = sheet({title: isNew ? '新增鬧鐘' : '編輯鬧鐘', full: true, foot: `${isNew ? '' : '<button class="btn danger" data-a="del">刪除</button><button class="btn" data-a="test">🔔 試響</button>'}<button class="btn pri" data-a="ok">儲存</button>`, async onClose() {
    if (!saved && !isNew && JSON.stringify(a) !== orig && await ask('這個鬧鐘有改過（例如鈴聲）但還沒儲存，要儲存嗎？', '儲存', false, '不要')) { a.t = Date.now(); const i = DB.alarms.findIndex(x => x.id === a.id); if (i >= 0) { DB.alarms[i] = a; saveAlarms(); saved = true; renderAlarm(); toast('✅ 已儲存'); } }
    res(saved); }});
  const seg = (k, L, cur) => `<div class="seg wrapSeg" style="--c:${L.length <= 4 ? L.length : L.length % 3 ? (L.length % 2 ? L.length : L.length / 2) : 3}" data-seg="${k}">${L.map(([v, t]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const draw = () => { const r = a.rule, nx = alarmNext(a, Date.now(), 6, 120);
    sh.body.innerHTML = `<button class="alBig" data-a="time"><b>${a.time}</b><small>${+a.time.slice(0, 2) < 12 ? '上午' : '下午'}・點一下改時間</small></button>
      <div class="field"><label>名稱</label><input id="alLb" value="${esc(a.label)}" placeholder="例如：起床、出門、吃藥"></div>
      <div class="h3">分類</div><div class="chipRow">${DB.acats.map(c => `<button class="chip ${a.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.icon)} ${esc(c.name)}</button>`).join('')}</div>
      <div class="h3">什麼時候響</div><div class="ruleG">${RULES.map(([v, t, s]) => `<button class="${r.type === v ? 'on' : ''}" data-rule="${v}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>
      ${r.type === 'shift' ? `<div class="small muted" style="margin:.4rem 0">勾選要響的班別（依「我的班表」每天的班別）：</div><div class="chipRow">${DB.sh.types.map(t => `<button class="chip ${(r.shifts || []).includes(t.code) ? 'on' : ''}" data-sf="${esc(t.code)}">${shChip(t)} ${esc(t.name)}${t.start && !t.off ? ' ' + t.start : ''}</button>`).join('')}</div>` : ''}
      ${r.type === 'week' ? `<div class="wkG" style="margin-top:.5rem">${MWD.map((w, i) => `<button class="${r.days.includes(i) ? 'on' : ''}" data-wd="${i}">${w}</button>`).join('')}</div>` : ''}
      ${r.type === 'once' ? `<button class="tpBtn wide" data-a="date" style="margin-top:.5rem"><small>日期</small><b>${dayLabel(r.date)}</b></button>` : ''}
      ${r.type === 'dates' ? `<button class="tpBtn wide" data-a="dates" style="margin-top:.5rem"><small>指定的日子</small><b>${(r.dates || []).length ? r.dates.slice().sort().map(k => k.slice(5).replace('-', '/')).slice(0, 8).join('、') + (r.dates.length > 8 ? '…' : '') : '點這裡在月曆上選'}</b></button>` : ''}
      ${['once', 'dates'].includes(r.type) ? '' : `<div class="setR card col" style="margin-top:.7rem"><div class="t"><b>看明天的班</b><small>例如就寢鬧鐘：明天要上班才叫你睡覺（依「我的班表」）</small></div>${seg('tmr', [['', '不限'], ['work', '明天上班才響'], ['off', '明天休假才響']], r.tmr || '')}</div>`}
      ${['once', 'dates'].includes(r.type) ? '' : `<div class="setR card col" style="margin-top:.7rem"><div class="t"><b>遇到國定假日</b><small>依政府行事曆（含補假）</small></div>${seg('hol', HOLS, r.hol || 'any')}</div>`}
      ${['work', 'off', 'shift'].includes(r.type) ? `<div class="setR card"><div class="t"><b>在班別的前一天響</b><small>例如夜班前一晚提醒、提早準備</small></div><button class="sw2 ${r.prev ? 'on' : ''}" data-a="prev"></button></div>` : ''}
      <div class="nxBox card"><b>接下來會響</b>${nx.length ? nx.map(t => `<span>${whenTxt(t)}${(() => { const d = new Date(t); if (r.prev) d.setDate(d.getDate() + 1); const s = shiftOf(ymd(d)); return s ? ' ' + shChip(s) : ''; })()}</span>`).join('') : '<span class="muted">未來 120 天都不會響，請檢查條件</span>'}</div>
      <div class="h3">鈴聲與響法</div>
      <button class="setR card" data-a="snd" style="width:100%;text-align:left"><span class="gRi">🎵</span><div class="t"><b>${esc(a.sound && a.sound.k !== 'def' ? sndName(a.sound) : '預設鈴聲（' + sndName(S.defSound) + '）')}</b><small>${a.sound && a.sound.k !== 'def' ? '這個鬧鐘專用，不會影響其他鬧鐘' : '跟著「設定 → 預設鈴聲」，可以點這裡換成專用的'}</small></div><span class="chev">›</span></button>
      <div class="setR card"><div class="t"><b>震動</b></div><button class="sw2 ${a.vib !== false ? 'on' : ''}" data-a="vib"></button></div>
      <div class="setR card"><div class="t"><b>音量漸強</b><small>從小聲慢慢變大</small></div><button class="sw2 ${(a.ramp == null ? S.ramp : a.ramp) ? 'on' : ''}" data-a="ramp"></button></div>
      <div class="setR card col"><div class="t"><b>小睡間隔</b></div>${seg('snooze', SNOOZES.map(v => [v, v + ' 分']), a.snooze || S.snoozeMin)}</div>
      <div class="setR card col"><div class="t"><b>沒按的話響多久</b><small>時間到自動進入小睡</small></div>${seg('ring', RINGS.map(v => [v, v + ' 分']), a.ring || S.ringMin)}</div>
      <div class="setR card"><div class="t"><b>響的時候關閉睡眠模式</b><small>這個鬧鐘響時自動結束勿擾</small></div><button class="sw2 ${a.sleepOff !== false ? 'on' : ''}" data-a="slOff"></button></div>
      ${!isNew && Object.keys(a.skip || {}).length ? `<div class="setR card"><div class="t"><b>已略過 ${Object.keys(a.skip).length} 天</b><small>${Object.keys(a.skip).sort().slice(-4).map(k => k.slice(5)).join('、')}</small></div><button class="btn sm" data-a="unskip">取消略過</button></div>` : ''}
      ${!isNew && nx.length ? `<button class="btn block" data-a="skip" style="margin-top:.6rem">⏭ 略過下一次（${whenTxt(nx[0])}）</button>` : ''}`; };
  const sync = () => { const i = $('#alLb', sh.body); if (i) a.label = i.value.trim(); };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; buzz(8); sync(); const r = a.rule, d = b.dataset;
    if (d.cat) a.cat = d.cat; else if (d.rule) { r.type = d.rule; if (d.rule === 'shift' && !(r.shifts || []).length) r.shifts = [workCode()]; }
    else if (d.sf) { const L = r.shifts = r.shifts || []; L.includes(d.sf) ? L.splice(L.indexOf(d.sf), 1) : L.push(d.sf); }
    else if (d.wd) { const i = +d.wd; r.days.includes(i) ? r.days.splice(r.days.indexOf(i), 1) : r.days.push(i); r.days.sort(); }
    else if (b.closest('.seg')) { const k = b.closest('.seg').dataset.seg, v = d.v; if (k === 'hol') r.hol = v; else if (k === 'tmr') r.tmr = v; else a[k] = +v; }
    else if (d.a === 'time') { const v = await timePick(a.time); if (v) a.time = v; }
    else if (d.a === 'date') { const k = await datePick(r.date); if (k) r.date = k; } else if (d.a === 'dates') { const L = await multiDatePick(r.dates || []); if (L) r.dates = L; }
    else if (d.a === 'prev') r.prev = !r.prev; else if (d.a === 'vib') a.vib = a.vib === false; else if (d.a === 'ramp') a.ramp = !(a.ramp == null ? S.ramp : a.ramp); else if (d.a === 'slOff') a.sleepOff = a.sleepOff === false;
    else if (d.a === 'snd') { const s = await soundSheet(a.sound, (a.sound && a.sound.text) || a.label || '起床囉'); if (s !== undefined) a.sound = s; }
    else if (d.a === 'skip') { const n = alarmNext(a)[0]; if (n) { const dd = new Date(n); if (r.prev) dd.setDate(dd.getDate() + 1); a.skip = a.skip || {}; a.skip[ymd(dd)] = 1; toast('⏭ 已略過 ' + whenTxt(n)); } }
    else if (d.a === 'unskip') a.skip = {};
    draw(); });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); sync();
    if (b.dataset.a === 'del') { if (!await ask('刪除這個鬧鐘？', '刪除', true)) return; const i = DB.alarms.findIndex(x => x.id === a.id); if (i >= 0) { const old = DB.alarms.splice(i, 1)[0]; saveAlarms(); saved = true; sh.close(); toastUndo('已刪除鬧鐘 ' + old.time, () => { DB.alarms.push(old); saveAlarms(); renderAlarm(); }); } return; }
    if (b.dataset.a === 'test') { Ring.test(a); return; }
    if (a.rule.type === 'shift' && !(a.rule.shifts || []).length) { toast('請至少選一個班別'); return; } if (a.rule.type === 'week' && !a.rule.days.length) { toast('請至少選一天'); return; }
    a.t = Date.now(); const i = DB.alarms.findIndex(x => x.id === a.id); if (i >= 0) DB.alarms[i] = a; else DB.alarms.push(a); saveAlarms(); saved = true; sh.close();
    const n = alarmLive(a) && alarmNext(a)[0]; toast(n ? `⏰ ${whenTxt(n)} 響・還有 ${fmtLeft(n - Date.now())}` : '已儲存（近期不會響）', 3000); });
}); }
/* 月曆多選日子 */
function multiDatePick(cur) { return new Promise(res => { const set = new Set(cur), st = {ym: (() => { const d = cur.length ? ymdDate(cur.slice().sort()[0]) : new Date(); return [d.getFullYear(), d.getMonth()]; })()}; let ok = false;
  const sh = sheet({title: '點選要響的日子', foot: '<button class="btn" data-a="clr" style="flex:0 0 auto">清除</button><button class="btn pri" data-a="ok">完成</button>', onClose() { res(ok ? [...set].sort() : null); }});
  const draw = () => { sh.body.innerHTML = calMonth(st.ym[0], st.ym[1], {multi: set, cell: k => shChip(shiftOf(k)), extra: 'dpCal', lunar: false}) + `<div class="small muted">已選 ${set.size} 天</div>`; };
  draw(); sh.body.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d]'); if (!t) return; buzz(8); if (await calNavClick(t, st, draw)) return; if (t.dataset.d) { const k = t.dataset.d; set.has(k) ? set.delete(k) : set.add(k); draw(); } });
  sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'clr') { set.clear(); draw(); return; } ok = true; sh.close(); }; }); }

/* ---------- 小睡片刻：一鍵建立單次鬧鐘 ---------- */
function napSheet() { const sh = sheet({title: '😴 小睡片刻'}); const L = [10, 15, 20, 25, 30, 45, 60, 90];
  sh.body.innerHTML = `<div class="napG">${L.map(m => `<button data-m="${m}"><b>${m}</b><small>分鐘</small></button>`).join('')}</div><button class="btn block" data-m="0" style="margin-top:.6rem">⏱ 自訂時間</button><div class="small muted" style="margin-top:.6rem">會在「小睡片刻」分類建立一個只響一次的鬧鐘，響完自動刪除。</div>`;
  sh.body.onclick = async e => { const b = e.target.closest('[data-m]'); if (!b) return; buzz(15); let m = +b.dataset.m; if (!m) { const v = await askText('小睡幾分鐘？', '20'); m = parseInt(v); if (!m) return; }
    const at = new Date(Date.now() + m * 60000), cat = DB.acats.find(c => /睡/.test(c.name)) || DB.acats[0], a = alarmDefault();
    Object.assign(a, {time: String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0'), label: `小睡 ${m} 分`, cat: cat.id, nap: at.getTime(), rule: Object.assign(a.rule, {type: 'once', date: ymd(at), hol: 'any'})});
    if (cat.on === false) cat.on = true; DB.alarms.push(a); saveAlarms(); sh.close(); renderAlarm(); toast(`😴 ${whenTxt(at.getTime())} 叫你・${m} 分鐘後`, 3000); }; }
/* 小睡鬧鐘響過就刪掉 */
function napCleanup() { const n = Date.now(), L = DB.alarms.filter(a => a.nap && a.nap < n - 60 * 60000); if (L.length) { DB.alarms = DB.alarms.filter(a => !L.includes(a)); saveAlarms(); } }

/* ---------- 鬧鐘分類管理 ---------- */
function acatManage() { return new Promise(res => { const sh = sheet({title: '🗂️ 鬧鐘分類', full: true, foot: '<button class="btn pri block" data-a="add">＋ 新增分類</button>', onClose() { saveAlarms(); res(); }});
  const draw = () => { sh.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">每個分類都可以在鬧鐘頁「一鍵全開／全關」。點圖示換圖示、點名稱改名，按住 ☰ 拖曳排序。</div><div class="msL acL">${DB.acats.map((c, i) => `<div class="msR" data-i="${i}"><span class="grip"></span><button class="wyI" data-a="ico">${esc(c.icon)}</button><button class="wyN grow" data-a="ren">${esc(c.name)} <small class="muted">${DB.alarms.filter(a => a.cat === c.id).length} 個</small></button><button class="tyC sm" data-a="col" style="--c:${c.color}"></button><button class="ic" data-a="del" style="color:var(--danger)">✕</button></div>`).join('')}</div>`;
    sortable($('.acL', sh.body), {item: '.msR', handle: '.grip', scroller: sh.body, onSort(f, t) { moveItem(DB.acats, f, t); saveAlarms(); draw(); }}); };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const i = +b.closest('.msR').dataset.i, c = DB.acats[i], a = b.dataset.a;
    if (a === 'ico') { const v = await emojiPick(c.icon); if (v) c.icon = v; } else if (a === 'ren') { const v = ((await askText('分類名稱', c.name)) || '').trim().slice(0, 12); if (v) c.name = v; }
    else if (a === 'col') c.color = SH_COLORS[(SH_COLORS.indexOf(c.color) + 1) % SH_COLORS.length];
    else if (a === 'del') { if (DB.acats.length <= 1) return; const n = DB.alarms.filter(x => x.cat === c.id).length; if (!await ask(`刪除分類「${c.name}」？${n ? `裡面的 ${n} 個鬧鐘會移到「${DB.acats[i === 0 ? 1 : 0].name}」。` : ''}`, '刪除', true)) return; const to = DB.acats[i === 0 ? 1 : 0]; DB.alarms.forEach(x => { if (x.cat === c.id) x.cat = to.id; }); DB.acats.splice(i, 1); }
    saveAlarms(); draw(); });
  sh.foot.onclick = async () => { buzz(10); const v = ((await askText('新分類名稱', '', '例如：吃藥、接小孩')) || '').trim().slice(0, 12); if (!v) return; DB.acats.push({id: 'c' + uid(), name: v, icon: '⏰', color: SH_COLORS[DB.acats.length % SH_COLORS.length], on: true}); saveAlarms(); draw(); }; }); }
const EMOJI = '⏰ 💼 🌴 😴 🏃 📌 💊 🍱 🚗 🚌 🏫 👶 🐶 🧘 📚 ✍️ 💻 🧪 🔬 🏭 🛏️ ☕ 🌙 ☀️ 🌅 🔔 🎯 🏋️ 🚿 🧹 🛒 💰 📞 🎮 🎵 🙏 ❤️ ⭐ 🔥 ✅ 📅 🗓️ 🎉 🍼 🧺 🏥 ✈️'.split(' ');
function emojiPick(cur) { return new Promise(res => { let v = null; const sh = sheet({title: '選擇圖示', onClose() { res(v); }}); sh.body.innerHTML = `<div class="emoGrid">${EMOJI.map(e => `<button class="${e === cur ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div><div class="field" style="margin-top:.8rem"><label>或輸入任何 emoji</label><input id="emoIn" maxlength="4"></div>`;
  sh.body.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { buzz(8); v = b.dataset.e; sh.close(); } }); sh.body.addEventListener('change', e => { if (e.target.id === 'emoIn' && e.target.value.trim()) { v = e.target.value.trim(); sh.close(); } }); }); }

/* ============================================================
   睡眠模式：開啟手機的「勿擾」；第一個鬧鐘響時或指定時間自動關閉
   （Android 不開放第三方 App 切換數位健康的「就寢模式」，所以用系統的勿擾模式＋鬧鐘例外來做）
   ============================================================ */
/* 黑白畫面目前用哪種方式（App 回報）：系統就寢模式才會變黑白 */
function sleepInfo() { try { return JSON.parse(IS_APP && NB.sleepInfo ? NB.sleepInfo() : '{}'); } catch (e) { return {}; } }
function grayNote() { if (!IS_APP) return '安裝 App 後可用'; const i = sleepInfo();
  if (i.secure) return '✅ 已授權，開啟時直接切成灰階'; if (i.sdk && i.sdk < 35) return '需要 Android 15 以上，或做一次授權';
  return /oppo|realme|oneplus|xiaomi|redmi|vivo|huawei|honor|samsung/i.test(i.brand || '') ? '⚠️ ' + (i.brand || '這支手機') + ' 可能不會照做，點「沒變黑白？」' : '用系統就寢模式切黑白'; }
/* 黑白沒反應：兩種解法 */
function grayHelp() { return new Promise(res => { const i = sleepInfo(), cmd = `adb shell pm grant ${i.pkg || 'com.ian.shiftplan'} android.permission.WRITE_SECURE_SETTINGS`;
  const sh = sheet({title: '🌗 睡眠模式沒變黑白？', full: true, onClose() { res(); }});
  sh.body.innerHTML = `<div class="callout">${i.brand ? esc(i.brand) + ' ' : '有些'}手機的系統只讓自己的「數位健康 → 就寢模式」切黑白，其他 App 開的就寢模式不一定會照做（勿擾仍然有效）。</div>
    <div class="h3">方法一：一次授權，之後全自動（推薦）</div>
    <ol class="tutL"><li><b>打開開發人員選項</b><span>設定 → 關於手機 → 版本資訊，連點「版本號」7 次</span></li>
      <li><b>開啟 USB 偵錯</b><span>設定 → 其他設定 → 開發人員選項 → USB 偵錯。OPPO 請一併開啟「<b>停用權限監控</b>」</span></li>
      <li><b>用電腦執行一次</b><span>手機接電腦，在命令列貼上下面這行（電腦需安裝 Android platform-tools）</span><div class="keyBox" style="margin-top:.4rem"><input readonly value="${esc(cmd)}"><button class="btn sm" data-a="copy">複製</button></div></li>
      <li><b>完成</b><span>回到這裡，「黑白畫面」會顯示「已授權」。之後睡眠模式開／關都會自動切換灰階，重開機也有效</span></li></ol>
    <div class="h3" style="margin-top:1rem">方法二：直接用手機內建的就寢模式</div>
    <div class="small muted" style="margin-bottom:.5rem">本 App 的睡眠模式照樣負責勿擾、調暗和鬧鐘；黑白交給手機內建的就寢模式（可以設成每天固定時間自動開關）。</div>
    <button class="btn block" data-a="bed">🛏️ 打開手機的就寢模式</button>
    ${i.err ? `<div class="small muted" style="margin-top:.8rem">技術訊息：${esc(i.err)}</div>` : ''}`;
  sh.body.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); if (b.dataset.a === 'copy') { if (IS_APP && NB.copy) NB.copy(cmd); else navigator.clipboard && navigator.clipboard.writeText(cmd); toast('已複製'); } else if (IS_APP && NB.openBedtime) NB.openBedtime(); else toast('請在 App 裡使用'); }; }); }
const Sleep = {
  state() { let on = !!S.sleepOn; try { if (IS_APP && NB.dndState) on = NB.dndState(); } catch (e) {} return {on}; },
  offAt() { /* 預計關閉時間 */ if (S.sleepOffAt) { const [h, m] = S.sleepOffAt.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d < Date.now()) d.setDate(d.getDate() + 1); return {t: d.getTime(), how: '指定時間'}; }
    if (S.sleepOffFirst !== false) { const n = nextAlarm(); if (n) return {t: n.t, how: '第一個鬧鐘'}; } return null; },
  desc() { const o = this.offAt(), on = this.state().on; if (!o) return on ? '不會自動關閉，記得手動關掉' : '開啟後只有鬧鐘會響，其他通知靜音'; return (on ? '將在 ' : '開啟後會在 ') + whenTxt(o.t) + '（' + o.how + '）自動關閉'; },
  async toggle() { const on = !this.state().on;
    if (IS_APP && NB.dndSet) { if (!NB.permState || !JSON.parse(NB.permState()).dnd) { if (await ask('睡眠模式需要「勿擾權限」才能幫你開關手機的勿擾模式。\n按「前往設定」後，在清單裡找到本 App 並允許。', '前往設定')) NB.permAsk('dnd'); return; }
      if (NB.sleepCfg) NB.sleepCfg(JSON.stringify({gray: S.sleepGray !== false, dim: S.sleepDim !== false, lv: S.sleepDimLv || 10})); if (!NB.dndSet(on)) { toast('⚠️ 無法切換勿擾模式'); return; } }
    S.sleepOn = on; S.sleepAt = on ? Date.now() : 0; saveS(); buzz(on ? 40 : 20); dataChanged(); renderAlarm(); toast(on ? '🌙 睡眠模式已開啟・' + this.desc() : '☀️ 睡眠模式已關閉', 3500); },
  settings() { return new Promise(res => { const sh = sheet({title: '🌙 睡眠模式設定', onClose() { saveS(); dataChanged(); renderAlarm(); res(); }});
    const draw = () => { sh.body.innerHTML = `<div class="setR card"><div class="t"><b>第一個鬧鐘響時關閉</b><small>早上被叫醒就恢復通知</small></div><button class="sw2 ${S.sleepOffFirst !== false ? 'on' : ''}" data-a="first"></button></div>
      <div class="setR card"><div class="t"><b>指定時間關閉</b><small>${S.sleepOffAt ? '每天 ' + S.sleepOffAt + '（比第一個鬧鐘優先）' : '不指定'}</small></div><button class="btn sm" data-a="at">${S.sleepOffAt || '設定'}</button></div>
      <div class="setR card"><div class="t"><b>每天自動開啟</b><small>${S.sleepOnAt ? '每天 ' + S.sleepOnAt + ' 自動進入睡眠模式' : '不自動開啟'}</small></div><button class="btn sm" data-a="on">${S.sleepOnAt || '設定'}</button></div>
      <div class="setR card"><div class="t"><b>黑白畫面</b><small>${grayNote()}</small></div><button class="btn sm" data-a="grayHelp">沒變黑白？</button><button class="sw2 ${S.sleepGray !== false ? 'on' : ''}" data-a="gray"></button></div>
      <div class="setR card"><div class="t"><b>調暗螢幕亮度</b><small>開啟時調到 ${S.sleepDimLv || 10}%，關閉時恢復</small></div><button class="btn sm" data-a="dimLv">${S.sleepDimLv || 10}%</button><button class="sw2 ${S.sleepDim !== false ? 'on' : ''}" data-a="dim"></button></div>
      <div class="callout">睡眠模式會開啟手機的「勿擾」：來電、訊息靜音，但本 App 的鬧鐘一定會響。在 Android 15 以上會建立系統的「就寢」模式（勿擾＋黑白＋桌布變暗）；OPPO 等手機若沒變黑白，按「沒變黑白？」做一次授權。也可以把「睡眠模式」按鈕加到下拉的快速設定裡。</div>`; };
    draw(); sh.body.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const a = b.dataset.a;
      if (a === 'grayHelp') { await grayHelp(); draw(); return; }
      if (a === 'first') S.sleepOffFirst = S.sleepOffFirst === false; else if (a === 'gray') S.sleepGray = S.sleepGray === false; else if (a === 'dim') { S.sleepDim = S.sleepDim === false; if (S.sleepDim && IS_APP) { const p = permState(); if (p && !p.write) { saveS(); if (await ask('調暗亮度需要「修改系統設定」權限，要前往開啟嗎？', '前往設定')) NB.permAsk('write'); } } } else if (a === 'dimLv') { const v = parseInt(await askText('睡眠時的螢幕亮度（1～60%）', String(S.sleepDimLv || 10))); if (v > 0) S.sleepDimLv = Math.min(60, v); } else if (a === 'at' || a === 'on') { const k = a === 'at' ? 'sleepOffAt' : 'sleepOnAt', v = await timePick(S[k]); if (v != null) S[k] = v; }
      saveS(); draw(); }; }); }
};

/* ============================================================
   鈴聲：預設、系統鈴聲、自己的音檔、文字轉語音（手機內建語音／Gemini AI 語音）
   ============================================================ */
const SND = {cb: {}};
window.__ring = (id, uri, name) => { const f = SND.cb[id]; delete SND.cb[id]; if (f) f(uri ? {k: 'sys', uri, name: name || '系統鈴聲'} : null); };
window.__tts = (id, ok, file, err) => { const f = SND.cb[id]; delete SND.cb[id]; if (f) f(ok ? file : null, err); };
async function sndPlay(s) { sndStop(); if (!s || s.k === 'none') return; if (IS_APP && NB.sndPlay) { NB.sndPlay(JSON.stringify(s)); return; }
  try { let url = null; if (s.k === 'file' || s.k === 'tts') { const d = await IDB.get('kv', 'snd:' + s.f); if (d) url = URL.createObjectURL(new Blob([d.buf], {type: d.type})); }
    if (url) { SND.au = new Audio(url); SND.au.play().catch(() => {}); } else beep(); } catch (e) { beep(); } }
function sndStop() { try { if (IS_APP && NB.sndStop) NB.sndStop(); if (SND.au) { SND.au.pause(); SND.au = null; } if (SND.osc) { SND.osc.stop(); SND.osc = null; } } catch (e) {} }
function beep() { try { const C = SND.ctx = SND.ctx || new (window.AudioContext || window.webkitAudioContext)(), o = C.createOscillator(), g = C.createGain(); o.type = 'square'; o.frequency.value = 880; g.gain.value = .0001; o.connect(g); g.connect(C.destination); const t = C.currentTime;
  for (let i = 0; i < 12; i++) { g.gain.setValueAtTime(.18, t + i * .5); g.gain.setValueAtTime(.0001, t + i * .5 + .25); } o.start(); o.stop(t + 6); SND.osc = o; } catch (e) {} }
/* 存一個音檔（App：存到手機的 App 資料夾；網頁版：存在瀏覽器） */
async function sndStore(name, blob) { const f = 's' + uid() + (/(wav)/.test(blob.type) ? '.wav' : /ogg/.test(blob.type) ? '.ogg' : /m4a|mp4|aac/.test(blob.type) ? '.m4a' : '.mp3');
  if (IS_APP && NB.sndSave) { if (!NB.sndSave(f, await blobB64(blob))) throw new Error('存檔失敗'); } else await IDB.put('kv', 'snd:' + f, {buf: await blob.arrayBuffer(), type: blob.type});
  S.sounds = S.sounds || []; S.sounds.unshift({f, name}); saveS(); return f; }
function soundSheet(cur, defText) { return new Promise(res => { let out; const sh = sheet({title: '🎵 選擇鈴聲', full: true, onClose() { sndStop(); res(out); }});
  const fin = v => { out = v; sh.close(); };
  const draw = () => { const L = S.sounds || [];
    sh.body.innerHTML = `<div class="sndNow card"><span>目前</span><b>${esc(sndName(cur))}</b><button class="btn sm" data-a="play">▶ 試聽</button><button class="btn sm" data-a="stop">■</button></div>
      <div class="sndG"><button class="card" data-a="def"><i>🔔</i><b>預設鬧鐘鈴聲</b><small>手機設定的鬧鐘聲</small></button><button class="card" data-a="sys"><i>📱</i><b>手機鈴聲</b><small>從系統鈴聲清單挑</small></button>
        <button class="card" data-a="file"><i>🎶</i><b>上傳音樂</b><small>MP3、M4A、WAV…</small></button><button class="card" data-a="tts"><i>🗣️</i><b>文字轉語音</b><small>打字變成叫醒的聲音，可選 AI 卡通聲</small></button></div>
      ${L.length ? `<div class="h3">我的音效庫</div><div class="sndL">${L.map((s, i) => `<div class="sndR card ${cur && cur.f === s.f ? 'on' : ''}"><button class="ic" data-pl="${i}">▶</button><button class="grow" data-use="${i}" style="text-align:left"><b>${esc(s.text ? sndStyle(s) : s.name)}</b>${s.text ? `<small class="sndTx">「${esc(s.text)}」</small>` : ''}${(u => u.length ? `<small style="display:block;color:var(--accent)">用在：${esc(u.join('、'))}</small>` : '')(DB.alarms.filter(x => x.sound && x.sound.f === s.f).map(x => x.time + ' ' + (x.label || '')).slice(0, 4))}</button><button class="ic" data-rm="${i}" style="color:var(--danger)">✕</button></div>`).join('')}</div>` : ''}`; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; buzz(10); const d = b.dataset, L = S.sounds || [];
    if (d.a === 'play') sndPlay(cur); else if (d.a === 'stop') sndStop(); else if (d.a === 'def') fin({k: 'def'});
    else if (d.a === 'sys') { if (IS_APP && NB.ringPick) { const id = uid(); SND.cb[id] = v => { if (v) fin(v); }; NB.ringPick(id, cur && cur.k === 'sys' ? cur.uri : ''); } else toast('網頁版無法讀取手機鈴聲，請安裝 App'); }
    else if (d.a === 'file') { const f = (await pickFile('audio/*,.mp3,.m4a,.wav,.ogg,.aac'))[0]; if (!f) return; if (f.size > 15e6) { toast('檔案太大（上限 15 MB）'); return; } busy('儲存音檔…'); try { const fn = await sndStore(f.name.replace(/\.[^.]+$/, '').slice(0, 30), f); busy(false); fin({k: 'file', f: fn, name: f.name.replace(/\.[^.]+$/, '').slice(0, 30)}); } catch (er) { busy(false); toast('⚠️ ' + er.message); } }
    else if (d.a === 'tts') { const v = await ttsSheet(defText); if (v) fin(v); }
    else if (d.pl != null) sndPlay({k: 'file', f: L[+d.pl].f}); else if (d.use != null) { const s = L[+d.use]; fin({k: s.text ? 'tts' : 'file', f: s.f, name: s.name, text: s.text}); }
    else if (d.rm != null) { const s = L[+d.rm]; if (!await ask(`刪除「${s.name}」？用到它的鬧鐘會改回預設鈴聲。`, '刪除', true)) return; L.splice(+d.rm, 1); if (IS_APP && NB.sndDel) NB.sndDel(s.f); else IDB.del('kv', 'snd:' + s.f).catch(() => {}); DB.alarms.forEach(a => { if (a.sound && a.sound.f === s.f) a.sound = null; }); saveAlarms(); saveS(); draw(); } }); }); }

/* 文字轉語音：手機內建（離線、可調音調語速）或 Gemini AI 語音（有表情、可指定角色風格） */
const AI_VOICES = [['Puck', '活潑男聲'], ['Kore', '堅定女聲'], ['Leda', '年輕女聲'], ['Zephyr', '明亮女聲'], ['Fenrir', '興奮男聲'], ['Aoede', '輕快女聲'], ['Charon', '沉穩男聲'], ['Orus', '低沉男聲'], ['Achird', '友善男聲'], ['Laomedeia', '開朗女聲']];
const AI_STYLES = [['kid', '😜 調皮小男孩', '用五歲調皮小男孩的聲音，語尾拉長、帶點耍賴和搞笑，像卡通裡的小屁孩'], ['gentle', '🌸 溫柔叫醒', '用溫柔、輕聲、像早安問候的語氣'], ['coach', '📣 熱血教官', '用大聲、充滿幹勁的軍中教官語氣'], ['news', '🎙️ 新聞主播', '用字正腔圓的新聞主播語氣'], ['grandma', '👵 慈祥阿嬤', '用慢慢的、慈祥的老奶奶語氣，帶點台灣口音'], ['robot', '🤖 機器人', '用平板、一字一頓的機器人語氣']];
const DEV_PRESETS = [['一般', 1, 1], ['小朋友', 1.8, 1.15], ['卡通快嘴', 1.6, 1.45], ['低沉', .65, .9], ['慢慢說', 1, .7]];
function ttsSheet(defText) { return new Promise(res => { let out = null, made = null; const o = Object.assign({eng: S.aikey ? 'ai' : 'dev', voice: 'Puck', style: 'kid', custom: '', pitch: 1.8, rate: 1.15, dv: ''}, S.ttsLast || {}, {text: defText || '起床囉！再不起來要遲到了喔～'});   /* 聲音風格沿用上次，要說的話用這個鬧鐘自己的 */
  const sh = sheet({title: '🗣️ 文字轉語音', full: true, foot: '<button class="btn" data-a="make">🎧 產生並試聽</button><button class="btn pri" data-a="use">使用這個聲音</button>', onClose() { sndStop(); res(out); }});
  let voices = []; try { if (IS_APP && NB.ttsVoices) voices = JSON.parse(NB.ttsVoices() || '[]'); } catch (e) {}
  const draw = () => { sh.body.innerHTML = `<div class="field"><label>要說的話</label><textarea id="ttT" rows="3">${esc(o.text)}</textarea></div>
    <div class="seg" data-seg="eng"><button data-v="dev" class="${o.eng === 'dev' ? 'on' : ''}">📱 手機內建語音</button><button data-v="ai" class="${o.eng === 'ai' ? 'on' : ''}">✨ AI 語音（Gemini）</button></div>
    ${o.eng === 'dev' ? `<div class="small muted" style="margin:.6rem 0">離線就能用。把音調調高、語速調快，就會變成卡通小朋友的感覺。</div>
      <div class="chipRow">${DEV_PRESETS.map(([n, p, r]) => `<button class="chip ${o.pitch === p && o.rate === r ? 'on' : ''}" data-pre="${n}">${n}</button>`).join('')}</div>
      <div class="rng"><span>音調</span><input type="range" id="ttP" min="0.5" max="2.2" step="0.05" value="${o.pitch}"><b>${o.pitch.toFixed(2)}</b></div>
      <div class="rng"><span>語速</span><input type="range" id="ttR" min="0.5" max="2" step="0.05" value="${o.rate}"><b>${o.rate.toFixed(2)}</b></div>
      ${voices.length ? `<div class="setR card"><div class="t"><b>聲音</b></div><select id="ttV"><option value="">預設</option>${voices.map(v => `<option value="${esc(v.name)}" ${o.dv === v.name ? 'selected' : ''}>${esc(v.label || v.name)}</option>`).join('')}</select></div>` : IS_APP ? '' : '<div class="callout warn">網頁版只能用瀏覽器的語音試聽，存成鬧鐘鈴聲請在 App 裡做。</div>'}`
    : `<div class="small muted" style="margin:.6rem 0">AI 會照「風格」演出，像真人一樣有表情。需要 Gemini 金鑰（免費）。${S.aikey ? '' : '<b style="color:var(--danger)">尚未設定金鑰</b>'}</div>
      <div class="h3">風格</div><div class="styG">${AI_STYLES.map(([id, n]) => `<button class="${o.style === id ? 'on' : ''}" data-sty="${id}">${n}</button>`).join('')}<button class="${o.style === 'custom' ? 'on' : ''}" data-sty="custom">✏️ 自己描述</button></div>
      ${o.style === 'custom' ? `<div class="field"><label>描述想要的聲音</label><input id="ttC" value="${esc(o.custom)}" placeholder="例如：像動畫裡的調皮小男孩，有點臭屁"></div>` : ''}
      <div class="h3">聲線</div><div class="chipRow">${AI_VOICES.map(([id, n]) => `<button class="chip ${o.voice === id ? 'on' : ''}" data-vo="${id}">${n}</button>`).join('')}</div>
      <div class="callout">想要「蠟筆小新那種調皮小男孩」的感覺：選「😜 調皮小男孩」＋「活潑男聲」。AI 會模仿那種語氣，但不會複製特定配音員或卡通角色本人的聲音。</div>`}
    ${made ? `<div class="sndNow card"><span>已產生</span><b>${esc(made.name)}</b><button class="btn sm" data-a="replay">▶ 再聽一次</button></div>` : ''}`; };
  const sync = () => { const t = $('#ttT', sh.body), p = $('#ttP', sh.body), r = $('#ttR', sh.body), c = $('#ttC', sh.body), v = $('#ttV', sh.body); if (t) o.text = t.value.trim(); if (p) o.pitch = +p.value; if (r) o.rate = +r.value; if (c) o.custom = c.value.trim(); if (v) o.dv = v.value; };
  draw();
  sh.body.addEventListener('input', e => { if (e.target.type === 'range') { sync(); e.target.nextElementSibling.textContent = (+e.target.value).toFixed(2); made = null; } });
  sh.body.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; buzz(8); sync(); const d = b.dataset;
    if (b.closest('[data-seg="eng"]')) o.eng = d.v; else if (d.pre) { const p = DEV_PRESETS.find(x => x[0] === d.pre); o.pitch = p[1]; o.rate = p[2]; } else if (d.sty) o.style = d.sty; else if (d.vo) o.voice = d.vo; else if (d.a === 'replay') { sndPlay(made); return; } else return;
    made = null; draw(); });
  const make = async () => { sync(); if (!o.text) { toast('請輸入要說的話'); return null; } S.ttsLast = Object.assign({}, o); saveS();
    const nm = (o.eng === 'ai' ? (AI_STYLES.find(s => s[0] === o.style) || [0, '✏️ 自訂'])[1].replace(/^\S+\s/, '') : '語音') + '：' + o.text.slice(0, 60);
    if (o.eng === 'dev') {
      if (IS_APP && NB.ttsMake) { busy('產生語音中…'); const f = await new Promise(r => { const id = uid(); SND.cb[id] = (file, err) => { if (!file && err) toast('⚠️ ' + err, 4000); r(file); }; NB.ttsMake(id, o.text, o.dv || '', o.pitch, o.rate); }); busy(false); if (!f) return null;
        S.sounds = S.sounds || []; S.sounds.unshift({f, name: nm, text: o.text}); saveS(); return {k: 'tts', f, name: nm, text: o.text}; }
      try { const u = new SpeechSynthesisUtterance(o.text); u.lang = 'zh-TW'; u.pitch = Math.min(2, o.pitch); u.rate = o.rate; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} toast('網頁版只能試聽，請在 App 裡存成鈴聲'); return null; }
    if (!S.aikey) { toast('請先到設定頁貼上 Gemini 金鑰'); return null; }
    busy('✨ AI 正在錄音…'); try { const sty = o.style === 'custom' ? o.custom : (AI_STYLES.find(s => s[0] === o.style) || [])[2] || '';
      const r = await fetch(`${AI_BASE}/${S.ttsModel || 'gemini-2.5-flash-preview-tts'}:generateContent`, {method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': S.aikey},
        body: JSON.stringify({contents: [{parts: [{text: `${sty ? sty + '，' : ''}用台灣華語說：${o.text}`}]}], generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: o.voice}}}}})});
      const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + r.status);
      const part = ((((j.candidates || [])[0] || {}).content || {}).parts || []).find(p => p.inlineData); if (!part) throw new Error('AI 沒有回傳聲音');
      const m = String(part.inlineData.mimeType || '').match(/rate=(\d+)/), wav = pcmToWav(part.inlineData.data, m ? +m[1] : 24000);
      const f = await sndStore(nm, wav); S.sounds[0].text = o.text; saveS(); busy(false); return {k: 'tts', f, name: nm, text: o.text};
    } catch (e) { busy(false); toast('⚠️ AI 語音失敗：' + e.message, 5000); return null; } };
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12);
    if (b.dataset.a === 'make') { made = await make(); draw(); if (made) sndPlay(made); }
    else { if (!made) made = await make(); if (made) { out = made; sh.close(); } } }); }); }
/* Gemini 回傳 16-bit PCM → WAV */
function pcmToWav(b64, rate) { const bin = atob(b64), n = bin.length, buf = new ArrayBuffer(44 + n), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
  const u = new Uint8Array(buf, 44); for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return new Blob([buf], {type: 'audio/wav'}); }

/* ---------- 網頁版的響鈴畫面（App 由原生全螢幕畫面負責；也用來「試響」） ---------- */
/* 關閉鬧鐘的方式：btn 按鈕、swipe 向上滑動、power 電源鍵、all 三種都可以 */
const dmOf = () => { const m = S.ringDismiss || 'btn'; return {btn: m === 'btn' || m === 'all', swipe: m === 'swipe' || m === 'all', power: m === 'power' || m === 'all'}; };
const Ring = {
  show(o) { this.hide(); buzz(60); const w = el(`<div id="ringV"><div class="rgTop"><small>${esc(o.cat || '鬧鐘')}</small><b>${esc(o.time)}</b><span>${esc(o.title || '')}</span></div><div class="rgPulse"><i></i><i></i><i></i><span>${esc(o.icon || '⏰')}</span></div>
    <div class="rgBtns">${o.snooze ? `<button class="btn" data-a="sn">😴 小睡 ${o.snooze} 分</button>` : ''}${o.todo || dmOf().btn ? `<button class="btn pri" data-a="x">${o.todo ? '✅ 完成' : '關閉'}</button>` : ''}</div>${!o.todo && (dmOf().swipe || dmOf().power) ? `<div class="rgSwipe">${dmOf().swipe ? '<i class="rgArr">︿</i><span>在畫面任何地方往上滑動＝關閉</span>' : ''}${dmOf().power ? '<span>按電源鍵＝關閉</span>' : ''}</div>` : ''}</div>`); document.body.append(w); requestAnimationFrame(() => w.classList.add('on'));
    this.swipe(w, o); sndPlay(o.sound || {k: 'def'}); const vib = setInterval(() => buzz(200), 1200); this.cur = {w, vib, o};
    w.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(20); if (b.dataset.a === 'sn' && o.onSnooze) o.onSnooze(); if (b.dataset.a === 'x' && o.onDone) o.onDone(); this.hide(); }; },
  /* 向上滑動關閉：把圓鈕往上拉超過 1/4 畫面就關閉 */
  /* 整個畫面都能往上滑關閉（按鈕照常可以按） */
  swipe(w, o) { if (o.todo || !dmOf().swipe) return; const box = $('#ringV', w) || w; let y0 = null, dy = 0, t0 = 0;
    box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; t0 = Date.now(); box.setPointerCapture(e.pointerId); box.style.transition = 'none'; });
    box.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.min(0, e.clientY - y0); box.style.transform = `translateY(${dy * .9}px)`; box.style.opacity = Math.max(.35, 1 + dy / (innerHeight * .5)); });
    const end = () => { if (y0 == null) return; y0 = null; box.style.transition = ''; const fast = dy < -40 && dy / Math.max(1, Date.now() - t0) < -.6;
      if (-dy > innerHeight * .18 || fast) { buzz(30); if (o.onDone) o.onDone(); this.hide(); } else { box.style.transform = ''; box.style.opacity = ''; } };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end); },
  hide() { if (!this.cur) return; clearInterval(this.cur.vib); sndStop(); const w = this.cur.w; w.classList.remove('on'); setTimeout(() => w.remove(), 250); this.cur = null; },
  test(a) { const c = acatOf(a.cat); if (IS_APP && NB.testAlarm) { NB.testAlarm(JSON.stringify(trigFromAlarm(a, Date.now() + 3000))); toast('🔔 3 秒後試響（可以先關螢幕看看）'); return; }
    this.show({time: a.time, title: a.label || c.name, cat: c.icon + ' ' + c.name, icon: c.icon, sound: a.sound, snooze: a.snooze || S.snoozeMin}); }
};
