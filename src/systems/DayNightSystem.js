(function attachDayNightSystem(namespace) {
  const { THREE } = window;

  function smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function makeFallbackGlowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,240,1)");
    g.addColorStop(0.3, "rgba(255,220,160,0.75)");
    g.addColorStop(1, "rgba(255,160,80,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeCloudTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 128, 128);
    const puffs = [
      [64, 66, 44],
      [42, 70, 32],
      [88, 70, 32],
      [54, 52, 34],
      [76, 54, 30],
    ];
    for (const [cx, cy, r] of puffs) {
      const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      grad.addColorStop(0, "rgba(255,255,255,0.68)");
      grad.addColorStop(0.6, "rgba(246,249,255,0.34)");
      grad.addColorStop(1, "rgba(235,242,250,0.0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  class DayNightSystem {
    constructor(scene, ambientLight, sunLight, renderer, hemiLight = null) {
      this.scene = scene;
      this.ambientLight = ambientLight;
      this.sunLight = sunLight;
      this.renderer = renderer;
      this.hemiLight = hemiLight;

      this.dayLengthSeconds = 600; // 10 real minutes per full day
      this.time = 0.28; // ~06:43 golden Nordic morning
      this.dayCount = 1;
      this.elapsed = 0;

      this.sunDirection = new THREE.Vector3(0.6, 0.5, -0.4).normalize();
      this.moonDirection = new THREE.Vector3(-0.6, 0.5, 0.4).normalize();
      this.nightFactor = 0;

      // Scratch / exposed color state (shared with World ocean shader)
      this.skyZenithColor = new THREE.Color(0x28568e);
      this.skyMidColor = new THREE.Color(0x6398c8);
      this.skyHorizonColor = new THREE.Color(0xcfdce6);
      this.sunColor = new THREE.Color(0xfff1cf);
      this.fogColor = new THREE.Color(0xb8ccd8);

      // Palette constants
      this._palettes = {
        night: {
          zenith: new THREE.Color(0x040915),
          mid: new THREE.Color(0x0c1a33),
          horizon: new THREE.Color(0x162947),
          sun: new THREE.Color(0x7ca2d6),
          ambient: new THREE.Color(0x293d63),
          hemiSky: new THREE.Color(0x365080),
          hemiGround: new THREE.Color(0x111722),
          fog: new THREE.Color(0x132238),
        },
        dawn: {
          zenith: new THREE.Color(0x234478),
          mid: new THREE.Color(0x7a6d8e),
          horizon: new THREE.Color(0xf2a56b),
          sun: new THREE.Color(0xffbd78),
          ambient: new THREE.Color(0x9d7f74),
          hemiSky: new THREE.Color(0xdaa488),
          hemiGround: new THREE.Color(0x3d3b38),
          fog: new THREE.Color(0xdca888),
        },
        day: {
          zenith: new THREE.Color(0x1f5ca8),
          mid: new THREE.Color(0x5d9bd2),
          horizon: new THREE.Color(0xcbe0ed),
          sun: new THREE.Color(0xfff5dc),
          ambient: new THREE.Color(0xa6bdd0),
          hemiSky: new THREE.Color(0xbad8f2),
          hemiGround: new THREE.Color(0x4b5842),
          fog: new THREE.Color(0xb8d0df),
        },
        dusk: {
          zenith: new THREE.Color(0x1b2f60),
          mid: new THREE.Color(0x78506e),
          horizon: new THREE.Color(0xee854a),
          sun: new THREE.Color(0xff9452),
          ambient: new THREE.Color(0x88625d),
          hemiSky: new THREE.Color(0xd18669),
          hemiGround: new THREE.Color(0x332d2b),
          fog: new THREE.Color(0xc5856c),
        },
        overcastSky: new THREE.Color(0x5b6c7a),
        overcastHorizon: new THREE.Color(0x7c8d99),
        overcastNight: new THREE.Color(0x151e2b),
      };

      this._tmpColorA = new THREE.Color();
      this._tmpColorB = new THREE.Color();
      this._tmpColorC = new THREE.Color();
      this._lightDir = new THREE.Vector3();

      this.configureSunShadows();
      this.skyRoot = new THREE.Group();
      this.scene.add(this.skyRoot);

      this.buildSkyDome();
      this.buildSunAndMoon();
      this.buildStarfield();
      this.buildAurora();
      this.buildClouds();

      // Run one initial lighting sync so frame 0 looks crisp
      this.update(0, null, null);
    }

    configureSunShadows() {
      if (!this.sunLight) return;
      this.sunLight.castShadow = true;
      if (this.sunLight.target && !this.sunLight.target.parent) {
        this.scene.add(this.sunLight.target);
      }
      const cam = this.sunLight.shadow.camera;
      cam.left = -70;
      cam.right = 70;
      cam.top = 70;
      cam.bottom = -70;
      cam.near = 10;
      cam.far = 340;
      cam.updateProjectionMatrix();
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.04;
      if (this.sunLight.shadow.mapSize.width < 2048) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
      }
    }

    buildSkyDome() {
      const skyGeo = new THREE.SphereGeometry(420, 32, 20);
      this.skyUniforms = {
        uZenithColor: { value: this.skyZenithColor.clone() },
        uMidColor: { value: this.skyMidColor.clone() },
        uHorizonColor: { value: this.skyHorizonColor.clone() },
        uSunDir: { value: this.sunDirection.clone() },
        uSunColor: { value: this.sunColor.clone() },
        uOvercast: { value: 0.0 },
        uNightFactor: { value: 0.0 },
        uLightning: { value: 0.0 },
      };

      const skyMat = new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: /* glsl */ `
          varying vec3 vWorldDir;
          void main() {
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uZenithColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uOvercast;
          uniform float uNightFactor;
          uniform float uLightning;
          varying vec3 vWorldDir;

          void main() {
            vec3 dir = normalize(vWorldDir);
            float h = clamp(dir.y, 0.0, 1.0);

            // Smooth Rayleigh zenith / mid / horizon gradient
            vec3 lowerGrad = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
            vec3 sky = mix(lowerGrad, uZenithColor, smoothstep(0.22, 0.85, h));

            // Below horizon gently darkens toward fjord reflection
            if (dir.y < 0.0) {
              sky = mix(uHorizonColor, uHorizonColor * 0.55, clamp(-dir.y * 4.0, 0.0, 1.0));
            }

            // Atmospheric sun glow / Mie scattering around sun direction
            float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
            float sunHalo = pow(sunDot, 9.0) * 0.34 + pow(sunDot, 48.0) * 0.45;
            float sunVis = (1.0 - uNightFactor * 0.92) * (1.0 - uOvercast * 0.82);
            sky += uSunColor * sunHalo * sunVis;

            // Subtle warm horizon belt near sunrise/sunset
            float horizonBand = exp(-abs(dir.y) * 9.0) * pow(sunDot, 2.5) * (1.0 - uOvercast * 0.7);
            sky += uSunColor * horizonBand * 0.22 * (1.0 - uNightFactor * 0.85);

            // Storm lightning sky flash
            sky += vec3(0.62, 0.72, 0.88) * uLightning * 0.55;

            gl_FragColor = vec4(sky, 1.0);
          }
        `,
      });

      this.skyDome = new THREE.Mesh(skyGeo, skyMat);
      this.skyDome.frustumCulled = false;
      this.skyDome.renderOrder = -100;
      this.skyRoot.add(this.skyDome);
    }

    buildSunAndMoon() {
      const glowTex =
        namespace.ProceduralTextures && namespace.ProceduralTextures.getTexture
          ? namespace.ProceduralTextures.getTexture("softGlow")
          : makeFallbackGlowTexture();

      // Sun disc + corona sprite
      this.sunGroup = new THREE.Group();
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(10.5, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff8df, fog: false, depthWrite: false })
      );
      this.sunHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffd280,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const sunHalo = new THREE.Sprite(this.sunHaloMat);
      sunHalo.scale.set(82, 82, 1);
      this.sunGroup.add(sunDisc, sunHalo);
      this.skyRoot.add(this.sunGroup);

      // Moon disc + cool silver halo
      this.moonGroup = new THREE.Group();
      const moonDisc = new THREE.Mesh(
        new THREE.SphereGeometry(7.2, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xe6f0ff, fog: false, depthWrite: false })
      );
      this.moonHaloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x8bb6f0,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const moonHalo = new THREE.Sprite(this.moonHaloMat);
      moonHalo.scale.set(44, 44, 1);
      this.moonGroup.add(moonDisc, moonHalo);
      this.skyRoot.add(this.moonGroup);
    }

    buildStarfield() {
      const count = 460;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const sizes = new Float32Array(count);
      const colors = new Float32Array(count * 3);

      let seed = 4219;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      for (let i = 0; i < count; i += 1) {
        const theta = rand() * Math.PI * 2;
        const y = 0.08 + Math.pow(rand(), 0.72) * 0.92;
        const rXZ = Math.sqrt(Math.max(0, 1 - y * y));
        const dist = 370;

        positions[i * 3] = Math.cos(theta) * rXZ * dist;
        positions[i * 3 + 1] = y * dist;
        positions[i * 3 + 2] = Math.sin(theta) * rXZ * dist;

        phases[i] = rand() * Math.PI * 2;
        sizes[i] = 1.6 + rand() * 2.8;

        const tint = rand();
        if (tint < 0.25) {
          colors[i * 3] = 0.78;
          colors[i * 3 + 1] = 0.88;
          colors[i * 3 + 2] = 1.0;
        } else if (tint > 0.8) {
          colors[i * 3] = 1.0;
          colors[i * 3 + 1] = 0.92;
          colors[i * 3 + 2] = 0.76;
        } else {
          colors[i * 3] = 0.95;
          colors[i * 3 + 1] = 0.97;
          colors[i * 3 + 2] = 1.0;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
      geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));

      this.starUniforms = {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms: this.starUniforms,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aPhase;
          attribute float aSize;
          attribute vec3 aColor;
          uniform float uTime;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vColor = aColor;
            vTwinkle = 0.58 + 0.42 * sin(uTime * 2.3 + aPhase * 6.2831);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (0.85 + vTwinkle * 0.35);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = smoothstep(0.5, 0.04, d);
            gl_FragColor = vec4(vColor, core * vTwinkle * uOpacity);
          }
        `,
      });

      this.stars = new THREE.Points(geo, mat);
      this.stars.frustumCulled = false;
      this.skyRoot.add(this.stars);
    }

    buildAurora() {
      const geo = new THREE.PlaneGeometry(360, 70, 48, 8);
      const pos = geo.attributes.position;

      // Bend the ribbon into a sweeping arc across the northern sky (negative Z)
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const normX = x / 180; // -1..1
        const angle = normX * 1.08;
        const arcRadius = 250 + Math.sin(normX * 3.14159) * 26;
        const curvedX = Math.sin(angle) * arcRadius;
        const curvedZ = -Math.cos(angle) * arcRadius;
        const ribbonY = 128 + y + Math.cos(normX * 2.5) * 10;
        pos.setXYZ(i, curvedX, ribbonY, curvedZ);
      }
      geo.computeVertexNormals();

      this.auroraUniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms: this.auroraUniforms,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float wave = sin(uv.x * 9.0 + uTime * 0.45) * 11.0 + cos(uv.x * 16.0 - uTime * 0.32) * 5.5;
            p.z += wave;
            p.y += sin(uv.x * 6.0 + uTime * 0.25) * 4.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uIntensity;
          varying vec2 vUv;

          void main() {
            if (uIntensity <= 0.005) discard;

            // Shimmering vertical northern lights curtains
            float s1 = sin(vUv.x * 26.0 + uTime * 0.75 + sin(vUv.x * 7.0 - uTime * 0.3) * 2.4);
            float s2 = sin(vUv.x * 47.0 - uTime * 1.15 + vUv.y * 2.5);
            float s3 = cos(vUv.x * 13.0 + uTime * 0.42);
            float curtain = smoothstep(-0.35, 0.95, s1 * 0.5 + s2 * 0.3 + s3 * 0.25);

            // Soft fade at bottom, bright emerald lower edge, violet upper crown
            float vertFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
            float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

            vec3 emerald = vec3(0.14, 0.95, 0.64);
            vec3 teal = vec3(0.16, 0.72, 0.92);
            vec3 violet = vec3(0.56, 0.26, 0.94);

            vec3 col = mix(emerald, teal, smoothstep(0.15, 0.58, vUv.y));
            col = mix(col, violet, smoothstep(0.52, 0.92, vUv.y));

            float alpha = curtain * vertFade * edgeFade * uIntensity * 0.68;
            gl_FragColor = vec4(col * (0.9 + curtain * 0.5), alpha);
          }
        `,
      });

      this.aurora = new THREE.Mesh(geo, mat);
      this.aurora.frustumCulled = false;
      this.skyRoot.add(this.aurora);
    }

    buildClouds() {
      this.cloudGroup = new THREE.Group();
      this.clouds = [];
      const cloudTex = makeCloudTexture();

      this.cloudMaterial = new THREE.SpriteMaterial({
        map: cloudTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        fog: true,
      });

      let seed = 7731;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const cloudCount = 28;
      for (let i = 0; i < cloudCount; i += 1) {
        const cluster = new THREE.Group();
        const puffs = 2 + Math.floor(rand() * 3);
        for (let p = 0; p < puffs; p += 1) {
          const sprite = new THREE.Sprite(this.cloudMaterial);
          const scaleX = 28 + rand() * 26;
          const scaleY = 12 + rand() * 10;
          sprite.scale.set(scaleX, scaleY, 1);
          sprite.position.set(
            (p - (puffs - 1) * 0.5) * (10 + rand() * 8),
            (rand() - 0.5) * 4,
            (rand() - 0.5) * 14
          );
          cluster.add(sprite);
        }

        const x = (rand() - 0.5) * 520;
        const y = 95 + rand() * 25;
        const z = (rand() - 0.5) * 520;
        cluster.position.set(x, y, z);

        this.cloudGroup.add(cluster);
        this.clouds.push({
          group: cluster,
          speed: 1.6 + rand() * 2.2,
          driftZ: (rand() - 0.5) * 0.45,
        });
      }

      this.skyRoot.add(this.cloudGroup);
    }

    getCurrentHour() {
      return this.time * 24;
    }

    getClockString() {
      const totalMinutes = Math.floor(this.time * 24 * 60) % (24 * 60);
      const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
      const minutes = String(totalMinutes % 60).padStart(2, "0");
      return `${hours}:${minutes}`;
    }

    getDayNumber() {
      return this.dayCount;
    }

    isNight() {
      const hour = this.getCurrentHour();
      return hour >= 20 || hour < 5;
    }

    getNightFactor() {
      return this.nightFactor;
    }

    getSunDirection() {
      return this.sunDirection.clone();
    }

    getSkyColors() {
      return {
        zenith: this.skyZenithColor,
        mid: this.skyMidColor,
        horizon: this.skyHorizonColor,
        sunColor: this.sunColor,
      };
    }

    advanceToMorning() {
      this.time = 0.27;
      this.dayCount += 1;
    }

    setTime(t, dayCount) {
      this.time = ((t % 1) + 1) % 1;
      if (typeof dayCount === "number" && Number.isFinite(dayCount)) {
        this.dayCount = Math.max(1, Math.floor(dayCount));
      }
    }

    update(delta = 0, weatherState = null, focusPos = null) {
      const safeDelta = Math.max(0, Math.min(delta, 0.25));
      this.elapsed += safeDelta;

      const prevTime = this.time;
      this.time += safeDelta / this.dayLengthSeconds;
      if (this.time >= 1) {
        this.dayCount += Math.floor(this.time);
        this.time %= 1;
      } else if (prevTime > 0.9 && this.time < 0.1) {
        this.dayCount += 1;
      }

      const overcast = weatherState && typeof weatherState.overcast === "number" ? weatherState.overcast : 0;
      const fogScale = weatherState && typeof weatherState.fogScale === "number" ? weatherState.fogScale : 1;
      const windStrength = weatherState && typeof weatherState.windStrength === "number" ? weatherState.windStrength : 0.18;
      const lightningFlash = weatherState && typeof weatherState.lightningFlash === "number" ? weatherState.lightningFlash : 0;

      // Solar arc: midnight=0 (bottom), 06:00=0.25 (east horizon), 12:00=0.5 (high south), 18:00=0.75 (west horizon)
      const solarAngle = (this.time - 0.25) * Math.PI * 2;
      const sunElevation = Math.sin(solarAngle); // -1..1
      const sunAzimuthCos = Math.cos(solarAngle);

      // Nordic latitude tilt (~60 deg N): sun sweeps gracefully across the southern sky (+Z)
      this.sunDirection
        .set(sunAzimuthCos * 0.92, sunElevation * 0.84, 0.42 * Math.max(0.18, 0.55 + sunElevation * 0.45))
        .normalize();
      this.moonDirection.copy(this.sunDirection).negate();
      this.moonDirection.y = Math.max(this.moonDirection.y, -0.5);
      this.moonDirection.normalize();

      // Phase weights: night, dawn, day, dusk
      const dayWeight = smoothstep(-0.08, 0.26, sunElevation);
      const nightWeight = 1 - smoothstep(-0.22, 0.06, sunElevation);
      this.nightFactor = nightWeight;

      const horizonBell = Math.exp(-Math.pow((sunElevation - 0.03) / 0.18, 2));
      const isMorning = this.time < 0.5;
      const dawnWeight = isMorning ? horizonBell : 0;
      const duskWeight = isMorning ? 0 : horizonBell;

      const p = this._palettes;

      // Blend sky zenith, mid, horizon, sun, ambient, hemi, fog
      this.skyZenithColor.copy(p.night.zenith).lerp(p.day.zenith, dayWeight);
      this.skyZenithColor.lerp(p.dawn.zenith, dawnWeight * 0.72);
      this.skyZenithColor.lerp(p.dusk.zenith, duskWeight * 0.76);

      this.skyMidColor.copy(p.night.mid).lerp(p.day.mid, dayWeight);
      this.skyMidColor.lerp(p.dawn.mid, dawnWeight * 0.8);
      this.skyMidColor.lerp(p.dusk.mid, duskWeight * 0.84);

      this.skyHorizonColor.copy(p.night.horizon).lerp(p.day.horizon, dayWeight);
      this.skyHorizonColor.lerp(p.dawn.horizon, dawnWeight * 0.9);
      this.skyHorizonColor.lerp(p.dusk.horizon, duskWeight * 0.92);

      this.sunColor.copy(p.night.sun).lerp(p.day.sun, dayWeight);
      this.sunColor.lerp(p.dawn.sun, dawnWeight * 0.88);
      this.sunColor.lerp(p.dusk.sun, duskWeight * 0.9);

      this.fogColor.copy(p.night.fog).lerp(p.day.fog, dayWeight);
      this.fogColor.lerp(p.dawn.fog, dawnWeight * 0.82);
      this.fogColor.lerp(p.dusk.fog, duskWeight * 0.86);

      // Apply weather overcast desaturation & darkening cleanly without fighting
      if (overcast > 0.001) {
        const overcastZenith = this._tmpColorA.copy(p.overcastSky).lerp(p.overcastNight, nightWeight * 0.86);
        const overcastHoriz = this._tmpColorB.copy(p.overcastHorizon).lerp(p.overcastNight, nightWeight * 0.84);
        this.skyZenithColor.lerp(overcastZenith, overcast * 0.78);
        this.skyMidColor.lerp(overcastZenith, overcast * 0.72);
        this.skyHorizonColor.lerp(overcastHoriz, overcast * 0.82);
        this.fogColor.lerp(overcastHoriz, overcast * 0.85);
      }

      // Update sky dome uniforms
      this.skyUniforms.uZenithColor.value.copy(this.skyZenithColor);
      this.skyUniforms.uMidColor.value.copy(this.skyMidColor);
      this.skyUniforms.uHorizonColor.value.copy(this.skyHorizonColor);
      this.skyUniforms.uSunDir.value.copy(this.sunDirection);
      this.skyUniforms.uSunColor.value.copy(this.sunColor);
      this.skyUniforms.uOvercast.value = overcast;
      this.skyUniforms.uNightFactor.value = nightWeight;
      this.skyUniforms.uLightning.value = lightningFlash;

      // Center sky dome and celestial objects around focus position
      const fx = focusPos ? focusPos.x : 0;
      const fz = focusPos ? focusPos.z : 0;
      this.skyRoot.position.set(fx, 0, fz);

      // Orbit visible sun & moon at radius 300
      const orbitR = 300;
      this.sunGroup.position.copy(this.sunDirection).multiplyScalar(orbitR);
      this.sunGroup.visible = this.sunDirection.y > -0.14;
      this.sunHaloMat.color.copy(this.sunColor);
      this.sunHaloMat.opacity = (1 - overcast * 0.85) * smoothstep(-0.08, 0.14, this.sunDirection.y) * 0.85;

      this.moonGroup.position.copy(this.moonDirection).multiplyScalar(orbitR);
      this.moonGroup.visible = this.moonDirection.y > -0.08;
      this.moonHaloMat.opacity = (1 - overcast * 0.82) * smoothstep(0.0, 0.25, this.moonDirection.y) * 0.55;

      // Starfield twinkle & fade
      this.starUniforms.uTime.value = this.elapsed;
      this.starUniforms.uOpacity.value = smoothstep(0.25, 0.85, nightWeight) * (1 - overcast * 0.9);
      this.stars.visible = this.starUniforms.uOpacity.value > 0.01;

      // Aurora Borealis at night when nightFactor > 0.25
      this.auroraUniforms.uTime.value = this.elapsed;
      const auroraVis = smoothstep(0.25, 0.78, nightWeight) * (1 - overcast * 0.85);
      this.auroraUniforms.uIntensity.value = auroraVis;
      this.aurora.visible = auroraVis > 0.01;

      // Drifting clouds
      const cloudSpeedMult = 1 + windStrength * 2.8;
      for (const c of this.clouds) {
        c.group.position.x += c.speed * cloudSpeedMult * safeDelta;
        c.group.position.z += c.driftZ * cloudSpeedMult * safeDelta;
        if (c.group.position.x > 260) c.group.position.x = -260;
        if (c.group.position.z > 260) c.group.position.z = -260;
        if (c.group.position.z < -260) c.group.position.z = 260;
      }
      this._tmpColorC
        .setHex(0xffffff)
        .lerp(this.skyHorizonColor, 0.35)
        .lerp(p.overcastSky, overcast * 0.62)
        .lerp(p.night.horizon, nightWeight * 0.75);
      this.cloudMaterial.color.copy(this._tmpColorC);
      this.cloudMaterial.opacity = THREE.MathUtils.lerp(0.54, 0.84, overcast) * (1 - nightWeight * 0.35);

      // Directional sunlight / moonlight tracking focusPos at radius 150
      if (this.sunLight) {
        const useMoon = sunElevation < -0.05;
        if (useMoon) {
          this._lightDir.copy(this.moonDirection);
          if (this._lightDir.y < 0.22) {
            this._lightDir.y = 0.22;
            this._lightDir.normalize();
          }
        } else {
          this._lightDir.copy(this.sunDirection);
          if (this._lightDir.y < 0.16) {
            this._lightDir.y = 0.16;
            this._lightDir.normalize();
          }
        }

        this.sunLight.target.position.set(fx, 0, fz);
        this.sunLight.position.set(
          fx + this._lightDir.x * 150,
          this._lightDir.y * 150,
          fz + this._lightDir.z * 150
        );
        this.sunLight.target.updateMatrixWorld();

        this.sunLight.color.copy(this.sunColor);
        const dayIntensity = THREE.MathUtils.lerp(0.55, 2.15, dayWeight) * (1 - overcast * 0.52);
        const moonIntensity = 0.72 * nightWeight * (1 - overcast * 0.28);
        this.sunLight.intensity = (useMoon ? moonIntensity : dayIntensity) + lightningFlash * 2.2;
      }

      // Ambient light
      if (this.ambientLight) {
        this.ambientLight.color
          .copy(p.night.ambient)
          .lerp(p.day.ambient, dayWeight)
          .lerp(p.dawn.ambient, dawnWeight * 0.65)
          .lerp(p.dusk.ambient, duskWeight * 0.65);
        this.ambientLight.intensity = THREE.MathUtils.lerp(0.56, 0.62, dayWeight) * (1 - overcast * 0.1) + lightningFlash * 0.6;
      }

      // Hemisphere light (optional)
      if (this.hemiLight) {
        this.hemiLight.color
          .copy(p.night.hemiSky)
          .lerp(p.day.hemiSky, dayWeight)
          .lerp(p.dawn.hemiSky, dawnWeight * 0.7)
          .lerp(p.dusk.hemiSky, duskWeight * 0.7);
        this.hemiLight.groundColor
          .copy(p.night.hemiGround)
          .lerp(p.day.hemiGround, dayWeight);
        this.hemiLight.intensity = THREE.MathUtils.lerp(0.58, 0.78, dayWeight) * (1 - overcast * 0.14);
      }

      // Fog & scene background sync (single source of truth so Weather never fights!)
      if (this.scene.fog) {
        this.scene.fog.color.copy(this.fogColor);
        if (lightningFlash > 0.01) {
          this.scene.fog.color.lerp(this._tmpColorA.setHex(0xc8dcf4), lightningFlash * 0.45);
        }
        const targetNear = THREE.MathUtils.lerp(36, 95, fogScale);
        const targetFar = THREE.MathUtils.lerp(150, 360, fogScale);
        if (safeDelta > 0) {
          this.scene.fog.near = THREE.MathUtils.damp(this.scene.fog.near, targetNear, 2.8, safeDelta);
          this.scene.fog.far = THREE.MathUtils.damp(this.scene.fog.far, targetFar, 2.8, safeDelta);
        } else {
          this.scene.fog.near = targetNear;
          this.scene.fog.far = targetFar;
        }
      }

      if (!this.scene.background || !this.scene.background.isColor) {
        this.scene.background = this.fogColor.clone();
      } else {
        this.scene.background.copy(this.fogColor);
      }

      if (this.renderer) {
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.92, 1.12, dayWeight) * (1 - overcast * 0.08);
      }
    }
  }

  namespace.DayNightSystem = DayNightSystem;
})(window.VikingGame = window.VikingGame || {});
