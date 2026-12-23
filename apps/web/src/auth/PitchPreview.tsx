/**
 * The left side of the auth screen: a static, non-interactive picture of the board
 * (hidden from assistive tech) and what JobTrack does. It comes after the form in the
 * DOM, so reading and keyboard order start at the form; CSS only moves it visually.
 */

const PREVIEW = [
  {
    label: 'Applied',
    tone: 'applied',
    cards: [
      { company: 'Mercado Libre', position: 'Backend Developer (Node.js)', when: 'Applied 12 May' },
      { company: 'Globant', position: 'React Developer', when: 'Applied 9 May' },
    ],
  },
  {
    label: 'Technical interview',
    tone: 'technical',
    cards: [{ company: 'Rappi', position: 'Full Stack Engineer', when: 'Interview 20 May' }],
  },
  {
    label: 'Offer',
    tone: 'offer',
    cards: [{ company: 'Ualá', position: 'Software Engineer II', when: 'Offer 27 May' }],
  },
] as const;

const VALUES = [
  'See every application in one place, from wishlist to offer.',
  'Move a card and JobTrack keeps the date of every step.',
  'Your applications are private to your account.',
];

export function PitchPreview() {
  return (
    <aside className="auth-pitch" aria-labelledby="pitch-title">
      <div className="auth-pitch-full">
        <h2 id="pitch-title">Your whole job search on one board</h2>
        <p className="auth-pitch-lead">A preview of what you see after logging in.</p>
      </div>

      <div className="auth-mini-board auth-pitch-full" aria-hidden="true">
        {PREVIEW.map((column) => (
          <div key={column.tone} className={`auth-mini-col tone-${column.tone}`}>
            <div className="auth-mini-col-h">
              {column.label} <span className="auth-mini-count">{column.cards.length}</span>
            </div>
            {column.cards.map((card) => (
              <div key={card.company} className="auth-mini-card">
                <b>{card.company}</b>
                <span>{card.position}</span>
                <span className="auth-mini-date">{card.when}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <ul className="auth-values auth-pitch-full">
        {VALUES.map((value) => (
          <li key={value}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 8.5l3 3 7-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {value}
          </li>
        ))}
      </ul>

      {/* Compact strip, shown only below 900px. */}
      <div className="auth-strip">
        <p>Your whole job search on one board, from wishlist to offer.</p>
        {PREVIEW.map((column) => (
          <span
            key={column.tone}
            className={`auth-mini-count tone-${column.tone}`}
            aria-hidden="true"
          >
            {`${column.label} ${column.cards.length}`}
          </span>
        ))}
      </div>
    </aside>
  );
}
