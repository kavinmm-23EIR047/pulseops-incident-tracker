import { Search, Trash2, Wrench } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

/**
 * Filterable, paginated incident triage console.
 */
export function IncidentsTab({
  incidentsData,
  services,
  filters,
  onFilterChange,
  onEditIncident,
  onDeleteIncident,
  loading,
}) {
  const { items = [], pagination = { page: 1, totalPages: 1, total: 0 } } =
    incidentsData || {};

  return (
    <div className="panel stack-md">
      <div className="panel-header">
        <div>
          <h2>Incidents Console</h2>
          <p className="muted-text">
            {pagination.total} matching incident{pagination.total === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-input">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search title, description, or reporter..."
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value, page: 1 })}
          />
        </div>

        <select
          value={filters.status}
          onChange={(e) => onFilterChange({ status: e.target.value, page: 1 })}
          aria-label="Filter by incident status"
        >
          <option value="">All Statuses</option>
          <option value="open">All Open</option>
          <option value="investigating">Investigating</option>
          <option value="identified">Identified</option>
          <option value="monitoring">Monitoring</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={filters.severity}
          onChange={(e) => onFilterChange({ severity: e.target.value, page: 1 })}
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          <option value="P1">P1 Critical</option>
          <option value="P2">P2 Major</option>
          <option value="P3">P3 Minor</option>
        </select>

        <select
          value={filters.serviceId}
          onChange={(e) => onFilterChange({ serviceId: e.target.value, page: 1 })}
          aria-label="Filter by service"
        >
          <option value="">All Services</option>
          {services.map((svc) => (
            <option key={svc._id} value={svc._id}>
              {svc.name} ({svc.environment})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="empty-state">Loading incidents...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          No incidents match the current filters.
        </div>
      ) : (
        <div className="incident-list">
          {items.map((inc) => (
            <article key={inc._id} className="incident-row">
              <div className="incident-row-body">
                <div className="badge-row">
                  <StatusBadge value={inc.severity} />
                  <StatusBadge value={inc.status} />
                  <span className="pill-tag">
                    {inc.service?.name || 'Service'} · {inc.service?.environment || '-'}
                  </span>
                  <span className="muted-text small-text">
                    Reported {formatRelativeTime(inc.createdAt)} by {inc.reportedBy}
                  </span>
                </div>

                <h3>{inc.title}</h3>
                <p className="muted-text">{inc.description}</p>

                {(inc.rootCause || inc.resolutionNotes) && (
                  <div className="notes-box">
                    {inc.rootCause && (
                      <div>
                        <strong>Root cause:</strong> {inc.rootCause}
                      </div>
                    )}
                    {inc.resolutionNotes && (
                      <div>
                        <strong>Resolution:</strong> {inc.resolutionNotes}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onEditIncident(inc)}
                >
                  <Wrench size={14} /> Triage
                </button>
                <button
                  type="button"
                  className="btn btn--danger-ghost btn--sm"
                  onClick={() => onDeleteIncident(inc)}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={pagination.page <= 1}
            onClick={() => onFilterChange({ page: pagination.page - 1 })}
          >
            Previous
          </button>
          <span className="muted-text small-text">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onFilterChange({ page: pagination.page + 1 })}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
