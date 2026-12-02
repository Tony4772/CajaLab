import * as THREE from 'three';
import { BoxDimensions, BoxFaceId, PackagingTemplate } from '../types/packaging';

export interface FoldRigHandle {
  root: THREE.Group;
  applyState: (foldProgress: number, lidOpen: number) => void;
  dispose: () => void;
}

export interface BoxMaterialsBundle {
  faces: Record<BoxFaceId, THREE.MeshPhysicalMaterial>;
  solidFaces: Record<BoxFaceId, THREE.MeshPhysicalMaterial>;
  innerMat: THREE.MeshPhysicalMaterial;
  edgeMat: THREE.MeshStandardMaterial;
  acetateMat: THREE.MeshPhysicalMaterial;
}

function makePanelMesh(
  w: number,
  h: number,
  t: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  outerOrFront: THREE.Material,
  inner: THREE.Material,
  edge: THREE.Material,
  castShadow = true,
  outerOnNegZ = false
): THREE.Mesh {
  const geom = new THREE.BoxGeometry(Math.max(0.002, w), Math.max(0.002, h), Math.max(0.0015, t));
  geom.translate(offsetX, offsetY, offsetZ);
  const materials = outerOnNegZ
    ? [edge, edge, edge, edge, inner, outerOrFront]
    : [edge, edge, edge, edge, outerOrFront, inner];
  const mesh = new THREE.Mesh(geom, materials);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function makeWindowPanelMesh(
  w: number,
  h: number,
  t: number,
  outerMat: THREE.Material,
  innerMat: THREE.Material,
  acetateMat: THREE.Material,
  outerOnNegZ = true
): THREE.Group {
  const group = new THREE.Group();
  const frameX = Math.max(0.02, w * 0.16);
  const frameY = Math.max(0.025, h * 0.18);
  const winW = Math.max(0.03, w - frameX * 2);
  const winH = Math.max(0.04, h - frameY * 2);

  group.add(makePanelMesh(w, frameY, t, 0, h / 2 - frameY / 2, 0, outerMat, innerMat, outerMat, true, outerOnNegZ));
  group.add(makePanelMesh(w, frameY, t, 0, -h / 2 + frameY / 2, 0, outerMat, innerMat, outerMat, true, outerOnNegZ));
  group.add(makePanelMesh(frameX, winH, t, -w / 2 + frameX / 2, 0, 0, outerMat, innerMat, outerMat, true, outerOnNegZ));
  group.add(makePanelMesh(frameX, winH, t, w / 2 - frameX / 2, 0, 0, outerMat, innerMat, outerMat, true, outerOnNegZ));

  const filmGeom = new THREE.PlaneGeometry(winW, winH);
  const film = new THREE.Mesh(filmGeom, acetateMat);
  film.position.z = t * 0.1;
  group.add(film);

  return group;
}

export function buildBoxFoldRig(
  template: PackagingTemplate,
  dims: BoxDimensions,
  mats: BoxMaterialsBundle
): FoldRigHandle {
  const S = 0.01;
  const L = dims.length * S;
  const W = dims.width * S;
  const H = dims.height * S;
  const t = Math.max(0.004, Math.min(0.035, dims.thickness * S));

  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const track = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        geometries.push((child as THREE.Mesh).geometry);
      }
    });
  };

  let applyState: (foldProgress: number, lidOpen: number) => void = () => {};

  if (template.family === 'tuck-reverse' || template.family === 'tuck-straight') {
    const isStraight = template.family === 'tuck-straight';
    const { hasWindow, hasHangTab, bottomStyle = 'tuck' } = template.features;

    const masterPivot = new THREE.Group();
    root.add(masterPivot);

    const backPanel = makePanelMesh(L, H, t, 0, H / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true);
    masterPivot.add(backPanel);

    if (hasHangTab) {
      const tabH = 0.28;
      const hangTab = makePanelMesh(L, tabH, t, 0, H + tabH / 2, 0, mats.solidFaces.back, mats.innerMat, mats.edgeMat, true, true);
      masterPivot.add(hangTab);
    }

    const leftPivot = new THREE.Group();
    leftPivot.position.set(-L / 2, 0, 0);
    masterPivot.add(leftPivot);
    leftPivot.add(makePanelMesh(W, H, t, -W / 2, H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true));

    const frontPivot = new THREE.Group();
    frontPivot.position.set(-W, 0, 0);
    leftPivot.add(frontPivot);

    if (hasWindow) {
      const winGroup = makeWindowPanelMesh(L, H, t, mats.faces.front, mats.innerMat, mats.acetateMat, true);
      winGroup.position.set(-L / 2, H / 2, 0);
      frontPivot.add(winGroup);
    } else {
      frontPivot.add(makePanelMesh(L, H, t, -L / 2, H / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat, true, true));
    }

    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2, 0, 0);
    masterPivot.add(rightPivot);
    rightPivot.add(makePanelMesh(W, H, t, W / 2, H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true));

    const dustH = Math.max(0.12, W * 0.48);
    const leftTopDust = new THREE.Group();
    leftTopDust.position.set(-W / 2, H, 0);
    leftPivot.add(leftTopDust);
    leftTopDust.add(makePanelMesh(W * 0.92, dustH, t, 0, dustH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

    const rightTopDust = new THREE.Group();
    rightTopDust.position.set(W / 2, H, 0);
    rightPivot.add(rightTopDust);
    rightTopDust.add(makePanelMesh(W * 0.92, dustH, t, 0, dustH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

    const topLidPivot = new THREE.Group();
    topLidPivot.position.set(0, H, 0);
    masterPivot.add(topLidPivot);
    if (!hasHangTab) {
      topLidPivot.add(makePanelMesh(L, W, t, 0, W / 2, 0, mats.faces.top, mats.innerMat, mats.edgeMat, true, true));
      const topTonguePivot = new THREE.Group();
      topTonguePivot.position.set(0, W, 0);
      topLidPivot.add(topTonguePivot);
      const tongueH = Math.max(0.12, Math.min(0.22, W * 0.35));
      topTonguePivot.add(
        makePanelMesh(L * 0.94, tongueH, t, 0, tongueH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true)
      );

      const leftBotDust = new THREE.Group();
      leftBotDust.position.set(-W / 2, 0, 0);
      leftPivot.add(leftBotDust);
      leftBotDust.add(makePanelMesh(W * 0.92, dustH, t, 0, -dustH / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true));

      const rightBotDust = new THREE.Group();
      rightBotDust.position.set(W / 2, 0, 0);
      rightPivot.add(rightBotDust);
      rightBotDust.add(makePanelMesh(W * 0.92, dustH, t, 0, -dustH / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true));

      const botLidPivot = new THREE.Group();
      const botTonguePivot = new THREE.Group();
      if (isStraight || bottomStyle !== 'tuck') {
        botLidPivot.position.set(0, 0, 0);
        masterPivot.add(botLidPivot);
        botLidPivot.add(makePanelMesh(L, W, t, 0, -W / 2, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat, true, true));
        botTonguePivot.position.set(0, -W, 0);
        botLidPivot.add(botTonguePivot);
        botTonguePivot.add(
          makePanelMesh(L * 0.94, tongueH, t, 0, -tongueH / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true)
        );
      } else {
        botLidPivot.position.set(-L / 2, 0, 0);
        frontPivot.add(botLidPivot);
        botLidPivot.add(makePanelMesh(L, W, t, 0, -W / 2, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat, true, true));
        botTonguePivot.position.set(0, -W, 0);
        botLidPivot.add(botTonguePivot);
        botTonguePivot.add(
          makePanelMesh(L * 0.94, tongueH, t, 0, -tongueH / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true)
        );
      }

      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
        const wallF = THREE.MathUtils.smoothstep(f, 0, 0.55);
        const botF = THREE.MathUtils.smoothstep(f, 0.42, 0.78);
        const topF = THREE.MathUtils.smoothstep(f, 0.62, 1.0) * (1 - lidOpen * 0.75);

        masterPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        masterPivot.position.set(0, THREE.MathUtils.lerp(0.02, -H / 2, wallF), THREE.MathUtils.lerp(H / 2, -W / 2, wallF));

        leftPivot.rotation.y = wallF * (Math.PI / 2);
        frontPivot.rotation.y = wallF * (Math.PI / 2);
        rightPivot.rotation.y = -wallF * (Math.PI / 2);

        leftTopDust.rotation.x = THREE.MathUtils.smoothstep(f, 0.55, 0.85) * (Math.PI / 2) * (1 - lidOpen * 0.3);
        rightTopDust.rotation.x = THREE.MathUtils.smoothstep(f, 0.55, 0.85) * (Math.PI / 2) * (1 - lidOpen * 0.3);
        topLidPivot.rotation.x = topF * (Math.PI / 2);
        topTonguePivot.rotation.x = topF * (Math.PI / 2);

        leftBotDust.rotation.x = -botF * (Math.PI / 2);
        rightBotDust.rotation.x = -botF * (Math.PI / 2);
        botLidPivot.rotation.x = -botF * (Math.PI / 2);
        botTonguePivot.rotation.x = -botF * (Math.PI / 2);
      };
    } else {
      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
        const wallF = THREE.MathUtils.smoothstep(f, 0, 0.6);
        const dustF = THREE.MathUtils.smoothstep(f, 0.6, 1.0) * (1 - lidOpen * 0.5);
        masterPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        masterPivot.position.set(0, THREE.MathUtils.lerp(0.02, -H / 2, wallF), THREE.MathUtils.lerp(H / 2, -W / 2, wallF));
        leftPivot.rotation.y = wallF * (Math.PI / 2);
        frontPivot.rotation.y = wallF * (Math.PI / 2);
        rightPivot.rotation.y = -wallF * (Math.PI / 2);
        leftTopDust.rotation.x = dustF * (Math.PI / 2);
        rightTopDust.rotation.x = dustF * (Math.PI / 2);
      };
    }
  } else if (template.family === 'mailer-roll') {
    const baseGroup = new THREE.Group();
    root.add(baseGroup);

    const basePanel = makePanelMesh(L, W, t, 0, 0, 0, mats.innerMat, mats.faces.bottom, mats.edgeMat);
    basePanel.rotation.x = -Math.PI / 2;
    baseGroup.add(basePanel);

    const frontWallPivot = new THREE.Group();
    frontWallPivot.position.set(0, 0, W / 2);
    baseGroup.add(frontWallPivot);
    frontWallPivot.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat));

    const leftWallPivot = new THREE.Group();
    leftWallPivot.position.set(-L / 2, 0, 0);
    baseGroup.add(leftWallPivot);
    const leftPanel = makePanelMesh(W, H, t, 0, H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true);
    leftPanel.rotation.y = Math.PI / 2;
    leftWallPivot.add(leftPanel);

    const rightWallPivot = new THREE.Group();
    rightWallPivot.position.set(L / 2, 0, 0);
    baseGroup.add(rightWallPivot);
    const rightPanel = makePanelMesh(W, H, t, 0, H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true);
    rightPanel.rotation.y = -Math.PI / 2;
    rightWallPivot.add(rightPanel);

    const rearWallPivot = new THREE.Group();
    rearWallPivot.position.set(0, 0, -W / 2);
    baseGroup.add(rearWallPivot);
    rearWallPivot.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, H, 0);
    rearWallPivot.add(lidPivot);
    if (template.features.hasWindow) {
      const winLid = makeWindowPanelMesh(L, W, t, mats.faces.top, mats.innerMat, mats.acetateMat, false);
      winLid.rotation.x = Math.PI;
      winLid.position.set(0, W / 2, 0);
      lidPivot.add(winLid);
    } else {
      const lidMesh = makePanelMesh(L, W, t, 0, 0, 0, mats.faces.top, mats.innerMat, mats.edgeMat);
      lidMesh.rotation.x = Math.PI;
      lidMesh.position.set(0, W / 2, 0);
      lidPivot.add(lidMesh);
    }

    const tuckPivot = new THREE.Group();
    tuckPivot.position.set(0, W, 0);
    lidPivot.add(tuckPivot);
    const tuckH = Math.min(H * 0.78, 0.25);
    tuckPivot.add(makePanelMesh(L * 0.96, tuckH, t, 0, tuckH / 2, 0, mats.innerMat, mats.solidFaces.top, mats.edgeMat));

    const wingH = Math.min(H * 0.7, 0.22);
    const leftWing = new THREE.Group();
    leftWing.position.set(-L / 2, W / 2, 0);
    lidPivot.add(leftWing);
    leftWing.add(makePanelMesh(wingH, W * 0.85, t, -wingH / 2, 0, 0, mats.innerMat, mats.solidFaces.top, mats.edgeMat));

    const rightWing = new THREE.Group();
    rightWing.position.set(L / 2, W / 2, 0);
    lidPivot.add(rightWing);
    rightWing.add(makePanelMesh(wingH, W * 0.85, t, wingH / 2, 0, 0, mats.innerMat, mats.solidFaces.top, mats.edgeMat));

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const wallF = THREE.MathUtils.smoothstep(f, 0, 0.55);
      const lidF = THREE.MathUtils.smoothstep(f, 0.52, 1.0) * (1 - lidOpen * 0.72);

      baseGroup.position.set(0, -H * 0.5, 0);

      frontWallPivot.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      rearWallPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
      leftWallPivot.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      rightWallPivot.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);

      lidPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2, lidF);
      tuckPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2, lidF);
      leftWing.rotation.y = THREE.MathUtils.lerp(0, Math.PI / 2, lidF);
      rightWing.rotation.y = THREE.MathUtils.lerp(0, -Math.PI / 2, lidF);
    };
  } else if (template.family === 'rsc-slotted') {
    const style = template.features.bottomStyle || 'slotted-half';
    const hasTop = style !== 'open-top';
    let flapW = W * 0.5;
    if (style === 'slotted-overlap') flapW = W * 0.68;
    if (style === 'slotted-full') flapW = W * 0.96;

    const masterPivot = new THREE.Group();
    root.add(masterPivot);

    masterPivot.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-L / 2, 0, 0);
    masterPivot.add(leftPivot);
    leftPivot.add(makePanelMesh(W, H, t, -W / 2, H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true));
    const frontPivot = new THREE.Group();
    frontPivot.position.set(-W, 0, 0);
    leftPivot.add(frontPivot);
    frontPivot.add(makePanelMesh(L, H, t, -L / 2, H / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat, true, true));
    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2, 0, 0);
    masterPivot.add(rightPivot);
    rightPivot.add(makePanelMesh(W, H, t, W / 2, H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true));

    const botBack = new THREE.Group();
    botBack.position.set(0, 0, 0);
    masterPivot.add(botBack);
    botBack.add(makePanelMesh(L - 0.015, flapW, t, 0, -flapW / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true));

    const botFront = new THREE.Group();
    botFront.position.set(-L / 2, 0, 0);
    frontPivot.add(botFront);
    botFront.add(makePanelMesh(L - 0.015, flapW, t, 0, -flapW / 2, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat, true, true));

    const botLeft = new THREE.Group();
    botLeft.position.set(-W / 2, 0, 0);
    leftPivot.add(botLeft);
    botLeft.add(makePanelMesh(W - 0.015, W * 0.48, t, 0, -(W * 0.48) / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true));

    const botRight = new THREE.Group();
    botRight.position.set(W / 2, 0, 0);
    rightPivot.add(botRight);
    botRight.add(makePanelMesh(W - 0.015, W * 0.48, t, 0, -(W * 0.48) / 2, 0, mats.solidFaces.bottom, mats.innerMat, mats.edgeMat, true, true));

    const topBack = new THREE.Group();
    const topFront = new THREE.Group();
    const topLeft = new THREE.Group();
    const topRight = new THREE.Group();
    if (hasTop) {
      topBack.position.set(0, H, 0);
      masterPivot.add(topBack);
      topBack.add(makePanelMesh(L - 0.015, flapW, t, 0, flapW / 2, 0, mats.faces.top, mats.innerMat, mats.edgeMat, true, true));

      topFront.position.set(-L / 2, H, 0);
      frontPivot.add(topFront);
      topFront.add(makePanelMesh(L - 0.015, flapW, t, 0, flapW / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

      topLeft.position.set(-W / 2, H, 0);
      leftPivot.add(topLeft);
      topLeft.add(makePanelMesh(W - 0.015, W * 0.48, t, 0, (W * 0.48) / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

      topRight.position.set(W / 2, H, 0);
      rightPivot.add(topRight);
      topRight.add(makePanelMesh(W - 0.015, W * 0.48, t, 0, (W * 0.48) / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));
    }

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const wallF = THREE.MathUtils.smoothstep(f, 0, 0.55);
      const botF = THREE.MathUtils.smoothstep(f, 0.45, 0.8);
      const topInnerF = THREE.MathUtils.smoothstep(f, 0.65, 0.9) * (1 - lidOpen * 0.72);
      const topOuterF = THREE.MathUtils.smoothstep(f, 0.75, 1.0) * (1 - lidOpen * 0.85);

      masterPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
      masterPivot.position.set(0, THREE.MathUtils.lerp(0.02, -H / 2, wallF), THREE.MathUtils.lerp(H / 2, -W / 2, wallF));

      leftPivot.rotation.y = wallF * (Math.PI / 2);
      frontPivot.rotation.y = wallF * (Math.PI / 2);
      rightPivot.rotation.y = -wallF * (Math.PI / 2);

      botLeft.rotation.x = -botF * (Math.PI / 2);
      botRight.rotation.x = -botF * (Math.PI / 2);
      botBack.rotation.x = -botF * (Math.PI / 2);
      botFront.rotation.x = -botF * (Math.PI / 2);

      if (hasTop) {
        topLeft.rotation.x = topInnerF * (Math.PI / 2);
        topRight.rotation.x = topInnerF * (Math.PI / 2);
        topBack.rotation.x = topOuterF * (Math.PI / 2);
        topFront.rotation.x = topOuterF * (Math.PI / 2);
      }
    };
  } else if (template.family === 'two-piece-tray') {
    const isSleeve = Boolean(template.features.isSleeve);
    const trayGroup = new THREE.Group();
    root.add(trayGroup);

    const trayBase = makePanelMesh(L, W, t, 0, 0, 0, mats.innerMat, mats.faces.bottom, mats.edgeMat);
    trayBase.rotation.x = -Math.PI / 2;
    trayGroup.add(trayBase);

    const tFront = new THREE.Group();
    tFront.position.set(0, 0, W / 2);
    trayGroup.add(tFront);
    tFront.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.solidFaces.front, mats.innerMat, mats.edgeMat));

    const tBack = new THREE.Group();
    tBack.position.set(0, 0, -W / 2);
    trayGroup.add(tBack);
    tBack.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.solidFaces.back, mats.innerMat, mats.edgeMat, true, true));

    const tLeft = new THREE.Group();
    tLeft.position.set(-L / 2, 0, 0);
    trayGroup.add(tLeft);
    const tlMesh = makePanelMesh(W, H, t, 0, H / 2, 0, isSleeve ? mats.faces.left : mats.solidFaces.left, mats.innerMat, mats.edgeMat, true, true);
    tlMesh.rotation.y = Math.PI / 2;
    tLeft.add(tlMesh);

    const tRight = new THREE.Group();
    tRight.position.set(L / 2, 0, 0);
    trayGroup.add(tRight);
    const trMesh = makePanelMesh(W, H, t, 0, H / 2, 0, isSleeve ? mats.faces.right : mats.solidFaces.right, mats.innerMat, mats.edgeMat, true, true);
    trMesh.rotation.y = -Math.PI / 2;
    tRight.add(trMesh);

    const upperGroup = new THREE.Group();
    root.add(upperGroup);

    if (isSleeve) {
      const sW = W + t * 3;
      const sH = H + t * 3;
      const topS = makePanelMesh(L, sW, t, 0, sH / 2, 0, mats.faces.top, mats.innerMat, mats.edgeMat);
      topS.rotation.x = -Math.PI / 2;
      upperGroup.add(topS);

      const botS = makePanelMesh(L, sW, t, 0, -sH / 2, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat);
      botS.rotation.x = Math.PI / 2;
      upperGroup.add(botS);

      const fS = makePanelMesh(L, sH, t, 0, 0, sW / 2, mats.faces.front, mats.innerMat, mats.edgeMat);
      upperGroup.add(fS);

      const bS = makePanelMesh(L, sH, t, 0, 0, -sW / 2, mats.faces.back, mats.innerMat, mats.edgeMat, true, true);
      upperGroup.add(bS);

      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
        const wallF = THREE.MathUtils.smoothstep(f, 0, 0.7);
        trayGroup.position.set(lidOpen * L * 0.58 * wallF, -H * 0.5, 0);
        tFront.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
        tBack.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        tLeft.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
        tRight.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);

        upperGroup.position.set(0, 0, 0);
        upperGroup.scale.setScalar(THREE.MathUtils.lerp(0.95, 1, wallF));
        upperGroup.visible = f > 0.12;
      };
    } else {
      const lidL = L + t * 3;
      const lidW = W + t * 3;
      const lidH = H * 0.72;

      const lidTop = makePanelMesh(lidL, lidW, t, 0, 0, 0, mats.faces.top, mats.innerMat, mats.edgeMat);
      lidTop.rotation.x = -Math.PI / 2;
      upperGroup.add(lidTop);

      const lf = new THREE.Group();
      lf.position.set(0, 0, lidW / 2);
      upperGroup.add(lf);
      lf.add(makePanelMesh(lidL, lidH, t, 0, -lidH / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat));

      const lb = new THREE.Group();
      lb.position.set(0, 0, -lidW / 2);
      upperGroup.add(lb);
      lb.add(makePanelMesh(lidL, lidH, t, 0, -lidH / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));

      const ll = new THREE.Group();
      ll.position.set(-lidL / 2, 0, 0);
      upperGroup.add(ll);
      const llm = makePanelMesh(lidW, lidH, t, 0, -lidH / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true);
      llm.rotation.y = Math.PI / 2;
      ll.add(llm);

      const lr = new THREE.Group();
      lr.position.set(lidL / 2, 0, 0);
      upperGroup.add(lr);
      const lrm = makePanelMesh(lidW, lidH, t, 0, -lidH / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true);
      lrm.rotation.y = -Math.PI / 2;
      lr.add(lrm);

      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
        const wallF = THREE.MathUtils.smoothstep(f, 0, 0.65);

        trayGroup.position.set(0, -H * 0.5, 0);
        tFront.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
        tBack.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        tLeft.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
        tRight.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);

        if (template.features.isBookStyle) {
          upperGroup.position.set(0, -H * 0.5 + H * wallF, -lidW * 0.5 * lidOpen);
          upperGroup.rotation.x = -lidOpen * Math.PI * 0.52;
        } else {
          const lift = lidOpen * H * 1.1;
          const spreadX = THREE.MathUtils.lerp(0, lidL * 0.9, 1 - wallF);
          upperGroup.position.set(spreadX, -H * 0.5 + H * wallF + lift, 0);
          upperGroup.rotation.x = 0;
        }
        lf.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        lb.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
        ll.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
        lr.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      };
    }
  } else if (template.family === 'gable-box') {
    const roofH = Math.max(0.24, W * 0.48);
    const handleH = Math.max(0.22, W * 0.34);
    const masterPivot = new THREE.Group();
    root.add(masterPivot);

    masterPivot.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-L / 2, 0, 0);
    masterPivot.add(leftPivot);
    leftPivot.add(makePanelMesh(W, H, t, -W / 2, H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true));
    const frontPivot = new THREE.Group();
    frontPivot.position.set(-W, 0, 0);
    leftPivot.add(frontPivot);
    frontPivot.add(makePanelMesh(L, H, t, -L / 2, H / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat, true, true));
    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2, 0, 0);
    masterPivot.add(rightPivot);
    rightPivot.add(makePanelMesh(W, H, t, W / 2, H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true));

    const backSlope = new THREE.Group();
    backSlope.position.set(0, H, 0);
    masterPivot.add(backSlope);
    backSlope.add(makePanelMesh(L, roofH, t, 0, roofH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

    const backHandle = new THREE.Group();
    backHandle.position.set(0, roofH, 0);
    backSlope.add(backHandle);
    backHandle.add(makePanelMesh(L, handleH, t, 0, handleH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

    const frontSlope = new THREE.Group();
    frontSlope.position.set(-L / 2, H, 0);
    frontPivot.add(frontSlope);
    frontSlope.add(makePanelMesh(L, roofH, t, 0, roofH / 2, 0, mats.faces.top, mats.innerMat, mats.edgeMat, true, true));

    const frontHandle = new THREE.Group();
    frontHandle.position.set(0, roofH, 0);
    frontSlope.add(frontHandle);
    frontHandle.add(makePanelMesh(L, handleH, t, 0, handleH / 2, 0, mats.solidFaces.top, mats.innerMat, mats.edgeMat, true, true));

    const botBase = new THREE.Group();
    botBase.position.set(0, 0, 0);
    masterPivot.add(botBase);
    botBase.add(makePanelMesh(L, W, t, 0, -W / 2, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat, true, true));

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const wallF = THREE.MathUtils.smoothstep(f, 0, 0.55);
      const roofF = THREE.MathUtils.smoothstep(f, 0.55, 1.0) * (1 - lidOpen * 0.7);
      const slopeAngle = Math.atan2(W / 2, roofH);

      masterPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
      masterPivot.position.set(0, THREE.MathUtils.lerp(0.02, -H / 2, wallF), THREE.MathUtils.lerp(H / 2, -W / 2, wallF));
      leftPivot.rotation.y = wallF * (Math.PI / 2);
      frontPivot.rotation.y = wallF * (Math.PI / 2);
      rightPivot.rotation.y = -wallF * (Math.PI / 2);
      botBase.rotation.x = -THREE.MathUtils.smoothstep(f, 0.4, 0.8) * (Math.PI / 2);

      backSlope.rotation.x = roofF * slopeAngle;
      backHandle.rotation.x = -roofF * slopeAngle;
      frontSlope.rotation.x = roofF * slopeAngle;
      frontHandle.rotation.x = -roofF * slopeAngle;
    };
  } else if (template.family === 'pillow-box') {
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const curveSegs = 14;
    const panelsF: THREE.Mesh[] = [];
    const panelsB: THREE.Mesh[] = [];
    for (let i = 0; i < curveSegs; i++) {
      const segW = W / curveSegs;
      const mF = makePanelMesh(segW * 1.04, L, t, 0, 0, 0, mats.faces.front, mats.innerMat, mats.edgeMat);
      const mB = makePanelMesh(segW * 1.04, L, t, 0, 0, 0, mats.faces.back, mats.innerMat, mats.edgeMat);
      bodyGroup.add(mF, mB);
      panelsF.push(mF);
      panelsB.push(mB);
    }

    const capGeom = new THREE.CylinderGeometry(H * 0.46, H * 0.46, W * 0.92, 16, 1, false, 0, Math.PI);
    capGeom.rotateZ(Math.PI / 2);
    const topCap = new THREE.Mesh(capGeom, mats.faces.right);
    const botCap = new THREE.Mesh(capGeom, mats.faces.left);
    topCap.castShadow = true;
    botCap.castShadow = true;
    bodyGroup.add(topCap, botCap);

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const arch = THREE.MathUtils.smoothstep(f, 0, 0.85);
      bodyGroup.rotation.z = Math.PI / 2;
      for (let i = 0; i < curveSegs; i++) {
        const u = (i + 0.5) / curveSegs;
        const x = (u - 0.5) * W;
        const zArch = Math.sin(u * Math.PI) * (H * 0.5) * arch;
        const slope = Math.cos(u * Math.PI) * 0.45 * arch;
        panelsF[i].position.set(x, 0, zArch);
        panelsF[i].rotation.y = -slope;
        panelsB[i].position.set(x, 0, -zArch);
        panelsB[i].rotation.y = slope + Math.PI;
      }
      topCap.position.set(0, L / 2 + lidOpen * 0.18, 0);
      topCap.scale.set(1, 1, Math.max(0.05, arch));
      topCap.visible = f > 0.35;
      botCap.position.set(0, -L / 2, 0);
      botCap.rotation.x = Math.PI;
      botCap.scale.set(1, 1, Math.max(0.05, arch));
      botCap.visible = f > 0.35;
    };
  } else if (template.family === 'open-sleeve') {
    const sleeveGroup = new THREE.Group();
    root.add(sleeveGroup);

    const topP = makePanelMesh(L, W, t, 0, 0, 0, mats.faces.top, mats.innerMat, mats.edgeMat);
    topP.rotation.x = -Math.PI / 2;
    topP.position.y = H / 2;
    sleeveGroup.add(topP);

    const botP = makePanelMesh(L, W, t, 0, 0, 0, mats.faces.bottom, mats.innerMat, mats.edgeMat);
    botP.rotation.x = Math.PI / 2;
    botP.position.y = -H / 2;
    sleeveGroup.add(botP);

    const leftPivot = new THREE.Group();
    leftPivot.position.set(-L / 2, H / 2, 0);
    sleeveGroup.add(leftPivot);
    const leftWallMesh = makePanelMesh(W, H, t, 0, -H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true);
    leftWallMesh.rotation.y = Math.PI / 2;
    leftPivot.add(leftWallMesh);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2, H / 2, 0);
    sleeveGroup.add(rightPivot);
    const rightWallMesh = makePanelMesh(W, H, t, 0, -H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true);
    rightWallMesh.rotation.y = -Math.PI / 2;
    rightPivot.add(rightWallMesh);

    applyState = (foldProgress) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const wallF = THREE.MathUtils.smoothstep(f, 0, 0.85);
      botP.visible = f > 0.2;
      leftPivot.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      rightPivot.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
    };
  } else if (template.family === 'prism-box') {
    const sides = template.features.prismSides || 6;
    const radius = Math.max(0.18, L / 2);
    const sideW = 2 * radius * Math.sin(Math.PI / sides);
    const apothem = radius * Math.cos(Math.PI / sides);

    const prismGroup = new THREE.Group();
    root.add(prismGroup);

    const wallOrder = [mats.faces.front, mats.faces.right, mats.faces.back, mats.faces.left];
    const walls: THREE.Group[] = [];
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const g = new THREE.Group();
      const faceMat = i < 4 ? wallOrder[i] : mats.solidFaces.front;
      const panel = makePanelMesh(sideW, H, t, 0, 0, 0, faceMat, mats.innerMat, mats.edgeMat);
      panel.position.set(Math.sin(angle) * apothem, 0, Math.cos(angle) * apothem);
      panel.rotation.y = angle;
      g.add(panel);
      prismGroup.add(g);
      walls.push(g);
    }

    const botGeom = new THREE.CylinderGeometry(radius, radius, t, sides);
    const botCap = new THREE.Mesh(botGeom, [mats.edgeMat, mats.innerMat, mats.faces.bottom]);
    botCap.position.y = -H / 2;
    botCap.rotation.y = Math.PI / sides;
    botCap.castShadow = true;
    prismGroup.add(botCap);

    const lidGroup = new THREE.Group();
    root.add(lidGroup);
    const lidSkirtH = Math.min(0.28, H * 0.25);
    const lidCyl = new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, lidSkirtH, sides, 1, true);
    const lidSkirt = new THREE.Mesh(lidCyl, [mats.solidFaces.top]);
    lidSkirt.rotation.y = Math.PI / sides;
    lidSkirt.position.y = -lidSkirtH / 2;
    lidSkirt.castShadow = true;
    lidGroup.add(lidSkirt);

    const lidTopGeom = new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, t, sides);
    const lidTop = new THREE.Mesh(lidTopGeom, [mats.edgeMat, mats.faces.top, mats.innerMat]);
    lidTop.rotation.y = Math.PI / sides;
    lidTop.castShadow = true;
    lidGroup.add(lidTop);

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const scaleXZ = THREE.MathUtils.lerp(1.15, 1, f);
      prismGroup.scale.set(scaleXZ, 1, scaleXZ);
      lidGroup.position.set(0, H / 2 + lidOpen * H * 0.55 + (1 - f) * 0.2, 0);
      void walls;
    };
  } else if (template.family === 'pyramid-box') {
    const baseW = Math.max(0.3, L);
    const baseD = Math.max(0.3, W);
    const slant = Math.sqrt(H * H + Math.pow(baseW / 2, 2));
    const tilt = Math.atan2(baseW / 2, H);

    const baseGroup = new THREE.Group();
    root.add(baseGroup);

    const baseMesh = makePanelMesh(baseW, baseD, t, 0, 0, 0, mats.innerMat, mats.faces.bottom, mats.edgeMat);
    baseMesh.rotation.x = -Math.PI / 2;
    baseGroup.add(baseMesh);

    const triShape = new THREE.Shape();
    triShape.moveTo(-baseW / 2, 0);
    triShape.lineTo(baseW / 2, 0);
    triShape.lineTo(0, slant);
    triShape.closePath();
    const triGeom = new THREE.ShapeGeometry(triShape);
    // Normalize triangle UVs cleanly to [0..1]
    const pos = triGeom.attributes.position;
    const uvs: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      uvs.push((pos.getX(i) + baseW / 2) / baseW, pos.getY(i) / slant);
    }
    triGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

    const makeTriWall = (mat: THREE.Material, px: number, pz: number, rotY: number) => {
      const piv = new THREE.Group();
      piv.position.set(px, 0, pz);
      piv.rotation.y = rotY;
      const m = new THREE.Mesh(triGeom, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      piv.add(m);
      baseGroup.add(piv);
      return piv;
    };

    const fPiv = makeTriWall(mats.faces.front, 0, baseD / 2, 0);
    const rPiv = makeTriWall(mats.faces.right, baseW / 2, 0, Math.PI / 2);
    const bPiv = makeTriWall(mats.faces.back, 0, -baseD / 2, Math.PI);
    const lPiv = makeTriWall(mats.faces.left, -baseW / 2, 0, -Math.PI / 2);

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const closed = THREE.MathUtils.smoothstep(f, 0, 1) * (1 - lidOpen * 0.45);
      const a = THREE.MathUtils.lerp(Math.PI / 2, tilt, closed);
      baseGroup.position.y = -H * 0.42;
      fPiv.rotation.x = -a;
      rPiv.rotation.x = -a;
      bPiv.rotation.x = -a;
      lPiv.rotation.x = -a;
    };
  } else if (template.family === 'clamshell-oyster') {
    const isOyster = Boolean(template.features.isOyster);
    const flareAngle = isOyster ? 0.22 : 0.14;
    const baseGroup = new THREE.Group();
    root.add(baseGroup);

    const basePanel = makePanelMesh(L, W, t, 0, 0, 0, mats.innerMat, mats.faces.bottom, mats.edgeMat);
    basePanel.rotation.x = -Math.PI / 2;
    baseGroup.add(basePanel);

    const wallH = isOyster ? H : H * 0.55;
    const fw = new THREE.Group();
    fw.position.set(0, 0, W / 2);
    fw.rotation.x = flareAngle;
    baseGroup.add(fw);
    fw.add(makePanelMesh(L, wallH, t, 0, wallH / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat));

    const bw = new THREE.Group();
    bw.position.set(0, 0, -W / 2);
    bw.rotation.x = -flareAngle;
    baseGroup.add(bw);
    bw.add(makePanelMesh(L, wallH, t, 0, wallH / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));

    const lw = new THREE.Group();
    lw.position.set(-L / 2, 0, 0);
    lw.rotation.z = flareAngle;
    baseGroup.add(lw);
    const lwm = makePanelMesh(W, wallH, t, 0, wallH / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true);
    lwm.rotation.y = Math.PI / 2;
    lw.add(lwm);

    const rw = new THREE.Group();
    rw.position.set(L / 2, 0, 0);
    rw.rotation.z = -flareAngle;
    baseGroup.add(rw);
    const rwm = makePanelMesh(W, wallH, t, 0, wallH / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true);
    rwm.rotation.y = -Math.PI / 2;
    rw.add(rwm);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, wallH, 0);
    bw.add(lidPivot);
    const lidW = isOyster ? W * 1.15 : W * 1.08;
    const lidL = isOyster ? L * 1.12 : L * 1.04;
    const lidPanel = makePanelMesh(lidL, lidW, t, 0, lidW / 2, 0, mats.faces.top, mats.innerMat, mats.edgeMat);
    lidPivot.add(lidPanel);

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const lidF = THREE.MathUtils.smoothstep(f, 0.35, 1) * (1 - lidOpen * 0.72);
      baseGroup.position.y = -H * 0.45;
      lidPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2 + flareAngle, lidF);
    };
  } else if (template.family === 'cylinder-tube') {
    const r = Math.max(0.18, L / 2);
    const tubeGroup = new THREE.Group();
    root.add(tubeGroup);

    const bodyGeom = new THREE.CylinderGeometry(r, r, H, 40, 1, true);
    const bodyMesh = new THREE.Mesh(bodyGeom, mats.faces.front);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    tubeGroup.add(bodyMesh);

    const innerGeom = new THREE.CylinderGeometry(r * 0.96, r * 0.96, H * 0.99, 32, 1, true);
    const innerCylMat = mats.innerMat.clone();
    innerCylMat.side = THREE.BackSide;
    extraMaterials.push(innerCylMat);
    tubeGroup.add(new THREE.Mesh(innerGeom, innerCylMat));

    const botGeom = new THREE.CylinderGeometry(r, r, t, 40);
    const botMesh = new THREE.Mesh(botGeom, [mats.edgeMat, mats.innerMat, mats.faces.bottom]);
    botMesh.position.y = -H / 2;
    tubeGroup.add(botMesh);

    const lidGroup = new THREE.Group();
    root.add(lidGroup);
    const lidH = Math.min(0.32, H * 0.24);
    const lidSkirtGeom = new THREE.CylinderGeometry(r * 1.03, r * 1.03, lidH, 40, 1, true);
    const lidSkirt = new THREE.Mesh(lidSkirtGeom, mats.solidFaces.top);
    lidSkirt.position.y = -lidH / 2;
    lidSkirt.castShadow = true;
    lidGroup.add(lidSkirt);

    const lidDiscGeom = new THREE.CylinderGeometry(r * 1.03, r * 1.03, t, 40);
    const lidDisc = new THREE.Mesh(lidDiscGeom, [mats.edgeMat, mats.faces.top, mats.innerMat]);
    lidDisc.castShadow = true;
    lidGroup.add(lidDisc);

    applyState = (foldProgress, lidOpen) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      tubeGroup.scale.set(THREE.MathUtils.lerp(1.15, 1, f), 1, THREE.MathUtils.lerp(1.15, 1, f));
      lidGroup.position.y = H / 2 + lidOpen * Math.max(0.35, H * 0.45) + (1 - f) * 0.25;
    };
  } else if (template.family === 'pouch-bag') {
    const style = template.features.bagStyle || 'doypack';
    const isCarrier = style === 'shopping' || style === 'sos' || style === 'diecut-handle' || style === 'wine-bag';
    const bagGroup = new THREE.Group();
    root.add(bagGroup);

    if (isCarrier) {
      const boxGeom = new THREE.BoxGeometry(L, H, W);
      const bagMesh = new THREE.Mesh(boxGeom, [
        mats.faces.right,
        mats.faces.left,
        mats.innerMat,
        mats.faces.bottom,
        mats.faces.front,
        mats.faces.back,
      ]);
      bagMesh.castShadow = true;
      bagMesh.receiveShadow = true;
      bagGroup.add(bagMesh);

      if (style === 'shopping' || style === 'wine-bag') {
        const cordMat = new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.8 });
        extraMaterials.push(cordMat);
        const hRadius = Math.min(L * 0.22, 0.28);
        const handleGeom = new THREE.TorusGeometry(hRadius, 0.014, 10, 24, Math.PI);
        const hFront = new THREE.Mesh(handleGeom, cordMat);
        hFront.position.set(0, H / 2, W * 0.34);
        const hBack = new THREE.Mesh(handleGeom, cordMat);
        hBack.position.set(0, H / 2, -W * 0.34);
        bagGroup.add(hFront, hBack);
      }
    } else {
      // Sculpted flexible stand-up or flat pouch (tapered cylinder/box silhouette)
      const pouchDepth = Math.max(0.06, W * 0.72);
      const segs = 12;
      const fGeo = new THREE.PlaneGeometry(L, H, 1, segs);
      const pos = fGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const yNorm = (pos.getY(i) + H / 2) / H; // 0 = bottom, 1 = top
        const bulge = Math.sin((1 - yNorm) * Math.PI * 0.82) * (pouchDepth * 0.48) + (1 - yNorm) * (pouchDepth * 0.15);
        pos.setZ(i, bulge);
      }
      fGeo.computeVertexNormals();
      const fMesh = new THREE.Mesh(fGeo, mats.faces.front);
      fMesh.castShadow = true;
      bagGroup.add(fMesh);

      const bMesh = new THREE.Mesh(fGeo.clone(), mats.faces.back);
      bMesh.rotation.y = Math.PI;
      bMesh.castShadow = true;
      bagGroup.add(bMesh);

      // Heat-sealed top crimp band
      const sealMesh = makePanelMesh(L, Math.min(0.14, H * 0.08), 0.012, 0, H / 2 - 0.04, 0, mats.solidFaces.front, mats.solidFaces.back, mats.edgeMat);
      bagGroup.add(sealMesh);
    }

    applyState = (foldProgress) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      bagGroup.scale.set(1, 1, THREE.MathUtils.lerp(0.35, 1, f));
    };
  } else if (template.family === 'label-vessel') {
    const style = template.features.vesselStyle || 'plastic-bottle';
    const vesselGroup = new THREE.Group();
    root.add(vesselGroup);

    const rad = Math.max(0.16, L / 2);
    const vesselH = Math.max(H * 1.45, rad * 2.2);

    const makeGlassMat = (hex: string, opacity = 0.88) => {
      const m = new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.08,
        metalness: 0.05,
        transmission: opacity < 0.9 ? 0.55 : 0.1,
        transparent: opacity < 0.95,
        opacity,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      });
      extraMaterials.push(m);
      return m;
    };
    const makeMetalMat = (hex = '#CBD5E1') => {
      const m = new THREE.MeshStandardMaterial({ color: hex, metalness: 0.88, roughness: 0.24 });
      extraMaterials.push(m);
      return m;
    };
    const makePlasticMat = (hex = '#F8FAFC') => {
      const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.36, clearcoat: 0.3 });
      extraMaterials.push(m);
      return m;
    };

    if (style === 'square-bottle') {
      const bodyH = Math.max(H * 1.3, L * 1.3);
      const bottleMesh = new THREE.Mesh(new THREE.BoxGeometry(L * 1.06, bodyH, W * 1.06), makeGlassMat('#DCEEF7', 0.86));
      bottleMesh.castShadow = true;
      vesselGroup.add(bottleMesh);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.24, L * 0.24, bodyH * 0.18, 24), makePlasticMat('#0F172A'));
      cap.position.y = bodyH * 0.58;
      vesselGroup.add(cap);

      const label = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.94, H), mats.faces.front);
      label.position.set(0, 0, (W * 1.06) / 2 + 0.005);
      vesselGroup.add(label);
    } else if (style === 'mug') {
      const mugH = Math.max(H * 1.15, rad * 2.1);
      const ceramic = makePlasticMat('#F8FAFC');
      const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.96, mugH, 40), ceramic);
      mugBody.castShadow = true;
      vesselGroup.add(mugBody);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.48, rad * 0.11, 14, 28, Math.PI), ceramic);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(rad * 0.95, 0, 0);
      vesselGroup.add(handle);

      const labelWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 1.012, rad * 0.972, H, 40, 1, true, -Math.PI * 0.85, Math.PI * 1.7),
        mats.faces.front
      );
      labelWrap.rotation.y = Math.PI;
      vesselGroup.add(labelWrap);
    } else if (style === 'paper-cup' || style === 'cup-sleeve') {
      const botR = Math.max(0.12, (W / 2) * 0.85);
      const cupMat = makePlasticMat(style === 'cup-sleeve' ? '#F8FAFC' : '#F1F5F9');
      const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(rad, botR, vesselH, 40), cupMat);
      cupBody.castShadow = true;
      vesselGroup.add(cupBody);
      const sipLid = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.04, rad * 1.06, vesselH * 0.14, 40), makePlasticMat('#1E293B'));
      sipLid.position.y = vesselH * 0.52;
      vesselGroup.add(sipLid);

      const labelTopR = style === 'cup-sleeve' ? rad * 0.96 : rad * 1.008;
      const labelBotR = style === 'cup-sleeve' ? rad * 0.88 : botR * 1.008;
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(labelTopR, labelBotR, H, 40, 1, true),
        mats.faces.front
      );
      vesselGroup.add(wrap);
    } else if (style === 'squeeze-tube') {
      const tubeMat = makePlasticMat('#F8FAFC');
      const tubeCyl = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.72, vesselH, 36), tubeMat);
      tubeCyl.castShadow = true;
      vesselGroup.add(tubeCyl);
      const flipCap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.65, rad * 0.68, vesselH * 0.18, 28), makePlasticMat('#0F172A'));
      flipCap.position.y = -vesselH * 0.56;
      vesselGroup.add(flipCap);

      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.01, rad * 0.82, H, 36, 1, true), mats.faces.front);
      vesselGroup.add(wrap);
    } else if (style === 'beverage-can' || style === 'food-can' || style === 'round-tin' || style === 'aerosol' || style === 'tumbler') {
      const metal = makeMetalMat('#D4D8DF');
      const bodyH = style === 'round-tin' ? H : Math.max(H * 1.15, rad * 2.2);
      const canBody = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, bodyH, 40), metal);
      canBody.castShadow = true;
      vesselGroup.add(canBody);

      if (style === 'aerosol') {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.88, rad * 0.94, bodyH * 0.22, 32), makePlasticMat('#F8FAFC'));
        cap.position.y = bodyH * 0.58;
        vesselGroup.add(cap);
      } else if (style === 'tumbler') {
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, bodyH * 0.08, 32), makePlasticMat('#1E293B'));
        lid.position.y = bodyH * 0.52;
        vesselGroup.add(lid);
      }

      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.01, rad * 1.01, H, 40, 1, true), mats.faces.front);
      vesselGroup.add(wrap);
    } else {
      // Bottles & Jars (Plastic, Amber Glass, Wine, Dropper, Pump, Supplement, Spray, Jar, Cosmetic Jar)
      const isAmber = style === 'glass-bottle' || style === 'dropper' || style === 'jar';
      const isGreen = style === 'wine-bottle';
      const isJar = style === 'jar' || style === 'cosmetic-jar' || style === 'supplement';
      const bodyMat = isAmber
        ? makeGlassMat('#6D3814', 0.92)
        : isGreen
          ? makeGlassMat('#1A4D2E', 0.94)
          : style === 'supplement'
            ? makePlasticMat('#F8FAFC')
            : makeGlassMat('#DCEEF7', 0.88);
      const bodyH = isJar ? Math.max(H * 1.18, rad * 1.6) : vesselH;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, bodyH, 40), bodyMat);
      body.castShadow = true;
      vesselGroup.add(body);

      if (!isJar) {
        const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.36, rad, bodyH * 0.24, 36), bodyMat);
        shoulder.position.y = bodyH * 0.5 + bodyH * 0.12;
        vesselGroup.add(shoulder);
      }
      const capR = isJar ? rad * 0.94 : rad * 0.4;
      const capH = isJar ? bodyH * 0.2 : bodyH * 0.18;
      const capHex = style === 'jar' ? '#B45309' : '#0F172A';
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(capR, capR, capH, 32),
        style === 'jar' ? makeMetalMat(capHex) : makePlasticMat(capHex)
      );
      cap.position.y = isJar ? bodyH * 0.5 + capH * 0.45 : bodyH * 0.72;
      vesselGroup.add(cap);

      const sweep = style === 'wine-bottle' ? Math.PI * 1.24 : Math.PI * 1.92;
      const labelWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 1.012, rad * 1.012, H, 40, 1, true, -sweep / 2, sweep),
        mats.faces.front
      );
      vesselGroup.add(labelWrap);
    }

    applyState = (foldProgress) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      vesselGroup.scale.setScalar(THREE.MathUtils.lerp(0.82, 1, f));
    };
  } else if (template.family === 'print-flat') {
    const style = template.features.printStyle || 'flat-card';
    const printGroup = new THREE.Group();
    root.add(printGroup);
    const cardT = Math.max(0.006, t);

    if (style === 'single-fold') {
      const backP = makePanelMesh(L, H, cardT, -L / 2, 0, 0, mats.faces.back, mats.innerMat, mats.edgeMat);
      printGroup.add(backP);
      const frontPivot = new THREE.Group();
      printGroup.add(frontPivot);
      frontPivot.add(makePanelMesh(L, H, cardT, L / 2, 0, 0, mats.faces.front, mats.innerMat, mats.edgeMat));
      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1) * (1 - lidOpen * 0.65);
        frontPivot.rotation.y = THREE.MathUtils.lerp(0, -Math.PI * 0.85, f);
      };
    } else if (style === 'trifold') {
      const centerP = makePanelMesh(L, H, cardT, 0, 0, 0, mats.faces.back, mats.innerMat, mats.edgeMat);
      printGroup.add(centerP);
      const leftPiv = new THREE.Group();
      leftPiv.position.set(-L / 2, 0, 0);
      printGroup.add(leftPiv);
      leftPiv.add(makePanelMesh(L, H, cardT, -L / 2, 0, 0, mats.faces.left, mats.innerMat, mats.edgeMat));
      const rightPiv = new THREE.Group();
      rightPiv.position.set(L / 2, 0, 0);
      printGroup.add(rightPiv);
      rightPiv.add(makePanelMesh(L, H, cardT, L / 2, 0, 0, mats.faces.front, mats.innerMat, mats.edgeMat));
      applyState = (foldProgress, lidOpen) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1) * (1 - lidOpen * 0.7);
        leftPiv.rotation.y = f * Math.PI * 0.88;
        rightPiv.rotation.y = -f * Math.PI * 0.92;
      };
    } else if (style === 'tent-card') {
      const fPiv = new THREE.Group();
      fPiv.position.set(0, H / 2, 0);
      printGroup.add(fPiv);
      fPiv.add(makePanelMesh(L, H, cardT, 0, -H / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat));
      const bPiv = new THREE.Group();
      bPiv.position.set(0, H / 2, 0);
      printGroup.add(bPiv);
      bPiv.add(makePanelMesh(L, H, cardT, 0, -H / 2, 0, mats.faces.back, mats.innerMat, mats.edgeMat, true, true));
      applyState = (foldProgress) => {
        const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
        const splay = THREE.MathUtils.lerp(0.05, 0.28, f);
        fPiv.rotation.x = -splay;
        bPiv.rotation.x = splay;
      };
    } else {
      const sheet = makePanelMesh(L, H, cardT, 0, 0, 0, mats.faces.front, mats.faces.back, mats.edgeMat);
      printGroup.add(sheet);
      if (style === 'envelope') {
        const flap = new THREE.Group();
        flap.position.set(0, H / 2, cardT);
        printGroup.add(flap);
        flap.add(makePanelMesh(L * 0.96, H * 0.35, cardT, 0, -(H * 0.35) / 2, 0, mats.solidFaces.front, mats.innerMat, mats.edgeMat));
        applyState = (foldProgress, lidOpen) => {
          const f = THREE.MathUtils.clamp(foldProgress, 0, 1) * (1 - lidOpen * 0.85);
          flap.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.85, 0, f);
        };
      }
    }
  } else {
    const hasHeader = Boolean(template.features.hasHeader);
    const headerH = hasHeader ? Math.max(0.45, H * 0.85) : 0;
    const frontLipH = hasHeader ? Math.max(0.2, H * 0.42) : H;

    const baseGroup = new THREE.Group();
    root.add(baseGroup);

    const basePanel = makePanelMesh(L, W, t, 0, 0, 0, mats.innerMat, mats.faces.bottom, mats.edgeMat);
    basePanel.rotation.x = -Math.PI / 2;
    baseGroup.add(basePanel);

    const frontPivot = new THREE.Group();
    frontPivot.position.set(0, 0, W / 2);
    baseGroup.add(frontPivot);
    frontPivot.add(makePanelMesh(L, frontLipH, t, 0, frontLipH / 2, 0, mats.faces.front, mats.innerMat, mats.edgeMat));

    const rearPivot = new THREE.Group();
    rearPivot.position.set(0, 0, -W / 2);
    baseGroup.add(rearPivot);
    rearPivot.add(makePanelMesh(L, H, t, 0, H / 2, 0, mats.innerMat, mats.faces.back, mats.edgeMat));

    if (hasHeader) {
      const headerMesh = makePanelMesh(
        L,
        headerH,
        t,
        0,
        H + headerH / 2,
        0,
        mats.faces.top,
        mats.faces.back,
        mats.edgeMat
      );
      rearPivot.add(headerMesh);
    }

    const leftPivot = new THREE.Group();
    leftPivot.position.set(-L / 2, 0, 0);
    baseGroup.add(leftPivot);
    const leftMesh = makePanelMesh(W, H, t, 0, H / 2, 0, mats.faces.left, mats.innerMat, mats.edgeMat, true, true);
    leftMesh.rotation.y = Math.PI / 2;
    leftPivot.add(leftMesh);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(L / 2, 0, 0);
    baseGroup.add(rightPivot);
    const rightMesh = makePanelMesh(W, H, t, 0, H / 2, 0, mats.faces.right, mats.innerMat, mats.edgeMat, true, true);
    rightMesh.rotation.y = -Math.PI / 2;
    rightPivot.add(rightMesh);

    applyState = (foldProgress) => {
      const f = THREE.MathUtils.clamp(foldProgress, 0, 1);
      const wallF = THREE.MathUtils.smoothstep(f, 0, 0.85);
      baseGroup.position.set(0, -H * 0.5, 0);
      frontPivot.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      rearPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
      leftPivot.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, wallF);
      rightPivot.rotation.z = THREE.MathUtils.lerp(-Math.PI / 2, 0, wallF);
    };
  }

  track(root);

  return {
    root,
    applyState,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
    },
  };
}
