(function attachWorldEffects(namespace) {
  const { THREE } = window;

  function makeFallbackTex(isSmoke) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (isSmoke) {
      g.addColorStop(0, "rgba(220,226,232,0.38)");
      g.addColorStop(1, "rgba(200,208,215,0)");
    } else {
      g.addColorStop(0, "rgba(255,248,220,1)");
      g.addColorStop(0.4, "rgba(255,175,75,0.5)");
      g.addColorStop(1, "rgba(255,95,20,0)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  class WorldEffects {
    constructor(scene, world) {
      this.scene = scene;
      this.world = world;
      this.root = new THREE.Group();
      this.scene.add(this.root);

      this._internalElapsed = 0;
      this._dummy = new THREE.Object3D();
      this._tmpColor = new THREE.Color();

      const PT = namespace.ProceduralTextures;
      this.glowTex = PT && PT.getTexture ? PT.getTexture("softGlow") : makeFallbackTex(false);
      this.smokeTex = PT && PT.getTexture ? PT.getTexture("smokePuff") : makeFallbackTex(true);

      this.fires = [];
      this.fireLights = [];
      this.fireCandidates = [];
      this.sparkData = [];
      this.smokePuffs = [];
      this.birds = [];
      this.shoals = [];
      this.raidBeacons = [];

      // Dynamic Forge Flame Flare state
      this.forgeFireIndex = -1;
      this.forgeFlareTarget = 0;
      this.forgeFlareCurrent = 0;

      // Pooled one-shot particle burst system (zero GC)
      this.maxBurstParticles = 260;
      this.burstPool = [];
      this.burstCursor = 0;
      this.burstMesh = null;

      this.buildFireEffects();
      this.buildFireLightPool();
      this.buildChimneySmoke();
      this.buildSeabirds();
      this.buildSeaShoals();
      this.buildSeaRaidBeacons();
      this.buildBurstSystem();
    }

    buildFireEffects() {
      const firePoints = (this.world && this.world.firePoints) || [];
      const emberGeo = new THREE.CylinderGeometry(0.46, 0.58, 0.14, 8);
      const outerFlameGeo = new THREE.ConeGeometry(0.36, 1.05, 7);
      outerFlameGeo.translate(0, 0.52, 0);
      const innerFlameGeo = new THREE.ConeGeometry(0.21, 0.72, 6);
      innerFlameGeo.translate(0, 0.36, 0);

      const emberMat = new THREE.MeshStandardMaterial({
        color: 0x3b180a,
        emissive: 0xff4c12,
        emissiveIntensity: 1.35,
        roughness: 0.9,
      });
      const outerFlameMat = new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerFlameMat = new THREE.MeshBasicMaterial({
        color: 0xffdf78,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const haloMatBase = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xff9438,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      for (let i = 0; i < firePoints.length; i += 1) {
        const pt = firePoints[i];
        const scale = pt.scale || 1.0;
        const pos = new THREE.Vector3(pt.x, pt.y, pt.z);
        const fireGroup = new THREE.Group();
        fireGroup.position.copy(pos);

        const embers = new THREE.Mesh(emberGeo, emberMat);
        embers.scale.setScalar(scale);
        embers.position.y = 0.06;

        const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
        outerFlame.scale.setScalar(scale);
        outerFlame.position.y = 0.1;

        const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
        innerFlame.scale.setScalar(scale);
        innerFlame.position.y = 0.12;

        const halo = new THREE.Sprite(haloMatBase.clone());
        halo.position.set(0, 0.72 * scale, 0);
        halo.scale.set(2.8 * scale, 2.8 * scale, 1);

        fireGroup.add(embers, outerFlame, innerFlame, halo);
        this.root.add(fireGroup);

        this.fires.push({
          pos,
          scale,
          phase: i * 1.93 + 0.4,
          outerFlame,
          innerFlame,
          halo,
          baseIntensity: pt.intensity || 1.0,
        });

        this.fireCandidates.push({ index: i, distSq: 0 });

        // 2 soft smoke puffs per fire
        for (let s = 0; s < 2; s += 1) {
          this.createSmokePuff(pos.x, pos.y + 0.9 * scale, pos.z, 0.75 * scale, 0.9 + Math.random() * 0.4, s * 0.5, 0.24);
        }

        // 5 rising ember sparks per fire
        for (let k = 0; k < 5; k += 1) {
          this.sparkData.push({
            fireIndex: i,
            flareOnly: false,
            originX: pos.x,
            originY: pos.y + 0.25 * scale,
            originZ: pos.z,
            life: Math.random(),
            speed: 0.75 + Math.random() * 0.9,
            swirlRadius: (0.14 + Math.random() * 0.28) * scale,
            swirlFreq: 2.2 + Math.random() * 3.0,
            phase: Math.random() * Math.PI * 2,
            maxHeight: (2.2 + Math.random() * 1.8) * scale,
          });
        }
      }

      // Identify the fire closest to world.forgePoint for dynamic forge flame flare
      this.forgeFireIndex = -1;
      if (this.world && this.world.forgePoint && this.fires.length > 0) {
        let bestIdx = -1;
        let bestDistSq = Infinity;
        const fp = this.world.forgePoint;
        for (let i = 0; i < this.fires.length; i += 1) {
          const f = this.fires[i];
          const dx = f.pos.x - fp.x;
          const dz = f.pos.z - fp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
        this.forgeFireIndex = bestIdx;

        // Add 6 extra high-energy forge embers that erupt when forge flare is active
        if (this.forgeFireIndex >= 0) {
          const ff = this.fires[this.forgeFireIndex];
          for (let k = 0; k < 6; k += 1) {
            this.sparkData.push({
              fireIndex: this.forgeFireIndex,
              flareOnly: true,
              originX: ff.pos.x,
              originY: ff.pos.y + 0.3 * ff.scale,
              originZ: ff.pos.z,
              life: Math.random(),
              speed: 1.25 + Math.random() * 1.15,
              swirlRadius: (0.2 + Math.random() * 0.36) * ff.scale,
              swirlFreq: 3.4 + Math.random() * 3.2,
              phase: Math.random() * Math.PI * 2,
              maxHeight: (3.2 + Math.random() * 2.2) * ff.scale,
            });
          }
        }
      }

      // Single THREE.Points draw call for ALL rising fire ember sparks
      if (this.sparkData.length > 0) {
        const sparkPos = new Float32Array(this.sparkData.length * 3);
        const sparkGeo = new THREE.BufferGeometry();
        sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));

        const sparkMat = new THREE.PointsMaterial({
          map: this.glowTex,
          color: 0xffb347,
          size: 0.26,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        });

        this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        this.sparkPoints.frustumCulled = false;
        this.root.add(this.sparkPoints);
      }
    }

    buildFireLightPool() {
      // Pool of 4 warm PointLights dynamically bound to the 4 nearest fires each frame
      for (let i = 0; i < 4; i += 1) {
        const light = new THREE.PointLight(0xff8432, 0, 22, 1.7);
        light.position.set(0, -100, 0);
        this.scene.add(light);
        this.fireLights.push(light);
      }
    }

    createSmokePuff(x, y, z, baseScale, riseSpeed, initialLife, maxOpacity) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xd8dfe6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: true,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      this.root.add(sprite);

      this.smokePuffs.push({
        sprite,
        mat,
        originX: x,
        originY: y,
        originZ: z,
        baseScale,
        riseSpeed,
        life: initialLife % 1,
        maxLife: 4.5 + Math.random() * 2.5,
        maxOpacity,
        phase: Math.random() * Math.PI * 2,
      });
    }

    buildChimneySmoke() {
      const chimneyPoints = (this.world && this.world.chimneyPoints) || [];
      for (let i = 0; i < chimneyPoints.length; i += 1) {
        const pt = chimneyPoints[i];
        const puffsPerChimney = 4;
        for (let p = 0; p < puffsPerChimney; p += 1) {
          this.createSmokePuff(
            pt.x,
            pt.y + 0.15,
            pt.z,
            1.25,
            1.15 + Math.random() * 0.45,
            p / puffsPerChimney + Math.random() * 0.12,
            0.34
          );
        }
      }
    }

    buildSeabirds() {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.7 });
      const wingTipMat = new THREE.MeshStandardMaterial({ color: 0x3a434d, roughness: 0.75 });

      const bodyGeo = new THREE.ConeGeometry(0.11, 0.62, 5);
      bodyGeo.rotateX(Math.PI / 2);

      const wingInnerGeo = new THREE.BoxGeometry(0.55, 0.035, 0.22);
      wingInnerGeo.translate(0.27, 0, 0);
      const wingOuterGeo = new THREE.BoxGeometry(0.36, 0.028, 0.16);
      wingOuterGeo.translate(0.7, 0, -0.04);

      const center = this.world && this.world.harborCenter ? this.world.harborCenter : new THREE.Vector3(60, 0, 48);

      for (let i = 0; i < 8; i += 1) {
        const bird = new THREE.Group();
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        bird.add(body);

        const leftWing = new THREE.Group();
        const lwIn = new THREE.Mesh(wingInnerGeo, bodyMat);
        const lwOut = new THREE.Mesh(wingOuterGeo, wingTipMat);
        leftWing.add(lwIn, lwOut);
        leftWing.scale.x = -1;

        const rightWing = new THREE.Group();
        const rwIn = new THREE.Mesh(wingInnerGeo, bodyMat);
        const rwOut = new THREE.Mesh(wingOuterGeo, wingTipMat);
        rightWing.add(rwIn, rwOut);

        bird.add(leftWing, rightWing);
        this.root.add(bird);

        const overCliffs = i >= 5;
        this.birds.push({
          group: bird,
          leftWing,
          rightWing,
          centerX: overCliffs ? -18 + (i - 5) * 28 : center.x - 10 + (i % 3) * 14,
          centerZ: overCliffs ? -58 + (i - 5) * 18 : center.z + 8 + ((i + 1) % 3) * 12,
          radiusX: 22 + (i % 4) * 11,
          radiusZ: 18 + ((i * 3) % 4) * 9,
          altitude: 22 + (i % 4) * 5.5,
          speed: (0.24 + (i % 3) * 0.07) * (i % 2 === 0 ? 1 : -1),
          angle: (i / 8) * Math.PI * 2,
          flapPhase: i * 1.4,
          flapSpeed: 5.8 + (i % 3) * 1.1,
        });
      }
    }

    buildSeaShoals() {
      const spots = (this.world && this.world.seaFishingSpots) || [];
      const waterY = this.world ? this.world.waterLevel : 0;

      const ringGeo = new THREE.RingGeometry(0.85, 1.18, 28);
      ringGeo.rotateX(-Math.PI / 2);

      const fishGeo = new THREE.ConeGeometry(0.14, 0.72, 6);
      fishGeo.rotateX(Math.PI / 2);
      const fishMat = new THREE.MeshStandardMaterial({
        color: 0xb8d4e6,
        metalness: 0.65,
        roughness: 0.25,
      });

      for (let i = 0; i < spots.length; i += 1) {
        const spot = spots[i];
        const shoalGroup = new THREE.Group();
        shoalGroup.position.set(spot.x, waterY + 0.12, spot.z);

        const rings = [];
        for (let r = 0; r < 3; r += 1) {
          const mat = new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xaaf5f0 : 0xffffff,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(ringGeo, mat);
          shoalGroup.add(mesh);
          rings.push({ mesh, mat, offset: r / 3 });
        }

        // Leaping fish mesh
        const fish = new THREE.Mesh(fishGeo, fishMat);
        fish.visible = false;
        shoalGroup.add(fish);

        this.root.add(shoalGroup);
        this.shoals.push({
          group: shoalGroup,
          rings,
          fish,
          phase: i * 2.1,
          jumpTimer: 1.5 + i * 1.7,
          jumpProgress: -1,
          jumpAngle: i * 1.9,
        });
      }
    }

    buildSeaRaidBeacons() {
      const spots = (this.world && this.world.seaRaidSpots) || [];
      if (spots.length === 0) return;

      const waterY = this.world ? this.world.waterLevel : 0;
      const raiderShips = (this.world && this.world.raiderShips) || [];

      const outerGeo = new THREE.ConeGeometry(0.68, 2.35, 7);
      outerGeo.translate(0, 1.15, 0);
      const innerGeo = new THREE.ConeGeometry(0.38, 1.65, 6);
      innerGeo.translate(0, 0.82, 0);

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff2f14,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffb336,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      for (let i = 0; i < spots.length; i += 1) {
        const spot = spots[i];
        const shipRec = raiderShips[i] || null;
        const off = shipRec && shipRec.brazierOffset ? shipRec.brazierOffset : new THREE.Vector3(0, 2.15, 0);
        const bx = spot.x + off.x;
        const by = waterY + off.y;
        const bz = spot.z + off.z;

        const beaconGroup = new THREE.Group();
        beaconGroup.position.set(bx, by, bz);

        const outerFlame = new THREE.Mesh(outerGeo, outerMat);
        const innerFlame = new THREE.Mesh(innerGeo, innerMat);

        // Bright crimson-orange war halo visible across the fjord
        const haloMat = new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xff451c,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Sprite(haloMat);
        halo.position.set(0, 1.45, 0);
        halo.scale.set(6.8, 6.8, 1);

        beaconGroup.add(outerFlame, innerFlame, halo);
        this.root.add(beaconGroup);

        // Tall dark-crimson/charcoal war smoke plume rising high above each raider ship
        const smokeCount = 5;
        for (let s = 0; s < smokeCount; s += 1) {
          const mat = new THREE.SpriteMaterial({
            map: this.smokeTex,
            color: s % 2 === 0 ? 0x3b2c2c : 0x5c3730,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            fog: true,
          });
          const sprite = new THREE.Sprite(mat);
          sprite.position.set(bx, by + 1.8, bz);
          this.root.add(sprite);

          this.smokePuffs.push({
            sprite,
            mat,
            originX: bx,
            originY: by + 1.65,
            originZ: bz,
            baseScale: 2.35,
            riseSpeed: 2.6 + Math.random() * 0.7,
            life: (s / smokeCount + Math.random() * 0.12) % 1,
            maxLife: 5.2 + Math.random() * 2.2,
            maxOpacity: 0.56,
            phase: Math.random() * Math.PI * 2,
          });
        }

        this.raidBeacons.push({
          group: beaconGroup,
          outerFlame,
          innerFlame,
          halo,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          shipRec,
          phase: i * 2.3 + 0.9,
        });
      }
    }

    setForgeFlare(intensity = 0) {
      this.forgeFlareTarget = THREE.MathUtils.clamp(Number(intensity) || 0, 0, 1);
    }

    buildBurstSystem() {
      const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.55,
        metalness: 0.15,
      });

      this.burstMesh = new THREE.InstancedMesh(geo, mat, this.maxBurstParticles);
      this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.burstMesh.frustumCulled = false;

      const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < this.maxBurstParticles; i += 1) {
        this.burstPool.push({
          active: false,
          x: 0,
          y: -100,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          rz: 0,
          vrx: 0,
          vry: 0,
          age: 0,
          life: 1,
          scale: 1,
          gravity: 11,
        });
        this.burstMesh.setMatrixAt(i, zeroMat);
        this.burstMesh.setColorAt(i, this._tmpColor.setHex(0xffffff));
      }
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) {
        this.burstMesh.instanceColor.needsUpdate = true;
      }

      this.root.add(this.burstMesh);
    }

    _spawnBurst(pos, config) {
      if (!pos || !this.burstMesh) return;
      const {
        count = 16,
        colors = [0xffaa33],
        speedMin = 2.0,
        speedMax = 5.5,
        upMin = 2.0,
        upMax = 5.5,
        scaleMin = 0.5,
        scaleMax = 1.15,
        lifeMin = 0.4,
        lifeMax = 0.85,
        gravity = 11.5,
        spread = 0.35,
      } = config;

      for (let i = 0; i < count; i += 1) {
        const idx = this.burstCursor;
        this.burstCursor = (this.burstCursor + 1) % this.maxBurstParticles;
        const p = this.burstPool[idx];

        const angle = Math.random() * Math.PI * 2;
        const speed = speedMin + Math.random() * (speedMax - speedMin);

        p.active = true;
        p.x = pos.x + (Math.random() - 0.5) * spread;
        p.y = pos.y + (Math.random() - 0.5) * spread * 0.5;
        p.z = pos.z + (Math.random() - 0.5) * spread;
        p.vx = Math.cos(angle) * speed;
        p.vy = upMin + Math.random() * (upMax - upMin);
        p.vz = Math.sin(angle) * speed;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.rz = Math.random() * Math.PI;
        p.vrx = (Math.random() - 0.5) * 12;
        p.vry = (Math.random() - 0.5) * 12;
        p.age = 0;
        p.life = lifeMin + Math.random() * (lifeMax - lifeMin);
        p.scale = scaleMin + Math.random() * (scaleMax - scaleMin);
        p.gravity = gravity;

        const hex = colors[i % colors.length];
        this.burstMesh.setColorAt(idx, this._tmpColor.setHex(hex));
      }

      if (this.burstMesh.instanceColor) {
        this.burstMesh.instanceColor.needsUpdate = true;
      }
    }

    burstSparks(pos) {
      this._spawnBurst(pos, {
        count: 20,
        colors: [0xfff08a, 0xffaa2b, 0xff5a1f],
        speedMin: 2.2,
        speedMax: 6.2,
        upMin: 2.4,
        upMax: 6.0,
        scaleMin: 0.32,
        scaleMax: 0.65,
        lifeMin: 0.32,
        lifeMax: 0.68,
        gravity: 13.0,
      });
    }

    burstWoodChips(pos) {
      this._spawnBurst(pos, {
        count: 16,
        colors: [0x9e7144, 0x7c5330, 0xc99c67],
        speedMin: 1.6,
        speedMax: 4.5,
        upMin: 2.2,
        upMax: 5.0,
        scaleMin: 0.55,
        scaleMax: 1.2,
        lifeMin: 0.45,
        lifeMax: 0.85,
        gravity: 12.5,
      });
    }

    burstStoneChips(pos) {
      this._spawnBurst(pos, {
        count: 16,
        colors: [0x8b8e92, 0x626569, 0xabaeb2],
        speedMin: 1.5,
        speedMax: 4.2,
        upMin: 2.0,
        upMax: 4.8,
        scaleMin: 0.5,
        scaleMax: 1.1,
        lifeMin: 0.45,
        lifeMax: 0.85,
        gravity: 15.0,
      });
    }

    burstSplash(pos) {
      this._spawnBurst(pos, {
        count: 22,
        colors: [0xeafaff, 0x8ad8e8, 0x52acc4],
        speedMin: 1.4,
        speedMax: 4.0,
        upMin: 3.0,
        upMax: 6.4,
        scaleMin: 0.45,
        scaleMax: 0.95,
        lifeMin: 0.4,
        lifeMax: 0.78,
        gravity: 12.0,
        spread: 0.6,
      });
    }

    burstGold(pos) {
      this._spawnBurst(pos, {
        count: 22,
        colors: [0xffe066, 0xffbe2e, 0xfff5b8],
        speedMin: 1.4,
        speedMax: 4.2,
        upMin: 3.2,
        upMax: 6.2,
        scaleMin: 0.42,
        scaleMax: 0.88,
        lifeMin: 0.55,
        lifeMax: 1.05,
        gravity: 8.5,
        spread: 0.5,
      });
    }

    burstRaidClash(pos) {
      this._spawnBurst(pos, {
        count: 28,
        colors: [0xd92626, 0xff6a1f, 0xffd94a, 0xf2f7ff],
        speedMin: 2.8,
        speedMax: 7.8,
        upMin: 2.4,
        upMax: 6.6,
        scaleMin: 0.38,
        scaleMax: 0.92,
        lifeMin: 0.36,
        lifeMax: 0.78,
        gravity: 13.5,
        spread: 0.75,
      });
    }

    burstCelebration(pos) {
      this._spawnBurst(pos, {
        count: 34,
        colors: [0xffe46b, 0xffbe2e, 0xfff8cc, 0xff9436],
        speedMin: 1.2,
        speedMax: 4.2,
        upMin: 5.5,
        upMax: 10.2,
        scaleMin: 0.48,
        scaleMax: 1.05,
        lifeMin: 0.85,
        lifeMax: 1.55,
        gravity: 6.8,
        spread: 0.85,
      });
    }

    update(delta = 0, elapsed = null, focusPos = null, nightFactor = 0) {
      const dt = Math.max(0, Math.min(delta, 0.25));
      this._internalElapsed += dt;
      const t = typeof elapsed === "number" ? elapsed : this._internalElapsed;
      const fx = focusPos ? focusPos.x : 0;
      const fz = focusPos ? focusPos.z : 0;

      // Smoothly damp forge flame flare (fast rise, gentle fade)
      const flareRate = this.forgeFlareTarget > this.forgeFlareCurrent ? 11.0 : 2.6;
      this.forgeFlareCurrent += (this.forgeFlareTarget - this.forgeFlareCurrent) * Math.min(1, dt * flareRate);
      if (this.forgeFlareCurrent < 0.001 && this.forgeFlareTarget === 0) {
        this.forgeFlareCurrent = 0;
      }
      const forgeFlare = this.forgeFlareCurrent;

      // 1. Animate fires & rank distances for pooled PointLights
      for (let i = 0; i < this.fires.length; i += 1) {
        const f = this.fires[i];
        const isForge = i === this.forgeFireIndex;
        const flare = isForge ? forgeFlare : 0;
        const widthBoost = 1 + flare * 0.7;
        const heightBoost = 1 + flare * 1.7;

        const flicker =
          0.84 +
          Math.sin(t * (11.4 + flare * 6.5) + f.phase) * (0.1 + flare * 0.06) +
          Math.sin(t * 19.7 + f.phase * 1.7) * 0.06;

        f.outerFlame.scale.set(
          f.scale * widthBoost * (0.92 + Math.sin(t * 14.0 + f.phase) * 0.12),
          f.scale * heightBoost * (0.88 + flicker * 0.28),
          f.scale * widthBoost * (0.92 + Math.cos(t * 13.0 + f.phase) * 0.12)
        );
        f.outerFlame.rotation.y = t * (1.8 + flare * 1.4) + f.phase;

        f.innerFlame.scale.set(
          f.scale * widthBoost * (0.85 + Math.cos(t * 17.0 + f.phase) * 0.12),
          f.scale * heightBoost * (0.82 + flicker * 0.32),
          f.scale * widthBoost * (0.85 + Math.sin(t * 16.0 + f.phase) * 0.12)
        );
        f.innerFlame.rotation.y = -t * (2.4 + flare * 1.6) + f.phase;

        const haloScale = (2.5 + flicker * 0.65) * f.scale * (1 + nightFactor * 0.28) * (1 + flare * 1.3);
        f.halo.scale.set(haloScale, haloScale, 1);
        f.halo.material.opacity = THREE.MathUtils.clamp((0.46 + nightFactor * 0.34 + flare * 0.45) * flicker, 0.2, 0.98);

        const dx = f.pos.x - fx;
        const dz = f.pos.z - fz;
        this.fireCandidates[i].index = i;
        this.fireCandidates[i].distSq = dx * dx + dz * dz;
      }

      // Bind the 4 pooled PointLights to the 4 nearest fires
      if (this.fires.length > 0) {
        this.fireCandidates.sort((a, b) => a.distSq - b.distSq);
        const lightCount = Math.min(this.fireLights.length, this.fireCandidates.length);
        for (let i = 0; i < this.fireLights.length; i += 1) {
          const light = this.fireLights[i];
          if (i >= lightCount) {
            light.intensity = 0;
            continue;
          }
          const cand = this.fireCandidates[i];
          const f = this.fires[cand.index];
          const flare = cand.index === this.forgeFireIndex ? forgeFlare : 0;
          const distFade = 1 - THREE.MathUtils.clamp((Math.sqrt(cand.distSq) - 30) / 36, 0, 1);
          const flicker =
            0.86 +
            Math.sin(t * 12.6 + f.phase) * 0.09 +
            Math.sin(t * 23.1 + f.phase * 2.1) * 0.05;

          light.position.set(f.pos.x, f.pos.y + (1.15 + flare * 0.55) * f.scale, f.pos.z);
          light.distance = 18 + f.scale * 8 + flare * 7;
          light.intensity = ((1.6 + nightFactor * 3.4) * f.baseIntensity * flicker + flare * 3.2) * distFade;
        }
      }

      // 2. Update rising fire ember sparks (single buffer)
      if (this.sparkPoints) {
        const arr = this.sparkPoints.geometry.attributes.position.array;
        for (let i = 0; i < this.sparkData.length; i += 1) {
          const s = this.sparkData[i];
          const isForgeSpark = s.fireIndex === this.forgeFireIndex;
          const flare = isForgeSpark ? forgeFlare : 0;

          if (s.flareOnly && flare < 0.04) {
            arr[i * 3] = s.originX;
            arr[i * 3 + 1] = -200;
            arr[i * 3 + 2] = s.originZ;
            continue;
          }

          s.life += dt * s.speed * 0.45 * (1 + flare * 2.2);
          if (s.life >= 1) s.life -= 1;

          const angle = t * s.swirlFreq * (1 + flare * 0.5) + s.phase;
          const swirl = s.swirlRadius * (1 + flare * 0.55) * (0.4 + s.life * 1.1);
          const maxH = s.maxHeight * (1 + flare * 1.45);
          arr[i * 3] = s.originX + Math.cos(angle) * swirl;
          arr[i * 3 + 1] = s.originY + s.life * maxH;
          arr[i * 3 + 2] = s.originZ + Math.sin(angle) * swirl;
        }
        this.sparkPoints.geometry.attributes.position.needsUpdate = true;
      }

      // 2b. Animate Sea Raid War Brazier Beacons across the fjord
      for (let i = 0; i < this.raidBeacons.length; i += 1) {
        const rb = this.raidBeacons[i];
        const shipBobY = rb.shipRec && rb.shipRec.shipGroup ? rb.shipRec.shipGroup.position.y : 0;
        rb.group.position.set(rb.baseX, rb.baseY + shipBobY, rb.baseZ);

        const flick =
          0.86 +
          Math.sin(t * 10.8 + rb.phase) * 0.12 +
          Math.cos(t * 18.4 + rb.phase * 1.5) * 0.08;
        rb.outerFlame.scale.set(
          0.95 + Math.sin(t * 13.0 + rb.phase) * 0.12,
          0.9 + flick * 0.35,
          0.95 + Math.cos(t * 12.2 + rb.phase) * 0.12
        );
        rb.outerFlame.rotation.y = t * 1.9 + rb.phase;

        rb.innerFlame.scale.set(
          0.88 + Math.cos(t * 15.5 + rb.phase) * 0.12,
          0.85 + flick * 0.38,
          0.88 + Math.sin(t * 14.5 + rb.phase) * 0.12
        );
        rb.innerFlame.rotation.y = -t * 2.5 + rb.phase;

        const hScale = (6.2 + flick * 1.6) * (1 + nightFactor * 0.38);
        rb.halo.scale.set(hScale, hScale, 1);
        rb.halo.material.opacity = THREE.MathUtils.clamp((0.68 + nightFactor * 0.28) * flick, 0.45, 0.98);
      }

      // 3. Update fire & chimney smoke puffs
      for (let i = 0; i < this.smokePuffs.length; i += 1) {
        const p = this.smokePuffs[i];
        p.life += dt / p.maxLife;
        if (p.life >= 1) p.life -= 1;

        const rise = p.life * (5.2 * p.riseSpeed);
        const windDriftX = p.life * 2.6 + Math.sin(t * 0.9 + p.phase) * 0.45 * p.life;
        const windDriftZ = p.life * 1.1 + Math.cos(t * 0.8 + p.phase) * 0.35 * p.life;

        p.sprite.position.set(p.originX + windDriftX, p.originY + rise, p.originZ + windDriftZ);
        const scale = p.baseScale * (0.55 + p.life * 2.35);
        p.sprite.scale.set(scale, scale, 1);

        const fadeIn = Math.min(1, p.life * 4.5);
        const fadeOut = Math.max(0, 1 - p.life);
        p.mat.opacity = fadeIn * fadeOut * fadeOut * p.maxOpacity;
      }

      // 4. Update circling seabirds
      for (let i = 0; i < this.birds.length; i += 1) {
        const b = this.birds[i];
        b.angle += b.speed * dt;
        const x = b.centerX + Math.cos(b.angle) * b.radiusX;
        const z = b.centerZ + Math.sin(b.angle) * b.radiusZ;
        const y = b.altitude + Math.sin(t * 0.8 + b.flapPhase) * 2.2;

        // Tangent heading along ellipse
        const vx = -Math.sin(b.angle) * b.radiusX * b.speed;
        const vz = Math.cos(b.angle) * b.radiusZ * b.speed;

        b.group.position.set(x, y, z);
        b.group.rotation.y = Math.atan2(vx, vz);
        b.group.rotation.z = -b.speed * 0.55; // Gentle banking into turns

        // Periodic flap + glide cycle
        const glideMask = Math.sin(t * 0.7 + b.flapPhase) > -0.25 ? 1.0 : 0.18;
        const flap = Math.sin(t * b.flapSpeed + b.flapPhase) * 0.52 * glideMask + 0.14;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      }

      // 5. Update sea fishing shoal ripples + leaping fish
      for (let i = 0; i < this.shoals.length; i += 1) {
        const sh = this.shoals[i];
        for (const ring of sh.rings) {
          const cycle = (t * 0.42 + ring.offset + sh.phase * 0.17) % 1;
          const sc = 0.65 + cycle * 3.1;
          ring.mesh.scale.set(sc, 1, sc);
          ring.mat.opacity = Math.sin(cycle * Math.PI) * 0.58;
        }

        if (sh.jumpProgress < 0) {
          sh.jumpTimer -= dt;
          if (sh.jumpTimer <= 0) {
            sh.jumpProgress = 0;
            sh.jumpAngle = Math.random() * Math.PI * 2;
            sh.fish.visible = true;
          }
        } else {
          sh.jumpProgress += dt * 1.15;
          if (sh.jumpProgress >= 1) {
            sh.jumpProgress = -1;
            sh.jumpTimer = 2.2 + Math.random() * 3.8;
            sh.fish.visible = false;
          } else {
            const p = sh.jumpProgress;
            const arcX = Math.cos(sh.jumpAngle) * ((p - 0.5) * 2.6);
            const arcZ = Math.sin(sh.jumpAngle) * ((p - 0.5) * 2.6);
            const arcY = Math.sin(p * Math.PI) * 1.65 - 0.15;
            sh.fish.position.set(arcX, arcY, arcZ);
            sh.fish.rotation.y = Math.atan2(Math.cos(sh.jumpAngle), Math.sin(sh.jumpAngle));
            sh.fish.rotation.x = (p - 0.5) * 1.8;
          }
        }
      }

      // 6. Update pooled burst particles
      if (this.burstMesh) {
        let dirty = false;
        for (let i = 0; i < this.maxBurstParticles; i += 1) {
          const p = this.burstPool[i];
          if (!p.active) continue;
          dirty = true;
          p.age += dt;
          if (p.age >= p.life) {
            p.active = false;
            this._dummy.position.set(0, -200, 0);
            this._dummy.scale.set(0, 0, 0);
            this._dummy.updateMatrix();
            this.burstMesh.setMatrixAt(i, this._dummy.matrix);
            continue;
          }

          p.vy -= p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.rx += p.vrx * dt;
          p.ry += p.vry * dt;

          const shrink = Math.max(0.01, 1 - p.age / p.life);
          this._dummy.position.set(p.x, p.y, p.z);
          this._dummy.rotation.set(p.rx, p.ry, p.rz);
          this._dummy.scale.setScalar(p.scale * shrink);
          this._dummy.updateMatrix();
          this.burstMesh.setMatrixAt(i, this._dummy.matrix);
        }
        if (dirty) {
          this.burstMesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }

  namespace.WorldEffects = WorldEffects;
})(window.VikingGame = window.VikingGame || {});
