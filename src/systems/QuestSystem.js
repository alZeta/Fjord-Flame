(function attachQuestSystem(namespace) {
  const VALID_ROLES = ["warrior", "fisherman", "blacksmith", "shepherd"];

  const SAGA_CHAPTERS = [
    {
      id: "ch1_first_hearth",
      number: 1,
      title: "Ch. 1 — First Hearth",
      rankEarned: "Settler",
      reward: { silver: 6, renown: 8 },
      sharedTasks: [
        { id: "ch1_wood", event: "chop_wood", label: "Gather 3 Wood from the Timber Woods", target: 3, waypointKey: "wood" },
        { id: "ch1_stone", event: "mine_stone", label: "Quarry 2 Stone from the Ridge", target: 2, waypointKey: "stone" },
        { id: "ch1_meal", event: "cook_meal", label: "Cook a Hot Meal at the Hearth", target: 1, waypointKey: "forge" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch1_warrior_drill", event: "arena_bout", label: "Warrior: Complete an Arena Combat Drill", target: 1, waypointKey: "arena" },
          { id: "ch1_warrior_berries", event: "gather_berries", label: "Warrior: Gather 2 Wild Berries for March Rations", target: 2, waypointKey: "berries" },
        ],
        fisherman: [
          { id: "ch1_fisherman_catch", event: "catch_fish", label: "Fisherman: Catch 2 Fish from the Harbor Pier", target: 2, waypointKey: "fishing" },
          { id: "ch1_fisherman_berries", event: "gather_berries", label: "Fisherman: Gather 2 Berries for Harbor Provisions", target: 2, waypointKey: "berries" },
        ],
        blacksmith: [
          { id: "ch1_blacksmith_hooks", event: "forge_hooks", label: "Blacksmith: Forge Iron Hooks at the Anvil", target: 1, waypointKey: "forge" },
          { id: "ch1_blacksmith_berries", event: "gather_berries", label: "Blacksmith: Gather 2 Berries for the Smithy Hearth", target: 2, waypointKey: "berries" },
        ],
        shepherd: [
          { id: "ch1_shepherd_flock", event: "shear_wool", label: "Shepherd: Tend the Flock & Shear 2 Wool", target: 2, waypointKey: "sheep" },
          { id: "ch1_shepherd_berries", event: "gather_berries", label: "Shepherd: Forage 2 Wild Berries from the Grove", target: 2, waypointKey: "berries" },
        ],
      },
    },
    {
      id: "ch2_call_of_the_fjord",
      number: 2,
      title: "Ch. 2 — Call of the Fjord",
      rankEarned: "Bondsman",
      reward: { silver: 8, renown: 10 },
      sharedTasks: [
        { id: "ch2_boat", event: "board_boat", label: "Board the Longship at the Pier", target: 1, waypointKey: "boat" },
        { id: "ch2_trade", event: "trade_or_donate", label: "Trade or Donate at the Storehouse", target: 1, waypointKey: "storage" },
        { id: "ch2_villagers", event: "talk_villager", label: "Speak with 2 Villagers", target: 2, waypointKey: "villager" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch2_warrior_patrol", event: "patrol_arena", label: "Warrior: Complete a Northern Ridge Patrol", target: 1, waypointKey: "arena" },
          { id: "ch2_warrior_wool", event: "shear_wool", label: "Warrior: Gather 2 Wool for Shield Padding", target: 2, waypointKey: "sheep" },
        ],
        fisherman: [
          { id: "ch2_fisherman_fish", event: "catch_fish", label: "Fisherman: Catch 4 Fresh Fjord Fish", target: 4, waypointKey: "fishing" },
          { id: "ch2_fisherman_wool", event: "shear_wool", label: "Fisherman: Gather 2 Wool for Sail Patching", target: 2, waypointKey: "sheep" },
        ],
        blacksmith: [
          { id: "ch2_blacksmith_tools", event: "forge_tools", label: "Blacksmith: Forge Hand Tools at the Smithy", target: 1, waypointKey: "forge" },
          { id: "ch2_blacksmith_wool", event: "shear_wool", label: "Blacksmith: Gather 2 Wool for Forge Padding", target: 2, waypointKey: "sheep" },
        ],
        shepherd: [
          { id: "ch2_shepherd_berries", event: "gather_berries", label: "Shepherd: Forage 4 Wild Berries", target: 4, waypointKey: "berries" },
          { id: "ch2_shepherd_wool", event: "shear_wool", label: "Shepherd: Shear 2 Bundles of Wool", target: 2, waypointKey: "sheep" },
        ],
      },
    },
    {
      id: "ch3_salt_and_steel",
      number: 3,
      title: "Ch. 3 — Salt & Steel",
      rankEarned: "Karl",
      reward: { silver: 12, renown: 12 },
      sharedTasks: [
        { id: "ch3_upgrade", event: "upgrade_landmark", label: "Upgrade 1 Settlement Landmark", target: 1, waypointKey: "upgrade" },
        { id: "ch3_donate", event: "donate_village", label: "Donate Supplies to the Village", target: 1, waypointKey: "storage" },
        { id: "ch3_sleep", event: "sleep_rest", label: "Sleep or Rest until Dawn", target: 1, waypointKey: "sleep" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch3_warrior_raid", event: "sea_raid", label: "Warrior: Sail to a Sea Raider Ship & Fight", target: 1, waypointKey: "sea_raid" },
          { id: "ch3_warrior_repair", event: "forge_repair", label: "Warrior: Forge Repair Parts for Longship Armor", target: 1, waypointKey: "forge" },
        ],
        fisherman: [
          { id: "ch3_fisherman_voyage", event: "fishing_voyage", label: "Fisherman: Complete a Deep-Fjord Boat Net Voyage", target: 1, waypointKey: "sea" },
          { id: "ch3_fisherman_repair", event: "forge_repair", label: "Fisherman: Forge Repair Parts for Harbor Rigging", target: 1, waypointKey: "forge" },
        ],
        blacksmith: [
          { id: "ch3_blacksmith_rune", event: "forge_rune_blade", label: "Blacksmith: Forge a Special Runed Ulfberht Blade", target: 1, waypointKey: "forge" },
          { id: "ch3_blacksmith_repair", event: "forge_repair", label: "Blacksmith: Forge Repair Parts at the Anvil", target: 1, waypointKey: "forge" },
        ],
        shepherd: [
          { id: "ch3_shepherd_drive", event: "flock_drive", label: "Shepherd: Complete a Highland Flock Drive", target: 1, waypointKey: "highland" },
          { id: "ch3_shepherd_repair", event: "forge_repair", label: "Shepherd: Forge Repair Parts for Pasture Gates", target: 1, waypointKey: "forge" },
        ],
      },
    },
    {
      id: "ch4_winters_edge",
      number: 4,
      title: "Ch. 4 — Winter's Edge",
      rankEarned: "Drengr",
      reward: { silver: 14, renown: 14 },
      sharedTasks: [
        { id: "ch4_gear", event: "craft_gear", label: "Craft any Piece of Viking Gear", target: 1, waypointKey: "forge" },
        { id: "ch4_meals", event: "cook_meal", label: "Cook 2 Hot Meals at the Hearth", target: 2, waypointKey: "forge" },
        { id: "ch4_daily", event: "complete_daily", label: "Complete 2 Daily Village Errands", target: 2, waypointKey: "storage" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch4_warrior_spar", event: "arena_spar", label: "Warrior: Win a Hard Huskarl Spar in the Arena", target: 1, waypointKey: "arena" },
          { id: "ch4_warrior_wood", event: "chop_wood", label: "Warrior: Gather 4 Wood for Winter Watchfires", target: 4, waypointKey: "wood" },
        ],
        fisherman: [
          { id: "ch4_fisherman_nets", event: "net_haul", label: "Fisherman: Pull 2 Deep-Sea Net Hauls", target: 2, waypointKey: "sea" },
          { id: "ch4_fisherman_wood", event: "chop_wood", label: "Fisherman: Gather 4 Wood for the Smokehouse", target: 4, waypointKey: "wood" },
        ],
        blacksmith: [
          { id: "ch4_blacksmith_ore", event: "mine_stone", label: "Blacksmith: Quarry 3 Ore at the Deep Ore Vein", target: 3, waypointKey: "deep_ore" },
          { id: "ch4_blacksmith_goods", event: "forge_goods", label: "Blacksmith: Forge Trade Goods at the Anvil", target: 1, waypointKey: "forge" },
        ],
        shepherd: [
          { id: "ch4_shepherd_cloak", event: "shepherd_wool_or_cloak", label: "Shepherd: Craft Wool Cloak or Shear 4 Wool", target: 4, waypointKey: "sheep" },
          { id: "ch4_shepherd_wood", event: "chop_wood", label: "Shepherd: Gather 4 Wood for Pasture Hearths", target: 4, waypointKey: "wood" },
        ],
      },
    },
    {
      id: "ch5_iron_and_oar",
      number: 5,
      title: "Ch. 5 — Iron & Oar",
      rankEarned: "Huskarl",
      reward: { silver: 16, renown: 15 },
      sharedTasks: [
        { id: "ch5_upgrades", event: "upgrade_landmark_2", label: "Upgrade 2 Settlement Landmarks", target: 2, waypointKey: "upgrade" },
        { id: "ch5_side", event: "complete_side_quest", label: "Complete 1 Optional Villager Side Quest", target: 1, waypointKey: "villager" },
        { id: "ch5_renown", event: "reach_renown_30", label: "Reach 30 Renown", target: 30, waypointKey: "arena" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch5_warrior_raid", event: "sea_raid", label: "Warrior: Win a 2nd Sea Raider Skirmish", target: 1, waypointKey: "sea_raid" },
          { id: "ch5_warrior_sell", event: "sell_goods", label: "Warrior: Sell 2 Goods at the Storehouse", target: 2, waypointKey: "storage" },
        ],
        fisherman: [
          { id: "ch5_fisherman_expedition", event: "catch_fish", label: "Fisherman: Grand Fishing Expedition (Catch 6 Fish)", target: 6, waypointKey: "sea" },
          { id: "ch5_fisherman_sell", event: "sell_goods", label: "Fisherman: Sell 2 Catches at the Storehouse", target: 2, waypointKey: "storage" },
        ],
        blacksmith: [
          { id: "ch5_blacksmith_anchor", event: "forge_ship_anchor", label: "Blacksmith: Forge a Heavy Longship Anchor", target: 1, waypointKey: "forge" },
          { id: "ch5_blacksmith_sell", event: "sell_goods", label: "Blacksmith: Sell 2 Wares at the Storehouse", target: 2, waypointKey: "storage" },
        ],
        shepherd: [
          { id: "ch5_shepherd_drive", event: "flock_drive", label: "Shepherd: Complete a 2nd Highland Flock Drive", target: 1, waypointKey: "highland" },
          { id: "ch5_shepherd_sell", event: "sell_goods", label: "Shepherd: Sell 2 Goods at the Storehouse", target: 2, waypointKey: "storage" },
        ],
      },
    },
    {
      id: "ch6_storm_of_the_north",
      number: 6,
      title: "Ch. 6 — Storm of the North",
      rankEarned: "Hersir",
      reward: { silver: 18, renown: 16 },
      sharedTasks: [
        { id: "ch6_gear", event: "craft_gear_2", label: "Craft 2 Pieces of Viking Gear", target: 2, waypointKey: "forge" },
        { id: "ch6_donate", event: "donate_village", label: "Donate 2 Shipments to the Village", target: 2, waypointKey: "storage" },
        { id: "ch6_daily", event: "complete_daily", label: "Complete 3 Daily Village Errands", target: 3, waypointKey: "storage" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch6_warrior_arena", event: "arena_bout", label: "Warrior: Win 2 Arena Combat Bouts", target: 2, waypointKey: "arena" },
          { id: "ch6_warrior_stone", event: "mine_stone", label: "Warrior: Quarry 4 Stone for Defenses", target: 4, waypointKey: "stone" },
        ],
        fisherman: [
          { id: "ch6_fisherman_storm", event: "catch_fish", label: "Fisherman: Catch 5 Fish for Storm Stores", target: 5, waypointKey: "fishing" },
          { id: "ch6_fisherman_nets", event: "repair_net", label: "Fisherman: Mend Harbor Nets with Repair Parts", target: 1, waypointKey: "fishing" },
        ],
        blacksmith: [
          { id: "ch6_blacksmith_master", event: "forge_special", label: "Blacksmith: Complete a Masterwork Forge Commission", target: 1, waypointKey: "forge" },
          { id: "ch6_blacksmith_stone", event: "mine_stone", label: "Blacksmith: Quarry 4 Stone at the Deep Ore Vein", target: 4, waypointKey: "deep_ore" },
        ],
        shepherd: [
          { id: "ch6_shepherd_wool", event: "shear_wool", label: "Shepherd: Supply 4 Wool for Winter Cloaks", target: 4, waypointKey: "sheep" },
          { id: "ch6_shepherd_meals", event: "cook_meal", label: "Shepherd: Cook 2 Hot Meals for the Village", target: 2, waypointKey: "forge" },
        ],
      },
    },
    {
      id: "ch7_pillar_of_the_fjord",
      number: 7,
      title: "Ch. 7 — Pillar of the Fjord",
      rankEarned: "Jarl-Elect",
      reward: { silver: 22, renown: 18 },
      sharedTasks: [
        { id: "ch7_upgrades", event: "upgrade_landmark_3", label: "Upgrade 3 Settlement Landmarks", target: 3, waypointKey: "upgrade" },
        { id: "ch7_side", event: "complete_side_quest_total_2", label: "Complete 2 Optional Villager Side Quests", target: 2, waypointKey: "villager" },
        { id: "ch7_renown", event: "reach_renown_55", label: "Reach 55 Renown", target: 55, waypointKey: "arena" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch7_warrior_fleet", event: "sea_raid", label: "Warrior: Win a Raider Fleet Clash on the Fjord", target: 1, waypointKey: "sea_raid" },
          { id: "ch7_warrior_silver", event: "silver_or_trade", label: "Warrior: Hold 20+ Silver or Trade 2x at Storehouse", target: 2, waypointKey: "storage" },
        ],
        fisherman: [
          { id: "ch7_fisherman_master", event: "fishing_voyage", label: "Fisherman: Complete a Master Sea Fishing Voyage", target: 1, waypointKey: "sea" },
          { id: "ch7_fisherman_silver", event: "silver_or_trade", label: "Fisherman: Hold 20+ Silver or Trade 2x at Storehouse", target: 2, waypointKey: "storage" },
        ],
        blacksmith: [
          { id: "ch7_blacksmith_armory", event: "forge_special", label: "Blacksmith: Complete a Master Armory Forge", target: 1, waypointKey: "forge" },
          { id: "ch7_blacksmith_silver", event: "silver_or_trade", label: "Blacksmith: Hold 20+ Silver or Trade 2x at Storehouse", target: 2, waypointKey: "storage" },
        ],
        shepherd: [
          { id: "ch7_shepherd_winter", event: "flock_drive", label: "Shepherd: Lead the Great Winter Fleece Drive", target: 1, waypointKey: "highland" },
          { id: "ch7_shepherd_silver", event: "silver_or_trade", label: "Shepherd: Hold 20+ Silver or Trade 2x at Storehouse", target: 2, waypointKey: "storage" },
        ],
      },
    },
    {
      id: "ch8_claim_the_high_seat",
      number: 8,
      title: "Ch. 8 — Claim the High Seat",
      rankEarned: "Viking Jarl",
      reward: { silver: 30, renown: 25, victory: true },
      sharedTasks: [
        { id: "ch8_all_upgrades", event: "upgrade_all_four", label: "Upgrade all 4 Landmarks to Tier 1+", target: 4, waypointKey: "upgrade" },
        { id: "ch8_renown", event: "reach_renown_75", label: "Reach 75 Renown", target: 75, waypointKey: "arena" },
        { id: "ch8_longhouse", event: "claim_jarldom", label: "Enter the Great Longhouse to Claim the Jarl's Throne", target: 1, waypointKey: "longhouse" },
      ],
      roleTasks: {
        warrior: [
          { id: "ch8_warrior_mastery", event: "warrior_mastery", label: "Warrior Mastery: Win a Sea Raid or Champion's Bout", target: 1, waypointKey: "sea_raid" },
          { id: "ch8_warrior_prep", event: "coronation_prep", label: "Speak with Villagers or Rest Before Coronation", target: 1, waypointKey: "villager" },
        ],
        fisherman: [
          { id: "ch8_fisherman_mastery", event: "fisherman_mastery", label: "Fisherman Mastery: Complete a Deep-Fjord Voyage", target: 1, waypointKey: "sea" },
          { id: "ch8_fisherman_prep", event: "coronation_prep", label: "Speak with Villagers or Rest Before Coronation", target: 1, waypointKey: "villager" },
        ],
        blacksmith: [
          { id: "ch8_blacksmith_mastery", event: "blacksmith_mastery", label: "Blacksmith Mastery: Forge a Masterwork Commission", target: 1, waypointKey: "forge" },
          { id: "ch8_blacksmith_prep", event: "coronation_prep", label: "Speak with Villagers or Rest Before Coronation", target: 1, waypointKey: "villager" },
        ],
        shepherd: [
          { id: "ch8_shepherd_mastery", event: "shepherd_mastery", label: "Shepherd Mastery: Lead a Final Highland Flock Drive", target: 1, waypointKey: "highland" },
          { id: "ch8_shepherd_prep", event: "coronation_prep", label: "Speak with Villagers or Rest Before Coronation", target: 1, waypointKey: "villager" },
        ],
      },
    },
  ];

  const OPTIONAL_SIDE_QUESTS = [
    {
      id: "side_bjorn",
      villager: "Bjorn the Smith",
      shortName: "bjorn",
      title: "The Deep Ore Vein",
      event: "mine_stone",
      target: 3,
      waypointKey: "deep_ore",
      label: "Quarry 3 Stone/Ore for Bjorn",
      introDialogue: "My bellows burn hot, friend, yet the finest bog-iron hides in the high quarry. Bring me 3 fresh ore blocks and I'll pay you in silver and forged steel!",
      activeDialogue: "Strike true at the quarry ridge — 3 blocks of good granite ore will keep the anvil singing.",
      completeDialogue: "Fine dark ore! Take this silver and a forged hand tool with Bjorn's thanks.",
      reward: { silver: 8, renown: 8, resources: { tools: 1 } },
      rewardText: "+8 Silver · +8 Renown · +1 Tools",
    },
    {
      id: "side_sigrid",
      villager: "Sigrid the Fisher",
      shortName: "sigrid",
      title: "Bay of Silver Scales",
      event: "catch_fish",
      target: 4,
      waypointKey: "fishing",
      label: "Catch 4 Fish for the Harbor Smokehouse",
      introDialogue: "The smokehouse racks are running lean before the next gale. Haul in 4 fresh fjord fish and I'll share silver and a hot smoked supper!",
      activeDialogue: "Cast off the pier or haul a boat net — 4 fresh fish will fill our smokehouse racks.",
      completeDialogue: "Bright silver scales and still glistening! Here is your silver and a steaming meal from my kettle.",
      reward: { silver: 8, renown: 8, resources: { meal: 1 } },
      rewardText: "+8 Silver · +8 Renown · +1 Hot Meal",
    },
    {
      id: "side_inga",
      villager: "Inga the Shepherd",
      shortName: "inga",
      title: "Warmth Before Frost",
      event: "shear_wool",
      target: 3,
      waypointKey: "sheep",
      label: "Gather 3 Wool for Inga's Winter Loom",
      introDialogue: "The northern wind sharpens every dusk. Shear 3 thick bundles of wool from our pasture flock so every hearth has winter blankets!",
      activeDialogue: "The sheep graze up on the western pasture. 3 bundles of fleece will finish our winter cloaks.",
      completeDialogue: "Soft as fresh snow and twice as warm! Take this silver and two loaves straight from my oven.",
      reward: { silver: 7, renown: 8, resources: { bread: 2 } },
      rewardText: "+7 Silver · +8 Renown · +2 Bread",
    },
    {
      id: "side_eydis",
      villager: "Eydis the Trader",
      shortName: "eydis",
      title: "The Merchant's Ledger",
      event: "trade_or_donate",
      target: 2,
      waypointKey: "storage",
      label: "Complete 2 Sales or Donations at the Storehouse",
      introDialogue: "Southern cogs will only anchor here if our storehouse ledger stays lively. Complete 2 sales or village donations and I'll reward you handsomely.",
      activeDialogue: "Bring goods to barter or donate at the storehouse — 2 entries will balance my ledger.",
      completeDialogue: "Word of our busy storehouse will travel down the coast! Here is 10 silver well earned.",
      reward: { silver: 10, renown: 8, resources: {} },
      rewardText: "+10 Silver · +8 Renown",
    },
    {
      id: "side_torsten",
      villager: "Torsten the Huskarl",
      shortName: "torsten",
      title: "Blood on the Sand",
      event: "arena_bout",
      target: 2,
      waypointKey: "arena",
      label: "Win 2 Arena Bouts or Ridge Patrols",
      introDialogue: "A village without tested shields invites raiders. Win 2 bouts or patrols in the upper arena and prove our steel is sharp!",
      activeDialogue: "Step onto the sand ring above the village and claim 2 victories — no hesitation!",
      completeDialogue: "Ha! Your footwork would make a Jarl proud. Take this silver and the respect of the warband.",
      reward: { silver: 9, renown: 10, resources: {} },
      rewardText: "+9 Silver · +10 Renown",
    },
    {
      id: "side_halfdan",
      villager: "Halfdan the Woodsman",
      shortName: "halfdan",
      title: "Timber for the Hall",
      event: "chop_wood",
      target: 5,
      waypointKey: "wood",
      label: "Chop 5 Bundles of Wood for the Hall",
      introDialogue: "Our roof beams and longhouse hearths swallow timber faster than one axe can fell. Bring in 5 bundles of good pine and you'll earn silver and a hot meal!",
      activeDialogue: "Tall pines stand in the western logging grove — 5 bundles of wood will keep every hearth blazing.",
      completeDialogue: "Stout pine logs, cleanly felled! Here's your silver and a warm bowl by the fire.",
      reward: { silver: 7, renown: 8, resources: { meal: 1 } },
      rewardText: "+7 Silver · +8 Renown · +1 Hot Meal",
    },
  ];

  const DAILY_QUEST_POOL = [
    {
      id: "daily_catch_fish",
      event: "catch_fish",
      title: "Fresh Fjord Catch",
      label: "Catch 3 Fish",
      target: 3,
      waypointKey: "fishing",
      preferredRole: "fisherman",
      reward: { silver: 4, renown: 4 },
    },
    {
      id: "daily_net_haul",
      event: "net_haul",
      title: "Deep Water Netting",
      label: "Haul 1 Fishing Net from the Longship",
      target: 1,
      waypointKey: "sea",
      preferredRole: "fisherman",
      reward: { silver: 5, renown: 5 },
    },
    {
      id: "daily_chop_wood",
      event: "chop_wood",
      title: "Hearth Timber",
      label: "Gather 4 Wood",
      target: 4,
      waypointKey: "wood",
      preferredRole: "blacksmith",
      reward: { silver: 3, renown: 3 },
    },
    {
      id: "daily_mine_stone",
      event: "mine_stone",
      title: "Quarry Stone",
      label: "Gather 3 Stone",
      target: 3,
      waypointKey: "stone",
      preferredRole: "blacksmith",
      reward: { silver: 4, renown: 4 },
    },
    {
      id: "daily_forge_item",
      event: "forge_item",
      title: "Anvil Commission",
      label: "Forge 1 Item at the Smithy",
      target: 1,
      waypointKey: "forge",
      preferredRole: "blacksmith",
      reward: { silver: 5, renown: 5 },
    },
    {
      id: "daily_shear_wool",
      event: "shear_wool",
      title: "Winter Fleece",
      label: "Gather 2 Wool from the Sheep",
      target: 2,
      waypointKey: "sheep",
      preferredRole: "shepherd",
      reward: { silver: 4, renown: 4 },
    },
    {
      id: "daily_gather_berries",
      event: "gather_berries",
      title: "Wild Berry Forage",
      label: "Forage 4 Wild Berries",
      target: 4,
      waypointKey: "berries",
      preferredRole: "shepherd",
      reward: { silver: 3, renown: 3 },
    },
    {
      id: "daily_cook_meal",
      event: "cook_meal",
      title: "Warm Provisions",
      label: "Cook 1 Hot Meal at the Hearth",
      target: 1,
      waypointKey: "forge",
      preferredRole: "shepherd",
      reward: { silver: 4, renown: 4 },
    },
    {
      id: "daily_sell_goods",
      event: "sell_goods",
      title: "Storehouse Barter",
      label: "Complete 1 Sale at the Storehouse",
      target: 1,
      waypointKey: "storage",
      preferredRole: null,
      reward: { silver: 4, renown: 4 },
    },
    {
      id: "daily_donate_village",
      event: "donate_village",
      title: "Aid the Settlement",
      label: "Donate Supplies to the Village",
      target: 1,
      waypointKey: "storage",
      preferredRole: null,
      reward: { silver: 5, renown: 6 },
    },
    {
      id: "daily_arena_bout",
      event: "arena_bout",
      title: "Shield Sparring",
      label: "Complete 1 Arena Combat Bout",
      target: 1,
      waypointKey: "arena",
      preferredRole: "warrior",
      reward: { silver: 6, renown: 6 },
    },
    {
      id: "daily_patrol_arena",
      event: "patrol_arena",
      title: "Champion's Trial",
      label: "Win 2 Arena Trials",
      target: 2,
      waypointKey: "arena",
      preferredRole: "warrior",
      reward: { silver: 7, renown: 7 },
    },
  ];

  const EVENT_EXPANSIONS = {
    chop_wood: ["chop_wood"],
    gather_wood: ["chop_wood"],
    wood: ["chop_wood"],

    mine_stone: ["mine_stone"],
    gather_stone: ["mine_stone"],
    deep_ore: ["mine_stone"],
    stone: ["mine_stone"],

    cook_meal: ["cook_meal"],
    craft_meal: ["cook_meal"],
    meal: ["cook_meal"],

    forge_item: ["forge_item", "forge_hooks", "forge_tools", "forge_repair", "forge_goods"],
    smith: ["forge_item", "forge_hooks", "forge_tools", "forge_repair", "forge_goods"],
    forge_hooks: ["forge_hooks", "forge_item"],
    forge_tools: ["forge_tools", "forge_item"],
    forge_repair: ["forge_repair", "forge_item"],
    forge_goods: ["forge_goods", "forge_item", "blacksmith_mastery"],
    forge_rune_blade: ["forge_rune_blade", "forge_special", "forge_item", "blacksmith_mastery"],
    runeBlade: ["forge_rune_blade", "forge_special", "forge_item", "blacksmith_mastery"],
    forge_ship_anchor: ["forge_ship_anchor", "forge_special", "forge_item", "blacksmith_mastery"],
    shipAnchor: ["forge_ship_anchor", "forge_special", "forge_item", "blacksmith_mastery"],
    forge_special: ["forge_special", "forge_item", "blacksmith_mastery"],
    forge_masterwork: ["forge_masterwork", "forge_special", "forge_item", "blacksmith_mastery"],
    blacksmith_mastery: ["blacksmith_mastery", "forge_special", "forge_item"],

    board_boat: ["board_boat"],
    sail_boat: ["board_boat"],

    catch_fish: ["catch_fish"],
    fish: ["catch_fish"],
    net_haul: ["net_haul", "catch_fish", "fishing_voyage", "fisherman_mastery"],
    fishing_voyage: ["fishing_voyage", "net_haul", "fisherman_mastery"],
    deep_voyage: ["fishing_voyage", "net_haul", "fisherman_mastery"],
    fisherman_mastery: ["fisherman_mastery", "fishing_voyage"],
    repair_net: ["repair_net"],
    mend_net: ["repair_net"],

    shear_wool: ["shear_wool", "shepherd_wool_or_cloak"],
    tend_sheep: ["shear_wool", "shepherd_wool_or_cloak"],
    wool: ["shear_wool", "shepherd_wool_or_cloak"],
    flock_drive: ["flock_drive", "shepherd_mastery"],
    highland_drive: ["flock_drive", "shepherd_mastery"],
    shepherd_mastery: ["shepherd_mastery", "flock_drive"],

    gather_berries: ["gather_berries"],
    berries: ["gather_berries"],

    sell_goods: ["sell_goods", "trade_or_donate", "silver_or_trade"],
    barter: ["sell_goods", "trade_or_donate", "silver_or_trade"],
    trade: ["sell_goods", "trade_or_donate", "silver_or_trade"],

    donate_village: ["donate_village", "trade_or_donate"],
    deliver_village: ["donate_village", "trade_or_donate"],
    donate: ["donate_village", "trade_or_donate"],
    trade_or_donate: ["trade_or_donate"],

    upgrade_landmark: ["upgrade_landmark", "upgrade_landmark_2", "upgrade_landmark_3"],
    upgrade: ["upgrade_landmark", "upgrade_landmark_2", "upgrade_landmark_3"],

    craft_gear: ["craft_gear", "craft_gear_2"],
    gear: ["craft_gear", "craft_gear_2"],

    arena_bout: ["arena_bout", "patrol_arena", "arena_spar", "warrior_mastery"],
    combat_bout: ["arena_bout", "patrol_arena", "arena_spar", "warrior_mastery"],
    combat_win: ["arena_bout", "patrol_arena", "arena_spar", "warrior_mastery"],
    arena_spar: ["arena_spar", "arena_bout", "patrol_arena", "warrior_mastery"],
    huskarl_spar: ["arena_spar", "arena_bout", "patrol_arena", "warrior_mastery"],
    patrol_arena: ["patrol_arena", "arena_bout"],
    ridge_patrol: ["patrol_arena", "arena_bout"],
    sea_raid: ["sea_raid", "warrior_mastery", "arena_bout"],
    raider_skirmish: ["sea_raid", "warrior_mastery", "arena_bout"],
    sea_combat: ["sea_raid", "warrior_mastery", "arena_bout"],
    warrior_mastery: ["warrior_mastery", "sea_raid"],

    talk_villager: ["talk_villager", "coronation_prep"],
    speak_villager: ["talk_villager", "coronation_prep"],
    villager_talk: ["talk_villager", "coronation_prep"],

    sleep_rest: ["sleep_rest", "coronation_prep"],
    sleep: ["sleep_rest", "coronation_prep"],
    rest_dawn: ["sleep_rest", "coronation_prep"],
    coronation_prep: ["coronation_prep"],

    complete_daily: ["complete_daily"],
    complete_side_quest: ["complete_side_quest", "complete_side_quest_total_2"],
    side_quest: ["complete_side_quest", "complete_side_quest_total_2"],

    enter_longhouse: ["claim_jarldom"],
    claim_jarldom: ["claim_jarldom"],
    longhouse: ["claim_jarldom"],
  };

  const WAYPOINT_LABELS = {
    wood: "Timber Woods",
    stone: "Stone Quarry",
    deep_ore: "Deep Ore Vein",
    forge: "Blacksmith's Forge",
    bonfire: "Village Bonfire",
    boat: "Longship Pier",
    fishing: "Fishing Pier",
    sea: "Open Fjord Waters",
    sea_raid: "Sea Raider Ship",
    sheep: "Sheep Pasture",
    highland: "Highland Pasture",
    storage: "Village Storehouse",
    upgrade: "Settlement Workyard",
    arena: "Combat Arena",
    longhouse: "Great Longhouse",
    berries: "Berry Grove",
    villager: "Village Square",
    sleep: "Home Hearth (Rest)",
  };

  function resolveWorldPoint(world, key) {
    if (!world) {
      return null;
    }
    if (world.landmarks && world.landmarks[key]) {
      return world.landmarks[key];
    }

    switch (key) {
      case "wood":
        return world.woodPoint || world.villageCenter;
      case "stone":
        return world.stonePoint || world.villageCenter;
      case "deep_ore":
        return world.deepOrePoint || world.stonePoint || world.villageCenter;
      case "forge":
        return world.forgePoint || world.villageCenter;
      case "bonfire":
        return world.bonfirePoint || world.hearthPoint || world.villageCenter;
      case "boat":
        return world.boatMoorPoint || world.boatStart || world.harborCenter;
      case "fishing":
        return world.fishingStandPoint || world.fishingSpot || world.dockEnd || world.harborCenter;
      case "sea":
        return world.deepSeaPoint || world.boatStart || world.fishingSpot || world.harborCenter;
      case "sea_raid":
        return (Array.isArray(world.seaRaidSpots) && world.seaRaidSpots[0])
          || world.seaRaidPoint
          || world.deepSeaPoint
          || world.boatStart
          || world.harborCenter;
      case "sheep":
        return world.sheepFieldPoint || world.villageCenter;
      case "highland":
        return world.highlandPoint || world.sheepFieldPoint || world.villageCenter;
      case "storage":
        return world.storagePoint || world.villageCenter;
      case "upgrade":
        return world.upgradeTablePoint || world.upgradeBoardPoint || world.workYardPoint || world.roleStonePoint || world.villageCenter;
      case "arena":
        return world.arenaPoint || world.trainingPoint || world.workYardPoint || world.villageCenter;
      case "longhouse":
        return world.longhousePoint || world.housePosition || world.villageCenter;
      case "berries":
        return world.berryPoint || world.berriesPoint || (Array.isArray(world.berryPoints) && world.berryPoints[0]) || world.gardenPoint || world.woodPoint;
      case "villager":
        return world.villageCenter || world.bonfirePoint;
      case "sleep":
        return world.housePosition || world.longhousePoint || world.villageCenter;
      default:
        return world.villageCenter || null;
    }
  }

  function normalizeRole(role) {
    return VALID_ROLES.includes(role) ? role : "fisherman";
  }

  function formatChapterRewardText(reward) {
    const parts = [];
    if (reward.silver > 0) parts.push(`+${reward.silver} Silver`);
    if (reward.renown > 0) parts.push(`+${reward.renown} Renown`);
    if (reward.victory) parts.push("Crowned Viking Jarl!");
    return parts.join(" · ");
  }

  class QuestSystem {
    constructor(progress = null) {
      this.progress = progress || null;
      this.activeRole = normalizeRole(progress?.role || "fisherman");
      this.chapterIndex = 0;
      this.sagaDone = false;
      this.victoryClaimed = false;
      this.completedCount = 0;
      this.taskProgress = {};
      this.sideQuestStates = {};
      for (const def of OPTIONAL_SIDE_QUESTS) {
        this.sideQuestStates[def.id] = { status: "available", current: 0 };
      }
      this.dailyQuests = [];
      this.refreshDailyQuests(this.activeRole);
    }

    attachProgress(progress) {
      this.progress = progress;
      if (progress && progress.role) {
        this.activeRole = normalizeRole(progress.role);
      }
      if (progress && typeof progress.setSagaLevel === "function") {
        progress.setSagaLevel(this.sagaDone ? 9 : this.chapterIndex + 1);
      }
    }

    getCurrentRole(overrideRole = null) {
      if (overrideRole && VALID_ROLES.includes(overrideRole)) {
        return overrideRole;
      }
      if (this.progress && VALID_ROLES.includes(this.progress.role)) {
        this.activeRole = this.progress.role;
      }
      return this.activeRole;
    }

    setActiveRole(role) {
      this.activeRole = normalizeRole(role);
      return this.activeRole;
    }

    getChapterTasks(chapterIndex = this.chapterIndex, role = null) {
      const safeIdx = Math.max(0, Math.min(SAGA_CHAPTERS.length - 1, chapterIndex));
      const chapter = SAGA_CHAPTERS[safeIdx];
      const activeRole = this.getCurrentRole(role);
      const shared = chapter.sharedTasks.map((t) => ({
        ...t,
        roleExclusive: false,
        roleTag: null,
      }));
      const roleSpecific = (chapter.roleTasks[activeRole] || chapter.roleTasks.fisherman).map((t) => ({
        ...t,
        roleExclusive: true,
        roleTag: activeRole,
      }));
      return [...shared, ...roleSpecific];
    }

    _getTaskValue(taskId) {
      return Math.max(0, Number(this.taskProgress[taskId]) || 0);
    }

    _setTaskValue(taskId, value, target) {
      this.taskProgress[taskId] = Math.max(0, Math.min(target, value));
      return this.taskProgress[taskId];
    }

    _getClaimedSideQuestCount() {
      return Object.values(this.sideQuestStates).filter((s) => s.status === "claimed").length;
    }

    _grantReward(reward, meta = {}) {
      const targetProgress = meta.progress || this.progress;
      const silver = reward.silver || 0;
      const renown = reward.renown || 0;
      const resources = reward.resources || {};
      if (targetProgress) {
        targetProgress.silver += silver;
        targetProgress.reputation += renown;
        for (const [resKey, amt] of Object.entries(resources)) {
          if (amt > 0 && typeof targetProgress.addResource === "function") {
            targetProgress.addResource(resKey, amt);
          }
        }
      }
      const parts = [];
      if (silver > 0) parts.push(`+${silver} Silver`);
      if (renown > 0) parts.push(`+${renown} Renown`);
      for (const [resKey, amt] of Object.entries(resources)) {
        if (amt > 0) {
          const pretty = resKey.charAt(0).toUpperCase() + resKey.slice(1);
          parts.push(`+${amt} ${pretty}`);
        }
      }
      if (reward.victory) parts.push("Jarl Coronation!");
      return {
        silver,
        renown,
        resources: { ...resources },
        rewardApplied: Boolean(targetProgress),
        rewardText: parts.join(" · "),
      };
    }

    refreshDailyQuests(role = null) {
      const activeRole = this.getCurrentRole(role);
      const preferred = DAILY_QUEST_POOL.filter((q) => q.preferredRole === activeRole);
      const others = DAILY_QUEST_POOL.filter((q) => q.preferredRole !== activeRole);

      const pickRandom = (arr) => arr.splice(Math.floor(Math.random() * arr.length), 1)[0];
      const chosen = [];

      const prefCopy = [...preferred];
      const otherCopy = [...others];

      if (prefCopy.length > 0) {
        chosen.push(pickRandom(prefCopy));
      }

      const remainingPool = [...prefCopy, ...otherCopy];
      while (chosen.length < 3 && remainingPool.length > 0) {
        const candidate = pickRandom(remainingPool);
        if (!chosen.some((q) => q.event === candidate.event)) {
          chosen.push(candidate);
        }
      }

      this.dailyQuests = chosen.map((q) => ({
        id: q.id,
        event: q.event,
        title: q.title,
        label: q.label,
        current: 0,
        target: q.target,
        waypointKey: q.waypointKey,
        reward: { ...q.reward },
        completed: false,
      }));

      return this.dailyQuests;
    }

    _expandEvents(eventType, meta = {}) {
      const base = EVENT_EXPANSIONS[eventType] ? [...EVENT_EXPANSIONS[eventType]] : [eventType];
      if (meta && meta.recipeId) {
        const recipeMap = {
          hooks: "forge_hooks",
          tools: "forge_tools",
          repairParts: "forge_repair",
          tradeGoods: "forge_goods",
          runeBlade: "forge_rune_blade",
          shipAnchor: "forge_ship_anchor",
        };
        const mapped = recipeMap[meta.recipeId];
        if (mapped && EVENT_EXPANSIONS[mapped]) {
          for (const ev of EVENT_EXPANSIONS[mapped]) {
            if (!base.includes(ev)) base.push(ev);
          }
        }
      }
      if (meta && meta.isMasterwork) {
        for (const ev of ["forge_masterwork", "forge_special", "blacksmith_mastery"]) {
          if (!base.includes(ev)) base.push(ev);
        }
      }
      return base;
    }

    _checkChapterCompletion(notifications, meta = {}) {
      const targetProgress = meta.progress || this.progress;
      while (!this.sagaDone && this.chapterIndex < SAGA_CHAPTERS.length) {
        const chapter = SAGA_CHAPTERS[this.chapterIndex];
        const tasks = this.getChapterTasks(this.chapterIndex);
        const allDone = tasks.every((task) => this._getTaskValue(task.id) >= task.target);
        if (!allDone) {
          break;
        }

        const grant = this._grantReward(chapter.reward, meta);
        this.completedCount += 1;

        if (chapter.reward.victory || this.chapterIndex >= SAGA_CHAPTERS.length - 1) {
          this.sagaDone = true;
          this.victoryClaimed = true;
          if (targetProgress && typeof targetProgress.setSagaLevel === "function") {
            targetProgress.setSagaLevel(9);
          }
          notifications.push({
            type: "victory",
            title: "Hail the Viking Jarl!",
            chapterNumber: chapter.number,
            newRank: chapter.rankEarned,
            rewardText: grant.rewardText,
            silver: grant.silver,
            renown: grant.renown,
            rewardApplied: grant.rewardApplied,
          });
        } else {
          this.chapterIndex += 1;
          if (targetProgress && typeof targetProgress.setSagaLevel === "function") {
            targetProgress.setSagaLevel(this.chapterIndex + 1);
          }
          notifications.push({
            type: "chapter",
            title: `${chapter.title} Complete — Rank: ${chapter.rankEarned}!`,
            chapterNumber: chapter.number,
            newRank: chapter.rankEarned,
            rewardText: grant.rewardText,
            silver: grant.silver,
            renown: grant.renown,
            rewardApplied: grant.rewardApplied,
          });
        }
      }
    }

    recordEvent(eventType, amount = 1, meta = {}) {
      const notifications = [];
      const delta = Math.max(1, Number(amount) || 1);
      const matchedEvents = this._expandEvents(eventType, meta);

      // 1. Update Daily Quests
      let newlyCompletedDailies = 0;
      for (const daily of this.dailyQuests) {
        if (daily.completed) {
          continue;
        }
        if (matchedEvents.includes(daily.event)) {
          daily.current = Math.min(daily.target, daily.current + delta);
          if (daily.current >= daily.target) {
            daily.completed = true;
            this.completedCount += 1;
            newlyCompletedDailies += 1;
            const grant = this._grantReward(daily.reward, meta);
            notifications.push({
              type: "daily",
              title: `Errand Complete: ${daily.title}`,
              rewardText: grant.rewardText,
              silver: grant.silver,
              renown: grant.renown,
              rewardApplied: grant.rewardApplied,
            });
          }
        }
      }

      // 2. Update Active Optional Villager Side Quests
      for (const def of OPTIONAL_SIDE_QUESTS) {
        const state = this.sideQuestStates[def.id];
        if (!state || state.status !== "active") {
          continue;
        }
        if (matchedEvents.includes(def.event)) {
          state.current = Math.min(def.target, state.current + delta);
          if (state.current >= def.target) {
            state.status = "ready";
            notifications.push({
              type: "side_ready",
              questId: def.id,
              villager: def.villager,
              title: `Side Quest Ready: ${def.title}`,
              rewardText: `Return to ${def.villager} to claim ${def.rewardText}`,
            });
          }
        }
      }

      // 3. Update Active Saga Chapter Tasks
      if (!this.sagaDone && this.chapterIndex < SAGA_CHAPTERS.length) {
        const tasks = this.getChapterTasks(this.chapterIndex);
        for (const task of tasks) {
          const cur = this._getTaskValue(task.id);
          if (cur >= task.target) {
            continue;
          }
          if (matchedEvents.includes(task.event)) {
            this._setTaskValue(task.id, cur + delta, task.target);
          } else if (task.event === "complete_daily" && newlyCompletedDailies > 0) {
            this._setTaskValue(task.id, cur + newlyCompletedDailies, task.target);
          }
        }

        this._checkChapterCompletion(notifications, meta);
      }

      return notifications;
    }

    syncState(progress) {
      const targetProgress = progress || this.progress;
      if (!targetProgress) {
        return [];
      }

      if (targetProgress.role) {
        this.activeRole = normalizeRole(targetProgress.role);
      }

      const notifications = [];
      if (typeof targetProgress.setSagaLevel === "function") {
        targetProgress.setSagaLevel(this.sagaDone ? 9 : this.chapterIndex + 1);
      }

      if (this.sagaDone || this.chapterIndex >= SAGA_CHAPTERS.length) {
        return notifications;
      }

      const upgradedCount = typeof targetProgress.getUpgradedLandmarkCount === "function"
        ? targetProgress.getUpgradedLandmarkCount()
        : Object.values(targetProgress.upgrades || {}).filter((tier) => tier >= 1).length;
      const gearCount = typeof targetProgress.getGearCount === "function"
        ? targetProgress.getGearCount()
        : Object.values(targetProgress.gear || {}).filter(Boolean).length;
      const renown = Math.floor(targetProgress.reputation || 0);
      const silver = Math.floor(targetProgress.silver || 0);
      const claimedSideQuests = this._getClaimedSideQuestCount();
      const hasWoolCloak = Boolean(targetProgress.gear && targetProgress.gear.woolCloak);

      let safety = 0;
      while (!this.sagaDone && this.chapterIndex < SAGA_CHAPTERS.length && safety < 10) {
        safety += 1;
        const prevIndex = this.chapterIndex;
        const tasks = this.getChapterTasks(this.chapterIndex);

        for (const task of tasks) {
          const cur = this._getTaskValue(task.id);
          if (
            task.event === "upgrade_landmark" ||
            task.event === "upgrade_landmark_2" ||
            task.event === "upgrade_landmark_3" ||
            task.event === "upgrade_all_four"
          ) {
            this._setTaskValue(task.id, Math.max(cur, upgradedCount), task.target);
          } else if (task.event === "craft_gear" || task.event === "craft_gear_2") {
            this._setTaskValue(task.id, Math.max(cur, gearCount), task.target);
          } else if (
            task.event === "reach_renown_30" ||
            task.event === "reach_renown_55" ||
            task.event === "reach_renown_60" ||
            task.event === "reach_renown_75"
          ) {
            this._setTaskValue(task.id, Math.max(cur, renown), task.target);
          } else if (task.event === "complete_side_quest" || task.event === "complete_side_quest_total_2") {
            this._setTaskValue(task.id, Math.max(cur, claimedSideQuests), task.target);
          } else if (task.event === "shepherd_wool_or_cloak" && hasWoolCloak) {
            this._setTaskValue(task.id, task.target, task.target);
          } else if (task.event === "silver_or_trade" && silver >= 20) {
            this._setTaskValue(task.id, task.target, task.target);
          }
        }

        this._checkChapterCompletion(notifications, { progress: targetProgress });
        if (this.chapterIndex === prevIndex) {
          break;
        }
      }

      return notifications;
    }

    // ─── OPTIONAL VILLAGER SIDE QUESTS ───

    _findSideQuestDef(identifier) {
      if (!identifier) return null;
      const needle = String(identifier).trim().toLowerCase();
      return OPTIONAL_SIDE_QUESTS.find((q) => {
        if (q.id.toLowerCase() === needle) return true;
        if (q.villager.toLowerCase() === needle) return true;
        if (q.shortName === needle) return true;
        if (needle.startsWith(q.shortName + " ")) return true;
        if (q.villager.toLowerCase().includes(needle) && needle.length >= 4) return true;
        return false;
      }) || null;
    }

    _formatSideQuest(def) {
      const state = this.sideQuestStates[def.id] || { status: "available", current: 0 };
      const current = state.status === "claimed" ? def.target : Math.min(def.target, state.current);
      return {
        id: def.id,
        villager: def.villager,
        title: def.title,
        introDialogue: def.introDialogue,
        activeDialogue: def.activeDialogue,
        completeDialogue: def.completeDialogue,
        label: def.label,
        current,
        target: def.target,
        status: state.status,
        ready: state.status === "ready",
        done: state.status === "claimed",
        waypointKey: state.status === "ready" ? "villager" : def.waypointKey,
        rewardText: def.rewardText,
        reward: {
          silver: def.reward.silver,
          renown: def.reward.renown,
          resources: { ...(def.reward.resources || {}) },
        },
      };
    }

    getVillagerSideQuest(villagerName) {
      const def = this._findSideQuestDef(villagerName);
      if (!def) {
        return null;
      }
      return this._formatSideQuest(def);
    }

    acceptSideQuest(questId) {
      const def = this._findSideQuestDef(questId);
      if (!def) {
        return { ok: false, message: "No villager side quest matches that request." };
      }
      const state = this.sideQuestStates[def.id];
      if (state.status === "active" || state.status === "ready") {
        return { ok: false, message: `You are already helping ${def.villager} with "${def.title}".` };
      }
      if (state.status === "claimed") {
        return { ok: false, message: `You have already completed "${def.title}" for ${def.villager}.` };
      }
      state.status = "active";
      state.current = 0;
      return {
        ok: true,
        questId: def.id,
        title: def.title,
        villager: def.villager,
        message: `Accepted Side Quest: "${def.title}" from ${def.villager} (${def.label}).`,
      };
    }

    claimSideQuest(questId, progress = null) {
      const def = this._findSideQuestDef(questId);
      if (!def) {
        return { ok: false, message: "Unknown side quest." };
      }
      const state = this.sideQuestStates[def.id];
      if (!state || state.status === "available") {
        return { ok: false, message: `You have not accepted "${def.title}" yet.` };
      }
      if (state.status === "claimed") {
        return { ok: false, message: `You already claimed the reward for "${def.title}".` };
      }
      if (state.status !== "ready" && state.current < def.target) {
        return { ok: false, message: `${def.label} (${state.current}/${def.target}) is not finished yet.` };
      }

      const targetProgress = progress || this.progress;
      const grant = this._grantReward(def.reward, { progress: targetProgress });
      state.status = "claimed";
      state.current = def.target;
      this.completedCount += 1;

      const sagaNotifications = [
        ...this.recordEvent("complete_side_quest", 1, { progress: targetProgress }),
        ...this.syncState(targetProgress),
      ];

      return {
        ok: true,
        questId: def.id,
        title: def.title,
        villager: def.villager,
        rewardText: def.rewardText,
        silver: grant.silver,
        renown: grant.renown,
        resources: grant.resources,
        notifications: sagaNotifications,
        message: `Completed "${def.title}" for ${def.villager}! (${def.rewardText})`,
      };
    }

    getActiveSideQuests() {
      return OPTIONAL_SIDE_QUESTS
        .filter((def) => {
          const st = this.sideQuestStates[def.id]?.status;
          return st === "active" || st === "ready";
        })
        .map((def) => this._formatSideQuest(def));
    }

    getAllSideQuests() {
      return OPTIONAL_SIDE_QUESTS.map((def) => this._formatSideQuest(def));
    }

    // ─── WAYPOINT & PROGRESS TRACKER ───

    getActiveWaypoint(world) {
      if (!world) {
        return null;
      }

      let targetKey = null;
      let taskLabel = "";

      if (!this.sagaDone && this.chapterIndex < SAGA_CHAPTERS.length) {
        const tasks = this.getChapterTasks(this.chapterIndex);
        for (const task of tasks) {
          if (this._getTaskValue(task.id) < task.target) {
            targetKey = task.waypointKey;
            taskLabel = task.label;
            break;
          }
        }
      }

      if (!targetKey) {
        const activeSide = this.getActiveSideQuests()[0];
        if (activeSide) {
          targetKey = activeSide.waypointKey;
          taskLabel = activeSide.ready
            ? `Return to ${activeSide.villager}: ${activeSide.title}`
            : activeSide.label;
        }
      }

      if (!targetKey) {
        const nextDaily = this.dailyQuests.find((q) => !q.completed);
        if (nextDaily) {
          targetKey = nextDaily.waypointKey;
          taskLabel = nextDaily.label;
        }
      }

      if (!targetKey) {
        return null;
      }

      const point = resolveWorldPoint(world, targetKey);
      if (!point) {
        return null;
      }

      return {
        x: point.x,
        z: point.z,
        key: targetKey,
        label: WAYPOINT_LABELS[targetKey] || "Settlement Objective",
        taskLabel,
      };
    }

    getProgressTracker(progress = null, jarlSystem = null) {
      const targetProgress = progress || this.progress;
      const activeRole = this.getCurrentRole(targetProgress?.role);
      let completedTasksTotal = 0;
      let totalTasksTotal = 0;

      const chapters = SAGA_CHAPTERS.map((ch, idx) => {
        const tasks = this.getChapterTasks(idx, activeRole);
        const isDone = this.sagaDone || idx < this.chapterIndex;
        const isActive = !this.sagaDone && idx === this.chapterIndex;
        const status = isDone ? "done" : (isActive ? "active" : "locked");

        const mappedTasks = tasks.map((task) => {
          const current = isDone
            ? task.target
            : (isActive ? Math.min(task.target, this._getTaskValue(task.id)) : 0);
          const done = isDone || current >= task.target;
          totalTasksTotal += 1;
          if (done) {
            completedTasksTotal += 1;
          }
          return {
            id: task.id,
            label: task.label,
            current,
            target: task.target,
            done,
            roleExclusive: task.roleExclusive,
            roleTag: task.roleTag,
            waypointKey: task.waypointKey,
          };
        });

        return {
          index: idx,
          number: ch.number,
          id: ch.id,
          title: ch.title,
          rankEarned: ch.rankEarned,
          rewardText: formatChapterRewardText(ch.reward),
          status,
          completedCount: mappedTasks.filter((t) => t.done).length,
          totalCount: mappedTasks.length,
          tasks: mappedTasks,
        };
      });

      const currentLevel = Math.min(SAGA_CHAPTERS.length, this.chapterIndex + 1);
      const sagaLevel = this.sagaDone ? 9 : currentLevel;
      const currentRank = targetProgress && typeof targetProgress.getRankLabel === "function"
        ? targetProgress.getRankLabel()
        : (this.sagaDone ? "Viking Jarl" : (this.chapterIndex === 0 ? "Outsider" : SAGA_CHAPTERS[this.chapterIndex - 1].rankEarned));
      const nextRank = this.sagaDone
        ? "Viking Jarl"
        : SAGA_CHAPTERS[Math.min(this.chapterIndex, SAGA_CHAPTERS.length - 1)].rankEarned;

      const percentToJarl = this.sagaDone
        ? 100
        : (totalTasksTotal > 0 ? Math.min(99, Math.round((completedTasksTotal / totalTasksTotal) * 100)) : 0);

      return {
        currentLevel,
        sagaLevel,
        isJarl: this.sagaDone,
        totalLevels: SAGA_CHAPTERS.length,
        role: activeRole,
        currentRank,
        nextRank,
        completedTasksTotal,
        totalTasksTotal,
        percentToJarl,
        chapters,
        sideQuests: this.getAllSideQuests(),
        activeSideQuests: this.getActiveSideQuests(),
        jarlSummary: jarlSystem && typeof jarlSystem.getSnapshot === "function"
          ? jarlSystem.getSnapshot(targetProgress)
          : null,
      };
    }

    getSnapshot() {
      const safeIdx = Math.min(this.chapterIndex, SAGA_CHAPTERS.length - 1);
      const currentChapter = SAGA_CHAPTERS[safeIdx];
      const tasks = this.getChapterTasks(safeIdx);

      const sagaTasks = tasks.map((task) => {
        const current = this.sagaDone ? task.target : Math.min(task.target, this._getTaskValue(task.id));
        return {
          id: task.id,
          label: task.label,
          current,
          target: task.target,
          done: current >= task.target,
          waypointKey: task.waypointKey,
          roleExclusive: task.roleExclusive,
          roleTag: task.roleTag,
        };
      });

      return {
        chapterIndex: this.chapterIndex,
        chapterNumber: Math.min(this.chapterIndex + 1, SAGA_CHAPTERS.length),
        totalChapters: SAGA_CHAPTERS.length,
        chapterTitle: this.sagaDone ? "Saga Complete — Viking Jarl" : currentChapter.title,
        rankEarned: currentChapter.rankEarned,
        nextRank: this.sagaDone ? "Viking Jarl" : currentChapter.rankEarned,
        role: this.getCurrentRole(),
        sagaDone: this.sagaDone,
        victoryClaimed: this.victoryClaimed,
        sagaTasks,
        activeSideQuests: this.getActiveSideQuests(),
        sideQuests: this.getAllSideQuests(),
        dailyQuests: this.dailyQuests.map((q) => ({
          id: q.id,
          title: q.title,
          label: q.label,
          current: q.current,
          target: q.target,
          done: q.completed,
          completed: q.completed,
          waypointKey: q.waypointKey,
          silver: q.reward.silver,
          renown: q.reward.renown,
        })),
        completedCount: this.completedCount,
      };
    }

    serialize() {
      const sideQuestStates = {};
      for (const [id, st] of Object.entries(this.sideQuestStates)) {
        sideQuestStates[id] = { status: st.status, current: st.current };
      }
      return {
        version: 2,
        activeRole: this.getCurrentRole(),
        chapterIndex: this.chapterIndex,
        sagaDone: this.sagaDone,
        victoryClaimed: this.victoryClaimed,
        completedCount: this.completedCount,
        taskProgress: { ...this.taskProgress },
        sideQuestStates,
        dailyQuests: this.dailyQuests.map((q) => ({
          ...q,
          reward: { ...q.reward },
        })),
      };
    }

    deserialize(data) {
      if (!data || typeof data !== "object") {
        return;
      }
      if (data.activeRole && VALID_ROLES.includes(data.activeRole)) {
        this.activeRole = data.activeRole;
      }
      if (Number.isFinite(data.chapterIndex)) {
        this.chapterIndex = Math.max(0, Math.min(SAGA_CHAPTERS.length - 1, Math.floor(data.chapterIndex)));
      }
      this.sagaDone = Boolean(data.sagaDone);
      this.victoryClaimed = Boolean(data.victoryClaimed);
      if (Number.isFinite(data.completedCount)) {
        this.completedCount = Math.max(0, Math.floor(data.completedCount));
      }

      // Restore v2 taskProgress map
      this.taskProgress = {};
      if (data.taskProgress && typeof data.taskProgress === "object") {
        for (const [taskId, val] of Object.entries(data.taskProgress)) {
          if (Number.isFinite(val)) {
            this.taskProgress[taskId] = Math.max(0, Math.floor(val));
          }
        }
      } else if (Array.isArray(data.chapterProgress)) {
        // Graceful fallback migration for v1 array-based saves
        SAGA_CHAPTERS.forEach((ch, cIdx) => {
          const savedArr = Array.isArray(data.chapterProgress[cIdx]) ? data.chapterProgress[cIdx] : [];
          const tasks = this.getChapterTasks(cIdx);
          tasks.forEach((task, tIdx) => {
            const val = Number(savedArr[tIdx]) || 0;
            if (val > 0) {
              this.taskProgress[task.id] = Math.min(task.target, Math.floor(val));
            }
          });
        });
      }

      // Restore side quests
      for (const def of OPTIONAL_SIDE_QUESTS) {
        const saved = data.sideQuestStates && data.sideQuestStates[def.id];
        if (saved && typeof saved === "object") {
          const validStatuses = ["available", "active", "ready", "claimed"];
          const status = validStatuses.includes(saved.status) ? saved.status : "available";
          const current = Math.max(0, Math.min(def.target, Math.floor(Number(saved.current) || 0)));
          this.sideQuestStates[def.id] = { status, current };
        } else {
          this.sideQuestStates[def.id] = { status: "available", current: 0 };
        }
      }

      if (Array.isArray(data.dailyQuests) && data.dailyQuests.length > 0) {
        this.dailyQuests = data.dailyQuests.map((q) => ({
          id: q.id || "daily_custom",
          event: q.event || "chop_wood",
          title: q.title || "Village Errand",
          label: q.label || "Help the settlement",
          current: Math.max(0, Number(q.current) || 0),
          target: Math.max(1, Number(q.target) || 1),
          waypointKey: q.waypointKey || "storage",
          reward: {
            silver: Math.max(0, Number(q.reward?.silver) || 3),
            renown: Math.max(0, Number(q.reward?.renown) || 3),
          },
          completed: Boolean(q.completed),
        }));
      }

      if (this.progress && typeof this.progress.setSagaLevel === "function") {
        this.progress.setSagaLevel(this.sagaDone ? 9 : this.chapterIndex + 1, true);
      }
    }
  }

  namespace.QuestSystem = QuestSystem;
})(window.VikingGame = window.VikingGame || {});
