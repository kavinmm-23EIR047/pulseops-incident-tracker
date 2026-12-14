import { useEffect, useState } from 'react';
import { Check, Copy, GitBranch, Wrench, X } from 'lucide-react';
import { api } from '../api/client.js';
import { StatusBadge } from './StatusBadge.jsx';
import { formatApiError, formatRelativeTime } from '../utils/formatters.js';

/**
 * Slide-over diagnostics drawer fetching live incident details, Max-Heap urgency
 * breakdown, BFS blast radius, related incidents, and a generated postmortem draft.
 */
export function IncidentDetailDrawer({ incidentId, onClose, onEditIncident }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getIncidentById(incidentId)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(formatApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [incidentId]);

  const handleCopyPostmortem = async () => {
    if (!detail?.postmortemMarkdown) return;
    await navigator.clipboard.writeText(detail.postmortemMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true">
      <div className="drawer-panel">
        <div className="modal-header">
          <div>
            <span className="frigga-tag">Live Incident Diagnostics</span>
            <h2>{detail?.title || 'Incident Inspection'}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close diagnostics"
          >
            <X size={18} />
          </button>
        </div>

        {loading && <div className="empty-state">Loading incident diagnostics...</div>}
        {error && <div className="alert alert--error">{error}</div>}

        {!loading && detail && (
          <div className="stack-md">
            <div className="badge-row">
              <StatusBadge value={detail.severity} />
              <StatusBadge value={detail.status} />
              <span className="pill-tag">
                {detail.service?.name} ({detail.service?.environment})
              </span>
              <span className="muted-text small-text">
                Opened {formatRelativeTime(detail.createdAt)} by {detail.reportedBy}
              </span>
            </div>

            <p>{detail.description}</p>

            <section className="diag-box">
              <div className="diag-head">
                <strong>Max-Heap Urgency Score Breakdown</strong>
                <span className="score-chip">Total {detail.urgencyScore}</span>
              </div>
              <div className="diag-grid">
                <div>
                  <span className="muted-text small-text">Severity</span>
                  <strong className="mono-text">+{detail.urgencyBreakdown?.severity ?? 0}</strong>
                </div>
                <div>
                  <span className="muted-text small-text">Environment</span>
                  <strong className="mono-text">+{detail.urgencyBreakdown?.environment ?? 0}</strong>
                </div>
                <div>
                  <span className="muted-text small-text">Stage</span>
                  <strong className="mono-text">+{detail.urgencyBreakdown?.stage ?? 0}</strong>
                </div>
                <div>
                  <span className="muted-text small-text">Age Escalation</span>
                  <strong className="mono-text">+{detail.urgencyBreakdown?.ageEscalation ?? 0}</strong>
                </div>
              </div>
            </section>

            <section className="diag-box">
              <div className="diag-head">
                <strong className="title-with-icon">
                  <GitBranch size={15} /> BFS Downstream Blast Radius
                </strong>
                <span className="mono-text small-text">
                  {detail.blastRadiusServices?.length || 0} impacted
                </span>
              </div>
              {detail.blastRadiusServices?.length ? (
                <div className="badge-row">
                  {detail.blastRadiusServices.map((svc) => (
                    <span key={svc._id} className="pill-tag">
                      {svc.name} ({svc.environment} · hop {svc.depth})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted-text small-text">
                  No downstream services depend on {detail.service?.name}.
                </p>
              )}
            </section>

            <section className="diag-box">
              <div className="diag-head">
                <strong>Past Incidents on {detail.service?.name}</strong>
                <span className="mono-text small-text">
                  {detail.relatedIncidents?.length || 0} found
                </span>
              </div>
              {detail.relatedIncidents?.length ? (
                <div className="stack-sm">
                  {detail.relatedIncidents.map((rel) => (
                    <div key={rel._id} className="related-row">
                      <div className="badge-row">
                        <StatusBadge value={rel.severity} />
                        <StatusBadge value={rel.status} />
                        <span className="small-text">{rel.title}</span>
                      </div>
                      {rel.rootCause && (
                        <div className="muted-text small-text">
                          Root cause: {rel.rootCause}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted-text small-text">No previous incidents on this service.</p>
              )}
            </section>

            <section className="diag-box">
              <div className="diag-head">
                <strong>Auto-Generated Postmortem (Markdown)</strong>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleCopyPostmortem}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy Markdown'}
                </button>
              </div>
              <pre className="code-block">{detail.postmortemMarkdown}</pre>
            </section>

            <div className="modal-actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  onClose();
                  onEditIncident(detail);
                }}
              >
                <Wrench size={15} /> Triage / Edit Incident
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
