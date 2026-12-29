/** Natnate Limited mark: a hen's head on yolk yellow. The same drawing is in public/favicon.svg. */
export default function FarmMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="64" height="64" rx="16" fill="#F5B82E" />
      <path d="M20 24c-3-7 3-11 7-7 0-7 9-8 11-1 5-4 11 1 7 8z" fill="#D2402B" />
      <path d="M12 64c2-12 4-18 4-26 0-11 7-19 17-19s16 8 16 18c0 11 3 17 5 27z" fill="#fff" />
      <path d="M46 31l12 6-12 5z" fill="#C8601A" />
      <path d="M45 43c5 0 6 11 1 11s-5-11-1-11z" fill="#D2402B" />
      <circle cx="37" cy="33" r="3.2" fill="#16281E" />
    </svg>
  );
}
