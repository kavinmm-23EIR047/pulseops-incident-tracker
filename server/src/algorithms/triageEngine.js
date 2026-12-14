export const TRIAGE_WEIGHTS = {
  severity: { P1: 100, P2: 55, P3: 20 },
  environment: { production: 30, staging: 12, development: 4 },
  stage: { investigating: 20, identified: 12, monitoring: 4, resolved: 0 },
  maxAgeEscalation: 30,
  ageStepMinutes: 15,
};

/**
 * Binary Max-Heap priority queue with O(log n) push/pop operations.
 */
export class MaxHeap {
  constructor(compareFn) {
    this.heap = [];
    this.compare = compareFn;
  }

  get size() {
    return this.heap.length;
  }

  peek() {
    return this.heap[0] ?? null;
  }

  push(item) {
    this.heap.push(item);
    this._siftUp(this.heap.length - 1);
  }

  pop() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  _siftUp(index) {
    let idx = index;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.compare(this.heap[idx], this.heap[parent]) <= 0) break;
      [this.heap[idx], this.heap[parent]] = [this.heap[parent], this.heap[idx]];
      idx = parent;
    }
  }

  _siftDown(index) {
    let idx = index;
    const n = this.heap.length;
    while (true) {
      let largest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;

      if (left < n && this.compare(this.heap[left], this.heap[largest]) > 0) {
        largest = left;
      }
      if (right < n && this.compare(this.heap[right], this.heap[largest]) > 0) {
        largest = right;
      }
      if (largest === idx) break;

      [this.heap[idx], this.heap[largest]] = [this.heap[largest], this.heap[idx]];
      idx = largest;
    }
  }
}

/**
 * Explain the deterministic SRE triage urgency score breakdown for an incident.
 */
export function explainUrgencyScore(incident, nowMs = Date.now()) {
  if (incident.status === 'resolved') {
    return {
      total: 0,
      breakdown: {
        severity: 0,
        environment: 0,
        stage: 0,
        ageEscalation: 0,
        ageMinutes: 0,
      },
    };
  }

  const severity = TRIAGE_WEIGHTS.severity[incident.severity] ?? 20;
  const envName = incident.service?.environment || 'production';
  const environment = TRIAGE_WEIGHTS.environment[envName] ?? 10;
  const stage = TRIAGE_WEIGHTS.stage[incident.status] ?? 10;

  const createdMs = incident.createdAt ? new Date(incident.createdAt).getTime() : nowMs;
  const ageMinutes = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  const ageEscalation = Math.min(
    TRIAGE_WEIGHTS.maxAgeEscalation,
    Math.floor(ageMinutes / TRIAGE_WEIGHTS.ageStepMinutes)
  );

  return {
    total: severity + environment + stage + ageEscalation,
    breakdown: { severity, environment, stage, ageEscalation, ageMinutes },
  };
}

/**
 * Compute deterministic SRE triage urgency score from severity, environment blast
 * radius, workflow stage, and incident age.
 */
export function computeUrgencyScore(incident, nowMs = Date.now()) {
  return explainUrgencyScore(incident, nowMs).total;
}

/**
 * Generate a Markdown incident postmortem draft directly from MongoDB incident
 * and service graph records.
 */
export function buildIncidentPostmortem(incident, blastRadiusServices = []) {
  const serviceName = incident.service?.name || 'Unknown Service';
  const serviceEnv = incident.service?.environment || 'unknown';
  const impactedList =
    blastRadiusServices.length > 0
      ? blastRadiusServices
          .map((svc) => `- ${svc.name} (${svc.environment}, hop ${svc.depth})`)
          .join('\n')
      : '- None (leaf service)';

  const durationText = incident.resolvedAt
    ? `${Math.max(1, Math.round((new Date(incident.resolvedAt) - new Date(incident.createdAt)) / 60000))} minutes`
    : 'Ongoing';

  return [
    `# Incident Postmortem: ${incident.title}`,
    '',
    `- **Service**: ${serviceName} (${serviceEnv})`,
    `- **Severity**: ${incident.severity}`,
    `- **Status**: ${incident.status}`,
    `- **Reported By**: ${incident.reportedBy}`,
    `- **Opened At**: ${new Date(incident.createdAt).toISOString()}`,
    `- **Resolved At**: ${incident.resolvedAt ? new Date(incident.resolvedAt).toISOString() : 'Active'}`,
    `- **Duration**: ${durationText}`,
    '',
    '## Impact Summary',
    incident.description,
    '',
    '## Downstream Blast Radius (BFS)',
    impactedList,
    '',
    '## Root Cause',
    incident.rootCause || '_Pending root-cause investigation._',
    '',
    '## Resolution & Follow-up',
    incident.resolutionNotes || '_Pending resolution notes._',
  ].join('\n');
}

/**
 * Rank incidents in descending priority using a Binary Max-Heap (O(n log n)).
 */
export function rankIncidentsByPriority(incidents, nowMs = Date.now()) {
  const heap = new MaxHeap((a, b) => {
    if (a.urgencyScore !== b.urgencyScore) {
      return a.urgencyScore - b.urgencyScore;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  for (const incident of incidents) {
    const urgencyScore = computeUrgencyScore(incident, nowMs);
    heap.push({ ...incident, urgencyScore });
  }

  const ranked = [];
  while (heap.size > 0) {
    ranked.push(heap.pop());
  }
  return ranked;
}

/**
 * Build an adjacency map (serviceId -> Set of upstream dependency IDs) and check
 * via DFS whether assigning candidateDepIds to targetId creates a cycle (O(V + E)).
 */
export function wouldCreateDependencyCycle(services, targetId, candidateDepIds) {
  const targetKey = String(targetId);
  const graph = new Map();

  for (const svc of services) {
    graph.set(
      String(svc._id),
      (svc.dependencies || []).map((dep) => String(dep._id ?? dep))
    );
  }
  graph.set(
    targetKey,
    (candidateDepIds || []).map((dep) => String(dep))
  );

  // Self-dependency check
  if ((graph.get(targetKey) || []).includes(targetKey)) {
    return true;
  }

  const visited = new Set();
  const stack = [...(graph.get(targetKey) || [])];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === targetKey) {
      return true;
    }
    if (visited.has(current)) continue;
    visited.add(current);

    for (const nextDep of graph.get(current) || []) {
      if (!visited.has(nextDep)) {
        stack.push(nextDep);
      }
    }
  }

  return false;
}

/**
 * Traverse reverse dependencies via Breadth-First Search (BFS) for every service
 * to compute transitive downstream blast radius and hop depths (O(V * (V + E))).
 */
export function computeBlastRadiusMap(services) {
  const serviceById = new Map(services.map((svc) => [String(svc._id), svc]));
  const dependentsGraph = new Map(services.map((svc) => [String(svc._id), []]));

  for (const svc of services) {
    const svcId = String(svc._id);
    for (const dep of svc.dependencies || []) {
      const depId = String(dep._id ?? dep);
      if (dependentsGraph.has(depId)) {
        dependentsGraph.get(depId).push(svcId);
      }
    }
  }

  const blastRadiusMap = new Map();

  for (const svc of services) {
    const rootId = String(svc._id);
    const visited = new Set([rootId]);
    const queue = [{ id: rootId, depth: 0 }];
    const impacted = [];

    let head = 0;
    while (head < queue.length) {
      const { id, depth } = queue[head++];
      for (const downstreamId of dependentsGraph.get(id) || []) {
        if (!visited.has(downstreamId)) {
          visited.add(downstreamId);
          const nextDepth = depth + 1;
          const downstreamSvc = serviceById.get(downstreamId);
          impacted.push({
            _id: downstreamId,
            name: downstreamSvc?.name || 'Unknown',
            environment: downstreamSvc?.environment || 'production',
            status: downstreamSvc?.status || 'operational',
            depth: nextDepth,
          });
          queue.push({ id: downstreamId, depth: nextDepth });
        }
      }
    }

    blastRadiusMap.set(rootId, impacted);
  }

  return blastRadiusMap;
}

/**
 * Order services topologically using Kahn's algorithm (O(V + E)) so foundational
 * Tier-0 dependencies appear before downstream Tier-1/Tier-2 consumers.
 */
export function topologicalSortServices(services) {
  const idList = services.map((svc) => String(svc._id));
  const idSet = new Set(idList);
  const serviceById = new Map(services.map((svc) => [String(svc._id), svc]));
  const inDegree = new Map(idList.map((id) => [id, 0]));
  const dependents = new Map(idList.map((id) => [id, []]));
  const tierMap = new Map(idList.map((id) => [id, 0]));

  for (const svc of services) {
    const svcId = String(svc._id);
    for (const dep of svc.dependencies || []) {
      const depId = String(dep._id ?? dep);
      if (idSet.has(depId) && depId !== svcId) {
        dependents.get(depId).push(svcId);
        inDegree.set(svcId, (inDegree.get(svcId) || 0) + 1);
      }
    }
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered = [];
  let head = 0;
  while (head < queue.length) {
    const currentId = queue[head++];
    const currentTier = tierMap.get(currentId) || 0;
    ordered.push({
      ...serviceById.get(currentId),
      dependencyTier: currentTier,
    });

    for (const nextId of dependents.get(currentId) || []) {
      tierMap.set(nextId, Math.max(tierMap.get(nextId) || 0, currentTier + 1));
      const nextDeg = (inDegree.get(nextId) || 0) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) {
        queue.push(nextId);
      }
    }
  }

  // Fallback for any nodes if unexpected legacy data has a cycle
  if (ordered.length < services.length) {
    const seen = new Set(ordered.map((s) => String(s._id)));
    for (const svc of services) {
      if (!seen.has(String(svc._id))) {
        ordered.push({ ...svc, dependencyTier: 0 });
      }
    }
  }

  return ordered;
}
