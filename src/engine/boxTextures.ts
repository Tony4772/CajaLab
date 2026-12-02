import * as THREE from 'three';
import {
  ArtworkConfig,
  BoardMaterialId,
  BoxDimensions,
  BoxFaceId,
  GeneratedDieline,
  PackagingTemplate,
} from '../types/packaging';
import { BOARD_MATERIALS } from '../data/packagingCatalog';

export interface BoxTextureSet {
  faces: Record<BoxFaceId, THREE.CanvasTexture>;
  solidFaces: Record<BoxFaceId, THREE.CanvasTexture>;
  innerTexture: THREE.CanvasTexture;
  edgeTexture: THREE.CanvasTexture;
  bumpTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function drawPaperNoise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
  isKraft: boolean
) {
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const count = Math.floor((w * h) / 64);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const alpha = rand() * intensity;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(20,15,10,${alpha})`;
    ctx.fillRect(x, y, isKraft ? 1.5 + rand() * 3 : 1.2, 1.2);
  }

  if (isKraft) {
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 360; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 6 + rand() * 16;
      const angle = rand() * Math.PI * 2;
      ctx.strokeStyle =
        rand() > 0.45 ? 'rgba(92, 60, 28, 0.14)' : 'rgba(245, 224, 192, 0.11)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }
  }
}

function createBaseCanvas(
  w: number,
  h: number,
  hexColor: string,
  isKraft: boolean,
  noiseIntensity: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, w, h);
  drawPaperNoise(ctx, w, h, noiseIntensity, isKraft);
  return canvas;
}

function createCorrugatedEdgeCanvas(edgeHex: string): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = edgeHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(20, 12, 5, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 0; x <= size; x += 8) {
    const y = size * 0.5 + Math.sin((x / size) * Math.PI * 16) * (size * 0.26);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  return canvas;
}

function createBumpCanvas(isKraft: boolean): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  drawPaperNoise(ctx, size, size, isKraft ? 0.14 : 0.04, isKraft);
  return canvas;
}

const rasterizedImageCache = new Map<string, HTMLCanvasElement>();

function normalizeSvgMarkup(svgRaw: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgRaw, 'image/svg+xml');
    const svgEl = doc.documentElement;
    if (!svgEl || svgEl.nodeName.toLowerCase() !== 'svg') {
      return svgRaw;
    }

    if (!svgEl.getAttribute('xmlns')) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const viewBox = svgEl.getAttribute('viewBox');
    let vbW = 512;
    let vbH = 512;
    if (viewBox) {
      const parts = viewBox
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        vbW = parts[2];
        vbH = parts[3];
      }
    } else {
      const rawW = parseFloat(svgEl.getAttribute('width') || '');
      const rawH = parseFloat(svgEl.getAttribute('height') || '');
      if (rawW > 0 && rawH > 0) {
        vbW = rawW;
        vbH = rawH;
        svgEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
      } else {
        svgEl.setAttribute('viewBox', '0 0 512 512');
      }
    }

    const maxOut = 1280;
    const targetW = vbW >= vbH ? maxOut : Math.max(128, Math.round((maxOut * vbW) / vbH));
    const targetH = vbH > vbW ? maxOut : Math.max(128, Math.round((maxOut * vbH) / vbW));
    svgEl.setAttribute('width', `${targetW}`);
    svgEl.setAttribute('height', `${targetH}`);

    return new XMLSerializer().serializeToString(svgEl);
  } catch {
    return svgRaw;
  }
}

function decodeDataUrlSvg(dataUrl: string): string | null {
  if (!dataUrl.startsWith('data:image/svg+xml')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  try {
    if (header.includes(';base64')) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(body);
  } catch {
    return null;
  }
}

export function preloadArtworkImage(url: string): Promise<HTMLCanvasElement> {
  if (rasterizedImageCache.has(url)) {
    return Promise.resolve(rasterizedImageCache.get(url)!);
  }

  return new Promise((resolve, reject) => {
    let resolvedUrl = url;
    let revokeBlobUrl: string | null = null;

    const svgText = decodeDataUrlSvg(url);
    if (svgText !== null) {
      const normalized = normalizeSvgMarkup(svgText);
      const blob = new Blob([normalized], { type: 'image/svg+xml;charset=utf-8' });
      resolvedUrl = URL.createObjectURL(blob);
      revokeBlobUrl = resolvedUrl;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    const finish = () => {
      const natW = img.naturalWidth || img.width || 512;
      const natH = img.naturalHeight || img.height || 512;
      const maxDim = 1280;
      const scale = Math.min(maxDim / Math.max(1, natW), maxDim / Math.max(1, natH), 4);
      const outW = Math.max(64, Math.round(natW * scale));
      const outH = Math.max(64, Math.round(natH * scale));

      const off = document.createElement('canvas');
      off.width = outW;
      off.height = outH;
      const offCtx = off.getContext('2d');
      if (offCtx) {
        offCtx.drawImage(img, 0, 0, outW, outH);
      }

      if (revokeBlobUrl) URL.revokeObjectURL(revokeBlobUrl);
      rasterizedImageCache.set(url, off);
      resolve(off);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };

    img.onerror = (err) => {
      if (revokeBlobUrl) URL.revokeObjectURL(revokeBlobUrl);
      reject(err);
    };

    img.src = resolvedUrl;
  });
}

function getContrastInk(bgHex: string): { primary: string; muted: string } {
  const clean = bgHex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 240;
  const g = parseInt(clean.slice(2, 4), 16) || 240;
  const b = parseInt(clean.slice(4, 6), 16) || 240;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.48) {
    return { primary: '#F8FAFC', muted: 'rgba(248,250,252,0.72)' };
  }
  return { primary: '#0F172A', muted: 'rgba(15,23,42,0.68)' };
}

function getFaceDimensionsMm(
  face: BoxFaceId,
  dims: BoxDimensions,
  template?: PackagingTemplate
): { wMm: number; hMm: number } {
  if (template?.family === 'cylinder-tube') {
    if (face === 'front' || face === 'back') {
      return { wMm: Math.max(20, Math.PI * dims.length), hMm: Math.max(10, dims.height) };
    }
    return { wMm: Math.max(10, dims.length), hMm: Math.max(10, dims.length) };
  }
  if (template?.family === 'label-vessel') {
    const style = template.features.vesselStyle;
    if (face === 'front') {
      if (style === 'square-bottle') {
        return { wMm: Math.max(10, dims.length), hMm: Math.max(10, dims.height) };
      }
      if (style === 'wine-bottle') {
        return { wMm: Math.max(20, Math.PI * dims.length * 0.62), hMm: Math.max(10, dims.height) };
      }
      return { wMm: Math.max(20, Math.PI * dims.length * 0.96), hMm: Math.max(10, dims.height) };
    }
  }
  switch (face) {
    case 'front':
    case 'back':
      return { wMm: Math.max(10, dims.length), hMm: Math.max(10, dims.height) };
    case 'left':
    case 'right':
      return { wMm: Math.max(10, dims.width), hMm: Math.max(10, dims.height) };
    case 'top':
    case 'bottom':
      return { wMm: Math.max(10, dims.length), hMm: Math.max(10, dims.width) };
  }
}

function getCanvasSizeForFace(wMm: number, hMm: number, maxDim = 1024): { cw: number; ch: number } {
  const ratio = wMm / Math.max(1, hMm);
  if (ratio >= 1) {
    return {
      cw: maxDim,
      ch: Math.max(256, Math.round(maxDim / ratio)),
    };
  }
  return {
    cw: Math.max(256, Math.round(maxDim * ratio)),
    ch: maxDim,
  };
}

function drawWithRotation(
  ctx: CanvasRenderingContext2D,
  pivotX: number,
  pivotY: number,
  angleDeg: number,
  drawFn: () => void
) {
  if (!angleDeg) {
    drawFn();
    return;
  }
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.translate(-pivotX, -pivotY);
  drawFn();
  ctx.restore();
}

function drawFaceContent(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  face: BoxFaceId,
  faceBgHex: string,
  artwork: ArtworkConfig,
  template: PackagingTemplate
) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const autoInk = getContrastInk(faceBgHex);
  const inkPrimary = artwork.textColor || autoInk.primary;
  const inkMuted = artwork.textColor ? `${artwork.textColor}B8` : autoInk.muted;
  const minSide = Math.min(w, h);
  const textRot = artwork.textRotation || 0;

  const isTextTarget =
    face === artwork.textFace ||
    (artwork.wrapMode === 'front-back' && (face === 'front' || face === 'back'));

  const faceImages = artwork.images.filter((layer) => layer.face === face);

  // 1. Draw Preset Artwork (when preset !== 'none' and no custom image covers this face)
  if (artwork.preset !== 'none' && faceImages.length === 0) {
    if (!isTextTarget && artwork.wrapMode === 'all-panels') {
      ctx.fillStyle = artwork.accentColor;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(0, h * 0.85, w, h * 0.15);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${Math.round(minSide * 0.065)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(artwork.brandTitle || 'CAJALAB', w / 2, h * 0.925);
    } else if (isTextTarget) {
      if (artwork.preset === 'botanica') {
        ctx.strokeStyle = artwork.accentColor;
        ctx.lineWidth = minSide * 0.01;
        ctx.strokeRect(w * 0.09, h * 0.09, w * 0.82, h * 0.82);

        ctx.fillStyle = artwork.accentColor;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.34, minSide * 0.14, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = minSide * 0.012;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.34 + minSide * 0.08);
        ctx.quadraticCurveTo(w * 0.5 - minSide * 0.07, h * 0.34, w * 0.5, h * 0.34 - minSide * 0.08);
        ctx.quadraticCurveTo(w * 0.5 + minSide * 0.07, h * 0.34, w * 0.5, h * 0.34 + minSide * 0.08);
        ctx.stroke();

        drawWithRotation(ctx, w / 2, h * 0.66, textRot, () => {
          ctx.fillStyle = inkPrimary;
          ctx.font = `700 ${Math.round(minSide * 0.09)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(artwork.brandTitle || 'BOTANICA', w / 2, h * 0.62);

          ctx.fillStyle = inkMuted;
          ctx.font = `500 ${Math.round(minSide * 0.038)}px "DM Sans", sans-serif`;
          ctx.fillText(artwork.subtitle || 'SÉRUM HIDRATANTE · 50 ML', w / 2, h * 0.71);
        });

        ctx.fillStyle = artwork.accentColor;
        ctx.fillRect(w * 0.36, h * 0.78, w * 0.28, minSide * 0.008);
      } else if (artwork.preset === 'roast-coffee') {
        ctx.fillStyle = artwork.accentColor;
        ctx.fillRect(0, h * 0.56, w, h * 0.44);

        drawWithRotation(ctx, w / 2, h * 0.38, textRot, () => {
          ctx.fillStyle = inkPrimary;
          ctx.font = `800 ${Math.round(minSide * 0.095)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText((artwork.brandTitle || 'SIERRA ROAST').toUpperCase(), w / 2, h * 0.33);

          ctx.fillStyle = inkMuted;
          ctx.font = `500 ${Math.round(minSide * 0.04)}px "JetBrains Mono", monospace`;
          ctx.fillText(artwork.subtitle || 'ORIGEN ÚNICO · 250G', w / 2, h * 0.43);
        });

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.round(minSide * 0.042)}px "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('100% ARABICA · TUESTE MEDIO', w / 2, h * 0.76);

        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = minSide * 0.006;
        ctx.strokeRect(w * 0.14, h * 0.64, w * 0.72, h * 0.24);
      } else if (artwork.preset === 'lumen-tech') {
        ctx.fillStyle = artwork.accentColor;
        ctx.fillRect(w * 0.1, h * 0.12, w * 0.14, minSide * 0.018);

        drawWithRotation(ctx, w * 0.36, h * 0.31, textRot, () => {
          ctx.fillStyle = inkPrimary;
          ctx.textAlign = 'left';
          ctx.font = `700 ${Math.round(minSide * 0.095)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(artwork.brandTitle || 'LUMEN X1', w * 0.1, h * 0.27);

          ctx.fillStyle = inkMuted;
          ctx.font = `400 ${Math.round(minSide * 0.04)}px "DM Sans", sans-serif`;
          ctx.fillText(artwork.subtitle || 'Precision Audio Module', w * 0.1, h * 0.36);
        });

        ctx.strokeStyle = artwork.accentColor;
        ctx.lineWidth = minSide * 0.012;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.62, minSide * 0.16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.62, minSide * 0.08, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = inkMuted;
        ctx.textAlign = 'left';
        ctx.font = `500 ${Math.round(minSide * 0.032)}px "JetBrains Mono", monospace`;
        ctx.fillText(template.code, w * 0.1, h * 0.89);
      } else if (artwork.preset === 'cala-studio') {
        ctx.fillStyle = artwork.accentColor;
        ctx.fillRect(0, 0, w, h * 0.16);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.round(minSide * 0.038)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(template.code, w / 2, h * 0.095);

        drawWithRotation(ctx, w / 2, h * 0.54, textRot, () => {
          ctx.fillStyle = inkPrimary;
          ctx.textAlign = 'center';
          ctx.font = `700 ${Math.round(minSide * 0.092)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(artwork.brandTitle || 'CALA STUDIO', w / 2, h * 0.49);

          ctx.fillStyle = inkMuted;
          ctx.font = `500 ${Math.round(minSide * 0.04)}px "DM Sans", sans-serif`;
          ctx.fillText(artwork.subtitle || 'EDICIÓN LIMITADA', w / 2, h * 0.59);
        });

        ctx.strokeStyle = artwork.accentColor;
        ctx.lineWidth = minSide * 0.014;
        ctx.beginPath();
        ctx.moveTo(w * 0.32, h * 0.69);
        ctx.lineTo(w * 0.68, h * 0.69);
        ctx.stroke();
      }
    }
  } else if (artwork.preset === 'none' && faceImages.length === 0 && isTextTarget) {
    // Standalone rotated text even when no preset graphics are enabled
    if (artwork.brandTitle.trim() || artwork.subtitle.trim()) {
      drawWithRotation(ctx, w / 2, h * 0.5, textRot, () => {
        ctx.textAlign = 'center';
        if (artwork.brandTitle.trim()) {
          ctx.fillStyle = inkPrimary;
          ctx.font = `700 ${Math.round(minSide * 0.092)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(artwork.brandTitle, w / 2, h * 0.48);
        }
        if (artwork.subtitle.trim()) {
          ctx.fillStyle = inkMuted;
          ctx.font = `500 ${Math.round(minSide * 0.04)}px "DM Sans", sans-serif`;
          ctx.fillText(artwork.subtitle, w / 2, h * 0.58);
        }
      });
    }
  }

  // 2. Draw all custom image layers assigned to this face with true physical aspect ratio, Fit/Fill, and rotation
  for (const layer of faceImages) {
    const imgCanvas = rasterizedImageCache.get(layer.url);
    if (!imgCanvas) continue;

    const imgW = Math.max(1, imgCanvas.width);
    const imgH = Math.max(1, imgCanvas.height);

    const fitScale = Math.min((w * 0.86) / imgW, (h * 0.86) / imgH);
    const fillScale = Math.max(w / imgW, h / imgH);
    const baseScale = layer.fitMode === 'fill' ? fillScale : fitScale;

    const finalW = imgW * baseScale * layer.scale;
    const finalH = imgH * baseScale * layer.scale;

    const centerX = w * (0.5 + layer.offsetX * 0.45);
    const centerY = h * (0.5 + layer.offsetY * 0.45);

    ctx.save();
    ctx.translate(centerX, centerY);
    if (layer.rotation) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }
    ctx.drawImage(imgCanvas, -finalW / 2, -finalH / 2, finalW, finalH);
    ctx.restore();
  }

  // 3. If custom images exist on this face AND this is also the text face with user text, draw rotatable text
  if (faceImages.length > 0 && isTextTarget && (artwork.brandTitle.trim() || artwork.subtitle.trim())) {
    drawWithRotation(ctx, w / 2, h * 0.87, textRot, () => {
      ctx.textAlign = 'center';
      if (artwork.brandTitle.trim()) {
        ctx.fillStyle = inkPrimary;
        ctx.font = `700 ${Math.round(minSide * 0.072)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(artwork.brandTitle, w / 2, h * 0.84);
      }
      if (artwork.subtitle.trim()) {
        ctx.fillStyle = inkMuted;
        ctx.font = `500 ${Math.round(minSide * 0.036)}px "DM Sans", sans-serif`;
        ctx.fillText(artwork.subtitle, w / 2, h * 0.91);
      }
    });
  }
  ctx.restore();
}

export function createBoxTextureSet(
  boardId: BoardMaterialId,
  dims: BoxDimensions,
  artwork: ArtworkConfig,
  template: PackagingTemplate,
  maxAnisotropy: number
): BoxTextureSet {
  const matInfo = BOARD_MATERIALS[boardId];
  const globalBg = artwork.boardColorOverride || matInfo.baseHex;
  // Interior always uses the natural substrate finish (exterior paint/color does not bleed inside)
  const innerHex = matInfo.innerHex;
  const isKraft = boardId === 'kraft-natural' || boardId === 'corrugated-eb';

  const makeTex = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const faceIds: BoxFaceId[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];
  const faces = {} as Record<BoxFaceId, THREE.CanvasTexture>;
  const solidFaces = {} as Record<BoxFaceId, THREE.CanvasTexture>;

  for (const f of faceIds) {
    const { wMm, hMm } = getFaceDimensionsMm(f, dims, template);
    const { cw, ch } = getCanvasSizeForFace(wMm, hMm, 1024);
    const bgHex = artwork.faceColors[f] || globalBg;
    const canvas = createBaseCanvas(cw, ch, bgHex, isKraft, isKraft ? 0.055 : 0.022);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawFaceContent(ctx, cw, ch, f, bgHex, artwork, template);
    }
    faces[f] = makeTex(canvas, true);

    const solidCanvas = createBaseCanvas(128, 128, bgHex, isKraft, isKraft ? 0.055 : 0.022);
    solidFaces[f] = makeTex(solidCanvas, true);
  }

  const innerCanvas = createBaseCanvas(512, 512, innerHex, isKraft, isKraft ? 0.07 : 0.03);
  const edgeCanvas = createCorrugatedEdgeCanvas(matInfo.edgeHex);
  const bumpCanvas = createBumpCanvas(isKraft);

  const innerTexture = makeTex(innerCanvas, true);
  const edgeTexture = makeTex(edgeCanvas, true);
  const bumpTexture = makeTex(bumpCanvas, false);

  return {
    faces,
    solidFaces,
    innerTexture,
    edgeTexture,
    bumpTexture,
    dispose: () => {
      for (const f of faceIds) {
        faces[f].dispose();
        solidFaces[f].dispose();
      }
      innerTexture.dispose();
      edgeTexture.dispose();
      bumpTexture.dispose();
    },
  };
}

export function renderDielineArtworkCanvas(
  template: PackagingTemplate,
  dims: BoxDimensions,
  dieline: GeneratedDieline,
  boardId: BoardMaterialId,
  artwork: ArtworkConfig
): HTMLCanvasElement {
  const matInfo = BOARD_MATERIALS[boardId];
  const globalBg = artwork.boardColorOverride || matInfo.baseHex;
  const bleed = Math.max(0, dims.bleed);
  const totalMmW = dieline.widthMm + bleed * 2;
  const totalMmH = dieline.heightMm + bleed * 2;
  const pxPerMm = Math.min(8, Math.max(2.5, 2200 / Math.max(1, totalMmW, totalMmH)));

  const cw = Math.max(64, Math.round(totalMmW * pxPerMm));
  const ch = Math.max(64, Math.round(totalMmH * pxPerMm));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Clean white sheet background outside the die-cut bleed silhouette
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(bleed * pxPerMm, bleed * pxPerMm);

  // 1. Exterior background color extended cleanly to bleed perimeter
  const outerCount = Math.min(
    dieline.cutPaths.length,
    dieline.outerCutCount ?? (template.family === 'two-piece-tray' ? 2 : 1)
  );
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  ctx.fillStyle = globalBg;
  ctx.strokeStyle = globalBg;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = bleed * 2;

  for (let i = 0; i < outerCount; i++) {
    const p = new Path2D(dieline.cutPaths[i]);
    if (bleed > 0) ctx.stroke(p);
    ctx.fill(p);
  }

  // Punch out internal window / handle / euro-slot cutouts back to white
  if (dieline.cutPaths.length > outerCount) {
    ctx.fillStyle = '#FFFFFF';
    for (let i = outerCount; i < dieline.cutPaths.length; i++) {
      ctx.fill(new Path2D(dieline.cutPaths[i]));
    }
  }
  ctx.restore();

  // 2. Render per-face colors, uploaded images, presets, and texts inside each panel with exact 3D orientation
  for (const panel of dieline.panels) {
    const targetFace = panel.face || panel.colorOnlyFace;
    if (!targetFace) continue;
    const faceBg = artwork.faceColors[targetFace] || globalBg;
    const px = panel.x * pxPerMm;
    const py = panel.y * pxPerMm;
    const pw = panel.w * pxPerMm;
    const ph = panel.h * pxPerMm;

    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();

    if (artwork.faceColors[targetFace]) {
      ctx.fillStyle = faceBg;
      ctx.fillRect(px, py, pw, ph);
    }

    if (panel.face) {
      const rot = panel.rotation || 0;
      const isQuarterTurn = rot === 90 || rot === -90;
      const drawW = isQuarterTurn ? ph : pw;
      const drawH = isQuarterTurn ? pw : ph;

      ctx.translate(px + pw / 2, py + ph / 2);
      if (rot !== 0) {
        ctx.rotate((rot * Math.PI) / 180);
      }
      ctx.translate(-drawW / 2, -drawH / 2);
      drawFaceContent(ctx, drawW, drawH, panel.face, faceBg, artwork, template);
    }
    ctx.restore();
  }

  ctx.restore();
  return canvas;
}
