import React, { useMemo, useState } from 'react';
import { Calculator, Layers, Package, Printer, Ruler, Scale } from 'lucide-react';
import {
  ArtworkConfig,
  BoardMaterialId,
  BoxDimensions,
  Language,
  PackagingTemplate,
  SurfaceFinishId,
  UnitSystem,
} from '../types/packaging';
import { generateDieline } from '../engine/dielineGenerator';
import { exportDielinePdf } from '../engine/dielineExporter';

interface CalculatorViewProps {
  lang: Language;
  unit: UnitSystem;
  template: PackagingTemplate;
  dimensions: BoxDimensions;
  boardId: BoardMaterialId;
  finishId: SurfaceFinishId;
  artwork: ArtworkConfig;
  onChangeDimensions: (d: BoxDimensions) => void;
}

const SHEET_SIZES = [
  { id: 'sra3', nameEs: 'Pliego Digital SRA3 (320 × 450 mm)', nameEn: 'SRA3 Digital (320 × 450 mm)', w: 320, h: 450 },
  { id: 'b2', nameEs: 'Pliego Offset B2 (500 × 700 mm)', nameEn: 'B2 Offset Sheet (500 × 700 mm)', w: 500, h: 700 },
  { id: 'b1', nameEs: 'Pliego Offset B1 (700 × 1000 mm)', nameEn: 'B1 Offset Sheet (700 × 1000 mm)', w: 700, h: 1000 },
  { id: 'jumbo', nameEs: 'Pliego Industrial (1000 × 1400 mm)', nameEn: 'Jumbo Industrial (1000 × 1400 mm)', w: 1000, h: 1400 },
];

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  lang,
  unit,
  template,
  dimensions,
  boardId,
  finishId,
  artwork,
  onChangeDimensions,
}) => {
  const [sheetId, setSheetId] = useState('b1');
  const [divisor, setDivisor] = useState(5000); // DHL/FedEx/UPS standard 5000, or 6000
  const [actualWeightKg, setActualWeightKg] = useState(0.65);

  const dieline = useMemo(() => generateDieline(template, dimensions), [template, dimensions]);
  const sheet = SHEET_SIZES.find((s) => s.id === sheetId) || SHEET_SIZES[2];

  const metrics = useMemo(() => {
    const extL = dimensions.length + dimensions.thickness * 2;
    const extW = dimensions.width + dimensions.thickness * 2;
    const extH = dimensions.height + dimensions.thickness * 2;

    const internalVolCm3 = (dimensions.length * dimensions.width * dimensions.height) / 1000;
    const dimWeightKg = (extL * extW * extH) / 1000 / divisor;
    const billableWeightKg = Math.max(actualWeightKg, dimWeightKg);

    // Nesting yield calculation (normal & 90° rotated)
    const dw = dieline.widthMm + dimensions.bleed * 2;
    const dh = dieline.heightMm + dimensions.bleed * 2;
    const normalCount = Math.floor(sheet.w / dw) * Math.floor(sheet.h / dh);
    const rotCount = Math.floor(sheet.w / dh) * Math.floor(sheet.h / dw);
    const bestPerSheet = Math.max(normalCount, rotCount);
    const sheetUtilPct =
      bestPerSheet > 0
        ? Math.min(99, ((bestPerSheet * dieline.widthMm * dieline.heightMm) / (sheet.w * sheet.h)) * 100)
        : 0;

    return {
      extL,
      extW,
      extH,
      internalVolCm3,
      dimWeightKg,
      billableWeightKg,
      bestPerSheet,
      sheetUtilPct,
    };
  }, [dimensions, dieline, sheet, divisor, actualWeightKg]);

  const fmtLen = (mm: number) => {
    if (unit === 'cm') return `${(mm / 10).toFixed(2)} cm`;
    if (unit === 'in') return `${(mm / 25.4).toFixed(2)} in`;
    return `${mm.toFixed(1)} mm`;
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono-num text-[11px] font-semibold tracking-wider text-[#0D9488] uppercase">
            {template.code} · {template.name[lang]}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
            {lang === 'es'
              ? 'Calculadora de Caja, Pliego e Imprenta y Peso Volumétrico'
              : 'Box, Press Sheet Nesting & Dimensional Weight Calculator'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() =>
            exportDielinePdf(template, dimensions, dieline, 'scale-1-1', {
              boardId,
              finishId,
              artwork,
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-bold text-white hover:bg-[#0F766E]"
        >
          <Printer className="h-4 w-4" />
          <span>{lang === 'es' ? 'Exportar PDF 1:1' : 'Export 1:1 Print PDF'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
        {/* Inputs */}
        <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <Calculator className="h-4 w-4 text-[#0D9488]" />
            <span>{lang === 'es' ? 'Parámetros de cálculo' : 'Calculation Inputs'}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-[#64748B]">Largo (mm)</label>
              <input
                type="number"
                value={Math.round(dimensions.length)}
                onChange={(e) =>
                  onChangeDimensions({
                    ...dimensions,
                    length: Math.max(20, Number(e.target.value) || 20),
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#64748B]">Ancho (mm)</label>
              <input
                type="number"
                value={Math.round(dimensions.width)}
                onChange={(e) =>
                  onChangeDimensions({
                    ...dimensions,
                    width: Math.max(15, Number(e.target.value) || 15),
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#64748B]">Alto (mm)</label>
              <input
                type="number"
                value={Math.round(dimensions.height)}
                onChange={(e) =>
                  onChangeDimensions({
                    ...dimensions,
                    height: Math.max(15, Number(e.target.value) || 15),
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#64748B]">
              {lang === 'es' ? 'Tamaño de pliego de imprenta' : 'Press Sheet Size'}
            </label>
            <select
              value={sheetId}
              onChange={(e) => setSheetId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]"
            >
              {SHEET_SIZES.map((s) => (
                <option key={s.id} value={s.id}>
                  {lang === 'es' ? s.nameEs : s.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[#F1F5F9] pt-3">
            <div>
              <label className="block text-[11px] text-[#64748B]">
                {lang === 'es' ? 'Peso real producto (kg)' : 'Actual Weight (kg)'}
              </label>
              <input
                type="number"
                step={0.05}
                min={0.05}
                value={actualWeightKg}
                onChange={(e) => setActualWeightKg(Math.max(0.01, Number(e.target.value) || 0.1))}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-mono-num text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#64748B]">
                {lang === 'es' ? 'Factor paquetería' : 'Carrier Divisor'}
              </label>
              <select
                value={divisor}
                onChange={(e) => setDivisor(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 font-mono-num text-xs font-semibold"
              >
                <option value={5000}>5000 (DHL / FedEx / UPS)</option>
                <option value={6000}>6000 (Carga Aérea)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Metric Result Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F4C5C] uppercase">
              <Ruler className="h-4 w-4 text-[#0D9488]" />
              <span>{lang === 'es' ? 'Dimensiones internas vs externas' : 'Internal vs External Size'}</span>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">{lang === 'es' ? 'Internas:' : 'Internal:'}</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {fmtLen(dimensions.length)} × {fmtLen(dimensions.width)} × {fmtLen(dimensions.height)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">{lang === 'es' ? 'Externas (+calibre):' : 'External (+caliper):'}</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {fmtLen(metrics.extL)} × {fmtLen(metrics.extW)} × {fmtLen(metrics.extH)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#F1F5F9] pt-2">
                <span className="text-[#64748B]">{lang === 'es' ? 'Volumen útil:' : 'Internal Volume:'}</span>
                <span className="font-mono-num font-semibold text-[#0D9488]">
                  {metrics.internalVolCm3.toFixed(0)} cm³ ({(metrics.internalVolCm3 / 1000).toFixed(2)} L)
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F4C5C] uppercase">
              <Layers className="h-4 w-4 text-[#0D9488]" />
              <span>{lang === 'es' ? 'Rendimiento en pliego de imprenta' : 'Press Sheet Yield'}</span>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">{lang === 'es' ? 'Troquel abierto:' : 'Flat Dieline:'}</span>
                <span className="font-mono-num font-bold text-[#0F172A]">
                  {dieline.widthMm} × {dieline.heightMm} mm
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">{lang === 'es' ? 'Cajas por pliego:' : 'Cartons per sheet:'}</span>
                <span className="font-mono-num text-base font-extrabold text-[#0D9488]">
                  {metrics.bestPerSheet} {lang === 'es' ? 'piezas' : 'up'}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#F1F5F9] pt-2">
                <span className="text-[#64748B]">{lang === 'es' ? 'Aprovechamiento aprox.:' : 'Est. utilization:'}</span>
                <span className="font-mono-num font-semibold text-[#0F172A]">
                  {metrics.sheetUtilPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:col-span-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F4C5C] uppercase">
              <Scale className="h-4 w-4 text-[#0D9488]" />
              <span>{lang === 'es' ? 'Peso volumétrico para envío (Courier)' : 'Shipping Dimensional Weight'}</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <p className="text-[11px] text-[#64748B]">
                  {lang === 'es' ? 'Peso real en báscula' : 'Actual Scale Weight'}
                </p>
                <p className="mt-1 font-mono-num text-xl font-extrabold text-[#0F172A]">
                  {actualWeightKg.toFixed(2)} kg
                </p>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <p className="text-[11px] text-[#64748B]">
                  {lang === 'es' ? `Peso volumétrico (÷${divisor})` : `Volumetric Weight (÷${divisor})`}
                </p>
                <p className="mt-1 font-mono-num text-xl font-extrabold text-[#0F4C5C]">
                  {metrics.dimWeightKg.toFixed(2)} kg
                </p>
              </div>
              <div className="rounded-lg bg-[#F0FDFA] p-3.5 border border-[#99F6E4]">
                <p className="text-[11px] font-semibold text-[#0F4C5C]">
                  {lang === 'es' ? 'Peso tarificable en envío' : 'Billable Carrier Weight'}
                </p>
                <p className="mt-1 font-mono-num text-xl font-extrabold text-[#0D9488]">
                  {metrics.billableWeightKg.toFixed(2)} kg
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#64748B]">
              <Package className="h-3.5 w-3.5 text-[#0D9488]" />
              {lang === 'es'
                ? 'Las paqueterías cobran el valor mayor entre el peso real y el peso volumétrico (L × W × H en cm ÷ factor).'
                : 'Carriers bill the greater of actual weight vs. dimensional weight (L × W × H in cm ÷ divisor).'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
