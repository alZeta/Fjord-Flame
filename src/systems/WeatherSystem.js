(function attachWeatherSystem(namespace) {
  const { THREE } = window;

  const WEATHER_PRESETS = {
    clear: {
      type: "clear",
      label: "Clear Sky",
      overcast: 0.0,
      fogScale: 1.0,
      rainIntensity: 0.0,
      windStrength: 0.18,
      warmthPenalty: 0,
      minDuration: 85,
      maxDuration: 115,
    },
    mist: {
      type: "mist",
      label: "Fjord Mist",
      overcast: 0.45,
      fogScale: 0.52,
      rainIntensity: 0.0,
      windStrength: 0.28,
      warmthPenalty: 0.25,
      minDuration: 60,
      maxDuration: 85,
    },
    rain: {
      type: "rain",
      label: "Nordic Rain",
      overcast: 0.78,
      fogScale: 0.62,
      rainIntensity: 0.7,
      windStrength: 0.58,
      warmthPenalty: 0.6,
      minDuration: 55,
      maxDuration: 80,
    },
    storm: {
      type: "storm",
      label: "Sea Storm",
      overcast: 0.96,
      fogScale: 0.45,
      rainIntensity: 1.0,
      windStrength: 1.0,
      warmthPenalty: 1.15,
      minDuration: 42,
      maxDuration: 62,
    },
  };

  const TRANSITION_TABLE = {
    clear: ["mist", "mist", "rain"],
    mist: ["clear", "rain", "rain"],
    rain: ["clear", "mist", "storm"],
    storm: ["rain", "mist", "clear"],
  };

  class WeatherSystem {
    constructor(scene) {
      this.scene = scene;
      this.currentType = "clear";
      this.timer = 92; // Start clear for ~90s so the player sees the sunlit island first
      this.playerInShelter = false;

      // Smoothly interpolated live parameters
      this.overcast = 0.0;
      this.fogScale = 1.0;
      this.rainIntensity = 0.0;
      this.windStrength = 0.18;
      this.lightningFlash = 0.0;
      this.lightningCooldown = 8.0;

      // Single-draw-call GPU rain (700 streaks)
      this.rainCount = 700;
      this.rainRadius = 38;
      this.rainHeight = 28;
      this.rainDrops = [];
      this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
      this.rainLines = null;
      this.rainMaterial = null;

      this._stateSnapshot = {
        type: "clear",
        id: "clear",
        label: "Clear Sky",
        overcast: 0,
        fogScale: 1,
        rainIntensity: 0,
        windStrength: 0.18,
        lightningFlash: 0,
        rain: false,
      };

      this.buildRain();
    }

    buildRain() {
      const geo = new THREE.BufferGeometry();

      for (let i = 0; i < this.rainCount; i += 1) {
        const drop = {
          ox: (Math.random() - 0.5) * this.rainRadius * 2,
          oy: Math.random() * this.rainHeight,
          oz: (Math.random() - 0.5) * this.rainRadius * 2,
          speed: 20 + Math.random() * 11,
          length: 0.85 + Math.random() * 0.65,
        };
        this.rainDrops.push(drop);
      }

      geo.setAttribute("position", new THREE.BufferAttribute(this.rainPositions, 3));

      this.rainMaterial = new THREE.LineBasicMaterial({
        color: 0xc2d8e8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        fog: true,
      });

      this.rainLines = new THREE.LineSegments(geo, this.rainMaterial);
      this.rainLines.frustumCulled = false;
      this.rainLines.visible = false;
      this.scene.add(this.rainLines);
    }

    setPlayerInShelter(inShelter) {
      this.playerInShelter = Boolean(inShelter);
      if (this.rainLines && this.playerInShelter) {
        this.rainLines.visible = false;
      }
    }

    setWeather(type, durationSeconds = null) {
      if (!WEATHER_PRESETS[type]) return;
      this.currentType = type;
      const preset = WEATHER_PRESETS[type];
      this.timer =
        typeof durationSeconds === "number"
          ? durationSeconds
          : preset.minDuration + Math.random() * (preset.maxDuration - preset.minDuration);
    }

    advanceWeather() {
      const choices = TRANSITION_TABLE[this.currentType] || ["clear"];
      const nextType = choices[Math.floor(Math.random() * choices.length)];
      this.setWeather(nextType);
    }

    getState() {
      const preset = WEATHER_PRESETS[this.currentType];
      this._stateSnapshot.type = this.currentType;
      this._stateSnapshot.id = this.currentType;
      this._stateSnapshot.label = preset.label;
      this._stateSnapshot.overcast = this.overcast;
      this._stateSnapshot.fogScale = this.fogScale;
      this._stateSnapshot.rainIntensity = this.rainIntensity;
      this._stateSnapshot.windStrength = this.windStrength;
      this._stateSnapshot.lightningFlash = this.lightningFlash;
      this._stateSnapshot.rain = this.rainIntensity > 0.15;
      return this._stateSnapshot;
    }

    getLabel() {
      return WEATHER_PRESETS[this.currentType].label;
    }

    isRaining() {
      return this.rainIntensity > 0.15;
    }

    getWarmthPenalty() {
      return WEATHER_PRESETS[this.currentType].warmthPenalty;
    }

    update(delta = 0, focusPosition = null) {
      const dt = Math.max(0, Math.min(delta, 0.25));
      this.timer -= dt;
      if (this.timer <= 0) {
        this.advanceWeather();
      }

      const target = WEATHER_PRESETS[this.currentType];
      const dampRate = 0.45;
      this.overcast = THREE.MathUtils.damp(this.overcast, target.overcast, dampRate, dt);
      this.fogScale = THREE.MathUtils.damp(this.fogScale, target.fogScale, dampRate, dt);
      this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, target.rainIntensity, dampRate * 1.4, dt);
      this.windStrength = THREE.MathUtils.damp(this.windStrength, target.windStrength, dampRate, dt);

      // Storm lightning flashes
      if (this.currentType === "storm" && this.overcast > 0.7) {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          this.lightningFlash = 0.75 + Math.random() * 0.25;
          this.lightningCooldown = 5.5 + Math.random() * 11.0;
        }
      }
      if (this.lightningFlash > 0.001) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2);
      } else {
        this.lightningFlash = 0;
      }

      // Update single-draw-call GPU rain streaks
      const showRain = !this.playerInShelter && this.rainIntensity > 0.04;
      this.rainLines.visible = showRain;
      if (!showRain) {
        return;
      }

      const fx = focusPosition ? focusPosition.x : 0;
      const fy = focusPosition ? focusPosition.y : 6;
      const fz = focusPosition ? focusPosition.z : 0;

      const windX = 3.2 + this.windStrength * 9.5;
      const windZ = 1.4 + this.windStrength * 4.2;
      const activeCount = Math.floor(this.rainCount * THREE.MathUtils.clamp(this.rainIntensity * 1.15, 0.15, 1.0));
      const posArr = this.rainPositions;
      const halfSpan = this.rainRadius;
      const fullSpan = halfSpan * 2;
      const maxH = this.rainHeight;

      for (let i = 0; i < this.rainCount; i += 1) {
        const baseIdx = i * 6;
        if (i >= activeCount) {
          posArr[baseIdx] = 0;
          posArr[baseIdx + 1] = -999;
          posArr[baseIdx + 2] = 0;
          posArr[baseIdx + 3] = 0;
          posArr[baseIdx + 4] = -999;
          posArr[baseIdx + 5] = 0;
          continue;
        }

        const drop = this.rainDrops[i];
        drop.oy -= drop.speed * (0.85 + this.rainIntensity * 0.35) * dt;
        drop.ox += windX * dt;
        drop.oz += windZ * dt;

        if (drop.oy < -2.5) {
          drop.oy += maxH;
          drop.ox = (Math.random() - 0.5) * fullSpan;
          drop.oz = (Math.random() - 0.5) * fullSpan;
        }
        if (drop.ox > halfSpan) drop.ox -= fullSpan;
        if (drop.ox < -halfSpan) drop.ox += fullSpan;
        if (drop.oz > halfSpan) drop.oz -= fullSpan;
        if (drop.oz < -halfSpan) drop.oz += fullSpan;

        const wx = fx + drop.ox;
        const wy = fy + drop.oy;
        const wz = fz + drop.oz;

        const streakScale = drop.length * (0.75 + this.rainIntensity * 0.55);
        const slantX = (windX / drop.speed) * streakScale;
        const slantZ = (windZ / drop.speed) * streakScale;

        // Top of rain streak
        posArr[baseIdx] = wx - slantX;
        posArr[baseIdx + 1] = wy + streakScale;
        posArr[baseIdx + 2] = wz - slantZ;

        // Bottom of rain streak
        posArr[baseIdx + 3] = wx;
        posArr[baseIdx + 4] = wy;
        posArr[baseIdx + 5] = wz;
      }

      this.rainLines.geometry.attributes.position.needsUpdate = true;
      this.rainMaterial.opacity = THREE.MathUtils.clamp(0.18 + this.rainIntensity * 0.42, 0, 0.62);
    }
  }

  namespace.WeatherSystem = WeatherSystem;
})(window.VikingGame = window.VikingGame || {});
