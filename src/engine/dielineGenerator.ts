import {
  BoxDimensions,
  DielineDimensionNote,
  DielinePanelRect,
  DielineSegment,
  GeneratedDieline,
  PackagingTemplate,
} from '../types/packaging';

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function ptsToPath(pts: Array<[number, number]>, close = true): string {
  if (pts.length === 0) return '';
  const head = `M ${round(pts[0][0])} ${round(pts[0][1])}`;
  const body = pts
    .slice(1)
    .map(([x, y]) => `L ${round(x)} ${round(y)}`)
    .join(' ');
  return close ? `${head} ${body} Z` : `${head} ${body}`;
}

function polyToSegments(pts: Array<[number, number]>, close = true): DielineSegment[] {
  const segs: DielineSegment[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    segs.push({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] });
  }
  if (close && pts.length > 2) {
    const last = pts[pts.length - 1];
    const first = pts[0];
    segs.push({ x1: last[0], y1: last[1], x2: first[0], y2: first[1] });
  }
  return segs;
}

function addSeg(
  segs: DielineSegment[],
  paths: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  segs.push({ x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) });
  paths.push(`M ${round(x1)} ${round(y1)} L ${round(x2)} ${round(y2)}`);
}

function makeCirclePts(cx: number, cy: number, r: number, segs = 32): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function makeRoundedRectPts(x: number, y: number, w: number, h: number, r: number): Array<[number, number]> {
  const cr = Math.min(r, w * 0.4, h * 0.4);
  if (cr <= 0.2) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  }
  const pts: Array<[number, number]> = [];
  const corners: Array<[number, number, number]> = [
    [x + w - cr, y + cr, -Math.PI / 2],
    [x + w - cr, y + h - cr, 0],
    [x + cr, y + h - cr, Math.PI / 2],
    [x + cr, y + cr, Math.PI],
  ];
  for (const [cx, cy, startA] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = startA + (i / 4) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr]);
    }
  }
  return pts;
}

function makeEuroSlotPts(cx: number, cy: number): Array<[number, number]> {
  return [
    [cx - 14, cy],
    [cx - 4, cy],
    [cx - 3, cy - 3.5],
    [cx, cy - 5],
    [cx + 3, cy - 3.5],
    [cx + 4, cy],
    [cx + 14, cy],
    [cx + 16, cy + 2.5],
    [cx + 14, cy + 5],
    [cx - 14, cy + 5],
    [cx - 16, cy + 2.5],
  ];
}

function makeOvalPts(cx: number, cy: number, rx: number, ry: number, segs = 20): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function generateTuckCarton(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  const { length: L, width: W, height: H, thickness: t, bleed } = dims;
  const isStraight = template.family === 'tuck-straight';
  const { hasWindow, hasHangTab, hasDispenser, bottomStyle = 'tuck' } = template.features;

  const glueW = Math.max(10, Math.min(18, W * 0.35));
  const dustH = Math.max(14, W * 0.52);
  const tuckTongue = Math.max(12, Math.min(24, W * 0.36));
  const topLidH = W;
  const hangH = hasHangTab ? 32 : 0;

  let botExtent = W + tuckTongue;
  if (bottomStyle === 'autolock' || bottomStyle === 'snaplock' || bottomStyle === 'seal-end' || bottomStyle === 'glued-bottom') {
    botExtent = W * 0.78;
  }

  const x0 = glueW;
  const x1 = x0 + L; // Front
  const x2 = x1 + W; // Side R
  const x3 = x2 + L; // Back
  const x4 = x3 + W; // Side L

  const topMargin = Math.max(topLidH + tuckTongue, hangH + 10);
  const yTop = topMargin;
  const yBot = yTop + H;

  const totalW = x4;
  const totalH = yBot + botExtent;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];
  const panels: DielinePanelRect[] = [
    { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H },
    { id: 'right', label: 'Right', face: 'right', x: x1, y: yTop, w: W, h: H },
    { id: 'back', label: 'Back', face: 'back', x: x2, y: yTop, w: L, h: H },
    { id: 'left', label: 'Left', face: 'left', x: x3, y: yTop, w: W, h: H },
    ...(!hasHangTab
      ? [{ id: 'top', label: 'Top', face: 'top' as const, x: x2, y: yTop - topLidH + t, w: L, h: Math.max(10, topLidH - t) }]
      : []),
    ...(bottomStyle === 'tuck'
      ? [{
          id: 'bottom',
          label: 'Bottom',
          face: 'bottom' as const,
          x: isStraight ? x2 : x0,
          y: yBot,
          w: L,
          h: Math.max(10, W - t),
        }]
      : []),
  ];

  // Outer perimeter tracing clockwise
  const outline: Array<[number, number]> = [];

  // Glue flap on left of Front
  outline.push([0, yTop + 6]);
  outline.push([x0, yTop]);

  // Top edge across Front, Right, Back, Left
  // Top tuck is on Back (for reverse) or Back (for straight), or Front if reversed.
  // Classic Reverse Tuck: Top tuck on Back (x2..x3), Bottom tuck on Front (x0..x1).
  // Straight Tuck: Top tuck on Back (x2..x3), Bottom tuck on Back (x2..x3).
  if (bottomStyle === 'seal-end') {
    const fH = W * 0.65;
    outline.push([x1, yTop]);
    outline.push([x1 + 2, yTop - dustH]);
    outline.push([x2 - 5, yTop - dustH + 5]);
    outline.push([x2, yTop]);
    outline.push([x2 + 2, yTop - fH]);
    outline.push([x3 - 2, yTop - fH]);
    outline.push([x3, yTop]);
    outline.push([x3 + 5, yTop - dustH + 5]);
    outline.push([x4 - 2, yTop - dustH]);
    outline.push([x4, yTop]);
  } else if (hasHangTab) {
    // Front top edge closed, Back has tall Euro-slot hang tab
    outline.push([x1, yTop]);
    // Right dust flap
    outline.push([x1 + 2, yTop - dustH]);
    outline.push([x2 - 4, yTop - dustH + 4]);
    outline.push([x2, yTop]);
    // Back hang tab header
    outline.push([x2, yTop - hangH + 4]);
    outline.push([x2 + 4, yTop - hangH]);
    outline.push([x3 - 4, yTop - hangH]);
    outline.push([x3, yTop - hangH + 4]);
    outline.push([x3, yTop]);
    // Left dust flap
    outline.push([x3 + 4, yTop - dustH + 4]);
    outline.push([x4 - 2, yTop - dustH]);
    outline.push([x4, yTop]);
  } else {
    // Front dust? No, Front is clean top edge (x0 -> x1)
    outline.push([x1, yTop]);
    // Right dust flap
    outline.push([x1 + 2, yTop - dustH]);
    outline.push([x2 - 5, yTop - dustH + 5]);
    outline.push([x2, yTop]);
    // Back top lid + tuck flap
    const lidY = yTop - topLidH + t;
    const tuckY = lidY - tuckTongue;
    outline.push([x2, lidY]);
    outline.push([x2 + 4, tuckY + 5]);
    outline.push([x2 + 10, tuckY]);
    outline.push([x3 - 10, tuckY]);
    outline.push([x3 - 4, tuckY + 5]);
    outline.push([x3, lidY]);
    outline.push([x3, yTop]);
    // Left dust flap
    outline.push([x3 + 5, yTop - dustH + 5]);
    outline.push([x4 - 2, yTop - dustH]);
    outline.push([x4, yTop]);
  }

  // Right outer edge down
  outline.push([x4, yBot]);

  // Bottom edge tracing right-to-left
  if (bottomStyle === 'autolock') {
    const fH = W * 0.72;
    // Left bottom flap
    outline.push([x4 - 3, yBot + fH * 0.85]);
    outline.push([x3 + W * 0.4, yBot + fH * 0.55]);
    outline.push([x3, yBot]);
    // Back auto-lock major
    outline.push([x3 - 4, yBot + fH]);
    outline.push([x2 + L * 0.35, yBot + fH]);
    outline.push([x2 + L * 0.22, yBot + fH * 0.45]);
    outline.push([x2, yBot]);
    // Right bottom flap
    outline.push([x2 - 3, yBot + fH * 0.85]);
    outline.push([x1 + W * 0.4, yBot + fH * 0.55]);
    outline.push([x1, yBot]);
    // Front auto-lock major
    outline.push([x1 - 4, yBot + fH]);
    outline.push([x0 + L * 0.35, yBot + fH]);
    outline.push([x0 + L * 0.22, yBot + fH * 0.45]);
    outline.push([x0, yBot]);
  } else if (bottomStyle === 'snaplock') {
    const fH = W * 0.68;
    outline.push([x4 - 4, yBot + fH * 0.75]);
    outline.push([x3 + 4, yBot + fH * 0.75]);
    outline.push([x3, yBot]);
    outline.push([x3 - 6, yBot + fH]);
    outline.push([x2 + 6, yBot + fH]);
    outline.push([x2, yBot]);
    outline.push([x2 - 4, yBot + fH * 0.75]);
    outline.push([x1 + 4, yBot + fH * 0.75]);
    outline.push([x1, yBot]);
    outline.push([x1 - 8, yBot + fH * 0.9]);
    outline.push([x0 + 8, yBot + fH * 0.9]);
    outline.push([x0, yBot]);
  } else if (bottomStyle === 'seal-end' || bottomStyle === 'glued-bottom') {
    const fH = W * 0.65;
    outline.push([x4 - 2, yBot + dustH]);
    outline.push([x3 + 5, yBot + dustH - 5]);
    outline.push([x3, yBot]);
    outline.push([x3 - 2, yBot + fH]);
    outline.push([x2 + 2, yBot + fH]);
    outline.push([x2, yBot]);
    outline.push([x2 - 5, yBot + dustH - 5]);
    outline.push([x1 + 2, yBot + dustH]);
    outline.push([x1, yBot]);
    outline.push([x1 - 2, yBot + fH * 0.92]);
    outline.push([x0 + 2, yBot + fH * 0.92]);
    outline.push([x0, yBot]);
  } else if (isStraight) {
    // Straight tuck: bottom tuck on Back (x2..x3)
    const lidY = yBot + W - t;
    const tuckY = lidY + tuckTongue;
    // Left dust flap
    outline.push([x4 - 2, yBot + dustH]);
    outline.push([x3 + 5, yBot + dustH - 5]);
    outline.push([x3, yBot]);
    // Back bottom lid + tuck
    outline.push([x3, lidY]);
    outline.push([x3 - 4, tuckY - 5]);
    outline.push([x3 - 10, tuckY]);
    outline.push([x2 + 10, tuckY]);
    outline.push([x2 + 4, tuckY - 5]);
    outline.push([x2, lidY]);
    outline.push([x2, yBot]);
    // Right dust flap
    outline.push([x2 - 5, yBot + dustH - 5]);
    outline.push([x1 + 2, yBot + dustH]);
    outline.push([x1, yBot]);
    outline.push([x0, yBot]);
  } else {
    // Reverse tuck: bottom tuck on Front (x0..x1)
    const lidY = yBot + W - t;
    const tuckY = lidY + tuckTongue;
    // Left dust flap
    outline.push([x4 - 2, yBot + dustH]);
    outline.push([x3 + 5, yBot + dustH - 5]);
    outline.push([x3, yBot]);
    // Back bottom clean
    outline.push([x2, yBot]);
    // Right dust flap
    outline.push([x2 - 5, yBot + dustH - 5]);
    outline.push([x1 + 2, yBot + dustH]);
    outline.push([x1, yBot]);
    // Front bottom lid + tuck
    outline.push([x1, lidY]);
    outline.push([x1 - 4, tuckY - 5]);
    outline.push([x1 - 10, tuckY]);
    outline.push([x0 + 10, tuckY]);
    outline.push([x0 + 4, tuckY - 5]);
    outline.push([x0, lidY]);
    outline.push([x0, yBot]);
  }

  outline.push([0, yBot - 6]);

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  // Bleed bounding path (offset envelope)
  const bleedRect: Array<[number, number]> = [
    [-bleed, -bleed],
    [totalW + bleed, -bleed],
    [totalW + bleed, totalH + bleed],
    [-bleed, totalH + bleed],
  ];
  bleedPaths.push(ptsToPath(bleedRect, true));

  // Internal Crease Lines
  addSeg(creaseSegments, creasePaths, x0, yTop, x0, yBot);
  addSeg(creaseSegments, creasePaths, x1, yTop, x1, yBot);
  addSeg(creaseSegments, creasePaths, x2, yTop, x2, yBot);
  addSeg(creaseSegments, creasePaths, x3, yTop, x3, yBot);

  // Top creases
  addSeg(creaseSegments, creasePaths, x1, yTop, x4, yTop);
  if (!hasHangTab && bottomStyle !== 'seal-end') {
    addSeg(creaseSegments, creasePaths, x2, yTop - topLidH + t, x3, yTop - topLidH + t);
  } else if (hasHangTab) {
    const slotPts = makeEuroSlotPts((x2 + x3) / 2, yTop - hangH + 13);
    cutPaths.push(ptsToPath(slotPts, true));
    cutSegments.push(...polyToSegments(slotPts, true));
  }

  // Bottom creases
  if (bottomStyle === 'autolock' || bottomStyle === 'snaplock' || bottomStyle === 'seal-end' || bottomStyle === 'glued-bottom') {
    addSeg(creaseSegments, creasePaths, x0, yBot, x4, yBot);
  } else if (isStraight) {
    addSeg(creaseSegments, creasePaths, x1, yBot, x4, yBot);
    addSeg(creaseSegments, creasePaths, x2, yBot + W - t, x3, yBot + W - t);
  } else {
    addSeg(creaseSegments, creasePaths, x0, yBot, x2, yBot);
    addSeg(creaseSegments, creasePaths, x3, yBot, x4, yBot);
    addSeg(creaseSegments, creasePaths, x0, yBot + W - t, x1, yBot + W - t);
  }

  // Window or Dispenser cutout on Front/Top panel
  if (hasWindow) {
    const padX = Math.max(8, L * 0.16);
    const padY = Math.max(12, H * 0.18);
    const winPts = makeRoundedRectPts(x0 + padX, yTop + padY, Math.max(12, L - padX * 2), Math.max(16, H - padY * 2.2), 6);
    cutPaths.push(ptsToPath(winPts, true));
    cutSegments.push(...polyToSegments(winPts, true));
  }
  if (hasDispenser) {
    if (bottomStyle === 'seal-end') {
      // Top oval tissue-box cutout on Top panel or Front
      const oval = makeOvalPts(x0 + L * 0.5, yTop + H * 0.45, Math.max(12, L * 0.28), Math.max(10, H * 0.18), 24);
      cutPaths.push(ptsToPath(oval, true));
      cutSegments.push(...polyToSegments(oval, true));
    } else {
      // Lower front dispenser scoop cutout
      const dw = Math.max(18, L * 0.54);
      const dh = Math.max(18, H * 0.28);
      const dx = x0 + (L - dw) / 2;
      const dy = yBot - dh - 4;
      const dispPts = makeRoundedRectPts(dx, dy, dw, dh, 8);
      cutPaths.push(ptsToPath(dispPts, true));
      cutSegments.push(...polyToSegments(dispPts, true));
    }
  }

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yBot, x2: x1, y2: yBot, label: `L ${round(L)} mm`, offset: 22 },
    { x1: x1, y1: yBot, x2: x2, y2: yBot, label: `W ${round(W)} mm`, offset: 22 },
    { x1: x4, y1: yTop, x2: x4, y2: yBot, label: `H ${round(H)} mm`, offset: 22 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateMailerRoll(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  const { length: L, width: W, height: H, thickness: t, bleed } = dims;
  const { hasWindow, hasTearStrip } = template.features;
  const ear = Math.max(18, Math.min(38, H * 0.65));
  const rollWall = H * 2 + t * 2;
  const frontWall = H * 2 + t * 2;
  const tuck = Math.max(14, Math.min(26, H * 0.45));
  const wing = Math.max(14, Math.min(28, H * 0.65));

  const xLeftOuter = 0;
  const xBaseL = rollWall;
  const xBaseR = xBaseL + L;
  const xRightOuter = xBaseR + rollWall;

  const yTop = 0;
  const yTuckEnd = yTop + tuck;
  const yLidTop = yTuckEnd;
  const yRearTop = yLidTop + W;
  const yBaseTop = yRearTop + H;
  const yBaseBot = yBaseTop + W;
  const yFrontEnd = yBaseBot + frontWall;

  const totalW = xRightOuter;
  const totalH = yFrontEnd;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  // Mailer single outer contour
  const outline: Array<[number, number]> = [
    // Lid front tuck
    [xBaseL + 8, yTop],
    [xBaseR - 8, yTop],
    [xBaseR, yTop + 6],
    [xBaseR, yLidTop],
    // Lid side wings
    [xBaseR + wing, yLidTop + 6],
    [xBaseR + wing, yRearTop - 6],
    [xBaseR, yRearTop],
    // Right ear
    [xBaseR + ear, yRearTop + 4],
    [xBaseR + ear, yBaseTop],
    // Right double roll wall
    [xRightOuter, yBaseTop + 3],
    [xRightOuter, yBaseBot - 3],
    [xBaseR + ear, yBaseBot],
    [xBaseR + ear, yBaseBot + ear * 0.85],
    [xBaseR, yBaseBot + ear * 0.85],
    [xBaseR, yBaseBot],
    // Front roll wall
    [xBaseR - 4, yBaseBot + H],
    [xBaseR - 4, yFrontEnd],
    [xBaseL + 4, yFrontEnd],
    [xBaseL + 4, yBaseBot + H],
    [xBaseL, yBaseBot],
    // Left ear & double roll wall
    [xBaseL, yBaseBot + ear * 0.85],
    [xBaseL - ear, yBaseBot + ear * 0.85],
    [xBaseL - ear, yBaseBot],
    [xLeftOuter, yBaseBot - 3],
    [xLeftOuter, yBaseTop + 3],
    [xBaseL - ear, yBaseTop],
    [xBaseL - ear, yRearTop + 4],
    [xBaseL, yRearTop],
    // Left lid wing
    [xBaseL - wing, yRearTop - 6],
    [xBaseL - wing, yLidTop + 6],
    [xBaseL, yLidTop],
    [xBaseL, yTop + 6],
  ];

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  // Cut slots between roll wall & side ears
  addSeg(cutSegments, cutPaths, xBaseL, yBaseTop, xBaseL - ear, yBaseTop);
  addSeg(cutSegments, cutPaths, xBaseR, yBaseTop, xBaseR + ear, yBaseTop);
  addSeg(cutSegments, cutPaths, xBaseL, yBaseBot, xBaseL - ear, yBaseBot);
  addSeg(cutSegments, cutPaths, xBaseR, yBaseBot, xBaseR + ear, yBaseBot);

  // Creases
  addSeg(creaseSegments, creasePaths, xBaseL, yLidTop, xBaseR, yLidTop);
  addSeg(creaseSegments, creasePaths, xBaseL, yLidTop, xBaseL, yRearTop);
  addSeg(creaseSegments, creasePaths, xBaseR, yLidTop, xBaseR, yRearTop);
  addSeg(creaseSegments, creasePaths, xBaseL, yRearTop, xBaseR, yRearTop);
  addSeg(creaseSegments, creasePaths, xBaseL, yBaseTop, xBaseR, yBaseTop);
  addSeg(creaseSegments, creasePaths, xBaseL, yBaseBot, xBaseR, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseL, yBaseTop, xBaseL, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseR, yBaseTop, xBaseR, yBaseBot);
  // Double wall fold lines
  addSeg(creaseSegments, creasePaths, xBaseL - H, yBaseTop, xBaseL - H, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseL - H - t * 2, yBaseTop, xBaseL - H - t * 2, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseR + H, yBaseTop, xBaseR + H, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseR + H + t * 2, yBaseTop, xBaseR + H + t * 2, yBaseBot);
  addSeg(creaseSegments, creasePaths, xBaseL + 4, yBaseBot + H, xBaseR - 4, yBaseBot + H);

  // Optional window cutout in top lid (e.g., Bakery Window Box) or tear-strip perforation
  const extraPaths: string[] = [];
  if (hasWindow) {
    const padX = Math.max(12, L * 0.14);
    const padY = Math.max(12, W * 0.16);
    const wx = xBaseL + padX;
    const wy = yLidTop + padY;
    const ww = Math.max(20, L - padX * 2);
    const wh = Math.max(20, W - padY * 2);
    const winPts: Array<[number, number]> = [
      [wx + 6, wy],
      [wx + ww - 6, wy],
      [wx + ww, wy + 6],
      [wx + ww, wy + wh - 6],
      [wx + ww - 6, wy + wh],
      [wx + 6, wy + wh],
      [wx, wy + wh - 6],
      [wx, wy + 6],
    ];
    cutPaths.push(ptsToPath(winPts, true));
    cutSegments.push(...polyToSegments(winPts, true));
  }
  if (hasTearStrip) {
    addSeg(creaseSegments, creasePaths, xBaseL + 6, yTuckEnd * 0.55, xBaseR - 6, yTuckEnd * 0.55);
  }
  void extraPaths;

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const panels: DielinePanelRect[] = [
    { id: 'lid', label: 'Top Lid', face: 'top', rotation: 180, x: xBaseL, y: yLidTop, w: L, h: W },
    { id: 'rear', label: 'Rear', face: 'back', rotation: 0, x: xBaseL, y: yRearTop, w: L, h: H },
    { id: 'base', label: 'Base', face: 'bottom', rotation: 0, x: xBaseL, y: yBaseTop, w: L, h: W },
    { id: 'front', label: 'Front', face: 'front', rotation: 180, x: xBaseL + 4, y: yBaseBot, w: Math.max(10, L - 8), h: H },
    { id: 'right', label: 'Right', face: 'right', rotation: -90, x: xBaseL - H, y: yBaseTop, w: H, h: W },
    { id: 'left', label: 'Left', face: 'left', rotation: 90, x: xBaseR, y: yBaseTop, w: H, h: W },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: xBaseL, y1: yBaseTop, x2: xBaseR, y2: yBaseTop, label: `L ${round(L)} mm`, offset: -14 },
    { x1: xBaseR, y1: yBaseTop, x2: xBaseR, y2: yBaseBot, label: `W ${round(W)} mm`, offset: -18 },
    { x1: xBaseR, y1: yRearTop, x2: xBaseR, y2: yBaseTop, label: `H ${round(H)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateRscSlotted(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const style = template.features.bottomStyle || 'slotted-half';
  const glueW = Math.max(24, Math.min(40, W * 0.25));
  const slotGap = 3;

  let flapH = W * 0.5;
  if (style === 'slotted-overlap') flapH = W * 0.68;
  if (style === 'slotted-full') flapH = W;

  const hasTopFlaps = style !== 'open-top';
  const topExtent = hasTopFlaps ? flapH : 0;

  const x0 = glueW;
  const x1 = x0 + L;
  const x2 = x1 + W;
  const x3 = x2 + L;
  const x4 = x3 + W;

  const yTop = topExtent;
  const yBot = yTop + H;
  const totalW = x4;
  const totalH = yBot + flapH;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const outline: Array<[number, number]> = [
    [0, yTop + 10],
    [x0, yTop],
  ];

  if (hasTopFlaps) {
    const panelsX = [x0, x1, x2, x3, x4];
    for (let i = 0; i < 4; i++) {
      const a = panelsX[i] + (i === 0 ? 0 : slotGap / 2);
      const b = panelsX[i + 1] - (i === 3 ? 0 : slotGap / 2);
      outline.push([a, yTop]);
      outline.push([a, 0]);
      outline.push([b, 0]);
      outline.push([b, yTop]);
    }
  } else {
    outline.push([x4, yTop]);
  }

  outline.push([x4, yBot]);

  const panelsXRev = [x4, x3, x2, x1, x0];
  for (let i = 0; i < 4; i++) {
    const b = panelsXRev[i] - (i === 0 ? 0 : slotGap / 2);
    const a = panelsXRev[i + 1] + (i === 3 ? 0 : slotGap / 2);
    outline.push([b, yBot]);
    outline.push([b, totalH]);
    outline.push([a, totalH]);
    outline.push([a, yBot]);
  }

  outline.push([0, yBot - 10]);

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  // Creases
  addSeg(creaseSegments, creasePaths, x0, yTop, x0, yBot);
  addSeg(creaseSegments, creasePaths, x1, yTop, x1, yBot);
  addSeg(creaseSegments, creasePaths, x2, yTop, x2, yBot);
  addSeg(creaseSegments, creasePaths, x3, yTop, x3, yBot);
  if (hasTopFlaps) addSeg(creaseSegments, creasePaths, x0, yTop, x4, yTop);
  addSeg(creaseSegments, creasePaths, x0, yBot, x4, yBot);

  if (template.features.hasHandHoles) {
    const holeW = Math.min(86, Math.max(36, W * 0.42));
    const holeH = Math.min(26, Math.max(14, H * 0.14));
    for (const cx of [(x1 + x2) / 2, (x3 + x4) / 2]) {
      const hole = makeRoundedRectPts(cx - holeW / 2, yTop + H * 0.22, holeW, holeH, holeH / 2);
      cutPaths.push(ptsToPath(hole, true));
      cutSegments.push(...polyToSegments(hole, true));
    }
  }

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const panels: DielinePanelRect[] = [
    { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H },
    { id: 'right', label: 'Right', face: 'right', x: x1, y: yTop, w: W, h: H },
    { id: 'back', label: 'Back', face: 'back', x: x2, y: yTop, w: L, h: H },
    { id: 'left', label: 'Left', face: 'left', x: x3, y: yTop, w: W, h: H },
    ...(hasTopFlaps ? [{ id: 'top', label: 'Top', face: 'top' as const, x: x2, y: 0, w: L, h: flapH }] : []),
    { id: 'bottom', label: 'Bottom', face: 'bottom', x: x0, y: yBot, w: L, h: flapH },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yTop, x2: x1, y2: yTop, label: `L ${round(L)} mm`, offset: -14 },
    { x1: x1, y1: yTop, x2: x2, y2: yTop, label: `W ${round(W)} mm`, offset: -14 },
    { x1: x4, y1: yTop, x2: x4, y2: yBot, label: `H ${round(H)} mm`, offset: 22 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateTwoPieceTray(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  const { length: L, width: W, height: H, thickness: t, bleed } = dims;
  const isSleeve = Boolean(template.features.isSleeve);
  const gap = 22;

  // Base tray
  const trayX0 = H;
  const trayX1 = trayX0 + L;
  const trayY0 = H;
  const trayY1 = trayY0 + W;
  const trayW = L + H * 2;
  const trayH = W + H * 2;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const ear = Math.min(H * 0.85, 22);
  const trayPts: Array<[number, number]> = [
    [trayX0, 0],
    [trayX1, 0],
    [trayX1, trayY0 - ear],
    [trayX1 + ear, trayY0 - ear],
    [trayX1 + ear, trayY0],
    [trayW, trayY0],
    [trayW, trayY1],
    [trayX1 + ear, trayY1],
    [trayX1 + ear, trayY1 + ear],
    [trayX1, trayY1 + ear],
    [trayX1, trayH],
    [trayX0, trayH],
    [trayX0, trayY1 + ear],
    [trayX0 - ear, trayY1 + ear],
    [trayX0 - ear, trayY1],
    [0, trayY1],
    [0, trayY0],
    [trayX0 - ear, trayY0],
    [trayX0 - ear, trayY0 - ear],
    [trayX0, trayY0 - ear],
  ];
  cutPaths.push(ptsToPath(trayPts, true));
  cutSegments.push(...polyToSegments(trayPts, true));

  addSeg(creaseSegments, creasePaths, trayX0, trayY0, trayX1, trayY0);
  addSeg(creaseSegments, creasePaths, trayX0, trayY1, trayX1, trayY1);
  addSeg(creaseSegments, creasePaths, trayX0, trayY0, trayX0, trayY1);
  addSeg(creaseSegments, creasePaths, trayX1, trayY0, trayX1, trayY1);

  let totalW = trayW;
  let totalH = trayH;
  const panels: DielinePanelRect[] = [
    { id: 'tray-base', label: 'Tray Base', face: 'bottom', rotation: 0, x: trayX0, y: trayY0, w: L, h: W },
    { id: 'tray-front', label: 'Front', colorOnlyFace: 'front', rotation: 180, x: trayX0, y: trayY1, w: L, h: H },
    { id: 'tray-back', label: 'Back', colorOnlyFace: 'back', rotation: 0, x: trayX0, y: 0, w: L, h: H },
    {
      id: 'tray-right',
      label: 'Right',
      ...(isSleeve ? { face: 'right' as const } : { colorOnlyFace: 'right' as const }),
      rotation: -90,
      x: 0,
      y: trayY0,
      w: H,
      h: W,
    },
    {
      id: 'tray-left',
      label: 'Left',
      ...(isSleeve ? { face: 'left' as const } : { colorOnlyFace: 'left' as const }),
      rotation: 90,
      x: trayX1,
      y: trayY0,
      w: H,
      h: W,
    },
  ];

  if (isSleeve) {
    // Sleeve wrap to the right
    const sX = trayW + gap;
    const glue = 14;
    const sL = L + 2 * t + 1;
    const sH = H + 2 * t + 1;
    const sW = W + 2 * t + 1;
    const sleeveH = sW * 2 + sH * 2 + glue;
    const sleevePts: Array<[number, number]> = [
      [sX, 0],
      [sX + sL, 0],
      [sX + sL, sleeveH],
      [sX, sleeveH],
    ];
    cutPaths.push(ptsToPath(sleevePts, true));
    cutSegments.push(...polyToSegments(sleevePts, true));

    const cy1 = sW;
    const cy2 = cy1 + sH;
    const cy3 = cy2 + sW;
    const cy4 = cy3 + sH;
    addSeg(creaseSegments, creasePaths, sX, cy1, sX + sL, cy1);
    addSeg(creaseSegments, creasePaths, sX, cy2, sX + sL, cy2);
    addSeg(creaseSegments, creasePaths, sX, cy3, sX + sL, cy3);
    addSeg(creaseSegments, creasePaths, sX, cy4, sX + sL, cy4);

    panels.push(
      { id: 'sleeve-top', label: 'Sleeve Top', face: 'top', rotation: 0, x: sX, y: 0, w: sL, h: sW },
      { id: 'sleeve-front', label: 'Sleeve Front', face: 'front', rotation: 0, x: sX, y: cy1, w: sL, h: sH },
      { id: 'sleeve-bottom', label: 'Sleeve Bottom', face: 'bottom', rotation: 0, x: sX, y: cy2, w: sL, h: sW },
      { id: 'sleeve-back', label: 'Sleeve Back', face: 'back', rotation: 180, x: sX, y: cy3, w: sL, h: sH }
    );
    totalW = sX + sL;
    totalH = Math.max(trayH, sleeveH);
  } else {
    // Telescope lid to the right
    const lidH = Math.max(16, H * 0.72);
    const lX0 = trayW + gap + lidH;
    const lL = L + t * 2 + 2;
    const lW = W + t * 2 + 2;
    const lX1 = lX0 + lL;
    const lY0 = lidH;
    const lY1 = lY0 + lW;
    const lOuterR = lX1 + lidH;
    const lOuterB = lY1 + lidH;
    const lEar = Math.min(lidH * 0.85, 18);

    const lidPts: Array<[number, number]> = [
      [lX0, 0],
      [lX1, 0],
      [lX1, lY0 - lEar],
      [lX1 + lEar, lY0 - lEar],
      [lX1 + lEar, lY0],
      [lOuterR, lY0],
      [lOuterR, lY1],
      [lX1 + lEar, lY1],
      [lX1 + lEar, lY1 + lEar],
      [lX1, lY1 + lEar],
      [lX1, lOuterB],
      [lX0, lOuterB],
      [lX0, lY1 + lEar],
      [lX0 - lEar, lY1 + lEar],
      [lX0 - lEar, lY1],
      [trayW + gap, lY1],
      [trayW + gap, lY0],
      [lX0 - lEar, lY0],
      [lX0 - lEar, lY0 - lEar],
      [lX0, lY0 - lEar],
    ];
    cutPaths.push(ptsToPath(lidPts, true));
    cutSegments.push(...polyToSegments(lidPts, true));

    addSeg(creaseSegments, creasePaths, lX0, lY0, lX1, lY0);
    addSeg(creaseSegments, creasePaths, lX0, lY1, lX1, lY1);
    addSeg(creaseSegments, creasePaths, lX0, lY0, lX0, lY1);
    addSeg(creaseSegments, creasePaths, lX1, lY0, lX1, lY1);

    if (template.features.hasWindow) {
      const padX = Math.max(10, lL * 0.15);
      const padY = Math.max(10, lW * 0.15);
      const winPts = makeRoundedRectPts(lX0 + padX, lY0 + padY, Math.max(16, lL - padX * 2), Math.max(16, lW - padY * 2), 6);
      cutPaths.push(ptsToPath(winPts, true));
      cutSegments.push(...polyToSegments(winPts, true));
    }

    if (template.features.hasHandHoles) {
      const hw = Math.min(72, Math.max(30, W * 0.42));
      const hh = Math.min(24, Math.max(12, H * 0.3));
      for (const cx of [H / 2, trayX1 + H / 2]) {
        const hole = makeRoundedRectPts(cx - hh / 2, trayY0 + (W - hw) / 2, hh, hw, hh / 2);
        cutPaths.push(ptsToPath(hole, true));
        cutSegments.push(...polyToSegments(hole, true));
      }
    }

    panels.push(
      { id: 'lid-top', label: 'Lid Top', face: 'top', rotation: 0, x: lX0, y: lY0, w: lL, h: lW },
      { id: 'lid-back', label: 'Lid Back', face: 'back', rotation: 180, x: lX0, y: 0, w: lL, h: lidH },
      { id: 'lid-front', label: 'Lid Front', face: 'front', rotation: 0, x: lX0, y: lY1, w: lL, h: lidH },
      { id: 'lid-left', label: 'Lid Left', face: 'left', rotation: 90, x: trayW + gap, y: lY0, w: lidH, h: lW },
      { id: 'lid-right', label: 'Lid Right', face: 'right', rotation: -90, x: lX1, y: lY0, w: lidH, h: lW }
    );
    totalW = lOuterR;
    totalH = Math.max(trayH, lOuterB);
  }

  if (isSleeve && template.features.hasWindow) {
    const sX = trayW + gap;
    const sL = L + 2 * t + 1;
    const sW = W + 2 * t + 1;
    const winPts = makeRoundedRectPts(sX + sL * 0.16, sW * 0.16, sL * 0.68, sW * 0.68, 6);
    cutPaths.push(ptsToPath(winPts, true));
    cutSegments.push(...polyToSegments(winPts, true));
  }

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const dimensions: DielineDimensionNote[] = [
    { x1: trayX0, y1: trayY0, x2: trayX1, y2: trayY0, label: `L ${round(L)} mm`, offset: -12 },
    { x1: trayX0, y1: trayY0, x2: trayX0, y2: trayY1, label: `W ${round(W)} mm`, offset: -12 },
    { x1: 0, y1: trayY0, x2: trayX0, y2: trayY0, label: `H ${round(H)} mm`, offset: -12 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 2,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateDisplayPdq(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const hasHeader = Boolean(template.features.hasHeader);
  const headerH = hasHeader ? Math.max(55, H * 0.85) : 0;
  const frontLipH = hasHeader ? Math.max(22, H * 0.42) : H;

  const x0 = H;
  const x1 = x0 + L;
  const totalW = x1 + H;

  const yRearTop = headerH;
  const yBaseTop = yRearTop + H;
  const yBaseBot = yBaseTop + W;
  const totalH = yBaseBot + frontLipH;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const ear = Math.min(H * 0.78, 24);
  const pts: Array<[number, number]> = [
    [x0 + (hasHeader ? 8 : 0), 0],
    [x1 - (hasHeader ? 8 : 0), 0],
    ...(hasHeader
      ? ([
          [x1, 10],
          [x1, yRearTop],
        ] as Array<[number, number]>)
      : []),
    [x1, yBaseTop - ear],
    [x1 + ear, yBaseTop - ear],
    [x1 + ear, yBaseTop],
    [totalW, yBaseTop],
    [totalW, yBaseBot - (hasHeader ? H - frontLipH : 0)],
    ...(hasHeader ? ([[x1 + H * 0.3, yBaseBot]] as Array<[number, number]>) : [[totalW, yBaseBot] as [number, number]]),
    [x1 + ear, yBaseBot],
    [x1 + ear, yBaseBot + ear * 0.8],
    [x1, yBaseBot + ear * 0.8],
    [x1, totalH],
    [x0, totalH],
    [x0, yBaseBot + ear * 0.8],
    [x0 - ear, yBaseBot + ear * 0.8],
    [x0 - ear, yBaseBot],
    ...(hasHeader ? ([[x0 - H * 0.3, yBaseBot]] as Array<[number, number]>) : [[0, yBaseBot] as [number, number]]),
    [0, yBaseBot - (hasHeader ? H - frontLipH : 0)],
    [0, yBaseTop],
    [x0 - ear, yBaseTop],
    [x0 - ear, yBaseTop - ear],
    [x0, yBaseTop - ear],
    ...(hasHeader
      ? ([
          [x0, yRearTop],
          [x0, 10],
        ] as Array<[number, number]>)
      : []),
  ];

  cutPaths.push(ptsToPath(pts, true));
  cutSegments.push(...polyToSegments(pts, true));

  if (hasHeader) {
    addSeg(creaseSegments, creasePaths, x0, yRearTop, x1, yRearTop);
  }
  addSeg(creaseSegments, creasePaths, x0, yBaseTop, x1, yBaseTop);
  addSeg(creaseSegments, creasePaths, x0, yBaseBot, x1, yBaseBot);
  addSeg(creaseSegments, creasePaths, x0, yBaseTop, x0, yBaseBot);
  addSeg(creaseSegments, creasePaths, x1, yBaseTop, x1, yBaseBot);

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const panels: DielinePanelRect[] = [
    { id: 'base', label: 'Base', face: 'bottom', rotation: 0, x: x0, y: yBaseTop, w: L, h: W },
    { id: 'rear', label: 'Rear', face: 'back', rotation: 0, x: x0, y: yRearTop, w: L, h: H },
    { id: 'front', label: 'Front', face: 'front', rotation: 180, x: x0, y: yBaseBot, w: L, h: frontLipH },
    { id: 'right', label: 'Right', face: 'right', rotation: -90, x: 0, y: yBaseTop, w: H, h: W },
    { id: 'left', label: 'Left', face: 'left', rotation: 90, x: x1, y: yBaseTop, w: H, h: W },
    ...(hasHeader ? [{ id: 'header', label: 'Header', face: 'top' as const, rotation: 0 as const, x: x0, y: 0, w: L, h: headerH }] : []),
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yBaseTop, x2: x1, y2: yBaseTop, label: `L ${round(L)} mm`, offset: -14 },
    { x1: x0, y1: yBaseTop, x2: x0, y2: yBaseBot, label: `W ${round(W)} mm`, offset: -14 },
    { x1: 0, y1: yBaseTop, x2: x0, y2: yBaseTop, label: `H ${round(H)} mm`, offset: -14 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateGableBox(dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const glueW = Math.max(12, Math.min(20, W * 0.25));
  const roofH = Math.max(24, W * 0.45);
  const handleH = Math.max(22, Math.min(34, W * 0.34));
  const botH = W * 0.65;

  const x0 = glueW;
  const x1 = x0 + L;
  const x2 = x1 + W;
  const x3 = x2 + L;
  const x4 = x3 + W;

  const yTop = handleH + roofH;
  const yBot = yTop + H;
  const totalW = x4;
  const totalH = yBot + botH;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const outline: Array<[number, number]> = [
    [0, yTop + 6],
    [x0, yTop],
    // Front roof + handle
    [x0, roofH],
    [x0 + 8, 0],
    [x1 - 8, 0],
    [x1, roofH],
    [x1, yTop],
    // Right gable triangle
    [(x1 + x2) / 2, roofH],
    [x2, yTop],
    // Back roof + handle
    [x2, roofH],
    [x2 + 8, 0],
    [x3 - 8, 0],
    [x3, roofH],
    [x3, yTop],
    // Left gable triangle
    [(x3 + x4) / 2, roofH],
    [x4, yTop],
    [x4, yBot],
    // Bottom snap-lock flaps
    [x4 - 4, yBot + botH * 0.78],
    [x3 + 4, yBot + botH * 0.78],
    [x3, yBot],
    [x3 - 6, yBot + botH],
    [x2 + 6, yBot + botH],
    [x2, yBot],
    [x2 - 4, yBot + botH * 0.78],
    [x1 + 4, yBot + botH * 0.78],
    [x1, yBot],
    [x1 - 8, yBot + botH * 0.9],
    [x0 + 8, yBot + botH * 0.9],
    [x0, yBot],
    [0, yBot - 6],
  ];

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  // Handle punchouts on Front and Back handles
  for (const cx of [(x0 + x1) / 2, (x2 + x3) / 2]) {
    const hw = Math.min(L * 0.44, 64);
    const hh = Math.min(handleH * 0.44, 14);
    const hx = cx - hw / 2;
    const hy = (handleH - hh) / 2;
    const hole: Array<[number, number]> = [
      [hx + 4, hy],
      [hx + hw - 4, hy],
      [hx + hw, hy + 4],
      [hx + hw, hy + hh - 4],
      [hx + hw - 4, hy + hh],
      [hx + 4, hy + hh],
      [hx, hy + hh - 4],
      [hx, hy + 4],
    ];
    cutPaths.push(ptsToPath(hole, true));
    cutSegments.push(...polyToSegments(hole, true));
  }

  // Creases
  addSeg(creaseSegments, creasePaths, x0, yTop, x0, yBot);
  addSeg(creaseSegments, creasePaths, x1, yTop, x1, yBot);
  addSeg(creaseSegments, creasePaths, x2, yTop, x2, yBot);
  addSeg(creaseSegments, creasePaths, x3, yTop, x3, yBot);
  addSeg(creaseSegments, creasePaths, x0, yTop, x4, yTop);
  addSeg(creaseSegments, creasePaths, x0, roofH, x1, roofH);
  addSeg(creaseSegments, creasePaths, x2, roofH, x3, roofH);
  addSeg(creaseSegments, creasePaths, x0, yBot, x4, yBot);

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const panels: DielinePanelRect[] = [
    { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H },
    { id: 'right', label: 'Right', face: 'right', x: x1, y: yTop, w: W, h: H },
    { id: 'back', label: 'Back', face: 'back', x: x2, y: yTop, w: L, h: H },
    { id: 'left', label: 'Left', face: 'left', x: x3, y: yTop, w: W, h: H },
    { id: 'top-front', label: 'Top', face: 'top', x: x0, y: roofH, w: L, h: yTop - roofH },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yBot, x2: x1, y2: yBot, label: `L ${round(L)} mm`, offset: 22 },
    { x1: x1, y1: yBot, x2: x2, y2: yBot, label: `W ${round(W)} mm`, offset: 22 },
    { x1: x4, y1: yTop, x2: x4, y2: yBot, label: `H ${round(H)} mm`, offset: 22 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generatePillowBox(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const glueW = 12;
  const arcBulge = Math.max(12, Math.min(28, H * 0.65));

  const x0 = glueW;
  const x1 = x0 + W;
  const x2 = x1 + W;

  const yTop = arcBulge;
  const yBot = yTop + L;
  const totalW = x2;
  const totalH = yBot + arcBulge;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const segsPerArc = 12;
  const outline: Array<[number, number]> = [[0, yTop + 6], [x0, yTop]];

  for (let i = 1; i <= segsPerArc; i++) {
    const t = i / segsPerArc;
    outline.push([x0 + W * t, yTop - Math.sin(t * Math.PI) * arcBulge]);
  }
  for (let i = 1; i <= segsPerArc; i++) {
    const t = i / segsPerArc;
    outline.push([x1 + W * t, yTop - Math.sin(t * Math.PI) * arcBulge]);
  }
  outline.push([x2, yBot]);
  for (let i = 1; i <= segsPerArc; i++) {
    const t = i / segsPerArc;
    outline.push([x2 - W * t, yBot + Math.sin(t * Math.PI) * arcBulge]);
  }
  for (let i = 1; i <= segsPerArc; i++) {
    const t = i / segsPerArc;
    outline.push([x1 - W * t, yBot + Math.sin(t * Math.PI) * arcBulge]);
  }
  outline.push([0, yBot - 6]);

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  addSeg(creaseSegments, creasePaths, x0, yTop, x0, yBot);
  addSeg(creaseSegments, creasePaths, x1, yTop, x1, yBot);

  for (const [ax, bx] of [
    [x0, x1],
    [x1, x2],
  ]) {
    const topCurve: Array<[number, number]> = [];
    const botCurve: Array<[number, number]> = [];
    for (let i = 0; i <= segsPerArc; i++) {
      const t = i / segsPerArc;
      const x = ax + (bx - ax) * t;
      topCurve.push([x, yTop + Math.sin(t * Math.PI) * (arcBulge * 0.85)]);
      botCurve.push([x, yBot - Math.sin(t * Math.PI) * (arcBulge * 0.85)]);
    }
    creasePaths.push(ptsToPath(topCurve, false));
    creasePaths.push(ptsToPath(botCurve, false));
    creaseSegments.push(...polyToSegments(topCurve, false));
    creaseSegments.push(...polyToSegments(botCurve, false));
  }

  if (template.features.hasWindow) {
    const winPts = makeRoundedRectPts(x0 + W * 0.18, yTop + L * 0.22, W * 0.64, L * 0.56, 8);
    cutPaths.push(ptsToPath(winPts, true));
    cutSegments.push(...polyToSegments(winPts, true));
  }

  bleedPaths.push(
    ptsToPath(
      [
        [-bleed, -bleed],
        [totalW + bleed, -bleed],
        [totalW + bleed, totalH + bleed],
        [-bleed, totalH + bleed],
      ],
      true
    )
  );

  const panels: DielinePanelRect[] = [
    { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: W, h: L },
    { id: 'back', label: 'Back', face: 'back', x: x1, y: yTop, w: W, h: L },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yTop, x2: x1, y2: yTop, label: `W ${round(W)} mm`, offset: -14 },
    { x1: x2, y1: yTop, x2: x2, y2: yBot, label: `L ${round(L)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateOpenSleeve(dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const glueW = Math.max(10, Math.min(18, H * 0.35));
  const x0 = glueW;
  const x1 = x0 + L;
  const x2 = x1 + H;
  const x3 = x2 + L;
  const x4 = x3 + H;
  const totalW = x4;
  const totalH = W;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const outline: Array<[number, number]> = [
    [0, 5],
    [x0, 0],
    [x4, 0],
    [x4, totalH],
    [x0, totalH],
    [0, totalH - 5],
  ];
  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  addSeg(creaseSegments, creasePaths, x0, 0, x0, totalH);
  addSeg(creaseSegments, creasePaths, x1, 0, x1, totalH);
  addSeg(creaseSegments, creasePaths, x2, 0, x2, totalH);
  addSeg(creaseSegments, creasePaths, x3, 0, x3, totalH);

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));

  const panels: DielinePanelRect[] = [
    { id: 'top', label: 'Top', face: 'top', rotation: 0, x: x0, y: 0, w: L, h: W },
    { id: 'right', label: 'Right', face: 'right', rotation: -90, x: x1, y: 0, w: H, h: W },
    { id: 'bottom', label: 'Bottom', face: 'bottom', rotation: 180, x: x2, y: 0, w: L, h: W },
    { id: 'left', label: 'Left', face: 'left', rotation: 90, x: x3, y: 0, w: H, h: W },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: totalH, x2: x1, y2: totalH, label: `L ${round(L)} mm`, offset: 18 },
    { x1: x4, y1: 0, x2: x4, y2: totalH, label: `W ${round(W)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generatePrismBox(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const sides = template.features.prismSides || 6;
  const { length: D, height: H, bleed } = dims;
  const outerR = Math.max(15, D / 2);
  const sideW = 2 * outerR * Math.sin(Math.PI / sides);
  const apothem = outerR * Math.cos(Math.PI / sides);
  const glueW = Math.max(10, sideW * 0.35);
  const dustH = Math.max(12, sideW * 0.55);
  const lidSkirt = Math.max(14, Math.min(34, H * 0.28));

  const yTop = apothem * 2 + 12;
  const yBot = yTop + H;
  const bodyW = glueW + sideW * sides;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];
  const panels: DielinePanelRect[] = [];

  // Body strip + bottom flaps
  const bodyOutline: Array<[number, number]> = [[0, yTop + 6], [glueW, yTop], [bodyW, yTop], [bodyW, yBot]];
  for (let i = sides - 1; i >= 0; i--) {
    const sx = glueW + i * sideW;
    const ex = sx + sideW;
    bodyOutline.push([ex - 3, yBot + dustH]);
    bodyOutline.push([sx + 3, yBot + dustH]);
    bodyOutline.push([sx, yBot]);
  }
  bodyOutline.push([0, yBot - 6]);
  cutPaths.push(ptsToPath(bodyOutline, true));
  cutSegments.push(...polyToSegments(bodyOutline, true));

  const faceOrder: Array<'front' | 'right' | 'back' | 'left'> = ['front', 'right', 'back', 'left'];
  for (let i = 0; i < sides; i++) {
    const sx = glueW + i * sideW;
    addSeg(creaseSegments, creasePaths, sx, yTop, sx, yBot);
    if (i < 4) {
      panels.push({ id: `side-${i}`, label: `Face ${i + 1}`, face: faceOrder[i], x: sx, y: yTop, w: sideW, h: H });
    }
  }
  addSeg(creaseSegments, creasePaths, glueW, yBot, bodyW, yBot);

  // Separate N-sided Telescoping Lid piece above
  const lidCx = glueW + sideW * sides * 0.5;
  const lidCy = apothem + 6;
  const lidVerts: Array<[number, number]> = [];
  const lidOuter: Array<[number, number]> = [];
  const rLid = outerR * 1.04;
  for (let i = 0; i < sides; i++) {
    const a1 = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const a2 = ((i + 1) / sides) * Math.PI * 2 - Math.PI / 2;
    const p1: [number, number] = [lidCx + Math.cos(a1) * rLid, lidCy + Math.sin(a1) * rLid];
    const p2: [number, number] = [lidCx + Math.cos(a2) * rLid, lidCy + Math.sin(a2) * rLid];
    lidVerts.push(p1);
    const nx = Math.cos((a1 + a2) / 2);
    const ny = Math.sin((a1 + a2) / 2);
    lidOuter.push([p1[0] + nx * lidSkirt, p1[1] + ny * lidSkirt]);
    lidOuter.push([p2[0] + nx * lidSkirt, p2[1] + ny * lidSkirt]);
  }
  cutPaths.push(ptsToPath(lidOuter, true));
  cutSegments.push(...polyToSegments(lidOuter, true));
  creasePaths.push(ptsToPath(lidVerts, true));
  creaseSegments.push(...polyToSegments(lidVerts, true));

  panels.push({
    id: 'lid-top',
    label: 'Lid Top',
    face: 'top',
    x: lidCx - apothem,
    y: lidCy - apothem,
    w: apothem * 2,
    h: apothem * 2,
  });

  const totalW = Math.max(bodyW, lidCx + rLid + lidSkirt);
  const totalH = yBot + dustH;

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));

  const dimensions: DielineDimensionNote[] = [
    { x1: glueW, y1: yTop, x2: glueW + sideW, y2: yTop, label: `Face ${round(sideW)} mm`, offset: -12 },
    { x1: bodyW, y1: yTop, x2: bodyW, y2: yBot, label: `H ${round(H)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 2,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generatePyramidBox(dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const baseW = Math.max(30, L);
  const baseD = Math.max(30, W);
  const slant = Math.sqrt(H * H + Math.pow(baseW / 2, 2));
  const cx = slant + 16;
  const cy = slant + 16;
  const x0 = cx - baseW / 2;
  const x1 = cx + baseW / 2;
  const y0 = cy - baseD / 2;
  const y1 = cy + baseD / 2;

  const totalW = cx + slant + 16;
  const totalH = cy + slant + 16;

  const outline: Array<[number, number]> = [
    [x0, y0],
    [cx - 6, y0 - slant],
    [cx + 6, y0 - slant],
    [x1, y0],
    [x1 + slant, cy - 6],
    [x1 + slant, cy + 6],
    [x1, y1],
    [cx + 6, y1 + slant],
    [cx - 6, y1 + slant],
    [x0, y1],
    [x0 - slant, cy + 6],
    [x0 - slant, cy - 6],
  ];

  const cutPaths = [ptsToPath(outline, true)];
  const cutSegments = polyToSegments(outline, true);
  const creasePaths: string[] = [];
  const creaseSegments: DielineSegment[] = [];
  addSeg(creaseSegments, creasePaths, x0, y0, x1, y0);
  addSeg(creaseSegments, creasePaths, x1, y0, x1, y1);
  addSeg(creaseSegments, creasePaths, x1, y1, x0, y1);
  addSeg(creaseSegments, creasePaths, x0, y1, x0, y0);

  const bleedPaths = [ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true)];
  const panels: DielinePanelRect[] = [
    { id: 'base', label: 'Base', face: 'bottom', rotation: 0, x: x0, y: y0, w: baseW, h: baseD },
    { id: 'front', label: 'Front', face: 'front', rotation: 180, x: x0, y: y1, w: baseW, h: slant * 0.7 },
    { id: 'back', label: 'Back', face: 'back', rotation: 0, x: x0, y: y0 - slant * 0.7, w: baseW, h: slant * 0.7 },
    { id: 'right', label: 'Right', face: 'right', rotation: -90, x: x0 - slant * 0.7, y: y0, w: slant * 0.7, h: baseD },
    { id: 'left', label: 'Left', face: 'left', rotation: 90, x: x1, y: y0, w: slant * 0.7, h: baseD },
  ];
  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: y0, x2: x1, y2: y0, label: `L ${round(baseW)} mm`, offset: -12 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateClamshellOyster(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const isOyster = Boolean(template.features.isOyster);
  const flare = isOyster ? Math.max(10, H * 0.16) : Math.max(8, H * 0.18);
  const flapH = isOyster ? Math.max(24, W * 0.48) : W;

  const x0 = H + flare;
  const x1 = x0 + L;
  const totalW = x1 + H + flare;

  const yRear = flapH;
  const yBaseTop = yRear + H;
  const yBaseBot = yBaseTop + W;
  const totalH = yBaseBot + H + (isOyster ? flapH : W + 14);

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  const outline: Array<[number, number]> = [
    [x0 - flare * 0.5, 0],
    [x1 + flare * 0.5, 0],
    [x1 + flare, yRear],
    [x1 + flare, yBaseTop - 8],
    [totalW, yBaseTop],
    [totalW, yBaseBot],
    [x1 + flare, yBaseBot + 8],
    [x1 + flare, totalH - 8],
    [x1, totalH],
    [x0, totalH],
    [x0 - flare, totalH - 8],
    [x0 - flare, yBaseBot + 8],
    [0, yBaseBot],
    [0, yBaseTop],
    [x0 - flare, yBaseTop - 8],
    [x0 - flare, yRear],
  ];

  cutPaths.push(ptsToPath(outline, true));
  cutSegments.push(...polyToSegments(outline, true));

  addSeg(creaseSegments, creasePaths, x0, yBaseTop, x1, yBaseTop);
  addSeg(creaseSegments, creasePaths, x0, yBaseBot, x1, yBaseBot);
  addSeg(creaseSegments, creasePaths, x0, yBaseTop, x0, yBaseBot);
  addSeg(creaseSegments, creasePaths, x1, yBaseTop, x1, yBaseBot);
  addSeg(creaseSegments, creasePaths, x0 - flare * 0.5, yRear, x1 + flare * 0.5, yRear);
  addSeg(creaseSegments, creasePaths, x0, yBaseBot + H, x1, yBaseBot + H);

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));

  const panels: DielinePanelRect[] = [
    { id: 'base', label: 'Base', face: 'bottom', rotation: 0, x: x0, y: yBaseTop, w: L, h: W },
    { id: 'front', label: 'Front', face: 'front', rotation: 180, x: x0, y: yBaseBot, w: L, h: H },
    { id: 'back', label: 'Back', face: 'back', rotation: 0, x: x0, y: yRear, w: L, h: H },
    { id: 'right', label: 'Right', face: 'right', rotation: -90, x: 0, y: yBaseTop, w: H, h: W },
    { id: 'left', label: 'Left', face: 'left', rotation: 90, x: x1 + flare, y: yBaseTop, w: H, h: W },
    { id: 'top', label: 'Top', face: 'top', rotation: isOyster ? 180 : 0, x: x0, y: isOyster ? 0 : yBaseBot + H, w: L, h: flapH },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: x0, y1: yBaseTop, x2: x1, y2: yBaseTop, label: `L ${round(L)} mm`, offset: -12 },
    { x1: x0, y1: yBaseTop, x2: x0, y2: yBaseBot, label: `W ${round(W)} mm`, offset: -12 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateCylinderTube(dims: BoxDimensions): GeneratedDieline {
  const { length: D, height: H, bleed } = dims;
  const circ = Math.max(40, Math.PI * D);
  const r = Math.max(12, D / 2);
  const rLid = r + 2;
  const gap = 16;

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  // 1. Body wrap sheet
  const wrapPts = makeRoundedRectPts(0, 0, circ, H, 0);
  cutPaths.push(ptsToPath(wrapPts, true));
  cutSegments.push(...polyToSegments(wrapPts, true));

  // 2. Top slip-lid disc + skirt ring
  const cx = circ + gap + rLid + 8;
  const cyTop = rLid + 8;
  const lidPts = makeCirclePts(cx, cyTop, rLid + 12, 32);
  const lidCrease = makeCirclePts(cx, cyTop, rLid, 32);
  cutPaths.push(ptsToPath(lidPts, true));
  cutSegments.push(...polyToSegments(lidPts, true));
  creasePaths.push(ptsToPath(lidCrease, true));
  creaseSegments.push(...polyToSegments(lidCrease, true));

  // 3. Bottom base disc
  const cyBot = cyTop + rLid * 2 + 28;
  const botPts = makeCirclePts(cx, cyBot, r + 4, 32);
  const botCrease = makeCirclePts(cx, cyBot, r, 32);
  cutPaths.push(ptsToPath(botPts, true));
  cutSegments.push(...polyToSegments(botPts, true));
  creasePaths.push(ptsToPath(botCrease, true));
  creaseSegments.push(...polyToSegments(botCrease, true));

  const totalW = Math.max(circ, cx + rLid + 14);
  const totalH = Math.max(H, cyBot + r + 8);

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));

  const panels: DielinePanelRect[] = [
    { id: 'wrap', label: 'Wrap Body', face: 'front', x: 0, y: 0, w: circ, h: H },
    { id: 'lid', label: 'Top Disc', face: 'top', x: cx - rLid, y: cyTop - rLid, w: rLid * 2, h: rLid * 2 },
  ];

  const dimensions: DielineDimensionNote[] = [
    { x1: 0, y1: H, x2: circ, y2: H, label: `pi*D ${round(circ)} mm`, offset: 18 },
    { x1: circ, y1: 0, x2: circ, y2: H, label: `H ${round(H)} mm`, offset: 16 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 3,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generatePouchBag(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const { length: L, width: W, height: H, bleed } = dims;
  const style = template.features.bagStyle || 'doypack';
  const isCarrierBag = style === 'shopping' || style === 'sos' || style === 'diecut-handle' || style === 'wine-bag';

  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];
  const panels: DielinePanelRect[] = [];

  let totalW = L;
  let totalH = H;

  if (isCarrierBag) {
    const glueW = Math.max(12, Math.min(22, W * 0.28));
    const hemH = style === 'shopping' || style === 'wine-bag' ? Math.max(24, W * 0.35) : 0;
    const botH = Math.max(28, W * 0.72);
    const x0 = glueW;
    const x1 = x0 + L;
    const x2 = x1 + W;
    const x3 = x2 + L;
    const x4 = x3 + W;
    const yTop = hemH;
    const yBot = yTop + H;
    totalW = x4;
    totalH = yBot + botH;

    const outline: Array<[number, number]> = [
      [0, yTop + 6],
      [x0, yTop],
      [x0, 0],
      [x4, 0],
      [x4, totalH],
      [x0, totalH],
      [x0, yBot],
      [0, yBot - 6],
    ];
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));

    addSeg(creaseSegments, creasePaths, x0, 0, x0, yBot);
    addSeg(creaseSegments, creasePaths, x1, 0, x1, totalH);
    addSeg(creaseSegments, creasePaths, x2, 0, x2, totalH);
    addSeg(creaseSegments, creasePaths, x3, 0, x3, totalH);
    addSeg(creaseSegments, creasePaths, x1 + W / 2, 0, x1 + W / 2, yBot);
    addSeg(creaseSegments, creasePaths, x3 + W / 2, 0, x3 + W / 2, yBot);
    if (hemH > 0) addSeg(creaseSegments, creasePaths, x0, yTop, x4, yTop);
    addSeg(creaseSegments, creasePaths, x0, yBot, x4, yBot);

    if (style === 'diecut-handle') {
      const hw = Math.min(82, L * 0.42);
      for (const cx of [x0 + L / 2, x2 + L / 2]) {
        const hole = makeRoundedRectPts(cx - hw / 2, yTop + 18, hw, 18, 9);
        cutPaths.push(ptsToPath(hole, true));
        cutSegments.push(...polyToSegments(hole, true));
      }
    }

    panels.push(
      { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H },
      { id: 'right', label: 'Gusset R', face: 'right', x: x1, y: yTop, w: W, h: H },
      { id: 'back', label: 'Back', face: 'back', x: x2, y: yTop, w: L, h: H },
      { id: 'left', label: 'Gusset L', face: 'left', x: x3, y: yTop, w: W, h: H }
    );
  } else {
    // Pouches (Doypack, Flat-Bottom, Side-Gusset, 3-Side Seal, Flow-Wrap, Poly Mailer)
    const seal = 10;
    const gusset = style === '3side-seal' || style === 'poly-mailer' ? 0 : Math.max(18, W * 0.5);
    const x0 = 0;
    const x1 = L;
    const x2 = L * 2;
    const yTop = 0;
    const yBot = H;
    totalW = x2;
    totalH = H + gusset;

    const pouchPts = makeRoundedRectPts(x0, yTop, totalW, totalH, 4);
    cutPaths.push(ptsToPath(pouchPts, true));
    cutSegments.push(...polyToSegments(pouchPts, true));

    // Fold crease between Front and Back + Bottom gusset + perimeter seal zone
    addSeg(creaseSegments, creasePaths, x1, yTop, x1, totalH);
    addSeg(creaseSegments, creasePaths, seal, seal, totalW - seal, seal);
    addSeg(creaseSegments, creasePaths, x0, yBot, totalW, yBot);

    if (template.features.hasHangTab) {
      const slot = makeEuroSlotPts(L / 2, 16);
      cutPaths.push(ptsToPath(slot, true));
      cutSegments.push(...polyToSegments(slot, true));
    }
    if (template.features.hasWindow) {
      const winPts = makeRoundedRectPts(L * 0.2, H * 0.34, L * 0.6, H * 0.32, 6);
      cutPaths.push(ptsToPath(winPts, true));
      cutSegments.push(...polyToSegments(winPts, true));
    }

    panels.push(
      { id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H },
      { id: 'back', label: 'Back', face: 'back', x: x1, y: yTop, w: L, h: H }
    );
  }

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));
  const dimensions: DielineDimensionNote[] = [
    { x1: 0, y1: totalH, x2: L, y2: totalH, label: `L ${round(L)} mm`, offset: 18 },
    { x1: totalW, y1: 0, x2: totalW, y2: H, label: `H ${round(H)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

function generateLabelVessel(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const { length: D, width: W, height: H, bleed } = dims;
  const style = template.features.vesselStyle || 'plastic-bottle';
  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];

  if (style === 'paper-cup' || style === 'cup-sleeve') {
    // Tapered conical fan dieline
    const topCirc = Math.PI * Math.max(40, D);
    const botCirc = Math.PI * Math.max(28, Math.min(D * 0.88, W));
    const diff = Math.max(4, (topCirc - botCirc) / (Math.PI * 2));
    const rInner = Math.max(35, (botCirc * H) / (topCirc - botCirc + 0.001));
    const rOuter = rInner + H;
    const sweep = Math.min(Math.PI * 1.4, topCirc / rOuter);
    const startA = -Math.PI / 2 - sweep / 2;
    const endA = -Math.PI / 2 + sweep / 2;

    const segs = 24;
    const rawPts: Array<[number, number]> = [];
    for (let i = 0; i <= segs; i++) {
      const a = startA + (sweep * i) / segs;
      rawPts.push([Math.cos(a) * rOuter, Math.sin(a) * rOuter]);
    }
    for (let i = segs; i >= 0; i--) {
      const a = startA + (sweep * i) / segs;
      rawPts.push([Math.cos(a) * rInner, Math.sin(a) * rInner]);
    }

    const minX = Math.min(...rawPts.map((p) => p[0]));
    const minY = Math.min(...rawPts.map((p) => p[1]));
    const maxX = Math.max(...rawPts.map((p) => p[0]));
    const maxY = Math.max(...rawPts.map((p) => p[1]));
    const pts = rawPts.map(([x, y]): [number, number] => [x - minX, y - minY]);
    const totalW = maxX - minX;
    const totalH = maxY - minY;

    cutPaths.push(ptsToPath(pts, true));
    cutSegments.push(...polyToSegments(pts, true));
    void diff;

    // Safe seam crease at right glue overlap
    const glueA = endA - 0.08;
    addSeg(
      creaseSegments,
      creasePaths,
      Math.cos(glueA) * rInner - minX,
      Math.sin(glueA) * rInner - minY,
      Math.cos(glueA) * rOuter - minX,
      Math.sin(glueA) * rOuter - minY
    );

    bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));
    return {
      widthMm: round(totalW),
      heightMm: round(totalH),
      flatAreaM2: round((totalW * totalH) / 1_000_000),
      outerCutCount: 1,
      cutPaths,
      creasePaths,
      bleedPaths,
      cutSegments,
      creaseSegments,
      dimensions: [
        { x1: 0, y1: totalH, x2: totalW, y2: totalH, label: `Arc ${round(topCirc)} mm`, offset: 18 },
        { x1: totalW, y1: 0, x2: totalW, y2: totalH, label: `H ${round(H)} mm`, offset: 18 },
      ],
      panels: [{ id: 'front', label: 'Cup Wrap', face: 'front', x: totalW * 0.14, y: totalH * 0.1, w: totalW * 0.72, h: totalH * 0.75 }],
    };
  }

  // Wrap-around or front label dieline
  const labelW =
    style === 'square-bottle'
      ? Math.max(15, D)
      : style === 'wine-bottle'
        ? Math.max(30, Math.PI * D * 0.62)
        : Math.max(30, Math.PI * D * 0.96);
  const labelH = Math.max(15, H);
  const pts = makeRoundedRectPts(0, 0, labelW, labelH, 3);
  cutPaths.push(ptsToPath(pts, true));
  cutSegments.push(...polyToSegments(pts, true));

  // Safe zone inset crease
  const safe = 3;
  const safePts = makeRoundedRectPts(safe, safe, Math.max(8, labelW - safe * 2), Math.max(8, labelH - safe * 2), 2);
  creasePaths.push(ptsToPath(safePts, true));
  creaseSegments.push(...polyToSegments(safePts, true));

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [labelW + bleed, -bleed], [labelW + bleed, labelH + bleed], [-bleed, labelH + bleed]], true));

  return {
    widthMm: round(labelW),
    heightMm: round(labelH),
    flatAreaM2: round((labelW * labelH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions: [
      { x1: 0, y1: labelH, x2: labelW, y2: labelH, label: `${round(labelW)} mm`, offset: 16 },
      { x1: labelW, y1: 0, x2: labelW, y2: labelH, label: `H ${round(labelH)} mm`, offset: 16 },
    ],
    panels: [{ id: 'front', label: 'Label Front', face: 'front', x: 0, y: 0, w: labelW, h: labelH }],
  };
}

function generatePrintFlat(template: PackagingTemplate, dims: BoxDimensions): GeneratedDieline {
  const { length: L, height: H, bleed } = dims;
  const style = template.features.printStyle || 'flat-card';
  const cutPaths: string[] = [];
  const creasePaths: string[] = [];
  const bleedPaths: string[] = [];
  const cutSegments: DielineSegment[] = [];
  const creaseSegments: DielineSegment[] = [];
  const panels: DielinePanelRect[] = [];

  let totalW = L;
  let totalH = H;

  if (style === 'single-fold') {
    totalW = L * 2;
    totalH = H;
    const outline = makeRoundedRectPts(0, 0, totalW, totalH, 0);
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));
    addSeg(creaseSegments, creasePaths, L, 0, L, H);
    panels.push(
      { id: 'back', label: 'Back', face: 'back', x: 0, y: 0, w: L, h: H },
      { id: 'front', label: 'Front', face: 'front', x: L, y: 0, w: L, h: H }
    );
  } else if (style === 'trifold') {
    const rollW = Math.max(20, L - 2);
    totalW = L + L + rollW;
    totalH = H;
    const outline = makeRoundedRectPts(0, 0, totalW, totalH, 0);
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));
    addSeg(creaseSegments, creasePaths, rollW, 0, rollW, H);
    addSeg(creaseSegments, creasePaths, rollW + L, 0, rollW + L, H);
    panels.push(
      { id: 'left', label: 'Inside Flap', face: 'left', x: 0, y: 0, w: rollW, h: H },
      { id: 'back', label: 'Back', face: 'back', x: rollW, y: 0, w: L, h: H },
      { id: 'front', label: 'Front Cover', face: 'front', x: rollW + L, y: 0, w: L, h: H }
    );
  } else if (style === 'tent-card') {
    const baseTab = 28;
    totalW = L;
    totalH = H * 2 + baseTab;
    const outline = makeRoundedRectPts(0, 0, totalW, totalH, 0);
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));
    addSeg(creaseSegments, creasePaths, 0, H, L, H);
    addSeg(creaseSegments, creasePaths, 0, H * 2, L, H * 2);
    panels.push(
      { id: 'front', label: 'Front', face: 'front', rotation: 180, x: 0, y: 0, w: L, h: H },
      { id: 'back', label: 'Back', face: 'back', rotation: 0, x: 0, y: H, w: L, h: H }
    );
  } else if (style === 'pocket-folder') {
    const pocketH = Math.min(115, H * 0.36);
    const glue = 18;
    totalW = L * 2;
    totalH = H + pocketH;
    const outline: Array<[number, number]> = [
      [0, 0],
      [totalW, 0],
      [totalW, H],
      [totalW + glue, H + 8],
      [totalW + glue, totalH - 8],
      [totalW, totalH],
      [L, totalH],
      [L, H],
      [0, H],
    ];
    totalW = totalW + glue;
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));
    addSeg(creaseSegments, creasePaths, L, 0, L, H);
    addSeg(creaseSegments, creasePaths, L, H, L * 2, H);
    addSeg(creaseSegments, creasePaths, L * 2, H, L * 2, totalH);
    panels.push(
      { id: 'front', label: 'Front Cover', face: 'front', x: 0, y: 0, w: L, h: H },
      { id: 'back', label: 'Inside Right', face: 'back', x: L, y: 0, w: L, h: H }
    );
  } else if (style === 'envelope') {
    const flapH = Math.min(55, H * 0.25);
    const sideW = 20;
    const botH = 26;
    const x0 = sideW;
    const x1 = x0 + L;
    totalW = x1 + sideW;
    const yTop = flapH;
    const yBot = yTop + H;
    totalH = yBot + botH;

    const outline: Array<[number, number]> = [
      [x0 + 16, 0],
      [x1 - 16, 0],
      [x1, yTop],
      [totalW, yTop + 12],
      [totalW, yBot - 12],
      [x1, yBot],
      [x1 - 10, totalH],
      [x0 + 10, totalH],
      [x0, yBot],
      [0, yBot - 12],
      [0, yTop + 12],
      [x0, yTop],
    ];
    cutPaths.push(ptsToPath(outline, true));
    cutSegments.push(...polyToSegments(outline, true));
    addSeg(creaseSegments, creasePaths, x0, yTop, x1, yTop);
    addSeg(creaseSegments, creasePaths, x0, yBot, x1, yBot);
    addSeg(creaseSegments, creasePaths, x0, yTop, x0, yBot);
    addSeg(creaseSegments, creasePaths, x1, yTop, x1, yBot);
    panels.push({ id: 'front', label: 'Front', face: 'front', x: x0, y: yTop, w: L, h: H });
  } else if (style === 'neck-tag') {
    const holeR = Math.min(18, L * 0.28);
    const pts = makeRoundedRectPts(0, 0, L, H, 6);
    cutPaths.push(ptsToPath(pts, true));
    cutSegments.push(...polyToSegments(pts, true));
    const hole = makeCirclePts(L / 2, holeR + 12, holeR, 24);
    cutPaths.push(ptsToPath(hole, true));
    cutSegments.push(...polyToSegments(hole, true));
    addSeg(creaseSegments, creasePaths, 0, holeR * 2 + 24, L, holeR * 2 + 24);
    panels.push({ id: 'front', label: 'Front', face: 'front', x: 0, y: holeR * 2 + 24, w: L, h: Math.max(20, H - holeR * 2 - 24) });
  } else {
    const radius = style === 'cr80' || style === 'flat-card' || style === 'label-sheet' ? 4 : 0;
    const pts = makeRoundedRectPts(0, 0, L, H, radius);
    cutPaths.push(ptsToPath(pts, true));
    cutSegments.push(...polyToSegments(pts, true));
    const safe = 3;
    const safePts = makeRoundedRectPts(safe, safe, Math.max(8, L - safe * 2), Math.max(8, H - safe * 2), Math.max(0, radius - 1));
    creasePaths.push(ptsToPath(safePts, true));
    creaseSegments.push(...polyToSegments(safePts, true));
    panels.push({ id: 'front', label: 'Front', face: 'front', x: 0, y: 0, w: L, h: H });
  }

  bleedPaths.push(ptsToPath([[-bleed, -bleed], [totalW + bleed, -bleed], [totalW + bleed, totalH + bleed], [-bleed, totalH + bleed]], true));
  const dimensions: DielineDimensionNote[] = [
    { x1: 0, y1: totalH, x2: totalW, y2: totalH, label: `${round(totalW)} mm`, offset: 18 },
    { x1: totalW, y1: 0, x2: totalW, y2: totalH, label: `${round(totalH)} mm`, offset: 18 },
  ];

  return {
    widthMm: round(totalW),
    heightMm: round(totalH),
    flatAreaM2: round((totalW * totalH) / 1_000_000),
    outerCutCount: 1,
    cutPaths,
    creasePaths,
    bleedPaths,
    cutSegments,
    creaseSegments,
    dimensions,
    panels,
  };
}

export function generateDieline(
  template: PackagingTemplate,
  dims: BoxDimensions
): GeneratedDieline {
  switch (template.family) {
    case 'tuck-reverse':
    case 'tuck-straight':
      return generateTuckCarton(template, dims);
    case 'mailer-roll':
      return generateMailerRoll(template, dims);
    case 'rsc-slotted':
      return generateRscSlotted(template, dims);
    case 'two-piece-tray':
      return generateTwoPieceTray(template, dims);
    case 'display-pdq':
      return generateDisplayPdq(template, dims);
    case 'gable-box':
      return generateGableBox(dims);
    case 'pillow-box':
      return generatePillowBox(template, dims);
    case 'open-sleeve':
      return generateOpenSleeve(dims);
    case 'prism-box':
      return generatePrismBox(template, dims);
    case 'pyramid-box':
      return generatePyramidBox(dims);
    case 'clamshell-oyster':
      return generateClamshellOyster(template, dims);
    case 'cylinder-tube':
      return generateCylinderTube(dims);
    case 'pouch-bag':
      return generatePouchBag(template, dims);
    case 'label-vessel':
      return generateLabelVessel(template, dims);
    case 'print-flat':
      return generatePrintFlat(template, dims);
    default:
      return generateTuckCarton(template, dims);
  }
}
