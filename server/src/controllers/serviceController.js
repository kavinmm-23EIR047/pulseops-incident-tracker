import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, slugifyServiceKey } from '../services/healthSync.js';

/**
 * GET /api/v1/services
 * List registered services with optional environment, status, and text filters.
 */
export const listServices = asyncHandler(async (req, res) => {
  const { environment, status, search } = req.query;
  const filter = {};

  if (environment) {
    filter.environment = environment;
  }
  if (status) {
    filter.status = status;
  }
  if (search && String(search).trim()) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: regex }, { ownerTeam: regex }, { description: regex }];
  }

  const [services, openCounts] = await Promise.all([
    Service.find(filter).sort({ createdAt: -1 }).lean(),
    Incident.aggregate([
      { $match: { status: { $ne: 'resolved' } } },
      { $group: { _id: '$service', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(openCounts.map((row) => [String(row._id), row.count]));
  const enriched = services.map((svc) => ({
    ...svc,
    openIncidentCount: countMap.get(String(svc._id)) || 0,
  }));

  res.json({
    success: true,
    data: enriched,
  });
});

/**
 * GET /api/v1/services/:id
 * Fetch a single service along with its recent incidents.
 */
export const getServiceById = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id).lean();
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const incidents = await Incident.find({ service: service._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  res.json({
    success: true,
    data: { ...service, incidents },
  });
});

/**
 * POST /api/v1/services
 * Register a new monitored service.
 */
export const createService = asyncHandler(async (req, res) => {
  const { name, environment } = req.body;
  const slug = slugifyServiceKey(name, environment);

  const existing = await Service.findOne({ slug }).lean();
  if (existing) {
    throw new AppError(
      `Service "${name}" already exists in the ${environment} environment`,
      409
    );
  }

  const service = await Service.create({ ...req.body, slug });
  res.status(201).json({
    success: true,
    data: service,
  });
});

/**
 * PATCH /api/v1/services/:id
 * Update service metadata or status.
 */
export const updateService = asyncHandler(async (req, res) => {
  const existing = await Service.findById(req.params.id);
  if (!existing) {
    throw new AppError('Service not found', 404);
  }

  const nextName = req.body.name ?? existing.name;
  const nextEnv = req.body.environment ?? existing.environment;
  const nextSlug = slugifyServiceKey(nextName, nextEnv);

  if (nextSlug !== existing.slug) {
    const conflict = await Service.findOne({
      slug: nextSlug,
      _id: { $ne: existing._id },
    }).lean();
    if (conflict) {
      throw new AppError(
        `Service "${nextName}" already exists in the ${nextEnv} environment`,
        409
      );
    }
  }

  Object.assign(existing, req.body, { slug: nextSlug });
  const updated = await existing.save();

  res.json({
    success: true,
    data: updated,
  });
});

/**
 * DELETE /api/v1/services/:id
 * Delete a service only if it has no active (unresolved) incidents.
 */
export const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const activeIncidentCount = await Incident.countDocuments({
    service: service._id,
    status: { $ne: 'resolved' },
  });

  if (activeIncidentCount > 0) {
    throw new AppError(
      'Cannot delete service with active incidents. Resolve or remove active incidents first.',
      409
    );
  }

  await Incident.deleteMany({ service: service._id });
  await service.deleteOne();

  res.json({
    success: true,
    data: { message: 'Service deleted successfully' },
  });
});
