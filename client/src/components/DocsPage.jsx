/**
 * Interactive Architecture, Live Triage Rules, and API Reference page driven by
 * live backend metadata (/api/v1/meta) and dashboard aggregations.
 */
export function DocsPage({ meta, summary }) {
  const weights = meta?.triageWeights;

  return (
    <div className="stack-lg">
      <section className="panel stack-md">
        <div className="panel-header">
          <div>
            <span className="frigga-tag">Architecture &amp; Reference</span>
            <h2 className="hl">System Design &amp; Live Engine Parameters</h2>
            <p className="muted-text small-text">
              Scoring weights and domain enums below are fetched live from GET /api/v1/meta.
            </p>
          </div>
        </div>

        <div className="split-grid">
          <div className="diag-box">
            <strong>MERN Request &amp; Persistence Flow</strong>
            <p className="muted-text small-text">
              React SPA → Express v5/4 REST Router (`/api/v1/*`) → Zod Validation Middleware →
              Controllers &amp; DSA Triage Engine → Mongoose ODM → MongoDB (`pulseops`).
            </p>
            <div className="badge-row">
              <span className="pill-tag">
                Services: {summary?.services?.total ?? 0}
              </span>
              <span className="pill-tag">
                Incidents: {summary?.incidents?.total ?? 0}
              </span>
              <span className="pill-tag">
                MTTR: {summary?.avgResolutionMinutes ?? 0}m
              </span>
            </div>
          </div>

          <div className="diag-box">
            <strong>Live Max-Heap Triage Weights</strong>
            {weights ? (
              <div className="stack-sm small-text">
                <div className="mono-text">
                  Severity: P1={weights.severity.P1}, P2={weights.severity.P2}, P3={weights.severity.P3}
                </div>
                <div className="mono-text">
                  Environment: prod=+{weights.environment.production}, staging=+{weights.environment.staging}, dev=+{weights.environment.development}
                </div>
                <div className="mono-text">
                  Stage: investigating=+{weights.stage.investigating}, identified=+{weights.stage.identified}, monitoring=+{weights.stage.monitoring}
                </div>
                <div className="mono-text">
                  Age escalation: +1 every {weights.ageStepMinutes}m (cap +{weights.maxAgeEscalation})
                </div>
              </div>
            ) : (
              <p className="muted-text small-text">Loading weights from /api/v1/meta...</p>
            )}
          </div>
        </div>
      </section>

      <section className="panel stack-md">
        <div className="panel-header">
          <div>
            <h2>DSA Complexity &amp; Responsibilities</h2>
            <p className="muted-text small-text">
              Implemented in server/src/algorithms/triageEngine.js without external DSA libraries.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Algorithm</th>
                <th>Complexity</th>
                <th>Where Applied</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="table-title">Binary Max-Heap</td>
                <td className="mono-text">O(n log n) build · O(log n) pop</td>
                <td>Priority Triage Queue &amp; `GET /api/v1/incidents?sort=priority`</td>
              </tr>
              <tr>
                <td className="table-title">Depth-First Search (DFS)</td>
                <td className="mono-text">O(V + E)</td>
                <td>Rejects circular service dependencies (`400 Bad Request`) on create/update</td>
              </tr>
              <tr>
                <td className="table-title">Breadth-First Search (BFS)</td>
                <td className="mono-text">O(V · (V + E))</td>
                <td>Computes downstream blast radius &amp; hop depth for services and incidents</td>
              </tr>
              <tr>
                <td className="table-title">Kahn’s Topological Sort</td>
                <td className="mono-text">O(V + E)</td>
                <td>Assigns Tier 0 / Tier 1+ dependency layers in the Topology Map</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack-md">
        <div className="panel-header">
          <div>
            <h2>REST API Endpoints (`/api/v1`)</h2>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Endpoint</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="mono-text">GET</td>
                <td className="mono-text">/api/v1/health</td>
                <td>API liveness and MongoDB `readyState` check</td>
              </tr>
              <tr>
                <td className="mono-text">GET</td>
                <td className="mono-text">/api/v1/meta</td>
                <td>Authoritative enums and triage scoring weights</td>
              </tr>
              <tr>
                <td className="mono-text">GET</td>
                <td className="mono-text">/api/v1/dashboard/summary</td>
                <td>KPIs, Max-Heap triage queue, topological tiers, BFS blast radius</td>
              </tr>
              <tr>
                <td className="mono-text">POST</td>
                <td className="mono-text">/api/v1/services/:id/probe</td>
                <td>Executes live HTTP health probe and saves latency/status in MongoDB</td>
              </tr>
              <tr>
                <td className="mono-text">GET</td>
                <td className="mono-text">/api/v1/incidents/:id</td>
                <td>Urgency breakdown, BFS blast radius, related history, Markdown postmortem</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
