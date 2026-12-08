/* ============================================================
   分頁切換、設定頁、歡迎畫面、備份
   ============================================================ */
let curTab = 'Alarm';
function showTab(t) { curTab = t; $$('.page').forEach(p => p.classList.toggle('on', p.id === 'pg' + t)); $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  const pb = $('#pg' + t + ' .pgBody'); if (pb) pb.scrollTop = 0; refreshAll(); }

function renderSet() {
  const seg = (id, opts, cur) => `<div class="seg" data-seg="${id}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const sw = (id, on) => `<button class="sw2 ${on ? 'on' : ''}" data-sw="${id}" role="switch" aria-checked="${!!on}"></button>`;
  const row = (a, ic, t, s) => `<button class="setR" data-a="${a}" style="width:100%;text-align:left"><span class="gRi">${ic}</span><div class="t"><b>${t}</b><small>${s}</small></div><span class="chev">›</span></button>`;
  const dark = isDark(), ps = permState(), hy = Object.keys(TW_HOL).sort().join('、');
  $('#setBody').innerHTML = `
  <div class="setG"><h3>使用說明</h3><div class="setC">
    ${row('guide_alarm', '⏰', '鬧鐘・班表', '依班別響、分類開關、小睡、睡眠模式、AI 鈴聲')}${row('guide_todo', '📝', '代辦事項', '提醒方式、清單、完成與延期')}
    ${row('guide_plan', '🗓️', '工作・學習計劃', '日／週／月／三個月／半年／整年、手機日曆')}${row('guide_prog', '📈', '進度追蹤', '拆成每天、每晚確認、落後警告')}${row('guide_set', '⚙️', '設定・權限・更新', '權限開關、備份、線上更新')}
    ${row('welcome', '👋', '歡迎畫面', '第一次打開時的設定（選班別）')}</div></div>
  <div class="setG"><h3>班表與假日</h3><div class="setC">
    ${row('shift', '🗓️', '我的班表', esc(srcLabel()))}${row('src', '🏢', '班表來源', '公司行事曆、輪班循環、政府行事曆')}${row('import', '📥', '匯入班表', 'Excel、PDF 行事曆（依顏色辨識）、照片（AI）')}
    <div class="setR"><div class="t"><b>政府行事曆</b><small>已有 ${hy} 年${S.holUpd ? "・已更新" : "・內建"}</small></div><button class="btn sm" data-a="holUpd">線上更新</button></div></div></div>
  <div class="setG"><h3>鬧鐘</h3><div class="setC">
    <button class="setR" data-a="defSnd" style="width:100%;text-align:left"><div class="t"><b>預設鈴聲</b><small>${esc(sndName(S.defSound))}</small></div><span class="chev">›</span></button>
    <button class="setR" data-a="todoSnd" style="width:100%;text-align:left"><div class="t"><b>代辦／計劃的通知音</b><small>${esc(S.todoSound ? sndName(S.todoSound) : '系統通知音')}</small></div><span class="chev">›</span></button>
    <div class="setR col"><div class="t"><b>預設小睡間隔</b></div>${seg('snoozeMin', [[3, '3'], [5, '5'], [10, '10'], [15, '15'], [20, '20 分']], S.snoozeMin)}</div>
    <div class="setR col"><div class="t"><b>沒按的話響多久</b><small>時間到自動小睡</small></div>${seg('ringMin', [[1, '1'], [5, '5'], [10, '10'], [20, '20'], [30, '30 分']], S.ringMin)}</div>
    <div class="setR col"><div class="t"><b>關閉鬧鐘的方式</b><small>小睡一律用按鈕；滑動可以在畫面任何地方往上滑</small></div><div class="seg grid2 dmSeg" data-seg="ringDismiss">${[['btn', '🔘', '按鈕關閉'], ['swipe', '👆', '向上滑動'], ['power', '⏻', '按電源鍵'], ['all', '✨', '三種都可以']].map(([v, ic, t]) => `<button data-v="${v}" class="${(S.ringDismiss || 'btn') === v ? 'on' : ''}"><span class="dmI">${ic}</span>${t}</button>`).join('')}</div></div>
    <div class="setR col"><div class="t"><b>正在用手機時</b><small>螢幕關著一律滿版。跳出通知時，往上滑掉＝關閉${IS_APP && (permState() || {}).overlay === false && (S.ringShow || 'auto') === 'auto' ? '<br><b style="color:var(--danger)">⚠️ 請到「權限」開啟「顯示在其他 App 上層」</b>' : ''}</small></div>${seg('ringShow', [['auto', '跳出通知'], ['full', '一樣滿版']], S.ringShow || 'auto')}</div>
    <div class="setR"><div class="t"><b>音量漸強</b></div>${sw('ramp', S.ramp)}</div><div class="setR"><div class="t"><b>鬧鐘震動</b></div>${sw('alarmVib', S.alarmVib !== false)}</div>
    ${row('quick', '⚡', '快速開關', '通知列、控制中心、桌面小工具')}${row('acats', '🗂️', '鬧鐘分類', DB.acats.map(c => c.icon + c.name).join('、'))}${row('sleep', '🌙', '睡眠模式', Sleep.desc())}</div></div>
  <div class="setG"><h3>進度追蹤</h3><div class="setC">
    <div class="setR"><div class="t"><b>每晚提醒確認進度</b><small>有排進度、還沒確認的日子才提醒</small></div>${sw('progOn', S.progOn !== false)}</div>
    <div class="setR"><div class="t"><b>提醒時間</b><small>下班前或睡前</small></div><button class="btn sm" data-a="progAt">${S.progCheck || '21:00'}</button></div></div></div>
  <div class="setG"><h3>手機日曆・Google 日曆</h3><div class="setC">${row('cal', '📱', '連動手機日曆', IS_APP ? (S.calSync ? '已開啟・計劃頁會顯示手機上的行程' : '讀取手機上的日曆（含 Google 日曆）') : '安裝 App 後可以讀取')}
    <div class="setR col"><div class="t"><b>一週從哪天開始</b></div>${seg('wkStart', [[0, '週日'], [1, '週一']], S.wkStart || 0)}</div></div></div>
  <div class="setG"><h3>權限與手機設定</h3><div class="setC">
    ${row('ncheck', '🩺', '通知檢查', '代辦、計劃、進度沒跳通知時，按這裡找原因並測試')}
    ${IS_APP ? PERMS.map(([k, ic, n, d, api]) => { const ok = ps ? ps[k] : null; return `<div class="setR pmR"><span class="gRi">${ic}</span><div class="t"><b>${n} <span class="pmS ${ok ? 'ok' : 'no'}">${ok == null ? '—' : ok ? '已允許' : '未允許'}</span></b><small>${d}</small><small class="pmApi">${api}</small></div><button class="btn sm ${ok ? '' : 'pri'}" data-perm="${k}">${ok ? '設定' : '開啟'}</button></div>`; }).join('')
      + row('appSet', '📲', '系統的 App 設定', '自啟動、背景執行（小米、OPPO、華為等手機要另外允許）')
      + `<div class="setR"><div class="t"><b>手機排程狀態</b><small id="schInfo">${(() => { try { const i = JSON.parse(NB.schedInfo()); return `已排 ${i.count} 個提醒・下一個 ${i.next ? whenTxt(i.next) : '無'}`; } catch (e) { return ''; } })()}</small></div><button class="btn sm" data-a="resync">重新排程</button></div>`
      : `<div class="setR col"><div class="t"><small>網頁版只有在頁面開著時才會響。要讓鬧鐘在關掉 App、鎖定畫面時也準時響，請安裝 Android App（下方「版本與更新 → 分享這個 App」可以取得下載網址）。</small></div><button class="btn sm" data-a="webNotif">允許瀏覽器通知</button></div>`}
  </div></div>
  <div class="setG"><h3>外觀</h3><div class="setC">
    <div class="setR"><div class="t"><b>月曆顯示農曆</b><small>每一天的農曆日期（初一顯示月份）</small></div>${sw('calLunar', S.calLunar !== false)}</div>
    <div class="setR"><div class="t"><b>月曆顯示節日・節氣</b><small>國定假日、母親節、聖誕節、二十四節氣</small></div>${sw('calFest', S.calFest !== false)}</div>
    <button class="setR" data-a="brand" style="width:100%;text-align:left"><span class="brMini">${APP_ICON}</span><div class="t"><b>App 名稱與圖示</b><small>${esc(APP_NAME)}・${ICON_NAMES[S.licon || 0]}</small></div><span class="chev">›</span></button>
    <div class="setR"><div class="t"><b>主題</b></div>${seg('theme', [['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']], S.theme)}</div>
    <div class="setR col"><div class="t"><b>重點顏色</b><small>底色維持大地色系，只換按鈕與標題的顏色</small></div><div class="pal">${Object.keys(PALETTES).map(k => `<button data-pal="${k}" class="${S.palette === k ? 'on' : ''}"><i style="--c:${dark ? PALETTES[k].sd : PALETTES[k].sw}"></i>${PALETTES[k].name}</button>`).join('')}</div></div>
    <div class="setR"><div class="t"><b style="white-space:nowrap">介面大小</b></div>${seg('scale', [[90, '小'], [100, '標準'], [112, '大'], [125, '特大']], S.scale)}</div>
    <div class="setR col"><div class="t"><b>震動回饋強度</b><small>所有按鈕、切換、拖曳都會震動</small></div>${seg('hapLv', [[0, '關閉'], [1, '弱'], [2, '中'], [3, '強']], S.haptic === false ? 0 : S.hapLv)}</div></div></div>
  <div class="setG"><h3>地圖</h3><div class="setC">${row('gkey', '🗺️', 'Google 地圖搜尋金鑰', S.gkey ? '✅ 已設定・選地點用 Google 地圖搜尋' : '未設定・目前用 OpenStreetMap（可和日日帳本共用金鑰）')}</div></div>
  <div class="setG"><h3>AI 金鑰（Gemini）</h3><div class="setC">
    <div class="setR col"><div class="t"><small>用在：照片／PDF 班表辨識、AI 語音鈴聲。免費申請，不用信用卡。</small></div>
      <div class="keyBox"><input id="sA" type="password" value="${esc(S.aikey)}" placeholder="貼上 API 金鑰" autocomplete="off"><button class="btn sm" data-a="eyeA">顯示</button></div>
      <div class="row wrap"><button class="btn sm pri" data-a="tutA">📘 圖文教學</button><button class="btn sm" data-a="getA">申請金鑰 ↗</button><button class="btn sm olive" data-a="testA">測試金鑰</button></div><div class="testOut" id="outA"></div></div>
    <div class="setR"><div class="t"><b>AI 語音模型</b></div><select id="sTm">${['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts', 'gemini-3.1-flash-tts-preview'].map(m => `<option ${S.ttsModel === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div></div>
  <div class="setG"><h3>備份與換手機</h3><div class="setC">${row('exp', '📤', '匯出備份', '鬧鐘、班表、代辦、計劃、專案、設定（JSON 檔）')}${row('imp', '📥', '匯入備份', '從備份檔還原')}</div></div>
  <div class="setG"><h3>版本與更新</h3><div class="setC" id="updCard">${Upd.card()}</div></div>
  <div class="setG"><h3>關於</h3><div class="setC"><div class="setR"><div class="t"><b>${APP_NAME} v${APP_VER}</b><small>${IS_APP ? 'Android App' + (NB.version ? ' · APK v' + NB.version() : '') : '網頁版'}${window.__OTA ? '（已線上更新）' : ''}・介面沿用日日帳本</small></div></div></div></div>
  <div class="setG"><h3>清除資料</h3><div class="setC"><div class="setR col"><div class="t"><small>清除所有資料，請先備份。</small></div><button class="btn sm danger" data-a="wipe">清除所有資料</button></div></div></div>`;
}
function initSet() {
  const box = $('#setBody');
  box.addEventListener('change', e => { const t = e.target; if (t.id === 'sA') { S.aikey = t.value.trim(); saveS(); } else if (t.id === 'sTm') { S.ttsModel = t.value; saveS(); } });
  box.addEventListener('input', e => { if (e.target.id === 'sA') { S.aikey = e.target.value.trim(); saveS(); } });
  box.addEventListener('click', async e => {
    const sg = e.target.closest('.seg button'); if (sg) { const k = sg.parentNode.dataset.seg; S[k] = ['scale', 'hapLv', 'snoozeMin', 'ringMin', 'wkStart'].includes(k) ? +sg.dataset.v : sg.dataset.v; if (k === 'hapLv') { S.haptic = S.hapLv > 0; buzzAt = 0; buzz(40); } if (k === 'ringShow' && S.ringShow === 'auto' && IS_APP) { const p = permState(); if (p && !p.overlay) setTimeout(async () => { if (await ask('跳出上方卡片需要「顯示在其他 App 上層」權限。\n沒有這個權限時，會改用一般通知（往旁邊滑掉＝關閉）。\n要前往開啟嗎？', '前往開啟')) NB.permAsk('overlay'); }, 200); } saveS(); applyTheme(); renderSet(); dataChanged(); return; }
    const pal = e.target.closest('[data-pal]'); if (pal) { S.palette = pal.dataset.pal; saveS(); applyTheme(); renderSet(); return; }
    const sw = e.target.closest('[data-sw]'); if (sw) { const k = sw.dataset.sw, cur = ['alarmVib', 'progOn', 'calLunar', 'calFest'].includes(k) ? S[k] !== false : !!S[k]; S[k] = !cur; saveS(); if (k === 'calLunar' || k === 'calFest') { try { renderTodo(); renderPlan(); renderProg(); } catch (x) {} } sw.classList.toggle('on', !!S[k]); sw.setAttribute('aria-checked', !!S[k]); dataChanged(); return; }
    const pm = e.target.closest('[data-perm]'); if (pm) { if (pm.dataset.perm === 'notif' && !IS_APP) { webNotif(); return; } NB.permAsk(pm.dataset.perm); setTimeout(renderSet, 1500); return; }
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a.startsWith('guide_')) openGuide(a.slice(6)); else if (a === 'welcome') welcome(); else if (a === 'shift') openShift(); else if (a === 'src') { await shiftSource(); renderSet(); } else if (a === 'import') { await shiftImport(); renderSet(); }
    else if (a === 'holUpd') { b.textContent = '更新中…'; await holUpdate(true); renderSet(); }
    else if (a === 'defSnd') { const s = await soundSheet(S.defSound, '起床囉'); if (s !== undefined) { S.defSound = s && s.k !== 'def' ? s : null; saveS(); dataChanged(); renderSet(); } }
    else if (a === 'todoSnd') { const s = await soundSheet(S.todoSound, '提醒你，該做事了'); if (s !== undefined) { S.todoSound = s && s.k !== 'def' ? s : null; saveS(); dataChanged(); renderSet(); } }
    else if (a === 'acats') { await acatManage(); renderSet(); } else if (a === 'brand') await brandSheet(); else if (a === 'quick') await quickSheet(); else if (a === 'ncheck') { await notifCheck(); renderSet(); } else if (a === 'gkey') { await gKeySheet(); renderSet(); } else if (a === 'sleep') { await Sleep.settings(); renderSet(); }
    else if (a === 'progAt') { const v = await timePick(S.progCheck || '21:00'); if (v) { S.progCheck = v; saveS(); dataChanged(); renderSet(); } }
    else if (a === 'cal') calSettings(); else if (a === 'appSet') NB.permAsk('app'); else if (a === 'resync') { syncSched(); setTimeout(renderSet, 300); toast('🔁 已重新排程'); } else if (a === 'webNotif') webNotif();
    else if (a === 'eyeA') { const i = $('#sA'); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? '顯示' : '隱藏'; }
    else if (a === 'tutA') openTutorial(); else if (a === 'getA') openUrl('https://aistudio.google.com/apikey');
    else if (a === 'testA') { const o = $('#outA'); o.innerHTML = '測試中…'; try { if (!S.aikey) throw new Error('請先貼上金鑰'); await geminiJSON([{text: '回傳 JSON：{"ok":true}'}]); o.innerHTML = '<span class="ok">✅ 金鑰可以使用</span>'; } catch (er) { o.innerHTML = '<span class="no">❌ ' + esc(er.message) + '</span>'; } }
    else if (a === 'updChk') Upd.check(true); else if (a === 'updApk') Upd.releases(); else if (a === 'updBack') Upd.restore(); else if (a === 'updShare') Upd.share(); else if (a === 'updWeb') openUrl(GH.pages);
    else if (a === 'exp') exportBackup(); else if (a === 'imp') importBackup();
    else if (a === 'wipe') { if (await ask('確定要清除「所有」鬧鐘、班表、代辦、計劃、專案與設定嗎？\n這個動作無法復原，建議先匯出備份。', '全部清除', true) && await ask('再確認一次：真的要全部清除嗎？', '清除', true)) { await IDB.clear('kv').catch(() => {}); try { localStorage.clear(); } catch (er) {} if (IS_APP && NB.schedSet) NB.schedSet('{"trigs":[]}'); location.reload(); } } });
}
async function webNotif() { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? '✅ 已允許通知' : '沒有允許通知'); } catch (e) { toast('這個瀏覽器不支援通知'); } }
function openTutorial() { const sh = sheet({title: '📘 申請 Gemini 金鑰', full: true});
  sh.body.innerHTML = `<div class="tut"><ol class="tutL"><li><b>打開 Google AI Studio</b><span>按下方「申請金鑰」，用 Google 帳號登入。</span></li><li><b>按「Create API key」</b><span>選一個專案（沒有就讓它自動建立），會產生一串 <code>AIza…</code> 開頭的金鑰。</span></li><li><b>複製金鑰</b><span>按金鑰旁的複製圖示。</span></li><li><b>貼回這裡</b><span>回到「設定 → AI 金鑰」貼上，按「測試金鑰」看到 ✅ 就完成了。</span></li></ol>
    <div class="callout">免費額度足夠日常使用（辨識班表、產生幾段語音），不需要信用卡。金鑰只存在你的手機，備份檔裡也會一起備份。</div><button class="btn pri block" data-a="go">申請金鑰 ↗</button></div>`;
  sh.body.onclick = e => { if (e.target.closest('[data-a="go"]')) openUrl('https://aistudio.google.com/apikey'); }; }

/* ---------- 歡迎畫面：選公司班別，馬上能用 ---------- */
function welcome() {
  const sh = sheet({title: '歡迎使用 ' + APP_NAME, full: true, foot: '<button class="btn pri" data-a="go">開始使用</button>', onClose() { if (!S.onboard) { S.onboard = true; saveS(); } renderAlarm(); }});
  const draw = () => { const s = DB.sh.src, imp = Object.keys(DB.sh.roster).length;
    sh.body.innerHTML = `<div class="gHero" style="margin-top:.2rem"><div class="gIcon">${APP_ICON}</div><h2 style="font-size:1.35rem;font-weight:800;margin:.2rem 0 0">${APP_NAME}</h2><span class="muted small">依班表響的鬧鐘・代辦・計劃・進度</span></div>
      <div class="h3">① 選擇你的班表</div><div class="srcG">
        <button class="srcB ${s.kind === 'day' ? 'on' : ''}" data-w="day"><b>常日班</b><small>政府行事曆</small></button>
        <button class="srcB ${s.kind === 'pattern' ? 'on' : ''}" data-w="pattern"><b>輪班</b><small>自訂循環</small></button>
        <button class="srcB ${imp ? 'on' : ''}" data-w="import"><b>匯入</b><small>${imp ? '已匯入 ' + imp + ' 天' : 'PDF／Excel'}</small></button></div>
      <div class="small muted" style="margin-top:.4rem">預設使用政府公告的國定假日、補假與補班日，之後可在「設定 → 班表來源」更改。</div>
      <div class="h3">② 看看怎麼用</div><div class="gPick"><button data-g="alarm"><i>⏰</i><b>鬧鐘・班表</b><small>依班別響、分類開關</small><span>看說明 ›</span></button><button data-g="todo"><i>📝</i><b>代辦事項</b><small>提醒方式、延期</small><span>看說明 ›</span></button>
        <button data-g="plan"><i>🗓️</i><b>計劃</b><small>日到整年</small><span>看說明 ›</span></button><button data-g="prog"><i>📈</i><b>進度追蹤</b><small>每晚確認</small><span>看說明 ›</span></button></div>
      <div class="h3">③ 建議開啟的權限</div><div class="small muted">${IS_APP ? '到「設定 → 權限」打開通知、精確鬧鐘、全螢幕通知、不限制電池，鬧鐘才不會被擋掉。' : '網頁版只有開著時會響，請安裝 Android App。'}</div>`; };
  draw(); sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-w],[data-g]'); if (!b) return; buzz(12);
    if (b.dataset.g) { openGuide(b.dataset.g); return; } const w = b.dataset.w;
    if (w === 'day') { DB.sh.src = {kind: 'day'}; DB.sh.chosen = true; saveSh(); toast('✅ 班表：' + srcLabel()); }
    else if (w === 'pattern') { if (await patternEdit()) { DB.sh.src = {kind: 'pattern'}; DB.sh.chosen = true; saveSh(); } }
    else await shiftImport();
    draw(); });
  sh.foot.onclick = () => { S.onboard = true; saveS(); sh.close(); if (IS_APP) { const p = permState(); if (p && (!p.notif || !p.exact)) setTimeout(() => { if (p && !p.notif) NB.permAsk('notif'); else NB.permAsk('exact'); }, 400); } };
}

/* ---------- 備份 ---------- */
async function exportBackup() { busy('打包備份…'); try { const snd = []; if (!IS_APP) for (const s of S.sounds || []) { const d = await IDB.get('kv', 'snd:' + s.f).catch(() => null); if (d) snd.push({f: s.f, type: d.type, b64: await blobB64(new Blob([d.buf]))}); }
    const j = {app: 'shiftplan', v: APP_VER, t: Date.now(), S, sh: DB.sh, alarms: DB.alarms, acats: DB.acats, todos: DB.todos, plans: DB.plans, projects: DB.projects, plog: DB.plog, snd};
    const d = new Date(), name = `${APP_NAME}備份_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`; const p = await saveFile(name, new Blob([JSON.stringify(j)], {type: 'application/json'})); busy(false); toast('✅ 已存到「下載」：' + String(p).split('/').pop(), 3500);
  } catch (e) { busy(false); toast('⚠️ ' + e.message, 4000); } }
function importBackup() { pickFile('.json,application/json').then(async L => { const f = L[0]; if (!f) return; try { const j = JSON.parse(await f.text()); if (j.app !== 'shiftplan') throw new Error('這不是本 App 的備份檔');
  if (!await ask(`還原 ${new Date(j.t).toLocaleString('zh-TW', {hour12: false})} 的備份？目前的資料會被取代。`, '還原', true)) return;
  S = Object.assign({}, S_DEF, j.S || {}); DB.sh = j.sh || shDefault(); DB.alarms = j.alarms || []; DB.acats = j.acats || DB.acats; DB.todos = j.todos || []; DB.plans = j.plans || []; DB.projects = j.projects || []; DB.plog = j.plog || [];
  for (const s of j.snd || []) { const b = Uint8Array.from(atob(s.b64), c => c.charCodeAt(0)); await IDB.put('kv', 'snd:' + s.f, {buf: b.buffer, type: s.type}); }
  for (const [k, v] of [['S', S], ['sh', DB.sh], ['alarms', DB.alarms], ['acats', DB.acats], ['todos', DB.todos], ['plans', DB.plans], ['projects', DB.projects], ['plog', DB.plog]]) await IDB.put('kv', k, v);
  applyTheme(); dataChanged(); refreshAll(); toast('✅ 已還原備份'); } catch (e) { toast('⚠️ ' + e.message, 4000); } }); }
