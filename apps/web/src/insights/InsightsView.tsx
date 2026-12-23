import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fetchInsights, type Insights } from '../api/insights';
import { errorText } from '../api/http';
import { insightsKey } from '../board/queries';
import { SOURCE_LABEL, STATUS_LABEL } from '../board/statuses';
import './insights.css';

const NO_DATA = 'Not enough data yet';

/** How the job search is going: how far applications get, how long it takes, what works. */
export function InsightsView() {
  const { data, error, refetch } = useQuery({ queryKey: insightsKey, queryFn: fetchInsights });

  return (
    <main className="insights" aria-label="Insights">
      {data ? (
        <Report insights={data} />
      ) : error ? (
        <div className="board-error" role="alert">
          <p className="t">Couldn't load insights</p>
          <p>{errorText(error)}</p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <p className="insights-note" role="status">
          Loading insights…
        </p>
      )}
    </main>
  );
}

function Report({ insights }: { insights: Insights }) {
  const { sent, replied, interviewed, offered, stages, sources } = insights;
  if (sent === 0) {
    return (
      <div className="insights-empty">
        <h2>{NO_DATA}</h2>
        <p>Your numbers will show up here once you have sent an application.</p>
      </div>
    );
  }

  return (
    <>
      <h2 className="insights-total">{`${count(sent, 'application')} sent`}</h2>
      <Section id="reach" title="How far they got">
        <Share label="Got a reply" part={replied} total={sent} />
        <Share label="Reached an interview" part={interviewed} total={sent} />
        <Share label="Got an offer" part={offered} total={sent} />
      </Section>
      <Section
        id="stages"
        title="Typical time in each stage"
        note="Median, counted when you move the card on."
      >
        {stages.map(({ status, finished, medianDays }) => (
          <li key={status}>
            <span className="insight-label">{STATUS_LABEL[status]}</span>
            {medianDays === null ? (
              <span className="insight-detail">{NO_DATA}</span>
            ) : (
              <>
                <b>{medianDays === 0 ? 'Same day' : count(medianDays, 'day')}</b>
                <span className="insight-detail">{`from ${count(finished, 'application')}`}</span>
              </>
            )}
          </li>
        ))}
      </Section>
      <Section id="sources" title="Replies by source" note="A rejection counts as a reply too.">
        {sources.map(({ source, ...group }) => (
          <Share
            key={source ?? 'none'}
            label={source ? SOURCE_LABEL[source] : 'No source'}
            part={group.replied}
            total={group.sent}
          />
        ))}
      </Section>
    </>
  );
}

interface SectionProps {
  id: string;
  title: string;
  note?: string;
  /** List items. */
  children: ReactNode;
}

function Section({ id, title, note, children }: SectionProps) {
  return (
    <section className={`insight-card insight-${id}`} aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{title}</h3>
      <ul>{children}</ul>
      {note && <p className="insights-note">{note}</p>}
    </section>
  );
}

/** A row with a bar. The numbers are always written, so the bar itself is decorative. */
function Share({ label, part, total }: { label: string; part: number; total: number }) {
  const percent = Math.round((part / total) * 100);
  return (
    <li>
      <span className="insight-label">{label}</span>
      <span className="insight-bar" aria-hidden="true">
        <span style={{ width: `${(part / total) * 100}%` }} />
      </span>
      <b>{`${percent}%`}</b>
      <span className="insight-detail">{`${part} of ${total}`}</span>
    </li>
  );
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}
