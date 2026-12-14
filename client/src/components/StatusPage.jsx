import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

/**
 * Public-style SaaS System Status Page driven live by MongoDB services and incidents.
 */
export function StatusPage({ summary, services = [], recentIncidents = [], onInspectIncident }) {
  if (!summary) {
    return <div className="panel empty-state">Loading live system status...</div>;
  }

  const { outage = 0, degraded = 0, operational = 0, total = 0 } = summary.services || {};
  const bannerState =
    outage > 0
      ? {
          tone: 'danger',
          title: 'Partial System Outage Detected',
          sub: `${outage} service experiencing outage and ${degraded} degraded across monitored environments.`,
          Icon: AlertTriangle,
        }
      : degraded > 0
        ? {
            tone: 'warning',
            title: 'Degraded Performance on Some Services',
            sub: `${degraded} of ${total} services currently operating in a degraded state.`,
            Icon: ShieldAlert,
          }
        : {
            tone: 'success',
            title: 'All Systems Operational',
            sub: `All ${operational} monitored services are running normally.`,
            Icon: CheckCircle2,
          };

  // Group services dynamically by their environment values from MongoDB
  const grouped = new Map();
  for (const svc of services) {
    const key = svc.environment || 'other';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(svc);
  }

  const BannerIcon = bannerState.Icon;

  return (
    <div className="stack-lg">
      <section className={`status-banner status-banner--${bannerState.tone}`}>
        <div className="status-banner-left">
          <BannerIcon size={24} />
          <div>
            <h2 className="hl">{bannerState.title}</h2>
            <p className="muted-text small-text">{bannerState.sub}</p>
          </div>
        </div>
        <span className="mono-text small-text">
          Live · {total} services monitored
        </span>
      </section>

      <section className="stack-md">
        {[...grouped.entries()].map(([envName, envServices]) => (
          <article key={envName} className="panel stack-md">
            <div className="panel-header">
              <div className="badge-row">
                <h2 style={{ textTransform: 'capitalize' }}>{envName} Environment</h2>
                <span className="pill-tag">{envServices.length} services</span>
              </div>
            </div>

            <div className="status-rows">
              {envServices.map((svc) => (
                <div key={svc._id} className="status-service-row">
                  <div>
                    <div className="service-title-row">
                      <span className={`pulse-dot pulse-dot--${svc.status}`} />
                      <strong>{svc.name}</strong>
                    </div>
                    <span className="muted-text small-text">
                      Owner: {svc.ownerTeam}
                      {svc.lastProbe?.checkedAt
                        ? ` · Last probe ${svc.lastProbe.ok ? `${svc.lastProbe.latencyMs}ms` : 'failed'} (${formatRelativeTime(svc.lastProbe.checkedAt)})`
                        : ''}
                    </span>
                  </div>

                  <div className="badge-row">
                    <span className="mono-text small-text">
                      {svc.uptimePercent?.toFixed(2)}%
                    </span>
                    <StatusBadge value={svc.status} />
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="panel stack-md">
        <div className="panel-header">
          <div>
            <h2>Incident Timeline &amp; Postmortems</h2>
            <p className="muted-text small-text">
              Click any incident to inspect urgency scoring, blast radius, and postmortem notes.
            </p>
          </div>
        </div>

        {recentIncidents.length === 0 ? (
          <div className="empty-state">No incidents recorded yet.</div>
        ) : (
          <div className="timeline-list">
            {recentIncidents.map((inc) => (
              <div
                key={inc._id}
                className="timeline-item"
                role="button"
                tabIndex={0}
                onClick={() => onInspectIncident(inc._id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onInspectIncident(inc._id);
                }}
              >
                <div className="timeline-main">
                  <div className="badge-row">
                    <StatusBadge value={inc.severity} />
                    <StatusBadge value={inc.status} />
                    <span className="pill-tag">
                      {inc.service?.name} ({inc.service?.environment})
                    </span>
                  </div>
                  <strong>{inc.title}</strong>
                  <p className="muted-text small-text">{inc.description}</p>
                </div>
                <div className="timeline-side">
                  <span className="muted-text small-text">
                    {formatRelativeTime(inc.createdAt)}
                  </span>
                  <span className="link-hint small-text">Inspect →</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
