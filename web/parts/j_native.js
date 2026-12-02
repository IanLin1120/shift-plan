/* ============================================================
   資料載入、排程交給手機（AlarmManager）、權限、手機端回傳的動作
   ============================================================ */
async function loadData() {
  await IDB.open(); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  const g = k => IDB.get('kv', k).catch(() => null);
  const s = await g('S'); if (s) S = Object.assign({}, S_DEF, s);
  const hol = await g('hol'); if (hol) TW_HOL = Object.assign({}, TW_HOL_BUILTIN, hol);
  DB.sh = await g('sh') || shDefault(); if (!DB.sh.src || DB.sh.src.kind === 'company') DB.sh.src = {kind: 'day'}; DB.sh.roster = DB.sh.roster || {}; DB.sh.notes = DB.sh.notes || {};
  DB.acats = await g('acats') || DEF_ACATS.map(([name, icon, color], i) => ({id: 'c' + i + uid(), name, icon, color, on: true}));
  DB.alarms = await g('alarms'); if (!DB.alarms) { const w = alarmDefault(), o = alarmDefault(); Object.assign(w, {time: '06:30', label: '起床上班', cat: DB.acats[0].id, on: false}); w.rule.type = 'work';
    Object.assign(o, {time: '09:00', label: '休假日起床', cat: DB.acats[1].id, on: false}); o.rule.type = 'off'; DB.alarms = [w, o]; }
  DB.todos = await g('todos') || []; DB.plans = await g('plans') || []; DB.projects = await g('projects') || []; DB.plog = await g('plog') || [];
}

/* ---------- 排程：每次資料有變動就重新計算接下來的提醒，交給手機的鬧鐘系統（App 關掉也會響） ---------- */
const sndSpec = s => { s = s || S.defSound; if (!s || s.k === 'def') return ''; if (s.k === 'sys') return s.uri || ''; return 'file:' + s.f; };
function trigFromAlarm(a, at) { const c = acatOf(a.cat) || {name: '鬧鐘', icon: '⏰'};
  return {id: 'al_' + a.id + '_' + at, ref: a.id, at, kind: 'alarm', title: a.label || c.name, body: c.icon + ' ' + c.name + '・' + ruleTxt(a), time: a.time, sound: sndSpec(a.sound), sndName: sndName(a.sound || S.defSound),
    catId: a.cat, vib: a.vib !== false && S.alarmVib !== false, ramp: a.ramp == null ? !!S.ramp : !!a.ramp, snooze: a.snooze || S.snoozeMin || 5, ring: a.ring || S.ringMin || 10, sleepOff: S.sleepOffFirst !== false && a.sleepOff !== false, icon: c.icon, cat: c.name, dismiss: S.ringDismiss || 'btn', show: S.ringShow || 'auto'}; }
function buildTriggers() { const now = Date.now(), T = [], H = now + 45 * 864e5;
  DB.alarms.forEach(a => { if (!alarmLive(a)) return; alarmNext(a, now, 60, 46).forEach(at => { if (at < H) T.push(trigFromAlarm(a, at)); }); });
  const toHM = t => t.split(':').map(Number);
  /* 睡眠模式指定時間關閉／自動開啟 */
  [['sleepOffAt', 'sleepoff'], ['sleepOnAt', 'sleepon']].forEach(([k, kind]) => { if (!S[k]) return; const [h, m] = toHM(S[k]); for (let i = 0; i < 21; i++) { const d = new Date(); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0); if (d > now) T.push({id: kind + '_' + d.getTime(), at: d.getTime(), kind, title: kind === 'sleepon' ? '睡眠模式' : '', body: ''}); } });
  DB.todos.forEach(t => { if (t.done || !t.time) return; const at = todoAt(t); if (at > now && at < now + 400 * 864e5) T.push({id: 'td_' + t.id + '_' + at, ref: t.id, at, kind: 'todo', title: todoTitle(t), body: t.type === 'list' ? (t.items || []).filter(i => !i.done).map(i => '・' + i.t).join('\n') : String(t.text || '').slice(0, 300), modes: t.modes || ['notif'], time: t.time, sound: sndSpec(S.todoSound)}); });
  for (let i = 0; i < 46; i++) { const d = new Date(); d.setDate(d.getDate() + i); const k = ymd(d); plansOn(k).forEach(p => { if (!(p.remind || []).length || p.allDay && !p.start) return; const base = new Date(k + 'T' + (p.allDay ? '09:00' : p.start || '09:00') + ':00').getTime();
    p.remind.forEach(m => { const at = base - m * 60000; if (at > now) T.push({id: 'pl_' + p.id + '_' + k + '_' + m, ref: p.id, at, kind: 'plan', title: kindOf(p.kind)[1] + ' ' + p.title, body: [m ? (REMS.find(r => r[0] === m) || [0, m + ' 分前'])[1].replace('前', '後開始') : '現在開始', planTime(p), p.room || p.loc ? '📍 ' + [p.room, p.loc].filter(Boolean).join('・') : '', p.ntype === 'list' ? (p.nitems || []).map(x => '⚠️ ' + x.t).join(' ') : p.ntext].filter(Boolean).join('　'), modes: p.rmode || ['notif'], time: p.start}); }); }); }
  if (S.progOn !== false) { for (let i = 0; i < 31; i++) { const d = new Date(); d.setDate(d.getDate() + i); const k = ymd(d), G = {};
    projLive().forEach(p => { const x = (p.days || {})[k]; if (!x || !+x.qty || x.st) return; const tm = p.checkAt || S.progCheck || '21:00'; (G[tm] = G[tm] || []).push(p); });
    Object.entries(G).forEach(([tm, L]) => { const [h, m] = toHM(tm), dd = new Date(d); dd.setHours(h, m, 0, 0); if (dd > now) T.push({id: 'pg_' + k + '_' + tm, at: dd.getTime(), kind: 'prog', title: '📈 今天的進度完成了嗎？', body: L.map(p => (p.icon || '') + ' ' + p.name + '：' + (p.days[k].plan || '')).join('\n'), modes: ['notif'], ref: k}); }); } }
  if (S.focus && S.focus.end > now) T.push({id: 'fc_' + S.focus.end, at: S.focus.end, kind: 'focus', title: '⏱ 專注時間到！', body: '休息一下吧，回到 App 記錄進度', modes: ['notif', 'full']});
  return T.sort((a, b) => a.at - b.at); }
let schedT = null;
function dataChanged() { clearTimeout(schedT); schedT = setTimeout(syncSched, 400); }
function syncSched() { if (!DB.sh) return; const T = buildTriggers(); Web.trigs = T;
  if (IS_APP && NB.schedSet) { try { NB.schedSet(JSON.stringify({trigs: T, sleepOn: !!S.sleepOn, app: APP_NAME, warnDays: 7, cats: (() => { const q = qCats().filter(Boolean), rest = DB.acats.filter(c => !q.includes(c)); return [...q, ...rest].map(c => ({id: c.id, name: c.name, icon: c.icon, on: c.on !== false})); })(), qsNotif: !!S.qsNotif, sleep: {gray: S.sleepGray !== false, dim: S.sleepDim !== false, lv: S.sleepDimLv || 10}})); } catch (e) { console.error(e); } }
  if (typeof renderAlarm === 'function' && curTab === 'Alarm' && !sheets.length) renderAlarm(); }

/* ---------- 網頁版：開著頁面時也能響（測試用；真正的鬧鐘請用 App） ---------- */
const Web = {trigs: [], fired: new Set(),
  start() { if (IS_APP) return; setInterval(() => this.tick(), 5000); },
  tick() { const n = Date.now(); this.trigs.forEach(t => { if (t.at > n || n - t.at > 90000 || this.fired.has(t.id)) return; this.fired.add(t.id); this.fire(t); }); },
  fire(t) { if (t.kind === 'sleepoff') { if (S.sleepOn) { S.sleepOn = false; saveS(); renderAlarm(); } return; } if (t.kind === 'sleepon') { S.sleepOn = true; saveS(); renderAlarm(); return; }
    if (t.kind === 'alarm') { if (t.sleepOff && S.sleepOn) { S.sleepOn = false; saveS(); } const a = DB.alarms.find(x => x.id === t.ref); Ring.show({time: t.time, title: t.title, cat: t.icon + ' ' + t.cat, icon: t.icon, sound: a && a.sound, snooze: t.snooze, onSnooze: () => { const at = Date.now() + t.snooze * 60000; this.trigs.push(Object.assign({}, t, {id: t.id + '_s' + at, at})); }}); return; }
    const m = t.modes || []; if (m.includes('vib') || m.includes('vibn')) buzz(400);
    if (m.includes('full')) { Ring.show({time: t.time || new Date().toTimeString().slice(0, 5), title: t.title, cat: {todo: '📝 代辦', plan: '🗓️ 計劃', prog: '📈 進度', focus: '⏱ 專注'}[t.kind], icon: {todo: '📝', plan: '🗓️', prog: '📈', focus: '⏱'}[t.kind], todo: t.kind === 'todo', snooze: t.kind === 'todo' ? 10 : 0, sound: m.includes('vib') || m.includes('vibn') ? {k: 'none'} : null, onDone: () => applyAct({a: 'done', kind: t.kind, ref: t.ref}) }); return; }
    if (m.includes('vib')) return; try { if (window.Notification && Notification.permission === 'granted') new Notification(t.title, {body: t.body}); else toast('🔔 ' + t.title, 5000); } catch (e) { toast('🔔 ' + t.title, 5000); }
    if (m.includes('notif')) beep(); }
};
/* 手機端（通知按鈕、全螢幕提醒）做的動作：完成代辦、延後 */
function applyAct(x) { if (!x) return; if (x.kind === 'todo' || x.kind == null) { const t = DB.todos.find(t => t.id === x.ref); if (!t) return;
    if (x.a === 'done') { t.done = true; t.doneAt = x.at || Date.now(); if (t.type === 'list') (t.items || []).forEach(i => i.done = true); }
    else if (x.a === 'snooze' && x.to) { const d = new Date(x.to); (t.post = t.post || []).push({from: t.date + ' ' + (t.time || ''), to: ymd(d) + ' ' + d.toTimeString().slice(0, 5), at: Date.now()}); t.date = ymd(d); t.time = d.toTimeString().slice(0, 5); }
    saveTodos(); }
  if (x.kind === 'prog' && x.a === 'open') setTimeout(() => { showTab('Prog'); checkIn(x.ref); }, 300);
  if (x.kind === 'alarm' && x.a === 'sleepoff') { S.sleepOn = false; saveS(); }
  if (x.kind === 'cat') { const c = DB.acats.find(c => c.id === x.ref); if (c) { c.on = !!x.on; saveAlarms(); } }
  refreshAll(); }
function nativeActs() { if (!IS_APP || !NB.actTake) return; try { const L = JSON.parse(NB.actTake() || '[]'); L.forEach(applyAct); } catch (e) {} try { if (NB.dndState) { const on = NB.dndState(); if (on !== !!S.sleepOn && !on) { S.sleepOn = false; saveS(); } } } catch (e) {} }
window.__nbEvt = (type, json) => { let d = {}; try { d = JSON.parse(json); } catch (e) {} if (type === 'act') nativeActs(); else if (type === 'perm' && curTab === 'Set') renderSet(); else if (type === 'resched') syncSched(); };

/* ---------- 權限狀態 ---------- */
const PERMS = [
  ['notif', '🔔', '通知', '鬧鐘、代辦提醒、每晚進度確認', 'POST_NOTIFICATIONS'],
  ['exact', '⏰', '精確鬧鐘', '準時響鈴（不會被省電延後）', 'SCHEDULE_EXACT_ALARM／USE_EXACT_ALARM・AlarmManager.setAlarmClock'],
  ['full', '🖥️', '全螢幕通知', '鎖定畫面直接跳出響鈴畫面', 'USE_FULL_SCREEN_INTENT'],
  ['dnd', '🌙', '勿擾權限', '睡眠模式開關手機的勿擾', 'ACCESS_NOTIFICATION_POLICY・NotificationManager.setInterruptionFilter'],
  ['cal', '📅', '讀取日曆', '在計劃頁顯示手機／Google 日曆', 'READ_CALENDAR・CalendarContract'],
  ['write', '☀️', '修改系統設定', '睡眠模式調暗螢幕亮度', 'WRITE_SETTINGS・Settings.System.SCREEN_BRIGHTNESS'],
  ['battery', '🔋', '不限制電池用量', '避免手機省電把鬧鐘擋掉（建議開啟）', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'],
  ['overlay', '🪟', '顯示在其他 App 上層', '用手機時鬧鐘跳出上方卡片，往上滑掉＝關閉', 'SYSTEM_ALERT_WINDOW・WindowManager TYPE_APPLICATION_OVERLAY']
];
function permState() { if (!IS_APP || !NB.permState) return null; try { return JSON.parse(NB.permState()); } catch (e) { return null; } }
function refreshAll() { if (curTab === 'Alarm') renderAlarm(); else if (curTab === 'Todo') renderTodo(); else if (curTab === 'Plan') renderPlan(); else if (curTab === 'Prog') renderProg(); else if (curTab === 'Set') renderSet(); }
