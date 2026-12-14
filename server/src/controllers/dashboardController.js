import mongoose from 'mongoose';
import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const STATUS_PRIORITY = { outage: 0, degraded: 1, operational: 2 };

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
 * Aggregates service health counts, open incident breakdowns, average resolution
 * time (MTTR), and recent incidents for the overview dashboard.
 */
export const getDashboardSummary = asyncHandler(async (_req, res) => {
  const [servicesList, serviceStatusAgg, openSeverityAgg, resolvedAgg, recentIncidents] =
    await Promise.all([
      Service.find().lean(),
      Service.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Incident.aggregate([
        { $match: { status: { $ne: 'resolved' } } },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
      ]),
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

  const serviceCounts = { total: servicesList.length, operational: 0, degraded: 0, outage: 0 };
  for (const row of serviceStatusAgg) {
    if (row._id in serviceCounts) {
      serviceCounts[row._id] = row.count;
    }
  }

  const bySeverity = { P1: 0, P2: 0, P3: 0 };
  let openCount = 0;
  for (const row of openSeverityAgg) {
    if (row._id in bySeverity) {
      bySeverity[row._id] = row.count;
      openCount += row.count;
    }
  }

  const resolvedStats = resolvedAgg[0] || { resolvedCount: 0, avgDurationMs: 0 };
  const avgResolutionMinutes = resolvedStats.avgDurationMs
    ? Math.round((resolvedStats.avgDurationMs / 60000) * 10) / 10
    : 0;

  const servicesOverview = [...servicesList].sort(
    (a, b) => (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9)
  );

  res.json({
    success: true,
    data: {
      services: serviceCounts,
      incidents: {
        total: openCount + resolvedStats.resolvedCount,
        open: openCount,
        resolved: resolvedStats.resolvedCount,
        bySeverity,
      },
      avgResolutionMinutes,
      recentIncidents,
      servicesOverview,
    },
  });
});
