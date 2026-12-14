import { Activity, AlertTriangle, CheckCircle2, Clock, Plus } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatMttr, formatRelativeTime } from '../utils/formatters.js';

/**
 * High-level operational dashboard showing KPIs, service health matrix, and latest incidents.
 */
export function OverviewTab({
  summary,
  onReportIncidentForService,
  onEditIncident,
  onNavigateIncidents,
}) {
  if (!summary) {
    return null;
  }

  const { services, incidents, avgResolutionMinutes, servicesOverview, recentIncidents } =
    summary;

  return (
    <div className="stack-lg">
      <section className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-top">
            <span className="muted-text">Operational Services</span>
            <CheckCircle2 size={18} className="tone-success" />
          </div>
          <div className="kpi-value">
            {services.operational} <span className="kpi-sub">/ {services.total}</span>
          </div>
          <p className="kpi-foot">
            {services.outage} outage, {services.degraded} degraded
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="muted-text">Active Incidents</span>
            <Activity size={18} className="tone-warning" />
          </div>
          <div className="kpi-value">{incidents.open}</div>
          <p className="kpi-foot">{incidents.resolved} resolved total</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="muted-text">P1 Critical Open</span>
            <AlertTriangle size={18} className="tone-danger" />
          </div>
          <div className="kpi-value">{incidents.bySeverity.P1}</div>
          <p className="kpi-foot">
            P2: {incidents.bySeverity.P2} | P3: {incidents.bySeverity.P3}
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="muted-text">Avg Resolution (MTTR)</span>
            <Clock size={18} className="tone-info" />
          </div>
          <div className="kpi-value">{formatMttr(avgResolutionMinutes)}</div>
          <p className="kpi-foot">Calculated from resolved incidents</p>
        </article>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Service Health Matrix</h2>
            <p className="muted-text">
              Service status updates automatically as P1–P3 incidents open or resolve.
            </p>
          </div>
        </div>

        {servicesOverview.length === 0 ? (
          <div className="empty-state">
            No services registered yet. Register your first service to start tracking.
          </div>
        ) : (
          <div className="service-grid">
            {servicesOverview.map((svc) => (
              <article key={svc._id} className="service-card">
                <div className="service-card-top">
                  <div>
                    <h3>{svc.name}</h3>
                    <span className="muted-text small-text">{svc.ownerTeam}</span>
                  </div>
                  <StatusBadge value={svc.status} />
                </div>

                <p className="service-desc">
                  {svc.description || 'No description provided.'}
                </p>

                <div className="service-meta">
                  <StatusBadge value={svc.environment} />
                  <span className="mono-text small-text">
                    {svc.uptimePercent?.toFixed(2)}% uptime
                  </span>
                </div>

                <div className="service-footer">
                  <span className="mono-text endpoint-text" title={svc.endpointUrl}>
                    {svc.endpointUrl}
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => onReportIncidentForService(svc._id)}
                  >
                    <Plus size={14} /> Incident
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Recent Incident Activity</h2>
            <p className="muted-text">Click any incident to triage or resolve it.</p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onNavigateIncidents}
          >
            View All Incidents
          </button>
        </div>

        {recentIncidents.length === 0 ? (
          <div className="empty-state">No incidents recorded yet.</div>
        ) : (
          <div className="timeline-list">
            {recentIncidents.map((inc) => (
              <div
                key={inc._id}
                className="timeline-item"
                onClick={() => onEditIncident(inc)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onEditIncident(inc);
                }}
              >
                <div className="timeline-main">
                  <div className="badge-row">
                    <StatusBadge value={inc.severity} />
                    <StatusBadge value={inc.status} />
                    <span className="muted-text small-text">
                      {inc.service?.name || 'Unknown Service'} ({inc.service?.environment || '-'})
                    </span>
                  </div>
                  <strong>{inc.title}</strong>
                </div>
                <div className="timeline-side">
                  <span className="muted-text small-text">
                    {formatRelativeTime(inc.createdAt)}
                  </span>
                  <span className="muted-text small-text">by {inc.reportedBy}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
