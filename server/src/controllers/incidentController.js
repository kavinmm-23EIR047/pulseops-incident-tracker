import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, syncServiceHealth } from '../services/healthSync.js';
import {
  computeUrgencyScore,
  rankIncidentsByPriority,
} from '../algorithms/triageEngine.js';

/**
 * GET /api/v1/incidents
 * List incidents with filtering by status, severity, serviceId, search,
 * sorting ("priority" via Max-Heap or "recent"), and pagination.
 */
export const listIncidents = asyncHandler(async (req, res) => {
  const { status, severity, serviceId, search, sort = 'recent' } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  const filter = {};
  if (status === 'open') {
    filter.status = { $ne: 'resolved' };
  } else if (status) {
    filter.status = status;
  }

  if (severity) {
    filter.severity = severity;
  }

  if (serviceId) {
    filter.service = serviceId;
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { reportedBy: regex }];
  }

  let items;
  let total;

  if (sort === 'priority') {
    const allMatching = await Incident.find(filter)
      .populate('service', 'name environment status')
      .lean();
    const ranked = rankIncidentsByPriority(allMatching);
    total = ranked.length;
    items = ranked.slice((page - 1) * limit, page * limit);
  } else {
    const [docs, count] = await Promise.all([
      Incident.find(filter)
        .populate('service', 'name environment status')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Incident.countDocuments(filter),
    ]);
    total = count;
    items = docs.map((item) => ({
      ...item,
      urgencyScore: computeUrgencyScore(item),
    }));
  }

  res.json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

/**
 * GET /api/v1/incidents/:id
 * Fetch a single incident with its parent service details.
 */
export const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id)
    .populate('service', 'name environment status ownerTeam')
    .lean();

  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  res.json({
    success: true,
    data: incident,
  });
});

/**
 * POST /api/v1/incidents
 * Report a new incident and synchronize the parent service's health status.
 */
export const createIncident = asyncHandler(async (req, res) => {
  const targetService = await Service.findById(req.body.service);
  if (!targetService) {
    throw new AppError('Target service not found', 404);
  }

  const resolvedAt = req.body.status === 'resolved' ? new Date() : null;
  const incident = await Incident.create({ ...req.body, resolvedAt });

  await syncServiceHealth(targetService._id);

  const populated = await Incident.findById(incident._id)
    .populate('service', 'name environment status')
    .lean();

  res.status(201).json({
    success: true,
    data: populated,
  });
});

/**
 * PATCH /api/v1/incidents/:id
 * Update incident workflow fields and recalculate parent service health.
 */
export const updateIncident = asyncHandler(async (req, res) => {
  const existing = await Incident.findById(req.params.id);
  if (!existing) {
    throw new AppError('Incident not found', 404);
  }

  if (req.body.status === 'resolved' && !existing.resolvedAt) {
    existing.resolvedAt = new Date();
  } else if (req.body.status && req.body.status !== 'resolved') {
    existing.resolvedAt = null;
  }

  Object.assign(existing, req.body);
  await existing.save();

  await syncServiceHealth(existing.service);

  const populated = await Incident.findById(existing._id)
    .populate('service', 'name environment status')
    .lean();

  res.json({
    success: true,
    data: populated,
  });
});

/**
 * DELETE /api/v1/incidents/:id
 * Delete an incident and recalculate parent service health.
 */
export const deleteIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findByIdAndDelete(req.params.id);
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  await syncServiceHealth(incident.service);

  res.json({
    success: true,
    data: { message: 'Incident deleted successfully' },
  });
});
