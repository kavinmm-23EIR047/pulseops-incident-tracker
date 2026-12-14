export const STATUS_CONFIG = {
  operational: { label: 'Operational', tone: 'success' },
  degraded: { label: 'Degraded', tone: 'warning' },
  outage: { label: 'Outage', tone: 'danger' },
  investigating: { label: 'Investigating', tone: 'danger' },
  identified: { label: 'Identified', tone: 'warning' },
  monitoring: { label: 'Monitoring', tone: 'info' },
  resolved: { label: 'Resolved', tone: 'success' },
  P1: { label: 'P1 Critical', tone: 'danger' },
  P2: { label: 'P2 Major', tone: 'warning' },
  P3: { label: 'P3 Minor', tone: 'info' },
  production: { label: 'production', tone: 'neutral' },
  staging: { label: 'staging', tone: 'info' },
  development: { label: 'development', tone: 'muted' },
};

/**
 * Format an ISO timestamp into a concise relative string (e.g., "14m ago").
 */
export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/**
 * Format minutes into a human-friendly MTTR readout.
 */
export function formatMttr(minutes) {
  if (!minutes || minutes <= 0) return '0m';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

/**
 * Extract readable error message + field details from ApiError or generic Error.
 */
export function formatApiError(err) {
  if (err?.details?.length) {
    const joined = err.details
      .map((item) => `${item.field}: ${item.message}`)
      .join(' | ');
    return `${err.message} (${joined})`;
  }
  return err?.message || 'Something went wrong. Please try again.';
}
