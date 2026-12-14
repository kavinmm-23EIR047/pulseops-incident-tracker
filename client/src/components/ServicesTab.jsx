import { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

/**
 * Service catalog management tab with upstream dependencies, BFS blast radius,
 * search/filters, and safe deletion confirmation.
 */
export function ServicesTab({
  services,
  filters,
  onFilterChange,
  onCreateService,
  onEditService,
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
            Services with active incidents cannot be deleted until incidents are resolved.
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
          <option value="production">Production</option>
          <option value="staging">Staging</option>
          <option value="development">Development</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) => onFilterChange({ status: e.target.value })}
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          <option value="operational">Operational</option>
          <option value="degraded">Degraded</option>
          <option value="outage">Outage</option>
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
                <th>Open</th>
                <th>Uptime</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {services.map((svc) => {
                const isConfirming = confirmDeleteId === svc._id;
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
                    <td className="mono-text">{svc.openIncidentCount ?? 0}</td>
                    <td className="mono-text">{svc.uptimePercent?.toFixed(2)}%</td>
                    <td>
                      <div className="row-actions">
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
