(function attachVillager(namespace) {
  const { THREE } = window;

  const FEMALE_NAMES = new Set([
    "Inga",
    "Runa",
    "Eydis",
    "Astrid",
    "Svanhild",
    "Freya",
    "Sigrid",
    "Helga",
    "Yrsa",
    "Lagertha",
  ]);

  const DEFAULT_ACCESSORIES = {
    Inga: "staff",
    Torsten: "hammer",
    Runa: "bucket",
    Eydis: "basket",
    Halfdan: "axe",
    Leif: "spear",
    Astrid: "basket",
    Svanhild: "staff",
  };

  class Villager {
    constructor(world, spec) {
      this.world = world;
      this.spec = spec || { name: "Villager", colors: {}, schedule: [] };
      this.group = new THREE.Group();
      this.bodyGroup = new THREE.Group();
      this.group.add(this.bodyGroup);

      this.speed = spec.speed ?? 2.2;
      this.radius = 0.42;
      this.walkCycle = Math.random() * Math.PI * 2;
      this.idleTime = Math.random() * 10;
      this.yaw = 0;

      // Reusable scratch vectors (zero per-frame allocations)
      this._toTarget = new THREE.Vector3();
      this._step = new THREE.Vector3();

      this.gender = spec.gender || (FEMALE_NAMES.has(spec.name) ? "female" : "male");
      this.build = spec.build || (this.gender === "female" ? "slender" : "broad");
      this.hasBeard = spec.beard !== undefined ? Boolean(spec.beard) : this.gender === "male";
      this.hasHelmet = Boolean(spec.helmet);
      this.accessoryType = spec.accessory !== undefined
        ? spec.accessory
        : (DEFAULT_ACCESSORIES[spec.name] || "none");

      this._buildMaterials();
      this._buildRig();
      this._buildQuestIndicator();

      this.group.traverse((child) => {
        if (child.isMesh && !child.userData.noShadow) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      const firstSchedule = this.spec.schedule && this.spec.schedule[0];
      const spawn = firstSchedule && firstSchedule.target
        ? firstSchedule.target
        : (world && world.villageCenter ? world.villageCenter : new THREE.Vector3());
      const groundY = world ? world.getGroundHeightAt(spawn.x, spawn.z) : 0;
      this.group.position.set(spawn.x, groundY, spawn.z);
    }

    _buildMaterials() {
      const colors = this.spec.colors || {};
      this.materials = {
        tunic: new THREE.MeshStandardMaterial({
          color: colors.tunic ?? 0x5c6b5a,
          roughness: 0.88,
          metalness: 0.03,
        }),
        trim: new THREE.MeshStandardMaterial({
          color: colors.trim ?? 0x3b2f24,
          roughness: 0.84,
          metalness: 0.05,
        }),
        apron: new THREE.MeshStandardMaterial({
          color: colors.apron ?? 0xb8a789,
          roughness: 0.9,
          metalness: 0.02,
        }),
        skin: new THREE.MeshStandardMaterial({
          color: colors.skin ?? 0xd0a47d,
          roughness: 0.78,
          metalness: 0.02,
        }),
        hair: new THREE.MeshStandardMaterial({
          color: colors.hair ?? 0x5d3d22,
          roughness: 0.86,
          metalness: 0.04,
        }),
        boot: new THREE.MeshStandardMaterial({
          color: 0x3a2417,
          roughness: 0.82,
          metalness: 0.06,
        }),
        fur: new THREE.MeshStandardMaterial({
          color: 0x796652,
          roughness: 0.95,
          metalness: 0.0,
        }),
        iron: new THREE.MeshStandardMaterial({
          color: 0x737d87,
          roughness: 0.4,
          metalness: 0.75,
        }),
        brass: new THREE.MeshStandardMaterial({
          color: 0xc89e48,
          roughness: 0.36,
          metalness: 0.7,
        }),
        wood: new THREE.MeshStandardMaterial({
          color: 0x724e31,
          roughness: 0.85,
          metalness: 0.04,
        }),
        wicker: new THREE.MeshStandardMaterial({
          color: 0xa6834b,
          roughness: 0.92,
          metalness: 0.02,
        }),
        eye: new THREE.MeshStandardMaterial({
          color: 0x1e252b,
          roughness: 0.3,
        }),
      };
    }

    _buildRig() {
      const m = this.materials;
      const widthScale = this.build === "broad" ? 1.08 : this.build === "stout" ? 1.15 : 0.92;
      const heightScale = this.build === "tall" ? 1.06 : this.gender === "female" ? 0.96 : 1.0;
      this.bodyGroup.scale.set(1, heightScale, 1);

      const torsoWidth = 0.52 * widthScale;
      const shoulderX = 0.31 * widthScale;

      // Torso
      const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth, 0.58, 0.3), m.tunic);
      torso.position.set(0, 1.14, 0);
      this.bodyGroup.add(torso);

      // Lower tunic / dress skirt
      if (this.gender === "female") {
        const dressSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * widthScale, 0.36 * widthScale, 0.56, 10), m.tunic);
        dressSkirt.scale.set(1.05, 1, 0.72);
        dressSkirt.position.set(0, 0.66, 0);
        this.bodyGroup.add(dressSkirt);

        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32 * widthScale, 0.48, 0.06), m.apron);
        apron.position.set(0, 0.66, 0.21);
        this.bodyGroup.add(apron);

        // Norse brooches
        for (const side of [-1, 1]) {
          const brooch = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), m.brass);
          brooch.position.set(side * 0.13, 1.32, 0.155);
          this.bodyGroup.add(brooch);
        }
      } else {
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * widthScale, 0.3 * widthScale, 0.26, 10), m.tunic);
        skirt.scale.set(1.06, 1, 0.68);
        skirt.position.set(0, 0.78, 0);
        this.bodyGroup.add(skirt);
      }

      // Belt & buckle
      const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth + 0.05, 0.095, 0.34), m.trim);
      belt.position.set(0, 0.91, 0);
      this.bodyGroup.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.04), m.brass);
      buckle.position.set(0, 0.91, 0.175);
      this.bodyGroup.add(buckle);

      // Fur shoulder trim
      const shawl = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth + 0.14, 0.12, 0.36), m.fur);
      shawl.position.set(0, 1.4, 0);
      this.bodyGroup.add(shawl);

      // === HEAD GROUP ===
      this.headGroup = new THREE.Group();
      this.headGroup.position.set(0, 1.46, 0);
      this.bodyGroup.add(this.headGroup);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.12, 8), m.skin);
      neck.position.set(0, 0.04, 0);
      this.headGroup.add(neck);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), m.skin);
      head.scale.set(0.95, 1.06, 0.98);
      head.position.set(0, 0.23, 0);
      this.headGroup.add(head);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 5), m.skin);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.22, 0.185);
      this.headGroup.add(nose);

      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 7), m.eye);
        eye.position.set(side * 0.062, 0.255, 0.17);
        this.headGroup.add(eye);
      }

      // Hair styling
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.205, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        m.hair
      );
      hairCap.position.set(0, 0.25, -0.01);
      this.headGroup.add(hairCap);

      if (this.gender === "female") {
        // Side braids + headband
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.018, 6, 16), m.apron);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.29, 0);
        this.headGroup.add(band);

        for (const side of [-1, 1]) {
          const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.022, 0.34, 6), m.hair);
          braid.position.set(side * 0.16, 0.08, -0.04);
          braid.rotation.z = side * 0.1;
          this.headGroup.add(braid);
        }
      } else {
        const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.14), m.hair);
        backHair.position.set(0, 0.21, -0.11);
        this.headGroup.add(backHair);
      }

      if (this.hasBeard) {
        const beard = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.2, 7), m.hair);
        beard.rotation.x = Math.PI;
        beard.scale.set(1.05, 1, 0.65);
        beard.position.set(0, 0.08, 0.13);
        this.headGroup.add(beard);
      }

      if (this.hasHelmet) {
        const helm = new THREE.Mesh(
          new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
          m.iron
        );
        helm.position.set(0, 0.28, 0);
        this.headGroup.add(helm);

        const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 6, 16), m.brass);
        helmBand.rotation.x = Math.PI / 2;
        helmBand.position.set(0, 0.29, 0);
        this.headGroup.add(helmBand);
      }

      // === ARMS AT SHOULDER PIVOTS ===
      this.leftArmPivot = this._createArmRig();
      this.leftArmPivot.position.set(-shoulderX, 1.36, 0);
      this.bodyGroup.add(this.leftArmPivot);

      this.rightArmPivot = this._createArmRig();
      this.rightArmPivot.position.set(shoulderX, 1.36, 0);
      this.bodyGroup.add(this.rightArmPivot);

      this._attachAccessory(this.accessoryType);

      // === LEGS AT HIP PIVOTS (±0.14, 0.76, 0) WITH BOOTS PARENTED TO LEGS ===
      this.leftLegPivot = this._createLegRig();
      this.leftLegPivot.position.set(-0.14, 0.76, 0);
      this.bodyGroup.add(this.leftLegPivot);

      this.rightLegPivot = this._createLegRig();
      this.rightLegPivot.position.set(0.14, 0.76, 0);
      this.bodyGroup.add(this.rightLegPivot);

      // Compatibility aliases
      this.leftArm = this.leftArmPivot;
      this.rightArm = this.rightArmPivot;
      this.leftLeg = this.leftLegPivot;
      this.rightLeg = this.rightLegPivot;
    }

    _createArmRig() {
      const m = this.materials;
      const pivot = new THREE.Group();

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), m.tunic);
      shoulder.position.set(0, -0.02, 0);
      pivot.add(shoulder);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.28, 8), m.tunic);
      upper.position.set(0, -0.15, 0);
      pivot.add(upper);

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.25, 8), m.trim);
      lower.position.set(0, -0.39, 0.015);
      lower.rotation.x = -0.08;
      pivot.add(lower);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.085), m.skin);
      hand.position.set(0, -0.54, 0.03);
      pivot.add(hand);

      return pivot;
    }

    _createLegRig() {
      const m = this.materials;
      const pivot = new THREE.Group();

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.084, 0.38, 8), m.trim);
      upper.position.set(0, -0.19, 0);
      pivot.add(upper);

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.24, 8), m.trim);
      lower.position.set(0, -0.49, 0);
      pivot.add(lower);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.086, 0.06, 8), m.fur);
      cuff.position.set(0, -0.59, 0.01);
      pivot.add(cuff);

      // Boot bottom sits exactly at y = -0.76 (world y = 0)
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.27), m.boot);
      boot.position.set(0, -0.69, 0.045);
      pivot.add(boot);

      return pivot;
    }

    _attachAccessory(type) {
      if (!type || type === "none") {
        return;
      }
      const m = this.materials;
      const holder = new THREE.Group();
      holder.position.set(0, -0.54, 0.05);
      this.rightArmPivot.add(holder);

      if (type === "hammer") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.56, 6), m.wood);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0, 0.18);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.1), m.iron);
        head.position.set(0, 0, 0.44);
        holder.add(shaft, head);
      } else if (type === "axe") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.78, 6), m.wood);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.set(0, 0, 0.24);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.14), m.iron);
        blade.position.set(0, -0.05, 0.58);
        holder.add(shaft, blade);
      } else if (type === "spear") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.75, 6), m.wood);
        shaft.position.set(0, 0.38, 0.04);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 5), m.iron);
        tip.position.set(0, 1.32, 0.04);
        holder.add(shaft, tip);
      } else if (type === "staff") {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.65, 6), m.wood);
        shaft.position.set(0, 0.34, 0.04);
        const crook = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 10, Math.PI * 1.2), m.wood);
        crook.position.set(0, 1.18, 0.04);
        crook.rotation.y = Math.PI / 2;
        holder.add(shaft, crook);
      } else if (type === "basket") {
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.22, 10), m.wicker);
        basket.position.set(0.05, -0.14, 0.02);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 6, 12, Math.PI), m.wicker);
        handle.position.set(0.05, -0.03, 0.02);
        holder.add(basket, handle);
      } else if (type === "bucket") {
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 10), m.wood);
        bucket.position.set(0.05, -0.16, 0.02);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.01, 6, 12), m.iron);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0.05, -0.12, 0.02);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 12, Math.PI), m.iron);
        handle.position.set(0.05, -0.04, 0.02);
        holder.add(bucket, hoop, handle);
      }
    }

    _buildQuestIndicator() {
      this.questMarkerGroup = new THREE.Group();
      this.questMarkerGroup.position.set(0, 2.38, 0);
      this.questMarkerGroup.visible = false;

      this.questMarkerMat = new THREE.MeshStandardMaterial({
        color: 0xffd24a,
        emissive: 0xffae24,
        emissiveIntensity: 0.72,
        roughness: 0.28,
        metalness: 0.3,
      });

      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.34, 8), this.questMarkerMat);
      bar.position.y = 0.14;
      bar.userData.noShadow = true;

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), this.questMarkerMat);
      dot.position.y = -0.12;
      dot.userData.noShadow = true;

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.17, 0.21, 18),
        new THREE.MeshBasicMaterial({
          color: 0xffe484,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      halo.position.y = 0.05;
      halo.userData.noShadow = true;
      this.questHalo = halo;

      this.questMarkerGroup.add(bar, dot, halo);
      this.group.add(this.questMarkerGroup);
    }

    setQuestIndicator(visible, color = 0xffd24a) {
      if (!this.questMarkerGroup) {
        return;
      }
      this.questMarkerGroup.visible = Boolean(visible);
      if (color !== undefined && color !== null) {
        this.questMarkerMat.color.setHex(color);
        this.questMarkerMat.emissive.setHex(color);
        if (this.questHalo && this.questHalo.material) {
          this.questHalo.material.color.setHex(color);
        }
      }
    }

    matchesTime(time, entry) {
      if (entry.end >= entry.start) {
        return time >= entry.start && time < entry.end;
      }
      return time >= entry.start || time < entry.end;
    }

    getCurrentEntry(time) {
      if (!this.spec.schedule || this.spec.schedule.length === 0) {
        return { target: this.group.position, text: "The sea wind keeps us steady." };
      }
      return this.spec.schedule.find((entry) => this.matchesTime(time, entry)) ?? this.spec.schedule[0];
    }

    getDialogue(timeOfDay, weatherLabel, context) {
      const entry = this.getCurrentEntry(timeOfDay ?? 0.35);
      const baseText = entry.text || "May fair winds follow your steps.";
      let flavor = "";

      const w = String(weatherLabel || "").toLowerCase();
      if (w.includes("storm") || w.includes("gale")) {
        flavor = " Tie down the shutters — the fjord has teeth tonight.";
      } else if (w.includes("rain")) {
        flavor = " Cold rain like this makes every hearth fire twice as welcome.";
      } else if (w.includes("snow") || w.includes("frost")) {
        flavor = " Keep your cloak drawn tight; frost bites quick along the ridge.";
      } else if (w.includes("fog") || w.includes("mist")) {
        flavor = " The sea-mist hides the skerries, so watch the harbor lanterns.";
      } else if (timeOfDay !== undefined && (timeOfDay < 0.22 || timeOfDay > 0.82)) {
        flavor = " The stars are sharp over the longhouse roof tonight.";
      } else if (context && context.role && context.role !== "settler") {
        flavor = ` Good to see a capable ${context.role} keeping our settlement strong.`;
      }

      if (context && context.questHint) {
        return `${this.spec.name}: ${context.questHint}`;
      }

      return `${this.spec.name}: ${baseText}${flavor}`;
    }

    update(delta, timeOfDay) {
      const dt = Math.min(delta, 0.1);
      this.idleTime += dt;

      const entry = this.getCurrentEntry(timeOfDay ?? 0.35);
      const target = entry.target;
      let moving = false;

      if (target) {
        this._toTarget.set(target.x - this.group.position.x, 0, target.z - this.group.position.z);
        const distance = this._toTarget.length();

        if (distance > 0.5) {
          moving = true;
          const slowFactor = distance < 1.8 ? THREE.MathUtils.clamp(distance / 1.8, 0.35, 1.0) : 1.0;
          this._toTarget.multiplyScalar(1 / distance);
          this._step.copy(this._toTarget).multiplyScalar(this.speed * slowFactor * dt);

          if (this.world && typeof this.world.resolvePlayerMovement === "function") {
            const desired = this._step.add(this.group.position);
            const resolved = this.world.resolvePlayerMovement(this.group.position, desired, this.radius);
            this.group.position.x = resolved.x;
            this.group.position.z = resolved.z;
          } else {
            this.group.position.x += this._step.x;
            this.group.position.z += this._step.z;
          }

          this.yaw = Math.atan2(target.x - this.group.position.x, target.z - this.group.position.z);
          const turnDiff = Math.atan2(
            Math.sin(this.yaw - this.group.rotation.y),
            Math.cos(this.yaw - this.group.rotation.y)
          );
          this.group.rotation.y += turnDiff * Math.min(1, dt * 5.2);
        } else if (entry.lookAt) {
          const targetYaw = Math.atan2(
            entry.lookAt.x - this.group.position.x,
            entry.lookAt.z - this.group.position.z
          );
          const turnDiff = Math.atan2(
            Math.sin(targetYaw - this.group.rotation.y),
            Math.cos(targetYaw - this.group.rotation.y)
          );
          this.group.rotation.y += turnDiff * Math.min(1, dt * 3.6);
        }
      }

      if (this.world && typeof this.world.getGroundHeightAt === "function") {
        this.group.position.y = this.world.getGroundHeightAt(this.group.position.x, this.group.position.z);
      }

      if (moving) {
        this.walkCycle += dt * 6.0;
      } else {
        this.walkCycle = THREE.MathUtils.damp(this.walkCycle, 0, 6, dt);
      }

      const swing = Math.sin(this.walkCycle) * (moving ? 0.42 : 0.0);
      const idleSway = Math.sin(this.idleTime * 1.8) * 0.03;
      this.leftArmPivot.rotation.x = swing + idleSway;
      this.rightArmPivot.rotation.x = -swing - idleSway - (this.accessoryType !== "none" ? 0.16 : 0);
      this.leftLegPivot.rotation.x = -swing * 0.85;
      this.rightLegPivot.rotation.x = swing * 0.85;

      const bounce = moving ? Math.abs(Math.sin(this.walkCycle)) * 0.032 : Math.sin(this.idleTime * 2.0) * 0.01;
      this.bodyGroup.position.y = bounce;
      this.headGroup.rotation.y = moving ? 0 : Math.sin(this.idleTime * 0.85) * 0.08;

      if (this.questMarkerGroup && this.questMarkerGroup.visible) {
        this.questMarkerGroup.position.y = 2.38 + Math.sin(this.idleTime * 3.8) * 0.1;
        this.questMarkerGroup.rotation.y = this.idleTime * 1.4;
      }
    }
  }

  namespace.Villager = Villager;
})(window.VikingGame = window.VikingGame || {});
