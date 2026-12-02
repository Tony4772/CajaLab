import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  Maximize2,
  Printer,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ArtworkConfig,
  BoardMaterialId,
  BoxDimensions,
  Language,
  PackagingTemplate,
  SurfaceFinishId,
  UnitSystem,
} from '../types/packaging';
import { PACKAGING_TEMPLATES } from '../data/packagingCatalog';
import { generateDieline } from '../engine/dielineGenerator';
import { exportDielineDxf, exportDielinePdf, exportDielineSvg } from '../engine/dielineExporter';
import { preloadArtworkImage, renderDielineArtworkCanvas } from '../engine/boxTextures';

interface DielineEditorViewProps {
  lang: Language;
  unit: UnitSystem;
  template: PackagingTemplate;
  dimensions: BoxDimensions;
  boardId: BoardMaterialId;
  finishId: SurfaceFinishId;
  artwork: ArtworkConfig;
  onChangeTemplate: (t: PackagingTemplate) => void;
  onChangeDimensions: (dims: BoxDimensions) => void;
  onOpen3D: () => void;
}

const CALIPER_PRESETS = [
  { labelEs: 'Cartulina SBS 350g (0.4 mm)', labelEn: '350g SBS Board (0.4 mm)', value: 0.4 },
  { labelEs: 'Cartulina Rígida (0.6 mm)', labelEn: 'Heavy Folding Board (0.6 mm)', value: 0.6 },
  { labelEs: 'Microcorrugado Flauta E (1.5 mm)', labelEn: 'E-Flute Corrugated (1.5 mm)', value: 1.5 },
  { labelEs: 'Corrugado Flauta B (3.0 mm)', labelEn: 'B-Flute Shipping (3.0 mm)', value: 3.0 },
];

function toDisplay(mm: number, unit: UnitSystem): string {
  if (unit === 'cm') return (mm / 10).toFixed(1);
  if (unit === 'in') return (mm / 25.4).toFixed(2);
  return String(Math.round(mm * 10) / 10);
}

export const DielineEditorView: React.FC<DielineEditorViewProps> = ({
  lang,
  unit,
  template,
  dimensions,
  boardId,
  finishId,
  artwork,
  onChangeTemplate,
  onChangeDimensions,
  onOpen3D,
}) => {
  const [showCut, setShowCut] = useState(true);
  const [showCrease, setShowCrease] = useState(true);
  const [showBleed, setShowBleed] = useState(true);
  const [showDims, setShowDims] = useState(true);
  const [showArtwork, setShowArtwork] = useState(true);
  const [artPreviewUrl, setArtPreviewUrl] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const dieline = useMemo(() => generateDieline(template, dimensions), [template, dimensions]);

  useEffect(() => {
    let cancelled = false;
    const renderPreview = async () => {
      if (artwork.images.length > 0) {
        await Promise.all(artwork.images.map((img) => preloadArtworkImage(img.url).catch(() => null)));
      }
      if (cancelled) return;
      const canvas = renderDielineArtworkCanvas(template, dimensions, dieline, boardId, artwork);
      setArtPreviewUrl(canvas.toDataURL('image/png'));
    };
    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [template, dimensions, dieline, boardId, artwork]);

  const updateDim = (key: keyof BoxDimensions, rawVal: number) => {
    if (Number.isNaN(rawVal)) return;
    const clamped = Math.max(key === 'bleed' ? 0 : key === 'thickness' ? 0.2 : 12, Math.min(1200, rawVal));
    onChangeDimensions({ ...dimensions, [key]: clamped });
  };

  const pad = Math.max(36, dimensions.bleed + 28);
  const baseW = dieline.widthMm + pad * 2;
  const baseH = dieline.heightMm + pad * 2;
  const viewW = baseW / zoom;
  const viewH = baseH / zoom;
  const viewX = -pad + (baseW - viewW) / 2 - pan.x;
  const viewY = -pad + (baseH - viewH) / 2 - pan.y;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = viewW / Math.max(1, rect.width);
    const scaleY = viewH / Math.max(1, rect.height);
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX) * scaleX,
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY) * scaleY,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[335px_1fr]">
        {/* Left Parameter & Print Export Panel */}
        <aside className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div>
            <label className="block text-[11px] font-semibold tracking-wide text-[#64748B] uppercase">
              {lang === 'es' ? 'Estructura ECMA / FEFCO' : 'ECMA / FEFCO Structure'}
            </label>
            <select
              value={template.id}
              onChange={(e) => {
                const found = PACKAGING_TEMPLATES.find((t) => t.id === e.target.value);
                if (found) onChangeTemplate(found);
              }}
              className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
            >
              {PACKAGING_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* Internal Dimensions */}
          <div className="border-t border-[#F1F5F9] pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A]">
                {lang === 'es' ? 'Medidas internas (mm)' : 'Internal Dimensions (mm)'}
              </span>
              <button
                type="button"
                onClick={() => onChangeDimensions({ ...template.defaultDimensions })}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                {lang === 'es' ? 'Defecto' : 'Default'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Largo (L)' : 'Length (L)'}
                </label>
                <input
                  type="number"
                  min={template.minDimensions.length}
                  max={template.maxDimensions.length}
                  value={Math.round(dimensions.length)}
                  onChange={(e) => updateDim('length', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Ancho (W)' : 'Width (W)'}
                </label>
                <input
                  type="number"
                  min={template.minDimensions.width}
                  max={template.maxDimensions.width}
                  value={Math.round(dimensions.width)}
                  onChange={(e) => updateDim('width', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Alto (H)' : 'Height (H)'}
                </label>
                <input
                  type="number"
                  min={template.minDimensions.height}
                  max={template.maxDimensions.height}
                  value={Math.round(dimensions.height)}
                  onChange={(e) => updateDim('height', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-[1.6fr_1fr] gap-2">
              <div>
                <label className="block text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Calibre / Flauta' : 'Caliper / Flute'}
                </label>
                <select
                  value={dimensions.thickness}
                  onChange={(e) => updateDim('thickness', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                >
                  {CALIPER_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {lang === 'es' ? p.labelEs : p.labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Sangrado (mm)' : 'Bleed (mm)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  value={dimensions.bleed}
                  onChange={(e) => updateDim('bleed', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* CAD Layer Visibility */}
          <div className="border-t border-[#F1F5F9] pt-3">
            <p className="mb-2 text-xs font-bold text-[#0F172A]">
              {lang === 'es' ? 'Capas técnicas del troquel' : 'CAD Technical Layers'}
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setShowCut((v) => !v)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-medium ${
                  showCut ? 'border-red-200 bg-red-50/70 text-red-700' : 'border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
                  {lang === 'es' ? 'Corte' : 'Cut'}
                </span>
                {showCut ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowCrease((v) => !v)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-medium ${
                  showCrease ? 'border-sky-200 bg-sky-50/70 text-sky-700' : 'border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#0284C7]" />
                  {lang === 'es' ? 'Hendido' : 'Crease'}
                </span>
                {showCrease ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowBleed((v) => !v)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-medium ${
                  showBleed ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700' : 'border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#059669]" />
                  {lang === 'es' ? 'Sangrado' : 'Bleed'}
                </span>
                {showBleed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowDims((v) => !v)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-medium ${
                  showDims ? 'border-slate-300 bg-slate-100 text-slate-800' : 'border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <span>{lang === 'es' ? 'Cotas mm' : 'Dims'}</span>
                {showDims ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowArtwork((v) => !v)}
                className={`col-span-2 flex items-center justify-between rounded-lg border px-2.5 py-1.5 font-medium ${
                  showArtwork
                    ? 'border-[#0D9488]/40 bg-[#F0FDFA] text-[#0F4C5C]'
                    : 'border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <span>{lang === 'es' ? 'Color, imágenes y arte exterior' : 'Exterior Color & Artwork'}</span>
                {showArtwork ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Flat Sheet Readout */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">{lang === 'es' ? 'Pliego neto:' : 'Flat Sheet:'}</span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {toDisplay(dieline.widthMm, unit)} × {toDisplay(dieline.heightMm, unit)} {unit}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[#64748B]">{lang === 'es' ? 'Área extendida:' : 'Flat Area:'}</span>
              <span className="font-mono-num font-semibold text-[#0F172A]">{dieline.flatAreaM2} m²</span>
            </div>
          </div>

          {/* 1:1 Print Export Buttons */}
          <div className="border-t border-[#F1F5F9] pt-3 space-y-2">
            <button
              type="button"
              onClick={() =>
                exportDielinePdf(template, dimensions, dieline, 'scale-1-1', {
                  boardId,
                  finishId,
                  artwork,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-3 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#0F766E]"
            >
              <Printer className="h-4 w-4" />
              <span>{lang === 'es' ? 'Descargar PDF 1:1 Imprenta' : 'Download 1:1 Print PDF'}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => exportDielineSvg(template, dimensions, dieline)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={() => exportDielineDxf(template, dimensions, dieline)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[#0F4C5C]" />
                <span>DXF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportDielinePdf(template, dimensions, dieline, 'fit-a3', {
                    boardId,
                    finishId,
                    artwork,
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <FileText className="h-3.5 w-3.5 text-[#475569]" />
                <span>PDF A3</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpen3D}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#0F4C5C]/25 bg-[#0F4C5C]/5 px-3 py-2 text-xs font-semibold text-[#0F4C5C] hover:bg-[#0F4C5C] hover:text-white transition-colors"
            >
              <Box className="h-3.5 w-3.5" />
              <span>{lang === 'es' ? 'Pasar al Estudio de Diseño 3D' : 'Open in 3D Design Studio'}</span>
            </button>
          </div>
        </aside>

        {/* Right Interactive SVG CAD Viewport + Assembly & Print Explanations */}
        <div className="flex flex-col gap-4">
          <div className="relative flex min-h-[480px] flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            {/* Viewport Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-2.5 bg-[#F8FAFC]">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono-num font-bold text-[#0D9488]">{template.code}</span>
                <span className="text-[#CBD5E1]">·</span>
                <span className="font-semibold text-[#0F172A]">{template.name[lang]}</span>
                <span className="hidden sm:inline text-[#CBD5E1]">·</span>
                <span className="hidden sm:inline font-mono-num text-[#64748B]">
                  {lang === 'es' ? 'Escala vectorial 1:1 (mm)' : '1:1 Vector Scale (mm)'}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, z * 0.85))}
                  className="rounded-md border border-[#CBD5E1] bg-white p-1.5 text-[#475569] hover:text-[#0F172A]"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-12 text-center font-mono-num text-[11px] font-semibold text-[#475569]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(4, z * 1.18))}
                  className="rounded-md border border-[#CBD5E1] bg-white p-1.5 text-[#475569] hover:text-[#0F172A]"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A]"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>{lang === 'es' ? 'Centrar' : 'Fit'}</span>
                </button>
              </div>
            </div>

            {/* Interactive SVG CAD Drawing */}
            <div className="cad-grid-bg relative flex-1 cursor-grab active:cursor-grabbing">
              <svg
                viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
                className="h-[460px] w-full touch-none select-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              >
                {/* Exterior Artwork & Color Layer */}
                {showArtwork && artPreviewUrl && (
                  <image
                    href={artPreviewUrl}
                    x={-dimensions.bleed}
                    y={-dimensions.bleed}
                    width={dieline.widthMm + dimensions.bleed * 2}
                    height={dieline.heightMm + dimensions.bleed * 2}
                    preserveAspectRatio="none"
                  />
                )}

                {/* Panel labels inside CAD */}
                {!showArtwork &&
                  dieline.panels.map((p) => (
                    <g key={p.id}>
                      <rect
                        x={p.x}
                        y={p.y}
                        width={p.w}
                        height={p.h}
                        fill="#0D9488"
                        fillOpacity={0.03}
                      />
                      <text
                        x={p.x + p.w / 2}
                        y={p.y + p.h / 2}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={Math.max(7, Math.min(13, p.w * 0.12))}
                        fill="#64748B"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {p.label}
                      </text>
                    </g>
                  ))}

                {/* Bleed layer */}
                {showBleed &&
                  dieline.bleedPaths.map((d, i) => (
                    <path
                      key={`b-${i}`}
                      d={d}
                      fill="none"
                      stroke="#059669"
                      strokeWidth={1.1 / zoom}
                      strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                    />
                  ))}

                {/* Crease layer */}
                {showCrease &&
                  dieline.creasePaths.map((d, i) => (
                    <path
                      key={`cr-${i}`}
                      d={d}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth={1.3 / zoom}
                      strokeDasharray={`${6 / zoom} ${3.5 / zoom}`}
                    />
                  ))}

                {/* Cut layer */}
                {showCut &&
                  dieline.cutPaths.map((d, i) => (
                    <path
                      key={`cu-${i}`}
                      d={d}
                      fill="none"
                      stroke="#DC2626"
                      strokeWidth={1.6 / zoom}
                      strokeLinejoin="round"
                    />
                  ))}

                {/* Dimension Annotations */}
                {showDims &&
                  dieline.dimensions.map((dim, i) => {
                    const isVert = Math.abs(dim.x1 - dim.x2) < 0.01;
                    if (isVert) {
                      const lx = dim.x1 + dim.offset;
                      return (
                        <g key={`d-${i}`} fontFamily="JetBrains Mono, monospace" fontSize={9.5 / zoom} fill="#334155">
                          <line
                            x1={dim.x1}
                            y1={dim.y1}
                            x2={lx}
                            y2={dim.y1}
                            stroke="#94A3B8"
                            strokeWidth={0.8 / zoom}
                          />
                          <line
                            x1={dim.x2}
                            y1={dim.y2}
                            x2={lx}
                            y2={dim.y2}
                            stroke="#94A3B8"
                            strokeWidth={0.8 / zoom}
                          />
                          <line x1={lx} y1={dim.y1} x2={lx} y2={dim.y2} stroke="#475569" strokeWidth={1 / zoom} />
                          <text x={lx + 4} y={(dim.y1 + dim.y2) / 2} dominantBaseline="middle">
                            {dim.label}
                          </text>
                        </g>
                      );
                    }
                    const ly = dim.y1 + dim.offset;
                    return (
                      <g key={`d-${i}`} fontFamily="JetBrains Mono, monospace" fontSize={9.5 / zoom} fill="#334155">
                        <line x1={dim.x1} y1={dim.y1} x2={dim.x1} y2={ly} stroke="#94A3B8" strokeWidth={0.8 / zoom} />
                        <line x1={dim.x2} y1={dim.y2} x2={dim.x2} y2={ly} stroke="#94A3B8" strokeWidth={0.8 / zoom} />
                        <line x1={dim.x1} y1={ly} x2={dim.x2} y2={ly} stroke="#475569" strokeWidth={1 / zoom} />
                        <text x={(dim.x1 + dim.x2) / 2} y={ly - 4} textAnchor="middle">
                          {dim.label}
                        </text>
                      </g>
                    );
                  })}
              </svg>

              {/* Color Legend inside viewport corner */}
              <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white/95 px-3 py-1.5 text-[11px] text-[#334155]">
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 bg-[#DC2626]" />
                  {lang === 'es' ? 'Línea roja: Corte' : 'Red line: Cut'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#0284C7]" />
                  {lang === 'es' ? 'Línea azul: Hendido (doblez)' : 'Blue dashed: Crease'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#059669]" />
                  {lang === 'es' ? 'Línea verde: Sangrado' : 'Green dashed: Bleed'}
                </span>
              </div>
            </div>
          </div>

          {/* Structural & Print Explanations below CAD canvas */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <h3 className="text-xs font-bold tracking-wide text-[#0F172A] uppercase">
                {lang === 'es' ? 'Cómo se arma esta estructura' : 'Assembly & Folding Guide'}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{template.assemblyGuide[lang]}</p>
            </div>
            <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA]/60 p-4">
              <h3 className="text-xs font-bold tracking-wide text-[#0F4C5C] uppercase">
                {lang === 'es' ? 'Especificaciones para imprenta (PDF 1:1)' : 'Press & Die-Cut Notes (1:1 PDF)'}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#115E59]">{template.printNotes[lang]}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
