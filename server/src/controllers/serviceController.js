import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/appError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, slugifyServiceKey } from '../services/healthSync.js';
import {
  computeBlastRadiusMap,
  wouldCreateDependencyCycle,
} from '../algorithms/triageEngine.js';

/**
 * Deduplicate dependency IDs, verify all referenced services exist, and reject
 * any circular dependency using DFS over the service graph.
 */
async function validateDependencies(targetServiceId, dependencyIds) {
  if (!dependencyIds) return undefined;

  const uniqueIds = [...new Set(dependencyIds.map(String))];
  if (uniqueIds.length === 0) return [];

  const existingDeps = await Service.find({ _id: { $in: uniqueIds } })
    .select('_id')
    .lean();

  if (existingDeps.length !== uniqueIds.length) {
    throw new AppError('One or more selected upstream dependencies do not exist', 400);
  }

  const allServices = await Service.find().select('_id dependencies').lean();
  if (
    targetServiceId &&
    wouldCreateDependencyCycle(allServices, targetServiceId, uniqueIds)
  ) {
    throw new AppError(
      'Circular dependency detected: a service cannot depend on itself or its downstream dependents',
      400
    );
  }

  return uniqueIds;
}

/**
 * GET /api/v1/services
 * List registered services with optional environment, status, and text filters,
 * enriched with open incident counts and BFS downstream blast radius.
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

  const [services, allServices, openCounts] = await Promise.all([
    Service.find(filter)
      .populate('dependencies', 'name environment status')
      .sort({ createdAt: -1 })
      .lean(),
    Service.find().select('_id name environment status dependencies').lean(),
    Incident.aggregate([
      { $match: { status: { $ne: 'resolved' } } },
      { $group: { _id: '$service', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(openCounts.map((row) => [String(row._id), row.count]));
  const blastRadiusMap = computeBlastRadiusMap(allServices);

  const enriched = services.map((svc) => {
    const impacted = blastRadiusMap.get(String(svc._id)) || [];
    return {
      ...svc,
      openIncidentCount: countMap.get(String(svc._id)) || 0,
      blastRadiusCount: impacted.length,
      impactedServices: impacted,
    };
  });

  res.json({
    success: true,
    data: enriched,
  });
});

/**
 * GET /api/v1/services/:id
 * Fetch a single service along with its recent incidents and downstream blast radius.
 */
export const getServiceById = asyncHandler(async (req, res) => {
  const [service, allServices] = await Promise.all([
    Service.findById(req.params.id)
      .populate('dependencies', 'name environment status')
      .lean(),
    Service.find().select('_id name environment status dependencies').lean(),
  ]);

  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const incidents = await Incident.find({ service: service._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  const blastRadiusMap = computeBlastRadiusMap(allServices);
  const impactedServices = blastRadiusMap.get(String(service._id)) || [];

  res.json({
    success: true,
    data: {
      ...service,
      incidents,
      blastRadiusCount: impactedServices.length,
      impactedServices,
    },
  });
});

/**
 * POST /api/v1/services
 * Register a new monitored service.
 */
export const createService = asyncHandler(async (req, res) => {
  const { name, environment, dependencies } = req.body;
  const slug = slugifyServiceKey(name, environment);

  const existing = await Service.findOne({ slug }).lean();
  if (existing) {
    throw new AppError(
      `Service "${name}" already exists in the ${environment} environment`,
      409
    );
  }

  const validatedDeps = await validateDependencies(null, dependencies);
  const service = await Service.create({
    ...req.body,
    ...(validatedDeps !== undefined ? { dependencies: validatedDeps } : {}),
    slug,
  });

  const populated = await Service.findById(service._id)
    .populate('dependencies', 'name environment status')
    .lean();

  res.status(201).json({
    success: true,
    data: populated,
  });
});

/**
 * PATCH /api/v1/services/:id
 * Update service metadata, dependencies (cycle-checked via DFS), or status.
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

  const validatedDeps = await validateDependencies(
    existing._id,
    req.body.dependencies
  );

  Object.assign(existing, req.body, {
    ...(validatedDeps !== undefined ? { dependencies: validatedDeps } : {}),
    slug: nextSlug,
  });
  await existing.save();

  const populated = await Service.findById(existing._id)
    .populate('dependencies', 'name environment status')
    .lean();

  res.json({
    success: true,
    data: populated,
  });
});

/**
 * DELETE /api/v1/services/:id
 * Delete a service only if it has no active incidents, and clean up references
 * from other services' dependency lists.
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

  await Promise.all([
    Incident.deleteMany({ service: service._id }),
    Service.updateMany(
      { dependencies: service._id },
      { $pull: { dependencies: service._id } }
    ),
    service.deleteOne(),
  ]);

  res.json({
    success: true,
    data: { message: 'Service deleted successfully' },
  });
});

/**
 * POST /api/v1/services/:id/probe
 * Execute a live HTTP health probe against the service's endpointUrl and persist
 * latency/status metrics in MongoDB.
 */
export const probeServiceHealth = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const startedAt = Date.now();
  let probeResult;

  try {
    const response = await fetch(service.endpointUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(4000),
    });
    const latencyMs = Date.now() - startedAt;
    probeResult = {
      checkedAt: new Date(),
      latencyMs,
      httpStatus: response.status,
      ok: response.ok,
      message: response.ok
        ? `HTTP ${response.status} OK (${latencyMs}ms)`
        : `HTTP ${response.status} responded in ${latencyMs}ms`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    probeResult = {
      checkedAt: new Date(),
      latencyMs,
      httpStatus: null,
      ok: false,
      message: err?.name === 'TimeoutError'
        ? 'Probe timed out after 4000ms'
        : `Unreachable (${err?.cause?.code || err?.message || 'network error'})`,
    };
  }

  service.lastProbe = probeResult;
  await service.save();

  const populated = await Service.findById(service._id)
    .populate('dependencies', 'name environment status')
    .lean();

  res.json({
    success: true,
    data: populated,
  });
});
