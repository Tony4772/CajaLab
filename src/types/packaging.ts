export type Language = 'es' | 'en';

export type UnitSystem = 'mm' | 'cm' | 'in';

export type StudioView = 'catalog' | 'dieline' | 'studio3d' | 'calculator';

export type StructuralFamily =
  | 'tuck-reverse'
  | 'tuck-straight'
  | 'mailer-roll'
  | 'rsc-slotted'
  | 'two-piece-tray'
  | 'display-pdq'
  | 'gable-box'
  | 'pillow-box'
  | 'open-sleeve'
  | 'prism-box'
  | 'pyramid-box'
  | 'clamshell-oyster'
  | 'cylinder-tube'
  | 'pouch-bag'
  | 'label-vessel'
  | 'print-flat';

export type PackagingCategory =
  | 'all'
  | 'boxes'
  | 'bags-pouches'
  | 'labels-stickers'
  | 'bottles'
  | 'jars'
  | 'cans-tins'
  | 'cups-mugs'
  | 'tubes'
  | 'cards-print';

export type IndustryTag =
  | 'all'
  | 'cosmetics'
  | 'food'
  | 'bakery'
  | 'candles'
  | 'apparel'
  | 'jewelry'
  | 'electronics'
  | 'coffee'
  | 'chocolate'
  | 'cereal'
  | 'beverages'
  | 'soap'
  | 'gifts'
  | 'holiday'
  | 'automotive'
  | 'vape'
  | 'ecommerce'
  | 'cbd'
  | 'pharma'
  | 'pets'
  | 'toys'
  | 'stationery'
  | 'hardware'
  | 'footwear';

export type BoardMaterialId = 'sbs-white' | 'kraft-natural' | 'black-dyed' | 'corrugated-eb';

export type SurfaceFinishId = 'matte' | 'satin' | 'gloss-uv' | 'soft-touch';

export type ArtworkPresetId = 'none' | 'botanica' | 'roast-coffee' | 'lumen-tech' | 'cala-studio' | 'custom';

export type BagStyle =
  | 'shopping'
  | 'sos'
  | 'doypack'
  | 'flat-bottom'
  | 'side-gusset'
  | '3side-seal'
  | 'flow-wrap'
  | 'poly-mailer'
  | 'diecut-handle'
  | 'wine-bag';

export type VesselStyle =
  | 'plastic-bottle'
  | 'glass-bottle'
  | 'wine-bottle'
  | 'dropper'
  | 'pump'
  | 'supplement'
  | 'spray'
  | 'square-bottle'
  | 'jar'
  | 'cosmetic-jar'
  | 'beverage-can'
  | 'food-can'
  | 'round-tin'
  | 'aerosol'
  | 'squeeze-tube'
  | 'paper-cup'
  | 'cup-sleeve'
  | 'mug'
  | 'tumbler'
  | 'wrap-label';

export type PrintStyle =
  | 'envelope'
  | 'label-sheet'
  | 'single-fold'
  | 'tent-card'
  | 'trifold'
  | 'pocket-folder'
  | 'flat-card'
  | 'cr80'
  | 'poster'
  | 'neck-tag';

export interface BoxDimensions {
  length: number; // L (front width or diameter) in mm
  width: number;  // W (side depth or diameter) in mm
  height: number; // H (vertical height) in mm
  thickness: number; // Board caliper / flute thickness in mm
  bleed: number;  // Bleed margin in mm
}

export interface TemplateFeatures {
  hasWindow?: boolean;
  hasHangTab?: boolean;
  bottomStyle?:
    | 'tuck'
    | 'autolock'
    | 'snaplock'
    | 'seal-end'
    | 'glued-bottom'
    | 'slotted-half'
    | 'slotted-overlap'
    | 'slotted-full'
    | 'open-top';
  hasHeader?: boolean;
  isSleeve?: boolean;
  isBookStyle?: boolean;
  hasTearStrip?: boolean;
  isHexagonal?: boolean;
  prismSides?: 3 | 5 | 6 | 8;
  hasDispenser?: boolean;
  hasHandHoles?: boolean;
  hasNeck?: boolean;
  hasInsert?: boolean;
  isOyster?: boolean;
  isScoop?: boolean;
  isMagnetic?: boolean;
  isMatchbox?: boolean;
  isSlim?: boolean;
  bagStyle?: BagStyle;
  vesselStyle?: VesselStyle;
  printStyle?: PrintStyle;
}

export interface PackagingTemplate {
  id: string;
  code: string;
  family: StructuralFamily;
  category: Exclude<PackagingCategory, 'all'>;
  industries: Exclude<IndustryTag, 'all'>[];
  name: Record<Language, string>;
  description: Record<Language, string>;
  assemblyGuide: Record<Language, string>;
  printNotes: Record<Language, string>;
  defaultDimensions: BoxDimensions;
  minDimensions: { length: number; width: number; height: number };
  maxDimensions: { length: number; width: number; height: number };
  recommendedBoard: BoardMaterialId;
  features: TemplateFeatures;
}

export interface DielineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DielinePath {
  d: string;
  layer: 'cut' | 'crease' | 'bleed';
  closed?: boolean;
}

export interface DielineDimensionNote {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offset: number;
}

export type PanelRotationDeg = 0 | 90 | -90 | 180;

export interface DielinePanelRect {
  id: string;
  label: string;
  face?: BoxFaceId;
  colorOnlyFace?: BoxFaceId;
  rotation?: PanelRotationDeg;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GeneratedDieline {
  widthMm: number;
  heightMm: number;
  flatAreaM2: number;
  outerCutCount?: number;
  cutPaths: string[];
  creasePaths: string[];
  bleedPaths: string[];
  cutSegments: DielineSegment[];
  creaseSegments: DielineSegment[];
  dimensions: DielineDimensionNote[];
  panels: DielinePanelRect[];
}

export type BoxFaceId = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export type ImageFitMode = 'fit' | 'fill';

export interface ArtworkImageLayer {
  id: string;
  name: string;
  url: string;
  face: BoxFaceId;
  fitMode: ImageFitMode;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number; // degrees (-180 to 180)
}

export interface ArtworkConfig {
  preset: ArtworkPresetId;
  brandTitle: string;
  subtitle: string;
  textFace: BoxFaceId;
  textColor: string | null;
  textRotation: number; // degrees (-180 to 180)
  accentColor: string;
  boardColorOverride: string | null;
  faceColors: Partial<Record<BoxFaceId, string>>;
  images: ArtworkImageLayer[];
  wrapMode: 'front' | 'front-back' | 'all-panels';
}
