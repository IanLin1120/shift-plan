package com.ian.shiftplan;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

/** 鎖定畫面也會跳出的響鈴畫面（鬧鐘：小睡／關閉；代辦：完成／延後） */
public class AlarmActivity extends Activity {
    static final ArrayList<AlarmActivity> open = new ArrayList<AlarmActivity>();
    static void closeAll() { for (AlarmActivity a : new ArrayList<AlarmActivity>(open)) { try { a.finish(); } catch (Throwable e) { } } }
    JSONObject t; boolean remind; TextView clock; final Handler h = new Handler(Looper.getMainLooper());
    final float d() { return getResources().getDisplayMetrics().density; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); open.add(this);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE); if (km != null && !remind) { } }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor("#2a1f16")); getWindow().setNavigationBarColor(Color.parseColor("#1d1812"));
        try { t = new JSONObject(getIntent().getStringExtra("trig")); } catch (Exception e) { t = new JSONObject(); }
        remind = getIntent().getBooleanExtra("remind", false);
        build();
        /* 全螢幕提醒＋震動：畫面開著時每 4 秒再震一次（最多 30 秒），比較不會漏掉 */
        if (remind) { String ms = String.valueOf(t.optJSONArray("modes")); if (ms.contains("\"vib\"") || ms.contains("\"vibn\"")) { final long end = System.currentTimeMillis() + 30000;
            h.postDelayed(new Runnable() { public void run() { if (isFinishing() || System.currentTimeMillis() > end) return; Sched.vibrate(AlarmActivity.this, Sched.VIB_STRONG); h.postDelayed(this, 4000); } }, 4000); } }
    }
    TextView tv(String s, float sp, int col, boolean bold) { TextView v = new TextView(this); v.setText(s); v.setTextSize(sp); v.setTextColor(col); v.setGravity(Gravity.CENTER); if (bold) v.setTypeface(Typeface.DEFAULT_BOLD); return v; }
    Button btn(String s, boolean pri) { Button x = new Button(this); x.setText(s); x.setTextSize(19); x.setAllCaps(false); x.setTextColor(pri ? Color.WHITE : Color.parseColor("#fbf6ea")); x.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(10 * d()); g.setColor(pri ? Color.parseColor("#a2613a") : Color.parseColor("#33ffffff")); x.setBackground(g); x.setPadding(0, (int) (18 * d()), 0, (int) (18 * d())); return x; }
    void build() {
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setGravity(Gravity.CENTER_HORIZONTAL);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{Color.parseColor("#3b2b1d"), Color.parseColor("#1d1812")}); root.setBackground(bg);
        int p = (int) (24 * d()); root.setPadding(p, (int) (64 * d()), p, (int) (40 * d()));
        String cat = remind ? (("plan".equals(t.optString("kind")) ? "🗓️ 計劃" : "prog".equals(t.optString("kind")) ? "📈 進度" : "focus".equals(t.optString("kind")) ? "⏱ 專注" : "📝 代辦") + "提醒") : t.optString("icon", "⏰") + " " + t.optString("cat", "鬧鐘");
        root.addView(tv(cat, 17, Color.parseColor("#e0c79e"), false));
        clock = tv(now(), 76, Color.parseColor("#fbf6ea"), true); root.addView(clock);
        TextView title = tv(t.optString("title"), 24, Color.parseColor("#fbf6ea"), true); title.setPadding(0, (int) (6 * d()), 0, 0); root.addView(title);
        String body = t.optString("body"); if (!body.isEmpty()) { TextView bd = tv(body, 15, Color.parseColor("#cdbb97"), false); bd.setPadding(0, (int) (10 * d()), 0, 0); bd.setMaxLines(6); root.addView(bd); }
        View sp = new View(this); root.addView(sp, new LinearLayout.LayoutParams(1, 0, 1f));
        TextView em = tv(remind ? "🔔" : t.optString("icon", "⏰"), 88, Color.WHITE, false); root.addView(em);
        View sp2 = new View(this); root.addView(sp2, new LinearLayout.LayoutParams(1, 0, 1f));
        LinearLayout row = new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f); lp.setMargins((int) (6 * d()), 0, (int) (6 * d()), 0);
        Button a, z;
        if (remind) {
            boolean todo = "todo".equals(t.optString("kind"));
            z = btn(todo ? "⏩ 10 分後" : "稍後", false); a = btn(todo ? "✅ 完成" : "prog".equals(t.optString("kind")) ? "✔ 去確認" : "知道了", true);
            z.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { buzz(); AlarmService.stopChime(); if ("todo".equals(t.optString("kind"))) Sched.action(AlarmActivity.this, "snooze10", t); finish(); } });
            a.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { buzz(); AlarmService.stopChime(); String k = t.optString("kind");
                if ("todo".equals(k)) Sched.action(AlarmActivity.this, "done", t); else if ("prog".equals(k) || "focus".equals(k)) startActivity(new android.content.Intent(AlarmActivity.this, MainActivity.class).putExtra("open", t.toString()).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
                finish(); } });
        } else {
            z = btn("😴 小睡 " + t.optInt("snooze", 5) + " 分", false); a = btn("關閉", true);
            z.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { buzz(); AlarmService.cmd(AlarmActivity.this, AlarmService.A_SNOOZE); finish(); } });
            a.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { buzz(); AlarmService.cmd(AlarmActivity.this, AlarmService.A_STOP); finish(); } });
        }
        /* 關閉方式：btn 按鈕、swipe 向上滑動、power 電源鍵、all 三種都可以 */
        String dm = remind ? "btn" : t.optString("dismiss", "btn");
        boolean useBtn = remind || "btn".equals(dm) || "all".equals(dm) || dm.isEmpty(), useSwipe = !remind && ("swipe".equals(dm) || "all".equals(dm)), usePower = !remind && ("power".equals(dm) || "all".equals(dm));
        row.addView(z, lp); if (useBtn) row.addView(a, lp);   /* 只有小睡時就整排一顆，左右對稱 */
        root.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        if (useSwipe || usePower) {
            LinearLayout hint = new LinearLayout(this); hint.setOrientation(LinearLayout.VERTICAL); hint.setGravity(Gravity.CENTER_HORIZONTAL); hint.setPadding(0, (int) (20 * d()), 0, 0);
            if (useSwipe) { arrow = tv("︿", 30, Color.WHITE, true); hint.addView(arrow); hint.addView(tv("在畫面任何地方往上滑動＝關閉", 15, Color.parseColor("#e0c79e"), true));
                android.animation.ObjectAnimator an = android.animation.ObjectAnimator.ofFloat(arrow, "translationY", 0, -14 * d()); an.setDuration(800); an.setRepeatMode(android.animation.ValueAnimator.REVERSE); an.setRepeatCount(android.animation.ValueAnimator.INFINITE); an.start(); }
            if (usePower) { TextView pw = tv("按電源鍵＝關閉", 15, Color.parseColor("#e0c79e"), true); pw.setPadding(0, (int) (useSwipe ? 6 * d() : 0), 0, 0); hint.addView(pw); }
            root.addView(hint, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        }
        if (useSwipe) swipeAll(root);
        setContentView(root);
        h.postDelayed(new Runnable() { public void run() { clock.setText(now()); h.postDelayed(this, 10000); } }, 10000);
    }
    TextView arrow;
    /** 整個畫面都能往上滑：內容跟著手指往上走，超過畫面 18% 或快速往上甩就關閉（按鈕照常可以按） */
    void swipeAll(final LinearLayout root) {
        final android.view.VelocityTracker[] vt = {null};
        root.setOnTouchListener(new View.OnTouchListener() { float y0;
            @Override public boolean onTouch(View v, android.view.MotionEvent e) {
                int H = getResources().getDisplayMetrics().heightPixels, lim = (int) (H * .18f);
                switch (e.getActionMasked()) {
                    case android.view.MotionEvent.ACTION_DOWN: y0 = e.getRawY(); if (vt[0] != null) vt[0].recycle(); vt[0] = android.view.VelocityTracker.obtain(); vt[0].addMovement(e); return true;
                    case android.view.MotionEvent.ACTION_MOVE: { if (vt[0] != null) vt[0].addMovement(e); float dy = Math.min(0, e.getRawY() - y0);
                        for (int i = 0; i < root.getChildCount(); i++) root.getChildAt(i).setTranslationY(dy * .9f); root.setAlpha(Math.max(.35f, 1f + dy / (H * .5f))); return true; }
                    case android.view.MotionEvent.ACTION_UP: case android.view.MotionEvent.ACTION_CANCEL: {
                        float dy = e.getRawY() - y0, vy = 0; if (vt[0] != null) { vt[0].addMovement(e); vt[0].computeCurrentVelocity(1000); vy = vt[0].getYVelocity(); vt[0].recycle(); vt[0] = null; }
                        if (dy < -lim || (dy < -40 * d() && vy < -1800 * d() / 3)) { buzz(); AlarmService.cmd(AlarmActivity.this, AlarmService.A_STOP); finish(); }
                        else { for (int i = 0; i < root.getChildCount(); i++) root.getChildAt(i).animate().translationY(0).setDuration(200).start(); root.animate().alpha(1f).setDuration(200).start(); }
                        return true; }
                }
                return false; } });
    }
    void buzz() { Sched.vibrate(this, new long[]{0, 30}); }
    static String now() { return new SimpleDateFormat("HH:mm", Locale.TAIWAN).format(new Date()); }
    @Override public void onBackPressed() { /* 響鈴中不能用返回鍵關掉 */ if (remind) super.onBackPressed(); }
    @Override protected void onDestroy() { open.remove(this); h.removeCallbacksAndMessages(null); super.onDestroy(); }
}
