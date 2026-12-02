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
        row.addView(z, lp); row.addView(a, lp); root.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(root);
        h.postDelayed(new Runnable() { public void run() { clock.setText(now()); h.postDelayed(this, 10000); } }, 10000);
    }
    void buzz() { Sched.vibrate(this, new long[]{0, 30}); }
    static String now() { return new SimpleDateFormat("HH:mm", Locale.TAIWAN).format(new Date()); }
    @Override public void onBackPressed() { /* 響鈴中不能用返回鍵關掉 */ if (remind) super.onBackPressed(); }
    @Override protected void onDestroy() { open.remove(this); h.removeCallbacksAndMessages(null); super.onDestroy(); }
}
