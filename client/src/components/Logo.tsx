export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {/* Felah Market mark: a market stall with a striped awning on a navy tile */}
      <rect width="64" height="64" rx="14" fill="#19376d" />
      <circle cx="48" cy="15" r="5" fill="#d9961a" />
      {/* awning stripes */}
      <path d="M12 21h8v12h-8z" fill="#d9961a" />
      <path d="M20 21h8v12h-8z" fill="#f7f9fc" />
      <path d="M28 21h8v12h-8z" fill="#d9961a" />
      <path d="M36 21h8v12h-8z" fill="#f7f9fc" />
      <path d="M44 21h8v12h-8z" fill="#d9961a" />
      {/* awning scallops */}
      <circle cx="16" cy="33" r="4" fill="#d9961a" />
      <circle cx="24" cy="33" r="4" fill="#f7f9fc" />
      <circle cx="32" cy="33" r="4" fill="#d9961a" />
      <circle cx="40" cy="33" r="4" fill="#f7f9fc" />
      <circle cx="48" cy="33" r="4" fill="#d9961a" />
      {/* stall body */}
      <rect x="17" y="39" width="30" height="15" rx="2" fill="#f7f9fc" />
      <rect x="28" y="44" width="8" height="10" rx="1.5" fill="#0B2447" />
      <circle cx="23.5" cy="43.5" r="2" fill="#d9961a" />
      <circle cx="40.5" cy="43.5" r="2" fill="#d9961a" />
    </svg>
  );
}
