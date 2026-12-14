import { useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle,
  FileSearch,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatRelativeTime } from '../utils/formatters.js';

/**
 * Filterable, sortable, and paginated incident triage console.
 */
export function IncidentsTab({
  incidentsData,
  services,
  severities = [],
  incidentStatuses = [],
  filters,
  onFilterChange,
  onInspectIncident,
  onEditIncident,
  onQuickResolve,
  onDeleteIncident,
  loading,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const { items = [], pagination = { page: 1, totalPages: 1, total: 0 } } =
    incidentsData || {};

  return (
    <div className="panel stack-md">
      <div className="panel-header">
        <div>
          <h2>Incidents Console</h2>
          <p className="muted-text small-text">
            {pagination.total} matching incident{pagination.total === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() =>
            onFilterChange({
              sort: filters.sort === 'priority' ? 'recent' : 'priority',
              page: 1,
            })
          }
        >
          <ArrowUpDown size={14} />
          Sort:{' '}
          {filters.sort === 'priority'
            ? 'Triage Priority (Max-Heap)'
            : 'Most Recent'}
        </button>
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
          {incidentStatuses.map((statusName) => (
            <option key={statusName} value={statusName}>
              {statusName}
            </option>
          ))}
        </select>

        <select
          value={filters.severity}
          onChange={(e) => onFilterChange({ severity: e.target.value, page: 1 })}
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          {severities.map((sev) => (
            <option key={sev} value={sev}>
              {sev}
            </option>
          ))}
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
        <div className="empty-state">No incidents match the current filters.</div>
      ) : (
        <div className="incident-list">
          {items.map((inc) => {
            const isConfirming = confirmDeleteId === inc._id;
            return (
              <article key={inc._id} className="incident-row">
                <div className="incident-row-body">
                  <div className="badge-row">
                    {inc.status !== 'resolved' && inc.urgencyScore > 0 && (
                      <span className="score-chip">Score {inc.urgencyScore}</span>
                    )}
                    <StatusBadge value={inc.severity} />
                    <StatusBadge value={inc.status} />
                    <span className="pill-tag">
                      {inc.service?.name || 'Service'} ·{' '}
                      {inc.service?.environment || '-'}
                    </span>
                    <span className="muted-text small-text">
                      Reported {formatRelativeTime(inc.createdAt)} by{' '}
                      {inc.reportedBy}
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
                    onClick={() => onInspectIncident(inc._id)}
                  >
                    <FileSearch size={14} /> Inspect
                  </button>
                  {inc.status !== 'resolved' && (
                    <button
                      type="button"
                      className="btn btn--success-ghost btn--sm"
                      onClick={() => onQuickResolve(inc)}
                    >
                      <CheckCircle size={14} /> Resolve
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => onEditIncident(inc)}
                  >
                    <Wrench size={14} /> Triage
                  </button>
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        className="btn btn--danger-ghost btn--sm"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteIncident(inc);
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
                      className="btn btn--danger-ghost btn--sm"
                      onClick={() => setConfirmDeleteId(inc._id)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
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
