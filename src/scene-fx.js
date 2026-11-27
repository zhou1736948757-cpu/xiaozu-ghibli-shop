// Studio Ghibli (Kazuo Oga) Unified Ray-Direction Atmospheric Sky,
// Fractal Domain-Warped Cumulonimbus Cloud Cathedral & Infinite Perspective Cloud Sea Shader.

const ZONE_PHASES = {
  materials: 0.0,
  software: 1.8,
  tip: 3.6,
  follow: 0.9,
};

/**
 * 1. Unified Kazuo Oga Sky + Fractal Cumulonimbus + Infinite Perspective Cloud Sea Dome
 * Computes true camera ray `dir = normalize(worldPos - cameraPosition)` so:
 * - Upper 63% of viewport is pure, luminous Studio Ghibli cobalt-to-cerulean sky (#2662BA -> #5AA1E2 -> #9BD0F2 -> #F6F1E5)
 * - Rising from the horizon on the right is a 6-octave domain-warped billow-FBM Cumulonimbus Cloud Cathedral
 *   (frothy fractal cauliflower edges, warm cream sunlit tops #FFF9EC, cool lavender-blue bellies #95ABD4, ZERO circle artifacts!)
 * - Below the horizon line (dir.y < uHorizonY) stretches an infinite ray-cast stratocumulus cloud sea with true perspective foreshortening!
 */
export function createGhibliSkyDome(THREE) {
  const uniforms = {
    uTime: { value: 0 },
    uHorizonY: { value: -0.54 },
  };

  const domeGeo = new THREE.SphereGeometry(210, 40, 28);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHorizonY;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      // 6-octave billowy cauliflower FBM for authentic Kazuo Oga gouache cloud silhouettes
      float fbmBillow(vec2 p) {
        float sum = 0.0;
        float amp = 0.52;
        mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 6; i++) {
          float n = vnoise(p);
          // Soft puffy billow lobes without harsh creases
          float billow = 1.0 - abs(n * 2.0 - 1.0) * 0.42;
          sum += amp * billow;
          p = m * p * 2.07 + vec2(2.3, 5.7);
          amp *= 0.50;
        }
        return sum;
      }

      void main() {
        vec3 dir = normalize(vWorldPos - cameraPosition);
        // Elevation above calibrated horizon (dir.y = uHorizonY sits ~63% down screen in Overview!)
        float elev = dir.y - uHorizonY;

        // Azimuth coordinate around the sky [-PI, PI]
        // Note: camera looks roughly toward (-0.52, -0.46, -0.72) -> center azimuth ≈ -2.19 rad
        float az = atan(dir.x, dir.z);

        // --- A. Pure Studio Ghibli Summer Sky Scattering ---
        vec3 colZenith  = vec3(0.149, 0.388, 0.737); // #2663BC deep summer cobalt
        vec3 colUpper   = vec3(0.329, 0.616, 0.882); // #549DE1 vibrant Miyazaki cerulean
        vec3 colMid     = vec3(0.588, 0.804, 0.945); // #96CDF1 clear sky azure
        vec3 colLow     = vec3(0.816, 0.906, 0.969); // #D0E7F7 pale milky azure
        vec3 colHorizon = vec3(0.969, 0.945, 0.898); // #F7F1E5 warm cream horizon haze
        vec3 colPeach   = vec3(0.992, 0.906, 0.816); // #FDE7D0 warm afternoon sun glow

        float hSky = max(0.0, elev * 3.1);
        vec3 sky = mix(colHorizon, colLow, smoothstep(0.0, 0.11, hSky));
        sky = mix(sky, colMid, smoothstep(0.08, 0.28, hSky));
        sky = mix(sky, colUpper, smoothstep(0.24, 0.56, hSky));
        sky = mix(sky, colZenith, smoothstep(0.50, 0.92, hSky));

        // Warm solar halo toward the right-back sun (az ≈ -2.92)
        float dAzSun = sin(az + 2.92);
        float sunGlow = exp(-dAzSun * dAzSun * 5.0) * exp(-abs(elev) * 6.5);
        sky = mix(sky, colPeach, sunGlow * 0.30);

        // Subtle wispy high-altitude cirrus streaks in upper-left sky
        if (elev > 0.06) {
          vec2 cirrusUV = vec2(az * 3.2 - uTime * 0.004, elev * 9.5);
          float cir = fbmBillow(cirrusUV * vec2(1.4, 2.8));
          float cirMask = smoothstep(0.68, 0.85, cir) * smoothstep(0.08, 0.22, elev) * smoothstep(0.55, 0.25, elev);
          sky = mix(sky, vec3(0.98, 0.98, 0.99), cirMask * 0.26);
        }

        // --- B. Colossal Fractal Kazuo Oga Cumulonimbus Tower on Right Horizon ---
        if (elev > -0.03) {
          // Camera center is az ≈ -2.50; right third of screen is az ≈ -2.86 .. -3.08
          float dAzMain = atan(sin(az - (-2.94)), cos(az - (-2.94)));
          float dAzLeft = atan(sin(az - (-1.92)), cos(az - (-1.92)));

          vec2 qUv = vec2(az * 6.8 - uTime * 0.005, elev * 7.8);
          float warpX = fbmBillow(qUv * 1.4 + vec2(4.1, 1.9)) - 0.55;
          float warpY = fbmBillow(qUv * 1.4 + vec2(8.3, 6.2)) - 0.55;
          vec2 cUv = qUv + vec2(warpX, warpY) * 0.52;

          float detail = fbmBillow(cUv * 2.5);
          float fineEdge = fbmBillow(cUv * 5.6) * 0.12;

          // Focused right-third cathedral tower + subtle low distant left cumulus bank
          float mainEnv = exp(-pow(dAzMain / 0.135, 2.0)) * 0.245
                        + exp(-pow((dAzMain + 0.11) / 0.11, 2.0)) * 0.145
                        + exp(-pow((dAzMain - 0.12) / 0.10, 2.0)) * 0.135;
          float leftEnv = exp(-pow(dAzLeft / 0.14, 2.0)) * 0.085;
          float towerHeight = max(mainEnv, leftEnv);

          float cloudField = (towerHeight - elev) * 3.1 + (detail - 0.56) * 0.52 + fineEdge;
          float baseCut = smoothstep(-0.02, 0.022, elev);
          float cloudAlpha = smoothstep(0.03, 0.12, cloudField) * baseCut;

          if (cloudAlpha > 0.005) {
            // Rich internal cauliflower 3D self-shadowing (warm cream upper-right -> lavender-blue lower-left)
            float subLobe = fbmBillow(cUv * 3.4);
            float subLit = fbmBillow(cUv * 3.4 + vec2(-0.35, 0.38));
            float lobeSlope = clamp((subLobe - subLit) * 4.2 + 0.48, 0.0, 1.0);
            float hNorm = clamp(elev / max(0.06, towerHeight), 0.0, 1.0);
            float sunLit = clamp(lobeSlope * 0.62 + hNorm * 0.48, 0.0, 1.0);

            vec3 cCream   = vec3(1.000, 0.976, 0.918); // #FFF9EA sunlit cream top
            vec3 cWarmMid = vec3(0.933, 0.910, 0.902); // #EEE8E6 warm gouache mid
            vec3 cLav     = vec3(0.608, 0.698, 0.859); // #9BB2DB lavender belly
            vec3 cDeepLav = vec3(0.494, 0.592, 0.788); // #7E97C9 sculpted shadow valley

            vec3 cloudCol = mix(cDeepLav, cLav, smoothstep(0.16, 0.42, sunLit));
            cloudCol = mix(cloudCol, cWarmMid, smoothstep(0.40, 0.62, sunLit));
            cloudCol = mix(cloudCol, cCream, smoothstep(0.58, 0.80, sunLit));

            float baseMist = 1.0 - smoothstep(0.0, 0.055, elev);
            cloudCol = mix(cloudCol, colHorizon, baseMist * 0.68);

            sky = mix(sky, cloudCol, cloudAlpha * 0.97);
          }
        }

        // --- C. Infinite Perspective-Foreshortened Rolling Stratocumulus Cloud Sea Below Horizon ---
        if (elev < 0.015) {
          float below = max(0.002, -elev);
          // Perspective ray-plane intersection onto virtual cloud deck
          vec2 planeXZ = dir.xz / below * 3.4 + vec2(uTime * 0.025, -uTime * 0.016);
          float seaN = fbmBillow(planeXZ * 0.55);
          float seaSun = fbmBillow(planeXZ * 0.55 + vec2(-0.26, -0.22));
          float seaLit = clamp((seaN - seaSun) * 3.4 + 0.54, 0.0, 1.0);

          vec3 sCrest  = vec3(0.996, 0.973, 0.925); // #FEF8EC sunlit cloud-top pillows
          vec3 sMid    = vec3(0.863, 0.898, 0.957); // #DCE5F4 soft cool mist
          vec3 sValley = vec3(0.635, 0.706, 0.847); // #A2B4D8 lavender-blue cloud troughs

          vec3 seaCol = mix(sValley, sMid, smoothstep(0.42, 0.62, seaN));
          seaCol = mix(seaCol, sCrest, smoothstep(0.56, 0.80, seaN * 0.62 + seaLit * 0.50));

          // Distance atmospheric perspective fade into warm milky horizon (#F7F1E5)
          float distFade = exp(-below * 6.8);
          seaCol = mix(seaCol, colHorizon, clamp(distFade, 0.0, 1.0));

          float seaBlend = smoothstep(0.015, -0.022, elev);
          sky = mix(sky, seaCol, seaBlend);
        }

        // IGN dithering
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        sky += (ign - 0.5) / 255.0 * 2.0;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(domeGeo, domeMat);
  mesh.name = 'GhibliUnifiedSkyAndCloudSea';
  mesh.renderOrder = -30;
  mesh.raycast = () => {};

  return {
    mesh,
    uniforms,
  };
}

/**
 * 2. Distant Aerial-Perspective Floating Islets & Gliding High-Altitude Swallows
 */
export function createCloudSea(THREE, _mats, skyUniforms = null) {
  const group = new THREE.Group();
  group.name = 'DistantIsletsAndSwallows';

  // --- A. Subtle Distant Hazed Floating Rock Islets along the Right Cloud-Sea Horizon ---
  const isletGroup = new THREE.Group();
  const isletGrassMat = new THREE.MeshBasicMaterial({ color: '#8AB39C', toneMapped: false, fog: false });
  const isletCliffMat = new THREE.MeshBasicMaterial({ color: '#8FA6C8', toneMapped: false, fog: false });

  const distantIslets = [
    { x: -1.8, y: -11.4, z: -26.5, s: 0.68, ph: 0.5 },
    { x: 3.4, y: -12.6, z: -31.0, s: 0.52, ph: 2.1 },
    { x: -5.8, y: -13.5, z: -34.5, s: 0.40, ph: 3.8 },
  ];
  const isletRefs = [];
  for (const isl of distantIslets) {
    const g = new THREE.Group();
    const rockGeo = new THREE.DodecahedronGeometry(1.12 * isl.s, 0);
    rockGeo.scale(1.15, 0.82, 1.0);
    const rock = new THREE.Mesh(rockGeo, isletCliffMat);
    rock.position.y = -0.68 * isl.s;

    const capGeo = new THREE.CylinderGeometry(1.28 * isl.s, 1.05 * isl.s, 0.22 * isl.s, 7);
    const cap = new THREE.Mesh(capGeo, isletGrassMat);
    cap.position.y = 0.22 * isl.s;
    g.add(rock, cap);
    g.position.set(isl.x, isl.y, isl.z);
    g.traverse((o) => {
      o.raycast = () => {};
    });
    isletGroup.add(g);
    isletRefs.push({ g, by: isl.y, ph: isl.ph });
  }
  group.add(isletGroup);

  // --- B. Two Distant Gliding Swallows in the Upper-Right Cerulean Sky ---
  const birdGroup = new THREE.Group();
  const birdMat = new THREE.MeshBasicMaterial({
    color: '#2A4365',
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0, 0.22, 0.05, -0.06, 0.08, 0.0, 0.07], 3)
  );
  const birds = [];
  for (let b = 0; b < 2; b++) {
    const bg = new THREE.Group();
    const wL = new THREE.Mesh(wingGeo, birdMat);
    const wR = new THREE.Mesh(wingGeo, birdMat);
    wR.scale.x = -1;
    bg.add(wL, wR);
    bg.scale.setScalar(b === 0 ? 1.0 : 0.78);
    bg.traverse((o) => {
      o.raycast = () => {};
    });
    birdGroup.add(bg);
    birds.push({ bg, wL, wR, offset: b * 1.3 });
  }
  group.add(birdGroup);

  let targetHorizonY = -0.54;
  function setPostMode(isPost) {
    targetHorizonY = isPost ? -0.26 : -0.54;
    isletGroup.visible = !isPost;
  }

  function update(elapsed, delta = 0.016) {
    if (skyUniforms) {
      skyUniforms.uTime.value = elapsed;
      skyUniforms.uHorizonY.value +=
        (targetHorizonY - skyUniforms.uHorizonY.value) * Math.min(1, delta * 5.2);
    }

    for (const isl of isletRefs) {
      isl.g.position.y = isl.by + Math.sin(elapsed * 0.65 + isl.ph) * 0.09;
    }

    for (let i = 0; i < birds.length; i++) {
      const bd = birds[i];
      const t = elapsed * 0.14 + bd.offset;
      bd.bg.position.set(
        -0.8 + Math.cos(t) * 2.2 + i * 1.3,
        3.7 + Math.sin(t * 1.6) * 0.22 + i * 0.42,
        -11.2 + Math.sin(t) * 1.6 - i * 1.1
      );
      bd.bg.rotation.y = -t + Math.PI * 0.5;
      const flap = Math.sin(elapsed * 5.2 + i * 2.1) * 0.34;
      bd.wL.rotation.z = flap;
      bd.wR.rotation.z = -flap;
    }
  }

  return { group, update, setPostMode };
}

export function createSkyTitleSign(THREE) {
  const group = new THREE.Group();
  return { group, update() {}, updateSkyTitleLang() {} };
}

export function createQuestMarker(THREE, _mats, _cfg, anchorPos) {
  const group = new THREE.Group();
  if (anchorPos) group.position.copy(anchorPos);
  return { group, update() {}, updateQuestLang() {} };
}

/**
 * 3. Gentle Warm Rim Glow on Hovered / Active Furniture
 */
export function attachZoneEdgeGlow(THREE, targetObject, zoneName, hexColor = 0xffdfa0) {
  const phase = ZONE_PHASES[zoneName] ?? 0;
  if (!targetObject) return { group: null, update() {} };

  targetObject.userData.zone = zoneName;
  targetObject.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(targetObject.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const vTmp = new THREE.Vector3();

  const lineChunks = [];
  let totalLineFloats = 0;

  targetObject.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    if (child.userData.isGlowHelper || child.userData.isInkEdge) return;
    // Skip transparent VFX meshes (e.g. unscaled steam spheres!) so they never bake giant wireframe cages
    if (child.material && !Array.isArray(child.material) && child.material.transparent) return;
    child.userData.zone = zoneName;

    const vertCount = child.geometry.attributes?.position?.count || 0;
    if (vertCount > 320) return;

    relMat.multiplyMatrices(invRoot, child.matrixWorld);
    const eGeo = new THREE.EdgesGeometry(child.geometry, 38);
    const ePos = eGeo.attributes.position;
    if (ePos && ePos.count > 0) {
      const eArr = new Float32Array(ePos.count * 3);
      for (let i = 0; i < ePos.count; i++) {
        vTmp.fromBufferAttribute(ePos, i).applyMatrix4(relMat);
        eArr[i * 3] = vTmp.x;
        eArr[i * 3 + 1] = vTmp.y;
        eArr[i * 3 + 2] = vTmp.z;
      }
      lineChunks.push(eArr);
      totalLineFloats += eArr.length;
    }
    eGeo.dispose();
  });

  const overlayGroup = new THREE.Group();
  overlayGroup.userData.isGlowHelper = true;
  targetObject.add(overlayGroup);

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  edgeLineMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      gl_Position.z -= 0.00035 * gl_Position.w;`
    );
  };

  if (totalLineFloats > 0) {
    const merged = new Float32Array(totalLineFloats);
    let off = 0;
    for (const c of lineChunks) {
      merged.set(c, off);
      off += c.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(merged, 3));
    const lines = new THREE.LineSegments(geo, edgeLineMat);
    lines.raycast = () => {};
    lines.userData.isGlowHelper = true;
    overlayGroup.add(lines);
  }

  let currentInt = 0;
  function update(elapsed, delta, isHovered, _isSelected) {
    // Only show crisp subtle hover highlight (never strobing wireframe clutter during resting or open-panel states!)
    const target = isHovered ? 0.34 : 0.0;
    currentInt += (target - currentInt) * Math.min(1, delta * 8.0);
    edgeLineMat.opacity = currentInt;
    overlayGroup.visible = currentInt > 0.015;
  }

  return { group: overlayGroup, update };
}

/**
 * 4. Warm Afternoon Volumetric Window Sunbeams & Golden Dust Motes
 */
export function createSunbeamsAndMotes(THREE) {
  const group = new THREE.Group();
  group.name = 'SunbeamsAndDustMotes';

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 512;
  const bCtx = beamCanvas.getContext('2d');
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 512);
  bGrad.addColorStop(0.0, 'rgba(255, 246, 218, 0.0)');
  bGrad.addColorStop(0.18, 'rgba(255, 243, 206, 0.24)');
  bGrad.addColorStop(0.65, 'rgba(255, 238, 192, 0.11)');
  bGrad.addColorStop(1.0, 'rgba(255, 238, 192, 0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 128, 512);

  const hMask = bCtx.createLinearGradient(0, 0, 128, 0);
  hMask.addColorStop(0.0, 'rgba(0,0,0,1)');
  hMask.addColorStop(0.24, 'rgba(0,0,0,0)');
  hMask.addColorStop(0.76, 'rgba(0,0,0,0)');
  hMask.addColorStop(1.0, 'rgba(0,0,0,1)');
  bCtx.globalCompositeOperation = 'destination-out';
  bCtx.fillStyle = hMask;
  bCtx.fillRect(0, 0, 128, 512);
  bCtx.globalCompositeOperation = 'source-over';

  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;

  const beamSpecs = [
    { pos: [3.62, 2.08, -0.82], rot: [0.06, 0.18, 0.56], w: 1.55, h: 4.1, baseOp: 0.46, phase: 0.0 },
    { pos: [3.28, 1.88, -0.18], rot: [0.08, -0.22, 0.58], w: 1.35, h: 3.9, baseOp: 0.36, phase: 1.6 },
    { pos: [-1.85, 2.02, -2.55], rot: [0.46, 0.24, 0.16], w: 1.65, h: 3.7, baseOp: 0.32, phase: 3.1 },
  ];

  const beams = [];
  for (const spec of beamSpecs) {
    const mat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: spec.baseOp,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
    mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    mesh.raycast = () => {};
    group.add(mesh);
    beams.push({ mat, baseOp: spec.baseOp, phase: spec.phase });
  }

  const moteCount = 64;
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mCtx = moteCanvas.getContext('2d');
  const mGrad = mCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mGrad.addColorStop(0.0, 'rgba(255, 252, 236, 1)');
  mGrad.addColorStop(0.45, 'rgba(255, 228, 152, 0.78)');
  mGrad.addColorStop(1.0, 'rgba(255, 220, 130, 0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  moteTex.colorSpace = THREE.SRGBColorSpace;

  const positions = new Float32Array(moteCount * 3);
  const seeds = [];
  for (let i = 0; i < moteCount; i++) {
    const inStudy = i < 40;
    const x = inStudy ? 1.2 + Math.random() * 3.1 : -3.6 + Math.random() * 3.1;
    const y = 0.75 + Math.random() * 2.5;
    const z = inStudy ? -2.4 + Math.random() * 4.2 : -3.1 + Math.random() * 4.2;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    seeds.push({ bx: x, by: y, bz: z, sp: 0.35 + Math.random() * 0.45, ph: Math.random() * Math.PI * 2 });
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    color: 0xffebb0,
    size: 0.085,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.raycast = () => {};
  group.add(motePoints);

  function update(elapsed) {
    for (const b of beams) {
      b.mat.opacity = b.baseOp * (0.88 + 0.12 * Math.sin(elapsed * 0.8 + b.phase));
    }
    const posAttr = moteGeo.getAttribute('position');
    const arr = posAttr.array;
    for (let i = 0; i < moteCount; i++) {
      const s = seeds[i];
      arr[i * 3] = s.bx + Math.sin(elapsed * s.sp + s.ph) * 0.14;
      arr[i * 3 + 1] = s.by + Math.cos(elapsed * s.sp * 0.8 + s.ph) * 0.12;
      arr[i * 3 + 2] = s.bz + Math.sin(elapsed * s.sp * 0.6 + s.ph * 1.3) * 0.14;
    }
    posAttr.needsUpdate = true;
  }

  return { group, update };
}
