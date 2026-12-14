import { Router } from 'express';
import {
  getDashboardSummary,
  getHealth,
  getMeta,
} from '../controllers/dashboardController.js';
import {
  createService,
  deleteService,
  getServiceById,
  listServices,
  probeServiceHealth,
  updateService,
} from '../controllers/serviceController.js';
import {
  createIncident,
  deleteIncident,
  getIncidentById,
  listIncidents,
  updateIncident,
} from '../controllers/incidentController.js';
import {
  createIncidentSchema,
  createServiceSchema,
  updateIncidentSchema,
  updateServiceSchema,
  validateBody,
  validateObjectIdParam,
} from '../validators/schemas.js';

const router = Router();

// Health, metadata & dashboard
router.get('/health', getHealth);
router.get('/meta', getMeta);
router.get('/dashboard/summary', getDashboardSummary);

// Services
router.get('/services', listServices);
router.get('/services/:id', validateObjectIdParam('id'), getServiceById);
router.post('/services', validateBody(createServiceSchema), createService);
router.post('/services/:id/probe', validateObjectIdParam('id'), probeServiceHealth);
router.patch(
  '/services/:id',
  validateObjectIdParam('id'),
  validateBody(updateServiceSchema),
  updateService
);
router.delete('/services/:id', validateObjectIdParam('id'), deleteService);

// Incidents
router.get('/incidents', listIncidents);
router.get('/incidents/:id', validateObjectIdParam('id'), getIncidentById);
router.post('/incidents', validateBody(createIncidentSchema), createIncident);
router.patch(
  '/incidents/:id',
  validateObjectIdParam('id'),
  validateBody(updateIncidentSchema),
  updateIncident
);
router.delete('/incidents/:id', validateObjectIdParam('id'), deleteIncident);

export default router;
