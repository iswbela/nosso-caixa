// Ilustrações em SVG (estilo "3D" leve) usadas nos cards do painel.

export function WalletArt({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="wa-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a3d44" />
          <stop offset="1" stopColor="#0e0f12" />
        </linearGradient>
        <linearGradient id="wa-flap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4b4f57" />
          <stop offset="1" stopColor="#1b1d21" />
        </linearGradient>
        <linearGradient id="wa-bill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2fbf71" />
          <stop offset="1" stopColor="#15904d" />
        </linearGradient>
        <filter id="wa-sh" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodOpacity=".28" />
        </filter>
      </defs>
      <g filter="url(#wa-sh)">
        <g transform="rotate(-14 70 40)">
          <rect x="40" y="18" width="62" height="30" rx="3" fill="url(#wa-bill)" />
          <rect x="44" y="22" width="54" height="22" rx="2" fill="none" stroke="#9ff0c3" strokeOpacity=".5" />
          <text x="86" y="38" fontSize="10" fontWeight="800" fill="#d8ffe9" fontFamily="sans-serif">100</text>
        </g>
        <g transform="rotate(-6 70 40)">
          <rect x="36" y="26" width="62" height="30" rx="3" fill="url(#wa-bill)" />
          <circle cx="56" cy="41" r="7" fill="none" stroke="#b8f5d2" strokeOpacity=".6" />
        </g>
        <path d="M18 44 Q16 40 21 38 L96 30 Q103 30 104 37 L106 92 Q106 99 99 100 L28 104 Q20 104 19 97 Z" fill="url(#wa-body)" />
        <path d="M19 52 L104 46 L105 62 L20 70 Z" fill="#000" opacity=".18" />
        <path d="M58 48 L106 44 Q110 44 110 49 L110 66 Q110 71 105 71 L60 74 Q55 74 55 69 L55 53 Q55 48 58 48 Z" fill="url(#wa-flap)" />
        <circle cx="97" cy="58" r="5" fill="#8a8f99" />
        <circle cx="97" cy="58" r="2.6" fill="#c7cbd3" />
        <path d="M22 40 L96 32" stroke="#ffffff" strokeOpacity=".18" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function CalendarArt({ size = 84 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 90 90" aria-hidden="true">
      <defs>
        <linearGradient id="ca-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f8bff" />
          <stop offset="1" stopColor="#1f5be0" />
        </linearGradient>
        <linearGradient id="ca-coin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd45c" />
          <stop offset="1" stopColor="#e09a12" />
        </linearGradient>
        <filter id="ca-sh">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodOpacity=".25" />
        </filter>
      </defs>
      <g filter="url(#ca-sh)" transform="rotate(-8 45 45)">
        <rect x="18" y="16" width="62" height="56" rx="7" fill="#f4f6fb" />
        <path d="M18 23a7 7 0 0 1 7-7h48a7 7 0 0 1 7 7v9H18z" fill="url(#ca-top)" />
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect
              key={`${r}${c}`}
              x={23 + c * 11}
              y={37 + r * 8.5}
              width="8"
              height="6"
              rx="1.5"
              fill={r === 1 && c === 2 ? "#2f6df0" : "#c9d3e6"}
            />
          )),
        )}
        <rect x="30" y="10" width="5" height="12" rx="2.5" fill="#8ea0bf" />
        <rect x="62" y="10" width="5" height="12" rx="2.5" fill="#8ea0bf" />
      </g>
      <g filter="url(#ca-sh)">
        <circle cx="20" cy="66" r="13" fill="url(#ca-coin)" />
        <circle cx="20" cy="66" r="9.5" fill="none" stroke="#fff3c4" strokeOpacity=".7" />
        <text x="20" y="70" textAnchor="middle" fontSize="10" fontWeight="800" fill="#9a5b00" fontFamily="sans-serif">R$</text>
      </g>
    </svg>
  );
}

export function ScalesArt({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.85} viewBox="0 0 100 85" aria-hidden="true">
      <defs>
        <linearGradient id="sc-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5b5f66" />
          <stop offset=".5" stopColor="#c9ccd2" />
          <stop offset="1" stopColor="#4a4d53" />
        </linearGradient>
        <linearGradient id="sc-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b8cff" />
          <stop offset="1" stopColor="#1f4fd1" />
        </linearGradient>
        <linearGradient id="sc-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff6b81" />
          <stop offset="1" stopColor="#c81e45" />
        </linearGradient>
        <filter id="sc-sh">
          <feDropShadow dx="0" dy="4" stdDeviation="3" floodOpacity=".25" />
        </filter>
      </defs>
      <g filter="url(#sc-sh)">
        <rect x="47" y="12" width="6" height="58" rx="3" fill="url(#sc-metal)" />
        <ellipse cx="50" cy="74" rx="20" ry="6" fill="#2b2d31" />
        <ellipse cx="50" cy="71" rx="16" ry="4.5" fill="#55585e" />
        <path d="M14 24 L86 14" stroke="#3b3e44" strokeWidth="4" strokeLinecap="round" />
        <circle cx="50" cy="12" r="5" fill="#6b6f77" />
        <path d="M16 25 L6 50 M16 25 L28 50" stroke="#8a8e96" strokeWidth="1.2" />
        <path d="M84 15 L72 42 M84 15 L96 42" stroke="#8a8e96" strokeWidth="1.2" />
        <path d="M3 50 Q16 64 31 50 Z" fill="url(#sc-blue)" />
        <ellipse cx="17" cy="50" rx="14" ry="3" fill="#7ea6ff" />
        <path d="M69 42 Q83 56 99 42 Z" fill="url(#sc-red)" />
        <ellipse cx="84" cy="42" rx="15" ry="3" fill="#ff98a8" />
      </g>
    </svg>
  );
}

export function CardArt({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 100 70" aria-hidden="true">
      <defs>
        <linearGradient id="cd-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3f7bff" />
          <stop offset="1" stopColor="#1340c9" />
        </linearGradient>
        <linearGradient id="cd-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#d79a1c" />
        </linearGradient>
        <filter id="cd-sh">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodOpacity=".28" />
        </filter>
      </defs>
      <g filter="url(#cd-sh)" transform="rotate(-16 50 35) skewX(-6)">
        <rect x="14" y="14" width="74" height="44" rx="6" fill="#0f2f9a" transform="translate(2 4)" />
        <rect x="14" y="14" width="74" height="44" rx="6" fill="url(#cd-b)" />
        <rect x="24" y="27" width="13" height="10" rx="2" fill="url(#cd-g)" />
        <path d="M14 22 L88 22" stroke="#fff" strokeOpacity=".15" strokeWidth="3" />
      </g>
    </svg>
  );
}

export function HouseArt({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="ho-roof" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4d86ff" />
          <stop offset="1" stopColor="#1846c4" />
        </linearGradient>
        <linearGradient id="ho-wall" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfe5ef" />
        </linearGradient>
        <filter id="ho-sh">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodOpacity=".25" />
        </filter>
      </defs>
      <g filter="url(#ho-sh)">
        <ellipse cx="52" cy="86" rx="40" ry="7" fill="#7cc46a" />
        <circle cx="18" cy="76" r="9" fill="#4caf50" />
        <circle cx="86" cy="78" r="8" fill="#43a047" />
        <path d="M22 50 L52 30 L82 50 L82 82 L22 82 Z" fill="url(#ho-wall)" />
        <path d="M52 30 L82 50 L82 82 L60 82 L60 46 Z" fill="#cfd7e4" opacity=".6" />
        <path d="M14 54 L52 22 L90 54 L84 58 L52 32 L20 58 Z" fill="url(#ho-roof)" />
        <rect x="66" y="26" width="8" height="16" fill="#9aa8c0" />
        <rect x="45" y="60" width="13" height="22" rx="2" fill="#2a5be0" />
        <rect x="28" y="58" width="11" height="10" rx="1.5" fill="#9cc3ff" stroke="#fff" strokeWidth="1.5" />
        <rect x="65" y="58" width="11" height="10" rx="1.5" fill="#9cc3ff" stroke="#fff" strokeWidth="1.5" />
        <circle cx="52" cy="44" r="4" fill="#9cc3ff" stroke="#fff" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function HelmetArt({ size = 90 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="he-y" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#e9a800" />
        </linearGradient>
        <linearGradient id="he-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c3c7cd" />
          <stop offset="1" stopColor="#7d838c" />
        </linearGradient>
        <filter id="he-sh">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodOpacity=".25" />
        </filter>
      </defs>
      <g filter="url(#he-sh)">
        {[
          [18, 62], [46, 62], [32, 76], [60, 76], [4, 76],
        ].map(([x, y], i) => (
          <g key={i}>
            <rect x={x} y={y} width="30" height="14" rx="2" fill="url(#he-b)" />
            <rect x={x + 5} y={y + 4} width="7" height="6" rx="1" fill="#5d636c" />
            <rect x={x + 17} y={y + 4} width="7" height="6" rx="1" fill="#5d636c" />
          </g>
        ))}
        <path d="M22 52 Q22 18 52 16 Q80 18 80 52 Z" fill="url(#he-y)" />
        <path d="M46 16 Q52 13 58 16 L58 52 L46 52 Z" fill="#ffe680" opacity=".8" />
        <path d="M14 52 Q52 46 90 52 L90 58 Q52 53 14 58 Z" fill="#e3a100" />
      </g>
    </svg>
  );
}

/** Carteira de couro preto com notas de 100 aparecendo (card de saldo no celular). */
export function LeatherWalletArt({ size = 104 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="lw-body" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#34363b" />
          <stop offset=".55" stopColor="#1a1b1e" />
          <stop offset="1" stopColor="#0a0a0b" />
        </linearGradient>
        <linearGradient id="lw-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f2023" />
          <stop offset="1" stopColor="#0c0c0d" />
        </linearGradient>
        <linearGradient id="lw-strap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3a3c41" />
          <stop offset="1" stopColor="#121315" />
        </linearGradient>
        <linearGradient id="lw-bill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fe08f" />
          <stop offset=".5" stopColor="#2fbf6c" />
          <stop offset="1" stopColor="#178a49" />
        </linearGradient>
        <radialGradient id="lw-snap" cx=".35" cy=".35" r=".8">
          <stop offset="0" stopColor="#f2f3f5" />
          <stop offset=".5" stopColor="#a9adb5" />
          <stop offset="1" stopColor="#5d6168" />
        </radialGradient>
        <pattern id="lw-grain" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".55" fill="#fff" opacity=".07" />
          <circle cx="3" cy="3" r=".45" fill="#000" opacity=".25" />
        </pattern>
        <filter id="lw-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="7" stdDeviation="5" floodColor="#0b1220" floodOpacity=".3" />
        </filter>
      </defs>
      <g filter="url(#lw-shadow)">
        {/* parte de trás da carteira */}
        <rect x="16" y="34" width="86" height="66" rx="11" fill="url(#lw-back)" />
        {/* notas */}
        <g transform="rotate(-9 60 36)">
          <rect x="26" y="16" width="70" height="34" rx="3" fill="url(#lw-bill)" />
          <rect x="30" y="20" width="62" height="26" rx="2" fill="none" stroke="#c9ffe0" strokeOpacity=".55" />
          <text x="78" y="31" fontSize="8.5" fontWeight="800" fill="#eafff2" fontFamily="sans-serif">100</text>
        </g>
        <g transform="rotate(-3 60 36)">
          <rect x="22" y="22" width="72" height="34" rx="3" fill="url(#lw-bill)" />
          <rect x="26" y="26" width="64" height="26" rx="2" fill="none" stroke="#c9ffe0" strokeOpacity=".5" />
          <circle cx="44" cy="39" r="7" fill="none" stroke="#d6ffe6" strokeOpacity=".6" />
          <text x="74" y="36" fontSize="8.5" fontWeight="800" fill="#eafff2" fontFamily="sans-serif">100</text>
        </g>
        {/* frente */}
        <path d="M14 46 Q14 40 20 40 L100 40 Q106 40 106 46 L106 96 Q106 104 98 104 L22 104 Q14 104 14 96 Z" fill="url(#lw-body)" />
        <path d="M14 46 Q14 40 20 40 L100 40 Q106 40 106 46 L106 96 Q106 104 98 104 L22 104 Q14 104 14 96 Z" fill="url(#lw-grain)" />
        <path d="M19 47 Q19 45 21 45 L99 45 Q101 45 101 47 L101 95 Q101 99 97 99 L23 99 Q19 99 19 95 Z" fill="none" stroke="#6b6f77" strokeOpacity=".55" strokeWidth=".9" strokeDasharray="2.2 1.8" />
        <path d="M20 41 L100 41" stroke="#fff" strokeOpacity=".2" strokeWidth="1.2" strokeLinecap="round" />
        {/* alça com botão de pressão */}
        <path d="M78 58 L110 58 Q116 58 116 64 L116 76 Q116 82 110 82 L78 82 Z" fill="url(#lw-strap)" />
        <path d="M78 58 L110 58 Q116 58 116 64 L116 76 Q116 82 110 82 L78 82 Z" fill="url(#lw-grain)" />
        <path d="M80 61.5 L109 61.5 Q112.5 61.5 112.5 65 L112.5 75 Q112.5 78.5 109 78.5 L80 78.5" fill="none" stroke="#7a7e86" strokeOpacity=".55" strokeWidth=".8" strokeDasharray="2 1.6" />
        <circle cx="103" cy="70" r="5.2" fill="url(#lw-snap)" />
        <circle cx="103" cy="70" r="2.2" fill="none" stroke="#5d6168" strokeWidth=".8" />
      </g>
    </svg>
  );
}
