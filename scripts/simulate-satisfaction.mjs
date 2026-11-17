import "../web/game-rules.js";

const RULES = globalThis.ReadLandRules;
const MATH = globalThis.ReadLandMath;
const RUNS = Number(process.argv[2] ?? 50000);
const randomSource = MATH.createSeededRandom(0x52454144);
const random = () => randomSource.next();
const rand = (min, max) => min + random() * (max - min);
const randomInt = (min, max) => Math.floor(rand(min, max + 1));

const profiles = [
  {
    key: "beginner",
    label: "新手混合",
    developedRisk: [0.11, 0.25], safetyBonus: [2, 10], greenScore: [12, 22],
    environmentBonus: [4, 12], buildCount: [8, 12], satisfactionBonus: [2, 8],
    residentialCount: [2, 4], hasGreenPark: true,
    money: [20, 60], population: [55, 90], fiscal: [40, 85], seasonalSatisfaction: [0, 4], disasterMitigation: 0.9,
  },
  {
    key: "economic",
    label: "經濟優先",
    developedRisk: [0.16, 0.28], safetyBonus: [0, 4], greenScore: [8, 16],
    environmentBonus: [0, 4], buildCount: [10, 14], satisfactionBonus: [0, 3],
    residentialCount: [1, 3], hasGreenPark: false,
    money: [25, 80], population: [75, 98], fiscal: [70, 98], seasonalSatisfaction: [0, 2], disasterMitigation: 1,
  },
  {
    key: "balanced",
    label: "均衡治理",
    developedRisk: [0.1, 0.2], safetyBonus: [5, 12], greenScore: [15, 24],
    environmentBonus: [5, 12], buildCount: [9, 12], satisfactionBonus: [3, 8],
    residentialCount: [3, 5], hasGreenPark: true,
    money: [25, 65], population: [65, 92], fiscal: [55, 90], seasonalSatisfaction: [2, 6], disasterMitigation: 0.75,
  },
  {
    key: "resilience",
    label: "防災生態",
    developedRisk: [0.05, 0.14], safetyBonus: [10, 20], greenScore: [20, 30],
    environmentBonus: [14, 25], buildCount: [8, 11], satisfactionBonus: [8, 16],
    residentialCount: [2, 4], hasGreenPark: true,
    money: [18, 50], population: [60, 88], fiscal: [45, 80], seasonalSatisfaction: [3, 8], disasterMitigation: 0.55,
  },
];

function drawEventSatisfactionDelta({ profile, fiscal, environment, safety, population }) {
  const residentialCount = randomInt(...profile.residentialCount);
  const categories = [
    [0, 0, 0, 0, 1, 0],
    [0, -1, profile.hasGreenPark ? -1 : -2, 0, 0],
    [0, 2, 0, 0],
    [0, 0, 0, -1],
    [0, 0, 0, 0],
  ];
  if (MATH.isCitizenReactionEligible("housingPressure", { population, residentialCount })) {
    categories[0].push(RULES.events.housingPressure.satisfactionDelta);
  }
  if (MATH.isEnvironmentalProtestEligible(fiscal, environment)) {
    categories[1].push(RULES.events.environmentalProtest.satisfactionDelta);
  }
  if (MATH.isCitizenReactionEligible("greenCityPraise", { environment })) {
    categories[1].push(RULES.events.greenCityPraise.satisfactionDelta);
  }
  if (MATH.isCitizenReactionEligible("safetyPraise", { safety })) {
    categories[2].push(RULES.events.safetyPraise.satisfactionDelta);
  }
  if (MATH.isCitizenReactionEligible("sustainableJobs", { fiscal, environment })) {
    categories[4].push(RULES.events.sustainableJobs.satisfactionDelta);
  }
  const category = categories[randomInt(0, categories.length - 1)];
  return category[randomInt(0, category.length - 1)];
}

function simulate(profile) {
  const backgroundRisk = rand(0.09, 0.16);
  const safety = MATH.safetyValue(
    rand(...profile.developedRisk),
    backgroundRisk,
    rand(...profile.safetyBonus),
    true,
  );
  const buildCount = randomInt(...profile.buildCount);
  const environment = MATH.clamp(
    rand(...profile.greenScore) / 81 * 1.8
      - buildCount * 0.012
      + rand(...profile.environmentBonus) / 100,
    0,
    1,
  );
  const money = randomInt(...profile.money);
  const population = randomInt(...profile.population);
  const fiscal = randomInt(...profile.fiscal);
  const base = MATH.satisfactionBreakdown({
    safety,
    environment,
    money,
    fiscal,
    population,
    tileCount: 81,
    facilityBonus: rand(...profile.satisfactionBonus),
  });
  let satisfaction = base.total * 100 + rand(...profile.seasonalSatisfaction);
  satisfaction += drawEventSatisfactionDelta({
    profile,
    fiscal,
    environment: Math.round(environment * 100),
    safety: Math.round(safety * 100),
    population,
  });
  if (safety > 0.8) satisfaction += 1;
  if (safety < 0.3) satisfaction -= 2;
  if (environment < 0.2) satisfaction -= 2;
  const seasonDisasterChance = [0.2665, 0.2658, 0.2658, 0.223][randomInt(0, 3)];
  if (random() < seasonDisasterChance) satisfaction -= rand(2, 10) * profile.disasterMitigation;
  satisfaction = Math.round(MATH.clamp(satisfaction, 0, 100));
  const outcome = MATH.evaluateEnding({
    population,
    fiscal,
    money,
    safetyScore: Math.round(safety * 100),
    satisfactionScore: satisfaction,
    turn: RULES.game.maxTurn + 1,
  });
  return { satisfaction, won: outcome.won, immediateFailure: !outcome.won && !outcome.reason.startsWith("satisfaction") };
}

const results = profiles.map((profile) => {
  let wins = 0;
  let failures = 0;
  let satisfactionTotal = 0;
  const distribution = { low: 0, divided: 0, success: 0, high: 0 };
  for (let run = 0; run < RUNS; run += 1) {
    const result = simulate(profile);
    wins += Number(result.won);
    failures += Number(result.immediateFailure);
    satisfactionTotal += result.satisfaction;
    if (result.satisfaction < 50) distribution.low += 1;
    else if (result.satisfaction < RULES.game.finalSatisfactionTarget) distribution.divided += 1;
    else if (result.satisfaction < 85) distribution.success += 1;
    else distribution.high += 1;
  }
  return { profile, wins, failures, satisfactionTotal, distribution };
});

const percent = (value) => `${(value / RUNS * 100).toFixed(1)}％`;
console.log(`# 滿意度終局 Monte Carlo 模擬\n\n每種策略 ${RUNS.toLocaleString("en-US")} 局，固定亂數種子。`);
console.log(`\n| 策略 | 達標率 | 平均滿意度 | 即時失敗 | < 50 | 50～${RULES.game.finalSatisfactionTarget - 1} | ${RULES.game.finalSatisfactionTarget}～84 | ≥ 85 |`);
console.log("|---|---:|---:|---:|---:|---:|---:|---:|");
results.forEach(({ profile, wins, failures, satisfactionTotal, distribution }) => {
  console.log(`| ${profile.label} | ${percent(wins)} | ${(satisfactionTotal / RUNS).toFixed(1)} | ${percent(failures)} | ${percent(distribution.low)} | ${percent(distribution.divided)} | ${percent(distribution.success)} | ${percent(distribution.high)} |`);
});
