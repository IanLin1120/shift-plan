'use strict';
/* ============================================================
   日日排程 — 核心：工具、資料儲存、主題、面板、拖曳排序（沿用日日帳本）
   ============================================================ */
const LNAMES = ['日日排程', '輪值鬧鐘', '時序手帳', '晨鐘計劃', '班表管家'];
let APP_NAME = '__NAME__';
const APP_VERSION = '__VER__';
const APP_VER = APP_VERSION;
/* 線上更新來源（GitHub Pages） */
const GH = {repo: 'https://github.com/IanLin1120/__REPO__', pages: 'https://ianlin1120.github.io/__REPO__/'};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const IS_APP = typeof window.NB === 'object' && !!window.NB; const NB = window.NB || {};
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };


/* ---------- IndexedDB ---------- */
const IDB = {
  db: null, mem: {kv: new Map()},
  open() { return new Promise(res => { try { const r = indexedDB.open('shiftplan', 1);
    r.onupgradeneeded = () => { const d = r.result; ['kv'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); }); };
    r.onsuccess = () => { IDB.db = r.result; res(true); }; r.onerror = () => res(false); r.onblocked = () => res(false); } catch (e) { res(false); } }); },
  run(store, mode, fn) { if (!IDB.db) return Promise.resolve(fn(null, IDB.mem[store]));
    return new Promise((res, rej) => { const t = IDB.db.transaction(store, mode), s = t.objectStore(store); let rq; try { rq = fn(s); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(rq && 'result' in rq ? rq.result : undefined); t.onerror = t.onabort = () => rej(t.error || new Error('儲存失敗')); }); },
  get(st, k) { return IDB.run(st, 'readonly', (s, m) => s ? s.get(k) : m.get(k)); },
  all(st) { return IDB.run(st, 'readonly', (s, m) => s ? s.getAll() : [...m.values()]); },
  keys(st) { return IDB.run(st, 'readonly', (s, m) => s ? s.getAllKeys() : [...m.keys()]); },
  put(st, k, v) { return IDB.run(st, 'readwrite', (s, m) => s ? s.put(v, k) : void m.set(k, v)); },
  del(st, k) { return IDB.run(st, 'readwrite', (s, m) => s ? s.delete(k) : void m.delete(k)); },
  clear(st) { return IDB.run(st, 'readwrite', (s, m) => s ? s.clear() : void m.clear()); }
};

/* ---------- 狀態 ---------- */
const S_DEF = {autoUpd: true, theme: 'auto', palette: 'earth', scale: 100, haptic: true, hapLv: 2, lname: 0, licon: 0, qsNotif: false, sleepGray: true, sleepDim: true, sleepDimLv: 10, aikey: '', gkey: '', mapC: null, ringDismiss: 'btn', calLunar: true, calFest: true, ringShow: 'auto', aimodel: 'auto', ttsModel: 'gemini-2.5-flash-preview-tts', onboard: false, fold: {},
  calSync: false, calIds: null, calShow: {todo: true, plan: true}, snoozeMin: 5, ringMin: 10, ramp: true, alarmVib: true, defSound: '', progCheck: '21:00', progOn: true, holUpd: 0, wkStart: 0, sleepOffFirst: true, sleepOffAt: '', planView: 'm'};
let S = Object.assign({}, S_DEF);
const saveS = debounce(() => { IDB.put('kv', 'S', S).catch(() => {}); try { localStorage.setItem('fm.theme', JSON.stringify({theme: S.theme, palette: S.palette, scale: S.scale})); } catch (e) {} }, 150);
function saveErr(e) { toast('⚠️ 儲存失敗：' + (e && e.message || e), 4000); }

/* ---------- 震動、提示 ---------- */
/* 震動：強度 0 關／1 弱／2 中／3 強。新版 APK 可直接控制馬達強度，舊版以震動時間長短代替 */
let buzzAt = 0;
function buzz(ms) { const lv = S.haptic === false ? 0 : (S.hapLv == null ? 2 : S.hapLv); if (!lv) return; const now = Date.now(); if (now - buzzAt < 45) return; buzzAt = now; ms = ms || 12;
  try { if (IS_APP && NB.vibrate2) NB.vibrate2(Math.round(ms * [0, .8, 1, 1.4][lv]), [0, 70, 150, 255][lv]); else { const d = Math.max(1, Math.round(ms * [0, .5, 1, 2.2][lv])); if (IS_APP && NB.vibrate) NB.vibrate(d); else if (navigator.vibrate) navigator.vibrate(d); } } catch (e) {} }
/* 所有可以點的按鈕、選項，點下去都震動一下 */
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button,select,[data-a],.chip,.res,.pl,.rc,.rrow,.catRow,label.sw,input[type=checkbox],.pin,summary')) buzz(12); }, true);
let toastT; function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.remove('undo'); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2400); }
/* 有「復原」按鈕的提示（刪除後 5 秒內可以救回來） */
function toastUndo(msg, undo) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span><button class="tUndo">↩ 復原</button>`; t.classList.add('on', 'undo'); clearTimeout(toastT);
  t.querySelector('.tUndo').onclick = e => { e.stopPropagation(); buzz(15); t.classList.remove('on', 'undo'); clearTimeout(toastT); undo(); };
  toastT = setTimeout(() => t.classList.remove('on', 'undo'), 5000); }
function busy(msg) { $('#busyT').textContent = msg || ''; $('#busy').classList.toggle('on', msg != null && msg !== false); }
function openUrl(u) { if (IS_APP && NB.openUrl) NB.openUrl(u); else window.open(u, '_blank', 'noopener'); }
async function copyText(t) { try { if (IS_APP && NB.copy) NB.copy(t); else await navigator.clipboard.writeText(t); toast('已複製'); } catch (e) { toast('無法複製'); } }

/* ---------- 主題配色（與網頁擷取相同：底色維持大地色，只換重點色） ---------- */
const PALETTES = {
  earth: {name: '大地棕', sw: '#a2613a', sd: '#e0a066'},
  moss: {name: '苔蘚綠', sw: '#5a7a44', sd: '#a8c787', l: {accent: '#5a7a44', 'accent-2': '#47622f'}, d: {accent: '#a8c787', 'accent-2': '#bcd69e', 'accent-fg': '#1a2410'}},
  teal: {name: '青瓷', sw: '#3f7a74', sd: '#86c4bb', l: {accent: '#3f7a74', 'accent-2': '#30625d'}, d: {accent: '#86c4bb', 'accent-2': '#9fd3cb', 'accent-fg': '#0d2421'}},
  indigo: {name: '靛藍', sw: '#3f6185', sd: '#97b7dc', l: {accent: '#3f6185', 'accent-2': '#304d6c'}, d: {accent: '#97b7dc', 'accent-2': '#adc7e6', 'accent-fg': '#0f1d2c'}},
  plum: {name: '紫藤', sw: '#6e5896', sd: '#b9a6e0', l: {accent: '#6e5896', 'accent-2': '#59467c'}, d: {accent: '#b9a6e0', 'accent-2': '#cabbe9', 'accent-fg': '#1e1430'}},
  rose: {name: '玫瑰', sw: '#a94f66', sd: '#eba0b2', l: {accent: '#a94f66', 'accent-2': '#8d3f54'}, d: {accent: '#eba0b2', 'accent-2': '#f2b5c3', 'accent-fg': '#2c0f17'}},
  amber: {name: '琥珀', sw: '#9a6b12', sd: '#e3b55a', l: {accent: '#9a6b12', 'accent-2': '#7e570d'}, d: {accent: '#e3b55a', 'accent-2': '#ecc679', 'accent-fg': '#2a1d04'}},
  ink: {name: '墨黑', sw: '#3f3a34', sd: '#ddd2c2', l: {accent: '#3f3a34', 'accent-2': '#2c2824'}, d: {accent: '#ddd2c2', 'accent-2': '#ebe2d5', 'accent-fg': '#1e1a15'}}
};
const isDark = () => S.theme === 'dark' || (S.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
let palStyle;
function applyTheme() {
  const root = document.documentElement, dark = isDark();
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  const p = PALETTES[S.palette] || PALETTES.earth, vars = (dark ? p.d : p.l) || {};
  if (!palStyle) { palStyle = document.createElement('style'); document.head.appendChild(palStyle); }
  palStyle.textContent = ':root:root{' + Object.keys(vars).map(k => '--' + k + ':' + vars[k]).join(';') + '}';
  root.style.setProperty('--ui', (S.scale || 100) / 100);
  const bg = dark ? '#1d1812' : '#efe5d3';
  const m = $('meta[name=theme-color]'); if (m) m.content = bg;
  try { if (IS_APP && NB.setBars) NB.setBars(bg, !dark); } catch (e) {}
}
if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

/* ---------- 底部面板、對話框 ---------- */
const sheets = [];
function sheet(o) {
  const w = el(`<div class="shWrap"><div class="shBg"></div><div class="sheet ${o.full ? 'full' : ''}"><div class="shHead"><b class="shTitle"></b><span class="shTools row"></span><button class="ic shX" aria-label="關閉">✕</button></div><div class="shBody"></div>${o.foot ? '<div class="shFoot"></div>' : ''}</div></div>`);
  $('.shTitle', w).textContent = o.title || '';
  const body = $('.shBody', w); if (typeof o.html === 'string') body.innerHTML = o.html; else if (o.html) body.append(o.html);
  if (o.foot) $('.shFoot', w).innerHTML = o.foot;
  const me = {el: w, body, foot: $('.shFoot', w), tools: $('.shTools', w), closed: false,
    title(t) { $('.shTitle', w).textContent = t; },
    close() { if (me.closed) return; me.closed = true; const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); w.classList.remove('on'); setTimeout(() => w.remove(), 260); if (o.onClose) o.onClose(); }};
  $('.shBg', w).onclick = () => me.close(); $('.shX', w).onclick = () => me.close();
  /* 先讓呼叫的地方把內容放進去、畫好，下一個畫格才開始滑上來，避免滑動時畫面破碎閃爍 */
  document.body.append(w); sheets.push(me); requestAnimationFrame(() => requestAnimationFrame(() => { if (!me.closed) w.classList.add('on'); })); return me;
}
function ask(msg, okLabel, danger, noLabel) {
  return new Promise(res => { let done = false;
    const w = el(`<div class="shWrap center"><div class="shBg"></div><div class="dlg"><p></p><div class="row"><button class="btn ghost" data-a="0">取消</button><button class="btn ${danger ? 'danger' : 'pri'}" data-a="1"></button></div></div></div>`);
    $('p', w).textContent = msg; $('[data-a="1"]', w).textContent = okLabel || '確定'; if (noLabel) $('[data-a="0"]', w).textContent = noLabel;
    const me = {el: w, closed: false, close(v) { if (done) return; done = true; me.closed = true; const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); w.classList.remove('on'); setTimeout(() => w.remove(), 220); res(!!v); }};
    $('.shBg', w).onclick = () => me.close(false); $$('button', w).forEach(b => b.onclick = () => me.close(b.dataset.a === '1'));
    document.body.append(w); w.offsetHeight; w.classList.add('on'); sheets.push(me); });
}
function askText(msg, val, ph) {
  return new Promise(res => { let done = false;
    const w = el(`<div class="shWrap center"><div class="shBg"></div><div class="dlg"><p></p><input style="margin-bottom:1rem"><div class="row"><button class="btn ghost" data-a="0">取消</button><button class="btn pri" data-a="1">確定</button></div></div></div>`);
    $('p', w).textContent = msg; const inp = $('input', w); inp.value = val || ''; inp.placeholder = ph || '';
    const me = {el: w, closed: false, close(v) { if (done) return; done = true; me.closed = true; const i = sheets.indexOf(me); if (i >= 0) sheets.splice(i, 1); w.classList.remove('on'); setTimeout(() => w.remove(), 220); res(v); }};
    $('.shBg', w).onclick = () => me.close(null); $$('button', w).forEach(b => b.onclick = () => me.close(b.dataset.a === '1' ? inp.value : null));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) me.close(inp.value); });
    document.body.append(w); w.offsetHeight; w.classList.add('on'); sheets.push(me); setTimeout(() => inp.focus(), 250); });
}
/* Android 返回鍵：先關最上層的面板，其次回到鬧鐘頁；回傳 false 代表交給系統 */
window.__back = function () {
  if (sheets.length) { sheets[sheets.length - 1].close(); return true; }
  if (curTab !== 'Alarm') { showTab('Alarm'); return true; }
  return false;
};

/* ---------- 拖曳排序：長按（或抓握把）拖動、震動回饋、放置位置提示線、靠邊自動捲動 ---------- */
function sortable(root, o) {
  let st = null;
  const items = () => $$(o.item, root).filter(e => e.offsetParent !== null && (!o.scope || e.closest(o.scope) === st.scope));
  const pt = e => e.touches ? e.touches[0] || e.changedTouches[0] : e;
  function down(e) {
    if (st || (e.button != null && e.button !== 0)) return;
    const it = e.target.closest(o.item); if (!it || !root.contains(it)) return;
    const viaH = o.handle && e.target.closest(o.handle);
    if (o.handle && o.handleOnly && !viaH) return;
    if (o.start && !e.target.closest(o.start)) return;
    if (!viaH && e.target.closest('input,textarea,select')) return;
    const p = pt(e);
    st = {it, x0: p.clientX, y0: p.clientY, x: p.clientX, y: p.clientY, on: false, scope: o.scope ? it.closest(o.scope) : null, gFrom: o.groups ? it.closest(o.groups) : null, touch: !!e.touches};
    /* 一律要按住 0.4 秒才開始拖曳（手指一動就當成捲動），避免滑動畫面時誤拖 */
    st.timer = setTimeout(begin, o.hold || 400); st.hl = setTimeout(() => { if (st && !st.on) st.it.classList.add('holding'); }, 120);
    if (!st.touch) { window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); }
  }
  function begin() {
    if (!st) return; st.on = true; st.it.classList.remove('holding'); buzz(35);
    const r = st.it.getBoundingClientRect(); st.dx = st.x - r.left; st.dy = st.y - r.top;
    const g = st.it.cloneNode(true); g.classList.add('dragGhost'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
    document.body.append(g); st.ghost = g; st.it.classList.add('dragSrc');
    st.line = el(`<div class="dropLine ${o.axis === 'x' || o.axis === 'grid' ? 'v' : 'h'}"></div>`); document.body.append(st.line);
    st.list = o.groups ? $$(o.item, st.gFrom).filter(e => e.offsetParent !== null) : items(); st.from = st.list.indexOf(st.it); st.ins = st.from; st.gTo = st.gFrom;
    st.scroller = o.scroller ? (typeof o.scroller === 'string' ? root.closest(o.scroller) : o.scroller) : root;
    document.body.classList.add('noSel'); place(); st.raf = requestAnimationFrame(auto);
  }
  function place() {
    const g = st.ghost, G = o.axis === 'grid'; if (o.axis === 'x' || G) g.style.left = st.x - st.dx + 'px'; if (o.axis !== 'x') g.style.top = st.y - st.dy + 'px';
    if (o.groups) { /* 跨資料夾拖曳：先找出手指目前在哪個資料夾上 */
      const gs = $$(o.groups, root).filter(e => e.offsetParent !== null); let best = st.gTo, bd = 1e9;
      for (const e of gs) { const r = e.getBoundingClientRect(), d = st.y < r.top ? r.top - st.y : st.y > r.bottom ? st.y - r.bottom : 0; if (d < bd) { bd = d; best = e; } }
      if (best !== st.gTo) { st.gTo = best; buzz(10); }
      $$(o.groups, root).forEach(e => e.classList.toggle('dropOn', e === best && best !== st.gFrom));
      st.list = $$(o.item, best).filter(e => e.offsetParent !== null);
      if (!st.list.length) { const r = best.getBoundingClientRect(), ln = st.line.style; st.ins = 0; ln.height = '4px'; ln.width = r.width - 24 + 'px'; ln.left = r.left + 12 + 'px'; ln.top = r.bottom - 10 + 'px'; return; } }
    const L = st.list, X = o.axis === 'x' || G; let ins = 0;
    for (const e of L) { const r = e.getBoundingClientRect(); if (G ? (st.y > r.bottom || (st.y >= r.top && st.x > r.left + r.width / 2)) : (X ? st.x : st.y) > (X ? r.left + r.width / 2 : r.top + r.height / 2)) ins++; }
    if (ins !== st.ins) { st.ins = ins; buzz(8); }
    const ref = L[Math.min(ins, L.length - 1)].getBoundingClientRect(), after = ins >= L.length;
    let gap = 8; if (L.length > 1) { const a = L[0].getBoundingClientRect(), b = L[1].getBoundingClientRect(); gap = Math.max(4, X ? b.left - a.right : b.top - a.bottom); }
    const ln = st.line.style;
    if (X) { ln.width = '4px'; ln.height = ref.height + 'px'; ln.top = ref.top + 'px'; ln.left = (after ? ref.right + gap / 2 : ref.left - gap / 2) - 2 + 'px'; }
    else { ln.height = '4px'; ln.width = ref.width + 'px'; ln.left = ref.left + 'px'; ln.top = (after ? ref.bottom + gap / 2 : ref.top - gap / 2) - 2 + 'px'; }
  }
  function auto() {
    if (!st || !st.on) return; const sc = st.scroller, r = sc.getBoundingClientRect(), X = o.axis === 'x', p = X ? st.x : st.y, a = X ? r.left : r.top, b = X ? r.right : r.bottom, edge = 56;
    let v = 0; if (p < a + edge) v = -Math.ceil((a + edge - p) / 5); else if (p > b - edge) v = Math.ceil((p - (b - edge)) / 5);
    if (v) { if (X) sc.scrollLeft += v; else sc.scrollTop += v; place(); }
    st.raf = requestAnimationFrame(auto);
  }
  function move(e) {
    if (!st) return; const p = pt(e); st.x = p.clientX; st.y = p.clientY;
    if (!st.on) { if (Math.hypot(st.x - st.x0, st.y - st.y0) > 9) cancel(); return; }
    if (e.cancelable) e.preventDefault(); place();
  }
  function cancel() { if (!st) return; clearTimeout(st.timer); clearTimeout(st.hl); st.it.classList.remove('holding'); cancelAnimationFrame(st.raf); if (st.ghost) st.ghost.remove(); if (st.line) st.line.remove(); st.it.classList.remove('dragSrc'); document.body.classList.remove('noSel'); if (o.groups) $$(o.groups, root).forEach(e => e.classList.remove('dropOn'));
    window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); st = null; }
  function up() {
    if (!st) return; const was = st.on, from = st.from, ins = st.ins, scope = st.scope, gFrom = st.gFrom, gTo = st.gTo; cancel();
    if (!was) return; swallow = Date.now();
    if (o.groups) { const same = gTo === gFrom, t = same ? (ins > from ? ins - 1 : ins) : ins; if (!same || t !== from) { buzz(20); o.onSort(from, t, gFrom, gTo); } return; }
    const to = ins > from ? ins - 1 : ins; if (to !== from) { buzz(20); o.onSort(from, to, scope); }
  }
  let swallow = 0;
  root.addEventListener('touchstart', down, {passive: false}); root.addEventListener('touchmove', move, {passive: false});
  root.addEventListener('touchend', up); root.addEventListener('touchcancel', up); root.addEventListener('mousedown', down);
  root.addEventListener('click', e => { if (Date.now() - swallow < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  root.addEventListener('contextmenu', e => { if (e.target.closest(o.item)) e.preventDefault(); });
}
const moveItem = (arr, from, to) => { const [x] = arr.splice(from, 1); arr.splice(to, 0, x); return arr; };

const blobB64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
async function saveFile(name, blob) {
  if (IS_APP && NB.saveBegin) { if (!NB.saveBegin(name, blob.type || 'application/octet-stream')) throw new Error('無法建立檔案'); const CH = 3 * 256 * 1024;
    for (let o = 0; o < blob.size; o += CH) { if (!NB.saveChunk(await blobB64(blob.slice(o, o + CH)))) throw new Error('寫入檔案失敗'); } const p = NB.saveEnd(); if (!p) throw new Error('儲存檔案失敗'); return p; }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); return name;
}
/* 選檔案（Excel、PDF、圖片、音訊…） */
function pickFile(accept, multi) { return new Promise(res => { const f = $('#filePick'); f.accept = accept || '*/*'; f.multiple = !!multi; f.value = ''; let done = false;
  f.onchange = () => { done = true; res([...f.files]); }; f.oncancel = () => { if (!done) res([]); }; f.click(); }); }

/* ---------- 全 App：橫向捲動的分類列，在畫面重畫時保留捲動位置，不要每次跳回最前面 ----------
   （地點地圖、選店家、點餐、記帳類別、常用紀錄…都會用 innerHTML 重畫，這裡統一處理） */
(() => { const D = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'); if (!D || !D.set) return;
  const SEL = '#chips,.amChips,.psChips,.ordCats,.mcats,.acPar,.acTpl,.chipRow,.regBar .seg,.thumbs,.ebImgs,.pal,.dkSeg,.catRow,.hScroll';
  const key = e => (e.id ? '#' + e.id : String(e.className || '').split(/\s+/)[0]);
  Object.defineProperty(Element.prototype, 'innerHTML', {configurable: true, enumerable: D.enumerable, get() { return D.get.call(this); },
    set(v) { let keep = null; if (this.isConnected && this.firstElementChild) { const L = this.querySelectorAll(SEL); if (L.length) { const cnt = {}; keep = []; L.forEach(e => { const k = key(e), i = cnt[k] = (cnt[k] || 0) + 1; if (e.scrollLeft > 0) keep.push([k, i, e.scrollLeft]); }); } }
      D.set.call(this, v);
      if (keep && keep.length) { const cnt = {}, N = {}; this.querySelectorAll(SEL).forEach(e => { const k = key(e), i = cnt[k] = (cnt[k] || 0) + 1; N[k + '#' + i] = e; });
        keep.forEach(([k, i, x]) => { const e = N[k + '#' + i]; if (!e) return; e.scrollLeft = x; const on = e.querySelector('.on'); if (on && (on.offsetLeft < e.scrollLeft || on.offsetLeft + on.offsetWidth > e.scrollLeft + e.clientWidth)) e.scrollLeft = on.offsetLeft - e.clientWidth / 2 + on.offsetWidth / 2; }); } }}); })();
