import "../web/game-rules.js";

const RULES = globalThis.ReadLandRules;
const MATH = globalThis.ReadLandMath;

const GRID_SIZE = RULES.grid.width * RULES.grid.height;
const STARTER_EFFECT = 0.5;
const OVERLAP_WEIGHTS = [1, 0.5, 0.25];

export const Building = Object.freeze({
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
});

const Terrain = Object.freeze({
  PLAIN: "plain",
  HILL: "hill",
  MOUNTAIN: "mountain",
  RIVER: "river",
  COAST: "coast",
});

const BUILDING_META = {
  [Building.RESIDENTIAL]: { cost: 4 },
  [Building.COMMERCIAL]: { cost: 6 },
  [Building.INDUSTRIAL]: { cost: 8 },
  [Building.TOURISM]: { cost: 7 },
  [Building.ECO_PARK]: { cost: 3 },
  [Building.SHELTER]: { cost: 8 },
  [Building.RETAINING_WALL]: { cost: 6 },
  [Building.DETENTION_BASIN]: { cost: 7 },
  [Building.MONITORING_STATION]: { cost: 5 },
  [Building.GREEN_PARK]: { cost: 5 },
};

const TURN_EFFECTS = {
  [Building.RESIDENTIAL]: { fiscal: 1, population: 2, safety: 0, environment: -1, satisfaction: 1 },
  [Building.COMMERCIAL]: { fiscal: 3, population: 1, safety: 0, environment: -1, satisfaction: 1 },
  [Building.INDUSTRIAL]: { fiscal: 5, population: 1, safety: -1, environment: -2, satisfaction: 2 },
  [Building.TOURISM]: { fiscal: 2, population: 1, safety: 0, environment: 1, satisfaction: 2 },
  [Building.ECO_PARK]: { fiscal: 0, population: 0, safety: 1, environment: 4, satisfaction: 1 },
};

const FACILITY_EFFECTS = {
  [Building.SHELTER]: { safety: 7, satisfaction: 2, environment: 0 },
  [Building.RETAINING_WALL]: { safety: 5, satisfaction: 0, environment: 0 },
  [Building.DETENTION_BASIN]: { safety: 5, satisfaction: 0, environment: 0 },
  [Building.MONITORING_STATION]: { safety: 3, satisfaction: 1, environment: 0 },
  [Building.GREEN_PARK]: { safety: 0, satisfaction: 3, environment: 7 },
};

const FACILITIES = new Set(Object.keys(FACILITY_EFFECTS));
const DEVELOPED = new Set([
  Building.RESIDENTIAL,
  Building.COMMERCIAL,
  Building.INDUSTRIAL,
  Building.TOURISM,
]);

const SYNERGIES = [
  { source: Building.SHELTER, target: Building.RESIDENTIAL, effects: { population: 0.5, satisfaction: 0.5 } },
  { source: Building.COMMERCIAL, target: Building.RESIDENTIAL, effects: { fiscal: 0.5, satisfaction: 0.5 } },
  { source: Building.GREEN_PARK, target: Building.RESIDENTIAL, effects: { environment: 0.5, satisfaction: 1 } },
  { source: Building.TOURISM, target: Building.COMMERCIAL, effects: { fiscal: 1 } },
  { source: Building.ECO_PARK, target: Building.TOURISM, effects: { fiscal: 1, environment: 0.5, satisfaction: 0.5 } },
  { source: Building.MONITORING_STATION, target: Building.INDUSTRIAL, effects: { safety: 1 } },
  { source: Building.ECO_PARK, target: Building.INDUSTRIAL, effects: { environment: 1 } },
  { source: Building.INDUSTRIAL, target: Building.RESIDENTIAL, effects: { safety: -1, satisfaction: -1 } },
  {
    source: Building.DETENTION_BASIN,
    target: Building.RESIDENTIAL,
    effects: { satisfaction: 3 },
    condition: (target) => target.risks.flood >= 0.5,
  },
];

const RISK_KEY = { earthquake: "fault", landslide: "landslide", rockfall: "landslide", flood: "flood", typhoon: "stormSurge" };
const DISASTER_LABEL = { earthquake: "地震", landslide: "土石流", rockfall: "落石", rain: "豪雨", flood: "洪水", typhoon: "颱風" };
const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
const BASE_DAMAGE = { earthquake: 40, typhoon: 30, flood: 35, landslide: 45, rockfall: 30 };

function disasterRisk(state, tile, key) {
  const localRisk = ["landslide", "rockfall"].includes(key)
    ? MATH.effectiveLandslideRisk(tile.risks.landslide ?? 0, neighbors(state, tile)
      .filter((source) => ["hill", "mountain"].includes(source.terrain))
      .map((source) => ({ terrain: source.terrain, risk: source.risks.landslide ?? 0 })))
    : tile.risks[RISK_KEY[key]] ?? 0;
  return MATH.regionalDisasterRisk(key, tile.terrain, localRisk);
}
const VULNERABILITY = {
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
const TERRAIN_DAMAGE = {
  [Terrain.PLAIN]: { earthquake: 1, typhoon: 1, flood: 1.1, landslide: 0.6, rockfall: 0 },
  [Terrain.HILL]: { earthquake: 1, typhoon: 1, flood: 0.9, landslide: 1.3, rockfall: 1 },
  [Terrain.MOUNTAIN]: { earthquake: 1.1, typhoon: 1.1, flood: 0.8, landslide: 1.6, rockfall: 1.25 },
  [Terrain.RIVER]: { earthquake: 1, typhoon: 1.2, flood: 1.4, landslide: 0.8, rockfall: 0 },
  [Terrain.COAST]: { earthquake: 1, typhoon: 1.4, flood: 1.2, landslide: 0.5, rockfall: 0 },
};
const SCALES = RULES.disaster.scales;

const STRATEGIES = Object.freeze([
  {
    key: "beginner",
    label: "新手混合",
    responseStyle: "conservative",
    reserve: 10,
    surveyEvery: 3,
    plan: [Building.RESIDENTIAL, Building.COMMERCIAL, Building.TOURISM, Building.ECO_PARK, Building.GREEN_PARK, Building.INDUSTRIAL],
  },
  {
    key: "economic",
    label: "經濟優先",
    responseStyle: "free",
    reserve: 4,
    surveyEvery: 4,
    plan: [Building.COMMERCIAL, Building.INDUSTRIAL, Building.COMMERCIAL, Building.RESIDENTIAL, Building.TOURISM, Building.INDUSTRIAL],
  },
  {
    key: "balanced",
    label: "均衡治理",
    responseStyle: "active",
    reserve: 9,
    surveyEvery: 2,
    plan: [Building.RESIDENTIAL, Building.COMMERCIAL, Building.ECO_PARK, Building.TOURISM, Building.GREEN_PARK, Building.SHELTER, Building.DETENTION_BASIN, Building.MONITORING_STATION],
  },
  {
    key: "resilience",
    label: "防災生態",
    responseStyle: "active",
    reserve: 7,
    surveyEvery: 2,
    plan: [Building.GREEN_PARK, Building.TOURISM, Building.ECO_PARK, Building.DETENTION_BASIN, Building.SHELTER, Building.MONITORING_STATION, Building.RESIDENTIAL, Building.RETAINING_WALL],
  },
]);

function clamp(value, minimum = 0, maximum = 1) {
  return Math.max(minimum, Math.min(maximum, value));
}

function createRandom(seed) {
  const source = MATH.createSeededRandom(seed);
  return {
    next: () => source.next(),
    range: (minimum, maximum) => minimum + source.next() * (maximum - minimum),
    int: (minimum, maximum) => Math.floor(minimum + source.next() * (maximum - minimum + 1)),
  };
}

function tileAt(state, x, y) {
  return state.grid[y]?.[x] ?? null;
}

function neighbors(state, tile) {
  return [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ].map(([dx, dy]) => tileAt(state, tile.x + dx, tile.y + dy)).filter(Boolean);
}

function hasNeighbor(state, tile, building) {
  return neighbors(state, tile).some((candidate) => candidate.building === building && candidate.hp > 0);
}

function countNeighbor(state, tile, building) {
  return neighbors(state, tile).filter((candidate) => candidate.building === building && candidate.hp > 0).length;
}

function efficiency(tile, includeStarter = false) {
  if (tile.building === Building.NONE || tile.hp <= 0) return 0;
  return (tile.hp <= 40 ? 0.5 : 1) * (includeStarter && tile.starter ? STARTER_EFFECT : 1);
}

function baseRisk(tile) {
  return Object.values(tile.risks).reduce((sum, value) => sum + value, 0) / 5;
}

function createRiver(random, coastSide, coastWidth) {
  const cells = new Set();
  const targetX = coastSide === "right" ? RULES.grid.width - coastWidth : coastWidth - 1;
  let x = coastSide === "right" ? random.int(1, 3) : random.int(RULES.grid.width - 4, RULES.grid.width - 2);
  let y = random.int(1, RULES.grid.height - 2);
  while (x !== targetX) {
    cells.add(`${x},${y}`);
    x += x < targetX ? 1 : -1;
    if (random.next() < 0.34) y = clamp(y + (random.next() < 0.5 ? -1 : 1), 0, RULES.grid.height - 1);
  }
  cells.add(`${targetX},${y}`);
  return cells;
}

function placementAllowed(tile, building) {
  if (!tile || tile.building !== Building.NONE || tile.terrain === Terrain.RIVER) return false;
  if (tile.terrain === Terrain.MOUNTAIN && ![
    Building.ECO_PARK,
    Building.GREEN_PARK,
    Building.TOURISM,
    Building.RETAINING_WALL,
    Building.MONITORING_STATION,
  ].includes(building)) return false;
  return !(building === Building.INDUSTRIAL && tile.terrain === Terrain.COAST);
}

function generateMap(random, seed) {
  const coastSide = seed % 2 === 0 ? "right" : "left";
  const coastWidth = random.next() < 0.55 ? 1 : 2;
  const river = createRiver(random, coastSide, coastWidth);
  const faultSlope = random.next() < 0.5 ? random.range(0.45, 0.9) : random.range(-0.9, -0.45);
  const faultOffset = random.range(-2, 3);
  const grid = [];
  for (let y = 0; y < RULES.grid.height; y += 1) {
    const row = [];
    for (let x = 0; x < RULES.grid.width; x += 1) {
      const elevation = (Math.sin(x * 0.75 + seed * 0.01) + Math.cos(y * 0.9) + Math.sin((x + y) * 0.35 + seed) + random.range(-0.75, 0.75)) / 4;
      const coast = coastSide === "right" ? x >= RULES.grid.width - coastWidth : x < coastWidth;
      let terrain = Terrain.PLAIN;
      if (river.has(`${x},${y}`)) terrain = Terrain.RIVER;
      else if (coast) terrain = Terrain.COAST;
      else if (elevation > 0.48) terrain = Terrain.MOUNTAIN;
      else if (elevation > 0.12) terrain = Terrain.HILL;
      let riverDistance = 20;
      for (const key of river) {
        const [riverX, riverY] = key.split(",").map(Number);
        riverDistance = Math.min(riverDistance, Math.abs(x - riverX) + Math.abs(y - riverY));
      }
      const faultDistance = Math.abs(y - (faultSlope * x + faultOffset + 5));
      row.push({
        x,
        y,
        terrain,
        building: Building.NONE,
        level: 1,
        hp: 0,
        population: 0,
        starter: false,
        surveyed: false,
        risks: {
          landslide: terrain === Terrain.MOUNTAIN ? random.range(0.65, 0.95) : terrain === Terrain.HILL ? random.range(0.25, 0.55) : random.range(0, 0.12),
          flood: terrain === Terrain.RIVER ? 0.95 : clamp(0.82 - riverDistance * 0.18 + random.range(-0.05, 0.08), 0, 0.85),
          fault: faultDistance <= 1.4 ? clamp(0.95 - faultDistance * 0.22, 0.48, 0.95) : random.range(0, 0.12),
          liquefaction: terrain === Terrain.PLAIN && random.next() < 0.22 ? random.range(0.3, 0.62) : random.range(0, 0.12),
          stormSurge: terrain === Terrain.COAST ? random.range(0.55, 0.92) : Math.abs(x - (coastSide === "right" ? RULES.grid.width - coastWidth : coastWidth - 1)) <= 1 ? random.range(0.25, 0.45) : 0,
        },
      });
    }
    grid.push(row);
  }
  return grid;
}

function placeStarterBuildings(state) {
  const count = state.random.int(3, 5);
  const plan = [Building.RESIDENTIAL, Building.COMMERCIAL, Building.RESIDENTIAL, Building.INDUSTRIAL, Building.TOURISM].slice(0, count);
  const candidates = state.grid.flat().filter((tile) => [Terrain.PLAIN, Terrain.HILL].includes(tile.terrain));
  const anchor = candidates.sort((a, b) => {
    const centerA = Math.abs(a.x - 4) + Math.abs(a.y - 4);
    const centerB = Math.abs(b.x - 4) + Math.abs(b.y - 4);
    return centerA - centerB;
  })[0];
  plan.forEach((building, index) => {
    const tile = candidates
      .filter((candidate) => placementAllowed(candidate, building))
      .sort((a, b) => {
        const distanceA = Math.max(Math.abs(a.x - anchor.x), Math.abs(a.y - anchor.y));
        const distanceB = Math.max(Math.abs(b.x - anchor.x), Math.abs(b.y - anchor.y));
        return distanceA - distanceB || a.y - b.y || a.x - b.x;
      })[0];
    if (!tile) return;
    tile.building = building;
    tile.hp = 100;
    tile.starter = true;
    state.stats.starterBuildings += 1;
  });
}

function newState(seed, strategy) {
  const random = createRandom(seed);
  const state = {
    seed,
    strategy,
    random,
    money: 30,
    population: 50,
    fiscal: 50,
    safety: 0.5,
    environment: 0.6,
    satisfaction: 0.5,
    environmentalCrisisSeasons: 0,
    turn: 1,
    grid: generateMap(random, seed),
    pendingDisaster: null,
    monitoringRecordCount: 0,
    disasterQuietSeasons: 0,
    slopeInstability: 0,
    majorDisasterPressure: 0,
    largeDisasterFormed: false,
    disasterRecoveryBacklog: [],
    seasonMissions: { turn: 0, status: "inactive", items: [] },
    eventCategoryDeck: [],
    recentEventNames: [],
    currentEvent: null,
    eventModifiers: {},
    eventMetricDelta: {},
    responseFallback: null,
    stats: {
      actions: 0,
      builds: 0,
      buildsByType: Object.fromEntries(Object.values(Building).map((building) => [building, 0])),
      surveys: 0,
      repairs: 0,
      cleanups: 0,
      upgrades: 0,
      seasonMissionsOffered: 0,
      seasonMissionsCompleted: 0,
      seasonMissionActionsOffered: 0,
      seasonMissionMetricsOffered: 0,
      seasonRecoveryMissionsOffered: 0,
      seasonRecoveryMissionsCompleted: 0,
      seasonMissionRewardMoney: 0,
      events: 0,
      monitoringAnalysisEvents: 0,
      activeEventResponses: 0,
      activeDisasterResponses: 0,
      fallbackPayments: 0,
      starterBuildings: 0,
      maintenance: 0,
      disasters: 0,
      forcedDisasters: 0,
      warnings: 0,
      chainDisasters: 0,
      collapsed: 0,
      collapseSatisfactionPenalty: 0,
      ruinNeighborhoodSatisfactionPenalty: 0,
      populationPressurePenalty: 0,
      maximumPopulationPressure: 0,
      populationLoss: 0,
      disasterByType: {},
      disasterByScale: { small: 0, medium: 0, large: 0 },
      disasterByVariant: {},
      disasterBySeasonType: Object.fromEntries(SEASON_KEYS.map((season) => [season, {}])),
      seasonsPlayedBySeason: Object.fromEntries(SEASON_KEYS.map((season) => [season, 0])),
      maximumQuietSeasons: 0,
      lowTreasuryGrantTotal: 0,
      moneyMin: 30,
      moneyFirstThreeMin: 30,
      moneyAfterThree: null,
      firstPopulationCapTurn: null,
      turnsPlayed: 0,
      endedAfterLargeDisaster: false,
      disasterBuildingImpact: { fiscal: 0, population: 0, environment: 0, satisfaction: 0 },
    },
  };
  placeStarterBuildings(state);
  setPopulationTotal(state, RULES.population.initialValue);
  return state;
}

function score(value) {
  return Math.round(value * 100);
}

function tilePopulation(tile) {
  return Math.max(0, Math.round(Number(tile?.population) || 0));
}

function syncPopulation(state) {
  state.population = state.grid.flat().reduce((sum, tile) => sum + tilePopulation(tile), 0);
  return state.population;
}

function allocatePopulation(state, amount, candidates = null, weights = null) {
  const direction = Math.sign(amount);
  const requested = Math.max(0, Math.round(Math.abs(amount)));
  const units = direction > 0 ? Math.min(requested, Math.max(0, 100 - syncPopulation(state))) : requested;
  if (!direction || !units) return 0;
  const tiles = candidates ?? state.grid.flat().filter((tile) => direction > 0
    ? DEVELOPED.has(tile.building) && tile.hp > 0
    : tilePopulation(tile) > 0);
  const shares = tiles.map((tile) => Math.max(0, Number(weights?.get(tile) ?? (direction > 0
    ? RULES.population.initialDistributionWeights[tile.building] ?? 1
    : tilePopulation(tile))) || 0));
  const capacities = direction < 0 ? tiles.map(tilePopulation) : [];
  const allocation = MATH.allocatePopulationUnits(units, shares, capacities);
  allocation.forEach((value, index) => {
    tiles[index].population = Math.max(0, tilePopulation(tiles[index]) + direction * value);
  });
  syncPopulation(state);
  return allocation.reduce((sum, value) => sum + value, 0) * direction;
}

function setPopulationTotal(state, value) {
  const current = syncPopulation(state);
  const target = Math.round(clamp(value, 0, 100));
  return allocatePopulation(state, target - current);
}

function relocateCollapsedPopulation(state, results) {
  const collapsed = results.filter((result) => result.collapsed && tilePopulation(tileAt(state, result.x, result.y)) > 0);
  if (!collapsed.length) return { relocated: 0, unplaced: 0 };
  const affectedKeys = new Set(results.map((result) => `${result.x},${result.y}`));
  const standing = state.grid.flat().filter((tile) => DEVELOPED.has(tile.building) && tile.hp > 0);
  const unaffected = standing.filter((tile) => !affectedKeys.has(`${tile.x},${tile.y}`));
  const recipients = unaffected.length ? unaffected : standing;
  const durabilityWeights = MATH.populationRelocationWeights(recipients.map((tile) => tile.hp));
  const weights = new Map(recipients.map((tile, index) => [tile, durabilityWeights[index]]));
  let relocated = 0;
  let unplaced = 0;

  collapsed.forEach((result) => {
    const source = tileAt(state, result.x, result.y);
    const survivors = tilePopulation(source);
    source.population = 0;
    syncPopulation(state);
    const moved = Math.max(0, allocatePopulation(state, survivors, recipients, weights));
    relocated += moved;
    unplaced += Math.max(0, survivors - moved);
  });
  return { relocated, unplaced };
}

function adjustUnitMetric(state, key, amount) {
  state[key] = clamp((score(state[key]) + amount) / 100);
}

function applyPopulationPressurePenalty(state) {
  const totalExcess = state.grid.flat()
    .filter((tile) => DEVELOPED.has(tile.building) && tile.hp > 0)
    .reduce((sum, tile) => {
      const capacity = MATH.tilePopulationCapacity(tile.building, tile.level, tile.hp);
      return sum + MATH.populationPressure(tilePopulation(tile), capacity).excess;
    }, 0);
  const penalty = MATH.populationPressureSatisfactionPenalty(totalExcess);
  if (penalty > 0) adjustUnitMetric(state, "satisfaction", -penalty);
  state.stats.populationPressurePenalty += penalty;
  state.stats.maximumPopulationPressure = Math.max(state.stats.maximumPopulationPressure, totalExcess);
  return { totalExcess, penalty };
}

function applyMetricDelta(state, delta = {}) {
  if (delta.safety) adjustUnitMetric(state, "safety", delta.safety);
  if (delta.environment) adjustUnitMetric(state, "environment", delta.environment);
  if (delta.satisfaction) adjustUnitMetric(state, "satisfaction", delta.satisfaction);
}

function recordSeasonMissionAction(state, action, tile = null, amount = 1) {
  if (state.seasonMissions.turn !== state.turn || state.seasonMissions.status !== "active") return false;
  let changed = false;
  state.seasonMissions.items.forEach((mission) => {
    const matchesLegacyRepair = mission.action === "repair" && action === "disasterRepair";
    if (mission.kind !== "action" || (!matchesLegacyRepair && mission.action !== action) || mission.completed || mission.expired) return;
    if (["disasterRepair", "disasterCleanup"].includes(mission.action)) {
      if (!tile || !mission.candidateSites.some((site) => site.x === tile.x && site.y === tile.y)) return;
    }
    mission.progress = clamp((mission.progress ?? 0) + Math.max(0, amount), 0, mission.target);
    changed = true;
  });
  return changed;
}

function recordBuild(state, building) {
  state.stats.builds += 1;
  state.stats.buildsByType[building] = (state.stats.buildsByType[building] ?? 0) + 1;
  recordSeasonMissionAction(state, "build");
}

function reconcileDisasterRecoveryBacklog(state) {
  state.disasterRecoveryBacklog = state.disasterRecoveryBacklog.filter((candidate) => {
    const tile = tileAt(state, candidate.x, candidate.y);
    if (!tile) return false;
    if (candidate.kind === "cleanup") return tile.building === Building.NONE && tile.hp <= 0;
    return DEVELOPED.has(tile.building) || FACILITIES.has(tile.building)
      ? tile.hp > 0 && tile.hp < 100
      : false;
  });
  return state.disasterRecoveryBacklog;
}

function clearDisasterRecoveryCandidate(state, tile) {
  state.disasterRecoveryBacklog = state.disasterRecoveryBacklog
    .filter((candidate) => candidate.x !== tile.x || candidate.y !== tile.y);
}

function activeCount(state, building) {
  return state.grid.flat().filter((tile) => tile.building === building && tile.hp > 0).length;
}

function eventDefinitions(state) {
  const event = (category, name, options = {}) => ({ category, name, ...options });
  return [
    event("城市發展", "建商投資", { modifiers: { buildingCostDelta: { [Building.RESIDENTIAL]: -2 } } }),
    event("城市發展", "商業熱潮", { modifiers: { buildingFiscalBonus: { [Building.COMMERCIAL]: 2 } } }),
    event("城市發展", "產業升級", { modifiers: { buildingFiscalBonus: { [Building.INDUSTRIAL]: 2 }, buildingEnvironmentBonus: { [Building.INDUSTRIAL]: -1 } } }),
    event("城市發展", "觀光熱季", { modifiers: { buildingFiscalBonus: { [Building.TOURISM]: 3 } } }),
    event("城市發展", "人口遷入", { immediate: () => { setPopulationTotal(state, state.population + 3); }, delta: { satisfaction: 1 } }),
    event("城市發展", "人口外流", { immediate: () => { setPopulationTotal(state, state.population - 3); } }),
    event("城市發展", "居住壓力", {
      condition: () => MATH.isCitizenReactionEligible("housingPressure", { population: state.population, residentialCount: activeCount(state, Building.RESIDENTIAL) }),
      delta: { satisfaction: RULES.events.housingPressure.satisfactionDelta },
    }),
    event("環境事件", "生態復育成功", { delta: { environment: 5 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["生態復育成功"] } }),
    event("環境事件", "空氣污染", { delta: { environment: -3, satisfaction: -1 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["空氣污染"] } }),
    event("環境事件", "熱浪", { delta: () => ({ satisfaction: activeCount(state, Building.GREEN_PARK) ? -1 : -2 }), modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["熱浪"] } }),
    event("環境事件", "河川污染", { delta: { environment: -4 }, modifiers: { buildingMetricBonus: RULES.events.geographicBuildingEffects["河川污染"] } }),
    event("環境事件", "外來種入侵", {
      condition: () => MATH.isEventBuildingRequirementMet("外來種入侵", {
        [Building.ECO_PARK]: activeCount(state, Building.ECO_PARK),
      }),
      modifiers: { buildingEffectMultiplier: { [Building.ECO_PARK]: 0.5 } },
    }),
    event("環境事件", "環境抗議", {
      condition: () => MATH.isEnvironmentalProtestEligible(state.fiscal, score(state.environment)),
      delta: { satisfaction: RULES.events.environmentalProtest.satisfactionDelta },
    }),
    event("環境事件", "綠色城市好評", {
      condition: () => MATH.isCitizenReactionEligible("greenCityPraise", { environment: score(state.environment) }),
      delta: { satisfaction: RULES.events.greenCityPraise.satisfactionDelta },
    }),
    event("防災事件", "防災演練", { delta: { safety: 3 } }),
    event("防災事件", "防災教育推廣", { delta: { satisfaction: 2, safety: 2 } }),
    event("防災事件", "中央補助", { modifiers: { freeBuildOptions: [Building.SHELTER, Building.DETENTION_BASIN, Building.RETAINING_WALL] } }),
    event("防災事件", "監測資料分析", {
      condition: () => activeCount(state, Building.MONITORING_STATION) > 0 && state.monitoringRecordCount > 0,
      delta: { safety: 2 },
    }),
    event("防災事件", "安全城市肯定", {
      condition: () => MATH.isCitizenReactionEligible("safetyPraise", { safety: score(state.safety) }),
      delta: { satisfaction: RULES.events.safetyPraise.satisfactionDelta },
    }),
    event("政策事件", "永續城市補助", {
      condition: () => MATH.isEventMetricRequirementMet("永續城市補助", {
        environment: score(state.environment),
        money: state.money,
      }),
      immediate: () => { if (score(state.environment) > 70) state.money = clamp(state.money + 10, 0, 100); },
    }),
    event("政策事件", "防災評鑑", {
      condition: () => MATH.isEventMetricRequirementMet("防災評鑑", {
        safety: score(state.safety),
        fiscal: state.fiscal,
      }),
      immediate: () => { if (score(state.safety) > 70) state.fiscal = clamp(state.fiscal + 3, 0, 100); },
    }),
    event("政策事件", "都市更新", {
      condition: () => MATH.isEventBuildingRequirementMet("都市更新", {
        damagedResidential: state.grid.flat().filter((tile) => (
          tile.building === Building.RESIDENTIAL && tile.hp > 0 && tile.hp < 100
        )).length,
      }),
      modifiers: { freeResidentialRebuild: true },
    }),
    event("政策事件", "地價上漲", { modifiers: { buildingFiscalBonus: { [Building.RESIDENTIAL]: 1 } }, delta: { satisfaction: -1 } }),
    event("經濟事件", "景氣繁榮", { modifiers: { incomeMultiplier: 1.2 } }),
    event("經濟事件", "經濟衰退", { modifiers: { incomeMultiplier: 0.8 } }),
    event("經濟事件", "通貨膨脹", { modifiers: { costDelta: 2 } }),
    event("經濟事件", "原物料降價", { modifiers: { costDelta: -2 } }),
    event("經濟事件", "永續就業信心", {
      condition: () => MATH.isCitizenReactionEligible("sustainableJobs", { fiscal: state.fiscal, environment: score(state.environment) }),
      delta: { satisfaction: RULES.events.sustainableJobs.satisfactionDelta },
    }),
  ];
}

function shuffle(state, items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(state.random.next() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function startSeasonEvent(state) {
  state.eventModifiers = {};
  state.eventMetricDelta = {};
  if (!state.eventCategoryDeck.length) state.eventCategoryDeck = shuffle(state, ["城市發展", "環境事件", "防災事件", "政策事件", "經濟事件"]);
  const category = state.eventCategoryDeck.pop();
  const eligible = eventDefinitions(state).filter((item) => item.category === category && (!item.condition || item.condition()));
  const fresh = eligible.filter((item) => !state.recentEventNames.includes(item.name));
  const pool = fresh.length ? fresh : eligible;
  const selected = pool[Math.floor(state.random.next() * pool.length)];
  state.currentEvent = selected;
  state.stats.events += 1;
  if (selected.name === "監測資料分析") state.stats.monitoringAnalysisEvents += 1;
  state.recentEventNames = [selected.name, ...state.recentEventNames].slice(0, 3);
  state.eventModifiers = selected.modifiers ? structuredClone(selected.modifiers) : {};
  state.eventMetricDelta = typeof selected.delta === "function" ? selected.delta() : selected.delta ?? {};
  const response = RULES.responses.event[selected.name];
  const useActive = response && state.strategy.responseStyle !== "free"
    && (state.strategy.responseStyle === "active" || state.money - response.cost >= state.strategy.reserve);
  if (useActive) {
    state.stats.activeEventResponses += 1;
    if (state.money >= response.cost) state.money -= response.cost;
    else {
      state.responseFallback = { ...response.fallback };
      state.stats.fallbackPayments += 1;
    }
    const effect = response.effect ?? {};
    if (effect.metricDelta) state.eventMetricDelta = { ...effect.metricDelta };
    if (effect.negativeMetricMultiplier) {
      state.eventMetricDelta = Object.fromEntries(Object.entries(state.eventMetricDelta).map(([metric, value]) => [
        metric, value < 0 ? value * effect.negativeMetricMultiplier : value,
      ]));
    }
    if (effect.buildingMetricBonusMultiplier || effect.negativeBuildingBonusMultiplier) {
      const multiplier = effect.buildingMetricBonusMultiplier ?? effect.negativeBuildingBonusMultiplier;
      const negativeOnly = Boolean(effect.negativeBuildingBonusMultiplier);
      state.eventModifiers.buildingMetricBonus = Object.fromEntries(Object.entries(state.eventModifiers.buildingMetricBonus ?? {}).map(([building, effects]) => [
        building,
        Object.fromEntries(Object.entries(effects).map(([metric, value]) => [metric, !negativeOnly || value < 0 ? value * multiplier : value])),
      ]));
    }
    if (effect.buildingEffectMultiplier) state.eventModifiers.buildingEffectMultiplier = { ...effect.buildingEffectMultiplier };
    if (effect.buildingFiscalBonus) state.eventModifiers.buildingFiscalBonus = { ...(state.eventModifiers.buildingFiscalBonus ?? {}), ...effect.buildingFiscalBonus };
    if (effect.freeBuildOptions) state.eventModifiers.freeBuildOptions = [...effect.freeBuildOptions];
    if (effect.disasterPopulationLossMultiplier) state.eventModifiers.disasterPopulationLossMultiplier = effect.disasterPopulationLossMultiplier;
  }
  selected.immediate?.();
  applyMetricDelta(state, state.eventMetricDelta);
}

function buildingCost(state, building) {
  if (state.eventModifiers.freeBuildOptions?.includes(building)) return 0;
  return Math.max(0,
    MATH.constructionCost(BUILDING_META[building].cost)
      + (state.eventModifiers.costDelta ?? 0)
      + (state.eventModifiers.buildingCostDelta?.[building] ?? 0));
}

function tileSuitability(state, tile, building, knowsRisk) {
  const risk = knowsRisk ? baseRisk(tile) : ({ plain: 0.18, hill: 0.3, mountain: 0.55, coast: 0.42 }[tile.terrain] ?? 0.4);
  let scoreValue = -risk * 10;
  if (tile.terrain === Terrain.PLAIN) scoreValue += 2;
  if (building === Building.TOURISM && [Terrain.COAST, Terrain.MOUNTAIN].includes(tile.terrain)) scoreValue += 5;
  if (building === Building.ECO_PARK && [Terrain.HILL, Terrain.MOUNTAIN].includes(tile.terrain)) scoreValue += 4;
  if (building === Building.RETAINING_WALL) scoreValue += tile.risks.landslide * 8;
  if (building === Building.DETENTION_BASIN) scoreValue += tile.risks.flood * 8;
  if (building === Building.SHELTER || building === Building.GREEN_PARK) scoreValue += countNeighbor(state, tile, Building.RESIDENTIAL) * 4;
  if (building === Building.COMMERCIAL) scoreValue += countNeighbor(state, tile, Building.RESIDENTIAL) * 3;
  if (building === Building.INDUSTRIAL) scoreValue -= countNeighbor(state, tile, Building.RESIDENTIAL) * 5;
  if (building === Building.MONITORING_STATION) scoreValue += neighbors(state, tile).filter((candidate) => DEVELOPED.has(candidate.building)).length * 2;
  return scoreValue;
}

function repairIfNeeded(state) {
  const damaged = state.grid.flat()
    .filter((tile) => tile.building !== Building.NONE && tile.hp > 0 && tile.hp <= 55)
    .sort((a, b) => a.hp - b.hp)[0];
  if (!damaged) return false;
  const cost = Math.max(1, Math.ceil((100 - damaged.hp) / 20));
  if (state.money - cost < state.strategy.reserve) return false;
  state.money -= cost;
  damaged.hp = 100;
  state.stats.repairs += 1;
  state.stats.actions += 1;
  recordSeasonMissionAction(state, "disasterRepair", damaged);
  clearDisasterRecoveryCandidate(state, damaged);
  return true;
}

function cleanupIfNeeded(state) {
  const candidate = reconcileDisasterRecoveryBacklog(state)
    .filter((item) => item.kind === "cleanup")
    .sort((left, right) => left.disasterTurn - right.disasterTurn || left.y - right.y || left.x - right.x)[0];
  if (!candidate || state.money - RULES.ruins.cleanupCost < state.strategy.reserve) return false;
  const tile = tileAt(state, candidate.x, candidate.y);
  if (!tile) return false;
  state.money -= RULES.ruins.cleanupCost;
  state.stats.cleanups += 1;
  state.stats.actions += 1;
  recordSeasonMissionAction(state, "disasterCleanup", tile);
  clearDisasterRecoveryCandidate(state, tile);
  return true;
}

function upgradeCost(state, tile) {
  const nextLevel = MATH.buildingLevel(tile.level) + 1;
  return MATH.upgradeCost(
    tile.building,
    nextLevel,
    (state.eventModifiers.costDelta ?? 0) + (state.eventModifiers.buildingCostDelta?.[tile.building] ?? 0),
  );
}

function upgradeIfPossible(state) {
  if (state.turn < RULES.upgrades.unlockTurn) return false;
  if (state.stats.upgrades >= 4) return false;
  const preferred = state.strategy.key === "economic"
    ? [Building.INDUSTRIAL, Building.COMMERCIAL, Building.TOURISM, Building.RESIDENTIAL]
    : state.strategy.key === "resilience"
      ? [Building.TOURISM, Building.RESIDENTIAL, Building.COMMERCIAL, Building.INDUSTRIAL]
      : [Building.RESIDENTIAL, Building.COMMERCIAL, Building.TOURISM, Building.INDUSTRIAL];
  const candidates = state.grid.flat()
    .filter((tile) => RULES.upgrades.supportedBuildings.includes(tile.building) && tile.hp === 100 && MATH.buildingLevel(tile.level) < 3)
    .sort((left, right) => MATH.buildingLevel(left.level) - MATH.buildingLevel(right.level)
      || preferred.indexOf(left.building) - preferred.indexOf(right.building));
  const tile = candidates.find((candidate) => {
    const cost = upgradeCost(state, candidate);
    return cost !== null && state.money - cost >= state.strategy.reserve;
  });
  if (!tile) return false;
  const cost = upgradeCost(state, tile);
  state.money -= cost;
  tile.level = MATH.buildingLevel(tile.level) + 1;
  tile.starter = false;
  state.stats.upgrades += 1;
  state.stats.actions += 1;
  return true;
}

function choosePlannedBuilding(state) {
  const plan = state.strategy.plan;
  for (let offset = 0; offset < plan.length; offset += 1) {
    const building = plan[(state.stats.builds + offset) % plan.length];
    const cost = buildingCost(state, building);
    const hasTile = state.grid.flat().some((tile) => placementAllowed(tile, building));
    if (hasTile && (cost === 0 || state.money - cost >= state.strategy.reserve)) return building;
  }
  return null;
}

function takeStrategyActions(state) {
  if (state.eventModifiers.freeResidentialRebuild) {
    const residential = state.grid.flat().find((tile) => tile.building === Building.RESIDENTIAL && tile.hp > 0 && tile.hp < 100);
    if (residential) {
      residential.hp = 100;
      residential.starter = false;
      state.eventModifiers.freeResidentialRebuild = false;
      state.stats.repairs += 1;
      recordSeasonMissionAction(state, "build");
    }
  }
  if (cleanupIfNeeded(state)) return;
  if (repairIfNeeded(state)) return;
  if (upgradeIfPossible(state)) return;
  const building = choosePlannedBuilding(state);
  if (!building) return;
  const candidates = state.grid.flat()
    .filter((tile) => placementAllowed(tile, building))
    .sort((a, b) => tileSuitability(state, b, building, b.surveyed) - tileSuitability(state, a, building, a.surveyed));
  let target = candidates[0];
  if (!target) return;
  const surveyCost = RULES.survey.small.cost;
  if (!target.surveyed && state.turn % state.strategy.surveyEvery === 0 && state.money - surveyCost >= state.strategy.reserve) {
    state.money -= surveyCost;
    target.surveyed = true;
    state.stats.surveys += 1;
    state.stats.actions += 1;
    recordSeasonMissionAction(state, "survey");
    candidates.sort((a, b) => tileSuitability(state, b, building, b.surveyed) - tileSuitability(state, a, building, a.surveyed));
    target = candidates[0];
  }
  const cost = buildingCost(state, building);
  if (state.money < cost) return;
  state.money -= cost;
  target.building = building;
  target.level = 1;
  target.hp = 100;
  target.starter = false;
  if (state.eventModifiers.freeBuildOptions?.includes(building)) state.eventModifiers.freeBuildOptions = [];
  recordBuild(state, building);
  state.stats.actions += 1;
}

function calculateMetrics(state) {
  let developedRisk = 0;
  let developedCount = 0;
  let backgroundRisk = 0;
  let backgroundCount = 0;
  let greenScore = 0;
  let buildCount = 0;
  let safetyBonus = 0;
  let satisfactionBonus = 0;
  let environmentBonus = 0;
  state.grid.flat().forEach((tile) => {
    const rawRisk = baseRisk(tile);
    let adjustedRisk = rawRisk;
    if (DEVELOPED.has(tile.building)) {
      adjustedRisk = clamp(rawRisk - countNeighbor(state, tile, Building.ECO_PARK) * 0.08);
    }
    if (tile.building !== Building.NONE && tile.hp > 0) {
      developedRisk += adjustedRisk;
      developedCount += 1;
    } else {
      backgroundRisk += rawRisk;
      backgroundCount += 1;
    }
    if (tile.building === Building.NONE && [Terrain.HILL, Terrain.MOUNTAIN].includes(tile.terrain)) greenScore += 1;
    if (tile.building !== Building.NONE) buildCount += 1;
    const currentEfficiency = efficiency(tile);
    if (tile.building === Building.ECO_PARK) greenScore += 2.5 * currentEfficiency;
    if (tile.building === Building.TOURISM) greenScore += 0.4 * currentEfficiency;
    if (tile.building === Building.INDUSTRIAL) greenScore -= 1.3 * currentEfficiency;
    const facility = FACILITY_EFFECTS[tile.building];
    if (facility) {
      safetyBonus += facility.safety * currentEfficiency;
      satisfactionBonus += facility.satisfaction * currentEfficiency;
      environmentBonus += facility.environment * currentEfficiency;
    }
  });
  state.safety = MATH.safetyValue(
    developedCount ? developedRisk / developedCount : 0,
    backgroundCount ? backgroundRisk / backgroundCount : developedRisk / Math.max(1, developedCount),
    safetyBonus,
    developedCount > 0,
  );
  state.environment = clamp((greenScore / GRID_SIZE) * 1.8 - buildCount * 0.012 + environmentBonus / 100);
  state.satisfaction = MATH.satisfactionBreakdown({
    safety: state.safety,
    environment: state.environment,
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    tileCount: GRID_SIZE,
    facilityBonus: satisfactionBonus,
  }).total;
}

function maintenanceCost(state, tile) {
  if (!FACILITIES.has(tile.building) || tile.hp <= 0) return 0;
  return clamp(
    RULES.maintenance.base + countNeighbor(state, tile, tile.building) * RULES.maintenance.overlap,
    RULES.maintenance.base,
    RULES.maintenance.maximum,
  );
}

function synergyTotals(state, populationSources = null) {
  const totals = { fiscal: 0, population: 0, safety: 0, environment: 0, satisfaction: 0 };
  state.grid.flat().forEach((target) => {
    SYNERGIES.filter((rule) => rule.target === target.building && target.hp > 0).forEach((rule) => {
      neighbors(state, target)
        .filter((source) => source.building === rule.source && source.hp > 0 && (!rule.condition || rule.condition(target, source)))
        .slice(0, OVERLAP_WEIGHTS.length)
        .forEach((source, index) => {
          const pairEfficiency = Math.min(efficiency(target, true), efficiency(source, true));
          Object.entries(rule.effects).forEach(([metric, amount]) => {
            const effect = amount * pairEfficiency * OVERLAP_WEIGHTS[index];
            totals[metric] += effect;
            if (metric === "population" && populationSources) {
              populationSources.set(target, (populationSources.get(target) ?? 0) + effect);
            }
          });
        });
    });
  });
  return totals;
}

function applyBuildingEffects(state) {
  const totals = { fiscal: 0, population: 0, safety: 0, environment: 0, satisfaction: 0 };
  const populationSources = new Map();
  let maintenance = 0;
  const incomeMultiplier = state.eventModifiers.incomeMultiplier ?? 1;
  state.grid.flat().forEach((tile) => {
    maintenance += maintenanceCost(state, tile);
    const effects = TURN_EFFECTS[tile.building];
    const currentEfficiency = efficiency(tile, true);
    if (effects) {
      const levelMultiplier = MATH.upgradeEffectMultiplier(tile.level);
      const effectMultiplier = state.eventModifiers.buildingEffectMultiplier?.[tile.building] ?? 1;
      const metricBonus = state.eventModifiers.buildingMetricBonus?.[tile.building] ?? {};
      totals.fiscal += (effects.fiscal * levelMultiplier + (state.eventModifiers.buildingFiscalBonus?.[tile.building] ?? 0) + (metricBonus.fiscal ?? 0)) * incomeMultiplier * currentEfficiency * effectMultiplier;
      const populationEffect = (effects.population * levelMultiplier + (metricBonus.population ?? 0)) * currentEfficiency * effectMultiplier;
      totals.population += populationEffect;
      if (populationEffect) populationSources.set(tile, (populationSources.get(tile) ?? 0) + populationEffect);
      totals.safety += (effects.safety * levelMultiplier + (metricBonus.safety ?? 0)) * currentEfficiency * effectMultiplier;
      totals.environment += (effects.environment * levelMultiplier + (state.eventModifiers.buildingEnvironmentBonus?.[tile.building] ?? 0) + (metricBonus.environment ?? 0)) * currentEfficiency * effectMultiplier;
      totals.satisfaction += (effects.satisfaction * levelMultiplier + (metricBonus.satisfaction ?? 0)) * currentEfficiency * effectMultiplier;
    }
    if (tile.building === Building.RETAINING_WALL && tile.hp > 0 && (tile.risks.landslide >= 0.6 || tile.terrain === Terrain.MOUNTAIN)) {
      state.fiscal = Math.round(clamp(state.fiscal + 2 * incomeMultiplier * currentEfficiency, 0, 100));
    }
  });
  const chargedMaintenance = Math.round(maintenance);
  state.money = Math.round(clamp(state.money - chargedMaintenance, 0, 100));
  state.stats.maintenance += chargedMaintenance;
  const synergy = synergyTotals(state, populationSources);
  totals.fiscal += synergy.fiscal * incomeMultiplier;
  for (const key of ["population", "safety", "environment", "satisfaction"]) totals[key] += synergy[key];
  totals.fiscal = MATH.diminishedGrowth("fiscal", state.fiscal, totals.fiscal);
  totals.population = MATH.diminishedGrowth("population", state.population, totals.population);
  state.fiscal = Math.round(clamp(state.fiscal + totals.fiscal, 0, 100));
  const populationDelta = Math.round(clamp(totals.population, -state.population, 100 - state.population));
  const sources = [...populationSources.entries()].filter(([, value]) => Math.sign(value) === Math.sign(populationDelta) && value !== 0);
  if (sources.length) allocatePopulation(state, populationDelta, sources.map(([tile]) => tile), new Map(sources));
  else setPopulationTotal(state, state.population + populationDelta);
  adjustUnitMetric(state, "safety", totals.safety);
  adjustUnitMetric(state, "environment", totals.environment);
  adjustUnitMetric(state, "satisfaction", totals.satisfaction);
}

function applyRuinNeighborhoodPenalty(state) {
  const ruins = reconcileDisasterRecoveryBacklog(state)
    .filter((candidate) => candidate.kind === "cleanup")
    .map(({ x, y }) => ({ x, y }));
  const impact = MATH.ruinNeighborhoodImpact(ruins, state.grid.flat());
  const before = state.satisfaction * 100;
  state.satisfaction = clamp(state.satisfaction - impact.satisfactionPenalty / 100, 0, 1);
  const actual = Math.round((before - state.satisfaction * 100) * 10) / 10;
  state.stats.ruinNeighborhoodSatisfactionPenalty += actual;
  return { ...impact, actualSatisfactionLoss: actual };
}

function applyConversions(state) {
  let populationDelta = 0;
  if (score(state.safety) > 80) {
    populationDelta += 2;
    adjustUnitMetric(state, "satisfaction", 1);
  } else if (score(state.safety) < 30) {
    populationDelta -= 2;
    adjustUnitMetric(state, "satisfaction", -2);
  }
  if (score(state.environment) > 80) {
    populationDelta += 1;
    state.money = Math.round(clamp(state.money + 2 * (state.eventModifiers.incomeMultiplier ?? 1), 0, 100));
  } else if (score(state.environment) < 20) {
    populationDelta -= 2;
    adjustUnitMetric(state, "satisfaction", -2);
  }
  if (score(state.satisfaction) > 80) populationDelta += 3;
  else if (score(state.satisfaction) < 40) populationDelta -= 3;
  setPopulationTotal(state, state.population + MATH.diminishedGrowth("population", state.population, populationDelta));
  const developedCount = state.grid.flat().filter((tile) => tile.building !== Building.NONE && tile.hp > 0).length;
  const incomeMultiplier = state.eventModifiers.incomeMultiplier ?? 1;
  const treasury = MATH.treasuryIncomeBreakdown({
    fiscal: state.fiscal,
    population: state.population,
    money: state.money,
    developedCount,
    incomeMultiplier,
  });
  state.money = Math.round(clamp(state.money + treasury.moneyGain, 0, 100));
}

function stackedNeighborEfficiency(state, tile, building) {
  return clamp(neighbors(state, tile)
    .filter((candidate) => candidate.building === building && candidate.hp > 0)
    .map((candidate) => efficiency(candidate))
    .sort((a, b) => b - a)
    .reduce((sum, value, index) => sum + value * OVERLAP_WEIGHTS[Math.min(index, OVERLAP_WEIGHTS.length - 1)], 0), 0, 1.5);
}

function facilityRuleValue(group, building, key) {
  return MATH.facilityMitigationValue(group, building, key);
}

function disasterDamageMultiplier(state, key, tile) {
  let multiplier = 1;
  for (const building of FACILITIES) {
    multiplier *= 1 - facilityRuleValue("damage", building, key) * stackedNeighborEfficiency(state, tile, building);
  }
  return clamp(multiplier, 0.1, 1);
}

function chooseScale(state, key, tile, forcedSmall = false) {
  if (key === "rockfall") return SCALES.find((scale) => scale.key === RULES.disaster.rockfall.fixedScale) ?? SCALES[0];
  const risk = disasterRisk(state, tile, key);
  const chances = MATH.disasterScaleChances(risk, forcedSmall, state.majorDisasterPressure);
  const roll = state.random.next();
  return roll < chances.large ? SCALES[2] : roll < chances.large + chances.medium ? SCALES[1] : SCALES[0];
}

const PROTECTION_FACILITY = {
  earthquake: Building.SHELTER,
  landslide: Building.RETAINING_WALL,
  rockfall: Building.RETAINING_WALL,
  flood: Building.DETENTION_BASIN,
  typhoon: Building.SHELTER,
};

function dominantDisasterRisk(tile) {
  return [
    { key: "earthquake", value: Math.max(tile.risks.fault, tile.risks.liquefaction) },
    { key: "landslide", value: tile.risks.landslide },
    { key: "flood", value: tile.risks.flood },
    { key: "typhoon", value: tile.risks.stormSurge },
  ].sort((left, right) => right.value - left.value)[0];
}

function upgradedHighRiskProtected(state, tile) {
  if (MATH.buildingLevel(tile.level) < 2 || tile.hp <= 0) return false;
  const risk = dominantDisasterRisk(tile);
  return risk.value >= RULES.majorDisasterPressure.highRiskThreshold
    && hasNeighbor(state, tile, PROTECTION_FACILITY[risk.key]);
}

function updateMajorPressure(state) {
  if (state.turn < RULES.majorDisasterPressure.unlockTurn) return;
  state.majorDisasterPressure = Math.max(state.majorDisasterPressure, RULES.majorDisasterPressure.activationValue);
  if (state.largeDisasterFormed) {
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
    return;
  }
  const exposed = state.grid.flat().filter((tile) => {
    if (MATH.buildingLevel(tile.level) < 2 || tile.hp <= 0) return false;
    const risk = dominantDisasterRisk(tile);
    return risk.value >= RULES.majorDisasterPressure.highRiskThreshold && !hasNeighbor(state, tile, PROTECTION_FACILITY[risk.key]);
  }).length;
  state.majorDisasterPressure = clamp(
    state.majorDisasterPressure
      + RULES.majorDisasterPressure.baseIncrease
      + Math.min(RULES.majorDisasterPressure.exposedUpgradeIncreaseMaximum, exposed * RULES.majorDisasterPressure.exposedUpgradeIncrease),
    RULES.majorDisasterPressure.activationValue,
    100,
  );
}

function seasonMissionMetrics(state) {
  return {
    money: state.money,
    fiscal: state.fiscal,
    population: state.population,
    safety: score(state.safety),
    environment: score(state.environment),
    satisfaction: score(state.satisfaction),
  };
}

function seasonMissionActionAvailability(state) {
  const tiles = state.grid.flat();
  const buildings = Object.keys(BUILDING_META);
  const recovery = reconcileDisasterRecoveryBacklog(state);
  return {
    build: tiles.some((tile) => buildings.some((building) => placementAllowed(tile, building))),
    survey: tiles.some((tile) => !tile.surveyed),
    disasterRepair: recovery.some((candidate) => candidate.kind === "repair"),
    disasterCleanup: recovery.some((candidate) => candidate.kind === "cleanup"),
  };
}

function seasonMissionReward(mission) {
  return RULES.seasonMissions.actionRewards?.[mission?.action] ?? RULES.seasonMissions.rewardMoney;
}

function startSeasonMissions(state) {
  const metrics = seasonMissionMetrics(state);
  const keys = MATH.seasonMissionKeys(state.seed, state.turn, metrics, seasonMissionActionAvailability(state));
  state.seasonMissions = {
    turn: state.turn,
    status: "active",
    items: keys.map((key) => {
      if (RULES.seasonMissions.actionTargets[key]) {
        const candidateSites = ["disasterRepair", "disasterCleanup"].includes(key)
          ? reconcileDisasterRecoveryBacklog(state)
            .filter((candidate) => candidate.kind === (key === "disasterCleanup" ? "cleanup" : "repair"))
            .map(({ x, y }) => ({ x, y }))
          : [];
        return {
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
      const baseline = Math.round(metrics[metric]);
      const maintain = baseline >= RULES.seasonMissions.maximum;
      return {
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
  state.stats.seasonMissionsOffered += state.seasonMissions.items.length;
  state.stats.seasonMissionActionsOffered += state.seasonMissions.items.filter((mission) => mission.kind === "action").length;
  state.stats.seasonMissionMetricsOffered += state.seasonMissions.items.filter((mission) => mission.kind === "metric").length;
  state.stats.seasonRecoveryMissionsOffered += state.seasonMissions.items
    .filter((mission) => ["disasterRepair", "disasterCleanup"].includes(mission.action)).length;
}

function evaluateSeasonMissions(state, { settlement = false } = {}) {
  if (state.seasonMissions.turn !== state.turn || state.seasonMissions.status !== "active") return;
  let changed = true;
  while (changed) {
    changed = false;
    const metrics = seasonMissionMetrics(state);
    state.seasonMissions.items.forEach((mission) => {
      if (mission.completed || mission.expired || (mission.maintain && !settlement)) return;
      const value = mission.kind === "action" ? mission.progress : metrics[mission.metric];
      if (value < mission.target) return;
      mission.completed = true;
      if (!mission.rewarded) {
        mission.rewarded = true;
        const reward = seasonMissionReward(mission);
        state.money = clamp(state.money + reward, 0, 100);
        state.stats.seasonMissionsCompleted += 1;
        if (["disasterRepair", "disasterCleanup"].includes(mission.action)) state.stats.seasonRecoveryMissionsCompleted += 1;
        state.stats.seasonMissionRewardMoney += reward;
      }
      changed = true;
    });
  }
  if (!settlement) return;
  state.seasonMissions.items.forEach((mission) => {
    if (!mission.completed) mission.expired = true;
  });
  state.seasonMissions.status = "settled";
}

function weightedChoice(state, items, weightFor) {
  const total = items.reduce((sum, item) => sum + Math.max(0, weightFor(item)), 0);
  let cursor = state.random.next() * total;
  for (const item of items) {
    cursor -= Math.max(0, weightFor(item));
    if (cursor <= 0) return item;
  }
  return items.at(-1);
}

function triggerDisaster(state, key, center, scale, eventDamageMultiplier = 1, forcedByQuietSeasons = false, variantKey = null, additionalMultipliers = {}) {
  const variant = MATH.disasterVariant(key, variantKey)
    ?? MATH.chooseDisasterVariant(key, state.random.next(), forcedByQuietSeasons);
  const developedImpacted = state.grid.flat()
    .filter((tile) => {
      if (!DEVELOPED.has(tile.building) || tile.hp <= 0) return false;
      if (key === "rockfall" && !RULES.disaster.rockfall.eligibleTerrains.includes(tile.terrain)) return false;
      const distance = Math.max(Math.abs(center.x - tile.x), Math.abs(center.y - tile.y));
      const isCenter = tile.x === center.x && tile.y === center.y;
      if (key === "rockfall" && !isCenter) return false;
      return MATH.disasterImpactEligible(key, scale.key, distance, disasterRisk(state, tile, key), forcedByQuietSeasons, isCenter, variant?.key);
    })
    .sort((a, b) => (disasterRisk(state, b, key) * 2 - Math.max(Math.abs(center.x - b.x), Math.abs(center.y - b.y)) * 0.18)
      - (disasterRisk(state, a, key) * 2 - Math.max(Math.abs(center.x - a.x), Math.abs(center.y - a.y)) * 0.18))
    .slice(0, MATH.disasterImpactLimit(key, scale, variant?.key));
  if (!developedImpacted.length) return;
  const monitoringStations = state.grid.flat().filter((tile) => tile.building === Building.MONITORING_STATION && tile.hp > 0);
  const impactedStations = monitoringStations.filter((tile) => {
    if (key === "rockfall") return false;
    const distance = Math.max(Math.abs(center.x - tile.x), Math.abs(center.y - tile.y));
    const isCenter = tile.x === center.x && tile.y === center.y;
    return MATH.disasterImpactEligible(key, scale.key, distance, disasterRisk(state, tile, key), forcedByQuietSeasons, isCenter, variant?.key);
  });
  const impacted = [...developedImpacted, ...impactedStations];
  let populationDamage = 0;
  let satisfactionDamage = 0;
  let collapsed = 0;
  const results = [];
  const disasterRuleKey = key === "landslide"
    ? (impacted.some((tile) => tile.surveyed) ? "landslideEarly" : "landslideLate")
    : key;
  const responseRule = MATH.disasterResponseRule(disasterRuleKey, variant?.key);
  const useActive = responseRule && state.strategy.responseStyle !== "free"
    && (state.strategy.responseStyle === "active" || state.money - responseRule.cost >= state.strategy.reserve);
  let responseMultipliers = { building: 1, population: 1, satisfaction: 1 };
  if (monitoringStations.some((station) => impacted.some((tile) => MATH.monitoringStationCovers(station.x, station.y, tile.x, tile.y)))) {
    state.monitoringRecordCount += 1;
  }
  if (useActive) {
    state.stats.activeDisasterResponses += 1;
    responseMultipliers = responseRule.multipliers;
    if (state.money >= responseRule.cost) state.money -= responseRule.cost;
    else {
      if (responseRule.fallback.metric === "fiscal") state.fiscal = Math.round(clamp(state.fiscal + responseRule.fallback.amount, 0, 100));
      if (responseRule.fallback.metric === "satisfaction") adjustUnitMetric(state, "satisfaction", responseRule.fallback.amount);
      state.stats.fallbackPayments += 1;
    }
  }
  impacted.forEach((tile) => {
    const originalBuilding = tile.building;
    const distance = Math.max(Math.abs(center.x - tile.x), Math.abs(center.y - tile.y));
    const spreadMultiplier = MATH.disasterSpreadDamageMultiplier(key, distance);
    const damage = Math.round(clamp(
      BASE_DAMAGE[key]
        * (1 + disasterRisk(state, tile, key))
        * TERRAIN_DAMAGE[tile.terrain][key]
        * VULNERABILITY[tile.building]
        * (key === "earthquake" ? 1 + tile.risks.liquefaction * 0.5 : 1)
        * disasterDamageMultiplier(state, key, tile)
        * scale.damageMultiplier
        * eventDamageMultiplier
        * spreadMultiplier
        * (variant?.damageMultiplier ?? 1)
        * responseMultipliers.building,
      1,
      100,
    ));
    const populationMultiplier = clamp(
      1 - facilityRuleValue("populationLoss", Building.SHELTER, key)
        * stackedNeighborEfficiency(state, tile, Building.SHELTER),
      0.4,
      1,
    )
      * (state.eventModifiers.disasterPopulationLossMultiplier ?? 1)
      * (variant?.populationLossMultiplier ?? 1)
      * responseMultipliers.population
      * (additionalMultipliers.populationMultiplier ?? 1);
    const satisfactionMultiplier = clamp(
      (1 - facilityRuleValue("satisfactionLoss", Building.DETENTION_BASIN, key)
        * stackedNeighborEfficiency(state, tile, Building.DETENTION_BASIN))
        * (1 - facilityRuleValue("satisfactionLoss", Building.GREEN_PARK, key)
          * stackedNeighborEfficiency(state, tile, Building.GREEN_PARK)),
      0.5,
      1,
    );
    if (DEVELOPED.has(originalBuilding)) {
      populationDamage += damage * populationMultiplier;
      satisfactionDamage += damage * satisfactionMultiplier * (variant?.satisfactionLossMultiplier ?? 1)
        * responseMultipliers.satisfaction * (additionalMultipliers.satisfactionMultiplier ?? 1);
    }
    tile.hp = Math.round(clamp(tile.hp - damage, 0, 100));
    if (tile.hp <= 0) {
      tile.building = Building.NONE;
      tile.starter = false;
      collapsed += 1;
    }
    results.push({ x: tile.x, y: tile.y, building: originalBuilding, hp: tile.hp, collapsed: tile.hp <= 0, damage, populationMultiplier });
  });
  const affectedPopulation = results.filter((result) => DEVELOPED.has(result.building));
  const populationLossRequested = affectedPopulation.length
    ? Math.round(clamp(populationDamage * scale.populationLossRate, 2, 32))
    : 0;
  const populationTiles = affectedPopulation.map((result) => tileAt(state, result.x, result.y));
  const populationWeights = new Map(affectedPopulation.map((result, index) => [
    populationTiles[index], result.damage * result.populationMultiplier,
  ]));
  const basePopulationLoss = Math.max(0, -allocatePopulation(state, -populationLossRequested, populationTiles, populationWeights));
  const functionalPopulationLoss = affectedPopulation.reduce((sum, result, index) => result.building === Building.RESIDENTIAL
    ? sum + Math.max(0, -allocatePopulation(state, -1, [populationTiles[index]], new Map([[populationTiles[index], 1]])))
    : sum, 0);
  const relocation = relocateCollapsedPopulation(state, results);
  const populationLoss = basePopulationLoss + functionalPopulationLoss + relocation.unplaced;
  const baseSatisfactionLoss = clamp((satisfactionDamage / 100) * scale.satisfactionLossRate, 0.02, 0.28);
  const requestedCollapseSatisfactionPenalty = MATH.collapseSatisfactionPenalty(collapsed);
  const buildingImpact = results.reduce((totals, result) => {
    Object.entries(RULES.disaster.buildingTypeImpacts[result.building] ?? {}).forEach(([metric, value]) => {
      if (metric === "population") return;
      totals[metric] += value;
      state.stats.disasterBuildingImpact[metric] += value;
    });
    return totals;
  }, { fiscal: 0, population: 0, environment: 0, satisfaction: 0 });
  buildingImpact.population = -functionalPopulationLoss;
  state.stats.disasterBuildingImpact.population -= functionalPopulationLoss;
  state.satisfaction = clamp(state.satisfaction - baseSatisfactionLoss);
  state.fiscal = Math.round(clamp(state.fiscal + buildingImpact.fiscal, 0, 100));
  adjustUnitMetric(state, "environment", buildingImpact.environment);
  adjustUnitMetric(state, "satisfaction", buildingImpact.satisfaction);
  const satisfactionBeforeCollapsePenalty = state.satisfaction;
  state.satisfaction = clamp(state.satisfaction - requestedCollapseSatisfactionPenalty / 100);
  const collapseSatisfactionPenalty = Math.round((satisfactionBeforeCollapsePenalty - state.satisfaction) * 100);
  state.stats.disasters += 1;
  if (forcedByQuietSeasons) state.stats.forcedDisasters += 1;
  state.stats.collapsed += collapsed;
  state.stats.collapseSatisfactionPenalty += collapseSatisfactionPenalty;
  state.stats.populationLoss += populationLoss;
  state.stats.disasterByType[key] = (state.stats.disasterByType[key] ?? 0) + 1;
  state.stats.disasterByScale[scale.key] += 1;
  if (variant) state.stats.disasterByVariant[variant.key] = (state.stats.disasterByVariant[variant.key] ?? 0) + 1;
  const seasonKey = SEASON_KEYS[(state.turn - 1) % 4];
  state.stats.disasterBySeasonType[seasonKey][key] = (state.stats.disasterBySeasonType[seasonKey][key] ?? 0) + 1;
  const recoveryByTile = new Map(reconcileDisasterRecoveryBacklog(state)
    .map((candidate) => [`${candidate.x},${candidate.y}`, candidate]));
  results.forEach((result) => {
    if (result.hp >= 100) return;
    recoveryByTile.set(`${result.x},${result.y}`, {
      kind: result.collapsed ? "cleanup" : "repair",
      x: result.x,
      y: result.y,
      building: result.building,
      disasterKey: key,
      disasterTurn: state.turn,
      damage: result.damage,
    });
  });
  state.disasterRecoveryBacklog = [...recoveryByTile.values()];
  return {
    key,
    scaleKey: scale.key,
    variantKey: variant?.key ?? null,
    collapseSatisfactionPenalty,
    results,
  };
}

function maybeTriggerChainDisaster(state, primary, rainDeployment = null) {
  if (!primary?.results?.length) return false;
  const candidates = state.grid.flat().filter((tile) => DEVELOPED.has(tile.building) && tile.hp > 0
    && primary.results.some((affected) => Math.max(Math.abs(affected.x - tile.x), Math.abs(affected.y - tile.y)) <= 1));
  const floodCandidates = candidates.filter((tile) => tile.risks.flood > RULES.disaster.secondaryFlood.riskThreshold);
  const floodChance = ["rain", "typhoon"].includes(primary.key) && floodCandidates.length
    ? MATH.secondaryFloodChance(Math.max(...floodCandidates.map((tile) => tile.risks.flood)), primary.scaleKey, primary.variantKey)
    : 0;
  const slopeEligible = MATH.chainDisasterEligible(state.turn, primary, candidates.length > 0);
  const slopeChance = slopeEligible
    ? MATH.chainLandslideChance(state.slopeInstability, Math.max(...candidates.map((tile) => disasterRisk(state, tile, "landslide"))))
    : 0;
  const floodFormed = floodChance > 0 && state.random.next() < floodChance;
  const slopeFormed = slopeChance > 0 && state.random.next() < slopeChance;
  if (!floodFormed && !slopeFormed) return false;
  const key = floodFormed && slopeFormed
    ? (state.random.next() < floodChance / (floodChance + slopeChance) ? "flood" : "landslide")
    : floodFormed ? "flood" : "landslide";
  const eligible = key === "flood" ? floodCandidates : candidates;
  const center = weightedChoice(state, eligible, (tile) => Math.max(0.01, key === "flood" ? tile.risks.flood : disasterRisk(state, tile, "landslide")));
  const scale = key === "flood"
    ? SCALES.find((item) => item.key === primary.scaleKey) ?? SCALES[1]
    : SCALES.find((item) => item.key === MATH.chainLandslideScale(state.slopeInstability)) ?? SCALES[0];
  const deployment = rainDeployment ?? { building: 1, population: 1, satisfaction: 1 };
  const result = triggerDisaster(state, key, center, scale,
    deployment.building,
    false, null, {
      populationMultiplier: deployment.population,
      satisfactionMultiplier: deployment.satisfaction,
    });
  if (!result) return false;
  state.stats.chainDisasters += 1;
  if (key === "landslide") state.slopeInstability = clamp(state.slopeInstability - RULES.disaster.chain.instabilityReductionAfterLandslide, 0, 100);
  if (key === "flood" && scale.key === "large") {
    state.largeDisasterFormed = true;
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
  }
  return true;
}

function recordRain(state, scaleKey) {
  state.stats.disasters += 1;
  state.stats.disasterByType.rain = (state.stats.disasterByType.rain ?? 0) + 1;
  state.stats.disasterByScale[scaleKey] += 1;
  const season = SEASON_KEYS[(state.turn - 1) % 4];
  state.stats.disasterBySeasonType[season].rain = (state.stats.disasterBySeasonType[season].rain ?? 0) + 1;
  state.monitoringRecordCount += activeCount(state, Building.MONITORING_STATION);
  state.slopeInstability = clamp(state.slopeInstability + MATH.slopeInstabilityGain("rain", scaleKey), 0, 100);
}

function applyPrimarySlopeInstability(state, result) {
  if (!result) return;
  state.slopeInstability = clamp(
    state.slopeInstability + MATH.slopeInstabilityGain(result.key, result.scaleKey, result.variantKey),
    0,
    100,
  );
  if (result.key === "landslide") {
    state.slopeInstability = clamp(state.slopeInstability - RULES.disaster.chain.instabilityReductionAfterLandslide, 0, 100);
  }
}

function evaluateDisaster(state) {
  state.slopeInstability = Math.max(0, state.slopeInstability - RULES.disaster.slope.seasonalDecay);
  if (state.pendingDisaster) {
    state.disasterQuietSeasons = 0;
    const resolution = MATH.resolvePendingDisaster(state.pendingDisaster, state.turn);
    state.pendingDisaster = resolution.pending;
    if (!resolution.disaster) return;
    const pending = resolution.disaster;
    const center = tileAt(state, pending.x, pending.y) ?? state.grid.flat().find((tile) => DEVELOPED.has(tile.building));
    if (pending.scaleKey === "large") {
      state.largeDisasterFormed = true;
      state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
    }
    if (center) {
      const result = triggerDisaster(
      state,
      pending.key,
      center,
      SCALES.find((scale) => scale.key === pending.scaleKey) ?? SCALES[1],
      pending.eventDamageMultiplier ?? 1,
      pending.forcedByQuietSeasons,
      pending.variantKey,
      );
      applyPrimarySlopeInstability(state, result);
      maybeTriggerChainDisaster(state, result);
    }
    return;
  }
  const developed = state.grid.flat().filter((tile) => DEVELOPED.has(tile.building) && tile.hp > 0);
  const recordQuietSeason = () => {
    state.disasterQuietSeasons = clamp(
      state.disasterQuietSeasons + 1,
      0,
      RULES.disaster.quietSeasonGuaranteeAfter,
    );
    state.stats.maximumQuietSeasons = Math.max(state.stats.maximumQuietSeasons, state.disasterQuietSeasons);
  };
  if (!developed.length) { recordQuietSeason(); return; }
  const forcedByQuietSeasons = state.disasterQuietSeasons >= RULES.disaster.quietSeasonGuaranteeAfter;
  const collectHazards = (ignoreThreshold = false) => [...Object.keys(RISK_KEY).filter((key) => key !== "flood"), "rain"].map((key) => {
    if (key === "rain") return { key, candidates: developed.map((tile) => ({ tile, chance: 1 })), chance: ignoreThreshold ? 0 : RULES.disaster.rain.seasonalChance[(state.turn - 1) % 4] };
    const definition = RULES.disaster.hazards[key];
    const seasonMultiplier = RULES.disaster.seasonMultipliers[(state.turn - 1) % 4]?.[key] ?? 1;
    const candidates = developed
      .filter((tile) => {
        if (key === "rockfall" && !RULES.disaster.rockfall.eligibleTerrains.includes(tile.terrain)) return false;
        return ignoreThreshold
          ? disasterRisk(state, tile, key) > 0
          : disasterRisk(state, tile, key) > definition.threshold;
      })
      .map((tile) => ({ tile, chance: disasterRisk(state, tile, key) * definition.coefficient * seasonMultiplier }));
    let chance = MATH.cityHazardChance(candidates.map((candidate) => candidate.chance));
    if (key === "landslide" && candidates.length) chance = clamp(chance + MATH.landslideInstabilityChanceBonus(state.slopeInstability), 0, 1);
    return { key, candidates, chance };
  }).filter((hazard) => hazard.chance > 0);
  let hazards = collectHazards();
  if (forcedByQuietSeasons) hazards = collectHazards(true);
  if (!hazards.length) {
    recordQuietSeason();
    return;
  }
  const baseChance = MATH.combinedDisasterChance(hazards.map((hazard) => hazard.chance));
  const seasonChance = MATH.adjustedDisasterChance(baseChance, state.disasterQuietSeasons);
  if (!forcedByQuietSeasons && state.random.next() >= seasonChance) {
    recordQuietSeason();
    return;
  }
  const hazard = weightedChoice(state, hazards, (item) => item.chance);
  const center = weightedChoice(state, hazard.candidates, (item) => item.chance).tile;
  const scale = hazard.key === "rain"
    ? SCALES.find((item) => item.key === MATH.chooseRainScale(state.random.next())) ?? SCALES[0]
    : chooseScale(state, hazard.key, center, forcedByQuietSeasons);
  const variant = MATH.chooseDisasterVariant(hazard.key, state.random.next(), forcedByQuietSeasons);
  if (hazard.key !== "rain") state.disasterQuietSeasons = 0;
  if (hazard.key !== "rain" && scale.key === "large") {
    state.largeDisasterFormed = true;
    state.majorDisasterPressure = RULES.majorDisasterPressure.activationValue;
  }
  if (hazard.key === "rain") {
    const rule = RULES.responses.disaster.rain;
    const active = state.strategy.responseStyle !== "free"
      && (state.strategy.responseStyle === "active" || state.money - rule.cost >= state.strategy.reserve);
    if (active) {
      state.stats.activeDisasterResponses += 1;
      if (state.money >= rule.cost) state.money -= rule.cost;
      else { state.fiscal = Math.round(clamp(state.fiscal + rule.fallback.amount, 0, 100)); state.stats.fallbackPayments += 1; }
    }
    recordRain(state, scale.key);
    const chained = maybeTriggerChainDisaster(state, { key: "rain", scaleKey: scale.key, results: developed.map(({ x, y }) => ({ x, y })) }, active ? rule.multipliers : null);
    if (chained) state.disasterQuietSeasons = 0;
    else recordQuietSeason();
    return;
  }
  const result = triggerDisaster(state, hazard.key, center, scale, 1, forcedByQuietSeasons, variant?.key);
  applyPrimarySlopeInstability(state, result);
  maybeTriggerChainDisaster(state, result);
}

function ending(state) {
  return MATH.evaluateEnding({
    population: state.population,
    fiscal: state.fiscal,
    money: state.money,
    safetyScore: score(state.safety),
    environmentScore: score(state.environment),
    environmentalCrisisSeasons: state.environmentalCrisisSeasons,
    satisfactionScore: score(state.satisfaction),
    turn: state.turn,
  });
}

function settleSeason(state) {
  state.largeDisasterFormed = false;
  state.stats.seasonsPlayedBySeason[SEASON_KEYS[(state.turn - 1) % 4]] += 1;
  calculateMetrics(state);
  evaluateSeasonMissions(state);
  if (state.responseFallback) {
    if (state.responseFallback.metric === "fiscal") state.fiscal = Math.round(clamp(state.fiscal + state.responseFallback.amount, 0, 100));
    if (state.responseFallback.metric === "satisfaction") adjustUnitMetric(state, "satisfaction", state.responseFallback.amount);
    state.responseFallback = null;
  }
  state.money = Math.round(clamp(
    state.money + MATH.startupTreasuryGrant(state.turn, state.money),
    0,
    100,
  ));
  applyBuildingEffects(state);
  applyRuinNeighborhoodPenalty(state);
  evaluateSeasonMissions(state);
  applyMetricDelta(state, state.eventMetricDelta);
  evaluateSeasonMissions(state);
  applyConversions(state);
  evaluateSeasonMissions(state);
  if (state.population >= 100 && state.stats.firstPopulationCapTurn === null) {
    state.stats.firstPopulationCapTurn = state.turn;
  }
  const lowTreasuryGrant = MATH.lowTreasuryActionGrant(state.turn, state.money);
  state.money = Math.round(clamp(state.money + lowTreasuryGrant, 0, 100));
  state.stats.lowTreasuryGrantTotal += lowTreasuryGrant;
  evaluateDisaster(state);
  evaluateSeasonMissions(state);
  applyPopulationPressurePenalty(state);
  updateMajorPressure(state);
  evaluateSeasonMissions(state, { settlement: true });
  state.environmentalCrisisSeasons = MATH.updateEnvironmentalCrisis(
    score(state.environment),
    state.environmentalCrisisSeasons,
  ).lowSeasons;
  state.stats.turnsPlayed += 1;
  state.stats.moneyMin = Math.min(state.stats.moneyMin, state.money);
  if (state.stats.turnsPlayed <= 3) {
    state.stats.moneyFirstThreeMin = Math.min(state.stats.moneyFirstThreeMin, state.money);
  }
  if (state.stats.turnsPlayed === 3) state.stats.moneyAfterThree = state.money;
  state.turn += 1;
}

export function simulateGame(strategyKey, seed) {
  const strategy = STRATEGIES.find((item) => item.key === strategyKey);
  if (!strategy) throw new Error(`未知策略：${strategyKey}`);
  const state = newState(MATH.normalizeSeed(seed), strategy);
  startSeasonMissions(state);
  let result = ending(state);
  while (!result.ended) {
    takeStrategyActions(state);
    evaluateSeasonMissions(state);
    settleSeason(state);
    result = ending(state);
    if (result.ended && !result.won && state.largeDisasterFormed) state.stats.endedAfterLargeDisaster = true;
    if (!result.ended) {
      startSeasonEvent(state);
      startSeasonMissions(state);
    }
  }
  return {
    strategy: strategy.key,
    seed: MATH.scenarioCode(seed),
    won: result.won,
    reason: result.reason,
    turns: state.stats.turnsPlayed,
    final: {
      satisfaction: score(state.satisfaction),
      safety: score(state.safety),
      environment: score(state.environment),
      population: state.population,
      fiscal: state.fiscal,
      money: state.money,
    },
    stats: state.stats,
  };
}

function percentile(sorted, fraction) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
}

export function runStrategySimulation({ runs = 5000, baseSeed = 0x524C5031 } = {}) {
  const results = STRATEGIES.map((strategy, strategyIndex) => {
    const games = [];
    for (let index = 0; index < runs; index += 1) {
      games.push(simulateGame(strategy.key, (baseSeed + index * 2654435761 + strategyIndex * 2246822519) >>> 0));
    }
    const satisfaction = games.map((game) => game.final.satisfaction).sort((a, b) => a - b);
    const failures = games.reduce((counts, game) => {
      if (!game.won) counts[game.reason] = (counts[game.reason] ?? 0) + 1;
      return counts;
    }, {});
    const sum = (selector) => games.reduce((total, game) => total + selector(game), 0);
    const seasonalDisasterRates = Object.fromEntries(SEASON_KEYS.map((season) => {
      const seasonsPlayed = sum((game) => game.stats.seasonsPlayedBySeason[season] ?? 0);
      const byType = Object.fromEntries([...Object.keys(RISK_KEY), "rain"].map((key) => [
        key,
        seasonsPlayed ? sum((game) => game.stats.disasterBySeasonType[season]?.[key] ?? 0) / seasonsPlayed : 0,
      ]));
      return [season, {
        ...byType,
        any: Object.values(byType).reduce((total, value) => total + value, 0),
      }];
    }));
    return {
      key: strategy.key,
      label: strategy.label,
      runs,
      wins: games.filter((game) => game.won).length,
      winRate: games.filter((game) => game.won).length / runs,
      averageFinalPopulation: sum((game) => game.final.population) / runs,
      populationCapRate: games.filter((game) => game.stats.firstPopulationCapTurn !== null).length / runs,
      earlyPopulationCapRate: games.filter((game) => game.stats.firstPopulationCapTurn !== null && game.stats.firstPopulationCapTurn <= 12).length / runs,
      averageSatisfaction: sum((game) => game.final.satisfaction) / runs,
      satisfactionP10: percentile(satisfaction, 0.1),
      satisfactionP50: percentile(satisfaction, 0.5),
      satisfactionP90: percentile(satisfaction, 0.9),
      immediateFailureRate: games.filter((game) => !game.won && !game.reason.startsWith("satisfaction")).length / runs,
      averageBuilds: sum((game) => game.stats.builds) / runs,
      averageFacilityBuilds: Object.fromEntries([...FACILITIES].map((building) => [
        building,
        sum((game) => game.stats.buildsByType[building] ?? 0) / runs,
      ])),
      averageSurveys: sum((game) => game.stats.surveys) / runs,
      averageRepairs: sum((game) => game.stats.repairs) / runs,
      averageCleanups: sum((game) => game.stats.cleanups) / runs,
      averageUpgrades: sum((game) => game.stats.upgrades) / runs,
      averageSeasonMissionsOffered: sum((game) => game.stats.seasonMissionsOffered) / runs,
      averageSeasonMissionsCompleted: sum((game) => game.stats.seasonMissionsCompleted) / runs,
      averageSeasonMissionActionsOffered: sum((game) => game.stats.seasonMissionActionsOffered) / runs,
      averageSeasonMissionMetricsOffered: sum((game) => game.stats.seasonMissionMetricsOffered) / runs,
      averageSeasonRecoveryMissionsOffered: sum((game) => game.stats.seasonRecoveryMissionsOffered) / runs,
      seasonRecoveryMissionCompletionRate: sum((game) => game.stats.seasonRecoveryMissionsCompleted)
        / Math.max(1, sum((game) => game.stats.seasonRecoveryMissionsOffered)),
      seasonMissionCompletionRate: sum((game) => game.stats.seasonMissionsCompleted)
        / Math.max(1, sum((game) => game.stats.seasonMissionsOffered)),
      averageSeasonMissionRewardMoney: sum((game) => game.stats.seasonMissionRewardMoney) / runs,
      averageEvents: sum((game) => game.stats.events) / runs,
      averageMonitoringAnalysisEvents: sum((game) => game.stats.monitoringAnalysisEvents) / runs,
      averageActiveEventResponses: sum((game) => game.stats.activeEventResponses) / runs,
      averageActiveDisasterResponses: sum((game) => game.stats.activeDisasterResponses) / runs,
      averageFallbackPayments: sum((game) => game.stats.fallbackPayments) / runs,
      averageTurns: sum((game) => game.turns) / runs,
      averageMaintenance: sum((game) => game.stats.maintenance) / runs,
      averageDisasters: sum((game) => game.stats.disasters) / runs,
      averageForcedDisasters: sum((game) => game.stats.forcedDisasters) / runs,
      averageMaximumQuietSeasons: sum((game) => game.stats.maximumQuietSeasons) / runs,
      averageDisasterByType: Object.fromEntries([...Object.keys(RISK_KEY), "rain"].map((key) => [
        key,
        sum((game) => game.stats.disasterByType[key] ?? 0) / runs,
      ])),
      averageDisasterByScale: Object.fromEntries(["small", "medium", "large"].map((key) => [
        key,
        sum((game) => game.stats.disasterByScale[key] ?? 0) / runs,
      ])),
      averageDisasterByVariant: Object.fromEntries(["deep", "shallow", "light", "moderate", "severe"].map((key) => [
        key,
        sum((game) => game.stats.disasterByVariant[key] ?? 0) / runs,
      ])),
      averageChainDisasters: sum((game) => game.stats.chainDisasters) / runs,
      seasonalDisasterRates,
      averageCollapsed: sum((game) => game.stats.collapsed) / runs,
      averageCollapseSatisfactionPenalty: sum((game) => game.stats.collapseSatisfactionPenalty) / runs,
      averageRuinNeighborhoodSatisfactionPenalty: sum((game) => game.stats.ruinNeighborhoodSatisfactionPenalty) / runs,
      averagePopulationPressurePenalty: sum((game) => game.stats.populationPressurePenalty) / runs,
      averageMaximumPopulationPressure: sum((game) => game.stats.maximumPopulationPressure) / runs,
      failureAfterLargeDisasterRate: games.filter((game) => game.stats.endedAfterLargeDisaster).length / runs,
      averagePopulationLoss: sum((game) => game.stats.populationLoss) / runs,
      averageDisasterBuildingImpact: Object.fromEntries(["fiscal", "population", "environment", "satisfaction"].map((metric) => [
        metric,
        sum((game) => game.stats.disasterBuildingImpact[metric] ?? 0) / runs,
      ])),
      averageMoneyFirstThreeMin: sum((game) => game.stats.moneyFirstThreeMin) / runs,
      averageMoneyAfterThree: sum((game) => game.stats.moneyAfterThree ?? game.final.money) / runs,
      averageFinalMoney: sum((game) => game.final.money) / runs,
      averageLowTreasuryGrant: sum((game) => game.stats.lowTreasuryGrantTotal) / runs,
      failures,
    };
  });
  return {
    generatedAt: new Date().toISOString(),
    rulesVersion: RULES.rulesVersion,
    runsPerStrategy: runs,
    baseSeed: MATH.scenarioCode(Number(baseSeed).toString(16)),
    results,
  };
}

export function strategyLabels() {
  return STRATEGIES.map(({ key, label }) => ({ key, label }));
}
