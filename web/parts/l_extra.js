/* ============================================================
   v1.1：App 名稱與圖示、通知列／控制中心／桌面小工具的鬧鐘群組開關、傳給 Claude 辨識班表
   ============================================================ */
/* ---------- App 名稱與圖示（桌面上的名稱、圖示一起換） ---------- */
const ICON_NAMES = ['日夜輪班鐘', '月曆鬧鐘', '班表格子', '進度鐘', '晨光'];
function applyBrand() { APP_NAME = LNAMES[S.lname] || LNAMES[0]; APP_ICON = APP_ICONS[S.licon] || APP_ICONS[0]; document.title = APP_NAME; }
function brandSheet() { return new Promise(res => { let n = S.lname || 0, ic = S.licon || 0;
  const sh = sheet({title: '🎨 App 名稱與圖示', full: true, foot: '<button class="btn pri block" data-a="ok">套用</button>', onClose() { res(); }});
  const draw = () => { sh.body.innerHTML = `<div class="brPrev"><div class="brIc">${APP_ICONS[ic]}</div><b>${LNAMES[n]}</b></div>
    <div class="h3">名稱</div><div class="brNames">${LNAMES.map((x, i) => `<button class="${n === i ? 'on' : ''}" data-n="${i}">${x}</button>`).join('')}</div>
    <div class="h3">圖示</div><div class="brIcons">${APP_ICONS.map((x, i) => `<button class="${ic === i ? 'on' : ''}" data-i="${i}"><span>${x}</span><small>${ICON_NAMES[i]}</small></button>`).join('')}</div>
    <div class="small muted" style="margin-top:.8rem">${IS_APP ? '套用後桌面上的名稱和圖示會一起換（部分桌面要等幾秒才更新，App 可能會重新開啟）。' : '網頁版只會改變 App 內顯示的名稱。'}</div>`; };
  draw(); sh.body.onclick = e => { const b = e.target.closest('[data-n],[data-i]'); if (!b) return; buzz(10); if (b.dataset.n) n = +b.dataset.n; else ic = +b.dataset.i; draw(); };
  sh.foot.onclick = () => { buzz(20); S.lname = n; S.licon = ic; saveS(); applyBrand(); sh.close(); if (IS_APP && NB.setLauncher) NB.setLauncher(n, ic); toast('✅ 已換成「' + APP_NAME + '」'); renderSet(); }; }); }

/* ---------- 鬧鐘群組快速開關：通知列、控制中心（快速設定）、桌面小工具 ---------- */
function quickSheet() { return new Promise(res => { const sh = sheet({title: '⚡ 鬧鐘快速開關', full: true, onClose() { saveS(); dataChanged(); res(); }});
  const draw = () => { const L = DB.acats.slice(0, 4);
    sh.body.innerHTML = `<div class="setR card"><div class="t"><b>通知列快速開關</b><small>常駐通知顯示下一個鬧鐘，按鈕可一鍵開關分類</small></div><button class="sw2 ${S.qsNotif ? 'on' : ''}" data-a="notif"></button></div>
      <div class="h3">控制中心（快速設定）</div><div class="qsL">${L.map((c, i) => `<div class="qsT ${c.on === false ? '' : 'on'}"><span>${esc(c.icon)}</span><b>${esc(c.name)}</b><small>按鈕 ${i + 1}</small></div>`).join('')}</div>
      <div class="small muted">下拉通知列 → 編輯（鉛筆圖示）→ 把「鬧鐘群組 1～4」和「睡眠模式」拖進去。按鈕 1～4 依「鬧鐘分類」的順序對應，要換順序請到鬧鐘頁的「🗂️ 分類」拖曳。</div>
      <div class="h3">桌面小工具</div><div class="small muted">長按桌面空白處 → 小工具 → 找到「${APP_NAME}」，放到桌面。會顯示下一個鬧鐘、四個群組開關和睡眠模式。</div>
      <div class="h3">鎖定畫面：下一個鬧鐘</div><div class="small muted">另外有一個小的「下一個鬧鐘」小工具，可以放桌面或鎖定畫面（長按鎖定畫面 → 自訂 → 新增小工具，找「${APP_NAME}」）。如果你的手機鎖定畫面只能放系統小工具，請開啟上面的「通知列快速開關」，鎖定畫面的通知就會顯示下一個鬧鐘。</div>
      ${IS_APP ? '' : '<div class="callout warn" style="margin-top:.8rem">這些功能要在 Android App 才能使用。</div>'}`; };
  draw(); sh.body.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); if (b.dataset.a === 'notif') { S.qsNotif = !S.qsNotif; saveS(); dataChanged(); } draw(); }; }); }

/* ---------- 傳給 Claude 辨識班表（和日日帳本的菜單一樣：分享給 Claude App → 複製回覆 → 貼回來） ---------- */
const CLAUDE_PKG = 'com.anthropic.claude';
const shiftPrompt = who => `請辨識這份班表／行事曆，找出「${who || '我'}」每一天的班別。
可用的班別：${DB.sh.types.map(t => t.name + (t.off ? '（休假）' : '')).join('、')}。表上如果用顏色區分上班或休假，請依圖例判斷；看不出年份就用 ${new Date().getFullYear()} 年。
請只回覆一個程式碼區塊，每天一行，格式是「日期|班別」，例如：
\`\`\`
2027-01-01|休假
2027-01-02|上班
\`\`\`
班別盡量用上面列出的名稱；表上有其他班別就照表上的文字。`;
function parseShiftText(t) { const map = {}; String(t || '').split(/\r?\n/).forEach(l => { const m = l.match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?\s*[|｜,，:：\t ]\s*([^|｜,，\s]+)/); if (!m) return;
  const k = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; map[k] = m[4].trim(); });
  if (!Object.keys(map).length) { try { const j = JSON.parse(String(t).replace(/^[\s\S]*?(\{[\s\S]*\})[\s\S]*$/, '$1')); Object.entries(j.days || j).forEach(([k, v]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) map[k] = String(v); }); } catch (e) {} }
  return map; }
async function impClaude() {
  const files = await pickFile('image/*,application/pdf', true); if (!files.length) return;
  const who = await askText('班表上你的名字、員工編號或班別（例如：王小明、A 班、常日班）', S.myName || '', '例如：A 班'); if (who == null) return; S.myName = who.trim(); saveS();
  let sent = false; const prompt = shiftPrompt(S.myName);
  const sh = sheet({title: '🤖 傳給 Claude 辨識班表', full: true, foot: '<button class="btn pri block" data-a="put">寫入班表</button>', onClose() { document.removeEventListener('visibilitychange', onVis); }});
  const readClip = async () => { try { return String((IS_APP && NB.paste ? NB.paste() : await navigator.clipboard.readText()) || ''); } catch (e) { return ''; } };
  const count = () => { const t = $('#clT', sh.body).value, n = Object.keys(parseShiftText(t)).length; $('#clN', sh.body).textContent = t.trim() ? (n ? `讀到 ${n} 天` : '看不出「日期|班別」的格式') : ''; $('[data-a="put"]', sh.foot).disabled = !n; };
  const render = () => { const v = ($('#clT', sh.body) || {}).value || '';
    sh.body.innerHTML = `<div class="small muted" style="margin-bottom:.6rem">在 <b>Claude 官方 App</b> 裡辨識，不需要 API 金鑰。分兩步：</div>
      <div class="clStep"><b>①</b><div class="grow"><b>傳給 Claude</b><small>把 ${files.length} 個檔案和辨識指令傳到 Claude App（指令也會複製好），在 Claude 按送出。</small>
        <button class="btn olive block" data-a="send">${sent ? '↻ 再傳一次' : '📤 傳到 Claude App'}</button><button class="btn sm block" data-a="cp" style="margin-top:.4rem">📋 只複製指令</button></div></div>
      <div class="clStep"><b>②</b><div class="grow"><b>貼回結果</b><small>Claude 回覆後，按程式碼區塊的「複製」再回到這裡，會自動貼上。</small>
        <textarea id="clT" rows="7" placeholder="2027-01-01|休假">${esc(v)}</textarea><button class="btn sm block" data-a="paste" style="margin-top:.4rem">📋 貼上</button><div id="clN" class="small muted" style="margin-top:.4rem"></div></div></div>`; count(); };
  const onVis = async () => { if (document.hidden || !sent || !document.body.contains(sh.body)) return; const ta = $('#clT', sh.body); if (!ta || ta.value.trim()) return; const t = await readClip(); if (Object.keys(parseShiftText(t)).length >= 7) { ta.value = t; count(); buzz(30); toast('已自動貼上 Claude 的結果'); } };
  document.addEventListener('visibilitychange', onVis); render();
  sh.body.addEventListener('input', e => { if (e.target.id === 'clT') count(); });
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(12); const a = b.dataset.a;
    if (a === 'cp') copyText(prompt); else if (a === 'paste') { $('#clT', sh.body).value = await readClip(); count(); }
    else if (a === 'send') { try { if (IS_APP && NB.copy) NB.copy(prompt); else try { await navigator.clipboard.writeText(prompt); } catch (e2) {}
        if (IS_APP && NB.shareFiles) { const list = await Promise.all(files.map(async f => ({mime: f.type || 'image/jpeg', name: f.name, b64: await blobB64(f)}))); const r = NB.shareFiles(JSON.stringify(list), prompt, CLAUDE_PKG); if (r === 'fail') throw new Error('無法開啟分享'); if (r === 'chooser') toast('找不到 Claude App，請在清單裡選 Claude', 4000); }
        else if (navigator.canShare && navigator.canShare({files})) await navigator.share({files, text: prompt});
        else { toast('已複製指令：請在 claude.ai 上傳班表後貼上指令', 5000); openUrl('https://claude.ai/new'); }
        sent = true; } catch (e2) { toast('❌ ' + e2.message, 3500); } render(); } });
  sh.foot.onclick = async () => { const map = parseShiftText($('#clT', sh.body).value); if (!Object.keys(map).length) return; const unk = [...new Set(Object.values(map).filter(v => !codeToType(v)))]; sh.close(); await impApply(map, unk); };
}

/* ---------- 通知檢查：權限、頻道、下一個提醒、最後一次提醒，加上 5 秒後測試 ---------- */
const CH_NAMES = {alarm2: '鬧鐘', remind_snd2: '通知（響鈴）', remind_vib2: '震動＋通知', remind_full2: '全螢幕提醒'};
function notifCheck() { return new Promise(res => { const sh = sheet({title: '🩺 通知檢查', full: true, onClose() { clearInterval(tk); res(); }}); let tk = null, tSec = 30;
  const fmt = t => t ? new Date(t).toLocaleString('zh-TW', {hour12: false, month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit'}) : '—';
  const draw = () => { let c = {}; try { c = IS_APP && NB.notifCheck ? JSON.parse(NB.notifCheck()) : {}; } catch (e) {}
    const p = permState() || {}, L = [];
    const line = (ok, t, s, btn) => `<div class="setR card"><span class="gRi">${ok ? '✅' : '⚠️'}</span><div class="t"><b>${t}</b><small>${s}</small></div>${btn || ''}</div>`;
    if (!IS_APP) L.push('<div class="callout">網頁版只有開著頁面時會提醒，請安裝 Android App。</div>');
    else {
      L.push(line(c.notif !== false, '通知權限', c.notif === false ? '<b style="color:var(--danger)">關閉中：代辦、計劃、進度的通知全部不會出現</b>' : '已允許', c.notif === false ? '<button class="btn sm pri" data-p="notif">開啟</button>' : ''));
      Object.entries(c.ch || {}).forEach(([id, im]) => { if (im === 0) L.push(line(false, '「' + (CH_NAMES[id] || id) + '」被關掉了', '這一類通知被你在系統設定裡關閉', `<button class="btn sm pri" data-ch="${id}">開啟</button>`)); });
      L.push(line(c.exact !== false, '精確鬧鐘', c.exact === false ? '沒開會被系統延後' : '已允許', c.exact === false ? '<button class="btn sm pri" data-p="exact">開啟</button>' : ''));
      L.push(line(!!p.battery, '不限制電池用量', p.battery ? '已允許' : '建議開啟，避免省電把提醒擋掉', p.battery ? '' : '<button class="btn sm pri" data-p="battery">開啟</button>'));
      L.push(`<div class="h3" style="margin-top:.8rem">排程狀態</div>
        <div class="setR card"><span class="gRi">🔔</span><div class="t"><b>下一個代辦／計劃／進度提醒</b><small>${fmt(c.nextR)}</small></div></div>
        <div class="setR card"><span class="gRi">⏰</span><div class="t"><b>下一個鬧鐘</b><small>${fmt(c.nextA)}</small></div></div>
        <div class="setR card"><span class="gRi">🕘</span><div class="t"><b>最後一次提醒</b><small>${c.last && c.last.at ? fmt(c.last.at) + '・' + esc(c.last.title || '') + (c.last.err ? '<br><b style="color:var(--danger)">沒顯示：' + esc(c.last.err) + '</b>' : '・已送出') : '還沒有提醒過'}</small></div></div>`);
      if (/xiaomi|redmi|oppo|realme|vivo|huawei|honor|oneplus|samsung/i.test(c.brand || '')) L.push(`<div class="callout">${esc(c.brand)} 手機：請到「系統的 App 設定」允許<b>自動啟動／背景執行</b>，${/samsung/i.test(c.brand) ? '並在「電池 → 背景使用限制」把本 App 從「深度休眠」移除，' : ''}否則 App 被清掉後提醒可能不會出現。<br><button class="btn sm" data-p="app" style="margin-top:.4rem">開啟 App 設定</button></div>`);
    }
    L.push(`<div class="h3" style="margin-top:.8rem">🧪 測試提醒</div><div class="small muted" style="margin-bottom:.45rem">按下後可以把 App 滑掉、關螢幕或去用別的 App，時間到看看有沒有準時跳出、有沒有震動。</div>
      <div class="seg" data-tw="1">${[[10, '10 秒後'], [30, '30 秒後'], [60, '1 分鐘後']].map(([v, n]) => `<button data-tsec="${v}" class="${tSec === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="spk c2" style="margin-top:.5rem"><button data-t="notif"><span>🔔 通知</span></button><button data-t="vibn"><span>📳 震動＋通知</span></button><button data-t="vib"><span>📳 只震動</span></button><button data-t="full"><span>🖥️ 全螢幕</span></button></div>`);
    sh.body.innerHTML = L.join(''); };
  draw(); tk = setInterval(draw, 4000);
  sh.body.onclick = e => { const b = e.target.closest('[data-p],[data-ch],[data-t],[data-tsec]'); if (!b) return; buzz(12);
    if (b.dataset.tsec) { tSec = +b.dataset.tsec; draw(); return; }
    if (b.dataset.p) NB.permAsk(b.dataset.p); else if (b.dataset.ch) NB.openChannel(b.dataset.ch);
    else { const m = b.dataset.t; testRemind(m === 'full' ? ['vibn', 'full'] : [m], tSec); } }; }); }
/* 測試提醒：sec 秒後，用指定的提醒方式跳一次（走跟真的提醒一樣的流程） */
function testRemind(modes, sec, title) { sec = sec || 30; const at = Date.now() + sec * 1000; const t = {id: 'test_' + at, ref: 'test', at, kind: 'todo', title: '🧪 ' + (title || '測試提醒'), body: '看到這則就代表提醒正常（' + modeTxt(modes) + '）', modes, time: new Date(at).toTimeString().slice(0, 5), sound: sndSpec(S.todoSound)};
  if (IS_APP && NB.testAlarm) { NB.testAlarm(JSON.stringify(t)); toast(`🧪 ${sec} 秒後提醒・${modeTxt(modes)}\n現在可以滑掉 App 或關螢幕`, 4000); } else { setTimeout(() => Web.fire(t), sec * 1000); toast(`🧪 ${sec} 秒後提醒（網頁版要開著）`); } }
/* 存代辦／計劃時，通知權限關著就提醒去開（不然根本不會跳） */
function needNotif() { if (!IS_APP) return; const p = permState(); if (!p || p.notif !== false) return;
  setTimeout(async () => { if (await ask('⚠️ 手機的通知權限是關閉的，提醒不會跳出來。\n要現在開啟嗎？', '開啟通知')) NB.permAsk('notif'); }, 300); }
