# 日日排程（ShiftPlan）

依**班表**響的鬧鐘＋代辦事項＋工作／學習計劃＋進度追蹤。Android APK（WebView 外殼＋單檔網頁介面）＋網頁版，介面與「版本與更新」系統沿用 [日日帳本](https://github.com/IanLin1120/food-map)。

- 網頁版：https://ianlin1120.github.io/shift-plan/
- 下載頁（永遠是最新版 APK）：https://ianlin1120.github.io/shift-plan/download.html

## 五個分頁
1. **鬧鐘**：依「我的上班日／休假日／指定班別／每週／政府上班日／政府休假日／單次／指定多天」響；國定假日照常／不響／只在假日響；分類一鍵全開全關；小睡片刻；睡眠模式（手機勿擾，第一個鬧鐘或指定時間自動關閉）；鈴聲可選系統鈴聲、自己的音檔、手機內建語音（可調音調）、Gemini AI 語音。
2. **代辦**：日期、提醒時間、提醒方式複選（震動／震動＋通知／通知／全螢幕，自動擋掉衝突）、條列清單或文字、完成、延期、月曆看紀錄。
3. **計劃**：日、週、月、三個月、半年、整年；提醒、內容、會議室／地點、注意事項；讀取手機日曆（含 Google 日曆）。
4. **進度**：專案拆成每天的進度、每晚確認、落後／逾期警告、自動重排、燃盡圖、預估完成日、里程碑、專注計時、週報。
5. **快速開關**：通知列常駐通知、控制中心「鬧鐘群組 1～4」＋「睡眠模式」按鈕、桌面小工具。
6. **設定**：班表來源、政府行事曆更新、權限開關（含用到的 Android API）、AI 金鑰、備份、版本與更新、分享 App。

## 班表
- 預設使用**政府行事曆**（國定假日、補假、補班）。
- 政府行事曆內建 2026、2027，設定頁可線上更新（TaiwanCalendar 開放資料）。
- 匯入：Excel／CSV（點自己那一列）、PDF 行事曆（依格子顏色辨識）、分享給 Claude App 辨識、Gemini AI、貼上文字；也可自訂輪班循環、單天換班、換班刷。

## 發新版
1. 改 `VERSION`，寫 `RELEASE_NOTES.txt`，push 到 `main`。
2. 只改 `web/`：手機收到線上更新；改了 `app/`：把 `version.json` 的 `minApk` 調到新版號。
3. App 名稱與圖示可在 App 的「設定 → 外觀」切換（5 個名稱 × 5 個圖示，用 activity-alias）；圖示原稿在 `tools/icons/i1~i5.svg`，改完執行 `node tools/render_icon.js`。

## 一次性設定
1. Settings → Pages → Source: `main` / root。
2. Settings → Secrets and variables → Actions：`KEYSTORE_B64`、`KEYSTORE_PASSWORD`、`KEY_ALIAS`（shiftplan）、`KEY_PASSWORD`。

## 本機建置
`ANDROID_JAR=… KS=… KS_PASS=… KEY_ALIAS=shiftplan KEY_PASS=… tools/build_apk.sh`
