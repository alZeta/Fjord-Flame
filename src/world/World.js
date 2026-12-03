(function attachWorld(namespace) {
  const { THREE } = window;

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function smoothstep(edge0, edge1, x) {
    const range = edge1 - edge0 || 1;
    const t = clamp01((x - edge0) / range);
    return t * t * (3 - 2 * t);
  }

  function pseudoRandom(seed) {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function distToSegmentSq(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 0.0001) {
      t = clamp01(((px - ax) * abx + (pz - az) * abz) / lenSq);
    }
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { distSq: dx * dx + dz * dz, t };
  }

  function getPTMaterial(name, opts = {}, fallbackColor = 0x7a6550) {
    const PT = namespace.ProceduralTextures;
    if (PT && typeof PT.getMaterial === "function") {
      return PT.getMaterial(name, opts);
    }
    return new THREE.MeshStandardMaterial({
      color: opts.color ?? fallbackColor,
      roughness: opts.roughness ?? 0.88,
      metalness: opts.metalness ?? 0.04,
      side: opts.side ?? THREE.FrontSide,
    });
  }

  class World {
    constructor(scene) {
      this.scene = scene;
      this.waterLevel = 0;
      this.worldSize = 280;
      this.islandRadiusX = 112;
      this.islandRadiusZ = 108;
      this.outerSeaRadius = 380;
      this.playerRadius = 0.55;
      this.surfacePadding = 0.25;

      // Navigation & collision structures
      this.obstacles = [];
      this.walkSurfaces = [];
      this.shelters = [];
      this.warmZones = [];
      this.housePortals = [];
      this.firePoints = [];
      this.chimneyPoints = [];
      this.windowMaterials = [];
      this.resourceNodes = {};
      this.upgradeGroups = { harbor: [], forge: [], watchtower: [], longhouse: [] };
      this.currentUpgradeTiers = { harbor: 0, forge: 0, watchtower: 0, longhouse: 0 };
      this.sheepList = [];
      this.grassWindUniforms = null;
      this.waterUniforms = null;

      // Key scenic coordinates (Y finalized right after terrain generation, BEFORE placing props!)
      this.villageCenter = new THREE.Vector3(0, 0, 12);
      this.bonfirePoint = new THREE.Vector3(0, 0, 12);
      this.playerSpawn = new THREE.Vector3(4, 0, 20);
      this.roleStonePoint = new THREE.Vector3(-9.5, 0, 13.5);
      this.upgradeTablePoint = new THREE.Vector3(9.5, 0, 15.5);
      this.workYardPoint = this.upgradeTablePoint; // backward-compatible alias
      this.forgePoint = new THREE.Vector3(22, 0, 12);
      this.storagePoint = new THREE.Vector3(-21, 0, 18);
      this.gardenPoint = new THREE.Vector3(17, 0, 28);
      this.housePosition = new THREE.Vector3(0, 0, -4);

      // Upper Ridge landmarks
      this.arenaPoint = new THREE.Vector3(0, 0, -56);
      this.sheepFieldPoint = new THREE.Vector3(-54, 0, -46);
      this.woodPoint = new THREE.Vector3(-56, 0, -12);
      this.stonePoint = new THREE.Vector3(56, 0, -34);

      // South-East Harbor Bay
      this.harborCenter = new THREE.Vector3(44, 0, 62);
      this.boatBubblePoint = new THREE.Vector3(48, 0, 66);
      this.fishingStandPoint = new THREE.Vector3(64.5, 0, 81.5);
      this.fishingSpot = this.fishingStandPoint;
      this.dockEnd = this.fishingStandPoint;
      this.fishingLookTarget = new THREE.Vector3(90, 1.0, 106);
      this.boatMoorPoint = new THREE.Vector3(69.5, 0.25, 74.0);
      this.boatStart = new THREE.Vector3(72.0, 0.25, 76.5);

      // 3 Wild Berry Groves
      this.berryPoints = [
        new THREE.Vector3(-42, 0, 34),
        new THREE.Vector3(46, 0, -6),
        new THREE.Vector3(-24, 0, -72),
      ];
      this.berryPoint = this.berryPoints[0];

      // 3 Sea Fishing Spots in deep water around the island
      this.seaFishingSpots = [
        new THREE.Vector3(96, 0, 112),
        new THREE.Vector3(-104, 0, 96),
        new THREE.Vector3(18, 0, -142),
      ];
      this.deepSeaPoint = this.seaFishingSpots[0];

      // Profession-exclusive world locations
      this.seaRaidSpots = [
        new THREE.Vector3(-118, 0, -48),
        new THREE.Vector3(114, 0, -56),
      ];
      this.raiderShips = [];
      this.deepOrePoint = new THREE.Vector3(64, 0, -44);
      this.highlandPoint = new THREE.Vector3(-48, 0, -68);
      this.patrolWaypoints = [
        new THREE.Vector3(18, 0, 38),
        new THREE.Vector3(-52, 0, 14),
        new THREE.Vector3(-48, 0, -58),
        new THREE.Vector3(4, 0, -70),
        new THREE.Vector3(58, 0, -20),
        new THREE.Vector3(44, 0, 48),
      ];

      // Jarl expansion houses & village dispute structures
      this.jarlHouseGroups = {};
      this.jarlHousePositions = {};
      this.builtJarlHouses = new Set();
      this.jarlDecisionGroups = {};
      this.jarlDecisionPositions = {};
      this.currentJarlDecisions = {};
      this._dynamicGlowMeshes = [];

      // Unified landmarks map for QuestSystem, HUD.renderMap & Cutscenes
      this.landmarks = {
        villageCenter: this.villageCenter,
        bonfire: this.bonfirePoint,
        longhouse: this.housePosition,
        forge: this.forgePoint,
        storage: this.storagePoint,
        garden: this.gardenPoint,
        arena: this.arenaPoint,
        sheepField: this.sheepFieldPoint,
        wood: this.woodPoint,
        stone: this.stonePoint,
        harbor: this.harborCenter,
        fishingSpot: this.fishingStandPoint,
        berryPoints: this.berryPoints,
        seaFishingSpots: this.seaFishingSpots,
        seaRaidSpots: this.seaRaidSpots,
        deepOrePoint: this.deepOrePoint,
        highlandPoint: this.highlandPoint,
        patrolWaypoints: this.patrolWaypoints,
        jarlHouses: this.jarlHousePositions,
        jarlDecisions: this.jarlDecisionPositions,
      };

      // Define smooth road network used both for terrain height grading & vertex-painted dirt paths
      this.roadSegments = [
        // Harbor Quay -> Village Square (gentle sweeping slope)
        { ax: 44, az: 62, ah: 1.4, bx: 30, bz: 44, bh: 4.5, width: 5.6 },
        { ax: 30, az: 44, ah: 4.5, bx: 14, bz: 26, bh: 7.4, width: 5.6 },
        { ax: 14, az: 26, ah: 7.4, bx: 0, bz: 14, bh: 8.2, width: 6.2 },
        // Village Square cross-paths
        { ax: 0, az: 12, ah: 8.2, bx: 0, bz: 3, bh: 8.2, width: 5.2 }, // to Longhouse door
        { ax: 0, az: 12, ah: 8.2, bx: 22, bz: 12, bh: 8.2, width: 4.6 }, // to Forge
        { ax: 0, az: 12, ah: 8.2, bx: -21, bz: 18, bh: 8.2, width: 4.6 }, // to Storehouse
        { ax: 8, az: 20, ah: 8.1, bx: 17, bz: 28, bh: 7.8, width: 4.0 }, // to Garden
        { ax: 22, az: 12, ah: 8.2, bx: 32, bz: 2, bh: 8.4, width: 4.0 }, // to Smith House
        // Village -> Upper Warrior Ridge (smooth western switchback ramp)
        { ax: -10, az: 12, ah: 8.2, bx: -16, bz: -16, bh: 10.6, width: 5.2 },
        { ax: -16, az: -16, ah: 10.6, bx: -10, bz: -38, bh: 13.4, width: 5.2 },
        { ax: -10, az: -38, ah: 13.4, bx: 0, bz: -50, bh: 14.5, width: 5.4 },
        // Village -> Logging Grove -> Shepherd's Meadow
        { ax: -21, az: 18, ah: 8.2, bx: -40, bz: 2, bh: 8.8, width: 4.4 },
        { ax: -40, az: 2, ah: 8.8, bx: -56, bz: -12, bh: 9.2, width: 4.6 },
        { ax: -56, az: -12, ah: 9.2, bx: -55, bz: -30, bh: 10.4, width: 4.4 },
        { ax: -55, az: -30, ah: 10.4, bx: -54, bz: -46, bh: 11.4, width: 4.6 },
        // Ridge -> Shepherd's Meadow (via Shepherd & Warrior Houses)
        { ax: -10, az: -38, ah: 13.4, bx: -34, bz: -42, bh: 12.2, width: 4.4 },
        { ax: -34, az: -42, ah: 12.2, bx: -54, bz: -46, bh: 11.4, width: 4.4 },
        // Village & Ridge -> Stone Quarry
        { ax: 22, az: 12, ah: 8.2, bx: 40, bz: -10, bh: 9.8, width: 4.4 },
        { ax: 40, az: -10, ah: 9.8, bx: 56, bz: -34, bh: 11.2, width: 4.8 },
        { ax: 0, az: -56, ah: 14.5, bx: 28, bz: -45, bh: 13.0, width: 4.4 },
        { ax: 28, az: -45, ah: 13.0, bx: 56, bz: -34, bh: 11.2, width: 4.4 },
      ];

      // Flat pads for buildings and major plazas (ensures zero floating walls or uneven interiors)
      this.flatPads = [
        { x: 0, z: 12, rx: 32, rz: 24, h: 8.2, feather: 14 }, // Central Village Plateau
        { x: 0, z: -4, rx: 14, rz: 10, h: 8.2, feather: 8 }, // Longhouse pad
        { x: 40, z: 58, rx: 7, rz: 7, h: 1.4, feather: 7 }, // Harbor Quay beach
        { x: 0, z: -56, rx: 18, rz: 16, h: 14.5, feather: 11 }, // Upper Warrior Arena plateau
        { x: -54, z: -46, rx: 15, rz: 14, h: 11.4, feather: 10 }, // Shepherd's Meadow
        { x: -56, z: -12, rx: 12, rz: 12, h: 9.2, feather: 9 }, // Pine Logging Grove
        { x: 56, z: -34, rx: 13, rz: 12, h: 11.2, feather: 10 }, // Granite Quarry
        { x: 26, z: 46, rx: 8, rz: 8, h: 4.6, feather: 7 }, // Fisher House pad
        { x: 32, z: 2, rx: 8, rz: 8, h: 8.4, feather: 7 }, // Smith House pad
        { x: -36, z: -24, rx: 8, rz: 8, h: 10.4, feather: 7 }, // Shepherd House pad
        { x: -22, z: -46, rx: 8, rz: 8, h: 13.6, feather: 7 }, // Warrior House pad
        { x: 26, z: -42, rx: 8, rz: 8, h: 13.0, feather: 7 }, // Ridge House pad
        { x: 15, z: -62, rx: 6, rz: 6, h: 14.6, feather: 6 }, // Watchtower upgrade pad
      ];
    }

    build() {
      this.obstacles = [];
      this.walkSurfaces = [];
      this.shelters = [];
      this.warmZones = [];
      this.housePortals = [];
      this.firePoints = [];
      this.chimneyPoints = [];
      this.windowMaterials = [];
      this.resourceNodes = {};
      this.upgradeGroups = { harbor: [], forge: [], watchtower: [], longhouse: [] };
      this.sheepList = [];
      this.raiderShips = [];
      this.jarlHouseGroups = {};
      this.jarlHousePositions = {};
      this.jarlDecisionGroups = {};
      this.jarlDecisionPositions = {};
      this._dynamicGlowMeshes = [];

      // 1. Build Ocean & Terrain first
      this.waterMesh = this.createWater();
      this.scene.add(this.waterMesh);

      this.terrainMesh = this.createTerrain();
      this.scene.add(this.terrainMesh);

      // 2. Ground ALL landmark points BEFORE placing ANY props (CRITICAL FIX)
      this.groundKeyPoints();

      // 3. Build Harbor, Pier, Village, Arena, Work Sites, Homes & Upgrade Tiers
      this.scene.add(this.createHarbor());
      this.scene.add(this.createVillageCore());
      this.scene.add(this.createForgeArea());
      this.scene.add(this.createStorehouseMarket());
      this.scene.add(this.createHerbGarden());
      this.scene.add(this.createWarriorArena());
      this.scene.add(this.createSheepMeadow());
      this.scene.add(this.createLoggingGrove());
      this.scene.add(this.createStoneQuarry());
      this.scene.add(this.createBerryGroves());
      this.scene.add(this.createBuildings());
      this.scene.add(this.createUpgradeStructures());

      // 3b. Profession-Exclusive Landmarks, Raider Ships, Jarl Houses & Village Dispute Structures
      this.scene.add(this.createRaiderShips());
      this.scene.add(this.createProfessionLandmarks());
      this.scene.add(this.createJarlHouses());
      this.scene.add(this.createJarlDecisionStructures());

      // Keep landmarks references synced after building expansion plots
      this.landmarks.jarlHouses = this.jarlHousePositions;
      this.landmarks.jarlDecisions = this.jarlDecisionPositions;

      // 4. Instanced Nature (Spruce/Pine Forests, Grass Tufts, Granite Boulders & Sea Stacks)
      this.scene.add(this.createInstancedTrees());
      this.scene.add(this.createInstancedGrass());
      this.scene.add(this.createInstancedRocks());

      // 5. Re-ground points on walkSurfaces (e.g. fishingStandPoint on pier) and ensure safe spawn
      this.groundKeyPoints();
      const safeSpawn = this.findNearestStandPoint(this.playerSpawn.x, this.playerSpawn.z, 12);
      if (safeSpawn) {
        this.playerSpawn.copy(safeSpawn);
      }

      this.constrainBoatPosition(this.boatStart);
      this.constrainBoatPosition(this.boatMoorPoint);
      this.boatStart.y = this.waterLevel + 0.25;
      this.boatMoorPoint.y = this.waterLevel + 0.25;

      // Apply default (tier 0) upgrades & expansion visibility
      this.applyUpgradeVisuals(this.currentUpgradeTiers);
      this.applyJarlHouses(this.builtJarlHouses);
      this.applyJarlDecisionVisuals(this.currentJarlDecisions);
    }

    groundKeyPoints() {
      const groundList = [
        this.villageCenter,
        this.bonfirePoint,
        this.playerSpawn,
        this.roleStonePoint,
        this.upgradeTablePoint,
        this.forgePoint,
        this.storagePoint,
        this.gardenPoint,
        this.housePosition,
        this.arenaPoint,
        this.sheepFieldPoint,
        this.woodPoint,
        this.stonePoint,
        this.harborCenter,
        this.boatBubblePoint,
        this.fishingStandPoint,
        this.deepOrePoint,
        this.highlandPoint,
        ...this.berryPoints,
        ...this.patrolWaypoints,
      ];
      for (const pt of groundList) {
        pt.y = this.getGroundHeightAt(pt.x, pt.z);
      }
      for (const spot of this.seaRaidSpots) {
        spot.y = this.waterLevel;
      }
    }

    // =========================================================================
    // COORDINATE TRANSFORMS (Fixed to match Three.js rotation.y EXACTLY!)
    // =========================================================================
    localRectPoint(rect, localX, localZ) {
      const r = rect.rotation ?? rect.rot ?? 0;
      const cos = rect.cosine ?? Math.cos(r);
      const sin = rect.sine ?? Math.sin(r);
      return {
        x: rect.x + localX * cos + localZ * sin,
        z: rect.z - localX * sin + localZ * cos,
      };
    }

    toLocalRect(x, z, rect) {
      const r = rect.rotation ?? rect.rot ?? 0;
      const cos = rect.cosine ?? Math.cos(r);
      const sin = rect.sine ?? Math.sin(r);
      const dx = x - rect.x;
      const dz = z - rect.z;
      return {
        x: dx * cos - dz * sin,
        z: dx * sin + dz * cos,
      };
    }

    isInsideRect(x, z, rect, padding = 0) {
      const local = this.toLocalRect(x, z, rect);
      return Math.abs(local.x) <= rect.width * 0.5 + padding && Math.abs(local.z) <= rect.depth * 0.5 + padding;
    }

    addObstacle(x, z, width, depth, rotation = 0, padding = 0) {
      this.obstacles.push({
        x,
        z,
        width: width + padding * 2,
        depth: depth + padding * 2,
        rotation,
        cosine: Math.cos(rotation),
        sine: Math.sin(rotation),
      });
    }

    addObstacleLocal(centerX, centerZ, localX, localZ, width, depth, rotation = 0, padding = 0) {
      const wp = this.localRectPoint({ x: centerX, z: centerZ, rotation }, localX, localZ);
      this.addObstacle(wp.x, wp.z, width, depth, rotation, padding);
    }

    addWalkSurface(x, z, width, depth, rotation, height, padding = this.surfacePadding) {
      this.walkSurfaces.push({
        x,
        z,
        width,
        depth,
        rotation,
        height,
        padding,
        cosine: Math.cos(rotation),
        sine: Math.sin(rotation),
      });
    }

    addShelter(x, z, width, depth, rotation) {
      this.shelters.push({
        x,
        z,
        width,
        depth,
        rotation,
        cosine: Math.cos(rotation),
        sine: Math.sin(rotation),
      });
    }

    // =========================================================================
    // TERRAIN HEIGHT & ROAD GRADING
    // =========================================================================
    getRoadInfo(x, z) {
      let minDist = 999;
      let roadH = 0;
      let roadHalfW = 2.5;
      for (let i = 0; i < this.roadSegments.length; i += 1) {
        const seg = this.roadSegments[i];
        const res = distToSegmentSq(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        const d = Math.sqrt(res.distSq);
        const normD = d - seg.width * 0.5;
        if (normD < minDist) {
          minDist = normD;
          roadH = seg.ah + (seg.bh - seg.ah) * res.t;
          roadHalfW = seg.width * 0.5;
        }
      }
      return { edgeDist: minDist, height: roadH, halfWidth: roadHalfW };
    }

    getIslandMask(x, z) {
      const dx = x / this.islandRadiusX;
      const dz = z / this.islandRadiusZ;
      const radial = Math.sqrt(dx * dx + dz * dz);
      const angle = Math.atan2(z, x);

      const coastNoise =
        Math.sin(angle * 3.0 + 0.45) * 0.055 +
        Math.cos(angle * 5.0 - 0.8) * 0.04 +
        Math.sin(angle * 8.0 + 1.2) * 0.018;

      // Scenic South-East Harbor Cove carved gently so pier extends straight into deep water
      const coveX = (x - 66) / 28;
      const coveZ = (z - 80) / 26;
      const harborCove = Math.exp(-(coveX * coveX + coveZ * coveZ)) * 0.36;

      // Subtle northern fjord inlet
      const northX = (x + 26) / 30;
      const northZ = (z + 94) / 20;
      const northCove = Math.exp(-(northX * northX + northZ * northZ)) * 0.14;

      return 1.0 - radial - coastNoise - harborCove - northCove;
    }

    hill(x, z, cx, cz, rx, rz, h) {
      const nx = (x - cx) / rx;
      const nz = (z - cz) / rz;
      const d2 = nx * nx + nz * nz;
      if (d2 >= 1) return 0;
      const f = 1 - d2;
      return f * f * h;
    }

    getTerrainHeight(x, z) {
      const mask = this.getIslandMask(x, z);
      if (mask <= -0.18) {
        return -5.0;
      }

      // Coastal shelf rises smoothly out of the fjord
      const coastRise = smoothstep(-0.14, 0.12, mask);
      let h = -4.2 + coastRise * 5.6;
      h += smoothstep(0.05, 0.55, mask) * 6.4;

      // Dramatic Nordic Fjord ridges & alpine flanks around north, west, and east
      h += this.hill(x, z, -76, -54, 42, 38, 12.5); // NW granite mountain
      h += this.hill(x, z, 36, -78, 44, 34, 15.0); // NE alpine crag
      h += this.hill(x, z, -12, -88, 36, 26, 11.0); // North headland peak
      h += this.hill(x, z, 78, -14, 36, 36, 9.8); // East cliff headland
      h += this.hill(x, z, -82, 18, 36, 34, 8.8); // West coastal ridge
      h += this.hill(x, z, -24, 58, 34, 28, 5.2); // SW meadow hill

      // Organic rolling hills
      const undul =
        Math.sin(x * 0.055 + 0.4) * 0.85 +
        Math.cos(z * 0.062 - 0.3) * 0.8 +
        Math.sin((x + z) * 0.038) * 0.95 +
        Math.cos((x - z) * 0.085) * 0.4;
      h += undul * smoothstep(0.0, 0.35, mask);

      // Gentle depression toward South-East harbor bay
      const bayDx = (x - 54) / 34;
      const bayDz = (z - 70) / 30;
      const bayFactor = Math.exp(-(bayDx * bayDx + bayDz * bayDz));
      h = THREE.MathUtils.lerp(h, -1.2, bayFactor * 0.72);

      // Blend smoothly onto flat village/landmark pads
      for (let i = 0; i < this.flatPads.length; i += 1) {
        const pad = this.flatPads[i];
        const dx = Math.abs(x - pad.x) - pad.rx;
        const dz = Math.abs(z - pad.z) - pad.rz;
        const outsideDist = Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
        if (outsideDist < pad.feather) {
          const w = 1 - smoothstep(0, pad.feather, outsideDist);
          h = THREE.MathUtils.lerp(h, pad.h, w);
        }
      }

      // Grade roads smoothly so player & villagers walk effortlessly with slope <= 0.35
      const road = this.getRoadInfo(x, z);
      if (road.edgeDist < 6.5) {
        const rw = 1 - smoothstep(0.0, 6.5, Math.max(0, road.edgeDist));
        h = THREE.MathUtils.lerp(h, road.height, rw * 0.82);
      }

      return h;
    }

    getGroundHeightAt(x, z) {
      const terrainY = this.getTerrainHeight(x, z);
      let height = terrainY;
      for (let i = 0; i < this.walkSurfaces.length; i += 1) {
        const s = this.walkSurfaces[i];
        const local = this.toLocalRect(x, z, s);
        const hw = s.width * 0.5;
        const hd = s.depth * 0.5;
        const pad = s.padding ?? this.surfacePadding;

        if (Math.abs(local.x) <= hw && Math.abs(local.z) <= hd) {
          height = Math.max(height, s.height);
          continue;
        }
        if (pad > 0 && Math.abs(local.x) <= hw + pad && Math.abs(local.z) <= hd + pad) {
          const ex = Math.max(0, Math.abs(local.x) - hw);
          const ez = Math.max(0, Math.abs(local.z) - hd);
          const blend = 1 - clamp01(Math.max(ex, ez) / pad);
          height = Math.max(height, THREE.MathUtils.lerp(terrainY, s.height, blend * blend));
        }
      }
      return height;
    }

    getSurfaceSlopeAt(x, z, sample = 0.6) {
      const hx1 = this.getGroundHeightAt(x + sample, z);
      const hx0 = this.getGroundHeightAt(x - sample, z);
      const hz1 = this.getGroundHeightAt(x, z + sample);
      const hz0 = this.getGroundHeightAt(x, z - sample);
      const dhdx = (hx1 - hx0) / (sample * 2);
      const dhdz = (hz1 - hz0) / (sample * 2);
      return Math.hypot(dhdx, dhdz);
    }

    getSlopeAt(x, z, sample = 0.6) {
      return this.getSurfaceSlopeAt(x, z, sample);
    }

    isWaterAt(x, z) {
      for (let i = 0; i < this.walkSurfaces.length; i += 1) {
        if (this.isInsideRect(x, z, this.walkSurfaces[i], 0.15)) {
          return false;
        }
      }
      return this.getTerrainHeight(x, z) <= this.waterLevel + 0.12;
    }

    // =========================================================================
    // CUSTOM GLSL ANIMATED NORDIC FJORD OCEAN
    // =========================================================================
    createWater() {
      const geo = new THREE.PlaneGeometry(920, 920, 120, 120);
      geo.rotateX(-Math.PI / 2);

      this.waterUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1cf) },
        uSkyColor: { value: new THREE.Color(0x528bc4) },
        uHorizonColor: { value: new THREE.Color(0xc4d8e6) },
        uNightFactor: { value: 0.0 },
        uIslandRX: { value: this.islandRadiusX },
        uIslandRZ: { value: this.islandRadiusZ },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms: this.waterUniforms,
        transparent: false,
        depthWrite: true,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vWorldPos;
          varying vec3 vNormalW;
          varying float vWaveH;

          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vec2 p = worldPos.xz;

            // Layered Nordic fjord ocean waves + analytical derivatives
            float t = uTime;
            float w1 = sin(p.x * 0.085 + p.y * 0.062 + t * 1.15);
            float w2 = sin(p.x * -0.058 + p.y * 0.115 + t * 1.48);
            float w3 = sin(p.x * 0.18 - p.y * 0.14 + t * 2.1);
            float w4 = cos(p.x * 0.27 + p.y * 0.24 - t * 2.65);

            float h = w1 * 0.22 + w2 * 0.16 + w3 * 0.075 + w4 * 0.04;

            // Analytical slopes dH/dx and dH/dz
            float dhdx =
              cos(p.x * 0.085 + p.y * 0.062 + t * 1.15) * (0.22 * 0.085) +
              cos(p.x * -0.058 + p.y * 0.115 + t * 1.48) * (0.16 * -0.058) +
              cos(p.x * 0.18 - p.y * 0.14 + t * 2.1) * (0.075 * 0.18) -
              sin(p.x * 0.27 + p.y * 0.24 - t * 2.65) * (0.04 * 0.27);

            float dhdz =
              cos(p.x * 0.085 + p.y * 0.062 + t * 1.15) * (0.22 * 0.062) +
              cos(p.x * -0.058 + p.y * 0.115 + t * 1.48) * (0.16 * 0.115) +
              cos(p.x * 0.18 - p.y * 0.14 + t * 2.1) * (0.075 * -0.14) -
              sin(p.x * 0.27 + p.y * 0.24 - t * 2.65) * (0.04 * 0.24);

            worldPos.y += h;
            vWorldPos = worldPos.xyz;
            vNormalW = normalize(vec3(-dhdx * 2.2, 1.0, -dhdz * 2.2));
            vWaveH = h;

            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uSkyColor;
          uniform vec3 uHorizonColor;
          uniform float uNightFactor;
          uniform float uIslandRX;
          uniform float uIslandRZ;

          varying vec3 vWorldPos;
          varying vec3 vNormalW;
          varying float vWaveH;

          void main() {
            vec2 p = vWorldPos.xz;

            // Fine animated ripple perturbation in fragment space for crisp sun glints
            float r1 = sin(p.x * 0.65 + uTime * 2.4 + sin(p.y * 0.42)) * 0.045;
            float r2 = cos(p.y * 0.72 - uTime * 2.1 + cos(p.x * 0.38)) * 0.045;
            vec3 N = normalize(vNormalW + vec3(r1, 0.0, r2));

            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 L = normalize(uSunDir);
            if (uNightFactor > 0.55) {
              L = normalize(vec3(-uSunDir.x, max(0.22, -uSunDir.y), -uSunDir.z));
            }

            // Approximate island coastline shape for shallow teal & shoreline foam
            float angle = atan(p.y, p.x);
            float coastNoise =
              sin(angle * 3.0 + 0.45) * 0.055 +
              cos(angle * 5.0 - 0.8) * 0.04 +
              sin(angle * 8.0 + 1.2) * 0.018;
            vec2 cove = vec2((p.x - 66.0) / 28.0, (p.y - 80.0) / 26.0);
            float harborCove = exp(-dot(cove, cove)) * 0.36;
            vec2 ncove = vec2((p.x + 26.0) / 30.0, (p.y + 94.0) / 20.0);
            float northCove = exp(-dot(ncove, ncove)) * 0.14;

            float radial = length(vec2(p.x / uIslandRX, p.y / uIslandRZ));
            float coastDist = radial + coastNoise + harborCove + northCove - 1.0;

            float shallowMask = 1.0 - smoothstep(-0.04, 0.34, coastDist);

            // Day & night fjord color palette
            vec3 deepDay = vec3(0.05, 0.16, 0.28);
            vec3 shallowDay = vec3(0.14, 0.44, 0.47);
            vec3 deepNight = vec3(0.015, 0.045, 0.095);
            vec3 shallowNight = vec3(0.04, 0.13, 0.19);

            vec3 deepCol = mix(deepDay, deepNight, uNightFactor);
            vec3 shallowCol = mix(shallowDay, shallowNight, uNightFactor);
            vec3 waterBase = mix(deepCol, shallowCol, shallowMask);

            // Subtle wave crest scatter
            waterBase += vec3(0.04, 0.09, 0.11) * clamp(vWaveH * 2.2, 0.0, 1.0) * (1.0 - uNightFactor * 0.7);

            // Schlick Fresnel reflection of sky & horizon
            float ndotv = max(dot(N, V), 0.0);
            float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);
            vec3 reflCol = mix(uSkyColor, uHorizonColor, 0.55);
            vec3 col = mix(waterBase, reflCol, clamp(fresnel * 0.78, 0.0, 0.88));

            // Crisp specular sun / moon glints
            vec3 H = normalize(L + V);
            float specTight = pow(max(dot(N, H), 0.0), 160.0) * 1.45;
            float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.24;
            float specFade = mix(1.0, 0.45, uNightFactor);
            col += uSunColor * (specTight + specBroad) * specFade;

            // Animated shoreline white foam bands
            float foamWave = sin(coastDist * 55.0 - uTime * 3.1 + sin(angle * 16.0) * 1.5);
            float shoreBand = (1.0 - smoothstep(-0.02, 0.11, abs(coastDist - 0.01)));
            float foam = shoreBand * smoothstep(0.15, 0.85, foamWave * 0.5 + 0.5 + (0.04 - abs(coastDist)) * 8.0);
            vec3 foamCol = mix(vec3(0.86, 0.93, 0.96), vec3(0.35, 0.46, 0.58), uNightFactor);
            col = mix(col, foamCol, clamp(foam * 0.72, 0.0, 0.85));

            // Seamless horizon distance fog so there is zero ocean edge cutoff
            float camDist = length(cameraPosition.xz - vWorldPos.xz);
            float fogFactor = smoothstep(140.0, 420.0, camDist);
            col = mix(col, uHorizonColor, fogFactor);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = this.waterLevel;
      mesh.receiveShadow = false;
      return mesh;
    }

    updateWater(elapsed, dayNight, weather) {
      if (!this.waterUniforms) return;
      this.waterUniforms.uTime.value = elapsed;
      if (dayNight) {
        this.waterUniforms.uSunDir.value.copy(dayNight.getSunDirection());
        this.waterUniforms.uNightFactor.value = dayNight.getNightFactor();
        if (typeof dayNight.getSkyColors === "function") {
          const cols = dayNight.getSkyColors();
          this.waterUniforms.uSunColor.value.copy(cols.sunColor);
          this.waterUniforms.uSkyColor.value.copy(cols.mid);
          this.waterUniforms.uHorizonColor.value.copy(cols.horizon);
        }
      }
      if (weather && weather.overcast > 0.01) {
        this.waterUniforms.uSunColor.value.multiplyScalar(1 - weather.overcast * 0.55);
      }
    }

    // =========================================================================
    // SMOOTH-NORMAL VERTEX-PAINTED TERRAIN WITH CLIFFS, MOSS & DIRT PATHS
    // =========================================================================
    createTerrain() {
      const geo = new THREE.PlaneGeometry(this.worldSize, this.worldSize, 180, 180);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        pos.setY(i, this.getTerrainHeight(x, z));
      }

      // Compute smooth normals BEFORE coloring so slope-based cliff shading is exact!
      geo.computeVertexNormals();

      const normals = geo.attributes.normal;
      const colors = new Float32Array(pos.count * 3);

      const wetSandCol = new THREE.Color(0x5d513e);
      const beachSandCol = new THREE.Color(0x9b8967);
      const meadowCol = new THREE.Color(0x577541);
      const mossCol = new THREE.Color(0x425b33);
      const heatherCol = new THREE.Color(0x636646);
      const cliffCol = new THREE.Color(0x595c61);
      const darkCliffCol = new THREE.Color(0x3f4348);
      const snowPeakCol = new THREE.Color(0xd5dde3);
      const dirtPathCol = new THREE.Color(0x7c674a);
      const cobbleCol = new THREE.Color(0x787368);
      const arenaSandCol = new THREE.Color(0xb89c6b);
      const c = new THREE.Color();

      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ny = normals.getY(i);

        // Organic noise for natural Nordic biome variation
        const n1 = Math.sin(x * 0.09 + z * 0.07) * 0.5 + 0.5;
        const n2 = Math.cos(x * 0.21 - z * 0.19) * 0.5 + 0.5;
        const patch = n1 * 0.65 + n2 * 0.35;

        if (y < 0.45) {
          c.copy(wetSandCol).lerp(beachSandCol, smoothstep(-0.35, 0.45, y));
        } else if (y < 1.55) {
          c.copy(beachSandCol).lerp(meadowCol, smoothstep(0.45, 1.55, y));
        } else if (y < 10.5) {
          c.copy(meadowCol).lerp(mossCol, smoothstep(0.25, 0.85, patch) * 0.65);
          c.lerp(heatherCol, smoothstep(6.5, 10.5, y) * 0.35);
        } else {
          c.copy(mossCol).lerp(heatherCol, smoothstep(10.5, 16.5, y));
        }

        // Craggy Nordic granite cliffs wherever slope is steep (normal.y < 0.78)
        if (ny < 0.82) {
          const cliffBlend = smoothstep(0.82, 0.58, ny);
          const rockShade = cliffCol.clone().lerp(darkCliffCol, patch * 0.55);
          c.lerp(rockShade, cliffBlend);
        }

        // Snow-dusted alpine peaks on the tallest ridges
        if (y > 17.5 && ny > 0.62) {
          const snowW = smoothstep(17.5, 22.0, y) * smoothstep(0.62, 0.82, ny);
          c.lerp(snowPeakCol, snowW * 0.85);
        }

        // Packed earth / cobblestone paths painted directly into terrain (ZERO z-fighting!)
        const road = this.getRoadInfo(x, z);
        if (road.edgeDist < 1.8 && y > 0.7) {
          const pathW = 1 - smoothstep(-0.35, 1.6, road.edgeDist);
          const nearVillage = Math.hypot(x, z - 12) < 28;
          const targetRoadCol = nearVillage && patch > 0.48 ? cobbleCol : dirtPathCol;
          c.lerp(targetRoadCol, pathW * 0.86);
        }

        // Central village plaza cobble/packed earth circle
        const distVillage = Math.hypot(x - this.villageCenter.x, z - this.villageCenter.z);
        if (distVillage < 15.5) {
          const plazaW = 1 - smoothstep(10.5, 15.5, distVillage);
          c.lerp(patch > 0.5 ? cobbleCol : dirtPathCol, plazaW * 0.78);
        }

        // Warrior Arena golden sand pit
        const distArena = Math.hypot(x - this.arenaPoint.x, z - this.arenaPoint.z);
        if (distArena < 11.2) {
          const sandW = 1 - smoothstep(8.8, 11.2, distArena);
          c.lerp(arenaSandCol, sandW * 0.92);
        }

        // Stone Quarry exposed granite floor
        const distQuarry = Math.hypot(x - this.stonePoint.x, z - this.stonePoint.z);
        if (distQuarry < 11.5) {
          const qW = 1 - smoothstep(7.5, 11.5, distQuarry);
          c.lerp(cliffCol, qW * 0.82);
        }

        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
      });

      const terrain = new THREE.Mesh(geo, mat);
      terrain.receiveShadow = true;
      terrain.castShadow = true;
      return terrain;
    }

    // =========================================================================
    // SOUTH-EAST HARBOR BAY & STURDY TIMBER PIER
    // =========================================================================
    createHarbor() {
      const group = new THREE.Group();
      const plankMat = getPTMaterial("timberPlanks", { repeatX: 3, repeatY: 1 }, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", { repeatX: 1, repeatY: 2 }, 0x4b3525);
      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 1 }, 0x6f7173);
      const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb0986b, roughness: 0.9 });

      // Stone harbor quay apron flush along the shoreline, meeting the SE pier in a clean T-junction
      const quayRot = Math.PI * 0.25; // width along SW-NE shore, depth toward SE bay
      const quayBase = new THREE.Mesh(new THREE.BoxGeometry(15, 1.8, 9), stoneMat);
      quayBase.position.set(44, 0.75, 62);
      quayBase.rotation.y = quayRot;
      quayBase.castShadow = true;
      quayBase.receiveShadow = true;
      group.add(quayBase);

      const quayDeck = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.22, 8.6), plankMat);
      quayDeck.position.set(44, 1.65, 62);
      quayDeck.rotation.y = quayRot;
      quayDeck.castShadow = true;
      quayDeck.receiveShadow = true;
      group.add(quayDeck);
      this.addWalkSurface(44, 62, 15.2, 9.6, quayRot, 1.76, 1.1);

      // Sturdy main timber pier extending SE from (47, 65) to (67, 85)
      const pierCenterX = 56.5;
      const pierCenterZ = 74.5;
      const pierLen = 29;
      const pierWidth = 5.4;
      const pierY = 1.72;
      const pierRot = Math.PI * 0.25; // Local +Z runs SE (+X, +Z)

      const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(pierWidth, 0.24, pierLen), plankMat);
      pierDeck.position.set(pierCenterX, pierY, pierCenterZ);
      pierDeck.rotation.y = pierRot;
      pierDeck.castShadow = true;
      pierDeck.receiveShadow = true;
      group.add(pierDeck);
      this.addWalkSurface(pierCenterX, pierCenterZ, pierWidth + 0.5, pierLen + 0.8, pierRot, pierY + 0.12, 0.45);

      // Pier widening platform at tip for fishing & mooring
      const tipX = 65.5;
      const tipZ = 83.5;
      const tipDeck = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.26, 7.2), plankMat);
      tipDeck.position.set(tipX, pierY + 0.02, tipZ);
      tipDeck.rotation.y = pierRot;
      tipDeck.castShadow = true;
      tipDeck.receiveShadow = true;
      group.add(tipDeck);
      this.addWalkSurface(tipX, tipZ, 9.0, 7.6, pierRot, pierY + 0.14, 0.35);

      // Heavy pilings & mooring bollards along both pier edges
      const pierRect = { x: pierCenterX, z: pierCenterZ, rotation: pierRot };
      for (let lz = -pierLen * 0.45; lz <= pierLen * 0.48; lz += 3.8) {
        for (const side of [-1, 1]) {
          const wp = this.localRectPoint(pierRect, side * (pierWidth * 0.5 - 0.18), lz);
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.2, 8), darkLogMat);
          piling.position.set(wp.x, pierY - 1.7, wp.z);
          piling.castShadow = true;
          piling.receiveShadow = true;
          group.add(piling);
        }
      }

      // Mooring rope & coiled barrel props on quay
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 16), ropeMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(62.8, pierY + 0.22, 79.2);
      group.add(coil);

      const crateOffsets = [
        [41.5, 60.5],
        [43.2, 58.6],
        [48.5, 63.2],
      ];
      for (const [cx, cz] of crateOffsets) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.96, 10), plankMat);
        barrel.position.set(cx, 1.76 + 0.48, cz);
        barrel.castShadow = true;
        barrel.receiveShadow = true;
        group.add(barrel);
      }

      // Harbor beacon brazier near pier entrance
      const brazierPos = new THREE.Vector3(49.5, 1.85, 69.5);
      group.add(this.createStandingBrazier(brazierPos.x, brazierPos.y, brazierPos.z, 0.9));

      // Update exact fishing stand point on the pier tip
      this.fishingStandPoint.set(65.2, pierY + 0.14, 83.2);
      this.boatBubblePoint.set(55.5, pierY + 0.12, 73.5);
      this.boatMoorPoint.set(70.5, this.waterLevel + 0.25, 76.0);
      this.boatStart.set(73.0, this.waterLevel + 0.25, 78.5);

      return group;
    }

    createStandingBrazier(x, baseY, z, scale = 1.0) {
      const g = new THREE.Group();
      const ironMat = getPTMaterial("ironMetal", {}, 0x3b4046);
      const stoneMat = getPTMaterial("stoneWall", {}, 0x6b6c70);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.48 * scale, 0.62 * scale, 0.55 * scale, 8), stoneMat);
      plinth.position.y = 0.275 * scale;
      plinth.castShadow = true;
      plinth.receiveShadow = true;

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * scale, 0.34 * scale, 0.42 * scale, 8), ironMat);
      bowl.position.y = 0.72 * scale;
      bowl.castShadow = true;

      g.add(plinth, bowl);
      g.position.set(x, baseY, z);

      const fp = new THREE.Vector3(x, baseY + 0.85 * scale, z);
      fp.scale = 0.72 * scale;
      fp.intensity = 0.85;
      this.firePoints.push(fp);
      this.warmZones.push({ x, z, radius: 4.5 });
      return g;
    }

    // =========================================================================
    // VILLAGE CORE: BONFIRE, ROLE RUNESTONE, UPGRADE TABLE
    // =========================================================================
    createVillageCore() {
      const group = new THREE.Group();
      const stoneMat = getPTMaterial("stoneWall", { repeatX: 1, repeatY: 1 }, 0x6d7074);
      const plankMat = getPTMaterial("timberPlanks", { repeatX: 1, repeatY: 1 }, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4a3425);
      const ironMat = getPTMaterial("ironMetal", {}, 0x42474e);

      // 1. Grand Village Bonfire at villageCenter (0, 12)
      const bx = this.bonfirePoint.x;
      const by = this.bonfirePoint.y;
      const bz = this.bonfirePoint.z;

      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + pseudoRandom(i + 12) * 0.16, 0), stoneMat);
        rock.position.set(bx + Math.cos(a) * 1.65, by + 0.28, bz + Math.sin(a) * 1.65);
        rock.scale.set(1.15, 0.75, 1.0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }

      // Crossed firewood logs in bonfire pit
      for (let i = 0; i < 5; i += 1) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.75, 7), darkLogMat);
        const a = (i / 5) * Math.PI * 2;
        log.position.set(bx + Math.cos(a) * 0.35, by + 0.35, bz + Math.sin(a) * 0.35);
        log.rotation.z = Math.PI * 0.32;
        log.rotation.y = a;
        log.castShadow = true;
        group.add(log);
      }

      // Log benches around the bonfire
      for (let i = 0; i < 3; i += 1) {
        const a = i * ((Math.PI * 2) / 3) + 0.45;
        const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 2.6, 8), plankMat);
        bench.rotation.z = Math.PI / 2;
        bench.rotation.y = a + Math.PI / 2;
        bench.position.set(bx + Math.cos(a) * 4.2, by + 0.32, bz + Math.sin(a) * 4.2);
        bench.castShadow = true;
        bench.receiveShadow = true;
        group.add(bench);
      }

      const bonfirePt = new THREE.Vector3(bx, by + 0.25, bz);
      bonfirePt.scale = 1.45;
      bonfirePt.intensity = 1.45;
      this.firePoints.push(bonfirePt);
      this.warmZones.push({ x: bx, z: bz, radius: 7.5 });
      this.addObstacle(bx, bz, 2.6, 2.6, 0, 0.15);

      // 2. Role Runestone at (-9.5, 13.5)
      const rx = this.roleStonePoint.x;
      const ry = this.roleStonePoint.y;
      const rz = this.roleStonePoint.z;

      const runeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 0.42, 8), stoneMat);
      runeBase.position.set(rx, ry + 0.21, rz);
      runeBase.castShadow = true;
      runeBase.receiveShadow = true;

      const monolith = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.1, 0.56), stoneMat);
      monolith.position.set(rx, ry + 1.85, rz);
      monolith.rotation.y = 0.22;
      monolith.castShadow = true;
      monolith.receiveShadow = true;

      const capStone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.85, 4), stoneMat);
      capStone.position.set(rx, ry + 3.8, rz);
      capStone.rotation.y = 0.22 + Math.PI * 0.25;
      capStone.castShadow = true;

      const runeGlowMat = new THREE.MeshStandardMaterial({
        color: 0x74d8ff,
        emissive: 0x2ca8e8,
        emissiveIntensity: 1.4,
        roughness: 0.35,
      });
      this.windowMaterials.push(runeGlowMat);
      for (let r = 0; r < 3; r += 1) {
        const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.46 - r * 0.08, 0.12, 0.6), runeGlowMat);
        glyph.position.set(rx, ry + 1.55 + r * 0.52, rz);
        glyph.rotation.y = 0.22;
        group.add(glyph);
      }

      group.add(runeBase, monolith, capStone);
      this.addObstacle(rx, rz, 1.5, 1.2, 0.22, 0.25);

      // 3. Settlement Upgrade Table at (9.5, 15.5)
      const ux = this.upgradeTablePoint.x;
      const uy = this.upgradeTablePoint.y;
      const uz = this.upgradeTablePoint.z;

      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 1.65), plankMat);
      tableTop.position.set(ux, uy + 1.02, uz);
      tableTop.rotation.y = -0.25;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      group.add(tableTop);

      const uRect = { x: ux, z: uz, rotation: -0.25 };
      for (const [lx, lz] of [
        [-1.05, -0.62],
        [1.05, -0.62],
        [-1.05, 0.62],
        [1.05, 0.62],
      ]) {
        const lp = this.localRectPoint(uRect, lx, lz);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.02, 0.18), darkLogMat);
        leg.position.set(lp.x, uy + 0.51, lp.z);
        leg.castShadow = true;
        group.add(leg);
      }

      // Map parchment & tiny carved wooden longhouse model on table
      const parchment = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.04, 1.08),
        new THREE.MeshStandardMaterial({ color: 0xe2cfa4, roughness: 0.9 })
      );
      parchment.position.set(ux, uy + 1.13, uz);
      parchment.rotation.y = -0.25;
      const miniHall = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 4), ironMat);
      miniHall.position.set(ux + 0.35, uy + 1.3, uz - 0.1);
      group.add(parchment, miniHall);
      this.addObstacle(ux, uz, 2.7, 1.75, -0.25, 0.25);

      return group;
    }

    // =========================================================================
    // BLACKSMITH FORGE, STOREHOUSE/MARKET, HERB GARDEN
    // =========================================================================
    createForgeArea() {
      const group = new THREE.Group();
      const fx = this.forgePoint.x;
      const fy = this.forgePoint.y;
      const fz = this.forgePoint.z;

      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 1 }, 0x6a6c70);
      const darkLogMat = getPTMaterial("darkLogs", { repeatX: 1, repeatY: 1 }, 0x483222);
      const thatchMat = getPTMaterial("thatchRoof", { repeatX: 2, repeatY: 2 }, 0x866941);
      const ironMat = getPTMaterial("ironMetal", {}, 0x3b4047);
      const plankMat = getPTMaterial("timberPlanks", {}, 0x7b5a3d);

      // Stone hearth & forge coals
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 2.1), stoneMat);
      hearth.position.set(fx - 1.9, fy + 0.68, fz - 0.6);
      hearth.castShadow = true;
      hearth.receiveShadow = true;
      group.add(hearth);

      const hood = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.2, 4), stoneMat);
      hood.position.set(fx - 1.9, fy + 2.8, fz - 0.6);
      hood.rotation.y = Math.PI * 0.25;
      hood.castShadow = true;
      group.add(hood);

      const forgeFire = new THREE.Vector3(fx - 1.7, fy + 1.32, fz - 0.35);
      forgeFire.scale = 0.88;
      forgeFire.intensity = 1.15;
      this.firePoints.push(forgeFire);
      this.chimneyPoints.push(new THREE.Vector3(fx - 1.9, fy + 4.1, fz - 0.6));
      this.warmZones.push({ x: fx - 1.4, z: fz, radius: 5.8 });

      // Oak stump & iron anvil
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 0.92, 8), darkLogMat);
      stump.position.set(fx + 1.2, fy + 0.46, fz + 0.3);
      stump.castShadow = true;
      const anvilBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 0.46), ironMat);
      anvilBody.position.set(fx + 1.2, fy + 1.06, fz + 0.3);
      anvilBody.castShadow = true;
      const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 6), ironMat);
      anvilHorn.rotation.z = -Math.PI / 2;
      anvilHorn.position.set(fx + 1.85, fy + 1.12, fz + 0.3);
      group.add(stump, anvilBody, anvilHorn);
      this.resourceNodes.forgeAnvil = anvilBody;

      // Water quench trough
      const trough = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 0.72), plankMat);
      trough.position.set(fx + 1.5, fy + 0.33, fz - 1.6);
      trough.castShadow = true;
      const quenchWater = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.08, 0.54),
        new THREE.MeshStandardMaterial({ color: 0x265e73, roughness: 0.2, metalness: 0.1 })
      );
      quenchWater.position.set(fx + 1.5, fy + 0.62, fz - 1.6);
      group.add(trough, quenchWater);

      // Open heavy timber canopy roof
      for (const [ox, oz] of [
        [-3.2, -2.5],
        [3.2, -2.5],
        [-3.2, 2.5],
        [3.2, 2.5],
      ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), darkLogMat);
        post.position.set(fx + ox, fy + 1.6, fz + oz);
        post.castShadow = true;
        group.add(post);
      }

      const roofL = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.28, 3.4), thatchMat);
      roofL.position.set(fx, fy + 3.65, fz - 1.45);
      roofL.rotation.x = 0.42;
      roofL.castShadow = true;
      roofL.receiveShadow = true;
      const roofR = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.28, 3.4), thatchMat);
      roofR.position.set(fx, fy + 3.65, fz + 1.45);
      roofR.rotation.x = -0.42;
      roofR.castShadow = true;
      roofR.receiveShadow = true;
      group.add(roofL, roofR);

      this.addObstacle(fx - 1.9, fz - 0.6, 2.6, 2.1, 0, 0.2);
      this.addObstacle(fx + 1.2, fz + 0.3, 1.2, 1.0, 0, 0.2);
      this.addShelter(fx, fz, 6.4, 5.0, 0);

      return group;
    }

    createStorehouseMarket() {
      const group = new THREE.Group();
      const sx = this.storagePoint.x;
      const sy = this.storagePoint.y;
      const sz = this.storagePoint.z;

      const plankMat = getPTMaterial("timberPlanks", { repeatX: 2, repeatY: 1 }, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4b3424);
      const thatchMat = getPTMaterial("thatchRoof", { repeatX: 2, repeatY: 2 }, 0x866a42);
      const sailMat = getPTMaterial("sailCloth", { repeatX: 2, repeatY: 1 }, 0xc94238);

      // Market counter & striped Viking awning
      const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.2), plankMat);
      counter.position.set(sx, sy + 0.525, sz + 1.2);
      counter.castShadow = true;
      counter.receiveShadow = true;
      group.add(counter);

      for (const ox of [-2.2, 2.2]) {
        for (const oz of [-1.4, 1.6]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.9, 0.2), darkLogMat);
          post.position.set(sx + ox, sy + 1.45, sz + oz);
          post.castShadow = true;
          group.add(post);
        }
      }

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 3.8), sailMat);
      canopy.position.set(sx, sy + 2.95, sz + 0.1);
      canopy.rotation.x = 0.22;
      canopy.castShadow = true;
      group.add(canopy);

      // Timber storehouse back shed
      const shed = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 3.2), plankMat);
      shed.position.set(sx, sy + 1.4, sz - 3.2);
      shed.castShadow = true;
      shed.receiveShadow = true;
      const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 4.2), thatchMat);
      shedRoof.position.set(sx, sy + 3.0, sz - 3.2);
      shedRoof.rotation.x = -0.22;
      shedRoof.castShadow = true;
      group.add(shed, shedRoof);

      // Barrels & trade crates
      for (const [ox, oz] of [
        [-2.8, 0.6],
        [-3.4, -0.3],
        [2.9, 0.4],
      ]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.92, 10), plankMat);
        barrel.position.set(sx + ox, sy + 0.46, sz + oz);
        barrel.castShadow = true;
        group.add(barrel);
      }

      this.addObstacle(sx, sz - 3.2, 5.6, 3.2, 0, 0.25);
      this.addObstacle(sx, sz + 1.2, 4.6, 1.2, 0, 0.2);
      return group;
    }

    createHerbGarden() {
      const group = new THREE.Group();
      const gx = this.gardenPoint.x;
      const gy = this.gardenPoint.y;
      const gz = this.gardenPoint.z;

      const plankMat = getPTMaterial("timberPlanks", {}, 0x6c4e35);
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.96 });
      const herbMat = new THREE.MeshStandardMaterial({ color: 0x4f8a42, roughness: 0.82 });
      const flowerMat = new THREE.MeshStandardMaterial({ color: 0x8b67bd, roughness: 0.78 });

      for (let row = -1; row <= 1; row += 1) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.38, 1.35), plankMat);
        bed.position.set(gx, gy + 0.19, gz + row * 1.95);
        bed.castShadow = true;
        bed.receiveShadow = true;
        const soil = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 1.08), soilMat);
        soil.position.set(gx, gy + 0.36, gz + row * 1.95);
        group.add(bed, soil);

        for (let col = -2; col <= 2; col += 1) {
          const clump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), col % 2 === 0 ? herbMat : flowerMat);
          clump.position.set(gx + col * 0.92, gy + 0.56, gz + row * 1.95);
          clump.scale.set(1.2, 0.85, 1.0);
          clump.castShadow = true;
          group.add(clump);
        }
      }

      return group;
    }

    // =========================================================================
    // UPPER RIDGE: WARRIOR ARENA, SHEEP MEADOW, LOGGING GROVE, QUARRY, BERRIES
    // =========================================================================
    createWarriorArena() {
      const group = new THREE.Group();
      const ax = this.arenaPoint.x;
      const ay = this.arenaPoint.y;
      const az = this.arenaPoint.z;
      const radius = 11.2;

      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4b3525);
      const plankMat = getPTMaterial("timberPlanks", {}, 0x7d5d3f);
      const strawMat = getPTMaterial("thatchRoof", {}, 0xbfa060);
      const shieldRedMat = new THREE.MeshStandardMaterial({ color: 0xa83228, roughness: 0.72 });
      const ironMat = getPTMaterial("ironMetal", {}, 0x40454c);

      // Circular timber palisade with wide South entrance gap (+Z)
      const segments = 26;
      for (let i = 0; i < segments; i += 1) {
        const angle = (i / segments) * Math.PI * 2;
        const px = ax + Math.cos(angle) * radius;
        const pz = az + Math.sin(angle) * radius;
        // Leave wide southern doorway open (around +Z => angle ≈ PI/2)
        const distToGate = Math.abs(Math.atan2(Math.sin(angle - Math.PI * 0.5), Math.cos(angle - Math.PI * 0.5)));
        if (distToGate < 0.34) continue;

        const postY = this.getTerrainHeight(px, pz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.6, 7), darkLogMat);
        post.position.set(px, postY + 1.25, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);

        // Conical sharpened stake tip
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 7), darkLogMat);
        tip.position.set(px, postY + 2.8, pz);
        group.add(tip);

        this.addObstacle(px, pz, 0.75, 0.75, 0, 0.12);
      }

      // Twin entrance braziers flanking the South arena gate
      group.add(this.createStandingBrazier(ax - 3.6, ay, az + radius - 0.5, 1.05));
      group.add(this.createStandingBrazier(ax + 3.6, ay, az + radius - 0.5, 1.05));

      // 3 Training Dummies inside the sand ring
      const dummyOffsets = [
        [-4.2, -3.5, 0.5],
        [0, -5.2, 0.0],
        [4.2, -3.5, -0.5],
      ];
      this.resourceNodes.trainingDummies = [];
      for (const [ox, oz, rot] of dummyOffsets) {
        const dummy = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.9, 7), darkLogMat);
        post.position.y = 0.95;
        const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 6), plankMat);
        cross.rotation.z = Math.PI / 2;
        cross.position.y = 1.42;
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.85, 8), strawMat);
        torso.position.y = 1.32;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), strawMat);
        head.position.y = 1.94;
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 12), shieldRedMat);
        shield.rotation.x = Math.PI / 2;
        shield.position.set(0.35, 1.35, 0.28);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ironMat);
        boss.position.set(0.35, 1.35, 0.34);

        dummy.add(post, cross, torso, head, shield, boss);
        dummy.position.set(ax + ox, this.getTerrainHeight(ax + ox, az + oz), az + oz);
        dummy.rotation.y = rot;
        dummy.traverse((c) => {
          if (c.isMesh) c.castShadow = true;
        });
        group.add(dummy);
        this.resourceNodes.trainingDummies.push(dummy);
        this.addObstacle(ax + ox, az + oz, 0.8, 0.8, 0, 0.1);
      }

      return group;
    }

    createSheepMeadow() {
      const group = new THREE.Group();
      const sx = this.sheepFieldPoint.x;
      const sy = this.sheepFieldPoint.y;
      const sz = this.sheepFieldPoint.z;

      const railMat = getPTMaterial("timberPlanks", {}, 0x7a5c3d);
      const postMat = getPTMaterial("darkLogs", {}, 0x4f3828);
      const halfW = 9.0;
      const halfD = 7.5;

      // Split-rail fenced sheep paddock with wide open East gate
      const addFenceRun = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const midX = (x1 + x2) * 0.5;
        const midZ = (z1 + z2) * 0.5;
        const rot = Math.atan2(x2 - x1, z2 - z1);
        const baseY = this.getTerrainHeight(midX, midZ);

        for (const h of [0.48, 0.96]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), railMat);
          rail.position.set(midX, baseY + h, midZ);
          rail.rotation.y = rot;
          rail.castShadow = true;
          group.add(rail);
        }
        const steps = Math.max(2, Math.round(len / 3.0));
        for (let i = 0; i <= steps; i += 1) {
          const px = THREE.MathUtils.lerp(x1, x2, i / steps);
          const pz = THREE.MathUtils.lerp(z1, z2, i / steps);
          const py = this.getTerrainHeight(px, pz);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.28, 0.18), postMat);
          post.position.set(px, py + 0.64, pz);
          post.castShadow = true;
          group.add(post);
        }
        this.addObstacle(midX, midZ, 0.35, len, rot, 0.15);
      };

      addFenceRun(sx - halfW, sz - halfD, sx + halfW, sz - halfD); // North
      addFenceRun(sx - halfW, sz + halfD, sx + halfW, sz + halfD); // South
      addFenceRun(sx - halfW, sz - halfD, sx - halfW, sz + halfD); // West
      addFenceRun(sx + halfW, sz - halfD, sx + halfW, sz - 2.4); // East upper
      addFenceRun(sx + halfW, sz + 2.4, sx + halfW, sz + halfD); // East lower

      // 5 Animated Grazing Sheep inside the pen!
      const woolMat = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.94 });
      const faceMat = new THREE.MeshStandardMaterial({ color: 0x2f2b28, roughness: 0.85 });

      const sheepOffsets = [
        [-3.8, -2.5],
        [2.2, -3.2],
        [-1.5, 1.8],
        [3.6, 2.5],
        [-4.5, 3.2],
      ];

      for (let i = 0; i < sheepOffsets.length; i += 1) {
        const [ox, oz] = sheepOffsets[i];
        const sheep = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.54, 10, 8), woolMat);
        body.scale.set(0.85, 0.82, 1.28);
        body.position.y = 0.68;
        const puffA = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 7), woolMat);
        puffA.position.set(0.18, 0.78, -0.15);
        const puffB = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), woolMat);
        puffB.position.set(-0.18, 0.76, 0.12);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.78, 0.65);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.44), faceMat);
        head.position.set(0, 0, 0.14);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), woolMat);
        cap.position.set(0, 0.16, 0.08);
        const earL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), faceMat);
        earL.position.set(-0.2, 0.06, 0.06);
        const earR = earL.clone();
        earR.position.x = 0.2;
        headGroup.add(head, cap, earL, earR);

        for (const [lx, lz] of [
          [-0.2, -0.35],
          [0.2, -0.35],
          [-0.2, 0.35],
          [0.2, 0.35],
        ]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.45, 6), faceMat);
          leg.position.set(lx, 0.22, lz);
          sheep.add(leg);
        }

        sheep.add(body, puffA, puffB, headGroup);
        sheep.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });

        const baseX = sx + ox;
        const baseZ = sz + oz;
        sheep.position.set(baseX, this.getTerrainHeight(baseX, baseZ), baseZ);
        sheep.rotation.y = pseudoRandom(i * 19 + 5) * Math.PI * 2;
        group.add(sheep);

        this.sheepList.push({
          group: sheep,
          headGroup,
          originX: baseX,
          originZ: baseZ,
          phase: i * 1.65,
          wanderRadius: 1.6 + pseudoRandom(i + 40) * 1.1,
          speed: 0.24 + pseudoRandom(i + 70) * 0.14,
        });
      }

      return group;
    }

    createLoggingGrove() {
      const group = new THREE.Group();
      const wx = this.woodPoint.x;
      const wy = this.woodPoint.y;
      const wz = this.woodPoint.z;

      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4b3525);
      const plankMat = getPTMaterial("timberPlanks", {}, 0x82603e);
      const ironMat = getPTMaterial("ironMetal", {}, 0x454a52);

      // Oak chopping block with embedded Viking woodcutting axe
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.9, 10), darkLogMat);
      stump.position.set(wx, wy + 0.45, wz);
      stump.castShadow = true;
      stump.receiveShadow = true;
      group.add(stump);
      this.resourceNodes.woodStump = stump;

      const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 6), plankMat);
      axeHandle.position.set(wx + 0.18, wy + 1.18, wz);
      axeHandle.rotation.z = -0.45;
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.05), ironMat);
      axeBlade.position.set(wx - 0.04, wy + 0.92, wz);
      group.add(axeHandle, axeBlade);

      // Stacked split timber logs
      for (let row = 0; row < 3; row += 1) {
        const count = 4 - row;
        for (let i = 0; i < count; i += 1) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.8, 8), darkLogMat);
          log.rotation.z = Math.PI / 2;
          log.position.set(wx - 3.2, wy + 0.24 + row * 0.38, wz - 1.5 + (i - (count - 1) * 0.5) * 0.48);
          log.castShadow = true;
          log.receiveShadow = true;
          group.add(log);
        }
      }

      this.addObstacle(wx - 3.2, wz - 1.5, 2.9, 2.1, 0, 0.2);
      return group;
    }

    createStoneQuarry() {
      const group = new THREE.Group();
      const qx = this.stonePoint.x;
      const qy = this.stonePoint.y;
      const qz = this.stonePoint.z;

      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 2 }, 0x6c7075);
      const plankMat = getPTMaterial("timberPlanks", {}, 0x7a593a);

      // Cut granite monolith blocks & terraced rock wall
      const quarryBlocks = [
        [-3.2, -3.5, 3.6, 2.8, 2.6, 0.2],
        [1.5, -4.4, 4.2, 3.4, 2.8, -0.18],
        [4.5, -1.6, 3.0, 2.2, 2.5, 0.4],
        [-2.2, 2.4, 1.4, 0.95, 1.1, 0.12],
        [2.6, 2.2, 1.2, 0.85, 1.0, -0.35],
      ];

      this.resourceNodes.stoneBlocks = [];
      for (const [ox, oz, w, h, d, rot] of quarryBlocks) {
        const bx = qx + ox;
        const bz = qz + oz;
        const by = this.getTerrainHeight(bx, bz);
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
        block.position.set(bx, by + h * 0.45, bz);
        block.rotation.y = rot;
        block.castShadow = true;
        block.receiveShadow = true;
        group.add(block);
        this.resourceNodes.stoneBlocks.push(block);
        this.addObstacle(bx, bz, w, d, rot, 0.2);
      }

      // Quarry wooden pallet with cut stones
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.5), plankMat);
      pallet.position.set(qx, qy + 0.11, qz + 1.2);
      pallet.receiveShadow = true;
      group.add(pallet);

      return group;
    }

    createBerryGroves() {
      const group = new THREE.Group();
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x355c2e, roughness: 0.86 });
      const redBerryMat = new THREE.MeshStandardMaterial({ color: 0xc92c34, roughness: 0.4 });
      const blueBerryMat = new THREE.MeshStandardMaterial({ color: 0x3b58b8, roughness: 0.4 });

      this.resourceNodes.berryBushes = [];
      for (let g = 0; g < this.berryPoints.length; g += 1) {
        const pt = this.berryPoints[g];
        const grove = new THREE.Group();
        const isBlue = g === 1;
        const bMat = isBlue ? blueBerryMat : redBerryMat;

        for (let b = 0; b < 5; b += 1) {
          const angle = (b / 5) * Math.PI * 2 + g * 0.7;
          const dist = b === 0 ? 0 : 1.5 + pseudoRandom(g * 17 + b) * 1.1;
          const bx = pt.x + Math.cos(angle) * dist;
          const bz = pt.z + Math.sin(angle) * dist;
          const by = this.getTerrainHeight(bx, bz);

          const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 + pseudoRandom(b + g * 9) * 0.25, 1), bushMat);
          bush.scale.set(1.2, 0.82, 1.15);
          bush.position.set(bx, by + 0.52, bz);
          bush.castShadow = true;
          bush.receiveShadow = true;
          grove.add(bush);

          // Tiny bright berries dotted across the bush
          for (let k = 0; k < 5; k += 1) {
            const ba = k * 1.25 + b;
            const berry = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), bMat);
            berry.position.set(bx + Math.cos(ba) * 0.62, by + 0.55 + (k % 2) * 0.22, bz + Math.sin(ba) * 0.62);
            grove.add(berry);
          }
        }
        group.add(grove);
        this.resourceNodes.berryBushes.push(grove);
      }

      return group;
    }

    // =========================================================================
    // AUTHENTIC VIKING BUILDINGS (LONGHOUSE + 5 VILLAGER HOMES)
    // =========================================================================
    createBuildings() {
      const group = new THREE.Group();

      // 1. Great Longhouse (16 x 9.5m) facing South (+Z) into Village Square
      group.add(
        this.createVikingHouse({
          x: 0,
          z: -4,
          rot: 0,
          width: 16.0,
          depth: 9.5,
          wallHeight: 3.4,
          roofHeight: 3.6,
          name: "longhouse",
          roleHome: "jarl",
          isLonghouse: true,
        })
      );

      // 2. Five authentic Villager Homes across the island
      const homes = [
        { x: 26, z: 46, rot: -0.65, width: 7.4, depth: 6.2, name: "fisher house", roleHome: "fisherman" },
        { x: 32, z: 2, rot: -1.15, width: 7.8, depth: 6.4, name: "smith house", roleHome: "blacksmith" },
        { x: -36, z: -24, rot: 0.72, width: 7.6, depth: 6.2, name: "shepherd house", roleHome: "shepherd" },
        { x: -22, z: -46, rot: 0.35, width: 7.8, depth: 6.4, name: "warrior house", roleHome: "warrior" },
        { x: 26, z: -42, rot: -0.55, width: 7.4, depth: 6.0, name: "ridge house", roleHome: "villager" },
      ];

      for (const spec of homes) {
        group.add(
          this.createVikingHouse({
            ...spec,
            wallHeight: 2.8,
            roofHeight: 2.8,
            isLonghouse: false,
          })
        );
      }

      return group;
    }

    createVikingHouse(spec) {
      const group = new THREE.Group();
      const { x, z, rot, width, depth, wallHeight, roofHeight, name, roleHome, isLonghouse } = spec;
      const baseY = this.getTerrainHeight(x, z);

      const stoneMat = getPTMaterial("stoneWall", { repeatX: Math.round(width / 3), repeatY: 1 }, 0x6f7175);
      const wallMat = isLonghouse
        ? getPTMaterial("darkLogs", { repeatX: Math.round(width / 3), repeatY: 1 }, 0x4b3525)
        : getPTMaterial("timberPlanks", { repeatX: Math.round(width / 3), repeatY: 1 }, 0x765539);
      const trimMat = getPTMaterial("darkLogs", {}, 0x3b281c);
      const roofMat = getPTMaterial("thatchRoof", { repeatX: Math.round(width / 3), repeatY: 2 }, 0x8b6c42);
      const floorMat = getPTMaterial("timberPlanks", { repeatX: 3, repeatY: 2 }, 0x6a4d34);
      const ironMat = getPTMaterial("ironMetal", {}, 0x434952);
      const furMat = new THREE.MeshStandardMaterial({ color: 0x69503b, roughness: 0.95 });

      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffd584,
        emissive: 0xff9a36,
        emissiveIntensity: 0.2,
        roughness: 0.35,
      });
      this.windowMaterials.push(winMat);

      const wallT = 0.42;
      const doorW = isLonghouse ? 2.4 : 1.7;
      const doorH = 2.25;
      const foundationH = 0.65;

      // Stone foundation plinth
      const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, foundationH, depth + 0.5), stoneMat);
      foundation.position.y = foundationH * 0.5 - 0.15;
      foundation.castShadow = true;
      foundation.receiveShadow = true;
      group.add(foundation);

      // Timber interior floor
      const floor = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 0.16, depth - 0.3), floorMat);
      floor.position.y = foundationH - 0.08;
      floor.receiveShadow = true;
      group.add(floor);

      const wallY = foundationH + wallHeight * 0.5;

      // Back, left, and right walls
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, wallT), wallMat);
      backWall.position.set(0, wallY, -depth * 0.5 + wallT * 0.5);
      backWall.castShadow = true;
      backWall.receiveShadow = true;

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallHeight, depth - wallT * 2), wallMat);
      leftWall.position.set(-width * 0.5 + wallT * 0.5, wallY, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;

      const rightWall = leftWall.clone();
      rightWall.position.x = width * 0.5 - wallT * 0.5;

      // Front wall split around doorway (+Z)
      const sideSpan = (width - doorW) * 0.5;
      const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, wallHeight, wallT), wallMat);
      frontLeft.position.set(-(doorW * 0.5 + sideSpan * 0.5), wallY, depth * 0.5 - wallT * 0.5);
      frontLeft.castShadow = true;
      frontLeft.receiveShadow = true;

      const frontRight = frontLeft.clone();
      frontRight.position.x *= -1;

      const lintelH = Math.max(0.45, wallHeight - doorH);
      const frontLintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.3, lintelH, wallT + 0.06), trimMat);
      frontLintel.position.set(0, foundationH + doorH + lintelH * 0.5, depth * 0.5 - wallT * 0.5);
      frontLintel.castShadow = true;

      // Heavy timber carved door frame + recessed plank door
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.12, doorH, 0.14), trimMat);
      doorMesh.position.set(0, foundationH + doorH * 0.5, depth * 0.5 - wallT * 0.55);
      const doorBand = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.25, 0.12, 0.18), ironMat);
      doorBand.position.set(0, foundationH + doorH * 0.36, depth * 0.5 - wallT * 0.54);
      const doorBand2 = doorBand.clone();
      doorBand2.position.y = foundationH + doorH * 0.72;

      group.add(backWall, leftWall, rightWall, frontLeft, frontRight, frontLintel, doorMesh, doorBand, doorBand2);

      // Corner vertical stave posts
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, wallHeight + 0.3, 0.38), trimMat);
          post.position.set(sx * (width * 0.5 - 0.12), wallY, sz * (depth * 0.5 - 0.12));
          post.castShadow = true;
          group.add(post);
        }
      }

      // Steep pitched A-frame thatched roof (eaves along +/-Z, gables along +/-X for Longhouse; or standard)
      const roofOverhangX = 1.1;
      const roofOverhangZ = 0.85;
      const halfSpan = depth * 0.5 + roofOverhangZ;
      const slopeLen = Math.hypot(halfSpan, roofHeight);
      const roofAngle = Math.atan2(roofHeight, halfSpan);
      const roofTopY = foundationH + wallHeight + roofHeight;

      const roofFront = new THREE.Mesh(new THREE.BoxGeometry(width + roofOverhangX * 2, 0.34, slopeLen + 0.2), roofMat);
      roofFront.position.set(0, foundationH + wallHeight + roofHeight * 0.5 - 0.1, halfSpan * 0.5);
      roofFront.rotation.x = roofAngle;
      roofFront.castShadow = true;
      roofFront.receiveShadow = true;

      const roofBack = new THREE.Mesh(new THREE.BoxGeometry(width + roofOverhangX * 2, 0.34, slopeLen + 0.2), roofMat);
      roofBack.position.set(0, foundationH + wallHeight + roofHeight * 0.5 - 0.1, -halfSpan * 0.5);
      roofBack.rotation.x = -roofAngle;
      roofBack.castShadow = true;
      roofBack.receiveShadow = true;

      // Timber roof ridge beam
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(width + roofOverhangX * 2 + 0.6, 0.32, 0.32), trimMat);
      ridge.position.set(0, roofTopY + 0.04, 0);
      ridge.castShadow = true;
      group.add(roofFront, roofBack, ridge);

      // Triangular gable infill panels on left & right ends
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-depth * 0.5, 0);
      gableShape.lineTo(depth * 0.5, 0);
      gableShape.lineTo(0, roofHeight);
      gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: wallT * 0.8, bevelEnabled: false });
      gableGeo.rotateY(Math.PI / 2);
      const gableL = new THREE.Mesh(gableGeo, wallMat);
      gableL.position.set(-width * 0.5 + 0.06, foundationH + wallHeight, 0);
      gableL.castShadow = true;
      const gableR = new THREE.Mesh(gableGeo, wallMat);
      gableR.position.set(width * 0.5 - wallT * 0.8 - 0.06, foundationH + wallHeight, 0);
      gableR.castShadow = true;
      group.add(gableL, gableR);

      // Carved Viking Dragon-Head Roof Ridge Finials (especially dramatic on Longhouse!)
      const finialScale = isLonghouse ? 1.35 : 0.82;
      for (const side of [-1, 1]) {
        const finial = new THREE.Group();
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.95 * finialScale, 0.28 * finialScale, 0.24 * finialScale), trimMat);
        neck.position.set(side * 0.35 * finialScale, 0.38 * finialScale, 0);
        neck.rotation.z = side * 0.72;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.24 * finialScale, 0.75 * finialScale, 5), trimMat);
        head.position.set(side * 0.82 * finialScale, 0.82 * finialScale, 0);
        head.rotation.z = -side * 1.1;
        finial.add(neck, head);
        finial.position.set(side * (width * 0.5 + roofOverhangX), roofTopY + 0.06, 0);
        group.add(finial);
      }

      // Stone chimney rising through roof
      const chimX = isLonghouse ? 0 : -width * 0.22;
      const chimZ = -depth * 0.16;
      const chimH = roofHeight + 1.4;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, chimH, 1.1), stoneMat);
      chimney.position.set(chimX, foundationH + wallHeight + chimH * 0.42, chimZ);
      chimney.castShadow = true;
      group.add(chimney);

      const chimWorld = this.localRectPoint({ x, z, rotation: rot }, chimX, chimZ);
      this.chimneyPoints.push(new THREE.Vector3(chimWorld.x, baseY + foundationH + wallHeight + chimH * 0.92, chimWorld.z));

      // Warm Glowing Shuttered Exterior Windows (pushed into this.windowMaterials!)
      const winPositions = isLonghouse
        ? [
            [-5.2, depth * 0.5 + 0.02, 0],
            [-2.8, depth * 0.5 + 0.02, 0],
            [2.8, depth * 0.5 + 0.02, 0],
            [5.2, depth * 0.5 + 0.02, 0],
            [-4.6, -depth * 0.5 - 0.02, 0],
            [4.6, -depth * 0.5 - 0.02, 0],
          ]
        : [
            [-width * 0.3, depth * 0.5 + 0.02, 0],
            [width * 0.3, depth * 0.5 + 0.02, 0],
            [0, -depth * 0.5 - 0.02, 0],
          ];

      for (const [wx, wz] of winPositions) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.1), winMat);
        pane.position.set(wx, foundationH + wallHeight * 0.56, wz);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.98, 0.06), trimMat);
        frame.position.set(wx, foundationH + wallHeight * 0.56, wz + (wz > 0 ? -0.02 : 0.02));
        group.add(pane, frame);
      }

      // Exterior painted shields along Longhouse facade
      if (isLonghouse) {
        const shieldColors = [0xb03028, 0x2a5482, 0xc7982a, 0x2c6b43];
        for (let i = 0; i < 4; i += 1) {
          const sx = i < 2 ? -6.3 + i * 1.4 : 4.9 + (i - 2) * 1.4;
          const shield = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.46, 0.08, 14),
            new THREE.MeshStandardMaterial({ color: shieldColors[i], roughness: 0.72 })
          );
          shield.rotation.x = Math.PI / 2;
          shield.position.set(sx, foundationH + 1.45, depth * 0.5 + 0.09);
          const boss = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), ironMat);
          boss.position.set(sx, foundationH + 1.45, depth * 0.5 + 0.14);
          group.add(shield, boss);
        }
      }

      // Cozy Interior: Hearth, Feast Table, Fur Rugs, Bed!
      const hearthStone = new THREE.Mesh(new THREE.BoxGeometry(isLonghouse ? 3.2 : 1.7, 0.24, 1.4), stoneMat);
      hearthStone.position.set(0, foundationH + 0.12, -depth * 0.12);
      group.add(hearthStone);

      const hearthWorld = this.localRectPoint({ x, z, rotation: rot }, 0, -depth * 0.12);
      const interiorFire = new THREE.Vector3(hearthWorld.x, baseY + foundationH + 0.22, hearthWorld.z);
      interiorFire.scale = isLonghouse ? 0.95 : 0.65;
      interiorFire.intensity = isLonghouse ? 1.1 : 0.8;
      this.firePoints.push(interiorFire);
      this.warmZones.push({ x: hearthWorld.x, z: hearthWorld.z, radius: isLonghouse ? 7.5 : 4.2 });

      // Interior table & fur bed
      const table = new THREE.Mesh(new THREE.BoxGeometry(isLonghouse ? 4.4 : 1.8, 0.82, 1.15), floorMat);
      table.position.set(isLonghouse ? -4.2 : -width * 0.24, foundationH + 0.41, -depth * 0.1);
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 1.25), trimMat);
      bedFrame.position.set(width * 0.3, foundationH + 0.22, -depth * 0.26);
      const furBlanket = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.12), furMat);
      furBlanket.position.set(width * 0.3, foundationH + 0.5, -depth * 0.26);
      group.add(table, bedFrame, furBlanket);

      // Position and rotate entire house
      group.position.set(x, baseY, z);
      group.rotation.y = rot;

      // Register WalkSurface, Shelter, Portals & Exact Local Obstacles!
      const floorTopY = baseY + foundationH;
      this.addWalkSurface(x, z, width - 0.6, depth - 0.6, rot, floorTopY, 0.2);
      this.addShelter(x, z, width - 0.4, depth - 0.4, rot);

      const outsidePt = this.localRectPoint({ x, z, rotation: rot }, 0, depth * 0.5 + 2.8);
      const insidePt = this.localRectPoint({ x, z, rotation: rot }, 0, depth * 0.5 - 2.1);

      this.housePortals.push({
        name,
        roleHome,
        outside: new THREE.Vector3(outsidePt.x, this.getTerrainHeight(outsidePt.x, outsidePt.z), outsidePt.z),
        inside: new THREE.Vector3(insidePt.x, floorTopY, insidePt.z),
      });

      // Exact wall obstacles (matching fixed localRectPoint!)
      this.addObstacleLocal(x, z, 0, -depth * 0.5 + wallT * 0.5, width, wallT, rot, 0.14);
      this.addObstacleLocal(x, z, -width * 0.5 + wallT * 0.5, 0, wallT, depth, rot, 0.14);
      this.addObstacleLocal(x, z, width * 0.5 - wallT * 0.5, 0, wallT, depth, rot, 0.14);
      this.addObstacleLocal(x, z, -(doorW * 0.5 + sideSpan * 0.5), depth * 0.5 - wallT * 0.5, sideSpan, wallT, rot, 0.14);
      this.addObstacleLocal(x, z, doorW * 0.5 + sideSpan * 0.5, depth * 0.5 - wallT * 0.5, sideSpan, wallT, rot, 0.14);
      // Close doorway collider so players use the clean Enter/Exit portal
      this.addObstacleLocal(x, z, 0, depth * 0.5 - wallT * 0.5, doorW, 0.42, rot, 0.05);

      return group;
    }

    // =========================================================================
    // VISUAL SETTLEMENT UPGRADE TIERS (Harbor, Forge, Watchtower, Longhouse)
    // =========================================================================
    createUpgradeStructures() {
      const root = new THREE.Group();
      const plankMat = getPTMaterial("timberPlanks", {}, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4b3525);
      const thatchMat = getPTMaterial("thatchRoof", {}, 0x8b6c42);
      const stoneMat = getPTMaterial("stoneWall", {}, 0x6f7276);
      const sailMat = getPTMaterial("sailCloth", {}, 0xc94238);
      const ironMat = getPTMaterial("ironMetal", {}, 0x444952);
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8ba46, metalness: 0.78, roughness: 0.28 });
      const bannerRedMat = new THREE.MeshStandardMaterial({ color: 0xa62622, roughness: 0.78, side: THREE.DoubleSide });
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xffe29a,
        emissive: 0xffa038,
        emissiveIntensity: 1.5,
        roughness: 0.3,
      });
      this.windowMaterials.push(lanternMat);

      // --- HARBOR UPGRADES ---
      const harborT1 = new THREE.Group();
      // Smokehouse beside quay
      const smX = 37;
      const smZ = 58;
      const smY = this.getTerrainHeight(smX, smZ);
      const smokehouse = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 3.4), darkLogMat);
      smokehouse.position.set(smX, smY + 1.25, smZ);
      smokehouse.rotation.y = -0.7;
      smokehouse.castShadow = true;
      const smokeRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.8, 4), thatchMat);
      smokeRoof.position.set(smX, smY + 3.4, smZ);
      smokeRoof.rotation.y = -0.7 + Math.PI * 0.25;
      smokeRoof.castShadow = true;
      harborT1.add(smokehouse, smokeRoof);
      // 3 Harbor Lantern Posts along the pier
      for (const [lx, lz] of [
        [48, 66],
        [56, 74],
        [64, 82],
      ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), darkLogMat);
        post.position.set(lx - 2.1, 1.75 + 1.55, lz + 2.1);
        post.castShadow = true;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32), lanternMat);
        lamp.position.set(lx - 2.1, 1.75 + 3.15, lz + 2.1);
        harborT1.add(post, lamp);
      }
      // Fish drying rack
      const rackPostL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), plankMat);
      rackPostL.position.set(40, smY + 1.1, 63);
      const rackPostR = rackPostL.clone();
      rackPostR.position.set(42.5, smY + 1.1, 65.5);
      const rackBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.14), plankMat);
      rackBar.position.set(41.25, smY + 2.05, 64.25);
      rackBar.rotation.y = -Math.PI * 0.25;
      harborT1.add(rackPostL, rackPostR, rackBar);

      const harborT2 = new THREE.Group();
      // Timber Harbor Crane on pier
      const craneMast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.2, 8), darkLogMat);
      craneMast.position.set(57.5, 1.75 + 3.1, 72.5);
      craneMast.castShadow = true;
      const craneArm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.26, 0.26), darkLogMat);
      craneArm.position.set(59.6, 1.75 + 5.7, 74.2);
      craneArm.rotation.y = -Math.PI * 0.25;
      craneArm.rotation.z = 0.22;
      const craneRope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), plankMat);
      craneRope.position.set(61.5, 1.75 + 4.4, 75.8);
      harborT2.add(craneMast, craneArm, craneRope);
      // Painted Viking Flags on pier tip
      for (const [fx, fz] of [
        [62, 86],
        [68, 80],
      ]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.4, 6), darkLogMat);
        pole.position.set(fx, 1.75 + 2.7, fz);
        const flag = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.06), sailMat);
        flag.position.set(fx + 0.9, 1.75 + 4.8, fz);
        harborT2.add(pole, flag);
      }
      // Stone breakwater rocks shielding harbor
      for (let i = 0; i < 6; i += 1) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3 + (i % 2) * 0.6, 0), stoneMat);
        rock.position.set(56 + i * 3.8, 0.7, 90 + i * 1.4);
        rock.scale.set(1.4, 0.85, 1.2);
        rock.castShadow = true;
        harborT2.add(rock);
      }
      this.upgradeGroups.harbor = [harborT1, harborT2];
      root.add(harborT1, harborT2);

      // --- FORGE UPGRADES ---
      const forgeT1 = new THREE.Group();
      const fx = this.forgePoint.x;
      const fy = this.forgePoint.y;
      const fz = this.forgePoint.z;
      const tallChim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.6, 1.5), stoneMat);
      tallChim.position.set(fx - 1.9, fy + 5.2, fz - 0.6);
      tallChim.castShadow = true;
      const coalBunker = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 1.5), darkLogMat);
      coalBunker.position.set(fx - 3.6, fy + 0.45, fz + 1.4);
      const bellowsA = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 6), plankMat);
      bellowsA.rotation.z = Math.PI * 0.45;
      bellowsA.position.set(fx - 2.6, fy + 1.4, fz + 0.7);
      forgeT1.add(tallChim, coalBunker, bellowsA);

      const forgeT2 = new THREE.Group();
      // Master Armory Rack + Hanging Iron Brazier + Rune Anvil Arch
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 0.45), darkLogMat);
      rack.position.set(fx + 3.8, fy + 1.1, fz - 0.4);
      for (let s = -1; s <= 1; s += 1) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.05), ironMat);
        blade.position.set(fx + 3.8 + s * 0.65, fy + 1.25, fz - 0.12);
        const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.09), goldMat);
        hilt.position.set(fx + 3.8 + s * 0.65, fy + 0.68, fz - 0.12);
        forgeT2.add(blade, hilt);
      }
      const hangBrazier = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.34, 8), ironMat);
      hangBrazier.position.set(fx + 1.2, fy + 2.75, fz + 0.3);
      const glowBall = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), lanternMat);
      glowBall.position.set(fx + 1.2, fy + 2.95, fz + 0.3);
      forgeT2.add(rack, hangBrazier, glowBall);
      this.upgradeGroups.forge = [forgeT1, forgeT2];
      root.add(forgeT1, forgeT2);

      // --- WATCHTOWER UPGRADES ---
      const watchT1 = new THREE.Group();
      const wx = 15;
      const wz = -62;
      const wy = this.getTerrainHeight(wx, wz);
      for (const ox of [-1.8, 1.8]) {
        for (const oz of [-1.8, 1.8]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 9.2, 7), darkLogMat);
          leg.position.set(wx + ox, wy + 4.6, wz + oz);
          leg.castShadow = true;
          watchT1.add(leg);
        }
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.8), plankMat);
      deck.position.set(wx, wy + 7.2, wz);
      deck.castShadow = true;
      const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 2.6, 4), thatchMat);
      towerRoof.position.set(wx, wy + 10.6, wz);
      towerRoof.rotation.y = Math.PI * 0.25;
      towerRoof.castShadow = true;
      const beaconBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.45, 0.45, 8), ironMat);
      beaconBowl.position.set(wx, wy + 7.65, wz);
      const beaconGlow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), lanternMat);
      beaconGlow.position.set(wx, wy + 8.1, wz);
      watchT1.add(deck, towerRoof, beaconBowl, beaconGlow);

      const watchT2 = new THREE.Group();
      // Fortified Palisade flank walls + Red/Gold War Banners + Shield Wall
      for (let i = 0; i < 9; i += 1) {
        const px = wx - 5.5 + i * 1.4;
        const pz = wz + 5.2;
        const py = this.getTerrainHeight(px, pz);
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.2, 7), darkLogMat);
        stake.position.set(px, py + 1.6, pz);
        stake.castShadow = true;
        watchT2.add(stake);
        if (i % 2 === 0) {
          const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12), bannerRedMat);
          shield.rotation.x = Math.PI / 2;
          shield.position.set(px, py + 1.85, pz + 0.3);
          watchT2.add(shield);
        }
      }
      for (const ox of [-2.4, 2.4]) {
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.06), bannerRedMat);
        banner.position.set(wx + ox, wy + 5.8, wz + 2.45);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 0.1), goldMat);
        trim.position.set(wx + ox, wy + 7.0, wz + 2.45);
        watchT2.add(banner, trim);
      }
      this.upgradeGroups.watchtower = [watchT1, watchT2];
      root.add(watchT1, watchT2);

      // --- LONGHOUSE UPGRADES ---
      const lhT1 = new THREE.Group();
      const ly = this.getTerrainHeight(0, -4);
      // Carved Rune Pillars + Twin Entrance Braziers + Feast Banners
      for (const sx of [-3.2, 3.2]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.2, 0.75), stoneMat);
        pillar.position.set(sx, ly + 2.1, 3.6);
        pillar.castShadow = true;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), goldMat);
        cap.position.set(sx, ly + 4.35, 3.6);
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.06), bannerRedMat);
        banner.position.set(sx * 1.45, ly + 2.8, 1.0);
        lhT1.add(pillar, cap, banner);
      }

      const lhT2 = new THREE.Group();
      // Golden Dragon Ridge Crest + Grand Banner Poles
      const crest = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.42, 0.42), goldMat);
      crest.position.set(0, ly + 7.82, -4);
      lhT2.add(crest);
      for (const sx of [-7.8, 7.8]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.6, 8), darkLogMat);
        pole.position.set(sx, ly + 3.8, 2.8);
        pole.castShadow = true;
        const flag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.06), sailMat);
        flag.position.set(sx, ly + 6.1, 2.85);
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), goldMat);
        finial.position.set(sx, ly + 7.75, 2.8);
        lhT2.add(pole, flag, finial);
      }
      this.upgradeGroups.longhouse = [lhT1, lhT2];
      root.add(lhT1, lhT2);

      return root;
    }

    applyUpgradeVisuals(tiers = {}) {
      this.currentUpgradeTiers = {
        harbor: tiers.harbor ?? this.currentUpgradeTiers.harbor ?? 0,
        forge: tiers.forge ?? this.currentUpgradeTiers.forge ?? 0,
        watchtower: tiers.watchtower ?? this.currentUpgradeTiers.watchtower ?? 0,
        longhouse: tiers.longhouse ?? this.currentUpgradeTiers.longhouse ?? 0,
      };

      for (const key of ["harbor", "forge", "watchtower", "longhouse"]) {
        const level = this.currentUpgradeTiers[key] || 0;
        const groups = this.upgradeGroups[key] || [];
        for (let i = 0; i < groups.length; i += 1) {
          groups[i].visible = level >= i + 1;
        }
      }
    }

    // =========================================================================
    // RAIDER LONGSHIPS & SEA SKIRMISH OUTPOSTS (WARRIOR SEA RAIDS)
    // =========================================================================
    createRaiderSailTexture() {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, 256, 256);

      const stripes = 7;
      const stripeW = 256 / stripes;
      for (let s = 0; s < stripes; s += 1) {
        const x0 = Math.floor(s * stripeW);
        const w = Math.ceil(stripeW) + 1;
        ctx.fillStyle = s % 2 === 0 ? "#1b181b" : "#8b1c1c";
        ctx.fillRect(x0, 0, w, 256);

        // Subtle woven canvas shading along stripe edges
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.fillRect(x0, 0, 4, 256);
      }

      // Grime & soot weathering near bottom and edges
      const grime = ctx.createLinearGradient(0, 0, 0, 256);
      grime.addColorStop(0, "rgba(18, 12, 12, 0.25)");
      grime.addColorStop(0.65, "rgba(0, 0, 0, 0.08)");
      grime.addColorStop(1, "rgba(15, 10, 10, 0.55)");
      ctx.fillStyle = grime;
      ctx.fillRect(0, 0, 256, 256);

      // Bold painted raven/fang war chevron across center
      ctx.strokeStyle = "rgba(218, 185, 130, 0.72)";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(42, 152);
      ctx.lineTo(128, 72);
      ctx.lineTo(214, 152);
      ctx.stroke();

      // Tattered jagged bottom edge (cut out alpha)
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.moveTo(0, 256);
      for (let x = 0; x <= 256; x += 16) {
        const tear = 14 + Math.floor(pseudoRandom(x * 0.37 + 9) * 34);
        ctx.lineTo(x, 256 - tear);
      }
      ctx.lineTo(256, 256);
      ctx.closePath();
      ctx.fill();

      // A few small battle holes in the sail cloth
      for (let h = 0; h < 5; h += 1) {
        const hx = 36 + pseudoRandom(h * 19 + 3) * 184;
        const hy = 52 + pseudoRandom(h * 29 + 7) * 145;
        ctx.beginPath();
        ctx.arc(hx, hy, 5 + pseudoRandom(h + 11) * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    createRaiderShips() {
      const root = new THREE.Group();
      const charredMat = getPTMaterial("darkLogs", { color: 0x3a261c, repeatX: 2, repeatY: 1, roughness: 0.92 }, 0x2b1d16);
      const deckMat = getPTMaterial("timberPlanks", { color: 0x4f392a, repeatX: 2, repeatY: 1 }, 0x453123);
      const ironMat = getPTMaterial("ironMetal", { color: 0x3b4048 }, 0x353a42);
      const rockMat = getPTMaterial("stoneWall", { color: 0x555a60, roughness: 0.95 }, 0x52565c);
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.65 });
      const shieldRedMat = new THREE.MeshStandardMaterial({ color: 0x8a1e1e, roughness: 0.72 });
      const shieldBlackMat = new THREE.MeshStandardMaterial({ color: 0x222328, roughness: 0.78 });
      const bannerCrimsonMat = new THREE.MeshStandardMaterial({
        color: 0x941b1b,
        roughness: 0.8,
        side: THREE.DoubleSide,
      });
      const emberMat = new THREE.MeshStandardMaterial({
        color: 0x4a160a,
        emissive: 0xff4410,
        emissiveIntensity: 1.8,
        roughness: 0.85,
      });

      const sailTex = this.createRaiderSailTexture();
      const raiderSailMat = new THREE.MeshStandardMaterial({
        map: sailTex,
        transparent: true,
        alphaTest: 0.35,
        roughness: 0.86,
        side: THREE.DoubleSide,
      });

      for (let i = 0; i < this.seaRaidSpots.length; i += 1) {
        const spot = this.seaRaidSpots[i];
        const outpostGroup = new THREE.Group();
        outpostGroup.position.set(spot.x, this.waterLevel, spot.z);

        // Angle longship dramatically facing roughly toward the island shore
        const yawToIsland = Math.atan2(-spot.x, -spot.z) + (i === 0 ? 0.35 : -0.35);

        const shipGroup = new THREE.Group();
        shipGroup.rotation.y = yawToIsland;

        // Charred oak longship hull (lower keel, wide mid-hull, tapered bow & stern)
        const hullBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 11.4), charredMat);
        hullBody.position.set(0, 0.35, 0);
        hullBody.castShadow = true;
        hullBody.receiveShadow = true;
        shipGroup.add(hullBody);

        const bowTaper = new THREE.Mesh(new THREE.ConeGeometry(2.35, 4.4, 4), charredMat);
        bowTaper.rotation.x = Math.PI * 0.5;
        bowTaper.rotation.z = Math.PI * 0.25;
        bowTaper.scale.set(1.0, 1.0, 0.56);
        bowTaper.position.set(0, 0.45, 7.6);
        bowTaper.castShadow = true;
        shipGroup.add(bowTaper);

        const sternTaper = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.8, 4), charredMat);
        sternTaper.rotation.x = -Math.PI * 0.5;
        sternTaper.rotation.z = Math.PI * 0.25;
        sternTaper.scale.set(1.0, 1.0, 0.55);
        sternTaper.position.set(0, 0.45, -7.2);
        sternTaper.castShadow = true;
        shipGroup.add(sternTaper);

        // Timber plank deck & raised gunwale rails
        const deck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 11.0), deckMat);
        deck.position.set(0, 1.05, 0);
        deck.receiveShadow = true;
        shipGroup.add(deck);

        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 11.6), charredMat);
          rail.position.set(side * 1.62, 1.24, 0);
          rail.castShadow = true;
          shipGroup.add(rail);

          // Row of 5 black & crimson iron-rimmed war shields + oars per side
          for (let s = 0; s < 5; s += 1) {
            const sz = -4.0 + s * 2.0;
            const sh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.52, 0.52, 0.1, 12),
              (s + i) % 2 === 0 ? shieldRedMat : shieldBlackMat
            );
            sh.rotation.z = Math.PI * 0.5;
            sh.position.set(side * 1.78, 1.18, sz);
            sh.castShadow = true;
            const boss = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), ironMat);
            boss.position.set(side * 1.85, 1.18, sz);
            shipGroup.add(sh, boss);

            // Protruding raid oar
            const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.4, 6), deckMat);
            oar.position.set(side * 3.05, 0.55, sz + 0.35);
            oar.rotation.z = side * 1.24;
            oar.rotation.y = side * 0.15;
            shipGroup.add(oar);
          }
        }

        // Horned Raider Dragon Prow (rising fiercely at bow +Z)
        const prowPost = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.8, 0.56), charredMat);
        prowPost.position.set(0, 2.35, 9.2);
        prowPost.rotation.x = 0.26;
        prowPost.castShadow = true;
        const prowHead = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 1.35), charredMat);
        prowHead.position.set(0, 4.2, 9.8);
        prowHead.rotation.x = -0.14;
        prowHead.castShadow = true;
        const prowSnout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.0, 5), charredMat);
        prowSnout.rotation.x = Math.PI * 0.5;
        prowSnout.position.set(0, 4.15, 10.75);
        shipGroup.add(prowPost, prowHead, prowSnout);

        for (const side of [-1, 1]) {
          const hornBase = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.15, 6), hornMat);
          hornBase.position.set(side * 0.58, 4.72, 9.55);
          hornBase.rotation.z = -side * 0.65;
          hornBase.rotation.x = -0.25;
          hornBase.castShadow = true;
          shipGroup.add(hornBase);
        }

        // Curved sternpost tail
        const sternPost = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.1, 0.44), charredMat);
        sternPost.position.set(0, 2.0, -8.5);
        sternPost.rotation.x = -0.28;
        sternPost.castShadow = true;
        shipGroup.add(sternPost);

        // Tall mast, yardarm & billowing tattered black/crimson striped sail
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 10.6, 8), charredMat);
        mast.position.set(0, 6.2, 0.2);
        mast.castShadow = true;
        const yardarm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 7.6, 7), charredMat);
        yardarm.rotation.z = Math.PI * 0.5;
        yardarm.position.set(0, 9.5, 0.45);
        yardarm.castShadow = true;
        shipGroup.add(mast, yardarm);

        // Curved billowing sail geometry
        const sailGeo = new THREE.PlaneGeometry(6.8, 6.2, 10, 6);
        const sPos = sailGeo.attributes.position;
        for (let v = 0; v < sPos.count; v += 1) {
          const sx = sPos.getX(v);
          const sy = sPos.getY(v);
          const curve = Math.cos((sx / 3.4) * Math.PI * 0.48) * Math.cos((sy / 3.1) * Math.PI * 0.45) * 1.15;
          sPos.setZ(v, curve);
        }
        sailGeo.computeVertexNormals();
        const sailMesh = new THREE.Mesh(sailGeo, raiderSailMat);
        sailMesh.position.set(0, 6.45, 0.52);
        sailMesh.castShadow = true;
        shipGroup.add(sailMesh);

        // Masthead crimson war pennant
        const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 2.4), bannerCrimsonMat);
        pennant.position.set(0, 11.2, -1.0);
        shipGroup.add(pennant);

        // Burning Iron War Brazier on forward deck
        const brazierLocal = new THREE.Vector3(0, 1.98, 4.4);
        const brazierStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.72, 8), ironMat);
        brazierStand.position.set(brazierLocal.x, 1.4, brazierLocal.z);
        const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.36, 0.45, 8), ironMat);
        brazierBowl.position.set(brazierLocal.x, 1.85, brazierLocal.z);
        const brazierCoals = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), emberMat);
        brazierCoals.scale.set(1.1, 0.45, 1.1);
        brazierCoals.position.set(brazierLocal.x, 2.02, brazierLocal.z);
        shipGroup.add(brazierStand, brazierBowl, brazierCoals);

        outpostGroup.add(shipGroup);

        // Nearby Rocky Skerry Outpost (stationary beside the moored raider longship)
        const skerrySide = i === 0 ? -1 : 1;
        const skerryOffX = Math.cos(yawToIsland) * skerrySide * 12.5;
        const skerryOffZ = -Math.sin(yawToIsland) * skerrySide * 12.5;
        const skerryGroup = new THREE.Group();
        skerryGroup.position.set(skerryOffX, 0, skerryOffZ);

        const rockSpecs = [
          [0, 1.2, 0, 5.2, 3.6, 4.5, 0.2],
          [-2.8, 0.6, 1.8, 3.0, 2.2, 2.8, 0.9],
          [2.4, 2.1, -1.2, 2.4, 4.8, 2.2, 1.4],
          [1.2, 0.3, 2.6, 2.2, 1.4, 2.0, 2.1],
        ];
        for (const [rx, ry, rz, sx, sy, sz, rotY] of rockSpecs) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), rockMat);
          rock.position.set(rx, ry, rz);
          rock.scale.set(sx, sy, sz);
          rock.rotation.y = rotY;
          rock.castShadow = true;
          rock.receiveShadow = true;
          skerryGroup.add(rock);
        }

        // Crooked raider warning pike & tattered crimson banner planted on the skerry
        const skerryPike = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6), charredMat);
        skerryPike.position.set(0.4, 4.4, 0.2);
        skerryPike.rotation.z = 0.12;
        const skerryBanner = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.06), bannerCrimsonMat);
        skerryBanner.position.set(1.45, 6.1, 0.2);
        skerryGroup.add(skerryPike, skerryBanner);

        outpostGroup.add(skerryGroup);
        root.add(outpostGroup);

        // World-space brazier offset for WorldEffects sea raid beacons
        const brazierWorldOffset = brazierLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yawToIsland);
        this.raiderShips.push({
          group: outpostGroup,
          shipGroup,
          basePos: spot.clone(),
          baseYaw: yawToIsland,
          phase: i * 2.4 + 0.7,
          brazierOffset: brazierWorldOffset,
        });
      }

      return root;
    }

    // =========================================================================
    // PROFESSION-EXCLUSIVE LANDMARKS (DEEP ORE VEIN & HIGHLAND FLOCK CAIRN)
    // =========================================================================
    createProfessionLandmarks() {
      const root = new THREE.Group();
      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 1 }, 0x676b70);
      const darkStoneMat = getPTMaterial("stoneWall", { color: 0x454a52, roughness: 0.94 }, 0x444850);
      const darkLogMat = getPTMaterial("darkLogs", {}, 0x4a3525);
      const plankMat = getPTMaterial("timberPlanks", {}, 0x7b5b3c);
      const ironMat = getPTMaterial("ironMetal", { metalness: 0.72, roughness: 0.35 }, 0x4d5560);

      // 1. Deep Iron-Rich Nordic Ore Vein at deepOrePoint (64, 0, -44) for Blacksmiths
      const oreGroup = new THREE.Group();
      const ox = this.deepOrePoint.x;
      const oy = this.getTerrainHeight(ox, this.deepOrePoint.z);
      const oz = this.deepOrePoint.z;
      oreGroup.position.set(ox, oy, oz);

      const oreGlowMat = new THREE.MeshStandardMaterial({
        color: 0x7fd8ff,
        emissive: 0x2694d8,
        emissiveIntensity: 1.25,
        metalness: 0.62,
        roughness: 0.28,
      });
      this.windowMaterials.push(oreGlowMat);

      // Craggy dark-iron rock outcrop embedded firmly into slope
      const mainOutcrop = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 1), darkStoneMat);
      mainOutcrop.position.set(0, 1.05, -0.4);
      mainOutcrop.scale.set(1.35, 1.1, 1.15);
      mainOutcrop.castShadow = true;
      mainOutcrop.receiveShadow = true;
      oreGroup.add(mainOutcrop);

      const flankOutcrop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), darkStoneMat);
      flankOutcrop.position.set(-2.1, 0.55, 0.8);
      flankOutcrop.scale.set(1.1, 0.85, 1.0);
      flankOutcrop.castShadow = true;
      oreGroup.add(flankOutcrop);

      // Protruding metallic iron nuggets & glowing cyan-steel Nordic ore veins
      const veinOffsets = [
        [-0.7, 1.45, 0.95, 0.46, 0.35],
        [0.65, 1.85, 0.75, 0.54, -0.4],
        [1.25, 1.1, 0.45, 0.42, 0.65],
        [-1.3, 0.95, 0.85, 0.38, -0.25],
        [0.05, 2.35, -0.15, 0.48, 0.18],
        [0.45, 0.85, 1.45, 0.36, -0.6],
      ];
      for (let v = 0; v < veinOffsets.length; v += 1) {
        const [vx, vy, vz, vs, vrot] = veinOffsets[v];
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(vs, 0),
          v % 2 === 0 ? oreGlowMat : ironMat
        );
        shard.position.set(vx, vy, vz);
        shard.rotation.set(vrot, v * 0.9, vrot * 0.5);
        shard.scale.set(0.85, 1.45, 0.85);
        shard.castShadow = true;
        oreGroup.add(shard);
      }

      // Miner's crate, pickaxe & warm lantern post beside the vein
      const oreCrate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.85), plankMat);
      oreCrate.position.set(2.35, 0.34, 1.45);
      oreCrate.rotation.y = -0.35;
      oreCrate.castShadow = true;
      oreCrate.receiveShadow = true;
      const pickHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.15, 6), plankMat);
      pickHandle.position.set(1.65, 0.72, 1.55);
      pickHandle.rotation.z = 0.52;
      const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.12), ironMat);
      pickHead.position.set(1.38, 1.12, 1.55);
      pickHead.rotation.z = -0.32;
      const oreLampPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.18), darkLogMat);
      oreLampPost.position.set(-2.3, 1.35, 2.0);
      oreLampPost.castShadow = true;
      const oreLampMat = new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: 0xffa438,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      });
      this.windowMaterials.push(oreLampMat);
      const oreLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32), oreLampMat);
      oreLamp.position.set(-2.3, 2.75, 2.0);
      oreGroup.add(oreCrate, pickHandle, pickHead, oreLampPost, oreLamp);

      this.resourceNodes.deepOreVein = oreGroup;
      this.addObstacle(ox, oz - 0.4, 4.2, 3.2, 0, 0.25);
      root.add(oreGroup);

      // 2. Scenic Highland Flock Cairn Overlook at highlandPoint (-48, 0, -68) for Shepherds
      const cairnGroup = new THREE.Group();
      const hx = this.highlandPoint.x;
      const hy = this.getTerrainHeight(hx, this.highlandPoint.z);
      const hz = this.highlandPoint.z;
      cairnGroup.position.set(hx, hy, hz);

      // Ring of weathered heather trail stones around the overlook
      for (let s = 0; s < 8; s += 1) {
        const a = (s / 8) * Math.PI * 2;
        const ringStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (s % 2) * 0.12, 0), stoneMat);
        ringStone.position.set(Math.cos(a) * 3.1, 0.18, Math.sin(a) * 3.1);
        ringStone.scale.set(1.2, 0.6, 1.0);
        ringStone.castShadow = true;
        ringStone.receiveShadow = true;
        cairnGroup.add(ringStone);
      }

      // Layered stacked Nordic cairn stones tapering upward
      const tierSpecs = [
        [1.35, 0.55, 0.28],
        [1.08, 0.48, 0.78],
        [0.82, 0.44, 1.22],
        [0.58, 0.38, 1.62],
        [0.38, 0.34, 1.96],
      ];
      for (let t = 0; t < tierSpecs.length; t += 1) {
        const [rad, h, py] = tierSpecs[t];
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.88, rad, h, 7), stoneMat);
        disc.position.set(0, py, 0);
        disc.rotation.y = t * 0.6;
        disc.castShadow = true;
        disc.receiveShadow = true;
        cairnGroup.add(disc);
      }

      // Carved shepherd's crown rune atop cairn
      const cairnRune = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.95, 0.28), stoneMat);
      cairnRune.position.set(0, 2.55, 0);
      cairnRune.castShadow = true;
      const cairnGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 0.31), oreLampMat);
      cairnGlow.position.set(0, 2.58, 0);
      cairnGroup.add(cairnRune, cairnGlow);

      // Shepherd's tall wooden pennant staff & woven wool banner
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 7), darkLogMat);
      staff.position.set(1.7, 2.3, -0.6);
      staff.castShadow = true;
      const woolBannerMat = new THREE.MeshStandardMaterial({
        color: 0x3b7a57,
        roughness: 0.88,
        side: THREE.DoubleSide,
      });
      const woolTrimMat = new THREE.MeshStandardMaterial({ color: 0xe6c87a, roughness: 0.8 });
      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 0.05), woolBannerMat);
      banner.position.set(2.58, 4.0, -0.6);
      const bannerBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.08), woolTrimMat);
      bannerBar.position.set(2.58, 4.45, -0.6);
      cairnGroup.add(staff, banner, bannerBar);

      // Highland stone feeding trough & salt block
      const trough = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 0.9), plankMat);
      trough.position.set(-2.2, 0.28, 1.3);
      trough.rotation.y = 0.4;
      trough.castShadow = true;
      cairnGroup.add(trough);

      this.resourceNodes.highlandCairn = cairnGroup;
      this.addObstacle(hx, hz, 2.4, 2.4, 0, 0.25);
      root.add(cairnGroup);

      return root;
    }

    // =========================================================================
    // 6 NEW 3D JARL EXPANSION HOUSES (HIDDEN INITIALLY; REVEALED VIA applyJarlHouses)
    // =========================================================================
    createJarlHouses() {
      const root = new THREE.Group();

      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 1 }, 0x6f7276);
      const plankMat = getPTMaterial("timberPlanks", { repeatX: 2, repeatY: 1 }, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", { repeatX: 2, repeatY: 1 }, 0x483222);
      const thatchMat = getPTMaterial("thatchRoof", { repeatX: 2, repeatY: 2 }, 0x8b6c42);
      const sailMat = getPTMaterial("sailCloth", { repeatX: 2, repeatY: 1 }, 0xc94238);
      const ironMat = getPTMaterial("ironMetal", {}, 0x41474f);
      const turfMat = new THREE.MeshStandardMaterial({ color: 0x4c6e38, roughness: 0.94 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b843, metalness: 0.72, roughness: 0.3 });
      const clothBlueMat = new THREE.MeshStandardMaterial({ color: 0x295a8f, roughness: 0.82, side: THREE.DoubleSide });
      const clothGoldMat = new THREE.MeshStandardMaterial({ color: 0xd69b2c, roughness: 0.82, side: THREE.DoubleSide });
      const clothRedMat = new THREE.MeshStandardMaterial({ color: 0xa62c28, roughness: 0.8, side: THREE.DoubleSide });

      const makeGlowMat = (color = 0xffd888, emissive = 0xff9b34) => {
        const m = new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity: 0.25,
          roughness: 0.32,
        });
        this.windowMaterials.push(m);
        return m;
      };

      const registerHouse = (id, x, z, grp) => {
        const y = this.getTerrainHeight(x, z);
        grp.position.set(x, y, z);
        grp.visible = false;
        this.jarlHouseGroups[id] = grp;
        this.jarlHousePositions[id] = new THREE.Vector3(x, y, z);
        root.add(grp);
      };

      // Helper for grounded Viking house shell with deep slope-safe stone plinth
      const addBasicTimberShell = (g, w, d, wallH, roofH, wallMat, roofMat, winMat, rotY = 0) => {
        const shell = new THREE.Group();
        shell.rotation.y = rotY;

        // Deep stone foundation skirt extending 1.8m down so zero floating edges on slopes
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 2.4, d + 0.6), stoneMat);
        plinth.position.y = -0.55;
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        shell.add(plinth);

        // Main timber walls
        const walls = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
        walls.position.y = 0.65 + wallH * 0.5;
        walls.castShadow = true;
        walls.receiveShadow = true;
        shell.add(walls);

        // Corner stave posts
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallH + 0.25, 0.36), darkLogMat);
            post.position.set(sx * (w * 0.5 - 0.08), 0.65 + wallH * 0.5, sz * (d * 0.5 - 0.08));
            post.castShadow = true;
            shell.add(post);
          }
        }

        // Recessed plank door + iron bands on +Z facade
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.15, 0.16), darkLogMat);
        door.position.set(0, 0.65 + 1.075, d * 0.5 + 0.04);
        const bandA = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.2), ironMat);
        bandA.position.set(0, 0.65 + 0.72, d * 0.5 + 0.05);
        const bandB = bandA.clone();
        bandB.position.y = 0.65 + 1.52;
        shell.add(door, bandA, bandB);

        // Glowing night windows on front, back & sides
        const winY = 0.65 + wallH * 0.56;
        for (const wx of [-w * 0.3, w * 0.3]) {
          const paneF = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.12), winMat);
          paneF.position.set(wx, winY, d * 0.5 + 0.04);
          const frameF = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.94, 0.08), darkLogMat);
          frameF.position.set(wx, winY, d * 0.5 + 0.02);
          shell.add(paneF, frameF);
        }
        const paneB = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.8, 0.12), winMat);
        paneB.position.set(0, winY, -d * 0.5 - 0.04);
        shell.add(paneB);

        // Steep pitched roof panels + ridge beam + gables
        const halfSpan = d * 0.5 + 0.85;
        const slopeLen = Math.hypot(halfSpan, roofH);
        const roofAngle = Math.atan2(roofH, halfSpan);
        const topY = 0.65 + wallH + roofH;

        const roofF = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.34, slopeLen + 0.2), roofMat);
        roofF.position.set(0, 0.65 + wallH + roofH * 0.5 - 0.1, halfSpan * 0.5);
        roofF.rotation.x = roofAngle;
        roofF.castShadow = true;
        roofF.receiveShadow = true;

        const roofB = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.34, slopeLen + 0.2), roofMat);
        roofB.position.set(0, 0.65 + wallH + roofH * 0.5 - 0.1, -halfSpan * 0.5);
        roofB.rotation.x = -roofAngle;
        roofB.castShadow = true;
        roofB.receiveShadow = true;

        const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 2.3, 0.3, 0.3), darkLogMat);
        ridge.position.set(0, topY + 0.04, 0);
        ridge.castShadow = true;

        const gableShape = new THREE.Shape();
        gableShape.moveTo(-d * 0.5, 0);
        gableShape.lineTo(d * 0.5, 0);
        gableShape.lineTo(0, roofH);
        gableShape.closePath();
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.32, bevelEnabled: false });
        gableGeo.rotateY(Math.PI * 0.5);
        const gableL = new THREE.Mesh(gableGeo, wallMat);
        gableL.position.set(-w * 0.5 + 0.02, 0.65 + wallH, 0);
        const gableR = new THREE.Mesh(gableGeo, wallMat);
        gableR.position.set(w * 0.5 - 0.34, 0.65 + wallH, 0);

        shell.add(roofF, roofB, ridge, gableL, gableR);
        g.add(shell);
        return { shell, topY };
      };

      // 1. eaststeadCottage (42, 0, 18) — Turf-roofed Viking cottage with chimney & firewood shed
      {
        const g = new THREE.Group();
        const winMat = makeGlowMat();
        const { shell } = addBasicTimberShell(g, 7.2, 5.4, 2.6, 2.5, plankMat, turfMat, winMat, -0.75);

        // Timber roof turf-retaining bargeboards & heather tufts
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.05, 4.3, 1.05), stoneMat);
        chimney.position.set(-1.6, 4.15, -0.9);
        chimney.castShadow = true;
        shell.add(chimney);

        // Attached lean-to firewood shed on left gable with stacked logs
        const shedBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 0.2), darkLogMat);
        shedBack.position.set(-4.8, 1.5, -1.3);
        const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 2.9), plankMat);
        shedRoof.position.set(-4.8, 2.65, 0);
        shedRoof.rotation.z = 0.28;
        shedRoof.castShadow = true;
        shell.add(shedBack, shedRoof);
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 4; c += 1) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 1.75, 7), darkLogMat);
            log.rotation.x = Math.PI * 0.5;
            log.position.set(-5.4 + c * 0.34, 0.45 + r * 0.28, -0.1);
            log.castShadow = true;
            shell.add(log);
          }
        }
        // Painted cottage shield by doorway
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), clothBlueMat);
        sh.rotation.x = Math.PI * 0.5;
        sh.position.set(1.5, 2.0, 2.78);
        shell.add(sh);

        registerHouse("eaststeadCottage", 42, 18, g);
      }

      // 2. meadHallAnnex (-28, 0, -14) — Timber Mead Hall with exterior feast tables, ale barrels & lanterns
      {
        const g = new THREE.Group();
        const winMat = makeGlowMat(0xffdc8c, 0xff9d36);
        const { shell, topY } = addBasicTimberShell(g, 8.8, 6.0, 3.0, 3.1, darkLogMat, thatchMat, winMat, 0.62);

        // Carved dragon finials along roof ridge
        for (const side of [-1, 1]) {
          const fin = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 5), goldMat);
          fin.position.set(side * 5.4, topY + 0.45, 0);
          fin.rotation.z = -side * 0.55;
          shell.add(fin);
        }

        // Exterior feast tables, benches, ale barrels & warm porch lanterns
        for (const tx of [-2.5, 2.5]) {
          const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.05), plankMat);
          tbl.position.set(tx, 0.92, 4.65);
          tbl.castShadow = true;
          const legA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.85), darkLogMat);
          legA.position.set(tx - 0.95, 0.45, 4.65);
          const legB = legA.clone();
          legB.position.x = tx + 0.95;
          const bench = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.42), plankMat);
          bench.position.set(tx, 0.52, 5.55);
          const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.24, 7), goldMat);
          mug.position.set(tx + 0.3, 1.12, 4.65);
          shell.add(tbl, legA, legB, bench, mug);
        }

        // Stacked ale casks beside porch
        for (const [bx, by, bz] of [
          [-4.8, 0.55, 2.4],
          [-4.8, 0.55, 3.35],
          [-4.8, 1.45, 2.88],
        ]) {
          const cask = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.92, 10), plankMat);
          cask.position.set(bx, by, bz);
          cask.castShadow = true;
          shell.add(cask);
        }

        // Twin glowing lantern posts flanking doorway
        for (const lx of [-1.45, 1.45]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), darkLogMat);
          post.position.set(lx, 1.4, 3.55);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), winMat);
          lamp.position.set(lx, 2.9, 3.55);
          shell.add(post, lamp);
        }

        registerHouse("meadHallAnnex", -28, -14, g);
      }

      // 3. harborBoathouse (28, 0, 68) — Covered longship boathouse & slipway near harbor bay
      {
        const g = new THREE.Group();
        const winMat = makeGlowMat();
        const shell = new THREE.Group();
        shell.rotation.y = 0.72; // angled toward SE harbor bay

        // Deep heavy timber pilings + raised stone-timber quay floor
        for (const px of [-3.4, 0, 3.4]) {
          for (const pz of [-4.4, 0, 4.4]) {
            const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 8), darkLogMat);
            piling.position.set(px, -0.8, pz);
            piling.castShadow = true;
            shell.add(piling);
          }
        }

        const deck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.35, 9.6), plankMat);
        deck.position.y = 0.65;
        deck.castShadow = true;
        deck.receiveShadow = true;
        shell.add(deck);

        // Side & back dark timber boathouse walls (front +Z left open as arched boat bay!)
        const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.2, 9.4), darkLogMat);
        wallL.position.set(-3.55, 2.25, 0);
        wallL.castShadow = true;
        const wallR = wallL.clone();
        wallR.position.x = 3.55;
        const wallBack = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.2, 0.38), darkLogMat);
        wallBack.position.set(0, 2.25, -4.55);
        wallBack.castShadow = true;
        const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 0.42), darkLogMat);
        frontBeam.position.set(0, 3.7, 4.55);
        shell.add(wallL, wallR, wallBack, frontBeam);

        // Steep A-frame thatched roof over boathouse
        const roofH = 2.9;
        const halfSpan = 4.55;
        const slopeLen = Math.hypot(halfSpan, roofH);
        const rAng = Math.atan2(roofH, halfSpan);
        const roofL = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.2, 0.34, 11.2), thatchMat);
        roofL.position.set(-halfSpan * 0.5, 3.85 + roofH * 0.5 - 0.1, 0);
        roofL.rotation.z = rAng;
        roofL.castShadow = true;
        const roofR = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.2, 0.34, 11.2), thatchMat);
        roofR.position.set(halfSpan * 0.5, 3.85 + roofH * 0.5 - 0.1, 0);
        roofR.rotation.z = -rAng;
        roofR.castShadow = true;
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 11.8), darkLogMat);
        ridge.position.set(0, 3.85 + roofH + 0.05, 0);
        shell.add(roofL, roofR, ridge);

        // Glowing side windows & hanging harbor bay lantern
        for (const sx of [-3.78, 3.78]) {
          const wPane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 1.35), winMat);
          wPane.position.set(sx, 2.35, -0.8);
          shell.add(wPane);
        }
        const bayLantern = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), winMat);
        bayLantern.position.set(0, 3.3, 4.55);
        shell.add(bayLantern);

        // Sloped timber boat slipway & rollers extending forward (+Z) toward water
        const slipway = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 6.2), plankMat);
        slipway.position.set(0, 0.05, 7.2);
        slipway.rotation.x = 0.22;
        slipway.receiveShadow = true;
        shell.add(slipway);
        for (let r = 0; r < 5; r += 1) {
          const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8), darkLogMat);
          roller.rotation.z = Math.PI * 0.5;
          roller.position.set(0, 0.55 - r * 0.26, 4.9 + r * 1.15);
          shell.add(roller);
        }

        // Stored small skiff hull inside boathouse
        const skiff = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 6.2), plankMat);
        skiff.position.set(0, 1.25, -0.4);
        skiff.castShadow = true;
        shell.add(skiff);

        g.add(shell);
        registerHouse("harborBoathouse", 28, 68, g);
      }

      // 4. marketPavilion (-32, 0, 24) — Colorful Nordic cloth-canopied market stalls & trade goods
      {
        const g = new THREE.Group();
        const winMat = makeGlowMat();
        const shell = new THREE.Group();
        shell.rotation.y = 0.35;

        // Raised cobble-stone market plinth (deep skirt for slope safety)
        const base = new THREE.Mesh(new THREE.BoxGeometry(10.2, 2.0, 7.6), stoneMat);
        base.position.y = -0.65;
        base.receiveShadow = true;
        shell.add(base);

        // 3 Colorful Market Stalls arranged around a trade courtyard
        const stalls = [
          { x: -3.2, z: -1.8, rot: 0.2, mat: sailMat },
          { x: 0, z: -2.2, rot: 0, mat: clothBlueMat },
          { x: 3.2, z: -1.8, rot: -0.2, mat: clothGoldMat },
        ];
        for (const st of stalls) {
          const sg = new THREE.Group();
          sg.position.set(st.x, 0.35, st.z);
          sg.rotation.y = st.rot;

          const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 1.1), plankMat);
          counter.position.y = 0.5;
          counter.castShadow = true;
          counter.receiveShadow = true;
          sg.add(counter);

          for (const px of [-1.25, 1.25]) {
            for (const pz of [-0.55, 0.55]) {
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.14), darkLogMat);
              post.position.set(px, 1.38, pz);
              post.castShadow = true;
              sg.add(post);
            }
          }

          const awning = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 2.2), st.mat);
          awning.position.set(0, 2.78, 0.15);
          awning.rotation.x = 0.22;
          awning.castShadow = true;
          sg.add(awning);

          // Trade goods on counter (crates, spice bowls, cloth rolls)
          const goodsA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.35, 8), clothRedMat);
          goodsA.position.set(-0.7, 1.18, 0);
          const goodsB = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.55), plankMat);
          goodsB.position.set(0.55, 1.21, 0);
          sg.add(goodsA, goodsB);
          shell.add(sg);
        }

        // Central tall market banner pole & twin glowing lanterns
        const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 7), darkLogMat);
        bannerPole.position.set(0, 3.0, 1.6);
        bannerPole.castShadow = true;
        const flagTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 0.06), clothGoldMat);
        flagTop.position.set(1.05, 5.1, 1.6);
        shell.add(bannerPole, flagTop);

        for (const lx of [-4.2, 4.2]) {
          const lPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.9, 0.16), darkLogMat);
          lPost.position.set(lx, 1.75, 2.2);
          const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), winMat);
          lantern.position.set(lx, 3.3, 2.2);
          shell.add(lPost, lantern);
        }

        g.add(shell);
        registerHouse("marketPavilion", -32, 24, g);
      }

      // 5. runestoneSanctuary (26, 0, -62) — Ring of tall carved glowing runestones on northern ridge
      {
        const g = new THREE.Group();
        const runeGlowMat = makeGlowMat(0x88ebff, 0x2cb5ff);

        // Central stepped altar dais
        const daisA = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 1.6, 8), stoneMat);
        daisA.position.y = -0.35;
        daisA.receiveShadow = true;
        const daisB = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.55, 8), stoneMat);
        daisB.position.y = 0.68;
        daisB.castShadow = true;
        const centralCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), runeGlowMat);
        centralCrystal.position.y = 1.65;
        centralCrystal.scale.set(0.75, 1.45, 0.75);
        g.add(daisA, daisB, centralCrystal);

        // Ring of 7 tall carved glowing standing runestones
        const ringCount = 7;
        const ringRadius = 5.0;
        for (let i = 0; i < ringCount; i += 1) {
          const a = (i / ringCount) * Math.PI * 2 + 0.25;
          const sx = Math.cos(a) * ringRadius;
          const sz = Math.sin(a) * ringRadius;
          const h = 3.4 + (i % 3) * 0.75;

          const monolithGroup = new THREE.Group();
          monolithGroup.position.set(sx, -0.4, sz);
          monolithGroup.rotation.y = -a + Math.PI * 0.5;

          const slab = new THREE.Mesh(new THREE.BoxGeometry(1.18, h, 0.52), stoneMat);
          slab.position.y = h * 0.5;
          slab.castShadow = true;
          slab.receiveShadow = true;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.85, 4), stoneMat);
          cap.position.y = h + 0.35;
          cap.rotation.y = Math.PI * 0.25;

          // Etched glowing rune bands
          for (let r = 0; r < 3; r += 1) {
            const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.5 - r * 0.08, 0.13, 0.56), runeGlowMat);
            glyph.position.y = 1.3 + r * 0.62;
            monolithGroup.add(glyph);
          }

          monolithGroup.add(slab, cap);
          g.add(monolithGroup);
        }

        registerHouse("runestoneSanctuary", 26, -62, g);
      }

      // 6. shipwrightYard (58, 0, 44) — Timber crane, half-built drakkar hull & oak stacks overlooking the bay
      {
        const g = new THREE.Group();
        const winMat = makeGlowMat();
        const shell = new THREE.Group();
        shell.rotation.y = -0.45;

        // Terraced timber yard floor with deep retaining foundation
        const yardBase = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.2, 8.6), stoneMat);
        yardBase.position.y = -0.8;
        yardBase.receiveShadow = true;
        shell.add(yardBase);

        // Keel blocks & half-built drakkar longship hull (exposed oak ribs + lower plank strakes + dragon stempost)
        for (let k = -2; k <= 2; k += 1) {
          const block = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 0.55), darkLogMat);
          block.position.set(-1.2, 0.55, k * 1.35);
          block.castShadow = true;
          shell.add(block);
        }

        const keel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 7.8), darkLogMat);
        keel.position.set(-1.2, 1.0, 0);
        keel.castShadow = true;
        const hullLower = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.72, 6.4), plankMat);
        hullLower.position.set(-1.2, 1.38, 0);
        hullLower.castShadow = true;
        shell.add(keel, hullLower);

        // Exposed curved oak ship ribs along the half-built hull
        for (let r = -3; r <= 3; r += 1) {
          const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.18), darkLogMat);
          ribL.position.set(-2.35, 2.05, r * 0.92);
          ribL.rotation.z = 0.25;
          ribL.castShadow = true;
          const ribR = ribL.clone();
          ribR.position.x = -0.05;
          ribR.rotation.z = -0.25;
          shell.add(ribL, ribR);
        }

        // Sweeping unfinished drakkar stempost
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.8, 0.42), darkLogMat);
        stem.position.set(-1.2, 2.2, 4.0);
        stem.rotation.x = 0.35;
        stem.castShadow = true;
        shell.add(stem);

        // Tall Timber Shipwright Jib Crane
        const craneMast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 6.8, 8), darkLogMat);
        craneMast.position.set(3.4, 3.65, -0.8);
        craneMast.castShadow = true;
        const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.28), darkLogMat);
        craneBoom.position.set(1.2, 6.45, -0.8);
        craneBoom.rotation.z = -0.22;
        craneBoom.castShadow = true;
        const craneRope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.4, 6), plankMat);
        craneRope.position.set(-1.1, 4.45, -0.8);
        const hoistTimber = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 2.6), plankMat);
        hoistTimber.position.set(-1.1, 2.75, -0.8);
        shell.add(craneMast, craneBoom, craneRope, hoistTimber);

        // Sawn oak plank stacks & lantern shelter
        for (let row = 0; row < 4; row += 1) {
          const stack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 3.6), plankMat);
          stack.position.set(3.8, 0.45 + row * 0.28, 2.2);
          stack.castShadow = true;
          shell.add(stack);
        }
        const yardLampPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), darkLogMat);
        yardLampPost.position.set(3.8, 1.9, -3.2);
        const yardLamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), winMat);
        yardLamp.position.set(3.8, 3.6, -3.2);
        shell.add(yardLampPost, yardLamp);

        g.add(shell);
        registerHouse("shipwrightYard", 58, 44, g);
      }

      return root;
    }

    applyJarlHouses(builtIds) {
      let idSet;
      if (builtIds instanceof Set) {
        idSet = new Set(builtIds);
      } else if (Array.isArray(builtIds)) {
        idSet = new Set(builtIds);
      } else if (builtIds && typeof builtIds === "object") {
        idSet = new Set(Object.keys(builtIds).filter((k) => Boolean(builtIds[k])));
      } else {
        idSet = new Set();
      }
      this.builtJarlHouses = idSet;

      for (const [id, grp] of Object.entries(this.jarlHouseGroups)) {
        grp.visible = idSet.has(id);
      }
    }

    // =========================================================================
    // JARL VILLAGE DISPUTE STRUCTURES (4 PAIRS; TOGGLED VIA applyJarlDecisionVisuals)
    // =========================================================================
    createJarlDecisionStructures() {
      const root = new THREE.Group();

      const stoneMat = getPTMaterial("stoneWall", { repeatX: 2, repeatY: 1 }, 0x6d7075);
      const mossStoneMat = getPTMaterial("stoneWall", { color: 0x5f7356, repeatX: 1, repeatY: 1 }, 0x5c7053);
      const plankMat = getPTMaterial("timberPlanks", { repeatX: 2, repeatY: 1 }, 0x7b5a3d);
      const darkLogMat = getPTMaterial("darkLogs", { repeatX: 2, repeatY: 1 }, 0x483222);
      const thatchMat = getPTMaterial("thatchRoof", { repeatX: 2, repeatY: 2 }, 0x8b6c42);
      const ironMat = getPTMaterial("ironMetal", {}, 0x3e444d);
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8bc45, metalness: 0.76, roughness: 0.28 });
      const blueBannerMat = new THREE.MeshStandardMaterial({ color: 0x24558f, roughness: 0.78, side: THREE.DoubleSide });
      const redBannerMat = new THREE.MeshStandardMaterial({ color: 0xa42220, roughness: 0.78, side: THREE.DoubleSide });
      const goldBannerMat = new THREE.MeshStandardMaterial({ color: 0xdca430, roughness: 0.78, side: THREE.DoubleSide });
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.65 });

      const warmLanternMat = new THREE.MeshStandardMaterial({
        color: 0xffe49c,
        emissive: 0xffa038,
        emissiveIntensity: 0.3,
        roughness: 0.3,
      });
      const sacredGlowMat = new THREE.MeshStandardMaterial({
        color: 0x88ffd2,
        emissive: 0x22c88e,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const peaceRuneMat = new THREE.MeshStandardMaterial({
        color: 0xffea94,
        emissive: 0xffb830,
        emissiveIntensity: 0.4,
        roughness: 0.28,
      });
      this.windowMaterials.push(warmLanternMat, sacredGlowMat, peaceRuneMat);

      const flameOuterMat = new THREE.MeshBasicMaterial({
        color: 0xff5a18,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameInnerMat = new THREE.MeshBasicMaterial({
        color: 0xffdf72,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const makeSelfContainedBrazier = (parent, bx, by, bz, scale = 1.0) => {
        const bg = new THREE.Group();
        bg.position.set(bx, by, bz);
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * scale, 0.6 * scale, 0.6 * scale, 8), stoneMat);
        plinth.position.y = 0.3 * scale;
        plinth.castShadow = true;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * scale, 0.34 * scale, 0.42 * scale, 8), ironMat);
        bowl.position.y = 0.78 * scale;
        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.38 * scale, 1.2 * scale, 7), flameOuterMat);
        outer.position.y = 1.45 * scale;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 0.8 * scale, 6), flameInnerMat);
        inner.position.y = 1.32 * scale;
        bg.add(plinth, bowl, outer, inner);
        parent.add(bg);
        this._dynamicGlowMeshes.push({ outer, inner, baseScale: scale, phase: bx * 0.7 + bz * 0.3 });
      };

      const registerPair = (key, x, z, optAName, grpA, optBName, grpB) => {
        const y = this.getTerrainHeight(x, z);
        grpA.position.set(x, y, z);
        grpB.position.set(x, y, z);
        grpA.visible = false;
        grpB.visible = false;
        this.jarlDecisionGroups[key] = {
          [optAName]: grpA,
          [optBName]: grpB,
        };
        this.jarlDecisionPositions[key] = new THREE.Vector3(x, y, z);
        root.add(grpA, grpB);
      };

      // --- 1. GROVE DISPUTE at (-44, 0, 6): "sacred" vs "mill" ---
      {
        // "sacred": Glowing Sacred Standing Stone Circle + mossy altar + warm lanterns
        const sacred = new THREE.Group();
        const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 1.2, 8), mossStoneMat);
        altarBase.position.y = 0.1;
        altarBase.castShadow = true;
        altarBase.receiveShadow = true;
        const altarSlab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 1.35), mossStoneMat);
        altarSlab.position.y = 0.85;
        altarSlab.castShadow = true;
        const offeringOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), sacredGlowMat);
        offeringOrb.position.y = 1.38;
        sacred.add(altarBase, altarSlab, offeringOrb);

        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const stone = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8 + (i % 2) * 0.65, 0.48), mossStoneMat);
          stone.position.set(Math.cos(a) * 4.2, 1.15, Math.sin(a) * 4.2);
          stone.rotation.y = -a + Math.PI * 0.5;
          stone.castShadow = true;
          const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.2, 0.52), sacredGlowMat);
          runeStrip.position.copy(stone.position);
          runeStrip.rotation.copy(stone.rotation);
          sacred.add(stone, runeStrip);
        }
        for (let l = 0; l < 3; l += 1) {
          const a = (l / 3) * Math.PI * 2 + 0.5;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 0.16), darkLogMat);
          post.position.set(Math.cos(a) * 2.8, 1.1, Math.sin(a) * 2.8);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.3), warmLanternMat);
          lamp.position.set(Math.cos(a) * 2.8, 2.4, Math.sin(a) * 2.8);
          sacred.add(post, lamp);
        }

        // "mill": Heavy Timber Logging Mill frame + sawhorse + stacked massive pine logs
        const mill = new THREE.Group();
        const pad = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.5, 6.2), plankMat);
        pad.position.y = -0.55;
        pad.receiveShadow = true;
        mill.add(pad);

        // Tall timber A-frame sawmill gantry
        for (const sx of [-2.4, 2.4]) {
          for (const sz of [-1.6, 1.6]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), darkLogMat);
            p.position.set(sx, 1.9, sz);
            p.castShadow = true;
            mill.add(p);
          }
        }
        const millRoof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.28, 4.4), thatchMat);
        millRoof.position.set(0, 3.9, 0);
        millRoof.rotation.x = 0.16;
        millRoof.castShadow = true;
        const sawFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 2.2), ironMat);
        sawFrame.position.set(0, 2.1, 0);
        mill.add(millRoof, sawFrame);

        // Heavy sawhorse + timber beam being cut
        const horseBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 4.4, 9), darkLogMat);
        horseBeam.rotation.z = Math.PI * 0.5;
        horseBeam.position.set(0, 1.15, 0.2);
        horseBeam.castShadow = true;
        for (const lx of [-1.4, 1.4]) {
          const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.3, 0.16), plankMat);
          legL.position.set(lx, 0.65, -0.15);
          legL.rotation.x = 0.35;
          const legR = legL.clone();
          legR.position.z = 0.55;
          legR.rotation.x = -0.35;
          mill.add(legL, legR);
        }
        mill.add(horseBeam);

        // Stacked massive pine log pile beside gantry
        for (let r = 0; r < 3; r += 1) {
          const cnt = 4 - r;
          for (let c = 0; c < cnt; c += 1) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 3.8, 8), darkLogMat);
            log.rotation.z = Math.PI * 0.5;
            log.position.set(-0.4, 0.45 + r * 0.48, 3.1 + (c - (cnt - 1) * 0.5) * 0.62);
            log.castShadow = true;
            mill.add(log);
          }
        }

        registerPair("grove", -44, 6, "sacred", sacred, "mill", mill);
      }

      // --- 2. TRADERS DISPUTE at (44, 0, 52) near Harbor: "alliance" vs "fortress" ---
      {
        // "alliance": Tall Golden-Blue Merchant Banners + rich Silk/Spice Trade Stalls + welcome lanterns
        const alliance = new THREE.Group();
        alliance.rotation.y = 0.65;

        const base = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.8, 5.4), stoneMat);
        base.position.y = -0.7;
        base.receiveShadow = true;
        alliance.add(base);

        // Twin Tall Golden-Blue Merchant Banner Masts
        for (const sx of [-3.4, 3.4]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 7), darkLogMat);
          pole.position.set(sx, 3.1, 1.8);
          pole.castShadow = true;
          const bannerBlue = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.5, 0.06), blueBannerMat);
          bannerBlue.position.set(sx, 4.7, 1.86);
          const trimGold = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.22, 0.09), goldMat);
          trimGold.position.set(sx, 5.95, 1.86);
          const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
          finial.position.set(sx, 6.3, 1.8);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32), warmLanternMat);
          lamp.position.set(sx, 2.65, 2.1);
          alliance.add(pole, bannerBlue, trimGold, finial, lamp);
        }

        // Rich Silk & Spice Trade Stalls
        for (const [tx, mat] of [
          [-1.7, blueBannerMat],
          [1.7, goldBannerMat],
        ]) {
          const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 1.2), plankMat);
          counter.position.set(tx, 0.65, -0.5);
          counter.castShadow = true;
          const awning = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 2.3), mat);
          awning.position.set(tx, 2.75, -0.4);
          awning.rotation.x = 0.22;
          awning.castShadow = true;
          for (const px of [-1.25, 1.25]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), darkLogMat);
            post.position.set(tx + px, 1.4, -0.5);
            alliance.add(post);
          }
          const spiceA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.34, 8), redBannerMat);
          spiceA.position.set(tx - 0.6, 1.32, -0.5);
          const spiceB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.34, 8), goldBannerMat);
          spiceB.position.set(tx + 0.55, 1.32, -0.5);
          alliance.add(counter, awning, spiceA, spiceB);
        }

        // "fortress": Spiked Timber Coastal Bastion + Row of Iron-Rimmed War Shields + Guard Brazier
        const fortress = new THREE.Group();
        fortress.rotation.y = 0.65;

        const bastionBase = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.4, 4.6), stoneMat);
        bastionBase.position.y = -0.35;
        bastionBase.castShadow = true;
        bastionBase.receiveShadow = true;
        fortress.add(bastionBase);

        const platform = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.28, 3.8), plankMat);
        platform.position.y = 1.0;
        fortress.add(platform);

        // Spiked timber palisade wall & row of iron-rimmed war shields facing harbor (+Z)
        for (let i = -4; i <= 4; i += 1) {
          const px = i * 0.92;
          const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.9, 7), darkLogMat);
          stake.position.set(px, 1.85, 1.8);
          stake.castShadow = true;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 7), darkLogMat);
          spike.position.set(px, 3.6, 1.8);
          fortress.add(stake, spike);

          if (Math.abs(i) <= 3 && i % 1 === 0) {
            const shield = new THREE.Mesh(
              new THREE.CylinderGeometry(0.46, 0.46, 0.1, 12),
              i % 2 === 0 ? redBannerMat : ironMat
            );
            shield.rotation.x = Math.PI * 0.5;
            shield.position.set(px, 1.9, 2.1);
            const boss = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 7), ironMat);
            boss.position.set(px, 1.9, 2.18);
            fortress.add(shield, boss);
          }
        }
        makeSelfContainedBrazier(fortress, 0, 1.12, 0.2, 1.15);

        registerPair("traders", 44, 52, "alliance", alliance, "fortress", fortress);
      }

      // --- 3. WINTER DISPUTE at (-10, 0, 26) near Village Square: "feast" vs "granary" ---
      {
        // "feast": Grand Midwinter Feast Pavilion with long tables, roast spit, mead casks & warm string glow
        const feast = new THREE.Group();
        const pad = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.2, 6.8), stoneMat);
        pad.position.y = -0.45;
        pad.receiveShadow = true;
        feast.add(pad);

        // Open festive timber pergola & pitched beam canopy
        for (const px of [-4.2, 0, 4.2]) {
          for (const pz of [-2.8, 2.8]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.2, 0.26), darkLogMat);
            col.position.set(px, 1.75, pz);
            col.castShadow = true;
            feast.add(col);
          }
        }
        const canopyBeamF = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.24, 0.28), darkLogMat);
        canopyBeamF.position.set(0, 3.35, 2.8);
        const canopyBeamB = canopyBeamF.clone();
        canopyBeamB.position.z = -2.8;
        const festiveDrapery = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 5.8), redBannerMat);
        festiveDrapery.position.set(0, 3.52, 0);
        festiveDrapery.castShadow = true;
        feast.add(canopyBeamF, canopyBeamB, festiveDrapery);

        // Twin long banquet tables + benches + golden goblets
        for (const tz of [-1.45, 1.45]) {
          const table = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 1.05), plankMat);
          table.position.set(0, 0.96, tz);
          table.castShadow = true;
          const bench = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 0.42), plankMat);
          bench.position.set(0, 0.54, tz + (tz > 0 ? 0.85 : -0.85));
          feast.add(table, bench);
          for (let g = -2; g <= 2; g += 1) {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 7), goldMat);
            cup.position.set(g * 1.15, 1.15, tz);
            feast.add(cup);
          }
        }

        // Central roasting spit & glowing hearth + mead casks
        makeSelfContainedBrazier(feast, 0, 0.15, 0, 0.85);
        const spitBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), ironMat);
        spitBar.rotation.z = Math.PI * 0.5;
        spitBar.position.set(0, 1.35, 0);
        feast.add(spitBar);

        for (const cx of [-4.1, 4.1]) {
          const cask = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.0, 10), plankMat);
          cask.position.set(cx, 0.65, 0);
          cask.castShadow = true;
          feast.add(cask);
        }

        // Warm overhead string lanterns across pavilion
        for (let s = -3; s <= 3; s += 1) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 7), warmLanternMat);
          bulb.position.set(s * 1.25, 3.12 - Math.abs(s) * 0.04, 2.75);
          const bulbB = bulb.clone();
          bulbB.position.z = -2.75;
          feast.add(bulb, bulbB);
        }

        // "granary": Reinforced Stone-and-Timber Winter Granary Vault with iron-banded doors
        const granary = new THREE.Group();
        const vaultStone = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 5.6), stoneMat);
        vaultStone.position.y = 0.85;
        vaultStone.castShadow = true;
        vaultStone.receiveShadow = true;
        const vaultLoft = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.5, 5.9), darkLogMat);
        vaultLoft.position.y = 2.9;
        vaultLoft.castShadow = true;
        granary.add(vaultStone, vaultLoft);

        // Steep pitched thatch roof over granary
        const gRoofF = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.34, 4.4), thatchMat);
        gRoofF.position.set(0, 4.65, 1.75);
        gRoofF.rotation.x = 0.68;
        gRoofF.castShadow = true;
        const gRoofB = gRoofF.clone();
        gRoofB.position.z = -1.75;
        gRoofB.rotation.x = -0.68;
        granary.add(gRoofF, gRoofB);

        // Heavy double iron-banded vault doors
        const vaultDoor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 0.22), darkLogMat);
        vaultDoor.position.set(0, 1.25, 2.86);
        for (const by of [0.65, 1.25, 1.85]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 0.28), ironMat);
          band.position.set(0, by, 2.88);
          granary.add(band);
        }
        const vaultLock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), ironMat);
        vaultLock.position.set(0, 1.25, 2.94);
        granary.add(vaultDoor, vaultLock);

        // Stacked grain barrels & warm guard lantern
        for (const [bx, bz] of [
          [-2.6, 3.25],
          [-1.8, 3.35],
          [2.5, 3.25],
        ]) {
          const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.92, 9), plankMat);
          sack.position.set(bx, 0.56, bz);
          sack.castShadow = true;
          granary.add(sack);
        }
        const gLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.32), warmLanternMat);
        gLamp.position.set(0, 2.9, 3.05);
        granary.add(gLamp);

        registerPair("winter", -10, 26, "feast", feast, "granary", granary);
      }

      // --- 4. CLAN DISPUTE at (12, 0, -28) on path to Arena: "peace" vs "tribute" ---
      {
        // "peace": Carved Twin-Clan Peace Treaty Monolith with glowing golden runes & twin lantern posts
        const peace = new THREE.Group();
        peace.rotation.y = -0.3;

        const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.3, 1.4, 8), stoneMat);
        dais.position.y = -0.25;
        dais.receiveShadow = true;
        const step = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.3, 0.45, 8), stoneMat);
        step.position.y = 0.65;
        step.castShadow = true;
        peace.add(dais, step);

        // Twin joined granite monolith slabs symbolizing two clans united
        const slabL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.2, 0.62), stoneMat);
        slabL.position.set(-0.62, 2.85, 0);
        slabL.rotation.z = 0.03;
        slabL.castShadow = true;
        const slabR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.2, 0.62), stoneMat);
        slabR.position.set(0.62, 2.85, 0);
        slabR.rotation.z = -0.03;
        slabR.castShadow = true;
        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.48, 0.78), stoneMat);
        crown.position.set(0, 5.05, 0);
        crown.castShadow = true;
        const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 8, 18), goldMat);
        emblem.position.set(0, 3.65, 0.36);
        peace.add(slabL, slabR, crown, emblem);

        // Glowing golden treaty runes
        for (let r = 0; r < 4; r += 1) {
          const rune = new THREE.Mesh(new THREE.BoxGeometry(1.65 - r * 0.12, 0.14, 0.68), peaceRuneMat);
          rune.position.set(0, 1.55 + r * 0.52, 0);
          peace.add(rune);
        }

        // Twin carved wooden lantern posts flanking treaty stone
        for (const lx of [-2.4, 2.4]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), darkLogMat);
          post.position.set(lx, 1.6, 1.4);
          post.castShadow = true;
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.38), peaceRuneMat);
          lamp.position.set(lx, 3.35, 1.4);
          peace.add(post, lamp);
        }

        // "tribute": Mounted Captured Raider Dragon-Prow Trophy + Twin Blazing War Braziers & Red War Banners
        const tribute = new THREE.Group();
        tribute.rotation.y = -0.3;

        const trophyBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.6, 3.0), stoneMat);
        trophyBase.position.y = -0.25;
        trophyBase.castShadow = true;
        trophyBase.receiveShadow = true;
        const rackPostL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.8, 0.32), darkLogMat);
        rackPostL.position.set(-1.1, 1.85, 0);
        rackPostL.castShadow = true;
        const rackPostR = rackPostL.clone();
        rackPostR.position.x = 1.1;
        const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 0.32), darkLogMat);
        crossBar.position.set(0, 2.4, 0);
        tribute.add(trophyBase, rackPostL, rackPostR, crossBar);

        // Captured charred horned raider dragon-prow mounted high as a war trophy
        const prowNeck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.1, 0.65), darkLogMat);
        prowNeck.position.set(0, 3.15, 0.25);
        prowNeck.rotation.x = 0.32;
        prowNeck.castShadow = true;
        const prowHead = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 1.45), darkLogMat);
        prowHead.position.set(0, 4.25, 0.85);
        prowHead.castShadow = true;
        const prowSnout = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.05, 5), darkLogMat);
        prowSnout.rotation.x = Math.PI * 0.5;
        prowSnout.position.set(0, 4.2, 1.85);
        tribute.add(prowNeck, prowHead, prowSnout);
        for (const side of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.25, 6), hornMat);
          horn.position.set(side * 0.64, 4.82, 0.6);
          horn.rotation.z = -side * 0.65;
          horn.castShadow = true;
          tribute.add(horn);
        }

        // Twin blazing war braziers & crimson war banners on spears
        for (const sx of [-2.8, 2.8]) {
          makeSelfContainedBrazier(tribute, sx, 0.1, 1.3, 1.1);
          const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.8, 7), darkLogMat);
          spear.position.set(sx * 1.15, 2.9, -0.8);
          spear.castShadow = true;
          const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 4), ironMat);
          spearTip.position.set(sx * 1.15, 6.05, -0.8);
          const warBanner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.6, 0.06), redBannerMat);
          warBanner.position.set(sx * 1.15, 4.2, -0.74);
          tribute.add(spear, spearTip, warBanner);
        }

        registerPair("clan", 12, -28, "peace", peace, "tribute", tribute);
      }

      return root;
    }

    applyJarlDecisionVisuals(decisions = {}) {
      const safe = decisions && typeof decisions === "object" ? decisions : {};
      this.currentJarlDecisions = { ...safe };

      for (const [key, pair] of Object.entries(this.jarlDecisionGroups)) {
        const chosen = safe[key];
        for (const [optionKey, grp] of Object.entries(pair)) {
          grp.visible = chosen === optionKey;
        }
      }
    }

    // =========================================================================
    // INSTANCED NATURE: NORDIC SPRUCE TREES, 2600+ SWAYING GRASS, BOULDERS
    // =========================================================================
    canPlaceNatureAt(x, z, minClearance = 3.5) {
      const y = this.getTerrainHeight(x, z);
      if (y < 1.35 || y > 18.0) return false;
      if (this.getSurfaceSlopeAt(x, z) > 0.72) return false;

      // Never block roads
      const road = this.getRoadInfo(x, z);
      if (road.edgeDist < 2.2) return false;

      // Never block major hubs or plazas
      const keepClear = [
        [this.villageCenter.x, this.villageCenter.z, 26],
        [this.housePosition.x, this.housePosition.z, 13],
        [this.harborCenter.x, this.harborCenter.z, 19],
        [this.arenaPoint.x, this.arenaPoint.z, 14.5],
        [this.sheepFieldPoint.x, this.sheepFieldPoint.z, 12.5],
        [this.stonePoint.x, this.stonePoint.z, 11.5],
        [this.forgePoint.x, this.forgePoint.z, 8.5],
        [this.storagePoint.x, this.storagePoint.z, 8.5],
        [this.gardenPoint.x, this.gardenPoint.z, 6.5],
        [this.woodPoint.x, this.woodPoint.z, 6.5],
        [this.deepOrePoint.x, this.deepOrePoint.z, 6.5],
        [this.highlandPoint.x, this.highlandPoint.z, 6.5],
      ];
      for (const pos of Object.values(this.jarlHousePositions)) {
        keepClear.push([pos.x, pos.z, 9.5]);
      }
      for (const pos of Object.values(this.jarlDecisionPositions)) {
        keepClear.push([pos.x, pos.z, 8.0]);
      }
      for (const [cx, cz, r] of keepClear) {
        if (Math.hypot(x - cx, z - cz) < r) return false;
      }

      // Keep clear of houses
      for (const s of this.shelters) {
        if (this.isInsideRect(x, z, s, minClearance)) return false;
      }
      if (this.collidesObstacle(x, z, minClearance * 0.55)) return false;

      return true;
    }

    createInstancedTrees() {
      const group = new THREE.Group();
      const placements = [];

      // Extra dense pine clusters around the Pine Logging Grove (-56, -12) plus island-wide spruce forests
      for (let i = 0; i < 420 && placements.length < 155; i += 1) {
        let x;
        let z;
        if (i < 55) {
          // Pine grove ring around woodPoint
          const a = pseudoRandom(i * 13 + 7) * Math.PI * 2;
          const r = 8.5 + pseudoRandom(i * 29 + 3) * 20;
          x = this.woodPoint.x + Math.cos(a) * r;
          z = this.woodPoint.z + Math.sin(a) * r;
        } else {
          const a = pseudoRandom(i * 17 + 11) * Math.PI * 2;
          const r = 20 + Math.pow(pseudoRandom(i * 23 + 19), 0.72) * 82;
          x = Math.cos(a) * r;
          z = Math.sin(a) * r;
        }

        if (!this.canPlaceNatureAt(x, z, 3.8)) continue;

        // Avoid overlapping existing trees
        let tooClose = false;
        for (let j = 0; j < placements.length; j += 1) {
          const p = placements[j];
          if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 16.0) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const y = this.getTerrainHeight(x, z);
        const scale = 0.85 + pseudoRandom(i * 41 + 5) * 0.85;
        const rot = pseudoRandom(i * 53 + 2) * Math.PI * 2;
        placements.push({ x, y, z, scale, rot, tint: pseudoRandom(i * 67 + 9) });
      }

      const count = placements.length;
      if (count === 0) return group;

      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.2, 7);
      trunkGeo.translate(0, 1.6, 0);
      const tier1Geo = new THREE.ConeGeometry(2.15, 3.5, 8);
      tier1Geo.translate(0, 3.8, 0);
      const tier2Geo = new THREE.ConeGeometry(1.65, 3.0, 8);
      tier2Geo.translate(0, 5.65, 0);
      const tier3Geo = new THREE.ConeGeometry(1.05, 2.35, 7);
      tier3Geo.translate(0, 7.2, 0);

      const trunkMat = getPTMaterial("darkLogs", { repeatX: 1, repeatY: 2 }, 0x4b3523);
      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.02,
      });

      const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const t1Mesh = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
      const t2Mesh = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
      const t3Mesh = new THREE.InstancedMesh(tier3Geo, foliageMat, count);

      for (const m of [trunkMesh, t1Mesh, t2Mesh, t3Mesh]) {
        m.castShadow = true;
        m.receiveShadow = true;
      }

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const deepSpruce = new THREE.Color(0x23422a);
      const pineGreen = new THREE.Color(0x365b35);

      for (let i = 0; i < count; i += 1) {
        const p = placements[i];
        dummy.position.set(p.x, p.y - 0.15, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.scale, p.scale * (0.9 + p.tint * 0.3), p.scale);
        dummy.updateMatrix();

        trunkMesh.setMatrixAt(i, dummy.matrix);
        t1Mesh.setMatrixAt(i, dummy.matrix);
        t2Mesh.setMatrixAt(i, dummy.matrix);
        t3Mesh.setMatrixAt(i, dummy.matrix);

        col.copy(deepSpruce).lerp(pineGreen, p.tint);
        t1Mesh.setColorAt(i, col);
        col.offsetHSL(0.005, 0.02, 0.03);
        t2Mesh.setColorAt(i, col);
        col.offsetHSL(0.005, 0.02, 0.04);
        t3Mesh.setColorAt(i, col);
      }

      trunkMesh.instanceMatrix.needsUpdate = true;
      for (const m of [t1Mesh, t2Mesh, t3Mesh]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }

      group.add(trunkMesh, t1Mesh, t2Mesh, t3Mesh);
      return group;
    }

    createInstancedGrass() {
      const grassCountTarget = 2600;
      const positions = [];

      for (let i = 0; i < 6500 && positions.length < grassCountTarget; i += 1) {
        const a = pseudoRandom(i * 11 + 3) * Math.PI * 2;
        const r = Math.sqrt(pseudoRandom(i * 31 + 17)) * 102;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;

        const y = this.getTerrainHeight(x, z);
        if (y < 1.5 || y > 16.0) continue;
        if (this.getSurfaceSlopeAt(x, z) > 0.55) continue;

        const road = this.getRoadInfo(x, z);
        if (road.edgeDist < 0.8) continue;

        // Keep out of arena sand, village bonfire center, and building footprints
        if (Math.hypot(x - this.arenaPoint.x, z - this.arenaPoint.z) < 11.5) continue;
        if (Math.hypot(x - this.villageCenter.x, z - this.villageCenter.z) < 12.0) continue;
        if (Math.hypot(x - this.harborCenter.x, z - this.harborCenter.z) < 13.0) continue;

        let insideBuilding = false;
        for (let s = 0; s < this.shelters.length; s += 1) {
          if (this.isInsideRect(x, z, this.shelters[s], 1.2)) {
            insideBuilding = true;
            break;
          }
        }
        if (insideBuilding) continue;

        positions.push({
          x,
          y,
          z,
          scale: 0.65 + pseudoRandom(i * 47 + 9) * 0.65,
          rot: pseudoRandom(i * 59 + 1) * Math.PI,
          tint: pseudoRandom(i * 71 + 4),
        });
      }

      // Build crossed two-card grass tuft geometry (2 intersecting quads per instance)
      const w = 0.92;
      const h = 0.85;
      const halfW = w * 0.5;
      const verts = new Float32Array([
        // Quad 1 (along X)
        -halfW, 0, 0,
        halfW, 0, 0,
        halfW, h, 0,
        -halfW, h, 0,
        // Quad 2 (rotated 90 deg along Z)
        0, 0, -halfW,
        0, 0, halfW,
        0, h, halfW,
        0, h, -halfW,
      ]);
      const uvs = new Float32Array([
        0, 0, 1, 0, 1, 1, 0, 1,
        0, 0, 1, 0, 1, 1, 0, 1,
      ]);
      const normals = new Float32Array([
        0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0,
        0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0,
      ]);
      const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];

      const tuftGeo = new THREE.BufferGeometry();
      tuftGeo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      tuftGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      tuftGeo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      tuftGeo.setIndex(indices);

      const PT = namespace.ProceduralTextures;
      const grassMap = PT && PT.getTexture ? PT.getTexture("grassBlade") : null;
      const grassMat = new THREE.MeshStandardMaterial({
        map: grassMap,
        color: 0xffffff,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
      });

      // Lightweight GPU vertex wind sway (zero CPU per-frame loop for 2,600 tufts!)
      this.grassWindUniforms = {
        uTime: { value: 0 },
        uWind: { value: 0.25 },
      };
      grassMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = this.grassWindUniforms.uTime;
        shader.uniforms.uWind = this.grassWindUniforms.uWind;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <common>",
          `#include <common>
           uniform float uTime;
           uniform float uWind;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float hNorm = clamp(position.y / 0.85, 0.0, 1.0);
           float swayWeight = hNorm * hNorm;
           #ifdef USE_INSTANCING
             vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           #else
             vec4 instWorld = vec4(0.0, 0.0, 0.0, 1.0);
           #endif
           float gust = sin(uTime * 2.1 + instWorld.x * 0.22 + instWorld.z * 0.17) * (0.14 + uWind * 0.22);
           transformed.x += gust * swayWeight;
           transformed.z += cos(uTime * 1.7 + instWorld.z * 0.25) * (0.08 + uWind * 0.12) * swayWeight;`
        );
      };

      const count = positions.length;
      const mesh = new THREE.InstancedMesh(tuftGeo, grassMat, count);
      mesh.receiveShadow = true;
      mesh.castShadow = false;

      const dummy = new THREE.Object3D();
      const c = new THREE.Color();
      const lush = new THREE.Color(0x98b566);
      const autumn = new THREE.Color(0xc5b874);

      for (let i = 0; i < count; i += 1) {
        const p = positions[i];
        dummy.position.set(p.x, p.y - 0.05, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        c.copy(lush).lerp(autumn, p.tint * 0.45);
        mesh.setColorAt(i, c);
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      return mesh;
    }

    createInstancedRocks() {
      const rockList = [];

      // Coastal fjord sea stacks & rugged shoreline boulders
      for (let i = 0; i < 28; i += 1) {
        const a = (i / 28) * Math.PI * 2 + pseudoRandom(i * 19) * 0.15;
        // Skip directly in front of SE harbor entrance so boats sail out smoothly
        if (a > 0.55 && a < 1.35) continue;
        const r = 104 + pseudoRandom(i * 37 + 5) * 26;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Keep sea stacks clear of Raider Longship outposts
        let nearRaid = false;
        for (let s = 0; s < this.seaRaidSpots.length; s += 1) {
          const rs = this.seaRaidSpots[s];
          if (Math.hypot(x - rs.x, z - rs.z) < 22) {
            nearRaid = true;
            break;
          }
        }
        if (nearRaid) continue;
        const isStack = i % 3 === 0;
        rockList.push({
          x,
          y: isStack ? 1.8 : 0.4,
          z,
          sx: isStack ? 3.5 + pseudoRandom(i + 2) * 3.0 : 2.2 + pseudoRandom(i + 3) * 2.4,
          sy: isStack ? 5.5 + pseudoRandom(i + 4) * 6.5 : 1.4 + pseudoRandom(i + 5) * 1.6,
          sz: isStack ? 3.2 + pseudoRandom(i + 6) * 2.8 : 2.0 + pseudoRandom(i + 7) * 2.2,
          rx: pseudoRandom(i + 8) * 0.3,
          ry: pseudoRandom(i + 9) * Math.PI * 2,
          rz: pseudoRandom(i + 10) * 0.3,
        });
      }

      // Inland granite boulders scattered on ridges & hills
      for (let i = 0; i < 160 && rockList.length < 92; i += 1) {
        const a = pseudoRandom(i * 43 + 9) * Math.PI * 2;
        const r = 24 + pseudoRandom(i * 61 + 13) * 80;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (!this.canPlaceNatureAt(x, z, 3.0)) continue;
        const y = this.getTerrainHeight(x, z);
        const s = 0.8 + pseudoRandom(i * 73 + 2) * 1.75;
        rockList.push({
          x,
          y: y + s * 0.28,
          z,
          sx: s * (0.9 + pseudoRandom(i + 101) * 0.5),
          sy: s * (0.55 + pseudoRandom(i + 102) * 0.55),
          sz: s * (0.9 + pseudoRandom(i + 103) * 0.45),
          rx: pseudoRandom(i + 104) * 0.5,
          ry: pseudoRandom(i + 105) * Math.PI * 2,
          rz: pseudoRandom(i + 106) * 0.5,
        });
      }

      const geo = new THREE.DodecahedronGeometry(1.0, 1);
      const mat = getPTMaterial("stoneWall", { repeatX: 1, repeatY: 1, roughness: 0.94 }, 0x676b70);
      const mesh = new THREE.InstancedMesh(geo, mat, rockList.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < rockList.length; i += 1) {
        const rk = rockList[i];
        dummy.position.set(rk.x, rk.y, rk.z);
        dummy.rotation.set(rk.rx, rk.ry, rk.rz);
        dummy.scale.set(rk.sx, rk.sy, rk.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    }

    // =========================================================================
    // RUNTIME UPDATE (Water Shader, Night Windows, Wind Grass, Grazing Sheep)
    // =========================================================================
    update(delta = 0, elapsed = 0, dayNight = null, weather = null) {
      const weatherState = weather && typeof weather.getState === "function" ? weather.getState() : weather;
      this.updateWater(elapsed, dayNight, weatherState);

      const nightFactor = dayNight && typeof dayNight.getNightFactor === "function" ? dayNight.getNightFactor() : 0;

      // Smoothly ramp warm interior window & lantern emissive glow at dusk/night
      const targetGlow = THREE.MathUtils.lerp(0.18, 1.85, smoothstep(0.15, 0.85, nightFactor));
      for (let i = 0; i < this.windowMaterials.length; i += 1) {
        this.windowMaterials[i].emissiveIntensity = targetGlow;
      }

      // Grass wind shader uniform sync
      if (this.grassWindUniforms) {
        this.grassWindUniforms.uTime.value = elapsed;
        const wind = weatherState && typeof weatherState.windStrength === "number" ? weatherState.windStrength : 0.25;
        this.grassWindUniforms.uWind.value = wind;
      }

      // Gently animate grazing sheep inside the Shepherd's Pen
      for (let i = 0; i < this.sheepList.length; i += 1) {
        const sh = this.sheepList[i];
        const a = elapsed * sh.speed + sh.phase;
        const nx = sh.originX + Math.cos(a) * sh.wanderRadius;
        const nz = sh.originZ + Math.sin(a * 0.72) * sh.wanderRadius * 0.8;
        const dx = nx - sh.group.position.x;
        const dz = nz - sh.group.position.z;

        sh.group.position.x = nx;
        sh.group.position.z = nz;
        sh.group.position.y = this.getTerrainHeight(nx, nz);

        if (dx * dx + dz * dz > 0.00001) {
          const targetYaw = Math.atan2(dx, dz);
          const diff = Math.atan2(Math.sin(targetYaw - sh.group.rotation.y), Math.cos(targetYaw - sh.group.rotation.y));
          sh.group.rotation.y += diff * Math.min(1, delta * 3.5);
        }

        // Grazing head bob
        sh.headGroup.rotation.x = 0.28 + Math.sin(elapsed * 2.4 + sh.phase) * 0.24;
      }

      // Gently animate wave bobbing (heave, pitch & roll) on Raider Longships
      for (let i = 0; i < this.raiderShips.length; i += 1) {
        const rs = this.raiderShips[i];
        const p = rs.phase;
        rs.shipGroup.position.y =
          Math.sin(elapsed * 1.25 + p) * 0.24 +
          Math.cos(elapsed * 1.85 + p * 1.3) * 0.11;
        rs.shipGroup.rotation.x = Math.sin(elapsed * 1.15 + p * 0.9) * 0.045;
        rs.shipGroup.rotation.z = Math.cos(elapsed * 1.45 + p * 1.4) * 0.065;
      }

      // Subtle flicker on self-contained decision brazier flames when visible
      for (let i = 0; i < this._dynamicGlowMeshes.length; i += 1) {
        const gm = this._dynamicGlowMeshes[i];
        const flick = 0.86 + Math.sin(elapsed * 12.2 + gm.phase) * 0.14;
        gm.outer.scale.set(
          gm.baseScale * (0.94 + Math.sin(elapsed * 15.0 + gm.phase) * 0.08),
          gm.baseScale * (0.85 + flick * 0.3),
          gm.baseScale * (0.94 + Math.cos(elapsed * 14.0 + gm.phase) * 0.08)
        );
        gm.outer.rotation.y = elapsed * 2.0 + gm.phase;
        gm.inner.scale.set(
          gm.baseScale * 0.92,
          gm.baseScale * (0.82 + flick * 0.32),
          gm.baseScale * 0.92
        );
        gm.inner.rotation.y = -elapsed * 2.5 + gm.phase;
      }
    }

    // =========================================================================
    // NAVIGATION, COLLISION, BOAT & SHELTER QUERIES
    // =========================================================================
    collidesObstacle(x, z, radius) {
      for (let i = 0; i < this.obstacles.length; i += 1) {
        const obs = this.obstacles[i];
        const local = this.toLocalRect(x, z, obs);
        const clampedX = THREE.MathUtils.clamp(local.x, -obs.width * 0.5, obs.width * 0.5);
        const clampedZ = THREE.MathUtils.clamp(local.z, -obs.depth * 0.5, obs.depth * 0.5);
        const dx = local.x - clampedX;
        const dz = local.z - clampedZ;
        if (dx * dx + dz * dz < radius * radius) {
          return true;
        }
      }
      return false;
    }

    canStandAt(x, z, radius = this.playerRadius) {
      // Keep inside island world bounds
      const maxCoord = this.worldSize * 0.49;
      if (Math.abs(x) > maxCoord || Math.abs(z) > maxCoord) {
        return false;
      }
      if (this.collidesObstacle(x, z, radius)) {
        return false;
      }
      // Walkable decks/piers/floors override water check cleanly
      for (let i = 0; i < this.walkSurfaces.length; i += 1) {
        const s = this.walkSurfaces[i];
        if (this.isInsideRect(x, z, s, (s.padding ?? this.surfacePadding) * 0.7)) {
          return true;
        }
      }
      // Block deep water
      if (this.getTerrainHeight(x, z) <= this.waterLevel + 0.16) {
        return false;
      }
      // Block sheer cliffs (walkable paths are <= 0.35; allow scrambling up to 0.92)
      return this.getSurfaceSlopeAt(x, z) <= 0.92;
    }

    findNearestStandPoint(originX, originZ, maxRadius = 10) {
      if (this.canStandAt(originX, originZ, this.playerRadius)) {
        return new THREE.Vector3(originX, this.getGroundHeightAt(originX, originZ), originZ);
      }
      for (let r = 0.8; r <= maxRadius; r += 0.8) {
        for (let s = 0; s < 24; s += 1) {
          const a = (s / 24) * Math.PI * 2;
          const x = originX + Math.cos(a) * r;
          const z = originZ + Math.sin(a) * r;
          if (this.canStandAt(x, z, this.playerRadius)) {
            return new THREE.Vector3(x, this.getGroundHeightAt(x, z), z);
          }
        }
      }
      return null;
    }

    resolvePlayerMovement(currentPos, desiredPos, radius = this.playerRadius) {
      const targetX = desiredPos.x;
      const targetZ = desiredPos.z;
      const curY = this.getGroundHeightAt(currentPos.x, currentPos.z);

      const isStepSafe = (nx, nz) => {
        if (!this.canStandAt(nx, nz, radius)) return false;
        const ny = this.getGroundHeightAt(nx, nz);
        return Math.abs(ny - curY) <= 1.35;
      };

      if (isStepSafe(targetX, targetZ)) {
        return new THREE.Vector3(targetX, this.getGroundHeightAt(targetX, targetZ), targetZ);
      }

      // Smooth axis sliding (X then Z)
      let outX = currentPos.x;
      let outZ = currentPos.z;

      if (isStepSafe(targetX, currentPos.z)) {
        outX = targetX;
      }
      if (isStepSafe(outX, targetZ)) {
        outZ = targetZ;
      }

      // If still blocked (e.g. diagonal pier edge or rotated building wall), try angled slide
      if (outX === currentPos.x && outZ === currentPos.z) {
        const dx = targetX - currentPos.x;
        const dz = targetZ - currentPos.z;
        const stepLen = Math.hypot(dx, dz);
        if (stepLen > 0.0001) {
          const baseA = Math.atan2(dz, dx);
          for (const off of [0.45, -0.45, 0.9, -0.9, 1.25, -1.25]) {
            const tx = currentPos.x + Math.cos(baseA + off) * stepLen * 0.75;
            const tz = currentPos.z + Math.sin(baseA + off) * stepLen * 0.75;
            if (isStepSafe(tx, tz)) {
              outX = tx;
              outZ = tz;
              break;
            }
          }
        }
      }

      // Rescue if somehow wedged
      if (!this.canStandAt(outX, outZ, radius * 0.85)) {
        const rescue = this.findNearestStandPoint(outX, outZ, 3.2);
        if (rescue) return rescue;
      }

      return new THREE.Vector3(outX, this.getGroundHeightAt(outX, outZ), outZ);
    }

    constrainBoatPosition(pos) {
      // Keep inside outer fjord sea radius (380m)
      const dist = Math.hypot(pos.x, pos.z);
      if (dist > this.outerSeaRadius) {
        const scale = this.outerSeaRadius / dist;
        pos.x *= scale;
        pos.z *= scale;
      }

      // Push boat smoothly outward if hull gets too close to dry land or pier
      const dirX = dist > 0.001 ? pos.x / dist : 1;
      const dirZ = dist > 0.001 ? pos.z / dist : 0;

      let attempts = 0;
      while (attempts < 32) {
        const terrainH = this.getTerrainHeight(pos.x, pos.z);
        const onPier = this.walkSurfaces.some((s) => this.isInsideRect(pos.x, pos.z, s, 2.2));
        if (terrainH <= this.waterLevel - 0.35 && !onPier) {
          break;
        }
        pos.x += dirX * 1.5;
        pos.z += dirZ * 1.5;
        attempts += 1;
      }

      pos.y = this.waterLevel + 0.25;
      return pos;
    }

    findSafeDisembarkPoint(boatPos) {
      // Check pier first if boat is moored near harbor
      if (Math.hypot(boatPos.x - this.fishingStandPoint.x, boatPos.z - this.fishingStandPoint.z) < 22) {
        return this.fishingStandPoint.clone();
      }

      const toIslandAngle = Math.atan2(-boatPos.z, -boatPos.x);
      const offsets = [0, 0.28, -0.28, 0.56, -0.56, 0.9, -0.9, 1.3, -1.3, Math.PI];

      for (let dist = 4.0; dist <= 22.0; dist += 1.2) {
        for (const off of offsets) {
          const a = toIslandAngle + off;
          const x = boatPos.x + Math.cos(a) * dist;
          const z = boatPos.z + Math.sin(a) * dist;
          if (!this.canStandAt(x, z, this.playerRadius)) continue;
          if (this.getSurfaceSlopeAt(x, z) > 0.65) continue;
          return new THREE.Vector3(x, this.getGroundHeightAt(x, z), z);
        }
      }
      return null;
    }

    isInsideShelter(pos) {
      if (!pos) return false;
      for (let i = 0; i < this.shelters.length; i += 1) {
        if (this.isInsideRect(pos.x, pos.z, this.shelters[i], 0.15)) {
          return true;
        }
      }
      return false;
    }

    isNearWarmZone(pos) {
      if (!pos) return false;
      for (let i = 0; i < this.warmZones.length; i += 1) {
        const z = this.warmZones[i];
        const dx = pos.x - z.x;
        const dz = pos.z - z.z;
        if (dx * dx + dz * dz <= z.radius * z.radius) {
          return true;
        }
      }
      return false;
    }

    // Backwards-compatible convenience helpers
    getLandHeight(x, z) {
      return this.getGroundHeightAt(x, z);
    }

    isWalkable(pos) {
      return this.canStandAt(pos.x, pos.z, this.playerRadius);
    }

    isNearHouse(pos) {
      return this.isInsideShelter(pos) || this.isNearWarmZone(pos);
    }
  }

  namespace.World = World;
})(window.VikingGame = window.VikingGame || {});
