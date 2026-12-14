import { useState } from 'react';
import { X } from 'lucide-react';
import { formatApiError } from '../utils/formatters.js';

const ENVIRONMENTS = ['production', 'staging', 'development'];

/**
 * Modal form for registering a new service or editing an existing one,
 * including upstream service dependencies (validated against cycles via DFS).
 */
export function ServiceModal({ initialService, allServices = [], onClose, onSave }) {
  const isEditing = Boolean(initialService);
  const [form, setForm] = useState({
    name: initialService?.name || '',
    environment: initialService?.environment || 'production',
    ownerTeam: initialService?.ownerTeam || '',
    endpointUrl: initialService?.endpointUrl || '',
    uptimePercent: initialService?.uptimePercent ?? 99.95,
    description: initialService?.description || '',
    dependencies: (initialService?.dependencies || []).map((dep) =>
      String(dep._id ?? dep)
    ),
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const candidateUpstreams = allServices.filter(
    (svc) => String(svc._id) !== String(initialService?._id || '')
  );

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleDependency = (depId) => {
    setForm((prev) => {
      const exists = prev.dependencies.includes(depId);
      return {
        ...prev,
        dependencies: exists
          ? prev.dependencies.filter((id) => id !== depId)
          : [...prev.dependencies, depId],
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (form.name.trim().length < 2) {
      setError('Service name must be at least 2 characters.');
      return;
    }
    if (!/^https?:\/\/.+/.test(form.endpointUrl.trim())) {
      setError('Endpoint URL must start with http:// or https://');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        ...form,
        name: form.name.trim(),
        ownerTeam: form.ownerTeam.trim(),
        endpointUrl: form.endpointUrl.trim(),
        uptimePercent: Number(form.uptimePercent),
        description: form.description.trim(),
      });
      onClose();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card modal-card--wide">
        <div className="modal-header">
          <div>
            <h2>{isEditing ? 'Edit Service' : 'Register Service'}</h2>
            <p className="muted-text">
              {isEditing
                ? 'Update ownership, endpoint metadata, or upstream dependencies.'
                : 'Add a monitored microservice and wire its upstream dependencies.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {error && <div className="alert alert--error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="form-row">
            <label className="field">
              <span>Service Name *</span>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="e.g., Auth Gateway"
                required
              />
            </label>

            <label className="field">
              <span>Environment *</span>
              <select
                name="environment"
                value={form.environment}
                onChange={handleChange}
              >
                {ENVIRONMENTS.map((envName) => (
                  <option key={envName} value={envName}>
                    {envName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label className="field">
              <span>Owner Team *</span>
              <input
                name="ownerTeam"
                value={form.ownerTeam}
                onChange={handleChange}
                placeholder="e.g., Platform Infra"
                required
              />
            </label>

            <label className="field">
              <span>Uptime (%)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                name="uptimePercent"
                value={form.uptimePercent}
                onChange={handleChange}
              />
            </label>
          </div>

          <label className="field">
            <span>Health Endpoint URL *</span>
            <input
              name="endpointUrl"
              value={form.endpointUrl}
              onChange={handleChange}
              placeholder="https://api.example.com/health"
              required
            />
          </label>

          <label className="field">
            <span>Description</span>
            <textarea
              name="description"
              rows={2}
              value={form.description}
              onChange={handleChange}
              placeholder="Brief summary of what this service handles..."
            />
          </label>

          {candidateUpstreams.length > 0 && (
            <div className="field">
              <span>Depends On (Upstream Services — Cycle Checked via DFS)</span>
              <div className="dep-picker">
                {candidateUpstreams.map((svc) => {
                  const id = String(svc._id);
                  const checked = form.dependencies.includes(id);
                  return (
                    <label
                      key={id}
                      className={`dep-chip ${checked ? 'is-selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDependency(id)}
                      />
                      <span>{svc.name}</span>
                      <span className="muted-text small-text">({svc.environment})</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Register Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
