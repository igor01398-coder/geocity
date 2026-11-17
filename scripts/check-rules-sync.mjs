import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");

const read = (relativePath) => fs.readFile(path.join(projectRoot, relativePath), "utf8");
const [app, gameRules, researchMetrics, rules, webHtml, single] = await Promise.all([
  read("web/app.js"),
  read("web/game-rules.js"),
  read("web/research-metrics.js"),
  read("遊戲數值與效果規格.md"),
  read("web/index.html"),
  read("index-single.html"),
]);

const failures = [];
const requireMatch = (condition, message) => {
  if (!condition) failures.push(message);
};

const codeVersion = app.match(/RULES_VERSION:\s*([^\n]+)/)?.[1]?.trim();
const dataVersion = gameRules.match(/rulesVersion:\s*"([^"]+)"/)?.[1]?.trim();
const documentVersion = rules.match(/規則同步碼：`([^`]+)`/)?.[1]?.trim();
const appBuild = app.match(/const APP_BUILD = "([^"]+)"/)?.[1]?.trim();
const documentBuild = rules.match(/文件版本：`([^`]+)`/)?.[1]?.trim();
requireMatch(Boolean(codeVersion), "web/app.js 缺少 RULES_VERSION。");
requireMatch(codeVersion === dataVersion, `程式與集中規則版本不一致：${codeVersion ?? "無"}／${dataVersion ?? "無"}。`);
requireMatch(Boolean(documentVersion), "規格文件缺少規則同步碼。");
requireMatch(codeVersion === documentVersion, `規則同步碼不一致：程式 ${codeVersion ?? "無"}，文件 ${documentVersion ?? "無"}。`);
requireMatch(appBuild === documentBuild, `介面版本不一致：程式 ${appBuild ?? "無"}，文件 ${documentBuild ?? "無"}。`);

const satisfactionTarget = gameRules.match(/finalSatisfactionTarget:\s*([0-9.]+)/)?.[1];
requireMatch(Boolean(satisfactionTarget), "集中規則缺少最終滿意度目標。");
requireMatch(rules.includes(`滿意度 \`≥ ${satisfactionTarget}\``), "規格文件的最終滿意度門檻與集中規則不一致。");
requireMatch(app.includes('RULE_MATH.evaluateEnding'), "終局判定未使用集中規則函式。");
requireMatch(
  gameRules.includes("environmentFailureThreshold: 10")
    && gameRules.includes("environmentFailureConsecutiveSeasons: 2")
    && app.includes("RULE_MATH.updateEnvironmentalCrisis")
    && rules.includes("生態值連續 `2` 季低於 `10`"),
  "生態值連續低值失敗條件未同步至集中規則、遊戲流程或規格文件。",
);
requireMatch(
  app.includes("RULE_MATH.chooseDisasterVariant")
    && app.includes("RULE_MATH.disasterImpactLimit")
    && gameRules.includes("label: \"深層地震\"")
    && gameRules.includes("label: \"強烈颱風\"")
    && rules.includes("地震深度與颱風強度"),
  "地震深度或颱風強度分級未同步到程式與規格文件。",
);
requireMatch(
  app.includes("RULE_MATH.disasterResponseRule")
    && app.includes("byVariant")
    && gameRules.includes("disasterVariants")
    && rules.includes("輕度颱風／災前部署")
    && rules.includes("深層／淺層地震次數"),
  "分級災害應變或災害分級統計未同步。",
);
requireMatch(app.includes('RULE_MATH.satisfactionBreakdown'), "每季結算缺少滿意度來源拆解。");
requireMatch(app.includes('report.eventImpact') && app.includes('事件影響：'), "每季結算缺少事件滿意度影響說明。");
requireMatch(
  webHtml.includes('id="turnReportPanel"')
    && webHtml.includes('<summary title="展開或收合上季結算">'),
  "上季結算面板缺少可展開／收合結構。",
);
requireMatch(
  webHtml.includes('data-report-tab="metrics"')
    && webHtml.includes('data-report-tab="satisfaction"')
    && app.includes("selectTurnReportTab"),
  "上季結算缺少數值變化／滿意度原因頁籤。",
);
requireMatch(
  webHtml.includes('id="maintenancePanel"')
    && webHtml.includes('title="展開或收合維護費明細"'),
  "維護費明細缺少可展開／收合結構。",
);
requireMatch(
  webHtml.includes('id="disasterHistoryPanel"')
    && webHtml.includes('data-disaster-info-tab="stats"')
    && webHtml.includes('data-disaster-info-tab="history"')
    && app.includes("selectDisasterInfoTab"),
  "災害資訊缺少統計／紀錄頁籤。",
);
requireMatch(
  app.includes("UI_PREFERENCES_KEY")
    && app.includes("restoreUiPreferences")
    && app.includes("saveUiPreferences"),
  "面板展開狀態或結算頁籤偏好未持久保存。",
);
requireMatch(
  app.includes("createReportMetric") && app.includes("report-metric-icon"),
  "結算數值變化缺少幾何圖示。",
);
requireMatch(
  webHtml.includes('id="turnReportNetChange"')
    && webHtml.includes('id="disasterCount"')
    && app.includes("renderTurnReportNetChange"),
  "收合標題缺少災害次數或結算淨變化摘要。",
);
requireMatch(
  webHtml.includes('id="expandAllPanels"')
    && webHtml.includes('id="collapseAllPanels"')
    && app.includes("setAllInformationPanels"),
  "資訊面板缺少全部展開／全部收合控制。",
);
requireMatch(
  app.includes('turn-report-metric ${amount > 0 ? "positive" : "negative"}')
    && rules.includes("正值使用綠色、負值使用紅色"),
  "結算正負數值的顏色狀態未同步。",
);
requireMatch(
  app.includes('get("test") === "1"')
    && app.includes("installTestApi")
    && app.includes('Object.defineProperty(window, "ReadLandTestApi"'),
  "瀏覽器 E2E 測試 API 缺少 test=1 限制或安裝入口。",
);
requireMatch(app.includes('RULE_MATH.mayoralAssessment'), "終局畫面缺少市政成績評語。");
requireMatch(
  gameRules.includes("fiscalMoneyRate: 0.08")
    && gameRules.includes("populationMoneyRate: 0.02")
    && rules.includes("財政 × 0.08 ＋ 人口 × 0.02"),
  "財政與人口的金幣收入係數未同步。",
);
requireMatch(
  gameRules.includes("responses: {")
    && webHtml.includes('id="seasonPhaseNav"')
    && webHtml.includes('id="eventResponseChoices"')
    && app.includes("lockSeasonDisaster")
    && app.includes("resolveLockedDisaster"),
  "季事件與自然災害四階段應對流程缺少集中規則、介面或災害鎖定。",
);
requireMatch(
  app.includes("function disasterOccursBeforeResponse")
    && app.includes("function playDisasterOccurrenceAnimation")
    && app.includes('locked.key === "earthquake" || locked.key === "rockfall" || locked.responseKey === "landslideLate"')
    && rules.includes("災害時序依是否具備可觀測前兆分流")
    && rules.includes("主要災害警戒與應變 → 發生動畫 → 次生災害警戒與應變"),
  "可預警與突發災害的動畫、應變順序未同步。",
);
requireMatch(
  gameRules.includes('secondaryFlood: { riskThreshold: 0.42')
    && gameRules.includes('rain: { seasonalChance: [0.26, 0.18, 0.18, 0.10]')
    && gameRules.includes('chain: {\n        unlockTurn: 2')
    && gameRules.includes('rainUnlockTurn: 2')
    && !gameRules.includes('warningUnlockTurn')
    && !app.includes('slopeWarning')
    && app.includes('definition.key !== "flood"')
    && app.includes('RULE_MATH.secondaryFloodChance')
    && app.includes('tile.coastRole !== "sea"')
    && rules.includes('豪雨本身不影響建築耐久、人口、滿意度或生態值'),
  "豪雨、後續洪水、土石流開放季或雨區顯示未同步。",
);
requireMatch(
  ["生態復育成功", "安全城市肯定", "停班撤離與設施加固", "跨區搜救與臨時安置"].every((name) => rules.includes(name)),
  "事件或災害應對方案未同步到規格文件。",
);
requireMatch(
  gameRules.includes("story: {")
    && gameRules.includes('title: "接手這座城市"')
    && app.includes("showOpeningStory")
    && webHtml.includes('id="storyOverlay"'),
  "新市長上任說明缺少集中規則、流程或故事卡介面。",
);
requireMatch(
  gameRules.includes("seasonMissions:")
    && gameRules.includes("actionTargets:")
    && gameRules.includes("seasonMissionKeys")
    && app.includes("generateSeasonMissions")
    && app.includes("recordSeasonMissionAction")
    && webHtml.includes('id="seasonMissionPanel"')
    && rules.includes("每季短期任務")
    && rules.includes("完成建造")
    && rules.includes("完成探勘")
    && rules.includes("完成修復"),
  "每季短期任務規則、流程、介面或規格未同步。",
);
requireMatch(
  app.includes("RULE_MATH.startupTreasuryGrant")
    && app.includes("RULE_MATH.lowTreasuryActionGrant")
    && rules.includes("第一年行動撥款")
    && rules.includes("低資金行動補助")
    && rules.includes("第 1～4 季每季 +1 金幣")
    && rules.includes("金幣 < 12，每季 +2 金幣"),
  "市政資金補助未同步到程式或規格文件。",
);
requireMatch(
  app.includes("disasterQuietSeasons")
    && gameRules.includes("quietSeasonChanceBonus: 0.12")
    && gameRules.includes("quietSeasonGuaranteeAfter: 3")
    && rules.includes("災害空窗補正"),
  "災害空窗補正未同步到程式或規格文件。",
);
requireMatch(
  !app.includes("RULE_MATH.isDisasterForecastable")
    && app.includes("recordMonitoringStationDisaster")
    && app.includes("RULE_MATH.regionalDisasterRisk")
    && app.includes("RULE_MATH.disasterImpactEligible")
    && app.includes("RULE_MATH.disasterSpreadDamageMultiplier")
    && gameRules.includes("monitoringStation: { recordRadius: 1")
    && rules.includes("區域災害紀錄站")
    && rules.includes("區域型災害")
    && rules.includes("距離每增加 `1` 格"),
  "地震預警、平原區域暴露或區域型災害範圍未同步。",
);
requireMatch(
  app.includes("RULE_MATH.constructionCost(baseCost)")
    && rules.includes("原始成本的 `85％`")
    && gameRules.includes("constructionCostMultiplier: 0.85"),
  "建築成本倍率未同步到程式或規格文件。",
);
requireMatch(
  app.includes("RULES.survey.medium.cost")
    && gameRules.includes("medium: { cost: 3 }")
    && gameRules.includes("large: { cost: 6 }")
    && gameRules.includes("full: { cost: 12, unlockTurn: 9 }")
    && rules.includes("`1／3／6／12`")
    && rules.includes("第 `9` 季起開放全面調查"),
  "地質調查費用未同步到程式或規格文件。",
);
requireMatch(app.includes('base.economicProsperity') && rules.includes('財政繁榮因子'), "財政繁榮的滿意度來源未同步到介面或規格文件。");
requireMatch((webHtml.match(/勝利目標：/g) ?? []).length === 1, "HUD 應只保留一個勝利目標刻度。");
requireMatch(webHtml.includes(`left: ${satisfactionTarget}%`) && webHtml.includes(`勝利目標：${satisfactionTarget}`), "HUD 的滿意度目標刻度與集中規則不一致。");

const maintenanceRule = gameRules.match(/maintenance:\s*\{\s*base:\s*([0-9.]+),\s*overlap:\s*([0-9.]+),\s*maximum:\s*([0-9.]+)\s*\}/);
const [, maintenanceBase, maintenanceOverlap, maintenanceMax] = maintenanceRule ?? [];
requireMatch(Boolean(maintenanceBase && maintenanceOverlap && maintenanceMax), "程式缺少防災維護費常數。");
requireMatch(
  rules.includes(`clamp(${maintenanceBase} + 鄰近同類設施數 × ${maintenanceOverlap}, ${maintenanceBase}, ${maintenanceMax})`),
  "規格文件的防災維護費公式與程式常數不一致。",
);
requireMatch(app.includes("Math.round(facilityMaintenanceTotal)"), "防災維護費未採城市合計後四捨五入。" );

["maintenanceTotal", "maintenanceWarning", "maintenancePreview", "maintenanceGroups", "maintenanceList"].forEach((id) => {
  requireMatch(webHtml.includes(`id="${id}"`), `web/index.html 缺少維護費介面 ${id}。`);
  requireMatch(single.includes(`id="${id}"`), `index-single.html 缺少維護費介面 ${id}。`);
});
requireMatch(app.includes("function facilityMaintenancePreview"), "程式缺少建造前維護費預覽。");
requireMatch(app.includes("maintenance-risk"), "程式缺少維護費不足警示狀態。");

function blockBetween(startPattern) {
  return app.match(new RegExp(`${startPattern} = \\[([\\s\\S]*?)\\n\\];`))?.[1] ?? "";
}

const eventNames = [...blockBetween("const seasonEvents").matchAll(/name:\s*"([^"]+)"/g)].map((match) => match[1]);
const synergyLabels = [...blockBetween("const adjacencySynergyRules").matchAll(/label:\s*"([^"]+)"/g)].map((match) => match[1]);
const buildingBlock = app.match(/const buildingMeta = \{([\s\S]*?)\n\};/)?.[1] ?? "";
const buildingLabels = [...buildingBlock.matchAll(/label:\s*"([^"]+)"/g)].map((match) => match[1]);

requireMatch(buildingLabels.length === 10, `程式建築數量應為 10，目前為 ${buildingLabels.length}。`);
requireMatch(synergyLabels.length === 9, `程式聯動數量應為 9，目前為 ${synergyLabels.length}。`);
requireMatch(eventNames.length === 28, `程式事件數量應為 28，目前為 ${eventNames.length}。`);
requireMatch(app.includes('isEnvironmentalProtestEligible') && rules.includes('環境抗議'), "環境抗議的條件或文件說明缺漏。");
requireMatch(
  app.includes('isCitizenReactionEligible')
    && ["居住壓力", "綠色城市好評", "安全城市肯定", "永續就業信心"].every((name) => rules.includes(name)),
  "條件式市民反應事件的判定或文件說明缺漏。",
);

[...buildingLabels, ...synergyLabels, ...eventNames].forEach((label) => {
  requireMatch(rules.includes(label), `規格文件缺少「${label}」。`);
});

const inlineScripts = [...single.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const inlineRules = inlineScripts.at(-3)?.[1]?.trim() ?? "";
const inlineResearchMetrics = inlineScripts.at(-2)?.[1]?.trim() ?? "";
const inlineApp = inlineScripts.at(-1)?.[1]?.trim() ?? "";
requireMatch(inlineRules === gameRules.trim(), "index-single.html 的內嵌規則不是最新 web/game-rules.js。請重新產生單檔版。");
requireMatch(inlineResearchMetrics === researchMetrics.trim(), "index-single.html 的內嵌研究資料模組不是最新 web/research-metrics.js。請重新產生單檔版。");
const expectedInlineApp = app.replaceAll("../", "").trim();
requireMatch(Boolean(inlineApp), "index-single.html 缺少內嵌主程式。");
requireMatch(inlineApp === expectedInlineApp, "index-single.html 的內嵌程式不是最新 web/app.js。請重新產生單檔版。");

if (failures.length) {
  console.error("規則同步檢查失敗：");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`規則同步檢查通過：${codeVersion}`);
console.log(`建築 ${buildingLabels.length} 種｜聯動 ${synergyLabels.length} 種｜事件 ${eventNames.length} 種｜單檔版一致`);
