// Stylized Ghibli PBR + Procedural Normal Map & Roughness Map Kit
// Minimizes geometry polygon needs by encoding plank seams, tatami weave, quilt stitching,
// plaster trowel relief, rock fractures, and grass tufts into tangent-space Normal + Roughness maps.

export function createMaterialKit(THREE) {
  // 4-step gradient map retained for compatibility if any custom shader/sprite reads it
  const gradData = new Uint8Array([
    162, 162, 162, 255,
    198, 198, 198, 255,
    234, 234, 234, 255,
    255, 255, 255, 255,
  ]);
  const gradientMap = new THREE.DataTexture(gradData, 4, 1, THREE.RGBAFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;

  // Deterministic fast hash noise for seamless procedural PBR maps
  function hash2(x, y, seed = 1337) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function valueNoiseTileable(u, v, freqX, freqY, seed = 1337) {
    const x = u * freqX;
    const y = v * freqY;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const ix0 = ((x0 % freqX) + freqX) % freqX;
    const ix1 = (ix0 + 1) % freqX;
    const iy0 = ((y0 % freqY) + freqY) % freqY;
    const iy1 = (iy0 + 1) % freqY;

    const n00 = hash2(ix0, iy0, seed);
    const n10 = hash2(ix1, iy0, seed);
    const n01 = hash2(ix0, iy1, seed);
    const n11 = hash2(ix1, iy1, seed);

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  }

  function fbmTileable(u, v, baseFreq, octaves = 3, seed = 1337) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let fx = baseFreq;
    let fy = baseFreq;
    for (let o = 0; o < octaves; o++) {
      sum += amp * valueNoiseTileable(u, v, fx, fy, seed + o * 97);
      norm += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / norm;
  }

  function makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  }

  // Convert a floating-point height buffer [w * h] in [0..1] into a seamless Tangent-Space Normal Map + Roughness Map
  function buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, strength = 2.2, repeatX = 1, repeatY = 1) {
    const normData = new Uint8Array(w * h * 4);
    const roughData = new Uint8Array(w * h * 4);

    const sampleH = (x, y) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return heightBuf[wy * w + wx];
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        // 3x3 Sobel filter for smooth, alias-free normal slopes
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
        const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

        let nx = -dX * strength;
        let ny = dY * strength;
        let nz = 1.0;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        const o = idx * 4;
        normData[o] = Math.round((nx * 0.5 + 0.5) * 255);
        normData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normData[o + 3] = 255;

        const rv = Math.max(0, Math.min(255, Math.round(roughBuf[idx] * 255)));
        roughData[o] = rv;
        roughData[o + 1] = rv;
        roughData[o + 2] = rv;
        roughData[o + 3] = 255;
      }
    }

    const normalMap = new THREE.DataTexture(normData, w, h, THREE.RGBAFormat);
    normalMap.colorSpace = THREE.NoColorSpace;
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(repeatX, repeatY);
    normalMap.minFilter = THREE.LinearMipmapLinearFilter;
    normalMap.magFilter = THREE.LinearFilter;
    normalMap.generateMipmaps = true;
    normalMap.needsUpdate = true;

    const roughnessMap = new THREE.DataTexture(roughData, w, h, THREE.RGBAFormat);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(repeatX, repeatY);
    roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
    roughnessMap.magFilter = THREE.LinearFilter;
    roughnessMap.generateMipmaps = true;
    roughnessMap.needsUpdate = true;

    return { normalMap, roughnessMap };
  }

  // Registry mapping each albedo texture -> its paired PBR { normalMap, roughnessMap, normalScale, roughness }
  const pbrRegistry = new Map();

  // 1. Wood Plank Albedo + Beveled Groove & Grain Normal/Roughness Maps
  function woodPbrSet(baseHex = '#B88456', grainHex = '#96653B', planks = 6, seed = 101) {
    const w = 256;
    const h = 256;
    const albedo = makeCanvasTex(w, h, (ctx) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      const pw = h / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,225,0.07)' : 'rgba(60,30,10,0.06)';
        ctx.fillRect(0, i * pw, w, pw);
        ctx.strokeStyle = 'rgba(68,38,16,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, i * pw);
        ctx.lineTo(w, i * pw);
        ctx.stroke();
      }
      ctx.strokeStyle = grainHex;
      ctx.globalAlpha = 0.17;
      for (let g = 0; g < 72; g++) {
        const y = hash2(g, 1, seed) * h;
        ctx.lineWidth = 1 + hash2(g, 2, seed) * 1.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.33, y + (hash2(g, 3, seed) - 0.5) * 10,
          w * 0.66, y + (hash2(g, 4, seed) - 0.5) * 10,
          w, y
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });

    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    const pw = h / planks;
    for (let y = 0; y < h; y++) {
      const plankIdx = Math.floor(y / pw);
      const py = (y % pw) / pw;
      // Beveled plank seam dip near py = 0 and py = 1
      const seamDist = Math.min(py, 1 - py);
      const seamBevel = Math.min(1, seamDist / 0.07);
      const plankVar = (hash2(plankIdx, 9, seed) - 0.5) * 0.08;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const grain = fbmTileable(u, v * 3.5, 8, 3, seed) * 0.22;
        const fineRing = Math.sin((v * planks * 5.0 + grain * 2.2) * Math.PI * 2) * 0.06;
        const hVal = Math.max(0, Math.min(1, 0.55 * seamBevel + grain + fineRing + plankVar));
        heightBuf[y * w + x] = hVal;
        roughBuf[y * w + x] = 0.62 + (1 - seamBevel) * 0.22 + (0.5 - grain) * 0.16;
      }
    }
    const maps = buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 2.1);
    pbrRegistry.set(albedo, { ...maps, normalScale: 0.72, roughness: 0.74 });
    return albedo;
  }

  // 2. Tatami Woven Rush Mat Albedo + Igusa Reed Weave Normal/Roughness Maps
  function tatamiPbrSet(tintHex = '#C8CF85', seed = 303) {
    const w = 256;
    const h = 256;
    const borderPx = 15;
    const albedo = makeCanvasTex(w, h, (ctx) => {
      ctx.fillStyle = tintHex;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? 'rgba(95,110,48,0.13)' : 'rgba(255,252,220,0.11)';
        ctx.fillRect(0, y, w, 1.5);
      }
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(115,128,60,0.07)';
        ctx.fillRect(x, 0, 2, h);
      }
      ctx.fillStyle = '#4E6B48';
      ctx.fillRect(0, 0, borderPx, h);
      ctx.fillRect(w - borderPx, 0, borderPx, h);
      ctx.strokeStyle = 'rgba(30,45,28,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    });

    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const isHeri = x < borderPx || x >= w - borderPx;
        if (isHeri) {
          const clothWeave = ((x + y) % 3 === 0 ? 0.08 : 0) + fbmTileable(x / w, y / h, 16, 2, seed) * 0.08;
          heightBuf[y * w + x] = 0.74 + clothWeave;
          roughBuf[y * w + x] = 0.86;
        } else {
          // Horizontal igusa reed cylinders + vertical warp thread dips every 16px
          const reedPhase = (y % 4) / 4;
          const reedProfile = Math.sin(reedPhase * Math.PI);
          const warpDip = (x % 16 < 2) ? -0.18 : 0.0;
          const micro = (fbmTileable(x / w, y / h, 12, 2, seed) - 0.5) * 0.08;
          heightBuf[y * w + x] = Math.max(0, Math.min(1, 0.48 + reedProfile * 0.34 + warpDip + micro));
          roughBuf[y * w + x] = 0.76 + (1 - reedProfile) * 0.14;
        }
      }
    }
    const maps = buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 2.4);
    pbrRegistry.set(albedo, { ...maps, normalScale: 0.85, roughness: 0.82 });
    return albedo;
  }

  // 3. Hand-Troweled Japanese Warm Shikkui Plaster Wall Albedo + Stucco Normal/Roughness
  const plasterTex = (() => {
    const w = 256;
    const h = 256;
    const albedo = makeCanvasTex(w, h, (ctx) => {
      ctx.fillStyle = '#FBF2E1';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const x = hash2(i, 1, 505) * w;
        const y = hash2(i, 2, 505) * h;
        const r = 4 + hash2(i, 3, 505) * 16;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(232,214,184,0.12)' : 'rgba(255,253,246,0.16)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbmTileable(x / w, y / h, 10, 3, 505);
        heightBuf[y * w + x] = n;
        roughBuf[y * w + x] = 0.88 + (1 - n) * 0.09;
      }
    }
    const maps = buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 1.15);
    pbrRegistry.set(albedo, { ...maps, normalScale: 0.36, roughness: 0.90 });
    return albedo;
  })();

  // 4. Watercolor Meadow Grass Albedo + Soft Tuft Normal/Roughness
  const grassTex = (() => {
    const w = 256;
    const h = 256;
    const albedo = makeCanvasTex(w, h, (ctx) => {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, w * 0.6);
      g.addColorStop(0, '#8EBE66');
      g.addColorStop(0.65, '#74A952');
      g.addColorStop(1, '#588B42');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 480; i++) {
        const x = hash2(i, 1, 707) * w;
        const y = hash2(i, 2, 707) * h;
        const rad = 3 + hash2(i, 3, 707) * 11;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(176,216,112,0.18)' : 'rgba(62,106,46,0.14)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tuft = fbmTileable(x / w, y / h, 14, 3, 707);
        heightBuf[y * w + x] = tuft;
        roughBuf[y * w + x] = 0.78 + (1 - tuft) * 0.16;
      }
    }
    const maps = buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 1.85);
    pbrRegistry.set(albedo, { ...maps, normalScale: 0.62, roughness: 0.86 });
    return albedo;
  })();

  // 5. Quilted Futon Albedo + Puffy Stitched Pillow Normal/Roughness
  const futonTex = (() => {
    const w = 256;
    const h = 256;
    const step = 42;
    const albedo = makeCanvasTex(w, h, (ctx) => {
      ctx.fillStyle = '#F3DEC3';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(172,132,96,0.34)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    });
    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    const cells = 6;
    for (let y = 0; y < h; y++) {
      const cy = ((y / h) * cells) % 1;
      const puffY = Math.sin(cy * Math.PI);
      for (let x = 0; x < w; x++) {
        const cx = ((x / w) * cells) % 1;
        const puffX = Math.sin(cx * Math.PI);
        const weave = fbmTileable(x / w, y / h, 24, 2, 909) * 0.08;
        const puff = Math.pow(Math.max(0, puffX * puffY), 0.55) * 0.82 + weave;
        heightBuf[y * w + x] = puff;
        roughBuf[y * w + x] = 0.84 + (1 - puff) * 0.12;
      }
    }
    const maps = buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 2.8);
    pbrRegistry.set(albedo, { ...maps, normalScale: 0.95, roughness: 0.88 });
    return albedo;
  })();

  // 6. Craggy Stone / Rock Fracture Normal + Roughness Map (for low-poly cliff & stepping stones!)
  const rockPbr = (() => {
    const w = 128;
    const h = 128;
    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n1 = fbmTileable(x / w, y / h, 6, 3, 1212);
        const ridge = 1.0 - Math.abs(n1 * 2 - 1);
        heightBuf[y * w + x] = ridge * 0.7 + n1 * 0.3;
        roughBuf[y * w + x] = 0.82 + (1 - ridge) * 0.15;
      }
    }
    return buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 2.5, 2, 2);
  })();

  // 7. Subtle Organic Brush/Paper Micro-Normal Map (gives solid-colored wood/cloth/foliage warm tactile PBR grain)
  const microGrainPbr = (() => {
    const w = 128;
    const h = 128;
    const heightBuf = new Float32Array(w * h);
    const roughBuf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbmTileable(x / w, y / h, 12, 2, 1618);
        heightBuf[y * w + x] = n;
        roughBuf[y * w + x] = 0.76 + (1 - n) * 0.14;
      }
    }
    return buildNormalAndRoughnessFromHeight(w, h, heightBuf, roughBuf, 0.95, 2, 2);
  })();

  const woodFloorTex = woodPbrSet('#C49363', '#9A6B40', 8, 111);
  const darkTimberTex = woodPbrSet('#8D5E38', '#684224', 4, 222);
  const lightWoodTex = woodPbrSet('#CFA273', '#A8794B', 5, 333);
  const tatamiTexA = tatamiPbrSet('#C8CF85', 444);
  const tatamiTexB = tatamiPbrSet('#BFC87D', 555);

  // Stylized Ghibli PBR factory: upgrades toon/std calls to normal-mapped + roughness-mapped MeshStandardMaterial
  function createStylizedPbr(color, opts = {}) {
    const { gradientMap: _unusedGrad, ...rest } = opts;
    const pbr = rest.map ? pbrRegistry.get(rest.map) : null;

    const matOpts = {
      color,
      roughness: pbr ? pbr.roughness : 0.82,
      metalness: 0.03,
      ...rest,
    };

    if (pbr && !matOpts.normalMap) {
      matOpts.normalMap = pbr.normalMap;
      matOpts.roughnessMap = pbr.roughnessMap;
      matOpts.normalScale = new THREE.Vector2(pbr.normalScale, pbr.normalScale);
    } else if (!matOpts.normalMap && !matOpts.transparent) {
      if (matOpts.flatShading) {
        // Low-poly rocks get crisp mineral normal detail on top of flat facets
        matOpts.normalMap = rockPbr.normalMap;
        matOpts.roughnessMap = rockPbr.roughnessMap;
        matOpts.normalScale = new THREE.Vector2(0.55, 0.55);
      } else {
        matOpts.normalMap = microGrainPbr.normalMap;
        matOpts.roughnessMap = microGrainPbr.roughnessMap;
        matOpts.normalScale = new THREE.Vector2(0.22, 0.22);
      }
    }

    return new THREE.MeshStandardMaterial(matOpts);
  }

  function toon(color, opts = {}) {
    return createStylizedPbr(color, opts);
  }

  function std(color, opts = {}) {
    return createStylizedPbr(color, opts);
  }

  // Subtle hand-drawn sepia ink edges with clip-space Z-bias so lines NEVER Z-fight their host faces!
  const inkLineMat = new THREE.LineBasicMaterial({
    color: 0x4a3525,
    transparent: true,
    opacity: 0.20,
    depthWrite: false,
  });
  inkLineMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      gl_Position.z -= 0.00025 * gl_Position.w;`
    );
  };

  function addInkEdges(mesh, thresholdAngle = 32) {
    if (!mesh || !mesh.geometry) return;
    // Skip ink wireframes on curved multi-segment spheres/tubes to save draw calls & line vertices
    const vertCount = mesh.geometry.attributes?.position?.count || 0;
    if (vertCount > 180) return;
    const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
    const line = new THREE.LineSegments(edges, inkLineMat);
    line.raycast = () => {};
    line.userData.isInkEdge = true;
    mesh.add(line);
    return line;
  }

  return {
    gradientMap,
    makeCanvasTex,
    buildNormalAndRoughnessFromHeight,
    woodFloorTex,
    darkTimberTex,
    lightWoodTex,
    tatamiTexA,
    tatamiTexB,
    plasterTex,
    grassTex,
    futonTex,
    rockPbr,
    microGrainPbr,
    toon,
    std,
    addInkEdges,
  };
}
