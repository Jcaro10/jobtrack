/** JobTrack mark: three columns shrinking like a pipeline (accent, Technical interview, Offer). */
export function Logo() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className="logo">
      <rect x="2" y="3" width="6" height="18" rx="2" fill="var(--accent)" />
      <rect x="9" y="3" width="6" height="12" rx="2" fill="var(--st-technical-fg)" />
      <rect x="16" y="3" width="6" height="7" rx="2" fill="var(--st-offer-fg)" />
    </svg>
  );
}
