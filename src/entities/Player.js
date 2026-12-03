(function attachPlayer(namespace) {
  const { THREE } = window;

  function createVikingShieldMesh(primaryHex, secondaryHex, scale = 1.0) {
    const group = new THREE.Group();
    const radius = 0.36 * scale;

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x676f78,
      roughness: 0.42,
      metalness: 0.72,
    });
    const bossMat = new THREE.MeshStandardMaterial({
      color: 0x87909a,
      roughness: 0.32,
      metalness: 0.82,
    });
    const woodBackMat = new THREE.MeshStandardMaterial({
      color: 0x62432b,
      roughness: 0.85,
      metalness: 0.05,
    });

    // Procedural painted shield face canvas texture
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const c1 = "#" + primaryHex.toString(16).padStart(6, "0");
    const c2 = "#" + secondaryHex.toString(16).padStart(6, "0");

    // 4-quadrant Viking spiral/swirl pattern + wood plank lines
    for (let q = 0; q < 4; q += 1) {
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.arc(64, 64, 64, (q * Math.PI) / 2, ((q + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = q % 2 === 0 ? c1 : c2;
      ctx.fill();
    }

    // Plank seam lines
    ctx.strokeStyle = "rgba(35, 22, 12, 0.35)";
    ctx.lineWidth = 2;
    for (let x = 20; x < 128; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }

    // Decorative outer painted ring
    ctx.strokeStyle = "rgba(255, 232, 180, 0.55)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();

    const faceTex = new THREE.CanvasTexture(canvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;

    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.72,
      metalness: 0.08,
    });

    // Shield disc (cylinder rotated so face points along +Z)
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.055 * scale, 18),
      [rimMat, faceMat, woodBackMat]
    );
    disc.rotation.x = Math.PI / 2;
    group.add(disc);

    // Iron rim torus
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.024 * scale, 8, 20),
      rimMat
    );
    group.add(rim);

    // Central iron boss dome
    const boss = new THREE.Mesh(
      new THREE.SphereGeometry(0.095 * scale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      bossMat
    );
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.024 * scale;
    group.add(boss);

    // Cross iron straps on face
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 1.85, 0.024 * scale, 0.014 * scale),
      rimMat
    );
    strap.position.z = 0.028 * scale;
    group.add(strap);

    return group;
  }

  class Player {
    constructor(world) {
      this.world = world;
      this.group = new THREE.Group();
      this.bodyGroup = new THREE.Group();
      this.group.add(this.bodyGroup);

      const spawn = world && world.playerSpawn ? world.playerSpawn.clone() : new THREE.Vector3();
      this.footOffset = 0;
      this.heightAboveGround = 0;
      this.verticalVelocity = 0;
      this.jumpHeld = false;
      this.collisionRadius = 0.52;

      this.role = "settler";
      this.cloakEquipped = false;

      // Scratch vectors to avoid per-frame GC allocations
      this._moveDir = new THREE.Vector3();
      this._upAxis = new THREE.Vector3(0, 1, 0);
      this._stepVec = new THREE.Vector3();
      this._desiredPos = new THREE.Vector3();

      this.yaw = 0;
      this.pitch = 0.24;
      this.moveDirection = new THREE.Vector3();
      this.velocity = new THREE.Vector3();
      this.walkCycle = 0;
      this.idleTime = 0;
      this._lastStepHalf = 0;

      // Action animation state
      this.actionState = {
        active: false,
        type: null,
        elapsed: 0,
        duration: 0.5,
      };

      this._buildMaterials();
      this._buildRig();
      this._buildTools();
      this.setRoleVisual("settler");
      this.setCloakEquipped(false);

      this.group.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      this.teleport(spawn);
    }

    _buildMaterials() {
      const pt = namespace.ProceduralTextures || null;
      const woodTex = pt && typeof pt.getTexture === "function" ? pt.getTexture("timberPlanks", 1, 1, "map") : null;

      this.materials = {
        tunic: new THREE.MeshStandardMaterial({ color: 0x3b596d, roughness: 0.88, metalness: 0.04 }),
        tunicTrim: new THREE.MeshStandardMaterial({ color: 0xb99149, roughness: 0.65, metalness: 0.25 }),
        underTunic: new THREE.MeshStandardMaterial({ color: 0xc9bfa8, roughness: 0.9, metalness: 0.02 }),
        trousers: new THREE.MeshStandardMaterial({ color: 0x46392e, roughness: 0.9, metalness: 0.02 }),
        legWrap: new THREE.MeshStandardMaterial({ color: 0x6d5a46, roughness: 0.88, metalness: 0.03 }),
        leather: new THREE.MeshStandardMaterial({ color: 0x4b2f1d, roughness: 0.78, metalness: 0.08 }),
        bootLeather: new THREE.MeshStandardMaterial({ color: 0x372215, roughness: 0.8, metalness: 0.08 }),
        fur: new THREE.MeshStandardMaterial({ color: 0x7a6550, roughness: 0.96, metalness: 0.0 }),
        cloak: new THREE.MeshStandardMaterial({ color: 0x5c362c, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide }),
        skin: new THREE.MeshStandardMaterial({ color: 0xd4a982, roughness: 0.76, metalness: 0.02 }),
        hair: new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.86, metalness: 0.04 }),
        eyeWhite: new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.4 }),
        eyePupil: new THREE.MeshStandardMaterial({ color: 0x1e2b36, roughness: 0.2 }),
        iron: new THREE.MeshStandardMaterial({ color: 0x77828d, roughness: 0.36, metalness: 0.78 }),
        darkIron: new THREE.MeshStandardMaterial({ color: 0x49515a, roughness: 0.45, metalness: 0.7 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xc89b44, roughness: 0.34, metalness: 0.72 }),
        horn: new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.52, metalness: 0.06 }),
        wood: new THREE.MeshStandardMaterial({
          color: 0x6f4b2f,
          map: woodTex || null,
          roughness: 0.84,
          metalness: 0.04,
        }),
        capWool: new THREE.MeshStandardMaterial({ color: 0x4e5c4a, roughness: 0.92, metalness: 0.02 }),
      };
    }

    _buildRig() {
      const m = this.materials;

      // === TORSO & TUNIC ===
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.32), m.tunic);
      torso.position.set(0, 1.16, 0);
      this.bodyGroup.add(torso);

      // Lower tunic skirt overlapping hips cleanly
      const tunicSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, 0.28, 10), m.tunic);
      tunicSkirt.scale.set(1.06, 1, 0.68);
      tunicSkirt.position.set(0, 0.79, 0);
      this.bodyGroup.add(tunicSkirt);

      // Decorative woven hem trim at bottom of tunic
      const skirtTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.338, 0.05, 10), m.tunicTrim);
      skirtTrim.scale.set(1.06, 1, 0.68);
      skirtTrim.position.set(0, 0.67, 0);
      this.bodyGroup.add(skirtTrim);

      // Chest cross-strap leather baldric
      const baldric = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.085, 0.35), m.leather);
      baldric.position.set(0, 1.18, 0);
      baldric.rotation.z = -0.58;
      this.bodyGroup.add(baldric);

      // Leather belt + brass buckle + side pouch
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.11, 0.36), m.leather);
      belt.position.set(0, 0.92, 0);
      this.bodyGroup.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.05), m.brass);
      buckle.position.set(0, 0.92, 0.185);
      this.bodyGroup.add(buckle);

      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.1), m.bootLeather);
      pouch.position.set(-0.27, 0.85, 0.12);
      this.bodyGroup.add(pouch);

      // Fur-trimmed shoulder mantle
      this.shoulderMantle = new THREE.Group();
      this.shoulderMantle.position.set(0, 1.44, 0);

      const mantleBase = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.42), m.fur);
      this.shoulderMantle.add(mantleBase);

      const collarFur = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 8, 14), m.fur);
      collarFur.rotation.x = Math.PI / 2;
      collarFur.position.set(0, 0.06, 0);
      this.shoulderMantle.add(collarFur);

      // Extra lush fur tufts revealed when warm cloak is equipped
      this.heavyFurCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 8, 16), m.fur);
      this.heavyFurCollar.rotation.x = Math.PI / 2;
      this.heavyFurCollar.position.set(0, 0.07, -0.02);
      this.heavyFurCollar.visible = false;
      this.shoulderMantle.add(this.heavyFurCollar);

      const claspLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.025, 10), m.brass);
      claspLeft.rotation.x = Math.PI / 2;
      claspLeft.position.set(-0.18, 0.01, 0.21);
      const claspRight = claspLeft.clone();
      claspRight.position.x = 0.18;
      this.shoulderMantle.add(claspLeft, claspRight);

      this.bodyGroup.add(this.shoulderMantle);

      // === ANIMATED TRAILING VIKING CLOAK ===
      this.cloakPivot = new THREE.Group();
      this.cloakPivot.position.set(0, 1.44, -0.17);
      this.bodyGroup.add(this.cloakPivot);

      const cloakGeom = new THREE.BoxGeometry(0.64, 0.96, 0.045);
      cloakGeom.translate(0, -0.48, -0.02);
      this.cloakMesh = new THREE.Mesh(cloakGeom, m.cloak);
      this.cloakPivot.add(this.cloakMesh);

      const cloakHem = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.055), m.fur);
      cloakHem.position.set(0, -0.94, -0.02);
      this.cloakMesh.add(cloakHem);
      this.cloakHem = cloakHem;

      // === BACK VIKING ROUND SHIELD ===
      this.backShield = createVikingShieldMesh(0x8e2c24, 0xe2d5b7, 1.0);
      this.backShield.position.set(0, 1.18, -0.25);
      this.backShield.rotation.y = Math.PI;
      this.bodyGroup.add(this.backShield);

      // === HEAD GROUP (neck pivot at y = 1.50) ===
      this.headGroup = new THREE.Group();
      this.headGroup.position.set(0, 1.5, 0);
      this.bodyGroup.add(this.headGroup);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.14, 10), m.skin);
      neck.position.set(0, 0.05, 0);
      this.headGroup.add(neck);

      // Rounded beveled head (stretched sphere + subtle jaw)
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 12), m.skin);
      cranium.scale.set(0.95, 1.08, 0.98);
      cranium.position.set(0, 0.25, 0);
      this.headGroup.add(cranium);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.085, 6), m.skin);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.24, 0.2);
      this.headGroup.add(nose);

      // Eyes & eyebrows
      for (const side of [-1, 1]) {
        const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), m.eyeWhite);
        eyeWhite.position.set(side * 0.068, 0.28, 0.175);
        this.headGroup.add(eyeWhite);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), m.eyePupil);
        pupil.position.set(side * 0.068, 0.28, 0.195);
        this.headGroup.add(pupil);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.03), m.hair);
        brow.position.set(side * 0.068, 0.322, 0.185);
        brow.rotation.z = side * -0.14;
        this.headGroup.add(brow);
      }

      // Hair back & sides
      const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.18), m.hair);
      hairBack.position.set(0, 0.24, -0.12);
      this.headGroup.add(hairBack);

      // Braided Viking Beard & Mustache
      const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.07), m.hair);
      mustache.position.set(0, 0.185, 0.185);
      this.headGroup.add(mustache);

      const beardMain = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 8), m.hair);
      beardMain.rotation.x = Math.PI;
      beardMain.scale.set(1.1, 1, 0.68);
      beardMain.position.set(0, 0.09, 0.145);
      this.headGroup.add(beardMain);

      for (const side of [-1, 1]) {
        const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.16, 6), m.hair);
        braid.position.set(side * 0.052, 0.0, 0.15);
        braid.rotation.z = side * 0.08;
        this.headGroup.add(braid);

        const bead = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), m.brass);
        bead.position.set(side * 0.056, -0.055, 0.15);
        this.headGroup.add(bead);
      }

      // === HELMET / HEADGEAR GROUP ===
      this.helmetGroup = new THREE.Group();
      this.helmetGroup.position.set(0, 0.31, 0);
      this.headGroup.add(this.helmetGroup);

      // Spangenhelm iron dome
      this.spangenhelmGroup = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        m.iron
      );
      dome.scale.set(0.98, 1.05, 1.03);
      this.spangenhelmGroup.add(dome);

      const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.218, 0.022, 8, 18), m.brass);
      browBand.rotation.x = Math.PI / 2;
      browBand.position.y = 0.015;
      this.spangenhelmGroup.add(browBand);

      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.018, 6, 14, Math.PI), m.darkIron);
      ridge.rotation.y = Math.PI / 2;
      this.spangenhelmGroup.add(ridge);

      // Nasal guard + spectacle eyeguard
      const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.025), m.iron);
      nasal.position.set(0, -0.04, 0.225);
      this.spangenhelmGroup.add(nasal);

      // Curved Viking horns (shown for warrior / horned role visual)
      this.helmetHorns = new THREE.Group();
      for (const side of [-1, 1]) {
        const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.14, 8), m.horn);
        hornBase.position.set(side * 0.23, 0.09, 0.02);
        hornBase.rotation.z = side * -1.05;
        hornBase.rotation.y = side * 0.2;
        this.helmetHorns.add(hornBase);

        const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 8), m.horn);
        hornTip.position.set(side * 0.31, 0.19, 0.05);
        hornTip.rotation.z = side * -0.35;
        hornTip.rotation.x = 0.18;
        this.helmetHorns.add(hornTip);

        const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 10), m.brass);
        hornRing.position.set(side * 0.19, 0.06, 0.01);
        hornRing.rotation.y = Math.PI / 2;
        this.helmetHorns.add(hornRing);
      }
      this.spangenhelmGroup.add(this.helmetHorns);
      this.helmetGroup.add(this.spangenhelmGroup);

      // Fur-trimmed Nordic Wool Cap (for shepherd / fisherman)
      this.furCapGroup = new THREE.Group();
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        m.capWool
      );
      capDome.scale.set(1, 1.15, 1.04);
      this.furCapGroup.add(capDome);

      const capBrim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.042, 8, 16), m.fur);
      capBrim.rotation.x = Math.PI / 2;
      capBrim.position.y = 0.015;
      this.furCapGroup.add(capBrim);
      this.furCapGroup.visible = false;
      this.helmetGroup.add(this.furCapGroup);

      // === ARMS WITH SHOULDER PIVOTS (±0.34, 1.38, 0) ===
      this.leftArmPivot = this._createArmRig(-1);
      this.leftArmPivot.position.set(-0.34, 1.38, 0);
      this.bodyGroup.add(this.leftArmPivot);

      this.rightArmPivot = this._createArmRig(1);
      this.rightArmPivot.position.set(0.34, 1.38, 0);
      this.bodyGroup.add(this.rightArmPivot);

      // Optional offhand shield attached to left forearm
      this.offhandShield = createVikingShieldMesh(0x8e2c24, 0xe2d5b7, 0.92);
      this.offhandShield.position.set(-0.11, -0.44, 0.06);
      this.offhandShield.rotation.y = -Math.PI / 2;
      this.offhandShield.visible = false;
      this.leftArmPivot.add(this.offhandShield);

      // Tool attachment group at right hand
      this.heldToolGroup = new THREE.Group();
      this.heldToolGroup.position.set(0.02, -0.57, 0.06);
      this.rightArmPivot.add(this.heldToolGroup);

      // === LEGS WITH HIP PIVOTS (±0.16, 0.78, 0) & BOOTS PARENTED TO LEGS ===
      this.leftLegPivot = this._createLegRig(-1);
      this.leftLegPivot.position.set(-0.16, 0.78, 0);
      this.bodyGroup.add(this.leftLegPivot);

      this.rightLegPivot = this._createLegRig(1);
      this.rightLegPivot.position.set(0.16, 0.78, 0);
      this.bodyGroup.add(this.rightLegPivot);

      // Compatibility aliases
      this.leftArm = this.leftArmPivot;
      this.rightArm = this.rightArmPivot;
      this.leftLeg = this.leftLegPivot;
      this.rightLeg = this.rightLegPivot;
    }

    _createArmRig(side) {
      const m = this.materials;
      const pivot = new THREE.Group();

      // Shoulder sleeve cap
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m.tunic);
      shoulder.position.set(0, -0.02, 0);
      pivot.add(shoulder);

      // Upper arm
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.3, 8), m.tunic);
      upperArm.position.set(0, -0.16, 0);
      pivot.add(upperArm);

      // Forearm with leather bracer
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.26, 8), m.underTunic);
      forearm.position.set(0, -0.41, 0.02);
      forearm.rotation.x = -0.1;
      pivot.add(forearm);

      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.066, 0.16, 8), m.leather);
      bracer.position.set(0, -0.44, 0.025);
      bracer.rotation.x = -0.1;
      pivot.add(bracer);

      // Hand
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.095), m.skin);
      hand.position.set(side * 0.005, -0.57, 0.04);
      pivot.add(hand);

      return pivot;
    }

    _createLegRig() {
      const m = this.materials;
      const pivot = new THREE.Group();

      // Upper trouser leg: y from 0 to -0.40
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.4, 8), m.trousers);
      thigh.position.set(0, -0.2, 0);
      pivot.add(thigh);

      // Lower leg wraps (winingas): y from -0.38 to -0.62
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.082, 0.24, 8), m.legWrap);
      shin.position.set(0, -0.5, 0);
      pivot.add(shin);

      // Fur boot cuff: y = -0.60
      const furCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.096, 0.07, 10), m.fur);
      furCuff.position.set(0, -0.6, 0.01);
      pivot.add(furCuff);

      // Leather boot parented directly to leg pivot: bottom at y = -0.78 (exact y = 0 in world)
      const bootAnkle = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.14, 0.2), m.bootLeather);
      bootAnkle.position.set(0, -0.69, 0.01);
      pivot.add(bootAnkle);

      const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.11, 0.31), m.bootLeather);
      bootFoot.position.set(0, -0.725, 0.055);
      pivot.add(bootFoot);

      return pivot;
    }

    _buildTools() {
      const m = this.materials;
      this.tools = {};

      // 1. Bearded Viking Axe (default / wood)
      const axe = new THREE.Group();
      const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.86, 7), m.wood);
      axeShaft.rotation.x = Math.PI / 2;
      axeShaft.position.set(0, 0, 0.26);
      axe.add(axeShaft);

      const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.16), m.iron);
      axeHead.position.set(0, -0.05, 0.62);
      axe.add(axeHead);

      const axeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.26, 0.06), m.iron);
      axeEdge.position.set(0, -0.07, 0.68);
      axe.add(axeEdge);
      this.tools.axe = axe;

      // 2. Pickaxe (mining)
      const pickaxe = new THREE.Group();
      const pickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.88, 7), m.wood);
      pickShaft.rotation.x = Math.PI / 2;
      pickShaft.position.set(0, 0, 0.28);
      pickaxe.add(pickShaft);

      const pickCross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.06), m.darkIron);
      pickCross.position.set(0, 0, 0.68);
      pickaxe.add(pickCross);

      const pickTipA = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 5), m.iron);
      pickTipA.position.set(0, -0.23, 0.66);
      pickTipA.rotation.x = Math.PI - 0.18;
      pickaxe.add(pickTipA);

      const pickTipB = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 5), m.iron);
      pickTipB.position.set(0, 0.23, 0.66);
      pickTipB.rotation.x = 0.18;
      pickaxe.add(pickTipB);
      this.tools.pickaxe = pickaxe;

      // 3. Blacksmith Hammer
      const hammer = new THREE.Group();
      const hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.62, 7), m.wood);
      hShaft.rotation.x = Math.PI / 2;
      hShaft.position.set(0, 0, 0.2);
      hammer.add(hShaft);

      const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.12), m.darkIron);
      hHead.position.set(0, 0, 0.48);
      hammer.add(hHead);
      this.tools.hammer = hammer;

      // 4. Fishing Rod / Harpoon
      const rod = new THREE.Group();
      const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.024, 1.55, 7), m.wood);
      rodShaft.rotation.x = Math.PI / 2 - 0.18;
      rodShaft.position.set(0, 0.12, 0.56);
      rod.add(rodShaft);

      const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 6), m.iron);
      spearTip.rotation.x = Math.PI / 2 - 0.18;
      spearTip.position.set(0, 0.26, 1.34);
      rod.add(spearTip);
      this.tools.rod = rod;

      // 5. Shepherd Crook
      const crook = new THREE.Group();
      const crookShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.48, 7), m.wood);
      crookShaft.rotation.x = Math.PI / 2 - 0.22;
      crookShaft.position.set(0, 0.14, 0.42);
      crook.add(crookShaft);

      const crookHook = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 12, Math.PI * 1.25), m.wood);
      crookHook.position.set(0, 0.34, 1.15);
      crookHook.rotation.y = Math.PI / 2;
      crook.add(crookHook);
      this.tools.crook = crook;

      // 6. Viking Ulfberht Sword (warrior)
      const sword = new THREE.Group();
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.2, 7), m.leather);
      grip.rotation.x = Math.PI / 2;
      grip.position.set(0, 0, 0.02);
      sword.add(grip);

      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), m.brass);
      pommel.position.set(0, 0, -0.09);
      sword.add(pommel);

      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.036), m.brass);
      guard.position.set(0, 0, 0.12);
      sword.add(guard);

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.016, 0.78), m.iron);
      blade.position.set(0, 0, 0.52);
      sword.add(blade);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 4), m.iron);
      tip.rotation.x = Math.PI / 2;
      tip.rotation.y = Math.PI / 4;
      tip.position.set(0, 0, 0.96);
      sword.add(tip);
      this.tools.sword = sword;

      for (const tool of Object.values(this.tools)) {
        tool.visible = false;
        this.heldToolGroup.add(tool);
      }
    }

    _setActiveTool(toolKey) {
      for (const [key, mesh] of Object.entries(this.tools)) {
        mesh.visible = key === toolKey;
      }
    }

    _getRoleDefaultTool(role) {
      if (role === "blacksmith") return "hammer";
      if (role === "fisherman") return "rod";
      if (role === "shepherd") return "crook";
      if (role === "warrior") return "sword";
      return "axe";
    }

    setRoleVisual(role) {
      this.role = role || "settler";

      const roleTunicColors = {
        settler: 0x3b596d,
        fisherman: 0x2e5e73,
        blacksmith: 0x5c372a,
        shepherd: 0x4b6842,
        warrior: 0x6f2320,
      };
      const tunicHex = roleTunicColors[this.role] ?? roleTunicColors.settler;
      this.materials.tunic.color.setHex(tunicHex);

      // Helmet style by role
      const useFurCap = this.role === "fisherman" || this.role === "shepherd";
      this.spangenhelmGroup.visible = !useFurCap;
      this.furCapGroup.visible = useFurCap;
      this.helmetHorns.visible = this.role === "warrior" || this.role === "settler";

      // Offhand shield equipped for warrior, strapped to back otherwise
      const useOffhandShield = this.role === "warrior";
      this.offhandShield.visible = useOffhandShield;
      this.backShield.visible = !useOffhandShield;

      if (!this.actionState.active) {
        this._setActiveTool(this._getRoleDefaultTool(this.role));
      }
    }

    setCloakEquipped(equipped) {
      this.cloakEquipped = Boolean(equipped);
      if (this.cloakEquipped) {
        this.materials.cloak.color.setHex(0x6e1f1c);
        this.materials.fur.color.setHex(0x9a846c);
        this.cloakMesh.scale.set(1.16, 1.12, 1.35);
        this.heavyFurCollar.visible = true;
      } else {
        this.materials.cloak.color.setHex(0x52392d);
        this.materials.fur.color.setHex(0x7a6550);
        this.cloakMesh.scale.set(1.0, 0.94, 1.0);
        this.heavyFurCollar.visible = false;
      }
    }

    playAction(type, duration = 0.55) {
      const validDuration = Math.max(0.2, duration || 0.55);
      this.actionState.active = true;
      this.actionState.type = type || "chop";
      this.actionState.elapsed = 0;
      this.actionState.duration = validDuration;

      // Temporarily show matching tool for the action
      if (type === "chop") this._setActiveTool("axe");
      else if (type === "mine") this._setActiveTool("pickaxe");
      else if (type === "hammer") this._setActiveTool("hammer");
      else if (type === "strike") this._setActiveTool("sword");
      else if (type === "shear") this._setActiveTool("crook");
      else if (type === "pickup" || type === "eat") this._setActiveTool(null);
    }

    isActionActive() {
      return this.actionState.active;
    }

    getForwardVector() {
      return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }

    resetVerticalMotion() {
      this.heightAboveGround = 0;
      this.verticalVelocity = 0;
    }

    teleport(position) {
      if (!position) {
        return;
      }
      this.group.position.x = position.x;
      this.group.position.z = position.z;
      this.resetVerticalMotion();
      const groundY = this.world ? this.world.getGroundHeightAt(position.x, position.z) : position.y || 0;
      this.group.position.y = groundY + this.footOffset;
    }

    setVisible(value) {
      this.group.visible = Boolean(value);
    }

    getGroundHeight() {
      return this.world ? this.world.getGroundHeightAt(this.group.position.x, this.group.position.z) : 0;
    }

    isGrounded() {
      return this.heightAboveGround <= 0.001 && this.verticalVelocity <= 0.001;
    }

    _isStandingOnWood() {
      if (!this.world) {
        return false;
      }
      if (typeof this.world.isInsideShelter === "function" && this.world.isInsideShelter(this.group.position)) {
        return true;
      }
      // Near harbor dock planks
      if (this.world.harborCenter) {
        const dx = this.group.position.x - this.world.harborCenter.x;
        const dz = this.group.position.z - this.world.harborCenter.z;
        if (dx * dx + dz * dz < 28 * 28 && this.group.position.y > 0.35 && this.group.position.y < 2.2) {
          return true;
        }
      }
      return false;
    }

    _applyActionPose(delta) {
      const state = this.actionState;
      state.elapsed += delta;
      if (state.elapsed >= state.duration) {
        state.active = false;
        state.type = null;
        this.rightArmPivot.rotation.set(0, 0, 0);
        this.leftArmPivot.rotation.set(0, 0, 0);
        this.bodyGroup.rotation.x = 0;
        this.bodyGroup.rotation.y = 0;
        this._setActiveTool(this._getRoleDefaultTool(this.role));
        return false;
      }

      const t = state.elapsed / state.duration;
      const type = state.type;

      // Reset lateral rotations before applying action
      this.rightArmPivot.rotation.y = 0;
      this.rightArmPivot.rotation.z = 0;
      this.leftArmPivot.rotation.y = 0;
      this.leftArmPivot.rotation.z = 0;

      if (type === "chop" || type === "mine" || type === "hammer") {
        // Overhead windup -> rapid downward strike -> recover
        let swingX = 0;
        let torsoLean = 0;
        if (t < 0.35) {
          const p = t / 0.35;
          swingX = THREE.MathUtils.lerp(0, -2.35, p * p);
          torsoLean = THREE.MathUtils.lerp(0, -0.14, p);
        } else if (t < 0.62) {
          const p = (t - 0.35) / 0.27;
          swingX = THREE.MathUtils.lerp(-2.35, 0.55, Math.sin(p * Math.PI * 0.5));
          torsoLean = THREE.MathUtils.lerp(-0.14, 0.22, p);
        } else {
          const p = (t - 0.62) / 0.38;
          swingX = THREE.MathUtils.lerp(0.55, 0, p);
          torsoLean = THREE.MathUtils.lerp(0.22, 0, p);
        }
        this.rightArmPivot.rotation.x = swingX;
        this.rightArmPivot.rotation.z = -0.18;
        this.leftArmPivot.rotation.x = swingX * 0.42;
        this.bodyGroup.rotation.x = torsoLean;
      } else if (type === "strike") {
        // Diagonal Viking sword slash + raised shield guard
        const slash = Math.sin(t * Math.PI);
        this.rightArmPivot.rotation.x = -1.35 * slash + (t > 0.5 ? 0.55 * (1 - t) : -0.4 * t);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(-0.95, 0.75, t);
        this.leftArmPivot.rotation.x = -0.85 * slash;
        this.leftArmPivot.rotation.y = 0.45 * slash;
        this.bodyGroup.rotation.y = THREE.MathUtils.lerp(-0.35, 0.38, t) * slash;
      } else if (type === "shear" || type === "pickup") {
        // Crouch / reach forward
        const bend = Math.sin(t * Math.PI);
        this.bodyGroup.position.y = -0.22 * bend;
        this.bodyGroup.rotation.x = 0.42 * bend;
        this.rightArmPivot.rotation.x = -0.95 * bend;
        this.leftArmPivot.rotation.x = -0.85 * bend;
        if (type === "shear") {
          this.rightArmPivot.rotation.z = Math.sin(t * Math.PI * 4) * 0.22;
        }
      } else if (type === "eat") {
        // Bring right hand up to mouth gently
        const lift = Math.sin(t * Math.PI);
        this.rightArmPivot.rotation.x = -1.65 * lift;
        this.rightArmPivot.rotation.z = 0.45 * lift;
        this.headGroup.rotation.x = 0.14 * lift;
      }

      return true;
    }

    update(delta, input, stats, audio) {
      const dt = Math.min(delta, 0.1);
      this.idleTime += dt;

      const look = input ? input.consumeLookDelta() : { x: 0, y: 0 };
      const keyboardLookX = input ? Number(input.isDown("ArrowRight")) - Number(input.isDown("ArrowLeft")) : 0;
      const keyboardLookY = input ? Number(input.isDown("ArrowDown")) - Number(input.isDown("ArrowUp")) : 0;

      this.yaw -= look.x * 0.0023;
      this.yaw -= keyboardLookX * dt * 1.75;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + look.y * 0.0017 + keyboardLookY * dt * 1.15,
        -0.45,
        0.72
      );

      const forward = input ? Number(input.isDown("KeyW")) - Number(input.isDown("KeyS")) : 0;
      const strafe = input ? Number(input.isDown("KeyA")) - Number(input.isDown("KeyD")) : 0;

      const direction = this._moveDir.set(0, 0, 0);
      if (forward !== 0 || strafe !== 0) {
        direction.set(strafe, 0, forward).normalize().applyAxisAngle(this._upAxis, this.yaw);
      }

      const moving = direction.lengthSq() > 0.0001;
      const stamina = stats ? (stats.stamina ?? stats.energy ?? 100) : 100;
      const energy = stats ? (stats.energy ?? stats.stamina ?? 100) : 100;

      const jumpPressed = Boolean(input && input.isDown("Space"));
      if (jumpPressed && !this.jumpHeld && this.isGrounded()) {
        this.verticalVelocity = 6.0;
        this.heightAboveGround = 0.02;
        if (audio && typeof audio.playFootstep === "function") {
          audio.playFootstep(this._isStandingOnWood());
        }
      }
      this.jumpHeld = jumpPressed;

      const wantSprint = Boolean(input && (input.isDown("ShiftLeft") || input.isDown("ShiftRight")));
      const sprinting = wantSprint && moving && stamina > 5;
      const exhaustedFactor = THREE.MathUtils.lerp(0.6, 1.0, THREE.MathUtils.clamp(energy / 100, 0, 1));
      const speed = (sprinting ? 6.5 : 3.65) * exhaustedFactor;

      this.velocity.copy(direction).multiplyScalar(speed);
      this._stepVec.copy(this.velocity).multiplyScalar(dt);

      let groundHeight = 0;
      if (this.world && typeof this.world.resolvePlayerMovement === "function") {
        this._desiredPos.copy(this.group.position).add(this._stepVec);
        const resolved = this.world.resolvePlayerMovement(
          this.group.position,
          this._desiredPos,
          this.collisionRadius
        );
        this.group.position.x = resolved.x;
        this.group.position.z = resolved.z;
        groundHeight = resolved.y;
      } else {
        this.group.position.add(this._stepVec);
        groundHeight = this.getGroundHeight();
      }

      const wasAirborne = !this.isGrounded();
      this.verticalVelocity -= 16.0 * dt;
      this.heightAboveGround += this.verticalVelocity * dt;
      if (this.heightAboveGround <= 0) {
        this.heightAboveGround = 0;
        if (wasAirborne && this.verticalVelocity < -2.2 && audio && typeof audio.playFootstep === "function") {
          audio.playFootstep(this._isStandingOnWood());
        }
        this.verticalVelocity = 0;
      }
      this.group.position.y = groundHeight + this.footOffset + this.heightAboveGround;

      // Smooth character facing
      if (moving) {
        const targetYaw = Math.atan2(direction.x, direction.z);
        const deltaYaw = Math.atan2(Math.sin(targetYaw - this.group.rotation.y), Math.cos(targetYaw - this.group.rotation.y));
        this.group.rotation.y += deltaYaw * Math.min(1, dt * 12);
        this.walkCycle += dt * (sprinting ? 10.2 : 6.4);
      } else {
        if (this.actionState.active) {
          const deltaYaw = Math.atan2(Math.sin(this.yaw - this.group.rotation.y), Math.cos(this.yaw - this.group.rotation.y));
          this.group.rotation.y += deltaYaw * Math.min(1, dt * 10);
        }
        this.walkCycle = THREE.MathUtils.damp(this.walkCycle, 0, 7, dt);
      }

      // Footstep SFX cadence when moving on ground
      if (moving && this.isGrounded()) {
        const stepHalf = Math.floor(this.walkCycle / Math.PI);
        if (stepHalf !== this._lastStepHalf) {
          this._lastStepHalf = stepHalf;
          if (audio && typeof audio.playFootstep === "function") {
            audio.playFootstep(this._isStandingOnWood());
          }
        }
      } else {
        this._lastStepHalf = Math.floor(this.walkCycle / Math.PI);
      }

      // Locomotion & idle animation
      const grounded = this.isGrounded();
      const strideAmp = moving ? (sprinting ? 0.72 : 0.48) : 0.0;
      const airborneFactor = grounded ? 1.0 : 0.25;
      const legSwing = Math.sin(this.walkCycle) * strideAmp * airborneFactor;
      const armSwing = Math.sin(this.walkCycle) * (strideAmp * 0.82) * airborneFactor;

      // Legs always animate naturally
      this.leftLegPivot.rotation.x = grounded ? -legSwing : 0.28;
      this.rightLegPivot.rotation.x = grounded ? legSwing : -0.22;

      // Walk bounce & idle breathing
      const walkBounce = moving && grounded ? Math.abs(Math.sin(this.walkCycle)) * (sprinting ? 0.065 : 0.036) : 0;
      const idleBreath = Math.sin(this.idleTime * 2.1) * 0.012;
      this.bodyGroup.position.y = walkBounce + idleBreath;
      this.bodyGroup.rotation.x = moving ? (sprinting ? 0.11 : 0.04) : 0;
      this.bodyGroup.rotation.y = moving ? Math.sin(this.walkCycle) * 0.06 : 0;

      // Head subtle counter-motion
      this.headGroup.rotation.x = Math.sin(this.idleTime * 1.6) * 0.025;
      this.headGroup.rotation.y = moving ? -Math.sin(this.walkCycle) * 0.04 : Math.sin(this.idleTime * 0.7) * 0.03;

      // Cloak trail sway
      const cloakLift = (moving ? (sprinting ? 0.42 : 0.22) : 0.07) + Math.sin(this.idleTime * 2.8 + this.walkCycle) * 0.06;
      this.cloakPivot.rotation.x = THREE.MathUtils.damp(this.cloakPivot.rotation.x, cloakLift, 7, dt);

      // Upper-body action animation overrides arms cleanly while active
      if (this.actionState.active) {
        this._applyActionPose(dt);
      } else {
        const idleArmSway = Math.sin(this.idleTime * 1.9) * 0.035;
        this.leftArmPivot.rotation.x = armSwing + idleArmSway;
        this.leftArmPivot.rotation.y = 0;
        this.leftArmPivot.rotation.z = this.offhandShield.visible ? 0.14 : 0.06;

        this.rightArmPivot.rotation.x = -armSwing - idleArmSway - 0.12;
        this.rightArmPivot.rotation.y = 0;
        this.rightArmPivot.rotation.z = -0.06;
      }

      this.moveDirection.copy(direction);
      return {
        moving,
        sprinting,
      };
    }
  }

  namespace.Player = Player;
})(window.VikingGame = window.VikingGame || {});
