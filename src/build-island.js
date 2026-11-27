// Floating Ghibli grassy/rocky island, Japanese cutaway timber house shell,
// Spherical-Normal-Transfer broadleaf tree, GPU-animated 1-draw-call meadow grass, and red vintage postbox
export function buildIslandAndShell(THREE, mats) {
  const group = new THREE.Group();
  group.name = 'IslandAndHouseShell';

  const animators = [];

  // Deterministic seeded PRNG so organic sculpting and garden placement stay art-directed every load
  function createRng(seed = 20261126) {
    let s = seed >>> 0;
    return () => {
      s += 0x6d2b79f5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = createRng(42079);

  function pseudoNoise2D(x, z) {
    return (
      Math.sin(x * 0.85 + z * 0.65) * 0.42 +
      Math.cos(x * 1.45 - z * 1.25 + 1.1) * 0.33 +
      Math.sin(x * 2.6 + z * 2.2 - 0.7) * 0.25
    );
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function enableShadows(mesh, cast = true, receive = true) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }

  // Remap BoxGeometry UVs so shared PBR wood/plaster textures tile naturally in world units
  function scaleBoxUVs(geo, uScale = 1, vScale = 1, uOffset = 0, vOffset = 0) {
    const uv = geo.attributes.uv;
    if (!uv) return geo;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uScale + uOffset, uv.getY(i) * vScale + vOffset);
    }
    uv.needsUpdate = true;
    return geo;
  }

  // Map top (+Y) face UVs of a BoxGeometry to world (x, z) so adjacent wood floor slabs join seamlessly
  function mapFloorWorldUVs(geo, originX, originZ, tileX = 3.2, tileZ = 3.2) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      if (norm.getY(i) > 0.5) {
        const wx = originX + pos.getX(i);
        const wz = originZ + pos.getZ(i);
        uv.setXY(i, (wx + 4.6) / tileX, (wz + 4.0) / tileZ);
      }
    }
    uv.needsUpdate = true;
    return geo;
  }

  // Low-poly tapered organic tube geometry along a CatmullRomCurve3 (for tree trunk & branches)
  function createTaperedTube(curve, tubularSegments, radialSegments, rStart, rEnd, twistWave = 0.03) {
    const frames = curve.computeFrenetFrames(tubularSegments, false);
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const vertex = new THREE.Vector3();
    const normal = new THREE.Vector3();

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments;
      const p = curve.getPointAt(u);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.85));

      for (let j = 0; j <= radialSegments; j++) {
        const v = j / radialSegments;
        const theta = v * Math.PI * 2;
        const barkFlute = 1 + Math.sin(theta * 4 + u * 5) * twistWave * (1 - u * 0.6);
        const r = baseR * barkFlute;

        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        normal.set(
          cosT * N.x + sinT * B.x,
          cosT * N.y + sinT * B.y,
          cosT * N.z + sinT * B.z
        ).normalize();

        vertex.set(p.x + r * normal.x, p.y + r * normal.y, p.z + r * normal.z);

        positions.push(vertex.x, vertex.y, vertex.z);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(v, u * 2.0);
      }
    }

    const stride = radialSegments + 1;
    for (let i = 0; i < tubularSegments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  // Merge an array of low-poly colored geometries into ONE single static BufferGeometry (1 draw call)
  function mergeColoredParts(parts) {
    const positions = [];
    const normals = [];
    const colors = [];
    const indices = [];
    let vertexOffset = 0;
    const tmpPos = new THREE.Vector3();
    const tmpNorm = new THREE.Vector3();
    const normalMat = new THREE.Matrix3();

    for (const { geo, matrix, color } of parts) {
      const gPos = geo.attributes.position;
      const gNorm = geo.attributes.normal;
      const gIdx = geo.index;
      normalMat.getNormalMatrix(matrix);

      for (let i = 0; i < gPos.count; i++) {
        tmpPos.fromBufferAttribute(gPos, i).applyMatrix4(matrix);
        positions.push(tmpPos.x, tmpPos.y, tmpPos.z);

        tmpNorm.fromBufferAttribute(gNorm, i).applyMatrix3(normalMat).normalize();
        normals.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);

        colors.push(color.r, color.g, color.b);
      }

      if (gIdx) {
        for (let i = 0; i < gIdx.count; i++) {
          indices.push(vertexOffset + gIdx.getX(i));
        }
      } else {
        for (let i = 0; i < gPos.count; i++) {
          indices.push(vertexOffset + i);
        }
      }
      vertexOffset += gPos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setIndex(indices);
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return merged;
  }

  // ============================================================================
  // SHARED PBR PALETTE & ACCENT TEXTURES
  // ============================================================================
  const matMeadow = mats.std(0xffffff, { map: mats.grassTex });

  const matRockWarm = mats.std('#7E7768', { flatShading: true });
  const matRockDark = mats.std('#666055', { flatShading: true });
  const matRockLight = mats.std('#8F8778', { flatShading: true });
  const matRockMoss = mats.std('#6A8352', { flatShading: true });

  const matStepStone = mats.std('#9B9689', {
    normalMap: mats.rockPbr.normalMap,
    roughnessMap: mats.rockPbr.roughnessMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
  });
  const matStepStoneAlt = mats.std('#8D887B', {
    normalMap: mats.rockPbr.normalMap,
    roughnessMap: mats.rockPbr.roughnessMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
  });
  const matMossAccent = mats.std('#6E8E52');

  const matDarkTimber = mats.std(0xffffff, { map: mats.darkTimberTex });
  const matLightWood = mats.std(0xffffff, { map: mats.lightWoodTex });
  const matCedarFrame = mats.std('#A67246');
  const matCedarWarm = mats.std('#B98455');
  const matStudyFloor = mats.std(0xffffff, { map: mats.woodFloorTex });
  const matPlaster = mats.std(0xffffff, {
    map: mats.plasterTex,
    emissive: 0xffe8c2,
    emissiveIntensity: 0.14,
  });

  // Genkan warm speckled sand-tile texture
  const genkanTex = mats.makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#CBB697';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130,105,78,0.16)' : 'rgba(248,238,218,0.18)';
      ctx.fillRect(rng() * w, rng() * h, 3, 3);
    }
  });
  const matGenkanFloor = mats.std(0xffffff, { map: genkanTex, roughness: 0.88 });

  // ============================================================================
  // 1. FLOATING GEOLOGICAL SKY ISLAND (Overhanging Sod/Topsoil Cap + Stratified Rock Cliff)
  // ============================================================================
  const islandGroup = new THREE.Group();
  islandGroup.name = 'FloatingIsland';
  group.add(islandGroup);

  const islandCenterX = -0.10;
  const islandCenterZ = 0.28;

  function getIslandBoundary(ux, uz) {
    const ax = 6.46;
    const az = uz < 0 ? 5.75 : 5.98;
    const p = 3.15;
    const denom = Math.pow(Math.abs(ux / ax), p) + Math.pow(Math.abs(uz / az), p);
    const superR = denom > 1e-6 ? Math.pow(denom, -1 / p) : 1;
    const angle = Math.atan2(uz, ux);
    const wave =
      1 +
      0.034 * Math.sin(angle * 3 + 0.55) +
      0.024 * Math.cos(angle * 5 - 1.15) +
      0.016 * Math.sin(angle * 8 + 2.10);
    return superR * wave;
  }

  function getMeadowHeight(x, z, rNorm) {
    const inMainHouse =
      x > -4.68 && x < 4.65 && z > -4.08 && z < 3.48;

    let h = 0.21 + pseudoNoise2D(x * 0.55, z * 0.55) * 0.034;

    const dTree = Math.hypot(x - -5.45, z - 2.75);
    h += Math.exp(-dTree * dTree * 0.35) * 0.045;

    const dRightGarden = Math.hypot(x - 5.25, z - 1.5);
    h += Math.exp(-dRightGarden * dRightGarden * 0.28) * 0.045;

    const dPost = Math.hypot(x - -4.25, z - 4.35);
    h = THREE.MathUtils.lerp(h, 0.215, Math.exp(-dPost * dPost * 1.2));

    // Front stair notch around (x ≈ -0.62, z ≈ 4.75..6.05)
    const stairLateral = Math.exp(-Math.pow((x - -0.62) / 0.92, 2));
    const stairSlope = smoothstep(4.65, 6.05, z);
    h -= stairLateral * stairSlope * 0.36;

    // Gentle natural turf roll-off near outer perimeter
    const rimDrop = smoothstep(0.82, 1.0, Math.min(1.0, rNorm));
    h -= rimDrop * 0.18;

    return inMainHouse ? 0.04 : h;
  }

  // 1A. Continuous Meadow Turf Cap + Overhanging Sod & Dark Topsoil Lip (Single unified mesh, ~1,120 tris)
  {
    const radialSegs = 56;
    // Profile rings: 0..6 = meadow top, 7 = overhanging turf bulge, 8 = topsoil vertical face, 9 = undercut tuck
    const ringProfile = [
      { rFrac: 0.000, dropY: 0.000 },
      { rFrac: 0.260, dropY: 0.000 },
      { rFrac: 0.520, dropY: 0.000 },
      { rFrac: 0.740, dropY: 0.000 },
      { rFrac: 0.900, dropY: 0.000 },
      { rFrac: 0.985, dropY: -0.015 },
      { rFrac: 1.022, dropY: -0.075 },
      { rFrac: 1.028, dropY: -0.185 },
      { rFrac: 0.985, dropY: -0.295 },
      { rFrac: 0.925, dropY: -0.355 },
    ];
    const rings = ringProfile.length;
    const capPos = [];
    const capUvs = [];
    const capIdx = [];

    // Center vertex (index 0)
    capPos.push(islandCenterX, 0.11, islandCenterZ);
    capUvs.push(0.5, 0.5);

    for (let r = 1; r < rings; r++) {
      const { rFrac, dropY } = ringProfile[r];
      for (let s = 0; s <= radialSegs; s++) {
        const theta = (s / radialSegs) * Math.PI * 2;
        const ux = Math.cos(theta);
        const uz = Math.sin(theta);
        const boundR = getIslandBoundary(ux, uz);
        const rimJag = r >= 6 ? (Math.sin(theta * 11 + 0.7) * 0.055 + Math.cos(theta * 17 - 1.2) * 0.035) : 0;
        const worldR = boundR * rFrac + rimJag;
        const wx = islandCenterX + ux * worldR;
        const wz = islandCenterZ + uz * worldR;
        const baseTopY = getMeadowHeight(
          islandCenterX + ux * boundR * Math.min(1.0, rFrac),
          islandCenterZ + uz * boundR * Math.min(1.0, rFrac),
          Math.min(1.0, rFrac)
        );
        const lipWave = r >= 7 ? pseudoNoise2D(wx * 1.3, wz * 1.3) * 0.045 : 0;
        const wy = baseTopY + dropY + lipWave;

        capPos.push(wx, wy, wz);
        capUvs.push(0.5 + (wx - islandCenterX) / 6.2, 0.5 + (wz - islandCenterZ) / 6.2);
      }
    }

    const stride = radialSegs + 1;
    // Fan from center (0) to ring 1
    for (let s = 0; s < radialSegs; s++) {
      capIdx.push(0, 1 + s + 1, 1 + s);
    }
    // Quad strips between ring r and r+1
    for (let r = 1; r < rings - 1; r++) {
      const rowA = 1 + (r - 1) * stride;
      const rowB = 1 + r * stride;
      for (let s = 0; s < radialSegs; s++) {
        const a = rowA + s;
        const b = rowA + s + 1;
        const c = rowB + s;
        const d = rowB + s + 1;
        capIdx.push(a, d, c);
        capIdx.push(a, b, d);
      }
    }

    const capGeo = new THREE.BufferGeometry();
    capGeo.setIndex(capIdx);
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capUvs, 2));
    capGeo.computeVertexNormals();

    const matMeadowCap = mats.std(0xffffff, {
      map: mats.grassTex,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    matMeadowCap.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCapWorldPos;
          varying vec3 vCapWorldNormal;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vCapWorldPos = transformed;
          vCapWorldNormal = normalize(objectNormal);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCapWorldPos;
          varying vec3 vCapWorldNormal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float grassMask = smoothstep(0.32, 0.78, vCapWorldNormal.y) * smoothstep(-0.12, 0.05, vCapWorldPos.y);
          vec3 soilRich = vec3(0.37, 0.25, 0.16);
          vec3 soilDark = vec3(0.25, 0.16, 0.10);
          vec3 mossRim = vec3(0.38, 0.56, 0.27);
          float lipBand = smoothstep(-0.18, 0.04, vCapWorldPos.y);
          vec3 dirtColor = mix(soilDark, soilRich, lipBand);
          dirtColor = mix(dirtColor, mossRim, smoothstep(0.45, 0.72, vCapWorldNormal.y) * 0.45);
          diffuseColor.rgb = mix(dirtColor, diffuseColor.rgb, grassMask);
          // Subtle under-lip ambient occlusion
          float underAo = mix(0.62, 1.0, smoothstep(-0.32, -0.04, vCapWorldPos.y));
          diffuseColor.rgb *= underAo;`
        );
    };

    const meadowCapMesh = new THREE.Mesh(capGeo, matMeadowCap);
    enableShadows(meadowCapMesh, true, true);
    islandGroup.add(meadowCapMesh);
  }

  // 1B. Unified 3D Ridged-Multifractal Stratified Rock Cliff Hull (~1,150 crisp faceted triangles + PBR Rock Normals)
  {
    const cliffRadial = 46;
    const cliffRings = 13;
    const hullVertices = [];
    const hullUvs = [];
    const hullIndices = [];

    // Ridged rock crag noise for authentic geological cliff faces & strata ledges
    function ridgedRock3D(x, y, z) {
      const r1 = 1.0 - Math.abs(Math.sin(x * 1.15 + z * 0.95 + y * 0.55));
      const r2 = 1.0 - Math.abs(Math.cos(x * 2.15 - z * 1.85 + y * 1.10));
      const r3 = Math.sin(x * 3.4 + z * 3.1 - y * 2.0) * 0.5 + 0.5;
      return r1 * 0.52 + r2 * 0.33 + r3 * 0.15;
    }

    for (let iy = 0; iy <= cliffRings; iy++) {
      // t = 1 at top (-0.22 tucked under topsoil lip), t = 0 at bottom rocky spire (-4.92)
      const t = 1.0 - iy / cliffRings;
      // Stepped geological strata terrace profile
      const strataStep = Math.sin(t * Math.PI * 5.5) * 0.042 * t;
      const baseTaper = Math.pow(t, 0.62);
      // Upper-mid cliff overhang bulge so rock shelves jut boldly above lower undercut
      const overhangBulge = Math.sin(Math.pow(t, 0.80) * Math.PI) * 0.16 * (0.35 + 0.65 * t);

      for (let ix = 0; ix <= cliffRadial; ix++) {
        const theta = (ix / cliffRadial) * Math.PI * 2;
        const ux = Math.cos(theta);
        const uz = Math.sin(theta);
        const boundR = getIslandBoundary(ux, uz);

        if (iy === cliffRings) {
          // Asymmetric tapered rocky spire point at bottom
          hullVertices.push(islandCenterX - 0.22, -4.92, islandCenterZ + 0.16);
          hullUvs.push(ix / cliffRadial, 0);
          continue;
        }

        const sampleY = THREE.MathUtils.lerp(-4.92, -0.26, t);
        const ridge = ridgedRock3D(ux * 2.4, sampleY * 0.85, uz * 2.4);
        // Tuck top rings strictly inside the overhanging turf/soil lip to prevent rim Z-fighting!
        const topTuck = smoothstep(1.0, 0.78, t);
        const buttress = Math.pow(Math.max(0, Math.cos(theta * 6 + Math.sin(theta * 2) * 0.8)), 1.6) * 0.13 * Math.sin(t * Math.PI) * topTuck;
        const cragAmp = iy === 0 ? 0.01 : (0.13 + (1.0 - t) * 0.15) * topTuck;
        const radFactor = (0.875 + 0.055 * topTuck) * baseTaper + overhangBulge * topTuck + strataStep * topTuck + buttress + (ridge - 0.52) * cragAmp;
        const worldR = Math.max(0.08, boundR * radFactor);

        const driftX = (1.0 - t) * -0.22 + Math.sin(sampleY * 0.9) * 0.08 * (1.0 - t);
        const driftZ = (1.0 - t) * 0.16 + Math.cos(sampleY * 0.8) * 0.07 * (1.0 - t);
        const wx = islandCenterX + ux * worldR + driftX;
        const wz = islandCenterZ + uz * worldR + driftZ;
        const wy = sampleY + (iy === 0 ? 0 : (ridge - 0.5) * 0.16 * Math.sin(t * Math.PI));

        hullVertices.push(wx, wy, wz);
        hullUvs.push((ix / cliffRadial) * 4.0, (1.0 - t) * 3.0);
      }
    }

    const cStride = cliffRadial + 1;
    for (let iy = 0; iy < cliffRings; iy++) {
      for (let ix = 0; ix < cliffRadial; ix++) {
        const a = iy * cStride + ix;
        const b = iy * cStride + ix + 1;
        const c = (iy + 1) * cStride + ix;
        const d = (iy + 1) * cStride + ix + 1;
        hullIndices.push(a, b, c);
        if (iy < cliffRings - 1) {
          hullIndices.push(b, d, c);
        }
      }
    }

    const indexedCliffGeo = new THREE.BufferGeometry();
    indexedCliffGeo.setIndex(hullIndices);
    indexedCliffGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullVertices, 3));
    indexedCliffGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUvs, 2));
    // Convert to non-indexed so every chiseled geological rock facet catches crisp light + rockPbr normal micro-grain!
    const cliffGeo = indexedCliffGeo.toNonIndexed();
    indexedCliffGeo.dispose();
    cliffGeo.computeVertexNormals();

    const matCliff = mats.std('#8A8072', {
      normalMap: mats.rockPbr.normalMap,
      roughnessMap: mats.rockPbr.roughnessMap,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.89,
      metalness: 0.02,
    });

    matCliff.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCliffWPos;
          varying vec3 vCliffWNorm;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vCliffWPos = transformed;
          vCliffWNorm = normalize(objectNormal);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCliffWPos;
          varying vec3 vCliffWNorm;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Warped horizontal sedimentary rock strata bands
          float warp = sin(vCliffWPos.x * 0.95 + vCliffWPos.z * 0.85) * 0.32
                     + cos(vCliffWPos.x * 2.1 - vCliffWPos.z * 1.9) * 0.14;
          float strataCoord = vCliffWPos.y * 3.8 + warp;
          float bandA = smoothstep(-0.35, 0.35, sin(strataCoord * 3.14159));
          float bandB = smoothstep(0.2, 0.85, cos(strataCoord * 1.7 + 0.8));

          vec3 colLimestone = vec3(0.59, 0.55, 0.48);
          vec3 colSandstone = vec3(0.51, 0.46, 0.39);
          vec3 colSlateDark = vec3(0.36, 0.33, 0.29);
          vec3 colOchreVein = vec3(0.64, 0.57, 0.47);

          vec3 rockCol = mix(colSlateDark, colLimestone, bandA);
          rockCol = mix(rockCol, colSandstone, bandB * 0.55);
          rockCol = mix(rockCol, colOchreVein, smoothstep(0.75, 0.98, sin(strataCoord * 5.2)) * 0.35);

          // Natural olive moss ONLY on upward-facing upper rock shelves
          float shelfMoss = smoothstep(0.42, 0.76, vCliffWNorm.y) * smoothstep(-1.65, -0.25, vCliffWPos.y);
          rockCol = mix(rockCol, vec3(0.39, 0.55, 0.29), shelfMoss * 0.78);

          // Dark contact AO right beneath the overhanging grass/topsoil lip & deeper spire taper
          float underLipAO = mix(0.52, 1.0, smoothstep(-0.68, -0.22, vCliffWPos.y));
          float depthShade = mix(0.78, 1.0, smoothstep(-4.9, -0.6, vCliffWPos.y));
          rockCol *= underLipAO * depthShade;

          // Cool Miyazaki cerulean sky-bounce tint on downward-facing underside rock facets!
          float skyBounce = clamp(-vCliffWNorm.y, 0.0, 1.0);
          rockCol += vec3(0.24, 0.44, 0.68) * skyBounce * 0.18;

          diffuseColor.rgb = rockCol;`
        );
    };

    const cliffHullMesh = new THREE.Mesh(cliffGeo, matCliff);
    enableShadows(cliffHullMesh, true, true);
    islandGroup.add(cliffHullMesh);

    // 4 Crisp chiseled stone shards bobbing gently beneath the cliff spire (rock colors only, zero green balls!)
    const satelliteSpecs = [
      { x: -2.65, y: -3.55, z: 2.85, r: 0.34, sx: 1.25, sy: 0.72, sz: 0.95, mat: matRockWarm, amp: 0.12, speed: 1.15, phase: 0.2 },
      { x: 1.95, y: -4.05, z: 2.35, r: 0.28, sx: 1.10, sy: 0.82, sz: 1.05, mat: matRockDark, amp: 0.10, speed: 1.42, phase: 1.7 },
      { x: -0.32, y: -5.28, z: 0.52, r: 0.24, sx: 0.95, sy: 1.35, sz: 0.90, mat: matRockWarm, amp: 0.14, speed: 0.98, phase: 3.1 },
      { x: 3.15, y: -3.35, z: -0.55, r: 0.27, sx: 1.18, sy: 0.75, sz: 0.92, mat: matRockLight, amp: 0.11, speed: 1.28, phase: 4.5 },
    ];

    for (const sp of satelliteSpecs) {
      const shardGeo = new THREE.DodecahedronGeometry(sp.r, 0);
      shardGeo.scale(sp.sx, sp.sy, sp.sz);
      shardGeo.computeVertexNormals();
      const shard = new THREE.Mesh(shardGeo, matCliff);
      shard.position.set(sp.x, sp.y, sp.z);
      enableShadows(shard, true, true);
      islandGroup.add(shard);

      const baseY = sp.y;
      animators.push((elapsedSec = 0) => {
        shard.position.y = baseY + Math.sin(elapsedSec * sp.speed + sp.phase) * sp.amp;
        shard.rotation.y = Math.sin(elapsedSec * 0.45 + sp.phase) * 0.16;
        shard.rotation.z = Math.cos(elapsedSec * 0.6 + sp.phase) * 0.07;
      });
    }

    // Dangling moss/fern root tendrils + delicate silver waterfall mist thread (for State 4 Cloud Descent!)
    const vineMat = mats.std('#5C8743', { roughness: 0.85, side: THREE.DoubleSide });
    for (const [vx, vz, vLen, vPh] of [
      [-3.85, 4.55, 1.55, 0.2],
      [-2.15, 5.15, 1.85, 1.4],
      [1.45, 4.58, 1.65, 2.7],
      [3.65, 2.95, 1.40, 3.8],
      [-0.85, -3.95, 1.50, 4.9],
    ]) {
      const vineGeo = new THREE.ConeGeometry(0.065, vLen, 4);
      vineGeo.translate(0, -vLen * 0.5, 0);
      const vine = new THREE.Mesh(vineGeo, vineMat);
      vine.position.set(vx, -0.32, vz);
      vine.raycast = () => {};
      islandGroup.add(vine);
      animators.push((elapsedSec = 0) => {
        vine.rotation.z = Math.sin(elapsedSec * 1.3 + vPh) * 0.08;
        vine.rotation.x = Math.cos(elapsedSec * 1.1 + vPh) * 0.06;
      });
    }

    // Thin silver waterfall thread spilling from cliff rim into cloud mist below
    const wfCanvas = document.createElement('canvas');
    wfCanvas.width = 64;
    wfCanvas.height = 256;
    const wfCtx = wfCanvas.getContext('2d');
    const wfGrad = wfCtx.createLinearGradient(0, 0, 0, 256);
    wfGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    wfGrad.addColorStop(0.08, 'rgba(236, 248, 255, 0.82)');
    wfGrad.addColorStop(0.58, 'rgba(225, 242, 255, 0.45)');
    wfGrad.addColorStop(1.0, 'rgba(240, 246, 255, 0.0)');
    wfCtx.fillStyle = wfGrad;
    wfCtx.fillRect(20, 0, 24, 256);
    const wfTex = new THREE.CanvasTexture(wfCanvas);
    wfTex.colorSpace = THREE.SRGBColorSpace;
    wfTex.wrapT = THREE.RepeatWrapping;

    const wfMat = new THREE.MeshBasicMaterial({
      map: wfTex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const underCloudDecor = new THREE.Group();
    underCloudDecor.visible = false;
    islandGroup.add(underCloudDecor);

    const wfPlaneA = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 4.4), wfMat);
    wfPlaneA.position.set(1.65, -2.55, 4.42);
    const wfPlaneB = wfPlaneA.clone();
    wfPlaneB.rotation.y = Math.PI * 0.5;
    wfPlaneA.raycast = () => {};
    wfPlaneB.raycast = () => {};
    underCloudDecor.add(wfPlaneA, wfPlaneB);

    // Gently drifting cream airmail postcards beneath the Red Postbox (shown in State 4 Cloud Post!)
    const cardTex = mats.makeCanvasTex(128, 84, (ctx, w, h) => {
      ctx.fillStyle = '#FAF3E3';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#C8402E';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#7FA886';
      ctx.fillRect(14, 16, 44, 52);
      ctx.fillStyle = '#C8402E';
      ctx.fillRect(w - 28, 14, 14, 18);
    });
    const driftingCardMat = new THREE.MeshBasicMaterial({
      map: cardTex,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const cardGeo = new THREE.PlaneGeometry(0.36, 0.24);
    for (let c = 0; c < 4; c++) {
      const pc = new THREE.Mesh(cardGeo, driftingCardMat);
      const bx = -4.05 + c * 0.34;
      const by = -0.85 - c * 0.72;
      const bz = 4.45 + c * 0.22;
      pc.position.set(bx, by, bz);
      pc.raycast = () => {};
      underCloudDecor.add(pc);
      animators.push((elapsedSec = 0) => {
        pc.position.x = bx + Math.sin(elapsedSec * 0.9 + c * 1.4) * 0.18;
        pc.position.y = by + Math.cos(elapsedSec * 0.75 + c * 1.1) * 0.12;
        pc.rotation.set(
          0.45 + Math.sin(elapsedSec * 1.1 + c) * 0.22,
          0.35 + elapsedSec * 0.18 + c,
          Math.cos(elapsedSec * 0.9 + c) * 0.18
        );
      });
    }
    group.userData.underCloudDecor = underCloudDecor;
  }

  // ============================================================================
  // 1E. FRONT STONE STEPS & GARDEN STEPPING STONES (Low-Poly + Rock Normal Map)
  // ============================================================================
  const stonePathGroup = new THREE.Group();
  stonePathGroup.name = 'StoneStepsAndPath';
  islandGroup.add(stonePathGroup);

  function createChiseledSlab(w, h, d, mat = matStepStone, seed = 1) {
    const geo = new THREE.BoxGeometry(w, h, d, 2, 1, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const edgeDistX = Math.abs(vx) / (w * 0.5);
      const edgeDistZ = Math.abs(vz) / (d * 0.5);
      const bevel = vy > 0 && (edgeDistX > 0.85 || edgeDistZ > 0.85) ? -0.013 : 0;
      const chip = Math.sin(vx * 7.5 + seed) * Math.cos(vz * 7.5 - seed) * 0.011;
      pos.setXYZ(i, vx + chip, vy + bevel, vz + chip);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    enableShadows(mesh, true, true);
    mats.addInkEdges(mesh, 26);
    return mesh;
  }

  const stairSteps = [
    { x: -0.62, y: 0.15, z: 4.92, w: 1.26, h: 0.17, d: 0.44 },
    { x: -0.62, y: 0.01, z: 5.33, w: 1.30, h: 0.18, d: 0.45 },
    { x: -0.62, y: -0.14, z: 5.75, w: 1.34, h: 0.19, d: 0.46 },
  ];
  stairSteps.forEach((st, idx) => {
    const slab = createChiseledSlab(st.w, st.h, st.d, idx % 2 === 0 ? matStepStone : matStepStoneAlt, idx * 3.1);
    slab.position.set(st.x, st.y, st.z);
    slab.rotation.y = (idx - 1) * 0.018;
    stonePathGroup.add(slab);
  });

  const gardenBoulders = [
    { x: -1.48, y: 0.18, z: 4.86, r: 0.28, sx: 1.35, sy: 0.62, sz: 1.05, mat: matRockLight },
    { x: 0.24, y: 0.10, z: 5.18, r: 0.24, sx: 1.25, sy: 0.60, sz: 1.0, mat: matRockWarm },
    { x: 2.38, y: 0.20, z: 4.55, r: 0.26, sx: 1.30, sy: 0.58, sz: 0.95, mat: matStepStoneAlt },
  ];
  for (const gb of gardenBoulders) {
    const bGeo = new THREE.DodecahedronGeometry(gb.r, 0);
    bGeo.scale(gb.sx, gb.sy, gb.sz);
    bGeo.computeVertexNormals();
    const bMesh = new THREE.Mesh(bGeo, gb.mat);
    bMesh.position.set(gb.x, gb.y, gb.z);
    bMesh.rotation.y = rng() * Math.PI;
    enableShadows(bMesh, true, true);
    mats.addInkEdges(bMesh, 34);
    stonePathGroup.add(bMesh);
  }

  // Veranda & Genkan Kutsunugi-ishi stepping stones
  const verandaKutsunugi = createChiseledSlab(1.16, 0.13, 0.50, matStepStone, 11);
  verandaKutsunugi.position.set(-2.60, 0.225, 3.66);
  stonePathGroup.add(verandaKutsunugi);

  const genkanKutsunugi = createChiseledSlab(1.22, 0.13, 0.52, matStepStone, 17);
  genkanKutsunugi.position.set(0.95, 0.225, 3.90);
  stonePathGroup.add(genkanKutsunugi);

  const tobiIshiSpecs = [
    { x: -0.45, z: 4.46, rx: 0.28, rz: 0.22, rot: 0.25 },
    { x: 0.24, z: 4.30, rx: 0.31, rz: 0.23, rot: -0.30 },
    { x: -1.18, z: 4.34, rx: 0.27, rz: 0.21, rot: 0.40 },
    { x: -1.86, z: 4.02, rx: 0.30, rz: 0.22, rot: -0.20 },
  ];
  tobiIshiSpecs.forEach((st, idx) => {
    const sGeo = new THREE.CylinderGeometry(st.rx, st.rx * 1.06, 0.08, 8);
    sGeo.scale(1, 1, st.rz / st.rx);
    const sMesh = new THREE.Mesh(sGeo, idx % 2 === 0 ? matStepStone : matStepStoneAlt);
    const groundY = getMeadowHeight(st.x, st.z, 0.65);
    sMesh.position.set(st.x, groundY + 0.025, st.z);
    sMesh.rotation.y = st.rot;
    enableShadows(sMesh, true, true);
    mats.addInkEdges(sMesh, 30);
    stonePathGroup.add(sMesh);
  });

  // ============================================================================
  // 2. JAPANESE TIMBER CUTAWAY HOUSE SHELL (Open Front toward +X, +Z)
  // ============================================================================
  const houseGroup = new THREE.Group();
  houseGroup.name = 'CutawayHouseShell';
  group.add(houseGroup);

  function addBox(parent, w, h, d, x, y, z, mat, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (opts.uvScale) {
      scaleBoxUVs(geo, opts.uvScale[0], opts.uvScale[1], opts.uvOffset?.[0] || 0, opts.uvOffset?.[1] || 0);
    }
    if (opts.worldFloorUV) {
      mapFloorWorldUVs(geo, x, z, opts.worldFloorUV[0], opts.worldFloorUV[1]);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    enableShadows(mesh, opts.castShadow ?? true, opts.receiveShadow ?? true);
    if (opts.ink !== false) {
      mats.addInkEdges(mesh, opts.inkAngle ?? 32);
    }
    parent.add(mesh);
    return mesh;
  }

  // 2A. Foundation Plinth (top strictly at y = 0.30, zero overlap with Study Floor bottom y = 0.31)
  addBox(houseGroup, 4.82, 0.18, 6.46, -2.225, 0.21, -0.80, matDarkTimber, { uvScale: [2.5, 1] });
  addBox(houseGroup, 4.38, 0.18, 6.22, 2.40, 0.21, -0.89, matDarkTimber, { uvScale: [2.2, 1] });
  addBox(houseGroup, 0.13, 0.18, 1.12, 0.265, 0.21, 2.82, matDarkTimber);
  addBox(houseGroup, 2.90, 0.18, 1.12, 3.13, 0.21, 2.82, matDarkTimber, { uvScale: [1.6, 1] });
  addBox(houseGroup, 1.28, 0.07, 1.14, 1.00, 0.155, 2.82, matDarkTimber);

  // Study Wood Floor (bottom = 0.31, top = 0.36 — clean 0.01 airgap above foundation & trimmed away from Genkan/Fascia!)
  addBox(houseGroup, 4.36, 0.05, 6.20, 2.40, 0.335, -0.88, matStudyFloor, {
    worldFloorUV: [3.2, 3.2],
    ink: false,
  });
  addBox(houseGroup, 0.11, 0.05, 1.12, 0.26, 0.335, 2.82, matStudyFloor, {
    worldFloorUV: [3.2, 3.2],
    ink: false,
  });
  addBox(houseGroup, 2.91, 0.05, 1.12, 3.135, 0.335, 2.82, matStudyFloor, {
    worldFloorUV: [3.2, 3.2],
    ink: false,
  });

  // Cutaway edge fascia along Study floor perimeter
  addBox(houseGroup, 0.05, 0.06, 7.42, 4.615, 0.33, -0.30, matCedarFrame);
  addBox(houseGroup, 2.96, 0.06, 0.05, 3.15, 0.33, 3.415, matCedarFrame);
  addBox(houseGroup, 0.14, 0.06, 0.05, 0.26, 0.33, 3.415, matCedarFrame);

  // Recessed Genkan Shoe Entryway (bottom = 0.195, top = 0.220 — strictly above 0.190 sub-plinth!)
  addBox(houseGroup, 1.26, 0.025, 1.06, 1.00, 0.2075, 2.81, matGenkanFloor, { ink: false });
  addBox(houseGroup, 1.34, 0.095, 0.09, 1.00, 0.1975, 3.40, matCedarWarm);
  addBox(houseGroup, 1.36, 0.140, 0.045, 1.00, 0.290, 2.245, matCedarWarm);
  addBox(houseGroup, 0.045, 0.140, 1.08, 0.345, 0.290, 2.81, matCedarWarm);
  addBox(houseGroup, 0.045, 0.140, 1.08, 1.655, 0.290, 2.81, matCedarWarm);

  // Low-poly cute pair of brown house slippers on Genkan floor (y = 0.22)
  {
    const slippersGroup = new THREE.Group();
    slippersGroup.name = 'GenkanSlippers';
    slippersGroup.position.set(1.04, 0.22, 2.83);
    slippersGroup.rotation.y = -0.38;

    const matSlipperSole = mats.std('#5E3B24');
    const matSlipperInsole = mats.std('#EDE0C9');
    const matSlipperUpper = mats.std('#8F5A38');

    function makeSingleSlipper(offsetX, yaw) {
      const s = new THREE.Group();
      s.position.set(offsetX, 0, 0);
      s.rotation.y = yaw;

      const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 8), matSlipperSole);
      sole.scale.set(1.0, 1.0, 1.95);
      sole.position.y = 0.008;
      enableShadows(sole, true, true);
      s.add(sole);

      const insole = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.062, 0.008, 8), matSlipperInsole);
      insole.scale.set(1.0, 1.0, 1.88);
      insole.position.y = 0.018;
      enableShadows(insole, false, true);
      s.add(insole);

      const vampGeo = new THREE.SphereGeometry(0.065, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
      vampGeo.scale(1.02, 0.72, 1.28);
      const vamp = new THREE.Mesh(vampGeo, matSlipperUpper);
      vamp.position.set(0, 0.016, -0.036);
      enableShadows(vamp, true, true);
      s.add(vamp);

      return s;
    }

    slippersGroup.add(makeSingleSlipper(-0.088, 0.05), makeSingleSlipper(0.088, -0.06));
    houseGroup.add(slippersGroup);
  }

  // Raised Tatami Subfloor Platform (bottom = 0.305, top = 0.555 — non-coplanar with foundation & tatami liner)
  addBox(houseGroup, 4.78, 0.25, 6.38, -2.20, 0.43, -0.80, matLightWood, {
    uvScale: [2.5, 2.5],
    ink: false,
  });
  addBox(houseGroup, 4.86, 0.27, 0.065, -2.19, 0.485, 2.435, matCedarWarm);
  // Trim Kamachi step-trim strictly in front of the partition post (z = 1.630..2.395) & above Study floor (y >= 0.364)
  addBox(houseGroup, 0.065, 0.256, 0.765, 0.235, 0.492, 2.0125, matCedarWarm);

  // Wooden Engawa Veranda (x ∈ [-4.65, +0.2], z ∈ [+2.4, +3.45], slatted deck at y = 0.44)
  {
    const engawaGroup = new THREE.Group();
    engawaGroup.name = 'EngawaVeranda';
    houseGroup.add(engawaGroup);

    const plankMats = [mats.std('#C6905D'), mats.std('#BB8452'), mats.std('#CE9865')];

    addBox(engawaGroup, 4.85, 0.065, 0.075, -2.225, 0.4075, 3.4125, matCedarWarm);
    addBox(engawaGroup, 0.075, 0.065, 0.89, 0.1625, 0.4075, 2.92, matCedarWarm);
    addBox(engawaGroup, 0.075, 0.065, 0.89, -4.6125, 0.4075, 2.92, matCedarWarm);

    const plankStartX = -4.56;
    const plankEndX = 0.11;
    const plankCount = 16;
    const stepX = (plankEndX - plankStartX) / plankCount;
    const plankWidth = stepX - 0.015;
    for (let p = 0; p < plankCount; p++) {
      const px = plankStartX + (p + 0.5) * stepX;
      addBox(engawaGroup, plankWidth, 0.045, 0.89, px, 0.4175, 2.92, plankMats[p % plankMats.length]);
    }

    addBox(engawaGroup, 4.68, 0.06, 0.07, -2.22, 0.345, 3.32, matDarkTimber);
    for (const px of [-4.52, -3.00, -1.48, 0.08]) {
      addBox(engawaGroup, 0.10, 0.17, 0.10, px, 0.295, 3.32, matCedarFrame);
      addBox(engawaGroup, 0.16, 0.09, 0.16, px, 0.185, 3.32, matStepStoneAlt);
    }
  }

  // 2B. Cutaway Walls & Exposed Japanese Post-and-Beam Timber Frame (y = 0.35 to y = 4.35)
  const wallsGroup = new THREE.Group();
  wallsGroup.name = 'CutawayWallsAndTimberFrame';
  houseGroup.add(wallsGroup);

  // Wall A (Left Wall, x = -4.6, z ∈ [-4.0, +2.45])
  {
    addBox(wallsGroup, 0.12, 2.79, 6.42, -4.59, 1.955, -0.79, matPlaster, { uvScale: [2.2, 1.2], ink: false });
    addBox(wallsGroup, 0.12, 0.81, 6.42, -4.59, 3.845, -0.79, matPlaster, { uvScale: [2.2, 0.4], ink: false });

    addBox(wallsGroup, 0.15, 4.00, 0.15, -4.585, 2.35, -3.995, matCedarFrame);
    addBox(wallsGroup, 0.15, 3.92, 0.15, -4.585, 2.39, 2.415, matCedarFrame);
    addBox(wallsGroup, 0.14, 0.08, 6.22, -4.585, 0.602, -0.79, matCedarWarm);
    addBox(wallsGroup, 0.15, 0.09, 6.24, -4.585, 3.395, -0.79, matCedarFrame);
    addBox(wallsGroup, 0.16, 0.11, 6.56, -4.585, 4.30, -0.79, matCedarFrame);
  }

  // Wall B (Back-Right Wall, z = -4.0, x ∈ [-4.6, +4.6])
  {
    // Left half (Tatami back wall with unobstructed Shoji opening x ∈ [-3.25, -0.15], y ∈ [0.62, 3.35])
    addBox(wallsGroup, 1.19, 2.79, 0.12, -3.925, 1.955, -3.99, matPlaster, { ink: false });
    addBox(wallsGroup, 0.21, 2.79, 0.12, 0.035, 1.955, -3.99, matPlaster, { ink: false });
    addBox(wallsGroup, 4.66, 0.81, 0.12, -2.19, 3.845, -3.99, matPlaster, { uvScale: [1.8, 0.4], ink: false });

    addBox(wallsGroup, 0.08, 2.79, 0.14, -3.29, 1.955, -3.99, matCedarWarm);
    addBox(wallsGroup, 0.08, 2.79, 0.14, -0.11, 1.955, -3.99, matCedarWarm);
    addBox(wallsGroup, 3.10, 0.06, 0.14, -1.70, 0.59, -3.99, matCedarWarm);
    addBox(wallsGroup, 1.19, 0.08, 0.14, -3.925, 0.60, -3.99, matCedarWarm);
    addBox(wallsGroup, 4.68, 0.09, 0.15, -2.19, 3.395, -3.99, matCedarFrame);
    addBox(wallsGroup, 0.09, 0.81, 0.14, -3.29, 3.845, -3.99, matCedarFrame);

    // Right half (Study wall with sunlit wooden-mullioned window x ∈ [+1.45, +4.15], y ∈ [1.35, 3.55])
    addBox(wallsGroup, 1.19, 3.19, 0.12, 0.855, 1.955, -3.99, matPlaster, { ink: false });
    addBox(wallsGroup, 0.37, 3.19, 0.12, 4.335, 1.955, -3.99, matPlaster, { ink: false });
    addBox(wallsGroup, 2.70, 0.99, 0.12, 2.80, 0.855, -3.99, matPlaster, { ink: false });
    addBox(wallsGroup, 4.26, 0.63, 0.12, 2.39, 3.935, -3.99, matPlaster, { uvScale: [1.6, 0.4], ink: false });

    addBox(wallsGroup, 4.20, 0.08, 0.14, 2.40, 0.402, -3.99, matCedarWarm);
    addBox(wallsGroup, 4.22, 0.08, 0.15, 2.40, 3.585, -3.99, matCedarFrame);
    addBox(wallsGroup, 0.09, 0.63, 0.14, 2.80, 3.935, -3.99, matCedarFrame);
    addBox(wallsGroup, 0.15, 4.00, 0.15, 4.585, 2.35, -3.995, matCedarFrame);
    addBox(wallsGroup, 9.32, 0.11, 0.16, 0.0, 4.30, -3.995, matCedarFrame);

    // Study Sunlit Window & Low-Poly Parted Cream Curtains
    const studyWinGroup = new THREE.Group();
    studyWinGroup.name = 'StudySunlitWindow';
    wallsGroup.add(studyWinGroup);

    addBox(studyWinGroup, 2.84, 0.065, 0.22, 2.80, 1.335, -3.96, matCedarWarm);
    addBox(studyWinGroup, 2.80, 0.06, 0.16, 2.80, 3.53, -3.99, matCedarWarm);
    addBox(studyWinGroup, 0.065, 2.16, 0.16, 1.47, 2.44, -3.99, matCedarWarm);
    addBox(studyWinGroup, 0.065, 2.16, 0.16, 4.13, 2.44, -3.99, matCedarWarm);

    addBox(studyWinGroup, 0.075, 2.14, 0.11, 2.80, 2.44, -3.99, matCedarFrame);
    addBox(studyWinGroup, 0.04, 2.12, 0.07, 1.525, 2.44, -3.99, matLightWood);
    addBox(studyWinGroup, 0.04, 2.12, 0.07, 2.74, 2.44, -3.99, matLightWood);
    addBox(studyWinGroup, 1.24, 0.045, 0.07, 2.13, 1.39, -3.99, matLightWood);
    addBox(studyWinGroup, 1.24, 0.045, 0.07, 2.13, 3.48, -3.99, matLightWood);

    addBox(studyWinGroup, 0.04, 2.12, 0.07, 2.86, 2.44, -3.99, matLightWood);
    addBox(studyWinGroup, 0.04, 2.12, 0.07, 4.075, 2.44, -3.99, matLightWood);
    addBox(studyWinGroup, 1.24, 0.045, 0.07, 3.47, 1.39, -3.99, matLightWood);
    addBox(studyWinGroup, 1.24, 0.045, 0.07, 3.47, 3.48, -3.99, matLightWood);

    for (const my of [2.08, 2.78]) {
      addBox(studyWinGroup, 1.20, 0.028, 0.042, 2.13, my, -3.99, matLightWood, { ink: false });
      addBox(studyWinGroup, 1.20, 0.028, 0.042, 3.47, my, -3.99, matLightWood, { ink: false });
    }
    addBox(studyWinGroup, 0.028, 2.08, 0.052, 2.13, 2.44, -3.99, matLightWood, { ink: false });
    addBox(studyWinGroup, 0.028, 2.08, 0.052, 3.47, 2.44, -3.99, matLightWood, { ink: false });

    const matSunGlass = new THREE.MeshBasicMaterial({
      color: 0xeaf6ff,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 2.12), matSunGlass);
    winGlass.position.set(2.80, 2.44, -3.995);
    enableShadows(winGlass, false, false);
    studyWinGroup.add(winGlass);

    const matCurtainRod = mats.std('#9C6B40');
    const matCurtainCream = mats.std('#F6EFE0', { side: THREE.DoubleSide, roughness: 0.90 });
    const matCurtainTie = mats.std('#DFCFAF');

    const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.04, 6), matCurtainRod);
    rodMesh.rotation.z = Math.PI / 2;
    rodMesh.position.set(2.80, 3.65, -3.82);
    enableShadows(rodMesh, true, false);
    studyWinGroup.add(rodMesh);

    for (const endX of [1.26, 4.34]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 5), matCurtainRod);
      finial.position.set(endX, 3.65, -3.82);
      studyWinGroup.add(finial);
    }
    for (const brX of [1.42, 2.80, 4.18]) {
      addBox(studyWinGroup, 0.035, 0.04, 0.12, brX, 3.65, -3.88, matCurtainRod, { ink: false });
    }

    // Crisp low-poly pleated single-sheet curtain panel (5×7 PlaneGeometry = 70 tris per curtain)
    function createCurtainPanel(centerX, gatherDir) {
      const panelHolder = new THREE.Group();
      panelHolder.position.set(centerX, 3.63, -3.82);

      const cGeo = new THREE.PlaneGeometry(0.48, 2.22, 5, 7);
      const pos = cGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const tDown = (1.11 - vy) / 2.22;
        const cinch = 1 - 0.24 * Math.exp(-Math.pow((tDown - 0.65) / 0.22, 2));
        const sweep = gatherDir * Math.sin(tDown * Math.PI * 0.85) * 0.06;
        const pleat = Math.sin((vx / 0.24) * Math.PI * 3.0) * 0.03 * (0.4 + 0.6 * tDown);
        pos.setXYZ(i, vx * cinch + sweep, vy - 1.11, pleat);
      }
      cGeo.computeVertexNormals();

      const curtainMesh = new THREE.Mesh(cGeo, matCurtainCream);
      enableShadows(curtainMesh, true, true);
      panelHolder.add(curtainMesh);

      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 8, 1, true), matCurtainTie);
      tie.scale.set(1.15, 1.0, 0.45);
      tie.position.set(gatherDir * 0.055, -1.44, 0.0);
      panelHolder.add(tie);

      return panelHolder;
    }

    const leftCurtain = createCurtainPanel(1.66, -1);
    const rightCurtain = createCurtainPanel(3.94, 1);
    studyWinGroup.add(leftCurtain, rightCurtain);

    animators.push((elapsedSec = 0) => {
      const breeze = Math.sin(elapsedSec * 1.35) * 0.012 + Math.sin(elapsedSec * 2.4 + 0.8) * 0.005;
      leftCurtain.rotation.z = breeze;
      rightCurtain.rotation.z = breeze * 0.9;
    });
  }

  // Partition Wall C (Interior Divider at x = +0.2, z ∈ [-4.0, +1.55], y ∈ [0.35, 4.35])
  {
    addBox(wallsGroup, 0.12, 3.00, 5.50, 0.20, 1.85, -1.20, matPlaster, { uvScale: [1.8, 1.2], ink: false });
    addBox(wallsGroup, 0.12, 0.81, 5.50, 0.20, 3.845, -1.20, matPlaster, { uvScale: [1.8, 0.4], ink: false });

    addBox(wallsGroup, 0.15, 4.00, 0.15, 0.20, 2.35, -3.99, matCedarFrame);
    addBox(wallsGroup, 0.15, 4.00, 0.15, 0.20, 2.35, 1.55, matCedarFrame);
    addBox(wallsGroup, 0.022, 0.08, 5.36, 0.128, 0.604, -1.22, matCedarWarm);
    addBox(wallsGroup, 0.020, 0.08, 5.36, 0.272, 0.404, -1.22, matCedarWarm);
    addBox(wallsGroup, 0.15, 0.09, 5.38, 0.20, 3.395, -1.22, matCedarFrame);
    addBox(wallsGroup, 0.16, 0.11, 5.64, 0.20, 4.30, -1.20, matCedarFrame);
  }

  // Exposed back-corner Japanese Hiuchi-bari (火打梁) ceiling tie-beams
  {
    function addCornerTieBeam(x1, z1, x2, z2, y = 4.27) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const beam = addBox(wallsGroup, len, 0.095, 0.11, (x1 + x2) * 0.5, y, (z1 + z2) * 0.5, matCedarWarm);
      beam.rotation.y = -Math.atan2(dz, dx);
      return beam;
    }

    addCornerTieBeam(-4.54, -3.02, -3.58, -3.94, 4.27);
    addCornerTieBeam(-0.62, -3.94, 0.16, -3.16, 4.27);
    addBox(wallsGroup, 0.12, 0.10, 0.52, 4.585, 4.27, -3.72, matCedarWarm);
  }

  // ============================================================================
  // 3. GHIBLI BROADLEAF TREE AT (-5.45, 0.20, 2.75)
  //    Spherical Normal Transfer + Alpha-Cutout Leaf Cluster Cards (< 150 crown tris!)
  // ============================================================================
  const treeGroup = new THREE.Group();
  treeGroup.name = 'GhibliBroadleafTree';
  treeGroup.position.set(-5.45, 0.20, 2.75);
  group.add(treeGroup);

  {
    const matBark = mats.std('#7D583A', { roughness: 0.88 });

    // Low-poly curving trunk (tubularSegments = 9, radialSegments = 6 -> 108 tris)
    const mainTrunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -0.06, 0.0),
      new THREE.Vector3(-0.08, 0.55, 0.06),
      new THREE.Vector3(-0.14, 1.25, 0.02),
      new THREE.Vector3(-0.06, 1.95, -0.06),
      new THREE.Vector3(-0.12, 2.42, -0.10),
    ]);
    const trunkMesh = new THREE.Mesh(createTaperedTube(mainTrunkCurve, 9, 6, 0.22, 0.075, 0.04), matBark);
    enableShadows(trunkMesh, true, true);
    treeGroup.add(trunkMesh);

    // 3 low-poly flared roots (tubularSegments = 4, radialSegments = 5 -> 3×40 = 120 tris)
    for (const ra of [0.2, 2.1, 4.1]) {
      const rc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ra) * 0.08, 0.18, Math.sin(ra) * 0.08),
        new THREE.Vector3(Math.cos(ra) * 0.24, 0.04, Math.sin(ra) * 0.24),
        new THREE.Vector3(Math.cos(ra) * 0.38, -0.03, Math.sin(ra) * 0.38),
      ]);
      const rMesh = new THREE.Mesh(createTaperedTube(rc, 4, 5, 0.085, 0.025, 0.02), matBark);
      enableShadows(rMesh, true, true);
      treeGroup.add(rMesh);
    }

    // 4 low-poly curving branches (tubularSegments = 5, radialSegments = 5 -> 4×50 = 200 tris)
    const branchCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.12, 1.32, 0.03),
        new THREE.Vector3(-0.46, 1.78, 0.34),
        new THREE.Vector3(-0.74, 2.20, 0.50),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 1.52, 0.01),
        new THREE.Vector3(0.28, 1.96, 0.26),
        new THREE.Vector3(0.50, 2.36, 0.36),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 1.72, -0.04),
        new THREE.Vector3(-0.38, 2.18, -0.44),
        new THREE.Vector3(-0.60, 2.55, -0.65),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.07, 1.88, -0.05),
        new THREE.Vector3(0.24, 2.32, -0.32),
        new THREE.Vector3(0.40, 2.70, -0.44),
      ]),
    ];
    for (const bc of branchCurves) {
      const bMesh = new THREE.Mesh(createTaperedTube(bc, 5, 5, 0.085, 0.03, 0.02), matBark);
      enableShadows(bMesh, true, true);
      treeGroup.add(bMesh);
    }

    // Crisp 256×256 procedural Ghibli multi-lobed leaf cluster silhouette (alpha = 1 inside, alpha = 0 outside)
    const leafClusterTex = mats.makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.52;

      function drawLeafLobe(ox, oy, angle, len, wid, color) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -len * 0.24);
        ctx.quadraticCurveTo(wid, len * 0.28, 0, len);
        ctx.quadraticCurveTo(-wid, len * 0.28, 0, -len * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Solid leafy center core so clusters have lush volume without pinholes
      ctx.fillStyle = '#E4F0DA';
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.24, 0, Math.PI * 2);
      ctx.fill();

      // Outer scalloped Miyazaki broadleaf lobes (15 radiating pointed leaves)
      const outerCount = 15;
      for (let i = 0; i < outerCount; i++) {
        const ang = (i / outerCount) * Math.PI * 2 + 0.15;
        const r = w * (0.14 + (i % 3) * 0.022);
        const len = w * (0.28 + (i % 2) * 0.035);
        const wid = w * (0.125 + (i % 3) * 0.012);
        drawLeafLobe(
          cx + Math.sin(ang) * r,
          cy - Math.cos(ang) * r,
          ang,
          len,
          wid,
          i % 2 === 0 ? '#E2EED8' : '#ECF6E4'
        );
      }

      // Inner overlapping gouache highlight leaves biased slightly upward toward sunlight
      const innerCount = 10;
      for (let i = 0; i < innerCount; i++) {
        const ang = (i / innerCount) * Math.PI * 2 + 0.42;
        const r = w * 0.09;
        drawLeafLobe(
          cx + Math.sin(ang) * r,
          cy - w * 0.04 - Math.cos(ang) * r,
          ang,
          w * 0.23,
          w * 0.115,
          i % 2 === 0 ? '#F5FBEF' : '#FFFFFF'
        );
      }
    });
    leafClusterTex.wrapS = THREE.ClampToEdgeWrapping;
    leafClusterTex.wrapT = THREE.ClampToEdgeWrapping;

    // 14 canopy puff centers × 5 intersecting quad cards = 70 cards = 140 triangles total (< 150 tris!)
    const puffSpecs = [
      // Lower shadow tier (#5B8C4A)
      { x: -0.72, y: 0.10, z: 0.50, r: 0.66, hex: '#5B8C4A' },
      { x: 0.54, y: 0.16, z: 0.44, r: 0.60, hex: '#5B8C4A' },
      { x: -0.60, y: 0.18, z: -0.58, r: 0.64, hex: '#5B8C4A' },
      { x: 0.46, y: 0.22, z: -0.48, r: 0.58, hex: '#5B8C4A' },
      { x: -0.06, y: 0.06, z: 0.70, r: 0.56, hex: '#5B8C4A' },
      // Mid lush tier (#77AA5C)
      { x: -0.84, y: 0.48, z: 0.08, r: 0.68, hex: '#77AA5C' },
      { x: 0.64, y: 0.52, z: 0.05, r: 0.62, hex: '#77AA5C' },
      { x: -0.28, y: 0.56, z: 0.58, r: 0.66, hex: '#77AA5C' },
      { x: -0.22, y: 0.58, z: -0.60, r: 0.64, hex: '#77AA5C' },
      { x: 0.02, y: 0.46, z: 0.02, r: 0.74, hex: '#77AA5C' },
      // Sunlit upper crown tier (#96C571)
      { x: -0.42, y: 0.94, z: 0.22, r: 0.62, hex: '#96C571' },
      { x: 0.34, y: 0.92, z: 0.24, r: 0.58, hex: '#96C571' },
      { x: -0.28, y: 0.98, z: -0.26, r: 0.60, hex: '#96C571' },
      { x: -0.02, y: 1.24, z: 0.02, r: 0.62, hex: '#96C571' },
    ];

    const baseTint = new THREE.Color('#78AB5E');
    const cPos = [];
    const cNorm = [];
    const cUv = [];
    const cCol = [];
    const cIdx = [];

    const puffCenter = new THREE.Vector3();
    const vCorner = new THREE.Vector3();
    const radialNormal = new THREE.Vector3();
    const domeNormal = new THREE.Vector3();
    const finalNormal = new THREE.Vector3();
    const cardQuat = new THREE.Quaternion();
    const cardEuler = new THREE.Euler();
    const toneColor = new THREE.Color();

    // 5 well-distributed intersecting card orientations per puff for full 3D silhouette coverage
    const cardAngles = [
      { yaw: 0.72, pitch: -0.52, roll: 0.12 },
      { yaw: 1.98, pitch: -0.46, roll: -0.15 },
      { yaw: 3.24, pitch: -0.54, roll: 0.10 },
      { yaw: 4.50, pitch: -0.48, roll: -0.12 },
      { yaw: 1.35, pitch: -1.14, roll: 0.25 },
    ];

    const quadLocal = [
      [-0.5, -0.5, 0, 0],
      [0.5, -0.5, 1, 0],
      [0.5, 0.5, 1, 1],
      [-0.5, 0.5, 0, 1],
    ];

    let vCount = 0;
    puffSpecs.forEach((ps, pIdx) => {
      puffCenter.set(ps.x, ps.y, ps.z);
      toneColor.set(ps.hex);

      // Normalize vertex color against base material color '#78AB5E' so diffuse * vColor hits exact target hex!
      const nr = toneColor.r / baseTint.r;
      const ng = toneColor.g / baseTint.g;
      const nb = toneColor.b / baseTint.b;

      for (let c = 0; c < 5; c++) {
        const ca = cardAngles[c];
        const cardSize = ps.r * (1.82 + (c % 2) * 0.14);
        cardEuler.set(
          ca.pitch + (rng() - 0.5) * 0.18,
          ca.yaw + pIdx * 0.48 + (rng() - 0.5) * 0.20,
          ca.roll + (rng() - 0.5) * 0.22,
          'YXZ'
        );
        cardQuat.setFromEuler(cardEuler);

        const ox = (rng() - 0.5) * ps.r * 0.24;
        const oy = (rng() - 0.5) * ps.r * 0.20;
        const oz = (rng() - 0.5) * ps.r * 0.24;

        for (let q = 0; q < 4; q++) {
          const [lx, ly, u, v] = quadLocal[q];
          vCorner.set(lx * cardSize, ly * cardSize, 0).applyQuaternion(cardQuat);
          vCorner.x += ps.x + ox;
          vCorner.y += ps.y + oy;
          vCorner.z += ps.z + oz;

          // CRITICAL GHIBLI SPHERICAL NORMAL TRANSFER:
          // Radial puff outward normal (~80%) blended with overarching upward canopy dome normal (~20%)
          radialNormal.subVectors(vCorner, puffCenter);
          if (radialNormal.lengthSq() < 1e-5) radialNormal.set(0, 1, 0);
          else radialNormal.normalize();

          domeNormal.set(vCorner.x * 0.45, Math.max(0.38, vCorner.y + 0.55), vCorner.z * 0.45).normalize();
          finalNormal.copy(domeNormal).lerp(radialNormal, 0.80).normalize();

          cPos.push(vCorner.x, vCorner.y, vCorner.z);
          cNorm.push(finalNormal.x, finalNormal.y, finalNormal.z);
          cUv.push(u, v);

          const sunBoost = v > 0.5 ? 1.06 : 0.96;
          cCol.push(nr * sunBoost, ng * sunBoost, nb * sunBoost);
        }

        cIdx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
        vCount += 4;
      }
    });

    const canopyGeo = new THREE.BufferGeometry();
    canopyGeo.setIndex(cIdx);
    canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    canopyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(cNorm, 3));
    canopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
    canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));

    const treeUniforms = { uTime: { value: 0 } };
    const treeWindVertexSnippet = `
      float leafSway = sin( uTime * 1.65 + position.x * 1.85 + position.z * 1.55 + position.y * 1.25 ) * 0.048
                     + cos( uTime * 2.85 + position.x * 3.10 - position.z * 2.60 ) * 0.020;
      float hWeight = clamp( ( position.y + 0.4 ) * 0.65, 0.18, 1.0 );
      transformed.x += leafSway * hWeight;
      transformed.z += leafSway * 0.65 * hWeight;
      transformed.y += sin( uTime * 2.15 + position.x * 2.30 + position.z * 2.00 ) * 0.018 * hWeight;
    `;

    const leafMat = mats.std('#78AB5E', {
      map: leafClusterTex,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      roughness: 0.85,
      vertexColors: true,
    });
    // Preserve transferred spherical cloud normals without tangent-space derivative interference
    leafMat.normalMap = null;
    leafMat.roughnessMap = null;

    leafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = treeUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${treeWindVertexSnippet}`);
      // Prevent DoubleSide from flipping transferred spherical puff normals on back-facing cards!
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize( vNormal );\nnonPerturbedNormal = normal;'
      );
    };

    const leafDepthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leafClusterTex,
      alphaTest: 0.48,
    });
    leafDepthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = treeUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${treeWindVertexSnippet}`);
    };

    const canopyMesh = new THREE.Mesh(canopyGeo, leafMat);
    canopyMesh.customDepthMaterial = leafDepthMat;
    canopyMesh.position.set(-0.08, 2.05, 0.0);
    enableShadows(canopyMesh, true, true);
    treeGroup.add(canopyMesh);

    animators.push((elapsedSec = 0) => {
      treeUniforms.uTime.value = elapsedSec;
    });
  }

  // ============================================================================
  // 4. 1-DRAW-CALL MEADOW GRASS (5-Vertex / 3-Tri Tapered Blade InstancedMesh + GPU Wind & Gradient)
  //    PLUS MERGED LOW-POLY SHRUBS & WILDFLOWERS
  // ============================================================================
  {
    const floraGroup = new THREE.Group();
    floraGroup.name = 'MeadowGrassAndWildflowers';
    islandGroup.add(floraGroup);

    function isValidGardenSpot(x, z) {
      // Strictly outside house footprint x ∈ [-4.75, +4.75], z ∈ [-4.15, +3.48]
      if (x > -4.75 && x < 4.75 && z > -4.15 && z < 3.48) return false;
      if (Math.abs(x - -0.62) < 0.78 && z > 4.66 && z < 6.04) return false;
      if (Math.abs(x - -2.60) < 0.65 && Math.abs(z - 3.66) < 0.33) return false;
      if (Math.abs(x - 0.95) < 0.69 && Math.abs(z - 3.90) < 0.33) return false;
      if (Math.hypot(x - -4.25, z - 4.35) < 0.36) return false;
      if (Math.hypot(x - -5.45, z - 2.75) < 0.34) return false;
      for (const st of tobiIshiSpecs) {
        if (Math.hypot(x - st.x, z - st.z) < 0.32) return false;
      }
      return true;
    }

    // Single 5-vertex (3-triangle) tapered blade geometry:
    // 0,1 base left/right (windWeight = 0.0), 2,3 mid left/right (0.45), 4 tip (1.0)
    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -0.028, 0.000, 0.000, // 0: base left
           0.028, 0.000, 0.000, // 1: base right
          -0.018, 0.145, 0.018, // 2: mid left
           0.018, 0.145, 0.018, // 3: mid right
           0.000, 0.300, 0.054, // 4: tapered tip
        ],
        3
      )
    );
    // Upward meadow-blended normals so blades catch golden sun evenly like the grass terrain beneath
    bladeGeo.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        [
          0, 0.94, 0.34,
          0, 0.94, 0.34,
          0, 0.94, 0.34,
          0, 0.94, 0.34,
          0, 0.96, 0.28,
        ],
        3
      )
    );
    bladeGeo.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(
        [0, 0, 1, 0, 0, 0.48, 1, 0.48, 0.5, 1],
        2
      )
    );
    bladeGeo.setAttribute(
      'windWeight',
      new THREE.Float32BufferAttribute([0.0, 0.0, 0.45, 0.45, 1.0], 1)
    );
    bladeGeo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);

    // Scatter ~500 blades across the island meadow in ONE InstancedMesh (1,500 tris, 1 draw call!)
    const targetBlades = 500;
    const bladeSpots = [];
    let attempts = 0;
    while (bladeSpots.length < targetBlades && attempts < 4500) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const rFrac = 0.42 + Math.pow(rng(), 0.60) * 0.54;
      const ux = Math.cos(angle);
      const uz = Math.sin(angle);
      const boundR = getIslandBoundary(ux, uz);
      const x = islandCenterX + ux * boundR * rFrac;
      const z = islandCenterZ + uz * boundR * rFrac;

      if (!isValidGardenSpot(x, z)) continue;
      const y = getMeadowHeight(x, z, rFrac) - 0.015;
      bladeSpots.push({
        x,
        y,
        z,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.22,
        scaleW: 0.85 + rng() * 0.55,
        scaleH: 0.78 + rng() * 0.72,
        patchVar: rng(),
      });
    }

    const patchVarArray = new Float32Array(bladeSpots.length);
    for (let i = 0; i < bladeSpots.length; i++) {
      patchVarArray[i] = bladeSpots[i].patchVar;
    }
    bladeGeo.setAttribute('aPatchVar', new THREE.InstancedBufferAttribute(patchVarArray, 1));

    const grassUniforms = {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color('#4E823B') },
      uTipColor: { value: new THREE.Color('#A5CC66') },
      uWarmTipColor: { value: new THREE.Color('#B5D975') },
    };

    const grassMat = mats.std('#FFFFFF', {
      side: THREE.DoubleSide,
      roughness: 0.86,
    });
    grassMat.normalMap = null;
    grassMat.roughnessMap = null;

    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.uniforms.uBaseColor = grassUniforms.uBaseColor;
      shader.uniforms.uTipColor = grassUniforms.uTipColor;
      shader.uniforms.uWarmTipColor = grassUniforms.uWarmTipColor;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          attribute float windWeight;
          attribute float aPatchVar;
          varying float vBladeH;
          varying float vPatchVar;`
        )
        .replace(
          '#include <project_vertex>',
          `vBladeH = windWeight;
          vPatchVar = aPatchVar;
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          float gWave1 = sin( uTime * 2.05 + mvPosition.x * 0.68 + mvPosition.z * 0.46 );
          float gWave2 = cos( uTime * 3.35 - mvPosition.x * 1.10 + mvPosition.z * 0.88 ) * 0.36;
          float gGust = ( gWave1 + gWave2 ) * 0.125 * windWeight;
          mvPosition.x += gGust;
          mvPosition.z += gGust * 0.58;
          mvPosition.y -= abs( gGust ) * 0.22 * windWeight;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uBaseColor;
          uniform vec3 uTipColor;
          uniform vec3 uWarmTipColor;
          varying float vBladeH;
          varying float vPatchVar;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 tipCol = mix( uTipColor, uWarmTipColor, vPatchVar * 0.55 );
          diffuseColor.rgb = mix( uBaseColor, tipCol, smoothstep( 0.0, 0.95, vBladeH ) );`
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal = normalize( vNormal );\nnonPerturbedNormal = normal;'
        );
    };

    const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, bladeSpots.length);
    grassInst.castShadow = false;
    grassInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < bladeSpots.length; i++) {
      const sp = bladeSpots[i];
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(sp.tiltX, sp.rotY, 0);
      dummy.scale.set(sp.scaleW, sp.scaleH, sp.scaleW);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    floraGroup.add(grassInst);

    // Zero CPU loop in animators: update only uTime uniform!
    animators.push((elapsedSec = 0) => {
      grassUniforms.uTime.value = elapsedSec;
    });

    // Merged ultra-low-poly garden shrubs + wildflowers (lavender, white daisies, yellow buttercups, coral) in ONE draw call!
    const flowerParts = [];
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.011, 1.0, 3, 1, true);
    const budGeo = new THREE.TetrahedronGeometry(0.032, 0);
    const daisyPetalGeo = new THREE.CircleGeometry(0.046, 5);
    daisyPetalGeo.rotateX(-Math.PI / 2);
    const shrubPuffGeo = new THREE.IcosahedronGeometry(1.0, 1);

    const colStem = new THREE.Color('#5B8E44');
    const colShrubA = new THREE.Color('#5E9448');
    const colShrubB = new THREE.Color('#76AC5A');
    const colLavA = new THREE.Color('#9B7EDE');
    const colLavB = new THREE.Color('#B99EF4');
    const colDaisy = new THREE.Color('#FFFDF7');
    const colGold = new THREE.Color('#F2B830');
    const colButter = new THREE.Color('#F8D344');
    const colCoral = new THREE.Color('#EE8E8B');

    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e4 = new THREE.Euler();
    const p4 = new THREE.Vector3();
    const s4 = new THREE.Vector3();

    function pushPart(geo, px, py, pz, rx, ry, rz, sx, sy, sz, color) {
      p4.set(px, py, pz);
      e4.set(rx, ry, rz);
      q4.setFromEuler(e4);
      s4.set(sx, sy, sz);
      m4.compose(p4, q4, s4);
      flowerParts.push({ geo, matrix: m4.clone(), color });
    }

    // Lavender clusters
    for (const [lx, lz] of [
      [-3.55, 4.78], [-4.78, 4.65], [-5.65, 3.55],
      [-5.85, 2.05], [-2.05, 4.88], [5.38, 0.95],
    ]) {
      const by = getMeadowHeight(lx, lz, 0.80) - 0.01;
      for (let i = 0; i < 3; i++) {
        const fx = lx + (rng() - 0.5) * 0.32;
        const fz = lz + (rng() - 0.5) * 0.32;
        const h = 0.27 + rng() * 0.12;
        pushPart(stemGeo, fx, by + h * 0.5, fz, 0, 0, 0, 1, h, 1, colStem);
        for (let b = 0; b < 3; b++) {
          pushPart(
            budGeo,
            fx,
            by + h * 0.65 + b * 0.05,
            fz,
            0,
            b * 0.8,
            0,
            0.95 - b * 0.12,
            1.35,
            0.95 - b * 0.12,
            b % 2 === 0 ? colLavA : colLavB
          );
        }
      }
    }

    // White daisies
    for (const [dx, dz] of [
      [-2.78, 4.62], [-1.58, 4.62], [0.45, 4.92], [1.65, 4.65],
      [3.35, 4.18], [-4.65, 3.88], [5.48, 2.05], [-5.45, 1.15],
    ]) {
      const by = getMeadowHeight(dx, dz, 0.80) - 0.01;
      for (let i = 0; i < 3; i++) {
        const fx = dx + (rng() - 0.5) * 0.40;
        const fz = dz + (rng() - 0.5) * 0.40;
        const h = 0.15 + rng() * 0.10;
        pushPart(stemGeo, fx, by + h * 0.5, fz, 0, 0, 0, 1, h, 1, colStem);
        pushPart(daisyPetalGeo, fx, by + h, fz, 0, rng() * Math.PI, 0, 1, 1, 1, colDaisy);
        pushPart(budGeo, fx, by + h + 0.012, fz, 0, 0, 0, 0.65, 0.55, 0.65, colGold);
      }
    }

    // Yellow buttercups & coral blossoms
    for (const [bx, bz, kind] of [
      [-0.08, 5.38, 'b'], [1.15, 4.82, 'b'], [2.85, 4.35, 'b'], [-3.85, 3.92, 'b'],
      [4.95, 3.25, 'c'], [5.42, 1.48, 'c'], [-1.08, 5.45, 'c'], [-5.15, -0.45, 'b'],
    ]) {
      const by = getMeadowHeight(bx, bz, 0.80) - 0.01;
      const bCol = kind === 'c' ? colCoral : colButter;
      for (let i = 0; i < 3; i++) {
        const fx = bx + (rng() - 0.5) * 0.40;
        const fz = bz + (rng() - 0.5) * 0.40;
        const h = 0.15 + rng() * 0.10;
        pushPart(stemGeo, fx, by + h * 0.5, fz, 0, 0, 0, 1, h, 1, colStem);
        pushPart(budGeo, fx, by + h, fz, 0, rng() * Math.PI, 0, 1.25, 0.85, 1.25, bCol);
      }
    }

    const mergedWildflowerGeo = mergeColoredParts(flowerParts);
    const matWildflowers = mats.std('#FFFFFF', {
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.84,
    });
    matWildflowers.normalMap = null;
    matWildflowers.roughnessMap = null;
    matWildflowers.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float flSway = sin( uTime * 2.0 + position.x * 0.75 + position.z * 0.55 ) * 0.022 * clamp( position.y * 2.5, 0.0, 1.0 );
          transformed.x += flSway;
          transformed.z += flSway * 0.6;`
        );
    };

    const wildflowerMesh = new THREE.Mesh(mergedWildflowerGeo, matWildflowers);
    enableShadows(wildflowerMesh, true, true);
    floraGroup.add(wildflowerMesh);
  }

  // ============================================================================
  // 5. CHARMING RED VINTAGE POSTBOX (postboxGroup) AT (-4.25, 0.22, 4.35)
  //    Low-poly (radialSegments <= 14) + userData.zone = 'follow' on all meshes
  // ============================================================================
  const postboxGroup = new THREE.Group();
  postboxGroup.name = 'RedVintagePostbox';
  postboxGroup.position.set(-4.25, 0.22, 4.35);
  postboxGroup.rotation.y = Math.PI * 0.22;
  postboxGroup.userData.zone = 'follow';
  group.add(postboxGroup);

  {
    const matPostStoneBase = mats.std('#8B8477');
    const matPostRed = mats.std('#D14130', { roughness: 0.55 });
    const matPostRedDark = mats.std('#A92E20', { roughness: 0.60 });
    const matSlotInterior = mats.std('#2D1B18');
    const matBrass = mats.std('#E4B854', { roughness: 0.35, metalness: 0.65 });
    const matEmblemCream = mats.std('#FFF5DC');

    const stonePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.11, 12), matPostStoneBase);
    stonePlinth.position.y = 0.055;
    mats.addInkEdges(stonePlinth, 32);
    postboxGroup.add(stonePlinth);

    const ironFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.10, 12), matPostRedDark);
    ironFoot.position.y = 0.16;
    postboxGroup.add(ironFoot);

    const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.212, 0.94, 12), matPostRed);
    mainBody.position.y = 0.67;
    mats.addInkEdges(mainBody, 38);
    postboxGroup.add(mainBody);

    // Low-poly cast molding collar rings (12 radial segs)
    for (const ry of [0.22, 0.66, 1.08]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.224, 0.224, 0.026, 12), matPostRedDark);
      ring.position.y = ry;
      postboxGroup.add(ring);
    }

    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.045, 12), matPostRed);
    capBrim.position.y = 1.155;
    mats.addInkEdges(capBrim, 34);
    postboxGroup.add(capBrim);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      matPostRed
    );
    dome.scale.set(1, 0.78, 1);
    dome.position.y = 1.17;
    postboxGroup.add(dome);

    const topKnob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), matPostRedDark);
    topKnob.position.y = 1.365;
    postboxGroup.add(topKnob);

    const slotRecess = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.048, 0.05), matSlotInterior);
    slotRecess.position.set(0, 0.92, 0.195);
    postboxGroup.add(slotRecess);

    const visorHood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.09), matPostRed);
    visorHood.position.set(0, 0.955, 0.218);
    visorHood.rotation.x = 0.22;
    mats.addInkEdges(visorHood, 28);
    postboxGroup.add(visorHood);

    const brassPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.018), matBrass);
    brassPlaque.position.set(0, 0.78, 0.208);
    postboxGroup.add(brassPlaque);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.016), matPostRedDark);
    doorFrame.position.set(0, 0.44, 0.204);
    mats.addInkEdges(doorFrame, 28);
    postboxGroup.add(doorFrame);

    const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 8), matBrass);
    keyhole.rotation.x = Math.PI / 2;
    keyhole.position.set(0.055, 0.44, 0.212);
    postboxGroup.add(keyhole);

    // Classic Japanese 〒 postal emblem
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.015, 0.014), matEmblemCream);
    barTop.position.set(0, 1.032, 0.209);
    const barMid = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.015, 0.014), matEmblemCream);
    barMid.position.set(0, 1.002, 0.209);
    const barVert = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.048, 0.014), matEmblemCream);
    barVert.position.set(0, 0.982, 0.209);
    postboxGroup.add(barTop, barMid, barVert);

    postboxGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.zone = 'follow';
        enableShadows(child, true, true);
      }
    });
  }

  return {
    group,
    postboxGroup,
    questAnchor: new THREE.Vector3(-4.25, 2.55, 4.35),
    animators,
  };
}
