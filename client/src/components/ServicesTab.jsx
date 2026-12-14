import { useState } from 'react';
import { Activity, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

/**
 * Service catalog management tab with upstream dependencies, BFS blast radius,
 * live endpoint HTTP health probing, search/filters, and safe deletion.
 */
export function ServicesTab({
  services,
  environments = [],
  serviceStatuses = [],
  filters,
  probingServiceId,
  onFilterChange,
  onCreateService,
  onEditService,
  onProbeService,
  onDeleteService,
  onReportIncident,
  loading,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  return (
    <div className="panel stack-md">
      <div className="panel-header">
        <div>
          <h2>Services Catalog</h2>
          <p className="muted-text small-text">
            Trigger live HTTP endpoint probes persisted to MongoDB or inspect BFS blast radius.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={onCreateService}>
          <Plus size={16} /> Register Service
        </button>
      </div>

      <div className="filter-bar">
        <div className="search-input">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search service name or owner team..."
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value })}
          />
        </div>

        <select
          value={filters.environment}
          onChange={(e) => onFilterChange({ environment: e.target.value })}
          aria-label="Filter by environment"
        >
          <option value="">All Environments</option>
          {environments.map((envName) => (
            <option key={envName} value={envName}>
              {envName}
            </option>
          ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => onFilterChange({ status: e.target.value })}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          {serviceStatuses.map((statusName) => (
            <option key={statusName} value={statusName}>
              {statusName}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="empty-state">Loading services...</div>
      ) : services.length === 0 ? (
        <div className="empty-state">No services match the current filters.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Environment</th>
                <th>Health</th>
                <th>Dependencies</th>
                <th>Blast Radius</th>
                <th>Last HTTP Probe</th>
                <th>Uptime</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {services.map((svc) => {
                const isConfirming = confirmDeleteId === svc._id;
                const isProbing = probingServiceId === svc._id;
                const probe = svc.lastProbe;
                return (
                  <tr key={svc._id}>
                    <td>
                      <div className="table-title">{svc.name}</div>
                      <div className="muted-text small-text">{svc.ownerTeam}</div>
                    </td>
                    <td>
                      <StatusBadge value={svc.environment} />
                    </td>
                    <td>
                      <StatusBadge value={svc.status} />
                    </td>
                    <td>
                      {svc.dependencies?.length ? (
                        <div className="badge-row">
                          {svc.dependencies.map((dep) => (
                            <span key={dep._id} className="pill-tag">
                              {dep.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="muted-text small-text">None (Core)</span>
                      )}
                    </td>
                    <td className="mono-text small-text">
                      {svc.blastRadiusCount ?? 0} downstream
                    </td>
                    <td>
                      {probe?.checkedAt ? (
                        <div className="probe-cell">
                          <span
                            className={`badge ${
                              probe.ok ? 'badge--success' : 'badge--danger'
                            }`}
                          >
                            {probe.ok
                              ? `${probe.httpStatus} · ${probe.latencyMs}ms`
                              : 'Unreachable'}
                          </span>
                          <span className="muted-text small-text">
                            {formatRelativeTime(probe.checkedAt)}
                          </span>
                        </div>
                      ) : (
                        <span className="muted-text small-text">Not probed</span>
                      )}
                    </td>
                    <td className="mono-text">{svc.uptimePercent?.toFixed(2)}%</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={isProbing}
                          onClick={() => onProbeService(svc)}
                        >
                          <Activity size={13} />
                          {isProbing ? 'Probing...' : 'Probe'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => onReportIncident(svc._id)}
                        >
                          + Incident
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit service"
                          onClick={() => onEditService(svc)}
                        >
                          <Pencil size={15} />
                        </button>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              className="btn btn--danger-ghost btn--sm"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteService(svc);
                              }}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            title="Delete service"
                            onClick={() => setConfirmDeleteId(svc._id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
