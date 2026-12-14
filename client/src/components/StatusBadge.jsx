import { STATUS_CONFIG } from '../utils/formatters.js';

/**
 * Unified pill badge for service health, incident status, severity, and environment.
 */
export function StatusBadge({ value }) {
  const config = STATUS_CONFIG[value] || { label: value || 'Unknown', tone: 'muted' };
  return <span className={`badge badge--${config.tone}`}>{config.label}</span>;
}
