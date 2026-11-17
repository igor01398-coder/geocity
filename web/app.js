// RULES_VERSION: 2026-11-12.2
// Gameplay values and formulas must stay synchronized with ../遊戲數值與效果規格.md.
const RULES = globalThis.ReadLandRules;
const RULE_MATH = globalThis.ReadLandMath;
const RESEARCH = globalThis.ReadLandResearch;
if (!RULES || !RULE_MATH || !RESEARCH) throw new Error("遊戲規則或研究資料模組尚未載入。");
const APP_QUERY = new URLSearchParams(window.location.search);
const TEST_MODE = APP_QUERY.get("test") === "1";
const TEST_RESEARCH_PROMPT = APP_QUERY.get("researchPrompt") === "1";
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const TILE_W = 128;
const TILE_H = 64;
const GRID_W = RULES.grid.width;
const GRID_H = RULES.grid.height;
const STARTER_BUILDING_MIN = 3;
const STARTER_BUILDING_MAX = 5;
const STARTER_BUILDING_EFFECT_MULTIPLIER = 0.5;
const MAX_TURN = RULES.game.maxTurn;
const FACILITY_OVERLAP_WEIGHTS = [1, 0.5, 0.25];
const BASE_FACILITY_MAINTENANCE = RULES.maintenance.base;
const FACILITY_OVERLAP_MAINTENANCE = RULES.maintenance.overlap;
const MAX_FACILITY_MAINTENANCE = RULES.maintenance.maximum;
const DEMOLITION_COST = 1;
const RUIN_CLEANUP_COST = RULES.ruins.cleanupCost;
const SEASONS = [
  { label: "春", climate: "梅雨季", effects: "豪雨與土石流風險增加" },
  { label: "夏", climate: "颱風季", effects: "颱風與土石流發生機率增加" },
  { label: "秋", climate: "颱風季", effects: "颱風與土石流發生機率增加" },
  { label: "冬", climate: "穩定季", effects: "無特別氣候事件" },
];
const Terrain = {
  PLAIN: "plain",
  HILL: "hill",
  MOUNTAIN: "mountain",
  RIVER: "river",
  COAST: "coast",
};

const RiverAsset = {
  STRAIGHT_EAST_WEST: "riverStraightEastWest",
  STRAIGHT_NORTH_SOUTH: "riverStraightNorthSouth",
  CORNER_EAST_NORTH: "riverCornerEastNorth",
  CORNER_EAST_SOUTH: "riverCornerEastSouth",
  CORNER_WEST_NORTH: "riverCornerWestNorth",
  CORNER_WEST_SOUTH: "riverCornerWestSouth",
  SOURCE_EAST: "riverSourceEast",
  SOURCE_SOUTH: "riverSourceSouth",
  SOURCE_WEST: "riverSourceWest",
  SOURCE_NORTH: "riverSourceNorth",
  MOUTH_WEST: "riverMouthWest",
  MOUTH_EAST: "riverMouthEast",
};

const CoastAsset = {
  SHORE_LEFT_A: "coastShoreLeftA",
  SHORE_LEFT_B: "coastShoreLeftB",
  SHORE_RIGHT_A: "coastShoreRightA",
  SHORE_RIGHT_B: "coastShoreRightB",
  SEA_A: "coastSeaA",
  SEA_B: "coastSeaB",
  ESTUARY_LEFT: "coastEstuaryLeft",
  ESTUARY_RIGHT: "coastEstuaryRight",
};

const Building = {
  NONE: "none",
  RESIDENTIAL: "residential",
  COMMERCIAL: "commercial",
  INDUSTRIAL: "industrial",
  TOURISM: "tourism",
  ECO_PARK: "ecoPark",
  SHELTER: "shelter",
  RETAINING_WALL: "retainingWall",
  DETENTION_BASIN: "detentionBasin",
  MONITORING_STATION: "monitoringStation",
  GREEN_PARK: "greenPark",
};

const artPresentation = Object.freeze({
  landTerrainFilter: "saturate(0.9) contrast(0.97) brightness(0.99)",
  hillTerrainFilter: "saturate(0.86) contrast(1) brightness(0.97)",
  mountainTerrainFilter: "saturate(0.82) contrast(1.03) brightness(0.94)",
  waterTerrainFilter: "saturate(1.04) contrast(0.99) brightness(0.99)",
  portraitBakeProfile: "warm-cool-paper-v1",
  portraitBakeSettings: Object.freeze({
    saturation: 0.78,
    contrast: 0.91,
    brightness: 0.99,
    highlightColor: "#fff5df",
    highlightBlendMax: 0.05,
    shadowColor: "#bfd8e8",
    shadowBlendMax: 0.04,
    darkAnchorColor: "#16353d",
    paperGrainAmplitude: 0.02,
    faceRegionGrainScale: 0.4,
  }),
  portraitRuntimeFilter: "none",
  buildingBaseEdgeAlpha: 0.56,
  buildingBaseEdgeWidth: 2,
});

const disasterVisualStyles = Object.freeze({
  exploration: Object.freeze({ overlay: "rgba(26, 133, 139, 0.34)", outline: "rgba(131, 224, 216, 0.98)", effect: "#d9fff9" }),
  rain: Object.freeze({ overlay: "rgba(51, 108, 137, 0.22)", outline: "rgba(102, 171, 199, 0.98)", effect: "#d9f3fa" }),
  flood: Object.freeze({ overlay: "rgba(12, 111, 139, 0.5)", outline: "rgba(75, 201, 211, 0.98)", effect: "#d7fffa" }),
  typhoon: Object.freeze({ overlay: "rgba(198, 105, 33, 0.5)", outline: "rgba(235, 166, 74, 0.98)", effect: "#fff0bd" }),
  landslide: Object.freeze({ overlay: "rgba(148, 76, 37, 0.54)", outline: "rgba(218, 139, 72, 0.98)", effect: "#ffe0a3" }),
  rockfall: Object.freeze({ overlay: "rgba(88, 75, 64, 0.52)", outline: "rgba(183, 151, 112, 0.98)", effect: "#f5dfbf" }),
  earthquake: Object.freeze({ overlay: "rgba(188, 49, 47, 0.5)", outline: "rgba(222, 93, 86, 0.98)", effect: "#ffd5d3" }),
  default: Object.freeze({ overlay: "rgba(188, 49, 47, 0.46)", outline: "rgba(222, 93, 86, 0.98)", effect: "#ffffff" }),
});

const buildingVisualStyles = Object.freeze({
  [Building.RESIDENTIAL]: Object.freeze({ typeColor: "#4c83a6", baseEdgeColor: "#6f8794", mapScale: 0.82, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.COMMERCIAL]: Object.freeze({ typeColor: "#c28a2c", baseEdgeColor: "#a58c5e", mapScale: 0.82, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.INDUSTRIAL]: Object.freeze({ typeColor: "#9a514a", baseEdgeColor: "#8d6c68", mapScale: 0.82, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.TOURISM]: Object.freeze({ typeColor: "#8a6da2", baseEdgeColor: "#82758c", mapScale: 0.82, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.ECO_PARK]: Object.freeze({ typeColor: "#3f8a62", baseEdgeColor: "#66816f", mapScale: 0.82, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.SHELTER]: Object.freeze({ typeColor: "#6676b9", baseEdgeColor: "#757d9c", mapScale: 0.98, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
  [Building.RETAINING_WALL]: Object.freeze({ typeColor: "#8a6a4a", baseEdgeColor: "#807568", mapScale: 0.90, offset: Object.freeze({ x: 0, y: TILE_W * 0.025 }) }),
  [Building.DETENTION_BASIN]: Object.freeze({ typeColor: "#3a86a8", baseEdgeColor: "#648493", mapScale: 0.98, offset: Object.freeze({ x: 0, y: TILE_W * 0.035 }) }),
  [Building.MONITORING_STATION]: Object.freeze({ typeColor: "#46738f", baseEdgeColor: "#667f8d", mapScale: 0.98, offset: Object.freeze({ x: 0, y: TILE_W * 0.04 }) }),
  [Building.GREEN_PARK]: Object.freeze({ typeColor: "#65a157", baseEdgeColor: "#788f70", mapScale: 0.90, offset: Object.freeze({ x: 0, y: TILE_W * 0.03 }) }),
});

const terrainMeta = {
  [Terrain.PLAIN]: { label: "平原", color: "#89bf6b", text: "適合開發，但可能有淹水與液化風險。" },
  [Terrain.HILL]: { label: "丘陵", color: "#8aa65d", text: "坡度較緩，但豪雨時有邊坡風險。" },
  [Terrain.MOUNTAIN]: { label: "山地", color: "#677d55", text: "坡度陡峭，豪雨或颱風後土石流潛勢高。" },
  [Terrain.RIVER]: { label: "河流", color: "#4c98bd", text: "重要水源與排水廊道，旁邊需留緩衝。" },
  [Terrain.COAST]: { label: "海岸", color: "#d5c078", text: "有觀光價值，也有暴潮與侵蝕風險。" },
};

const buildingMeta = {
  [Building.RESIDENTIAL]: { label: "住宅區", cost: 4, color: buildingVisualStyles[Building.RESIDENTIAL].typeColor, income: 0 },
  [Building.COMMERCIAL]: { label: "商業區", cost: 6, color: buildingVisualStyles[Building.COMMERCIAL].typeColor, income: 0 },
  [Building.INDUSTRIAL]: { label: "工業區", cost: 8, color: buildingVisualStyles[Building.INDUSTRIAL].typeColor, income: 0 },
  [Building.TOURISM]: { label: "觀光區", cost: 7, color: buildingVisualStyles[Building.TOURISM].typeColor, income: 0 },
  [Building.ECO_PARK]: { label: "生態保護區", cost: 3, color: buildingVisualStyles[Building.ECO_PARK].typeColor, income: 0 },
  [Building.SHELTER]: { label: "避難中心", cost: 8, color: buildingVisualStyles[Building.SHELTER].typeColor, income: 0 },
  [Building.RETAINING_WALL]: { label: "擋土牆", cost: 6, color: buildingVisualStyles[Building.RETAINING_WALL].typeColor, income: 0 },
  [Building.DETENTION_BASIN]: { label: "滯洪池", cost: 7, color: buildingVisualStyles[Building.DETENTION_BASIN].typeColor, income: 0 },
  [Building.MONITORING_STATION]: { label: "防災監測站", cost: 5, color: buildingVisualStyles[Building.MONITORING_STATION].typeColor, income: 0 },
  [Building.GREEN_PARK]: { label: "綠地公園", cost: 5, color: buildingVisualStyles[Building.GREEN_PARK].typeColor, income: 0 },
};

const buildingFunctionDescriptions = {
  [Building.RESIDENTIAL]: "提供居住空間與人口成長，是維持城市規模與生活滿意度的基礎。",
  [Building.COMMERCIAL]: "提供就業與生活機能，以穩定的財政收入支撐城市運作。",
  [Building.INDUSTRIAL]: "帶來較高財政與就業成長，但會增加生態與安全負擔。",
  [Building.TOURISM]: "結合收入、生態與滿意度成長，適合搭配生態與商業設施。",
  [Building.ECO_PARK]: "保留自然環境並提升安全、生態與滿意度，形成開發緩衝。",
  [Building.SHELTER]: "保護鄰近居民，降低地震、颱風與洪水造成的人口損失。",
  [Building.RETAINING_WALL]: "穩定坡腳並降低鄰近建築受到的土石流與落石傷害。",
  [Building.DETENTION_BASIN]: "調節洪水衝擊，降低鄰近建築傷害與居民滿意度損失。",
  [Building.MONITORING_STATION]: "記錄本站與鄰近八格實際發生的豪雨與災害事件。",
  [Building.GREEN_PARK]: "提供休憩與滯洪空間，提升生態與滿意度並緩衝洪水損失。",
};

const buildingMapScales = Object.freeze(Object.fromEntries(
  Object.entries(buildingVisualStyles).map(([building, style]) => [building, style.mapScale]),
));

const buildingMapOffsets = Object.freeze(Object.fromEntries(
  Object.entries(buildingVisualStyles).map(([building, style]) => [building, style.offset]),
));

const buildingTurnEffects = {
  [Building.RESIDENTIAL]: { fiscal: 1, population: 2, safety: 0, environment: -1, satisfaction: 1 },
  [Building.COMMERCIAL]: { fiscal: 3, population: 1, safety: 0, environment: -1, satisfaction: 1 },
  [Building.INDUSTRIAL]: { fiscal: 5, population: 1, safety: -1, environment: -2, satisfaction: 2 },
  [Building.TOURISM]: { fiscal: 2, population: 1, safety: 0, environment: 1, satisfaction: 2 },
  [Building.ECO_PARK]: { fiscal: 0, population: 0, safety: 1, environment: 4, satisfaction: 1 },
};

const adjacencySynergyRules = [
  {
    key: "shelterResidential",
    label: "避難生活圈",
    source: Building.SHELTER,
    target: Building.RESIDENTIAL,
    effects: { population: 0.5, satisfaction: 0.5 },
    description: "避難中心鄰近住宅：人口 +0.5、滿意 +0.5／季。",
  },
  {
    key: "commercialResidential",
    label: "生活機能",
    source: Building.COMMERCIAL,
    target: Building.RESIDENTIAL,
    effects: { fiscal: 0.5, satisfaction: 0.5 },
    description: "商業區鄰近住宅：財政 +0.5、滿意 +0.5／季。",
  },
  {
    key: "parkResidential",
    label: "公園生活圈",
    source: Building.GREEN_PARK,
    target: Building.RESIDENTIAL,
    effects: { environment: 0.5, satisfaction: 1 },
    description: "綠地公園鄰近住宅：生態 +0.5、滿意 +1／季。",
  },
  {
    key: "tourismCommercial",
    label: "觀光商圈",
    source: Building.TOURISM,
    target: Building.COMMERCIAL,
    effects: { fiscal: 1 },
    description: "觀光區鄰近商業區：財政 +1／季。",
  },
  {
    key: "ecoTourism",
    label: "生態旅遊",
    source: Building.ECO_PARK,
    target: Building.TOURISM,
    effects: { fiscal: 1, environment: 0.5, satisfaction: 0.5 },
    description: "生態保護區鄰近觀光區：財政 +1、生態 +0.5、滿意 +0.5／季。",
  },
  {
    key: "monitorIndustrial",
    label: "工安監測",
    source: Building.MONITORING_STATION,
    target: Building.INDUSTRIAL,
    effects: { safety: 1 },
    description: "防災監測站鄰近工業區：安全 +1／季。",
  },
  {
    key: "ecoIndustrial",
    label: "綠色緩衝",
    source: Building.ECO_PARK,
    target: Building.INDUSTRIAL,
    effects: { environment: 1 },
    description: "生態保護區鄰近工業區：生態 +1／季。",
  },
  {
    key: "industrialResidential",
    label: "工住衝突",
    source: Building.INDUSTRIAL,
    target: Building.RESIDENTIAL,
    effects: { safety: -1, satisfaction: -1 },
    description: "工業區鄰近住宅：安全 -1、滿意 -1／季。",
  },
  {
    key: "basinResidential",
    label: "河岸滯洪景觀",
    source: Building.DETENTION_BASIN,
    target: Building.RESIDENTIAL,
    effects: { satisfaction: 3 },
    condition: (target) => target.risks.flood >= 0.5,
    description: "滯洪池鄰近高淹水風險住宅：滿意 +3／季。",
  },
];

const buildingVulnerability = {
  [Building.RESIDENTIAL]: 1,
  [Building.COMMERCIAL]: 1.1,
  [Building.INDUSTRIAL]: 1.2,
  [Building.TOURISM]: 0.9,
  [Building.ECO_PARK]: 0.6,
  [Building.SHELTER]: 0.7,
  [Building.RETAINING_WALL]: 0.6,
  [Building.DETENTION_BASIN]: 0.6,
  [Building.MONITORING_STATION]: 0.8,
  [Building.GREEN_PARK]: 0.5,
};

const disasterBaseDamage = {
  earthquake: 40,
  typhoon: 30,
  flood: 35,
  landslide: 45,
  rockfall: 30,
};

const disasterScales = RULES.disaster.scales;

const disasterRiskKey = {
  earthquake: "fault",
  typhoon: "stormSurge",
  flood: "flood",
  landslide: "landslide",
  rockfall: "landslide",
};

const disasterDefinitions = [
  { type: "地震", key: "earthquake", lesson: "活動斷層帶錯動，引發強烈地震。若平原同時有液化風險，建築損失會更高。" },
  { type: "土石流", key: "landslide", lesson: "豪雨或颱風造成坡地土壤含水量上升，可能引發土石流並影響山腳開發區。" },
  { type: "落石", key: "rockfall", lesson: "丘陵與山地的岩塊可能突然鬆脫，造成局部衝擊；擋土牆能降低受保護建築的損傷。" },
  { type: "豪雨", key: "rain", lesson: "豪雨使坡地土壤含水量上升，可能接續引發洪水或土石流。" },
  { type: "洪水", key: "flood", lesson: "河流附近或低窪平原可能積水，滯洪池與綠地公園能提供緩衝。" },
  { type: "颱風", key: "typhoon", lesson: "颱風帶來強風、豪雨與海岸暴潮，可能造成海水倒灌與侵蝕。" },
];

function normalizeDisasterDisplayText(value) {
  if (typeof value !== "string") return value;
  return value.replaceAll("山崩土石流", "土石流").replaceAll("山崩", "土石流");
}

function normalizePlayerDisasterTitle(value) {
  const normalized = normalizeDisasterDisplayText(value);
  if (typeof normalized !== "string") return normalized;
  return normalized.replace(/(?:主要|次生)災害｜/g, "");
}

function normalizeDisasterDisplayRecord(record) {
  if (!record || typeof record !== "object") return record;
  return {
    ...record,
    type: normalizeDisasterDisplayText(record.type),
    variantLabel: normalizeDisasterDisplayText(record.variantLabel),
    title: normalizePlayerDisasterTitle(record.title),
  };
}

function normalizeMonitoringRecord(record) {
  if (!record || typeof record !== "object" || !record.stationId) return null;
  return {
    ...record,
    type: normalizeDisasterDisplayText(record.type),
    variantLabel: normalizeDisasterDisplayText(record.variantLabel),
    affectedTiles: Array.isArray(record.affectedTiles) ? record.affectedTiles : [],
    sites: Array.isArray(record.sites) ? record.sites : [],
  };
}

const terrainDamageMultiplier = {
  [Terrain.PLAIN]: { earthquake: 1, typhoon: 1, flood: 1.1, landslide: 0.6, rockfall: 0 },
  [Terrain.HILL]: { earthquake: 1, typhoon: 1, flood: 0.9, landslide: 1.3, rockfall: 1 },
  [Terrain.MOUNTAIN]: { earthquake: 1.1, typhoon: 1.1, flood: 0.8, landslide: 1.6, rockfall: 1.25 },
  [Terrain.RIVER]: { earthquake: 1, typhoon: 1.2, flood: 1.4, landslide: 0.8, rockfall: 0 },
  [Terrain.COAST]: { earthquake: 1, typhoon: 1.4, flood: 1.2, landslide: 0.5, rockfall: 0 },
};

const disasterFacilityEffects = {
  [Building.SHELTER]: { safety: 7, satisfaction: 2, environment: 0 },
  [Building.RETAINING_WALL]: { safety: 5, satisfaction: 0, environment: 0 },
  [Building.DETENTION_BASIN]: { safety: 5, satisfaction: 0, environment: 0 },
  [Building.MONITORING_STATION]: { safety: 3, satisfaction: 1, environment: 0 },
  [Building.GREEN_PARK]: { safety: 0, satisfaction: 3, environment: 7 },
};

const disasterFacilities = Object.keys(disasterFacilityEffects);

const badgeRoot = window.location.pathname.includes("/web/") ? "../assets/runtime/ui/badges/" : "assets/runtime/ui/badges/";
const badgeMeta = {
  fiscalUp: { label: "財政增加", file: "財政徽章.png" },
  fiscalDown: { label: "財政下降", file: "財政下降徽章.png" },
  populationUp: { label: "人口增加", file: "人口徽章.png" },
  populationDown: { label: "人口下降", file: "人口下降徽章.png" },
  safetyUp: { label: "安全增加", file: "安全徽章.png" },
  safetyDown: { label: "安全下降", file: "安全下降徽章.png" },
  environmentUp: { label: "生態增加", file: "環境徽章.png" },
  environmentDown: { label: "生態下降", file: "環境下降徽章.png" },
  satisfactionUp: { label: "滿意度增加", file: "滿意度徽章.png" },
  satisfactionDown: { label: "滿意度下降", file: "滿意度下降徽章.png" },
  genericNegative: { label: "通用負面效果", file: "通用負面徽章.png" },
  earthquakeProtection: { label: "地震防護", file: "badge-earthquake-protection.png" },
  typhoonProtection: { label: "颱風防護", file: "badge-typhoon-protection.png" },
  floodProtection: { label: "洪水防護", file: "badge-flood-protection.png" },
  landslideProtection: { label: "土石流防護", file: "badge-landslide-protection.png" },
  allDisasterProtection: { label: "全災害防護", file: "badge-all-disaster-protection.png" },
  buildingDamageDown: { label: "建築傷害降低", file: "badge-building-damage-down.png" },
  populationProtection: { label: "人口損失防護", file: "badge-population-protection.png" },
  satisfactionProtection: { label: "滿意度損失防護", file: "badge-satisfaction-protection.png" },
  warning: { label: "預警", file: "badge-warning.png" },
};

const facilityBadges = {
  [Building.SHELTER]: ["earthquakeProtection", "typhoonProtection", "populationProtection", "buildingDamageDown"],
  [Building.RETAINING_WALL]: ["landslideProtection", "buildingDamageDown"],
  [Building.DETENTION_BASIN]: ["floodProtection", "satisfactionProtection", "buildingDamageDown"],
  [Building.MONITORING_STATION]: [],
  [Building.GREEN_PARK]: ["floodProtection", "satisfactionProtection", "buildingDamageDown"],
};

const effectBadgeByMetric = {
  fiscal: { positive: "fiscalUp", negative: "fiscalDown" },
  population: { positive: "populationUp", negative: "populationDown" },
  safety: { positive: "safetyUp", negative: "safetyDown" },
  environment: { positive: "environmentUp", negative: "environmentDown" },
  satisfaction: { positive: "satisfactionUp", negative: "satisfactionDown" },
};

const effectBadgeIconMeta = Object.entries(effectBadgeByMetric).reduce((iconMeta, [metric, badgePair]) => {
  iconMeta[badgePair.positive] = { metric, direction: "positive" };
  iconMeta[badgePair.negative] = { metric, direction: "negative" };
  return iconMeta;
}, {});

const disasterBadgeKeys = {
  earthquake: "earthquakeProtection",
  typhoon: "typhoonProtection",
  flood: "floodProtection",
  landslide: "landslideProtection",
  rockfall: "landslideProtection",
};

const surveyOptions = {
  small: { label: "小範圍調查", cost: RULES.survey.small.cost, description: "調查單一地塊", radius: 0 },
  medium: { label: "中範圍調查", cost: RULES.survey.medium.cost, description: "調查 3x3 區域", radius: 1 },
  large: { label: "大範圍調查", cost: RULES.survey.large.cost, description: "調查 5x5 區域", radius: 2 },
  full: {
    label: "全面調查",
    cost: RULES.survey.full.cost,
    description: "調查全地圖",
    radius: Infinity,
    unlockTurn: RULES.survey.full.unlockTurn,
  },
};

const riskFacilityMeta = {
  landslide: { label: "土石流潛勢", facility: Building.RETAINING_WALL },
  flood: { label: "淹水", facility: Building.DETENTION_BASIN },
  fault: { label: "斷層", facility: Building.SHELTER },
  liquefaction: { label: "液化", facility: Building.SHELTER },
  stormSurge: { label: "暴潮", facility: Building.SHELTER },
};

const seasonEvents = [
  { category: "城市發展", name: "建商投資", text: "住宅區建設成本 -2。", modifiers: { buildingCostDelta: { [Building.RESIDENTIAL]: -2 } } },
  { category: "城市發展", name: "商業熱潮", text: "商業區財政 +2。", modifiers: { buildingFiscalBonus: { [Building.COMMERCIAL]: 2 } } },
  { category: "城市發展", name: "產業升級", text: "工業區財政 +2、生態 -1。", modifiers: { buildingFiscalBonus: { [Building.INDUSTRIAL]: 2 }, buildingEnvironmentBonus: { [Building.INDUSTRIAL]: -1 } } },
  { category: "城市發展", name: "觀光熱季", text: "觀光區財政 +3。", modifiers: { buildingFiscalBonus: { [Building.TOURISM]: 3 } } },
  { category: "城市發展", name: "人口遷入", text: "人口 +3、滿意度 +1。", immediate: () => adjustPopulation(3), metricDelta: { satisfaction: 1 } },
  { category: "城市發展", name: "人口外流", text: "人口 -3。", immediate: () => adjustPopulation(-3) },
  {
    category: "城市發展",
    name: "居住壓力",
    text: `人口成長超過住宅供給，居民生活空間不足：滿意度 ${RULES.events.housingPressure.satisfactionDelta}。`,
    condition: () => RULE_MATH.isCitizenReactionEligible("housingPressure", {
      population: state.population,
      residentialCount: activeBuildingCount(Building.RESIDENTIAL),
    }),
    metricDelta: { satisfaction: RULES.events.housingPressure.satisfactionDelta },
  },

  { category: "環境事件", name: "生態復育成功", text: "生態 +5；生態保護區生態 +1、觀光區滿意 +1／本季。", metricDelta: { environment: 5 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["生態復育成功"] } },
  { category: "環境事件", name: "空氣污染", text: "生態 -3、滿意度 -1；住宅與商業滿意各 -1、觀光財政 -1／本季。", metricDelta: { environment: -3, satisfaction: -1 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["空氣污染"] } },
  { category: "環境事件", name: "熱浪", text: "滿意度 -2；若有綠地公園則減半。住宅滿意 -1、商業人口 -1／本季。", metricDelta: () => ({ satisfaction: hasAnyBuilding(Building.GREEN_PARK) ? -1 : -2 }), modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["熱浪"] } },
  { category: "環境事件", name: "河川污染", text: "生態 -4；觀光財政 -1、生態保護區生態 -1／本季。", metricDelta: { environment: -4 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["河川污染"] } },
  {
    category: "環境事件",
    name: "外來種入侵",
    text: "生態保護區本季效果下降。",
    condition: () => RULE_MATH.isEventBuildingRequirementMet("外來種入侵", {
      [Building.ECO_PARK]: activeBuildingCount(Building.ECO_PARK),
    }),
    modifiers: { buildingEffectMultiplier: { [Building.ECO_PARK]: 0.5 } },
  },
  {
    category: "環境事件",
    name: "環境抗議",
    text: `高財政伴隨低生態品質，引發居民抗議：滿意度 ${RULES.events.environmentalProtest.satisfactionDelta}。`,
    condition: () => RULE_MATH.isEnvironmentalProtestEligible(state.fiscal, score(state.environment)),
    metricDelta: { satisfaction: RULES.events.environmentalProtest.satisfactionDelta },
  },
  {
    category: "環境事件",
    name: "綠色城市好評",
    text: `良好生態品質獲得居民肯定：滿意度 +${RULES.events.greenCityPraise.satisfactionDelta}。`,
    condition: () => RULE_MATH.isCitizenReactionEligible("greenCityPraise", { environment: score(state.environment) }),
    metricDelta: { satisfaction: RULES.events.greenCityPraise.satisfactionDelta },
  },

  { category: "防災事件", name: "防災演練", text: "安全 +3。", metricDelta: { safety: 3 } },
  { category: "防災事件", name: "防災教育推廣", text: "滿意度 +2、安全 +2。", metricDelta: { satisfaction: 2, safety: 2 } },
  { category: "防災事件", name: "中央補助", text: "可免費建造避難中心、滯洪池或擋土牆一次。", modifiers: { freeBuildOptions: [Building.SHELTER, Building.DETENTION_BASIN, Building.RETAINING_WALL] } },
  { category: "防災事件", name: "監測資料分析", text: "彙整監測站的區域災害與豪雨觀測紀錄，安全 +2。", condition: () => hasActiveMonitoringRecords(), metricDelta: { safety: 2 } },
  {
    category: "防災事件",
    name: "安全城市肯定",
    text: `居民肯定城市防災與安全治理：滿意度 +${RULES.events.safetyPraise.satisfactionDelta}。`,
    condition: () => RULE_MATH.isCitizenReactionEligible("safetyPraise", { safety: score(state.safety) }),
    metricDelta: { satisfaction: RULES.events.safetyPraise.satisfactionDelta },
  },

  {
    category: "政策事件",
    name: "永續城市補助",
    text: "環境治理成果獲得補助：金幣 +10。",
    condition: () => RULE_MATH.isEventMetricRequirementMet("永續城市補助", {
      environment: score(state.environment),
      money: state.money,
    }),
    immediate: () => { if (score(state.environment) > 70) state.money = Math.round(clamp(state.money + 10, 0, 100)); },
  },
  {
    category: "政策事件",
    name: "防災評鑑",
    text: "安全治理成果獲得肯定：財政 +3。",
    condition: () => RULE_MATH.isEventMetricRequirementMet("防災評鑑", {
      safety: score(state.safety),
      fiscal: state.fiscal,
    }),
    immediate: () => { if (score(state.safety) > 70) state.fiscal = Math.round(clamp(state.fiscal + 3, 0, 100)); },
  },
  {
    category: "政策事件",
    name: "都市更新",
    text: "確認後會選取住宅區工具；請點選一棟受損住宅免費重建，將耐久恢復至 100。",
    condition: () => RULE_MATH.isEventBuildingRequirementMet("都市更新", {
      damagedResidential: state.grid.flat().filter((tile) => (
        tile.building === Building.RESIDENTIAL && tile.hp > 0 && tile.hp < 100
      )).length,
    }),
    modifiers: { freeResidentialRebuild: true },
  },
  { category: "政策事件", name: "地價上漲", text: "住宅區財政 +1，但滿意度 -1。", modifiers: { buildingFiscalBonus: { [Building.RESIDENTIAL]: 1 } }, metricDelta: { satisfaction: -1 } },

  { category: "經濟事件", name: "景氣繁榮", text: "所有財政收入 +20%。", modifiers: { incomeMultiplier: 1.2 } },
  { category: "經濟事件", name: "經濟衰退", text: "所有財政收入 -20%。", modifiers: { incomeMultiplier: 0.8 } },
  { category: "經濟事件", name: "通貨膨脹", text: "所有建設成本 +2。", modifiers: { costDelta: 2 } },
  { category: "經濟事件", name: "原物料降價", text: "所有建設成本 -2。", modifiers: { costDelta: -2 } },
  {
    category: "經濟事件",
    name: "永續就業信心",
    text: `財政成長未犧牲環境，居民對就業前景更有信心：滿意度 +${RULES.events.sustainableJobs.satisfactionDelta}。`,
    condition: () => RULE_MATH.isCitizenReactionEligible("sustainableJobs", {
      fiscal: state.fiscal,
      environment: score(state.environment),
    }),
    metricDelta: { satisfaction: RULES.events.sustainableJobs.satisfactionDelta },
  },
];

const RUIN_FOUNDATION = "ruinFoundation";
const RESIDENTIAL_DAMAGED = "residentialDamaged";
const COMMERCIAL_DAMAGED = "commercialDamaged";
const INDUSTRIAL_DAMAGED = "industrialDamaged";
const MONITORING_STATION_DAMAGED = "monitoringStationDamaged";
const SHELTER_DAMAGED = "shelterDamaged";
const DETENTION_BASIN_DAMAGED = "detentionBasinDamaged";
const RETAINING_WALL_DAMAGED = "retainingWallDamaged";
const GREEN_PARK_DAMAGED = "greenParkDamaged";
const ECO_PARK_DAMAGED = "ecoParkDamaged";
const TOURISM_DAMAGED = "tourismDamaged";
const UPGRADE_ASSET_KEYS = {
  [Building.RESIDENTIAL]: { 2: "residentialLv2", 3: "residentialLv3" },
  [Building.COMMERCIAL]: { 2: "commercialLv2", 3: "commercialLv3" },
  [Building.INDUSTRIAL]: { 2: "industrialLv2", 3: "industrialLv3" },
  [Building.TOURISM]: { 2: "tourismLv2", 3: "tourismLv3" },
};
const APP_BUILD = "v20261117-disaster-learning-typhoon-097";
const BACKGROUND_MUSIC_SRC = "../assets/audio/read-land-theme.mp3";
const DEFAULT_MUSIC_VOLUME = 0.2;
const MUSIC_FADE_DURATION = 250;

const assetPaths = {
  [Terrain.PLAIN]: ["../assets/runtime/terrain/base/plain.png"],
  [Terrain.HILL]: ["../assets/runtime/terrain/base/hill.png"],
  [Terrain.MOUNTAIN]: ["../assets/runtime/terrain/base/mountain.png"],
  [Terrain.RIVER]: ["../assets/runtime/terrain/base/river.png"],
  [RiverAsset.STRAIGHT_EAST_WEST]: ["../assets/runtime/terrain/river/river-straight-east-west.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.STRAIGHT_NORTH_SOUTH]: ["../assets/runtime/terrain/river/river-straight-north-south.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.CORNER_EAST_NORTH]: ["../assets/runtime/terrain/river/river-corner-east-north.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.CORNER_EAST_SOUTH]: ["../assets/runtime/terrain/river/river-corner-east-south.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.CORNER_WEST_NORTH]: ["../assets/runtime/terrain/river/river-corner-west-north.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.CORNER_WEST_SOUTH]: ["../assets/runtime/terrain/river/river-corner-west-south.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.SOURCE_EAST]: ["../assets/runtime/terrain/river/river-source-east.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.SOURCE_SOUTH]: ["../assets/runtime/terrain/river/river-source-south.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.SOURCE_WEST]: ["../assets/runtime/terrain/river/river-source-west.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.SOURCE_NORTH]: ["../assets/runtime/terrain/river/river-source-north.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.MOUTH_WEST]: ["../assets/runtime/terrain/river/river-mouth-west.png", "../assets/runtime/terrain/base/river.png"],
  [RiverAsset.MOUTH_EAST]: ["../assets/runtime/terrain/river/river-mouth-east.png", "../assets/runtime/terrain/base/river.png"],
  [Terrain.COAST]: ["../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SHORE_LEFT_A]: ["../assets/runtime/terrain/coast/coast-shore-left-a.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SHORE_LEFT_B]: ["../assets/runtime/terrain/coast/coast-shore-left-b.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SHORE_RIGHT_A]: ["../assets/runtime/terrain/coast/coast-shore-right-a.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SHORE_RIGHT_B]: ["../assets/runtime/terrain/coast/coast-shore-right-b.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SEA_A]: ["../assets/runtime/terrain/coast/coast-sea-a.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.SEA_B]: ["../assets/runtime/terrain/coast/coast-sea-b.png?v=20261029-runtime", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.ESTUARY_LEFT]: ["../assets/runtime/terrain/coast/coast-estuary-left.png?v=20261029-runtime", "../assets/runtime/terrain/river/river-mouth-west.png", "../assets/runtime/terrain/base/coast.png"],
  [CoastAsset.ESTUARY_RIGHT]: ["../assets/runtime/terrain/coast/coast-estuary-right.png?v=20261029-runtime", "../assets/runtime/terrain/river/river-mouth-east.png", "../assets/runtime/terrain/base/coast.png"],
  [Building.RESIDENTIAL]: ["../assets/runtime/buildings/住宅區-3d.png", "../assets/buildings/source/Residential Zone Lv1.png"],
  residentialLv2: ["../assets/runtime/buildings/住宅區-lv2-3d.png"],
  residentialLv3: ["../assets/runtime/buildings/住宅區-lv3-3d.png"],
  [RESIDENTIAL_DAMAGED]: ["../assets/runtime/buildings/住宅區-3d-damaged.png", "../assets/runtime/buildings/住宅區-3d.png", "../assets/buildings/source/Residential Zone Lv1.png"],
  [Building.COMMERCIAL]: ["../assets/runtime/buildings/商業區-3d.png", "../assets/buildings/source/commercial Zone Lv1.png"],
  commercialLv2: ["../assets/runtime/buildings/商業區-lv2-3d.png"],
  commercialLv3: ["../assets/runtime/buildings/商業區-lv3-3d.png"],
  [COMMERCIAL_DAMAGED]: ["../assets/runtime/buildings/商業區-3d-damaged.png", "../assets/runtime/buildings/商業區-3d.png", "../assets/buildings/source/commercial Zone Lv1.png"],
  [Building.INDUSTRIAL]: ["../assets/runtime/buildings/工業區-3d.png", "../assets/buildings/source/Industrial Zone Lv1.png"],
  industrialLv2: ["../assets/runtime/buildings/工業區-lv2-3d.png"],
  industrialLv3: ["../assets/runtime/buildings/工業區-lv3-3d.png"],
  [INDUSTRIAL_DAMAGED]: ["../assets/runtime/buildings/工業區-3d-damaged.png", "../assets/runtime/buildings/工業區-3d.png", "../assets/buildings/source/Industrial Zone Lv1.png"],
  [Building.TOURISM]: ["../assets/runtime/buildings/觀光區-3d.png", "../assets/buildings/source/觀光區lv1_1.png", "../assets/buildings/source/觀光區 Lv1.png"],
  tourismLv2: ["../assets/runtime/buildings/觀光區-lv2-3d.png"],
  tourismLv3: ["../assets/runtime/buildings/觀光區-lv3-3d.png"],
  [TOURISM_DAMAGED]: ["../assets/runtime/buildings/觀光區-3d-damaged.png", "../assets/runtime/buildings/觀光區-3d.png", "../assets/buildings/source/觀光區lv1_1.png"],
  [Building.ECO_PARK]: ["../assets/runtime/buildings/生態保護區-3d.png", "../assets/buildings/source/生態保護區.png"],
  [ECO_PARK_DAMAGED]: ["../assets/runtime/buildings/生態保護區-3d-damaged.png", "../assets/runtime/buildings/生態保護區-3d.png", "../assets/buildings/source/生態保護區.png"],
  [Building.SHELTER]: ["../assets/runtime/buildings/避難中心-3d.png", "../assets/buildings/source/避難中心.png"],
  [SHELTER_DAMAGED]: ["../assets/runtime/buildings/避難中心-3d-damaged.png", "../assets/runtime/buildings/避難中心-3d.png", "../assets/buildings/source/避難中心.png"],
  [Building.RETAINING_WALL]: ["../assets/runtime/buildings/擋土牆-3d.png", "../assets/buildings/source/擋土牆.png"],
  [RETAINING_WALL_DAMAGED]: ["../assets/runtime/buildings/擋土牆-3d-damaged.png", "../assets/runtime/buildings/擋土牆-3d.png", "../assets/buildings/source/擋土牆.png"],
  [Building.DETENTION_BASIN]: ["../assets/runtime/buildings/滯洪池-3d.png", "../assets/buildings/source/滯洪池.png"],
  [DETENTION_BASIN_DAMAGED]: ["../assets/runtime/buildings/滯洪池-3d-damaged.png", "../assets/runtime/buildings/滯洪池-3d.png", "../assets/buildings/source/滯洪池.png"],
  [Building.MONITORING_STATION]: ["../assets/runtime/buildings/防災監測站-3d.png", "../assets/buildings/source/防災監測站.png"],
  [MONITORING_STATION_DAMAGED]: ["../assets/runtime/buildings/防災監測站-3d-damaged.png", "../assets/runtime/buildings/防災監測站-3d.png", "../assets/buildings/source/防災監測站.png"],
  [Building.GREEN_PARK]: ["../assets/runtime/buildings/綠地公園-3d.png", "../assets/buildings/source/綠地公園.png"],
  [GREEN_PARK_DAMAGED]: ["../assets/runtime/buildings/綠地公園-3d-damaged.png", "../assets/runtime/buildings/綠地公園-3d.png", "../assets/buildings/source/綠地公園.png"],
  [RUIN_FOUNDATION]: ["../assets/runtime/buildings/殘破的地基-3d.png", "../assets/buildings/source/殘破的地基.png"],
};

const buildingCardImagePaths = {
  [Building.RESIDENTIAL]: "assets/runtime/buildings/住宅區-3d.png",
  [Building.COMMERCIAL]: "assets/runtime/buildings/商業區-3d.png",
  [Building.INDUSTRIAL]: "assets/runtime/buildings/工業區-3d.png",
  [Building.TOURISM]: "assets/runtime/buildings/觀光區-3d.png",
  [Building.ECO_PARK]: "assets/runtime/buildings/生態保護區-3d.png",
  [Building.SHELTER]: "assets/runtime/buildings/避難中心-3d.png",
  [Building.RETAINING_WALL]: "assets/runtime/buildings/擋土牆-3d.png",
  [Building.DETENTION_BASIN]: "assets/runtime/buildings/滯洪池-3d.png",
  [Building.MONITORING_STATION]: "assets/runtime/buildings/防災監測站-3d.png",
  [Building.GREEN_PARK]: "assets/runtime/buildings/綠地公園-3d.png",
  [RUIN_FOUNDATION]: "assets/runtime/buildings/殘破的地基-3d.png",
};

const buildingCardUpgradeImagePaths = {
  [Building.RESIDENTIAL]: {
    2: "assets/runtime/buildings/住宅區-lv2-3d.png",
    3: "assets/runtime/buildings/住宅區-lv3-3d.png",
  },
  [Building.COMMERCIAL]: {
    2: "assets/runtime/buildings/商業區-lv2-3d.png",
    3: "assets/runtime/buildings/商業區-lv3-3d.png",
  },
  [Building.INDUSTRIAL]: {
    2: "assets/runtime/buildings/工業區-lv2-3d.png",
    3: "assets/runtime/buildings/工業區-lv3-3d.png",
  },
  [Building.TOURISM]: {
    2: "assets/runtime/buildings/觀光區-lv2-3d.png",
    3: "assets/runtime/buildings/觀光區-lv3-3d.png",
  },
};

const buildingCardFallbackImagePaths = {
  [Building.RESIDENTIAL]: "assets/buildings/source/Residential Zone Lv1.png",
  [Building.COMMERCIAL]: "assets/buildings/source/commercial Zone Lv1.png",
  [Building.INDUSTRIAL]: "assets/buildings/source/Industrial Zone Lv1.png",
  [Building.TOURISM]: "assets/buildings/source/觀光區lv1_1.png",
  [Building.ECO_PARK]: "assets/buildings/source/生態保護區.png",
  [Building.SHELTER]: "assets/buildings/source/避難中心.png",
  [Building.RETAINING_WALL]: "assets/buildings/source/擋土牆.png",
  [Building.DETENTION_BASIN]: "assets/buildings/source/滯洪池.png",
  [Building.MONITORING_STATION]: "assets/buildings/source/防災監測站.png",
  [Building.GREEN_PARK]: "assets/buildings/source/綠地公園.png",
  [RUIN_FOUNDATION]: "assets/buildings/source/殘破的地基.png",
};

const images = {};
const loadedAssetSources = {};
const opaqueImageBoundsCache = new WeakMap();
const filteredImageCache = new WeakMap();
const ruinFloorAnchorsCache = new WeakMap();
let selectedBuild = null;
let selectedSurvey = "";
let repairMode = false;
let demolishMode = false;
let cleanupMode = false;
let upgradeMode = false;
let pendingDemolishTile = null;
let pendingCleanupTile = null;
let pendingUpgradeTile = null;
let pendingTouchBuild = null;
let selectedTile = null;
let geologyInfoDrawerOpen = false;
let worksTab = "survey";
let hazardMode = "none";
let hoverTile = null;
let lastMapPointerType = "mouse";
let gameEnded = false;
let turnAdvancing = false;
let turnSequenceId = 0;
let disasterPresentationBusy = false;
let disasterOccurrenceAnimation = null;
let disasterDamageAnimation = null;
let constructionCompletionAnimation = null;
let repairCompletionAnimation = null;
let cleanupCompletionAnimation = null;
let replayCount = 0;
let mapSeed = 0;
let scenarioSeed = 1;
let randomSource = RULE_MATH.createSeededRandom(scenarioSeed);
let suppressMapClick = false;
let testRandomDisastersDisabled = false;
let testPostSettlementMetrics = null;
let activeStory = null;
let storyResolve = null;
let storyResultTimer = null;
let disasterHistoryFilterYear = "all";
let disasterHistoryFilterType = "all";
let disasterInfoTab = "stats";
let explorationHistoryFilterYear = "all";
let explorationHistoryFilterSeason = "all";
let explorationHistoryFilterType = "all";
const eventBuildingFocusIndices = new Map();

const mapDrag = {
  pointerId: null,
  lastX: 0,
  lastY: 0,
  lastTime: 0,
  distance: 0,
  velocityX: 0,
  velocityY: 0,
  history: [],
};
let mapMotionFrame = null;
let populationAnimationFrame = null;
let populationAnimationLastRender = 0;
let populationActivityEnabled = true;
let populationVisualValue = null;
let populationMotionTransition = null;
let populationEmergencyMotion = null;
let disasterHistoryHighlight = null;
let disasterReportReveal = null;
let disasterReportPanelOpen = false;
let disasterReportHideTimer = null;
let lastDisasterReportData = null;
let disasterLearningSelectedChoice = "";
let contextDialogueQueue = [];
let contextDialogueIndex = 0;
let contextDialogueKey = "";
let contextDialogueCompletion = null;
let contextDialogueAdvanceLocked = false;
let contextDialogueAdvanceTimer = null;
let contextDialogueTransitionTimer = null;
let contextDialogueTransitioning = false;
let contextDialogueIdentityAnimation = null;
let contextDialogueIdentityRenderedKey = "";
let contextDialogueIdentityTargetKey = "";
let contextDialogueIdentityToken = 0;
let contextDialogueTypingFrame = null;
let contextDialogueTypingKey = "";
let contextDialogueTypingText = "";
let contextDialogueTypingComplete = true;
let dialogueTypewriterEnabled = true;
let dialogueTypewriterSpeed = "normal";
let dialogueAutoPlayEnabled = false;
let contextDialogueAutoPlayTimer = null;
let dialogueTypingSoundEnabled = true;
let dialogueTypingLastSoundTime = 0;
let guidanceCollapsed = false;
let lastGuidanceCandidateKey = "";
const autoExpandedGuidanceKeys = new Set();
let municipalInfoDrawerOpen = false;
let activeWorkspacePanel = null;
let desktopLeftCollapsed = false;
let desktopRightCollapsed = false;
let desktopBlockingSidebarKey = "";
let desktopBlockingRightRestore = false;
let desktopBlockingUserOverrideKey = "";
let mapResizeFrame = null;
let mapResizeObserver = null;
let mapSafeViewportSnapshot = null;
let activeGuidanceCandidate = null;
let lastGuidanceRenderKey = "";
const scrollerMotion = new WeakMap();
const buildCardPreviewLevels = new Map();
const buildTableSort = { key: "default", direction: null };
let buildTableSortRevision = 0;
const detailsAnimations = new WeakMap();
let eventHideTimer = null;
let responseCardMode = "event";
let responseChoiceDraft = null;
let actionToastTimer = null;
let autoSaveEnabled = true;
let researchActiveStartedAt = null;
let researchHeartbeatTimer = null;
let researchHeartbeatCount = 0;
let researchStartupReady = false;
let researchStartPurpose = "new";
let pendingResearchReplacementCode = "";
let musicDesiredPlaying = false;
let musicVisibilityPaused = false;
let musicLoadFailed = false;
let musicVolume = DEFAULT_MUSIC_VOLUME;
let musicFadeFrame = null;
let policyAudioContext = null;
const SAVE_KEY = "read-land-classroom-save";
const UI_PREFERENCES_KEY = "read-land-ui-preferences";
const RESEARCH_HEARTBEAT_MS = 10000;
const RESEARCH_SAVE_EVERY_HEARTBEATS = 3;

function createStoryState() {
  return {
    seenChapters: [],
    freeMediumSurveys: 0,
  };
}

function normalizeStoryState(value, turn = state.turn, legacy = false) {
  if (!value || typeof value !== "object") {
    const story = createStoryState();
    if (legacy) {
      const loadedYear = Math.ceil(clamp(Number(turn) || 1, 1, MAX_TURN) / 4);
      story.seenChapters = RULES.story.chapters.filter((chapter) => chapter.year <= loadedYear).map((chapter) => chapter.year);
    }
    return story;
  }
  return {
    seenChapters: [...new Set((Array.isArray(value.seenChapters) ? value.seenChapters : []).map(Number))]
      .filter((year) => year === 1),
    freeMediumSurveys: clamp(Math.round(Number(value.freeMediumSurveys) || 0), 0, 3),
  };
}

function createSeasonMissionsState() {
  return { turn: 0, status: "inactive", items: [] };
}

function createDisasterRecoveryBacklog() {
  return [];
}

function disasterRecoveryKindForTile(tile) {
  if (!tile) return null;
  if (state.ruins.some((item) => item.x === tile.x && item.y === tile.y)) return "cleanup";
  if (tile.building !== Building.NONE && tile.hp > 0 && tile.hp < 100) return "repair";
  return null;
}

function normalizeDisasterRecoveryCandidate(candidate) {
  const x = Math.round(Number(candidate?.x));
  const y = Math.round(Number(candidate?.y));
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  const tile = getTile(x, y);
  const kind = disasterRecoveryKindForTile(tile);
  if (!tile || !kind || (candidate?.kind && candidate.kind !== kind)) return null;
  return {
    id: String(candidate?.id ?? `recovery-${x}-${y}`),
    kind,
    x,
    y,
    building: candidate?.building ?? tile.building,
    disasterKey: candidate?.disasterKey ?? null,
    disasterName: String(candidate?.disasterName ?? "災害"),
    disasterTurn: Math.max(1, Math.round(Number(candidate?.disasterTurn) || 1)),
    damage: Math.max(0, Math.round(Number(candidate?.damage) || 0)),
  };
}

function rebuildDisasterRecoveryBacklogFromHistory() {
  const candidates = [];
  [...(state.disasterHistory ?? [])].reverse().forEach((record) => {
    (record.sites ?? []).forEach((site) => {
      const tile = getTile(site.x, site.y);
      const kind = disasterRecoveryKindForTile(tile);
      if (!kind) return;
      const existing = candidates.find((item) => item.x === site.x && item.y === site.y);
      const candidate = normalizeDisasterRecoveryCandidate({
        id: `${record.chainId ?? record.disasterKey ?? "disaster"}-${record.year ?? 1}-${record.season ?? ""}-${site.x}-${site.y}`,
        kind,
        x: site.x,
        y: site.y,
        building: site.building,
        disasterKey: record.disasterKey,
        disasterName: record.variantLabel ?? record.type,
        disasterTurn: Math.max(1, ((Number(record.year) || 1) - 1) * 4 + Math.max(1, SEASONS.findIndex((season) => season.label === record.season) + 1)),
        damage: site.damage,
      });
      if (!candidate) return;
      if (existing) Object.assign(existing, candidate);
      else candidates.push(candidate);
    });
  });
  return candidates;
}

function normalizeDisasterRecoveryBacklog(value, { rebuild = false } = {}) {
  const source = Array.isArray(value) ? value : rebuild ? rebuildDisasterRecoveryBacklogFromHistory() : [];
  const unique = new Map();
  source.map(normalizeDisasterRecoveryCandidate).filter(Boolean).forEach((candidate) => {
    unique.set(`${candidate.x},${candidate.y}`, candidate);
  });
  return [...unique.values()];
}

function normalizeSeasonMissionsState(value) {
  if (!value || typeof value !== "object") return createSeasonMissionsState();
  const turn = Math.max(0, Math.round(Number(value.turn) || 0));
  const validMetrics = Object.keys(RULES.seasonMissions.metricIncrements);
  const validActions = [...Object.keys(RULES.seasonMissions.actionTargets), "repair"];
  const items = (Array.isArray(value.items) ? value.items : []).slice(0, RULES.seasonMissions.count).map((item) => {
    const metric = validMetrics.includes(item?.metric) ? item.metric : null;
    const action = validActions.includes(item?.action) ? item.action : null;
    const kind = item?.kind === "action" || (!metric && action) ? "action" : "metric";
    if (kind === "metric" && !metric) return null;
    if (kind === "action" && !action) return null;
    const baseline = clamp(Math.round(Number(item.baseline) || 0), 0, RULES.seasonMissions.maximum);
    const actionTarget = RULES.seasonMissions.actionTargets[action] ?? 1;
    const target = kind === "action"
      ? Math.max(1, Math.round(Number(item.target) || actionTarget))
      : clamp(Math.round(Number(item.target) || baseline), baseline, RULES.seasonMissions.maximum);
    const rewarded = Boolean(item.rewarded);
    const storedReward = Math.max(0, Math.round(Number(item.rewardMoney) || 0));
    const configuredReward = RULES.seasonMissions.actionRewards?.[action]
      ?? RULES.seasonMissions.rewardMoney;
    return {
      id: String(item.id ?? `${turn}-${kind === "action" ? action : metric}`),
      kind,
      metric,
      action,
      baseline,
      target,
      progress: kind === "action" ? clamp(Math.round(Number(item.progress) || 0), 0, target) : 0,
      maintain: kind === "metric" && Boolean(item.maintain),
      completed: Boolean(item.completed),
      rewarded,
      expired: Boolean(item.expired),
      rewardMoney: rewarded && storedReward > 0 ? storedReward : configuredReward,
      candidateSites: kind === "action" && Array.isArray(item.candidateSites)
        ? item.candidateSites.map((site) => ({ x: Math.round(Number(site.x)), y: Math.round(Number(site.y)) }))
          .filter((site) => Number.isInteger(site.x) && Number.isInteger(site.y) && getTile(site.x, site.y))
        : [],
    };
  }).filter(Boolean);
  return {
    turn,
    status: ["inactive", "active", "complete", "settled"].includes(value.status) ? value.status : "inactive",
    items,
  };
}

const explorationHistoryTypeLabels = {
  survey: "探勘",
  construction: "建設工程",
  event: "季節事件",
  disaster: "災害應變",
  mission: "短期任務",
  settlement: "季末結算",
  system: "任期紀錄",
};
const explorationMetricKeys = ["money", "fiscal", "population", "safety", "environment", "satisfaction"];
const EXPLORATION_MAJOR_CHANGE_THRESHOLD = 5;
let explorationMetricChartFocus = "all";

function normalizeResearchSnapshot(value) {
  if (!value || typeof value !== "object") return null;
  const completedTurns = clamp(Math.round(Number(value.completedTurns) || 0), 0, MAX_TURN);
  const effectiveSeconds = Math.max(0, Math.floor(Number(value.effectiveSeconds) || 0));
  const count = (key) => Math.max(0, Math.round(Number(value[key]) || 0));
  const totalDevelopmentCount = count("totalDevelopmentCount");
  const applicableRiskDevelopmentCount = count("applicableRiskDevelopmentCount");
  const highRiskDevelopmentCount = Math.min(count("highRiskDevelopmentCount"), totalDevelopmentCount);
  const fullyProtectedDevelopmentCount = Math.min(count("fullyProtectedDevelopmentCount"), applicableRiskDevelopmentCount);
  return {
    recordType: value.recordType === "期末" ? "期末" : value.recordType === "目前" ? "目前" : "季末",
    completedTurns,
    effectiveSeconds,
    highRiskDevelopmentCount,
    totalDevelopmentCount,
    fullyProtectedDevelopmentCount,
    applicableRiskDevelopmentCount,
    riskDevelopmentRatio: totalDevelopmentCount > 0 ? highRiskDevelopmentCount / totalDevelopmentCount : null,
    disasterPlanningRatio: applicableRiskDevelopmentCount > 0
      ? fullyProtectedDevelopmentCount / applicableRiskDevelopmentCount
      : null,
  };
}

const DISASTER_LEARNING_VERSION = 1;
const DISASTER_LEARNING_KEYS = new Set(["flood", "earthquake", "landslide", "typhoon"]);
const DISASTER_LEARNING_STEPS = ["reflectionInitial", "reflectionReview", "concept", "experiment", "prediction"];

function createAnonymousResearchSessionId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `SESSION-${Date.now().toString(36)}-${Math.trunc(performance.now()).toString(36)}`.toUpperCase();
}

function createDisasterLearningState() {
  return {
    version: DISASTER_LEARNING_VERSION,
    nextSequence: 1,
    activeEventId: null,
    reviewMode: false,
    cycles: [],
    entries: [],
  };
}

function normalizeLearningText(value, maxLength = 240) {
  return `${value ?? ""}`.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function normalizeDisasterLearningCycle(value) {
  if (!value || typeof value !== "object" || !value.eventId) return null;
  const statusKeys = new Set(["pending", "in_progress", "deferred", "completed", "skipped", "waiting_followup", "no_followup"]);
  const stepKeys = new Set(["followup", ...DISASTER_LEARNING_STEPS]);
  const actualActions = Array.isArray(value.actualActions) ? value.actualActions.filter(Boolean).map((action) => ({ ...action })) : [];
  return {
    eventId: `${value.eventId}`,
    turn: Math.max(1, Math.round(Number(value.turn) || 1)),
    year: Math.max(1, Math.round(Number(value.year) || 1)),
    season: `${value.season ?? ""}`,
    disasterKey: DISASTER_LEARNING_KEYS.has(value.disasterKey) ? value.disasterKey : "flood",
    displayName: `${value.displayName ?? "災害"}`,
    scaleKey: `${value.scaleKey ?? ""}`,
    scaleLabel: `${value.scaleLabel ?? ""}`,
    variantKey: value.variantKey ?? null,
    status: statusKeys.has(value.status) ? value.status : "pending",
    step: stepKeys.has(value.step) ? value.step : "reflectionInitial",
    reviewOfEventId: value.reviewOfEventId ? `${value.reviewOfEventId}` : null,
    snapshot: value.snapshot && typeof value.snapshot === "object" ? value.snapshot : { sites: [] },
    result: value.result && typeof value.result === "object" ? value.result : { sites: [] },
    answers: value.answers && typeof value.answers === "object" ? { ...value.answers } : {},
    viewedData: Array.isArray(value.viewedData) ? value.viewedData.map((item) => ({ ...item })) : [],
    actualActions,
    followUp: value.followUp && typeof value.followUp === "object" ? { ...value.followUp } : null,
  };
}

function normalizeDisasterLearning(value) {
  if (!value || typeof value !== "object") return createDisasterLearningState();
  const cycles = (Array.isArray(value.cycles) ? value.cycles : [])
    .map(normalizeDisasterLearningCycle)
    .filter(Boolean)
    .filter((cycle, index, list) => index === list.findIndex((item) => item.eventId === cycle.eventId));
  const entries = (Array.isArray(value.entries) ? value.entries : [])
    .filter((entry) => entry && typeof entry === "object" && entry.eventId)
    .map((entry) => ({ ...entry, sequence: Math.max(1, Math.round(Number(entry.sequence) || 1)) }))
    .sort((left, right) => left.sequence - right.sequence);
  const activeEventId = cycles.some((cycle) => cycle.eventId === value.activeEventId && !["skipped", "waiting_followup", "no_followup"].includes(cycle.status))
    ? value.activeEventId
    : null;
  return {
    version: DISASTER_LEARNING_VERSION,
    nextSequence: Math.max(Math.round(Number(value.nextSequence) || 1), (entries.at(-1)?.sequence ?? 0) + 1),
    activeEventId,
    reviewMode: Boolean(activeEventId && value.reviewMode),
    cycles,
    entries,
  };
}

function createResearchSession(studentCode) {
  const normalizedCode = RESEARCH.normalizeStudentCode(studentCode);
  if (!RESEARCH.validStudentCode(normalizedCode)) return null;
  return {
    version: RESEARCH.DATA_VERSION,
    sessionId: createAnonymousResearchSessionId(),
    studentCode: normalizedCode,
    effectiveMs: 0,
    completedTurns: 0,
    snapshots: [],
    ended: false,
  };
}

function normalizeResearchSession(value) {
  if (!value || typeof value !== "object" || Number(value.version) !== RESEARCH.DATA_VERSION) return null;
  const studentCode = RESEARCH.normalizeStudentCode(value.studentCode);
  if (!RESEARCH.validStudentCode(studentCode)) return null;
  const snapshots = (Array.isArray(value.snapshots) ? value.snapshots : [])
    .map(normalizeResearchSnapshot)
    .filter((snapshot) => snapshot?.recordType === "季末")
    .sort((left, right) => left.completedTurns - right.completedTurns)
    .filter((snapshot, index, list) => index === list.findIndex((item) => item.completedTurns === snapshot.completedTurns));
  return {
    version: RESEARCH.DATA_VERSION,
    sessionId: typeof value.sessionId === "string" && value.sessionId.trim()
      ? value.sessionId.trim()
      : createAnonymousResearchSessionId(),
    studentCode,
    effectiveMs: Math.max(0, Number(value.effectiveMs) || 0),
    completedTurns: clamp(
      Math.max(Math.round(Number(value.completedTurns) || 0), snapshots.at(-1)?.completedTurns ?? 0),
      0,
      MAX_TURN,
    ),
    snapshots,
    ended: Boolean(value.ended),
  };
}

const RESEARCH_CSV_HEADERS = [
  "學生代碼",
  "資料類型",
  "遊戲場次",
  "遊戲季度",
  "事件識別碼",
  "災種",
  "Kolb 階段",
  "操作順序",
  "紀錄類型",
  "角色",
  "對話題目",
  "系統提示",
  "學生選項",
  "學生自填文字",
  "地塊或設施識別",
  "規劃原則",
  "預計策略",
  "預測",
  "實際操作",
  "後續事件識別碼",
  "後續觀察",
  "對話狀態",
  "有效遊戲時間（秒）",
  "完成回合數",
  "風險區域開發比例",
  "防災規劃比例",
  "紀錄時間點",
  "高風險區域建設數",
  "總建設數",
  "具有完整防護建設數",
  "適用風險建設總數",
];

function researchSessionReady() {
  return Boolean(state.researchSession && RESEARCH.validStudentCode(state.researchSession.studentCode));
}

function flushResearchActiveTime(now = performance.now(), { restart = false } = {}) {
  if (researchActiveStartedAt === null) return;
  const startedAt = researchActiveStartedAt;
  researchActiveStartedAt = null;
  if (!researchSessionReady() || state.researchSession.ended || gameEnded) return;
  const elapsed = clamp(Number(now) - startedAt, 0, 15000);
  state.researchSession.effectiveMs += elapsed;
  if (restart) researchActiveStartedAt = Number(now);
}

function updateResearchTimerState() {
  flushResearchActiveTime();
  if (researchSessionReady() && !state.researchSession.ended && !gameEnded && !document.hidden) {
    researchActiveStartedAt = performance.now();
  }
}

function stopResearchTimer({ ended = false } = {}) {
  flushResearchActiveTime();
  researchActiveStartedAt = null;
  if (ended && researchSessionReady()) state.researchSession.ended = true;
  if (researchHeartbeatTimer !== null) window.clearInterval(researchHeartbeatTimer);
  researchHeartbeatTimer = null;
}

function startResearchTimer() {
  if (!researchSessionReady() || state.researchSession.ended || gameEnded) return;
  updateResearchTimerState();
  if (researchHeartbeatTimer !== null) return;
  researchHeartbeatTimer = window.setInterval(() => {
    updateResearchTimerState();
    researchHeartbeatCount += 1;
    renderResearchDataPanel();
    if (researchHeartbeatCount % 3 === 0) saveGame();
  }, 10000);
}

function researchDevelopmentInputs() {
  return state.grid.flat()
    .filter((tile) => tile.researchPlayerBuilt
      && tile.building !== Building.NONE
      && tile.hp > 0
      && !isDisasterFacility(tile.building))
    .map((tile) => ({
      active: true,
      risks: {
        earthquake: Math.max(Number(tile.risks?.fault) || 0, Number(tile.risks?.liquefaction) || 0),
        landslide: effectiveLandslideRiskForTile(tile),
        flood: Number(tile.risks?.flood) || 0,
        stormSurge: Number(tile.risks?.stormSurge) || 0,
      },
      protections: {
        earthquake: hasNeighborBuilding(tile, Building.SHELTER),
        landslide: hasNeighborBuilding(tile, Building.RETAINING_WALL),
        flood: hasNeighborBuilding(tile, Building.DETENTION_BASIN) || hasNeighborBuilding(tile, Building.GREEN_PARK),
        stormSurge: hasNeighborBuilding(tile, Building.SHELTER),
      },
    }));
}

function currentResearchSummary() {
  return RESEARCH.summarizeDevelopments(researchDevelopmentInputs());
}

function createResearchSnapshot(recordType = "目前") {
  if (!researchSessionReady()) return null;
  flushResearchActiveTime(performance.now(), { restart: !state.researchSession.ended && !gameEnded && !document.hidden });
  const summary = currentResearchSummary();
  return normalizeResearchSnapshot({
    recordType,
    completedTurns: state.researchSession.completedTurns,
    effectiveSeconds: Math.floor(state.researchSession.effectiveMs / 1000),
    ...summary,
  });
}

function recordResearchSettlementSnapshot() {
  if (!researchSessionReady()) return null;
  state.researchSession.completedTurns = clamp(state.turn, 0, MAX_TURN);
  const snapshot = createResearchSnapshot("季末");
  if (!snapshot) return null;
  const index = state.researchSession.snapshots.findIndex((item) => item.completedTurns === snapshot.completedTurns);
  if (index === -1) state.researchSession.snapshots.push(snapshot);
  state.researchSession.snapshots.sort((left, right) => left.completedTurns - right.completedTurns);
  renderResearchDataPanel();
  return snapshot;
}

function researchExportSnapshots() {
  if (!researchSessionReady()) return [];
  const snapshots = state.researchSession.snapshots.map((snapshot) => ({ ...snapshot }));
  const current = createResearchSnapshot(state.researchSession.ended || gameEnded ? "期末" : "目前");
  if (current) snapshots.push(current);
  return snapshots;
}

function researchLearningCsvRows() {
  if (!researchSessionReady()) return [];
  return state.disasterLearning.entries.map((entry) => ({
    "學生代碼": state.researchSession.studentCode,
    "資料類型": "災害互動",
    "遊戲場次": state.researchSession.sessionId,
    "遊戲季度": entry.gameQuarter ?? `第 ${entry.year} 年 ${entry.season}`,
    "事件識別碼": entry.eventId,
    "災種": entry.disasterName ?? entry.disasterKey ?? "",
    "Kolb 階段": entry.stage ?? "",
    "操作順序": entry.sequence,
    "紀錄類型": entry.recordType ?? "",
    "角色": entry.role ?? "",
    "對話題目": entry.prompt ?? "",
    "系統提示": entry.systemHint ?? "",
    "學生選項": entry.studentOption ?? "",
    "學生自填文字": entry.studentText ?? "",
    "地塊或設施識別": entry.targets ?? "",
    "規劃原則": entry.principle ?? "",
    "預計策略": entry.strategy ?? "",
    "預測": entry.prediction ?? "",
    "實際操作": entry.actualAction ?? "",
    "後續事件識別碼": entry.followUpEventId ?? "",
    "後續觀察": entry.followUpObservation ?? "",
    "對話狀態": entry.status ?? "",
    "有效遊戲時間（秒）": entry.effectiveSeconds ?? "",
    "完成回合數": entry.completedTurns ?? "",
    "風險區域開發比例": "",
    "防災規劃比例": "",
    "紀錄時間點": "互動",
    "高風險區域建設數": "",
    "總建設數": "",
    "具有完整防護建設數": "",
    "適用風險建設總數": "",
  }));
}

function researchCsvRows() {
  if (!researchSessionReady()) return [];
  const metricRows = researchExportSnapshots().map((snapshot) => ({
    "學生代碼": state.researchSession.studentCode,
    "資料類型": "城市快照",
    "遊戲場次": state.researchSession.sessionId,
    "遊戲季度": snapshot.completedTurns ? `完成第 ${snapshot.completedTurns} 回合` : "開局",
    "事件識別碼": "",
    "災種": "",
    "Kolb 階段": "",
    "操作順序": "",
    "紀錄類型": "城市數值",
    "角色": "",
    "對話題目": "",
    "系統提示": "",
    "學生選項": "",
    "學生自填文字": "",
    "地塊或設施識別": "",
    "規劃原則": "",
    "預計策略": "",
    "預測": "",
    "實際操作": "",
    "後續事件識別碼": "",
    "後續觀察": "",
    "對話狀態": "",
    "有效遊戲時間（秒）": snapshot.effectiveSeconds,
    "完成回合數": snapshot.completedTurns,
    "風險區域開發比例": RESEARCH.formatRatio(snapshot.riskDevelopmentRatio),
    "防災規劃比例": RESEARCH.formatRatio(snapshot.disasterPlanningRatio),
    "紀錄時間點": snapshot.recordType,
    "高風險區域建設數": snapshot.highRiskDevelopmentCount,
    "總建設數": snapshot.totalDevelopmentCount,
    "具有完整防護建設數": snapshot.fullyProtectedDevelopmentCount,
    "適用風險建設總數": snapshot.applicableRiskDevelopmentCount,
  }));
  return [...metricRows, ...researchLearningCsvRows()];
}

function researchCsvText() {
  return RESEARCH.csvText(RESEARCH_CSV_HEADERS, researchCsvRows());
}

function localTimestamp(date = new Date()) {
  const pair = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pair(date.getMonth() + 1)}${pair(date.getDate())}-${pair(date.getHours())}${pair(date.getMinutes())}`;
}

function downloadResearchCsv() {
  if (!researchSessionReady()) {
    showActionToast("此存檔沒有完整研究紀錄，請重新開始新局");
    return false;
  }
  const blob = new Blob([researchCsvText()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `讀地_${state.researchSession.studentCode}_${localTimestamp()}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  showActionToast("研究 CSV 已匯出");
  return true;
}

function formatResearchDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const pair = (value) => String(value).padStart(2, "0");
  return `${pair(Math.floor(total / 3600))}:${pair(Math.floor((total % 3600) / 60))}:${pair(total % 60)}`;
}

function researchRatioLabel(value, numerator, denominator) {
  if (!Number.isFinite(value)) return "NA";
  return `${Math.round(value * 100)}％（${numerator}／${denominator}）`;
}

function renderResearchDataPanel() {
  if (!ui.researchDataPanel) return;
  const session = state.researchSession;
  const enabled = researchSessionReady();
  const summary = enabled ? currentResearchSummary() : null;
  const effectiveSeconds = enabled
    ? Math.floor((session.effectiveMs + (researchActiveStartedAt === null ? 0 : clamp(performance.now() - researchActiveStartedAt, 0, 15000))) / 1000)
    : 0;
  ui.researchDataMeta.textContent = enabled ? `完成 ${session.completedTurns}／${MAX_TURN}` : "未啟用";
  ui.researchStudentCode.textContent = enabled ? session.studentCode : "—";
  ui.researchEffectiveTime.textContent = formatResearchDuration(effectiveSeconds);
  ui.researchCompletedTurns.textContent = `${enabled ? session.completedTurns : 0}／${MAX_TURN}`;
  ui.researchRiskDevelopment.textContent = enabled
    ? researchRatioLabel(summary.riskDevelopmentRatio, summary.highRiskDevelopmentCount, summary.totalDevelopmentCount)
    : "NA";
  ui.researchDisasterPlanning.textContent = enabled
    ? researchRatioLabel(summary.disasterPlanningRatio, summary.fullyProtectedDevelopmentCount, summary.applicableRiskDevelopmentCount)
    : "NA";
  ui.researchExport.disabled = !enabled;
  ui.researchDataNote.textContent = enabled
    ? "資料只保存在此瀏覽器與下載檔案，不會自動上傳。"
    : "此為更新前存檔，缺少完整來源與時間資料；重新開始新局後才能匯出。";
}

function disasterLearningCycle(eventId) {
  return state.disasterLearning.cycles.find((cycle) => cycle.eventId === eventId) ?? null;
}

function activeDisasterLearningCycle() {
  return disasterLearningCycle(state.disasterLearning.activeEventId);
}

function disasterLearningStatusLabel(status) {
  return {
    pending: "待處理",
    in_progress: "進行中",
    deferred: "稍後處理",
    completed: "已完成",
    skipped: "已跳過",
    waiting_followup: "等待後續事件",
    no_followup: "尚未觀察到後續結果",
  }[status] ?? "待處理";
}

function recordDisasterLearningEntry(cycle, values = {}) {
  if (!cycle) return null;
  flushResearchActiveTime(performance.now(), { restart: !document.hidden });
  const entry = {
    id: `learning-${state.disasterLearning.nextSequence}`,
    sequence: state.disasterLearning.nextSequence,
    eventId: cycle.eventId,
    turn: cycle.turn,
    year: cycle.year,
    season: cycle.season,
    gameQuarter: `第 ${cycle.year} 年 ${cycle.season}｜第 ${cycle.turn} 季`,
    disasterKey: cycle.disasterKey,
    disasterName: cycle.displayName,
    stage: "",
    recordType: "",
    role: "",
    prompt: "",
    systemHint: "",
    studentOption: "",
    studentText: "",
    targets: "",
    principle: "",
    strategy: "",
    prediction: "",
    actualAction: "",
    followUpEventId: "",
    followUpObservation: "",
    status: disasterLearningStatusLabel(cycle.status),
    effectiveSeconds: researchSessionReady() ? Math.floor(state.researchSession.effectiveMs / 1000) : "",
    completedTurns: researchSessionReady() ? state.researchSession.completedTurns : "",
    ...values,
  };
  state.disasterLearning.nextSequence += 1;
  state.disasterLearning.entries.push(entry);
  return entry;
}

function disasterLearningFacilityBuildings(disasterKey) {
  if (disasterKey === "flood") return [Building.DETENTION_BASIN, Building.GREEN_PARK];
  if (["earthquake", "typhoon"].includes(disasterKey)) return [Building.SHELTER];
  if (disasterKey === "landslide") return [Building.RETAINING_WALL];
  return [];
}

function disasterLearningRiskValue(tile, disasterKey) {
  if (!tile) return 0;
  if (disasterKey === "earthquake") return Math.max(Number(tile.risks?.fault) || 0, Number(tile.risks?.liquefaction) || 0);
  if (disasterKey === "landslide") return effectiveLandslideRiskForTile(tile);
  if (disasterKey === "typhoon") return Number(tile.risks?.stormSurge) || 0;
  return Number(tile.risks?.flood) || 0;
}

function disasterLearningEventId(index, locked = {}) {
  const sessionId = state.researchSession?.sessionId ?? `MAP-${scenarioSeed}`;
  const chain = locked.chainId ?? "single";
  return `${sessionId}-T${state.turn}-D${index}-${locked.key ?? "disaster"}-${chain}`.replace(/[^A-Za-z0-9_-]/g, "-");
}

function captureDisasterLearningSnapshot(disasterKey, impactTiles, centerTile, scale, variant, eventId) {
  const facilityBuildings = disasterLearningFacilityBuildings(disasterKey);
  const sites = impactTiles.map((tile) => {
    const protections = neighbors(tile)
      .filter((nearby) => facilityBuildings.includes(nearby.building) && nearby.hp > 0)
      .map((nearby) => ({
        x: nearby.x,
        y: nearby.y,
        building: nearby.building,
        label: buildingMeta[nearby.building]?.label ?? nearby.building,
        hp: nearby.hp,
      }));
    return {
      x: tile.x,
      y: tile.y,
      terrain: tile.terrain,
      building: tile.building,
      buildingName: buildingMeta[tile.building]?.label ?? "開發區",
      level: RULE_MATH.buildingLevel(tile.level),
      hp: tile.hp,
      population: tilePopulation(tile),
      surveyed: Boolean(tile.surveyed),
      relevantRisk: disasterLearningRiskValue(tile, disasterKey),
      risks: {
        flood: Number(tile.risks?.flood) || 0,
        fault: Number(tile.risks?.fault) || 0,
        liquefaction: Number(tile.risks?.liquefaction) || 0,
        landslide: effectiveLandslideRiskForTile(tile),
        stormSurge: Number(tile.risks?.stormSurge) || 0,
      },
      protections,
    };
  });
  return {
    eventId,
    capturedTurn: state.turn,
    center: { x: centerTile.x, y: centerTile.y },
    scaleKey: scale.key,
    scaleLabel: disasterScaleRangeLabel(scale),
    variantKey: variant?.key ?? null,
    sites,
  };
}

function disasterLearningTargets(sites = []) {
  return sites.map((site) => `${formatTileCoordinate(site.x, site.y)}${site.buildingName ? ` ${site.buildingName}` : ""}`).join("；");
}

function createDisasterLearningCycle({ eventId, disasterKey, displayName, scaleKey, scaleLabel, variantKey, snapshot, result }) {
  if (!DISASTER_LEARNING_KEYS.has(disasterKey) || !eventId) return null;
  const existing = disasterLearningCycle(eventId);
  if (existing) return existing;
  const previous = [...state.disasterLearning.cycles].reverse().find((cycle) => (
    cycle.disasterKey === disasterKey && cycle.status === "waiting_followup" && !cycle.followUp
  ));
  const cycle = normalizeDisasterLearningCycle({
    eventId,
    turn: state.turn,
    year: currentYear(),
    season: currentSeason().label,
    disasterKey,
    displayName,
    scaleKey,
    scaleLabel,
    variantKey,
    status: "pending",
    step: previous ? "followup" : "reflectionInitial",
    reviewOfEventId: previous?.eventId ?? null,
    snapshot,
    result,
  });
  state.disasterLearning.cycles.push(cycle);
  if (previous) {
    previous.followUp = {
      eventId,
      status: "ready",
      scaleLabel,
      affectedCount: result.sites?.length ?? 0,
      totalDamage: result.totalDamage ?? 0,
      populationLoss: result.populationLoss ?? 0,
      satisfactionLoss: result.satisfactionLoss ?? 0,
    };
  }
  recordDisasterLearningEntry(cycle, {
    stage: "具體經驗",
    recordType: "遊戲事件",
    role: "系統",
    prompt: `${displayName}受災快照`,
    systemHint: `${scaleLabel}｜影響 ${result.sites?.length ?? 0} 處、耐久損失 ${result.totalDamage ?? 0}、人口損失 ${result.populationLoss ?? 0}`,
    targets: disasterLearningTargets(result.sites),
    followUpEventId: previous?.eventId ?? "",
    status: disasterLearningStatusLabel(cycle.status),
  });
  return cycle;
}

function finalizeUnobservedDisasterLearning() {
  state.disasterLearning.cycles.forEach((cycle) => {
    if (cycle.status !== "waiting_followup") return;
    cycle.status = "no_followup";
    recordDisasterLearningEntry(cycle, {
      stage: "主動實驗",
      recordType: "後續狀態",
      role: "系統",
      systemHint: "任期內沒有再次出現可供比較的同類災害。",
      followUpObservation: "尚未觀察到後續結果",
      status: disasterLearningStatusLabel(cycle.status),
    });
  });
}

function latestAwaitingDisasterLearningCycle(disasterKey) {
  return [...state.disasterLearning.cycles].reverse().find((cycle) => (
    cycle.disasterKey === disasterKey && cycle.status === "waiting_followup"
  )) ?? null;
}

function recordDisasterLearningActualAction(action, tile, details = {}) {
  if (!tile) return null;
  const candidates = state.disasterLearning.cycles
    .filter((cycle) => cycle.status === "waiting_followup" && !cycle.followUp)
    .sort((left, right) => right.turn - left.turn);
  const cycle = candidates.find((item) => {
    const relevantFacilities = disasterLearningFacilityBuildings(item.disasterKey);
    if (["build", "rebuild"].includes(action)) return details.building === Building.RESIDENTIAL || relevantFacilities.includes(details.building);
    if (action === "demolish") return details.building !== Building.NONE && disasterLearningRiskValue(details.tileSnapshot ?? tile, item.disasterKey) >= 0.6;
    return false;
  });
  if (!cycle) return null;
  const record = {
    action,
    turn: state.turn,
    x: tile.x,
    y: tile.y,
    building: details.building ?? tile.building,
    buildingName: buildingMeta[details.building ?? tile.building]?.label ?? details.buildingName ?? "建築",
    cost: Number(details.cost) || 0,
    risk: disasterLearningRiskValue(details.tileSnapshot ?? tile, cycle.disasterKey),
  };
  cycle.actualActions.push(record);
  recordDisasterLearningEntry(cycle, {
    stage: "主動實驗",
    recordType: "遊戲實際操作",
    role: "玩家操作",
    targets: `${formatTileCoordinate(tile.x, tile.y)} ${record.buildingName}`,
    strategy: cycle.answers.strategyLabel ?? "",
    prediction: cycle.answers.predictionLabel ?? cycle.answers.predictionText ?? "",
    actualAction: `${action === "demolish" ? "拆除" : action === "rebuild" ? "重建" : "建造"}${record.buildingName}｜金幣 -${record.cost}`,
    status: disasterLearningStatusLabel(cycle.status),
  });
  saveGame();
  return record;
}

function showResearchStartDialog({ prefill = "", purpose = "new" } = {}) {
  stopResearchTimer();
  researchStartPurpose = purpose;
  pendingResearchReplacementCode = "";
  ui.researchStudentCodeInput.value = RESEARCH.normalizeStudentCode(prefill);
  ui.researchStudentCodeError.hidden = true;
  ui.researchStudentCodeError.textContent = "請輸入有效的學生代碼。";
  ui.researchStartDescription.textContent = purpose === "startup"
    ? "請輸入教師提供的學生代碼。相同代碼會接續本機存檔，不同代碼會建立新局。"
    : "請輸入教師提供的學生代碼，建立一筆新的遊戲紀錄。";
  ui.researchStartConfirm.disabled = purpose === "startup" && !researchStartupReady;
  ui.researchStartConfirm.textContent = ui.researchStartConfirm.disabled ? "遊戲準備中…" : purpose === "startup" ? "確認代碼" : "開始新局";
  if (!ui.researchStartDialog.open) ui.researchStartDialog.showModal?.();
  window.requestAnimationFrame(() => {
    ui.researchStartDialog.classList.add("materialized");
    ui.researchStudentCodeInput.focus();
    ui.researchStudentCodeInput.select();
  });
}

function createExplorationHistory() {
  return { initialized: false, nextSequence: 1, entries: [] };
}

function normalizeExplorationLocations(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : []).map((location) => {
    const x = Math.round(Number(location?.x));
    const y = Math.round(Number(location?.y));
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return null;
    const key = `${x},${y}`;
    if (seen.has(key)) return null;
    seen.add(key);
    return { x, y, label: String(location?.label ?? "") };
  }).filter(Boolean);
}

function normalizeExplorationMetricChanges(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([key, amount]) => explorationMetricKeys.includes(key) && Number.isFinite(Number(amount)))
    .map(([key, amount]) => [key, Number(amount)]));
}

function normalizeExplorationMetricSnapshot(value) {
  if (!value || typeof value !== "object") return null;
  const snapshot = {};
  for (const key of explorationMetricKeys) {
    const amount = Number(value[key]);
    if (!Number.isFinite(amount)) return null;
    snapshot[key] = clamp(amount, 0, key === "money" ? Number.MAX_SAFE_INTEGER : 100);
  }
  return snapshot;
}

function normalizeExplorationEntry(entry, index = 0) {
  if (!entry || typeof entry !== "object") return null;
  const turn = clamp(Math.round(Number(entry.turn) || 1), 1, MAX_TURN);
  const type = explorationHistoryTypeLabels[entry.type] ? entry.type : "system";
  const sequence = Math.max(1, Math.round(Number(entry.sequence) || index + 1));
  return {
    id: String(entry.id ?? `history-${sequence}`),
    sourceKey: String(entry.sourceKey ?? `history-${sequence}`),
    sequence,
    turn,
    year: clamp(Math.round(Number(entry.year) || Math.ceil(turn / 4)), 1, Math.ceil(MAX_TURN / 4)),
    season: SEASONS.some((season) => season.label === entry.season) ? entry.season : SEASONS[(turn - 1) % SEASONS.length].label,
    phase: RULES.responses.phases.includes(entry.phase) ? entry.phase : "planning",
    type,
    title: String(entry.title ?? explorationHistoryTypeLabels[type]),
    summary: String(entry.summary ?? ""),
    detail: String(entry.detail ?? ""),
    impact: String(entry.impact ?? ""),
    status: entry.status === "pending" ? "pending" : "resolved",
    metricChanges: normalizeExplorationMetricChanges(entry.metricChanges),
    metricSnapshot: normalizeExplorationMetricSnapshot(entry.metricSnapshot),
    locations: normalizeExplorationLocations(entry.locations),
    relatedKey: String(entry.relatedKey ?? ""),
  };
}

function normalizeExplorationHistory(value) {
  if (!value || typeof value !== "object") return createExplorationHistory();
  const entries = (Array.isArray(value.entries) ? value.entries : [])
    .map(normalizeExplorationEntry)
    .filter(Boolean)
    .sort((left, right) => left.sequence - right.sequence);
  const highestSequence = entries.reduce((highest, entry) => Math.max(highest, entry.sequence), 0);
  return {
    initialized: Boolean(value.initialized),
    nextSequence: Math.max(highestSequence + 1, Math.round(Number(value.nextSequence) || 1)),
    entries,
  };
}

function upsertExplorationEntry(sourceKey, data = {}, { persist = true } = {}) {
  if (!state.explorationHistory) state.explorationHistory = createExplorationHistory();
  const history = state.explorationHistory;
  const normalizedSourceKey = String(sourceKey || `history-${history.nextSequence}`);
  const existingIndex = history.entries.findIndex((entry) => entry.sourceKey === normalizedSourceKey);
  if (existingIndex >= 0) {
    const current = history.entries[existingIndex];
    history.entries[existingIndex] = normalizeExplorationEntry({
      ...current,
      ...data,
      id: current.id,
      sourceKey: current.sourceKey,
      sequence: current.sequence,
      metricChanges: data.metricChanges ?? current.metricChanges,
      metricSnapshot: Object.hasOwn(data, "metricSnapshot") ? data.metricSnapshot : metricSnapshot(),
      locations: data.locations ?? current.locations,
    }, existingIndex);
    renderExplorationHistory();
    if (persist) saveGame();
    return history.entries[existingIndex];
  }
  const turn = clamp(Math.round(Number(data.turn) || state.turn || 1), 1, MAX_TURN);
  const sequence = history.nextSequence;
  history.nextSequence += 1;
  const entry = normalizeExplorationEntry({
    ...data,
    id: `history-${sequence}`,
    sourceKey: normalizedSourceKey,
    sequence,
    turn,
    year: data.year ?? Math.ceil(turn / 4),
    season: data.season ?? SEASONS[(turn - 1) % SEASONS.length].label,
    phase: data.phase ?? state.seasonFlow?.phase ?? "planning",
    metricSnapshot: Object.hasOwn(data, "metricSnapshot") ? data.metricSnapshot : metricSnapshot(),
  }, history.entries.length);
  history.entries.push(entry);
  renderExplorationHistory();
  if (persist) saveGame();
  return entry;
}

function initializeExplorationHistory({ legacy = false, persist = true } = {}) {
  if (!state.explorationHistory) state.explorationHistory = createExplorationHistory();
  if (state.explorationHistory.initialized) return false;
  state.explorationHistory.initialized = true;
  upsertExplorationEntry(legacy ? "system-legacy-start" : "system-term-start", {
    type: "system",
    title: legacy ? "探索歷程開始記錄" : "市長任期開始",
    summary: legacy ? `系統自第 ${state.turn} 季起保存可確認的探索與治理行動。` : "完成新市長上任說明，城市治理與探索正式展開。",
    detail: legacy ? "更新前的操作不回填，避免將推測資料當成真實歷程。" : "任期共 5 年、20 季。",
    status: "resolved",
  }, { persist });
  return true;
}

function explorationPaymentSummary(payment) {
  if (!payment) return "金幣 -0";
  if (payment.type === "money") return `金幣 ${payment.amount > 0 ? "+" : ""}${payment.amount}`;
  const metric = explorationMetricLabels[payment.metric] ?? responseMetricLabels[payment.metric] ?? payment.metric;
  return `${metric} ${payment.amount > 0 ? "+" : ""}${payment.amount}`;
}

function explorationPaymentMetricChanges(payment) {
  if (!payment?.metric || !Number.isFinite(Number(payment.amount))) return {};
  return { [payment.metric]: Number(payment.amount) };
}

function eventExplorationSourceKey(turn = state.turn) {
  return `event-${turn}-${state.currentEvent?.name ?? "unknown"}`;
}

function disasterExplorationSourceKey(index, turn = state.turn) {
  const locked = state.seasonFlow?.lockedDisasters?.[index];
  const identity = locked?.chainId || `${locked?.key ?? "unknown"}-${locked?.x ?? "x"}-${locked?.y ?? "y"}`;
  return `disaster-${turn}-${index}-${identity}`;
}

function recordEventExplorationDecision(event, label, payment = null, { persist = true } = {}) {
  if (!event) return null;
  return upsertExplorationEntry(eventExplorationSourceKey(), {
    type: "event",
    title: event.name,
    summary: `選擇「${label}」`,
    detail: explorationPaymentSummary(payment),
    status: "pending",
    relatedKey: event.name,
  }, { persist });
}

function resolveEventExploration(changes, { persist = false } = {}) {
  const event = state.currentEvent;
  if (!event) return null;
  const responseLabel = state.seasonFlow.eventResponse?.label ?? "自動生效";
  const payment = state.seasonFlow.eventPayment;
  const result = explorationMetricSummary(changes) || "無直接數值變化";
  const metricChanges = { ...changes };
  Object.entries(explorationPaymentMetricChanges(payment)).forEach(([metric, amount]) => {
    metricChanges[metric] = (Number(metricChanges[metric]) || 0) + amount;
  });
  return upsertExplorationEntry(eventExplorationSourceKey(), {
    type: "event",
    title: event.name,
    summary: `選擇「${responseLabel}」`,
    detail: `${explorationPaymentSummary(payment)}｜${result}`,
    metricChanges,
    status: "resolved",
    relatedKey: event.name,
  }, { persist });
}

function createSeasonFlowState(phase = "planning") {
  return {
    phase,
    eventResponse: null,
    eventPayment: null,
    eventAppliedResult: null,
    lockedDisasters: [],
    disasterResponses: [],
    disasterPayments: [],
    responseConfirmed: [],
    responseIndex: 0,
    presentationStage: null,
    occurrencePlayed: [],
    damageApplied: [],
    resolvedDisasters: [],
    waivedMaintenanceTiles: [],
    settled: false,
    largeDisasterFormed: false,
  };
}

function normalizeSeasonFlowState(value) {
  if (!value || typeof value !== "object") return createSeasonFlowState("planning");
  const phase = RULES.responses.phases.includes(value.phase) ? value.phase : "planning";
  const legacyLocked = value.lockedDisaster && typeof value.lockedDisaster === "object" ? [value.lockedDisaster] : [];
  const lockedDisasters = (Array.isArray(value.lockedDisasters) ? value.lockedDisasters.filter(Boolean).slice(0, 2) : legacyLocked)
    .map((record) => normalizeDisasterDisplayRecord(record));
  const legacyResponses = value.disasterResponse && typeof value.disasterResponse === "object" ? [value.disasterResponse] : [];
  const legacyPayments = value.disasterPayment && typeof value.disasterPayment === "object" ? [value.disasterPayment] : [];
  return {
    phase,
    eventResponse: value.eventResponse && typeof value.eventResponse === "object" ? value.eventResponse : null,
    eventPayment: value.eventPayment && typeof value.eventPayment === "object" ? value.eventPayment : null,
    eventAppliedResult: value.eventAppliedResult && typeof value.eventAppliedResult === "object"
      ? value.eventAppliedResult
      : null,
    lockedDisasters,
    disasterResponses: Array.isArray(value.disasterResponses) ? value.disasterResponses.slice(0, 2) : legacyResponses,
    disasterPayments: Array.isArray(value.disasterPayments) ? value.disasterPayments.slice(0, 2) : legacyPayments,
    responseConfirmed: Array.isArray(value.responseConfirmed)
      ? lockedDisasters.map((_, index) => Boolean(value.responseConfirmed[index]))
      : lockedDisasters.map((_, index) => Boolean((value.disasterResponses ?? legacyResponses)[index])),
    responseIndex: clamp(Math.round(Number(value.responseIndex) || 0), 0, Math.max(0, lockedDisasters.length - 1)),
    presentationStage: ["alert", "occurrence", "response", "damage", "report"].includes(value.presentationStage)
      ? value.presentationStage
      : null,
    occurrencePlayed: Array.isArray(value.occurrencePlayed)
      ? lockedDisasters.map((_, index) => Boolean(value.occurrencePlayed[index]))
      : lockedDisasters.map(() => false),
    damageApplied: Array.isArray(value.damageApplied)
      ? lockedDisasters.map((_, index) => Boolean(value.damageApplied[index]))
      : lockedDisasters.map(() => false),
    resolvedDisasters: Array.isArray(value.resolvedDisasters)
      ? value.resolvedDisasters.slice(0, 2).map((record) => normalizeDisasterDisplayRecord(record))
      : [],
    waivedMaintenanceTiles: Array.isArray(value.waivedMaintenanceTiles) ? value.waivedMaintenanceTiles : [],
    settled: Boolean(value.settled),
    largeDisasterFormed: Boolean(value.largeDisasterFormed),
  };
}

function createDisasterStats() {
  return {
    populationLoss: 0,
    collapsedBuildings: 0,
    byType: {},
    byVariant: {},
  };
}

function normalizeDisasterStats(value, history = []) {
  const source = value && typeof value === "object" ? value : {};
  const byType = Object.entries(source.byType && typeof source.byType === "object" ? source.byType : {})
    .reduce((result, [type, count]) => {
      const displayType = normalizeDisasterDisplayText(type);
      result[displayType] = (result[displayType] ?? 0) + Math.max(0, Math.round(Number(count) || 0));
      return result;
    }, {});
  const byVariant = source.byVariant && typeof source.byVariant === "object" ? { ...source.byVariant } : {};
  if (!Object.keys(byVariant).length) {
    history.forEach((record) => {
      if (!record?.variantKey) return;
      byVariant[record.variantKey] = (byVariant[record.variantKey] ?? 0) + 1;
    });
  }
  return {
    populationLoss: Math.max(0, Math.round(Number(source.populationLoss) || 0)),
    collapsedBuildings: Math.max(0, Math.round(Number(source.collapsedBuildings) || 0)),
    byType,
    byVariant,
  };
}

function normalizePopulationRelocations(value) {
  if (!Array.isArray(value)) return [];
  return value.map((record) => {
    const source = record?.source;
    const destination = record?.destination;
    if (![source?.x, source?.y, destination?.x, destination?.y].every(Number.isInteger)) return null;
    const population = Math.max(0, Math.round(Number(record.population) || 0));
    if (!population) return null;
    return {
      turn: Math.max(1, Math.round(Number(record.turn) || 1)),
      source: { x: source.x, y: source.y },
      destination: { x: destination.x, y: destination.y },
      population,
    };
  }).filter(Boolean).slice(-80);
}

const camera = {
  zoom: 0.75,
  minZoom: 0.55,
  maxZoom: 1.25,
  offsetX: 0,
  offsetY: 0,
  autoFit: true,
};

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function motionReduced() {
  return reducedMotionQuery.matches;
}

function projectVelocity(velocity, decelerationRate = 0.99) {
  return (velocity / 1000) * decelerationRate / (1 - decelerationRate);
}

function rubberBandDistance(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function rubberBand(value, min, max, dimension = 240) {
  if (value < min) return min + rubberBandDistance(value - min, dimension);
  if (value > max) return max + rubberBandDistance(value - max, dimension);
  return value;
}

function recentVelocity(history, axis) {
  const newest = history.at(-1);
  if (!newest) return 0;
  const oldest = [...history].reverse().find((sample) => newest.time - sample.time >= 45) ?? history[0];
  const elapsed = Math.max(1, newest.time - oldest.time);
  return ((newest[axis] - oldest[axis]) / elapsed) * 1000;
}

const state = {
  money: 30,
  population: 50,
  fiscal: 50,
  safety: 0.5,
  environment: 0.6,
  satisfaction: 0.5,
  environmentalCrisisSeasons: 0,
  failureWarningsSeen: [],
  turn: 1,
  grid: [],
  pendingDisaster: null,
  disasterQuietSeasons: 0,
  slopeInstability: 0,
  eventCategoryDeck: [],
  recentEventNames: [],
  lastTurnReport: null,
  currentEvent: null,
  eventModifiers: {},
  eventMetricDelta: {},
  recentDisaster: null,
  disasterHistory: [],
  monitoringRecords: [],
  monitoringStationSequence: 0,
  populationRelocations: [],
  disasterRecoveryBacklog: createDisasterRecoveryBacklog(),
  disasterStats: createDisasterStats(),
  ruins: [],
  mapId: 0,
  coastWidth: 1,
  coastSide: "left",
  story: createStoryState(),
  seasonMissions: createSeasonMissionsState(),
  explorationHistory: createExplorationHistory(),
  disasterLearning: createDisasterLearningState(),
  researchSession: null,
  majorDisasterPressure: 0,
  seasonFlow: createSeasonFlowState(),
};

const ui = {
  money: document.getElementById("money"),
  moneyDelta: document.getElementById("moneyDelta"),
  fiscal: document.getElementById("fiscal"),
  fiscalDelta: document.getElementById("fiscalDelta"),
  fiscalWarning: document.getElementById("fiscalWarning"),
  population: document.getElementById("population"),
  populationDelta: document.getElementById("populationDelta"),
  populationWarning: document.getElementById("populationWarning"),
  safety: document.getElementById("safety"),
  safetyDelta: document.getElementById("safetyDelta"),
  safetyWarning: document.getElementById("safetyWarning"),
  environment: document.getElementById("environment"),
  environmentDelta: document.getElementById("environmentDelta"),
  environmentWarning: document.getElementById("environmentWarning"),
  environmentStat: document.querySelector('.progress-stat[data-stat="environment"]'),
  environmentCrisisStatus: document.getElementById("environmentCrisisStatus"),
  satisfaction: document.getElementById("satisfaction"),
  satisfactionDelta: document.getElementById("satisfactionDelta"),
  moneyBar: document.getElementById("moneyBar"),
  fiscalBar: document.getElementById("fiscalBar"),
  populationBar: document.getElementById("populationBar"),
  safetyBar: document.getElementById("safetyBar"),
  environmentBar: document.getElementById("environmentBar"),
  satisfactionBar: document.getElementById("satisfactionBar"),
  mapTooltip: document.getElementById("mapTooltip"),
  turn: document.getElementById("turn"),
  seasonIcon: document.getElementById("seasonIcon"),
  buildButtons: document.getElementById("buildButtons"),
  buildSortButtons: [...document.querySelectorAll("[data-build-sort]")],
  surveyButtons: document.getElementById("surveyButtons"),
  worksToolButtons: document.getElementById("worksToolButtons"),
  worksSurveyTab: document.getElementById("worksSurveyTab"),
  worksEngineeringTab: document.getElementById("worksEngineeringTab"),
  seasonRiskStatus: document.getElementById("seasonRiskStatus"),
  disasterReportPanel: document.getElementById("disasterReportPanel"),
  disasterReportTitle: document.getElementById("disasterReportTitle"),
  disasterReportBody: document.getElementById("disasterReportBody"),
  disasterReportBadges: document.getElementById("disasterReportBadges"),
  disasterReportQuote: document.getElementById("disasterReportQuote"),
  disasterReportAdvisor: document.getElementById("disasterReportAdvisor"),
  disasterReportClose: document.getElementById("disasterReportClose"),
  disasterReportDismiss: document.getElementById("disasterReportDismiss"),
  disasterReportTabs: [...document.querySelectorAll("[data-disaster-report-tab]")],
  disasterReportCityPanel: document.getElementById("disasterReportCityPanel"),
  disasterReportBuildingsPanel: document.getElementById("disasterReportBuildingsPanel"),
  disasterReportBuildingSummary: document.getElementById("disasterReportBuildingSummary"),
  disasterReportBuildingList: document.getElementById("disasterReportBuildingList"),
  disasterReportReopen: document.getElementById("disasterReportReopen"),
  disasterReportReopenLabel: document.getElementById("disasterReportReopenLabel"),
  disasterLearningStart: document.getElementById("disasterLearningStart"),
  majorPressurePanel: document.getElementById("majorPressurePanel"),
  majorPressureLabel: document.getElementById("majorPressureLabel"),
  majorPressureBar: document.getElementById("majorPressureBar"),
  majorPressureValue: document.getElementById("majorPressureValue"),
  eventStatus: document.getElementById("eventStatus"),
  seasonMissionPanel: document.getElementById("seasonMissionPanel"),
  expandAllPanels: document.getElementById("expandAllPanels"),
  collapseAllPanels: document.getElementById("collapseAllPanels"),
  turnReportPanel: document.getElementById("turnReportPanel"),
  turnReportNetChange: document.getElementById("turnReportNetChange"),
  turnReport: document.getElementById("turnReport"),
  satisfactionReport: document.getElementById("satisfactionReport"),
  turnReportTabs: [...document.querySelectorAll("[data-report-tab]")],
  maintenancePanel: document.getElementById("maintenancePanel"),
  maintenanceTotal: document.getElementById("maintenanceTotal"),
  maintenanceMeta: document.getElementById("maintenanceMeta"),
  maintenanceWarning: document.getElementById("maintenanceWarning"),
  maintenancePreview: document.getElementById("maintenancePreview"),
  maintenanceGroups: document.getElementById("maintenanceGroups"),
  maintenanceList: document.getElementById("maintenanceList"),
  disasterHistoryPanel: document.getElementById("disasterHistoryPanel"),
  disasterInfoTabs: [...document.querySelectorAll("[data-disaster-info-tab]")],
  disasterStatsPanel: document.getElementById("disasterStatsPanel"),
  disasterCount: document.getElementById("disasterCount"),
  disasterStats: document.getElementById("disasterStats"),
  disasterHistory: document.getElementById("disasterHistory"),
  disasterYearFilter: document.getElementById("disasterYearFilter"),
  disasterTypeFilter: document.getElementById("disasterTypeFilter"),
  disasterFilterResult: document.getElementById("disasterFilterResult"),
  zoomOut: document.getElementById("zoomOut"),
  zoomIn: document.getElementById("zoomIn"),
  zoomReset: document.getElementById("zoomReset"),
  zoomRange: document.getElementById("zoomRange"),
  zoomLabel: document.getElementById("zoomLabel"),
  mapSettingsToggle: document.getElementById("mapSettingsToggle"),
  mapSettingsMenu: document.getElementById("mapSettingsMenu"),
  mapSettingsClose: document.getElementById("mapSettingsClose"),
  mapSettingsResearch: document.getElementById("mapSettingsResearch"),
  saveGameButton: document.getElementById("saveGameButton"),
  hazardLayerToggle: document.getElementById("hazardLayerToggle"),
  hazardLayerMenu: document.getElementById("hazardLayerMenu"),
  hazardLayerLabel: document.getElementById("hazardLayerLabel"),
  hazardLayerDot: document.getElementById("hazardLayerDot"),
  hazardLayerOptions: [...document.querySelectorAll("[data-hazard-layer]")],
  nextTurn: document.getElementById("nextTurn"),
  continueGame: document.getElementById("continueGame"),
  restartGame: document.getElementById("restartGame"),
  dialog: document.getElementById("messageDialog"),
  dialogTitle: document.getElementById("dialogTitle"),
  dialogBody: document.getElementById("dialogBody"),
  dialogOk: document.getElementById("dialogOk"),
  dialogCancel: document.getElementById("dialogCancel"),
  dialogConfirmDemolish: document.getElementById("dialogConfirmDemolish"),
  dialogConfirmCleanup: document.getElementById("dialogConfirmCleanup"),
  dialogConfirmUpgrade: document.getElementById("dialogConfirmUpgrade"),
  dialogAdvisor: document.getElementById("dialogAdvisor"),
  dialogAdvisorPrevious: document.getElementById("dialogAdvisorPrevious"),
  dialogAdvisorImage: document.getElementById("dialogAdvisorImage"),
  dialogAdvisorRole: document.getElementById("dialogAdvisorRole"),
  dialogAdvisorQuote: document.getElementById("dialogAdvisorQuote"),
  eventOverlay: document.getElementById("eventOverlay"),
  eventCard: document.getElementById("eventCard"),
  eventAdvisorImage: document.getElementById("eventAdvisorImage"),
  eventAdvisorRole: document.getElementById("eventAdvisorRole"),
  eventAdvisorUnit: document.getElementById("eventAdvisorUnit"),
  eventAdvisorQuote: document.getElementById("eventAdvisorQuote"),
  eventKicker: document.getElementById("eventKicker"),
  eventTitle: document.getElementById("eventTitle"),
  eventText: document.getElementById("eventText"),
  eventTriggerCondition: document.getElementById("eventTriggerCondition"),
  eventAppliedResult: document.getElementById("eventAppliedResult"),
  eventAffectedBuildings: document.getElementById("eventAffectedBuildings"),
  eventResponseChoices: document.getElementById("eventResponseChoices"),
  eventConfirm: document.getElementById("eventConfirm"),
  seasonPhaseNav: document.getElementById("seasonPhaseNav"),
  seasonPhaseHint: document.getElementById("seasonPhaseHint"),
  seasonPhaseItems: [...document.querySelectorAll("[data-season-phase]")],
  guidancePanel: document.getElementById("guidancePanel"),
  guidanceIcon: document.getElementById("guidanceIcon"),
  guidanceSource: document.getElementById("guidanceSource"),
  guidanceTitle: document.getElementById("guidanceTitle"),
  guidanceMeta: document.getElementById("guidanceMeta"),
  guidanceBody: document.getElementById("guidanceBody"),
  guidanceAction: document.getElementById("guidanceAction"),
  guidanceCollapse: document.getElementById("guidanceCollapse"),
  mapActionGuide: document.getElementById("mapActionGuide"),
  mapActionGuideTitle: document.getElementById("mapActionGuideTitle"),
  mapActionGuideMeta: document.getElementById("mapActionGuideMeta"),
  cancelMapTool: document.getElementById("cancelMapTool"),
  municipalWorkspace: document.querySelector(".municipal-workspace"),
  mapStage: document.querySelector(".map-stage"),
  desktopLeftSidebar: document.querySelector(".bureau-column"),
  desktopRightSidebar: document.querySelector(".side-panel"),
  desktopLeftSidebarToggle: document.getElementById("desktopLeftSidebarToggle"),
  desktopRightSidebarToggle: document.getElementById("desktopRightSidebarToggle"),
  desktopSidebarRailButtons: [...document.querySelectorAll("[data-desktop-panel]")],
  contextDialoguePanel: document.getElementById("contextDialoguePanel"),
  disasterLearningPanel: document.getElementById("disasterLearningPanel"),
  disasterLearningContent: document.getElementById("disasterLearningContent"),
  disasterLearningResume: document.getElementById("disasterLearningResume"),
  disasterLearningResumeMeta: document.getElementById("disasterLearningResumeMeta"),
  disasterLearningPortrait: document.getElementById("disasterLearningPortrait"),
  disasterLearningRole: document.getElementById("disasterLearningRole"),
  disasterLearningUnit: document.getElementById("disasterLearningUnit"),
  disasterLearningProgress: document.getElementById("disasterLearningProgress"),
  disasterLearningTitle: document.getElementById("disasterLearningTitle"),
  disasterLearningPrompt: document.getElementById("disasterLearningPrompt"),
  disasterLearningEvidence: document.getElementById("disasterLearningEvidence"),
  disasterLearningChoices: document.getElementById("disasterLearningChoices"),
  disasterLearningTextField: document.getElementById("disasterLearningTextField"),
  disasterLearningTextLabel: document.getElementById("disasterLearningTextLabel"),
  disasterLearningText: document.getElementById("disasterLearningText"),
  disasterLearningLater: document.getElementById("disasterLearningLater"),
  disasterLearningSkip: document.getElementById("disasterLearningSkip"),
  disasterLearningMap: document.getElementById("disasterLearningMap"),
  disasterLearningContinue: document.getElementById("disasterLearningContinue"),
  municipalNoticePanel: document.getElementById("municipalNoticePanel"),
  contextDialogueIcon: document.getElementById("contextDialogueIcon"),
  contextDialogueTitle: document.getElementById("contextDialogueTitle"),
  contextDialogueText: document.getElementById("contextDialogueText"),
  contextPlainContent: document.getElementById("contextPlainContent"),
  contextRpgDialogue: document.getElementById("contextRpgDialogue"),
  contextRpgStandby: document.getElementById("contextRpgStandby"),
  contextRpgIdle: document.getElementById("contextRpgIdle"),
  contextRpgPortrait: document.getElementById("contextRpgPortrait"),
  contextRpgIdentity: document.getElementById("contextRpgIdentity"),
  contextRpgRole: document.getElementById("contextRpgRole"),
  contextRpgUnit: document.getElementById("contextRpgUnit"),
  contextRpgProgress: document.getElementById("contextRpgProgress"),
  contextRpgTitle: document.getElementById("contextRpgTitle"),
  contextRpgText: document.getElementById("contextRpgText"),
  contextRpgLocations: document.getElementById("contextRpgLocations"),
  contextRpgSkip: document.getElementById("contextRpgSkip"),
  contextRpgAction: document.getElementById("contextRpgAction"),
  contextRpgNext: document.getElementById("contextRpgNext"),
  contextBuildingSummary: document.getElementById("contextBuildingSummary"),
  contextDialogueBody: document.getElementById("contextDialogueBody"),
  contextDialogueToggle: document.getElementById("contextDialogueToggle"),
  municipalInfoToggle: document.getElementById("municipalInfoToggle"),
  municipalInfoDrawer: document.getElementById("municipalInfoDrawer"),
  municipalInfoClose: document.getElementById("municipalInfoClose"),
  researchDataPanel: document.getElementById("researchDataPanel"),
  researchDataMeta: document.getElementById("researchDataMeta"),
  researchStudentCode: document.getElementById("researchStudentCode"),
  researchEffectiveTime: document.getElementById("researchEffectiveTime"),
  researchCompletedTurns: document.getElementById("researchCompletedTurns"),
  researchRiskDevelopment: document.getElementById("researchRiskDevelopment"),
  researchDisasterPlanning: document.getElementById("researchDisasterPlanning"),
  researchExport: document.getElementById("researchExport"),
  researchDataNote: document.getElementById("researchDataNote"),
  explorationHistoryPanel: document.getElementById("explorationHistoryPanel"),
  explorationHistoryMeta: document.getElementById("explorationHistoryMeta"),
  explorationHistoryYearFilter: document.getElementById("explorationHistoryYearFilter"),
  explorationHistorySeasonFilter: document.getElementById("explorationHistorySeasonFilter"),
  explorationHistoryTypeFilter: document.getElementById("explorationHistoryTypeFilter"),
  explorationHistoryFilterResult: document.getElementById("explorationHistoryFilterResult"),
  explorationHistoryList: document.getElementById("explorationHistoryList"),
  explorationMetricLegend: document.getElementById("explorationMetricLegend"),
  explorationMetricChartPlot: document.getElementById("explorationMetricChartPlot"),
  explorationMetricChart: document.getElementById("explorationMetricChart"),
  explorationMetricTooltip: document.getElementById("explorationMetricTooltip"),
  explorationMetricChartDescription: document.getElementById("explorationMetricChartDescription"),
  workspaceBackdrop: document.getElementById("workspaceBackdrop"),
  workspacePanelToggles: [...document.querySelectorAll("[data-workspace-toggle]")],
  workspacePanels: [...document.querySelectorAll("[data-workspace-panel]")],
  geologyInfoToggle: document.getElementById("geologyInfoToggle"),
  geologyInfoToggleMeta: document.getElementById("geologyInfoToggleMeta"),
  geologyInfoDrawer: document.getElementById("geologyInfoDrawer"),
  geologyInfoTitle: document.getElementById("geologyInfoTitle"),
  geologyInfoContent: document.getElementById("geologyInfoContent"),
  geologyInfoClose: document.getElementById("geologyInfoClose"),
  storyOverlay: document.getElementById("storyOverlay"),
  storyCard: document.getElementById("storyCard"),
  storyChapter: document.getElementById("storyChapter"),
  storyProgress: document.getElementById("storyProgress"),
  storyPortrait: document.getElementById("storyPortrait"),
  storyPortraitPrevious: document.getElementById("storyPortraitPrevious"),
  storyPortraitImage: document.getElementById("storyPortraitImage"),
  storyRole: document.getElementById("storyRole"),
  storyTitle: document.getElementById("storyTitle"),
  storyText: document.getElementById("storyText"),
  storyChoices: document.getElementById("storyChoices"),
  storyResult: document.getElementById("storyResult"),
  storyResultTitle: document.getElementById("storyResultTitle"),
  storyResultEffects: document.getElementById("storyResultEffects"),
  storyContinue: document.getElementById("storyContinue"),
  seasonTransition: document.getElementById("seasonTransition"),
  seasonTransitionIcon: document.getElementById("seasonTransitionIcon"),
  seasonTransitionTitle: document.getElementById("seasonTransitionTitle"),
  seasonTransitionClimate: document.getElementById("seasonTransitionClimate"),
  buildTooltip: document.getElementById("buildTooltip"),
  metricHelpTooltip: document.getElementById("metricHelpTooltip"),
  metricHelpButtons: [...document.querySelectorAll("[data-metric-help], [data-bureau-help]")],
  actionToast: document.getElementById("actionToast"),
  actionToastIcon: document.getElementById("actionToastIcon"),
  actionToastImage: document.getElementById("actionToastImage"),
  actionToastText: document.getElementById("actionToastText"),
  musicMenuToggle: document.getElementById("musicMenuToggle"),
  musicPanel: document.getElementById("musicPanel"),
  musicStatus: document.getElementById("musicStatus"),
  musicPlaybackToggle: document.getElementById("musicPlaybackToggle"),
  musicPlaybackLabel: document.getElementById("musicPlaybackLabel"),
  musicVolume: document.getElementById("musicVolume"),
  musicVolumeValue: document.getElementById("musicVolumeValue"),
  dialogueTypewriterToggle: document.getElementById("dialogueTypewriterToggle"),
  dialogueTypewriterSpeed: document.getElementById("dialogueTypewriterSpeed"),
  dialogueAutoPlayToggle: document.getElementById("dialogueAutoPlayToggle"),
  dialogueTypingSoundToggle: document.getElementById("dialogueTypingSoundToggle"),
  populationMotionToggle: document.getElementById("populationMotionToggle"),
  backgroundMusic: document.getElementById("backgroundMusic"),
  researchStartDialog: document.getElementById("researchStartDialog"),
  researchStartForm: document.getElementById("researchStartForm"),
  researchStartDescription: document.getElementById("researchStartDescription"),
  researchStudentCodeInput: document.getElementById("researchStudentCodeInput"),
  researchStudentCodeError: document.getElementById("researchStudentCodeError"),
  researchStartConfirm: document.getElementById("researchStartConfirm"),
  dialogExportResearch: document.getElementById("dialogExportResearch"),
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function random() {
  return randomSource.next();
}

function createScenarioSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    globalThis.crypto.getRandomValues(values);
    return values[0] || 1;
  }
  return (Date.now() ^ Math.imul(replayCount + 1, 2654435761)) >>> 0 || 1;
}

function setScenarioSeed(value) {
  scenarioSeed = RULE_MATH.normalizeSeed(value);
  mapSeed = scenarioSeed;
  randomSource = RULE_MATH.createSeededRandom(scenarioSeed);
}

function readSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.version !== RULES.saveVersion) {
      localStorage.removeItem(SAVE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function readUiPreferences() {
  try {
    const data = JSON.parse(localStorage.getItem(UI_PREFERENCES_KEY) ?? "null");
    if (!data || typeof data !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

function saveUiPreferences() {
  try {
    const activeTab = ui.turnReportTabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.reportTab ?? "metrics";
    localStorage.setItem(UI_PREFERENCES_KEY, JSON.stringify({
      turnReportOpen: ui.turnReportPanel.open,
      maintenanceOpen: ui.maintenancePanel.open,
      researchDataOpen: ui.researchDataPanel.open,
      explorationHistoryOpen: ui.explorationHistoryPanel.open,
      explorationHistoryFilterYear,
      explorationHistoryFilterSeason,
      explorationHistoryFilterType,
      disasterInfoTab,
      turnReportTab: activeTab,
      disasterHistoryFilterYear,
      disasterHistoryFilterType,
      musicVolume: Math.round(musicVolume * 100),
      dialogueTypewriterEnabled,
      dialogueTypewriterSpeed,
      dialogueAutoPlayEnabled,
      dialogueTypingSoundEnabled,
      populationActivityEnabled,
      guidanceCollapsed,
      desktopLeftCollapsed,
      desktopRightCollapsed,
    }));
  } catch {
    // The interface remains usable when local file privacy settings disable storage.
  }
}

function restoreUiPreferences() {
  const preferences = readUiPreferences();
  if (!preferences) {
    syncMusicControls();
    syncDialogueSettingsControls();
    syncPopulationActivityControl();
    return;
  }
  ui.turnReportPanel.open = preferences.turnReportOpen !== false;
  ui.maintenancePanel.open = preferences.maintenanceOpen !== false;
  ui.researchDataPanel.open = preferences.researchDataOpen !== false;
  ui.explorationHistoryPanel.open = preferences.explorationHistoryOpen !== false;
  explorationHistoryFilterYear = preferences.explorationHistoryFilterYear === "all"
    || /^[1-5]$/.test(preferences.explorationHistoryFilterYear)
    ? preferences.explorationHistoryFilterYear
    : "all";
  explorationHistoryFilterSeason = preferences.explorationHistoryFilterSeason === "all"
    || SEASONS.some((season) => season.label === preferences.explorationHistoryFilterSeason)
    ? preferences.explorationHistoryFilterSeason
    : "all";
  explorationHistoryFilterType = preferences.explorationHistoryFilterType === "all"
    || explorationHistoryTypeLabels[preferences.explorationHistoryFilterType]
    ? preferences.explorationHistoryFilterType
    : "all";
  ui.explorationHistoryYearFilter.value = explorationHistoryFilterYear;
  ui.explorationHistorySeasonFilter.value = explorationHistoryFilterSeason;
  ui.explorationHistoryTypeFilter.value = explorationHistoryFilterType;
  disasterHistoryFilterYear = typeof preferences.disasterHistoryFilterYear === "string"
    ? preferences.disasterHistoryFilterYear
    : "all";
  disasterHistoryFilterType = disasterDefinitions.some((definition) => definition.key === preferences.disasterHistoryFilterType)
    ? preferences.disasterHistoryFilterType
    : "all";
  const tabName = ["metrics", "satisfaction"].includes(preferences.turnReportTab)
    ? preferences.turnReportTab
    : "metrics";
  selectTurnReportTab(tabName, false, false);
  selectDisasterInfoTab(["stats", "history"].includes(preferences.disasterInfoTab)
    ? preferences.disasterInfoTab
    : "stats", false, false);
  const savedMusicVolume = Number(preferences.musicVolume);
  musicVolume = Number.isFinite(savedMusicVolume)
    ? clamp(savedMusicVolume / 100, 0, 1)
    : DEFAULT_MUSIC_VOLUME;
  dialogueTypewriterEnabled = preferences.dialogueTypewriterEnabled !== false;
  dialogueTypewriterSpeed = ["slow", "normal", "fast"].includes(preferences.dialogueTypewriterSpeed)
    ? preferences.dialogueTypewriterSpeed
    : "normal";
  dialogueAutoPlayEnabled = preferences.dialogueAutoPlayEnabled === true;
  dialogueTypingSoundEnabled = preferences.dialogueTypingSoundEnabled !== false;
  populationActivityEnabled = preferences.populationActivityEnabled !== false;
  guidanceCollapsed = preferences.guidanceCollapsed === true;
  desktopLeftCollapsed = preferences.desktopLeftCollapsed === true;
  desktopRightCollapsed = preferences.desktopRightCollapsed === true;
  syncMusicControls();
  syncDialogueSettingsControls();
  syncPopulationActivityControl();
  syncDesktopWorkspaceLayout();
}

function syncDialogueSettingsControls() {
  ui.dialogueTypewriterToggle.checked = dialogueTypewriterEnabled;
  ui.dialogueTypewriterToggle.setAttribute("aria-label", `RPG 對話逐字顯示：${dialogueTypewriterEnabled ? "開啟" : "關閉"}`);
  ui.dialogueTypewriterSpeed.value = dialogueTypewriterSpeed;
  ui.dialogueTypewriterSpeed.disabled = !dialogueTypewriterEnabled && !dialogueAutoPlayEnabled;
  ui.dialogueAutoPlayToggle.checked = dialogueAutoPlayEnabled;
  ui.dialogueAutoPlayToggle.setAttribute("aria-label", `RPG 對話自動播放：${dialogueAutoPlayEnabled ? "開啟" : "關閉"}`);
  ui.dialogueTypingSoundToggle.checked = dialogueTypingSoundEnabled;
  ui.dialogueTypingSoundToggle.disabled = !dialogueTypewriterEnabled;
  ui.dialogueTypingSoundToggle.setAttribute("aria-label", `RPG 對話文字提示音：${dialogueTypingSoundEnabled ? "開啟" : "關閉"}`);
}

function setDialogueTypewriterEnabled(enabled, persist = true) {
  dialogueTypewriterEnabled = Boolean(enabled);
  if (!dialogueTypewriterEnabled && !contextDialogueTypingComplete) {
    cancelContextDialogueTyping({ reveal: true });
    updateContextDialogueNextButton();
  }
  scheduleContextDialogueAutoPlay();
  syncDialogueSettingsControls();
  if (persist) saveUiPreferences();
}

function setDialogueTypewriterSpeed(speed, persist = true) {
  dialogueTypewriterSpeed = ["slow", "normal", "fast"].includes(speed) ? speed : "normal";
  if (!contextDialogueTypingComplete) {
    cancelContextDialogueTyping({ reveal: true });
    updateContextDialogueNextButton();
  }
  scheduleContextDialogueAutoPlay();
  syncDialogueSettingsControls();
  if (persist) saveUiPreferences();
}

function setDialogueAutoPlayEnabled(enabled, persist = true) {
  dialogueAutoPlayEnabled = Boolean(enabled);
  scheduleContextDialogueAutoPlay();
  syncDialogueSettingsControls();
  if (persist) saveUiPreferences();
}

function setDialogueTypingSoundEnabled(enabled, persist = true) {
  dialogueTypingSoundEnabled = Boolean(enabled);
  syncDialogueSettingsControls();
  if (persist) saveUiPreferences();
}

function syncPopulationActivityControl() {
  ui.populationMotionToggle.checked = populationActivityEnabled;
  ui.populationMotionToggle.setAttribute("aria-label", `城市活動動畫：${populationActivityEnabled ? "開啟" : "關閉"}`);
}

function setPopulationActivityEnabled(enabled, persist = true) {
  populationActivityEnabled = Boolean(enabled);
  populationMotionTransition = null;
  populationEmergencyMotion = null;
  populationVisualValue = state.population;
  syncPopulationActivityControl();
  if (populationActivityEnabled) startPopulationAnimation();
  else stopPopulationAnimation();
  render();
  if (persist) saveUiPreferences();
}

function musicVolumePercent() {
  return Math.round(musicVolume * 100);
}

function setMusicStatus(message, tone = "neutral") {
  ui.musicStatus.textContent = message;
  ui.musicStatus.classList.toggle("error", tone === "error");
}

function syncMusicControls() {
  const volumePercent = musicVolumePercent();
  ui.musicVolume.value = String(volumePercent);
  ui.musicVolumeValue.value = `${volumePercent}％`;
  ui.musicVolumeValue.textContent = `${volumePercent}％`;
  ui.musicPlaybackToggle.setAttribute("aria-pressed", String(musicDesiredPlaying));
  ui.musicPlaybackLabel.textContent = musicDesiredPlaying ? "暫停音樂" : musicLoadFailed ? "重試播放" : "播放音樂";
  ui.musicMenuToggle.classList.toggle("playing", musicDesiredPlaying);
  ui.musicMenuToggle.setAttribute("aria-label", musicDesiredPlaying ? "開啟聲音與顯示設定，背景音樂播放中" : "開啟聲音與顯示設定");
}

function setMusicPanelOpen(open, focusControl = false) {
  ui.musicPanel.hidden = !open;
  ui.musicMenuToggle.setAttribute("aria-expanded", String(open));
  if (open && focusControl) ui.musicPlaybackToggle.focus();
}

function cancelMusicFade() {
  if (musicFadeFrame !== null) window.cancelAnimationFrame(musicFadeFrame);
  musicFadeFrame = null;
}

function fadeMusicTo(targetVolume, onComplete = null) {
  cancelMusicFade();
  const audio = ui.backgroundMusic;
  const target = clamp(targetVolume, 0, 1);
  const startVolume = audio.volume;
  if (Math.abs(startVolume - target) < 0.005 || MUSIC_FADE_DURATION <= 0) {
    audio.volume = target;
    onComplete?.();
    return;
  }
  const startTime = performance.now();
  const step = (time) => {
    const progress = clamp((time - startTime) / MUSIC_FADE_DURATION, 0, 1);
    audio.volume = startVolume + (target - startVolume) * progress;
    if (progress >= 1) {
      musicFadeFrame = null;
      onComplete?.();
      return;
    }
    musicFadeFrame = window.requestAnimationFrame(step);
  };
  musicFadeFrame = window.requestAnimationFrame(step);
}

function ensureBackgroundMusicSource() {
  if (ui.backgroundMusic.getAttribute("src")) return;
  ui.backgroundMusic.src = BACKGROUND_MUSIC_SRC;
}

function handleMusicPlaybackError() {
  cancelMusicFade();
  musicDesiredPlaying = false;
  musicVisibilityPaused = false;
  musicLoadFailed = true;
  ui.backgroundMusic.pause();
  setMusicStatus("音樂無法載入", "error");
  syncMusicControls();
}

async function playBackgroundMusic({ resumed = false } = {}) {
  musicDesiredPlaying = true;
  musicVisibilityPaused = false;
  musicLoadFailed = false;
  ensureBackgroundMusicSource();
  cancelMusicFade();
  ui.backgroundMusic.volume = 0;
  setMusicStatus(resumed ? "正在恢復…" : "正在載入…");
  syncMusicControls();
  try {
    await ui.backgroundMusic.play();
    if (!musicDesiredPlaying || document.hidden) {
      ui.backgroundMusic.pause();
      musicVisibilityPaused = document.hidden && musicDesiredPlaying;
      if (musicVisibilityPaused) setMusicStatus("分頁背景，已暫停");
      return;
    }
    fadeMusicTo(musicVolume);
    setMusicStatus(`播放中｜${musicVolumePercent()}％`);
  } catch {
    handleMusicPlaybackError();
  }
}

function pauseBackgroundMusic({ immediate = false, preserveIntent = false, status = "已暫停" } = {}) {
  if (!preserveIntent) musicDesiredPlaying = false;
  cancelMusicFade();
  const finishPause = () => {
    ui.backgroundMusic.pause();
    ui.backgroundMusic.volume = musicVolume;
  };
  if (immediate || ui.backgroundMusic.paused) finishPause();
  else fadeMusicTo(0, finishPause);
  setMusicStatus(status);
  syncMusicControls();
}

function setMusicVolume(value, persist = true) {
  const volumePercent = clamp(Math.round(Number(value) || 0), 0, 100);
  musicVolume = volumePercent / 100;
  cancelMusicFade();
  if (musicDesiredPlaying && !ui.backgroundMusic.paused && !document.hidden) {
    ui.backgroundMusic.volume = musicVolume;
    setMusicStatus(`播放中｜${volumePercent}％`);
  }
  syncMusicControls();
  if (persist) saveUiPreferences();
}

function handleMusicVisibilityChange() {
  if (document.hidden) {
    if (!musicDesiredPlaying || ui.backgroundMusic.paused) return;
    musicVisibilityPaused = true;
    pauseBackgroundMusic({ immediate: true, preserveIntent: true, status: "分頁背景，已暫停" });
    return;
  }
  if (musicVisibilityPaused && musicDesiredPlaying) playBackgroundMusic({ resumed: true });
}

function handleResearchVisibilityChange() {
  if (document.hidden) {
    stopResearchTimer();
    saveGame();
  } else {
    startResearchTimer();
  }
  renderResearchDataPanel();
}

function persistResearchBeforePageExit() {
  flushResearchActiveTime();
  saveGame();
}

function updateContinueButton() {
  if (ui.continueGame) ui.continueGame.hidden = !readSaveData();
}

function saveGame(force = false) {
  if ((!autoSaveEnabled && !force) || !state.grid.length || gameEnded) return;
  flushResearchActiveTime(performance.now(), { restart: !document.hidden });
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: RULES.saveVersion,
      scenarioSeed,
      randomState: randomSource.getState(),
      state: {
        ...state,
        currentEventName: state.currentEvent?.name ?? null,
        currentEvent: undefined,
      },
    }));
    updateContinueButton();
  } catch {
    // Local file privacy settings may disable storage; the game remains playable.
  }
}

function loadSavedGame() {
  const data = readSaveData();
  if (!data) {
    showMessage("無可用存檔", "存檔不存在或版本不相容，已安全清除。");
    updateContinueButton();
    return;
  }
  if (activeStory) {
    const resolve = storyResolve;
    activeStory = null;
    storyResolve = null;
    ui.storyOverlay.classList.remove("show");
    ui.storyOverlay.setAttribute("aria-hidden", "true");
    resolve?.(false);
  }
  cancelTurnSequence();
  stopResearchTimer();
  autoSaveEnabled = false;
  const hadExplorationHistory = Boolean(data.state.explorationHistory && typeof data.state.explorationHistory === "object");
  populationVisualValue = null;
  populationMotionTransition = null;
  populationEmergencyMotion = null;
  setScenarioSeed(data.scenarioSeed);
  randomSource.setState(data.randomState);
  const savedCoastSide = data.state.coastSide;
  const savedCoastMetadata = data.state.grid?.some((row) => row.some((tile) => tile.coastRole));
  Object.assign(state, data.state);
  const savedPopulation = Math.round(clamp(Number(data.state.population) || 0, 0, 100));
  const hasLocalizedPopulation = state.grid.flat().some((tile) => typeof tile.population === "number" && Number.isFinite(tile.population));
  state.pendingDisaster = normalizeDisasterDisplayRecord(state.pendingDisaster);
  state.disasterHistory = Array.isArray(state.disasterHistory)
    ? state.disasterHistory.map((record) => normalizeDisasterDisplayRecord(record))
    : [];
  state.monitoringRecords = Array.isArray(data.state.monitoringRecords)
    ? data.state.monitoringRecords.map(normalizeMonitoringRecord).filter(Boolean)
    : [];
  state.monitoringStationSequence = Math.max(0, Math.round(Number(data.state.monitoringStationSequence) || 0));
  state.populationRelocations = normalizePopulationRelocations(data.state.populationRelocations);
  state.grid.flat().forEach((tile) => {
    tile.population = Math.max(0, Math.round(Number(tile.population) || 0));
    tile.level = RULE_MATH.buildingLevel(tile.level);
    tile.researchPlayerBuilt = Boolean(tile.researchPlayerBuilt);
    if (tile.building === Building.MONITORING_STATION && tile.hp > 0) {
      ensureMonitoringStationIdentity(tile, state.turn);
    }
  });
  state.disasterRecoveryBacklog = normalizeDisasterRecoveryBacklog(data.state.disasterRecoveryBacklog, {
    rebuild: !Array.isArray(data.state.disasterRecoveryBacklog),
  });
  if (hasLocalizedPopulation) syncPopulationFromTiles();
  else initializeTilePopulations(savedPopulation);
  if (savedCoastSide !== "left" && savedCoastSide !== "right") state.coastSide = null;
  ensureRiverTileMetadata();
  ensureCoastTileMetadata({ legacyGrid: !savedCoastMetadata });
  state.environmentalCrisisSeasons = Math.max(0, Math.round(Number(data.state.environmentalCrisisSeasons) || 0));
  state.failureWarningsSeen = [...new Set(
    (Array.isArray(data.state.failureWarningsSeen) ? data.state.failureWarningsSeen : [])
      .filter((key) => ["population", "fiscal", "safety", "environment"].includes(key)),
  )];
  state.disasterQuietSeasons = clamp(Math.round(Number(data.state.disasterQuietSeasons) || 0), 0, RULES.disaster.quietSeasonGuaranteeAfter);
  state.slopeInstability = clamp(Math.round(Number(data.state.slopeInstability) || 0), 0, 100);
  if (state.pendingDisaster?.key === "earthquake") {
    state.pendingDisaster.dueTurn = state.turn;
  }
  state.story = normalizeStoryState(data.state.story, data.state.turn, !data.state.story);
  delete state.tutorial;
  delete state.annualGoals;
  delete state.annualGoal;
  delete state.recoveryMissions;
  state.seasonMissions = normalizeSeasonMissionsState(data.state.seasonMissions);
  state.explorationHistory = normalizeExplorationHistory(data.state.explorationHistory);
  state.disasterLearning = normalizeDisasterLearning(data.state.disasterLearning);
  state.researchSession = normalizeResearchSession(data.state.researchSession);
  if (!hadExplorationHistory) initializeExplorationHistory({ legacy: true, persist: false });
  state.majorDisasterPressure = state.turn >= RULES.majorDisasterPressure.unlockTurn
    ? clamp(Math.round(Number(data.state.majorDisasterPressure) || RULES.majorDisasterPressure.activationValue), RULES.majorDisasterPressure.activationValue, 100)
    : 0;
  state.seasonFlow = normalizeSeasonFlowState(data.state.seasonFlow);
  state.disasterStats = normalizeDisasterStats(data.state.disasterStats, state.disasterHistory);
  state.currentEvent = seasonEvents.find((event) => event.name === data.state.currentEventName) ?? null;
  delete state.currentEventName;
  selectedBuild = null;
  buildCardPreviewLevels.clear();
  selectedSurvey = "";
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  upgradeMode = false;
  pendingDemolishTile = null;
  pendingCleanupTile = null;
  pendingUpgradeTile = null;
  pendingTouchBuild = null;
  selectedTile = null;
  geologyInfoDrawerOpen = false;
  setWorksTab("survey");
  hoverTile = null;
  setHazardMode("none");
  gameEnded = false;
  camera.autoFit = true;
  setupBuildButtons();
  setupSurveyButtons();
  updateEventStatus();
  updateHud();
  updateTileInfo(null);
  resizeCanvas();
  if (state.seasonFlow.phase === "planning" && state.seasonMissions.turn !== state.turn) {
    generateSeasonMissions({ notify: false });
  }
  renderSeasonMissionPanel();
  renderExplorationHistory();
  renderResearchDataPanel();
  updateSeasonFlowUi();
  restoreContextDialogueForSeason();
  autoSaveEnabled = true;
  if (researchSessionReady()) startResearchTimer();
  showMessage("已載入存檔", `目前進度：第 ${currentYear()} 年 ${currentSeason().label}。`);
  if (["event", "response"].includes(state.seasonFlow.phase)) {
    ui.dialog.addEventListener("close", () => {
      if (state.seasonFlow.phase === "event" && state.currentEvent) showEventCard(state.currentEvent);
      if (state.seasonFlow.phase === "response") void beginDisasterPresentation();
    }, { once: true });
  }
}

function rand(min, max) {
  return min + random() * (max - min);
}

function eventModifierValue(group, key, fallback = 0) {
  return state.eventModifiers[group]?.[key] ?? fallback;
}

function eventCostFor(building) {
  const baseCost = buildingMeta[building]?.cost ?? 0;
  const globalDelta = state.eventModifiers.costDelta ?? 0;
  const buildingDelta = eventModifierValue("buildingCostDelta", building, 0);
  const isSubsidized = state.eventModifiers.freeBuildOptions?.includes(building);
  return isSubsidized ? 0 : Math.max(0, RULE_MATH.constructionCost(baseCost) + globalDelta + buildingDelta);
}

function isFreeResidentialRebuildForTile(tile, building = selectedBuild) {
  return Boolean(
    tile
    && state.eventModifiers.freeResidentialRebuild
    && building === Building.RESIDENTIAL
    && tile.building === Building.RESIDENTIAL
    && tile.hp > 0
    && tile.hp < 100
  );
}

function urbanRenewalTargets() {
  return state.grid.flat()
    .filter((tile) => tile.building === Building.RESIDENTIAL && tile.hp > 0 && tile.hp < 100)
    .sort((left, right) => left.hp - right.hp || left.y - right.y || left.x - right.x);
}

function selectBuildTool(building) {
  if (!buildingMeta[building]) return false;
  selectedBuild = building;
  selectedSurvey = "";
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  upgradeMode = false;
  pendingDemolishTile = null;
  pendingCleanupTile = null;
  pendingUpgradeTile = null;
  pendingTouchBuild = null;
  updateBuildButtons();
  updateSurveyButtons();
  renderMaintenancePanel();
  return true;
}

function prepareUrbanRenewalAction() {
  if (!state.eventModifiers.freeResidentialRebuild) return false;
  const target = urbanRenewalTargets()[0];
  if (!target) {
    state.eventModifiers.freeResidentialRebuild = false;
    return false;
  }
  selectBuildTool(Building.RESIDENTIAL);
  focusMapTile(target.x, target.y);
  showActionToast(`都市更新已啟用｜請點選${formatTileCoordinate(target.x, target.y)}的受損住宅`, Building.RESIDENTIAL);
  return true;
}

function buildCostForTile(tile, building = selectedBuild) {
  return isFreeResidentialRebuildForTile(tile, building) ? 0 : eventCostFor(building);
}

function touchBuildMatches(tile, building = selectedBuild) {
  return Boolean(
    tile
    && pendingTouchBuild
    && pendingTouchBuild.x === tile.x
    && pendingTouchBuild.y === tile.y
    && pendingTouchBuild.building === building
  );
}

function clearTouchBuildPreview({ clearHover = true, hideTooltip = true } = {}) {
  pendingTouchBuild = null;
  if (clearHover) hoverTile = null;
  if (hideTooltip) hideMapTooltip();
  ui.mapTooltip.classList.remove("touch-confirm");
}

function resetEventModifiers() {
  state.eventModifiers = {};
  state.eventMetricDelta = {};
}

function resetStateValues() {
  populationVisualValue = null;
  populationMotionTransition = null;
  populationEmergencyMotion = null;
  state.money = 30;
  state.population = RULES.population.initialValue;
  state.fiscal = 50;
  state.safety = 0.5;
  state.environment = 0.6;
  state.satisfaction = 0.5;
  state.environmentalCrisisSeasons = 0;
  state.failureWarningsSeen = [];
  state.turn = 1;
  state.grid = [];
  state.pendingDisaster = null;
  state.disasterQuietSeasons = 0;
  state.slopeInstability = 0;
  state.eventCategoryDeck = [];
  state.recentEventNames = [];
  state.lastTurnReport = null;
  state.currentEvent = null;
  state.eventModifiers = {};
  state.eventMetricDelta = {};
  state.recentDisaster = null;
  state.disasterHistory = [];
  state.monitoringRecords = [];
  state.monitoringStationSequence = 0;
  state.populationRelocations = [];
  state.disasterRecoveryBacklog = createDisasterRecoveryBacklog();
  state.disasterStats = createDisasterStats();
  state.ruins = [];
  state.story = createStoryState();
  state.seasonMissions = createSeasonMissionsState();
  state.explorationHistory = createExplorationHistory();
  state.disasterLearning = createDisasterLearningState();
  state.researchSession = null;
  state.majorDisasterPressure = 0;
  state.seasonFlow = createSeasonFlowState();
  lastGuidanceCandidateKey = "";
  autoExpandedGuidanceKeys.clear();
  lastGuidanceRenderKey = "";
}

function applyEventModifiers(modifiers = {}) {
  const buildingMetricBonus = { ...(state.eventModifiers.buildingMetricBonus ?? {}) };
  Object.entries(modifiers.buildingMetricBonus ?? {}).forEach(([building, effects]) => {
    buildingMetricBonus[building] = {
      ...(buildingMetricBonus[building] ?? {}),
      ...effects,
    };
  });
  state.eventModifiers = {
    ...state.eventModifiers,
    ...modifiers,
    buildingCostDelta: {
      ...(state.eventModifiers.buildingCostDelta ?? {}),
      ...(modifiers.buildingCostDelta ?? {}),
    },
    buildingFiscalBonus: {
      ...(state.eventModifiers.buildingFiscalBonus ?? {}),
      ...(modifiers.buildingFiscalBonus ?? {}),
    },
    buildingEnvironmentBonus: {
      ...(state.eventModifiers.buildingEnvironmentBonus ?? {}),
      ...(modifiers.buildingEnvironmentBonus ?? {}),
    },
    buildingEffectMultiplier: {
      ...(state.eventModifiers.buildingEffectMultiplier ?? {}),
      ...(modifiers.buildingEffectMultiplier ?? {}),
    },
    buildingMetricBonus,
  };
}

function resolveMetricDelta(delta) {
  if (!delta) return {};
  return typeof delta === "function" ? delta() : delta;
}

function applyMetricDelta(delta = {}) {
  if (delta.population) adjustPopulation(delta.population);
  if (delta.safety) adjustSafety(delta.safety);
  if (delta.environment) adjustEnvironment(delta.environment);
  if (delta.satisfaction) adjustSatisfaction(delta.satisfaction);
}

const responseMetricLabels = {
  fiscal: "財政",
  population: "人口",
  safety: "安全",
  environment: "生態",
  satisfaction: "滿意度",
};

function interactiveEventRule(event = state.currentEvent) {
  return event ? RULES.responses.event[event.name] ?? null : null;
}

function responsePaymentPreview(rule) {
  if (!rule) return "免費";
  if (state.money >= rule.cost) return `金幣 -${rule.cost}`;
  return `金幣不足時改為${responseMetricLabels[rule.fallback.metric]} ${rule.fallback.amount}`;
}

function commitResponsePayment(rule) {
  if (!rule?.cost) return null;
  if (state.money >= rule.cost) {
    state.money = Math.max(0, state.money - rule.cost);
    return { type: "money", metric: "money", amount: -rule.cost, applied: true };
  }
  return { type: "fallback", ...rule.fallback, applied: false };
}

function applyDeferredResponsePayment(payment) {
  if (!payment || payment.applied) return;
  if (payment.metric === "fiscal") state.fiscal = Math.round(clamp(state.fiscal + payment.amount, 0, 100));
  if (payment.metric === "satisfaction") adjustSatisfaction(payment.amount);
  if (payment.metric === "safety") adjustSafety(payment.amount);
  if (payment.metric === "environment") adjustEnvironment(payment.amount);
  payment.applied = true;
}

function scaleMetricDelta(delta, multiplier, negativeOnly = false) {
  return Object.fromEntries(Object.entries(delta ?? {}).map(([metric, value]) => [
    metric,
    !negativeOnly || value < 0 ? value * multiplier : value,
  ]));
}

function scaleBuildingMetricBonus(bonuses, multiplier, negativeOnly = false) {
  return Object.fromEntries(Object.entries(bonuses ?? {}).map(([building, effects]) => [
    building,
    scaleMetricDelta(effects, multiplier, negativeOnly),
  ]));
}

function resolvedEventResponse(event, choice = "free") {
  const rule = interactiveEventRule(event);
  const metricDelta = { ...resolveMetricDelta(event.metricDelta) };
  const modifiers = {
    ...(event.modifiers ?? {}),
    buildingMetricBonus: { ...(event.modifiers?.buildingMetricBonus ?? {}) },
  };
  if (choice !== "active" || !rule) return { metricDelta, modifiers };
  const effect = rule.effect ?? {};
  let nextMetricDelta = effect.metricDelta ? { ...effect.metricDelta } : metricDelta;
  if (effect.negativeMetricMultiplier) {
    nextMetricDelta = scaleMetricDelta(nextMetricDelta, effect.negativeMetricMultiplier, true);
  }
  if (effect.buildingMetricBonusMultiplier) {
    modifiers.buildingMetricBonus = scaleBuildingMetricBonus(
      modifiers.buildingMetricBonus,
      effect.buildingMetricBonusMultiplier,
    );
  }
  if (effect.negativeBuildingBonusMultiplier) {
    modifiers.buildingMetricBonus = scaleBuildingMetricBonus(
      modifiers.buildingMetricBonus,
      effect.negativeBuildingBonusMultiplier,
      true,
    );
  }
  ["buildingEffectMultiplier", "buildingFiscalBonus"].forEach((key) => {
    if (effect[key]) modifiers[key] = { ...(modifiers[key] ?? {}), ...effect[key] };
  });
  ["freeBuildOptions", "waiveNewFacilityMaintenance", "disasterPopulationLossMultiplier"].forEach((key) => {
    if (effect[key] !== undefined) modifiers[key] = effect[key];
  });
  return { metricDelta: nextMetricDelta, modifiers };
}

const eventPreviewMetricKeys = ["fiscal", "population", "safety", "environment", "satisfaction"];

function projectedBuildingMetrics(modifiers = {}) {
  const totals = Object.fromEntries(eventPreviewMetricKeys.map((metric) => [metric, 0]));
  state.grid.flat().forEach((tile) => {
    const effects = buildingTurnEffects[tile.building];
    if (!effects || tile.hp <= 0) return;
    const efficiency = effectiveBuildingEfficiency(tile);
    const levelMultiplier = RULE_MATH.upgradeEffectMultiplier(tile.level);
    const effectMultiplier = modifiers.buildingEffectMultiplier?.[tile.building] ?? 1;
    const metricBonus = modifiers.buildingMetricBonus?.[tile.building] ?? {};
    const incomeMultiplier = modifiers.incomeMultiplier ?? 1;
    totals.fiscal += (
      effects.fiscal * levelMultiplier
      + (modifiers.buildingFiscalBonus?.[tile.building] ?? 0)
      + (metricBonus.fiscal ?? 0)
    ) * efficiency * effectMultiplier * incomeMultiplier;
    totals.population += (
      effects.population * levelMultiplier + (metricBonus.population ?? 0)
    ) * efficiency * effectMultiplier;
    totals.safety += (
      effects.safety * levelMultiplier + (metricBonus.safety ?? 0)
    ) * efficiency * effectMultiplier;
    totals.environment += (
      effects.environment * levelMultiplier
      + (modifiers.buildingEnvironmentBonus?.[tile.building] ?? 0)
      + (metricBonus.environment ?? 0)
    ) * efficiency * effectMultiplier;
    totals.satisfaction += (
      effects.satisfaction * levelMultiplier + (metricBonus.satisfaction ?? 0)
    ) * efficiency * effectMultiplier;
  });
  return totals;
}

function eventImpactLevel(values) {
  const magnitude = eventPreviewMetricKeys.reduce((sum, metric) => sum + Math.abs(values[metric] ?? 0), 0);
  if (magnitude < 0.05) return { level: "neutral", levelLabel: "無直接變化" };
  if (magnitude <= 2) return { level: "minor", levelLabel: "輕微" };
  if (magnitude <= 5) return { level: "moderate", levelLabel: "中度" };
  if (magnitude <= 9) return { level: "severe", levelLabel: "顯著" };
  return { level: "major", levelLabel: "重大" };
}

function formatEventPreviewValue(value) {
  const normalized = Math.abs(value) < 0.05 ? 0 : Math.round(value * 10) / 10;
  if (!normalized) return "0";
  const magnitude = Number.isInteger(Math.abs(normalized))
    ? `${Math.abs(normalized)}`
    : Math.abs(normalized).toFixed(1);
  return `${normalized > 0 ? "+" : "−"}${magnitude}`;
}

function eventSpecialEffectNote(resolved) {
  const notes = [];
  Object.entries(resolved.modifiers.buildingEffectMultiplier ?? {}).forEach(([building, multiplier]) => {
    notes.push(`${buildingMeta[building]?.label ?? building}本季效果 ×${Number(multiplier).toFixed(1)}`);
  });
  const freeBuildOptions = resolved.modifiers.freeBuildOptions ?? [];
  if (freeBuildOptions.length) notes.push(`可免費建造 ${freeBuildOptions.length} 種防災設施各一座`);
  if (resolved.modifiers.waiveNewFacilityMaintenance) notes.push("本季新建防災設施免維護費");
  if (resolved.modifiers.disasterPopulationLossMultiplier !== undefined) {
    notes.push("若本季發生災害，人口損失差異將於災害應變卡另行估算");
  }
  return notes.join("；");
}

function eventResponsePreview(event, choice = "free") {
  const rule = interactiveEventRule(event);
  const resolved = resolvedEventResponse(event, choice);
  const baselineBuildings = projectedBuildingMetrics();
  const responseBuildings = projectedBuildingMetrics(resolved.modifiers);
  const rawValues = Object.fromEntries(eventPreviewMetricKeys.map((metric) => {
    let buildingDelta = responseBuildings[metric] - baselineBuildings[metric];
    if (["fiscal", "population"].includes(metric)) {
      const current = metric === "fiscal" ? state.fiscal : state.population;
      buildingDelta = RULE_MATH.diminishedGrowth(metric, current, responseBuildings[metric])
        - RULE_MATH.diminishedGrowth(metric, current, baselineBuildings[metric]);
    }
    let value = buildingDelta + Number(resolved.metricDelta[metric] ?? 0);
    if (choice === "active" && rule && state.money < rule.cost && rule.fallback.metric === metric) {
      value += rule.fallback.amount;
    }
    const current = metric === "fiscal" || metric === "population"
      ? state[metric]
      : score(state[metric]);
    return [metric, clamp(current + value, 0, 100) - current];
  }));
  return {
    kind: "event",
    headingLabel: "預估影響",
    ...eventImpactLevel(rawValues),
    values: rawValues,
    rows: eventPreviewMetricKeys.map((metric) => ({
      label: responseMetricLabels[metric],
      value: formatEventPreviewValue(rawValues[metric]),
      tone: rawValues[metric] > 0.049 ? "positive" : rawValues[metric] < -0.049 ? "negative" : "neutral",
    })),
    specialNote: eventSpecialEffectNote(resolved),
  };
}

function eventResponsePreviews(event) {
  const free = eventResponsePreview(event, "free");
  const active = eventResponsePreview(event, "active");
  free.note = `比較基準${free.specialNote ? `；${free.specialNote}` : ""}`;
  const differences = eventPreviewMetricKeys
    .map((metric) => ({ metric, value: active.values[metric] - free.values[metric] }))
    .filter(({ value }) => Math.abs(value) >= 0.05)
    .map(({ metric, value }) => `${responseMetricLabels[metric]} ${formatEventPreviewValue(value)}`);
  active.note = `${differences.length ? `較原應對：${differences.join("、")}` : "數值影響與原應對相同"}${active.specialNote ? `；${active.specialNote}` : ""}`;
  return { free, active };
}

function applyEventResponse(choice) {
  const event = state.currentEvent;
  const rule = interactiveEventRule(event);
  if (!event || !rule || !["free", "active"].includes(choice)) return false;
  const resolved = resolvedEventResponse(event, choice);
  resetEventModifiers();
  applyEventModifiers(resolved.modifiers);
  state.eventMetricDelta = resolved.metricDelta;
  state.seasonFlow.eventResponse = {
    key: choice,
    label: choice === "active" ? rule.activeLabel : "維持原應對",
  };
  state.seasonFlow.eventPayment = choice === "active" ? commitResponsePayment(rule) : null;
  recordEventExplorationDecision(event, state.seasonFlow.eventResponse.label, state.seasonFlow.eventPayment, { persist: false });
  state.seasonFlow.phase = "planning";
  generateSeasonMissions();
  setupBuildButtons();
  updateEventStatus();
  updateHud();
  updateSeasonFlowUi();
  saveGame();
  return true;
}

function updateSeasonFlowUi() {
  if (!state.seasonFlow) state.seasonFlow = createSeasonFlowState();
  const phase = state.seasonFlow.phase;
  const activeIndex = RULES.responses.phases.indexOf(phase);
  ui.seasonPhaseItems.forEach((item, index) => {
    item.classList.toggle("active", index === activeIndex);
    item.classList.toggle("complete", index < activeIndex || (phase === "settlement" && index === activeIndex));
    item.setAttribute("aria-current", index === activeIndex ? "step" : "false");
  });
  const labels = {
    event: "請先處理季初事件",
    planning: "完成規劃",
    response: "請先確認災害應變",
    settlement: "進入下一季",
  };
  const hints = {
    event: "先確認本季事件與應對方案。",
    planning: "調查、建造與整備完成後推進。",
    response: "確認本季災害應變方案。",
    settlement: "本季已結算，可進入下一季。",
  };
  if (phase === "response") {
    const stageHints = {
      alert: "查看災害警戒，選擇本季的應變方案。",
      occurrence: "災害正在發生，動畫結束後將接續應變或災損揭露。",
      response: "確認本場災害的應變方案。",
      damage: "正在計算並揭露本季災害損失。",
      report: "本季災害處理完成，請查看災損報告。",
    };
    hints.response = stageHints[state.seasonFlow.presentationStage] ?? hints.response;
  }
  ui.nextTurn.textContent = labels[phase] ?? "完成規劃";
  ui.seasonPhaseHint.textContent = hints[phase] ?? "查看目前進度並完成本季操作。";
  ui.seasonPhaseHint.title = ui.seasonPhaseHint.textContent;
  ui.seasonPhaseHint.closest(".bureau-heading-surface")?.setAttribute("aria-label", `市長辦公室：${ui.seasonPhaseHint.textContent}`);
  const reportBlocksProgress = disasterReportPanelOpen && phase !== "settlement";
  ui.nextTurn.disabled = gameEnded || turnAdvancing || disasterPresentationBusy || reportBlocksProgress || phase === "event" || phase === "response";
  renderContextDialogue();
  renderGuidanceUi();
  syncDesktopBlockingSidebar();
}

function activeToolState() {
  if (selectedSurvey) {
    const option = surveyOptions[selectedSurvey];
    const free = selectedSurvey === "medium" && state.story.freeMediumSurveys > 0;
    return { key: "survey", label: option.label, cost: free ? "本次免費" : `${option.cost} 金幣`, instruction: `請點選地圖，調查${option.description.replace("調查", "")}。` };
  }
  if (repairMode) return { key: "repair", label: "修復建築", cost: "依損壞程度收費", instruction: "請點選一棟耐久未滿的建築。" };
  if (demolishMode) return { key: "demolish", label: "拆除建築", cost: `${DEMOLITION_COST} 金幣`, instruction: "請點選要拆除的現有建築。" };
  if (cleanupMode) return { key: "cleanup", label: "清理廢墟", cost: `${RUIN_CLEANUP_COST} 金幣`, instruction: "請點選一處殘破地基。" };
  if (upgradeMode) return { key: "upgrade", label: "升級建築", cost: "依建築與等級收費", instruction: "請點選耐久 100 的 Lv1 或 Lv2 發展建築。" };
  if (selectedBuild) return { key: "build", label: buildingMeta[selectedBuild].label, cost: `${eventCostFor(selectedBuild)} 金幣`, instruction: "請點選可建造的空地。" };
  return null;
}

function activeToolTileError(tile, tool = activeToolState()) {
  if (!tile || !tool) return "";
  if (tool.key === "build") return placementError(tile, selectedBuild);
  if (tool.key === "repair") {
    if (tile.building === Building.NONE) return "此處沒有可修復的建築。";
    if (tile.hp >= 100) return "這棟建築的耐久已滿。";
  }
  if (tool.key === "demolish" && tile.building === Building.NONE) return "此處沒有可拆除的建築。";
  if (tool.key === "cleanup" && !hasRuin(tile)) return "此處沒有需要清理的廢墟。";
  if (tool.key === "upgrade") {
    if (!RULES.upgrades.supportedBuildings.includes(tile.building)) return "只有住宅、商業、工業與觀光建築可升級。";
    if (RULE_MATH.buildingLevel(tile.level) >= 3) return "這棟建築已達最高等級。";
    if (tile.hp !== 100) return "升級前必須先將耐久修復至 100。";
  }
  return "";
}

function cancelActiveTool() {
  clearTouchBuildPreview();
  selectedBuild = null;
  selectedSurvey = "";
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  upgradeMode = false;
  updateBuildButtons();
  updateSurveyButtons();
  renderMaintenancePanel();
  render();
}

function setMunicipalInfoDrawerOpen(open, { focus = false } = {}) {
  municipalInfoDrawerOpen = Boolean(open);
  ui.municipalInfoDrawer.hidden = !municipalInfoDrawerOpen;
  ui.municipalInfoDrawer.setAttribute("aria-hidden", municipalInfoDrawerOpen ? "false" : "true");
  ui.municipalInfoToggle.setAttribute("aria-expanded", municipalInfoDrawerOpen ? "true" : "false");
  if (municipalInfoDrawerOpen && focus) ui.municipalInfoClose.focus({ preventScroll: true });
  if (!municipalInfoDrawerOpen && focus) {
    const returnTarget = ui.mapSettingsMenu.hidden ? ui.mapSettingsToggle : ui.municipalInfoToggle;
    returnTarget.focus({ preventScroll: true });
  }
}

function setMapSettingsMenuOpen(open, { focus = false } = {}) {
  const nextOpen = Boolean(open);
  if (!nextOpen) setHazardLayerMenuOpen(false);
  ui.mapSettingsMenu.hidden = !nextOpen;
  ui.mapSettingsToggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  ui.mapSettingsToggle.setAttribute("aria-label", nextOpen ? "關閉遊戲設定" : "開啟遊戲設定");
  if (focus) {
    const target = nextOpen
      ? ui.mapSettingsMenu.querySelector("[role='menuitem']:not([hidden]):not(:disabled)")
      : ui.mapSettingsToggle;
    requestAnimationFrame(() => target?.focus({ preventScroll: true }));
  }
}

function openResearchRecordsFromSettings() {
  setMapSettingsMenuOpen(false);
  ui.researchDataPanel.open = true;
  ui.municipalNoticePanel.classList.remove("collapsed");
  ui.contextDialogueToggle.setAttribute("aria-expanded", "true");
  ui.contextDialogueToggle.setAttribute("aria-label", "收合秘書處通報");
  ui.contextDialogueToggle.textContent = "⌃";
  if (isDesktopWorkspace()) openDesktopWorkspacePanel("secretariat");
  else if (activeWorkspacePanel !== "disaster") setWorkspacePanel("disaster");
  saveUiPreferences();
  requestAnimationFrame(() => {
    const summary = ui.researchDataPanel.querySelector(":scope > summary");
    summary?.scrollIntoView({ block: "nearest", behavior: motionReduced() ? "auto" : "smooth" });
    summary?.focus({ preventScroll: true });
  });
}

function setWorkspacePanel(panelName = null, { focus = false } = {}) {
  const compact = window.matchMedia("(max-width: 1100px)").matches;
  activeWorkspacePanel = compact && panelName && panelName !== activeWorkspacePanel ? panelName : null;
  if (compact && activeWorkspacePanel !== "flow" && municipalInfoDrawerOpen) setMunicipalInfoDrawerOpen(false);
  ui.workspacePanels.forEach((panel) => {
    panel.classList.toggle("mobile-drawer-open", compact && panel.dataset.workspacePanel === activeWorkspacePanel);
  });
  ui.workspacePanelToggles.forEach((button) => {
    const selected = compact && button.dataset.workspaceToggle === activeWorkspacePanel;
    button.setAttribute("aria-expanded", selected ? "true" : "false");
  });
  ui.workspaceBackdrop.hidden = !compact || !activeWorkspacePanel;
  if (compact && activeWorkspacePanel === "disaster" && ui.explorationHistoryPanel.open) {
    requestAnimationFrame(renderExplorationMetricChart);
  }
  if (focus && activeWorkspacePanel) {
    const panel = ui.workspacePanels.find((item) => item.dataset.workspacePanel === activeWorkspacePanel);
    panel?.querySelector("button:not(:disabled):not(.bureau-help-button), [tabindex='0']")?.focus({ preventScroll: true });
  }
}

function ensureWorkspacePanel(panelName) {
  if (!window.matchMedia("(max-width: 1100px)").matches) return;
  if (activeWorkspacePanel !== panelName) setWorkspacePanel(panelName);
}

function isDesktopWorkspace() {
  return window.matchMedia("(min-width: 1101px)").matches;
}

function syncDesktopWorkspaceLayout() {
  if (!ui.municipalWorkspace) return;
  ui.municipalWorkspace.classList.toggle("desktop-left-collapsed", desktopLeftCollapsed);
  ui.municipalWorkspace.classList.toggle("desktop-right-collapsed", desktopRightCollapsed);
  ui.desktopLeftSidebarToggle.setAttribute("aria-expanded", String(!desktopLeftCollapsed));
  ui.desktopLeftSidebarToggle.setAttribute("aria-label", desktopLeftCollapsed ? "展開左側局處欄" : "收合左側局處欄");
  ui.desktopLeftSidebarToggle.title = desktopLeftCollapsed ? "展開左側局處欄" : "收合左側局處欄";
  ui.desktopRightSidebarToggle.setAttribute("aria-expanded", String(!desktopRightCollapsed));
  ui.desktopRightSidebarToggle.setAttribute("aria-label", desktopRightCollapsed ? "展開右側資訊欄" : "收合右側資訊欄");
  ui.desktopRightSidebarToggle.title = desktopRightCollapsed ? "展開右側資訊欄" : "收合右側資訊欄";
  const blocking = Boolean(desktopBlockingLayoutKey());
  ui.desktopSidebarRailButtons.filter((button) => ["flow", "secretariat", "disaster"].includes(button.dataset.desktopPanel))
    .forEach((button) => button.classList.toggle("has-alert", blocking));
  scheduleMapResize();
}

function setDesktopSidebar(side, collapsed, { persist = true, userInitiated = true } = {}) {
  if (!isDesktopWorkspace()) return;
  const isLeft = side === "left";
  const content = isLeft ? document.getElementById("desktopLeftSidebarContent") : document.getElementById("desktopRightSidebarContent");
  const railTarget = isLeft ? "works" : "flow";
  const focusMovesToRail = Boolean(collapsed && content?.contains(document.activeElement));
  if (userInitiated) {
    if (!isLeft && desktopBlockingSidebarKey) {
      desktopBlockingUserOverrideKey = desktopBlockingSidebarKey;
      desktopBlockingRightRestore = false;
    }
  }
  if (isLeft) desktopLeftCollapsed = Boolean(collapsed);
  else desktopRightCollapsed = Boolean(collapsed);
  syncDesktopWorkspaceLayout();
  if (persist) saveUiPreferences();
  if (focusMovesToRail) {
    requestAnimationFrame(() => ui.desktopSidebarRailButtons.find((button) => button.dataset.desktopPanel === railTarget)?.focus({ preventScroll: true }));
  }
}

function openDesktopWorkspacePanel(panelName) {
  if (!isDesktopWorkspace()) return;
  const isLeft = ["works", "development"].includes(panelName);
  setDesktopSidebar(isLeft ? "left" : "right", false, { userInitiated: true });
  const target = panelName === "secretariat"
    ? ui.municipalNoticePanel
    : panelName === "disaster"
      ? document.querySelector(".disaster-info-zone")
      : ui.workspacePanels.find((panel) => panel.dataset.workspacePanel === panelName);
  requestAnimationFrame(() => {
    target?.scrollIntoView({ block: "nearest", behavior: motionReduced() ? "auto" : "smooth" });
    target?.querySelector("button:not(:disabled), [tabindex='0']")?.focus({ preventScroll: true });
  });
}

function desktopBlockingLayoutKey() {
  if (disasterReportPanelOpen) return `report-${state.turn}`;
  if (state.seasonFlow?.phase === "event") return `event-${state.turn}`;
  if (state.seasonFlow?.phase === "response") {
    return `response-${state.turn}-${state.seasonFlow.responseIndex ?? 0}-${state.seasonFlow.presentationStage ?? "pending"}`;
  }
  return "";
}

function syncDesktopBlockingSidebar() {
  if (!isDesktopWorkspace()) return;
  const nextKey = desktopBlockingLayoutKey();
  if (nextKey === desktopBlockingSidebarKey) {
    syncDesktopWorkspaceLayout();
    return;
  }
  if (desktopBlockingSidebarKey && desktopBlockingRightRestore
    && desktopBlockingUserOverrideKey !== desktopBlockingSidebarKey) {
    desktopRightCollapsed = true;
  }
  desktopBlockingSidebarKey = nextKey;
  desktopBlockingRightRestore = false;
  if (!nextKey) {
    desktopBlockingUserOverrideKey = "";
    syncDesktopWorkspaceLayout();
    return;
  }
  if (desktopBlockingUserOverrideKey !== nextKey && desktopRightCollapsed) {
    desktopBlockingRightRestore = true;
    desktopRightCollapsed = false;
  }
  syncDesktopWorkspaceLayout();
}

function contextDialogueRoleMeta(role) {
  if (role === "weather") return { label: "氣象署", unit: "預報員｜天氣警報與觀測", mood: "alert" };
  if (role === "geology") return { label: "工務局", unit: "防災工程師｜災害應變與工程", mood: "alert" };
  if (role === "construction") return { label: "都市發展局", unit: "都市規劃師｜都市更新與復原", mood: "cautious" };
  return { label: "市民代表", unit: "市民聯絡｜生活狀況回報", mood: "worried" };
}

function disasterLearningHazardLabel(disasterKey) {
  return {
    flood: "淹水風險",
    earthquake: "斷層與液化風險",
    landslide: "坡地風險",
    typhoon: "暴潮風險",
  }[disasterKey] ?? "災害風險";
}

function disasterLearningInitialChoices(cycle) {
  const labels = {
    flood: ["可能和住宅選址有關", "可能和排水或防洪配置有關"],
    earthquake: ["可能和斷層或液化條件有關", "可能和避難配置有關"],
    landslide: ["可能和坡地條件有關", "可能和擋土防護配置有關"],
    typhoon: ["可能和地勢或海岸暴潮有關", "可能和避難或防風配置有關"],
  }[cycle.disasterKey];
  return [
    { key: "location", label: labels[0] },
    { key: "protection", label: labels[1] },
    { key: "other", label: "我有其他想法", text: true },
    { key: "uncertain", label: "我現在還不確定" },
  ];
}

function disasterLearningPrincipleChoices(cycle) {
  const choices = {
    flood: ["住宅選址先查看淹水風險", "低窪開發區附近預留滯洪或綠地", "避免集中開發高淹水風險地塊"],
    earthquake: ["住宅選址先查看斷層與液化風險", "開發區附近配置避難中心", "避免集中開發高地震風險地塊"],
    landslide: ["住宅選址先查看坡地風險", "坡地開發區附近配置擋土牆", "減少高坡地風險區的開發"],
    typhoon: ["住宅選址先查看暴潮風險與地形", "開發區附近配置避難中心", "減少高暴潮風險區的開發"],
  }[cycle.disasterKey];
  return [...choices.map((label, index) => ({ key: `principle-${index + 1}`, label })), { key: "other", label: "我有其他原則", text: true }];
}

function disasterLearningStrategyChoices(cycle) {
  const choices = {
    flood: ["調整下一處住宅選址", "增設滯洪池或綠地公園", "減少高淹水風險區開發"],
    earthquake: ["調整下一處住宅選址", "增設避難中心", "減少高斷層或液化風險區開發"],
    landslide: ["調整下一處住宅選址", "增設擋土牆", "減少高坡地風險區開發"],
    typhoon: ["調整下一處住宅選址", "增設避難中心", "減少高暴潮風險區開發"],
  }[cycle.disasterKey];
  return [...choices.map((label, index) => ({ key: `strategy-${index + 1}`, label })), { key: "observe", label: "維持原方案並繼續觀察" }];
}

function disasterLearningPrompt(cycle) {
  const sites = cycle.result.sites ?? [];
  const residential = sites.filter((site) => site.building === Building.RESIDENTIAL && site.damage > 0);
  if (residential.length) return `市長，這次${cycle.displayName}造成 ${residential.length} 處住宅受損。你覺得可能跟什麼有關？`;
  if (sites.length) return `市長，這次${cycle.displayName}影響了 ${sites.length} 個開發地塊。你想先從哪一項條件找線索？`;
  return `市長，這次${cycle.displayName}的直接損失較少。你想先查看哪些資料，再整理自己的判斷？`;
}

function disasterLearningEvidenceSummary(cycle) {
  const sites = cycle.snapshot.sites ?? [];
  const surveyed = sites.filter((site) => site.surveyed);
  const protectionCount = new Set(sites.flatMap((site) => site.protections ?? []).map((item) => `${item.x},${item.y},${item.building}`)).size;
  const riskText = surveyed.length
    ? `已探勘 ${surveyed.length} 處；最高已知${disasterLearningHazardLabel(cycle.disasterKey)} ${Math.round(Math.max(...surveyed.map((site) => site.relevantRisk)) * 100)}％`
    : "受災地塊未探勘；無可確認的風險百分比";
  return `${riskText}；當時對應防護 ${protectionCount} 座。`;
}

function disasterLearningComparableSites(cycle) {
  return (cycle.snapshot.sites ?? [])
    .map((site) => ({
      ...site,
      result: cycle.result.sites?.find((item) => item.x === site.x && item.y === site.y) ?? null,
    }))
    .filter((site) => site.result)
    .sort((left, right) => (right.result.damage ?? 0) - (left.result.damage ?? 0))
    .slice(0, 2);
}

function disasterLearningSiteFact(cycle, site) {
  const risk = site.surveyed
    ? `、已知${disasterLearningHazardLabel(cycle.disasterKey)} ${Math.round(site.relevantRisk * 100)}％`
    : "、風險尚未探勘";
  return `${formatTileCoordinate(site.x, site.y)} ${site.buildingName}、${terrainMeta[site.terrain]?.label ?? site.terrain}${risk}、耐久損失 ${site.result?.damage ?? 0}`;
}

function disasterLearningStageData(cycle) {
  const readOnly = ["completed", "waiting_followup", "no_followup"].includes(cycle.status);
  if (readOnly) return {
    role: "construction",
    title: "本輪規劃紀錄",
    prompt: `你預計採取「${cycle.answers.strategyLabel ?? "尚未選擇"}」，並預測「${cycle.answers.predictionLabel ?? cycle.answers.predictionText ?? "尚未填寫"}」。`,
    evidence: cycle.status === "no_followup" ? "任期內尚未觀察到可比較的同類災害。" : `已記錄 ${cycle.actualActions.length} 項實際操作，等待下一次同類災害觀察。`,
    choices: [],
    mapLabel: "查看受災地塊",
    progress: "完成",
    readOnly: true,
  };
  if (cycle.step === "followup") {
    const previous = disasterLearningCycle(cycle.reviewOfEventId);
    return {
      role: "citizen",
      title: "回顧上次規劃",
      prompt: `上次你預期「${previous?.answers.predictionLabel ?? previous?.answers.predictionText ?? "尚未填寫"}」。這次觀察到 ${cycle.scaleLabel}、影響 ${cycle.result.sites?.length ?? 0} 處，和你想的一樣嗎？`,
      evidence: previous ? `上次實際操作 ${previous.actualActions.length} 項；上次損失耐久 ${previous.result.totalDamage ?? 0}，這次 ${cycle.result.totalDamage ?? 0}。災害強度與地點可能不同，請自行判讀。` : "目前沒有可供比較的前次紀錄。",
      choices: ["符合預期", "部分符合", "不符合", "仍不確定"].map((label, index) => ({ key: `followup-${index + 1}`, label, text: index === 1 || index === 2 })),
      mapLabel: "查看本次受災地塊",
      progress: "回顧",
    };
  }
  if (cycle.step === "reflectionInitial") return {
    role: "citizen",
    title: "市民提問",
    prompt: disasterLearningPrompt(cycle),
    evidence: "",
    choices: disasterLearningInitialChoices(cycle),
    mapLabel: "查看受災地塊",
    progress: "1／5",
  };
  if (cycle.step === "reflectionReview") return {
    role: "citizen",
    title: "重新看看你的判斷",
    prompt: `你原本選擇「${cycle.answers.initialLabel}」。查看受災位置與防護後，要保留還是修改？`,
    evidence: disasterLearningEvidenceSummary(cycle),
    choices: [
      { key: "keep", label: "保留原判斷" },
      { key: "revise", label: "修改判斷", text: true },
    ],
    mapLabel: "查看地塊與當時防護",
    progress: "2／5",
  };
  if (cycle.step === "concept") return {
    role: "geology",
    title: "工務局資料對照",
    prompt: `我們把受災地塊和${disasterLearningHazardLabel(cycle.disasterKey)}放在一起看。下次選住宅用地時，你會先看什麼？`,
    evidence: disasterLearningEvidenceSummary(cycle),
    choices: disasterLearningPrincipleChoices(cycle),
    mapLabel: disasterLearningComparableSites(cycle).length >= 2
      ? `比較兩處地塊與${disasterLearningHazardLabel(cycle.disasterKey)}`
      : `查看${disasterLearningHazardLabel(cycle.disasterKey)}`,
    progress: "3／5",
  };
  if (cycle.step === "experiment") return {
    role: "construction",
    title: "都市發展局規劃",
    prompt: "依照你剛才整理的原則，下一次你想試哪個做法？選擇後仍要回到地圖親自執行。",
    evidence: cycle.answers.principleLabel ? `你的規劃原則：${cycle.answers.principleLabel}` : "請先選擇一項可實際嘗試的策略。",
    choices: disasterLearningStrategyChoices(cycle),
    mapLabel: "查看可規劃地塊",
    progress: "4／5",
  };
  return {
    role: "construction",
    title: "寫下你的預測",
    prompt: `如果採取「${cycle.answers.strategyLabel}」，你預期下一次同類災害會看到什麼變化？`,
    evidence: "預測不計分；若任期內沒有再遇到同類災害，會保留為尚未觀察。",
    choices: ["建築損失可能減少", "受災位置可能改變", "差異可能不明顯", "我還不確定"].map((label, index) => ({ key: `prediction-${index + 1}`, label, text: index === 3 })),
    mapLabel: "",
    progress: "5／5",
  };
}

function openDisasterLearning(eventId) {
  const cycle = disasterLearningCycle(eventId);
  if (!cycle || cycle.status === "skipped") return false;
  hideDisasterReport(true);
  if (["pending", "deferred"].includes(cycle.status)) cycle.status = "in_progress";
  state.disasterLearning.activeEventId = cycle.eventId;
  state.disasterLearning.reviewMode = false;
  disasterLearningSelectedChoice = cycle.answers?.draftChoices?.[cycle.step] ?? "";
  clearContextDialogueQueue({ preserveReportLink: true });
  renderContextDialogue();
  saveGame();
  return true;
}

function closeDisasterLearning(status = null) {
  const cycle = activeDisasterLearningCycle();
  if (cycle && status) cycle.status = status;
  state.disasterLearning.activeEventId = null;
  state.disasterLearning.reviewMode = false;
  disasterLearningSelectedChoice = "";
  renderContextDialogue();
  renderDisasterHistory();
  saveGame();
}

function disasterLearningViewMap() {
  const cycle = activeDisasterLearningCycle();
  if (!cycle) return;
  const data = disasterLearningStageData(cycle);
  const worst = [...(cycle.result.sites ?? [])].sort((left, right) => (right.damage ?? 0) - (left.damage ?? 0))[0];
  let viewType = "受災地塊";
  if (cycle.step === "concept") {
    const viewedModes = new Set(cycle.viewedData.filter((item) => item.step === "concept").map((item) => item.mode));
    const mode = cycle.disasterKey === "earthquake"
      ? viewedModes.has("fault") ? "liquefaction" : "fault"
      : cycle.disasterKey === "typhoon" ? "stormSurge" : cycle.disasterKey;
    setHazardMode(mode);
    viewType = `${mode === "fault"
      ? "斷層風險"
      : mode === "liquefaction"
        ? "液化風險"
        : disasterLearningHazardLabel(cycle.disasterKey)}圖層`;
  } else if (cycle.step === "experiment") {
    ensureWorkspacePanel("development");
    viewType = "都市發展局建築規劃";
  }
  if (worst) focusMapTile(worst.x, worst.y);
  const snapshotSite = worst ? cycle.snapshot.sites?.find((site) => site.x === worst.x && site.y === worst.y) : null;
  if (snapshotSite) {
    showActionToast(`受災當時｜${buildingMeta[snapshotSite.building]?.label ?? "開發地塊"}｜耐久 ${snapshotSite.hp}｜對應防護 ${snapshotSite.protections?.length ?? 0} 處`);
  }
  const comparableSites = cycle.step === "concept" ? disasterLearningComparableSites(cycle) : [];
  if (comparableSites.length >= 2) {
    showActionToast(`地塊比較｜${comparableSites.map((site) => disasterLearningSiteFact(cycle, site)).join("；")}`);
  }
  const viewed = {
    type: viewType,
    step: cycle.step,
    mode: cycle.step === "concept" ? hazardMode : null,
    x: worst?.x ?? null,
    y: worst?.y ?? null,
  };
  cycle.viewedData.push(viewed);
  recordDisasterLearningEntry(cycle, {
    stage: cycle.step === "concept" ? "抽象概念化" : cycle.step === "experiment" ? "主動實驗" : "反思觀察",
    recordType: "資料查閱",
    role: "學生操作",
    prompt: data.prompt,
    systemHint: viewType,
    targets: comparableSites.length >= 2
      ? comparableSites.map((site) => formatTileCoordinate(site.x, site.y)).join("；")
      : worst ? formatTileCoordinate(worst.x, worst.y) : "",
    status: disasterLearningStatusLabel(cycle.status),
  });
  state.disasterLearning.reviewMode = true;
  renderContextDialogue();
  saveGame();
}

function submitDisasterLearningStep() {
  const cycle = activeDisasterLearningCycle();
  if (!cycle) return;
  const data = disasterLearningStageData(cycle);
  if (data.readOnly) {
    closeDisasterLearning();
    return;
  }
  const choice = data.choices.find((item) => item.key === disasterLearningSelectedChoice);
  if (!choice) {
    showActionToast("請先選擇一項回答");
    return;
  }
  const studentText = ui.disasterLearningText.value.trim().slice(0, 120);
  if (cycle.step === "followup") {
    const previous = disasterLearningCycle(cycle.reviewOfEventId);
    if (previous) {
      previous.followUp = { ...(previous.followUp ?? {}), response: choice.label, text: studentText, status: "reviewed" };
      previous.status = "completed";
      recordDisasterLearningEntry(previous, {
        stage: "後續觀察",
        recordType: "學生回答",
        role: "市民代表",
        prompt: data.prompt,
        studentOption: choice.label,
        studentText,
        followUpEventId: cycle.eventId,
        followUpObservation: choice.label,
        status: disasterLearningStatusLabel(previous.status),
      });
    }
    cycle.step = "reflectionInitial";
  } else if (cycle.step === "reflectionInitial") {
    if (!cycle.answers.initialLabel) {
      cycle.answers.initialKey = choice.key;
      cycle.answers.initialLabel = choice.label;
      cycle.answers.initialText = studentText;
      recordDisasterLearningEntry(cycle, {
        stage: "反思觀察",
        recordType: studentText ? "學生選項與自填文字" : "學生選項",
        role: "市民代表",
        prompt: data.prompt,
        studentOption: choice.label,
        studentText,
        status: disasterLearningStatusLabel(cycle.status),
      });
    }
    cycle.step = "reflectionReview";
  } else if (cycle.step === "reflectionReview") {
    cycle.answers.reviewKey = choice.key;
    cycle.answers.reviewLabel = choice.label;
    cycle.answers.revisedText = choice.key === "revise" ? studentText : "";
    recordDisasterLearningEntry(cycle, {
      stage: "反思觀察",
      recordType: "學生修正",
      role: "市民代表",
      prompt: data.prompt,
      studentOption: choice.label,
      studentText: cycle.answers.revisedText,
      status: disasterLearningStatusLabel(cycle.status),
    });
    cycle.step = "concept";
  } else if (cycle.step === "concept") {
    cycle.answers.principleKey = choice.key;
    cycle.answers.principleLabel = studentText || choice.label;
    recordDisasterLearningEntry(cycle, {
      stage: "抽象概念化",
      recordType: studentText ? "學生原則與自填文字" : "學生原則",
      role: "工務局",
      prompt: data.prompt,
      studentOption: choice.label,
      studentText,
      principle: cycle.answers.principleLabel,
      status: disasterLearningStatusLabel(cycle.status),
    });
    cycle.step = "experiment";
  } else if (cycle.step === "experiment") {
    cycle.answers.strategyKey = choice.key;
    cycle.answers.strategyLabel = choice.label;
    recordDisasterLearningEntry(cycle, {
      stage: "主動實驗",
      recordType: "學生策略",
      role: "都市發展局",
      prompt: data.prompt,
      studentOption: choice.label,
      strategy: choice.label,
      status: disasterLearningStatusLabel(cycle.status),
    });
    cycle.step = "prediction";
  } else {
    cycle.answers.predictionKey = choice.key;
    cycle.answers.predictionLabel = choice.label;
    cycle.answers.predictionText = studentText;
    cycle.status = "waiting_followup";
    recordDisasterLearningEntry(cycle, {
      stage: "主動實驗",
      recordType: studentText ? "學生預測與自填文字" : "學生預測",
      role: "都市發展局",
      prompt: data.prompt,
      studentOption: choice.label,
      studentText,
      strategy: cycle.answers.strategyLabel,
      prediction: studentText || choice.label,
      status: disasterLearningStatusLabel(cycle.status),
    });
    closeDisasterLearning();
    showActionToast("規劃已記錄｜請回到城市親自嘗試");
    return;
  }
  disasterLearningSelectedChoice = "";
  ui.disasterLearningText.value = "";
  renderContextDialogue();
  renderDisasterHistory();
  saveGame();
}

function renderDisasterLearning() {
  const cycle = activeDisasterLearningCycle();
  if (!cycle || !ui.disasterLearningPanel) {
    ui.disasterLearningPanel.hidden = true;
    ui.municipalWorkspace?.classList.remove("disaster-learning-active");
    ui.contextDialoguePanel?.classList.remove("disaster-learning-review-mode");
    return false;
  }
  ui.municipalWorkspace?.classList.add("disaster-learning-active");
  ui.contextDialoguePanel?.classList.toggle("disaster-learning-review-mode", state.disasterLearning.reviewMode);
  ui.disasterLearningPanel.hidden = false;
  ui.contextRpgDialogue.hidden = true;
  ui.contextRpgStandby.hidden = true;
  ui.contextDialoguePanel.classList.remove("standby-mode", "collapse-alert");
  ui.contextDialoguePanel.classList.add("rpg-mode", "disaster-learning-mode");
  ui.disasterLearningResume.hidden = !state.disasterLearning.reviewMode;
  ui.disasterLearningContent.hidden = state.disasterLearning.reviewMode;
  if (state.disasterLearning.reviewMode) {
    ui.disasterLearningResumeMeta.textContent = `${cycle.displayName}｜${disasterLearningStatusLabel(cycle.status)}`;
    return true;
  }
  const data = disasterLearningStageData(cycle);
  const role = contextDialogueRoleMeta(data.role);
  setAdvisorPortrait(ui.disasterLearningPortrait, data.role, data.role === "citizen" ? "worried" : data.role === "construction" ? "cautious" : "alert");
  ui.disasterLearningPortrait.alt = `${role.label}立繪`;
  ui.disasterLearningRole.textContent = role.label;
  ui.disasterLearningUnit.textContent = role.unit;
  ui.disasterLearningProgress.textContent = data.progress;
  ui.disasterLearningTitle.textContent = data.title;
  ui.disasterLearningPrompt.textContent = data.prompt;
  ui.disasterLearningEvidence.textContent = data.evidence ?? "";
  ui.disasterLearningEvidence.hidden = !data.evidence;
  if (!disasterLearningSelectedChoice) {
    disasterLearningSelectedChoice = cycle.answers?.draftChoices?.[cycle.step] ?? "";
  }
  const draftText = cycle.answers?.draftText?.[cycle.step] ?? "";
  ui.disasterLearningText.value = draftText;
  ui.disasterLearningChoices.replaceChildren();
  data.choices.forEach((choice) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "disaster-learning-choice";
    button.dataset.choice = choice.key;
    button.textContent = choice.label;
    button.setAttribute("aria-pressed", String(choice.key === disasterLearningSelectedChoice));
    button.addEventListener("click", () => {
      disasterLearningSelectedChoice = choice.key;
      cycle.answers.draftChoices = { ...(cycle.answers.draftChoices ?? {}), [cycle.step]: choice.key };
      ui.disasterLearningTextField.hidden = !choice.text;
      ui.disasterLearningChoices.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      if (choice.text) ui.disasterLearningText.focus();
      saveGame();
    });
    ui.disasterLearningChoices.appendChild(button);
  });
  const selected = data.choices.find((choice) => choice.key === disasterLearningSelectedChoice);
  ui.disasterLearningTextField.hidden = !selected?.text;
  ui.disasterLearningTextLabel.textContent = cycle.step === "prediction" ? "補充預測" : cycle.step === "concept" ? "補充原則" : "補充想法";
  ui.disasterLearningMap.hidden = !data.mapLabel;
  ui.disasterLearningMap.textContent = data.mapLabel || "查看地圖";
  ui.disasterLearningLater.hidden = Boolean(data.readOnly);
  ui.disasterLearningSkip.hidden = Boolean(data.readOnly);
  ui.disasterLearningContinue.textContent = data.readOnly ? "關閉" : cycle.step === "prediction" ? "記錄並返回城市" : "繼續";
  return true;
}

function startupBriefingContextLines() {
  const openingChapter = RULES.story.chapters.find((chapter) => chapter.year === 1);
  if (!openingChapter) return [];
  const startupKeys = [
    "openingCitizenLife",
    "openingLand",
    "openingGoal",
    "openingDevelopmentFailure",
    "openingRiskFailure",
  ];
  return startupKeys.map((key) => openingChapter.lines.find((line) => line.key === key)).filter(Boolean).map((line) => ({
    role: line.role,
    mood: line.role === "citizen" ? "hopeful" : line.role === "construction" ? "energetic" : "alert",
    title: line.title ?? openingChapter.title,
    text: line.key === "openingGoal"
      ? `任期共 ${Math.ceil(RULES.game.maxTurn / 4)} 年、${RULES.game.maxTurn} 季。第 ${RULES.game.maxTurn} 季結算後，滿意度達 ${RULES.game.finalSatisfactionTarget} 即勝利；未達則失敗。`
      : line.startupText ?? storyLineText(line),
  }));
}

function showStartupBriefingInContext() {
  return setContextDialogueQueue("startup-rules-briefing", startupBriefingContextLines(), {
    force: true,
    sourceLimit: 5,
  });
}

function failureWarningDialogue(key) {
  const warnings = {
    population: {
      role: "citizen",
      mood: "disappointed",
      title: "人口流失警告",
      text: `目前人口僅剩 ${state.population}。人口降至 ${RULES.game.populationFailureThreshold} 時，城市將立即失敗；請檢查受災住宅、人口承載與生活服務。`,
    },
    fiscal: {
      role: "construction",
      mood: "cautious",
      title: "財政危機警告",
      text: `目前財政 ${state.fiscal}、金幣 ${state.money}。財政低於 ${RULES.game.fiscalFailureThreshold} 且金幣降至 ${RULES.game.moneyFailureThreshold} 時，城市將立即失敗；請優先穩定收入與支出。`,
    },
    safety: {
      role: "geology",
      mood: "alert",
      title: "安全危機警告",
      text: `目前安全僅剩 ${score(state.safety)}。安全降至 ${RULES.game.safetyFailureThreshold} 時，城市將立即失敗；請檢查高風險開發與防災設施。`,
    },
    environment: {
      role: "geology",
      mood: "alert",
      title: "生態危機警告",
      text: `目前生態值僅剩 ${score(state.environment)}。生態值連續 ${RULES.game.environmentFailureConsecutiveSeasons} 季低於 ${RULES.game.environmentFailureThreshold} 時，城市將立即失敗；請控制污染並增加生態緩衝。`,
    },
  };
  return warnings[key] ?? null;
}

function maybeShowFailureThresholdWarning() {
  if (
    gameEnded
    || activeStory
    || contextDialogueQueue.length
    || disasterReportPanelOpen
    || ui.dialog.open
    || ["event", "response"].includes(state.seasonFlow.phase)
  ) return false;
  const seen = new Set(state.failureWarningsSeen ?? []);
  const key = RULE_MATH.failureWarningKeys({
    population: state.population,
    fiscal: state.fiscal,
    money: state.money,
    safetyScore: score(state.safety),
    environmentScore: score(state.environment),
  }).find((warningKey) => !seen.has(warningKey));
  const line = failureWarningDialogue(key);
  if (!key || !line) return false;
  state.failureWarningsSeen = [...seen, key];
  const shown = setContextDialogueQueue(`failure-warning-${key}-${state.turn}`, [line]);
  if (!shown) state.failureWarningsSeen = [...seen];
  return shown;
}

function disasterResponseRole(disasterKey) {
  return ["rain", "typhoon"].includes(disasterKey) ? "weather" : "geology";
}

function resetContextDialogueAdvanceLock() {
  if (contextDialogueAdvanceTimer !== null) window.clearTimeout(contextDialogueAdvanceTimer);
  contextDialogueAdvanceTimer = null;
  clearContextDialogueAutoPlay();
  contextDialogueAdvanceLocked = false;
  if (ui.contextRpgNext) ui.contextRpgNext.disabled = false;
}

function resetContextDialogueTransition() {
  if (contextDialogueTransitionTimer !== null) window.clearTimeout(contextDialogueTransitionTimer);
  contextDialogueTransitionTimer = null;
  contextDialogueTransitioning = false;
  ui.contextRpgDialogue?.classList.remove("leaving-for-report");
  if (ui.contextRpgSkip) ui.contextRpgSkip.disabled = false;
  if (ui.contextRpgAction) ui.contextRpgAction.disabled = false;
}

function cancelContextDialogueIdentityAnimation({ clearStyles = true } = {}) {
  contextDialogueIdentityToken += 1;
  if (contextDialogueIdentityAnimation) {
    try {
      contextDialogueIdentityAnimation.commitStyles();
    } catch {
      // The animation may already have completed between frames.
    }
    contextDialogueIdentityAnimation.cancel();
  }
  contextDialogueIdentityAnimation = null;
  if (clearStyles && ui.contextRpgIdentity) {
    ui.contextRpgIdentity.style.removeProperty("opacity");
    ui.contextRpgIdentity.style.removeProperty("transform");
  }
}

function resetContextDialogueIdentity() {
  cancelContextDialogueIdentityAnimation();
  contextDialogueIdentityRenderedKey = "";
  contextDialogueIdentityTargetKey = "";
}

function contextDialogueGraphemes(text) {
  const value = `${text ?? ""}`;
  if (typeof Intl?.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("zh-Hant", { granularity: "grapheme" });
    return [...segmenter.segment(value)].map((item) => item.segment);
  }
  return Array.from(value);
}

function contextDialogueTypingDuration(length) {
  const profiles = {
    slow: { step: 38, min: 360, max: 1200, test: 420 },
    normal: { step: 28, min: 280, max: 920, test: 320 },
    fast: { step: 18, min: 200, max: 650, test: 220 },
  };
  const profile = profiles[dialogueTypewriterSpeed] ?? profiles.normal;
  return TEST_MODE ? profile.test : Math.min(profile.max, Math.max(profile.min, length * profile.step));
}

function playDialogueTypingSound(grapheme, nowMs = performance.now()) {
  if (!dialogueTypingSoundEnabled
    || !dialogueTypewriterEnabled
    || !musicDesiredPlaying
    || ui.backgroundMusic.paused
    || document.hidden
    || musicVolume <= 0
    || !grapheme
    || /[\s，。！？；：、,.!?;:]/u.test(grapheme)
    || nowMs - dialogueTypingLastSoundTime < 55) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    policyAudioContext ??= new AudioContextClass();
    if (policyAudioContext.state === "suspended") policyAudioContext.resume().catch(() => {});
    const now = policyAudioContext.currentTime;
    const gain = policyAudioContext.createGain();
    const oscillator = policyAudioContext.createOscillator();
    const code = grapheme.codePointAt(0) ?? 0;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(520 + (code % 5) * 18, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0008, musicVolume * 0.006), now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    oscillator.connect(gain);
    gain.connect(policyAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.03);
    dialogueTypingLastSoundTime = nowMs;
  } catch {
    // Dialogue audio is optional; text rendering must remain uninterrupted.
  }
}

function cancelContextDialogueTyping({ reveal = false } = {}) {
  if (contextDialogueTypingFrame !== null) window.cancelAnimationFrame(contextDialogueTypingFrame);
  contextDialogueTypingFrame = null;
  if (reveal && ui.contextRpgText) ui.contextRpgText.textContent = contextDialogueTypingText;
  contextDialogueTypingComplete = true;
  ui.contextRpgText?.classList.remove("typing");
}

function resetContextDialogueTyping() {
  cancelContextDialogueTyping();
  contextDialogueTypingKey = "";
  contextDialogueTypingText = "";
}

function clearContextDialogueAutoPlay() {
  if (contextDialogueAutoPlayTimer !== null) window.clearTimeout(contextDialogueAutoPlayTimer);
  contextDialogueAutoPlayTimer = null;
}

function contextDialogueAutoPlayDelay(text) {
  const length = contextDialogueGraphemes(text).length;
  const profiles = {
    slow: { step: 80, min: 1800, max: 3200, test: 300 },
    normal: { step: 60, min: 1200, max: 2400, test: 220 },
    fast: { step: 40, min: 800, max: 1600, test: 140 },
  };
  const profile = profiles[dialogueTypewriterSpeed] ?? profiles.normal;
  return TEST_MODE ? profile.test : Math.min(profile.max, Math.max(profile.min, length * profile.step));
}

function scheduleContextDialogueAutoPlay() {
  clearContextDialogueAutoPlay();
  const line = contextDialogueQueue[contextDialogueIndex];
  const canAdvance = dialogueAutoPlayEnabled
    && contextDialogueTypingComplete
    && !contextDialogueAdvanceLocked
    && !contextDialogueTransitioning
    && contextDialogueIndex < contextDialogueQueue.length - 1
    && line
    && !line.action;
  if (!canAdvance) return;
  const scheduledKey = contextDialogueKey;
  const scheduledIndex = contextDialogueIndex;
  contextDialogueAutoPlayTimer = window.setTimeout(() => {
    contextDialogueAutoPlayTimer = null;
    if (!dialogueAutoPlayEnabled
      || scheduledKey !== contextDialogueKey
      || scheduledIndex !== contextDialogueIndex
      || contextDialogueQueue[contextDialogueIndex]?.action) return;
    advanceContextDialogue();
  }, contextDialogueAutoPlayDelay(line.text));
}

function contextDialogueCompletionLabel() {
  const isLastLine = contextDialogueIndex === contextDialogueQueue.length - 1;
  if (!isLastLine) return "下一句";
  if (contextDialogueCompletion === "response-card") {
    return currentLockedDisaster()?.status === "none" ? "進行季末結算" : "前往應變";
  }
  if (contextDialogueCompletion === "disaster-report") return "查看災損報告";
  return "完成";
}

function updateContextDialogueNextButton() {
  if (!ui.contextRpgNext) return;
  const isLastLine = contextDialogueIndex === contextDialogueQueue.length - 1;
  const isArrow = !isLastLine;
  const accessibleLabel = contextDialogueTypingComplete ? "下一句" : "顯示全文";
  ui.contextRpgNext.classList.toggle("is-arrow", isArrow);
  ui.contextRpgNext.classList.toggle("is-ready", isArrow && contextDialogueTypingComplete);
  ui.contextRpgNext.textContent = isArrow
    ? ""
    : contextDialogueTypingComplete ? contextDialogueCompletionLabel() : "顯示全文";
  ui.contextRpgNext.setAttribute("aria-label", isArrow ? accessibleLabel : ui.contextRpgNext.textContent);
  ui.contextRpgNext.title = isArrow ? accessibleLabel : "";
  ui.contextRpgNext.classList.toggle(
    "report-action",
    contextDialogueTypingComplete && isLastLine && contextDialogueCompletion === "disaster-report",
  );
}

function startContextDialogueTyping(pageKey, text) {
  const fullText = `${text ?? ""}`;
  ui.contextRpgText.setAttribute("aria-label", fullText);
  ui.contextRpgText.setAttribute("aria-live", "off");
  if (pageKey === contextDialogueTypingKey) return;
  cancelContextDialogueTyping();
  contextDialogueTypingKey = pageKey;
  contextDialogueTypingText = fullText;
  if (!fullText || !dialogueTypewriterEnabled || motionReduced()) {
    ui.contextRpgText.textContent = fullText;
    contextDialogueTypingComplete = true;
    updateContextDialogueNextButton();
    scheduleContextDialogueAutoPlay();
    return;
  }

  const graphemes = contextDialogueGraphemes(fullText);
  const duration = contextDialogueTypingDuration(graphemes.length);
  const startedAt = performance.now();
  let previousVisibleCount = 0;
  dialogueTypingLastSoundTime = 0;
  contextDialogueTypingComplete = false;
  ui.contextRpgText.textContent = graphemes[0] ?? "";
  ui.contextRpgText.classList.add("typing");
  updateContextDialogueNextButton();
  const tick = (now) => {
    const progress = clamp((now - startedAt) / duration, 0, 1);
    const visibleCount = Math.max(1, Math.ceil(graphemes.length * progress));
    ui.contextRpgText.textContent = graphemes.slice(0, visibleCount).join("");
    if (visibleCount > previousVisibleCount) playDialogueTypingSound(graphemes[visibleCount - 1], now);
    previousVisibleCount = visibleCount;
    if (progress < 1) {
      contextDialogueTypingFrame = window.requestAnimationFrame(tick);
      return;
    }
    contextDialogueTypingFrame = null;
    contextDialogueTypingComplete = true;
    ui.contextRpgText.textContent = fullText;
    ui.contextRpgText.classList.remove("typing");
    updateContextDialogueNextButton();
    scheduleContextDialogueAutoPlay();
  };
  contextDialogueTypingFrame = window.requestAnimationFrame(tick);
}

function updateContextDialogueIdentity(roleKey, label, unit) {
  const identity = ui.contextRpgIdentity;
  const nextKey = `${roleKey}|${label}|${unit}`;
  if (!identity) return;
  if (!contextDialogueIdentityRenderedKey || motionReduced()) {
    cancelContextDialogueIdentityAnimation();
    ui.contextRpgRole.textContent = label;
    ui.contextRpgUnit.textContent = unit;
    contextDialogueIdentityRenderedKey = nextKey;
    contextDialogueIdentityTargetKey = nextKey;
    return;
  }
  if (nextKey === contextDialogueIdentityTargetKey) return;

  cancelContextDialogueIdentityAnimation({ clearStyles: false });
  contextDialogueIdentityTargetKey = nextKey;
  const token = contextDialogueIdentityToken;
  const computed = window.getComputedStyle(identity);
  const startOpacity = Number.parseFloat(computed.opacity) || 1;
  const startTransform = computed.transform === "none" ? "translateY(0)" : computed.transform;
  contextDialogueIdentityAnimation = identity.animate([
    { opacity: startOpacity, transform: startTransform },
    { opacity: 0, transform: "translateY(-5px)" },
  ], { duration: 90, easing: "cubic-bezier(0.32, 0, 0.67, 0)", fill: "forwards" });
  contextDialogueIdentityAnimation.finished.then(() => {
    if (token !== contextDialogueIdentityToken || contextDialogueIdentityTargetKey !== nextKey) return;
    ui.contextRpgRole.textContent = label;
    ui.contextRpgUnit.textContent = unit;
    contextDialogueIdentityRenderedKey = nextKey;
    identity.style.opacity = "0";
    identity.style.transform = "translateY(5px)";
    contextDialogueIdentityAnimation = identity.animate([
      { opacity: 0, transform: "translateY(5px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 150, easing: "cubic-bezier(0.33, 1, 0.68, 1)", fill: "forwards" });
    return contextDialogueIdentityAnimation.finished;
  }).then(() => {
    if (token !== contextDialogueIdentityToken || contextDialogueIdentityTargetKey !== nextKey) return;
    contextDialogueIdentityAnimation = null;
    identity.style.removeProperty("opacity");
    identity.style.removeProperty("transform");
  }).catch(() => {
    // A newer role change intentionally interrupts the current animation.
  });
}

function clearContextDialogueQueue({ preserveReportLink = false } = {}) {
  resetContextDialogueAdvanceLock();
  resetContextDialogueTransition();
  resetContextDialogueIdentity();
  resetContextDialogueTyping();
  contextDialogueQueue = [];
  contextDialogueIndex = 0;
  contextDialogueKey = "";
  contextDialogueCompletion = null;
  ui.contextDialoguePanel?.classList.remove("rpg-mode", "collapse-alert");
  ui.contextDialoguePanel?.classList.add("standby-mode");
  if (ui.contextRpgDialogue) ui.contextRpgDialogue.hidden = true;
  if (ui.contextRpgStandby) ui.contextRpgStandby.hidden = false;
  renderSeasonMissionPanel();
  if (!preserveReportLink) ui.disasterReportReopen.hidden = true;
}

const CONTEXT_DIALOGUE_PAGE_LIMIT = 6;
const CONTEXT_DIALOGUE_TEXT_LIMIT = 46;

function splitLongContextDialogueSegment(segment, limit = CONTEXT_DIALOGUE_TEXT_LIMIT) {
  const chunks = [];
  let remaining = `${segment ?? ""}`.trim();
  while (remaining.length > limit) {
    const windowText = remaining.slice(0, limit + 1);
    const naturalBreak = Math.max(
      windowText.lastIndexOf("，"),
      windowText.lastIndexOf("、"),
      windowText.lastIndexOf("："),
      windowText.lastIndexOf(","),
    );
    const cut = naturalBreak >= Math.floor(limit * 0.55) ? naturalBreak + 1 : limit;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function paginateContextDialogueText(text, limit = CONTEXT_DIALOGUE_TEXT_LIMIT) {
  const normalized = `${text ?? ""}`.trim();
  if (!normalized) return [""];
  const segments = normalized.match(/[^。！？；]+[。！？；]?/g) ?? [normalized];
  const pieces = segments.flatMap((segment) => splitLongContextDialogueSegment(segment, limit));
  const pages = [];
  let page = "";
  pieces.forEach((piece) => {
    if (!page) {
      page = piece;
      return;
    }
    if ((page + piece).length <= limit) {
      page += piece;
      return;
    }
    pages.push(page);
    page = piece;
  });
  if (page) pages.push(page);
  return pages.length ? pages : [normalized];
}

function expandContextDialogueLines(lines, sourceLimit = 3) {
  const sourceLines = (lines ?? []).filter(Boolean).slice(0, sourceLimit);
  const expanded = [];
  sourceLines.forEach((line, lineIndex) => {
    const remainingSourceLines = sourceLines.length - lineIndex - 1;
    const availablePages = Math.max(1, CONTEXT_DIALOGUE_PAGE_LIMIT - expanded.length - remainingSourceLines);
    const textPages = paginateContextDialogueText(line.text);
    const visiblePages = textPages.slice(0, availablePages);
    if (textPages.length > availablePages) {
      visiblePages[visiblePages.length - 1] = textPages.slice(availablePages - 1).join("");
    }
    visiblePages.forEach((text, pageIndex) => {
      const isLastPage = pageIndex === visiblePages.length - 1;
      const normalizedLine = {
        role: "citizen",
        mood: null,
        title: "市政通報",
        text: "",
        action: null,
        ...line,
      };
      expanded.push({
        ...normalizedLine,
        text,
        action: isLastPage ? line.action ?? null : null,
        locations: isLastPage ? line.locations ?? [] : [],
      });
    });
  });
  return expanded.slice(0, CONTEXT_DIALOGUE_PAGE_LIMIT);
}

function setContextDialogueQueue(key, lines, { force = false, onComplete = null, sourceLimit = 3 } = {}) {
  const nextLines = expandContextDialogueLines(lines, sourceLimit);
  if (!nextLines.length || (!force && key === contextDialogueKey)) return false;
  resetContextDialogueAdvanceLock();
  contextDialogueKey = key;
  contextDialogueQueue = nextLines;
  contextDialogueIndex = 0;
  contextDialogueCompletion = onComplete;
  ui.disasterReportReopen.hidden = true;
  renderContextDialogue();
  return true;
}

function finishContextDialogue({ openReport = true } = {}) {
  const completion = contextDialogueCompletion;
  if (completion === "disaster-report" && openReport && lastDisasterReportData && !contextDialogueTransitioning) {
    contextDialogueTransitioning = true;
    contextDialogueAdvanceLocked = true;
    ui.contextRpgNext.disabled = true;
    ui.contextRpgSkip.disabled = true;
    ui.contextRpgAction.disabled = true;
    ui.contextRpgDialogue.classList.add("leaving-for-report");
    const delay = motionReduced() ? 0 : TEST_MODE ? 40 : 160;
    contextDialogueTransitionTimer = window.setTimeout(() => {
      contextDialogueTransitionTimer = null;
      ui.contextRpgDialogue.classList.remove("leaving-for-report");
      contextDialogueTransitioning = false;
      contextDialogueAdvanceLocked = false;
      ui.contextRpgNext.disabled = false;
      ui.contextRpgSkip.disabled = false;
      ui.contextRpgAction.disabled = false;
      reopenDisasterReport();
    }, delay);
    return;
  }
  clearContextDialogueQueue({ preserveReportLink: true });
  ui.disasterReportReopen.hidden = !lastDisasterReportData;
  renderContextDialogue();
  if (completion === "response-card" && state.seasonFlow.phase === "response") showDisasterResponseCard();
}

function advanceContextDialogue() {
  if (!contextDialogueQueue.length || contextDialogueAdvanceLocked) return;
  clearContextDialogueAutoPlay();
  if (!contextDialogueTypingComplete) {
    cancelContextDialogueTyping({ reveal: true });
    updateContextDialogueNextButton();
    scheduleContextDialogueAutoPlay();
    return;
  }
  if (contextDialogueIndex < contextDialogueQueue.length - 1) {
    contextDialogueAdvanceLocked = true;
    ui.contextRpgNext.disabled = true;
    contextDialogueIndex += 1;
    renderContextDialogue();
    contextDialogueAdvanceTimer = window.setTimeout(() => {
      contextDialogueAdvanceTimer = null;
      contextDialogueAdvanceLocked = false;
      ui.contextRpgNext.disabled = false;
      scheduleContextDialogueAutoPlay();
    }, 140);
    return;
  }
  finishContextDialogue();
}

function runContextDialogueAction(action) {
  if (!action) return;
  if (action.type === "locate" && Number.isInteger(action.x) && Number.isInteger(action.y)) {
    focusMapTile(action.x, action.y);
    return;
  }
  if (action.type === "works") {
    ensureWorkspacePanel("works");
    setWorksTab("engineering");
    if (Number.isInteger(action.x) && Number.isInteger(action.y)) focusMapTile(action.x, action.y);
    return;
  }
  if (action.type === "cleanup") {
    activateToolGuidance("cleanup");
    if (Number.isInteger(action.x) && Number.isInteger(action.y)) focusMapTile(action.x, action.y);
  }
}

function renderContextRpgDialogue() {
  const line = contextDialogueQueue[contextDialogueIndex];
  if (!line) return false;
  ui.contextDialoguePanel.classList.remove("standby-mode");
  ui.contextDialoguePanel.classList.add("rpg-mode");
  ui.contextDialoguePanel.classList.toggle("collapse-alert", line.tone === "collapse");
  const role = contextDialogueRoleMeta(line.role);
  const mood = line.mood ?? role.mood;
  setAdvisorPortrait(ui.contextRpgPortrait, line.role, mood);
  ui.contextRpgPortrait.alt = `${role.label}立繪`;
  updateContextDialogueIdentity(line.role, role.label, line.unit ?? role.unit);
  ui.contextRpgProgress.textContent = `${contextDialogueIndex + 1}／${contextDialogueQueue.length}`;
  ui.contextRpgTitle.textContent = line.title;
  startContextDialogueTyping(`${contextDialogueKey}:${contextDialogueIndex}:${line.text}`, line.text);
  ui.contextRpgLocations.replaceChildren();
  const locations = Array.isArray(line.locations) ? line.locations : [];
  locations.forEach((location) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "context-rpg-location";
    button.dataset.x = `${location.x}`;
    button.dataset.y = `${location.y}`;
    button.textContent = formatTileCoordinate(location.x, location.y);
    button.setAttribute("aria-label", `定位影響地塊 ${formatTileCoordinate(location.x, location.y)}`);
    ui.contextRpgLocations.appendChild(button);
  });
  ui.contextRpgLocations.hidden = locations.length === 0;
  updateContextDialogueNextButton();
  ui.contextRpgAction.hidden = !line.action;
  if (line.action) ui.contextRpgAction.textContent = line.action.label;
  ui.contextRpgDialogue.hidden = false;
  ui.contextRpgStandby.hidden = true;
  return true;
}

function disasterOccurrenceDialogue(locked) {
  if (!locked || locked.status !== "locked") return;
  const displayName = disasterDisplayName(locked.key, locked.type, locked.variantKey);
  const descriptions = {
    earthquake: "市區已感受到明顯震動，請先確認居民安全；精確損失會在應變完成後公布。",
    rockfall: "坡地傳出落石，現場已開始封鎖；精確損失仍在確認中。",
    landslide: "坡地土砂已經移動，部分道路與建築周邊受到影響；目前仍在確認災情。",
    rain: "強降雨正在持續；目前尚無直接災損，請留意河道水位及坡地狀態。",
    flood: "積水正在擴大，低窪地區通行受阻；請依警戒區域安排應變。",
    typhoon: "強風豪雨已進入市區，居民正依指示避難；災情仍待風雨減弱後確認。",
  };
  const impactedTiles = locked.key === "rain" ? [] : disasterOccurrenceImpactTiles(locked);
  const visibleCoordinates = impactedTiles
    .slice(0, 4)
    .map((tile) => formatTileCoordinate(tile.x, tile.y));
  const remainingCount = Math.max(0, impactedTiles.length - visibleCoordinates.length);
  const locationSummary = visibleCoordinates.length
    ? `影響地塊：${visibleCoordinates.join("、")}${remainingCount ? `，另有 ${remainingCount} 處` : ""}。`
    : "";
  setContextDialogueQueue(
    `occurrence-${state.turn}-${state.seasonFlow.responseIndex}-${locked.key}`,
    [{
      role: "citizen",
      mood: "worried",
      title: `${displayName}現場回報`,
      text: `${descriptions[locked.key] ?? `${displayName}已發生，現場正確認居民與建築狀況。`}${locationSummary}`,
      locations: impactedTiles.slice(0, 4).map(({ x, y }) => ({ x, y })),
    }],
  );
}

function disasterAlertDialogue(locked) {
  if (!locked) return;
  if (locked.status === "none") {
    const pressure = disasterQuietSeasonStatus();
    setContextDialogueQueue(`quiet-${state.turn}`, [{
      role: "citizen",
      mood: "hopeful",
      title: "本季平安回報",
      text: `本季沒有形成自然災害。${pressure.label}；${pressure.detail}`,
    }]);
    return;
  }
  if (locked.status !== "locked") return;
  const displayName = disasterDisplayName(locked.key, locked.type, locked.variantKey);
  const followUpAlert = locked.chainRole === "secondary"
    ? locked.key === "flood"
      ? "工務局回報低窪區與河道水位持續上升，部分道路及建築周邊可能淹水。請確認抽排與交通管制方案。"
      : locked.key === "landslide"
        ? "工務局回報坡面已有土砂移動跡象，山腳開發區需提高警戒。請確認封鎖與撤離方案。"
        : null
    : null;
  setContextDialogueQueue(`alert-${state.turn}-${state.seasonFlow.responseIndex}-${locked.key}`, [{
    role: disasterResponseRole(locked.key),
    mood: "alert",
    title: `${displayName}警戒`,
    text: followUpAlert ?? (locked.key === "rain"
      ? "氣象署預報本季將有豪雨。降雨本身不造成直接災損，請先巡查河道、排水與坡地狀態。"
      : locked.key === "typhoon"
        ? `氣象署發布颱風警報，可能波及${locked.impactSummary ?? "局部區域"}。請先完成防風、防淹與撤離部署。`
        : `工務局已掌握${locked.riskLevel ?? "目前"}風險，可能波及${locked.impactSummary ?? "局部區域"}。請先完成本場應變部署。`),
  }]);
}

function disasterProtectionSuggestion(disasterKey) {
  if (["earthquake", "typhoon"].includes(disasterKey)) return "避難中心";
  if (["landslide", "rockfall"].includes(disasterKey)) return "擋土牆";
  if (disasterKey === "flood") return "滯洪池";
  return "對應防災設施";
}

function postDisasterDialogue(results) {
  const valid = (results ?? []).filter((result) => result?.status === "damage");
  if (!valid.length) return;
  const sites = valid.flatMap((result) => result.reportMeta?.sites ?? []);
  const affected = sites.length;
  const populationLoss = valid.reduce((sum, result) => sum + (result.populationLoss ?? 0), 0);
  const satisfactionLoss = valid.reduce((sum, result) => sum + (result.satisfactionLoss ?? 0), 0);
  const collapseSatisfactionPenalty = valid.reduce((sum, result) => sum + (result.collapseSatisfactionPenalty ?? 0), 0);
  const collapsed = sites.filter((site) => site.collapsed).length;
  const critical = sites.filter((site) => !site.collapsed && site.afterHp > 0 && site.afterHp <= 40);
  const damaged = sites.filter((site) => !site.collapsed && site.afterHp > 40 && site.afterHp < 100);
  const mitigated = valid.some((result) => result.results?.some((site) => site.mitigated || site.populationLossMultiplier < 1 || site.satisfactionLossMultiplier < 1));
  const worst = [...sites].sort((a, b) => (a.afterHp ?? 100) - (b.afterHp ?? 100))[0];
  const collapsedSites = sites.filter((site) => site.collapsed);
  const collapsedCoordinates = collapsedSites.slice(0, 3).map((site) => formatTileCoordinate(site.x, site.y)).join("、");
  const additionalCollapsed = Math.max(0, collapsedSites.length - 3);
  const collapseLocationText = collapsedCoordinates
    ? `${collapsedCoordinates}${additionalCollapsed ? `等 ${collapsedSites.length} 處` : ""}`
    : "";
  const disasterNames = [
    ...(results ?? []).some((result) => result?.disasterKey === "rain") ? ["豪雨"] : [],
    ...valid.map((result) => result.displayName).filter(Boolean),
  ].join("與") || "本季災害";
  const primaryKey = valid[0].disasterKey;
  let advice = "請依建築耐久與城市功能安排修復。";
  let action = worst ? { type: "locate", label: "定位最重災區", x: worst.x, y: worst.y } : { type: "works", label: "開啟工務局" };
  if (collapsed > 0) {
    advice = `請先清理${collapseLocationText || "受災區"}的廢墟，再依原有地形與需求評估原址重建。`;
    action = { type: "cleanup", label: "前往清理廢墟", x: collapsedSites[0]?.x, y: collapsedSites[0]?.y };
  } else if (critical.length) {
    advice = "重損建築會明顯降低城市機能，建議優先修復。";
    action = { type: "works", label: "前往修復", x: critical[0].x, y: critical[0].y };
  } else if (damaged.length) {
    advice = "目前沒有倒塌，但受損建築仍應依耐久與功能排定修復順序。";
  }
  const protection = [...new Set(valid.map((result) => disasterProtectionSuggestion(result.disasterKey)))].join("或");
  setContextDialogueQueue(`damage-${state.turn}-${valid.map((result) => result.disasterKey).join("-")}`, [
    {
      role: "citizen",
      mood: collapsed || populationLoss > 0 ? "disappointed" : "worried",
      title: collapsed ? "建築倒塌緊急回報" : "市民災情回報",
      text: `${disasterNames}影響 ${affected} 處開發地點，人口損失 ${populationLoss}、滿意度下降 ${Math.round(satisfactionLoss * 100)}。${collapseSatisfactionPenalty > 0 ? `${collapseLocationText}出現建築倒塌，額外造成滿意度 ${collapseSatisfactionPenalty} 點衝擊。` : "居民生活與通行狀況正逐步恢復。"}`,
      tone: collapsed ? "collapse" : null,
    },
    {
      role: "geology",
      mood: collapsed || critical.length ? "alert" : "reassured",
      title: collapsed ? "工務局廢墟勘查" : "工務局損害評估",
      text: `本次有 ${critical.length + damaged.length} 棟建築受損、${collapsed} 棟倒塌。${collapsed ? "殘破地基代表廢墟，須先清理才能重新建造。" : mitigated ? "既有防護已降低部分損失。" : "受災區未獲得足夠的防護緩衝。"}`,
      tone: collapsed ? "collapse" : null,
    },
    {
      role: "construction",
      mood: collapsed || critical.length ? "cautious" : "energetic",
      title: collapsed ? "都市發展局復原順序" : "都市復原建議",
      text: `${advice}後續可評估增設${protection}，降低同類災害造成的建築損失。`,
      action,
      tone: collapsed ? "collapse" : null,
    },
  ], { force: true, onComplete: "disaster-report" });
}

function restoreContextDialogueForSeason() {
  clearContextDialogueQueue();
  if (activeDisasterLearningCycle()) {
    renderContextDialogue();
    return;
  }
  if (state.seasonFlow.phase === "response") {
    const locked = currentLockedDisaster();
    if (state.seasonFlow.occurrencePlayed[state.seasonFlow.responseIndex]) disasterOccurrenceDialogue(locked);
    else disasterAlertDialogue(locked);
    return;
  }
  if (state.seasonFlow.phase !== "settlement") return;
  const records = (state.disasterHistory ?? []).filter(
    (record) => disasterRecordYear(record) === currentYear() && record.season === currentSeason().label,
  );
  if (!records.length) return;
  const sites = records.flatMap((record) => record.sites ?? []);
  const reportTitle = records.length > 1 ? "合併災損報告｜本季災害紀錄" : normalizePlayerDisasterTitle(records[0].title);
  const reportBody = records.map((record) => `${record.time}｜${normalizePlayerDisasterTitle(record.title)}\n${record.loss}`).join("\n\n");
  showDisasterReport(reportTitle, reportBody, "", { role: "geology", label: "工務局" }, {
    displayName: records.map((record) => record.variantLabel ?? record.type).join("＋"),
    disasterKey: records[0].disasterKey,
    learningEventId: records.find((record) => record.learningEventId)?.learningEventId ?? null,
    affectedTiles: records.flatMap((record) => record.affectedTiles ?? []),
    sites,
  }, { open: false });
  postDisasterDialogue(records.map((record) => ({
    status: "damage",
    disasterKey: record.disasterKey,
    displayName: record.variantLabel ?? record.type,
    populationLoss: (record.sites ?? []).reduce((sum, site) => sum + (site.populationLoss ?? 0), 0),
    reportMeta: { sites: record.sites ?? [] },
    results: record.sites ?? [],
  })));
}

function renderContextDialogue() {
  if (!ui.contextDialoguePanel || !state?.seasonFlow) return;
  if (renderDisasterLearning()) return;
  ui.contextDialoguePanel.classList.remove("disaster-learning-mode");
  const hasRpgDialogue = renderContextRpgDialogue();
  if (!hasRpgDialogue) {
    ui.contextDialoguePanel.classList.remove("rpg-mode", "collapse-alert");
    ui.contextDialoguePanel.classList.add("standby-mode");
    ui.contextRpgDialogue.hidden = true;
    ui.contextRpgStandby.hidden = false;
    renderSeasonMissionPanel();
  }
  ui.disasterReportPanel.hidden = !disasterReportPanelOpen;
  if (disasterReportPanelOpen && lastDisasterReportData) {
    ui.contextPlainContent.hidden = true;
    ui.contextDialogueTitle.textContent = lastDisasterReportData.title || "本季災損報告";
    ui.contextDialogueIcon.className = "context-dialogue-icon context-dialogue-icon-disaster";
    return;
  }
  ui.contextPlainContent.hidden = false;
  const tool = activeToolState();
  let selectedBuildingSummary = null;
  let title = "城市規劃";
  let text = "請觀察地圖並安排本季行動。";
  let icon = "flow";

  if (tool) {
    const tile = hoverTile ? getTile(hoverTile.x, hoverTile.y) : null;
    title = `${tool.label}｜${tool.cost}`;
    text = activeToolTileError(tile, tool) || tool.instruction;
    icon = "tool";
    if (tool.key === "build" && selectedBuild) selectedBuildingSummary = selectedBuild;
  } else if (state.seasonFlow.phase === "response") {
    title = "災害應變";
    text = ui.seasonPhaseHint.textContent || "確認本季災害狀況與應變方案。";
    icon = "disaster";
  } else if (state.seasonFlow.phase === "event" && state.currentEvent) {
    title = state.currentEvent.name;
    text = "先完成本季事件應對，再進入城市規劃。";
    icon = "event";
  } else if (state.seasonFlow.phase === "settlement") {
    title = "本季結算完成";
    text = "可查看本季結果，或直接進入下一季。";
  } else if (state.currentEvent) {
    title = `${state.currentEvent.category}｜${state.currentEvent.name}`;
    text = state.currentEvent.text;
    icon = "event";
  }

  ui.contextDialogueTitle.textContent = title;
  ui.contextDialogueText.textContent = text;
  ui.contextDialogueIcon.className = `context-dialogue-icon context-dialogue-icon-${icon}`;
  if (ui.contextBuildingSummary) {
    ui.contextBuildingSummary.hidden = !selectedBuildingSummary;
    ui.contextBuildingSummary.innerHTML = selectedBuildingSummary
      ? contextBuildingSummaryHtml(selectedBuildingSummary)
      : "";
  }
}

function focusGuidanceControl(element) {
  if (!element) return;
  element.scrollIntoView({ behavior: motionReduced() ? "auto" : "smooth", block: "center", inline: "center" });
  element.classList.add("guidance-target");
  element.focus({ preventScroll: true });
  window.setTimeout(() => element.classList.remove("guidance-target"), motionReduced() ? 500 : 1400);
}

function activateSurveyGuidance(type = "medium") {
  ensureWorkspacePanel("works");
  setGeologyInfoDrawerOpen(false);
  setWorksTab("survey");
  selectedBuild = null;
  selectedSurvey = type;
  repairMode = demolishMode = cleanupMode = upgradeMode = false;
  updateSurveyButtons();
  updateBuildButtons();
  renderMaintenancePanel();
  focusGuidanceControl(ui.surveyButtons.querySelector(`.survey-button[data-type="${type}"]`));
  render();
}

function activateToolGuidance(type) {
  ensureWorkspacePanel("works");
  clearTouchBuildPreview();
  setWorksTab("engineering");
  selectedBuild = null;
  selectedSurvey = "";
  repairMode = type === "repair";
  demolishMode = type === "demolish";
  cleanupMode = type === "cleanup";
  upgradeMode = type === "upgrade";
  updateSurveyButtons();
  updateBuildButtons();
  const button = ui.worksToolButtons.querySelector(`.build-button[data-action="${type}"]`);
  focusGuidanceControl(button);
  render();
}

function guidanceCandidate() {
  if (gameEnded) return { key: "ended", source: "任期結束", icon: "flow", title: "本次市長任期已結束", meta: "可查看最後結算，或重新開始新的城市。", actionLabel: "查看結算", action: "municipal-info" };
  if (activeStory) return { key: "opening-story", source: "新市長上任", icon: "event", title: "完成新局開場說明", meta: "了解城市背景、任期目標與提前失敗條件。", actionLabel: "繼續對話", action: "story" };
  if (state.seasonFlow.phase === "event") return { key: `event-${state.turn}`, source: "季初事件", icon: "event", title: state.currentEvent ? `處理「${state.currentEvent.name}」` : "確認本季事件", meta: "完成事件應對後才會進入城市規劃。", actionLabel: "處理事件", action: "event" };
  if (state.seasonFlow.phase === "response") return { key: `response-${state.turn}-${state.seasonFlow.responseIndex}-${state.seasonFlow.presentationStage}`, source: "災害應變", icon: "disaster", title: "完成目前的災害應變", meta: "請依中央市政通報前往應變；確認方案後才會揭露本季災損。", actionLabel: "", action: null };
  const tool = activeToolState();
  if (tool) return { key: `tool-${tool.key}-${selectedBuild ?? selectedSurvey}`, source: "目前工具", icon: tool.key, title: tool.instruction, meta: `${tool.label}｜${tool.cost}`, actionLabel: "回到地圖", action: "map" };
  if (state.seasonFlow.phase === "settlement") return { key: `settlement-${state.turn}`, source: "季末結算", icon: "flow", title: "查看本季結果並進入下一季", meta: "災損報告保持展開時也可以直接推進。", actionLabel: "進入下一季", action: "advance" };
  return { key: `planning-${state.turn}`, source: "城市規劃", icon: "flow", title: "完成本季的調查、建設與整備", meta: "準備完成後按下「完成規劃」，進入災害應變。", actionLabel: "完成規劃", action: "advance" };
}

function guidanceNeedsAttention(candidate) {
  return Boolean(
    candidate?.urgent
    || candidate?.source === "新市長上任"
    || candidate?.source === "季初事件"
    || candidate?.source === "災害應變"
    || candidate?.source === "任期結束"
  );
}

function applySmartGuidanceState(candidate) {
  if (!candidate || candidate.key === lastGuidanceCandidateKey) return;
  lastGuidanceCandidateKey = candidate.key;
  if (guidanceNeedsAttention(candidate) && !autoExpandedGuidanceKeys.has(candidate.key)) {
    autoExpandedGuidanceKeys.add(candidate.key);
    guidanceCollapsed = false;
    return;
  }
  guidanceCollapsed = true;
}

function performGuidanceAction(candidate = activeGuidanceCandidate) {
  if (!candidate) return;
  if (candidate.action === "story") return ui.storyContinue.focus();
  if (candidate.action === "event") {
    if (ui.eventOverlay.classList.contains("show")) return ui.eventConfirm.focus();
    if (state.currentEvent) showEventCard(state.currentEvent);
    return;
  }
  if (candidate.action === "survey") return activateSurveyGuidance("medium");
  if (candidate.action === "map") return canvas.focus({ preventScroll: false });
  if (candidate.action === "repair-damaged") {
    if (candidate.tile) focusMapTile(candidate.tile.x, candidate.tile.y);
    return activateToolGuidance("repair");
  }
  if (["repair", "cleanup", "upgrade"].includes(candidate.action)) return activateToolGuidance(candidate.action);
  if (candidate.action === "municipal-info") return setMunicipalInfoDrawerOpen(true);
  if (candidate.action === "advance") return ui.nextTurn.click();
}

function renderMapActionGuide() {
  const tool = activeToolState();
  ui.mapActionGuide.hidden = !tool;
  ui.mapActionGuide.setAttribute("aria-hidden", tool ? "false" : "true");
  if (!tool) {
    renderContextDialogue();
    return;
  }
  const tile = hoverTile ? getTile(hoverTile.x, hoverTile.y) : null;
  const error = activeToolTileError(tile, tool);
  ui.mapActionGuide.classList.toggle("has-error", Boolean(error));
  ui.mapActionGuideTitle.textContent = `${tool.label}｜${tool.cost}`;
  ui.mapActionGuideMeta.textContent = error || tool.instruction;
  renderContextDialogue();
}

function renderGuidanceUi(force = false) {
  if (!ui.guidancePanel) return;
  const candidate = guidanceCandidate();
  applySmartGuidanceState(candidate);
  activeGuidanceCandidate = candidate;
  const renderKey = `${candidate.key}|${guidanceCollapsed}|${activeToolState()?.key ?? ""}|${hoverTile?.x ?? ""},${hoverTile?.y ?? ""}`;
  if (!force && renderKey === lastGuidanceRenderKey) return;
  lastGuidanceRenderKey = renderKey;
  ui.guidancePanel.classList.toggle("collapsed", guidanceCollapsed);
  ui.guidancePanel.classList.toggle("urgent", Boolean(candidate.urgent));
  ui.guidanceIcon.className = `guidance-icon guidance-icon-${candidate.icon ?? "flow"}`;
  ui.guidanceSource.textContent = candidate.source;
  ui.guidanceTitle.textContent = candidate.title;
  ui.guidanceMeta.textContent = candidate.meta;
  ui.guidanceAction.textContent = candidate.actionLabel ?? "";
  ui.guidanceAction.hidden = !candidate.action || candidate.action === "advance";
  ui.guidanceBody.classList.remove("has-skip");
  ui.guidanceBody.hidden = guidanceCollapsed;
  ui.guidanceCollapse.setAttribute("aria-expanded", guidanceCollapsed ? "false" : "true");
  ui.guidanceCollapse.setAttribute("aria-label", guidanceCollapsed ? "展開行動指引" : "收合行動指引");
  ui.guidanceCollapse.textContent = guidanceCollapsed ? "⌄" : "⌃";
  renderMapActionGuide();
}

function refreshVisibleMetrics() {
  calculateMetrics();
  if (!interactiveEventRule() || state.seasonFlow.phase === "settlement") applyMetricDelta(state.eventMetricDelta);
}

function updateEventStatus() {
  ui.eventStatus.className = "event-status";
  if (!state.currentEvent) {
    ui.eventStatus.classList.add("status-neutral");
    ui.eventStatus.innerHTML = "<strong>本季事件</strong>第 1 季無事件，請先觀察地圖與規劃建設。";
    renderContextDialogue();
    return;
  }
  ui.eventStatus.classList.add(eventClass(state.currentEvent.category));
  if (isNegativeEvent(state.currentEvent, state.eventMetricDelta)) {
    ui.eventStatus.classList.add("status-negative");
  }
  const badge = eventBadgeHtml(state.currentEvent, state.eventMetricDelta, true);
  const affectedBuildings = eventAffectedBuildingsCompactHtml(state.currentEvent);
  const responseHtml = state.seasonFlow?.eventResponse
    ? `<span class="event-response-status">事件應對｜${escapeHtml(state.seasonFlow.eventResponse.label)}</span>`
    : "";
  ui.eventStatus.innerHTML = `<strong>${badge}${state.currentEvent.category}｜${state.currentEvent.name}</strong>${state.currentEvent.text}${responseHtml}${affectedBuildings}`;
  ui.eventStatus.querySelectorAll(".event-status-building[data-building]").forEach((item) => {
    const building = item.dataset.building;
    setupBuildingCardImageFallback(item.querySelector("img"), building);
    item.addEventListener("click", () => focusNextEventBuilding(building));
  });
  renderContextDialogue();
}

function storyLineText(line) {
  if (!line.dynamic) return line.text;
  if (line.dynamic === "openingGoal") return `市長，您有 ${Math.ceil(RULES.game.maxTurn / 4)} 年、共 ${RULES.game.maxTurn} 季治理這座城市。第 ${RULES.game.maxTurn} 季結算後，居民滿意度達 ${RULES.game.finalSatisfactionTarget} 以上即獲得市民肯定；未達目標則任務失敗。安全、生態、財政與人口都會影響居民感受。`;
  if (line.dynamic === "openingDevelopmentFailure") return `城市運作不能中斷。人口降至 ${RULES.game.populationFailureThreshold}，或財政低於 ${RULES.game.fiscalFailureThreshold} 且金幣降至 ${RULES.game.moneyFailureThreshold}，任期都會立即結束。`;
  if (line.dynamic === "openingRiskFailure") return `防災與生活環境同樣是底線。安全降至 ${RULES.game.safetyFailureThreshold}，或生態值連續 ${RULES.game.environmentFailureConsecutiveSeasons} 季低於 ${RULES.game.environmentFailureThreshold}，城市將無法繼續運作。`;
  if (line.dynamic === "openingResources") return `財政由建築、聯動與政策累積，財政與人口會分別帶來金幣收入。第一年每季提供 ${RULES.economy.startupGrantPerTurn} 金幣行動撥款；第 5 季起，結算後金幣低於 ${RULES.economy.lowTreasuryGrantThreshold} 時提供 ${RULES.economy.lowTreasuryGrantPerTurn} 金幣行動補助。城市既有建築為${starterBuildingSummary()}，效果為正常值的 50％。`;
  return "";
}

function storyRoleImage(role) {
  if (role === "construction") {
    return buildingCardImageSrcFromPath("assets/runtime/portraits/story/construction-advisers-energetic.png");
  }
  if (role === "geology") {
    return buildingCardImageSrcFromPath("assets/runtime/portraits/story/geology-advisers-alert.png");
  }
  if (role === "citizen") {
    return buildingCardImageSrcFromPath("assets/runtime/portraits/story/citizen-representative-hopeful.png");
  }
  return "";
}

function transitionStoryPortrait(src, role) {
  const current = ui.storyPortraitImage;
  const previous = ui.storyPortraitPrevious;
  if (current.getAttribute("src") === src) return;
  if (motionReduced()) {
    previous.classList.remove("visible");
    current.dataset.role = role;
    current.src = src;
    return;
  }
  if (current.getAttribute("src")) {
    previous.src = current.currentSrc || current.src;
    previous.dataset.role = current.dataset.role ?? "";
    previous.classList.add("visible");
  }
  current.dataset.role = role;
  current.classList.add("entering");
  current.src = src;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    current.classList.remove("entering");
    previous.classList.remove("visible");
  }));
}

function renderStoryCard() {
  if (!activeStory) return;
  const { chapter, lineIndex } = activeStory;
  ui.storyCard.classList.remove("showing-result");
  ui.storyContinue.hidden = false;
  const line = chapter.lines[Math.min(lineIndex, chapter.lines.length - 1)];
  const role = RULES.story.roles[line.role];
  ui.storyChapter.textContent = "新市長上任";
  ui.storyProgress.textContent = `${lineIndex + 1}／${chapter.lines.length}`;
  ui.storyTitle.textContent = line.title ?? chapter.title;
  ui.storyRole.textContent = role?.label ?? "市政團隊";
  ui.storyText.textContent = storyLineText(line);
  const image = storyRoleImage(line.role);
  ui.storyPortrait.classList.toggle("citizen", line.role === "citizen");
  transitionStoryPortrait(image, line.role);
  ui.storyPortraitImage.alt = "";
  ui.storyChoices.hidden = true;
  ui.storyChoices.replaceChildren();
  ui.storyContinue.disabled = false;
  ui.storyContinue.textContent = lineIndex === chapter.lines.length - 1 ? "開始任期" : "繼續";
}

function closeStoryCard() {
  if (storyResultTimer !== null) window.clearTimeout(storyResultTimer);
  storyResultTimer = null;
  const resolve = storyResolve;
  const completedOpeningStory = activeStory?.chapter?.year === 1 && state.turn === 1;
  activeStory = null;
  storyResolve = null;
  ui.storyOverlay.classList.remove("show");
  ui.storyOverlay.setAttribute("aria-hidden", "true");
  if (!turnAdvancing) ui.nextTurn.disabled = gameEnded;
  const shouldCreateOpeningMissions = completedOpeningStory
    && state.seasonMissions.turn !== state.turn;
  if (completedOpeningStory) initializeExplorationHistory({ persist: false });
  saveGame();
  resolve?.(true);
  if (shouldCreateOpeningMissions) {
    generateSeasonMissions();
    updateSeasonFlowUi();
    saveGame();
  }
}

function handleStoryContinue() {
  if (!activeStory) return;
  const { chapter } = activeStory;
  if (activeStory.lineIndex < chapter.lines.length - 1) {
    activeStory.lineIndex += 1;
    renderStoryCard();
    return;
  }
  state.story.seenChapters = [...new Set([...state.story.seenChapters, chapter.year])];
  closeStoryCard();
}

function showOpeningStory(year = currentYear()) {
  const chapter = RULES.story.chapters.find((item) => item.year === year);
  if (!chapter || state.story.seenChapters.includes(year)) return Promise.resolve(false);
  if (activeStory) return Promise.resolve(false);
  hideEventCard();
  activeStory = { chapter, lineIndex: 0 };
  ui.storyOverlay.classList.add("show");
  ui.storyOverlay.setAttribute("aria-hidden", "false");
  ui.nextTurn.disabled = true;
  renderStoryCard();
  window.requestAnimationFrame(() => ui.storyContinue.focus());
  return new Promise((resolve) => { storyResolve = resolve; });
}

function currentStoryChapterDue() {
  if (state.turn !== 1) return null;
  return RULES.story.chapters.find((chapter) => chapter.year === 1 && !state.story.seenChapters.includes(1)) ?? null;
}

const seasonMissionLabels = {
  money: "金幣",
  fiscal: "財政",
  population: "人口",
  safety: "安全",
  environment: "生態",
  satisfaction: "滿意度",
  build: "完成建造",
  survey: "完成探勘",
  repair: "完成修復",
  disasterRepair: "修復災損建築",
  disasterCleanup: "清理災後廢墟",
};

const seasonMissionFocusIndices = new Map();
const seasonMissionRewardPulseIds = new Set();

function pulseSeasonMissionReward(missionId) {
  seasonMissionRewardPulseIds.add(missionId);
  window.setTimeout(() => seasonMissionRewardPulseIds.delete(missionId), 700);
}

function recoveryActionForKind(kind) {
  return kind === "cleanup" ? "disasterCleanup" : kind === "repair" ? "disasterRepair" : null;
}

function reconcileDisasterRecoveryBacklog() {
  state.disasterRecoveryBacklog = normalizeDisasterRecoveryBacklog(state.disasterRecoveryBacklog);
  return state.disasterRecoveryBacklog;
}

function disasterRecoveryCandidates(action) {
  const kind = action === "disasterCleanup" ? "cleanup" : action === "disasterRepair" ? "repair" : null;
  if (!kind) return [];
  return reconcileDisasterRecoveryBacklog()
    .filter((candidate) => candidate.kind === kind)
    .sort((left, right) => {
      const leftTile = getTile(left.x, left.y);
      const rightTile = getTile(right.x, right.y);
      const leftSeverity = kind === "cleanup" ? 100 : 100 - (leftTile?.hp ?? 100);
      const rightSeverity = kind === "cleanup" ? 100 : 100 - (rightTile?.hp ?? 100);
      return rightSeverity - leftSeverity || left.disasterTurn - right.disasterTurn || left.y - right.y || left.x - right.x;
    });
}

function upsertDisasterRecoveryCandidates(results, { disasterKey = null, disasterName = "災害", chainId = null } = {}) {
  if (!Array.isArray(results) || !results.length) return;
  const backlog = new Map(reconcileDisasterRecoveryBacklog().map((candidate) => [tileKey(candidate.x, candidate.y), candidate]));
  results.forEach((result) => {
    if (!result || result.afterHp >= 100) return;
    const tile = getTile(result.x, result.y);
    const kind = disasterRecoveryKindForTile(tile);
    if (!kind) return;
    const key = tileKey(result.x, result.y);
    backlog.set(key, {
      id: `${chainId ?? `${disasterKey ?? "disaster"}-${state.turn}`}-${result.x}-${result.y}`,
      kind,
      x: result.x,
      y: result.y,
      building: result.building,
      disasterKey,
      disasterName,
      disasterTurn: state.turn,
      damage: Math.max(result.damage ?? 0, backlog.get(key)?.damage ?? 0),
    });
  });
  state.disasterRecoveryBacklog = [...backlog.values()];
}

function clearDisasterRecoveryCandidate(tile) {
  if (!tile) return;
  state.disasterRecoveryBacklog = reconcileDisasterRecoveryBacklog()
    .filter((candidate) => candidate.x !== tile.x || candidate.y !== tile.y);
}

function seasonMissionMetricValue(metric) {
  const metrics = metricSnapshot();
  return clamp(Math.round(Number(metrics[metric]) || 0), 0, RULES.seasonMissions.maximum);
}

function seasonMissionValue(mission) {
  return mission.kind === "action"
    ? clamp(Math.round(Number(mission.progress) || 0), 0, mission.target)
    : seasonMissionMetricValue(mission.metric);
}

function seasonMissionProgressRatio(mission, current = seasonMissionValue(mission)) {
  if (mission.completed) return 1;
  const baseline = mission.kind === "action"
    ? 0
    : clamp(Math.round(Number(mission.baseline) || 0), 0, RULES.seasonMissions.maximum);
  const target = Math.max(baseline, Math.round(Number(mission.target) || baseline));
  if (target <= baseline) return current >= target ? 1 : 0;
  return clamp((current - baseline) / (target - baseline), 0, 1);
}

function seasonMissionReward(mission) {
  return Math.max(0, Math.round(Number(mission?.rewardMoney)
    || RULES.seasonMissions.actionRewards?.[mission?.action]
    || RULES.seasonMissions.rewardMoney));
}

function seasonMissionCandidateSummary(mission) {
  if (!["disasterRepair", "disasterCleanup"].includes(mission?.action)) return "";
  const activeCandidates = disasterRecoveryCandidates(mission.action)
    .filter((candidate) => mission.candidateSites.some((site) => site.x === candidate.x && site.y === candidate.y));
  const candidates = activeCandidates.length ? activeCandidates : mission.candidateSites;
  if (!candidates.length) return "候選地點已處理";
  const first = candidates[0];
  const tile = getTile(first.x, first.y);
  const coordinate = formatTileCoordinate(first.x, first.y);
  const stateLabel = mission.action === "disasterCleanup"
    ? hasRuin(tile) ? "倒塌廢墟" : "已清理"
    : tile?.hp >= 100 ? "已修復" : `耐久 ${tile?.hp ?? "—"}`;
  return `${coordinate}｜${stateLabel}${candidates.length > 1 ? `｜另有 ${candidates.length - 1} 處` : ""}`;
}

function seasonMissionActionAvailability() {
  const tiles = state.grid.flat();
  return {
    build: tiles.some((tile) => tile.building === Building.NONE
      && tile.terrain !== Terrain.RIVER
      && tile.coastRole !== "sea"),
    survey: tiles.some((tile) => !tile.surveyed),
    disasterRepair: disasterRecoveryCandidates("disasterRepair").length > 0,
    disasterCleanup: disasterRecoveryCandidates("disasterCleanup").length > 0,
  };
}

function recordSeasonMissionAction(action, tile = null, amount = 1) {
  if (state.seasonMissions.turn !== state.turn || state.seasonMissions.status !== "active") return false;
  let changed = false;
  state.seasonMissions.items.forEach((mission) => {
    const matchesLegacyRepair = mission.action === "repair" && action === "disasterRepair";
    if (mission.kind !== "action" || (!matchesLegacyRepair && mission.action !== action) || mission.completed || mission.expired) return;
    if (["disasterRepair", "disasterCleanup"].includes(mission.action)) {
      if (!tile || !mission.candidateSites.some((site) => site.x === tile.x && site.y === tile.y)) return;
    }
    mission.progress = clamp(
      (Number(mission.progress) || 0) + Math.max(0, Math.round(Number(amount) || 0)),
      0,
      mission.target,
    );
    changed = true;
  });
  return changed;
}

function generateSeasonMissions({ notify = true } = {}) {
  if (state.seasonMissions.turn === state.turn && state.seasonMissions.items.length === RULES.seasonMissions.count) return false;
  const metrics = metricSnapshot();
  const availability = seasonMissionActionAvailability();
  const keys = RULE_MATH.seasonMissionKeys(scenarioSeed, state.turn, metrics, availability);
  seasonMissionFocusIndices.clear();
  seasonMissionRewardPulseIds.clear();
  state.seasonMissions = {
    turn: state.turn,
    status: "active",
    items: keys.map((key) => {
      if (RULES.seasonMissions.actionTargets[key]) {
        const candidateSites = ["disasterRepair", "disasterCleanup"].includes(key)
          ? disasterRecoveryCandidates(key).map(({ x, y }) => ({ x, y }))
          : [];
        return {
          id: `${state.turn}-action-${key}`,
          kind: "action",
          metric: null,
          action: key,
          baseline: 0,
          target: RULES.seasonMissions.actionTargets[key],
          progress: 0,
          maintain: false,
          completed: false,
          rewarded: false,
          expired: false,
          rewardMoney: RULES.seasonMissions.actionRewards?.[key] ?? RULES.seasonMissions.rewardMoney,
          candidateSites,
        };
      }
      const metric = key;
      const baseline = clamp(Math.round(Number(metrics[metric]) || 0), 0, RULES.seasonMissions.maximum);
      const maintain = baseline >= RULES.seasonMissions.maximum;
      return {
        id: `${state.turn}-${metric}`,
        kind: "metric",
        metric,
        action: null,
        baseline,
        target: maintain
          ? RULES.seasonMissions.maximum
          : Math.min(RULES.seasonMissions.maximum, baseline + RULES.seasonMissions.metricIncrements[metric]),
        maintain,
        completed: false,
        rewarded: false,
        expired: false,
        rewardMoney: RULES.seasonMissions.rewardMoney,
      };
    }),
  };
  if (notify) showActionToast("本季短期任務已更新｜共 3 項");
  renderSeasonMissionPanel();
  saveGame();
  return true;
}

function evaluateSeasonMissions({ settlement = false, notify = true } = {}) {
  const missions = state.seasonMissions;
  if (missions.turn !== state.turn || !missions.items.length) return [];
  const completed = [];
  let changed = true;
  while (changed) {
    changed = false;
    missions.items.forEach((mission) => {
      if (mission.completed || mission.expired || (mission.maintain && !settlement)) return;
      if (seasonMissionValue(mission) < mission.target) return;
      mission.completed = true;
      if (!mission.rewarded) {
        mission.rewarded = true;
        const reward = seasonMissionReward(mission);
        state.money = clamp(state.money + reward, 0, RULES.seasonMissions.maximum);
        const label = seasonMissionLabels[mission.action ?? mission.metric];
        upsertExplorationEntry(`mission-${mission.id}`, {
          type: "mission",
          title: `完成短期任務｜${label}`,
          summary: mission.kind === "action"
            ? `${mission.progress}／${mission.target} 次`
            : `${seasonMissionValue(mission)}／${mission.target}`,
          detail: `金幣 +${reward}`,
          metricChanges: { money: reward },
          status: "resolved",
          locations: mission.candidateSites ?? [],
          relatedKey: mission.action ?? mission.metric,
        }, { persist: false });
        pulseSeasonMissionReward(mission.id);
      }
      completed.push(mission);
      changed = true;
    });
  }
  if (missions.items.every((mission) => mission.completed)) missions.status = "complete";
  if (completed.length && notify) {
    const labels = completed.map((mission) => seasonMissionLabels[mission.action ?? mission.metric]).join("、");
    const reward = completed.reduce((sum, mission) => sum + seasonMissionReward(mission), 0);
    showActionToast(`短期任務完成｜${labels}｜金幣 +${reward}`);
  }
  if (completed.length) saveGame();
  return completed;
}

function settleSeasonMissions() {
  evaluateSeasonMissions({ settlement: true });
  state.seasonMissions.items.forEach((mission) => {
    if (!mission.completed) mission.expired = true;
  });
  if (state.seasonMissions.items.length) state.seasonMissions.status = "settled";
  renderSeasonMissionPanel();
}

function taskProgressToastSuffix() {
  const active = state.seasonMissions.items.filter((mission) => !mission.completed && !mission.expired);
  if (!active.length) return "";
  const mission = active[0];
  return `｜${seasonMissionLabels[mission.action ?? mission.metric]} ${seasonMissionValue(mission)}／${mission.target}`;
}

function seasonMissionUiVisible() {
  return state.seasonMissions.turn === state.turn && state.seasonMissions.items.length > 0;
}

function runSeasonMissionAction(mission) {
  const action = mission?.action;
  if (action === "build") {
    ensureWorkspacePanel("development");
    const firstBuilding = ui.buildButtons.querySelector(".build-button:not(:disabled)");
    focusGuidanceControl(firstBuilding);
    return;
  }
  if (action === "survey") {
    ensureWorkspacePanel("works");
    setGeologyInfoDrawerOpen(false);
    setWorksTab("survey");
    const firstSurvey = ui.surveyButtons.querySelector(".survey-button:not(:disabled)");
    focusGuidanceControl(firstSurvey);
    return;
  }
  if (["repair", "disasterRepair", "disasterCleanup"].includes(action)) {
    const tool = action === "disasterCleanup" ? "cleanup" : "repair";
    activateToolGuidance(tool);
    const candidates = (mission.candidateSites ?? [])
      .map((site) => getTile(site.x, site.y))
      .filter((tile) => action === "disasterCleanup" ? hasRuin(tile) : tile.building !== Building.NONE && tile.hp > 0 && tile.hp < 100);
    if (candidates.length) {
      const index = seasonMissionFocusIndices.get(mission.id) ?? 0;
      const target = candidates[index % candidates.length];
      seasonMissionFocusIndices.set(mission.id, (index + 1) % candidates.length);
      focusMapTile(target.x, target.y);
    }
  }
}

function renderSeasonMissionPanel() {
  if (!ui.seasonMissionPanel || !ui.contextRpgIdle) return;
  const visible = seasonMissionUiVisible();
  const missions = state.seasonMissions;
  const completedCount = missions.items.filter((mission) => mission.completed).length;
  const unresolvedCount = missions.items.filter((mission) => !mission.completed && !mission.expired).length;
  ui.seasonMissionPanel.hidden = !visible;
  ui.contextRpgIdle.hidden = visible;
  ui.seasonMissionPanel.replaceChildren();
  if (!visible) return;
  const rows = missions.items.map((mission) => {
    const current = seasonMissionValue(mission);
    const statusKey = mission.completed ? "complete" : mission.expired ? "expired" : mission.maintain ? "settlement" : "active";
    const status = mission.completed ? "已完成" : mission.expired ? "未完成" : mission.maintain ? "季末判定" : "進行中";
    const candidateCount = mission.candidateSites?.length ?? 0;
    const candidateSummary = seasonMissionCandidateSummary(mission);
    const goal = mission.maintain
      ? `季末維持 ${mission.target}`
      : `${current}／${mission.target}${candidateCount ? `｜候選 ${candidateCount} 處` : ""}`;
    const key = mission.action ?? mission.metric;
    const progress = seasonMissionProgressRatio(mission, current).toFixed(3);
    const rewardPulse = seasonMissionRewardPulseIds.has(mission.id);
    const actionIconDetail = mission.action === "disasterCleanup"
      ? '<i class="cleanup-rubble-glyph"></i>'
      : "";
    const iconGlyph = mission.kind === "action"
      ? `<span class="season-mission-action-icon action-${mission.action}">${actionIconDetail}</span>`
      : `<span class="metric-icon simple-icon ${mission.metric}-icon"><i class="icon-glyph"></i></span>`;
    const iconClass = mission.kind === "action" ? `action-${mission.action}` : `metric-${mission.metric}`;
    const icon = `<span class="season-mission-icon mission-${mission.kind} ${iconClass}${rewardPulse ? " is-completing" : ""}" data-mission-icon="${escapeHtml(key)}" style="--mission-progress:${progress};--mission-ring-progress:${progress}" aria-hidden="true">${iconGlyph}</span>`;
    const interactive = mission.kind === "action" && !mission.completed && !mission.expired;
    const classes = `context-season-mission-row is-${mission.completed ? "complete" : mission.expired ? "expired" : "active"}${interactive ? " is-action" : ""}`;
    const reward = seasonMissionReward(mission);
    const label = `${seasonMissionLabels[key]}，目前 ${goal}${candidateSummary ? `，優先地點 ${candidateSummary}` : ""}，獎勵金幣 ${reward}，${status}${interactive ? "，前往執行" : ""}`;
    const rewardBadge = `<em class="season-mission-reward${rewardPulse ? " is-awarded" : ""}" aria-label="獎勵金幣 ${reward}"><span class="season-mission-coin" aria-hidden="true">$</span><b>+${reward}</b></em>`;
    const statusIcon = `<i class="season-mission-status status-${statusKey}" title="${status}" aria-hidden="true"></i>`;
    const content = `${icon}<strong>${escapeHtml(seasonMissionLabels[key])}${candidateSummary ? `<small>${escapeHtml(candidateSummary)}</small>` : ""}</strong><b>${goal}</b>${rewardBadge}${statusIcon}${interactive ? '<span class="context-season-mission-arrow" aria-hidden="true">›</span>' : ""}`;
    return interactive
      ? `<button type="button" class="${classes}" data-season-mission-action="${mission.action}" data-season-mission-id="${escapeHtml(mission.id)}" aria-label="${label}">${content}</button>`
      : `<div class="${classes}" aria-label="${label}">${content}</div>`;
  }).join("");
  const summary = missions.status === "settled"
    ? `${missions.items.length - completedCount} 項未完成，無懲罰`
    : unresolvedCount ? "期限：本季季末" : "本季任務已全部完成";
  const heading = missions.status === "settled"
    ? "本季任務｜已結束"
    : unresolvedCount
      ? `本季任務｜剩餘 ${unresolvedCount} 項`
      : "本季任務｜全部完成";
  ui.seasonMissionPanel.innerHTML = `<header><span><strong>${heading}</strong><small>${escapeHtml(summary)}</small></span><b>完成 ${completedCount}／${missions.items.length || RULES.seasonMissions.count}</b></header><div class="context-season-mission-list">${rows}</div>`;
}

function updateSeasonRiskStatus() {
  const season = currentSeason();
  const iconKey = seasonIconKey(season.label);
  let riskText = "無特別氣候事件";
  if (season.label === "春") riskText = "梅雨季：豪雨較常出現，低窪地留意洪水";
  if (season.label === "夏" || season.label === "秋") riskText = "颱風季：颱風發生機率增加";
  ui.seasonRiskStatus.className = `season-risk-status season-${iconKey}`;
  const pendingText = state.pendingDisaster
    ? `<br><b>既有警戒資料：${escapeHtml(disasterDisplayName(state.pendingDisaster.key, state.pendingDisaster.type, state.pendingDisaster.variantKey))}將依原定季節發生</b>`
    : "";
  const pressureText = !state.pendingDisaster && state.disasterQuietSeasons > 0
    ? `<br><b>${escapeHtml(disasterQuietSeasonStatus().label)}</b>`
    : "";
  const slopeText = state.turn >= RULES.disaster.chain.unlockTurn && state.slopeInstability > 0
    ? `<br><b>坡地不穩定度 ${state.slopeInstability}／100</b>`
    : "";
  ui.seasonRiskStatus.innerHTML = `<strong><span class="metric-icon simple-icon season-icon season-icon-${iconKey}" aria-hidden="true"><span class="icon-glyph"></span></span><span>季節風險｜${season.label}</span></strong>${riskText}<br><span>地震全年皆可能發生</span>${pressureText}${pendingText}${slopeText}`;
  updateMajorPressureUi();
}

function ensureMajorPressureActive() {
  if (state.turn < RULES.majorDisasterPressure.unlockTurn) {
    state.majorDisasterPressure = 0;
    return;
  }
  state.majorDisasterPressure = clamp(
    Math.max(RULES.majorDisasterPressure.activationValue, Number(state.majorDisasterPressure) || 0),
    RULES.majorDisasterPressure.activationValue,
    100,
  );
}

function updateMajorPressureUi() {
  const active = state.turn >= RULES.majorDisasterPressure.unlockTurn;
  ui.majorPressurePanel.hidden = !active;
  if (!active) return;
  ensureMajorPressureActive();
  const value = Math.round(state.majorDisasterPressure);
  const level = RULE_MATH.majorPressureLevel(value);
  ui.majorPressurePanel.dataset.level = level.key;
  ui.majorPressureLabel.textContent = level.label;
  ui.majorPressureValue.textContent = `${value}／100`;
  ui.majorPressureBar.style.width = `${value}%`;
  ui.majorPressureBar.parentElement.setAttribute("aria-valuenow", `${value}`);
  ui.majorPressureBar.parentElement.setAttribute("aria-valuetext", `${level.label}，${value}／100`);
}

function disasterQuietSeasonStatus() {
  const quietSeasons = clamp(state.disasterQuietSeasons, 0, RULES.disaster.quietSeasonGuaranteeAfter);
  if (quietSeasons >= RULES.disaster.quietSeasonGuaranteeAfter) return { label: "風險壓力｜下季需高度警戒", detail: "城市已連續多季平穩，累積風險需要提高警戒。" };
  if (quietSeasons === 2) return { label: "風險壓力｜顯著", detail: "地質與氣候風險持續累積，後續季節需加強準備。" };
  if (quietSeasons === 1) return { label: "風險壓力｜升高", detail: "本季雖未形成災害，但風險壓力正在升高。" };
  return { label: "風險壓力｜平穩", detail: "本季風險壓力維持平穩。" };
}

function seasonIconKey(label) {
  if (label === "春") return "spring";
  if (label === "夏") return "summer";
  if (label === "秋") return "autumn";
  return "winter";
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function waitForDialogClose() {
  if (!ui.dialog.open) return Promise.resolve();
  return new Promise((resolve) => ui.dialog.addEventListener("close", resolve, { once: true }));
}

function clearSeasonTransition() {
  ui.seasonTransition.className = "season-transition";
  ui.seasonTransition.setAttribute("aria-hidden", "true");
}

function cancelTurnSequence() {
  turnSequenceId += 1;
  if (storyResultTimer !== null) window.clearTimeout(storyResultTimer);
  storyResultTimer = null;
  disasterPresentationBusy = false;
  cancelDisasterOccurrenceAnimation();
  cancelDisasterDamageAnimation();
  cancelDisasterReportReveal();
  clearDisasterReport();
  cancelConstructionCompletionAnimation();
  cancelRepairCompletionAnimation();
  cancelCleanupCompletionAnimation();
  cancelDisasterHistoryHighlight();
  hideActionToast();
  turnAdvancing = false;
  autoSaveEnabled = true;
  ui.nextTurn.disabled = false;
  clearSeasonTransition();
  if (activeStory) {
    const resolve = storyResolve;
    activeStory = null;
    storyResolve = null;
    ui.storyOverlay.classList.remove("show");
    ui.storyOverlay.setAttribute("aria-hidden", "true");
    resolve?.(false);
  }
}

async function playSeasonTransition(season, sequenceId) {
  const iconKey = seasonIconKey(season.label);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  ui.seasonTransition.className = `season-transition season-transition-${iconKey}`;
  ui.seasonTransitionIcon.className = `metric-icon simple-icon season-icon season-icon-${iconKey}`;
  ui.seasonTransitionTitle.textContent = `第 ${currentYear()} 年｜${season.label}`;
  ui.seasonTransitionClimate.textContent = `${season.climate}：${season.effects}`;
  ui.seasonTransition.setAttribute("aria-hidden", "false");

  await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
  if (sequenceId !== turnSequenceId) return false;
  ui.seasonTransition.classList.add("show");

  await wait(TEST_MODE ? 10 : reducedMotion ? 150 : 760);
  if (sequenceId !== turnSequenceId) return false;
  ui.seasonTransition.classList.add("leaving");

  await wait(TEST_MODE ? 10 : reducedMotion ? 50 : 240);
  if (sequenceId !== turnSequenceId) return false;
  clearSeasonTransition();
  return true;
}

function eventClass(category) {
  if (category === "城市發展") return "event-urban";
  if (category === "環境事件") return "event-environment";
  if (category === "防災事件") return "event-disaster";
  if (category === "政策事件") return "event-policy";
  if (category === "經濟事件") return "event-economic";
  return "";
}

function advisorPortraitSrc(role, mood) {
  if (role === "weather") return buildingCardImageSrcFromPath("assets/runtime/portraits/story/weather-bureau-alert.png");
  if (role === "construction") return buildingCardImageSrcFromPath(`assets/runtime/portraits/story/construction-advisers-${mood}.png`);
  if (role === "geology") return buildingCardImageSrcFromPath(`assets/runtime/portraits/story/geology-advisers-${mood}.png`);
  return buildingCardImageSrcFromPath(`assets/runtime/portraits/story/citizen-representative-${mood}.png`);
}

function setAdvisorPortrait(image, role, mood) {
  image.parentElement.classList.remove("weather-portrait-missing");
  image.onerror = role === "weather" ? () => image.parentElement.classList.add("weather-portrait-missing") : null;
  image.src = advisorPortraitSrc(role, mood);
}

function eventAdvisor(event, negative) {
  if (["城市發展", "經濟事件"].includes(event.category)) {
    return { role: "construction", label: "建設顧問", unit: "", mood: negative ? "cautious" : "energetic" };
  }
  if (["環境事件", "防災事件"].includes(event.category)) {
    return { role: "geology", label: "地質顧問", unit: "", mood: negative ? "alert" : "reassured" };
  }
  return { role: "citizen", label: "市民代表", unit: "", mood: negative ? "disappointed" : "hopeful" };
}

const eventAdvisorResponses = {
  "建商投資": "住宅成本下降，正適合補足生活圈，但仍要先確認選址風險。",
  "商業熱潮": "商業動能正在上升，周邊住宅與交通承載也要同步評估。",
  "產業升級": "財政會成長得更快，但生態代價不能留到下一任才處理。",
  "觀光熱季": "這是活化城市的機會，觀光區與生態品質要一起維持。",
  "人口遷入": "新居民帶來活力，也代表住宅與城市服務要跟上。",
  "人口外流": "人口正在離開，我們得找出是工作、居住還是安全出了問題。",
  "居住壓力": "人口成長若沒有住宅支撐，繁榮很快就會變成生活負擔。",
  "生態復育成功": "生態正在恢復，這會是城市面對氣候衝擊的重要底氣。",
  "空氣污染": "污染已影響生活感受，不能只看財政數字而忽略居民呼吸。",
  "熱浪": "高溫會直接壓低生活品質，綠地能讓衝擊比較可控。",
  "河川污染": "河川問題會沿著城市擴散，應優先保護水系周邊地塊。",
  "外來種入侵": "生態保護區需要時間恢復，本季不宜高估它的生態效益。",
  "環境抗議": "居民正在提醒市府，經濟成長不能以生態惡化作為交換。",
  "綠色城市好評": "生態投入已被市民感受到，這份信任值得繼續累積。",
  "防災演練": "演練能把紙上的計畫變成真正的應變能力。",
  "防災教育推廣": "居民理解風險後，城市面對災害就不只依賴工程設施。",
  "中央補助": "免費設施很珍貴，請把它放在能保護最多開發區的位置。",
  "監測資料分析": "周遭災害與豪雨觀測紀錄已整理完成，這些資料能協助市府改善區域治理。",
  "安全城市肯定": "防災投入已轉化成市民的安全感，這是很重要的成果。",
  "永續城市補助": "生態治理獲得支持，資源應繼續投入長期生活品質。",
  "防災評鑑": "安全成果受到肯定，但評鑑通過不代表風險已經消失。",
  "都市更新": "重建是修正舊問題的機會，新的選址仍要尊重土地條件。",
  "地價上漲": "資產增值不等於生活改善，居民正承受更高的居住壓力。",
  "景氣繁榮": "收入成長提供更多選擇，現在適合建立中長期城市能力。",
  "經濟衰退": "財政空間正在縮小，接下來每一筆建設都要更精準。",
  "通貨膨脹": "成本全面上升，先處理必要設施，避免同時開太多工程。",
  "原物料降價": "建設成本下降，可以把握機會補上城市最欠缺的功能。",
  "永續就業信心": "工作與生態能同時改善，市民才會相信成長可以長久。",
};

function eventAdvisorResponse(event, advisor) {
  return eventAdvisorResponses[event.name]
    ?? `${advisor.label}建議市府先確認本季影響，再調整建設順序。`;
}

function eventAffectedBuildingRows(event) {
  const metricLabels = { fiscal: "財政", population: "人口", safety: "安全", environment: "生態", satisfaction: "滿意" };
  return Object.entries(event?.modifiers?.buildingMetricBonus ?? {}).map(([building, effects]) => {
    const values = Object.entries(effects)
      .filter(([, value]) => Number(value) !== 0)
      .map(([metric, value]) => ({
        metric,
        label: metricLabels[metric] ?? metric,
        value: Number(value),
      }));
    return { building, values };
  }).filter((row) => row.values.length);
}

function eventAffectedBuildingsCompactHtml(event) {
  const rows = eventAffectedBuildingRows(event);
  if (!rows.length) return "";
  const metricLabels = { fiscal: "財政", population: "人口", safety: "安全", environment: "生態", satisfaction: "滿意" };
  const items = rows.map(({ building, values }) => {
    const effects = values.map(({ metric, value }) => (
      `<em class="${value > 0 ? "positive" : "negative"}"><i class="metric-icon simple-icon ${metric}-icon" aria-hidden="true"><i class="icon-glyph"></i></i>${escapeHtml(metricLabels[metric] ?? metric)} ${value > 0 ? "+" : ""}${value}</em>`
    )).join("");
    const label = buildingMeta[building]?.label ?? building;
    return `<button class="event-status-building" type="button" data-building="${escapeHtml(building)}" title="在地圖定位${escapeHtml(label)}"><img src="${escapeHtml(buildingCardImageSrc(building))}" alt="" aria-hidden="true"><span><b>${escapeHtml(label)}</b>${effects}</span></button>`;
  }).join("");
  return `<div class="event-status-buildings" aria-label="受影響建築"><span>受影響建築</span><div>${items}</div></div>`;
}

function focusNextEventBuilding(building) {
  const candidates = state.grid.flat().filter((tile) => tile.building === building && tile.hp > 0);
  if (!candidates.length) {
    showActionToast(`目前沒有${buildingMeta[building]?.label ?? "此類建築"}`);
    return;
  }
  const nextIndex = (eventBuildingFocusIndices.get(building) ?? 0) % candidates.length;
  eventBuildingFocusIndices.set(building, nextIndex + 1);
  const tile = candidates[nextIndex];
  focusMapTile(tile.x, tile.y);
  showActionToast(`${buildingMeta[building].label}｜座標${formatTileCoordinate(tile.x, tile.y)}`, building);
}

function renderEventAffectedBuildings(event) {
  const rows = eventAffectedBuildingRows(event);
  ui.eventAffectedBuildings.replaceChildren();
  ui.eventAffectedBuildings.hidden = rows.length === 0;
  if (!rows.length) return;

  const heading = document.createElement("strong");
  heading.className = "event-affected-heading";
  heading.textContent = "受影響建築";
  ui.eventAffectedBuildings.appendChild(heading);

  const list = document.createElement("div");
  list.className = "event-building-chip-list";
  rows.forEach(({ building, values }) => {
    const item = document.createElement("div");
    item.className = "event-building-chip";
    item.dataset.building = building;

    const image = document.createElement("img");
    image.src = buildingCardImageSrc(building);
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    setupBuildingCardImageFallback(image, building);

    const copy = document.createElement("span");
    const name = document.createElement("b");
    name.textContent = buildingMeta[building]?.label ?? building;
    const effects = document.createElement("span");
    effects.className = "event-building-chip-effects";
    values.forEach(({ metric, label, value }) => {
      const effect = document.createElement("em");
      effect.className = value > 0 ? "positive" : "negative";
      effect.innerHTML = `<i class="metric-icon simple-icon ${metric}-icon" aria-hidden="true"><i class="icon-glyph"></i></i>${escapeHtml(label)} ${value > 0 ? "+" : ""}${value}`;
      effects.appendChild(effect);
    });
    copy.append(name, effects);
    item.append(image, copy);
    list.appendChild(item);
  });
  ui.eventAffectedBuildings.appendChild(list);
}

function showEventCard(event) {
  if (eventHideTimer !== null) window.clearTimeout(eventHideTimer);
  eventHideTimer = null;
  const negative = isNegativeEvent(event, state.eventMetricDelta);
  const advisor = eventAdvisor(event, negative);
  const responseRule = interactiveEventRule(event);
  ui.eventCard.className = `event-card municipal-briefing-card ${eventClass(event.category)}${responseRule ? " municipal-response-card" : ""}${negative ? " negative-event" : ""}`;
  setAdvisorPortrait(ui.eventAdvisorImage, advisor.role, advisor.mood);
  ui.eventAdvisorRole.textContent = advisor.label;
  ui.eventAdvisorUnit.textContent = advisor.unit;
  ui.eventAdvisorUnit.hidden = !advisor.unit;
  ui.eventAdvisorQuote.textContent = `「${eventAdvisorResponse(event, advisor)}」`;
  ui.eventKicker.textContent = "市政速報";
  ui.eventTitle.textContent = `${event.category}｜${event.name}`;
  ui.eventText.textContent = event.text;
  const triggerDescription = RULES.events.triggerDescriptions?.[event.name] ?? "";
  ui.eventTriggerCondition.textContent = triggerDescription ? `觸發條件｜${triggerDescription}` : "";
  ui.eventTriggerCondition.hidden = !triggerDescription;
  const appliedResult = state.seasonFlow.eventAppliedResult?.eventName === event.name
    ? state.seasonFlow.eventAppliedResult
    : null;
  ui.eventAppliedResult.textContent = appliedResult?.text ?? "";
  ui.eventAppliedResult.dataset.tone = appliedResult?.tone ?? "";
  ui.eventAppliedResult.hidden = !appliedResult;
  renderEventAffectedBuildings(event);
  responseCardMode = "event";
  responseChoiceDraft = null;
  const previews = responseRule ? eventResponsePreviews(event) : null;
  renderResponseChoices(responseRule ? [
    { key: "free", label: "維持原應對", cost: "金幣 -0", preview: previews.free },
    { key: "active", label: responseRule.activeLabel, cost: responsePaymentPreview(responseRule), preview: previews.active },
  ] : []);
  ui.eventConfirm.textContent = responseRule ? "選擇方案" : "確認事件";
  ui.eventConfirm.disabled = Boolean(responseRule);
  ui.eventOverlay.classList.remove("leaving");
  ui.eventOverlay.classList.add("show");
  ui.eventOverlay.setAttribute("aria-hidden", "false");
}

function renderResponseChoices(options = []) {
  ui.eventResponseChoices.replaceChildren();
  ui.eventResponseChoices.hidden = options.length === 0;
  options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `response-choice${option.preview ? " has-impact-preview" : ""}${responseChoiceDraft === option.key ? " selected" : ""}`;
    button.dataset.responseChoice = option.key;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", `${responseChoiceDraft === option.key}`);
    const preview = option.preview;
    const previewNote = preview
      ? preview.note ?? preview.comparison ?? preview.condition ?? "依常態應變投入估算，作為方案比較基準。"
      : "";
    const previewRows = preview?.rows ?? (preview ? [
      { label: "總耐久損失", value: preview.durabilityBand },
      { label: "人口損失", value: preview.populationBand },
      { label: "滿意度損失", value: preview.satisfactionBand },
      { label: "倒塌風險", value: preview.collapseLabel },
    ] : []);
    const previewHtml = preview ? `
      <div class="response-impact-preview">
        <div class="response-impact-heading"><span>${escapeHtml(preview.headingLabel ?? "預估衝擊")}</span><b class="impact-${escapeHtml(preview.level)}">${escapeHtml(preview.levelLabel)}</b></div>
        <dl>
          ${previewRows.map((row) => `<div><dt>${escapeHtml(row.label)}</dt><dd class="${escapeHtml(row.tone ?? "")}">${escapeHtml(row.value)}</dd></div>`).join("")}
        </dl>
        <p class="response-impact-note ${preview.condition || preview.kind === "event" ? "is-condition" : ""}">${escapeHtml(previewNote)}</p>
      </div>` : "";
    button.innerHTML = preview
      ? `<span class="response-choice-heading"><strong>${escapeHtml(option.label)}</strong>${option.cost ? `<small>${escapeHtml(option.cost)}</small>` : ""}</span>${previewHtml}`
      : `<strong>${escapeHtml(option.label)}</strong>${option.summary ? `<span>${escapeHtml(option.summary)}</span>` : ""}${option.cost ? `<small>${escapeHtml(option.cost)}</small>` : ""}`;
    if (preview) {
      button.setAttribute("aria-label", [
        option.label,
        `${preview.headingLabel ?? "預估衝擊"}${preview.levelLabel}`,
        ...previewRows.map((row) => `${row.label}${row.value}`),
        preview.comparison,
        preview.condition,
        preview.note,
        option.cost,
      ].filter(Boolean).join("；"));
    }
    ui.eventResponseChoices.appendChild(button);
  });
}

function currentLockedDisaster() {
  return state.seasonFlow.lockedDisasters[state.seasonFlow.responseIndex] ?? null;
}

function currentDisasterResponse() {
  return state.seasonFlow.disasterResponses[state.seasonFlow.responseIndex] ?? null;
}

function disasterResponseRule(locked = currentLockedDisaster()) {
  return locked?.responseKey ? RULE_MATH.disasterResponseRule(locked.responseKey, locked.variantKey) : null;
}

function disasterOccursBeforeResponse(locked) {
  if (!locked || locked.status !== "locked" || locked.chainRole === "secondary") return false;
  return locked.key === "earthquake" || locked.key === "rockfall" || locked.responseKey === "landslideLate";
}

async function playCurrentDisasterOccurrence() {
  const index = state.seasonFlow.responseIndex;
  const locked = currentLockedDisaster();
  if (!locked || locked.status !== "locked" || state.seasonFlow.occurrencePlayed[index]) return true;
  state.seasonFlow.presentationStage = "occurrence";
  updateSeasonFlowUi();
  saveGame();
  const completed = await playDisasterOccurrenceAnimation(locked);
  if (!completed) return false;
  state.seasonFlow.occurrencePlayed[index] = true;
  disasterOccurrenceDialogue(locked);
  saveGame();
  return true;
}

async function beginDisasterPresentation() {
  if (gameEnded || state.seasonFlow.phase !== "response" || disasterPresentationBusy) return;
  if (state.seasonFlow.responseConfirmed[state.seasonFlow.responseIndex]) {
    await advanceDisasterPresentationAfterResponse();
    return;
  }
  disasterPresentationBusy = true;
  updateSeasonFlowUi();
  try {
    const locked = currentLockedDisaster();
    if (disasterOccursBeforeResponse(locked) && !state.seasonFlow.occurrencePlayed[state.seasonFlow.responseIndex]) {
      const completed = await playCurrentDisasterOccurrence();
      if (!completed || gameEnded || state.seasonFlow.phase !== "response") return;
    }
    state.seasonFlow.presentationStage = locked?.status === "locked" && !disasterOccursBeforeResponse(locked)
      ? "alert"
      : "response";
    if (!disasterOccursBeforeResponse(locked)) disasterAlertDialogue(locked);
    if (contextDialogueQueue.length) {
      contextDialogueCompletion = "response-card";
      renderContextDialogue();
    } else {
      // The response card is actionable as soon as it becomes visible.
      // Release the presentation lock first so an immediate click is not discarded.
      disasterPresentationBusy = false;
      showDisasterResponseCard();
    }
    saveGame();
  } finally {
    disasterPresentationBusy = false;
    updateSeasonFlowUi();
  }
}

async function advanceDisasterPresentationAfterResponse() {
  if (disasterPresentationBusy || state.seasonFlow.phase !== "response") return;
  disasterPresentationBusy = true;
  ui.eventConfirm.disabled = true;
  try {
    const locked = currentLockedDisaster();
    hideEventCard();
    if (locked?.status === "locked" && !state.seasonFlow.occurrencePlayed[state.seasonFlow.responseIndex]) {
      await wait(motionReduced() ? 25 : 190);
      const completed = await playCurrentDisasterOccurrence();
      if (!completed || gameEnded || state.seasonFlow.phase !== "response") return;
    }
    const nextIndex = state.seasonFlow.lockedDisasters.findIndex(
      (item, index) => index > state.seasonFlow.responseIndex && item?.status === "locked",
    );
    if (nextIndex >= 0) {
      state.seasonFlow.responseIndex = nextIndex;
      state.seasonFlow.presentationStage = null;
      saveGame();
      disasterPresentationBusy = false;
      await beginDisasterPresentation();
      return;
    }
    state.seasonFlow.presentationStage = "damage";
    saveGame();
  } finally {
    disasterPresentationBusy = false;
    updateSeasonFlowUi();
  }
  await settleSeason();
}

function disasterVariantData(disasterKey, variantKey = null) {
  return RULE_MATH.disasterVariant(disasterKey, variantKey);
}

function disasterDisplayName(disasterKey, fallbackType, variantKey = null) {
  return disasterVariantData(disasterKey, variantKey)?.label ?? fallbackType;
}

function disasterVariantDescription(disasterKey, variantKey = null) {
  const descriptions = {
    deep: "震源較深，波及範圍較廣，但地表破壞相對較低。",
    shallow: "震源較淺，影響較集中，但地表震動與損失較高。",
    light: "風雨強度較低，主要影響局部區域。",
    moderate: "風雨強度與影響範圍均明顯提高。",
    severe: "風雨強烈，可能波及更廣區域並造成較高損失。",
  };
  return descriptions[disasterVariantData(disasterKey, variantKey)?.key] ?? "";
}

function disasterScaleRangeLabel(scaleOrKey) {
  const key = typeof scaleOrKey === "string" ? scaleOrKey : scaleOrKey?.key;
  return { small: "局部範圍", medium: "中型範圍", large: "大型範圍" }[key] ?? "災害範圍";
}

function showDisasterResponseCard() {
  const locked = currentLockedDisaster();
  responseCardMode = "disaster";
  responseChoiceDraft = null;
  ui.eventCard.className = "event-card disaster-response-card event-disaster negative-event";
  ui.eventTriggerCondition.textContent = "";
  ui.eventTriggerCondition.hidden = true;
  ui.eventAppliedResult.textContent = "";
  ui.eventAppliedResult.dataset.tone = "";
  ui.eventAppliedResult.hidden = true;
  const responseRole = disasterResponseRole(locked?.key);
  setAdvisorPortrait(ui.eventAdvisorImage, responseRole, "alert");
  ui.eventAdvisorRole.textContent = responseRole === "weather"
    ? "預報員"
    : responseRole === "geology"
      ? "防災工程師"
      : responseRole === "construction"
        ? "都市規劃師"
        : "市民代表";
  ui.eventAdvisorUnit.textContent = "";
  ui.eventAdvisorUnit.hidden = true;
  const sudden = disasterOccursBeforeResponse(locked);
  ui.eventKicker.textContent = sudden ? "災後應變" : "災害應變";
  ui.eventAffectedBuildings.hidden = true;
  if (!locked || locked.status === "none") {
    const pressure = disasterQuietSeasonStatus();
    ui.eventTitle.textContent = "本季無災害";
    ui.eventText.textContent = `本季未形成需要啟動緊急應變的自然災害。${pressure.label}；${pressure.detail}`;
    ui.eventAdvisorQuote.textContent = "「平穩季節也適合檢查設施範圍與建築耐久。」";
    renderResponseChoices([]);
    ui.eventConfirm.textContent = "進行季末結算";
    ui.eventConfirm.disabled = false;
  } else if (["warning", "pending"].includes(locked.status)) {
    const displayName = disasterDisplayName(locked.key, locked.type, locked.variantKey);
    ui.eventTitle.textContent = `既有災害警戒｜${displayName}`;
    ui.eventText.textContent = `${disasterVariantDescription(locked.key, locked.variantKey)}此為舊版存檔已排定的災害，將依原定季節發生一次；新版監測站不再排定或延後災害。`;
    ui.eventAdvisorQuote.textContent = "「請依目前城市狀況完成必要整備。」";
    renderResponseChoices([]);
    ui.eventConfirm.textContent = "進行季末結算";
    ui.eventConfirm.disabled = false;
  } else {
    const rule = disasterResponseRule(locked);
    const previews = disasterResponsePreviews(locked);
    const displayName = disasterDisplayName(locked.key, locked.type, locked.variantKey);
    ui.eventTitle.textContent = locked.chainRole === "secondary"
      ? `${locked.key === "flood" ? "水位警報升級" : "坡地警報升級"}｜${displayName}`
      : `${rule?.timing ?? "災害應變"}｜${displayName}`;
    ui.eventText.textContent = sudden
      ? `本次規模：${locked.scaleLabel ?? locked.riskLevel}。${disasterVariantDescription(locked.key, locked.variantKey)}災害已發生，可能波及${locked.impactSummary}；實際災情將於應變後通報。`
      : `本次規模：${locked.scaleLabel ?? locked.riskLevel}。${disasterVariantDescription(locked.key, locked.variantKey)}可能波及${locked.impactSummary}；實際災情將於季末通報。`;
    ui.eventAdvisorQuote.textContent = sudden
      ? locked.key === "earthquake"
        ? "「震動已經停止，現在必須優先投入搜救與臨時安置。」"
        : locked.key === "rockfall"
          ? "「落石已停止，立即封鎖坡面下方並確認傷患。」"
          : "「坡地災害已發生，立即封鎖受影響區並展開搜救。」"
      : "「警戒區域已確認，現在的部署能降低人員與建築損失，但無法改變災害路徑。」";
    renderResponseChoices([
      {
        key: "free",
        label: locked.key === "rain" ? "持續監看" : "維持常態應變",
        cost: "金幣 -0",
        preview: previews.free,
      },
      {
        key: "active",
        label: rule.activeLabel,
        cost: responsePaymentPreview(rule),
        preview: previews.active,
      },
    ]);
    ui.eventConfirm.textContent = "選擇應變方案";
    ui.eventConfirm.disabled = true;
  }
  ui.eventOverlay.classList.remove("leaving");
  ui.eventOverlay.classList.add("show");
  ui.eventOverlay.setAttribute("aria-hidden", "false");
}

function disasterResponseMultipliers(locked, choice = "free") {
  const selected = choice === "active" ? disasterResponseRule(locked)?.multipliers : null;
  const rainDeployment = locked?.chainRole === "secondary"
    && state.seasonFlow.lockedDisasters[0]?.key === "rain"
    && state.seasonFlow.disasterResponses[0]?.key === "active"
    ? disasterResponseRule(state.seasonFlow.lockedDisasters[0])?.multipliers
    : null;
  return {
    building: (rainDeployment?.building ?? 1)
      * (selected?.building ?? 1)
      * (locked?.eventDamageMultiplier ?? 1),
    population: (rainDeployment?.population ?? 1)
      * (selected?.population ?? 1),
    satisfaction: (rainDeployment?.satisfaction ?? 1)
      * (selected?.satisfaction ?? 1),
  };
}

function disasterLossBand(value, step) {
  const rounded = Math.max(0, Math.round(Number(value) || 0));
  if (!rounded) return "0";
  const lower = Math.floor((rounded - 1) / step) * step + 1;
  return `${lower}～${lower + step - 1}`;
}

function disasterImpactLevel(totalDamage, affectedCount, populationLoss, satisfactionLoss, collapsedCount) {
  const averageDamage = affectedCount ? totalDamage / affectedCount : 0;
  if (collapsedCount > 0) return { level: "major", levelLabel: "重大" };
  if (averageDamage >= 45 || populationLoss >= 12 || satisfactionLoss >= 8) {
    return { level: "severe", levelLabel: "嚴重" };
  }
  if (averageDamage >= 20 || populationLoss >= 6 || satisfactionLoss >= 4) {
    return { level: "moderate", levelLabel: "中度" };
  }
  return { level: "minor", levelLabel: "輕微" };
}

function projectedLocalizedPopulationLoss(results, scale) {
  const affected = results.filter((result) => RULES.population.localizedBuildings.includes(result.building));
  if (!affected.length) return 0;
  const populations = affected.map((result) => result.populationBefore);
  const weights = affected.map((result) => result.damage * result.populationLossMultiplier);
  const requested = Math.round(clamp(
    weights.reduce((sum, value) => sum + value, 0) * scale.populationLossRate,
    2,
    32,
  ));
  const allocation = RULE_MATH.allocatePopulationUnits(requested, weights, populations);
  let loss = allocation.reduce((sum, value) => sum + value, 0);
  allocation.forEach((value, index) => { populations[index] = Math.max(0, populations[index] - value); });
  affected.forEach((result, index) => {
    if (result.building !== Building.RESIDENTIAL || populations[index] <= 0) return;
    populations[index] -= 1;
    loss += 1;
  });
  const collapsedIndexes = affected
    .map((result, index) => result.collapsed ? index : -1)
    .filter((index) => index >= 0 && populations[index] > 0);
  if (!collapsedIndexes.length) return loss;
  const collapsedTiles = new Set(collapsedIndexes.map((index) => tileKey(affected[index].x, affected[index].y)));
  const hasRelocationDestination = localizedPopulationTiles()
    .some((tile) => !collapsedTiles.has(tileKey(tile.x, tile.y)));
  if (!hasRelocationDestination) {
    loss += collapsedIndexes.reduce((sum, index) => sum + populations[index], 0);
  }
  return loss;
}

function projectDisasterResponseOutcome(locked, choice = "free") {
  if (!locked || locked.status !== "locked") return null;
  if (locked.key === "rain") {
    return {
      level: "minor",
      levelLabel: "無直接災損",
      durabilityLoss: 0,
      populationLoss: 0,
      satisfactionLoss: 0,
      collapsedCount: 0,
      durabilityBand: "0",
      populationBand: "0",
      satisfactionBand: "0",
      collapseLabel: "待後續災情確認",
      condition: choice === "active"
        ? "若後續另有災害，每處建築耐久損失可能少 0～20；人口與滿意度損失可能各少 0～6。"
        : "若後續另有災害，將於該場應變時另行估算。",
    };
  }
  const center = getTile(locked.x, locked.y) ?? developedTiles()[0];
  const scale = disasterScales.find((item) => item.key === locked.scaleKey) ?? disasterScales[1];
  if (!center || !scale) return null;
  const variant = disasterVariantData(locked.key, locked.variantKey);
  const baseMultipliers = disasterResponseMultipliers(locked, choice);
  const impactTiles = [
    ...disasterImpactTiles(locked.key, center, scale, locked.forcedByQuietSeasons, locked.variantKey),
    ...monitoringStationImpactTiles(locked.key, center, scale, locked.forcedByQuietSeasons, locked.variantKey),
  ];
  const results = impactTiles.map((tile) => {
    const distance = Math.max(Math.abs(center.x - tile.x), Math.abs(center.y - tile.y));
    const spreadMultiplier = RULE_MATH.disasterSpreadDamageMultiplier(locked.key, distance);
    return projectDisasterSiteDamage(locked.key, tile, scale, {
      building: baseMultipliers.building * spreadMultiplier * (variant?.damageMultiplier ?? 1),
      population: baseMultipliers.population * (variant?.populationLossMultiplier ?? 1),
      satisfaction: baseMultipliers.satisfaction * (variant?.satisfactionLossMultiplier ?? 1),
    });
  });
  const cityFunctionResults = results.filter((result) => [
    Building.RESIDENTIAL,
    Building.COMMERCIAL,
    Building.INDUSTRIAL,
    Building.TOURISM,
  ].includes(result.building));
  const totalDamage = results.reduce((sum, result) => sum + result.damage, 0);
  const collapsedCount = results.filter((result) => result.collapsed).length;
  const populationLoss = projectedLocalizedPopulationLoss(results, scale);
  const satisfactionDamage = cityFunctionResults.reduce(
    (sum, result) => sum + result.damage * result.satisfactionLossMultiplier,
    0,
  );
  const baseSatisfactionLoss = clamp((satisfactionDamage / 100) * scale.satisfactionLossRate, 0.02, 0.28);
  const buildingSatisfactionDelta = disasterBuildingTypeImpact(results).totals.satisfaction;
  const satisfactionBefore = state.satisfaction;
  let satisfactionAfter = clamp(satisfactionBefore - baseSatisfactionLoss, 0, 1);
  satisfactionAfter = clamp((Math.round(satisfactionAfter * 100) + buildingSatisfactionDelta) / 100, 0, 1);
  satisfactionAfter = clamp(
    satisfactionAfter - RULE_MATH.collapseSatisfactionPenalty(collapsedCount) / 100,
    0,
    1,
  );
  const satisfactionLoss = Math.round(Math.max(0, satisfactionBefore - satisfactionAfter) * 100);
  return {
    ...disasterImpactLevel(totalDamage, results.length, populationLoss, satisfactionLoss, collapsedCount),
    durabilityLoss: totalDamage,
    populationLoss,
    satisfactionLoss,
    collapsedCount,
    durabilityBand: disasterLossBand(totalDamage, 5),
    populationBand: disasterLossBand(populationLoss, 2),
    satisfactionBand: disasterLossBand(satisfactionLoss, 2),
    collapseLabel: collapsedCount > 0 ? `可能倒塌 ${collapsedCount} 棟` : "暫無倒塌風險",
  };
}

function disasterResponsePreviews(locked) {
  const free = projectDisasterResponseOutcome(locked, "free");
  const active = projectDisasterResponseOutcome(locked, "active");
  if (locked?.key !== "rain" && free && active) {
    const durabilitySaved = Math.max(0, free.durabilityLoss - active.durabilityLoss);
    const populationSaved = Math.max(0, free.populationLoss - active.populationLoss);
    const satisfactionSaved = Math.max(0, free.satisfactionLoss - active.satisfactionLoss);
    active.comparison = durabilitySaved || populationSaved || satisfactionSaved
      ? `較常態預計少：耐久 ${disasterLossBand(durabilitySaved, 5)}、人口 ${disasterLossBand(populationSaved, 2)}、滿意度 ${disasterLossBand(satisfactionSaved, 2)}`
      : "預估損失與常態方案相同";
  }
  return { free, active };
}

function commitDisasterResponse(choice) {
  const locked = currentLockedDisaster();
  if (!locked || locked.status !== "locked") return;
  if (currentDisasterResponse()) return;
  const rule = disasterResponseRule(locked);
  state.seasonFlow.disasterResponses[state.seasonFlow.responseIndex] = {
    key: choice,
    label: choice === "active" ? rule.activeLabel : locked.key === "rain" ? "持續監看" : "維持常態應變",
  };
  state.seasonFlow.responseConfirmed[state.seasonFlow.responseIndex] = true;
  state.seasonFlow.disasterPayments[state.seasonFlow.responseIndex] = choice === "active" ? commitResponsePayment(rule) : null;
  const response = state.seasonFlow.disasterResponses[state.seasonFlow.responseIndex];
  const payment = state.seasonFlow.disasterPayments[state.seasonFlow.responseIndex];
  upsertExplorationEntry(disasterExplorationSourceKey(state.seasonFlow.responseIndex), {
    type: "disaster",
    title: `${locked.variantLabel ?? locked.type}應變`,
    summary: `選擇「${response.label}」`,
    detail: explorationPaymentSummary(payment),
    status: "pending",
    locations: Number.isInteger(locked.x) && Number.isInteger(locked.y) ? [{ x: locked.x, y: locked.y }] : [],
    relatedKey: locked.key,
  }, { persist: false });
  updateHud();
  saveGame();
}

function hideEventCard() {
  if (!ui.eventOverlay.classList.contains("show")) return;
  ui.eventOverlay.classList.add("leaving");
  ui.eventOverlay.classList.remove("show");
  eventHideTimer = window.setTimeout(() => {
    ui.eventOverlay.classList.remove("leaving");
    ui.eventOverlay.setAttribute("aria-hidden", "true");
    eventHideTimer = null;
  }, motionReduced() ? 20 : 180);
}

function eventBadgeHtml(event, metricDelta = {}, compact = false) {
  if (!isNegativeEvent(event, metricDelta)) return "";
  const label = escapeHtml(badgeMeta.genericNegative.label);
  return `<img class="event-status-badge${compact ? " compact" : ""}" src="${badgeImageSrc("genericNegative")}" alt="${label}" title="${label}">`;
}

function isNegativeEvent(event, metricDelta = {}) {
  if (!event) return false;
  if (Object.values(metricDelta ?? {}).some((value) => Number(value) < 0)) return true;
  const modifiers = event.modifiers ?? {};
  if (Number(modifiers.costDelta) > 0) return true;
  if (Number(modifiers.incomeMultiplier) > 0 && Number(modifiers.incomeMultiplier) < 1) return true;
  if (Object.values(modifiers.buildingEnvironmentBonus ?? {}).some((value) => Number(value) < 0)) return true;
  if (Object.values(modifiers.buildingMetricBonus ?? {}).some((effects) => (
    Object.values(effects ?? {}).some((value) => Number(value) < 0)
  ))) return true;
  if (Object.values(modifiers.buildingEffectMultiplier ?? {}).some((value) => Number(value) < 1)) return true;
  if (event.name && /污染|熱浪|入侵|抗議|外流|壓力|衰退|膨脹|上漲/.test(event.name)) return true;
  return false;
}

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function drawSeasonEvent() {
  if (!state.eventCategoryDeck.length) {
    state.eventCategoryDeck = shuffle(["城市發展", "環境事件", "防災事件", "政策事件", "經濟事件"]);
  }
  const category = state.eventCategoryDeck.pop();
  const categoryEvents = seasonEvents.filter((event) => event.category === category && (!event.condition || event.condition()));
  const available = categoryEvents.filter((event) => !state.recentEventNames.includes(event.name));
  const pool = available.length ? available : categoryEvents;
  const event = pool[Math.floor(random() * pool.length)];
  state.recentEventNames = [event.name, ...state.recentEventNames].slice(0, 3);
  return event;
}

function startSeasonEvent(showAnimation = true) {
  if (state.seasonMissions.turn !== state.turn) {
    state.seasonMissions = createSeasonMissionsState();
  }
  resetEventModifiers();
  eventBuildingFocusIndices.clear();
  const event = drawSeasonEvent();
  state.currentEvent = event;
  const responseRule = interactiveEventRule(event);
  state.seasonFlow = createSeasonFlowState("event");
  if (!responseRule) {
    const eventMetricsBefore = metricSnapshot();
    applyEventModifiers(event.modifiers);
    state.eventMetricDelta = resolveMetricDelta(event.metricDelta);
    if (typeof event.immediate === "function") event.immediate();
    applyMetricDelta(state.eventMetricDelta);
    state.seasonFlow.eventAppliedResult = policyEventAppliedResult(event, eventMetricsBefore, metricSnapshot());
  }
  updateEventStatus();
  setupBuildButtons();
  updateHud();
  updateTileInfo(selectedTile);
  updateSeasonFlowUi();
  saveGame();
  if (showAnimation) showEventCard(event);
}

function gridToWorld(x, y) {
  return {
    x: (x - y) * (TILE_W / 2),
    y: (x + y) * (TILE_H / 2),
  };
}

function screenToGrid(px, py) {
  const worldX = (px - camera.offsetX) / camera.zoom;
  const worldY = (py - camera.offsetY) / camera.zoom;
  const dx = worldX;
  const dy = worldY;
  const x = Math.round((dy / (TILE_H / 2) + dx / (TILE_W / 2)) / 2);
  const y = Math.round((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

function getMapBounds() {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const world = gridToWorld(x, y);
      minX = Math.min(minX, world.x - TILE_W / 2);
      maxX = Math.max(maxX, world.x + TILE_W / 2);
      minY = Math.min(minY, world.y - TILE_H * 1.6);
      maxY = Math.max(maxY, world.y + TILE_H);
    }
  }

  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function mapSafeViewport() {
  const width = Math.max(1, canvas.width || Math.floor(canvas.getBoundingClientRect().width));
  const height = Math.max(1, canvas.height || Math.floor(canvas.getBoundingClientRect().height));
  const fallback = { left: 0, top: 0, right: width, bottom: height, width, height };
  if (!isDesktopWorkspace() || !ui.mapStage || !ui.desktopLeftSidebar || !ui.desktopRightSidebar || !ui.contextDialoguePanel) {
    return fallback;
  }
  const stageRect = ui.mapStage.getBoundingClientRect();
  const leftRect = ui.desktopLeftSidebar.getBoundingClientRect();
  const rightRect = ui.desktopRightSidebar.getBoundingClientRect();
  const dialogueRect = ui.contextDialoguePanel.getBoundingClientRect();
  const controlsRect = ui.zoomOut.closest(".map-controls")?.getBoundingClientRect();
  const gap = 12;
  const left = clamp(leftRect.right - stageRect.left + gap, 0, width);
  const right = clamp(rightRect.left - stageRect.left - gap, left, width);
  const top = clamp((controlsRect?.bottom ?? stageRect.top) - stageRect.top + 10, 0, height);
  const bottom = clamp(dialogueRect.top - stageRect.top - gap, top, height);
  if (right - left < 180 || bottom - top < 180) return fallback;
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function viewportCenter(viewport = mapSafeViewport()) {
  return {
    x: (viewport.left + viewport.right) / 2,
    y: (viewport.top + viewport.bottom) / 2,
  };
}

function getFitZoom(viewport = mapSafeViewport()) {
  const bounds = getMapBounds();
  const margin = 36;
  const zoomX = (viewport.width - margin * 2) / bounds.width;
  const zoomY = (viewport.height - margin * 2) / bounds.height;
  return clamp(Math.min(zoomX, zoomY), camera.minZoom, camera.maxZoom);
}

function centerCamera(viewport = mapSafeViewport()) {
  const bounds = getMapBounds();
  const center = viewportCenter(viewport);
  camera.offsetX = center.x - ((bounds.minX + bounds.maxX) * camera.zoom) / 2;
  camera.offsetY = center.y - ((bounds.minY + bounds.maxY) * camera.zoom) / 2;
}

function isMapPannable() {
  return camera.zoom > getFitZoom() + 0.01;
}

function getCameraLimits(viewport = mapSafeViewport()) {
  const bounds = getMapBounds();
  const marginX = Math.min(120, viewport.width * 0.28);
  const marginY = Math.min(100, viewport.height * 0.25);
  return {
    minX: viewport.left + marginX - bounds.maxX * camera.zoom,
    maxX: viewport.right - marginX - bounds.minX * camera.zoom,
    minY: viewport.top + marginY - bounds.maxY * camera.zoom,
    maxY: viewport.bottom - marginY - bounds.minY * camera.zoom,
  };
}

function constrainCamera() {
  const limits = getCameraLimits();
  camera.offsetX = clamp(camera.offsetX, limits.minX, limits.maxX);
  camera.offsetY = clamp(camera.offsetY, limits.minY, limits.maxY);
}

function stopMapMotion() {
  if (mapMotionFrame !== null) window.cancelAnimationFrame(mapMotionFrame);
  mapMotionFrame = null;
}

function focusMapTile(x, y) {
  const tile = getTile(x, y);
  if (!tile) return;
  stopMapMotion();
  selectedTile = tile;
  hoverTile = null;
  hideMapTooltip();
  updateTileInfo(tile);

  if (!isMapPannable()) {
    render();
    canvas.focus({ preventScroll: true });
    return;
  }

  camera.autoFit = false;
  const world = gridToWorld(x, y);
  const limits = getCameraLimits();
  const viewport = mapSafeViewport();
  const center = viewportCenter(viewport);
  const targetX = clamp(center.x - world.x * camera.zoom, limits.minX, limits.maxX);
  const targetY = clamp(viewport.top + viewport.height * 0.46 - world.y * camera.zoom, limits.minY, limits.maxY);
  const startX = camera.offsetX;
  const startY = camera.offsetY;

  if (motionReduced() || Math.hypot(targetX - startX, targetY - startY) < 1) {
    camera.offsetX = targetX;
    camera.offsetY = targetY;
    render();
    canvas.focus({ preventScroll: true });
    return;
  }

  const startedAt = performance.now();
  const duration = TEST_MODE ? 90 : 280;
  const step = (time) => {
    const progress = clamp((time - startedAt) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    camera.offsetX = startX + (targetX - startX) * eased;
    camera.offsetY = startY + (targetY - startY) * eased;
    constrainCamera();
    render();
    if (progress >= 1) {
      mapMotionFrame = null;
      canvas.focus({ preventScroll: true });
      return;
    }
    mapMotionFrame = window.requestAnimationFrame(step);
  };
  mapMotionFrame = window.requestAnimationFrame(step);
}

function cancelDisasterHistoryHighlight(renderAfter = false) {
  if (!disasterHistoryHighlight) return;
  if (disasterHistoryHighlight.frame !== null) {
    window.cancelAnimationFrame(disasterHistoryHighlight.frame);
  }
  disasterHistoryHighlight = null;
  if (renderAfter) render();
}

function startDisasterHistoryHighlight(record, selectedSite) {
  cancelDisasterHistoryHighlight();
  const sourceTiles = Array.isArray(record.affectedTiles) && record.affectedTiles.length
    ? record.affectedTiles
    : record.sites ?? [];
  const seen = new Set();
  const tiles = sourceTiles
    .filter((position) => Number.isInteger(position.x) && Number.isInteger(position.y) && getTile(position.x, position.y))
    .filter((position) => {
      const key = tileKey(position.x, position.y);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(({ x, y }) => ({ x, y }));
  if (!tiles.length) return;

  const reducedMotion = motionReduced();
  const duration = reducedMotion ? (TEST_MODE ? 180 : 520) : TEST_MODE ? 450 : 1400;
  const highlight = {
    disasterKey: disasterRecordKey(record),
    tiles,
    selected: { x: selectedSite.x, y: selectedSite.y },
    progress: 0,
    reducedMotion,
    frame: null,
    startedAt: null,
  };
  disasterHistoryHighlight = highlight;
  const step = (time) => {
    if (disasterHistoryHighlight !== highlight) return;
    if (highlight.startedAt === null) highlight.startedAt = time;
    highlight.progress = clamp((time - highlight.startedAt) / duration, 0, 1);
    render();
    if (highlight.progress >= 1) {
      disasterHistoryHighlight = null;
      render();
      return;
    }
    highlight.frame = window.requestAnimationFrame(step);
  };
  highlight.frame = window.requestAnimationFrame(step);
}

function startMapInertia(initialVelocityX = 0, initialVelocityY = 0) {
  stopMapMotion();
  if (!isMapPannable() || motionReduced()) {
    constrainCamera();
    render();
    return;
  }

  let velocityX = clamp(initialVelocityX, -2400, 2400) / 1000;
  let velocityY = clamp(initialVelocityY, -2400, 2400) / 1000;
  if (Math.hypot(velocityX, velocityY) < 0.012) {
    constrainCamera();
    render();
    return;
  }

  let lastTime = performance.now();
  const step = (time) => {
    const deltaTime = clamp(time - lastTime, 8, 32);
    lastTime = time;
    const limits = getCameraLimits();
    const nextX = camera.offsetX + velocityX * deltaTime;
    const nextY = camera.offsetY + velocityY * deltaTime;

    camera.offsetX = clamp(nextX, limits.minX, limits.maxX);
    camera.offsetY = clamp(nextY, limits.minY, limits.maxY);
    if ((nextX <= limits.minX && velocityX < 0) || (nextX >= limits.maxX && velocityX > 0)) velocityX = 0;
    if ((nextY <= limits.minY && velocityY < 0) || (nextY >= limits.maxY && velocityY > 0)) velocityY = 0;

    const damping = Math.pow(0.88, deltaTime / 16.67);
    velocityX *= damping;
    velocityY *= damping;
    render();

    if (Math.hypot(velocityX, velocityY) < 0.012) {
      constrainCamera();
      mapMotionFrame = null;
      render();
      return;
    }
    mapMotionFrame = window.requestAnimationFrame(step);
  };
  mapMotionFrame = window.requestAnimationFrame(step);
}

function panMap(deltaX, deltaY) {
  if (!isMapPannable()) return;
  camera.autoFit = false;
  camera.offsetX += deltaX;
  camera.offsetY += deltaY;
  constrainCamera();
  render();
}

function updateZoomUi() {
  const percent = Math.round(camera.zoom * 100);
  ui.zoomRange.value = `${percent}`;
  ui.zoomLabel.textContent = `${percent}%`;
  canvas.classList.toggle("pannable", isMapPannable());
  if (!isMapPannable()) canvas.classList.remove("dragging");
}

function setZoom(value, autoFit = false) {
  stopMapMotion();
  hoverTile = null;
  hideMapTooltip();
  camera.autoFit = autoFit;
  camera.zoom = clamp(value, camera.minZoom, camera.maxZoom);
  centerCamera();
  updateZoomUi();
  render();
}

function resetZoom() {
  camera.autoFit = true;
  setZoom(getFitZoom(), true);
}

function getTile(x, y) {
  return state.grid[y]?.[x] ?? null;
}

function tileKey(x, y) {
  return `${x},${y}`;
}

function mapColumnLabel(x) {
  return String.fromCharCode(65 + clamp(Math.trunc(Number(x) || 0), 0, 25));
}

function formatTileCoordinate(x, y) {
  return `（${mapColumnLabel(x)}，${Math.trunc(Number(y) || 0) + 1}）`;
}

function currentSeasonIndex() {
  const displayTurn = Math.min(state.turn, MAX_TURN);
  return (displayTurn - 1) % SEASONS.length;
}

function currentSeason() {
  return SEASONS[currentSeasonIndex()];
}

function currentYear() {
  const displayTurn = Math.min(state.turn, MAX_TURN);
  return Math.floor((displayTurn - 1) / SEASONS.length) + 1;
}

function climateChanceMultiplier(disasterKey) {
  return RULES.disaster.seasonMultipliers[currentSeasonIndex()]?.[disasterKey] ?? 1;
}

function createRiverPath(config, randomFn = random) {
  const riverRand = (min, max) => min + randomFn() * (max - min);
  const riverCells = new Set();
  const connections = new Map();
  const coastStartX = config.coastSide === "right" ? GRID_W - config.coastWidth : config.coastWidth - 1;
  const approachX = config.coastSide === "right" ? coastStartX - 1 : coastStartX + 1;
  const coastStep = config.coastSide === "right" ? 1 : -1;
  let x = config.coastSide === "right" ? Math.floor(riverRand(1, 4)) : Math.floor(riverRand(GRID_W - 4, GRID_W - 1));
  let y = Math.floor(riverRand(1, GRID_H - 2));
  const targetX = coastStartX;
  const targetY = Math.floor(riverRand(3, GRID_H - 3));
  const sourceKey = tileKey(x, y);
  let guard = 0;

  const directionKey = (dx, dy) => (
    dx === 1 ? "east" : dx === -1 ? "west" : dy === 1 ? "south" : "north"
  );
  const oppositeDirection = { east: "west", west: "east", south: "north", north: "south" };
  const addDirection = (key, direction) => {
    if (!connections.has(key)) connections.set(key, new Set());
    connections.get(key).add(direction);
  };
  const moveTo = (nextX, nextY) => {
    const fromKey = tileKey(x, y);
    const toKey = tileKey(nextX, nextY);
    const direction = directionKey(nextX - x, nextY - y);
    addDirection(fromKey, direction);
    addDirection(toKey, oppositeDirection[direction]);
    x = nextX;
    y = nextY;
    riverCells.add(toKey);
  };

  riverCells.add(sourceKey);
  while ((x !== approachX || y !== targetY) && guard < GRID_W * GRID_H) {
    const canMoveCoastward = x !== approachX;
    const canMoveTowardTargetY = y !== targetY;
    if (y === targetY && canMoveCoastward && randomFn() < 0.22) {
      const detourOptions = [-1, 1]
        .map((dy) => ({ x, y: y + dy }))
        .filter((candidate) => candidate.y > 0 && candidate.y < GRID_H - 1 && !riverCells.has(tileKey(candidate.x, candidate.y)));
      if (detourOptions.length) {
        const detour = detourOptions[Math.floor(randomFn() * detourOptions.length)];
        moveTo(detour.x, detour.y);
        if (x !== approachX) moveTo(x + coastStep, y);
        guard += 2;
        continue;
      }
    }

    const shouldMoveCoastward = canMoveCoastward && (!canMoveTowardTargetY || randomFn() < 0.62);
    if (shouldMoveCoastward) moveTo(x + coastStep, y);
    else if (y < targetY) moveTo(x, y + 1);
    else if (y > targetY) moveTo(x, y - 1);
    guard += 1;
  }

  if (x !== targetX || y !== targetY) moveTo(targetX, targetY);
  const mouthKey = tileKey(targetX, targetY);
  addDirection(mouthKey, config.coastSide === "right" ? "east" : "west");
  return { cells: riverCells, connections, sourceKey, mouthKey, coastSide: config.coastSide };
}

function distanceToRiver(x, y, riverCells) {
  let shortest = GRID_W + GRID_H;
  riverCells.forEach((key) => {
    const [riverX, riverY] = key.split(",").map(Number);
    shortest = Math.min(shortest, Math.abs(x - riverX) + Math.abs(y - riverY));
  });
  return shortest;
}

function coastDecorationVariant(x, y) {
  return (Math.imul((mapSeed ^ 0x9E3779B9) >>> 0, 31) + x * 17 + y * 13) & 1;
}

function generateMap() {
  state.grid = [];
  const config = {
    coastSide: mapSeed % 2 === 0 ? "right" : "left",
    coastWidth: random() < 0.55 ? 1 : 2,
    phaseX: (mapSeed % 7) * 0.41 + rand(-0.2, 0.2),
    phaseY: (mapSeed % 5) * 0.53 + rand(-0.2, 0.2),
    mountainBias: (mapSeed % 3 - 1) * 0.06,
  };
  state.coastWidth = config.coastWidth;
  state.coastSide = config.coastSide;
  const riverPath = createRiverPath(config);
  const riverCells = riverPath.cells;
  const faultOffset = rand(-2, 3);
  const faultSlope = random() < 0.5 ? rand(0.45, 0.9) : rand(-0.9, -0.45);

  for (let y = 0; y < GRID_H; y += 1) {
    const row = [];
    for (let x = 0; x < GRID_W; x += 1) {
      let terrain = Terrain.PLAIN;
      const elevation = (Math.sin(x * 0.75 + config.phaseX) + Math.cos(y * 0.9 + config.phaseY) + Math.sin((x + y) * 0.35 + mapSeed) + rand(-0.75, 0.75)) / 4 + config.mountainBias;
      const isRiver = riverCells.has(tileKey(x, y));
      const riverKey = tileKey(x, y);
      const shoreX = config.coastSide === "left" ? config.coastWidth - 1 : GRID_W - config.coastWidth;
      const outerSeaX = config.coastSide === "left" ? 0 : GRID_W - 1;

      if (isRiver) terrain = Terrain.RIVER;
      else if (config.coastSide === "right" && x >= GRID_W - config.coastWidth) terrain = Terrain.COAST;
      else if (config.coastSide === "left" && x < config.coastWidth) terrain = Terrain.COAST;
      else if (elevation > 0.48) terrain = Terrain.MOUNTAIN;
      else if (elevation > 0.12) terrain = Terrain.HILL;

      const riverDistance = distanceToRiver(x, y, riverCells);
      const expectedFaultY = faultSlope * x + faultOffset + 5;
      const faultDistance = Math.abs(y - expectedFaultY);
      const risks = {
        landslide: terrain === Terrain.MOUNTAIN ? rand(0.65, 0.95) : terrain === Terrain.HILL ? rand(0.25, 0.55) : rand(0, 0.12),
        flood: terrain === Terrain.RIVER ? 0.95 : clamp(0.82 - riverDistance * 0.18 + rand(-0.05, 0.08), 0, 0.85),
        fault: faultDistance <= 1.4 ? clamp(0.95 - faultDistance * 0.22, 0.48, 0.95) : rand(0, 0.12),
        liquefaction: terrain === Terrain.PLAIN && random() < 0.22 ? rand(0.3, 0.62) : rand(0, 0.12),
        stormSurge: terrain === Terrain.COAST ? rand(0.55, 0.92) : (config.coastSide === "right" ? x >= GRID_W - config.coastWidth - 1 : x <= config.coastWidth) ? rand(0.25, 0.45) : 0,
      };

      let coastRole = null;
      if (riverKey === riverPath.mouthKey) coastRole = "estuary";
      else if (terrain === Terrain.COAST) {
        coastRole = config.coastWidth === 2 && x === outerSeaX && x !== shoreX ? "sea" : "shore";
      }

      row.push({
        x,
        y,
        terrain,
        building: Building.NONE,
        population: 0,
        level: 1,
        hp: 0,
        isStarterBuilding: false,
        researchPlayerBuilt: false,
        monitoringStationId: null,
        monitoringStartedTurn: null,
        risks,
        surveyed: false,
        grassDetails: terrain === Terrain.PLAIN ? createPlainGrassDetails() : [],
        riverConnections: isRiver ? [...(riverPath.connections.get(riverKey) ?? [])] : [],
        riverRole: riverKey === riverPath.sourceKey ? "source" : riverKey === riverPath.mouthKey ? "mouth" : null,
        coastRole,
        coastVariant: coastRole ? coastDecorationVariant(x, y) : null,
      });
    }
    state.grid.push(row);
  }

  ensureRiverTileMetadata();
  ensureCoastTileMetadata();

  placeStarterBuildings();
  initializeTilePopulations(RULES.population.initialValue);
}

function createPlainGrassDetails() {
  const count = random() < 0.38 ? (random() < 0.18 ? 2 : 1) : 0;
  const details = [];
  for (let index = 0; index < count; index += 1) {
    const dx = rand(-42, 42);
    const maxY = Math.max(4, (TILE_H / 2) * (1 - Math.abs(dx) / (TILE_W / 2)) - 5);
    details.push({
      dx,
      dy: rand(-maxY, maxY),
      type: random() < 0.22 ? "flower" : random() < 0.28 ? "dark" : "grass",
      scale: rand(0.72, 1.08),
    });
  }
  return details;
}

function placeStarterBuildings() {
  const starterCount = Math.floor(rand(STARTER_BUILDING_MIN, STARTER_BUILDING_MAX + 1));
  const extraBuildings = [
    Building.RESIDENTIAL,
    Building.RESIDENTIAL,
    Building.COMMERCIAL,
    Building.INDUSTRIAL,
    Building.TOURISM,
  ];
  const plannedBuildings = [Building.RESIDENTIAL, Building.COMMERCIAL];

  while (plannedBuildings.length < starterCount && extraBuildings.length) {
    const index = Math.floor(rand(0, extraBuildings.length));
    plannedBuildings.push(extraBuildings.splice(index, 1)[0]);
  }

  const basePatterns = {
    3: [[-1, 0], [0, 0], [1, 0]],
    4: [[-1, 0], [0, 0], [1, 0], [0, 1]],
    5: [[-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]],
  };
  const pattern = basePatterns[starterCount];
  const centerX = (GRID_W - 1) / 2;
  const centerY = (GRID_H - 1) / 2;
  const layouts = [];

  state.grid.flat().forEach((anchor) => {
    [false, true].forEach((rotate) => {
      const tiles = pattern.map(([dx, dy]) => getTile(
        anchor.x + (rotate ? dy : dx),
        anchor.y + (rotate ? dx : dy)
      ));
      if (tiles.some((tile, index) => !tile || placementError(tile, plannedBuildings[index]))) return;

      const terrainPenalty = tiles.reduce((sum, tile) => sum
        + (tile.terrain === Terrain.PLAIN ? 0 : tile.terrain === Terrain.HILL ? 0.7 : 2.5), 0);
      const centerDistance = Math.abs(anchor.x - centerX) + Math.abs(anchor.y - centerY);
      layouts.push({
        tiles,
        score: terrainPenalty + centerDistance * 0.18 + rand(0, 0.9),
      });
    });
  });

  const streetLayout = layouts.sort((a, b) => a.score - b.score)[0];
  if (streetLayout) {
    streetLayout.tiles.forEach((tile, index) => {
      tile.building = plannedBuildings[index];
      tile.hp = 100;
      tile.isStarterBuilding = true;
    });
    return;
  }

  const anchorCandidates = state.grid.flat().filter((tile) => [Terrain.PLAIN, Terrain.HILL].includes(tile.terrain));
  const anchor = anchorCandidates[Math.floor(rand(0, anchorCandidates.length))] ?? state.grid[Math.floor(GRID_H / 2)][Math.floor(GRID_W / 2)];
  plannedBuildings.forEach((building) => {
    const candidates = state.grid.flat()
      .filter((tile) => !placementError(tile, building))
      .map((tile) => ({
        tile,
        score: Math.max(Math.abs(tile.x - anchor.x), Math.abs(tile.y - anchor.y)) + rand(0, 1.35),
      }))
      .sort((a, b) => a.score - b.score);

    const target = candidates[0]?.tile;
    if (!target) return;
    target.building = building;
    target.hp = 100;
    target.isStarterBuilding = true;
  });
}

function loadImages() {
  let loadedCount = 0;
  let failedCount = 0;
  const loadedSources = [];
  return Promise.all(Object.entries(assetPaths).map(([key, sources]) => loadImageFromSources(key, sources).then((loadedSource) => {
    if (loadedSource) {
      loadedCount += 1;
      loadedSources.push(loadedSource);
      loadedAssetSources[key] = loadedSource;
    } else {
      failedCount += 1;
    }
  }))).then(() => {
    if (failedCount > 0) {
      console.warn(`素材載入異常：成功 ${loadedCount}，失敗 ${failedCount}`, loadedSources);
    }
  });
}

function loadImageFromSources(key, sources) {
  const queue = Array.isArray(sources) ? sources : [sources];

  return new Promise((resolve) => {
    const trySource = (index) => {
      if (index >= queue.length) {
        console.warn(`素材載入失敗：${key}`, queue);
        resolve("");
        return;
      }

      const src = queue[index];
      const image = new Image();
      image.onload = () => {
        images[key] = safeRemoveBlackBackground(image);
        resolve(src);
      };
      image.onerror = () => trySource(index + 1);
      image.src = new URL(src, window.location.href).href;
    };

    trySource(0);
  });
}

function safeRemoveBlackBackground(image) {
  try {
    return removeBlackBackground(image);
  } catch (error) {
    console.warn("瀏覽器限制圖片處理，改用原始素材。", error);
    return image;
  }
}

function removeBlackBackground(image) {
  const offscreen = document.createElement("canvas");
  offscreen.width = image.width;
  offscreen.height = image.height;
  const offscreenCtx = offscreen.getContext("2d");
  offscreenCtx.drawImage(image, 0, 0);
  const pixels = offscreenCtx.getImageData(0, 0, offscreen.width, offscreen.height);

  for (let index = 0; index < pixels.data.length; index += 4) {
    const red = pixels.data[index];
    const green = pixels.data[index + 1];
    const blue = pixels.data[index + 2];
    if (red < 18 && green < 18 && blue < 18) {
      pixels.data[index + 3] = 0;
    }
  }

  offscreenCtx.putImageData(pixels, 0, 0);
  return offscreen;
}

function drawDiamond(cx, cy, color, alpha = 1, showStroke = true) {
  ctx.save();
  ctx.globalAlpha = alpha;
  traceTileDiamond(cx, cy);
  ctx.fillStyle = color;
  ctx.fill();
  if (showStroke) {
    ctx.strokeStyle = "rgba(38, 62, 70, 0.34)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function traceTileDiamond(cx, cy) {
  ctx.beginPath();
  addTileDiamondPath(cx, cy);
}

function addTileDiamondPath(cx, cy) {
  ctx.moveTo(cx, cy - TILE_H / 2);
  ctx.lineTo(cx + TILE_W / 2, cy);
  ctx.lineTo(cx, cy + TILE_H / 2);
  ctx.lineTo(cx - TILE_W / 2, cy);
  ctx.closePath();
}

function buildingRenderPlacement(image, cx, cy, building) {
  const style = buildingVisualStyles[building];
  const mapScale = style?.mapScale ?? 0.84;
  const offset = style?.offset ?? { x: 0, y: 0 };
  const width = TILE_W * mapScale;
  const scale = width / image.width;
  const height = image.height * scale;
  const x = cx - width / 2 + offset.x;
  const y = cy + TILE_H / 2 - height + offset.y;
  const opaque = opaqueImageBounds(image);
  return {
    x,
    y,
    width,
    height,
    scale,
    visible: {
      left: x + opaque.left * scale,
      top: y + opaque.top * scale,
      right: x + opaque.right * scale,
      bottom: y + opaque.bottom * scale,
    },
  };
}

function drawTileImage(image, cx, cy, isBuilding = false, building = Building.NONE) {
  if (!image) return false;
  if (!isBuilding) {
    const targetW = TILE_W;
    const targetH = image.height * (targetW / image.width);
    const source = filteredImageSource(image, artPresentation.landTerrainFilter);
    ctx.drawImage(source, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
    return true;
  }
  const placement = buildingRenderPlacement(image, cx, cy, building);
  ctx.drawImage(image, placement.x, placement.y, placement.width, placement.height);
  return true;
}

function filteredImageSource(image, filter) {
  if (!filter || filter === "none") return image;
  let variants = filteredImageCache.get(image);
  if (!variants) {
    variants = new Map();
    filteredImageCache.set(image, variants);
  }
  if (variants.has(filter)) return variants.get(filter);
  try {
    const filtered = document.createElement("canvas");
    filtered.width = image.naturalWidth || image.width;
    filtered.height = image.naturalHeight || image.height;
    const filteredContext = filtered.getContext("2d");
    filteredContext.filter = filter;
    filteredContext.drawImage(image, 0, 0, filtered.width, filtered.height);
    variants.set(filter, filtered);
    return filtered;
  } catch {
    variants.set(filter, image);
    return image;
  }
}

function opaqueImageBounds(image) {
  const cached = opaqueImageBoundsCache.get(image);
  if (cached) return cached;
  const fallback = { left: 0, top: 0, right: image.width, bottom: image.height };
  try {
    const source = image.getContext
      ? image
      : Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const sourceContext = source.getContext("2d", { willReadFrequently: true });
    if (!image.getContext) sourceContext.drawImage(image, 0, 0);
    const pixels = sourceContext.getImageData(0, 0, image.width, image.height).data;
    let left = image.width;
    let top = image.height;
    let right = 0;
    let bottom = 0;
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        if (pixels[(y * image.width + x) * 4 + 3] <= 8) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
    }
    const bounds = right > left && bottom > top ? { left, top, right, bottom } : fallback;
    opaqueImageBoundsCache.set(image, bounds);
    return bounds;
  } catch (error) {
    console.warn("無法分析殘破地基透明邊界，改用完整素材範圍。", error);
    opaqueImageBoundsCache.set(image, fallback);
    return fallback;
  }
}

function ruinFloorAnchors(image) {
  const cached = ruinFloorAnchorsCache.get(image);
  if (cached) return cached;
  const normalizedFallback = {
    west: { x: image.width * 0.16, y: image.height * 0.5 },
    east: { x: image.width * 0.84, y: image.height * 0.5 },
    north: { x: image.width * 0.5, y: image.height * 0.19 },
    south: { x: image.width * 0.5, y: image.height * 0.81 },
    source: "fallback",
  };
  try {
    const bounds = opaqueImageBounds(image);
    const source = image.getContext
      ? image
      : Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const sourceContext = source.getContext("2d", { willReadFrequently: true });
    if (!image.getContext) sourceContext.drawImage(image, 0, 0);
    const pixels = sourceContext.getImageData(0, 0, image.width, image.height).data;
    const visibleWidth = Math.max(1, bounds.right - bounds.left);
    const edgeBand = Math.max(2, Math.round(visibleWidth * 0.025));
    const westYs = [];
    const eastYs = [];
    const isOpaque = (x, y) => pixels[(y * image.width + x) * 4 + 3] > 8;
    for (let y = bounds.top; y < bounds.bottom; y += 1) {
      for (let x = bounds.left; x < Math.min(bounds.right, bounds.left + edgeBand); x += 1) {
        if (isOpaque(x, y)) westYs.push(y);
      }
      for (let x = Math.max(bounds.left, bounds.right - edgeBand); x < bounds.right; x += 1) {
        if (isOpaque(x, y)) eastYs.push(y);
      }
    }
    const median = (values) => {
      if (!values.length) return null;
      const sorted = values.sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const westY = median(westYs);
    const eastY = median(eastYs);
    if (![westY, eastY].every(Number.isFinite)) throw new Error("地坪端點不足");
    const sideY = (westY + eastY) / 2;
    const southY = bounds.bottom - 1;
    const northY = sideY * 2 - southY;
    const centerX = (bounds.left + bounds.right - 1) / 2;
    const anchors = {
      west: { x: bounds.left, y: sideY },
      east: { x: bounds.right - 1, y: sideY },
      north: { x: centerX, y: northY },
      south: { x: centerX, y: southY },
      source: "pixels",
    };
    if (anchors.east.x <= anchors.west.x || anchors.south.y <= anchors.north.y) throw new Error("地坪端點無效");
    ruinFloorAnchorsCache.set(image, anchors);
    return anchors;
  } catch (error) {
    console.warn("無法分析殘破地基地坪端點，改用標準化地坪錨點。", error);
    ruinFloorAnchorsCache.set(image, normalizedFallback);
    return normalizedFallback;
  }
}

function ruinRenderPlacement(image, cx, cy) {
  if (!image) return null;
  const bounds = opaqueImageBounds(image);
  const floor = ruinFloorAnchors(image);
  const scaleX = TILE_W / Math.max(1, floor.east.x - floor.west.x);
  const scaleY = TILE_H / Math.max(1, floor.south.y - floor.north.y);
  const x = cx - TILE_W / 2 - floor.west.x * scaleX;
  const y = cy - floor.west.y * scaleY;
  const project = (point) => ({ x: x + point.x * scaleX, y: y + point.y * scaleY });
  return {
    x,
    y,
    width: image.width * scaleX,
    height: image.height * scaleY,
    floorCorners: {
      west: project(floor.west),
      east: project(floor.east),
      north: project(floor.north),
      south: project(floor.south),
    },
    anchorSource: floor.source,
    visibleBounds: {
      left: x + bounds.left * scaleX,
      top: y + bounds.top * scaleY,
      right: x + bounds.right * scaleX,
      bottom: y + bounds.bottom * scaleY,
    },
  };
}

function ruinRenderSnapshot(tile) {
  if (!hasRuin(tile) || !images[RUIN_FOUNDATION]) return null;
  const world = gridToWorld(tile.x, tile.y);
  const placement = ruinRenderPlacement(images[RUIN_FOUNDATION], world.x, world.y);
  return {
    ...placement.visibleBounds,
    floorCorners: placement.floorCorners,
    tileCorners: {
      west: { x: world.x - TILE_W / 2, y: world.y },
      east: { x: world.x + TILE_W / 2, y: world.y },
      north: { x: world.x, y: world.y - TILE_H / 2 },
      south: { x: world.x, y: world.y + TILE_H / 2 },
    },
    anchorSource: placement.anchorSource,
    tileCenterX: world.x,
    tileSouthY: world.y + TILE_H / 2,
    targetWidth: TILE_W,
  };
}

function buildingVisualAssetKey(tile) {
  if (tile.building === Building.RESIDENTIAL && tile.hp > 0 && tile.hp <= 40) {
    return RESIDENTIAL_DAMAGED;
  }
  if (tile.building === Building.COMMERCIAL && tile.hp > 0 && tile.hp <= 40) {
    return COMMERCIAL_DAMAGED;
  }
  if (tile.building === Building.INDUSTRIAL && tile.hp > 0 && tile.hp <= 40) {
    return INDUSTRIAL_DAMAGED;
  }
  if (tile.building === Building.TOURISM && tile.hp > 0 && tile.hp <= 40) {
    return TOURISM_DAMAGED;
  }
  if (tile.building === Building.SHELTER && tile.hp > 0 && tile.hp <= 40) {
    return SHELTER_DAMAGED;
  }
  if (tile.building === Building.MONITORING_STATION && tile.hp > 0 && tile.hp <= 40) {
    return MONITORING_STATION_DAMAGED;
  }
  if (tile.building === Building.DETENTION_BASIN && tile.hp > 0 && tile.hp <= 40) {
    return DETENTION_BASIN_DAMAGED;
  }
  if (tile.building === Building.RETAINING_WALL && tile.hp > 0 && tile.hp <= 40) {
    return RETAINING_WALL_DAMAGED;
  }
  if (tile.building === Building.GREEN_PARK && tile.hp > 0 && tile.hp <= 40) {
    return GREEN_PARK_DAMAGED;
  }
  if (tile.building === Building.ECO_PARK && tile.hp > 0 && tile.hp <= 40) {
    return ECO_PARK_DAMAGED;
  }
  const levelAsset = UPGRADE_ASSET_KEYS[tile.building]?.[RULE_MATH.buildingLevel(tile.level)];
  if (levelAsset && tile.hp > 40) return levelAsset;
  return tile.building;
}

function buildingVisualSnapshot(tile) {
  if (tile.building === Building.NONE || tile.hp <= 0) return null;
  const assetKey = buildingVisualAssetKey(tile);
  const image = images[assetKey] ?? images[tile.building];
  if (!image) return null;
  const world = gridToWorld(tile.x, tile.y);
  const placement = buildingRenderPlacement(image, world.x, world.y - 2, tile.building);
  return {
    assetKey,
    typeColor: buildingVisualStyles[tile.building]?.typeColor ?? null,
    baseEdgeColor: buildingVisualStyles[tile.building]?.baseEdgeColor ?? null,
    mapScale: buildingVisualStyles[tile.building]?.mapScale ?? null,
    outlineEnabled: Boolean(buildingVisualStyles[tile.building]?.outline?.enabled),
    projectionRect: {
      left: placement.x,
      top: placement.y,
      right: placement.x + placement.width,
      bottom: placement.y + placement.height,
      width: placement.width,
      height: placement.height,
    },
    visibleBounds: placement.visible,
  };
}

function disasterDamageAnimationItem(tile) {
  return disasterDamageAnimation?.items.find((item) => item.x === tile.x && item.y === tile.y) ?? null;
}

function damagedAssetKeyForBuilding(building) {
  return {
    [Building.RESIDENTIAL]: RESIDENTIAL_DAMAGED,
    [Building.COMMERCIAL]: COMMERCIAL_DAMAGED,
    [Building.INDUSTRIAL]: INDUSTRIAL_DAMAGED,
    [Building.TOURISM]: TOURISM_DAMAGED,
    [Building.SHELTER]: SHELTER_DAMAGED,
    [Building.MONITORING_STATION]: MONITORING_STATION_DAMAGED,
    [Building.DETENTION_BASIN]: DETENTION_BASIN_DAMAGED,
    [Building.RETAINING_WALL]: RETAINING_WALL_DAMAGED,
    [Building.GREEN_PARK]: GREEN_PARK_DAMAGED,
    [Building.ECO_PARK]: ECO_PARK_DAMAGED,
  }[building] ?? null;
}

function isHeavyDamageTransition(item) {
  return Boolean(damagedAssetKeyForBuilding(item.building))
    && item.beforeHp > 40
    && item.afterHp > 0
    && item.afterHp <= 40;
}

function damageTransitionPhase(item, progress) {
  if (!isHeavyDamageTransition(item)) return item.collapsed ? "collapse" : "damage";
  if (progress < 0.18) return "impact";
  if (progress < 0.68) return "crossfade";
  return "settle";
}

function collapseDebrisPhase(progress) {
  if (progress < 0.16) return "impact";
  if (progress < 0.72) return "scatter";
  return "settle";
}

function disasterOccurrenceItem(tile) {
  return disasterOccurrenceAnimation?.items.find((item) => item.x === tile.x && item.y === tile.y) ?? null;
}

function drawDisasterOccurrenceAnimationTile(tile, cx, cy) {
  const animation = disasterOccurrenceAnimation;
  const item = disasterOccurrenceItem(tile);
  if (!animation || !item) return;
  const progress = clamp(animation.progress, 0, 1);
  const fade = animation.reducedMotion ? 1 - progress : Math.sin(progress * Math.PI);
  const pulse = animation.reducedMotion ? 1 : 0.72 + Math.sin(progress * Math.PI * 6) * 0.28;
  const color = disasterOutlineColor(animation.disasterKey);
  const effectColor = disasterEffectColor(animation.disasterKey);
  const fill = disasterOverlayColor(animation.disasterKey);
  const seed = item.x * 17 + item.y * 29;

  ctx.save();
  drawDiamond(cx, cy, fill, fade * 0.75, false);
  if (animation.disasterKey !== "rain") {
    traceTileDiamond(cx, cy);
    ctx.globalAlpha = fade * pulse;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.strokeStyle = effectColor;

  if (!animation.reducedMotion && animation.disasterKey === "earthquake") {
    for (let ring = 0; ring < 3; ring += 1) {
      const radius = 8 + ((progress * 64 + ring * 18 + seed) % 54);
      ctx.globalAlpha = fade * (1 - radius / 70) * 0.75;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5, radius, radius * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (!animation.reducedMotion && animation.disasterKey === "typhoon") {
    ctx.globalAlpha = fade * 0.82;
    for (let arc = 0; arc < 3; arc += 1) {
      const radius = 12 + arc * 9;
      ctx.beginPath();
      ctx.arc(cx, cy - 7, radius, progress * Math.PI * 5 + arc, progress * Math.PI * 5 + arc + Math.PI * 1.25);
      ctx.stroke();
    }
  } else if (!animation.reducedMotion && animation.disasterKey === "rain") {
    ctx.globalAlpha = fade * 0.75;
    for (let drop = 0; drop < 9; drop += 1) {
      const x = cx - 32 + drop * 8;
      const y = cy - 26 + ((progress * 70 + drop * 13 + seed) % 48);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 9);
      ctx.stroke();
    }
  } else if (!animation.reducedMotion && animation.disasterKey === "flood") {
    ctx.globalAlpha = fade * 0.9;
    for (let line = -1; line <= 1; line += 1) {
      const y = cy - 7 + line * 9;
      ctx.beginPath();
      for (let x = -34; x <= 34; x += 4) {
        const waveY = y + Math.sin((x + progress * 70 + seed) * 0.18) * 3;
        if (x === -34) ctx.moveTo(cx + x, waveY);
        else ctx.lineTo(cx + x, waveY);
      }
      ctx.stroke();
    }
  } else if (!animation.reducedMotion && animation.disasterKey === "landslide") {
    ctx.save();
    traceTileDiamond(cx, cy);
    ctx.clip();
    const flowProgress = Math.min(1, progress * 1.35);
    const flowColors = ["rgba(94, 54, 30, 0.82)", "rgba(143, 89, 48, 0.78)", "rgba(201, 145, 78, 0.68)"];
    flowColors.forEach((flowColor, index) => {
      const offset = index * 9 - 9;
      ctx.globalAlpha = fade * (0.88 - index * 0.12);
      ctx.strokeStyle = flowColor;
      ctx.lineWidth = 10 - index * 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 24 + offset, cy - 38);
      ctx.bezierCurveTo(
        cx - 15 + offset + Math.sin(progress * 8 + index) * 6,
        cy - 18,
        cx + 12 + offset,
        cy - 4 + flowProgress * 18,
        cx + 24 + offset * 0.35,
        cy + 30,
      );
      ctx.stroke();
    });
    for (let debris = 0; debris < 9; debris += 1) {
      const phase = (flowProgress + debris * 0.13 + (seed % 11) * 0.017) % 1;
      const drift = Math.sin(debris * 2.4 + seed) * 13;
      const rockX = cx - 24 + phase * 48 + drift * (0.35 + phase * 0.45);
      const rockY = cy - 34 + phase * 65;
      const size = 2.5 + (debris % 3) * 1.4;
      ctx.globalAlpha = fade * (0.72 + (debris % 2) * 0.12);
      ctx.fillStyle = debris % 2 ? "#75503a" : "#4f3a2e";
      ctx.beginPath();
      ctx.moveTo(rockX, rockY - size);
      ctx.lineTo(rockX + size, rockY);
      ctx.lineTo(rockX + size * 0.25, rockY + size);
      ctx.lineTo(rockX - size, rockY + size * 0.25);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (!animation.reducedMotion && animation.disasterKey === "rockfall") {
    ctx.save();
    traceTileDiamond(cx, cy);
    ctx.clip();
    for (let rock = 0; rock < 7; rock += 1) {
      const phase = (progress * 1.5 + rock * 0.17 + (seed % 13) * 0.011) % 1;
      const lane = (rock - 3) * 8;
      const rockX = cx - 27 + phase * 54 + lane * 0.32;
      const rockY = cy - 38 + phase * 66 + Math.sin(phase * Math.PI * 3) * 3;
      const size = 3.5 + (rock % 3) * 1.4;
      ctx.globalAlpha = fade * (0.78 + (rock % 2) * 0.12);
      ctx.fillStyle = rock % 2 ? "#5f574f" : "#8b7862";
      ctx.beginPath();
      ctx.moveTo(rockX - size, rockY + size * 0.2);
      ctx.lineTo(rockX - size * 0.2, rockY - size);
      ctx.lineTo(rockX + size, rockY - size * 0.15);
      ctx.lineTo(rockX + size * 0.35, rockY + size);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = fade * 0.34;
      ctx.strokeStyle = "#f3dfbd";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rockX - 7, rockY - 5);
      ctx.lineTo(rockX - 2, rockY - 1);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function cancelDisasterOccurrenceAnimation() {
  if (!disasterOccurrenceAnimation) return;
  if (disasterOccurrenceAnimation.frame !== null) window.cancelAnimationFrame(disasterOccurrenceAnimation.frame);
  const resolve = disasterOccurrenceAnimation.resolve;
  disasterOccurrenceAnimation = null;
  resolve?.(false);
}

function disasterOccurrenceImpactTiles(locked) {
  if (!locked || locked.status !== "locked") return [];
  const center = getTile(locked.x, locked.y);
  const scale = disasterScales.find((item) => item.key === locked.scaleKey) ?? disasterScales[1];
  if (!center) return [];
  return locked.key === "rain"
    ? state.grid.flat().filter((tile) => tile.coastRole !== "sea")
    : disasterImpactTiles(locked.key, center, scale, locked.forcedByQuietSeasons, locked.variantKey);
}

function playDisasterOccurrenceAnimation(locked, durationOverride = null) {
  cancelDisasterOccurrenceAnimation();
  if (!locked || locked.status !== "locked") return Promise.resolve(true);
  const items = disasterOccurrenceImpactTiles(locked);
  if (!items.length) return Promise.resolve(true);
  const reducedMotion = motionReduced();
  const duration = durationOverride ?? (reducedMotion ? (TEST_MODE ? 40 : 140) : TEST_MODE ? 320 : 720);
  return new Promise((resolve) => {
    const animation = {
      disasterKey: locked.key,
      items: items.map(({ x, y }) => ({ x, y })),
      progress: 0,
      reducedMotion,
      frame: null,
      resolve,
      startTime: null,
    };
    disasterOccurrenceAnimation = animation;
    const step = (time) => {
      if (disasterOccurrenceAnimation !== animation) return;
      if (animation.startTime === null) animation.startTime = time;
      animation.progress = clamp((time - animation.startTime) / duration, 0, 1);
      render();
      if (animation.progress >= 1) {
        disasterOccurrenceAnimation = null;
        render();
        resolve(true);
        return;
      }
      animation.frame = window.requestAnimationFrame(step);
    };
    animation.frame = window.requestAnimationFrame(step);
  });
}

const collapseDebrisFragments = [
  { x: -22, y: -12, vx: -34, vy: -30, width: 9, height: 6, color: "#b9b2a3", rotation: -1.3, spin: -2.8, kind: "concrete" },
  { x: -12, y: -20, vx: -20, vy: -40, width: 12, height: 4, color: "#8c6845", rotation: -0.5, spin: -2.1, kind: "wood" },
  { x: -3, y: -24, vx: -7, vy: -46, width: 7, height: 6, color: "#d0c9bb", rotation: 0.2, spin: 3.4, kind: "concrete" },
  { x: 7, y: -22, vx: 12, vy: -43, width: 11, height: 4, color: "#8c6845", rotation: 0.5, spin: 2.6, kind: "wood" },
  { x: 18, y: -15, vx: 31, vy: -34, width: 8, height: 6, color: "#aaa497", rotation: 1.1, spin: 3.1, kind: "concrete" },
  { x: 23, y: -5, vx: 38, vy: -22, width: 4, height: 11, color: "#596461", rotation: 0.9, spin: 3.8, kind: "steel" },
  { x: 10, y: -7, vx: 22, vy: -27, width: 6, height: 5, color: "#c4bdaf", rotation: -0.3, spin: -3.3, kind: "concrete" },
  { x: -16, y: -4, vx: -28, vy: -23, width: 4, height: 12, color: "#596461", rotation: -0.8, spin: -3.6, kind: "steel" },
  { x: 1, y: -10, vx: 4, vy: -34, width: 8, height: 5, color: "#a49d90", rotation: 0.1, spin: 2.9, kind: "concrete" },
];

function drawCollapseDebris(cx, cy, progress) {
  const debrisProgress = clamp((progress - 0.04) / 0.84, 0, 1);
  if (debrisProgress <= 0 || debrisProgress >= 1) return;
  const opacity = debrisProgress < 0.72 ? 1 : (1 - debrisProgress) / 0.28;
  ctx.save();
  ctx.globalAlpha = opacity * 0.96;
  collapseDebrisFragments.forEach((fragment) => {
    const x = cx + fragment.x + fragment.vx * debrisProgress;
    const y = cy + fragment.y + fragment.vy * debrisProgress + 34 * debrisProgress * debrisProgress;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(fragment.rotation + fragment.spin * debrisProgress);
    if (fragment.kind === "steel") {
      ctx.strokeStyle = fragment.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-fragment.width / 2, -fragment.height / 2);
      ctx.lineTo(fragment.width / 2, fragment.height / 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = fragment.color;
      ctx.fillRect(-fragment.width / 2, -fragment.height / 2, fragment.width, fragment.height);
    }
    ctx.restore();
  });
  ctx.restore();
}

function damageTransitionPreviousAssetKey(item) {
  if (item.building === Building.RESIDENTIAL && item.beforeHp <= 40) {
    return RESIDENTIAL_DAMAGED;
  }
  if (item.building === Building.COMMERCIAL && item.beforeHp <= 40) {
    return COMMERCIAL_DAMAGED;
  }
  if (item.building === Building.INDUSTRIAL && item.beforeHp <= 40) {
    return INDUSTRIAL_DAMAGED;
  }
  if (item.building === Building.TOURISM && item.beforeHp <= 40) {
    return TOURISM_DAMAGED;
  }
  if (item.building === Building.SHELTER && item.beforeHp <= 40) {
    return SHELTER_DAMAGED;
  }
  if (item.building === Building.MONITORING_STATION && item.beforeHp <= 40) {
    return MONITORING_STATION_DAMAGED;
  }
  if (item.building === Building.DETENTION_BASIN && item.beforeHp <= 40) {
    return DETENTION_BASIN_DAMAGED;
  }
  if (item.building === Building.RETAINING_WALL && item.beforeHp <= 40) {
    return RETAINING_WALL_DAMAGED;
  }
  if (item.building === Building.GREEN_PARK && item.beforeHp <= 40) {
    return GREEN_PARK_DAMAGED;
  }
  if (item.building === Building.ECO_PARK && item.beforeHp <= 40) {
    return ECO_PARK_DAMAGED;
  }
  return item.building;
}

function drawDisasterDamageAnimationTile(tile, cx, cy) {
  const animation = disasterDamageAnimation;
  const item = disasterDamageAnimationItem(tile);
  if (!animation || !item) return;
  const progress = clamp(animation.progress, 0, 1);
  const revealDamaged = isHeavyDamageTransition(item);
  if (item.collapsed || revealDamaged) {
    const fadeStart = animation.reducedMotion ? 0 : 0.16;
    const fadeEnd = animation.reducedMotion ? 0.82 : 0.68;
    const fade = 1 - clamp((progress - fadeStart) / (fadeEnd - fadeStart), 0, 1);
    if (fade > 0) {
      const previousAsset = damageTransitionPreviousAssetKey(item);
      const impact = !animation.reducedMotion && (revealDamaged || item.collapsed)
        ? clamp(1 - progress / 0.34, 0, 1)
        : 0;
      const impactWave = Math.sin(clamp(progress / 0.22, 0, 1) * Math.PI);
      const jitterX = Math.sin(progress * Math.PI * 8) * (item.collapsed ? 2.8 : 2.2) * impact;
      const liftY = (item.collapsed ? 3.2 : -1.8) * impactWave * impact;
      const compression = impactWave * (item.collapsed ? 0.05 : 0.025) * impact;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(cx + jitterX, cy - 2 + liftY);
      ctx.scale(1 + compression, 1 - compression);
      drawTileImage(images[previousAsset], 0, 0, true, item.building);
      ctx.restore();
    }
  }

  const pulse = Math.sin(Math.min(1, progress * 1.6) * Math.PI);
  if (pulse > 0.01) {
    ctx.save();
    drawDiamond(cx, cy, disasterOverlayColor(animation.disasterKey), pulse * (0.68 + progress * 0.12), false);
    ctx.globalAlpha = pulse * 0.72;
    ctx.strokeStyle = disasterOutlineColor(animation.disasterKey);
    ctx.lineWidth = 2.5;
    traceTileDiamond(cx, cy);
    ctx.stroke();
    ctx.restore();
  }

  if (animation.reducedMotion) return;
  if (item.collapsed) {
    drawCollapseDebris(cx, cy, progress);
    return;
  }
  const debrisProgress = clamp((progress - 0.06) / 0.78, 0, 1);
  if (debrisProgress <= 0 || debrisProgress >= 1) return;
  const debrisOpacity = Math.sin(debrisProgress * Math.PI);
  const offsets = revealDamaged
    ? [[-20, -7], [-9, -18], [3, -20], [16, -13], [22, -3]]
    : [[-18, -8], [2, -18], [19, -5]];
  ctx.save();
  ctx.globalAlpha = debrisOpacity * 0.9;
  offsets.forEach(([offsetX, offsetY], index) => {
    const direction = index - 1;
    const x = cx + offsetX + direction * debrisProgress * 10;
    const y = cy + offsetY - Math.sin(debrisProgress * Math.PI) * (14 + index * 3) + debrisProgress * 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((index + 1) * 0.7 + debrisProgress * (direction || 1) * 2.4);
    ctx.fillStyle = index % 3 === 1 ? "#b9b2a3" : "#596461";
    ctx.fillRect(-3, -2, 6 + index, 4);
    ctx.restore();
  });
  ctx.restore();
}

function cancelDisasterDamageAnimation() {
  if (!disasterDamageAnimation) return;
  if (disasterDamageAnimation.frame !== null) {
    window.cancelAnimationFrame(disasterDamageAnimation.frame);
  }
  const resolve = disasterDamageAnimation.resolve;
  disasterDamageAnimation = null;
  populationEmergencyMotion = null;
  resolve?.(false);
}

function playDisasterDamageAnimation(results, disasterKey, durationOverride = null) {
  cancelDisasterDamageAnimation();
  if (!results.length) return Promise.resolve(true);
  const reducedMotion = motionReduced();
  const defaultDuration = reducedMotion ? (TEST_MODE ? 80 : 140) : TEST_MODE ? 320 : 620;
  const duration = durationOverride ?? defaultDuration;
  return new Promise((resolve) => {
    const animation = {
      disasterKey,
      items: results.map((result) => ({ ...result })),
      progress: 0,
      reducedMotion,
      frame: null,
      resolve,
      startTime: null,
    };
    beginPopulationEvacuation(results, disasterKey, duration);
    disasterDamageAnimation = animation;
    const step = (time) => {
      if (disasterDamageAnimation !== animation) return;
      if (animation.startTime === null) animation.startTime = time;
      animation.progress = clamp((time - animation.startTime) / duration, 0, 1);
      render();
      if (animation.progress >= 1) {
        disasterDamageAnimation = null;
        beginPopulationReturn();
        render();
        resolve(true);
        return;
      }
      animation.frame = window.requestAnimationFrame(step);
    };
    animation.frame = window.requestAnimationFrame(step);
  });
}

function cancelDisasterReportReveal() {
  if (!disasterReportReveal) return;
  window.clearTimeout(disasterReportReveal.timer);
  const resolve = disasterReportReveal.resolve;
  disasterReportReveal = null;
  resolve?.(false);
}

function selectDisasterReportTab(tabName = "city", moveFocus = false) {
  ui.disasterReportTabs.forEach((tab) => {
    const selected = tab.dataset.disasterReportTab === tabName;
    tab.setAttribute("aria-selected", `${selected}`);
    tab.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) tab.focus();
  });
  ui.disasterReportCityPanel.hidden = tabName !== "city";
  ui.disasterReportBuildingsPanel.hidden = tabName !== "buildings";
}

function renderDisasterReportBuildings(reportData) {
  const sites = reportData.sites ?? [];
  ui.disasterReportBuildingSummary.textContent = `共 ${sites.length} 個開發地塊受影響；點選項目可定位地圖。`;
  ui.disasterReportBuildingList.replaceChildren();
  sites.forEach((site) => {
    const row = document.createElement("div");
    row.className = "disaster-report-building-row";
    const item = document.createElement("button");
    item.type = "button";
    item.className = `disaster-report-building${site.collapsed ? " collapsed" : site.afterHp <= 40 ? " critical" : ""}`;
    const relocationLabel = site.populationRelocated > 0 ? `，其中 ${site.populationRelocated} 人遷移至其他地塊` : "";
    item.setAttribute("aria-label", `定位${site.buildingName}，座標${formatTileCoordinate(site.x, site.y)}，耐久 ${site.beforeHp} 降至 ${site.afterHp}，人口 ${site.populationBefore ?? 0} 降至 ${site.populationAfter ?? 0}${relocationLabel}`);
    const marker = document.createElement("span");
    marker.className = "disaster-report-building-marker";
    marker.setAttribute("aria-hidden", "true");
    const copy = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = site.buildingName;
    const coordinate = document.createElement("small");
    coordinate.textContent = `座標${formatTileCoordinate(site.x, site.y)}`;
    copy.append(name, coordinate);
    const damage = document.createElement("span");
    damage.className = "disaster-report-building-damage";
    const hp = document.createElement("b");
    hp.textContent = `${site.beforeHp} → ${site.afterHp}`;
    const status = document.createElement("small");
    status.textContent = `${site.collapsed ? "倒塌" : `耐久 −${site.beforeHp - site.afterHp}`}｜人口 ${site.populationBefore ?? 0} → ${site.populationAfter ?? 0}${site.populationRelocated > 0 ? `（遷移 ${site.populationRelocated}）` : ""}`;
    damage.append(hp, status);
    item.append(marker, copy, damage);
    item.addEventListener("click", () => {
      ui.disasterReportBuildingList.querySelectorAll(".selected").forEach((element) => element.classList.remove("selected"));
      item.classList.add("selected");
      focusMapTile(site.x, site.y);
      startDisasterHistoryHighlight({
        disasterKey: reportData.disasterKey,
        affectedTiles: reportData.affectedTiles,
        sites,
      }, site);
    });
    row.appendChild(item);
    const tile = getTile(site.x, site.y);
    if (site.collapsed && tile && hasRuin(tile)) {
      const cleanupAction = document.createElement("button");
      cleanupAction.type = "button";
      cleanupAction.className = "disaster-report-cleanup-action";
      cleanupAction.disabled = gameEnded;
      cleanupAction.textContent = "定位並清理";
      cleanupAction.setAttribute("aria-label", `定位並清理${site.buildingName}的廢墟，座標${formatTileCoordinate(site.x, site.y)}`);
      cleanupAction.addEventListener("click", () => {
        if (gameEnded || !hasRuin(tile)) return;
        clearTouchBuildPreview();
        hideDisasterReport(true);
        selectedBuild = null;
        selectedSurvey = "";
        repairMode = false;
        demolishMode = false;
        cleanupMode = true;
        upgradeMode = false;
        updateBuildButtons();
        updateSurveyButtons();
        renderMaintenancePanel();
        focusMapTile(tile.x, tile.y);
        cleanupRuinTile(tile);
        render();
      });
      row.appendChild(cleanupAction);
    }
    ui.disasterReportBuildingList.appendChild(row);
  });
}

function hideDisasterReport(immediate = false, preserveReopen = true) {
  if (disasterReportHideTimer !== null) window.clearTimeout(disasterReportHideTimer);
  disasterReportHideTimer = null;
  disasterReportPanelOpen = false;
  ui.disasterReportPanel.classList.remove("show");
  ui.disasterReportPanel.setAttribute("aria-hidden", "true");
  ui.disasterReportReopen.hidden = !(preserveReopen && lastDisasterReportData);
  const finish = () => {
    ui.disasterReportPanel.hidden = true;
    renderContextDialogue();
    updateSeasonFlowUi();
  };
  if (immediate || motionReduced()) finish();
  else disasterReportHideTimer = window.setTimeout(() => {
    disasterReportHideTimer = null;
    finish();
  }, 220);
  updateSeasonFlowUi();
}

function clearDisasterReport() {
  lastDisasterReportData = null;
  ui.disasterReportReopen.hidden = true;
  ui.disasterLearningStart.hidden = true;
  delete ui.disasterLearningStart.dataset.eventId;
  hideDisasterReport(true, false);
}

function showDisasterReport(title, body, html = "", advisor = null, reportData = {}, { open = true } = {}) {
  if (disasterReportHideTimer !== null) window.clearTimeout(disasterReportHideTimer);
  disasterReportHideTimer = null;
  hideActionToast();
  lastDisasterReportData = { title, body, html, advisor, ...reportData };
  ui.disasterReportTitle.textContent = title;
  ui.disasterReportBody.textContent = body;
  ui.disasterReportBadges.innerHTML = html;
  ui.disasterReportBadges.hidden = !html;
  ui.disasterReportQuote.hidden = !advisor?.quote;
  ui.disasterReportQuote.textContent = advisor?.quote ? `「${advisor.quote}」` : "";
  ui.disasterReportAdvisor.textContent = advisor?.label ?? "工務局";
  ui.disasterReportReopenLabel.textContent = `${reportData.displayName ?? "本季災害"}｜${reportData.sites?.length ?? 0} 處受災`;
  ui.disasterReportReopen.hidden = true;
  const learningCycle = disasterLearningCycle(reportData.learningEventId);
  ui.disasterLearningStart.hidden = !learningCycle || learningCycle.status === "skipped";
  if (learningCycle) {
    ui.disasterLearningStart.textContent = ["pending"].includes(learningCycle.status)
      ? "查看市民回報"
      : ["completed", "waiting_followup", "no_followup"].includes(learningCycle.status)
        ? "查看反思紀錄"
        : "繼續市民回報";
    ui.disasterLearningStart.dataset.eventId = learningCycle.eventId;
  } else {
    delete ui.disasterLearningStart.dataset.eventId;
  }
  renderDisasterReportBuildings(lastDisasterReportData);
  selectDisasterReportTab("city");
  if (!open) {
    disasterReportPanelOpen = false;
    ui.disasterReportPanel.classList.remove("show");
    ui.disasterReportPanel.hidden = true;
    ui.disasterReportPanel.setAttribute("aria-hidden", "true");
    renderContextDialogue();
    return;
  }
  ui.disasterReportPanel.hidden = false;
  ui.disasterReportPanel.setAttribute("aria-hidden", "false");
  disasterReportPanelOpen = true;
  ui.municipalNoticePanel.classList.remove("collapsed");
  ui.contextDialogueToggle.setAttribute("aria-expanded", "true");
  ui.contextDialogueToggle.setAttribute("aria-label", "收合秘書處通報");
  ui.contextDialogueToggle.textContent = "⌃";
  if (window.matchMedia("(max-width: 1100px)").matches) ensureWorkspacePanel("disaster");
  renderContextDialogue();
  updateSeasonFlowUi();
  window.requestAnimationFrame(() => {
    ui.disasterReportPanel.classList.add("show");
    ui.disasterReportPanel.parentElement.scrollTo({ top: 0, behavior: motionReduced() ? "auto" : "smooth" });
  });
}

function reopenDisasterReport() {
  if (!lastDisasterReportData) return;
  const report = lastDisasterReportData;
  showDisasterReport(report.title, report.body, report.html, report.advisor, report);
}

function waitForDisasterReportReveal(centerTile, results, disasterKey) {
  cancelDisasterReportReveal();
  focusMapTile(centerTile.x, centerTile.y);
  const duration = TEST_MODE ? 180 : motionReduced() ? 260 : 820;
  return new Promise((resolve) => {
    const reveal = {
      disasterKey,
      center: { x: centerTile.x, y: centerTile.y },
      tiles: results.map(({ x, y }) => ({ x, y })),
      duration,
      timer: null,
      resolve,
    };
    disasterReportReveal = reveal;
    showActionToast("災情確認中｜正在定位受災區", null, "disaster");
    render();
    reveal.timer = window.setTimeout(() => {
      if (disasterReportReveal !== reveal) return;
      disasterReportReveal = null;
      render();
      resolve(true);
    }, duration);
  });
}

function constructionCompletionAnimationMatches(tile) {
  return Boolean(constructionCompletionAnimation
    && constructionCompletionAnimation.x === tile.x
    && constructionCompletionAnimation.y === tile.y
    && constructionCompletionAnimation.building === tile.building);
}

function drawConstructionCompletionAnimationTile(tile, cx, cy) {
  if (!constructionCompletionAnimationMatches(tile)) return false;
  const animation = constructionCompletionAnimation;
  const assetKey = buildingVisualAssetKey(tile);
  if (!images[assetKey]) return false;
  const progress = clamp(animation.progress, 0, 1);
  const eased = 1 - Math.pow(1 - progress, 3);
  const opacity = clamp(progress / (animation.reducedMotion ? 0.35 : 0.22), 0, 1);
  const rise = animation.reducedMotion ? 0 : (1 - eased) * 8;
  const scale = animation.reducedMotion ? 1 : 0.92 + eased * 0.08;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(cx, cy - rise);
  ctx.scale(scale, scale);
  drawTileImage(images[assetKey], 0, -2, true, tile.building);
  ctx.restore();

  const outlineProgress = clamp(progress * 1.35, 0, 1);
  const outlineOpacity = Math.sin(outlineProgress * Math.PI);
  if (outlineOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = outlineOpacity * 0.88;
    ctx.strokeStyle = "#d6f5dc";
    ctx.lineWidth = 3;
    traceTileDiamond(cx, cy);
    ctx.stroke();
    ctx.restore();
  }
  return true;
}

function cancelConstructionCompletionAnimation(renderAfter = false) {
  if (!constructionCompletionAnimation) return;
  if (constructionCompletionAnimation.frame !== null) {
    window.cancelAnimationFrame(constructionCompletionAnimation.frame);
  }
  constructionCompletionAnimation = null;
  if (renderAfter) render();
}

function startConstructionCompletionAnimation(tile) {
  cancelConstructionCompletionAnimation();
  cancelRepairCompletionAnimation();
  if (cleanupCompletionAnimationMatches(tile)) cancelCleanupCompletionAnimation();
  const reducedMotion = motionReduced();
  const duration = reducedMotion ? (TEST_MODE ? 80 : 140) : TEST_MODE ? 360 : 520;
  const animation = {
    x: tile.x,
    y: tile.y,
    building: tile.building,
    progress: 0,
    reducedMotion,
    frame: null,
    startTime: null,
  };
  constructionCompletionAnimation = animation;
  const step = (time) => {
    if (constructionCompletionAnimation !== animation) return;
    if (animation.startTime === null) animation.startTime = time;
    animation.progress = clamp((time - animation.startTime) / duration, 0, 1);
    render();
    if (animation.progress >= 1) {
      constructionCompletionAnimation = null;
      render();
      return;
    }
    animation.frame = window.requestAnimationFrame(step);
  };
  animation.frame = window.requestAnimationFrame(step);
}

function repairCompletionAnimationMatches(tile) {
  return Boolean(repairCompletionAnimation
    && repairCompletionAnimation.x === tile.x
    && repairCompletionAnimation.y === tile.y
    && repairCompletionAnimation.building === tile.building);
}

function drawRepairCompletionAnimationTile(tile, cx, cy) {
  if (!repairCompletionAnimationMatches(tile)) return false;
  const animation = repairCompletionAnimation;
  const progress = clamp(animation.progress, 0, 1);
  const eased = 1 - Math.pow(1 - progress, 3);
  const normalImage = images[tile.building];
  if (!normalImage) return false;

  if (animation.previousAssetKey !== tile.building && images[animation.previousAssetKey]) {
    ctx.save();
    ctx.globalAlpha = 1 - eased;
    drawTileImage(images[animation.previousAssetKey], cx, cy - 2, true, tile.building);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = eased;
    drawTileImage(normalImage, cx, cy - 2, true, tile.building);
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha = 0.72 + eased * 0.28;
    if (!animation.reducedMotion) ctx.filter = `grayscale(${1 - eased}) brightness(${0.84 + eased * 0.16})`;
    drawTileImage(normalImage, cx, cy - 2, true, tile.building);
    ctx.restore();
  }

  const pulse = Math.sin(Math.min(1, progress * 1.25) * Math.PI);
  if (pulse > 0.01) {
    ctx.save();
    ctx.globalAlpha = pulse * 0.82;
    ctx.strokeStyle = "#bcefc8";
    ctx.lineWidth = 3;
    traceTileDiamond(cx, cy);
    ctx.stroke();
    if (!animation.reducedMotion) {
      const sweepX = cx - TILE_W / 2 + TILE_W * eased;
      ctx.beginPath();
      ctx.moveTo(sweepX - 15, cy - 14);
      ctx.lineTo(sweepX + 15, cy + 14);
      ctx.strokeStyle = "rgba(233, 255, 238, 0.94)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  return true;
}

function cancelRepairCompletionAnimation(renderAfter = false) {
  if (!repairCompletionAnimation) return;
  if (repairCompletionAnimation.frame !== null) {
    window.cancelAnimationFrame(repairCompletionAnimation.frame);
  }
  repairCompletionAnimation = null;
  if (renderAfter) render();
}

function startRepairCompletionAnimation(tile, beforeHp) {
  cancelRepairCompletionAnimation();
  cancelConstructionCompletionAnimation();
  const reducedMotion = motionReduced();
  const duration = reducedMotion ? (TEST_MODE ? 160 : 140) : TEST_MODE ? 900 : 460;
  const animation = {
    x: tile.x,
    y: tile.y,
    building: tile.building,
    beforeHp,
    previousAssetKey: beforeHp <= 40 ? damagedAssetKeyForBuilding(tile.building) ?? tile.building : tile.building,
    progress: 0,
    reducedMotion,
    frame: null,
    startTime: null,
  };
  repairCompletionAnimation = animation;
  const step = (time) => {
    if (repairCompletionAnimation !== animation) return;
    if (animation.startTime === null) animation.startTime = time;
    animation.progress = clamp((time - animation.startTime) / duration, 0, 1);
    render();
    if (animation.progress >= 1) {
      repairCompletionAnimation = null;
      render();
      return;
    }
    animation.frame = window.requestAnimationFrame(step);
  };
  animation.frame = window.requestAnimationFrame(step);
}

const cleanupDebrisFragments = [
  { x: -24, y: -3, dx: -8, dy: 5, width: 10, height: 5, rotation: -0.35 },
  { x: -10, y: 4, dx: -4, dy: 7, width: 8, height: 4, rotation: 0.28 },
  { x: 4, y: -5, dx: 3, dy: 6, width: 11, height: 5, rotation: -0.18 },
  { x: 19, y: 3, dx: 7, dy: 5, width: 7, height: 4, rotation: 0.42 },
  { x: 29, y: -2, dx: 9, dy: 4, width: 6, height: 3, rotation: -0.5 },
];

function cleanupCompletionAnimationMatches(tile) {
  return Boolean(cleanupCompletionAnimation
    && cleanupCompletionAnimation.x === tile.x
    && cleanupCompletionAnimation.y === tile.y);
}

function drawCleanupCompletionAnimationTile(tile, cx, cy) {
  if (!cleanupCompletionAnimationMatches(tile) || tile.building !== Building.NONE || hasRuin(tile)) return;
  const animation = cleanupCompletionAnimation;
  const progress = clamp(animation.progress, 0, 1);
  const eased = 1 - Math.pow(1 - progress, 3);
  const opacity = 1 - eased;
  if (opacity <= 0) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  if (!animation.reducedMotion) {
    ctx.translate(cx, cy + eased * 4);
    ctx.scale(1 - eased * 0.04, 1 - eased * 0.04);
    drawRuinFoundation(0, 0);
  } else {
    drawRuinFoundation(cx, cy);
  }
  ctx.restore();

  if (animation.reducedMotion) return;
  ctx.save();
  ctx.globalAlpha = opacity * 0.82;
  cleanupDebrisFragments.forEach((fragment, index) => {
    ctx.save();
    ctx.translate(
      cx + fragment.x + fragment.dx * eased,
      cy + fragment.y + fragment.dy * eased,
    );
    ctx.rotate(fragment.rotation + (index % 2 ? -0.12 : 0.12) * eased);
    ctx.fillStyle = index % 2 ? "#77736a" : "#aaa397";
    ctx.fillRect(-fragment.width / 2, -fragment.height / 2, fragment.width, fragment.height);
    ctx.restore();
  });
  ctx.restore();
}

function cancelCleanupCompletionAnimation(renderAfter = false) {
  if (!cleanupCompletionAnimation) return;
  if (cleanupCompletionAnimation.frame !== null) {
    window.cancelAnimationFrame(cleanupCompletionAnimation.frame);
  }
  cleanupCompletionAnimation = null;
  if (renderAfter) render();
}

function startCleanupCompletionAnimation(tile) {
  cancelCleanupCompletionAnimation();
  const reducedMotion = motionReduced();
  const duration = reducedMotion ? (TEST_MODE ? 100 : 180) : TEST_MODE ? 520 : 560;
  const animation = {
    x: tile.x,
    y: tile.y,
    progress: 0,
    reducedMotion,
    frame: null,
    startTime: null,
  };
  cleanupCompletionAnimation = animation;
  const step = (time) => {
    if (cleanupCompletionAnimation !== animation) return;
    if (animation.startTime === null) animation.startTime = time;
    animation.progress = clamp((time - animation.startTime) / duration, 0, 1);
    render();
    if (animation.progress >= 1) {
      cleanupCompletionAnimation = null;
      render();
      return;
    }
    animation.frame = window.requestAnimationFrame(step);
  };
  animation.frame = window.requestAnimationFrame(step);
}

function traceMapBoundary() {
  const top = gridToWorld(0, 0);
  const right = gridToWorld(GRID_W - 1, 0);
  const bottom = gridToWorld(GRID_W - 1, GRID_H - 1);
  const left = gridToWorld(0, GRID_H - 1);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - TILE_H / 2);
  ctx.lineTo(right.x + TILE_W / 2, right.y);
  ctx.lineTo(bottom.x, bottom.y + TILE_H / 2);
  ctx.lineTo(left.x - TILE_W / 2, left.y);
  ctx.closePath();
}

function traceHighlandBlendRegion(tile, terrain) {
  const regionTiles = [tile];
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
    const nearby = getTile(tile.x + dx, tile.y + dy);
    if (nearby?.terrain === terrain) regionTiles.push(nearby);
  });

  ctx.beginPath();
  regionTiles.forEach((regionTile) => {
    const world = gridToWorld(regionTile.x, regionTile.y);
    addTileDiamondPath(world.x, world.y);
    ctx.rect(world.x - TILE_W * 0.48, world.y - TILE_H * 1.5, TILE_W * 0.96, TILE_H * 1.5);
  });
}

function drawTerrainTileImage(image, cx, cy, terrain, tile) {
  if (!image) return false;
  ctx.save();
  const source = filteredImageSource(image, terrainPresentationFilter(terrain, tile));
  traceMapBoundary();
  ctx.clip();
  if (terrain === Terrain.PLAIN) {
    traceTileDiamond(cx, cy);
    ctx.clip();
    const targetW = TILE_W * 1.18;
    const targetH = image.height * (targetW / image.width);
    ctx.drawImage(source, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
    ctx.restore();
    return true;
  }
  if (terrain === Terrain.HILL || terrain === Terrain.MOUNTAIN) {
    if (tile) {
      traceHighlandBlendRegion(tile, terrain);
      ctx.clip();
    }
    const targetW = TILE_W * (terrain === Terrain.HILL ? 1.08 : 1.1);
    const targetH = image.height * (targetW / image.width);
    ctx.drawImage(source, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
    ctx.restore();
    return true;
  }
  if (["shore", "sea", "estuary"].includes(tile?.coastRole)) {
    const overlap = 1.5;
    ctx.drawImage(
      source,
      cx - TILE_W / 2 - overlap,
      cy - TILE_H / 2 - overlap / 2,
      TILE_W + overlap * 2,
      TILE_H + overlap,
    );
    ctx.restore();
    return true;
  }
  if (terrain === Terrain.RIVER) {
    traceTileDiamond(cx, cy);
    ctx.clip();
    ctx.drawImage(source, cx - TILE_W / 2, cy - TILE_H / 2, TILE_W, TILE_H);
    ctx.restore();
    return true;
  }
  const drawn = drawTileImage(image, cx, cy, false);
  ctx.restore();
  return drawn;
}

function terrainPresentationFilter(terrain, tile) {
  if (terrain === Terrain.RIVER || ["shore", "sea", "estuary"].includes(tile?.coastRole)) {
    return artPresentation.waterTerrainFilter;
  }
  if (terrain === Terrain.MOUNTAIN) return artPresentation.mountainTerrainFilter;
  if (terrain === Terrain.HILL) return artPresentation.hillTerrainFilter;
  return artPresentation.landTerrainFilter;
}

function drawPlainGrassDetails(tile, cx, cy) {
  if (tile.terrain !== Terrain.PLAIN || !tile.grassDetails?.length) return;
  ctx.save();
  ctx.lineCap = "round";
  tile.grassDetails.forEach((detail) => {
    const x = cx + detail.dx;
    const y = cy + detail.dy;
    const height = 4 * detail.scale;
    ctx.strokeStyle = detail.type === "dark" ? "rgba(42, 104, 47, 0.78)" : "rgba(69, 129, 49, 0.74)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x - 2.2 * detail.scale, y - height);
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x + 0.3, y - height * 1.2);
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x + 2.4 * detail.scale, y - height * 0.75);
    ctx.stroke();
    if (detail.type === "flower") {
      ctx.fillStyle = "rgba(255, 244, 178, 0.92)";
      ctx.beginPath();
      ctx.arc(x + 0.4, y - height * 1.2, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.restore();
}

const riverDirectionSpecs = [
  { key: "east", dx: 1, dy: 0, edgeX: TILE_W / 4, edgeY: TILE_H / 4 },
  { key: "west", dx: -1, dy: 0, edgeX: -TILE_W / 4, edgeY: -TILE_H / 4 },
  { key: "south", dx: 0, dy: 1, edgeX: -TILE_W / 4, edgeY: TILE_H / 4 },
  { key: "north", dx: 0, dy: -1, edgeX: TILE_W / 4, edgeY: -TILE_H / 4 },
];

function riverCoastSide() {
  if (state.coastSide === "left" || state.coastSide === "right") return state.coastSide;
  const coastTiles = state.grid.flat().filter((tile) => tile.terrain === Terrain.COAST);
  if (!coastTiles.length) return mapSeed % 2 === 0 ? "right" : "left";
  const averageX = coastTiles.reduce((sum, tile) => sum + tile.x, 0) / coastTiles.length;
  return averageX < (GRID_W - 1) / 2 ? "left" : "right";
}

function riverTileConnections(tile) {
  if (tile.terrain !== Terrain.RIVER) return [];
  const savedDirections = Array.isArray(tile.riverConnections)
    ? new Set(tile.riverConnections)
    : null;
  const connections = savedDirections?.size
    ? riverDirectionSpecs.filter(({ key }) => savedDirections.has(key))
    : riverDirectionSpecs.filter(({ dx, dy }) => getTile(tile.x + dx, tile.y + dy)?.terrain === Terrain.RIVER);
  const coastSide = riverCoastSide();
  const outletKey = coastSide === "left" ? "west" : "east";
  const outletColumn = coastSide === "left" ? state.coastWidth - 1 : GRID_W - state.coastWidth;
  if (tile.x === outletColumn && !connections.some(({ key }) => key === outletKey)) {
    connections.push(riverDirectionSpecs.find(({ key }) => key === outletKey));
  }
  return connections.filter(Boolean);
}

function riverAssetKeyForTile(tile) {
  if (tile.terrain !== Terrain.RIVER) return tile.terrain;
  if (tile.riverVariant && images[tile.riverVariant]) return tile.riverVariant;
  const directions = riverTileConnections(tile).map(({ key }) => key).sort();
  if (directions.length > 2) return Terrain.RIVER;
  const coastSide = riverCoastSide();
  if (tile.riverRole === "mouth") {
    return coastSide === "left" ? RiverAsset.MOUTH_WEST : RiverAsset.MOUTH_EAST;
  }
  if (tile.riverRole === "source" && directions.length === 1) {
    return {
      east: RiverAsset.SOURCE_EAST,
      south: RiverAsset.SOURCE_SOUTH,
      west: RiverAsset.SOURCE_WEST,
      north: RiverAsset.SOURCE_NORTH,
    }[directions[0]] ?? Terrain.RIVER;
  }
  return {
    "east|west": RiverAsset.STRAIGHT_EAST_WEST,
    "north|south": RiverAsset.STRAIGHT_NORTH_SOUTH,
    "east|north": RiverAsset.CORNER_EAST_NORTH,
    "east|south": RiverAsset.CORNER_EAST_SOUTH,
    "north|west": RiverAsset.CORNER_WEST_NORTH,
    "south|west": RiverAsset.CORNER_WEST_SOUTH,
  }[directions.join("|")] ?? Terrain.RIVER;
}

function ensureRiverTileMetadata() {
  if (!state.grid.length) return;
  state.coastSide = riverCoastSide();
  const outletColumn = state.coastSide === "left" ? state.coastWidth - 1 : GRID_W - state.coastWidth;
  state.grid.flat().forEach((tile) => {
    if (tile.terrain !== Terrain.RIVER) {
      tile.riverConnections = [];
      tile.riverRole = null;
      tile.riverVariant = null;
      return;
    }
    const directions = riverTileConnections(tile).map(({ key }) => key);
    tile.riverConnections = [...new Set(directions)];
    if (!tile.riverRole) {
      if (tile.x === outletColumn) tile.riverRole = "mouth";
      else if (tile.riverConnections.length === 1) tile.riverRole = "source";
    }
    tile.riverVariant = null;
    tile.riverVariant = riverAssetKeyForTile(tile);
  });
}

function coastAssetKeyForTile(tile) {
  const variant = Number(tile.coastVariant) & 1;
  if (tile.coastRole === "estuary") {
    return riverCoastSide() === "left" ? CoastAsset.ESTUARY_LEFT : CoastAsset.ESTUARY_RIGHT;
  }
  if (tile.coastRole === "sea") return variant ? CoastAsset.SEA_B : CoastAsset.SEA_A;
  if (tile.coastRole === "shore") {
    if (riverCoastSide() === "left") return variant ? CoastAsset.SHORE_LEFT_B : CoastAsset.SHORE_LEFT_A;
    return variant ? CoastAsset.SHORE_RIGHT_B : CoastAsset.SHORE_RIGHT_A;
  }
  return Terrain.COAST;
}

function terrainAssetKeyForTile(tile) {
  if (["shore", "sea", "estuary"].includes(tile.coastRole)) return coastAssetKeyForTile(tile);
  if (tile.terrain === Terrain.RIVER) return riverAssetKeyForTile(tile);
  return tile.terrain;
}

function ensureCoastTileMetadata({ legacyGrid = false } = {}) {
  if (!state.grid.length) return;
  const coastSide = riverCoastSide();
  const shoreX = coastSide === "left" ? state.coastWidth - 1 : GRID_W - state.coastWidth;
  const outerSeaX = coastSide === "left" ? 0 : GRID_W - 1;
  state.grid.flat().forEach((tile) => {
    const isEstuary = tile.terrain === Terrain.RIVER && tile.riverRole === "mouth";
    if (isEstuary) {
      tile.coastRole = "estuary";
      tile.coastVariant = Number.isInteger(tile.coastVariant) ? tile.coastVariant & 1 : coastDecorationVariant(tile.x, tile.y);
      return;
    }
    if (tile.terrain !== Terrain.COAST) {
      tile.coastRole = null;
      tile.coastVariant = null;
      return;
    }
    if (!tile.coastRole || legacyGrid) {
      const isOuterSea = state.coastWidth === 2 && tile.x === outerSeaX && tile.x !== shoreX;
      if (isOuterSea && tile.building !== Building.NONE) tile.coastRole = "legacy";
      else tile.coastRole = isOuterSea ? "sea" : "shore";
    }
    if (!["shore", "sea", "legacy"].includes(tile.coastRole)) tile.coastRole = "legacy";
    tile.coastVariant = Number.isInteger(tile.coastVariant) ? tile.coastVariant & 1 : coastDecorationVariant(tile.x, tile.y);
  });
}

function drawSharedHighlandEdge(cx, cy, direction, terrain) {
  const isRightNeighbor = direction === "right";
  const startX = isRightNeighbor ? cx + TILE_W / 2 : cx - TILE_W / 2;
  const startY = cy;
  const endX = cx;
  const endY = cy + TILE_H / 2;
  const edgeX = endX - startX;
  const edgeY = endY - startY;
  const edgeLength = Math.hypot(edgeX, edgeY);
  const halfWidth = terrain === Terrain.MOUNTAIN ? 4.5 : 4;
  const normalX = (-edgeY / edgeLength) * halfWidth;
  const normalY = (edgeX / edgeLength) * halfWidth;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(startX + normalX, startY + normalY);
  ctx.lineTo(endX + normalX, endY + normalY);
  ctx.lineTo(endX - normalX, endY - normalY);
  ctx.lineTo(startX - normalX, startY - normalY);
  ctx.closePath();
  ctx.clip();
  const texture = images[Terrain.PLAIN];
  if (texture) {
    const targetW = TILE_W * 1.18;
    const targetH = texture.height * (targetW / texture.width);
    ctx.globalAlpha = terrain === Terrain.MOUNTAIN ? 0.78 : 0.9;
    ctx.drawImage(texture, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
  } else {
    ctx.fillStyle = terrain === Terrain.MOUNTAIN ? "rgba(76, 117, 62, 0.82)" : "rgba(121, 161, 78, 0.86)";
    ctx.fillRect(Math.min(startX, endX) - halfWidth, startY - halfWidth, Math.abs(edgeX) + halfWidth * 2, Math.abs(edgeY) + halfWidth * 2);
  }
  ctx.restore();
}

function drawHighlandConnections() {
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const tile = getTile(x, y);
      if (![Terrain.HILL, Terrain.MOUNTAIN].includes(tile.terrain)) continue;
      const world = gridToWorld(x, y);
      if (getTile(x + 1, y)?.terrain === tile.terrain) {
        drawSharedHighlandEdge(world.x, world.y, "right", tile.terrain);
      }
      if (getTile(x, y + 1)?.terrain === tile.terrain) {
        drawSharedHighlandEdge(world.x, world.y, "left", tile.terrain);
      }
    }
  }
}

function drawMapBoundaryOutline() {
  ctx.save();
  traceMapBoundary();
  ctx.strokeStyle = "rgba(38, 62, 70, 0.62)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawMapCoordinateScale() {
  const labelOffsetX = TILE_W * 0.18;
  const labelOffsetY = TILE_H * 0.72;
  const drawLabel = (text, x, y) => {
    ctx.save();
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(246, 251, 249, 0.94)";
    ctx.fillStyle = "#174f65";
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  for (let x = 0; x < GRID_W; x += 1) {
    const world = gridToWorld(x, 0);
    drawLabel(mapColumnLabel(x), world.x + TILE_W / 2 + labelOffsetX, world.y - labelOffsetY);
  }
  for (let y = 0; y < GRID_H; y += 1) {
    const world = gridToWorld(0, y);
    drawLabel(`${y + 1}`, world.x - TILE_W / 2 - labelOffsetX, world.y - labelOffsetY);
  }
}

function drawBuildingRoadBase(tile, cx, cy) {
  if (tile.building === Building.NONE || tile.hp <= 0) return;
  const tourismBuilding = tile.building === Building.TOURISM;
  const landscapeBuilding = [
    Building.TOURISM,
    Building.ECO_PARK,
    Building.RETAINING_WALL,
    Building.DETENTION_BASIN,
    Building.GREEN_PARK,
  ].includes(tile.building);
  const halfWidth = TILE_W * (tourismBuilding ? 0.36 : 0.43);
  const halfHeight = TILE_H * (tourismBuilding ? 0.33 : 0.39);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfHeight);
  ctx.lineTo(cx + halfWidth, cy);
  ctx.lineTo(cx, cy + halfHeight);
  ctx.lineTo(cx - halfWidth, cy);
  ctx.closePath();
  ctx.fillStyle = tourismBuilding
    ? "rgba(137, 157, 126, 0.46)"
    : landscapeBuilding
    ? "rgba(169, 181, 151, 0.58)"
    : "rgba(147, 154, 151, 0.72)";
  ctx.fill();
  ctx.strokeStyle = buildingVisualStyles[tile.building]?.baseEdgeColor ?? "#71858a";
  ctx.globalAlpha = artPresentation.buildingBaseEdgeAlpha;
  ctx.lineWidth = artPresentation.buildingBaseEdgeWidth;
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfHeight * 0.88);
  ctx.lineTo(cx + halfWidth * 0.88, cy);
  ctx.lineTo(cx, cy + halfHeight * 0.88);
  ctx.lineTo(cx - halfWidth * 0.88, cy);
  ctx.closePath();
  ctx.strokeStyle = tourismBuilding
    ? "rgba(215, 226, 198, 0.58)"
    : landscapeBuilding
    ? "rgba(225, 232, 205, 0.76)"
    : "rgba(238, 234, 216, 0.82)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (!landscapeBuilding) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfHeight * 0.68);
    ctx.lineTo(cx + halfWidth * 0.68, cy);
    ctx.lineTo(cx, cy + halfHeight * 0.68);
    ctx.lineTo(cx - halfWidth * 0.68, cy);
    ctx.closePath();
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = "rgba(255, 245, 194, 0.72)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

const populationActivityBuildingTypes = new Set([
  Building.RESIDENTIAL,
  Building.COMMERCIAL,
  Building.INDUSTRIAL,
  Building.TOURISM,
  Building.ECO_PARK,
  Building.SHELTER,
  Building.GREEN_PARK,
]);

function populationActivityCount() {
  if (!populationActivityEnabled || state.population <= 0) return 0;
  return Math.min(10, Math.ceil(state.population / 10));
}

function populationActivityTiles() {
  return state.grid.flat().filter((tile) => (
    tile.hp > 0 && populationActivityBuildingTypes.has(tile.building)
  ));
}

function populationRouteFor(index, activityTiles) {
  const residential = activityTiles.filter((tile) => tile.building === Building.RESIDENTIAL);
  const workplaces = activityTiles.filter((tile) => [Building.COMMERCIAL, Building.INDUSTRIAL].includes(tile.building));
  const tourism = activityTiles.filter((tile) => tile.building === Building.TOURISM);
  const leisure = activityTiles.filter((tile) => [Building.ECO_PARK, Building.GREEN_PARK].includes(tile.building));
  const pick = (tiles, salt = 0) => tiles[(index * 7 + scenarioSeed + salt) % tiles.length];
  const preferredType = ["commute", "tourism", "leisure"][index % 3];

  if (preferredType === "commute" && residential.length && workplaces.length) {
    return { type: "commute", origin: pick(residential), destination: pick(workplaces, 11) };
  }
  if (preferredType === "tourism" && tourism.length) {
    const origins = [...residential, ...workplaces].filter((tile) => !tourism.includes(tile));
    return { type: "tourism", origin: origins.length ? pick(origins, 17) : pick(tourism), destination: pick(tourism, 23) };
  }
  if (preferredType === "leisure" && leisure.length) {
    const origins = residential.length ? residential : activityTiles.filter((tile) => !leisure.includes(tile));
    return { type: "leisure", origin: origins.length ? pick(origins, 29) : pick(leisure), destination: pick(leisure, 31) };
  }

  const origin = pick(activityTiles);
  const nearby = activityTiles
    .filter((tile) => tile !== origin)
    .sort((left, right) => {
      const leftDistance = Math.abs(left.x - origin.x) + Math.abs(left.y - origin.y);
      const rightDistance = Math.abs(right.x - origin.x) + Math.abs(right.y - origin.y);
      return leftDistance - rightDistance || left.y - right.y || left.x - right.x;
    });
  return { type: "civic", origin, destination: nearby[index % Math.min(3, nearby.length)] ?? null };
}

function populationTransitionAt(timeMs) {
  if (!populationMotionTransition || motionReduced() || !populationActivityEnabled) return null;
  const progress = clamp((timeMs - populationMotionTransition.startedAt) / populationMotionTransition.duration, 0, 1);
  if (progress >= 1) {
    populationMotionTransition = null;
    return null;
  }
  return { ...populationMotionTransition, progress };
}

function syncPopulationMotionTransition(nextPopulation) {
  const nextValue = Math.round(clamp(nextPopulation, 0, 100));
  if (populationVisualValue === null) {
    populationVisualValue = nextValue;
    return;
  }
  if (nextValue === populationVisualValue) return;
  if (populationActivityEnabled && !motionReduced()) {
    populationMotionTransition = {
      from: populationVisualValue,
      to: nextValue,
      delta: nextValue - populationVisualValue,
      startedAt: performance.now(),
      duration: 900,
    };
  }
  populationVisualValue = nextValue;
}

function beginPopulationEvacuation(results, disasterKey, duration) {
  if (!populationActivityEnabled || motionReduced() || !results.length) {
    populationEmergencyMotion = null;
    return;
  }
  populationEmergencyMotion = {
    phase: "evacuating",
    disasterKey,
    affectedTiles: results.map(({ x, y }) => ({ x, y })),
    startedAt: performance.now(),
    duration,
  };
}

function beginPopulationReturn() {
  if (!populationEmergencyMotion || motionReduced() || !populationActivityEnabled) {
    populationEmergencyMotion = null;
    return;
  }
  populationEmergencyMotion = {
    ...populationEmergencyMotion,
    phase: "returning",
    startedAt: performance.now(),
    duration: TEST_MODE ? 520 : 1400,
  };
}

function populationEmergencyAt(timeMs) {
  if (!populationEmergencyMotion || motionReduced() || !populationActivityEnabled) return null;
  const rawProgress = populationEmergencyMotion.phase === "evacuating" && disasterDamageAnimation
    ? disasterDamageAnimation.progress
    : clamp((timeMs - populationEmergencyMotion.startedAt) / populationEmergencyMotion.duration, 0, 1);
  if (populationEmergencyMotion.phase === "returning" && rawProgress >= 1) {
    populationEmergencyMotion = null;
    return null;
  }
  return { ...populationEmergencyMotion, progress: rawProgress };
}

function emergencyDestination(agent, emergency) {
  const shelters = state.grid.flat().filter((tile) => tile.building === Building.SHELTER && tile.hp > 0);
  if (shelters.length) {
    const shelter = shelters[agent.index % shelters.length];
    const world = gridToWorld(shelter.x, shelter.y);
    return { x: world.x, y: world.y + TILE_H * 0.24 };
  }
  const centers = emergency.affectedTiles.map((tile) => gridToWorld(tile.x, tile.y));
  const center = centers.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 });
  center.x /= centers.length;
  center.y /= centers.length;
  let dx = agent.x - center.x;
  let dy = agent.y - center.y;
  const magnitude = Math.hypot(dx, dy) || 1;
  if (magnitude < 8) {
    dx = agent.index % 2 ? 1 : -1;
    dy = 0.35;
  } else {
    dx /= magnitude;
    dy /= magnitude;
  }
  return { x: agent.x + dx * TILE_W * 0.92, y: agent.y + dy * TILE_H * 0.92 };
}

function applyPopulationEmergencyMotion(agents, emergency) {
  if (!emergency) return agents;
  const eased = emergency.phase === "evacuating"
    ? 1 - Math.pow(1 - emergency.progress, 3)
    : Math.pow(1 - emergency.progress, 2);
  return agents.map((agent) => {
    const destination = emergencyDestination(agent, emergency);
    return {
      ...agent,
      activityType: "emergency",
      motionState: emergency.phase,
      x: agent.x + (destination.x - agent.x) * eased,
      y: agent.y + (destination.y - agent.y) * eased,
      opacity: 0.55 + 0.39 * (emergency.phase === "evacuating" ? 1 - emergency.progress * 0.3 : emergency.progress),
      color: emergency.phase === "evacuating" ? "#d56b3f" : "#3d8b62",
    };
  });
}

function populationCycleState(cycle, activityType) {
  const destinationPause = ["tourism", "leisure"].includes(activityType) ? 0.22 : 0.14;
  const originPause = activityType === "commute" ? 0.08 : 0.12;
  const travelDuration = (1 - destinationPause - originPause) / 2;
  const destinationStart = travelDuration;
  const returnStart = destinationStart + destinationPause;
  const originStart = returnStart + travelDuration;

  if (cycle < destinationStart) {
    return { progress: cycle / travelDuration, motionState: "walking", pauseAt: null };
  }
  if (cycle < returnStart) {
    return {
      progress: 1,
      motionState: ["tourism", "leisure"].includes(activityType) ? "gathering" : "stopped",
      pauseAt: "destination",
    };
  }
  if (cycle < originStart) {
    return { progress: 1 - (cycle - returnStart) / travelDuration, motionState: "walking", pauseAt: null };
  }
  return { progress: 0, motionState: "stopped", pauseAt: "origin" };
}

function populationActivityAgents(timeMs = performance.now()) {
  const activityTiles = populationActivityTiles();
  const count = populationActivityCount();
  if (!activityTiles.length || count === 0) return [];

  const agents = Array.from({ length: count }, (_, index) => {
    const route = populationRouteFor(index, activityTiles);
    const { origin, destination, type: activityType } = route;
    const originWorld = gridToWorld(origin.x, origin.y);
    const phaseOffset = ((scenarioSeed * 31 + origin.x * 17 + origin.y * 13 + index * 29) % 100) / 100;
    const baseDuration = activityType === "commute" ? 3600 : activityType === "tourism" ? 5200 : activityType === "leisure" ? 6200 : 4800;
    const duration = baseDuration + ((scenarioSeed + index * 977) % 1200);
    const cycle = ((timeMs / duration) + phaseOffset) % 1;
    const cycleState = populationCycleState(cycle, activityType);
    const progress = cycleState.progress;

    let startX;
    let startY;
    let endX;
    let endY;
    if (destination) {
      const destinationWorld = gridToWorld(destination.x, destination.y);
      startX = originWorld.x + (destinationWorld.x - originWorld.x) * 0.28;
      startY = originWorld.y + (destinationWorld.y - originWorld.y) * 0.28 + TILE_H * 0.16;
      endX = originWorld.x + (destinationWorld.x - originWorld.x) * 0.72;
      endY = originWorld.y + (destinationWorld.y - originWorld.y) * 0.72 + TILE_H * 0.16;
    } else {
      startX = originWorld.x - TILE_W * 0.25;
      startY = originWorld.y + TILE_H * 0.16;
      endX = originWorld.x + TILE_W * 0.25;
      endY = originWorld.y + TILE_H * 0.16;
    }

    if (["tourism", "leisure"].includes(activityType)) {
      const gatheringAngle = ((index * 137.5 + scenarioSeed) % 360) * Math.PI / 180;
      const gatheringRadius = TILE_W * (0.025 + (index % 3) * 0.012);
      endX += Math.cos(gatheringAngle) * gatheringRadius;
      endY += Math.sin(gatheringAngle) * gatheringRadius * 0.45;
    }

    const arc = destination
      ? Math.sin(progress * Math.PI) * TILE_H * (activityType === "tourism" ? -0.2 : activityType === "leisure" ? 0.16 : 0)
      : 0;
    const colors = {
      commute: ["#176f94", "#2f83a6"],
      tourism: ["#c88918", "#d49a21"],
      leisure: ["#3f875a", "#579b66"],
      civic: ["#6d7180", "#a95742"],
    };
    return {
      index,
      activityType,
      motionState: cycleState.motionState,
      pauseAt: cycleState.pauseAt,
      x: startX + (endX - startX) * progress,
      y: startY + (endY - startY) * progress + arc,
      opacity: 0.94,
      color: colors[activityType][index % colors[activityType].length],
    };
  });

  const transition = populationTransitionAt(timeMs);
  let displayedAgents = agents;
  if (transition?.delta > 0) {
    displayedAgents = agents.map((agent) => ({
      ...agent,
      motionState: "arriving",
      x: agent.x + (1 - transition.progress) * (agent.index % 2 ? TILE_W * 0.28 : -TILE_W * 0.28),
      y: agent.y + (1 - transition.progress) * TILE_H * 0.12,
      opacity: 0.22 + transition.progress * 0.72,
    }));
  } else if (transition) {
    const departureCount = Math.min(3, Math.max(1, Math.ceil(Math.abs(transition.delta) / 2)));
    const departing = agents.slice(0, departureCount).map((agent) => ({
      ...agent,
      motionState: "departing",
      activityType: "departure",
      x: agent.x + transition.progress * (agent.index % 2 ? TILE_W * 0.62 : -TILE_W * 0.62),
      y: agent.y + transition.progress * TILE_H * 0.2,
      opacity: 0.9 * (1 - transition.progress),
      color: "#a95742",
    }));
    displayedAgents = [...agents, ...departing];
  }
  return applyPopulationEmergencyMotion(displayedAgents, populationEmergencyAt(timeMs));
}

function drawPopulationActivity(timeMs) {
  populationActivityAgents(timeMs)
    .slice()
    .sort((left, right) => left.y - right.y)
    .forEach((agent) => {
      ctx.save();
      ctx.translate(agent.x, agent.y);
      ctx.scale(1 / camera.zoom, 1 / camera.zoom);
      ctx.globalAlpha = agent.opacity;
      ctx.fillStyle = "rgba(25, 42, 47, 0.2)";
      ctx.beginPath();
      ctx.ellipse(0, 5.5, 3.4, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(26, 48, 56, 0.88)";
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0.5);
      ctx.lineTo(0, 5);
      if (agent.motionState === "gathering") {
        ctx.moveTo(-2.1, 2.3);
        ctx.lineTo(-3.2, 0.9);
        ctx.moveTo(2.1, 2.3);
        ctx.lineTo(3.2, 0.9);
      } else {
        ctx.moveTo(-2.1, 2.2);
        ctx.lineTo(2.1, 2.2);
      }
      ctx.stroke();
      ctx.strokeStyle = agent.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0.8);
      ctx.lineTo(0, 4.4);
      ctx.stroke();
      ctx.fillStyle = "#f2c8a0";
      ctx.strokeStyle = "rgba(62, 48, 40, 0.72)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, -1.2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (agent.activityType === "commute") {
        ctx.fillStyle = "#284b5a";
        ctx.fillRect(2, 2, 2.8, 2.4);
      } else if (agent.activityType === "tourism") {
        ctx.fillStyle = "#f8e3a6";
        ctx.fillRect(-2.5, 1.1, 5, 2.7);
        ctx.fillStyle = "#6c5425";
        ctx.beginPath();
        ctx.arc(0, 2.45, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      if (agent.motionState === "gathering") {
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.strokeStyle = "rgba(45, 68, 75, 0.55)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(3.8, -4.2, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
}

function populationAnimationPaused() {
  return !populationActivityEnabled
    || document.hidden
    || gameEnded
    || state.population <= 0
    || !populationActivityTiles().length
    || state.seasonFlow?.phase === "response"
    || ui.dialog.open
    || ui.storyOverlay.getAttribute("aria-hidden") === "false"
    || ui.eventOverlay.getAttribute("aria-hidden") === "false";
}

function stopPopulationAnimation() {
  if (populationAnimationFrame !== null) window.cancelAnimationFrame(populationAnimationFrame);
  populationAnimationFrame = null;
  populationAnimationLastRender = 0;
}

function startPopulationAnimation() {
  stopPopulationAnimation();
  if (motionReduced() || !populationActivityEnabled) {
    render();
    return;
  }
  const step = (timestamp) => {
    populationAnimationFrame = window.requestAnimationFrame(step);
    if (populationAnimationPaused() || timestamp - populationAnimationLastRender < 66) return;
    populationAnimationLastRender = timestamp;
    if (mapMotionFrame !== null || disasterDamageAnimation || constructionCompletionAnimation || repairCompletionAnimation || cleanupCompletionAnimation) return;
    render();
  };
  populationAnimationFrame = window.requestAnimationFrame(step);
}

function drawTerrainDetail(tile, cx, cy) {
  return;
}

function drawBuildingMarker(tile, cx, cy) {
  const meta = buildingMeta[tile.building];
  if (!meta) return;
  const baseY = cy + 16;
  const width = tile.building === Building.RETAINING_WALL ? 62 : 42;
  const height = tile.building === Building.ECO_PARK || tile.building === Building.DETENTION_BASIN ? 22 : 46;

  ctx.save();
  ctx.fillStyle = "rgba(20, 35, 42, 0.18)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (tile.building === Building.ECO_PARK || tile.building === Building.GREEN_PARK) {
    ctx.fillStyle = meta.color;
    drawDiamond(cx, cy + 2, meta.color, 0.95);
    ctx.fillStyle = "#1e6847";
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(cx + i * 15, cy - 4 + Math.abs(i) * 6, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (tile.building === Building.DETENTION_BASIN) {
    drawDiamond(cx, cy + 2, meta.color, 0.95);
    ctx.strokeStyle = "#e7f8ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 3);
    ctx.bezierCurveTo(cx - 10, cy - 7, cx + 10, cy + 13, cx + 26, cy + 1);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = meta.color;
  ctx.strokeStyle = "rgba(35, 48, 55, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - width / 2, baseY - height, width, height, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  if (tile.building === Building.RESIDENTIAL || tile.building === Building.COMMERCIAL || tile.building === Building.INDUSTRIAL) {
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        ctx.fillRect(cx - 12 + col * 16, baseY - height + 12 + row * 14, 7, 7);
      }
    }
  }

  if (tile.building === Building.SHELTER) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 4, baseY - height + 10, 8, 24);
    ctx.fillRect(cx - 12, baseY - height + 18, 24, 8);
  }

  if (tile.building === Building.RETAINING_WALL) {
    ctx.fillStyle = "#6d5948";
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(cx - 28 + i * 12, baseY - height + 12 + (i % 2) * 6, 10, 10);
    }
  }
  ctx.restore();
}

function durabilityDamageDeltaOpacity(progress, collapsed = false) {
  const fadeStart = collapsed ? 0.84 : 0.68;
  return 1 - clamp((progress - fadeStart) / (1 - fadeStart), 0, 1);
}

function durabilityIndicatorPresentation(tile) {
  const damageItem = disasterDamageAnimationItem(tile);
  if (damageItem && disasterDamageAnimation) {
    const delta = damageItem.afterHp - damageItem.beforeHp;
    const progress = clamp(disasterDamageAnimation.progress, 0, 1);
    return {
      kind: "delta",
      tone: "negative",
      value: delta,
      text: `−${Math.abs(delta)}`,
      building: damageItem.building,
      progress,
      opacity: durabilityDamageDeltaOpacity(progress, damageItem.collapsed),
      rise: disasterDamageAnimation.reducedMotion ? 0 : progress * 12,
    };
  }
  if (repairCompletionAnimationMatches(tile) && repairCompletionAnimation) {
    const progress = clamp(repairCompletionAnimation.progress, 0, 1);
    const delta = Math.max(0, tile.hp - repairCompletionAnimation.beforeHp);
    return {
      kind: "delta",
      tone: "positive",
      value: delta,
      text: `＋${delta}`,
      building: tile.building,
      progress,
      opacity: 1 - clamp((progress - 0.68) / 0.32, 0, 1),
      rise: repairCompletionAnimation.reducedMotion ? 0 : progress * 10,
    };
  }
  if (tile.building === Building.NONE || tile.hp <= 0 || tile.hp >= 100) return null;
  return {
    kind: "current",
    tone: tile.hp <= 40 ? "critical" : "damaged",
    value: tile.hp,
    text: `${tile.hp}`,
    building: tile.building,
    progress: 1,
    opacity: 1,
    rise: 0,
  };
}

function buildingDurabilityAnchor(tile, cx, cy, building = tile.building) {
  const scale = buildingMapScales[building] ?? 0.84;
  const offset = buildingMapOffsets[building] ?? { x: 0, y: 0 };
  const image = images[buildingVisualAssetKey(tile)] ?? images[building];
  const imageRatio = image?.width && image?.height ? image.height / image.width : 0.75;
  const targetHeight = TILE_W * scale * imageRatio;
  const levelLift = Math.max(0, RULE_MATH.buildingLevel(tile.level) - 1) * 4;
  return {
    x: cx + offset.x,
    y: cy + TILE_H / 2 - targetHeight + offset.y + 2 - levelLift,
  };
}

function traceDurabilityShield(x, y, size = 7) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.78, y - size * 0.54);
  ctx.lineTo(x + size * 0.64, y + size * 0.34);
  ctx.quadraticCurveTo(x, y + size, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.64, y + size * 0.34, x - size * 0.78, y - size * 0.54);
  ctx.closePath();
}

function drawBuildingDurabilityIndicator(tile, cx, cy) {
  const presentation = durabilityIndicatorPresentation(tile);
  if (!presentation || presentation.opacity <= 0.01) return;
  const anchor = buildingDurabilityAnchor(tile, cx, cy, presentation.building);
  const tone = {
    damaged: { color: "#b97816", surface: "rgba(255, 249, 232, 0.92)" },
    critical: { color: "#b33d37", surface: "rgba(255, 239, 236, 0.94)" },
    negative: { color: "#b33d37", surface: "rgba(255, 239, 236, 0.94)" },
    positive: { color: "#267b49", surface: "rgba(234, 248, 238, 0.94)" },
  }[presentation.tone];

  ctx.save();
  ctx.globalAlpha = presentation.opacity;
  ctx.translate(anchor.x, anchor.y);
  ctx.scale(1 / camera.zoom, 1 / camera.zoom);
  ctx.translate(0, -presentation.rise);
  ctx.font = "800 12px system-ui, sans-serif";
  const textWidth = Math.ceil(ctx.measureText(presentation.text).width);
  const width = 19 + textWidth;
  ctx.fillStyle = tone.surface;
  ctx.strokeStyle = tone.color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -9, width, 18, 4);
  ctx.fill();
  ctx.stroke();
  traceDurabilityShield(-width / 2 + 9, 0, 6);
  ctx.fillStyle = tone.color;
  ctx.fill();
  ctx.fillStyle = "#18333c";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(presentation.text, -width / 2 + 17, 0.5);
  ctx.restore();
}

function disasterOverlayColor(disasterKey) {
  return (disasterVisualStyles[disasterKey] ?? disasterVisualStyles.default).overlay;
}

function disasterOutlineColor(disasterKey) {
  return (disasterVisualStyles[disasterKey] ?? disasterVisualStyles.default).outline;
}

function disasterEffectColor(disasterKey) {
  return (disasterVisualStyles[disasterKey] ?? disasterVisualStyles.default).effect;
}

function hasRecentDisasterTile(tile) {
  return Boolean(state.recentDisaster?.tiles?.some((pos) => pos.x === tile.x && pos.y === tile.y));
}

function isDisasterFacility(building) {
  return disasterFacilities.includes(building);
}

function protectionRangeContext() {
  const previewPosition = pendingTouchBuild ?? hoverTile;
  if (!selectedSurvey && !repairMode && !demolishMode && !cleanupMode && !upgradeMode && previewPosition && isDisasterFacility(selectedBuild)) {
    return { center: getTile(previewPosition.x, previewPosition.y), facility: selectedBuild, preview: true };
  }
  if (!selectedBuild && !selectedSurvey && !repairMode && !demolishMode && !cleanupMode && !upgradeMode && hoverTile) {
    const hovered = getTile(hoverTile.x, hoverTile.y);
    if (hovered?.building === Building.MONITORING_STATION && hovered.hp > 0) {
      return { center: hovered, facility: Building.MONITORING_STATION, preview: false, recording: true };
    }
  }
  if (selectedTile && isDisasterFacility(selectedTile.building)) {
    return { center: selectedTile, facility: selectedTile.building, preview: false };
  }
  return null;
}

function isProtectionRangeTile(tile, center) {
  if (!center || (tile.x === center.x && tile.y === center.y)) return false;
  return Math.abs(tile.x - center.x) <= 1 && Math.abs(tile.y - center.y) <= 1;
}

function protectionStyle(facility) {
  if (facility === Building.SHELTER) return { fill: "rgba(82, 128, 214, 0.24)", stroke: "rgba(145, 190, 255, 0.88)", center: "rgba(255, 248, 184, 0.95)" };
  if (facility === Building.RETAINING_WALL) return { fill: "rgba(153, 108, 70, 0.24)", stroke: "rgba(238, 194, 138, 0.9)", center: "rgba(255, 232, 177, 0.95)" };
  if (facility === Building.DETENTION_BASIN) return { fill: "rgba(42, 134, 198, 0.24)", stroke: "rgba(142, 218, 255, 0.9)", center: "rgba(212, 244, 255, 0.95)" };
  if (facility === Building.MONITORING_STATION) return { fill: "rgba(117, 92, 190, 0.24)", stroke: "rgba(202, 186, 255, 0.9)", center: "rgba(235, 225, 255, 0.95)" };
  if (facility === Building.GREEN_PARK) return { fill: "rgba(65, 158, 90, 0.24)", stroke: "rgba(157, 232, 172, 0.9)", center: "rgba(215, 255, 211, 0.95)" };
  return { fill: "rgba(57, 166, 154, 0.26)", stroke: "rgba(131, 235, 220, 0.82)", center: "rgba(255, 248, 184, 0.95)" };
}

function isProtectableBuilding(tile) {
  return [Building.RESIDENTIAL, Building.COMMERCIAL, Building.INDUSTRIAL, Building.TOURISM].includes(tile.building) && tile.hp > 0;
}

function protectedTargetsInRange(center) {
  if (!center) return [];
  return neighbors(center).filter(isProtectableBuilding);
}

function drawProtectionRange(tile, cx, cy, context) {
  if (!context?.center) return;
  const center = context.center;
  const isCenter = tile.x === center.x && tile.y === center.y;
  const inRange = isProtectionRangeTile(tile, center);
  if (!isCenter && !inRange) return;
  const style = protectionStyle(context.facility);

  ctx.save();
  if (inRange) {
    drawDiamond(cx, cy, style.fill, 1);
  }
  ctx.strokeStyle = isCenter ? style.center : style.stroke;
  ctx.lineWidth = isCenter ? 4 : 2;
  ctx.setLineDash(isCenter ? [] : [8, 6]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - TILE_H / 2);
  ctx.lineTo(cx + TILE_W / 2, cy);
  ctx.lineTo(cx, cy + TILE_H / 2);
  ctx.lineTo(cx - TILE_W / 2, cy);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawProtectedTargetMarker(tile, cx, cy, context) {
  if (context?.facility === Building.MONITORING_STATION) return;
  if (!context?.center || !isProtectionRangeTile(tile, context.center) || !isProtectableBuilding(tile)) return;
  const style = protectionStyle(context.facility);
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + 30, cy - 20, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c3b43";
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("護", cx + 30, cy - 20);
  ctx.restore();
}

function drawBuildSynergyPreviewMarker(tile, cx, cy, preview) {
  if (!preview?.valid) return;
  const affected = preview.affectedTiles.find((item) => item.x === tile.x && item.y === tile.y);
  if (!affected) return;
  const negative = affected.tone === "negative";
  ctx.save();
  drawDiamond(cx, cy, negative ? "rgba(184, 63, 56, 0.12)" : "rgba(46, 125, 70, 0.12)", 1, false);
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = negative ? "rgba(194, 61, 53, 0.98)" : "rgba(38, 139, 78, 0.98)";
  ctx.lineWidth = 3 / camera.zoom;
  ctx.stroke();
  ctx.restore();
}

function buildSynergyPreviewBadgeItems(preview) {
  if (!preview?.valid || !preview.entries.length) return [];
  const visible = preview.entries.slice(0, 3).map((entry) => ({
    label: entry.label,
    tone: entry.capped ? "capped" : entry.tone,
  }));
  if (preview.entries.length > visible.length) {
    visible.push({ label: `另有 ${preview.entries.length - visible.length} 項`, tone: "more" });
  }
  return visible;
}

function drawBuildSynergyPreviewLabels(preview) {
  const items = buildSynergyPreviewBadgeItems(preview);
  if (!items.length) return;
  const world = gridToWorld(preview.x, preview.y);
  const palette = {
    positive: { surface: "rgba(235, 249, 239, 0.96)", stroke: "#2f8b52", text: "#1d653c" },
    negative: { surface: "rgba(255, 238, 235, 0.96)", stroke: "#c4473e", text: "#92342f" },
    capped: { surface: "rgba(255, 247, 226, 0.96)", stroke: "#b47a1d", text: "#805511" },
    more: { surface: "rgba(242, 247, 249, 0.96)", stroke: "#68838d", text: "#3e5c66" },
  };
  const rowHeight = 20;
  const gap = 4;
  const totalHeight = items.length * rowHeight + (items.length - 1) * gap;

  ctx.save();
  ctx.translate(world.x, world.y + TILE_H * 0.72);
  ctx.scale(1 / camera.zoom, 1 / camera.zoom);
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  items.forEach((item, index) => {
    const text = item.tone === "capped" ? `聯動｜${item.label}｜上限` : `聯動｜${item.label}`;
    const width = Math.ceil(ctx.measureText(text).width) + 18;
    const y = index * (rowHeight + gap);
    const colors = palette[item.tone];
    ctx.fillStyle = colors.surface;
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-width / 2, y, width, rowHeight, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.fillText(text, 0, y + rowHeight / 2 + 0.5);
  });
  ctx.restore();
}

function drawProtectionPlacementHint(context) {
  if (context?.facility === Building.MONITORING_STATION) return;
  if (!context?.preview || protectedTargetsInRange(context.center).length > 0) return;
  const world = gridToWorld(context.center.x, context.center.y);
  const text = "範圍內無可保護建築";
  ctx.save();
  ctx.font = "700 15px system-ui, sans-serif";
  const width = ctx.measureText(text).width + 22;
  const x = world.x - width / 2;
  const y = world.y - TILE_H - 26;
  ctx.fillStyle = "rgba(43, 36, 28, 0.86)";
  ctx.strokeStyle = "rgba(255, 224, 164, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, width, 30);
  ctx.strokeRect(x, y, width, 30);
  ctx.fillStyle = "#fff2c9";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, world.x, y + 15);
  ctx.restore();
}

function hasRuin(tile) {
  return state.ruins.some((pos) => pos.x === tile.x && pos.y === tile.y);
}

function currentRuinNeighborhoodImpact() {
  return RULE_MATH.ruinNeighborhoodImpact(state.ruins, state.grid.flat());
}

function formatRuinNeighborhoodValue(value) {
  const numeric = Number(value) || 0;
  return Number.isInteger(numeric) ? `${numeric}` : numeric.toFixed(1);
}

function applyRuinNeighborhoodPenalty() {
  const impact = currentRuinNeighborhoodImpact();
  const satisfactionBefore = state.satisfaction * 100;
  state.satisfaction = clamp(
    state.satisfaction - impact.satisfactionPenalty / 100,
    0,
    1,
  );
  return {
    ...impact,
    actualSatisfactionLoss: Math.round((satisfactionBefore - state.satisfaction * 100) * 10) / 10,
  };
}

function drawDisasterOverlay(tile, cx, cy) {
  if (!hasRecentDisasterTile(tile)) return;
  const disasterKey = state.recentDisaster.disasterKey;
  drawDiamond(cx, cy, disasterOverlayColor(disasterKey), 1);
  ctx.save();
  ctx.strokeStyle = disasterOutlineColor(disasterKey);
  ctx.lineWidth = state.recentDisaster.scaleKey === "large" ? 4 : 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - TILE_H / 2);
  ctx.lineTo(cx + TILE_W / 2, cy);
  ctx.lineTo(cx, cy + TILE_H / 2);
  ctx.lineTo(cx - TILE_W / 2, cy);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function recentDisasterImpactContext() {
  if (!state.recentDisaster || state.recentDisaster.disasterKey === "rain") return null;
  if (!lastDisasterReportData && state.seasonFlow?.phase !== "settlement") return null;
  const tiles = (state.recentDisaster.tiles ?? []).map(({ x, y }) => ({ x, y }));
  if (!tiles.length) return null;
  return {
    disasterKey: state.recentDisaster.disasterKey,
    tiles,
    tileKeys: new Set(tiles.map(({ x, y }) => `${x},${y}`)),
  };
}

function drawRecentDisasterImpactForeground(tile, cx, cy, impactContext) {
  if (!impactContext?.tileKeys.has(`${tile.x},${tile.y}`)) return;
  ctx.save();
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = "rgba(20, 39, 45, 0.86)";
  ctx.lineWidth = 4.5 / camera.zoom;
  ctx.stroke();
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = disasterOutlineColor(impactContext.disasterKey);
  ctx.lineWidth = 2.8 / camera.zoom;
  ctx.stroke();
  ctx.restore();
}

function drawDisasterHistoryHighlight(tile, cx, cy) {
  const highlight = disasterHistoryHighlight;
  if (!highlight?.tiles.some((position) => position.x === tile.x && position.y === tile.y)) return;
  const progress = clamp(highlight.progress, 0, 1);
  const fade = progress < 0.68 ? 1 : 1 - (progress - 0.68) / 0.32;
  const pulse = highlight.reducedMotion ? 1 : 0.72 + Math.sin(progress * Math.PI * 4) * 0.28;
  const isSelected = highlight.selected.x === tile.x && highlight.selected.y === tile.y;

  ctx.save();
  drawDiamond(cx, cy, disasterOverlayColor(highlight.disasterKey), fade * pulse * 0.82, false);
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = isSelected ? "rgba(255, 255, 255, 0.98)" : disasterOutlineColor(highlight.disasterKey);
  ctx.lineWidth = isSelected ? 5 : 3.5;
  ctx.globalAlpha = fade * pulse;
  ctx.stroke();
  ctx.restore();
}

function drawDisasterHistoryHighlightForeground(tile, cx, cy) {
  const highlight = disasterHistoryHighlight;
  if (!highlight?.tiles.some((position) => position.x === tile.x && position.y === tile.y)) return;
  const progress = clamp(highlight.progress, 0, 1);
  const fade = progress < 0.68 ? 1 : 1 - (progress - 0.68) / 0.32;
  const pulse = highlight.reducedMotion ? 1 : 0.82 + Math.sin(progress * Math.PI * 4) * 0.18;
  const isSelected = highlight.selected.x === tile.x && highlight.selected.y === tile.y;

  ctx.save();
  ctx.globalAlpha = fade * pulse;
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = isSelected ? "#ffffff" : disasterOutlineColor(highlight.disasterKey);
  ctx.lineWidth = isSelected ? 5 : 3.5;
  ctx.stroke();
  if (isSelected) {
    const markerY = cy - TILE_H * 0.54;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = disasterOutlineColor(highlight.disasterKey);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, markerY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = disasterOverlayColor(highlight.disasterKey);
    ctx.beginPath();
    ctx.arc(cx, markerY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRuinFoundation(cx, cy) {
  const image = images[RUIN_FOUNDATION];
  if (image) {
    const placement = ruinRenderPlacement(image, cx, cy);
    ctx.drawImage(image, placement.x, placement.y, placement.width, placement.height);
    return;
  }
  ctx.save();
  drawDiamond(cx, cy, "rgba(96, 88, 78, 0.86)", ctx.globalAlpha);
  ctx.strokeStyle = "rgba(54, 48, 43, 0.82)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy + 2);
  ctx.lineTo(cx - 5, cy + 14);
  ctx.moveTo(cx + 8, cy - 10);
  ctx.lineTo(cx + 34, cy + 3);
  ctx.stroke();
  ctx.restore();
}

function riskColor(mode, value) {
  if (mode === "landslide") return `rgba(205, 112, 32, ${value * 0.62})`;
  if (mode === "flood") return `rgba(36, 132, 190, ${value * 0.62})`;
  if (mode === "fault") return `rgba(198, 54, 48, ${value * 0.62})`;
  if (mode === "liquefaction") return `rgba(219, 190, 47, ${value * 0.62})`;
  if (mode === "stormSurge") return `rgba(128, 64, 190, ${value * 0.62})`;
  return "rgba(0, 0, 0, 0)";
}

const hazardLayerMeta = {
  none: { label: "圖層", aria: "風險圖層，目前關閉", icon: "none", color: "" },
  landslide: { label: "圖層｜土石流潛勢", aria: "風險圖層，目前顯示土石流潛勢", icon: "landslide", color: "#cd7020" },
  flood: { label: "圖層｜淹水", aria: "風險圖層，目前顯示淹水", icon: "flood", color: "#2484be" },
  fault: { label: "圖層｜斷層", aria: "風險圖層，目前顯示斷層", icon: "fault", color: "#c63630" },
  liquefaction: { label: "圖層｜液化", aria: "風險圖層，目前顯示液化", icon: "liquefaction", color: "#dbbe2f" },
  stormSurge: { label: "圖層｜暴潮", aria: "風險圖層，目前顯示暴潮", icon: "storm-surge", color: "#8040be" },
};

function setHazardLayerMenuOpen(open, focusFirst = false) {
  const nextOpen = Boolean(open);
  ui.hazardLayerMenu.hidden = !nextOpen;
  canvas.parentElement.classList.toggle("hazard-menu-open", nextOpen);
  ui.hazardLayerToggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  if (nextOpen && focusFirst) {
    const selected = ui.hazardLayerOptions.find((option) => option.dataset.hazardLayer === hazardMode);
    (selected ?? ui.hazardLayerOptions[0])?.focus();
  }
}

function setHazardMode(mode, shouldRender = true) {
  const nextMode = hazardLayerMeta[mode] ? mode : "none";
  const meta = hazardLayerMeta[nextMode];
  hazardMode = nextMode;
  ui.hazardLayerLabel.textContent = meta.label;
  ui.hazardLayerToggle.setAttribute("aria-label", meta.aria);
  const icon = ui.hazardLayerToggle.querySelector(".hazard-layer-icon");
  icon.className = `hazard-layer-icon hazard-layer-icon-${meta.icon}`;
  ui.hazardLayerDot.hidden = nextMode === "none";
  ui.hazardLayerDot.style.backgroundColor = meta.color;
  ui.hazardLayerOptions.forEach((option) => {
    option.setAttribute("aria-checked", option.dataset.hazardLayer === nextMode ? "true" : "false");
  });
  if (shouldRender) render();
}

function drawLockedDisasterApproximation(tile, cx, cy) {
  const locked = state.seasonFlow?.phase === "response" ? currentLockedDisaster() : null;
  if (!locked || locked.status !== "locked") return;
  if (state.seasonFlow.occurrencePlayed[state.seasonFlow.responseIndex]) return;
  const radius = RULE_MATH.disasterImpactRadius(locked.key, locked.scaleKey, locked.variantKey);
  const distance = Math.max(Math.abs(tile.x - locked.x), Math.abs(tile.y - locked.y));
  if (distance > radius) return;
  ctx.save();
  drawDiamond(cx, cy, `rgba(190, 92, 45, ${0.07 + (radius - distance) * 0.025})`, 1, false);
  if (distance === radius) {
    traceTileDiamond(cx, cy);
    ctx.strokeStyle = "rgba(190, 92, 45, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function occurredDisasterImpactContext() {
  if (state.seasonFlow?.phase !== "response") return null;
  const index = state.seasonFlow.responseIndex;
  const locked = state.seasonFlow.lockedDisasters[index];
  if (!locked || locked.status !== "locked" || locked.key === "rain") return null;
  if (!state.seasonFlow.occurrencePlayed[index] || state.seasonFlow.damageApplied[index]) return null;
  const tiles = disasterOccurrenceImpactTiles(locked).map(({ x, y }) => ({ x, y }));
  if (!tiles.length) return null;
  return {
    disasterKey: locked.key,
    center: { x: locked.x, y: locked.y },
    tiles,
    tileKeys: new Set(tiles.map(({ x, y }) => `${x},${y}`)),
  };
}

function drawOccurredDisasterImpactMarker(tile, cx, cy, impactContext) {
  if (!impactContext?.tileKeys.has(`${tile.x},${tile.y}`)) return;
  const isCenter = tile.x === impactContext.center.x && tile.y === impactContext.center.y;
  ctx.save();
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = "rgba(20, 39, 45, 0.82)";
  ctx.lineWidth = (isCenter ? 5.5 : 4) / camera.zoom;
  ctx.stroke();
  traceTileDiamond(cx, cy);
  ctx.strokeStyle = disasterOutlineColor(impactContext.disasterKey);
  ctx.lineWidth = (isCenter ? 3.5 : 2.4) / camera.zoom;
  ctx.stroke();
  if (isCenter) {
    const badgeY = cy - TILE_H * 0.48;
    ctx.fillStyle = disasterOverlayColor(impactContext.disasterKey);
    ctx.strokeStyle = disasterOutlineColor(impactContext.disasterKey);
    ctx.lineWidth = 2 / camera.zoom;
    ctx.beginPath();
    ctx.arc(cx, badgeY, 10 / camera.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${11 / camera.zoom}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("災", cx, badgeY + 0.5 / camera.zoom);
  }
  ctx.restore();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#c8d9dc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(camera.offsetX, camera.offsetY);
  ctx.scale(camera.zoom, camera.zoom);
  const protectionContext = protectionRangeContext();
  const buildSynergyPreview = activeBuildSynergyPreview();
  const occurredImpactContext = occurredDisasterImpactContext();
  const recentImpactContext = recentDisasterImpactContext();

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const tile = getTile(x, y);
      const world = gridToWorld(x, y);
      const meta = terrainMeta[tile.terrain];
      const usesPlainBase = tile.terrain === Terrain.RIVER || ["shore", "estuary"].includes(tile.coastRole);
      const terrainBaseColor = usesPlainBase ? terrainMeta[Terrain.PLAIN].color : meta.color;
      const hideTileStroke = [Terrain.PLAIN, Terrain.HILL, Terrain.MOUNTAIN, Terrain.RIVER].includes(tile.terrain) || ["shore", "sea", "estuary"].includes(tile.coastRole);
      drawDiamond(world.x, world.y, terrainBaseColor, 1, !hideTileStroke);
      const terrainAssetKey = terrainAssetKeyForTile(tile);
      if (usesPlainBase) {
        drawTerrainTileImage(images[Terrain.PLAIN], world.x, world.y, Terrain.PLAIN, tile);
      }
      drawTerrainTileImage(images[terrainAssetKey] ?? images[tile.terrain], world.x, world.y, tile.terrain, tile);
      drawPlainGrassDetails(tile, world.x, world.y);
      drawTerrainDetail(tile, world.x, world.y);
    }
  }
  drawHighlandConnections();
  drawMapBoundaryOutline();
  drawMapCoordinateScale();

  state.grid.flat().forEach((tile) => {
    const world = gridToWorld(tile.x, tile.y);
    drawBuildingRoadBase(tile, world.x, world.y);
  });

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const tile = getTile(x, y);
      const world = gridToWorld(x, y);
      drawDisasterOverlay(tile, world.x, world.y);
      drawDisasterHistoryHighlight(tile, world.x, world.y);
      drawProtectionRange(tile, world.x, world.y, protectionContext);

      if (hazardMode !== "none") {
        if (tile.surveyed) {
          const riskValue = hazardMode === "landslide" ? effectiveLandslideRiskForTile(tile) : tile.risks[hazardMode] ?? 0;
          drawDiamond(world.x, world.y, riskColor(hazardMode, riskValue), 1);
        } else {
          drawDiamond(world.x, world.y, "rgba(28, 45, 52, 0.22)", 1);
        }
      }

      if (tile.surveyed) {
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx.beginPath();
        ctx.arc(world.x + 34, world.y - 14, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      drawLockedDisasterApproximation(tile, world.x, world.y);
      drawDisasterOccurrenceAnimationTile(tile, world.x, world.y);

      if ((hoverTile && hoverTile.x === x && hoverTile.y === y) || (selectedTile && selectedTile.x === x && selectedTile.y === y)) {
        drawDiamond(world.x, world.y, selectedTile && selectedTile.x === x && selectedTile.y === y ? "rgba(255,255,255,0.34)" : "rgba(255,255,255,0.18)");
      }
    }
  }

  const cityActivityTime = motionReduced() ? 0 : performance.now();
  drawPopulationActivity(cityActivityTime);

  state.grid.flat()
    .slice()
    .sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x)
    .forEach((tile) => {
      const world = gridToWorld(tile.x, tile.y);
      if (tile.building !== Building.NONE) {
        const useBuildingImage = [Building.RESIDENTIAL, Building.COMMERCIAL, Building.INDUSTRIAL, Building.TOURISM, Building.ECO_PARK, Building.SHELTER, Building.RETAINING_WALL, Building.DETENTION_BASIN, Building.MONITORING_STATION, Building.GREEN_PARK].includes(tile.building);
        const visualAssetKey = buildingVisualAssetKey(tile);
        const completionDrawn = useBuildingImage && drawConstructionCompletionAnimationTile(tile, world.x, world.y);
        const repairDrawn = useBuildingImage && drawRepairCompletionAnimationTile(tile, world.x, world.y);
        const drawn = completionDrawn || repairDrawn || (useBuildingImage && drawTileImage(images[visualAssetKey], world.x, world.y - 2, true, tile.building));
        if (!drawn) drawBuildingMarker(tile, world.x, world.y);
        drawDisasterDamageAnimationTile(tile, world.x, world.y);
        drawBuildingDurabilityIndicator(tile, world.x, world.y);
        drawProtectedTargetMarker(tile, world.x, world.y, protectionContext);
      } else if (hasRuin(tile)) {
        drawRuinFoundation(world.x, world.y);
        drawDisasterDamageAnimationTile(tile, world.x, world.y);
        drawBuildingDurabilityIndicator(tile, world.x, world.y);
      }
      drawCleanupCompletionAnimationTile(tile, world.x, world.y);
    });
  state.grid.flat().forEach((tile) => {
    const world = gridToWorld(tile.x, tile.y);
    drawRecentDisasterImpactForeground(tile, world.x, world.y, recentImpactContext);
    drawOccurredDisasterImpactMarker(tile, world.x, world.y, occurredImpactContext);
    drawBuildSynergyPreviewMarker(tile, world.x, world.y, buildSynergyPreview);
  });
  state.grid.flat().forEach((tile) => {
    const world = gridToWorld(tile.x, tile.y);
    drawDisasterHistoryHighlightForeground(tile, world.x, world.y);
  });
  drawProtectionPlacementHint(protectionContext);
  drawBuildSynergyPreviewLabels(buildSynergyPreview);

  ctx.restore();
  renderGuidanceUi();
}

function hideMapTooltip() {
  ui.mapTooltip.classList.remove("show");
  ui.mapTooltip.setAttribute("aria-hidden", "true");
}

function mapRiskTone(value) {
  if (value >= 0.6) return "high";
  if (value >= 0.3) return "medium";
  return "low";
}

function mapTooltipSynergyHtml(summaries) {
  if (!summaries.length) return "";
  const rows = summaries.map((summary) => {
    const effects = Object.entries(summary.effects)
      .filter(([, value]) => Math.abs(value) >= 0.0001)
      .map(([metric, value]) => `${responseMetricLabels[metric] ?? metric} ${formatSynergyPreviewValue(value)}`)
      .join("、");
    return `<span class="map-tooltip-synergy synergy-${summary.tone}"><strong>${escapeHtml(summary.label)}</strong><small>｜${escapeHtml(effects)}／季</small></span>`;
  }).join("");
  return `<span class="map-tooltip-synergies"><b>已啟用聯動</b>${rows}</span>`;
}

function formatSynergyPreviewValue(value) {
  const normalized = Math.abs(value) < 0.0001 ? 0 : value;
  const magnitude = Number.isInteger(Math.abs(normalized))
    ? `${Math.abs(normalized)}`
    : Math.abs(normalized).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${normalized >= 0 ? "+" : "−"}${magnitude}`;
}

function buildSynergyPreviewHtml(preview) {
  if (!preview) return "";
  const buildingLabel = buildingMeta[preview.building]?.label ?? preview.building;
  if (!preview.valid) {
    return `<span class="map-tooltip-build-preview invalid"><b>${escapeHtml(buildingLabel)}｜無法建造</b><span>${escapeHtml(preview.error)}</span></span>`;
  }
  if (!preview.entries.length) {
    return `<span class="map-tooltip-build-preview empty"><b>${escapeHtml(buildingLabel)}｜建造後聯動</b><span>此處不會形成建築聯動</span></span>`;
  }
  const rows = preview.entries.map((entry) => {
    const affected = entry.affected.map((item) => `${buildingMeta[item.building]?.label ?? item.building}${formatTileCoordinate(item.x, item.y)}`).join("、");
    const effects = Object.entries(entry.effects)
      .filter(([, value]) => value !== 0)
      .map(([metric, value]) => `${responseMetricLabels[metric] ?? metric} ${formatSynergyPreviewValue(value)}`)
      .join("、");
    const result = entry.capped ? "重疊已達上限，新增效果為 0" : `${effects}／季`;
    return `<span class="map-tooltip-build-synergy synergy-${entry.tone}"><strong>${escapeHtml(entry.label)} × ${entry.affected.length}</strong><small>${escapeHtml(affected)}</small><em>${escapeHtml(result)}</em></span>`;
  }).join("");
  return `<span class="map-tooltip-build-preview"><b>${escapeHtml(buildingLabel)}｜建造後聯動</b>${rows}</span>`;
}

function terrainDisplayLabel(tile) {
  if (tile.coastRole === "sea") return "近海地塊";
  if (tile.coastRole === "estuary") return "河口地塊";
  if (tile.coastRole === "shore") return "岸線地塊";
  return `${terrainMeta[tile.terrain].label}地塊`;
}

function mapTooltipBaseHtml(tile, title, terrainLabel) {
  const coordinate = formatTileCoordinate(tile.x, tile.y);
  const facts = [terrainLabel.replace(/地塊$/, ""), `人口 ${tilePopulation(tile)}`];
  if (tile.surveyed) {
    const riskEntries = Object.entries(riskFacilityMeta).map(([key, meta]) => ({
      key,
      label: meta.label,
      value: tile.risks[key] ?? 0,
    }));
    const highest = [...riskEntries].sort((left, right) => right.value - left.value)[0];
    facts.push(`<span class="visually-hidden">最高風險</span><b class="risk-${mapRiskTone(highest.value)}">${highest.label} ${Math.round(highest.value * 100)}％</b>`);
  } else {
    facts.push("未探勘");
  }
  return `<span class="map-tooltip-heading"><strong>${escapeHtml(title)}</strong>${tile.surveyed ? '<span class="map-tooltip-survey-status" title="已探勘"><span class="visually-hidden">已探勘</span></span>' : ""}<span class="map-tooltip-coordinate">座標${coordinate}</span></span>
    <span class="map-tooltip-facts">${facts.map((fact) => `<span>${fact}</span>`).join("")}</span>`;
}

function mapTooltipPopulationHtml(tile) {
  const relocation = currentTurnPopulationRelocationForTile(tile);
  const pressure = tilePopulationPressure(tile);
  if (!relocation.population && !pressure.excess) return "";
  const sourceText = relocation.sources.map((source) => formatTileCoordinate(source.x, source.y)).join("、");
  const relocationRow = relocation.population > 0
    ? `<span class="map-tooltip-population-row relocation"><b>本季遷入</b><strong>+${relocation.population}</strong><small>來自${escapeHtml(sourceText)}</small></span>`
    : "";
  const pressureRow = pressure.excess > 0
    ? `<span class="map-tooltip-population-row pressure pressure-${pressure.tone}"><b>承載壓力</b><strong>${pressure.population}／${pressure.capacity}</strong><small>超載 ${pressure.excess} 人</small></span>`
    : "";
  return `<span class="map-tooltip-population">${relocationRow}${pressureRow}</span>`;
}

function touchBuildPromptHtml(tile) {
  if (!touchBuildMatches(tile)) return "";
  const meta = buildingMeta[pendingTouchBuild.building];
  const cost = buildCostForTile(tile, pendingTouchBuild.building);
  return `<span class="map-tooltip-touch-confirm">
    <strong>預覽：${escapeHtml(meta.label)}｜${cost} 金幣</strong>
    <b>再次點擊此地塊確認建造</b>
  </span>`;
}

function monitoringEventIdentity(record) {
  return [
    record.turn,
    record.disasterKey,
    record.chainId ?? "",
    record.chainRole ?? "primary",
    record.scaleKey ?? "",
    record.variantKey ?? "",
  ].join("|");
}

function activeMonitoringStationsCoveringTile(tile) {
  if (!tile) return [];
  return activeMonitoringStationSnapshots().filter((station) => RULE_MATH.monitoringStationCovers(
    station.x,
    station.y,
    tile.x,
    tile.y,
  ));
}

function monitoringSummaryForTile(tile) {
  const stations = activeMonitoringStationsCoveringTile(tile);
  const stationIds = new Set(stations.map((station) => station.id));
  const events = new Map();
  (state.monitoringRecords ?? []).forEach((record) => {
    if (!stationIds.has(record.stationId)) return;
    const sites = Array.isArray(record.sites) ? record.sites : [];
    const site = sites.find((candidate) => candidate.x === tile.x && candidate.y === tile.y);
    const legacyAffected = !sites.length && (record.affectedTiles ?? []).some((candidate) => (
      candidate.x === tile.x && candidate.y === tile.y
    ));
    const observation = record.observationOnly === true && record.disasterKey === "rain"
      && RULE_MATH.monitoringStationCovers(record.stationX, record.stationY, tile.x, tile.y);
    if (!site && !legacyAffected && !observation) return;
    const identity = monitoringEventIdentity(record);
    let event = events.get(identity);
    if (!event) {
      event = {
        disasterKey: record.disasterKey,
        type: record.type,
        variantLabel: record.variantLabel ?? record.type,
        scaleKey: record.scaleKey ?? null,
        scaleLabel: record.scaleLabel ?? "",
        chainId: record.chainId ?? null,
        chainRole: record.chainRole ?? "primary",
        turn: Math.max(0, Math.round(Number(record.turn) || 0)),
        year: Math.max(1, Math.round(Number(record.year) || 1)),
        season: record.season ?? "",
        observationOnly: observation,
        damage: null,
        populationLoss: null,
      };
      events.set(identity, event);
    }
    if (!site) return;
    if (site.damage !== null && site.damage !== undefined && Number.isFinite(Number(site.damage))) {
      event.damage = Math.max(event.damage ?? 0, Math.max(0, Math.round(Number(site.damage))));
    }
    if (site.populationLoss !== null && site.populationLoss !== undefined && Number.isFinite(Number(site.populationLoss))) {
      event.populationLoss = Math.max(event.populationLoss ?? 0, Math.max(0, Math.round(Number(site.populationLoss))));
    }
  });

  const records = [...events.values()].map((event) => {
    const definition = disasterDefinitions.find((candidate) => candidate.key === event.disasterKey);
    const variantLabel = normalizeDisasterDisplayText(event.variantLabel);
    const label = event.observationOnly
      ? "豪雨觀測"
      : ["earthquake", "typhoon"].includes(event.disasterKey)
        ? variantLabel || definition?.type || event.type || "未知災害"
        : definition?.type ?? event.type ?? "未知災害";
    return {
      key: event.disasterKey ?? event.type ?? "unknown",
      label,
      turn: event.turn,
      year: event.year,
      season: event.season,
      scaleKey: event.scaleKey,
      scaleLabel: event.scaleLabel,
      chainId: event.chainId,
      chainRole: event.chainRole,
      observationOnly: event.observationOnly,
      damage: event.damage,
      populationLoss: event.populationLoss,
    };
  }).sort((left, right) => (
    right.turn - left.turn
    || Number(right.chainRole === "secondary") - Number(left.chainRole === "secondary")
  ));
  return {
    stationCount: stations.length,
    eventCount: events.size,
    observationCount: records.filter((record) => record.observationOnly).length,
    damageEventCount: records.filter((record) => !record.observationOnly).length,
    records,
  };
}

function monitoringAreaTooltipHtml(tile) {
  const summary = monitoringSummaryForTile(tile);
  if (!summary.stationCount) return "";
  const heading = `<b>地塊監測｜${summary.stationCount} 座站・${summary.observationCount} 次觀測・${summary.damageEventCount} 次受災</b>`;
  if (!summary.eventCount) {
    return `<span class="map-tooltip-monitoring">${heading}<span>此地塊尚無觀測或災害損失紀錄</span></span>`;
  }
  const visibleRecords = summary.records.slice(0, 6);
  const hiddenCount = Math.max(0, summary.records.length - visibleRecords.length);
  const rows = visibleRecords.map((record) => `<tr>
    <th scope="row">第 ${record.year} 年 ${escapeHtml(record.season)}</th>
    <td>${escapeHtml(record.label)}</td>
    <td>${record.damage > 0 ? `−${record.damage}` : "—"}</td>
    <td>${record.populationLoss > 0 ? `−${record.populationLoss}` : "—"}</td>
  </tr>`).join("");
  return `<span class="map-tooltip-monitoring">${heading}<table class="map-tooltip-monitoring-table">
    <thead><tr><th>時間</th><th>災害</th><th>耐久</th><th>人口</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>${hiddenCount ? `<small class="map-tooltip-monitoring-more">另有 ${hiddenCount} 筆較早紀錄</small>` : ""}</span>`;
}

function positionMapTooltip(tile) {
  const stageRect = canvas.parentElement.getBoundingClientRect();
  const canvasRect = canvas.getBoundingClientRect();
  const viewport = mapSafeViewport();
  const mapTop = Math.max(canvasRect.top - stageRect.top + 4, viewport.top);
  const world = gridToWorld(tile.x, tile.y);
  const centerX = canvasRect.left - stageRect.left + camera.offsetX + world.x * camera.zoom;
  const centerY = canvasRect.top - stageRect.top + camera.offsetY + world.y * camera.zoom;
  const halfWidth = TILE_W * camera.zoom / 2;
  const halfHeight = TILE_H * camera.zoom / 2;
  const tooltipWidth = ui.mapTooltip.offsetWidth;
  const tooltipHeight = ui.mapTooltip.offsetHeight;
  const right = centerX + halfWidth + 10;
  const left = centerX - halfWidth - tooltipWidth - 10;
  const preferredLeft = right + tooltipWidth + 4 <= viewport.right ? right : left;
  const above = centerY - halfHeight - tooltipHeight - 10;
  const below = centerY + halfHeight + 10;
  const preferredTop = above >= mapTop ? above : below;
  ui.mapTooltip.style.left = `${clamp(preferredLeft, viewport.left + 4, Math.max(viewport.left + 4, viewport.right - tooltipWidth - 4))}px`;
  ui.mapTooltip.style.top = `${clamp(preferredTop, mapTop, Math.max(mapTop, viewport.bottom - tooltipHeight - 4))}px`;
}

function updateMapTooltip(tile) {
  if (!tile || mapDrag.pointerId !== null) {
    hideMapTooltip();
    return;
  }
  const terrainLabel = terrainDisplayLabel(tile);
  const ruined = hasRuin(tile);
  const title = ruined
    ? "殘破地基"
    : tile.building === Building.NONE
      ? terrainLabel
    : `${buildingMeta[tile.building].label}${RULES.upgrades.supportedBuildings.includes(tile.building) ? `｜Lv${RULE_MATH.buildingLevel(tile.level)}` : ""}`;
  const toolActive = Boolean(selectedBuild || selectedSurvey || repairMode || demolishMode || cleanupMode || upgradeMode);
  const synergySummaries = toolActive || tile.building === Building.NONE ? [] : activeAdjacencySynergySummariesForTile(tile);
  const synergyHtml = mapTooltipSynergyHtml(synergySummaries);
  const buildSynergyPreview = selectedBuild && !selectedSurvey && !repairMode && !demolishMode && !cleanupMode && !upgradeMode
    ? buildSynergyPreviewForTile(tile, selectedBuild)
    : null;
  const buildSynergyPreviewSection = buildSynergyPreviewHtml(buildSynergyPreview);
  const touchPrompt = touchBuildPromptHtml(tile);
  const cleanupPrompt = cleanupMode && ruined
    ? `<span class="map-tooltip-mission"><b>清理廢墟</b><span>清理費 ${RUIN_CLEANUP_COST} 金幣</span></span>`
    : "";
  const monitoringRecordsHtml = toolActive ? "" : monitoringAreaTooltipHtml(tile);
  const populationHtml = toolActive ? "" : mapTooltipPopulationHtml(tile);
  ui.mapTooltip.classList.toggle("surveyed", tile.surveyed);
  ui.mapTooltip.classList.toggle("touch-confirm", Boolean(touchPrompt));
  ui.mapTooltip.classList.toggle("has-synergy", synergySummaries.length > 0);
  ui.mapTooltip.classList.toggle("has-build-synergy-preview", Boolean(buildSynergyPreviewSection));
  ui.mapTooltip.classList.toggle("has-monitoring-records", Boolean(monitoringRecordsHtml));
  const tileContent = mapTooltipBaseHtml(tile, title, terrainLabel);
  ui.mapTooltip.innerHTML = `${tileContent}${synergyHtml}${populationHtml}${monitoringRecordsHtml}${cleanupPrompt}${buildSynergyPreviewSection}${touchPrompt}`;
  positionMapTooltip(tile);
  ui.mapTooltip.classList.add("show");
  ui.mapTooltip.setAttribute("aria-hidden", "false");
}

function setupBuildButtons() {
  hideBuildTooltip();
  ui.buildButtons.innerHTML = "";
  ui.worksToolButtons.innerHTML = "";
  sortedBuildingEntries().forEach(([type, meta], orderIndex) => {
    const supportsUpgrade = RULES.upgrades.supportedBuildings.includes(type);
    const previewLevel = supportsUpgrade ? (buildCardPreviewLevels.get(type) ?? 1) : 1;
    const button = document.createElement("button");
    button.type = "button";
    const categoryClass = supportsUpgrade
      ? " category-development"
      : type === Building.ECO_PARK
        ? " category-conservation"
        : " category-disaster";
    button.className = `build-button build-list-item${supportsUpgrade ? " has-level-preview" : ""}${categoryClass}`;
    button.dataset.type = type;
    button.style.setProperty("--build-category-color", buildingVisualStyles[type]?.typeColor ?? "#71858a");
    button.setAttribute("aria-describedby", "buildTooltip");
    const previewEffects = buildingPreviewEffects(type, previewLevel);
    const typeLabel = disasterFacilities.includes(type)
      ? '<small class="build-list-type">公共防災設施</small>'
      : type === Building.ECO_PARK
        ? '<small class="build-list-type">環境保育設施</small>'
        : "";
    button.setAttribute("aria-label", buildTableRowAriaLabel(type, previewEffects, previewLevel));
    button.innerHTML = `
      <span class="build-card-title">
        <span class="build-list-heading"><strong class="build-list-name">${escapeHtml(meta.label)}${supportsUpgrade ? `<span class="build-level-badge">Lv${previewLevel}</span>` : ""}</strong>${typeLabel}</span>
        <span class="build-table-cost"><b>${eventCostFor(type)}<small> 金幣</small></b></span>
      </span>
      <span class="build-list-summary">${buildListMetricSummary(previewEffects, { oneDecimal: previewLevel > 1, includeZero: true })}</span>
      <span class="selected-mark" aria-hidden="true">✓</span>`;
    button.addEventListener("click", () => {
      hideBuildTooltip();
      clearTouchBuildPreview();
      const isSameSelection = selectedBuild === type && !selectedSurvey && !repairMode && !demolishMode && !cleanupMode && !upgradeMode;
      selectedBuild = isSameSelection ? null : type;
      selectedSurvey = "";
      repairMode = false;
      demolishMode = false;
      cleanupMode = false;
      upgradeMode = false;
      updateBuildButtons();
      updateSurveyButtons();
      renderMaintenancePanel();
      render();
    });
    button.addEventListener("mouseenter", (event) => showBuildingTooltip(event, type));
    button.addEventListener("mousemove", positionBuildTooltip);
    button.addEventListener("mouseleave", hideBuildTooltip);
    button.addEventListener("focus", () => showBuildingTooltipForElement(button, type));
    button.addEventListener("blur", hideBuildTooltip);
    if (supportsUpgrade) {
      const shell = document.createElement("div");
      shell.className = "build-card-shell";
      shell.dataset.type = type;
      shell.dataset.originalOrder = String(orderIndex);
      shell.appendChild(button);
      const levelControls = document.createElement("div");
      levelControls.className = "build-level-preview-controls";
      levelControls.setAttribute("role", "group");
      levelControls.setAttribute("aria-label", `${meta.label}效果預覽等級`);
      levelControls.innerHTML = [1, 2, 3].map((level) => `
        <button type="button" class="build-level-preview-button${previewLevel === level ? " active" : ""}"
          data-preview-level="${level}" aria-pressed="${previewLevel === level}"
          aria-label="預覽${escapeHtml(meta.label)} Lv${level} 效果">${level}</button>`).join("");
      levelControls.addEventListener("click", (event) => {
        const levelButton = event.target.closest(".build-level-preview-button");
        if (!levelButton) return;
        event.stopPropagation();
        renderBuildCardPreview(shell, type, Number(levelButton.dataset.previewLevel));
      });
      levelControls.addEventListener("mouseenter", (event) => showBuildingTooltip(event, type));
      levelControls.addEventListener("mousemove", positionBuildTooltip);
      levelControls.addEventListener("mouseleave", hideBuildTooltip);
      levelControls.addEventListener("focusin", () => showBuildingTooltipForElement(levelControls, type));
      levelControls.addEventListener("focusout", (event) => {
        if (!shell.contains(event.relatedTarget)) hideBuildTooltip();
      });
      shell.appendChild(levelControls);
      ui.buildButtons.appendChild(shell);
    } else {
      button.dataset.originalOrder = String(orderIndex);
      ui.buildButtons.appendChild(button);
    }
  });
  const upgradeButton = document.createElement("button");
  upgradeButton.type = "button";
  upgradeButton.className = "build-button upgrade-button";
  upgradeButton.dataset.action = "upgrade";
  upgradeButton.setAttribute("aria-describedby", "buildTooltip");
  upgradeButton.innerHTML = `
    <span class="works-tool-heading"><span class="works-tool-icon upgrade" aria-hidden="true"></span><strong>升級建築</strong><b class="works-inline-cost">｜${state.turn >= RULES.upgrades.unlockTurn ? "依建築收費" : "第 3 年開放"}</b></span>
    <small class="works-tool-description">提升等級與每季效果</small>
    <span class="selected-mark" aria-hidden="true">✓</span>`;
  upgradeButton.disabled = state.turn < RULES.upgrades.unlockTurn;
  upgradeButton.addEventListener("click", () => {
    clearTouchBuildPreview();
    const wasActive = upgradeMode;
    selectedBuild = null;
    selectedSurvey = "";
    repairMode = false;
    demolishMode = false;
    cleanupMode = false;
    upgradeMode = !wasActive;
    updateBuildButtons();
    updateSurveyButtons();
    render();
  });
  upgradeButton.addEventListener("mouseenter", (event) => {
    if (tooltipHoverSuperseded(event)) return;
    ui.buildTooltip.innerHTML = toolTooltipHtml("升級建築", state.turn >= RULES.upgrades.unlockTurn ? "已開放" : "第 9 季開放", [
      { label: "對象", value: "住宅、商業、工業、觀光", tone: "neutral" },
      { label: "前提", value: "耐久度 100", tone: "neutral" },
      { label: "每季效果", value: "Lv2 130％｜Lv3 160％", tone: "positive" },
      { label: "事件與聯動", value: "不套用等級倍率", tone: "neutral" },
    ]);
    ui.buildTooltip.classList.add("show");
    ui.buildTooltip.setAttribute("aria-hidden", "false");
    positionBuildTooltip(event);
  });
  upgradeButton.addEventListener("mousemove", positionBuildTooltip);
  upgradeButton.addEventListener("mouseleave", hideBuildTooltip);
  upgradeButton.addEventListener("focus", () => {
    ui.buildTooltip.innerHTML = toolTooltipHtml("升級建築", state.turn >= RULES.upgrades.unlockTurn ? "已開放" : "第 9 季開放", [
      { label: "對象", value: "住宅、商業、工業、觀光", tone: "neutral" },
      { label: "前提", value: "耐久度 100", tone: "neutral" },
      { label: "每季效果", value: "Lv2 130％｜Lv3 160％", tone: "positive" },
      { label: "事件與聯動", value: "不套用等級倍率", tone: "neutral" },
    ]);
    ui.buildTooltip.classList.add("show");
    ui.buildTooltip.setAttribute("aria-hidden", "false");
    positionTooltipByElement(upgradeButton);
  });
  upgradeButton.addEventListener("blur", hideBuildTooltip);
  ui.worksToolButtons.appendChild(upgradeButton);
  const repairButton = document.createElement("button");
  repairButton.type = "button";
  repairButton.className = "build-button repair-button";
  repairButton.dataset.action = "repair";
  repairButton.setAttribute("aria-describedby", "buildTooltip");
  repairButton.innerHTML = `
    <span class="works-tool-heading"><span class="works-tool-icon repair" aria-hidden="true"></span><strong>修復建築</strong><b class="works-inline-cost">｜動態收費</b></span>
    <small class="works-tool-description">恢復建築耐久度</small>
    <span class="selected-mark" aria-hidden="true">✓</span>`;
  repairButton.addEventListener("click", () => {
    clearTouchBuildPreview();
    const wasActive = repairMode;
    selectedBuild = null;
    repairMode = !wasActive;
    demolishMode = false;
    cleanupMode = false;
    upgradeMode = false;
    selectedSurvey = "";
    updateBuildButtons();
    updateSurveyButtons();
    renderMaintenancePanel();
    render();
  });
  repairButton.addEventListener("mouseenter", (event) => showRepairTooltip(event));
  repairButton.addEventListener("focus", () => showRepairTooltipForElement(repairButton));
  repairButton.addEventListener("mousemove", positionBuildTooltip);
  repairButton.addEventListener("mouseleave", hideBuildTooltip);
  repairButton.addEventListener("blur", hideBuildTooltip);
  ui.worksToolButtons.appendChild(repairButton);
  const demolishButton = document.createElement("button");
  demolishButton.type = "button";
  demolishButton.className = "build-button demolish-button";
  demolishButton.dataset.action = "demolish";
  demolishButton.setAttribute("aria-describedby", "buildTooltip");
  demolishButton.innerHTML = `
    <span class="works-tool-heading"><span class="works-tool-icon demolish" aria-hidden="true"></span><strong>拆除建築</strong><b class="works-inline-cost">｜${DEMOLITION_COST} 金幣</b></span>
    <small class="works-tool-description">移除既有建築</small>
    <span class="selected-mark" aria-hidden="true">✓</span>`;
  demolishButton.addEventListener("click", () => {
    clearTouchBuildPreview();
    const wasActive = demolishMode;
    selectedBuild = null;
    demolishMode = !wasActive;
    repairMode = false;
    cleanupMode = false;
    upgradeMode = false;
    selectedSurvey = "";
    updateBuildButtons();
    updateSurveyButtons();
    renderMaintenancePanel();
    render();
  });
  demolishButton.addEventListener("mouseenter", (event) => showDemolishTooltip(event));
  demolishButton.addEventListener("focus", () => showDemolishTooltipForElement(demolishButton));
  demolishButton.addEventListener("mousemove", positionBuildTooltip);
  demolishButton.addEventListener("mouseleave", hideBuildTooltip);
  demolishButton.addEventListener("blur", hideBuildTooltip);
  ui.worksToolButtons.appendChild(demolishButton);
  const cleanupButton = document.createElement("button");
  cleanupButton.type = "button";
  cleanupButton.className = "build-button cleanup-button";
  cleanupButton.dataset.action = "cleanup";
  cleanupButton.setAttribute("aria-describedby", "buildTooltip");
  cleanupButton.innerHTML = `
    <span class="works-tool-heading"><span class="works-tool-icon cleanup" aria-hidden="true"></span><strong>清理廢墟</strong><b class="works-inline-cost">｜${RUIN_CLEANUP_COST} 金幣</b></span>
    <small class="works-tool-description">恢復為可建造空地</small>
    <span class="selected-mark" aria-hidden="true">✓</span>`;
  cleanupButton.addEventListener("click", () => {
    clearTouchBuildPreview();
    const wasActive = cleanupMode;
    selectedBuild = null;
    cleanupMode = !wasActive;
    repairMode = false;
    demolishMode = false;
    upgradeMode = false;
    selectedSurvey = "";
    updateBuildButtons();
    updateSurveyButtons();
    renderMaintenancePanel();
    render();
  });
  cleanupButton.addEventListener("mouseenter", showCleanupTooltip);
  cleanupButton.addEventListener("focus", () => showCleanupTooltipForElement(cleanupButton));
  cleanupButton.addEventListener("mousemove", positionBuildTooltip);
  cleanupButton.addEventListener("mouseleave", hideBuildTooltip);
  cleanupButton.addEventListener("blur", hideBuildTooltip);
  ui.worksToolButtons.appendChild(cleanupButton);
  setupHorizontalCardScroll();
  updateBuildButtons();
}

function buildingCardImageSrc(type) {
  const path = buildingCardImagePaths[type] ?? "";
  return buildingCardImageSrcFromPath(path);
}

function buildingCardPreviewImageSrc(type, level = 1) {
  const normalizedLevel = RULE_MATH.buildingLevel(level);
  const path = normalizedLevel > 1
    ? buildingCardUpgradeImagePaths[type]?.[normalizedLevel]
    : buildingCardImagePaths[type];
  return buildingCardImageSrcFromPath(path ?? buildingCardImagePaths[type] ?? "");
}

function buildingPreviewEffects(type, level = 1) {
  const effects = buildingTurnEffects[type] ?? disasterFacilityEffects[type] ?? {};
  if (!RULES.upgrades.supportedBuildings.includes(type)) return effects;
  const multiplier = RULE_MATH.upgradeEffectMultiplier(level);
  return Object.fromEntries(Object.entries(effects).map(([key, value]) => [key, (Number(value) || 0) * multiplier]));
}

function renderBuildCardPreview(shell, type, level) {
  const normalizedLevel = RULE_MATH.buildingLevel(level);
  buildCardPreviewLevels.set(type, normalizedLevel);
  shell.dataset.previewLevel = String(normalizedLevel);
  const button = shell.querySelector(".build-button");
  const summary = button?.querySelector(".build-list-summary");
  const levelBadge = button?.querySelector(".build-level-badge");
  const previewEffects = buildingPreviewEffects(type, normalizedLevel);
  if (summary) summary.innerHTML = buildListMetricSummary(previewEffects, { oneDecimal: normalizedLevel > 1, includeZero: true });
  if (levelBadge) levelBadge.textContent = `Lv${normalizedLevel}`;
  if (button) button.setAttribute("aria-label", buildTableRowAriaLabel(type, previewEffects, normalizedLevel));
  shell.querySelectorAll(".build-level-preview-button").forEach((levelButton) => {
    const active = Number(levelButton.dataset.previewLevel) === normalizedLevel;
    levelButton.classList.toggle("active", active);
    levelButton.setAttribute("aria-pressed", String(active));
  });
  if (ui.buildTooltip.dataset.buildingType === type && ui.buildTooltip.classList.contains("show")) {
    ui.buildTooltip.innerHTML = buildingTooltipHtml(type, normalizedLevel);
    clampBuildTooltipToViewport();
  }
  sortBuildTableRows({ keepVisible: shell });
}

function buildingSortValue(type, sortKey = buildTableSort.key) {
  if (sortKey === "cost") return eventCostFor(type);
  if (sortKey === "maintenance") return isDisasterFacility(type) ? BASE_FACILITY_MAINTENANCE : 0;
  const level = RULES.upgrades.supportedBuildings.includes(type) ? (buildCardPreviewLevels.get(type) ?? 1) : 1;
  return Number(buildingPreviewEffects(type, level)[sortKey]) || 0;
}

function sortedBuildingEntries() {
  const entries = Object.entries(buildingMeta);
  const originalOrder = new Map(entries.map(([type], index) => [type, index]));
  const { key: sortKey, direction } = buildTableSort;
  if (sortKey === "default") return entries;
  return entries.sort(([leftType], [rightType]) => {
    const difference = (buildingSortValue(leftType, sortKey) - buildingSortValue(rightType, sortKey))
      * (direction === "ascending" ? 1 : -1);
    return difference || originalOrder.get(leftType) - originalOrder.get(rightType);
  });
}

function updateBuildSortHeaders() {
  ui.buildSortButtons.forEach((button) => {
    const key = button.dataset.buildSort;
    const active = key === buildTableSort.key && key !== "default";
    const header = button.closest('[role="columnheader"]');
    const direction = active ? buildTableSort.direction : "none";
    header?.setAttribute("aria-sort", direction);
    button.classList.toggle("active", active);
    const directionLabel = button.querySelector(".build-sort-direction");
    if (directionLabel) directionLabel.textContent = active ? (direction === "ascending" ? "▲" : "▼") : "";
  });
}

function setBuildTableSort(sortKey) {
  if (sortKey === "default") {
    buildTableSort.key = "default";
    buildTableSort.direction = null;
  } else if (buildTableSort.key === sortKey) {
    buildTableSort.direction = buildTableSort.direction === "ascending" ? "descending" : "ascending";
  } else {
    buildTableSort.key = sortKey;
    buildTableSort.direction = sortKey === "cost" ? "ascending" : "descending";
  }
  sortBuildTableRows();
}

function restoreBuildTableScroll(scrollTop, keepVisible = null) {
  const scroller = ui.buildButtons;
  const maxScrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  scroller.scrollTop = Math.min(Math.max(0, scrollTop), maxScrollTop);
  if (!keepVisible?.isConnected) return scroller.scrollTop;
  const scrollerRect = scroller.getBoundingClientRect();
  const rowRect = keepVisible.getBoundingClientRect();
  if (rowRect.top < scrollerRect.top) scroller.scrollTop += rowRect.top - scrollerRect.top;
  if (rowRect.bottom > scrollerRect.bottom) scroller.scrollTop += rowRect.bottom - scrollerRect.bottom;
  return scroller.scrollTop;
}

function sortBuildTableRows({ keepVisible = null } = {}) {
  if (!ui.buildButtons) return;
  const previousScrollTop = ui.buildButtons.scrollTop;
  const revision = ++buildTableSortRevision;
  const order = new Map(sortedBuildingEntries().map(([type], index) => [type, index]));
  [...ui.buildButtons.children]
    .sort((left, right) => (order.get(left.dataset.type) ?? 99) - (order.get(right.dataset.type) ?? 99))
    .forEach((row) => ui.buildButtons.appendChild(row));
  const restoredScrollTop = restoreBuildTableScroll(previousScrollTop, keepVisible);
  requestAnimationFrame(() => {
    if (revision !== buildTableSortRevision) return;
    restoreBuildTableScroll(restoredScrollTop, keepVisible);
  });
  updateBuildSortHeaders();
}

function buildTableMetrics(effects) {
  return [
    ["財政", effects.fiscal ?? 0, "fiscal"],
    ["人口", effects.population ?? 0, "population"],
    ["安全", effects.safety ?? 0, "safety"],
    ["生態", effects.environment ?? 0, "environment"],
    ["滿意", effects.satisfaction ?? 0, "satisfaction"],
  ];
}

function buildTableRowAriaLabel(type, effects, level = 1) {
  const meta = buildingMeta[type];
  const levelText = RULES.upgrades.supportedBuildings.includes(type) ? `，Lv${RULE_MATH.buildingLevel(level)}` : "";
  const values = buildTableMetrics(effects).map(([label, rawValue]) => {
    const value = Number(rawValue) || 0;
    const display = RULE_MATH.buildingLevel(level) > 1 ? signedUpgradeValue(value) : value === 0 ? "0" : signed(value);
    return `${label} ${display}`;
  }).join("，");
  const maintenanceText = isDisasterFacility(type)
    ? `基礎維護費 ${formatMaintenanceValue(BASE_FACILITY_MAINTENANCE)} 金幣每季，同類鄰近時增加`
    : "無每季維護費";
  return `${meta.label}${levelText}，成本 ${eventCostFor(type)} 金幣，${maintenanceText}，${values}`;
}

function buildListMetricSummary(effects, { oneDecimal = false, includeZero = false } = {}) {
  const metrics = buildTableMetrics(effects);
  return metrics
    .filter(([, rawValue]) => includeZero || Math.abs(Number(rawValue) || 0) > 0.0001)
    .map(([label, rawValue, key]) => {
      const value = Number(rawValue) || 0;
      const tone = value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
      const display = value === 0 ? "—" : oneDecimal ? signedUpgradeValue(value) : signed(value);
      return `<span class="build-list-metric ${tone}" data-metric="${key}" data-value="${value}" title="${label} ${display}" aria-label="${label} ${display}">
        <b class="metric-value">${display}</b>
      </span>`;
    })
    .join("");
}

function contextBuildingSummaryHtml(type) {
  const effects = buildingPreviewEffects(type, 1);
  const label = disasterFacilities.includes(type) ? "建造效果" : "每季效果";
  const metrics = buildTableMetrics(effects)
    .filter(([, rawValue]) => Math.abs(Number(rawValue) || 0) > 0.0001)
    .map(([metricLabel, rawValue, key]) => {
      const value = Number(rawValue) || 0;
      const tone = value > 0 ? "positive" : "negative";
      const display = signed(value);
      return `<span class="context-building-metric ${tone}" aria-label="${metricLabel} ${display}">
        <span class="metric-icon simple-icon ${key}-icon" aria-hidden="true"><span class="icon-glyph"></span></span>
        <span>${escapeHtml(metricLabel)}</span><b>${display}</b>
      </span>`;
    })
    .join("");
  return `<strong class="context-building-summary-label">${label}</strong>${metrics}`;
}

function setupBuildingCardImageFallback(image, type) {
  const fallbackPath = buildingCardFallbackImagePaths[type];
  if (!image || !fallbackPath) return;
  image.addEventListener("error", () => {
    image.src = buildingCardImageSrcFromPath(fallbackPath);
  }, { once: true });
}

function buildingCardImageSrcFromPath(path) {
  if (!path) return "";
  if (window.location.pathname.includes("/web/")) {
    return path.startsWith("web/") ? path.slice(4) : `../${path}`;
  }
  return path;
}

function buildMetricRows(effects, { oneDecimal = false } = {}) {
  const metrics = [
    ["財政", effects.fiscal ?? 0, "fiscal"],
    ["人口", effects.population ?? 0, "population"],
    ["安全", effects.safety ?? 0, "safety"],
    ["生態", effects.environment ?? 0, "environment"],
    ["滿意", effects.satisfaction ?? 0, "satisfaction"],
  ];
  return metrics.map(([label, rawValue, key]) => {
    const value = clamp(Number(rawValue) || 0, -10, 10);
    const width = Math.abs(value) * 5;
    const side = value < 0 ? "negative" : value > 0 ? "positive" : "zero";
    return `<span class="metric-row ${side}" data-metric="${key}">
      <span class="metric-label"><span class="metric-icon simple-icon ${key}-icon" aria-hidden="true"><span class="icon-glyph"></span></span>${label}</span>
      <span class="metric-track"><span class="metric-fill" style="width:${width}%"></span></span>
      <span class="metric-value">${oneDecimal ? signedUpgradeValue(value) : value === 0 ? "0" : signed(value)}</span>
    </span>`;
  }).join("");
}

function buildCardBadgeHtml(type, effectBadgeKeys) {
  const protectionBadges = facilityBadges[type];
  if (protectionBadges) {
    return protectionBadges
      .map((key) => `<img src="${badgeImageSrc(key)}" alt="${escapeHtml(badgeMeta[key].label)}" title="${escapeHtml(badgeMeta[key].label)}">`)
      .join("");
  }

  return effectBadgeKeys.map((key) => {
    const iconMeta = effectBadgeIconMeta[key];
    if (!iconMeta) return "";
    const label = escapeHtml(badgeMeta[key].label);
    return `<span class="metric-icon simple-icon card-effect-icon ${iconMeta.metric}-icon ${iconMeta.direction}" title="${label}" aria-label="${label}"><span class="icon-glyph" aria-hidden="true"></span></span>`;
  }).join("");
}

function effectBadgesForEffects(effects) {
  return Object.entries(effectBadgeByMetric).reduce((keys, [metric, badgePair]) => {
    const value = Number(effects[metric]) || 0;
    if (value > 0) keys.push(badgePair.positive);
    if (value < 0) keys.push(badgePair.negative);
    return keys;
  }, []);
}

function setupHorizontalCardScroll() {
  [ui.buildButtons].forEach((scroller) => {
    if (scroller.dataset.horizontalScrollReady) return;
    scroller.dataset.horizontalScrollReady = "true";
    scroller.addEventListener("wheel", (event) => {
      const axis = scrollerAxis(scroller);
      if (axis === "y") return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      scroller.scrollBy({ left: event.deltaY, behavior: "auto" });
    }, { passive: false });
    setupHorizontalDrag(scroller);
  });
}

function stopScrollerMotion(scroller) {
  const state = scrollerMotion.get(scroller);
  if (state?.frame !== null) window.cancelAnimationFrame(state.frame);
  if (state) state.frame = null;
}

function scrollerAxis(scroller) {
  const horizontalRange = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  const verticalRange = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  return verticalRange > horizontalRange ? "y" : "x";
}

function startScrollerInertia(scroller, releaseVelocity, axis = scrollerAxis(scroller)) {
  const state = scrollerMotion.get(scroller);
  if (!state) return;
  stopScrollerMotion(scroller);
  const scrollKey = axis === "y" ? "scrollTop" : "scrollLeft";
  const maxScroll = axis === "y"
    ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    : Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  if (motionReduced() || maxScroll <= 0) {
    scroller[scrollKey] = clamp(scroller[scrollKey], 0, maxScroll);
    return;
  }
  let velocity = clamp(releaseVelocity, -2200, 2200) / 1000;
  const projected = scroller[scrollKey] - clamp(projectVelocity(releaseVelocity), -420, 420);
  const target = clamp(projected, 0, maxScroll);
  let lastTime = performance.now();
  const step = (time) => {
    const deltaTime = clamp(time - lastTime, 8, 32);
    lastTime = time;
    velocity = velocity * Math.pow(0.88, deltaTime / 16.67)
      - (target - scroller[scrollKey]) * 0.00038 * deltaTime;
    scroller[scrollKey] -= velocity * deltaTime;
    const distance = target - scroller[scrollKey];
    if (Math.abs(velocity) < 0.012 && Math.abs(distance) < 0.7) {
      scroller[scrollKey] = target;
      state.frame = null;
      return;
    }
    state.frame = window.requestAnimationFrame(step);
  };
  state.frame = window.requestAnimationFrame(step);
}

function setupHorizontalDrag(scroller) {
  if (scroller.dataset.pointerDragReady) return;
  scroller.dataset.pointerDragReady = "true";
  const state = {
    pointerId: null,
    startX: 0,
    startY: 0,
    startScroll: 0,
    axis: "x",
    dragging: false,
    suppressClick: false,
    history: [],
    frame: null,
  };
  scrollerMotion.set(scroller, state);

  scroller.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stopScrollerMotion(scroller);
    state.pointerId = event.pointerId;
    state.axis = scrollerAxis(scroller);
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.startScroll = state.axis === "y" ? scroller.scrollTop : scroller.scrollLeft;
    state.dragging = false;
    state.history = [{ x: event.clientX, y: event.clientY, time: event.timeStamp || performance.now() }];
  });

  scroller.addEventListener("pointermove", (event) => {
    if (state.pointerId !== event.pointerId) return;
    const coordinate = state.axis === "y" ? event.clientY : event.clientX;
    const movement = coordinate - (state.axis === "y" ? state.startY : state.startX);
    if (!state.dragging && Math.abs(movement) < 10) return;
    if (!state.dragging) {
      state.dragging = true;
      scroller.classList.add("is-dragging");
      scroller.setPointerCapture?.(event.pointerId);
      hideBuildTooltip();
    }
    const maxScroll = state.axis === "y"
      ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
      : Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const rawScroll = state.startScroll - movement;
    const viewportSize = state.axis === "y" ? scroller.clientHeight : scroller.clientWidth;
    const nextScroll = rawScroll < 0
      ? rubberBand(rawScroll, 0, maxScroll, viewportSize)
      : rawScroll > maxScroll
        ? rubberBand(rawScroll, 0, maxScroll, viewportSize)
        : rawScroll;
    if (state.axis === "y") scroller.scrollTop = nextScroll;
    else scroller.scrollLeft = nextScroll;
    const time = event.timeStamp || performance.now();
    state.history.push({ x: event.clientX, y: event.clientY, time });
    state.history = state.history.filter((sample) => time - sample.time <= 110).slice(-8);
  });

  const finish = (event) => {
    if (state.pointerId !== event.pointerId) return;
    const wasDragging = state.dragging;
    const velocity = recentVelocity(state.history, state.axis);
    if (scroller.hasPointerCapture?.(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
    state.pointerId = null;
    state.dragging = false;
    state.history = [];
    scroller.classList.remove("is-dragging");
    if (wasDragging) {
      state.suppressClick = true;
      window.setTimeout(() => { state.suppressClick = false; }, 180);
      if (event.type !== "pointercancel") startScrollerInertia(scroller, velocity, state.axis);
    }
  };
  scroller.addEventListener("pointerup", finish);
  scroller.addEventListener("pointercancel", finish);
  scroller.addEventListener("click", (event) => {
    if (!state.suppressClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

function updateBuildButtons() {
  document.querySelectorAll(".build-button").forEach((button) => {
    const isRepair = button.dataset.action === "repair";
    const isDemolish = button.dataset.action === "demolish";
    const isCleanup = button.dataset.action === "cleanup";
    const isUpgrade = button.dataset.action === "upgrade";
    const isActive = repairMode
      ? isRepair
      : demolishMode
        ? isDemolish
        : cleanupMode
          ? isCleanup
          : upgradeMode
            ? isUpgrade
            : !selectedSurvey && button.dataset.type === selectedBuild;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function clearBuildSelection() {
  clearTouchBuildPreview();
  selectedBuild = null;
  upgradeMode = false;
  updateBuildButtons();
  renderMaintenancePanel();
}

function setupSurveyButtons() {
  ui.surveyButtons.innerHTML = "";
  Object.entries(surveyOptions).forEach(([type, option]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "survey-button";
    button.dataset.type = type;
    const gridSize = type === "small" ? 1 : type === "medium" ? 2 : type === "large" ? 3 : 4;
    const crossCount = gridSize * gridSize;
    const rangeIcon = Array.from({ length: crossCount }, () => "<i>×</i>").join("");
    const displayLabel = type === "full" ? option.label : option.label.replace("調查", "");
    const free = type === "medium" && state.story.freeMediumSurveys > 0;
    const locked = state.turn < (option.unlockTurn ?? 1);
    button.disabled = locked;
    button.setAttribute("aria-label", `${option.label}，${locked ? "第 3 年開放" : free ? "本次免費" : `${option.cost} 金幣`}，${option.description}`);
    button.innerHTML = `
      <span class="survey-tool-heading"><span class="survey-range-icon range-${gridSize}" data-grid-size="${gridSize}" data-cross-count="${crossCount}" aria-hidden="true" style="--range-grid:${gridSize}">${rangeIcon}</span><strong>${displayLabel}</strong><b class="survey-inline-cost">｜${free ? "本次免費" : `${option.cost} 金幣`}</b></span>
      <small>${locked ? "第 3 年開放" : free ? `剩餘免費 ${state.story.freeMediumSurveys} 次` : option.description}</small>`;
    button.addEventListener("click", () => {
      clearTouchBuildPreview();
      setGeologyInfoDrawerOpen(false);
      selectedBuild = null;
      selectedSurvey = selectedSurvey === type ? "" : type;
      repairMode = false;
      demolishMode = false;
      cleanupMode = false;
      upgradeMode = false;
      updateSurveyButtons();
      updateBuildButtons();
      renderMaintenancePanel();
      render();
    });
    ui.surveyButtons.appendChild(button);
  });
  updateSurveyButtons();
}

function updateSurveyButtons() {
  document.querySelectorAll(".survey-button").forEach((button) => {
    const option = surveyOptions[button.dataset.type];
    const locked = state.turn < (option?.unlockTurn ?? 1);
    button.disabled = locked;
    if (locked && button.dataset.type === selectedSurvey) selectedSurvey = "";
    const isActive = button.dataset.type === selectedSurvey;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function updateProgressBar(bar, value, passValue = null) {
  const percent = clamp(value, 0, 100);
  const displayed = Math.round(percent);
  const stat = bar.parentElement.parentElement;
  const threshold = stat.dataset.stat === "environment"
    ? `｜危機門檻 ${RULES.game.environmentFailureThreshold}`
    : passValue !== null ? `｜勝利目標 ${passValue}` : "";
  bar.style.width = `${percent}%`;
  bar.parentElement.setAttribute("aria-valuenow", String(displayed));
  bar.parentElement.title = `${bar.parentElement.dataset.label}：${displayed}／100（範圍 0～100）${threshold}`;
  stat.title = bar.parentElement.title;
  stat.classList.toggle("complete", passValue !== null && value >= passValue);
}

let lastHudDisplayMetrics = null;
const hudDeltaTimers = new Map();

function updateHudMetricDeltas(metrics) {
  const deltaElements = {
    money: ui.moneyDelta,
    fiscal: ui.fiscalDelta,
    population: ui.populationDelta,
    safety: ui.safetyDelta,
    environment: ui.environmentDelta,
    satisfaction: ui.satisfactionDelta,
  };
  const sameGame = lastHudDisplayMetrics
    && lastHudDisplayMetrics.mapId === state.mapId
    && state.turn >= lastHudDisplayMetrics.turn;

  if (!sameGame) {
    Object.entries(deltaElements).forEach(([key, element]) => {
      if (hudDeltaTimers.has(key)) window.clearTimeout(hudDeltaTimers.get(key));
      hudDeltaTimers.delete(key);
      if (!element) return;
      element.hidden = true;
      element.className = "stat-delta";
    });
  } else {
    Object.entries(deltaElements).forEach(([key, element]) => {
      const delta = metrics[key] - lastHudDisplayMetrics[key];
      if (!element || Math.abs(delta) < 0.001 || (key === "environment" && !ui.environmentCrisisStatus.hidden)) return;
      if (hudDeltaTimers.has(key)) window.clearTimeout(hudDeltaTimers.get(key));
      const roundedDelta = Math.round(delta * 10) / 10;
      const amount = Math.abs(roundedDelta).toLocaleString("zh-TW", { maximumFractionDigits: 1 });
      element.textContent = `${roundedDelta > 0 ? "+" : "-"}${amount}`;
      element.hidden = false;
      element.className = `stat-delta ${roundedDelta > 0 ? "positive" : "negative"}`;
      element.getAnimations().forEach((animation) => animation.cancel());
      void element.offsetWidth;
      element.classList.add("show");
      hudDeltaTimers.set(key, window.setTimeout(() => {
        element.hidden = true;
        element.className = "stat-delta";
        hudDeltaTimers.delete(key);
      }, 920));
    });
  }

  lastHudDisplayMetrics = { ...metrics, mapId: state.mapId, turn: state.turn };
}

function updateHudThresholdWarnings(metrics) {
  const warningKeys = new Set(RULE_MATH.failureWarningKeys({
    population: metrics.population,
    fiscal: metrics.fiscal,
    money: metrics.money,
    safetyScore: metrics.safety,
    environmentScore: metrics.environment,
  }));
  const definitions = {
    fiscal: {
      element: ui.fiscalWarning,
      message: `財政低於 ${RULES.game.failureWarningThresholds.fiscal} 且金幣不高於 ${RULES.game.failureWarningThresholds.money}，接近財政崩潰條件`,
    },
    population: {
      element: ui.populationWarning,
      message: `人口已降至 ${RULES.game.failureWarningThresholds.population} 以下，接近人口歸零條件`,
    },
    safety: {
      element: ui.safetyWarning,
      message: `安全已降至 ${RULES.game.failureWarningThresholds.safety} 以下，接近安全歸零條件`,
    },
    environment: {
      element: ui.environmentWarning,
      message: `生態值已低於 ${RULES.game.failureWarningThresholds.environment}，接近生態危機門檻`,
    },
  };
  Object.entries(definitions).forEach(([key, definition]) => {
    const stat = definition.element?.closest(".progress-stat");
    const active = warningKeys.has(key)
      && !(key === "environment" && metrics.environment < RULES.game.environmentFailureThreshold);
    if (!definition.element || !stat) return;
    definition.element.hidden = !active;
    definition.element.title = active ? definition.message : "";
    definition.element.setAttribute("aria-label", active ? definition.message : "");
    stat.classList.toggle("threshold-warning", active);
    if (active) stat.title = `${stat.title}｜${definition.message}`;
  });
}

function updateHud() {
  evaluateSeasonMissions();
  syncPopulationMotionTransition(state.population);
  const season = currentSeason();
  const safety = Math.round(state.safety * 100);
  const environment = Math.round(state.environment * 100);
  const satisfaction = Math.round(state.satisfaction * 100);
  ui.money.textContent = `${state.money}`;
  ui.fiscal.textContent = `${state.fiscal}`;
  ui.population.textContent = `${state.population}`;
  ui.safety.textContent = `${safety}`;
  ui.environment.textContent = `${environment}`;
  ui.satisfaction.textContent = `${satisfaction}`;
  updateProgressBar(ui.moneyBar, state.money);
  updateProgressBar(ui.fiscalBar, state.fiscal);
  updateProgressBar(ui.populationBar, state.population);
  updateProgressBar(ui.safetyBar, safety);
  updateProgressBar(ui.environmentBar, environment);
  const environmentCritical = environment < RULES.game.environmentFailureThreshold;
  const environmentCrisis = environmentCritical && state.environmentalCrisisSeasons > 0;
  ui.environmentStat.classList.toggle("environment-critical", environmentCritical);
  ui.environmentStat.classList.toggle("environment-crisis", environmentCrisis);
  ui.environmentCrisisStatus.hidden = !environmentCritical;
  if (environmentCritical) {
    const currentSeason = Math.min(
      state.environmentalCrisisSeasons,
      RULES.game.environmentFailureConsecutiveSeasons,
    );
    ui.environmentCrisisStatus.textContent = currentSeason > 0
      ? `危機 ${currentSeason}／${RULES.game.environmentFailureConsecutiveSeasons}`
      : "低於門檻";
    ui.environmentCrisisStatus.title = currentSeason > 0
      ? `生態危機已持續 ${currentSeason} 季`
      : `生態值低於 ${RULES.game.environmentFailureThreshold}，季末將進入生態危機`;
  }
  updateHudThresholdWarnings({
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    safety,
    environment,
  });
  updateHudMetricDeltas({
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    safety,
    environment,
    satisfaction,
  });
  updateProgressBar(ui.satisfactionBar, satisfaction, RULES.game.finalSatisfactionTarget);
  ui.turn.textContent = `第 ${currentYear()} 年｜${season.label}`;
  ui.seasonIcon.className = `metric-icon simple-icon season-icon season-icon-${seasonIconKey(season.label)}`;
  updateSeasonRiskStatus();
  renderTurnReport();
  renderMaintenancePanel();
  renderDisasterHistory();
  renderSeasonMissionPanel();
  renderExplorationHistory();
  renderResearchDataPanel();
  updateSeasonFlowUi();
  saveGame();
}

function metricSnapshot() {
  return {
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    safety: score(state.safety),
    environment: score(state.environment),
    satisfaction: score(state.satisfaction),
  };
}

function metricChanges(before, after) {
  return Object.fromEntries(Object.keys(before).map((key) => [key, after[key] - before[key]]));
}

function policyEventAppliedResult(event, before, after) {
  if (event?.category !== "政策事件" || !before || !after) return null;
  if (event.name === "永續城市補助") {
    const amount = Math.max(0, after.money - before.money);
    return { eventName: event.name, tone: "positive", text: `實際入帳｜金幣 +${amount}` };
  }
  if (event.name === "防災評鑑") {
    const amount = Math.max(0, after.fiscal - before.fiscal);
    return { eventName: event.name, tone: "positive", text: `實際入帳｜財政 +${amount}` };
  }
  if (event.name === "都市更新") {
    return { eventName: event.name, tone: "pending", text: "待執行｜點選受損住宅後免費重建，耐久恢復至 100" };
  }
  if (event.name === "地價上漲") {
    const satisfactionDelta = after.satisfaction - before.satisfaction;
    return {
      eventName: event.name,
      tone: "mixed",
      text: `已套用｜滿意度 ${satisfactionDelta >= 0 ? "+" : ""}${satisfactionDelta}；住宅財政加成於本季結算`,
    };
  }
  return null;
}

function reportPhase(report, label, before, details = null) {
  const after = metricSnapshot();
  report.phases.push({ label, changes: metricChanges(before, after), ...(details ?? {}) });
  return after;
}

function applyStartupTreasuryGrant() {
  const grant = RULE_MATH.startupTreasuryGrant(state.turn, state.money);
  state.money = Math.round(clamp(state.money + grant, 0, 100));
  return grant;
}

function applyLowTreasuryActionGrant() {
  const grant = RULE_MATH.lowTreasuryActionGrant(state.turn, state.money);
  state.money = Math.round(clamp(state.money + grant, 0, 100));
  return grant;
}

function createReportMetric(metric, label, amount) {
  const item = document.createElement("span");
  item.className = `turn-report-metric ${amount > 0 ? "positive" : "negative"}`;

  const icon = document.createElement("span");
  icon.setAttribute("aria-hidden", "true");
  if (metric === "money") {
    icon.className = "metric-icon coin-icon report-metric-icon";
    icon.textContent = "$";
  } else {
    icon.className = `metric-icon simple-icon ${metric}-icon report-metric-icon`;
    const glyph = document.createElement("span");
    glyph.className = "icon-glyph";
    icon.appendChild(glyph);
  }

  const text = document.createElement("span");
  text.textContent = `${label} ${amount > 0 ? "+" : ""}${amount}`;
  item.append(icon, text);
  return item;
}

const explorationMetricLabels = {
  money: "金幣",
  fiscal: "財政",
  population: "人口",
  safety: "安全",
  environment: "生態",
  satisfaction: "滿意度",
};
const explorationMetricColors = {
  money: "#b38318",
  fiscal: "#167899",
  population: "#4f6fa8",
  safety: "#2f8a61",
  environment: "#6c8d2d",
  satisfaction: "#b24f68",
};

function explorationMetricThresholdProfile(metric) {
  const game = RULES.game;
  const warnings = game.failureWarningThresholds;
  const conversions = game.metricConversionThresholds;
  const profiles = {
    money: {
      zones: [
        { from: 0, to: warnings.money, tone: "warning", label: "資金偏低" },
        { from: RULES.satisfaction.reserveThreshold, to: 100, tone: "positive", label: "充足存款" },
      ],
      thresholds: [
        { key: "collapse", value: game.moneyFailureThreshold, tone: "danger", label: `崩潰條件 ${game.moneyFailureThreshold}`, detail: `金幣為 ${game.moneyFailureThreshold} 且財政低於 ${game.fiscalFailureThreshold} 時，城市會立即財政崩潰。` },
        { key: "warning", value: warnings.money, tone: "warning", label: `資金警示 ${warnings.money}`, detail: `金幣不高於 ${warnings.money}，且財政低於 ${warnings.fiscal} 時，主計處會顯示財政偏低警示。` },
        { key: "reserve", value: RULES.satisfaction.reserveThreshold, tone: "positive", label: `充足存款 ${RULES.satisfaction.reserveThreshold}`, detail: `金幣由 0 增加至 ${RULES.satisfaction.reserveThreshold} 時，存款滿意度加成會平滑提高；達標後取得完整加成。` },
      ],
    },
    fiscal: {
      zones: [
        { from: 0, to: game.fiscalFailureThreshold, tone: "danger", label: "條件式崩潰" },
        { from: game.fiscalFailureThreshold, to: warnings.fiscal, tone: "warning", label: "財政偏低" },
        { from: RULES.economy.prosperitySatisfactionStart, to: 100, tone: "info", label: "繁榮貢獻" },
      ],
      thresholds: [
        { key: "collapse", value: game.fiscalFailureThreshold, tone: "danger", label: `條件式崩潰 <${game.fiscalFailureThreshold}`, detail: `財政低於 ${game.fiscalFailureThreshold} 且金幣為 ${game.moneyFailureThreshold} 時，城市會立即財政崩潰。` },
        { key: "warning", value: warnings.fiscal, tone: "warning", label: `財政警示 ${warnings.fiscal}`, detail: `財政低於 ${warnings.fiscal} 且金幣不高於 ${warnings.money} 時，主計處會顯示警示。` },
        { key: "prosperity", value: RULES.economy.prosperitySatisfactionStart, tone: "info", label: `繁榮起點 ${RULES.economy.prosperitySatisfactionStart}`, detail: `財政超過 ${RULES.economy.prosperitySatisfactionStart} 後，開始對滿意度提供繁榮貢獻。` },
      ],
    },
    population: {
      zones: [
        { from: 0, to: warnings.population, tone: "warning", label: "人口偏低" },
        { from: RULES.economy.highPopulationServiceThreshold, to: 100, tone: "info", label: "服務成本增加" },
      ],
      thresholds: [
        { key: "collapse", value: game.populationFailureThreshold, tone: "danger", label: `立即失敗 ${game.populationFailureThreshold}`, detail: `人口降至 ${game.populationFailureThreshold} 時，任期立即結束。` },
        { key: "warning", value: warnings.population, tone: "warning", label: `人口警示 ${warnings.population}`, detail: `人口不高於 ${warnings.population} 時，主計處會提示人口接近失敗門檻。` },
        { key: "service", value: RULES.economy.highPopulationServiceThreshold, tone: "info", label: `服務成本 ${RULES.economy.highPopulationServiceThreshold}`, detail: `人口超過 ${RULES.economy.highPopulationServiceThreshold} 後，超出部分會提高每季城市服務成本。` },
      ],
    },
    safety: {
      zones: [
        { from: 0, to: warnings.safety, tone: "danger", label: "接近失敗" },
        { from: warnings.safety, to: conversions.safetyPenalty, tone: "warning", label: "負面轉換" },
        { from: conversions.safetyBenefit, to: 100, tone: "positive", label: "正向轉換" },
      ],
      thresholds: [
        { key: "collapse", value: game.safetyFailureThreshold, tone: "danger", label: `立即失敗 ${game.safetyFailureThreshold}`, detail: `安全降至 ${game.safetyFailureThreshold} 時，任期立即結束。` },
        { key: "warning", value: warnings.safety, tone: "danger", label: `安全警示 ${warnings.safety}`, detail: `安全不高於 ${warnings.safety} 時，主計處會提示安全接近歸零。` },
        { key: "penalty", value: conversions.safetyPenalty, tone: "warning", label: `解除負面 ${conversions.safetyPenalty}`, detail: `安全低於 ${conversions.safetyPenalty} 時，每季人口 -2、滿意度 -2；回升至 ${conversions.safetyPenalty} 即解除。` },
        { key: "benefit", value: conversions.safetyBenefit, tone: "positive", label: `正向加成 ${conversions.safetyBenefit}+`, detail: `安全嚴格高於 ${conversions.safetyBenefit} 時，每季人口 +2、滿意度 +1。` },
      ],
    },
    environment: {
      zones: [
        { from: 0, to: game.environmentFailureThreshold, tone: "danger", label: "生態危機" },
        { from: game.environmentFailureThreshold, to: conversions.environmentPenalty, tone: "warning", label: "負面轉換" },
        { from: conversions.environmentBenefit, to: 100, tone: "positive", label: "正向轉換" },
      ],
      thresholds: [
        { key: "collapse", value: game.environmentFailureThreshold, tone: "danger", label: `生態危機 <${game.environmentFailureThreshold}`, detail: `生態值連續 ${game.environmentFailureConsecutiveSeasons} 季低於 ${game.environmentFailureThreshold} 時，城市會生態崩潰。` },
        { key: "warning", value: warnings.environment, tone: "warning", label: `生態警示 ${warnings.environment}`, detail: `生態值低於 ${warnings.environment} 時接近生態危機，並進入負面轉換區。` },
        { key: "benefit", value: conversions.environmentBenefit, tone: "positive", label: `正向加成 ${conversions.environmentBenefit}+`, detail: `生態值嚴格高於 ${conversions.environmentBenefit} 時，每季人口 +1，並提供觀光金幣加成。` },
      ],
    },
    satisfaction: {
      zones: [
        { from: 0, to: conversions.satisfactionDecline, tone: "warning", label: "人口下降" },
        { from: game.finalSatisfactionTarget, to: 100, tone: "positive", label: "任期目標" },
      ],
      thresholds: [
        { key: "decline", value: conversions.satisfactionDecline, tone: "warning", label: `人口下降 <${conversions.satisfactionDecline}`, detail: `滿意度低於 ${conversions.satisfactionDecline} 時，每季人口 -3。` },
        { key: "target", value: game.finalSatisfactionTarget, tone: "positive", label: `勝利目標 ${game.finalSatisfactionTarget}`, detail: `第 ${game.maxTurn} 季結算後，滿意度達 ${game.finalSatisfactionTarget} 即勝利；低於目標則任期失敗。` },
      ],
    },
  };
  return profiles[metric] ?? { zones: [], thresholds: [] };
}

function explorationEnvironmentCrisisSeasons(points, targetPoint) {
  if (!targetPoint || targetPoint.turn === 0) return 0;
  let seasons = 0;
  for (const point of points) {
    if (point.turn === 0 || point.turn > targetPoint.turn) continue;
    seasons = point.values.environment < RULES.game.environmentFailureThreshold ? seasons + 1 : 0;
  }
  return Math.min(seasons, RULES.game.environmentFailureConsecutiveSeasons);
}

function explorationMetricStatus(point, metric, points = explorationHistoryChartPoints()) {
  if (!point || !explorationMetricKeys.includes(metric)) return "";
  const value = Number(point.values[metric]) || 0;
  const game = RULES.game;
  const warnings = game.failureWarningThresholds;
  const conversions = game.metricConversionThresholds;
  const money = Number(point.values.money) || 0;
  const fiscal = Number(point.values.fiscal) || 0;
  if (metric === "money") {
    if (value <= game.moneyFailureThreshold && fiscal < game.fiscalFailureThreshold) return `金幣 ${value}、財政 ${fiscal}｜已符合財政崩潰條件。`;
    if (value <= game.moneyFailureThreshold) return `金幣 ${value}，但財政仍有 ${fiscal}，目前不會財政崩潰。`;
    if (value <= warnings.money) return `金幣 ${value}｜資金偏低；距充足存款尚差 ${Math.max(0, RULES.satisfaction.reserveThreshold - value)}。`;
    if (value < RULES.satisfaction.reserveThreshold) return `金幣 ${value}｜距充足存款尚差 ${RULES.satisfaction.reserveThreshold - value}。`;
    return `金幣 ${value}｜已達充足存款門檻。`;
  }
  if (metric === "fiscal") {
    if (value < game.fiscalFailureThreshold && money <= game.moneyFailureThreshold) return `財政 ${value}、金幣 ${money}｜已符合財政崩潰條件。`;
    if (value < game.fiscalFailureThreshold) return `財政 ${value}，但金幣仍有 ${money}，目前不會財政崩潰。`;
    if (value < warnings.fiscal) return `財政 ${value}｜財政偏低；金幣降至 ${game.moneyFailureThreshold} 前仍不會崩潰。`;
    if (value <= RULES.economy.prosperitySatisfactionStart) return `財政 ${value}｜再提高 ${RULES.economy.prosperitySatisfactionStart - value + 1} 即開始提供繁榮滿意度。`;
    return `財政 ${value}｜已開始提供繁榮滿意度。`;
  }
  if (metric === "population") {
    if (value <= game.populationFailureThreshold) return `人口 ${value}｜已達立即失敗條件。`;
    if (value <= warnings.population) return `人口 ${value}｜接近歸零；距離脫離警示尚差 ${warnings.population - value + 1}。`;
    if (value > RULES.economy.highPopulationServiceThreshold) return `人口 ${value}｜超過 ${RULES.economy.highPopulationServiceThreshold} 的部分會增加城市服務成本。`;
    return `人口 ${value}｜目前未進入人口警示或高人口服務成本區。`;
  }
  if (metric === "safety") {
    if (value <= game.safetyFailureThreshold) return `安全 ${value}｜已達立即失敗條件。`;
    if (value <= warnings.safety) return `安全 ${value}｜接近歸零；距離脫離警示尚差 ${warnings.safety - value + 1}。`;
    if (value < conversions.safetyPenalty) return `安全 ${value}｜低於 ${conversions.safetyPenalty}，提升至 ${conversions.safetyPenalty} 尚差 ${conversions.safetyPenalty - value}。`;
    if (value <= conversions.safetyBenefit) return `安全 ${value}｜提高至 ${conversions.safetyBenefit + 1} 即可取得正向加成。`;
    return `安全 ${value}｜已取得人口與滿意度正向加成。`;
  }
  if (metric === "environment") {
    const crisisSeasons = explorationEnvironmentCrisisSeasons(points, point);
    if (value < game.environmentFailureThreshold) return `生態 ${value}｜生態危機第 ${crisisSeasons}／${game.environmentFailureConsecutiveSeasons} 季。`;
    if (value < conversions.environmentPenalty) return `生態 ${value}｜低於 ${conversions.environmentPenalty}，每季會產生人口與滿意度負面影響。`;
    if (value <= conversions.environmentBenefit) return `生態 ${value}｜提高至 ${conversions.environmentBenefit + 1} 即可取得正向加成。`;
    return `生態 ${value}｜已取得人口與觀光金幣正向加成。`;
  }
  if (metric === "satisfaction") {
    if (point.turn >= game.maxTurn && value < game.finalSatisfactionTarget) return `滿意度 ${value}｜第 ${game.maxTurn} 季未達 ${game.finalSatisfactionTarget}，任期失敗。`;
    if (value < conversions.satisfactionDecline) return `滿意度 ${value}｜低於 ${conversions.satisfactionDecline}，每季人口 -3。`;
    if (value < game.finalSatisfactionTarget) return `滿意度 ${value}｜距離任期目標尚差 ${game.finalSatisfactionTarget - value}。`;
    return `滿意度 ${value}｜已達第 ${game.maxTurn} 季勝利目標。`;
  }
  return "";
}

function explorationMetricSummary(changes = {}) {
  return Object.entries(changes)
    .filter(([, amount]) => Math.abs(Number(amount) || 0) >= 0.01)
    .map(([metric, amount]) => `${explorationMetricLabels[metric] ?? metric} ${amount > 0 ? "+" : ""}${Number.isInteger(amount) ? amount : Number(amount).toFixed(1)}`)
    .join("、");
}

function explorationHistoryChartPoints() {
  const entries = [...(state.explorationHistory?.entries ?? [])].sort((left, right) => left.sequence - right.sequence);
  const entriesWithSnapshots = entries.filter((entry) => entry.metricSnapshot);
  const termStart = entries.find((entry) => entry.sourceKey === "system-term-start");
  const legacyStart = entries.find((entry) => entry.sourceKey === "system-legacy-start");
  const initialValues = termStart?.metricSnapshot ?? {
    money: 30,
    fiscal: 50,
    population: 50,
    safety: 50,
    environment: 60,
    satisfaction: 50,
  };
  if (!entriesWithSnapshots.length && legacyStart) {
    return [{
      turn: state.turn,
      year: Math.ceil(state.turn / 4),
      season: SEASONS[(state.turn - 1) % SEASONS.length].label,
      values: metricSnapshot(),
      changes: {},
      majorMetrics: [],
      operations: [legacyStart.title],
    }];
  }

  const points = [{
    turn: 0,
    year: 1,
    season: "任期開始",
    values: normalizeExplorationMetricSnapshot(initialValues),
    changes: {},
    majorMetrics: [],
    operations: termStart ? [termStart.title] : [],
  }];
  const turns = [...new Set(entries.map((entry) => entry.turn))].sort((left, right) => left - right);
  let previous = points[0].values;
  turns.forEach((turn) => {
    const turnEntries = entries.filter((entry) => entry.turn === turn);
    const settlement = [...turnEntries].reverse().find((entry) => entry.type === "settlement");
    const latestSnapshot = [...turnEntries].reverse().find((entry) => entry.metricSnapshot)?.metricSnapshot;
    let values = settlement?.metricSnapshot ?? latestSnapshot;
    if (!values && settlement) {
      values = Object.fromEntries(explorationMetricKeys.map((metric) => [
        metric,
        Math.max(0, previous[metric] + Number(settlement.metricChanges?.[metric] ?? 0)),
      ]));
    }
    if (!values) return;
    const changes = Object.fromEntries(explorationMetricKeys.map((metric) => [metric, values[metric] - previous[metric]]));
    const majorMetrics = explorationMetricKeys.filter((metric) => Math.abs(changes[metric]) >= EXPLORATION_MAJOR_CHANGE_THRESHOLD);
    const operations = turnEntries
      .filter((entry) => !["settlement", "system"].includes(entry.type) && entry.status === "resolved")
      .sort((left, right) => {
        const leftImpact = Math.max(0, ...Object.values(left.metricChanges ?? {}).map((amount) => Math.abs(Number(amount) || 0)));
        const rightImpact = Math.max(0, ...Object.values(right.metricChanges ?? {}).map((amount) => Math.abs(Number(amount) || 0)));
        return rightImpact - leftImpact || right.sequence - left.sequence;
      })
      .slice(0, 3)
      .map((entry) => entry.summary ? `${entry.title}：${entry.summary}` : entry.title);
    if (!operations.length && settlement?.summary) operations.push(settlement.summary);
    points.push({
      turn,
      year: Math.ceil(turn / 4),
      season: SEASONS[(turn - 1) % SEASONS.length].label,
      values,
      changes,
      majorMetrics,
      operations,
    });
    previous = values;
  });
  return points;
}

function svgNode(name, attributes = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, `${value}`));
  return node;
}

function hideExplorationMetricTooltip() {
  if (ui.explorationMetricTooltip) ui.explorationMetricTooltip.hidden = true;
}

function showExplorationMetricTooltip(point, metric, anchor, points = explorationHistoryChartPoints()) {
  const tooltip = ui.explorationMetricTooltip;
  if (!tooltip) return;
  tooltip.replaceChildren();
  const heading = document.createElement("strong");
  heading.textContent = point.turn === 0 ? "任期開始" : `第 ${point.year} 年｜${point.season}｜第 ${point.turn} 季`;
  const change = document.createElement("p");
  const changedMetrics = point.majorMetrics.map((key) => {
    const amount = point.changes[key];
    return `${explorationMetricLabels[key]} ${amount > 0 ? "+" : ""}${Number.isInteger(amount) ? amount : amount.toFixed(1)}`;
  });
  change.textContent = `重大變化｜${changedMetrics.join("、")}`;
  const values = document.createElement("div");
  values.className = "exploration-metric-tooltip-values";
  explorationMetricKeys.forEach((key) => {
    const row = document.createElement("span");
    row.classList.toggle("is-focused", key === metric);
    const swatch = document.createElement("i");
    swatch.style.setProperty("--metric-color", explorationMetricColors[key]);
    const label = document.createElement("b");
    label.textContent = explorationMetricLabels[key];
    const current = document.createElement("strong");
    const currentValue = point.values[key];
    current.textContent = Number.isInteger(currentValue) ? `${currentValue}` : currentValue.toFixed(1);
    const delta = document.createElement("em");
    const amount = point.changes[key] ?? 0;
    delta.className = amount > 0 ? "positive" : amount < 0 ? "negative" : "neutral";
    delta.textContent = amount === 0 ? "—" : `${amount > 0 ? "+" : ""}${Number.isInteger(amount) ? amount : amount.toFixed(1)}`;
    row.append(swatch, label, current, delta);
    values.appendChild(row);
  });
  const actions = document.createElement("p");
  actions.className = "exploration-metric-tooltip-actions";
  actions.textContent = `關鍵操作｜${point.operations.length ? point.operations.join("；") : "本季結算造成數值變化"}`;
  const status = document.createElement("p");
  status.className = "exploration-metric-tooltip-status";
  status.textContent = explorationMetricStatus(point, metric, points);
  tooltip.append(heading, change, values, status, actions);
  tooltip.hidden = false;
  const plotRect = ui.explorationMetricChartPlot.getBoundingClientRect();
  const anchorRect = anchor.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const center = anchorRect.left - plotRect.left + anchorRect.width / 2;
  const left = clamp(center - tooltipRect.width / 2, 6, Math.max(6, plotRect.width - tooltipRect.width - 6));
  let top = anchorRect.top - plotRect.top - tooltipRect.height - 8;
  if (top < 6) top = anchorRect.bottom - plotRect.top + 8;
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function showExplorationThresholdTooltip(metric, threshold, anchor, points) {
  const tooltip = ui.explorationMetricTooltip;
  const latest = points.at(-1);
  if (!tooltip || !latest) return;
  tooltip.replaceChildren();
  const heading = document.createElement("strong");
  heading.textContent = `${explorationMetricLabels[metric]}｜${threshold.label}`;
  const detail = document.createElement("p");
  detail.textContent = threshold.detail;
  const status = document.createElement("p");
  status.className = "exploration-metric-tooltip-status";
  status.textContent = explorationMetricStatus(latest, metric, points);
  tooltip.append(heading, detail, status);
  tooltip.hidden = false;
  const plotRect = ui.explorationMetricChartPlot.getBoundingClientRect();
  const anchorRect = anchor.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const center = anchorRect.left - plotRect.left + anchorRect.width / 2;
  const left = clamp(center - tooltipRect.width / 2, 6, Math.max(6, plotRect.width - tooltipRect.width - 6));
  let top = anchorRect.top - plotRect.top - tooltipRect.height - 8;
  if (top < 6) top = anchorRect.bottom - plotRect.top + 8;
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function explorationThresholdLabelPositions(thresholds, y, minimum, maximum) {
  const gap = 12;
  const sorted = thresholds
    .map((threshold) => ({ key: threshold.key, position: clamp(y(threshold.value) + 3, minimum, maximum) }))
    .sort((left, right) => left.position - right.position);
  sorted.forEach((item, index) => {
    if (index > 0) item.position = Math.max(item.position, sorted[index - 1].position + gap);
  });
  if (sorted.at(-1)?.position > maximum) {
    const shift = sorted.at(-1).position - maximum;
    sorted.forEach((item) => { item.position -= shift; });
  }
  if (sorted[0]?.position < minimum) {
    const shift = minimum - sorted[0].position;
    sorted.forEach((item) => { item.position += shift; });
  }
  return new Map(sorted.map((item) => [item.key, item.position]));
}

function appendExplorationThresholdZones(svg, profile, dimensions) {
  const { margin, width, y } = dimensions;
  profile.zones.forEach((zone) => {
    const upper = y(Math.max(zone.from, zone.to));
    const lower = y(Math.min(zone.from, zone.to));
    svg.appendChild(svgNode("rect", {
      x: margin.left,
      y: upper,
      width: width - margin.left - margin.right,
      height: Math.max(0, lower - upper),
      class: `exploration-threshold-zone tone-${zone.tone}`,
      "data-threshold-zone": zone.label,
      "aria-hidden": "true",
    }));
  });
}

function appendExplorationThresholdLines(svg, metric, profile, dimensions, points) {
  const { height, margin, width, y } = dimensions;
  const labelPositions = explorationThresholdLabelPositions(profile.thresholds, y, margin.top + 9, height - margin.bottom - 4);
  profile.thresholds.forEach((threshold) => {
    const lineY = y(threshold.value);
    const group = svgNode("g", {
      class: `exploration-threshold-marker tone-${threshold.tone}`,
      "data-threshold-key": threshold.key,
      "data-threshold-value": threshold.value,
      tabindex: 0,
      role: "button",
      "aria-label": `${explorationMetricLabels[metric]}，${threshold.label}。${threshold.detail}`,
    });
    group.append(
      svgNode("line", { x1: margin.left, x2: width - margin.right, y1: lineY, y2: lineY, class: "exploration-threshold-line" }),
      svgNode("line", { x1: margin.left, x2: width - margin.right, y1: lineY, y2: lineY, class: "exploration-threshold-hit" }),
    );
    const label = svgNode("text", {
      x: width - margin.right - 4,
      y: labelPositions.get(threshold.key),
      class: "exploration-threshold-label",
      "text-anchor": "end",
    });
    label.textContent = threshold.label;
    group.appendChild(label);
    group.addEventListener("pointerenter", () => showExplorationThresholdTooltip(metric, threshold, group, points));
    group.addEventListener("pointerleave", () => { if (document.activeElement !== group) hideExplorationMetricTooltip(); });
    group.addEventListener("focus", () => showExplorationThresholdTooltip(metric, threshold, group, points));
    group.addEventListener("blur", hideExplorationMetricTooltip);
    group.addEventListener("click", () => showExplorationThresholdTooltip(metric, threshold, group, points));
    svg.appendChild(group);
  });
}

function renderExplorationMetricChart() {
  if (!ui.explorationMetricChart || !ui.explorationMetricLegend || !ui.explorationMetricChartPlot) return;
  const points = explorationHistoryChartPoints();
  ui.explorationMetricLegend.replaceChildren();
  const allButton = document.createElement("button");
  allButton.type = "button";
  allButton.className = "exploration-metric-compare-all";
  allButton.dataset.explorationMetric = "all";
  allButton.setAttribute("aria-pressed", explorationMetricChartFocus === "all" ? "true" : "false");
  allButton.setAttribute("aria-label", "顯示全部城市數值並進行比較");
  allButton.textContent = "全部比較";
  ui.explorationMetricLegend.appendChild(allButton);
  explorationMetricKeys.forEach((metric) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.explorationMetric = metric;
    const focused = explorationMetricChartFocus === metric;
    button.setAttribute("aria-pressed", focused ? "true" : "false");
    button.setAttribute("aria-label", `${focused ? "取消聚焦" : "聚焦"}${explorationMetricLabels[metric]}折線`);
    const swatch = document.createElement("i");
    swatch.style.setProperty("--metric-color", explorationMetricColors[metric]);
    const label = document.createElement("span");
    label.textContent = explorationMetricLabels[metric];
    button.append(swatch, label);
    ui.explorationMetricLegend.appendChild(button);
  });
  if (explorationMetricChartFocus === "all") {
    const hint = document.createElement("span");
    hint.className = "exploration-metric-threshold-hint";
    hint.textContent = "聚焦單項可查看規則門檻";
    ui.explorationMetricLegend.appendChild(hint);
  }

  const width = Math.max(280, Math.round(ui.explorationMetricChartPlot.clientWidth || 320));
  const height = width < 360 ? 210 : 224;
  const margin = { top: 14, right: 12, bottom: 28, left: 36 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxTurn = Math.max(4, ...points.map((point) => point.turn));
  const maximumValue = Math.max(100, ...points.flatMap((point) => explorationMetricKeys.map((metric) => point.values[metric])));
  const maxValue = Math.ceil(maximumValue / 10) * 10;
  const x = (turn) => margin.left + (turn / maxTurn) * plotWidth;
  const y = (value) => margin.top + plotHeight - (value / maxValue) * plotHeight;
  const thresholdProfile = explorationMetricChartFocus === "all"
    ? null
    : explorationMetricThresholdProfile(explorationMetricChartFocus);
  const chartDimensions = { height, margin, width, x, y };
  ui.explorationMetricChart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  ui.explorationMetricChart.replaceChildren();
  hideExplorationMetricTooltip();

  if (thresholdProfile) appendExplorationThresholdZones(ui.explorationMetricChart, thresholdProfile, chartDimensions);

  [0, maxValue / 2, maxValue].forEach((value) => {
    const line = svgNode("line", { x1: margin.left, x2: width - margin.right, y1: y(value), y2: y(value), class: "exploration-chart-grid" });
    const label = svgNode("text", { x: margin.left - 7, y: y(value) + 4, class: "exploration-chart-axis-label", "text-anchor": "end" });
    label.textContent = `${Math.round(value)}`;
    ui.explorationMetricChart.append(line, label);
  });
  const tickStep = maxTurn <= 4 ? 1 : 4;
  for (let turn = 0; turn <= maxTurn; turn += tickStep) {
    const label = svgNode("text", { x: x(turn), y: height - 7, class: "exploration-chart-axis-label", "text-anchor": "middle" });
    label.textContent = turn === 0 ? "開局" : `${turn}`;
    ui.explorationMetricChart.appendChild(label);
  }
  if (thresholdProfile) {
    appendExplorationThresholdLines(
      ui.explorationMetricChart,
      explorationMetricChartFocus,
      thresholdProfile,
      chartDimensions,
      points,
    );
  }

  explorationMetricKeys.forEach((metric) => {
    const focused = explorationMetricChartFocus === "all" || explorationMetricChartFocus === metric;
    const path = svgNode("path", {
      class: `exploration-metric-line${focused ? " is-focused" : " is-muted"}`,
      "data-metric": metric,
      d: points.map((point, index) => `${index ? "L" : "M"}${x(point.turn).toFixed(1)},${y(point.values[metric]).toFixed(1)}`).join(" "),
      stroke: explorationMetricColors[metric],
    });
    ui.explorationMetricChart.appendChild(path);
    points.filter((point) => point.majorMetrics.includes(metric)).forEach((point) => {
      const marker = svgNode("g", {
        class: `exploration-metric-major-marker${focused ? " is-focused" : " is-muted"}`,
        "data-metric": metric,
        "data-turn": point.turn,
        tabindex: focused ? 0 : -1,
        role: "button",
        "aria-hidden": focused ? "false" : "true",
        "aria-label": `${point.turn === 0 ? "任期開始" : `第 ${point.turn} 季`}，${explorationMetricLabels[metric]}重大變化，查看關鍵操作`,
      });
      marker.append(
        svgNode("circle", { cx: x(point.turn), cy: y(point.values[metric]), r: 11, class: "exploration-metric-marker-hit" }),
        svgNode("circle", { cx: x(point.turn), cy: y(point.values[metric]), r: 4.5, class: "exploration-metric-marker-dot", fill: explorationMetricColors[metric] }),
      );
      marker.addEventListener("pointerenter", () => showExplorationMetricTooltip(point, metric, marker, points));
      marker.addEventListener("pointerleave", () => { if (document.activeElement !== marker) hideExplorationMetricTooltip(); });
      marker.addEventListener("focus", () => showExplorationMetricTooltip(point, metric, marker, points));
      marker.addEventListener("blur", hideExplorationMetricTooltip);
      marker.addEventListener("click", () => showExplorationMetricTooltip(point, metric, marker, points));
      ui.explorationMetricChart.appendChild(marker);
    });
  });
  const latest = points.at(-1);
  const focusedThresholdDescription = thresholdProfile
    ? `目前狀態：${explorationMetricStatus(latest, explorationMetricChartFocus, points)}相關門檻：${thresholdProfile.thresholds.map((threshold) => threshold.label).join("、")}。`
    : "聚焦單項指標可查看規則門檻。";
  ui.explorationMetricChartDescription.textContent = latest
    ? `城市數值趨勢共 ${points.length} 個時間點。目前${explorationMetricChartFocus === "all" ? "比較全部指標" : `聚焦${explorationMetricLabels[explorationMetricChartFocus]}`}。最新數值：${explorationMetricKeys.map((metric) => `${explorationMetricLabels[metric]} ${Math.round(latest.values[metric])}`).join("、")}。${focusedThresholdDescription}重大變化門檻為單季增減 ${EXPLORATION_MAJOR_CHANGE_THRESHOLD}。`
    : "尚無城市數值趨勢。";
}

function explorationMetricChartTestState() {
  const points = explorationHistoryChartPoints();
  const latest = points.at(-1) ?? null;
  const profile = explorationMetricChartFocus === "all"
    ? { zones: [], thresholds: [] }
    : explorationMetricThresholdProfile(explorationMetricChartFocus);
  return {
    focus: explorationMetricChartFocus,
    zones: profile.zones,
    thresholds: profile.thresholds,
    status: latest && explorationMetricChartFocus !== "all"
      ? explorationMetricStatus(latest, explorationMetricChartFocus, points)
      : "",
  };
}

function filteredExplorationHistoryEntries() {
  return [...(state.explorationHistory?.entries ?? [])]
    .filter((entry) => explorationHistoryFilterYear === "all" || `${entry.year}` === explorationHistoryFilterYear)
    .filter((entry) => explorationHistoryFilterSeason === "all" || entry.season === explorationHistoryFilterSeason)
    .filter((entry) => explorationHistoryFilterType === "all" || entry.type === explorationHistoryFilterType)
    .sort((left, right) => right.sequence - left.sequence);
}

function renderExplorationHistory() {
  if (!ui.explorationHistoryList || !ui.explorationHistoryMeta) return;
  renderExplorationMetricChart();
  const entries = state.explorationHistory?.entries ?? [];
  const currentTurnCount = entries.filter((entry) => entry.turn === state.turn).length;
  ui.explorationHistoryMeta.textContent = entries.length
    ? `本季 ${currentTurnCount} 筆｜任期共 ${entries.length} 筆`
    : "尚無紀錄";
  ui.explorationHistoryYearFilter.value = explorationHistoryFilterYear;
  ui.explorationHistorySeasonFilter.value = explorationHistoryFilterSeason;
  ui.explorationHistoryTypeFilter.value = explorationHistoryFilterType;
  const filtered = filteredExplorationHistoryEntries();
  ui.explorationHistoryFilterResult.textContent = entries.length
    ? `顯示 ${filtered.length}／${entries.length} 筆紀錄`
    : "完成開場說明後開始記錄。";
  ui.explorationHistoryList.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "exploration-history-empty";
    empty.textContent = entries.length ? "沒有符合目前篩選條件的紀錄。" : "尚無探索歷程。";
    ui.explorationHistoryList.appendChild(empty);
    return;
  }

  let groupedTurn = null;
  let group = null;
  filtered.forEach((entry) => {
    if (entry.turn !== groupedTurn) {
      groupedTurn = entry.turn;
      group = document.createElement("section");
      group.className = "exploration-history-group";
      const heading = document.createElement("h3");
      heading.textContent = `第 ${entry.year} 年｜${entry.season}｜第 ${entry.turn} 季`;
      group.appendChild(heading);
      ui.explorationHistoryList.appendChild(group);
    }

    const row = document.createElement("article");
    row.className = `exploration-history-entry history-${entry.type} is-${entry.status}`;
    row.dataset.explorationEntryId = entry.id;
    const icon = document.createElement("span");
    icon.className = `exploration-history-icon icon-${entry.type}`;
    icon.setAttribute("aria-hidden", "true");
    const copy = document.createElement("div");
    copy.className = "exploration-history-copy";
    const heading = document.createElement("header");
    const title = document.createElement("strong");
    title.textContent = entry.title;
    const type = document.createElement("small");
    type.textContent = `${explorationHistoryTypeLabels[entry.type]}${entry.status === "pending" ? "｜待結" : ""}`;
    heading.append(title, type);
    copy.appendChild(heading);
    if (entry.summary) {
      const summary = document.createElement("p");
      summary.textContent = entry.summary;
      copy.appendChild(summary);
    }
    const writtenResult = `${entry.detail}｜${entry.impact}`;
    const remainingMetricChanges = Object.fromEntries(Object.entries(entry.metricChanges)
      .filter(([metric]) => !writtenResult.includes(explorationMetricLabels[metric] ?? metric)));
    const resultText = [entry.detail, explorationMetricSummary(remainingMetricChanges), entry.impact].filter(Boolean).join("｜");
    if (resultText) {
      const result = document.createElement("small");
      result.className = "exploration-history-result";
      result.textContent = resultText;
      copy.appendChild(result);
    }
    if (entry.locations.length) {
      const locations = document.createElement("div");
      locations.className = "exploration-history-locations";
      entry.locations.slice(0, 3).forEach((location) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.explorationEntryId = entry.id;
        button.dataset.x = `${location.x}`;
        button.dataset.y = `${location.y}`;
        button.textContent = location.label || formatTileCoordinate(location.x, location.y);
        button.setAttribute("aria-label", `定位探索歷程地點 ${button.textContent}`);
        locations.appendChild(button);
      });
      if (entry.locations.length > 3) {
        const remaining = document.createElement("span");
        remaining.textContent = `另有 ${entry.locations.length - 3} 處`;
        locations.appendChild(remaining);
      }
      copy.appendChild(locations);
    }
    row.append(icon, copy);
    group.appendChild(row);
  });
}

function renderTurnReportNetChange(report) {
  ui.turnReportNetChange.replaceChildren();
  if (!report) {
    ui.turnReportNetChange.textContent = "尚無結算";
    return;
  }
  const totals = {};
  report.phases.forEach((phase) => {
    Object.entries(phase.changes).forEach(([metric, amount]) => {
      totals[metric] = (totals[metric] ?? 0) + amount;
    });
  });
  const increases = Object.values(totals).filter((amount) => amount > 0).length;
  const decreases = Object.values(totals).filter((amount) => amount < 0).length;
  if (!increases && !decreases) {
    ui.turnReportNetChange.textContent = "無淨變化";
    return;
  }
  const increase = document.createElement("span");
  increase.className = "positive";
  increase.textContent = `↑ ${increases}`;
  const decrease = document.createElement("span");
  decrease.className = "negative";
  decrease.textContent = `↓ ${decreases}`;
  ui.turnReportNetChange.append(increase, decrease);
}

function renderTurnReport() {
  if (!ui.turnReport || !ui.satisfactionReport) return;
  const report = state.lastTurnReport;
  renderTurnReportNetChange(report);
  ui.turnReport.replaceChildren();
  ui.satisfactionReport.replaceChildren();
  if (!report) {
    ui.turnReport.textContent = "尚未進行季節結算。";
    ui.satisfactionReport.textContent = "尚未進行季節結算。";
    return;
  }
  const metricLabels = { money: "金幣", fiscal: "財政", population: "人口", safety: "安全", environment: "生態", satisfaction: "滿意" };
  const heading = document.createElement("strong");
  heading.textContent = `第 ${report.year} 年 ${report.season}｜${report.eventName}`;
  ui.turnReport.appendChild(heading);
  ui.satisfactionReport.appendChild(heading.cloneNode(true));
  report.phases.forEach((phase) => {
    const changes = phase.ruinNeighborhood
      ? []
      : Object.entries(phase.changes).filter(([, value]) => value !== 0);
    if (!changes.length && !phase.treasuryBreakdown && !phase.ruinNeighborhood?.ruinCount) return;
    const row = document.createElement("div");
    row.className = "turn-report-row";
    const label = document.createElement("span");
    label.textContent = phase.label;
    const value = document.createElement("b");
    value.className = "turn-report-values";
    changes.forEach(([key, amount]) => value.appendChild(createReportMetric(key, metricLabels[key], amount)));
    if (!changes.length) value.textContent = phase.ruinNeighborhood
      ? `滿意度 −${formatRuinNeighborhoodValue(phase.ruinNeighborhood.actualSatisfactionLoss)}`
      : "金幣無淨變化";
    row.append(label, value);
    ui.turnReport.appendChild(row);
    if (phase.treasuryBreakdown) {
      const breakdown = document.createElement("div");
      breakdown.className = "turn-report-treasury";
      const moneyValue = (value) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;
      breakdown.innerHTML = [
        `<span>財政貢獻 <b class="positive">${moneyValue(phase.treasuryBreakdown.fiscalContribution)}</b></span>`,
        `<span>人口貢獻 <b class="positive">${moneyValue(phase.treasuryBreakdown.populationContribution)}</b></span>`,
        `<span>服務成本 <b class="negative">−${phase.treasuryBreakdown.serviceCost.toFixed(1)}</b></span>`,
        `<span>實際金幣 <b class="${phase.treasuryBreakdown.actualMoneyGain >= 0 ? "positive" : "negative"}">${moneyValue(phase.treasuryBreakdown.actualMoneyGain)}</b></span>`,
      ].join("");
      ui.turnReport.appendChild(breakdown);
    }
    if (phase.ruinNeighborhood?.ruinCount) {
      const impact = phase.ruinNeighborhood;
      const breakdown = document.createElement("div");
      breakdown.className = "turn-report-treasury";
      breakdown.innerHTML = [
        `<span>未清理廢墟 <b>${impact.ruinCount}</b></span>`,
        `<span>受影響建築 <b>${impact.affectedBuildingCount}</b></span>`,
        `<span>實際滿意度 <b class="negative">−${formatRuinNeighborhoodValue(impact.actualSatisfactionLoss)}</b></span>`,
      ].join("");
      ui.turnReport.appendChild(breakdown);
    }
  });
  if (report.satisfactionBase) {
    const explanation = document.createElement("div");
    explanation.className = "satisfaction-explanation";
    const base = report.satisfactionBase;
    const starting = report.startingSatisfaction;
    const ending = report.endingSatisfaction;
    const baseParts = [
      ["安全", base.safety],
      ["生態", base.environment],
      ["財政狀態", base.fiscalStatus],
      ["財政繁榮", base.economicProsperity],
      ["城市服務", base.cityService],
      ["防災設施", base.facility],
    ].map(([label, value]) => `${label} ${value >= 0 ? "+" : ""}${Math.round(value * 100)}`).join("、");
    const satisfactionChanges = report.phases
      .filter((phase) => phase.label !== "本季事件" && phase.changes.satisfaction)
      .map((phase) => `${phase.label} ${phase.changes.satisfaction > 0 ? "+" : ""}${phase.changes.satisfaction}`)
      .join("、");
    const eventImpact = report.eventImpact ?? { name: report.eventName, satisfactionDelta: 0, metricChanges: {} };
    const eventMetricLabels = { safety: "安全", environment: "生態", satisfaction: "滿意" };
    const eventOtherChanges = Object.entries(eventImpact.metricChanges ?? {})
      .filter(([key, value]) => key !== "satisfaction" && value !== 0)
      .map(([key, value]) => `${eventMetricLabels[key] ?? key} ${value > 0 ? "+" : ""}${value}`)
      .join("、");
    const eventSatisfactionText = eventImpact.satisfactionDelta
      ? `滿意 ${eventImpact.satisfactionDelta > 0 ? "+" : ""}${eventImpact.satisfactionDelta}`
      : "滿意無直接變化";
    const eventTone = eventImpact.satisfactionDelta > 0 ? "positive" : eventImpact.satisfactionDelta < 0 ? "negative" : "neutral";
    const resultDelta = ending - starting;
    const resultTone = resultDelta > 0 ? "positive" : resultDelta < 0 ? "negative" : "neutral";
    explanation.innerHTML = `<strong>滿意度原因</strong><span>基礎組成：${baseParts}</span><span class="event-satisfaction-impact ${eventTone}">事件影響：${escapeHtml(eventImpact.name)}｜${eventSatisfactionText}${eventOtherChanges ? `（${eventOtherChanges}）` : ""}</span>${satisfactionChanges ? `<span>其他本季修正：${satisfactionChanges}</span>` : ""}<b class="satisfaction-result ${resultTone}">本季結果：${starting} → ${ending}（${resultDelta >= 0 ? "+" : ""}${resultDelta}）</b>`;
    ui.satisfactionReport.appendChild(explanation);
  }
  const note = document.createElement("small");
  note.textContent = report.note;
  ui.turnReport.appendChild(note);
}

function selectTurnReportTab(tabName, moveFocus = false, persist = true) {
  ui.turnReportTabs.forEach((tab) => {
    const selected = tab.dataset.reportTab === tabName;
    tab.setAttribute("aria-selected", `${selected}`);
    tab.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) tab.focus();
  });
  ui.turnReport.hidden = tabName !== "metrics";
  ui.satisfactionReport.hidden = tabName !== "satisfaction";
  if (persist) saveUiPreferences();
}

function selectDisasterInfoTab(tabName = "stats", moveFocus = false, persist = true) {
  disasterInfoTab = tabName === "history" ? "history" : "stats";
  ui.disasterInfoTabs.forEach((tab) => {
    const selected = tab.dataset.disasterInfoTab === disasterInfoTab;
    tab.setAttribute("aria-selected", `${selected}`);
    tab.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) tab.focus();
  });
  ui.disasterStatsPanel.hidden = disasterInfoTab !== "stats";
  ui.disasterHistoryPanel.hidden = disasterInfoTab !== "history";
  if (persist) saveUiPreferences();
}

function detailsCollapsedHeight(panel) {
  const style = getComputedStyle(panel);
  const summary = panel.querySelector(":scope > summary");
  return summary.getBoundingClientRect().height
    + parseFloat(style.paddingTop)
    + parseFloat(style.paddingBottom)
    + parseFloat(style.borderTopWidth)
    + parseFloat(style.borderBottomWidth);
}

function setDetailsOpen(panel, open, animate = true) {
  const running = detailsAnimations.get(panel);
  const currentHeight = panel.getBoundingClientRect().height;
  running?.cancel();
  if (!animate || motionReduced() || !panel.animate) {
    panel.open = open;
    panel.style.removeProperty("height");
    panel.style.removeProperty("overflow");
    saveUiPreferences();
    return;
  }
  if (open) panel.open = true;
  panel.style.height = "auto";
  const targetHeight = open ? panel.scrollHeight : detailsCollapsedHeight(panel);
  panel.style.height = `${currentHeight}px`;
  panel.style.overflow = "hidden";
  const animation = panel.animate(
    [{ height: `${currentHeight}px` }, { height: `${targetHeight}px` }],
    { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  );
  detailsAnimations.set(panel, animation);
  animation.onfinish = () => {
    if (!open) panel.open = false;
    panel.style.removeProperty("height");
    panel.style.removeProperty("overflow");
    detailsAnimations.delete(panel);
    saveUiPreferences();
  };
  animation.oncancel = () => {
    panel.style.removeProperty("height");
    panel.style.removeProperty("overflow");
  };
}

function setupAnimatedDetails(panel) {
  const summary = panel.querySelector(":scope > summary");
  summary?.addEventListener("click", (event) => {
    event.preventDefault();
    const running = detailsAnimations.get(panel);
    const intendedOpen = running ? !panel.dataset.targetOpen : !panel.open;
    panel.dataset.targetOpen = intendedOpen ? "open" : "";
    setDetailsOpen(panel, intendedOpen);
  });
}

function setAllInformationPanels(open) {
  [ui.turnReportPanel, ui.maintenancePanel].forEach((panel) => {
    panel.dataset.targetOpen = open ? "open" : "";
    setDetailsOpen(panel, open);
  });
}

function formatDisasterLocation(result) {
  return `${result.buildingName}｜座標${formatTileCoordinate(result.x, result.y)}`;
}

function formatLegacyDisasterLocations(value) {
  return String(value ?? "").replace(/座標[（(](\d+)[，,]\s*(\d+)[）)]/g, (_, column, row) => (
    `座標${formatTileCoordinate(Number(column) - 1, Number(row) - 1)}`
  ));
}

function disasterHistoryAssetKeys(result) {
  const beforeAssetKey = result.beforeHp <= 40
    ? damagedAssetKeyForBuilding(result.building) ?? result.building
    : result.building;
  const afterAssetKey = result.collapsed || result.afterHp <= 0
    ? RUIN_FOUNDATION
    : result.afterHp <= 40
      ? damagedAssetKeyForBuilding(result.building) ?? result.building
      : result.building;
  return { beforeAssetKey, afterAssetKey };
}

function disasterHistoryAssetSource(assetKey) {
  return loadedAssetSources[assetKey] ?? assetPaths[assetKey]?.[0] ?? "";
}

function recordMonitoringStationDisaster(observers, type, disasterKey, scale, season, results, variant = null, chain = {}) {
  observers.forEach((station) => {
    if (disasterKey === "rain") {
      const duplicate = state.monitoringRecords.some((record) => (
        record.stationId === station.id && record.turn === state.turn && record.disasterKey === "rain"
        && (record.chainId ?? null) === (chain.chainId ?? null)
      ));
      if (!duplicate) state.monitoringRecords.unshift({
        stationId: station.id,
        stationX: station.x,
        stationY: station.y,
        stationStartedTurn: station.startedTurn,
        turn: state.turn,
        year: currentYear(),
        season: season.label,
        type,
        disasterKey,
        variantKey: variant?.key ?? null,
        variantLabel: variant?.label ?? type,
        scaleKey: scale.key,
        scaleLabel: disasterScaleRangeLabel(scale),
        chainId: chain.chainId ?? null,
        chainRole: chain.chainRole ?? null,
        observationOnly: true,
        affectedCount: 0,
        totalDamage: 0,
        collapsedCount: 0,
        affectedTiles: [],
        sites: [],
      });
      return;
    }
    const monitoredSites = results.filter((result) => RULE_MATH.monitoringStationCovers(
      station.x,
      station.y,
      result.x,
      result.y,
    ));
    if (!monitoredSites.length) return;
    const duplicate = state.monitoringRecords.some((record) => (
      record.stationId === station.id
      && record.turn === state.turn
      && record.disasterKey === disasterKey
      && (record.chainRole ?? null) === (chain.chainRole ?? null)
    ));
    if (duplicate) return;
    state.monitoringRecords.unshift({
      stationId: station.id,
      stationX: station.x,
      stationY: station.y,
      stationStartedTurn: station.startedTurn,
      turn: state.turn,
      year: currentYear(),
      season: season.label,
      type,
      disasterKey,
      variantKey: variant?.key ?? null,
      variantLabel: variant?.label ?? type,
      scaleKey: scale.key,
      scaleLabel: disasterScaleRangeLabel(scale),
      chainId: chain.chainId ?? null,
      chainRole: chain.chainRole ?? null,
      affectedCount: monitoredSites.length,
      totalDamage: monitoredSites.reduce((sum, site) => sum + site.damage, 0),
      collapsedCount: monitoredSites.filter((site) => site.collapsed).length,
      affectedTiles: monitoredSites.map(({ x, y }) => ({ x, y })),
      sites: monitoredSites.map(({ x, y, building, buildingName, beforeHp, afterHp, damage, collapsed, populationBefore, populationAfter, populationLoss, populationRelocated }) => ({
        x,
        y,
        building,
        buildingName,
        beforeHp,
        afterHp,
        damage,
        collapsed,
        populationBefore,
        populationAfter,
        populationLoss,
        populationRelocated: populationRelocated ?? 0,
      })),
    });
  });
}

function addDisasterHistoryRecord(type, disasterKey, scale, season, results, populationLoss, satisfactionLoss, collapsedCount, buildingImpact = {}, variant = null, chain = {}, satisfactionBreakdown = {}) {
  const totalDamage = results.reduce((sum, result) => sum + result.damage, 0);
  const locations = results.slice(0, 3).map(formatDisasterLocation);
  const hiddenCount = Math.max(0, results.length - locations.length);
  state.disasterStats.populationLoss += populationLoss;
  state.disasterStats.collapsedBuildings += collapsedCount;
  state.disasterStats.byType[type] = (state.disasterStats.byType[type] ?? 0) + 1;
  if (variant?.key) state.disasterStats.byVariant[variant.key] = (state.disasterStats.byVariant[variant.key] ?? 0) + 1;
  state.disasterHistory.unshift({
    type,
    disasterKey,
    variantKey: variant?.key ?? null,
    variantLabel: variant?.label ?? type,
    chainId: chain.chainId ?? null,
    chainRole: chain.chainRole ?? null,
    learningEventId: chain.learningEventId ?? null,
    year: currentYear(),
    season: season.label,
    title: `${variant?.label ?? type}｜${disasterScaleRangeLabel(scale)}`,
    time: `第 ${currentYear()} 年 ${season.label}`,
    affectedCount: results.length,
    collapsedCount,
    locations: `${locations.join("、")}${hiddenCount ? ` 等 ${results.length} 處` : ""}`,
    sites: results.slice(0, 3).map((result) => ({
      x: result.x,
      y: result.y,
      building: result.building,
      buildingName: result.buildingName,
      beforeHp: result.beforeHp,
      afterHp: result.afterHp,
      damage: result.damage,
      collapsed: result.collapsed,
      populationBefore: result.populationBefore,
      populationAfter: result.populationAfter,
      populationLoss: result.populationLoss,
      populationRelocated: result.populationRelocated ?? 0,
      ...disasterHistoryAssetKeys(result),
    })),
    affectedTiles: results.map(({ x, y }) => ({ x, y })),
    hiddenSiteCount: hiddenCount,
    buildingImpact: { ...buildingImpact },
    satisfactionBreakdown: {
      base: satisfactionBreakdown.base ?? satisfactionLoss,
      buildingImpact: satisfactionBreakdown.buildingImpact ?? 0,
      collapsePenalty: satisfactionBreakdown.collapsePenalty ?? 0,
      total: satisfactionLoss,
    },
    loss: `耐久 -${totalDamage}、人口 -${populationLoss}、滿意 -${Math.round(satisfactionLoss * 100)}、倒塌 ${collapsedCount}`,
  });
}

function mostFrequentDisasterText() {
  const entries = Object.entries(state.disasterStats.byType);
  if (!entries.length) return "尚無";
  const [type, count] = entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant"))[0];
  return `${type} ${count} 次`;
}

function disasterRecordYear(record) {
  if (Number.isInteger(record.year)) return record.year;
  const match = `${record.time ?? ""}`.match(/第\s*(\d+)\s*年/);
  return match ? Number(match[1]) : null;
}

function disasterRecordKey(record) {
  if (record.disasterKey === "exploration") return "exploration";
  if (disasterDefinitions.some((definition) => definition.key === record.disasterKey)) return record.disasterKey;
  return disasterDefinitions.find((definition) => record.type === definition.type || `${record.title ?? ""}`.includes(definition.type))?.key ?? "unknown";
}

function renderDisasterHistoryFilters() {
  if (!ui.disasterYearFilter || !ui.disasterTypeFilter) return;
  const years = [...new Set(state.disasterHistory.map(disasterRecordYear).filter(Number.isInteger))].sort((a, b) => b - a);
  ui.disasterYearFilter.replaceChildren();
  const allYears = document.createElement("option");
  allYears.value = "all";
  allYears.textContent = "全部年份";
  ui.disasterYearFilter.appendChild(allYears);
  years.forEach((year) => {
    const option = document.createElement("option");
    option.value = `${year}`;
    option.textContent = `第 ${year} 年`;
    ui.disasterYearFilter.appendChild(option);
  });
  if (!years.some((year) => `${year}` === disasterHistoryFilterYear)) disasterHistoryFilterYear = "all";
  ui.disasterYearFilter.value = disasterHistoryFilterYear;
  ui.disasterTypeFilter.value = disasterHistoryFilterType;
  ui.disasterYearFilter.disabled = !state.disasterHistory.length;
  ui.disasterTypeFilter.disabled = !state.disasterHistory.length;
}

function createDisasterTypeIcon(record) {
  const key = disasterRecordKey(record);
  const icon = document.createElement("span");
  icon.className = `disaster-type-icon disaster-type-icon-${key}`;
  icon.setAttribute("aria-hidden", "true");
  const glyph = document.createElement("span");
  glyph.className = "disaster-type-glyph";
  icon.appendChild(glyph);
  return icon;
}

function renderDisasterStats() {
  if (!ui.disasterStats) return;
  const disasterCount = Object.values(state.disasterStats.byType).reduce((sum, count) => sum + count, 0);
  ui.disasterCount.textContent = `${disasterCount} 次`;
  ui.disasterCount.closest(".bureau-heading-surface")?.setAttribute("aria-label", `災害應變中心：累計災害 ${ui.disasterCount.textContent}`);
  const stats = [
    { label: "累計人口損失", value: state.disasterStats.populationLoss, iconClass: "population-icon disaster-loss-icon" },
    { label: "累計倒塌建築", value: state.disasterStats.collapsedBuildings, iconClass: "collapsed-building-icon" },
    { label: "最常發生災害", value: mostFrequentDisasterText(), iconClass: "frequent-disaster-icon" },
    {
      label: "地震深度",
      value: `深層 ${state.disasterStats.byVariant.deep ?? 0}｜淺層 ${state.disasterStats.byVariant.shallow ?? 0}`,
      disasterKey: "earthquake",
      variant: true,
    },
    {
      label: "颱風強度",
      value: `輕度 ${state.disasterStats.byVariant.light ?? 0}｜中度 ${state.disasterStats.byVariant.moderate ?? 0}｜強烈 ${state.disasterStats.byVariant.severe ?? 0}`,
      disasterKey: "typhoon",
      variant: true,
    },
  ];

  ui.disasterStats.replaceChildren();
  stats.forEach((stat) => {
    const item = document.createElement("div");
    item.className = `disaster-stat${stat.variant ? " disaster-variant-stat" : ""}`;

    const heading = document.createElement("div");
    heading.className = "disaster-stat-heading";

    const icon = stat.disasterKey
      ? createDisasterTypeIcon({ disasterKey: stat.disasterKey })
      : document.createElement("span");
    if (stat.disasterKey) {
      icon.classList.add("disaster-stat-icon");
    } else {
      icon.className = `metric-icon simple-icon disaster-stat-icon ${stat.iconClass}`;
      icon.setAttribute("aria-hidden", "true");
      const glyph = document.createElement("span");
      glyph.className = "icon-glyph";
      icon.appendChild(glyph);
    }

    const label = document.createElement("span");
    label.textContent = stat.label;
    heading.append(icon, label);

    const value = document.createElement("strong");
    value.textContent = `${stat.value}`;

    item.append(heading, value);
    ui.disasterStats.appendChild(item);
  });
}

function renderDisasterHistory() {
  renderDisasterStats();
  renderDisasterHistoryFilters();
  if (!ui.disasterHistory) return;
  ui.disasterHistory.replaceChildren();

  if (!state.disasterHistory.length) {
    ui.disasterHistory.textContent = "尚無災害紀錄。";
    ui.disasterFilterResult.textContent = "";
    return;
  }

  const filteredRecords = state.disasterHistory.filter((record) => {
    const matchesYear = disasterHistoryFilterYear === "all" || `${disasterRecordYear(record)}` === disasterHistoryFilterYear;
    const matchesType = disasterHistoryFilterType === "all" || disasterRecordKey(record) === disasterHistoryFilterType;
    return matchesYear && matchesType;
  });
  ui.disasterFilterResult.textContent = `顯示 ${filteredRecords.length}／${state.disasterHistory.length} 筆紀錄`;
  if (!filteredRecords.length) {
    ui.disasterHistory.textContent = "沒有符合篩選條件的災害紀錄。";
    return;
  }

  filteredRecords.forEach((record) => {
    const item = document.createElement("article");
    item.className = "disaster-record";

    const titleRow = document.createElement("div");
    titleRow.className = "disaster-record-title";
    const title = document.createElement("strong");
    title.textContent = `${record.time}｜${record.title}`;
    titleRow.append(createDisasterTypeIcon(record), title);

    const locations = document.createElement("span");
    locations.className = "disaster-record-locations";
    locations.textContent = `受災地點：${record.affectedCount ?? record.sites?.length ?? 0} 處`;

    const sites = document.createElement("div");
    sites.className = "disaster-sites";
    if (Array.isArray(record.sites) && record.sites.length) {
      record.sites.forEach((site) => {
        const siteItem = document.createElement("button");
        siteItem.type = "button";
        siteItem.className = "disaster-site";
        siteItem.title = "在地圖上查看此受災地點";
        siteItem.setAttribute("aria-label", `查看${site.buildingName}受災地點，座標${formatTileCoordinate(site.x, site.y)}`);
        siteItem.addEventListener("click", () => {
          startDisasterHistoryHighlight(record, site);
          focusMapTile(site.x, site.y);
        });

        const images = document.createElement("div");
        images.className = "disaster-site-images";
        const beforeImage = document.createElement("img");
        beforeImage.src = disasterHistoryAssetSource(site.beforeAssetKey);
        beforeImage.alt = `${site.buildingName}受災前`;
        const arrow = document.createElement("span");
        arrow.className = "disaster-site-arrow";
        arrow.textContent = "→";
        arrow.setAttribute("aria-hidden", "true");
        const afterImage = document.createElement("img");
        afterImage.src = disasterHistoryAssetSource(site.afterAssetKey);
        afterImage.alt = site.collapsed ? `${site.buildingName}倒塌後` : `${site.buildingName}受災後`;
        images.append(beforeImage, arrow, afterImage);

        const detail = document.createElement("div");
        detail.className = "disaster-site-detail";
        const siteName = document.createElement("b");
        siteName.textContent = `${site.buildingName}｜座標${formatTileCoordinate(site.x, site.y)}`;
        const hp = document.createElement("small");
        hp.textContent = `耐久 ${site.beforeHp} → ${site.afterHp}${site.collapsed ? "｜倒塌" : ""}｜人口 ${site.populationBefore ?? 0} → ${site.populationAfter ?? 0}${site.populationRelocated > 0 ? `（遷移 ${site.populationRelocated}）` : ""}`;
        detail.append(siteName, hp);
        siteItem.append(images, detail);
        sites.appendChild(siteItem);
      });
      if (record.hiddenSiteCount > 0) {
        const more = document.createElement("small");
        more.className = "disaster-sites-more";
        more.textContent = `另有 ${record.hiddenSiteCount} 處受災地點`;
        sites.appendChild(more);
      }
    } else {
      locations.textContent = `受災地點：${formatLegacyDisasterLocations(record.locations)}`;
    }

    const loss = document.createElement("small");
    loss.textContent = `損失：${record.loss}`;

    const learningCycle = disasterLearningCycle(record.learningEventId);
    const learningButton = learningCycle ? document.createElement("button") : null;
    if (learningButton) {
      learningButton.type = "button";
      learningButton.className = "disaster-learning-entry";
      learningButton.textContent = `${["pending"].includes(learningCycle.status) ? "開始" : ["deferred", "in_progress"].includes(learningCycle.status) ? "繼續" : "查看"}市民回報｜${disasterLearningStatusLabel(learningCycle.status)}`;
      learningButton.disabled = learningCycle.status === "skipped";
      learningButton.addEventListener("click", () => openDisasterLearning(learningCycle.eventId));
    }

    item.append(titleRow, locations);
    if (sites.childElementCount) item.appendChild(sites);
    item.appendChild(loss);
    if (learningButton) item.appendChild(learningButton);
    ui.disasterHistory.appendChild(item);
  });
}

function transitionDialogAdvisorPortrait(src) {
  const current = ui.dialogAdvisorImage;
  const previous = ui.dialogAdvisorPrevious;
  if (current.getAttribute("src") === src) return;
  if (motionReduced()) {
    previous.classList.remove("visible");
    current.classList.remove("entering");
    current.src = src;
    return;
  }
  if (current.getAttribute("src")) {
    previous.src = current.currentSrc || current.src;
    previous.classList.add("visible");
  }
  current.classList.add("entering");
  current.src = src;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    current.classList.remove("entering");
    previous.classList.remove("visible");
  }));
}

function showMessage(title, body, html = "", advisor = null) {
  pendingDemolishTile = null;
  pendingCleanupTile = null;
  pendingUpgradeTile = null;
  ui.dialogOk.hidden = false;
  ui.dialogCancel.hidden = true;
  ui.dialogConfirmDemolish.hidden = true;
  ui.dialogConfirmCleanup.hidden = true;
  ui.dialogConfirmUpgrade.hidden = true;
  ui.dialogExportResearch.hidden = true;
  ui.dialog.classList.toggle("has-advisor", Boolean(advisor));
  ui.dialogAdvisor.hidden = !advisor;
  ui.dialogAdvisor.setAttribute("aria-hidden", advisor ? "false" : "true");
  if (advisor) {
    transitionDialogAdvisorPortrait(advisorPortraitSrc(advisor.role, advisor.mood));
    ui.dialogAdvisorRole.textContent = advisor.label;
  }
  ui.dialogAdvisorQuote.hidden = !advisor?.quote;
  ui.dialogAdvisorQuote.textContent = advisor?.quote ? `「${advisor.quote}」` : "";
  ui.dialogTitle.textContent = title;
  ui.dialogBody.textContent = body;
  if (html) ui.dialogBody.insertAdjacentHTML("beforeend", html);
  if (ui.dialog.open) return;
  if (typeof ui.dialog.showModal === "function") {
    ui.dialog.showModal();
    window.requestAnimationFrame(() => ui.dialog.classList.add("materialized"));
  }
  else alert(`${title}\n${body}`);
}

function showEndingMessage(title, body) {
  showMessage(title, body);
  ui.dialogExportResearch.hidden = !researchSessionReady();
}

function hideActionToast() {
  if (actionToastTimer !== null) window.clearTimeout(actionToastTimer);
  actionToastTimer = null;
  if (!ui.actionToast) return;
  ui.actionToast.classList.remove("show");
  ui.actionToast.setAttribute("aria-hidden", "true");
}

function showActionToast(message, building = null, tone = "success") {
  hideActionToast();
  ui.actionToast.classList.toggle("disaster-status", tone === "disaster");
  ui.actionToastText.textContent = message;
  const imageSource = building ? buildingCardImageSrc(building) : "";
  ui.actionToastIcon.hidden = false;
  ui.actionToastIcon.classList.toggle("is-generic", !imageSource);
  ui.actionToastImage.hidden = !imageSource;
  ui.actionToastImage.src = imageSource;
  ui.actionToastImage.alt = imageSource && buildingMeta[building] ? `${buildingMeta[building].label}縮圖` : "";
  ui.actionToast.setAttribute("aria-hidden", "false");
  window.requestAnimationFrame(() => ui.actionToast.classList.add("show"));
  actionToastTimer = window.setTimeout(hideActionToast, TEST_MODE ? 900 : 1600);
}

function signed(value) {
  return `${value >= 0 ? "+" : ""}${value}`;
}

function signedUpgradeValue(value) {
  const normalized = Math.abs(value) < 0.05 ? 0 : value;
  return `${normalized >= 0 ? "+" : ""}${normalized.toFixed(1)}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function metricHelpDefinitions() {
  const percent = (value) => `${Math.round(value * 100)}％`;
  const game = RULES.game;
  const economy = RULES.economy;
  const satisfaction = RULES.satisfaction;
  return {
    money: {
      label: "金幣",
      increase: [
        `每季由財政 × ${economy.fiscalMoneyRate} 與人口 × ${economy.populationMoneyRate} 分別貢獻收入。`,
        `第 1～${economy.startupGrantTurns} 季提供 ${economy.startupGrantPerTurn} 金幣行動撥款。`,
        `第 ${economy.startupGrantTurns + 1} 季起，結算後低於 ${economy.lowTreasuryGrantThreshold} 時補助 ${economy.lowTreasuryGrantPerTurn} 金幣。`,
      ],
      decrease: [
        "建造、探勘、修復、升級、拆除、清理及事件應對會支付金幣。",
        "防災設施維護費與城市服務成本會在季末扣除。",
      ],
      rules: [
        `財政貢獻率 ${percent(economy.fiscalMoneyRate)}；人口貢獻率 ${percent(economy.populationMoneyRate)}。`,
        `每棟已開發建築產生 ${economy.developedTileServiceCost} 點服務成本；人口超過 ${economy.highPopulationServiceThreshold} 後成本提高。`,
      ],
    },
    fiscal: {
      label: "財政",
      increase: [
        "商業、工業、觀光等經濟建築及其升級會提高財政。",
        "建築聯動與季事件也可能增加財政。",
      ],
      decrease: [
        "產業衝擊、污染事件、政策代價與部分建築效果會降低財政。",
      ],
      rules: [
        `財政每季以 ${percent(economy.fiscalMoneyRate)} 的係數貢獻金幣收入。`,
        "人口不會直接增加財政；人口以獨立係數貢獻金幣。",
        `財政低於 ${game.fiscalFailureThreshold} 且金幣為 ${game.moneyFailureThreshold} 時立即失敗。`,
      ],
    },
    population: {
      label: "人口",
      increase: [
        "住宅與部分建築效果、建築聯動及季事件會增加人口。",
        "升級發展建築可放大該建築原有的人口效果。",
      ],
      decrease: [
        "災害只扣除實際受災地塊的人口，並受應變與防護效果影響。",
        "人口事件與城市發展負面效果也可能造成人口流失。",
      ],
      rules: [
        "建築倒塌後，倖存人口會遷往耐久較高且仍有容量的地塊；遷移不改變城市人口總數。",
        `人口降至 ${game.populationFailureThreshold} 時立即失敗。`,
      ],
    },
    safety: {
      label: "安全",
      increase: [
        "防災設施、建築聯動與防災事件會提高安全。",
      ],
      decrease: [
        "已開發地塊的地質風險、高風險開發及部分建築負面效果會壓低安全。",
        "災害造成的損失與建築倒塌會帶來額外治理壓力。",
      ],
      rules: [
        `安全以開發區 ${percent(RULES.safety.developedWeight)}、未開發背景風險 ${percent(RULES.safety.backgroundWeight)} 混合計算。`,
        "防災設施降低災害發生後的損失，不會降低自然災害發生率。",
        `安全降至 ${game.safetyFailureThreshold} 時立即失敗。`,
      ],
    },
    environment: {
      label: "生態值",
      increase: [
        "綠地公園、生態保護區、觀光發展及環境事件可提升生態值。",
      ],
      decrease: [
        "工業區、開發密度、污染事件及部分政策代價會降低生態值。",
      ],
      rules: [
        `生態值連續 ${game.environmentFailureConsecutiveSeasons} 季低於 ${game.environmentFailureThreshold} 時，判定生態崩潰。`,
        "生態值也會直接參與滿意度基礎值計算。",
      ],
    },
    satisfaction: {
      label: "滿意度",
      increase: [
        "安全、生態值、財政繁榮、城市服務、金幣儲備及設施效果共同形成每季滿意度。",
        "建築聯動、短期任務獎勵與正向事件可協助城市發展。",
      ],
      decrease: [
        "災害人口損失、建築倒塌、服務不足、人口承載壓力及負面事件會降低滿意度。",
      ],
      rules: [
        `安全權重 ${percent(satisfaction.safetyWeight)}；生態值權重 ${percent(satisfaction.environmentWeight)}。`,
        `金幣由 0 增加至 ${satisfaction.reserveThreshold} 時，儲備評價會平滑提高；達標後取得完整加成。財政繁榮最多貢獻 ${Math.round(economy.prosperitySatisfactionMaximum * 100)} 點。`,
        `第 ${game.maxTurn} 季結算後，滿意度達 ${game.finalSatisfactionTarget} 即勝利。`,
      ],
    },
  };
}

function bureauHelpDefinitions() {
  return {
    works: {
      label: "工務局",
      duties: [
        "辦理地質探勘並提供已調查地塊的風險情報。",
        "執行建築升級、修復、拆除及廢墟清理工程。",
        `未清理廢墟會使鄰近 8 格的有效建築每棟造成滿意度 -${formatRuinNeighborhoodValue(RULES.ruins.adjacentBuildingSatisfactionPenalty)}／季；同一建築只計一次，全市每季最多 -${formatRuinNeighborhoodValue(RULES.ruins.neighborhoodSatisfactionPenaltyMaximum)}。`,
      ],
      status: () => {
        const impact = currentRuinNeighborhoodImpact();
        return [`目前廢墟 ${impact.ruinCount} 處｜影響 ${impact.affectedBuildingCount} 棟｜預估滿意度 -${formatRuinNeighborhoodValue(impact.satisfactionPenalty)}`];
      },
    },
    development: {
      label: "都市發展局",
      duties: [
        "規劃土地使用與城市建設。",
        "提供建築成本、城市數值效果與功能資訊。",
      ],
    },
    mayor: {
      label: "市長辦公室",
      duties: [
        "掌握四階段季節流程並推進本季行動。",
        "存檔、研究紀錄與市政資訊集中於地圖右上角設定選單。",
      ],
      status: () => [`目前提示：${ui.seasonPhaseHint?.textContent || "請先觀察地圖並規劃城市。"}`],
    },
    secretariat: {
      label: "秘書處",
      duties: [
        "彙整城市規劃、工具操作與事件流程提示。",
        "呈現本季災損報告及相關市政通報。",
      ],
    },
    disaster: {
      label: "災害應變中心",
      duties: [
        "彙整災害統計與歷次災害紀錄。",
        "提供紀錄篩選、受災建築資訊與災區定位。",
      ],
      status: () => [`累計災害：${ui.disasterCount?.textContent || "0 次"}`],
    },
  };
}

function metricHelpSection(title, items, className) {
  return `<section class="metric-help-section ${className}"><h3>${escapeHtml(title)}</h3><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>`;
}

function metricHelpHtml(metricKey) {
  const definition = metricHelpDefinitions()[metricKey];
  if (!definition) return "";
  return `<div class="metric-help-card"><header class="metric-help-header"><strong>${escapeHtml(definition.label)}</strong><span>數值如何變動</span></header>${metricHelpSection("增加方式", definition.increase, "increase")}${metricHelpSection("減少方式", definition.decrease, "decrease")}${metricHelpSection("關鍵規則", definition.rules, "rules")}</div>`;
}

function bureauHelpHtml(bureauKey) {
  const definition = bureauHelpDefinitions()[bureauKey];
  if (!definition) return "";
  const statusItems = definition.status?.() ?? [];
  return `<div class="metric-help-card bureau-help-card"><header class="metric-help-header"><strong>${escapeHtml(definition.label)}</strong><span>局處職掌</span></header>${metricHelpSection("主要工作", definition.duties, "rules")}${statusItems.length ? metricHelpSection("目前狀態", statusItems, "status") : ""}</div>`;
}

function helpButtonHtml(button) {
  if (button.dataset.bureauHelp) return bureauHelpHtml(button.dataset.bureauHelp);
  return metricHelpHtml(button.dataset.metricHelp);
}

let activeMetricHelpButton = null;
let metricHelpPinned = false;

function positionMetricHelpTooltip(button) {
  const padding = 12;
  const gap = 8;
  const buttonRect = button.getBoundingClientRect();
  const tooltipRect = ui.metricHelpTooltip.getBoundingClientRect();
  let left = buttonRect.left + (buttonRect.width - tooltipRect.width) / 2;
  left = clamp(left, padding, Math.max(padding, window.innerWidth - tooltipRect.width - padding));
  const preferredTop = buttonRect.bottom + gap;
  const top = preferredTop + tooltipRect.height <= window.innerHeight - padding
    ? preferredTop
    : Math.max(padding, buttonRect.top - tooltipRect.height - gap);
  ui.metricHelpTooltip.style.left = `${left}px`;
  ui.metricHelpTooltip.style.top = `${top}px`;
}

function showMetricHelp(button, { pinned = false } = {}) {
  if (!button || !ui.metricHelpTooltip) return;
  if (activeMetricHelpButton && activeMetricHelpButton !== button) {
    activeMetricHelpButton.setAttribute("aria-expanded", "false");
  }
  activeMetricHelpButton = button;
  metricHelpPinned = pinned;
  ui.metricHelpTooltip.innerHTML = helpButtonHtml(button);
  ui.metricHelpTooltip.classList.add("show");
  ui.metricHelpTooltip.setAttribute("aria-hidden", "false");
  button.setAttribute("aria-expanded", "true");
  positionMetricHelpTooltip(button);
}

function hideMetricHelp({ force = false } = {}) {
  if (!force && metricHelpPinned) return;
  activeMetricHelpButton?.setAttribute("aria-expanded", "false");
  activeMetricHelpButton = null;
  metricHelpPinned = false;
  ui.metricHelpTooltip?.classList.remove("show");
  ui.metricHelpTooltip?.setAttribute("aria-hidden", "true");
}

function clampMetricHelpTooltipToViewport() {
  if (!activeMetricHelpButton || !ui.metricHelpTooltip?.classList.contains("show")) return;
  positionMetricHelpTooltip(activeMetricHelpButton);
}

function badgeImageSrc(key) {
  const badge = badgeMeta[key];
  return badge ? `${badgeRoot}${badge.file}` : "";
}

function renderBadgeList(keys, compact = false) {
  const uniqueKeys = [...new Set(keys)].filter((key) => badgeMeta[key]);
  if (!uniqueKeys.length) return "";
  const badges = uniqueKeys.map((key) => {
    const badge = badgeMeta[key];
    const label = escapeHtml(badge.label);
    const text = compact ? "" : `<span>${label}</span>`;
    return `<span class="effect-badge${compact ? " compact" : ""}" title="${label}" aria-label="${label}"><img src="${badgeImageSrc(key)}" alt="">${text}</span>`;
  }).join("");
  return `<div class="badge-list">${badges}</div>`;
}

function tooltipSection(title, body, className = "") {
  if (!body) return "";
  return `<section class="tooltip-section ${className}"><h3>${title}</h3>${body}</section>`;
}

function tooltipRuleRow(label, value, tone = "neutral") {
  return `<div class="tooltip-rule-row ${tone}"><span>${label}</span><b>${value}</b></div>`;
}

function tooltipHeader(title, typeLabel, costLabel, danger = false) {
  return `<header class="tooltip-header${danger ? " danger" : ""}"><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(typeLabel)}</small></span><b class="tooltip-cost"><span class="metric-icon coin-icon" aria-hidden="true">$</span>${escapeHtml(costLabel)}</b></header>`;
}

function toolTooltipHtml(title, costLabel, rows, danger = false) {
  return `<div class="effect-tooltip tool-tooltip">${tooltipHeader(title, "建設工具", costLabel, danger)}${tooltipSection("使用方式", rows.map((row) => tooltipRuleRow(row.label, row.value, row.tone)).join(""))}</div>`;
}

function percentageLabel(value) {
  return `${Math.round((Number(value) || 0) * 100)}％`;
}

function buildingTypeLabel(type) {
  if (disasterFacilities.includes(type)) return "公共防災設施";
  if (type === Building.ECO_PARK) return "環境保育設施";
  return "城市發展建築";
}

function buildingSpecialTooltipRows(type) {
  const mitigation = RULES.disaster.facilityMitigation;
  if (RULES.upgrades.supportedBuildings.includes(type)) {
    return [tooltipRuleRow("建築升級", "第 3 年起可升至 Lv3，正負效果同步放大", "neutral")];
  }
  if (type === Building.ECO_PARK) {
    return [tooltipRuleRow("生態緩衝", "可與觀光區及工業區形成聯動", "positive")];
  }
  if (type === Building.SHELTER) {
    return [
      tooltipRuleRow("建築防護", `地震 ${percentageLabel(mitigation.damage.shelter.earthquake)}｜颱風 ${percentageLabel(mitigation.damage.shelter.typhoon)}`, "positive"),
      tooltipRuleRow("人口保護", `地震、颱風、洪水 ${percentageLabel(mitigation.populationLoss.shelter.earthquake)}`, "positive"),
      tooltipRuleRow("作用範圍", "本站與鄰近 8 格", "neutral"),
    ];
  }
  if (type === Building.RETAINING_WALL) {
    return [
      tooltipRuleRow("建築防護", `土石流 ${percentageLabel(mitigation.damage.retainingWall.landslide)}｜落石 ${percentageLabel(mitigation.damage.retainingWall.rockfall)}`, "positive"),
      tooltipRuleRow("高風險選址", "山地或土石流潛勢達 60％時，財政 +2／季", "positive"),
      tooltipRuleRow("作用範圍", "本站與鄰近 8 格", "neutral"),
    ];
  }
  if (type === Building.DETENTION_BASIN) {
    return [
      tooltipRuleRow("建築防護", `洪水 ${percentageLabel(mitigation.damage.detentionBasin.flood)}`, "positive"),
      tooltipRuleRow("滿意保護", `洪水 ${percentageLabel(mitigation.satisfactionLoss.detentionBasin.flood)}`, "positive"),
      tooltipRuleRow("作用範圍", "本站與鄰近 8 格", "neutral"),
    ];
  }
  if (type === Building.MONITORING_STATION) {
    return [
      tooltipRuleRow("監測範圍", "本站與鄰近 8 格", "neutral"),
      tooltipRuleRow("紀錄內容", "豪雨觀測與各地塊實際災損", "positive"),
      tooltipRuleRow("災害減傷", "無", "neutral"),
    ];
  }
  if (type === Building.GREEN_PARK) {
    return [
      tooltipRuleRow("建築防護", `洪水 ${percentageLabel(mitigation.damage.greenPark.flood)}`, "positive"),
      tooltipRuleRow("滿意保護", `所有災害 ${percentageLabel(mitigation.satisfactionLoss.greenPark.all)}`, "positive"),
      tooltipRuleRow("作用範圍", "本站與鄰近 8 格", "neutral"),
    ];
  }
  return [];
}

function buildingTooltipHtml(type, level = 1) {
  const meta = buildingMeta[type];
  const normalizedLevel = RULE_MATH.buildingLevel(level);
  const specialRows = buildingSpecialTooltipRows(type).join("");
  const maintenanceRows = isDisasterFacility(type)
    ? [
        tooltipRuleRow("基礎費用", `${BASE_FACILITY_MAINTENANCE.toFixed(1)} 金幣／季`, "cost"),
        tooltipRuleRow("同類重疊", `每座鄰近同類 +${formatMaintenanceValue(FACILITY_OVERLAP_MAINTENANCE)}`, "cost"),
        tooltipRuleRow("單座上限", `${formatMaintenanceValue(MAX_FACILITY_MAINTENANCE)} 金幣／季`, "neutral"),
        tooltipRuleRow("城市扣款", "全市加總後四捨五入", "neutral"),
        state.eventModifiers.waiveNewFacilityMaintenance
          ? tooltipRuleRow("中央補助", "本季新建免維護，後續恢復標準費用", "positive")
          : "",
      ].join("")
    : tooltipRuleRow("每季費用", "無", "neutral");
  const synergyRows = adjacencySynergyRules
    .filter((rule) => rule.source === type || rule.target === type)
    .map((rule) => tooltipRuleRow(rule.label, escapeHtml(rule.description), rule.effects && Object.values(rule.effects).some((value) => value < 0) ? "negative" : "positive"))
    .join("");
  const levelLabel = RULES.upgrades.supportedBuildings.includes(type) ? `｜Lv${normalizedLevel}` : "";
  return `<div class="effect-tooltip building-info-tooltip">
    ${tooltipHeader(meta.label, `${buildingTypeLabel(type)}${levelLabel}`, `${eventCostFor(type)} 金幣`)}
    ${tooltipSection("主要功能", `<p class="building-tooltip-summary">${escapeHtml(buildingFunctionDescriptions[type])}</p>`)}
    ${tooltipSection("特殊功能", specialRows)}
    ${tooltipSection("每季維護費", maintenanceRows, "maintenance")}
    ${tooltipSection("主要聯動", synergyRows)}
  </div>`;
}

function showBuildingTooltip(event, type) {
  const level = RULES.upgrades.supportedBuildings.includes(type) ? (buildCardPreviewLevels.get(type) ?? 1) : 1;
  ui.buildTooltip.innerHTML = buildingTooltipHtml(type, level);
  ui.buildTooltip.dataset.buildingType = type;
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionBuildTooltip(event);
}

function showBuildingTooltipForElement(element, type) {
  const level = RULES.upgrades.supportedBuildings.includes(type) ? (buildCardPreviewLevels.get(type) ?? 1) : 1;
  ui.buildTooltip.innerHTML = buildingTooltipHtml(type, level);
  ui.buildTooltip.dataset.buildingType = type;
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionTooltipByElement(element);
}

function disasterMitigationBadgeHtml(disasterKey, hasDamageMitigation, hasPopulationMitigation, hasSatisfactionMitigation) {
  const keys = [];
  if (hasDamageMitigation) {
    keys.push(disasterBadgeKeys[disasterKey] ?? "allDisasterProtection", "buildingDamageDown");
  }
  if (hasPopulationMitigation) keys.push("populationProtection");
  if (hasSatisfactionMitigation) keys.push("satisfactionProtection");
  if (!keys.length) return "";
  return `<div class="disaster-badge-summary"><strong>本次發揮作用</strong>${renderBadgeList(keys)}</div>`;
}

function positionBuildTooltip(event) {
  const padding = 12;
  ui.buildTooltip.style.maxHeight = `${Math.max(160, window.innerHeight - padding * 2)}px`;
  const rect = ui.buildTooltip.getBoundingClientRect();
  const left = clamp(event.clientX + 14, padding, window.innerWidth - rect.width - padding);
  const top = clamp(event.clientY - rect.height - 12, padding, window.innerHeight - rect.height - padding);
  ui.buildTooltip.style.left = `${left}px`;
  ui.buildTooltip.style.top = `${top}px`;
}

function tooltipHoverSuperseded(event) {
  const focusedCard = document.activeElement?.closest?.(".build-button");
  return Boolean(focusedCard && focusedCard !== event.currentTarget);
}

function positionTooltipByElement(element) {
  const elementRect = element.getBoundingClientRect();
  const padding = 12;
  ui.buildTooltip.style.maxHeight = `${Math.max(160, window.innerHeight - padding * 2)}px`;
  const tooltipRect = ui.buildTooltip.getBoundingClientRect();
  const left = clamp(elementRect.left, padding, window.innerWidth - tooltipRect.width - padding);
  const preferredTop = elementRect.top - tooltipRect.height - 10;
  const top = preferredTop >= padding
    ? preferredTop
    : Math.min(window.innerHeight - tooltipRect.height - padding, elementRect.bottom + 10);
  ui.buildTooltip.style.left = `${left}px`;
  ui.buildTooltip.style.top = `${top}px`;
}

function clampBuildTooltipToViewport() {
  if (!ui.buildTooltip.classList.contains("show")) return;
  const padding = 12;
  ui.buildTooltip.style.maxHeight = `${Math.max(160, window.innerHeight - padding * 2)}px`;
  window.requestAnimationFrame(() => {
    const rect = ui.buildTooltip.getBoundingClientRect();
    const left = clamp(rect.left, padding, Math.max(padding, window.innerWidth - rect.width - padding));
    const top = clamp(rect.top, padding, Math.max(padding, window.innerHeight - rect.height - padding));
    ui.buildTooltip.style.left = `${left}px`;
    ui.buildTooltip.style.top = `${top}px`;
  });
}

function showRepairTooltip(event) {
  if (tooltipHoverSuperseded(event)) return;
  ui.buildTooltip.innerHTML = toolTooltipHtml("修復建築", "依損壞計費", [
    { label: "目標", value: "受損建築", tone: "neutral" },
    { label: "修復結果", value: "耐久度恢復至 100", tone: "positive" },
    { label: "費用", value: "每缺少 20 耐久度需 1 金幣", tone: "cost" },
  ]);
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionBuildTooltip(event);
}

function showRepairTooltipForElement(element) {
  ui.buildTooltip.innerHTML = toolTooltipHtml("修復建築", "依損壞計費", [
    { label: "目標", value: "受損建築", tone: "neutral" },
    { label: "修復結果", value: "耐久度恢復至 100", tone: "positive" },
    { label: "費用", value: "每缺少 20 耐久度需 1 金幣", tone: "cost" },
  ]);
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionTooltipByElement(element);
}

function showDemolishTooltip(event) {
  if (tooltipHoverSuperseded(event)) return;
  ui.buildTooltip.innerHTML = toolTooltipHtml("拆除建築", `${DEMOLITION_COST} 金幣`, [
    { label: "目標", value: "已有建築的地塊", tone: "neutral" },
    { label: "拆除結果", value: "移除建築並清空耐久度", tone: "negative" },
    { label: "建設成本", value: "不退還", tone: "negative" },
  ], true);
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionBuildTooltip(event);
}

function showDemolishTooltipForElement(element) {
  ui.buildTooltip.innerHTML = toolTooltipHtml("拆除建築", `${DEMOLITION_COST} 金幣`, [
    { label: "目標", value: "已有建築的地塊", tone: "neutral" },
    { label: "拆除結果", value: "移除建築並清空耐久度", tone: "negative" },
    { label: "建設成本", value: "不退還", tone: "negative" },
  ], true);
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionTooltipByElement(element);
}

function cleanupTooltipHtml() {
  return toolTooltipHtml("清理廢墟", `${RUIN_CLEANUP_COST} 金幣`, [
    { label: "目標", value: "殘破地基", tone: "neutral" },
    { label: "清理結果", value: "恢復為可建造空地", tone: "positive" },
    { label: "城市數值", value: "不變", tone: "neutral" },
    { label: "原建設成本", value: "不退還", tone: "negative" },
  ], true);
}

function showCleanupTooltip(event) {
  if (tooltipHoverSuperseded(event)) return;
  ui.buildTooltip.innerHTML = cleanupTooltipHtml();
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionBuildTooltip(event);
}

function showCleanupTooltipForElement(element) {
  ui.buildTooltip.innerHTML = cleanupTooltipHtml();
  ui.buildTooltip.classList.add("show");
  ui.buildTooltip.setAttribute("aria-hidden", "false");
  positionTooltipByElement(element);
}

function hideBuildTooltip() {
  ui.buildTooltip.classList.remove("show");
  ui.buildTooltip.setAttribute("aria-hidden", "true");
  delete ui.buildTooltip.dataset.buildingType;
}

function placementError(tile, building) {
  if (tile.building !== Building.NONE) return "此處已有建築，請選擇空地。";
  if (tile.coastRole === "sea") return "近海地塊不可建造，請將建設配置於內排岸線或其他陸地。";
  if (tile.terrain === Terrain.RIVER) return "河流地塊不可直接建造，請保留河道作為排水與緩衝空間。";
  if (tile.terrain === Terrain.MOUNTAIN && ![Building.ECO_PARK, Building.GREEN_PARK, Building.TOURISM, Building.RETAINING_WALL, Building.MONITORING_STATION].includes(building)) {
    return "山地坡度與災害潛勢較高，目前只允許生態保護區、綠地公園、觀光區、擋土牆或防災監測站。";
  }
  if (building === Building.INDUSTRIAL && tile.terrain === Terrain.COAST) {
    return "海岸地區暫不允許工業區，避免暴潮與污染風險疊加。";
  }
  return "";
}

function buildOnTile(tile) {
  const meta = buildingMeta[selectedBuild];
  const isFreeResidentialRebuild = isFreeResidentialRebuildForTile(tile);
  if (isFreeResidentialRebuild) {
    const beforeHp = tile.hp;
    selectedTile = tile;
    tile.hp = 100;
    tile.isStarterBuilding = false;
    state.eventModifiers.freeResidentialRebuild = false;
    state.currentEvent.text = "已完成一棟住宅免費重建。";
    upsertExplorationEntry("", {
      type: "construction",
      title: `${meta.label}免費重建`,
      summary: `${formatTileCoordinate(tile.x, tile.y)}｜耐久 ${beforeHp} → 100，恢復城市使用。`,
      detail: "都市更新事件｜金幣 -0",
      metricChanges: { money: 0 },
      locations: [{ x: tile.x, y: tile.y }],
      relatedKey: selectedBuild,
    });
    updateEventStatus();
    clearDisasterRecoveryCandidate(tile);
    recordSeasonMissionAction("build", tile);
    recordDisasterLearningActualAction("rebuild", tile, { building: Building.RESIDENTIAL, cost: 0 });
    refreshVisibleMetrics();
    updateHud();
    updateTileInfo(tile);
    clearBuildSelection();
    startConstructionCompletionAnimation(tile);
    showActionToast(`${meta.label}重建完成${taskProgressToastSuffix()}`, tile.building);
    render();
    return;
  }

  const error = placementError(tile, selectedBuild);
  selectedTile = tile;
  updateTileInfo(tile);

  if (error) {
    showMessage("無法建造", error);
    return;
  }

  const cost = buildCostForTile(tile);
  if (state.money < cost) {
    showMessage("金幣不足", `需要金幣 ${cost}，請等待收入或調整建設順序。`);
    return;
  }

  const builtBuilding = selectedBuild;
  state.money -= cost;
  tile.building = builtBuilding;
  tile.level = 1;
  tile.hp = 100;
  tile.isStarterBuilding = false;
  tile.researchPlayerBuilt = !isDisasterFacility(builtBuilding);
  if (builtBuilding === Building.MONITORING_STATION) {
    tile.monitoringStationId = null;
    tile.monitoringStartedTurn = null;
    ensureMonitoringStationIdentity(tile);
  }
  state.ruins = state.ruins.filter((pos) => pos.x !== tile.x || pos.y !== tile.y);
  clearDisasterRecoveryCandidate(tile);
  upsertExplorationEntry("", {
    type: "construction",
    title: `建造${meta.label}`,
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜完成 Lv1 建設。`,
    detail: `金幣 -${cost}`,
    metricChanges: { money: -cost },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: builtBuilding,
  });
  if (state.eventModifiers.freeBuildOptions?.includes(selectedBuild)) {
    state.eventModifiers.freeBuildOptions = [];
    state.currentEvent.text = `已使用中央補助免費建造${meta.label}。`;
    updateEventStatus();
    setupBuildButtons();
  }
  if (state.eventModifiers.waiveNewFacilityMaintenance && isDisasterFacility(builtBuilding)) {
    state.seasonFlow.waivedMaintenanceTiles.push({ x: tile.x, y: tile.y });
    state.eventModifiers.waiveNewFacilityMaintenance = false;
  }
  recordSeasonMissionAction("build", tile);
  recordDisasterLearningActualAction("build", tile, { building: builtBuilding, cost });
  refreshVisibleMetrics();
  updateHud();
  updateTileInfo(tile);
  clearBuildSelection();
  startConstructionCompletionAnimation(tile);
  showActionToast(`${cost > 0 ? `${meta.label}建造完成｜金幣 -${cost}` : `${meta.label}免費建造完成`}${taskProgressToastSuffix()}`, tile.building);
  render();
  checkEnding();
}

function previewTouchBuild(tile, event) {
  const building = selectedBuild;
  const freeRebuild = isFreeResidentialRebuildForTile(tile, building);
  const error = freeRebuild ? "" : placementError(tile, building);
  selectedTile = tile;
  clearTouchBuildPreview();

  if (error) {
    updateTileInfo(tile);
    showMessage("無法建造", error);
    renderMaintenancePanel();
    render();
    return;
  }

  const cost = buildCostForTile(tile, building);
  if (state.money < cost) {
    updateTileInfo(tile);
    showMessage("金幣不足", `需要金幣 ${cost}，請等待收入或調整建設順序。`);
    renderMaintenancePanel();
    render();
    return;
  }

  pendingTouchBuild = { x: tile.x, y: tile.y, building };
  hoverTile = { x: tile.x, y: tile.y };
  updateTileInfo(tile);
  renderMaintenancePanel();
  render();
  updateMapTooltip(tile, event);
}

function repairCost(tile) {
  if (tile.building === Building.NONE || tile.hp >= 100) return 0;
  return Math.max(1, Math.ceil((100 - tile.hp) / 20));
}

function upgradeCostForTile(tile) {
  const nextLevel = RULE_MATH.buildingLevel(tile.level) + 1;
  const costDelta = (state.eventModifiers.costDelta ?? 0)
    + eventModifierValue("buildingCostDelta", tile.building, 0);
  return RULE_MATH.upgradeCost(tile.building, nextLevel, costDelta);
}

function upgradeEffectDifferenceHtml(tile) {
  const effects = buildingTurnEffects[tile.building] ?? {};
  const currentLevel = RULE_MATH.buildingLevel(tile.level);
  const nextLevel = currentLevel + 1;
  const currentMultiplier = RULE_MATH.upgradeEffectMultiplier(currentLevel);
  const nextMultiplier = RULE_MATH.upgradeEffectMultiplier(nextLevel);
  return Object.entries(effects)
    .filter(([, value]) => value !== 0)
    .map(([metric, value]) => `<span class="${value > 0 ? "positive" : "negative"}">${escapeHtml(responseMetricLabels[metric] ?? metric)} ${signedUpgradeValue(value * currentMultiplier)} → ${signedUpgradeValue(value * nextMultiplier)}</span>`)
    .join("");
}

function upgradeTile(tile) {
  selectedTile = tile;
  updateTileInfo(tile);
  if (state.turn < RULES.upgrades.unlockTurn) {
    showMessage("尚未開放", "建築升級將於第 3 年、第 9 季開放。");
    return;
  }
  if (!RULES.upgrades.supportedBuildings.includes(tile.building)) {
    showMessage("無法升級", "請選擇住宅區、商業區、工業區或觀光區。");
    return;
  }
  const currentLevel = RULE_MATH.buildingLevel(tile.level);
  if (currentLevel >= 3) {
    showMessage("已達最高等級", `${buildingMeta[tile.building].label}目前已是 Lv3。`);
    return;
  }
  if (tile.hp !== 100) {
    showMessage("需要先修復", `升級前耐久度必須為 100，目前為 ${tile.hp}。`);
    return;
  }
  const cost = upgradeCostForTile(tile);
  if (state.money < cost) {
    showMessage("金幣不足", `升級需要金幣 ${cost}，目前金幣不足。`);
    return;
  }
  pendingUpgradeTile = tile;
  const nextLevel = currentLevel + 1;
  const currentSource = loadedAssetSources[buildingVisualAssetKey(tile)] ?? assetPaths[buildingVisualAssetKey(tile)]?.[0] ?? "";
  const nextKey = UPGRADE_ASSET_KEYS[tile.building][nextLevel];
  const nextSource = loadedAssetSources[nextKey] ?? assetPaths[nextKey]?.[0] ?? "";
  ui.dialogOk.hidden = true;
  ui.dialogCancel.hidden = false;
  ui.dialogConfirmDemolish.hidden = true;
  ui.dialogConfirmCleanup.hidden = true;
  ui.dialogConfirmUpgrade.hidden = false;
  ui.dialogTitle.textContent = "確認升級";
  ui.dialogBody.innerHTML = `
    <div class="upgrade-confirm-visuals">
      <figure><img src="${currentSource}" alt="目前等級"><figcaption>Lv${currentLevel}</figcaption></figure>
      <span aria-hidden="true">→</span>
      <figure><img src="${nextSource}" alt="下一等級"><figcaption>Lv${nextLevel}</figcaption></figure>
    </div>
    <p><strong>${escapeHtml(buildingMeta[tile.building].label)}｜座標${formatTileCoordinate(tile.x, tile.y)}</strong><br>升級費用：${cost} 金幣</p>
    <div class="upgrade-effect-difference">${upgradeEffectDifferenceHtml(tile)}</div>
    <small>事件額外效果與建築聯動不套用等級倍率。</small>`;
  if (ui.dialog.open) ui.dialog.close();
  ui.dialog.showModal?.();
  window.requestAnimationFrame(() => ui.dialog.classList.add("materialized"));
}

function confirmUpgradeTile() {
  const tile = pendingUpgradeTile;
  pendingUpgradeTile = null;
  if (!tile || !RULES.upgrades.supportedBuildings.includes(tile.building)) return;
  const cost = upgradeCostForTile(tile);
  if (state.money < cost || tile.hp !== 100 || RULE_MATH.buildingLevel(tile.level) >= 3) {
    if (ui.dialog.open) ui.dialog.close();
    showMessage("無法升級", "建築狀態或金幣已變更，請重新確認。");
    return;
  }
  state.money -= cost;
  tile.level = RULE_MATH.buildingLevel(tile.level) + 1;
  tile.isStarterBuilding = false;
  upgradeMode = false;
  if (ui.dialog.open) ui.dialog.close();
  upsertExplorationEntry("", {
    type: "construction",
    title: `升級${buildingMeta[tile.building].label}`,
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜Lv${tile.level - 1} → Lv${tile.level}`,
    detail: `金幣 -${cost}`,
    metricChanges: { money: -cost },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: tile.building,
  });
  setupBuildButtons();
  refreshVisibleMetrics();
  updateHud();
  showActionToast(`${buildingMeta[tile.building].label}升級為 Lv${tile.level}｜金幣 -${cost}${taskProgressToastSuffix()}`, tile.building);
  render();
}

function repairTile(tile) {
  selectedTile = tile;
  updateTileInfo(tile);

  if (tile.building === Building.NONE) {
    showMessage("無法修復", "此地塊沒有建築，請選擇受損建築。");
    return;
  }

  if (tile.hp >= 100) {
    showMessage("無需修復", `${buildingMeta[tile.building].label} 目前耐久度已滿。`);
    return;
  }

  const cost = repairCost(tile);
  if (state.money < cost) {
    showMessage("金幣不足", `修復需要金幣 ${cost}，目前金幣不足。`);
    return;
  }

  const building = tile.building;
  const buildingLabel = buildingMeta[building].label;
  const beforeHp = tile.hp;
  state.money -= cost;
  tile.hp = 100;
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  upgradeMode = false;
  clearBuildSelection();
  recordSeasonMissionAction("disasterRepair", tile);
  clearDisasterRecoveryCandidate(tile);
  upsertExplorationEntry("", {
    type: "construction",
    title: `修復${buildingLabel}`,
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜耐久 ${beforeHp} → 100`,
    detail: `金幣 -${cost}`,
    metricChanges: { money: -cost },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: building,
  });
  refreshVisibleMetrics();
  updateHud();
  updateTileInfo(tile);
  startRepairCompletionAnimation(tile, beforeHp);
  showActionToast(`${buildingLabel}修復完成｜金幣 -${cost}${taskProgressToastSuffix()}`, building);
  render();
  checkEnding();
}

function demolishTile(tile) {
  selectedTile = tile;
  updateTileInfo(tile);

  if (tile.building === Building.NONE) {
    showMessage("無法拆除", "此地塊沒有建築，請選擇已有建築的地塊。");
    return;
  }

  showDemolishConfirm(tile);
}

function showDemolishConfirm(tile) {
  pendingDemolishTile = tile;
  const meta = buildingMeta[tile.building];
  ui.dialogOk.hidden = true;
  ui.dialogCancel.hidden = false;
  ui.dialogConfirmDemolish.hidden = false;
  ui.dialogConfirmCleanup.hidden = true;
  ui.dialogConfirmUpgrade.hidden = true;
  ui.dialogTitle.textContent = "確認拆除";
  ui.dialogBody.textContent = `${meta.label}${formatTileCoordinate(tile.x, tile.y)}\n拆除費用：${DEMOLITION_COST} 金幣\n拆除後不會退還建設成本。`;
  if (ui.dialog.open) ui.dialog.close();
  if (typeof ui.dialog.showModal === "function") {
    ui.dialog.showModal();
    window.requestAnimationFrame(() => ui.dialog.classList.add("materialized"));
  }
  else if (confirm(`${ui.dialogTitle.textContent}\n${ui.dialogBody.textContent}`)) confirmDemolishTile();
}

function confirmDemolishTile() {
  const tile = pendingDemolishTile;
  pendingDemolishTile = null;

  if (!tile || tile.building === Building.NONE) {
    if (ui.dialog.open) ui.dialog.close();
    showMessage("無法拆除", "此地塊目前沒有可拆除的建築。");
    return;
  }

  if (state.money < DEMOLITION_COST) {
    if (ui.dialog.open) ui.dialog.close();
    showMessage("金幣不足", `拆除需要金幣 ${DEMOLITION_COST}，目前金幣不足。`);
    return;
  }

  const building = tile.building;
  const buildingLabel = buildingMeta[building].label;
  const learningTileSnapshot = { x: tile.x, y: tile.y, terrain: tile.terrain, risks: { ...tile.risks } };
  state.money -= DEMOLITION_COST;
  selectedTile = tile;
  tile.building = Building.NONE;
  tile.level = 1;
  tile.hp = 0;
  tile.isStarterBuilding = false;
  tile.researchPlayerBuilt = false;
  state.ruins = state.ruins.filter((pos) => pos.x !== tile.x || pos.y !== tile.y);
  clearDisasterRecoveryCandidate(tile);
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  clearBuildSelection();
  if (ui.dialog.open) ui.dialog.close();
  upsertExplorationEntry("", {
    type: "construction",
    title: `拆除${buildingLabel}`,
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜恢復為可建造空地。`,
    detail: `金幣 -${DEMOLITION_COST}`,
    metricChanges: { money: -DEMOLITION_COST },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: building,
  });
  recordDisasterLearningActualAction("demolish", tile, {
    building,
    buildingName: buildingLabel,
    cost: DEMOLITION_COST,
    tileSnapshot: learningTileSnapshot,
  });
  refreshVisibleMetrics();
  updateHud();
  updateTileInfo(tile);
  showActionToast(`${buildingLabel}已拆除｜金幣 -${DEMOLITION_COST}`, building);
  render();
  checkEnding();
}

function cleanupRuinTile(tile) {
  selectedTile = tile;
  updateTileInfo(tile);

  if (!hasRuin(tile)) {
    showMessage("無法清理", "此處沒有需要清理的廢墟，請選擇殘破地基。");
    return;
  }

  pendingCleanupTile = tile;
  ui.dialogOk.hidden = true;
  ui.dialogCancel.hidden = false;
  ui.dialogConfirmDemolish.hidden = true;
  ui.dialogConfirmCleanup.hidden = false;
  ui.dialogConfirmUpgrade.hidden = true;
  ui.dialogTitle.textContent = "確認清理廢墟";
  ui.dialogBody.textContent = `殘破地基${formatTileCoordinate(tile.x, tile.y)}\n清理費用：${RUIN_CLEANUP_COST} 金幣\n清理後恢復為可建造空地，不退還原建設成本，也不恢復倒塌時已損失的滿意度。`;
  if (ui.dialog.open) ui.dialog.close();
  if (typeof ui.dialog.showModal === "function") {
    ui.dialog.showModal();
    window.requestAnimationFrame(() => ui.dialog.classList.add("materialized"));
  } else if (confirm(`${ui.dialogTitle.textContent}\n${ui.dialogBody.textContent}`)) {
    confirmCleanupRuinTile();
  }
}

function confirmCleanupRuinTile() {
  const tile = pendingCleanupTile;
  pendingCleanupTile = null;

  if (!tile || !hasRuin(tile)) {
    if (ui.dialog.open) ui.dialog.close();
    showMessage("無法清理", "此地塊目前沒有可清理的殘破地基。");
    return;
  }

  if (state.money < RUIN_CLEANUP_COST) {
    if (ui.dialog.open) ui.dialog.close();
    showMessage("金幣不足", `清理廢墟需要金幣 ${RUIN_CLEANUP_COST}，目前金幣不足。`);
    return;
  }

  state.money -= RUIN_CLEANUP_COST;
  selectedTile = tile;
  state.ruins = state.ruins.filter((pos) => pos.x !== tile.x || pos.y !== tile.y);
  tile.building = Building.NONE;
  tile.level = 1;
  tile.hp = 0;
  tile.isStarterBuilding = false;
  tile.researchPlayerBuilt = false;
  recordSeasonMissionAction("disasterCleanup", tile);
  clearDisasterRecoveryCandidate(tile);
  cleanupMode = false;
  clearBuildSelection();
  if (ui.dialog.open) ui.dialog.close();
  upsertExplorationEntry("", {
    type: "construction",
    title: "清理災後廢墟",
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜殘破地基已清除。`,
    detail: `金幣 -${RUIN_CLEANUP_COST}`,
    metricChanges: { money: -RUIN_CLEANUP_COST },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: "ruin-cleanup",
  });
  refreshVisibleMetrics();
  updateHud();
  updateTileInfo(tile);
  startCleanupCompletionAnimation(tile);
  showActionToast(`廢墟清理完成｜金幣 -${RUIN_CLEANUP_COST}${taskProgressToastSuffix()}`, RUIN_FOUNDATION);
  render();
  checkEnding();
}

function surveyFromTile(tile) {
  const option = surveyOptions[selectedSurvey];
  if (!option) return;
  if (state.turn < (option.unlockTurn ?? 1)) {
    selectedSurvey = "";
    updateSurveyButtons();
    showMessage("尚未開放", "全面調查將於第 3 年、第 9 季開放。");
    return;
  }
  const usesStorySurvey = selectedSurvey === "medium" && state.story.freeMediumSurveys > 0;
  const cost = usesStorySurvey ? 0 : option.cost;

  selectedTile = tile;
  if (state.money < cost) {
    showMessage("金幣不足", `委託 ${option.label} 需要 ${cost} 金幣。`);
    updateTileInfo(tile);
    return;
  }

  const surveyedBefore = new Set(state.grid.flat().filter((target) => target.surveyed).map((target) => `${target.x},${target.y}`));
  state.money -= cost;
  if (usesStorySurvey) state.story.freeMediumSurveys -= 1;
  let coveredTiles = [];
  if (option.radius === Infinity) {
    state.grid.flat().forEach((target) => {
      target.surveyed = true;
    });
    coveredTiles = state.grid.flat();
  } else {
    for (let dy = -option.radius; dy <= option.radius; dy += 1) {
      for (let dx = -option.radius; dx <= option.radius; dx += 1) {
        const target = getTile(tile.x + dx, tile.y + dy);
        if (target) {
          target.surveyed = true;
          coveredTiles.push(target);
        }
      }
    }
  }
  const newlySurveyedCount = state.grid.flat().filter((target) => target.surveyed && !surveyedBefore.has(`${target.x},${target.y}`)).length;
  const newlySurveyedTiles = state.grid.flat().filter((target) => target.surveyed && !surveyedBefore.has(`${target.x},${target.y}`));
  const highestRisk = newlySurveyedTiles
    .flatMap((target) => geologyRiskEntries(target).map((risk) => ({ ...risk, tile: target })))
    .sort((left, right) => right.value - left.value)[0] ?? null;
  recordSeasonMissionAction("survey");
  upsertExplorationEntry("", {
    type: "survey",
    title: option.label,
    summary: `${formatTileCoordinate(tile.x, tile.y)}｜新揭露 ${newlySurveyedCount} 格。`,
    detail: highestRisk
      ? `最高發現：${highestRisk.label} ${Math.round(highestRisk.value * 100)}％｜${formatTileCoordinate(highestRisk.tile.x, highestRisk.tile.y)}`
      : "本次沒有新增地質情報。",
    impact: `金幣 -${cost}`,
    metricChanges: { money: -cost },
    locations: [{ x: tile.x, y: tile.y }],
    relatedKey: selectedSurvey,
  });

  selectedSurvey = "";
  setupSurveyButtons();
  updateBuildButtons();
  updateHud();
  updateTileInfo(tile);
  setGeologyInfoDrawerOpen(true);
  showActionToast(`${option.label}完成｜新增 ${newlySurveyedCount} 格${taskProgressToastSuffix()}`);
  render();
  checkEnding();
}

function neighbors(tile) {
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  return dirs.map(([dx, dy]) => getTile(tile.x + dx, tile.y + dy)).filter(Boolean);
}

function slopeSourcesForTile(tile) {
  if (!tile) return [];
  return neighbors(tile)
    .filter((source) => [Terrain.HILL, Terrain.MOUNTAIN].includes(source.terrain))
    .map((source) => ({
      terrain: source.terrain,
      risk: source.risks?.landslide ?? 0,
      x: source.x,
      y: source.y,
    }));
}

function effectiveLandslideRiskForTile(tile) {
  if (!tile) return 0;
  return RULE_MATH.effectiveLandslideRisk(tile.risks?.landslide ?? 0, slopeSourcesForTile(tile));
}

function hasSlopeInfluence(tile) {
  return effectiveLandslideRiskForTile(tile) > (tile?.risks?.landslide ?? 0) + 0.0001;
}

function hasNeighborBuilding(tile, building) {
  return neighbors(tile).some((nearby) => nearby.building === building && nearby.hp > 0);
}

function countNeighborBuilding(tile, building) {
  return neighbors(tile).filter((nearby) => nearby.building === building && nearby.hp > 0).length;
}

function hasAnyBuilding(building) {
  return state.grid.flat().some((tile) => tile.building === building && tile.hp > 0);
}

function ensureMonitoringStationIdentity(tile, startedTurn = state.turn) {
  if (!tile || tile.building !== Building.MONITORING_STATION || tile.hp <= 0) return null;
  if (!tile.monitoringStationId) {
    state.monitoringStationSequence = Math.max(0, Math.round(Number(state.monitoringStationSequence) || 0)) + 1;
    tile.monitoringStationId = `station-${state.monitoringStationSequence}-${tile.x}-${tile.y}`;
    tile.monitoringStartedTurn = Math.max(1, Math.round(Number(startedTurn) || state.turn));
  }
  return tile.monitoringStationId;
}

function activeMonitoringStationSnapshots() {
  return state.grid.flat()
    .filter((tile) => tile.building === Building.MONITORING_STATION && tile.hp > 0)
    .map((tile) => ({
      id: ensureMonitoringStationIdentity(tile),
      x: tile.x,
      y: tile.y,
      startedTurn: tile.monitoringStartedTurn ?? state.turn,
    }));
}

function monitoringRecordsForTile(tile) {
  if (!tile || tile.building !== Building.MONITORING_STATION || tile.hp <= 0) return [];
  const stationId = ensureMonitoringStationIdentity(tile);
  return (state.monitoringRecords ?? []).filter((record) => record.stationId === stationId);
}

function hasActiveMonitoringRecords() {
  const stationIds = new Set(activeMonitoringStationSnapshots().map((station) => station.id));
  return (state.monitoringRecords ?? []).some((record) => stationIds.has(record.stationId));
}

const disasterProtectionFacility = {
  earthquake: Building.SHELTER,
  landslide: Building.RETAINING_WALL,
  rockfall: Building.RETAINING_WALL,
  flood: Building.DETENTION_BASIN,
  typhoon: Building.SHELTER,
};

function dominantDisasterRiskForTile(tile) {
  const risks = [
    { key: "earthquake", value: Math.max(tile.risks.fault ?? 0, tile.risks.liquefaction ?? 0) },
    { key: "landslide", value: effectiveLandslideRiskForTile(tile) },
    { key: "flood", value: tile.risks.flood ?? 0 },
    { key: "typhoon", value: tile.risks.stormSurge ?? 0 },
  ];
  return risks.sort((left, right) => right.value - left.value)[0];
}

function tileProtectedForDisaster(tile, disasterKey) {
  const facility = disasterProtectionFacility[disasterKey];
  if (!facility) return false;
  return tile.building === facility || hasNeighborBuilding(tile, facility);
}

function upgradedHighRiskExposures() {
  return state.grid.flat().filter((tile) => {
    if (tile.hp <= 0 || RULE_MATH.buildingLevel(tile.level) < 2) return false;
    const risk = dominantDisasterRiskForTile(tile);
    return risk.value >= RULES.majorDisasterPressure.highRiskThreshold
      && !tileProtectedForDisaster(tile, risk.key);
  });
}

function updateMajorPressureAfterSettlement() {
  if (state.turn < RULES.majorDisasterPressure.unlockTurn) return 0;
  ensureMajorPressureActive();
  if (state.seasonFlow.largeDisasterFormed) {
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
    return 0;
  }
  const exposureIncrease = Math.min(
    RULES.majorDisasterPressure.exposedUpgradeIncreaseMaximum,
    upgradedHighRiskExposures().length * RULES.majorDisasterPressure.exposedUpgradeIncrease,
  );
  const increase = RULES.majorDisasterPressure.baseIncrease + exposureIncrease;
  state.majorDisasterPressure = clamp(state.majorDisasterPressure + increase, RULES.majorDisasterPressure.activationValue, 100);
  return increase;
}

function activeBuildingCount(building) {
  return state.grid.flat().filter((tile) => tile.building === building && tile.hp > 0).length;
}

function developedTiles() {
  return state.grid.flat().filter((tile) => [Building.RESIDENTIAL, Building.COMMERCIAL, Building.INDUSTRIAL, Building.TOURISM].includes(tile.building) && tile.hp > 0);
}

function buildingEfficiency(tile) {
  if (tile.building === Building.NONE || tile.hp <= 0) return 0;
  return tile.hp <= 40 ? 0.5 : 1;
}

function effectiveBuildingEfficiency(tile) {
  const starterMultiplier = tile.isStarterBuilding ? STARTER_BUILDING_EFFECT_MULTIPLIER : 1;
  return buildingEfficiency(tile) * starterMultiplier;
}

function synergyTileWithPreview(tile, preview = null) {
  if (!preview || tile.x !== preview.x || tile.y !== preview.y) return tile;
  return preview.tile;
}

function synergyRuleContributions(rule, preview = null) {
  const contributions = [];
  state.grid.flat().forEach((actualTarget) => {
    const target = synergyTileWithPreview(actualTarget, preview);
    if (target.building !== rule.target || target.hp <= 0) return;
    const sources = neighbors(actualTarget)
      .map((source) => synergyTileWithPreview(source, preview))
      .filter((source) => source.building === rule.source
        && source.hp > 0
        && (!rule.condition || rule.condition(target, source)));
    sources.slice(0, FACILITY_OVERLAP_WEIGHTS.length).forEach((source, index) => {
      const pairEfficiency = Math.min(effectiveBuildingEfficiency(target), effectiveBuildingEfficiency(source));
      const weight = FACILITY_OVERLAP_WEIGHTS[index] ?? FACILITY_OVERLAP_WEIGHTS.at(-1);
      contributions.push({
        target: { x: target.x, y: target.y, building: target.building },
        source: { x: source.x, y: source.y, building: source.building },
        effects: Object.fromEntries(Object.entries(rule.effects).map(([metric, amount]) => [metric, amount * pairEfficiency * weight])),
      });
    });
  });
  return contributions;
}

function sumSynergyContributionEffects(contributions) {
  return contributions.reduce((totals, contribution) => {
    Object.entries(contribution.effects).forEach(([metric, value]) => {
      totals[metric] = (totals[metric] ?? 0) + value;
    });
    return totals;
  }, {});
}

function buildSynergyPreviewForTile(tile, building = selectedBuild) {
  if (!tile || !building) return null;
  const error = placementError(tile, building);
  if (error) return { building, x: tile.x, y: tile.y, valid: false, error, entries: [], affectedTiles: [] };

  const previewTile = {
    ...tile,
    building,
    level: 1,
    hp: 100,
    isStarterBuilding: false,
  };
  const preview = { x: tile.x, y: tile.y, tile: previewTile };
  const entries = [];

  adjacencySynergyRules.forEach((rule) => {
    const related = neighbors(tile).filter((neighbor) => {
      if (neighbor.hp <= 0) return false;
      if (building === rule.source && neighbor.building === rule.target) {
        return !rule.condition || rule.condition(neighbor, previewTile);
      }
      if (building === rule.target && neighbor.building === rule.source) {
        return !rule.condition || rule.condition(previewTile, neighbor);
      }
      return false;
    });
    if (!related.length) return;

    const beforeTotals = sumSynergyContributionEffects(synergyRuleContributions(rule));
    const afterTotals = sumSynergyContributionEffects(synergyRuleContributions(rule, preview));
    const effects = {};
    Object.keys(rule.effects).forEach((metric) => {
      const delta = (afterTotals[metric] ?? 0) - (beforeTotals[metric] ?? 0);
      effects[metric] = Math.abs(delta) < 0.0001 ? 0 : delta;
    });
    const tone = Object.values(rule.effects).some((value) => value < 0) ? "negative" : "positive";
    entries.push({
      key: rule.key,
      label: rule.label,
      tone,
      effects,
      capped: Object.values(effects).every((value) => value === 0),
      affected: related.map((neighbor) => ({ x: neighbor.x, y: neighbor.y, building: neighbor.building })),
    });
  });

  const affectedByCoordinate = new Map();
  entries.forEach((entry) => entry.affected.forEach((affected) => {
    const key = `${affected.x},${affected.y}`;
    const current = affectedByCoordinate.get(key);
    affectedByCoordinate.set(key, {
      ...affected,
      tone: current?.tone === "negative" || entry.tone === "negative" ? "negative" : "positive",
      labels: [...new Set([...(current?.labels ?? []), entry.label])],
    });
  }));

  return {
    building,
    x: tile.x,
    y: tile.y,
    valid: true,
    error: "",
    entries,
    affectedTiles: [...affectedByCoordinate.values()],
  };
}

function activeBuildSynergyPreview() {
  if (!selectedBuild || selectedSurvey || repairMode || demolishMode || cleanupMode || upgradeMode) return null;
  const position = pendingTouchBuild ?? hoverTile;
  if (!position) return null;
  return buildSynergyPreviewForTile(getTile(position.x, position.y), selectedBuild);
}

function activeAdjacencySynergiesForTile(tile) {
  if (!tile || tile.building === Building.NONE || tile.hp <= 0) return [];
  const labels = [];
  adjacencySynergyRules.forEach((rule) => {
    if (rule.target === tile.building) {
      const active = neighbors(tile).some((source) => source.building === rule.source
        && source.hp > 0
        && (!rule.condition || rule.condition(tile, source)));
      if (active) labels.push(rule.label);
    }
    if (rule.source === tile.building) {
      const active = neighbors(tile).some((target) => target.building === rule.target
        && target.hp > 0
        && (!rule.condition || rule.condition(target, tile)));
      if (active) labels.push(rule.label);
    }
  });
  return [...new Set(labels)];
}

function activeAdjacencySynergySummariesForTile(tile) {
  if (!tile || tile.building === Building.NONE || tile.hp <= 0) return [];
  const incomeMultiplier = state.eventModifiers.incomeMultiplier ?? 1;
  return adjacencySynergyRules.map((rule) => {
    const contributions = synergyRuleContributions(rule).filter((contribution) => (
      (contribution.target.x === tile.x && contribution.target.y === tile.y)
      || (contribution.source.x === tile.x && contribution.source.y === tile.y)
    ));
    if (!contributions.length) return null;
    const effects = sumSynergyContributionEffects(contributions);
    if (effects.fiscal) effects.fiscal *= incomeMultiplier;
    Object.keys(effects).forEach((metric) => {
      if (Math.abs(effects[metric]) < 0.0001) delete effects[metric];
    });
    if (!Object.keys(effects).length) return null;
    return {
      key: rule.key,
      label: rule.label,
      tone: Object.values(effects).some((value) => value < 0) ? "negative" : "positive",
      effects,
      connectionCount: contributions.length,
    };
  }).filter(Boolean);
}

function calculateAdjacencySynergyTotals(populationByTile = null) {
  const totals = { fiscal: 0, population: 0, safety: 0, environment: 0, satisfaction: 0 };
  state.grid.flat().forEach((target) => {
    adjacencySynergyRules.filter((rule) => rule.target === target.building).forEach((rule) => {
      if (target.hp <= 0) return;
      const sources = neighbors(target).filter((source) => source.building === rule.source
        && source.hp > 0
        && (!rule.condition || rule.condition(target, source)));
      sources.slice(0, FACILITY_OVERLAP_WEIGHTS.length).forEach((source, index) => {
        const pairEfficiency = Math.min(effectiveBuildingEfficiency(target), effectiveBuildingEfficiency(source));
        const weight = FACILITY_OVERLAP_WEIGHTS[index] ?? FACILITY_OVERLAP_WEIGHTS.at(-1);
        Object.entries(rule.effects).forEach(([metric, amount]) => {
          const value = amount * pairEfficiency * weight;
          totals[metric] += value;
          if (metric === "population" && populationByTile) {
            populationByTile.set(target, (populationByTile.get(target) ?? 0) + value);
          }
        });
      });
    });
  });
  return totals;
}

function calculateMetrics() {
  const tiles = state.grid.flat();
  let developedRiskSum = 0;
  let developedRiskCount = 0;
  let backgroundRiskSum = 0;
  let backgroundRiskCount = 0;
  let greenScore = 0;
  let buildCount = 0;
  let safetyBonus = 0;
  let satisfactionBonus = 0;
  let environmentBonus = 0;

  tiles.forEach((tile) => {
    const effectiveLandslide = effectiveLandslideRiskForTile(tile);
    const baseRisk = (effectiveLandslide + tile.risks.flood + tile.risks.fault + tile.risks.liquefaction + tile.risks.stormSurge) / 5;
    let adjustedRisk = baseRisk;

    if ([Building.RESIDENTIAL, Building.COMMERCIAL, Building.INDUSTRIAL, Building.TOURISM].includes(tile.building)) {
      adjustedRisk = baseRisk;
      adjustedRisk = clamp(adjustedRisk - countNeighborBuilding(tile, Building.ECO_PARK) * 0.08, 0, 1);
    }

    if (tile.building !== Building.NONE && tile.hp > 0) {
      developedRiskSum += adjustedRisk;
      developedRiskCount += 1;
    } else {
      backgroundRiskSum += baseRisk;
      backgroundRiskCount += 1;
    }

    if (tile.building === Building.NONE && [Terrain.HILL, Terrain.MOUNTAIN].includes(tile.terrain)) greenScore += 1;
    if (tile.building !== Building.NONE) buildCount += 1;
    const efficiency = buildingEfficiency(tile);
    if (tile.building === Building.ECO_PARK) greenScore += 2.5 * efficiency;
    if (tile.building === Building.TOURISM) greenScore += 0.4 * efficiency;
    if (tile.building === Building.INDUSTRIAL) greenScore -= 1.3 * efficiency;

    const facilityEffect = disasterFacilityEffects[tile.building];
    if (facilityEffect) {
      safetyBonus += facilityEffect.safety * efficiency;
      satisfactionBonus += facilityEffect.satisfaction * efficiency;
      environmentBonus += facilityEffect.environment * efficiency;
    }
  });

  const developedAverageRisk = developedRiskCount ? developedRiskSum / developedRiskCount : 0;
  const backgroundAverageRisk = backgroundRiskCount ? backgroundRiskSum / backgroundRiskCount : developedAverageRisk;
  state.safety = RULE_MATH.safetyValue(
    developedAverageRisk,
    backgroundAverageRisk,
    safetyBonus,
    developedRiskCount > 0,
  );
  state.environment = clamp((greenScore / tiles.length) * 1.8 - buildCount * 0.012 + environmentBonus / 100, 0, 1);
  const satisfactionBase = RULE_MATH.satisfactionBreakdown({
    safety: state.safety,
    environment: state.environment,
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    tileCount: tiles.length,
    facilityBonus: satisfactionBonus,
  });
  state.satisfaction = satisfactionBase.total;
  return { satisfactionBase };
}

async function settleSeason() {
  if (gameEnded || turnAdvancing) return;

  const settlementStartMetrics = metricSnapshot();
  clearTouchBuildPreview();
  autoSaveEnabled = false;
  turnAdvancing = true;
  ui.nextTurn.disabled = true;
  const sequenceId = ++turnSequenceId;
  const report = {
    year: currentYear(),
    season: currentSeason().label,
    eventName: state.currentEvent?.name ?? "無事件",
    phases: [],
    note: "本季無災害。",
    startingSatisfaction: score(state.satisfaction),
    satisfactionBase: null,
    eventImpact: null,
    endingSatisfaction: score(state.satisfaction),
  };

  try {
    state.recentDisaster = null;
    let snapshot = metricSnapshot();
    const metricsReport = calculateMetrics();
    report.satisfactionBase = metricsReport.satisfactionBase;
    snapshot = reportPhase(report, "地圖風險", snapshot);
    const responseBefore = snapshot;
    applyDeferredResponsePayment(state.seasonFlow.eventPayment);
    state.seasonFlow.disasterPayments.forEach(applyDeferredResponsePayment);
    snapshot = reportPhase(report, "事件與災害應對", snapshot);
    if (state.seasonFlow.eventResponse || state.seasonFlow.disasterResponses.length) {
      report.responseSummary = {
        event: state.seasonFlow.eventResponse?.label ?? null,
        disaster: state.seasonFlow.disasterResponses.map((response) => response?.label).filter(Boolean).join("、") || null,
        changes: metricChanges(responseBefore, snapshot),
        eventPayment: state.seasonFlow.eventPayment,
        disasterPayment: state.seasonFlow.disasterPayments,
      };
      const paidMoney = [state.seasonFlow.eventPayment, ...state.seasonFlow.disasterPayments]
        .filter((payment) => payment?.type === "money")
        .reduce((sum, payment) => sum + payment.amount, 0);
      if (paidMoney) report.phases.at(-1).changes.money += paidMoney;
    }
    applyStartupTreasuryGrant();
    snapshot = reportPhase(report, "第一年行動撥款", snapshot);
    const buildingReport = applyBuildingTurnEffects();
    snapshot = reportPhase(report, `建築與聯動（維護 ${buildingReport.maintenance}）`, snapshot);
    const ruinNeighborhood = applyRuinNeighborhoodPenalty();
    snapshot = reportPhase(report, "廢墟鄰近影響", snapshot, { ruinNeighborhood });
    const eventBefore = snapshot;
    applySeasonMetricDeltas();
    snapshot = reportPhase(report, "本季事件", snapshot);
    const eventChanges = metricChanges(eventBefore, snapshot);
    report.eventImpact = {
      name: state.currentEvent?.name ?? "無事件",
      satisfactionDelta: eventChanges.satisfaction,
      metricChanges: eventChanges,
    };
    resolveEventExploration(eventChanges, { persist: false });
    const treasuryBreakdown = applyTurnConversions();
    snapshot = reportPhase(report, "稅收與城市服務", snapshot, { treasuryBreakdown });
    applyLowTreasuryActionGrant();
    snapshot = reportPhase(report, "低資金行動補助", snapshot);
    const disasterReport = await resolveLockedDisasters();
    if (sequenceId !== turnSequenceId) return;
    snapshot = reportPhase(report, "災害損失", snapshot);
    if (disasterReport?.status === "warning") report.note = `${disasterReport.type}已依既有存檔排定於下季發生。`;
    if (disasterReport?.status === "damage") report.note = `${disasterReport.scale}${disasterReport.type}：影響 ${disasterReport.affected} 格、倒塌 ${disasterReport.collapsedCount} 棟。`;
    if (disasterReport?.status === "weather") report.note = "本季豪雨未造成直接災損，坡地不穩定度上升。";
    const populationPressure = applyPopulationPressurePenalty();
    snapshot = reportPhase(
      report,
      `人口承載壓力（${populationPressure.tiles.length} 格／超載 ${populationPressure.totalExcess} 人）`,
      snapshot,
      { populationPressure: { totalExcess: populationPressure.totalExcess, tileCount: populationPressure.tiles.length, penalty: populationPressure.penalty } },
    );
    report.populationPressure = {
      totalExcess: populationPressure.totalExcess,
      tileCount: populationPressure.tiles.length,
      penalty: populationPressure.penalty,
      tiles: populationPressure.tiles.map(({ tile, population, capacity, excess, tone }) => ({
        x: tile.x,
        y: tile.y,
        population,
        capacity,
        excess,
        tone,
      })),
    };
    report.endingSatisfaction = score(state.satisfaction);
    const pressureIncrease = updateMajorPressureAfterSettlement();
    if (pressureIncrease > 0) report.majorPressure = { value: state.majorDisasterPressure, increase: pressureIncrease };
    settleSeasonMissions();
    snapshot = reportPhase(report, "本季短期任務", snapshot, {
      seasonMissions: {
        ...state.seasonMissions,
        items: state.seasonMissions.items.map((mission) => ({ ...mission })),
      },
    });
    report.endingSatisfaction = score(state.satisfaction);
    state.seasonFlow.phase = "settlement";
    state.seasonFlow.settled = true;
    applyPostSettlementMetricsForTest();
    const completedMissionCount = state.seasonMissions.items.filter((mission) => mission.completed).length;
    const settlementChanges = metricChanges(settlementStartMetrics, metricSnapshot());
    upsertExplorationEntry(`settlement-${state.turn}`, {
      type: "settlement",
      title: `第 ${currentYear()} 年${currentSeason().label}季末結算`,
      summary: `短期任務完成 ${completedMissionCount}／${state.seasonMissions.items.length || 3}｜${report.note}`,
      detail: explorationMetricSummary(settlementChanges) || "六項城市數值無淨變化",
      metricChanges: settlementChanges,
      status: "resolved",
      relatedKey: `turn-${state.turn}`,
    }, { persist: false });
    const environmentalCrisis = RULE_MATH.updateEnvironmentalCrisis(
      score(state.environment),
      state.environmentalCrisisSeasons,
    );
    state.environmentalCrisisSeasons = environmentalCrisis.lowSeasons;
    report.environmentalCrisis = environmentalCrisis;
    if (environmentalCrisis.warning) {
      report.note = `${report.note} 生態危機：生態值低於 ${RULES.game.environmentFailureThreshold}；若下季仍未回升，城市將提前失敗。`;
    } else if (environmentalCrisis.recovered) {
      report.note = `${report.note} 生態危機解除：生態值已回升至 ${RULES.game.environmentFailureThreshold} 以上。`;
    }
    recordResearchSettlementSnapshot();
    state.lastTurnReport = report;
    updateHud();
    updateTileInfo(selectedTile);
    render();
    checkEnding(state.turn >= MAX_TURN ? MAX_TURN + 1 : state.turn);
    if (gameEnded || sequenceId !== turnSequenceId) return;
    maybeShowFailureThresholdWarning();
    if (environmentalCrisis.warning) showActionToast("生態危機｜下季生態值仍低於 10 將失敗");
    if (environmentalCrisis.recovered) showActionToast("生態危機已解除");
    updateSeasonFlowUi();
    saveGame();
  } finally {
    if (sequenceId === turnSequenceId) {
      turnAdvancing = false;
      autoSaveEnabled = true;
      updateSeasonFlowUi();
      saveGame();
    }
  }
}

async function completePlanningPhase() {
  if (gameEnded || turnAdvancing || state.seasonFlow.phase !== "planning") return;
  clearTouchBuildPreview();
  const primary = lockSeasonDisaster();
  const secondary = maybeLockChainDisaster(primary);
  state.seasonFlow.lockedDisasters = secondary ? [primary, secondary] : [primary];
  state.seasonFlow.phase = "response";
  state.seasonFlow.disasterResponses = [];
  state.seasonFlow.disasterPayments = [];
  state.seasonFlow.responseConfirmed = state.seasonFlow.lockedDisasters.map(() => false);
  state.seasonFlow.responseIndex = 0;
  state.seasonFlow.presentationStage = null;
  state.seasonFlow.occurrencePlayed = state.seasonFlow.lockedDisasters.map(() => false);
  state.seasonFlow.damageApplied = state.seasonFlow.lockedDisasters.map(() => false);
  state.seasonFlow.resolvedDisasters = [];
  updateSeasonFlowUi();
  saveGame();
  await beginDisasterPresentation();
}

async function enterNextSeason() {
  if (gameEnded || turnAdvancing || state.seasonFlow.phase !== "settlement") return;
  turnAdvancing = true;
  clearContextDialogueQueue();
  clearDisasterReport();
  const sequenceId = ++turnSequenceId;
  updateSeasonFlowUi();
  try {
    state.turn += 1;
    ensureMajorPressureActive();
    if (state.turn === RULES.upgrades.unlockTurn) setupBuildButtons();
    if (state.turn === RULES.survey.full.unlockTurn) setupSurveyButtons();
    const transitionCompleted = await playSeasonTransition(currentSeason(), sequenceId);
    if (!transitionCompleted || gameEnded || sequenceId !== turnSequenceId) return;
    if (currentStoryChapterDue()) {
      await showOpeningStory(currentYear());
      if (gameEnded || sequenceId !== turnSequenceId) return;
    }
    startSeasonEvent(true);
    render();
  } finally {
    if (sequenceId === turnSequenceId) {
      turnAdvancing = false;
      updateSeasonFlowUi();
    }
  }
}

function handleSeasonAction() {
  if (state.seasonFlow.phase === "planning") void completePlanningPhase();
  else if (state.seasonFlow.phase === "settlement") void enterNextSeason();
}

function startNewGame(showIntro = true, requestedSeed = null, persist = true, studentCode = null) {
  cancelTurnSequence();
  stopResearchTimer();
  autoSaveEnabled = false;
  stopMapMotion();
  mapDrag.pointerId = null;
  mapDrag.distance = 0;
  suppressMapClick = false;
  canvas.classList.remove("dragging");
  replayCount += 1;
  setScenarioSeed(requestedSeed ?? createScenarioSeed());
  selectedBuild = null;
  buildCardPreviewLevels.clear();
  selectedSurvey = "";
  repairMode = false;
  demolishMode = false;
  cleanupMode = false;
  upgradeMode = false;
  pendingDemolishTile = null;
  pendingCleanupTile = null;
  pendingUpgradeTile = null;
  pendingTouchBuild = null;
  clearContextDialogueQueue();
  lastDisasterReportData = null;
  disasterReportPanelOpen = false;
  selectedTile = null;
  geologyInfoDrawerOpen = false;
  setMunicipalInfoDrawerOpen(false);
  setWorkspacePanel(null);
  setMapSettingsMenuOpen(false);
  ui.municipalNoticePanel.classList.remove("collapsed");
  ui.contextDialogueToggle.setAttribute("aria-expanded", "true");
  ui.contextDialogueToggle.setAttribute("aria-label", "收合秘書處通報");
  ui.contextDialogueToggle.textContent = "⌃";
  setWorksTab("survey");
  eventBuildingFocusIndices.clear();
  hoverTile = null;
  hideMapTooltip();
  hazardMode = "none";
  gameEnded = false;
  testPostSettlementMetrics = null;
  camera.autoFit = true;
  setHazardMode("none", false);
  if (ui.dialog.open) ui.dialog.close();

  resetStateValues();
  state.researchSession = createResearchSession(studentCode);
  state.story = createStoryState();
  state.mapId = replayCount;
  generateMap();
  setupBuildButtons();
  setupSurveyButtons();
  updateHud();
  updateTileInfo(null);
  resizeCanvas();
  resetEventModifiers();
  state.currentEvent = null;
  updateEventStatus();
  renderResearchDataPanel();
  render();
  autoSaveEnabled = persist;
  if (researchSessionReady()) startResearchTimer();
  if (persist) saveGame();

  if (showIntro) showOpeningStory(1);
  else initializeExplorationHistory();
}

function starterBuildingSummary() {
  const counts = new Map();
  state.grid.flat().filter((tile) => tile.isStarterBuilding).forEach((tile) => {
    counts.set(tile.building, (counts.get(tile.building) ?? 0) + 1);
  });
  return [...counts.entries()]
    .map(([building, count]) => `${buildingMeta[building].label} ${count} 棟`)
    .join("、") || "無";
}

function score(value) {
  return Math.round(value * 100);
}

function localizedPopulationTiles() {
  return state.grid.flat().filter((tile) => RULES.population.localizedBuildings.includes(tile.building) && tile.hp > 0);
}

function tilePopulation(tile) {
  return Math.max(0, Math.round(Number(tile?.population) || 0));
}

function tilePopulationPressure(tile) {
  if (!tile || !RULES.population.localizedBuildings.includes(tile.building) || tile.hp <= 0) {
    return RULE_MATH.populationPressure(tilePopulation(tile), 0);
  }
  return RULE_MATH.populationPressure(
    tilePopulation(tile),
    RULE_MATH.tilePopulationCapacity(tile.building, tile.level, tile.hp),
  );
}

function currentTurnPopulationRelocationForTile(tile) {
  const records = (state.populationRelocations ?? []).filter((record) => (
    record.turn === state.turn
    && record.destination.x === tile.x
    && record.destination.y === tile.y
  ));
  return {
    population: records.reduce((sum, record) => sum + record.population, 0),
    sources: [...new Map(records.map((record) => [
      tileKey(record.source.x, record.source.y),
      { ...record.source },
    ])).values()],
  };
}

function cityPopulationPressure() {
  const tiles = localizedPopulationTiles()
    .map((tile) => ({ tile, ...tilePopulationPressure(tile) }))
    .filter((entry) => entry.excess > 0);
  const totalExcess = tiles.reduce((sum, entry) => sum + entry.excess, 0);
  return {
    tiles,
    totalExcess,
    penalty: RULE_MATH.populationPressureSatisfactionPenalty(totalExcess),
  };
}

function applyPopulationPressurePenalty() {
  const pressure = cityPopulationPressure();
  if (pressure.penalty > 0) adjustSatisfaction(-pressure.penalty);
  return pressure;
}

function syncPopulationFromTiles() {
  state.population = Math.round(clamp(
    state.grid.flat().reduce((sum, tile) => sum + tilePopulation(tile), 0),
    0,
    100,
  ));
  return state.population;
}

function applyPopulationUnits(amount, candidates, weights, { allowFallback = false } = {}) {
  const requested = Math.max(0, Math.round(Math.abs(Number(amount) || 0)));
  const currentTotal = state.grid.flat().reduce((sum, tile) => sum + tilePopulation(tile), 0);
  const units = amount >= 0 ? Math.min(requested, Math.max(0, 100 - currentTotal)) : requested;
  if (!units || !state.grid.length) return 0;
  const direction = amount >= 0 ? 1 : -1;
  let targets = [...new Set((candidates ?? []).filter(Boolean))];
  if (!targets.length && allowFallback) {
    targets = direction > 0
      ? localizedPopulationTiles()
      : state.grid.flat().filter((tile) => tilePopulation(tile) > 0);
  }
  if (!targets.length) return 0;
  const targetWeights = targets.map((tile) => {
    const explicitWeight = weights instanceof Map
      ? weights.get(tile)
      : typeof weights === "function" ? weights(tile) : undefined;
    return Math.max(0, Number(explicitWeight ?? (direction > 0
      ? RULES.population.initialDistributionWeights[tile.building] ?? 1
      : tilePopulation(tile))) || 0);
  });
  const capacities = direction > 0 ? [] : targets.map(tilePopulation);
  const allocation = RULE_MATH.allocatePopulationUnits(units, targetWeights, capacities);
  allocation.forEach((value, index) => {
    targets[index].population = Math.max(0, tilePopulation(targets[index]) + value * direction);
  });
  syncPopulationFromTiles();
  return allocation.reduce((sum, value) => sum + value, 0) * direction;
}

function initializeTilePopulations(total = RULES.population.initialValue) {
  state.grid.flat().forEach((tile) => { tile.population = 0; });
  applyPopulationUnits(total, localizedPopulationTiles(), null, { allowFallback: true });
  syncPopulationFromTiles();
}

function setPopulationTotal(value) {
  const current = syncPopulationFromTiles();
  const target = Math.round(clamp(value, 0, 100));
  applyPopulationUnits(target - current, null, null, { allowFallback: true });
  return state.population;
}

function adjustPopulation(amount) {
  return setPopulationTotal(state.population + amount);
}

function applyPopulationSourceDelta(sourceDeltas, amount) {
  const direction = Math.sign(amount);
  const entries = [...sourceDeltas.entries()].filter(([, value]) => Math.sign(value) === direction && value !== 0);
  const weights = new Map(entries.map(([tile, value]) => [tile, Math.abs(value)]));
  return applyPopulationUnits(amount, entries.map(([tile]) => tile), weights, { allowFallback: true });
}

function adjustSatisfaction(amount) {
  state.satisfaction = clamp((score(state.satisfaction) + amount) / 100, 0, 1);
}

function adjustSafety(amount) {
  state.safety = clamp((score(state.safety) + amount) / 100, 0, 1);
}

function adjustEnvironment(amount) {
  state.environment = clamp((score(state.environment) + amount) / 100, 0, 1);
}

function facilityMaintenanceCost(tile) {
  if (!isDisasterFacility(tile.building) || tile.hp <= 0) return 0;
  const sameTypeNeighbors = neighbors(tile).filter((nearby) => nearby.building === tile.building && nearby.hp > 0).length;
  return clamp(
    BASE_FACILITY_MAINTENANCE + sameTypeNeighbors * FACILITY_OVERLAP_MAINTENANCE,
    BASE_FACILITY_MAINTENANCE,
    MAX_FACILITY_MAINTENANCE,
  );
}

function facilityMaintenanceBreakdown() {
  const entries = state.grid.flat()
    .filter((tile) => isDisasterFacility(tile.building) && tile.hp > 0)
    .map((tile) => {
      const sameTypeNeighbors = neighbors(tile)
        .filter((nearby) => nearby.building === tile.building && nearby.hp > 0)
        .length;
      const rawCost = facilityMaintenanceCost(tile);
      return {
        label: buildingMeta[tile.building].label,
        x: tile.x,
        y: tile.y,
        sameTypeNeighbors,
        surcharge: Math.max(0, rawCost - BASE_FACILITY_MAINTENANCE),
        rawCost,
      };
    });
  const rawTotal = entries.reduce((sum, entry) => sum + entry.rawCost, 0);
  return { entries, rawTotal, chargedTotal: Math.round(rawTotal) };
}

function facilityMaintenancePreview(tile, building, currentBreakdown) {
  if (!tile || !isDisasterFacility(building)) return null;
  const error = placementError(tile, building);
  if (error) return { error };

  const sameTypeNeighbors = neighbors(tile)
    .filter((nearby) => nearby.building === building && nearby.hp > 0);
  const newFacilityCost = clamp(
    BASE_FACILITY_MAINTENANCE + sameTypeNeighbors.length * FACILITY_OVERLAP_MAINTENANCE,
    BASE_FACILITY_MAINTENANCE,
    MAX_FACILITY_MAINTENANCE,
  );
  const neighborIncrease = sameTypeNeighbors.reduce((sum, nearby) => {
    const before = facilityMaintenanceCost(nearby);
    const after = clamp(
      before + FACILITY_OVERLAP_MAINTENANCE,
      BASE_FACILITY_MAINTENANCE,
      MAX_FACILITY_MAINTENANCE,
    );
    return sum + after - before;
  }, 0);
  const rawIncrease = newFacilityCost + neighborIncrease;
  const rawTotal = currentBreakdown.rawTotal + rawIncrease;
  const chargedTotal = Math.round(rawTotal);
  return {
    label: buildingMeta[building].label,
    sameTypeNeighbors: sameTypeNeighbors.length,
    rawIncrease,
    chargedIncrease: chargedTotal - currentBreakdown.chargedTotal,
    chargedTotal,
  };
}

function formatMaintenanceValue(value) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(2);
}

function renderMaintenancePanel() {
  if (!ui.maintenanceTotal || !ui.maintenanceMeta || !ui.maintenanceList) return;
  const breakdown = facilityMaintenanceBreakdown();
  const { entries, rawTotal, chargedTotal } = breakdown;
  ui.maintenanceTotal.textContent = `${chargedTotal}`;
  ui.maintenanceList.replaceChildren();
  ui.maintenanceGroups?.replaceChildren();

  const shortfall = Math.max(0, chargedTotal - state.money);
  if (ui.maintenanceWarning) {
    ui.maintenanceWarning.hidden = shortfall === 0;
    ui.maintenanceWarning.textContent = shortfall > 0
      ? `警告：目前金幣不足支付下季維護費，尚缺 ${shortfall} 金幣。`
      : "";
  }
  ui.nextTurn.classList.toggle("maintenance-risk", shortfall > 0);
  ui.nextTurn.title = shortfall > 0
    ? `目前金幣不足支付下季維護費，尚缺 ${shortfall} 金幣。`
    : "";

  if (ui.maintenancePreview) {
    const previewPosition = pendingTouchBuild ?? hoverTile;
    const previewTile = previewPosition ? getTile(previewPosition.x, previewPosition.y) : null;
    const shouldPreview = !selectedSurvey && !repairMode && !demolishMode && !cleanupMode && !upgradeMode && isDisasterFacility(selectedBuild);
    const preview = shouldPreview ? facilityMaintenancePreview(previewTile, selectedBuild, breakdown) : null;
    ui.maintenancePreview.hidden = !shouldPreview;
    if (shouldPreview && !previewTile) {
      ui.maintenancePreview.textContent = `已選取${buildingMeta[selectedBuild].label}，將游標移到或點選可建造地塊以預覽維護費。`;
      ui.maintenancePreview.classList.remove("invalid");
    } else if (preview?.error) {
      ui.maintenancePreview.textContent = `此地塊無法預覽：${preview.error}`;
      ui.maintenancePreview.classList.add("invalid");
    } else if (preview) {
      ui.maintenancePreview.textContent = `${preview.label}：實扣 +${preview.chargedIncrease}，新增後共 ${preview.chargedTotal} 金幣／季；未取整 +${formatMaintenanceValue(preview.rawIncrease)}${preview.sameTypeNeighbors ? `，鄰近同類 ${preview.sameTypeNeighbors} 座` : ""}。`;
      ui.maintenancePreview.classList.remove("invalid");
    }
  }

  if (!entries.length) {
    ui.maintenanceMeta.textContent = "尚無防災設施。";
    return;
  }

  ui.maintenanceMeta.textContent = `${entries.length} 座設施｜加總 ${formatMaintenanceValue(rawTotal)} 金幣`;
  const groups = new Map();
  entries.forEach((entry) => {
    const group = groups.get(entry.label) ?? { count: 0, rawCost: 0 };
    group.count += 1;
    group.rawCost += entry.rawCost;
    groups.set(entry.label, group);
  });
  groups.forEach((group, label) => {
    const item = document.createElement("div");
    item.className = "maintenance-group";
    const name = document.createElement("span");
    name.textContent = `${label} × ${group.count}`;
    const cost = document.createElement("strong");
    cost.textContent = `${formatMaintenanceValue(group.rawCost)}`;
    cost.setAttribute("aria-label", `${formatMaintenanceValue(group.rawCost)} 金幣`);
    item.append(name, cost);
    ui.maintenanceGroups.appendChild(item);
  });
  entries.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "maintenance-item";

    const heading = document.createElement("div");
    heading.className = "maintenance-item-heading";
    const name = document.createElement("strong");
    name.textContent = `${entry.label}${formatTileCoordinate(entry.x, entry.y)}`;
    const cost = document.createElement("b");
    cost.textContent = `${formatMaintenanceValue(entry.rawCost)}`;
    cost.setAttribute("aria-label", `${formatMaintenanceValue(entry.rawCost)} 金幣`);
    heading.append(name, cost);

    const detail = document.createElement("small");
    detail.textContent = entry.sameTypeNeighbors > 0
      ? `基礎 ${BASE_FACILITY_MAINTENANCE.toFixed(2)}＋同類鄰居 ${entry.sameTypeNeighbors} 座加價 ${entry.surcharge.toFixed(2)}`
      : `基礎 ${BASE_FACILITY_MAINTENANCE.toFixed(2)}｜無同類重疊`;
    item.append(heading, detail);
    ui.maintenanceList.appendChild(item);
  });
}

function applyBuildingTurnEffects() {
  const totals = { fiscal: 0, population: 0, safety: 0, environment: 0, satisfaction: 0 };
  const populationByTile = new Map();
  let facilityMaintenanceTotal = 0;
  state.grid.flat().forEach((tile) => {
    const starterMultiplier = tile.isStarterBuilding ? STARTER_BUILDING_EFFECT_MULTIPLIER : 1;
    const efficiency = buildingEfficiency(tile) * starterMultiplier;
    const eventEffectMultiplier = eventModifierValue("buildingEffectMultiplier", tile.building, 1);
    const incomeMultiplier = state.eventModifiers.incomeMultiplier ?? 1;
    const maintenanceWaived = state.seasonFlow.waivedMaintenanceTiles.some((position) => position.x === tile.x && position.y === tile.y);
    if (disasterFacilities.includes(tile.building) && !maintenanceWaived) {
      facilityMaintenanceTotal += facilityMaintenanceCost(tile);
    }

    const effects = buildingTurnEffects[tile.building];
    if (effects) {
      const levelMultiplier = RULE_MATH.upgradeEffectMultiplier(tile.level);
      const metricBonus = eventModifierValue("buildingMetricBonus", tile.building, {});
      const fiscal = (effects.fiscal * levelMultiplier + eventModifierValue("buildingFiscalBonus", tile.building, 0) + (metricBonus.fiscal ?? 0)) * incomeMultiplier;
      const environment = effects.environment * levelMultiplier + eventModifierValue("buildingEnvironmentBonus", tile.building, 0) + (metricBonus.environment ?? 0);
      totals.fiscal += fiscal * efficiency * eventEffectMultiplier;
      const population = (effects.population * levelMultiplier + (metricBonus.population ?? 0)) * efficiency * eventEffectMultiplier;
      totals.population += population;
      if (population) populationByTile.set(tile, (populationByTile.get(tile) ?? 0) + population);
      totals.safety += (effects.safety * levelMultiplier + (metricBonus.safety ?? 0)) * efficiency * eventEffectMultiplier;
      totals.environment += environment * efficiency * eventEffectMultiplier;
      totals.satisfaction += (effects.satisfaction * levelMultiplier + (metricBonus.satisfaction ?? 0)) * efficiency * eventEffectMultiplier;
    }

    if (tile.building === Building.RETAINING_WALL && tile.hp > 0 && (tile.risks.landslide >= 0.6 || tile.terrain === Terrain.MOUNTAIN)) {
      state.fiscal = Math.round(clamp(state.fiscal + 2 * incomeMultiplier * efficiency, 0, 100));
    }
  });
  state.money = Math.round(clamp(state.money - Math.round(facilityMaintenanceTotal), 0, 100));
  const synergyTotals = calculateAdjacencySynergyTotals(populationByTile);
  totals.fiscal += synergyTotals.fiscal * (state.eventModifiers.incomeMultiplier ?? 1);
  totals.population += synergyTotals.population;
  totals.safety += synergyTotals.safety;
  totals.environment += synergyTotals.environment;
  totals.satisfaction += synergyTotals.satisfaction;
  totals.fiscal = RULE_MATH.diminishedGrowth("fiscal", state.fiscal, totals.fiscal);
  totals.population = RULE_MATH.diminishedGrowth("population", state.population, totals.population);
  state.fiscal = Math.round(clamp(state.fiscal + totals.fiscal, 0, 100));
  totals.population = applyPopulationSourceDelta(populationByTile, totals.population);
  adjustSafety(totals.safety);
  adjustEnvironment(totals.environment);
  adjustSatisfaction(totals.satisfaction);
  return { totals, synergyTotals, maintenance: Math.round(facilityMaintenanceTotal) };
}

function applySeasonMetricDeltas() {
  applyMetricDelta(state.eventMetricDelta);
}

function applyTurnConversions() {
  const safetyScore = score(state.safety);
  const environmentScore = score(state.environment);
  const satisfactionScore = score(state.satisfaction);
  const incomeMultiplier = state.eventModifiers.incomeMultiplier ?? 1;
  const developedCount = state.grid.flat().filter((tile) => tile.building !== Building.NONE && tile.hp > 0).length;
  const conversion = RULE_MATH.metricThresholdConversion({
    safety: safetyScore,
    environment: environmentScore,
    satisfaction: satisfactionScore,
  });
  adjustSatisfaction(conversion.satisfaction);
  state.money = Math.round(clamp(state.money + conversion.money * incomeMultiplier, 0, 100));
  adjustPopulation(RULE_MATH.diminishedGrowth("population", state.population, conversion.population));

  const moneyBefore = state.money;
  const treasury = RULE_MATH.treasuryIncomeBreakdown({
    fiscal: state.fiscal,
    population: state.population,
    money: state.money,
    developedCount,
    incomeMultiplier,
  });
  state.money = Math.round(clamp(state.money + treasury.moneyGain, 0, 100));
  return { ...treasury, actualMoneyGain: state.money - moneyBefore };
}

function lockSeasonDisaster() {
  if (TEST_MODE && testRandomDisastersDisabled && !state.pendingDisaster) return { status: "none" };
  if (state.pendingDisaster) {
    state.disasterQuietSeasons = 0;
    const resolution = RULE_MATH.resolvePendingDisaster(state.pendingDisaster, state.turn);
    state.pendingDisaster = resolution.pending;
    if (!resolution.disaster) return {
      status: "pending",
      type: state.pendingDisaster.type,
      key: state.pendingDisaster.key,
      variantKey: state.pendingDisaster.variantKey ?? null,
    };
    const pending = resolution.disaster;
    const centerTile = getTile(pending.x, pending.y) ?? developedTiles()[0];
    const scale = disasterScales.find((item) => item.key === pending.scaleKey) ?? disasterScales[1];
    if (!centerTile) return { status: "none" };
    if (scale.key === "large") {
      state.seasonFlow.largeDisasterFormed = true;
      state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
    }
    return lockedDisasterData(
      pending.type,
      pending.key,
      centerTile,
      pending.lesson,
      scale,
      true,
      1,
      pending.forcedByQuietSeasons,
      pending.variantKey,
    );
  }

  const developed = developedTiles();
  const recordQuietSeason = (seasonChance = 0) => {
    state.disasterQuietSeasons = clamp(
      state.disasterQuietSeasons + 1,
      0,
      RULES.disaster.quietSeasonGuaranteeAfter,
    );
    return { status: "none", seasonChance, quietSeasons: state.disasterQuietSeasons };
  };
  if (!developed.length) return recordQuietSeason();

  const forcedByQuietSeasons = state.disasterQuietSeasons >= RULES.disaster.quietSeasonGuaranteeAfter;
  const collectHazards = (ignoreThreshold = false) => disasterDefinitions.filter((definition) => definition.key !== "flood").map((definition) => {
    if (definition.key === "rain") return {
      ...definition,
      candidates: developed.map((tile) => ({ tile, chance: 1 })),
      chance: ignoreThreshold ? 0 : RULES.disaster.rain.seasonalChance[(state.turn - 1) % 4],
    };
    const threshold = RULES.disaster.hazards[definition.key].threshold;
    const candidates = developed
      .filter((tile) => {
        if (definition.key === "rockfall" && !RULES.disaster.rockfall.eligibleTerrains.includes(tile.terrain)) return false;
        const risk = disasterRiskValue(definition.key, tile);
        return ignoreThreshold ? risk > 0 : risk > threshold;
      })
      .map((tile) => ({ tile, chance: disasterChance(definition.key, tile) }))
      .sort((a, b) => b.chance - a.chance);
    let chance = RULE_MATH.cityHazardChance(candidates.map((candidate) => candidate.chance));
    if (definition.key === "landslide" && candidates.length) {
      chance = clamp(chance + RULE_MATH.landslideInstabilityChanceBonus(state.slopeInstability), 0, 1);
    }
    return { ...definition, candidates, chance };
  }).filter((hazard) => hazard.chance > 0);
  let hazards = collectHazards();
  if (forcedByQuietSeasons) hazards = collectHazards(true);
  if (!hazards.length) return recordQuietSeason();

  const baseSeasonChance = RULE_MATH.combinedDisasterChance(hazards.map((hazard) => hazard.chance));
  const seasonChance = RULE_MATH.adjustedDisasterChance(baseSeasonChance, state.disasterQuietSeasons);
  if (!forcedByQuietSeasons && random() >= seasonChance) return recordQuietSeason(seasonChance);
  const hazard = weightedChoice(hazards, (item) => item.chance);
  const center = weightedChoice(hazard.candidates, (candidate) => candidate.chance).tile;
  const scale = hazard.key === "rain"
    ? disasterScales.find((item) => item.key === RULE_MATH.chooseRainScale(random())) ?? disasterScales[0]
    : chooseDisasterScale(hazard.key, center, forcedByQuietSeasons);
  const variant = RULE_MATH.chooseDisasterVariant(hazard.key, random(), forcedByQuietSeasons);
  if (hazard.key !== "rain") state.disasterQuietSeasons = 0;
  if (hazard.key !== "rain" && scale.key === "large") {
    state.seasonFlow.largeDisasterFormed = true;
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
  }

  return lockedDisasterData(hazard.type, hazard.key, center, hazard.lesson, scale, false, 1, forcedByQuietSeasons, variant?.key);
}

function maybeLockChainDisaster(primary) {
  if (!primary || primary.status !== "locked") return null;
  if (!["rain", "typhoon", "flood"].includes(primary.key)) return null;
  const scale = disasterScales.find((item) => item.key === primary.scaleKey) ?? disasterScales[1];
  const variant = disasterVariantData(primary.key, primary.variantKey);
  const primaryCenter = getTile(primary.x, primary.y);
  if (!primaryCenter) return null;
  const primaryArea = primary.key === "rain"
    ? developedTiles()
    : disasterImpactTiles(primary.key, primaryCenter, scale, primary.forcedByQuietSeasons, primary.variantKey);
  const nearby = (tile) => primaryArea.some((affected) => Math.max(Math.abs(affected.x - tile.x), Math.abs(affected.y - tile.y)) <= 1);
  const floodCandidates = developedTiles().filter((tile) => nearby(tile) && tile.risks.flood > RULES.disaster.secondaryFlood.riskThreshold);
  const floodRisk = floodCandidates.length ? Math.max(...floodCandidates.map((tile) => tile.risks.flood)) : 0;
  const floodChance = primary.key === "flood" ? 0 : RULE_MATH.secondaryFloodChance(floodRisk, scale.key, primary.variantKey);
  const gain = RULE_MATH.slopeInstabilityGain(primary.key, primary.scaleKey, primary.variantKey);
  const projectedInstability = clamp(state.slopeInstability + gain, 0, 100);
  const slopeCandidates = developedTiles().filter((tile) => nearby(tile) && effectiveLandslideRiskForTile(tile) > 0);
  const slopeEligible = RULE_MATH.chainDisasterEligible(state.turn, primary, slopeCandidates.length > 0);
  const slopeChance = slopeEligible
    ? RULE_MATH.chainLandslideChance(projectedInstability, Math.max(...slopeCandidates.map(effectiveLandslideRiskForTile)))
    : 0;
  const floodFormed = floodChance > 0 && random() < floodChance;
  const slopeFormed = slopeChance > 0 && random() < slopeChance;
  if (!floodFormed && !slopeFormed) {
    if (primary.key === "rain") state.disasterQuietSeasons = Math.min(RULES.disaster.quietSeasonGuaranteeAfter, state.disasterQuietSeasons + 1);
    return null;
  }
  const secondaryKey = floodFormed && slopeFormed
    ? (random() < floodChance / (floodChance + slopeChance) ? "flood" : "landslide")
    : floodFormed ? "flood" : "landslide";
  if (primary.key === "rain") state.disasterQuietSeasons = 0;
  const candidates = secondaryKey === "flood" ? floodCandidates : slopeCandidates;
  const center = weightedChoice(candidates, (tile) => Math.max(0.01, secondaryKey === "flood" ? tile.risks.flood : effectiveLandslideRiskForTile(tile)));
  const chainScale = secondaryKey === "flood"
    ? scale
    : disasterScales.find((item) => item.key === RULE_MATH.chainLandslideScale(projectedInstability)) ?? disasterScales[0];
  const definition = disasterDefinitions.find((item) => item.key === secondaryKey);
  if (secondaryKey === "flood" && chainScale.key === "large") {
    state.seasonFlow.largeDisasterFormed = true;
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
  }
  const chainId = `chain-${state.turn}-${primary.x}-${primary.y}-${center.x}-${center.y}`;
  primary.chainId = chainId;
  primary.chainRole = "primary";
  const secondary = lockedDisasterData(
    definition.type,
    definition.key,
    center,
    definition.lesson,
    chainScale,
    false,
    1,
    false,
    null,
  );
  secondary.chainId = chainId;
  secondary.chainRole = "secondary";
  secondary.triggeredBy = primary.key;
  secondary.projectedInstability = projectedInstability;
  return secondary;
}

function lockedDisasterData(type, key, center, lesson, scale, fromPending, eventDamageMultiplier = 1, forcedByQuietSeasons = false, variantKey = null) {
  if (key === "rockfall") {
    scale = disasterScales.find((item) => item.key === RULES.disaster.rockfall.fixedScale) ?? disasterScales[0];
  }
  const variant = disasterVariantData(key, variantKey) ?? RULE_MATH.chooseDisasterVariant(key, random(), forcedByQuietSeasons);
  const impactTiles = key === "rain" ? developedTiles() : disasterImpactTiles(key, center, scale, forcedByQuietSeasons, variant?.key);
  const landslideEarly = key !== "landslide" || impactTiles.some((tile) => tile.surveyed);
  return {
    status: "locked",
    type,
    key,
    x: center.x,
    y: center.y,
    scaleKey: scale.key,
    scaleLabel: disasterScaleRangeLabel(scale),
    variantKey: variant?.key ?? null,
    variantLabel: variant?.label ?? type,
    lesson,
    fromPending,
    riskLevel: scale.key === "large" ? "高" : scale.key === "medium" ? "中" : "低",
    impactSummary: key === "rain" ? "全市，低窪與坡地需特別留意" : impactTiles.length > 4 ? `較廣開發區（最多 ${impactTiles.length} 格）` : impactTiles.length > 1 ? `數個開發地塊（最多 ${impactTiles.length} 格）` : "局部區域",
    responseKey: key === "landslide" ? (landslideEarly ? "landslideEarly" : "landslideLate") : key,
    eventDamageMultiplier,
    forcedByQuietSeasons: Boolean(forcedByQuietSeasons),
  };
}

async function resolveOneLockedDisaster(locked, index, suppressReport = false) {
  if (!locked || locked.status !== "locked") return locked ?? { status: "none" };
  state.seasonFlow.presentationStage = "damage";
  const center = getTile(locked.x, locked.y) ?? developedTiles()[0];
  const scale = disasterScales.find((item) => item.key === locked.scaleKey) ?? disasterScales[1];
  const variant = disasterVariantData(locked.key, locked.variantKey) ?? RULE_MATH.chooseDisasterVariant(locked.key, random(), locked.forcedByQuietSeasons);
  locked.variantKey = variant?.key ?? null;
  if (!center) return { status: "none" };
  if (locked.key === "rain") {
    recordMonitoringStationDisaster(activeMonitoringStationSnapshots(), "豪雨", "rain", scale, currentSeason(), [], variant, {
      chainId: locked.chainId,
      chainRole: locked.chainRole,
    });
    addDisasterHistoryRecord("豪雨", "rain", scale, currentSeason(), [], 0, 0, 0, {}, null, { chainId: locked.chainId, chainRole: locked.chainRole });
    state.disasterHistory[0].loss = "無直接災損；坡地土壤含水量上升";
    state.seasonFlow.damageApplied[index] = true;
    return { status: "weather", disasterKey: "rain", displayName: "豪雨", scale: scale.label, affected: 0, collapsedCount: 0, populationLoss: 0, satisfactionLoss: 0, totalDamage: 0 };
  }
  const multipliers = disasterResponseMultipliers(
    locked,
    state.seasonFlow.disasterResponses[index]?.key ?? "free",
  );
  const result = await triggerDisasterArea(
    locked.type,
    locked.key,
    center,
    locked.lesson,
    scale,
    multipliers,
    locked.forcedByQuietSeasons,
    variant?.key,
    null,
    {
      suppressReport,
      chainId: locked.chainId,
      chainRole: locked.chainRole,
      learningEventId: disasterLearningEventId(index, locked),
    },
  );
  if (result?.status !== "cancelled") state.seasonFlow.damageApplied[index] = true;
  return result;
}

function updateSlopeInstabilityAfterDisasters(results) {
  let next = Math.max(0, state.slopeInstability - RULES.disaster.slope.seasonalDecay);
  results.filter((result) => ["damage", "weather"].includes(result?.status)).forEach((result) => {
    next += RULE_MATH.slopeInstabilityGain(result.disasterKey, result.scaleKey, result.variantKey);
    if (result.disasterKey === "landslide") next -= RULES.disaster.chain.instabilityReductionAfterLandslide;
  });
  state.slopeInstability = clamp(Math.round(next), 0, 100);
}

function showCombinedDisasterReport(results) {
  const valid = results.filter((result) => result?.status === "damage");
  if (!valid.length) return;
  const populationLoss = valid.reduce((sum, result) => sum + result.populationLoss, 0);
  const relocatedPopulation = valid.reduce((sum, result) => sum + (result.relocatedPopulation ?? 0), 0);
  const satisfactionLoss = valid.reduce((sum, result) => sum + result.satisfactionLoss, 0);
  const collapseSatisfactionPenalty = valid.reduce((sum, result) => sum + (result.collapseSatisfactionPenalty ?? 0), 0);
  const collapsedCount = valid.reduce((sum, result) => sum + result.collapsedCount, 0);
  const affected = valid.reduce((sum, result) => sum + result.affected, 0);
  const sections = valid.map((result, index) => `第 ${index + 1} 場｜${result.displayName}（${result.scale}）\n影響 ${result.affected} 格、倒塌 ${result.collapsedCount} 棟、人口 -${result.populationLoss}、滿意度 -${Math.round(result.satisfactionLoss * 100)}${result.relocatedPopulation > 0 ? `\n倒塌地塊人口遷移｜${result.relocatedPopulation} 人` : ""}${result.collapseSatisfactionPenalty > 0 ? `\n建築倒塌衝擊｜滿意度 -${result.collapseSatisfactionPenalty}` : ""}`).join("\n\n");
  const sequenceNames = results
    .filter((result) => ["weather", "damage"].includes(result?.status))
    .map((result) => result.displayName)
    .filter(Boolean);
  const focus = valid.reduce((best, result) => result.totalDamage >= (best?.totalDamage ?? -1) ? result : best, null);
  const combinedMeta = {
    ...focus.reportMeta,
    displayName: valid.map((result) => result.displayName).join("＋"),
    learningEventId: valid.find((result) => result.reportMeta?.learningEventId)?.reportMeta.learningEventId ?? null,
    affectedTiles: valid.flatMap((result) => result.reportMeta?.affectedTiles ?? []),
    sites: valid.flatMap((result) => result.reportMeta?.sites ?? []),
    collapseSatisfactionPenalty,
  };
  showDisasterReport(
    sequenceNames.length > 1 ? `${sequenceNames.join("與")}｜合併災損報告` : valid[0].reportTitle,
    valid.length > 1
      ? `${sections}\n\n合計：影響 ${affected} 格、倒塌 ${collapsedCount} 棟、人口 -${populationLoss}、滿意度 -${Math.round(satisfactionLoss * 100)}。${relocatedPopulation > 0 ? `\n倒塌地塊人口遷移合計｜${relocatedPopulation} 人` : ""}${collapseSatisfactionPenalty > 0 ? `\n建築倒塌衝擊合計｜滿意度 -${collapseSatisfactionPenalty}` : ""}`
      : results.some((result) => result.disasterKey === "rain") ? `本季先後出現豪雨與${valid[0].displayName}；豪雨本身無直接災損。\n\n${valid[0].reportBody}` : valid[0].reportBody,
    "",
    { role: "geology", label: "工務局", mood: "concerned", quote: "「本季接連出現多種災情，復原時需一併檢查排水、道路與坡地狀態。」" },
    combinedMeta,
    { open: false },
  );
}

function resolveDisasterExploration(index, locked, result, { persist = false } = {}) {
  const response = state.seasonFlow.disasterResponses[index];
  const payment = state.seasonFlow.disasterPayments[index];
  const siteSource = result?.reportMeta?.sites?.length
    ? result.reportMeta.sites
    : result?.reportMeta?.affectedTiles?.length
      ? result.reportMeta.affectedTiles
      : result?.results?.length
        ? result.results
        : Number.isInteger(locked?.x) && Number.isInteger(locked?.y)
          ? [{ x: locked.x, y: locked.y }]
          : [];
  const locations = normalizeExplorationLocations(siteSource);
  const responseLabel = response?.label ?? "依既定應變執行";
  const displayName = result?.displayName ?? locked?.variantLabel ?? locked?.type ?? "災害";
  const satisfactionPoints = Math.round((Number(result?.satisfactionLoss) || 0) * 100);
  const isWeather = result?.status === "weather";
  const detail = isWeather
    ? `${explorationPaymentSummary(payment)}｜無直接災損`
    : `${explorationPaymentSummary(payment)}｜影響 ${result?.affected ?? locations.length} 格、耐久 -${result?.totalDamage ?? 0}、人口 -${result?.populationLoss ?? 0}、滿意度 -${satisfactionPoints}、倒塌 ${result?.collapsedCount ?? 0} 棟`;
  const metricChanges = isWeather ? {} : {
    population: -(Number(result?.populationLoss) || 0),
    satisfaction: -satisfactionPoints,
  };
  Object.entries(explorationPaymentMetricChanges(payment)).forEach(([metric, amount]) => {
    metricChanges[metric] = (Number(metricChanges[metric]) || 0) + amount;
  });
  return upsertExplorationEntry(disasterExplorationSourceKey(index), {
    type: "disaster",
    title: `${displayName}應變結果`,
    summary: `選擇「${responseLabel}」｜${result?.scale ?? locked?.scaleLabel ?? ""}`,
    detail,
    metricChanges,
    status: "resolved",
    locations,
    relatedKey: locked?.key ?? result?.disasterKey ?? "",
  }, { persist });
}

async function resolveLockedDisasters() {
  const lockedItems = state.seasonFlow.lockedDisasters;
  if (!lockedItems.length) {
    updateSlopeInstabilityAfterDisasters([]);
    return { status: "none", results: [] };
  }
  const damageItems = lockedItems.filter((item) => item?.status === "locked");
  if (!damageItems.length) {
    updateSlopeInstabilityAfterDisasters([]);
    return lockedItems[0] ?? { status: "none", results: [] };
  }
  const chained = damageItems.length > 1;
  const results = [];
  for (let index = 0; index < lockedItems.length; index += 1) {
    const locked = lockedItems[index];
    if (locked?.status !== "locked") continue;
    const result = await resolveOneLockedDisaster(locked, index, chained);
    resolveDisasterExploration(index, locked, result, { persist: false });
    results.push({ ...result, scaleKey: locked.scaleKey, variantKey: locked.variantKey, chainRole: locked.chainRole });
    if (result?.status === "cancelled") break;
  }
  state.seasonFlow.resolvedDisasters = results.map((result) => ({
    status: result.status,
    disasterKey: result.disasterKey,
    scaleKey: result.scaleKey,
    chainRole: result.chainRole ?? null,
  }));
  updateSlopeInstabilityAfterDisasters(results);
  if (chained && results.some((result) => result.status === "damage")) showCombinedDisasterReport(results);
  state.seasonFlow.presentationStage = results.some((result) => result.status === "damage") ? "report" : "damage";
  if (results.some((result) => result.status === "damage")) postDisasterDialogue(results);
  else if (results.some((result) => result.status === "weather")) setContextDialogueQueue(`rain-safe-${state.turn}`, [
    {
      role: "weather",
      mood: "alert",
      title: "豪雨觀測結報",
      text: "本季豪雨已減弱，觀測未顯示直接災損。坡地土壤含水量仍偏高，後續仍須留意洪水與土石流風險。",
    },
    {
      role: "citizen",
      mood: "hopeful",
      title: "市民平安回報",
      text: "目前沒有接獲建築受損或居民傷亡通報，生活秩序正逐步恢復。",
    },
  ]);
  if (chained) checkEnding();
  return {
    status: results.some((result) => result.status === "damage") ? "damage" : results.some((result) => result.status === "weather") ? "weather" : lockedItems[0]?.status ?? "none",
    results,
    affected: results.reduce((sum, result) => sum + (result.affected ?? 0), 0),
    collapsedCount: results.reduce((sum, result) => sum + (result.collapsedCount ?? 0), 0),
    type: results.map((result) => result.displayName).filter(Boolean).join("＋"),
    scale: results.length > 1 ? "連鎖" : results[0]?.scale ?? "",
  };
}

function weightedChoice(items, weightFor) {
  const total = items.reduce((sum, item) => sum + Math.max(0, weightFor(item)), 0);
  if (total <= 0) return items[0];
  let cursor = random() * total;
  for (const item of items) {
    cursor -= Math.max(0, weightFor(item));
    if (cursor <= 0) return item;
  }
  return items.at(-1);
}

function disasterRiskValue(disasterKey, tile) {
  const riskKey = disasterRiskKey[disasterKey];
  const localRisk = ["landslide", "rockfall"].includes(disasterKey)
    ? effectiveLandslideRiskForTile(tile)
    : tile.risks[riskKey] ?? 0;
  return RULE_MATH.regionalDisasterRisk(disasterKey, tile.terrain, localRisk);
}

function disasterChance(disasterKey, tile) {
  const hazard = RULES.disaster.hazards[disasterKey];
  if (!hazard) return 0;
  const climateMultiplier = ["flood", "typhoon"].includes(disasterKey)
    ? climateChanceMultiplier(disasterKey)
    : 1;
  return disasterRiskValue(disasterKey, tile)
    * hazard.coefficient
    * climateMultiplier;
}

function facilityRuleValue(group, building, disasterKey) {
  return RULE_MATH.facilityMitigationValue(group, building, disasterKey);
}

function chooseDisasterScale(disasterKey, centerTile, forcedSmall = false) {
  if (disasterKey === "rockfall") {
    return disasterScales.find((scale) => scale.key === RULES.disaster.rockfall.fixedScale) ?? disasterScales[0];
  }
  const risk = disasterRiskValue(disasterKey, centerTile);
  const pressure = state.turn >= RULES.majorDisasterPressure.unlockTurn ? state.majorDisasterPressure : 0;
  const chances = RULE_MATH.disasterScaleChances(risk, forcedSmall, pressure);
  const roll = random();
  if (roll < chances.large) return disasterScales[2];
  if (roll < chances.large + chances.medium) return disasterScales[1];
  return disasterScales[0];
}

function disasterSpreadScore(disasterKey, centerTile, tile) {
  const risk = disasterRiskValue(disasterKey, tile);
  const distance = Math.max(Math.abs(centerTile.x - tile.x), Math.abs(centerTile.y - tile.y));
  return risk * 2 - distance * 0.18;
}

function disasterImpactTiles(disasterKey, centerTile, scale, includeCenter = false, variantKey = null) {
  return developedTiles()
    .filter((tile) => {
      if (disasterKey === "rockfall" && !RULES.disaster.rockfall.eligibleTerrains.includes(tile.terrain)) return false;
      const distance = Math.max(Math.abs(centerTile.x - tile.x), Math.abs(centerTile.y - tile.y));
      const isCenter = tile.x === centerTile.x && tile.y === centerTile.y;
      if (disasterKey === "rockfall" && !isCenter) return false;
      return RULE_MATH.disasterImpactEligible(
        disasterKey,
        scale.key,
        distance,
        disasterRiskValue(disasterKey, tile),
        includeCenter,
        isCenter,
        variantKey,
      );
    })
    .sort((a, b) => disasterSpreadScore(disasterKey, centerTile, b) - disasterSpreadScore(disasterKey, centerTile, a))
    .slice(0, RULE_MATH.disasterImpactLimit(disasterKey, scale, variantKey));
}

function monitoringStationImpactTiles(disasterKey, centerTile, scale, includeCenter = false, variantKey = null) {
  return state.grid.flat().filter((tile) => {
    if (tile.building !== Building.MONITORING_STATION || tile.hp <= 0) return false;
    if (disasterKey === "rockfall") return false;
    const distance = Math.max(Math.abs(centerTile.x - tile.x), Math.abs(centerTile.y - tile.y));
    const isCenter = tile.x === centerTile.x && tile.y === centerTile.y;
    return RULE_MATH.disasterImpactEligible(
      disasterKey,
      scale.key,
      distance,
      disasterRiskValue(disasterKey, tile),
      includeCenter,
      isCenter,
      variantKey,
    );
  });
}

function applyDisasterDamage(disasterKey, tile, scale, responseMultipliers = null) {
  const result = projectDisasterSiteDamage(disasterKey, tile, scale, responseMultipliers);
  tile.hp = result.afterHp;
  if (result.collapsed) {
    tile.building = Building.NONE;
    tile.hp = 0;
    tile.isStarterBuilding = false;
  }
  return result;
}

function projectDisasterSiteDamage(disasterKey, tile, scale, responseMultipliers = null) {
  const x = tile.x;
  const y = tile.y;
  const building = tile.building;
  const buildingName = buildingMeta[tile.building]?.label ?? "開發區";
  const beforeHp = tile.hp;
  const populationBefore = tilePopulation(tile);
  const baseDamage = calculateBuildingDamage(disasterKey, tile);
  const damage = Math.round(clamp(baseDamage * scale.damageMultiplier * (responseMultipliers?.building ?? 1), 1, 100));
  const mitigated = getDisasterDamageMultiplier(disasterKey, tile) < 1;
  const populationLossMultiplier = getDisasterPopulationLossMultiplier(disasterKey, tile)
    * (state.eventModifiers.disasterPopulationLossMultiplier ?? 1)
    * (responseMultipliers?.population ?? 1);
  const satisfactionLossMultiplier = getDisasterSatisfactionLossMultiplier(disasterKey, tile)
    * (responseMultipliers?.satisfaction ?? 1);
  const afterHp = Math.round(clamp(tile.hp - damage, 0, 100));
  const collapsed = afterHp <= 0;
  return { x, y, building, buildingName, beforeHp, afterHp, damage, collapsed, mitigated, populationBefore, populationAfter: populationBefore, populationLoss: 0, populationLossMultiplier, satisfactionLossMultiplier };
}

function disasterAdvisorAssessment(type, results, populationLoss, satisfactionLoss, collapsedCount, mitigationActive) {
  const totalDamage = results.reduce((sum, result) => sum + result.damage, 0);
  const averageDamage = results.length ? totalDamage / results.length : 0;
  const satisfactionPoints = Math.round(satisfactionLoss * 100);

  if (collapsedCount > 0) {
    return {
      level: "collapse",
      mood: "alert",
      quote: `這次${type}已造成 ${collapsedCount} 棟建築倒塌。先修復城市機能，再檢查同類高風險地塊的防護缺口。`,
    };
  }
  if (averageDamage >= 45 || populationLoss >= 12 || satisfactionPoints >= 8) {
    return {
      level: "major",
      mood: "alert",
      quote: `這次${type}造成重大損失，雖未倒塌，受損建築仍可能降低城市運作效率，應優先修復並補強防護。`,
    };
  }
  if (averageDamage >= 20 || populationLoss >= 6 || satisfactionPoints >= 4) {
    return {
      level: "moderate",
      mood: mitigationActive ? "reassured" : "alert",
      quote: mitigationActive
        ? `防災設施已壓低這次${type}的損失，但仍有明顯受損，建議檢查作用範圍與重疊配置。`
        : `這次${type}造成可控但明顯的損失；若在受災地點附近補上對應設施，下次衝擊會更低。`,
    };
  }
  return {
    level: "minor",
    mood: "reassured",
    quote: mitigationActive
      ? `這次${type}的損失輕微，現有防災配置發揮了作用，請持續維護設施耐久與涵蓋範圍。`
      : `這次${type}的損失尚屬輕微，但風險仍然存在，現在是補強受災區周邊防護的好時機。`,
  };
}

function disasterBuildingTypeImpact(results) {
  const totals = { fiscal: 0, population: 0, environment: 0, satisfaction: 0 };
  const counts = {};
  results.forEach((result) => {
    const impact = RULES.disaster.buildingTypeImpacts[result.building];
    if (!impact) return;
    counts[result.building] = (counts[result.building] ?? 0) + 1;
    Object.entries(impact).forEach(([metric, value]) => {
      totals[metric] += value;
    });
  });
  return { totals, counts };
}

function disasterBuildingTypeImpactText(impact) {
  const metricLabels = { fiscal: "財政", population: "人口", environment: "生態", satisfaction: "滿意" };
  const details = Object.entries(impact.counts).map(([building, count]) => {
    const effects = RULES.disaster.buildingTypeImpacts[building] ?? {};
    const values = Object.entries(effects)
      .map(([metric, value]) => `${metricLabels[metric]} ${metric === "population" ? impact.totals.population : `${value > 0 ? "+" : ""}${value * count}`}`)
      .join("、");
    return `${buildingMeta[building]?.label ?? building} ${count} 棟：${values}`;
  });
  return details.length ? `城市機能影響：${details.join("；")}。` : "";
}

function relocateCollapsedPopulation(results) {
  const collapsed = results.filter((result) => result.collapsed && tilePopulation(getTile(result.x, result.y)) > 0);
  if (!collapsed.length) return { relocated: 0, unplaced: 0, destinations: [] };

  const affectedKeys = new Set(results.map((result) => tileKey(result.x, result.y)));
  const standing = localizedPopulationTiles().filter((tile) => !collapsed.some((result) => result.x === tile.x && result.y === tile.y));
  const unaffected = standing.filter((tile) => !affectedKeys.has(tileKey(tile.x, tile.y)));
  const recipients = unaffected.length ? unaffected : standing;
  const weights = RULE_MATH.populationRelocationWeights(recipients.map((tile) => tile.hp));
  const destinationTotals = new Map();
  let relocated = 0;
  let unplaced = 0;

  collapsed.forEach((result) => {
    const source = getTile(result.x, result.y);
    const survivors = tilePopulation(source);
    source.population = 0;
    const allocation = RULE_MATH.allocatePopulationUnits(survivors, weights);
    let moved = 0;
    allocation.forEach((amount, index) => {
      if (!amount) return;
      const destination = recipients[index];
      destination.population = tilePopulation(destination) + amount;
      destinationTotals.set(destination, (destinationTotals.get(destination) ?? 0) + amount);
      state.populationRelocations.push({
        turn: state.turn,
        source: { x: source.x, y: source.y },
        destination: { x: destination.x, y: destination.y },
        population: amount,
      });
      moved += amount;
    });
    const stranded = Math.max(0, survivors - moved);
    result.populationAfter = 0;
    result.populationRelocated = moved;
    result.populationLoss += stranded;
    result.populationRelocationDestinations = allocation
      .map((amount, index) => amount > 0 ? { x: recipients[index].x, y: recipients[index].y, population: amount } : null)
      .filter(Boolean);
    relocated += moved;
    unplaced += stranded;
  });

  syncPopulationFromTiles();
  state.populationRelocations = state.populationRelocations.slice(-80);
  results.forEach((result) => {
    if (result.collapsed) return;
    const tile = getTile(result.x, result.y);
    result.populationAfter = tilePopulation(tile);
  });
  return {
    relocated,
    unplaced,
    destinations: [...destinationTotals.entries()].map(([tile, population]) => ({ x: tile.x, y: tile.y, population })),
  };
}

function applyLocalizedDisasterPopulationLoss(results, scale) {
  const affected = results.filter((result) => RULES.population.localizedBuildings.includes(result.building));
  if (!affected.length) return { requested: 0, actual: 0, functionalLoss: 0, relocated: 0, unplaced: 0, destinations: [] };
  const tiles = affected.map((result) => getTile(result.x, result.y));
  const weights = new Map(affected.map((result, index) => [
    tiles[index],
    result.damage * result.populationLossMultiplier,
  ]));
  const populationDamage = affected.reduce((sum, result) => sum + result.damage * result.populationLossMultiplier, 0);
  const requested = Math.round(clamp(populationDamage * scale.populationLossRate, 2, 32));
  const beforeBase = new Map(tiles.map((tile) => [tile, tilePopulation(tile)]));
  applyPopulationUnits(-requested, tiles, weights);
  const baseActual = tiles.reduce((sum, tile) => sum + beforeBase.get(tile) - tilePopulation(tile), 0);
  let functionalLoss = 0;
  affected.forEach((result, index) => {
    if (result.building !== Building.RESIDENTIAL) return;
    functionalLoss += Math.max(0, -applyPopulationUnits(-1, [tiles[index]], new Map([[tiles[index], 1]])));
  });
  affected.forEach((result, index) => {
    result.populationAfter = tilePopulation(tiles[index]);
    result.populationLoss = Math.max(0, result.populationBefore - result.populationAfter);
    result.populationRelocated = 0;
    result.populationRelocationDestinations = [];
  });
  const relocation = relocateCollapsedPopulation(results);
  return {
    requested,
    actual: baseActual + functionalLoss + relocation.unplaced,
    functionalLoss,
    ...relocation,
  };
}

async function triggerDisasterArea(type, disasterKey, centerTile, lesson, selectedScale = null, responseMultipliers = null, includeCenter = false, variantKey = null, animationDurationOverride = null, options = {}) {
  const season = currentSeason();
  const scale = disasterKey === "rockfall"
    ? disasterScales.find((item) => item.key === RULES.disaster.rockfall.fixedScale) ?? disasterScales[0]
    : selectedScale ?? chooseDisasterScale(disasterKey, centerTile);
  const variant = disasterVariantData(disasterKey, variantKey) ?? RULE_MATH.chooseDisasterVariant(disasterKey, random(), includeCenter);
  const developedImpactTiles = disasterImpactTiles(disasterKey, centerTile, scale, includeCenter, variant?.key);
  if (!developedImpactTiles.length) return { status: "none" };
  const learningEventId = options.learningEventId ?? disasterLearningEventId(0, {
    key: disasterKey,
    chainId: options.chainId ?? `direct-${centerTile.x}-${centerTile.y}`,
  });
  const learningSnapshot = DISASTER_LEARNING_KEYS.has(disasterKey)
    ? captureDisasterLearningSnapshot(disasterKey, developedImpactTiles, centerTile, scale, variant, learningEventId)
    : null;
  const monitoringObservers = activeMonitoringStationSnapshots();
  const impactTiles = [
    ...developedImpactTiles,
    ...monitoringStationImpactTiles(disasterKey, centerTile, scale, includeCenter, variant?.key),
  ];
  const results = impactTiles.map((tile) => {
    const distance = Math.max(Math.abs(centerTile.x - tile.x), Math.abs(centerTile.y - tile.y));
    const spreadMultiplier = RULE_MATH.disasterSpreadDamageMultiplier(disasterKey, distance);
    return applyDisasterDamage(disasterKey, tile, scale, {
      ...responseMultipliers,
      building: (responseMultipliers?.building ?? 1) * spreadMultiplier * (variant?.damageMultiplier ?? 1),
      population: (responseMultipliers?.population ?? 1) * (variant?.populationLossMultiplier ?? 1),
      satisfaction: (responseMultipliers?.satisfaction ?? 1) * (variant?.satisfactionLossMultiplier ?? 1),
    });
  });
  state.recentDisaster = {
    disasterKey,
    scaleKey: scale.key,
    variantKey: variant?.key ?? null,
    tiles: results.map((result) => ({ x: result.x, y: result.y })),
  };
  const currentRuins = new Set(state.ruins.map((pos) => tileKey(pos.x, pos.y)));
  results
    .filter((result) => result.collapsed)
    .forEach((result) => currentRuins.add(tileKey(result.x, result.y)));
  state.ruins = [...currentRuins].map((key) => {
    const [x, y] = key.split(",").map(Number);
    return { x, y };
  });
  upsertDisasterRecoveryCandidates(results, {
    disasterKey,
    disasterName: variant?.label ?? type,
    chainId: options.chainId ?? null,
  });
  const cityFunctionResults = results.filter((result) => [
    Building.RESIDENTIAL,
    Building.COMMERCIAL,
    Building.INDUSTRIAL,
    Building.TOURISM,
  ].includes(result.building));
  const satisfactionDamage = cityFunctionResults.reduce((sum, result) => sum + result.damage * result.satisfactionLossMultiplier, 0);
  const collapsedCount = results.filter((result) => result.collapsed).length;
  const baseSatisfactionLoss = clamp((satisfactionDamage / 100) * scale.satisfactionLossRate, 0.02, 0.28);
  const buildingImpact = disasterBuildingTypeImpact(results);
  const localizedPopulationLoss = applyLocalizedDisasterPopulationLoss(results, scale);
  buildingImpact.totals.population = -localizedPopulationLoss.functionalLoss;
  const populationLoss = localizedPopulationLoss.actual;
  const relocatedPopulation = localizedPopulationLoss.relocated;
  const satisfactionBeforeDisaster = state.satisfaction;
  state.satisfaction = clamp(state.satisfaction - baseSatisfactionLoss, 0, 1);
  const appliedBaseSatisfactionLoss = satisfactionBeforeDisaster - state.satisfaction;
  state.fiscal = Math.round(clamp(state.fiscal + buildingImpact.totals.fiscal, 0, 100));
  adjustEnvironment(buildingImpact.totals.environment);
  const satisfactionBeforeBuildingImpact = state.satisfaction;
  adjustSatisfaction(buildingImpact.totals.satisfaction);
  const buildingSatisfactionLoss = Math.max(0, satisfactionBeforeBuildingImpact - state.satisfaction);
  const requestedCollapseSatisfactionPenalty = RULE_MATH.collapseSatisfactionPenalty(collapsedCount);
  const satisfactionBeforeCollapsePenalty = state.satisfaction;
  state.satisfaction = clamp(state.satisfaction - requestedCollapseSatisfactionPenalty / 100, 0, 1);
  const collapseSatisfactionPenalty = Math.round(Math.max(0, satisfactionBeforeCollapsePenalty - state.satisfaction) * 100);
  const collapseSatisfactionLoss = collapseSatisfactionPenalty / 100;
  const satisfactionLoss = Math.max(0, satisfactionBeforeDisaster - state.satisfaction);
  addDisasterHistoryRecord(
    type,
    disasterKey,
    scale,
    season,
    results,
    populationLoss,
    satisfactionLoss,
    collapsedCount,
    buildingImpact.totals,
    variant,
    { ...options, learningEventId: DISASTER_LEARNING_KEYS.has(disasterKey) ? learningEventId : null },
    { base: appliedBaseSatisfactionLoss, buildingImpact: buildingSatisfactionLoss, collapsePenalty: collapseSatisfactionLoss },
  );
  recordMonitoringStationDisaster(monitoringObservers, type, disasterKey, scale, season, results, variant, options);

  const hasDamageMitigation = results.some((result) => result.mitigated);
  const hasPopulationMitigation = results.some((result) => result.populationLossMultiplier < 1);
  const hasSatisfactionMitigation = results.some((result) => result.satisfactionLossMultiplier < 1);
  const mitigationText = hasDamageMitigation || hasPopulationMitigation || hasSatisfactionMitigation
    ? `防災成效：${[
      hasDamageMitigation ? "建築傷害降低" : "",
      hasPopulationMitigation ? "人口損失降低" : "",
      hasSatisfactionMitigation ? "滿意損失降低" : "",
    ].filter(Boolean).join("、")}。`
    : "防災成效：受災區缺少有效設施涵蓋，本次衝擊未能獲得緩衝。";
  const mitigationActive = hasDamageMitigation || hasPopulationMitigation || hasSatisfactionMitigation;
  const buildingImpactText = disasterBuildingTypeImpactText(buildingImpact);
  const advisorAssessment = disasterAdvisorAssessment(
    type,
    results,
    populationLoss,
    satisfactionLoss,
    collapsedCount,
    mitigationActive,
  );

  updateTileInfo(selectedTile);
  updateHud();
  render();
  const animationCompleted = await playDisasterDamageAnimation(results, disasterKey, animationDurationOverride);
  const displayName = variant?.label ?? type;
  if (!animationCompleted) return { status: "cancelled", type, variant: displayName, scale: scale.label };
  const revealCompleted = await waitForDisasterReportReveal(centerTile, results, disasterKey);
  if (!revealCompleted) return { status: "cancelled", type, variant: displayName, scale: scale.label };

  const reportTitle = `災情通報：${displayName}｜${disasterScaleRangeLabel(scale)}`;
  const collapseImpactText = collapseSatisfactionPenalty > 0
    ? `\n建築倒塌衝擊｜滿意度 -${collapseSatisfactionPenalty}`
    : "";
  const relocationText = relocatedPopulation > 0 ? `\n倒塌地塊人口遷移：${relocatedPopulation} 人已轉往耐久較高的開發地塊。` : "";
  const reportBody = `第 ${currentYear()} 年 ${season.label}｜${season.climate}\n${lesson}\n\n災情範圍：${results.length} 個建築地塊受影響，${collapsedCount} 棟建築倒塌。\n城市影響：人口 -${populationLoss}，滿意度 -${Math.round(satisfactionLoss * 100)}。${collapseImpactText}${relocationText}${buildingImpactText ? `\n${buildingImpactText}` : ""}\n\n${mitigationText}`;
  const reportMeta = {
    displayName,
    disasterKey,
    learningEventId: DISASTER_LEARNING_KEYS.has(disasterKey) ? learningEventId : null,
    satisfactionBreakdown: {
      base: appliedBaseSatisfactionLoss,
      buildingImpact: buildingSatisfactionLoss,
      collapsePenalty: collapseSatisfactionLoss,
      total: satisfactionLoss,
    },
    collapseSatisfactionPenalty,
    center: { x: centerTile.x, y: centerTile.y },
    affectedTiles: results.map(({ x, y }) => ({ x, y })),
    sites: results.map((result) => ({
      x: result.x,
      y: result.y,
      building: result.building,
      buildingName: result.buildingName,
      beforeHp: result.beforeHp,
      afterHp: result.afterHp,
      collapsed: result.collapsed,
      populationBefore: result.populationBefore,
      populationAfter: result.populationAfter,
      populationLoss: result.populationLoss,
      populationRelocated: result.populationRelocated ?? 0,
      populationRelocationDestinations: result.populationRelocationDestinations ?? [],
    })),
  };
  const learningCycle = learningSnapshot ? createDisasterLearningCycle({
    eventId: learningEventId,
    disasterKey,
    displayName,
    scaleKey: scale.key,
    scaleLabel: disasterScaleRangeLabel(scale),
    variantKey: variant?.key ?? null,
    snapshot: learningSnapshot,
    result: {
      sites: results.map((result) => ({
        x: result.x,
        y: result.y,
        building: result.building,
        buildingName: result.buildingName,
        beforeHp: result.beforeHp,
        afterHp: result.afterHp,
        damage: result.damage,
        collapsed: result.collapsed,
        mitigated: result.mitigated,
        populationBefore: result.populationBefore,
        populationAfter: result.populationAfter,
        populationLoss: result.populationLoss,
      })),
      totalDamage: results.reduce((sum, result) => sum + result.damage, 0),
      populationLoss,
      satisfactionLoss: Math.round(satisfactionLoss * 100),
      collapsedCount,
      mitigationActive,
    },
  }) : null;
  if (learningCycle) saveGame();
  if (!options.suppressReport) showDisasterReport(
    reportTitle,
    reportBody,
    disasterMitigationBadgeHtml(disasterKey, hasDamageMitigation, hasPopulationMitigation, hasSatisfactionMitigation),
    {
      role: "geology",
      label: "工務局",
      mood: advisorAssessment.mood,
      quote: advisorAssessment.quote,
    },
    reportMeta,
    { open: false },
  );
  updateTileInfo(selectedTile);
  render();
  if (!options.suppressReport) checkEnding();
  return {
    status: "damage",
    type,
    variant: displayName,
    variantKey: variant?.key ?? null,
    scale: scale.label,
    populationLoss,
    relocatedPopulation,
    satisfactionLoss,
    baseSatisfactionLoss: appliedBaseSatisfactionLoss,
    buildingSatisfactionLoss,
    collapseSatisfactionPenalty,
    collapseSatisfactionLoss,
    collapsedCount,
    affected: results.length,
    buildingImpact: buildingImpact.totals,
    advisorAssessment: advisorAssessment.level,
    totalDamage: results.reduce((sum, result) => sum + result.damage, 0),
    results,
    reportTitle,
    reportBody,
    reportMeta,
    disasterKey,
    displayName,
    chainId: options.chainId ?? null,
    chainRole: options.chainRole ?? null,
  };
}

function getNeighborBuildingEfficiency(tile, building) {
  return neighbors(tile)
    .filter((nearby) => nearby.building === building && nearby.hp > 0)
    .reduce((best, nearby) => Math.max(best, buildingEfficiency(nearby)), 0);
}

function getStackedNeighborBuildingEfficiency(tile, building) {
  const efficiencies = neighbors(tile)
    .filter((nearby) => nearby.building === building && nearby.hp > 0)
    .map(buildingEfficiency)
    .sort((a, b) => b - a);
  const stacked = efficiencies.reduce((sum, efficiency, index) => {
    const weight = FACILITY_OVERLAP_WEIGHTS[Math.min(index, FACILITY_OVERLAP_WEIGHTS.length - 1)];
    return sum + efficiency * weight;
  }, 0);
  return clamp(stacked, 0, 1.5);
}

function getGlobalBuildingEfficiency(building) {
  return state.grid.flat()
    .filter((tile) => tile.building === building && tile.hp > 0)
    .reduce((best, tile) => Math.max(best, buildingEfficiency(tile)), 0);
}

function calculateBuildingDamage(disasterKey, tile) {
  const baseDamage = disasterBaseDamage[disasterKey] ?? 30;
  const riskKey = disasterRiskKey[disasterKey];
  const riskMultiplier = 1 + (tile.risks[riskKey] ?? 0);
  const terrainMultiplier = terrainDamageMultiplier[tile.terrain]?.[disasterKey] ?? 1;
  const vulnerability = buildingVulnerability[tile.building] ?? 1;
  const mitigation = getDisasterDamageMultiplier(disasterKey, tile);
  const liquefactionBonus = disasterKey === "earthquake" ? 1 + tile.risks.liquefaction * 0.5 : 1;
  return Math.round(clamp(baseDamage * riskMultiplier * terrainMultiplier * vulnerability * liquefactionBonus * mitigation, 1, 100));
}

function getDisasterDamageMultiplier(disasterKey, tile) {
  let multiplier = 1;
  const shelterEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.SHELTER);
  const wallEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.RETAINING_WALL);
  const basinEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.DETENTION_BASIN);
  const parkEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.GREEN_PARK);
  multiplier *= 1 - facilityRuleValue("damage", Building.SHELTER, disasterKey) * shelterEfficiency;
  multiplier *= 1 - facilityRuleValue("damage", Building.RETAINING_WALL, disasterKey) * wallEfficiency;
  multiplier *= 1 - facilityRuleValue("damage", Building.DETENTION_BASIN, disasterKey) * basinEfficiency;
  multiplier *= 1 - facilityRuleValue("damage", Building.GREEN_PARK, disasterKey) * parkEfficiency;
  return clamp(multiplier, 0.1, 1);
}

function getDisasterPopulationLossMultiplier(disasterKey, tile) {
  const shelterEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.SHELTER);
  let multiplier = 1;
  multiplier *= 1 - facilityRuleValue("populationLoss", Building.SHELTER, disasterKey) * shelterEfficiency;
  return clamp(multiplier, 0.4, 1);
}

function getDisasterSatisfactionLossMultiplier(disasterKey, tile) {
  const basinEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.DETENTION_BASIN);
  const parkEfficiency = getStackedNeighborBuildingEfficiency(tile, Building.GREEN_PARK);
  let multiplier = 1;
  multiplier *= 1 - facilityRuleValue("satisfactionLoss", Building.DETENTION_BASIN, disasterKey) * basinEfficiency;
  multiplier *= 1 - facilityRuleValue("satisfactionLoss", Building.GREEN_PARK, disasterKey) * parkEfficiency;
  return clamp(multiplier, 0.5, 1);
}

function checkEnding(turnOverride = state.turn) {
  const result = RULE_MATH.evaluateEnding({
    population: state.population,
    fiscal: state.fiscal,
    money: state.money,
    safetyScore: score(state.safety),
    environmentScore: score(state.environment),
    environmentalCrisisSeasons: state.environmentalCrisisSeasons,
    satisfactionScore: score(state.satisfaction),
    turn: turnOverride,
  });
  if (!result.ended) return;

  finalizeUnobservedDisasterLearning();
  flushResearchActiveTime();
  if (researchSessionReady()) state.researchSession.ended = true;
  renderResearchDataPanel();
  saveGame(true);
  gameEnded = true;
  stopResearchTimer({ ended: true });
  if (result.reason === "population") {
    showEndingMessage("遊戲結束：無人居住", "城市人口歸零，無法繼續營運。");
    return;
  }
  if (result.reason === "fiscal") {
    showEndingMessage("遊戲結束：財政崩潰", `財政值低於 10 且金幣為 0，目前財政值為 ${state.fiscal}。`);
    return;
  }
  if (result.reason === "safety") {
    showEndingMessage("遊戲結束：安全崩潰", "安全值降為 0，城市已無法維持基本防災能力。");
    return;
  }
  if (result.reason === "environment") {
    showEndingMessage(
      "遊戲結束：生態崩潰",
      `生態值已連續 ${RULES.game.environmentFailureConsecutiveSeasons} 季低於 ${RULES.game.environmentFailureThreshold}，城市已無法維持基本生活條件。`,
    );
    return;
  }

  const finalMetrics = {
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    safety: score(state.safety),
    environment: score(state.environment),
    satisfaction: score(state.satisfaction),
  };
  const assessment = RULE_MATH.mayoralAssessment(finalMetrics);
  const summary = `結算數值：金幣 ${finalMetrics.money}，財政 ${finalMetrics.fiscal}，人口 ${finalMetrics.population}，安全 ${finalMetrics.safety}，生態 ${finalMetrics.environment}，滿意 ${finalMetrics.satisfaction}。\n\n市政評語：${assessment.summary}\n${assessment.strength}\n${assessment.advice}`;
  showEndingMessage(
    result.won ? "任務達成：施政獲得市民肯定" : "任務結束：施政滿意度未達標",
    summary,
  );
}

function geologyRiskLevel(value) {
  if (value >= 0.6) return "高";
  if (value >= 0.3) return "中";
  return "低";
}

function geologyRiskEntries(tile) {
  return Object.entries(riskFacilityMeta).map(([key, meta]) => ({
    key,
    label: meta.label,
    value: key === "landslide"
      ? effectiveLandslideRiskForTile(tile)
      : clamp(Number(tile?.risks?.[key]) || 0, 0, 1),
    facility: meta.facility,
  }));
}

function setGeologyInfoDrawerOpen(open, { focus = false } = {}) {
  geologyInfoDrawerOpen = Boolean(open);
  updateTileInfo(selectedTile);
  if (!focus) return;
  if (geologyInfoDrawerOpen) ui.geologyInfoClose.focus();
  else ui.geologyInfoToggle.focus();
}

function setWorksTab(tab, { focus = false } = {}) {
  worksTab = tab === "engineering" ? "engineering" : "survey";
  const engineering = worksTab === "engineering";
  ui.worksSurveyTab.setAttribute("aria-selected", String(!engineering));
  ui.worksEngineeringTab.setAttribute("aria-selected", String(engineering));
  ui.worksSurveyTab.tabIndex = engineering ? -1 : 0;
  ui.worksEngineeringTab.tabIndex = engineering ? 0 : -1;
  ui.surveyButtons.hidden = engineering;
  ui.worksToolButtons.hidden = !engineering;
  if (geologyInfoDrawerOpen) setGeologyInfoDrawerOpen(false);
  if (focus) (engineering ? ui.worksEngineeringTab : ui.worksSurveyTab).focus();
}

function updateTileInfo(tile = selectedTile) {
  const current = tile ?? selectedTile;
  ui.geologyInfoToggleMeta.textContent = current ? formatTileCoordinate(current.x, current.y) : "未選取";
  ui.geologyInfoToggle.setAttribute("aria-expanded", `${geologyInfoDrawerOpen}`);
  ui.geologyInfoDrawer.hidden = !geologyInfoDrawerOpen;
  ui.geologyInfoDrawer.setAttribute("aria-hidden", `${!geologyInfoDrawerOpen}`);
  ui.geologyInfoDrawer.classList.toggle("show", geologyInfoDrawerOpen);

  if (!current) {
    ui.geologyInfoTitle.textContent = "尚未選取地塊";
    ui.geologyInfoContent.innerHTML = `
      <div class="geology-info-empty">
        <span class="geology-empty-icon" aria-hidden="true"></span>
        <strong>等待選取地塊</strong>
        <p>請先在地圖上選取一格，再查看地形與探勘情報。</p>
      </div>`;
    return;
  }

  const terrainLabel = terrainDisplayLabel(current);
  const hasBuilding = current.building && current.building !== Building.NONE;
  const buildingLabel = hasBuilding ? buildingMeta[current.building]?.label ?? "未知建築" : "無建築";
  const buildingLevel = hasBuilding && RULE_MATH.buildingLevel(current.level) > 1
    ? ` Lv${RULE_MATH.buildingLevel(current.level)}`
    : "";
  ui.geologyInfoTitle.textContent = `${terrainLabel}${formatTileCoordinate(current.x, current.y)}`;

  const basicInfo = `
    <dl class="geology-basic-info">
      <div><dt>座標</dt><dd>${formatTileCoordinate(current.x, current.y)}</dd></div>
      <div><dt>地形</dt><dd>${escapeHtml(terrainLabel)}</dd></div>
      <div><dt>建築</dt><dd>${escapeHtml(buildingLabel)}${buildingLevel}</dd></div>
      <div><dt>人口</dt><dd>${tilePopulation(current)}</dd></div>
      <div><dt>探勘</dt><dd>${current.surveyed ? "已完成" : "尚未完成"}</dd></div>
    </dl>`;

  if (!current.surveyed) {
    const slopeAlert = hasSlopeInfluence(current) ? "此地塊鄰近坡地，需探勘確認實際風險。" : "";
    ui.geologyInfoContent.innerHTML = `${basicInfo}
      <div class="geology-info-locked">
        <span class="geology-lock-icon" aria-hidden="true"></span>
        <div><strong>地質情報尚未解鎖</strong><p>委託探勘後，才能查看五項風險與設施建議。${slopeAlert}</p></div>
      </div>
      <button class="geology-return-button" type="button" data-geology-return-survey>返回探勘服務</button>`;
    return;
  }

  const risks = geologyRiskEntries(current);
  const highest = [...risks].sort((left, right) => right.value - left.value)[0];
  const recommendedFacility = buildingMeta[highest.facility]?.label ?? "防災設施";
  const riskRows = risks.map((risk) => {
    const percent = Math.round(risk.value * 100);
    const tone = mapRiskTone(risk.value);
    const label = risk.key === "landslide" && hasSlopeInfluence(current) ? `${risk.label}（坡地影響）` : risk.label;
    return `<div class="geology-risk-row risk-${tone}">
      <span>${escapeHtml(label)}</span>
      <div class="geology-risk-track" role="progressbar" aria-label="${escapeHtml(risk.label)}風險" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div>
      <b>${percent}％</b>
    </div>`;
  }).join("");
  ui.geologyInfoContent.innerHTML = `${basicInfo}
    <section class="geology-risk-section" aria-label="五項地質風險">
      <header><strong>風險評估</strong><span>低 0～29％｜中 30～59％｜高 60～100％</span></header>
      <div class="geology-risk-grid">${riskRows}</div>
    </section>
    <div class="geology-recommendation risk-${mapRiskTone(highest.value)}">
      <span>最高風險</span>
      <strong>${escapeHtml(highest.label)} ${Math.round(highest.value * 100)}％｜${geologyRiskLevel(highest.value)}</strong>
      <p>建議優先評估「${escapeHtml(recommendedFacility)}」。</p>
    </div>`;
}

function resizeCanvas({ force = false } = {}) {
  const rect = canvas.getBoundingClientRect();
  const nextWidth = Math.max(1, Math.floor(rect.width));
  const nextHeight = Math.max(1, Math.floor(rect.height));
  const previousViewport = mapSafeViewportSnapshot ?? mapSafeViewport();
  const previousCenter = viewportCenter(previousViewport);
  const centerWorld = !camera.autoFit && camera.zoom > 0
    ? { x: (previousCenter.x - camera.offsetX) / camera.zoom, y: (previousCenter.y - camera.offsetY) / camera.zoom }
    : null;
  const sizeChanged = canvas.width !== nextWidth || canvas.height !== nextHeight;
  const measuredViewport = mapSafeViewport();
  const viewportChanged = !mapSafeViewportSnapshot
    || ["left", "top", "right", "bottom"].some((key) => Math.abs(measuredViewport[key] - mapSafeViewportSnapshot[key]) > 0.5);
  if (!force && !sizeChanged && !viewportChanged) return;
  stopMapMotion();
  hoverTile = null;
  hideMapTooltip();
  if (sizeChanged || force) {
    canvas.width = nextWidth;
    canvas.height = nextHeight;
  }
  const nextViewport = mapSafeViewport();
  if (camera.autoFit) {
    camera.zoom = getFitZoom(nextViewport);
    centerCamera(nextViewport);
  } else if (centerWorld) {
    const nextCenter = viewportCenter(nextViewport);
    camera.offsetX = nextCenter.x - centerWorld.x * camera.zoom;
    camera.offsetY = nextCenter.y - centerWorld.y * camera.zoom;
    constrainCamera();
  } else {
    centerCamera(nextViewport);
  }
  mapSafeViewportSnapshot = nextViewport;
  updateZoomUi();
  if (state.grid.length === GRID_H && state.grid.every((row) => row?.length === GRID_W)) render();
}

function scheduleMapResize() {
  if (mapResizeFrame !== null) return;
  mapResizeFrame = window.requestAnimationFrame(() => {
    mapResizeFrame = null;
    resizeCanvas();
  });
}

function setupMapResizeObserver() {
  mapResizeObserver?.disconnect();
  if (typeof ResizeObserver !== "function" || !ui.mapStage) return;
  mapResizeObserver = new ResizeObserver(scheduleMapResize);
  [ui.mapStage, ui.municipalWorkspace, ui.desktopLeftSidebar, ui.desktopRightSidebar, ui.contextDialoguePanel]
    .filter(Boolean)
    .forEach((element) => mapResizeObserver.observe(element));
  mapSafeViewportSnapshot = mapSafeViewport();
}

function applyDisplayedMetricsPatchForTest(patch = {}) {
  if (patch.money !== undefined) state.money = Math.round(clamp(patch.money, 0, 100));
  if (patch.fiscal !== undefined) state.fiscal = Math.round(clamp(patch.fiscal, 0, 100));
  if (patch.population !== undefined) setPopulationTotal(patch.population);
  if (patch.safety !== undefined) state.safety = clamp(patch.safety, 0, 100) / 100;
  if (patch.environment !== undefined) state.environment = clamp(patch.environment, 0, 100) / 100;
  if (patch.satisfaction !== undefined) state.satisfaction = clamp(patch.satisfaction, 0, 100) / 100;
}

function applyPostSettlementMetricsForTest() {
  if (!TEST_MODE || !testPostSettlementMetrics) return;
  applyDisplayedMetricsPatchForTest(testPostSettlementMetrics);
  testPostSettlementMetrics = null;
}

function installTestApi() {
  if (!TEST_MODE) return;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const api = {
    ready: true,
    buildings: Object.freeze({ ...Building }),
    buildingVisualStyles() {
      return clone(buildingVisualStyles);
    },
    artPresentation() {
      return clone(artPresentation);
    },
    disasterVisualStyles() {
      return clone(disasterVisualStyles);
    },
    durabilityDeltaOpacity(progress, collapsed = false) {
      return durabilityDamageDeltaOpacity(clamp(Number(progress) || 0, 0, 1), Boolean(collapsed));
    },
    snapshot() {
      return {
        money: state.money,
        fiscal: state.fiscal,
        population: state.population,
        safety: score(state.safety),
        environment: score(state.environment),
        satisfaction: score(state.satisfaction),
        environmentalCrisisSeasons: state.environmentalCrisisSeasons,
        turn: state.turn,
        year: currentYear(),
        season: currentSeason().label,
        currentEvent: state.currentEvent?.name ?? null,
        eventMetricDelta: clone(state.eventMetricDelta),
        seasonFlow: clone({
          ...state.seasonFlow,
          lockedDisaster: currentLockedDisaster(),
          disasterResponse: currentDisasterResponse(),
          disasterPayment: state.seasonFlow.disasterPayments[state.seasonFlow.responseIndex] ?? null,
        }),
        pendingDisaster: clone(state.pendingDisaster),
        disasterQuietSeasons: state.disasterQuietSeasons,
        slopeInstability: state.slopeInstability,
        majorDisasterPressure: state.majorDisasterPressure,
        seasonMissions: clone(state.seasonMissions),
        explorationHistory: clone(state.explorationHistory),
        disasterLearning: clone(state.disasterLearning),
        researchSession: clone(state.researchSession),
        researchSummary: clone(researchSessionReady() ? currentResearchSummary() : null),
        disasterRecoveryBacklog: clone(state.disasterRecoveryBacklog),
        ruinNeighborhoodImpact: clone(currentRuinNeighborhoodImpact()),
        seasonMissionUi: {
          trackerVisible: !ui.contextRpgStandby.hidden && !ui.seasonMissionPanel.hidden,
          dialogueVisible: !ui.contextRpgDialogue.hidden,
          idleVisible: !ui.contextRpgStandby.hidden && !ui.contextRpgIdle.hidden,
          actionRows: [...ui.seasonMissionPanel.querySelectorAll("[data-season-mission-action]")]
            .map((row) => row.dataset.seasonMissionAction),
        },
        geologyInfoUi: {
          drawerOpen: geologyInfoDrawerOpen,
          selectedTile: selectedTile ? { x: selectedTile.x, y: selectedTile.y, surveyed: selectedTile.surveyed } : null,
        },
        disasterHistory: clone(state.disasterHistory),
        monitoringRecords: clone(state.monitoringRecords),
        populationRelocations: clone(state.populationRelocations),
        populationPressure: clone({
          totalExcess: cityPopulationPressure().totalExcess,
          penalty: cityPopulationPressure().penalty,
          tiles: cityPopulationPressure().tiles.map(({ tile, population, capacity, excess, tone }) => ({
            x: tile.x,
            y: tile.y,
            population,
            capacity,
            excess,
            tone,
          })),
        }),
        disasterStats: clone(state.disasterStats),
        lastTurnReport: clone(state.lastTurnReport),
        story: clone(state.story),
        failureWarningsSeen: clone(state.failureWarningsSeen),
        storyOpen: Boolean(activeStory),
        storyYear: activeStory?.chapter.year ?? null,
        storyChoiceMode: Boolean(activeStory?.choiceMode),
        storyResultMode: Boolean(activeStory?.resultMode),
        gameEnded,
        turnAdvancing,
        selectedBuild,
        selectedSurvey,
        hazardMode,
        hazardLayerMenuOpen: !ui.hazardLayerMenu.hidden,
        mapSettingsMenuOpen: !ui.mapSettingsMenu.hidden,
        repairMode,
        demolishMode,
        cleanupMode,
        upgradeMode,
        guidance: clone({
          candidate: activeGuidanceCandidate,
          collapsed: guidanceCollapsed,
          smartAttention: guidanceNeedsAttention(activeGuidanceCandidate),
          autoExpandedKeys: [...autoExpandedGuidanceKeys],
          activeTool: activeToolState(),
        }),
        pendingCleanup: pendingCleanupTile ? { x: pendingCleanupTile.x, y: pendingCleanupTile.y } : null,
        music: {
          desiredPlaying: musicDesiredPlaying,
          paused: ui.backgroundMusic.paused,
          volume: musicVolumePercent(),
          panelOpen: !ui.musicPanel.hidden,
          loadFailed: musicLoadFailed,
          hasSource: Boolean(ui.backgroundMusic.getAttribute("src")),
        },
        pendingTouchBuild: pendingTouchBuild ? clone(pendingTouchBuild) : null,
        buildSynergyPreview: clone(activeBuildSynergyPreview()),
        buildSynergyPreviewBadges: clone(buildSynergyPreviewBadgeItems(activeBuildSynergyPreview())),
        constructionAnimation: constructionCompletionAnimation ? {
          active: true,
          x: constructionCompletionAnimation.x,
          y: constructionCompletionAnimation.y,
          building: constructionCompletionAnimation.building,
          progress: constructionCompletionAnimation.progress,
          reducedMotion: constructionCompletionAnimation.reducedMotion,
        } : { active: false },
        repairAnimation: repairCompletionAnimation ? {
          active: true,
          x: repairCompletionAnimation.x,
          y: repairCompletionAnimation.y,
          building: repairCompletionAnimation.building,
          beforeHp: repairCompletionAnimation.beforeHp,
          previousAssetKey: repairCompletionAnimation.previousAssetKey,
          progress: repairCompletionAnimation.progress,
          reducedMotion: repairCompletionAnimation.reducedMotion,
        } : { active: false },
        cleanupAnimation: cleanupCompletionAnimation ? {
          active: true,
          x: cleanupCompletionAnimation.x,
          y: cleanupCompletionAnimation.y,
          progress: cleanupCompletionAnimation.progress,
          reducedMotion: cleanupCompletionAnimation.reducedMotion,
        } : { active: false },
        damageAnimation: disasterDamageAnimation ? {
          active: true,
          disasterKey: disasterDamageAnimation.disasterKey,
          progress: disasterDamageAnimation.progress,
          reducedMotion: disasterDamageAnimation.reducedMotion,
          tiles: disasterDamageAnimation.items.map((item) => ({ x: item.x, y: item.y })),
          transitions: disasterDamageAnimation.items
            .filter((item) => isHeavyDamageTransition(item))
            .map((item) => ({
              x: item.x,
              y: item.y,
              fromAssetKey: item.building,
              toAssetKey: damagedAssetKeyForBuilding(item.building),
              phase: damageTransitionPhase(item, disasterDamageAnimation.progress),
            })),
          collapses: disasterDamageAnimation.items
            .filter((item) => item.collapsed)
            .map((item) => ({
              x: item.x,
              y: item.y,
              phase: collapseDebrisPhase(disasterDamageAnimation.progress),
              fragmentCount: collapseDebrisFragments.length,
            })),
        } : { active: false },
        occurrenceAnimation: disasterOccurrenceAnimation ? {
          active: true,
          disasterKey: disasterOccurrenceAnimation.disasterKey,
          progress: disasterOccurrenceAnimation.progress,
          reducedMotion: disasterOccurrenceAnimation.reducedMotion,
          tiles: disasterOccurrenceAnimation.items.map((item) => ({ x: item.x, y: item.y })),
        } : { active: false },
        occurredDisasterImpact: (() => {
          const impact = occurredDisasterImpactContext();
          return impact ? {
            active: true,
            disasterKey: impact.disasterKey,
            center: clone(impact.center),
            tiles: clone(impact.tiles),
          } : { active: false };
        })(),
        recentDisasterImpact: (() => {
          const impact = recentDisasterImpactContext();
          return impact ? {
            active: true,
            disasterKey: impact.disasterKey,
            tiles: clone(impact.tiles),
          } : { active: false };
        })(),
        disasterReportReveal: disasterReportReveal ? {
          active: true,
          disasterKey: disasterReportReveal.disasterKey,
          center: clone(disasterReportReveal.center),
          tiles: clone(disasterReportReveal.tiles),
          duration: disasterReportReveal.duration,
        } : { active: false },
        disasterReport: {
          open: disasterReportPanelOpen,
          title: ui.disasterReportTitle.textContent,
          activeTab: ui.disasterReportTabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.disasterReportTab ?? "city",
          reopenAvailable: !ui.disasterReportReopen.hidden,
          sites: clone(lastDisasterReportData?.sites ?? []),
        },
        contextDialogue: {
          key: contextDialogueKey,
          index: contextDialogueIndex,
          active: contextDialogueQueue.length > 0,
          currentRole: contextDialogueQueue[contextDialogueIndex]?.role ?? null,
          currentAction: clone(contextDialogueQueue[contextDialogueIndex]?.action ?? null),
          completion: contextDialogueCompletion,
          transitioning: contextDialogueTransitioning,
          renderedRole: ui.contextRpgRole.textContent,
          identityAnimating: Boolean(contextDialogueIdentityAnimation),
          typing: !contextDialogueTypingComplete,
          typewriterEnabled: dialogueTypewriterEnabled,
          typewriterSpeed: dialogueTypewriterSpeed,
          autoPlayEnabled: dialogueAutoPlayEnabled,
          autoPlayPending: contextDialogueAutoPlayTimer !== null,
          typingSoundEnabled: dialogueTypingSoundEnabled,
          displayedText: ui.contextRpgText.textContent,
          fullText: contextDialogueTypingText,
          queue: clone(contextDialogueQueue),
        },
        disasterLearningUi: {
          visible: !ui.disasterLearningPanel.hidden,
          reviewMode: state.disasterLearning.reviewMode,
          activeEventId: state.disasterLearning.activeEventId,
          selectedChoice: disasterLearningSelectedChoice,
          title: ui.disasterLearningTitle.textContent,
          prompt: ui.disasterLearningPrompt.textContent,
          choices: [...ui.disasterLearningChoices.querySelectorAll("button")].map((button) => button.textContent),
        },
        durabilityIndicators: state.grid.flat().map((tile) => {
          const presentation = durabilityIndicatorPresentation(tile);
          if (!presentation) return null;
          const world = gridToWorld(tile.x, tile.y);
          const anchor = buildingDurabilityAnchor(tile, world.x, world.y, presentation.building);
          return { x: tile.x, y: tile.y, anchor, ...presentation };
        }).filter(Boolean),
        disasterHistoryHighlight: disasterHistoryHighlight ? {
          active: true,
          disasterKey: disasterHistoryHighlight.disasterKey,
          progress: disasterHistoryHighlight.progress,
          selected: clone(disasterHistoryHighlight.selected),
          tiles: clone(disasterHistoryHighlight.tiles),
        } : { active: false },
        camera: {
          zoom: camera.zoom,
          offsetX: camera.offsetX,
          offsetY: camera.offsetY,
          autoFit: camera.autoFit,
          moving: mapMotionFrame !== null,
          limits: clone(getCameraLimits()),
        },
        workspaceLayout: {
          compact: !isDesktopWorkspace(),
          leftCollapsed: desktopLeftCollapsed,
          rightCollapsed: desktopRightCollapsed,
          rightAutoExpanded: Boolean(desktopBlockingSidebarKey && desktopBlockingRightRestore),
          blockingKey: desktopBlockingSidebarKey,
          mapWidth: Math.round(ui.mapStage?.getBoundingClientRect().width ?? 0),
          mapHeight: Math.round(ui.mapStage?.getBoundingClientRect().height ?? 0),
          safeViewport: clone(mapSafeViewport()),
          overlays: (() => {
            const stage = ui.mapStage?.getBoundingClientRect();
            if (!stage) return null;
            const relativeRect = (element) => {
              const rect = element?.getBoundingClientRect();
              return rect ? {
                left: rect.left - stage.left,
                top: rect.top - stage.top,
                right: rect.right - stage.left,
                bottom: rect.bottom - stage.top,
                width: rect.width,
                height: rect.height,
              } : null;
            };
            return {
              left: relativeRect(ui.desktopLeftSidebar),
              right: relativeRect(ui.desktopRightSidebar),
              dialogue: relativeRect(ui.contextDialoguePanel),
            };
          })(),
        },
        mapCoordinateScale: {
          columns: Array.from({ length: GRID_W }, (_, x) => mapColumnLabel(x)),
          rows: Array.from({ length: GRID_H }, (_, y) => `${y + 1}`),
        },
        populationActivity: {
          enabled: populationActivityEnabled,
          count: populationActivityCount(),
          visualCount: populationActivityAgents(motionReduced() ? 0 : performance.now()).length,
          moving: populationAnimationFrame !== null && !motionReduced() && !populationAnimationPaused(),
          transition: populationMotionTransition ? clone(populationMotionTransition) : null,
          emergency: populationEmergencyMotion ? clone(populationEmergencyMotion) : null,
        },
        selectedTile: selectedTile ? { x: selectedTile.x, y: selectedTile.y } : null,
        loadedAssetCount: Object.keys(images).length,
        expectedAssetCount: Object.keys(assetPaths).length,
        loadedAssetSources: clone(loadedAssetSources),
        grid: state.grid.flat().map((tile) => ({
          x: tile.x,
          y: tile.y,
          terrain: tile.terrain,
          terrainAssetKey: terrainAssetKeyForTile(tile),
          riverConnections: tile.terrain === Terrain.RIVER ? [...(tile.riverConnections ?? [])] : [],
          riverRole: tile.riverRole ?? null,
          coastRole: tile.coastRole ?? null,
          coastVariant: tile.coastVariant ?? null,
          building: tile.building,
          level: RULE_MATH.buildingLevel(tile.level),
          hp: tile.hp,
          population: tilePopulation(tile),
          populationCapacity: tilePopulationPressure(tile).capacity,
          populationExcess: tilePopulationPressure(tile).excess,
          populationPressureTone: tilePopulationPressure(tile).tone,
          visualAssetKey: hasRuin(tile) ? RUIN_FOUNDATION : buildingVisualAssetKey(tile),
          buildingVisual: clone(buildingVisualSnapshot(tile)),
          ruinRenderBounds: clone(ruinRenderSnapshot(tile)),
          surveyed: tile.surveyed,
          isStarterBuilding: tile.isStarterBuilding,
          researchPlayerBuilt: Boolean(tile.researchPlayerBuilt),
          monitoringStationId: tile.monitoringStationId ?? null,
          monitoringStartedTurn: tile.monitoringStartedTurn ?? null,
          synergies: activeAdjacencySynergiesForTile(tile),
          synergySummaries: activeAdjacencySynergySummariesForTile(tile),
          risks: { ...tile.risks },
        })),
      };
    },
    startMapInertiaFixture(velocityX = 2400, velocityY = 360) {
      startMapInertia(velocityX, velocityY);
      return mapMotionFrame !== null;
    },
    findBuildableTile(building = Building.RESIDENTIAL) {
      const tile = state.grid.flat().find((candidate) => !placementError(candidate, building));
      return tile ? { x: tile.x, y: tile.y, terrain: tile.terrain } : null;
    },
    prepareBuildSynergyPreviewFixture(kind = "multiplePositive") {
      const center = getTile(4, 4);
      for (let y = 2; y <= 6; y += 1) {
        for (let x = 2; x <= 6; x += 1) {
          const tile = getTile(x, y);
          tile.terrain = Terrain.PLAIN;
          tile.coastRole = null;
          tile.coastVariant = null;
          tile.building = Building.NONE;
          tile.level = 1;
          tile.hp = 0;
          tile.isStarterBuilding = false;
          tile.monitoringStationId = null;
          tile.monitoringStartedTurn = null;
          tile.risks.flood = 0.2;
        }
      }
      state.ruins = state.ruins.filter((item) => item.x < 2 || item.x > 6 || item.y < 2 || item.y > 6);
      const place = (x, y, building, options = {}) => {
        const tile = getTile(x, y);
        tile.building = building;
        tile.level = 1;
        tile.hp = options.hp ?? 100;
        tile.isStarterBuilding = Boolean(options.starter);
        if (options.floodRisk !== undefined) tile.risks.flood = options.floodRisk;
      };
      let selected = Building.RESIDENTIAL;
      if (kind === "multiplePositive") {
        place(3, 4, Building.COMMERCIAL);
        place(5, 4, Building.COMMERCIAL);
      } else if (kind === "negative") {
        place(3, 4, Building.INDUSTRIAL);
      } else if (kind === "conditional") {
        selected = Building.DETENTION_BASIN;
        place(5, 4, Building.RESIDENTIAL, { floodRisk: 0.6 });
      } else if (kind === "capped") {
        selected = Building.COMMERCIAL;
        place(5, 4, Building.RESIDENTIAL);
        place(5, 3, Building.COMMERCIAL);
        place(6, 4, Building.COMMERCIAL);
        place(5, 5, Building.COMMERCIAL);
      }
      clearBuildSelection();
      render();
      return { kind, selected, target: { x: center.x, y: center.y } };
    },
    prepareActiveSynergyTooltipFixture(kind = "positive") {
      const center = getTile(4, 4);
      for (let y = 2; y <= 6; y += 1) {
        for (let x = 2; x <= 6; x += 1) {
          const tile = getTile(x, y);
          tile.terrain = Terrain.PLAIN;
          tile.coastRole = null;
          tile.coastVariant = null;
          tile.building = Building.NONE;
          tile.level = 1;
          tile.hp = 0;
          tile.isStarterBuilding = false;
          tile.monitoringStationId = null;
          tile.monitoringStartedTurn = null;
        }
      }
      state.ruins = state.ruins.filter((item) => item.x < 2 || item.x > 6 || item.y < 2 || item.y > 6);
      state.eventModifiers.incomeMultiplier = kind === "income" ? 1.5 : 1;
      const place = (x, y, building, options = {}) => {
        const tile = getTile(x, y);
        tile.building = building;
        tile.level = 1;
        tile.hp = options.hp ?? 100;
        tile.isStarterBuilding = Boolean(options.starter);
        return tile;
      };
      place(center.x, center.y, Building.RESIDENTIAL, {
        hp: kind === "reduced" ? 40 : 100,
        starter: kind === "reduced",
      });
      const sourceBuilding = kind === "negative" ? Building.INDUSTRIAL : Building.COMMERCIAL;
      const sources = kind === "none"
        ? []
        : kind === "overlap"
          ? [place(3, 4, sourceBuilding), place(5, 4, sourceBuilding), place(4, 3, sourceBuilding)]
          : [place(3, 4, sourceBuilding)];
      clearBuildSelection();
      hoverTile = null;
      hideMapTooltip();
      render();
      return {
        kind,
        target: { x: center.x, y: center.y },
        sources: sources.map((source) => ({ x: source.x, y: source.y })),
      };
    },
    prepareCollapsePopulationRelocationFixture() {
      state.grid.flat().forEach((tile) => {
        tile.building = Building.NONE;
        tile.level = 1;
        tile.hp = 0;
        tile.population = 0;
        tile.isStarterBuilding = false;
        tile.monitoringStationId = null;
        tile.monitoringStartedTurn = null;
      });
      state.ruins = [];
      const place = (x, y, building, hp, population) => {
        const tile = getTile(x, y);
        tile.terrain = Terrain.PLAIN;
        tile.building = building;
        tile.level = 1;
        tile.hp = hp;
        tile.population = population;
        tile.risks.fault = 1;
        tile.risks.liquefaction = 1;
        return { x, y };
      };
      const target = place(4, 4, Building.RESIDENTIAL, 8, 40);
      const highDurability = place(0, 0, Building.COMMERCIAL, 100, 20);
      const lowerDurability = place(8, 8, Building.INDUSTRIAL, 50, 0);
      syncPopulationFromTiles();
      updateHud();
      render();
      return { target, highDurability, lowerDurability };
    },
    prepareRuinNeighborhoodFixture({ affectedCount = 2, satisfaction = 50 } = {}) {
      state.grid.flat().forEach((tile) => {
        tile.building = Building.NONE;
        tile.level = 1;
        tile.hp = 0;
        tile.population = 0;
        tile.isStarterBuilding = false;
        tile.monitoringStationId = null;
        tile.monitoringStartedTurn = null;
      });
      const ruin = getTile(4, 4);
      state.ruins = [{ x: ruin.x, y: ruin.y }];
      const sites = [
        [3, 3], [4, 3], [5, 3], [3, 4],
        [5, 4], [3, 5], [4, 5], [5, 5],
      ];
      sites.slice(0, clamp(Math.round(Number(affectedCount) || 0), 0, sites.length))
        .forEach(([x, y], index) => {
          const tile = getTile(x, y);
          tile.terrain = Terrain.PLAIN;
          tile.building = index % 2 === 0 ? Building.RESIDENTIAL : Building.COMMERCIAL;
          tile.level = 1;
          tile.hp = 100;
        });
      state.satisfaction = clamp(Number(satisfaction) || 0, 0, 100) / 100;
      syncPopulationFromTiles();
      updateHud();
      render();
      return clone(currentRuinNeighborhoodImpact());
    },
    applyRuinNeighborhoodPenalty() {
      const result = applyRuinNeighborhoodPenalty();
      updateHud();
      return clone(result);
    },
    clearRuin(x, y) {
      state.ruins = state.ruins.filter((ruin) => ruin.x !== x || ruin.y !== y);
      render();
      return clone(currentRuinNeighborhoodImpact());
    },
    setTilePopulation(x, y, value) {
      const tile = getTile(x, y);
      if (!tile) throw new Error(`地塊不存在：${x},${y}`);
      const otherPopulation = state.grid.flat().reduce((sum, candidate) => sum + (candidate === tile ? 0 : tilePopulation(candidate)), 0);
      tile.population = Math.round(clamp(Number(value) || 0, 0, Math.max(0, 100 - otherPopulation)));
      syncPopulationFromTiles();
      updateHud();
      updateTileInfo(tile);
      return tilePopulation(tile);
    },
    setMonitoringStation(x, y, options = {}) {
      const tile = getTile(x, y);
      if (!tile) throw new Error(`地塊不存在：${x},${y}`);
      tile.building = Building.MONITORING_STATION;
      tile.hp = Math.round(clamp(options.hp ?? 100, 1, 100));
      tile.level = 1;
      tile.isStarterBuilding = false;
      if (options.risks) tile.risks = { ...tile.risks, ...options.risks };
      tile.monitoringStationId = null;
      tile.monitoringStartedTurn = null;
      ensureMonitoringStationIdentity(tile);
      render();
      return {
        x,
        y,
        stationId: tile.monitoringStationId,
        startedTurn: tile.monitoringStartedTurn,
      };
    },
    monitoringRecords(x, y) {
      return clone(monitoringRecordsForTile(getTile(x, y)));
    },
    monitoringSummary(x, y) {
      return clone(monitoringSummaryForTile(getTile(x, y)));
    },
    monitoringAnalysisEligible() {
      return hasActiveMonitoringRecords();
    },
    assessDisaster({ type = "地震", damages = [], populationLoss = 0, satisfactionLoss = 0, collapsedCount = 0, mitigationActive = false } = {}) {
      return disasterAdvisorAssessment(
        type,
        damages.map((damage) => ({ damage })),
        populationLoss,
        satisfactionLoss,
        collapsedCount,
        mitigationActive,
      );
    },
    tilePoint(x, y) {
      const tile = getTile(x, y);
      if (!tile) throw new Error(`地塊不存在：${x},${y}`);
      const world = gridToWorld(x, y);
      return {
        x: camera.offsetX + world.x * camera.zoom,
        y: camera.offsetY + world.y * camera.zoom,
      };
    },
    damageTile(x, y, hp) {
      const tile = getTile(x, y);
      if (!tile || tile.building === Building.NONE) throw new Error(`沒有可受損建築：${x},${y}`);
      const nextHp = Math.round(clamp(hp, 0, 100));
      if (nextHp <= 0) {
        if (!hasRuin(tile)) state.ruins.push({ x: tile.x, y: tile.y });
        tile.building = Building.NONE;
        tile.hp = 0;
        tile.isStarterBuilding = false;
      } else {
        tile.hp = nextHp;
      }
      updateTileInfo(tile);
      updateHud();
      render();
      return { building: tile.building, hp: tile.hp };
    },
    async damageTileAnimated(x, y, hp, disasterKey = "earthquake") {
      const tile = getTile(x, y);
      if (!tile || tile.building === Building.NONE) throw new Error(`沒有可受損建築：${x},${y}`);
      const building = tile.building;
      const beforeHp = tile.hp;
      const afterHp = Math.round(clamp(hp, 1, 100));
      tile.hp = afterHp;
      const result = {
        x,
        y,
        building,
        buildingName: buildingMeta[building]?.label ?? "開發區",
        beforeHp,
        afterHp,
        damage: Math.max(0, beforeHp - afterHp),
        collapsed: false,
        mitigated: false,
        populationLossMultiplier: 1,
        satisfactionLossMultiplier: 1,
      };
      updateTileInfo(tile);
      render();
      await playDisasterDamageAnimation([result], disasterKey, TEST_MODE ? 900 : null);
      return { building: tile.building, hp: tile.hp, visualAssetKey: buildingVisualAssetKey(tile) };
    },
    async forceDisaster(key, x, y, scaleKey = "medium", variantKey = null, animationDurationOverride = null) {
      const definition = disasterDefinitions.find((item) => item.key === key);
      const scale = disasterScales.find((item) => item.key === scaleKey);
      const tile = getTile(x, y);
      if (!definition || !scale) throw new Error(`未知災害或規模：${key}/${scaleKey}`);
      if (!tile || tile.building === Building.NONE) throw new Error(`災害中心沒有建築：${x},${y}`);
      if (disasterRiskKey[key]) tile.risks[disasterRiskKey[key]] = 1;
      const result = await triggerDisasterArea(definition.type, key, tile, definition.lesson, scale, null, false, variantKey, animationDurationOverride);
      if (result?.status === "damage") postDisasterDialogue([result]);
      updateHud();
      return clone(result);
    },
    setDisplayedMetrics(patch) {
      applyDisplayedMetricsPatchForTest(patch);
      if (state.turn === MAX_TURN) testPostSettlementMetrics = { ...patch };
      updateHud();
      render();
      return api.snapshot();
    },
    showFailureWarning() {
      return maybeShowFailureThresholdWarning();
    },
    populationActivity(timeMs = null) {
      const sampleTime = motionReduced() ? 0 : Number.isFinite(timeMs) ? timeMs : performance.now();
      return {
        enabled: populationActivityEnabled,
        count: populationActivityCount(),
        moving: populationAnimationFrame !== null && !motionReduced() && !populationAnimationPaused(),
        transition: populationMotionTransition ? clone(populationMotionTransition) : null,
        emergency: populationEmergencyMotion ? clone(populationEmergencyMotion) : null,
        agents: populationActivityAgents(sampleTime)
          .map((agent) => ({
            index: agent.index,
            x: agent.x,
            y: agent.y,
            opacity: agent.opacity,
            activityType: agent.activityType,
            motionState: agent.motionState,
            pauseAt: agent.pauseAt ?? null,
          })),
      };
    },
    riverConnections() {
      return state.grid.flat()
        .filter((tile) => tile.terrain === Terrain.RIVER)
        .map((tile) => {
          const center = gridToWorld(tile.x, tile.y);
          return {
            x: tile.x,
            y: tile.y,
            role: tile.riverRole ?? null,
            assetKey: riverAssetKeyForTile(tile),
            connections: riverTileConnections(tile).map(({ key, dx, dy, edgeX, edgeY }) => ({
              key,
              neighbor: { x: tile.x + dx, y: tile.y + dy },
              edge: { x: center.x + edgeX, y: center.y + edgeY },
            })),
          };
        });
    },
    sampleRiverTopologies(count = 100) {
      return Array.from({ length: Math.max(1, Math.floor(count)) }, (_, index) => {
        const coastSide = index % 2 === 0 ? "left" : "right";
        const coastWidth = index % 4 < 2 ? 1 : 2;
        const source = RULE_MATH.createSeededRandom(`${scenarioSeed}:river:${index}`);
        const path = createRiverPath({ coastSide, coastWidth }, () => source.next());
        return {
          coastSide,
          coastWidth,
          sourceKey: path.sourceKey,
          mouthKey: path.mouthKey,
          cells: [...path.cells],
          connections: [...path.connections].map(([key, directions]) => ({
            key,
            directions: [...directions],
          })),
        };
      });
    },
    coastTiles() {
      return state.grid.flat()
        .filter((tile) => tile.terrain === Terrain.COAST || tile.coastRole === "estuary")
        .map((tile) => ({
          x: tile.x,
          y: tile.y,
          terrain: tile.terrain,
          role: tile.coastRole ?? "legacy",
          variant: tile.coastVariant ?? null,
          assetKey: terrainAssetKeyForTile(tile),
          building: tile.building,
        }));
    },
    normalizeLegacyCoastTile(x, y, building = Building.RESIDENTIAL) {
      const tile = getTile(x, y);
      if (!tile || tile.terrain !== Terrain.COAST) throw new Error(`不是海岸地塊：${x},${y}`);
      tile.building = building;
      tile.hp = 100;
      tile.isStarterBuilding = false;
      tile.coastRole = null;
      tile.coastVariant = null;
      ensureCoastTileMetadata({ legacyGrid: true });
      render();
      return {
        x: tile.x,
        y: tile.y,
        role: tile.coastRole,
        building: tile.building,
        assetKey: terrainAssetKeyForTile(tile),
      };
    },
    sampleCoastTopologies(count = 100) {
      return Array.from({ length: Math.max(1, Math.floor(count)) }, (_, index) => {
        const coastSide = index % 2 === 0 ? "left" : "right";
        const coastWidth = index % 4 < 2 ? 1 : 2;
        const shoreX = coastSide === "left" ? coastWidth - 1 : GRID_W - coastWidth;
        const seaX = coastSide === "left" ? 0 : GRID_W - 1;
        const mouthY = 1 + (index * 5) % (GRID_H - 2);
        const tiles = [];
        for (let y = 0; y < GRID_H; y += 1) {
          tiles.push({ x: shoreX, y, role: y === mouthY ? "estuary" : "shore" });
          if (coastWidth === 2) tiles.push({ x: seaX, y, role: "sea" });
        }
        return { coastSide, coastWidth, shoreX, seaX: coastWidth === 2 ? seaX : null, mouthY, tiles };
      });
    },
    setPopulationActivityEnabled(enabled) {
      setPopulationActivityEnabled(enabled);
      return api.populationActivity();
    },
    setEnvironmentalCrisisSeasons(seasons) {
      state.environmentalCrisisSeasons = Math.max(0, Math.round(Number(seasons) || 0));
      return state.environmentalCrisisSeasons;
    },
    setTurn(turn) {
      state.turn = Math.max(1, Math.round(turn));
      ensureMajorPressureActive();
      setupBuildButtons();
      setupSurveyButtons();
      updateHud();
      return state.turn;
    },
    setMajorDisasterPressure(value) {
      state.majorDisasterPressure = clamp(Math.round(Number(value) || 0), 0, 100);
      updateMajorPressureUi();
      return state.majorDisasterPressure;
    },
    setTileLevel(x, y, level, building = null) {
      const tile = getTile(x, y);
      if (!tile) throw new Error(`地塊不存在：${x},${y}`);
      if (building) tile.building = building;
      if (tile.building === Building.NONE) throw new Error(`地塊沒有建築：${x},${y}`);
      tile.level = RULE_MATH.buildingLevel(level);
      tile.hp = 100;
      render();
      return { building: tile.building, level: tile.level, visualAssetKey: buildingVisualAssetKey(tile) };
    },
    seasonMissions() {
      return clone(state.seasonMissions);
    },
    setDisasterRecoveryBacklog(candidates = []) {
      state.disasterRecoveryBacklog = normalizeDisasterRecoveryBacklog(candidates);
      return clone(state.disasterRecoveryBacklog);
    },
    generateSeasonMissions() {
      generateSeasonMissions({ notify: false });
      updateHud();
      return clone(state.seasonMissions);
    },
    setSeasonMissionAction(action, candidateSites = []) {
      if (!Object.hasOwn(RULES.seasonMissions.actionTargets, action) && action !== "repair") throw new Error(`未知任務行動：${action}`);
      state.seasonMissions = normalizeSeasonMissionsState({
        turn: state.turn,
        status: "active",
        items: [{
          id: `${state.turn}-action-${action}`,
          kind: "action",
          action,
          baseline: 0,
          target: RULES.seasonMissions.actionTargets[action],
          progress: 0,
          candidateSites,
        }],
      });
      renderSeasonMissionPanel();
      return clone(state.seasonMissions);
    },
    disableRandomDisasters(disabled = true) {
      testRandomDisastersDisabled = Boolean(disabled);
      return testRandomDisastersDisabled;
    },
    setDisasterQuietSeasons(seasons) {
      state.disasterQuietSeasons = clamp(
        Math.round(Number(seasons) || 0),
        0,
        RULES.disaster.quietSeasonGuaranteeAfter,
      );
      updateSeasonRiskStatus();
      updateSeasonFlowUi();
      saveGame();
      return state.disasterQuietSeasons;
    },
    setSlopeInstability(value) {
      state.slopeInstability = clamp(Math.round(Number(value) || 0), 0, 100);
      updateHud();
      return state.slopeInstability;
    },
    effectiveLandslideRisk(x, y) {
      const tile = getTile(x, y);
      if (!tile) throw new Error(`地塊不存在：${x},${y}`);
      return effectiveLandslideRiskForTile(tile);
    },
    lockRandomSeasonDisaster() {
      testRandomDisastersDisabled = false;
      const result = lockSeasonDisaster();
      state.seasonFlow.lockedDisasters = [result];
      state.seasonFlow.responseIndex = 0;
      updateSeasonRiskStatus();
      updateSeasonFlowUi();
      return clone(result);
    },
    setSeasonPhase(phase) {
      if (!RULES.responses.phases.includes(phase)) throw new Error(`未知階段：${phase}`);
      state.seasonFlow.phase = phase;
      updateSeasonFlowUi();
      return clone(state.seasonFlow);
    },
    setEventResponse(name, choice = "free") {
      const event = seasonEvents.find((candidate) => candidate.name === name);
      if (!event || !RULES.responses.event[name]) throw new Error(`未知互動事件：${name}`);
      state.currentEvent = event;
      state.seasonFlow = createSeasonFlowState("event");
      applyEventResponse(choice);
      return clone(state.seasonFlow);
    },
    lockDisaster(key, x, y, scaleKey = "medium", fromPending = false, variantKey = null) {
      const definition = disasterDefinitions.find((item) => item.key === key);
      const scale = disasterScales.find((item) => item.key === scaleKey);
      const tile = getTile(x, y);
      if (!definition || !scale || !tile) throw new Error(`無法鎖定災害：${key}/${scaleKey}/${x},${y}`);
      if (disasterRiskKey[key]) tile.risks[disasterRiskKey[key]] = 1;
      state.seasonFlow.lockedDisasters = [lockedDisasterData(definition.type, key, tile, definition.lesson, scale, fromPending, 1, false, variantKey)];
      state.seasonFlow.responseIndex = 0;
      state.seasonFlow.presentationStage = null;
      state.seasonFlow.responseConfirmed = [false];
      state.seasonFlow.occurrencePlayed = [false];
      state.seasonFlow.damageApplied = [false];
      state.seasonFlow.phase = "response";
      updateSeasonFlowUi();
      return clone(state.seasonFlow.lockedDisasters[0]);
    },
    lockDisasterChain(primary, secondary, present = true) {
      const buildLocked = (input, chainRole) => {
        const definition = disasterDefinitions.find((item) => item.key === input.key);
        const scale = disasterScales.find((item) => item.key === input.scaleKey);
        const tile = getTile(input.x, input.y);
        if (!definition || !scale || !tile || tile.building === Building.NONE) {
          throw new Error(`無法鎖定連鎖災害：${input.key}/${input.scaleKey}/${input.x},${input.y}`);
        }
        if (disasterRiskKey[input.key]) tile.risks[disasterRiskKey[input.key]] = 1;
        const locked = lockedDisasterData(definition.type, input.key, tile, definition.lesson, scale, false, 1, false, input.variantKey ?? null);
        locked.chainId = `test-chain-${state.turn}`;
        locked.chainRole = chainRole;
        return locked;
      };
      state.seasonFlow.lockedDisasters = [buildLocked(primary, "primary"), buildLocked(secondary, "secondary")];
      state.seasonFlow.lockedDisasters[1].triggeredBy = primary.key;
      state.seasonFlow.disasterResponses = [];
      state.seasonFlow.disasterPayments = [];
      state.seasonFlow.responseConfirmed = [false, false];
      state.seasonFlow.responseIndex = 0;
      state.seasonFlow.presentationStage = null;
      state.seasonFlow.occurrencePlayed = [false, false];
      state.seasonFlow.damageApplied = [false, false];
      state.seasonFlow.phase = "response";
      updateSeasonFlowUi();
      if (present) void beginDisasterPresentation();
      return clone(state.seasonFlow.lockedDisasters);
    },
    monitoringCanWarn(key) {
      return false;
    },
    monitoringCanDelay(key) {
      return false;
    },
    prepareMitigationFixture(key = "flood") {
      const target = getTile(4, 4);
      const facilityTile = getTile(3, 4);
      if (!target || !facilityTile || !disasterRiskKey[key]) throw new Error(`無法建立減傷測試：${key}`);
      Object.assign(target, {
        terrain: Terrain.PLAIN,
        building: Building.RESIDENTIAL,
        hp: 100,
        surveyed: true,
        risks: { landslide: 0.7, flood: 0.7, fault: 0.7, liquefaction: 0.7, stormSurge: 0.7 },
      });
      Object.assign(facilityTile, { terrain: Terrain.PLAIN, building: Building.NONE, hp: 0, surveyed: true });
      updateHud();
      render();
      return { target: { x: target.x, y: target.y }, facility: { x: facilityTile.x, y: facilityTile.y } };
    },
    setMitigationFixtureFacility(building = null) {
      const tile = getTile(3, 4);
      if (!tile) throw new Error("減傷測試設施地塊不存在");
      tile.building = building && buildingMeta[building] ? building : Building.NONE;
      tile.hp = tile.building === Building.NONE ? 0 : 100;
      render();
      return tile.building;
    },
    mitigationSnapshot(key = "flood") {
      const tile = getTile(4, 4);
      if (!tile || !disasterRiskKey[key]) throw new Error(`無法讀取減傷測試：${key}`);
      return {
        chance: disasterChance(key, tile),
        damageMultiplier: getDisasterDamageMultiplier(key, tile),
        risks: clone(tile.risks),
      };
    },
    disasterImpactPreview(key, x, y, scaleKey = "medium", variantKey = null) {
      const scale = disasterScales.find((item) => item.key === scaleKey);
      const tile = getTile(x, y);
      if (!scale || !tile) throw new Error(`無法預覽災害範圍：${key}/${scaleKey}/${x},${y}`);
      return disasterImpactTiles(key, tile, scale, false, variantKey).map((item) => ({ x: item.x, y: item.y }));
    },
    disasterResponsePreview(choice = "free") {
      const locked = currentLockedDisaster();
      if (!locked) throw new Error("尚未鎖定災害");
      return clone(projectDisasterResponseOutcome(locked, choice));
    },
    showDisasterResponseCard() {
      showDisasterResponseCard();
      return clone(state.seasonFlow);
    },
    showDisasterAlert() {
      disasterAlertDialogue(currentLockedDisaster());
    },
    async presentLockedDisaster() {
      await beginDisasterPresentation();
      return clone(state.seasonFlow);
    },
    previewDisasterVisual(key, x, y, scaleKey = "medium", progress = 0.45) {
      const tile = getTile(x, y);
      if (!tile || !["rain", ...Object.keys(disasterRiskKey)].includes(key)) {
        throw new Error(`無法預覽災害視覺：${key}/${x},${y}`);
      }
      cancelDisasterOccurrenceAnimation();
      const locked = {
        key,
        x,
        y,
        scaleKey,
        variantKey: null,
        forcedByQuietSeasons: false,
        status: "locked",
      };
      const items = disasterOccurrenceImpactTiles(locked);
      disasterOccurrenceAnimation = {
        disasterKey: key,
        items: items.map((item) => ({ x: item.x, y: item.y })),
        progress: clamp(Number(progress) || 0, 0, 1),
        reducedMotion: false,
        frame: null,
        resolve: null,
        startTime: null,
      };
      render();
      return clone({ key, items: disasterOccurrenceAnimation.items });
    },
    clearDisasterVisualPreview() {
      cancelDisasterOccurrenceAnimation();
      render();
    },
    setDisasterResponse(choice = "free") {
      if (!currentLockedDisaster()) throw new Error("尚未鎖定災害");
      commitDisasterResponse(choice);
      return clone(state.seasonFlow);
    },
    async resolveLockedDisaster() {
      const result = await resolveLockedDisasters();
      updateHud();
      render();
      return clone(result);
    },
    previewEventCard(name) {
      const event = seasonEvents.find((candidate) => candidate.name === name);
      if (!event) throw new Error(`未知事件：${name}`);
      state.currentEvent = event;
      state.eventMetricDelta = resolveMetricDelta(event.metricDelta);
      updateEventStatus();
      showEventCard(event);
      return {
        name: event.name,
        affectedBuildings: eventAffectedBuildingRows(event).map((row) => row.building),
      };
    },
    activateSeasonEvent(name) {
      const event = seasonEvents.find((candidate) => candidate.name === name);
      if (!event) throw new Error(`未知事件：${name}`);
      if (event.condition && !event.condition()) throw new Error(`事件條件尚未成立：${name}`);
      resetEventModifiers();
      state.currentEvent = event;
      state.seasonFlow = createSeasonFlowState("event");
      const eventMetricsBefore = metricSnapshot();
      applyEventModifiers(event.modifiers);
      state.eventMetricDelta = resolveMetricDelta(event.metricDelta);
      if (typeof event.immediate === "function") event.immediate();
      applyMetricDelta(state.eventMetricDelta);
      state.seasonFlow.eventAppliedResult = policyEventAppliedResult(event, eventMetricsBefore, metricSnapshot());
      setupBuildButtons();
      updateEventStatus();
      updateHud();
      updateSeasonFlowUi();
      showEventCard(event);
      return clone(state.seasonFlow);
    },
    eventEligibility(name) {
      const event = seasonEvents.find((candidate) => candidate.name === name);
      if (!event) throw new Error(`未知事件：${name}`);
      return !event.condition || event.condition();
    },
    eventModifiers() {
      return clone(state.eventModifiers);
    },
    eventResponsePreview(name, choice = "free") {
      const event = seasonEvents.find((candidate) => candidate.name === name);
      if (!event || !interactiveEventRule(event)) throw new Error(`未知互動事件：${name}`);
      return clone(eventResponsePreview(event, choice));
    },
    explorationHistory() {
      return clone({
        history: state.explorationHistory,
        filters: {
          year: explorationHistoryFilterYear,
          season: explorationHistoryFilterSeason,
          type: explorationHistoryFilterType,
        },
        filtered: filteredExplorationHistoryEntries(),
        chart: explorationHistoryChartPoints(),
        chartView: explorationMetricChartTestState(),
      });
    },
    researchData() {
      return clone({
        enabled: researchSessionReady(),
        timerActive: researchActiveStartedAt !== null,
        session: state.researchSession,
        summary: researchSessionReady() ? currentResearchSummary() : null,
        rows: researchCsvRows(),
        csv: researchSessionReady() ? RESEARCH.csvText(RESEARCH_CSV_HEADERS, researchCsvRows()) : "",
        exportDisabled: ui.researchExport.disabled,
      });
    },
    disasterLearning() {
      return clone({
        state: state.disasterLearning,
        active: activeDisasterLearningCycle(),
        csvRows: researchLearningCsvRows(),
      });
    },
    openDisasterLearning(eventId) {
      return openDisasterLearning(eventId);
    },
    finalizeDisasterLearning() {
      finalizeUnobservedDisasterLearning();
      renderContextDialogue();
      return clone(state.disasterLearning);
    },
    advanceResearchTime(seconds = 1) {
      if (!researchSessionReady()) throw new Error("研究紀錄尚未啟用");
      flushResearchActiveTime();
      state.researchSession.effectiveMs += Math.max(0, Number(seconds) || 0) * 1000;
      if (!state.researchSession.ended && !gameEnded && !document.hidden) researchActiveStartedAt = performance.now();
      renderResearchDataPanel();
      return clone(state.researchSession);
    },
    recordResearchSettlement(turn = state.turn) {
      state.turn = clamp(Math.round(Number(turn) || 1), 1, MAX_TURN);
      return clone(recordResearchSettlementSnapshot());
    },
    setResearchDevelopmentFixture(developments = []) {
      state.grid.flat().forEach((tile) => {
        tile.building = Building.NONE;
        tile.level = 1;
        tile.hp = 0;
        tile.researchPlayerBuilt = false;
      });
      developments.forEach((item, index) => {
        const tile = getTile(item.x ?? 1 + index * 2, item.y ?? 1);
        if (!tile) return;
        [tile, ...neighbors(tile)].forEach((nearby) => {
          nearby.terrain = Terrain.PLAIN;
          nearby.risks.landslide = 0;
        });
        tile.building = item.building ?? Building.RESIDENTIAL;
        tile.level = 1;
        tile.hp = item.hp ?? 100;
        tile.surveyed = Boolean(item.surveyed);
        tile.researchPlayerBuilt = item.playerBuilt !== false;
        tile.risks = { ...tile.risks, ...(item.risks ?? {}) };
        (item.facilities ?? []).forEach((building, facilityIndex) => {
          const offsets = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
          const [dx, dy] = offsets[facilityIndex] ?? [1, 0];
          const facility = getTile(tile.x + dx, tile.y + dy);
          if (!facility) return;
          facility.building = building;
          facility.level = 1;
          facility.hp = 100;
          facility.researchPlayerBuilt = false;
        });
      });
      renderResearchDataPanel();
      return clone(currentResearchSummary());
    },
    advanceResearchTime(milliseconds) {
      if (!researchSessionReady()) return 0;
      state.researchSession.effectiveMs += Math.max(0, Number(milliseconds) || 0);
      renderResearchDataPanel();
      return Math.floor(state.researchSession.effectiveMs / 1000);
    },
    recordResearchSettlement() {
      return clone(recordResearchSettlementSnapshot());
    },
    setExplorationHistoryFixture(entries) {
      state.explorationHistory = normalizeExplorationHistory({
        initialized: true,
        nextSequence: (Array.isArray(entries) ? entries.length : 0) + 1,
        entries: Array.isArray(entries) ? entries : [],
      });
      renderExplorationHistory();
      return clone(explorationHistoryChartPoints());
    },
    setContextDialogueFixture(lines = null) {
      const fixture = Array.isArray(lines) && lines.length ? lines : [{
        role: "citizen",
        mood: "worried",
        title: "長篇災情回報",
        text: "市區多處道路受到影響，部分居民正在等待交通恢復；工務人員已進入現場確認建築安全。請市府持續公告修復進度，並協助居民取得最新通行資訊。",
        action: { type: "works", label: "開啟工務局" },
      }];
      setContextDialogueQueue("test-context-dialogue", fixture, { force: true });
      return clone(contextDialogueQueue);
    },
    restartWithScenario(value) {
      startNewGame(true, value, true, "TEST01");
      return api.snapshot();
    },
    setGlobalBuildCostDelta(delta) {
      state.eventModifiers.costDelta = Number(delta) || 0;
      setupBuildButtons();
      return state.eventModifiers.costDelta;
    },
    checkEnding() {
      checkEnding();
      return { gameEnded };
    },
  };
  Object.defineProperty(window, "ReadLandTestApi", {
    configurable: true,
    value: Object.freeze(api),
  });
}

function finishMapDrag(event) {
  if (mapDrag.pointerId !== event.pointerId) return;
  const shouldGlide = event.type !== "pointercancel" && mapDrag.distance > 5;
  const releaseVelocityX = recentVelocity(mapDrag.history, "x");
  const releaseVelocityY = recentVelocity(mapDrag.history, "y");
  if (mapDrag.distance > 5) {
    suppressMapClick = true;
    window.setTimeout(() => {
      suppressMapClick = false;
    }, 400);
  }
  if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  mapDrag.pointerId = null;
  mapDrag.distance = 0;
  mapDrag.history = [];
  canvas.classList.remove("dragging");
  startMapInertia(shouldGlide ? releaseVelocityX : 0, shouldGlide ? releaseVelocityY : 0);
}

canvas.addEventListener("pointerdown", (event) => {
  lastMapPointerType = event.pointerType || "mouse";
  if (!isMapPannable() || (event.pointerType === "mouse" && event.button !== 0)) return;
  stopMapMotion();
  mapDrag.pointerId = event.pointerId;
  mapDrag.lastX = event.clientX;
  mapDrag.lastY = event.clientY;
  mapDrag.lastTime = event.timeStamp || performance.now();
  mapDrag.distance = 0;
  mapDrag.velocityX = 0;
  mapDrag.velocityY = 0;
  mapDrag.history = [{ x: event.clientX, y: event.clientY, time: mapDrag.lastTime }];
  hoverTile = null;
  hideMapTooltip();
  renderMaintenancePanel();
  canvas.setPointerCapture?.(event.pointerId);
  canvas.classList.add("dragging");
});

canvas.addEventListener("pointermove", (event) => {
  if (mapDrag.pointerId !== event.pointerId) return;
  const deltaX = event.clientX - mapDrag.lastX;
  const deltaY = event.clientY - mapDrag.lastY;
  const currentTime = event.timeStamp || performance.now();
  const deltaTime = Math.max(1, currentTime - mapDrag.lastTime);
  mapDrag.lastX = event.clientX;
  mapDrag.lastY = event.clientY;
  mapDrag.lastTime = currentTime;
  mapDrag.velocityX = mapDrag.velocityX * 0.68 + (deltaX / deltaTime) * 0.32;
  mapDrag.velocityY = mapDrag.velocityY * 0.68 + (deltaY / deltaTime) * 0.32;
  mapDrag.history.push({ x: event.clientX, y: event.clientY, time: currentTime });
  mapDrag.history = mapDrag.history.filter((sample) => currentTime - sample.time <= 110).slice(-8);
  const wasStationary = mapDrag.distance <= 3;
  mapDrag.distance += Math.hypot(deltaX, deltaY);
  if (mapDrag.distance > 3) {
    if (wasStationary) clearTouchBuildPreview();
    panMap(deltaX, deltaY);
  }
});

canvas.addEventListener("pointerup", finishMapDrag);
canvas.addEventListener("pointercancel", finishMapDrag);

canvas.addEventListener("mousemove", (event) => {
  if (mapDrag.pointerId !== null) return;
  const rect = canvas.getBoundingClientRect();
  const nextHoverTile = screenToGrid(event.clientX - rect.left, event.clientY - rect.top);
  if (nextHoverTile?.x === hoverTile?.x && nextHoverTile?.y === hoverTile?.y
    && (nextHoverTile ? ui.mapTooltip.classList.contains("show") : true)) return;
  hoverTile = nextHoverTile;
  updateMapTooltip(hoverTile ? getTile(hoverTile.x, hoverTile.y) : null);
  renderMaintenancePanel();
  render();
});

canvas.addEventListener("mouseleave", () => {
  if (mapDrag.pointerId !== null) return;
  hoverTile = null;
  hideMapTooltip();
  renderMaintenancePanel();
  render();
});

canvas.addEventListener("click", (event) => {
  if (suppressMapClick) {
    suppressMapClick = false;
    return;
  }
  if (gameEnded) return;
  const rect = canvas.getBoundingClientRect();
  const pos = screenToGrid(event.clientX - rect.left, event.clientY - rect.top);
  if (!pos) return;
  const tile = getTile(pos.x, pos.y);
  if (selectedSurvey) {
    clearTouchBuildPreview();
    surveyFromTile(tile);
    return;
  }
  if (repairMode) {
    clearTouchBuildPreview();
    repairTile(tile);
    return;
  }
  if (demolishMode) {
    clearTouchBuildPreview();
    demolishTile(tile);
    return;
  }
  if (cleanupMode) {
    clearTouchBuildPreview();
    cleanupRuinTile(tile);
    return;
  }
  if (upgradeMode) {
    clearTouchBuildPreview();
    upgradeTile(tile);
    return;
  }
  if (!selectedBuild) {
    clearTouchBuildPreview();
    selectedTile = tile;
    updateTileInfo(tile);
    if (tile.surveyed) setGeologyInfoDrawerOpen(true);
    if (lastMapPointerType === "touch") updateMapTooltip(tile, event);
    render();
    return;
  }
  if (lastMapPointerType === "touch") {
    if (touchBuildMatches(tile)) {
      clearTouchBuildPreview();
      buildOnTile(tile);
    } else {
      previewTouchBuild(tile, event);
    }
    return;
  }
  clearTouchBuildPreview();
  buildOnTile(tile);
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const direction = event.deltaY > 0 ? -1 : 1;
  setZoom(camera.zoom + direction * 0.05, false);
}, { passive: false });

canvas.addEventListener("keydown", (event) => {
  if (!isMapPannable()) return;
  const movement = {
    ArrowLeft: [-40, 0],
    ArrowRight: [40, 0],
    ArrowUp: [0, -40],
    ArrowDown: [0, 40],
  }[event.key];
  if (!movement) return;
  event.preventDefault();
  panMap(movement[0], movement[1]);
});

ui.zoomOut.addEventListener("click", () => {
  setZoom(camera.zoom - 0.05, false);
});

ui.zoomIn.addEventListener("click", () => {
  setZoom(camera.zoom + 0.05, false);
});

ui.zoomReset.addEventListener("click", resetZoom);

ui.desktopLeftSidebarToggle.addEventListener("click", () => {
  setDesktopSidebar("left", !desktopLeftCollapsed);
});

ui.desktopRightSidebarToggle.addEventListener("click", () => {
  setDesktopSidebar("right", !desktopRightCollapsed);
});

ui.desktopSidebarRailButtons.forEach((button) => {
  button.addEventListener("click", () => openDesktopWorkspacePanel(button.dataset.desktopPanel));
});

ui.zoomRange.addEventListener("input", (event) => {
  setZoom(Number(event.target.value) / 100, false);
});

ui.hazardLayerToggle.addEventListener("click", () => {
  setHazardLayerMenuOpen(ui.hazardLayerMenu.hidden, false);
});

ui.hazardLayerToggle.addEventListener("keydown", (event) => {
  if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  setHazardLayerMenuOpen(true, true);
});

ui.hazardLayerMenu.addEventListener("click", (event) => {
  const option = event.target.closest("[data-hazard-layer]");
  if (!option) return;
  setHazardMode(option.dataset.hazardLayer);
  if (option.dataset.hazardLayer !== "none") renderGuidanceUi(true);
  setMapSettingsMenuOpen(false, { focus: true });
});

ui.hazardLayerMenu.addEventListener("keydown", (event) => {
  const currentIndex = ui.hazardLayerOptions.indexOf(document.activeElement);
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    setHazardLayerMenuOpen(false);
    ui.hazardLayerToggle.focus();
    return;
  }
  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  let nextIndex = currentIndex < 0 ? 0 : currentIndex;
  if (event.key === "ArrowUp") nextIndex = (nextIndex - 1 + ui.hazardLayerOptions.length) % ui.hazardLayerOptions.length;
  if (event.key === "ArrowDown") nextIndex = (nextIndex + 1) % ui.hazardLayerOptions.length;
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = ui.hazardLayerOptions.length - 1;
  ui.hazardLayerOptions[nextIndex].focus();
});

ui.disasterYearFilter.addEventListener("change", (event) => {
  disasterHistoryFilterYear = event.target.value;
  saveUiPreferences();
  renderDisasterHistory();
});

ui.disasterTypeFilter.addEventListener("change", (event) => {
  disasterHistoryFilterType = event.target.value;
  saveUiPreferences();
  renderDisasterHistory();
});

ui.guidanceAction.addEventListener("click", () => performGuidanceAction());
ui.guidanceCollapse.addEventListener("click", () => {
  guidanceCollapsed = !guidanceCollapsed;
  saveUiPreferences();
  renderGuidanceUi(true);
});
ui.cancelMapTool.addEventListener("click", cancelActiveTool);

ui.seasonMissionPanel.addEventListener("click", (event) => {
  const row = event.target.closest("[data-season-mission-action]");
  if (!row) return;
  const mission = state.seasonMissions.items.find((item) => item.id === row.dataset.seasonMissionId);
  if (mission) runSeasonMissionAction(mission);
});

ui.nextTurn.addEventListener("click", handleSeasonAction);
ui.restartGame.addEventListener("click", () => {
  setMapSettingsMenuOpen(false);
  const previousCode = state.researchSession?.studentCode ?? "";
  if (TEST_MODE && !TEST_RESEARCH_PROMPT) startNewGame(true, null, true, previousCode || "TEST01");
  else showResearchStartDialog({ prefill: previousCode, purpose: "restart" });
});
ui.continueGame.addEventListener("click", () => {
  setMapSettingsMenuOpen(false);
  loadSavedGame();
});
ui.researchStartForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (researchStartPurpose === "startup" && !researchStartupReady) return;
  const studentCode = RESEARCH.normalizeStudentCode(ui.researchStudentCodeInput.value);
  if (!RESEARCH.validStudentCode(studentCode)) {
    ui.researchStudentCodeError.hidden = false;
    ui.researchStudentCodeInput.setAttribute("aria-invalid", "true");
    ui.researchStudentCodeInput.focus();
    return;
  }
  ui.researchStudentCodeError.hidden = true;
  ui.researchStudentCodeInput.removeAttribute("aria-invalid");
  const savedGame = researchStartPurpose === "startup" ? readSaveData() : null;
  const savedCode = RESEARCH.normalizeStudentCode(savedGame?.state?.researchSession?.studentCode);
  if (savedGame && (!savedCode || savedCode === studentCode)) {
    pendingResearchReplacementCode = "";
    ui.researchStartDialog.close();
    loadSavedGame();
    return;
  }
  if (savedGame && pendingResearchReplacementCode !== studentCode) {
    pendingResearchReplacementCode = studentCode;
    ui.researchStudentCodeError.textContent = `本機存檔屬於代碼 ${savedCode}。再次按下按鈕，將以 ${studentCode} 建立新局並取代該存檔。`;
    ui.researchStudentCodeError.hidden = false;
    ui.researchStartConfirm.textContent = "建立新局並取代存檔";
    ui.researchStartConfirm.focus();
    return;
  }
  pendingResearchReplacementCode = "";
  ui.researchStartDialog.close();
  startNewGame(true, null, true, studentCode);
});
ui.researchStudentCodeInput.addEventListener("input", () => {
  const normalized = RESEARCH.normalizeStudentCode(ui.researchStudentCodeInput.value);
  if (ui.researchStudentCodeInput.value !== normalized) ui.researchStudentCodeInput.value = normalized;
  pendingResearchReplacementCode = "";
  ui.researchStudentCodeError.hidden = true;
  ui.researchStudentCodeError.textContent = "請輸入有效的學生代碼。";
  ui.researchStartConfirm.textContent = researchStartPurpose === "startup" ? "確認代碼" : "開始新局";
  ui.researchStudentCodeInput.removeAttribute("aria-invalid");
});
ui.researchStartDialog.addEventListener("cancel", (event) => event.preventDefault());
ui.researchExport.addEventListener("click", downloadResearchCsv);
ui.dialogExportResearch.addEventListener("click", downloadResearchCsv);
ui.eventResponseChoices.addEventListener("click", (event) => {
  const option = event.target.closest("[data-response-choice]");
  if (!option) return;
  responseChoiceDraft = option.dataset.responseChoice;
  [...ui.eventResponseChoices.children].forEach((button) => {
    const selected = button.dataset.responseChoice === responseChoiceDraft;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-checked", `${selected}`);
  });
  ui.eventConfirm.disabled = false;
  ui.eventConfirm.textContent = responseCardMode === "event" ? "確認事件應對" : "確認應變";
});
ui.eventConfirm.addEventListener("click", async () => {
  if (responseCardMode === "event" && interactiveEventRule()) {
    if (!responseChoiceDraft) return;
    applyEventResponse(responseChoiceDraft);
    hideEventCard();
    return;
  }
  if (responseCardMode === "event" && state.seasonFlow.phase === "event") {
    recordEventExplorationDecision(state.currentEvent, "確認事件", null, { persist: false });
    state.seasonFlow.phase = "planning";
    generateSeasonMissions();
    updateSeasonFlowUi();
    saveGame();
    if (state.currentEvent?.name === "都市更新") prepareUrbanRenewalAction();
  }
  if (responseCardMode === "disaster") {
    if (disasterPresentationBusy) return;
    const locked = currentLockedDisaster();
    if (locked?.status === "locked") {
      if (!responseChoiceDraft) return;
      commitDisasterResponse(responseChoiceDraft);
    } else {
      state.seasonFlow.responseConfirmed[state.seasonFlow.responseIndex] = true;
    }
    state.seasonFlow.presentationStage = "response";
    await advanceDisasterPresentationAfterResponse();
    return;
  }
  hideEventCard();
});
ui.storyContinue.addEventListener("click", handleStoryContinue);
ui.storyOverlay.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    ui.storyContinue.focus();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [...ui.storyCard.querySelectorAll("button:not(:disabled)")];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
ui.expandAllPanels.addEventListener("click", () => setAllInformationPanels(true));
ui.collapseAllPanels.addEventListener("click", () => setAllInformationPanels(false));
[ui.researchDataPanel, ui.explorationHistoryPanel, ui.turnReportPanel, ui.maintenancePanel].forEach((panel) => {
  panel.dataset.targetOpen = panel.open ? "open" : "";
  setupAnimatedDetails(panel);
  panel.addEventListener("toggle", () => {
    saveUiPreferences();
    if (panel === ui.explorationHistoryPanel && panel.open) requestAnimationFrame(renderExplorationMetricChart);
  });
});
[
  [ui.explorationHistoryYearFilter, (value) => { explorationHistoryFilterYear = value; }],
  [ui.explorationHistorySeasonFilter, (value) => { explorationHistoryFilterSeason = value; }],
  [ui.explorationHistoryTypeFilter, (value) => { explorationHistoryFilterType = value; }],
].forEach(([control, assign]) => {
  control.addEventListener("change", (event) => {
    assign(event.target.value);
    saveUiPreferences();
    renderExplorationHistory();
  });
});
ui.explorationHistoryList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-exploration-entry-id]");
  if (!button) return;
  const x = Number(button.dataset.x);
  const y = Number(button.dataset.y);
  const entry = state.explorationHistory.entries.find((item) => item.id === button.dataset.explorationEntryId);
  if (!entry || !Number.isInteger(x) || !Number.isInteger(y)) return;
  if (window.matchMedia("(max-width: 1100px)").matches) setWorkspacePanel(null);
  focusMapTile(x, y);
  startDisasterHistoryHighlight({
    disasterKey: "exploration",
    affectedTiles: entry.locations,
  }, { x, y });
});
ui.explorationMetricLegend.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-exploration-metric]");
  if (!button) return;
  const metric = button.dataset.explorationMetric;
  if (metric !== "all" && !explorationMetricKeys.includes(metric)) return;
  explorationMetricChartFocus = metric === "all" || explorationMetricChartFocus === metric ? "all" : metric;
  renderExplorationMetricChart();
});
ui.turnReportTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTurnReportTab(tab.dataset.reportTab));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let targetIndex = index;
    if (event.key === "ArrowLeft") targetIndex = (index - 1 + ui.turnReportTabs.length) % ui.turnReportTabs.length;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % ui.turnReportTabs.length;
    if (event.key === "Home") targetIndex = 0;
    if (event.key === "End") targetIndex = ui.turnReportTabs.length - 1;
    selectTurnReportTab(ui.turnReportTabs[targetIndex].dataset.reportTab, true);
  });
});
ui.disasterInfoTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectDisasterInfoTab(tab.dataset.disasterInfoTab));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let targetIndex = index;
    if (event.key === "ArrowLeft") targetIndex = (index - 1 + ui.disasterInfoTabs.length) % ui.disasterInfoTabs.length;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % ui.disasterInfoTabs.length;
    if (event.key === "Home") targetIndex = 0;
    if (event.key === "End") targetIndex = ui.disasterInfoTabs.length - 1;
    selectDisasterInfoTab(ui.disasterInfoTabs[targetIndex].dataset.disasterInfoTab, true);
  });
});
ui.dialogCancel.addEventListener("click", () => {
  pendingDemolishTile = null;
  pendingCleanupTile = null;
  pendingUpgradeTile = null;
});
ui.dialogConfirmDemolish.addEventListener("click", confirmDemolishTile);
ui.dialogConfirmCleanup.addEventListener("click", confirmCleanupRuinTile);
ui.dialogConfirmUpgrade.addEventListener("click", confirmUpgradeTile);
ui.disasterReportClose.addEventListener("click", () => hideDisasterReport());
ui.disasterReportDismiss.addEventListener("click", () => hideDisasterReport());
ui.disasterLearningStart.addEventListener("click", () => {
  const eventId = ui.disasterLearningStart.dataset.eventId;
  if (eventId) openDisasterLearning(eventId);
});
ui.disasterLearningResume.addEventListener("click", () => {
  state.disasterLearning.reviewMode = false;
  renderContextDialogue();
  saveGame();
});
ui.disasterLearningMap.addEventListener("click", disasterLearningViewMap);
ui.disasterLearningContinue.addEventListener("click", submitDisasterLearningStep);
ui.disasterLearningText.addEventListener("input", () => {
  const cycle = activeDisasterLearningCycle();
  if (!cycle) return;
  cycle.answers.draftText = {
    ...(cycle.answers.draftText ?? {}),
    [cycle.step]: ui.disasterLearningText.value.slice(0, 120),
  };
  saveGame();
});
ui.disasterLearningLater.addEventListener("click", () => {
  const cycle = activeDisasterLearningCycle();
  if (!cycle) return;
  cycle.status = "deferred";
  recordDisasterLearningEntry(cycle, {
    stage: "流程控制",
    recordType: "稍後處理",
    role: "學生操作",
    prompt: disasterLearningStageData(cycle).prompt,
    status: disasterLearningStatusLabel(cycle.status),
  });
  closeDisasterLearning("deferred");
});
ui.disasterLearningSkip.addEventListener("click", () => {
  const cycle = activeDisasterLearningCycle();
  if (!cycle) return;
  cycle.status = "skipped";
  recordDisasterLearningEntry(cycle, {
    stage: "流程控制",
    recordType: "跳過",
    role: "學生操作",
    prompt: disasterLearningStageData(cycle).prompt,
    status: disasterLearningStatusLabel(cycle.status),
  });
  closeDisasterLearning("skipped");
});
ui.disasterReportReopen.addEventListener("click", reopenDisasterReport);
ui.disasterReportTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectDisasterReportTab(tab.dataset.disasterReportTab));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let targetIndex = index;
    if (event.key === "ArrowLeft") targetIndex = (index - 1 + ui.disasterReportTabs.length) % ui.disasterReportTabs.length;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % ui.disasterReportTabs.length;
    if (event.key === "Home") targetIndex = 0;
    if (event.key === "End") targetIndex = ui.disasterReportTabs.length - 1;
    selectDisasterReportTab(ui.disasterReportTabs[targetIndex].dataset.disasterReportTab, true);
  });
});
ui.dialog.addEventListener("close", () => {
  ui.dialog.classList.remove("materialized", "closing");
  if (!ui.dialogConfirmDemolish.hidden) pendingDemolishTile = null;
  if (!ui.dialogConfirmCleanup.hidden) pendingCleanupTile = null;
  if (!ui.dialogConfirmUpgrade.hidden) pendingUpgradeTile = null;
});
ui.geologyInfoToggle.addEventListener("click", () => {
  setGeologyInfoDrawerOpen(!geologyInfoDrawerOpen, { focus: !geologyInfoDrawerOpen });
});
ui.worksSurveyTab.addEventListener("click", () => setWorksTab("survey"));
ui.worksEngineeringTab.addEventListener("click", () => setWorksTab("engineering"));
ui.buildSortButtons.forEach((button) => {
  button.addEventListener("click", () => setBuildTableSort(button.dataset.buildSort));
});
[ui.worksSurveyTab, ui.worksEngineeringTab].forEach((tab) => {
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "survey" : event.key === "End" ? "engineering"
      : worksTab === "survey" ? "engineering" : "survey";
    setWorksTab(next, { focus: true });
  });
});
ui.geologyInfoClose.addEventListener("click", () => setGeologyInfoDrawerOpen(false, { focus: true }));
ui.contextDialogueToggle.addEventListener("click", () => {
  const collapsed = ui.municipalNoticePanel.classList.toggle("collapsed");
  ui.contextDialogueToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  ui.contextDialogueToggle.setAttribute("aria-label", collapsed ? "展開秘書處通報" : "收合秘書處通報");
  ui.contextDialogueToggle.textContent = collapsed ? "⌄" : "⌃";
  if (!collapsed && ui.explorationHistoryPanel.open) requestAnimationFrame(renderExplorationMetricChart);
});
ui.contextRpgNext.addEventListener("click", advanceContextDialogue);
ui.contextRpgLocations.addEventListener("click", (event) => {
  const button = event.target.closest(".context-rpg-location");
  if (!button) return;
  const x = Number(button.dataset.x);
  const y = Number(button.dataset.y);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return;
  focusMapTile(x, y);
});
ui.contextRpgDialogue.addEventListener("click", (event) => {
  if (event.target.closest("button, a, input, select, textarea, [role='button']")) return;
  advanceContextDialogue();
});
ui.contextRpgSkip.addEventListener("click", () => finishContextDialogue({ openReport: false }));
ui.contextRpgAction.addEventListener("click", () => runContextDialogueAction(contextDialogueQueue[contextDialogueIndex]?.action));
ui.mapSettingsToggle.addEventListener("click", () => {
  setMapSettingsMenuOpen(ui.mapSettingsMenu.hidden);
});
ui.mapSettingsToggle.addEventListener("keydown", (event) => {
  if (!["ArrowDown", "Enter", " "].includes(event.key)) return;
  event.preventDefault();
  setMapSettingsMenuOpen(true, { focus: true });
});
ui.mapSettingsClose.addEventListener("click", () => setMapSettingsMenuOpen(false, { focus: true }));
ui.mapSettingsMenu.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    setMapSettingsMenuOpen(false, { focus: true });
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) || !ui.hazardLayerMenu.hidden) return;
  const items = [...ui.mapSettingsMenu.querySelectorAll(".map-settings-item:not([hidden]):not(:disabled)")];
  const currentIndex = items.indexOf(document.activeElement);
  let nextIndex = currentIndex;
  if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + items.length) % items.length;
  if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = items.length - 1;
  event.preventDefault();
  items[nextIndex]?.focus();
});
ui.mapSettingsResearch.addEventListener("click", openResearchRecordsFromSettings);
ui.saveGameButton.addEventListener("click", () => {
  saveGame(true);
  setMapSettingsMenuOpen(false, { focus: true });
  showActionToast("遊戲進度已儲存");
});
ui.municipalInfoToggle.addEventListener("click", () => {
  setMapSettingsMenuOpen(false);
  setMunicipalInfoDrawerOpen(!municipalInfoDrawerOpen, { focus: !municipalInfoDrawerOpen });
});
ui.municipalInfoClose.addEventListener("click", () => setMunicipalInfoDrawerOpen(false, { focus: true }));
ui.workspacePanelToggles.forEach((button) => {
  button.addEventListener("click", () => setWorkspacePanel(button.dataset.workspaceToggle, { focus: true }));
});
ui.workspacePanels.filter((panel) => ["development", "works"].includes(panel.dataset.workspacePanel)).forEach((panel) => {
  panel.addEventListener("click", (event) => {
    if (!window.matchMedia("(max-width: 1100px)").matches) return;
    if (!event.target.closest(".build-button, .survey-button")) return;
    window.setTimeout(() => setWorkspacePanel(null), 0);
  });
});
ui.workspaceBackdrop.addEventListener("click", () => {
  setMunicipalInfoDrawerOpen(false);
  setWorkspacePanel(null);
});
ui.geologyInfoDrawer.addEventListener("click", (event) => {
  if (!event.target.closest("[data-geology-return-survey]")) return;
  setGeologyInfoDrawerOpen(false, { focus: true });
});
ui.musicMenuToggle.addEventListener("click", () => {
  setMusicPanelOpen(ui.musicPanel.hidden);
});
ui.musicPlaybackToggle.addEventListener("click", () => {
  if (musicDesiredPlaying) pauseBackgroundMusic();
  else playBackgroundMusic();
});
ui.musicVolume.addEventListener("input", (event) => setMusicVolume(event.target.value));
ui.dialogueTypewriterToggle.addEventListener("change", (event) => setDialogueTypewriterEnabled(event.target.checked));
ui.dialogueTypewriterSpeed.addEventListener("change", (event) => setDialogueTypewriterSpeed(event.target.value));
ui.dialogueAutoPlayToggle.addEventListener("change", (event) => setDialogueAutoPlayEnabled(event.target.checked));
ui.dialogueTypingSoundToggle.addEventListener("change", (event) => setDialogueTypingSoundEnabled(event.target.checked));
ui.populationMotionToggle.addEventListener("change", (event) => setPopulationActivityEnabled(event.target.checked));
ui.metricHelpButtons.forEach((button) => {
  button.setAttribute("aria-expanded", "false");
  button.title = "";
  button.addEventListener("mouseenter", () => showMetricHelp(button));
  button.addEventListener("mouseleave", () => {
    if (document.activeElement !== button) hideMetricHelp();
  });
  button.addEventListener("focus", () => showMetricHelp(button));
  button.addEventListener("blur", () => hideMetricHelp({ force: true }));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (activeMetricHelpButton === button && metricHelpPinned) {
      hideMetricHelp({ force: true });
      return;
    }
    showMetricHelp(button, { pinned: true });
  });
});
ui.backgroundMusic.addEventListener("error", handleMusicPlaybackError);
document.addEventListener("visibilitychange", handleMusicVisibilityChange);
document.addEventListener("visibilitychange", handleResearchVisibilityChange);
window.addEventListener("pagehide", persistResearchBeforePageExit);
reducedMotionQuery.addEventListener("change", startPopulationAnimation);

document.addEventListener("pointerdown", (event) => {
  if (ui.musicPanel.hidden || ui.musicPanel.contains(event.target) || ui.musicMenuToggle.contains(event.target)) return;
  setMusicPanelOpen(false);
});
document.addEventListener("pointerdown", (event) => {
  if (!activeMetricHelpButton || activeMetricHelpButton.contains(event.target)) return;
  hideMetricHelp({ force: true });
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (activeMetricHelpButton) {
    const button = activeMetricHelpButton;
    hideMetricHelp({ force: true });
    button.focus({ preventScroll: true });
    return;
  }
  if (!ui.hazardLayerMenu.hidden) {
    setHazardLayerMenuOpen(false);
    ui.hazardLayerToggle.focus();
    return;
  }
  if (!ui.mapSettingsMenu.hidden) {
    setMapSettingsMenuOpen(false, { focus: true });
    return;
  }
  if (municipalInfoDrawerOpen) {
    setMunicipalInfoDrawerOpen(false, { focus: true });
    return;
  }
  if (activeWorkspacePanel) {
    setWorkspacePanel(null);
    return;
  }
  if (geologyInfoDrawerOpen) {
    setGeologyInfoDrawerOpen(false, { focus: true });
  }
  if (!ui.musicPanel.hidden) {
    setMusicPanelOpen(false);
    ui.musicMenuToggle.focus();
  }
  if (disasterReportPanelOpen && !ui.dialog.open) {
    hideDisasterReport();
    canvas.focus({ preventScroll: true });
  }
});
document.addEventListener("pointerdown", (event) => {
  if (!municipalInfoDrawerOpen || ui.municipalInfoDrawer.contains(event.target) || ui.municipalInfoToggle.contains(event.target)) return;
  setMunicipalInfoDrawerOpen(false);
});

document.addEventListener("pointerdown", (event) => {
  if (ui.hazardLayerMenu.hidden || ui.hazardLayerMenu.contains(event.target) || ui.hazardLayerToggle.contains(event.target)) return;
  setHazardLayerMenuOpen(false);
});

document.addEventListener("pointerdown", (event) => {
  if (ui.mapSettingsMenu.hidden || ui.mapSettingsMenu.contains(event.target) || ui.mapSettingsToggle.contains(event.target)) return;
  setMapSettingsMenuOpen(false);
});

document.addEventListener("pointerdown", (event) => {
  const control = event.target.closest("button, .build-button, .survey-button");
  if (!control || control.disabled) return;
  control.classList.add("is-pressed");
});
const clearPressedControls = () => document.querySelectorAll(".is-pressed").forEach((control) => control.classList.remove("is-pressed"));
document.addEventListener("pointerup", clearPressedControls);
document.addEventListener("pointercancel", clearPressedControls);
window.addEventListener("resize", () => {
  if (!window.matchMedia("(max-width: 1100px)").matches && activeWorkspacePanel) setWorkspacePanel(null);
  clampBuildTooltipToViewport();
  clampMetricHelpTooltipToViewport();
  syncDesktopWorkspaceLayout();
  scheduleMapResize();
  if (!ui.municipalNoticePanel.classList.contains("collapsed") && ui.explorationHistoryPanel.open) {
    renderExplorationMetricChart();
  }
});

async function boot() {
  restoreUiPreferences();
  const hasSave = Boolean(readSaveData());
  const shouldPromptForResearchCode = !TEST_MODE || TEST_RESEARCH_PROMPT;
  researchStartupReady = false;
  if (shouldPromptForResearchCode) showResearchStartDialog({ purpose: "startup" });
  await loadImages();
  if (hasSave) startNewGame(false, null, false, null);
  else if (TEST_MODE && !TEST_RESEARCH_PROMPT) startNewGame(true, null, true, "TEST01");
  else startNewGame(false, null, false, null);
  if (hasSave) showStartupBriefingInContext();
  setupMapResizeObserver();
  syncDesktopWorkspaceLayout();
  installTestApi();
  startPopulationAnimation();
  ui.continueGame.hidden = !hasSave;
  researchStartupReady = true;
  if (shouldPromptForResearchCode && ui.researchStartDialog.open) {
    ui.researchStartConfirm.disabled = false;
    ui.researchStartConfirm.textContent = "確認代碼";
  }
}

boot();
