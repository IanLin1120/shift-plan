package com.ian.shiftplan;

import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import org.json.JSONArray;
import org.json.JSONObject;

/** 控制中心的「鬧鐘群組」按鈕：第 n 個按鈕對應鬧鐘分類的第 n 個 */
public abstract class CatTileBase extends TileService {
    abstract int idx();
    JSONObject cat() { JSONArray a = Quick.cats(this); return idx() < a.length() ? a.optJSONObject(idx()) : null; }
    @Override public void onStartListening() { paint(); }
    void paint() { Tile t = getQsTile(); if (t == null) return; JSONObject o = cat();
        if (o == null) { t.setState(Tile.STATE_UNAVAILABLE); t.setLabel("鬧鐘群組 " + (idx() + 1)); }
        else { boolean on = o.optBoolean("on", true); t.setState(on ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE); t.setLabel(o.optString("icon") + " " + o.optString("name"));
            try { t.setSubtitle(on ? "鬧鐘開啟" : "鬧鐘關閉"); } catch (Throwable e) { } }
        t.updateTile(); }
    @Override public void onClick() { JSONObject o = cat(); if (o == null) return; Quick.toggle(this, o.optString("id")); paint(); }
}
