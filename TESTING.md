# 《讀地》測試說明

## 安裝

```bash
npm install
npx playwright install chromium
```

## 執行

```bash
npm run test:unit
npm run test:e2e
npm run test:all
```

- `test:unit`：執行規則與公式單元測試。
- `test:e2e`：啟動本機伺服器，以 Chromium 操作完整遊戲流程。
- `test:all`：依序執行語法、單元測試、單檔版重建、規則同步與 E2E 測試。

E2E 同時涵蓋三步式新手教學、跳過與重新開始、教學進度續玩，以及缺少教學欄位的舊存檔相容性。

Playwright 只在測試失敗時保留 `test-results/` 與 `playwright-report/`。測試網址必須包含 `?test=1` 才會建立 `window.ReadLandTestApi`；一般遊玩網址不會暴露狀態修改介面。
