/* ============================================================
   地點：和日日帳本一樣的地圖（MapLibre + OpenFreeMap）與地點搜尋
   有 Google Maps 金鑰：用 Google 地圖的方式搜尋（Places API New）；沒有：用 OpenStreetMap
   ============================================================ */
const OFM_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FALLBACK_STYLE = {version: 8, sources: {osm: {type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap'}},
  layers: [{id: 'bg', type: 'background', paint: {'background-color': '#e6dcc6'}}, {id: 'osm', type: 'raster', source: 'osm'}]};

/* 網路請求：先用瀏覽器 fetch；在 App 內被擋（CORS 等）就改走原生連線 */
const NBCB = {}; window.__nbHttp = (id, status, text) => { const f = NBCB[id]; if (f) { delete NBCB[id]; f({status, text}); } };
function nbHttp(url, opt, timeout) { return new Promise((res, rej) => { const id = 'h' + uid(), tm = setTimeout(() => { delete NBCB[id]; rej(new Error('連線逾時，請確認網路')); }, timeout);
  NBCB[id] = r => { clearTimeout(tm); if (!r.status) rej(new Error('網路連線失敗，請確認網路')); else res(r.text); };
  NB.http(id, (opt && opt.method) || 'GET', url, JSON.stringify((opt && opt.headers) || {}), (opt && opt.body) || '', timeout); }); }
async function jfetch(url, opt, timeout) {
  timeout = timeout || 20000; const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), timeout); let t, ok = true, st = 0;
  try { const r = await fetch(url, Object.assign({signal: ctl.signal}, opt || {})); ok = r.ok; st = r.status; t = await r.text(); }
  catch (e) { clearTimeout(tm); if (e && e.name === 'AbortError') throw new Error('連線逾時，請確認網路'); if (IS_APP && NB.http) t = await nbHttp(url, opt, timeout); else throw new Error('網路連線失敗，請確認網路'); }
  finally { clearTimeout(tm); }
  let j = null; try { j = JSON.parse(t); } catch (e) {} if (j == null) throw new Error(ok ? '伺服器回應格式不正確' : '伺服器錯誤 ' + st); return j;
}

/* ---------- 地圖樣式：繁體中文地名、暖色 3D 建築（同日日帳本） ---------- */
async function mapStyle() {
  let c = null; try { c = JSON.parse(localStorage.getItem('sp.style') || 'null'); } catch (e) {}
  let st = c && c.st && Date.now() - c.t < 14 * 864e5 ? c.st : null;
  if (!st) { try { st = await jfetch(OFM_STYLE, null, 15000); if (!st.layers) throw new Error('style'); try { localStorage.setItem('sp.style', JSON.stringify({t: Date.now(), st})); } catch (e) {} }
    catch (e) { st = c && c.st ? c.st : null; } }
  if (!st) return JSON.parse(JSON.stringify(FALLBACK_STYLE));
  st = JSON.parse(JSON.stringify(st));
  const ZH = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh-TW'], ['get', 'name'], ['get', 'name:zh'], ['get', 'name_en']];
  st.layers.forEach(l => { const tf = l.layout && l.layout['text-field']; if (tf == null) return; const js = JSON.stringify(tf); if (/name/.test(js) && !/"ref"/.test(js)) l.layout['text-field'] = ZH; });
  const b3 = st.layers.find(l => l.type === 'fill-extrusion'); if (b3) b3.paint = Object.assign({}, b3.paint, {'fill-extrusion-color': '#e3d6bf', 'fill-extrusion-opacity': .85});
  return st;
}
let mapLibP = null;
function loadMapLib() { if (!mapLibP) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/maplibre.css'; document.head.append(l); mapLibP = loadScript('vendor/maplibre.js', 'maplibregl').catch(e => { mapLibP = null; throw e; }); } return mapLibP; }

/* ---------- 搜尋：Google Places API (New)；沒有金鑰用 OpenStreetMap ---------- */
const GPC = new Map();
const gHead = mask => ({'Content-Type': 'application/json', 'X-Goog-Api-Key': S.gkey, 'X-Goog-FieldMask': mask});
function gErrHint(m, st) { m = String(m || '') + ' ' + String(st || '');
  if (/API key not valid|API_KEY_INVALID/i.test(m)) return '金鑰不正確，請確認有完整複製（通常以 AIza 開頭）。';
  if (/has not been used|is disabled|SERVICE_DISABLED|not enabled/i.test(m)) return '這個專案還沒啟用「Places API (New)」，請依教學啟用，等 1～2 分鐘再試。';
  if (/billing/i.test(m)) return '專案還沒有設定帳單帳戶，請依教學完成。';
  if (/blocked|API_KEY_SERVICE_BLOCKED/i.test(m)) return '金鑰的「API 限制」沒有勾選「Places API (New)」。';
  if (/referer|referrer|IP address|Android app|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_ANDROID_APP_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED/i.test(m)) return '金鑰的「應用程式限制」請改成「無」。';
  if (/quota|RESOURCE_EXHAUSTED|rate/i.test(m)) return '已達用量上限，請稍後再試。';
  return ''; }
function gThrow(j) { if (j && j.error) { const m = j.error.message || j.error.status || '錯誤', h = gErrHint(m + JSON.stringify(j.error.details || ''), j.error.status); throw new Error(h || ('Google：' + m)); } }
const cleanAddr = a => String(a || '').replace(/^\d{3,6}\s*/, '').replace(/^(台灣|臺灣)/, '');
async function gPlaces(q, c, n) {
  c = c || [23.9, 121]; const k = q + '|' + (+c[0]).toFixed(2) + ',' + (+c[1]).toFixed(2), h = GPC.get(k); if (h && Date.now() - h.t < 6e5) return h.r;
  const body = {textQuery: q, languageCode: 'zh-TW', regionCode: 'TW', pageSize: n || 15, locationBias: {circle: {center: {latitude: +c[0], longitude: +c[1]}, radius: 50000}}};
  const j = await jfetch('https://places.googleapis.com/v1/places:searchText', {method: 'POST', headers: gHead('places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName'), body: JSON.stringify(body)}, 12000); gThrow(j);
  const out = (j.places || []).filter(p => p.location).map(p => ({name: (p.displayName && p.displayName.text) || q, addr: cleanAddr(p.formattedAddress), lat: p.location.latitude, lon: p.location.longitude, tag: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || '', gid: p.id}));
  GPC.set(k, {t: Date.now(), r: out}); if (GPC.size > 60) GPC.delete(GPC.keys().next().value); return out;
}
let nomLast = 0;
const nomAddr = (dn, nm) => { let P = String(dn || '').split(', ').filter(x => !/^(臺灣|台灣|Taiwan)$/.test(x)); if (P.length && /^\d{3,6}$/.test(P[P.length - 1])) P.pop(); if (nm && P[0] === nm) P.shift();
  return P.map(x => /^\d+([-之]\d+)?$/.test(x) ? x + '號' : x).reverse().join(''); };
async function nomSearch(q, c) { const w = 1100 - (Date.now() - nomLast); if (w > 0) await new Promise(r => setTimeout(r, w)); nomLast = Date.now();
  let u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&accept-language=zh-TW,zh,en&countrycodes=tw&q=' + encodeURIComponent(q);
  if (c) u += `&viewbox=${c[1] - .6},${c[0] + .6},${c[1] + .6},${c[0] - .6}`;
  const j = await jfetch(u, null, 10000); return (Array.isArray(j) ? j : []).map(x => ({name: x.name || x.display_name.split(',')[0], addr: nomAddr(x.display_name, x.name), lat: +x.lat, lon: +x.lon, tag: ''})); }
async function revGeo(lat, lon) { const j = await jfetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=zh-TW,zh,en&lat=${lat}&lon=${lon}`, null, 10000);
  const poi = j && j.name && !/^\d/.test(j.name) && j.category && !/highway|boundary|place/.test(j.category) ? j.name : ''; return {addr: nomAddr(j && j.display_name, j && j.name), name: poi}; }
const searchPlaces = (q, c) => S.gkey ? gPlaces(q, c) : nomSearch(q, c);

/* ---------- 導航／Google 地圖 ---------- */
const gmUrl = p => p.gid ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.loc || p.name || '')}&query_place_id=${p.gid}` : p.lat != null ? `https://www.google.com/maps/search/?api=1&query=${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.loc || p.addr || '')}`;
const navUrl = p => p.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)}${p.gid ? '&destination_place_id=' + p.gid : ''}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.loc || p.addr || '')}`;

/* ---------- 選地點：上方搜尋框、中間地圖（拖動地圖或長按選點）、下方顯示選到的地點 ---------- */
function locPick(cur) { return new Promise(res => {
  cur = cur || {}; let done = false, sel = cur.lat != null ? {name: cur.loc || '', addr: cur.addr || '', lat: +cur.lat, lon: +cur.lon, gid: cur.gid || ''} : null, R = [], map = null, prog = false, drag = false, seq = 0, mk = [], meLL = null;
  const sh = sheet({title: '📍 選擇地點', full: true, onClose() { try { if (map) map.remove(); } catch (e) {} if (!done) res(undefined); },
    foot: '<button class="btn" data-a="manual">✏️ 只用文字</button><button class="btn pri" data-a="ok">✅ 用這個地點</button>'});
  sh.body.classList.add('lpBody');
  sh.body.innerHTML = `<div class="lpTop"><div class="lpSearch"><input id="lpQ" type="search" placeholder="搜尋地點、店名或地址" value="${esc(cur.loc && cur.lat == null ? cur.loc : '')}" autocomplete="off"><button class="btn pri" data-a="go">🔍</button></div>
    <div id="lpRes" class="lpRes hide"></div></div>
    <div class="lpMapW"><div id="lpMap"></div><div class="lpCross">📍</div><button class="lpMe" data-a="me" aria-label="我的位置">◎</button><div class="lpHint">拖動地圖，讓 📍 對準地點；或長按地圖選點</div></div>
    <div class="lpSel card" id="lpSel"></div>
    <div class="small muted lpNote">${S.gkey ? '🔍 使用 Google 地圖搜尋' : '🔍 目前用 OpenStreetMap 搜尋，店家較不齊全。<button class="lnk" data-a="key">設定 Google 地圖金鑰 ›</button>'}</div>`;
  const $q = $('#lpQ', sh.body), $r = $('#lpRes', sh.body), $s = $('#lpSel', sh.body);
  const drawSel = (busy) => { $s.innerHTML = sel ? `<span class="gRi">📍</span><div class="t"><b>${esc(sel.name || '地圖上的位置')}</b><small>${busy ? '查詢地址中…' : esc(sel.addr || `${sel.lat.toFixed(5)}, ${sel.lon.toFixed(5)}`)}</small></div>` : '<span class="gRi">🔍</span><div class="t"><b>還沒選地點</b><small>搜尋，或拖動地圖對準位置</small></div>'; };
  drawSel();
  const center = () => map ? [map.getCenter().lat, map.getCenter().lng] : sel ? [sel.lat, sel.lon] : meLL || [25.04, 121.53];
  const fly = (lat, lon, z) => { if (!map) return; prog = true; map.flyTo({center: [lon, lat], zoom: Math.max(map.getZoom(), z || 16.5), duration: 700, essential: true}); };
  const marks = () => { mk.forEach(m => m.remove()); mk = []; if (!map || R.length < 2) return; R.forEach((x, i) => { const e = el(`<button class="lpPin" data-i="${i}"><b>${esc(x.name)}</b></button>`);
      e.onclick = ev => { ev.stopPropagation(); pick(i); }; mk.push(new maplibregl.Marker({element: e, anchor: 'bottom'}).setLngLat([x.lon, x.lat]).addTo(map)); });
    const bb = new maplibregl.LngLatBounds(); R.forEach(x => bb.extend([x.lon, x.lat])); prog = true; map.fitBounds(bb, {padding: 50, maxZoom: 16, duration: 600}); };
  const pick = i => { const x = R[i]; if (!x) return; buzz(12); sel = Object.assign({}, x); $r.classList.add('hide'); drawSel(); fly(x.lat, x.lon, 17); };
  const showRes = (html) => { $r.innerHTML = html; $r.classList.toggle('hide', !html); };
  const go = async () => { const q = $q.value.trim(); if (q.length < 2) { showRes(''); return; } const my = ++seq; showRes('<div class="empty">搜尋中…</div>');
    try { R = await searchPlaces(q, center()); if (my !== seq) return;
      showRes(R.map((r, i) => `<button class="lpR" data-i="${i}"><span class="gRi">📍</span><span class="t"><b>${esc(r.name)}</b><small>${r.tag ? esc(r.tag) + '・' : ''}${esc(r.addr || '')}</small></span></button>`).join('') || `<div class="empty">找不到「${esc(q)}」，換個關鍵字（例如加上地區）</div>`);
      marks(); if (R.length === 1) pick(0);
    } catch (e) { if (my === seq) showRes(`<div class="empty">❌ ${esc(e.message)}</div>`); } };
  const auto = debounce(go, 700);
  $q.addEventListener('input', () => { if ($q.value.trim().length >= 2) auto(); else showRes(''); });
  $q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $q.blur(); go(); } });
  $q.addEventListener('focus', () => { if ($r.innerHTML && $q.value.trim().length >= 2) $r.classList.remove('hide'); });
  /* 地圖停下來：以中心點為選取位置（搜尋結果飛過去時不算） */
  const fromCenter = async (lat, lon) => { const my = ++seq; sel = {name: '', addr: '', lat, lon, gid: ''}; drawSel(true);
    try { const r = await revGeo(lat, lon); if (my !== seq || !sel || sel.lat !== lat) return; sel.name = r.name; sel.addr = r.addr; } catch (e) {} if (my === seq) drawSel(); };
  const locate = (quiet) => { if (!navigator.geolocation) { if (!quiet) toast('這個裝置不支援定位'); return; } if (!quiet) toast('定位中…');
    navigator.geolocation.getCurrentPosition(p => { meLL = [p.coords.latitude, p.coords.longitude]; if (map && (!quiet || !sel)) map.flyTo({center: [meLL[1], meLL[0]], zoom: 16.5, duration: 700}); if (!quiet) fromCenter(+meLL[0].toFixed(6), +meLL[1].toFixed(6)); },
      e => { if (!quiet) toast(e.code === 1 ? '請允許定位權限' : '暫時抓不到位置，請確認已開啟定位', 3000); }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000}); };
  sh.body.addEventListener('click', e => { const b = e.target.closest('[data-a],[data-i]'); if (!b || b.classList.contains('lpPin')) return; buzz(10);
    if (b.dataset.i != null) { pick(+b.dataset.i); return; } const a = b.dataset.a;
    if (a === 'go') { $q.blur(); go(); } else if (a === 'me') locate(false); else if (a === 'key') { done = true; sh.close(); res(undefined); setTimeout(() => gKeySheet(), 300); } });
  sh.foot.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; buzz(15);
    if (b.dataset.a === 'ok') { if (!sel) { toast('請先搜尋或在地圖上選一個位置'); return; } done = true; sh.close(); res({loc: sel.name || sel.addr || `${sel.lat.toFixed(5)}, ${sel.lon.toFixed(5)}`, addr: sel.addr || '', lat: +sel.lat.toFixed(6), lon: +sel.lon.toFixed(6), gid: sel.gid || ''}); }
    else { const v = $q.value.trim() || cur.loc || ''; askText('地點名稱（不在地圖上標位置）', v).then(t => { if (t == null) return; done = true; sh.close(); res({loc: t.trim(), addr: '', lat: null, lon: null, gid: ''}); }); } };
  /* 建立地圖 */
  (async () => { try { await loadMapLib(); const st = await mapStyle(); const c = sel ? [sel.lon, sel.lat] : (S.mapC || [121.53, 25.04]);
      map = new maplibregl.Map({container: $('#lpMap', sh.body), style: st, center: c, zoom: sel ? 16.5 : (S.mapC ? 14 : 11), attributionControl: false, dragRotate: false, pitchWithRotate: false, localIdeographFontFamily: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', fadeDuration: 0});
      map.touchZoomRotate.disableRotation(); map.on('error', () => {});
      map.on('dragstart', () => { drag = true; $r.classList.add('hide'); $q.blur(); });
      map.on('moveend', () => { const ce = map.getCenter(); S.mapC = [+ce.lng.toFixed(5), +ce.lat.toFixed(5)]; saveS(); if (!drag) return; drag = false; fromCenter(+ce.lat.toFixed(6), +ce.lng.toFixed(6)); });   /* 只有自己拖動地圖才改選取位置 */
      let lt = 0, sx = 0, sy = 0; const cv = map.getCanvasContainer();
      cv.addEventListener('touchstart', e => { clearTimeout(lt); if (e.touches.length !== 1) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; lt = setTimeout(() => { const r = cv.getBoundingClientRect(), ll = map.unproject([sx - r.left, sy - r.top]); buzz(30); prog = true; map.easeTo({center: ll, duration: 300}); fromCenter(+ll.lat.toFixed(6), +ll.lng.toFixed(6)); }, 600); }, {passive: true});
      cv.addEventListener('touchmove', e => { const t = e.touches[0]; if (!t || Math.hypot(t.clientX - sx, t.clientY - sy) > 10) clearTimeout(lt); }, {passive: true});
      ['touchend', 'touchcancel'].forEach(ev => cv.addEventListener(ev, () => clearTimeout(lt), {passive: true}));
      map.on('contextmenu', e => { prog = true; map.easeTo({center: e.lngLat, duration: 300}); fromCenter(+e.lngLat.lat.toFixed(6), +e.lngLat.lng.toFixed(6)); });
      if (!sel && !S.mapC) locate(true);
      if ($q.value.trim().length >= 2) go();
    } catch (e) { $('.lpMapW', sh.body).innerHTML = '<div class="empty">地圖載入失敗（可能沒有網路或不支援 3D 地圖），仍可用上面的搜尋</div>'; if ($q.value.trim().length >= 2) go(); } })();
}); }

/* ---------- Google 地圖金鑰：設定與圖文教學（和日日帳本同一把金鑰就可以） ---------- */
async function testG() { if (!S.gkey) return '<span class="no">請先貼上金鑰</span>';
  try { const r = await gPlaces('台北車站', [25.0478, 121.517], 1); return r.length ? '<span class="ok">✅ 金鑰可以使用（找到：' + esc(r[0].name) + '）</span>' : '<span class="ok">✅ 金鑰可以使用</span>'; }
  catch (e) { return '<span class="no">❌ ' + esc(e.message) + '</span>'; } }
function gKeySheet() { return new Promise(res => { const sh = sheet({title: '🗺️ Google 地圖搜尋金鑰', full: true, onClose() { res(); }});
  const steps = [
    ['這把金鑰做什麼？', '填入後，選地點時就能和 Google 地圖一樣準確地搜尋店家、公司、地址。<b>如果你在日日帳本或行跡導航已經設定過 Google 金鑰，直接貼同一把就可以</b>，不用重新申請。'],
    ['建立專案', '開啟 Google Cloud Console，用 Google 帳號登入，按「建立專案」，名稱隨意。', 'https://console.cloud.google.com/projectcreate'],
    ['設定帳單帳戶', 'Google 地圖平台需要帳單帳戶（會要求綁卡驗證，並提供每月免費用量；實際收費以 Google 官方說明為準）。', 'https://console.cloud.google.com/billing'],
    ['啟用 Places API (New)', '確認上方選到剛剛的專案，按「啟用」。請認明是 <b>Places API (New)</b>。', 'https://console.cloud.google.com/apis/library/places.googleapis.com'],
    ['建立 API 金鑰', '「＋建立憑證」→「API 金鑰」，複製那串以 <b>AIza</b> 開頭的文字。建議「API 限制」只勾 Places API (New)，「應用程式限制」選「無」。', 'https://console.cloud.google.com/apis/credentials']];
  const draw = () => { sh.body.innerHTML = `<ol class="tutL">${steps.map(([t, h, u]) => `<li><b>${t}</b><span>${h}</span>${u ? `<button class="btn sm" data-u="${u}" style="margin-top:.35rem">開啟 ↗</button>` : ''}</li>`).join('')}</ol>
    <div class="h3" style="margin-top:1rem">貼上金鑰</div><div class="keyBox"><input id="sG" type="password" value="${esc(S.gkey || '')}" placeholder="貼上 API 金鑰" autocomplete="off"><button class="btn sm" data-a="eye">顯示</button></div>
    <div class="row wrap" style="margin-top:.5rem"><button class="btn sm olive" data-a="test">測試金鑰</button>${S.gkey ? '<button class="btn sm danger" data-a="clr">清除金鑰</button>' : ''}</div><div class="testOut" id="outG"></div>`; };
  draw();
  sh.body.addEventListener('input', e => { if (e.target.id === 'sG') { S.gkey = e.target.value.trim(); GPC.clear(); saveS(); } });
  sh.body.addEventListener('click', async e => { const b = e.target.closest('[data-a],[data-u]'); if (!b) return; buzz(10);
    if (b.dataset.u) { openUrl(b.dataset.u); return; } const a = b.dataset.a;
    if (a === 'eye') { const i = $('#sG', sh.body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? '顯示' : '隱藏'; }
    else if (a === 'test') { const o = $('#outG', sh.body); o.innerHTML = '測試中…'; o.innerHTML = await testG(); }
    else if (a === 'clr') { if (await ask('清除 Google 地圖金鑰？之後會改用 OpenStreetMap 搜尋。', '清除', true)) { S.gkey = ''; saveS(); draw(); } } }); }); }
