# 《讀地》專案維護指示

## 遊戲規則同步

- 修改任何初始值、成本、每季效果、建築聯動、維護費、事件、公式、機率、減傷、耐久度或勝敗條件時，必須同步更新 `遊戲數值與效果規格.md`。
- 規則變更時，同步遞增 `web/app.js` 開頭的 `RULES_VERSION` 與規格文件的「規則同步碼」，並更新文件日期與版本。
- 同步檢查建設卡、tooltip、任務視窗與地塊資訊中的玩家可見說明。
- 完成後執行 `node scripts/build-single.mjs` 重新產生根目錄的 `index-single.html`，並執行 `node --check web/app.js`。
- 執行 `node scripts/check-rules-sync.mjs`，確認規格、程式與單檔版一致。
- 若只修改視覺、動畫或排版，且完全不影響遊戲規則，無須遞增規則同步碼。

## 版本一致性

- `web` 版是模組化開發來源。
- `index-single.html` 是由 `web/index.html`、`web/styles.css`、`web/app.js` 內嵌產生的單一檔案版本。
- 兩個版本的遊戲功能與規則必須一致。
