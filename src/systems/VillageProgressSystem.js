(function attachVillageProgressSystem(namespace) {
  const ROLES = {
    fisherman: {
      id: "fisherman",
      label: "Fisherman",
      perk: "Faster catches, +1 bonus fish chance & boat net fishing",
    },
    blacksmith: {
      id: "blacksmith",
      label: "Blacksmith",
      perk: "2x wood & stone yield, wider smithing zone & masterwork bonus",
    },
    shepherd: {
      id: "shepherd",
      label: "Shepherd",
      perk: "2x wool & berries yield & +35% stamina recovery",
    },
    warrior: {
      id: "warrior",
      label: "Warrior",
      perk: "Wider arena combat window, +35% combat renown & cold resilience",
    },
  };

  const GEAR_DEFINITIONS = {
    woolCloak: {
      id: "woolCloak",
      name: "Wool Cloak",
      shortLabel: "Cloak",
      cost: { wool: 4, silver: 4 },
      renown: 6,
      description: "Thick woven fjord fleece that halves cold drain in night air, wind & storms.",
    },
    ironAxe: {
      id: "ironAxe",
      name: "Iron Woodaxe",
      shortLabel: "Axe",
      cost: { wood: 3, stone: 3, silver: 5 },
      renown: 6,
      description: "Balanced bearded axe granting +1 bonus wood and stone on every gather.",
    },
    sturdySail: {
      id: "sturdySail",
      name: "Sturdy Longship Sail",
      shortLabel: "Sail",
      cost: { wood: 4, wool: 3, silver: 6 },
      renown: 7,
      description: "Reinforced striped wool sail increasing longship sailing speed by +45%.",
    },
    warriorBlade: {
      id: "warriorBlade",
      name: "Warrior's Seax Blade",
      shortLabel: "Blade",
      cost: { stone: 3, tools: 1, silver: 6 },
      renown: 7,
      description: "Runed iron blade granting a wider combat timing window & bonus renown.",
    },
  };

  const UPGRADE_DEFINITIONS = {
    harbor: {
      key: "harbor",
      label: "Harbor Pier",
      tiers: [
        {
          tier: 1,
          name: "Reinforced Longship Pier",
          cost: { wood: 4, repairParts: 2, silver: 4 },
          renown: 10,
          description: "Heavy oak pilings, harbor lanterns, and fish-drying racks along the dock.",
        },
        {
          tier: 2,
          name: "Grand Fjord Harbor",
          cost: { wood: 7, stone: 4, repairParts: 3, silver: 8 },
          renown: 18,
          description: "Bannered quay with beacon braziers and rich trade crates welcoming ships.",
        },
      ],
    },
    forge: {
      key: "forge",
      label: "Blacksmith's Forge",
      tiers: [
        {
          tier: 1,
          name: "Stone Hearth Smithy",
          cost: { wood: 3, stone: 4, tools: 1, silver: 4 },
          renown: 10,
          description: "Reinforced stone chimney, double bellows, and iron weapon racks.",
        },
        {
          tier: 2,
          name: "Master Runeforge",
          cost: { wood: 5, stone: 7, tools: 2, silver: 8 },
          renown: 18,
          description: "Twin roaring hearths and carved runestones built for masterwork steel.",
        },
      ],
    },
    watchtower: {
      key: "watchtower",
      label: "Fjord Watchtower",
      tiers: [
        {
          tier: 1,
          name: "Timber Watchtower",
          cost: { wood: 5, stone: 3, silver: 4 },
          renown: 10,
          description: "A timber lookout raised above the settlement to watch the sea approaches.",
        },
        {
          tier: 2,
          name: "Beacon Signal Tower",
          cost: { wood: 6, stone: 6, repairParts: 2, silver: 8 },
          renown: 18,
          description: "Crowned with a blazing signal brazier and war banners seen across the fjord.",
        },
      ],
    },
    longhouse: {
      key: "longhouse",
      label: "Great Longhouse",
      tiers: [
        {
          tier: 1,
          name: "Carved Great Hall",
          cost: { wood: 6, stone: 4, tools: 1, silver: 5 },
          renown: 10,
          description: "Shield-lined eaves, dragon gables, and a grand feasting hearth within.",
        },
        {
          tier: 2,
          name: "Jarl's High Longhouse",
          cost: { wood: 8, stone: 6, tradeGoods: 1, silver: 10 },
          renown: 18,
          description: "Gilded timberwork, clan banners, and the carved High Seat of the Jarl.",
        },
      ],
    },
  };

  const SAGA_RANKS = [
    "Outsider",    // Level 1 (Ch. 1 active)
    "Settler",     // Level 2 (Ch. 2 active)
    "Bondsman",    // Level 3 (Ch. 3 active)
    "Karl",        // Level 4 (Ch. 4 active)
    "Drengr",      // Level 5 (Ch. 5 active)
    "Huskarl",     // Level 6 (Ch. 6 active)
    "Hersir",      // Level 7 (Ch. 7 active)
    "Jarl-Elect",  // Level 8 (Ch. 8 active)
    "Viking Jarl", // Level 9 (Crowned Jarl!)
  ];

  const SPECIAL_COMMISSIONS = {
    runeBlade: {
      id: "runeBlade",
      role: "blacksmith",
      name: "Forge Runed Ulfberht Blade",
      description: "Inlay bright iron runes into a crucible-steel blade prized across the northern seas.",
      cost: { wood: 1, stone: 2 },
      costText: "1 Wood, 2 Stone",
      outputs: { tradeGoods: 1 },
      silverReward: 6,
      renownReward: 6,
      rewardText: "+6 Silver, +6 Renown, +1 Trade Goods",
      contributionType: "craft",
      contributionAmount: 2.5,
      message: "You quench a gleaming Runed Ulfberht Blade! (+6 Silver, +6 Renown, +1 Trade Goods)",
    },
    shipAnchor: {
      id: "shipAnchor",
      role: "blacksmith",
      name: "Forge Heavy Longship Anchor",
      description: "Hammer a heavy double-fluked iron anchor engineered for deep fjord storms.",
      cost: { wood: 2, stone: 2 },
      costText: "2 Wood, 2 Stone",
      outputs: { repairParts: 2 },
      silverReward: 7,
      renownReward: 7,
      rewardText: "+7 Silver, +7 Renown, +2 Repair Parts",
      contributionType: "upkeep",
      contributionAmount: 2.8,
      message: "You finish a Heavy Longship Anchor at the anvil! (+7 Silver, +7 Renown, +2 Repair Parts)",
    },
    fishingVoyage: {
      id: "fishingVoyage",
      role: "fisherman",
      name: "Deep-Fjord Net Voyage",
      description: "Sail into deep fjord shoals and haul a brimming net of silver fjord fish.",
      cost: {},
      costText: "Longship & Net",
      rewardText: "Fresh Fish Catch + Bonus Silver & Renown",
    },
    seaRaid: {
      id: "seaRaid",
      role: "warrior",
      name: "Sea Raider Skirmish",
      description: "Sail out to intercept rival sea raiders prowling the outer fjord.",
      cost: {},
      costText: "Longship & Steel",
      rewardText: "+9 Silver, +10 Renown & Raider Spoils",
    },
    flockDrive: {
      id: "flockDrive",
      role: "shepherd",
      name: "Highland Flock Drive",
      description: "Guide the settlement's flocks across the high pastures for rich fleece and berries.",
      cost: {},
      costText: "Pasture Staff",
      rewardText: "+3 Wool, +3 Berries, +6 Renown, +4 Silver",
    },
  };

  const RESOURCE_LABELS = {
    fish: "Fish",
    wood: "Wood",
    stone: "Stone",
    wool: "Wool",
    berries: "Berries",
    bread: "Bread",
    meal: "Hot Meal",
    hooks: "Hooks",
    tools: "Tools",
    repairParts: "Repair Parts",
    tradeGoods: "Trade Goods",
    silver: "Silver",
  };

  function formatCost(cost) {
    return Object.entries(cost)
      .map(([key, value]) => `${value} ${RESOURCE_LABELS[key] || key}`)
      .join(", ");
  }

  class VillageProgressSystem {
    constructor() {
      this.role = "fisherman";
      this.sagaLevel = 1;
      this.reputation = 0;
      this.silver = 4;
      this.specialStats = {
        seaRaidsWon: 0,
        fishingVoyages: 0,
        specialForges: 0,
        flockDrives: 0,
        totalSpecialCommissions: 0,
      };
      this.resources = {
        fish: 0,
        wood: 2,
        stone: 0,
        wool: 0,
        berries: 0,
        bread: 2,
        meal: 0,
        hooks: 0,
        tools: 0,
        repairParts: 0,
        tradeGoods: 0,
      };
      this.contributions = {
        food: 0,
        craft: 0,
        upkeep: 0,
        trade: 0,
      };
      this.gear = {
        woolCloak: false,
        ironAxe: false,
        sturdySail: false,
        warriorBlade: false,
      };
      this.upgrades = {
        harbor: 0,
        forge: 0,
        watchtower: 0,
        longhouse: 0,
      };
    }

    static getRoles() {
      return Object.values(ROLES).map((role) => ({ ...role }));
    }

    getRoles() {
      return VillageProgressSystem.getRoles();
    }

    getRoleInfo(roleId = this.role) {
      return ROLES[roleId] || ROLES.fisherman;
    }

    getRoleLabel() {
      return this.getRoleInfo().label;
    }

    getRolePerk() {
      return this.getRoleInfo().perk;
    }

    getStaminaRegenMultiplier() {
      return this.role === "shepherd" ? 1.35 : 1.0;
    }

    getColdResistanceMultiplier() {
      return this.role === "warrior" ? 0.8 : 1.0;
    }

    getBoatSpeedMultiplier() {
      return this.gear.sturdySail ? 1.45 : 1.0;
    }

    getCombatRenownMultiplier() {
      let mult = this.role === "warrior" ? 1.35 : 1.0;
      if (this.gear.warriorBlade) {
        mult += 0.25;
      }
      return mult;
    }

    hasGear(gearId) {
      return Boolean(this.gear[gearId]);
    }

    getGearCount() {
      return Object.values(this.gear).filter(Boolean).length;
    }

    getUpgradedLandmarkCount() {
      return Object.values(this.upgrades).filter((tier) => tier >= 1).length;
    }

    getTotalUpgradeTiers() {
      return Object.values(this.upgrades).reduce((sum, tier) => sum + tier, 0);
    }

    static getRankForLevel(level) {
      const idx = Math.max(1, Math.min(SAGA_RANKS.length, Math.floor(Number(level) || 1))) - 1;
      return SAGA_RANKS[idx];
    }

    getRankForLevel(level) {
      return VillageProgressSystem.getRankForLevel(level);
    }

    getSagaLevel() {
      return this.sagaLevel;
    }

    setSagaLevel(level, force = false) {
      const clamped = Math.max(1, Math.min(SAGA_RANKS.length, Math.floor(Number(level) || 1)));
      this.sagaLevel = force ? clamped : Math.max(this.sagaLevel, clamped);
      return this.getRankLabel();
    }

    getRankLabel() {
      const level = Math.max(1, Math.min(SAGA_RANKS.length, Math.floor(this.sagaLevel || 1)));
      return SAGA_RANKS[level - 1];
    }

    getNextRankLabel() {
      const level = Math.max(1, Math.min(SAGA_RANKS.length, Math.floor(this.sagaLevel || 1)));
      if (level >= SAGA_RANKS.length) {
        return "Viking Jarl";
      }
      return SAGA_RANKS[level];
    }

    getStatusLabel() {
      return this.getRankLabel();
    }

    getVillageNeedLabel() {
      const needMap = {
        food: "Food stores need provisions",
        craft: "Forge tools are in demand",
        upkeep: "Harbor & halls need upkeep",
        trade: "Storehouse trade stock is thin",
      };
      let lowestKey = "food";
      let lowestValue = Infinity;

      for (const [key, value] of Object.entries(this.contributions)) {
        if (value < lowestValue) {
          lowestKey = key;
          lowestValue = value;
        }
      }

      return needMap[lowestKey];
    }

    getVillageStateLabel() {
      const total =
        this.contributions.food +
        this.contributions.craft +
        this.contributions.upkeep +
        this.contributions.trade +
        this.getTotalUpgradeTiers() * 4;
      if (total >= 42) {
        return "The fjord settlement thrives under your banner";
      }
      if (total >= 24) {
        return "Smoke rises strong over a prosperous village";
      }
      if (total >= 10) {
        return "Your labor is shaping the settlement";
      }
      return "The settlement needs strong hands";
    }

    addRenown(amount) {
      const gain = Math.max(0, Number(amount) || 0);
      this.reputation += gain;
      return gain;
    }

    addContribution(type, amount = 1) {
      if (!(type in this.contributions)) {
        this.contributions[type] = 0;
      }
      this.contributions[type] += amount;
    }

    selectRole(role) {
      if (!ROLES[role]) {
        return { ok: false, message: "Unknown Viking calling." };
      }
      if (role === this.role) {
        return { ok: false, message: `You already serve as a ${ROLES[role].label}.` };
      }
      this.role = role;
      // Intentionally grants zero reputation to prevent switching exploits
      return {
        ok: true,
        role: this.role,
        message: `You take up the calling of ${ROLES[role].label}: ${ROLES[role].perk}.`,
      };
    }

    addResource(type, amount = 1) {
      if (type === "silver") {
        this.silver += amount;
        return this.silver;
      }
      if (!(type in this.resources)) {
        this.resources[type] = 0;
      }
      this.resources[type] += amount;
      return this.resources[type];
    }

    hasResources(cost) {
      for (const [key, amount] of Object.entries(cost)) {
        const current = key === "silver" ? this.silver : (this.resources[key] ?? 0);
        if (current < amount) {
          return false;
        }
      }
      return true;
    }

    spend(cost) {
      if (!this.hasResources(cost)) {
        return false;
      }
      for (const [key, amount] of Object.entries(cost)) {
        if (key === "silver") {
          this.silver -= amount;
        } else {
          this.resources[key] -= amount;
        }
      }
      return true;
    }

    gatherWood() {
      const base = this.role === "blacksmith" ? 2 : 1;
      const axeBonus = this.gear.ironAxe ? 1 : 0;
      const amount = base + axeBonus;
      this.addResource("wood", amount);
      this.reputation += 0.4;
      const bonusNote = axeBonus ? " (Iron Axe +1)" : "";
      return `You chop ${amount} bundle${amount > 1 ? "s" : ""} of timber${bonusNote}.`;
    }

    gatherStone() {
      const base = this.role === "blacksmith" ? 2 : 1;
      const axeBonus = this.gear.ironAxe ? 1 : 0;
      const amount = base + axeBonus;
      this.addResource("stone", amount);
      this.reputation += 0.4;
      const bonusNote = axeBonus ? " (Iron Axe +1)" : "";
      return `You quarry ${amount} block${amount > 1 ? "s" : ""} of stone${bonusNote}.`;
    }

    tendSheep() {
      const woolGain = this.role === "shepherd" ? 2 : 1;
      this.addResource("wool", woolGain);
      this.reputation += this.role === "shepherd" ? 1.2 : 0.7;
      return `You tend the flock and shear ${woolGain} bundle${woolGain > 1 ? "s" : ""} of warm wool.`;
    }

    gatherBerries() {
      const berryGain = this.role === "shepherd" ? 4 : 2;
      this.addResource("berries", berryGain);
      this.reputation += 0.35;
      return `You forage ${berryGain} handfuls of wild northern berries.`;
    }

    storeFish(count = 1, source = "line") {
      const safeCount = Math.max(1, Math.floor(count));
      let bonus = 0;
      if (this.role === "fisherman" && Math.random() < 0.45) {
        bonus = 1;
      }
      const total = safeCount + bonus;
      this.addResource("fish", total);
      this.addContribution("food", source === "net" ? total * 1.15 : total * 0.75);
      this.reputation += source === "net" ? 0.55 * safeCount : 0.35 * safeCount;
      return {
        added: total,
        bonus,
        message: bonus
          ? `Caught ${total} fish (+1 Fisherman bonus)!`
          : `Caught ${total} fresh fjord fish.`,
      };
    }

    getSmithingRecipe(recipeId) {
      const isBlacksmith = this.role === "blacksmith";
      const recipes = {
        hooks: {
          id: "hooks",
          name: "Forge Iron Hooks",
          description: "Barbed fishing hooks prized by the harbor crews.",
          cost: { wood: 1, stone: 1 },
          costText: "1 Wood, 1 Stone",
          outputs: { hooks: 2 },
          contributionType: "craft",
          contributionAmount: 1.2,
          reputation: isBlacksmith ? 2.0 : 1.2,
          message: "You quench a bundle of sharp iron hooks.",
        },
        tools: {
          id: "tools",
          name: "Forge Hand Tools",
          description: "Sturdy knives, chisels, and hammers for settlement builders.",
          cost: { wood: 1, stone: 2 },
          costText: "1 Wood, 2 Stone",
          outputs: { tools: 1 },
          contributionType: "craft",
          contributionAmount: 1.6,
          reputation: isBlacksmith ? 2.4 : 1.4,
          message: "You forge a fine steel hand tool at the anvil.",
        },
        repairParts: {
          id: "repairParts",
          name: "Shape Repair Parts",
          description: "Iron rivets, clamps, and rings for longships, piers, and towers.",
          cost: { wood: 1, stone: 1 },
          costText: "1 Wood, 1 Stone",
          outputs: { repairParts: 2 },
          contributionType: "upkeep",
          contributionAmount: 1.4,
          reputation: isBlacksmith ? 2.0 : 1.2,
          message: "You hammer out sturdy iron repair parts.",
        },
        tradeGoods: {
          id: "tradeGoods",
          name: "Craft Trade Goods",
          description: "Ornate brooches and ironware fetching high silver at the storehouse.",
          cost: { wood: 2, stone: 2 },
          costText: "2 Wood, 2 Stone",
          outputs: { tradeGoods: 1 },
          contributionType: "trade",
          contributionAmount: 1.8,
          reputation: isBlacksmith ? 2.6 : 1.5,
          message: "You finish ornate Nordic trade goods gleaming with polish.",
        },
        runeBlade: {
          id: "runeBlade",
          name: SPECIAL_COMMISSIONS.runeBlade.name,
          description: SPECIAL_COMMISSIONS.runeBlade.description,
          cost: { ...SPECIAL_COMMISSIONS.runeBlade.cost },
          costText: SPECIAL_COMMISSIONS.runeBlade.costText,
          outputs: { ...SPECIAL_COMMISSIONS.runeBlade.outputs },
          silverReward: SPECIAL_COMMISSIONS.runeBlade.silverReward,
          contributionType: SPECIAL_COMMISSIONS.runeBlade.contributionType,
          contributionAmount: SPECIAL_COMMISSIONS.runeBlade.contributionAmount,
          reputation: SPECIAL_COMMISSIONS.runeBlade.renownReward,
          isSpecialCommission: true,
          roleExclusive: "blacksmith",
          message: SPECIAL_COMMISSIONS.runeBlade.message,
        },
        shipAnchor: {
          id: "shipAnchor",
          name: SPECIAL_COMMISSIONS.shipAnchor.name,
          description: SPECIAL_COMMISSIONS.shipAnchor.description,
          cost: { ...SPECIAL_COMMISSIONS.shipAnchor.cost },
          costText: SPECIAL_COMMISSIONS.shipAnchor.costText,
          outputs: { ...SPECIAL_COMMISSIONS.shipAnchor.outputs },
          silverReward: SPECIAL_COMMISSIONS.shipAnchor.silverReward,
          contributionType: SPECIAL_COMMISSIONS.shipAnchor.contributionType,
          contributionAmount: SPECIAL_COMMISSIONS.shipAnchor.contributionAmount,
          reputation: SPECIAL_COMMISSIONS.shipAnchor.renownReward,
          isSpecialCommission: true,
          roleExclusive: "blacksmith",
          message: SPECIAL_COMMISSIONS.shipAnchor.message,
        },
      };

      return recipes[recipeId] ?? null;
    }

    getSmithingRecipeList() {
      const ids = ["hooks", "tools", "repairParts", "tradeGoods"];
      if (this.role === "blacksmith") {
        ids.push("runeBlade", "shipAnchor");
      }
      return ids
        .map((id) => {
          const recipe = this.getSmithingRecipe(id);
          return recipe ? { ...recipe, canAfford: this.hasResources(recipe.cost) } : null;
        })
        .filter(Boolean);
    }

    completeSmithing(recipeId, isMasterwork = false) {
      const recipe = this.getSmithingRecipe(recipeId);
      if (!recipe) {
        return { ok: false, message: "That forging recipe is unavailable." };
      }

      if (recipe.roleExclusive && this.role !== recipe.roleExclusive) {
        return {
          ok: false,
          message: `Only a pledged ${ROLES[recipe.roleExclusive]?.label || recipe.roleExclusive} can forge ${recipe.name}.`,
        };
      }

      if (!this.spend(recipe.cost)) {
        return { ok: false, message: `You need ${formatCost(recipe.cost)} to forge that.` };
      }

      const masterwork = Boolean(isMasterwork);
      const grantedOutputs = {};
      for (const [key, amount] of Object.entries(recipe.outputs)) {
        const bonus = masterwork ? 1 : 0;
        const total = amount + bonus;
        this.addResource(key, total);
        grantedOutputs[key] = total;
      }

      const silverGained = (recipe.silverReward || 0) + (recipe.isSpecialCommission && masterwork ? 2 : 0);
      if (silverGained > 0) {
        this.silver += silverGained;
      }

      const renownBonus = masterwork ? (this.role === "blacksmith" ? 2.0 : 1.2) : 0;
      const totalRenown = recipe.reputation + renownBonus;
      this.addContribution(recipe.contributionType, recipe.contributionAmount + (masterwork ? 0.6 : 0));
      this.reputation += totalRenown;

      if (recipe.isSpecialCommission) {
        this.specialStats.specialForges += 1;
        this.specialStats.totalSpecialCommissions += 1;
      }

      return {
        ok: true,
        recipeId,
        isMasterwork: masterwork,
        isSpecialCommission: Boolean(recipe.isSpecialCommission),
        outputs: grantedOutputs,
        silverGained,
        renownGained: totalRenown,
        message: masterwork
          ? `Masterwork! ${recipe.message} (+1 bonus item)`
          : recipe.message,
      };
    }

    getSpecialCommissions(role = this.role) {
      const targetRole = ROLES[role] ? role : this.role;
      return Object.values(SPECIAL_COMMISSIONS)
        .filter((item) => item.role === targetRole)
        .map((item) => ({
          ...item,
          cost: item.cost ? { ...item.cost } : {},
          outputs: item.outputs ? { ...item.outputs } : {},
          canAfford: item.cost ? this.hasResources(item.cost) : true,
        }));
    }

    getSpecialCommission(roleOrId = this.role) {
      if (SPECIAL_COMMISSIONS[roleOrId]) {
        const item = SPECIAL_COMMISSIONS[roleOrId];
        return {
          ...item,
          cost: item.cost ? { ...item.cost } : {},
          outputs: item.outputs ? { ...item.outputs } : {},
          canAfford: item.cost ? this.hasResources(item.cost) : true,
        };
      }
      return this.getSpecialCommissions(roleOrId);
    }

    completeSpecialCommission(id, extraArg = null) {
      if (id === "runeBlade" || id === "shipAnchor") {
        const comm = SPECIAL_COMMISSIONS[id];
        if (!this.spend(comm.cost)) {
          return { ok: false, message: `You need ${formatCost(comm.cost)} for ${comm.name}.` };
        }
        const grantedOutputs = {};
        for (const [key, amount] of Object.entries(comm.outputs)) {
          this.addResource(key, amount);
          grantedOutputs[key] = amount;
        }
        this.silver += comm.silverReward;
        this.reputation += comm.renownReward;
        this.addContribution(comm.contributionType, comm.contributionAmount);
        this.addContribution("trade", 1.2);
        this.specialStats.specialForges += 1;
        this.specialStats.totalSpecialCommissions += 1;
        return {
          ok: true,
          id,
          outputs: grantedOutputs,
          silverGained: comm.silverReward,
          renownGained: comm.renownReward,
          message: comm.message,
        };
      }
      if (id === "fishingVoyage") {
        return this.completeFishingVoyage(extraArg ?? 4);
      }
      if (id === "seaRaid") {
        return this.completeSeaRaid(extraArg ?? 0);
      }
      if (id === "flockDrive") {
        return this.completeFlockDrive();
      }
      return { ok: false, message: "Unknown special profession commission." };
    }

    completeFishingVoyage(catchCount = 4) {
      const safeCount = Math.max(1, Math.floor(Number(catchCount) || 4));
      const fishRes = this.storeFish(safeCount, "net");
      const bonusSilver = Math.max(4, Math.floor(safeCount * 1.25));
      const bonusRenown = Math.max(5, Math.floor(safeCount * 1.25));
      this.silver += bonusSilver;
      this.reputation += bonusRenown;
      this.addContribution("food", 2.0);
      this.specialStats.fishingVoyages += 1;
      this.specialStats.totalSpecialCommissions += 1;
      return {
        ok: true,
        id: "fishingVoyage",
        fishAdded: fishRes.added,
        bonusFish: fishRes.bonus,
        silverGained: bonusSilver,
        renownGained: bonusRenown,
        message: `Deep-Fjord Voyage complete! Hauled ${fishRes.added} Fish (+${bonusSilver} Silver, +${bonusRenown} Renown).`,
      };
    }

    completeSeaRaid(victoryBonus = 0) {
      const extra = typeof victoryBonus === "boolean"
        ? (victoryBonus ? 2 : 0)
        : Math.max(0, Math.floor(Number(victoryBonus) || 0));
      const silverGained = 9 + extra;
      const renownGained = 10 + extra;
      this.silver += silverGained;
      this.reputation += renownGained;
      this.addResource("wood", 1);
      const bonusSpoil = this.specialStats.seaRaidsWon % 2 === 0 ? "tools" : "meal";
      this.addResource(bonusSpoil, 1);
      this.addContribution("upkeep", 2.2);
      this.addContribution("trade", 1.5);
      this.specialStats.seaRaidsWon += 1;
      this.specialStats.totalSpecialCommissions += 1;
      const spoilLabel = bonusSpoil === "tools" ? "1 Hand Tool" : "1 Hot Meal";
      return {
        ok: true,
        id: "seaRaid",
        silverGained,
        renownGained,
        spoils: { wood: 1, [bonusSpoil]: 1 },
        message: `Sea Raider Skirmish won! Claimed +${silverGained} Silver, +${renownGained} Renown, 1 Wood & ${spoilLabel}.`,
      };
    }

    completeFlockDrive() {
      this.addResource("wool", 3);
      this.addResource("berries", 3);
      this.reputation += 6;
      this.silver += 4;
      this.addContribution("food", 1.8);
      this.addContribution("craft", 1.8);
      this.specialStats.flockDrives += 1;
      this.specialStats.totalSpecialCommissions += 1;
      return {
        ok: true,
        id: "flockDrive",
        woolGained: 3,
        berriesGained: 3,
        silverGained: 4,
        renownGained: 6,
        message: "Highland Flock Drive complete! Gathered +3 Wool, +3 Berries, +4 Silver & +6 Renown.",
      };
    }

    craftMeal(variant = "auto") {
      const canFishMeal = this.hasResources({ fish: 1, wood: 1 });
      const canBerryStew = this.hasResources({ berries: 3, wood: 1 });

      if (variant === "fish" || (variant === "auto" && canFishMeal)) {
        if (!canFishMeal) {
          return { ok: false, message: "You need 1 Fish and 1 Wood to roast a hot meal." };
        }
        this.spend({ fish: 1, wood: 1 });
        this.addResource("meal", 1);
        this.addContribution("food", 0.6);
        this.reputation += 0.7;
        return {
          ok: true,
          variant: "fish",
          message: "You roast smoked fjord fish over the coals into a Hot Meal.",
        };
      }

      if (variant === "berries" || (variant === "auto" && canBerryStew)) {
        if (!canBerryStew) {
          return { ok: false, message: "You need 3 Berries and 1 Wood to brew berry stew." };
        }
        this.spend({ berries: 3, wood: 1 });
        this.addResource("meal", 1);
        this.addContribution("food", 0.5);
        this.reputation += 0.65;
        return {
          ok: true,
          variant: "berries",
          message: "You simmer wild berries over the fire into a steaming Hot Meal.",
        };
      }

      return {
        ok: false,
        message: "You need (1 Fish + 1 Wood) or (3 Berries + 1 Wood) to cook a Hot Meal.",
      };
    }

    craft(recipeId) {
      if (recipeId === "meal") {
        return this.craftMeal("auto");
      }
      if (GEAR_DEFINITIONS[recipeId]) {
        return this.craftGear(recipeId);
      }
      return this.completeSmithing(recipeId, false);
    }

    getGearList() {
      return Object.values(GEAR_DEFINITIONS).map((item) => ({
        ...item,
        owned: Boolean(this.gear[item.id]),
        costText: formatCost(item.cost),
        canAfford: !this.gear[item.id] && this.hasResources(item.cost),
      }));
    }

    getGearRecipe(gearId) {
      const def = GEAR_DEFINITIONS[gearId];
      if (!def) {
        return null;
      }
      return {
        ...def,
        owned: Boolean(this.gear[gearId]),
        costText: formatCost(def.cost),
        canAfford: !this.gear[gearId] && this.hasResources(def.cost),
      };
    }

    craftGear(gearId) {
      const def = GEAR_DEFINITIONS[gearId];
      if (!def) {
        return { ok: false, message: "Unknown Viking gear." };
      }
      if (this.gear[gearId]) {
        return { ok: false, message: `You already own the ${def.name}.` };
      }
      if (!this.spend(def.cost)) {
        return { ok: false, message: `You need ${formatCost(def.cost)} to craft the ${def.name}.` };
      }

      this.gear[gearId] = true;
      this.reputation += def.renown;
      this.addContribution("craft", 2.0);
      return {
        ok: true,
        gearId,
        name: def.name,
        renownGained: def.renown,
        message: `Crafted ${def.name}! ${def.description}`,
      };
    }

    getUpgradeOptions() {
      return Object.values(UPGRADE_DEFINITIONS).map((def) => {
        const currentTier = this.upgrades[def.key] || 0;
        const maxTier = def.tiers.length;
        const nextSpec = def.tiers[currentTier] || null;
        return {
          key: def.key,
          label: def.label,
          currentTier,
          maxTier,
          nextTier: nextSpec ? nextSpec.tier : maxTier,
          maxed: !nextSpec,
          name: nextSpec ? nextSpec.name : `${def.label} (Max Tier)`,
          cost: nextSpec ? nextSpec.cost : {},
          costText: nextSpec ? formatCost(nextSpec.cost) : "Fully Upgraded",
          renown: nextSpec ? nextSpec.renown : 0,
          description: nextSpec ? nextSpec.description : "This settlement landmark stands at its grandest tier.",
          canAfford: Boolean(nextSpec && this.hasResources(nextSpec.cost)),
        };
      });
    }

    performUpgrade(key) {
      const def = UPGRADE_DEFINITIONS[key];
      if (!def) {
        return { ok: false, message: "Unknown settlement landmark." };
      }
      const currentTier = this.upgrades[key] || 0;
      const nextSpec = def.tiers[currentTier];
      if (!nextSpec) {
        return { ok: false, message: `${def.label} is already fully upgraded.` };
      }
      if (!this.spend(nextSpec.cost)) {
        return {
          ok: false,
          message: `You need ${formatCost(nextSpec.cost)} to build ${nextSpec.name}.`,
        };
      }

      this.upgrades[key] = nextSpec.tier;
      this.reputation += nextSpec.renown;
      this.addContribution("upkeep", 3.0);
      return {
        ok: true,
        key,
        tier: nextSpec.tier,
        name: nextSpec.name,
        renownGained: nextSpec.renown,
        message: `${nextSpec.name} constructed! (+${nextSpec.renown} Renown)`,
      };
    }

    repairFishingNet() {
      if (!this.spend({ repairParts: 1 })) {
        return { ok: false, message: "You need 1 Repair Part from the forge to mend the net." };
      }
      this.addContribution("upkeep", 1.2);
      this.reputation += 0.8;
      return { ok: true, message: "You mend the net lines and tighten the harbor fittings." };
    }

    barter(actionId) {
      const deals = {
        "sell-fish": {
          cost: { fish: 2 },
          silverDelta: 3,
          renown: 0.9,
          trade: 0.8,
          message: "Traded 2 Fish for 3 Silver.",
          fail: "You need 2 Fish to sell here.",
        },
        "sell-wool": {
          cost: { wool: 2 },
          silverDelta: 4,
          renown: 1.1,
          trade: 0.9,
          message: "Traded 2 Wool for 4 Silver.",
          fail: "You need 2 Wool to sell here.",
        },
        "sell-hooks": {
          cost: { hooks: 2 },
          silverDelta: 5,
          renown: 1.3,
          trade: 1.1,
          message: "Traded 2 Iron Hooks for 5 Silver.",
          fail: "You need 2 Hooks to sell here.",
        },
        "sell-tools": {
          cost: { tools: 1 },
          silverDelta: 7,
          renown: 1.6,
          trade: 1.5,
          message: "Traded 1 Hand Tool for 7 Silver.",
          fail: "You need 1 Tool to sell here.",
        },
        "sell-goods": {
          cost: { tradeGoods: 1 },
          silverDelta: 10,
          renown: 2.2,
          trade: 2.0,
          message: "Sold 1 Trade Goods crate for 10 Silver!",
          fail: "You need 1 Trade Goods to sell here.",
        },
        "sell-trade-goods": {
          cost: { tradeGoods: 1 },
          silverDelta: 10,
          renown: 2.2,
          trade: 2.0,
          message: "Sold 1 Trade Goods crate for 10 Silver!",
          fail: "You need 1 Trade Goods to sell here.",
        },
        "buy-bread": {
          cost: { silver: 2 },
          gain: { bread: 2 },
          silverDelta: -2,
          renown: 0,
          trade: 0.3,
          message: "Bought 2 loaves of hearth Bread for 2 Silver.",
          fail: "You need 2 Silver to buy Bread.",
        },
        "buy-meal": {
          cost: { silver: 4 },
          gain: { meal: 1 },
          silverDelta: -4,
          renown: 0,
          trade: 0.4,
          message: "Bought a steaming Hot Meal for 4 Silver.",
          fail: "You need 4 Silver to buy a Hot Meal.",
        },
      };

      const deal = deals[actionId];
      if (!deal) {
        return { ok: false, message: "No barter offer matches that selection." };
      }
      if (!this.spend(deal.cost)) {
        return { ok: false, message: deal.fail };
      }

      if (deal.silverDelta > 0) {
        this.silver += deal.silverDelta;
      }
      if (deal.gain) {
        for (const [key, amount] of Object.entries(deal.gain)) {
          this.addResource(key, amount);
        }
      }
      if (deal.trade) {
        this.addContribution("trade", deal.trade);
      }
      if (deal.renown) {
        this.reputation += deal.renown;
      }

      return { ok: true, actionId, silverDelta: deal.silverDelta, message: deal.message };
    }

    deliverToVillage(kind) {
      const normalized = kind === "repair-parts" ? "repairParts" : kind;
      const donations = {
        fish: {
          cost: { fish: 2 },
          contrib: { food: 2.2 },
          renown: 2.5,
          silverTip: 1,
          message: "Donated 2 Fish to the village larder (+2.5 Renown, +1 Silver).",
          fail: "You need 2 Fish to donate to the village stores.",
        },
        wood: {
          cost: { wood: 3 },
          contrib: { upkeep: 2.2 },
          renown: 2.5,
          silverTip: 1,
          message: "Donated 3 Wood for settlement hearths (+2.5 Renown, +1 Silver).",
          fail: "You need 3 Wood to donate to the settlement.",
        },
        tools: {
          cost: { tools: 1 },
          contrib: { craft: 2.6, upkeep: 1.0 },
          renown: 4.0,
          silverTip: 2,
          message: "Donated 1 Hand Tool to the work yard (+4 Renown, +2 Silver).",
          fail: "You need 1 Tool to donate to the village.",
        },
        repairParts: {
          cost: { repairParts: 2 },
          contrib: { upkeep: 2.6, trade: 0.8 },
          renown: 3.5,
          silverTip: 2,
          message: "Donated 2 Repair Parts to the harbor crews (+3.5 Renown, +2 Silver).",
          fail: "You need 2 Repair Parts to donate to the harbor.",
        },
      };

      const entry = donations[normalized];
      if (!entry) {
        return { ok: false, message: "Nothing selected to donate." };
      }
      if (!this.spend(entry.cost)) {
        return { ok: false, message: entry.fail };
      }

      for (const [contribKey, amount] of Object.entries(entry.contrib)) {
        this.addContribution(contribKey, amount);
      }
      this.reputation += entry.renown;
      this.silver += entry.silverTip;

      return {
        ok: true,
        kind: normalized,
        renownGained: entry.renown,
        silverTip: entry.silverTip,
        message: entry.message,
      };
    }

    consumeProvision(stats) {
      if (this.resources.meal > 0) {
        this.resources.meal -= 1;
        stats.eatMeal();
        return { ok: true, item: "meal", message: "You eat a steaming Hot Meal. Warmth and strength surge back!" };
      }
      if (this.resources.bread > 0) {
        this.resources.bread -= 1;
        stats.eatBread();
        return { ok: true, item: "bread", message: "You eat hearty hearth Bread from your pack." };
      }
      if (this.resources.berries > 0) {
        this.resources.berries -= 1;
        stats.eatBerries();
        return { ok: true, item: "berries", message: "You eat a handful of wild northern Berries." };
      }
      if (this.resources.fish > 0) {
        this.resources.fish -= 1;
        stats.eatFish();
        return { ok: true, item: "fish", message: "You eat a salted Fish from your catch." };
      }
      return { ok: false, item: null, message: "Your pack has no food! Catch fish, forage berries, or buy bread." };
    }

    applyCollapsePenalty() {
      const lost = {};
      const parts = [];
      for (const key of ["fish", "wood", "stone"]) {
        const current = this.resources[key] || 0;
        const drop = current > 0 ? Math.floor(current * 0.25) : 0;
        if (drop > 0) {
          this.resources[key] -= drop;
          lost[key] = drop;
          parts.push(`${drop} ${RESOURCE_LABELS[key]}`);
        } else {
          lost[key] = 0;
        }
      }
      const lossText = parts.length
        ? `Lost ${parts.join(", ")} in the snow before villagers carried you to the hearth.`
        : "Villagers found you collapsed in the cold and carried you back to the hearth.";
      return { lost, message: lossText };
    }

    getInventorySnapshot() {
      return {
        roleId: this.role,
        role: this.getRoleLabel(),
        rolePerk: this.getRolePerk(),
        sagaLevel: this.sagaLevel,
        rank: this.getRankLabel(),
        nextRank: this.getNextRankLabel(),
        status: this.getRankLabel(),
        villageNeed: this.getVillageNeedLabel(),
        villageState: this.getVillageStateLabel(),
        reputation: Math.floor(this.reputation),
        silver: this.silver,
        foodContribution: Math.floor(this.contributions.food),
        craftContribution: Math.floor(this.contributions.craft),
        upkeepContribution: Math.floor(this.contributions.upkeep),
        tradeContribution: Math.floor(this.contributions.trade),
        gear: { ...this.gear },
        upgrades: { ...this.upgrades },
        specialStats: { ...this.specialStats },
        ...this.resources,
      };
    }

    serialize() {
      return {
        role: this.role,
        sagaLevel: this.sagaLevel,
        reputation: Number(this.reputation.toFixed(2)),
        silver: this.silver,
        resources: { ...this.resources },
        contributions: { ...this.contributions },
        gear: { ...this.gear },
        upgrades: { ...this.upgrades },
        specialStats: { ...this.specialStats },
      };
    }

    deserialize(data) {
      if (!data || typeof data !== "object") {
        return;
      }
      if (data.role && ROLES[data.role]) {
        this.role = data.role;
      }
      if (Number.isFinite(data.sagaLevel)) {
        this.sagaLevel = Math.max(1, Math.min(SAGA_RANKS.length, Math.floor(data.sagaLevel)));
      }
      if (Number.isFinite(data.reputation)) {
        this.reputation = Math.max(0, data.reputation);
      }
      if (Number.isFinite(data.silver)) {
        this.silver = Math.max(0, Math.floor(data.silver));
      }
      if (data.resources && typeof data.resources === "object") {
        for (const key of Object.keys(this.resources)) {
          if (Number.isFinite(data.resources[key])) {
            this.resources[key] = Math.max(0, Math.floor(data.resources[key]));
          }
        }
      }
      if (data.contributions && typeof data.contributions === "object") {
        for (const key of Object.keys(this.contributions)) {
          if (Number.isFinite(data.contributions[key])) {
            this.contributions[key] = Math.max(0, data.contributions[key]);
          }
        }
      }
      if (data.gear && typeof data.gear === "object") {
        for (const key of Object.keys(this.gear)) {
          if (typeof data.gear[key] === "boolean") {
            this.gear[key] = data.gear[key];
          }
        }
      }
      if (data.upgrades && typeof data.upgrades === "object") {
        for (const key of Object.keys(this.upgrades)) {
          if (Number.isFinite(data.upgrades[key])) {
            const maxTier = UPGRADE_DEFINITIONS[key]?.tiers.length ?? 2;
            this.upgrades[key] = Math.max(0, Math.min(maxTier, Math.floor(data.upgrades[key])));
          }
        }
      }
      if (data.specialStats && typeof data.specialStats === "object") {
        for (const key of Object.keys(this.specialStats)) {
          if (Number.isFinite(data.specialStats[key])) {
            this.specialStats[key] = Math.max(0, Math.floor(data.specialStats[key]));
          }
        }
      }
    }
  }

  namespace.VillageProgressSystem = VillageProgressSystem;
})(window.VikingGame = window.VikingGame || {});
