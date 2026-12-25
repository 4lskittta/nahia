/** The sprout mark. Same drawing as the PWA icons (scripts/generate-icons.mjs). */
export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden className={`shrink-0 ${className}`}>
      <rect width="512" height="512" rx="96" fill="#f97316" />
      <g transform="translate(256 264)" fill="#ffffff">
        <path d="M -14 150 C -14 40 -14 -10 0 -70 C 14 -10 14 40 14 150 Z" />
        <path d="M -6 20 C -120 20 -150 -60 -140 -120 C -60 -120 0 -60 -6 20 Z" />
        <path d="M 6 -20 C 120 -20 150 -100 140 -160 C 60 -160 0 -100 6 -20 Z" />
      </g>
    </svg>
  );
}
