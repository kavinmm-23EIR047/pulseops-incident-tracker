import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Moon,
  RefreshCw,
  Server,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { api } from './api/client.js';
import { IncidentModal } from './components/IncidentModal.jsx';
import { IncidentsTab } from './components/IncidentsTab.jsx';
import { OverviewTab } from './components/OverviewTab.jsx';
import { ServiceModal } from './components/ServiceModal.jsx';
import { ServicesTab } from './components/ServicesTab.jsx';
import { formatApiError } from './utils/formatters.js';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'incidents', label: 'Incidents', icon: ShieldAlert },
  { id: 'services', label: 'Services', icon: Server },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [healthOk, setHealthOk] = useState(null);
  const [summary, setSummary] = useState(null);
  const [allServices, setAllServices] = useState([]);
  const [filteredServices, setFilteredServices] = useState([]);
  const [incidentsData, setIncidentsData] = useState(null);

  const [serviceFilters, setServiceFilters] = useState({
    search: '',
    environment: '',
    status: '',
  });
  const [incidentFilters, setIncidentFilters] = useState({
    search: '',
    status: '',
    severity: '',
    serviceId: '',
    sort: 'priority',
    page: 1,
    limit: 8,
  });

  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingServices, setLoadingServices] = useState(false);
  const [loadingIncidents, setLoadingIncidents] = useState(false);

  const [toast, setToast] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');
  const [serviceModal, setServiceModal] = useState(null);
  const [incidentModal, setIncidentModal] = useState(null);
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notifySuccess = (message) => {
    setErrorBanner('');
    setToast(message);
  };

  const loadCoreData = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const [healthRes, summaryRes, servicesRes] = await Promise.all([
        api.getHealth().catch(() => null),
        api.getDashboardSummary(),
        api.getServices(),
      ]);
      setHealthOk(Boolean(healthRes?.database === 'connected'));
      setSummary(summaryRes);
      setAllServices(servicesRes);
    } catch (err) {
      setHealthOk(false);
      setErrorBanner(formatApiError(err));
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadServices = useCallback(async () => {
    setLoadingServices(true);
    try {
      const rows = await api.getServices(serviceFilters);
      setFilteredServices(rows);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    } finally {
      setLoadingServices(false);
    }
  }, [serviceFilters]);

  const loadIncidents = useCallback(async () => {
    setLoadingIncidents(true);
    try {
      const data = await api.getIncidents(incidentFilters);
      setIncidentsData(data);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    } finally {
      setLoadingIncidents(false);
    }
  }, [incidentFilters]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const refreshAll = async () => {
    await Promise.all([loadCoreData(), loadServices(), loadIncidents()]);
  };

  const handleSaveService = async (payload) => {
    if (serviceModal?.service) {
      await api.updateService(serviceModal.service._id, payload);
      notifySuccess(`Updated service "${payload.name}".`);
    } else {
      await api.createService(payload);
      notifySuccess(`Registered service "${payload.name}".`);
    }
    await refreshAll();
  };

  const handleDeleteService = async (service) => {
    try {
      await api.deleteService(service._id);
      notifySuccess(`Deleted service "${service.name}".`);
      await refreshAll();
    } catch (err) {
      setErrorBanner(formatApiError(err));
    }
  };

  const handleSaveIncident = async (payload) => {
    if (incidentModal?.incident) {
      await api.updateIncident(incidentModal.incident._id, payload);
      notifySuccess(`Updated incident "${payload.title}".`);
    } else {
      await api.createIncident(payload);
      notifySuccess(`Reported incident "${payload.title}".`);
    }
    await refreshAll();
  };

  const handleQuickResolve = async (incident) => {
    try {
      await api.updateIncident(incident._id, { status: 'resolved' });
      notifySuccess(`Resolved "${incident.title}" and synced service health.`);
      await refreshAll();
    } catch (err) {
      setErrorBanner(formatApiError(err));
    }
  };

  const handleDeleteIncident = async (incident) => {
    try {
      await api.deleteIncident(incident._id);
      notifySuccess(`Removed incident "${incident.title}".`);
      await refreshAll();
    } catch (err) {
      setErrorBanner(formatApiError(err));
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <svg
              className="brand-svg"
              width="34"
              height="28"
              viewBox="0 0 34 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect x="2" y="13" width="6" height="11" rx="1" fill="currentColor" />
              <rect x="4" y="7" width="4" height="4" rx="0.5" fill="currentColor" opacity="0.8" />
              <rect x="6" y="2" width="3" height="3" rx="0.5" fill="currentColor" opacity="0.6" />
              <rect
                x="11"
                y="4"
                width="20"
                height="20"
                rx="1.5"
                stroke="currentColor"
                strokeWidth="3.2"
              />
              <circle cx="21" cy="14" r="2.6" fill="currentColor" />
            </svg>
            <div>
              <div className="brand-title">PULSEOPS</div>
              <div className="brand-sub">Cloud Incident Monitor</div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Primary sections">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-tab ${activeTab === id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={14} />
                <span>{label}</span>
                {activeTab === id && <span className="nav-live-dot" />}
              </button>
            ))}
          </nav>

          <div className="topbar-actions">
            <span
              className={`health-pill ${healthOk ? 'is-ok' : 'is-down'}`}
              title="Backend & MongoDB connection state"
            >
              <span className="dot" />
              {healthOk === null
                ? 'Checking API...'
                : healthOk
                  ? 'MongoDB Live'
                  : 'API Offline'}
            </span>

            <button
              type="button"
              className="icon-btn"
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              className="icon-btn"
              title="Refresh data"
              onClick={refreshAll}
            >
              <RefreshCw size={16} />
            </button>

            <button
              type="button"
              className="btn btn--primary btn--nav-cta"
              onClick={() => setIncidentModal({})}
            >
              Report Incident <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <section className="hero-strip">
          <div>
            <span className="frigga-tag">Control Plane · MERN + DSA</span>
            <h1 className="hl hero-title">
              Your services &amp; incidents, connected by <em>intelligence</em>.
            </h1>
            <p className="hero-sub">
              Real-time service health, Max-Heap incident prioritization, and BFS blast-radius analysis.
            </p>
          </div>
        </section>

        {errorBanner && (
          <div className="alert alert--error alert--dismissible">
            <div className="alert-body">
              <AlertCircle size={16} />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setErrorBanner('')}
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'overview' &&
          (loadingOverview && !summary ? (
            <div className="panel empty-state">Loading operational overview...</div>
          ) : (
            <OverviewTab
              summary={summary}
              onReportIncidentForService={(serviceId) =>
                setIncidentModal({ defaultServiceId: serviceId })
              }
              onEditIncident={(incident) => setIncidentModal({ incident })}
              onNavigateIncidents={() => setActiveTab('incidents')}
            />
          ))}

        {activeTab === 'incidents' && (
          <IncidentsTab
            incidentsData={incidentsData}
            services={allServices}
            filters={incidentFilters}
            onFilterChange={(patch) =>
              setIncidentFilters((prev) => ({ ...prev, ...patch }))
            }
            onEditIncident={(incident) => setIncidentModal({ incident })}
            onQuickResolve={handleQuickResolve}
            onDeleteIncident={handleDeleteIncident}
            loading={loadingIncidents}
          />
        )}

        {activeTab === 'services' && (
          <ServicesTab
            services={filteredServices}
            filters={serviceFilters}
            onFilterChange={(patch) =>
              setServiceFilters((prev) => ({ ...prev, ...patch }))
            }
            onCreateService={() => setServiceModal({})}
            onEditService={(service) => setServiceModal({ service })}
            onDeleteService={handleDeleteService}
            onReportIncident={(serviceId) =>
              setIncidentModal({ defaultServiceId: serviceId })
            }
            loading={loadingServices}
          />
        )}
      </main>

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={16} className="tone-success" />
          <span>{toast}</span>
        </div>
      )}

      {serviceModal && (
        <ServiceModal
          initialService={serviceModal.service}
          allServices={allServices}
          onClose={() => setServiceModal(null)}
          onSave={handleSaveService}
        />
      )}

      {incidentModal && (
        <IncidentModal
          initialIncident={incidentModal.incident}
          services={allServices}
          defaultServiceId={incidentModal.defaultServiceId}
          onClose={() => setIncidentModal(null)}
          onSave={handleSaveIncident}
        />
      )}
    </div>
  );
}
