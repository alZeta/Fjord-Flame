(function attachJarlSystem(namespace) {
  const HOUSE_PROJECTS = [
    {
      id: "eaststeadCottage",
      name: "Eaststead Settler Cottage",
      description: "A timber-framed homestead on the eastern ridge welcoming two new Viking families.",
      cost: { treasury: 15, wood: 4, stone: 2 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
    {
      id: "meadHallAnnex",
      name: "Skald's Mead Hall Annex",
      description: "A warm feasting hall with carved beams where skalds sing and villagers raise horns.",
      cost: { treasury: 20, wood: 5, stone: 3 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
    {
      id: "harborBoathouse",
      name: "Fjord Harbor Boathouse",
      description: "Sheltered slipways and smoking racks keeping fishing skiffs ready through winter squalls.",
      cost: { treasury: 22, wood: 6, stone: 3 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
    {
      id: "marketPavilion",
      name: "Northern Market Pavilion",
      description: "Timber merchant stalls draped in wool awnings welcoming sea-traders from across the fjord.",
      cost: { treasury: 25, wood: 5, stone: 4 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
    {
      id: "runestoneSanctuary",
      name: "Runestone Sanctuary",
      description: "An ancestral circle of carved granite stones honoring the fjord's founders and sailors.",
      cost: { treasury: 24, wood: 3, stone: 6 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
    {
      id: "shipwrightYard",
      name: "Master Shipwright Yard",
      description: "Keel frames, pine-tar cauldrons, and oak timber stocks crafting proud northern longships.",
      cost: { treasury: 30, wood: 7, stone: 5 },
      popGain: 2,
      moraleGain: 6,
      incomeGain: 3,
      renown: 12,
    },
  ];

  const DISPUTES = [
    {
      id: "grove",
      title: "The Whispering Pine Grove",
      speakers: "Halfdan the Woodsman vs. Svanhild & Inga",
      summary:
        "Halfdan wants to clear the northern pine grove for a Timber Logging Mill to fuel booming trade. Svanhild and Inga warn it is an ancient sacred grove of the old gods.",
      choices: [
        {
          id: "sacred",
          label: "Consecrate a Sacred Stone Circle",
          effectText: "+14 Morale · +12 Renown · -5 Treasury · Builds glowing Standing Stones",
          effects: { morale: 14, renown: 12, treasury: -5, dailyIncome: 0, population: 0, foodReserve: 0 },
          worldFeature: "sacred_stones",
          tone: "sacred",
          chronicleTitle: "The Sacred Stone Circle Consecrated",
          chronicleSummary:
            "You protected the Whispering Pine Grove and raised glowing standing stones. Villagers gather there in quiet awe as spirits bless the hearth.",
        },
        {
          id: "mill",
          label: "Construct a Timber Logging Mill",
          effectText: "+20 Treasury · +4 Daily Income · -6 Morale · Builds Timber Mill",
          effects: { morale: -6, renown: 0, treasury: 20, dailyIncome: 4, population: 0, foodReserve: 0 },
          worldFeature: "timber_mill",
          tone: "industry",
          chronicleTitle: "The Fjord Timber Mill Raised",
          chronicleSummary:
            "Axes rang through the northern pines as Halfdan built a humming timber mill. Silver pours into the coffers, though elders whisper of disturbed spirits.",
        },
      ],
    },
    {
      id: "traders",
      title: "Sails on the Horizon",
      speakers: "Eydis the Trader vs. Torsten the Huskarl",
      summary:
        "Southern merchant cogs seek permanent harbor rights along your quay, while Torsten urges coastal fortifications against rival sea raiders.",
      choices: [
        {
          id: "alliance",
          label: "Sign the Fjord Trade Charter",
          effectText: "+25 Treasury · +5 Daily Income · +2 Pop · Raises Merchant Banners & Trade Stalls",
          effects: { morale: 0, renown: 0, treasury: 25, dailyIncome: 5, population: 2, foodReserve: 0 },
          worldFeature: "trade_charter",
          tone: "prosperity",
          chronicleTitle: "The Fjord Trade Charter Signed",
          chronicleSummary:
            "Golden merchant banners now flutter above bustling harbor stalls. Craftsmen and traders flock to your settlement as coin flows across the quay.",
        },
        {
          id: "fortress",
          label: "Raise the Coastal Shield Bastion",
          effectText: "+12 Morale · +15 Renown · -8 Treasury · Builds Spiked Palisade & War Shields",
          effects: { morale: 12, renown: 15, treasury: -8, dailyIncome: 0, population: 0, foodReserve: 0 },
          worldFeature: "shield_bastion",
          tone: "martial",
          chronicleTitle: "The Coastal Shield Bastion Fortified",
          chronicleSummary:
            "A wall of sharpened pine stakes and painted war shields guards the harbor cliffs. Villagers sleep soundly knowing no raider dares approach.",
        },
      ],
    },
    {
      id: "winter",
      title: "The Midwinter Stores",
      speakers: "Sigrid & Villagers vs. Bjorn the Smith",
      summary:
        "A rich autumn harvest fills the larder with grain, fish, and ale. The Thing debates throwing a grand Midwinter Feast or sealing the surplus inside a Stone Granary.",
      choices: [
        {
          id: "feast",
          label: "Host the Great Midwinter Feast",
          effectText: "+18 Morale · +2 Pop · -10 Treasury · Builds Feast Pavilion & Mead Casks",
          effects: { morale: 18, renown: 0, treasury: -10, dailyIncome: 0, population: 2, foodReserve: 0 },
          worldFeature: "feast_pavilion",
          tone: "festive",
          chronicleTitle: "The Great Midwinter Feast",
          chronicleSummary:
            "Lanterns blazed for three nights under the new Feast Pavilion as mead flowed and song echoed across the bay, drawing new settlers to your banner.",
        },
        {
          id: "granary",
          label: "Build the Stone Winter Granary",
          effectText: "+30 Food Reserve · +15 Treasury · +6 Morale · Builds Stone Granary Vault",
          effects: { morale: 6, renown: 0, treasury: 15, dailyIncome: 0, population: 0, foodReserve: 30 },
          worldFeature: "stone_granary",
          tone: "prosperity",
          chronicleTitle: "The Stone Winter Granary Sealed",
          chronicleSummary:
            "Heavy granite walls now guard mountains of salted fish and grain. No frost or lean winter will ever threaten your fjord again.",
        },
      ],
    },
    {
      id: "clan",
      title: "Envoy of the Iron Fjord",
      speakers: "Rival Jarl's Envoy",
      summary:
        "A dragon-prowed envoy from the neighboring Iron Fjord arrives at your pier, demanding either a sworn blood-oath peace treaty or a contest of Viking dominance.",
      choices: [
        {
          id: "peace",
          label: "Carve the Twin-Clan Peace Treaty",
          effectText: "+16 Morale · +4 Daily Income · +2 Pop · Raises Glowing Peace Monolith",
          effects: { morale: 16, renown: 0, treasury: 0, dailyIncome: 4, population: 2, foodReserve: 0 },
          worldFeature: "peace_monolith",
          tone: "sacred",
          chronicleTitle: "The Twin-Clan Peace Monolith Raised",
          chronicleSummary:
            "Runes of sworn kinship glow upon a carved monolith at the settlement's heart. Two fjords now sail and trade as brothers.",
        },
        {
          id: "tribute",
          label: "Demand Iron Tribute & Raise War Trophy",
          effectText: "+35 Treasury · +18 Renown · -4 Morale · Raises Raider Prow Trophy & War Braziers",
          effects: { morale: -4, renown: 18, treasury: 35, dailyIncome: 0, population: 0, foodReserve: 0 },
          worldFeature: "war_trophy",
          tone: "martial",
          chronicleTitle: "Iron Tribute Claimed at the Pier",
          chronicleSummary:
            "The rival envoy bowed before your banner, paying silver tribute as blazing war braziers and a carved dragon-prow trophy crowned your headland.",
        },
      ],
    },
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatHouseCost(cost) {
    const parts = [];
    if (cost.treasury) parts.push(`${cost.treasury} Silver`);
    if (cost.wood) parts.push(`${cost.wood} Wood`);
    if (cost.stone) parts.push(`${cost.stone} Stone`);
    return parts.join(", ");
  }

  class JarlSystem {
    constructor() {
      this.unlocked = false;
      this.treasury = 45;
      this.population = 6;
      this.morale = 70;
      this.foodReserve = 40;
      this.choiceIncomeMod = 0;
      this.dailyIncome = 4;
      this.builtHouses = [];
      this.decisions = {};
      this.chronicle = [];
      this.lastProcessedDay = 0;
    }

    static getHouseDefinitions() {
      return HOUSE_PROJECTS.map((h) => ({ ...h, cost: { ...h.cost } }));
    }

    static getDisputeDefinitions() {
      return DISPUTES.map((d) => ({
        ...d,
        choices: d.choices.map((c) => ({ ...c, effects: { ...c.effects } })),
      }));
    }

    unlockJarlhood(dayNumber = null) {
      if (this.unlocked) {
        return { ok: false, alreadyUnlocked: true, message: "You already rule as Viking Jarl." };
      }
      this.unlocked = true;
      const hasExplicitDay = Number.isFinite(Number(dayNumber)) && Number(dayNumber) >= 1;
      const safeDay = hasExplicitDay ? Math.floor(Number(dayNumber)) : 1;
      this.lastProcessedDay = hasExplicitDay ? safeDay : 0;
      this.chronicle.push({
        day: safeDay,
        title: "Crowned Jarl of the Fjord",
        summary:
          "Before the cheering village in the Great Longhouse, you claimed the High Seat. A new age of settlement expansion and Thing council decrees begins.",
        tone: "coronation",
      });
      return {
        ok: true,
        alreadyUnlocked: false,
        message: "The Jarl's Council is now open! Expand the settlement and guide its destiny.",
      };
    }

    getDailyIncome(progress = null) {
      const upgradeTiers = progress && typeof progress.getTotalUpgradeTiers === "function"
        ? progress.getTotalUpgradeTiers()
        : (progress && progress.upgrades
          ? Object.values(progress.upgrades).reduce((sum, t) => sum + (Number(t) || 0), 0)
          : 0);
      const income = 4 + this.builtHouses.length * 3 + upgradeTiers * 2 + this.choiceIncomeMod;
      this.dailyIncome = Math.max(1, Math.floor(income));
      return this.dailyIncome;
    }

    advanceDay(dayNumber = null, progress = null) {
      if (!this.unlocked) {
        return { ok: false, day: Math.max(1, Math.floor(Number(dayNumber) || 1)), income: 0, message: "" };
      }

      const hasExplicitDay = dayNumber !== null && dayNumber !== undefined && Number.isFinite(Number(dayNumber));
      const safeDay = hasExplicitDay
        ? Math.max(1, Math.floor(Number(dayNumber)))
        : Math.max(1, this.lastProcessedDay + 1);

      if (hasExplicitDay && this.lastProcessedDay > 0 && safeDay <= this.lastProcessedDay) {
        return { ok: false, day: safeDay, income: 0, message: "" };
      }

      const daysElapsed = this.lastProcessedDay === 0
        ? 1
        : clamp(safeDay - this.lastProcessedDay, 1, 5);
      this.lastProcessedDay = safeDay;

      const perDay = this.getDailyIncome(progress);
      const totalIncome = perDay * daysElapsed;
      this.treasury += totalIncome;

      const foodGainPerDay = (this.decisions.winter === "granary" ? 6 : 2) + (this.builtHouses.includes("harborBoathouse") ? 2 : 0);
      this.foodReserve = clamp(this.foodReserve + foodGainPerDay * daysElapsed, 0, 200);

      if (this.foodReserve >= 35 && this.morale < 90) {
        this.morale = clamp(this.morale + daysElapsed, 0, 100);
      }

      return {
        ok: true,
        day: safeDay,
        daysElapsed,
        income: totalIncome,
        dailyIncome: perDay,
        treasury: this.treasury,
        morale: this.morale,
        foodReserve: this.foodReserve,
        message: `Fjord Tribute collected for Day ${safeDay}: +${totalIncome} Village Treasury Silver.`,
      };
    }

    _canAffordSilver(amount, progress) {
      if (amount <= 0) return true;
      const personal = progress ? Math.max(0, Math.floor(progress.silver || 0)) : 0;
      return this.treasury + personal >= amount;
    }

    _spendCombinedSilver(amount, progress) {
      if (amount <= 0) return { treasurySpent: 0, personalSpent: 0 };
      const fromTreasury = Math.min(this.treasury, amount);
      this.treasury -= fromTreasury;
      const remainder = amount - fromTreasury;
      let personalSpent = 0;
      if (remainder > 0 && progress) {
        progress.silver = Math.max(0, progress.silver - remainder);
        personalSpent = remainder;
      }
      return { treasurySpent: fromTreasury, personalSpent };
    }

    getHouseProjects(progress = null) {
      const wood = progress?.resources?.wood ?? 0;
      const stone = progress?.resources?.stone ?? 0;
      const totalSilver = this.treasury + (progress?.silver ?? 0);

      return HOUSE_PROJECTS.map((house) => {
        const built = this.builtHouses.includes(house.id);
        const canAfford =
          !built &&
          totalSilver >= house.cost.treasury &&
          wood >= house.cost.wood &&
          stone >= house.cost.stone;
        return {
          ...house,
          cost: { ...house.cost },
          costText: formatHouseCost(house.cost),
          built,
          canAfford,
        };
      });
    }

    buildHouse(houseId, progress = null, dayNumber = 1) {
      if (!this.unlocked) {
        return { ok: false, message: "Claim the Jarl's Throne in Chapter 8 to construct Jarl expansion buildings." };
      }
      const house = HOUSE_PROJECTS.find((h) => h.id === houseId);
      if (!house) {
        return { ok: false, message: "Unknown settlement expansion building." };
      }
      if (this.builtHouses.includes(houseId)) {
        return { ok: false, message: `${house.name} has already been built.` };
      }

      const wood = progress?.resources?.wood ?? 0;
      const stone = progress?.resources?.stone ?? 0;
      if (!this._canAffordSilver(house.cost.treasury, progress) || wood < house.cost.wood || stone < house.cost.stone) {
        return {
          ok: false,
          message: `Requires ${formatHouseCost(house.cost)} (Treasury + personal Silver may be combined).`,
        };
      }

      const spent = this._spendCombinedSilver(house.cost.treasury, progress);
      if (progress && typeof progress.spend === "function") {
        progress.spend({ wood: house.cost.wood, stone: house.cost.stone });
      }

      this.builtHouses.push(houseId);
      this.population += house.popGain;
      this.morale = clamp(this.morale + house.moraleGain, 0, 100);
      if (progress) {
        progress.reputation += house.renown;
        if (typeof progress.addContribution === "function") {
          progress.addContribution("upkeep", 4.0);
        }
      }

      const income = this.getDailyIncome(progress);
      const safeDay = Math.max(1, Math.floor(Number(dayNumber) || 1));
      this.chronicle.push({
        day: safeDay,
        title: `${house.name} Raised`,
        summary: `New settlers moved into ${house.name} (+${house.popGain} Population, +${house.moraleGain} Morale, +${house.incomeGain} Daily Income).`,
        tone: "prosperity",
      });

      const silverNote = spent.personalSpent > 0
        ? ` (used ${spent.treasurySpent} Treasury + ${spent.personalSpent} Personal Silver)`
        : "";

      return {
        ok: true,
        houseId,
        house: { ...house },
        population: this.population,
        morale: this.morale,
        treasury: this.treasury,
        dailyIncome: income,
        renownGained: house.renown,
        message: `${house.name} built${silverNote}! +${house.popGain} Pop, +${house.moraleGain}% Morale, +${house.renown} Renown.`,
      };
    }

    getDisputes(progress = null) {
      return DISPUTES.map((dispute) => {
        const resolvedChoiceId = this.decisions[dispute.id] || null;
        return {
          id: dispute.id,
          title: dispute.title,
          speakers: dispute.speakers,
          summary: dispute.summary,
          resolved: Boolean(resolvedChoiceId),
          chosenId: resolvedChoiceId,
          choices: dispute.choices.map((c) => {
            const silverCost = c.effects.treasury < 0 ? Math.abs(c.effects.treasury) : 0;
            return {
              id: c.id,
              label: c.label,
              effectText: c.effectText,
              effects: { ...c.effects },
              worldFeature: c.worldFeature,
              tone: c.tone,
              chosen: resolvedChoiceId === c.id,
              canAfford: !resolvedChoiceId && this._canAffordSilver(silverCost, progress),
            };
          }),
        };
      });
    }

    resolveDispute(disputeId, choiceId, progress = null, dayNumber = 1) {
      if (!this.unlocked) {
        return { ok: false, message: "Only the crowned Viking Jarl may adjudicate Thing Council disputes." };
      }
      const dispute = DISPUTES.find((d) => d.id === disputeId);
      if (!dispute) {
        return { ok: false, message: "Unknown village dispute." };
      }
      if (this.decisions[disputeId]) {
        return { ok: false, message: `You have already issued your decree on "${dispute.title}".` };
      }
      const choice = dispute.choices.find((c) => c.id === choiceId);
      if (!choice) {
        return { ok: false, message: "Unknown council decree choice." };
      }

      const fx = choice.effects;
      if (fx.treasury < 0) {
        const needed = Math.abs(fx.treasury);
        if (!this._canAffordSilver(needed, progress)) {
          return {
            ok: false,
            message: `You need ${needed} Silver (Treasury + personal Silver) to enact "${choice.label}".`,
          };
        }
        this._spendCombinedSilver(needed, progress);
      } else if (fx.treasury > 0) {
        this.treasury += fx.treasury;
      }

      this.morale = clamp(this.morale + (fx.morale || 0), 0, 100);
      this.population = Math.max(1, this.population + (fx.population || 0));
      this.foodReserve = clamp(this.foodReserve + (fx.foodReserve || 0), 0, 200);
      this.choiceIncomeMod += fx.dailyIncome || 0;

      if (progress && fx.renown > 0) {
        progress.reputation += fx.renown;
      }

      this.decisions[disputeId] = choiceId;
      const income = this.getDailyIncome(progress);

      const safeDay = Math.max(1, Math.floor(Number(dayNumber) || 1));
      this.chronicle.push({
        day: safeDay,
        title: choice.chronicleTitle,
        summary: choice.chronicleSummary,
        tone: choice.tone,
      });

      return {
        ok: true,
        disputeId,
        choiceId,
        worldFeature: choice.worldFeature,
        treasury: this.treasury,
        morale: this.morale,
        population: this.population,
        foodReserve: this.foodReserve,
        dailyIncome: income,
        renownGained: fx.renown || 0,
        message: `Decree Enacted: ${choice.label}! (${choice.effectText})`,
      };
    }

    get jarlQuests() {
      return this.getJarlQuests();
    }

    getJarlQuests() {
      const housesBuilt = this.builtHouses.length;
      const disputesResolved = Object.keys(this.decisions).length;
      const prosperousDone = this.morale >= 85 && this.population >= 12;
      const prosperousProgress = (this.morale >= 85 ? 1 : 0) + (this.population >= 12 ? 1 : 0);
      const goldenProgress = housesBuilt + disputesResolved;

      return [
        {
          id: "jarl_grow_settlement",
          title: "Grow the Settlement",
          label: "Build 3 New Village Houses",
          current: Math.min(3, housesBuilt),
          target: 3,
          done: housesBuilt >= 3,
        },
        {
          id: "jarl_voice_of_thing",
          title: "Voice of the Thing",
          label: "Resolve 2 Village Disputes",
          current: Math.min(2, disputesResolved),
          target: 2,
          done: disputesResolved >= 2,
        },
        {
          id: "jarl_prosperous_fjord",
          title: "Prosperous Fjord",
          label: `Reach 85% Village Morale (${this.morale}%) & 12+ Population (${this.population})`,
          current: prosperousProgress,
          target: 2,
          done: prosperousDone,
        },
        {
          id: "jarl_golden_age",
          title: "Golden Age of the North",
          label: "Build all 6 Expansion Buildings & Resolve all 4 Disputes",
          current: Math.min(10, goldenProgress),
          target: 10,
          done: housesBuilt >= HOUSE_PROJECTS.length && disputesResolved >= DISPUTES.length,
        },
      ];
    }

    getWorldEndingSummary() {
      const housesBuilt = this.builtHouses.length;
      const resolvedCount = Object.keys(this.decisions).length;
      const goldenAgeReached = housesBuilt >= HOUSE_PROJECTS.length && resolvedCount >= DISPUTES.length;

      const worldFeatures = [];
      for (const dispute of DISPUTES) {
        const chosenId = this.decisions[dispute.id];
        if (!chosenId) continue;
        const choice = dispute.choices.find((c) => c.id === chosenId);
        if (choice) {
          worldFeatures.push({
            disputeId: dispute.id,
            choiceId: choice.id,
            feature: choice.worldFeature,
            label: choice.label,
          });
        }
      }

      let spiritualScore = 0;
      let wealthScore = 0;
      let martialScore = 0;
      if (this.decisions.grove === "sacred") spiritualScore += 2;
      if (this.decisions.grove === "mill") wealthScore += 2;
      if (this.decisions.traders === "alliance") wealthScore += 2;
      if (this.decisions.traders === "fortress") martialScore += 2;
      if (this.decisions.winter === "feast") spiritualScore += 1;
      if (this.decisions.winter === "granary") wealthScore += 1;
      if (this.decisions.clan === "peace") spiritualScore += 2;
      if (this.decisions.clan === "tribute") martialScore += 2;

      let legacyTitle = "The Rising Fjord Jarldom";
      let legacyTone = "prosperity";
      let epilogue =
        "Your newly crowned Jarldom stands proud along the northern waters, awaiting your decrees and new homesteads.";

      if (resolvedCount > 0 || housesBuilt > 0) {
        if (spiritualScore >= wealthScore && spiritualScore >= martialScore) {
          legacyTitle = goldenAgeReached
            ? "The Sacred Golden Jarldom"
            : "The Hearth of the Old Gods";
          legacyTone = "sacred";
          epilogue =
            "Standing stones glow beneath the aurora and twin clans sail in peace. Skalds sing of a wise Jarl who built a sanctuary of harmony, hearth-fire, and enduring spirit.";
        } else if (martialScore >= wealthScore && martialScore > spiritualScore) {
          legacyTitle = goldenAgeReached
            ? "The Iron Bastion of the North"
            : "The Shield-Wall Jarldom";
          legacyTone = "martial";
          epilogue =
            "War braziers blaze above coastal palisades and rival fjords pay silver tribute. No longship sails these northern seas without saluting your proud dragon banner.";
        } else {
          legacyTitle = goldenAgeReached
            ? "The Great Merchant Sea-Kingdom"
            : "The Silver Harbor of the North";
          legacyTone = "prosperity";
          epilogue =
            "Merchant banners crowd the quay, timber mills sing on the ridge, and granite granaries overflow. Your fjord has become the richest trading seat in the northern world.";
        }
      }

      return {
        unlocked: this.unlocked,
        goldenAgeReached,
        legacyTitle,
        legacyTone,
        epilogue,
        housesBuilt,
        totalHouses: HOUSE_PROJECTS.length,
        disputesResolved: resolvedCount,
        totalDisputes: DISPUTES.length,
        population: this.population,
        morale: this.morale,
        treasury: this.treasury,
        foodReserve: this.foodReserve,
        worldFeatures,
        chronicleCount: this.chronicle.length,
      };
    }

    getSnapshot(progress = null) {
      const dailyIncome = this.getDailyIncome(progress);
      const houses = this.getHouseProjects(progress);
      const disputes = this.getDisputes(progress);
      const jarlQuests = this.getJarlQuests();
      const endingSummary = this.getWorldEndingSummary();
      const unresolvedDisputesCount = disputes.filter((d) => !d.resolved).length;

      return {
        unlocked: this.unlocked,
        treasury: this.treasury,
        population: this.population,
        morale: this.morale,
        foodReserve: this.foodReserve,
        dailyIncome,
        choiceIncomeMod: this.choiceIncomeMod,
        builtHouses: [...this.builtHouses],
        decisions: { ...this.decisions },
        chronicle: this.chronicle.map((entry) => ({ ...entry })),
        houses,
        disputes,
        jarlQuests,
        unresolvedDisputesCount,
        goldenAgeReached: endingSummary.goldenAgeReached,
        endingSummary,
      };
    }

    serialize() {
      return {
        unlocked: this.unlocked,
        treasury: this.treasury,
        population: this.population,
        morale: this.morale,
        foodReserve: this.foodReserve,
        choiceIncomeMod: this.choiceIncomeMod,
        builtHouses: [...this.builtHouses],
        decisions: { ...this.decisions },
        chronicle: this.chronicle.map((entry) => ({ ...entry })),
        lastProcessedDay: this.lastProcessedDay,
      };
    }

    deserialize(data) {
      if (!data || typeof data !== "object") {
        return;
      }
      this.unlocked = Boolean(data.unlocked);
      if (Number.isFinite(data.treasury)) {
        this.treasury = Math.max(0, Math.floor(data.treasury));
      }
      if (Number.isFinite(data.population)) {
        this.population = Math.max(1, Math.floor(data.population));
      }
      if (Number.isFinite(data.morale)) {
        this.morale = clamp(Math.floor(data.morale), 0, 100);
      }
      if (Number.isFinite(data.foodReserve)) {
        this.foodReserve = clamp(Math.floor(data.foodReserve), 0, 200);
      }
      if (Number.isFinite(data.choiceIncomeMod)) {
        this.choiceIncomeMod = Math.floor(data.choiceIncomeMod);
      }
      if (Array.isArray(data.builtHouses)) {
        const validIds = new Set(HOUSE_PROJECTS.map((h) => h.id));
        this.builtHouses = [...new Set(data.builtHouses.filter((id) => validIds.has(id)))];
      }
      if (data.decisions && typeof data.decisions === "object") {
        this.decisions = {};
        for (const dispute of DISPUTES) {
          const val = data.decisions[dispute.id];
          if (val && dispute.choices.some((c) => c.id === val)) {
            this.decisions[dispute.id] = val;
          }
        }
      }
      if (Array.isArray(data.chronicle)) {
        this.chronicle = data.chronicle
          .filter((e) => e && typeof e === "object")
          .map((e) => ({
            day: Math.max(1, Math.floor(Number(e.day) || 1)),
            title: String(e.title || "Settlement Chronicle"),
            summary: String(e.summary || ""),
            tone: String(e.tone || "prosperity"),
          }));
      }
      if (Number.isFinite(data.lastProcessedDay)) {
        this.lastProcessedDay = Math.max(0, Math.floor(data.lastProcessedDay));
      }
      this.getDailyIncome(null);
    }
  }

  namespace.JarlSystem = JarlSystem;
})(window.VikingGame = window.VikingGame || {});
