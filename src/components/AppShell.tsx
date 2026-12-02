import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Buildings,
  CalendarDots,
  ChartPieSlice,
  ClockCounterClockwise,
  ClockCountdown,
  Coins,
  FileArrowUp,
  Globe,
  Handshake,
  List,
  MagnifyingGlass,
  Moon,
  PhoneCall,
  Prohibit,
  Gear,
  SignOut,
  Sun,
  UsersFour,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { CrmDataState } from '../hooks/useCrmData';
import type { NavSection } from '../types/domain';
import { getInitials } from '../lib/format';

export interface SearchJumpTarget {
  section: NavSection;
  entityType: 'lead' | 'project' | 'deal' | 'domain';
  id: string;
}

interface NavItemConfig {
  id: NavSection;
  label: string;
  employeeLabel?: string;
  group: 'Workspace' | 'Pipeline & Calling' | 'Delivery & Schedule' | 'Team & Control';
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'bold' | 'duotone'; className?: string }>;
  badgeCount?: number;
}

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onSearchJump: (target: SearchJumpTarget) => void;
  crm: CrmDataState;
  children: React.ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  onSearchJump,
  crm,
  children,
}: AppShellProps) {
  const { profile, logout, isOwner, remoteFlags } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const pendingCount = useMemo(
    () => crm.leads.filter((l) => l.status === 'pending').length,
    [crm.leads]
  );

  const visibleNavItems = useMemo<NavItemConfig[]>(() => {
    const canImport = isOwner || Boolean(profile?.permissions.canImportLeads);

    const items: NavItemConfig[] = [
      { id: 'dashboard', label: 'Dashboard', group: 'Workspace', icon: ChartPieSlice },
      { id: 'leads', label: 'Leads', group: 'Pipeline & Calling', icon: UsersThree, badgeCount: crm.leads.length },
      { id: 'calls', label: 'Call Management', group: 'Pipeline & Calling', icon: PhoneCall },
      { id: 'pending', label: 'Pending Leads', group: 'Pipeline & Calling', icon: ClockCountdown, badgeCount: pendingCount },
      { id: 'not_interested', label: 'Not Interested', group: 'Pipeline & Calling', icon: Prohibit },
      { id: 'deals', label: 'Deals', group: 'Delivery & Schedule', icon: Handshake },
      { id: 'projects', label: 'Client Projects', group: 'Delivery & Schedule', icon: Briefcase },
      { id: 'domains', label: 'Domain Management', group: 'Delivery & Schedule', icon: Globe },
      { id: 'calendar', label: 'Calendar', group: 'Delivery & Schedule', icon: CalendarDots },
    ];

    if (isOwner) {
      items.push({ id: 'employees', label: 'Employees', group: 'Team & Control', icon: UsersFour });
    }

    items.push({
      id: 'incentives',
      label: 'Incentives',
      employeeLabel: 'My Incentives',
      group: 'Team & Control',
      icon: Coins,
    });

    if (canImport) {
      items.push({ id: 'imports', label: 'Import History', group: 'Team & Control', icon: FileArrowUp });
    }

    items.push({
      id: 'activity',
      label: 'Activity Log',
      employeeLabel: 'My Activity',
      group: 'Team & Control',
      icon: ClockCounterClockwise,
    });

    if (isOwner) {
      items.push({ id: 'settings', label: 'Settings', group: 'Team & Control', icon: Gear });
    }

    return items;
  }, [isOwner, profile?.permissions.canImportLeads, crm.leads.length, pendingCount]);

  const activeNavItem = visibleNavItems.find((i) => i.id === activeSection);

  useEffect(() => {
    const label =
      !isOwner && activeNavItem?.employeeLabel ? activeNavItem.employeeLabel : activeNavItem?.label || 'Dashboard';
    document.title = `${label} | ${crm.settings.businessName || 'WebLaunch Labs'} – Business Control Center`;
  }, [activeNavItem, isOwner, crm.settings.businessName]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const digitsOnly = q.replace(/\D/g, '');
    const results: Array<{
      key: string;
      title: string;
      subtitle: string;
      badge: string;
      target: SearchJumpTarget;
    }> = [];

    for (const lead of crm.leads) {
      const hit =
        lead.businessName.toLowerCase().includes(q) ||
        lead.contactName.toLowerCase().includes(q) ||
        lead.websiteUrl.toLowerCase().includes(q) ||
        lead.mobile.toLowerCase().includes(q) ||
        (digitsOnly.length >= 3 && lead.allNormalizedPhones.some((p) => p.includes(digitsOnly)));
      if (hit) {
        results.push({
          key: `lead-${lead.id}`,
          title: lead.businessName,
          subtitle: `${lead.mobileDisplay}${lead.contactName ? ` · ${lead.contactName}` : ''}`,
          badge: 'Lead',
          target: { section: 'leads', entityType: 'lead', id: lead.id },
        });
      }
      if (results.length >= 16) break;
    }

    for (const project of crm.projects) {
      const hit =
        project.businessName.toLowerCase().includes(q) ||
        project.clientName.toLowerCase().includes(q) ||
        project.domainName.toLowerCase().includes(q) ||
        project.websiteUrl.toLowerCase().includes(q) ||
        (digitsOnly.length >= 3 && project.phone.includes(digitsOnly));
      if (hit) {
        results.push({
          key: `proj-${project.id}`,
          title: project.businessName,
          subtitle: `${project.clientName}${project.domainName ? ` · ${project.domainName}` : ''}`,
          badge: 'Project',
          target: { section: 'projects', entityType: 'project', id: project.id },
        });
      }
      if (results.length >= 20) break;
    }

    for (const domain of crm.domains) {
      const hit =
        domain.domainName.toLowerCase().includes(q) ||
        domain.clientName.toLowerCase().includes(q) ||
        domain.websiteUrl.toLowerCase().includes(q) ||
        domain.projectName.toLowerCase().includes(q);
      if (hit) {
        results.push({
          key: `dom-${domain.id}`,
          title: domain.domainName,
          subtitle: `${domain.clientName || 'Client'} · Expires ${domain.expiryDate}`,
          badge: 'Domain',
          target: { section: 'domains', entityType: 'domain', id: domain.id },
        });
      }
      if (results.length >= 24) break;
    }

    return results.slice(0, 12);
  }, [searchQuery, crm.leads, crm.projects, crm.domains]);

  const groups: NavItemConfig['group'][] = [
    'Workspace',
    'Pipeline & Calling',
    'Delivery & Schedule',
    'Team & Control',
  ];

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Buildings size={20} weight="bold" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight truncate">
              {crm.settings.businessName || 'WebLaunch Labs'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Business Control Center
            </p>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label={isMobile ? 'Mobile Navigation' : 'Primary Navigation'} className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => {
          const groupItems = visibleNavItems.filter((item) => item.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                {group}
              </p>
              <ul className="space-y-0.5">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const displayLabel = !isOwner && item.employeeLabel ? item.employeeLabel : item.label;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSection(item.id);
                          setMobileMenuOpen(false);
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            size={18}
                            weight={active ? 'duotone' : 'regular'}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{displayLabel}</span>
                        </span>
                        {item.badgeCount !== undefined && item.badgeCount > 0 && (
                          <span className="font-mono text-[11px] rounded-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg wll-subtle">
          <div className="h-8 w-8 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {getInitials(profile?.name || 'WL')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{profile?.name}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isOwner ? 'Owner · Full Access' : 'Team Employee'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-300 transition-colors"
        >
          <SignOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100svh] flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white"
      >
        Skip to content
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] sticky top-0 h-[100svh]">
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-[var(--bg-surface)] border-r border-slate-200 dark:border-slate-800 shadow-2xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)]/95 backdrop-blur-sm px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-3 max-w-[1440px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                className="lg:hidden rounded-lg p-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <List size={20} aria-hidden="true" />
              </button>
              <div className="hidden sm:block min-w-0">
                <h1 className="text-base font-bold tracking-tight truncate">
                  {!isOwner && activeNavItem?.employeeLabel
                    ? activeNavItem.employeeLabel
                    : activeNavItem?.label || 'Dashboard'}
                </h1>
              </div>
            </div>

            {/* Global Search Bar */}
            <div ref={searchWrapRef} className="relative flex-1 max-w-xl">
              <search>
                <div className="relative">
                  <MagnifyingGlass
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder="Search business, client, phone, domain, URL..."
                    aria-label="Global search across leads, clients, projects, and domains"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="wll-input pl-9 pr-3 text-sm"
                  />
                </div>
              </search>

              {searchFocused && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--bg-surface)] shadow-xl overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      No matching leads, projects, or domains found.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                      {searchResults.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            onClick={() => {
                              onSearchJump(item.target);
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{item.title}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                                {item.subtitle}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {item.badge}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                className="rounded-lg p-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        {remoteFlags.announcement && (
          <div className="bg-blue-50 dark:bg-blue-950/60 border-b border-blue-200 dark:border-blue-900 px-4 sm:px-6 py-2 text-xs text-blue-900 dark:text-blue-200">
            <div className="max-w-[1440px] mx-auto font-medium">{remoteFlags.announcement}</div>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 px-4 sm:px-6 py-5 sm:py-6">
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
