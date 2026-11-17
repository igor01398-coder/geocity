import { writeFile } from "node:fs/promises";
import { runStrategySimulation } from "./strategy-simulation-core.mjs";

const runs = Math.max(1, Number.parseInt(process.argv[2] ?? "5000", 10));
const outputPath = process.argv[3] ?? "策略模擬報告.md";
const simulation = runStrategySimulation({ runs });
const percent = (value) => `${(value * 100).toFixed(1)}％`;
const number = (value) => value.toFixed(1);
const mitigationBaseline = {
  beginner: { winRate: 0.236, disasters: 9.7, populationLoss: 86.8, collapsed: 3.5 },
  economic: { winRate: 0.115, disasters: 7.2, populationLoss: 96.5, collapsed: 1.4 },
  balanced: { winRate: 0.379, disasters: 10.0, populationLoss: 72.2, collapsed: 3.2 },
  resilience: { winRate: 0.290, disasters: 8.0, populationLoss: 49.7, collapsed: 2.6 },
};

const lines = [
  "# 《讀地》完整策略模擬報告",
  "",
  `> 產生時間：${simulation.generatedAt.slice(0, 10)}`,
  `> 規則版本：${simulation.rulesVersion}`,
  `> 每種策略：${simulation.runsPerStrategy.toLocaleString("en-US")} 局`,
  `> 基礎種子：${simulation.baseSeed}`,
  "",
  "## 模擬範圍",
  "",
  "每局依正式遊戲順序執行 20 季，包含 9 × 9 隨機地圖、初始建築、逐季調查／建造／修復、事件牌庫、建築聯動、維護費、城市轉換、四季災害、局部落石、坡地影響、豪雨／颱風後的洪水，以及第 2 季起大型豪雨、颱風與既有洪水可能接續的土石流、監測站區域災害紀錄、耐久與倒塌、即時失敗及滿意度終局判定。監測站不改變災害發生、傷害或應變時序。",
  "",
  "策略代理採固定規則選址，代表可重現的決策傾向，不等同真人最佳操作。模擬器目前與正式遊戲共用 `web/game-rules.js` 的公式與門檻；地圖、建築及災害流程則在無瀏覽器環境重現。",
  "人口依地塊保存；全市人口為各格總和。建築成長與事件人口變化分配至有效開發地塊，災害只從實際受災格扣除人口，不向未受災地塊補扣。",
  "",
  "## 策略代理",
  "",
  "| 策略 | 建造傾向 | 保留金幣 | 調查頻率 | 應對傾向 |",
  "|---|---|---:|---:|---|",
  "| 新手混合 | 住宅、商業、觀光、生態、公園與工業循環 | 10 | 每 3 季 | 資源保守 |",
  "| 經濟優先 | 商業、工業優先，搭配住宅與觀光 | 4 | 每 4 季 | 免費方案 |",
  "| 均衡治理 | 經濟、生態及三類防災設施交錯 | 9 | 每 2 季 | 積極方案 |",
  "| 防災生態 | 公園與觀光起步，再配置生態、滯洪、避難及監測 | 7 | 每 2 季 | 積極方案 |",
  "",
  "所有策略遇到耐久度 `55` 以下的建築時，會在保留金幣足夠的前提下優先修復；選址會使用已調查風險、地形與鄰近聯動評分。",
  "",
  "## P1-04 平衡調整",
  "",
  "- 終局滿意度門檻由 `75` 調為 `80`。",
  "- 安全直接權重由 `45％` 降為 `30％`，生態值直接權重由 `30％` 降為 `15％`；兩者仍會透過人口、災害、事件與即時失敗影響結果。",
  "- 金幣 `0～30` 的財政狀態加成由 `+8` 平滑增加至 `+20`；達 `30` 後維持完整加成，避免第一筆建設支出造成滿意度突降。",
  "- 財政繁榮改為財政超過 `40` 後每 `10` 點提供滿意 `+6`，最高 `+30`。",
  "- 商業區提供就業滿意 `+1／季`；工業區提供就業滿意 `+2／季`，並承受安全 `-1`、生態 `-2` 的代價。",
  "- 綠地公園滿意度加成由 `+5` 調為 `+3`，避難中心滿意度由 `+3` 調為 `+2`；兩者保留生態或安全核心價值，降低均衡策略過度穩定的終局優勢。",
  "- 住宅區滿意度調整為 `+1／季`，代表穩定居住供給帶來的生活回饋。",
  "- 住宅區人口調整為 `+2／季`；升級後依 `1.0／1.3／1.6` 倍率成長。",
  "- 城市服務上限由 `15` 提高為 `20`，人口換算分母由 `81 × 8` 改為 `81 × 6`。",
  "",
  "## 前期行動與低資金行動補助",
  "",
  "- 第 `1～4` 季每季提供 `1` 金幣行動撥款。",
  "- 第 `5～20` 季在維護費、事件支付及稅收轉換完成後，若金幣低於 `12`，提供 `2` 金幣行動補助。",
  "- 兩種補助皆不受景氣收入倍率影響，金幣仍限制於 `0～100`。",
  "- 初始金幣與維護費維持不變。",
  "",
  "## 建築成本調整",
  "",
  "- 所有建築的原始成本統一乘以 `0.85` 並四捨五入，事件成本修正於折算後套用。",
  "- 折算後成本：住宅 `3`、商業 `5`、工業 `7`、觀光 `6`、生態 `3`、避難中心 `7`、擋土牆 `5`、滯洪池 `6`、監測站 `4`、綠地公園 `4`。",
  "",
  "## 地質調查費用調整",
  "",
  "- 小、中、大、全面調查費用調整為 `1／3／6／12` 金幣，擴大探勘範圍時成本明顯提高。",
  "- 全面調查卡前 `8` 季保持可見但不可使用，第 `9` 季起開放。",
  "- 策略代理使用小範圍調查，仍由集中規則讀取每次 `1` 金幣。",
  "",
  "## 金幣與地質災害調整",
  "",
  "- 財政不再由人口或服務成本改變，只由建築、聯動、事件與政策累積。",
  "- 金幣收入由財政 `×0.08` 與人口 `×0.02` 分別貢獻，再共同套用收入倍率、城市支撐與金幣成長倍率。",
  "- 城市服務成本只扣除金幣，高人口仍會提高市政支出。",
  "- 地震門檻／係數改為 `0.45／0.25`；土石流門檻／係數改為 `0.25／0.50`。",
  "- 落石使用既有土石流潛勢，門檻／係數為 `0.35／0.30`；只會在丘陵或山地形成一格小型災害，不受季節與坡地不穩定度加成。",
  "- 豪雨為四季皆可能出現的主要天氣事件；洪水只在豪雨或颱風後，於淹水風險高於 `0.42` 的開發區形成次生災害。",
  "- 城市單季災害率上限為 `0.78`；連續 `1／2` 季無災害時，下季額外增加 `12／24` 個百分點，連續 `3` 季後下一季保證一場小型災害。",
  "- 土石流在春、夏、秋分別套用 `1.6／1.4／1.4` 季節倍率；小型災害建築傷害倍率降為 `0.50`，人口／滿意損失率降為 `0.15／0.04`。",
  "- 一般災害規模依中心風險加權；大型約 `5～12％`、中型約 `28～35％`，其餘為小型。",
  "- 平原具有區域地震與颱風暴露；中大型地震及颱風可影響多格，中心外建築傷害每格衰減 `18％`，最低保留 `45％`。",
  "- 地震分為深層／淺層，颱風分為輕度／中度／強烈；分級會調整傷害、影響半徑與最多受災地塊，空窗保底固定採深層地震或輕度颱風。",
  "- 分級同步調整積極應變：深層／淺層地震成本為 `2／4`，輕度／中度／強烈颱風成本為 `2／3／4`；高強度方案提供更高損失減免。",
  "- 正式遊戲與策略模擬器皆透過集中規則合併災害類型與分級應變倍率；應變卡以耐久、人口、滿意度級距及倒塌風險呈現兩方案差異，不顯示減傷百分比。",
  "- 生態復育、空氣污染、熱浪與河川污染會同步改變指定建築的當季產出。",
  "- 外來種入侵只在城市至少有 `1` 座有效生態保護區時進入事件池；原應對使其效果為 `×0.5`，移除計畫改善為 `×0.7`。",
  "- 永續城市補助、防災評鑑與都市更新只在門檻成立且有可套用目標時進入事件池，避免無效果事件占用當季事件。",
  "- 都市更新只重建耐久 `1～99` 的住宅，恢復至 `100` 後立即消耗當季免費重建效果。",
  "- 永續城市補助與防災評鑑在對應獎勵數值已達 `100` 時不進入事件池，避免無效獎勵事件。",
  "- 實際受災建築依類型追加城市機能損失；每棟只計一次，不因規模或倒塌倍增。",
  "- 每棟首次因同一場災害倒塌時，額外造成滿意度 `-2`，單場最多 `-6`；主要與次生災害分別計算。",
  "- 未清理廢墟從後續季節起影響鄰近 `8` 格的有效建築，每棟造成滿意度 `-0.5／季`；重疊廢墟不重複計算同棟建築，全市每季最多 `-3`。策略在結算前完成清理即可解除該季影響。",
  "- 倒塌地塊倖存人口依接收地塊耐久平方加權搬遷；住宅、商業、工業、觀光的基礎承載量為 `40／24／20／20`，超載人口每 `10` 人使滿意度 `-1`，每季最多 `-3`。",
  "- 季事件與自然災害加入免費、積極及資源保守三種應對傾向；積極方案優先支付金幣，不足時改扣指定城市數值。",
  "- 豪雨與颱風自遊戲初期就會累積坡地不穩定度；第 2 季起，大型豪雨、強烈或大型颱風與既有大型洪水可能接續土石流。坡地不穩定度只作為自然災害條件，不生成獨立任務或額外減傷。",
  "",
  "## 防災設施純減傷",
  "",
  "- 防災設施不改變土地原始風險、災害類型、中心、規模或是否發生；災害率只由自然條件、空窗補正與重大警戒決定。",
  "- 擋土牆提供土石流 `65％`、落石 `45％` 建築傷害減免，滯洪池提供洪水建築傷害 `75％` 減免，綠地公園提供洪水建築傷害 `20％` 減免。",
  "- 監測站不提供鄰近減傷或災前預警，只記錄建造後發生於本站及鄰近 `8` 格的災害；既有安全、滿意與工安監測聯動保留。",
  "",
  "## 結果",
  "",
  "| 策略 | 達標率 | 平均滿意 | 平均終局人口 | 第 12 季前人口封頂 | 滿意 P10／P50／P90 | 即時失敗 | 平均回合 | 平均建造 | 平均事件 | 平均災害 | 最終金幣 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${percent(result.winRate)} | ${number(result.averageSatisfaction)} | ${number(result.averageFinalPopulation)} | ${percent(result.earlyPopulationCapRate)} | ${result.satisfactionP10}／${result.satisfactionP50}／${result.satisfactionP90} | ${percent(result.immediateFailureRate)} | ${number(result.averageTurns)} | ${number(result.averageBuilds)} | ${number(result.averageEvents)} | ${number(result.averageDisasters)} | ${number(result.averageFinalMoney)} |`),
  "",
  "## 災害頻率",
  "",
  "| 策略 | 地震 | 土石流 | 落石 | 地質災害合計 | 豪雨 | 洪水 | 颱風 | 有損災害 | 全部災害 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const byType = result.averageDisasterByType;
    return `| ${result.label} | ${number(byType.earthquake)} | ${number(byType.landslide)} | ${number(byType.rockfall)} | ${number(byType.earthquake + byType.landslide + byType.rockfall)} | ${number(byType.rain)} | ${number(byType.flood)} | ${number(byType.typhoon)} | ${number(result.averageDisasters - byType.rain)} | ${number(result.averageDisasters)} |`;
  }),
  "",
  "## 連鎖災害",
  "",
  "| 策略 | 平均連鎖災害 |",
  "|---|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averageChainDisasters)} |`),
  "",
  "## 四季實際災害率",
  "",
  "以下為四種策略在實際逐季流程中的平均事件場次，已包含空窗補正、保底、區域災害、連鎖災害及提前結束局勢；連鎖季可能有兩場，因此「任一災害」不等於至少一場的機率。防災設施與監測站不改變此處的發生率。",
  "",
  "| 季節 | 地震 | 土石流 | 落石 | 豪雨 | 洪水 | 颱風 | 任一災害 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|",
  ...["spring", "summer", "autumn", "winter"].map((season, index) => {
    const average = (key) => simulation.results.reduce((sum, result) => sum + result.seasonalDisasterRates[season][key], 0) / simulation.results.length;
    return `| ${["春", "夏", "秋", "冬"][index]} | ${percent(average("earthquake"))} | ${percent(average("landslide"))} | ${percent(average("rockfall"))} | ${percent(average("rain"))} | ${percent(average("flood"))} | ${percent(average("typhoon"))} | ${percent(average("any"))} |`;
  }),
  "",
  "## 空窗與災害規模",
  "",
  "| 策略 | 保底災害／局 | 最長空窗平均 | 小型 | 中型 | 大型 |",
  "|---|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const scales = result.averageDisasterByScale;
    return `| ${result.label} | ${number(result.averageForcedDisasters)} | ${number(result.averageMaximumQuietSeasons)} | ${number(scales.small)} | ${number(scales.medium)} | ${number(scales.large)} |`;
  }),
  "",
  "## 地震深度與颱風強度",
  "",
  "| 策略 | 深層地震 | 淺層地震 | 輕度颱風 | 中度颱風 | 強烈颱風 |",
  "|---|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const variants = result.averageDisasterByVariant;
    return `| ${result.label} | ${number(variants.deep)} | ${number(variants.shallow)} | ${number(variants.light)} | ${number(variants.moderate)} | ${number(variants.severe)} |`;
  }),
  "",
  "## 應對方案使用",
  "",
  "| 策略 | 積極事件應對／局 | 積極災害應變／局 | 城市數值替代支付／局 |",
  "|---|---:|---:|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averageActiveEventResponses)} | ${number(result.averageActiveDisasterResponses)} | ${number(result.averageFallbackPayments)} |`),
  "",
  "## 監測資料分析事件",
  "",
  "監測站在建造後可記錄豪雨觀測；觀測本身也可讓監測資料分析進入事件候選池。下表為實際抽到該事件的平均次數。",
  "",
  "| 策略 | 平均次數／局 |",
  "|---|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averageMonitoringAnalysisEvents)} |`),
  "",
  "## 受災建築機能影響",
  "",
  "負值表示每局因受災建築類型而追加的城市數值損失。",
  "",
  "| 策略 | 財政 | 人口 | 生態 | 滿意 |",
  "|---|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const impact = result.averageDisasterBuildingImpact;
    return `| ${result.label} | ${number(impact.fiscal)} | ${number(impact.population)} | ${number(impact.environment)} | ${number(impact.satisfaction)} |`;
  }),
  "",
  "## 資源與災損",
  "",
  "| 策略 | 平均調查 | 平均修復 | 累計維護費／局 | 災害人口損失／局 | 平均倒塌 | 倒塌滿意衝擊 | 廢墟鄰近滿意損失 | 大型災害後失敗 | 終局失敗原因 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
  ...simulation.results.map((result) => {
    const failures = Object.entries(result.failures).map(([reason, count]) => `${reason} ${percent(count / result.runs)}`).join("、") || "無";
    return `| ${result.label} | ${number(result.averageSurveys)} | ${number(result.averageRepairs)} | ${number(result.averageMaintenance)} | ${number(result.averagePopulationLoss)} | ${number(result.averageCollapsed)} | ${number(result.averageCollapseSatisfactionPenalty)} | ${number(result.averageRuinNeighborhoodSatisfactionPenalty)} | ${percent(result.failureAfterLargeDisasterRate)} | ${failures} |`;
  }),
  "",
  "## 人口承載壓力",
  "",
  "| 策略 | 累計承載滿意懲罰／局 | 單局最高超載人口 |",
  "|---|---:|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averagePopulationPressurePenalty)} | ${number(result.averageMaximumPopulationPressure)} |`),
  "",
  "## 防災設施建造量",
  "",
  "下表記錄每局新建設施數，用來觀察純減傷改版後各策略是否仍願意投入防災。初始建築不列入。",
  "",
  "| 策略 | 避難中心 | 擋土牆 | 滯洪池 | 監測站 | 綠地公園 |",
  "|---|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const facilities = result.averageFacilityBuilds;
    return `| ${result.label} | ${number(facilities.shelter)} | ${number(facilities.retainingWall)} | ${number(facilities.detentionBasin)} | ${number(facilities.monitoringStation)} | ${number(facilities.greenPark)} |`;
  }),
  "",
  "## 歷史版本參考",
  "",
  "基準為規則版本 `2026-09-04.1`，不是本次豪雨／洪水拆分前版本；差值只能作長期難度參考，不能歸因於本次改動。",
  "",
  "| 策略 | 達標率差 | 災害場次差 | 人口損失差 | 倒塌差 |",
  "|---|---:|---:|---:|---:|",
  ...simulation.results.map((result) => {
    const baseline = mitigationBaseline[result.key];
    const signedNumber = (value) => {
      const normalized = Math.abs(value) < 0.05 ? 0 : value;
      return `${normalized >= 0 ? "+" : ""}${number(normalized)}`;
    };
    return `| ${result.label} | ${signedNumber((result.winRate - baseline.winRate) * 100)} 個百分點 | ${signedNumber(result.averageDisasters - baseline.disasters)} | ${signedNumber(result.averagePopulationLoss - baseline.populationLoss)} | ${signedNumber(result.averageCollapsed - baseline.collapsed)} |`;
  }),
  "",
  "## 前期流動性",
  "",
  "| 策略 | 前三季最低金幣 | 第 3 季結束金幣 | 低資金補助／局 | 最終金幣 |",
  "|---|---:|---:|---:|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averageMoneyFirstThreeMin)} | ${number(result.averageMoneyAfterThree)} | ${number(result.averageLowTreasuryGrant)} | ${number(result.averageFinalMoney)} |`),
  "",
  "## 建築升級與每季短期任務",
  "",
  "策略代理每季取得 `3` 項短期任務；存在可執行行動時至少提供一項，仍有未處理災損時優先保證一項災後修復或清理任務。一般任務與災後清理達標獲得 `2` 金幣，災損修復獲得 `3` 金幣，未完成無懲罰；第 `3` 年起仍會在保留金幣門檻允許時升級四種發展區。",
  "",
  "| 策略 | 平均升級 | 數值任務 | 行動任務 | 災後任務 | 任務完成率 | 災後完成率 | 任務金幣 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|",
  ...simulation.results.map((result) => `| ${result.label} | ${number(result.averageUpgrades)} | ${number(result.averageSeasonMissionMetricsOffered)} | ${number(result.averageSeasonMissionActionsOffered)} | ${number(result.averageSeasonRecoveryMissionsOffered)} | ${percent(result.seasonMissionCompletionRate)} | ${percent(result.seasonRecoveryMissionCompletionRate)} | ${number(result.averageSeasonMissionRewardMoney)} |`),
  "",
  "## 判讀",
  "",
];

const rates = simulation.results.map((result) => result.winRate);
const minimum = Math.min(...rates);
const maximum = Math.max(...rates);
const withinTarget = simulation.results.filter((result) => result.winRate >= 0.4 && result.winRate <= 0.6);
const disasterRange = simulation.results.map((result) => result.averageDisasters);
const scaleTotals = simulation.results.reduce((totals, result) => {
  totals.disasters += result.averageDisasters;
  Object.entries(result.averageDisasterByScale).forEach(([key, value]) => { totals[key] += value; });
  return totals;
}, { disasters: 0, small: 0, medium: 0, large: 0 });
const minimumFinalMoney = Math.min(...simulation.results.map((result) => result.averageFinalMoney));
const earlyPopulationCapRates = simulation.results.map((result) => result.earlyPopulationCapRate);
lines.push(`- 策略達標率落差為 ${percent(maximum - minimum)}。`);
lines.push(`- ${withinTarget.length ? `落在首玩目標 40～60％ 的策略：${withinTarget.map((result) => result.label).join("、")}。` : "目前沒有策略落在首玩目標 40～60％。"}`);
lines.push(`- 本次平衡調整的最高達標率為 ${percent(maximum)}，${maximum <= 0.65 ? "未超過 65％ 容許上限" : "已超過 65％ 容許上限，需再收緊"}。`);
lines.push(`- 平均終局人口為 ${number(Math.min(...simulation.results.map((result) => result.averageFinalPopulation)))}～${number(Math.max(...simulation.results.map((result) => result.averageFinalPopulation)))}；第 12 季前人口封頂率為 ${percent(Math.min(...earlyPopulationCapRates))}～${percent(Math.max(...earlyPopulationCapRates))}。`);
const minimumDisasters = Math.min(...disasterRange);
const maximumDisasters = Math.max(...disasterRange);
lines.push(`- 四種策略每局平均災害為 ${number(minimumDisasters)}～${number(maximumDisasters)} 場，${minimumDisasters >= 6 && maximumDisasters <= 8 ? "符合預定的 6～8 場" : "未完全落在預定的 6～8 場，仍需觀察策略差異"}。`);
lines.push(`- 災害規模合計占比為小型 ${percent(scaleTotals.small / scaleTotals.disasters)}、中型 ${percent(scaleTotals.medium / scaleTotals.disasters)}、大型 ${percent(scaleTotals.large / scaleTotals.disasters)}；小型略高於目標，主因是空窗保底固定為小型。`);
const upgradeRange = simulation.results.map((result) => result.averageUpgrades);
const largeRange = simulation.results.map((result) => result.averageDisasterByScale.large);
lines.push(`- 平均升級為 ${number(Math.min(...upgradeRange))}～${number(Math.max(...upgradeRange))} 次；大型災害為 ${number(Math.min(...largeRange))}～${number(Math.max(...largeRange))} 場。${Math.min(...largeRange) >= 1.2 && Math.max(...largeRange) <= 1.8 ? "兩者落在後期玩法目標區間。" : "大型災害仍低於 1.2～1.8 場目標，需以真人試玩與下一輪模擬再調整。"}`);
lines.push(`- 四種策略平均終局金幣最低為 ${number(minimumFinalMoney)}，${minimumFinalMoney >= 6 ? "達到" : "未達"}不低於 6 的流動性目標。`);
lines.push("- 策略代理會依各自保留金幣門檻停止建設；財政與人口的獨立金幣貢獻已納入逐季資金與建造決策。");
lines.push("- `P1-04` 調整前四種策略達標率為 `5.3％／0％／5.1％／4.0％`；本報告為調整後結果。");
lines.push("");
lines.push("## 重跑方式");
lines.push("");
lines.push("```bash");
lines.push(`npm run simulate:strategies -- ${runs}`);
lines.push("```");
lines.push("");

await writeFile(outputPath, `${lines.join("\n")}\n`, "utf8");
process.stdout.write(`${lines.join("\n")}\n`);
