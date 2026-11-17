(function exposeReadLandRules(global) {
  const rules = {
    rulesVersion: "2026-11-12.2",
    saveVersion: 1,
    grid: { width: 9, height: 9 },
    game: {
      maxTurn: 20,
      finalSatisfactionTarget: 80,
      targetWinRate: [0.4, 0.6],
      populationFailureThreshold: 0,
      fiscalFailureThreshold: 10,
      moneyFailureThreshold: 0,
      safetyFailureThreshold: 0,
      environmentFailureThreshold: 10,
      environmentFailureConsecutiveSeasons: 2,
      failureWarningThresholds: {
        population: 15,
        fiscal: 20,
        money: 5,
        safety: 15,
        environment: 20,
      },
      metricConversionThresholds: {
        safetyBenefit: 80,
        safetyPenalty: 30,
        environmentBenefit: 80,
        environmentPenalty: 20,
        satisfactionGrowth: 80,
        satisfactionDecline: 40,
      },
    },
    safety: { developedWeight: 0.8, backgroundWeight: 0.2, riskMultiplier: 2.3 },
    economy: {
      fiscalMoneyRate: 0.08,
      populationMoneyRate: 0.02,
      constructionCostMultiplier: 0.85,
      baseCitySupport: 0.18,
      supportPerDevelopedTile: 0.045,
      developedTileServiceCost: 0.3,
      moneyServiceCostRate: 0.55,
      highPopulationServiceThreshold: 70,
      highPopulationServicePerPoint: 0.12,
      prosperitySatisfactionStart: 40,
      prosperitySatisfactionPerPoint: 0.006,
      prosperitySatisfactionMaximum: 0.3,
      startupGrantTurns: 4,
      startupGrantPerTurn: 1,
      lowTreasuryGrantThreshold: 12,
      lowTreasuryGrantPerTurn: 2,
      growth: {
        population: { saturationPoint: 105, minimum: 0.08 },
        fiscal: { saturationPoint: 115, minimum: 0.12 },
        money: { saturationPoint: 110, minimum: 0.1 },
      },
    },
    population: {
      initialValue: 50,
      localizedBuildings: ["residential", "commercial", "industrial", "tourism"],
      initialDistributionWeights: { residential: 2, commercial: 1, industrial: 1, tourism: 1 },
      collapseRelocationDurabilityExponent: 2,
      capacityByBuilding: { residential: 40, commercial: 24, industrial: 20, tourism: 20 },
      capacityDurabilityFloor: 0.5,
      pressurePopulationPerSatisfactionPenalty: 10,
      pressureSatisfactionPenaltyMaximum: 3,
    },
    upgrades: {
      unlockTurn: 9,
      supportedBuildings: ["residential", "commercial", "industrial", "tourism"],
      effectMultipliers: { 1: 1, 2: 1.3, 3: 1.6 },
      costs: {
        residential: { 2: 2, 3: 3 },
        commercial: { 2: 3, 3: 4 },
        industrial: { 2: 4, 3: 6 },
        tourism: { 2: 4, 3: 5 },
      },
    },
    majorDisasterPressure: {
      unlockTurn: 9,
      activationValue: 10,
      baseIncrease: 6,
      exposedUpgradeIncrease: 2,
      exposedUpgradeIncreaseMaximum: 6,
      highRiskThreshold: 0.6,
      largeChancePerPoint: 0.0025,
      largeChanceMaximum: 0.4,
      levels: [
        { maximum: 34, key: "steady", label: "平穩" },
        { maximum: 64, key: "rising", label: "升高" },
        { maximum: 84, key: "high", label: "高度警戒" },
        { maximum: 100, key: "critical", label: "重大危機" },
      ],
    },
    seasonMissions: {
      count: 3,
      rewardMoney: 2,
      metricIncrements: {
        money: 3,
        fiscal: 3,
        population: 2,
        safety: 2,
        environment: 2,
        satisfaction: 2,
      },
      actionTargets: {
        build: 1,
        survey: 1,
        disasterRepair: 1,
        disasterCleanup: 1,
      },
      actionRewards: {
        disasterRepair: 3,
        disasterCleanup: 2,
      },
      recoveryActions: ["disasterRepair", "disasterCleanup"],
      maximum: 100,
      maintainMaximumAtSettlement: true,
    },
    satisfaction: {
      safetyWeight: 0.3,
      environmentWeight: 0.15,
      reserveThreshold: 30,
      healthyReserveBonus: 0.2,
      lowReserveBonus: 0.08,
      servicePopulationDivisor: 6,
      serviceMaximum: 0.2,
    },
    maintenance: { base: 0.5, overlap: 0.25, maximum: 2 },
    monitoringStation: { recordRadius: 1 },
    ruins: {
      cleanupCost: 1,
      collapseSatisfactionPenaltyPerBuilding: 2,
      collapseSatisfactionPenaltyMaximum: 6,
      adjacentBuildingSatisfactionPenalty: 0.5,
      neighborhoodSatisfactionPenaltyMaximum: 3,
    },
    survey: {
      small: { cost: 1 },
      medium: { cost: 3 },
      large: { cost: 6 },
      full: { cost: 12, unlockTurn: 9 },
    },
    story: {
      roles: {
        construction: { label: "建設顧問" },
        geology: { label: "地質顧問" },
        citizen: { label: "市民代表" },
      },
      chapters: [
        {
          year: 1,
          title: "接手這座城市",
          lines: [
            {
              key: "openingCitizenLife",
              role: "citizen",
              title: "市民的期待",
              text: "市長，我們不需要一座完美的城市，只希望下班能平安回家、下雨時不用害怕，孩子長大後還願意留在這裡。",
              startupText: "市長，我們只希望下班能平安回家、下雨時不用害怕，孩子長大後仍願意留在這裡。",
            },
            {
              key: "openingLand",
              role: "geology",
              title: "腳下的城市",
              text: "眼前這張地圖不只是土地。每一格都有居民的生活，也有尚未被看見的風險。接下來五年，城市會成為什麼樣子，就交給您了。",
              startupText: "每一格土地都承載居民生活，也藏著尚未被看見的風險。接下來五年，城市就交給您了。",
            },
            { key: "openingGoal", role: "citizen", title: "任期目標", dynamic: "openingGoal" },
            {
              key: "openingDevelopmentFailure",
              role: "construction",
              title: "提前失敗｜城市運作",
              dynamic: "openingDevelopmentFailure",
              startupText: "人口降至 0，或財政低於 10 且金幣為 0，任期會立即結束。",
            },
            {
              key: "openingRiskFailure",
              role: "geology",
              title: "提前失敗｜防災與生態",
              dynamic: "openingRiskFailure",
              startupText: "安全降至 0，或生態值連續 2 季低於 10，任期會立即結束。",
            },
            { role: "construction", title: "初始資源", dynamic: "openingResources" },
            { role: "citizen", title: "開始任期", text: "我們期待城市有工作、有生活，也希望每一次建設都讓家園更安全。接下來，請從理解土地與安排城市發展開始這段任期。" },
          ],
        },
      ],
    },
    events: {
      buildingRequirements: {
        "外來種入侵": { building: "ecoPark", minimumActive: 1 },
        "都市更新": { countKey: "damagedResidential", minimumActive: 1 },
      },
      metricRequirements: {
        "永續城市補助": {
          all: [
            { metric: "environment", greaterThan: 70 },
            { metric: "money", maximum: 99 },
          ],
        },
        "防災評鑑": {
          all: [
            { metric: "safety", greaterThan: 70 },
            { metric: "fiscal", maximum: 99 },
          ],
        },
      },
      triggerDescriptions: {
        "居住壓力": "人口達 80，且有效住宅區不超過 2 棟。",
        "外來種入侵": "至少有 1 座有效生態保護區。",
        "環境抗議": "財政達 80，且生態值低於 30。",
        "綠色城市好評": "生態值達 75。",
        "監測資料分析": "至少有 1 座有效監測站，且已有區域災害或豪雨觀測紀錄。",
        "安全城市肯定": "安全達 80。",
        "永續城市補助": "生態值高於 70，且金幣尚未達 100。",
        "防災評鑑": "安全高於 70，且財政尚未達 100。",
        "都市更新": "至少有 1 棟尚未倒塌且耐久低於 100 的住宅區。",
        "永續就業信心": "財政達 75，且生態值達 40。",
      },
      environmentalProtest: { fiscalMinimum: 80, environmentMaximum: 30, satisfactionDelta: -4 },
      greenCityPraise: { environmentMinimum: 75, satisfactionDelta: 3 },
      safetyPraise: { safetyMinimum: 80, satisfactionDelta: 2 },
      housingPressure: { populationMinimum: 80, residentialMaximum: 2, satisfactionDelta: -3 },
      sustainableJobs: { fiscalMinimum: 75, environmentMinimum: 40, satisfactionDelta: 2 },
      geographicBuildingEffects: {
        "生態復育成功": {
          ecoPark: { environment: 1 },
          tourism: { satisfaction: 1 },
        },
        "空氣污染": {
          residential: { satisfaction: -1 },
          commercial: { satisfaction: -1 },
          tourism: { fiscal: -1 },
        },
        "熱浪": {
          residential: { satisfaction: -1 },
          commercial: { population: -1 },
        },
        "河川污染": {
          tourism: { fiscal: -1 },
          ecoPark: { environment: -1 },
        },
      },
    },
    responses: {
      phases: ["event", "planning", "response", "settlement"],
      event: {
        "生態復育成功": { activeLabel: "擴大復育範圍", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { metricDelta: { environment: 7 }, buildingMetricBonusMultiplier: 1.5 } },
        "空氣污染": { activeLabel: "啟動污染管制", cost: 3, fallback: { metric: "fiscal", amount: -3 }, effect: { negativeMetricMultiplier: 0.6, negativeBuildingBonusMultiplier: 0.6 } },
        "熱浪": { activeLabel: "開放避暑據點", cost: 2, fallback: { metric: "satisfaction", amount: -2 }, effect: { negativeMetricMultiplier: 0.6, negativeBuildingBonusMultiplier: 0.6 } },
        "河川污染": { activeLabel: "緊急河川整治", cost: 3, fallback: { metric: "fiscal", amount: -3 }, effect: { negativeMetricMultiplier: 0.6, negativeBuildingBonusMultiplier: 0.6 } },
        "外來種入侵": { activeLabel: "執行移除計畫", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { buildingEffectMultiplier: { ecoPark: 0.7 } } },
        "環境抗議": { activeLabel: "公開改善計畫", cost: 2, fallback: { metric: "fiscal", amount: -3 }, effect: { metricDelta: { satisfaction: -2 } } },
        "綠色城市好評": { activeLabel: "擴大永續倡議", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { metricDelta: { satisfaction: 4 }, buildingFiscalBonus: { tourism: 1 } } },
        "防災演練": { activeLabel: "擴大跨區演練", cost: 2, fallback: { metric: "satisfaction", amount: -1 }, effect: { metricDelta: { safety: 4 }, disasterPopulationLossMultiplier: 0.75 } },
        "防災教育推廣": { activeLabel: "深入社區宣導", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { metricDelta: { safety: 3, satisfaction: 3 } } },
        "中央補助": { activeLabel: "加入地方配套", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { freeBuildOptions: ["shelter", "retainingWall", "detentionBasin", "monitoringStation", "greenPark"], waiveNewFacilityMaintenance: true } },
        "監測資料分析": { activeLabel: "公開區域災害報告", cost: 2, fallback: { metric: "fiscal", amount: -2 }, effect: { metricDelta: { safety: 3, satisfaction: 1 } } },
        "安全城市肯定": { activeLabel: "公開治理成果", cost: 1, fallback: { metric: "fiscal", amount: -1 }, effect: { metricDelta: { satisfaction: 3 } } },
      },
      disaster: {
        rain: { activeLabel: "預先疏通排水與巡查坡地", cost: 2, fallback: { metric: "fiscal", amount: -2 }, timing: "災前部署", multipliers: { building: 0.8, population: 0.8, satisfaction: 0.8 } },
        typhoon: { activeLabel: "停班撤離與設施加固", cost: 3, fallback: { metric: "satisfaction", amount: -2 }, timing: "災前部署", multipliers: { building: 0.65, population: 0.65, satisfaction: 0.65 } },
        flood: { activeLabel: "啟動抽排與交通管制", cost: 3, fallback: { metric: "satisfaction", amount: -2 }, timing: "災前部署", multipliers: { building: 0.65, population: 0.7, satisfaction: 0.7 } },
        earthquake: { activeLabel: "跨區搜救與臨時安置", cost: 3, fallback: { metric: "fiscal", amount: -3 }, timing: "震後應變", multipliers: { building: 1, population: 0.65, satisfaction: 0.65 } },
        rockfall: { activeLabel: "緊急封鎖與傷患救援", cost: 2, fallback: { metric: "fiscal", amount: -2 }, timing: "災後應變", multipliers: { building: 1, population: 0.75, satisfaction: 0.75 } },
        landslideEarly: { activeLabel: "坡地撤離與封鎖", cost: 2, fallback: { metric: "satisfaction", amount: -2 }, timing: "災前部署", multipliers: { building: 0.7, population: 0.65, satisfaction: 0.65 } },
        landslideLate: { activeLabel: "緊急封鎖搜救", cost: 3, fallback: { metric: "fiscal", amount: -3 }, timing: "災後應變", multipliers: { building: 1, population: 0.65, satisfaction: 0.65 } },
      },
      disasterVariants: {
        deep: { cost: 2, fallback: { metric: "fiscal", amount: -2 }, multipliers: { building: 1, population: 0.7, satisfaction: 0.7 } },
        shallow: { cost: 4, fallback: { metric: "fiscal", amount: -4 }, multipliers: { building: 1, population: 0.55, satisfaction: 0.55 } },
        light: { cost: 2, fallback: { metric: "satisfaction", amount: -1 }, multipliers: { building: 0.7, population: 0.7, satisfaction: 0.7 } },
        moderate: { cost: 3, fallback: { metric: "satisfaction", amount: -2 }, multipliers: { building: 0.65, population: 0.65, satisfaction: 0.65 } },
        severe: { cost: 4, fallback: { metric: "satisfaction", amount: -3 }, multipliers: { building: 0.55, population: 0.55, satisfaction: 0.55 } },
      },
    },
    disaster: {
      rain: { seasonalChance: [0.26, 0.18, 0.18, 0.10], scaleWeights: { small: 0.55, medium: 0.35, large: 0.10 } },
      secondaryFlood: { riskThreshold: 0.42, baseChance: 0.10, excessRiskRate: 0.70, intensityBonus: { small: 0, medium: 0.08, large: 0.16, light: 0, moderate: 0.08, severe: 0.16 }, minimumChance: 0.10, maximumChance: 0.55 },
      maximumSeasonChance: 0.78,
      legacyPendingDisasterDelay: 1,
      quietSeasonChanceBonus: 0.12,
      quietSeasonGuaranteeAfter: 3,
      chain: {
        unlockTurn: 2,
        rainUnlockTurn: 2,
        maximumPerSeason: 2,
        baseChance: 0.1,
        instabilityChanceRate: 0.003,
        riskChanceRate: 0.2,
        minimumChance: 0.25,
        maximumChance: 0.45,
        mediumScaleThreshold: 60,
        instabilityReductionAfterLandslide: 60,
      },
      slope: {
        hillTransfer: 0.75,
        mountainTransfer: 0.9,
        seasonalDecay: 25,
        nextSeasonChanceRate: 0.003,
        rainGain: { small: 25, medium: 40, large: 55 },
        typhoonGain: { light: 20, moderate: 35, severe: 50 },
        largeTyphoonBonus: 10,
        typhoonGainMaximum: 60,
      },
      scaleChance: {
        large: { base: 0.03, riskRate: 0.1, minimum: 0.05, maximum: 0.12 },
        medium: { base: 0.25, riskRate: 0.1, minimum: 0.28, maximum: 0.35 },
      },
      seasonMultipliers: [
        { landslide: 1.6 },
        { typhoon: 1.7, landslide: 1.4 },
        { typhoon: 1.7, landslide: 1.4 },
        { landslide: 1 },
      ],
      hazards: {
        earthquake: { threshold: 0.45, coefficient: 0.25 },
        landslide: { threshold: 0.25, coefficient: 0.5 },
        rockfall: { threshold: 0.35, coefficient: 0.3 },
        typhoon: { threshold: 0.45, coefficient: 0.15 },
      },
      rockfall: {
        eligibleTerrains: ["hill", "mountain"],
        fixedScale: "small",
      },
      regionalExposure: {
        earthquake: { plain: 0.48, hill: 0.5, mountain: 0.55, river: 0.5, coast: 0.48 },
        typhoon: { plain: 0.5, hill: 0.48, mountain: 0.46, river: 0.52, coast: 0.58 },
      },
      facilityMitigation: {
        damage: {
          shelter: { earthquake: 0.15, typhoon: 0.08 },
          retainingWall: { landslide: 0.65, rockfall: 0.45 },
          detentionBasin: { flood: 0.75 },
          greenPark: { flood: 0.2 },
        },
        populationLoss: {
          shelter: { earthquake: 0.35, typhoon: 0.35, flood: 0.35 },
        },
        satisfactionLoss: {
          detentionBasin: { flood: 0.1 },
          greenPark: { all: 0.15 },
        },
      },
      broadImpactDisasters: ["earthquake", "typhoon"],
      impactRadius: { small: 1, medium: 2, large: 4 },
      variants: {
        earthquake: [
          { key: "deep", label: "深層地震", weight: 0.45, damageMultiplier: 0.82, populationLossMultiplier: 0.9, satisfactionLossMultiplier: 0.9, radiusAdjustment: 2, maxTilesBonus: 2 },
          { key: "shallow", label: "淺層地震", weight: 0.55, damageMultiplier: 1.15, populationLossMultiplier: 1.05, satisfactionLossMultiplier: 1.05, radiusAdjustment: 0, maxTilesBonus: 0 },
        ],
        typhoon: [
          { key: "light", label: "輕度颱風", weight: 0.45, damageMultiplier: 0.75, populationLossMultiplier: 0.85, satisfactionLossMultiplier: 0.85, radiusAdjustment: 0, maxTilesBonus: 0 },
          { key: "moderate", label: "中度颱風", weight: 0.4, damageMultiplier: 1, populationLossMultiplier: 1, satisfactionLossMultiplier: 1, radiusAdjustment: 1, maxTilesBonus: 1 },
          { key: "severe", label: "強烈颱風", weight: 0.15, damageMultiplier: 1.2, populationLossMultiplier: 1.1, satisfactionLossMultiplier: 1.1, radiusAdjustment: 2, maxTilesBonus: 2 },
        ],
      },
      quietSeasonVariant: { earthquake: "deep", typhoon: "light" },
      localizedImpactThreshold: { small: 0.35, medium: 0.25, large: 0.15 },
      broadImpactDamageFalloffPerTile: 0.18,
      broadImpactMinimumDamageMultiplier: 0.45,
      scales: [
        { key: "small", label: "小規模", maxTiles: 1, damageMultiplier: 0.5, populationLossRate: 0.15, satisfactionLossRate: 0.04 },
        { key: "medium", label: "中規模", maxTiles: 3, damageMultiplier: 1, populationLossRate: 0.14, satisfactionLossRate: 0.06 },
        { key: "large", label: "大規模", maxTiles: 5, damageMultiplier: 1.18, populationLossRate: 0.12, satisfactionLossRate: 0.07 },
      ],
      buildingTypeImpacts: {
        residential: { population: -1 },
        commercial: { fiscal: -1 },
        industrial: { fiscal: -1, environment: -1 },
        tourism: { fiscal: -1, satisfaction: -1 },
      },
    },
  };

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function allocatePopulationUnits(amount, weights = [], capacities = []) {
    const target = Math.max(0, Math.round(Number(amount) || 0));
    const normalizedWeights = weights.map((value) => Math.max(0, Number(value) || 0));
    const normalizedCapacities = normalizedWeights.map((_, index) => {
      const value = capacities[index];
      return value === undefined ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor(Number(value) || 0));
    });
    const allocation = normalizedWeights.map(() => 0);
    const maximum = normalizedCapacities.reduce((sum, value) => sum + value, 0);
    const units = Number.isFinite(maximum) ? Math.min(target, maximum) : target;

    for (let unit = 0; unit < units; unit += 1) {
      const available = normalizedWeights
        .map((weight, index) => ({ index, weight }))
        .filter(({ index }) => allocation[index] < normalizedCapacities[index]);
      if (!available.length) break;
      const weightTotal = available.reduce((sum, entry) => sum + entry.weight, 0);
      const selected = available.reduce((best, entry) => {
        const share = weightTotal > 0 ? entry.weight / weightTotal : 1 / available.length;
        const deficit = share * (unit + 1) - allocation[entry.index];
        if (!best || deficit > best.deficit) return { ...entry, deficit };
        return best;
      }, null);
      allocation[selected.index] += 1;
    }
    return allocation;
  }

  function populationRelocationWeights(durabilities = []) {
    const exponent = rules.population.collapseRelocationDurabilityExponent;
    return durabilities.map((durability) => Math.pow(clamp(Number(durability) || 0, 0, 100), exponent));
  }

  function tilePopulationCapacity(building, level = 1, durability = 100) {
    const base = rules.population.capacityByBuilding[building];
    if (!Number.isFinite(base)) return 0;
    const durabilityFactor = clamp(
      (Number(durability) || 0) / 100,
      rules.population.capacityDurabilityFloor,
      1,
    );
    return Math.max(0, Math.round(base * upgradeEffectMultiplier(level) * durabilityFactor));
  }

  function populationPressure(population = 0, capacity = 0) {
    const normalizedPopulation = Math.max(0, Math.round(Number(population) || 0));
    const normalizedCapacity = Math.max(0, Math.round(Number(capacity) || 0));
    const excess = Math.max(0, normalizedPopulation - normalizedCapacity);
    const ratio = normalizedCapacity > 0 ? excess / normalizedCapacity : excess > 0 ? 1 : 0;
    return {
      population: normalizedPopulation,
      capacity: normalizedCapacity,
      excess,
      tone: excess <= 0 ? "normal" : ratio >= 0.5 ? "high" : ratio >= 0.25 ? "medium" : "low",
    };
  }

  function populationPressureSatisfactionPenalty(totalExcess = 0) {
    const excess = Math.max(0, Math.round(Number(totalExcess) || 0));
    if (!excess) return 0;
    return Math.min(
      Math.ceil(excess / rules.population.pressurePopulationPerSatisfactionPenalty),
      rules.population.pressureSatisfactionPenaltyMaximum,
    );
  }

  function normalizeSeed(value) {
    const text = String(value ?? "").trim();
    if (/^[0-9a-f]{1,8}$/i.test(text)) return Number.parseInt(text, 16) >>> 0 || 1;
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0 || 1;
  }

  function createSeededRandom(seed) {
    let state = normalizeSeed(seed);
    return {
      next() {
        state += 0x6D2B79F5;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
      },
      getState() {
        return state >>> 0;
      },
      setState(value) {
        state = normalizeSeed(value);
      },
    };
  }

  function seasonMissionKeys(seed, turn, metrics = {}, actionAvailability = {}) {
    const metricDefinitions = rules.seasonMissions.metricIncrements;
    const actionDefinitions = rules.seasonMissions.actionTargets;
    const maximum = rules.seasonMissions.maximum;
    const count = rules.seasonMissions.count;
    const random = createSeededRandom(`${normalizeSeed(seed)}:season-missions:${Math.max(1, Math.round(Number(turn) || 1))}`);
    const shuffle = (items) => {
      const result = [...items];
      for (let index = result.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random.next() * (index + 1));
        [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
      }
      return result;
    };
    const metricKeys = Object.keys(metricDefinitions);
    const growableMetrics = metricKeys.filter((key) => Number(metrics[key]) < maximum);
    const availableActions = Object.keys(actionDefinitions).filter((key) => actionAvailability[key]);
    const recoveryActions = new Set(rules.seasonMissions.recoveryActions ?? []);
    const availableRecoveryActions = availableActions.filter((key) => recoveryActions.has(key));
    const selected = [];
    if (availableRecoveryActions.length) {
      selected.push(shuffle(availableRecoveryActions)[0]);
    } else if (availableActions.length) {
      selected.push(shuffle(availableActions)[0]);
    }
    const regularPool = shuffle([
      ...growableMetrics,
      ...availableActions.filter((key) => !selected.includes(key)),
    ]);
    const maximumMetrics = shuffle(metricKeys.filter((key) => Number(metrics[key]) >= maximum));
    return [...selected, ...regularPool, ...maximumMetrics].slice(0, count);
  }

  function seasonMissionMetricKeys(seed, turn, metrics = {}) {
    return seasonMissionKeys(seed, turn, metrics, {});
  }

  function scenarioCode(seed) {
    return normalizeSeed(seed).toString(16).toUpperCase().padStart(8, "0");
  }

  function combinedDisasterChance(chances) {
    const noDisasterChance = chances.reduce((product, chance) => product * (1 - clamp(chance, 0, 1)), 1);
    return clamp(1 - noDisasterChance, 0, rules.disaster.maximumSeasonChance);
  }

  function adjustedDisasterChance(baseChance, quietSeasons = 0) {
    if (quietSeasons >= rules.disaster.quietSeasonGuaranteeAfter) return 1;
    return clamp(
      baseChance + Math.max(0, quietSeasons) * rules.disaster.quietSeasonChanceBonus,
      0,
      rules.disaster.maximumSeasonChance,
    );
  }

  function disasterScaleChances(risk, forcedSmall = false, pressure = 0) {
    if (forcedSmall) return { small: 1, medium: 0, large: 0 };
    if (pressure >= 100) return { small: 0, medium: 0, large: 1 };
    const largeRule = rules.disaster.scaleChance.large;
    const mediumRule = rules.disaster.scaleChance.medium;
    const baseLarge = clamp(largeRule.base + risk * largeRule.riskRate, largeRule.minimum, largeRule.maximum);
    const large = clamp(
      baseLarge + clamp(pressure, 0, 100) * rules.majorDisasterPressure.largeChancePerPoint,
      0,
      rules.majorDisasterPressure.largeChanceMaximum,
    );
    const medium = clamp(mediumRule.base + risk * mediumRule.riskRate, mediumRule.minimum, mediumRule.maximum);
    const adjustedMedium = Math.min(medium, Math.max(0, 1 - large));
    return { small: Math.max(0, 1 - large - adjustedMedium), medium: adjustedMedium, large };
  }

  function buildingLevel(level = 1) {
    return clamp(Math.round(Number(level) || 1), 1, 3);
  }

  function collapseSatisfactionPenalty(collapsedCount = 0) {
    return Math.min(
      Math.max(0, Math.floor(Number(collapsedCount) || 0)) * rules.ruins.collapseSatisfactionPenaltyPerBuilding,
      rules.ruins.collapseSatisfactionPenaltyMaximum,
    );
  }

  function isEventBuildingRequirementMet(eventName, activeBuildingCounts = {}) {
    const requirement = rules.events.buildingRequirements?.[eventName];
    if (!requirement) return true;
    const countKey = requirement.countKey ?? requirement.building;
    return Number(activeBuildingCounts?.[countKey] ?? 0) >= requirement.minimumActive;
  }

  function isEventMetricRequirementMet(eventName, metrics = {}) {
    const requirement = rules.events.metricRequirements?.[eventName];
    if (!requirement) return true;
    const conditions = Array.isArray(requirement.all) ? requirement.all : [requirement];
    return conditions.every((condition) => {
      const value = Number(metrics?.[condition.metric]);
      if (!Number.isFinite(value)) return false;
      if (Number.isFinite(condition.greaterThan) && value <= condition.greaterThan) return false;
      if (Number.isFinite(condition.minimum) && value < condition.minimum) return false;
      if (Number.isFinite(condition.maximum) && value > condition.maximum) return false;
      return true;
    });
  }

  function ruinNeighborhoodImpact(ruins = [], buildings = []) {
    const ruinSites = [...new Map((ruins ?? []).flatMap((ruin) => {
      const x = Math.round(Number(ruin?.x));
      const y = Math.round(Number(ruin?.y));
      return Number.isFinite(x) && Number.isFinite(y) ? [[`${x},${y}`, { x, y }]] : [];
    })).values()];
    const affectedBuildings = [...new Map((buildings ?? []).flatMap((building) => {
      const x = Math.round(Number(building?.x));
      const y = Math.round(Number(building?.y));
      if (!Number.isFinite(x) || !Number.isFinite(y) || building?.building === "none" || Number(building?.hp) <= 0) return [];
      const affected = ruinSites.some((ruin) => (
        Math.max(Math.abs(ruin.x - x), Math.abs(ruin.y - y)) === 1
      ));
      return affected ? [[`${x},${y}`, { x, y, building: building.building }]] : [];
    })).values()];
    const satisfactionPenalty = Math.min(
      affectedBuildings.length * rules.ruins.adjacentBuildingSatisfactionPenalty,
      rules.ruins.neighborhoodSatisfactionPenaltyMaximum,
    );
    return {
      ruinCount: ruinSites.length,
      affectedBuildingCount: affectedBuildings.length,
      satisfactionPenalty,
      affectedBuildings,
    };
  }

  function upgradeEffectMultiplier(level = 1) {
    return rules.upgrades.effectMultipliers[buildingLevel(level)] ?? 1;
  }

  function upgradeCost(building, nextLevel, costDelta = 0) {
    const base = rules.upgrades.costs[building]?.[buildingLevel(nextLevel)];
    if (!Number.isFinite(base)) return null;
    return Math.max(1, Math.round(base + (Number(costDelta) || 0)));
  }

  function majorPressureLevel(value = 0) {
    const pressure = clamp(Math.round(Number(value) || 0), 0, 100);
    return rules.majorDisasterPressure.levels.find((level) => pressure <= level.maximum)
      ?? rules.majorDisasterPressure.levels.at(-1);
  }

  function monitoringStationCovers(stationX, stationY, tileX, tileY) {
    const radius = rules.monitoringStation.recordRadius;
    return Math.max(Math.abs(stationX - tileX), Math.abs(stationY - tileY)) <= radius;
  }

  function regionalDisasterRisk(disasterKey, terrain, localRisk = 0) {
    const regional = rules.disaster.regionalExposure[disasterKey]?.[terrain] ?? 0;
    return Math.max(clamp(Number(localRisk) || 0, 0, 1), regional);
  }

  function facilityMitigationValue(group, building, disasterKey) {
    const rule = rules.disaster.facilityMitigation[group]?.[building];
    return rule?.[disasterKey] ?? rule?.all ?? 0;
  }

  function effectiveLandslideRisk(localRisk = 0, adjacentSlopes = []) {
    return clamp(adjacentSlopes.reduce((highest, source) => {
      const transfer = source?.terrain === "mountain"
        ? rules.disaster.slope.mountainTransfer
        : source?.terrain === "hill"
          ? rules.disaster.slope.hillTransfer
          : 0;
      return Math.max(highest, clamp(Number(source?.risk) || 0, 0, 1) * transfer);
    }, clamp(Number(localRisk) || 0, 0, 1)), 0, 1);
  }

  function slopeInstabilityGain(disasterKey, scaleKey, variantKey = null) {
    if (disasterKey === "rain") return rules.disaster.slope.rainGain[scaleKey] ?? 0;
    if (disasterKey !== "typhoon") return 0;
    const base = rules.disaster.slope.typhoonGain[variantKey] ?? 0;
    const bonus = scaleKey === "large" ? rules.disaster.slope.largeTyphoonBonus : 0;
    return clamp(base + bonus, 0, rules.disaster.slope.typhoonGainMaximum);
  }

  function slopeInstabilityAfterSeason(currentValue, newGain = 0) {
    return clamp(
      Math.max(0, clamp(Number(currentValue) || 0, 0, 100) - rules.disaster.slope.seasonalDecay)
        + Math.max(0, Number(newGain) || 0),
      0,
      100,
    );
  }

  function landslideInstabilityChanceBonus(instability = 0) {
    return clamp(Number(instability) || 0, 0, 100) * rules.disaster.slope.nextSeasonChanceRate;
  }

  function chainDisasterEligible(turn, primary = {}, hasSlopeCandidate = false) {
    if (!hasSlopeCandidate) return false;
    if (primary.key === "rain") {
      return Number(turn) >= rules.disaster.chain.rainUnlockTurn && primary.scaleKey === "large";
    }
    if (Number(turn) < rules.disaster.chain.unlockTurn) return false;
    if (!["typhoon", "flood"].includes(primary.key)) return false;
    return primary.scaleKey === "large" || (primary.key === "typhoon" && primary.variantKey === "severe");
  }

  function chainLandslideChance(instability, highestRisk) {
    const raw = rules.disaster.chain.baseChance
      + clamp(Number(instability) || 0, 0, 100) * rules.disaster.chain.instabilityChanceRate
      + clamp(Number(highestRisk) || 0, 0, 1) * rules.disaster.chain.riskChanceRate;
    return clamp(raw, rules.disaster.chain.minimumChance, rules.disaster.chain.maximumChance);
  }

  function secondaryFloodChance(highestRisk, scaleKey, variantKey = null) {
    const rule = rules.disaster.secondaryFlood;
    if (highestRisk <= rule.riskThreshold) return 0;
    const intensity = variantKey ?? scaleKey;
    return clamp(rule.baseChance + (highestRisk - rule.riskThreshold) * rule.excessRiskRate
      + (rule.intensityBonus[intensity] ?? 0), rule.minimumChance, rule.maximumChance);
  }

  function chooseRainScale(roll = 0) {
    const weights = rules.disaster.rain.scaleWeights;
    const value = clamp(Number(roll) || 0, 0, 0.999999);
    return value < weights.small ? "small" : value < weights.small + weights.medium ? "medium" : "large";
  }

  function chainLandslideScale(instability = 0) {
    return clamp(Number(instability) || 0, 0, 100) >= rules.disaster.chain.mediumScaleThreshold ? "medium" : "small";
  }

  function disasterVariant(disasterKey, variantKey = null) {
    const options = rules.disaster.variants[disasterKey] ?? [];
    return options.find((option) => option.key === variantKey) ?? null;
  }

  function chooseDisasterVariant(disasterKey, roll = 0, forcedSmall = false) {
    const options = rules.disaster.variants[disasterKey] ?? [];
    if (!options.length) return null;
    if (forcedSmall) return disasterVariant(disasterKey, rules.disaster.quietSeasonVariant[disasterKey]) ?? options[0];
    const totalWeight = options.reduce((sum, option) => sum + Math.max(0, option.weight), 0);
    let cursor = clamp(Number(roll) || 0, 0, 0.999999999999) * totalWeight;
    for (const option of options) {
      cursor -= Math.max(0, option.weight);
      if (cursor < 0) return option;
    }
    return options.at(-1);
  }

  function disasterImpactRadius(disasterKey, scaleKey, variantKey = null) {
    const base = rules.disaster.impactRadius[scaleKey] ?? rules.disaster.impactRadius.medium;
    return Math.max(0, base + (disasterVariant(disasterKey, variantKey)?.radiusAdjustment ?? 0));
  }

  function disasterImpactLimit(disasterKey, scale, variantKey = null) {
    return Math.max(1, Number(scale?.maxTiles ?? 1) + (disasterVariant(disasterKey, variantKey)?.maxTilesBonus ?? 0));
  }

  function disasterResponseRule(responseKey, variantKey = null) {
    const base = rules.responses.disaster[responseKey];
    if (!base) return null;
    const variant = rules.responses.disasterVariants[variantKey];
    if (!variant) return base;
    return {
      ...base,
      ...variant,
      fallback: { ...base.fallback, ...variant.fallback },
      multipliers: { ...base.multipliers, ...variant.multipliers },
    };
  }

  function disasterImpactEligible(disasterKey, scaleKey, distance, risk, includeCenter = false, isCenter = false, variantKey = null) {
    const radius = disasterImpactRadius(disasterKey, scaleKey, variantKey);
    if (distance > radius) return false;
    if (rules.disaster.broadImpactDisasters.includes(disasterKey)) return true;
    const threshold = rules.disaster.localizedImpactThreshold[scaleKey]
      ?? rules.disaster.localizedImpactThreshold.medium;
    return risk >= threshold || (includeCenter && isCenter);
  }

  function disasterSpreadDamageMultiplier(disasterKey, distance) {
    if (!rules.disaster.broadImpactDisasters.includes(disasterKey)) return 1;
    return clamp(
      1 - Math.max(0, distance) * rules.disaster.broadImpactDamageFalloffPerTile,
      rules.disaster.broadImpactMinimumDamageMultiplier,
      1,
    );
  }

  function cityHazardChance(candidateChances, sampleSize = 3) {
    const leading = candidateChances
      .map((chance) => clamp(Number(chance) || 0, 0, 1))
      .filter((chance) => chance > 0)
      .sort((a, b) => b - a)
      .slice(0, sampleSize);
    if (!leading.length) return 0;
    return leading.reduce((sum, chance) => sum + chance, 0) / leading.length;
  }

  function schedulePendingDisaster(disaster, currentTurn) {
    return {
      type: disaster.type,
      key: disaster.key,
      x: disaster.x,
      y: disaster.y,
      scaleKey: disaster.scaleKey,
      variantKey: disaster.variantKey ?? null,
      lesson: disaster.lesson,
      eventDamageMultiplier: disaster.eventDamageMultiplier ?? 1,
      forcedByQuietSeasons: Boolean(disaster.forcedByQuietSeasons),
      dueTurn: currentTurn + rules.disaster.legacyPendingDisasterDelay,
    };
  }

  function isPendingDisasterDue(pendingDisaster, currentTurn) {
    return Boolean(pendingDisaster && pendingDisaster.dueTurn <= currentTurn);
  }

  function resolvePendingDisaster(pendingDisaster, currentTurn) {
    if (!pendingDisaster) return { pending: null, disaster: null };
    if (!isPendingDisasterDue(pendingDisaster, currentTurn)) {
      return { pending: pendingDisaster, disaster: null };
    }
    return { pending: null, disaster: { ...pendingDisaster } };
  }

  function hybridRisk(developedAverage, backgroundAverage, hasDevelopedTiles = true) {
    if (!hasDevelopedTiles) return backgroundAverage;
    return developedAverage * rules.safety.developedWeight
      + backgroundAverage * rules.safety.backgroundWeight;
  }

  function safetyValue(developedAverage, backgroundAverage, safetyBonus = 0, hasDevelopedTiles = true) {
    const risk = hybridRisk(developedAverage, backgroundAverage, hasDevelopedTiles);
    return clamp(1 - risk * rules.safety.riskMultiplier + safetyBonus / 100, 0, 1);
  }

  function growthMultiplierFor(metric, value) {
    const profile = rules.economy.growth[metric];
    if (!profile) throw new Error(`未知的成長指標：${metric}`);
    return clamp(
      1 - value / profile.saturationPoint,
      profile.minimum,
      1,
    );
  }

  function diminishedGrowth(metric, currentValue, rawGrowth) {
    return rawGrowth * growthMultiplierFor(metric, currentValue);
  }

  function citySupportMultiplier(developedCount) {
    if (developedCount <= 0) return 0;
    return clamp(
      rules.economy.baseCitySupport + developedCount * rules.economy.supportPerDevelopedTile,
      0,
      1,
    );
  }

  function cityServiceCost(developedCount, population) {
    const populationPressure = Math.max(0, population - rules.economy.highPopulationServiceThreshold)
      * rules.economy.highPopulationServicePerPoint;
    return developedCount * rules.economy.developedTileServiceCost + populationPressure;
  }

  function treasuryIncomeBreakdown({ fiscal, population, money, developedCount, incomeMultiplier = 1 }) {
    const supportMultiplier = citySupportMultiplier(developedCount);
    const growthMultiplier = growthMultiplierFor("money", money);
    const sharedMultiplier = incomeMultiplier * supportMultiplier * growthMultiplier;
    const fiscalContribution = fiscal * rules.economy.fiscalMoneyRate * sharedMultiplier;
    const populationContribution = population * rules.economy.populationMoneyRate * sharedMultiplier;
    const serviceCost = cityServiceCost(developedCount, population) * rules.economy.moneyServiceCostRate;
    return {
      supportMultiplier,
      growthMultiplier,
      fiscalContribution,
      populationContribution,
      serviceCost,
      moneyGain: fiscalContribution + populationContribution - serviceCost,
    };
  }

  function constructionCost(baseCost) {
    return Math.max(0, Math.round(baseCost * rules.economy.constructionCostMultiplier));
  }

  function startupTreasuryGrant(turn, currentMoney = 0) {
    if (turn < 1 || turn > rules.game.maxTurn) return 0;
    const grant = turn <= rules.economy.startupGrantTurns ? rules.economy.startupGrantPerTurn : 0;
    return Math.min(grant, Math.max(0, 100 - currentMoney));
  }

  function lowTreasuryActionGrant(turn, currentMoney = 0) {
    if (turn <= rules.economy.startupGrantTurns || turn > rules.game.maxTurn) return 0;
    const grant = currentMoney < rules.economy.lowTreasuryGrantThreshold
      ? rules.economy.lowTreasuryGrantPerTurn
      : 0;
    return Math.min(
      grant,
      Math.max(0, 100 - currentMoney),
    );
  }

  function seasonalTreasuryGrant(turn, currentMoney = 0) {
    return startupTreasuryGrant(turn, currentMoney) + lowTreasuryActionGrant(turn, currentMoney);
  }

  function updateEnvironmentalCrisis(environmentScore, previousLowSeasons = 0) {
    const isCritical = environmentScore < rules.game.environmentFailureThreshold;
    const lowSeasons = isCritical ? Math.max(0, previousLowSeasons) + 1 : 0;
    return {
      isCritical,
      lowSeasons,
      warning: isCritical && lowSeasons === 1,
      failed: isCritical && lowSeasons >= rules.game.environmentFailureConsecutiveSeasons,
      recovered: !isCritical && previousLowSeasons > 0,
    };
  }

  function metricThresholdConversion({ safety = 0, environment = 0, satisfaction = 0 }) {
    const thresholds = rules.game.metricConversionThresholds;
    let population = 0;
    let satisfactionDelta = 0;
    let money = 0;
    if (safety > thresholds.safetyBenefit) {
      population += 2;
      satisfactionDelta += 1;
    } else if (safety < thresholds.safetyPenalty) {
      population -= 2;
      satisfactionDelta -= 2;
    }
    if (environment > thresholds.environmentBenefit) {
      population += 1;
      money += 2;
    } else if (environment < thresholds.environmentPenalty) {
      population -= 2;
      satisfactionDelta -= 2;
    }
    if (satisfaction > thresholds.satisfactionGrowth) population += 3;
    else if (satisfaction < thresholds.satisfactionDecline) population -= 3;
    return { population, satisfaction: satisfactionDelta, money };
  }

  function evaluateEnding({ population, fiscal, money, safetyScore, environmentScore = 100, environmentalCrisisSeasons = 0, satisfactionScore, turn }) {
    if (population <= rules.game.populationFailureThreshold) return { ended: true, won: false, reason: "population" };
    if (fiscal < rules.game.fiscalFailureThreshold && money <= rules.game.moneyFailureThreshold) return { ended: true, won: false, reason: "fiscal" };
    if (safetyScore <= rules.game.safetyFailureThreshold) return { ended: true, won: false, reason: "safety" };
    if (
      environmentScore < rules.game.environmentFailureThreshold
      && environmentalCrisisSeasons >= rules.game.environmentFailureConsecutiveSeasons
    ) return { ended: true, won: false, reason: "environment" };
    if (turn > rules.game.maxTurn) {
      const won = satisfactionScore >= rules.game.finalSatisfactionTarget;
      return { ended: true, won, reason: won ? "satisfaction-win" : "satisfaction-loss" };
    }
    return { ended: false, won: false, reason: "ongoing" };
  }

  function failureWarningKeys({ population, fiscal, money, safetyScore, environmentScore }) {
    const thresholds = rules.game.failureWarningThresholds;
    const warnings = [];
    if (population > rules.game.populationFailureThreshold && population <= thresholds.population) warnings.push("population");
    if (
      fiscal < thresholds.fiscal
      && money <= thresholds.money
      && !(fiscal < rules.game.fiscalFailureThreshold && money <= rules.game.moneyFailureThreshold)
    ) warnings.push("fiscal");
    if (safetyScore > rules.game.safetyFailureThreshold && safetyScore <= thresholds.safety) warnings.push("safety");
    if (environmentScore < thresholds.environment) warnings.push("environment");
    return warnings;
  }

  function satisfactionBreakdown({ safety, environment, money, fiscal, population, tileCount, facilityBonus = 0 }) {
    const satisfaction = rules.satisfaction;
    const reserveRatio = clamp(money / satisfaction.reserveThreshold, 0, 1);
    const parts = {
      safety: safety * satisfaction.safetyWeight,
      environment: environment * satisfaction.environmentWeight,
      fiscalStatus: satisfaction.lowReserveBonus
        + (satisfaction.healthyReserveBonus - satisfaction.lowReserveBonus) * reserveRatio,
      economicProsperity: clamp(
        (fiscal - rules.economy.prosperitySatisfactionStart) * rules.economy.prosperitySatisfactionPerPoint,
        0,
        rules.economy.prosperitySatisfactionMaximum,
      ),
      cityService: clamp(
        population / (tileCount * satisfaction.servicePopulationDivisor),
        0,
        satisfaction.serviceMaximum,
      ),
      facility: facilityBonus / 100,
    };
    return { ...parts, total: clamp(Object.values(parts).reduce((sum, value) => sum + value, 0), 0, 1) };
  }

  function mayoralAssessment({ satisfaction, safety, environment, fiscal, population, money }) {
    const satisfactionLabel = satisfaction >= 85
      ? "市民高度信任市府，城市治理成果獲得廣泛肯定。"
      : satisfaction >= rules.game.finalSatisfactionTarget
        ? "市民整體肯定施政方向，城市已建立穩定的治理基礎。"
        : satisfaction >= 50
          ? "市民對施政仍有分歧，部分城市需求尚未獲得回應。"
          : "市民信任明顯不足，城市需要重新調整治理優先順序。";
    const metrics = [
      ["安全", safety, "持續降低高風險開發並補強鄰近防災設施"],
      ["生態", environment, "增加綠地與生態保護，減少高污染開發"],
      ["財政", fiscal, "改善收入結構並控制建設與維護支出"],
      ["人口", population, "平衡住宅、服務與安全承載能力"],
      ["金幣", money, "保留應急資金並降低下季支出壓力"],
    ];
    const strongest = [...metrics].sort((a, b) => b[1] - a[1])[0];
    const weakest = [...metrics].sort((a, b) => a[1] - b[1])[0];
    return {
      summary: satisfactionLabel,
      strength: `城市表現最佳的是${strongest[0]}（${strongest[1]}）。`,
      advice: `最需改善的是${weakest[0]}（${weakest[1]}）：${weakest[2]}。`,
    };
  }

  function isEnvironmentalProtestEligible(fiscal, environmentScore) {
    const rule = rules.events.environmentalProtest;
    return fiscal >= rule.fiscalMinimum && environmentScore < rule.environmentMaximum;
  }

  function isCitizenReactionEligible(key, metrics) {
    const rule = rules.events[key];
    if (!rule) return false;
    if (key === "greenCityPraise") return metrics.environment >= rule.environmentMinimum;
    if (key === "safetyPraise") return metrics.safety >= rule.safetyMinimum;
    if (key === "housingPressure") {
      return metrics.population >= rule.populationMinimum && metrics.residentialCount <= rule.residentialMaximum;
    }
    if (key === "sustainableJobs") {
      return metrics.fiscal >= rule.fiscalMinimum && metrics.environment >= rule.environmentMinimum;
    }
    return false;
  }

  global.ReadLandRules = Object.freeze(rules);
  global.ReadLandMath = Object.freeze({
    clamp,
    allocatePopulationUnits,
    populationRelocationWeights,
    tilePopulationCapacity,
    populationPressure,
    populationPressureSatisfactionPenalty,
    normalizeSeed,
    createSeededRandom,
    seasonMissionMetricKeys,
    seasonMissionKeys,
    scenarioCode,
    combinedDisasterChance,
    adjustedDisasterChance,
    disasterScaleChances,
    collapseSatisfactionPenalty,
    isEventBuildingRequirementMet,
    isEventMetricRequirementMet,
    ruinNeighborhoodImpact,
    buildingLevel,
    upgradeEffectMultiplier,
    upgradeCost,
    majorPressureLevel,
    monitoringStationCovers,
    regionalDisasterRisk,
    facilityMitigationValue,
    effectiveLandslideRisk,
    slopeInstabilityGain,
    slopeInstabilityAfterSeason,
    landslideInstabilityChanceBonus,
    chainDisasterEligible,
    chainLandslideChance,
    chainLandslideScale,
    secondaryFloodChance,
    chooseRainScale,
    disasterVariant,
    chooseDisasterVariant,
    disasterImpactRadius,
    disasterImpactLimit,
    disasterResponseRule,
    disasterImpactEligible,
    disasterSpreadDamageMultiplier,
    cityHazardChance,
    schedulePendingDisaster,
    isPendingDisasterDue,
    resolvePendingDisaster,
    hybridRisk,
    safetyValue,
    growthMultiplierFor,
    diminishedGrowth,
    citySupportMultiplier,
    cityServiceCost,
    treasuryIncomeBreakdown,
    constructionCost,
    startupTreasuryGrant,
    lowTreasuryActionGrant,
    seasonalTreasuryGrant,
    updateEnvironmentalCrisis,
    metricThresholdConversion,
    evaluateEnding,
    failureWarningKeys,
    satisfactionBreakdown,
    mayoralAssessment,
    isEnvironmentalProtestEligible,
    isCitizenReactionEligible,
  });
}(globalThis));
