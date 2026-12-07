import React, { useId } from 'react';

interface AuraLogoProps {
  size?: number;
  className?: string;
  animated?: boolean;
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

/**
 * Orbital constellation brand emblem for AuraAI (Cobalt & Coral theme).
 * Uses instance-scoped SVG defs IDs to prevent collisions when rendered multiple times.
 */
export const AuraLogo: React.FC<AuraLogoProps> = ({
  size = 36,
  className = '',
  animated = false,
  showWordmark = false,
  wordmarkClassName = '',
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const emblem = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      fill="none"
      aria-label="AuraAI Logo"
      className={showWordmark ? 'shrink-0' : `shrink-0 ${className}`}
    >
      <defs>
        <radialGradient id={`${uid}-coreAura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="24%" stopColor="#FFE4E6" stopOpacity="0.92" />
          <stop offset="48%" stopColor="#FB7185" stopOpacity="0.52" />
          <stop offset="74%" stopColor="#3B82F6" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-burstFill`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="30%" stopColor="#FFF1F2" />
          <stop offset="68%" stopColor="#F43F5E" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FB7185" stopOpacity="0.18" />
        </radialGradient>
        <filter id={`${uid}-burstGlow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <linearGradient id={`${uid}-orbitA`} x1="18" y1="90" x2="112" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="50%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
        <linearGradient id={`${uid}-orbitB`} x1="20" y1="36" x2="104" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="50%" stopColor="#BFDBFE" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={`${uid}-orbitC`} x1="64" y1="12" x2="72" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="50%" stopColor="#FECDD3" />
          <stop offset="100%" stopColor="#FB7185" />
        </linearGradient>
        <linearGradient id={`${uid}-beamTop`} x1="64" y1="64" x2="67" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FECDD3" stopOpacity="0.96" />
          <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.48" />
        </linearGradient>
        <linearGradient id={`${uid}-beamLeft`} x1="64" y1="64" x2="25" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FECDD3" stopOpacity="0.96" />
          <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.48" />
        </linearGradient>
        <linearGradient id={`${uid}-beamRight`} x1="64" y1="64" x2="102" y2="51" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FECDD3" stopOpacity="0.96" />
          <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.48" />
        </linearGradient>
        <linearGradient id={`${uid}-beamBottom`} x1="64" y1="64" x2="88" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FECDD3" stopOpacity="0.96" />
          <stop offset="55%" stopColor="#60A5FA" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0.48" />
        </linearGradient>
        <radialGradient id={`${uid}-nodeSphere`} cx="38%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="28%" stopColor="#60A5FA" />
          <stop offset="68%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </radialGradient>
      </defs>

      {/* Central soft energy aura */}
      <circle
        cx="64"
        cy="64"
        r="46"
        fill={`url(#${uid}-coreAura)`}
        className={animated ? 'animate-pulse motion-reduce:animate-none' : undefined}
      />

      {/* Intersecting Orbital Ellipses */}
      <g transform="rotate(-24 64 64)">
        <ellipse cx="64" cy="64" rx="49" ry="22" stroke={`url(#${uid}-orbitA)`} strokeWidth="2.4" strokeOpacity="0.9" />
        <ellipse cx="64" cy="64" rx="49" ry="22" stroke="#EFF6FF" strokeWidth="0.85" strokeOpacity="0.75" />
      </g>
      <g transform="rotate(36 64 64)">
        <ellipse cx="64" cy="64" rx="50" ry="21" stroke={`url(#${uid}-orbitB)`} strokeWidth="2.4" strokeOpacity="0.9" />
        <ellipse cx="64" cy="64" rx="50" ry="21" stroke="#DBEAFE" strokeWidth="0.85" strokeOpacity="0.7" />
      </g>
      <g transform="rotate(-82 64 64)">
        <ellipse cx="64" cy="64" rx="48" ry="19" stroke={`url(#${uid}-orbitC)`} strokeWidth="2.0" strokeOpacity="0.84" />
        <ellipse cx="64" cy="64" rx="48" ry="19" stroke="#FFF1F2" strokeWidth="0.8" strokeOpacity="0.65" />
      </g>

      {/* Connecting Energy Filaments */}
      <path d="M 64 64 L 67 19" stroke={`url(#${uid}-beamTop)`} strokeWidth="2.0" strokeLinecap="round" />
      <path d="M 64 64 L 25 45" stroke={`url(#${uid}-beamLeft)`} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M 64 64 L 102 51" stroke={`url(#${uid}-beamRight)`} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M 64 64 L 88 98" stroke={`url(#${uid}-beamBottom)`} strokeWidth="2.0" strokeLinecap="round" />

      {/* Radiant Coral-White Starburst Core */}
      <g>
        <g filter={`url(#${uid}-burstGlow)`}>
          <path
            d="M 64 25 Q 65.5 60 100 64 Q 65.5 68 64 103 Q 62.5 68 28 64 Q 62.5 60 64 25 Z"
            fill={`url(#${uid}-burstFill)`}
          />
          <path
            d="M 38 38 Q 62.5 60 90 38 Q 68 62.5 90 90 Q 65.5 68 38 90 Q 60 65.5 38 38 Z"
            fill={`url(#${uid}-burstFill)`}
            fillOpacity="0.9"
          />
        </g>
        <path
          d="M 64 31 Q 65.1 61.8 96 64 Q 65.1 66.2 64 97 Q 62.9 66.2 32 64 Q 62.9 61.8 64 31 Z"
          fill="#FFFFFF"
          fillOpacity="0.94"
        />
        <g transform="rotate(35 64 64)">
          <path
            d="M 64 41 Q 64.9 62.5 87 64 Q 64.9 65.5 64 87 Q 63.1 65.5 41 64 Q 63.1 62.5 64 41 Z"
            fill="#FFF1F2"
            fillOpacity="0.9"
          />
        </g>
        <g transform="rotate(-35 64 64)">
          <path
            d="M 64 43 Q 64.8 62.6 85 64 Q 64.8 65.4 64 85 Q 63.2 65.4 43 64 Q 63.2 62.6 64 43 Z"
            fill="#FFFFFF"
            fillOpacity="0.85"
          />
        </g>
        <circle cx="64" cy="64" r="6.8" fill="#FFFFFF" />
      </g>

      {/* Four Glossy 3D Cobalt Orbital Nodes */}
      <g>
        <circle
          cx="67"
          cy="19"
          r="8.2"
          fill={`url(#${uid}-nodeSphere)`}
          strokeWidth="1.4"
          className="stroke-[#1E3A8A] dark:stroke-[#60A5FA]"
        />
        <ellipse cx="64.5" cy="15.8" rx="3.4" ry="2.0" transform="rotate(-24 64.5 15.8)" fill="#FFFFFF" fillOpacity="0.86" />
      </g>
      <g>
        <circle
          cx="25"
          cy="45"
          r="8.8"
          fill={`url(#${uid}-nodeSphere)`}
          strokeWidth="1.4"
          className="stroke-[#1E3A8A] dark:stroke-[#60A5FA]"
        />
        <ellipse cx="22.3" cy="41.5" rx="3.7" ry="2.2" transform="rotate(-24 22.3 41.5)" fill="#FFFFFF" fillOpacity="0.86" />
      </g>
      <g>
        <circle
          cx="102"
          cy="51"
          r="8.2"
          fill={`url(#${uid}-nodeSphere)`}
          strokeWidth="1.4"
          className="stroke-[#1E3A8A] dark:stroke-[#60A5FA]"
        />
        <ellipse cx="99.5" cy="47.8" rx="3.4" ry="2.0" transform="rotate(-24 99.5 47.8)" fill="#FFFFFF" fillOpacity="0.86" />
      </g>
      <g>
        <circle
          cx="88"
          cy="98"
          r="8.6"
          fill={`url(#${uid}-nodeSphere)`}
          strokeWidth="1.4"
          className="stroke-[#1E3A8A] dark:stroke-[#60A5FA]"
        />
        <ellipse cx="85.4" cy="94.6" rx="3.5" ry="2.1" transform="rotate(-24 85.4 94.6)" fill="#FFFFFF" fillOpacity="0.86" />
      </g>

      {/* Ambient Floating Micro-Sparkles */}
      <path d="M 38 19 Q 38 23.5 42.5 23.5 Q 38 23.5 38 28 Q 38 23.5 33.5 23.5 Q 38 23.5 38 19 Z" fill="#FDA4AF" />
      <path d="M 108 77 Q 108 80.5 111.5 80.5 Q 108 80.5 108 84 Q 108 80.5 104.5 80.5 Q 108 80.5 108 77 Z" fill="#93C5FD" />
      <circle cx="28" cy="94" r="1.5" fill="#60A5FA" fillOpacity="0.85" />
      <circle cx="98" cy="24" r="1.4" fill="#FECDD3" fillOpacity="0.9" />
    </svg>
  );

  if (!showWordmark) {
    return emblem;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {emblem}
      <span
        className={`font-bold tracking-tight bg-gradient-to-r from-blue-700 via-blue-600 to-rose-500 bg-clip-text text-transparent dark:from-white dark:via-blue-300 dark:to-rose-400 ${wordmarkClassName}`}
      >
        AuraAI
      </span>
    </span>
  );
};
