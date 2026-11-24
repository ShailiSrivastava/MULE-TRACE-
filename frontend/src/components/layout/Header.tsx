import React from 'react';
import {
  Menu,
  Search,
  Bell,
  Settings,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { NavTabId } from '../../types/navigation';
import { useAuth } from '../../auth/AuthContext';
import { useDataset } from '../../datasets/DatasetContext';

interface HeaderProps {
  activeTab: NavTabId;
  onOpenSidebar: () => void;
  onSignOut?: () => void;
  onCreateDataset: () => void;
}

const TAB_TITLES: Record<NavTabId, string> = {
  overview: 'Overview Dashboard',
  transactions: 'Transactions',
  graph: 'Network Graph',
  alerts: 'Suspicious Alerts',
  cases: 'Investigation Cases',
  risk: 'Risk Analysis',
  reports: 'Reports & Export',
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onOpenSidebar,
  onSignOut,
  onCreateDataset,
}) => {
  const currentTitle = TAB_TITLES[activeTab] || 'Overview Dashboard';
  const { user } = useAuth();
  const { datasets, dataset, selectDataset } = useDataset();
  const initials = (user?.display_name || user?.email || 'U')
    .split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/85 backdrop-blur-md border-b border-purple-200/70 px-4 md:px-8 flex items-center justify-between">
      {/* Left: Mobile Toggle & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenSidebar}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-purple-50 hover:text-[#1E1B4B]"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-purple-900/60 font-medium">
            <span>MuleTrace</span>
            <span>/</span>
            <span className="text-[#7C3AED] font-semibold">{currentTitle}</span>
          </div>
          <h2 className="text-base font-extrabold text-[#1E1B4B] tracking-tight hidden sm:block">
            {currentTitle}
          </h2>
        </div>
      </div>

      {/* Dataset scope plus disabled global search: the API exposes dataset-level filters. */}
      <div className="mx-2 flex min-w-0 flex-1 items-center gap-1 md:hidden">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Active dataset</span>
          <select
            aria-label="Active dataset"
            value={dataset?.id ?? ''}
            onChange={(event) => selectDataset(event.target.value)}
            disabled={datasets.length === 0}
            className="w-full min-w-0 rounded-lg border border-purple-200/80 bg-purple-50/50 px-2 py-2 text-[10px] font-semibold text-[#1E1B4B] disabled:opacity-50"
          >
            {datasets.length === 0 && <option value="">No datasets</option>}
            {datasets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={onCreateDataset}
          className="rounded-lg border border-purple-200 px-2 py-2 text-xs font-bold text-[#6D28D9]"
          aria-label="Create dataset"
          title="Create dataset"
        >+</button>
      </div>
      <div className="hidden md:flex items-center flex-1 max-w-md mx-6">
        <label className="relative w-full max-w-[13rem] mr-3">
          <span className="sr-only">Active dataset</span>
          <select
            aria-label="Active dataset"
            value={dataset?.id ?? ''}
            onChange={(event) => selectDataset(event.target.value)}
            disabled={datasets.length === 0}
            className="w-full px-3 py-2 text-xs font-semibold rounded-xl bg-purple-50/50 border border-purple-200/80 text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30 disabled:opacity-50"
          >
            {datasets.length === 0 && <option value="">No datasets</option>}
            {datasets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={onCreateDataset}
          className="mr-3 rounded-lg border border-purple-200 px-2.5 py-2 text-xs font-bold text-[#6D28D9] hover:bg-purple-50"
          aria-label="Create dataset"
          title="Create dataset"
        >+</button>
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-purple-900/40" />
          <input
            type="text"
            placeholder="Search is unavailable"
            disabled
            title="Use the filters on each dataset screen."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-xl bg-slate-50 border border-slate-200 text-slate-500 placeholder:text-slate-400 cursor-not-allowed"
          />
        </div>
      </div>

      {/* Right: Controls, Avatar & Sign Out */}
      <div className="flex items-center gap-3">
        {/* Notifications */}
        <button
          type="button"
          disabled
          className="relative p-2 rounded-xl text-slate-500 hover:text-[#1E1B4B] hover:bg-purple-50 transition"
          aria-label="Notifications unavailable"
          title="Notifications are not provided by the backend."
        >
          <Bell className="h-4 w-4" />
        </button>

        {/* Settings */}
        <button
          type="button"
          disabled
          className="p-2 rounded-xl text-slate-500 hover:text-[#1E1B4B] hover:bg-purple-50 transition hidden sm:flex"
          aria-label="Settings unavailable"
          title="Settings are not provided by the backend."
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* User Avatar */}
        <div className="flex items-center gap-2 pl-2 border-l border-purple-200/70">
          <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-[#6D28D9] to-[#9333EA] text-white flex items-center justify-center font-bold text-xs shadow-md shadow-purple-600/30 ring-1 ring-purple-300">
              {initials || 'U'}
          </div>
          <div className="hidden xl:block text-left">
            <div className="text-xs font-bold text-[#1E1B4B] leading-none">
              {user?.display_name || user?.email || 'MuleTrace user'}
            </div>
            <div className="text-[10px] text-purple-900/60 font-medium leading-none mt-1 flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#7C3AED]" />
              {user?.role || 'USER'}
            </div>
          </div>
        </div>

        {/* Sign Out Action Button */}
        {onSignOut && (
          <button
            onClick={onSignOut}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-purple-900/80 hover:text-rose-600 hover:bg-rose-50 border border-purple-200/80 hover:border-rose-200 transition shadow-sm"
            title="Sign out of investigator session"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        )}
      </div>
    </header>
  );
};
