(function attachInteractionSystem(namespace) {
  function getPosition(target) {
    if (!target || !target.position) {
      return null;
    }
    return typeof target.position === "function" ? target.position() : target.position;
  }

  function distanceBetween(posA, posB) {
    if (!posA || !posB) {
      return Infinity;
    }
    if (typeof posA.distanceTo === "function") {
      return posA.distanceTo(posB);
    }
    const dx = (posA.x || 0) - (posB.x || 0);
    const dy = (posA.y || 0) - (posB.y || 0);
    const dz = (posA.z || 0) - (posB.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function resolveMenuOptions(target) {
    if (!target || !target.menuOptions) {
      return null;
    }
    return typeof target.menuOptions === "function" ? target.menuOptions() : target.menuOptions;
  }

  function hasMenuOptions(resolved) {
    if (!resolved) {
      return false;
    }
    if (Array.isArray(resolved)) {
      return resolved.length > 0;
    }
    return Array.isArray(resolved.options) && resolved.options.length > 0;
  }

  class InteractionSystem {
    constructor() {
      this.targets = [];
      this.activeTarget = null;
      this._pressedByKey = new Map();
    }

    register(target) {
      const normalized = {
        priority: 1,
        ...target,
      };
      this.targets.push(normalized);
      return normalized;
    }

    unregister(targetOrId) {
      this.targets = this.targets.filter((item) => item !== targetOrId && item.id !== targetOrId);
      if (this.activeTarget === targetOrId || this.activeTarget?.id === targetOrId) {
        this.activeTarget = null;
      }
    }

    clear() {
      this.targets = [];
      this.activeTarget = null;
      this._pressedByKey.clear();
    }

    getActiveTarget() {
      return this.activeTarget;
    }

    update(playerPosition, input) {
      let bestTarget = null;
      let bestPriority = -Infinity;
      let bestDistance = Infinity;

      for (const target of this.targets) {
        if (target.enabled && !target.enabled()) {
          continue;
        }
        const pos = getPosition(target);
        const distance = distanceBetween(pos, playerPosition);
        if (distance >= target.radius) {
          continue;
        }

        const priority = Number.isFinite(target.priority) ? target.priority : 1;
        if (priority > bestPriority || (priority === bestPriority && distance < bestDistance)) {
          bestTarget = target;
          bestPriority = priority;
          bestDistance = distance;
        }
      }

      this.activeTarget = bestTarget;
      let activated = null;
      const nextPressed = new Map();

      if (this.activeTarget) {
        const menuOptions = resolveMenuOptions(this.activeTarget);
        if (hasMenuOptions(menuOptions)) {
          const expectedKey = this.activeTarget.key ?? "KeyE";
          const buffered = typeof input.consumePress === "function" && input.consumePress(expectedKey);
          const pressed = input.isDown(expectedKey);
          nextPressed.set(expectedKey, pressed);
          if (buffered || (pressed && !this._pressedByKey.get(expectedKey))) {
            activated = {
              type: "open-menu",
              target: this.activeTarget,
            };
          }
        } else if (this.activeTarget.options?.length) {
          for (const option of this.activeTarget.options) {
            const enabled = !option.enabled || option.enabled();
            const buffered = typeof input.consumePress === "function" && input.consumePress(option.key);
            const down = input.isDown(option.key);
            nextPressed.set(option.key, down);
            if (enabled && (buffered || (down && !this._pressedByKey.get(option.key))) && !activated) {
              activated = {
                ...option,
                action: option.action,
              };
            }
          }
        } else {
          const expectedKey = this.activeTarget.key ?? "KeyE";
          const buffered = typeof input.consumePress === "function" && input.consumePress(expectedKey);
          const pressed = input.isDown(expectedKey);
          nextPressed.set(expectedKey, pressed);
          if (buffered || (pressed && !this._pressedByKey.get(expectedKey))) {
            activated = this.activeTarget;
          }
        }
      }

      this._pressedByKey = nextPressed;
      return activated;
    }

    getPrompt() {
      if (!this.activeTarget) {
        return "";
      }

      const menuOptions = resolveMenuOptions(this.activeTarget);
      if (hasMenuOptions(menuOptions)) {
        return typeof this.activeTarget.label === "function"
          ? this.activeTarget.label()
          : (this.activeTarget.label || "");
      }

      if (this.activeTarget.options?.length) {
        return this.activeTarget.options
          .filter((option) => !option.enabled || option.enabled())
          .map((option) => (typeof option.label === "function" ? option.label() : option.label))
          .filter(Boolean)
          .join("   ");
      }

      if (typeof this.activeTarget.label === "function") {
        return this.activeTarget.label();
      }
      return this.activeTarget.label || "";
    }
  }

  namespace.InteractionSystem = InteractionSystem;
})(window.VikingGame = window.VikingGame || {});
