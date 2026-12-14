import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';

/**
 * Create a URL-safe deterministic slug from a service name and environment.
 */
export function slugifyServiceKey(name, environment) {
  return `${name}-${environment}`
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Escape special regex characters in user-provided search strings.
 */
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Determine service health status from the severities of its open incidents.
 */
export function deriveServiceStatus(openSeverities) {
  if (openSeverities.includes('P1')) {
    return 'outage';
  }
  if (openSeverities.length > 0) {
    return 'degraded';
  }
  return 'operational';
}

/**
 * Recompute and persist a service's status based on its active (unresolved) incidents.
 */
export async function syncServiceHealth(serviceId) {
  const openIncidents = await Incident.find({
    service: serviceId,
    status: { $ne: 'resolved' },
  })
    .select('severity')
    .lean();

  const nextStatus = deriveServiceStatus(openIncidents.map((item) => item.severity));
  return Service.findByIdAndUpdate(
    serviceId,
    { status: nextStatus },
    { new: true, runValidators: true }
  );
}
