import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { useCrmData } from './hooks/useCrmData';
import type { LeadRecord, NavSection } from './types/domain';
import { ActivityLogPage } from './components/activity/ActivityLogPage';
import { AppShell, type SearchJumpTarget } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { CalendarPage } from './components/calendar/CalendarPage';
import { CallManagementPage } from './components/calls/CallManagementPage';
import { LogCallModal } from './components/calls/LogCallModal';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { CreateDealModal } from './components/deals/CreateDealModal';
import { DealsPage } from './components/deals/DealsPage';
import { DomainsPage } from './components/domains/DomainsPage';
import { EmployeesPage } from './components/employees/EmployeesPage';
import { ImportHistoryPage } from './components/imports/ImportHistoryPage';
import { IncentivesPage } from './components/incentives/IncentivesPage';
import { LeadsPage } from './components/leads/LeadsPage';
import { NotInterestedPage } from './components/leads/NotInterestedPage';
import { PendingLeadsPage } from './components/leads/PendingLeadsPage';
import { ClientProjectsPage } from './components/projects/ClientProjectsPage';
import { SettingsPage } from './components/settings/SettingsPage';
import { PageSkeleton } from './components/ui/EmptyState';

function ControlCenterWorkspace() {
  const { profile, accessState, isOwner } = useAuth();
  const crm = useCrmData(accessState === 'authorized' ? profile : null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [jumpLeadId, setJumpLeadId] = useState<string | null>(null);
  const [jumpProjectId, setJumpProjectId] = useState<string | null>(null);
  const [jumpDomainId, setJumpDomainId] = useState<string | null>(null);
  const [activityEmpFilter, setActivityEmpFilter] = useState<string | null>(null);

  const [callModalLead, setCallModalLead] = useState<LeadRecord | null>(null);
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [dealModalLead, setDealModalLead] = useState<LeadRecord | null>(null);

  if (accessState !== 'authorized' || !profile) {
    return <AuthGate />;
  }

  const canImport = isOwner || Boolean(profile.permissions.canImportLeads);

  // Enforce strict section access even if internal state were set to an owner-only route
  const safeSection: NavSection =
    (activeSection === 'employees' || activeSection === 'settings') && !isOwner
      ? 'dashboard'
      : activeSection === 'imports' && !canImport
      ? 'dashboard'
      : activeSection;

  const handleSearchJump = (target: SearchJumpTarget) => {
    setActiveSection(target.section);
    if (target.entityType === 'lead') setJumpLeadId(target.id);
    if (target.entityType === 'project') setJumpProjectId(target.id);
    if (target.entityType === 'domain') setJumpDomainId(target.id);
  };

  const handleCalendarJump = (
    type: 'lead' | 'project' | 'domain' | 'deal' | 'incentive',
    id: string
  ) => {
    if (type === 'lead') {
      setActiveSection('leads');
      setJumpLeadId(id);
    } else if (type === 'project') {
      setActiveSection('projects');
      setJumpProjectId(id);
    } else if (type === 'domain') {
      setActiveSection('domains');
      setJumpDomainId(id);
    } else if (type === 'deal') {
      setActiveSection('deals');
    } else if (type === 'incentive') {
      setActiveSection('incentives');
    }
  };

  const openDealModal = (lead: LeadRecord | null) => {
    setDealModalLead(lead);
    setDealModalOpen(true);
  };

  return (
    <AppShell
      activeSection={safeSection}
      onSelectSection={setActiveSection}
      onSearchJump={handleSearchJump}
      crm={crm}
    >
      {crm.loading ? (
        <PageSkeleton />
      ) : (
        <>
          {safeSection === 'dashboard' && (
            <DashboardPage
              profile={profile}
              crm={crm}
              onNavigate={setActiveSection}
              onOpenLead={(id) => {
                setActiveSection('leads');
                setJumpLeadId(id);
              }}
              onOpenProject={(id) => {
                setActiveSection('projects');
                setJumpProjectId(id);
              }}
              onOpenDomain={(id) => {
                setActiveSection('domains');
                setJumpDomainId(id);
              }}
            />
          )}

          {safeSection === 'leads' && (
            <LeadsPage
              leads={crm.leads}
              staffDirectory={crm.staffDirectory}
              settings={crm.settings}
              packages={crm.packages}
              initialJumpLeadId={jumpLeadId}
              onClearJump={() => setJumpLeadId(null)}
              onOpenCallModal={(lead) => setCallModalLead(lead)}
              onOpenDealModal={(lead) => openDealModal(lead)}
            />
          )}

          {safeSection === 'calls' && (
            <CallManagementPage
              leads={crm.leads}
              callLogs={crm.callLogs}
              staffDirectory={crm.staffDirectory}
              isOwner={isOwner}
              onOpenCallModal={(lead) => setCallModalLead(lead)}
            />
          )}

          {safeSection === 'pending' && (
            <PendingLeadsPage
              leads={crm.leads}
              packages={crm.packages}
              onOpenCallModal={(lead) => setCallModalLead(lead)}
              onOpenDealModal={(lead) => openDealModal(lead)}
            />
          )}

          {safeSection === 'not_interested' && (
            <NotInterestedPage
              leads={crm.leads}
              leadStatuses={crm.settings.leadStatuses}
              onOpenCallModal={(lead) => setCallModalLead(lead)}
              onOpenDealModal={(lead) => openDealModal(lead)}
            />
          )}

          {safeSection === 'deals' && (
            <DealsPage
              deals={crm.deals}
              packages={crm.packages}
              onNewDeal={() => openDealModal(null)}
              onOpenProject={(projectId) => {
                setActiveSection('projects');
                setJumpProjectId(projectId);
              }}
            />
          )}

          {safeSection === 'projects' && (
            <ClientProjectsPage
              projects={crm.projects}
              settings={crm.settings}
              initialProjectId={jumpProjectId}
              onClearJump={() => setJumpProjectId(null)}
            />
          )}

          {safeSection === 'domains' && (
            <DomainsPage
              domains={crm.domains}
              projects={crm.projects}
              settings={crm.settings}
              initialDomainId={jumpDomainId}
              onClearJump={() => setJumpDomainId(null)}
            />
          )}

          {safeSection === 'calendar' && (
            <CalendarPage
              customEvents={crm.calendarEvents}
              leads={crm.leads}
              followUps={crm.followUps}
              deals={crm.deals}
              projects={crm.projects}
              domains={crm.domains}
              incentives={crm.incentives}
              staffDirectory={crm.staffDirectory}
              settings={crm.settings}
              onJumpToRecord={handleCalendarJump}
            />
          )}

          {safeSection === 'employees' && isOwner && (
            <EmployeesPage
              invites={crm.invites}
              leads={crm.leads}
              callLogs={crm.callLogs}
              deals={crm.deals}
              projects={crm.projects}
              incentives={crm.incentives}
              onInspectActivity={(email) => {
                setActivityEmpFilter(email);
                setActiveSection('activity');
              }}
            />
          )}

          {safeSection === 'incentives' && (
            <IncentivesPage
              incentives={crm.incentives}
              payments={crm.incentivePayments}
              deals={crm.deals}
            />
          )}

          {safeSection === 'imports' && canImport && (
            <ImportHistoryPage imports={crm.imports} />
          )}

          {safeSection === 'activity' && (
            <ActivityLogPage
              logs={crm.activityLogs}
              staffDirectory={crm.staffDirectory}
              isOwner={isOwner}
              initialEmployeeFilter={activityEmpFilter}
              onClearFilter={() => setActivityEmpFilter(null)}
            />
          )}

          {safeSection === 'settings' && isOwner && <SettingsPage crm={crm} />}
        </>
      )}

      <LogCallModal
        lead={callModalLead}
        onClose={() => setCallModalLead(null)}
        packages={crm.packages}
        defaultFollowUpTime={crm.settings.defaultFollowUpTime}
        onDealClosedRequested={(lead) => openDealModal(lead)}
      />

      <CreateDealModal
        open={dealModalOpen}
        lead={dealModalLead}
        onClose={() => {
          setDealModalOpen(false);
          setDealModalLead(null);
        }}
        packages={crm.packages}
        staffDirectory={crm.staffDirectory}
        settings={crm.settings}
        incentiveRules={crm.incentiveRules}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <ControlCenterWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
