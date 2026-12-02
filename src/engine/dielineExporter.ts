import {
  ArtworkConfig,
  BoardMaterialId,
  BoxDimensions,
  BoxFaceId,
  GeneratedDieline,
  PackagingTemplate,
  SurfaceFinishId,
} from '../types/packaging';
import { BOARD_MATERIALS, SURFACE_FINISHES } from '../data/packagingCatalog';
import { preloadArtworkImage, renderDielineArtworkCanvas } from './boxTextures';

const PT_PER_MM = 72 / 25.4; // Exact PostScript/PDF point conversion (1 mm = 2.83464567 pt)

export interface PdfDesignOptions {
  boardId: BoardMaterialId;
  finishId: SurfaceFinishId;
  artwork: ArtworkConfig;
}

const FACE_LABELS_ES: Record<BoxFaceId, string> = {
  front: 'Frente',
  back: 'Trasera',
  left: 'Lateral Izq.',
  right: 'Lateral Der.',
  top: 'Tapa',
  bottom: 'Base',
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapePdfText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[áàä]/g, 'a')
    .replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/Ñ/g, 'N')
    .replace(/[ÁÀÄ]/g, 'A')
    .replace(/[ÉÈË]/g, 'E')
    .replace(/[ÍÌÏ]/g, 'I')
    .replace(/[ÓÒÖ]/g, 'O')
    .replace(/[ÚÙÜ]/g, 'U')
    .replace(/[·•]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, '');
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function exportDielineSvg(
  template: PackagingTemplate,
  dims: BoxDimensions,
  dieline: GeneratedDieline
) {
  const pad = Math.max(16, dims.bleed + 10);
  const vbX = -pad;
  const vbY = -pad;
  const vbW = dieline.widthMm + pad * 2;
  const vbH = dieline.heightMm + pad * 2;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${vbW.toFixed(2)}mm"
     height="${vbH.toFixed(2)}mm"
     viewBox="${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}">
  <title>CajaLab (cajalab.ebyzom.com) - ${template.code} (${dims.length}x${dims.width}x${dims.height}mm) Escala 1:1</title>
  <g id="bleed" fill="none" stroke="#059669" stroke-width="0.35" stroke-dasharray="2 2">
    ${dieline.bleedPaths.map((d) => `<path d="${d}" />`).join('\n    ')}
  </g>
  <g id="crease-lines" fill="none" stroke="#0284C7" stroke-width="0.45" stroke-dasharray="4 2.5">
    ${dieline.creasePaths.map((d) => `<path d="${d}" />`).join('\n    ')}
  </g>
  <g id="cut-lines" fill="none" stroke="#DC2626" stroke-width="0.6">
    ${dieline.cutPaths.map((d) => `<path d="${d}" />`).join('\n    ')}
  </g>
</svg>`;

  const slug = `CajaLab-${template.id}-${dims.length}x${dims.width}x${dims.height}mm-1_1.svg`;
  triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), slug);
}

export function exportDielineDxf(
  template: PackagingTemplate,
  dims: BoxDimensions,
  dieline: GeneratedDieline
) {
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '0',
    'LAYER',
    '2',
    'CUT',
    '70',
    '0',
    '62',
    '1',
    '6',
    'CONTINUOUS',
    '0',
    'LAYER',
    '2',
    'CREASE',
    '70',
    '0',
    '62',
    '5',
    '6',
    'DASHED',
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  const flipY = (y: number) => dieline.heightMm - y;

  for (const s of dieline.cutSegments) {
    lines.push(
      '0',
      'LINE',
      '8',
      'CUT',
      '10',
      s.x1.toFixed(3),
      '20',
      flipY(s.y1).toFixed(3),
      '30',
      '0.0',
      '11',
      s.x2.toFixed(3),
      '21',
      flipY(s.y2).toFixed(3),
      '31',
      '0.0'
    );
  }

  for (const s of dieline.creaseSegments) {
    lines.push(
      '0',
      'LINE',
      '8',
      'CREASE',
      '10',
      s.x1.toFixed(3),
      '20',
      flipY(s.y1).toFixed(3),
      '30',
      '0.0',
      '11',
      s.x2.toFixed(3),
      '21',
      flipY(s.y2).toFixed(3),
      '31',
      '0.0'
    );
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');

  const slug = `CajaLab-${template.id}-${dims.length}x${dims.width}x${dims.height}mm-1_1.dxf`;
  triggerDownload(new Blob([lines.join('\n')], { type: 'application/dxf' }), slug);
}

const DEFAULT_ARTWORK: ArtworkConfig = {
  preset: 'none',
  brandTitle: '',
  subtitle: '',
  textFace: 'front',
  textColor: null,
  textRotation: 0,
  accentColor: '#0D9488',
  boardColorOverride: null,
  faceColors: {},
  images: [],
  wrapMode: 'front',
};

function buildInstructionsPageOps(
  template: PackagingTemplate,
  dims: BoxDimensions,
  dieline: GeneratedDieline,
  mode: 'scale-1-1' | 'fit-a3',
  boardId: BoardMaterialId,
  finishId: SurfaceFinishId,
  artwork: ArtworkConfig
): { widthPt: number; heightPt: number; ops: string[] } {
  // Clean A4 Portrait Page (210 x 297 mm) with large, legible prepress instructions
  const widthPt = 210 * PT_PER_MM; // 595.28 pt
  const heightPt = 297 * PT_PER_MM; // 841.89 pt
  const margin = 44; // ~15.5 mm
  const contentW = widthPt - margin * 2;
  const ops: string[] = [];

  const matInfo = BOARD_MATERIALS[boardId];
  const finInfo = SURFACE_FINISHES[finishId];
  const extBgHex = artwork.boardColorOverride || matInfo.baseHex;

  // Top dark header band
  const bandH = 66;
  ops.push('q 0.06 0.09 0.16 rg');
  ops.push(`0 ${(heightPt - bandH).toFixed(2)} ${widthPt.toFixed(2)} ${bandH.toFixed(2)} re f Q`);

  // Accent teal bar under header
  ops.push('q 0.05 0.58 0.53 rg');
  ops.push(`0 ${(heightPt - bandH - 4).toFixed(2)} ${widthPt.toFixed(2)} 4 re f Q`);

  ops.push(
    `BT /F2 15 Tf 1 1 1 rg ${margin} ${(heightPt - 30).toFixed(2)} Td (${escapePdfText(
      'FICHA TECNICA E INSTRUCCIONES PARA LA IMPRENTA'
    )}) Tj ET`
  );
  ops.push(
    `BT /F1 9.5 Tf 0.78 0.85 0.92 rg ${margin} ${(heightPt - 48).toFixed(2)} Td (${escapePdfText(
      `CajaLab (cajalab.ebyzom.com)  |  Estructura: ${template.code} - ${template.name.es}`
    )}) Tj ET`
  );

  let y = heightPt - bandH - 28;

  // Section 1: Summary Box (Dimensions, Sheet, Material & Exterior Colors)
  const summaryH = 132;
  ops.push('q 0.97 0.98 0.99 rg 0.82 0.86 0.91 RG 0.8 w');
  ops.push(`${margin} ${(y - summaryH).toFixed(2)} ${contentW.toFixed(2)} ${summaryH} re B Q`);

  ops.push(
    `BT /F2 10.5 Tf 0.06 0.30 0.36 rg ${margin + 14} ${(y - 20).toFixed(2)} Td (${escapePdfText(
      '1. DATOS TECNICOS DEL ARCHIVO Y PRODUCCION'
    )}) Tj ET`
  );

  const specLines = [
    `Formato exportado: ${
      mode === 'scale-1-1'
        ? 'ESCALA REAL 1:1 (Pagina 1 lista para troquelar e imprimir al 100%)'
        : 'PRUEBA VISUAL A3 (Solo aprobacion de diseno - usar PDF 1:1 para troquel)'
    }`,
    `Medidas internas (L x A x H): ${dims.length} x ${dims.width} x ${dims.height} mm   |   Sangrado (demasia): ${dims.bleed} mm`,
    `Pliego extendido neto: ${dieline.widthMm} x ${dieline.heightMm} mm   |   Area plana: ${dieline.flatAreaM2} m2`,
    `Sustrato: ${matInfo.name.es}   |   Calibre / Flauta: ${dims.thickness} mm   |   Acabado: ${finInfo.name.es}`,
    `Color base exterior (Cara A): ${extBgHex}   |   Interior (Cara B): ${matInfo.innerHex} (Natural sin impresion)`,
  ];

  const faceOverrides = (Object.keys(artwork.faceColors) as BoxFaceId[])
    .filter((f) => Boolean(artwork.faceColors[f]))
    .map((f) => `${FACE_LABELS_ES[f]}: ${artwork.faceColors[f]}`);
  if (faceOverrides.length > 0) {
    specLines.push(`Colores especificos por cara: ${faceOverrides.join(' | ')}`);
  }

  const imgFaces = Array.from(new Set(artwork.images.map((img) => FACE_LABELS_ES[img.face])));
  if (imgFaces.length > 0) {
    specLines.push(`Caras con imagenes/logotipos integrados (${artwork.images.length}): ${imgFaces.join(', ')}`);
  }

  let sy = y - 38;
  for (const sline of specLines) {
    ops.push(
      `BT /F1 9.5 Tf 0.12 0.16 0.23 rg ${margin + 14} ${sy.toFixed(2)} Td (${escapePdfText(sline)}) Tj ET`
    );
    sy -= 14.5;
  }

  y -= summaryH + 22;

  // Section 2: Visual CAD Layer Legend
  const legendH = 82;
  ops.push('q 1 1 1 rg 0.82 0.86 0.91 RG 0.8 w');
  ops.push(`${margin} ${(y - legendH).toFixed(2)} ${contentW.toFixed(2)} ${legendH} re B Q`);

  ops.push(
    `BT /F2 10.5 Tf 0.06 0.30 0.36 rg ${margin + 14} ${(y - 20).toFixed(2)} Td (${escapePdfText(
      '2. CODIGO DE COLORES DEL TROQUEL (CAPAS NO IMPRIMIBLES)'
    )}) Tj ET`
  );

  // Sample lines + clear explanations
  const lx1 = margin + 14;
  const lx2 = margin + 62;
  const ly1 = y - 38;
  const ly2 = y - 54;
  const ly3 = y - 70;

  // Red Cut
  ops.push(`q [] 0 d 1.8 w 0.86 0.15 0.15 RG ${lx1} ${ly1 + 3} m ${lx2} ${ly1 + 3} l S Q`);
  ops.push(
    `BT /F2 9.5 Tf 0.86 0.15 0.15 rg ${lx2 + 10} ${ly1} Td (LINEA ROJA CONTINUA:) Tj ET`
  );
  ops.push(
    `BT /F1 9.5 Tf 0.15 0.20 0.28 rg ${lx2 + 132} ${ly1} Td (${escapePdfText(
      'CORTE PASANTE (cuchilla de troquel / corte final de contorno y ventanas).'
    )}) Tj ET`
  );

  // Blue Crease
  ops.push(`q [5 3] 0 d 1.5 w 0.01 0.52 0.78 RG ${lx1} ${ly2 + 3} m ${lx2} ${ly2 + 3} l S Q`);
  ops.push(
    `BT /F2 9.5 Tf 0.01 0.52 0.78 rg ${lx2 + 10} ${ly2} Td (LINEA AZUL DISCONTINUA:) Tj ET`
  );
  ops.push(
    `BT /F1 9.5 Tf 0.15 0.20 0.28 rg ${lx2 + 150} ${ly2} Td (${escapePdfText(
      'HENDIDO / PLECA DE DOBLEZ (marcado sin corte para plegar paneles).'
    )}) Tj ET`
  );

  // Green Bleed
  ops.push(`q [3 3] 0 d 1.2 w 0.02 0.59 0.41 RG ${lx1} ${ly3 + 3} m ${lx2} ${ly3 + 3} l S Q`);
  ops.push(
    `BT /F2 9.5 Tf 0.02 0.59 0.41 rg ${lx2 + 10} ${ly3} Td (LINEA VERDE EXTERIOR:) Tj ET`
  );
  ops.push(
    `BT /F1 9.5 Tf 0.15 0.20 0.28 rg ${lx2 + 138} ${ly3} Td (${escapePdfText(
      `SANGRADO / DEMASIA (${dims.bleed} mm fuera del corte para evitar bordes blancos).`
    )}) Tj ET`
  );

  y -= legendH + 22;

  // Helper to draw readable prose sections
  const drawParagraphSection = (heading: string, bullets: string[]) => {
    ops.push(
      `BT /F2 10.5 Tf 0.06 0.30 0.36 rg ${margin} ${y.toFixed(2)} Td (${escapePdfText(heading)}) Tj ET`
    );
    y -= 16;
    for (const item of bullets) {
      const wrapped = wrapTextLines(item, 86);
      for (const line of wrapped) {
        if (y < 95) break;
        ops.push(
          `BT /F1 9.8 Tf 0.15 0.20 0.28 rg ${margin + 6} ${y.toFixed(2)} Td (${escapePdfText(line)}) Tj ET`
        );
        y -= 14;
      }
      y -= 4;
    }
    y -= 10;
  };

  drawParagraphSection('3. INSTRUCCIONES OBLIGATORIAS PARA PREPRENSA E IMPRESION', [
    `- ESCALA REAL 100%: Al abrir la Pagina 1 en imprenta o plotter, imprimir siempre al 100% sin activar "Ajustar a pagina". Medir la barra de calibracion de la parte inferior: debe medir exactamente 100.00 mm.`,
    `- IMPRESION POR CARA EXTERIOR UNICAMENTE: Todo el color de fondo, textos e imagenes de este arte corresponden exclusivamente al EXTERIOR de la caja (Cara A). El interior (Cara B) debe quedar sin tinta en el tono natural del carton.`,
    `- SEPARACION DE TROQUEL: Antes de enviar a planchas o impresion digital, separar las lineas ROJAS (corte) y AZULES (hendido) en tintas planas (Spot Color) con atributo de sobreimpresion para que el troquel no se imprima sobre el diseno.`,
    `- MARGEN DE SEGURIDAD: Respetar ${dims.bleed} mm de demasia exterior y mantener logotipos o textos criticos al menos a 3-5 mm de distancia respecto a las lineas azules de doblez.`,
  ]);

  drawParagraphSection(`4. NOTAS DE TROQUELADO (${template.code})`, [
    template.printNotes.es,
  ]);

  drawParagraphSection('5. GUIA DE PLEGADO Y ARMADO DE LA CAJA', [
    template.assemblyGuide.es,
  ]);

  // Bottom 100mm Reference Bar + Footer
  const barY = 46;
  const barW = 100 * PT_PER_MM;
  ops.push('q 1.3 w 0.06 0.09 0.16 RG');
  ops.push(`${margin} ${barY} m ${(margin + barW).toFixed(2)} ${barY} l S`);
  ops.push(`${margin} ${barY - 4} m ${margin} ${barY + 4} l S`);
  ops.push(`${(margin + barW).toFixed(2)} ${barY - 4} m ${(margin + barW).toFixed(2)} ${barY + 4} l S`);
  ops.push('Q');
  ops.push(
    `BT /F2 9 Tf 0.06 0.09 0.16 rg ${margin} ${barY + 8} Td (Regla de verificacion 1:1 = 100.00 mm exactos) Tj ET`
  );
  ops.push(
    `BT /F1 8.5 Tf 0.45 0.52 0.60 rg ${margin} 22 Td (${escapePdfText(
      'Pagina 2 de 2  -  Generado por CajaLab PackagingStudio (cajalab.ebyzom.com)'
    )}) Tj ET`
  );

  return { widthPt, heightPt, ops };
}

export async function exportDielinePdf(
  template: PackagingTemplate,
  dims: BoxDimensions,
  dieline: GeneratedDieline,
  mode: 'scale-1-1' | 'fit-a3' = 'scale-1-1',
  design?: PdfDesignOptions
) {
  const boardId: BoardMaterialId = design?.boardId || template.recommendedBoard;
  const finishId: SurfaceFinishId = design?.finishId || 'matte';
  const artwork: ArtworkConfig = design?.artwork || DEFAULT_ARTWORK;

  if (artwork.images.length > 0) {
    await Promise.all(artwork.images.map((img) => preloadArtworkImage(img.url).catch(() => null)));
  }

  const artCanvas = renderDielineArtworkCanvas(template, dims, dieline, boardId, artwork);
  const jpegDataUrl = artCanvas.toDataURL('image/jpeg', 0.92);
  const jpegBytes = dataUrlToUint8Array(jpegDataUrl);

  let pageW: number;
  let pageH: number;
  let scale: number;
  let offsetX: number;
  let offsetY: number;

  const sideMarginMm = 20;
  const headerMm = 24;
  const footerMm = 24; // Clean, spacious footer on Page 1; full instructions go on Page 2!

  if (mode === 'scale-1-1') {
    const sheetWidthMm = Math.max(220, dieline.widthMm + sideMarginMm * 2);
    const sheetHeightMm = Math.max(170, dieline.heightMm + headerMm + footerMm);
    pageW = sheetWidthMm * PT_PER_MM;
    pageH = sheetHeightMm * PT_PER_MM;
    scale = PT_PER_MM;
    offsetX = ((sheetWidthMm - dieline.widthMm) / 2) * PT_PER_MM;
    offsetY = headerMm * PT_PER_MM;
  } else {
    pageW = 420 * PT_PER_MM;
    pageH = 297 * PT_PER_MM;
    const marginPt = 18 * PT_PER_MM;
    const topHeadPt = 20 * PT_PER_MM;
    const botFootPt = 22 * PT_PER_MM;
    const drawW = pageW - marginPt * 2;
    const drawH = pageH - topHeadPt - botFootPt;
    scale = Math.min(drawW / Math.max(1, dieline.widthMm), drawH / Math.max(1, dieline.heightMm));
    offsetX = marginPt + (drawW - dieline.widthMm * scale) / 2;
    offsetY = topHeadPt + (drawH - dieline.heightMm * scale) / 2;
  }

  const tx = (xMm: number) => (offsetX + xMm * scale).toFixed(3);
  const ty = (yMm: number) => (pageH - (offsetY + yMm * scale)).toFixed(3);

  const ops: string[] = [];
  const marginPt = sideMarginMm * PT_PER_MM;

  // 1. Rasterized Exterior Artwork + Bleed
  const bleed = Math.max(0, dims.bleed);
  const artX = offsetX - bleed * scale;
  const artYBottom = pageH - (offsetY + (dieline.heightMm + bleed) * scale);
  const artW = (dieline.widthMm + bleed * 2) * scale;
  const artH = (dieline.heightMm + bleed * 2) * scale;

  ops.push('q');
  ops.push(`${artW.toFixed(3)} 0 0 ${artH.toFixed(3)} ${artX.toFixed(3)} ${artYBottom.toFixed(3)} cm`);
  ops.push('/Im1 Do');
  ops.push('Q');

  // 2. Page 1 Header
  ops.push('BT /F2 10.5 Tf 0.06 0.09 0.16 rg');
  ops.push(`${marginPt.toFixed(2)} ${(pageH - 20).toFixed(2)} Td`);
  const scaleTag =
    mode === 'scale-1-1'
      ? 'ESCALA REAL 1:1 (ARTE + TROQUEL)'
      : 'PRUEBA DE DISENO A3 (NO USAR PARA TROQUELAR)';
  ops.push(
    `(${escapePdfText(`CajaLab - cajalab.ebyzom.com  |  ${template.code}  |  ${scaleTag}`)}) Tj ET`
  );

  ops.push('BT /F1 8.5 Tf 0.28 0.34 0.41 rg');
  ops.push(`${marginPt.toFixed(2)} ${(pageH - 33).toFixed(2)} Td`);
  ops.push(
    `(${escapePdfText(
      `Medidas internas: ${dims.length} x ${dims.width} x ${dims.height} mm  |  Pliego: ${dieline.widthMm} x ${dieline.heightMm} mm  |  Calibre: ${dims.thickness} mm  |  Sangrado: ${dims.bleed} mm`
    )}) Tj ET`
  );

  // 3. Bleed envelope (dashed green)
  ops.push('q [3 3] 0 d 0.55 w 0.02 0.59 0.41 RG');
  const bx1 = tx(-bleed);
  const by1 = ty(-bleed);
  const bx2 = tx(dieline.widthMm + bleed);
  const by2 = ty(dieline.heightMm + bleed);
  ops.push(`${bx1} ${by1} m ${bx2} ${by1} l ${bx2} ${by2} l ${bx1} ${by2} l h S Q`);

  // 4. Crease lines (dashed blue)
  ops.push('q [4 2.5] 0 d 0.65 w 0.01 0.52 0.78 RG');
  for (const s of dieline.creaseSegments) {
    ops.push(`${tx(s.x1)} ${ty(s.y1)} m ${tx(s.x2)} ${ty(s.y2)} l S`);
  }
  ops.push('Q');

  // 5. Cut lines (solid red)
  ops.push('q [] 0 d 0.9 w 0.86 0.15 0.15 RG');
  for (const s of dieline.cutSegments) {
    ops.push(`${tx(s.x1)} ${ty(s.y1)} m ${tx(s.x2)} ${ty(s.y2)} l S`);
  }
  ops.push('Q');

  // 6. Dimension Annotations
  ops.push('q 0.45 w 0.35 0.42 0.50 RG');
  for (const d of dieline.dimensions) {
    const isVert = Math.abs(d.x1 - d.x2) < 0.01;
    if (isVert) {
      const lx = d.x1 + d.offset;
      ops.push(`${tx(lx)} ${ty(d.y1)} m ${tx(lx)} ${ty(d.y2)} l S`);
      ops.push('BT /F1 7.5 Tf 0.25 0.32 0.40 rg');
      ops.push(`${tx(lx + 3)} ${ty((d.y1 + d.y2) / 2)} Td (${escapePdfText(d.label)}) Tj ET`);
    } else {
      const ly = d.y1 + d.offset;
      ops.push(`${tx(d.x1)} ${ty(ly)} m ${tx(d.x2)} ${ty(ly)} l S`);
      ops.push('BT /F1 7.5 Tf 0.25 0.32 0.40 rg');
      ops.push(`${tx((d.x1 + d.x2) / 2 - 12)} ${ty(ly - 3)} Td (${escapePdfText(d.label)}) Tj ET`);
    }
  }
  ops.push('Q');

  // 7. Registration Crosshairs
  const drawReg = (cx: number, cy: number) => {
    const r = 6;
    ops.push('q 0.45 w 0.1 0.1 0.1 RG');
    ops.push(`${(cx - r).toFixed(2)} ${cy.toFixed(2)} m ${(cx + r).toFixed(2)} ${cy.toFixed(2)} l S`);
    ops.push(`${cx.toFixed(2)} ${(cy - r).toFixed(2)} m ${cx.toFixed(2)} ${(cy + r).toFixed(2)} l S`);
    ops.push('Q');
  };
  drawReg(marginPt - 16, pageH - 25);
  drawReg(pageW - marginPt + 16, 22);

  // 8. Clean Page 1 Footer Legend + 100mm Calibration Bar + Pointer to Page 2
  const footY = 18;
  ops.push(`BT /F2 8 Tf 0.86 0.15 0.15 rg ${marginPt.toFixed(2)} ${footY + 12} Td (--- ROJO: CORTE) Tj ET`);
  ops.push(`BT /F2 8 Tf 0.01 0.52 0.78 rg ${(marginPt + 92).toFixed(2)} ${footY + 12} Td (-- AZUL: HENDIDO) Tj ET`);
  ops.push(`BT /F2 8 Tf 0.02 0.59 0.41 rg ${(marginPt + 190).toFixed(2)} ${footY + 12} Td (-- VERDE: SANGRADO) Tj ET`);
  ops.push(
    `BT /F1 8 Tf 0.06 0.30 0.36 rg ${marginPt.toFixed(2)} ${footY - 2} Td (${escapePdfText(
      'Pagina 1 de 2  |  Ver Pagina 2 para ficha tecnica e instrucciones completas de imprenta y armado.'
    )}) Tj ET`
  );

  if (mode === 'scale-1-1') {
    const barW = 100 * PT_PER_MM;
    const barX = pageW - marginPt - barW;
    const barY = footY + 4;
    ops.push('q 1.1 w 0.06 0.09 0.16 RG');
    ops.push(`${barX.toFixed(2)} ${barY} m ${(barX + barW).toFixed(2)} ${barY} l S`);
    ops.push(`${barX.toFixed(2)} ${barY - 3} m ${barX.toFixed(2)} ${barY + 3} l S`);
    ops.push(`${(barX + barW).toFixed(2)} ${barY - 3} m ${(barX + barW).toFixed(2)} ${barY + 3} l S`);
    ops.push('Q');
    ops.push(
      `BT /F2 7.5 Tf 0.06 0.09 0.16 rg ${barX.toFixed(2)} ${barY + 6} Td (Regla 1:1 = 100.00 mm exactos) Tj ET`
    );
  }

  const page2 = buildInstructionsPageOps(template, dims, dieline, mode, boardId, finishId, artwork);

  const encoder = new TextEncoder();
  const page1StreamBytes = encoder.encode(ops.join('\n'));
  const page2StreamBytes = encoder.encode(page2.ops.join('\n'));

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    totalBytes += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    totalBytes += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0];

  // 1: Catalog
  offsets.push(totalBytes);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages (2 pages: Page 1 = Dieline + Artwork, Page 2 = A4 Instructions)
  offsets.push(totalBytes);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R 8 0 R] /Count 2 >>\nendobj\n');

  // 3: Page 1 (1:1 or A3 Dieline + Artwork)
  offsets.push(totalBytes);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 7 0 R >>\nendobj\n`
  );

  // 4: Helvetica Regular
  offsets.push(totalBytes);
  pushStr('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  // 5: Helvetica Bold
  offsets.push(totalBytes);
  pushStr('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  // 6: Artwork JPEG Image XObject
  offsets.push(totalBytes);
  pushStr(
    `6 0 obj\n<< /Type /XObject /Subtype /Image /Width ${artCanvas.width} /Height ${artCanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 7: Page 1 Content Stream
  offsets.push(totalBytes);
  pushStr(`7 0 obj\n<< /Length ${page1StreamBytes.length} >>\nstream\n`);
  pushBytes(page1StreamBytes);
  pushStr('\nendstream\nendobj\n');

  // 8: Page 2 (A4 Portrait Instructions)
  offsets.push(totalBytes);
  pushStr(
    `8 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page2.widthPt.toFixed(2)} ${page2.heightPt.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 9 0 R >>\nendobj\n`
  );

  // 9: Page 2 Content Stream
  offsets.push(totalBytes);
  pushStr(`9 0 obj\n<< /Length ${page2StreamBytes.length} >>\nstream\n`);
  pushBytes(page2StreamBytes);
  pushStr('\nendstream\nendobj\n');

  const xrefPos = totalBytes;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const modeSlug = mode === 'scale-1-1' ? '1_1-imprenta' : 'A3-prueba';
  const slug = `CajaLab-${template.id}-${dims.length}x${dims.width}x${dims.height}mm-${modeSlug}.pdf`;
  triggerDownload(new Blob(chunks as BlobPart[], { type: 'application/pdf' }), slug);
}
