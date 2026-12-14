import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  Plus,
  Zap,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatMttr, formatRelativeTime } from '../utils/formatters.js';

/**
 * Operational dashboard displaying KPIs, Max-Heap priority triage queue,
 * BFS blast-radius topology tiers, and service health matrix.
 */
export function OverviewTab({
  summary,
  onReportIncidentForService,
  onEditIncident,
  onNavigateIncidents,
}) {
  const [selectedRootId, setSelectedRootId] = useState(null);

  if (!summary) {
    return null;
  }

  const {
    services,
    incidents,
    avgResolutionMinutes,
    triageQueue = [],
    topologyServices = [],
    blastRadiusSummary = { atRiskDownstreamCount: 0 },
    servicesOverview = [],
  } = summary;

  // Group topologically ordered services by dependency tier (Kahn's algorithm output)
  const tiers = [];
  for (const svc of topologyServices) {
    const tierIdx = svc.dependencyTier || 0;
    if (!tiers[tierIdx]) tiers[tierIdx] = [];
    tiers[tierIdx].push(svc);
  }

  const selectedService = topologyServices.find(
    (svc) => String(svc._id) === String(selectedRootId)
  );
  const highlightedIds = new Set(
    (selectedService?.impactedServices || []).map((item) => String(item._id))
  );

  return (
    <div className="stack-lg">
      <section className="kpi-grid">
        <article className="kpi-card">
          <span className="kpi-num">01</span>
          <div className="kpi-top">
            <span>Operational Services</span>
            <CheckCircle2 size={17} className="tone-success" />
          </div>
          <div className="kpi-value">
            {services.operational} <span className="kpi-sub">/ {services.total}</span>
          </div>
          <p className="kpi-foot">
            {services.outage} outage · {services.degraded} degraded
          </p>
        </article>

        <article className="kpi-card">
          <span className="kpi-num">02</span>
          <div className="kpi-top">
            <span>Active Triage Queue</span>
            <Activity size={17} className="tone-warning" />
          </div>
          <div className="kpi-value">{incidents.open}</div>
          <p className="kpi-foot">
            P1: {incidents.bySeverity.P1} · P2: {incidents.bySeverity.P2} · P3:{' '}
            {incidents.bySeverity.P3}
          </p>
        </article>

        <article className="kpi-card">
          <span className="kpi-num">03</span>
          <div className="kpi-top">
            <span>Downstream Blast Risk</span>
            <AlertTriangle size={17} className="tone-danger" />
          </div>
          <div className="kpi-value">{blastRadiusSummary.atRiskDownstreamCount}</div>
          <p className="kpi-foot">Transitive dependents via BFS</p>
        </article>

        <article className="kpi-card">
          <span className="kpi-num">04</span>
          <div className="kpi-top">
            <span>Avg Resolution (MTTR)</span>
            <Clock size={17} className="tone-info" />
          </div>
          <div className="kpi-value">{formatMttr(avgResolutionMinutes)}</div>
          <p className="kpi-foot">{incidents.resolved} resolved incidents</p>
        </article>
      </section>

      <section className="split-grid">
        <article className="panel stack-md">
          <div className="panel-header">
            <div>
              <h2 className="title-with-icon">
                <Zap size={17} className="tone-warning" /> Priority Triage Queue
              </h2>
              <p className="muted-text small-text">
                Ranked via Binary Max-Heap (severity + environment + stage + age).
              </p>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onNavigateIncidents}
            >
              Open Console
            </button>
          </div>

          {triageQueue.length === 0 ? (
            <div className="empty-state">
              All clear — no open incidents in the triage heap.
            </div>
          ) : (
            <div className="timeline-list">
              {triageQueue.map((inc, index) => (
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
                      <span className="rank-chip">#{index + 1}</span>
                      <span className="score-chip">Score {inc.urgencyScore}</span>
                      <StatusBadge value={inc.severity} />
                      <StatusBadge value={inc.status} />
                    </div>
                    <strong>{inc.title}</strong>
                    <span className="muted-text small-text">
                      {inc.service?.name || 'Service'} ({inc.service?.environment || '-'})
                    </span>
                  </div>
                  <div className="timeline-side">
                    <span className="muted-text small-text">
                      {formatRelativeTime(inc.createdAt)}
                    </span>
                    <span className="link-hint small-text">Triage →</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="panel stack-md">
          <div className="panel-header">
            <div>
              <h2 className="title-with-icon">
                <GitBranch size={17} className="tone-info" /> Dependency &amp; Blast Radius Map
              </h2>
              <p className="muted-text small-text">
                Ordered by Topological Sort (Kahn’s). Click a service to highlight BFS downstream impact.
              </p>
            </div>
            {selectedRootId && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setSelectedRootId(null)}
              >
                Clear
              </button>
            )}
          </div>

          {topologyServices.length === 0 ? (
            <div className="empty-state">No services to map yet.</div>
          ) : (
            <div className="topology-tiers">
              {tiers.map(
                (tierServices, tierIdx) =>
                  tierServices && (
                    <div key={tierIdx} className="tier-row">
                      <div className="tier-label">
                        Tier {tierIdx}
                        <span>{tierIdx === 0 ? 'Core' : 'Downstream'}</span>
                      </div>
                      <div className="tier-nodes">
                        {tierServices.map((svc) => {
                          const isSelected = String(svc._id) === String(selectedRootId);
                          const isImpacted = highlightedIds.has(String(svc._id));
                          return (
                            <button
                              key={svc._id}
                              type="button"
                              className={`topo-node ${isSelected ? 'is-selected' : ''} ${isImpacted ? 'is-impacted' : ''}`}
                              onClick={() =>
                                setSelectedRootId(isSelected ? null : svc._id)
                              }
                            >
                              <div className="topo-node-head">
                                <span className={`pulse-dot pulse-dot--${svc.status}`} />
                                <strong>{svc.name}</strong>
                              </div>
                              <div className="topo-node-meta">
                                <span>{svc.environment}</span>
                                <span>· {svc.blastRadiusCount} impacted</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
              )}
            </div>
          )}
        </article>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Service Health Matrix</h2>
            <p className="muted-text small-text">
              Live service health synchronized from incidents, with upstream risk flags.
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
                  <div className="service-title-row">
                    <span className={`pulse-dot pulse-dot--${svc.status}`} />
                    <div>
                      <h3>{svc.name}</h3>
                      <span className="muted-text small-text">{svc.ownerTeam}</span>
                    </div>
                  </div>
                  <StatusBadge value={svc.status} />
                </div>

                <p className="service-desc">
                  {svc.description || 'No description provided.'}
                </p>

                <div className="badge-row">
                  <StatusBadge value={svc.environment} />
                  {svc.atRiskFromUpstream && svc.status === 'operational' && (
                    <span className="risk-pill">Upstream At Risk</span>
                  )}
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
    </div>
  );
}
