import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';
import { deriveServiceStatus } from '../src/services/healthSync.js';
import {
  computeBlastRadiusMap,
  MaxHeap,
  rankIncidentsByPriority,
  topologicalSortServices,
  wouldCreateDependencyCycle,
} from '../src/algorithms/triageEngine.js';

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

describe('DSA triage engine unit tests', () => {
  it('orders incidents via MaxHeap by urgency score (severity, env, stage, age)', () => {
    const now = Date.now();
    const heap = new MaxHeap((a, b) => a - b);
    [12, 99, 45, 7].forEach((n) => heap.push(n));
    expect([heap.pop(), heap.pop(), heap.pop(), heap.pop()]).toEqual([99, 45, 12, 7]);

    const ranked = rankIncidentsByPriority(
      [
        {
          _id: 'minor-new',
          severity: 'P3',
          status: 'monitoring',
          service: { environment: 'development' },
          createdAt: new Date(now - 5 * 60000).toISOString(),
        },
        {
          _id: 'critical-prod',
          severity: 'P1',
          status: 'investigating',
          service: { environment: 'production' },
          createdAt: new Date(now - 30 * 60000).toISOString(),
        },
      ],
      now
    );

    expect(ranked[0]._id).toBe('critical-prod');
    expect(ranked[0].urgencyScore).toBeGreaterThan(ranked[1].urgencyScore);
  });

  it('detects dependency cycles with DFS and computes BFS blast radius + topological tiers', () => {
    const services = [
      { _id: 'a', name: 'Auth', environment: 'production', status: 'outage', dependencies: [] },
      { _id: 'b', name: 'Control', environment: 'production', status: 'operational', dependencies: ['a'] },
      { _id: 'c', name: 'Hooks', environment: 'staging', status: 'operational', dependencies: ['b'] },
    ];

    expect(wouldCreateDependencyCycle(services, 'a', ['c'])).toBe(true);
    expect(wouldCreateDependencyCycle(services, 'c', ['a'])).toBe(false);

    const blast = computeBlastRadiusMap(services);
    expect(blast.get('a').map((item) => `${item._id}:${item.depth}`)).toEqual(['b:1', 'c:2']);

    const ordered = topologicalSortServices(services);
    expect(ordered.map((svc) => `${svc._id}:${svc.dependencyTier}`)).toEqual([
      'a:0',
      'b:1',
      'c:2',
    ]);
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

  it('rejects circular service dependencies and ranks incidents via Max-Heap priority queue', async () => {
    const authRes = await request(app).post('/api/v1/services').send({
      name: 'Core Auth',
      environment: 'production',
      ownerTeam: 'Security',
      endpointUrl: 'https://auth.example.com/health',
    });
    const authId = authRes.body.data._id;

    const apiRes = await request(app).post('/api/v1/services').send({
      name: 'Edge API',
      environment: 'production',
      ownerTeam: 'Platform',
      endpointUrl: 'https://edge.example.com/health',
      dependencies: [authId],
    });
    const apiId = apiRes.body.data._id;

    // Attempting Core Auth -> Edge API creates a cycle Core Auth -> Edge API -> Core Auth
    const cycleRes = await request(app)
      .patch(`/api/v1/services/${authId}`)
      .send({ dependencies: [apiId] });
    expect(cycleRes.status).toBe(400);
    expect(cycleRes.body.error.message).toMatch(/Circular dependency/i);

    await request(app).post('/api/v1/incidents').send({
      title: 'Minor latency jitter on Edge API',
      description: 'P3 latency spike under 200ms.',
      service: apiId,
      severity: 'P3',
      reportedBy: 'Kavin M M',
    });

    await request(app).post('/api/v1/incidents').send({
      title: 'Core Auth token signing failure',
      description: 'Production login requests returning 500.',
      service: authId,
      severity: 'P1',
      reportedBy: 'Kavin M M',
    });

    const priorityRes = await request(app).get('/api/v1/incidents?sort=priority');
    expect(priorityRes.status).toBe(200);
    expect(priorityRes.body.data.items[0].severity).toBe('P1');
    expect(priorityRes.body.data.items[0].urgencyScore).toBeGreaterThan(
      priorityRes.body.data.items[1].urgencyScore
    );

    const summaryRes = await request(app).get('/api/v1/dashboard/summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.triageQueue[0].severity).toBe('P1');
    expect(summaryRes.body.data.blastRadiusSummary.atRiskDownstreamCount).toBe(1);
  });

  it('serves dynamic domain metadata, incident diagnostics/postmortem, and service probes', async () => {
    const metaRes = await request(app).get('/api/v1/meta');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.environments).toContain('production');
    expect(metaRes.body.data.triageWeights.severity.P1).toBe(100);

    const coreRes = await request(app).post('/api/v1/services').send({
      name: 'Probe Core',
      environment: 'production',
      ownerTeam: 'Platform',
      endpointUrl: 'http://127.0.0.1:59999/unreachable',
    });
    const coreId = coreRes.body.data._id;

    await request(app).post('/api/v1/services').send({
      name: 'Downstream Worker',
      environment: 'staging',
      ownerTeam: 'Observability',
      endpointUrl: 'http://127.0.0.1:59999/health',
      dependencies: [coreId],
    });

    const probeRes = await request(app).post(`/api/v1/services/${coreId}/probe`);
    expect(probeRes.status).toBe(200);
    expect(probeRes.body.data.lastProbe.ok).toBe(false);
    expect(probeRes.body.data.lastProbe.checkedAt).toBeTruthy();

    const incRes = await request(app).post('/api/v1/incidents').send({
      title: 'Core probe connection refused',
      description: 'Upstream port stopped accepting connections.',
      service: coreId,
      severity: 'P1',
      reportedBy: 'Kavin M M',
    });
    const incId = incRes.body.data._id;

    const detailRes = await request(app).get(`/api/v1/incidents/${incId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.urgencyBreakdown.severity).toBe(100);
    expect(detailRes.body.data.blastRadiusServices).toHaveLength(1);
    expect(detailRes.body.data.postmortemMarkdown).toContain('# Incident Postmortem:');
  });
});
