import React, { useMemo, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Container,
  Cylinder,
  FileText,
  Info,
  Layers,
  Milk,
  Package,
  PenTool,
  Search,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import {
  IndustryTag,
  Language,
  PackagingCategory,
  PackagingTemplate,
  UnitSystem,
} from '../types/packaging';
import { PACKAGING_TEMPLATES } from '../data/packagingCatalog';
import { TemplateThumbnail } from './TemplateThumbnail';

interface CatalogViewProps {
  lang: Language;
  unit: UnitSystem;
  activeTemplateId: string;
  onSelectDieline: (template: PackagingTemplate) => void;
  onSelect3D: (template: PackagingTemplate) => void;
}

const ITEMS_PER_PAGE = 24;

export function formatDimRange(mm: number, unit: UnitSystem): string {
  if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`;
  if (unit === 'in') return `${(mm / 25.4).toFixed(2)} in`;
  return `${Math.round(mm)} mm`;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  lang,
  unit,
  activeTemplateId,
  onSelectDieline,
  onSelect3D,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PackagingCategory>('all');
  const [industry, setIndustry] = useState<IndustryTag>('all');
  const [page, setPage] = useState(1);
  const [guideTemplate, setGuideTemplate] = useState<PackagingTemplate | null>(null);

  const categories: Array<{ id: PackagingCategory; label: Record<Language, string>; icon: React.ReactNode }> = [
    { id: 'all', label: { es: 'Todos', en: 'All' }, icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'boxes', label: { es: 'Cajas', en: 'Boxes' }, icon: <Box className="h-3.5 w-3.5" /> },
    { id: 'bags-pouches', label: { es: 'Bolsas y pouches', en: 'Bags & pouches' }, icon: <ShoppingBag className="h-3.5 w-3.5" /> },
    { id: 'labels-stickers', label: { es: 'Etiquetas y stickers', en: 'Labels & stickers' }, icon: <Tag className="h-3.5 w-3.5" /> },
    { id: 'bottles', label: { es: 'Botellas', en: 'Bottles' }, icon: <Milk className="h-3.5 w-3.5" /> },
    { id: 'jars', label: { es: 'Frascos', en: 'Jars' }, icon: <Container className="h-3.5 w-3.5" /> },
    { id: 'cans-tins', label: { es: 'Latas y envases', en: 'Cans & tins' }, icon: <Package className="h-3.5 w-3.5" /> },
    { id: 'cups-mugs', label: { es: 'Vasos y tazas', en: 'Cups & mugs' }, icon: <Coffee className="h-3.5 w-3.5" /> },
    { id: 'tubes', label: { es: 'Tubos', en: 'Tubes' }, icon: <Cylinder className="h-3.5 w-3.5" /> },
    { id: 'cards-print', label: { es: 'Tarjetas e impresos', en: 'Cards & print' }, icon: <FileText className="h-3.5 w-3.5" /> },
  ];

  const industries: Array<{ id: IndustryTag; label: Record<Language, string> }> = [
    { id: 'all', label: { es: 'Todas las industrias', en: 'All industries' } },
    { id: 'cosmetics', label: { es: 'Cosmética y Belleza', en: 'Cosmetics & Beauty' } },
    { id: 'food', label: { es: 'Alimentos y Restaurantes', en: 'Food & Restaurant' } },
    { id: 'bakery', label: { es: 'Panadería y Repostería', en: 'Bakery' } },
    { id: 'candles', label: { es: 'Velas y Aromas', en: 'Candles' } },
    { id: 'apparel', label: { es: 'Ropa y Moda', en: 'Apparel & Fashion' } },
    { id: 'jewelry', label: { es: 'Joyería y Relojería', en: 'Jewelry' } },
    { id: 'electronics', label: { es: 'Electrónica y Gadgets', en: 'Electronics' } },
    { id: 'coffee', label: { es: 'Café y Té', en: 'Coffee & Tea' } },
    { id: 'chocolate', label: { es: 'Chocolate y Dulces', en: 'Chocolate & Candy' } },
    { id: 'cereal', label: { es: 'Cereales y Secos', en: 'Cereal & Dry Food' } },
    { id: 'beverages', label: { es: 'Botellas y Bebidas', en: 'Bottles & Beverages' } },
    { id: 'soap', label: { es: 'Jabones y Baño', en: 'Soap & Bath' } },
    { id: 'gifts', label: { es: 'Regalos y Retail', en: 'Gifts & Retail' } },
    { id: 'holiday', label: { es: 'Navidad y Temporada', en: 'Christmas & Holiday' } },
    { id: 'automotive', label: { es: 'Automotriz', en: 'Automotive' } },
    { id: 'vape', label: { es: 'Tabaco y Vape', en: 'Tobacco & Vape' } },
    { id: 'ecommerce', label: { es: 'E-commerce y Suscripción', en: 'E-commerce & Subscription' } },
    { id: 'cbd', label: { es: 'CBD y Cannabis', en: 'CBD & Cannabis' } },
    { id: 'pharma', label: { es: 'Farmacia y Salud', en: 'Pharma & Health' } },
    { id: 'pets', label: { es: 'Mascotas', en: 'Pet Products' } },
    { id: 'toys', label: { es: 'Juguetes y Juegos', en: 'Toys & Games' } },
    { id: 'stationery', label: { es: 'Papelería y Oficina', en: 'Stationery & Office' } },
    { id: 'hardware', label: { es: 'Ferretería y Herramientas', en: 'Hardware & Tools' } },
    { id: 'footwear', label: { es: 'Calzado y Accesorios', en: 'Shoes & Footwear' } },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PACKAGING_TEMPLATES.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (industry !== 'all' && !t.industries.includes(industry)) return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.name.es.toLowerCase().includes(q) ||
        t.name.en.toLowerCase().includes(q) ||
        t.description.es.toLowerCase().includes(q) ||
        t.description.en.toLowerCase().includes(q)
      );
    });
  }, [query, category, industry]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * ITEMS_PER_PAGE;
  const paginated = filtered.slice(startIdx, startIdx + ITEMS_PER_PAGE);
  const rangeStart = filtered.length === 0 ? 0 : startIdx + 1;
  const rangeEnd = startIdx + paginated.length;

  const handleCategoryChange = (next: PackagingCategory) => {
    setCategory(next);
    setPage(1);
  };

  const handleIndustryChange = (next: IndustryTag) => {
    setIndustry(next);
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Search + Intro Strip (Packfino architecture) */}
      <div className="mb-6 grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs lg:grid-cols-[1.35fr_1fr] lg:items-center">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={
              lang === 'es'
                ? 'Buscar entre 96 estructuras — ej. caja velas, doypack, botella, lata, vaso, folleto...'
                : 'Search 96+ templates — e.g. candle box, doypack, bottle, can, cup, brochure...'
            }
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 pr-9 pl-10 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 rounded p-0.5 text-[#64748B] hover:text-[#0F172A]"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="text-xs leading-relaxed text-[#475569] sm:text-sm">
          {lang === 'es'
            ? 'Cada estructura de CajaLab abre con su medida parametrizable, plano de troquel 1:1 listo para imprenta en PDF/DXF/SVG y estudio de diseño 3D.'
            : 'Every CajaLab structure opens at your exact dimensions with a 1:1 print-ready dieline (PDF/DXF/SVG) and live 3D design studio.'}
        </p>
      </div>

      {/* Category Filter Tabs + Industry Selector */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0F4C5C]'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                }`}
              >
                {cat.icon}
                <span>{cat.label[lang]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#64748B]">
            {lang === 'es' ? 'Por uso:' : 'By use:'}
          </span>
          <select
            value={industry}
            onChange={(e) => handleIndustryChange(e.target.value as IndustryTag)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
          >
            {industries.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.label[lang]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Result Counter */}
      <div className="mb-4 flex items-center justify-between text-xs text-[#64748B]">
        <span className="font-mono-num">
          {lang === 'es'
            ? `Mostrando ${rangeStart}–${rangeEnd} de ${filtered.length} plantillas paramétricas`
            : `Showing ${rangeStart}–${rangeEnd} of ${filtered.length} templates`}
        </span>
        <span>cajalab.ebyzom.com</span>
      </div>

      {/* 4-column Packfino Catalog Grid */}
      {paginated.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#0F172A]">
            {lang === 'es' ? 'No encontramos estructuras con ese filtro.' : 'No templates match your search.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setIndustry('all');
            }}
            className="mt-3 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
          >
            {lang === 'es' ? 'Restablecer filtros' : 'Reset filters'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {paginated.map((t) => {
            const isSelected = t.id === activeTemplateId;
            return (
              <article
                key={t.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-3.5 transition-all hover:shadow-md ${
                  isSelected ? 'border-[#0D9488] ring-1 ring-[#0D9488]/30' : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <TemplateThumbnail template={t} />

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[11px] font-semibold tracking-wide text-[#0D9488]">
                      {t.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGuideTemplate(t)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#0F4C5C]"
                      title={lang === 'es' ? 'Ver guía de armado e imprenta' : 'View assembly & print guide'}
                    >
                      <Info className="h-3.5 w-3.5" />
                      <span>{lang === 'es' ? 'Guía' : 'Guide'}</span>
                    </button>
                  </div>

                  <h3 className="mt-1 text-[15px] font-bold leading-snug text-[#0F172A]">
                    {t.name[lang]}
                  </h3>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                    {t.description[lang]}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#F1F5F9]">
                  <p className="mb-2.5 font-mono-num text-[11px] text-[#64748B]">
                    {lang === 'es' ? 'Desde ' : 'From '}
                    {formatDimRange(t.minDimensions.length, unit)} × {formatDimRange(t.minDimensions.width, unit)} ×{' '}
                    {formatDimRange(t.minDimensions.height, unit)}
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDieline(t)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D9488]/50 hover:bg-white"
                    >
                      <PenTool className="h-3.5 w-3.5 text-[#0F4C5C]" />
                      <span>{lang === 'es' ? 'Troquel 1:1' : 'Dieline 1:1'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelect3D(t)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0D9488]/25 bg-[#0D9488]/10 px-2.5 py-2 text-xs font-semibold text-[#0F4C5C] transition-colors hover:bg-[#0D9488] hover:text-white"
                    >
                      <Box className="h-3.5 w-3.5" />
                      <span>{lang === 'es' ? 'Diseñar 3D' : '3D Studio'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 hover:bg-[#F8FAFC]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              className={`h-8 min-w-8 rounded-lg border px-2.5 font-mono-num text-xs font-semibold ${
                pNum === safePage
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              {pNum}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 hover:bg-[#F8FAFC]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Packfino-style "How It Works" Explanation Section */}
      <section className="mt-14 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-10 sm:px-10">
        <div className="text-center">
          <p className="font-mono-num text-[11px] font-semibold tracking-widest text-[#0D9488] uppercase">
            {lang === 'es' ? 'CÓMO FUNCIONA CAJALAB' : 'HOW CAJALAB WORKS'}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            {lang === 'es' ? 'Del troquel plano 1:1 al empaque terminado' : 'From flat 1:1 dieline to finished mockup'}
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#0D9488] font-mono-num text-xs font-bold text-white">
              1
            </span>
            <h3 className="mt-3 text-base font-bold text-[#0F172A]">
              {lang === 'es' ? 'Elige estructura y medidas' : 'Pick structure & exact size'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              {lang === 'es'
                ? 'Selecciona entre códigos ECMA y FEFCO con guía de armado. Ajusta largo, ancho, alto y espesor de cartón en milímetros.'
                : 'Choose from ECMA and FEFCO templates. Set exact length, width, height, and board caliper in millimeters.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#0F4C5C] font-mono-num text-xs font-bold text-white">
              2
            </span>
            <h3 className="mt-3 text-base font-bold text-[#0F172A]">
              {lang === 'es' ? 'Personaliza en el área de diseño 3D' : 'Customize in the 3D design studio'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              {lang === 'es'
                ? 'Aplica colores al cartón, sube tu logotipo o arte gráfico, añade textos de marca, cambia acabados (mate, barniz UV, soft-touch) y prueba el plegado.'
                : 'Change board colors, upload logos/artwork, edit brand typography, test matte/gloss UV finishes, and animate folding.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#0F172A] font-mono-num text-xs font-bold text-white">
              3
            </span>
            <h3 className="mt-3 text-base font-bold text-[#0F172A]">
              {lang === 'es' ? 'Descarga PDF 1:1 para imprenta' : 'Export 1:1 print PDF & 3D PNG'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              {lang === 'es'
                ? 'Descarga el plano vectorial en PDF escala real 1:1 (con líneas de corte rojas, hendidos azules, sangrado y regla de 100 mm), DXF, SVG o PNG 3D.'
                : 'Download 1:1 scale PDF dielines with cut/crease layers and calibration bar, plus DXF, SVG, or transparent 3D PNG renders.'}
            </p>
          </div>
        </div>
      </section>

      {/* Structure Technical Guide Modal */}
      {guideTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setGuideTemplate(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="font-mono-num text-xs font-semibold text-[#0D9488]">
                  {guideTemplate.code}
                </span>
                <h3 className="mt-1 text-lg font-bold text-[#0F172A]">{guideTemplate.name[lang]}</h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideTemplate(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#334155]">
              <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <p className="font-semibold text-[#0F172A]">
                  {lang === 'es' ? 'Descripción estructural' : 'Structural overview'}
                </p>
                <p className="mt-1">{guideTemplate.description[lang]}</p>
              </div>

              <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <p className="font-semibold text-[#0F172A]">
                  {lang === 'es' ? 'Cómo se arma' : 'How it folds & assembles'}
                </p>
                <p className="mt-1">{guideTemplate.assemblyGuide[lang]}</p>
              </div>

              <div className="rounded-lg bg-[#F0FDFA] p-3.5 border border-[#99F6E4]">
                <p className="font-semibold text-[#0F4C5C]">
                  {lang === 'es' ? 'Notas técnicas para imprenta (1:1)' : 'Print & prepress notes (1:1)'}
                </p>
                <p className="mt-1 text-[#115E59]">{guideTemplate.printNotes[lang]}</p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const chosen = guideTemplate;
                  setGuideTemplate(null);
                  onSelectDieline(chosen);
                }}
                className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                {lang === 'es' ? 'Abrir Troquel 1:1' : 'Open 1:1 Dieline'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = guideTemplate;
                  setGuideTemplate(null);
                  onSelect3D(chosen);
                }}
                className="rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E]"
              >
                {lang === 'es' ? 'Personalizar en 3D' : 'Customize in 3D'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
