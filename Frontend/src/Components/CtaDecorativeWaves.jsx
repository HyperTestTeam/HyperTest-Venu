import { useId } from 'react';

const WAVE_OFFSETS = [0, 5, 10, 15, 20, 25];

export default function CtaDecorativeWaves({ className }) {
  const gradientId = `zaylope-cta-waves-${useId().replace(/:/g, '')}`;
  const stroke = `url(#${gradientId})`;

  return (
    <svg
      className={className}
      viewBox="0 0 1000 330"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="600" y1="0" x2="950" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c8e676" stopOpacity="0" />
          <stop offset="0.18" stopColor="#c8e676" stopOpacity="0.32" />
          <stop offset="0.82" stopColor="#c8e676" stopOpacity="0.32" />
          <stop offset="1" stopColor="#c8e676" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="cta-decorative-waves-top" stroke={stroke} strokeWidth="1.6" strokeLinecap="round">
        {WAVE_OFFSETS.map(offset => (
          <path
            key={`top-${offset}`}
            d={`M600 ${4 + offset} C680 ${8 + offset} 740 ${18 + offset} 800 ${17 + offset} S900 ${2 + offset} 950 ${8 + offset}`}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
      <g className="cta-decorative-waves-bottom" stroke={stroke} strokeWidth="1.6" strokeLinecap="round">
        {WAVE_OFFSETS.map(offset => (
          <path
            key={`bottom-${offset}`}
            d={`M600 ${326 - offset} C680 ${322 - offset} 740 ${312 - offset} 800 ${313 - offset} S900 ${328 - offset} 950 ${322 - offset}`}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  );
}
