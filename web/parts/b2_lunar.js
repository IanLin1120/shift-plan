/* ============================================================
   農曆、二十四節氣、節日
   ・農曆：用系統內建的中國曆法（Intl chinese calendar），不用另外下載資料
   ・節氣：依太陽黃經計算（Meeus 簡化公式，台灣時間）
   ・節日：國定假日（政府行事曆）＋常見節日（母親節、聖誕節…）
   ============================================================ */
const LUN_DAY = ['', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'];
const LUN_M = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '臘月'];
/* 農曆對照表 1950–2100（不依賴手機系統：部分手機的 WebView 沒有內建農曆曆法）
   每年一筆：春節距 1/1 的天數(36進位)＋閏月(16進位，0＝無)＋各月大小(36進位 3 碼，bit=1 為 30 天) */
const LUN_T0 = 1950, LUN_T = '1b0112,10023x,q54a2,1802pe,y02p0,n35s9,1602mi,u8239,1c023b,12011y,r6245,190251,z01ci,o42w5,1702w5,w018q,k32hj,13023f,t747u,1b012i,100295,q54lu,19028i,x0279,m44ej,150217,u842z,1c00j1,11012l,r6295,1a02p5,z02oi,o45r9,1702lh,wa571,1e021i,1300ja,s714l,1b01cl,1002w9,q561e,1902vm,y02li,m321i,14021j,u8446,1d00nu,1101cl,r52x5,1a01ft,z01ar,n446j,16010r,v021n,l247u,13012i,s75ed,1c02as,110289,p558z,180239,x010t,m4225,140245,u94a2,1d015e,1202p1,r65sa,1a02tm,z02hh,o446m,16011y,v0245,l24aa,1401ci,s62w5,1b02zp,11018q,p52hj,1700x7,w0123,m3252,150295,ub4lu,1d028i,120279,r656z,190217,y00x7,n5123,16014d,v0296,l25ea,1402oi,t75r9,1b02lh,10021h,p5431,1800xi,w014l,m32p6,1502x5,v861e,1d02vm,1202li,r621i,19021j,y00ye,n41cl,1601g5,w01ft,k32vn,1301ar,s746j,1b010r,z021n,p547u,18012i,x0291,m44lm,150289,u8591,1d0239,11010t,q623x,190245,z014a,n42at,1602p1,w02mi,l35n9,1302hi,s74zy,1b011y,100245,p54aa,1801ci,x02w5,n42tm,1401aj,t82hj,1c00x7,110123,q6252,190296,z01g2,o44kl,160285,v022z,k242j,1300x7'.split(',').map(x => ({ny: parseInt(x.slice(0, -4), 36), leap: parseInt(x.slice(-4, -3), 16), bits: parseInt(x.slice(-3), 36)}));
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';
function lunarCalc(k) { const [Y, Mo, D] = k.split('-').map(Number), t = Date.UTC(Y, Mo - 1, D);
  let y = Y; const ny = yy => { const e = LUN_T[yy - LUN_T0]; return e ? Date.UTC(yy, 0, 1) + e.ny * 864e5 : null; };
  let n0 = ny(y); if (n0 == null) return null; if (t < n0) { y--; n0 = ny(y); if (n0 == null) return null; }
  const e = LUN_T[y - LUN_T0], cnt = e.leap ? 13 : 12; let off = Math.round((t - n0) / 864e5), m = 0, leap = false;
  for (let i = 0; i < cnt; i++) { const len = e.bits >> i & 1 ? 30 : 29; if (off < len) { if (e.leap && i === e.leap) { m = e.leap; leap = true; } else m = e.leap && i > e.leap ? i : i + 1; return {m: (leap ? '閏' : '') + LUN_M[m - 1], mi: m, leap, d: off + 1, dn: LUN_DAY[off + 1], y: GAN[(y - 4) % 10] + ZHI[(y - 4) % 12]}; } off -= len; }
  return null; }
let LUN_FMT = null; try { LUN_FMT = new Intl.DateTimeFormat('zh-TW-u-ca-chinese', {timeZone: 'Asia/Taipei', year: 'numeric', month: 'long', day: 'numeric'}); } catch (e) {}
const LUN_C = new Map();
/** 農曆：{m:'十月', mi:10, leap:false, d:25, dn:'廿五', y:'丙午'}；不支援時回傳 null */
function lunarOf(k) { if (LUN_C.has(k)) return LUN_C.get(k); let r = lunarCalc(k);
  if (!r) try { const P = {}; LUN_FMT.formatToParts(new Date(k + 'T12:00:00+08:00')).forEach(p => P[p.type] = p.value);
    const leap = /^閏/.test(P.month), m = P.month.replace(/^閏/, ''), mi = LUN_M.indexOf(m) + 1, d = +P.day;
    if (mi > 0 && d > 0) r = {m: P.month, mi, leap, d, dn: LUN_DAY[d], y: P.yearName || ''}; } catch (e) {}
  if (LUN_C.size > 4000) LUN_C.clear(); LUN_C.set(k, r); return r; }
const lunarTxt = k => { const l = lunarOf(k); return l ? `${l.m}${l.dn}` : ''; };
const ZODIAC = {子: '鼠', 丑: '牛', 寅: '虎', 卯: '兔', 辰: '龍', 巳: '蛇', 午: '馬', 未: '羊', 申: '猴', 酉: '雞', 戌: '狗', 亥: '豬'};

/* ---------- 二十四節氣 ---------- */
const TERMS = ['春分', '清明', '穀雨', '立夏', '小滿', '芒種', '夏至', '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒', '立春', '雨水', '驚蟄'];
const TERM_TIP = {立春: '春天開始', 雨水: '降雨增加', 驚蟄: '春雷驚醒冬眠的蟲', 春分: '晝夜等長', 清明: '掃墓踏青', 穀雨: '雨水滋潤穀物', 立夏: '夏天開始', 小滿: '穀物漸飽滿', 芒種: '有芒作物成熟', 夏至: '白天最長', 小暑: '開始炎熱', 大暑: '一年最熱',
  立秋: '秋天開始', 處暑: '暑氣漸消', 白露: '早晚露水', 秋分: '晝夜等長', 寒露: '天氣轉涼', 霜降: '開始降霜', 立冬: '冬天開始', 小雪: '開始降雪', 大雪: '雪量增多', 冬至: '白天最短・吃湯圓', 小寒: '開始寒冷', 大寒: '一年最冷'};
/** 太陽視黃經（度），Meeus 低精度公式，誤差約 0.01° */
function sunLon(ms) { const T = (ms / 864e5 + 2440587.5 - 2451545) / 36525, rad = Math.PI / 180;
  const L0 = 280.46646 + 36000.76983 * T + .0003032 * T * T, M = (357.52911 + 35999.05029 * T - .0001537 * T * T) * rad;
  const C = (1.914602 - .004817 * T - .000014 * T * T) * Math.sin(M) + (.019993 - .000101 * T) * Math.sin(2 * M) + .000289 * Math.sin(3 * M);
  const om = (125.04 - 1934.136 * T) * rad; return ((L0 + C - .00569 - .00478 * Math.sin(om)) % 360 + 360) % 360; }
const TERM_Y = {};
/** 某年的節氣：{ 'YYYY-MM-DD': '冬至', … } */
function termsOf(Y) { if (TERM_Y[Y]) return TERM_Y[Y]; const out = {}; const mid = (y, m, d) => Date.UTC(y, m, d) - 8 * 3600e3;   /* 台灣時間 0 點 */
  let prev = sunLon(mid(Y, 0, 1));
  for (let i = 1; i <= 366; i++) { const t = mid(Y, 0, 1 + i), cur = sunLon(t); const a = Math.floor(prev / 15), b = Math.floor((cur < prev ? cur + 360 : cur) / 15);
    if (b !== a) { const d = new Date(t - 864e5 + 8 * 3600e3); if (d.getUTCFullYear() === Y) out[ymd(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))] = TERMS[b % 24]; }
    prev = cur; }
  return TERM_Y[Y] = out; }
const termOf = k => termsOf(+k.slice(0, 4))[k] || '';

/* ---------- 節日 ---------- */
/* 國曆固定節日（月-日）；off：通常放假（實際以政府行事曆為準） */
const FEST_SOLAR = {'01-01': '元旦', '02-14': '西洋情人節', '02-28': '和平紀念日', '03-08': '婦女節', '03-12': '植樹節', '04-01': '愚人節', '04-04': '兒童節', '05-01': '勞動節', '08-08': '父親節', '09-03': '軍人節', '09-28': '教師節',
  '10-10': '國慶日', '10-25': '台灣光復節', '10-31': '萬聖節', '11-12': '國父誕辰', '12-24': '平安夜', '12-25': '聖誕節', '12-31': '跨年夜'};
/* 農曆節日（月-日） */
const FEST_LUNAR = {'1-1': '春節', '1-15': '元宵節', '2-2': '土地公生', '3-23': '媽祖生', '5-5': '端午節', '7-7': '七夕情人節', '7-15': '中元節', '8-15': '中秋節', '9-9': '重陽節', '12-8': '臘八', '12-16': '尾牙', '12-24': '送神'};
const nthDow = (Y, Mo, dow, n) => { const d = new Date(Y, Mo, 1); d.setDate(1 + ((dow - d.getDay() + 7) % 7) + (n - 1) * 7); return ymd(d); };
/** 這天的節日（不含國定假日放假說明，那個用 holName） */
function festOf(k) { const L = [], Y = +k.slice(0, 4), md = k.slice(5);
  if (FEST_SOLAR[md]) L.push(FEST_SOLAR[md]);
  if (k === nthDow(Y, 4, 0, 2)) L.push('母親節');
  if (k === nthDow(Y, 10, 4, 4)) L.push('感恩節');
  const l = lunarOf(k); if (l && !l.leap) { const f = FEST_LUNAR[l.mi + '-' + l.d]; if (f) L.push(f);
    if (l.mi === 12 && l.d >= 29) { const nx = lunarOf(addDayK(k, 1)); if (nx && nx.mi === 1 && nx.d === 1) L.push('除夕'); } }
  if (termOf(k) === '清明') L.push('清明節');
  return [...new Set(L)]; }
const holWork = k => { const d = ymdDate(k), H = holYear(d.getFullYear()); return H && H.work ? H.work[mmdd(k)] || '' : ''; };
const addDayK = (k, n) => { const d = ymdDate(k); d.setDate(d.getDate() + n); return ymd(d); };

/** 這天的完整資訊 */
function dayInfo(k) { const h = holName(k), f = festOf(k), t = termOf(k), l = lunarOf(k);
  return {hol: h, fest: f, term: t, lunar: l, lunarTxt: l ? `${l.m}${l.dn}` : ''}; }
/** 月曆格子的小字：放假 > 節日 > 節氣 > 農曆（初一顯示月份） */
function calSub(k) { const h = holName(k); const f = festOf(k), t = termOf(k), l = lunarOf(k);
  const hn = h ? h.replace(/（.*?）|\(.*?\)/g, '').replace(/^(補假|彈性放假)$/, '$1') : '';
  if (hn && !/^週[六日]$/.test(hn)) return {t: f.includes('聖誕節') ? '聖誕節' : shortFest(hn), c: 'hol'};
  if (f.length) return {t: shortFest(f[0]), c: 'fest'};
  if (t) return {t, c: 'term'};
  if (l) return {t: l.d === 1 ? (l.leap ? '閏' + l.m.slice(1) : l.m) : l.dn, c: l.d === 1 ? 'lm' : ''};
  return null; }
/* 月曆格子：農曆（每天都顯示，可關）＋節日／節氣／放假（另一行，可關） */
const calLunOn = () => S.calLunar !== false, calFestOn = () => S.calFest !== false;
const calModeCls = () => (calLunOn() ? 'cLun' : '') + (calFestOn() ? ' cFest' : '');
function calSubHtml(k) { const L = calLunOn(), F = calFestOn(); if (!L && !F) return '';
  const l = lunarOf(k), x = calSub(k), fx = x && x.c !== '' && x.c !== 'lm' ? x : null;
  const lun = L ? `<i class="lun ${l && l.d === 1 ? 'lm' : ''}">${l ? esc(l.d === 1 ? (l.leap ? '閏' + l.m.slice(1) : l.m) : l.dn) : ''}</i>` : '';
  const fest = F ? `<i class="lun lf ${fx ? fx.c : ''}">${fx ? esc(fx.t) : ''}</i>` : '';
  return lun + fest; }
/* 格子很窄：節日名稱最多 4 個字 */
const FEST_SHORT = {農曆除夕: '除夕', 行憲紀念日: '行憲紀念', 春節補假: '補假', 西洋情人節: '情人節', 和平紀念日: '和平紀念', 台灣光復節: '光復節', 七夕情人節: '七夕', 國父誕辰: '國父誕辰', 中華民國開國紀念日: '元旦', 民族掃墓節: '清明節', 兒童節及民族掃墓節: '清明節'};
/* 去掉重複（例如「農曆除夕」和「除夕」只留一個） */
const uniqN = L => { L = [...new Set(L.filter(Boolean))]; return L.filter(x => !L.some(y => y !== x && y.includes(x))); };
const shortFest = s => { s = FEST_SHORT[s] || s; return s.length > 4 ? s.slice(0, 4) : s; };

/* ---------- 月曆下方：今天的農曆＋下一個節日 ---------- */
function nextEvents(from, n) { const out = []; let k = from;
  for (let i = 0; i < 400 && out.length < n; i++, k = addDayK(k, 1)) { const h = holName(k), f = festOf(k), t = termOf(k);
    const L = uniqN([...(h && !/^週[六日]$/.test(h) ? [h] : []), ...f, ...(t ? [t] : [])]);
    if (L.length) out.push({k, names: L, off: !!h, i}); }
  return out; }
function lunarStrip(k) { const today = ymd(new Date()), l = lunarOf(k || today), nx = nextEvents(today, 2).filter(e => e.k !== today)[0], tdi = dayInfo(today);
  const tn = [...(tdi.hol && !/^週[六日]$/.test(tdi.hol) ? [tdi.hol] : []), ...tdi.fest, ...(tdi.term ? [tdi.term] : [])];
  return `<div class="lunS"><button class="lunM" data-a="festList"><span class="lunI">🏮</span><span class="lunT"><b>${l ? `農曆 ${l.m}${l.dn}` : '今天'}${tn.length ? '・' + esc(uniqN(tn).join('・')) : ''}</b>${nx ? `<small>下一個：${esc(nx.names.slice(0, 2).join('・'))} ${(ymdDate(nx.k).getMonth() + 1)}/${ymdDate(nx.k).getDate()}・${nx.i === 1 ? '明天' : nx.i + ' 天後'}</small>` : ''}</span><span class="chev">›</span></button><button class="lunTg ${calLunOn() ? 'on' : ''}" data-a="lunToggle" aria-label="月曆顯示農曆"><small>農曆</small><span class="sw2 ${calLunOn() ? 'on' : ''}"></span></button></div>`; }

/* ---------- 節日與節氣一覽（一整年） ---------- */
function festList(Y0) { return new Promise(res => { let Y = Y0 || new Date().getFullYear(), tab = 'all'; const sh = sheet({title: '🏮 節日・節氣・國定假日', full: true, onClose() { res(); }});
  const today = ymd(new Date());
  const draw = () => { const rows = []; for (let m = 0; m < 12; m++) { const nd = new Date(Y, m + 1, 0).getDate(); const L = [];
      for (let d = 1; d <= nd; d++) { const k = ymd(new Date(Y, m, d)), h = holName(k), f = festOf(k), t = termOf(k), l = lunarOf(k);
        const off = !!h && !/^週[六日]$/.test(h), wk = holWork(k), work = !!wk;
        const names = uniqN([...(off ? [h] : []), ...f]), show = tab === 'all' ? (names.length || t || work) : tab === 'hol' ? (off || work) : tab === 'term' ? !!t : names.length && !off;
        if (!show) continue;
        const main = tab === 'term' ? t : names.length ? names.join('・') : work ? (wk === '補班' ? '補班日' : wk) : t;
        const tags = `${off ? '<em class="fTag off">放假</em>' : ''}${work ? '<em class="fTag wk">補班</em>' : ''}${t && tab !== 'term' && main !== t ? `<em class="fTag tm">${t}</em>` : ''}`;
        L.push(`<div class="fRow ${k === today ? 'tdy' : ''} ${k < today ? 'past' : ''}"><span class="fD"><b>${m + 1}/${d}</b><small>${'日一二三四五六'[ymdDate(k).getDay()]}</small></span><span class="fN"><b>${esc(main)}</b><small>${l ? '農曆 ' + l.m + l.dn : ''}${tab === 'term' && TERM_TIP[t] ? '・' + TERM_TIP[t] : ''}</small></span><span class="fTags">${tags}</span></div>`); }
      if (L.length) rows.push(`<div class="fMon">${m + 1} 月</div>${L.join('')}`); }
    const ly = lunarOf(Y + '-06-01');
    sh.body.innerHTML = `<div class="fHead"><button class="btn sm" data-y="-1">‹ ${Y - 1}</button><b>${Y} 年${ly && ly.y ? `・${ly.y}${ZODIAC[ly.y.slice(1)] ? '（' + ZODIAC[ly.y.slice(1)] + '年）' : ''}` : ''}</b><button class="btn sm" data-y="1">${Y + 1} ›</button></div>
      <div class="seg grid4" data-ft="1">${[['all', '全部'], ['hol', '國定假日'], ['fest', '節日'], ['term', '節氣']].map(([v, n]) => `<button data-tab="${v}" class="${tab === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="fList">${rows.join('') || '<div class="empty">沒有資料</div>'}</div>
      <div class="small muted" style="margin-top:.8rem">國定假日、補班依政府行事曆（設定 → 政府行事曆可線上更新）；節氣依天文計算，日期可能和部分月曆差一天。</div>`;
    if (Y === new Date().getFullYear()) { const t = $('.fRow.tdy', sh.body) || [...sh.body.querySelectorAll('.fRow')].find(r => !r.classList.contains('past')); if (t) setTimeout(() => t.scrollIntoView({block: 'center'}), 60); } };
  draw(); sh.body.onclick = e => { const b = e.target.closest('[data-y],[data-tab]'); if (!b) return; buzz(10); if (b.dataset.y) Y += +b.dataset.y; else tab = b.dataset.tab; draw(); }; }); }

/* 選到的那天：農曆＋節日＋節氣（一行，太長會換行） */
function dayInfoLine(k, cls) { const i = dayInfo(k), L = uniqN([...(i.hol ? [i.hol] : []), ...i.fest]), wk = holWork(k);
  if (!i.lunarTxt && !L.length && !i.term && !wk) return '';
  return `<div class="dInfo ${cls || ''}">${i.lunarTxt ? `<span>🏮 農曆 ${i.lunarTxt}</span>` : ''}${i.hol ? `<em class="fTag off">放假</em>` : ''}${wk ? `<em class="fTag wk">補班</em>` : ''}${L.map(x => `<span class="dF">${esc(x)}</span>`).join('')}${i.term ? `<span class="dT">${i.term}${TERM_TIP[i.term] ? '・' + TERM_TIP[i.term] : ''}</span>` : ''}</div>`; }
document.addEventListener('click', e => { const b = e.target.closest('[data-a="festList"],[data-a="lunToggle"]'); if (!b) return; e.stopPropagation(); e.preventDefault(); buzz(10);
  if (b.dataset.a === 'festList') { festList(); return; }
  S.calLunar = !calLunOn(); saveS(); toast(S.calLunar ? '🏮 月曆顯示農曆' : '月曆隱藏農曆'); try { renderTodo(); } catch (x) {} try { renderPlan(); } catch (x) {} try { renderProg(); } catch (x) {} }, true);
