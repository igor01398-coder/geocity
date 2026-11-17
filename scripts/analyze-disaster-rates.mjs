import "../web/game-rules.js";

const RULES = globalThis.ReadLandRules;
const MATH = globalThis.ReadLandMath;
const RUNS = Number(process.argv[2] ?? 50000);
const GRID_W = RULES.grid.width;
const GRID_H = RULES.grid.height;
const seasons = [
  { label: "春", index: 0 },
  { label: "夏", index: 1 },
  { label: "秋", index: 2 },
  { label: "冬", index: 3 },
];
const hazardKeys = ["earthquake", "landslide", "rockfall", "rain", "flood", "typhoon"];
const riskKeys = { earthquake: "fault", landslide: "landslide", rockfall: "landslide", flood: "flood", typhoon: "stormSurge" };

function makeRandom(seed) {
  const source = MATH.createSeededRandom(seed);
  const random = () => source.next();
  const rand = (min, max) => min + random() * (max - min);
  return { random, rand };
}

function key(x, y) {
  return `${x},${y}`;
}

function createRiverPath(config, random, rand) {
  const cells = new Set();
  const coastX = config.coastSide === "right" ? GRID_W - config.coastWidth : config.coastWidth - 1;
  let x = config.coastSide === "right" ? Math.floor(rand(1, 4)) : Math.floor(rand(GRID_W - 4, GRID_W - 1));
  let y = Math.floor(rand(1, GRID_H - 2));
  const targetY = Math.floor(rand(3, GRID_H - 3));
  cells.add(key(x, y));
  for (let guard = 0; (x !== coastX || y !== targetY) && guard < GRID_W * GRID_H; guard += 1) {
    const towardCoast = config.coastSide === "right"
      ? x < coastX && (random() < 0.62 || y === targetY)
      : x > coastX && (random() < 0.62 || y === targetY);
    if (towardCoast) x += config.coastSide === "right" ? 1 : -1;
    else if (y !== targetY) y += Math.sign(targetY - y);
    else x += config.coastSide === "right" ? 1 : -1;
    cells.add(key(x, y));
    const canBend = config.coastSide === "right" ? x < coastX : x > coastX;
    if (random() < 0.25 && canBend) {
      const bendY = MATH.clamp(y + (random() < 0.5 ? -1 : 1), 0, GRID_H - 1);
      cells.add(key(x, bendY));
      y = bendY;
    }
  }
  cells.add(key(coastX, targetY));
  return cells;
}

function generateMap(seed) {
  const { random, rand } = makeRandom(seed);
  const config = {
    coastSide: seed % 2 === 0 ? "right" : "left",
    coastWidth: random() < 0.55 ? 1 : 2,
    phaseX: (seed % 7) * 0.41 + rand(-0.2, 0.2),
    phaseY: (seed % 5) * 0.53 + rand(-0.2, 0.2),
    mountainBias: (seed % 3 - 1) * 0.06,
  };
  const river = createRiverPath(config, random, rand);
  const faultOffset = rand(-2, 3);
  const faultSlope = random() < 0.5 ? rand(0.45, 0.9) : rand(-0.9, -0.45);
  const tiles = [];
  const riverPoints = [...river].map((value) => value.split(",").map(Number));
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      let terrain = "plain";
      const elevation = (Math.sin(x * 0.75 + config.phaseX) + Math.cos(y * 0.9 + config.phaseY)
        + Math.sin((x + y) * 0.35 + seed) + rand(-0.75, 0.75)) / 4 + config.mountainBias;
      if (river.has(key(x, y))) terrain = "river";
      else if (config.coastSide === "right" && x >= GRID_W - config.coastWidth) terrain = "coast";
      else if (config.coastSide === "left" && x < config.coastWidth) terrain = "coast";
      else if (elevation > 0.48) terrain = "mountain";
      else if (elevation > 0.12) terrain = "hill";
      const riverDistance = Math.min(...riverPoints.map(([rx, ry]) => Math.abs(x - rx) + Math.abs(y - ry)));
      const faultDistance = Math.abs(y - (faultSlope * x + faultOffset + 5));
      tiles.push({
        terrain,
        risks: {
          landslide: terrain === "mountain" ? rand(0.65, 0.95) : terrain === "hill" ? rand(0.25, 0.55) : rand(0, 0.12),
          flood: terrain === "river" ? 0.95 : MATH.clamp(0.82 - riverDistance * 0.18 + rand(-0.05, 0.08), 0, 0.85),
          fault: faultDistance <= 1.4 ? MATH.clamp(0.95 - faultDistance * 0.22, 0.48, 0.95) : rand(0, 0.12),
          liquefaction: terrain === "plain" && random() < 0.22 ? rand(0.3, 0.62) : rand(0, 0.12),
          stormSurge: terrain === "coast" ? rand(0.55, 0.92)
            : (config.coastSide === "right" ? x >= GRID_W - config.coastWidth - 1 : x <= config.coastWidth)
              ? rand(0.25, 0.45) : 0,
        },
      });
    }
  }
  const selector = MATH.createSeededRandom(seed ^ 0x9E3779B9);
  return tiles
    .filter((tile) => tile.terrain !== "river" && tile.terrain !== "mountain")
    .map((tile) => ({ tile, order: selector.next() }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.tile);
}

function cityRates(tiles, season) {
  const hazardRates = Object.fromEntries(hazardKeys.filter((key) => key !== "flood").map((hazardKey) => {
    if (hazardKey === "rain") return [hazardKey, tiles.length ? RULES.disaster.rain.seasonalChance[season.index] : 0];
    const hazard = RULES.disaster.hazards[hazardKey];
    const chances = tiles
      .filter((tile) => hazardKey !== "rockfall" || RULES.disaster.rockfall.eligibleTerrains.includes(tile.terrain))
      .map((tile) => MATH.regionalDisasterRisk(hazardKey, tile.terrain, tile.risks[riskKeys[hazardKey]]))
      .filter((risk) => risk > hazard.threshold)
      .map((risk) => risk * hazard.coefficient * (RULES.disaster.seasonMultipliers[season.index]?.[hazardKey] ?? 1));
    return [hazardKey, MATH.cityHazardChance(chances)];
  }));
  const total = MATH.combinedDisasterChance(Object.values(hazardRates));
  const weight = Object.values(hazardRates).reduce((sum, value) => sum + value, 0);
  const selected = Object.fromEntries(hazardKeys.map((keyName) => [keyName, keyName === "flood" ? 0 : weight ? total * hazardRates[keyName] / weight : 0]));
  const highestFloodRisk = Math.max(0, ...tiles.map((tile) => tile.risks.flood));
  const rainFloodChance = 0.55 * MATH.secondaryFloodChance(highestFloodRisk, "small")
    + 0.35 * MATH.secondaryFloodChance(highestFloodRisk, "medium")
    + 0.10 * MATH.secondaryFloodChance(highestFloodRisk, "large");
  const typhoonFloodChance = 0.45 * MATH.secondaryFloodChance(highestFloodRisk, "small", "light")
    + 0.40 * MATH.secondaryFloodChance(highestFloodRisk, "medium", "moderate")
    + 0.15 * MATH.secondaryFloodChance(highestFloodRisk, "large", "severe");
  selected.flood = selected.rain * rainFloodChance + selected.typhoon * typhoonFloodChance;
  return { total, selected };
}

function percent(value) {
  return `${(value * 100).toFixed(2)}％`;
}

const developmentCounts = [3, 10, 20];
const totals = Object.fromEntries(developmentCounts.map((count) => [count, Object.fromEntries(seasons.map((season) => [season.label, { total: 0, selected: Object.fromEntries(hazardKeys.map((keyName) => [keyName, 0])) }]))]));

for (let run = 1; run <= RUNS; run += 1) {
  const map = generateMap(run);
  developmentCounts.forEach((count) => {
    seasons.forEach((season) => {
      const rates = cityRates(map.slice(0, count), season);
      totals[count][season.label].total += rates.total;
      hazardKeys.forEach((hazardKey) => { totals[count][season.label].selected[hazardKey] += rates.selected[hazardKey]; });
    });
  });
}

console.log(`# 災害發生率模擬\n\n固定種子地圖 ${RUNS.toLocaleString("en-US")} 張；基準為隨機選取可開發地塊、無防災設施。`);
console.log("\n## 基準城市：10 個開發地塊\n");
console.log("| 季節 | 地震 | 土石流 | 落石 | 豪雨 | 次生洪水估計 | 颱風 | 任一主要災害 |");
console.log("|---|---:|---:|---:|---:|---:|---:|---:|");
seasons.forEach((season) => {
  const result = totals[10][season.label];
  console.log(`| ${season.label} | ${percent(result.selected.earthquake / RUNS)} | ${percent(result.selected.landslide / RUNS)} | ${percent(result.selected.rockfall / RUNS)} | ${percent(result.selected.rain / RUNS)} | ${percent(result.selected.flood / RUNS)} | ${percent(result.selected.typhoon / RUNS)} | ${percent(result.total / RUNS)} |`);
});
console.log("\n## 開發數量敏感度：任一災害\n");
console.log("| 開發地塊 | 春 | 夏 | 秋 | 冬 |");
console.log("|---:|---:|---:|---:|---:|");
developmentCounts.forEach((count) => {
  console.log(`| ${count} | ${seasons.map((season) => percent(totals[count][season.label].total / RUNS)).join(" | ")} |`);
});
