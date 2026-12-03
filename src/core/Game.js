// ═══════════════════════════════════════════════════════════════
//  Game.js — Fjord & Flame: Viking Survival Simulator
//  Integrates 8-Chapter Role-Specific Saga, Level Progress Tracker,
//  Profession Expeditions (Warrior Sea Raids, Fisherman Voyages,
//  Blacksmith Masterwork Forging, Shepherd Highland Drives),
//  Optional Villager Side Quests, Dynamic Micro-Cutscenes,
//  Surging Forge Flames, and Post-Jarl Village Governance & Economy.
// ═══════════════════════════════════════════════════════════════
(function attachGame(namespace) {
  const { THREE } = window;
  const SAVE_KEY = "fjord_and_flame_viking_save_v2";

  const LOC_ZONES = [
    { label: "Great Longhouse", cx: 0, cz: -4, r: 17 },
    { label: "Village Square", cx: 0, cz: 12, r: 19 },
    { label: "Blacksmith's Forge", cx: 22, cz: 12, r: 14 },
    { label: "Village Storehouse", cx: -21, cz: 18, r: 14 },
    { label: "Herb Garden", cx: 17, cz: 28, r: 12 },
    { label: "Warrior Training Arena", cx: 0, cz: -56, r: 24 },
    { label: "Shepherd's Pasture", cx: -54, cz: -46, r: 18 },
    { label: "Highland Cairn", cx: -48, cz: -68, r: 14 },
    { label: "Timber Logging Grove", cx: -56, cz: -12, r: 18 },
    { label: "Granite Stone Quarry", cx: 56, cz: -34, r: 18 },
    { label: "Deep Iron Ore Vein", cx: 64, cz: -44, r: 14 },
    { label: "Harbor Bay & Pier", cx: 54, cz: 70, r: 28 },
    { label: "Berry Woods", cx: -42, cz: 34, r: 13 },
    { label: "Eastern Berry Slope", cx: 46, cz: -6, r: 13 },
    { label: "Northern Ridge", cx: -24, cz: -72, r: 16 },
  ];

  function getLocationLabel(x, z) {
    let best = "Northern Wilds";
    let bestDist = Infinity;
    for (const zDef of LOC_ZONES) {
      const d = Math.hypot(x - zDef.cx, z - zDef.cz);
      if (d < zDef.r && d < bestDist) {
        best = zDef.label;
        bestDist = d;
      }
    }
    return best;
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.hemiLight = null;
      this.ambientLight = null;
      this.sunLight = null;

      this.input = null;
      this.time = new namespace.Time();
      this.world = null;
      this.player = null;
      this.boat = null;
      this.villagers = [];
      this.effects = null;
      this.audio = new namespace.AudioSystem();
      this.dayNight = null;
      this.weather = null;

      this.stats = new namespace.StatsSystem();
      this.progress = new namespace.VillageProgressSystem();
      this.quests = new namespace.QuestSystem(this.progress);
      this.jarl = new namespace.JarlSystem();
      this.interactions = new namespace.InteractionSystem();
      this.hud = new namespace.HUD();

      // Core game state
      this.started = false;
      this.paused = false;
      this.mode = "onFoot"; // onFoot | boat | fishing | smithing | combat | seaRaid | cutscene
      this.menuState = { open: false, options: [] };
      this.activeMenuSource = null;

      this.message = "Follow the golden diamond on your compass to begin your 8-Chapter Saga.";
      this.messageTimer = 0;
      this.locationLabel = "Village Square";
      this.forceCameraSnap = false;
      this.previewAngle = 0.55;

      // Cooldowns & timers
      this.boatCooldown = 0;
      this.fishCooldown = 0;
      this.warningCooldown = 0;
      this.taskCooldowns = {
        wood: 0,
        stone: 0,
        deepOre: 0,
        sheep: 0,
        highland: 0,
        garden: 0,
        combat: 0,
        moor: 0,
        seaRaid: 0,
        repairNet: 0,
      };
      this.berryCooldowns = [0, 0, 0];

      // Sleep / collapse fade transitions
      this.transitionState = null;
      this.victoryShown = false;

      // Cinematic micro-cutscene controller
      this.cutscene = null;

      // Key edge latches
      this.heldKeys = {};

      // Fishing minigame state
      this.fishingStage = "inactive";
      this.fishingTimer = 0;
      this.fishingBiteDuration = 2.0;
      this.fishingRig = null;
      this.fishingLine = null;
      this.fishingBobber = null;
      this._rodTip = new THREE.Vector3(0.75, 1.5, -1.6);

      // Boat net fishing
      this.netPending = false;
      this.netCastTime = 0;
      this.netSoakDuration = 14;
      this.netCastPos = new THREE.Vector3();

      // Smithing minigame
      this.smithingRecipeId = "hooks";
      this.smithingPhase = 0;
      this.smithingNeedle = 0.5;
      this.smithingHits = 0;
      this.smithingMisses = 0;
      this.smithingTargetHits = 3;
      this.smithingZoneStart = 0.36;
      this.smithingZoneEnd = 0.64;

      // Arena & Sea Raid combat minigame
      this.combatType = "train"; // train | spar | seaRaid
      this.combatPhase = 0;
      this.combatNeedle = 0.5;
      this.combatHits = 0;
      this.combatMisses = 0;
      this.combatTargetHits = 3;
      this.combatZoneStart = 0.34;
      this.combatZoneEnd = 0.66;
      this.activeRaidSpot = null;

      // Subtle runic ground markers
      this.markers = [];

      // Scratch vectors
      this._camOffset = new THREE.Vector3();
      this._camPos = new THREE.Vector3();
      this._camTarget = new THREE.Vector3();
      this._xAxis = new THREE.Vector3(1, 0, 0);
      this._yAxis = new THREE.Vector3(0, 1, 0);
    }

    init() {
      this.setupRenderer();
      this.setupScene();
      this.setupWorld();
      this.setupVillagers();
      this.setupInteractions();
      this.setupMarkers();
      this.setupUi();
      this.handleResize();

      window.addEventListener("resize", () => this.handleResize());
      this.input.setPointerLockAllowed(false);
      this.startLoop();
    }

    setupRenderer() {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
    }

    setupScene() {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.Fog(0x95b2c4, 95, 340);

      this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 700);
      this.scene.add(this.camera);

      this.input = new namespace.Input(this.canvas);

      this.hemiLight = new THREE.HemisphereLight(0xcbe0f2, 0x4b5b44, 0.62);
      this.ambientLight = new THREE.AmbientLight(0xdce6f0, 0.28);
      this.sunLight = new THREE.DirectionalLight(0xfff1d2, 1.35);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.04;
      this.scene.add(this.hemiLight, this.ambientLight, this.sunLight, this.sunLight.target);

      this.dayNight = new namespace.DayNightSystem(
        this.scene,
        this.ambientLight,
        this.sunLight,
        this.renderer,
        this.hemiLight
      );
      this.weather = new namespace.WeatherSystem(this.scene);
      this._buildFishingRig();
    }

    _buildFishingRig() {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6c4a2e, roughness: 0.85 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x38281c, roughness: 0.8 });
      const bobberMat = new THREE.MeshStandardMaterial({ color: 0xd44a2a, roughness: 0.5 });

      this.fishingRig = new THREE.Group();
      this.fishingRig.visible = false;
      this.fishingRig.position.set(0.42, -0.52, -0.78);
      this.fishingRig.rotation.set(0.14, 0.16, 0);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 0.95, 7), woodMat);
      handle.position.set(0.08, 0.25, -0.18);
      handle.rotation.set(0.32, 0, -0.45);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.024, 2.1, 6), woodMat);
      rod.position.set(0.26, 0.86, -0.72);
      rod.rotation.set(0.54, 0, -0.72);

      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), darkMat);
      reel.position.set(0.1, 0.22, -0.16);
      reel.rotation.z = Math.PI / 2;

      const linePositions = new Float32Array(6);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
      this.fishingLine = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xe6e0cf })
      );

      this.fishingBobber = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bobberMat);
      this.fishingBobber.position.copy(this._rodTip);

      this.fishingRig.add(handle, rod, reel, this.fishingLine, this.fishingBobber);
      this.camera.add(this.fishingRig);
    }

    setupWorld() {
      this.world = new namespace.World(this.scene);
      this.world.build();

      this.player = new namespace.Player(this.world);
      this.boat = new namespace.Boat(this.world);
      this.scene.add(this.player.group);
      this.scene.add(this.boat.group);

      this.effects = new namespace.WorldEffects(this.scene, this.world);
      this._syncWorldVisuals();
    }

    _syncWorldVisuals() {
      this.world.applyUpgradeVisuals(this.progress.upgrades);
      if (typeof this.world.applyJarlHouses === "function") {
        this.world.applyJarlHouses(this.jarl.builtHouses);
      }
      if (typeof this.world.applyJarlDecisionVisuals === "function") {
        this.world.applyJarlDecisionVisuals(this.jarl.decisions);
      }
    }

    setupVillagers() {
      if (!namespace.Villager) return;
      const w = this.world;
      const portalOf = (name) => w.housePortals.find((p) => p.name === name)?.outside ?? w.villageCenter;

      const specs = [
        {
          name: "Bjorn the Smith",
          gender: "male",
          build: "warrior",
          height: 1.08,
          helmet: false,
          accessory: "hammer",
          colors: { tunic: 0x5c3c28, trim: 0x2b1a12, hair: 0x2a1b10 },
          schedule: [
            { start: 0, end: 0.25, target: portalOf("smith house"), text: "The bellows sleep until dawn, traveler." },
            { start: 0.25, end: 0.72, target: w.forgePoint.clone().add(new THREE.Vector3(-2.6, 0, 1.8)), lookAt: w.forgePoint, text: "Blacksmiths can forge Runed Blades and Longship Anchors at my anvil — watch the flames roar!" },
            { start: 0.72, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(3.4, 0, 1.2)), lookAt: w.bonfirePoint, text: "A hot fire takes the iron-ache out of the arms." },
          ],
        },
        {
          name: "Sigrid the Fisher",
          gender: "female",
          build: "average",
          height: 0.96,
          accessory: "basket",
          colors: { tunic: 0x35546a, trim: 0x1d3140, hair: 0x8a5b32 },
          schedule: [
            { start: 0, end: 0.24, target: portalOf("fisher house"), text: "Cold mist rolls off the bay before sunrise." },
            { start: 0.24, end: 0.68, target: w.harborCenter.clone().add(new THREE.Vector3(-3, 0, -2)), lookAt: w.boatStart, text: "Fishermen should sail to the glowing sea shoals for rich expeditions, and mend harbor nets at the quay!" },
            { start: 0.68, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(-3.2, 0, 2.0)), lookAt: w.bonfirePoint, text: "Salt wind chills the bone faster than mountain snow." },
          ],
        },
        {
          name: "Inga the Shepherd",
          gender: "female",
          build: "average",
          height: 0.94,
          accessory: "staff",
          colors: { tunic: 0x5b7048, trim: 0x334028, hair: 0x6e4a2d },
          schedule: [
            { start: 0, end: 0.25, target: portalOf("shepherd house"), text: "The lambs huddle close when frost bites." },
            { start: 0.25, end: 0.70, target: w.sheepFieldPoint.clone().add(new THREE.Vector3(4.5, 0, 3.2)), lookAt: w.sheepFieldPoint, text: "Shepherds can lead Highland Flock Drives from the stone cairn north of the pasture!" },
            { start: 0.70, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(-2.6, 0, -2.8)), lookAt: w.bonfirePoint, text: "Warm berries and roasted fish keep a settlement alive." },
          ],
        },
        {
          name: "Eydis the Trader",
          gender: "female",
          build: "slim",
          height: 0.98,
          accessory: "bucket",
          colors: { tunic: 0x7b5d3e, trim: 0x453120, hair: 0x9b6e3c },
          schedule: [
            { start: 0, end: 0.24, target: w.storagePoint.clone().add(new THREE.Vector3(2.8, 0, 2.2)), text: "Opening the shutters early for today's trade." },
            { start: 0.24, end: 0.76, target: w.storagePoint.clone().add(new THREE.Vector3(2.6, 0, 2.4)), lookAt: w.storagePoint, text: "Press [J] anytime to inspect your Road to Jarl progress — and once Jarl, govern our economy!" },
            { start: 0.76, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(2.5, 0, -2.5)), lookAt: w.bonfirePoint, text: "Silver flows best when harbor and forge thrive together." },
          ],
        },
        {
          name: "Torsten the Huskarl",
          gender: "male",
          build: "warrior",
          height: 1.12,
          helmet: true,
          accessory: "axe",
          colors: { tunic: 0x6e2b26, trim: 0x381512, hair: 0x4b321d },
          schedule: [
            { start: 0, end: 0.24, target: portalOf("warrior house"), text: "A warrior sleeps with one hand on his haft." },
            { start: 0.24, end: 0.74, target: w.arenaPoint.clone().add(new THREE.Vector3(9.5, 0, 7.0)), lookAt: w.arenaPoint, text: "Warriors! Enemy raider longships lurk off our northern skerries — sail out and smash their shields!" },
            { start: 0.74, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(0.5, 0, -3.6)), lookAt: w.bonfirePoint, text: "Conquer all 8 chapters to claim the High Seat in the Great Longhouse." },
          ],
        },
        {
          name: "Halfdan the Woodsman",
          gender: "male",
          build: "stocky",
          height: 1.04,
          accessory: "axe",
          colors: { tunic: 0x4c5d46, trim: 0x2a3525, hair: 0x3d2a18 },
          schedule: [
            { start: 0, end: 0.26, target: portalOf("ridge house"), text: "Pine resin smells sharp in the morning frost." },
            { start: 0.26, end: 0.68, target: w.woodPoint.clone().add(new THREE.Vector3(4.5, 0, 2.8)), lookAt: w.woodPoint, text: "Craft an Iron Woodaxe at the forge to haul extra timber and granite every swing." },
            { start: 0.68, end: 1.0, target: w.bonfirePoint.clone().add(new THREE.Vector3(-3.8, 0, -0.4)), lookAt: w.bonfirePoint, text: "The hearth never dies if we keep the woodpile tall." },
          ],
        },
      ];

      this.villagers = specs.map((spec) => {
        const villager = new namespace.Villager(this.world, spec);
        this.scene.add(villager.group);
        return villager;
      });
    }

    setupMarkers() {
      const w = this.world;
      this._addRuneMarker(w.roleStonePoint, 0xe8ba5c, 1.35, () => this.mode === "onFoot");
      this._addRuneMarker(w.upgradeTablePoint, 0xf2c96b, 1.45, () => this.mode === "onFoot");
      this._addRuneMarker(w.forgePoint, 0xee7b38, 1.4, () => this.mode === "onFoot");
      this._addRuneMarker(w.storagePoint, 0xd8be78, 1.4, () => this.mode === "onFoot");
      this._addRuneMarker(w.woodPoint, 0xb88652, 1.3, () => this.mode === "onFoot");
      this._addRuneMarker(w.stonePoint, 0xa8b2be, 1.3, () => this.mode === "onFoot");
      if (w.deepOrePoint) {
        this._addRuneMarker(w.deepOrePoint, 0x5cc5e6, 1.35, () => this.mode === "onFoot");
      }
      this._addRuneMarker(w.sheepFieldPoint, 0xc9d690, 1.5, () => this.mode === "onFoot");
      if (w.highlandPoint) {
        this._addRuneMarker(w.highlandPoint, 0x8de08a, 1.5, () => this.mode === "onFoot");
      }
      this._addRuneMarker(w.gardenPoint, 0x8cc468, 1.25, () => this.mode === "onFoot");
      this._addRuneMarker(w.arenaPoint, 0xd94b36, 1.7, () => this.mode === "onFoot");
      this._addRuneMarker(w.fishingStandPoint, 0x6fd0de, 1.35, () => this.mode === "onFoot");
      this._addRuneMarker(w.boatMoorPoint, 0x7fd8f0, 1.8, () => this.mode === "boat");
      for (const bp of w.berryPoints) {
        this._addRuneMarker(bp, 0xb2548a, 1.15, () => this.mode === "onFoot");
      }
    }

    _addRuneMarker(position, color, radius, enabled) {
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const group = new THREE.Group();
      const fill = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.64, 24), fillMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.02;
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.78, radius, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(fill, ring);
      this.scene.add(group);
      this.markers.push({ mesh: group, position, enabled, ringMat, fillMat });
    }

    updateMarkers(elapsed) {
      for (const m of this.markers) {
        const visible = !m.enabled || m.enabled();
        m.mesh.visible = visible;
        if (!visible) continue;
        const y = this.world.getGroundHeightAt(m.position.x, m.position.z);
        const pulse = Math.sin(elapsed * 2.6 + m.position.x * 0.12 + m.position.z * 0.09);
        m.mesh.position.set(m.position.x, y + 0.05, m.position.z);
        m.mesh.scale.setScalar(1 + pulse * 0.05);
        m.ringMat.opacity = 0.48 + pulse * 0.12;
        m.fillMat.opacity = 0.09 + pulse * 0.03;
      }
    }

    setupInteractions() {
      const w = this.world;

      // 1. Role Runestone
      this.interactions.register({
        position: w.roleStonePoint,
        radius: 4.5,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Pledge your Viking Calling at the Role Stone",
        menuOptions: () => this._buildRoleMenu(),
      });

      // 2. Settlement Upgrade Table (plus quick link to Jarl's Council!)
      this.interactions.register({
        position: w.upgradeTablePoint,
        radius: 4.8,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Open Settlement Construction, Upgrades & Jarl Council",
        menuOptions: () => this._buildUpgradeMenu(),
      });

      // 3. Blacksmith's Forge (includes Blacksmith Special Commissions!)
      this.interactions.register({
        position: w.forgePoint,
        radius: 5.2,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Work the Forge, Cook Meals & Craft Viking Gear",
        menuOptions: () => this._buildForgeMenu(),
      });

      // 4. Village Storehouse / Market
      this.interactions.register({
        position: w.storagePoint,
        radius: 5.2,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Trade, Buy Provisions & Donate to the Village",
        menuOptions: () => this._buildStorehouseMenu(),
      });

      // 5. Warrior Training Arena
      this.interactions.register({
        position: w.arenaPoint,
        radius: 8.5,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Enter Warrior Training, Patrol & Combat Trials",
        menuOptions: () => this._buildArenaMenu(),
      });

      // 6. Village Bonfire
      this.interactions.register({
        position: w.bonfirePoint,
        radius: 4.8,
        priority: 2.5,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open,
        label: () => "[E] Cook a Hot Meal over the Village Bonfire",
        action: () => this._cookMealAction(w.bonfirePoint),
      });

      // 7. Dock Fishing
      this.interactions.register({
        position: w.fishingStandPoint,
        radius: 4.0,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.fishCooldown <= 0,
        label: () => "[E] Fish from the Harbor Pier",
        action: () => this.startFishing(),
      });

      // 8. Harbor Quay — Board Boat [F] + Mend Fishing Nets [R] (Fisherman Special!)
      this.interactions.register({
        position: () => this.boat.group.position,
        radius: 12.5,
        priority: 3,
        key: "KeyF",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.boatCooldown <= 0,
        label: () => "[F] Board the Viking Longship",
        action: () => this._boardBoat(),
      });

      this.interactions.register({
        position: w.boatBubblePoint,
        radius: 5.8,
        priority: 2.6,
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.boatCooldown <= 0,
        options: [
          {
            key: "KeyF",
            label: () => "[F] Launch & Board Longship",
            action: () => this._boardBoat(),
          },
          {
            key: "KeyR",
            label: () =>
              this.progress.role === "fisherman"
                ? "[R] Mend Harbor Nets (1 Repair Part)"
                : "[R] Harbor Nets (Fisherman Calling)",
            action: () => {
              if (this.progress.role !== "fisherman") {
                this.showMessage("Only a Fisherman knows the harbor net knots. Pledge Fisherman at the Role Stone.");
                this.audio.playWarning();
                return;
              }
              if (this.taskCooldowns.repairNet > 0) {
                this.showMessage("Harbor nets are freshly mended.");
                return;
              }
              const res = this.progress.repairFishingNet();
              this.showMessage(res.message);
              if (res.ok) {
                this.taskCooldowns.repairNet = 8;
                this.player.playAction("pickup", 1.1);
                this.audio.playPickup();
                this.effects.burstGold(w.boatBubblePoint);
                this._emitQuestEvent("repair_net", 1);
              } else {
                this.audio.playWarning();
              }
            },
          },
        ],
      });

      this.interactions.register({
        position: w.boatMoorPoint,
        radius: 12,
        priority: 3,
        key: "KeyR",
        enabled: () => this.mode === "boat" && this.taskCooldowns.moor <= 0,
        label: () => "[R] Moor Longship at the Harbor Pier",
        action: () => {
          this.boat.group.position.set(w.boatMoorPoint.x, 0.25, w.boatMoorPoint.z);
          this.boat.group.rotation.y = -0.6;
          this.boat.speed = 0;
          this.taskCooldowns.moor = 1.0;
          this.audio.playInteract();
          this.showMessage("Longship moored safely beside the pier.");
        },
      });

      // 9. Gathering Nodes (Wood, Stone, Deep Ore Vein, Sheep, Highland Flock Drive, Garden, 3 Berry Groves)
      this.interactions.register({
        position: w.woodPoint,
        radius: 5.0,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.taskCooldowns.wood <= 0 && !this.player.isActionActive(),
        label: () => "[E] Chop Timber in the Pine Grove",
        action: () => {
          if (!this.stats.spendStamina(12)) {
            this.showMessage("Too winded to swing your axe — pause to catch your breath.");
            return;
          }
          this.taskCooldowns.wood = 1.4;
          this.player.playAction("chop", 1.1);
          this.audio.playChop();
          window.setTimeout(() => {
            const before = this.progress.resources.wood;
            const msg = this.progress.gatherWood();
            const gained = this.progress.resources.wood - before;
            this.effects.burstWoodChips(this.world.woodPoint);
            this.audio.playPickup();
            this.showMessage(msg);
            this._emitQuestEvent("chop_wood", Math.max(1, gained));
          }, 480);
        },
      });

      this.interactions.register({
        position: w.stonePoint,
        radius: 5.0,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.taskCooldowns.stone <= 0 && !this.player.isActionActive(),
        label: () => "[E] Quarry Nordic Granite",
        action: () => {
          if (!this.stats.spendStamina(14)) {
            this.showMessage("Too exhausted to quarry stone right now.");
            return;
          }
          this.taskCooldowns.stone = 1.5;
          this.player.playAction("mine", 1.2);
          this.audio.playMine();
          window.setTimeout(() => {
            const before = this.progress.resources.stone;
            const msg = this.progress.gatherStone();
            const gained = this.progress.resources.stone - before;
            this.effects.burstStoneChips(this.world.stonePoint);
            this.audio.playPickup();
            this.showMessage(msg);
            this._emitQuestEvent("mine_stone", Math.max(1, gained));
          }, 520);
        },
      });

      // Blacksmith Deep Iron Ore Vein
      if (w.deepOrePoint) {
        this.interactions.register({
          position: w.deepOrePoint,
          radius: 5.0,
          priority: 3,
          key: "KeyE",
          enabled: () => this.mode === "onFoot" && !this.menuState.open && this.taskCooldowns.deepOre <= 0 && !this.player.isActionActive(),
          label: () =>
            this.progress.role === "blacksmith"
              ? "[E] Mine Rich Nordic Iron Vein (Blacksmith Bonus)"
              : "[E] Mine Deep Ore Vein",
          action: () => {
            if (!this.stats.spendStamina(14)) {
              this.showMessage("Catch your breath before mining the deep ore vein.");
              return;
            }
            this.taskCooldowns.deepOre = 2.0;
            this.player.playAction("mine", 1.2);
            this.audio.playMine();
            window.setTimeout(() => {
              const before = this.progress.resources.stone;
              this.progress.gatherStone();
              if (this.progress.role === "blacksmith") {
                this.progress.addResource("stone", 1);
                this.progress.reputation += 0.8;
              }
              const gained = this.progress.resources.stone - before;
              this.effects.burstSparks(w.deepOrePoint);
              this.audio.playSmithHit(1.25);
              this.showMessage(`Mined ${gained} rich iron-bearing granite from the Deep Ore Vein!`);
              this._emitQuestEvent("mine_stone", Math.max(1, gained));
            }, 520);
          },
        });
      }

      this.interactions.register({
        position: w.sheepFieldPoint,
        radius: 6.5,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && this.taskCooldowns.sheep <= 0 && !this.player.isActionActive(),
        label: () => "[E] Tend Flock & Shear Warm Wool",
        action: () => {
          if (!this.stats.spendStamina(10)) {
            this.showMessage("Catch your breath before tending the flock.");
            return;
          }
          this.taskCooldowns.sheep = 2.2;
          this.player.playAction("shear", 1.3);
          this.audio.playInteract();
          window.setTimeout(() => {
            const before = this.progress.resources.wool;
            const msg = this.progress.tendSheep();
            const gained = this.progress.resources.wool - before;
            this.effects.burstGold(this.world.sheepFieldPoint);
            this.audio.playPickup();
            this.showMessage(msg);
            this._emitQuestEvent("shear_wool", Math.max(1, gained));
          }, 580);
        },
      });

      // Shepherd Exclusive Highland Flock Drive (with Scenic Cutscene!)
      if (w.highlandPoint) {
        this.interactions.register({
          position: w.highlandPoint,
          radius: 6.0,
          priority: 3,
          key: "KeyE",
          enabled: () => this.mode === "onFoot" && !this.menuState.open && !this.player.isActionActive(),
          label: () =>
            this.progress.role === "shepherd"
              ? (this.taskCooldowns.highland > 0
                  ? `Flock resting on the ridge (${Math.ceil(this.taskCooldowns.highland)}s)`
                  : "[E] Lead Shepherd's Highland Flock Drive")
              : "[E] Highland Cairn (Shepherd Exclusive Expedition)",
          action: () => {
            if (this.progress.role !== "shepherd") {
              this.showMessage("Only a Shepherd can lead Highland Flock Drives. Pledge Shepherd at the Role Stone.");
              this.audio.playWarning();
              return;
            }
            if (this.taskCooldowns.highland > 0) {
              this.showMessage(`Wait ${Math.ceil(this.taskCooldowns.highland)}s before the next flock drive.`);
              return;
            }
            this._startHighlandFlockCutscene();
          },
        });
      }

      this.interactions.register({
        position: w.gardenPoint,
        radius: 4.8,
        priority: 3,
        key: "KeyE",
        enabled: () => this.mode === "onFoot" && !this.menuState.open && !this.player.isActionActive(),
        label: () =>
          this.taskCooldowns.garden > 0
            ? `Herb Garden regrowing (${Math.ceil(this.taskCooldowns.garden)}s)`
            : "[E] Harvest Herbs & Hearth Rations",
        action: () => {
          if (this.taskCooldowns.garden > 0) {
            this.showMessage(`The herb beds need ${Math.ceil(this.taskCooldowns.garden)}s to regrow.`);
            return;
          }
          this.taskCooldowns.garden = 45;
          this.player.playAction("pickup", 1.0);
          this.audio.playPickup();
          this.progress.addResource("bread", 1);
          this.progress.addResource("berries", 2);
          this.effects.burstGold(w.gardenPoint);
          this.showMessage("Harvested fresh herbs, 1 Bread ration & 2 Berries!");
          this._emitQuestEvent("gather_berries", 2);
        },
      });

      w.berryPoints.forEach((bp, idx) => {
        this.interactions.register({
          position: bp,
          radius: 4.5,
          priority: 3,
          key: "KeyE",
          enabled: () => this.mode === "onFoot" && !this.menuState.open && !this.player.isActionActive(),
          label: () =>
            this.berryCooldowns[idx] > 0
              ? `Berry bushes regrowing (${Math.ceil(this.berryCooldowns[idx])}s)`
              : "[E] Forage Wild Northern Berries",
          action: () => {
            if (this.berryCooldowns[idx] > 0) {
              this.showMessage(`These bushes need ${Math.ceil(this.berryCooldowns[idx])}s to bear fruit again.`);
              return;
            }
            this.berryCooldowns[idx] = 35;
            this.player.playAction("pickup", 1.0);
            this.audio.playPickup();
            const before = this.progress.resources.berries;
            const msg = this.progress.gatherBerries();
            const gained = this.progress.resources.berries - before;
            this.effects.burstWoodChips(bp);
            this.showMessage(msg);
            this._emitQuestEvent("gather_berries", Math.max(1, gained));
          },
        });
      });

      // 10. Villagers — Dialogue + Optional Side Quests Menu!
      for (const villager of this.villagers) {
        this.interactions.register({
          position: () => villager.group.position,
          radius: 3.8,
          priority: 2.2,
          key: "KeyE",
          enabled: () => this.mode === "onFoot" && !this.menuState.open,
          label: () => {
            const sq = this.quests.getVillagerSideQuest(villager.spec.name);
            if (sq && sq.status === "ready") return `[E] Turn in "${sq.title}" to ${villager.spec.name}!`;
            if (sq && sq.status === "available") return `[E] Speak with ${villager.spec.name} (Optional Side Quest!)`;
            return `[E] Speak with ${villager.spec.name}`;
          },
          menuOptions: () => this._buildVillagerMenu(villager),
        });
      }

      // 11. House Portals (Enter / Leave / Sleep & Rest)
      for (const portal of w.housePortals) {
        this.interactions.register({
          position: portal.outside,
          radius: 3.4,
          priority: 1,
          key: "KeyE",
          enabled: () => this.mode === "onFoot" && !this.menuState.open,
          label: () => `[E] Enter ${this._formatPortalName(portal.name)}`,
          action: () => {
            this.player.teleport(portal.inside);
            this.forceCameraSnap = true;
            this.audio.playInteract();
            this.showMessage(`Stepped inside ${this._formatPortalName(portal.name)}. Warm hearth shelter.`);
            if (portal.name === "longhouse") {
              this._emitQuestEvent("enter_longhouse", 1);
            }
          },
        });

        this.interactions.register({
          position: portal.inside,
          radius: 4.5,
          priority: 2,
          enabled: () => this.mode === "onFoot" && !this.menuState.open,
          options: [
            {
              key: "KeyE",
              label: () => `[E] Leave ${this._formatPortalName(portal.name)}`,
              action: () => {
                this.player.teleport(portal.outside);
                this.forceCameraSnap = true;
                this.audio.playInteract();
                this.showMessage("Stepped back out into the fjord air.");
              },
            },
            {
              key: "KeyR",
              label: () => "[R] Sleep until Dawn (Heal, Warmth, Daily Tax & New Quests)",
              action: () => this._startSleep(portal),
            },
          ],
        });
      }
    }

    _formatPortalName(name) {
      return name
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }

    // ── Dynamic Interactive Work Menus ────────────────────────
    _openMenu(menuSpec, sourceRef) {
      this.activeMenuSource = sourceRef;
      this.menuState = { open: true, ...menuSpec };
      this.input.setPointerLockAllowed(false);
      this.input.clearLookDelta();
      this.audio.playInteract();
    }

    _closeMenu() {
      this.menuState = { open: false, options: [] };
      this.activeMenuSource = null;
      this.hud.renderMenu(this.menuState);
      if (this.started && !this.paused && !this.hud.isMapOpen() && !this.hud.isSagaModalOpen() && !this.cutscene) {
        this.input.setPointerLockAllowed(true);
      }
      this.input.clearLookDelta();
    }

    _refreshMenuIfOpen() {
      if (!this.menuState.open || !this.activeMenuSource) return;
      const rebuilt = this.activeMenuSource();
      this.menuState = { open: true, ...rebuilt };
    }

    _handleMenuSelection(index) {
      if (!this.menuState.open) return;
      const opt = this.menuState.options?.[index];
      if (!opt) return;
      if (opt.disabled) {
        this.showMessage(opt.disabledMessage || "You do not have the required materials yet.");
        this.audio.playWarning();
        return;
      }
      const keepOpen = opt.keepOpen === true;
      if (!keepOpen) {
        this._closeMenu();
      }
      opt.action?.();
      if (keepOpen) {
        this._refreshMenuIfOpen();
      }
    }

    _buildVillagerMenu(villager) {
      const sq = this.quests.getVillagerSideQuest(villager.spec.name);
      const dialogue = villager.getDialogue(this.dayNight.time, this.weather.getLabel(), {
        role: this.progress.role,
        rank: this.progress.getRankLabel(),
        isNight: this.dayNight.isNight(),
      });

      const options = [
        {
          title: `Listen to ${villager.spec.name}`,
          note: "Talk",
          description: dialogue,
          action: () => {
            this.showMessage(dialogue);
            this._emitQuestEvent("talk_villager", 1);
          },
        },
      ];

      if (sq) {
        if (sq.status === "available") {
          options.push({
            title: `Accept Optional Quest: ${sq.title}`,
            note: sq.rewardText,
            description: `${sq.introDialogue} — Goal: ${sq.label}`,
            action: () => {
              const res = this.quests.acceptSideQuest(sq.id);
              this.audio.playQuestComplete();
              this.showMessage(res.message);
              this.hud.showToast("Optional Quest Accepted", `${sq.title}: ${sq.label}`, "info");
              this._emitQuestEvent("talk_villager", 1);
            },
          });
        } else if (sq.status === "ready") {
          options.push({
            title: `Complete & Claim: ${sq.title}`,
            note: sq.rewardText,
            description: sq.completeDialogue,
            action: () => {
              const res = this.quests.claimSideQuest(sq.id, this.progress);
              if (res.ok) {
                this.audio.playVikingHorn();
                this.effects.burstCelebration(villager.group.position);
                this.showMessage(res.message);
                this.hud.showToast(`Side Quest Complete: ${sq.title}`, sq.rewardText, "gold");
                if (res.notifications?.length) {
                  this._handleQuestNotifications(res.notifications);
                }
                this.saveGame(true);
              }
            },
          });
        } else if (sq.status === "active") {
          options.push({
            title: `In Progress: ${sq.title} (${sq.current}/${sq.target})`,
            note: "Active",
            description: `${sq.activeDialogue} — ${sq.label}`,
            disabled: true,
            disabledMessage: `Finish ${sq.label} (${sq.current}/${sq.target}) then return to ${villager.spec.name}.`,
          });
        } else if (sq.status === "claimed") {
          options.push({
            title: `Completed: ${sq.title} ✓`,
            note: "Done",
            description: `${villager.spec.name} remembers your help with gratitude.`,
            disabled: true,
          });
        }
      }

      return {
        title: villager.spec.name,
        subtitle: dialogue,
        footer: "Press 1–2 or click an option · Q to close",
        options,
      };
    }

    _buildRoleMenu() {
      const roles = this.progress.getRoles();
      return {
        title: "Village Role Runestone",
        subtitle: `Current Calling: ${this.progress.getRoleLabel()} — Each calling unlocks exclusive Saga expeditions & perks!`,
        footer: "Press 1–4 or click a calling · Q to close",
        options: roles.map((r) => ({
          title: `${r.label}${r.id === this.progress.role ? " (Active)" : ""}`,
          note: r.id === this.progress.role ? "Equipped" : "Pledge",
          description: r.perk,
          disabled: r.id === this.progress.role,
          disabledMessage: `You already walk the path of the ${r.label}.`,
          action: () => {
            const res = this.progress.selectRole(r.id);
            this.player.setRoleVisual(r.id);
            this.audio.playQuestComplete();
            this.showMessage(res.message);
            this.hud.showToast("Calling Pledged", `${r.label} — Role-specific Saga tasks updated!`, "info");
          },
        })),
      };
    }

    _buildForgeMenu() {
      const recipes = this.progress.getSmithingRecipeList();
      const gearList = this.progress.getGearList();
      const canFishMeal = this.progress.hasResources({ fish: 1, wood: 1 });
      const canBerryMeal = this.progress.hasResources({ berries: 3, wood: 1 });

      const options = [];
      for (const rec of recipes) {
        const tag = rec.id === "runeBlade" || rec.id === "shipAnchor" ? " ★" : "";
        options.push({
          title: `${rec.name}${tag}`,
          note: rec.costText,
          description: `${rec.description} (Anvil Timing — Watch the Forge Flames Roar!)`,
          disabled: !rec.canAfford,
          disabledMessage: `Need ${rec.costText} to forge ${rec.name}.`,
          action: () => this.startSmithing(rec.id),
        });
      }

      options.push({
        title: "Cook Hot Meal (Fish or Berries)",
        note: canFishMeal ? "1 Fish, 1 Wood" : "3 Berries, 1 Wood",
        description: "Restores +50 Hunger, +35 Warmth, +25 Stamina & +18 Health.",
        disabled: !canFishMeal && !canBerryMeal,
        disabledMessage: "Need (1 Fish + 1 Wood) or (3 Berries + 1 Wood) to cook a Hot Meal.",
        keepOpen: true,
        action: () => this._cookMealAction(this.world.forgePoint),
      });

      for (const g of gearList) {
        options.push({
          title: g.owned ? `${g.name} ✓` : `Craft ${g.name}`,
          note: g.owned ? "Owned" : g.costText,
          description: g.description,
          disabled: g.owned || !g.canAfford,
          disabledMessage: g.owned ? `You already own ${g.name}.` : `Need ${g.costText} to craft ${g.name}.`,
          keepOpen: true,
          action: () => {
            const res = this.progress.craftGear(g.id);
            if (!res.ok) {
              this.showMessage(res.message);
              return;
            }
            this._applyGearVisualsAndPerks();
            this.effects.setForgeFlare(1.0);
            window.setTimeout(() => this.effects.setForgeFlare(0), 1600);
            this.effects.burstGold(this.world.forgePoint);
            this.audio.playQuestComplete();
            this.showMessage(res.message);
            this.hud.showToast("Viking Gear Crafted", res.name, "gold");
            this._emitQuestEvent("craft_gear", 1);
            this.saveGame(true);
          },
        });
      }

      return {
        title: "Blacksmith's Forge & Hearth",
        subtitle:
          this.progress.role === "blacksmith"
            ? "Blacksmith Calling active: ★ Special Runed Blade & Longship Anchor commissions unlocked!"
            : "Hammer glowing iron, cook hot rations, or forge permanent Viking gear.",
        footer: "Press 1–9 or click an option · Q to close",
        options: options.slice(0, 9),
      };
    }

    _buildStorehouseMenu() {
      const res = this.progress.resources;
      const silver = this.progress.silver;
      const options = [
        {
          title: "Sell 2 Fish",
          note: "+3 Silver",
          description: `You carry ${res.fish} Fish.`,
          disabled: res.fish < 2,
          keepOpen: true,
          action: () => this._doBarter("sell-fish", true),
        },
        {
          title: "Sell 2 Wool",
          note: "+4 Silver",
          description: `You carry ${res.wool} Wool.`,
          disabled: res.wool < 2,
          keepOpen: true,
          action: () => this._doBarter("sell-wool", true),
        },
        {
          title: "Sell 2 Iron Hooks",
          note: "+5 Silver",
          description: `You carry ${res.hooks} Hooks.`,
          disabled: res.hooks < 2,
          keepOpen: true,
          action: () => this._doBarter("sell-hooks", true),
        },
        {
          title: "Sell 1 Hand Tool",
          note: "+7 Silver",
          description: `You carry ${res.tools} Tools.`,
          disabled: res.tools < 1,
          keepOpen: true,
          action: () => this._doBarter("sell-tools", true),
        },
        {
          title: "Sell 1 Trade Goods",
          note: "+10 Silver",
          description: `You carry ${res.tradeGoods} Trade Goods.`,
          disabled: res.tradeGoods < 1,
          keepOpen: true,
          action: () => this._doBarter("sell-goods", true),
        },
        {
          title: "Buy 2 Hearth Bread",
          note: "2 Silver",
          description: `You have ${silver} Silver. Restores +32 Hunger.`,
          disabled: silver < 2,
          keepOpen: true,
          action: () => this._doBarter("buy-bread", false),
        },
        {
          title: "Buy 1 Steaming Hot Meal",
          note: "4 Silver",
          description: `You have ${silver} Silver. Great for surviving cold nights.`,
          disabled: silver < 4,
          keepOpen: true,
          action: () => this._doBarter("buy-meal", false),
        },
        {
          title: "Donate 2 Fish or 3 Wood to Village",
          note: "+2.5 Renown, +1 Silver",
          description: "Bolster the settlement's winter stores and build trust.",
          disabled: res.fish < 2 && res.wood < 3,
          keepOpen: true,
          action: () => {
            const kind = res.fish >= 2 ? "fish" : "wood";
            this._doDonate(kind);
          },
        },
        {
          title: "Donate 1 Tool or 2 Repair Parts",
          note: "+3.5–4 Renown, +2 Silver",
          description: "Supply the village crafters and harbor builders.",
          disabled: res.tools < 1 && res.repairParts < 2,
          keepOpen: true,
          action: () => {
            const kind = res.tools >= 1 ? "tools" : "repairParts";
            this._doDonate(kind);
          },
        },
      ];

      return {
        title: "Village Storehouse & Market",
        subtitle: `Silver: ${silver} · Renown: ${Math.floor(this.progress.reputation)} (${this.progress.getRankLabel()})`,
        footer: "Press 1–9 or click to trade or donate · Q to close",
        options,
      };
    }

    _buildUpgradeMenu() {
      const upgrades = this.progress.getUpgradeOptions();
      const options = upgrades.map((u) => ({
        title: `${u.label} (Tier ${u.currentTier}/${u.maxTier}) — ${u.name}`,
        note: u.maxed ? "MAXED" : u.costText,
        description: `${u.description}${u.maxed ? "" : ` (+${u.renown} Renown)`}`,
        disabled: u.maxed || !u.canAfford,
        disabledMessage: u.maxed ? `${u.label} is already fully upgraded.` : `Need ${u.costText} to build ${u.name}.`,
        keepOpen: true,
        action: () => {
          const res = this.progress.performUpgrade(u.key);
          if (!res.ok) {
            this.showMessage(res.message);
            return;
          }
          this.world.applyUpgradeVisuals(this.progress.upgrades);
          this.effects.burstCelebration(this.world.upgradeTablePoint);
          this.audio.playVikingHorn();
          this.showMessage(res.message);
          this.hud.showToast("Settlement Upgraded!", res.name, "gold");
          this._emitQuestEvent("upgrade_landmark", 1);
          this.saveGame(true);
        },
      }));

      options.push({
        title: this.jarl.unlocked
          ? "Open Jarl's Council (Economy, New Houses & Village Disputes)"
          : "Open Saga Progress Tracker & Jarl Preview [J]",
        note: this.jarl.unlocked ? "Jarl Seat" : "Progress",
        description: this.jarl.unlocked
          ? "Construct 6 new 3D village holdings, view economy & decide village disputes!"
          : "Track all 8 Saga chapters and see how close you are to becoming Jarl.",
        action: () => this._toggleSagaModal(true, this.jarl.unlocked ? "jarl" : "progress"),
      });

      return {
        title: "Settlement Landmarks & Construction",
        subtitle: "Invest resources and silver to physically expand the Viking village in 3D!",
        footer: "Press 1–5 or click an option · Q to close",
        options,
      };
    }

    _buildArenaMenu() {
      const isWarrior = this.progress.role === "warrior";
      return {
        title: "Warrior Training Arena",
        subtitle: isWarrior
          ? "Warrior Calling active: wider strike window, +35% renown & Naval Raider Skirmishes unlocked!"
          : "Test your blade and shield to earn Renown and Silver.",
        footer: "Press 1–3 or click a trial · Q to close",
        options: [
          {
            title: "Shield & Blade Drill (3 Hits)",
            note: "+4 Renown · +3 Silver",
            description: "Time your strikes inside the golden combat band.",
            action: () => this.startCombat("train"),
          },
          {
            title: "Hard Huskarl Spar (5 Hits)",
            note: "+8 Renown · +6 Silver",
            description: "Faster tempo & heavier stamina cost (20 Stamina) for rich rewards.",
            disabled: this.stats.stamina < 20,
            disabledMessage: "Need at least 20 Stamina for a Hard Spar.",
            action: () => this.startCombat("spar"),
          },
          {
            title: "Patrol the Island Perimeter (Cinematic March)",
            note: "+4 Renown · +3 Silver",
            description: "March around the island cliffs to inspect the fjord approaches.",
            disabled: this.taskCooldowns.combat > 0,
            disabledMessage: `Wait ${Math.ceil(this.taskCooldowns.combat)}s before patrolling again.`,
            action: () => this._startPatrolCutscene(),
          },
        ],
      };
    }

    _cookMealAction(fxPos) {
      const res = this.progress.craftMeal("auto");
      this.showMessage(res.message);
      if (res.ok) {
        this.audio.playPickup();
        this.effects.setForgeFlare(0.65);
        window.setTimeout(() => this.effects.setForgeFlare(0), 1000);
        this.effects.burstSparks(fxPos);
        this._emitQuestEvent("cook_meal", 1);
      } else {
        this.audio.playWarning();
      }
    }

    _doBarter(actionId, isSale) {
      const res = this.progress.barter(actionId);
      this.showMessage(res.message);
      if (res.ok) {
        this.audio.playTrade();
        this.effects.burstGold(this.world.storagePoint);
        if (isSale) {
          this._emitQuestEvent("sell_goods", 1);
        }
      } else {
        this.audio.playWarning();
      }
    }

    _doDonate(kind) {
      const res = this.progress.deliverToVillage(kind);
      this.showMessage(res.message);
      if (res.ok) {
        this.audio.playQuestComplete();
        this.effects.burstGold(this.world.storagePoint);
        this._emitQuestEvent("donate_village", 1);
      } else {
        this.audio.playWarning();
      }
    }

    _applyGearVisualsAndPerks() {
      this.player.setCloakEquipped(Boolean(this.progress.gear.woolCloak));
      this.boat.setSpeedUpgrade(this.progress.getBoatSpeedMultiplier());
    }

    // ── Cinematic Micro-Cutscenes ─────────────────────────────
    _startCutscene(config) {
      this._closeMenu();
      this.hud.toggleMap(false);
      this.hud.toggleSagaModal(false);
      this.input.setPointerLockAllowed(false);
      this.input.clearKeys();
      this.input.clearLookDelta();

      this.cutscene = {
        timer: 0,
        duration: config.duration || 4.0,
        title: config.title || "Viking Chronicle",
        captions: config.captions || [{ at: 0, text: config.caption || "" }],
        returnMode: config.returnMode || this.mode,
        onUpdate: config.onUpdate || null,
        onComplete: config.onComplete || null,
        savedPlayerPos: this.player.group.position.clone(),
        savedPlayerYaw: this.player.yaw,
      };
      this.mode = "cutscene";
      this.hud.showCutscene(this.cutscene.title, this.cutscene.captions[0]?.text || "", true);
    }

    _finishCutscene() {
      if (!this.cutscene) return;
      const cs = this.cutscene;
      this.cutscene = null;
      this.hud.showCutscene("", "", false);
      this.mode = cs.returnMode || "onFoot";
      this.forceCameraSnap = true;
      if (typeof cs.onComplete === "function") {
        cs.onComplete(cs);
      }
      if (this.started && !this.paused && !this.menuState.open && !this.hud.isSagaModalOpen() && !this.hud.isMapOpen()) {
        this.input.setPointerLockAllowed(true);
      }
      this.input.clearKeys();
      this.input.clearLookDelta();
    }

    _updateCutscene(delta) {
      if (!this.cutscene) return false;
      const cs = this.cutscene;
      cs.timer += delta;

      if (this.justPressed("Space") && cs.timer > 0.45) {
        this._finishCutscene();
        return true;
      }

      let activeCaption = cs.captions[0]?.text || "";
      for (const cap of cs.captions) {
        if (cs.timer >= cap.at) activeCaption = cap.text;
      }
      this.hud.showCutscene(cs.title, activeCaption, true);

      const t = THREE.MathUtils.clamp(cs.timer / cs.duration, 0, 1);
      if (typeof cs.onUpdate === "function") {
        cs.onUpdate(delta, t, cs);
      }

      if (cs.timer >= cs.duration) {
        this._finishCutscene();
      }
      return true;
    }

    _startPatrolCutscene() {
      const wps = this.world.patrolWaypoints && this.world.patrolWaypoints.length >= 2
        ? this.world.patrolWaypoints
        : [this.world.arenaPoint, this.world.villageCenter, this.world.harborCenter];

      this.taskCooldowns.combat = 16;
      this.stats.spendStamina(12);
      this.audio.playVikingHorn();

      this._startCutscene({
        title: "ISLAND PERIMETER PATROL",
        duration: 5.2,
        returnMode: "onFoot",
        captions: [
          { at: 0.0, text: "You march along the northern cliffs with blade drawn, watching the mist…" },
          { at: 1.8, text: "Scanning the pine ridges and harbor approaches for enemy sails…" },
          { at: 3.6, text: "The perimeter stands unbroken. The villagers rest easier tonight." },
        ],
        onUpdate: (delta, t) => {
          const segCount = Math.min(3, wps.length - 1);
          const scaled = t * segCount;
          const idx = Math.min(segCount - 1, Math.floor(scaled));
          const localT = scaled - idx;
          const a = wps[idx];
          const b = wps[idx + 1];

          const px = THREE.MathUtils.lerp(a.x, b.x, localT);
          const pz = THREE.MathUtils.lerp(a.z, b.z, localT);
          const py = this.world.getGroundHeightAt(px, pz);
          this.player.group.position.set(px, py, pz);
          const yaw = Math.atan2(b.x - a.x, b.z - a.z);
          this.player.group.rotation.y = yaw;
          this.player.yaw = yaw;

          // Animate marching stride
          this.player.walkCycle += delta * 7.2;
          const swing = Math.sin(this.player.walkCycle) * 0.52;
          this.player.leftLegPivot.rotation.x = -swing;
          this.player.rightLegPivot.rotation.x = swing;
          this.player.leftArmPivot.rotation.x = swing * 0.7;
          this.player.rightArmPivot.rotation.x = -swing * 0.6 - 0.35;

          const orbitAngle = yaw + Math.PI * 0.72 + t * 0.35;
          this._camPos.set(px + Math.sin(orbitAngle) * 10.5, py + 5.2, pz + Math.cos(orbitAngle) * 10.5);
          this.camera.position.lerp(this._camPos, 0.12);
          this.camera.lookAt(px, py + 1.8, pz);
        },
        onComplete: (cs) => {
          this.player.teleport(cs.savedPlayerPos);
          this.player.yaw = cs.savedPlayerYaw;
          const mult = this.progress.getCombatRenownMultiplier();
          const renownGain = Math.round(4 * mult);
          this.progress.reputation += renownGain;
          this.progress.silver += 3;
          this.effects.burstSparks(this.world.arenaPoint);
          this.audio.playQuestComplete();
          this.showMessage(`Island patrol complete! (+${renownGain} Renown, +3 Silver)`);
          this._emitQuestEvent("patrol_arena", 1);
        },
      });
    }

    _startHighlandFlockCutscene() {
      const hp = this.world.highlandPoint || this.world.sheepFieldPoint;
      this.taskCooldowns.highland = 25;
      this.stats.spendStamina(12);
      this.audio.playInteract();

      this._startCutscene({
        title: "SHEPHERD'S HIGHLAND FLOCK DRIVE",
        duration: 4.0,
        returnMode: "onFoot",
        captions: [
          { at: 0.0, text: "You guide the highland flock across the windswept northern heather…" },
          { at: 2.0, text: "Thick winter wool and wild mountain berries reward the steady shepherd." },
        ],
        onUpdate: (_delta, t) => {
          const angle = t * 1.4 + 0.6;
          this._camPos.set(hp.x + Math.cos(angle) * 13, hp.y + 6.5, hp.z + Math.sin(angle) * 13);
          this.camera.position.lerp(this._camPos, 0.14);
          this.camera.lookAt(hp.x, hp.y + 1.5, hp.z);
        },
        onComplete: () => {
          const res = this.progress.completeFlockDrive();
          this.effects.burstCelebration(hp);
          this.audio.playQuestComplete();
          this.showMessage(res.message);
          this.hud.showToast("Highland Flock Drive Complete!", res.message, "gold");
          this._emitQuestEvent("flock_drive", 1);
          this._emitQuestEvent("shear_wool", 3);
        },
      });
    }

    _startWorldRevealCutscene(title, caption, focusPoint) {
      if (!focusPoint) return;
      this._startCutscene({
        title,
        duration: 3.6,
        returnMode: this.mode === "boat" ? "boat" : "onFoot",
        captions: [{ at: 0, text: caption }],
        onUpdate: (_delta, t) => {
          const angle = 0.5 + t * 1.15;
          const dist = 17 - t * 2.5;
          this._camPos.set(
            focusPoint.x + Math.cos(angle) * dist,
            focusPoint.y + 8.5,
            focusPoint.z + Math.sin(angle) * dist
          );
          this.camera.position.lerp(this._camPos, 0.14);
          this.camera.lookAt(focusPoint.x, focusPoint.y + 2.2, focusPoint.z);
        },
      });
    }

    // ── Jarl Governance Handlers ──────────────────────────────
    _handleBuildJarlHouse(houseId) {
      const res = this.jarl.buildHouse(houseId, this.progress, this.dayNight.getDayNumber());
      if (!res.ok) {
        this.showMessage(res.message);
        this.audio.playWarning();
        return;
      }
      this._syncWorldVisuals();
      const pos = this.world.jarlHousePositions?.[houseId] || this.world.villageCenter;
      this.effects.burstCelebration(pos);
      this.audio.playVikingHorn();
      this.hud.showToast("New Holding Raised!", res.message, "gold");
      this.saveGame(true);
      this._startWorldRevealCutscene(
        `NEW HOLDING: ${(res.house?.name || houseId).toUpperCase()}`,
        res.message,
        pos
      );
    }

    _handleResolveJarlDispute(disputeId, choiceId) {
      const res = this.jarl.resolveDispute(disputeId, choiceId, this.progress, this.dayNight.getDayNumber());
      if (!res.ok) {
        this.showMessage(res.message);
        this.audio.playWarning();
        return;
      }
      this._syncWorldVisuals();
      const pos = this.world.jarlDecisionPositions?.[disputeId] || this.world.villageCenter;
      this.effects.burstCelebration(pos);
      this.audio.playVikingHorn();
      this.hud.showToast("Jarl's Decree Enacted!", res.choice?.label || res.message, "gold");
      this.saveGame(true);
      this._startWorldRevealCutscene(
        `DECREE OF THE JARL`,
        res.chronicleEntry?.summary || res.message,
        pos
      );
    }

    // ── Quest Event Dispatch ──────────────────────────────────
    _emitQuestEvent(eventType, amount = 1, meta = {}) {
      const events = this.quests.recordEvent(eventType, amount, meta);
      const syncEvents = this.quests.syncState(this.progress);
      this._handleQuestNotifications([...events, ...syncEvents]);
    }

    _handleQuestNotifications(notifications) {
      for (const n of notifications) {
        if (n.type === "daily") {
          this.audio.playQuestComplete();
          this.hud.showToast(n.title || "Daily Errand Complete", n.rewardText || "", "gold");
        } else if (n.type === "chapter") {
          this.audio.playVikingHorn();
          this.effects.burstCelebration(this.player.group.position);
          const rankNote = n.newRank ? `New Rank: ${n.newRank}! ` : "";
          this.hud.showToast(`${n.title}`, `${rankNote}${n.rewardText || ""}`, "gold");
          this.saveGame(true);
        } else if (n.type === "victory") {
          this.audio.playVikingHorn();
          this.effects.burstCelebration(this.player.group.position);
          if (!this.jarl.unlocked) {
            this.jarl.unlockJarlhood(this.dayNight.getDayNumber());
          }
          if (!this.victoryShown) {
            this.victoryShown = true;
            this.input.setPointerLockAllowed(false);
            this.hud.showVictoryBanner(() => {
              this._toggleSagaModal(true, "jarl");
            });
          }
          this.saveGame(true);
        }
      }
    }

    // ── Boat Actions, Fishing Voyages & Warrior Sea Raids ─────
    _boardBoat() {
      this.mode = "boat";
      this.player.setVisible(true);
      this.player.resetVerticalMotion();
      this.boat.board(this.player);
      this.boatCooldown = 0.45;
      this.input.clearLookDelta();
      this.audio.playSplash();
      const roleHint =
        this.progress.role === "warrior"
          ? "Sail to burning Raider Longships off the coast & press [E] to fight!"
          : "Sail to glowing Fish Shoals & press [E] to cast your deep-sea net!";
      this.showMessage(`Aboard your Viking Longship! ${roleHint}`);
      this._emitQuestEvent("board_boat", 1);
    }

    _tryDisembarkBoat() {
      const dest = this.world.findSafeDisembarkPoint(this.boat.group.position);
      if (!dest) {
        this.showMessage("Sail closer to the harbor pier or a gentle sandy beach to step ashore.");
        this.boatCooldown = 0.25;
        return;
      }
      this.mode = "onFoot";
      this.boat.leave();
      this.boat.speed = 0;
      this.player.setVisible(true);
      this.player.teleport(dest);
      this.boatCooldown = 0.7;
      this.input.clearLookDelta();
      this.audio.playFootstep(true);
      this.showMessage("You leap ashore from the longship.");
    }

    _findNearestPoint(pos, list) {
      let best = null;
      let bestDist = Infinity;
      if (!Array.isArray(list)) return { point: null, dist: Infinity };
      for (const s of list) {
        const d = Math.hypot(pos.x - s.x, pos.z - s.z);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      return { point: best, dist: bestDist };
    }

    _updateBoatMode(delta) {
      this.player.setVisible(true);
      this.boat.update(delta, this.input, this.time.elapsed);
      const deckPos = this.boat.getDeckPosition();
      this.player.group.position.copy(deckPos);
      this.player.group.rotation.y = this.boat.group.rotation.y;
      this.player.yaw = this.boat.group.rotation.y;

      const look = this.input.consumeLookDelta();
      if (look.x || look.y) {
        this.player.pitch = THREE.MathUtils.clamp(this.player.pitch + look.y * 0.0022, -0.35, 0.45);
      }

      if (this.justPressed("KeyF") && this.boatCooldown <= 0) {
        this._tryDisembarkBoat();
        return "";
      }

      const act = this.interactions.update(this.boat.group.position, this.input);
      if (act && act.action) {
        act.action();
      }

      // Check Warrior Sea Raider Skirmish proximity!
      const { point: raidSpot, dist: raidDist } = this._findNearestPoint(
        this.boat.group.position,
        this.world.seaRaidSpots
      );
      if (raidSpot && raidDist < 36) {
        if (this.justPressed("KeyE")) {
          if (this.progress.role !== "warrior") {
            this.showMessage("Enemy Raider Longship ahead! Pledge the Warrior calling at the Role Stone to lead naval raids.");
            this.audio.playWarning();
          } else if (this.taskCooldowns.seaRaid > 0) {
            this.showMessage(`The raiders are regrouping (${Math.ceil(this.taskCooldowns.seaRaid)}s).`);
          } else {
            this._startSeaRaidSkirmish(raidSpot);
            return "";
          }
        }
        return this.progress.role === "warrior"
          ? "[E] Engage Raider Longship in Naval Battle! · [F] Disembark near shore"
          : "Raider Longship sighted (Warrior Calling to Raid) · [W/A/S/D] Sail";
      }

      // Deep-sea net fishing (Fisherman Voyage!)
      const isFisher = this.progress.role === "fisherman";
      this.netSoakDuration = isFisher ? 9 : 14;
      const { dist: shoalDist } = this._findNearestPoint(this.boat.group.position, this.world.seaFishingSpots);

      if (this.justPressed("KeyE")) {
        if (!this.netPending) {
          this.netPending = true;
          this.netCastTime = this.time.elapsed;
          this.netCastPos.copy(this.boat.group.position);
          this.audio.playSplash();
          this.effects.burstSplash(this.boat.group.position);
          const shoalBonus = shoalDist < 32 ? " Rich deep-fjord fish shoal below!" : "";
          this.showMessage(`Fishing net cast! Wait ${this.netSoakDuration}s and press E to haul.${shoalBonus}`);
        } else {
          const soaked = this.time.elapsed - this.netCastTime;
          const distToNet = this.boat.group.position.distanceTo(this.netCastPos);
          if (soaked < this.netSoakDuration) {
            this.showMessage(`Net still filling… ${Math.ceil(this.netSoakDuration - soaked)}s left.`);
          } else if (distToNet > 45) {
            this.showMessage("Sail back closer to where you cast the net to haul it in!");
          } else {
            const nearShoal = this._findNearestPoint(this.netCastPos, this.world.seaFishingSpots).dist < 34;
            const baseCount = (nearShoal ? 4 : 2) + Math.floor(Math.random() * 3) + (isFisher ? 2 : 0);
            this.netPending = false;
            this.audio.playSplash();
            this.effects.burstSplash(this.boat.group.position);

            if (isFisher && nearShoal) {
              const res = this.progress.completeFishingVoyage(baseCount);
              this.audio.playQuestComplete();
              this.effects.burstCelebration(this.boat.group.position);
              this.hud.showToast("Fishing Voyage Success!", res.message, "gold");
              this.showMessage(res.message);
              this._emitQuestEvent("fishing_voyage", 1);
              this._emitQuestEvent("net_haul", res.added || baseCount);
              this._startWorldRevealCutscene(
                "FISHERMAN'S FJORD VOYAGE",
                `Silver nets heave aboard — ${res.added || baseCount} fresh fjord fish hauled from the deep shoal!`,
                this.boat.group.position
              );
            } else {
              const res = this.progress.storeFish(baseCount, "net");
              this.audio.playPickup();
              this.showMessage(`Net hauled — ${res.added} fjord fish pulled aboard!`);
              this._emitQuestEvent("net_haul", res.added);
              if (nearShoal) this._emitQuestEvent("fishing_voyage", 1);
            }
          }
        }
      }

      const mooringPrompt = this.interactions.getPrompt();
      if (mooringPrompt) return `${mooringPrompt} · [F] Disembark`;

      if (!this.netPending) {
        const shoalHint = shoalDist < 32 ? " (Glowing Fish Shoal!)" : "";
        return `[W/A/S/D] Sail · [E] Cast Fishing Net${shoalHint} · [F] Disembark near shore`;
      }
      const soaked = this.time.elapsed - this.netCastTime;
      const distToNet = this.boat.group.position.distanceTo(this.netCastPos);
      if (soaked < this.netSoakDuration) {
        return `Net soaking (${Math.ceil(this.netSoakDuration - soaked)}s) · [F] Disembark`;
      }
      if (distToNet > 45) {
        return "Return toward your net cast spot · [F] Disembark";
      }
      return "[E] Haul Fishing Net Aboard! · [F] Disembark";
    }

    _startSeaRaidSkirmish(raidSpot) {
      this.activeRaidSpot = raidSpot;
      this.boat.speed = 0;
      this.audio.playVikingHorn();
      this.effects.burstRaidClash(raidSpot);

      this._startCutscene({
        title: "WARRIOR NAVAL RAID",
        duration: 2.6,
        returnMode: "seaRaid",
        captions: [
          { at: 0, text: "Oars lock! Your drakkar closes in beside the black-sailed raider ship!" },
        ],
        onUpdate: (_delta, t) => {
          const angle = t * 1.1;
          this._camPos.set(
            raidSpot.x + Math.cos(angle) * 24,
            10.5,
            raidSpot.z + Math.sin(angle) * 24
          );
          this.camera.position.lerp(this._camPos, 0.14);
          this.camera.lookAt(raidSpot.x, 2.5, raidSpot.z);
        },
        onComplete: () => {
          this.mode = "seaRaid";
          this.combatType = "seaRaid";
          this.combatPhase = 0;
          this.combatNeedle = 0.5;
          this.combatHits = 0;
          this.combatMisses = 0;
          this.combatTargetHits = 4;
          const hasBlade = Boolean(this.progress.gear.warriorBlade);
          const halfWidth = 0.17 + (hasBlade ? 0.04 : 0);
          this.combatZoneStart = 0.5 - halfWidth;
          this.combatZoneEnd = 0.5 + halfWidth;
          this.showMessage("Raider Clash! Strike [E] or [Space] inside the golden band 4 times to rout the raiders!");
        },
      });
    }

    // ── Dock Fishing Minigame ─────────────────────────────────
    startFishing() {
      this.mode = "fishing";
      this.fishingStage = "idle";
      this.fishingTimer = 0;
      this.player.teleport(this.world.fishingStandPoint);
      this.player.yaw = Math.atan2(
        this.world.fishingLookTarget.x - this.world.fishingStandPoint.x,
        this.world.fishingLookTarget.z - this.world.fishingStandPoint.z
      );
      this.player.group.rotation.y = this.player.yaw;
      this.player.setVisible(false);
      this.input.clearLookDelta();
      this.showMessage("Standing at the pier edge. Press E to cast your line.");
    }

    stopFishing(msg = "You pack away your fishing line.") {
      this.mode = "onFoot";
      this.fishingStage = "inactive";
      this.fishingTimer = 0;
      this.player.setVisible(true);
      this.player.teleport(this.world.fishingStandPoint);
      this.input.clearLookDelta();
      this.showMessage(msg);
    }

    _updateFishing(delta) {
      this.input.clearLookDelta();
      const usePressed = this.justPressed("KeyE") || this.justPressed("Space");
      const storePressed = this.justPressed("KeyR");
      const cancelPressed = this.justPressed("KeyQ");

      if (cancelPressed) {
        if (this.fishingStage === "choice") {
          const res = this.progress.storeFish(1, "line");
          this._emitQuestEvent("catch_fish", res.added);
          this.stopFishing(res.message);
          return null;
        }
        this.stopFishing();
        return null;
      }

      const isFisher = this.progress.role === "fisherman";
      if (this.fishingStage === "idle" && usePressed) {
        this.fishingStage = "waiting";
        this.fishingTimer = (isFisher ? 1.5 : 2.3) + Math.random() * (isFisher ? 1.8 : 2.8);
        this.audio.playSplash();
        this.showMessage("Line cast into the dark fjord waters… wait for a tug!");
      } else if (this.fishingStage === "waiting") {
        this.fishingTimer -= delta;
        if (this.fishingTimer <= 0) {
          this.fishingStage = "bite";
          this.fishingBiteDuration = isFisher ? 2.4 : 1.75;
          this.fishingTimer = this.fishingBiteDuration;
          this.audio.playBite();
          this.showMessage("BITE! Press [E] or [Space] NOW to reel it in!");
        }
      } else if (this.fishingStage === "bite") {
        this.fishingTimer -= delta;
        if (usePressed) {
          this.fishingStage = "landed";
          this.fishingTimer = 0.65;
          this.audio.playSplash();
          this.effects.burstSplash(this.world.fishingStandPoint);
          this.showMessage("Hooked! Hauling a gleaming fjord fish onto the pier!");
        } else if (this.fishingTimer <= 0) {
          this.fishingStage = "idle";
          this.audio.playWarning();
          this.showMessage("The fish slipped off the hook! Press E to cast again.");
        }
      } else if (this.fishingStage === "landed") {
        this.fishingTimer -= delta;
        if (this.fishingTimer <= 0) {
          this.fishingStage = "choice";
          this.showMessage("Fresh catch! [E] Eat immediately · [R] Store in pack");
        }
      } else if (this.fishingStage === "choice") {
        if (usePressed) {
          this.stats.eatFish();
          this.audio.playEat();
          this.fishingStage = "idle";
          this._emitQuestEvent("catch_fish", 1);
          this.showMessage("You eat the fresh catch right on the pier. (+28 Hunger)");
        } else if (storePressed) {
          const res = this.progress.storeFish(1, "line");
          this.audio.playPickup();
          this.fishingStage = "idle";
          this._emitQuestEvent("catch_fish", res.added);
          this.showMessage(res.message);
        }
      }

      if (this.fishingStage === "bite") {
        const ratio = THREE.MathUtils.clamp(this.fishingTimer / this.fishingBiteDuration, 0, 1);
        return {
          active: true,
          title: "FISH ON THE LINE!",
          hitsText: "REEL NOW!",
          needle: ratio,
          zoneStart: 0.08,
          zoneEnd: 0.96,
          prompt: "Press [E] or [Space] before the fish escapes!",
        };
      }
      return null;
    }

    _updateFishingRig(elapsed) {
      if (!this.fishingRig) return;
      this.fishingRig.visible = this.mode === "fishing";
      if (this.mode !== "fishing") return;

      const tip = this._rodTip.clone();
      if (this.fishingStage === "waiting") {
        tip.y += Math.sin(elapsed * 3.2) * 0.04;
        tip.x += Math.cos(elapsed * 2.1) * 0.025;
      } else if (this.fishingStage === "bite") {
        tip.y += Math.sin(elapsed * 22) * 0.12;
        tip.x += Math.cos(elapsed * 16) * 0.08;
      } else if (this.fishingStage === "landed" || this.fishingStage === "choice") {
        tip.set(0.5, 0.95, -0.95);
      }

      this.fishingRig.rotation.x = 0.14 + Math.sin(elapsed * 2.2) * 0.014;
      const posAttr = this.fishingLine.geometry.attributes.position;
      posAttr.setXYZ(0, 0.26, 0.86, -0.72);
      posAttr.setXYZ(1, tip.x, tip.y, tip.z);
      posAttr.needsUpdate = true;

      this.fishingBobber.position.copy(tip);
      this.fishingBobber.visible = this.fishingStage === "waiting" || this.fishingStage === "bite";
    }

    // ── Smithing Minigame (with Roaring Forge Flames!) ────────
    startSmithing(recipeId) {
      const recipe = this.progress.getSmithingRecipe(recipeId);
      if (!recipe || !this.progress.hasResources(recipe.cost)) {
        this.showMessage(`You need ${recipe ? recipe.costText : "materials"} to forge that.`);
        return;
      }
      this.mode = "smithing";
      this.smithingRecipeId = recipeId;
      this.smithingPhase = 0;
      this.smithingNeedle = 0.5;
      this.smithingHits = 0;
      this.smithingMisses = 0;
      this.smithingTargetHits = 3;

      const isSmith = this.progress.role === "blacksmith";
      const halfWidth = isSmith ? 0.19 : 0.14;
      this.smithingZoneStart = 0.5 - halfWidth;
      this.smithingZoneEnd = 0.5 + halfWidth;

      // Ignite forge flames!
      this.effects.setForgeFlare(0.35);

      this.player.teleport(this.world.forgePoint.clone().add(new THREE.Vector3(0, 0, 2.0)));
      this.player.yaw = Math.PI;
      this.player.group.rotation.y = Math.PI;
      this.input.clearLookDelta();
      this.showMessage(`Forging ${recipe.name}: press [E] or [Space] in the golden heat zone!`);
    }

    _stopSmithing(msg, keepFlameBriefly = false) {
      this.mode = "onFoot";
      this.input.clearLookDelta();
      this.showMessage(msg);
      if (keepFlameBriefly) {
        window.setTimeout(() => this.effects.setForgeFlare(0), 1400);
      } else {
        this.effects.setForgeFlare(0);
      }
    }

    _updateSmithing(delta) {
      this.input.clearLookDelta();
      if (this.justPressed("KeyQ")) {
        this._stopSmithing("You set the hammer down and step back from the anvil.", false);
        return null;
      }

      const speed = this.progress.role === "blacksmith" ? 2.15 : 2.55;
      this.smithingPhase += delta * speed;
      this.smithingNeedle = (Math.sin(this.smithingPhase) + 1) * 0.5;

      if (this.justPressed("KeyE") || this.justPressed("Space")) {
        this.player.playAction("hammer", 0.45);
        const inZone =
          this.smithingNeedle >= this.smithingZoneStart &&
          this.smithingNeedle <= this.smithingZoneEnd;

        if (inZone) {
          this.smithingHits += 1;
          this.audio.playSmithHit(0.95 + this.smithingHits * 0.14);
          this.effects.burstSparks(this.world.forgePoint);
          // Forge flames ROAR taller with every clean strike!
          this.effects.setForgeFlare(Math.min(1.0, 0.4 + this.smithingHits * 0.22));

          if (this.smithingHits >= this.smithingTargetHits) {
            const isMasterwork = this.smithingMisses === 0;
            const res = this.progress.completeSmithing(this.smithingRecipeId, isMasterwork);
            if (res.ok) {
              this.audio.playQuestComplete();
              this.effects.setForgeFlare(1.0);
              if (isMasterwork) {
                this.effects.burstCelebration(this.world.forgePoint);
                this.hud.showToast("Masterwork Forged!", res.message, "gold");
              }
              this._emitQuestEvent("forge_item", 1, {
                recipeId: this.smithingRecipeId,
                isMasterwork,
              });
              if (this.smithingRecipeId === "runeBlade") {
                this._emitQuestEvent("forge_rune_blade", 1);
                this._emitQuestEvent("forge_special", 1);
              } else if (this.smithingRecipeId === "shipAnchor") {
                this._emitQuestEvent("forge_ship_anchor", 1);
                this._emitQuestEvent("forge_special", 1);
              }
              if (isMasterwork) {
                this._emitQuestEvent("forge_masterwork", 1);
              }
            }
            this._stopSmithing(res.message, true);
            return null;
          }
          this.showMessage(`The forge flames surge! ${this.smithingTargetHits - this.smithingHits} more strikes needed.`);
        } else {
          this.smithingMisses += 1;
          this.audio.playSmithHit(0.52);
          if (this.smithingMisses >= 4) {
            this.progress.spend({ wood: 1 });
            this._stopSmithing("The iron cooled before shaping — 1 Wood lost in the coals.", false);
            return null;
          }
          this.showMessage(`Glancing blow (${this.smithingMisses}/4 misses). Watch the golden zone!`);
        }
      }

      const recipe = this.progress.getSmithingRecipe(this.smithingRecipeId);
      return {
        active: true,
        title: recipe ? recipe.name : "Anvil Forging",
        hits: this.smithingHits,
        targetHits: this.smithingTargetHits,
        needle: this.smithingNeedle,
        zoneStart: this.smithingZoneStart,
        zoneEnd: this.smithingZoneEnd,
        prompt: "Press [E] or [Space] inside the golden zone · [Q] Cancel",
      };
    }

    // ── Arena & Sea Raid Combat Minigame ──────────────────────
    startCombat(type = "train") {
      this.mode = "combat";
      this.combatType = type;
      this.combatPhase = 0;
      this.combatNeedle = 0.5;
      this.combatHits = 0;
      this.combatMisses = 0;
      this.combatTargetHits = type === "spar" ? 5 : 3;

      this.stats.spendStamina(type === "spar" ? 20 : 10);

      const isWarrior = this.progress.role === "warrior";
      const hasBlade = Boolean(this.progress.gear.warriorBlade);
      const halfWidth = 0.13 + (isWarrior ? 0.05 : 0) + (hasBlade ? 0.04 : 0);
      this.combatZoneStart = 0.5 - halfWidth;
      this.combatZoneEnd = 0.5 + halfWidth;

      this.player.teleport(this.world.arenaPoint.clone().add(new THREE.Vector3(0, 0, 2.5)));
      this.input.clearLookDelta();
      this.showMessage(
        type === "spar"
          ? "Hard Huskarl Spar! Land 5 timed strikes with [E] or [Space]!"
          : "Arena Drill! Land 3 clean strikes with [E] or [Space]!"
      );
    }

    _stopCombat(msg) {
      const wasSeaRaid = this.mode === "seaRaid";
      this.mode = wasSeaRaid ? "boat" : "onFoot";
      this.taskCooldowns.combat = 1.5;
      this.input.clearLookDelta();
      this.showMessage(msg);
    }

    _updateCombat(delta) {
      this.input.clearLookDelta();
      const isSeaRaid = this.mode === "seaRaid";
      if (this.justPressed("KeyQ")) {
        this._stopCombat(isSeaRaid ? "You break off the naval engagement." : "You lower your weapon and salute the ring.");
        return null;
      }

      const speed = isSeaRaid ? 2.65 : this.combatType === "spar" ? 2.9 : 2.25;
      this.combatPhase += delta * speed;
      this.combatNeedle = (Math.sin(this.combatPhase) + 1) * 0.5;

      const fxPos = isSeaRaid ? (this.activeRaidSpot || this.boat.group.position) : this.world.arenaPoint;

      if (this.justPressed("KeyE") || this.justPressed("Space")) {
        this.player.playAction("strike", 0.45);
        const inZone =
          this.combatNeedle >= this.combatZoneStart &&
          this.combatNeedle <= this.combatZoneEnd;

        if (inZone) {
          this.combatHits += 1;
          this.audio.playSwordStrike(true);
          if (isSeaRaid) {
            this.effects.burstRaidClash(fxPos);
          } else {
            this.effects.burstSparks(fxPos);
          }

          if (this.combatHits >= this.combatTargetHits) {
            if (isSeaRaid) {
              this.taskCooldowns.seaRaid = 25;
              const res = this.progress.completeSeaRaid(this.combatMisses === 0 ? 4 : 0);
              this.audio.playVikingHorn();
              this.effects.burstCelebration(fxPos);
              this.hud.showToast("Raider Ship Routed!", res.message, "gold");
              this._emitQuestEvent("sea_raid", 1);
              this._stopCombat(res.message);
              return null;
            }

            const mult = this.progress.getCombatRenownMultiplier();
            const renownGain = Math.round((this.combatType === "spar" ? 8 : 4) * mult);
            const silverGain = this.combatType === "spar" ? 6 : 3;
            this.progress.reputation += renownGain;
            this.progress.silver += silverGain;
            this.audio.playQuestComplete();
            this.effects.burstGold(fxPos);
            this._emitQuestEvent("arena_bout", 1);
            if (this.combatType === "spar") {
              this._emitQuestEvent("arena_spar", 1);
            }
            this._stopCombat(`Victory in the Arena! (+${renownGain} Renown, +${silverGain} Silver)`);
            return null;
          }
          this.showMessage(`Direct strike! ${this.combatTargetHits - this.combatHits} more to win!`);
        } else {
          this.combatMisses += 1;
          this.audio.playSwordStrike(false);
          if (this.combatMisses >= 4) {
            this._stopCombat(
              isSeaRaid
                ? "The raiders pushed your boarding party back! Regroup and attack again."
                : "Your guard broke! Catch your breath and try the ring again."
            );
            return null;
          }
          this.showMessage(`Parried! (${this.combatMisses}/4 misses) Watch the golden strike band.`);
        }
      }

      return {
        active: true,
        title: isSeaRaid
          ? "NAVAL RAIDER SKIRMISH"
          : this.combatType === "spar"
          ? "Hard Huskarl Spar"
          : "Arena Combat Drill",
        hits: this.combatHits,
        targetHits: this.combatTargetHits,
        needle: this.combatNeedle,
        zoneStart: this.combatZoneStart,
        zoneEnd: this.combatZoneEnd,
        prompt: "Strike with [E] or [Space] inside the golden band · [Q] Retreat",
      };
    }

    // ── Sleep & Collapse Transitions ──────────────────────────
    _startSleep(portal) {
      if (this.transitionState) return;
      this.transitionState = {
        type: "sleep",
        timer: 0,
        duration: 2.6,
        swapped: false,
        portal,
      };
      this.input.setPointerLockAllowed(false);
      this.hud.showFadeOverlay("Resting by the warm hearth until dawn…", true);
    }

    _triggerCollapse() {
      if (this.transitionState) return;
      if (this.mode === "boat" || this.mode === "seaRaid") {
        this.boat.leave();
        this.boat.speed = 0;
      }
      this.mode = "onFoot";
      this._closeMenu();
      this.transitionState = {
        type: "collapse",
        timer: 0,
        duration: 3.2,
        swapped: false,
      };
      this.input.setPointerLockAllowed(false);
      this.audio.playWarning();
      this.hud.showFadeOverlay("Overcome by the northern wilds… Villagers carry you to the Longhouse hearth.", true);
    }

    _updateTransition(delta) {
      if (!this.transitionState) return false;
      const tr = this.transitionState;
      tr.timer += delta;

      if (!tr.swapped && tr.timer >= tr.duration * 0.5) {
        tr.swapped = true;
        this.dayNight.advanceToMorning();
        this.weather.setWeather("clear");

        if (tr.type === "sleep") {
          this.stats.restFull();
          this.quests.refreshDailyQuests(this.progress.role);
          const dayNum = this.dayNight.getDayNumber();
          if (this.jarl.unlocked) {
            const econ = this.jarl.advanceDay(dayNum, this.progress);
            if (econ && econ.income) {
              this.hud.showToast("Jarl Treasury Collected", `+${econ.income} Silver trade tax into village coffers!`, "gold");
            }
          }
          if (tr.portal) {
            this.player.teleport(tr.portal.outside);
          }
          this.forceCameraSnap = true;
          this._emitQuestEvent("sleep_rest", 1);
          this.saveGame(true);
          this.hud.showFadeOverlay(`Day ${dayNum} — Dawn breaks over the fjord.`, true);
        } else {
          this.stats.recoverFromCollapse();
          const lost = this.progress.applyCollapsePenalty();
          const longhousePortal = this.world.housePortals.find((p) => p.name === "longhouse");
          this.player.teleport(longhousePortal ? longhousePortal.outside : this.world.playerSpawn);
          this.player.setVisible(true);
          this.forceCameraSnap = true;
          this.saveGame(true);
          this.hud.showFadeOverlay("You awaken warm beside the Great Longhouse.", true);
          if (lost && lost.message) {
            this.hud.showToast("Rescued to the Longhouse", lost.message, "warn");
          }
        }
      }

      if (tr.timer >= tr.duration) {
        const wasSleep = tr.type === "sleep";
        this.transitionState = null;
        this.hud.showFadeOverlay("", false);
        if (this.started && !this.paused) {
          this.input.setPointerLockAllowed(true);
        }
        if (wasSleep) {
          this.audio.playVikingHorn();
          this.hud.showToast(`Day ${this.dayNight.getDayNumber()}`, "Fresh Daily Village Errands posted!", "gold");
          this.showMessage("You wake fully rested. New daily errands await!");
        } else {
          this.showMessage("Stay fed and warm by the hearths — craft a Wool Cloak to brave the frost!");
        }
      }
      return true;
    }

    // ── Save / Load Persistence ───────────────────────────────
    hasSaveData() {
      try {
        return Boolean(window.localStorage.getItem(SAVE_KEY) || window.localStorage.getItem("fjord_and_flame_viking_save_v1"));
      } catch (_e) {
        return false;
      }
    }

    saveGame(silent = false) {
      try {
        const payload = {
          version: 2,
          savedAt: Date.now(),
          dayTime: this.dayNight.time,
          dayCount: this.dayNight.getDayNumber(),
          stats: this.stats.serialize(),
          progress: this.progress.serialize(),
          quests: this.quests.serialize(),
          jarl: this.jarl.serialize(),
          playerPos: {
            x: this.player.group.position.x,
            y: this.player.group.position.y,
            z: this.player.group.position.z,
            yaw: this.player.yaw,
          },
          boatPos: {
            x: this.boat.group.position.x,
            z: this.boat.group.position.z,
            rotY: this.boat.group.rotation.y,
          },
        };
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
        if (!silent) {
          this.hud.showToast("Chronicle Saved", `Day ${payload.dayCount} · ${this.progress.getRankLabel()}`, "info");
        }
        return true;
      } catch (err) {
        console.warn("Save failed:", err);
        return false;
      }
    }

    loadGame() {
      try {
        const raw = window.localStorage.getItem(SAVE_KEY) || window.localStorage.getItem("fjord_and_flame_viking_save_v1");
        if (!raw) return false;
        const data = JSON.parse(raw);

        if (data.stats) this.stats.deserialize(data.stats);
        if (data.progress) this.progress.deserialize(data.progress);
        if (data.quests) this.quests.deserialize(data.quests);
        if (data.jarl) this.jarl.deserialize(data.jarl);
        if (this.quests.sagaDone && !this.jarl.unlocked) {
          this.jarl.unlockJarlhood(data.dayCount || 1);
        }
        if (typeof data.dayTime === "number") {
          this.dayNight.setTime(data.dayTime, data.dayCount || 1);
        }
        if (data.playerPos) {
          this.player.teleport(new THREE.Vector3(data.playerPos.x, data.playerPos.y, data.playerPos.z));
          this.player.yaw = data.playerPos.yaw || 0;
        }
        if (data.boatPos) {
          this.boat.group.position.set(data.boatPos.x, 0.25, data.boatPos.z);
          this.boat.group.rotation.y = data.boatPos.rotY || -0.6;
        }

        this.player.setRoleVisual(this.progress.role);
        this._applyGearVisualsAndPerks();
        this._syncWorldVisuals();
        this.forceCameraSnap = true;
        return true;
      } catch (err) {
        console.warn("Load failed:", err);
        return false;
      }
    }

    resetSave() {
      try {
        window.localStorage.removeItem(SAVE_KEY);
        window.localStorage.removeItem("fjord_and_flame_viking_save_v1");
      } catch (_e) {
        // ignore
      }
      window.location.reload();
    }

    // ── UI & Global Hotkeys ───────────────────────────────────
    _toggleSagaModal(forceBool, tabName) {
      if (this.paused) {
        this._togglePause(false);
      }
      if (this.menuState.open) {
        this._closeMenu();
      }
      if (this.hud.isMapOpen()) {
        this.hud.toggleMap(false);
      }
      const open = this.hud.toggleSagaModal(forceBool, tabName);
      if (open) {
        const tracker = this.quests.getProgressTracker(this.progress, this.jarl);
        const jarlSnap = this.jarl.getSnapshot(this.progress);
        this.hud.renderSagaModal(tracker, jarlSnap);
      }
      this.input.setPointerLockAllowed(!open && this.started && !this.paused && !this.cutscene);
      this.input.clearLookDelta();
      this.audio.playInteract();
      return open;
    }

    setupUi() {
      const loadingScreen = document.querySelector("#loading-screen");
      const startBtn = document.querySelector("#start-button");
      const continueBtn = document.querySelector("#continue-button");
      const profScreen = document.querySelector("#profession-screen");
      const profBackBtn = document.querySelector("#profession-back-btn");

      const pauseResumeBtn = document.querySelector("#pause-resume-btn");
      const pauseSagaBtn = document.querySelector("#pause-saga-btn");
      const pauseSaveBtn = document.querySelector("#pause-save-btn");
      const pauseAudioBtn = document.querySelector("#pause-audio-btn");
      const pauseResetBtn = document.querySelector("#pause-reset-btn");

      if (continueBtn && this.hasSaveData()) {
        continueBtn.classList.remove("hidden");
        continueBtn.addEventListener("click", () => {
          this.audio.start();
          if (this.loadGame()) {
            loadingScreen?.classList.add("hidden");
            this._beginPlay("Welcome back to the fjord, Viking!");
          }
        });
      }

      startBtn?.addEventListener("click", () => {
        this.audio.start();
        loadingScreen?.classList.add("hidden");
        if (profScreen) {
          profScreen.classList.remove("hidden");
        } else {
          this._startNewSaga("fisherman");
        }
      });

      profBackBtn?.addEventListener("click", () => {
        profScreen?.classList.add("hidden");
        loadingScreen?.classList.remove("hidden");
      });

      document.querySelectorAll(".profession-card").forEach((card) => {
        card.addEventListener("click", () => {
          const role = card.dataset.role || "fisherman";
          profScreen?.classList.add("hidden");
          this._startNewSaga(role);
        });
      });

      this.hud.setMenuClickHandler((index) => this._handleMenuSelection(index));
      this.hud.setMenuCloseHandler(() => this._closeMenu());
      this.hud.setMapCloseHandler(() => {
        if (this.started && !this.paused && !this.menuState.open && !this.hud.isSagaModalOpen()) {
          this.input.setPointerLockAllowed(true);
          this.input.clearLookDelta();
        }
      });
      this.hud.setSagaCloseHandler(() => {
        if (this.started && !this.paused && !this.menuState.open && !this.hud.isMapOpen()) {
          this.input.setPointerLockAllowed(true);
          this.input.clearLookDelta();
        }
      });
      this.hud.setJarlActionHandlers({
        onBuildHouse: (houseId) => this._handleBuildJarlHouse(houseId),
        onResolveDispute: (disputeId, choiceId) => this._handleResolveJarlDispute(disputeId, choiceId),
        onOpenSaga: () => {
          if (this.started && !this.cutscene) {
            this._toggleSagaModal();
          }
        },
      });

      pauseResumeBtn?.addEventListener("click", () => this._togglePause(false));
      pauseSagaBtn?.addEventListener("click", () => this._toggleSagaModal(true, "progress"));
      pauseSaveBtn?.addEventListener("click", () => {
        this.saveGame(false);
        this.audio.playInteract();
      });
      pauseAudioBtn?.addEventListener("click", () => {
        this.audio.toggleMute();
        this.hud.showToast("Audio", this.audio.isMuted() ? "Sound muted" : "Sound enabled", "info");
      });
      pauseResetBtn?.addEventListener("click", () => this.resetSave());

      window.addEventListener("keydown", (event) => {
        if (!this.started || this.transitionState || this.cutscene) return;

        // Work menu number selection & close
        if (this.menuState.open) {
          const digit = parseInt(event.key, 10);
          if (!Number.isNaN(digit) && digit >= 1 && digit <= 9) {
            this._handleMenuSelection(digit - 1);
            return;
          }
          if (event.code === "KeyQ" || event.code === "Escape") {
            this._closeMenu();
            return;
          }
          return;
        }

        // Toggle Saga, Level Tracker & Jarl Council modal [J]
        if (event.code === "KeyJ") {
          this._toggleSagaModal();
          return;
        }

        if (event.code === "KeyM") {
          if (this.paused) return;
          if (this.hud.isSagaModalOpen()) this.hud.toggleSagaModal(false);
          const open = this.hud.toggleMap();
          this.input.setPointerLockAllowed(!open);
          this.input.clearLookDelta();
          this.audio.playInteract();
          return;
        }

        if (event.code === "KeyP" || (event.code === "Escape" && (this.mode === "onFoot" || this.hud.isSagaModalOpen() || this.hud.isMapOpen()))) {
          if (this.hud.isSagaModalOpen()) {
            this._toggleSagaModal(false);
            return;
          }
          if (this.hud.isMapOpen()) {
            this.hud.toggleMap(false);
            this.input.setPointerLockAllowed(true);
            return;
          }
          this._togglePause();
          return;
        }

        if (event.code === "KeyV") {
          this.audio.toggleMute();
          this.hud.showToast("Audio", this.audio.isMuted() ? "Muted" : "Unmuted", "info");
        }
      });
    }

    _startNewSaga(role) {
      this.progress.selectRole(role);
      this.player.setRoleVisual(role);
      this._applyGearVisualsAndPerks();
      this.quests.refreshDailyQuests(role);
      this._syncWorldVisuals();
      this.forceCameraSnap = true;
      this.audio.playVikingHorn();
      this._beginPlay(`Saga begun as ${this.progress.getRoleLabel()}! Press [J] anytime to track your 8-Chapter Road to Jarl.`);
      this.hud.showToast("Chapter 1 — First Hearth", "Complete 5 tasks to earn the Settler rank!", "gold");
      this.saveGame(true);
    }

    _beginPlay(welcomeMsg) {
      this.started = true;
      this.paused = false;
      this.input.clearKeys();
      this.input.clearLookDelta();
      this.input.setPointerLockAllowed(true);
      this.showMessage(welcomeMsg);
    }

    _togglePause(force) {
      const next = this.hud.togglePause(force);
      this.paused = next;
      this.input.setPointerLockAllowed(!next);
      this.input.clearKeys();
      this.input.clearLookDelta();
    }

    // ── Main Loop ─────────────────────────────────────────────
    startLoop() {
      const step = () => {
        window.requestAnimationFrame(step);
        const dt = this.time.tick();
        this.update(dt);
        this.render();
      };
      step();
    }

    justPressed(code) {
      const buffered = typeof this.input.consumePress === "function" && this.input.consumePress(code);
      const down = this.input.isDown(code);
      const fired = buffered || (down && !this.heldKeys[code]);
      this.heldKeys[code] = down;
      return fired;
    }

    update(delta) {
      const elapsed = this.time.elapsed;

      // Scenic live background camera while on title screen
      if (!this.started) {
        this.input.clearLookDelta();
        this.weather.update(delta, this.world.villageCenter);
        this.dayNight.update(delta * 0.25, this.weather.getState(), this.world.villageCenter);
        this.world.update(delta, elapsed, this.dayNight, this.weather);
        this.effects.update(delta, elapsed, this.world.villageCenter, this.dayNight.getNightFactor());
        this._updatePreviewCamera(delta);
        return;
      }

      if (this.paused) {
        this.input.clearLookDelta();
        this.input.clearPressedBuffer();
        return;
      }

      if (this._updateTransition(delta)) {
        const focus = this.player.group.position;
        this.weather.update(delta, focus);
        this.dayNight.update(delta, this.weather.getState(), focus);
        this.world.update(delta, elapsed, this.dayNight, this.weather);
        this.effects.update(delta, elapsed, focus, this.dayNight.getNightFactor());
        this.updateCamera();
        this.input.clearPressedBuffer();
        return;
      }

      // Cinematic cutscene mode
      if (this.mode === "cutscene" && this.cutscene) {
        const focus = this.player.group.position;
        this.weather.update(delta, focus);
        this.dayNight.update(delta, this.weather.getState(), focus);
        this.world.update(delta, elapsed, this.dayNight, this.weather);
        this.effects.update(delta, elapsed, focus, this.dayNight.getNightFactor());
        this.boat.update(delta, null, elapsed);
        this._updateCutscene(delta);
        this.input.clearPressedBuffer();
        return;
      }

      // Tick cooldowns
      this.boatCooldown = Math.max(0, this.boatCooldown - delta);
      this.fishCooldown = Math.max(0, this.fishCooldown - delta);
      this.messageTimer = Math.max(0, this.messageTimer - delta);
      this.warningCooldown = Math.max(0, this.warningCooldown - delta);
      for (const k of Object.keys(this.taskCooldowns)) {
        this.taskCooldowns[k] = Math.max(0, this.taskCooldowns[k] - delta);
      }
      for (let i = 0; i < this.berryCooldowns.length; i++) {
        this.berryCooldowns[i] = Math.max(0, this.berryCooldowns[i] - delta);
      }

      // Environment update
      const focusPos = this.mode === "boat" || this.mode === "seaRaid" ? this.boat.group.position : this.player.group.position;
      const inShelter = this.mode === "onFoot" && this.world.isInsideShelter(this.player.group.position);
      this.weather.setPlayerInShelter(inShelter);
      this.weather.update(delta, focusPos);
      const weatherState = this.weather.getState();
      this.dayNight.update(delta, weatherState, focusPos);
      this.world.update(delta, elapsed, this.dayNight, this.weather);

      const modalOpen = this.menuState.open || this.hud.isMapOpen() || this.hud.isSagaModalOpen();

      // Quick eat provision (G)
      if ((this.mode === "onFoot" || this.mode === "boat") && !modalOpen) {
        if (this.justPressed("KeyG")) {
          const res = this.progress.consumeProvision(this.stats);
          this.showMessage(res.message);
          if (res.ok) {
            this.audio.playEat();
            if (this.mode === "onFoot") this.player.playAction("eat", 0.7);
          } else {
            this.audio.playWarning();
          }
        }
      }

      // Mode-specific gameplay update
      let movCtx = { moving: false, sprinting: false };
      let prompt = "";
      let minigameState = null;

      if (modalOpen) {
        this.input.clearLookDelta();
        prompt = this.menuState.open
          ? "Press [1–9] or click an option · [Q] Close Menu"
          : this.hud.isSagaModalOpen()
          ? "Viewing Saga & Jarl Council · Press [J] or [Esc] to close"
          : "Viewing Fjord Map · Press [M] to close";
      } else if (this.mode === "onFoot") {
        this.player.setVisible(true);
        movCtx = this.player.update(delta, this.input, this.stats, this.audio) || movCtx;
        const activated = this.interactions.update(this.player.group.position, this.input);
        if (activated) {
          if (activated.type === "open-menu" && activated.target) {
            const builder = typeof activated.target.menuOptions === "function"
              ? activated.target.menuOptions
              : () => ({ title: "Settlement Work", options: activated.target.menuOptions });
            this._openMenu(builder(), builder);
          } else if (typeof activated.action === "function") {
            activated.action();
          }
        }
        prompt = this.interactions.getPrompt();
        this.locationLabel = getLocationLabel(this.player.group.position.x, this.player.group.position.z);
      } else if (this.mode === "boat") {
        prompt = this._updateBoatMode(delta);
        this.locationLabel = "Open Fjord Waters";
      } else if (this.mode === "fishing") {
        minigameState = this._updateFishing(delta);
        prompt =
          this.fishingStage === "idle"
            ? "[E] Cast Fishing Line · [Q] Leave Pier"
            : this.fishingStage === "waiting"
            ? "Watching the bobber… [Q] Leave"
            : this.fishingStage === "bite"
            ? "[E] / [Space] REEL IT IN!"
            : this.fishingStage === "choice"
            ? "[E] Eat Fish Now · [R] Store in Pack · [Q] Store & Leave"
            : "Hauling catch ashore…";
      } else if (this.mode === "smithing") {
        minigameState = this._updateSmithing(delta);
        prompt = "[E] / [Space] Hammer in golden heat zone · [Q] Stop";
      } else if (this.mode === "combat" || this.mode === "seaRaid") {
        minigameState = this._updateCombat(delta);
        prompt = "[E] / [Space] Strike in golden combat zone · [Q] Retreat";
      }

      if (this.mode !== "boat") {
        this.boat.update(delta, null, elapsed);
      }

      // Update villagers & dynamic quest/side-quest indicators
      const waypoint = this.quests.getActiveWaypoint(this.world);
      for (const v of this.villagers) {
        v.update(delta, this.dayNight.time);
        const sq = this.quests.getVillagerSideQuest(v.spec.name);
        if (sq && sq.status === "ready") {
          v.setQuestIndicator(true, 0xffd24a); // Bright gold: ready to claim!
        } else if (sq && sq.status === "available") {
          v.setQuestIndicator(true, 0x5fd6e8); // Bright Nordic cyan: optional side quest available!
        } else if (waypoint && Math.hypot(v.group.position.x - waypoint.x, v.group.position.z - waypoint.z) < 14) {
          v.setQuestIndicator(true, 0xffd24a);
        } else {
          v.setQuestIndicator(false);
        }
      }

      // Survival update
      const nearFire = this.world.isNearWarmZone(this.player.group.position);
      this.stats.update(delta, {
        moving: movCtx.moving,
        sprinting: movCtx.sprinting,
        onBoat: this.mode === "boat" || this.mode === "seaRaid",
        inShelter,
        nearFire,
        isNight: this.dayNight.isNight(),
        weatherPenalty: this.weather.getWarmthPenalty(),
        hasCloak: Boolean(this.progress.gear.woolCloak),
        coldResistanceMult: this.progress.getColdResistanceMultiplier(),
        staminaRegenMult: this.progress.getStaminaRegenMultiplier(),
      });

      if ((this.stats.isFreezing() || this.stats.isStarving()) && this.warningCooldown <= 0) {
        this.warningCooldown = 9.0;
        this.audio.playWarning();
        if (this.stats.isFreezing()) {
          this.showMessage("You are freezing! Warm up by a fire, enter a house, or eat a Hot Meal [G].");
        } else if (this.stats.isStarving()) {
          this.showMessage("You are starving! Press [G] to eat from your pack.");
        }
      }

      if (this.stats.isCollapsed()) {
        this._triggerCollapse();
        this.input.clearPressedBuffer();
        return;
      }

      // Sync passive saga milestones
      const passiveNotes = this.quests.syncState(this.progress);
      if (passiveNotes.length) {
        this._handleQuestNotifications(passiveNotes);
      }

      // Effects, Audio, Camera, Markers
      const distFromCenter = Math.hypot(focusPos.x, focusPos.z);
      this.effects.update(delta, elapsed, focusPos, this.dayNight.getNightFactor());
      this.audio.update(delta, elapsed, {
        nearFire,
        onBoat: this.mode === "boat" || this.mode === "seaRaid",
        nearShore: distFromCenter > 78,
        rainIntensity: weatherState.rainIntensity,
        windStrength: weatherState.windStrength,
      });

      this.updateCamera();
      this._updateFishingRig(elapsed);
      this.updateMarkers(elapsed);

      if (this.hud.isMapOpen()) {
        this.hud.renderMap(this.world, focusPos, this.player.yaw, this.boat.group.position, waypoint);
      }

      const inv = this.progress.getInventorySnapshot();
      const tracker = this.quests.getProgressTracker(this.progress, this.jarl);
      const jarlSnapshot = this.jarl.getSnapshot(this.progress);

      this.hud.update({
        stats: this.stats,
        clockText: this.dayNight.getClockString(),
        dayNumber: this.dayNight.getDayNumber(),
        mode: this.menuState.open ? "menu" : this.mode,
        prompt,
        message: this.messageTimer > 0 ? this.message : "",
        inventory: inv,
        weatherLabel: this.weather.getLabel(),
        location: this.locationLabel,
        playerYaw: this.player.yaw,
        playerPos: focusPos,
        waypoint,
        questSnapshot: this.quests.getSnapshot(),
        tracker,
        jarlSnapshot,
        menuState: this.menuState,
        minigameState,
        nearFire,
        isMuted: this.audio.isMuted(),
      });

      this.input.clearPressedBuffer();
    }

    _updatePreviewCamera(delta) {
      this.previewAngle += delta * 0.11;
      const radius = 105;
      const cx = Math.cos(this.previewAngle) * radius;
      const cz = Math.sin(this.previewAngle) * radius;
      this.camera.position.set(cx, 38, cz);
      this.camera.lookAt(4, 9, 8);
    }

    updateCamera() {
      if (this.mode === "smithing") {
        const fp = this.world.forgePoint;
        this._camPos.set(fp.x + 3.4, fp.y + 3.0, fp.z + 5.2);
        this.camera.position.lerp(this._camPos, 0.18);
        this.camera.lookAt(fp.x - 0.2, fp.y + 1.35, fp.z);
        return;
      }

      if (this.mode === "fishing") {
        const sp = this.world.fishingStandPoint;
        this._camPos.set(sp.x, this.player.group.position.y + 1.65, sp.z);
        this.camera.position.lerp(this._camPos, 0.22);
        this.camera.lookAt(this.world.fishingLookTarget);
        return;
      }

      if (this.mode === "combat") {
        const ap = this.world.arenaPoint;
        this._camPos.set(ap.x + 7.5, ap.y + 5.5, ap.z + 10.5);
        this.camera.position.lerp(this._camPos, 0.16);
        this.camera.lookAt(ap.x, ap.y + 1.4, ap.z);
        return;
      }

      if (this.mode === "seaRaid" && this.activeRaidSpot) {
        const rs = this.activeRaidSpot;
        this._camPos.set(rs.x + 16, 9.5, rs.z + 18);
        this.camera.position.lerp(this._camPos, 0.12);
        this.camera.lookAt(rs.x, 2.2, rs.z);
        return;
      }

      const focus = this.mode === "boat" ? this.boat.group.position : this.player.group.position;
      const inside = this.mode === "onFoot" && this.world.isInsideShelter(this.player.group.position);

      if (this.mode === "boat") {
        this._camOffset.set(0, 8.2, -19.5);
      } else if (inside) {
        this._camOffset.set(0, 2.7, -4.4);
      } else {
        this._camOffset.set(0, 3.8, -8.6);
      }

      const pitchFactor = this.mode === "boat" ? 0.45 : inside ? 0.55 : 0.95;
      this._camOffset.applyAxisAngle(this._xAxis, this.player.pitch * pitchFactor);
      this._camOffset.applyAxisAngle(this._yAxis, this.player.yaw);

      this._camPos.copy(focus).add(this._camOffset);
      const minFloor = this.world.getGroundHeightAt(this._camPos.x, this._camPos.z) + 1.25;
      if (this._camPos.y < minFloor) {
        this._camPos.y = minFloor;
      }

      const lerpAlpha = this.forceCameraSnap ? 1 : inside ? 0.24 : 0.14;
      this.camera.position.lerp(this._camPos, lerpAlpha);
      this._camTarget.set(
        focus.x,
        focus.y + (this.mode === "boat" ? 2.6 : inside ? 1.8 : 1.55),
        focus.z
      );
      this.camera.lookAt(this._camTarget);
      this.forceCameraSnap = false;
    }

    render() {
      this.renderer.render(this.scene, this.camera);
    }

    showMessage(text) {
      this.message = text;
      this.messageTimer = 4.2;
    }

    handleResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }
  }

  namespace.Game = Game;
})(window.VikingGame = window.VikingGame || {});
