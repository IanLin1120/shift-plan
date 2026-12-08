/* ============================================================
   班表引擎：政府行事曆（國定假日、補假、補班）、公司行事曆、輪班循環、手動換班
   ============================================================ */
/* 政府行政機關辦公日曆（人事行政總處公告）：off＝放假（含週末的節日）、work＝週末補班。
   內建 2026、2027；設定頁可以線上更新（資料來源：TaiwanCalendar 開放資料，每年 6 月公告隔年） */
const TW_HOL_BUILTIN = {
  2026: {off: {'0101': '開國紀念日', '0215': '小年夜', '0216': '農曆除夕', '0217': '春節', '0218': '春節', '0219': '春節', '0220': '春節補假', '0227': '和平紀念日補假', '0228': '和平紀念日',
    '0403': '兒童節補假', '0404': '兒童節', '0405': '清明節', '0406': '清明節補假', '0501': '勞動節', '0619': '端午節', '0925': '中秋節', '0928': '教師節', '1009': '國慶日補假', '1010': '國慶日',
    '1025': '臺灣光復節', '1026': '光復節補假', '1225': '行憲紀念日'}, work: {}},
  2027: {off: {'0101': '開國紀念日', '0204': '小年夜', '0205': '農曆除夕', '0206': '春節', '0207': '春節', '0208': '春節', '0209': '春節補假', '0210': '春節補假', '0228': '和平紀念日', '0301': '和平紀念日補假',
    '0404': '兒童節', '0405': '清明節', '0406': '兒童節補假', '0430': '勞動節補假', '0501': '勞動節', '0609': '端午節', '0915': '中秋節', '0928': '教師節', '1010': '國慶日', '1011': '國慶日補假',
    '1025': '臺灣光復節', '1224': '行憲紀念日補假', '1225': '行憲紀念日', '1231': '元旦補假'}, work: {}}
};
let TW_HOL = Object.assign({}, TW_HOL_BUILTIN);

const DEF_TYPES = [
  {id: 'W', code: 'W', name: '上班', short: '班', color: '#a2613a', start: '08:00', end: '17:00', off: false},
  {id: 'O', code: 'O', name: '休假', short: '休', color: '#5f8a4a', start: '', end: '', off: true}
];
const MORE_TYPES = [['D', '早班', '早', '#c98a2b', '07:00', '15:00'], ['E', '中班', '中', '#3f7a74', '15:00', '23:00'], ['N', '夜班', '夜', '#4a4f8c', '23:00', '07:00']];
const DB = {sh: null, alarms: [], acats: [], todos: [], plans: [], projects: [], plog: []};
const saveSh = debounce(() => { IDB.put('kv', 'sh', DB.sh).catch(saveErr); dataChanged(); }, 200);

function shDefault() { return {types: DEF_TYPES.map(t => Object.assign({}, t)), src: {kind: 'day'}, roster: {}, notes: {},
  pattern: {seq: ['W', 'W', 'O', 'O'], start: ymd(new Date())}, day: {days: [1, 2, 3, 4, 5], hol: true}, chosen: false}; }

const mmdd = k => k.slice(5, 7) + k.slice(8, 10);
const holYear = y => TW_HOL[y] || null;
/* 政府：這天是不是放假（含週末，扣掉補班） */
function govOff(k) { const d = ymdDate(k), H = holYear(d.getFullYear()), m = mmdd(k), we = d.getDay() === 0 || d.getDay() === 6;
  if (H) { if (H.work && H.work[m]) return false; if (H.off && H.off[m]) return true; } return we; }
/* 國定假日名稱（含補假；一般週末回傳空字串） */
function holName(k) { const d = ymdDate(k), H = holYear(d.getFullYear()); return H && H.off ? H.off[mmdd(k)] || '' : ''; }
const govWorkMakeup = k => { const H = holYear(+k.slice(0, 4)); return !!(H && H.work && H.work[mmdd(k)]); };
function compEvent(k) { return ''; }
const typeOf = code => (DB.sh.types.find(t => t.code === code) || DB.sh.types.find(t => t.id === code)) || null;
const offCode = () => (DB.sh.types.find(t => t.off) || DB.sh.types[0]).code;
const workCode = () => (DB.sh.types.find(t => !t.off) || DB.sh.types[0]).code;
const dayDiff = (a, b) => Math.round((ymdDate(b) - ymdDate(a)) / 864e5);

/* 這天的班別（手動換班＞匯入的班表＞自動規則） */
function autoShift(k) { const sh = DB.sh, s = sh.src || {};
  if (s.kind === 'pattern') { const p = sh.pattern; if (!p.seq.length) return null; const n = dayDiff(p.start, k), L = p.seq.length; return p.seq[((n % L) + L) % L]; }
  if (s.kind === 'day') { const d = ymdDate(k).getDay(), mk = govWorkMakeup(k); if (sh.day.hol && holName(k)) return offCode(); if (mk && sh.day.hol) return workCode(); return sh.day.days.includes(d) ? workCode() : offCode(); }
  return null; }
function shiftOf(k) { const sh = DB.sh; if (!sh) return null; const code = sh.roster[k] || autoShift(k); return code ? typeOf(code) : null; }
const isMyWork = k => { const t = shiftOf(k); return t ? !t.off : !govOff(k); };
function srcShort() { const s = DB.sh.src || {}; return s.kind === 'pattern' ? '輪班循環' : s.kind === 'day' ? '常日班' : '未設定'; }
function srcLabel() { const s = DB.sh.src || {}; if (s.kind === 'import') return '匯入的班表';
  return {pattern: '輪班循環（' + DB.sh.pattern.seq.map(c => (typeOf(c) || {}).short || c).join('') + '）', day: '常日班（政府行事曆）', none: '未設定'}[s.kind] || '未設定'; }

/* 月曆格子：班別小方塊＋節日／公司活動（鬧鐘頁、班表、選日期共用） */
const shChip = t => t ? `<i class="shC" style="--c:${t.color}">${esc(t.short || t.name.slice(0, 1))}</i>` : '';
function shCellExtra(k) { const t = shiftOf(k), h = holName(k), ev = compEvent(k); return shChip(t) + (h ? `<small class="hol">${esc(h.replace(/補假$/, '補').replace(/紀念日|節$/, '').slice(0, 3))}</small>` : ev ? `<small class="cev">${esc(ev.slice(0, 4))}</small>` : ''); }

/* 通用月曆（外觀與日日帳本一樣）：o.sel 選取的日子、o.cell(k) 格子內容、o.cls(k) 額外 class */
function calMonth(Y, Mo, o) { o = o || {}; const first = new Date(Y, Mo, 1), nd = new Date(Y, Mo + 1, 0).getDate(), today = ymd(new Date()), ws = 0; let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<span class="cd emp"></span>';
  for (let d = 1; d <= nd; d++) { const k = ymd(new Date(Y, Mo, d)), dow = (first.getDay() + d - 1) % 7, gh = holName(k);
    cells += `<button class="cd ${k === o.sel || (o.multi && o.multi.has(k)) ? 'sel' : ''} ${k === today ? 'tdy' : ''} ${dow === 0 || dow === 6 || gh ? 'we' : ''} ${o.cls ? o.cls(k) : ''}" data-d="${k}"><b>${d}</b>${o.lunar === false ? '' : (x => x ? `<i class="lun ${x.c}">${esc(x.t)}</i>` : '<i class="lun"></i>')(calSub(k))}${o.cell ? o.cell(k) : ''}</button>`; }
  return `<div class="cal card ${o.extra || ''}">${calHead(Y, Mo)}<div class="calWd">${MWD.map((w, i) => `<span class="${i === 0 || i === 6 ? 'we' : ''}">${w}</span>`).join('')}</div><div class="calG">${cells}</div></div>`; }
/* 月曆頁首的切換：回傳 true 代表已處理（st.ym = [年, 月]） */
async function calNavClick(t, st, redraw) { const a = t.dataset.a; if (a !== 'pm' && a !== 'nm' && a !== 'ymY' && a !== 'ymM') return false;
  let [Y, Mo] = st.ym; if (a === 'pm' || a === 'nm') { const d = new Date(Y, Mo + (a === 'pm' ? -1 : 1), 1); st.ym = [d.getFullYear(), d.getMonth()]; redraw(); return true; }
  const r = await ymPick(Y, Mo, a === 'ymY' ? 'y' : 'm'); if (r) { st.ym = r; redraw(); } return true; }
/* 左右滑動月曆換月 */
function calSwipe(box, st, redraw) { let x0 = null, y0 = 0; box.addEventListener('touchstart', e => { const c = e.target.closest('.cal'); if (!c) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, {passive: true});
  box.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .7) return;
    const d = new Date(st.ym[0], st.ym[1] + (dx < 0 ? 1 : -1), 1); st.ym = [d.getFullYear(), d.getMonth()]; buzz(10); redraw(); }, {passive: true}); }
/* datePick 預設的紅點：那天有代辦或計劃 */
function calDot(k) { return DB.todos.some(t => t.date === k) || plansOn(k).length > 0; }

/* ---------- 政府行事曆線上更新 ---------- */
async function holUpdate(manual) {
  const y0 = new Date().getFullYear(), got = [];
  for (const y of [y0, y0 + 1]) {
    for (const u of [`https://cdn.jsdelivr.net/gh/ruyut/TaiwanCalendar/data/${y}.json`, `https://raw.githubusercontent.com/ruyut/TaiwanCalendar/master/data/${y}.json`]) {
      try { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) continue; const L = await r.json(); if (!Array.isArray(L) || L.length < 300) continue;
        const off = {}, work = {}; L.forEach(x => { const d = String(x.date), m = d.slice(4), dt = new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)), we = dt.getDay() === 0 || dt.getDay() === 6, hol = x.isHoliday === true || x.isHoliday === '是' || x.isHoliday === 2;
          if (hol && (x.description || !we)) off[m] = x.description || '放假'; else if (!hol && we) work[m] = x.description || '補班'; });
        TW_HOL[y] = {off, work}; got.push(y); break; } catch (e) {}
    }
  }
  if (got.length) { await IDB.put('kv', 'hol', TW_HOL).catch(() => {}); S.holUpd = Date.now(); saveS(); dataChanged(); }
  if (manual) toast(got.length ? '✅ 已更新 ' + got.join('、') + ' 年政府行事曆' : '⚠️ 無法連線取得政府行事曆，先使用內建資料', 3500);
  return got;
}

/* ============================================================
   班表頁面（全螢幕面板）：班表來源、月曆、換班刷、班別管理、匯入
   ============================================================ */
const ShV = {ym: null, brush: null};
function openShift() {
  const now = new Date(); if (!ShV.ym) ShV.ym = [now.getFullYear(), now.getMonth()]; ShV.brush = null;
  const sh = sheet({title: '🗓️ 我的班表', full: true, foot: '<button class="btn" data-a="types">🎨 班別</button><button class="btn" data-a="import">📥 匯入</button><button class="btn pri" data-a="src">⚙️ 來源</button>', onClose() { renderAlarm(); }});
  const draw = () => { const [Y, Mo] = ShV.ym, pre = `${Y}-${String(Mo + 1).padStart(2, '0')}`, nd = new Date(Y, Mo + 1, 0).getDate(); const cnt = {};
    for (let d = 1; d <= nd; d++) { const t = shiftOf(`${pre}-${String(d).padStart(2, '0')}`); if (t) cnt[t.code] = (cnt[t.code] || 0) + 1; }
    const ovr = Object.keys(DB.sh.roster).filter(k => k.startsWith(pre)).length, evs = []; for (let d = 1; d <= nd; d++) { const k = `${pre}-${String(d).padStart(2, '0')}`, h = holName(k), e = compEvent(k), n = DB.sh.notes[k]; if (h) evs.push([k, '🎌 ' + h]); if (e) evs.push([k, '🏢 ' + e]); if (n) evs.push([k, '📝 ' + n]); }
    sh.body.innerHTML = `<div class="shSrc card" data-a="src"><span class="shSrcI">🏢</span><span class="grow"><small>目前班表</small><b>${esc(srcLabel())}</b></span><span class="acDGo">更改 ›</span></div>
      <div class="shBrush"><span class="small muted">換班刷：先選班別，再點月曆上的日子${ShV.brush ? '' : '（不選＝點日子改單天）'}</span><div class="chipRow">${DB.sh.types.map(t => `<button class="chip ${ShV.brush === t.code ? 'on' : ''}" data-brush="${esc(t.code)}">${shChip(t)} ${esc(t.name)}</button>`).join('')}<button class="chip ${ShV.brush === '__auto' ? 'on' : ''}" data-brush="__auto">↩ 還原自動</button></div></div>
      ${calMonth(Y, Mo, {cell: shCellExtra, cls: k => DB.sh.roster[k] ? 'ovr' : '', extra: 'shCal'})}
      <div class="shSum card">${DB.sh.types.map(t => `<span>${shChip(t)} ${esc(t.name)} <b>${cnt[t.code] || 0}</b> 天</span>`).join('')}${ovr ? `<span class="muted">✏️ 手動調整 ${ovr} 天 <button class="btn sm" data-a="clrM">清除本月調整</button></span>` : ''}</div>
      ${evs.length ? `<div class="h3">本月假日與活動</div><div class="shEv card">${evs.map(([k, t]) => `<div><span>${dayLabel(k).slice(5)}</span><b>${esc(t)}</b></div>`).join('')}</div>` : ''}
      <div class="small muted" style="margin-top:.6rem">紅色日期＝週末或國定假日。外框有 ✏️ 的格子是你手動換過班的日子。</div>`; };
  draw(); calSwipe(sh.body, ShV, draw);
  sh.body.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d],[data-brush]'); if (!t) return; buzz(8);
    if (t.dataset.brush) { ShV.brush = ShV.brush === t.dataset.brush ? null : t.dataset.brush; draw(); return; }
    if (await calNavClick(t, ShV, draw)) return;
    if (t.dataset.d) { const k = t.dataset.d; if (ShV.brush) { if (ShV.brush === '__auto') delete DB.sh.roster[k]; else DB.sh.roster[k] = ShV.brush; saveSh(); draw(); return; } await dayShiftSheet(k); draw(); return; }
    const a = t.dataset.a; if (a === 'src') { await shiftSource(); draw(); } else if (a === 'clrM') { const pre = `${ShV.ym[0]}-${String(ShV.ym[1] + 1).padStart(2, '0')}`; Object.keys(DB.sh.roster).filter(k => k.startsWith(pre)).forEach(k => delete DB.sh.roster[k]); saveSh(); draw(); } });
  sh.foot.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const a = b.dataset.a;
    if (a === 'types') await shiftTypes(); else if (a === 'import') await shiftImport(); else if (a === 'src') await shiftSource(); draw(); });
}
/* 單天換班：選班別、備註 */
function dayShiftSheet(k) { return new Promise(res => { const cur = shiftOf(k), auto = autoShift(k);
  const sh = sheet({title: '換班・' + dayLabel(k), onClose() { res(); }});
  const draw = () => { sh.body.innerHTML = `${holName(k) ? `<div class="callout">🎌 ${esc(holName(k))}</div>` : ''}${compEvent(k) ? `<div class="callout">🏢 ${esc(compEvent(k))}</div>` : ''}
    <div class="small muted" style="margin-bottom:.5rem">自動排的是「${esc((typeOf(auto) || {}).name || '未設定')}」，選一個改成這天的班別：</div>
    <div class="shPick">${DB.sh.types.map(t => `<button class="${cur && cur.code === t.code ? 'on' : ''}" data-c="${esc(t.code)}">${shChip(t)}<b>${esc(t.name)}</b><small>${t.off ? '休假' : esc((t.start || '') + (t.end ? '–' + t.end : ''))}</small></button>`).join('')}</div>
    ${DB.sh.roster[k] ? '<button class="btn block" data-c="__auto" style="margin-top:.6rem">↩ 還原成自動排班</button>' : ''}
    <div class="field" style="margin-top:.8rem"><label>這天的備註</label><input id="shNote" value="${esc(DB.sh.notes[k] || '')}" placeholder="例如：和小王換班、支援夜班"></div>`; };
  draw(); sh.body.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; buzz(12); const c = b.dataset.c; if (c === '__auto' || c === auto) delete DB.sh.roster[k]; else DB.sh.roster[k] = c; saveSh(); sh.close(); toast('✅ 已改成「' + ((typeOf(c === '__auto' ? auto : c) || {}).name || '') + '」，鬧鐘也會跟著換'); });
  sh.body.addEventListener('input', e => { if (e.target.id === 'shNote') { const v = e.target.value.trim(); if (v) DB.sh.notes[k] = v; else delete DB.sh.notes[k]; saveSh(); } }); }); }

/* 班表來源：公司行事曆（常日班／輪班 A／輪班 B）、輪班循環、政府行事曆的常日班 */
function shiftSource() { return new Promise(res => { const sh = sheet({title: '⚙️ 班表來源', full: true, foot: '<button class="btn pri block" data-a="ok">完成</button>', onClose() { res(); }}); const s = DB.sh.src;
  const draw = () => { const imp = Object.keys(DB.sh.roster).length;
    sh.body.innerHTML = `<div class="h3">🏛️ 政府行事曆</div>
      <button class="srcB wide ${s.kind === 'day' ? 'on' : ''}" data-k="day"><b>常日班${s.kind === 'day' ? '（使用中）' : ''}</b><small>週${DB.sh.day.days.map(d => MWD[d]).join('')}上班・國定假日放假</small></button>
      <div class="h3">🔁 輪班</div>
      <button class="srcB wide ${s.kind === 'pattern' ? 'on' : ''}" data-k="pattern"><b>輪班循環${s.kind === 'pattern' ? '（使用中）' : ''}</b><small>${DB.sh.pattern.seq.map(x => (typeOf(x) || {}).short || x).join('')}・${dayLabel(DB.sh.pattern.start).slice(5)} 起</small></button>
      <div class="h3">📥 公司班表</div>
      <button class="srcB wide" data-k="import"><b>匯入班表</b><small>${imp ? '已匯入 ' + imp + ' 天・' : ''}PDF、Excel、照片</small></button>
      <div class="callout" style="margin-top:1rem">匯入或手動換班的日子，會優先於上面的規則。</div>`; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; buzz(12);
    if (b.dataset.k === 'import') { await shiftImport(); draw(); return; }
    if (b.dataset.k === 'pattern') { const ok = await patternEdit(); if (!ok) return; DB.sh.src = {kind: 'pattern'}; }
    else if (b.dataset.k === 'day') { const ok = await dayEdit(); if (!ok) return; DB.sh.src = {kind: 'day'}; }
    Object.assign(s, DB.sh.src); DB.sh.chosen = true; saveSh(); draw(); toast('✅ 班表：' + srcLabel()); });
  sh.foot.onclick = () => sh.close(); }); }

const PATTERNS = [['做二休二', 'W W O O'], ['做四休二', 'W W W W O O'], ['做五休二', 'W W W W W O O'], ['做三休一', 'W W W O'], ['早早中中夜夜休休', 'D D E E N N O O'], ['早中夜休（四班二輪）', 'D D E E N N O O O O']];
function patternEdit() { return new Promise(res => { let ok = false; const p = DB.sh.pattern, seq = p.seq.slice(); let start = p.start;
  const sh = sheet({title: '🔁 輪班循環', full: true, foot: '<button class="btn" data-a="x">取消</button><button class="btn pri" data-a="ok">使用這個循環</button>', onClose() { res(ok); }});
  const draw = () => { sh.body.innerHTML = `<div class="small muted">常見循環（早／中／夜班會自動建立）：</div><div class="chipRow" style="margin:.4rem 0 1rem">${PATTERNS.map(([n, q], i) => `<button class="chip" data-pt="${i}">${n}</button>`).join('')}</div>
    <div class="h3">循環內容（${seq.length} 天一輪）</div><div class="seqBox card">${seq.map((c, i) => `<button class="seqI" data-rm="${i}">${shChip(typeOf(c))}<small>${i + 1}</small></button>`).join('') || '<span class="muted small">點下面的班別加入</span>'}</div>
    <div class="chipRow" style="margin:.5rem 0">${DB.sh.types.map(t => `<button class="chip" data-add="${esc(t.code)}">＋ ${shChip(t)} ${esc(t.name)}</button>`).join('')}<button class="chip" data-a="clr">清空</button></div>
    <div class="setR card"><div class="t"><b>第 1 天是哪一天</b><small>循環從這天開始算</small></div><button class="btn sm" data-a="start">${dayLabel(start)}</button></div>
    <div class="h3">預覽（接下來 14 天）</div><div class="seqPrev">${Array.from({length: 14}, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); const k = ymd(d), n = dayDiff(start, k), L = seq.length || 1; return `<span><small>${d.getMonth() + 1}/${d.getDate()}</small>${seq.length ? shChip(typeOf(seq[((n % L) + L) % L])) : ''}</span>`; }).join('')}</div>`; };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; buzz(8);
    if (b.dataset.pt) { const q = PATTERNS[+b.dataset.pt][1].split(' '); q.forEach(c => { if (!typeOf(c)) { const m = MORE_TYPES.find(x => x[0] === c); if (m) DB.sh.types.push({id: c, code: c, name: m[1], short: m[2], color: m[3], start: m[4], end: m[5], off: false}); } }); seq.length = 0; seq.push(...q); }
    else if (b.dataset.add) seq.push(b.dataset.add); else if (b.dataset.rm) seq.splice(+b.dataset.rm, 1); else if (b.dataset.a === 'clr') seq.length = 0;
    else if (b.dataset.a === 'start') { const k = await datePick(start); if (k) start = k; } draw(); });
  sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'ok') { if (!seq.length) { toast('循環至少要有一天'); return; } p.seq = seq; p.start = start; ok = true; saveSh(); } sh.close(); }; }); }
function dayEdit() { return new Promise(res => { let ok = false; const D = DB.sh.day, days = new Set(D.days); let hol = D.hol;
  const sh = sheet({title: '🏛️ 常日班', foot: '<button class="btn" data-a="x">取消</button><button class="btn pri" data-a="ok">使用</button>', onClose() { res(ok); }});
  const draw = () => { sh.body.innerHTML = `<div class="h3">上班的星期</div><div class="wkG">${MWD.map((w, i) => `<button class="${days.has(i) ? 'on' : ''}" data-w="${i}">${w}</button>`).join('')}</div>
    <div class="setR card" style="margin-top:.8rem"><div class="t"><b>依政府行事曆</b><small>國定假日、補假放假；週末補班日上班</small></div><button class="sw2 ${hol ? 'on' : ''}" data-a="hol"></button></div>`; };
  draw(); sh.body.onclick = e => { const b = e.target.closest('button'); if (!b) return; buzz(8); if (b.dataset.w) { const i = +b.dataset.w; days.has(i) ? days.delete(i) : days.add(i); } else if (b.dataset.a === 'hol') hol = !hol; draw(); };
  sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'ok') { D.days = [...days].sort(); D.hol = hol; ok = true; saveSh(); } sh.close(); }; }); }

/* 班別設定：代號、名稱、顏色、上下班時間、是否為休假 */
const SH_COLORS = ['#a2613a', '#c98a2b', '#9a6b12', '#5f8a4a', '#3f7a74', '#3f6185', '#4a4f8c', '#6e5896', '#a94f66', '#b8452f', '#7d6c57', '#3f3a34'];
function shiftTypes() { return new Promise(res => { const sh = sheet({title: '🎨 班別設定', full: true, foot: '<button class="btn pri block" data-a="add">＋ 新增班別</button>', onClose() { saveSh(); res(); }});
  const draw = () => { sh.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">鬧鐘可以設定「哪些班別要響」。匯入班表時，表上的文字（例如 早、夜、D、N）會對應到這裡的代號。按住 ☰ 拖曳排序。</div><div class="msL tyL">${DB.sh.types.map((t, i) => `<div class="msR tyR" data-i="${i}"><span class="grip"></span>
    <button class="tyC" data-a="col" style="--c:${t.color}">${esc(t.short)}</button><div class="grow"><b>${esc(t.name)}</b> <span class="muted small">代號 ${esc(t.code)}</span><small class="muted" style="display:block">${t.off ? '🌴 休假（上班鬧鐘不響）' : '🕘 ' + esc(t.start || '--:--') + ' – ' + esc(t.end || '--:--')}</small></div><button class="btn sm" data-a="ed">編輯</button></div>`).join('')}</div>`;
    sortable($('.tyL', sh.body), {item: '.msR', handle: '.grip', scroller: sh.body, onSort(f, t) { moveItem(DB.sh.types, f, t); saveSh(); draw(); }}); };
  draw();
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(10); const i = +b.closest('.msR').dataset.i, t = DB.sh.types[i];
    if (b.dataset.a === 'col') { t.color = SH_COLORS[(SH_COLORS.indexOf(t.color) + 1) % SH_COLORS.length]; saveSh(); draw(); } else { await typeEdit(t); draw(); } });
  sh.foot.onclick = async () => { buzz(10); const t = {id: 'T' + uid(), code: '', name: '', short: '', color: SH_COLORS[DB.sh.types.length % SH_COLORS.length], start: '08:00', end: '17:00', off: false}; if (await typeEdit(t, true)) { DB.sh.types.push(t); saveSh(); draw(); } }; }); }
function typeEdit(t, isNew) { return new Promise(res => { let ok = false; const o = Object.assign({}, t);
  const sh = sheet({title: isNew ? '新增班別' : '編輯班別', foot: `${isNew ? '' : '<button class="btn danger" data-a="del" style="flex:0 0 auto">刪除</button>'}<button class="btn pri" data-a="ok">儲存</button>`, onClose() { res(ok); }});
  const draw = () => { sh.body.innerHTML = `<div class="fld2"><div class="field"><label>名稱</label><input id="tyN" value="${esc(o.name)}" placeholder="例如：早班"></div><div class="field"><label>月曆上顯示（1 字）</label><input id="tyS" value="${esc(o.short)}" maxlength="2" placeholder="早"></div></div>
    <div class="field"><label>代號（班表上的文字，可以多個用逗號分開）</label><input id="tyC" value="${esc(o.code + (o.alias ? ',' + o.alias : ''))}" placeholder="例如：D,早,07"></div>
    <div class="setR card"><div class="t"><b>這是休假</b><small>休假日不會響「上班日」的鬧鐘</small></div><button class="sw2 ${o.off ? 'on' : ''}" data-a="off"></button></div>
    ${o.off ? '' : `<div class="fld2"><button class="tpBtn" data-a="st"><small>上班</small><b>${esc(o.start || '--:--')}</b></button><button class="tpBtn" data-a="en"><small>下班</small><b>${esc(o.end || '--:--')}</b></button></div>`}
    <div class="h3">顏色</div><div class="colG">${SH_COLORS.map(c => `<button class="${o.color === c ? 'on' : ''}" data-col="${c}" style="--c:${c}"></button>`).join('')}</div>`; };
  const sync = () => { const n = $('#tyN', sh.body), s = $('#tyS', sh.body), c = $('#tyC', sh.body); if (n) o.name = n.value.trim(); if (s) o.short = s.value.trim(); if (c) { const L = c.value.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean); o.code = L[0] || ''; o.alias = L.slice(1).join(','); } };
  draw(); sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a],[data-col]'); if (!b) return; buzz(8); sync();
    if (b.dataset.col) o.color = b.dataset.col; else if (b.dataset.a === 'off') o.off = !o.off; else if (b.dataset.a === 'st' || b.dataset.a === 'en') { const v = await timePick(b.dataset.a === 'st' ? o.start : o.end); if (v != null) o[b.dataset.a === 'st' ? 'start' : 'end'] = v; } draw(); });
  sh.foot.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; sync();
    if (b.dataset.a === 'del') { if (DB.sh.types.length <= 1) return; if (!await ask(`刪除班別「${t.name}」？用到它的換班紀錄會改回自動排班。`, '刪除', true)) return; DB.sh.types.splice(DB.sh.types.indexOf(t), 1); Object.keys(DB.sh.roster).forEach(k => { if (DB.sh.roster[k] === t.code) delete DB.sh.roster[k]; }); saveSh(); sh.close(); return; }
    if (!o.name) { toast('請輸入名稱'); return; } if (!o.code) o.code = o.short || o.name.slice(0, 1); if (!o.short) o.short = o.name.slice(0, 1);
    if (DB.sh.types.some(x => x !== t && x.code === o.code)) { toast('代號「' + o.code + '」已經有其他班別使用'); return; }
    const old = t.code; Object.assign(t, o); if (old && old !== t.code) { Object.keys(DB.sh.roster).forEach(k => { if (DB.sh.roster[k] === old) DB.sh.roster[k] = t.code; }); DB.sh.pattern.seq = DB.sh.pattern.seq.map(c => c === old ? t.code : c); }
    ok = true; sh.close(); }; }); }
/* 班表上的文字對應到班別（代號、別名、名稱、簡稱都比對；休、OFF、假… 視為休假） */
function codeToType(txt) { const s = String(txt == null ? '' : txt).trim(); if (!s) return null; const u = s.toUpperCase();
  const t = DB.sh.types.find(t => t.code.toUpperCase() === u || (t.alias || '').toUpperCase().split(',').includes(u) || t.name === s || t.short === s);
  if (t) return t; if (/^(休|例|假|OFF|O|X|R|－|-|\/)$|休|假/i.test(s)) return DB.sh.types.find(t => t.off) || null; return null; }

/* ============================================================
   匯入班表：Excel／CSV、PDF（讀文字或依格子顏色）、照片（AI 辨識）
   ============================================================ */
function loadScript(src, glob) { return new Promise((res, rej) => { if (glob && window[glob]) { res(window[glob]); return; } const s = document.createElement('script'); s.src = src; s.onload = () => res(glob ? window[glob] : true); s.onerror = () => rej(new Error('載入 ' + src + ' 失敗')); document.head.append(s); }); }
let pdfjsP = null; function pdfjs() { if (!pdfjsP) pdfjsP = import(new URL('vendor/pdf.mjs', location.href).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.mjs', location.href).href; return m; }).catch(e => { pdfjsP = null; throw e; }); return pdfjsP; }

function shiftImport() { return new Promise(res => { const sh = sheet({title: '📥 匯入班表', onClose() { res(); }});
  sh.body.innerHTML = `<div class="impG"><button class="card" data-k="xls"><i>📊</i><b>Excel／CSV</b><small>點你的名字那一列，自動讀出每天的班別</small></button>
    <button class="card" data-k="pdf"><i>📄</i><b>PDF 行事曆</b><small>依格子顏色辨識上班、休假（例如公司年度行事曆）</small></button>
    <button class="card" data-k="claude"><i>🤖</i><b>傳給 Claude</b><small>照片或 PDF 分享給 Claude App 辨識，不用金鑰</small></button>
    <button class="card" data-k="ai"><i>✨</i><b>Gemini 辨識</b><small>用 Gemini 金鑰直接辨識照片或 PDF</small></button>
    <button class="card" data-k="txt"><i>⌨️</i><b>貼上文字</b><small>一天一個代號，例如：早早中中夜夜休休</small></button></div>`;
  sh.body.onclick = async e => { const b = e.target.closest('[data-k]'); if (!b) return; buzz(12); const k = b.dataset.k; sh.close();
    try { if (k === 'xls') await impExcel(); else if (k === 'pdf') await impPdf(); else if (k === 'claude') await impClaude(); else if (k === 'ai') await impAI(); else await impText(); } catch (er) { busy(false); toast('⚠️ ' + (er.message || er), 4000); } }; }); }
/* 匯入結果確認：{days: {'2027-01-03': 'W'…}}，未知代號先建立班別 */
async function impApply(map, unknown) {
  for (const u of unknown || []) { if (codeToType(u)) continue; const m = MORE_TYPES.find(x => x[0] === u.toUpperCase() || x[2] === u || x[1] === u); const t = m ? {id: 'T' + uid(), code: u, name: m[1], short: m[2], color: m[3], start: m[4], end: m[5], off: false} : {id: 'T' + uid(), code: u, name: u, short: u.slice(0, 1), color: SH_COLORS[DB.sh.types.length % SH_COLORS.length], start: '08:00', end: '17:00', off: false}; DB.sh.types.push(t); }
  const ks = Object.keys(map).sort(); if (!ks.length) { toast('沒有讀到任何日子'); return; }
  const cnt = {}; ks.forEach(k => { const t = codeToType(map[k]); if (t) cnt[t.name] = (cnt[t.name] || 0) + 1; });
  if (!await ask(`讀到 ${ks.length} 天（${dayLabel(ks[0])} ～ ${dayLabel(ks[ks.length - 1])}）\n${Object.entries(cnt).map(([n, c]) => n + ' ' + c + ' 天').join('、')}\n\n要寫入班表嗎？這些日子會以匯入的班別為準。`, '寫入班表')) return;
  ks.forEach(k => { const t = codeToType(map[k]); if (t) DB.sh.roster[k] = t.code; }); saveSh(); buzz(30); toast('✅ 已匯入 ' + ks.length + ' 天的班表');
}
function findYM(texts) { const s = texts.join(' '); let m = s.match(/(20\d{2})\s*[年\/\-.]\s*(\d{1,2})\s*月?/); if (m) return [+m[1], +m[2] - 1];
  m = s.match(/(1[0-2]\d)\s*年\s*(\d{1,2})\s*月/); if (m) return [+m[1] + 1911, +m[2] - 1]; m = s.match(/(20\d{2})/); const y = m ? +m[1] : null; m = s.match(/(\d{1,2})\s*月/); return y || m ? [y, m ? +m[1] - 1 : null] : null; }
async function impExcel() {
  const f = (await pickFile('.xlsx,.xls,.xlsb,.ods,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))[0]; if (!f) return;
  busy('讀取 Excel…'); const X = await loadScript('vendor/xlsx.js', 'XLSX'); const wb = X.read(await f.arrayBuffer(), {type: 'array', cellDates: true}); busy(false);
  let si = 0; const pickSheet = async () => { if (wb.SheetNames.length < 2) return 0; return new Promise(r => { const s2 = sheet({title: '選擇工作表', onClose() { r(si); }}); s2.body.innerHTML = `<div class="spk c2">${wb.SheetNames.map((n, i) => `<button data-i="${i}"><span>${esc(n)}</span></button>`).join('')}</div>`; s2.body.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { si = +b.dataset.i; s2.close(); } }; }); };
  si = await pickSheet(); const ws = wb.Sheets[wb.SheetNames[si]], G = X.utils.sheet_to_json(ws, {header: 1, raw: false, defval: ''});
  if (!G.length) { toast('這個工作表是空的'); return; }
  /* 找日期列：一列裡有最多 1~31 連續數字（或日期） */
  let hr = -1, best = 0; const dayNum = v => { const s = String(v).trim(); let m = s.match(/^(\d{1,2})$/); if (m && +m[1] >= 1 && +m[1] <= 31) return +m[1]; m = s.match(/(\d{1,2})[\/\-](\d{1,2})$/); if (m) return +m[2]; m = s.match(/^\d{4}[\/\-]\d{1,2}[\/\-](\d{1,2})/); if (m) return +m[1]; return 0; };
  G.slice(0, 40).forEach((row, r) => { let run = 0, mx = 0, prev = 0; row.forEach(v => { const d = dayNum(v); if (d && d === prev + 1) run++; else run = d === 1 ? 1 : 0; prev = d || 0; mx = Math.max(mx, run); }); if (mx > best) { best = mx; hr = r; } });
  if (best < 7) { toast('找不到日期那一列（需要有 1、2、3… 的日期），改用 AI 匯入試試看', 4000); return; }
  const cols = []; G[hr].forEach((v, c) => { const d = dayNum(v); if (d) cols.push([c, d]); });
  let ym = findYM([wb.SheetNames[si]].concat(G.slice(0, hr + 1).flat().map(String))) || [null, null]; const now = new Date(); if (ym[0] == null) ym[0] = now.getFullYear(); if (ym[1] == null) ym[1] = now.getMonth();
  /* 讓使用者點自己的那一列 */
  const row = await new Promise(r => { let picked = -1; const s2 = sheet({title: '點你的那一列（通常是你的名字）', full: true, foot: '<button class="btn" data-a="ym">📅 月份</button><button class="btn pri" data-a="ok">使用這一列</button>', onClose() { r(picked >= 0 ? {picked, ym} : null); }});
    let sel = -1; const draw = () => { s2.title(`點你的那一列・${ym[0]} 年 ${ym[1] + 1} 月`); s2.body.innerHTML = `<div class="small muted" style="margin-bottom:.5rem">日期在第 ${hr + 1} 列（${cols.length} 天）。月份不對就按左下「📅 月份」。</div><div class="xlsW"><table class="xlsT">${G.slice(0, Math.min(G.length, 120)).map((rw, i) => `<tr data-r="${i}" class="${i === hr ? 'hd' : ''} ${i === sel ? 'on' : ''}">${rw.slice(0, Math.max(...cols.map(c => c[0])) + 1).map(v => `<td>${esc(String(v).slice(0, 8))}</td>`).join('')}</tr>`).join('')}</table></div>`; };
    draw(); s2.body.onclick = e => { const tr = e.target.closest('tr[data-r]'); if (!tr || +tr.dataset.r === hr) return; buzz(10); sel = +tr.dataset.r; draw(); };
    s2.foot.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'ym') { const y = await ymPick(ym[0], ym[1], 'y'); if (y) { const m = await ymPick(y[0], ym[1], 'm'); if (m) ym = m; else ym = [y[0], ym[1]]; } draw(); return; } if (sel < 0) { toast('先點你的那一列'); return; } picked = sel; s2.close(); }; });
  if (!row) return; let [Y, Mo] = row.ym; const map = {}, unk = new Set(); let lastD = 0;
  cols.forEach(([c, d]) => { if (d < lastD) { Mo++; if (Mo > 11) { Mo = 0; Y++; } } lastD = d; const v = String(G[row.picked][c] || '').trim(); if (!v) return; const k = ymd(new Date(Y, Mo, d)); map[k] = v; if (!codeToType(v)) unk.add(v); });
  if (unk.size && !await ask(`班表裡有這些還沒設定的代號：${[...unk].join('、')}\n會自動建立成新的班別（之後可以在「班別設定」改名稱、時間、顏色）。`, '繼續')) return;
  await impApply(map, [...unk]);
}
async function impText() { const v = await askText('一天一個代號（可以用空白或逗號分開），從你選的日期開始排', '', '例如：早早中中夜夜休休'); if (!v) return; const k0 = await datePick(ymd(new Date())); if (!k0) return;
  const L = /[,，\s]/.test(v.trim()) ? v.split(/[,，\s]+/).filter(Boolean) : [...v.trim()]; const map = {}, unk = new Set(); L.forEach((c, i) => { const d = ymdDate(k0); d.setDate(d.getDate() + i); map[ymd(d)] = c; if (!codeToType(c)) unk.add(c); }); await impApply(map, [...unk]); }
/* PDF：用 pdf.js 把第一頁畫出來，找每個月的「Sun…Sat／日…六」表頭與日期格子，取每格底色 → 讓使用者指定顏色代表什麼 */
async function impPdf() {
  const f = (await pickFile('application/pdf,.pdf'))[0]; if (!f) return; busy('讀取 PDF…');
  const P = await pdfjs(), doc = await P.getDocument({data: new Uint8Array(await f.arrayBuffer())}).promise, out = {}; let year = null;
  for (let pn = 1; pn <= Math.min(doc.numPages, 4); pn++) {
    const pg = await doc.getPage(pn), vp = pg.getViewport({scale: 3}), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; const g = cv.getContext('2d', {willReadFrequently: true});
    await pg.render({canvasContext: g, viewport: vp}).promise; const tc = await pg.getTextContent(), W = [];
    tc.items.forEach(it => { const s = it.str; if (!s || !s.trim()) return; const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]), h = Math.hypot(it.transform[2], it.transform[3]) * 3, w = it.width * 3;
      const parts = s.trim().split(/\s+/); if (parts.length === 1) W.push({x0: x, x1: x + w, y0: y - h, y1: y, s: parts[0]}); else { let cx = x; const per = w / s.length; s.split(/(\s+)/).forEach(p => { if (p.trim()) W.push({x0: cx, x1: cx + p.length * per, y0: y - h, y1: y, s: p}); cx += p.length * per; }); } });
    if (!year) { const ym = findYM(W.map(w => w.s)); if (ym && ym[0]) year = ym[0]; }
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = [['Sun', '日'], ['Mon', '一'], ['Tue', '二'], ['Wed', '三'], ['Thu', '四'], ['Fri', '五'], ['Sat', '六']];
    const heads = []; W.forEach((w, i) => { let m = MON.indexOf(w.s); if (m < 0) { const mm = w.s.match(/^(\d{1,2})月$/); if (mm) m = +mm[1] - 1; } if (m >= 0 && m < 12) heads.push([m, w]); });
    for (const [mi, h] of heads) {
      const suns = W.filter(w => DOW[0].includes(w.s) && w.y0 > h.y0 - 5 && w.y0 - h.y0 < 110 && w.x0 < h.x0 + 10); if (!suns.length) continue;
      const sun = suns.reduce((a, b) => (Math.abs(a.y0 - h.y0) + Math.abs(h.x0 - a.x0) / 3 < Math.abs(b.y0 - h.y0) + Math.abs(h.x0 - b.x0) / 3 ? a : b));
      const cols = DOW.map(d => { const L = W.filter(w => d.includes(w.s) && Math.abs(w.y0 - sun.y0) < 8 && w.x0 >= sun.x0 - 3).sort((a, b) => a.x0 - b.x0); return L[0] ? (L[0].x0 + L[0].x1) / 2 : null; });
      if (cols.some(c => c == null)) continue; const cw = (cols[6] - cols[0]) / 6;
      const nums = W.filter(w => /^\d{1,2}$/.test(w.s) && (w.x0 + w.x1) / 2 > cols[0] - cw / 2 && (w.x0 + w.x1) / 2 < cols[6] + cw / 2 && w.y0 > sun.y1 - 12 && w.y0 < sun.y1 + 450 && (w.y1 - w.y0) >= (sun.y1 - sun.y0) * .9);
      const ys = [...new Set(nums.map(w => Math.round(w.y0)))].sort((a, b) => a - b), rows = []; ys.forEach(y => { if (!rows.length || y - rows[rows.length - 1] > (sun.y1 - sun.y0) * 1.2) rows.push(y); });
      if (rows.length < 4) continue; const gaps = rows.slice(1).map((y, i) => y - rows[i]).sort((a, b) => a - b), rh = gaps[Math.floor(gaps.length / 2)];
      const Y = year || new Date().getFullYear(), first = new Date(Y, mi, 1).getDay(), nd = new Date(Y, mi + 1, 0).getDate();
      for (let d = 1; d <= nd; d++) { const idx = first + d - 1, r = Math.floor(idx / 7), c = idx % 7; if (r >= rows.length) continue;
        const x0 = cols[c] - cw * .46, x1 = cols[c] + cw * .46, y0 = rows[r] + rh * .1, y1 = y0 + rh * .78; const px = g.getImageData(Math.round(x0), Math.round(y0), Math.max(1, Math.round(x1 - x0)), Math.max(1, Math.round(y1 - y0))).data, cnt = {};
        for (let i = 0; i < px.length; i += 8) { if (px[i] + px[i + 1] + px[i + 2] < 330) continue; const q = [px[i] >> 5, px[i + 1] >> 5, px[i + 2] >> 5].join(','); cnt[q] = (cnt[q] || 0) + 1; }
        const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (top) out[ymd(new Date(Y, mi, d))] = top[0]; }
    }
  }
  busy(false); const ks = Object.keys(out); if (ks.length < 28) { if (await ask('這份 PDF 讀不到月曆格子（可能是掃描圖片）。要改用 AI 辨識嗎？', '用 AI 辨識')) impAI(f); return; }
  /* 顏色分組，讓使用者指定每種顏色代表什麼 */
  const grp = {}; ks.forEach(k => { (grp[out[k]] = grp[out[k]] || []).push(k); }); const colors = Object.keys(grp).sort((a, b) => grp[b].length - grp[a].length);
  const rgb = q => 'rgb(' + q.split(',').map(v => v * 32 + 16).join(',') + ')';
  const asg = {}; colors.forEach(c => { const v = c.split(',').map(Number); const off = (v[1] >= v[0] && v[1] > v[2] + 1) || (v[0] >= 6 && v[2] >= 6 && v[1] <= 4); asg[c] = off ? offCode() : workCode(); });
  const ok = await new Promise(r => { let done = false; const s2 = sheet({title: '🎨 每種顏色代表什麼？', full: true, foot: '<button class="btn pri block" data-a="ok">寫入班表</button>', onClose() { r(done); }});
    const draw = () => { s2.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">讀到 ${year || ''} 年 ${ks.length} 天、${colors.length} 種格子顏色。對照 PDF 的圖例，替每種顏色選班別（輪班表：「黃底＝A 班上班」就把黃色設成上班）。</div>${colors.map(c => `<div class="pcR card"><span class="pcS" style="background:${rgb(c)}"></span><div class="grow"><b>${grp[c].length} 天</b><small class="muted" style="display:block">例如 ${grp[c].slice(0, 4).map(k => k.slice(5).replace('-', '/')).join('、')}</small></div><div class="chipRow">${DB.sh.types.map(t => `<button class="chip ${asg[c] === t.code ? 'on' : ''}" data-c="${c}" data-t="${esc(t.code)}">${esc(t.name)}</button>`).join('')}<button class="chip ${asg[c] === '' ? 'on' : ''}" data-c="${c}" data-t="">略過</button></div></div>`).join('')}`; };
    draw(); s2.body.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; buzz(8); asg[b.dataset.c] = b.dataset.t; draw(); }; s2.foot.onclick = () => { done = true; s2.close(); }; });
  if (!ok) return; const map = {}; ks.forEach(k => { if (asg[out[k]]) map[k] = asg[out[k]]; }); await impApply(map, []);
}
/* AI：把照片或 PDF 交給 Gemini，請它回傳每天的班別 */
async function impAI(file) {
  if (!S.aikey) { if (await ask('AI 辨識需要 Gemini 金鑰（免費申請）。要到設定頁貼上金鑰嗎？', '前往設定')) { showTab('Set'); setTimeout(() => { const e = $('#sA'); if (e) e.scrollIntoView({block: 'center'}); }, 300); } return; }
  const f = file || (await pickFile('image/*,application/pdf'))[0]; if (!f) return;
  const who = await askText('班表上你的名字、員工編號或班別（例如：林志明、A 班、常日班）', S.myName || '', '例如：A 班'); if (who == null) return; S.myName = who.trim(); saveS();
  busy('🤖 AI 辨識班表中…'); try {
    const types = DB.sh.types.map(t => `${t.code}=${t.name}${t.off ? '(休假)' : ''}`).join('、');
    const prompt = `這是一份班表或公司行事曆。請找出「${who || '這個人'}」每一天的班別。可用的班別代號：${types}。表上若是用顏色區分上班／休假，請依圖例判斷。看不出年份就用 ${new Date().getFullYear()}。只輸出 JSON：{"year":2027,"days":{"2027-01-01":"代號",...}}，代號盡量用上面列出的；表上若有其他班別就直接輸出表上的文字。`;
    const j = await geminiJSON([{text: prompt}, {inlineData: {mimeType: f.type || 'image/jpeg', data: await blobB64(f)}}]); busy(false);
    const map = {}, unk = new Set(); Object.entries(j.days || {}).forEach(([k, v]) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return; map[k] = String(v); if (!codeToType(v)) unk.add(String(v)); });
    await impApply(map, [...unk]);
  } catch (e) { busy(false); throw e; }
}
/* Gemini 呼叫（文字／圖片 → JSON） */
const AI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
async function geminiJSON(parts) { const models = S.aimodel === 'lite' ? ['gemini-flash-lite-latest'] : S.aimodel === 'flash' ? ['gemini-flash-latest'] : ['gemini-flash-latest', 'gemini-flash-lite-latest']; let last;
  for (const m of models) { try { const r = await fetch(`${AI_BASE}/${m}:generateContent`, {method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': S.aikey}, body: JSON.stringify({contents: [{role: 'user', parts}], generationConfig: {responseMimeType: 'application/json', temperature: 0}})});
      const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'HTTP ' + r.status); const t = (((j.candidates || [])[0] || {}).content || {}).parts; const txt = (t || []).map(p => p.text || '').join(''); return JSON.parse(txt.replace(/^```json|```$/g, '').trim()); } catch (e) { last = e; } }
  throw last || new Error('AI 沒有回應'); }
