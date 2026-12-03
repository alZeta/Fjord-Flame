(function attachAudioSystem(namespace) {
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  class AudioSystem {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.ambientGain = null;
      this.sfxGain = null;

      this.initialized = false;
      this.supported = typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext);
      this.muted = false;
      this.masterVolume = 0.72;

      this.noiseBuffers = {
        white: null,
        pink: null,
        brown: null,
      };

      this.oceanGain = null;
      this.oceanFilter = null;
      this.windGain = null;
      this.windFilter = null;
      this.rainGain = null;
      this.rainFilter = null;
      this.fireGain = null;
      this.fireCrackleTimer = 0;
    }

    start() {
      if (!this.supported) {
        return false;
      }

      if (!this.ctx) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AudioCtx();
          this._buildGraph();
          this.initialized = true;
        } catch (_) {
          this.supported = false;
          return false;
        }
      }

      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }

      return this.initialized;
    }

    _buildGraph() {
      const ctx = this.ctx;

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;

      this.ambientGain = ctx.createGain();
      this.ambientGain.gain.value = 0.85;

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.95;

      this.ambientGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(ctx.destination);

      this.noiseBuffers.white = this._createNoiseBuffer("white", 3.0);
      this.noiseBuffers.pink = this._createNoiseBuffer("pink", 4.0);
      this.noiseBuffers.brown = this._createNoiseBuffer("brown", 4.5);

      this._setupAmbientLoops();
    }

    _createNoiseBuffer(type, durationSeconds) {
      const ctx = this.ctx;
      const length = Math.floor(ctx.sampleRate * durationSeconds);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      if (type === "white") {
        for (let i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
      } else if (type === "pink") {
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.022 * white) / 1.022;
          data[i] = clamp(lastOut * 3.1, -1, 1);
        }
      }

      // Crossfade loop edges slightly to prevent seam clicks
      const fadeSamples = Math.min(2048, Math.floor(length * 0.04));
      for (let i = 0; i < fadeSamples; i += 1) {
        const t = i / fadeSamples;
        data[i] = data[i] * t + data[length - fadeSamples + i] * (1 - t);
      }

      return buffer;
    }

    _setupAmbientLoops() {
      const ctx = this.ctx;

      // 1. Ocean Waves (brown noise + lowpass + 0.12 Hz wave swell LFO)
      const oceanSrc = ctx.createBufferSource();
      oceanSrc.buffer = this.noiseBuffers.brown;
      oceanSrc.loop = true;

      this.oceanFilter = ctx.createBiquadFilter();
      this.oceanFilter.type = "lowpass";
      this.oceanFilter.frequency.value = 340;
      this.oceanFilter.Q.value = 0.9;

      const oceanSwellGain = ctx.createGain();
      oceanSwellGain.gain.value = 0.72;

      const oceanLfo = ctx.createOscillator();
      oceanLfo.type = "sine";
      oceanLfo.frequency.value = 0.12;

      const oceanLfoFreqDepth = ctx.createGain();
      oceanLfoFreqDepth.gain.value = 175;

      const oceanLfoGainDepth = ctx.createGain();
      oceanLfoGainDepth.gain.value = 0.28;

      oceanLfo.connect(oceanLfoFreqDepth);
      oceanLfoFreqDepth.connect(this.oceanFilter.frequency);
      oceanLfo.connect(oceanLfoGainDepth);
      oceanLfoGainDepth.connect(oceanSwellGain.gain);

      this.oceanGain = ctx.createGain();
      this.oceanGain.gain.value = 0.055;

      oceanSrc.connect(this.oceanFilter);
      this.oceanFilter.connect(oceanSwellGain);
      oceanSwellGain.connect(this.oceanGain);
      this.oceanGain.connect(this.ambientGain);

      oceanSrc.start();
      oceanLfo.start();

      // 2. Nordic Wind (pink noise + resonant bandpass + gentle gust LFO)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffers.pink;
      windSrc.loop = true;

      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = "bandpass";
      this.windFilter.frequency.value = 460;
      this.windFilter.Q.value = 2.4;

      const windLfo = ctx.createOscillator();
      windLfo.type = "sine";
      windLfo.frequency.value = 0.17;
      const windLfoDepth = ctx.createGain();
      windLfoDepth.gain.value = 130;
      windLfo.connect(windLfoDepth);
      windLfoDepth.connect(this.windFilter.frequency);

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.04;

      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ambientGain);

      windSrc.start();
      windLfo.start();

      // 2b. Rain / Storm Hiss (soft filtered pink noise)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffers.pink;
      rainSrc.loop = true;

      this.rainFilter = ctx.createBiquadFilter();
      this.rainFilter.type = "bandpass";
      this.rainFilter.frequency.value = 2200;
      this.rainFilter.Q.value = 0.7;

      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0.0;

      rainSrc.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.ambientGain);

      rainSrc.start();

      // 3. Crackling Hearth Fire (warm low bed + procedural crackle impulses in update)
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = this.noiseBuffers.brown;
      fireSrc.loop = true;

      const fireFilter = ctx.createBiquadFilter();
      fireFilter.type = "bandpass";
      fireFilter.frequency.value = 185;
      fireFilter.Q.value = 1.1;

      this.fireGain = ctx.createGain();
      this.fireGain.gain.value = 0.0;

      fireSrc.connect(fireFilter);
      fireFilter.connect(this.fireGain);
      this.fireGain.connect(this.ambientGain);

      fireSrc.start();
    }

    _canPlay() {
      if (!this.initialized || !this.ctx || this.muted) {
        return false;
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    _playNoiseBurst({
      bufferType = "white",
      startTime = null,
      duration = 0.1,
      filterType = "bandpass",
      freqStart = 1000,
      freqEnd = 600,
      q = 1.2,
      gain = 0.2,
      attack = 0.005,
    }) {
      const ctx = this.ctx;
      const now = startTime ?? ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffers[bufferType] || this.noiseBuffers.white;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      }
      filter.Q.value = q;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + Math.min(attack, duration * 0.4));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain);

      const offset = Math.random() * Math.max(0.1, src.buffer.duration - duration - 0.05);
      src.start(now, offset, duration + 0.02);
      src.stop(now + duration + 0.03);
    }

    _playTone({
      type = "sine",
      freqStart = 440,
      freqEnd = null,
      startTime = null,
      duration = 0.2,
      attack = 0.008,
      gain = 0.2,
      filterFreq = null,
      detune = 0,
    }) {
      const ctx = this.ctx;
      const now = startTime ?? ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      osc.detune.value = detune;
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + Math.min(attack, duration * 0.45));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      if (filterFreq) {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = filterFreq;
        osc.connect(filter);
        filter.connect(env);
      } else {
        osc.connect(env);
      }

      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    }

    _triggerFireCrackle() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const isPop = Math.random() < 0.35;
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now,
        duration: isPop ? 0.032 : 0.018,
        filterType: "bandpass",
        freqStart: isPop ? 1800 + Math.random() * 1400 : 3200 + Math.random() * 2000,
        freqEnd: 950,
        q: isPop ? 3.2 : 4.5,
        gain: isPop ? 0.065 : 0.04,
        attack: 0.002,
      });
    }

    update(delta, elapsed, ctxInfo = {}) {
      if (!this.initialized || !this.ctx) {
        return;
      }

      const now = this.ctx.currentTime;
      const nearFire = Boolean(ctxInfo.nearFire);
      const onBoat = Boolean(ctxInfo.onBoat);
      const nearShore = Boolean(ctxInfo.nearShore);
      const rainIntensity = clamp(ctxInfo.rainIntensity ?? 0, 0, 1);
      const windStrength = clamp(ctxInfo.windStrength ?? 0.25, 0, 1);

      const oceanTarget = onBoat ? 0.17 : nearShore ? 0.115 : 0.042;
      const windTarget = 0.025 + windStrength * 0.075 + rainIntensity * 0.055;
      const windFreqTarget = 340 + windStrength * 440 + rainIntensity * 280;
      const rainTarget = rainIntensity * 0.115;
      const fireTarget = nearFire ? 0.125 : 0.0;

      this.oceanGain.gain.setTargetAtTime(oceanTarget, now, 0.35);
      this.windGain.gain.setTargetAtTime(windTarget, now, 0.4);
      this.windFilter.frequency.setTargetAtTime(windFreqTarget, now, 0.45);
      this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
      this.fireGain.gain.setTargetAtTime(fireTarget, now, 0.25);

      if (nearFire && !this.muted) {
        this.fireCrackleTimer -= delta;
        if (this.fireCrackleTimer <= 0) {
          this._triggerFireCrackle();
          this.fireCrackleTimer = 0.09 + Math.random() * 0.34;
        }
      }
    }

    playFootstep(onWood = false) {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const jitter = 0.9 + Math.random() * 0.2;

      if (onWood) {
        this._playTone({
          type: "triangle",
          freqStart: 145 * jitter,
          freqEnd: 62 * jitter,
          startTime: now,
          duration: 0.085,
          attack: 0.004,
          gain: 0.11,
          filterFreq: 420,
        });
        this._playNoiseBurst({
          bufferType: "pink",
          startTime: now,
          duration: 0.055,
          filterType: "bandpass",
          freqStart: 520 * jitter,
          freqEnd: 260,
          q: 2.0,
          gain: 0.06,
          attack: 0.003,
        });
      } else {
        this._playTone({
          type: "sine",
          freqStart: 92 * jitter,
          freqEnd: 46,
          startTime: now,
          duration: 0.075,
          attack: 0.006,
          gain: 0.075,
        });
        this._playNoiseBurst({
          bufferType: "brown",
          startTime: now,
          duration: 0.075,
          filterType: "bandpass",
          freqStart: 380 * jitter,
          freqEnd: 180,
          q: 0.9,
          gain: 0.065,
          attack: 0.005,
        });
      }
    }

    playChop() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const pitch = 0.92 + Math.random() * 0.16;

      // Woody impact thud
      this._playTone({
        type: "triangle",
        freqStart: 175 * pitch,
        freqEnd: 58 * pitch,
        startTime: now,
        duration: 0.14,
        attack: 0.004,
        gain: 0.32,
        filterFreq: 520,
      });

      // Crisp timber crack
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now + 0.008,
        duration: 0.085,
        filterType: "bandpass",
        freqStart: 1350 * pitch,
        freqEnd: 480,
        q: 1.8,
        gain: 0.24,
        attack: 0.002,
      });

      // Secondary splinter snap
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now + 0.042,
        duration: 0.045,
        filterType: "highpass",
        freqStart: 1900,
        freqEnd: 1200,
        q: 1.2,
        gain: 0.1,
        attack: 0.002,
      });
    }

    playMine() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const p = 0.92 + Math.random() * 0.18;

      // Pickaxe metallic clink partials
      const partials = [
        { freq: 1820 * p, dur: 0.18, gain: 0.16 },
        { freq: 2740 * p, dur: 0.14, gain: 0.12 },
        { freq: 3960 * p, dur: 0.09, gain: 0.08 },
      ];
      for (const part of partials) {
        this._playTone({
          type: "sine",
          freqStart: part.freq,
          freqEnd: part.freq * 0.97,
          startTime: now,
          duration: part.dur,
          attack: 0.002,
          gain: part.gain,
        });
      }

      // Granite chip crunch
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now + 0.006,
        duration: 0.11,
        filterType: "bandpass",
        freqStart: 2100,
        freqEnd: 750,
        q: 1.4,
        gain: 0.19,
        attack: 0.002,
      });
    }

    playSmithHit(pitchMult = 1.0) {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const p = clamp(pitchMult || 1.0, 0.6, 1.8);
      const base = 780 * p;

      // Ringing high-Q anvil overtones
      const modes = [
        { ratio: 1.0, dur: 0.62, gain: 0.22, type: "sine" },
        { ratio: 1.505, dur: 0.48, gain: 0.16, type: "sine" },
        { ratio: 2.38, dur: 0.36, gain: 0.12, type: "triangle" },
        { ratio: 3.17, dur: 0.24, gain: 0.08, type: "sine" },
      ];

      for (const m of modes) {
        this._playTone({
          type: m.type,
          freqStart: base * m.ratio,
          freqEnd: base * m.ratio * 0.994,
          startTime: now,
          duration: m.dur,
          attack: 0.002,
          gain: m.gain,
        });
      }

      // Sharp hammer strike transient
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now,
        duration: 0.04,
        filterType: "bandpass",
        freqStart: 3200 * p,
        freqEnd: 1600,
        q: 2.6,
        gain: 0.2,
        attack: 0.001,
      });
    }

    playSplash() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      this._playNoiseBurst({
        bufferType: "pink",
        startTime: now,
        duration: 0.38,
        filterType: "bandpass",
        freqStart: 1250,
        freqEnd: 310,
        q: 1.3,
        gain: 0.26,
        attack: 0.012,
      });

      this._playTone({
        type: "sine",
        freqStart: 320,
        freqEnd: 150,
        startTime: now,
        duration: 0.13,
        attack: 0.005,
        gain: 0.14,
      });
    }

    playBite() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      // Double urgent water plop
      this._playTone({
        type: "sine",
        freqStart: 260,
        freqEnd: 560,
        startTime: now,
        duration: 0.09,
        attack: 0.005,
        gain: 0.2,
      });
      this._playTone({
        type: "sine",
        freqStart: 310,
        freqEnd: 650,
        startTime: now + 0.1,
        duration: 0.09,
        attack: 0.005,
        gain: 0.22,
      });

      // Alert chime
      this._playTone({
        type: "triangle",
        freqStart: 880,
        startTime: now + 0.04,
        duration: 0.22,
        attack: 0.005,
        gain: 0.14,
      });
      this._playTone({
        type: "sine",
        freqStart: 1320,
        startTime: now + 0.11,
        duration: 0.25,
        attack: 0.005,
        gain: 0.12,
      });
    }

    playPickup() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      // Warm pleasant two-tone (D5 -> A5)
      this._playTone({
        type: "triangle",
        freqStart: 587.33,
        startTime: now,
        duration: 0.14,
        attack: 0.006,
        gain: 0.18,
        filterFreq: 2200,
      });
      this._playTone({
        type: "triangle",
        freqStart: 880.0,
        startTime: now + 0.075,
        duration: 0.2,
        attack: 0.006,
        gain: 0.2,
        filterFreq: 2600,
      });
    }

    playTrade() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;
      const coins = [
        { delay: 0.0, freq: 2350 },
        { delay: 0.065, freq: 3120 },
        { delay: 0.13, freq: 2780 },
      ];

      for (const coin of coins) {
        this._playTone({
          type: "sine",
          freqStart: coin.freq,
          freqEnd: coin.freq * 1.01,
          startTime: now + coin.delay,
          duration: 0.22,
          attack: 0.002,
          gain: 0.14,
        });
        this._playTone({
          type: "sine",
          freqStart: coin.freq * 1.62,
          startTime: now + coin.delay,
          duration: 0.14,
          attack: 0.002,
          gain: 0.07,
        });
      }
    }

    playSwordStrike(good = true) {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      // Blade whoosh
      this._playNoiseBurst({
        bufferType: "pink",
        startTime: now,
        duration: 0.13,
        filterType: "bandpass",
        freqStart: 500,
        freqEnd: 1850,
        q: 1.5,
        gain: 0.18,
        attack: 0.02,
      });

      if (good) {
        // Solid shield thud + steel clash ring
        this._playTone({
          type: "triangle",
          freqStart: 160,
          freqEnd: 68,
          startTime: now + 0.045,
          duration: 0.14,
          attack: 0.003,
          gain: 0.28,
        });
        this._playTone({
          type: "sawtooth",
          freqStart: 1480,
          freqEnd: 1320,
          startTime: now + 0.045,
          duration: 0.24,
          attack: 0.002,
          gain: 0.11,
          filterFreq: 3200,
        });
        this._playTone({
          type: "sine",
          freqStart: 2210,
          startTime: now + 0.045,
          duration: 0.2,
          attack: 0.002,
          gain: 0.09,
        });
      } else {
        // Glancing dull thud
        this._playTone({
          type: "triangle",
          freqStart: 120,
          freqEnd: 52,
          startTime: now + 0.05,
          duration: 0.12,
          attack: 0.004,
          gain: 0.2,
          filterFreq: 320,
        });
      }
    }

    playEat() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      // Two soft crunches + gentle gulp
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now,
        duration: 0.065,
        filterType: "bandpass",
        freqStart: 1600,
        freqEnd: 900,
        q: 1.6,
        gain: 0.12,
        attack: 0.005,
      });
      this._playNoiseBurst({
        bufferType: "white",
        startTime: now + 0.11,
        duration: 0.075,
        filterType: "bandpass",
        freqStart: 1450,
        freqEnd: 780,
        q: 1.5,
        gain: 0.13,
        attack: 0.005,
      });
      this._playTone({
        type: "sine",
        freqStart: 220,
        freqEnd: 120,
        startTime: now + 0.22,
        duration: 0.11,
        attack: 0.015,
        gain: 0.1,
      });
    }

    playInteract() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      this._playTone({
        type: "triangle",
        freqStart: 540,
        freqEnd: 360,
        startTime: now,
        duration: 0.055,
        attack: 0.003,
        gain: 0.11,
        filterFreq: 1400,
      });
    }

    playQuestComplete() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      // Epic 3-note Norse horn fanfare: D4 -> A4 -> D5 + warm open fifth support
      const notes = [
        { delay: 0.0, freq: 293.66, dur: 0.34, gain: 0.16 },
        { delay: 0.24, freq: 440.0, dur: 0.36, gain: 0.18 },
        { delay: 0.5, freq: 587.33, dur: 0.85, gain: 0.2 },
      ];

      for (const n of notes) {
        this._playTone({
          type: "sawtooth",
          freqStart: n.freq,
          startTime: now + n.delay,
          duration: n.dur,
          attack: 0.04,
          gain: n.gain,
          filterFreq: 1150,
          detune: -5,
        });
        this._playTone({
          type: "triangle",
          freqStart: n.freq * 0.5,
          startTime: now + n.delay,
          duration: n.dur * 1.05,
          attack: 0.05,
          gain: n.gain * 0.8,
          filterFreq: 750,
          detune: 4,
        });
      }

      // Final chord fifth (A4) ringing with D5
      this._playTone({
        type: "sawtooth",
        freqStart: 440.0,
        startTime: now + 0.5,
        duration: 0.82,
        attack: 0.05,
        gain: 0.12,
        filterFreq: 1050,
      });
    }

    playVikingHorn() {
      if (!this._canPlay()) {
        return;
      }
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const duration = 2.55;

      // Deep resonant Gjallarhorn brass swell (D2 = 73.42 Hz + D3 = 146.83 Hz + A3 = 220 Hz)
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = "lowpass";
      hornFilter.frequency.setValueAtTime(220, now);
      hornFilter.frequency.exponentialRampToValueAtTime(980, now + 0.65);
      hornFilter.frequency.setValueAtTime(920, now + 1.55);
      hornFilter.frequency.exponentialRampToValueAtTime(260, now + duration);
      hornFilter.Q.value = 2.2;

      const hornEnv = ctx.createGain();
      hornEnv.gain.setValueAtTime(0.0001, now);
      hornEnv.gain.linearRampToValueAtTime(0.28, now + 0.45);
      hornEnv.gain.setValueAtTime(0.26, now + 1.6);
      hornEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      hornFilter.connect(hornEnv);
      hornEnv.connect(this.sfxGain);

      // Subtle fjord echo
      const echoDelay = ctx.createDelay(1.0);
      echoDelay.delayTime.value = 0.42;
      const echoGain = ctx.createGain();
      echoGain.gain.value = 0.28;
      hornEnv.connect(echoDelay);
      echoDelay.connect(echoGain);
      echoGain.connect(this.sfxGain);

      const voices = [
        { type: "sawtooth", freq: 73.42, detune: -6, gain: 0.55 },
        { type: "sawtooth", freq: 146.83, detune: 5, gain: 0.62 },
        { type: "triangle", freq: 146.83, detune: -3, gain: 0.48 },
        { type: "sawtooth", freq: 220.0, detune: 3, gain: 0.22 },
      ];

      for (const v of voices) {
        const osc = ctx.createOscillator();
        osc.type = v.type;
        // Slight brass lip-bend up into pitch at attack
        osc.frequency.setValueAtTime(v.freq * 0.96, now);
        osc.frequency.exponentialRampToValueAtTime(v.freq, now + 0.22);
        osc.detune.value = v.detune;

        const g = ctx.createGain();
        g.gain.value = v.gain;
        osc.connect(g);
        g.connect(hornFilter);

        osc.start(now);
        osc.stop(now + duration + 0.1);
      }

      // Breathy brass air noise
      this._playNoiseBurst({
        bufferType: "pink",
        startTime: now,
        duration: 1.9,
        filterType: "bandpass",
        freqStart: 420,
        freqEnd: 680,
        q: 2.0,
        gain: 0.05,
        attack: 0.35,
      });
    }

    playWarning() {
      if (!this._canPlay()) {
        return;
      }
      const now = this.ctx.currentTime;

      this._playTone({
        type: "sine",
        freqStart: 118,
        freqEnd: 96,
        startTime: now,
        duration: 0.28,
        attack: 0.03,
        gain: 0.18,
      });
      this._playTone({
        type: "triangle",
        freqStart: 108,
        freqEnd: 88,
        startTime: now + 0.24,
        duration: 0.32,
        attack: 0.03,
        gain: 0.16,
        filterFreq: 320,
      });
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.04);
      }
      return this.muted;
    }

    isMuted() {
      return this.muted;
    }

    setMasterVolume(volume) {
      this.masterVolume = clamp(Number(volume) || 0, 0, 1);
      if (this.masterGain && this.ctx && !this.muted) {
        this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04);
      }
    }
  }

  namespace.AudioSystem = AudioSystem;
})(window.VikingGame = window.VikingGame || {});
