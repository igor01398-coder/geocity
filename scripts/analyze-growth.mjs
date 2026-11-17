import "../web/game-rules.js";

const math = globalThis.ReadLandMath;
const seasons = 20;
const developedCount = 8;
const rawBuildingGrowth = { population: 5, fiscal: 12 };

const previousRules = {
  populationFiscalRate: 0.1,
  fiscalMoneyRate: 0.08,
  baseCitySupport: 0.2,
  supportPerDevelopedTile: 0.05,
  developedTileServiceCost: 0.25,
  moneyServiceCostRate: 0.5,
  highPopulationServiceThreshold: 70,
  highPopulationServicePerPoint: 0.1,
  multiplier: (value) => Math.max(0.25, 1 - value / 140),
};

function simulatePrevious() {
  const state = { population: 50, fiscal: 50, money: 30 };
  for (let turn = 0; turn < seasons; turn += 1) {
    state.population = Math.min(100, Math.round(state.population + rawBuildingGrowth.population * previousRules.multiplier(state.population)));
    state.fiscal = Math.min(100, Math.round(state.fiscal + rawBuildingGrowth.fiscal * previousRules.multiplier(state.fiscal)));
    const support = Math.min(1, previousRules.baseCitySupport + developedCount * previousRules.supportPerDevelopedTile);
    const service = developedCount * previousRules.developedTileServiceCost
      + Math.max(0, state.population - previousRules.highPopulationServiceThreshold) * previousRules.highPopulationServicePerPoint;
    const fiscalGain = state.population * previousRules.populationFiscalRate * support * previousRules.multiplier(state.fiscal) - service;
    const moneyGain = state.fiscal * previousRules.fiscalMoneyRate * support * previousRules.multiplier(state.money) - service * previousRules.moneyServiceCostRate;
    state.fiscal = Math.max(0, Math.min(100, Math.round(state.fiscal + fiscalGain)));
    state.money = Math.max(0, Math.min(100, Math.round(state.money + moneyGain)));
  }
  return state;
}

function simulateCurrent() {
  const state = { population: 50, fiscal: 50, money: 30 };
  for (let turn = 0; turn < seasons; turn += 1) {
    state.population = Math.min(100, Math.round(state.population + math.diminishedGrowth("population", state.population, rawBuildingGrowth.population)));
    state.fiscal = Math.min(100, Math.round(state.fiscal + math.diminishedGrowth("fiscal", state.fiscal, rawBuildingGrowth.fiscal)));
    const treasury = math.treasuryIncomeBreakdown({
      fiscal: state.fiscal,
      population: state.population,
      money: state.money,
      developedCount,
    });
    state.money = Math.max(0, Math.min(100, Math.round(state.money + treasury.moneyGain)));
  }
  return state;
}

console.log("固定 8 個有效建築，每季原始人口 +5、財政 +12，無事件與災害：");
console.log("舊公式 20 季：", simulatePrevious());
console.log("新公式 20 季：", simulateCurrent());
