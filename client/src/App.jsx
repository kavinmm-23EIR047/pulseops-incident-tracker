import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Layers,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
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
    page: 1,
    limit: 8,
  });

  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingServices, setLoadingServices] = useState(false);
  const [loadingIncidents, setLoadingIncidents] = useState(false);

  const [banner, setBanner] = useState(null);
  const [serviceModal, setServiceModal] = useState(null);
  const [incidentModal, setIncidentModal] = useState(null);

  const showBanner = (type, message) => {
    setBanner({ type, message });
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
      showBanner('error', formatApiError(err));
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
      showBanner('error', formatApiError(err));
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
      showBanner('error', formatApiError(err));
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
      showBanner('success', `Updated service "${payload.name}".`);
    } else {
      await api.createService(payload);
      showBanner('success', `Registered service "${payload.name}".`);
    }
    await refreshAll();
  };

  const handleDeleteService = async (service) => {
    try {
      await api.deleteService(service._id);
      showBanner('success', `Deleted service "${service.name}".`);
      await refreshAll();
    } catch (err) {
      showBanner('error', formatApiError(err));
    }
  };

  const handleSaveIncident = async (payload) => {
    if (incidentModal?.incident) {
      await api.updateIncident(incidentModal.incident._id, payload);
      showBanner('success', `Updated incident "${payload.title}".`);
    } else {
      await api.createIncident(payload);
      showBanner('success', `Reported incident "${payload.title}".`);
    }
    await refreshAll();
  };

  const handleDeleteIncident = async (incident) => {
    try {
      await api.deleteIncident(incident._id);
      showBanner('success', `Removed incident "${incident.title}".`);
      await refreshAll();
    } catch (err) {
      showBanner('error', formatApiError(err));
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <Layers size={20} />
            </div>
            <div>
              <div className="brand-title">PulseOps</div>
              <div className="brand-sub">Service Health &amp; Incident Tracker</div>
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
                <Icon size={16} />
                <span>{label}</span>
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
                  ? 'MongoDB Connected'
                  : 'API Offline'}
            </span>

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
              className="btn btn--primary btn--sm"
              onClick={() => setIncidentModal({})}
            >
              <Plus size={15} /> Report Incident
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {banner && (
          <div className={`alert alert--${banner.type} alert--dismissible`}>
            <div className="alert-body">
              <AlertCircle size={16} />
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setBanner(null)}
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

      {serviceModal && (
        <ServiceModal
          initialService={serviceModal.service}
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
