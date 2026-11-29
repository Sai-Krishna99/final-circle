/** The game's own marks, drawn here so nothing is fetched and nothing comes from a stock set. */

export const Heart = ({ lost = false }: { lost?: boolean }) => (
  <svg width="15" height="14" viewBox="0 0 15 14" aria-hidden="true" className={lost ? 'fc-heart lost' : 'fc-heart'}>
    <path d="M7.5 13 1.7 7.4A3.6 3.6 0 0 1 7.5 3a3.6 3.6 0 0 1 5.8 4.4z" />
  </svg>
);

export const Parachute = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d="M1.5 5a4.5 4.5 0 0 1 9 0z" />
    <path d="M1.5 5 5 9M10.5 5 7 9M6 5v4" />
    <rect x="4.6" y="9" width="2.8" height="2.4" />
  </svg>
);

/** A survey triangulation point inside a dashed circle: the last square. */
export const TrigPoint = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
    <circle cx="16" cy="16" r="14" strokeDasharray="3 3" />
    <path d="M16 8 23.5 21h-15z" />
    <circle cx="16" cy="17" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);
