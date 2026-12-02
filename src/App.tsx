import React, { useMemo, useState } from 'react';
import { Box, Calculator, Layers, PenTool, Printer } from 'lucide-react';
import {
  ArtworkConfig,
  BoardMaterialId,
  BoxDimensions,
  Language,
  PackagingTemplate,
  StudioView,
  SurfaceFinishId,
  UnitSystem,
} from './types/packaging';
import { PACKAGING_TEMPLATES } from './data/packagingCatalog';
import { generateDieline } from './engine/dielineGenerator';
import { exportDielinePdf } from './engine/dielineExporter';
import { CatalogView } from './components/CatalogView';
import { DielineEditorView } from './components/DielineEditorView';
import { Studio3DView } from './components/Studio3DView';
import { CalculatorView } from './components/CalculatorView';

export function App() {
  const [lang, setLang] = useState<Language>('es');
  const [unit, setUnit] = useState<UnitSystem>('mm');
  const [view, setView] = useState<StudioView>('catalog');

  const [template, setTemplate] = useState<PackagingTemplate>(PACKAGING_TEMPLATES[0]);
  const [dimensions, setDimensions] = useState<BoxDimensions>({
    ...PACKAGING_TEMPLATES[0].defaultDimensions,
  });
  const [boardId, setBoardId] = useState<BoardMaterialId>(PACKAGING_TEMPLATES[0].recommendedBoard);
  const [finishId, setFinishId] = useState<SurfaceFinishId>('matte');
  const [artwork, setArtwork] = useState<ArtworkConfig>({
    preset: 'cala-studio',
    brandTitle: 'CAJALAB',
    subtitle: 'EDICIÓN ESPECIAL',
    textFace: 'front',
    textColor: null,
    textRotation: 0,
    accentColor: '#0D9488',
    boardColorOverride: null,
    faceColors: {},
    images: [],
    wrapMode: 'front',
  });

  const activeDieline = useMemo(
    () => generateDieline(template, dimensions),
    [template, dimensions]
  );

  const selectTemplate = (next: PackagingTemplate, targetView?: StudioView) => {
    setTemplate(next);
    setDimensions({ ...next.defaultDimensions });
    setBoardId(next.recommendedBoard);
    if (targetView) setView(targetView);
  };

  const navItems: Array<{ id: StudioView; label: Record<Language, string>; icon: React.ReactNode }> = [
    { id: 'catalog', label: { es: 'Catálogo', en: 'Catalog' }, icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'dieline', label: { es: 'Troquel 1:1', en: '1:1 Dieline' }, icon: <PenTool className="h-3.5 w-3.5" /> },
    { id: 'studio3d', label: { es: 'Estudio 3D', en: '3D Studio' }, icon: <Box className="h-3.5 w-3.5" /> },
    { id: 'calculator', label: { es: 'Calculadora', en: 'Calculator' }, icon: <Calculator className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Header Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D9488] text-white">
              <Box className="h-4 w-4" />
            </span>
            <span className="text-[17px] font-extrabold tracking-tight text-[#0F172A]">
              Caja<span className="text-[#0D9488]">Lab</span>
            </span>
          </button>

          {/* Zone 2: Single-line Primary Navigation */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-5 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'border-[#0D9488] text-[#0F4C5C]'
                      : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label[lang]}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action CTA */}
          <button
            type="button"
            onClick={() =>
              exportDielinePdf(template, dimensions, activeDieline, 'scale-1-1', {
                boardId,
                finishId,
                artwork,
              })
            }
            className="hidden sm:inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0F766E]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{lang === 'es' ? 'Descargar PDF 1:1' : 'Export 1:1 PDF'}</span>
          </button>
        </div>
      </header>

      {/* Workspace Utility Strip (below header — hosts context, units & ES/EN switch) */}
      {view !== 'studio3d' && (
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center gap-2 text-[#475569]">
              <span className="font-mono-num font-semibold text-[#0F4C5C]">{template.code}</span>
              <span>·</span>
              <span className="font-medium text-[#0F172A]">{template.name[lang]}</span>
              <span>·</span>
              <span className="font-mono-num text-[#64748B]">
                {dimensions.length} × {dimensions.width} × {dimensions.height} mm
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Unit switcher */}
              <div className="flex items-center rounded-md border border-[#CBD5E1] bg-white p-0.5">
                {(['mm', 'cm', 'in'] as UnitSystem[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`rounded px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
                      unit === u ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>

              {/* Language switcher */}
              <div className="flex items-center rounded-md border border-[#CBD5E1] bg-white p-0.5">
                {(['es', 'en'] as Language[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLang(l)}
                    className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                      lang === l ? 'bg-[#0D9488] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Workspace View */}
      <main className="flex-1">
        {view === 'catalog' && (
          <CatalogView
            lang={lang}
            unit={unit}
            activeTemplateId={template.id}
            onSelectDieline={(t) => selectTemplate(t, 'dieline')}
            onSelect3D={(t) => selectTemplate(t, 'studio3d')}
          />
        )}

        {view === 'dieline' && (
          <DielineEditorView
            lang={lang}
            unit={unit}
            template={template}
            dimensions={dimensions}
            boardId={boardId}
            finishId={finishId}
            artwork={artwork}
            onChangeTemplate={(t) => selectTemplate(t)}
            onChangeDimensions={setDimensions}
            onOpen3D={() => setView('studio3d')}
          />
        )}

        {view === 'studio3d' && (
          <Studio3DView
            lang={lang}
            template={template}
            dimensions={dimensions}
            boardId={boardId}
            finishId={finishId}
            artwork={artwork}
            onChangeTemplate={(t) => selectTemplate(t)}
            onChangeDimensions={setDimensions}
            onChangeBoard={setBoardId}
            onChangeFinish={setFinishId}
            onChangeArtwork={setArtwork}
            onOpenDieline={() => setView('dieline')}
          />
        )}

        {view === 'calculator' && (
          <CalculatorView
            lang={lang}
            unit={unit}
            template={template}
            dimensions={dimensions}
            boardId={boardId}
            finishId={finishId}
            artwork={artwork}
            onChangeDimensions={setDimensions}
          />
        )}
      </main>

      {/* Packfino-style Dark Slate Footer (omitted on full-viewport 3D Studio) */}
      {view !== 'studio3d' && (
        <footer className="mt-12 bg-[#0F172A] text-slate-300">
          <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div>
              <div className="flex items-center gap-2 text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0D9488]">
                  <Box className="h-4 w-4 text-white" />
                </span>
                <span className="text-base font-extrabold">CajaLab</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {lang === 'es'
                  ? 'Plataforma paramétrica de diseño de empaques, troqueles 1:1 para imprenta y mockups 3D interactivos.'
                  : 'Parametric packaging engineering, 1:1 print-ready dielines, and interactive 3D mockup studio.'}
              </p>
              <p className="mt-3 font-mono-num text-xs font-semibold text-[#2DD4BF]">
                cajalab.ebyzom.com
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold tracking-wider text-white uppercase">
                {lang === 'es' ? 'Estructuras' : 'Box Styles'}
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                {PACKAGING_TEMPLATES.slice(0, 5).map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => selectTemplate(t, 'dieline')}
                      className="hover:text-white text-left"
                    >
                      {t.name[lang]}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold tracking-wider text-white uppercase">
                {lang === 'es' ? 'Herramientas' : 'Studio Tools'}
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <button type="button" onClick={() => setView('catalog')} className="hover:text-white">
                    {lang === 'es' ? 'Catálogo ECMA / FEFCO' : 'ECMA / FEFCO Catalog'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setView('dieline')} className="hover:text-white">
                    {lang === 'es' ? 'Generador Troquel PDF 1:1' : '1:1 Print PDF Generator'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setView('studio3d')} className="hover:text-white">
                    {lang === 'es' ? 'Estudio de Diseño 3D' : '3D Design Studio'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setView('calculator')} className="hover:text-white">
                    {lang === 'es' ? 'Calculadora de Pliego y Envío' : 'Sheet & Shipping Calculator'}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold tracking-wider text-white uppercase">
                {lang === 'es' ? 'Estándares de Imprenta' : 'Prepress Standards'}
              </h4>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {lang === 'es'
                  ? 'Todos los planos PDF se generan a escala exacta 1:1 (1 mm = 2.8346 pt) con capas de corte en rojo, hendidos en azul y sangrado perimetral.'
                  : 'All PDF dielines export at true 1:1 scale (1 mm = 2.8346 pt) with red cut paths, blue dashed creases, and bleed.'}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-800">
            <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-slate-500 sm:px-6 lg:px-8">
              <span>© {new Date().getFullYear()} CajaLab · PackagingStudio (cajalab.ebyzom.com)</span>
              <span>ECMA · FEFCO · PDF 1:1 · DXF · SVG · 3D PNG</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

export default App;
