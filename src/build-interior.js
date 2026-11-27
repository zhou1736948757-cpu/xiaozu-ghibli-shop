// Studio Ghibli Lived-In Tatami Bedroom & Sunlit Study Interior (Low-Poly PBR Optimized)
// Exports buildInterior(THREE, mats) matching the architectural shell 1:1

import { GLTFLoader } from '../vendor/three/GLTFLoader.js';

export function buildInterior(THREE, mats) {
  const group = new THREE.Group();
  group.name = 'InteriorRoot';

  const bookshelfGroup = new THREE.Group();
  bookshelfGroup.name = 'ZoneMaterials_Bookshelf';

  const deskStationGroup = new THREE.Group();
  deskStationGroup.name = 'ZoneSoftware_DeskStation';

  const teaHospitalityGroup = new THREE.Group();
  teaHospitalityGroup.name = 'ZoneTip_TeaHospitality';

  const animators = [];

  // Deterministic PRNG so lived-in book/prop placement is repeatable and art-directed
  let seed = 20261126;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function randRange(min, max) {
    return min + (max - min) * rand();
  }

  // Lightweight low-poly soft cushion/futon geometry (sx <= 5, sy <= 2, sz <= 5)
  // Fine surface stitch/weave relief comes from mats PBR normal + roughness maps!
  function makeSoftCushionGeo(w, h, d, sx = 4, sy = 2, sz = 4, opts = {}) {
    const { roundness = 0.22, dome = 0.03, tuft = 0 } = opts;
    const geo = new THREE.BoxGeometry(w, h, d, sx, sy, sz);
    const pos = geo.attributes.position;
    const hw = w * 0.5;
    const hh = h * 0.5;
    const hd = d * 0.5;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const nx = x / hw;
      const ny = y / hh;
      const nz = z / hd;

      const edgeFactor = Math.max(0, 1 - roundness * (nx * nx * nz * nz));
      x *= 0.96 + 0.04 * edgeFactor;
      z *= 0.96 + 0.04 * edgeFactor;

      const radial2 = nx * nx + nz * nz;
      y *= Math.max(0, 1 - 0.17 * radial2);

      if (ny > 0) {
        const canopy = Math.max(0, (1 - nx * nx * 0.86) * (1 - nz * nz * 0.86));
        y += dome * canopy * ny;
        if (tuft > 0) {
          y -= tuft * Math.exp(-radial2 * 5.5);
        }
      }

      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Sculpted low-poly arched Ghibli leaf blade (12 triangles per leaf!)
  function makeCurvedLeafGeo(w, len, arch = 0.09) {
    const geo = new THREE.PlaneGeometry(w, len, 2, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i) + len * 0.5; // shift base to y = 0, tip at y = len
      const t = Math.max(0, Math.min(1, y / len));
      const profile = Math.sin(Math.pow(t, 0.72) * Math.PI);
      x *= profile;
      const vCrease = Math.abs(x / (w * 0.5 + 1e-5)) * 0.014 * profile;
      const z = -Math.sin(t * Math.PI) * arch + vCrease;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function setShadow(obj, cast = true, receive = true) {
    obj.castShadow = cast;
    obj.receiveShadow = receive;
    return obj;
  }

  // Shared reusable low-poly unit primitives
  const sharedLowSphereGeo = new THREE.SphereGeometry(1, 5, 3);
  const sharedMedSphereGeo = new THREE.SphereGeometry(1, 8, 5);
  const sharedCupBodyGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.072, 7);
  const sharedTeaSurfGeo = new THREE.CylinderGeometry(0.037, 0.037, 0.004, 7);
  const sharedUnitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  // Shared PBR-backed wood, textile & ceramic materials
  const matLightOak = mats.toon(0xffffff, { map: mats.lightWoodTex });
  const matWarmCedar = mats.toon(0xffffff, { map: mats.woodFloorTex });
  const matDarkWalnut = mats.toon(0xffffff, { map: mats.darkTimberTex });
  const matCreamCloth = mats.toon(0xfaf3e6);
  const matWarmWhite = mats.toon(0xf6f1e7);
  const matPages = mats.toon(0xf8f1df);
  const matTerracotta = mats.toon(0xc56b4b);
  const matTerracottaDark = mats.toon(0x9e4f35);
  const matSoil = mats.toon(0x523b2b);

  // ============================================================================
  // 1. TATAMI BEDROOM FLOOR (6 Individual Mats in Authentic 6-Jo Shugi-jiki)
  // x in [-4.52, +0.12], z in [-3.92, +2.35], thickness = 0.06 -> surface y = 0.62
  // ============================================================================
  {
    const tatamiGroup = new THREE.Group();
    tatamiGroup.name = 'TatamiFloorMats';

    const x0 = -4.52;
    const x1 = 0.12;
    const z0 = -3.92;
    const z1 = 2.35;
    const totalW = x1 - x0; // 4.64
    const totalL = z1 - z0; // 6.27
    const ux = totalW / 3;
    const uz = totalL / 4;
    const thick = 0.048;
    const yCenter = 0.574 + thick * 0.5; // bottom = 0.574, top = 0.622 (cleanly separated from liner!)
    const gap = 0.012;

    const liner = new THREE.Mesh(
      new THREE.BoxGeometry(totalW - 0.02, 0.012, totalL - 0.02),
      mats.toon(0x465239)
    );
    liner.position.set((x0 + x1) * 0.5, 0.564, (z0 + z1) * 0.5);
    liner.receiveShadow = true;
    tatamiGroup.add(liner);

    const matTatamiA = mats.toon(0xffffff, { map: mats.tatamiTexA });
    const matTatamiB = mats.toon(0xffffff, { map: mats.tatamiTexB });
    const matTatamiEdge = mats.toon(0x4e6b48);
    const matStrawSide = mats.toon(0xb8be78);

    const zLongGeo = new THREE.BoxGeometry(ux - gap, thick, 2 * uz - gap);
    const xLongGeo = new THREE.BoxGeometry(uz - gap, thick, 2 * ux - gap);

    const layout = [
      [0, 1, 0, 2, false, true],  // Back-left (Z-long)
      [1, 2, 0, 1, true, false],  // Back-right (X-long)
      [2, 1, 1, 2, false, true],  // Mid-right (Z-long)
      [1, 2, 3, 1, true, false],  // Front-right (X-long)
      [0, 1, 2, 2, false, false], // Front-left (Z-long)
      [1, 1, 1, 2, false, true],  // Center mat (Z-long)
    ];

    for (const [c0, cs, r0, rs, rotXLong, isA] of layout) {
      const cx = x0 + (c0 + cs * 0.5) * ux;
      const cz = z0 + (r0 + rs * 0.5) * uz;
      const topMat = isA ? matTatamiA : matTatamiB;
      const materials = [
        matTatamiEdge,
        matTatamiEdge,
        topMat,
        matStrawSide,
        matStrawSide,
        matStrawSide,
      ];
      const mesh = new THREE.Mesh(rotXLong ? xLongGeo : zLongGeo, materials);
      mesh.position.set(cx, yCenter, cz);
      if (rotXLong) mesh.rotation.y = Math.PI * 0.5;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mats.addInkEdges(mesh, 35);
      tatamiGroup.add(mesh);
    }

    group.add(tatamiGroup);
  }

  // ============================================================================
  // 1A. SHOJI SLIDING PAPER SCREENS
  // z = -3.94, x in [-3.25, -0.15], y in [0.62, 3.35]
  // ============================================================================
  {
    const shojiGroup = new THREE.Group();
    shojiGroup.name = 'ShojiScreens';

    const openX0 = -3.25;
    const openX1 = -0.15;
    const openW = openX1 - openX0;
    const openY0 = 0.62;
    const openY1 = 3.35;
    const trackH = 0.035;

    const railGeo = new THREE.BoxGeometry(openW, trackH, 0.09);
    for (const ty of [openY0 + trackH * 0.5, openY1 - trackH * 0.5]) {
      const rail = new THREE.Mesh(railGeo, matWarmCedar);
      rail.position.set((openX0 + openX1) * 0.5, ty, -3.94);
      setShadow(rail, true, true);
      mats.addInkEdges(rail);
      shojiGroup.add(rail);
    }

    const shojiPaperMat = new THREE.MeshStandardMaterial({
      color: 0xfff9ea,
      emissive: 0xffdf9e,
      emissiveIntensity: 0.34,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });

    const pw = 1.58;
    const ph = openY1 - openY0 - trackH * 2;
    const ft = 0.032;
    const st = 0.055;
    const kickH = 0.50;
    const innerW = pw - st * 2;
    const paperBottom = -ph * 0.5 + kickH + st * 0.8;
    const paperTop = ph * 0.5 - st;
    const paperH = paperTop - paperBottom;
    const paperCenterY = (paperBottom + paperTop) * 0.5;

    const stileGeo = new THREE.BoxGeometry(st, ph, ft);
    const mainRailGeo = new THREE.BoxGeometry(innerW, st, ft);
    const midRailGeo = new THREE.BoxGeometry(innerW, st * 0.8, ft);
    const kickGeo = new THREE.BoxGeometry(innerW, kickH - st * 0.6, 0.018);
    const paperGeo = new THREE.PlaneGeometry(innerW + 0.01, paperH + 0.01);
    const vMuntinGeo = new THREE.BoxGeometry(0.016, paperH, 0.022);
    const hMuntinGeo = new THREE.BoxGeometry(innerW, 0.015, 0.016);
    const hikiteGeo = new THREE.BoxGeometry(0.024, 0.075, 0.036);

    function createShojiPanel() {
      const panel = new THREE.Group();

      for (const sx of [-pw * 0.5 + st * 0.5, pw * 0.5 - st * 0.5]) {
        const stile = new THREE.Mesh(stileGeo, matWarmCedar);
        stile.position.set(sx, 0, 0);
        setShadow(stile, true, true);
        mats.addInkEdges(stile);
        panel.add(stile);
      }

      for (const [ry, g] of [
        [-ph * 0.5 + st * 0.5, mainRailGeo],
        [-ph * 0.5 + kickH + st * 0.4, midRailGeo],
        [ph * 0.5 - st * 0.5, mainRailGeo],
      ]) {
        const hRail = new THREE.Mesh(g, matWarmCedar);
        hRail.position.set(0, ry, 0);
        setShadow(hRail, true, true);
        mats.addInkEdges(hRail);
        panel.add(hRail);
      }

      const kickBoard = new THREE.Mesh(kickGeo, matLightOak);
      kickBoard.position.set(0, -ph * 0.5 + st + (kickH - st) * 0.5, 0);
      setShadow(kickBoard, true, true);
      mats.addInkEdges(kickBoard);
      panel.add(kickBoard);

      const paperMesh = new THREE.Mesh(paperGeo, shojiPaperMat);
      paperMesh.position.set(0, paperCenterY, -0.004);
      paperMesh.castShadow = false;
      paperMesh.receiveShadow = true;
      panel.add(paperMesh);

      for (let c = 1; c < 3; c++) {
        const vBar = new THREE.Mesh(vMuntinGeo, matLightOak);
        vBar.position.set(-innerW * 0.5 + (innerW / 3) * c, paperCenterY, 0.003);
        setShadow(vBar, true, true);
        panel.add(vBar);
      }
      for (let r = 1; r < 5; r++) {
        const hBar = new THREE.Mesh(hMuntinGeo, matLightOak);
        hBar.position.set(0, paperBottom + (paperH / 5) * r, 0.003);
        setShadow(hBar, true, true);
        panel.add(hBar);
      }

      const hikite = new THREE.Mesh(hikiteGeo, matDarkWalnut);
      hikite.position.set(pw * 0.5 - st * 0.5, -0.12, 0.002);
      panel.add(hikite);

      return panel;
    }

    const panelCenterY = (openY0 + openY1) * 0.5;
    const leftShoji = createShojiPanel();
    leftShoji.position.set(openX0 + pw * 0.5, panelCenterY, -3.96);
    shojiGroup.add(leftShoji);

    const rightShoji = createShojiPanel();
    rightShoji.position.set(-1.74, panelCenterY, -3.92);
    shojiGroup.add(rightShoji);

    group.add(shojiGroup);
  }

  // ============================================================================
  // 1B. PLUSH QUILTED FUTON BED (Low-poly + mats.futonTex stitched quilt normalMap!)
  // x in [-3.35, -0.65], z in [-3.65, -1.25], resting on tatami y = 0.62
  // ============================================================================
  {
    const futonGroup = new THREE.Group();
    futonGroup.name = 'FutonBed';
    futonGroup.position.set(-2.52, 0.62, -2.42);

    const mattress = new THREE.Mesh(
      makeSoftCushionGeo(2.62, 0.13, 1.88, 3, 1, 3, { roundness: 0.24, dome: 0.02 }),
      matWarmWhite
    );
    mattress.position.set(0, 0.065, 0);
    setShadow(mattress, true, true);
    mats.addInkEdges(mattress, 42);
    futonGroup.add(mattress);

    const quiltMat = mats.toon(0xffffff, { map: mats.futonTex });
    const quilt = new THREE.Mesh(
      makeSoftCushionGeo(1.92, 0.17, 1.80, 4, 2, 4, { roundness: 0.26, dome: 0.068 }),
      quiltMat
    );
    quilt.position.set(0.32, 0.18, 0);
    setShadow(quilt, true, true);
    mats.addInkEdges(quilt, 45);
    futonGroup.add(quilt);

    const collar = new THREE.Mesh(
      makeSoftCushionGeo(0.42, 0.085, 1.82, 2, 1, 3, { roundness: 0.24, dome: 0.026 }),
      mats.toon(0xfcf9f2)
    );
    collar.position.set(-0.56, 0.225, 0);
    collar.rotation.z = 0.06;
    setShadow(collar, true, true);
    mats.addInkEdges(collar, 45);
    futonGroup.add(collar);

    const pillow = new THREE.Mesh(
      makeSoftCushionGeo(0.46, 0.14, 0.72, 3, 2, 3, { roundness: 0.34, dome: 0.045 }),
      mats.toon(0xf8eed9)
    );
    pillow.position.set(-0.98, 0.185, 0);
    pillow.rotation.set(0, 0.04, -0.08);
    setShadow(pillow, true, true);
    mats.addInkEdges(pillow, 48);
    futonGroup.add(pillow);

    group.add(futonGroup);
  }

  // ============================================================================
  // 1C. REAL DECIMATED 3D RIGGED CAT GLB at (-0.92, 0.62, 1.28)
  // ============================================================================
  {
    const catRoot = new THREE.Group();
    catRoot.name = 'SleepingGingerCat';
    catRoot.position.set(-0.92, 0.62, 1.28);

    // Thin cozy round woven straw/linen cat cushion on the sunlit Tatami mat
    const catCushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.30, 0.024, 14),
      mats.toon(0xe8dcc4)
    );
    catCushion.position.set(0, 0.012, 0);
    setShadow(catCushion, true, true);
    mats.addInkEdges(catCushion, 38);
    catRoot.add(catCushion);

    // Pivot rests flush on top of cushion (y = 0.024), facing into the sunlit room
    const catPivot = new THREE.Group();
    catPivot.position.set(0, 0.024, 0);
    catPivot.rotation.y = 0.58;
    catRoot.add(catPivot);

    const catBones = {};
    const catRestQuats = {};
    let catLoaded = false;

    const catUrl = new URL('../assets/cat_lowpoly.glb', import.meta.url).href;
    new GLTFLoader().load(
      catUrl,
      (gltf) => {
        const catModel = gltf.scene;
        catModel.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(catModel);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scaleFactor = 0.42 / Math.max(0.01, size.y);
        catModel.scale.setScalar(scaleFactor);
        catModel.position.set(
          -center.x * scaleFactor,
          -box.min.y * scaleFactor,
          -center.z * scaleFactor
        );

        catModel.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            const upgradeMat = (oldMat) => {
              const map = oldMat?.map || null;
              if (map) {
                map.colorSpace = THREE.SRGBColorSpace;
                map.needsUpdate = true;
              }
              return new THREE.MeshStandardMaterial({
                map,
                color: 0xffeada,
                roughness: 0.84,
                metalness: 0.02,
                side: oldMat?.side ?? THREE.FrontSide,
              });
            };
            child.material = Array.isArray(child.material)
              ? child.material.map(upgradeMat)
              : upgradeMat(child.material);
          }
        });

        // Grab bones by name (supporting both raw GLTF dotted names and Three.js sanitized names)
        const boneSpecs = [
          ['head', ['head_018']],
          ['neck', ['neck_017']],
          ['earL', ['ear.L_019', 'earL_019']],
          ['earR', ['ear.R_020', 'earR_020']],
          ['tail0', ['tail_07']],
          ['tail1', ['tail.01_08', 'tail01_08']],
          ['tail2', ['tail.02_09', 'tail02_09']],
          ['tail3', ['tail.03_010', 'tail03_010']],
          ['torso', ['torso_02']],
        ];
        for (const [key, candidates] of boneSpecs) {
          for (const candidate of candidates) {
            const found = catModel.getObjectByName(candidate);
            if (found) {
              catBones[key] = found;
              catRestQuats[key] = found.quaternion.clone();
              break;
            }
          }
        }

        catPivot.add(catModel);
        catLoaded = true;
      },
      undefined,
      (err) => {
        console.warn('Failed to load cat_lowpoly.glb:', err);
      }
    );

    group.add(catRoot);

    const tmpEuler = new THREE.Euler();
    const tmpQuat = new THREE.Quaternion();
    function setBoneDelta(key, rx, ry, rz) {
      const bone = catBones[key];
      const rest = catRestQuats[key];
      if (!bone || !rest) return;
      tmpEuler.set(rx, ry, rz);
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    }

    animators.push((elapsedSec) => {
      if (!catLoaded) return;

      // Slow peaceful sunlit breathing (feet stay pinned at y = 0.024 on cushion)
      const breath = Math.sin(elapsedSec * 1.65);
      catPivot.scale.set(
        1 + breath * 0.013,
        1 + breath * 0.022,
        1 + breath * 0.013
      );
      setBoneDelta('torso', breath * 0.006, 0, 0);

      // Lazy S-wave tail sway across tail_07 and tail.01_08..tail.03_010
      const tailRate = elapsedSec * 1.35;
      setBoneDelta('tail0', Math.sin(tailRate * 0.7) * 0.03, 0, Math.sin(tailRate) * 0.07);
      setBoneDelta('tail1', Math.sin(tailRate * 0.7 - 0.55) * 0.04, 0, Math.sin(tailRate - 0.65) * 0.13);
      setBoneDelta('tail2', Math.sin(tailRate * 0.7 - 1.10) * 0.05, 0, Math.sin(tailRate - 1.30) * 0.17);
      setBoneDelta('tail3', Math.sin(tailRate * 0.7 - 1.65) * 0.05, 0, Math.sin(tailRate - 1.95) * 0.21);

      // Subtle sleepy head turn & gentle nod on neck_017 / head_018
      const sleepyTurn = Math.sin(elapsedSec * 0.42) * 0.08 + Math.sin(elapsedSec * 0.19) * 0.04;
      const sleepyNod = Math.sin(elapsedSec * 0.78) * 0.045 + 0.025;
      const sleepyTilt = Math.sin(elapsedSec * 0.33 + 1.1) * 0.035;
      setBoneDelta('neck', sleepyNod * 0.45, sleepyTurn * 0.45, sleepyTilt * 0.3);
      setBoneDelta('head', sleepyNod * 0.65, sleepyTurn * 0.65, sleepyTilt * 0.7);

      // Occasional cute ear twitches on ear.R_020 and ear.L_019
      const twitchPhaseR = elapsedSec % 6.4;
      const twitchR =
        twitchPhaseR < 0.26 ? Math.sin((twitchPhaseR / 0.26) * Math.PI * 2) * 0.20 : 0;
      setBoneDelta('earR', twitchR * 0.4, 0, twitchR);

      const twitchPhaseL = (elapsedSec + 2.9) % 9.1;
      const twitchL =
        twitchPhaseL < 0.24 ? Math.sin((twitchPhaseL / 0.24) * Math.PI * 2) * 0.17 : 0;
      setBoneDelta('earL', twitchL * 0.4, 0, -twitchL);
    });
  }

  // ============================================================================
  // 1D. LEFT WALL LIVED-IN DETAILS (against x = -4.50)
  // ============================================================================
  {
    const leftWallProps = new THREE.Group();
    leftWallProps.name = 'LeftWallLivedInDetails';

    const railX = -4.50;
    const pegRail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 2.08), matWarmCedar);
    pegRail.position.set(railX, 2.65, -0.15);
    setShadow(pegRail, true, true);
    mats.addInkEdges(pegRail);
    leftWallProps.add(pegRail);

    const pegStemGeo = new THREE.CylinderGeometry(0.016, 0.02, 0.11, 6);
    for (const pz of [-0.92, -0.38, 0.16, 0.66]) {
      const pegStem = new THREE.Mesh(pegStemGeo, matDarkWalnut);
      pegStem.rotation.z = -Math.PI * 0.5;
      pegStem.position.set(railX + 0.06, 2.65, pz);
      setShadow(pegStem, true, false);
      leftWallProps.add(pegStem);

      const pegKnob = new THREE.Mesh(sharedLowSphereGeo, matDarkWalnut);
      pegKnob.scale.set(0.024, 0.024, 0.024);
      pegKnob.position.set(railX + 0.115, 2.65, pz);
      leftWallProps.add(pegKnob);
    }

    // Woven straw sunhat with dark brown ribbon
    const strawTex = mats.makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#E4C27A';
      ctx.fillRect(0, 0, w, h);
      for (let r = 8; r < w * 0.7; r += 6) {
        ctx.strokeStyle = r % 12 === 0 ? 'rgba(155,112,48,0.28)' : 'rgba(255,244,205,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    const matStraw = mats.toon(0xffffff, { map: strawTex, side: THREE.DoubleSide });
    const matRibbon = mats.toon(0x5b3722, { side: THREE.DoubleSide });

    const hatGroup = new THREE.Group();
    hatGroup.position.set(railX + 0.10, 2.46, 0.66);
    hatGroup.rotation.z = -Math.PI * 0.5 + 0.18;

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.018, 10), matStraw);
    setShadow(brim, true, true);
    mats.addInkEdges(brim, 40);
    hatGroup.add(brim);

    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matStraw
    );
    crown.position.y = 0.005;
    crown.scale.set(1, 0.85, 1);
    setShadow(crown, true, true);
    hatGroup.add(crown);

    const ribbonBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.167, 0.169, 0.038, 10, 1, true),
      matRibbon
    );
    ribbonBand.position.y = 0.025;
    hatGroup.add(ribbonBand);

    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(sharedUnitBoxGeo, matRibbon);
      tail.scale.set(0.028, 0.18, 0.008);
      tail.position.set(-0.14, -0.06, side * 0.03);
      tail.rotation.z = 0.25 + side * 0.12;
      hatGroup.add(tail);
    }
    leftWallProps.add(hatGroup);

    // Small leather shoulder bag
    const bagGroup = new THREE.Group();
    const matLeather = mats.toon(0x9e5c34);
    const matLeatherDark = mats.toon(0x6e3b1e);
    const matBrass = mats.std(0xd9ae52, { roughness: 0.38, metalness: 0.65 });

    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(railX + 0.05, 1.88, 0.55),
      new THREE.Vector3(railX + 0.06, 2.32, 0.60),
      new THREE.Vector3(railX + 0.09, 2.66, 0.66),
      new THREE.Vector3(railX + 0.06, 2.32, 0.72),
      new THREE.Vector3(railX + 0.05, 1.88, 0.77),
    ]);
    const strapMesh = new THREE.Mesh(
      new THREE.TubeGeometry(strapCurve, 8, 0.011, 4, false),
      matLeatherDark
    );
    setShadow(strapMesh, true, false);
    bagGroup.add(strapMesh);

    const bagBody = new THREE.Mesh(
      makeSoftCushionGeo(0.13, 0.24, 0.28, 2, 1, 2, { roundness: 0.28, dome: 0.015 }),
      matLeather
    );
    bagBody.position.set(railX + 0.075, 1.79, 0.66);
    setShadow(bagBody, true, true);
    mats.addInkEdges(bagBody, 42);
    bagGroup.add(bagBody);

    const bagFlap = new THREE.Mesh(
      makeSoftCushionGeo(0.14, 0.13, 0.27, 2, 1, 2, { roundness: 0.26 }),
      matLeatherDark
    );
    bagFlap.position.set(railX + 0.082, 1.84, 0.66);
    mats.addInkEdges(bagFlap, 42);
    bagGroup.add(bagFlap);

    const clasp = new THREE.Mesh(sharedUnitBoxGeo, matBrass);
    clasp.scale.set(0.025, 0.032, 0.032);
    clasp.position.set(railX + 0.15, 1.78, 0.66);
    bagGroup.add(clasp);

    leftWallProps.add(bagGroup);

    // Draped oatmeal cardigan / jacket
    const cardiganGroup = new THREE.Group();
    cardiganGroup.position.set(railX + 0.09, 2.63, -0.38);
    const matOatmeal = mats.toon(0xdfd4c2);
    const matOatmealTrim = mats.toon(0xcbbfaa);
    const cardiganHalfGeo = makeSoftCushionGeo(0.11, 0.78, 0.22, 2, 2, 2, {
      roundness: 0.28,
      dome: 0.015,
    });
    const cuffGeo = new THREE.CylinderGeometry(0.058, 0.054, 0.05, 6);
    const btnGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.01, 5);

    for (const side of [-1, 1]) {
      const frontHalf = new THREE.Mesh(cardiganHalfGeo, matOatmeal);
      frontHalf.position.set(0.01, -0.40, side * 0.095);
      frontHalf.rotation.x = side * 0.05;
      setShadow(frontHalf, true, true);
      mats.addInkEdges(frontHalf, 45);
      cardiganGroup.add(frontHalf);

      const sleeveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.06, side * 0.15),
        new THREE.Vector3(0.02, -0.34, side * 0.25),
        new THREE.Vector3(0.01, -0.68, side * 0.23),
      ]);
      const sleeve = new THREE.Mesh(
        new THREE.TubeGeometry(sleeveCurve, 6, 0.062, 5, false),
        matOatmeal
      );
      setShadow(sleeve, true, true);
      cardiganGroup.add(sleeve);

      const cuff = new THREE.Mesh(cuffGeo, matOatmealTrim);
      cuff.position.set(0.01, -0.70, side * 0.23);
      cardiganGroup.add(cuff);
    }

    const collarLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.026, 4, 6, Math.PI * 1.3),
      matOatmealTrim
    );
    collarLoop.rotation.set(Math.PI * 0.85, Math.PI * 0.5, 0);
    collarLoop.position.set(0.02, -0.03, 0);
    cardiganGroup.add(collarLoop);

    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(btnGeo, matDarkWalnut);
      btn.rotation.z = Math.PI * 0.5;
      btn.position.set(0.068, -0.26 - b * 0.11, 0.02);
      cardiganGroup.add(btn);
    }

    leftWallProps.add(cardiganGroup);

    // 4 small framed watercolor postcards on left wall near futon
    const postcardSpecs = [
      { z: -3.05, y: 2.66, w: 0.34, h: 0.26, scene: 'cloudHill' },
      { z: -2.56, y: 2.92, w: 0.32, h: 0.25, scene: 'meadowTree' },
      { z: -2.54, y: 2.48, w: 0.30, h: 0.24, scene: 'sunsetCottage' },
      { z: -2.06, y: 2.74, w: 0.28, h: 0.34, scene: 'seaHorizon' },
    ];

    for (const pc of postcardSpecs) {
      const artTex = mats.makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.fillStyle = '#FAF5E8';
        ctx.fillRect(0, 0, w, h);
        const m = 14;
        const iw = w - m * 2;
        const ih = h - m * 2;

        if (pc.scene === 'cloudHill') {
          const g = ctx.createLinearGradient(0, m, 0, m + ih);
          g.addColorStop(0, '#82B8DC');
          g.addColorStop(0.65, '#C8E4F2');
          g.addColorStop(0.66, '#7DB360');
          g.addColorStop(1, '#588B44');
          ctx.fillStyle = g;
          ctx.fillRect(m, m, iw, ih);
          ctx.fillStyle = 'rgba(255,253,246,0.92)';
          ctx.beginPath();
          ctx.arc(w * 0.48, h * 0.42, 18, 0, Math.PI * 2);
          ctx.arc(w * 0.62, h * 0.45, 14, 0, Math.PI * 2);
          ctx.fill();
        } else if (pc.scene === 'meadowTree') {
          ctx.fillStyle = '#B8DFF0';
          ctx.fillRect(m, m, iw, ih);
          ctx.fillStyle = '#89BA65';
          ctx.fillRect(m, m + ih * 0.58, iw, ih * 0.42);
          ctx.fillStyle = '#6C4B33';
          ctx.fillRect(w * 0.48, h * 0.50, 6, 22);
          ctx.fillStyle = '#5D9448';
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.42, 20, 0, Math.PI * 2);
          ctx.fill();
        } else if (pc.scene === 'sunsetCottage') {
          const g = ctx.createLinearGradient(0, m, 0, m + ih);
          g.addColorStop(0, '#F0B67F');
          g.addColorStop(0.6, '#FADFA8');
          g.addColorStop(0.61, '#8FA862');
          g.addColorStop(1, '#6C8748');
          ctx.fillStyle = g;
          ctx.fillRect(m, m, iw, ih);
          ctx.fillStyle = '#F5EBD6';
          ctx.fillRect(w * 0.42, h * 0.52, 22, 16);
          ctx.fillStyle = '#C45B46';
          ctx.beginPath();
          ctx.moveTo(w * 0.39, h * 0.52);
          ctx.lineTo(w * 0.51, h * 0.41);
          ctx.lineTo(w * 0.63, h * 0.52);
          ctx.fill();
        } else {
          ctx.fillStyle = '#9ED0E6';
          ctx.fillRect(m, m, iw, ih * 0.55);
          ctx.fillStyle = '#4E8FB0';
          ctx.fillRect(m, m + ih * 0.55, iw, ih * 0.45);
          ctx.fillStyle = '#FFF9EE';
          ctx.beginPath();
          ctx.moveTo(w * 0.48, h * 0.35);
          ctx.lineTo(w * 0.58, h * 0.58);
          ctx.lineTo(w * 0.44, h * 0.58);
          ctx.fill();
        }
      });

      const frameGroup = new THREE.Group();
      frameGroup.position.set(-4.505, pc.y, pc.z);

      const frameBox = new THREE.Mesh(new THREE.BoxGeometry(0.024, pc.h, pc.w), matLightOak);
      setShadow(frameBox, true, true);
      mats.addInkEdges(frameBox);
      frameGroup.add(frameBox);

      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(pc.w - 0.04, pc.h - 0.04),
        new THREE.MeshBasicMaterial({
          map: artTex,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        })
      );
      artPlane.rotation.y = Math.PI * 0.5;
      artPlane.position.x = 0.016;
      frameGroup.add(artPlane);

      leftWallProps.add(frameGroup);
    }

    // Woven rattan laundry/storage basket at (-3.85, 0.62, 1.55)
    const rattanTex = mats.makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#C59153';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? 'rgba(92,54,20,0.25)' : 'rgba(255,235,195,0.18)';
        ctx.fillRect(0, y, w, 4);
      }
      for (let x = 0; x < w; x += 12) {
        ctx.strokeStyle = 'rgba(105,62,24,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }, 2, 1);

    const basketGroup = new THREE.Group();
    basketGroup.position.set(-3.85, 0.62, 1.55);

    const matRattan = mats.toon(0xffffff, { map: rattanTex, side: THREE.DoubleSide });
    const basketBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.28, 0.40, 10, 1, true),
      matRattan
    );
    basketBody.position.y = 0.20;
    setShadow(basketBody, true, true);
    basketGroup.add(basketBody);

    const basketBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.025, 10),
      mats.toon(0xa6743c)
    );
    basketBase.position.y = 0.015;
    setShadow(basketBase, true, true);
    basketGroup.add(basketBase);

    const basketRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.026, 4, 10),
      mats.toon(0xb68247)
    );
    basketRim.rotation.x = Math.PI * 0.5;
    basketRim.position.y = 0.40;
    setShadow(basketRim, true, true);
    basketGroup.add(basketRim);

    const handleGeo = new THREE.TorusGeometry(0.068, 0.016, 4, 6, Math.PI);
    const matHandleRattan = mats.toon(0xa8743c);
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(handleGeo, matHandleRattan);
      handle.position.set(0, 0.41, side * 0.355);
      handle.rotation.y = Math.PI * 0.5;
      basketGroup.add(handle);
    }

    const innerLinen = new THREE.Mesh(
      makeSoftCushionGeo(0.46, 0.16, 0.46, 2, 1, 2, { roundness: 0.32, dome: 0.05 }),
      matWarmWhite
    );
    innerLinen.position.set(0, 0.33, 0);
    setShadow(innerLinen, true, true);
    basketGroup.add(innerLinen);

    const drapedCloth = new THREE.Mesh(
      makeSoftCushionGeo(0.26, 0.18, 0.22, 2, 1, 2, { roundness: 0.3, dome: 0.02 }),
      mats.toon(0xfcfaf4)
    );
    drapedCloth.position.set(0.28, 0.34, 0.12);
    drapedCloth.rotation.set(0, 0.35, -0.58);
    setShadow(drapedCloth, true, true);
    mats.addInkEdges(drapedCloth, 46);
    basketGroup.add(drapedCloth);

    leftWallProps.add(basketGroup);
    group.add(leftWallProps);
  }

  // ============================================================================
  // 2. INTERACTIVE ZONE `tip` (teaHospitalityGroup — "打赏投喂")
  // ============================================================================
  {
    const matCeladon = mats.toon(0x93b189);
    const matCreamCeramic = mats.toon(0xf3ead6);
    const matMatchaLiquid = mats.toon(0x6b8c49);
    const matCastIron = mats.std(0x3a3c42, { roughness: 0.62, metalness: 0.38 });

    function makeTeacup(cupMat = matCreamCeramic) {
      const cup = new THREE.Group();
      const body = new THREE.Mesh(sharedCupBodyGeo, cupMat);
      body.position.y = 0.036;
      setShadow(body, true, true);
      mats.addInkEdges(body, 45);
      cup.add(body);

      const tea = new THREE.Mesh(sharedTeaSurfGeo, matMatchaLiquid);
      tea.position.y = 0.069;
      cup.add(tea);
      return cup;
    }

    const steamRingGeo = new THREE.TorusGeometry(0.036, 0.011, 4, 7);
    function addSteamEmitter(parentGroup, originVec3, phaseSeed = 0) {
      const puffs = [];
      const count = 3;
      for (let i = 0; i < count; i++) {
        const puffMat = new THREE.MeshBasicMaterial({
          color: 0xfffaf0,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        });
        const isRing = i % 2 === 0;
        const mesh = new THREE.Mesh(isRing ? steamRingGeo : sharedLowSphereGeo, puffMat);
        if (isRing) mesh.rotation.x = Math.PI * 0.5;
        mesh.position.copy(originVec3);
        parentGroup.add(mesh);
        puffs.push({ mesh, mat: puffMat, idx: i, isRing });
      }

      animators.push((elapsedSec) => {
        for (const p of puffs) {
          const cycle = ((elapsedSec * 0.42 + p.idx / count + phaseSeed) % 1 + 1) % 1;
          const rise = cycle * 0.52;
          const swayX = Math.sin(elapsedSec * 2.1 + p.idx * 1.4 + phaseSeed) * 0.035 * cycle;
          const swayZ = Math.cos(elapsedSec * 1.7 + p.idx * 1.9 + phaseSeed) * 0.032 * cycle;
          p.mesh.position.set(
            originVec3.x + swayX,
            originVec3.y + rise,
            originVec3.z + swayZ
          );
          const s = p.isRing ? 0.55 + cycle * 1.25 : 0.018 + cycle * 0.032;
          p.mesh.scale.set(s, p.isRing ? s : s * 0.8, s);
          const fadeIn = Math.min(1, cycle * 4.2);
          const fadeOut = Math.max(0, 1 - Math.pow(cycle, 1.35));
          p.mat.opacity = 0.46 * fadeIn * fadeOut;
        }
      });
    }

    // --- 2A. Tatami Chabudai Low Tea Table at (-2.15, 0.62, 0.15) ---
    const chabudaiGroup = new THREE.Group();
    chabudaiGroup.position.set(-2.15, 0.62, 0.15);

    const tableW = 1.10;
    const tableD = 0.92;
    const tableH = 0.36;
    const topThick = 0.052;

    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(tableW, topThick, tableD), matDarkWalnut);
    tableTop.position.y = tableH - topThick * 0.5;
    setShadow(tableTop, true, true);
    mats.addInkEdges(tableTop);
    chabudaiGroup.add(tableTop);

    const apronFrame = new THREE.Mesh(
      new THREE.BoxGeometry(tableW - 0.14, 0.055, tableD - 0.14),
      matDarkWalnut
    );
    apronFrame.position.y = tableH - topThick - 0.026;
    setShadow(apronFrame, true, true);
    chabudaiGroup.add(apronFrame);

    const legH = tableH - topThick;
    const chabuLegGeo = new THREE.BoxGeometry(0.068, legH, 0.068);
    for (const lx of [-tableW * 0.5 + 0.09, tableW * 0.5 - 0.09]) {
      for (const lz of [-tableD * 0.5 + 0.09, tableD * 0.5 - 0.09]) {
        const leg = new THREE.Mesh(chabuLegGeo, matDarkWalnut);
        leg.position.set(lx, legH * 0.5, lz);
        setShadow(leg, true, true);
        mats.addInkEdges(leg);
        chabudaiGroup.add(leg);
      }
    }

    // Tufted Zabuton floor cushion
    const zabuton = new THREE.Mesh(
      makeSoftCushionGeo(0.62, 0.095, 0.62, 4, 1, 4, {
        roundness: 0.28,
        dome: 0.032,
        tuft: 0.026,
      }),
      mats.toon(0xd6bc67)
    );
    zabuton.position.set(-0.68, 0.048, -0.22);
    zabuton.rotation.y = 0.24;
    setShadow(zabuton, true, true);
    mats.addInkEdges(zabuton, 46);
    chabudaiGroup.add(zabuton);

    const chabuTray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.23, 0.022, 10),
      matLightOak
    );
    chabuTray.position.set(0.06, tableH + 0.011, 0.03);
    setShadow(chabuTray, true, true);
    mats.addInkEdges(chabuTray, 40);
    chabudaiGroup.add(chabuTray);

    // Celadon Matcha Teapot
    const matchaPot = new THREE.Group();
    matchaPot.position.set(0.14, tableH + 0.022, 0.06);

    const potBody = new THREE.Mesh(sharedMedSphereGeo, matCeladon);
    potBody.scale.set(0.113, 0.088, 0.113);
    potBody.position.y = 0.082;
    setShadow(potBody, true, true);
    matchaPot.add(potBody);

    const potLid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.018, 8), matCeladon);
    potLid.position.y = 0.165;
    matchaPot.add(potLid);

    const potKnob = new THREE.Mesh(sharedLowSphereGeo, matDarkWalnut);
    potKnob.scale.set(0.018, 0.018, 0.018);
    potKnob.position.y = 0.182;
    matchaPot.add(potKnob);

    const potHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.011, 4, 7, Math.PI * 1.05),
      matDarkWalnut
    );
    potHandle.position.y = 0.145;
    matchaPot.add(potHandle);

    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.085, 6), matCeladon);
    spout.position.set(0.105, 0.108, 0);
    spout.rotation.z = -0.72;
    matchaPot.add(spout);

    chabudaiGroup.add(matchaPot);

    const cupA1 = makeTeacup(matCreamCeramic);
    cupA1.position.set(-0.04, tableH + 0.022, -0.04);
    chabudaiGroup.add(cupA1);

    const cupA2 = makeTeacup(matCreamCeramic);
    cupA2.position.set(-0.22, tableH + 0.01, 0.12);
    chabudaiGroup.add(cupA2);

    addSteamEmitter(chabudaiGroup, new THREE.Vector3(0.20, tableH + 0.21, 0.06), 0.15);
    teaHospitalityGroup.add(chabudaiGroup);

    // --- 2B. Study Front Tea Sideboard Cabinet at (2.55, 0.36, 2.65) ---
    const sideboardGroup = new THREE.Group();
    sideboardGroup.position.set(2.55, 0.36, 2.65);

    const sbW = 1.16;
    const sbH = 0.74;
    const sbD = 0.62;

    const sbCarcass = new THREE.Mesh(new THREE.BoxGeometry(sbW, sbH - 0.08, sbD), matWarmCedar);
    sbCarcass.position.y = 0.05 + (sbH - 0.08) * 0.5;
    setShadow(sbCarcass, true, true);
    mats.addInkEdges(sbCarcass);
    sideboardGroup.add(sbCarcass);

    const sbPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(sbW - 0.06, 0.048, sbD - 0.06),
      matDarkWalnut
    );
    sbPlinth.position.y = 0.026;
    setShadow(sbPlinth, true, true);
    sideboardGroup.add(sbPlinth);

    const sbTop = new THREE.Mesh(
      new THREE.BoxGeometry(sbW + 0.05, 0.042, sbD + 0.05),
      matLightOak
    );
    sbTop.position.y = sbH - 0.021;
    setShadow(sbTop, true, true);
    mats.addInkEdges(sbTop);
    sideboardGroup.add(sbTop);

    const sbDoorGeo = new THREE.BoxGeometry(sbW * 0.45, sbH - 0.17, 0.022);
    for (const faceZ of [1, -1]) {
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(sbDoorGeo, matLightOak);
        door.position.set(side * (sbW * 0.24), sbH * 0.5, faceZ * (sbD * 0.5 + 0.008));
        setShadow(door, true, true);
        mats.addInkEdges(door);
        sideboardGroup.add(door);

        const knob = new THREE.Mesh(sharedUnitBoxGeo, matDarkWalnut);
        knob.scale.set(0.028, 0.028, 0.028);
        knob.position.set(side * 0.055, sbH * 0.52, faceZ * (sbD * 0.5 + 0.024));
        sideboardGroup.add(knob);
      }
    }

    const trivet = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.018, 10), matDarkWalnut);
    trivet.position.set(-0.26, sbH + 0.009, -0.02);
    setShadow(trivet, true, true);
    sideboardGroup.add(trivet);

    // Dark Cast-Iron Tetsubin Kettle
    const kettleGroup = new THREE.Group();
    kettleGroup.position.set(-0.26, sbH + 0.018, -0.02);

    const kBody = new THREE.Mesh(sharedMedSphereGeo, matCastIron);
    kBody.scale.set(0.14, 0.102, 0.14);
    kBody.position.y = 0.095;
    setShadow(kBody, true, true);
    kettleGroup.add(kBody);

    const kLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.074, 0.02, 8),
      mats.std(0x52463a, { roughness: 0.5, metalness: 0.45 })
    );
    kLid.position.y = 0.18;
    kettleGroup.add(kLid);

    const kKnob = new THREE.Mesh(
      sharedLowSphereGeo,
      mats.std(0xb68d4c, { roughness: 0.4, metalness: 0.55 })
    );
    kKnob.scale.set(0.018, 0.018, 0.018);
    kKnob.position.y = 0.198;
    kettleGroup.add(kKnob);

    const kHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.011, 4, 8, Math.PI * 1.12),
      matCastIron
    );
    kHandle.position.y = 0.175;
    kHandle.rotation.z = -0.18;
    setShadow(kHandle, true, false);
    kettleGroup.add(kHandle);

    const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.10, 6), matCastIron);
    kSpout.position.set(0.125, 0.125, 0.02);
    kSpout.rotation.z = -0.68;
    kettleGroup.add(kSpout);

    sideboardGroup.add(kettleGroup);

    const sbTray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.30), matDarkWalnut);
    sbTray.position.set(0.24, sbH + 0.013, 0.02);
    setShadow(sbTray, true, true);
    mats.addInkEdges(sbTray);
    sideboardGroup.add(sbTray);

    const cupB1 = makeTeacup(matCeladon);
    cupB1.position.set(0.15, sbH + 0.026, 0.04);
    sideboardGroup.add(cupB1);

    const cupB2 = makeTeacup(matCeladon);
    cupB2.position.set(0.28, sbH + 0.026, -0.02);
    sideboardGroup.add(cupB2);

    const caddy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.105, 10),
      mats.toon(0xc47b54)
    );
    caddy.position.set(0.36, sbH + 0.078, 0.06);
    setShadow(caddy, true, true);
    mats.addInkEdges(caddy, 45);
    sideboardGroup.add(caddy);

    addSteamEmitter(sideboardGroup, new THREE.Vector3(-0.18, sbH + 0.23, 0.0), 0.62);
    teaHospitalityGroup.add(sideboardGroup);
    group.add(teaHospitalityGroup);
  }

  // ============================================================================
  // 3. INTERACTIVE ZONE `materials` (bookshelfGroup — "整理的资料")
  // ============================================================================
  {
    // Positioned at xBack = 0.292 -> clean 10mm gap in front of Wall C baseboard (x = 0.282)!
    const xBack = 0.292;
    const shelfDepth = 0.64;
    const xCenter = xBack + shelfDepth * 0.5;
    const zStart = -3.85;
    const zEnd = 1.15;
    const totalZ = zEnd - zStart;
    const zMid = (zStart + zEnd) * 0.5;
    const yBase = 0.364;
    const yTop = 3.82;
    const totalH = yTop - yBase;
    const boardT = 0.048;

    const backBayZ0 = zStart + boardT;
    const backBayZ1 = zMid - boardT * 0.5;
    const frontBayZ0 = zMid + boardT * 0.5;
    const frontBayZ1 = zEnd - boardT;
    const baySpan = backBayZ1 - backBayZ0;
    const bayCentersZ = [
      (backBayZ0 + backBayZ1) * 0.5,
      (frontBayZ0 + frontBayZ1) * 0.5,
    ];

    const crownH = 0.055;
    const uprightH = totalH - crownH - 0.002;
    const backBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, uprightH - 0.004, totalZ - boardT * 2 - 0.004),
      matWarmCedar
    );
    backBoard.position.set(xBack + 0.018, yBase + 0.002 + uprightH * 0.5, zMid);
    setShadow(backBoard, true, true);
    bookshelfGroup.add(backBoard);

    const uprightGeo = new THREE.BoxGeometry(shelfDepth, uprightH, boardT);
    for (const uz of [zStart + boardT * 0.5, zMid, zEnd - boardT * 0.5]) {
      const upright = new THREE.Mesh(uprightGeo, matLightOak);
      upright.position.set(xCenter, yBase + 0.002 + uprightH * 0.5, uz);
      setShadow(upright, true, true);
      mats.addInkEdges(upright);
      bookshelfGroup.add(upright);
    }

    // Recessed toe-kick plinths split strictly BETWEEN the 3 uprights, below bottom shelf (y = 0.446),
    // and set back 0.025 from front edge & 0.034 from back wall -> ZERO coplanar Z-fighting!
    const plinthH = 0.082; // y ∈ [0.362, 0.444], cleanly above floor (0.360) and below shelf (0.446)
    const plinthGeo = new THREE.BoxGeometry(shelfDepth - 0.06, plinthH, baySpan - 0.004);
    for (const bayCenterZ of bayCentersZ) {
      const plinth = new THREE.Mesh(plinthGeo, matDarkWalnut);
      plinth.position.set(xCenter + 0.005, yBase + 0.002 + plinthH * 0.5, bayCenterZ);
      setShadow(plinth, true, true);
      mats.addInkEdges(plinth);
      bookshelfGroup.add(plinth);
    }

    const topCrown = new THREE.Mesh(
      new THREE.BoxGeometry(shelfDepth + 0.05, crownH, totalZ + 0.04),
      matWarmCedar
    );
    topCrown.position.set(xCenter + 0.025, yTop - crownH * 0.5, zMid);
    setShadow(topCrown, true, true);
    mats.addInkEdges(topCrown);
    bookshelfGroup.add(topCrown);

    // Split every shelf tier into two separate bay boards recessed behind front edge & clear of backBoard
    const bayShelfBoardGeo = new THREE.BoxGeometry(shelfDepth - 0.055, boardT, baySpan - 0.004);
    for (const sy of [0.47, 1.10, 1.64, 2.18, 2.72, 3.26]) {
      for (const bayCenterZ of bayCentersZ) {
        const shelfBoard = new THREE.Mesh(bayShelfBoardGeo, matLightOak);
        shelfBoard.position.set(xCenter + 0.008, sy, bayCenterZ);
        setShadow(shelfBoard, true, true);
        mats.addInkEdges(shelfBoard);
        bookshelfGroup.add(shelfBoard);
      }
    }

    // Bottom cabinet doors (back bay) + white magazine file boxes (front bay)
    const cabH = 1.10 - 0.47 - boardT;
    const cabCenterY = (0.47 + 1.10) * 0.5;
    const cabDoorW = baySpan * 0.488;
    const cabGap = (baySpan - cabDoorW * 2) / 3;
    const cabDoorGeo = new THREE.BoxGeometry(0.032, cabH - 0.016, cabDoorW);

    for (let d = 0; d < 2; d++) {
      const dz = backBayZ0 + cabGap + cabDoorW * 0.5 + d * (cabDoorW + cabGap);
      const door = new THREE.Mesh(cabDoorGeo, matWarmCedar);
      door.position.set(xBack + shelfDepth - 0.01, cabCenterY, dz);
      setShadow(door, true, true);
      mats.addInkEdges(door);
      bookshelfGroup.add(door);

      const handle = new THREE.Mesh(sharedUnitBoxGeo, matDarkWalnut);
      handle.scale.set(0.025, 0.09, 0.022);
      handle.position.set(
        xBack + shelfDepth + 0.018,
        cabCenterY + 0.05,
        d === 0 ? dz + cabDoorW * 0.36 : dz - cabDoorW * 0.36
      );
      bookshelfGroup.add(handle);
    }

    const matMagWhite = mats.toon(0xf4f1ea);
    const matMagLabelA = mats.toon(0x526473);
    const matMagLabelB = mats.toon(0x7d9674);
    const matKraft = mats.toon(0xc89d6c);
    const matKraftDark = mats.toon(0xad8152);
    const matCutout = mats.toon(0x46321f);

    const magBoxGeo = new THREE.BoxGeometry(0.42, 0.48, 0.175);
    const fingerHoleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8);
    for (let m = 0; m < 6; m++) {
      const mz = frontBayZ0 + 0.16 + m * 0.205;
      const magBox = new THREE.Mesh(magBoxGeo, matMagWhite);
      magBox.position.set(xBack + 0.37, 0.495 + 0.24, mz);
      setShadow(magBox, true, true);
      mats.addInkEdges(magBox);
      bookshelfGroup.add(magBox);

      const label = new THREE.Mesh(sharedUnitBoxGeo, m % 2 === 0 ? matMagLabelA : matMagLabelB);
      label.scale.set(0.01, 0.14, 0.10);
      label.position.set(xBack + 0.586, 0.495 + 0.34, mz);
      bookshelfGroup.add(label);

      const fingerHole = new THREE.Mesh(fingerHoleGeo, matCutout);
      fingerHole.rotation.z = Math.PI * 0.5;
      fingerHole.position.set(xBack + 0.586, 0.495 + 0.14, mz);
      bookshelfGroup.add(fingerHole);
    }

    const lowerKraft = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.72), matKraft);
    lowerKraft.position.set(xBack + 0.37, 0.495 + 0.19, 0.64);
    setShadow(lowerKraft, true, true);
    mats.addInkEdges(lowerKraft);
    bookshelfGroup.add(lowerKraft);

    const lowerKraftCut = new THREE.Mesh(sharedUnitBoxGeo, matCutout);
    lowerKraftCut.scale.set(0.015, 0.045, 0.14);
    lowerKraftCut.position.set(xBack + 0.598, 0.495 + 0.25, 0.64);
    bookshelfGroup.add(lowerKraftCut);

    // 80+ varied lived-in Ghibli books (12 tris per book via shared/unit boxes!)
    const spinePalette = [
      0x7d9a76, 0x96b084, 0xc46b51, 0xb25840, 0xd4a452, 0xc68f3c,
      0x688396, 0x536c80, 0xefe5d0, 0xe2d4ba, 0xb67b76, 0x7d5a3f,
    ];
    const bookMaterials = spinePalette.map((hex) => mats.toon(hex));

    const shelfKraftGeo = new THREE.BoxGeometry(0.42, 0.34, 0.48);
    for (let kb = 0; kb < 2; kb++) {
      const sBox = new THREE.Mesh(shelfKraftGeo, kb === 0 ? matKraft : matKraftDark);
      sBox.position.set(xBack + 0.37, 1.10 + boardT * 0.5 + 0.171, -3.45 + kb * 0.54);
      setShadow(sBox, true, true);
      mats.addInkEdges(sBox);
      bookshelfGroup.add(sBox);
    }

    const upperShelfBases = [1.10, 1.64, 2.18, 2.72, 3.26];
    const bays = [
      [backBayZ0 + 0.05, backBayZ1 - 0.05],
      [frontBayZ0 + 0.05, frontBayZ1 - 0.05],
    ];

    // Pool of 6 canonical book BoxGeometries (all heights bh <= 0.43 for 0.492 clear shelf height)
    const bookGeoDims = [
      [0.38, 0.41, 0.135],
      [0.41, 0.43, 0.160],
      [0.36, 0.36, 0.118],
      [0.42, 0.40, 0.175],
      [0.39, 0.38, 0.142],
      [0.40, 0.42, 0.150],
    ];
    const bookGeoPool = bookGeoDims.map(([bd, bh, bt]) => new THREE.BoxGeometry(bd, bh, bt));
    const flatBookGeo = new THREE.BoxGeometry(0.40, 0.072, 0.42);
    const leanTheta = 0.20;
    const cosLean = Math.cos(leanTheta);
    const sinLean = Math.sin(leanTheta);

    for (let t = 0; t < upperShelfBases.length; t++) {
      const shelfSurfaceY = upperShelfBases[t] + boardT * 0.5;
      for (let b = 0; b < bays.length; b++) {
        const [bz0, bz1] = bays[b];
        let cursorZ = t === 0 && b === 0 ? bz0 + 1.16 : bz0 + 0.04;

        while (cursorZ < bz1 - 0.14) {
          // Leave dedicated slot for glowing heroBook at z ≈ -0.46 on shelf t = 2, bay b = 1!
          if (t === 2 && b === 1 && cursorZ > -0.66 && cursorZ < -0.34) {
            cursorZ = -0.33;
            continue;
          }
          const modeRoll = rand();

          if (modeRoll < 0.15 && cursorZ + 0.45 <= bz1) {
            let stackY = shelfSurfaceY + 0.001;
            for (let s = 0; s < 3; s++) {
              const bMat = bookMaterials[Math.floor(rand() * bookMaterials.length)];
              const flatBook = new THREE.Mesh(flatBookGeo, bMat);
              const shrink = 1 - s * 0.06;
              flatBook.scale.set(shrink, 1, shrink);
              flatBook.position.set(xBack + 0.38, stackY + 0.036, cursorZ + 0.22);
              flatBook.rotation.y = randRange(-0.04, 0.04);
              setShadow(flatBook, true, true);
              mats.addInkEdges(flatBook, 35);
              bookshelfGroup.add(flatBook);
              stackY += 0.073;
            }
            cursorZ += 0.46 + randRange(0.05, 0.12);
            continue;
          }

          if (modeRoll > 0.78) {
            const gIdx = Math.floor(rand() * bookGeoPool.length);
            const [bd, bh, bt] = bookGeoDims[gIdx];
            const spanZ = bt * cosLean + bh * sinLean;
            const spanY = bh * cosLean + bt * sinLean;
            if (cursorZ + spanZ + 0.03 <= bz1) {
              const leanBook = new THREE.Mesh(
                bookGeoPool[gIdx],
                bookMaterials[Math.floor(rand() * bookMaterials.length)]
              );
              leanBook.position.set(
                xBack + 0.19 + bd * 0.5,
                shelfSurfaceY + spanY * 0.5 + 0.002,
                cursorZ + spanZ * 0.5 + 0.012
              );
              leanBook.rotation.x = leanTheta;
              setShadow(leanBook, true, true);
              mats.addInkEdges(leanBook, 35);
              bookshelfGroup.add(leanBook);
              cursorZ += spanZ + 0.024;
              continue;
            }
          }

          const gIdx = Math.floor(rand() * bookGeoPool.length);
          const [bd, bh, bt] = bookGeoDims[gIdx];
          if (cursorZ + bt + 0.006 > bz1) break;
          const bMat = bookMaterials[Math.floor(rand() * bookMaterials.length)];

          const bookMesh = new THREE.Mesh(bookGeoPool[gIdx], [
            bMat, bMat, matPages, bMat, bMat, bMat,
          ]);
          bookMesh.position.set(
            xBack + 0.19 + bd * 0.5 + randRange(-0.015, 0.015),
            shelfSurfaceY + bh * 0.5 + 0.001,
            cursorZ + bt * 0.5 + 0.003
          );
          setShadow(bookMesh, true, true);
          mats.addInkEdges(bookMesh, 35);
          bookshelfGroup.add(bookMesh);

          cursorZ += bt + 0.006;
        }
      }
    }

    // Two Kraft Cardboard Archive Boxes with Cutout Handles on Very Top (y = 3.821..4.161)
    function makeArchiveBox(wX, hY, dZ) {
      const box = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(wX, hY - 0.05, dZ), matKraft);
      body.position.y = (hY - 0.05) * 0.5;
      setShadow(body, true, true);
      mats.addInkEdges(body);
      box.add(body);

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(wX + 0.028, 0.065, dZ + 0.028),
        matKraftDark
      );
      lid.position.y = hY - 0.032;
      setShadow(lid, true, true);
      mats.addInkEdges(lid);
      box.add(lid);

      const handleFront = new THREE.Mesh(sharedUnitBoxGeo, matCutout);
      handleFront.scale.set(0.012, 0.045, 0.14);
      handleFront.position.set(wX * 0.5 + 0.006, hY * 0.54, 0);
      box.add(handleFront);

      for (const sz of [-1, 1]) {
        const handleSide = new THREE.Mesh(sharedUnitBoxGeo, matCutout);
        handleSide.scale.set(0.13, 0.045, 0.012);
        handleSide.position.set(0, hY * 0.54, sz * (dZ * 0.5 + 0.006));
        box.add(handleSide);
      }
      return box;
    }

    const archiveBox1 = makeArchiveBox(0.50, 0.34, 0.74);
    archiveBox1.position.set(xCenter + 0.04, 3.821, -3.05);
    archiveBox1.rotation.y = 0.04;
    bookshelfGroup.add(archiveBox1);

    const archiveBox2 = makeArchiveBox(0.48, 0.34, 0.72);
    archiveBox2.position.set(xCenter + 0.04, 3.821, -2.18);
    archiveBox2.rotation.y = -0.04;
    bookshelfGroup.add(archiveBox2);

    const topBinderGeo = new THREE.BoxGeometry(0.42, 0.32, 0.11);
    for (let k = 0; k < 4; k++) {
      const topBinder = new THREE.Mesh(
        topBinderGeo,
        bookMaterials[(k * 3) % bookMaterials.length]
      );
      const hScale = 1 - k * 0.06;
      topBinder.scale.set(1, hScale, 1);
      topBinder.position.set(xCenter, 3.821 + (0.32 * hScale) * 0.5, 0.35 + k * 0.13);
      setShadow(topBinder, true, true);
      mats.addInkEdges(topBinder);
      bookshelfGroup.add(topBinder);
    }

    // Small Printed Monthly Calendar pinned to Front Upright (0.008 proud of zEnd = 1.15)
    const calendarTex = mats.makeCanvasTex(160, 210, (ctx, w, h) => {
      ctx.fillStyle = '#FCF9F0';
      ctx.fillRect(0, 0, w, h);

      const g = ctx.createLinearGradient(0, 12, 0, 86);
      g.addColorStop(0, '#9AD0E8');
      g.addColorStop(0.62, '#CBE9F2');
      g.addColorStop(0.63, '#82B563');
      g.addColorStop(1, '#5D9146');
      ctx.fillStyle = g;
      ctx.fillRect(12, 14, w - 24, 72);

      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(54, 38, 12, 0, Math.PI * 2);
      ctx.arc(70, 41, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5B4636';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('11  NOVEMBER', 28, 106);

      ctx.strokeStyle = 'rgba(110,92,74,0.28)';
      ctx.lineWidth = 1;
      const gx = 14;
      const gy = 116;
      const cw = (w - 28) / 7;
      const ch = 15;
      for (let r = 0; r <= 5; r++) {
        ctx.beginPath();
        ctx.moveTo(gx, gy + r * ch);
        ctx.lineTo(w - 14, gy + r * ch);
        ctx.stroke();
      }
      for (let c = 0; c <= 7; c++) {
        ctx.beginPath();
        ctx.moveTo(gx + c * cw, gy);
        ctx.lineTo(gx + c * cw, gy + 5 * ch);
        ctx.stroke();
      }
      ctx.strokeStyle = '#D15648';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx + 3.5 * cw, gy + 2.5 * ch, 6, 0, Math.PI * 2);
      ctx.stroke();
    });

    const calendarMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.48),
      new THREE.MeshBasicMaterial({
        map: calendarTex,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    calendarMesh.position.set(xCenter, 2.52, 1.162);
    bookshelfGroup.add(calendarMesh);

    const pushPin = new THREE.Mesh(sharedLowSphereGeo, mats.toon(0xd64f42));
    pushPin.scale.set(0.016, 0.016, 0.016);
    pushPin.position.set(xCenter, 2.73, 1.168);
    bookshelfGroup.add(pushPin);

    // Cylindrical Holder with Rolled Blueprints / Scrolls at (0.56, 0.364, 1.40)
    const scrollStand = new THREE.Group();
    scrollStand.position.set(0.56, 0.364, 1.40);

    const holderPot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.135, 0.44, 8),
      matLightOak
    );
    holderPot.position.y = 0.22;
    setShadow(holderPot, true, true);
    mats.addInkEdges(holderPot, 40);
    scrollStand.add(holderPot);

    const holderRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.163, 0.163, 0.024, 8, 1, true),
      matDarkWalnut
    );
    holderRim.position.y = 0.435;
    scrollStand.add(holderRim);

    const rollTubeGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    const rollCapGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
    const matScrollTie = mats.toon(0xc85846);
    const rollSpecs = [
      { x: -0.05, z: -0.04, h: 0.92, r: 0.042, rx: -0.06, rz: 0.08, col: 0xf7f2e4 },
      { x: 0.05, z: -0.03, h: 0.82, r: 0.038, rx: -0.04, rz: -0.09, col: 0xe6eff4 },
      { x: -0.02, z: 0.05, h: 0.74, r: 0.036, rx: 0.09, rz: 0.05, col: 0xfaf5ea },
      { x: 0.06, z: 0.05, h: 0.66, r: 0.034, rx: 0.07, rz: -0.07, col: 0xefe3cb },
    ];
    for (const rs of rollSpecs) {
      const roll = new THREE.Group();
      roll.position.set(rs.x, 0.08, rs.z);
      roll.rotation.set(rs.rx, 0, rs.rz);

      const tube = new THREE.Mesh(rollCapGeo, mats.toon(rs.col));
      tube.scale.set(rs.r, rs.h, rs.r);
      tube.position.y = rs.h * 0.5;
      setShadow(tube, true, true);
      roll.add(tube);

      const hollow = new THREE.Mesh(rollCapGeo, matCutout);
      hollow.scale.set(rs.r * 0.58, 0.01, rs.r * 0.58);
      hollow.position.y = rs.h + 0.002;
      roll.add(hollow);

      const ribbon = new THREE.Mesh(rollTubeGeo, matScrollTie);
      ribbon.scale.set(rs.r + 0.004, 0.016, rs.r + 0.004);
      ribbon.position.y = rs.h * 0.58;
      roll.add(ribbon);

      scrollStand.add(roll);
    }

    bookshelfGroup.add(scrollStand);
    group.add(bookshelfGroup);
  }

  // ============================================================================
  // 4. INTERACTIVE ZONE `software` (deskStationGroup — "我做的软件")
  // ============================================================================
  {
    const yFloor = 0.36;
    const deskTopY = 1.12;
    const topT = 0.058;
    const deskH = deskTopY - yFloor;
    const deskX0 = 2.72;
    const deskX1 = 4.24;
    const deskW = deskX1 - deskX0;
    const deskCX = (deskX0 + deskX1) * 0.5;
    const deskZ0 = -2.62;
    const deskZ1 = 1.22;
    const deskL = deskZ1 - deskZ0;
    const deskCZ = (deskZ0 + deskZ1) * 0.5;

    const desktop = new THREE.Mesh(new THREE.BoxGeometry(deskW, topT, deskL), matLightOak);
    desktop.position.set(deskCX, deskTopY - topT * 0.5, deskCZ);
    setShadow(desktop, true, true);
    mats.addInkEdges(desktop);
    deskStationGroup.add(desktop);

    const legPanelH = deskH - topT;
    const leftPanel = new THREE.Mesh(
      new THREE.BoxGeometry(deskW - 0.08, legPanelH, 0.055),
      matWarmCedar
    );
    leftPanel.position.set(deskCX, yFloor + legPanelH * 0.5, deskZ0 + 0.06);
    setShadow(leftPanel, true, true);
    mats.addInkEdges(leftPanel);
    deskStationGroup.add(leftPanel);

    const kneeSpanZ = 0.21 - (deskZ0 + 0.09);
    const backModesty = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, legPanelH * 0.78, kneeSpanZ),
      matWarmCedar
    );
    backModesty.position.set(
      deskX1 - 0.07,
      deskTopY - topT - (legPanelH * 0.78) * 0.5,
      deskZ0 + 0.09 + kneeSpanZ * 0.5
    );
    setShadow(backModesty, true, true);
    mats.addInkEdges(backModesty);
    deskStationGroup.add(backModesty);

    const pedZ0 = 0.22;
    const pedZ1 = 1.18;
    const pedL = pedZ1 - pedZ0;
    const pedCZ = (pedZ0 + pedZ1) * 0.5;
    const pedW = deskW - 0.08;

    const pedestalBody = new THREE.Mesh(
      new THREE.BoxGeometry(pedW, legPanelH, pedL),
      matWarmCedar
    );
    pedestalBody.position.set(deskCX, yFloor + legPanelH * 0.5, pedCZ);
    setShadow(pedestalBody, true, true);
    mats.addInkEdges(pedestalBody);
    deskStationGroup.add(pedestalBody);

    const drawerH = (legPanelH - 0.10) / 3;
    const dFrontGeo = new THREE.BoxGeometry(0.024, drawerH - 0.018, pedL - 0.08);
    for (let d = 0; d < 3; d++) {
      const dy = yFloor + 0.06 + drawerH * (d + 0.5);
      const dFront = new THREE.Mesh(dFrontGeo, matLightOak);
      dFront.position.set(deskX0 + 0.032, dy, pedCZ);
      setShadow(dFront, true, true);
      mats.addInkEdges(dFront);
      deskStationGroup.add(dFront);

      const dPull = new THREE.Mesh(sharedUnitBoxGeo, matDarkWalnut);
      dPull.scale.set(0.022, 0.022, 0.14);
      dPull.position.set(deskX0 + 0.012, dy + 0.015, pedCZ);
      deskStationGroup.add(dPull);
    }

    const sideTrimPanel = new THREE.Mesh(
      new THREE.BoxGeometry(pedW - 0.16, legPanelH - 0.16, 0.02),
      matLightOak
    );
    sideTrimPanel.position.set(deskCX, yFloor + legPanelH * 0.5, pedZ1 + 0.008);
    mats.addInkEdges(sideTrimPanel);
    deskStationGroup.add(sideTrimPanel);

    // Under-desk Grey Mini PC Tower
    const pcGroup = new THREE.Group();
    pcGroup.position.set(3.08, yFloor, -2.18);

    const pcBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.46, 0.22),
      mats.toon(0xc2c3bc)
    );
    pcBody.position.y = 0.23;
    setShadow(pcBody, true, true);
    mats.addInkEdges(pcBody);
    pcGroup.add(pcBody);

    const pcBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.42, 0.19),
      mats.toon(0x9a9c95)
    );
    pcBezel.position.set(-0.232, 0.23, 0);
    mats.addInkEdges(pcBezel);
    pcGroup.add(pcBezel);

    const pcVent = new THREE.Mesh(sharedUnitBoxGeo, mats.toon(0x4e524f));
    pcVent.scale.set(0.022, 0.16, 0.14);
    pcVent.position.set(-0.235, 0.14, 0);
    pcGroup.add(pcVent);

    const pcLed = new THREE.Mesh(
      sharedLowSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0x72f29b })
    );
    pcLed.scale.set(0.011, 0.011, 0.011);
    pcLed.position.set(-0.242, 0.37, 0.05);
    pcGroup.add(pcLed);

    deskStationGroup.add(pcGroup);

    // Cozy Sage-Green Cushioned Swivel Chair at (2.25, 0.36, -0.65)
    const chairGroup = new THREE.Group();
    chairGroup.position.set(2.25, yFloor, -0.65);
    chairGroup.rotation.y = Math.PI * 0.5 + 0.44;

    const matChairMetal = mats.std(0x4a4d4a, { roughness: 0.5, metalness: 0.35 });
    const matSageFabric = mats.toon(0x8ba882);
    const matSageTrim = mats.toon(0x6e8c66);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.34, 6, 1, true),
      matChairMetal
    );
    hub.position.y = 0.22;
    setShadow(hub, true, true);
    chairGroup.add(hub);

    const legBarGeo = new THREE.BoxGeometry(0.036, 0.028, 0.31);
    const casterGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.024, 6);
    const matCaster = mats.toon(0x2c2e2c);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const legBar = new THREE.Mesh(legBarGeo, matChairMetal);
      legBar.position.set(Math.sin(ang) * 0.15, 0.065, Math.cos(ang) * 0.15);
      legBar.rotation.set(0.10, ang, 0);
      setShadow(legBar, true, false);
      chairGroup.add(legBar);

      const caster = new THREE.Mesh(casterGeo, matCaster);
      caster.rotation.z = Math.PI * 0.5;
      caster.position.set(Math.sin(ang) * 0.29, 0.028, Math.cos(ang) * 0.29);
      chairGroup.add(caster);
    }

    const seat = new THREE.Mesh(
      makeSoftCushionGeo(0.54, 0.095, 0.52, 3, 1, 3, { roundness: 0.3, dome: 0.024 }),
      matSageFabric
    );
    seat.position.set(0, 0.42, 0.02);
    setShadow(seat, true, true);
    mats.addInkEdges(seat, 46);
    chairGroup.add(seat);

    const spineBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.04), matChairMetal);
    spineBar.position.set(0, 0.62, -0.25);
    spineBar.rotation.x = -0.14;
    setShadow(spineBar, true, false);
    chairGroup.add(spineBar);

    const backrest = new THREE.Mesh(
      makeSoftCushionGeo(0.48, 0.40, 0.085, 3, 2, 1, { roundness: 0.32, dome: 0.02 }),
      matSageFabric
    );
    backrest.position.set(0, 0.78, -0.24);
    backrest.rotation.x = -0.12;
    setShadow(backrest, true, true);
    mats.addInkEdges(backrest, 46);
    chairGroup.add(backrest);

    const armPostGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.22, 5);
    const armPadGeo = makeSoftCushionGeo(0.075, 0.032, 0.26, 1, 1, 2, { roundness: 0.28 });
    for (const side of [-1, 1]) {
      const armPost = new THREE.Mesh(armPostGeo, matChairMetal);
      armPost.position.set(side * 0.26, 0.52, -0.02);
      chairGroup.add(armPost);

      const armPad = new THREE.Mesh(armPadGeo, matSageTrim);
      armPad.position.set(side * 0.26, 0.63, 0.0);
      mats.addInkEdges(armPad, 45);
      chairGroup.add(armPad);
    }

    deskStationGroup.add(chairGroup);

    // Sleek Computer Monitor Angled Toward Chair with Glowing "DeepSeek Persona" UI
    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(3.58, deskTopY, -1.32);
    monitorGroup.rotation.y = -0.64;

    const matMonitorBody = mats.toon(0xe6e1d6);
    const matMonitorBezel = mats.toon(0xd8d2c5);

    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.22), matMonitorBezel);
    standBase.position.y = 0.009;
    setShadow(standBase, true, true);
    mats.addInkEdges(standBase);
    monitorGroup.add(standBase);

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.042), matMonitorBezel);
    standNeck.position.set(0, 0.12, -0.035);
    standNeck.rotation.x = -0.10;
    setShadow(standNeck, true, true);
    mats.addInkEdges(standNeck);
    monitorGroup.add(standNeck);

    const screenW = 0.78;
    const screenH = 0.50;
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(screenW, screenH, 0.042),
      matMonitorBody
    );
    chassis.position.set(0, 0.42, 0);
    chassis.rotation.x = -0.06;
    setShadow(chassis, true, true);
    mats.addInkEdges(chassis);
    monitorGroup.add(chassis);

    const screenTex = mats.makeCanvasTex(512, 320, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#F7DFB4');
      bg.addColorStop(1, '#E5BC84');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(70,45,20,0.16)';
      ctx.fillRect(34, 24, w - 60, h - 40);

      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(28, 18, w - 56, h - 40);

      ctx.fillStyle = '#3E5B73';
      ctx.fillRect(28, 18, w - 56, 38);

      ['#E86F5C', '#F2B84B', '#7BB878'].forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(48 + idx * 16, 37, 5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#FFF8EC';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('DeepSeek Persona', 108, 43);

      ctx.fillStyle = '#F4EFE4';
      ctx.fillRect(28, 56, 118, h - 78);

      ['#D98B5F', '#7FA47C', '#6C8EA8'].forEach((col, i) => {
        ctx.fillStyle = i === 0 ? '#E8DFCE' : '#EFE9DC';
        ctx.fillRect(36, 68 + i * 42, 102, 34);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(52, 85 + i * 42, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5D4E40';
        ctx.fillRect(68, 79 + i * 42, 58, 5);
        ctx.fillStyle = '#9C8D7E';
        ctx.fillRect(68, 89 + i * 42, 42, 4);
      });

      ctx.fillStyle = '#7AA287';
      ctx.fillRect(268, 74, 194, 38);
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(282, 86, 152, 5);
      ctx.fillRect(282, 97, 110, 5);

      ctx.fillStyle = '#F7EBD5';
      ctx.fillRect(162, 126, 258, 72);
      ctx.fillStyle = '#5B4938';
      ctx.fillRect(178, 142, 218, 6);
      ctx.fillRect(178, 156, 198, 6);
      ctx.fillRect(178, 170, 146, 6);

      ctx.strokeStyle = '#D4C7B2';
      ctx.lineWidth = 2;
      ctx.strokeRect(162, 216, 300, 34);
      ctx.fillStyle = '#F2B84B';
      ctx.fillRect(424, 222, 32, 22);
    });

    const screenQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(screenW - 0.06, screenH - 0.07),
      new THREE.MeshBasicMaterial({
        map: screenTex,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    screenQuad.position.set(0, 0.425, 0.025);
    screenQuad.rotation.x = -0.06;
    monitorGroup.add(screenQuad);

    // Repaint monitor screenTex in warm light-themed DeepSeek Persona UI (matching Opus Concept 03!)
    if (screenTex?.image?.getContext) {
      const sctx = screenTex.image.getContext('2d');
      const sw = screenTex.image.width;
      const sh = screenTex.image.height;
      sctx.fillStyle = '#FAF6EE';
      sctx.fillRect(0, 0, sw, sh);
      sctx.fillStyle = '#EFE8DA';
      sctx.fillRect(0, 0, sw * 0.26, sh);
      sctx.fillStyle = '#24303F';
      sctx.font = '600 15px sans-serif';
      sctx.fillText('DeepSeek Persona', sw * 0.30, 28);
      // Chat bubbles + warm avatar card
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(sw * 0.30, 44, sw * 0.42, 34);
      sctx.fillStyle = '#E6EFEA';
      sctx.fillRect(sw * 0.36, 90, sw * 0.48, 42);
      sctx.fillStyle = '#D99B66';
      sctx.beginPath();
      sctx.arc(sw * 0.84, 62, 18, 0, Math.PI * 2);
      sctx.fill();
      screenTex.needsUpdate = true;
    }

    deskStationGroup.add(monitorGroup);

    // Compact Mechanical Keyboard & Wireless Mouse
    const kbTex = mats.makeCanvasTex(256, 96, (ctx, w, h) => {
      ctx.fillStyle = '#E8DFCE';
      ctx.fillRect(0, 0, w, h);
      const cols = 15;
      const rows = 5;
      const kw = (w - 16) / cols;
      const kh = (h - 14) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 4 && c > 3 && c < 10) {
            if (c === 4) {
              ctx.fillStyle = '#FBF7EE';
              ctx.fillRect(8 + c * kw + 1, 7 + r * kh + 1, kw * 6 - 3, kh - 3);
            }
            continue;
          }
          ctx.fillStyle =
            r === 0 && c === 0
              ? '#D66D52'
              : r === 2 && c === 14
                ? '#7FA37B'
                : c === 0 || c >= 13
                  ? '#D2C6B2'
                  : '#FAF5EA';
          ctx.fillRect(8 + c * kw + 1, 7 + r * kh + 1, kw - 3, kh - 3);
        }
      }
    });

    const kbGroup = new THREE.Group();
    kbGroup.position.set(3.16, deskTopY, -0.96);
    kbGroup.rotation.y = -0.64;

    const kbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.024, 0.16),
      [
        matMonitorBezel,
        matMonitorBezel,
        new THREE.MeshBasicMaterial({ map: kbTex }),
        matMonitorBezel,
        matMonitorBezel,
        matMonitorBezel,
      ]
    );
    kbMesh.position.y = 0.012;
    kbMesh.rotation.x = 0.05;
    setShadow(kbMesh, true, true);
    mats.addInkEdges(kbMesh);
    kbGroup.add(kbMesh);

    const mouseMesh = new THREE.Mesh(
      makeSoftCushionGeo(0.075, 0.032, 0.115, 2, 1, 2, { roundness: 0.36, dome: 0.012 }),
      mats.toon(0xf4eee2)
    );
    mouseMesh.position.set(0.30, 0.016, 0.02);
    setShadow(mouseMesh, true, true);
    mats.addInkEdges(mouseMesh, 45);
    kbGroup.add(mouseMesh);

    deskStationGroup.add(kbGroup);

    // Curving Yellow Gooseneck Desk Lamp (#F2B84B) + Warm PointLight
    const lampGroup = new THREE.Group();
    lampGroup.position.set(3.92, deskTopY, 0.56);

    const matLampYellow = mats.toon(0xf2b84b);
    const matBrassStem = mats.std(0xd69e3a, { roughness: 0.42, metalness: 0.45 });

    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.13, 0.032, 10),
      matLampYellow
    );
    lampBase.position.y = 0.016;
    setShadow(lampBase, true, true);
    mats.addInkEdges(lampBase, 40);
    lampGroup.add(lampBase);

    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0.05, 0.34, 0.04),
      new THREE.Vector3(-0.04, 0.64, -0.06),
      new THREE.Vector3(-0.26, 0.58, -0.18),
    ]);
    const neckTube = new THREE.Mesh(
      new THREE.TubeGeometry(neckCurve, 8, 0.015, 4, false),
      matBrassStem
    );
    setShadow(neckTube, true, false);
    lampGroup.add(neckTube);

    const shadeHolder = new THREE.Group();
    shadeHolder.position.set(-0.26, 0.58, -0.18);
    shadeHolder.rotation.set(0.35, 0, 0.56);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.135, 0.19, 10, 1, true),
      mats.toon(0xf2b84b, { side: THREE.DoubleSide })
    );
    shade.position.y = -0.06;
    setShadow(shade, true, false);
    shadeHolder.add(shade);

    const bulb = new THREE.Mesh(
      sharedLowSphereGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff0be })
    );
    bulb.scale.set(0.048, 0.048, 0.048);
    bulb.position.y = -0.08;
    shadeHolder.add(bulb);

    const deskLampLight = new THREE.PointLight(0xffe2a8, 1.2, 4.5);
    deskLampLight.position.set(0, -0.14, 0);
    shadeHolder.add(deskLampLight);

    lampGroup.add(shadeHolder);
    deskStationGroup.add(lampGroup);

    animators.push((elapsedSec) => {
      deskLampLight.intensity = 1.18 + Math.sin(elapsedSec * 2.4) * 0.05;
    });

    // Open Notebook + Pen
    const notebookGroup = new THREE.Group();
    notebookGroup.position.set(3.18, deskTopY, 0.54);
    notebookGroup.rotation.y = 0.22;

    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.44), mats.toon(0x5b6e58));
    cover.position.y = 0.007;
    setShadow(cover, true, true);
    notebookGroup.add(cover);

    const pageTex = mats.makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#FCF7E8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(130,145,160,0.28)';
      ctx.lineWidth = 1;
      for (let y = 16; y < h - 12; y += 10) {
        ctx.beginPath();
        ctx.moveTo(12, y);
        ctx.lineTo(w - 12, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(92,70,52,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 28);
      ctx.lineTo(86, 28);
      ctx.moveTo(16, 48);
      ctx.lineTo(102, 48);
      ctx.stroke();
    });
    const matRuledPage = new THREE.MeshBasicMaterial({ map: pageTex });
    const pageHalfGeo = new THREE.BoxGeometry(0.31, 0.018, 0.205);

    for (const side of [-1, 1]) {
      const pageHalf = new THREE.Mesh(
        pageHalfGeo,
        [matPages, matPages, matRuledPage, matPages, matPages, matPages]
      );
      pageHalf.position.set(0, 0.020, side * 0.104);
      pageHalf.rotation.x = -side * 0.05;
      setShadow(pageHalf, true, true);
      mats.addInkEdges(pageHalf, 40);
      notebookGroup.add(pageHalf);
    }

    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.007, 0.19, 6),
      mats.toon(0x3f4c59)
    );
    pen.rotation.set(Math.PI * 0.5, 0, 0.28);
    pen.position.set(-0.22, 0.01, 0.06);
    notebookGroup.add(pen);

    deskStationGroup.add(notebookGroup);

    // Wooden Pencil Cup
    const pencilCupGroup = new THREE.Group();
    pencilCupGroup.position.set(3.84, deskTopY, -0.02);

    const cupCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.048, 0.12, 7),
      matLightOak
    );
    cupCyl.position.y = 0.06;
    setShadow(cupCyl, true, true);
    mats.addInkEdges(cupCyl, 40);
    pencilCupGroup.add(cupCyl);

    const pencilGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.17, 5, 1, true);
    [0xe07453, 0x6c9976, 0xe8b64c, 0x5c82a3].forEach((col, idx) => {
      const p = new THREE.Mesh(pencilGeo, mats.toon(col));
      const a = (idx / 4) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.02, 0.105, Math.sin(a) * 0.02);
      p.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16);
      pencilCupGroup.add(p);
    });

    deskStationGroup.add(pencilCupGroup);

    // Ceramic Coffee Mug on Coaster
    const mugGroup = new THREE.Group();
    mugGroup.position.set(3.38, deskTopY, -0.06);

    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.008, 8),
      mats.toon(0xb88655)
    );
    coaster.position.y = 0.004;
    mugGroup.add(coaster);

    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.042, 0.095, 8),
      matCreamCloth
    );
    mugBody.position.y = 0.052;
    setShadow(mugBody, true, true);
    mats.addInkEdges(mugBody, 42);
    mugGroup.add(mugBody);

    const coffeeTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.041, 0.006, 7),
      mats.toon(0x4a2c1a)
    );
    coffeeTop.position.y = 0.096;
    mugGroup.add(coffeeTop);

    const mugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.030, 0.008, 4, 6, Math.PI * 1.1),
      matCreamCloth
    );
    mugHandle.position.set(0.048, 0.052, 0);
    mugHandle.rotation.z = -Math.PI * 0.5;
    mugGroup.add(mugHandle);

    deskStationGroup.add(mugGroup);

    // Small Terracotta Potted Plant on Back-Left (+X, -Z) Corner of Desk
    const deskPlant = new THREE.Group();
    deskPlant.position.set(3.96, deskTopY, -2.26);

    const dpSaucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.09, 0.02, 8),
      matTerracottaDark
    );
    dpSaucer.position.y = 0.01;
    deskPlant.add(dpSaucer);

    const dpPot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.072, 0.15, 8),
      matTerracotta
    );
    dpPot.position.y = 0.085;
    setShadow(dpPot, true, true);
    mats.addInkEdges(dpPot, 42);
    deskPlant.add(dpPot);

    const dpRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.100, 0.028, 8, 1, true),
      matTerracotta
    );
    dpRim.position.y = 0.155;
    deskPlant.add(dpRim);

    const dpSoil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.012, 8),
      matSoil
    );
    dpSoil.position.y = 0.158;
    deskPlant.add(dpSoil);

    const matLeafBright = mats.toon(0x7cb056, { side: THREE.DoubleSide });
    const matLeafDeep = mats.toon(0x5b8f3e, { side: THREE.DoubleSide });
    const deskLeafGeo = makeCurvedLeafGeo(0.085, 0.17, 0.035);

    for (let l = 0; l < 6; l++) {
      const ang = (l / 6) * Math.PI * 2 + 0.3;
      const tier = l < 4 ? 0 : 1;
      const leafHolder = new THREE.Group();
      leafHolder.position.set(0, 0.165 + tier * 0.035, 0);
      leafHolder.rotation.y = ang;

      const leafMesh = new THREE.Mesh(deskLeafGeo, l % 2 === 0 ? matLeafBright : matLeafDeep);
      const sc = 1 - tier * 0.18;
      leafMesh.scale.set(sc, sc, sc);
      leafMesh.rotation.x = 0.85 - tier * 0.35;
      setShadow(leafMesh, true, true);
      leafHolder.add(leafMesh);

      deskPlant.add(leafHolder);
    }

    deskStationGroup.add(deskPlant);
    group.add(deskStationGroup);
  }

  // ============================================================================
  // 5. LUSH FLOOR POTTED BROADLEAF PLANT in `group` near (3.95, 0.36, 1.85)
  // ============================================================================
  {
    const floorPlant = new THREE.Group();
    floorPlant.name = 'FloorBroadleafPlant';
    floorPlant.position.set(3.95, 0.36, 1.85);

    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.21, 0.036, 9),
      matTerracottaDark
    );
    saucer.position.y = 0.018;
    setShadow(saucer, true, true);
    floorPlant.add(saucer);

    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.155, 0.36, 9),
      matTerracotta
    );
    pot.position.y = 0.195;
    setShadow(pot, true, true);
    mats.addInkEdges(pot, 40);
    floorPlant.add(pot);

    const potCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.238, 0.232, 0.055, 9, 1, true),
      matTerracotta
    );
    potCollar.position.y = 0.365;
    setShadow(potCollar, true, true);
    floorPlant.add(potCollar);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.02, 9),
      matSoil
    );
    soil.position.y = 0.375;
    floorPlant.add(soil);

    const mainStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.032, 0.56, 5, 1, true),
      mats.toon(0x6d583c)
    );
    mainStem.position.y = 0.62;
    setShadow(mainStem, true, false);
    floorPlant.add(mainStem);

    const foliageSwayGroup = new THREE.Group();
    foliageSwayGroup.position.y = 0.42;
    floorPlant.add(foliageSwayGroup);

    const leafMats = [
      mats.toon(0x6ea64c, { side: THREE.DoubleSide }),
      mats.toon(0x53893b, { side: THREE.DoubleSide }),
      mats.toon(0x88bd5e, { side: THREE.DoubleSide }),
    ];
    const broadLeafGeo = makeCurvedLeafGeo(0.22, 0.42, 0.09);
    const petioleGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.18, 4, 1, true);
    const matPetiole = mats.toon(0x5f8c42);

    const leafCount = 11;
    for (let i = 0; i < leafCount; i++) {
      const ang = i * 2.39996;
      const t = i / (leafCount - 1);
      const branch = new THREE.Group();
      branch.position.y = 0.04 + t * 0.44;
      branch.rotation.y = ang;

      const petiole = new THREE.Mesh(petioleGeo, matPetiole);
      petiole.position.set(0, 0.06, 0.07);
      petiole.rotation.x = 0.72 - t * 0.34;
      branch.add(petiole);

      const blade = new THREE.Mesh(broadLeafGeo, leafMats[i % leafMats.length]);
      const sc = 1.05 - t * 0.28;
      blade.scale.set(sc, sc, sc);
      blade.position.set(0, 0.11, 0.13);
      blade.rotation.x = 1.08 - t * 0.45;
      setShadow(blade, true, true);
      branch.add(blade);

      foliageSwayGroup.add(branch);
    }

    group.add(floorPlant);

    animators.push((elapsedSec) => {
      foliageSwayGroup.rotation.z = Math.sin(elapsedSec * 1.15) * 0.022;
      foliageSwayGroup.rotation.x = Math.cos(elapsedSec * 0.92) * 0.018;
    });
  }

  // Hero half-sliding glowing volume on front-bay middle shelf ("01 整理的资料 · 高性价比人生指南")
  const heroBookMat = mats.std(0xd99b43, {
    emissive: 0xffcf70,
    emissiveIntensity: 0.32,
    roughness: 0.52,
  });
  const heroBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.44, 0.165),
    [heroBookMat, heroBookMat, matPages, heroBookMat, heroBookMat, heroBookMat]
  );
  const heroBookBaseX = 0.69;
  heroBook.position.set(heroBookBaseX, 2.18 + 0.024 + 0.222, -0.46);
  setShadow(heroBook, true, true);
  mats.addInkEdges(heroBook, 35);
  bookshelfGroup.add(heroBook);

  const heroBookLight = new THREE.PointLight(0xffd98a, 0.0, 2.4);
  heroBookLight.position.set(0.95, 2.42, -0.46);
  bookshelfGroup.add(heroBookLight);

  let heroSlide = 0;
  let heroTargetSlide = 0;
  function setMaterialsBookOpen(active) {
    heroTargetSlide = active ? 1 : 0;
  }
  animators.push((elapsedSec, delta = 0.016) => {
    heroSlide += (heroTargetSlide - heroSlide) * Math.min(1, delta * 6.5);
    heroBook.position.x = heroBookBaseX + heroSlide * 0.22;
    heroBookMat.emissiveIntensity = 0.26 + heroSlide * 0.62 + Math.sin(elapsedSec * 2.4) * 0.06;
    heroBookLight.intensity = heroSlide * 1.15;
  });

  // Warm interior sunlight bounce so cream shikkui plaster walls glow with lived-in warmth
  const warmRoomBounce = new THREE.PointLight(0xfff0d2, 0.65, 12.0);
  warmRoomBounce.position.set(-1.2, 2.4, -0.6);
  group.add(warmRoomBounce);

  // ============================================================================
  // Tag every Mesh inside the 3 interactive groups with mesh.userData.zone
  // ============================================================================
  for (const [zoneName, zoneGroup] of [
    ['materials', bookshelfGroup],
    ['software', deskStationGroup],
    ['tip', teaHospitalityGroup],
  ]) {
    zoneGroup.userData.zone = zoneName;
    zoneGroup.traverse((child) => {
      if (child.isMesh && !child.userData.isInkEdge) {
        child.userData.zone = zoneName;
      }
    });
  }

  return {
    group,
    setMaterialsBookOpen,
    heroBook,
    interactiveZones: {
      materials: bookshelfGroup,
      software: deskStationGroup,
      tip: teaHospitalityGroup,
    },
    zoneCenters: {
      materials: new THREE.Vector3(0.88, 2.42, -0.46),
      software: new THREE.Vector3(3.38, 1.56, -0.88),
      tip: new THREE.Vector3(2.29, 1.25, 2.63),
    },
    animators,
  };
}
