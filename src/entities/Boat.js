(function attachBoat(namespace) {
  const { THREE } = window;

  function createStripedSailTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    const stripeCount = 9;
    const stripeWidth = canvas.width / stripeCount;

    for (let i = 0; i < stripeCount; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "#9c2620" : "#e6dac0";
      ctx.fillRect(i * stripeWidth, 0, stripeWidth + 1, canvas.height);
    }

    // Subtle woven linen horizontal & vertical thread texture
    ctx.fillStyle = "rgba(45, 30, 18, 0.06)";
    for (let y = 0; y < canvas.height; y += 6) {
      ctx.fillRect(0, y, canvas.width, 2);
    }
    ctx.fillStyle = "rgba(255, 250, 235, 0.05)";
    for (let x = 0; x < canvas.width; x += 8) {
      ctx.fillRect(x, 0, 2, canvas.height);
    }

    // Horizontal reefing stitch bands
    ctx.strokeStyle = "rgba(62, 42, 24, 0.32)";
    ctx.lineWidth = 4;
    for (const y of [130, 260, 390]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Leather bolt-rope border
    ctx.strokeStyle = "#4d3522";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function createGunwaleShield(colorA, colorB) {
    const group = new THREE.Group();
    const radius = 0.52;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const c1 = "#" + colorA.toString(16).padStart(6, "0");
    const c2 = "#" + colorB.toString(16).padStart(6, "0");

    // 8-wedge Viking pinwheel pattern
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.arc(64, 64, 64, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fill();
    }

    // Outer painted trim ring
    ctx.strokeStyle = "rgba(38, 24, 14, 0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(64, 64, 57, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x626b74, roughness: 0.42, metalness: 0.75 });
    const bossMat = new THREE.MeshStandardMaterial({ color: 0x86909a, roughness: 0.32, metalness: 0.82 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.86, metalness: 0.04 });

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.065, 18),
      [rimMat, faceMat, backMat]
    );
    disc.rotation.x = Math.PI / 2;
    group.add(disc);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.028, 8, 20), rimMat);
    group.add(rim);

    const boss = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      bossMat
    );
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.03;
    group.add(boss);

    return group;
  }

  function createRopeSegment(p1, p2, radius, material) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5), material);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  class Boat {
    constructor(world) {
      this.world = world;
      this.group = new THREE.Group();
      this.hullGroup = new THREE.Group();
      this.group.add(this.hullGroup);

      if (world && world.boatStart) {
        this.group.position.copy(world.boatStart);
      }

      this.speed = 0;
      this.speedMultiplier = 1.0;
      this.turnRate = 0;
      this.waveTime = Math.random() * 10;
      this.occupant = null;
      this.deckOffset = new THREE.Vector3(0, 0.84, -1.6);

      // Reusable scratch vectors
      this._forward = new THREE.Vector3();
      this._upAxis = new THREE.Vector3(0, 1, 0);

      this._buildMaterials();
      this._buildClinkerHull();
      this._buildDragonProwAndTail();
      this._buildMastAndSail();
      this._buildShieldsAndOars();
      this._buildBowLantern();
      this._buildWaterWake();

      this.group.traverse((child) => {
        if (child.isMesh && !child.userData.noShadow) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      this.group.rotation.y = -0.62;
      if (this.world && typeof this.world.constrainBoatPosition === "function") {
        this.world.constrainBoatPosition(this.group.position);
      }
      this.group.position.y = 0.24;
    }

    // Parametric hull contour helpers (u in [-1 (stern z=-7.6), +1 (bow z=+7.8)])
    _zAt(u) {
      return 0.1 + u * 7.7;
    }

    _halfBeamAt(u) {
      const clamped = THREE.MathUtils.clamp(u, -1, 1);
      return 2.28 * Math.pow(Math.max(0, 1 - clamped * clamped), 0.72);
    }

    _sheerYAt(u) {
      const a = Math.abs(THREE.MathUtils.clamp(u, -1, 1));
      return 1.38 + Math.pow(a, 2.35) * 1.18;
    }

    _keelYAt(u) {
      const a = Math.abs(THREE.MathUtils.clamp(u, -1, 1));
      return -0.22 + Math.pow(a, 3.0) * 1.12;
    }

    _buildMaterials() {
      const pt = namespace.ProceduralTextures;
      const usePT = Boolean(pt && typeof pt.getMaterial === "function");

      const safeMat = (name, opts, fallbackParams) => {
        if (usePT) {
          try {
            return pt.getMaterial(name, opts);
          } catch (_) {
            // Fall through to standard PBR material
          }
        }
        return new THREE.MeshStandardMaterial(fallbackParams);
      };

      this.materials = {
        hullOak: safeMat(
          "timberPlanks",
          { repeatX: 3, repeatY: 2, color: 0xb68a62, side: THREE.DoubleSide },
          { color: 0x6c472c, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide }
        ),
        deckPine: safeMat(
          "timberPlanks",
          { repeatX: 2, repeatY: 1, color: 0xd4ad82 },
          { color: 0x8c643e, roughness: 0.85, metalness: 0.04 }
        ),
        tarredTrim: safeMat(
          "darkLogs",
          { repeatX: 2, repeatY: 1, color: 0x9b7a62 },
          { color: 0x3b2618, roughness: 0.78, metalness: 0.08 }
        ),
        carvedGold: new THREE.MeshStandardMaterial({
          color: 0xc99a3f,
          roughness: 0.36,
          metalness: 0.72,
        }),
        iron: safeMat(
          "ironMetal",
          { repeatX: 1, repeatY: 1 },
          { color: 0x5c646d, roughness: 0.44, metalness: 0.76 }
        ),
        rope: new THREE.MeshStandardMaterial({
          color: 0xb1996b,
          roughness: 0.92,
          metalness: 0.02,
        }),
        ivory: new THREE.MeshStandardMaterial({
          color: 0xebe2cc,
          roughness: 0.45,
          metalness: 0.05,
        }),
        sail: safeMat(
          "sailCloth",
          { repeatX: 1, repeatY: 1, side: THREE.DoubleSide },
          { map: createStripedSailTexture(), roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide }
        ),
        pennant: new THREE.MeshStandardMaterial({
          color: 0xb82622,
          roughness: 0.8,
          side: THREE.DoubleSide,
        }),
        lanternGlow: new THREE.MeshStandardMaterial({
          color: 0xffd780,
          emissive: 0xffa430,
          emissiveIntensity: 1.6,
          roughness: 0.2,
        }),
      };
    }

    _buildClinkerHull() {
      const m = this.materials;
      const uSegments = 26;
      const strakeSteps = 6; // Keel -> lower bilge -> mid strakes -> gunwale

      const positions = [];
      const uvs = [];
      const indices = [];

      // Profile curve from port gunwale (-1) -> keel (0) -> starboard gunwale (+1)
      const cols = strakeSteps * 2 + 1;

      for (let iu = 0; iu <= uSegments; iu += 1) {
        const u = -1 + (2 * iu) / uSegments;
        const z = this._zAt(u);
        const halfB = this._halfBeamAt(u);
        const sheerY = this._sheerYAt(u);
        const keelY = this._keelYAt(u);

        for (let ic = 0; ic < cols; ic += 1) {
          const s = (ic - strakeSteps) / strakeSteps; // -1..+1
          const absS = Math.abs(s);
          const sign = s < 0 ? -1 : s > 0 ? 1 : 0;

          // Authentic Viking clinker cross-section flare with subtle lapstrake ledges
          const widthFrac = Math.pow(absS, 0.74);
          const clinkerStep = absS > 0.1 && absS < 0.98 ? ((ic % 2 === 0 ? 0.032 : -0.012) * Math.min(1, halfB)) : 0;
          const x = sign * (halfB * widthFrac + clinkerStep);
          const yFrac = Math.pow(absS, 1.55);
          const y = THREE.MathUtils.lerp(keelY, sheerY, yFrac);

          positions.push(x, y, z);
          uvs.push(iu / uSegments * 4, ic / (cols - 1));
        }
      }

      for (let iu = 0; iu < uSegments; iu += 1) {
        for (let ic = 0; ic < cols - 1; ic += 1) {
          const a = iu * cols + ic;
          const b = a + 1;
          const c = (iu + 1) * cols + ic;
          const d = c + 1;
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }

      const hullGeom = new THREE.BufferGeometry();
      hullGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      hullGeom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      hullGeom.setIndex(indices);
      hullGeom.computeVertexNormals();

      const hullMesh = new THREE.Mesh(hullGeom, m.hullOak);
      this.hullGroup.add(hullMesh);

      // Exterior dark-tarred keel beam & sheer gunwale strake rails
      for (let iu = 0; iu < uSegments; iu += 1) {
        const u0 = -1 + (2 * iu) / uSegments;
        const u1 = -1 + (2 * (iu + 1)) / uSegments;
        const z0 = this._zAt(u0);
        const z1 = this._zAt(u1);

        // Keel timber
        const k0 = new THREE.Vector3(0, this._keelYAt(u0) - 0.06, z0);
        const k1 = new THREE.Vector3(0, this._keelYAt(u1) - 0.06, z1);
        this.hullGroup.add(createRopeSegment(k0, k1, 0.11, m.tarredTrim));

        // Port & Starboard gunwale cap rails
        for (const side of [-1, 1]) {
          const g0 = new THREE.Vector3(side * this._halfBeamAt(u0), this._sheerYAt(u0) + 0.03, z0);
          const g1 = new THREE.Vector3(side * this._halfBeamAt(u1), this._sheerYAt(u1) + 0.03, z1);
          this.hullGroup.add(createRopeSegment(g0, g1, 0.095, m.tarredTrim));
        }
      }

      // Contoured planked deck strips inside hull (y = 0.72)
      const deckY = 0.72;
      const deckStrips = 14;
      for (let i = 0; i < deckStrips; i += 1) {
        const u = -0.78 + (1.56 * (i + 0.5)) / deckStrips;
        const z = this._zAt(u);
        const w = Math.max(0.4, this._halfBeamAt(u) * 1.66);
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.92), m.deckPine);
        plank.position.set(0, deckY, z);
        this.hullGroup.add(plank);
      }

      // Curved internal structural ribs & cross-thwart rowing benches
      const benchUs = [-0.56, -0.32, -0.08, 0.24, 0.48];
      for (const u of benchUs) {
        const z = this._zAt(u);
        const w = this._halfBeamAt(u) * 1.88;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.34), m.tarredTrim);
        bench.position.set(0, 1.12, z);
        this.hullGroup.add(bench);

        // Rib post on both sides
        for (const side of [-1, 1]) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.12), m.tarredTrim);
          rib.position.set(side * (w * 0.44), 1.0, z);
          rib.rotation.z = side * -0.26;
          this.hullGroup.add(rib);
        }
      }

      // Mast partner block (keelson)
      const mastBlock = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.35), m.tarredTrim);
      mastBlock.position.set(0, 0.86, 0.55);
      this.hullGroup.add(mastBlock);
    }

    _buildDragonProwAndTail() {
      const m = this.materials;

      // === SYMMETRICAL UPSWEPT CARVED DRAGON-HEAD PROW (x = 0, bow at z = +7.8) ===
      const prowGroup = new THREE.Group();
      this.hullGroup.add(prowGroup);

      // Sweeping curved stempost neck rising from hull bow (z = 6.7 -> 7.8)
      const neckPts = [
        new THREE.Vector3(0, 1.65, 6.7),
        new THREE.Vector3(0, 2.35, 7.35),
        new THREE.Vector3(0, 3.15, 7.75),
        new THREE.Vector3(0, 3.85, 7.8),
        new THREE.Vector3(0, 4.28, 7.62),
      ];
      for (let i = 0; i < neckPts.length - 1; i += 1) {
        const seg = createRopeSegment(neckPts[i], neckPts[i + 1], 0.19 - i * 0.02, m.tarredTrim);
        prowGroup.add(seg);

        // Carved golden crest ridge plates along neck
        const mid = new THREE.Vector3().addVectors(neckPts[i], neckPts[i + 1]).multiplyScalar(0.5);
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.24), m.carvedGold);
        crest.position.set(0, mid.y + 0.04, mid.z - 0.18);
        crest.rotation.x = 0.45;
        prowGroup.add(crest);
      }

      // Carved Dragon Head centered cleanly at x = 0, z = +7.8
      const head = new THREE.Group();
      head.position.set(0, 4.35, 7.82);
      prowGroup.add(head);

      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.62), m.tarredTrim);
      head.add(skull);

      const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.56), m.tarredTrim);
      upperSnout.position.set(0, 0.06, 0.48);
      head.add(upperSnout);

      const noseRidge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.42), m.carvedGold);
      noseRidge.position.set(0, 0.18, 0.42);
      head.add(noseRidge);

      const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.48), m.tarredTrim);
      lowerJaw.position.set(0, -0.18, 0.42);
      lowerJaw.rotation.x = 0.28;
      head.add(lowerJaw);

      // Ivory fangs & golden eyes & swept horns
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), m.ivory);
        fang.rotation.x = Math.PI;
        fang.position.set(side * 0.11, -0.06, 0.64);
        head.add(fang);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), m.carvedGold);
        eye.position.set(side * 0.21, 0.08, 0.16);
        head.add(eye);

        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.48, 6), m.carvedGold);
        horn.position.set(side * 0.19, 0.28, -0.26);
        horn.rotation.x = -0.82;
        horn.rotation.z = side * -0.22;
        head.add(horn);
      }

      // === SYMMETRICAL COILED DRAGON TAIL AT STERN (x = 0, z = -7.6) ===
      const tailGroup = new THREE.Group();
      this.hullGroup.add(tailGroup);

      const tailPts = [
        new THREE.Vector3(0, 1.55, -6.55),
        new THREE.Vector3(0, 2.25, -7.25),
        new THREE.Vector3(0, 3.05, -7.6),
        new THREE.Vector3(0, 3.68, -7.52),
        new THREE.Vector3(0, 3.92, -7.12),
        new THREE.Vector3(0, 3.62, -6.82),
        new THREE.Vector3(0, 3.28, -7.02),
      ];
      for (let i = 0; i < tailPts.length - 1; i += 1) {
        const seg = createRopeSegment(tailPts[i], tailPts[i + 1], 0.18 - i * 0.02, m.tarredTrim);
        tailGroup.add(seg);
      }

      const tailSpiral = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 16), m.carvedGold);
      tailSpiral.position.set(0, 3.56, -7.12);
      tailSpiral.rotation.y = Math.PI / 2;
      tailGroup.add(tailSpiral);
    }

    _buildMastAndSail() {
      const m = this.materials;
      const mastZ = 0.55;

      // Tall central oak mast
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 7.6, 10), m.tarredTrim);
      mast.position.set(0, 4.5, mastZ);
      this.hullGroup.add(mast);

      // Masthead finial
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), m.carvedGold);
      finial.position.set(0, 8.38, mastZ);
      this.hullGroup.add(finial);

      // Wind pennant at masthead (turns gold & larger with sail upgrade!)
      this.pennant = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.36, 6, 1), m.pennant);
      this.pennant.position.set(0, 8.12, mastZ - 0.8);
      this.pennant.rotation.y = Math.PI / 2;
      this.hullGroup.add(this.pennant);

      // Properly aligned horizontal yard along X-axis
      const yardY = 6.72;
      const yardZ = mastZ + 0.2;
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 5.7, 8), m.tarredTrim);
      yard.rotation.z = Math.PI / 2;
      yard.position.set(0, yardY, yardZ);
      this.hullGroup.add(yard);

      // Billowing red-and-cream striped Viking square sail
      const sailGeom = new THREE.PlaneGeometry(5.1, 4.1, 14, 10);
      this.sailBasePositions = new Float32Array(sailGeom.attributes.position.array);
      this.sailMesh = new THREE.Mesh(sailGeom, m.sail);
      this.sailMesh.position.set(0, yardY - 2.1, yardZ + 0.05);
      this.hullGroup.add(this.sailMesh);

      // Standing & running rigging ropes
      const mastTop = new THREE.Vector3(0, 7.95, mastZ);
      const forestayEnd = new THREE.Vector3(0, 2.45, 7.2);
      const backstayEnd = new THREE.Vector3(0, 2.35, -7.1);
      this.hullGroup.add(createRopeSegment(mastTop, forestayEnd, 0.024, m.rope));
      this.hullGroup.add(createRopeSegment(mastTop, backstayEnd, 0.024, m.rope));

      // Port & Starboard shrouds + yard braces
      for (const side of [-1, 1]) {
        const shroudBaseA = new THREE.Vector3(side * this._halfBeamAt(0.15), this._sheerYAt(0.15), this._zAt(0.15));
        const shroudBaseB = new THREE.Vector3(side * this._halfBeamAt(-0.12), this._sheerYAt(-0.12), this._zAt(-0.12));
        this.hullGroup.add(createRopeSegment(mastTop, shroudBaseA, 0.022, m.rope));
        this.hullGroup.add(createRopeSegment(mastTop, shroudBaseB, 0.022, m.rope));

        const yardTip = new THREE.Vector3(side * 2.68, yardY, yardZ);
        const braceAnchor = new THREE.Vector3(side * this._halfBeamAt(-0.48), this._sheerYAt(-0.48), this._zAt(-0.48));
        this.hullGroup.add(createRopeSegment(yardTip, braceAnchor, 0.018, m.rope));
      }
    }

    _buildShieldsAndOars() {
      const m = this.materials;

      // 6 Painted Round Viking Shields (3 port, 3 starboard) mounted along gunwales
      const shieldConfigs = [
        { u: -0.32, c1: 0x9b2420, c2: 0xe6d8ba },
        { u: 0.04, c1: 0x244a6e, c2: 0xd9b24c },
        { u: 0.38, c1: 0x355c39, c2: 0xe2cfa0 },
      ];

      for (const cfg of shieldConfigs) {
        const z = this._zAt(cfg.u);
        const y = this._sheerYAt(cfg.u) + 0.04;
        const halfB = this._halfBeamAt(cfg.u);

        for (const side of [-1, 1]) {
          const shield = createGunwaleShield(cfg.c1, cfg.c2);
          shield.position.set(side * (halfB + 0.08), y, z);
          shield.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          this.hullGroup.add(shield);
        }
      }

      // Starboard steering oar (styri) on right-rear quarter (-X when facing +Z bow)
      const rudderGroup = new THREE.Group();
      const rudderU = -0.58;
      rudderGroup.position.set(-(this._halfBeamAt(rudderU) + 0.14), this._sheerYAt(rudderU) - 0.1, this._zAt(rudderU));

      const rudderShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.75, 8), m.tarredTrim);
      rudderShaft.position.set(0, -0.75, -0.32);
      rudderShaft.rotation.x = 0.42;
      rudderGroup.add(rudderShaft);

      const rudderBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.42), m.hullOak);
      rudderBlade.position.set(0, -1.45, -0.68);
      rudderBlade.rotation.x = 0.42;
      rudderGroup.add(rudderBlade);

      const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.95, 7), m.deckPine);
      tiller.rotation.z = Math.PI / 2;
      tiller.position.set(0.45, 0.32, 0.06);
      rudderGroup.add(tiller);

      this.rudderGroup = rudderGroup;
      this.hullGroup.add(rudderGroup);

      // Stowed wooden oars along the port & starboard benches
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i += 1) {
          const oar = new THREE.Group();
          const loom = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 3.8, 6), m.deckPine);
          loom.rotation.x = Math.PI / 2;
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.82), m.deckPine);
          blade.position.z = -1.95;
          oar.add(loom, blade);
          oar.position.set(side * (1.42 - i * 0.14), 1.2 + i * 0.05, -0.4 + i * 0.6);
          oar.rotation.y = side * -0.05;
          this.hullGroup.add(oar);
        }
      }
    }

    _buildBowLantern() {
      const m = this.materials;
      const lanternGroup = new THREE.Group();
      lanternGroup.position.set(0, 2.68, 7.02);

      // Bracket arm
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 5), m.iron);
      chain.position.y = 0.24;
      lanternGroup.add(chain);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 6), m.iron);
      cap.position.y = 0.06;
      lanternGroup.add(cap);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.26, 6), m.lanternGlow);
      core.position.y = -0.1;
      core.userData.noShadow = true;
      lanternGroup.add(core);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.06, 6), m.iron);
      base.position.y = -0.25;
      lanternGroup.add(base);

      // Soft warm glow light
      this.bowLight = new THREE.PointLight(0xffb454, 1.35, 11, 1.8);
      this.bowLight.position.set(0, -0.1, 0.15);
      lanternGroup.add(this.bowLight);

      this.bowLantern = lanternGroup;
      this.hullGroup.add(lanternGroup);
    }

    _buildWaterWake() {
      this.wakeGroup = new THREE.Group();
      this.group.add(this.wakeGroup);

      const wakeMat = new THREE.MeshBasicMaterial({
        color: 0xe6f4fb,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.wakeMaterial = wakeMat;

      // V-shaped trailing foam ribbons behind stern
      this.wakeStrips = [];
      for (const side of [-1, 1]) {
        const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 5.8), wakeMat);
        ribbon.rotation.x = -Math.PI / 2;
        ribbon.rotation.z = side * 0.22;
        ribbon.position.set(side * 1.15, 0.06, -9.8);
        ribbon.userData.noShadow = true;
        this.wakeGroup.add(ribbon);
        this.wakeStrips.push(ribbon);
      }

      // Central stern churn foam
      this.centerWake = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 4.6), wakeMat);
      this.centerWake.rotation.x = -Math.PI / 2;
      this.centerWake.position.set(0, 0.05, -9.2);
      this.centerWake.userData.noShadow = true;
      this.wakeGroup.add(this.centerWake);

      // Bow spray foam
      this.bowSpray = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), wakeMat);
      this.bowSpray.rotation.x = -Math.PI / 2;
      this.bowSpray.position.set(0, 0.07, 7.1);
      this.bowSpray.userData.noShadow = true;
      this.wakeGroup.add(this.bowSpray);
    }

    _updateSailBillow() {
      if (!this.sailMesh || !this.sailBasePositions) {
        return;
      }
      const posAttr = this.sailMesh.geometry.attributes.position;
      const base = this.sailBasePositions;
      const speedRatio = THREE.MathUtils.clamp(Math.abs(this.speed) / (6.6 * this.speedMultiplier), 0, 1.3);
      const belly = 0.28 + speedRatio * 0.92;
      const t = this.waveTime;

      for (let i = 0; i < posAttr.count; i += 1) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];

        // Normalized coordinates across sail (-1..1)
        const nx = bx / 2.55;
        const ny = by / 2.05;

        // Top edge fixed to yard (ny = +1 -> 0 bulge), strongest belly in center-lower sail
        const topPin = THREE.MathUtils.clamp((1 - ny) * 0.65, 0, 1);
        const edgeArch = Math.max(0, 1 - nx * nx * 0.82) * Math.sin(topPin * Math.PI * 0.85);
        const flutter = Math.sin(t * 4.2 + nx * 2.4 + ny * 1.8) * (0.045 + speedRatio * 0.05) * topPin;

        posAttr.setZ(i, edgeArch * belly + flutter);
      }
      posAttr.needsUpdate = true;
      this.sailMesh.geometry.computeVertexNormals();

      // Pennant flutter
      if (this.pennant) {
        this.pennant.rotation.y = Math.PI / 2 + Math.sin(t * 5.5) * 0.14;
      }
    }

    setSpeedUpgrade(mult) {
      this.speedMultiplier = Math.max(0.5, Number(mult) || 1.0);
      if (this.pennant && this.materials && this.materials.pennant) {
        if (this.speedMultiplier > 1.05) {
          this.materials.pennant.color.setHex(0xe5b33d);
          this.pennant.scale.set(1.3, 1.25, 1);
        } else {
          this.materials.pennant.color.setHex(0xb82622);
          this.pennant.scale.set(1, 1, 1);
        }
      }
    }

    update(delta, input, elapsed) {
      const dt = Math.min(delta || 0.016, 0.1);
      this.waveTime += dt;

      const moveInput = input ? Number(input.isDown("KeyW")) - Number(input.isDown("KeyS")) : 0;
      const turnInput = input ? Number(input.isDown("KeyD")) - Number(input.isDown("KeyA")) : 0;

      const maxForwardSpeed = 6.8 * this.speedMultiplier;
      const targetSpeed = moveInput >= 0 ? moveInput * maxForwardSpeed : moveInput * (maxForwardSpeed * 0.52);

      this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 2.3, dt);
      this.turnRate = THREE.MathUtils.damp(this.turnRate, turnInput, 4.5, dt);
      this.group.rotation.y -= this.turnRate * dt * 0.78;

      this._forward.set(0, 0, 1).applyAxisAngle(this._upAxis, this.group.rotation.y);
      this.group.position.addScaledVector(this._forward, this.speed * dt);
      if (this.world && typeof this.world.constrainBoatPosition === "function") {
        this.world.constrainBoatPosition(this.group.position);
      }

      // Live ocean wave bobbing (heave, pitch, roll + gentle turn banking)
      const wt = this.waveTime;
      const heave = Math.sin(wt * 1.45) * 0.095 + Math.cos(wt * 0.85) * 0.045;
      const pitch = Math.sin(wt * 1.2 + 0.6) * 0.032 - (this.speed / maxForwardSpeed) * 0.025;
      const roll = Math.cos(wt * 1.55) * 0.042 + this.turnRate * 0.065;

      this.group.position.y = 0.24 + heave;
      this.hullGroup.rotation.x = pitch;
      this.hullGroup.rotation.z = roll;

      // Subtle lantern sway & flicker
      if (this.bowLantern) {
        this.bowLantern.rotation.z = -roll * 1.3 + Math.sin(wt * 2.6) * 0.05;
        if (this.bowLight) {
          this.bowLight.intensity = 1.25 + Math.sin(wt * 7.5) * 0.18;
        }
      }

      // Steering oar subtle turn deflection
      if (this.rudderGroup) {
        this.rudderGroup.rotation.y = this.turnRate * 0.35;
      }

      // Dynamic sail billow
      this._updateSailBillow();

      // Animated water wake scaled by speed
      const speedAbs = Math.abs(this.speed);
      const wakeStrength = THREE.MathUtils.clamp((speedAbs - 0.35) / 5.5, 0, 1);
      if (this.wakeMaterial) {
        this.wakeMaterial.opacity = wakeStrength * (0.44 + Math.sin(wt * 6.0) * 0.06);
      }
      if (this.wakeGroup) {
        this.wakeGroup.visible = wakeStrength > 0.02;
        const stretch = 0.55 + wakeStrength * 1.05;
        for (const strip of this.wakeStrips) {
          strip.scale.set(0.75 + wakeStrength * 0.5, stretch, 1);
        }
        this.centerWake.scale.set(0.8 + wakeStrength * 0.4, stretch, 1);
        this.bowSpray.scale.set(0.7 + wakeStrength * 0.6, 0.6 + wakeStrength * 0.8, 1);
      }
    }

    getDeckPosition() {
      this.group.updateMatrixWorld(true);
      return this.hullGroup.localToWorld(this.deckOffset.clone());
    }

    board(player) {
      this.occupant = player;
    }

    leave() {
      this.occupant = null;
    }
  }

  namespace.Boat = Boat;
})(window.VikingGame = window.VikingGame || {});
