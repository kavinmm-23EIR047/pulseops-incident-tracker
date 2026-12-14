import { z } from 'zod';
import { SERVICE_ENVIRONMENTS, SERVICE_STATUSES } from '../models/Service.js';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '../models/Incident.js';
import { AppError } from '../utils/appError.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL (e.g., https://api.example.com/health)')
  .refine(
    (val) => val.startsWith('http://') || val.startsWith('https://'),
    'Endpoint URL must start with http:// or https://'
  );

export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  environment: z.enum(SERVICE_ENVIRONMENTS).default('production'),
  ownerTeam: z
    .string()
    .trim()
    .min(2, 'Owner team must be at least 2 characters')
    .max(60),
  endpointUrl: httpUrlSchema,
  status: z.enum(SERVICE_STATUSES).optional(),
  uptimePercent: z.coerce.number().min(0).max(100).optional(),
  description: z.string().trim().max(300).optional(),
  dependencies: z
    .array(z.string().regex(OBJECT_ID_REGEX, 'Each dependency must be a valid service ID'))
    .optional(),
});

export const updateServiceSchema = createServiceSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const createIncidentSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(140),
  description: z
    .string()
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(2000),
  service: z.string().regex(OBJECT_ID_REGEX, 'Valid service ID is required'),
  severity: z.enum(INCIDENT_SEVERITIES).default('P2'),
  status: z.enum(INCIDENT_STATUSES).default('investigating'),
  reportedBy: z
    .string()
    .trim()
    .min(2, 'Reporter name must be at least 2 characters')
    .max(80),
  rootCause: z.string().trim().max(1000).optional(),
  resolutionNotes: z.string().trim().max(1000).optional(),
});

export const updateIncidentSchema = z
  .object({
    title: z.string().trim().min(4).max(140).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    severity: z.enum(INCIDENT_SEVERITIES).optional(),
    status: z.enum(INCIDENT_STATUSES).optional(),
    reportedBy: z.string().trim().min(2).max(80).optional(),
    rootCause: z.string().trim().max(1000).optional(),
    resolutionNotes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

/**
 * Middleware factory that validates req.body with a Zod schema.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.body = parsed.data;
    return next();
  };
}

/**
 * Middleware that ensures a route parameter is a valid MongoDB ObjectId.
 */
export function validateObjectIdParam(paramName = 'id') {
  return (req, _res, next) => {
    const value = req.params[paramName];
    if (!OBJECT_ID_REGEX.test(value || '')) {
      return next(new AppError(`Invalid ${paramName} format`, 400));
    }
    return next();
  };
}
