(function attachStatsSystem(namespace) {
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  class StatsSystem {
    constructor() {
      this.health = 100;
      this.hunger = 100;
      this.stamina = 100;
      this.warmth = 100;
    }

    get energy() {
      return this.stamina;
    }

    set energy(value) {
      this.stamina = clamp(Number(value) || 0, 0, 100);
    }

    isFreezing() {
      return this.warmth < 25;
    }

    isStarving() {
      return this.hunger < 20;
    }

    isCollapsed() {
      return this.health <= 0;
    }

    update(delta, context = {}) {
      const dt = Math.max(0, Math.min(delta || 0, 0.25));
      if (dt <= 0) {
        return;
      }

      const moving = Boolean(context.moving);
      const sprinting = Boolean(context.sprinting && moving);
      const onBoat = Boolean(context.onBoat);
      const inShelter = Boolean(context.inShelter);
      const nearFire = Boolean(context.nearFire);
      const isNight = Boolean(context.isNight);
      const weatherPenalty = Math.max(0, Number(context.weatherPenalty) || 0);
      const hasCloak = Boolean(context.hasCloak);
      const coldResistanceMult = Number.isFinite(context.coldResistanceMult) ? context.coldResistanceMult : 1;
      const staminaRegenMult = Number.isFinite(context.staminaRegenMult) ? context.staminaRegenMult : 1;

      // Hunger drains steadily (~10 minutes on foot, slightly faster at sea)
      const hungerDrain = onBoat ? 0.22 : 0.16;
      this.hunger = clamp(this.hunger - hungerDrain * dt, 0, 100);

      // Warmth drains from Northern cold, night, open sea, and storms; Wool Cloak halves cold drain
      let coldDrain = 0.12;
      if (isNight) {
        coldDrain += 0.38;
      }
      if (onBoat) {
        coldDrain += 0.25;
      }
      if (weatherPenalty > 0) {
        coldDrain += 0.55 * weatherPenalty;
      }
      if (hasCloak) {
        coldDrain *= 0.5;
      }
      coldDrain *= coldResistanceMult;

      let warmthDelta = -coldDrain;
      if (nearFire) {
        warmthDelta += 9.0;
      }
      if (inShelter) {
        warmthDelta += 4.5;
      }
      this.warmth = clamp(this.warmth + warmthDelta * dt, 0, 100);

      // Stamina drains while sprinting and recovers while walking/standing
      if (sprinting) {
        this.stamina = clamp(this.stamina - 14.0 * dt, 0, 100);
      } else {
        let regenRate = 16.0 * staminaRegenMult;
        if (this.isStarving()) {
          regenRate *= 0.55;
        }
        if (this.isFreezing()) {
          regenRate *= 0.6;
        }
        this.stamina = clamp(this.stamina + regenRate * dt, 0, 100);
      }

      // Real survival consequences: freezing or starving drains health; well-fed & warm recovers health
      if (this.warmth <= 0 || this.hunger <= 0) {
        this.health = clamp(this.health - 2.2 * dt, 0, 100);
      } else if (this.hunger > 45 && this.warmth > 45 && this.health < 100) {
        this.health = clamp(this.health + 1.2 * dt, 0, 100);
      }
    }

    spendStamina(amount) {
      const cost = Math.max(0, Number(amount) || 0);
      if (cost === 0) {
        return true;
      }
      if (this.stamina < cost) {
        this.stamina = clamp(this.stamina - cost, 0, 100);
        return false;
      }
      this.stamina = clamp(this.stamina - cost, 0, 100);
      return true;
    }

    applyNourishment({ health = 0, hunger = 0, stamina = 0, energy = 0, warmth = 0 } = {}) {
      this.health = clamp(this.health + health, 0, 100);
      this.hunger = clamp(this.hunger + hunger, 0, 100);
      this.stamina = clamp(this.stamina + stamina + energy, 0, 100);
      this.warmth = clamp(this.warmth + warmth, 0, 100);
    }

    eatFish() {
      this.applyNourishment({ health: 6, hunger: 26, stamina: 14, warmth: 2 });
    }

    eatBerries() {
      this.applyNourishment({ health: 5, hunger: 14, stamina: 15, warmth: 0 });
    }

    eatBread() {
      this.applyNourishment({ health: 8, hunger: 24, stamina: 16, warmth: 5 });
    }

    eatMeal() {
      this.applyNourishment({ health: 22, hunger: 48, stamina: 32, warmth: 26 });
    }

    restFull() {
      this.health = 100;
      this.stamina = 100;
      this.warmth = 100;
      this.hunger = Math.max(this.hunger, 65);
    }

    recoverFromCollapse() {
      this.health = 65;
      this.hunger = 55;
      this.warmth = 80;
      this.stamina = 80;
    }

    serialize() {
      return {
        health: Number(this.health.toFixed(2)),
        hunger: Number(this.hunger.toFixed(2)),
        stamina: Number(this.stamina.toFixed(2)),
        warmth: Number(this.warmth.toFixed(2)),
      };
    }

    deserialize(data) {
      if (!data || typeof data !== "object") {
        return;
      }
      if (Number.isFinite(data.health)) {
        this.health = clamp(data.health, 0, 100);
      }
      if (Number.isFinite(data.hunger)) {
        this.hunger = clamp(data.hunger, 0, 100);
      }
      if (Number.isFinite(data.stamina)) {
        this.stamina = clamp(data.stamina, 0, 100);
      } else if (Number.isFinite(data.energy)) {
        this.stamina = clamp(data.energy, 0, 100);
      }
      if (Number.isFinite(data.warmth)) {
        this.warmth = clamp(data.warmth, 0, 100);
      }
    }
  }

  namespace.StatsSystem = StatsSystem;
})(window.VikingGame = window.VikingGame || {});
