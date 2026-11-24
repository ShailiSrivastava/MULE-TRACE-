import { lazy, Suspense, useState } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { LoginView } from './components/auth/LoginView';
import { NavTabId } from './types/navigation';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { DatasetProvider, useDataset } from './datasets/DatasetContext';
import { DatasetCreateDialog, DatasetWorkspace } from './components/datasets/DatasetWorkspace';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { LoadingState } from './lib/use-resource';

const OverviewDashboard = lazy(() => import('./components/dashboard/OverviewDashboard').then((module) => ({ default: module.OverviewDashboard })));
const TransactionsView = lazy(() => import('./components/transactions/TransactionsView').then((module) => ({ default: module.TransactionsView })));
const NetworkGraphView = lazy(() => import('./components/graph/NetworkGraphView').then((module) => ({ default: module.NetworkGraphView })));
const AlertsView = lazy(() => import('./components/alerts/AlertsView').then((module) => ({ default: module.AlertsView })));
const CasesView = lazy(() => import('./components/cases/CasesView').then((module) => ({ default: module.CasesView })));
const RiskAnalysisView = lazy(() => import('./components/risk/RiskAnalysisView').then((module) => ({ default: module.RiskAnalysisView })));
const ReportsView = lazy(() => import('./components/reports/ReportsView').then((module) => ({ default: module.ReportsView })));

function AuthenticatedApplication() {
  const { user, login, logout, isAuthenticating, sessionNotice } = useAuth();
  if (!user) return <LoginView onAuthenticated={({ email, password }) => login(email, password)} isAuthenticating={isAuthenticating} sessionNotice={sessionNotice} />;
  return <DatasetProvider><Workspace onSignOut={logout} /></DatasetProvider>;
}

function Workspace({ onSignOut }: { onSignOut: () => void }) {
  const { dataset, isLoading } = useDataset();
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isCreateDatasetOpen, setCreateDatasetOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F0FF] text-[#1E1B4B] flex flex-col antialiased">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onSignOut={onSignOut}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-72 transition-all">
        {/* Frosted Top Header */}
        <Header
          activeTab={activeTab}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          onSignOut={onSignOut}
          onCreateDataset={() => setCreateDatasetOpen(true)}
        />

        {/* Dynamic Page Views */}
        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
          {isLoading && !dataset ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-purple-900/60">Loading your datasets…</div> : dataset ? (
            <div key={dataset.id}>
              <Suspense fallback={<LoadingState label="Loading workspace screen…" />}>
              {activeTab === 'overview' ? <OverviewDashboard onNavigateToTab={(tab) => setActiveTab(tab)} />
                : activeTab === 'transactions' ? <TransactionsView onNavigateHome={() => setActiveTab('overview')} />
                  : activeTab === 'graph' ? <NetworkGraphView onNavigateHome={() => setActiveTab('overview')} />
                    : activeTab === 'alerts' ? <AlertsView onNavigateHome={() => setActiveTab('overview')} />
                      : activeTab === 'cases' ? <CasesView onNavigateHome={() => setActiveTab('overview')} />
                        : activeTab === 'risk' ? <RiskAnalysisView onNavigateHome={() => setActiveTab('overview')} />
                          : activeTab === 'reports' ? <ReportsView onNavigateHome={() => setActiveTab('overview')} /> : null}
              </Suspense>
            </div>
          ) : <DatasetWorkspace />}
        </main>
      </div>
      <DatasetCreateDialog open={isCreateDatasetOpen} onClose={() => setCreateDatasetOpen(false)} />
    </div>
  );
}

export default function App() {
  return <AppErrorBoundary><AuthProvider><AuthenticatedApplication /></AuthProvider></AppErrorBoundary>;
}
