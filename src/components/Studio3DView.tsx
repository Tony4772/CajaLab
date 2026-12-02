import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Layers,
  Palette,
  Pause,
  PenTool,
  Play,
  Printer,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  ArtworkConfig,
  ArtworkImageLayer,
  ArtworkPresetId,
  BoardMaterialId,
  BoxDimensions,
  BoxFaceId,
  Language,
  PackagingTemplate,
  SurfaceFinishId,
} from '../types/packaging';
import {
  BOARD_MATERIALS,
  PACKAGING_TEMPLATES,
  SURFACE_FINISHES,
} from '../data/packagingCatalog';
import { createBoxTextureSet, preloadArtworkImage } from '../engine/boxTextures';
import { BoxMaterialsBundle, buildBoxFoldRig, FoldRigHandle } from '../engine/boxFoldRig';
import { generateDieline } from '../engine/dielineGenerator';
import { exportDielinePdf } from '../engine/dielineExporter';

interface Studio3DViewProps {
  lang: Language;
  template: PackagingTemplate;
  dimensions: BoxDimensions;
  boardId: BoardMaterialId;
  finishId: SurfaceFinishId;
  artwork: ArtworkConfig;
  onChangeTemplate: (t: PackagingTemplate) => void;
  onChangeDimensions: (d: BoxDimensions) => void;
  onChangeBoard: (b: BoardMaterialId) => void;
  onChangeFinish: (f: SurfaceFinishId) => void;
  onChangeArtwork: (a: ArtworkConfig) => void;
  onOpenDieline: () => void;
}

const ACCENT_SWATCHES = ['#0D9488', '#0F4C5C', '#1D4ED8', '#BE123C', '#B45309', '#18181B'];
const BOARD_COLOR_SWATCHES = [
  { hex: null, labelEs: 'Original', labelEn: 'Default' },
  { hex: '#F8FAFC', labelEs: 'Blanco', labelEn: 'White' },
  { hex: '#C29B6C', labelEs: 'Kraft', labelEn: 'Kraft' },
  { hex: '#18181B', labelEs: 'Negro', labelEn: 'Black' },
  { hex: '#E0F2FE', labelEs: 'Celeste', labelEn: 'Sky' },
  { hex: '#FCE7F3', labelEs: 'Rosa', labelEn: 'Blush' },
  { hex: '#ECFDF5', labelEs: 'Menta', labelEn: 'Mint' },
];

const BOX_FACES: Array<{ id: BoxFaceId; labelEs: string; labelEn: string }> = [
  { id: 'front', labelEs: 'Frente', labelEn: 'Front' },
  { id: 'back', labelEs: 'Trasera', labelEn: 'Back' },
  { id: 'left', labelEs: 'Izq.', labelEn: 'Left' },
  { id: 'right', labelEs: 'Der.', labelEn: 'Right' },
  { id: 'top', labelEs: 'Tapa', labelEn: 'Top' },
  { id: 'bottom', labelEs: 'Base', labelEn: 'Bottom' },
];

const FACE_IDS: BoxFaceId[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];

function normalizeHexInput(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

type CameraPreset = 'iso' | 'front' | 'top' | 'bottom' | 'flat';

function probeSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl2 = probeCanvas.getContext('webgl2');
    if (!gl2) return true;
    const ext = gl2.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl2.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export const Studio3DView: React.FC<Studio3DViewProps> = ({
  lang,
  template,
  dimensions,
  boardId,
  finishId,
  artwork,
  onChangeTemplate,
  onChangeDimensions,
  onChangeBoard,
  onChangeFinish,
  onChangeArtwork,
  onOpenDieline,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [foldTarget, setFoldTarget] = useState(1);
  const [lidTarget, setLidTarget] = useState(0);
  const [isPlayingFold, setIsPlayingFold] = useState(false);
  const [transparentExport, setTransparentExport] = useState(true);
  const [studioBg, setStudioBg] = useState<'light' | 'warm' | 'dark'>('light');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'design' | 'material'>('design');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [activeUploadFace, setActiveUploadFace] = useState<BoxFaceId>('front');
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [colorScope, setColorScope] = useState<'all' | BoxFaceId>('all');

  const effectiveBgHex =
    colorScope === 'all'
      ? artwork.boardColorOverride || BOARD_MATERIALS[boardId].baseHex
      : artwork.faceColors[colorScope] || artwork.boardColorOverride || BOARD_MATERIALS[boardId].baseHex;

  const [bgHexDraft, setBgHexDraft] = useState(effectiveBgHex);
  const [accentHexDraft, setAccentHexDraft] = useState(artwork.accentColor);
  const [textHexDraft, setTextHexDraft] = useState(artwork.textColor || '#0F172A');

  useEffect(() => {
    setBgHexDraft(effectiveBgHex.toUpperCase());
  }, [effectiveBgHex]);

  useEffect(() => {
    setAccentHexDraft(artwork.accentColor.toUpperCase());
  }, [artwork.accentColor]);

  useEffect(() => {
    setTextHexDraft((artwork.textColor || '#0F172A').toUpperCase());
  }, [artwork.textColor]);

  const activeImage = useMemo(
    () =>
      artwork.images.find((img) => img.id === selectedImageId) ||
      artwork.images[artwork.images.length - 1] ||
      null,
    [artwork.images, selectedImageId]
  );

  const dieline = useMemo(() => generateDieline(template, dimensions), [template, dimensions]);

  // Refs synced into Three.js loop
  const stateRef = useRef({
    foldTarget: 1,
    foldCurrent: 1,
    lidTarget: 0,
    lidCurrent: 0,
    isPlayingFold: false,
    playDir: -1,
    cameraTween: null as null | { pos: THREE.Vector3; target: THREE.Vector3 },
  });

  stateRef.current.foldTarget = foldTarget;
  stateRef.current.lidTarget = lidTarget;
  stateRef.current.isPlayingFold = isPlayingFold;

  const threeApiRef = useRef<{
    requestRender: () => void;
    exportPng: (transparent: boolean) => void;
    setCameraPreset: (preset: CameraPreset) => void;
    rebuildRig: () => void;
    updateTextures: () => void;
    updateBg: (bg: 'light' | 'warm' | 'dark') => void;
  } | null>(null);

  // Main Three.js scene initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = probeSoftwareGl();
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EEF2F6');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 80);
    camera.position.set(2.6, 2.0, 3.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.8;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.02;
    controls.maxPolarAngle = Math.PI - 0.02;
    controls.target.set(0, 0, 0);
    controls.update();

    // Environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    // Three-point + underside bounce studio lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#CBD5E1', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFFDF8', 1.65);
    keyLight.position.set(3.8, 5.6, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#E0F2FE', 0.65);
    rimLight.position.set(-4, 2.5, -3.5);
    scene.add(rimLight);

    const bottomBounce = new THREE.DirectionalLight('#F8FAFC', 0.55);
    bottomBounce.position.set(-1.5, -4.5, 2.5);
    scene.add(bottomBounce);

    // Subtle ground contact shadow plane
    const floorGeom = new THREE.PlaneGeometry(16, 16);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.82;
    floor.receiveShadow = true;
    scene.add(floor);

    // Materials bundle (6 physically proportioned per-face materials)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let texSet = createBoxTextureSet(boardId, dimensions, artwork, template, maxAniso);
    const finishInfo = SURFACE_FINISHES[finishId];

    const faceMats = {} as Record<BoxFaceId, THREE.MeshPhysicalMaterial>;
    const solidFaceMats = {} as Record<BoxFaceId, THREE.MeshPhysicalMaterial>;
    for (const f of FACE_IDS) {
      faceMats[f] = new THREE.MeshPhysicalMaterial({
        map: texSet.faces[f],
        bumpMap: texSet.bumpTexture,
        bumpScale: 0.0035,
        roughness: finishInfo.roughness,
        clearcoat: finishInfo.clearcoat,
        clearcoatRoughness: finishInfo.clearcoatRoughness,
        metalness: 0.02,
      });
      solidFaceMats[f] = new THREE.MeshPhysicalMaterial({
        map: texSet.solidFaces[f],
        bumpMap: texSet.bumpTexture,
        bumpScale: 0.0035,
        roughness: finishInfo.roughness,
        clearcoat: finishInfo.clearcoat,
        clearcoatRoughness: finishInfo.clearcoatRoughness,
        metalness: 0.02,
      });
    }

    const mats: BoxMaterialsBundle = {
      faces: faceMats,
      solidFaces: solidFaceMats,
      innerMat: new THREE.MeshPhysicalMaterial({
        map: texSet.innerTexture,
        bumpMap: texSet.bumpTexture,
        bumpScale: 0.005,
        roughness: 0.85,
        metalness: 0.0,
      }),
      edgeMat: new THREE.MeshStandardMaterial({
        map: texSet.edgeTexture,
        roughness: 0.9,
      }),
      acetateMat: new THREE.MeshPhysicalMaterial({
        color: '#E0F2FE',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    };

    let currentRig: FoldRigHandle | null = null;

    const mountRig = (tmpl: PackagingTemplate, dims: BoxDimensions) => {
      if (currentRig) {
        scene.remove(currentRig.root);
        currentRig.dispose();
      }
      currentRig = buildBoxFoldRig(tmpl, dims, mats);
      scene.add(currentRig.root);
      currentRig.applyState(stateRef.current.foldCurrent, stateRef.current.lidCurrent);

      // Update floor height beneath box
      const hMeters = Math.max(0.3, dims.height * 0.01);
      floor.position.y = -(hMeters * 0.52) - 0.02;
    };

    mountRig(template, dimensions);

    // On-demand render & afterDraw pacing
    let rafId = 0;
    let pending = false;
    let disposed = false;
    let lastTime = performance.now();

    const gl2 = renderer.getContext() as WebGL2RenderingContext;
    const canFence = isSoftwareGl && typeof gl2.fenceSync === 'function';

    const afterDraw = (done: () => void) => {
      if (!canFence) {
        done();
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        done();
        return;
      }
      gl2.flush();
      const poll = () => {
        if (disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          setTimeout(poll, 4);
        } else {
          gl2.deleteSync(sync);
          setTimeout(done, 0);
        }
      };
      setTimeout(poll, 0);
    };

    const tick = () => {
      rafId = 0;
      pending = false;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let needsMore = false;
      const st = stateRef.current;

      // Play fold loop if active
      if (st.isPlayingFold) {
        st.foldTarget = THREE.MathUtils.clamp(st.foldTarget + st.playDir * dt * 0.48, 0, 1);
        if (st.foldTarget <= 0.01) st.playDir = 1;
        if (st.foldTarget >= 0.99) st.playDir = -1;
        setFoldTarget(Number(st.foldTarget.toFixed(2)));
        needsMore = true;
      }

      // Smooth damp fold and lid
      const nextFold = THREE.MathUtils.damp(st.foldCurrent, st.foldTarget, 9, dt);
      const nextLid = THREE.MathUtils.damp(st.lidCurrent, st.lidTarget, 9, dt);
      if (Math.abs(nextFold - st.foldTarget) > 0.001 || Math.abs(nextLid - st.lidTarget) > 0.001) {
        needsMore = true;
      }
      st.foldCurrent = Math.abs(nextFold - st.foldTarget) <= 0.001 ? st.foldTarget : nextFold;
      st.lidCurrent = Math.abs(nextLid - st.lidTarget) <= 0.001 ? st.lidTarget : nextLid;

      if (currentRig) {
        currentRig.applyState(st.foldCurrent, st.lidCurrent);
      }

      // Camera preset tween
      if (st.cameraTween) {
        camera.position.lerp(st.cameraTween.pos, 1 - Math.exp(-8 * dt));
        controls.target.lerp(st.cameraTween.target, 1 - Math.exp(-8 * dt));
        if (
          camera.position.distanceTo(st.cameraTween.pos) < 0.01 &&
          controls.target.distanceTo(st.cameraTween.target) < 0.01
        ) {
          camera.position.copy(st.cameraTween.pos);
          controls.target.copy(st.cameraTween.target);
          st.cameraTween = null;
        } else {
          needsMore = true;
        }
      }

      const moved = controls.update();
      if (moved) needsMore = true;

      renderer.render(scene, camera);

      if (needsMore) {
        afterDraw(() => {
          if (!disposed) requestRender();
        });
      }
    };

    const requestRender = () => {
      if (disposed || pending) return;
      pending = true;
      rafId = requestAnimationFrame(tick);
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Expose live imperative bridge to React props
    threeApiRef.current = {
      requestRender,
      rebuildRig: () => {
        mountRig(latestPropsRef.current.template, latestPropsRef.current.dimensions);
        requestRender();
      },
      updateTextures: () => {
        const p = latestPropsRef.current;
        const old = texSet;
        texSet = createBoxTextureSet(p.boardId, p.dimensions, p.artwork, p.template, maxAniso);
        const fin = SURFACE_FINISHES[p.finishId];

        for (const f of FACE_IDS) {
          const m = mats.faces[f];
          m.map = texSet.faces[f];
          m.bumpMap = texSet.bumpTexture;
          m.roughness = fin.roughness;
          m.clearcoat = fin.clearcoat;
          m.clearcoatRoughness = fin.clearcoatRoughness;
          m.needsUpdate = true;

          const sm = mats.solidFaces[f];
          sm.map = texSet.solidFaces[f];
          sm.bumpMap = texSet.bumpTexture;
          sm.roughness = fin.roughness;
          sm.clearcoat = fin.clearcoat;
          sm.clearcoatRoughness = fin.clearcoatRoughness;
          sm.needsUpdate = true;
        }

        mats.innerMat.map = texSet.innerTexture;
        mats.innerMat.bumpMap = texSet.bumpTexture;
        mats.innerMat.needsUpdate = true;

        mats.edgeMat.map = texSet.edgeTexture;
        mats.edgeMat.needsUpdate = true;

        old.dispose();
        requestRender();
      },
      updateBg: (bg) => {
        if (bg === 'dark') scene.background = new THREE.Color('#0F172A');
        else if (bg === 'warm') scene.background = new THREE.Color('#F3EDE4');
        else scene.background = new THREE.Color('#EEF2F6');
        requestRender();
      },
      setCameraPreset: (preset) => {
        const d = latestPropsRef.current.dimensions;
        const span = Math.max(d.length, d.width, d.height) * 0.01;
        const dist = Math.max(2.0, span * 2.15);
        if (preset === 'front') {
          stateRef.current.cameraTween = {
            pos: new THREE.Vector3(0, dist * 0.12, dist),
            target: new THREE.Vector3(0, 0, 0),
          };
        } else if (preset === 'top') {
          stateRef.current.cameraTween = {
            pos: new THREE.Vector3(0, dist * 1.15, dist * 0.25),
            target: new THREE.Vector3(0, 0, 0),
          };
        } else if (preset === 'bottom') {
          stateRef.current.cameraTween = {
            pos: new THREE.Vector3(0, -dist * 1.15, dist * 0.28),
            target: new THREE.Vector3(0, 0, 0),
          };
        } else if (preset === 'flat') {
          setFoldTarget(0);
          stateRef.current.cameraTween = {
            pos: new THREE.Vector3(0, dist * 1.35, dist * 0.55),
            target: new THREE.Vector3(0, 0, 0),
          };
        } else {
          stateRef.current.cameraTween = {
            pos: new THREE.Vector3(dist * 0.78, dist * 0.58, dist * 0.92),
            target: new THREE.Vector3(0, 0, 0),
          };
        }
        requestRender();
      },
      exportPng: (transparent) => {
        const prevBg = scene.background;
        const prevFloor = floor.visible;
        if (transparent) {
          scene.background = null;
          floor.visible = false;
        }
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        scene.background = prevBg;
        floor.visible = prevFloor;
        renderer.render(scene, camera);

        const a = document.createElement('a');
        a.href = dataUrl;
        const p = latestPropsRef.current;
        a.download = `CajaLab-Mockup3D-${p.template.id}-${p.dimensions.length}x${p.dimensions.width}x${p.dimensions.height}mm.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      },
    };

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      if (currentRig) currentRig.dispose();
      texSet.dispose();
      for (const f of FACE_IDS) {
        mats.faces[f].dispose();
        mats.solidFaces[f].dispose();
      }
      mats.innerMat.dispose();
      mats.edgeMat.dispose();
      mats.acetateMat.dispose();
      floorGeom.dispose();
      floorMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      threeApiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const latestPropsRef = useRef({ template, dimensions, boardId, finishId, artwork });
  latestPropsRef.current = { template, dimensions, boardId, finishId, artwork };

  // Trigger geometry rebuild when template or dimensions change
  useEffect(() => {
    threeApiRef.current?.rebuildRig();
  }, [template, dimensions]);

  // Trigger texture/material update when board, finish, artwork, dimensions, or template changes
  useEffect(() => {
    let cancelled = false;
    if (artwork.images.length > 0) {
      Promise.all(
        artwork.images.map((layer) => preloadArtworkImage(layer.url).catch(() => null))
      ).then(() => {
        if (!cancelled) threeApiRef.current?.updateTextures();
      });
    } else {
      threeApiRef.current?.updateTextures();
    }
    return () => {
      cancelled = true;
    };
  }, [boardId, finishId, artwork, template, dimensions]);

  useEffect(() => {
    threeApiRef.current?.updateBg(studioBg);
  }, [studioBg]);

  useEffect(() => {
    threeApiRef.current?.requestRender();
  }, [foldTarget, lidTarget, isPlayingFold]);

  const [uploadError, setUploadError] = useState<string | null>(null);

  const readFileAsLayerUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const isSvg = file.type.includes('svg') || file.name.toLowerCase().endsWith('.svg');
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Invalid file'));
          return;
        }
        const url = isSvg
          ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(reader.result)}`
          : reader.result;
        preloadArtworkImage(url)
          .then(() => resolve(url))
          .catch(reject);
      };
      reader.onerror = () => reject(new Error('Read failed'));
      if (isSvg) reader.readAsText(file);
      else reader.readAsDataURL(file);
    });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadError(null);

    const newLayers: ArtworkImageLayer[] = [];
    for (const file of files) {
      try {
        const url = await readFileAsLayerUrl(file);
        newLayers.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          url,
          face: activeUploadFace,
          fitMode: 'fit',
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
        });
      } catch {
        setUploadError(
          lang === 'es'
            ? `No se pudo procesar "${file.name}". Prueba en PNG o SVG plano.`
            : `Could not decode "${file.name}". Try PNG or plain SVG.`
        );
      }
    }

    if (newLayers.length > 0) {
      const updated = [...artwork.images, ...newLayers];
      setSelectedImageId(newLayers[newLayers.length - 1].id);
      onChangeArtwork({
        ...artwork,
        images: updated,
      });
    }

    e.target.value = '';
  };

  const updateImageLayer = (id: string, patch: Partial<ArtworkImageLayer>) => {
    onChangeArtwork({
      ...artwork,
      images: artwork.images.map((img) => (img.id === id ? { ...img, ...patch } : img)),
    });
  };

  const removeImageLayer = (id: string) => {
    const remaining = artwork.images.filter((img) => img.id !== id);
    if (selectedImageId === id) {
      setSelectedImageId(remaining[remaining.length - 1]?.id || null);
    }
    onChangeArtwork({
      ...artwork,
      images: remaining,
    });
  };

  const applyPreset = (preset: ArtworkPresetId) => {
    const defaults: Record<
      ArtworkPresetId,
      { brandTitle: string; subtitle: string; accentColor: string }
    > = {
      none: { brandTitle: '', subtitle: '', accentColor: '#0D9488' },
      botanica: {
        brandTitle: 'BOTANICA',
        subtitle: 'SÉRUM HIDRATANTE · 50 ML',
        accentColor: '#0D9488',
      },
      'roast-coffee': {
        brandTitle: 'SIERRA ROAST',
        subtitle: 'ORIGEN ÚNICO · 250G',
        accentColor: '#9A3412',
      },
      'lumen-tech': {
        brandTitle: 'LUMEN X1',
        subtitle: 'MÓDULO AUDIO PRO',
        accentColor: '#1D4ED8',
      },
      'cala-studio': {
        brandTitle: 'CALA STUDIO',
        subtitle: 'EDICIÓN LIMITADA',
        accentColor: '#0F4C5C',
      },
      custom: {
        brandTitle: artwork.brandTitle,
        subtitle: artwork.subtitle,
        accentColor: artwork.accentColor,
      },
    };
    const d = defaults[preset];
    onChangeArtwork({
      ...artwork,
      preset,
      brandTitle: d.brandTitle,
      subtitle: d.subtitle,
      accentColor: d.accentColor,
    });
  };

  const applyBgHex = (hex: string | null) => {
    if (colorScope === 'all') {
      onChangeArtwork({ ...artwork, boardColorOverride: hex });
    } else {
      const nextFaces = { ...artwork.faceColors };
      if (hex === null) delete nextFaces[colorScope];
      else nextFaces[colorScope] = hex;
      onChangeArtwork({ ...artwork, faceColors: nextFaces });
    }
  };

  return (
    <div className="relative h-[calc(100vh-64px)] min-h-[600px] w-full overflow-hidden bg-[#EEF2F6]">
      {/* Isolated WebGL Viewport */}
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/90 p-6 text-center">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">
              {lang === 'es' ? 'Contexto 3D pausado temporalmente.' : '3D WebGL context paused.'}
            </p>
            <button
              type="button"
              onClick={() => threeApiRef.current?.requestRender()}
              className="mt-2 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white"
            >
              {lang === 'es' ? 'Reactivar vista 3D' : 'Restore 3D view'}
            </button>
          </div>
        </div>
      )}

      {/* Top-right compact Studio Background & Dieline shortcut */}
      <div className="absolute top-4 right-4 z-20 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5 shadow-sm">
          {(['light', 'warm', 'dark'] as const).map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setStudioBg(bg)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                studioBg === bg ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {bg === 'light'
                ? lang === 'es'
                  ? 'Estudio'
                  : 'Studio'
                : bg === 'warm'
                ? lang === 'es'
                  ? 'Cálido'
                  : 'Warm'
                : lang === 'es'
                ? 'Oscuro'
                : 'Dark'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenDieline}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-sm hover:border-[#0D9488]"
        >
          <PenTool className="h-3.5 w-3.5 text-[#0D9488]" />
          <span>{lang === 'es' ? 'Ver Troquel 1:1' : 'View 1:1 Dieline'}</span>
        </button>
      </div>

      {/* Top-left Collapsible Design & Materials Drawer (leaves center 3D canvas open!) */}
      <div className="absolute top-4 left-4 z-20 w-[300px] max-w-[calc(100vw-2rem)]">
        <div className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-md">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="flex w-full items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left"
          >
            <div className="min-w-0">
              <p className="truncate font-mono-num text-[10px] font-bold text-[#0D9488]">
                {template.code} · {dimensions.length}×{dimensions.width}×{dimensions.height} mm
              </p>
              <p className="truncate text-xs font-bold text-[#0F172A]">
                {lang === 'es' ? 'Área de diseño y materiales' : 'Design & Materials Studio'}
              </p>
            </div>
            {drawerOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" />
            )}
          </button>

          {drawerOpen && (
            <div className="max-h-[calc(100vh-220px)] overflow-y-auto p-3.5 space-y-3.5">
              {/* Sub-tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setDrawerTab('design')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold ${
                    drawerTab === 'design' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  <Palette className="h-3.5 w-3.5 text-[#0D9488]" />
                  <span>{lang === 'es' ? 'Gráficos y Color' : 'Artwork & Color'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('material')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold ${
                    drawerTab === 'material' ? 'bg-white text-[#0F172A] shadow-2xs' : 'text-[#64748B]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 text-[#0F4C5C]" />
                  <span>{lang === 'es' ? 'Cartón y Medida' : 'Board & Size'}</span>
                </button>
              </div>

              {drawerTab === 'design' ? (
                <div className="space-y-3 text-xs">
                  {/* Artwork Presets */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      {lang === 'es' ? 'Plantillas de diseño' : 'Design Presets'}
                    </label>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'none', labelEs: 'Sin arte', labelEn: 'Blank' },
                          { id: 'cala-studio', labelEs: 'Cala', labelEn: 'Cala' },
                          { id: 'botanica', labelEs: 'Botánica', labelEn: 'Botanica' },
                          { id: 'roast-coffee', labelEs: 'Café', labelEn: 'Coffee' },
                          { id: 'lumen-tech', labelEs: 'Tech', labelEn: 'Tech' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPreset(p.id)}
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                            artwork.preset === p.id
                              ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0F4C5C]'
                              : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {lang === 'es' ? p.labelEs : p.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Upload Multiple Custom Images / Logos with Face, Fit/Fill & True Aspect Ratio */}
                  <div className="space-y-2 border-t border-[#F1F5F9] pt-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-[#64748B]">
                        {lang === 'es' ? 'Imágenes y logotipos (multi-cara)' : 'Images & Logos (multi-face)'}
                      </label>
                      <span className="font-mono-num text-[10px] font-semibold text-[#0D9488]">
                        {artwork.images.length} {lang === 'es' ? 'capas' : 'layers'}
                      </span>
                    </div>

                    {/* Default face for next upload */}
                    <div className="grid grid-cols-6 gap-1">
                      {BOX_FACES.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setActiveUploadFace(f.id)}
                          className={`rounded border py-1 text-[10px] font-semibold transition-colors ${
                            activeUploadFace === f.id
                              ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                              : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {lang === 'es' ? f.labelEs : f.labelEn}
                        </button>
                      ))}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#0D9488] bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#CCFBF1]/60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'es'
                          ? `Añadir imagen(es) en ${BOX_FACES.find((x) => x.id === activeUploadFace)?.labelEs}`
                          : `Add image(s) to ${BOX_FACES.find((x) => x.id === activeUploadFace)?.labelEn}`}
                      </span>
                    </button>

                    {uploadError && (
                      <p className="text-[11px] font-medium text-red-600">{uploadError}</p>
                    )}

                    {/* Uploaded Image Layers List */}
                    {artwork.images.length > 0 && (
                      <div className="space-y-1">
                        {artwork.images.map((layer) => {
                          const isSelected = activeImage?.id === layer.id;
                          const faceLabel = BOX_FACES.find((f) => f.id === layer.face);
                          return (
                            <div
                              key={layer.id}
                              onClick={() => setSelectedImageId(layer.id)}
                              className={`flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 transition-colors ${
                                isSelected
                                  ? 'border-[#0D9488] bg-[#F0FDFA]'
                                  : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <img
                                src={layer.url}
                                alt={layer.name}
                                className="h-7 w-7 shrink-0 rounded border border-[#CBD5E1] bg-white object-contain p-0.5"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[11px] font-semibold text-[#0F172A]">
                                  {layer.name}
                                </p>
                                <p className="text-[10px] text-[#64748B]">
                                  {lang === 'es' ? faceLabel?.labelEs : faceLabel?.labelEn} ·{' '}
                                  {layer.fitMode === 'fill' ? 'Fill' : 'Fit'} · {Math.round(layer.scale * 100)}%
                                  {layer.rotation ? ` · ${layer.rotation}°` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeImageLayer(layer.id);
                                }}
                                className="rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                                title={lang === 'es' ? 'Eliminar imagen' : 'Remove image'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Selected Image Layer Controls: Face, Fit/Fill, Scale, Rotation, Offset */}
                    {activeImage && (
                      <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#0F172A]">
                            {lang === 'es' ? 'Ajustes de capa' : 'Layer settings'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateImageLayer(activeImage.id, {
                                scale: 1,
                                offsetX: 0,
                                offsetY: 0,
                                rotation: 0,
                              })
                            }
                            className="text-[10px] font-semibold text-[#0D9488] hover:underline"
                          >
                            {lang === 'es' ? 'Centrar' : 'Center'}
                          </button>
                        </div>

                        {/* Face selector for selected image */}
                        <div>
                          <span className="block text-[10px] font-semibold text-[#64748B]">
                            {lang === 'es' ? 'Cara de la caja' : 'Box Face'}
                          </span>
                          <div className="mt-1 grid grid-cols-6 gap-1">
                            {BOX_FACES.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => updateImageLayer(activeImage.id, { face: f.id })}
                                className={`rounded border py-1 text-[10px] font-semibold ${
                                  activeImage.face === f.id
                                    ? 'border-[#0D9488] bg-[#0D9488] text-white'
                                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                                }`}
                              >
                                {lang === 'es' ? f.labelEs : f.labelEn}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Fit vs Fill */}
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-[#64748B]">
                            {lang === 'es' ? 'Modo de ajuste' : 'Fit mode'}
                          </span>
                          <div className="flex rounded-md border border-[#CBD5E1] bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateImageLayer(activeImage.id, { fitMode: 'fit', scale: 1, offsetX: 0, offsetY: 0 })
                              }
                              className={`rounded px-2.5 py-0.5 text-[10px] font-bold ${
                                activeImage.fitMode === 'fit'
                                  ? 'bg-[#0F172A] text-white'
                                  : 'text-[#475569]'
                              }`}
                            >
                              Fit ({lang === 'es' ? 'Ajustar' : 'Contain'})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateImageLayer(activeImage.id, { fitMode: 'fill', scale: 1, offsetX: 0, offsetY: 0 })
                              }
                              className={`rounded px-2.5 py-0.5 text-[10px] font-bold ${
                                activeImage.fitMode === 'fill'
                                  ? 'bg-[#0F172A] text-white'
                                  : 'text-[#475569]'
                              }`}
                            >
                              Fill ({lang === 'es' ? 'Llenar' : 'Cover'})
                            </button>
                          </div>
                        </div>

                        {/* Scale */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] text-[#475569]">
                            <span>{lang === 'es' ? 'Escala proporcional' : 'Proportional scale'}</span>
                            <span className="font-mono-num font-semibold">
                              {Math.round(activeImage.scale * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={2.2}
                            step={0.05}
                            value={activeImage.scale}
                            onChange={(e) =>
                              updateImageLayer(activeImage.id, { scale: Number(e.target.value) })
                            }
                            className="w-full accent-[#0D9488]"
                          />
                        </div>

                        {/* Rotation */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] text-[#475569]">
                            <span>{lang === 'es' ? 'Rotación de imagen' : 'Image rotation'}</span>
                            <span className="font-mono-num font-semibold">{activeImage.rotation}°</span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={activeImage.rotation}
                            onChange={(e) =>
                              updateImageLayer(activeImage.id, { rotation: Number(e.target.value) })
                            }
                            className="w-full accent-[#0D9488]"
                          />
                          <div className="mt-1 grid grid-cols-4 gap-1">
                            {[-90, 0, 90, 180].map((deg) => (
                              <button
                                key={deg}
                                type="button"
                                onClick={() => updateImageLayer(activeImage.id, { rotation: deg })}
                                className={`rounded border py-0.5 font-mono-num text-[10px] font-semibold ${
                                  activeImage.rotation === deg
                                    ? 'border-[#0D9488] bg-[#0D9488] text-white'
                                    : 'border-[#CBD5E1] bg-white text-[#475569]'
                                }`}
                              >
                                {deg}°
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Offset X / Y */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-[#64748B]">Pos X</span>
                            <input
                              type="range"
                              min={-0.9}
                              max={0.9}
                              step={0.05}
                              value={activeImage.offsetX}
                              onChange={(e) =>
                                updateImageLayer(activeImage.id, { offsetX: Number(e.target.value) })
                              }
                              className="w-full accent-[#0D9488]"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#64748B]">Pos Y</span>
                            <input
                              type="range"
                              min={-0.9}
                              max={0.9}
                              step={0.05}
                              value={activeImage.offsetY}
                              onChange={(e) =>
                                updateImageLayer(activeImage.id, { offsetY: Number(e.target.value) })
                              }
                              className="w-full accent-[#0D9488]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Brand Texts + Text Face + Text Hex Color */}
                  <div className="space-y-2 border-t border-[#F1F5F9] pt-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B]">
                        {lang === 'es' ? 'Texto principal (Marca)' : 'Brand Title Text'}
                      </label>
                      <input
                        type="text"
                        value={artwork.brandTitle}
                        onChange={(e) =>
                          onChangeArtwork({
                            ...artwork,
                            preset: artwork.preset === 'none' ? 'cala-studio' : artwork.preset,
                            brandTitle: e.target.value,
                          })
                        }
                        placeholder="CAJALAB"
                        className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B]">
                        {lang === 'es' ? 'Subtítulo / Etiqueta' : 'Subtitle / Tagline'}
                      </label>
                      <input
                        type="text"
                        value={artwork.subtitle}
                        onChange={(e) =>
                          onChangeArtwork({
                            ...artwork,
                            preset: artwork.preset === 'none' ? 'cala-studio' : artwork.preset,
                            subtitle: e.target.value,
                          })
                        }
                        placeholder="EDICIÓN ESPECIAL"
                        className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <div>
                        <label className="block text-[10px] font-semibold text-[#64748B]">
                          {lang === 'es' ? 'Cara del texto' : 'Text face'}
                        </label>
                        <select
                          value={artwork.textFace}
                          onChange={(e) =>
                            onChangeArtwork({ ...artwork, textFace: e.target.value as BoxFaceId })
                          }
                          className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#0F172A]"
                        >
                          {BOX_FACES.map((f) => (
                            <option key={f.id} value={f.id}>
                              {lang === 'es' ? f.labelEs : f.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-semibold text-[#64748B]">
                            {lang === 'es' ? 'Color texto' : 'Text hex'}
                          </label>
                          {artwork.textColor && (
                            <button
                              type="button"
                              onClick={() => onChangeArtwork({ ...artwork, textColor: null })}
                              className="text-[10px] text-[#0D9488] hover:underline"
                            >
                              Auto
                            </button>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <input
                            type="color"
                            value={artwork.textColor || '#0F172A'}
                            onChange={(e) =>
                              onChangeArtwork({
                                ...artwork,
                                textColor: e.target.value.toUpperCase(),
                              })
                            }
                            className="h-7 w-7 shrink-0 cursor-pointer rounded border border-[#CBD5E1] bg-transparent p-0"
                          />
                          <input
                            type="text"
                            maxLength={7}
                            value={textHexDraft}
                            onChange={(e) => {
                              setTextHexDraft(e.target.value.toUpperCase());
                              const parsed = normalizeHexInput(e.target.value);
                              if (parsed) onChangeArtwork({ ...artwork, textColor: parsed });
                            }}
                            placeholder="#0F172A"
                            className="w-full rounded-md border border-[#CBD5E1] px-1.5 py-1 font-mono-num text-[11px] font-semibold uppercase text-[#0F172A]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Text rotation */}
                    <div className="pt-0.5">
                      <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                        <span className="font-semibold">
                          {lang === 'es' ? 'Rotación del texto' : 'Text rotation'}
                        </span>
                        <span className="font-mono-num font-semibold text-[#0F172A]">
                          {artwork.textRotation}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={artwork.textRotation}
                        onChange={(e) =>
                          onChangeArtwork({ ...artwork, textRotation: Number(e.target.value) })
                        }
                        className="w-full accent-[#0D9488]"
                      />
                      <div className="mt-1 grid grid-cols-4 gap-1">
                        {[-90, 0, 90, 180].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => onChangeArtwork({ ...artwork, textRotation: deg })}
                            className={`rounded border py-0.5 font-mono-num text-[10px] font-semibold ${
                              artwork.textRotation === deg
                                ? 'border-[#0D9488] bg-[#0D9488] text-white'
                                : 'border-[#CBD5E1] bg-white text-[#475569]'
                            }`}
                          >
                            {deg}°
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Hexadecimal Colors: Global or Per-Face Background & Graphic Accent */}
                  <div className="space-y-2.5 border-t border-[#F1F5F9] pt-2.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-[#64748B]">
                          {lang === 'es' ? 'Color de fondo (#HEX)' : 'Background Color (#HEX)'}
                        </label>
                        {(colorScope === 'all'
                          ? artwork.boardColorOverride
                          : artwork.faceColors[colorScope]) && (
                          <button
                            type="button"
                            onClick={() => applyBgHex(null)}
                            className="text-[10px] font-semibold text-[#0D9488] hover:underline"
                          >
                            {lang === 'es' ? 'Restaurar' : 'Reset'}
                          </button>
                        )}
                      </div>

                      {/* Scope selector: All box vs specific face */}
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setColorScope('all')}
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                            colorScope === 'all'
                              ? 'border-[#0F172A] bg-[#0F172A] text-white'
                              : 'border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          {lang === 'es' ? 'Toda la caja' : 'Whole box'}
                        </button>
                        {BOX_FACES.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setColorScope(f.id)}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              colorScope === f.id
                                ? 'border-[#0D9488] bg-[#0D9488] text-white'
                                : artwork.faceColors[f.id]
                                ? 'border-[#0D9488]/50 bg-[#F0FDFA] text-[#0F4C5C]'
                                : 'border-[#E2E8F0] text-[#475569]'
                            }`}
                          >
                            {lang === 'es' ? f.labelEs : f.labelEn}
                          </button>
                        ))}
                      </div>

                      {/* Swatches + Color Picker + Hex Input */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {BOARD_COLOR_SWATCHES.map((sw) => {
                          const currentVal =
                            colorScope === 'all'
                              ? artwork.boardColorOverride
                              : artwork.faceColors[colorScope] ?? null;
                          const active = currentVal === sw.hex;
                          return (
                            <button
                              key={String(sw.hex)}
                              type="button"
                              onClick={() => applyBgHex(sw.hex)}
                              title={lang === 'es' ? sw.labelEs : sw.labelEn}
                              className={`h-6 w-6 rounded-md border transition-transform ${
                                active ? 'scale-110 ring-2 ring-[#0D9488]' : 'border-[#CBD5E1]'
                              }`}
                              style={{
                                backgroundColor: sw.hex || BOARD_MATERIALS[boardId].baseHex,
                              }}
                            />
                          );
                        })}
                      </div>

                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          type="color"
                          value={effectiveBgHex}
                          onChange={(e) => applyBgHex(e.target.value.toUpperCase())}
                          className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-[#CBD5E1] bg-transparent p-0"
                          title={lang === 'es' ? 'Selector de color' : 'Color picker'}
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={bgHexDraft}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setBgHexDraft(val);
                            const parsed = normalizeHexInput(val);
                            if (parsed) applyBgHex(parsed);
                          }}
                          placeholder="#FFFFFF"
                          className="flex-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold uppercase text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#64748B]">
                        {lang === 'es' ? 'Color de acento (#HEX)' : 'Accent Color (#HEX)'}
                      </label>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onChangeArtwork({ ...artwork, accentColor: hex })}
                            className={`h-6 w-6 rounded-md border ${
                              artwork.accentColor.toUpperCase() === hex.toUpperCase()
                                ? 'scale-110 ring-2 ring-[#0F172A]'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          type="color"
                          value={artwork.accentColor}
                          onChange={(e) =>
                            onChangeArtwork({
                              ...artwork,
                              accentColor: e.target.value.toUpperCase(),
                            })
                          }
                          className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-[#CBD5E1] bg-transparent p-0"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={accentHexDraft}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setAccentHexDraft(val);
                            const parsed = normalizeHexInput(val);
                            if (parsed) onChangeArtwork({ ...artwork, accentColor: parsed });
                          }}
                          placeholder="#0D9488"
                          className="flex-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold uppercase text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[#64748B]">
                        {lang === 'es' ? 'Cobertura de plantilla' : 'Preset coverage'}
                      </span>
                      <div className="flex rounded-md border border-[#CBD5E1] p-0.5">
                        <button
                          type="button"
                          onClick={() => onChangeArtwork({ ...artwork, wrapMode: 'front' })}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            artwork.wrapMode === 'front' ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                          }`}
                        >
                          {lang === 'es' ? '1 cara' : '1 face'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeArtwork({ ...artwork, wrapMode: 'front-back' })}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            artwork.wrapMode === 'front-back' ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                          }`}
                        >
                          {lang === 'es' ? '2 caras' : '2 faces'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeArtwork({ ...artwork, wrapMode: 'all-panels' })}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            artwork.wrapMode === 'all-panels'
                              ? 'bg-[#0F172A] text-white'
                              : 'text-[#475569]'
                          }`}
                        >
                          {lang === 'es' ? 'Todas' : 'All'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {/* Structure quick switcher */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      {lang === 'es' ? 'Estructura' : 'Structure'}
                    </label>
                    <select
                      value={template.id}
                      onChange={(e) => {
                        const found = PACKAGING_TEMPLATES.find((t) => t.id === e.target.value);
                        if (found) onChangeTemplate(found);
                      }}
                      className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                    >
                      {PACKAGING_TEMPLATES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} — {t.name[lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick L x W x H */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-[#64748B]">
                        {lang === 'es' ? 'Medidas (L × W × H mm)' : 'Dimensions (L × W × H mm)'}
                      </label>
                      <button
                        type="button"
                        onClick={() => onChangeDimensions({ ...template.defaultDimensions })}
                        className="text-[11px] text-[#0D9488] hover:underline"
                      >
                        <RotateCcw className="inline h-3 w-3 mr-0.5" />
                        Reset
                      </button>
                    </div>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        value={Math.round(dimensions.length)}
                        onChange={(e) =>
                          onChangeDimensions({
                            ...dimensions,
                            length: Math.max(20, Math.min(1000, Number(e.target.value) || 20)),
                          })
                        }
                        className="rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono-num text-xs font-semibold"
                      />
                      <input
                        type="number"
                        value={Math.round(dimensions.width)}
                        onChange={(e) =>
                          onChangeDimensions({
                            ...dimensions,
                            width: Math.max(15, Math.min(1000, Number(e.target.value) || 15)),
                          })
                        }
                        className="rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono-num text-xs font-semibold"
                      />
                      <input
                        type="number"
                        value={Math.round(dimensions.height)}
                        onChange={(e) =>
                          onChangeDimensions({
                            ...dimensions,
                            height: Math.max(15, Math.min(1000, Number(e.target.value) || 15)),
                          })
                        }
                        className="rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono-num text-xs font-semibold"
                      />
                    </div>
                  </div>

                  {/* Board Stock */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      {lang === 'es' ? 'Material / Cartón' : 'Board Substrate'}
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(Object.keys(BOARD_MATERIALS) as BoardMaterialId[]).map((id) => {
                        const b = BOARD_MATERIALS[id];
                        const active = boardId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onChangeBoard(id)}
                            className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                              active
                                ? 'border-[#0D9488] bg-[#0D9488]/10'
                                : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span
                              className="h-4 w-4 shrink-0 rounded border border-[#CBD5E1]"
                              style={{ backgroundColor: b.baseHex }}
                            />
                            <span className="line-clamp-2 text-[10px] font-semibold leading-tight text-[#0F172A]">
                              {b.name[lang]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Surface Finish */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      {lang === 'es' ? 'Acabado superficial' : 'Surface Finish'}
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(Object.keys(SURFACE_FINISHES) as SurfaceFinishId[]).map((id) => {
                        const f = SURFACE_FINISHES[id];
                        const active = finishId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onChangeFinish(id)}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                              active
                                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            {f.name[lang]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Collapsible Control Dock (Fold Animation, Lid Open, Camera, PNG & PDF 1:1 Export) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
        <div className="pointer-events-auto flex flex-col items-center rounded-2xl border border-[#CBD5E1] bg-white px-4 py-2.5 shadow-lg">
          <div className="flex w-full items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-3.5 w-3.5 text-[#0D9488]" />
              <span className="text-[11px] font-bold text-[#0F172A]">
                {lang === 'es' ? 'Controles 3D y Exportación' : '3D Controls & Export'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              title={dockCollapsed ? 'Expandir' : 'Contraer'}
            >
              {dockCollapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>

          {!dockCollapsed && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-4 border-t border-[#F1F5F9] pt-2.5">
              {/* Fold Slider & Play */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlayingFold((p) => !p)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0D9488] text-white hover:bg-[#0F766E]"
                  title={lang === 'es' ? 'Animar plegado' : 'Animate fold'}
                >
                  {isPlayingFold ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <div className="w-28">
                  <div className="flex justify-between text-[10px] font-semibold text-[#475569]">
                    <span>{lang === 'es' ? 'Plegado' : 'Fold'}</span>
                    <span className="font-mono-num">{Math.round(foldTarget * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={foldTarget}
                    onChange={(e) => {
                      setIsPlayingFold(false);
                      setFoldTarget(Number(e.target.value));
                    }}
                    className="w-full accent-[#0D9488]"
                  />
                </div>
              </div>

              {/* Lid Open Slider */}
              <div className="w-24">
                <div className="flex justify-between text-[10px] font-semibold text-[#475569]">
                  <span>{lang === 'es' ? 'Tapa' : 'Lid'}</span>
                  <span className="font-mono-num">{Math.round(lidTarget * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={lidTarget}
                  onChange={(e) => setLidTarget(Number(e.target.value))}
                  className="w-full accent-[#0F4C5C]"
                />
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
                {(
                  [
                    { id: 'iso', labelEs: '3/4', labelEn: '3/4' },
                    { id: 'front', labelEs: 'Frente', labelEn: 'Front' },
                    { id: 'top', labelEs: 'Sup.', labelEn: 'Top' },
                    { id: 'bottom', labelEs: 'Base', labelEn: 'Bottom' },
                    { id: 'flat', labelEs: 'Pliego', labelEn: 'Flat' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => threeApiRef.current?.setCameraPreset(c.id)}
                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#334155] hover:bg-white hover:text-[#0F172A]"
                  >
                    {lang === 'es' ? c.labelEs : c.labelEn}
                  </button>
                ))}
              </div>

              {/* PNG Export & 1:1 Print PDF Export */}
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#475569]">
                  <input
                    type="checkbox"
                    checked={transparentExport}
                    onChange={(e) => setTransparentExport(e.target.checked)}
                    className="rounded border-[#CBD5E1] accent-[#0D9488]"
                  />
                  <span>{lang === 'es' ? 'PNG transp.' : 'Transp. PNG'}</span>
                </label>

                <button
                  type="button"
                  onClick={() => threeApiRef.current?.exportPng(transparentExport)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{lang === 'es' ? 'PNG 3D' : '3D PNG'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    exportDielinePdf(template, dimensions, dieline, 'scale-1-1', {
                      boardId,
                      finishId,
                      artwork,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F766E]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{lang === 'es' ? 'PDF 1:1' : '1:1 PDF'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
