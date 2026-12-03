(function attachProceduralTextures(namespace) {
  const { THREE } = window;

  function makeRng(seed) {
    let s = seed >>> 0;
    return function next() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  // Deterministic 2D value noise for organic grain, stone, and moss
  function hash2(ix, iy, seed) {
    let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothNoise2D(x, y, periodX, periodY, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % periodX) + periodX) % periodX;
    const x1 = (x0 + 1) % periodX;
    const y0 = ((yi % periodY) + periodY) % periodY;
    const y1 = (y0 + 1) % periodY;

    const a = hash2(x0, y0, seed);
    const b = hash2(x1, y0, seed);
    const c = hash2(x0, y1, seed);
    const d = hash2(x1, y1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  function fbmTileable(u, v, freqX, freqY, seed, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let fx = freqX;
    let fy = freqY;
    for (let o = 0; o < octaves; o += 1) {
      sum += smoothNoise2D(u * fx, v * fy, fx, fy, seed + o * 31) * amp;
      norm += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / norm;
  }

  // Generators return { map, bumpMap?, roughnessMap?, isSprite?, alphaTest? }
  function generateTimberPlanks() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const roughCanvas = createCanvas(size, size);

    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const rCtx = roughCanvas.getContext("2d");

    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);

    const plankCount = 6;
    const plankHeight = size / plankCount;
    const rng = makeRng(101);
    const plankTints = [];
    const plankOffsets = [];
    const knots = [];

    for (let p = 0; p < plankCount; p += 1) {
      plankTints.push((rng() - 0.5) * 26);
      plankOffsets.push(rng() * 10);
      if (rng() > 0.25) {
        knots.push({
          plank: p,
          x: rng() * size,
          y: (p + 0.25 + rng() * 0.5) * plankHeight,
          rx: 8 + rng() * 9,
          ry: 3.5 + rng() * 3.5,
        });
      }
    }

    for (let y = 0; y < size; y += 1) {
      const plankIdx = Math.min(plankCount - 1, Math.floor(y / plankHeight));
      const localY = y - plankIdx * plankHeight;
      const seamDist = Math.min(localY, plankHeight - localY);
      const isHorizSeam = seamDist < 2.2;
      const jointX = ((plankIdx * 97 + 41) % size);

      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const v = y / size;
        const idx = (y * size + x) * 4;

        // Vertical butt-joint seam per plank
        const dxJoint = Math.min(Math.abs(x - jointX), size - Math.abs(x - jointX));
        const isVertSeam = dxJoint < 1.6;

        // Wood grain wave
        const warp = fbmTileable(u, v + plankOffsets[plankIdx] * 0.1, 4, 8, 17 + plankIdx, 3);
        const fineGrain = Math.sin((localY * 0.85 + warp * 14.0 + plankIdx * 1.7) * 1.35) * 0.5 + 0.5;
        const micro = smoothNoise2D(u * 48, v * 12, 48, 12, 93);

        // Knot distortion
        let knotFactor = 0;
        for (let k = 0; k < knots.length; k += 1) {
          const kn = knots[k];
          if (kn.plank !== plankIdx) continue;
          let dkx = x - kn.x;
          if (dkx > size * 0.5) dkx -= size;
          if (dkx < -size * 0.5) dkx += size;
          const dky = y - kn.y;
          const dist = Math.sqrt((dkx * dkx) / (kn.rx * kn.rx) + (dky * dky) / (kn.ry * kn.ry));
          if (dist < 1.35) {
            knotFactor = Math.max(knotFactor, 1 - dist / 1.35);
          }
        }

        const tint = plankTints[plankIdx];
        const grainShade = fineGrain * 22 + micro * 12 - knotFactor * 44;

        // Weathered Nordic oak base palette
        let r = 132 + tint + grainShade;
        let g = 97 + tint * 0.82 + grainShade * 0.78;
        let b = 64 + tint * 0.62 + grainShade * 0.58;

        // Subtle weathering near edges
        const bevel = Math.min(1, seamDist / 6.0);
        r *= 0.84 + bevel * 0.16;
        g *= 0.84 + bevel * 0.16;
        b *= 0.84 + bevel * 0.16;

        let bump = 120 + fineGrain * 72 + micro * 28 - knotFactor * 55;
        let rough = 185 + (1 - fineGrain) * 42 + micro * 16;

        if (isHorizSeam || isVertSeam) {
          r *= 0.28;
          g *= 0.26;
          b *= 0.25;
          bump = 18;
          rough = 248;
        }

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;

        const rv = clampByte(rough);
        rImg.data[idx] = rv;
        rImg.data[idx + 1] = rv;
        rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    // Subtle iron peg rivets along plank joints
    cCtx.fillStyle = "rgba(32, 26, 22, 0.75)";
    for (let p = 0; p < plankCount; p += 1) {
      const jointX = (p * 97 + 41) % size;
      const cy = (p + 0.5) * plankHeight;
      for (const ox of [-6, 6]) {
        const px = (jointX + ox + size) % size;
        cCtx.beginPath();
        cCtx.arc(px, cy - 6, 1.8, 0, Math.PI * 2);
        cCtx.arc(px, cy + 6, 1.8, 0, Math.PI * 2);
        cCtx.fill();
      }
    }

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      roughnessMap: roughCanvas,
      defaults: { roughness: 0.88, metalness: 0.04, bumpScale: 0.06 },
    };
  }

  function generateDarkLogs() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    const logCount = 5;
    const logH = size / logCount;

    for (let y = 0; y < size; y += 1) {
      const logIdx = Math.min(logCount - 1, Math.floor(y / logH));
      const localV = (y - logIdx * logH) / logH; // 0..1 across log cylinder
      const cylProfile = Math.sin(localV * Math.PI); // 0 at seam, 1 at crown
      const groove = localV < 0.07 || localV > 0.93;

      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const v = y / size;
        const idx = (y * size + x) * 4;

        const bark = fbmTileable(u, v, 8, 16, 211 + logIdx * 5, 3);
        const streaks = smoothNoise2D(u * 24, v * 48, 24, 48, 307);
        const charFactor = 0.58 + cylProfile * 0.42;

        let r = (74 + bark * 34 + streaks * 14) * charFactor;
        let g = (52 + bark * 24 + streaks * 10) * charFactor;
        let b = (38 + bark * 18 + streaks * 8) * charFactor;

        let bump = 35 + cylProfile * 155 + bark * 48 + streaks * 18;
        if (groove) {
          r *= 0.32;
          g *= 0.3;
          b *= 0.28;
          bump = 10;
        }

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      defaults: { roughness: 0.92, metalness: 0.03, bumpScale: 0.09 },
    };
  }

  function generateThatchRoof() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    const rows = 10;
    const rowH = size / rows;

    for (let y = 0; y < size; y += 1) {
      const rowIdx = Math.floor(y / rowH);
      const localV = (y - rowIdx * rowH) / rowH;

      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const v = y / size;
        const idx = (y * size + x) * 4;

        // Vertical reed/shingle strands + row overlap shadow
        const strand = smoothNoise2D(u * 96, v * 14, 96, 14, 409);
        const clumping = fbmTileable(u, v, 10, 10, 503, 3);
        const mossNoise = fbmTileable(u, v, 6, 6, 617, 3);

        // Wavy scalloped shingle edge at bottom of each row
        const edgeWave = Math.sin(u * Math.PI * 16 + rowIdx * 2.1) * 0.08;
        const overlapShadow = localV < 0.14 + edgeWave ? 0.56 + localV * 2.2 : 1.0;

        // Golden-brown thatch base
        let r = (138 + strand * 44 + clumping * 22) * overlapShadow;
        let g = (108 + strand * 34 + clumping * 18) * overlapShadow;
        let b = (58 + strand * 18 + clumping * 12) * overlapShadow;

        // Nordic moss patches nestled in grooves
        if (mossNoise > 0.61) {
          const m = Math.min(1, (mossNoise - 0.61) * 3.8);
          r = r * (1 - m) + 64 * m;
          g = g * (1 - m) + 94 * m;
          b = b * (1 - m) + 46 * m;
        }

        const bump = 40 + localV * 95 + strand * 85 + clumping * 35;

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      defaults: { roughness: 0.95, metalness: 0.0, bumpScale: 0.11 },
    };
  }

  function generateStoneWall() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    const rows = 6;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;

    for (let y = 0; y < size; y += 1) {
      const uY = y / size;
      for (let x = 0; x < size; x += 1) {
        const uX = x / size;
        const idx = (y * size + x) * 4;

        // Organic warp so stone courses feel hand-fitted granite, not perfect bricks
        const warpX = (fbmTileable(uX, uY, 6, 6, 701, 2) - 0.5) * 9.0;
        const warpY = (fbmTileable(uX, uY, 6, 6, 733, 2) - 0.5) * 6.5;

        const wy = ((y + warpY) % size + size) % size;
        const row = Math.floor(wy / rowH);
        const stagger = (row % 2) * (colW * 0.5);
        const wx = ((x + warpX + stagger) % size + size) % size;
        const col = Math.floor(wx / colW);

        const localX = wx - col * colW;
        const localY = wy - row * rowH;

        const edgeX = Math.min(localX, colW - localX);
        const edgeY = Math.min(localY, rowH - localY);
        const edgeDist = Math.min(edgeX, edgeY);

        const stoneHash = hash2(col, row, 811);
        const speckle = smoothNoise2D(uX * 48, uY * 48, 48, 48, 829);
        const macro = fbmTileable(uX, uY, 8, 8, 853, 3);
        const moss = fbmTileable(uX, uY, 5, 5, 881, 2);

        const isMortar = edgeDist < 3.2;

        let r;
        let g;
        let b;
        let bump;

        if (isMortar) {
          r = 46 + speckle * 14;
          g = 47 + speckle * 14;
          b = 45 + speckle * 12;
          bump = 20 + speckle * 18;
        } else {
          const bevel = Math.min(1, (edgeDist - 3.2) / 5.5);
          const base = 96 + stoneHash * 38 + macro * 26 + speckle * 16;
          const warm = (stoneHash - 0.5) * 14;
          r = (base + warm) * (0.82 + bevel * 0.18);
          g = (base + warm * 0.4) * (0.82 + bevel * 0.18);
          b = (base - warm * 0.3 + 4) * (0.82 + bevel * 0.18);
          bump = 95 + bevel * 105 + macro * 35 + speckle * 20;

          if (moss > 0.66 && edgeDist < 8.5) {
            const m = Math.min(1, (moss - 0.66) * 3.5);
            r = r * (1 - m) + 64 * m;
            g = g * (1 - m) + 88 * m;
            b = b * (1 - m) + 50 * m;
          }
        }

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      defaults: { roughness: 0.91, metalness: 0.04, bumpScale: 0.1 },
    };
  }

  function generateSailCloth() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    const stripes = 6;
    const stripeW = size / stripes;

    for (let y = 0; y < size; y += 1) {
      const v = y / size;
      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        const stripeIdx = Math.floor(x / stripeW);
        const isRed = stripeIdx % 2 === 0;
        const localX = x - stripeIdx * stripeW;
        const seam = Math.min(localX, stripeW - localX) < 1.5;

        // Fine linen warp/weft weave
        const warp = Math.sin(x * 1.45) * 0.5 + 0.5;
        const weft = Math.sin(y * 1.45) * 0.5 + 0.5;
        const weave = (warp * 0.5 + weft * 0.5) * 14;
        const saltWeather = fbmTileable(u, v, 6, 6, 919, 3) * 18;

        let r = isRed ? 168 : 226;
        let g = isRed ? 44 : 210;
        let b = isRed ? 38 : 178;

        r += weave - saltWeather * 0.6;
        g += weave - saltWeather * 0.55;
        b += weave - saltWeather * 0.4;

        if (seam) {
          r *= 0.72;
          g *= 0.72;
          b *= 0.72;
        }

        const bump = 110 + weave * 5.2 - (seam ? 40 : 0);

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      defaults: { roughness: 0.86, metalness: 0.0, bumpScale: 0.03, side: THREE.DoubleSide },
    };
  }

  function generateIronMetal() {
    const size = 256;
    const colorCanvas = createCanvas(size, size);
    const bumpCanvas = createCanvas(size, size);
    const cCtx = colorCanvas.getContext("2d");
    const bCtx = bumpCanvas.getContext("2d");
    const cImg = cCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    for (let y = 0; y < size; y += 1) {
      const v = y / size;
      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        // Hammered dimples
        const hammer = fbmTileable(u, v, 14, 14, 1021, 3);
        const micro = smoothNoise2D(u * 40, v * 40, 40, 40, 1063);
        const sheen = hammer * 38 + micro * 16;

        const r = 56 + sheen;
        const g = 60 + sheen;
        const b = 67 + sheen * 1.05;
        const bump = 70 + hammer * 130 + micro * 35;

        cImg.data[idx] = clampByte(r);
        cImg.data[idx + 1] = clampByte(g);
        cImg.data[idx + 2] = clampByte(b);
        cImg.data[idx + 3] = 255;

        const bv = clampByte(bump);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    return {
      map: colorCanvas,
      bumpMap: bumpCanvas,
      defaults: { roughness: 0.35, metalness: 0.82, bumpScale: 0.05 },
    };
  }

  function generateGrassBlade() {
    const size = 128;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);

    // 5 lush curved Nordic grass/fern blades
    const blades = [
      { baseX: 28, tipX: 10, tipY: 22, ctrlX: 24, ctrlY: 64, width: 12, hue: "#4f6b36", tip: "#8aa654" },
      { baseX: 46, tipX: 34, tipY: 12, ctrlX: 44, ctrlY: 56, width: 14, hue: "#466330", tip: "#91ad56" },
      { baseX: 64, tipX: 66, tipY: 6, ctrlX: 60, ctrlY: 52, width: 15, hue: "#557439", tip: "#a1bc61" },
      { baseX: 82, tipX: 98, tipY: 14, ctrlX: 84, ctrlY: 56, width: 14, hue: "#496532", tip: "#8ca853" },
      { baseX: 98, tipX: 118, tipY: 28, ctrlX: 102, ctrlY: 68, width: 12, hue: "#425c2d", tip: "#7f994a" },
    ];

    for (const b of blades) {
      const grad = ctx.createLinearGradient(b.baseX, size, b.tipX, b.tipY);
      grad.addColorStop(0, "#2f4320");
      grad.addColorStop(0.45, b.hue);
      grad.addColorStop(1, b.tip);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.baseX - b.width * 0.5, size);
      ctx.quadraticCurveTo(b.ctrlX - b.width * 0.32, b.ctrlY, b.tipX, b.tipY);
      ctx.quadraticCurveTo(b.ctrlX + b.width * 0.32, b.ctrlY, b.baseX + b.width * 0.5, size);
      ctx.closePath();
      ctx.fill();

      // Central rib highlight
      ctx.strokeStyle = "rgba(195, 220, 128, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(b.baseX, size);
      ctx.quadraticCurveTo(b.ctrlX, b.ctrlY, b.tipX, b.tipY);
      ctx.stroke();
    }

    return {
      map: canvas,
      isSprite: true,
      defaults: {
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.0,
      },
    };
  }

  function generateSoftGlow() {
    const size = 128;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0.0, "rgba(255, 252, 232, 1.0)");
    grad.addColorStop(0.22, "rgba(255, 224, 152, 0.85)");
    grad.addColorStop(0.55, "rgba(255, 166, 72, 0.32)");
    grad.addColorStop(1.0, "rgba(255, 110, 30, 0.0)");

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return { map: canvas, isSprite: true };
  }

  function generateSmokePuff() {
    const size = 128;
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);

    const rng = makeRng(1409);
    for (let i = 0; i < 9; i += 1) {
      const ox = size * 0.5 + (rng() - 0.5) * 34;
      const oy = size * 0.5 + (rng() - 0.5) * 34;
      const rad = 24 + rng() * 22;
      const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad);
      grad.addColorStop(0, "rgba(235, 238, 242, 0.34)");
      grad.addColorStop(0.55, "rgba(205, 212, 218, 0.16)");
      grad.addColorStop(1, "rgba(180, 188, 196, 0.0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    return { map: canvas, isSprite: true };
  }

  const GENERATORS = {
    timberPlanks: generateTimberPlanks,
    darkLogs: generateDarkLogs,
    thatchRoof: generateThatchRoof,
    stoneWall: generateStoneWall,
    sailCloth: generateSailCloth,
    ironMetal: generateIronMetal,
    grassBlade: generateGrassBlade,
    softGlow: generateSoftGlow,
    smokePuff: generateSmokePuff,
  };

  const assetCache = new Map();
  const textureCache = new Map();
  const materialCache = new Map();

  function getOrBuildAsset(name) {
    if (assetCache.has(name)) {
      return assetCache.get(name);
    }
    const gen = GENERATORS[name];
    if (!gen) {
      throw new Error(`Unknown procedural texture: ${name}`);
    }
    const built = gen();
    assetCache.set(name, built);
    return built;
  }

  function buildCanvasTexture(canvas, repeatX, repeatY, isColor, isSprite) {
    const tex = new THREE.CanvasTexture(canvas);
    if (isSprite) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function getTexture(name, repeatX = 1, repeatY = 1, channel = "map") {
    const key = `${name}:${channel}:${repeatX}:${repeatY}`;
    if (textureCache.has(key)) {
      return textureCache.get(key);
    }
    const asset = getOrBuildAsset(name);
    const canvas = asset[channel];
    if (!canvas) {
      return null;
    }
    const isColor = channel === "map";
    const tex = buildCanvasTexture(canvas, repeatX, repeatY, isColor, Boolean(asset.isSprite));
    textureCache.set(key, tex);
    return tex;
  }

  function getMaterial(name, opts = {}) {
    const repeatX = opts.repeatX ?? 1;
    const repeatY = opts.repeatY ?? 1;
    const cacheKey = `${name}:${JSON.stringify(opts)}`;
    if (materialCache.has(cacheKey)) {
      return materialCache.get(cacheKey);
    }

    const asset = getOrBuildAsset(name);
    const params = {
      ...(asset.defaults || {}),
      map: getTexture(name, repeatX, repeatY, "map"),
    };

    if (asset.bumpMap) {
      params.bumpMap = getTexture(name, repeatX, repeatY, "bumpMap");
    }
    if (asset.roughnessMap) {
      params.roughnessMap = getTexture(name, repeatX, repeatY, "roughnessMap");
    }

    for (const [k, v] of Object.entries(opts)) {
      if (k === "repeatX" || k === "repeatY") continue;
      params[k] = v;
    }

    const material = new THREE.MeshStandardMaterial(params);
    materialCache.set(cacheKey, material);
    return material;
  }

  function clearCache() {
    for (const tex of textureCache.values()) {
      tex.dispose();
    }
    for (const mat of materialCache.values()) {
      mat.dispose();
    }
    textureCache.clear();
    materialCache.clear();
    assetCache.clear();
  }

  const ProceduralTextures = {
    getTexture,
    getMaterial,
    clearCache,
  };

  namespace.ProceduralTextures = ProceduralTextures;
})(window.VikingGame = window.VikingGame || {});
