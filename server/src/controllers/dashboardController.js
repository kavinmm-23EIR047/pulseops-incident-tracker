import mongoose from 'mongoose';
import {
  Service,
  SERVICE_ENVIRONMENTS,
  SERVICE_STATUSES,
} from '../models/Service.js';
import {
  Incident,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../models/Incident.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  computeBlastRadiusMap,
  rankIncidentsByPriority,
  topologicalSortServices,
  TRIAGE_WEIGHTS,
} from '../algorithms/triageEngine.js';

const STATUS_PRIORITY = { outage: 0, degraded: 1, operational: 2 };

/**
 * GET /api/v1/meta
 * Returns authoritative domain enums and triage scoring weights from backend models.
 */
export const getMeta = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: {
      environments: SERVICE_ENVIRONMENTS,
      serviceStatuses: SERVICE_STATUSES,
      incidentSeverities: INCIDENT_SEVERITIES,
      incidentStatuses: INCIDENT_STATUSES,
      triageWeights: TRIAGE_WEIGHTS,
    },
  });
});

/**
 * GET /api/v1/health
 * Returns API liveness and current MongoDB connection state.
 */
export const getHealth = asyncHandler(async (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    data: {
      status: dbReady ? 'ok' : 'degraded',
      database: dbReady ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
  });
});

/**
 * GET /api/v1/dashboard/summary
 * Aggregates service health counts, Max-Heap triage queue, BFS downstream blast
 * radius, topological service tiers, average MTTR, and recent incidents.
 */
export const getDashboardSummary = asyncHandler(async (_req, res) => {
  const [
    servicesList,
    serviceStatusAgg,
    openIncidents,
    resolvedAgg,
    recentIncidents,
  ] = await Promise.all([
    Service.find().populate('dependencies', 'name environment status').lean(),
    Service.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.find({ status: { $ne: 'resolved' } })
      .populate('service', 'name environment status')
      .lean(),
    Incident.aggregate([
      { $match: { status: 'resolved', resolvedAt: { $ne: null } } },
      {
        $group: {
          _id: null,
          resolvedCount: { $sum: 1 },
          avgDurationMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
        },
      },
    ]),
    Incident.find()
      .populate('service', 'name environment status')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const serviceCounts = {
    total: servicesList.length,
    operational: 0,
    degraded: 0,
    outage: 0,
  };
  for (const row of serviceStatusAgg) {
    if (row._id in serviceCounts) {
      serviceCounts[row._id] = row.count;
    }
  }

  const bySeverity = { P1: 0, P2: 0, P3: 0 };
  for (const inc of openIncidents) {
    if (inc.severity in bySeverity) {
      bySeverity[inc.severity] += 1;
    }
  }

  const triageQueue = rankIncidentsByPriority(openIncidents).slice(0, 5);
  const blastRadiusMap = computeBlastRadiusMap(servicesList);
  const topoOrdered = topologicalSortServices(servicesList);

  const atRiskIds = new Set();
  for (const svc of servicesList) {
    if (svc.status !== 'operational') {
      for (const downstream of blastRadiusMap.get(String(svc._id)) || []) {
        atRiskIds.add(downstream._id);
      }
    }
  }

  const topologyServices = topoOrdered.map((svc) => {
    const impacted = blastRadiusMap.get(String(svc._id)) || [];
    return {
      ...svc,
      blastRadiusCount: impacted.length,
      impactedServices: impacted,
      atRiskFromUpstream: atRiskIds.has(String(svc._id)),
    };
  });

  const resolvedStats = resolvedAgg[0] || { resolvedCount: 0, avgDurationMs: 0 };
  const avgResolutionMinutes = resolvedStats.avgDurationMs
    ? Math.round((resolvedStats.avgDurationMs / 60000) * 10) / 10
    : 0;

  const servicesOverview = [...topologyServices].sort(
    (a, b) => (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9)
  );

  res.json({
    success: true,
    data: {
      services: serviceCounts,
      incidents: {
        total: openIncidents.length + resolvedStats.resolvedCount,
        open: openIncidents.length,
        resolved: resolvedStats.resolvedCount,
        bySeverity,
      },
      avgResolutionMinutes,
      triageQueue,
      topologyServices,
      blastRadiusSummary: {
        atRiskDownstreamCount: atRiskIds.size,
      },
      recentIncidents,
      servicesOverview,
    },
  });
});
