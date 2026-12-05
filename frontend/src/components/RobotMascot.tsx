/**
 * DRS robot mascot - original inline SVG (no external art), violet/cyan neon
 * on dark. Subtly floats; the chest core and antenna light pulse. Pure CSS
 * animation so it stays cheap on mobile.
 */
export function RobotMascot({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 200" className={className} role="img" aria-label="DRS AI robot mascot">
      <defs>
        <linearGradient id="drs-bot-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="55%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id="drs-bot-visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#0e7490" />
        </linearGradient>
        <radialGradient id="drs-bot-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="drs-bot-ring" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
      </defs>

      {/* ambient glow + hover ring */}
      <ellipse cx="110" cy="150" rx="85" ry="42" fill="url(#drs-bot-glow)" />
      <ellipse cx="110" cy="160" rx="78" ry="20" fill="none" stroke="url(#drs-bot-ring)" strokeWidth="2.5" opacity="0.7" style={{ transformOrigin: '110px 160px', animation: 'drs-spin-slow 18s linear infinite' }} strokeDasharray="60 30" />

      <g style={{ animation: 'drs-float 5s ease-in-out infinite' }}>
        {/* antenna */}
        <line x1="110" y1="34" x2="110" y2="18" stroke="#67e8f9" strokeWidth="3" strokeLinecap="round" />
        <circle cx="110" cy="14" r="5" fill="#22d3ee">
          <animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite" />
        </circle>

        {/* head */}
        <rect x="66" y="34" width="88" height="66" rx="26" fill="url(#drs-bot-body)" />
        <rect x="74" y="44" width="72" height="44" rx="18" fill="url(#drs-bot-visor)" />
        {/* eyes */}
        <path d="M 90 66 q 7 -9 14 0" stroke="#67e8f9" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M 116 66 q 7 -9 14 0" stroke="#67e8f9" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* smile */}
        <path d="M 100 79 q 10 7 20 0" stroke="#a5f3fc" strokeWidth="3" fill="none" strokeLinecap="round" />
        {/* ear pods */}
        <rect x="56" y="52" width="12" height="30" rx="6" fill="#7c3aed" />
        <rect x="152" y="52" width="12" height="30" rx="6" fill="#7c3aed" />

        {/* body */}
        <path d="M 82 104 h 56 q 10 0 10 10 v 26 q 0 12 -12 12 h -52 q -12 0 -12 -12 v -26 q 0 -10 10 -10 z" fill="url(#drs-bot-body)" opacity="0.95" />
        {/* chest core */}
        <circle cx="110" cy="126" r="12" fill="#0e7490" />
        <circle cx="110" cy="126" r="7" fill="#22d3ee">
          <animate attributeName="r" values="7;8.5;7" dur="2.4s" repeatCount="indefinite" />
        </circle>

        {/* arms - right one raised in a wave */}
        <rect x="60" y="106" width="12" height="30" rx="6" fill="#8b5cf6" transform="rotate(14 66 121)" />
        <rect x="148" y="96" width="12" height="30" rx="6" fill="#8b5cf6" transform="rotate(-38 154 111)" />
      </g>
    </svg>
  );
}
