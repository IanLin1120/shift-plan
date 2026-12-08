package com.ian.shiftplan;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

/** 日日排程：assets/index.html 以 https://app.local/ 載入 WebView；原生端負責鬧鐘排程、響鈴、勿擾、日曆、語音、更新 */
public class MainActivity extends Activity {
    static final String HOST = "app.local";
    static final int REQ_FILE = 11, REQ_NOTIF = 17, REQ_CAL = 18, REQ_RING = 19, REQ_GEO = 20;
    android.webkit.GeolocationPermissions.Callback geoCb; String geoOrigin;
    static MainActivity cur;
    WebView web; ValueCallback<Uri[]> fileCb; OutputStream saveOut; Uri saveUri; String saveName; String ringId;
    MediaPlayer prev; TextToSpeech tts; boolean ttsReady;
    android.widget.FrameLayout root;

    static File sndDir(Context c) { File d = new File(c.getFilesDir(), "sounds"); d.mkdirs(); return d; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); cur = this; Sched.channels(this);
        getWindow().setStatusBarColor(Color.parseColor("#efe5d3")); getWindow().setNavigationBarColor(Color.parseColor("#efe5d3")); setBarsLight(true);
        web = new WebView(this); web.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#efe5d3")); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        /* Android 15 以上一律「滿版到邊」：自己把狀態列、導覽列、鍵盤的高度留出來，畫面才不會被蓋住 */
        root = new android.widget.FrameLayout(this); root.setBackgroundColor(Color.parseColor("#efe5d3")); root.addView(web); setContentView(root); setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { @Override public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets ins) {
            android.graphics.Insets bars = ins.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout()), ime = ins.getInsets(android.view.WindowInsets.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom)); return android.view.WindowInsets.CONSUMED; } });
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(true);
        s.setSupportZoom(false); s.setTextZoom(100); s.setGeolocationEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "NB"); web.setWebViewClient(new Client()); web.setWebChromeClient(new Chrome());
        web.loadUrl("https://" + HOST + "/index.html");
        handleOpen(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); handleOpen(i); }
    void handleOpen(Intent i) { String o = i == null ? null : i.getStringExtra("open"); if (o == null) return; i.removeExtra("open");
        try { JSONObject t = new JSONObject(o), x = new JSONObject(); x.put("kind", t.optString("kind")); x.put("ref", t.optString("ref")); x.put("a", "open");
            JSONArray L = new JSONArray(Sched.sp(this).getString("acts", "[]")); L.put(x); Sched.sp(this).edit().putString("acts", L.toString()).apply(); emit("act", "{}"); } catch (Exception e) { } }
    @Override protected void onResume() { super.onResume(); emit("perm", "{}"); emit("act", "{}"); }
    @Override protected void onDestroy() { if (cur == this) cur = null; try { if (tts != null) tts.shutdown(); } catch (Throwable e) { } super.onDestroy(); }

    /** 原生 → 網頁的事件 */
    static void emit(String type, final String json) {
        final MainActivity a = cur; if (a == null || a.web == null) return;
        final String js = "apk".equals(type) ? "window.Upd&&Upd.onApk(" + JSONObject.quote(json) + ")" : "window.__nbEvt&&window.__nbEvt(" + JSONObject.quote(type) + "," + JSONObject.quote(json) + ")";
        a.runOnUiThread(new Runnable() { public void run() { try { a.web.evaluateJavascript(js, null); } catch (Throwable t) { } } });
    }
    void js(final String code) { runOnUiThread(new Runnable() { public void run() { try { web.evaluateJavascript(code, null); } catch (Throwable t) { } } }); }
    void setBarsLight(boolean light) { int f = 0; if (light) { f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR; if (Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; } getWindow().getDecorView().setSystemUiVisibility(f); }
    @Override public void onBackPressed() { web.evaluateJavascript("(window.__back&&window.__back())?1:0", new ValueCallback<String>() { @Override public void onReceiveValue(String v) { if (!"1".equals(v)) moveTaskToBack(true); } }); }
    static String mime(String p) { p = p.toLowerCase(); if (p.endsWith(".html")) return "text/html"; if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript"; if (p.endsWith(".css")) return "text/css"; if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json"; if (p.endsWith(".png")) return "image/png"; return "application/octet-stream"; }
    void openExternal(String url) { try { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception e) { Toast.makeText(this, "無法開啟連結", Toast.LENGTH_SHORT).show(); } }

    class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl(); if (!HOST.equals(u.getHost())) return null; String p = u.getPath(); if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
            try { InputStream in = getAssets().open(p.substring(1)); String m = mime(p); WebResourceResponse res = new WebResourceResponse(m, m.startsWith("text/") || m.contains("json") || m.contains("javascript") ? "utf-8" : null, in);
                java.util.HashMap<String, String> h = new java.util.HashMap<String, String>(); h.put("Access-Control-Allow-Origin", "*"); res.setResponseHeaders(h); return res; }
            catch (Exception e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new java.io.ByteArrayInputStream(new byte[0])); }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { Uri u = r.getUrl(); if (HOST.equals(u.getHost())) return false; openExternal(u.toString()); return true; }
    }
    class Chrome extends WebChromeClient {
        /* 地圖「我的位置」：網頁要定位時，向使用者要定位權限 */
        @Override public void onGeolocationPermissionsShowPrompt(String origin, android.webkit.GeolocationPermissions.Callback cb) {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
            geoCb = cb; geoOrigin = origin; requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (fileCb != null) fileCb.onReceiveValue(null); fileCb = cb;
            String type = "*/*"; String[] acc = p.getAcceptTypes(); ArrayList<String> mimes = new ArrayList<String>();
            if (acc != null) for (String a : acc) if (a != null) for (String x : a.split(",")) { x = x.trim(); if (x.contains("/")) mimes.add(x); }
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT); pick.addCategory(Intent.CATEGORY_OPENABLE);
            if (mimes.size() == 1) type = mimes.get(0); pick.setType(type); if (mimes.size() > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
            if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(Intent.createChooser(pick, "選擇檔案"), REQ_FILE); } catch (Exception e) { fileCb = null; cb.onReceiveValue(null); }
            return true;
        }
    }
    @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == REQ_GEO && geoCb != null) { boolean ok = false; for (int r : res) if (r == PackageManager.PERMISSION_GRANTED) ok = true; geoCb.invoke(geoOrigin, ok, false); geoCb = null; }
        emit("perm", "{}"); }
    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_RING) { String id = ringId; ringId = null; Uri u = res == RESULT_OK && data != null ? (Uri) data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI) : null;
            String name = ""; try { if (u != null) name = RingtoneManager.getRingtone(this, u).getTitle(this); } catch (Throwable e) { }
            js("window.__ring&&window.__ring(" + JSONObject.quote(id == null ? "" : id) + "," + (u == null ? "null" : JSONObject.quote(u.toString())) + "," + JSONObject.quote(name) + ")"); return; }
        if (req != REQ_FILE) { super.onActivityResult(req, res, data); return; }
        ValueCallback<Uri[]> cb = fileCb; fileCb = null; if (cb == null) return; ArrayList<Uri> out = new ArrayList<Uri>();
        if (res == RESULT_OK && data != null) { if (data.getClipData() != null) { ClipData cd = data.getClipData(); for (int i = 0; i < cd.getItemCount(); i++) if (cd.getItemAt(i).getUri() != null) out.add(cd.getItemAt(i).getUri()); } else if (data.getData() != null) out.add(data.getData()); }
        cb.onReceiveValue(out.isEmpty() ? null : out.toArray(new Uri[0]));
    }
    void ttsInit(final Runnable then) {
        if (tts != null && ttsReady) { then.run(); return; }
        tts = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() { public void onInit(int st) { ttsReady = st == TextToSpeech.SUCCESS; if (ttsReady) { try { tts.setLanguage(Locale.TAIWAN); } catch (Throwable e) { } } then.run(); } });
    }

    class Bridge {
        /* ---------- 震動 ---------- */
        @JavascriptInterface public void vibrate(int ms) { vibrate2(ms, 0); }
        @JavascriptInterface public void vibrate2(int ms, int amp) { try { Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v == null) return; ms = Math.max(1, Math.min(600, ms)); amp = Math.max(1, Math.min(255, amp));
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, v.hasAmplitudeControl() ? amp : VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms); } catch (Exception e) { } }
        /* ---------- 排程 ---------- */
        @JavascriptInterface public String schedSet(String json) { Sched.set(MainActivity.this, json); return "ok"; }
        @JavascriptInterface public String schedInfo() { try { JSONObject o = new JSONObject(); o.put("count", Sched.sp(MainActivity.this).getInt("count", 0)); o.put("next", Sched.sp(MainActivity.this).getLong("next", 0)); return o.toString(); } catch (Exception e) { return "{}"; } }
        @JavascriptInterface public void testAlarm(String json) { try { JSONObject t = new JSONObject(json); long now = System.currentTimeMillis(); t.put("id", "test_" + now); if (t.optLong("at") < now + 1000 || t.optLong("at") > now + 600000) t.put("at", now + 3000); Sched.addLocal(MainActivity.this, t); } catch (Exception e) { } }
        /** 原生連線（不受瀏覽器 CORS 限制）；完成後呼叫 window.__nbHttp(id, status, text)，status=0 代表連線失敗 */
        @JavascriptInterface public void http(final String id, final String method, final String url, final String headersJson, final String body, final int timeoutMs) {
            new Thread(new Runnable() { public void run() {
                int status = 0; String text = ""; java.net.HttpURLConnection c = null;
                try { if (!url.startsWith("https://")) throw new Exception("https only");
                    c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(Math.max(10000, timeoutMs)); c.setRequestMethod(method);
                    c.setRequestProperty("User-Agent", "ShiftPlan/" + version() + " (Android)");
                    JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson); java.util.Iterator<String> it = h.keys(); while (it.hasNext()) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
                    if (body != null && !body.isEmpty() && !"GET".equals(method)) { c.setDoOutput(true); java.io.OutputStream o = c.getOutputStream(); o.write(body.getBytes("UTF-8")); o.close(); }
                    status = c.getResponseCode(); InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(); if (in != null) { byte[] buf = new byte[16384]; int n; while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); in.close(); } text = bo.toString("UTF-8");
                } catch (Exception e) { status = 0; text = String.valueOf(e.getMessage()); } finally { if (c != null) c.disconnect(); }
                js("window.__nbHttp&&window.__nbHttp(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(text) + ")");
            } }).start(); }
        @JavascriptInterface public String notifCheck() { return Sched.check(MainActivity.this); }
        @JavascriptInterface public void openChannel(String id) { try { Intent i = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID, id); startActivity(i); } catch (Throwable e) { try { startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())); } catch (Throwable t) { } } }
        @JavascriptInterface public String actTake() { String s = Sched.sp(MainActivity.this).getString("acts", "[]"); Sched.sp(MainActivity.this).edit().putString("acts", "[]").apply(); return s; }
        /* ---------- 睡眠模式（勿擾） ---------- */
        @JavascriptInterface public boolean dndState() { return Dnd.isOn(MainActivity.this) && Sched.sp(MainActivity.this).getBoolean("sleepOwned", false); }
        @JavascriptInterface public String sleepInfo() { try { JSONObject o = new JSONObject(); o.put("sdk", Build.VERSION.SDK_INT); o.put("target", getApplicationInfo().targetSdkVersion); o.put("zen", Dnd.grayNative()); o.put("last", Sched.sp(MainActivity.this).getString("sleepWay", "")); o.put("brand", Build.MANUFACTURER); o.put("secure", Dnd.canSecure(MainActivity.this)); o.put("err", Sched.sp(MainActivity.this).getString("sleepErr", "")); o.put("pkg", getPackageName()); return o.toString(); } catch (Exception e) { return "{}"; } }
        /** 打開手機內建的就寢模式（數位健康）；找不到就開系統設定 */
        @JavascriptInterface public void openBedtime() { runOnUiThread(new Runnable() { public void run() {
            String wb = "com.google.android.apps.wellbeing"; PackageManager pm = getPackageManager();
            Intent[] L = { new Intent().setComponent(new android.content.ComponentName(wb, wb + ".bedtime.ui.BedtimeActivity")), new Intent().setComponent(new android.content.ComponentName(wb, wb + ".settings.TopLevelSettingsActivity")), pm.getLaunchIntentForPackage(wb), new Intent("android.settings.DIGITAL_WELLBEING_SETTINGS"), new Intent(Settings.ACTION_SETTINGS) };
            for (Intent i : L) { if (i == null) continue; try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); if (i.resolveActivity(pm) == null && i.getComponent() == null) continue; startActivity(i); return; } catch (Throwable e) { } } } }); }
        @JavascriptInterface public void sleepCfg(String json) { Sched.sp(MainActivity.this).edit().putString("sleepCfg", json).apply(); }
        /* 換桌面上的名稱＋圖示：啟用對應的 activity-alias（L名稱_圖示），停用其他的 */
        @JavascriptInterface public void setLauncher(final int n, final int ic) { runOnUiThread(new Runnable() { public void run() { try {
            PackageManager pm = getPackageManager(); String want = getPackageName() + ".L" + n + "_" + ic;
            pm.setComponentEnabledSetting(new android.content.ComponentName(getPackageName(), want), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
            for (int a = 0; a < 5; a++) for (int b = 0; b < 5; b++) { String nm = getPackageName() + ".L" + a + "_" + b; if (nm.equals(want)) continue;
                pm.setComponentEnabledSetting(new android.content.ComponentName(getPackageName(), nm), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP); }
        } catch (Throwable t) { Toast.makeText(MainActivity.this, "無法更換桌面圖示", Toast.LENGTH_SHORT).show(); } } }); }
        /* 把檔案（圖片、PDF）連同文字分享給指定 App（例如 Claude）；沒裝就跳出分享選單 */
        @JavascriptInterface public String shareFiles(final String b64Json, final String text, final String pkg) {
            try { JSONArray a = new JSONArray(b64Json); File d = ShareFiles.dir(MainActivity.this); File[] old = d.listFiles(); if (old != null) for (File f : old) f.delete();
                final ArrayList<Uri> us = new ArrayList<Uri>(); String mt = null;
                for (int k = 0; k < a.length(); k++) { JSONObject o = a.getJSONObject(k); String m = o.optString("mime", "image/jpeg"); String ext = m.contains("pdf") ? ".pdf" : m.contains("png") ? ".png" : ".jpg";
                    File f = new File(d, "shift_" + System.currentTimeMillis() + "_" + k + ext); FileOutputStream os = new FileOutputStream(f); os.write(Base64.decode(o.getString("b64"), Base64.DEFAULT)); os.close(); us.add(ShareFiles.uri(MainActivity.this, f));
                    mt = mt == null ? m : (mt.equals(m) ? mt : (mt.startsWith("image/") && m.startsWith("image/") ? "image/*" : "*/*")); }
                final String type = mt == null ? "*/*" : mt; final String[] res = {"chooser"}; final java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
                runOnUiThread(new Runnable() { public void run() {
                    Intent i = new Intent(us.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND); i.setType(type);
                    if (us.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, us); else if (us.size() == 1) i.putExtra(Intent.EXTRA_STREAM, us.get(0));
                    if (text != null && !text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (us.size() > 0) { ClipData cd = ClipData.newRawUri("file", us.get(0)); for (int k = 1; k < us.size(); k++) cd.addItem(new ClipData.Item(us.get(k))); i.setClipData(cd); }
                    boolean ok = false; if (pkg != null && !pkg.isEmpty()) { try { Intent j = new Intent(i); j.setPackage(pkg); startActivity(j); ok = true; res[0] = "app"; } catch (Throwable t) { } }
                    if (!ok) { try { startActivity(Intent.createChooser(i, "傳到哪個 App？")); } catch (Throwable t) { res[0] = "fail"; } }
                    done.countDown(); } });
                done.await(3, java.util.concurrent.TimeUnit.SECONDS); return res[0];
            } catch (Throwable t) { return "fail"; } }
        @JavascriptInterface public boolean dndSet(boolean on) { return on ? Dnd.on(MainActivity.this) : Dnd.off(MainActivity.this); }
        /* ---------- 權限 ---------- */
        @JavascriptInterface public String permState() {
            try { Context c = MainActivity.this; NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE); JSONObject o = new JSONObject();
                o.put("notif", nm.areNotificationsEnabled()); o.put("exact", Sched.canExact(c)); o.put("full", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
                o.put("dnd", nm.isNotificationPolicyAccessGranted()); o.put("cal", checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED); o.put("calw", checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED);
                o.put("battery", ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName())); o.put("overlay", Settings.canDrawOverlays(c)); o.put("write", Settings.System.canWrite(c)); o.put("grayNative", Dnd.grayNative()); o.put("graySecure", Dnd.canSecure(c)); return o.toString(); } catch (Exception e) { return "{}"; } }
        @JavascriptInterface public void permAsk(final String k) { runOnUiThread(new Runnable() { public void run() { try {
            Uri pkg = Uri.parse("package:" + getPackageName()); Intent i = null;
            if ("notif".equals(k)) { if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF); return; } i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()); }
            else if ("exact".equals(k)) i = Build.VERSION.SDK_INT >= 31 ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg) : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
            else if ("full".equals(k)) i = Build.VERSION.SDK_INT >= 34 ? new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", pkg) : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            else if ("dnd".equals(k)) i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            else if ("cal".equals(k)) { if (checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED || checkSelfPermission(Manifest.permission.WRITE_CALENDAR) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR}, REQ_CAL); return; } i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg); }
            else if ("battery".equals(k)) i = ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()) ? new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS) : new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg);
            else if ("overlay".equals(k)) i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg);
            else if ("write".equals(k)) i = new Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, pkg);
            else i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
            startActivity(i); } catch (Throwable e) { try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Throwable t) { } } } }); }
        /* ---------- 手機日曆（含同步到手機的 Google 日曆） ---------- */
        @JavascriptInterface public String calList() {
            JSONArray a = new JSONArray(); if (checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) return "[]";
            try { Cursor c = getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, new String[]{CalendarContract.Calendars._ID, CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CalendarContract.Calendars.ACCOUNT_NAME, CalendarContract.Calendars.CALENDAR_COLOR, CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, CalendarContract.Calendars.ACCOUNT_TYPE, CalendarContract.Calendars.IS_PRIMARY}, null, null, null);
                if (c != null) { while (c.moveToNext()) { JSONObject o = new JSONObject(); o.put("id", c.getLong(0)); o.put("name", c.getString(1)); o.put("acc", c.getString(2)); o.put("color", String.format("#%06X", 0xFFFFFF & c.getInt(3))); o.put("w", c.getInt(4) >= CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR); o.put("type", c.getString(5)); try { o.put("primary", c.getInt(6) == 1); } catch (Throwable t) { } a.put(o); } c.close(); } } catch (Exception e) { }
            return a.toString(); }
        /** 把計劃寫進手機日曆（選 Google 帳號的日曆，就會由 Google 同步到雲端）。先刪掉這個計劃之前寫過的，再重寫一次；回傳新的事件 id 陣列 */
        @JavascriptInterface public String calWrite(String json) {
            JSONArray out = new JSONArray(); if (checkSelfPermission(Manifest.permission.WRITE_CALENDAR) != PackageManager.PERMISSION_GRANTED) return "{\"err\":\"perm\"}";
            try { JSONObject o = new JSONObject(json); JSONArray old = o.optJSONArray("del"); if (old != null) for (int i = 0; i < old.length(); i++) calDel1(old.optLong(i));
                long cal = o.optLong("cal"); JSONArray L = o.optJSONArray("items"); if (L != null) for (int i = 0; i < L.length(); i++) { JSONObject x = L.getJSONObject(i); android.content.ContentValues v = new android.content.ContentValues();
                    boolean all = x.optBoolean("allDay"); v.put(CalendarContract.Events.CALENDAR_ID, cal); v.put(CalendarContract.Events.TITLE, x.optString("title")); v.put(CalendarContract.Events.DESCRIPTION, x.optString("desc")); v.put(CalendarContract.Events.EVENT_LOCATION, x.optString("loc"));
                    v.put(CalendarContract.Events.DTSTART, x.optLong("begin")); v.put(CalendarContract.Events.ALL_DAY, all ? 1 : 0); v.put(CalendarContract.Events.EVENT_TIMEZONE, all ? "UTC" : java.util.TimeZone.getDefault().getID());
                    String rr = x.optString("rrule"); if (!rr.isEmpty()) { v.put(CalendarContract.Events.RRULE, rr); v.put(CalendarContract.Events.DURATION, x.optString("dur")); String ex = x.optString("exdate"); if (!ex.isEmpty()) v.put(CalendarContract.Events.EXDATE, ex); }
                    else v.put(CalendarContract.Events.DTEND, x.optLong("end"));
                    v.put(CalendarContract.Events.HAS_ALARM, 0);
                    Uri u = getContentResolver().insert(CalendarContract.Events.CONTENT_URI, v); if (u != null) out.put(Long.parseLong(u.getLastPathSegment())); }
                JSONObject r = new JSONObject(); r.put("ids", out); return r.toString();
            } catch (Exception e) { return "{\"err\":" + JSONObject.quote(String.valueOf(e.getMessage())) + ",\"ids\":" + out.toString() + "}"; } }
        @JavascriptInterface public void calDelete(String idsJson) { try { JSONArray a = new JSONArray(idsJson); for (int i = 0; i < a.length(); i++) calDel1(a.optLong(i)); } catch (Exception e) { } }
        void calDel1(long id) { if (id <= 0) return; try { getContentResolver().delete(android.content.ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id), null, null); } catch (Throwable t) { } }
        @JavascriptInterface public String calEvents(long from, long to, String ids) {
            JSONArray a = new JSONArray(); if (checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) return "[]";
            try { Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon(); android.content.ContentUris.appendId(b, from); android.content.ContentUris.appendId(b, to);
                String sel = null; if (ids != null && !ids.trim().isEmpty()) sel = CalendarContract.Instances.CALENDAR_ID + " IN (" + ids.replaceAll("[^0-9,]", "") + ")";
                Cursor c = getContentResolver().query(b.build(), new String[]{CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.EVENT_LOCATION, CalendarContract.Instances.CALENDAR_DISPLAY_NAME, CalendarContract.Instances.DISPLAY_COLOR, CalendarContract.Instances.DESCRIPTION}, sel, null, CalendarContract.Instances.BEGIN);
                if (c != null) { while (c.moveToNext() && a.length() < 1500) { JSONObject o = new JSONObject(); boolean all = c.getInt(4) == 1; long bg = c.getLong(2), en = c.getLong(3);
                    if (all) { java.util.TimeZone z = java.util.TimeZone.getDefault(); bg -= z.getOffset(bg); en -= z.getOffset(en); }
                    o.put("id", c.getLong(0)); o.put("title", c.getString(1)); o.put("begin", bg); o.put("end", en); o.put("allDay", all); o.put("loc", c.getString(5)); o.put("cal", c.getString(6)); o.put("color", String.format("#%06X", 0xFFFFFF & c.getInt(7))); o.put("desc", c.getString(8)); a.put(o); } c.close(); } } catch (Exception e) { }
            return a.toString(); }
        @JavascriptInterface public void calInsert(final String title, final long b, final long e, final boolean all, final String loc, final String desc) { runOnUiThread(new Runnable() { public void run() { try {
            Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI).putExtra(CalendarContract.Events.TITLE, title).putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, b).putExtra(CalendarContract.EXTRA_EVENT_END_TIME, e)
                .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, all).putExtra(CalendarContract.Events.EVENT_LOCATION, loc).putExtra(CalendarContract.Events.DESCRIPTION, desc); startActivity(i); } catch (Throwable t) { Toast.makeText(MainActivity.this, "找不到日曆 App", Toast.LENGTH_SHORT).show(); } } }); }
        /* ---------- 鈴聲 ---------- */
        @JavascriptInterface public void ringPick(final String id, final String curUri) { runOnUiThread(new Runnable() { public void run() { ringId = id; try {
            Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER).putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM | RingtoneManager.TYPE_RINGTONE | RingtoneManager.TYPE_NOTIFICATION)
                .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "選擇鈴聲").putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false).putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
            if (curUri != null && !curUri.isEmpty()) i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(curUri)); startActivityForResult(i, REQ_RING); } catch (Throwable t) { ringId = null; } } }); }
        @JavascriptInterface public boolean sndSave(String name, String b64) { try { if (name.contains("/") || name.contains("..")) return false; FileOutputStream o = new FileOutputStream(new File(sndDir(MainActivity.this), name)); o.write(Base64.decode(b64, Base64.DEFAULT)); o.close(); return true; } catch (Exception e) { return false; } }
        @JavascriptInterface public void sndDel(String name) { if (name.contains("/") || name.contains("..")) return; new File(sndDir(MainActivity.this), name).delete(); }
        @JavascriptInterface public void sndPlay(final String spec) { runOnUiThread(new Runnable() { public void run() { try { sndStop(); JSONObject o = new JSONObject(spec); String k = o.optString("k"), s = "sys".equals(k) ? o.optString("uri") : ("file".equals(k) || "tts".equals(k)) ? "file:" + o.optString("f") : "";
            prev = new MediaPlayer(); prev.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());   /* 試聽用「媒體音量」，不是鬧鐘音量 */ prev.setDataSource(MainActivity.this, AlarmService.resolve(MainActivity.this, s, RingtoneManager.TYPE_ALARM)); prev.prepare(); prev.start(); } catch (Throwable t) { } } }); }
        @JavascriptInterface public void sndStop() { try { if (prev != null) { prev.stop(); prev.release(); } } catch (Throwable t) { } prev = null; }
        /* ---------- 手機內建文字轉語音（離線），存成音檔當鈴聲 ---------- */
        @JavascriptInterface public String ttsVoices() {
            final JSONArray a = new JSONArray(); try { if (tts == null || !ttsReady) { ttsInit(new Runnable() { public void run() { } }); return "[]"; }
                for (Voice v : tts.getVoices()) { Locale l = v.getLocale(); if (l == null || !"zh".equals(l.getLanguage())) continue; JSONObject o = new JSONObject(); o.put("name", v.getName()); o.put("label", l.getDisplayName(Locale.TAIWAN) + (v.isNetworkConnectionRequired() ? "（需網路）" : "") + " " + v.getName().replaceAll(".*#|-local|-network", "")); a.put(o); } } catch (Throwable e) { }
            return a.toString(); }
        @JavascriptInterface public void ttsMake(final String id, final String text, final String voice, final float pitch, final float rate) { runOnUiThread(new Runnable() { public void run() { ttsInit(new Runnable() { public void run() {
            final String fn = "t" + System.currentTimeMillis() + ".wav"; final File f = new File(sndDir(MainActivity.this), fn);
            if (!ttsReady) { js("window.__tts&&window.__tts(" + JSONObject.quote(id) + ",false,null," + JSONObject.quote("手機沒有可用的文字轉語音引擎，請到系統設定安裝（例如 Google 語音服務）") + ")"); return; }
            try { if (voice != null && !voice.isEmpty()) for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) tts.setVoice(v); } catch (Throwable e) { }
            tts.setPitch(pitch); tts.setSpeechRate(rate);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String u) { }
                @Override public void onDone(String u) { if (!u.equals(id)) return; js("window.__tts&&window.__tts(" + JSONObject.quote(id) + ",true," + JSONObject.quote(fn) + ")"); }
                @Override public void onError(String u) { if (!u.equals(id)) return; js("window.__tts&&window.__tts(" + JSONObject.quote(id) + ",false,null," + JSONObject.quote("語音產生失敗") + ")"); }
            });
            tts.synthesizeToFile(text, new Bundle(), f, id);
        } }); } }); }
        /* ---------- 一般 ---------- */
        @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
        @JavascriptInterface public void openUrl(final String url) { runOnUiThread(new Runnable() { public void run() { openExternal(url); } }); }
        @JavascriptInterface public boolean canInstall() { return getPackageManager().canRequestPackageInstalls(); }
        @JavascriptInterface public void askInstall() { runOnUiThread(new Runnable() { public void run() { try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Throwable t) { } } }); }
        @JavascriptInterface public void installApk(String url) { Updater.start(MainActivity.this, url); }
        @JavascriptInterface public void share(final String text) { runOnUiThread(new Runnable() { public void run() { try { Intent i = new Intent(Intent.ACTION_SEND); i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text); startActivity(Intent.createChooser(i, "分享")); } catch (Throwable t) { } } }); }
        @JavascriptInterface public boolean shareImg(final String b64, final String name, final String text, final boolean share) {
            try { byte[] data = Base64.decode(b64, Base64.DEFAULT); Uri uri;
                if (Build.VERSION.SDK_INT >= 29) { ContentValues cv = new ContentValues(); cv.put(MediaStore.Images.Media.DISPLAY_NAME, name); cv.put(MediaStore.Images.Media.MIME_TYPE, "image/png"); cv.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/" + getString(R.string.app_name));
                    uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv); if (uri == null) return false; OutputStream os = getContentResolver().openOutputStream(uri); os.write(data); os.close(); }
                else { File f = new File(ShareFiles.dir(MainActivity.this), name); FileOutputStream o = new FileOutputStream(f); o.write(data); o.close(); uri = ShareFiles.uri(MainActivity.this, f); }
                if (share) { final Uri fu = uri; runOnUiThread(new Runnable() { public void run() { try { Intent i = new Intent(Intent.ACTION_SEND); i.setType("image/png"); i.putExtra(Intent.EXTRA_STREAM, fu); if (text != null && !text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); startActivity(Intent.createChooser(i, "分享")); } catch (Throwable t) { } } }); }
                return true; } catch (Throwable t) { return false; } }
        @JavascriptInterface public void copy(String t) { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("text", t)); }
        @JavascriptInterface public String paste() { try { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); if (cm == null || !cm.hasPrimaryClip()) return ""; CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this); return t == null ? "" : t.toString(); } catch (Exception e) { return ""; } }
        @JavascriptInterface public void setBars(final String color, final boolean light) { runOnUiThread(new Runnable() { public void run() { try { int c = Color.parseColor(color); getWindow().setStatusBarColor(c); getWindow().setNavigationBarColor(c); web.setBackgroundColor(c); if (root != null) root.setBackgroundColor(c); setBarsLight(light); } catch (Exception e) { } } }); }
        @JavascriptInterface public synchronized boolean saveBegin(String name, String mime) {
            try { if (saveOut != null) { try { saveOut.close(); } catch (Exception e) { } saveOut = null; } saveName = name;
                if (Build.VERSION.SDK_INT >= 29) { ContentValues cv = new ContentValues(); cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name); cv.put(MediaStore.MediaColumns.MIME_TYPE, mime); cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS); cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    saveUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv); if (saveUri == null) return false; saveOut = getContentResolver().openOutputStream(saveUri); }
                else { File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS); if (dir == null) return false; dir.mkdirs(); File f = new File(dir, name); saveUri = null; saveName = f.getAbsolutePath(); saveOut = new FileOutputStream(f); }
                return saveOut != null; } catch (Exception e) { return false; } }
        @JavascriptInterface public synchronized boolean saveChunk(String b64) { try { if (saveOut == null) return false; saveOut.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; } }
        @JavascriptInterface public synchronized String saveEnd() { try { if (saveOut == null) return ""; saveOut.flush(); saveOut.close(); saveOut = null;
            if (saveUri != null && Build.VERSION.SDK_INT >= 29) { ContentValues cv = new ContentValues(); cv.put(MediaStore.MediaColumns.IS_PENDING, 0); getContentResolver().update(saveUri, cv, null, null); } return saveName; } catch (Exception e) { return ""; } }
    }
}
