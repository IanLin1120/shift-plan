/* ============================================================
   日期、月曆、年月／日期／時間選擇器（與日日帳本完全相同的介面）
   ============================================================ */
const MWD = ['日', '一', '二', '三', '四', '五', '六'];
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ymdDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

/* 月曆頁首：◀ 〔2026 年 ▾〕〔11 月 ▾〕 ▶ （點餐、分帳、日期選擇共用） */
const TRI_L = '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M9.5 1.8v10.4a.8.8 0 0 1-1.25.66L1.9 7.66a.8.8 0 0 1 0-1.32l6.35-5.2A.8.8 0 0 1 9.5 1.8z" fill="currentColor"/></svg>';
const TRI_R = '<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M2.5 1.8v10.4a.8.8 0 0 0 1.25.66l6.35-5.2a.8.8 0 0 0 0-1.32L3.75 1.14A.8.8 0 0 0 2.5 1.8z" fill="currentColor"/></svg>';
const TRI_D = '<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.8 1.2h8.4a.7.7 0 0 1 .55 1.13L6.55 7.1a.7.7 0 0 1-1.1 0L1.25 2.33A.7.7 0 0 1 1.8 1.2z" fill="currentColor"/></svg>';
const calHead = (Y, Mo) => `<div class="calTop"><button class="calNav" data-a="pm" aria-label="上個月">${TRI_L}</button><button class="calYM" data-a="ymY" aria-label="選擇年份"><span class="v"><b>${Y}</b><em>年</em></span><i class="dd">${TRI_D}</i></button><button class="calYM" data-a="ymM" aria-label="選擇月份"><span class="v"><b>${Mo + 1}</b><em>月</em></span><i class="dd">${TRI_D}</i></button><button class="calNav" data-a="nm" aria-label="下個月">${TRI_R}</button></div>`;
/* 年／月選擇器（點餐、分帳共用）：kind = 'y' 選年、'm' 選月 */
function ymPick(Y, M, kind) {
  return new Promise(res => { const now = new Date(), isY = kind === 'y'; let base = Y - 4, done = false;
    const sh = sheet({title: isY ? '選擇年份' : `選擇月份（${Y} 年）`, onClose() { if (!done) res(null); }});
    const fin = v => { done = true; sh.close(); res(v); };
    const draw = () => { sh.body.innerHTML = isY
      ? `<div class="ymP"><div class="ymY"><button class="calNav" data-p="-12" aria-label="更早">${TRI_L}</button><b>${base} – ${base + 11}</b><button class="calNav" data-p="12" aria-label="更晚">${TRI_R}</button></div>
        <div class="ymG">${Array.from({length: 12}, (_, i) => base + i).map(y => `<button data-y="${y}" class="${y === Y ? 'on' : ''} ${y === now.getFullYear() ? 'tdy' : ''}"><b>${y}</b></button>`).join('')}</div>
        <button class="btn block ymNow" data-now="1">📅 回到今年</button></div>`
      : `<div class="ymP"><div class="ymG">${Array.from({length: 12}, (_, i) => `<button data-m="${i}" class="${i === M ? 'on' : ''} ${Y === now.getFullYear() && i === now.getMonth() ? 'tdy' : ''}"><b>${i + 1}</b><small>月</small></button>`).join('')}</div>
        <button class="btn block ymNow" data-now="1">📅 回到這個月</button></div>`; };
    draw(); sh.body.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; buzz(8);
      if (t.dataset.p) { base += +t.dataset.p; draw(); return; }
      if (t.dataset.now) fin(isY ? [now.getFullYear(), M] : [now.getFullYear(), now.getMonth()]);
      else if (t.dataset.y) fin([+t.dataset.y, M]); else if (t.dataset.m) fin([Y, +t.dataset.m]); }); });
}
/* ---------- 搜尋：吃過哪家店、哪幾天、吃了什麼、多少錢 ---------- */
const dayLabel = k => { const d = ymdDate(k); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}(${MWD[d.getDay()]})`; };

/* 時間選擇器：大地色系，上面大字顯示，下面選「時」「分」 */
function timePick(cur) {
  return new Promise(res => { let done = false; const m0 = String(cur || '').match(/(\d{1,2}):(\d{2})/), now = new Date();
    let H = m0 ? +m0[1] : now.getHours(), Mi = m0 ? +m0[2] : now.getMinutes(), part = 'h';
    const sh = sheet({title: '選擇時間', foot: '<button class="btn" data-a="clr" style="flex:0 0 auto">清除</button><button class="btn" data-a="now" style="flex:0 0 auto">現在</button><button class="btn pri" data-a="ok">確定</button>', onClose() { if (!done) res(null); }});
    const p2 = n => String(n).padStart(2, '0'), fin = v => { done = true; sh.close(); res(v); };
    const draw = () => { sh.body.innerHTML = `<div class="tpBig"><button class="${part === 'h' ? 'on' : ''}" data-part="h">${p2(H)}</button><i>:</i><button class="${part === 'm' ? 'on' : ''}" data-part="m">${p2(Mi)}</button></div>
      <div class="tpLbl">${part === 'h' ? '選擇「時」' : '選擇「分」'}<span>${H < 12 ? '上午' : '下午'} ${H % 12 || 12}:${p2(Mi)}</span></div>
      ${part === 'h' ? `<div class="tpG h">${Array.from({length: 24}, (_, i) => `<button data-h="${i}" class="${i === H ? 'on' : ''}">${p2(i)}</button>`).join('')}</div>`
        : `<div class="tpG m">${Array.from({length: 12}, (_, i) => i * 5).map(v => `<button data-m="${v}" class="${v === Mi ? 'on' : ''}">${p2(v)}</button>`).join('')}</div><div class="tpFine"><button data-d="-1">－1 分</button><span>${p2(H)}:${p2(Mi)}</span><button data-d="1">＋1 分</button></div>`}`; };
    draw();
    sh.body.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; buzz(8);
      if (t.dataset.part) part = t.dataset.part; else if (t.dataset.h) { H = +t.dataset.h; part = 'm'; } else if (t.dataset.m) Mi = +t.dataset.m; else if (t.dataset.d) Mi = (Mi + +t.dataset.d + 60) % 60; draw(); });
    sh.foot.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) return; const a = t.dataset.a;
      if (a === 'clr') fin(''); else if (a === 'now') { const d = new Date(); H = d.getHours(); Mi = d.getMinutes(); draw(); } else fin(p2(H) + ':' + p2(Mi)); }); });
}
/* 日期選擇器：和月曆同樣的外觀，點一天就選好 */
/* 選日期：月曆上的紅點＝那天有記帳紀錄（可以傳 dot(k) 自訂，例如對帳只標和那個人有關的） */
function datePick(k0, dot) { k0 = k0 || ymd(new Date()); dot = dot || (k => calDot(k));
  return new Promise(res => { let done = false, sel = k0, d0 = ymdDate(k0), Y = d0.getFullYear(), Mo = d0.getMonth();
    const sh = sheet({title: '選擇日期', onClose() { if (!done) res(null); }}), today = ymd(new Date());
    const draw = () => { const first = new Date(Y, Mo, 1), nd = new Date(Y, Mo + 1, 0).getDate(); let cells = '';
      for (let i = 0; i < first.getDay(); i++) cells += '<span class="cd emp"></span>';
      for (let d = 1; d <= nd; d++) { const k = ymd(new Date(Y, Mo, d)), dow = (first.getDay() + d - 1) % 7; cells += `<button class="cd ${k === sel ? 'sel' : ''} ${k === today ? 'tdy' : ''} ${dow === 0 || dow === 6 ? 'we' : ''}" data-d="${k}"><b>${d}</b>${dot(k) ? '<em class="dot"></em>' : ''}</button>`; }
      sh.body.innerHTML = `<div class="cal dpCal">${calHead(Y, Mo)}<div class="calWd">${MWD.map((w, i) => `<span class="${i === 0 || i === 6 ? 'we' : ''}">${w}</span>`).join('')}</div><div class="calG">${cells}</div></div><button class="btn block ymNow" data-a="today">📅 今天</button>`; };
    draw(); sh.body.addEventListener('click', async e => { const t = e.target.closest('[data-a],[data-d]'); if (!t) return; buzz(8);
      const fin = v => { done = true; sh.close(); res(v); };
      if (t.dataset.d) { fin(t.dataset.d); return; } const a = t.dataset.a;
      if (a === 'today') fin(today);
      else if (a === 'pm' || a === 'nm') { const d = new Date(Y, Mo + (a === 'pm' ? -1 : 1), 1); Y = d.getFullYear(); Mo = d.getMonth(); draw(); }
      else if (a === 'ymY' || a === 'ymM') { const r = await ymPick(Y, Mo, a === 'ymY' ? 'y' : 'm'); if (r) { [Y, Mo] = r; draw(); } } }); });
}
