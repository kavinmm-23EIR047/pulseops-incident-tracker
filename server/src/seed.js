import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { Incident } from './models/Incident.js';
import { Service } from './models/Service.js';
import { slugifyServiceKey, syncServiceHealth } from './services/healthSync.js';

const SEED_SERVICES = [
  {
    name: 'Auth Gateway',
    environment: 'production',
    ownerTeam: 'Platform Security',
    endpointUrl: 'https://auth.pulseops.internal/health',
    uptimePercent: 99.98,
    description: 'JWT issuance, OAuth callbacks, and session validation edge proxy.',
  },
  {
    name: 'Cluster Control API',
    environment: 'production',
    ownerTeam: 'Core Infrastructure',
    endpointUrl: 'https://control.pulseops.internal/healthz',
    uptimePercent: 99.72,
    description: 'Orchestrates container deployments and node autoscaling.',
  },
  {
    name: 'Telemetry Ingest Worker',
    environment: 'production',
    ownerTeam: 'Observability',
    endpointUrl: 'https://ingest.pulseops.internal/ready',
    uptimePercent: 99.85,
    description: 'Streams container logs and Prometheus scrape metrics.',
  },
  {
    name: 'Webhook Dispatcher',
    environment: 'staging',
    ownerTeam: 'Integrations',
    endpointUrl: 'https://staging-hooks.pulseops.internal/ping',
    uptimePercent: 99.91,
    description: 'Delivers outbound Slack, PagerDuty, and GitHub deployment alerts.',
  },
  {
    name: 'Preview Environment Builder',
    environment: 'development',
    ownerTeam: 'Developer Experience',
    endpointUrl: 'https://dev-preview.pulseops.internal/status',
    uptimePercent: 99.5,
    description: 'Spins up ephemeral PR review sandboxes.',
  },
];

async function runSeed() {
  await connectDB(env.mongodbUri);

  await Incident.deleteMany({});
  await Service.deleteMany({});

  const services = await Service.insertMany(
    SEED_SERVICES.map((svc) => ({
      ...svc,
      slug: slugifyServiceKey(svc.name, svc.environment),
    }))
  );

  const byName = new Map(services.map((svc) => [svc.name, svc]));

  // Wire realistic service dependency DAG for topological tiers & BFS blast radius
  await Promise.all([
    Service.findByIdAndUpdate(byName.get('Cluster Control API')._id, {
      dependencies: [byName.get('Auth Gateway')._id],
    }),
    Service.findByIdAndUpdate(byName.get('Telemetry Ingest Worker')._id, {
      dependencies: [byName.get('Cluster Control API')._id],
    }),
    Service.findByIdAndUpdate(byName.get('Webhook Dispatcher')._id, {
      dependencies: [
        byName.get('Auth Gateway')._id,
        byName.get('Telemetry Ingest Worker')._id,
      ],
    }),
    Service.findByIdAndUpdate(byName.get('Preview Environment Builder')._id, {
      dependencies: [byName.get('Cluster Control API')._id],
    }),
  ]);

  const now = Date.now();
  const minsAgo = (m) => new Date(now - m * 60 * 1000);

  await Incident.insertMany([
    {
      title: 'Elevated 502 errors on node autoscaler webhook',
      description:
        'Kubernetes admission webhook timed out intermittently under burst scaling across ap-south-1.',
      service: byName.get('Cluster Control API')._id,
      severity: 'P1',
      status: 'investigating',
      reportedBy: 'Kavin M M',
      rootCause: 'Connection pool exhaustion on downstream etcd client',
      createdAt: minsAgo(28),
      updatedAt: minsAgo(10),
    },
    {
      title: 'Delayed metric ingestion lag (>90s) on worker shard 3',
      description:
        'Consumer lag climbed during high-throughput container log bursts from staging clusters.',
      service: byName.get('Telemetry Ingest Worker')._id,
      severity: 'P2',
      status: 'monitoring',
      reportedBy: 'Arjun Nair',
      rootCause: 'Batch flush interval misconfigured after config rollout',
      resolutionNotes: 'Rolled back batch size to 500 records; watching lag drop.',
      createdAt: minsAgo(95),
      updatedAt: minsAgo(15),
    },
    {
      title: 'Intermittent TLS handshake retries on sandbox builder',
      description:
        'Ephemeral dev runners hit rate limits while renewing internal test certificates.',
      service: byName.get('Preview Environment Builder')._id,
      severity: 'P3',
      status: 'identified',
      reportedBy: 'Priya Menon',
      createdAt: minsAgo(140),
      updatedAt: minsAgo(45),
    },
    {
      title: 'OAuth token refresh spike after Redis failover',
      description:
        'Brief 401 spike observed for 18 minutes while primary cache promoted replica.',
      service: byName.get('Auth Gateway')._id,
      severity: 'P2',
      status: 'resolved',
      reportedBy: 'Kavin M M',
      rootCause: 'Sentinel failover timeout exceeded gateway retry budget',
      resolutionNotes: 'Increased retry jitter and pre-warmed replica connections.',
      createdAt: minsAgo(360),
      resolvedAt: minsAgo(338),
      updatedAt: minsAgo(338),
    },
    {
      title: 'Slack webhook signature mismatch on staging alerts',
      description:
        'Outbound notifications failed verification due to rotated signing secret.',
      service: byName.get('Webhook Dispatcher')._id,
      severity: 'P3',
      status: 'resolved',
      reportedBy: 'Sneha Rao',
      rootCause: 'Old secret cached in worker deployment',
      resolutionNotes: 'Updated Vault secret sync and restarted dispatcher pods.',
      createdAt: minsAgo(520),
      resolvedAt: minsAgo(490),
      updatedAt: minsAgo(490),
    },
  ]);

  await Promise.all(services.map((svc) => syncServiceHealth(svc._id)));

  console.log(`Seeded ${services.length} services and 5 incidents into ${env.mongodbUri}`);
  await disconnectDB();
}

runSeed().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDB();
  process.exit(1);
});
