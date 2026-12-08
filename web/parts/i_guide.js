/* ============================================================
   互動式說明書：真實畫面截圖＋手指示範點哪裡（沿用日日帳本的說明書系統）
   ============================================================ */
const APP_ICONS = __ICONS__;
let APP_ICON = APP_ICONS[0];
const GUIDE_V = '__GV__', GUIDE_META = __GMETA__;
const GImg = {d: null, p: null,
  async load() { if (this.d) return this.d; if (this.p) return this.p;
    this.p = (async () => { let old = null; try { old = await IDB.get('kv', 'guideImg'); } catch (e) {} if (old && old.v === GUIDE_V) return (this.d = old.img);
      for (const u of ['guide.json?v=' + GUIDE_V, GH.pages + 'guide.json?v=' + GUIDE_V]) { try { const r = await fetch(u, {cache: 'no-store'}); if (!r.ok) continue; const j = await r.json(); if (j && j.img) { if (j.v === GUIDE_V || !old) { try { await IDB.put('kv', 'guideImg', j); } catch (e) {} } if (j.v === GUIDE_V) return (this.d = j.img); old = old || j; } } catch (e) {} }
      if (old) return (this.d = old.img); this.p = null; return null; })();
    return this.p; }};
/* 一組畫面：[[圖片id, 點擊位置 x%, y%], …]；有點擊位置的那張會播放「手指移過去 → 按下 → 換下一張」 */
const gShot = (...F) => `<div class="gPh" data-f='${JSON.stringify(F)}'><div class="gScr"><div class="gLoad">示意圖載入中…</div></div><span class="gFg"><svg viewBox="0 0 32 40"><path d="M12 3.5a3 3 0 0 1 6 0V17l7.2 1.6a3.6 3.6 0 0 1 2.8 4.1l-1.6 10A6 6 0 0 1 20.5 38h-6.3a6 6 0 0 1-4.9-2.6L3.6 27a2.8 2.8 0 0 1 4.3-3.5l4.1 3.6z" fill="#fff" stroke="#3a2c22" stroke-width="2" stroke-linejoin="round"/></svg></span><span class="gRp"></span></div>`;
const gCap = (...L) => `<ul class="gCap">${L.map(t => `<li>${t}</li>`).join('')}</ul>`;
/* 從 guide.json 的點擊位置組成畫面序列 */
const GS = (...ids) => gShot(...ids.flatMap(id => { const L = (GUIDE_META[id] || []); return L.map(f => [f.i, f.t ? f.t[0] : null, f.t ? f.t[1] : null]); }));
function guideAnim(root) { const T = []; const stop = () => T.forEach(clearTimeout);
  $$('.gPh', root).forEach(ph => { const F = JSON.parse(ph.dataset.f || '[]'), scr = $('.gScr', ph), fg = $('.gFg', ph), rp = $('.gRp', ph); if (!F.length) return;
    GImg.load().then(D => { if (!D || !document.body.contains(ph)) { $('.gLoad', ph).textContent = '示意圖要連上網路下載一次，之後離線也能看'; return; }
      scr.innerHTML = F.map(f => D[f[0]] ? `<img src="${D[f[0]]}" alt="">` : '<i class="gMiss"></i>').join(''); const im = $$('img, .gMiss', scr);
      let k = 0; const show = n => im.forEach((e, j) => e.classList.toggle('on', j === n));
      const step = () => { if (!document.body.contains(ph)) return; const f = F[k]; show(k);
        if (f[1] != null) { fg.style.transition = 'none'; fg.style.left = Math.min(92, f[1] + 18) + '%'; fg.style.top = Math.min(96, f[2] + 16) + '%'; fg.classList.remove('dn', 'on'); fg.offsetWidth;
          T.push(setTimeout(() => { fg.style.transition = ''; fg.classList.add('on'); fg.style.left = f[1] + '%'; fg.style.top = f[2] + '%'; }, 450));
          T.push(setTimeout(() => { fg.classList.add('dn'); rp.style.left = f[1] + '%'; rp.style.top = f[2] + '%'; rp.classList.remove('go'); rp.offsetWidth; rp.classList.add('go'); }, 1350));
          T.push(setTimeout(() => { fg.classList.remove('dn'); }, 1650));
          T.push(setTimeout(() => { k = (k + 1) % F.length; if (k === 0) fg.classList.remove('on'); step(); }, k === F.length - 1 ? 3000 : 2100)); }
        else { fg.classList.remove('on'); T.push(setTimeout(() => { k = (k + 1) % F.length; step(); }, F.length > 1 ? 2600 : 99999)); } };
      step(); }); });
  return stop; }
const gHeroH = (t, L) => `<div class="gHero"><div class="gIcon">${APP_ICON}</div><b>${t}</b></div><div class="gGrid">${L.map(([i, b, s]) => `<div><i>${i}</i><b>${b}</b>${s}</div>`).join('')}</div>`;
const GUIDE = {
  alarm: {title: '⏰ 鬧鐘・班表 使用說明', steps: [
    {t: '歡迎使用', h: () => gHeroH('依班表響的鬧鐘，加上代辦、計劃、進度', [['⏰', '鬧鐘', '依班別、國定假日'], ['📝', '代辦', '提醒方式複選'], ['🗓️', '計劃', '日到整年'], ['📈', '進度', '每晚確認'], ['🌙', '睡眠模式', '自動關勿擾'], ['⚙️', '設定', '權限、更新']]) + gCap('下方五個分頁：<b>鬧鐘、代辦、計劃、進度、設定</b>', '所有按鈕都有震動回饋，強度可以在設定調整')},
    {t: '① 先選你的班表', h: () => GS('al_home', 'sh_src') + gCap('鬧鐘頁右上「班表」或下方 7 天班別條都能進入', '預設使用<b>政府行事曆</b>（國定假日、補假、補班）', '也可以自訂輪班循環，或匯入公司的 PDF／Excel 班表、傳給 Claude 辨識')},
    {t: '② 看懂班表月曆', h: () => GS('sh_cal') + gCap('每格的小方塊＝那天的班別，紅字＝週末或國定假日', '選「換班刷」再點日子，可以一次改很多天', '點單一天可以換班、寫備註；鬧鐘會跟著換')},
    {t: '③ 新增鬧鐘', h: () => GS('al_add') + gCap('按 <b>＋ 新增鬧鐘</b>，點大大的時間設定幾點', '「什麼時候響」選：我的上班日、休假日、指定班別、每週…', '「國定假日」可以選照常、不響、只在國定假日響', '下方「接下來會響」馬上預覽是哪幾天')},
    {t: '④ 分類一鍵開關', h: () => GS('al_cat') + gCap('鬧鐘依分類排好：上班、休假、小睡片刻…', '分類右邊的開關＝整個分類一次開／關（各鬧鐘原本的開關會保留）', '「全開／全關」直接切換分類裡每一個鬧鐘')},
    {t: '⑤ 鈴聲與 AI 語音', h: () => GS('al_snd') + gCap('鈴聲可選：預設、手機鈴聲、上傳音樂、<b>文字轉語音</b>', '手機內建語音可以調高音調變成小朋友的聲音', 'AI 語音可選「調皮小男孩」等風格（需要 Gemini 金鑰）')},
    {t: '⑥ 睡眠模式', h: () => GS('al_sleep') + gCap('打開開關＝開啟手機勿擾，只有鬧鐘會響', '第一個鬧鐘響時自動關閉，或在「設定」指定幾點關', '第一次使用要允許「勿擾權限」')},
    {t: '⑦ 小睡片刻', h: () => GS('al_nap') + gCap('按 <b>😴 小睡</b> 選幾分鐘，馬上建立一個鬧鐘', '響完會自動刪除')},
    {t: '⑧ 快速開關', h: () => GS('al_quick') + gCap('通知列可以常駐「下一個鬧鐘」和分類開關', '控制中心可以加入「鬧鐘群組 1～4」和「睡眠模式」按鈕', '桌面小工具：長按桌面 → 小工具 → 選這個 App')},
    {t: '⑨ 響鈴與關閉方式', h: () => GS('al_ring') + gCap('螢幕關著：一律滿版響鈴', '正在用手機：上方跳出卡片，不打斷你，<b>往上滑掉＝關閉</b>（需要「顯示在其他 App 上層」權限）', '設定 → 鬧鐘 →「關閉鬧鐘的方式」：按鈕、向上滑動（畫面任何地方都能滑）、按電源鍵，或三種都可以')},
    {t: '⑩ 群組快速開關・看明天的班', h: () => GS('al_qg') + gCap('鬧鐘頁上方四格，點一下整組開／關；按「自訂」選要放哪四個群組', '控制中心的「鬧鐘群組 1～4」會跟這四格一樣', '編輯鬧鐘 →「看明天的班」可設定<b>明天上班才響</b>，例如就寢鬧鐘')}]},
  todo: {title: '📝 代辦事項 使用說明', steps: [
    {t: '① 月曆看每天的代辦', h: () => GS('td_home') + gCap('格子裡顯示還沒完成幾件，✓＝全部完成', '點日子只看那天，再點一次看整個月', '最上面會列出逾期未完成的代辦')},
    {t: '② 新增代辦', h: () => GS('td_add') + gCap('選日期、提醒時間', '內容可以選 <b>條列清單</b>（可打勾、拖曳排序）或 <b>直接寫內容</b>')},
    {t: '③ 提醒方式（可複選）', h: () => GS('td_mode') + gCap('📳 震動提醒、📳 震動＋通知、🔔 通知、🖥️ 全螢幕', '震動代表不響鈴，所以和「通知（響鈴）」不能同時選，App 會自動幫你換掉並說明', '全螢幕可以和任何一種一起用')},
    {t: '④ 完成與延期', h: () => GS('td_post') + gCap('左邊圓圈打勾＝完成（5 秒內可以復原）', '「⏩ 延期」可選 10 分鐘後、明天、自己選日期時間', '延期紀錄會保留在代辦裡')}]},
  plan: {title: '🗓️ 計劃 使用說明', steps: [
    {t: '① 六種檢視', h: () => GS('pl_m', 'pl_d') + gCap('上方切換 <b>日、週、月、三個月、半年、整年</b>', '日檢視有 24 小時時間軸，會標出當天班別的上下班時間', '點時間軸空白處就在那個時間新增')},
    {t: '② 長期規劃', h: () => GS('pl_y') + gCap('三個月／半年／整年用小月曆看密度，顏色越深越忙', '點日期跳到那天，點月份標題跳到月檢視')},
    {t: '③ 新增計劃', h: () => GS('pl_add') + gCap('標題、類別（工作／學習／會議／生活）、日期時間、重複', '提醒可選多個時間點，提醒方式和代辦一樣', '會議室、地點、內容（清單或文字）、注意事項（清單或文字）')},
    {t: '④ 地點：地圖搜尋', h: () => GS('pl_loc') + gCap('按「地點」打開地圖，和日日帳本一樣用 Google 地圖的方式搜尋', '也可以拖動地圖讓 📍 對準，或長按地圖選點', '選好後可以直接 🧭 導航、開 Google 地圖')},
    {t: '⑤ 手機日曆・Google 日曆', h: () => gCap('按 <b>📱 日曆</b> 開啟連動，手機上的行程（含 Google 日曆）會一起顯示', '也可以選一個 Google 帳號的日曆，計劃新增、修改、刪除都會自動同步過去')},
    {t: '⑥ 農曆・節氣・節日', h: () => GS('pl_fest') + gCap('月曆每一格：日期下面第一行是<b>農曆</b>，第二行是節日（<b>紅＝國定假日</b>、橘＝節日、綠＝節氣）', '月曆下方顯示今天的農曆和下一個節日，點進去看整年一覽；右邊的「農曆」開關可以隱藏農曆（設定 → 外觀也能分別關閉農曆、節日）', '代辦也一樣；選到某一天時，上方會顯示那天的農曆和節日')}]},
  prog: {title: '📈 進度追蹤 使用說明', steps: [
    {t: '① 新增專案', h: () => GS('pg_add') + gCap('輸入總量和單位（例如 300 頁），選開始和截止日', '可以避開休假日、國定假日或週末', '自動平均分配成每天的進度，也能自己改每一天')},
    {t: '② 每晚確認', h: () => GS('pg_home', 'pg_chk') + gCap('首頁列出今天每個專案要做的事，直接按 ✅ 🌓 ❌', '頁數填「第幾–幾頁」、題數直接填數字（有＋－）、其他可以拉進度條', '每晚（預設 21:00）會提醒你確認，沒做完的可以平均分到之後')},
    {t: '③ 落後警告與燃盡圖', h: () => GS('pg_det') + gCap('狀態：超前、正常、稍微落後、落後、逾期', '燃盡圖比較預定和實際剩餘量，預估完成日', '連續完成天數、專注時間、里程碑、報告都在這裡')}]},
  set: {title: '⚙️ 設定 使用說明', steps: [
    {t: '① 權限', h: () => GS('set_perm') + gCap('通知、精確鬧鐘、全螢幕通知、不限制電池：<b>鬧鐘準時響一定要開</b>', '勿擾權限、修改系統設定給睡眠模式用（勿擾、黑白、調暗），讀取日曆給計劃頁用', '每個權限下面都寫了用到的 Android API')},
    {t: '② 通知檢查', h: () => GS('set_nchk') + gCap('提醒沒跳出來時，到 設定 → 權限 →「🩺 通知檢查」', '會列出哪個權限或通知類別被關掉，按「開啟」直接去改', '最下面可以 5 秒後測試通知、震動、全螢幕')},
    {t: '③ App 名稱與圖示', h: () => GS('set_brand') + gCap('設定 → 外觀 → App 名稱與圖示', '5 個名稱、5 個圖示自由搭配，桌面上的名稱和圖示會一起換')},
    {t: '④ 版本與更新', h: () => GS('set_upd') + gCap('開啟時自動檢查 GitHub 上的新版本，介面更新不用重裝', '「下載 APK」可以選最新版或任一舊版', '「分享這個 App」傳下載連結或 QR Code 給朋友')}]}
};
function openGuide(kind) {
  const G = GUIDE[kind]; let i = 0, dir = 1, stop = () => {}; buzz(10);
  const sh = sheet({title: G.title, full: true, foot: '<button class="btn" data-a="prev">‹ 上一步</button><button class="btn pri" data-a="next">下一步 ›</button>', onClose() { stop(); }});
  const render = () => { stop(); const s = G.steps[i], last = i === G.steps.length - 1;
    sh.body.innerHTML = `<div class="tut gd ${dir < 0 ? 'back' : 'fwd'}"><div class="tutDots">${G.steps.map((_, k) => `<i class="${k === i ? 'on' : ''}" data-k="${k}"></i>`).join('')}</div><div class="tutStep">${i + 1} / ${G.steps.length}</div><h2>${s.t}</h2>${typeof s.h === 'function' ? s.h() : s.h}</div>`;
    stop = guideAnim(sh.body); sh.body.scrollTop = 0; $('[data-a="prev"]', sh.foot).disabled = i === 0; $('[data-a="next"]', sh.foot).textContent = last ? '完成 ✓' : '下一步 ›'; };
  render(); GImg.load();
  sh.foot.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(8); if (b.dataset.a === 'prev') { if (i > 0) i--; dir = -1; render(); } else if (i < G.steps.length - 1) { i++; dir = 1; render(); } else sh.close(); });
  sh.body.addEventListener('click', e => { const t = e.target.closest('[data-tut],[data-k]'); if (!t) return; if (t.dataset.tut) openTutorial(t.dataset.tut); else { const k = +t.dataset.k; dir = k < i ? -1 : 1; i = k; buzz(8); render(); } });
  let x0 = null; sh.body.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, {passive: true});
  sh.body.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) < 60) return; if (dx < 0 && i < G.steps.length - 1) i++; else if (dx > 0 && i > 0) i--; else return; buzz(8); render(); }, {passive: true});
}
