import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';
import { deriveServiceStatus } from '../src/services/healthSync.js';

const app = createApp();

describe('deriveServiceStatus unit logic', () => {
  it('returns outage when any P1 incident is active', () => {
    expect(deriveServiceStatus(['P3', 'P1'])).toBe('outage');
  });

  it('returns degraded when only P2 or P3 incidents are active', () => {
    expect(deriveServiceStatus(['P2', 'P3'])).toBe('degraded');
  });

  it('returns operational when no incidents are active', () => {
    expect(deriveServiceStatus([])).toBe('operational');
  });
});

describe('PulseOps API integration tests', () => {
  beforeAll(async () => {
    await connectDB(env.mongodbTestUri);
  });

  beforeEach(async () => {
    await Incident.deleteMany({});
    await Service.deleteMany({});
  });

  afterAll(async () => {
    await Incident.deleteMany({});
    await Service.deleteMany({});
    await disconnectDB();
  });

  it('GET /api/v1/health reports connected database', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
  });

  it('validates service creation and prevents duplicate name+environment', async () => {
    const invalidRes = await request(app).post('/api/v1/services').send({
      name: 'A',
      ownerTeam: 'Core',
      endpointUrl: 'ftp://invalid-scheme',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);

    const validPayload = {
      name: 'Payments API',
      environment: 'production',
      ownerTeam: 'FinTech',
      endpointUrl: 'https://payments.example.com/health',
    };

    const created = await request(app).post('/api/v1/services').send(validPayload);
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('operational');

    const duplicate = await request(app).post('/api/v1/services').send(validPayload);
    expect(duplicate.status).toBe(409);
  });

  it('synchronizes parent service health across incident lifecycle and blocks unsafe service deletion', async () => {
    const serviceRes = await request(app).post('/api/v1/services').send({
      name: 'Gateway Proxy',
      environment: 'production',
      ownerTeam: 'Infra',
      endpointUrl: 'https://gateway.example.com/healthz',
    });
    const serviceId = serviceRes.body.data._id;

    // Creating a P1 incident flips service to outage
    const incidentRes = await request(app).post('/api/v1/incidents').send({
      title: 'Gateway 503 spike across edge nodes',
      description: 'Health probes failing from EU and US regions.',
      service: serviceId,
      severity: 'P1',
      reportedBy: 'Kavin M M',
    });
    expect(incidentRes.status).toBe(201);
    const incidentId = incidentRes.body.data._id;

    const degradedService = await request(app).get(`/api/v1/services/${serviceId}`);
    expect(degradedService.body.data.status).toBe('outage');

    // Deleting service while incident is active should return 409 Conflict
    const blockedDelete = await request(app).delete(`/api/v1/services/${serviceId}`);
    expect(blockedDelete.status).toBe(409);

    // Resolving incident restores service to operational and records resolvedAt
    const resolvedRes = await request(app)
      .patch(`/api/v1/incidents/${incidentId}`)
      .send({
        status: 'resolved',
        rootCause: 'Upstream TLS cert expired',
        resolutionNotes: 'Renewed cert and restarted ingress pods',
      });
    expect(resolvedRes.status).toBe(200);
    expect(resolvedRes.body.data.resolvedAt).toBeTruthy();

    const recoveredService = await request(app).get(`/api/v1/services/${serviceId}`);
    expect(recoveredService.body.data.status).toBe('operational');

    // Summary endpoint reflects resolved stats
    const summaryRes = await request(app).get('/api/v1/dashboard/summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.services.operational).toBe(1);
    expect(summaryRes.body.data.incidents.resolved).toBe(1);

    // Service can now be deleted cleanly
    const deletedRes = await request(app).delete(`/api/v1/services/${serviceId}`);
    expect(deletedRes.status).toBe(200);
  });

  it('returns 400 cleanly for malformed ObjectId parameters', async () => {
    const res = await request(app).get('/api/v1/services/not-a-valid-id');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
