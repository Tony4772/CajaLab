import React, { useMemo } from 'react';
import { PackagingTemplate } from '../types/packaging';
import { BOARD_MATERIALS } from '../data/packagingCatalog';
import { generateDieline } from '../engine/dielineGenerator';

interface TemplateThumbnailProps {
  template: PackagingTemplate;
}

export const TemplateThumbnail: React.FC<TemplateThumbnailProps> = ({ template }) => {
  const board = BOARD_MATERIALS[template.recommendedBoard];

  const palette = useMemo(
    () => ({
      front: '#1E4E68',
      side: '#14384C',
      top: '#2B688A',
      stroke: '#0F2B3B',
      ink: '#FFFFFF',
    }),
    []
  );

  const miniDieline = useMemo(
    () => generateDieline(template, template.defaultDimensions),
    [template]
  );

  const vb = useMemo(() => {
    const pad = 12;
    return `${-pad} ${-pad} ${miniDieline.widthMm + pad * 2} ${miniDieline.heightMm + pad * 2}`;
  }, [miniDieline]);

  const renderIsometricVisual = () => {
    const { family, features } = template;

    if (family === 'pillow-box') {
      return (
        <g transform="translate(115, 76)">
          <path d="M -68 -18 Q 0 -46 68 -18 L 68 24 Q 0 50 -68 24 Z" fill={palette.front} stroke={palette.stroke} strokeWidth="1.5" />
          <path d="M -68 -18 Q -50 3 -68 24" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          <path d="M 68 -18 Q 50 3 68 24" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          {features.hasWindow && <rect x="-32" y="-14" width="64" height="30" rx="6" fill="#E0F2FE" fillOpacity="0.86" stroke={palette.stroke} strokeWidth="1" />}
          <text x="0" y="6" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" opacity="0.88" fontFamily="Plus Jakarta Sans, sans-serif">
            CajaLab
          </text>
        </g>
      );
    }

    if (family === 'gable-box') {
      return (
        <g transform="translate(115, 82)">
          <polygon points="-46,-10 18,-10 18,44 -46,44" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="18,-10 56,-26 56,26 18,44" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-46,-10 -28,-38 36,-38 18,-10" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="18,-10 36,-38 56,-26" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          <rect x="-26" y="-52" width="60" height="14" rx="2" fill={palette.top} stroke={palette.stroke} strokeWidth="1.3" />
          <rect x="-10" y="-48" width="28" height="6" rx="3" fill="#F1F5F9" stroke={palette.stroke} strokeWidth="1" />
          {features.hasWindow && <rect x="-34" y="2" width="38" height="24" rx="3" fill="#E0F2FE" fillOpacity="0.85" stroke={palette.stroke} strokeWidth="1" />}
        </g>
      );
    }

    if (family === 'open-sleeve') {
      return (
        <g transform="translate(115, 78)">
          <polygon points="-58,-10 12,-34 62,-12 -8,14" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-58,-10 -8,14 -8,32 -58,8" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-8,14 62,-12 62,6 -8,32" fill="#E2E8F0" stroke={palette.stroke} strokeWidth="1.2" />
          <text x="-2" y="-7" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" opacity="0.9" fontFamily="Plus Jakarta Sans, sans-serif">
            CajaLab
          </text>
        </g>
      );
    }

    if (family === 'prism-box') {
      const sides = features.prismSides || 6;
      if (sides === 3) {
        return (
          <g transform="translate(115, 84)">
            <polygon points="-44,-44 12,-28 12,42 -44,24" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="12,-28 46,-46 46,24 12,42" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="-44,-44 46,-46 12,-28" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          </g>
        );
      }
      return (
        <g transform="translate(115, 82)">
          <polygon points="-44,-28 -14,-16 -14,42 -44,28" fill={palette.side} stroke={palette.stroke} strokeWidth="1.3" />
          <polygon points="-14,-16 20,-16 20,42 -14,42" fill={palette.front} stroke={palette.stroke} strokeWidth="1.3" />
          <polygon points="20,-16 46,-30 46,28 20,42" fill={palette.side} stroke={palette.stroke} strokeWidth="1.3" />
          <polygon points="-44,-28 -14,-44 20,-44 46,-30 20,-16 -14,-16" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (family === 'pyramid-box') {
      return (
        <g transform="translate(115, 88)">
          <polygon points="0,-60 -46,24 6,38" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="0,-60 6,38 48,18" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (family === 'clamshell-oyster') {
      if (features.isOyster) {
        return (
          <g transform="translate(115, 82)">
            <polygon points="-46,-26 14,-26 8,34 -38,34" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="14,-26 48,-40 38,20 8,34" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="-46,-26 -14,-42 48,-40 14,-26" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          </g>
        );
      }
      return (
        <g transform="translate(115, 82)">
          <polygon points="-50,4 6,24 54,4 44,32 6,46 -42,26" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-50,-14 6,-34 54,-14 6,10" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-50,-14 6,10 6,24 -50,4" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="6,10 54,-14 54,4 6,24" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (family === 'cylinder-tube') {
      return (
        <g transform="translate(115, 82)">
          <rect x="-32" y="-38" width="64" height="82" rx="4" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <ellipse cx="0" cy="44" rx="32" ry="9" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          <rect x="-34" y="-48" width="68" height="22" rx="3" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <ellipse cx="0" cy="-48" rx="34" ry="9" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (family === 'pouch-bag') {
      const style = features.bagStyle || 'doypack';
      if (style === 'shopping' || style === 'sos' || style === 'diecut-handle' || style === 'wine-bag') {
        const bw = style === 'wine-bag' ? 28 : 44;
        const bh = style === 'wine-bag' ? 92 : 76;
        return (
          <g transform="translate(115, 84)">
            {(style === 'shopping' || style === 'wine-bag') && (
              <path d={`M -${bw * 0.4} -${bh * 0.5} C -${bw * 0.4} -${bh * 0.78}, ${bw * 0.25} -${bh * 0.78}, ${bw * 0.25} -${bh * 0.5}`} fill="none" stroke={palette.stroke} strokeWidth="2.4" />
            )}
            <polygon points={`-${bw},-${bh / 2} ${bw * 0.55},-${bh / 2} ${bw * 0.55},${bh / 2} -${bw},${bh / 2}`} fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points={`${bw * 0.55},-${bh / 2} ${bw + 10},-${bh / 2 + 10} ${bw + 10},${bh / 2 - 10} ${bw * 0.55},${bh / 2}`} fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
            {style === 'diecut-handle' && (
              <rect x={-bw * 0.42} y={-bh / 2 + 8} width={bw * 0.55} height="8" rx="4" fill="#F1F5F9" stroke={palette.stroke} strokeWidth="1" />
            )}
          </g>
        );
      }
      return (
        <g transform="translate(115, 82)">
          <path d="M -38 -48 L 38 -48 L 44 42 Q 0 52 -44 42 Z" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <line x1="-38" y1="-34" x2="38" y2="-34" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
          {features.hasWindow && <rect x="-24" y="-8" width="48" height="26" rx="4" fill="#E0F2FE" fillOpacity="0.88" stroke={palette.stroke} strokeWidth="1" />}
          {features.hasHangTab && <circle cx="0" cy="-41" r="3" fill="#F1F5F9" />}
          <text x="0" y="-12" textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF" opacity="0.88" fontFamily="Plus Jakarta Sans, sans-serif">
            CajaLab
          </text>
        </g>
      );
    }

    if (family === 'label-vessel') {
      const style = features.vesselStyle || 'plastic-bottle';
      if (style === 'mug') {
        return (
          <g transform="translate(115, 82)">
            <path d="M 28 -22 C 48 -22 48 22 28 22" fill="none" stroke="#CBD5E1" strokeWidth="7" strokeLinecap="round" />
            <rect x="-32" y="-38" width="60" height="78" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.4" />
            <rect x="-32" y="-24" width="60" height="50" fill={palette.front} />
            <ellipse cx="-2" cy="-38" rx="30" ry="7" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.2" />
          </g>
        );
      }
      if (style === 'paper-cup' || style === 'cup-sleeve') {
        return (
          <g transform="translate(115, 84)">
            <polygon points="-32,-34 32,-34 22,42 -22,42" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.4" />
            <polygon points="-29,-16 29,-16 25,18 -25,18" fill={palette.front} />
            <rect x="-35" y="-44" width="70" height="11" rx="3" fill="#1E293B" />
          </g>
        );
      }
      if (style === 'beverage-can' || style === 'food-can' || style === 'round-tin' || style === 'aerosol' || style === 'tumbler') {
        const ch = style === 'round-tin' ? 46 : 84;
        return (
          <g transform="translate(115, 84)">
            <rect x="-26" y={-ch / 2} width="52" height={ch} rx="6" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.4" />
            <rect x="-26" y={-ch * 0.34} width="52" height={ch * 0.68} fill={palette.front} />
            <ellipse cx="0" cy={-ch / 2} rx="26" ry="6" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.2" />
          </g>
        );
      }
      if (style === 'squeeze-tube') {
        return (
          <g transform="translate(115, 82)">
            <polygon points="-26,-48 26,-48 16,30 -16,30" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.3" />
            <polygon points="-23,-30 23,-30 18,16 -18,16" fill={palette.front} />
            <rect x="-12" y="30" width="24" height="16" rx="2" fill="#0F172A" />
          </g>
        );
      }
      if (style === 'jar' || style === 'cosmetic-jar' || style === 'supplement') {
        const isAmber = style === 'jar';
        return (
          <g transform="translate(115, 84)">
            <rect x="-32" y="-24" width="64" height="62" rx="8" fill={isAmber ? '#B45309' : '#E2E8F0'} fillOpacity="0.85" stroke="#64748B" strokeWidth="1.3" />
            <rect x="-32" y="-12" width="64" height="38" fill={palette.front} />
            <rect x="-28" y="-40" width="56" height="16" rx="3" fill={isAmber ? '#D97706' : '#0F172A'} />
          </g>
        );
      }
      // Bottles (Amber glass, clear PET, wine, dropper, pump, spray, square)
      const isAmber = style === 'glass-bottle' || style === 'dropper';
      const isWine = style === 'wine-bottle';
      const fillCol = isAmber ? '#78350F' : isWine ? '#14532D' : '#CFE8F5';
      return (
        <g transform="translate(115, 84)">
          <rect x="-10" y="-54" width="20" height="18" rx="3" fill="#0F172A" />
          <path d="M -10 -36 L -24 -12 L -24 44 Q 0 48 24 44 L 24 -12 L 10 -36 Z" fill={fillCol} stroke="#475569" strokeWidth="1.3" />
          <rect x="-24" y="-6" width="48" height="40" fill={palette.front} />
        </g>
      );
    }

    if (family === 'print-flat') {
      const style = features.printStyle || 'flat-card';
      if (style === 'trifold' || style === 'single-fold' || style === 'pocket-folder') {
        return (
          <g transform="translate(115, 80)">
            <polygon points="-54,-38 -10,-46 -10,40 -54,48" fill={palette.front} stroke={palette.stroke} strokeWidth="1.3" />
            <polygon points="-10,-46 28,-38 28,48 -10,40" fill={palette.top} stroke={palette.stroke} strokeWidth="1.3" />
            <polygon points="28,-38 58,-44 58,42 28,48" fill={palette.side} stroke={palette.stroke} strokeWidth="1.3" />
          </g>
        );
      }
      if (style === 'tent-card') {
        return (
          <g transform="translate(115, 84)">
            <polygon points="-36,-42 18,-42 28,40 -46,40" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="18,-42 46,32 28,40" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          </g>
        );
      }
      return (
        <g transform="translate(115, 80)">
          <rect x="-52" y="-36" width="104" height="72" rx="6" fill={palette.front} stroke={palette.stroke} strokeWidth="1.5" />
          {style === 'envelope' && (
            <polyline points="-52,-36 0,6 52,-36" fill="none" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.6" />
          )}
          <text x="0" y="6" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF" opacity="0.9" fontFamily="Plus Jakarta Sans, sans-serif">
            CajaLab
          </text>
        </g>
      );
    }

    if (family === 'mailer-roll') {
      return (
        <g transform="translate(115, 82)">
          <polygon points="-58,-4 8,-28 66,-6 0,20" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-58,-4 0,20 0,44 -58,20" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="0,20 66,-6 66,18 0,44" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          {features.hasWindow && <polygon points="-28,-4 6,-17 34,-6 0,7" fill="#E0F2FE" fillOpacity="0.82" stroke={palette.stroke} strokeWidth="1.1" />}
          {features.hasTearStrip && <line x1="-54" y1="8" x2="-4" y2="28" stroke="#FFFFFF" strokeWidth="1.4" strokeDasharray="3 2" />}
        </g>
      );
    }

    if (family === 'two-piece-tray') {
      if (features.isSleeve) {
        return (
          <g transform="translate(115, 82)">
            <polygon points="-62,2 -14,-18 22,-4 -26,16" fill="#E2E8F0" stroke={palette.stroke} strokeWidth="1.3" />
            <polygon points="-62,2 -26,16 -26,34 -62,20" fill="#CBD5E1" stroke={palette.stroke} strokeWidth="1.3" />
            <polygon points="-24,-14 34,-36 68,-22 10,0" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="-24,-14 10,0 10,24 -24,10" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
            <polygon points="10,0 68,-22 68,2 10,24" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
            {features.hasWindow && <polygon points="-6,-14 28,-27 48,-18 14,-5" fill="#E0F2FE" fillOpacity="0.85" stroke={palette.stroke} strokeWidth="1" />}
          </g>
        );
      }
      return (
        <g transform="translate(115, 82)">
          <polygon points="-56,6 4,30 62,4 62,22 4,48 -56,24" fill={palette.side} stroke={palette.stroke} strokeWidth="1.3" />
          <polygon points="-60,-10 4,-34 66,-8 4,18" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-60,-10 4,18 4,34 -60,6" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="4,18 66,-8 66,8 4,34" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          {features.hasWindow && <polygon points="-32,-10 4,-24 38,-9 4,5" fill="#E0F2FE" fillOpacity="0.85" stroke={palette.stroke} strokeWidth="1" />}
        </g>
      );
    }

    if (family === 'display-pdq') {
      return (
        <g transform="translate(115, 84)">
          {features.hasHeader && <polygon points="-22,-54 44,-30 44,4 -22,-20" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />}
          <polygon points="-22,-20 44,4 44,24 -22,0" fill={palette.side} stroke={palette.stroke} strokeWidth="1.3" />
          <polygon points="-22,-20 -58,-2 -58,20 -22,2" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="-58,8 8,32 8,44 -58,20" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="8,32 44,12 44,24 8,44" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (family === 'rsc-slotted') {
      return (
        <g transform="translate(115, 80)">
          <polygon points="-52,-18 6,-40 62,-16 4,6" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
          <line x1="-22" y1="-29" x2="34" y2="-5" stroke={palette.stroke} strokeWidth="1.2" />
          <polygon points="-52,-18 4,6 4,48 -52,24" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
          <polygon points="4,6 62,-16 62,26 4,48" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
          {features.hasHandHoles && <ellipse cx="33" cy="14" rx="9" ry="4" fill="#F1F5F9" stroke={palette.stroke} strokeWidth="1" />}
        </g>
      );
    }

    // Default tuck cartons
    return (
      <g transform="translate(115, 84)">
        {features.hasHangTab && (
          <g>
            <polygon points="-38,-68 6,-52 6,-32 -38,-48" fill={palette.top} stroke={palette.stroke} strokeWidth="1.3" />
            <ellipse cx="-16" cy="-54" rx="6" ry="2.5" fill="#F1F5F9" />
          </g>
        )}
        <polygon points="-38,-48 6,-32 42,-46 -2,-62" fill={palette.top} stroke={palette.stroke} strokeWidth="1.4" />
        <polygon points="-38,-48 6,-32 6,46 -38,30" fill={palette.front} stroke={palette.stroke} strokeWidth="1.4" />
        <polygon points="6,-32 42,-46 42,32 6,46" fill={palette.side} stroke={palette.stroke} strokeWidth="1.4" />
        {features.hasWindow && <polygon points="-30,-30 -2,-20 -2,22 -30,12" fill="#E0F2FE" fillOpacity="0.88" stroke={palette.stroke} strokeWidth="1.1" />}
        {features.hasDispenser && <polygon points="-28,12 -4,21 -4,38 -28,29" fill="#F1F5F9" stroke={palette.stroke} strokeWidth="1" />}
        <text x="-16" y="-2" textAnchor="middle" fontSize="7" fontWeight="700" fill="#FFFFFF" opacity="0.82" transform="skewY(20)" fontFamily="Plus Jakarta Sans, sans-serif">
          CajaLab
        </text>
      </g>
    );
  };

  return (
    <div className="relative h-44 w-full overflow-hidden rounded-lg bg-[#F1F5F9]/80 border border-[#E2E8F0]">
      <svg viewBox="0 0 230 156" className="h-full w-full select-none">
        <ellipse cx="115" cy="126" rx="54" ry="12" fill="#0F172A" opacity="0.06" />
        {renderIsometricVisual()}
      </svg>

      <span className="pointer-events-none absolute top-2.5 right-2.5 text-[10px] font-mono-num font-semibold tracking-wide text-[#475569]">
        3D · {board.caliperMm} mm
      </span>

      <div className="pointer-events-none absolute bottom-2 left-2 h-14 w-16 rounded border border-[#CBD5E1] bg-white/95 p-1 shadow-xs">
        <svg viewBox={vb} className="h-full w-full">
          {miniDieline.creasePaths.map((d, i) => (
            <path key={`c-${i}`} d={d} fill="none" stroke="#0284C7" strokeWidth={2.5} strokeDasharray="4 3" />
          ))}
          {miniDieline.cutPaths.map((d, i) => (
            <path key={`k-${i}`} d={d} fill="none" stroke="#DC2626" strokeWidth={3.2} />
          ))}
        </svg>
      </div>
    </div>
  );
};
