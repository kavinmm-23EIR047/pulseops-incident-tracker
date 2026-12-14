import { useState } from 'react';
import { X } from 'lucide-react';
import { formatApiError } from '../utils/formatters.js';

const SEVERITIES = ['P1', 'P2', 'P3'];
const INCIDENT_STATUSES = ['investigating', 'identified', 'monitoring', 'resolved'];

/**
 * Modal form to report a new incident or update/resolve an existing incident.
 */
export function IncidentModal({
  initialIncident,
  services,
  defaultServiceId,
  onClose,
  onSave,
}) {
  const isEditing = Boolean(initialIncident);
  const [form, setForm] = useState({
    title: initialIncident?.title || '',
    description: initialIncident?.description || '',
    service:
      initialIncident?.service?._id ||
      initialIncident?.service ||
      defaultServiceId ||
      services[0]?._id ||
      '',
    severity: initialIncident?.severity || 'P2',
    status: initialIncident?.status || 'investigating',
    reportedBy: initialIncident?.reportedBy || '',
    rootCause: initialIncident?.rootCause || '',
    resolutionNotes: initialIncident?.resolutionNotes || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (form.title.trim().length < 4) {
      setError('Incident title must be at least 4 characters.');
      return;
    }
    if (!form.service) {
      setError('Please select a target service first.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        severity: form.severity,
        status: form.status,
        reportedBy: form.reportedBy.trim(),
        rootCause: form.rootCause.trim(),
        resolutionNotes: form.resolutionNotes.trim(),
      };
      if (!isEditing) {
        payload.service = form.service;
      }

      await onSave(payload);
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
            <h2>{isEditing ? 'Triage & Update Incident' : 'Report New Incident'}</h2>
            <p className="muted-text">
              {isEditing
                ? 'Update workflow stage and capture root-cause or resolution notes.'
                : 'Active P1 incidents mark the service as Outage; P2/P3 mark it Degraded.'}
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
          <label className="field">
            <span>Incident Title *</span>
            <input
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="e.g., Elevated 502 errors on API gateway"
              required
            />
          </label>

          <div className="form-row">
            <label className="field">
              <span>Affected Service *</span>
              <select
                name="service"
                value={form.service}
                onChange={handleChange}
                disabled={isEditing}
              >
                {services.length === 0 ? (
                  <option value="">No services registered</option>
                ) : (
                  services.map((svc) => (
                    <option key={svc._id} value={svc._id}>
                      {svc.name} ({svc.environment})
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="field">
              <span>Severity *</span>
              <select name="severity" value={form.severity} onChange={handleChange}>
                {SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label className="field">
              <span>Workflow Status *</span>
              <select name="status" value={form.status} onChange={handleChange}>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Reported By *</span>
              <input
                name="reportedBy"
                value={form.reportedBy}
                onChange={handleChange}
                placeholder="e.g., Kavin M M"
                required
              />
            </label>
          </div>

          <label className="field">
            <span>Impact &amp; Description *</span>
            <textarea
              name="description"
              rows={3}
              value={form.description}
              onChange={handleChange}
              placeholder="Describe symptoms, error rates, and affected regions..."
              required
            />
          </label>

          <div className="form-row">
            <label className="field">
              <span>Root Cause</span>
              <textarea
                name="rootCause"
                rows={2}
                value={form.rootCause}
                onChange={handleChange}
                placeholder="Identified underlying cause..."
              />
            </label>

            <label className="field">
              <span>Resolution Notes</span>
              <textarea
                name="resolutionNotes"
                rows={2}
                value={form.resolutionNotes}
                onChange={handleChange}
                placeholder="Mitigation or permanent fix applied..."
              />
            </label>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={submitting || (!isEditing && services.length === 0)}
            >
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Update Incident'
                  : 'Submit Incident'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
